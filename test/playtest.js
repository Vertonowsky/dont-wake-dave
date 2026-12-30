// node test/playtest.js — sprawdza mapy, a potem dwa boty przechodzą całą kampanię.
const assert = require('assert');
for (const f of ['sim', 'bot', 'nights']) require('../js/' + f + '.js');
const DWD = globalThis.DWD, { Sim, Bot, NIGHTS, ITEMS } = DWD;

let bad = 0;
NIGHTS.forEach((n, i) => {
  const w = n.map[0].length;
  n.map.forEach((r, z) => { if (r.length !== w) { console.log(`noc ${i + 1} wiersz ${z}: ${r.length} zamiast ${w}`); bad++; } });
  const all = n.map.join('');
  for (const c of 'DR1234XK') if (all.split(c).length !== 2) { console.log(`noc ${i + 1}: znak ${c} musi być dokładnie raz`); bad++; }
  for (const m of n.missions) for (const k of [...(m.weak || []), ...(m.list || []), ...(m.phases || []).map((p) => p.weak)]) if (k && (!ITEMS[k] || !n.items.includes(k))) { console.log(`noc ${i + 1}: brak przedmiotu ${k}`); bad++; }
});
assert(!bad, 'błędne mapy');
NIGHTS.forEach((n, i) => {
  const s = new Sim(n, { level: i + 1 });
  s.mons = [];
  for (const f of s.floors) if (!s.path(s.spawnD, f, 'dave')) { console.log(`noc ${i + 1}: niedostępne pole ${f.x},${f.z}`); bad++; }
});

assert(!bad, 'niedostępne pola');

{ // patrzenie jest niezależne od ruchu: krok w prawo nie obraca postaci
  const v = DWD.steer(Math.PI, 1, 1); // patrzy na północ (-z): przód = -z, prawo = +x
  assert(v.x > 0.99 && v.z < -0.99, 'steer');
  const s = new Sim(NIGHTS[0], { level: 1 }), e = s.dave, still = { x: 0, z: 0 };
  s.tick(1 / 60, { ...DWD.steer(Math.PI, 0, 1), fx: 0, fz: -1 }, still);
  assert(e.fx === 0 && e.fz === -1 && e.vx > 0, 'krok w bok');
}

{ // samouczek: boty przechodzą go w całości, a bezczynny gracz nie idzie dalej
  const run = (D, R, sec) => { const s = new Sim(DWD.TUTORIAL), dt = 1 / 60; while (s.state !== 'done' && s.time < sec) s.tick(dt, D.tick(s, dt), R.tick(s, dt)); return s; };
  const afk = { tick: () => ({ x: 0, z: 0 }) }, done = run(new Bot('D'), new Bot('R'), 180);
  assert(done.state === 'done' && !done.wakes, 'samouczek utknął na ' + done.mission.step);
  assert.strictEqual(run(new Bot('D'), afk, 60).mission.step, 'walk');
  const i = DWD.TUTORIAL.missions.map((m) => m.step);
  for (const k of i) { // każdy krok czeka na właściwego gracza
    const s = new Sim(DWD.TUTORIAL), dt = 1 / 60, who = ['hit', 'dodge', 'quiet', 'shoot'].includes(k) ? 'D' : 'R', B = new Bot(who === 'D' ? 'R' : 'D');
    s.startMission(i.indexOf(k)); if (k === 'shoot') s.dave.weapon = 'banana';
    for (let t = 0; t < 1800; t++) s.tick(dt, who === 'D' ? afk.tick() : B.tick(s, dt), who === 'R' ? afk.tick() : B.tick(s, dt));
    assert.strictEqual(s.mission.step, k, 'krok zaliczył się sam');
  }
}

const only = process.argv[2] ? [+process.argv[2] - 1] : NIGHTS.map((_, i) => i);
const seeds = +process.argv[3] || 3;
let sum = 0, failed = 0;
for (const i of only) for (let seed = 1; seed <= seeds; seed++) {
  const s = new Sim(NIGHTS[i], { level: i + 1, seed: seed * 77 }), D = new Bot('D'), R = new Bot('R'), dt = 1 / 60;
  const times = []; let last = 0, per = {};
  while (s.state !== 'done' && s.time - last < 600) {
    s.tick(dt, D.tick(s, dt), R.tick(s, dt));
    for (const e of s.events) {
      if (e.type === 'missionDone') { times.push(s.mission.t && Math.round(s.time - last)); last = s.time; }
      if (e.type === 'noise') per[e.txt] = (per[e.txt] || 0) + e.n;
    }
    s.events.length = 0;
    assert(Number.isFinite(s.dave.x + s.dave.z + s.mate.x + s.mate.z + s.noise), 'NaN');
  }
  const ok = s.state === 'done';
  if (!ok) failed++;
  sum += s.time;
  console.log(`noc ${i + 1} seed ${seed}: ${ok ? 'OK' : 'UTKNĘŁO na ' + s.mission.t + ' ' + JSON.stringify({ d: [s.dave.x, s.dave.z], r: [s.mate.x, s.mate.z], hold: s.mate.hold && s.mate.hold.kind, need: s.m.need, wants: s.wants, weapon: s.dave.weapon, noise: s.noise })} ${(s.time / 60).toFixed(1)} min, pobudki ${s.wakes}, misje [${times}]`);
  if (!ok) console.log(per);
}
console.log(`średnio cała kampania botów: ${(sum / seeds / 60).toFixed(0)} min, porażki: ${failed}`);
process.exit(failed ? 1 : 0);
