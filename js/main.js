// Zavbox Racer: state machine, race loop, camera, HUD, menus, quality.
import * as THREE from 'three';
import { TRACKS, Track, buildScene } from './track.js';
import { customDef } from './trackgen.js';
import { makeDash } from './scenery.js';
import { applyLook, updateLook, setLookQuality, disposeLook, addContactShadow, attachLightGlows } from './look.js';
import { CARS, buildCar, LIVERIES, DEFAULT_LIVERY, liveryOf } from './cars.js';
import { CarSim, AIDriver, collide, RULES, wantsPit } from './physics.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import * as TX from './textures.js';

const P = new URLSearchParams(location.search);
const TEST = P.get('test') === '1', SIM = Math.max(1, Math.min(12, +P.get('sim') || 1));
const ZAVBOX_URL = 'https://8kbtcrn6ws-star.github.io/zavbox/';
const URL_LAPS = +P.get('laps') || 0;
// race length: N laps or a time limit (then each car finishes the lap it is on when time runs out)
const LENGTHS = ['1', '3', '5', '10', 'custom', 't5', 't10', 't20'];
const lenSet = { length: localStorage.getItem('zbr.length') || '3', custom: Math.max(2, Math.min(50, +localStorage.getItem('zbr.custom') || 15)) };
if (P.get('length')) lenSet.length = P.get('length');
function raceLength() { if (URL_LAPS && !P.get('length')) return { laps: Math.max(1, Math.min(50, URL_LAPS)), time: 0 };
  const L = lenSet.length; if (L[0] === 't') return { laps: 0, time: (+P.get('tlimit') || +L.slice(1) * 60) }; return { laps: L === 'custom' ? lenSet.custom : +L, time: 0 }; }
const lengthLabel = (rl = raceLength()) => rl.time ? `${rl.time >= 60 ? Math.round(rl.time / 60) + ' min' : rl.time + ' s'} race` : `${rl.laps} lap${rl.laps > 1 ? 's' : ''}`;
let LAPS = raceLength().laps || 1;
// race rules: damage, tyre wear, mandatory pit stop
const rules = { damage: P.get('damage') || localStorage.getItem('zbr.damage') || 'cosmetic', wear: P.get('wear') || localStorage.getItem('zbr.wear') || 'normal', mand: P.get('mand') ? P.get('mand') === '1' : localStorage.getItem('zbr.mand') === 'on' };
const DMG_OPTS = ['off', 'cosmetic', 'realistic'], WEAR_OPTS = ['off', 'normal', 'high'], cap = x => x[0].toUpperCase() + x.slice(1);
const DRIVERS = ['R. Okafor', 'M. Lindqvist', 'T. Sato', 'A. Moreau', 'J. Castillo'];
const $ = id => document.getElementById(id);

// ---------- renderer & quality ----------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
let gpu = ''; try { const gl = renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch {}
const softwareGPU = /swiftshader|llvmpipe|software/i.test(gpu);
const QUALITY = {
  low: { scale: 0.5, shadows: false, shadowSize: 512, trees: 0.25, env: false },
  medium: { scale: 0.8, shadows: true, shadowSize: 1024, trees: 0.5 },
  high: { scale: 1.0, shadows: true, shadowSize: 2048, trees: 0.8 }
};
const LEVELS = ['low', 'medium', 'high'];
const settings = { quality: localStorage.getItem('zbr.quality') || 'auto', cam: localStorage.getItem('zbr.cam') || 'chase', fps: localStorage.getItem('zbr.fps') === 'on' };
if (P.get('quality')) settings.quality = P.get('quality');
let level = settings.quality === 'auto' ? (softwareGPU ? 'low' : 'high') : settings.quality;
let lastQChange = 0;
function applyQuality() {
  const q = QUALITY[level]; document.body.dataset.q = level;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * q.scale);
  renderer.setSize(innerWidth, innerHeight, false);
  if (world) {
    const sun = world.sun; if (sun.castShadow !== q.shadows) { sun.castShadow = q.shadows; }
    if (sun.shadow.mapSize.x !== q.shadowSize) { sun.shadow.mapSize.set(q.shadowSize, q.shadowSize); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    for (const m of world.trees) m.count = Math.round(m.userData.full * q.trees);
    setLookQuality(renderer, world.scene, level);
    // Low: drop the PMREM environment (per-pixel env sampling was the biggest Low cost after the cars); keep it for Medium/High
    if (q.env === false) { if (world.scene.environment) world.scene.userData.envKeep = world.scene.environment; world.scene.environment = null; }
    else if (!world.scene.environment && world.scene.userData.envKeep) world.scene.environment = world.scene.userData.envKeep;
  }
  window.__racer && (window.__racer.level = level);
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 5000);
const input = new Input(), sound = new Sound();
let world = null, track = null, trackIdx = 0, scene = null;
let carIdx = 0, paintIdx = 0; // paintIdx is the colour theme index into LIVERIES
const themeDefault = i => Math.max(0, LIVERIES.findIndex(t => t.id === DEFAULT_LIVERY[CARS[i].id]));
// AI themes: every theme except the player's, in a fixed shuffled order, so no two cars on the grid match (6 cars, 8 themes)
const themeOrder = (mine, n) => LIVERIES.map((t, i) => i).filter(i => i !== mine).map((i, k) => [(i * 5 + 3) % 8 + k * 0.01, i]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, n);
let state = 'loading', prevState = 'menu';
let race = null; let menuCar = null; let menuT = 0;
const blobTex = TX.blobShadow();

function setState(s) { prevState = state; state = s; document.body.dataset.state = s; focusFirst(); window.__racer.state = s; }
function fade(fn) { const f = $('fade'); f.classList.add('on'); setTimeout(() => { fn(); requestAnimationFrame(() => f.classList.remove('on')); }, 360); }

async function loadTrack(i) {
  if (track && trackIdx === i && world) return;
  $('load-msg').textContent = 'Building ' + TRACKS[i].name + '…';
  const was = state; if (state !== 'loading') setState('loading');
  await new Promise(r => setTimeout(r, 30));
  if (world) { disposeLook(world.scene); world.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); world.envRT?.dispose(); }
  trackIdx = i; track = new Track(TRACKS[i]);
  world = buildScene(track, renderer, { shadowSize: QUALITY[level].shadowSize, quality: level });
  scene = world.scene; renderer.toneMappingExposure = TRACKS[i].exposure; if (TEST) window.__racerScene = scene;
  applyLook(renderer, scene, TRACKS[i].id, level); attachLightGlows(scene);
  applyQuality(); drawMinimapBase();
  menuCar = null;
}

