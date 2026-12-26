import * as G from './engine.js';
const $ = i => document.getElementById(i), lab = G.lab, num = n => String(n).replace('-', '−');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LS = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
let V = null, vAt = 0, sel = null, net = null, tT = 0;

/* gambar */
const hat='<svg viewBox="0 0 40 36"><path d="M8 28C2 20 2 12 5 8c5 1 8 5 9 9 0-7 2-12 6-15 4 3 6 8 6 15 1-4 4-8 9-9 3 4 3 12-3 20z" fill="#7a3fa0"/><path d="M20 2c4 3 6 8 6 15l-2 11h-8l-2-11c0-7 2-12 6-15z" fill="#ffc83d"/><rect x="7" y="27" width="26" height="6" rx="3" fill="#c9202f"/><g fill="#c9202f"><circle cx="5" cy="8" r="3"/><circle cx="35" cy="8" r="3"/><circle cx="20" cy="3" r="3"/></g></svg>';
const MV='<svg class="mv" viewBox="0 0 20 20" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h13l-4-4M17 13H4l4 4"/></svg>';
const face=c=>{const s=['♠','♥','♦','♣'][c.s]+'\uFE0E';return c.r?`<i>${c.r===1?'A':lab(c.r)}</i>${c.r===1?'<em>−1</em>':''}<u>${s}</u>`:`<i>★</i><em>−2</em><u>${hat}</u>`};
const isRed = c => c.r && (c.s === 1 || c.s === 2);
const SK = ['#f0c39a', '#e2a06f', '#f0b98d', '#b9744a', '#d99566', '#c98556'], SH = ['#8a4fb5', '#2e9ec4', '#e8452f', '#f2a81d', '#e0689a', '#4b62c9'];
const head = p => `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="${SH[p]}"/><path d="M6 40c1-9 7-12 14-12s13 3 14 12z" fill="#fff4e2"/>${p === 2 || p === 4 ? '<path d="M8 33c-1-18 2-26 12-26s13 8 12 26z" fill="#2a1620"/>' : ''}<ellipse cx="20" cy="20" rx="9" ry="10.5" fill="${SK[p]}"/>${p === 1 || p === 5 ? '<path d="M10 18c0-9 5-12 11-12 5 0 10 3 9 12-3-1-4-4-5-6-4 3-10 3-15 6z" fill="#231a2b"/>' : p === 3 ? '<path d="M9 15c1-8 6-10 11-10s10 2 11 10z" fill="#1d2f63"/><path d="M8 14h27v3H8z" fill="#ffc83d"/>' : '<path d="M10 20c0-8 4-12 10-12s10 4 10 12c-3-2-5-5-6-8-3 4-8 6-14 8z" fill="#2a1620"/>'}<circle cx="16.500" cy="20.500" r="1.400" fill="#231a2b"/><circle cx="23.500" cy="20.500" r="1.400" fill="#231a2b"/><path d="M16.500 25q3.500 3 7 0" fill="none" stroke="#231a2b" stroke-width="1.500" stroke-linecap="round"/></svg>`;

/* nama: diri sendiri selalu disebut "kamu" */
const nm = p => p === V.me ? 'kamu' : esc(V.P[p]?.name ?? '');
const cap = s => s[0].toUpperCase() + s.slice(1);
const line = t => { const s = esc(t).replace(/\{(\d)\}/g, (_, p) => nm(+p)).replace(/kamu mengintip kartu ke-(\d) miliknya/, 'kamu mengintip kartumu yang ke-$1').replace(/kamu menukar kartu ke-(\d) miliknya/, 'kamu menukar kartumu yang ke-$1').replace(/\. kamu/, '. Kamu'); return s.startsWith('kamu') ? cap(s) : s; };

