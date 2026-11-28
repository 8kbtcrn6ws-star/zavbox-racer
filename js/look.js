// Rendering look for Zavbox Racer. Integrator hooks: see /LOOK-HOOKS.md.
// Owns tone mapping, per-track sun/sky/env/fog, shadow framing, contact shadows, and High-only extras.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const TRACK_IDS = { solent: 'solent', ember: 'ember', riviera: 'riviera', forest: 'forest', city: 'city', hautvale: 'hautvale', oldtown: 'oldtown' };

// High tone: 'agx' or 'aces'. Temporary ?tone=aces|agx overrides for A/B shots.
export let HIGH_TONE = 'aces'; // compared AgX vs ACES on Solent and Ember High; kept ACES (AgX washed paint and flattened sunset contrast)

const LOOK = {
  solent: {
    elev: 46, az: 200, turb: 2.0, ray: 2.8, mie: 0.004, mieG: 0.78,
    fog: 0x9eb6cb, fogD: 0.00042,
    hemiSky: 0xd6e6ff, hemiGnd: 0x5e6e3c, hemiI: 1.0,
    sunCol: 0xfff3e4, sunI: 3.15,
    exposure: 1.0, exposureAgx: 1.12, envI: 0.72, envIHigh: 1.05, glare: 0.42,
    fillCol: 0xc5d8f2, fillI: 0.32
  },
  ember: {
    elev: 5.5, az: 250, turb: 7.6, ray: 2.35, mie: 0.0075, mieG: 0.86,
    fog: 0xd09464, fogD: 0.00068,
    fogHigh: 0xe39a62, fogDHigh: 0.00092,
    hemiSky: 0xffc29a, hemiGnd: 0x3a282e, hemiI: 0.68,
    sunCol: 0xff9a56, sunI: 2.55,
    exposure: 0.86, exposureAgx: 0.98, envI: 0.85, envIHigh: 1.15, glare: 1.05,
    fillCol: 0xffc8a8, fillI: 0.34
  },
  // v5 presets: one per circuit
  riviera: { // warm Mediterranean late afternoon
    elev: 26, az: 235, turb: 3.2, ray: 2.1, mie: 0.005, mieG: 0.8,
    fog: 0xd8c8b0, fogD: 0.00045,
    hemiSky: 0xffe6c8, hemiGnd: 0x7a6a50, hemiI: 1.0,
    sunCol: 0xffe0b8, sunI: 3.0,
    exposure: 0.95, exposureAgx: 1.08, envI: 0.8, envIHigh: 1.1, glare: 0.6,
    fillCol: 0xd8e4f4, fillI: 0.3
  },
  forest: { // cool clear morning
    elev: 22, az: 140, turb: 4.5, ray: 1.9, mie: 0.005, mieG: 0.8,
    fog: 0xa9b8c4, fogD: 0.0006,
    hemiSky: 0xcfdcec, hemiGnd: 0x4a5a34, hemiI: 1.0,
    sunCol: 0xfff1df, sunI: 2.8,
    exposure: 0.95, exposureAgx: 1.06, envI: 0.72, envIHigh: 1.0, glare: 0.5,
    fillCol: 0xc5d8f2, fillI: 0.3
  },
  city: { // downtown at dusk: sun just under the skyline, deep blue overhead, lit windows and street lamps
    elev: 1.2, az: 255, turb: 6.5, ray: 3.4, mie: 0.006, mieG: 0.85,
    fog: 0x3e4460, fogD: 0.0009,
    hemiSky: 0x7f8cc0, hemiGnd: 0x2a2630, hemiI: 0.5,
    sunCol: 0xff9a66, sunI: 0.8,
    exposure: 1.05, exposureAgx: 1.15, envI: 0.75, envIHigh: 1.0, glare: 0.3,
    fillCol: 0x8fa0d8, fillI: 0.35
  },
  hautvale: { // overcast, damp forest light
    elev: 34, az: 160, turb: 10, ray: 0.9, mie: 0.009, mieG: 0.7,
    fog: 0xa3adb5, fogD: 0.0008,
    hemiSky: 0xd0d8e0, hemiGnd: 0x4a5638, hemiI: 1.2,
    sunCol: 0xf0eee8, sunI: 2.0,
    exposure: 1.0, exposureAgx: 1.1, envI: 0.85, envIHigh: 1.05, glare: 0.15,
    fillCol: 0xc8d2dc, fillI: 0.4
  },
  oldtown: { // golden late afternoon over stone and tiles
    elev: 14, az: 235, turb: 4.8, ray: 2.5, mie: 0.0062, mieG: 0.83,
    fog: 0xcdb898, fogD: 0.0006,
    hemiSky: 0xffe0bc, hemiGnd: 0x5a4a3a, hemiI: 0.9,
    sunCol: 0xffcf98, sunI: 2.8,
    exposure: 0.92, exposureAgx: 1.04, envI: 0.8, envIHigh: 1.1, glare: 0.8,
    fillCol: 0xd0d8f0, fillI: 0.3
  }
};