// ---------- car meshes ----------
function makeCarMesh(spec, theme) {
  const th = LIVERIES[theme]; const m = buildCar(spec, th.base, undefined, { livery: th.id }); m.userData.themeIdx = theme;
  if (addContactShadow) addContactShadow(m); // Vanta's contact shadow (replaces the old parented blob)
  else { const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 5.2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.04; m.add(sh); }
  addBrakeGlow(m);
  return m;
}
// hot front discs glow orange after heavy braking (one additive ring per front brake, hidden when cold)
function addBrakeGlow(m) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xff4a0c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const rings = [];
  m.traverse(o => { if (o.isMesh && o.name === 'brake') {
    o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, r = Math.min(b.max.y - b.min.y, b.max.z - b.min.z) / 2;
    const g = new THREE.Mesh(new THREE.RingGeometry(r * 0.42, r * 0.93, 28), mat); g.rotation.y = Math.PI / 2;
    g.position.set((b.max.x + b.min.x) / 2, (b.max.y + b.min.y) / 2, (b.max.z + b.min.z) / 2); g.visible = false; g.renderOrder = 2; rings.push([o, g]); } });
  for (const [o, g] of rings) o.add(g);
  m.userData.brakeGlow = { mat, rings: rings.map(x => x[1]), heat: 0 };
}
function brakeHeat(mesh, sim, dt) {
  const bg = mesh.userData.brakeGlow; if (!bg || !bg.rings.length || !dt) return;
  const u = Math.hypot(sim.vx, sim.vz); bg.heat += dt * ((sim.input.brake || 0) * u * 0.03 - bg.heat * 0.5);
  const a = Math.min(0.9, Math.max(0, (bg.heat - 0.35) * 0.8)); bg.mat.opacity = a; for (const g of bg.rings) g.visible = a > 0.01;
}
window.__brakeGlow = i => { const c = race && (i === undefined ? race.player : race.cars[i]); const bg = c && c.mesh.userData.brakeGlow; return bg ? { rings: bg.rings.length, heat: bg.heat, opacity: bg.mat.opacity } : null; };
function poseCar(mesh, sim, dt = 0) {
  brakeHeat(mesh, sim, dt);
  const tr = sim.track; mesh.position.set(sim.x, sim.y, sim.z);
  const s = sim.s, fy = tr.height(s + 1.4, sim.l), by = tr.height(s - 1.4, sim.l);
  const pitch = -Math.atan2(fy - by, 2.8);
  const roll = Math.abs(sim.l) < tr.W / 2 ? -tr.sample(tr.bank, s) : 0;
  mesh.rotation.set(pitch, Math.PI / 2 - sim.h, roll, 'YXZ');
  const ud = mesh.userData, b = ud.body;
  const tl = THREE.MathUtils.clamp(-sim.latAcc * 0.0045, -0.055, 0.055), tp = THREE.MathUtils.clamp(-sim.longAcc * 0.0035, -0.04, 0.03);
  b.rotation.z += (tl - b.rotation.z) * Math.min(1, dt * 8); b.rotation.x += (tp - b.rotation.x) * Math.min(1, dt * 8);
  for (const w of ud.wheels) { w.spin.rotation.x = sim.wheelSpin; if (w.front) w.pivot.rotation.y = -sim.steer * sim.maxSteer(sim.speed); }
  ud.tailMat.emissiveIntensity = sim.input.brake > 0.1 ? 3.2 : 0.7;
}

