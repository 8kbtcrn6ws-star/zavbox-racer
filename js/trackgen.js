// Draw-your-own-track: turn 1..3 hand-drawn strokes into a smooth, valid closed circuit. Pure functions (no DOM/three),
// so it runs in node for tests. Coordinates: strokes in "guide units" (guide loop = ellipse 1.4 x 0.85, y down = +z).
export const GUIDE = { rx: 1.4, ry: 0.85 };
export const guideAt = f => { const a = f * Math.PI * 2; return [GUIDE.rx * Math.cos(a), GUIDE.ry * Math.sin(a)]; };
export const segmentsFor = n => Array.from({ length: n }, (_, k) => [k / n, (k + 1) / n]);
const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const LIMITS = { length: 2000, minLen: 1200, minR: 34, clear: 40, spacing: 8 };

function rng(seed) { let s = (seed >>> 0) || 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
export function arc(f0, f1, n = 24, wob = 0, seed = 1) { const r = rng(seed), out = []; for (let i = 0; i <= n; i++) { const f = f0 + (f1 - f0) * i / n, [x, y] = guideAt(f), w = 1 + wob * Math.sin(f * Math.PI * 2 * 3 + r() * 6) ; out.push([x * w, y * w]); } return out; }
function polyLen(p, closed = true) { let L = 0; for (let i = 0; i < p.length - (closed ? 0 : 1); i++) L += D(p[i], p[(i + 1) % p.length]); return L; }
export function resample(p, step) { // closed polyline -> evenly spaced
  const L = polyLen(p), n = Math.max(8, Math.round(L / step)), out = []; let i = 0, acc = 0;
  for (let k = 0; k < n; k++) { const target = k * L / n;
    while (acc + D(p[i % p.length], p[(i + 1) % p.length]) < target && i < p.length * 2) { acc += D(p[i % p.length], p[(i + 1) % p.length]); i++; }
    const a = p[i % p.length], b = p[(i + 1) % p.length], seg = D(a, b) || 1, t = (target - acc) / seg; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  return out;
}
function scaleTo(p, L) { const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length, k = L / polyLen(p); return p.map(q => [(q[0] - cx) * k, (q[1] - cy) * k]); }
export function radii(p) { const n = p.length, r = new Float64Array(n); for (let i = 0; i < n; i++) { const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
  const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); r[i] = cross === 0 ? 1e9 : D(a, b) * D(b, c) * D(a, c) / (2 * Math.abs(cross)); } return r; }
function smoothPass(p, w = 0.5) { const n = p.length; return p.map((q, i) => { const a = p[(i - 1 + n) % n], b = p[(i + 1) % n]; return [q[0] * (1 - w) + (a[0] + b[0]) * w / 2, q[1] * (1 - w) + (a[1] + b[1]) * w / 2]; }); }
function segX(a, b, c, d) { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); }
export function validate(p, lim = LIMITS) {
  const n = p.length, L = polyLen(p), sp = L / n, r = radii(p); let minR = Infinity; for (const v of r) minR = Math.min(minR, v);
  let crossings = 0; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (segX(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) crossings++; }
  let minClear = Infinity; const skip = Math.ceil(130 / sp);
  for (let i = 0; i < n; i++) for (let j = i + skip; j < n; j++) { if (n - (j - i) < skip) continue; minClear = Math.min(minClear, D(p[i], p[j])); }
  const ok = crossings === 0 && minClear >= lim.clear && minR >= lim.minR * 0.97 && L >= lim.minLen;
  return { ok, length: Math.round(L), minR: Math.round(minR), minClear: Math.round(minClear), crossings };
}
function process(raw, lim) { // scale, resample, smooth until corners are drivable
  let p = resample(scaleTo(raw, lim.length), lim.spacing);
  for (let pass = 0; pass < 400; pass++) { let m = Infinity; for (const v of radii(p)) m = Math.min(m, v); if (m >= lim.minR && pass >= 6) break; p = scaleTo(smoothPass(p), lim.length); if (pass % 10 === 9) p = resample(p, lim.spacing); }
  return resample(p, lim.spacing);
}
// strokes: [{ f0, f1, pts: [[x,y],...] } | null] in order around the guide. Missing/short pieces follow the guide.
export function stitch(strokes, n) {
  const segs = segmentsFor(n), out = [];
  segs.forEach(([f0, f1], k) => {
    const s = strokes[k]; let pts = s && s.pts && s.pts.length >= 3 ? s.pts.map(q => [+q[0], +q[1]]).filter(q => isFinite(q[0]) && isFinite(q[1])) : null;
    if (pts && pts.length >= 3) { const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]); if (Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 0.2) pts = null; }
    if (pts && pts.length >= 3) { const A = guideAt(f0), B = guideAt(f1); if (D(pts[0], A) + D(pts[pts.length - 1], B) > D(pts[0], B) + D(pts[pts.length - 1], A)) pts.reverse(); }
    else pts = arc(f0, f1, 24, 0.06, k + 3);
    out.push(...pts);
  });
  return out;
}
export function generate(strokes, n, opts = {}) {
  const lim = { ...LIMITS, ...opts }, raw = stitch(strokes, n), guide = raw.map((q, i) => guideAt(i / raw.length)); // guide point at the same fraction
  const tries = [0, 0.25, 0.5, 0.75], log = [];
  for (const t of tries) {
    const mix = raw.map((q, i) => { const g = guideAt(fracOf(raw, i)); return [q[0] * (1 - t) + g[0] * t, q[1] * (1 - t) + g[1] * t]; });
    const p = process(mix, lim), v = validate(p, lim); log.push({ blend: t, ...v });
    if (v.ok) return finish(p, v, t === 0 ? 'as drawn' : `straightened ${Math.round(t * 100)}% toward the guide`, log);
  }
  const p = process(arc(0, 1, 96, 0.08, 11).slice(0, -1), lim), v = validate(p, lim); log.push({ blend: 'fallback', ...v });
  return finish(p, v, 'replaced by a safe generated loop', log);
}
function fracOf(raw, i) { // fraction around the loop by arc length
  if (!raw._cum) { const c = [0]; for (let k = 1; k < raw.length; k++) c.push(c[k - 1] + D(raw[k - 1], raw[k])); raw._cum = c; raw._L = c[c.length - 1] + D(raw[raw.length - 1], raw[0]); }
  return raw._cum[i] / raw._L;
}
function finish(p, v, fix, log) {
  // start/finish on the straightest 140 m stretch; control points every ~24 m with gentle elevation
  const n = p.length, r = radii(p), win = Math.round(70 / LIMITS.spacing); let best = 0, bs = -1;
  for (let i = 0; i < n; i++) { let s = 0; for (let k = -win; k <= win; k++) s += 1 / Math.max(1, r[(i + k + n) % n]); if (bs < 0 || s < bs) { bs = s; best = i; } }
  const startP = p[(best + Math.round(30 / LIMITS.spacing)) % n];
  const pts = []; for (let i = 0; i < n; i += 3) { const f = i / n; pts.push([+p[i][0].toFixed(1), +p[i][1].toFixed(1), +(3.5 + 3 * Math.sin(f * Math.PI * 4 + 1) + 2 * Math.sin(f * Math.PI * 2 + 0.3)).toFixed(1)]); }
  return { pts, start: [+startP[0].toFixed(1), +startP[1].toFixed(1)], poly: p, fix, ...v, log };
}
export function customDef(gen, base) {
  return { ...base, id: 'custom', name: 'Your Circuit', sub: `Drawn by you · ${(gen.length / 1000).toFixed(2)} km`, time: 'Midday', laps: base.laps || 3,
    pts: gen.pts, start: gen.start, custom: true, trees: Math.min(base.trees ?? 1, 0.8) };
}
