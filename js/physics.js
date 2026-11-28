// v2 vehicle model: single-track (bicycle) chassis with per-axle Pacejka-lite tyres, friction circle (combined slip),
// longitudinal + lateral load transfer, speed-squared downforce and drag, engine torque curve with 6-speed auto box,
// brake bias with ABS-style limiting, rear-axle handbrake, speed-sensitive lock and a light steering assist.
// Track-local wall constraint (no tunnelling) and circle collisions between cars are kept from v1.
const G = 9.81, RHO = 1.225;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Chassis/aero data per car id (car shapes/specs live in cars.js; this table is physics-only).
// cla: downforce coefficient*area, cda: drag, wf: static front weight fraction, hcg: CG height, drive, bias: front brake share.
export const PHYS = {
  hyper:   { cla: 3.1, cda: 0.95, wf: 0.46, hcg: 0.30, drive: 'rwd', bias: 0.58, wb: 3.0, tw: 1.70, mu: 1.55, B: 11, C: 1.38 },
  vireo:   { cla: 0.45, cda: 0.68, wf: 0.52, hcg: 0.48, drive: 'rwd', bias: 0.64, wb: 2.65, tw: 1.60, mu: 1.30, B: 9, C: 1.32 },
  kestrel: { cla: 1.1, cda: 0.72, wf: 0.42, hcg: 0.40, drive: 'rwd', bias: 0.60, wb: 2.70, tw: 1.66, mu: 1.36, B: 10, C: 1.36 },
  mako:    { cla: 0.35, cda: 0.70, wf: 0.58, hcg: 0.52, drive: 'awd', bias: 0.66, wb: 2.50, tw: 1.56, mu: 1.40, B: 9.5, C: 1.30 },
  atlas:   { cla: 0.25, cda: 0.78, wf: 0.55, hcg: 0.52, drive: 'rwd', bias: 0.66, wb: 2.85, tw: 1.62, mu: 1.24, B: 8.5, C: 1.30 }
};
const DEFAULT_PHYS = PHYS.vireo;
const RATIOS = [3.3, 2.35, 1.8, 1.45, 1.2, 1.0];
const CRR = 0.014;

// Pacejka-lite: normalised lateral force (-1..1) for slip angle a (rad)
function pac(a, B, C) { const x = B * a; return Math.sin(C * Math.atan(x - 0.15 * (x - Math.atan(x)))); }
function peakSlip(B, C) { return Math.tan(Math.PI / (2 * C)) / B * 1.05; }