// ---------- race ----------
function gridSlot(k) { return { s: track.startS - 6 - k * 9, l: k % 2 ? 3.1 : -3.1 }; }
function clearRace() { if (race) for (const c of race.cars) scene.remove(c.mesh); race = null; }
function startRace() {
  clearRace(); if (menuCar) { scene.remove(menuCar); menuCar = null; } if (stage) stage.visible = false;
  RULES.damage = rules.damage; RULES.wear = rules.wear; document.body.classList.toggle('rules-off', rules.damage === 'off' && rules.wear === 'off');
  clearFx(); const RL = raceLength(); LAPS = RL.laps || 1; const cars = []; const N = 6, playerSlot = 4;
  const aiSpecs = [CARS[2], CARS[4], CARS[1], CARS[3], CARS[0], CARS[2]];
  const skills = [0.965, 0.95, 0.94, 0.925, 0.91];
  let ai = 0; const aiThemes = themeOrder(paintIdx, N - 1);
  for (let k = 0; k < N; k++) {
    const isP = k === playerSlot; const spec = isP ? CARS[carIdx] : aiSpecs[(ai + carIdx + 1) % aiSpecs.length];
    const theme = isP ? paintIdx : aiThemes[ai];
    const g = gridSlot(k); const sim = new CarSim(spec, track, g.s, g.l); sim.laps = RL.time ? 9999 : RL.laps;
    const mesh = makeCarMesh(spec, theme); scene.add(mesh); attachLightGlows(mesh); poseCar(mesh, sim); if (isP) addLiveDash(mesh);
    const c = { sim, mesh, spec, theme, player: isP, name: isP ? 'You' : DRIVERS[ai], ai: null };
    if (!isP) { if (spec !== CARS[carIdx]) sim.equalise(CARS[carIdx], 0.85); c.ai = new AIDriver(sim, skills[ai], ai + 1); ai++; }
    else if (TEST) c.ai = new AIDriver(sim, 0.97, 99);
    cars.push(c);
  }
  race = { rl: RL, timeUp: false, cars, player: cars[playerSlot], t: 0, introT: 0, countT: 0, finishT: 0, acc: 0, order: cars.slice(), resultsShown: false };
  camState.init = false;
  world.setLights(0);
  setState('intro');
  $('intro-title').textContent = TRACKS[trackIdx].name; $('intro-sub').textContent = TRACKS[trackIdx].time + ' · ' + TRACKS[trackIdx].sub;
  $('intro-meta').textContent = `${lengthLabel(RL)} · ${(track.L / 1000).toFixed(2)} km · ${CARS[carIdx].name} from P${playerSlot + 1}`;
  $('h-laps').textContent = LAPS; $('h-lapsw').style.display = RL.time ? 'none' : ''; $('h-tleft').textContent = ''; $('h-of').textContent = '/' + cars.length;
  sound.start();
}
function updateRace(dt) {
  const r = race; const H = 1 / 240;
  if (state === 'intro') { r.introT += dt; if (r.introT > 6.2 || TEST && r.introT > 1.5) beginCountdown(); }
  if (state === 'countdown') {
    const prev = r.countT; r.countT += dt;
    for (let k = 1; k <= 3; k++) if (prev < k - 1 + 0.001 && r.countT >= k - 1) { showCount(String(4 - k)); world.setLights(k === 1 ? 2 : k === 2 ? 4 : 5); sound.beep(520, 0.2); }
    if (r.countT >= 3) { showCount('GO', true); world.setLights(5, 'go'); sound.beep(1040, 0.5, 0.3); for (const c of r.cars) c.sim.locked = false; setState('race'); r.t = 0; }
  }
  const sim = state === 'race' || state === 'finish' || state === 'results';
  // player input
  const pc = r.player;
  if (!pc.ai || !TEST) { if (!pc.sim.finished) Object.assign(pc.sim.input, input.axes); }
  if (state === 'intro' || state === 'countdown') { pc.sim.input.throttle = input.axes.throttle; }
  if (sim) {
    r.acc += dt * SIM; let n = 0;
    while (r.acc >= H && n < 480) {
      for (const c of r.cars) if (c.ai && !c.sim.pit && (!c.player || TEST || c.sim.finished)) c.ai.update(H, r.cars.map(x => x.sim));
      r.cars.forEach((c, k) => { if (c.sim.pit || c.sim.pitReq) c.sim.pitUpdate(H, k % 3); });
      for (const c of r.cars) c.sim.step(H, r.t);
      collide(r.cars.map(c => c.sim));
      r.t += H; r.acc -= H; n++;
      if (pc.sim.finished && !pc.ai) pc.ai = new AIDriver(pc.sim, 0.9, 77);
    }
    if (r.acc > H * 4) r.acc = 0;
  }
  // catch-up: gentle rubber band on power only (+-8%) so packs stay together
  if (sim && state === 'race' && !P.get('nocu')) for (const c of r.cars) if (c !== pc && c.ai) {
    const gap = c.sim.dist - pc.sim.dist, tgt = Math.max(0.92, Math.min(1.08, 1 - gap / 1200));
    c.sim.pwr += (tgt - c.sim.pwr) * Math.min(1, dt * 0.5);
  }
  // timed race: when the clock runs out, every car finishes at the end of the lap it is on
  if (r.rl.time && !r.timeUp && r.t >= r.rl.time && state === 'race') { r.timeUp = true; for (const c of r.cars) if (!c.sim.finished) c.sim.laps = c.sim.lap + 1; showMsg('TIME · LAST LAP', false, 2.5); }
  // AI pit strategy (and the player's car when the AI drives it in test mode)
  if (state === 'race') for (const c of r.cars) { const s = c.sim; if (s.finished || s.pit || s.pitReq || (c.player && !(TEST && pc.ai))) continue;
    const left = r.rl.time ? (r.timeUp ? 1 : Math.ceil((r.rl.time - r.t) / Math.max(30, s.lapTimes.length ? s.lapTimes[s.lapTimes.length - 1] : 75)) + 1) : s.laps - s.lap;
    const rel = track.pitRel(s.s); if (rel < -400 || rel > -150) continue; // decide on the approach to the pit entry
    if (wantsPit(s, left, rules.mand)) s.pitReq = true; }
  effects(r, dt);
  // order
  r.order = r.cars.slice().sort((a, b) => (b.sim.finished - a.sim.finished) || (a.sim.finished ? a.sim.finishTime - b.sim.finishTime : b.sim.dist - a.sim.dist));
  for (const c of r.cars) poseCar(c.mesh, c.sim, dt);
  if (state === 'race' && pc.sim.finished) { setState('finish'); r.finishT = 0; const p = r.order.indexOf(pc) + 1; showMsg(`FINISHED  P${p}`, false, 3); sound.beep(880, 0.4); }
  if (state === 'finish') { r.finishT += dt; if (r.finishT > (TEST ? 1.5 : 3.5)) { setState('results'); } }
  if (state === 'results') renderResults();
  if (pc.sim.hit > 0.5 && !r.lastHit) sound.thump(pc.sim.hit); r.lastHit = pc.sim.hit > 0.5;
  sound.engine(state !== 'results', Math.max(0, pc.sim.fwd), pc.spec.top, pc.sim.input.throttle, pc.sim.slip, pc.sim.rpm, pc.sim.gear, pc.sim.kerb);
  rumble(pc.sim);
}
function beginCountdown() { race.countT = 0; setState('countdown'); camState.init = false; }
let countTimer = 0;
function showCount(t, go) { const el = $('h-count'); el.textContent = t; el.className = 'count pop' + (go ? ' go' : ''); void el.offsetWidth; clearTimeout(countTimer); countTimer = setTimeout(() => el.textContent = '', 900); }
let msgTimer = 0;
function showMsg(t, warn, sec = 2) { const el = $('h-msg'); el.textContent = t; el.className = 'msg' + (warn ? ' warn' : ''); clearTimeout(msgTimer); if (sec) msgTimer = setTimeout(() => el.textContent = '', sec * 1000); }
const fmt = t => { if (!isFinite(t)) return '--:--.---'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(3).padStart(6, '0')}`; };

// ---------- HUD ----------
let mmBase = null, mmXf = null;
function drawMinimapBase() {
  const c = document.createElement('canvas'); c.width = c.height = 220; const g = c.getContext('2d');
  const b = track.bounds, sz = Math.max(b.Mx - b.mx, b.Mz - b.mz), sc = 180 / sz, ox = 110 - (b.mx + b.Mx) / 2 * sc, oz = 110 - (b.mz + b.Mz) / 2 * sc;
  mmXf = (x, z) => [ox + x * sc, oz + z * sc];
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (const [w, col] of [[11, 'rgba(0,0,0,.5)'], [7, '#e8ecf3']]) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); for (let i = 0; i <= track.N; i++) { const [x, y] = mmXf(track.px[i % track.N], track.pz[i % track.N]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  const [sx, sy] = mmXf(track.px[track.startI], track.pz[track.startI]); g.fillStyle = '#f5b94a'; g.fillRect(sx - 4, sy - 4, 8, 8);
  mmBase = c;
}
const mm = $('minimap').getContext('2d');
let hudT = 0, dash = null;
// damage visuals: sparks on impact, a detached bodywork piece on big hits, paint scuffing
const fx = { sparks: [], debris: [] };
function effects(r, dt) {
  if (rules.damage !== 'off') for (const c of r.cars) { const s = c.sim;
    if (s.impT !== c.lastImpT) { c.lastImpT = s.impT; if (s.impT > 0) { spawnSparks(c.mesh.position, s.lastImp); if (s.lastImp > 11 && !c.lostPart) { c.lostPart = true; spawnDebris(c, s.lastImp); } } }
    const d = Math.round(s.damage * 20) / 20; if (d !== c.scuff) { c.scuff = d; scuffPaint(c.mesh, d); } }
  for (let i = fx.sparks.length - 1; i >= 0; i--) { const p = fx.sparks[i]; p.t += dt; const a = p.geometry.attributes.position, v = p.userData.v;
    for (let k = 0; k < v.length / 3; k++) { v[k * 3 + 1] -= 9.8 * dt; a.setXYZ(k, a.getX(k) + v[k * 3] * dt, Math.max(p.userData.y, a.getY(k) + v[k * 3 + 1] * dt), a.getZ(k) + v[k * 3 + 2] * dt); }
    a.needsUpdate = true; p.material.opacity = Math.max(0, 1 - p.t / 0.6); if (p.t > 0.6) { scene.remove(p); p.geometry.dispose(); fx.sparks.splice(i, 1); } }
  for (const d of fx.debris) { if (d.userData.rest) continue; const v = d.userData.v; v.y -= 9.8 * dt; d.position.addScaledVector(v, dt); d.rotation.x += dt * 6; d.rotation.z += dt * 4;
    const gy = d.userData.y; if (d.position.y < gy) { d.position.y = gy; v.y *= -0.3; v.x *= 0.6; v.z *= 0.6; if (Math.abs(v.y) < 0.5) d.userData.rest = true; } }
}
const sparkMat = new THREE.PointsMaterial({ color: 0xffb347, size: 0.18, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
function spawnSparks(pos, imp) { if (fx.sparks.length > 8) return; const n = Math.min(60, Math.round(12 + imp * 3)), g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), v = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { p[k * 3] = pos.x; p[k * 3 + 1] = pos.y + 0.4; p[k * 3 + 2] = pos.z; v[k * 3] = (Math.random() - 0.5) * 9; v[k * 3 + 1] = Math.random() * 5; v[k * 3 + 2] = (Math.random() - 0.5) * 9; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, sparkMat.clone()); m.userData = { v, y: pos.y + 0.05 }; m.t = 0; m.frustumCulled = false; scene.add(m); fx.sparks.push(m); }
function spawnDebris(c, imp) { const d = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.45), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.5, metalness: 0.3 }));
  d.position.copy(c.mesh.position).add(new THREE.Vector3(Math.cos(c.sim.h) * 2.2, 0.35, Math.sin(c.sim.h) * 2.2)); d.castShadow = true;
  d.userData = { v: new THREE.Vector3(c.sim.vx * 0.6 + (Math.random() - 0.5) * 3, 3 + imp * 0.15, c.sim.vz * 0.6 + (Math.random() - 0.5) * 3), y: c.mesh.position.y + 0.03 }; scene.add(d); fx.debris.push(d); }
function scuffPaint(mesh, d) { mesh.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) if (m && /CarPaint/.test(m.name || '')) {
  if (!m.userData.c0) { m.userData.c0 = m.color.clone(); m.userData.r0 = m.roughness; m.userData.cc0 = m.clearcoat ?? 0; }
  m.color.copy(m.userData.c0).lerp(new THREE.Color(0x3a3530), d * 0.45); m.roughness = Math.min(1, m.userData.r0 + d * 0.5); if (m.clearcoat !== undefined) m.clearcoat = m.userData.cc0 * (1 - d * 0.8); } }); }
function clearFx() { for (const a of [fx.sparks, fx.debris]) { for (const o of a) scene.remove(o); a.length = 0; } }
// live cockpit screens: canvas overlay planes on the player's dash displays (gear, speed, rev lights)
function addLiveDash(mesh) {
  if (!dash) dash = makeDash();
  const mat = new THREE.MeshBasicMaterial({ map: dash.tex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  for (const sc of mesh.userData.screens || []) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sc.w * 0.98, sc.h * 0.98), mat); m.rotation.set(...sc.rot);
    const n = new THREE.Vector3(0, 0, 1).applyEuler(m.rotation); m.position.set(...sc.pos).addScaledVector(n, 0.002); m.name = 'liveDash'; mesh.add(m);
  }
}
function updateHUD(dt) {
  const r = race, pc = r.player, s = pc.sim; hudT += dt;
  const kmh = Math.round(Math.max(0, s.fwd) * 3.6);
  { const ty = Math.round((1 - s.wear) * 100), dm = Math.round(s.damage * 100), col = v => v > 70 ? '#3ddc84' : v > 40 ? '#f5b94a' : '#ff5a5a';
    $('h-tyre').style.width = ty + '%'; $('h-tyre').style.background = col(ty); $('h-tyrev').textContent = rules.wear === 'off' ? 'off' : ty + '%';
    $('h-dmg').style.width = dm + '%'; $('h-dmg').style.background = col(100 - dm); $('h-dmgv').textContent = rules.damage === 'off' ? 'off' : dm + '%';
    $('h-pit').textContent = s.pit ? (s.pit.phase === 'stop' ? `PIT STOP ${Math.max(0, s.pit.t).toFixed(1)} s · tyres + repairs` : 'PIT LIMITER 60 km/h') : s.pitReq ? 'PIT REQUESTED · box this lap (P / LB to cancel)' : (rules.mand && !s.stops && state === 'race' ? 'Mandatory stop: press P / LB' : ''); }
  const gearTxt = s.fwd < -0.5 ? 'R' : (s.gear || 1); $('h-spd').textContent = kmh; $('h-gear').textContent = gearTxt;
  if (dash && settings.cam === 'cockpit') dash.draw(gearTxt, kmh, s.rpm);
  $('h-arc').style.strokeDashoffset = 440 - 440 * Math.min(1, Math.max(0, s.fwd) / (s.spec.top * 1.02));
  const pos = r.order.indexOf(pc) + 1; $('h-pos').textContent = pos;
  $('h-lap').textContent = r.rl.time ? Math.max(1, Math.min(s.laps, s.lap + 1)) : Math.min(LAPS, Math.max(1, s.lap + 1));
  if (r.rl.time) { const left = Math.max(0, r.rl.time - r.t); $('h-tleft').textContent = r.timeUp ? 'LAST LAP' : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} left`; }
  const now = state === 'countdown' || state === 'intro' ? 0 : (s.finished ? s.finishTime : r.t);
  $('h-time').textContent = fmt(now);
  if (hudT > 0.2) {
    hudT = 0;
    const best = s.lapTimes.length ? Math.min(...s.lapTimes) : 0;
    $('h-laplist').innerHTML = s.lapTimes.map((t, i) => `<div class="${t === best ? 'best' : ''}">L${i + 1}  ${fmt(t)}</div>`).join('') + (!s.finished && state === 'race' ? `<div>L${s.lap + 1}  ${fmt(r.t - s.lapStart)}</div>` : '');
    $('h-board').innerHTML = r.order.map((c, i) => `<div class="${c.player ? 'me' : ''}"><span><i class="dot" style="background:${LIVERIES[c.theme].base}"></i>${i + 1}. ${c.name}</span><span>${c.sim.finished ? 'FIN' : (i ? '+' + Math.max(0, (r.order[0].sim.dist - c.sim.dist) / Math.max(20, c.sim.speed || 30)).toFixed(1) : 'L' + Math.min(LAPS, c.sim.lap + 1))}</span></div>`).join('');
    if (state === 'race') {
      if (s.wrong > 1) showMsg('WRONG WAY', true, 0.6);
      else if (s.stuck > 2) showMsg('Stuck? Press R / Back (Select) to reset', true, 0.6);
    }
  }
  mm.clearRect(0, 0, 220, 220); if (mmBase) mm.drawImage(mmBase, 0, 0);
  for (const c of r.cars) { const [x, y] = mmXf(c.sim.x, c.sim.z); mm.beginPath(); mm.arc(x, y, c.player ? 7 : 5, 0, 7); mm.fillStyle = c.player ? '#f5b94a' : '#ff4d4d'; mm.fill(); mm.lineWidth = 2; mm.strokeStyle = '#000'; mm.stroke(); }
  const sp = Math.max(0, s.fwd);
  $('speedfx').style.opacity = Math.max(0, Math.min(0.55, (sp - 38) / 60)).toFixed(3);
  $('vignette').style.opacity = (0.45 + Math.min(0.4, sp / 160)).toFixed(3);
}
function renderResults() {
  const r = race;
  $('r-track').textContent = TRACKS[trackIdx].name + ' · ' + (r.rl.time ? `${lengthLabel(r.rl)} · ${r.player.sim.lapTimes.length} lap${r.player.sim.lapTimes.length === 1 ? '' : 's'}` : lengthLabel(r.rl));
  if (rules.mand && !r.penApplied && r.cars.every(c => c.sim.finished)) { r.penApplied = true; for (const c of r.cars) if (!c.sim.stops) { c.sim.finishTime += 30; c.pen = true; } r.order.sort((a, b) => a.sim.finishTime - b.sim.finishTime); }
  const leader = r.order[0];
  const p = r.order.indexOf(r.player) + 1; $('r-title').textContent = p === 1 ? 'Victory!' : `You finished P${p}`;
  const rows = r.order.map((c, i) => {
    const s = c.sim, best = s.lapTimes.length ? Math.min(...s.lapTimes) : Infinity;
    const time = s.finished ? (i === 0 ? fmt(s.finishTime) : '+' + (s.finishTime - leader.sim.finishTime).toFixed(3)) : `Racing… lap ${r.rl.time ? s.lap + 1 : Math.min(LAPS, s.lap + 1)}`;
    return `<tr class="${c.player ? 'me' : ''}"><td>${i + 1}</td><td><i class="dot" style="background:${LIVERIES[c.theme].base};box-shadow:0 0 0 2px ${LIVERIES[c.theme].accent}"></i>${c.name}</td><td>${c.spec.name}</td><td>${time}${c.pen ? ' <small>(+30 s, no stop)</small>' : ''}${s.stops ? ` <small>· ${s.stops} stop${s.stops > 1 ? 's' : ''}</small>` : ''}</td><td>${fmt(best)}</td></tr>`;
  }).join('');
  const body = $('r-body'); if (body.dataset.html !== rows) { body.innerHTML = rows; body.dataset.html = rows; }
}

