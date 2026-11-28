// Spline circuits: data (for physics/AI) + scene (road, kerbs, walls, gantry, stands, trees, terrain, sky).
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';
import * as SC from './scenery.js';

export const TRACKS = [
  { id: 'solent', name: 'Solent Park', sub: 'Coastal Grand Prix circuit', time: 'Midday', laps: 3,
    pts: [[-260,0,0],[-100,0,0],[60,0,1],[200,2,3],[295,-18,6],[352,-85,9],[338,-160,12],[275,-205,12],[200,-185,9],[150,-125,6],[85,-95,4],[25,-128,5],[-15,-200,8],[-75,-262,11],[-160,-282,13],[-250,-250,11],[-322,-188,7],[-352,-110,3],[-322,-40,1]],
    start: [-40, 0], sun: { elev: 42, az: 200, turb: 5, ray: 1.4 }, fog: 0x9fb6cc, fogD: 0.00055, hemi: [0xcfe3ff, 0x5a6b3a, 1.1], sunCol: 0xfff3e0, sunI: 2.6, grass: [74, 112, 52], trees: 1.0, exposure: 0.9 },
  { id: 'ember', name: 'Ember Valley', sub: 'Hillside circuit at sunset', time: 'Sunset', laps: 3,
    pts: [[0,0,0],[180,0,3],[295,35,8],[345,130,15],[300,215,21],[195,228,20],[118,160,14],[40,168,12],[-30,240,16],[-140,258,15],[-235,195,9],[-245,95,4],[-160,32,1],[-80,5,0]],
    start: [40, 0], sun: { elev: 5, az: 250, turb: 9, ray: 2.8 }, fog: 0xd99a6c, fogD: 0.0008, hemi: [0xffc49a, 0x3a3040, 0.75], sunCol: 0xffa66b, sunI: 2.2, grass: [92, 100, 48], trees: 0.85, exposure: 0.8 },
  { id: 'riviera', name: 'Riviera Harbour', sub: 'Harbour street circuit: hairpin, tunnel, casino square', time: 'Afternoon', laps: 3, street: true, style: 'med', W: 11, runoff: 1.6, scale: 1.2,
    pts: [[-260,0,0],[-120,0,0],[40,0,0],[140,0,0],[190,8,0.5],[212,40,2],[222,110,9],[250,190,18],[290,255,26],[318,300,30],[320,345,32],[295,375,33],[240,385,32],[200,370,31],[160,345,28],[140,300,22],[120,270,18],[85,262,15],[40,262,12],[10,268,11],[-8,258,10.5],[-10,240,10],[2,226,10],[40,215,9],[60,195,8],[60,160,5],[40,130,3],[0,105,2],[-80,85,1.5],[-160,80,1],[-200,85,0.5],[-215,72,0.5],[-232,82,0.5],[-275,85,0.3],[-300,65,0.2],[-310,40,0],[-322,30,0],[-335,20,0],[-360,5,0],[-350,-15,0],[-320,-12,0],[-295,-2,0]],
    start: [-60, 0], harbour: { from: [-250, 0], to: [150, 0], sea: [-40, -150] }, tunnel: { from: [45, 140], to: [-165, 80] }, square: [270, 395],
    sun: { elev: 38, az: 215, turb: 3, ray: 2.2 }, fog: 0xaec4d8, fogD: 0.0005, hemi: [0xd8e8ff, 0x6a6a5a, 1.1], sunCol: 0xfff0dc, sunI: 2.7, grass: [80, 116, 60], trees: 0.35, exposure: 0.9 },
  { id: 'forest', name: 'Forest Ridge', sub: 'Fast sweepers and a steep uphill compression', time: 'Morning', laps: 3, scale: 1.5,
    pts: [[0,0,20],[160,-20,22],[205,-35,22],[225,-62,22],[215,-88,21],[190,-85,20],[140,-60,14],[80,-50,6],[40,-52,2],[10,-60,0],[-20,-80,3],[-40,-120,14],[-45,-160,22],[-50,-220,28],[-55,-320,34],[-60,-420,38],[-70,-460,39],[-95,-470,38],[-115,-490,37],[-140,-500,35],[-175,-490,32],[-205,-470,30],[-215,-445,29],[-200,-430,28],[-215,-390,24],[-250,-340,18],[-280,-290,14],[-290,-240,12],[-275,-200,11],[-265,-160,10],[-250,-140,10],[-255,-115,10],[-270,-70,9],[-262,-40,8],[-235,-30,8],[-180,-10,10],[-120,20,14],[-70,30,17],[-40,25,18],[-25,10,19],[-10,15,19.5]],
    start: [80, -10], sun: { elev: 24, az: 140, turb: 6, ray: 1.8 }, fog: 0xa9b8c4, fogD: 0.0007, hemi: [0xcfdcec, 0x4a5a34, 1.0], sunCol: 0xfff1df, sunI: 2.4, grass: [66, 104, 46], trees: 1.0, exposure: 0.9 },
  { id: 'city', name: 'City Curves', sub: 'Downtown street circuit at dusk: glass towers and flowing curves', time: 'Dusk', laps: 3, street: true, style: 'glass', night: true, W: 12, runoff: 1.8, scale: 1.2,
    pts: [[-300,0,0],[-100,0,0],[100,0,0],[200,-10,0],[260,-50,1],[300,-120,2],[310,-200,2],[290,-260,2],[240,-290,2],[170,-295,2],[120,-320,3],[95,-370,3],[60,-400,3],[0,-405,3],[-60,-390,2],[-100,-350,2],[-110,-300,1],[-90,-250,1],[-40,-220,1],[-20,-180,1],[-50,-140,1],[-120,-120,0],[-200,-120,0],[-260,-140,0],[-320,-130,0],[-370,-90,0],[-380,-40,0],[-350,-8,0]],
    start: [-150, 0], sun: { elev: 1.5, az: 255, turb: 6, ray: 3.2 }, fog: 0x4a4e66, fogD: 0.0009, hemi: [0x8f9cc8, 0x2a2630, 0.55], sunCol: 0xffa070, sunI: 0.9, grass: [60, 80, 50], trees: 0.15, exposure: 1.0 },
  { id: 'hautvale', name: 'Hautvale Ring', sub: 'Long, fast forest circuit: hairpin, valley compression, flat-out climb', time: 'Overcast', laps: 3, scale: 0.8,
    pts: [[0,-60,16.8],[10,100,18.2],[30,300,19.6],[55,450,21],[80,515,21],[110,535,21],[140,515,21],[150,470,19.6],[185,380,14],[220,300,8.4],[250,240,5.6],[262,215,7],[256,190,11.2],[275,150,19.6],[310,115,26.6],[360,90,29.4],[480,30,33.6],[620,-40,37.8],[760,-110,42],[880,-170,44.8],[915,-185,44.8],[935,-210,44.8],[960,-215,44.8],[985,-240,43.4],[995,-300,39.2],[995,-380,33.6],[985,-470,28],[965,-530,25.2],[935,-552,23.8],[905,-540,23.8],[895,-510,23.8],[860,-480,22.4],[820,-480,21],[780,-510,18.2],[720,-570,14],[660,-640,11.2],[600,-700,9.8],[540,-730,8.4],[480,-735,8.4],[430,-725,8.4],[390,-740,7],[350,-770,7],[300,-790,5.6],[240,-820,4.2],[180,-870,1.4],[130,-920,0],[90,-930,0],[60,-905,0],[50,-860,1.4],[45,-750,4.2],[40,-600,7],[30,-450,9.8],[15,-330,12.6],[5,-250,14],[-5,-190,15.4],[-20,-160,15.4],[-15,-135,15.4],[5,-120,16.8],[10,-100,16.8]],
    start: [20, 220], sun: { elev: 30, az: 160, turb: 9, ray: 1.2 }, fog: 0xa3adb5, fogD: 0.0008, hemi: [0xc8d2dc, 0x4a5638, 1.05], sunCol: 0xf2eee6, sunI: 2.0, grass: [62, 98, 46], trees: 1.0, exposure: 0.95 },
  { id: 'oldtown', name: 'Castelmoor Old Town', sub: 'Cobbled old-town streets: tight corners, a hairpin and a market square', time: 'Late afternoon', laps: 3, street: true, style: 'old', cobbles: true, W: 10, runoff: 1.4, scale: 1.3,
    pts: [[0,0,0],[150,0,0],[185,5,0],[198,30,1],[200,120,4],[205,150,5],[230,165,6],[300,170,7],[330,180,8],[340,210,9],[338,290,12],[325,318,13],[295,325,13],[200,322,12],[150,330,12],[125,350,12],[120,380,12],[110,410,12],[80,418,12],[60,400,11],[62,360,10],[40,330,9],[0,320,8],[-60,318,7],[-90,300,6],[-95,250,5],[-90,200,4],[-110,170,3],[-120,140,2],[-100,110,2],[-105,70,1],[-110,35,0.5],[-95,8,0],[-60,0,0]],
    start: [55, 0], sun: { elev: 18, az: 235, turb: 5, ray: 2.4 }, fog: 0xc9b9a0, fogD: 0.0007, hemi: [0xffe2c0, 0x5a4a3a, 0.95], sunCol: 0xffd6a8, sunI: 2.4, grass: [86, 110, 56], trees: 0.3, exposure: 0.9 }
];

