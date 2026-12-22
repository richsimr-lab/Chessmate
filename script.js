import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm';
import { Engine } from './chess-engine.js';

const $ = id => document.getElementById(id);
const FILES = 'abcdefgh';
const GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
const icon = t => GLYPH[t] + '\uFE0E';

let start, headers = {}, moves = [], ply = 0, cur;
let flipped = false, selected = null, on = true, lines = [];
let edit = null, brush = null, drag = null, ghost = null, pending = null;

const game = (n = ply) => {
  const c = new Chess(start);
  moves.slice(0, n).forEach(m => c.move(m));
  return c;
};

const toast = msg => {
  $('toast').textContent = msg;
  $('toast').classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $('toast').classList.remove('show'), 2600);
};

const engine = new Engine({
  onStatus(text, failed) { $('status').textContent = text; $('retry').hidden = !failed; },
  onInfo(info, fen) { if (fen !== cur.fen()) return; lines[info.line - 1] = info; paint(); }
});

/* Board */
function render() {
  const last = !edit && ply ? cur.history({ verbose: true }).at(-1) : null;
  const targets = selected ? cur.moves({ square: selected, verbose: true }).map(m => m.to) : [];
  $('board').innerHTML = Array.from({ length: 64 }, (_, i) => {
    const j = flipped ? 63 - i : i, f = j % 8, r = 8 - Math.floor(j / 8), sq = FILES[f] + r;
    const p = edit ? edit[sq] : cur.get(sq);
    const cls = ['sq', (f + r) % 2 ? 'dark' : '', sq === selected ? 'sel' : '', targets.includes(sq) ? 'to' : '',
      last && (last.from === sq || last.to === sq) ? 'last' : '',
      !edit && p?.type === 'k' && p.color === cur.turn() && cur.inCheck() ? 'check' : ''].join(' ');
    return `<div class="${cls}" data-sq="${sq}">${i % 8 ? '' : `<small>${r}</small>`}${i > 55 ? `<em>${FILES[f]}</em>` : ''}${p ? `<span class="${p.color}">${icon(p.type)}</span>` : ''}</div>`;
  }).join('');
  $('bar').classList.toggle('flip', flipped);
}

function drawArrow(uci) {
  if (!uci) return $('arrow').innerHTML = '';
  const xy = s => {
    const f = FILES.indexOf(s[0]), r = +s[1];
    return flipped ? [7.5 - f, r - .5] : [f + .5, 8.5 - r];
  };
  const [a, b] = xy(uci), [c, d] = xy(uci.slice(2));
  $('arrow').innerHTML = `<defs><marker id="h" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs><line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke-width=".16" marker-end="url(#h)"/>`;
}

