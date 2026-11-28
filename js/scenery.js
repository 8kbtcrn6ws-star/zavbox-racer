// Procedural scenery textures (canvas, generated at load): alpha-card foliage, clouds, rubber line, skid marks.
import * as THREE from 'three';

const cache = new Map();
const once = (k, fn) => { if (!cache.has(k)) cache.set(k, fn()); return cache.get(k); };
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function vnoise(seed) { // tileable-ish value noise in [0,1]
  const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed * 17.3) * 43758.5453; return s - Math.floor(s); };
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1); return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv; };
}

// Broadleaf canopy card: hundreds of small leaves in a lumpy crown, darker inside/below, trunk + branches at the bottom.
export function leafCard(seed = 3) {
  return once('leaf' + seed, () => {
    const S = 256, [c, g] = canvas(S, S), r = rng(seed);
    // trunk and branches
    g.strokeStyle = '#4a3626'; g.lineCap = 'round';
    g.lineWidth = 9; g.beginPath(); g.moveTo(S / 2, S); g.lineTo(S / 2 + 2, S * 0.55); g.stroke();
    g.lineWidth = 4; for (let k = 0; k < 6; k++) { const y = S * (0.62 + r() * 0.2); g.beginPath(); g.moveTo(S / 2, y); g.lineTo(S / 2 + (r() - 0.5) * 120, y - 30 - r() * 50); g.stroke(); }
    // crown: union of blobs
    const blobs = []; for (let k = 0; k < 9; k++) blobs.push([S / 2 + (r() - 0.5) * 120, S * 0.38 + (r() - 0.5) * 90, 38 + r() * 30]);
    const inCrown = (x, y) => { let best = -1; for (const [bx, by, br] of blobs) best = Math.max(best, 1 - Math.hypot(x - bx, y - by) / br); return best; };
    for (let n = 0; n < 2600; n++) {
      const x = r() * S, y = r() * S * 0.82, d = inCrown(x, y); if (d < -0.05) continue;
      const shade = 0.55 + 0.45 * Math.min(1, d * 1.4 + (1 - y / S) * 0.5) + (r() - 0.5) * 0.25;
      const hue = 88 + r() * 30, light = Math.max(10, Math.min(52, 14 + shade * 26));
      g.fillStyle = `hsl(${hue},${42 + r() * 18}%,${light}%)`;
      g.save(); g.translate(x, y); g.rotate(r() * Math.PI); g.beginPath(); g.ellipse(0, 0, 3 + r() * 3, 1.6 + r() * 1.6, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
    return tex(c);
  });
}
// Conifer card: layered drooping branch tiers, dark blue-green.
export function pineCard(seed = 5) {
  return once('pine' + seed, () => {
    const W = 128, H = 256, [c, g] = canvas(W, H), r = rng(seed);
    g.fillStyle = '#3b2b1f'; g.fillRect(W / 2 - 3, H * 0.8, 6, H * 0.2);
    for (let t = 0; t < 14; t++) {
      const y = H * (0.08 + t * 0.055), half = (t + 2) * 3.6;
      for (let n = 0; n < 70; n++) {
        const u = (r() * 2 - 1), x = W / 2 + u * half, yy = y + Math.abs(u) * 12 + r() * 10;
        const l = 9 + r() * 14 - Math.abs(u) * 2 + (t / 14) * 3;
        g.strokeStyle = `hsl(${140 + r() * 25},${30 + r() * 20}%,${l}%)`; g.lineWidth = 1.5 + r() * 1.5;
        g.beginPath(); g.moveTo(W / 2 + u * half * 0.3, y + Math.abs(u) * 4); g.lineTo(x, yy); g.stroke();
      }
    }
    return tex(c);
  });
}
// Soft cumulus layer for a sky dome (u wraps around, v = altitude; fades at the horizon and zenith).
export function cloudTex(seed = 7) {
  return once('cloud' + seed, () => {
    const W = 512, H = 128, [c, g] = canvas(W, H), img = g.createImageData(W, H), d = img.data, n = vnoise(seed);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = 0, a = 0.5, f = 1 / 32; for (let o = 0; o < 5; o++) { const fx = x * f, fy = y * f * 2.2; v += a * n(fx % (W * f) , fy); a *= 0.5; f *= 2; }
      const yy = y / H, band = Math.pow(yy, 1.2) * Math.min(1, (1 - yy) / 0.1); // canvas bottom = horizon: denser low down, haze-faded at the horizon
      const cov = Math.max(0, (v - 0.58) * 4.2) * band;
      const i = (y * W + x) * 4, shade = 188 + 67 * Math.min(1, cov * 1.3); // grey wispy edges/bases, white dense cores
      d[i] = d[i + 1] = shade; d[i + 2] = Math.min(255, shade + 6); d[i + 3] = Math.min(255, cov * 255);
    }
    g.putImageData(img, 0, 0);
    const t = tex(c, { repeat: true }); t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}
// Rubbered-in racing line: two darker tyre bands across u, streaky along v. Used as an alphaMap (green channel).
export function rubberTex() {
  return once('rubber', () => {
    const W = 64, H = 256, [c, g] = canvas(W, H), r = rng(11), img = g.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / (W - 1), bands = Math.exp(-((u - 0.27) ** 2) / 0.012) + Math.exp(-((u - 0.73) ** 2) / 0.012), base = 0.35 * Math.sin(Math.PI * u);
      const v = Math.min(1, (bands * 0.8 + base) * (0.75 + r() * 0.5)) * 255; const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0); return tex(c, { repeat: true, srgb: false });
  });
}
// Skid marks: broken dark streak pairs (alphaMap).
export function skidTex() {
  return once('skid', () => {
    const W = 64, H = 256, [c, g] = canvas(W, H), r = rng(23); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 10; k++) {
      const x = 6 + r() * (W - 20), y0 = r() * H, len = 40 + r() * 140, a = 0.25 + r() * 0.55, wob = (r() - 0.5) * 8;
      for (const off of [0, 10]) { const grd = g.createLinearGradient(0, y0, 0, y0 + len); grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.3, `rgba(255,255,255,${a})`); grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.strokeStyle = grd; g.lineWidth = 3 + r() * 2; g.beginPath(); g.moveTo(x + off, y0); g.quadraticCurveTo(x + off + wob, y0 + len / 2, x + off + wob * 0.3, y0 + len); g.stroke(); }
    }
    return tex(c, { repeat: true, srgb: false });
  });
}
// Live cockpit display (gear, speed, rev lights) drawn each few frames by main.js.
export function makeDash() {
  const [c, g] = canvas(256, 96); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  let last = '';
  const draw = (gear, kmh, rpm) => {
    const key = gear + '|' + Math.round(kmh) + '|' + Math.round(rpm * 15); if (key === last) return; last = key;
    g.fillStyle = '#05070a'; g.fillRect(0, 0, 256, 96);
    const n = 15, lit = Math.round(rpm * n);
    for (let k = 0; k < n; k++) { g.fillStyle = k < lit ? (k < 9 ? '#2bd46a' : k < 13 ? '#ff3b3b' : '#4aa3ff') : '#1a2128'; g.fillRect(8 + k * 16, 6, 12, 8); }
    g.fillStyle = '#ffffff'; g.font = 'bold 58px Arial, sans-serif'; g.textAlign = 'center'; g.fillText(String(gear), 128, 80);
    g.font = 'bold 26px Arial, sans-serif'; g.textAlign = 'left'; g.fillStyle = '#e8edf2'; g.fillText(String(Math.round(kmh)), 10, 72);
    g.font = '12px Arial, sans-serif'; g.fillStyle = '#8aa0b4'; g.fillText('KM/H', 12, 88); g.textAlign = 'right'; g.fillText('GEAR', 244, 88);
    t.needsUpdate = true;
  };
  return { tex: t, draw, key: () => last };
}

