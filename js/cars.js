import { buildHypercar, paintHyperSkin } from './hypercar.js';
// Original car designs (no real brands). Bodies are lofted cross-sections; every car is merged into
// 4 body draw calls (paint, detail atlas, glass, tail lights) + 2 per wheel (spinning wheel, brake) = 12.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Handling specs. accel: m/s^2 from rest, top: m/s, brake: m/s^2, grip: lateral g, steer: lock (rad), slide: how readily the rear lets go.
export const CARS = [
  { id: 'hyper', name: 'Zavbox H-08', cls: 'Endurance Hypercar', blurb: 'Closed-cockpit prototype built for 24-hour racing. Huge downforce, fierce brakes, the fastest car here.', hyper: true,
    accel: 10.2, top: 92, brake: 19, grip: 1.78, steer: 0.5, slide: 0.8, mass: 1030,
    paints: ['#7a1218', '#f2f2f2', '#101215', '#0e4fd6', '#f5b94a', '#16a34a'], stripes: 'brush' },
  { id: 'vireo', name: 'Vireo GT', cls: 'Grand Tourer', blurb: 'Front-engined coupé. Balanced and forgiving, the one to learn on.',
    accel: 8.6, top: 76, brake: 15, grip: 1.45, steer: 0.52, slide: 0.9, mass: 1350,
    paints: ['#1f5fd6', '#c81d25', '#f0f0ec', '#121418', '#f4b41a', '#2b8a3e'], stripes: 'twin' },
  { id: 'kestrel', name: 'Kestrel R', cls: 'Mid-engine Supercar', blurb: 'Low, light and very fast. Highest top speed, needs a gentle touch.',
    accel: 9.4, top: 85, brake: 16, grip: 1.38, steer: 0.48, slide: 1.15, mass: 1250,
    paints: ['#e8501a', '#9be15d', '#ececec', '#7a1fd6', '#101214', '#d61f69'], stripes: 'none', wing: true },
  { id: 'mako', name: 'Mako RS', cls: 'Rally Hatch', blurb: 'Short and nimble. Huge grip and brakes, lower top speed.',
    accel: 9.8, top: 66, brake: 17.5, grip: 1.62, steer: 0.6, slide: 0.75, mass: 1150,
    paints: ['#f2f2f2', '#0d6efd', '#ffd400', '#dc3545', '#20c997', '#343a40'], stripes: 'side', roofWing: true },
  { id: 'atlas', name: 'Atlas V8', cls: 'Muscle Coupé', blurb: 'Heavy, loud, big top speed. Brakes late at your peril. Loves to slide.',
    accel: 8.1, top: 81, brake: 12.5, grip: 1.33, steer: 0.5, slide: 1.35, mass: 1600,
    paints: ['#0b3d2e', '#b8860b', '#8b0000', '#f5f5f5', '#1c1c1c', '#3a6ea5'], stripes: 'twin' }
];

// body keyframes: [t (rear->front), halfWidth, yTop, taper]. cockpit: driver eye [x, y, z] (right-hand drive = -x).
const DESIGNS = {
  vireo: { L: 4.6, H: 1.25, base: 0.24, wheelT: [0.2, 0.76], track: 0.82, r: 0.34,
    body: [[0, .76, .75, .28], [.04, .95, .88, .22], [.2, 1.01, .92, .18], [.45, .95, .87, .18], [.74, .99, .81, .18], [.93, .92, .67, .28], [1, .68, .51, .48]],
    cabin: [[.24, .66, .83, .4], [.33, .72, 1.20, .38], [.5, .75, 1.26, .36], [.6, .74, 1.15, .36], [.7, .72, .81, .4]],
    rim: { spokes: 6, twin: true, slot: 'rimSilver' }, cal: 'calRed', seat: 'leather', accent: 'leather', eye: [-0.36, 1.02, 0.08] },
  kestrel: { L: 4.5, H: 1.07, base: 0.20, wheelT: [0.2, 0.79], track: 0.85, r: 0.35,
    body: [[0, .84, .77, .22], [.04, 1.01, .87, .16], [.2, 1.04, .90, .16], [.42, .97, .81, .18], [.62, .97, .69, .22], [.8, .98, .61, .22], [.95, .92, .45, .28], [1, .82, .37, .32]],
    cabin: [[.3, .55, .79, .5], [.38, .66, 1.07, .42], [.5, .7, 1.09, .38], [.6, .68, 0.95, .4], [.72, .6, .65, .5]],
    rim: { spokes: 7, twin: true, slot: 'rimDark' }, cal: 'calYellow', seat: 'seat', accent: 'seatRed', eye: [-0.33, 0.90, 0.0] },
  mako: { L: 4.0, H: 1.40, base: 0.24, wheelT: [0.15, 0.82], track: 0.82, r: 0.33,
    body: [[0, .88, .90, .18], [.03, .95, .93, .16], [.15, .99, .93, .18], [.45, .94, .89, .18], [.8, .98, .81, .2], [.95, .90, .69, .28], [1, .72, .57, .42]],
    cabin: [[.03, .74, .87, .3], [.07, .78, 1.33, .3], [.4, .8, 1.38, .3], [.58, .78, 1.25, .32], [.7, .74, .83, .4]],
    rim: { spokes: 6, twin: true, slot: 'rimWhite' }, cal: 'calRed', seat: 'seat', accent: 'seatBlue', eye: [-0.36, 1.10, -0.04] },
  atlas: { L: 4.85, H: 1.28, base: 0.24, wheelT: [0.19, 0.78], track: 0.85, r: 0.35,
    body: [[0, .82, .81, .18], [.03, .99, .91, .13], [.19, 1.04, .93, .13], [.45, .97, .89, .13], [.78, 1.00, .88, .13], [.95, .96, .81, .18], [1, .82, .65, .32]],
    cabin: [[.18, .62, .85, .45], [.3, .7, 1.07, .4], [.48, .74, 1.27, .36], [.56, .74, 1.19, .36], [.64, .7, .85, .4]],
    rim: { spokes: 6, twin: true, slot: 'rimSilver' }, cal: 'calBlack', seat: 'leather', accent: 'seat', eye: [-0.36, 1.04, -0.19] }
};

export function interp(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t <= b[0]) { let u = (t - a[0]) / (b[0] - a[0]); u = u * u * (3 - 2 * u); return a.slice(1).map((v, k) => v + (b[k + 1] - v) * u); }
  }
  return keys[keys.length - 1].slice(1);
}
const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