// ---------- camera ----------
const camState = { init: false, yaw: 0, pos: new THREE.Vector3(), fov: 60, h: 2.2, shake: 0, head: new THREE.Vector3() };
const CAMS = ['chase', 'close', 'cockpit', 'bumper'], CAM_NAMES = { chase: 'Chase', close: 'Close chase', cockpit: 'Cockpit', bumper: 'Bumper' };
const DEFAULT_EYE = { hyper: new THREE.Vector3(0, 0.88, 0.25), vireo: new THREE.Vector3(-0.33, 1.02, -0.05), kestrel: new THREE.Vector3(-0.3, 0.92, 0.1), mako: new THREE.Vector3(-0.34, 1.12, -0.1), atlas: new THREE.Vector3(-0.34, 1.02, -0.15) };
function setCockpitHidden(mesh, hide) {
  if (!mesh || mesh.userData._ckHidden === hide) return; mesh.userData._ckHidden = hide;
  const list = mesh.userData.cockpitHide || mesh.userData.hideInCockpit || [];
  for (const o of list) if (o) o.visible = !hide;
  if (mesh.userData.interior) mesh.userData.interior.visible = true;
}
let rumbleT = 0;
function rumble(sim) {
  if (!sim.kerb && sim.hit < 0.3) return; const now = performance.now(); if (now - rumbleT < 90) return; rumbleT = now;
  for (const p of (navigator.getGamepads ? navigator.getGamepads() : [])) {
    const va = p && p.vibrationActuator; if (!va || !va.playEffect) continue;
    try { va.playEffect('dual-rumble', { duration: 80, weakMagnitude: sim.kerb ? Math.min(0.6, sim.speed / 60) : 0, strongMagnitude: Math.min(1, sim.hit) }); } catch {}
  }
}
const tmpV = new THREE.Vector3(), tmpL = new THREE.Vector3();
function chaseCam(dt, sim, snap) {
  const vel = Math.atan2(sim.vz, sim.vx), sp = sim.speed;
  const dirYaw = sp > 4 && sim.fwd > 0 ? sim.h + Math.atan2(Math.sin(vel - sim.h), Math.cos(vel - sim.h)) * 0.35 : sim.h;
  if (!camState.init || snap) { camState.yaw = dirYaw; camState.init = true; camState.fov = 60; }
  const dy = Math.atan2(Math.sin(dirYaw - camState.yaw), Math.cos(dirYaw - camState.yaw));
  camState.yaw += dy * Math.min(1, dt * 5.5);
  const mesh = race && race.player.mesh;
  setCockpitHidden(mesh, settings.cam === 'cockpit');
  camera.near = settings.cam === 'cockpit' ? 0.05 : 0.3;
  if (settings.cam === 'cockpit' && mesh) {
    // in-car view: eye from the car model (Forma's cockpitEye) with head sway from g-forces
    const eye = mesh.userData.cockpitEye || DEFAULT_EYE[sim.spec.id] || new THREE.Vector3(-0.33, 1.0, 0.0);
    camState.head.x += (THREE.MathUtils.clamp(sim.latAcc * 0.0045, -0.06, 0.06) - camState.head.x) * Math.min(1, dt * 6);
    camState.head.z += (THREE.MathUtils.clamp(-sim.longAcc * 0.003, -0.05, 0.05) - camState.head.z) * Math.min(1, dt * 6);
    camState.head.y = sim.kerb ? (Math.random() - 0.5) * 0.008 : 0;
    tmpV.set(eye.x + camState.head.x, eye.y + camState.head.y, eye.z + 0.16 + camState.head.z); mesh.localToWorld(tmpV); // slightly up/forward: less headliner, more road
    const lookYaw = sim.steer * 0.1 + sim.r * 0.06;
    const lk = mesh.userData.cockpitLook, ld = lk ? Math.max(4, lk.z - eye.z) : 20, ly = (lk ? lk.y : eye.y - 0.9) - 0.75;
    tmpL.set((lk ? lk.x : eye.x) - Math.sin(lookYaw) * ld, ly, eye.z + Math.cos(lookYaw) * ld); mesh.localToWorld(tmpL);
    camera.position.copy(tmpV); camera.up.set(0, 1, 0).applyQuaternion(mesh.quaternion); camera.lookAt(tmpL);
  } else if (settings.cam === 'bumper') {
    const c = Math.cos(sim.h), s = Math.sin(sim.h);
    camera.position.set(sim.x + c * 0.2, sim.y + 1.18, sim.z + s * 0.2);
    tmpL.set(sim.x + c * 30, sim.y + 0.9, sim.z + s * 30); camera.up.set(0, 1, 0); camera.lookAt(tmpL);
    camera.rotateZ(-sim.r * 0.02);
  } else {
    const close = settings.cam === 'close';
    const dist = (close ? 4.6 : 6.4) + Math.min(close ? 0.8 : 1.6, sp * 0.02), hgt = (close ? 1.55 : 2.15) + Math.min(0.5, sp * 0.006);
    const c = Math.cos(camState.yaw), s = Math.sin(camState.yaw);
    tmpV.set(sim.x - c * dist, sim.y + hgt, sim.z - s * dist);
    // keep the camera inside the walls and above the ground
    const loc = track.locate(tmpV.x, tmpV.z, sim.ti); const lim = track.wallL - 0.6;
    if (Math.abs(loc.l) > lim) { const hh = track.hd[loc.i]; const k = Math.sign(loc.l) * (Math.abs(loc.l) - lim); tmpV.x -= -Math.sin(hh) * k; tmpV.z -= Math.cos(hh) * k; }
    const gy = track.height(loc.s, Math.max(-lim, Math.min(lim, loc.l))) + 1.0; if (tmpV.y < gy) tmpV.y = gy;
    camera.position.copy(tmpV);
    if (camState.shake > 0) { camera.position.x += (Math.random() - 0.5) * camState.shake * 0.25; camera.position.y += (Math.random() - 0.5) * camState.shake * 0.2; camState.shake = Math.max(0, camState.shake - dt * 3); }
    tmpL.set(sim.x + Math.cos(sim.h) * 3.5, sim.y + 1.0, sim.z + Math.sin(sim.h) * 3.5);
    camera.up.set(0, 1, 0); camera.lookAt(tmpL); camera.rotateZ(THREE.MathUtils.clamp(-sim.r * 0.05, -0.06, 0.06));
  }
  const fovT = (settings.cam === 'cockpit' ? 58 : 60) + Math.min(settings.cam === 'cockpit' ? 8 : 16, Math.max(0, sim.fwd) * (settings.cam === 'cockpit' ? 0.1 : 0.2));
  camState.fov += (fovT - camState.fov) * Math.min(1, dt * 3); camera.fov = camState.fov; camera.updateProjectionMatrix();
  if (sim.hit > 0.4) camState.shake = Math.min(1, sim.hit);
}
function introCam(t, sim) {
  // shot 1: low tracking shot down the grid; shot 2: orbit the player's car; then hand over to the chase cam
  const st = track.startS;
  if (t < 2.6) {
    const u = t / 2.6, e = u * u * (3 - 2 * u);
    const s = st + 12 - e * 45; const p = track.point(s, 8.5 - e * 2); camera.position.set(p.x, p.y + 1.0 + e * 1.5, p.z);
    const q = track.point(s - 12, 0); camera.lookAt(q.x, q.y + 0.6, q.z);
  } else if (t < 5.2) {
    const u = (t - 2.6) / 2.6, a = sim.h + Math.PI * 0.35 + u * Math.PI * 0.75, R = 7 - u * 1.5;
    camera.position.set(sim.x + Math.cos(a) * R, sim.y + 1.4 + u * 0.8, sim.z + Math.sin(a) * R); camera.lookAt(sim.x, sim.y + 0.7, sim.z);
  } else { const from = camera.position.clone(); chaseCam(0.016, sim, true); camera.position.lerp(from, Math.max(0, 1 - (t - 5.2) / 0.9)); camera.lookAt(sim.x + Math.cos(sim.h) * 3.5, sim.y + 1, sim.z + Math.sin(sim.h) * 3.5); }
  camera.fov = 52; camera.updateProjectionMatrix();
}
function menuCam(dt) {
  // showroom orbit around the hero car on the grid
  menuT += dt; if (!menuCar) return;
  const p = menuCar.position, a = menuT * 0.18 + 0.6, R = state === 'cars' ? 7.2 : 9.5;
  const off = state === 'cars' ? 0.6 : 0; // push the car right of the UI column
  const h = track.heading(track.startS), rx = -Math.sin(h), rz = Math.cos(h);
  camera.position.set(p.x + Math.cos(a) * R, p.y + (state === 'cars' ? 1.6 : 2.4), p.z + Math.sin(a) * R);
  const look = new THREE.Vector3(p.x, p.y + 0.6, p.z);
  const right = new THREE.Vector3().subVectors(look, camera.position).cross(new THREE.Vector3(0, 1, 0)).normalize();
  look.addScaledVector(right, -off - 0.6);
  camera.near = 0.3; camera.up.set(0, 1, 0); camera.lookAt(look); camera.fov = 45; camera.updateProjectionMatrix();
  world.sun.position.copy(p).addScaledVector(world.sunDir, 150); world.sun.target.position.copy(p);
}
let stage = null;
function makeStage() {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 4.0, 0.1, 64), new THREE.MeshStandardMaterial({ color: 0x030405, roughness: 0.22, metalness: 0.0, envMapIntensity: 0.35 }));
  disc.position.y = 0.05; disc.receiveShadow = true; g.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.95, 0.035, 8, 96), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xf5b94a, emissiveIntensity: 2 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; g.add(ring);
  return g;
}
function showMenuCar() {
  if (menuCar) scene.remove(menuCar);
  if (!stage || stage.parent !== scene) { stage = makeStage(); scene.add(stage); }
  const spec = CARS[carIdx]; menuCar = makeCarMesh(spec, paintIdx);
  const p = track.point(track.startS - 30, 0); stage.position.copy(p); stage.visible = true; p.y += 0.1; menuCar.position.copy(p); menuCar.rotation.y = Math.PI / 2 - track.heading(track.startS - 30); scene.add(menuCar); attachLightGlows(menuCar); menuCar.userData.spinBase = menuCar.rotation.y;
}