// race rules set by the game: damage 'off'|'cosmetic'|'realistic', tyre wear 'off'|'normal'|'high'
export const RULES = { damage: 'off', wear: 'off' };
// when to box: worn tyres / heavy damage with 2+ laps to go, or a mandatory stop not yet made (decided on the approach to the pit entry)
export function wantsPit(sim, lapsLeft, mand) { return !sim.finished && !sim.pit && !sim.pitReq && ((lapsLeft >= 2 && (sim.wear > 0.55 || sim.damage > 0.4)) || (mand && sim.stops === 0 && lapsLeft >= 1 && lapsLeft <= 2)); }
const WEAR_RATE = { off: 0, normal: 1 / 620, high: 1 / 250 };
export class CarSim {
  constructor(spec, track, s, l) {
    this.spec = spec; this.track = track;
    const P = this.P = Object.assign({}, DEFAULT_PHYS, PHYS[spec.id] || {});
    this.m = spec.mass || 1300; this.wb = P.wb; this.a = P.wb * (1 - P.wf); this.b = P.wb * P.wf;
    this.Iz = this.m * this.a * this.b * 1.05;
    this.kdf = 0.5 * RHO * P.cla / this.m;
    this.alphaPk = peakSlip(P.B, P.C);
    // engine: first-gear force from spec.accel; power so that drag + rolling balance at spec.top
    this.F1 = this.m * spec.accel * 1.08;
    this.pwr = 1;
    this.Pmax = (0.5 * RHO * P.cda * spec.top ** 2 + CRR * (this.m * G + 0.5 * RHO * P.cla * spec.top ** 2)) * spec.top;
    this.vRed = RATIOS.map(r => spec.top * 1.03 * RATIOS[5] / r);
    const p = track.point(s, l); this.x = p.x; this.z = p.z; this.y = p.y;
    this.h = track.heading(s); this.u = 0; this.v = 0; this.vx = 0; this.vz = 0; this.r = 0;
    this.steer = 0; this.delta = 0; this.input = { steer: 0, throttle: 0, brake: 0, hand: 0 };
    const loc = track.locate(this.x, this.z); this.ti = loc.i; this.s = loc.s; this.l = loc.l;
    let d = this.s - track.startS; if (d > track.L / 2) d -= track.L; if (d < -track.L / 2) d += track.L;
    this.dist = d; this.lap = 0; this.lapTimes = []; this.lapStart = 0; this.finished = false; this.finishTime = 0;
    this.speed = 0; this.fwd = 0; this.lat = 0; this.slip = 0; this.offroad = false; this.hit = 0; this.longAcc = 0; this.latAcc = 0;
    this.damage = 0; this.dmgAero = 0; this.pull = 0; this.wear = 0; this.gripF = 1; this.impacts = 0; this.lastImp = 0; this.impT = -9; this.impSide = 0; this.tNow = 0; this.pit = null; this.pitReq = false; this.stops = 0; this.wallHits = 0;
    this.wheelSpin = 0; this.stuck = 0; this.wrong = 0; this.locked = true; this.gear = 1; this.rpm = 0.15; this.kerb = 0; this.shiftT = 0;
    this.ax = 0; this.ay = 0; this.beta = 0; this.wheelSlipR = 0;
  }
  // AI pace equaliser: blend this car's chassis, tyres and engine (k 0..1) toward a reference car so AI races stay close
  equalise(ref, k) {
    const R = Object.assign({}, DEFAULT_PHYS, PHYS[ref.id] || {}), P = this.P, mix = (a, b) => a + (b - a) * k;
    for (const key in R) if (typeof R[key] === 'number') P[key] = mix(P[key], R[key]);
    if (k >= 0.5) P.drive = R.drive;
    const sp = this.spec = Object.assign({}, this.spec);
    for (const key of ['accel', 'top', 'brake', 'grip', 'steer', 'slide', 'mass']) if (typeof ref[key] === 'number') sp[key] = mix(sp[key] ?? ref[key], ref[key]);
    this.m = sp.mass || 1300; this.wb = P.wb; this.a = P.wb * (1 - P.wf); this.b = P.wb * P.wf;
    this.Iz = this.m * this.a * this.b * 1.05; this.kdf = 0.5 * RHO * P.cla / this.m; this.alphaPk = peakSlip(P.B, P.C);
    this.F1 = this.m * sp.accel * 1.08;
    this.Pmax = (0.5 * RHO * P.cda * sp.top ** 2 + CRR * (this.m * G + 0.5 * RHO * P.cla * sp.top ** 2)) * sp.top;
    this.vRed = RATIOS.map(r => sp.top * 1.03 * RATIOS[5] / r);
  }
  maxSteer(v) { return this.spec.steer * 0.9 / (1 + Math.abs(v) / 17); }
  step(dt, time) {
    const sp = this.spec, P = this.P, inp = this.input, tr = this.track, m = this.m;
    let u = this.u, v = this.v, r = this.r;
    const thr = this.locked ? 0 : clamp(inp.throttle, 0, 1), brk = this.locked ? 1 : clamp(inp.brake, 0, 1), hb = clamp(inp.hand, 0, 1);
    const spd = Math.hypot(u, v);
    // steering: speed-sensitive lock, rate-limited, slip-angle assist + light counter-steer assist
    const realDmg = RULES.damage === 'realistic';
    const target = clamp(inp.steer + (realDmg ? this.pull * 0.22 : 0), -1, 1);
    const rate = 4.5 / (1 + Math.abs(u) / 40);
    this.steer += clamp(target - this.steer, -rate * dt * 2, rate * dt * 2);
    let delta = this.steer * this.maxSteer(u);
    const uA = Math.max(Math.abs(u), 0.5);
    this.beta = Math.atan2(v, uA);
    if (u > 6) {
      const fa = Math.atan2(v + this.a * r, uA), lim = this.alphaPk * 1.0;
      delta = clamp(delta, fa - lim, fa + lim);
      if (Math.abs(this.beta) > 0.05 && hb < 0.5) delta += 0.35 * (this.beta - Math.sign(this.beta) * 0.05);
    }
    this.delta = delta;
    // surface
    const off = this.offroad, surfMu = off ? 0.62 : 1, rr = off ? 0.11 : CRR;
    // loads: static + downforce + longitudinal transfer (from last step's ax)
    const df = this.kdf * m * u * u * (realDmg ? 1 - 0.55 * this.dmgAero : 1);
    const Wt = m * G + df;
    const dFx = m * this.ax * P.hcg / this.wb;
    let Fzf = m * G * this.b / this.wb + df * 0.46 - dFx, Fzr = m * G * this.a / this.wb + df * 0.54 + dFx;
    Fzf = Math.max(Fzf, 0.1 * m * G * 0.5); Fzr = Math.max(Fzr, 0.1 * m * G * 0.5);
    // lateral load transfer -> tyre load sensitivity lowers axle grip
    const latT = clamp(Math.abs(this.ay) * P.hcg / (P.tw * 0.5 * G), 0, 1);
    const lsens = 1 - 0.1 * latT * latT;
    const rearBias = 1.15 - 0.1 * ((sp.slide || 1) - 1);
    this.gripF = (1 - 0.14 * this.wear) * (realDmg ? 1 - 0.08 * this.dmgAero : 1);
    if (RULES.wear !== 'off' && !this.pit) this.wear = Math.min(1, this.wear + dt * WEAR_RATE[RULES.wear] * (0.45 + 5 * (Math.abs(this.beta) + Math.abs(this.delta) * Math.min(1, u / 30)) + 0.8 * (this.wheelSlipR || 0)) * (Math.abs(u) > 3 ? 1 : 0));
    const muF = P.mu * surfMu * lsens * this.gripF, muR = P.mu * rearBias * surfMu * lsens * (1 - 0.65 * hb) * this.gripF;
    // slip angles (low-speed safe)
    const af = Math.atan2(v + this.a * r, uA) - delta * Math.sign(u || 1);
    const ar = Math.atan2(v - this.b * r, uA);
    // cornering stiffness is load-insensitive (peak force scales with load, stiffness mostly does not):
    // keeps the car stable when braking moves weight forward
    const Fzf0 = m * G * this.b / this.wb + df * 0.46, Fzr0 = m * G * this.a / this.wb + df * 0.54;
    const Bf = P.B * Math.pow(Fzf0 / Fzf, 0.85), Br = P.B * Math.pow(Fzr0 / Fzr, 0.85);
    let Fyf = -muF * Fzf * pac(af, Bf, P.C), Fyr = -muR * Fzr * pac(ar, Br, P.C);
    // engine + gearbox (auto)
    const fu = Math.max(0, u);
    let g = this.gear; this.shiftT = Math.max(0, this.shiftT - dt);
    if (this.shiftT <= 0) {
      if (g < 6 && fu > this.vRed[g - 1] * 0.97) { g++; this.shiftT = 0.18; }
      else if (g > 1 && fu < this.vRed[g - 2] * 0.62) { g--; this.shiftT = 0.12; }
    }
    this.gear = g;
    const x = clamp(fu / this.vRed[g - 1], 0, 1.05);
    this.rpm = clamp(0.18 + 0.82 * x, 0.18, 1.02);
    const torque = 0.78 + 0.62 * x - 0.45 * x * x;
    let Fdrive = 0;
    if (thr > 0 && u > -1) Fdrive = thr * Math.min(this.F1 * (0.85 + 0.15 * RATIOS[g - 1] / RATIOS[0]) * torque, this.Pmax * Math.min(1.04, torque + 0.06) / Math.max(fu, 4)) * (this.shiftT > 0.06 ? 0.25 : 1) * this.pwr * (realDmg ? 1 - 0.22 * this.damage : 1);
    if (x > 1.02) Fdrive = 0; // limiter
    // brakes (bias + ABS-style cap at the friction circle) and reverse
    let Fbf = 0, Fbr = 0;
    if (brk > 0) {
      if (u > 0.8 || this.locked) { const Fb = brk * m * sp.brake; Fbf = Fb * P.bias; Fbr = Fb * (1 - P.bias); }
      else if (!this.locked) Fdrive = -brk * m * 4.5 * (u > -11 ? 1 : 0);
    }
    if (hb > 0 && u > 0.5) Fbr += hb * m * 6;
    // friction circle per axle
    const circle = (Fy, Fx, mu, Fz) => { const lim = mu * Fz, tot = Math.hypot(Fx, Fy); return tot > lim ? lim / tot : 1; };
    const sgn = Math.sign(u) || 1;
    let Fxf = -Fbf * sgn, Fxr = -Fbr * sgn;
    if (P.drive === 'awd') { Fxf += Fdrive * 0.4; Fxr += Fdrive * 0.6; } else Fxr += Fdrive;
    // driven-wheel traction: excess drive force spins the rear (reduces lateral grip -> power oversteer)
    const kr = circle(Fyr, Fxr, muR, Fzr), kf = circle(Fyf, Fxf, muF, Fzf);
    this.wheelSlipR = kr < 1 && Fdrive > 0 ? 1 - kr : 0;
    if (kr < 1 && Fxr < 0 && hb < 0.3) { // braking: rear ABS gives lateral grip priority (keeps trail-braking stable)
      const lim = muR * Fzr; Fyr = clamp(Fyr, -lim * 0.98, lim * 0.98); const fxl = Math.sqrt(Math.max(0, lim * lim - Fyr * Fyr)); Fxr = Math.max(Fxr, -fxl);
    } else if (kr < 1) { // driving / handbrake: longitudinal takes priority up to 85-97% of the limit, lateral gets the rest
      const lim = muR * Fzr; const fx = clamp(Fxr, -lim * 0.97, lim * 0.85); const fyl = Math.sqrt(Math.max(0, lim * lim - fx * fx));
      Fxr = fx; Fyr = clamp(Fyr, -fyl, fyl);
    }
    if (kf < 1 && Fxf > 0) { const lim = muF * Fzf; Fyf = clamp(Fyf, -lim * 0.98, lim * 0.98); Fxf = Math.min(Fxf, Math.sqrt(Math.max(0, lim * lim - Fyf * Fyf))); } // AWD front: traction control keeps steering grip
    else if (kf < 1) { const lim = muF * Fzf; const fx = clamp(Fxf, -lim * 0.97, lim * 0.85); const fyl = Math.sqrt(Math.max(0, lim * lim - fx * fx)); Fxf = fx; Fyf = clamp(Fyf, -fyl, fyl); }
    // resistances
    const drag = 0.5 * RHO * P.cda * u * Math.abs(u), roll = rr * Wt * Math.tanh(u * 2);
    const engBrake = thr === 0 && u > 1 ? m * 0.7 * (0.4 + this.rpm) : 0;
    const cd = Math.cos(delta), sd = Math.sin(delta);
    const grade = tr.grade ? tr.grade(this.s) * Math.cos(wrapA(this.h - tr.hd[this.ti])) : 0;
    const Fx = Fxr + Fxf * cd - Fyf * sd - drag - roll - engBrake * Math.sign(u) - m * G * grade;
    const Fy = Fyr + Fyf * cd + Fxf * sd;
    let du = Fx / m + v * r, dv = Fy / m - u * r, dr = (this.a * (Fyf * cd + Fxf * sd) - this.b * Fyr) / this.Iz;
    // stability assist: yaw damping once the body slip passes ~6 deg (off with the handbrake so drifts still work)
    const bx = Math.abs(this.beta) - 0.06;
    if (bx > 0 && hb < 0.3 && u > 8) dr -= r * Math.min(1, bx * 6) * 3.5;
    u += du * dt;
    if (this.locked) { u = 0; v = 0; r = 0; du = 0; dv = 0; dr = 0; }
    // low speed: blend to kinematic steering (tyre model is singular at standstill)
    const blend = clamp((Math.abs(u) - 1.5) / 3, 0, 1);
    const rKin = u * Math.tan(delta) / this.wb;
    v = (v + dv * dt) * blend; r = (r + dr * dt) * blend + rKin * (1 - blend);
    if (Math.abs(u) < 0.05 && thr === 0 && brk > 0) u = 0;
    this.ax = this.ax + (Fx / m - this.ax) * Math.min(1, dt * 12);
    this.ay = this.ay + (Fy / m - this.ay) * Math.min(1, dt * 12);
    this.h += r * dt;
    const ch = Math.cos(this.h), sh = Math.sin(this.h);
    this.vx = u * ch - v * sh; this.vz = u * sh + v * ch;
    this.u = u; this.v = v; this.r = r;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.longAcc = this.ax; this.latAcc = this.ay;
    this.slip = clamp(Math.max(Math.abs(ar), Math.abs(af)) / (this.alphaPk * 2.2) + this.wheelSlipR * 0.8 + (brk > 0.9 && u > 5 && kf < 1 ? 0.3 : 0), 0, 1) * clamp(spd / 8, 0, 1);
    this.constrain(dt, time);
  }
  constrain(dt, time) {
    const tr = this.track;
    const loc = tr.locate(this.x, this.z, this.ti); this.ti = loc.i;
    let lim = tr.wallLimit ? tr.wallLimit(loc.i, Math.sign(loc.l)) : tr.wallL - 1.0; this.hit = Math.max(0, this.hit - dt); this.tNow = time;
    if (this.pit && loc.l > 0 && tr.inPitZone && tr.inPitZone(loc.s)) lim = tr.wallL + 8.3;
    if (Math.abs(loc.l) > lim) {
      const hh = tr.hd[loc.i], rx = -Math.sin(hh), rz = Math.cos(hh), sg = Math.sign(loc.l), push = Math.abs(loc.l) - lim;
      this.x -= rx * sg * push; this.z -= rz * sg * push;
      const vn = this.vx * rx + this.vz * rz;
      if (vn * sg > 0) { const imp = Math.abs(vn); this.vx -= rx * vn * 1.3; this.vz -= rz * vn * 1.3; const f = Math.max(0.6, 1 - imp * 0.02); this.vx *= f; this.vz *= f; this.hit = Math.min(1, imp / 12); if (imp > 3) this.wallHits++; this.impact(imp, sg, time); }
      const dh = wrapA(hh - this.h); if (Math.abs(dh) < 1.2) this.h += dh * Math.min(1, dt * 3);
      this.r *= 0.7;
      const ch = Math.cos(this.h), sh = Math.sin(this.h); this.u = this.vx * ch + this.vz * sh; this.v = (-this.vx * sh + this.vz * ch) * 0.5;
      loc.l = sg * lim;
    }
    let ds = loc.s - this.s; if (ds < -tr.L / 2) ds += tr.L; if (ds > tr.L / 2) ds -= tr.L;
    this.s = loc.s; this.l = loc.l; this.dist += ds;
    this.offroad = !this.pit && Math.abs(loc.l) > tr.W / 2 + 1.5;
    this.kerb = tr.isKerb ? tr.isKerb(loc.i, loc.l) : 0;
    this.y = tr.height(loc.s, loc.l) + (this.kerb ? Math.sin(time * 90) * 0.012 * Math.min(1, this.speed / 10) : 0);
    this.speed = Math.hypot(this.vx, this.vz); this.fwd = this.u; this.lat = this.v;
    this.wheelSpin += this.u * dt / 0.34 * (1 + this.wheelSlipR * 0.6);
    const dh = Math.abs(wrapA(tr.hd[loc.i] - this.h));
    this.wrong = dh > 2.0 && this.speed > 3 ? this.wrong + dt : 0;
    this.stuck = (!this.locked && this.speed < 2 && this.input.throttle > 0.3) ? this.stuck + dt : 0;
    if (!this.finished) {
      const lapNow = Math.floor(this.dist / tr.L);
      if (lapNow > this.lap && this.dist > 0) {
        this.lap = lapNow; this.lapTimes.push(time - this.lapStart); this.lapStart = time;
        if (this.lap >= this.laps) { this.finished = true; this.finishTime = time; }
      }
    }
  }
  // corner speed this car can carry on curvature k (downforce-aware), used by the AI
  impact(imp, side, time) { // side: +1/-1 lateral side of the car that was hit
    if (RULES.damage === 'off' || imp < 3) return;
    const d = Math.min(0.5, (imp - 3) / 24); this.damage = Math.min(1, this.damage + d); this.dmgAero = Math.min(1, this.dmgAero + d * 1.3);
    this.pull = clamp(this.pull + side * d * 0.6, -0.45, 0.45); this.impacts++; this.lastImp = imp; this.impT = time ?? this.tNow; this.impSide = side;
  }
  // pit stop: drive in at the limiter, stop in the box, repair + fresh tyres, drive out. Overrides inputs while active.
  pitUpdate(dt, slot = 0) {
    const tr = this.track, P = tr.pitInfo; if (!P) { this.pitReq = false; return; }
    const rel = s => { let d = this.s - s; if (d > tr.L / 2) d -= tr.L; if (d < -tr.L / 2) d += tr.L; return d; };
    if (!this.pit) { if (this.pitReq && !this.finished) { const a = rel(P.entry); if (a > -140 && a < -60) this.pit = { phase: 'in', t: 0, box: P.box - slot * 11 }; } if (!this.pit) return; }
    const pt = this.pit, u = this.u; let lT, vT;
    if (pt.phase === 'in') { const a = rel(P.entry); lT = a < -12 ? Math.min(tr.wallL - 1.8, this.l + 3) : P.lane; vT = Math.sqrt(P.limit * P.limit + 2 * 13 * Math.max(0, -a - 8)); const b = rel(pt.box); if (b > -40) vT = Math.min(vT, Math.max(0, -b) * 0.55); if (b > -1.2 && Math.abs(u) < 1.2) { pt.phase = 'stop'; pt.t = 2.6 + 4 * (this.wear > 0.02 ? 1 : 0) * 0.5 + this.damage * 7; pt.dur = pt.t; } }
    if (pt.phase === 'stop') { lT = P.lane; vT = 0; pt.t -= dt; this.vx *= 0.9; this.vz *= 0.9; if (pt.t <= 0) { this.wear = 0; this.damage = 0; this.dmgAero = 0; this.pull = 0; this.stops++; this.pitReq = false; pt.phase = 'out'; } }
    if (pt.phase === 'out') { const x = rel(P.exit); lT = x < -10 ? P.lane : tr.wallL - 3; vT = x < 16 ? P.limit : 99; if (x > 30) { this.pit = null; return; } }
    const want = tr.heading(this.s + 7) + Math.atan2(lT - this.l, 9), err = Math.atan2(Math.sin(want - this.h), Math.cos(want - this.h));
    const inp = this.input; inp.steer = clamp(err / Math.max(0.05, this.maxSteer(Math.abs(u))) * 1.1, -1, 1); inp.hand = 0;
    if (u < vT - 0.4) { inp.throttle = clamp((vT - u) * 0.35, 0, 1); inp.brake = 0; } else { inp.throttle = 0; inp.brake = clamp((u - vT) * 0.3, 0, 1); }
    pt.speedLim = u > P.limit + 0.3 ? 'over' : 'ok';
  }
  cornerSpeed(k, muScale) {
    const mu = this.P.mu * muScale * 0.9 * (this.gripF || 1); k = Math.abs(k) + 1e-5; // 0.9: load-sensitivity + front-limited balance
    const den = k - mu * this.kdf; return den <= 0 ? this.spec.top : Math.min(this.spec.top, Math.sqrt(mu * G / den));
  }
  resetToTrack() {
    const tr = this.track, s = this.s; const p = tr.point(s, Math.max(-3, Math.min(3, this.l))); this.x = p.x; this.z = p.z;
    this.h = tr.heading(s); this.vx = this.vz = this.r = this.u = this.v = 0; this.steer = 0; this.stuck = 0; this.wrong = 0; this.gear = 1;
  }
}