// ---------- v5 street styles: facades, palms, cobbles ----------
// Building facade for a street style. Returns { map, emissive } (emissive: lit panes only, black elsewhere).
//  med: pale stucco (tinted per instance) with shuttered windows, balconies with railings and arched shopfronts
//  glass: blue-green curtain wall with mullions, some panes lit warm or cool
//  old: weathered stone courses with small shuttered windows and a timber shopfront
export function facade(style, seed = 1, lit = 0.2) {
  return once('fac' + style + seed + lit, () => {
    const S = 256, [c, g] = canvas(S, S), [ce, ge] = canvas(S, S), r = rng(seed);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
    if (style === 'glass') {
      g.fillStyle = '#2b4752'; g.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += 16) for (let x = 0; x < S; x += 16) {
        const on = r() < lit, sh = 30 + r() * 25 + (y / S) * 20;
        g.fillStyle = on ? (r() < 0.7 ? '#ffd9a0' : '#d8ecff') : `rgb(${sh * 0.6},${sh * 1.05},${sh * 1.2})`; g.fillRect(x + 1, y + 1, 14, 14);
        if (on) { ge.fillStyle = g.fillStyle; ge.fillRect(x + 1, y + 1, 14, 14); }
        g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x + 1, y + 1, 14, 3);
      }
      g.fillStyle = '#9aa6ad'; for (let y = 0; y < S; y += 64) g.fillRect(0, y, S, 2);
    } else if (style === 'old') {
      g.fillStyle = '#cbbfa8'; g.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += 8) for (let x = (y / 8) % 2 * 10; x < S; x += 20) { const v = 170 + r() * 50; g.fillStyle = `rgb(${v},${v * 0.93},${v * 0.82})`; g.fillRect(x, y, 19, 7); }
      for (let fl = 0; fl < 3; fl++) for (let k = 0; k < 3; k++) { const x = 22 + k * 80, y = 18 + fl * 62;
        g.fillStyle = '#4a3a2a'; g.fillRect(x - 12, y, 10, 34); g.fillRect(x + 26, y, 10, 34);
        const on = r() < lit; g.fillStyle = on ? '#ffd38a' : '#2a2a2c'; g.fillRect(x, y, 24, 34); if (on) { ge.fillStyle = '#ffd38a'; ge.fillRect(x, y, 24, 34); }
        g.fillStyle = '#e8e0d0'; g.fillRect(x - 2, y + 34, 28, 4); }
      g.fillStyle = '#5a3d26'; g.fillRect(0, 214, S, 42); g.fillStyle = '#2e2620'; for (let x = 12; x < S; x += 64) g.fillRect(x, 220, 40, 36);
    } else { // med
      g.fillStyle = '#f2ece2'; g.fillRect(0, 0, S, S);
      for (let n = 0; n < 900; n++) { g.fillStyle = `rgba(${r() < 0.5 ? '120,100,80' : '255,255,255'},${0.03 + r() * 0.05})`; g.fillRect(r() * S, r() * S, 2 + r() * 6, 2 + r() * 6); }
      const shut = ['#3f6b4a', '#5a7f8a', '#7a4b2a', '#3f6b4a'][Math.floor(r() * 4)];
      for (let fl = 0; fl < 3; fl++) for (let k = 0; k < 4; k++) { const x = 14 + k * 62, y = 14 + fl * 60;
        const on = r() < lit; g.fillStyle = on ? '#ffd9a0' : '#3a3632'; g.fillRect(x + 8, y, 22, 36); if (on) { ge.fillStyle = '#ffd9a0'; ge.fillRect(x + 8, y, 22, 36); }
        g.fillStyle = shut; if (r() < 0.6) { g.fillRect(x, y, 8, 36); g.fillRect(x + 30, y, 8, 36); } else g.fillRect(x + 8, y, 22, 36 * r());
        g.fillStyle = '#e4dccf'; g.fillRect(x - 2, y - 4, 42, 4);
        if (fl > 0 && r() < 0.7) { g.fillStyle = '#d8d0c2'; g.fillRect(x - 4, y + 36, 46, 4); g.strokeStyle = '#2a2a2a'; g.lineWidth = 1.5; g.strokeRect(x - 4, y + 26, 46, 10); for (let b = x; b < x + 42; b += 5) { g.beginPath(); g.moveTo(b, y + 26); g.lineTo(b, y + 36); g.stroke(); } } }
      g.fillStyle = '#d9cbb2'; g.fillRect(0, 196, S, 60);
      for (let k = 0; k < 4; k++) { const x = 16 + k * 62; g.fillStyle = '#2c2a28'; g.beginPath(); g.moveTo(x, 256); g.lineTo(x, 218); g.arc(x + 17, 218, 17, Math.PI, 0); g.lineTo(x + 34, 256); g.fill();
        if (r() < 0.5) { g.fillStyle = ['#b33a2e', '#2e5a8a', '#2e7a4a'][k % 3]; g.fillRect(x - 4, 200, 42, 8); } }
    }
    const t = tex(c, { repeat: true }), e = tex(ce, { repeat: true }); return { map: t, emissive: e };
  });
}
// Palm tree card: slightly curved ringed trunk with a crown of drooping fronds.
export function palmCard(seed = 8) {
  return once('palm' + seed, () => {
    const W = 128, H = 256, [c, g] = canvas(W, H), r = rng(seed);
    for (let y = H; y > 70; y -= 3) { const t = (H - y) / (H - 70), x = W / 2 + Math.sin(t * 1.6) * 10; g.fillStyle = `rgb(${110 + r() * 20},${88 + r() * 14},${62})`; g.fillRect(x - 4 + t * 1.5, y - 3, 8 - t * 3, 3); g.fillStyle = 'rgba(40,30,20,0.35)'; g.fillRect(x - 4 + t * 1.5, y - 1, 8 - t * 3, 1); }
    const cx = W / 2 + Math.sin(1.6) * 10, cy = 72;
    for (let f = 0; f < 13; f++) { const a = -Math.PI + (f / 12) * Math.PI + (r() - 0.5) * 0.2, len = 44 + r() * 16;
      for (let k = 0; k < 26; k++) { const t = k / 25, x = cx + Math.cos(a) * len * t, y = cy + Math.sin(a) * len * t * 0.55 + t * t * 34;
        g.strokeStyle = `hsl(${95 + r() * 25},${40 + r() * 15}%,${18 + r() * 14}%)`; g.lineWidth = 1.4; const lf = 9 * (1 - t * 0.6);
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + 1.3) * lf, y + Math.sin(a + 1.3) * lf + 4); g.moveTo(x, y); g.lineTo(x + Math.cos(a - 1.3) * lf, y + Math.sin(a - 1.3) * lf + 4); g.stroke(); } }
    return tex(c);
  });
}
// Cobblestone road surface (colour + roughness), tiles along the track like the asphalt.
export function cobbles(seed = 4) {
  return once('cob' + seed, () => {
    const S = 512, [c, g] = canvas(S, S), r = rng(seed);
    g.fillStyle = '#4c4842'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 16) { const off = (y / 16) % 2 * 9; for (let x = -18 + off; x < S; x += 18) { const v = 92 + r() * 46, w = 15 + r() * 2;
      g.fillStyle = `rgb(${v},${v * 0.95},${v * 0.88})`; g.beginPath(); g.ellipse(x + 9, y + 8, w / 2, 7, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.ellipse(x + 8, y + 6, w / 3, 3, 0, 0, Math.PI * 2); g.fill(); } }
    const t = tex(c, { repeat: true }); return t;
  });
}