const envCache = new Map();
let sharedPMREM = null;
const contactItems = [];
const glowItems = [];
let contactTex = null, glowTex = null, hazeTex = null;
let currentLookQuality = null;

function lookOf(trackId) {
  return LOOK[trackId] || LOOK.solent;
}

function qName(quality) {
  const q = String(quality || 'high').toLowerCase();
  return q === 'low' || q === 'medium' || q === 'high' ? q : 'high';
}

function sunDirection(def) {
  return new THREE.Vector3().setFromSphericalCoords(
    1,
    THREE.MathUtils.degToRad(90 - def.elev),
    THREE.MathUtils.degToRad(def.az)
  );
}

function toneMode() {
  try {
    const t = new URLSearchParams(location.search).get('tone');
    if (t === 'aces' || t === 'agx') return t;
  } catch {}
  return HIGH_TONE;
}

function applyTone(renderer, quality, def) {
  if (quality === 'high') {
    const mode = toneMode();
    renderer.toneMapping = mode === 'aces' ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping;
    renderer.toneMappingExposure = mode === 'agx' ? def.exposureAgx : def.exposure;
  } else {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = def.exposure;
  }
}

function findSky(scene) {
  let found = null;
  scene.traverse(o => { if (!found && o.isMesh && o.material && o.material.uniforms && o.material.uniforms.sunPosition) found = o; });
  return found;
}

function findSun(scene) {
  let sun = null, hemi = null, fill = null;
  scene.traverse(o => {
    if (o.isDirectionalLight && o.castShadow !== undefined && !o.userData.vantaFill) {
      if (!sun || o.intensity >= (sun.intensity || 0)) sun = o;
    }
    if (o.isHemisphereLight) hemi = o;
    if (o.userData && o.userData.vantaFill) fill = o;
  });
  return { sun, hemi, fill };
}

function glareTexture() {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rad.addColorStop(0, 'rgba(255,255,255,1)');
  rad.addColorStop(0.08, 'rgba(255,245,230,0.85)');
  rad.addColorStop(0.2, 'rgba(255,210,150,0.35)');
  rad.addColorStop(0.45, 'rgba(255,170,80,0.10)');
  rad.addColorStop(1, 'rgba(255,160,60,0)');
  g.fillStyle = rad; g.fillRect(0, 0, s, s);
  const streak = g.createLinearGradient(0, 64, s, 64);
  streak.addColorStop(0, 'rgba(255,200,140,0)');
  streak.addColorStop(0.4, 'rgba(255,230,200,0.28)');
  streak.addColorStop(0.5, 'rgba(255,255,255,0.5)');
  streak.addColorStop(0.6, 'rgba(255,230,200,0.28)');
  streak.addColorStop(1, 'rgba(255,200,140,0)');
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = streak; g.fillRect(0, 58, s, 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function getPMREM(renderer) {
  if (!sharedPMREM) sharedPMREM = new THREE.PMREMGenerator(renderer);
  return sharedPMREM;
}

function buildCheapEnv(renderer, trackId, def, sunDir) {
  const key = trackId + ':cheap';
  if (envCache.has(key)) return envCache.get(key);
  const pm = getPMREM(renderer);
  const envScene = new THREE.Scene();
  const sky = new Sky(); sky.scale.setScalar(4000);
  const su = sky.material.uniforms;
  su.turbidity.value = def.turb; su.rayleigh.value = def.ray;
  su.mieCoefficient.value = def.mie; su.mieDirectionalG.value = def.mieG;
  su.sunPosition.value.copy(sunDir);
  envScene.add(sky);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(def.fog).multiplyScalar(0.45) })
  );
  ground.rotation.x = -Math.PI / 2; ground.scale.setScalar(20000); ground.position.y = -10;
  envScene.add(ground);
  let rt = null;
  try {
    rt = pm.fromScene(envScene, 0, 0.1, 9000);
  } catch (e) {
    const room = new RoomEnvironment();
    rt = pm.fromScene(room, 0);
    room.dispose?.();
  }
  sky.geometry.dispose();
  ground.geometry.dispose();
  ground.material.dispose();
  envCache.set(key, rt);
  return rt;
}