// AI driver: pure pursuit on the racing line; target speed from downforce-aware corner speeds + braking look-ahead; overtaking offset.
export class AIDriver {
  constructor(car, skill = 0.95, seed = 1) { this.car = car; this.skill = skill; this.off = 0; this.offT = 0; this.seed = seed; this.t = 0; this.acc = 0; }
  update(dt, cars) {
    const c = this.car, tr = c.track; this.acc += dt; this.t += dt;
    if (this.acc < 1 / 60) return; const DT = this.acc; this.acc = 0;
    const v = Math.max(0, c.u);
    let want = 0;
    for (const o of cars) {
      if (o === c) continue;
      let dd = o.dist - c.dist; if (Math.abs(dd) > tr.L / 2) continue;
      const dl = o.l - c.l;
      if (dd > -3 && dd < 18 && Math.abs(dl) < 3.2) {
        const closing = c.u - o.u;
        if (dd < 7 || closing > 1.5) {
          const room = side => side > 0 ? tr.W / 2 - 1.3 - o.l : o.l + tr.W / 2 - 1.3;
          const side = room(1) > room(-1) ? 1 : -1;
          want = (o.l + side * 3.4) - tr.racing(c.s);
        }
      }
    }
    this.offT += (want - this.offT) * Math.min(1, DT * 1.5); this.off = this.offT;
    const look = 8 + v * 0.38;
    let lT = tr.racing(c.s + look) + this.off; lT = clamp(lT, -tr.W / 2 + 1.2, tr.W / 2 - 1.2);
    const p = tr.point(c.s + look, lT);
    const dx = p.x - c.x, dz = p.z - c.z, alpha = wrapA(Math.atan2(dz, dx) - c.h), Ld = Math.max(1, Math.hypot(dx, dz));
    const delta = Math.atan(2 * Math.sin(alpha) / Ld * c.wb);
    c.input.steer = clamp(delta / c.maxSteer(v), -1, 1);
    // speed target
    const ms = this.skill * 1.02, brakeA = Math.min(c.spec.brake, c.P.mu * G * (1 + c.kdf * v * v / G)) * 0.78;
    let vt = c.spec.top;
    const reach = 25 + v * v / (2 * brakeA) + 15;
    for (let d = 0; d < reach; d += 5) {
      const vc = c.cornerSpeed(tr.curv(c.s + d), ms);
      const allow = Math.sqrt(vc * vc + 2 * brakeA * Math.max(0, d - 5)); if (allow < vt) vt = allow;
    }
    if (c.offroad) vt = Math.min(vt, 25);
    const e = vt - v;
    c.input.throttle = e > 1.5 ? 1 : e > 0 ? 0.3 + e * 0.45 : 0;
    c.input.brake = e < -1.2 ? clamp(-e / 6 + 0.25, 0, 1) : 0;
    if (Math.abs(c.beta) > 0.12) c.input.throttle *= 0.5; // lift when sliding
    c.input.hand = 0;
    if (c.stuck > 2.5 || c.wrong > 1.5) c.resetToTrack();
  }
}