const W = 13, WALL = W / 2 + 8, KERB = 1.3;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
function smooth(arr, win, passes = 1) {
  const N = arr.length; let a = Float32Array.from(arr);
  for (let p = 0; p < passes; p++) {
    const b = new Float32Array(N);
    for (let i = 0; i < N; i++) { let s = 0; for (let k = -win; k <= win; k++) s += a[(i + k + N) % N]; b[i] = s / (2 * win + 1); }
    a = b;
  }
  return a;
}
function noise2(x, z) { // cheap value-noise fbm
  const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  let v = 0, amp = 1, f = 1, tot = 0;
  for (let o = 0; o < 4; o++) {
    const X = x * f, Z = z * f, i = Math.floor(X), j = Math.floor(Z), u = X - i, w = Z - j;
    const su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w);
    const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1);
    v += amp * (a + (b - a) * su + (c - a) * sw + (a - b - c + d) * su * sw); tot += amp; amp *= 0.5; f *= 2.1;
  }
  return v / tot;
}

export class Track {
  constructor(def) {
    this.def = def; this.W = def.W || W; this.wallL = this.W / 2 + (def.runoff ?? 8); this.street = !!def.street;
    const curve = new THREE.CatmullRomCurve3(def.pts.map(p => new THREE.Vector3(p[0] * (def.scale || 1), p[2], p[1] * (def.scale || 1))), true, 'centripetal');
    const L = curve.getLength(); const N = Math.round(L / 2);
    const pts = curve.getSpacedPoints(N);
    this.N = N; this.L = L; this.ds = L / N;
    const px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N);
    for (let i = 0; i < N; i++) { px[i] = pts[i].x; py[i] = pts[i].y; pz[i] = pts[i].z; }
    const tx = new Float32Array(N), tz = new Float32Array(N), hd = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N; let dx = px[b] - px[a], dz = pz[b] - pz[a]; const l = Math.hypot(dx, dz);
      tx[i] = dx / l; tz[i] = dz / l; hd[i] = Math.atan2(tz[i], tx[i]);
    }
    const k = new Float32Array(N);
    for (let i = 0; i < N; i++) k[i] = wrapA(hd[(i + 1) % N] - hd[(i - 1 + N) % N]) / (2 * this.ds);
    const ks = smooth(k, 4, 2);
    const kl = smooth(k, 12, 2);
    const bank = new Float32Array(N); for (let i = 0; i < N; i++) bank[i] = Math.max(-0.12, Math.min(0.12, -ks[i] * 5));
    const smBank = smooth(bank, 6, 2);
    const raw = new Float32Array(N); for (let i = 0; i < N; i++) raw[i] = Math.max(-1, Math.min(1, kl[i] * 320)) * (this.W / 2 - 2.3);
    this.line = smooth(raw, 10, 2);
    Object.assign(this, { px, py, pz, tx, tz, hd, k: ks, bank: smBank });
    // start line index
    let best = 0, bd = 1e18; for (let i = 0; i < N; i++) { const d = (px[i] - def.start[0] * (def.scale || 1)) ** 2 + (pz[i] - def.start[1] * (def.scale || 1)) ** 2; if (d < bd) { bd = d; best = i; } }
    this.startI = best; this.startS = best * this.ds;
    // pit lane on the +l side of the start straight: entry gap before the line, boxes, exit gap after it; 60 km/h limiter
    { const st = this.startS, w = (x) => ((x % L) + L) % L; this.pitInfo = { entry: w(st - 115), exit: w(st + 110), box: w(st - 40), lane: this.wallL + 4.6, limit: 60 / 3.6 };
      this.pitRel = s => { let d = s - st; if (d > L / 2) d -= L; if (d < -L / 2) d += L; return d; };
      this.inPitZone = s => { const d = this.pitRel(s); return d > -132 && d < 137; }; }
    this.tyreSide = new Int8Array(N);
    for (let i = 0; i < N; i++) for (let d = -2; d <= 2; d++) { const kk = ks[(i + d + N) % N]; if (Math.abs(kk) > 0.011) { this.tyreSide[i] = -Math.sign(kk); break; } }
    this.kerbMask = new Uint8Array(N);
    for (let i = 0; i < N; i++) for (let d = -6; d <= 6; d += 3) if (Math.abs(ks[(i + d + N) % N]) > 0.0075) { this.kerbMask[i] = 1; break; }
    // spatial hash for global nearest queries
    this.cell = 24; this.hash = new Map();
    for (let i = 0; i < N; i++) { const key = Math.floor(px[i] / this.cell) + ',' + Math.floor(pz[i] / this.cell); if (!this.hash.has(key)) this.hash.set(key, []); this.hash.get(key).push(i); }
    let mx = 1e9, Mx = -1e9, mz = 1e9, Mz = -1e9, sy = 0; for (let i = 0; i < N; i++) { mx = Math.min(mx, px[i]); Mx = Math.max(Mx, px[i]); mz = Math.min(mz, pz[i]); Mz = Math.max(Mz, pz[i]); sy += py[i]; }
    this.bounds = { mx, Mx, mz, Mz }; this.meanY = sy / N; this.center = new THREE.Vector3((mx + Mx) / 2, this.meanY, (mz + Mz) / 2);
  }
  idx(s) { const N = this.N; let f = s / this.ds; f = ((f % N) + N) % N; const i = Math.floor(f); return [i, (i + 1) % N, f - i]; }
  wrapS(s) { return ((s % this.L) + this.L) % this.L; }
  sample(arr, s) { const [i, j, u] = this.idx(s); return arr[i] + (arr[j] - arr[i]) * u; }
  heading(s) { const [i, j, u] = this.idx(s); return this.hd[i] + wrapA(this.hd[j] - this.hd[i]) * u; }
  curv(s) { return this.sample(this.k, s); }
  isKerb(i, l) { const a = Math.abs(l), W = this.W; return this.kerbMask[i] && a > W / 2 - 0.4 && a < W / 2 + KERB ? 1 : 0; }
  wallLimit(i, side) { return this.street ? this.wallL - 0.9 : this.wallL - (this.tyreSide[i] === side ? 2.0 : 1.0); }
  grade(s) { const [i, j] = this.idx(s); return (this.py[j] - this.py[i]) / this.ds; }
  racing(s) { return this.sample(this.line, s); }
  height(s, l) { const W = this.W; return this.sample(this.py, s) + this.roadLat(l) * this.sample(this.bank, s) + (Math.abs(l) > W / 2 ? -(Math.abs(l) - W / 2) * (this.street ? 0 : 0.03) : 0); }
  roadLat(l) { const W = this.W; return Math.max(-W / 2, Math.min(W / 2, l)); }
  point(s, l, out = new THREE.Vector3()) {
    const [i, j, u] = this.idx(s);
    const x = this.px[i] + (this.px[j] - this.px[i]) * u, z = this.pz[i] + (this.pz[j] - this.pz[i]) * u;
    const h = this.heading(s), rx = -Math.sin(h), rz = Math.cos(h);
    return out.set(x + rx * l, this.height(s, l), z + rz * l);
  }
  // nearest track coordinates for world (x,z); hint = previous sample index for a local search
  locate(x, z, hint = -1) {
    const N = this.N; let bi = -1, bd = 1e18;
    if (hint >= 0) {
      for (let k = -10; k <= 10; k++) { const i = (hint + k + N) % N; const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
      if (bd > 900) bi = -1;
    }
    if (bi < 0) {
      bd = 1e18; const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
      for (let r = 1; r <= 3 && bi < 0; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const l = this.hash.get((cx + a) + ',' + (cz + b)); if (l) for (const i of l) { const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } }
      if (bi < 0) for (let i = 0; i < N; i += 1) { const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    }
    const dx = x - this.px[bi], dz = z - this.pz[bi];
    const along = dx * this.tx[bi] + dz * this.tz[bi];
    const lat = -dx * this.tz[bi] + dz * this.tx[bi];
    return { i: bi, s: this.wrapS(bi * this.ds + along), l: lat, d2: bd };
  }
  // distance from (x,z) to the centreline (approx, via hash); Infinity if far
  distTo(x, z, maxR = 3) {
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell); let bd = 1e18, bi = -1;
    for (let a = -maxR; a <= maxR; a++) for (let b = -maxR; b <= maxR; b++) { const l = this.hash.get((cx + a) + ',' + (cz + b)); if (l) for (const i of l) { const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } }
    return bi < 0 ? { d: Infinity, i: -1 } : { d: Math.sqrt(bd), i: bi };
  }
}