// High only: linear float equirect with a sun hotspot above 1.0, then PMREM once per track.
function buildHdrEnv(renderer, trackId, def, sunDir) {
  const key = trackId + ':hdr';
  if (envCache.has(key)) return envCache.get(key);
  const W = 512, H = 256;
  const data = new Float32Array(W * H * 4);
  const ember = trackId === 'ember';
  const zenith = ember ? [0.16, 0.14, 0.32] : [0.20, 0.38, 0.95];
  const horizon = ember ? [1.20, 0.44, 0.14] : [0.70, 0.82, 1.08];
  const ground = ember ? [0.055, 0.035, 0.025] : [0.09, 0.12, 0.06];
  const sunCol = ember ? [1.0, 0.50, 0.14] : [1.0, 0.93, 0.80];
  const sunPow = ember ? 16 : 24;
  const sunI = ember ? 32 : 18;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const v = (y + 0.5) / H;
      // three.js equirect: v = acos(y)/PI so v=0 is +Y, v=1 is -Y
      const phi = (u - 0.5) * Math.PI * 2;
      const theta = v * Math.PI;
      const st = Math.sin(theta), ct = Math.cos(theta);
      // Match Vector3.setFromSphericalCoords: x = sin(phi)*sin(az), y=cos(phi), z=sin(phi)*cos(az)
      // Here theta is polar from +Y (same as phi in setFromSphericalCoords), phi is azimuth.
      const dx = st * Math.sin(phi);
      const dy = ct;
      const dz = st * Math.cos(phi);
      const dot = Math.max(0, dx * sunDir.x + dy * sunDir.y + dz * sunDir.z);
      const sun = Math.pow(dot, sunPow) * sunI;
      const band = Math.exp(-((dy - 0.03) * (dy - 0.03)) / 0.010);
      let r, g, b;
      if (dy >= 0) {
        const t = Math.pow(Math.min(1, dy), 0.5);
        r = horizon[0] + (zenith[0] - horizon[0]) * t + band * (ember ? 0.65 : 0.14);
        g = horizon[1] + (zenith[1] - horizon[1]) * t + band * (ember ? 0.20 : 0.10);
        b = horizon[2] + (zenith[2] - horizon[2]) * t + band * (ember ? 0.04 : 0.08);
      } else {
        const t = Math.min(1, -dy * 1.5);
        r = horizon[0] * 0.28 * (1 - t) + ground[0] * t;
        g = horizon[1] * 0.22 * (1 - t) + ground[1] * t;
        b = horizon[2] * 0.18 * (1 - t) + ground[2] * t;
      }
      r += sun * sunCol[0];
      g += sun * sunCol[1];
      b += sun * sunCol[2];
      const i = (y * W + x) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 1;
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  const pm = getPMREM(renderer);
  const rt = pm.fromEquirectangular(tex);
  tex.dispose();
  envCache.set(key, rt);
  return rt;
}

function applyEnvironment(renderer, scene, trackId, def, sunDir, quality) {
  const env = quality === 'high'
    ? buildHdrEnv(renderer, trackId, def, sunDir)
    : buildCheapEnv(renderer, trackId, def, sunDir);
  if (!env) return;
  scene.environment = env.texture;
  if (quality === 'low') scene.environmentIntensity = def.envI * 0.55;
  else if (quality === 'high') scene.environmentIntensity = def.envIHigh || def.envI;
  else scene.environmentIntensity = def.envI;
}

function shadowExtent(trackId, quality) {
  if (quality === 'low') return 0;
  const ember = trackId === 'ember';
  if (quality === 'high') return ember ? 38 : 28; // tighter around the player
  return ember ? 56 : 48;
}

