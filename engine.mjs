// Memainkan ratusan game acak dan memastikan aturan tidak pernah dilanggar.
import assert from 'node:assert/strict';
import * as G from '../public/engine.js';
const R = n => Math.floor(Math.random() * n);
let rounds = 0, twins = 0, acks = 0, phases = new Set();
for (let g = 0; g < 240; g++) {
  let S = G.newRoom('TEST'), now = 1000, n = 2 + g % 5, h = 1 + R(n);
  S.cfg.lvl = g % 3; S.cfg.lim = [0, 50, 100][g % 3];
  for (let i = 0; i < n; i++) G.addPlayer(S, 'P' + i, i < h ? 'tok' + i : null);
  assert.equal(G.addPlayer(S, 'x'.repeat(50), n === 6 ? 'zz' : null) >= 0, n < 6); if (S.P.length > n) S.P.pop();
  assert(G.act(S, 0, { t: 'start' }, now));
  let tempelBy = new Set(), steps = 0, giliran = '';
  while (S.phase !== 'over' && steps++ < 30000) {
    phases.add(S.phase); if (giliran !== S.round + ':' + S.tick) { giliran = S.round + ':' + S.tick; tempelBy.clear(); }
    if (S.T?.owner >= 0) { tempelBy.add(S.T.owner); assert(tempelBy.size <= 1, 'hanya satu penempel per giliran'); }
    if (S.phase !== 'result') {
      const all = [...S.deck, ...S.pile, ...(S.drawn ? [S.drawn] : []), ...S.P.flatMap(p => p.hand.filter(Boolean))];
      assert.equal(all.length, 54); assert.equal(new Set(all.map(c => c.id)).size, 54); assert.equal(new Set(all.map(c => c.r + '-' + c.s)).size, 54);
      const p = R(S.P.length), v = G.view(S, p, now), js = JSON.stringify(v); assert(!js.includes('"tok":') && !js.includes('"know":'));
      v.P.forEach((q, o) => q.hand.forEach((c, i) => { if (c && 'r' in c) assert(S.show.includes(c.id) || S.P[p].peek?.includes(c.id) || (S.view?.p === p && S.view.id === c.id), 'kartu tertutup bocor'); }));
      if (v.drawn && 'r' in v.drawn) assert(S.from === 'pile' || S.act === p);
    }
    const lockHand = S.caller >= 0 ? JSON.stringify(S.P[S.caller].hand.map(c => c?.id)) : null, k = S.caller;
    const p = R(h), i = R(6), o = R(S.P.length), j = R(6), t = ['peek', 'ready', 'draw', 'draw', 'take', 'cancel', 'swap', 'toss', 'tempel', 'skip', 'skip', 'give', 'pick', 'no', 'ok', 'next', ...(R(12) ? [] : ['cabo'])];
    const m = { t: t[R(t.length)], i, o, j, use: !!R(4) };
    const ph = S.phase, own = S.T?.owner; if (G.act(S, p, m, now)) { if (ph === 'tempel' && own === p && m.t === 'tempel') twins++; if (ph === 'ack') acks++; }
    if (!R(400)) G.setOn(S, p, false); if (!R(60)) G.setOn(S, p, true);
    if (k >= 0 && S.caller === k && S.phase !== 'result' && S.phase !== 'over') assert.equal(JSON.stringify(S.P[k].hand.map(c => c?.id)), lockHand, 'kartu penyeru Cabo harus terkunci');
    if (!R(3)) { const d = G.nextDue(S); if (d != null) { now = Math.max(now, d); G.tick(S, now); } } now += R(200);
    if (S.phase === 'result') rounds++; if (!R(50)) S = JSON.parse(JSON.stringify(S));
    if (!R(3000) && h > 1 && !S.P[h - 1].bot) { G.leave(S, h - 1); h--; }
  }
  assert.equal(S.phase, 'over', 'permainan harus selesai'); assert(G.act(S, S.P.findIndex(q => q.id === S.host), { t: 'again' }, now));
}

