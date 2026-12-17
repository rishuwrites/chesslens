#!/usr/bin/env python3
"""Turns an upstream DroidFish checkout into ChessLens (DroidFish + Review/Scan).
usage: patch.py <droidfish dir> <repo root>"""
import os, re, shutil, sys

df, root = sys.argv[1], sys.argv[2]
app = os.path.join(df, 'DroidFishApp')
main = os.path.join(app, 'src/main')
jdir = os.path.join(main, 'java/org/petero/droidfish')

def edit(path, old, new, count=1):
    s = open(path, encoding='utf-8').read()
    n = s.count(old)
    if n < 1 or (count and n != count):
        sys.exit(f'PATCH FAILED: expected {count} match(es) of {old[:60]!r} in {path}, found {n}')
    open(path, 'w', encoding='utf-8').write(s.replace(old, new))

# 1) new activity
shutil.copy(os.path.join(root, 'android/ReviewActivity.java'), os.path.join(jdir, 'activities/ReviewActivity.java'))

# 2) manifest: register activity, rename file provider authority
man = os.path.join(main, 'AndroidManifest.xml')
edit(man, '        <provider',
     '        <activity android:name=".activities.ReviewActivity"\n'
     '                  android:label="@string/option_game_review"\n'
     '                  android:theme="@android:style/Theme.NoTitleBar"\n'
     '                  android:configChanges="orientation|screenSize|keyboardHidden|screenLayout|smallestScreenSize" />\n'
     '        <provider')
for dp, _, fs in os.walk(main):
    for f in fs:
        if f.endswith(('.java', '.xml')):
            p = os.path.join(dp, f)
            s = open(p, encoding='utf-8').read()
            if 'org.petero.droidfish.fileprovider' in s:
                open(p, 'w', encoding='utf-8').write(s.replace('org.petero.droidfish.fileprovider', 'com.chesslens.droidfish.fileprovider'))

# 3) strings + app name
st = os.path.join(main, 'res/values/strings.xml')
edit(st, '<string name="app_name">DroidFish</string>',
     '<string name="app_name">ChessLens</string>\n'
     '    <string name="option_game_review">Game Review (chess.com)</string>\n'
     '    <string name="option_scan_fen">Scan screenshot / FEN</string>')

# 3b) translated app names
import glob
for p in glob.glob(os.path.join(main, 'res/values-*/strings.xml')):
    t = open(p, encoding='utf-8').read()
    if '<string name="app_name">DroidFish</string>' in t:
        open(p, 'w', encoding='utf-8').write(t.replace('<string name="app_name">DroidFish</string>', '<string name="app_name">ChessLens</string>'))

# 4) drawer menu + result handling in DroidFish.java
d = os.path.join(jdir, 'DroidFish.java')
edit(d, '        FILE_MENU,\n        RESIGN,', '        FILE_MENU,\n        GAME_REVIEW,\n        SCAN_FEN,\n        RESIGN,')
edit(d, '            new DrawerItem(DrawerItemId.FILE_MENU, R.string.option_file),\n',
     '            new DrawerItem(DrawerItemId.FILE_MENU, R.string.option_file),\n'
     '            new DrawerItem(DrawerItemId.GAME_REVIEW, R.string.option_game_review),\n'
     '            new DrawerItem(DrawerItemId.SCAN_FEN, R.string.option_scan_fen),\n')
edit(d, '        case ABOUT:\n            showDialog(ABOUT_DIALOG);\n            break;\n',
     '        case GAME_REVIEW:\n        case SCAN_FEN: {\n'
     '            Intent ri = new Intent(DroidFish.this, org.petero.droidfish.activities.ReviewActivity.class);\n'
     '            ri.putExtra("view", id == DrawerItemId.SCAN_FEN ? "scan" : "rev");\n'
     '            startActivityForResult(ri, RESULT_REVIEW);\n'
     '            break;\n        }\n'
     '        case ABOUT:\n            showDialog(ABOUT_DIALOG);\n            break;\n')
edit(d, '    static private final int RESULT_EDITOPTIONS = 10;\n',
     '    static private final int RESULT_EDITOPTIONS = 10;\n    static private final int RESULT_REVIEW      = 11;\n')
edit(d, '        case RESULT_SAVE_PGN:\n            if (resultCode == RESULT_OK) {\n                long hash',
     '        case RESULT_REVIEW:\n            if (resultCode == RESULT_OK && data != null) {\n'
     '                String fenPgn = data.getStringExtra("fenpgn");\n                if (fenPgn != null) {\n'
     '                    try {\n                        int modeNr = ctrl.getGameMode().getModeNr();\n'
     '                        if ((modeNr != GameMode.ANALYSIS) && (modeNr != GameMode.EDIT_GAME))\n'
     '                            newGameMode(GameMode.EDIT_GAME);\n'
     '                        ctrl.setFENOrPGN(fenPgn, false);\n                        setBoardFlip(true);\n'
     '                    } catch (ChessParseError e) {\n'
     '                        DroidFishApp.toast(getParseErrString(e), Toast.LENGTH_SHORT);\n                    }\n'
     '                }\n            }\n            break;\n'
     '        case RESULT_SAVE_PGN:\n            if (resultCode == RESULT_OK) {\n                long hash')

# 5) gradle: own application id, version name, faster native build (arm only)
edit(os.path.join(app, 'build.gradle'), 'applicationId "org.petero.droidfish"', 'applicationId "com.chesslens.droidfish"')
edit(os.path.join(app, 'build.gradle'), 'versionName "1.90"', 'versionName "1.90-chesslens"')
edit(os.path.join(main, 'cpp/Application.mk'), 'APP_ABI := all', 'APP_ABI := arm64-v8a armeabi-v7a')

# 6) launcher icons: use plain PNG icons everywhere (drop adaptive-icon XML)
shutil.rmtree(os.path.join(main, 'res/mipmap-anydpi-v26'), ignore_errors=True)

# 7) offline web app
web = os.path.join(main, 'assets/web')
shutil.rmtree(web, ignore_errors=True)
os.makedirs(web)
for f in ['index.html', 'style.css', 'app.js', 'play.js', 'scan.js', 'logo.svg']:
    shutil.copy(os.path.join(root, f), web)
for dname in ['pieces', 'engine', 'vendor']:
    shutil.copytree(os.path.join(root, dname), os.path.join(web, dname))
print('ChessLens patch applied OK')