// ---------- menus / focus ----------
let focusIdx = 0;
function navItems() { const sc = document.querySelector(`.screen#s-${screenId()}`); return sc ? [...sc.querySelectorAll('[data-nav]')] : []; }
function screenId() { return { race: 'hud', countdown: 'hud', finish: 'hud', paused: 'pause' }[state] || state; }
function focusFirst() { focusIdx = 0; paintFocus(); }
function paintFocus() { document.querySelectorAll('.focus').forEach(e => e.classList.remove('focus')); const it = navItems(); if (it.length) { focusIdx = (focusIdx + it.length) % it.length; it[focusIdx].classList.add('focus'); } }
function activate(el) { sound.start(); sound.click(); if (el.dataset.opt) return cycleOpt(el.dataset.opt, 1); doAct(el.dataset.act, el); }
function doAct(a, el) {
  switch (a) {
    case 'race': fade(() => { setState('cars'); refreshCar(); }); break;
    case 'phone': setState('phone'); import('./phone-link.js').then(m => m.openPhoneLink(input, $('qr'), $('phone-status'))).catch(e => { $('phone-status').textContent = 'Phone link unavailable: ' + e.message; }); break;
    case 'settings': settingsReturn = state; setState('settings'); refreshSettings(); break;
    case 'zavbox': location.href = ZAVBOX_URL; break;
    case 'toTracks': refreshLength(); setState('tracks'); buildTrackCards(); focusIdx = trackIdx; paintFocus(); break;
    case 'track': { const i = +el.dataset.i; fade(async () => { await loadTrack(i); startRace(); }); break; }
    case 'resume': setState(pausedFrom || 'race'); break;
    case 'restart': fade(() => startRace()); break;
    case 'camera': setCam(CAMS[(CAMS.indexOf(settings.cam) + 1) % CAMS.length]); break;
    case 'view': setCam(settings.cam === 'cockpit' ? 'chase' : 'cockpit'); break;
    case 'menu': fade(() => { clearRace(); setState('menu'); showMenuCar(); }); break;
    case 'draw': openDraw(); break;
    case 'drawPieces': drawUI && drawUI.pieces(); break; case 'drawRandom': drawUI && drawUI.random(); break; case 'drawClear': drawUI && drawUI.clear(); break; case 'drawBuild': drawUI && drawUI.build(); break;
    case 'back': if (state === 'draw') { drawUI && drawUI.close(); setState('tracks'); buildTrackCards(); focusIdx = trackIdx; paintFocus(); break; }
      setState(settingsReturn && state === 'settings' ? settingsReturn : 'menu'); settingsReturn = null; break;
    case 'prevCar': changeCar(-1); break; case 'nextCar': changeCar(1); break;
  }
}
let settingsReturn = null, pausedFrom = null;
function setCam(c) {
  settings.cam = CAMS.includes(c) ? c : 'chase'; localStorage.setItem('zbr.cam', settings.cam);
  document.querySelectorAll('.cam-label').forEach(e => e.textContent = CAM_NAMES[settings.cam]);
  document.querySelectorAll('.view-label').forEach(e => e.textContent = settings.cam === 'cockpit' ? 'In car' : 'Outside');
  if (state === 'settings') refreshSettings(); camState.init = false;
}
function cycleOpt(o, d) {
  if (o === 'quality') { const opts = ['auto', 'low', 'medium', 'high']; settings.quality = opts[(opts.indexOf(settings.quality) + d + 4) % 4]; localStorage.setItem('zbr.quality', settings.quality); level = settings.quality === 'auto' ? (softwareGPU ? 'low' : 'high') : settings.quality; applyQuality(); }
  if (o === 'sound') sound.setMuted(!sound.muted);
  if (o === 'cam') { const i = CAMS.indexOf(settings.cam); setCam(CAMS[(i + d + CAMS.length) % CAMS.length]); }
  if (o === 'view') doAct('view');
  if (o === 'length') { const i = LENGTHS.indexOf(lenSet.length); lenSet.length = LENGTHS[((i < 0 ? 1 : i) + d + LENGTHS.length) % LENGTHS.length]; localStorage.setItem('zbr.length', lenSet.length); refreshLength(); }
  if (o === 'custom') { lenSet.custom = Math.max(2, Math.min(50, lenSet.custom + d)); localStorage.setItem('zbr.custom', lenSet.custom); if (lenSet.length !== 'custom') { lenSet.length = 'custom'; localStorage.setItem('zbr.length', 'custom'); } refreshLength(); }
  if (o === 'damage') { rules.damage = DMG_OPTS[(DMG_OPTS.indexOf(rules.damage) + d + 3) % 3]; localStorage.setItem('zbr.damage', rules.damage); }
  if (o === 'wear') { rules.wear = WEAR_OPTS[(WEAR_OPTS.indexOf(rules.wear) + d + 3) % 3]; localStorage.setItem('zbr.wear', rules.wear); }
  if (o === 'mand') { rules.mand = !rules.mand; localStorage.setItem('zbr.mand', rules.mand ? 'on' : 'off'); }
  if (o === 'fps') { settings.fps = !settings.fps; localStorage.setItem('zbr.fps', settings.fps ? 'on' : 'off'); document.body.classList.toggle('show-fps', settings.fps); }
  refreshSettings();
}
function refreshLength() { const e = $('len-v'); if (e) e.textContent = lengthLabel() + (lenSet.length === 'custom' ? ' (custom)' : ''); window.__racer && (window.__racer.length = { ...raceLength(), key: lenSet.length }); }
function refreshSettings() { refreshLength();
  const v = { quality: settings.quality === 'auto' ? `Auto (${level})` : settings.quality[0].toUpperCase() + settings.quality.slice(1), sound: sound.muted ? 'Off' : 'On', cam: CAM_NAMES[settings.cam] || 'Chase', view: settings.cam === 'cockpit' ? 'In car' : 'Outside', length: lengthLabel(), custom: lenSet.custom + ' laps', damage: cap(rules.damage), wear: cap(rules.wear), mand: rules.mand ? 'On' : 'Off', fps: settings.fps ? 'On' : 'Off' };
  document.querySelectorAll('#s-settings [data-opt]').forEach(b => b.querySelector('.v').textContent = v[b.dataset.opt]);
  $('set-gpu').textContent = 'Graphics chip: ' + (gpu || 'unknown') + (softwareGPU ? ' (software, Auto uses Low)' : '');
}
function changeCar(d) { carIdx = (carIdx + d + CARS.length) % CARS.length; paintIdx = themeDefault(carIdx); refreshCar(); sound.click(); }
function changePaint(d) { paintIdx = (paintIdx + d + LIVERIES.length) % LIVERIES.length; refreshCar(); sound.click(); }
function refreshCar() {
  const c = CARS[carIdx]; $('car-count').textContent = `${carIdx + 1} of ${CARS.length}`; $('car-name').textContent = c.name; $('car-cls').textContent = c.cls; $('car-blurb').textContent = c.blurb;
  const stat = (n, v) => `<div class="stat"><span>${n}</span><div class="bar"><i style="width:${Math.round(Math.max(0.05, Math.min(1, v)) * 100)}%"></i></div></div>`;
  $('car-stats').innerHTML = stat(`Top speed · ${Math.round(c.top * 3.6)} km/h`, (c.top - 55) / 40) + stat('Acceleration', (c.accel - 7) / 3.6) + stat('Braking', (c.brake - 10) / 10) + stat('Grip', (c.grip - 1.15) / 0.7) + stat('Drift', (c.slide - 0.5) / 1.0);
  $('car-paints').innerHTML = LIVERIES.map((t, i) => `<i data-theme="${i}" title="${t.name}" style="background:linear-gradient(135deg,${t.base} 58%,${t.accent} 58%)" class="${i === paintIdx ? 'on' : ''}"></i>`).join('') + `<b id="theme-name">${LIVERIES[paintIdx].name}</b>`;
  document.querySelectorAll('#car-paints i').forEach(e => e.addEventListener('click', () => { paintIdx = +e.dataset.theme; refreshCar(); sound.click(); }));
  if (scene) showMenuCar();
  window.__racer.car = c.id; window.__racer.paint = paintIdx; window.__racer.theme = LIVERIES[paintIdx].id;
}
function buildTrackCards() {
  const row = $('track-row'); row.innerHTML = '';
  TRACKS.forEach((t, i) => {
    const tr = i === trackIdx && track ? track : new Track(t);
    const b = document.createElement('button'); b.className = 'tcard'; b.dataset.nav = ''; b.dataset.act = 'track'; b.dataset.i = i;
    b.innerHTML = `<canvas width="320" height="200"></canvas><div class="cls">${t.time}</div><h3>${t.name}</h3><p>${t.sub} · ${(tr.L / 1000).toFixed(2)} km · 6 cars</p>`;
    const g = b.querySelector('canvas').getContext('2d'); const bb = tr.bounds, sc = Math.min(280 / (bb.Mx - bb.mx), 160 / (bb.Mz - bb.mz));
    const X = x => 160 + (x - (bb.mx + bb.Mx) / 2) * sc, Z = z => 100 + (z - (bb.mz + bb.Mz) / 2) * sc;
    g.lineJoin = 'round'; for (const [w, c] of [[10, 'rgba(0,0,0,.6)'], [5, i ? '#ffb27a' : '#9fd3ff']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); for (let k = 0; k <= tr.N; k += 2) { const j = k % tr.N; k ? g.lineTo(X(tr.px[j]), Z(tr.pz[j])) : g.moveTo(X(tr.px[j]), Z(tr.pz[j])); } g.closePath(); g.stroke(); }
    g.fillStyle = '#f5b94a'; g.fillRect(X(tr.px[tr.startI]) - 4, Z(tr.pz[tr.startI]) - 4, 8, 8);
    b.addEventListener('click', () => { focusIdx = i; paintFocus(); activate(b); });
    row.appendChild(b);
  });
  const d = document.createElement('button'); d.className = 'tcard draw'; d.dataset.nav = ''; d.dataset.act = 'draw';
  d.innerHTML = `<canvas width="320" height="200"></canvas><div class="cls">Create</div><h3>Draw your own</h3><p>1–3 phones draw a piece each, or use the mouse · then race it</p>`;
  { const g = d.querySelector('canvas').getContext('2d'); g.setLineDash([5, 8]); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(160, 100, 120, 70, 0, 0, 7); g.stroke(); g.setLineDash([]);
    g.lineWidth = 6; g.lineCap = 'round'; ['#f5b94a', '#5fd0ff', '#ff7ab8'].forEach((c, k) => { g.strokeStyle = c; g.beginPath(); for (let i = 0; i <= 30; i++) { const a = (k + i / 30) * Math.PI * 2 / 3, r = 1 + 0.12 * Math.sin(a * 4 + k); const x = 160 + 120 * r * Math.cos(a), y = 100 + 70 * r * Math.sin(a); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }); }
  d.addEventListener('click', () => { focusIdx = TRACKS.length; paintFocus(); activate(d); });
  row.appendChild(d);
}
let drawUI = null;
async function openDraw() {
  if (!drawUI) { const m = await import('./draw.js'); drawUI = m.createDraw({ input, $, onBuild: raceDrawn }); window.__racer.draw = drawUI; }
  setState('draw'); await drawUI.open();
}
function raceDrawn(gen) {
  const def = customDef(gen, TRACKS[0]); let i = TRACKS.findIndex(t => t.id === 'custom');
  if (i < 0) { TRACKS.push(def); i = TRACKS.length - 1; } else TRACKS[i] = def;
  drawUI.close(); window.__racer.drawn = { length: gen.length, minR: gen.minR, minClear: gen.minClear, fix: gen.fix, ok: gen.ok };
  import('./phone-link.js').then(m => m.sendPhone(null, { t: 'drive' })).catch(() => {});
  fade(async () => { if (trackIdx === i) track = null; await loadTrack(i); startRace(); });
}
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.classList.contains('tcard')) return; const it = navItems(); const i = it.indexOf(b); if (i >= 0) { focusIdx = i; paintFocus(); } activate(b); });

