// Procedural canvas textures (no image files). All original.
import * as THREE from 'three';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function tex(c, repeat = true, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function dataTex(c) {
  const t = tex(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

function wrapHash(ix, iy, seed) {
  const s = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function tileNoise(x, y, W, H, freq, seed) {
  const u = (x / W) * Math.PI * 2 * freq, v = (y / H) * Math.PI * 2 * freq;
  return Math.sin(u + seed) * Math.cos(v + seed * 1.3) * 0.55
    + Math.sin(u * 0.5 + v + seed * 2.1) * 0.45;
}
// Seamless wrapped value noise. cellX/cellY must divide W/H.
function wrapValueNoise(x, y, W, H, cellX, cellY, seed) {
  const nx = W / cellX, ny = H / cellY;
  const gx = x / cellX, gy = y / cellY;
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const fx = gx - x0, fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % nx) + nx) % nx, iy0 = ((y0 % ny) + ny) % ny;
  const ix1 = (ix0 + 1) % nx, iy1 = (iy0 + 1) % ny;
  const h00 = wrapHash(ix0, iy0, seed), h10 = wrapHash(ix1, iy0, seed);
  const h01 = wrapHash(ix0, iy1, seed), h11 = wrapHash(ix1, iy1, seed);
  return h00 + (h10 - h00) * sx + ((h01 + (h11 - h01) * sx) - (h00 + (h10 - h00) * sx)) * sy;
}
function normalFromHeight(data, W, H, strength = 1.6) {
  const [c, g] = canvas(W, H);
  const img = g.createImageData(W, H), d = img.data;
  const at = (x, y) => data[((y + H) % H) * W + ((x + W) % W)];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    let nx = -dx, ny = -dy, nz = 1, len = Math.hypot(nx, ny, nz) || 1;
    const i = (y * W + x) * 4;
    d[i] = (nx / len * 0.5 + 0.5) * 255;
    d[i + 1] = (ny / len * 0.5 + 0.5) * 255;
    d[i + 2] = (nz / len * 0.5 + 0.5) * 255;
    d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return dataTex(c);
}

// Asphalt: u = across the road (0..1), v = along. Edge lines are painted in, so no decals fight.
// TX.asphalt() is the Low / default path: 512, { map, rough }, no normal. Signature stays compatible.
// TX.asphaltMaps() is the Medium/High path: 1024, { map, rough, normal }, with userData.lowMap for quality swaps.

function makeAsphalt(edgeColor, W, withNormal) {
  const H = W; const [c, g] = canvas(W, H); const r = rng(7);
  const height = withNormal ? new Float32Array(W * H) : null;
  const img = g.createImageData(W, H), d = img.data;
  const [rc, rg] = canvas(W, H);
  const rimg = rg.createImageData(W, H), rd = rimg.data;
  const line = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const [lr, lg, lb] = line(edgeColor);
  const line0 = Math.round(W / 512 * 10), lineW = Math.max(8, Math.round(W / 512 * 9));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, p = i * 4;
      const u = x / W;
      const n0 = tileNoise(x, y, W, H, 18, 0.4);
      const n1 = tileNoise(x, y, W, H, 54, 1.7);
      const n2 = tileNoise(x, y, W, H, 110, 3.2);
      const grain = n0 * 10 + n1 * 6 + n2 * 4;
      const speck = r();
      const stone = speck < 0.045 ? 22 + r() * 28 : speck > 0.975 ? -18 - r() * 16 : 0;
      const quartz = speck < 0.012 ? 18 : 0;
      const g1 = Math.exp(-((u - 0.36) * (u - 0.36)) / 0.010);
      const g2 = Math.exp(-((u - 0.64) * (u - 0.64)) / 0.010);
      const midBand = Math.exp(-((u - 0.5) * (u - 0.5)) / 0.055);
      const wobble = 0.85 + 0.15 * Math.sin((y / H) * Math.PI * 8 + u * 6);
      const wear = Math.min(1, (g1 * 0.85 + g2 * 0.85 + midBand * 0.40) * wobble);
      const streak = (0.5 + 0.5 * Math.sin((x * 0.35) + Math.sin(y * 0.02) * 4)) * wear;
      let R = 46 + grain + stone + quartz - wear * 16 - streak * 8;
      let G = 48 + grain + stone * 0.9 + quartz - wear * 16 - streak * 8;
      let B = 52 + grain * 0.9 + stone * 0.8 + quartz * 0.8 - wear * 14 - streak * 7;
      const onLine = (x >= line0 && x <= line0 + lineW) || (x >= W - (line0 + lineW) && x <= W - line0);
      if (onLine) {
        const edgeWear = r() * 10;
        R = lr - 4 - edgeWear; G = lg - 4 - edgeWear; B = lb - 6 - edgeWear * 0.5;
        if (height) height[i] = 0.22;
        rd[p] = rd[p + 1] = rd[p + 2] = 110 + r() * 18; rd[p + 3] = 255;
      } else {
        if (height) height[i] = 0.42 + n1 * 0.07 + n2 * 0.05 + (stone > 0 ? 0.18 : stone < 0 ? -0.08 : 0) - wear * 0.12;
        rd[p] = rd[p + 1] = rd[p + 2] = 168 + n1 * 18 + r() * 14 - wear * 52;
        rd[p + 3] = 255;
      }
      d[p] = R < 0 ? 0 : R > 255 ? 255 : R;
      d[p + 1] = G < 0 ? 0 : G > 255 ? 255 : G;
      d[p + 2] = B < 0 ? 0 : B > 255 ? 255 : B;
      d[p + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < (W >= 1024 ? 18 : 14); k++) {
    const x = r() * W, y = r() * H, rw = 18 + r() * 80, rh = 28 + r() * 130, a = 0.04 + r() * 0.07;
    const oil = r() < 0.35, rot = r() * 0.4;
    g.fillStyle = oil ? `rgba(8,10,14,${a + 0.05})` : (r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.4})`);
    for (const oy of [-H, 0, H]) for (const ox of [-W, 0, W]) {
      g.beginPath(); g.ellipse(x + ox, y + oy, rw / 2, rh / 2, rot, 0, Math.PI * 2); g.fill();
    }
  }
  const map = tex(c);
  rg.putImageData(rimg, 0, 0);
  const grad = rg.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0.0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.28, 'rgba(0,0,0,0.12)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  grad.addColorStop(0.72, 'rgba(0,0,0,0.12)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  rg.fillStyle = grad; rg.fillRect(0, 0, W, H);
  const rough = dataTex(rc);
  map.anisotropy = 8; rough.anisotropy = 4;
  map.userData.vantaSurface = 'asphalt';
  rough.userData.vantaSurface = 'asphalt';
  const pack = { map, rough, normal: null };
  if (withNormal && height) {
    pack.normal = normalFromHeight(height, W, H, 1.45);
    pack.normal.anisotropy = 4;
    pack.normal.userData.vantaSurface = 'asphalt';
  }
  return pack;
}

// Medium/High asphalt: taller seamless map (covers 4 road-widths along the track via
// repeat.y = 0.25, since road UVs use v = s / W). Irregular value-noise aggregate,
// darker drier albedo, roughness 0.85–0.95, soft micro-normal. Low still uses makeAsphalt.
function makeAsphaltHi(edgeColor, W, H) {
  const [c, g] = canvas(W, H); const r = rng(7);
  const height = new Float32Array(W * H);
  const img = g.createImageData(W, H), d = img.data;
  const [rc, rg] = canvas(W, H);
  const rimg = rg.createImageData(W, H), rd = rimg.data;
  const line = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const [lr, lg, lb] = line(edgeColor);
  const line0 = Math.round(W / 1024 * 20), lineW = Math.max(8, Math.round(W / 1024 * 18));
  const cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, p = i * 4;
      const u = x / W;
      const nFine = wrapValueNoise(x, y, W, H, 8, 8, 11) * 2 - 1;
      const nMid  = wrapValueNoise(x, y, W, H, 32, 32, 23) * 2 - 1;
      const nMac  = wrapValueNoise(x, y, W, H, 256, 256, 41) * 2 - 1;
      const nMac2 = wrapValueNoise(x, y, W, H, 128, 512, 59) * 2 - 1;
      const grain = nMid * 11 + nFine * 9;
      const macro = nMac * 8 + nMac2 * 5;
      const speck = r();
      const stone = speck < 0.055 ? 18 + r() * 22 : speck > 0.975 ? -14 - r() * 12 : 0;
      const quartz = speck < 0.012 ? 12 : 0;
      const g1 = Math.exp(-((u - 0.36) * (u - 0.36)) / 0.010);
      const g2 = Math.exp(-((u - 0.64) * (u - 0.64)) / 0.010);
      const midBand = Math.exp(-((u - 0.5) * (u - 0.5)) / 0.055);
      const wobble = 0.82 + 0.18 * wrapValueNoise(x, y, W, H, 64, 128, 71);
      const wear = Math.min(1, (g1 * 0.85 + g2 * 0.85 + midBand * 0.40) * wobble);
      const streak = (0.4 + 0.6 * wrapValueNoise(x, y, W, H, 16, 64, 83)) * wear * 0.65;
      let R = 43 + grain + macro + stone + quartz - wear * 14 - streak * 6;
      let G = 44 + grain + macro * 0.95 + stone * 0.9 + quartz - wear * 14 - streak * 6;
      let B = 47 + grain * 0.9 + macro * 0.85 + stone * 0.8 + quartz * 0.8 - wear * 12 - streak * 5;
      const onLine = (x >= line0 && x <= line0 + lineW) || (x >= W - (line0 + lineW) && x <= W - line0);
      if (onLine) {
        const edgeWear = r() * 10;
        R = lr - 4 - edgeWear; G = lg - 4 - edgeWear; B = lb - 6 - edgeWear * 0.5;
        height[i] = 0.15;
        rd[p] = rd[p + 1] = rd[p + 2] = 200 + r() * 16; rd[p + 3] = 255;
      } else {
        height[i] = 0.34 + nFine * 0.035 + nMid * 0.025 + (stone > 0 ? 0.08 : stone < 0 ? -0.04 : 0) - wear * 0.05;
        // 0.85–0.95 dry asphalt; worn rubber is duller (higher roughness)
        let rough = 226 + nMid * 5 + nMac * 4 + r() * 5 + wear * 16;
        if (stone > 0) rough -= 8;
        rough = rough < 217 ? 217 : rough > 245 ? 245 : rough;
        rd[p] = rd[p + 1] = rd[p + 2] = rough; rd[p + 3] = 255;
      }
      d[p] = cl(R); d[p + 1] = cl(G); d[p + 2] = cl(B); d[p + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const nPatch = Math.round(28 * (H / 1024));
  for (let k = 0; k < nPatch; k++) {
    const x = r() * W, y = r() * H, rw = 22 + r() * 90, rh = 40 + r() * 200, a = 0.035 + r() * 0.06;
    const oil = r() < 0.35, rot = r() * 0.4;
    g.fillStyle = oil ? `rgba(8,10,14,${a + 0.04})` : (r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.28})`);
    for (const oy of [-H, 0, H]) for (const ox of [-W, 0, W]) {
      g.beginPath(); g.ellipse(x + ox, y + oy, rw / 2, rh / 2, rot, 0, Math.PI * 2); g.fill();
    }
  }
  const map = tex(c);
  rg.putImageData(rimg, 0, 0);
  const rough = dataTex(rc);
  const along = 1024 / H; // road UVs are v = s / W; stretch so one map covers H/1024 widths
  map.repeat.set(1, along); rough.repeat.set(1, along);
  map.anisotropy = 8; rough.anisotropy = 4;
  map.userData.vantaSurface = 'asphalt';
  rough.userData.vantaSurface = 'asphalt';
  const pack = { map, rough, normal: null };
  pack.normal = normalFromHeight(height, W, H, 0.72);
  pack.normal.repeat.set(1, along);
  pack.normal.anisotropy = 4;
  pack.normal.userData.vantaSurface = 'asphalt';
  return pack;
}