// ---------- scene building ----------
function strip(track, lA, lB, yOff, uvFn, step = 1, filter = null, extra = null) {
  // generic ribbon between lateral offsets lA..lB (functions of i or numbers), optional segment filter
  const pos = [], uv = [], idx = []; const N = track.N; let vi = 0, prevOk = false;
  for (let ii = 0; ii <= N; ii += step) {
    const i = ii % N, ok = !filter || filter(i);
    if (!ok) { prevOk = false; continue; }
    const s = ii * track.ds, a = typeof lA === 'function' ? lA(i) : lA, b = typeof lB === 'function' ? lB(i) : lB;
    const pa = track.point(s, a), pb = track.point(s, b);
    const ya = (typeof yOff === 'function' ? yOff(i, a) : yOff), yb = (typeof yOff === 'function' ? yOff(i, b) : yOff);
    pos.push(pa.x, pa.y + ya, pa.z, pb.x, pb.y + yb, pb.z);
    const [u0, v0, u1, v1] = uvFn(s, a, b); uv.push(u0, v0, u1, v1);
    if (prevOk) idx.push(vi - 2, vi - 1, vi, vi - 1, vi + 1, vi);
    vi += 2; prevOk = true;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // make sure normals point up
  const n = g.attributes.normal; let up = 0; for (let i = 0; i < n.count; i++) up += n.getY(i);
  if (up < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.computeVertexNormals(); }
  return g;
}

export function buildScene(track, renderer, q) {
  const def = track.def, scene = new THREE.Scene(), N = track.N, ds = track.ds, W = track.W, WALL = track.wallL, STREET = track.street;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // sky + environment
  const sky = new Sky(); sky.scale.setScalar(4000);
  const su = sky.material.uniforms; su.turbidity.value = def.sun.turb; su.rayleigh.value = def.sun.ray; su.mieCoefficient.value = 0.005; su.mieDirectionalG.value = 0.8;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - def.sun.elev), THREE.MathUtils.degToRad(def.sun.az));
  su.sunPosition.value.copy(sunDir);
  // environment (PMREM) is owned by look.js (applyLook), built once per track id
  scene.add(sky);
  if (q.quality !== 'low') { // soft cumulus dome (Medium/High)
    const ct = SC.cloudTex(def.id === 'ember' ? 9 : 7); ct.repeat.set(3, 1);
    const cm = new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, color: def.id === 'ember' ? 0xffc8a8 : 0xffffff, opacity: 0.8, toneMapped: false });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3200, 32, 10, 0, Math.PI * 2, Math.PI * 0.2, Math.PI * 0.31), cm);
    dome.position.set(track.center ? track.center.x : 0, -60, track.center ? track.center.z : 0); dome.renderOrder = -1; dome.name = 'clouds'; scene.add(dome);
  }
  scene.fog = new THREE.FogExp2(def.fog, def.fogD);
  const hemi = new THREE.HemisphereLight(def.hemi[0], def.hemi[1], def.hemi[2]); scene.add(hemi);
  const sun = new THREE.DirectionalLight(def.sunCol, def.sunI); sun.position.copy(sunDir).multiplyScalar(150);
  sun.castShadow = true; const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 10; sc.far = 400;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.mapSize.set(q.shadowSize || 1024, q.shadowSize || 1024);
  scene.add(sun); scene.add(sun.target);

  // road
  const lowQ = q.quality === 'low';
  const asp = lowQ || !TX.asphaltMaps ? TX.asphalt() : TX.asphaltMaps(); for (const t of [asp.map, asp.rough, asp.normal]) if (t) t.anisotropy = aniso;
  const roadMat = new THREE.MeshStandardMaterial({ map: asp.map, roughnessMap: asp.rough, roughness: 1, metalness: 0, envMapIntensity: 0.55,
    normalMap: asp.normal || null, normalScale: new THREE.Vector2(0.4, 0.4) });
  if (def.cobbles) { const cb = SC.cobbles(4); cb.anisotropy = aniso; roadMat.map = cb; roadMat.color.setHex(0xffffff); }
  const road = new THREE.Mesh(strip(track, -W / 2, W / 2, 0, (s, a, b) => [0, s / W, 1, s / W]), roadMat); road.receiveShadow = true; scene.add(road);
  // skirts under the road edges, so banking never shows gaps
  // verges (grass) from road edge to wall, gravel traps on the outside of corners, kerbs on both sides of corners
  const gm = !lowQ && TX.grassMaps ? TX.grassMaps(11, def.grass) : { map: TX.grass(11, def.grass) }, gtex = gm.map;
  for (const t of [gm.map, gm.rough, gm.normal]) if (t) { t.repeat.set(1, 1); t.anisotropy = aniso; }
  const vergeMat = new THREE.MeshStandardMaterial({ map: gtex, roughnessMap: gm.rough || null, roughness: 1, color: 0xdfe8d6, vertexColors: true,
    normalMap: gm.normal || null, normalScale: new THREE.Vector2(0.35, 0.35) });
  if (!STREET) { // mown verge: lengthwise stripes, soft cross-banding every 10 m, darker strip at the wall
    const edges = [W / 2, W / 2 + 2.1, W / 2 + 4.2, W / 2 + 6.3, WALL + 0.5], tint = [1.0, 0.8, 1.0, 0.68];
    for (const side of [-1, 1]) {
      const parts = [];
      for (let b = 0; b < 4; b++) {
        const g = strip(track, side * edges[b], side * edges[b + 1], -0.03, (s, a, bb) => [Math.abs(a) / 6, s / 6, Math.abs(bb) / 6, s / 6]);
        const n = g.attributes.position.count, col = new Float32Array(n * 3);
        for (let v = 0; v < n; v++) { const seg = Math.floor(v / 2) * track.ds, cross = Math.floor(seg / 10) % 2 ? 0.88 : 1.0, f = tint[b] * cross; col[v * 3] = f; col[v * 3 + 1] = f * 1.02; col[v * 3 + 2] = f * 0.96; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(g);
      }
      const m = new THREE.Mesh(mergeGeometries(parts), vergeMat); m.receiveShadow = true; scene.add(m);
    }
  }
  const kAbs = i => Math.abs(track.k[i]);
  const km = !lowQ && TX.kerbMaps ? TX.kerbMaps() : { map: TX.kerb() }, kTex = km.map;
  for (const t of [km.map, km.rough, km.normal]) if (t) t.anisotropy = aniso;
  const kerbMat = new THREE.MeshStandardMaterial({ map: kTex, roughnessMap: km.rough || null, roughness: 0.7, normalMap: km.normal || null, normalScale: new THREE.Vector2(0.8, 0.8),
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const kerbFilter = i => track.kerbMask[i] === 1;
  for (const side of [-1, 1]) {
    const g = strip(track, side * (W / 2 - 0.15), side * (W / 2 + KERB), (i, l) => Math.abs(l) > W / 2 + 0.05 ? 0.06 : 0.02, (s) => [0, s / 4, 1, s / 4], 1, kerbFilter);
    const m = new THREE.Mesh(g, kerbMat); m.receiveShadow = true; scene.add(m);
  }
  const gravMat = new THREE.MeshStandardMaterial({ map: TX.gravel(), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const side of STREET ? [] : [-1, 1]) {
    const f = i => { for (let d = -4; d <= 4; d += 2) { const kk = track.k[(i + d + N) % N]; if (Math.abs(kk) > 0.009 && Math.sign(kk) === -side) return true; } return false; };
    const g = strip(track, side * (W / 2 + KERB + 0.4), side * (WALL - 0.3), 0.0, (s, a, b) => [0, s / 8, 1.2, s / 8], 1, f);
    const m = new THREE.Mesh(g, gravMat); m.receiveShadow = true; scene.add(m);
  }
  // start line + grid boxes
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const chk = TX.checker(); chk.repeat.set(1, 1);
  const startMat = new THREE.MeshStandardMaterial({ map: chk, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const quadOnRoad = (s0, s1, l0, l1) => { const g = new THREE.BufferGeometry(); const p = [track.point(s0, l0), track.point(s0, l1), track.point(s1, l0), track.point(s1, l1)];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap(v => [v.x, v.y + 0.015, v.z]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    g.setIndex([0, 2, 1, 1, 2, 3]); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { g.setIndex([0, 1, 2, 1, 3, 2]); g.computeVertexNormals(); } return g; };
  const st = track.startS;
  const sl = new THREE.Mesh(quadOnRoad(st - 0.9, st + 0.9, -W / 2 + 0.3, W / 2 - 0.3), startMat); sl.receiveShadow = true; scene.add(sl);
  const gridG = [];
  for (let k = 0; k < 8; k++) {
    const s0 = st - 9 - k * 9, l = k % 2 ? 3.1 : -3.1;
    gridG.push(quadOnRoad(s0 + 0.0, s0 + 0.25, l - 1.3, l + 1.3), quadOnRoad(s0 - 2.0, s0 + 0.25, l - 1.3, l - 1.05), quadOnRoad(s0 - 2.0, s0 + 0.25, l + 1.05, l + 1.3));
  }
  scene.add(Object.assign(new THREE.Mesh(mergeGeometries(gridG), lineMat), { receiveShadow: true }));

  // crisp white edge lines, rubbered-in racing line, skid marks into braking zones
  { const edgeMat = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const side of [-1, 1]) { const g = strip(track, side * (W / 2 - 0.62), side * (W / 2 - 0.42), 0.004, () => [0, 0, 1, 1]); const m = new THREE.Mesh(g, edgeMat); m.receiveShadow = true; scene.add(m); }
    const rub = new THREE.MeshBasicMaterial({ color: 0x050505, alphaMap: SC.rubberTex(), transparent: true, opacity: 0.45, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    scene.add(new THREE.Mesh(strip(track, i => track.line[i] - 1.25, i => track.line[i] + 1.25, 0.006, s => [0, s / 18, 1, s / 18]), rub));
    const skid = new THREE.MeshBasicMaterial({ color: 0x050505, alphaMap: SC.skidTex(), transparent: true, opacity: 0.55, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const brakeZone = i => { if (track.kerbMask[i]) return false; for (let d = 8; d <= 40; d += 4) if (track.kerbMask[(i + d) % N]) return true; return false; };
    scene.add(new THREE.Mesh(strip(track, i => track.line[i] - 1.1, i => track.line[i] + 1.1, 0.008, s => [0, s / 22, 1, s / 22], 1, brakeZone), skid)); }

  // pit entry/exit gaps in the +l wall, with asphalt across the verge
  const pitGap = i => { const d = track.pitRel(i * ds); return (d > -131 && d < -96) || (d > 92 && d < 138); }, noGap = i => !pitGap(i);
  scene.add(Object.assign(new THREE.Mesh(strip(track, W / 2 + 0.2, WALL + 0.6, 0.035, (s) => [0, s / 13, 0.7, s / 13], 1, pitGap), roadMat), { receiveShadow: true }));
  // walls: textured concrete with sponsor panels (inner face), plain top/back
  const wtex = TX.wall(); wtex.anisotropy = aniso;
  const wallMat = new THREE.MeshStandardMaterial({ map: wtex, roughness: 0.85 });
  const wallTop = new THREE.MeshStandardMaterial({ color: 0xb9b7b0, roughness: 0.9 });
  for (const side of [-1, 1]) {
    const lIn = side * WALL, lOut = side * (WALL + 0.45);
    const face = strip(track, lIn, lIn, (i, l) => 0, (s) => [s / 40, 0, s / 40, 1], 1, side > 0 ? noGap : null);
    // rebuild as a vertical ribbon: bottom -1.0, top +1.15
    const p = face.attributes.position; for (let v = 0; v < p.count; v++) p.setY(v, p.getY(v) + (v % 2 ? 1.15 : -1.0));
    face.computeVertexNormals();
    // ensure the textured face points to the track
    const nrm = face.attributes.normal; const s0 = track.point(0, lIn), c0 = track.point(0, 0); const toC = new THREE.Vector3().subVectors(c0, s0).setY(0);
    if (nrm.getX(0) * toC.x + nrm.getZ(0) * toC.z < 0) { const ix = face.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } face.computeVertexNormals(); }
    const fm = new THREE.Mesh(face, wallMat); fm.castShadow = true; fm.receiveShadow = true; scene.add(fm);
    const top = strip(track, lIn, lOut, 1.15, () => [0, 0, 1, 1], 1, side > 0 ? noGap : null); scene.add(new THREE.Mesh(top, wallTop));
  }
  // catch fence along the start straight (outside, left side)
  const ftex = TX.fence(); ftex.repeat.set(1, 1);
  const fenceMat = new THREE.MeshStandardMaterial({ map: ftex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
  const nearStart = (i, r) => { let d = Math.abs(i * ds - st); d = Math.min(d, track.L - d); return d < r; };
  {
    const g = strip(track, -(WALL + 0.2), -(WALL + 0.2), 0, (s) => [s / 3, 0, s / 3, 1.3], 1, i => nearStart(i, 160));
    const p = g.attributes.position; for (let v = 0; v < p.count; v++) p.setY(v, p.getY(v) + (v % 2 ? 4.8 : 1.1));
    g.computeVertexNormals(); scene.add(new THREE.Mesh(g, fenceMat));
  }
  for (const side of STREET ? [] : [-1, 1]) { // catch fencing behind the tyre walls on the outside of tight corners
    const g = strip(track, side * (WALL + 0.25), side * (WALL + 0.25), 0, (s) => [s / 3, 0, s / 3, 1.0], 1, i => track.tyreSide[i] === side && !nearStart(i, 170));
    if (!g.attributes.position.count) continue;
    const p = g.attributes.position; for (let v = 0; v < p.count; v++) p.setY(v, p.getY(v) + (v % 2 ? 4.2 : 1.15));
    g.computeVertexNormals(); scene.add(new THREE.Mesh(g, fenceMat));
  }

  // gantry with start lights
  const gantry = new THREE.Group(); const hs = track.heading(st);
  const gp = track.point(st, 0); gantry.position.copy(gp); gantry.rotation.y = Math.PI / 2 - hs;
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a9099, metalness: 0.85, roughness: 0.35 });
  for (const sx of [-1, 1]) { const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 8.4, 14), steel); pil.position.set(sx * (W / 2 + 1.6), 4.0, 0); pil.castShadow = true; gantry.add(pil); }
  const ban = TX.banner('ZAVBOX RACER', 'START · FINISH'); ban.anisotropy = aniso;
  const beamMats = [steel, steel, steel, steel, new THREE.MeshStandardMaterial({ map: ban, roughness: 0.5, emissive: 0xffffff, emissiveMap: ban, emissiveIntensity: 0.25 }), new THREE.MeshStandardMaterial({ map: ban, roughness: 0.5, emissive: 0xffffff, emissiveMap: ban, emissiveIntensity: 0.25 })];
  const beam = new THREE.Mesh(new THREE.BoxGeometry(W + 4.6, 1.6, 0.6), beamMats); beam.position.y = 7.6; beam.castShadow = true; gantry.add(beam);
  const lightOff = new THREE.MeshStandardMaterial({ color: 0x220405, roughness: 0.3 });
  const lamps = [];
  for (let k = 0; k < 5; k++) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 20), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 }));
    pod.rotation.x = Math.PI / 2; pod.position.set((k - 2) * 1.25, 6.2, -0.35); gantry.add(pod);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10), lightOff.clone()); lamp.position.set((k - 2) * 1.25, 6.2, -0.5); lamp.scale.z = 0.4; gantry.add(lamp); lamps.push(lamp);
  }
  scene.add(gantry);
  const setLights = (n, mode) => lamps.forEach((l, i) => { const on = mode === 'go' ? true : i < n; l.material.color.set(on ? (mode === 'go' ? 0x0f7f2a : 0x7a0000) : 0x220405); l.material.emissive.set(on ? (mode === 'go' ? 0x29ff6a : 0xff1010) : 0x000000); l.material.emissiveIntensity = on ? 2.5 : 0; });
  setLights(0);

  // grandstands (left of the start straight) and pit building (right)
  // crowd: force trilinear mipmaps + max anisotropy and halve the pattern frequency (stops rainbow moire at distance)
  const crowdT = (() => { // soften the procedural crowd (slight blur + desaturate) so distant rows read as a crowd, not rainbow speckle
    const src = TX.crowd().image, c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const g = c.getContext('2d'); g.filter = 'blur(0.8px) saturate(0.7)'; g.drawImage(src, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  crowdT.anisotropy = renderer.capabilities.getMaxAnisotropy(); crowdT.generateMipmaps = true;
  crowdT.minFilter = THREE.LinearMipmapLinearFilter; crowdT.magFilter = THREE.LinearFilter; crowdT.needsUpdate = true;
  const crowdMat = new THREE.MeshStandardMaterial({ map: crowdT, roughness: 0.9, vertexColors: true });
  const concrete = new THREE.MeshStandardMaterial({ color: 0xbfc2c6, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe9edf2, roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide });
  function grandstand(len, rows) {
    const g = new THREE.Group(); const pos = [], uv = [], idx = [], col = []; let v = 0;
    for (let r = 0; r < rows; r++) {
      const z0 = r * 0.95, y0 = 1.6 + r * 0.62;
      const quads = [[[-len / 2, y0, z0], [len / 2, y0, z0], [-len / 2, y0 + 0.62, z0], [len / 2, y0 + 0.62, z0]], [[-len / 2, y0 + 0.62, z0], [len / 2, y0 + 0.62, z0], [-len / 2, y0 + 0.62, z0 + 0.95], [len / 2, y0 + 0.62, z0 + 0.95]]];
      const vr = [[r / rows, (r + 0.62) / rows], [(r + 0.62) / rows, (r + 1) / rows]], shade = 1 - 0.45 * (r / rows);
      quads.forEach((q, qi) => { q.forEach(p => { pos.push(...p); col.push(shade, shade, shade * 1.03); }); const [va, vb] = vr[qi]; uv.push(0, va, len / 36, va, 0, vb, len / 36, vb); idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); v += 4; });
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const steps = new THREE.Mesh(geo, crowdMat); steps.receiveShadow = true; g.add(steps);
    const D = rows * 0.95, Ht = 1.6 + rows * 0.62;
    const back = new THREE.Mesh(new THREE.BoxGeometry(len, Ht + 0.6, 0.4), concrete); back.position.set(0, (Ht + 0.6) / 2, D + 0.2); back.castShadow = true; g.add(back);
    const front = new THREE.Mesh(new THREE.BoxGeometry(len, 1.6, 0.3), concrete); front.position.set(0, 0.8, -0.15); g.add(front);
    for (const sx of [-1, 1]) { const sw = new THREE.Shape(); sw.moveTo(0, 0); sw.lineTo(D + 0.4, 0); sw.lineTo(D + 0.4, Ht + 0.6); sw.lineTo(0, 1.6); sw.lineTo(0, 0);
      const sg = new THREE.ExtrudeGeometry(sw, { depth: 0.4, bevelEnabled: false }); sg.rotateY(-Math.PI / 2); const sm = new THREE.Mesh(sg, concrete); sm.position.set(sx * len / 2 + (sx > 0 ? 0.4 : 0), 0, 0); sm.castShadow = true; g.add(sm); }
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(len + 2, D + 4, 1, 1), roofMat); roof.rotation.x = -Math.PI / 2 + 0.12; roof.position.set(0, Ht + 4.2, D / 2 - 1.2); roof.castShadow = true; g.add(roof);
    for (let x = -len / 2; x <= len / 2 + 0.1; x += len / 4) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.4, 8), steel); c.position.set(x, Ht + 2.2, D + 0.2); g.add(c); }
    return g;
  }
  const placeAt = (obj, s, l, faceIn = true) => {
    const lb = def.custom || STREET ? new THREE.Box3().setFromObject(obj) : null; // local footprint before placement
    const p = track.point(s, l); obj.position.set(p.x, track.sample(track.py, s) - 0.9, p.z); const h = track.heading(s); obj.rotation.y = l < 0 ? Math.PI - h : -h;
    if (lb) { // drawn circuits: skip any building/stand whose footprint would sit on another part of the track
      obj.updateMatrixWorld(true); const v = new THREE.Vector3();
      for (const fx of [0, 0.5, 1]) for (const fz of [0, 0.5, 1]) { v.set(lb.min.x + (lb.max.x - lb.min.x) * fx, 0, lb.min.z + (lb.max.z - lb.min.z) * fz).applyMatrix4(obj.matrixWorld);
        const loc = track.locate(v.x, v.z); if (loc && loc.i >= 0 && Math.abs(loc.l) < WALL + 1.5) { world_skipped++; return false; } }
    }
    scene.add(obj); return true; };
  let world_skipped = 0;
  placeAt(grandstand(70, 14), st - 55, -(WALL + 3.2));
  placeAt(grandstand(56, 12), st + 40, -(WALL + 3.2));
  placeAt(grandstand(40, 10), st - 140, -(WALL + 3.2));
  // pit building
  const winT = TX.windows(4, def.id === 'ember' ? 0.55 : 0.15); winT.repeat.set(8, 1); winT.anisotropy = aniso;
  function building(len, dep, hgt, tex, rep) {
    const g = new THREE.Group(); const t2 = tex.clone(); t2.needsUpdate = true; t2.repeat.set(rep, Math.max(1, Math.round(hgt / 8)));
    const side = new THREE.MeshStandardMaterial({ map: t2, roughness: 0.35, metalness: 0.4, emissive: 0xffd28a, emissiveMap: t2, emissiveIntensity: def.id === 'ember' ? 0.5 : 0.05 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(len, hgt, dep), [concrete, concrete, concrete, concrete, side, side]); b.position.y = hgt / 2; b.castShadow = true; b.receiveShadow = true; g.add(b);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 3, 0.5, dep + 4), roofMat); cap.position.set(0, hgt + 0.25, -1); cap.castShadow = true; g.add(cap);
    const base = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, 0.6, dep + 0.4), new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.8 })); base.position.y = 0.3; g.add(base);
    return g;
  }
  placeAt(building(150, 14, 10, winT, 18), st - 10, WALL + 17);
  { // pit lane: asphalt strip between the pit wall and the garages, with a white pit-exit line
    const pitF = i => { const d = track.pitRel(i * ds); return d > -133 && d < 140; };
    const pl = strip(track, WALL + 0.5, WALL + 9.5, -0.02, (s) => [0, s / 13, 0.7, s / 13], 1, pitF);
    scene.add(Object.assign(new THREE.Mesh(pl, roadMat), { receiveShadow: true }));
    const ln = strip(track, WALL + 3.0, WALL + 3.25, 0.0, () => [0, 0, 1, 1], 1, pitF); scene.add(new THREE.Mesh(ln, lineMat));
  }
  const tower = new THREE.Group(); { const c = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 24, 20), concrete); c.position.y = 12; c.castShadow = true; tower.add(c);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4.2, 4.5, 24), new THREE.MeshPhysicalMaterial({ color: 0x1c2e44, metalness: 0.6, roughness: 0.08, clearcoat: 1 })); glass.position.y = 26; tower.add(glass);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.8, 0.6, 24), roofMat); lid.position.y = 28.5; tower.add(lid); }
  placeAt(tower, st + 95, WALL + 26);
  // marshal posts, light towers, tyre walls (all instanced)
  {
    const mpGeo = (() => { const b = new THREE.BoxGeometry(1.6, 2.2, 1.4); b.translate(0, 1.1, 0); const roof = new THREE.BoxGeometry(2.0, 0.15, 1.8); roof.translate(0, 2.3, 0); return mergeGeometries([b.toNonIndexed(), roof.toNonIndexed()]); })();
    const flagGeo = (() => { const pole = new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5); pole.translate(0, 3.4, 0); return pole; })();
    const flagCloth = new THREE.PlaneGeometry(0.7, 0.45); flagCloth.translate(0.36, 4.2, 0);
    const posts = [], lights = [], tyres = [];
    for (let i = 0; i < N; i += Math.round(230 / ds)) posts.push([i * ds, (i / Math.round(230 / ds)) % 2 ? 1 : -1]);
    for (let i = 0; i < N; i += Math.round(160 / ds)) lights.push([i * ds, (i / Math.round(160 / ds)) % 2 ? -1 : 1]);
    for (let i = 0; i < N; i += 1) { if (track.tyreSide[i] && Math.abs(track.k[i]) > 0.011) tyres.push([i * ds, track.tyreSide[i]]); }
    const mk = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
    const booth = mk(mpGeo, new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.7 }), posts.length);
    const pole = mk(flagGeo, steel, posts.length);
    const cloth = mk(flagCloth, new THREE.MeshStandardMaterial({ color: 0xff8a00, emissive: 0x401800, side: THREE.DoubleSide, roughness: 0.8 }), posts.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    posts.forEach(([s, side], n) => { const p = track.point(s, side * (WALL + 2.2)); p.y = track.height(s, side * (WALL + 1)) - 0.3; Q.setFromAxisAngle(Y, Math.PI / 2 - track.heading(s)); M.compose(p, Q, one); booth.setMatrixAt(n, M); pole.setMatrixAt(n, M); cloth.setMatrixAt(n, M); });
    const lpGeo = (() => { const c = new THREE.CylinderGeometry(0.22, 0.32, 22, 8); c.translate(0, 11, 0); const head = new THREE.BoxGeometry(3.2, 1.6, 0.4); head.translate(0, 22.5, 0); return mergeGeometries([c.toNonIndexed(), head.toNonIndexed()]); })();
    const lp = mk(lpGeo, steel, lights.length);
    const lampFace = new THREE.PlaneGeometry(3.0, 1.4); lampFace.translate(0, 22.5, 0.21);
    const lf = mk(lampFace, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: def.id === 'ember' ? 1.6 : 0.4 }), lights.length);
    lights.forEach(([s, side], n) => { const p = track.point(s, side * (WALL + 5)); p.y = track.height(s, side * (WALL + 1)) - 0.4; Q.setFromAxisAngle(Y, Math.PI / 2 - track.heading(s) + (side > 0 ? -Math.PI / 2 : Math.PI / 2)); M.compose(p, Q, one); lp.setMatrixAt(n, M); lf.setMatrixAt(n, M); });
    const tyreGeo = (() => { const parts = []; for (let k = 0; k < 3; k++) { const t = new THREE.TorusGeometry(0.33, 0.14, 6, 12); t.rotateX(Math.PI / 2); t.translate(0, 0.14 + k * 0.27, 0); parts.push(t.toNonIndexed()); } return mergeGeometries(parts); })();
    const tw = mk(tyreGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), tyres.length);
    let tn = 0; const tc = new THREE.Color();
    if (STREET) tyres.length = 0;
    tyres.forEach(([s, side]) => { for (const o of [0]) { const p = track.point(s, side * (WALL - 0.55 - o)); M.compose(p, Q.identity(), one); tw.setMatrixAt(tn, M); tw.setColorAt(tn, tc.set((tn % 4) < 2 ? 0x1a1a1c : (side > 0 ? 0xe6e6e6 : 0xd02020))); tn++; } });
    tw.count = tn; if (tw.instanceColor) tw.instanceColor.needsUpdate = true;
  }
  // a few hospitality/hotel blocks further out
  const winT2 = TX.windows(9, def.id === 'ember' ? 0.6 : 0.2);
  for (const [s, l, len, h] of [[st + 230, WALL + 40, 40, 22], [st - 260, WALL + 45, 60, 16], [st + 420, -(WALL + 60), 50, 28]]) placeAt(building(len, 18, h, winT2, Math.round(len / 6)), s, l);

  if (STREET) streetDressing(scene, track, def, { W, WALL, N, ds, aniso, fenceMat, steel, concrete, roofMat, nearStart });
  // terrain: follows the track near it, rolls into hills away from it
  const b = track.bounds, M = 650; const x0 = b.mx - M, x1 = b.Mx + M, z0 = b.mz - M, z1 = b.Mz + M;
  const step = q.terrainStep || 12; const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  const tg = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); tg.rotateX(-Math.PI / 2); tg.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const tp = tg.attributes.position, tuv = tg.attributes.uv; const cols = new Float32Array(tp.count * 3);
  const gcol = new THREE.Color(), dry = new THREE.Color(0.86, 0.8, 0.62), lush = new THREE.Color(1, 1, 1);
  for (let v = 0; v < tp.count; v++) {
    const x = tp.getX(v), z = tp.getZ(v); const nd = track.distTo(x, z, 4);
    const hills = noise2(x * 0.004, z * 0.004) * 38 + noise2(x * 0.015 + 9, z * 0.015) * 8;
    const far = track.meanY - 2 + hills;
    let h;
    if (nd.i >= 0) {
      const loc = track.locate(x, z, nd.i); const near = track.height(loc.s, Math.max(-WALL - 1, Math.min(WALL + 1, loc.l))) - 0.45;
      const t = THREE.MathUtils.smoothstep(nd.d, WALL + 4, WALL + 70); h = near + (Math.max(far, near - 3) - near) * t;
    } else h = far;
    if (track.harbour && (nd.i < 0 || nd.d > WALL + 4) && track.harbour.test(x, z)) h = Math.min(h, track.harbour.seaY - 5);
    tp.setY(v, h); tuv.setXY(v, x / 9, z / 9);
    gcol.copy(lush).lerp(dry, Math.min(1, Math.max(0, (h - track.meanY - 8) / 30)));
    const fld = noise2(x * 0.0035 + 40, z * 0.0035 - 17), fine = noise2(x * 0.03, z * 0.03);
    if (fld > 0.62) gcol.lerp(dry, Math.min(0.55, (fld - 0.62) * 3)); // hay-coloured fields
    if (STREET && nd.i >= 0 && nd.d < WALL + 70) gcol.setRGB(0.66, 0.63, 0.58); // paved city ground
    const vb = 0.8 + 0.32 * fine; cols[v * 3] = gcol.r * vb; cols[v * 3 + 1] = gcol.g * vb; cols[v * 3 + 2] = gcol.b * vb * 0.97;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(cols, 3)); tg.computeVertexNormals();
  const terr = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: gtex, vertexColors: true, roughness: 1 })); terr.receiveShadow = true; scene.add(terr);
  { const disk = new THREE.Mesh(new THREE.CircleGeometry(2600, 48), new THREE.MeshStandardMaterial({ map: gtex, color: 0xb8c4a8, roughness: 1 }));
    disk.rotation.x = -Math.PI / 2; disk.position.set(track.center.x, Math.min(track.meanY, track.py.reduce((a, b) => Math.min(a, b), 1e9)) - 6, track.center.z); disk.material.map = gtex.clone(); disk.material.map.userData = {}; /* Texture.clone JSON-copies userData (lowMap) -> broke Low swap */ disk.material.map.repeat.set(300, 300); disk.material.map.needsUpdate = true; scene.add(disk); }
  track.groundAt = (x, z) => { const nd = track.distTo(x, z, 2); if (nd.i >= 0 && nd.d < WALL + 1) { const loc = track.locate(x, z, nd.i); return track.height(loc.s, loc.l); } return null; };
  // distant mountain ring
  { const R0 = 1500, seg = 160, pos = [], idx = [], col = []; const c = track.center;
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, h = 90 + noise2(Math.cos(a) * 3 + 5, Math.sin(a) * 3) * 260;
      for (const [r, y, sh] of [[R0, -40, 0.35], [R0 + 120, h, 0.55], [R0 + 400, -40, 0.4]]) { pos.push(c.x + Math.cos(a) * r, c.y + y, c.z + Math.sin(a) * r); const fc = new THREE.Color(def.fog), mc = new THREE.Color(sh * 0.5, sh * 0.62, sh * 0.6).lerp(fc, 0.5); col.push(mc.r, mc.g, mc.b); } }
    for (let i = 0; i < seg; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k, bb = (i + 1) * 3 + k; idx.push(a, bb, a + 1, a + 1, bb, bb + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }))); }

  // trees (instanced): crossed alpha cards with painted foliage (broadleaf + darker conifers); trunks are on the cards
  const leaf = new THREE.MeshLambertMaterial({ map: SC.leafCard(3), alphaTest: 0.5, side: THREE.DoubleSide });
  const pineM = new THREE.MeshLambertMaterial({ map: SC.pineCard(5), alphaTest: 0.5, side: THREE.DoubleSide });
  const cards = (w, h, n, cy) => { const parts = []; for (let k = 0; k < n; k++) { const g = new THREE.PlaneGeometry(w, h, 2, 2); g.translate(0, h / 2, 0); g.rotateY(k * Math.PI / n);
      const p = g.attributes.position, nr = g.attributes.normal; for (let v = 0; v < p.count; v++) { const nx = p.getX(v), ny = p.getY(v) - cy, nz = p.getZ(v), l = Math.hypot(nx, ny * 0.7, nz) || 1; nr.setXYZ(v, nx / l * 0.6, ny * 0.7 / l * 0.6 + 0.55, nz / l * 0.6); }
      parts.push(g); } return mergeGeometries(parts); };
  const blob = cards(7.2, 8.2, 3, 5.2), pine = cards(4.8, 9.0, 2, 4.0), trunk = new THREE.BufferGeometry();
  const trunkMat = leaf;
  const maxT = Math.round(2400 * def.trees);
  const iBlob = new THREE.InstancedMesh(blob, leaf, maxT), iPine = new THREE.InstancedMesh(pine, pineM, maxT);
  let nb = 0, np = 0, nt = 0; const mtx = new THREE.Matrix4(), qq = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), col2 = new THREE.Color();
  let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const startP = track.point(st, 0);
  for (let tries = 0; tries < maxT * 6 && nb + np < maxT; tries++) {
    const x = b.mx - 260 + rnd() * (b.Mx - b.mx + 520), z = b.mz - 260 + rnd() * (b.Mz - b.mz + 520);
    const nd = track.distTo(x, z, 4); const d = nd.d;
    if (d < WALL + 6) continue; if (track.harbour && track.harbour.test(x, z, 20)) continue; if (d === Infinity && rnd() < 0.6) continue;
    if (Math.hypot(x - startP.x, z - startP.z) < 230 && d < 60) continue; // keep the stands/pits clear
    const loc = nd.i >= 0 ? track.locate(x, z, nd.i) : null;
    let y; if (loc) { const near = track.height(loc.s, Math.sign(loc.l) * (WALL + 1)) - 0.45; const hills = noise2(x * 0.004, z * 0.004) * 38 + noise2(x * 0.015 + 9, z * 0.015) * 8; const far = track.meanY - 2 + hills; const t = THREE.MathUtils.smoothstep(d, WALL + 4, WALL + 70); y = near + (Math.max(far, near - 3) - near) * t; }
    else y = track.meanY - 2 + noise2(x * 0.004, z * 0.004) * 38 + noise2(x * 0.015 + 9, z * 0.015) * 8;
    const s = 0.8 + rnd() * 0.7, isPine = rnd() < (def.id === 'ember' || def.id === 'forest' || def.id === 'hautvale' ? 0.6 : def.street ? 0.08 : 0.35);
    qq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28); sv.set(s, s * (0.9 + rnd() * 0.3), s); pv.set(x, y - 0.2, z);
    mtx.compose(pv, qq, sv);
    if (isPine) { iPine.setMatrixAt(np, mtx); col2.setHSL(0.33 + rnd() * 0.05, 0.25, 0.62 + rnd() * 0.18); iPine.setColorAt(np++, col2); }
    else { iBlob.setMatrixAt(nb, mtx); col2.setHSL(def.id === 'ember' ? 0.09 + rnd() * 0.06 : 0.2 + rnd() * 0.1, def.id === 'ember' ? 0.55 : 0.3, 0.72 + rnd() * 0.2); iBlob.setColorAt(nb++, col2); }
  }
  for (const [m, n] of [[iBlob, nb], [iPine, np]]) { m.count = n; m.userData.full = n; m.castShadow = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; scene.add(m); }
  const trees = [iBlob, iPine];
  return { scene, sun, sunDir, hemi, setLights, trees, sky, envRT: null, skipped: world_skipped };
}