function handleEvents(evs) {
  for (const e of evs) {
    if (e === 'mute') { sound.setMuted(!sound.muted); continue; }
    if (e === 'fps') { cycleOpt('fps', 1); continue; }
    if (['race', 'countdown', 'finish'].includes(state)) {
      if (e === 'pause' && state !== 'finish') { pausedFrom = state; setState('paused'); }
      if (e === 'camera') doAct('camera');
      if (e === 'pit' && race && state === 'race' && !race.player.sim.pit) race.player.sim.pitReq = !race.player.sim.pitReq;
      if (e === 'reset' && race && state === 'race') race.player.sim.resetToTrack();
      continue;
    }
    if (state === 'intro') { if (e === 'ok' || e === 'pause') beginCountdown(); continue; }
    const it = navItems(); const horiz = state === 'tracks' || state === 'results';
    if (state === 'cars') {
      if (e === 'left') changeCar(-1); else if (e === 'right') changeCar(1);
      else if (e === 'up') changePaint(-1); else if (e === 'down') changePaint(1);
      else if (e === 'ok') activate(it[0]); else if (e === 'back' || e === 'pause') fade(() => { setState('menu'); });
      continue;
    }
    if (state === 'tracks' && (e === 'up' || e === 'down')) { cycleOpt('length', e === 'up' ? -1 : 1); sound.click(); continue; }
    if (e === (horiz ? 'left' : 'up')) { focusIdx--; paintFocus(); sound.click(); }
    else if (e === (horiz ? 'right' : 'down')) { focusIdx++; paintFocus(); sound.click(); }
    else if ((e === 'left' || e === 'right') && it[focusIdx] && it[focusIdx].dataset.opt) cycleOpt(it[focusIdx].dataset.opt, e === 'left' ? -1 : 1);
    else if (e === 'ok' && it[focusIdx]) activate(it[focusIdx]);
    else if (e === 'back' || e === 'pause') {
      if (state === 'paused') doAct('resume'); else if (state === 'tracks') { setState('cars'); refreshCar(); }
      else if (state === 'settings' || state === 'phone' || state === 'draw') doAct('back');
    }
  }
}

