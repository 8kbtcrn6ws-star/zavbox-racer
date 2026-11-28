// WebAudio engine/tyre/impact sounds from oscillators and noise. No sound files.
export class Sound {
  constructor() { this.ctx = null; this.muted = localStorage.getItem('zbr.sound') === 'off'; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const c = this.ctx; this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.5; this.master.connect(c.destination);
    this.eg = c.createGain(); this.eg.gain.value = 0;
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 900; this.lp.Q.value = 3;
    this.o1 = c.createOscillator(); this.o1.type = 'sawtooth'; this.o2 = c.createOscillator(); this.o2.type = 'square';
    const g2 = c.createGain(); g2.gain.value = 0.35; this.o1.connect(this.lp); this.o2.connect(g2); g2.connect(this.lp); this.lp.connect(this.eg); this.eg.connect(this.master);
    this.o1.start(); this.o2.start();
    const buf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = c.createBufferSource(); this.noise.buffer = buf; this.noise.loop = true;
    this.bp = c.createBiquadFilter(); this.bp.type = 'bandpass'; this.bp.frequency.value = 1800; this.bp.Q.value = 6;
    this.sg = c.createGain(); this.sg.gain.value = 0; this.noise.connect(this.bp); this.bp.connect(this.sg); this.sg.connect(this.master); this.noise.start();
  }
  setMuted(m) { this.muted = m; localStorage.setItem('zbr.sound', m ? 'off' : 'on'); if (this.master) this.master.gain.value = m ? 0 : 0.5; }
  engine(on, speed, top, throttle, slip, simRpm, simGear, kerb = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    let g = simGear || 1, rpm = simRpm;
    if (rpm === undefined) { const ratios = [0, 0.22, 0.38, 0.54, 0.7, 0.85, 1.01]; g = 1; while (g < 6 && speed / top > ratios[g]) g++; const lo = ratios[g - 1], hi = ratios[g]; rpm = 0.25 + 0.75 * Math.min(1, (speed / top - lo) / (hi - lo + 1e-6)); }
    if (!this.rb) { const c = this.ctx; this.rb = c.createOscillator(); this.rb.type = 'square'; this.rb.frequency.value = 38; this.rg = c.createGain(); this.rg.gain.value = 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; this.rb.connect(lp); lp.connect(this.rg); this.rg.connect(this.master); this.rb.start(); }
    this.rb.frequency.setTargetAtTime(20 + speed * 1.2, t, 0.05); this.rg.gain.setTargetAtTime(on && kerb ? Math.min(0.22, speed / 120) : 0, t, 0.03);
    const f = 48 + rpm * 150; this.gear = g; this.rpm = rpm;
    this.o1.frequency.setTargetAtTime(f, t, 0.05); this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.lp.frequency.setTargetAtTime(500 + throttle * 1400 + rpm * 600, t, 0.08);
    this.eg.gain.setTargetAtTime(on ? 0.12 + throttle * 0.14 : 0, t, 0.1);
    this.sg.gain.setTargetAtTime(on ? Math.max(0, slip - 0.25) * 0.25 * Math.min(1, speed / 15) : 0, t, 0.05);
  }
  beep(freq = 660, dur = 0.18, vol = 0.25) {
    if (!this.ctx) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = freq;
    g.gain.value = vol; g.gain.setTargetAtTime(0, c.currentTime + dur * 0.6, 0.04); o.connect(g); g.connect(this.master); o.start(); o.stop(c.currentTime + dur + 0.2);
  }
  thump(v) { if (!this.ctx || v < 0.15) return; this.beep(70 + Math.random() * 30, 0.12, Math.min(0.5, v * 0.5)); }
  click() { this.beep(1200, 0.04, 0.08); }
}
