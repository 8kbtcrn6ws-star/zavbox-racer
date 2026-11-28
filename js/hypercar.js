// Original Le Mans-style closed-cockpit hypercar ("Zavbox H-08").
// Silhouette inspired by current LMH prototypes (long low nose, flared fenders, forward teardrop
// canopy, slim shark fin, high swan-neck wing) but the design, livery and marks are original: no
// real logos or sponsor names. Merged to ~11 draw calls.
import * as THREE from 'three';
import { loft, interp, Parts, flip, addCockpit, skinSpace, skinPainter, shut, finishCar, addMirror, addDiffuser, addLouvres, liveryOf, DEFAULT_LIVERY, contrastAccent, applyLip } from './cars.js';

const D = { L: 5.2, r: 0.36, track: 0.93, wheelZ: [-1.52, 1.42] };
// Central tub: long pointed nose, low valley between the fenders, cockpit floor, then a high engine cover.
const TUB = [
  [0.05, .44, .66, .20], [.14, .50, .78, .16], [.24, .52, .90, .14],
  [.34, .50, 1.00, .14], [.44, .40, .70, .22], [.54, .32, .42, .24],
  [.66, .34, .32, .24], [.78, .36, .28, .24], [.88, .28, .24, .30],
  [.95, .20, .20, .38], [1, .12, .15, .48]
];
// Flared, rounded front fenders that rise well above the nose channel. Fronts are tapered, not chopped.
const FF = { L: 1.86, z: 1.42, x: 0.86,
  keys: [[0, .16, .54, .24], [.12, .30, .86, .10], [.32, .38, 1.00, .06], [.52, .36, .94, .09], [.72, .28, .70, .16], [.88, .18, .44, .26], [1, .09, .24, .40]] };
// Large, rounded rear arches.
const RF = { L: 2.28, z: -1.42, x: 0.88,
  keys: [[0, .16, .56, .24], [.12, .28, .86, .12], [.32, .36, .98, .08], [.55, .34, .90, .10], [.76, .26, .70, .18], [.90, .18, .50, .24], [1, .12, .36, .32]] };
// Narrow teardrop canopy, well forward of mid-car (roughly z = 0.00 .. 1.40).
const CAN_Z = 0.70, CAN_L = 1.42;
const CAN = [[0, .20, .78, .55], [.16, .30, 1.04, .48], [.45, .35, 1.10, .44], [.72, .32, 1.00, .48], [1, .22, .72, .55]];
const EYE = [-0.17, 0.93, 0.42];