// ---------- loop ----------
const clock = new THREE.Clock(); let fpsAcc = 0, fpsN = 0, fpsVal = 0, fpsLog = [];
const PROF = window.__prof = { race: 0, render: 0, frames: 0 };
function frame() {
  requestAnimationFrame(frame);
  const rawDt = clock.getDelta(), dt = Math.min(0.1, rawDt);
  handleEvents(input.poll(dt));
  if (!world) return;
  if (race && ['intro', 'countdown', 'race', 'finish', 'results'].includes(state)) {
    const _p0 = performance.now(); updateRace(dt); PROF.race += performance.now() - _p0;
    const ps = race.player.sim;
    if (state === 'intro') introCam(race.introT, ps); else chaseCam(dt, ps);
    world.sun.position.set(ps.x, ps.y, ps.z).addScaledVector(world.sunDir, 150);
    world.sun.target.position.set(ps.x, ps.y, ps.z);
    updateLook(world.scene, camera, race.player.mesh.position, dt);
    updateHUD(dt);
  } else if (state === 'paused' && race) { sound.engine(false, 0, 1, 0, 0); }
  else { menuCam(dt); updateLook(world.scene, camera, world.sun.target.position, dt); }
  const _p1 = performance.now(); renderer.render(scene, camera); PROF.render += performance.now() - _p1; PROF.frames++;
  // fps + auto quality
  fpsAcc += rawDt; fpsN++;
  if (fpsAcc >= 1) {
    fpsVal = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; $('fps').textContent = `${fpsVal.toFixed(0)} fps · ${level}`;
    window.__racer.fps = fpsVal; fpsLog.push(fpsVal); if (fpsLog.length > 4) fpsLog.shift();
    const avg = fpsLog.reduce((a, b) => a + b, 0) / fpsLog.length;
    if (settings.quality === 'auto' && state === 'race' && fpsLog.length >= 3 && performance.now() - lastQChange > 5000) {
      const li = LEVELS.indexOf(level);
      if (avg < 42 && li > 0) { level = LEVELS[li - 1]; applyQuality(); lastQChange = performance.now(); fpsLog = []; }
    }
  }
}