/* apa yang boleh diketuk */
function can(o, i) {
  const mine = o === V.me, act = V.act === V.me;
  switch (V.phase) {
    case 'peek': return mine && !V.P[o].ready && V.peeked < 2 && !('r' in V.P[o].hand[i]);
    case 'drawn': case 'taken': case 'give': return act && mine;
    case 'tempel': return V.el && o !== V.caller;
    case 'power': return act && (V.k === 'peek' ? mine : V.k === 'swap' ? (sel == null ? mine : !mine && o !== V.caller) : !mine && o !== V.caller);
    case 'view': return act && V.k === 'king' && mine;
  }
  return false;
}
function tap(o, i) {
  const p = V.phase;
  if (p === 'peek') send({ t: 'peek', i }); else if (p === 'drawn' || p === 'taken' || p === 'view') send({ t: 'swap', i });
  else if (p === 'give') send({ t: 'give', i }); else if (p === 'tempel') send({ t: 'tempel', o, i });
  else if (V.k === 'swap') { if (sel == null) { sel = i; render(); } else { const m = { t: 'pick', i: sel, o, j: i }; sel = null; send(m); } } else send({ t: 'pick', o, i });
}
const DO = { peek: 'intip', spy: 'intip lawan', swap: 'tukar', king: 'lihat lawan' };
function prompt() { // [pesan, tombol]
  const me = V.act === V.me, w = V.act >= 0 ? nm(V.act) : '', has = V.P[V.me].hand.some(Boolean), last = V.log.length ? line(V.log.at(-1)) : '';
  switch (V.phase) {
    case 'peek': return V.P[V.me].ready ? ['Menunggu pemain lain selesai mengintip', []] : V.peeked < 2 ? [V.peeked ? 'Pilih satu kartu lagi untuk diintip' : 'Ketuk 2 kartumu untuk diintip', []] : ['Hafalkan nilai dan letaknya', [['ready', 'Sudah hafal']]];
    case 'turn': return !me ? [`Giliran ${w}`, []] : [(V.caller < 0 ? 'Giliranmu' : 'Giliran terakhirmu') + ': ambil dari dek atau buangan', V.caller < 0 ? [['cabo', 'Cabo!']] : []];
    case 'drawn': { if (!me) return [`${w} mengambil dari dek`, []]; const k = G.pow(V.drawn); return [`Dapat ${lab(V.drawn.r)}. ${has ? 'Ketuk kartumu untuk menukar, atau buang' : ''}`, k ? [['use', 'Buang dan ' + DO[k]], ['toss', 'Buang saja', 1]] : [['toss', 'Buang']]]; }
    case 'taken': return me ? ['Pilih kartumu yang mau diganti', [['cancel', 'Batal', 1]]] : [last, []];
    case 'tempel': { const L = lab(V.top.r); if (V.caller === V.me) return ['Kartumu terkunci. Menunggu yang lain menempel', []]; if (!V.el) return [`${cap(nm(V.owner))} mendapat kesempatan menempel giliran ini`, []]; return [`Ada kartu ${L}! Ketuk kartu ${L} milik siapa pun untuk menempel`, V.skipped ? [] : [['skip', 'Lanjut', 1]]]; }
    case 'give': return me ? [`Benar! Pilih satu kartumu untuk diberikan ke ${nm(V.give.o)}`, []] : [`${w} memilih kartu untuk ${nm(V.give.o)}`, []];
    case 'power': if (!me) return [`${w} memakai kekuatan kartu`, []]; return [{ peek: 'Pilih satu kartumu untuk diintip', spy: 'Pilih satu kartu lawan untuk diintip', king: 'Raja: pilih satu kartu lawan untuk dilihat', swap: sel == null ? 'Tukar buta: pilih kartumu dulu' : 'Sekarang pilih kartu lawan' }[V.k], [['no', 'Lewati', 1]]];
    case 'view': { if (!me) return [last, []]; const o = V.P.findIndex(p => p.hand.some(c => c && V.mark.includes(c.id))), c = V.P[o]?.hand.find(c => c && V.mark.includes(c.id)); if (!c) return ['', [['no', 'Tutup lagi']]];
      return [`${o === V.me ? 'Kartumu' : 'Kartu ' + nm(o)}: ${lab(c.r)}. ${V.k === 'king' && has ? 'Ketuk kartumu kalau mau menukar' : ''}`, [['no', V.k === 'king' ? 'Tidak usah ditukar' : 'Sudah hafal, tutup', V.k === 'king']]]; }
    case 'ack': { const b = nm(V.ack.by), n = V.ack.i + 1; return !me ? [`Menunggu ${w} melihat kartunya yang berpindah`, []] : [V.ack.kind === 'swap' ? `<b>Kartu ke-${n} kamu ditukar ${b}!</b> Isinya sekarang kartu ke-${V.ack.j + 1} dari ${b}` : `Kartu ke-${n} kamu ditempel ${b}. <b>Tempatnya kini berisi kartu dari ${b}</b>`, [['ok', 'Mengerti']]]; }
  }
  return [last, []];
}
function result() {
  const R = V.res, over = V.phase === 'over', best = Math.min(...V.P.map(p => p.score)), wait = V.P.filter(p => !p.ready && !p.bot && p.on).length;
  const t = over ? cap(R.win.map(nm).join(' dan ')) + ' menang!' : R.k < 0 ? 'Kartu habis, ronde selesai' : `Cabo ${nm(R.k)} ${R.ok ? 'berhasil' : 'gagal, +10'}`;
  const tb = `<b class="t" style="font-size:26px">${t}</b><table id="res"><tr><th>Pemain</th><th>Total kartu</th><th>Poin ronde</th><th>Skor</th></tr>${V.P.map((p, i) => `<tr class="${p.score === best ? 'w' : ''}"><td>${cap(nm(i))}</td><td>${num(R.T[i])}</td><td>${num(R.pts[i])}</td><td>${num(p.score)}</td></tr>`).join('')}</table>`;
  if (over) return [tb, V.host === V.me ? [['again', net.solo ? 'Main lagi' : 'Kembali ke lobi']] : []];
  return [tb + (V.P[V.me].ready ? `<span>Menunggu ${wait} pemain lain</span>` : ''), V.P[V.me].ready ? [] : [['next', 'Ronde berikutnya']]];
}