// ---------- street circuits: pavements, Armco + full catch fence, city blocks, harbour with yachts, tunnel, square, lamps ----------
function streetDressing(scene, track, def, M) {
  const { W, WALL, N, ds, aniso, fenceMat, steel, concrete, roofMat, nearStart } = M, sc = def.scale || 1;
  const rnd = (() => { let s = 99; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const at = p => { const loc = track.locate(p[0] * sc, p[1] * sc); return loc; };
  // pavement between road edge and barrier
  const pave = new THREE.MeshStandardMaterial({ color: 0xa7a49c, roughness: 0.95 });
  for (const side of [-1, 1]) { const g = strip(track, side * W / 2, side * (WALL + 0.6), 0.03, (s, a, b) => [0, s / 4, 1, s / 4]); scene.add(Object.assign(new THREE.Mesh(g, pave), { receiveShadow: true })); }
  // Armco rail on the barrier face + catch fence all the way round
  for (const side of [-1, 1]) {
    const rail = strip(track, side * (WALL - 0.06), side * (WALL - 0.06), 0, (s) => [s / 4, 0, s / 4, 1], 1, side > 0 ? i => { const d = track.pitRel(i * ds); return !((d > -131 && d < -96) || (d > 92 && d < 138)); } : null);
    const p = rail.attributes.position; for (let v = 0; v < p.count; v++) p.setY(v, p.getY(v) + (v % 2 ? 0.82 : 0.34)); rail.computeVertexNormals();
    scene.add(new THREE.Mesh(rail, new THREE.MeshStandardMaterial({ color: 0xc9ced4, metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide })));
    const f = strip(track, side * (WALL + 0.25), side * (WALL + 0.25), 0, (s) => [s / 3, 0, s / 3, 1.0], 1, i => !nearStart(i, 150) || side < 0);
    const q = f.attributes.position; for (let v = 0; v < q.count; v++) q.setY(v, q.getY(v) + (v % 2 ? 4.0 : 1.15)); f.computeVertexNormals(); scene.add(new THREE.Mesh(f, fenceMat));
  }
  // harbour: sea plane + quay + moored yachts on the sea side of the start straight
  let harbour = null;
  if (def.harbour) {
    const a = def.harbour.from.map(v => v * sc), b = def.harbour.to.map(v => v * sc), sea = def.harbour.sea.map(v => v * sc);
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len; let nx = -uz, nz = ux;
    if ((sea[0] - a[0]) * nx + (sea[1] - a[1]) * nz < 0) { nx = -nx; nz = -nz; }
    const la = at(def.harbour.from), seaY = track.sample(track.py, la.s) - 1.7;
    harbour = { a, ux, uz, nx, nz, len, seaY, test: (x, z, margin = 0) => { const t = (x - a[0]) * ux + (z - a[1]) * uz, o = (x - a[0]) * nx + (z - a[1]) * nz; return (t > -margin && t < len + margin && o > WALL + 4) || o > 140; } };
    const wm = new THREE.MeshStandardMaterial({ color: 0x1d5a78, roughness: 0.07, metalness: 0.1, envMapIntensity: 1.3 });
    const quad = (t0, t1, o0, o1) => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); const P = g.attributes.position;
      for (let v = 0; v < P.count; v++) { const t = P.getX(v) < 0 ? t0 : t1, o = P.getZ(v) < 0 ? o0 : o1; P.setXYZ(v, a[0] + ux * t + nx * o, seaY, a[1] + uz * t + nz * o); } g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) g.scale(1, -1, 1); return g; };
    scene.add(new THREE.Mesh(mergeGeometries([quad(0, len, WALL + 4, 160), quad(-1600, len + 1600, 140, 2200)]), wm));
    // quay wall face
    { const g = new THREE.PlaneGeometry(len, 1.9); const m = new THREE.Mesh(g, concrete); m.position.set(a[0] + ux * len / 2 + nx * (WALL + 4), seaY + 0.95, a[1] + uz * len / 2 + nz * (WALL + 4)); m.rotation.y = Math.atan2(nx, nz) + Math.PI; scene.add(m); }
    // yachts: hull + cabin + mast, one instanced mesh
    const hull = new THREE.BoxGeometry(4.2, 1.6, 15); { const P = hull.attributes.position; for (let v = 0; v < P.count; v++) if (P.getZ(v) > 0) P.setX(v, P.getX(v) * 0.35); } hull.translate(0, 0.8, 0);
    const cab = new THREE.BoxGeometry(3.2, 1.5, 6.5); cab.translate(0, 2.3, -2); const mast = new THREE.CylinderGeometry(0.08, 0.1, 14, 6); mast.translate(0, 8, 0.5);
    const yg = mergeGeometries([hull, cab, mast]); yg.computeVertexNormals();
    const rows = def.style === 'med' ? 3 : 2, n = Math.floor(len / 7) * rows, ym = new THREE.InstancedMesh(yg, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.1 }), n), Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), c = new THREE.Color();
    let k = 0; for (let row = 0; row < rows; row++) for (let t = 14; t < len - 10 && k < n; t += (rows > 2 ? 7 : 9) + rnd() * 3) { const o = WALL + 13 + row * 24 + rnd() * 2;
      const x = a[0] + ux * t + nx * o, z = a[1] + uz * t + nz * o; Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(nx, nz) + (rnd() - 0.5) * 0.1 + (row ? Math.PI : 0));
      const s = (row === 2 ? 1.3 : 0.8) + rnd() * 0.6; Mx.compose(new THREE.Vector3(x, seaY - 0.4, z), Q, new THREE.Vector3(s, s, s)); ym.setMatrixAt(k, Mx); ym.setColorAt(k, c.set([0xffffff, 0xf2efe6, 0x1d2a44, 0xffffff][k % 4])); k++; }
    ym.count = k; ym.castShadow = true; scene.add(ym);
  }
  track.harbour = harbour;
  // tunnel: concrete box over the road with lamp strips
  if (def.tunnel) {
    let s0 = at(def.tunnel.from).s, s1 = at(def.tunnel.to).s; const inT = i => { const s = i * ds; return s0 < s1 ? s >= s0 && s <= s1 : s >= s0 || s <= s1; };
    const tm = new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.95, side: THREE.DoubleSide });
    const ceil = strip(track, -(WALL + 0.6), WALL + 0.6, 6.6, () => [0, 0, 1, 1], 1, inT); const cm = new THREE.Mesh(ceil, tm); cm.castShadow = true; scene.add(cm);
    for (const side of [-1, 1]) { const g = strip(track, side * (WALL + 0.6), side * (WALL + 0.6), 0, () => [0, 0, 1, 1], 1, inT); const p = g.attributes.position; for (let v = 0; v < p.count; v++) p.setY(v, p.getY(v) + (v % 2 ? 6.6 : -0.5)); g.computeVertexNormals(); const m = new THREE.Mesh(g, tm); m.castShadow = true; scene.add(m);
      const l = strip(track, side * 2.2, side * 2.6, 6.55, () => [0, 0, 1, 1], 1, i => inT(i) && i % 6 < 3); scene.add(new THREE.Mesh(l, new THREE.MeshBasicMaterial({ color: 0xfff1c8, side: THREE.DoubleSide }))); }
    track.tunnel = { inT };
  }
  // city blocks lining the circuit (3 instanced size classes per street style), skipped where they would touch the track, the harbour or the pit/stands
  //  med: low Mediterranean stucco blocks with red tiled roofs; glass: downtown towers; old: narrow stone houses with steep roofs; default: v4 blocks
  const style = def.style || 'blocks', night = !!def.night;
  const SPEC = { med: [[16, 11, 12, 2, 1], [20, 15, 14, 3, 2], [12, 8, 10, 2, 1]], glass: [[24, 62, 24, 0.5, 1.3], [30, 98, 28, 0.62, 2], [18, 40, 18, 0.38, 0.84]], old: [[11, 10, 10, 1, 1], [15, 13, 12, 2, 1], [9, 9, 9, 1, 1]], blocks: [[18, 22, 14, 3, 2], [26, 34, 16, 4, 4], [14, 15, 12, 2, 1]] }[style];
  const roofTile = new THREE.MeshStandardMaterial({ color: style === 'old' ? 0x7a4a36 : 0xb5573a, roughness: 0.8 });
  const classes = SPEC.map(([w, h, d, rx, ry], ci) => {
    let mat;
    if (style === 'blocks') { const t = TX.windows(5 + ci, night ? 0.7 : 0.18); t.anisotropy = aniso; t.repeat.set(rx, ry); mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.25, emissive: 0xffd9a0, emissiveMap: t, emissiveIntensity: night ? 0.9 : 0.04 }); }
    else { const f = SC.facade(style, 5 + ci, night ? 0.32 : style === 'glass' ? 0.12 : 0.06); for (const t of [f.map, f.emissive]) { t.anisotropy = aniso; t.repeat.set(rx, ry); }
      mat = new THREE.MeshStandardMaterial({ map: f.map, roughness: style === 'glass' ? 0.12 : 0.85, metalness: style === 'glass' ? 0.6 : 0, envMapIntensity: style === 'glass' ? 1.6 : 0.6, emissive: 0xffffff, emissiveMap: f.emissive, emissiveIntensity: night ? 1.1 : 0.15 }); }
    const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2 - 1, 0);
    const out = { w, h, d, mesh: new THREE.InstancedMesh(g, [mat, mat, roofMat, concrete, mat, mat], 200), n: 0 };
    if (style === 'med' || style === 'old') { // pitched roof: a prism along the building's width
      const rh = style === 'old' ? d * 0.55 : d * 0.28, shape = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.4, 0), new THREE.Vector2(d / 2 + 0.4, 0), new THREE.Vector2(0, rh)]);
      const rg = new THREE.ExtrudeGeometry(shape, { depth: w + 0.6, bevelEnabled: false }); rg.translate(0, h - 1, -(w + 0.6) / 2); rg.rotateY(Math.PI / 2);
      out.roof = new THREE.InstancedMesh(rg, roofTile, 200); }
    return out;
  });
  const Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), tint = new THREE.Color(), placed = [];
  const tones = { med: [0xf3e2c0, 0xe9c88f, 0xd9a066, 0xe8b48e, 0xf6ead6, 0xd98c62, 0xf0d6a8], glass: [0xb8c8d0, 0xa8bcc8, 0xc8d4dc, 0x9fb4bf], old: [0xe6dccb, 0xd8c8ae, 0xcbb894, 0xe0d2bc], blocks: night ? [0x9aa4b4, 0x8c96a8, 0xb0b8c4] : [0xffd2a6, 0xf7c79c, 0xffe6c4, 0xeab48a, 0xfff1dc, 0xf3d0b0] }[style];
  const step = style === 'old' ? 13 : style === 'med' ? 16 : 21;
  for (let s = 0; s < track.L; s += step) for (const side of [-1, 1]) {
    const ci = Math.floor(rnd() * 3), C = classes[ci]; if (C.n >= 200) continue; const i = Math.floor(s / ds) % N;
    if (nearStart(i, 175)) continue; if (track.tunnel && track.tunnel.inT(i)) continue;
    const off = WALL + (style === 'glass' ? 6 : 3) + C.d / 2 + rnd() * (style === 'old' ? 2 : 6), p = track.point(s, side * off), h = track.heading(s);
    const ang = -h + (side < 0 ? Math.PI : 0); const cs = Math.cos(ang), sn = Math.sin(ang); let ok = true;
    for (const [fx, fz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0], [0, -0.5], [0, 0.5]]) { const lx = fx * C.w, lz = fz * C.d, x = p.x + lx * cs + lz * sn, z = p.z - lx * sn + lz * cs;
      const loc = track.locate(x, z); if (!loc || Math.abs(loc.l) < WALL + 2.5 || (harbour && harbour.test(x, z, 30))) { ok = false; break; } }
    for (const q of placed) if (Math.hypot(q[0] - p.x, q[1] - p.z) < (q[2] + Math.max(C.w, C.d)) * 0.5) { ok = false; break; }
    if (!ok) continue; placed.push([p.x, p.z, Math.max(C.w, C.d)]);
    const hs = style === 'glass' ? 0.6 + rnd() * 0.9 : 0.8 + rnd() * 0.7; Q.setFromAxisAngle(Y, ang); Mx.compose(new THREE.Vector3(p.x, track.sample(track.py, s), p.z), Q, new THREE.Vector3(1, hs, 1));
    C.mesh.setMatrixAt(C.n, Mx); C.mesh.setColorAt(C.n, tint.set(tones[Math.floor(rnd() * tones.length)]));
    if (C.roof) { // roofs ride on top of the scaled body: same placement, lifted by the body's extra height
      Mx.compose(new THREE.Vector3(p.x, track.sample(track.py, s) + (hs - 1) * C.h, p.z), Q, new THREE.Vector3(1, 1, 1)); C.roof.setMatrixAt(C.n, Mx); }
    C.n++;
  }
  for (const C of classes) { for (const m of C.roof ? [C.mesh, C.roof] : [C.mesh]) { m.count = C.n; m.castShadow = true; m.receiveShadow = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; scene.add(m); } }
  // palms (med style): along the pavement behind the barrier and on the quay, where there is room
  if (style === 'med') {
    const pm = new THREE.MeshLambertMaterial({ map: SC.palmCard(8), alphaTest: 0.5, side: THREE.DoubleSide }), parts = [];
    for (let k = 0; k < 3; k++) { const g = new THREE.PlaneGeometry(6, 12); g.translate(0, 6, 0); g.rotateY(k * Math.PI / 3); parts.push(g); }
    const pg = mergeGeometries(parts), pts = [];
    for (let s = 8; s < track.L; s += 19) for (const side of [-1, 1]) { const i = Math.floor(s / ds) % N; if (nearStart(i, 160) || (track.tunnel && track.tunnel.inT(i))) continue;
      const p = track.point(s, side * (WALL + 2.4)); if (harbour && harbour.test(p.x, p.z, 0)) continue; let clear = true; for (const q of placed) if (Math.hypot(q[0] - p.x, q[1] - p.z) < q[2] * 0.5 + 1) { clear = false; break; } if (clear) pts.push([p.x, track.sample(track.py, s), p.z]); }
    if (harbour) for (let t = 10; t < harbour.len; t += 16) pts.push([harbour.a[0] + harbour.ux * t + harbour.nx * (WALL + 2.8), harbour.seaY + 1.7, harbour.a[1] + harbour.uz * t + harbour.nz * (WALL + 2.8)]);
    const im = new THREE.InstancedMesh(pg, pm, pts.length), c2 = new THREE.Color();
    pts.forEach(([x, y, z], k) => { const sc2 = 0.85 + rnd() * 0.4; Q.setFromAxisAngle(Y, rnd() * 6.28); Mx.compose(new THREE.Vector3(x, y - 0.1, z), Q, new THREE.Vector3(sc2, sc2, sc2)); im.setMatrixAt(k, Mx); im.setColorAt(k, c2.setHSL(0.25, 0.2, 0.8 + rnd() * 0.2)); });
    im.castShadow = true; scene.add(im); track.palms = pts.length;
  }
  // casino-style square: ornate domed buildings around a point
  if (def.square) { const c = def.square.map(v => v * sc), stone = new THREE.MeshStandardMaterial({ color: 0xeadfc8, roughness: 0.7 }), dome = new THREE.MeshStandardMaterial({ color: 0x6f8f86, roughness: 0.4, metalness: 0.6 });
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4, x = c[0] + Math.cos(a) * 46, z = c[1] + Math.sin(a) * 46, loc = track.locate(x, z); if (!loc || Math.abs(loc.l) < WALL + 14) continue;
      const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(24, 16, 18), stone); body.position.y = 8; body.castShadow = true; g.add(body);
      for (const sx of [-1, 1]) { const tw = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 20, 12), stone); tw.position.set(sx * 11, 10, 8); g.add(tw); const dm = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), dome); dm.position.set(sx * 11, 20, 8); g.add(dm); }
      const big = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), dome); big.position.y = 16; g.add(big);
      g.position.set(x, track.sample(track.py, loc.s) - 0.5, z); g.lookAt(c[0], g.position.y, c[1]); scene.add(g); }
  }
  // street lamps behind the fence
  { const pole = new THREE.CylinderGeometry(0.09, 0.12, 7, 6); pole.translate(0, 3.5, 0); const arm = new THREE.BoxGeometry(0.08, 0.08, 1.6); arm.translate(0, 6.9, -0.7);
    const pg = mergeGeometries([pole.toNonIndexed(), arm.toNonIndexed()]); const head = new THREE.BoxGeometry(0.35, 0.12, 0.6); head.translate(0, 6.82, -1.4);
    const pts = []; for (let s = 0; s < track.L; s += 34) for (const side of [-1, 1]) { const i = Math.floor(s / ds) % N; if (track.tunnel && track.tunnel.inT(i)) continue; pts.push([s + (side > 0 ? 17 : 0), side]); }
    const pm = new THREE.InstancedMesh(pg, steel, pts.length), hm = new THREE.InstancedMesh(head, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe2b0, emissiveIntensity: def.night ? 4 : 0.3 }), pts.length);
    pts.forEach(([s, side], k) => { const p = track.point(s, side * (WALL + 1.3)); p.y = track.sample(track.py, s); Q.setFromAxisAngle(Y, -track.heading(s) + (side > 0 ? 0 : Math.PI) + Math.PI / 2); Mx.compose(p, Q, new THREE.Vector3(1, 1, 1)); pm.setMatrixAt(k, Mx); hm.setMatrixAt(k, Mx); });
    pm.castShadow = true; scene.add(pm, hm); }
}