const _texCache = new Map();
function cached(key, fn) { if (_texCache.has(key)) return _texCache.get(key); const v = fn(); _texCache.set(key, v); return v; }

export function asphalt(edgeColor = '#f2f2ee') {
  return cached('asp:lo:' + edgeColor, () => makeAsphalt(edgeColor, 512, false));
}

export function asphaltMaps(edgeColor = '#f2f2ee') {
  return cached('asp:hi2:' + edgeColor, () => {
    const detail = makeAsphaltHi(edgeColor, 1024, 4096);
    const low = asphalt(edgeColor);
    detail.map.userData.lowMap = low.map;
    detail.rough.userData.lowMap = low.rough;
    return detail;
  });
}

export function grass(seed = 11, base = [74, 112, 52]) {
  return cached('gr:lo:' + seed + ':' + base.join(','), () => {
    const W = 256; const [c, g] = canvas(W, W); const r = rng(seed);
    const img = g.createImageData(W, W), d = img.data;
    const cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 4;
      const n = (r() - 0.5) * 38, m = r() < 0.08 ? 18 : 0;
      d[p] = cl(base[0] + n * 0.7 + m); d[p + 1] = cl(base[1] + n + m); d[p + 2] = cl(base[2] + n * 0.5); d[p + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < 40; k++) {
      const x = r() * W, y = r() * W, rad = 8 + r() * 26;
      g.fillStyle = `rgba(${r() < 0.5 ? '30,50,20' : '140,160,80'},0.08)`;
      for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) { g.beginPath(); g.arc(x + ox, y + oy, rad, 0, 7); g.fill(); }
    }
    const map = tex(c);
    map.userData.vantaSurface = 'grass';
    return map;
  });
}

