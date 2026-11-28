// Optional phone controllers: TV side. One room per session; phones join by QR or by typing the code.
// Transport (direct PeerJS, or the free MQTT relay as fallback) lives in link.js. Only tiny JSON packets are sent.
import { host, newRoom } from './link.js';
let link = null, code = '', order = [], qrSvg = '', url = '';
const subs = new Set();
export const phoneOrder = () => order.slice();
export const onPhone = fn => { subs.add(fn); return () => subs.delete(fn); };
export const sendPhone = (id, msg) => link && link.send(id, msg);
export const roomInfo = () => ({ code, url, qrSvg });
export async function ensureLink(input, setStatus = () => {}) {
  if (link) return link;
  const qrMod = await import('qrcode-generator'); const qrcode = qrMod.default || qrMod;
  code = newRoom(); url = new URL('phone.html?room=' + code, location.href).href;
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make(); qrSvg = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  window.__racer && (window.__racer.room = code, window.__racer.roomUrl = url);
  link = await host(code, {
    onStatus: s => setStatus(s),
    onJoin: (id, how) => { order.push(id); window.__racer && (window.__racer.phone = 'connected', window.__racer.phoneVia = how); link.send(id, { t: 'welcome', slot: order.indexOf(id) + 1, game: 'Zavbox Racer' }); subs.forEach(f => f(id, { t: 'join', how })); },
    onLeave: id => { order = order.filter(x => x !== id); if (!order.length && window.__racer) window.__racer.phone = 'closed'; subs.forEach(f => f(id, { t: 'leave' })); },
    onMsg: (id, d) => {
      if (d.t === 'in') { if (id === order[0]) input.setPhone({ st: +d.st || 0, th: +d.th || 0, br: +d.br || 0, hb: +d.hb || 0 }); }
      else if (d.t === 'btn') input.phoneButton(String(d.b));
      subs.forEach(f => f(id, d));
    }
  });
  window.__link = link;
  return link;
}
export async function openPhoneLink(input, qrEl, statusEl) {
  const set = t => { statusEl.textContent = t; statusEl.dataset.last = t; };
  const msg = s => s === 'relay' || s === 'direct' ? set('Room ' + code + ' · scan the code, or open phone.html and type ' + code + '.') : null;
  if (link) { qrEl.innerHTML = qrSvg; set(order.length ? 'Phone connected (room ' + code + ').' : 'Room ' + code + ' · scan the code with your phone.'); return; }
  set('Starting the phone link…');
  await ensureLink(input, msg);
  qrEl.innerHTML = qrSvg; set('Room ' + code + ' · connecting…');
  onPhone((id, d) => { if (d.t === 'join') set('Phone connected (room ' + code + '). You can close this.'); if (d.t === 'leave') set('Phone disconnected. Scan again to reconnect.'); });
}
