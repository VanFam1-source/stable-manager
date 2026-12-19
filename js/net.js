// How the phones reach the TV on a static site with no server of ours: WebRTC data channels,
// set up through PeerJS's free public broker (it only introduces the two browsers; the race
// traffic then goes phone to TV directly, usually over the home Wi-Fi).
//
// Two transports with the same shape:
//   peer   (default) PeerJS. ?peer=host:port points at another PeerJS server (tests run one locally).
//   local  (?net=local) BroadcastChannel between tabs of one browser: for tests and for trying it
//          on one computer with the TV and "phones" in separate tabs.
//
// Host:  const room = await hostRoom(code, { open(conn), data(conn, msg), close(conn) })
//        conn = { id, send(msg) };  room.close()
// Guest: const link = await joinRoom(code, { data(msg), close() });  link.send(msg); link.close()
// Messages are plain JSON objects.

const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
export const transport = () => (params.get('net') === 'local' ? 'local' : 'peer');
const PREFIX = 'stable-manager-rn-';

let peerLib = null;
function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  peerLib ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = new URL('../vendor/peerjs/peerjs.min.js', import.meta.url).href;
    s.onload = () => (window.Peer ? ok(window.Peer) : fail(new Error('PeerJS did not load')));
    s.onerror = () => fail(new Error('PeerJS did not load'));
    document.head.appendChild(s);
  });
  return peerLib;
}
function peerOptions() {
  const o = { debug: 0 };
  const at = params.get('peer');
  if (at) { const [host, port] = at.split(':'); Object.assign(o, { host, port: Number(port) || 9000, path: '/', secure: false }); }
  return o;
}

export class NetError extends Error {}

export async function hostRoom(code, on) {
  return transport() === 'local' ? hostLocal(code, on) : hostPeer(code, on);
}
export async function joinRoom(code, on) {
  return transport() === 'local' ? joinLocal(code, on) : joinPeer(code, on);
}

// ---------- PeerJS ----------
async function hostPeer(code, on) {
  const Peer = await loadPeer();
  const peer = new Peer(PREFIX + code, peerOptions());
  await new Promise((ok, fail) => {
    peer.once('open', ok);
    peer.once('error', (e) => fail(new NetError(e.type === 'unavailable-id' ? 'taken' : `Could not open the room (${e.type || e.message})`)));
  });
  let n = 0;
  peer.on('connection', (dc) => {
    const conn = { id: `c${++n}`, send: (m) => { if (dc.open) dc.send(m); } };
    dc.on('open', () => on.open && on.open(conn));
    dc.on('data', (m) => on.data && on.data(conn, m));
    dc.on('close', () => on.close && on.close(conn));
    dc.on('error', () => on.close && on.close(conn));
  });
  // The broker connection can drop (sleeping TV, Wi-Fi blip); open connections keep working, but
  // new phones can't find the room until it's back.
  peer.on('disconnected', () => { setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500); });
  peer.on('error', (e) => console.warn('room error', e.type || e));
  return { code, close: () => peer.destroy() };
}

async function joinPeer(code, on) {
  const Peer = await loadPeer();
  const peer = new Peer(undefined, peerOptions());
  await new Promise((ok, fail) => { peer.once('open', ok); peer.once('error', (e) => fail(new NetError(`No connection to the race server (${e.type || e.message})`))); });
  const dc = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
  await new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new NetError(`No room ${code} found. Check the code on the TV.`)), 12000);
    dc.on('open', () => { clearTimeout(t); ok(); });
    peer.once('error', (e) => { clearTimeout(t); fail(new NetError(e.type === 'peer-unavailable' ? `No room ${code} found. Check the code on the TV.` : `Could not connect (${e.type || e.message})`)); });
  });
  let closed = false;
  const bye = () => { if (!closed) { closed = true; on.close && on.close(); } };
  dc.on('data', (m) => on.data && on.data(m));
  dc.on('close', bye); dc.on('error', bye);
  return { send: (m) => { if (dc.open) dc.send(m); }, close: () => { closed = true; peer.destroy(); } };
}

// ---------- BroadcastChannel (one browser) ----------
function hostLocal(code, on) {
  const ch = new BroadcastChannel(PREFIX + code);
  const conns = new Map();
  ch.onmessage = ({ data }) => {
    if (data.to !== 'host') return;
    let conn = conns.get(data.from);
    if (data.kind === 'hello') {
      if (!conn) { conn = { id: data.from, send: (m) => ch.postMessage({ to: data.from, kind: 'msg', m }) }; conns.set(data.from, conn); }
      ch.postMessage({ to: data.from, kind: 'welcome' });
      on.open && on.open(conn);
    } else if (data.kind === 'bye' && conn) { conns.delete(data.from); on.close && on.close(conn); }
    else if (data.kind === 'msg' && conn) on.data && on.data(conn, data.m);
  };
  return Promise.resolve({ code, close: () => ch.close() });
}

function joinLocal(code, on) {
  const ch = new BroadcastChannel(PREFIX + code);
  const me = `g${Math.random().toString(36).slice(2, 9)}`;
  return new Promise((ok, fail) => {
    const t = setTimeout(() => { ch.close(); fail(new NetError(`No room ${code} found. Check the code on the TV.`)); }, 4000);
    ch.onmessage = ({ data }) => {
      if (data.to !== me) return;
      if (data.kind === 'welcome') {
        clearTimeout(t);
        let open = true;
        const close = () => { if (!open) return; open = false; ch.postMessage({ to: 'host', from: me, kind: 'bye' }); ch.close(); };
        window.addEventListener('pagehide', close);
        ok({ send: (m) => { if (open) ch.postMessage({ to: 'host', from: me, kind: 'msg', m }); }, close });
      } else if (data.kind === 'msg') on.data && on.data(data.m);
    };
    ch.postMessage({ to: 'host', from: me, kind: 'hello' });
  });
}
