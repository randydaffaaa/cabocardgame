// Mesin permainan Cabo. Dipakai server (online) dan browser (latihan), jadi aturannya selalu sama.
// Seluruh keadaan ada di objek S yang bisa disimpan sebagai JSON. act() memproses aksi pemain,
// tick() memproses tenggat waktu dan langkah bot, view() membuat tampilan yang aman untuk satu pemain.
export const MAX = 6;
export const lab = r => ['Joker', 'As', 2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K'][r];
export const val = c => c.r === 0 ? -2 : c.r === 1 ? -1 : c.r;
export const pow = c => ({ 7: 'peek', 8: 'peek', 9: 'spy', 10: 'spy', 11: 'swap', 12: 'swap', 13: 'king' })[c.r] || '';
export const CFG = { win: [3, 5, 8], lim: [0, 50, 100], turn: [30, 60, 90], lvl: [0, 1, 2], hint: [false, true] };
const LV = [{ see: .35, forget: .15, cabo: 3 }, { see: .65, forget: .05, cabo: 5 }, { see: .92, forget: 0, cabo: 7 }];
const BOTS = ['Raka', 'Sari', 'Bimo', 'Dewi', 'Yoga', 'Laras'], AVG = 6.5;
const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];
const shuffle = a => { for (let i = a.length; i > 1;) { const j = rnd(i--); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const newId = () => rnd(2 ** 31).toString(36) + rnd(2 ** 31).toString(36);

export function newRoom(code, cfg = {}) {
  return { code, host: '', phase: 'lobby', cfg: { win: 5, lim: 100, turn: 60, lvl: 1, hint: false, ...cfg }, P: [], round: 0, log: [], now: 0, due: null, tot: 0,
    deck: [], pile: [], drawn: null, turn: 0, act: -1, caller: -1, tick: 0, moved: {}, mark: [], slow: [], link: null, show: [], plan: [] };
}
const say = (S, t) => { S.log.push(t); if (S.log.length > 12) S.log.shift(); };
export const cleanName = n => String(n ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e{}]/g, '').trim().slice(0, 14);
export function addPlayer(S, name, tok) {
  if (S.phase !== 'lobby' || S.P.length >= MAX) return -1;
  let n = cleanName(name) || 'Pemain', b = n, k = 2;
  while (S.P.some(p => p.name.toLowerCase() === n.toLowerCase())) n = b.slice(0, 12) + ' ' + k++;
  const p = { id: newId(), tok, name: n, bot: !tok, on: true, score: 0, hand: [], since: 0 };
  S.P.push(p); if (!S.host && tok) S.host = p.id; return S.P.length - 1;
}
export const humans = S => S.P.filter(p => !p.bot);
function fixHost(S) { const h = S.P.find(p => p.id === S.host); if (h && !h.bot && h.on) return; const n = S.P.find(p => !p.bot && p.on) || (!h && humans(S)[0]); if (n) S.host = n.id; }
export function leave(S, p) {
  const q = S.P[p]; if (!q) return;
  if (S.phase === 'lobby') S.P.splice(p, 1);
  else { q.bot = true; q.tok = null; q.on = true; q.name = q.name.slice(0, 14) + ' (bot)'; say(S, `{${p}} keluar, digantikan bot`); }
  if (S.host === q.id) S.host = ''; fixHost(S); redue(S, p);
}
export function setOn(S, p, on) { const q = S.P[p]; if (!q || q.on === on) return; q.on = on; fixHost(S); redue(S, p); }
export function shift(S, d) { if (S.due) S.due += d; S.plan.forEach(x => x.at += d); }

/* bantuan */
const cards = (S, p) => S.P[p].hand.map((c, i) => ({ c, i, o: p })).filter(x => x.c);
const total = (S, p) => cards(S, p).reduce((a, x) => a + val(x.c), 0);
const est = (c, p) => c.know[p] ? val(c) : AVG;
const worst = (S, p) => cards(S, p).sort((a, b) => est(b.c, p) - est(a.c, p))[0];
const seen = c => { c.know = Array(MAX).fill(1); return c; };
const others = (S, p) => S.P.flatMap((_, o) => o !== p && o !== S.caller ? cards(S, o) : []);
const thinkMs = (S, p, base) => S.P[p].bot ? 900 : !S.P[p].on ? 8000 : S.cfg.turn ? base || S.cfg.turn * 1000 : 0;
function need(S, phase, p, base) { S.phase = phase; S.act = p; S.tot = thinkMs(S, p, base); S.due = S.tot ? S.now + S.tot : null; }
function wait(S, ms, to, a = {}) { S.phase = 'wait'; S.to = to; S.a = a; S.tot = 0; S.due = S.now + ms; }
const calm = S => { S.mark = []; S.slow = []; S.link = null; S.show = []; };
function redue(S, p) { // pemain putus atau kembali: sesuaikan tenggat yang sedang berjalan
  if (['turn', 'drawn', 'taken', 'give', 'power', 'view', 'ack'].includes(S.phase) && S.act === p) need(S, S.phase, p);
  else if (S.phase === 'peek') allReady(S); else if (S.phase === 'result') allNext(S); else if (S.phase === 'tempel') allSkip(S);
}
function draw(S) {
  if (!S.deck.length) {
    const t = S.pile.pop(); S.deck = shuffle(S.pile); S.deck.forEach(c => { c.know = Array(MAX).fill(0); c.id = newId(); }); S.pile = t ? [t] : [];
    if (S.deck.length) say(S, 'Dek habis, buangan dikocok ulang');
  }
  return S.deck.pop();
}
const add = (S, p, c) => { if (!c) return; const h = S.P[p].hand, i = h.indexOf(null); i < 0 ? h.push(c) : h[i] = c; };

/* ronde */
function startRound(S) {
  S.round++; S.caller = -1; S.drawn = null; S.moved = {}; S.tick = 0; S.log = []; S.res = null; S.plan = []; S.T = null; S.view = null; calm(S);
  const d = []; for (let r = 1; r < 14; r++) for (let s = 0; s < 4; s++) d.push({ r, s }); d.push({ r: 0, s: 0 }, { r: 0, s: 1 });
  shuffle(d).forEach(c => { c.id = newId(); c.know = Array(MAX).fill(0); }); S.deck = d;
  S.P.forEach((p, k) => { p.hand = [0, 1, 2, 3].map(() => S.deck.pop()); p.since = 0; p.peek = []; p.ready = p.bot; if (p.bot) p.hand[2].know[k] = p.hand[3].know[k] = 1; });
  S.pile = [seen(S.deck.pop())]; S.turn = (S.round - 1) % S.P.length;
  S.phase = 'peek'; S.act = -1; S.tot = S.cfg.turn ? 45000 : 0; S.due = S.tot ? S.now + S.tot : null; allReady(S);
}
function allReady(S) { if (S.P.every(p => p.ready || p.bot || !p.on)) { S.P.forEach(p => { p.peek = []; p.ready = false; }); say(S, `Ronde ${S.round} dimulai`); beginTurn(S); } }
function beginTurn(S) {
  calm(S); S.view = null; if (S.turn === S.caller) return endRound(S);
  S.tick++; const p = S.turn; if (S.P[p].bot) cards(S, p).forEach(x => { if (Math.random() < LV[S.cfg.lvl].forget) x.c.know[p] = 0; });
  need(S, 'turn', p);
}
function nextTurn(S) { S.P[S.turn].since = S.tick; S.turn = (S.turn + 1) % S.P.length; beginTurn(S); }
function endRound(S) {
  const T = S.P.map((_, p) => total(S, p)), k = S.caller, ok = k >= 0 && T[k] <= Math.min(...T);
  const pts = T.map((t, p) => p !== k ? t : ok ? Math.min(0, t) : t + 10); S.P.forEach((p, i) => { p.score += pts[i]; p.ready = p.bot; });
  const over = !S.cfg.lim || S.P.some(p => p.score > S.cfg.lim), best = Math.min(...S.P.map(p => p.score));
  S.res = { T, pts, ok, k, over, win: S.P.flatMap((p, i) => p.score === best ? [i] : []) }; S.drawn = null; S.act = -1; S.T = null; S.plan = []; calm(S);
  S.phase = over ? 'over' : 'result'; S.tot = over || !S.cfg.turn ? 0 : 60000; S.due = S.tot ? S.now + S.tot : null;
}
function allNext(S) { if (S.P.every(p => p.ready || p.bot || !p.on) && S.P.some(p => p.ready && !p.bot)) startRound(S); }

/* tempel: penempel tercepat memegang kesempatan giliran ini dan boleh menempel beberapa kartu yang sama */
const eligible = (S, p) => p !== S.caller && (S.T.owner < 0 || S.T.owner === p);
function openTempel(S, after) { S.after = after; S.T = { owner: -1, skip: [], left: 0 }; tempelWindow(S, S.cfg.win * 1000); }
function tempelWindow(S, ms) {
  const live = S.P.some((p, i) => !p.bot && p.on && eligible(S, i)); if (!live) ms = 1200;
  S.phase = 'tempel'; S.act = -1; S.tot = Math.max(ms, live ? S.cfg.win * 1000 : 0); S.due = S.now + ms;
  S.plan = S.T.owner < 0 ? plan(S).map(b => ({ ...b, at: S.now + ms * b.f })) : [];
}
function plan(S) {
  const r = S.pile.at(-1).r, L = LV[S.cfg.lvl], out = [];
  S.P.forEach((q, p) => {
    if (!q.bot || !eligible(S, p) || Math.random() > L.see) return;
    const op = []; S.P.forEach((_, o) => { if (o !== S.caller) cards(S, o).forEach(x => { if (x.c.r === r && x.c.know[p]) { const w = worst(S, p); op.push({ who: p, o, id: x.c.id, g: o === p ? val(x.c) : w ? est(w.c, p) - val(x.c) * .3 : 0 }); } }); });
    const b = op.sort((a, b) => b.g - a.g)[0]; if (b && b.g > 0) { b.f = .25 + Math.random() * (.45 - .1 * S.cfg.lvl); out.push(b); }
  });
  return out.sort((a, b) => a.f - b.f);
}
const runPlan = S => { const b = S.plan.shift(), i = b ? S.P[b.o].hand.findIndex(c => c?.id === b.id) : -1; if (i < 0) return more(S); tryTempel(S, b.who, b.o, i); };
function allSkip(S) { if (S.P.every((p, i) => p.bot || !p.on || !eligible(S, i) || S.T.skip.includes(i))) S.plan.length ? runPlan(S) : closeTempel(S); }
function tryTempel(S, p, o, i) {
  const c = S.P[o].hand[i], top = S.pile.at(-1); S.T.left = Math.max(0, S.due - S.now); S.plan = []; S.mark = []; seen(c);
  if (c.r !== top.r) {
    S.show = [c.id]; add(S, p, draw(S)); say(S, `Salah tempel, itu ${lab(c.r)}. {${p}} kena 1 kartu penalti`); return wait(S, 1900, 'closeT');
  }
  S.P[o].hand[i] = null; S.pile.push(c); S.T.owner = p; S.T.skip = []; say(S, `{${p}} menempel ${lab(c.r)}${o === p ? '' : ` milik {${o}}`}`);
  if (o !== p && cards(S, p).length) { S.give = { o, i }; return S.P[p].bot ? wait(S, 800, 'botGive') : need(S, 'give', p, 20000); }
  S.P[p].bot ? wait(S, 600, 'more') : more(S);
}
function more(S) {
  const p = S.T.owner; if (p < 0) return closeTempel(S);
  if (S.P[p].bot) { S.phase = 'tempel'; S.due = S.now; S.plan = plan(S).filter(b => b.who === p); return S.plan.length ? runPlan(S) : closeTempel(S); }
  tempelWindow(S, Math.max(S.T.left, Math.min(2500, S.cfg.win * 1000)));
}
function doGive(S, p, gi) {
  const { o, i } = S.give, x = S.P[p].hand[gi]; S.P[p].hand[gi] = null; S.P[o].hand[i] = x; S.moved[x.id] = S.tick; S.mark = [x.id]; S.slow = [x.id];
  say(S, `{${p}} memberi satu kartu ke {${o}}`); wait(S, 1700, 'gave', { p, o, i });
}
function closeTempel(S) { const a = S.after; S.T = null; S.plan = []; calm(S); a.k ? startPower(S, a.p, a.k) : nextTurn(S); }

/* kekuatan kartu */
function startPower(S, p, k) {
  const own = cards(S, p).length, ops = others(S, p).length;
  if ((['peek', 'swap'].includes(k) && !own) || (k !== 'peek' && !ops)) { say(S, 'Tidak ada kartu yang bisa dikenai kekuatan'); return nextTurn(S); }
  S.k = k; need(S, 'power', p);
}
function look(S, p, o, i) {
  const c = S.P[o].hand[i]; c.know[p] = 1; S.view = { p, id: c.id, o, i }; S.mark = [c.id];
  say(S, S.k === 'king' ? `{${p}} memakai Raja dan melihat kartu ke-${i + 1} {${o}}` : o === p ? `{${p}} mengintip kartu ke-${i + 1} miliknya` : `{${p}} mengintip kartu ke-${i + 1} {${o}}`);
}
function trade(S, p, i, o, j) {
  const a = S.P[p].hand[i], b = S.P[o].hand[j]; S.view = null;
  say(S, `{${p}} menukar kartu ke-${i + 1} miliknya dengan kartu ke-${j + 1} {${o}}`); S.mark = [a.id, b.id]; S.link = [a.id, b.id]; wait(S, 1600, 'trade2', { p, i, o, j });
}
const C = {
  closeT: closeTempel, more, next: nextTurn,
  botGive: S => { const p = S.T.owner; doGive(S, p, worst(S, p).i); },
  gave: (S, a) => { calm(S); ack(S, a, 'give', 'more'); },
  trade2: (S, { p, i, o, j }) => {
    const a = S.P[p].hand[i], b = S.P[o].hand[j]; S.P[p].hand[i] = b; S.P[o].hand[j] = a; S.moved[a.id] = S.moved[b.id] = S.tick; S.link = null; S.slow = [a.id, b.id];
    wait(S, 1700, 'trade3', { p, i, o, j });
  },
  trade3: (S, { p, i, o, j }) => { calm(S); ack(S, { p, o, i: j, j: i }, 'swap', 'next'); },
  king2: (S, { p, o, i }) => {
    calm(S); S.view = null; const w = worst(S, p), c = S.P[o].hand[i];
    if (w && c && est(w.c, p) - val(c) >= 2) return trade(S, p, w.i, o, i); say(S, `{${p}} tidak jadi menukar`); wait(S, 700, 'next');
  },
};
function ack(S, { p, o, i, j }, kind, cont) { if (S.P[o].bot || !S.P[o].on) return C[cont](S); S.ack = { by: p, i, j, kind }; S.cont = cont; need(S, 'ack', o, 10000); }

/* bot */
function botTurn(S, p) {
  const L = LV[S.cfg.lvl], tot = q => cards(S, q).reduce((a, x) => a + est(x.c, p), 0);
  if (S.caller < 0) { const t = tot(p), m = Math.min(...S.P.map((_, q) => q === p ? 99 : tot(q))); if (t <= L.cabo && t < m - 1 && cards(S, p).every(x => x.c.know[p])) return cabo(S, p); }
  const w = worst(S, p), top = S.pile.at(-1);
  if (w && val(top) <= 4 && est(w.c, p) - val(top) >= 3) return take(S, p); doDraw(S, p);
}
function botDrawn(S, p) {
  const c = S.drawn, w = worst(S, p), gain = w ? est(w.c, p) - val(c) : -9, twin = cards(S, p).some(x => x.c.know[p] && x.c.r === c.r) ? val(c) : 0;
  gain >= (w && w.c.know[p] ? 1 : 2) && gain > twin ? doSwap(S, p, w.i) : toss(S, p, true);
}
function botPower(S, p) {
  const k = S.k, own = cards(S, p), ops = others(S, p);
  if (k === 'swap') {
    const w = worst(S, p), t = shuffle(ops).sort((a, b) => est(a.c, p) - est(b.c, p))[0];
    if (est(w.c, p) - est(t.c, p) >= 2) return trade(S, p, w.i, t.o, t.i); say(S, `{${p}} tidak jadi menukar`); return wait(S, 700, 'next');
  }
  const un = (k === 'peek' ? own : ops).filter(x => !x.c.know[p]);
  if (k === 'king') { const x = un.length ? pick(un) : ops.sort((a, b) => val(a.c) - val(b.c))[0]; look(S, p, x.o, x.i); return wait(S, 1500, 'king2', { p, o: x.o, i: x.i }); }
  if (!un.length) { say(S, `{${p}} tidak perlu mengintip`); return wait(S, 700, 'next'); }
  const x = pick(un); look(S, p, x.o, x.i); wait(S, 1200, 'next');
}

/* aksi giliran */
function doDraw(S, p) { const c = draw(S); if (!c) return endRound(S); S.drawn = c; S.from = 'deck'; c.know[p] = 1; say(S, `{${p}} mengambil dari dek`); need(S, 'drawn', p); }
function take(S, p) { S.drawn = S.pile.pop(); S.from = 'pile'; say(S, `{${p}} mengambil ${lab(S.drawn.r)} dari buangan`); need(S, 'taken', p); }
function toss(S, p, use) { const c = seen(S.drawn); S.drawn = null; S.pile.push(c); say(S, `{${p}} membuang ${lab(c.r)}`); openTempel(S, { p, k: use ? pow(c) : '' }); }
function doSwap(S, p, i) { const c = S.drawn, o = seen(S.P[p].hand[i]); S.P[p].hand[i] = c; c.know[p] = 1; S.drawn = null; S.pile.push(o); say(S, `{${p}} mengganti kartu ke-${i + 1} dan membuang ${lab(o.r)}`); S.mark = [c.id]; openTempel(S, { p, k: '' }); }
function cabo(S, p) { S.caller = p; say(S, `{${p}} menyerukan Cabo! Kartunya terkunci, satu giliran terakhir untuk yang lain`); S.act = p; wait(S, 2000, 'next'); }

const LATE = { // tenggat habis: bot berpikir, pemain yang diam mendapat langkah aman
  peek: S => { S.P.forEach(p => p.ready = true); allReady(S); },
  turn: (S, p) => S.P[p].bot ? botTurn(S, p) : (say(S, `{${p}} kehabisan waktu`), doDraw(S, p), S.phase === 'drawn' && toss(S, p, false)),
  drawn: (S, p) => S.P[p].bot ? botDrawn(S, p) : toss(S, p, false),
  taken: (S, p) => doSwap(S, p, worst(S, p).i),
  tempel: closeTempel, give: (S, p) => doGive(S, p, pick(cards(S, p)).i),
  power: (S, p) => S.P[p].bot ? botPower(S, p) : nextTurn(S), view: nextTurn,
  ack: S => C[S.cont](S), result: S => { S.P.forEach(p => p.ready = true); startRound(S); }, wait: S => C[S.to](S, S.a),
};
export const nextDue = S => { const a = [S.due, S.phase === 'tempel' ? S.plan[0]?.at : null].filter(x => x != null); return a.length ? Math.min(...a) : null; };
export function tick(S, now) {
  S.now = now; let ch = false;
  for (let n = 0; n < 30; n++) {
    if (S.phase === 'tempel' && S.plan[0] && S.plan[0].at <= now && S.plan[0].at <= S.due) runPlan(S);
    else if (S.due != null && S.due <= now) LATE[S.phase](S, S.act); else break;
    ch = true;
  }
  return ch;
}

/* aksi pemain; mengembalikan true kalau sah */
export function act(S, p, m, now) {
  S.now = now; const q = S.P[p]; if (!q || q.bot || !m || typeof m !== 'object') return false;
  const host = S.host === q.id, mine = S.act === p, own = i => Number.isInteger(i) && !!q.hand[i];
  const opp = (o, i) => Number.isInteger(o) && Number.isInteger(i) && o !== p && o !== S.caller && !!S.P[o]?.hand[i];
  switch (S.phase + ':' + m.t) {
    case 'lobby:cfg': if (!host || !Object.hasOwn(CFG, m.k) || !CFG[m.k].includes(m.v)) return false; S.cfg[m.k] = m.v; return true;
    case 'lobby:bot': return host && addPlayer(S, BOTS.find(b => !S.P.some(x => x.name === b)) || 'Bot', null) >= 0;
    case 'lobby:kick': { const i = S.P.findIndex(x => x.id === m.id); if (!host || i < 0 || i === p) return false; S.P.splice(i, 1); return true; }
    case 'lobby:start': if (!host || S.P.length < 2) return false; S.round = 0; S.P.forEach(x => x.score = 0); startRound(S); return true;
    case 'peek:peek': if (q.ready || !own(m.i) || q.peek.length > 1 || q.peek.includes(q.hand[m.i].id)) return false; q.hand[m.i].know[p] = 1; q.peek.push(q.hand[m.i].id); return true;
    case 'peek:ready': if (q.ready || q.peek.length < 2) return false; q.ready = true; allReady(S); return true;
    case 'turn:draw': if (!mine) return false; doDraw(S, p); return true;
    case 'turn:take': if (!mine || !cards(S, p).length) return false; take(S, p); return true;
    case 'turn:cabo': if (!mine || S.caller >= 0) return false; cabo(S, p); return true;
    case 'taken:cancel': { if (!mine) return false; const left = S.due && S.due - now; S.pile.push(S.drawn); S.drawn = null; S.log.pop(); need(S, 'turn', p); if (left) S.due = now + left; return true; }
    case 'taken:swap': case 'drawn:swap': if (!mine || !own(m.i)) return false; doSwap(S, p, m.i); return true;
    case 'drawn:toss': if (!mine) return false; toss(S, p, !!m.use); return true;
    case 'tempel:tempel': if (!eligible(S, p) || !Number.isInteger(m.o) || !Number.isInteger(m.i) || m.o === S.caller || !S.P[m.o]?.hand[m.i]) return false; tryTempel(S, p, m.o, m.i); return true;
    case 'tempel:skip': if (!eligible(S, p) || S.T.skip.includes(p)) return false; S.T.skip.push(p); allSkip(S); return true;
    case 'give:give': if (!mine || !own(m.i)) return false; doGive(S, p, m.i); return true;
    case 'power:no': case 'view:no': if (!mine) return false; nextTurn(S); return true;
    case 'power:pick':
      if (!mine) return false;
      if (S.k === 'swap') { if (!own(m.i) || !opp(m.o, m.j)) return false; trade(S, p, m.i, m.o, m.j); return true; }
      if (S.k === 'peek' ? !own(m.i) : !opp(m.o, m.i)) return false; look(S, p, S.k === 'peek' ? p : m.o, m.i); need(S, 'view', p, 30000); return true;
    case 'view:swap': if (!mine || S.k !== 'king' || !own(m.i)) return false; trade(S, p, m.i, S.view.o, S.view.i); return true;
    case 'ack:ok': if (!mine) return false; C[S.cont](S); return true;
    case 'result:next': if (q.ready) return false; q.ready = true; allNext(S); return true;
    case 'over:again': if (!host) return false; S.phase = 'lobby'; S.due = null; S.res = null; S.round = 0; S.P = S.P.filter(x => x.bot ? !x.name.endsWith('(bot)') : x.on); S.P.forEach(x => { x.score = 0; x.hand = []; }); fixHost(S); return true;
  }
  return false;
}

/* tampilan untuk satu pemain: nilai kartu tertutup tidak pernah ikut dikirim */
export function view(S, me, now) {
  const all = S.phase === 'result' || S.phase === 'over', my = S.P[me], full = c => ({ id: c.id, r: c.r, s: c.s });
  const card = c => {
    if (!c) return null; const open = all || S.show.includes(c.id) || (S.phase === 'peek' && my?.peek?.includes(c.id)) || (S.phase === 'view' && S.view?.p === me && S.view.id === c.id);
    const o = open ? full(c) : { id: c.id }; if (!open && S.cfg.hint && c.know[me]) o.h = c.r; if (!all && S.moved[c.id] >= (my?.since ?? 0)) o.mv = 1; return o;
  };
  const d = S.drawn;
  return { code: S.code, me, host: S.P.findIndex(p => p.id === S.host), phase: S.phase, cfg: S.cfg, round: S.round, turn: S.turn, act: S.act, caller: S.caller,
    P: S.P.map(p => ({ id: p.id, name: p.name, bot: p.bot, on: p.on, score: p.score, ready: !!p.ready, hand: S.phase === 'lobby' ? [] : p.hand.map(card) })),
    deck: S.deck.length, top: S.pile.length ? full(S.pile.at(-1)) : null, drawn: d ? (S.from === 'pile' || S.act === me ? full(d) : { id: d.id }) : null,
    log: S.log.slice(-3), mark: S.mark, slow: S.slow, link: S.link, res: S.res, left: S.due == null ? null : Math.max(0, S.due - now), tot: S.tot,
    peeked: my?.peek?.length ?? 0, k: ['power', 'view'].includes(S.phase) ? S.k : '', ack: S.phase === 'ack' ? S.ack : null, give: S.phase === 'give' ? S.give : null,
    el: S.phase === 'tempel' && eligible(S, me), skipped: S.phase === 'tempel' && S.T.skip.includes(me), owner: S.T ? S.T.owner : -1 };
}