function applyShadow(renderer, sun, trackId, quality) {
  if (!sun) return;
  const q = quality;
  sun.castShadow = q !== 'low';
  if (renderer) {
    const type = q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (renderer.shadowMap.type !== type) {
      renderer.shadowMap.type = type;
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
  }
  if (q === 'low') return;
  const ext = shadowExtent(trackId, q);
  const size = q === 'high' ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== size) {
    sun.shadow.mapSize.set(size, size);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  const sc = sun.shadow.camera;
  sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext;
  sc.near = 20; sc.far = 360;
  sc.updateProjectionMatrix();
  sun.shadow.bias = trackId === 'ember' ? -0.00022 : -0.00035;
  sun.shadow.normalBias = trackId === 'ember' ? 0.06 : 0.045;
  sun.shadow.radius = q === 'high' ? 4 : 2;
}

function makeGlare(def) {
  const mat = new THREE.SpriteMaterial({
    map: glareTexture(),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    transparent: true,
    opacity: 0,
    color: 0xffe6c8
  });
  const spr = new THREE.Sprite(mat);
  spr.scale.set(70, 70, 1);
  spr.visible = false;
  spr.renderOrder = 10;
  spr.userData.vantaGlare = true;
  spr.frustumCulled = false;
  return spr;
}

function tuneSky(sky, def, sunDir) {
  if (!sky || !sky.material || !sky.material.uniforms) return;
  const su = sky.material.uniforms;
  su.turbidity.value = def.turb;
  su.rayleigh.value = def.ray;
  su.mieCoefficient.value = def.mie;
  su.mieDirectionalG.value = def.mieG;
  su.sunPosition.value.copy(sunDir);
}

function applyFog(scene, trackId, def, quality) {
  if (quality === 'high' && trackId === 'ember') {
    scene.fog = new THREE.FogExp2(def.fogHigh || def.fog, def.fogDHigh || def.fogD);
  } else {
    scene.fog = new THREE.FogExp2(def.fog, def.fogD);
  }
}

function getHazeTex() {
  if (hazeTex) return hazeTex;
  const c = document.createElement('canvas'); c.width = 8; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,160,80,0)');
  gr.addColorStop(0.42, 'rgba(255,140,60,0)');
  gr.addColorStop(0.58, 'rgba(255,130,55,0.22)');
  gr.addColorStop(0.70, 'rgba(230,100,40,0.16)');
  gr.addColorStop(1, 'rgba(80,30,10,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 8, 128);
  hazeTex = new THREE.CanvasTexture(c);
  hazeTex.colorSpace = THREE.SRGBColorSpace;
  return hazeTex;
}

function ensureHaze(scene, trackId, quality) {
  let haze = null;
  scene.traverse(o => { if (o.userData && o.userData.vantaHaze) haze = o; });
  const want = quality === 'high' && trackId === 'ember';
  if (!want) { if (haze) haze.visible = false; return haze; }
  if (!haze) {
    haze = new THREE.Mesh(
      new THREE.CylinderGeometry(1600, 2000, 140, 24, 1, true),
      new THREE.MeshBasicMaterial({
        map: getHazeTex(), transparent: true, depthWrite: false, fog: false,
        side: THREE.BackSide, blending: THREE.AdditiveBlending
      })
    );
    haze.userData.vantaHaze = true;
    haze.position.y = 30;
    haze.frustumCulled = false;
    scene.add(haze);
  }
  haze.visible = true;
  return haze;
}

function eachMaterial(scene, fn) {
  scene.traverse(o => {
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) if (m) fn(m);
  });
}