/* Analysis */
function toSan(pv) {
  const c = new Chess(cur.fen());
  try {
    return pv.slice(0, 8).map(u => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
  } catch { return []; }
}

const format = l => {
  const v = l.value * (cur.turn() === 'w' ? 1 : -1);
  if (l.type === 'mate') return { text: `${v < 0 ? '−' : ''}M${Math.abs(v)}`, pct: v > 0 ? 100 : 0 };
  return { text: (v > 0 ? '+' : '') + (v / 100).toFixed(2), pct: 100 / (1 + Math.exp(-v / 250)) };
};

function paint() {
  const top = lines[0];
  if (!top) return;
  const s = format(top);
  $('score').textContent = s.text;
  $('bar').firstChild.style.height = s.pct + '%';
  $('depth').textContent = `Depth ${top.depth}`;
  $('best').textContent = toSan(top.pv)[0] || '…';
  $('lines').innerHTML = lines.filter(Boolean).map(l => `<li><b>${format(l).text}</b> ${toSan(l.pv).join(' ')}</li>`).join('');
  drawArrow(top.pv[0]);
}

function analyse() {
  lines = [];
  drawArrow();
  $('lines').innerHTML = '';
  $('best').textContent = '…';
  $('score').textContent = '…';
  $('depth').textContent = 'Depth 0';
  if (edit) return engine.stop();
  if (cur.isGameOver()) {
    engine.stop();
    const mate = cur.isCheckmate(), whiteWon = cur.turn() === 'b';
    $('score').textContent = mate ? (whiteWon ? '1–0' : '0–1') : '½–½';
    $('bar').firstChild.style.height = (mate ? (whiteWon ? 100 : 0) : 50) + '%';
    $('best').textContent = 'none, game over';
  } else if (on) engine.analyse(cur.fen(), +$('strength').value);
  else engine.stop();
}

/* State */
function update() {
  cur = game();
  selected = null;
  render();
  analyse();
  const side = cur.turn() === 'w' ? 'White' : 'Black';
  const state = cur.isCheckmate() ? `Checkmate, ${side === 'White' ? 'Black' : 'White'} wins`
    : cur.isStalemate() ? 'Stalemate' : cur.isDraw() ? 'Draw'
    : `${side} to move${cur.inCheck() ? ', in check' : ''}`;
  const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const diff = cur.board().flat().reduce((t, p) => p ? t + value[p.type] * (p.color === 'w' ? 1 : -1) : t, 0);
  $('info').textContent = `${state}. Move ${cur.fen().split(' ')[5]}. Material: ${diff ? `${diff > 0 ? 'White' : 'Black'} +${Math.abs(diff)}` : 'level'}. Legal moves: ${cur.moves().length}.`;
  $('fen').value = cur.fen();
  const first = new Chess(start), black = first.turn() === 'b' ? 1 : 0, num = +first.fen().split(' ')[5];
  $('history').innerHTML = moves.map((m, i) => {
    const k = i + black, n = num + Math.floor(k / 2);
    return `<button data-ply="${i + 1}" class="${i + 1 === ply ? 'on' : ''}">${k % 2 ? (i ? '' : n + '… ') : n + '. '}${m}</button>`;
  }).join('') || 'No moves yet.';
}

function commit(san) {
  moves.length = ply;
  moves.push(san);
  ply++;
  update();
}

function reset(fen, list = [], head = {}) {
  start = fen; moves = list; headers = head; ply = list.length;
  edit = null; $('editor').hidden = true;
  update();
}

function tryMove(from, to) {
  const found = cur.moves({ square: from, verbose: true }).filter(m => m.to === to);
  if (!found.length) { selected = null; render(); return toast('Illegal move'); }
  if (found[0].promotion) { pending = found; return $('promo').showModal(); }
  commit(found[0].san);
}

/* Pointer input: tap or drag, mouse and touch */
const squareAt = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-sq]')?.dataset.sq;

$('board').onpointerdown = e => {
  const sq = e.target.closest('[data-sq]')?.dataset.sq;
  if (!sq) return;
  if (edit) {
    if (brush === 'x') delete edit[sq];
    else if (brush) edit[sq] = brush;
    else toast('Choose a piece first');
    return render();
  }
  if (selected && cur.moves({ square: selected, verbose: true }).some(m => m.to === sq)) return tryMove(selected, sq);
  const p = cur.get(sq);
  selected = p && p.color === cur.turn() ? sq : null;
  if (selected) drag = { sq, p, x: e.clientX, y: e.clientY };
  render();
};

document.onpointermove = e => {
  if (!drag) return;
  if (!ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
    ghost = document.body.appendChild(document.createElement('span'));
    ghost.className = `ghost ${drag.p.color}`;
    ghost.textContent = icon(drag.p.type);
  }
  if (ghost) Object.assign(ghost.style, { left: e.clientX + 'px', top: e.clientY + 'px' });
};

const drop = e => {
  if (!drag) return;
  const from = drag.sq, to = e.type === 'pointerup' && squareAt(e);
  ghost?.remove();
  drag = ghost = null;
  if (to && to !== from) tryMove(from, to);
};
document.onpointerup = document.onpointercancel = drop;

$('promo').onclick = e => {
  const p = e.target.dataset.p;
  if (!p) return;
  $('promo').close();
  commit(pending.find(m => m.promotion === p).san);
};

/* Typed moves */
$('entry').onsubmit = e => {
  e.preventDefault();
  const text = $('move').value.trim().replace(/0/g, 'O');
  if (!text || edit) return;
  for (const t of [text, text[0].toUpperCase() + text.slice(1)]) {
    try {
      const m = game().move(t);
      $('move').value = '';
      return commit(m.san);
    } catch { /* try the next spelling */ }
  }
  toast(`“${text}” is not a legal move here`);
};

