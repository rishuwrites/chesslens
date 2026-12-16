# ChessLens
Play (bots / pass-and-play), review chess.com games and PGNs, scan screenshots to FEN. Stockfish 19 (WASM) runs on-device.

## Web (GitHub Pages)
Settings -> Pages -> Deploy from branch (main, root).

## Android APK (GitHub Actions)
1. Push this folder to a GitHub repo (branch `main`).
2. Open the **Actions** tab -> **Build Android APK** (runs on every push, or press *Run workflow*).
3. When it finishes, open the run and download the artifact **ChessLens-debug-apk**, unzip, install `app-debug.apk`
   (allow "Install unknown apps" for your browser/file manager).

Credits: Stockfish (GPL-3.0), chess.js (BSD), Lichess cburnett piece set (GPLv2+/BSD), Capacitor (MIT).