export function grassMaps(seed = 11, base = [74, 112, 52]) {
  return cached('gr:hi:' + seed + ':' + base.join(','), () => {
    const W = 512; const [c, g] = canvas(W, W); const r = rng(seed);
    const height = new Float32Array(W * W);
    const img = g.createImageData(W, W), d = img.data;
    const [rc, rg] = canvas(W, W);
    const rimg = rg.createImageData(W, W), rd = rimg.data;
    const cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, p = i * 4;
      const n0 = tileNoise(x, y, W, W, 6, seed * 0.01);
      const n1 = tileNoise(x, y, W, W, 22, seed * 0.02 + 1);
      const n2 = tileNoise(x, y, W, W, 70, seed * 0.03 + 2);
      const dry = Math.max(0, n0 * 0.6 + n1 * 0.3);
      const blade = n2 * 10;
      d[p] = cl(base[0] + n0 * 14 + blade * 0.5 + dry * 18);
      d[p + 1] = cl(base[1] + n0 * 16 + blade + dry * 8);
      d[p + 2] = cl(base[2] + n0 * 8 + blade * 0.3 - dry * 6);
      d[p + 3] = 255;
      height[i] = 0.45 + n1 * 0.12 + n2 * 0.08;
      rd[p] = rd[p + 1] = rd[p + 2] = 200 + n1 * 20; rd[p + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < 56; k++) {
      const x = r() * W, y = r() * W, rad = 10 + r() * 36;
      const dark = r() < 0.55;
      g.fillStyle = dark ? 'rgba(30,50,20,0.10)' : 'rgba(150,165,80,0.09)';
      for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) { g.beginPath(); g.arc(x + ox, y + oy, rad, 0, 7); g.fill(); }
    }
    g.lineWidth = 1;
    for (let k = 0; k < 900; k++) {
      const x = r() * W, y = r() * W, a = r() * Math.PI, len = 3 + r() * 7;
      g.strokeStyle = r() < 0.5 ? 'rgba(20,40,10,0.16)' : 'rgba(200,220,120,0.10)';
      for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) {
        g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len); g.stroke();
      }
    }
    const map = tex(c);
    rg.putImageData(rimg, 0, 0);
    const rough = dataTex(rc);
    const normal = normalFromHeight(height, W, W, 1.4);
    const low = grass(seed, base);
    map.userData.vantaSurface = 'grass';
    map.userData.lowMap = low;
    map.userData.normal = normal; map.userData.rough = rough;
    normal.userData.vantaSurface = 'grass';
    return { map, normal, rough };
  });
}