// Loft: sections along z, superellipse cross-sections. colorFn(x,y,z,yb,yt) -> [r,g,b] vertex color.
// opts.round (0..1): how much the ends are pinched/rounded (1 = soft, 0 = crisp cut ends).
export function loft(L, keys, ybFn, opts, colorFn) {
  const S = opts.sections || 64, R = opts.ring || 36, n = opts.n || 3.2, nt = opts.nt || 3.0, rnd = opts.round ?? 1;
  const pos = [], col = [], idx = [];
  const t0 = keys[0][0], t1 = keys[keys.length - 1][0];
  for (let i = 0; i <= S; i++) {
    const t = t0 + (t1 - t0) * i / S, z = (t - 0.5) * L;
    let [w, yt, taper] = interp(keys, t);
    let yb = ybFn(t);
    const endF = Math.min(1, Math.sin(Math.min(1, (i / S)) * Math.PI) * (rnd > 0 ? 11 / rnd : 1e9));
    const ef = 1 - rnd * (1 - Math.pow(Math.min(1, endF), 0.5));
    w *= 0.55 + 0.45 * ef; const ym = yb + (yt - yb) * 0.42; const ytE = ym + (yt - ym) * (0.75 + 0.25 * ef); const ybE = ym - (ym - yb) * (0.7 + 0.3 * ef);
    for (let j = 0; j < R; j++) {
      const a = j / R * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const up = s > 0;
      const x = w * sp(c, 2 / n) * (up ? (1 - taper * Math.pow(s, 1.5)) : 1);
      const y = up ? ym + (ytE - ym) * sp(s, 2 / nt) : ym + (ym - ybE) * sp(s, 2 / n);
      pos.push(x, y, z);
      col.push(...(colorFn ? colorFn(x, y, z, yb, yt, w) : [1, 1, 1]));
    }
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) {
    const a = i * R + j, b = i * R + (j + 1) % R, c = (i + 1) * R + j, d = (i + 1) * R + (j + 1) % R;
    idx.push(a, b, c, b, d, c);
  }
  const capR = pos.length / 3, capF = capR + 1;
  const ring0 = [0, 0, 0], ring1 = [0, 0, 0];
  for (let j = 0; j < R; j++) { for (let k = 0; k < 3; k++) { ring0[k] += pos[j * 3 + k] / R; ring1[k] += pos[(S * R + j) * 3 + k] / R; } }
  pos.push(...ring0, ...ring1); col.push(1, 1, 1, 1, 1, 1);
  for (let j = 0; j < R; j++) { idx.push(capR, (j + 1) % R, j); idx.push(capF, S * R + j, S * R + (j + 1) % R); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---------- detail atlas: one texture set gives every non-paint part its colour, roughness, metalness and glow ----------
const SLOTS = {
  carbon: ['#101114', .38, .2], trim: ['#121316', .55, .25], chrome: ['#e8eaee', .06, 1], alu: ['#a9adb3', .28, .9],
  rimSilver: ['#c8ccd2', .2, .92], rimDark: ['#1c1e22', .3, .8], rimWhite: ['#e6e6e2', .35, .15], rimGold: ['#b8913a', .26, .9],
  hub: ['#3b3d41', .3, .9], calRed: ['#c8141e', .3, .2], calYellow: ['#e9b31c', .3, .2], calBlack: ['#1b1b1d', .3, .5],
  seat: ['#1a1b1e', .9, 0], seatRed: ['#9a1018', .8, 0], seatBlue: ['#173f9a', .8, 0], leather: ['#5b3420', .55, 0],
  dash: ['#2a2c30', .75, 0], headliner: ['#26272a', .95, 0], housing: ['#08090b', .06, .9], mirror: ['#cfd6de', .02, 1],
  led: ['#ffffff', .1, .1, '#fff3e0'], ledCool: ['#ffffff', .1, .1, '#e8f2ff'], amber: ['#ffb02a', .2, .1, '#ff9a10'],
  grille: ['#060607', .7, .2], tyre: ['#141416', .9, 0], wheelRim: ['#0e0e10', .9, 0], intake: ['#030304', .9, 0], lip: ['#ffffff', .28, .45], dashCarbon: ['#3b3e44', .42, .35], alcantara: ['#202125', .95, 0]
};
let atlas = null;
export function detailAtlas() {
  if (atlas) return atlas;
  const S = 1024, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const cc = mk(), rc = mk(), ec = mk(), C = cc.getContext('2d'), R = rc.getContext('2d'), E = ec.getContext('2d');
  C.fillStyle = '#202124'; C.fillRect(0, 0, S, S); R.fillStyle = 'rgb(0,150,0)'; R.fillRect(0, 0, S, S); E.fillStyle = '#000'; E.fillRect(0, 0, S, S);
  const rm = (ro, me) => `rgb(0,${Math.round(ro * 255)},${Math.round(me * 255)})`;
  const uv = {}; let i = 0;
  for (const [k, [col, ro, me, em]] of Object.entries(SLOTS)) {
    const x = (i % 32) * 32, y = Math.floor(i / 32) * 32; i++;
    C.fillStyle = col; C.fillRect(x, y, 32, 32); R.fillStyle = rm(ro, me); R.fillRect(x, y, 32, 32);
    if (em) { E.fillStyle = em; E.fillRect(x, y, 32, 32); }
    uv[k] = [(x + 16) / S, 1 - (y + 16) / S];
  }
  const rect = (x, y, w, h) => ({ u0: x / S, u1: (x + w) / S, v0: 1 - (y + h) / S, v1: 1 - y / S });
  // tyre sidewall band (y 64..128): moulded lettering + rim-protector rings
  C.fillStyle = SLOTS.tyre[0]; C.fillRect(0, 64, S, 64); R.fillStyle = rm(.9, 0); R.fillRect(0, 64, S, 64);
  C.fillStyle = '#2a2a2d'; C.fillRect(0, 76, S, 3); C.fillRect(0, 117, S, 2);
  C.fillStyle = '#b9b9b6'; C.font = 'italic 900 28px Arial, sans-serif'; C.textBaseline = 'middle';
  for (const x0 of [10, 522]) { C.fillText('KORVANE', x0, 98); C.font = '700 16px Arial, sans-serif'; C.fillText('VELTRAX PRO-GRIP  ·  31/71 R18', x0 + 170, 98); C.font = 'italic 900 28px Arial, sans-serif'; }
  R.fillStyle = rm(.6, 0); for (const x0 of [10, 522]) R.fillRect(x0, 86, 470, 24);
  // brake disc (0,128 256x256): vented, cross-drilled, dark hat
  { const cx = 128, cy = 256; C.fillStyle = '#55575b'; C.fillRect(0, 128, 256, 256);
    const g = C.createRadialGradient(cx, cy, 40, cx, cy, 126); g.addColorStop(0, '#5d6064'); g.addColorStop(0.6, '#8b8e93'); g.addColorStop(1, '#6b6e72');
    C.fillStyle = g; C.beginPath(); C.arc(cx, cy, 126, 0, 7); C.fill(); C.fillStyle = '#18191b';
    for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 24; k++) { const a = (k + ring * 0.33) / 24 * Math.PI * 2, rr = 70 + ring * 18; C.beginPath(); C.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 3.2, 0, 7); C.fill(); }
    C.fillStyle = '#2c2d30'; C.beginPath(); C.arc(cx, cy, 52, 0, 7); C.fill(); C.fillStyle = '#4a4c50'; for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283; C.beginPath(); C.arc(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30, 6, 0, 7); C.fill(); }
    R.fillStyle = rm(.35, .9); R.fillRect(0, 128, 256, 256); }
  // dash display (256,128 512x256): rev lights, speed, gear, deltas. Same art goes into the emissive map.
  for (const X of [C, E]) {
    X.fillStyle = X === C ? '#05070a' : '#000'; X.fillRect(256, 128, 512, 256);
    for (let k = 0; k < 15; k++) { X.fillStyle = k < 6 ? '#22e06a' : k < 11 ? '#ffd21e' : '#ff2a3a'; if (k > 11) X.fillStyle = '#3a8bff'; X.fillRect(276 + k * 32, 142, 24, 16); }
    X.fillStyle = '#e9f6ff'; X.font = '900 120px Arial, sans-serif'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.fillText('4', 512, 268);
    X.font = '800 46px Arial, sans-serif'; X.fillStyle = '#7fe3ff'; X.fillText('168', 352, 236); X.font = '700 20px Arial, sans-serif'; X.fillText('KM/H', 352, 272);
    X.fillStyle = '#22e06a'; X.font = '800 38px Arial, sans-serif'; X.fillText('-0.214', 672, 236); X.fillStyle = '#b9c4cc'; X.font = '700 20px Arial, sans-serif'; X.fillText('LAP 3/3', 672, 272);
    X.strokeStyle = '#3a8bff'; X.lineWidth = 3; X.strokeRect(448, 196, 128, 146);
    X.fillStyle = '#ff9a1a'; X.fillRect(292, 330, 120, 10); X.fillStyle = '#22e06a'; X.fillRect(612, 330, 140, 10);
    X.textAlign = 'start'; X.textBaseline = 'alphabetic';
  }
  R.fillStyle = rm(.15, 0); R.fillRect(256, 128, 512, 256);
  // tread band (y 32..64): base colour; grooves live in the normal map below
  C.fillStyle = SLOTS.tyre[0]; C.fillRect(0, 32, S, 32); R.fillStyle = rm(.85, 0); R.fillRect(0, 32, S, 32);
  const hc = mk(), H = hc.getContext('2d'); H.fillStyle = '#808080'; H.fillRect(0, 0, S, S); H.fillStyle = '#000';
  for (const y of [39, 47, 49, 57]) H.fillRect(0, y, S, 2);                                   // circumferential grooves
  for (let x = 0; x < S; x += 16) { H.save(); H.translate(x, 48); H.rotate(0.5); H.fillRect(-1, -14, 2, 9); H.fillRect(-1, 5, 2, 9); H.restore(); } // sipes
  C.fillStyle = '#0b0b0c'; for (const y of [39, 47, 49, 57]) C.fillRect(0, y, S, 2);
  H.fillStyle = '#a0a0a0'; for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 24; k++) { const a = (k + ring * 0.33) / 24 * Math.PI * 2, rr = 70 + ring * 18; H.beginPath(); H.arc(128 + Math.cos(a) * rr, 256 + Math.sin(a) * rr, 3.2, 0, 7); H.fillStyle = '#000'; H.fill(); }
  H.fillStyle = '#b0b0b0'; H.font = 'italic 900 28px Arial, sans-serif'; H.textBaseline = 'middle'; for (const x0 of [10, 522]) H.fillText('KORVANE', x0, 98);
  const nmap = heightToNormal(hc, 3);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const map = T(cc, true), rmT = T(rc, false), em = T(ec, true), nT = T(nmap, false);
  const mat = new THREE.MeshStandardMaterial({ map, roughnessMap: rmT, metalnessMap: rmT, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 2.2, roughness: 1, metalness: 1, envMapIntensity: 1.3 });
  mat.name = 'CarDetail';
  const matHi = mat.clone(); matHi.normalMap = nT; matHi.normalScale.set(1, 1); matHi.name = 'CarDetailHi';
  return (atlas = { uv, mat, matHi, tread: rect(0, 34, S, 28), side: rect(0, 64, S, 64), disc: rect(0, 128, 256, 256), display: rect(256, 128, 512, 256) });
}

