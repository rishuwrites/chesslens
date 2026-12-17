# ChessLens
Website (GitHub Pages) + Android app built on **DroidFish** (GPL-3.0) by Peter Österlund.

* **Website**: Settings -> Pages -> Deploy from branch (main, root).
* **Android app**: the workflow `.github/workflows/android.yml` downloads DroidFish at a pinned commit, applies
  `android/patch.py` (adds *Game Review (chess.com)* and *Scan screenshot / FEN* to DroidFish's menu, new app name/icon),
  bundles this website offline inside the app, and builds an APK. Open **Actions -> Build ChessLens APK -> latest run ->
  Artifacts -> ChessLens-APK**.

All of DroidFish stays intact: play vs Stockfish with adjustable strength, two-player mode, analysis with multiple lines,
opening books, endgame tablebases, PGN/FEN import and export, board editor, clocks, and more.

License: GPL-3.0 (see LICENSE). Credits: DroidFish & Stockfish (GPL-3.0), chess.js (BSD), Lichess cburnett pieces (GPLv2+/BSD).
