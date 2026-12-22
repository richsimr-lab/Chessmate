// Runs Stockfish (WebAssembly, single-threaded lite) in a Web Worker over UCI.
const ENGINE_BASE = 'https://cdn.jsdelivr.net/npm/stockfish@18.0.0/bin/stockfish-18-lite-single';

export class Engine {
  constructor(handlers) { Object.assign(this, handlers); }

  async load() {
    this.worker?.terminate();
    clearTimeout(this.timer);
    this.ready = this.busy = false;
    this.stopping = false;
    this.onStatus('Loading Stockfish…');
    try {
      // Pin both matching assets. Avoid the jsDelivr package-metadata API, which
      // can fail independently even when the actual engine CDN is available.
      const jsUrl = `${ENGINE_BASE}.js`;
      const wasmUrl = `${ENGINE_BASE}.wasm`;
      const blob = URL.createObjectURL(new Blob(
        [`importScripts(${JSON.stringify(jsUrl)})`],
        { type: 'text/javascript' }
      ));
      // Stockfish's worker glue reads its WASM URL from the worker URL hash.
      this.worker = new Worker(`${blob}#${encodeURIComponent(wasmUrl)}`);
      this.worker.onerror = () => this.fail('could not start or crashed');
      this.worker.onmessageerror = () => this.fail('invalid engine response');
      this.worker.onmessage = e => this.read(String(e.data));
      this.timer = setTimeout(() => this.fail('timed out'), 60000);
      this.send('uci');
    } catch (e) { this.fail(e.message); }
  }

  fail(reason) {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.ready = this.busy = false;
    this.onStatus(`Engine error: ${reason}`, true);
  }

  send(cmd) { this.worker?.postMessage(cmd); }

  read(line) {
    if (line === 'uciok') { this.send('setoption name MultiPV value 3'); this.send('isready'); }
    else if (line === 'readyok') { clearTimeout(this.timer); this.ready = true; this.onStatus('Engine ready'); this.next(); }
    else if (line.startsWith('bestmove')) {
      this.busy = false;
      if (this.queued) this.next();
      else if (this.current) this.onStatus('Analysis complete');
    } else if (this.busy && !this.stopping) {
      const m = line.match(/ depth (\d+) .*multipv (\d+) score (cp|mate) (-?\d+) (?!lower|upper).*? pv (.+)/);
      if (m) this.onInfo({ depth: +m[1], line: +m[2], type: m[3], value: +m[4], pv: m[5].split(' ') }, this.current.fen);
    }
  }

  analyse(fen, depth) {
    this.queued = { fen, depth };
    if (this.busy) { this.stopping = true; this.send('stop'); }
    else if (this.ready) this.next();
  }

  next() {
    if (!this.queued) return;
    this.current = this.queued; this.queued = null;
    this.busy = true; this.stopping = false;
    this.onStatus('Analysing…');
    this.send(`position fen ${this.current.fen}`);
    this.send(`go depth ${this.current.depth}`);
  }

  stop() {
    this.queued = this.current = null;
    if (this.busy) { this.stopping = true; this.send('stop'); }
  }
}