function applySurfaceQuality(scene, quality) {
  const low = quality === 'low';
  eachMaterial(scene, m => {
    const map = m.map;
    const flagged = (map && map.userData && (map.userData.vantaSurface || map.userData.lowMap))
      || (m.normalMap && m.normalMap.userData && m.normalMap.userData.vantaSurface)
      || (m.userData && (m.userData._vantaN !== undefined || m.userData._vantaMap !== undefined));
    if (!flagged) return;
    if (low) {
      if (m.normalMap && m.userData._vantaN === undefined) {
        m.userData._vantaN = m.normalMap;
        m.normalMap = null;
      } else if (m.normalMap) {
        m.normalMap = null;
      }
      if (map && map.userData && map.userData.lowMap && m.map !== map.userData.lowMap) {
        if (m.userData._vantaMap === undefined) m.userData._vantaMap = m.map;
        m.map = map.userData.lowMap;
      }
      if (m.roughnessMap && m.roughnessMap.userData && m.roughnessMap.userData.lowMap) {
        if (m.userData._vantaR === undefined) m.userData._vantaR = m.roughnessMap;
        m.roughnessMap = m.roughnessMap.userData.lowMap;
      }
    } else {
      if (m.userData._vantaN !== undefined) m.normalMap = m.userData._vantaN;
      if (m.userData._vantaMap !== undefined) m.map = m.userData._vantaMap;
      if (m.userData._vantaR !== undefined) m.roughnessMap = m.userData._vantaR;
    }
    const isAsp = (m.map && m.map.userData && m.map.userData.vantaSurface === 'asphalt')
      || (m.normalMap && m.normalMap.userData && m.normalMap.userData.vantaSurface === 'asphalt')
      || (m.userData && m.userData._vantaMap && m.userData._vantaMap.userData && m.userData._vantaMap.userData.vantaSurface === 'asphalt');
    if (isAsp) {
      if (m.userData._vantaRoadEnv === undefined) m.userData._vantaRoadEnv = m.envMapIntensity;
      if (m.userData._vantaRoadNS === undefined && m.normalScale) m.userData._vantaRoadNS = m.normalScale.clone();
      if (low) {
        m.envMapIntensity = m.userData._vantaRoadEnv;
        if (m.userData._vantaRoadNS) m.normalScale.copy(m.userData._vantaRoadNS);
      } else {
        // dry road: only a soft sheen toward the sun, not a wet tile reflection
        m.envMapIntensity = 0.35;
        if (m.normalScale) m.normalScale.set(0.2, 0.2);
        if (m.roughness < 0.9) m.roughness = 0.9;
      }
    }
    m.needsUpdate = true;
  });
}

function getContactTex() {
  if (contactTex) return contactTex;
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(128, 128, 4, 128, 128, 124);
  rad.addColorStop(0, 'rgba(0,0,0,0.72)');
  rad.addColorStop(0.22, 'rgba(0,0,0,0.42)');
  rad.addColorStop(0.5, 'rgba(0,0,0,0.16)');
  rad.addColorStop(0.78, 'rgba(0,0,0,0.04)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rad; g.fillRect(0, 0, s, s);
  contactTex = new THREE.CanvasTexture(c);
  return contactTex;
}

function getGlowTex() {
  if (glowTex) return glowTex;
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rad.addColorStop(0, 'rgba(255,255,255,1)');
  rad.addColorStop(0.25, 'rgba(255,240,200,0.55)');
  rad.addColorStop(0.6, 'rgba(255,200,120,0.12)');
  rad.addColorStop(1, 'rgba(255,180,80,0)');
  g.fillStyle = rad; g.fillRect(0, 0, s, s);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

/**
 * Attach a contact-shadow decal to a car mesh. Replaces the old parented blob.
 * Low / Medium: cheap parented blob (same idea as the original).
 * High: softer world-flat decal, posed each frame by updateLook / updateContactShadows.
 */
function lookQualityFrom(obj) {
  let o = obj;
  while (o && !o.isScene) o = o.parent;
  return (o && o.userData && o.userData.vantaLook && o.userData.vantaLook.quality) || null;
}

function effectiveLookQuality(root) {
  return lookQualityFrom(root)
    || (root && root.userData && root.userData.vantaLook && root.userData.vantaLook.quality)
    || currentLookQuality;
}

export function addContactShadow(mesh) {
  if (!mesh || mesh.userData.vantaContact) return mesh.userData.vantaContact;
  const mat = new THREE.MeshBasicMaterial({
    map: getContactTex(), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
  });
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 5.6), mat);
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = 0.035;
  decal.userData.vantaContact = true;
  decal.renderOrder = 1;
  mesh.userData.vantaContact = decal;
  mesh.add(decal);
  contactItems.push({ mesh, decal, parented: true });
  return decal;
}