window.__racer = {
  state, level, gpu, softwareGPU,
  dash() { return dash ? { key: dash.key(), screens: (race?.player.mesh.children || []).filter(c => c.name === 'liveDash').length } : null },
  info() { if (!race) return null; return { t: race.t, player: race.order.indexOf(race.player) + 1, cars: race.cars.map(c => ({ name: c.name, id: c.spec.id, hit: +c.sim.hit.toFixed(2), lap: c.sim.lap, dist: +c.sim.dist.toFixed(1), speed: +c.sim.speed.toFixed(1), finished: c.sim.finished, finishTime: c.sim.finishTime, offroad: c.sim.offroad, l: +c.sim.l.toFixed(2), laps: c.sim.lapTimes })), order: race.order.map(c => c.name) }; },
  rules() { return { ...rules }; },
  themes() { return race ? race.cars.map(c => LIVERIES[c.theme].id) : []; },
  carState(i) { const c = race && (i === undefined ? race.player : race.cars[i]); if (!c) return null; const s = c.sim; return { name: c.name, s: s.s, l: s.l, u: s.u, wear: s.wear, damage: s.damage, dmgAero: s.dmgAero, pull: s.pull, gripF: s.gripF, pit: s.pit && { ...s.pit }, pitReq: s.pitReq, stops: s.stops, impacts: s.impacts, wallHits: s.wallHits, lap: s.lap, finished: s.finished, finishTime: s.finishTime, pen: !!c.pen, lostPart: !!c.lostPart, pitRel: track.pitRel(s.s) }; },
  pit(i) { const c = race && (i === undefined ? race.player : race.cars[i]); if (c) c.sim.pitReq = true; },
  hit(imp, i) { const c = race && (i === undefined ? race.player : race.cars[i]); if (c) c.sim.impact(imp, 1, race.t); },
  fx() { return { sparks: fx.sparks.length, debris: fx.debris.length }; },
  axes() { return { ...input.axes, device: input.device }; },
  setQuality(q) { settings.quality = q; level = q === 'auto' ? (softwareGPU ? 'low' : 'high') : q; applyQuality(); },
  trackInfo() { return track && { name: track.def.name, L: track.L, N: track.N }; },
  player() { return race && { x: race.player.sim.x, y: race.player.sim.y, z: race.player.sim.z, h: race.player.sim.h, fwd: race.player.sim.fwd, s: race.player.sim.s, l: race.player.sim.l, steer: race.player.sim.steer }; },
  cam() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z, fov: camera.fov, mode: settings.cam, near: camera.near }; },
  setCam(c) { setCam(c); },
  heavy() { const out = []; scene.traverse(o => { if (o.isMesh && o.geometry) { const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3; out.push([o.name || o.geometry.type || '?', Math.round(t), o.isInstancedMesh ? o.count : 1, o.parent && o.parent.name]); } }); return out.sort((a, b) => b[1] * b[2] - a[1] * a[2]).slice(0, 12); },
  ablate(w) { const trees = new Set(world.trees); let n = 0; scene.traverse(o => { if (!o.isMesh && !o.isSprite) return;
    const hit = w === 'trees' ? trees.has(o) : w === 'inst' ? (o.isInstancedMesh && !trees.has(o)) : w === 'terrain' ? (o.geometry && o.geometry.type === 'PlaneGeometry' && o.geometry.attributes.position.count > 20000)
      : w === 'sprites' ? o.isSprite : w === 'transparent' ? (o.material && o.material.transparent) : w === 'cars' ? (race && race.cars.some(c => { let p = o; while (p) { if (p === c.mesh) return true; p = p.parent; } return false; })) : w === 'all' ? true : false;
    if (hit) { o.visible = false; n++; } }); if (w === 'env') { scene.environment = null; n = 1; } if (w === 'fog') { scene.fog = null; n = 1; } return n; },
  stats() { const i = renderer.info; return { calls: i.render.calls, tris: i.render.triangles, programs: (i.programs || []).length, geoms: i.memory.geometries, tex: i.memory.textures, children: scene ? scene.children.length : 0 }; },
  cockpitHidden() { const m = race && race.player.mesh; if (!m) return false; const l = m.userData.cockpitHide || m.userData.hideInCockpit || []; return l.every(o => !o || o.visible === (settings.cam !== 'cockpit')); }
};
document.body.classList.toggle('show-fps', settings.fps);
if (P.get('cam')) settings.cam = P.get('cam');
setCam(settings.cam);

(async () => {
  await loadTrack(+(P.get('track') || 0) % TRACKS.length);
  setState('menu'); showMenuCar(); refreshCar();
  window.__racer.ready = true;
})();
requestAnimationFrame(frame);