/* meja */
function cardBtn(c, o, i) {
  if (!c) return '<div class="card gap"></div>';
  const open = 'r' in c, ok = can(o, i), pick = V.mark.includes(c.id) || (sel === i && o === V.me);
  const hint = 'h' in c ? `<small>${c.h === 0 ? 'Jk' : c.h === 1 ? 'A' : lab(c.h)}</small>` : '';
  return `<button class="card ${open ? 'up' + (isRed(c) ? ' r' : '') : 'back'} ${ok ? 'can' : ''} ${pick ? 'mark' : ''}" data-id="${c.id}" data-k="c${o}-${i}" data-o="${o}" data-i="${i}" ${ok ? '' : 'disabled'} aria-label="Kartu ${i + 1} ${nm(o)}${open ? ', ' + lab(c.r) : ', tertutup'}${c.mv ? ', baru berpindah' : ''}">${open ? face(c) : hint}${c.mv ? MV : ''}</button>`;
}
const seat = p => { const q = V.P[p], on = V.turn === p && !['peek', 'result', 'over'].includes(V.phase);
  return `<div class="pl ${on ? 'on' : ''} ${q.on ? '' : 'off'}"><div class="who">${p === V.me ? '' : head(p)}<div><b>${cap(nm(p))}</b><small>${q.on ? num(q.score) + ' poin' + (V.phase === 'peek' && q.ready && !q.bot ? ', siap' : '') : 'terputus'}</small>${V.caller === p ? '<span class="lock">Cabo, terkunci</span>' : ''}</div></div><div class="hand">${q.hand.map((c, i) => cardBtn(c, p, i)).join('')}</div></div>`; };