export function updateContactShadows(quality) {
  const q = quality || 'high';
  const _y = new THREE.Vector3(0, 1, 0);
  for (const it of contactItems) {
    const { mesh, decal } = it;
    if (!mesh || !decal) continue;
    if (!mesh.parent) { decal.visible = false; continue; }
    decal.visible = true;
    if (q === 'high') {
      if (it.parented) {
        mesh.remove(decal);
        (mesh.parent || mesh).add(decal);
        it.parented = false;
      }
      const p = mesh.position;
      decal.position.set(p.x, p.y + 0.03, p.z);
      decal.rotation.set(-Math.PI / 2, 0, 0);
      decal.rotateOnWorldAxis(_y, mesh.rotation.y);
      decal.scale.set(1.15, 1, 1.05);
      decal.material.opacity = 0.95;
    } else {
      if (!it.parented) {
        if (decal.parent) decal.parent.remove(decal);
        mesh.add(decal);
        decal.position.set(0, 0.04, 0);
        decal.rotation.set(-Math.PI / 2, 0, 0);
        decal.scale.set(1, 1, 1);
        it.parented = true;
      }
      decal.material.opacity = 0.85;
    }
  }
}

/**
 * Attach cheap additive glow sprites to emissive lamps under a root (gantry, a car, or the scene).
 * Skips large emissive banners. Safe to call more than once.
 */
export function attachLightGlows(root) {
  if (!root) return [];
  // Require an explicit High look. If the mesh is not in the scene yet, use the
  // quality last set by applyLook / setLookQuality so Low never grows glow sprites.
  const q = effectiveLookQuality(root);
  if (q !== 'high') return [];
  const added = [];
  root.traverse(o => {
    if (!o.isMesh || o.userData.vantaGlow || o.userData.vantaGlowHost) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || !m.emissive) continue;
      if (m.emissiveMap) continue;
      const e = m.emissive;
      if (e.r + e.g + e.b < 0.15 && (m.emissiveIntensity || 0) < 0.5) continue;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: getGlowTex(),
        color: e.clone().addScalar(0.15),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.55,
        depthTest: true
      }));
      const size = Math.max(0.35, Math.min(1.6, (o.scale.x + o.scale.z) * 0.55 + 0.4));
      spr.scale.set(size, size, 1);
      spr.userData.vantaGlow = true;
      spr.visible = false;
      o.add(spr);
      o.userData.vantaGlowHost = true;
      glowItems.push({ host: o, spr, mat: m });
      added.push(spr);
      break;
    }
  });
  return added;
}

export function addLightGlow(mesh, opts = {}) {
  if (!mesh) return null;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getGlowTex(),
    color: opts.color || 0xffe0b0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: opts.opacity ?? 0.55
  }));
  const s = opts.scale || 0.8;
  spr.scale.set(s, s, 1);
  if (opts.offset) spr.position.copy(opts.offset);
  spr.userData.vantaGlow = true;
  mesh.add(spr);
  glowItems.push({ host: mesh, spr, mat: mesh.material });
  return spr;
}

function updateGlows(quality) {
  const on = quality === 'high';
  for (const it of glowItems) {
    if (!it.spr) continue;
    if (!on) { it.spr.visible = false; continue; }
    it.spr.visible = true;
    if (it.mat && it.mat.emissiveIntensity != null) {
      it.spr.material.opacity = Math.min(0.7, 0.2 + it.mat.emissiveIntensity * 0.18);
    }
  }
}

