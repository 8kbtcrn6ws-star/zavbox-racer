// Unified input: keyboard, Gamepad API (standard mapping: Xbox + PlayStation), optional phone controller.
const DZ = 0.14;
const dz = v => Math.abs(v) < DZ ? 0 : (v - Math.sign(v) * DZ) / (1 - DZ);

export class Input {
  constructor() {
    this.keys = new Set(); this.events = []; this.prev = {}; this.repeat = {}; this.device = 'keyboard';
    this.axes = { steer: 0, throttle: 0, brake: 0, hand: 0 };
    this.phone = null; this.phoneAt = 0; this.padName = '';
    const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Enter: 'ok', NumpadEnter: 'ok', Escape: 'pause', Backspace: 'back', KeyC: 'camera', KeyP: 'pit', KeyR: 'reset', KeyM: 'mute', KeyF: 'fps' };
    addEventListener('keydown', e => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.keys.add(e.code); this.device = 'keyboard';
      const ev = map[e.code]; if (ev && (!e.repeat || ['up', 'down', 'left', 'right'].includes(ev))) this.events.push(ev);
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }
  setPhone(state) { this.phone = state; this.phoneAt = performance.now(); this.device = 'phone'; }
  phoneButton(b) { const m = { up: 'up', down: 'down', left: 'left', right: 'right', a: 'ok', b: 'back', start: 'pause', y: 'camera', reset: 'reset', pit: 'pit' }; if (m[b]) this.events.push(m[b]); this.device = 'phone'; }
  poll(dt) {
    const k = this.keys, has = c => k.has(c);
    let steer = (has('ArrowRight') || has('KeyD') ? 1 : 0) - (has('ArrowLeft') || has('KeyA') ? 1 : 0);
    let throttle = has('ArrowUp') || has('KeyW') ? 1 : 0, brake = has('ArrowDown') || has('KeyS') ? 1 : 0, hand = has('Space') ? 1 : 0;
    const pads = (navigator.getGamepads ? navigator.getGamepads() : []) || [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const b = i => (p.buttons[i] ? (typeof p.buttons[i] === 'object' ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : p.buttons[i]) : 0);
      const pressed = i => b(i) > 0.5;
      const sx = dz(p.axes[0] || 0), sy = dz(p.axes[1] || 0);
      const st = sx + (pressed(15) ? 1 : 0) - (pressed(14) ? 1 : 0);
      const rt = b(7), lt = b(6);
      if (Math.abs(st) > 0.01 || rt > 0.05 || lt > 0.05 || p.buttons.some(x => x && x.pressed)) { this.device = 'gamepad'; this.padName = p.id; }
      if (Math.abs(st) > Math.abs(steer)) steer = st;
      throttle = Math.max(throttle, rt, pressed(0) ? 1 : 0); brake = Math.max(brake, lt, pressed(2) ? 1 : 0); hand = Math.max(hand, pressed(5) || pressed(1) ? 1 : 0);
      // edge-triggered menu events
      const id = p.index, prev = this.prev[id] || {}, now = {};
      const edge = (name, on) => { now[name] = on; if (on && !prev[name]) { this.events.push(name.replace(/\d$/, '')); this.repeat[id + name] = 0.42; } else if (on && ['up', 'down', 'left', 'right'].includes(name)) { this.repeat[id + name] -= dt; if (this.repeat[id + name] <= 0) { this.events.push(name); this.repeat[id + name] = 0.12; } } };
      edge('ok', pressed(0)); edge('back', pressed(1)); edge('pause', pressed(9)); edge('camera', pressed(3)); edge('pit', pressed(4)); edge('reset', pressed(8));
      edge('up', pressed(12) || sy < -0.6); edge('down', pressed(13) || sy > 0.6); edge('left', pressed(14) || sx < -0.6); edge('right', pressed(15) || sx > 0.6);
      this.prev[id] = now;
    }
    if (this.phone && performance.now() - this.phoneAt < 1200) {
      const ph = this.phone;
      if (Math.abs(ph.st) > Math.abs(steer)) steer = ph.st;
      throttle = Math.max(throttle, ph.th || 0); brake = Math.max(brake, ph.br || 0); hand = Math.max(hand, ph.hb || 0);
    }
    this.axes = { steer: Math.max(-1, Math.min(1, steer)), throttle, brake, hand };
    const ev = this.events; this.events = []; return ev;
  }
}