function render() {
  if (!V) return; screen(V.phase === 'lobby' ? 'lobby' : 'app'); if (V.phase === 'lobby') return lobby();
  const old = {}, fk = document.activeElement?.dataset?.k, n = V.P.length;
  document.querySelectorAll('#app [data-id]').forEach(e => old[e.dataset.id] = e.getBoundingClientRect());
  const dk = document.querySelector('[data-k=deck]')?.getBoundingClientRect(), mine = V.act === V.me, turn = V.phase === 'turn' && mine, has = V.P[V.me].hand.some(Boolean), d = V.drawn, top = V.top;
  $('rd').textContent = (net.solo ? '' : V.code + ', ') + 'ronde ' + V.round;
  $('opp').className = 'n' + (n - 1); $('opp').innerHTML = Array.from({ length: n - 1 }, (_, k) => seat((V.me + 1 + k) % n)).join(''); $('me').innerHTML = seat(V.me);
  $('mid').innerHTML = `<div><button class="card back ${turn ? 'can' : ''}" data-k="deck" ${turn ? '' : 'disabled'} aria-label="Ambil dari dek"></button>Dek, ${V.deck}</div>`
    + `<div>${d ? 'r' in d ? `<div class="card up ${isRed(d) ? 'r' : ''}" data-id="${d.id}">${face(d)}</div>` : `<div class="card back" data-id="${d.id}"></div>` : '<div class="card gap"></div>'}Diambil</div>`
    + `<div>${top ? `<button class="card up ${isRed(top) ? 'r' : ''} ${turn && has ? 'can' : ''}" data-id="${top.id}" data-k="pile" ${turn && has ? '' : 'disabled'} aria-label="Buangan teratas ${lab(top.r)}">${face(top)}</button>` : '<div class="card gap"></div>'}Buangan</div>`;
  const end = V.phase === 'result' || V.phase === 'over', [m, b] = end ? result() : prompt(); if ($('msg').innerHTML !== m) $('msg').innerHTML = m;
  $('btns').innerHTML = b.map(([a, t, q]) => `<button class="btn ${q ? 'q' : ''}" data-k="b${a}" data-a="${a}">${t}</button>`).join('');
  $('log').innerHTML = end ? '' : V.log.map(line).filter(x => x !== m).slice(-2).join('<br>'); bar();
  if (fk) document.querySelector(`[data-k="${fk}"]:not(:disabled)`)?.focus({ preventScroll: true });
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) document.querySelectorAll('#app [data-id]').forEach(e => {
    const a = old[e.dataset.id] || dk, r = e.getBoundingClientRect(); if (!a?.width || !r.width) return; const x = a.left - r.left, y = a.top - r.top; if (Math.abs(x) + Math.abs(y) < 3) return;
    const s = a.width / r.width, from = { transform: `translate(${x}px,${y}px) scale(${s})`, transformOrigin: '0 0' }, to = { transform: 'none', transformOrigin: '0 0' }; e.style.zIndex = 5;
    if (V.slow.includes(e.dataset.id)) { const h = Math.hypot(x, y), k = Math.min(60, h * .25); return e.animate([from, { transform: `translate(${x / 2 - y / h * k}px,${y / 2 + x / h * k}px) scale(${(s + 1) / 2 * 1.12})`, transformOrigin: '0 0' }, to], { duration: 1500, easing: 'ease-in-out' }); }
    e.animate([from, to], { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' });
  });
  const q = id => document.querySelector(`#app [data-id="${id}"]`)?.getBoundingClientRect(), a = V.link && q(V.link[0]), z = V.link && q(V.link[1]);
  $('link').innerHTML = a && z ? `<line x1="${a.left + a.width / 2}" y1="${a.top + a.height / 2}" x2="${z.left + z.width / 2}" y2="${z.top + z.height / 2}" stroke="#ffc83d" stroke-width="5" stroke-dasharray="2 11" stroke-linecap="round"/>` : '';
}
function bar() {
  const el = $('bar'), show = V && V.left != null && V.tot > 0 && (V.phase === 'tempel' || !V.P[V.act]?.bot) && V.phase !== 'result'; el.style.visibility = show ? 'visible' : 'hidden';
  if (show) el.firstChild.style.width = Math.max(0, Math.min(100, 100 * (V.left - (performance.now() - vAt)) / V.tot)) + '%';
}
setInterval(() => { if (V && V.phase !== 'lobby') bar(); }, 100);

/* lobi */
const OPT = [['win', 'Waktu untuk menempel', [[3, '3 detik'], [5, '5 detik'], [8, '8 detik']]], ['turn', 'Waktu per giliran', [[30, '30 detik'], [60, '1 menit'], [90, '1,5 menit']]], ['lim', 'Selesai saat skor melewati', [[0, 'Satu ronde'], [50, '50'], [100, '100']]], ['lvl', 'Kemampuan bot', [[0, 'Santai'], [1, 'Normal'], [2, 'Jago']]], ['hint', 'Bantuan ingatan: tandai kartu yang pernah dilihat', [[false, 'Mati'], [true, 'Nyala']]]];
function lobby() {
  const H = V.host === V.me, n = V.P.length, fk = document.activeElement?.id;
  $('lobby').innerHTML = (net.solo ? '<h1 class="t" style="font:400 40px/1 \'Lilita One\',sans-serif;color:var(--sun);text-align:center">Latihan</h1>' : `<p>Kode ruang</p><div id="code">${V.code}</div><button class="btn" id="bShare">Bagikan link undangan</button>`)
    + `<ul id="seats">${Array.from({ length: G.MAX }, (_, i) => { const p = V.P[i]; return p ? `<li class="${p.on ? '' : 'off'}">${head(i)}<b>${esc(p.name)}</b><small>${[i === V.me && 'kamu', i === V.host && !net.solo && 'tuan rumah', p.bot && 'bot', !p.on && 'terputus'].filter(Boolean).join(', ')}</small>${H && i !== V.me ? `<button class="x" id="k${i}" data-kick="${p.id}">Hapus</button>` : ''}</li>` : i === n ? `<li class="e">${H ? '<button class="x" id="bBot" style="flex:1">Tambah bot</button>' : 'Menunggu pemain'}</li>` : ''; }).join('')}</ul>`
    + `<details ${window.optOpen || net.solo ? 'open' : ''} id="opt"><summary style="min-height:44px;cursor:pointer;padding-top:8px">Pengaturan${H ? '' : ' (diatur tuan rumah)'}</summary><div style="display:grid;gap:12px">${OPT.filter(o => !(net.solo && o[0] === 'turn')).map(([k, t, o]) => `<fieldset ${H ? '' : 'disabled'}><legend>${t}</legend><div class="seg">${o.map(([v, l]) => `<label><input type="radio" id="${k}${v}" name="${k}" ${V.cfg[k] === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>`).join('')}</div></details>`
    + (H ? `<button class="btn big" id="bStart" ${n < 2 ? 'disabled' : ''}>${n < 2 ? 'Butuh minimal 2 pemain' : `Mulai dengan ${n} pemain`}</button>` : '<p>Menunggu tuan rumah memulai permainan</p>')
    + `<div class="row" style="justify-content:center"><button class="btn q" data-rules>Aturan</button><button class="btn q" id="bOut">Keluar</button></div>`;
  $('opt').ontoggle = e => window.optOpen = e.target.open; if (fk) $(fk)?.focus({ preventScroll: true });
}
$('lobby').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'bBot') send({ t: 'bot' }); if (b.dataset.kick) send({ t: 'kick', id: b.dataset.kick }); if (b.id === 'bStart') send({ t: 'start' }); if (b.id === 'bOut') quit(); if (b.id === 'bShare') share();
});
$('lobby').addEventListener('change', e => { const k = e.target.name, o = OPT.find(x => x[0] === k); const v = o?.[2].find(x => k + x[0] === e.target.id); if (v) send({ t: 'cfg', k, v: v[0] }); });
async function share() {
  const url = location.origin + location.pathname + '#' + V.code;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) try { return await navigator.share({ title: 'Cabo kartu remi', text: `Yuk main Cabo! Kode ruang: ${V.code}`, url }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Link undangan disalin'); } catch { dialog('Link undangan', url, [['Tutup']]); }
}

/* koneksi online */
const TOK = (() => { let t = LS.get('cabo-token'); if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(20)), b => b.toString(16).padStart(2, '0')).join(''); LS.set('cabo-token', t); } return t; })();
class Online {
  constructor(first) { this.first = first; this.code = first.code || ''; this.tries = 0; this.dead = false; this.open(); }
  open() {
    clearTimeout(this.re); const ws = this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/ws'); this.got = Date.now();
    ws.onopen = () => ws.send(JSON.stringify({ ...(this.code ? { t: 'join', code: this.code } : this.first), name: myName(), tok: TOK }));
    ws.onmessage = e => { if (ws !== this.ws) return; this.got = Date.now(); const m = JSON.parse(e.data);
      if (m.t === 'view') { this.tries = 0; hideDialog('net'); if (!this.code) { this.code = m.v.code; } if (location.hash !== '#' + this.code) history.replaceState(null, '', '#' + this.code); show(m.v); }
      if (m.t === 'err') { this.stop(); home(); dialog('Belum bisa masuk', m.m, [['Mengerti']]); } if (m.t === 'bye') { this.stop(); home(); } };
    ws.onclose = e => { if (ws !== this.ws || this.dead) return;
      if (e.code === 4001) { this.stop(); return dialog('Dibuka di tempat lain', 'Permainan ini sedang dibuka di tab atau perangkat lain.', [['Main di sini', () => enter({ t: 'join', code: this.code })], ['Ke beranda', home, 1]]); }
      if (e.code === 4003) { this.stop(); home(); return dialog('Kamu keluar dari ruang', 'Tuan rumah menghapusmu dari ruang ini.', [['Mengerti']]); }
      if (e.code === 4000) { this.stop(); return dialog('Ruang beristirahat', 'Tidak ada yang bermain cukup lama. Permainannya tersimpan dan bisa dilanjutkan.', [['Sambung lagi', () => enter({ t: 'join', code: this.code })], ['Ke beranda', home, 1]]); }
      this.tries++; if (this.tries > 1) dialog(V ? 'Koneksi terputus' : 'Menghubungi server', V ? 'Sedang menyambung lagi. Kursimu tetap aman.' : 'Server sedang dibangunkan, tunggu sebentar.', [['Ke beranda', () => { this.stop(); home(); }, 1]], 'net');
      this.re = setTimeout(() => this.open(), e.code === 1012 ? 300 : Math.min(8000, 500 * 2 ** this.tries)); };
  }
  beat() { if (this.dead) return; if (this.ws.readyState === 1) { if (Date.now() - this.got > 45000) { this.ws.close(); return; } this.ws.send('{"t":"ping"}'); } }
  wake() { if (!this.dead && this.ws.readyState > 1) this.open(); else this.beat(); }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); else toast('Belum tersambung, coba lagi sebentar'); }
  leave() { if (this.ws.readyState === 1) this.ws.send('{"t":"leave"}'); else { this.stop(); home(); } }
  stop() { this.dead = true; clearTimeout(this.re); try { this.ws.close(); } catch {} }
}
setInterval(() => net?.beat?.(), 20000); document.addEventListener('visibilitychange', () => { if (!document.hidden) net?.wake?.(); }); addEventListener('online', () => net?.wake?.());

/* latihan: mesin yang sama berjalan di browser ini, tanpa server */
class Solo {
  constructor(S) { this.solo = true; if (!S) { S = G.newRoom('LATIH', { turn: 0 }); G.addPlayer(S, myName(), 'aku'); for (let i = 0; i < 3; i++) G.act(S, 0, { t: 'bot' }, Date.now()); } else G.shift(S, Date.now() - (S.now || Date.now()));
    this.S = S; this.vis = () => { if (document.hidden) { clearTimeout(this.t); this.off = Date.now(); } else if (this.off) { G.shift(S, Date.now() - this.off); this.off = 0; this.go(); } }; document.addEventListener('visibilitychange', this.vis); this.go(); }
  go() { const S = this.S, now = Date.now(); clearTimeout(this.t); S.now = now; LS.set('cabo-solo', S.phase === 'over' || S.phase === 'lobby' ? null : JSON.stringify(S)); show(G.view(S, 0, now)); const d = G.nextDue(S); if (d != null) this.t = setTimeout(() => { G.tick(S, Date.now()); this.go(); }, Math.max(15, d - now)); }
  send(m) { G.tick(this.S, Date.now()); G.act(this.S, 0, m, Date.now()); this.go(); }
  leave() { this.stop(); home(); }
  stop() { clearTimeout(this.t); document.removeEventListener('visibilitychange', this.vis); }
}

/* layar */
const send = m => net?.send(m);
function show(v) { if (!V || V.phase !== v.phase || V.act !== v.act) sel = null; V = v; vAt = performance.now(); render(); }
function screen(id) { for (const i of ['home', 'lobby', 'app']) $(i).hidden = i !== id; }
function home() { net?.stop(); net = null; V = null; $('link').innerHTML = ''; if (location.hash) history.replaceState(null, '', location.pathname); $('bResume').hidden = !LS.get('cabo-solo'); screen('home'); }
const myName = () => G.cleanName($('name').value) || 'Pemain';
function named() { if (G.cleanName($('name').value)) { LS.set('cabo-name', G.cleanName($('name').value)); return true; } $('name').focus(); toast('Isi namamu dulu'); return false; }
function enter(first) { net?.stop(); V = null; net = new Online(first); }
function quit() { if (V?.phase === 'lobby') return net.leave(); dialog('Keluar dari permainan?', net.solo ? 'Latihanmu tersimpan dan bisa dilanjutkan dari beranda.' : 'Kursimu akan digantikan bot dan kamu tidak bisa kembali ke permainan ini.', [['Keluar', () => net.leave()], ['Batal', null, 1]]); }
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(tT); tT = setTimeout(() => $('toast').hidden = true, 2600); }
function dialog(t, p, btns, tag = '') { const d = $('ov'); d.dataset.tag = tag; $('ovT').textContent = t; $('ovP').textContent = p; $('ovB').replaceChildren(...btns.map(([l, f, q]) => { const b = document.createElement('button'); b.className = 'btn' + (q ? ' q' : ''); b.style.color = q ? 'var(--ink)' : ''; b.textContent = l; b.onclick = () => { d.close(); f?.(); }; return b; })); if (!d.open) d.showModal(); }
function hideDialog(tag) { if ($('ov').open && $('ov').dataset.tag === tag) $('ov').close(); }
$('ov').addEventListener('cancel', e => e.preventDefault());

$('app').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled || !V) return; const { a, o, i, k } = b.dataset; if (b.id === 'bLeave') return quit();
  if (a) send(a === 'use' ? { t: 'toss', use: true } : { t: a }); else if (k === 'deck') send({ t: 'draw' }); else if (k === 'pile') send({ t: 'take' }); else if (o !== undefined && can(+o, +i)) tap(+o, +i);
});
document.addEventListener('click', e => { if (e.target.closest('[data-rules]')) $('rules').showModal(); });
$('bClose').onclick = () => $('rules').close();
$('bCreate').onclick = () => { if (named()) enter({ t: 'create' }); };
$('fJoin').onsubmit = e => { e.preventDefault(); const c = $('inCode').value.trim().toUpperCase(); if (c.length !== 5) return toast('Kode ruang terdiri dari 5 huruf atau angka'); if (named()) enter({ t: 'join', code: c }); };
$('bSolo').onclick = () => { net?.stop(); net = { solo: true, stop() {} }; net = new Solo(); };
$('bResume').onclick = () => { try { const S = JSON.parse(LS.get('cabo-solo')); net = { solo: true, stop() {} }; net = new Solo(S); } catch { LS.set('cabo-solo', null); home(); } };
addEventListener('resize', () => { if (V && V.phase !== 'lobby') render(); });
$('fan').innerHTML = [[0, 0], [1, 1], [7, 3], [12, 2]].map(([r, s], i) => `<div class="card up ${isRed({ r, s }) ? 'r' : ''}" style="transform:rotate(${(i - 1.5) * 11}deg) translateY(${Math.abs(i - 1.5) ** 2 * 6}px)">${face({ r, s })}</div>`).join('');
$('name').value = LS.get('cabo-name') || '';
const invite = decodeURIComponent(location.hash.slice(1)).toUpperCase(); home();
if (/^[A-Z0-9]{5}$/.test(invite)) { $('inCode').value = invite; if ($('name').value) enter({ t: 'join', code: invite }); else { $('name').focus(); toast('Isi namamu, lalu tekan Gabung'); } }
addEventListener('hashchange', () => { const c = location.hash.slice(1).toUpperCase(); if (/^[A-Z0-9]{5}$/.test(c) && c !== net?.code) location.reload(); });
