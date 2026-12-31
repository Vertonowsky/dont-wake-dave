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

{ // rytm: jest margines błędu, za wczesne kliknięcie nie psuje próby, a samo stanie nie zalicza
  const none = { x: 0, z: 0 }, hit = { x: 0, z: 0, a: true, aP: true };
  const run = (tD, tR) => {
    const s = new Sim(NIGHTS[1], { level: 2 }), k = NIGHTS[1].missions.findIndex((q) => q.t === 'sync'), dt = 1 / 60;
    s.startMission(k); s.lego = []; for (const e of [s.dave, s.mate]) Object.assign(e, { x: s.m.at.x, z: s.m.at.z });
    const at = (l, c) => l.some((t) => c < t && c + dt >= t);
    for (let t = 0; t < 180; t++) { const c = s.m.clock; s.tick(dt, at(tD, c) ? hit : none, at(tR, c) ? hit : none); if (s.m.res) break; }
    return s.m.res;
  };
  assert.deepStrictEqual([run([2.2], [2.25]), run([1.85], [2.75]), run([0.5, 2.2], [2.2]), run([2.2], []), run([], []), run([0.5], [2.2])], ['super', 'ok', 'super', 'R', 'both', 'D'], 'rytm');
}

{ // każde zajęcie współlokatora da się wykonać, a zaniedbane robi hałas; w walce zdejmuje pancerz
  const still = { x: 0, z: 0 }, dt = 1 / 60;
  for (const t of ['hold', 'ask', 'panel', 'run', 'cable']) for (const work of [true, false]) {
    const s = new Sim(NIGHTS[0], { level: 2, seed: 5 }), R = new Bot('R'), ev = [];
    s.noisy = []; s.animals = []; s.lego = []; while (!s.newJob(t, false));
    for (let k = 0; k < 1700 && s.job; k++) { const i = { x: 0, z: 0 }; if (work) R.job(s, i, dt); s.tick(dt, still, i); ev.push(...s.events.splice(0).map((e) => e.type)); }
    assert(ev.includes(work ? 'jobDone' : 'jobFail'), `zajęcie ${t}, ${work ? 'praca' : 'bezczynność'}`);
  }
  for (const t of ['cable', 'panel', 'catch']) {
    const s = new Sim(NIGHTS[0], { level: 1, seed: 5 }), R = new Bot('R'); s.startMission(6); s.noisy = []; s.animals = []; s.lego = [];
    const near = s.floors.find((f) => { const l = DWD.dist(f, s.m.b); return l > 3 && l < 4 && s.los(f, s.m.b); }); Object.assign(s.dave, near); Object.assign(s.mate, near);
    while (!s.newJob(t, true)); let k = 0;
    for (; k < 780 && s.m.b.shield; k++) { const i = { x: 0, z: 0 }; if (s.job) R.job(s, i, dt); s.noise = 0; s.tick(dt, still, i); }
    assert(!s.m.b.shield && k < 779 && s.m.left > 5, `boss: ${t} nie zdjęło pancerza`);
  }
}

{ // bronie: za każdym razem gdzie indziej, zawsze osiągalne bez desek; w samouczku na stałe
  NIGHTS.forEach((n, i) => {
    const at = [1, 2, 3, 4].map((seed) => { const s = new Sim(n, { level: i + 1, seed }), w = s.items.filter((q) => !ITEMS[q.kind].tool); assert.strictEqual(w.length, n.items.length); for (const q of w) assert(s.path(s.mate, q, 'mate'), `noc ${i + 1}: ${q.kind} nieosiągalne`); return w.map((q) => [q.x, q.z]).join(); });
    assert(new Set(at).size > 2, 'bronie leżą w tych samych miejscach');
  });
  NIGHTS.forEach((n, i) => { for (let seed = 1; seed < 9; seed++) for (let k = 0; k < n.missions.length; k++) { const s = new Sim(n, { level: i + 1, seed }); s.startMission(k); const tile = s.tile, at = new Set(s.mons.map((b) => s.key(b.x, b.z))); s.tile = function (x, z) { return at.has(this.key(x, z)) ? '#' : tile.call(this, x, z); }; for (const q of s.items) if (!ITEMS[q.kind].tool) assert(s.path(s.mate, q, 'mate'), `noc ${i + 1} misja ${k + 1}: ${q.kind} za przeciwnikiem`); s.tile = tile; for (const q of s.items) if (!ITEMS[q.kind].tool) assert(s.mons.every((b) => Math.hypot(b.x - q.x, b.z - q.z) >= 2), 'broń pod bossem'); } });
  const t = [1, 2].map((seed) => JSON.stringify(new Sim(DWD.TUTORIAL, { seed }).items)); assert.strictEqual(t[0], t[1]);
  for (let seed = 1; seed < 30; seed++) { const s = new Sim(NIGHTS[3], { level: 4, seed }); s.startMission(5); const l = s.m.list; assert.deepStrictEqual([...l].sort(), [...NIGHTS[3].missions[5].list].sort()); assert(l.every((k, j) => k !== l[j - 1]), 'dwie takie same prośby pod rząd'); }
}

{ // półtorej sekundy kołysanki daje głęboki sen, w którym hałas liczy się w połowie
  const s = new Sim(NIGHTS[0], { level: 1 }); s.noise = 60; s.items = []; s.animals = []; s.noisy = []; Object.assign(s.mate, { x: s.dave.x, z: s.dave.z });
  for (let k = 0; k < 100; k++) s.tick(1 / 60, { x: 0, z: 0 }, { x: 0, z: 0, b: true });
  assert(s.deep > 13 && s.noise < 45, 'kołysanka'); const a = s.noise; s.addNoise(10, s.dave, ''); const half = s.noise - a; s.deep = 0; s.addNoise(10, s.dave, ''); assert(Math.abs(s.noise - a - half * 3) < 1e-9, 'głęboki sen');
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
