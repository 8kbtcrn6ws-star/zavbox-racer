// Draw-your-own-track screen (TV side): phones (1-3) or the mouse draw pieces of the loop over a dotted guide,
// then trackgen.js stitches/validates/fixes it and main.js builds and races it.
import { guideAt, segmentsFor, generate } from './trackgen.js';
import { ensureLink, onPhone, sendPhone, phoneOrder, roomInfo } from './phone-link.js';
const COLS = ['#f5b94a', '#5fd0ff', '#ff7ab8'];
export function createDraw({ input, $, onBuild }) {
  const cv = $('draw-cv'), g = cv.getContext('2d');
  let nChosen = 0, n = 1, strokes = [], owner = [], cur = null, preview = null, open = false, unsub = null, busy = false;
  const view = () => { const W = cv.width, H = cv.height, R = Math.min(W / (2 * 1.62), H / (2 * 1.05)); return { W, H, R, cx: W / 2, cy: H / 2 }; };
  const toPx = ([x, y]) => { const v = view(); return [v.cx + x * v.R, v.cy + y * v.R]; };
  const toU = (px, py) => { const v = view(); return [+((px - v.cx) / v.R).toFixed(3), +((py - v.cy) / v.R).toFixed(3)]; };
  const msg = t => { $('draw-msg').textContent = t; };
  function assign() {
    const ph = phoneOrder(); n = Math.max(1, Math.min(3, nChosen || ph.length || 1));
    if (strokes.length !== n) { strokes = new Array(n).fill(null); preview = null; }
    owner = segmentsFor(n).map((_, k) => ph[k] || 'tv');
    const segs = segmentsFor(n);
    ph.forEach((id, k) => sendPhone(id, k < n ? { t: 'draw', slot: k + 1, n, f0: segs[k][0], f1: segs[k][1], done: !!strokes[k] } : { t: 'wait', n }));
    $('draw-n').textContent = n + (nChosen ? '' : ' (auto)');
    $('draw-players').innerHTML = owner.map((o, k) => `<li><i style="background:${COLS[k]}"></i>Piece ${k + 1}: ${o === 'tv' ? 'mouse / Random' : 'phone ' + (ph.indexOf(o) + 1)} ${strokes[k] ? '✓' : '…'}</li>`).join('');
    render();
  }
  function render() {
    const { W, H } = view(); g.clearRect(0, 0, W, H); g.fillStyle = '#16301f'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 1; for (let x = 0; x < W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    const segs = segmentsFor(n);
    segs.forEach(([f0, f1], k) => { g.setLineDash([6, 10]); g.lineWidth = 3; g.strokeStyle = COLS[k] + '88'; g.beginPath(); for (let i = 0; i <= 60; i++) { const [x, y] = toPx(guideAt(f0 + (f1 - f0) * i / 60)); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); g.setLineDash([]);
      const a = toPx(guideAt(f0)), b = toPx(guideAt(f1)); g.fillStyle = '#3ddc84'; g.beginPath(); g.arc(a[0], a[1], 9, 0, 7); g.fill(); g.fillStyle = '#ff5a5a'; g.beginPath(); g.arc(b[0] - 0, b[1], 6, 0, 7); g.fill(); });
    const line = (pts, w, c) => { if (!pts || pts.length < 2) return; g.lineWidth = w; g.strokeStyle = c; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => { const [x, y] = toPx(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
    strokes.forEach((s, k) => s && line(s.pts, 7, COLS[k]));
    if (cur) line(cur.pts, 7, COLS[cur.k]);
    if (preview) { // the built circuit, fitted to the canvas
      const p = preview.poly, xs = p.map(q => q[0]), ys = p.map(q => q[1]), mx = Math.min(...xs), Mx = Math.max(...xs), mz = Math.min(...ys), Mz = Math.max(...ys);
      const sc = Math.min((W - 80) / (Mx - mx), (H - 80) / (Mz - mz)), X = x => W / 2 + (x - (mx + Mx) / 2) * sc, Y = y => H / 2 + (y - (mz + Mz) / 2) * sc;
      g.fillStyle = 'rgba(8,12,18,0.72)'; g.fillRect(0, 0, W, H);
      for (const [w, c] of [[16, '#0b0d10'], [11, '#4a4f57'], [2, '#ffffff']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); g.closePath(); g.stroke(); }
      g.fillStyle = '#f5b94a'; g.fillRect(X(preview.start[0]) - 6, Y(preview.start[1]) - 6, 12, 12);
    }
  }
  const freePiece = (u) => { for (let k = 0; k < n; k++) if (owner[k] === 'tv' && !strokes[k]) return k;
    let best = 0, bd = 1e9; segmentsFor(n).forEach(([f0, f1], k) => { for (let i = 0; i <= 20; i++) { const q = guideAt(f0 + (f1 - f0) * i / 20), d = Math.hypot(q[0] - u[0], q[1] - u[1]); if (d < bd) { bd = d; best = k; } } }); return best; };
  const ev = e => { const r = cv.getBoundingClientRect(); return toU((e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height); };
  cv.addEventListener('pointerdown', e => { if (!open || busy) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); preview = null; const u = ev(e); cur = { k: freePiece(u), pts: [u] }; render(); });
  cv.addEventListener('pointermove', e => { if (!cur) return; const u = ev(e), l = cur.pts[cur.pts.length - 1]; if (Math.hypot(u[0] - l[0], u[1] - l[1]) > 0.015) { cur.pts.push(u); render(); } });
  const up = () => { if (!cur) return; if (cur.pts.length >= 3) setStroke(cur.k, cur.pts, 'mouse'); cur = null; render(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  function setStroke(k, pts, who) { if (k < 0 || k >= n) return; strokes[k] = { pts: pts.slice(0, 600) }; preview = null; msg(`Piece ${k + 1} drawn${who ? ' (' + who + ')' : ''}.`); assign(); }
  function randomPiece(k) { const [f0, f1] = segmentsFor(n)[k], amp = [0, 0, 0.1 + Math.random() * 0.12, 0.05 + Math.random() * 0.1, 0.04 + Math.random() * 0.06, 0.03], ph = amp.map(() => Math.random() * 6.3);
    const pts = []; for (let i = 0; i <= 40; i++) { const f = f0 + (f1 - f0) * i / 40; let r = 1; for (let h = 2; h < 6; h++) r += amp[h] * Math.sin(h * f * Math.PI * 2 + ph[h]); const [x, y] = guideAt(f); pts.push([x * r, y * r]); } return pts; }
  const api = {
    async open() { open = true; preview = null; busy = false; msg('Draw your piece from the green dot to the red dot, or press Random.');
      try { await ensureLink(input); const ri = roomInfo(); $('draw-qr').innerHTML = ri.qrSvg; $('draw-room').textContent = 'Room ' + ri.code + ' · scan to draw on a phone (up to 3).'; }
      catch { $('draw-room').textContent = 'Phone link unavailable here; draw with the mouse or press Random.'; }
      if (!unsub) unsub = onPhone((id, d) => { if (!open) return; if (d.t === 'join' || d.t === 'leave') assign();
        else if (d.t === 'stroke') { const k = phoneOrder().indexOf(id); if (k >= 0 && k < n && Array.isArray(d.pts)) { setStroke(k, d.pts.filter(p => Array.isArray(p) && p.length === 2).map(p => [+p[0], +p[1]]), 'phone ' + (k + 1)); sendPhone(id, { t: 'got', slot: k + 1 }); } } });
      assign(); },
    close() { open = false; cur = null; },
    pieces() { nChosen = nChosen >= 3 ? 0 : nChosen + 1; strokes = []; assign(); },
    random() { for (let k = 0; k < n; k++) if (!strokes[k] || owner[k] === 'tv') strokes[k] = { pts: randomPiece(k) }; preview = null; msg('Random pieces added. Press Build & race, or draw over any piece.'); assign(); },
    clear() { strokes = new Array(n).fill(null); preview = null; msg('Cleared.'); assign(); },
    async build() { if (busy) return; busy = true;
      const gen = generate(strokes, n); preview = gen; render();
      msg(`${(gen.length / 1000).toFixed(2)} km · tightest corner ${gen.minR} m · ${gen.fix}. Building…`);
      await new Promise(r => setTimeout(r, 900)); busy = false; onBuild(gen); return gen; },
    stroke(k, pts) { setStroke(k, pts, 'test'); },
    info: () => ({ n, strokes: strokes.map(s => s ? s.pts.length : 0), owner: owner.slice(), preview: preview && { length: preview.length, minR: preview.minR, minClear: preview.minClear, fix: preview.fix, ok: preview.ok } })
  };
  return api;
}