// Collects part geometries per material and merges them into one mesh each.
function heightToNormal(src, k) {
  const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), out = g.createImageData(w, h), o = out.data, at = (x, y) => d[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    o[i] = (dx / l * 0.5 + 0.5) * 255; o[i + 1] = (dy / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255; }
  g.putImageData(out, 0, 0); return c;
}
// shared procedural carbon-fibre (2x2 twill) colour + normal, and a fine paint-flake normal
let carbonTex = null;
export function sharedTextures() {
  if (carbonTex) return carbonTex;
  const N = 256, t = 16, cc = document.createElement('canvas'); cc.width = cc.height = N; const g = cc.getContext('2d');
  const hc = document.createElement('canvas'); hc.width = hc.height = N; const h = hc.getContext('2d');
  for (let i = 0; i < N / t; i++) for (let j = 0; j < N / t; j++) {
    const warp = ((i + j) >> 1) % 2 === 0, x = i * t, y = j * t;
    const gr = warp ? g.createLinearGradient(x, y, x + t, y) : g.createLinearGradient(x, y, x, y + t);
    gr.addColorStop(0, '#0b0c0e'); gr.addColorStop(0.5, warp ? '#2a2d33' : '#1c1e22'); gr.addColorStop(1, '#0b0c0e'); g.fillStyle = gr; g.fillRect(x, y, t, t);
    const hg = warp ? h.createLinearGradient(x, y, x + t, y) : h.createLinearGradient(x, y, x, y + t); hg.addColorStop(0, '#303030'); hg.addColorStop(0.5, '#d0d0d0'); hg.addColorStop(1, '#303030'); h.fillStyle = hg; h.fillRect(x, y, t, t);
  }
  const fc = document.createElement('canvas'); fc.width = fc.height = 128; const f = fc.getContext('2d'), id = f.createImageData(128, 128); let sd = 3;
  for (let i = 0; i < id.data.length; i += 4) { sd = (sd * 16807) % 2147483647; const v = 128 + ((sd % 1000) / 1000 - 0.5) * 160; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } f.putImageData(id, 0, 0);
  const T = (c, srgb, rep) => { const x = new THREE.CanvasTexture(c); if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(rep, rep); x.anisotropy = 8; return x; };
  const cMap = T(cc, true, 1), cNor = T(heightToNormal(hc, 2.5), false, 1), flake = T(heightToNormal(fc, 1.2), false, 40);
  carbonTex = { cMap, cNor, flake,
    carbonHi: new THREE.MeshPhysicalMaterial({ map: cMap, normalMap: cNor, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.35, metalness: 0.15, clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 1.2, name: 'CarCarbonHi' }),
    carbonLo: new THREE.MeshStandardMaterial({ map: cMap, roughness: 0.4, metalness: 0.15, name: 'CarCarbon' }) };
  return carbonTex;
}
// per-face planar UVs (dominant axis) for tiling textures like carbon weave; 1 tile = 'tile' metres
export function planarUV(geo, tile = 0.12) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); n.subVectors(b, a).cross(c.clone().sub(a));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) { const v = [a, b, c][k]; const [u, w] = ay >= ax && ay >= az ? [v.x, v.z] : ax >= az ? [v.z, v.y] : [v.x, v.y]; uv[(i + k) * 2] = u / tile; uv[(i + k) * 2 + 1] = w / tile; } }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
export class Parts {
  constructor() { this.g = {}; }
  add(key, geo, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1], uvSpec) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (typeof uvSpec === 'string') { const [u, v] = detailAtlas().uv[uvSpec], a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = u; a[i * 2 + 1] = v; } g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); }
    else if (uvSpec && g.attributes.uv) { const r = uvSpec, a = g.attributes.uv; for (let i = 0; i < n; i++) a.setXY(i, r.u0 + a.getX(i) * (r.u1 - r.u0), r.v0 + a.getY(i) * (r.v1 - r.v0)); }
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const M = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scl));
    g.applyMatrix4(M);
    if (M.determinant() < 0) { const f = flip(g); for (const k of ['position', 'normal', 'uv']) g.attributes[k].array.set(f.attributes[k].array); g.attributes.normal.array.set(f.attributes.normal.array.map(v => -v)); }
    if (key === 'detail' && uvSpec === 'carbon') key = 'carbon';
    (this.g[key] ||= []).push(g); return g;
  }
  merged(key) { return this.g[key] ? mergeGeometries(this.g[key]) : null; }
  mesh(key, mat, shadow = true) { const g = this.merged(key); if (!g) return null; const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; m.name = key; return m; }
}
// remove the top skin of a (non-indexed) body inside a footprint, opening a cockpit
export function cutTop(geo, z0, z1, hw, yMin) {
  const p = geo.attributes.position, keep = [];
  for (let i = 0; i < p.count; i += 3) { let inside = true; for (let k = 0; k < 3; k++) { const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k); if (!(z > z0 && z < z1 && Math.abs(x) < hw && y > yMin)) inside = false; } if (!inside) keep.push(i); }
  const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) { const n = a.itemSize, arr = new Float32Array(keep.length * 3 * n); keep.forEach((i, j) => arr.set(a.array.subarray(i * n, (i + 3) * n), j * 3 * n)); out.setAttribute(k, new THREE.BufferAttribute(arr, n)); }
  return out;
}
export function flip(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(), p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < p.count; i += 3) for (const a of [p, nr, g.attributes.uv].filter(Boolean)) { const s = a.itemSize; for (let k = 0; k < s; k++) { const t = a.array[(i + 1) * s + k]; a.array[(i + 1) * s + k] = a.array[(i + 2) * s + k]; a.array[(i + 2) * s + k] = t; } }
  if (nr) for (let i = 0; i < nr.array.length; i++) nr.array[i] *= -1;
  return g;
}

