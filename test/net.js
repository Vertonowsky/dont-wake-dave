// node test/net.js — dwa komputery z opóźnioną siecią muszą policzyć dokładnie tę samą grę.
const assert = require('assert');
for (const f of ['net', 'sim', 'bot', 'nights']) require('../js/' + f + '.js');
const DWD = globalThis.DWD, { Sim, Bot, Lockstep, checksum } = DWD, dt = 1 / 60;

function play(night, lag, limit) {
  const side = (role) => ({ role, s: new Sim(night, { level: 1, seed: 7 }), bot: new Bot(role), l: new Lockstep(6), box: [], sums: [] });
  const A = side('D'), B = side('R'), rnd = new Sim(night, { seed: 3 });
  let waits = 0;
  for (let t = 0; t < limit * 60 && !(A.s.state === 'done' && B.s.state === 'done'); t++) for (const [me, he] of [[A, B], [B, A]]) {
    while (me.box.length && me.box[0].at <= t) me.l.take(me.box.shift().l);
    // sieć jest uporządkowana, ale nierówna: 1–lag kroków, przez JSON jak w przeglądarce
    if (me.l.wants) { const at = Math.max(t + 1 + Math.floor(rnd.rnd() * lag), he.box.length ? he.box[he.box.length - 1].at : 0); he.box.push({ at, l: JSON.parse(JSON.stringify([me.l.push(me.bot.tick(me.s, dt))])) }); }
    const two = me.l.next(); if (!two) { waits++; continue; }
    const [d, r] = me.role === 'D' ? two : [two[1], two[0]];
    me.s.tick(dt, d, r); me.s.events.length = 0; me.sums.push(checksum(me.s));
  }
  const n = Math.min(A.sums.length, B.sums.length);
  for (let k = 0; k < n; k++) assert.strictEqual(A.sums[k], B.sums[k], `rozjazd w kroku ${k}`);
  return { n, waits, a: A.s, b: B.s };
}
const t = play(DWD.TUTORIAL, 5, 240);
assert(t.a.state === 'done' && t.b.state === 'done', 'samouczek przez sieć utknął na ' + t.a.mission.step);
for (const [i, lag] of [[0, 4], [2, 9], [5, 25], [8, 6]]) { const r = play(DWD.NIGHTS[i], lag, 240); assert(r.n > 3000); console.log(`noc ${i + 1}, opóźnienie do ${lag} kroków: ${r.n} zgodnych kroków, misja ${r.a.missionIdx + 1}, czekanie ${r.waits}`); }

const evil = DWD.cleanInput({ x: 1e9, z: NaN, fx: 'a', a: 1, __proto__: { re: 0 }, sy: { seed: -5.5, m: 1e9 } });
assert.deepStrictEqual([evil.x, evil.z, evil.fx, evil.a, evil.sy.m], [2, 0, undefined, true, 99]);
assert.deepStrictEqual(DWD.cleanInput(evil), evil, 'czyszczenie musi być powtarzalne');
console.log('sieć: OK');
