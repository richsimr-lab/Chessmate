# ChessMind AI
Local chess practice and game review with Stockfish 18 (lite) and chess.js 1.4.0.

No build step. Internet is needed to load the engine (several MB), chess.js and the font from CDNs.
Opening index.html directly will NOT work; serve the folder.

## Android phone (Termux)
1. Install Termux from F-Droid, then run:
       termux-setup-storage
       pkg install python unzip
2. Unzip and serve:
       unzip ~/storage/downloads/chessmind-ai.zip -d ~/chessmind
       cd ~/chessmind && python -m http.server 8000
3. Open http://localhost:8000 in your browser. Keep Termux running.

## Computer
Unzip, run `python -m http.server 8000` in the folder, open http://localhost:8000.

## iPhone, or no terminal
Upload the files to any static host (for example GitHub Pages) and open its link.

## Troubleshooting
Engine error: check the connection and ad/script blockers, then tap "Retry engine".

## Notes
- Board editor positions have no castling rights.
- Stockfish.js is GPLv3: https://github.com/nmrugg/stockfish.js
- For practice and review only, never for help during live rated games.

## Engine loading

The app uses the pinned Stockfish 18.0.0 `lite-single` WebAssembly build. The
worker loads the matching JavaScript and WASM files from jsDelivr and passes the
WASM URL through the worker URL hash, as expected by Stockfish.js. This avoids
a separate jsDelivr package-metadata lookup. A network connection is still
required for Stockfish, chess.js, and the optional Google Font.

If you deploy the site, keep it on HTTPS (GitHub Pages does this automatically)
and retain the worker/WASM CDN URLs in `chess-engine.js` as a matching pair.
