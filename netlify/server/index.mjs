// Server permainan Cabo untuk Netlify Server (WebSocket). Di luar Netlify juga jalan: npm start
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { getStore } from '@netlify/blobs';
import { onShutdown } from '@netlify/server';
import * as G from '../../public/engine.js';

// Satu instance saja, supaya semua pemain satu ruang bertemu di memori yang sama.
export const config = { region: 'fra', size: 'small', scale: { max: 1 } };

const IDLE = (Number(process.env.IDLE_MINUTES) || 15) * 60000, KEEP = 24 * 3600000, ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const rooms = new Map(), loading = new Map();
const mem = new Map(), store = (() => { try { return getStore({ name: 'cabo-rooms', consistency: 'strong' }); } catch { return null; } })();
const disk = {
  get: async k => { try { return store ? await store.get(k, { type: 'json' }) : mem.get(k); } catch (e) { console.error('gagal membaca ruang', e.message); return null; } },
  set: async (k, v) => { try { store ? await store.setJSON(k, v) : mem.set(k, structuredClone(v)); } catch (e) { console.error('gagal menyimpan ruang', e.message); } },
  del: async k => { try { store ? await store.delete(k) : mem.delete(k); } catch {} },
};

const wrap = S => ({ S, socks: new Map(), timer: null, saver: null, paused: Date.now(), last: Date.now() });
async function find(code) {
  if (rooms.has(code)) return rooms.get(code);
  if (!loading.has(code)) loading.set(code, (async () => {
    const d = await disk.get(code); if (!d) return null; if (Date.now() - d.at > KEEP) { disk.del(code); return null; }
    const R = wrap(d.S); R.paused = d.at; d.S.P.forEach(p => { if (!p.bot) p.on = false; }); rooms.set(code, R); return R;
  })().finally(() => loading.delete(code)));
  return loading.get(code);
}
const save = R => { clearTimeout(R.saver); R.saver = null; return disk.set(R.S.code, { at: R.paused || Date.now(), S: R.S }); };
function changed(R) {
  const now = Date.now(); R.S.now = now;
  for (const [tok, ws] of R.socks) { const p = R.S.P.findIndex(x => x.tok === tok); if (p < 0) { ws.close(4003, 'keluar'); R.socks.delete(tok); } else send(ws, { t: 'view', v: G.view(R.S, p, now) }); }
  clearTimeout(R.timer); R.timer = null; const due = R.paused ? null : G.nextDue(R.S);
  if (due != null) R.timer = setTimeout(() => { try { G.tick(R.S, Date.now()); } catch (e) { console.error('kesalahan permainan', e); R.S.due = Date.now() + 5000; } changed(R); }, Math.max(15, due - now));
  R.saver ??= setTimeout(() => save(R), 2500);
}
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
const drop = R => { clearTimeout(R.timer); clearTimeout(R.saver); rooms.delete(R.S.code); disk.del(R.S.code); };
function pause(R) { if (!R.paused) R.paused = Date.now(); clearTimeout(R.timer); R.timer = null; save(R); }