export function kerb(a = '#d8262b', b = '#f3f3f0') {
  return cached('kb:lo:' + a + b, () => {
    const [c, g] = canvas(64, 128);
    g.fillStyle = a; g.fillRect(0, 0, 64, 64); g.fillStyle = b; g.fillRect(0, 64, 64, 64);
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, 6, 128);
    const map = tex(c);
    map.userData.vantaSurface = 'kerb';
    return map;
  });
}

export function kerbMaps(a = '#d8262b', b = '#f3f3f0') {
  return cached('kb:hi:' + a + b, () => {
    const W = 128, H = 256; const [c, g] = canvas(W, H); const r = rng(19);
    const half = H / 2;
    const parse = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const A = parse(a), B = parse(b);
    const height = new Float32Array(W * H);
    const img = g.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) {
      const base = (y % H < half) ? A : B;
      const seam = (y % half < 3 || y % half > half - 4) ? -18 : 0;
      for (let x = 0; x < W; x++) {
        const i = y * W + x, p = i * 4;
        const dirt = r() * 14 + (x < 8 || x > W - 9 ? 18 : 0);
        const scuff = r() < 0.04 ? -20 : 0;
        const bevel = x < 6 ? x / 6 : x > W - 6 ? (W - 1 - x) / 6 : 1;
        d[p] = Math.max(0, base[0] + seam - dirt + scuff);
        d[p + 1] = Math.max(0, base[1] + seam - dirt + scuff);
        d[p + 2] = Math.max(0, base[2] + seam - dirt * 0.8 + scuff);
        d[p + 3] = 255;
        height[i] = 0.35 + bevel * 0.25 + seam * 0.01;
      }
    }
    g.putImageData(img, 0, 0);
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, 0, 7, H);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(8, 0, 5, H);
    const map = tex(c);
    const normal = normalFromHeight(height, W, H, 2.4);
    const [rc2, g2] = canvas(W, H);
    const im2 = g2.createImageData(W, H);
    for (let i = 0; i < im2.data.length; i += 4) {
      const y = (i / 4 / W) | 0, seam = (y % half < 3 || y % half > half - 4);
      const v = seam ? 200 : 130 + (r() * 30);
      im2.data[i] = im2.data[i + 1] = im2.data[i + 2] = v; im2.data[i + 3] = 255;
    }
    g2.putImageData(im2, 0, 0);
    const rough = dataTex(rc2);
    const low = kerb(a, b);
    map.userData.vantaSurface = 'kerb';
    map.userData.lowMap = low;
    map.userData.normal = normal; map.userData.rough = rough;
    normal.userData.vantaSurface = 'kerb';
    return { map, normal, rough };
  });
}