// ---------- paint skin: per-face planar projection (sides / top / front / rear) onto one canvas ----------
// Regions on a 1024 canvas: +x side rows 0-256, -x side rows 256-512, top 512-768, front 768-1024 (left half), rear (right half).
export function skinSpace(L) { return { ZH: L / 2 + 0.25, YH: 1.6, XH: 1.2 }; }
export function projectUV(geo, sp) {
  const { ZH, YH, XH } = sp, p = geo.attributes.position, n = p.count, uv = new Float32Array(n * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const nn = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    const ax = Math.abs(nn.x) * 1.12, ay = Math.abs(nn.y), az = Math.abs(nn.z) * 0.95;
    for (let k = 0; k < 3; k++) {
      const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k); let px, py;
      if (ay >= ax && ay >= az) { px = (z + ZH) / (2 * ZH) * 1024; py = 512 + (x + XH) / (2 * XH) * 256; }
      else if (ax >= az) { if (nn.x > 0) { px = (ZH - z) / (2 * ZH) * 1024; py = (YH - y) / YH * 256; } else { px = (z + ZH) / (2 * ZH) * 1024; py = 256 + (YH - y) / YH * 256; } }
      else if (nn.z > 0) { px = (x + XH) / (2 * XH) * 512; py = 768 + (YH - y) / YH * 256; }
      else { px = 512 + (XH - x) / (2 * XH) * 512; py = 768 + (YH - y) / YH * 256; }
      uv[(i + k) * 2] = px / 1024; uv[(i + k) * 2 + 1] = 1 - py / 1024;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
// Canvas painter with world-space helpers for each projection region.
export function skinPainter(sp, base) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 1024, 1024);
  const { ZH, YH, XH } = sp, sx = 1024 / (2 * ZH), sy = 256 / YH, tx = 256 / (2 * XH), fx = 512 / (2 * XH);
  const region = (x, y, w, h, m, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.setTransform(...m); fn(g); g.restore(); };
  return {
    canvas: c, g,
    side(fn) { region(0, 0, 1024, 256, [-sx, 0, 0, -sy, ZH * sx, YH * sy], fn); region(0, 256, 1024, 256, [sx, 0, 0, -sy, ZH * sx, 256 + YH * sy], fn); },
    top(fn) { region(0, 512, 1024, 256, [sx, 0, 0, tx, ZH * sx, 512 + XH * tx], fn); },
    front(fn) { region(0, 768, 512, 256, [fx, 0, 0, -sy, XH * fx, 768 + YH * sy], fn); },
    rear(fn) { region(512, 768, 512, 256, [-fx, 0, 0, -sy, 512 + XH * fx, 768 + YH * sy], fn); },
    sideText(z, y, h, text, color, font = '900') { for (const s of [1, -1]) { const px = s > 0 ? (ZH - z) * sx : (z + ZH) * sx, py = (s > 0 ? 0 : 256) + (YH - y) * sy; g.fillStyle = color; g.font = `italic ${font} ${Math.round(h * sy)}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, px, py); } },
    texture() { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  };
}
export function paintMaterial(map, metal = 0.3, tier = 'high') {
  if (tier === 'low') return new THREE.MeshStandardMaterial({ map, metalness: Math.min(metal, 0.35), roughness: 0.42, envMapIntensity: 0.75, name: 'CarPaintLo' });
  const T = sharedTextures();
  return new THREE.MeshPhysicalMaterial({ map, metalness: Math.min(0.55, Math.max(metal, 0.3)), roughness: 0.42, normalMap: T.flake, normalScale: new THREE.Vector2(0.05, 0.05), clearcoat: 0.8, clearcoatRoughness: 0.09, envMapIntensity: 0.68, specularIntensity: 0.6, name: 'CarPaint' });
}
const line = (g, pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.stroke(); };
// panel shut-line: dark groove plus a faint highlight edge, in world units
export function shut(g, pts, closed) { const P = closed ? [...pts, pts[0]] : pts; line(g, P, 0.014, 'rgba(0,0,0,0.82)'); line(g, P.map(([a, b]) => [a + 0.005, b + 0.005]), 0.005, 'rgba(255,255,255,0.22)'); }

let shared = null;
export function sharedMats(env) {
  if (shared) return shared;
  const A = detailAtlas();
  shared = {
    detail: A.mat,
    glassLo: new THREE.MeshStandardMaterial({ color: 0x0c141b, transparent: true, opacity: 0.6, roughness: 0.05, metalness: 0.2, envMapIntensity: 1.6, depthWrite: false, name: 'CarGlassLo' }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0c141b, transparent: true, opacity: 0.56, roughness: 0.02, metalness: 0, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.52, envMapIntensity: 2.2, depthWrite: false, name: 'CarGlass' }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.82, metalness: 0 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xe2e5ea, roughness: 0.25, metalness: 0.85, envMapIntensity: 2.6 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.3, metalness: 0.9 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.5, metalness: 0.3 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.12, metalness: 1 }),
    head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4dc, emissiveIntensity: 1.6, roughness: 0.1, metalness: 0.2 }),
    caliper: new THREE.MeshStandardMaterial({ color: 0xd4202a, roughness: 0.4, metalness: 0.3 }),
    disc: new THREE.MeshStandardMaterial({ color: 0x77797d, roughness: 0.35, metalness: 0.9 })
  };
  return shared;
}
export function tailMaterial() { return new THREE.MeshStandardMaterial({ color: 0x3a0000, emissive: 0xff1424, emissiveIntensity: 0.7, roughness: 0.15, name: 'CarTail' }); }

// ---------- wheels: one spinning mesh (tyre + rim) and one brake mesh (disc + caliper) per corner ----------
const wheelCache = new Map();
export function wheelGeoms(r, w, spokes = 5, thin = false, style = {}) {
  const key = [r, w, spokes, thin, style.slot, style.twin, style.cal].join('|');
  if (wheelCache.has(key)) return wheelCache.get(key);
  const A = detailAtlas(), P = new Parts(), ri = r * (thin ? 0.76 : 0.7), hw = w / 2, rc = 0.045;
  // tyre profile (radius, axial), lathed around Y then turned so the axle is X
  const pr = [[ri, -hw * 0.86], [ri + 0.015, -hw * 0.95], [ri + (r - ri) * 0.5, -hw]];
  for (let i = 0; i <= 5; i++) { const f = i / 5 * Math.PI / 2; pr.push([r - rc + rc * Math.sin(f), -hw + rc - rc * Math.cos(f)]); }
  for (let i = 5; i >= 0; i--) { const f = i / 5 * Math.PI / 2; pr.push([r - rc + rc * Math.sin(f), hw - rc + rc * Math.cos(f)]); }
  pr.push([ri + (r - ri) * 0.5, hw], [ri + 0.015, hw * 0.95], [ri, hw * 0.86]);
  const tyre = new THREE.LatheGeometry(pr.map(([a, b]) => new THREE.Vector2(a, b)), 32);
  { const p = tyre.attributes.position, u = tyre.attributes.uv, s = A.side;
    for (let i = 0; i < p.count; i++) { const rho = Math.hypot(p.getX(i), p.getZ(i)), f = THREE.MathUtils.clamp((rho - ri) / (r - ri), 0, 1); const tr = A.tread, ax = p.getY(i); if (rho > r - 0.02) u.setXY(i, s.u0 + (1 - u.getX(i)) * (s.u1 - s.u0), tr.v0 + THREE.MathUtils.clamp(ax / w + 0.5, 0, 1) * (tr.v1 - tr.v0)); else u.setXY(i, s.u0 + (1 - u.getX(i)) * (s.u1 - s.u0), s.v0 + (0.06 + f * 0.86) * (s.v1 - s.v0)); } }
  tyre.rotateZ(Math.PI / 2); P.add('w', tyre);
  const rimSlot = style.slot || 'rimSilver';
  P.add('w', flip(new THREE.CylinderGeometry(ri * 0.97, ri * 0.97, w * 0.84, 24, 1, true)), [0, 0, 0], [0, 0, Math.PI / 2], [1, 1, 1], 'rimDark');
  P.add('w', new THREE.TorusGeometry(ri * 0.985, 0.012, 5, 24), [hw * 0.8, 0, 0], [0, Math.PI / 2, 0], [1, 1, 1], rimSlot);
  const sx = hw * 0.62, n = style.twin ? spokes * 2 : spokes;
  for (let s = 0; s < n; s++) {
    const a = style.twin ? (Math.floor(s / 2) / spokes) * Math.PI * 2 + (s % 2 ? 0.11 : -0.11) : s / n * Math.PI * 2;
    const wH = 0.018, wR = 0.013;
    const sh = new THREE.Shape(); sh.moveTo(-wH / 2, 0.06); sh.lineTo(wH / 2, 0.06); sh.lineTo(wR / 2, ri * 0.97); sh.lineTo(-wR / 2, ri * 0.97); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false, curveSegments: 1 }); g.rotateY(Math.PI / 2); g.rotateZ(-0.05);
    P.add('w', g, [sx - 0.013, 0, 0], [a, 0, 0], [1, 1, 1], rimSlot);
  }
  P.add('w', new THREE.CylinderGeometry(0.072, 0.08, 0.05, 16), [sx, 0, 0], [0, 0, Math.PI / 2], [1, 1, 1], rimSlot);
  P.add('w', new THREE.CylinderGeometry(0.034, 0.034, 0.05, 6), [sx + 0.03, 0, 0], [0, 0, Math.PI / 2], [1, 1, 1], 'chrome');
  const spinCore = P.merged('w');
  P.add('lip', new THREE.TorusGeometry(ri * 0.998, 0.013, 5, 24), [hw * 0.84, 0, 0], [0, Math.PI / 2, 0], [1, 1, 1], 'lip');
  const lipG = P.merged('lip');
  const lipStart = spinCore.attributes.position.count, lipCount = lipG.attributes.position.count;
  const spin = mergeGeometries([spinCore, lipG]);
  const col = new Float32Array((lipStart + lipCount) * 3); col.fill(1);
  spin.setAttribute('color', new THREE.BufferAttribute(col, 3));
  spin.userData = { lipStart, lipCount };
  const brake = front => {
    const B = new Parts(), dx = -hw * 0.12, rd = ri * 0.84;
    B.add('b', new THREE.CylinderGeometry(rd, rd, 0.028, 28), [dx, 0, 0], [0, 0, Math.PI / 2], [1, 1, 1], A.disc);
    const al = 0.75, rr = rd * 0.86, sgn = front ? -1 : 1;
    B.add('b', new THREE.BoxGeometry(0.07, 0.08, 0.2), [dx + 0.03, rr * Math.cos(al), sgn * rr * Math.sin(al)], [sgn * al, 0, 0], [1, 1, 1], style.cal || 'calRed');
    B.add('b', new THREE.BoxGeometry(0.03, 0.05, 0.16), [dx + 0.068, rr * Math.cos(al), sgn * rr * Math.sin(al)], [sgn * al, 0, 0], [1, 1, 1], style.cal || 'calRed');
    return B.merged('b');
  };
  const out = { spin, brakeF: brake(true), brakeR: brake(false), lipStart, lipCount };
  wheelCache.set(key, out); return out;
}

export function addWheels(car, d, m, spokes, thin, style = {}) {
  const G = wheelGeoms(d.r, thin ? 0.32 : 0.27, spokes, thin, style), mat = style.mat || sharedMats().detail, wheels = [];
  d.wheelZ.forEach((z, zi) => { for (const sx of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * d.track, d.r, z);
    const spin = new THREE.Group(); pivot.add(spin);
    const geo = G.spin.clone(); if (G.spin.attributes.color) geo.setAttribute('color', G.spin.attributes.color.clone());
    const wm = new THREE.Mesh(geo, mat); wm.castShadow = true; wm.name = 'wheel';
    wm.userData.lipStart = G.lipStart; wm.userData.lipCount = G.lipCount; spin.add(wm);
    if (zi || !style.rearInBody) { const bm = new THREE.Mesh(zi ? G.brakeF : G.brakeR, mat); bm.name = 'brake'; pivot.add(bm); }
    if (sx < 0) pivot.scale.x = -1;
    car.add(pivot); wheels.push({ pivot, spin, front: zi === 1 });
  } });
  return wheels;
}

// Legacy helper kept for compatibility: merges child meshes of a group by material.
export function mergeByMaterial(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), buckets = new Map(), remove = [];
  group.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || o.material.map || o.userData.keep) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!buckets.has(o.material)) buckets.set(o.material, []); buckets.get(o.material).push(g); remove.push(o);
  });
  remove.forEach(o => o.parent.remove(o));
  for (const [mat, list] of buckets) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = true; group.add(m); }
}

// ---------- cockpit: seat(s), steering wheel, dash + glowing display, A-pillars, headliner ----------
// o: { eye:[x,y,z], dashY, dashZ:[z0,z1], dashW, floor:{w, z0, z1, y}, pillars:[[x,y,z],[x,y,z]] (right side; mirrored), seats:[x..], seat, accent, yoke }
export function addMirror(P, s, x, y, z, painted = true) {
  P.add('detail', new THREE.CylinderGeometry(0.008, 0.011, 0.13, 6), [s * (x - 0.06), y - 0.02, z + 0.01], [0.2, 0, s * 1.2], [1, 1, 1], 'carbon');
  if (painted) P.add('paint', new THREE.BoxGeometry(0.06, 0.046, 0.095), [s * x, y, z], [0, s * 0.22, 0], [1, 1, 1]);
  else P.add('detail', new THREE.BoxGeometry(0.06, 0.046, 0.095), [s * x, y, z], [0, s * 0.22, 0], [1, 1, 1], 'carbon');
  P.add('detail', new THREE.PlaneGeometry(0.048, 0.034), [s * x, y, z - 0.05], [0, Math.PI + s * 0.22, 0], [1, 1, 1], 'mirror');
  P.add('detail', new THREE.BoxGeometry(0.007, 0.044, 0.08), [s * (x + 0.032), y, z], [0, s * 0.22, 0], [1, 1, 1], 'carbon');
}
export function addDiffuser(P, w, y, z, len = 0.52, strakes = 6, h = 0.15) {
  P.add('detail', new THREE.BoxGeometry(w, 0.018, len), [0, y, z], [-0.32, 0, 0], [1, 1, 1], 'carbon');
  for (let i = 0; i <= strakes; i++) P.add('detail', new THREE.BoxGeometry(0.011, h, len * 0.92), [-w * 0.5 + i * w / strakes, y + h * 0.32, z + 0.01], [-0.22, 0, 0], [1, 1, 1], 'carbon');
  for (const s of [-1, 1]) P.add('detail', new THREE.BoxGeometry(0.014, h + 0.05, len + 0.05), [s * (w * 0.5 + 0.018), y + h * 0.38, z], [0, 0, 0], [1, 1, 1], 'carbon');
}
export function addLouvres(P, x, y, z0, z1, n) {
  const zc = (z0 + z1) / 2, L = Math.abs(z1 - z0);
  P.add('detail', new THREE.BoxGeometry(0.26, 0.03, L + 0.02), [x, y - 0.02, zc], [0, 0, 0], [1, 1, 1], 'intake');
  for (let i = 0; i < n; i++) P.add('detail', new THREE.BoxGeometry(0.25, 0.01, 0.016), [x, y + 0.004, z0 + (z1 - z0) * (i + 0.5) / n], [-0.55, 0, 0], [1, 1, 1], 'carbon');
}
export function addCockpit(P, o) {
  const A = detailAtlas(), [ex, ey, ez] = o.eye;
  if (o.tub) { const t = o.tub; P.add('detail', flip(new THREE.BoxGeometry(t.w * 2, t.y1 - t.y0, t.z1 - t.z0)), [0, (t.y0 + t.y1) / 2, (t.z0 + t.z1) / 2], [0, 0, 0], [1, 1, 1], 'dash'); }
  else P.add('detail', new THREE.BoxGeometry(o.floor.w * 2, 0.02, o.floor.z1 - o.floor.z0), [0, o.floor.y, (o.floor.z0 + o.floor.z1) / 2], [0, 0, 0], [1, 1, 1], 'dash');
  for (const x of o.seats) {
    const sz = ez - 0.2, by = o.floor.y, top = ey + 0.02;
    const hb = (top - by) / 2;
    P.add('detail', new THREE.CapsuleGeometry(0.18, Math.max(0.05, hb * 2 - 0.36), 4, 12), [x, by + hb, sz - 0.06], [-0.2, 0, 0], [1, 1, 0.42], o.seat);
    for (const s of [-1, 1]) P.add('detail', new THREE.CapsuleGeometry(0.05, Math.max(0.05, hb * 1.4), 3, 8), [x + s * 0.17, by + hb * 0.9, sz - 0.02], [-0.2, 0, s * 0.08], [1, 1, 1], o.accent);
    if (o.tub) P.add('detail', new THREE.BoxGeometry(0.42, 0.12, 0.46), [x, by + 0.06, sz + 0.2], [0.08, 0, 0], [1, 1, 1], o.seat);
  }
  // steering wheel faces the driver, top tilted back toward them
  const wz = ez + 0.48, wy = ey - (o.yokeDrop ?? 0.29), tilt = -0.25;
  { const Y = new Parts();
    for (const sx of [-1, 1]) { Y.add('y', new THREE.CapsuleGeometry(0.021, 0.085, 3, 10), [sx * 0.125, -0.005, 0], [0, 0, sx * 0.14], [1, 1, 1], 'alcantara'); Y.add('y', new THREE.BoxGeometry(0.05, 0.02, 0.02), [sx * 0.1, 0.045, 0], [0, 0, 0], [1, 1, 1], 'carbon'); }
    Y.add('y', new THREE.BoxGeometry(0.2, 0.06, 0.022), [0, -0.005, 0.004], [0, 0, 0], [1, 1, 1], 'carbon');
    Y.add('y', new THREE.PlaneGeometry(0.085, 0.042), [0, 0.0, -0.009], [0, Math.PI, 0], [1, 1, 1], A.display);
    for (const sx of [-1, 1]) Y.add('y', new THREE.CylinderGeometry(0.008, 0.008, 0.008, 8), [sx * 0.065, -0.022, -0.009], [Math.PI / 2, 0, 0], [1, 1, 1], sx > 0 ? 'amber' : 'ledCool');
    P.add('detail', Y.merged('y'), [ex, wy, wz], [tilt, 0, 0]); }
  P.add('detail', new THREE.CylinderGeometry(0.02, 0.03, 0.3, 8), [ex, wy - 0.04, wz + 0.15], [Math.PI / 2 + tilt - 0.1, 0, 0], [1, 1, 1], 'trim');
  // dash: thin carbon-grey shelf below the sight line, slim cluster screen in it, small centre screen low down
  const [z0, z1] = o.dashZ, dz = (z0 + z1) / 2, dy = o.dashY - 0.05;
  P.add('detail', new THREE.BoxGeometry(o.dashW * 2, 0.03, z1 - z0), [0, dy - 0.015, dz], [0, 0, 0], [1, 1, 1], 'carbon');
  if (o.dashH) P.add('detail', new THREE.BoxGeometry(o.dashW * 2, Math.max(0.05, o.dashH - 0.1), 0.03), [0, dy - 0.035 - Math.max(0.05, o.dashH - 0.1) / 2, z0 + 0.015], [0, 0, 0], [1, 1, 1], 'dashCarbon');
  P.add('detail', new THREE.PlaneGeometry(0.2, 0.06), [ex, dy + 0.012, z0 + 0.03], [-1.0, Math.PI, 0], [1, 1, 1], A.display);
  const cx = o.centreX ?? 0;
  P.screens = [{ pos: [ex, dy + 0.012, z0 + 0.03], rot: [-1.0, Math.PI, 0], w: 0.2, h: 0.06 }, { pos: [cx, dy - 0.06, z0 - 0.002], rot: [0.15, Math.PI, 0], w: 0.17, h: 0.09 }];
  P.add('detail', new THREE.PlaneGeometry(0.17, 0.09), [cx, dy - 0.06, z0 - 0.002], [0.15, Math.PI, 0], [1, 1, 1], A.display);
  // A-pillars (and header) so the in-car view is framed
  if (o.pillars) {
    const [p0, p1] = o.pillars;
    for (const s of [-1, 1]) P.add('detail', new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(s * p0[0], p0[1], p0[2]), new THREE.Vector3(s * p1[0], p1[1], p1[2])), 1, o.pillarR || 0.018, 8), [0, 0, 0], [0, 0, 0], [1, 1, 1], 'trim');
    P.add('detail', new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(-p1[0], p1[1], p1[2]), new THREE.Vector3(p1[0], p1[1], p1[2])), 1, o.pillarR || 0.018, 8), [0, 0, 0], [0, 0, 0], [1, 1, 1], 'trim');
  }
}

// ---------- liveries: 8 shared themes. Accent = stripe/sweep, lip = rim outer ring. ----------
// Colour-picker interaction (main.js calls buildCar(spec, paints[paintIdx]) and rebuilds the mesh):
//   - The picker hex always overrides the theme's base paint at build time.
//   - Accent and rim-lip come from the active theme (opts.livery, or the per-car default).
//   - setLivery(car, themeId) applies the FULL theme, including base paint. Use it to dress
//     a car (e.g. the AI grid) in a complete livery after it has been built. It does not add
//     draw calls, clones nothing globally, and survives the Low/High material swap because
//     both paint materials share the new canvas map and lip colours live on the geometry.
export const LIVERIES = [
  { id: 'red-yellow',    name: 'Rosso',   base: '#7a1218', accent: '#e0b01a', lip: '#d4a017', panel: '#f4f4f1' },
  { id: 'blue-white',    name: 'Azzurro', base: '#153a8a', accent: '#f4f4f1', lip: '#e8eaee', panel: '#f4f4f1' },
  { id: 'green-gold',    name: 'Verde',   base: '#0d4a2f', accent: '#d4a017', lip: '#d4a017', panel: '#f4f4f1' },
  { id: 'black-orange',  name: 'Nero',    base: '#141416', accent: '#e85d12', lip: '#e85d12', panel: '#f4f4f1' },
  { id: 'purple-silver', name: 'Viola',   base: '#4a1a6a', accent: '#c5c8ce', lip: '#c5c8ce', panel: '#f4f4f1' },
  { id: 'white-red',     name: 'Bianco',  base: '#ecece8', accent: '#c8101a', lip: '#c8101a', panel: '#1a1a1c' },
  { id: 'teal-black',    name: 'Teal',    base: '#0a4f4a', accent: '#0c0d10', lip: '#1a1a1c', panel: '#f4f4f1' },
  { id: 'yellow-black',  name: 'Giallo',  base: '#e6c200', accent: '#121314', lip: '#1a1a1c', panel: '#121314' }
];
export const DEFAULT_LIVERY = { hyper: 'red-yellow', vireo: 'blue-white', kestrel: 'black-orange', mako: 'white-red', atlas: 'green-gold' };
export function liveryOf(id) { return LIVERIES.find(t => t.id === id) || LIVERIES[0]; }
export function contrastAccent(base, accent) {
  const bl = new THREE.Color(base).getHSL({}).l, al = new THREE.Color(accent).getHSL({}).l;
  if (Math.abs(bl - al) < 0.18) return bl > 0.5 ? '#141414' : '#f4f4f1';
  return accent;
}
function optsOf(env, opts) { if (env && typeof env === 'object' && opts === undefined && (env.livery || env.theme)) return { env: undefined, opts: env }; return { env, opts: opts || {} }; }
export function applyLip(car, hex) {
  const c = new THREE.Color(hex);
  for (const w of car.userData.wheels || []) {
    const mesh = w.spin && w.spin.getObjectByName('wheel'); if (!mesh || !mesh.geometry) continue;
    const start = mesh.userData.lipStart, n = mesh.userData.lipCount, col = mesh.geometry.attributes.color;
    if (col && n) { for (let i = 0; i < n; i++) col.setXYZ(start + i, c.r, c.g, c.b); col.needsUpdate = true; }
  }
}
export function setLivery(car, themeId, paintHex) {
  const theme = liveryOf(themeId); if (!car || !car.userData) return car;
  const base = paintHex || theme.base;
  const skin = car.userData.skinId === 'hyper' ? paintHyperSkin(base, theme) : roadSkin({ id: car.userData.specId, stripes: car.userData.stripes }, car.userData.design, base, theme);
  const mats = car.userData.mats;
  if (mats) { for (const k of ['high', 'low']) { if (mats[k] && mats[k].paint) { mats[k].paint.map = skin.tex; mats[k].paint.needsUpdate = true; mats[k].paint.userData.fill = new THREE.Color(base); } } }
  if (car.userData.paintMat) { car.userData.paintMat.map = skin.tex; car.userData.paintMat.needsUpdate = true; car.userData.paintMat.userData.fill = new THREE.Color(base); }
  applyLip(car, theme.lip);
  car.userData.livery = theme.id; car.userData.paintHex = base;
  return car;
}

// quality tier comes from the game's live level (window.__racer.level: low/medium/high) — Low gets plain MeshStandard, no normal maps/clearcoat
function currentTier() { const l = (globalThis.__racer && __racer.level) || new URLSearchParams(globalThis.location ? location.search : '').get('quality') || 'high'; return l === 'low' ? 'low' : 'high'; }
export function finishCar(P, skin, paintHex, metal, d, spokes, thin, style) {
  const m = sharedMats(), A = detailAtlas(), T = sharedTextures(), G = wheelGeoms(d.r, thin ? 0.32 : 0.27, spokes, thin, style);
  for (const sx of [-1, 1]) P.add('detail', G.brakeR, [sx * d.track, d.r, d.wheelZ[0]], [0, 0, 0], [sx, 1, 1]);   // rear brakes don't steer: ride in the body
  const car = new THREE.Group(), body = new THREE.Group(); car.add(body);
  const pg = P.merged('paint'); projectUV(pg, skin.sp);
  const wheelHi = A.matHi.clone(); wheelHi.vertexColors = true; wheelHi.name = 'CarWheelHi';
  const wheelLo = A.mat.clone(); wheelLo.vertexColors = true; wheelLo.name = 'CarWheelLo';
  const mats = { high: { paint: paintMaterial(skin.tex, metal, 'high'), detail: A.matHi, carbon: T.carbonHi, glass: m.glass, wheel: wheelHi }, low: { paint: paintMaterial(skin.tex, metal, 'low'), detail: A.mat, carbon: T.carbonLo, glass: m.glassLo, wheel: wheelLo } };
  const pm = new THREE.Mesh(pg, mats.high.paint); pm.castShadow = true; pm.receiveShadow = true; pm.name = 'paint'; body.add(pm);
  const dm = P.mesh('detail', A.matHi); body.add(dm);
  const cg = P.merged('carbon'); let cm = null; if (cg) { planarUV(cg, 0.1); cm = new THREE.Mesh(cg, T.carbonHi); cm.castShadow = true; cm.name = 'carbon'; body.add(cm); }
  const gm = P.mesh('glass', m.glass, false); body.add(gm);
  const tailMat = tailMaterial(); body.add(P.mesh('tail', tailMat, false));
  const wheels = addWheels(car, d, m, spokes, thin, { ...style, rearInBody: true, mat: wheelHi });
  const wheelMeshes = [], brakeMeshes = [];
  car.traverse(o => { if (o.isMesh && o.name === 'wheel') wheelMeshes.push(o); if (o.isMesh && o.name === 'brake') brakeMeshes.push(o); });
  let tier = null;
  const setTier = t => { if (t === tier) return; tier = t; const M = mats[t]; pm.material = M.paint; dm.material = M.detail; if (cm) cm.material = M.carbon; gm.material = M.glass; for (const w of wheelMeshes) w.material = M.wheel; for (const b of brakeMeshes) b.material = M.detail; car.userData.paintMat = M.paint; car.userData.tier = t; };
  pm.onBeforeRender = () => setTier(currentTier());
  return { car, body, wheels, tailMat, setTier, mats };
}
export function buildCar(spec, paintHex, env, opts) {
  ({ env, opts } = optsOf(env, opts));
  if (spec.hyper) return buildHypercar(spec, paintHex, opts);
  const d = DESIGNS[spec.id], m = sharedMats(env), L = d.L, P = new Parts();
  d.wheelZ = d.wheelT.map(t => (t - 0.5) * L);
  const ar = d.r + 0.028, ahw = (d.r + 0.035) / L, archTop = d.r * 2 + 0.016;
  const ybFn = t => { let yb = d.base; for (const wt of d.wheelT) { const u = (t - wt) / ahw; if (Math.abs(u) < 1) yb = Math.max(yb, d.r + (archTop - d.r) * Math.sqrt(1 - u * u)); } return yb; };
  const front = L / 2, back = -L / 2, Z = t => (t - 0.5) * L;
  // body + painted roof skin
  const bodyGeo = loft(L, d.body, ybFn, { sections: 96, ring: 56, n: 6.4, nt: 4.4, round: 0.55 }).toNonIndexed();
  const ck = d.cabin, rt0 = ck[1][0] + 0.02, rt1 = ck[ck.length - 2][0] - 0.01;
  const roofKeys = [[rt0, ck[1][1] * 0.8, ck[1][2] + 0.012, .4], [(rt0 + rt1) / 2, ck[2][1] * 0.86, ck[2][2] + 0.015, .4], [rt1, ck[3][1] * 0.8, ck[3][2] + 0.012, .4]];
  const roof = loft(L, roofKeys, t => interp(roofKeys, t)[1] - 0.04, { sections: 24, ring: 32, n: 4, nt: 6 });
  P.add('paint', roof); P.add('detail', roof, [0, -0.02, 0], [0, 0, 0], [0.995, 1, 1], 'headliner');
  P.add('glass', loft(L, ck, () => 0.8, { sections: 48, ring: 44, n: 3.0, nt: 4.5 }));
  // lights: slim LED strips over dark projector housings; full-width tail bar
  const fk = interp(d.body, 0.955);
  for (const s of [-1, 1]) {
    const hx = s * fk[0] * 0.58, hy = fk[1] - 0.07, hz = front - 0.13;
    P.add('detail', new THREE.SphereGeometry(1, 16, 10), [hx, hy, hz], [0, s * 0.25, 0], [0.16, 0.05, 0.11], 'housing');
    P.add('detail', new THREE.CapsuleGeometry(0.009, 0.24, 3, 8), [hx, hy + 0.034, hz + 0.045], [0, s * 0.25, Math.PI / 2], [1, 1, 1], 'led');
    for (const k of [0, 1]) P.add('detail', new THREE.SphereGeometry(0.022, 10, 8), [hx + s * (0.03 - k * 0.07), hy - 0.005, hz + 0.075 - k * 0.01], [0, 0, 0], [1, 1, 1], 'ledCool');
    P.add('detail', new THREE.CapsuleGeometry(0.006, 0.08, 2, 6), [s * fk[0] * 0.82, d.base + 0.14, front - 0.12], [0, 0, Math.PI / 2], [1, 1, 1], 'amber');
  }
  const rk = interp(d.body, 0.02);
  for (const s of [-1, 1]) P.add('tail', new THREE.CapsuleGeometry(0.03, rk[0] * 0.42, 4, 10), [s * rk[0] * 0.55, rk[1] - 0.12, back + 0.07], [0, 0, Math.PI / 2]);
  P.add('tail', new THREE.CapsuleGeometry(0.01, rk[0] * 0.6, 2, 6), [0, rk[1] - 0.12, back + 0.05], [0, 0, Math.PI / 2]);
  // mirrors, exhausts
  const ckf = interp(ck, ck[ck.length - 1][0] - 0.06), mz = (ck[ck.length - 1][0] - 0.07 - 0.5) * L, my = ck[ck.length - 1][2] + 0.1;
  for (const s of [-1, 1]) {
    addMirror(P, s, ckf[0] + 0.13, my, mz, true);
    for (const k of (spec.id === 'atlas' ? [0, 1] : [0])) P.add('detail', new THREE.CylinderGeometry(0.045, 0.05, 0.18, 12, 1, true), [s * (0.42 + k * 0.12), d.base + 0.08, back + 0.03], [Math.PI / 2, 0, 0], [1, 1, 1], 'chrome');
  }
  // aero + arch liners in carbon / satin trim
  const fw = interp(d.body, 0.97)[0], sideW = interp(d.body, 0.45)[0];
  P.add('detail', new THREE.BoxGeometry(fw * 1.38, 0.03, 0.32), [0, d.base - 0.02, front - 0.3], [0, 0, 0], [1, 1, 1], 'carbon');
  for (const s of [-1, 1]) P.add('detail', new THREE.CapsuleGeometry(0.045, (d.wheelT[1] - d.wheelT[0]) * L - 2 * ar - 0.1, 4, 8), [s * (sideW - 0.05), d.base + 0.02, Z((d.wheelT[0] + d.wheelT[1]) / 2)], [Math.PI / 2, 0, 0], [1, 1, 1], 'carbon');
  addDiffuser(P, rk[0] * 1.55, d.base + 0.03, back + 0.24, 0.48, 6, 0.13);
  for (const wt of d.wheelT) for (const s of [-1, 1]) { const bw = interp(d.body, wt)[0]; P.add('detail', new THREE.TorusGeometry(ar + 0.01, 0.022, 5, 20, Math.PI), [s * (bw - 0.05), d.r, Z(wt)], [0, Math.PI / 2, 0], [1, 1, 1], 'trim'); P.add('detail', flip(new THREE.CylinderGeometry(ar, ar, 0.22, 16, 1, true, 0, Math.PI)), [s * (bw - 0.16), d.r, Z(wt)], [0, 0, Math.PI / 2], [1, 1, 1], 'intake'); }
  // recessed fender louvres just behind each front arch
  { const wt = d.wheelT[1], z1 = Z(wt) - ar - 0.04, z0 = z1 - 0.22, yv = interp(d.body, (z0 / L) + 0.5)[1] - 0.02, xv = interp(d.body, (z0 / L) + 0.5)[0] - 0.02;
    for (const s of [-1, 1]) addLouvres(P, s * xv, yv, z0, z1, 5); }
  if (!spec.wing && !spec.roofWing) P.add('paint', new THREE.BoxGeometry(rk[0] * 1.5, 0.025, 0.14), [0, rk[1] + 0.01, back + 0.12], [0.2, 0, 0]);
  if (spec.wing || spec.roofWing) {
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(0.1, 0.07, 0.3, 0.06, 0.38, 0.0); sh.bezierCurveTo(0.3, 0.02, 0.1, 0.02, 0, 0);
    const span = spec.wing ? 1.75 : 1.35;
    const wg = new THREE.ExtrudeGeometry(sh, { depth: span, bevelEnabled: false, curveSegments: 8 }); wg.rotateY(Math.PI / 2); wg.translate(-span / 2, 0, 0);
    if (spec.wing) {
      P.add('detail', wg, [0, 1.03, back + 0.12], [-0.12, 0, 0], [1, 1, 1], 'carbon');
      for (const s of [-1, 1]) { P.add('detail', new THREE.BoxGeometry(0.012, 0.22, 0.4), [s * span / 2, 1.01, back + 0.0], [0, 0, 0], [1, 1, 1], 'carbon'); P.add('detail', new THREE.CylinderGeometry(0.018, 0.024, 0.24, 6), [s * 0.5, 0.91, back + 0.3], [0, 0, 0], [1, 1, 1], 'carbon'); }
    } else { const c0 = d.cabin[1]; P.add('paint', wg, [0, c0[2] + 0.03, (c0[0] - 0.5) * L - 0.05], [0.1, 0, 0]); }
  }
  // cockpit
  const tW = ck[ck.length - 1][0], tR = ck[ck.length - 2][0], wsB = interp(ck, tW - 0.005), rf = interp(ck, tR);
  const [ex, ey, ez] = d.eye, belt = interp(d.body, (ez / L) + 0.5)[1];
  const dashZ1 = Z(tW) - 0.06, dashZ0 = Math.min(ez + 0.62, dashZ1 - 0.12), dashBelt = interp(d.body, (dashZ0 / L) + 0.5)[1];
  // open the cockpit: cut the body's top skin inside the cabin footprint and drop in an inward-facing tub
  const tz0 = Z(ck[0][0]) + 0.3, tz1 = dashZ0 + 0.06, tw = Math.min(interp(ck, 0.5 + ez / L)[0], interp(d.body, 0.5 + ez / L)[0]) * 0.84, floorY = d.base + 0.12;
  P.add('paint', cutTop(bodyGeo, tz0, tz1, tw, Math.min(belt, dashBelt) - 0.12));
  addCockpit(P, { eye: d.eye, dashY: dashBelt + 0.025, dashH: dashBelt + 0.025 - floorY - 0.15, dashZ: [dashZ0, dashZ1], dashW: interp(ck, (dashZ0 / L) + 0.5)[0] * 0.85,
    tub: { w: tw + 0.01, z0: tz0 - 0.01, z1: tz1 + 0.01, y0: floorY, y1: Math.max(belt, dashBelt) + 0.02 }, floor: { y: floorY + 0.14 },
    seats: [ex, -ex], seat: d.seat, accent: d.accent,
    pillars: [[wsB[0] * 0.8, wsB[1] - 0.03, Z(tW) - 0.04], [rf[0] * 0.8, rf[1] - 0.05, Z(tR)]], centreX: 0 });
  // assemble: 4 body draw calls
  const theme = liveryOf((opts && (opts.livery || opts.theme)) || DEFAULT_LIVERY[spec.id]);
  const base = paintHex || theme.base;
  const skin = roadSkin(spec, d, base, theme);
  const { car, body, wheels, tailMat, setTier, mats } = finishCar(P, skin, base, 0.35, d, d.rim.spokes, false, { slot: d.rim.slot, twin: d.rim.twin, cal: d.cal, lip: theme.lip });
  const paintMat = mats.high.paint; paintMat.userData.fill = new THREE.Color(base);
  car.userData = { wheels, body, tailMat, paintMat, mats, radius: d.r, length: L, design: d, specId: spec.id, skinId: spec.id, stripes: spec.stripes, livery: theme.id, paintHex: base,
    screens: P.screens || [], cockpitEye: new THREE.Vector3(ex, ey, ez), cockpitLook: new THREE.Vector3(ex, ey - 0.9, ez + 10) };
  applyLip(car, theme.lip);
  setTier(currentTier());
  return car;
}

const skinCache = new Map();
function roadSkin(spec, d, hex, theme) {
  theme = theme || liveryOf(DEFAULT_LIVERY[spec.id]);
  const key = spec.id + '|' + theme.id + '|' + hex; if (skinCache.has(key)) return skinCache.get(key);
  const L = d.L, sp = skinSpace(L), P = skinPainter(sp, hex), paint = new THREE.Color(hex), light = paint.getHSL({}).l > 0.6;
  const stripe = contrastAccent(hex, theme.accent), Z = t => (t - 0.5) * L, ck = d.cabin;
  const dark = '#0e0f11', fz = Z(d.wheelT[1]), rz = Z(d.wheelT[0]), ar = d.r + 0.08;
  // sides: sill, door shuts, handle, fuel flap, fender vent, stripe
  P.side(g => {
    if (spec.stripes === 'side') { g.fillStyle = stripe; g.fillRect(-sp.ZH, d.base + 0.3, sp.ZH * 2, 0.07); g.fillStyle = hex; g.fillRect(-sp.ZH, d.base + 0.355, sp.ZH * 2, 0.012); }
    g.fillStyle = dark; g.fillRect(-sp.ZH, 0, sp.ZH * 2, d.base + 0.09);
    const dz1 = fz - ar - 0.12, dz0 = Math.max(rz + ar + 0.3, dz1 - (spec.id === 'mako' ? 1.0 : 1.2)), top = interp(d.body, 0.5 + dz1 / L)[1] - 0.02, yb = d.base + 0.13;
    shut(g, [[dz1, top], [dz1, yb + 0.05], [dz1 - 0.05, yb], [dz0 + 0.05, yb], [dz0, yb + 0.05], [dz0 - 0.04, top]]);
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.roundRect(dz0 + 0.12, top - 0.13, 0.17, 0.035, 0.015); g.fill();
    shut(g, [[fz - ar + 0.02, d.base + 0.62], [fz - ar - 0.03, top]]);
    shut(g, [...Array.from({ length: 17 }, (_, i) => [rz + ar + 0.22 + 0.055 * Math.cos(i / 16 * 6.283), top - 0.12 + 0.055 * Math.sin(i / 16 * 6.283)])]);
    if (spec.id === 'kestrel') { g.fillStyle = '#060607'; g.beginPath(); g.moveTo(rz + ar + 0.05, d.base + 0.2); g.lineTo(rz + ar + 0.62, d.base + 0.42); g.lineTo(rz + ar + 0.6, d.base + 0.52); g.lineTo(rz + ar + 0.02, d.base + 0.42); g.fill(); }
    if (spec.id === 'atlas' || spec.id === 'vireo') { g.fillStyle = '#060607'; for (let k = 0; k < 3; k++) { g.beginPath(); g.roundRect(fz - ar - 0.24 + k * 0.0, d.base + 0.36 + k * 0.05, 0.16, 0.022, 0.01); g.fill(); } }
  });
  // top: bonnet + boot shut lines, twin stripes, bonnet vents
  P.top(g => {
    if (spec.stripes === 'twin') { g.fillStyle = stripe; for (const s of [-1, 1]) g.fillRect(-L * 0.5, s * 0.17 - 0.06, L, 0.12); }
    const zw = Z(ck[ck.length - 1][0]) + 0.06, bw = interp(d.body, 0.85)[0] * 0.62;
    shut(g, [[zw, -bw], [front(L) - 0.16, -bw * 0.85], [front(L) - 0.12, 0], [front(L) - 0.16, bw * 0.85], [zw, bw]], true);
    const zb = Z(ck[0][0]) - 0.05, kw = interp(d.body, 0.1)[0] * 0.6;
    if (spec.id !== 'mako') shut(g, [[zb, -kw], [-L / 2 + 0.12, -kw * 0.9], [-L / 2 + 0.12, kw * 0.9], [zb, kw]], true);
    if (spec.id === 'atlas' || spec.id === 'mako') { g.fillStyle = '#08090a'; g.beginPath(); g.roundRect(zw + 0.35, -0.22, 0.4, 0.44, 0.06); g.fill(); g.fillStyle = 'rgba(255,255,255,0.12)'; for (let k = 0; k < 6; k++) g.fillRect(zw + 0.38 + k * 0.06, -0.19, 0.018, 0.38); }
  });
  // front: grille + intakes; rear: valance + plate recess
  P.front(g => {
    if (spec.stripes === 'twin') { g.fillStyle = stripe; for (const s of [-1, 1]) g.fillRect(s * 0.17 - 0.06, 0, 0.12, 2); }
    const fw = interp(d.body, 0.99)[0];
    g.fillStyle = '#060607'; g.beginPath(); g.roundRect(-fw * 0.5, d.base + 0.06, fw, 0.2, 0.06); g.fill();
    g.fillStyle = '#1b1c1f'; for (let x = -fw * 0.48; x < fw * 0.48; x += 0.04) for (let y = d.base + 0.08; y < d.base + 0.24; y += 0.035) { g.beginPath(); g.arc(x + ((y * 28 | 0) % 2) * 0.02, y, 0.011, 0, 7); g.fill(); }
    g.fillStyle = dark; g.fillRect(-2, 0, 4, d.base + 0.04);
  });
  P.rear(g => {
    if (spec.stripes === 'twin') { g.fillStyle = stripe; for (const s of [-1, 1]) g.fillRect(s * 0.17 - 0.06, d.base + 0.2, 0.12, 2); }
    g.fillStyle = dark; g.fillRect(-2, 0, 4, d.base + 0.16); g.fillStyle = '#1a1b1e'; g.fillRect(-0.26, d.base + 0.22, 0.52, 0.12);
    shut(g, [[-0.6, interp(d.body, 0.01)[1] - 0.05], [-0.6, d.base + 0.2], [0.6, d.base + 0.2], [0.6, interp(d.body, 0.01)[1] - 0.05]]);
  });
  const out = { tex: P.texture(), sp }; skinCache.set(key, out); return out;
}
const front = L => L / 2;