export function collide(cars) {
  const R = 1.15;
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j]; if (Math.abs(a.x - b.x) > 7 || Math.abs(a.z - b.z) > 7) continue;
    let touched = false;
    for (const oa of [-1.2, 1.2]) for (const ob of [-1.2, 1.2]) {
      const ax = a.x + Math.cos(a.h) * oa, az = a.z + Math.sin(a.h) * oa, bx = b.x + Math.cos(b.h) * ob, bz = b.z + Math.sin(b.h) * ob;
      const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
      if (d < 2 * R && d > 1e-4) {
        const nx = dx / d, nz = dz / d, pen = (2 * R - d) / 2;
        a.x -= nx * pen; a.z -= nz * pen; b.x += nx * pen; b.z += nz * pen;
        const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rv < 0) { const jimp = -rv * 0.6; a.vx -= nx * jimp; a.vz -= nz * jimp; b.vx += nx * jimp; b.vz += nz * jimp; a.hit = b.hit = Math.min(1, -rv / 8); touched = true; const side = c => Math.sign(-Math.sin(c.h) * nx + Math.cos(c.h) * nz) || 1; a.impact(-rv * 0.8, side(a)); b.impact(-rv * 0.8, -side(b)); }
      }
    }
    if (touched) for (const c of [a, b]) { const ch = Math.cos(c.h), sh = Math.sin(c.h); c.u = c.vx * ch + c.vz * sh; c.v = -c.vx * sh + c.vz * ch; }
  }
}