/* Controls */
const go = n => { if (edit) return; ply = Math.max(0, Math.min(moves.length, n)); update(); };
$('prev').onclick = () => go(ply - 1);
$('next').onclick = () => go(ply + 1);
$('history').onclick = e => { const b = e.target.closest('[data-ply]'); if (b) go(+b.dataset.ply); };
$('undo').onclick = () => {
  if (edit || !ply) return toast('Nothing to undo');
  moves.length = --ply;
  update();
};
$('restart').onclick = () => reset();
$('flip').onclick = () => { flipped = !flipped; render(); if (lines[0]) drawArrow(lines[0].pv[0]); };
$('toggle').onclick = () => {
  on = !on;
  $('toggle').textContent = on ? 'Pause analysis' : 'Resume analysis';
  analyse();
  if (!on) $('status').textContent = 'Analysis paused';
};
$('strength').onchange = analyse;
$('retry').onclick = () => { engine.load(); analyse(); };

/* Board editor */
const palette = ['w', 'b'].flatMap(color => Object.keys(GLYPH).map(type => ({ color, type })));
$('palette').innerHTML = palette.map((p, i) => `<button data-i="${i}" class="${p.color}" aria-label="${p.color}${p.type}">${icon(p.type)}</button>`).join('') + '<button data-i="x">Erase</button>';
$('palette').onclick = e => {
  const b = e.target.closest('[data-i]');
  if (!b) return;
  brush = b.dataset.i === 'x' ? 'x' : palette[b.dataset.i];
  [...$('palette').children].forEach(c => c.classList.toggle('on', c === b));
};
$('clear').onclick = () => { edit = {}; selected = null; $('editor').hidden = false; render(); analyse(); };
$('cancel').onclick = () => { edit = null; $('editor').hidden = true; update(); };

// Throws if the position is unusable (Stockfish can crash on illegal ones)
function validate(fen) {
  new Chess(fen);
  const parts = fen.split(/\s+/);
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  if (new Chess(parts.join(' ')).inCheck()) throw new Error('the side not to move is in check');
}

$('use').onclick = () => {
  const rows = [8, 7, 6, 5, 4, 3, 2, 1].map(r => [...FILES].map(f => {
    const p = edit[f + r];
    return p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '1';
  }).join('').replace(/1+/g, s => s.length));
  const fen = `${rows.join('/')} ${$('side').value} - - 0 1`;
  try { validate(fen); reset(fen); } catch (e) { toast(`Invalid position: ${e.message}`); }
};

/* FEN and PGN */
const copy = text => Promise.resolve(navigator.clipboard?.writeText(text) ?? Promise.reject())
  .then(() => toast('Copied'), () => toast('Copy blocked: select the text and copy it'));

$('loadFen').onclick = () => {
  const fen = $('fen').value.trim();
  try { validate(fen); reset(fen); toast('Position loaded'); } catch (e) { toast(`Invalid FEN: ${e.message}`); }
};
$('copyFen').onclick = () => copy($('fen').value);

function importPgn(text) {
  try {
    if (!text.trim()) throw new Error('the box is empty');
    const c = new Chess();
    c.loadPgn(text);
    const head = c.header();
    if (head.FEN) validate(head.FEN);
    reset(head.FEN || undefined, c.history(), head);
    toast('Game imported');
  } catch (e) { toast(`Invalid PGN: ${e.message}`); }
}

function makePgn() {
  const c = game(moves.length);
  Object.entries(headers).forEach(([k, v]) => { if (v && k !== 'FEN' && k !== 'SetUp') c.header(k, v); });
  return c.pgn();
}

$('importPgn').onclick = () => importPgn($('pgn').value);
$('exportPgn').onclick = () => { $('pgn').value = makePgn(); copy($('pgn').value); };
$('savePgn').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([makePgn()], { type: 'application/x-chess-pgn' }));
  a.download = 'chessmind-game.pgn';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('file').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  $('pgn').value = await f.text();
  importPgn($('pgn').value);
  e.target.value = '';
};

/* Shortcuts */
document.onkeydown = e => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('promo').open || e.target.matches('input,textarea,select')) return;
  const keys = { ArrowLeft: 'prev', ArrowRight: 'next', u: 'undo', r: 'restart', f: 'flip', a: 'toggle' };
  const id = keys[e.key] || keys[e.key.toLowerCase()];
  if (id) { e.preventDefault(); $(id).click(); }
  else if (e.key === '/') { e.preventDefault(); $('move').focus(); }
};

engine.load();
update();
