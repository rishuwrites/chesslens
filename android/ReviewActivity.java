package org.petero.droidfish.activities;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.json.JSONObject;
import org.petero.droidfish.engine.EngineUtil;

/**
 * ChessLens additions: hosts the offline web app (chess.com import, Game Review,
 * screenshot/FEN scanner) from assets/web inside a WebView.
 * Games/positions can be sent back to the DroidFish board with the "openInBoard" bridge call.
 */
public class ReviewActivity extends Activity {
    private static final String HOST = "appassets.chesslens";
    private static final int REQ_FILE = 77;
    private WebView web;
    private ValueCallback<Uri[]> fileCb;

    // ---- native Stockfish (the binary that ships with DroidFish) ----
    private final Map<Integer, NativeEng> engines = new ConcurrentHashMap<Integer, NativeEng>();
    private int nextId = 1;
    private volatile boolean nativeReady = false;
    private volatile String exePath, bigNet, smallNet;
    private volatile File engDir;
    private Thread prepThread;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT < 21) {
            Toast.makeText(this, "Android 5.0 or newer is required for this feature", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        prepThread = new Thread(new Runnable() {
            @Override
            public void run() {
                nativeReady = prepareNative();
            }
        });
        prepThread.start();
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#262522"));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return serve(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !HOST.equals(r.getUrl().getHost()) && openExternal(r.getUrl());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null)
                    fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    startActivityForResult(p.createIntent(), REQ_FILE);
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });

        String view = getIntent().getStringExtra("view");
        if (view == null)
            view = "rev";
        web.loadUrl("https://" + HOST + "/index.html#" + view);
    }

    private boolean openExternal(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (Exception ignore) {
        }
        return true;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE) {
            if (fileCb != null) {
                fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
                fileCb = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack())
            web.goBack();
        else
            finish();
    }

    @Override
    protected void onDestroy() {
        for (NativeEng e : engines.values())
            e.close();
        engines.clear();
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private WebResourceResponse serve(Uri u) {
        if (!HOST.equals(u.getHost()))
            return null;
        String p = u.getPath();
        if (p == null || p.equals("/"))
            p = "/index.html";
        try {
            InputStream in = getAssets().open("web" + p);
            String mime = mimeOf(p);
            boolean text = mime.startsWith("text/") || mime.endsWith("json") || mime.endsWith("svg+xml");
            return new WebResourceResponse(mime, text ? "utf-8" : null, in);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                                           Collections.<String, String>emptyMap(),
                                           new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String mimeOf(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }


    // ---------------------------------------------------------------- native engine
    private boolean prepareNative() {
        try {
            File dir = new File(getFilesDir(), "review_engine");
            if (!dir.exists() && !dir.mkdirs())
                return false;
            long stamp = getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime;
            File stampF = new File(dir, "stamp");
            File exe = new File(dir, "sf.exe");
            boolean fresh = !exe.exists() || !stampF.exists() || !String.valueOf(stamp).equals(readText(stampF));
            List<File> nets = new ArrayList<File>();
            String[] names = getAssets().list("");
            if (names != null) {
                for (String n : names) {
                    if (n.endsWith(".nnue")) {
                        File f = new File(dir, n);
                        if (fresh || !f.exists())
                            copyAsset(n, f);
                        nets.add(f);
                    }
                }
            }
            if (fresh) {
                copyAsset(EngineUtil.internalStockFishName(), exe);
                writeText(stampF, String.valueOf(stamp));
            }
            if (!exe.setExecutable(true, false) && !exe.canExecute())
                return false;
            File big = null, small = null;
            for (File f : nets) {
                if (big == null || f.length() > big.length()) {
                    if (big != null) small = big;
                    big = f;
                } else if (small == null || f.length() > small.length()) {
                    small = f;
                }
            }
            bigNet = big == null ? null : big.getAbsolutePath();
            smallNet = small == null ? null : small.getAbsolutePath();
            exePath = exe.getAbsolutePath();
            engDir = dir;
            return selfTest();
        } catch (Throwable t) {
            return false;
        }
    }

    /** Start the binary once and wait for "uciok" so a broken setup falls back to the WebAssembly engine. */
    private boolean selfTest() {
        final NativeEng e = new NativeEng(0);
        final boolean[] ok = new boolean[1];
        try {
            if (!e.startRaw())
                return false;
            Thread t = new Thread(new Runnable() {
                @Override
                public void run() {
                    try {
                        e.send("uci");
                        BufferedReader br = e.reader();
                        String line;
                        while ((line = br.readLine()) != null) {
                            if (line.startsWith("uciok")) {
                                ok[0] = true;
                                return;
                            }
                        }
                    } catch (IOException ignore) {
                    }
                }
            });
            t.start();
            t.join(8000);
        } catch (Throwable ex) {
            return false;
        } finally {
            e.close();
        }
        return ok[0];
    }

    private void copyAsset(String name, File to) throws IOException {
        InputStream in = getAssets().open(name);
        try {
            OutputStream out = new FileOutputStream(to);
            try {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0)
                    out.write(buf, 0, n);
            } finally {
                out.close();
            }
        } finally {
            in.close();
        }
    }

    private static String readText(File f) {
        try {
            InputStream in = new FileInputStream(f);
            try {
                byte[] b = new byte[(int) f.length()];
                int n = in.read(b);
                return n > 0 ? new String(b, 0, n, "UTF-8") : "";
            } finally {
                in.close();
            }
        } catch (IOException e) {
            return "";
        }
    }

    private static void writeText(File f, String s) throws IOException {
        OutputStream out = new FileOutputStream(f);
        try {
            out.write(s.getBytes("UTF-8"));
        } finally {
            out.close();
        }
    }

    private void toJs(int id, String line) {
        final String js = "window.__nativeOut&&window.__nativeOut(" + id + "," + JSONObject.quote(line) + ")";
        final WebView w = web;
        if (w == null)
            return;
        w.post(new Runnable() {
            @Override
            public void run() {
                if (web != null)
                    web.evaluateJavascript(js, null);
            }
        });
    }

    private class NativeEng {
        final int id;
        Process proc;
        OutputStream out;
        BufferedReader br;
        volatile boolean closed;

        NativeEng(int id) {
            this.id = id;
        }

        boolean startRaw() {
            try {
                ProcessBuilder pb = new ProcessBuilder(exePath);
                pb.directory(engDir);
                pb.redirectErrorStream(true);
                proc = pb.start();
                out = proc.getOutputStream();
                br = new BufferedReader(new InputStreamReader(proc.getInputStream(), "UTF-8"), 8192);
                if (bigNet != null)
                    send("setoption name EvalFile value " + bigNet);
                if (smallNet != null)
                    send("setoption name EvalFileSmall value " + smallNet);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        BufferedReader reader() {
            return br;
        }

        boolean start() {
            if (!startRaw())
                return false;
            Thread t = new Thread(new Runnable() {
                @Override
                public void run() {
                    pump();
                }
            });
            t.setDaemon(true);
            t.start();
            return true;
        }

        /** Forward engine output to JS; "info" lines are coalesced so the UI thread is not flooded. */
        private void pump() {
            Map<String, String> pend = new LinkedHashMap<String, String>();
            long last = 0;
            try {
                String line;
                while (!closed && (line = br.readLine()) != null) {
                    if (line.startsWith("info")) {
                        if (line.indexOf(" pv ") < 0 || line.indexOf(" score ") < 0)
                            continue;
                        int k = line.indexOf(" multipv ");
                        pend.put(k < 0 ? "1" : line.substring(k + 9, k + 10), line);
                        long now = System.currentTimeMillis();
                        if (now - last >= 120) {
                            flush(pend);
                            last = now;
                        }
                    } else {
                        flush(pend);
                        toJs(id, line);
                    }
                }
            } catch (IOException ignore) {
            }
        }

        private void flush(Map<String, String> pend) {
            for (String l : pend.values())
                toJs(id, l);
            pend.clear();
        }

        void send(String cmd) {
            try {
                synchronized (this) {
                    out.write((cmd + "\n").getBytes("UTF-8"));
                    out.flush();
                }
            } catch (IOException ignore) {
            }
        }

        void close() {
            closed = true;
            try {
                send("quit");
            } catch (Exception ignore) {
            }
            if (proc != null)
                proc.destroy();
        }
    }

    private class Bridge {
        @JavascriptInterface
        public void openInBoard(final String fenOrPgn) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Intent i = new Intent();
                    i.putExtra("fenpgn", fenOrPgn);
                    setResult(RESULT_OK, i);
                    finish();
                }
            });
        }

        @JavascriptInterface
        public boolean nativeOk() {
            try {
                if (prepThread != null)
                    prepThread.join();
            } catch (InterruptedException ignore) {
            }
            return nativeReady;
        }

        @JavascriptInterface
        public int engineStart() {
            if (!nativeReady)
                return -1;
            int id;
            synchronized (engines) {
                id = nextId++;
            }
            NativeEng e = new NativeEng(id);
            if (!e.start())
                return -1;
            engines.put(id, e);
            return id;
        }

        @JavascriptInterface
        public void engineSend(int id, String cmd) {
            NativeEng e = engines.get(id);
            if (e != null)
                e.send(cmd);
        }

        @JavascriptInterface
        public void engineStop(int id) {
            NativeEng e = engines.remove(id);
            if (e != null)
                e.close();
        }

        @JavascriptInterface
        public void close() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    finish();
                }
            });
        }
    }
}