const skinCache = new Map();
function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); }
function block(g, z, y, w, h, fill, text, ink, size) {
  g.fillStyle = fill; g.fillRect(z - w / 2, y - h / 2, w, h);
  if (text) { g.fillStyle = ink; g.font = `italic 800 ${size}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, z, y + size * 0.05); }
}

export function paintHyperSkin(base, theme) {
  theme = theme || liveryOf(DEFAULT_LIVERY.hyper);
  const key = theme.id + '|' + base;
  if (skinCache.has(key)) return skinCache.get(key);
  const sp = skinSpace(D.L), P = skinPainter(sp, base);
  const accent = contrastAccent(base, theme.accent), carbon = '#0c0d10', panel = theme.panel || '#f4f4f1';
  const ink = new THREE.Color(panel).getHSL({}).l > 0.5 ? '#111111' : '#f4f4f1';
  P.side(g => {
    // Accent sweep: front-wheel area, over the sidepod shoulder, tapering toward the rear arch.
    g.fillStyle = accent;
    poly(g, [[1.15, 0.62], [0.88, 0.74], [0.20, 0.80], [-0.40, 0.86], [-1.05, 0.90], [-1.28, 0.80], [-1.05, 0.70], [-0.30, 0.64], [0.35, 0.58], [1.00, 0.52]]);
    g.fillStyle = carbon; g.fillRect(-3.0, -1.2, 6.4, 1.58);
    // White race-number panel on the rear-fender flank (behind the sidepod, above the wheel).
    // Number tile sits at y~1.42 (above any body paint) so the engine cover doesn't pick up a ghost 08.
    g.fillStyle = panel; g.beginPath(); g.roundRect(-1.42, 1.26, 0.40, 0.32, 0.02); g.fill();
    g.strokeStyle = ink; g.lineWidth = 0.01; g.stroke();
    // Colour blocks only — words are drawn in pixel space below so both flanks read correctly.
    g.fillStyle = '#f4f4f1'; g.fillRect(0.40, 0.39, 0.36, 0.10);
    g.fillStyle = '#1a1a1c'; g.fillRect(0.03, 0.39, 0.26, 0.10);
    g.fillStyle = '#f4f4f1'; g.fillRect(-0.33, 0.39, 0.22, 0.10);
    g.fillStyle = '#1a1a1c'; g.fillRect(0.96, 0.26, 0.24, 0.08);
    shut(g, [[1.00, 0.22], [0.90, 0.60], [0.58, 0.66], [0.58, 0.22]]);
    shut(g, [[0.14, 0.22], [0.10, 0.50], [-0.08, 0.52]]);
    shut(g, [[-0.52, 0.55], [-0.52, 0.22]]);
    shut(g, [[1.40, 0.56], [1.20, 0.78], [0.80, 0.80]]);
  });
  P.sideText(-1.22, 1.42, 0.20, '08', ink);
  P.sideText(0.58, 0.44, 0.065, 'ZAVBOX', '#111111');
  P.sideText(0.16, 0.44, 0.055, 'NEXORA', '#eeeeee');
  P.sideText(-0.22, 0.44, 0.055, 'APEX', '#111111');
  P.sideText(1.08, 0.30, 0.05, 'H-08', accent);
  P.top(g => {
    // Keep the nose mostly body-colour; a faint accent only on the engine-cover spine, not a nose stripe.
    g.fillStyle = accent;
    g.beginPath(); poly(g, [[-0.15, -0.08], [-1.4, -0.10], [-1.6, 0], [-1.4, 0.10], [-0.15, 0.08]]);
    g.fillStyle = base; g.fillRect(-2.8, 0.40, 5.8, 1.3); g.fillRect(-2.8, -1.70, 5.8, 1.3);
    g.fillStyle = carbon; g.fillRect(-2.8, -1.3, 0.55, 2.6);
  });
  P.front(g => {
    g.fillStyle = carbon; g.fillRect(-2, -1, 4, 1.12);
    g.fillStyle = '#040405'; g.beginPath(); g.roundRect(-0.38, 0.14, 0.76, 0.12, 0.03); g.fill();
  });
  P.rear(g => { g.fillStyle = carbon; g.fillRect(-2, -1, 4, 1.28); g.fillStyle = accent; g.fillRect(-0.18, 0.70, 0.07, 0.40); g.fillRect(0.11, 0.70, 0.07, 0.40); });
  const out = { tex: P.texture(), sp }; skinCache.set(key, out); return out;
}

export function buildHypercar(spec, paintHex, opts) {
  const theme = liveryOf((opts && (opts.livery || opts.theme)) || DEFAULT_LIVERY.hyper);
  const base = paintHex || theme.base;
  const P = new Parts(), C = 'carbon';
  const archFn = (L, tw, top) => t => { const u = (t - tw) / ((D.r + 0.03) / L); return Math.abs(u) < 1 ? Math.max(0.16, D.r + (top - D.r) * Math.sqrt(1 - u * u)) : 0.16; };
  P.add('paint', loft(D.L, TUB, () => 0.09, { sections: 80, ring: 40, n: 5.2, nt: 3.6, round: 0.18 }));
  for (const s of [-1, 1]) {
    P.add('paint', loft(FF.L, FF.keys, archFn(FF.L, (D.wheelZ[1] - FF.z + FF.L / 2) / FF.L, 0.78), { sections: 48, ring: 36, n: 2.7, nt: 2.6, round: 0.62 }), [s * FF.x, 0, FF.z]);
    P.add('paint', loft(RF.L, RF.keys, archFn(RF.L, (D.wheelZ[0] - RF.z + RF.L / 2) / RF.L, 0.84), { sections: 48, ring: 36, n: 3.2, nt: 3.0, round: 0.45 }), [s * RF.x, 0, RF.z]);
    // Sculpted sidepod shoulder; floor is raised so a deep undercut stays open underneath.
    P.add('paint', loft(1.62, [[0, .16, .56, .3], [.4, .24, .68, .22], [1, .16, .54, .3]], () => 0.36, { sections: 18, ring: 22, n: 4.2, nt: 3 }), [s * 0.68, 0, 0.10]);
  }
  // Engine cover: fills the valley behind the canopy, between the rear arches, so the body isn't see-through.
  P.add('paint', loft(2.20, [[0, .36, .68, .22], [.22, .48, .82, .14], [.50, .52, .98, .12], [.78, .44, 1.06, .16], [1, .28, 1.02, .26]], () => 0.52, { sections: 28, ring: 28, n: 3.4, nt: 3.0, round: 0.3 }), [0, 0, -0.82]);
  // Teardrop canopy + painted roof spine + a small roof intake.
  P.add('glass', loft(CAN_L, CAN, () => 0.55, { sections: 32, ring: 32, n: 3.0, nt: 3 }), [0, 0, CAN_Z]);
  const roofK = [[.16, .16, 1.02, .5], [.36, .22, 1.08, .45], [.58, .22, 1.09, .45], [.74, .16, 1.04, .5]];
  const roof = loft(CAN_L, roofK, t => interp(roofK, t)[1] - 0.03, { sections: 16, ring: 24, n: 3.4, nt: 3, round: 0.55 });
  P.add('paint', roof, [0, 0, CAN_Z]); P.add('detail', roof, [0, -0.02, CAN_Z], [0, 0, 0], [0.995, 1, 0.99], 'headliner');
  P.add('detail', loft(0.38, [[0, .06, 1.08, .4], [.5, .12, 1.18, .4], [1, .06, 1.08, .4]], () => 1.06, { sections: 8, ring: 14, n: 3, nt: 3 }), [0, 0, 0.22]);
  P.add('detail', new THREE.CircleGeometry(0.07, 12), [0, 1.14, 0.32], [-1.2, 0, 0], [1, 0.7, 1], 'intake');
  // Slim carbon shark fin: thin chord, roof to the high rear wing.
  { const sh = new THREE.Shape();
    // Side-view silhouette of a vertical plate: short at the roof, tall where it meets the wing.
    sh.moveTo(-0.20, 1.08);
    sh.lineTo(-0.40, 1.36);
    sh.lineTo(-1.70, 1.62);
    sh.lineTo(-2.22, 1.64);
    sh.lineTo(-2.22, 1.16);
    sh.lineTo(-1.85, 1.08);
    sh.lineTo(-0.50, 1.04);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.018, bevelEnabled: false }); g.rotateY(-Math.PI / 2); P.add('detail', g, [-0.009, 0, 0], [0, 0, 0], [1, 1, 1], C); }
  // High swan-neck wing, large black upright endplates, overhangs the rear.
  { const af = new THREE.Shape(); af.moveTo(0, 0); af.bezierCurveTo(0.12, 0.09, 0.36, 0.08, 0.50, 0.0); af.bezierCurveTo(0.36, 0.028, 0.12, 0.028, 0, 0);
    const span = 2.00, wg = new THREE.ExtrudeGeometry(af, { depth: span, bevelEnabled: false, curveSegments: 8 }); wg.rotateY(Math.PI / 2); wg.translate(-span / 2, 0, 0);
    P.add('detail', wg, [0, 1.50, -2.48], [-0.12, 0, 0], [1, 1, 1], C);
    P.add('detail', wg, [0, 1.58, -2.78], [-0.48, 0, 0], [1, 0.68, 0.52], C);
    for (const s of [-1, 1]) {
      const ep = new THREE.Shape(); ep.moveTo(0, 0); ep.lineTo(0.70, 0); ep.lineTo(0.68, 0.86); ep.lineTo(0.06, 0.74); ep.closePath();
      const eg = new THREE.ExtrudeGeometry(ep, { depth: 0.014, bevelEnabled: false }); eg.rotateY(-Math.PI / 2);
      P.add('detail', eg, [s * 1.01 + 0.007, 0.92, -3.00], [0, 0, 0], [1, 1, 1], C);
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.28, 0.86, -1.90),
        new THREE.Vector3(s * 0.28, 1.32, -2.04),
        new THREE.Vector3(s * 0.28, 1.66, -2.46),
        new THREE.Vector3(s * 0.28, 1.56, -2.64)
      ]);
      P.add('detail', new THREE.TubeGeometry(path, 16, 0.026, 8), [0, 0, 0], [0, 0, 0], [1, 1, 1], C);
    }
  }
  // Protruding black splitter, nose intake, canards, diffuser, skirts.
  { const tip = D.L / 2;
    const sp = new THREE.Shape();
    // Tucked under the nose: short, narrow, carbon only (no grey alu lip).
    sp.moveTo(-0.55, tip - 0.50); sp.lineTo(0.55, tip - 0.50); sp.lineTo(0.42, tip + 0.02); sp.lineTo(0.14, tip + 0.10); sp.lineTo(-0.14, tip + 0.10); sp.lineTo(-0.42, tip + 0.02); sp.closePath();
    const g = new THREE.ExtrudeGeometry(sp, { depth: 0.028, bevelEnabled: false }); g.rotateX(Math.PI / 2); P.add('detail', g, [0, 0.055, 0], [0, 0, 0], [1, 1, 1], C);
    P.add('detail', new THREE.BoxGeometry(0.82, 0.13, 0.11), [0, 0.20, tip - 0.30], [0, 0, 0], [1, 1, 1], 'intake');
    for (let f = -2; f <= 2; f++) P.add('detail', new THREE.BoxGeometry(0.014, 0.13, 0.16), [f * 0.16, 0.18, tip - 0.28], [0, 0, 0], [1, 1, 1], C);
    for (const s of [-1, 1]) for (const [y, z] of [[0.28, tip - 0.42], [0.40, tip - 0.54]]) P.add('detail', new THREE.BoxGeometry(0.18, 0.012, 0.14), [s * 0.88, y, z], [0, s * 0.3, s * 0.2], [1, 1, 1], C);
    addDiffuser(P, 1.55, 0.14, -2.48, 0.58, 7, 0.16);
    for (const s of [-1, 1]) P.add('detail', new THREE.CapsuleGeometry(0.040, 1.50, 4, 8), [s * 0.76, 0.11, 0.02], [Math.PI / 2, 0, 0], [1, 1, 1], C);
  }
  for (const s of [-1, 1]) {
    const yF = interp(FF.keys, (D.wheelZ[1] - 0.18 - FF.z) / FF.L + 0.5)[1];
    const yR = interp(RF.keys, (D.wheelZ[0] + 0.22 - RF.z) / RF.L + 0.5)[1];
    addLouvres(P, s * FF.x, yF - 0.01, D.wheelZ[1] - 0.30, D.wheelZ[1] - 0.02, 6);
    addLouvres(P, s * RF.x, yR - 0.01, D.wheelZ[0] + 0.08, D.wheelZ[0] + 0.34, 5);
    for (const [F, wz] of [[FF, D.wheelZ[1]], [RF, D.wheelZ[0]]]) P.add('detail', flip(new THREE.CylinderGeometry(D.r + 0.03, D.r + 0.03, 0.28, 16, 1, true, 0, Math.PI)), [s * (F.x - 0.04), D.r, wz], [0, 0, Math.PI / 2], [1, 1, 1], 'intake');
    addMirror(P, s, 0.62, 1.02, 1.14, true);
    // Proud, flat number plate on the rear-fender flank so '08' stays readable on the curved arch.
    P.add('paint', new THREE.BoxGeometry(0.014, 0.32, 0.40), [s * 1.20, 0.78, -1.22]);
  }
  // Slim horizontal LED slots in the fender noses.
  for (const s of [-1, 1]) {
    const fz = FF.z + FF.L / 2 - 0.02;
    const y = 0.42;
    P.add('detail', new THREE.BoxGeometry(0.28, 0.030, 0.05), [s * FF.x, y, fz], [0, s * 0.12, 0], [1, 1, 1], 'housing');
    P.add('detail', new THREE.BoxGeometry(0.26, 0.014, 0.03), [s * FF.x, y, fz + 0.022], [0, s * 0.12, 0], [1, 1, 1], 'led');
  }
  const rearZ = -D.L / 2 + 0.18;
  P.add('tail', new THREE.CapsuleGeometry(0.016, 1.10, 3, 6), [0, 0.62, rearZ + 0.04], [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) { P.add('tail', new THREE.CapsuleGeometry(0.016, 0.32, 3, 6), [s * 0.78, 0.62, rearZ + 0.06], [0, 0, Math.PI / 2]); P.add('tail', new THREE.CapsuleGeometry(0.014, 0.16, 3, 6), [s * 0.96, 0.50, rearZ + 0.10], [0, 0, 0]); }
  P.add('tail', new THREE.SphereGeometry(0.032, 8, 6), [0, 1.50, -2.34]);
  addCockpit(P, { eye: EYE, dashY: 0.70, dashZ: [0.82, 1.22], dashW: 0.32, floor: { w: 0.38, z0: -0.10, z1: 0.82, y: 0.56 }, seats: [EYE[0]], seat: 'seat', accent: 'seatRed', yoke: true,
    pillars: [[0.26, 0.74, 1.32], [0.22, 1.04, 0.78]], pillarR: 0.014, centreX: 0.08, yokeDrop: 0.25 });

  const skin = paintHyperSkin(base, theme);
  const { car, body, wheels, tailMat, setTier, mats } = finishCar(P, skin, base, 0.25, D, 7, true, { slot: 'rimDark', twin: true, cal: 'calRed', lip: theme.lip });
  const paintMat = mats.high.paint; paintMat.userData.fill = new THREE.Color(base);
  car.userData = { wheels, body, tailMat, paintMat, mats, radius: D.r, length: D.L, design: D, specId: spec.id, skinId: 'hyper', livery: theme.id, paintHex: base,
    screens: P.screens || [], cockpitEye: new THREE.Vector3(...EYE), cockpitLook: new THREE.Vector3(EYE[0], EYE[1] - 0.6, EYE[2] + 10) };
  // Remap the proud number-plate vertices onto the dedicated high-y tile.
  { const pm = body.getObjectByName('paint'), sp = skin.sp, { ZH, YH } = sp;
    if (pm) { const p = pm.geometry.attributes.position, uv = pm.geometry.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (Math.abs(Math.abs(x) - 1.20) < 0.03 && Math.abs(y - 0.78) < 0.17 && Math.abs(z + 1.22) < 0.21) {
          const yT = 1.42 + (y - 0.78);
          let px, py;
          if (x > 0) { px = (ZH - z) / (2 * ZH) * 1024; py = (YH - yT) / YH * 256; }
          else { px = (z + ZH) / (2 * ZH) * 1024; py = 256 + (YH - yT) / YH * 256; }
          uv.setXY(i, px / 1024, 1 - py / 1024);
        }
      } uv.needsUpdate = true; } }
  applyLip(car, theme.lip);
  setTier((globalThis.__racer && __racer.level === 'low') ? 'low' : (new URLSearchParams(globalThis.location ? location.search : '').get('quality') === 'low' ? 'low' : 'high'));
  return car;
}