export function applyLook(renderer, scene, trackId, quality) {
  const q = qName(quality);
  const id = LOOK[trackId] ? trackId : 'solent';
  const def = lookOf(id);
  const sunDir = sunDirection(def);
  currentLookQuality = q;

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  applyTone(renderer, q, def);
  renderer.shadowMap.enabled = true;

  const sky = findSky(scene);
  tuneSky(sky, def, sunDir);

  const lights = findSun(scene);
  let { sun, hemi, fill } = lights;
  if (!sun) {
    sun = new THREE.DirectionalLight(def.sunCol, def.sunI);
    scene.add(sun); scene.add(sun.target);
  }
  sun.color.setHex(def.sunCol);
  sun.intensity = def.sunI;
  sun.position.copy(sunDir).multiplyScalar(150);
  if (!hemi) { hemi = new THREE.HemisphereLight(def.hemiSky, def.hemiGnd, def.hemiI); scene.add(hemi); }
  hemi.color.setHex(def.hemiSky);
  hemi.groundColor.setHex(def.hemiGnd);
  hemi.intensity = def.hemiI;
  if (!fill) {
    fill = new THREE.DirectionalLight(def.fillCol, def.fillI);
    fill.userData.vantaFill = true;
    fill.castShadow = false;
    scene.add(fill);
  }
  fill.color.setHex(def.fillCol);
  fill.intensity = q === 'low' ? 0 : def.fillI;
  fill.position.copy(sunDir).multiplyScalar(-80).setY(40);

  applyShadow(renderer, sun, id, q);
  applyFog(scene, id, def, q);
  scene.background = null;
  applyEnvironment(renderer, scene, id, def, sunDir, q);

  let glare = null;
  scene.traverse(o => { if (o.userData && o.userData.vantaGlare) glare = o; });
  if (!glare) { glare = makeGlare(def); scene.add(glare); }
  glare.material.color.set(id === 'ember' ? 0xffc08a : 0xfff1d6);
  glare.visible = false;
  applySurfaceQuality(scene, q);
  const haze = ensureHaze(scene, id, q);
  if (q === 'high') attachLightGlows(scene);

  const state = { sun, sunDir, sky, hemi, fill, glare, haze, trackId: id, quality: q, def };
  scene.userData.vantaLook = state;
  return {
    sun, sunDir, sky, trackId: id, quality: q,
    update: (camera, target, dt) => updateLook(scene, camera, target, dt),
    dispose: () => disposeLook(scene),
    setQuality: (nq) => setLookQuality(renderer, scene, nq)
  };
}

/** Move shadow rig, contact shadows, High-only sun glare, light glows. */
export function updateLook(scene, camera, target, dt = 0) {
  const st = scene.userData.vantaLook;
  if (!st) return;
  const { sun, sunDir, glare, def, quality, fill } = st;
  if (target && sun) {
    const p = target.isVector3 ? target : (target.position || target);
    sun.target.position.copy(p);
    sun.position.copy(p).addScaledVector(sunDir, 150);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
    if (fill) fill.position.copy(p).addScaledVector(sunDir, -80).setY((p.y || 0) + 50);
  }
  updateContactShadows(quality);
  updateGlows(quality);
  if (!glare || !camera) return;
  if (quality !== 'high' || !def.glare) { glare.visible = false; return; }
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const align = Math.max(0, fwd.dot(sunDir));
  const fade = Math.pow(align, 6) * def.glare;
  if (fade < 0.02) { glare.visible = false; return; }
  glare.visible = true;
  glare.position.copy(camera.position).addScaledVector(sunDir, 280);
  const size = 90 * (0.65 + fade);
  glare.scale.set(size * 1.6, size, 1);
  glare.material.opacity = Math.min(0.85, fade);
}

export function setLookQuality(renderer, scene, quality) {
  const st = scene.userData.vantaLook;
  if (!st) return applyLook(renderer, scene, 'solent', quality);
  const q = qName(quality);
  st.quality = q;
  currentLookQuality = q;
  applyTone(renderer, q, st.def);
  applyShadow(renderer, st.sun, st.trackId, q);
  if (st.fill) st.fill.intensity = q === 'low' ? 0 : st.def.fillI;
  applyEnvironment(renderer, scene, st.trackId, st.def, st.sunDir, q);
  applyFog(scene, st.trackId, st.def, q);
  if (st.glare && q !== 'high') st.glare.visible = false;
  applySurfaceQuality(scene, q);
  ensureHaze(scene, st.trackId, q);
  if (q === 'high') attachLightGlows(scene);
  updateGlows(q);
  updateContactShadows(q);
}

export function getSun(scene) { return scene.userData.vantaLook?.sun || null; }
export function getSunDir(scene) { return scene.userData.vantaLook?.sunDir || null; }

export function disposeLook(scene) {
  const st = scene.userData.vantaLook;
  if (!st) return;
  if (st.glare) {
    scene.remove(st.glare);
    st.glare.material.map?.dispose();
    st.glare.material.dispose();
  }
  if (st.fill) { scene.remove(st.fill); st.fill.dispose?.(); }
  if (st.haze) { scene.remove(st.haze); st.haze.geometry?.dispose(); st.haze.material?.dispose(); }
  scene.userData.vantaLook = null;
}

export function disposeLookCache() {
  for (const rt of envCache.values()) rt.dispose();
  envCache.clear();
  if (sharedPMREM) { sharedPMREM.dispose(); sharedPMREM = null; }
  contactItems.length = 0;
  glowItems.length = 0;
}