// Dua kartu kembar ditempel berurutan oleh orang yang sama; pemain lain ditolak.
{
  const S = G.newRoom('T'), now = 1; ['A', 'B'].forEach(n => G.addPlayer(S, n, n)); G.act(S, 0, { t: 'start' }, now);
  for (const p of [0, 1]) for (const m of [{ t: 'peek', i: 0 }, { t: 'peek', i: 1 }, { t: 'ready' }]) G.act(S, p, m, now);
  const all = [...S.deck, ...S.pile, ...S.P.flatMap(p => p.hand)], put = (c, r) => { const x = all.find(y => y.r === r && !y.z); [c.r, c.s, x.r, x.s] = [x.r, x.s, c.r, c.s]; c.z = 1; };
  [S.P[0].hand[0], S.P[0].hand[1], S.deck.at(-1), S.P[1].hand[0]].forEach(c => put(c, 5));
  G.act(S, 0, { t: 'draw' }, now); G.act(S, 0, { t: 'toss' }, now);
  assert(G.act(S, 0, { t: 'tempel', o: 0, i: 0 }, now)); assert(!G.act(S, 1, { t: 'tempel', o: 1, i: 0 }, now)); assert(G.act(S, 0, { t: 'tempel', o: 0, i: 1 }, now));
  assert.equal(S.P[0].hand.filter(Boolean).length, 2); assert(G.act(S, 0, { t: 'skip' }, now)); assert.equal(S.turn, 1);
}

// Setiap kekuatan kartu dicoba langkah demi langkah oleh pemain manusia.
for (const [r, k] of [[7, 'peek'], [10, 'spy'], [12, 'swap'], [13, 'king']]) {
  const S = G.newRoom('T'); let now = 1; const go = (p, m) => assert(G.act(S, p, m, now), `${k}: ${m.t} ditolak`), late = () => { now = G.nextDue(S); G.tick(S, now); };
  G.addPlayer(S, 'A', 'a'); G.addPlayer(S, 'B', 'b'); go(0, { t: 'start' });
  for (const p of [0, 1]) { go(p, { t: 'peek', i: 0 }); go(p, { t: 'peek', i: 1 }); go(p, { t: 'ready' }); }
  const x = S.deck.findIndex(c => c.r === r); S.deck.push(...S.deck.splice(x, 1)); const h = p => S.P[p].hand.map(c => c.id);
  go(0, { t: 'draw' }); go(0, { t: 'toss', use: true }); go(0, { t: 'skip' }); go(1, { t: 'skip' }); assert.equal(S.phase, 'power');
  assert(!G.act(S, 1, { t: 'no' }, now)); const a = h(0), b = h(1);
  if (k === 'swap') go(0, { t: 'pick', i: 0, o: 1, j: 2 });
  else {
    go(0, k === 'peek' ? { t: 'pick', i: 3 } : { t: 'pick', o: 1, i: 2 }); assert.equal(S.phase, 'view');
    const at = v => v.P[k === 'peek' ? 0 : 1].hand[k === 'peek' ? 3 : 2]; assert('r' in at(G.view(S, 0, now))); assert(!('r' in at(G.view(S, 1, now))));
    if (k !== 'king') { go(0, { t: 'no' }); assert.equal(S.turn, 1); continue; } go(0, { t: 'swap', i: 0 });
  }
  late(); late(); assert.equal(S.phase, 'ack'); assert.equal(S.act, 1); assert.equal(h(0)[0], b[2]); assert.equal(h(1)[2], a[0]); go(1, { t: 'ok' }); assert.equal(S.turn, 1);
}
console.log('Mesin permainan lolos uji:', { langkahRondeLanjutan: rounds, tempelGanda: twins, konfirmasiTukar: acks, fase: [...phases].join(' ') });
