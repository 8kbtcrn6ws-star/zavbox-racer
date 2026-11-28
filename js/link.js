// Phone <-> TV link shared by index.html (host) and phone.html (join).
// Tries a direct PeerJS data channel first; a free public MQTT-over-WSS relay (shiftr.io, port 443) is the fallback,
// for networks that block WebRTC. Both are listened to on the TV, so a phone can use whichever works.
const BROKER = 'wss://public.cloud.shiftr.io', MQ_OPTS = { username: 'public', password: 'public', connectTimeout: 9000, keepalive: 30, reconnectPeriod: 3000, clean: true };
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }] };
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newRoom(n = 6) { const r = crypto.getRandomValues(new Uint8Array(n)); return Array.from(r, x => ABC[x % ABC.length]).join(''); }
export const cleanRoom = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const topic = room => 'zavbox-racer/v3/' + room;
const rid = () => Math.random().toString(36).slice(2, 10);
async function mqttConnect(onStatus) { const mod = await import('mqtt'); const mqtt = mod.default || mod; return mqtt.connect(BROKER, { ...MQ_OPTS, clientId: 'zbr-' + rid() }); }

// TV side. onMsg(id, msg) for every message from a phone; returns { send(id|null, msg), phones(), close() }
export async function host(room, { onMsg, onJoin, onLeave, onStatus = () => {} }) {
  const conns = new Map(), via = new Map(); let peer = null, mq = null, closed = false;
  const T = topic(room);
  const seen = (id, how) => { if (!via.has(id)) { via.set(id, how); onJoin && onJoin(id, how); } };
  const handle = (id, m, how) => { if (!m || typeof m !== 'object' || closed) return; seen(id, how); if (m.t === 'bye') { via.delete(id); conns.delete(id); onLeave && onLeave(id); return; } onMsg(id, m); };
  // relay (always on, cheap)
  mqttConnect().then(c => { mq = c; window.__linkMq = c;
    c.on('connect', () => { c.subscribe(T + '/ph/+', { qos: 0 }); onStatus('relay'); });
    c.on('message', (tp, buf) => { const id = tp.split('/').pop(); let m; try { m = JSON.parse(buf.toString()); } catch { return; } handle(id, m, 'relay'); });
    c.on('error', () => onStatus('relay-error'));
  }).catch(() => onStatus('relay-error'));
  // direct (PeerJS)
  import('peerjs').then(({ Peer }) => { if (closed) return; peer = new Peer('zbracer-' + room, { debug: 0, config: ICE }); window.__peerTV = peer;
    peer.on('open', () => onStatus('direct'));
    peer.on('error', () => onStatus('direct-error'));
    peer.on('connection', conn => { let id = null;
      conn.on('data', d => { if (d && d.id) { id = d.id; conns.set(id, conn); } if (id) handle(id, d, 'direct'); });
      conn.on('close', () => { if (id && via.get(id) === 'direct') { via.delete(id); conns.delete(id); onLeave && onLeave(id); } });
    });
  }).catch(() => onStatus('direct-error'));
  return {
    room,
    send(id, msg) { const s = JSON.stringify(msg);
      const targets = id ? [id] : [...via.keys()];
      for (const t of targets) { const c = conns.get(t); if (c && c.open && via.get(t) === 'direct') c.send(msg); else if (mq && mq.connected) mq.publish(T + '/tv/' + t, s); } },
    phones: () => [...via.entries()],
    close() { closed = true; try { peer && peer.destroy(); } catch {} try { mq && mq.end(true); } catch {} }
  };
}

// Phone side. Tries PeerJS for up to `directMs`, then the relay. onMsg(msg) for messages from the TV.
export async function join(room, { onMsg, onStatus = () => {}, directMs = 5000, forceRelay = false }) {
  const id = rid(), T = topic(room); let mode = '', peer = null, conn = null, mq = null;
  const api = { id, get mode() { return mode; }, send() {}, close() {} };
  const useRelay = async () => {
    if (mode) return; mode = 'relay-pending'; onStatus('Connecting via relay…');
    try { if (peer) peer.destroy(); } catch {}
    mq = await mqttConnect(); window.__linkMq = mq;
    mq.on('message', (tp, buf) => { try { onMsg(JSON.parse(buf.toString())); } catch {} });
    mq.on('error', () => onStatus('Relay error, retrying…'));
    await new Promise(res => mq.on('connect', () => { mq.subscribe(T + '/tv/' + id, { qos: 0 }); mode = 'relay'; api.send = m => mq.connected && mq.publish(T + '/ph/' + id, JSON.stringify({ ...m, id })); api.send({ t: 'hello' }); onStatus('Connected to the TV (relay) · room ' + room); res(); }));
  };
  api.close = () => { try { api.send({ t: 'bye' }); } catch {} try { peer && peer.destroy(); } catch {} try { mq && mq.end(); } catch {} };
  if (forceRelay) { await useRelay(); return api; }
  const timer = setTimeout(() => { if (!mode) useRelay(); }, directMs);
  try {
    const { Peer } = await import('peerjs');
    peer = new Peer({ debug: 0, config: ICE }); window.__peerPh = peer; onStatus('Connecting…');
    peer.on('error', () => { if (!mode) { clearTimeout(timer); useRelay(); } });
    peer.on('open', () => { if (mode) return; conn = peer.connect('zbracer-' + room, { reliable: true, serialization: 'json' }); window.__conn = conn;
      conn.on('open', () => { if (mode) { conn.close(); return; } clearTimeout(timer); mode = 'direct'; api.send = m => conn.open && conn.send({ ...m, id }); api.send({ t: 'hello' }); onStatus('Connected to the TV · room ' + room); });
      conn.on('data', d => onMsg(d));
      conn.on('close', () => { if (mode === 'direct') onStatus('Disconnected. Rescan the QR code.'); });
    });
  } catch { clearTimeout(timer); useRelay(); }
  return api;
}