export function wall(seed = 5, brands) {
  // concrete barrier with original sponsor-style panels
  const W = 1024, H = 64; const [c, g] = canvas(W, H); const r = rng(seed);
  g.fillStyle = '#c9c7c0'; g.fillRect(0, 0, W, H);
  const img = g.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) { const n = (r() - 0.5) * 20; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
  g.putImageData(img, 0, 0);
  const names = brands || [['ZAVBOX', '#0f1d3a', '#f5b94a'], ['APEX OIL', '#b0161c', '#ffffff'], ['NORTHLINE', '#11553b', '#e8f4ea'], ['VOLTA', '#1d1d1f', '#3fd3ff']];
  const pw = W / names.length;
  names.forEach(([t, bg, fg], i) => {
    g.fillStyle = bg; g.fillRect(i * pw + 6, 10, pw - 12, H - 20);
    g.fillStyle = fg; g.font = '900 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t, i * pw + pw / 2, H / 2 + 1);
  });
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, H - 4, W, 4);
  return tex(c);
}

export function crowd(seed = 9) {
  const W = 512, H = 128; const [c, g] = canvas(W, H); const r = rng(seed);
  g.fillStyle = '#3a3f4a'; g.fillRect(0, 0, W, H);
  const cols = ['#e64b3c', '#f3c623', '#2e86de', '#f5f5f5', '#27ae60', '#ff7f50', '#8e44ad', '#222', '#d35400', '#ecf0f1'];
  for (let y = 6; y < H; y += 12) for (let x = 3; x < W; x += 7 + r() * 3) {
    if (r() < 0.12) continue;
    g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(x, y + r() * 2, 5, 7);
    g.fillStyle = '#e0b08a'; g.fillRect(x + 1, y - 3 + r() * 2, 3, 3);
  }
  return tex(c);
}

export function windows(seed = 4, lit = 0.25) {
  const W = 256, H = 256; const [c, g] = canvas(W, H); const r = rng(seed);
  g.fillStyle = '#9aa0a8'; g.fillRect(0, 0, W, H);
  for (let y = 8; y < H; y += 32) for (let x = 6; x < W; x += 32) {
    const on = r() < lit; g.fillStyle = on ? '#ffe6a8' : `rgb(${40 + r() * 30},${60 + r() * 30},${80 + r() * 30})`;
    g.fillRect(x, y, 22, 20); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(x, y, 22, 4);
  }
  return tex(c);
}

export function banner(text, sub, bg = '#0f1d3a', fg = '#ffffff', accent = '#f5b94a') {
  const W = 1024, H = 128; const [c, g] = canvas(W, H);
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, bg); gr.addColorStop(0.5, '#1b2f5c'); gr.addColorStop(1, bg);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = accent; g.fillRect(0, 0, W, 8); g.fillRect(0, H - 8, W, 8);
  g.fillStyle = fg; g.font = 'italic 900 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, W / 2, sub ? 54 : 66);
  if (sub) { g.font = '700 26px system-ui, sans-serif'; g.fillStyle = accent; g.fillText(sub, W / 2, 102); }
  const t = tex(c, false); return t;
}

export function checker() {
  const [c, g] = canvas(128, 32);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 16, y * 16, 16, 16); }
  return tex(c);
}

export function blobShadow() {
  const [c, g] = canvas(128, 128);
  const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); return t;
}

export function fence() {
  const [c, g] = canvas(64, 64);
  g.strokeStyle = 'rgba(200,205,210,0.9)'; g.lineWidth = 2;
  for (let i = -64; i < 128; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); }
  const t = tex(c); return t;
}

export function gravel() {
  const W = 256; const [c, g] = canvas(W, W); const r = rng(21);
  const img = g.createImageData(W, W);
  for (let i = 0; i < img.data.length; i += 4) { const n = 150 + (r() - 0.5) * 90; img.data[i] = n + 18; img.data[i + 1] = n + 8; img.data[i + 2] = n - 12; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0); return tex(c);
}