function enter(ws, R, tok) {
  const old = R.socks.get(tok); if (old && old !== ws) { old.room = null; old.close(4001, 'dibuka di tempat lain'); }
  ws.room = R; ws.tok = tok; R.socks.set(tok, ws); R.last = Date.now();
  if (R.paused) { G.shift(R.S, Date.now() - R.paused); R.paused = 0; }
  R.S.now = Date.now(); const p = R.S.P.findIndex(x => x.tok === tok); R.S.P[p].on = false; G.setOn(R.S, p, true); changed(R);
}
function exit(ws) {
  const R = ws.room; if (!R || R.socks.get(ws.tok) !== ws) return; ws.room = null; R.socks.delete(ws.tok);
  R.S.now = Date.now(); if (!R.socks.size) { R.S.P.forEach(p => { if (!p.bot) p.on = false; }); return pause(R); }
  G.setOn(R.S, R.S.P.findIndex(x => x.tok === ws.tok), false); changed(R);
}
async function onMessage(ws, m) {
  if (m.t === 'ping') return send(ws, { t: 'pong' });
  if (m.t === 'create' || m.t === 'join') {
    if (ws.room || ws.busy) return; const tok = String(m.tok || ''); if (!/^[\w-]{16,64}$/.test(tok)) return send(ws, { t: 'err', m: 'Permintaan tidak sah' });
    ws.busy = true;
    try {
      let R;
      if (m.t === 'create') {
        if (rooms.size >= 200) return send(ws, { t: 'err', m: 'Server sedang penuh, coba lagi nanti' });
        let code; do code = Array.from({ length: 5 }, () => ABC[randomInt(ABC.length)]).join(''); while (await find(code));
        R = wrap(G.newRoom(code)); rooms.set(code, R);
      } else R = await find(String(m.code || '').toUpperCase().slice(0, 8));
      if (ws.readyState !== 1) return;
      if (!R) return send(ws, { t: 'err', gone: 1, m: 'Ruang tidak ditemukan. Periksa lagi kodenya' });
      if (!R.S.P.some(p => p.tok === tok)) {
        if (R.S.phase !== 'lobby') return send(ws, { t: 'err', gone: 1, m: 'Permainan di ruang ini sudah dimulai' });
        if (G.addPlayer(R.S, m.name, tok) < 0) return send(ws, { t: 'err', gone: 1, m: 'Ruang sudah penuh, maksimal 6 pemain' });
      }
      enter(ws, R, tok);
    } finally { ws.busy = false; }
    return;
  }
  const R = ws.room; if (!R) return; const p = R.S.P.findIndex(x => x.tok === ws.tok); if (p < 0) return;
  if (m.t === 'leave') {
    ws.room = null; R.socks.delete(ws.tok); R.S.now = Date.now(); G.leave(R.S, p); send(ws, { t: 'bye' });
    if (!G.humans(R.S).length) return drop(R); return R.socks.size ? changed(R) : pause(R);
  }
  G.tick(R.S, Date.now()); if (G.act(R.S, p, m, Date.now())) R.last = Date.now(); changed(R);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer(async (req, res) => { // di Netlify, berkas public/ dilayani CDN; ini hanya untuk npm start
  const u = new URL(req.url, 'http://x').pathname; if (u === '/api/health') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ ok: true, rooms: rooms.size })); }
  const f = u === '/' ? '/index.html' : u;
  try { if (!/^\/[\w-]+\.\w+$/.test(f)) throw 0; const b = await readFile(path.join(process.cwd(), 'public', f)); res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); res.end(b); }
  catch { res.statusCode = 404; res.end('Tidak ditemukan'); }
});
const wss = new WebSocketServer({ server, path: '/api/ws', maxPayload: 2048 });
wss.on('connection', ws => {
  ws.alive = true; ws.quota = 40; ws.room = null; ws.on('pong', () => ws.alive = true); ws.on('error', () => {}); ws.on('close', () => exit(ws));
  ws.on('message', async d => {
    ws.alive = true; if (--ws.quota < 0) return ws.close(4008, 'terlalu cepat');
    let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return;
    try { await onMessage(ws, m); } catch (e) { console.error('kesalahan aksi', e); }
  });
});
setInterval(() => { for (const ws of wss.clients) ws.quota = Math.min(40, ws.quota + 10); }, 1000).unref();
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  for (const [code, R] of rooms) { // ruang yang diam diputus supaya server bisa tidur dan hemat kredit
    if (R.socks.size && Date.now() - R.last > IDLE) for (const ws of R.socks.values()) ws.close(4000, 'diam terlalu lama');
    else if (!R.socks.size && Date.now() - R.paused > 600000) { save(R); rooms.delete(code); }
  }
}, 25000).unref();
const stop = async () => { await Promise.all([...rooms.values()].map(save)); for (const c of wss.clients) c.close(1012, 'Server dimulai ulang'); };
try { onShutdown(stop); } catch {}
server.listen(process.env.PORT || 3000);
