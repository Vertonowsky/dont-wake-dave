// Cała logika gry. Bez grafiki i bez DOM: działa w przeglądarce, Electronie i w testach Node.
(function (g) {
  const DWD = (g.DWD = g.DWD || {});

  // real = co widzi współlokator, dream = co widzi Dave
  DWD.ITEMS = {
    slipper:  { real: 'Kapeć', dream: 'Miecz Przeznaczenia', re: '🩴', de: '⚔️', dmg: 1, noise: 5, range: 1.45 },
    banana:   { real: 'Banan', dream: 'Pistolet laserowy', re: '🍌', de: '🔫', dmg: 1, noise: 3, shot: 'laser' },
    pan:      { real: 'Patelnia', dream: 'Młot Gromów', re: '🍳', de: '🔨', dmg: 3, noise: 13, range: 1.6 },
    umbrella: { real: 'Parasol', dream: 'Tarcza Niebios', re: '☂️', de: '🛡️', dmg: 1, noise: 4, range: 1.5, shield: true },
    dryer:    { real: 'Suszarka', dream: 'Smoczy miotacz', re: '💨', de: '🔥', dmg: 1.4, noise: 5, shot: 'fire' },
    fish:     { real: 'Mrożony dorsz', dream: 'Lodowa Klinga', re: '🐟', de: '❄️', dmg: 1.7, noise: 4, range: 1.6 },
    paper:    { real: 'Papier toaletowy', dream: 'Lasso Światłości', re: '🧻', de: '➰', dmg: 1, noise: 1, shot: 'paper' },
    duster:   { real: 'Szczotka do WC', dream: 'Berło Królów', re: '🪠', de: '👑', dmg: 1.6, noise: 5, range: 1.6 },
    baguette: { real: 'Bagietka', dream: 'Kopia Rycerska', re: '🥖', de: '🔱', dmg: 1.4, noise: 3, range: 2.2 },
    pillow:   { real: 'Poduszka', dream: 'Obłok Ciszy', re: '🛏️', de: '☁️', tool: true },
    plank:    { real: 'Deska', dream: 'Kryształowy most', re: '🪵', de: '💎', tool: true },
  };
  const ITEMS = DWD.ITEMS;
  DWD.PAD_COLORS = ['', '#ff5a5f', '#3fa7ff', '#ffd23f', '#4cd97b'];
  DWD.PAD_NAMES = ['', 'czerwony ▲', 'niebieski ●', 'żółty ■', 'zielony ✚'];
  DWD.PAD_SYM = ['', '▲', '●', '■', '✚'];
  const DIRS = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
  DWD.DIRS = DIRS;

  // Gra przez internet wymaga identycznych wyników na obu komputerach, a przeglądarki różnią się ostatnim bitem tych funkcji.
  const hypot = (a, b) => Math.sqrt(a * a + b * b), sin = (v) => Math.fround(Math.sin(v)), cos = (v) => Math.fround(Math.cos(v)), atan2 = (a, b) => Math.fround(Math.atan2(a, b));
  const DS = 3.3, RS = 4.2, RAD = 0.3;
  const dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
  // Zajęcia współlokatora. W walce z bossem ich wykonanie zdejmuje pancerz (cable, panel, catch), poza nią to nocne wypadki.
  DWD.JOBS = {
    hold: { re: '🍽️', name: 'Stos talerzy się wali!', tip: 'Podejdź i trzymaj', sec: 18, fail: 'TALERZE!' },
    panel: { re: '⚡', name: 'Bezpieczniki iskrzą!', tip: 'Naciskaj tylko na zielonym', sec: 20, fail: 'BUCH! KORKI!' },
    ask: { re: '😠', name: 'Sąsiad się awanturuje!', tip: 'Podejdź i wybierz dobrą wymówkę', sec: 20, fail: 'SĄSIAD WALI W ŚCIANĘ!' },
    run: { re: '🐹', name: 'Chomik uciekł!', tip: 'Dogoń go', sec: 24, fail: 'CHOMIK W GARNKACH!' },
    cable: { re: '🔌', name: 'Trzy kable, jeden iskrzy!', tip: 'Zapytaj Dave’a o kolor', sec: 26, fail: 'ZWARCIE!' },
    catch: { re: '🥛', name: 'Złap 3 pociski na klatę', tip: 'Zasłaniaj Dave’a, potem odrzuć' },
  };
  DWD.ASK = [ // [pytanie, dobra odpowiedź, zła]
    ['„Co to za hałasy?!”', 'Film oglądamy', 'Dave bije smoka'], ['„Wie pan, która jest godzina?!”', 'Już ściszam', 'Pora na bossa'], ['„Kto tam tak tupie?”', 'Kot. Duży kot', 'Czterysta goblinów'],
    ['„Dzwonię na policję!”', 'Przyniosę ciasto', 'Pozdrowić ich'], ['„Wiercicie po nocy?!”', 'To blender, już koniec', 'Nie, to młot'], ['„Czemu on śpiewa o koronie?”', 'Ćwiczy do chóru', 'Bo jest królem'],
  ];
  const JOBS = DWD.JOBS, CHORES = ['hold', 'ask', 'panel', 'run', 'cable'], BOSSJOBS = ['cable', 'panel', 'catch'], NOJOBS = ['learn', 'boss', 'sync', 'dance'];
  const SOLID = new Set(['#', '_', 'T', 'S', 'C', 'O', 'V', 'N']);

  // „przód” i „w prawo” gracza patrzącego w kierunku yaw -> osie świata
  DWD.steer = (yaw, fwd, str) => ({ x: Math.sin(yaw) * fwd - Math.cos(yaw) * str, z: Math.cos(yaw) * fwd + Math.sin(yaw) * str });

  class Sim {
    constructor(night, opt = {}) {
      this.night = night;
      this.lvl = opt.level || 1; // 1..10, skaluje trudność
      this.seed = (opt.seed || 1) >>> 0;
      this.events = [];
      this.nid = 1;
      this.time = 0;
      this.noise = 0; this.quiet = 0; this.deep = 0; // deep = ile jeszcze sekund głębokiego snu po kołysance
      this.wakes = 0; this.fails = 0; this.duckFound = false;
      this.discovered = new Set();
      this.state = 'play'; // play | wake | done
      this.missionIdx = 0;
      this.parse();
      this.startMission(0);
    }
    rnd() { // mulberry32
      let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
    emit(type, d = {}) { this.events.push(Object.assign({ type }, d)); }
    id() { return this.nid++; }

    // ---------- mapa ----------
    parse() {
      const rows = this.night.map;
      this.h = rows.length; this.w = rows[0].length;
      this.grid = rows.map((r) => r.split(''));
      this.spots = {}; this.floors = [];
      for (let z = 0; z < this.h; z++) for (let x = 0; x < this.w; x++) {
        const c = this.grid[z][x];
        (this.spots[c] = this.spots[c] || []).push({ x, z });
        if (!SOLID.has(c) && c !== '~' && c !== '|') this.floors.push({ x, z });
      }
      const s = (c) => this.spots[c] || [];
      this.bridges = new Set();
      this.gateOpen = false;
      this.spawnD = { ...s('D')[0] }; this.spawnR = { ...s('R')[0] };
      this.dave = { ...this.spawnD, fx: 0, fz: 1, weapon: 'slipper', cd: 0, dash: 0, dashCd: 0, hurt: 0, vx: 0, vz: 0, safe: { ...this.spawnD }, swing: 0 };
      this.mate = { ...this.spawnR, fx: 0, fz: 1, hold: null, vx: 0, vz: 0, lull: false };
      this.vases = s('V').map((p) => ({ id: this.id(), ...p, wob: 0, broken: false }));
      this.noisy = s('N').map((p) => ({ id: this.id(), ...p, on: false }));
      this.pads = [1, 2, 3, 4].filter((n) => this.spots[n]).map((n) => ({ id: this.id(), n, ...s(String(n))[0], lit: 0 }));
      this.ducks = s('K').map((p) => ({ id: this.id(), ...p }));
      this.animals = s('A').map((p) => ({ id: this.id(), ...p, hx: p.x, hz: p.z, calm: 0, cd: 0, vx: 0, vz: 0 }));
      const w = s('W');
      this.guards = w.length ? [{ id: this.id(), ...w[0], fx: 0, fz: 1, way: 0, talk: 0, sees: false, vx: 0, vz: 0 }] : [];
      this.items = []; this.lego = []; this.crystals = []; this.mons = []; this.shots = []; this.zones = []; this.ghosts = []; this.pals = [];
      this.resetItems();
      this.nextRing = 14; this.job = null; this.nextJob = 12; this.bag = [];
    }
    resetItems() {
      const s = (c) => this.spots[c] || [];
      this.items = []; this.bridges.clear();
      const add = (kind, p) => this.items.push({ id: this.id(), kind, x: p.x, z: p.z, y: 0, fly: null });
      this.night.items.forEach((k, i) => add(k, s('i')[i] || this.freeFloor()));
      s('o').forEach((p) => add('pillow', p));
      s('p').forEach((p) => add('plank', p));
      this.dave.weapon = 'slipper'; this.mate.hold = null;
    }
    // Bronie leżą za każdym razem gdzie indziej, ale zawsze tam, dokąd współlokator dojdzie bez kładzenia desek. Samouczek ma stałe miejsca.
    scatter() {
      if (this.night === DWD.TUTORIAL) return;
      const r = this.mate, list = this.items.filter((i) => !ITEMS[i.kind].tool && !i.fly);
      const start = { x: Math.round(r.x), z: Math.round(r.z) }, seen = new Set([start, ...this.mons].map((p) => this.key(p.x, p.z))), all = [start]; // przeciwnik w drzwiach zamyka pokój, więc liczy się jak ściana
      for (const p of all) for (const [dx, dz] of Object.values(DIRS)) {
        const x = p.x + dx, z = p.z + dz, k = this.key(x, z);
        if (!seen.has(k) && !this.solidFor(x, z, true)) { seen.add(k); all.push({ x, z }); }
      }
      const free = all.filter((p) => !/[1-4DRPWK~|]/.test(this.tile(p.x, p.z)) && !this.mons.some((m) => dist(m, p) < 2)); // pod bossem nic nie widać
      if (free.length) for (const it of list) for (let k = 0; k < 30; k++) { // z każdą próbą zadowala się mniejszym odstępem
        const p = this.pick(free), gap = Math.max(0.8, 6 - k * 0.2);
        if (k < 29 && (dist(p, r) < 2 || this.items.some((o) => o !== it && dist(o, p) < (list.includes(o) ? gap : 0.8)))) continue;
        it.x = p.x; it.z = p.z; break;
      }
    }
    tile(x, z) { const r = this.grid[Math.round(z)]; return (r && r[Math.round(x)]) || '#'; }
    key(x, z) { return Math.round(x) + ',' + Math.round(z); }
    isGap(x, z) { return this.tile(x, z) === '~' && !this.bridges.has(this.key(x, z)); }
    solidFor(x, z, mate) { return SOLID.has(this.tile(x, z)) || (mate && this.isGap(x, z)); }
    freeFloor(far, min = 0) {
      let best = null;
      for (let i = 0; i < 60; i++) {
        const f = this.pick(this.floors);
        best = best || f;
        if (/[1-4DRPWK]/.test(this.grid[f.z][f.x])) continue;
        if (far && dist(f, far) < min) continue;
        if (this.items && this.items.some((i) => dist(i, f) < 0.8)) continue;
        if (this.mons && [...this.mons, ...this.crystals, ...this.lego].some((m) => dist(m, f) < 1.5)) continue;
        return { ...f };
      }
      return { ...best };
    }
    move(e, dx, dz, mate, r = RAD) {
      const n = Math.max(1, Math.ceil(hypot(dx, dz) / 0.2));
      let hit = false;
      for (let i = 0; i < n; i++) {
        e.x += dx / n; e.z += dz / n;
        const cx = Math.round(e.x), cz = Math.round(e.z);
        for (let tz = cz - 1; tz <= cz + 1; tz++) for (let tx = cx - 1; tx <= cx + 1; tx++) {
          if (!this.solidFor(tx, tz, mate)) continue;
          const px = Math.max(tx - 0.5, Math.min(e.x, tx + 0.5)), pz = Math.max(tz - 0.5, Math.min(e.z, tz + 0.5));
          const ox = e.x - px, oz = e.z - pz, d = hypot(ox, oz);
          if (d < r) {
            hit = true;
            if (d > 1e-5) { e.x = px + (ox / d) * r; e.z = pz + (oz / d) * r; }
            else { e.x -= dx / n; e.z -= dz / n; }
          }
        }
      }
      return hit;
    }
    los(a, b) {
      const n = Math.ceil(dist(a, b) * 4);
      for (let i = 1; i < n; i++) if (SOLID.has(this.tile(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n))) return false;
      return true;
    }

    // ---------- hałas ----------
    muffled(p, r = 1.8) { return this.items.some((i) => i.kind === 'pillow' && !i.fly && dist(i, p) < r); }
    addNoise(n, p, txt, muff) {
      if (this.state !== 'play') return;
      if (muff && this.muffled(p)) { n *= 0.3; txt = 'puf'; }
      n *= 0.8 * (this.deep > 0 ? 0.5 : 1) * (this.fails >= 3 ? 0.65 : 1); // po trzech pobudkach w tej samej misji Dave śpi mocniej
      this.noise += n; this.quiet = 0;
      if (n >= 1) this.emit('noise', { n, x: p.x, z: p.z, txt });
      if (this.noise >= 100) this.wake();
    }
    leak(perSec, dt) { this.noise += perSec * dt * (this.deep > 0 ? 0.5 : 1); this.quiet = 0; } // hałas ciągły
    calm(n, p) { // każda pożyteczna rzecz współlokatora uspokaja Dave'a, nie tylko śpiew
      if (this.noise >= 3) this.emit('calm', { n: Math.min(n, this.noise), x: p.x, z: p.z });
      this.noise = Math.max(0, this.noise - n);
    }
    wake() {
      this.deep = 0; this.noise = 100; this.state = 'wake'; this.wakeT = 3.6; this.wakes++; this.fails++;
      this.emit('wake');
    }

    // ---------- misje ----------
    get mission() { return this.night.missions[this.missionIdx]; }
    startMission(i) {
      this.missionIdx = i;
      const m = this.mission;
      this.m = { t: 0 };
      this.noise = Math.min(this.noise, 25); this.state = 'play';
      this.mons = []; this.shots = []; this.zones = []; this.ghosts = []; this.crystals = []; this.pals = [];
      this.vases.forEach((v) => { v.wob = 0; v.broken = false; });
      this.noisy.forEach((n) => (n.on = false));
      this.nextRing = 12 + this.rnd() * 6;
      this.job = null; this.nextJob = 7 + this.rnd() * 5; this.mate.zap = 0;
      this.guards.forEach((q) => (q.talk = 5));
      this.lego = [];
      const legos = Math.min(9, 2 + Math.floor(this.lvl * 0.7));
      for (let k = 0; k < legos; k++) this.lego.push({ id: this.id(), ...this.freeFloor(this.dave, 2.5) });
      MISSIONS[m.t].start(this, this.m, m);
      this.scatter(); if (i) this.emit('scatter');
      this.emit('mission', { i });
    }
    restartMission() {
      this.resetItems();
      // deski wracają na swoje miejsca, więc gracze też wracają na początek mapy, żeby nikt nie utknął za dziurą
      Object.assign(this.dave, this.spawnD, { hurt: 0, dash: 0, safe: { ...this.spawnD } });
      Object.assign(this.mate, this.spawnR);
      this.emit('restart');
      this.noise = 0;
      this.startMission(this.missionIdx);
    }
    completeMission() {
      this.emit('missionDone', { i: this.missionIdx });
      this.fails = 0; this.bossPhase = 0; // checkpoint fazy bossa
      if (this.missionIdx + 1 >= this.night.missions.length) { this.state = 'done'; this.emit('nightDone'); }
      else { this.noise *= 0.4; this.startMission(this.missionIdx + 1); }
    }
    needItem() { return this.state === 'play' ? this.m.need || null : null; } // broń, której Dave teraz potrzebuje
    progress() { return MISSIONS[this.mission.t].prog(this, this.m, this.mission); }
    targets() { return MISSIONS[this.mission.t].targets(this, this.m, this.mission); }

    // ---------- krok ----------
    tick(dt, inD, inR) {
      if (this.state === 'done') return;
      this.time += dt;
      if (this.state === 'wake') {
        this.wakeT -= dt;
        if (this.wakeT <= 0) this.restartMission();
        return;
      }
      this.m.t += dt;
      const def = this.mission, frozen = !!this.m.freeze;
      this.gateOpen = !!this.m.b || (this.spots.P || []).some((p) => dist(p, this.mate) < 0.7); // w walce z bossem współlokator ma co innego do roboty niż stać na płytce
      this.tickDave(dt, inD, frozen);
      this.tickMate(dt, inR, frozen);
      this.tickWorld(dt);
      if (this.state !== 'play') return;
      if (MISSIONS[def.t].tick(this, this.m, def, dt, inD, inR)) return this.completeMission();
      if (this.state !== 'play') return;
      this.quiet += dt;
      this.deep -= dt;
      if (this.m.step !== 'lull') this.noise = Math.max(0, this.noise - (this.quiet > 1 ? 3.5 : 0.7) * dt);
    }
    walk(e, i, speed, dt) {
      const l = hypot(i.x, i.z), k = l > 1 ? 1 / l : 1;
      const a = Math.min(1, dt * 12);
      e.vx += (i.x * k * speed - e.vx) * a; e.vz += (i.z * k * speed - e.vz) * a;
      if (i.fx !== undefined) { e.fx = i.fx; e.fz = i.fz; } // gracz patrzy niezależnie od ruchu
      else if (l > 0.2) { e.fx = i.x / l; e.fz = i.z / l; } // boty patrzą tam, dokąd idą
    }
    tickDave(dt, i, frozen) {
      const d = this.dave;
      d.cd -= dt; d.dashCd -= dt; d.hurt -= dt; d.swing -= dt;
      let sp = DS * (this.pals.some((p) => p.held) ? 0.72 : 1) * (this.mate.lull ? 0.45 : 1);
      if (i.bP && d.dashCd <= 0 && !frozen) { const l = hypot(i.x, i.z); d.ux = l > 0.2 ? i.x / l : d.fx; d.uz = l > 0.2 ? i.z / l : d.fz; d.dash = 0.2; d.dashCd = 0.9; this.emit('dash'); }
      if (d.dash > 0) { d.dash -= dt; d.vx = d.ux * 10; d.vz = d.uz * 10; }
      else this.walk(d, frozen ? { x: 0, z: 0, fx: i.fx, fz: i.fz } : i, sp, dt);
      this.belt(d, dt);
      this.move(d, d.vx * dt, d.vz * dt, false);
      for (const m of this.mons) this.pushOut(d, m, m.r + RAD);
      if (i.a && d.cd <= 0 && !frozen && !this.pals.some((p) => p.held)) this.attack();
      // dziura
      if (this.isGap(d.x, d.z)) {
        this.emit('fall', { x: d.x, z: d.z });
        this.addNoise(28, d, 'ŁUBUDU!');
        d.x = d.safe.x; d.z = d.safe.z; d.vx = d.vz = 0; d.hurt = 1; d.dash = 0;
      } else if (this.tile(d.x, d.z) === '|' && !this.gateOpen) {
        this.emit('zap', { x: d.x, z: d.z });
        this.addNoise(22, d, 'BZZZT! ALARM!');
        d.x = d.safe.x; d.z = d.safe.z; d.vx = d.vz = 0; d.hurt = 1; d.dash = 0;
      } else if (this.tile(d.x, d.z) !== '|' && this.tile(d.x, d.z) !== '~') d.safe = { x: Math.round(d.x), z: Math.round(d.z) };
    }
    belt(e, dt) {
      const c = this.tile(e.x, e.z), v = { '>': [1.7, 0], '<': [-1.7, 0] }[c];
      if (v) this.move(e, v[0] * dt, v[1] * dt, e === this.mate);
    }
    pushOut(e, o, r) {
      const dx = e.x - o.x, dz = e.z - o.z, d = hypot(dx, dz);
      if (d < r && d > 1e-4) this.move(e, (dx / d) * (r - d), (dz / d) * (r - d), e === this.mate);
    }
    attack() {
      const d = this.dave, w = ITEMS[d.weapon];
      d.cd = w.shot ? 0.5 : 0.42; d.swing = 0.22;
      this.emit('swing', { weapon: d.weapon });
      if (w.shot) {
        // lekkie celowanie w najbliższego wroga, bo gra się bez myszy
        let fx = d.fx, fz = d.fz, best = 0.75;
        for (const m of [...this.mons, ...this.ghosts]) {
          const l = dist(m, d), c = l < 7 && l > 0.1 ? ((m.x - d.x) * d.fx + (m.z - d.z) * d.fz) / l : 0;
          if (c > best) { best = c; fx = (m.x - d.x) / l; fz = (m.z - d.z) / l; }
        }
        this.shots.push({ id: this.id(), mine: true, kind: w.shot, weapon: d.weapon, x: d.x + fx * 0.4, z: d.z + fz * 0.4, vx: fx * 9, vz: fz * 9, ttl: w.shot === 'fire' ? 0.42 : 0.75 });
        return;
      }
      for (const m of [...this.mons]) if (this.inArc(m, w.range + m.r - 0.3)) this.hitMon(m, d.weapon);
      for (const q of [...this.ghosts]) if (this.inArc(q, w.range + 0.4)) this.killGhost(q, true);
      for (const v of this.vases) if (!v.broken && this.inArc(v, w.range)) v.wob += 0.45;
    }
    inArc(o, r) {
      const d = this.dave, l = dist(o, d);
      return l < r && (l < 0.6 || ((o.x - d.x) * d.fx + (o.z - d.z) * d.fz) / l > 0.35);
    }
    hitMon(m, weapon) {
      const w = ITEMS[weapon];
      if (m.stun > 0 && m.flee) return;
      const ok = !m.weak || m.weak === weapon;
      if (m.shield) this.emit('block', { x: m.x, z: m.z, txt: 'PANCERZ!' });
      else if (!ok) this.emit('block', { x: m.x, z: m.z, txt: 'ODPORNY!' });
      else { m.hp -= w.dmg; m.flash = 0.15; m.stun = 0.7; this.emit('hit', { x: m.x, z: m.z, boss: !!m.boss }); }
      this.addNoise(w.noise * (ok && !m.shield ? 1 : 0.4), m, this.pick(['ŁUP!', 'BUM!', 'TRZASK!', 'DZYŃ!']), true);
      if (m.hp <= 0 && !m.boss) { this.mons.splice(this.mons.indexOf(m), 1); this.emit('kill', { x: m.x, z: m.z }); }
    }
    killGhost(q, byDave) {
      const k = this.ghosts.indexOf(q);
      if (k < 0) return;
      this.ghosts.splice(k, 1);
      this.emit('kill', { x: q.x, z: q.z });
      if (byDave) this.addNoise(1.5, q, 'pac');
    }
    hurtDave(n, txt) {
      const d = this.dave;
      if (d.hurt > 0) return;
      d.hurt = 0.8;
      this.emit('hurt', { x: d.x, z: d.z });
      this.addNoise(n, d, txt);
    }

    front() { const r = this.mate; return { x: Math.round(r.x + r.fx * 0.9), z: Math.round(r.z + r.fz * 0.9) }; }
    gapNear() {
      // pole przed graczem albo najbliższa dziura w zasięgu ręki
      const f = this.front(), r = this.mate;
      if (this.isGap(f.x, f.z)) return f;
      const cx = Math.round(r.x), cz = Math.round(r.z);
      let best = null, bd = 1.25;
      for (const [dx, dz] of Object.values(DIRS)) {
        const p = { x: cx + dx, z: cz + dz };
        if (this.isGap(p.x, p.z) && dist(p, r) < bd) { bd = dist(p, r); best = p; }
      }
      return best;
    }
    tickMate(dt, i, frozen) {
      const r = this.mate, d = this.dave;
      r.zap -= dt;
      this.walk(r, frozen || r.zap > 0 ? { x: 0, z: 0, fx: i.fx, fz: i.fz } : i, RS * (r.hold && r.hold.kind === 'plank' ? 0.85 : 1) * (r.lull ? 0.4 : 1), dt);
      this.belt(r, dt);
      this.move(r, r.vx * dt, r.vz * dt, true);
      for (const m of this.mons) this.pushOut(r, m, m.r + RAD);
      r.lull = false;
      if (frozen) return;
      this.tickJob(dt, i);
      if (i.aP && !this.answer(true)) this.grab();
      if (i.bP && !this.interact() && r.hold) this.throwItem();
      if (i.b && !r.hold && dist(r, d) < 2.4 && !this.usable()) {
        r.lull = true; this.noise = Math.max(0, this.noise - 13 * dt);
        r.sung = (r.sung || 0) + dt; if (r.sung > 1.5) { if (this.deep <= 0) this.emit('deep', { x: d.x, z: d.z }); this.deep = 14; } // krótka kołysanka wystarcza na dłużej
        if (Math.floor(this.time * 2) !== Math.floor((this.time - dt) * 2)) this.emit('lull', { x: r.x, z: r.z });
      }
      if (!r.lull) r.sung = 0;
      for (const l of [...this.lego]) if (dist(l, r) < 0.6) { this.calm(3, l); this.lego.splice(this.lego.indexOf(l), 1); this.emit('pickup', { x: l.x, z: l.z, txt: 'sprzątnięte' }); }
      for (const q of [...this.ghosts]) if (dist(q, r) < 0.75) { this.killGhost(q, false); this.caught(); }
      for (const k of [...this.ducks]) if (dist(k, r) < 0.7) { this.ducks.splice(this.ducks.indexOf(k), 1); this.duckFound = true; this.emit('duck', { x: k.x, z: k.z }); }
    }
    bridgeAhead() { // most przed współlokatorem, który można podnieść
      const f = this.front(), k = this.key(f.x, f.z);
      return this.bridges.has(k) && this.key(this.mate.x, this.mate.z) !== k && this.key(this.dave.x, this.dave.z) !== k ? k : null;
    }
    itemAhead() { // rzecz, którą współlokator teraz podniesie
      const r = this.mate;
      let best = null, bd = 1.25;
      for (const it of this.items) {
        const l = dist(it, r) + (this.time - it.dropT < 4 ? 1.2 : 0) // świeżo odłożone rzeczy ustępują innym, więc kolejne naciśnięcia przechodzą przez całą kupkę
          - (this.items.length > 1 && (it.x - r.x) * r.fx + (it.z - r.z) * r.fz > 0 ? 0.3 : 0); // pierwszeństwo ma to, na co patrzy
        if (!it.fly && l < bd) { best = it; bd = l; }
      }
      return best;
    }
    grab() {
      const r = this.mate, d = this.dave;
      if (r.hold) {
        const it = r.hold, info = ITEMS[it.kind];
        if (!info.tool && dist(r, d) < 1.7) {
          const old = d.weapon;
          d.weapon = it.kind; r.hold = null;
          if (old !== 'slipper') this.items.push({ id: this.id(), kind: old, x: r.x, z: r.z, y: 0, fly: null });
          const isNew = !this.discovered.has(it.kind);
          this.discovered.add(it.kind);
          this.calm(5, d); this.emit('give', { kind: it.kind, isNew, x: d.x, z: d.z });
          return;
        }
        if (it.kind === 'plank') {
          const f = this.gapNear();
          if (f) { this.bridges.add(this.key(f.x, f.z)); r.hold = null; this.emit('plank', f); return; }
        }
        r.hold = null; it.x = r.x; it.z = r.z; this.items.push(it); it.dropT = this.time;
        this.emit('drop', { x: r.x, z: r.z });
        return;
      }
      const best = this.itemAhead();
      if (best) { this.items.splice(this.items.indexOf(best), 1); r.hold = best; this.emit('grab', { x: r.x, z: r.z, kind: best.kind }); return; }
      const k = this.bridgeAhead();
      if (k) {
        this.bridges.delete(k); r.hold = { id: this.id(), kind: 'plank', x: 0, z: 0, y: 0, fly: null }; this.emit('grab', { x: r.x, z: r.z, kind: 'plank' });
      }
    }
    throwItem() {
      const r = this.mate, it = r.hold;
      if (it.kind === 'plank') return;
      let t = 0;
      for (let k = 0.5; k <= 4.5; k += 0.25) {
        const x = r.x + r.fx * k, z = r.z + r.fz * k, c = this.tile(x, z);
        if (c === '#' || c === '_') break;
        if (!SOLID.has(c) && c !== '~') t = k;
      }
      if (!t) return;
      r.hold = null;
      it.fly = { x0: r.x, z0: r.z, x1: Math.round(r.x + r.fx * t), z1: Math.round(r.z + r.fz * t), t: 0 };
      it.x = r.x; it.z = r.z; this.items.push(it);
      this.emit('throw');
    }
    usable() { // z czym współlokator może teraz wejść w interakcję
      const r = this.mate;
      const near = (l, d) => l.find((o) => dist(o, r) < d);
      const ring = near(this.noisy.filter((n) => n.on), 1.6);
      if (ring) return { t: 'ring', o: ring, txt: 'Ucisz' };
      if (this.m.padsFor === 'R') { const p = near(this.pads, 1.1); if (p) return { t: 'pad', o: p, txt: 'Przełącz' }; }
      const jb = this.jobNear(); if (jb) return jb;
      const gd = near(this.guards.filter((q) => q.talk <= 0), 2.2);
      if (gd) return { t: 'guard', o: gd, txt: 'Zagadaj' };
      const an = near(this.animals.filter((q) => q.calm <= 0), 1.5);
      if (an) return { t: 'pet', o: an, txt: 'Pogłaszcz' };
      const b = this.m.b;
      if (b && !b.shield && !r.hold && dist(b, r) < 2) return { t: 'grip', o: b, txt: 'Trzymaj go!' };
      return null;
    }
    interact() {
      const u = this.usable();
      if (!u) return false;
      if (u.t === 'ring') { u.o.on = false; this.calm(7, u.o); this.emit('silence', u.o); }
      if (u.t === 'pad') MISSIONS.simon.press(this, this.m, this.mission, u.o);
      if (u.t === 'guard') { this.calm(4, u.o); u.o.talk = 8; u.o.sees = false; this.emit('talk', u.o); }
      if (u.t === 'job') this.pressJob(u.o);
      if (u.t === 'pet') { this.calm(5, u.o); u.o.calm = 18; this.emit('pet', u.o); }
      return true;
    }

    // ---------- zajęcia współlokatora ----------
    jobSpot(min, not = []) { // wolne pole, do którego współlokator ma teraz niedaleką drogę
      for (let k = 0; k < 14; k++) {
        const p = this.freeFloor(this.mate, min), q = !not.some((o) => dist(o, p) < 1.6) && !(this.m.b && dist(this.m.b, p) < 2.4) && this.path(this.mate, p, 'mate');
        if (q && q.length && q.length < 26) return p;
      }
      return null;
    }
    newJob(t, boss) {
      const j = { id: this.id(), t, boss, k: 0, n: { hold: 2, ask: 1, run: 1, cable: 1, panel: boss ? 4 : 3, catch: 3 }[t], left: boss ? 99 : JOBS[t].sec, max: JOBS[t].sec, on: false, flip: 0.8, vx: 0, vz: 0, x: 0, z: 0 };
      if (t === 'cable') {
        j.opts = [];
        const skip = 1 + Math.floor(this.rnd() * 4);
        for (const c of [1, 2, 3, 4].filter((n) => n !== skip)) { const p = this.jobSpot(2, j.opts); if (p) j.opts.push({ id: this.id(), c, ...p }); }
        if (j.opts.length < 2) return false;
        j.c = this.pick(j.opts).c; j.x = j.opts[0].x; j.z = j.opts[0].z;
      } else if (boss) Object.assign(j, { x: this.m.b.x, z: this.m.b.z });
      else { const p = this.jobSpot(3); if (!p) return false; Object.assign(j, p); }
      if (t === 'ask') { j.q = Math.floor(this.rnd() * DWD.ASK.length); j.good = this.rnd() < 0.5; } // good = dobra odpowiedź jest pod pierwszym przyciskiem
      this.job = j; this.emit('job', { t, boss, x: j.x, z: j.z });
      return true;
    }
    jobNear() {
      const j = this.job, r = this.mate; if (!j) return null;
      const u = (o, txt) => ({ t: 'job', o, txt });
      if (j.t === 'cable') { const o = j.opts.find((q) => dist(q, r) < 1.4); return o ? u(o, 'Wyrwij kabel ' + DWD.PAD_SYM[o.c]) : null; }
      if (j.t === 'catch') return j.k >= j.n && dist(this.m.b, r) < 7 ? u(this.m.b, 'Odrzuć w niego!') : null;
      if (j.t === 'run' || dist(j, r) > (j.boss ? 2.1 : 1.6)) return null;
      return u(j, j.t === 'panel' ? (j.on ? 'TERAZ!' : 'Czekaj na zielone…') : j.t === 'hold' ? 'Trzymaj!' : DWD.ASK[j.q][j.good ? 2 : 1]);
    }
    answer(first) {
      const j = this.job; if (!j || j.t !== 'ask' || !this.jobNear()) return false;
      if (first === j.good) this.endJob();
      else { this.emit('jobMiss', { t: j.t, x: j.x, z: j.z }); this.addNoise(9, j, 'COOO?!'); j.q = (j.q + 1) % DWD.ASK.length; j.good = this.rnd() < 0.5; }
      return true;
    }
    pressJob(o) {
      const j = this.job;
      if (j.t === 'ask') this.answer(false);
      if (j.t === 'catch') { const b = this.m.b, r = this.mate, l = dist(b, r) || 1; this.shots.push({ id: this.id(), mine: true, dud: true, kind: 'bad', x: r.x, z: r.z, vx: ((b.x - r.x) / l) * 11, vz: ((b.z - r.z) / l) * 11, ttl: l / 11 }); this.endJob(); }
      if (j.t === 'cable') {
        if (o.c === j.c) return this.endJob();
        j.opts.splice(j.opts.indexOf(o), 1); this.mate.zap = 0.5; this.emit('jobMiss', { t: j.t, x: o.x, z: o.z }); this.addNoise(7, o, 'NIE TEN KABEL!');
      }
      if (j.t === 'panel') {
        if (j.on) { j.on = false; j.flip = 0.45 + this.rnd() * 0.6; j.k++; this.emit('jobHit', { t: j.t, x: j.x, z: j.z, k: j.k }); if (j.k >= j.n) this.endJob(); }
        else { j.k = Math.max(0, j.k - 1); this.mate.zap = 0.4; this.emit('jobMiss', { t: j.t, x: j.x, z: j.z }); this.addNoise(3, j, 'BZZT!'); }
      }
    }
    caught() { const j = this.job; if (j && j.t === 'catch' && j.k < j.n && j.flip <= 0) { j.k++; j.flip = 0.6; /* jedna salwa to jeden punkt */ this.emit('jobHit', { t: j.t, x: this.mate.x, z: this.mate.z, k: j.k }); } }
    endJob() {
      const j = this.job, m = this.m; this.job = null;
      this.calm(20, j); this.nextJob = Math.max(11, 20 - this.lvl) + this.rnd() * 6;
      this.emit('jobDone', { t: j.t, boss: j.boss, x: j.x, z: j.z });
      if (j.boss) { m.left = 0; m.stun = 6.5; m.b.rush = null; m.b.path = null; }
    }
    tickJob(dt, i) {
      const r = this.mate; let j = this.job;
      if (!j) {
        const t = this.mission.t;
        if (NOJOBS.includes(t) || this.m.padsFor === 'R' || (this.lvl === 1 && !this.missionIdx) || this.noisy.some((n) => n.on)) return;
        this.nextJob -= dt; if (this.nextJob > 0) return;
        if (!this.bag.length) this.bag = CHORES.slice();
        this.nextJob = this.newJob(this.bag.splice(Math.floor(this.rnd() * this.bag.length), 1)[0], false) ? 20 : 3;
        return;
      }
      j.left -= dt;
      if (j.boss && j.t !== 'cable') { j.x = this.m.b.x; j.z = this.m.b.z; }
      j.flip -= dt;
      if (j.t === 'panel') { if (j.flip <= 0) { j.on = !j.on; j.flip = j.on ? 0.9 : 0.5 + this.rnd() * 0.7; if (j.on) this.emit('lamp', { x: j.x, z: j.z }); } }
      if (j.t === 'hold') { j.k = Math.max(0, j.k + (i.b && dist(j, r) < 1.6 ? dt : -dt * 0.4)); if (j.k >= j.n) return this.endJob(); }
      if (j.t === 'run') {
        if (!j.path || !j.path.length) j.path = this.path(j, this.freeFloor(r, 5), 'guard') || [];
        const p = j.path[0], l = p ? dist(j, p) : 0; j.vx = j.vz = 0;
        if (p && l < 0.15) j.path.shift(); else if (p) { j.vx = ((p.x - j.x) / l) * 2.5; j.vz = ((p.z - j.z) / l) * 2.5; j.x += j.vx * dt; j.z += j.vz * dt; }
        if (dist(j, r) < 0.85) return this.endJob();
      }
      if (j.left <= 0) { this.job = null; this.nextJob = 14; this.emit('jobFail', { t: j.t, x: j.x, z: j.z }); this.addNoise(16, j, JOBS[j.t].fail); }
    }

    tickWorld(dt) {
      const d = this.dave, r = this.mate;
      for (const it of this.items) if (it.fly) {
        const f = it.fly; f.t += dt / 0.55;
        const k = Math.min(1, f.t);
        it.x = f.x0 + (f.x1 - f.x0) * k; it.z = f.z0 + (f.z1 - f.z0) * k; it.y = sin(k * Math.PI) * 1.4;
        if (k >= 1) { it.fly = null; it.y = 0; }
      }
      for (const v of this.vases) if (!v.broken) {
        const near = dist(v, d), sp = hypot(d.vx, d.vz);
        if (near < 1.15) v.wob += dt * (0.25 + sp * 0.13);
        else v.wob = Math.max(0, v.wob - dt * 0.12);
        if (dist(v, r) < 1.25) v.wob = Math.max(0, v.wob - dt * 1.6);
        if (v.wob >= 1) { v.broken = true; this.emit('smash', { x: v.x, z: v.z }); this.addNoise(24, v, 'BRZDĘK!', true); }
      }
      for (const l of [...this.lego]) if (dist(l, d) < 0.42 && d.dash <= 0) {
        this.lego.splice(this.lego.indexOf(l), 1);
        this.emit('hurt', { x: d.x, z: d.z }); this.addNoise(13, d, 'AUĆ! KLOCEK!');
      }
      // hałasujące urządzenia
      const frozen = !!this.m.freeze; // w misjach rytmicznych nikt nie może się ruszyć, więc świat czeka
      if (!frozen) this.nextRing -= dt;
      if (this.nextRing <= 0 && this.noisy.length) {
        this.nextRing = Math.max(13, 27 - this.lvl * 1.1) + this.rnd() * 6;
        // tylko to, do czego współlokator ma teraz drogę (bez mostu nie uciszyłby syreny za przepaścią)
        const n = this.pick(this.noisy.filter((q) => this.path(this.mate, q, 'mate')));
        if (n && !n.on && this.noisy.filter((q) => q.on).length < 2) { n.on = true; n.t = 0; this.emit('ring', n); }
      }
      for (const n of this.noisy) if (n.on) {
        n.t += dt;
        if (n.t > 1.5) this.leak(4 * (this.muffled(n) ? 0.3 : 1), dt);
        if (this.noise >= 100) return this.wake();
      }
      // zwierzak
      if (!frozen) for (const a of this.animals) {
        a.calm -= dt; a.cd -= dt;
        const t = a.calm > 0 || dist(a, d) > 7 ? { x: a.hx, z: a.hz } : d;
        const l = dist(a, t), go = l > 0.4 && a.cd < 1.5 ? 1.75 : 0;
        a.vx = l > 0.01 ? ((t.x - a.x) / l) * go : 0; a.vz = l > 0.01 ? ((t.z - a.z) / l) * go : 0;
        this.move(a, a.vx * dt, a.vz * dt, true, 0.22);
        if (a.calm <= 0 && a.cd <= 0 && dist(a, d) < 0.7) { a.cd = 5; this.emit('animal', { x: a.x, z: a.z, animal: this.night.animal }); this.addNoise(11, a, this.night.animalSound || 'MIAU!'); }
      }
      if (!frozen) this.tickGuards(dt);
      this.tickMons(dt);
      for (const s of [...this.shots]) {
        s.x += s.vx * dt; s.z += s.vz * dt; s.ttl -= dt;
        let dead = s.ttl <= 0 || (SOLID.has(this.tile(s.x, s.z)) && this.tile(s.x, s.z) !== 'V');
        if (s.dud) { /* odrzucony jogurt: tylko widać, jak leci */ } else if (s.mine) {
          for (const m of [...this.mons]) if (!dead && dist(m, s) < m.r + 0.25) { this.hitMon(m, s.weapon); dead = true; }
          for (const q of [...this.ghosts]) if (!dead && dist(q, s) < 0.6) { this.killGhost(q, true); dead = true; }
        } else {
          if (dist(s, r) < (this.job && this.job.t === 'catch' ? 0.85 : 0.55)) { dead = true; this.calm(3, r); this.caught(); this.emit('splat', { x: r.x, z: r.z, txt: this.pick(['Przyjąłem na klatę!', 'Mam cię, jogurcie!', 'To była czysta koszulka…']) }); }
          else if (dist(s, d) < 0.5) {
            dead = true;
            const facing = -(s.vx * d.fx + s.vz * d.fz) / (hypot(s.vx, s.vz) || 1);
            if (ITEMS[d.weapon].shield && facing > 0.2) this.emit('block', { x: d.x, z: d.z, txt: 'ZABLOKOWANE!' });
            else this.hurtDave(9, 'CHLUP!');
          }
        }
        if (dead) this.shots.splice(this.shots.indexOf(s), 1);
      }
      for (const q of [...this.zones]) {
        q.t -= dt;
        if (q.t <= 0) {
          this.zones.splice(this.zones.indexOf(q), 1);
          this.emit('boom', { x: q.x, z: q.z });
          if (dist(q, d) < q.r + 0.1) this.hurtDave(12, 'ŁUP W CZOŁO!');
        }
      }
      for (const q of [...this.ghosts]) {
        const l = dist(q, d) || 1;
        q.x += ((d.x - q.x) / l) * q.sp * dt; q.z += ((d.z - q.z) / l) * q.sp * dt;
        if (l < 0.55) { this.ghosts.splice(this.ghosts.indexOf(q), 1); d.hurt = 0; this.hurtDave(8, 'BZZZ!'); }
      }
    }
    tickGuards(dt) {
      const d = this.dave, r = this.mate, W = this.spots.W;
      for (const q of this.guards) {
        q.talk -= dt; q.vx = q.vz = 0;
        if (q.talk > 0) { const l = dist(q, r) || 1; if (l < 4) { q.fx = (r.x - q.x) / l; q.fz = (r.z - q.z) / l; } q.sees = false; continue; }
        const l = dist(q, d);
        const c = l > 0.01 ? ((d.x - q.x) * q.fx + (d.z - q.z) * q.fz) / l : 1;
        const sees = l < 4.2 && c > 0.8 && this.los(q, d);
        if (sees && !q.sees) this.emit('spotted', { x: q.x, z: q.z });
        q.sees = sees;
        if (sees) { this.leak(10, dt); if (this.noise >= 100) return this.wake(); continue; }
        const w = W[q.way % W.length];
        if (dist(q, w) < 0.3) { q.way++; q.path = null; continue; }
        if (!q.path || !q.path.length) q.path = this.path(q, w, 'guard') || [];
        const p = q.path[0];
        if (!p) { q.way++; continue; }
        const pl = dist(q, p);
        if (pl < 0.15) { q.path.shift(); continue; }
        const tx = (p.x - q.x) / pl, tz = (p.z - q.z) / pl, k = Math.min(1, dt * 5);
        q.fx += (tx - q.fx) * k; q.fz += (tz - q.fz) * k;
        q.vx = tx * 1.4; q.vz = tz * 1.4; q.x += q.vx * dt; q.z += q.vz * dt;
      }
    }
    spawnMon(p, o) {
      const m = Object.assign({ id: this.id(), x: p.x, z: p.z, hp: 5, r: 0.45, weak: null, flash: 0, stun: 0, cd: 2 + this.rnd() * 2, vx: 0, vz: 0 }, o);
      m.max = m.hp; this.mons.push(m); return m;
    }
    shoot(m, ang, sp = 3.6) { this.shots.push({ id: this.id(), mine: false, kind: 'bad', x: m.x + cos(ang) * m.r, z: m.z + sin(ang) * m.r, vx: cos(ang) * sp, vz: sin(ang) * sp, ttl: 3.2 }); }
    tickMons(dt) {
      const d = this.dave, r = this.mate;
      for (const m of this.mons) {
        m.flash -= dt; m.stun -= dt;
        if (m.flee) {
          m.vx = m.vz = 0;
          if (m.stun > 0) continue;
          if (!m.path || !m.path.length) {
            let t = this.freeFloor(d, 5);
            for (let k = 0; k < 4; k++) { const u = this.freeFloor(d, 5); if (dist(u, d) + dist(u, r) > dist(t, d) + dist(t, r)) t = u; }
            m.path = this.path(m, t, 'guard') || [];
          }
          const p = m.path[0]; if (!p) continue;
          const l = dist(m, p);
          if (l < 0.2) { m.path.shift(); continue; }
          if (dist(m, r) < 1.3) { m.stun = 0.5; m.path = null; this.emit('block', { x: m.x, z: m.z, txt: 'HEJ!' }); continue; } // współlokator zagradza drogę
          m.vx = ((p.x - m.x) / l) * m.flee; m.vz = ((p.z - m.z) / l) * m.flee;
          m.x += m.vx * dt; m.z += m.vz * dt;
        } else if (m.shooter) {
          m.cd -= dt;
          if (m.cd < 0 && dist(m, d) < 6 && this.los(m, d)) { m.cd = 3.4; this.shoot(m, atan2(d.z - m.z, d.x - m.x)); this.emit('shoot', m); }
        }
      }
    }

    // ---------- szukanie drogi (straż, boty, sprawdzanie map) ----------
    path(a, b, who) {
      const sx = Math.round(a.x), sz = Math.round(a.z), ex = Math.round(b.x), ez = Math.round(b.z);
      const W = this.w, cost = new Map([[sz * W + sx, 0]]), from = new Map(), open = [[0, sx, sz]];
      const mon = new Set(who === 'guard' ? [] : this.mons.flatMap((m) => [this.key(m.x, m.z)]));
      while (open.length) {
        let bi = 0;
        for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
        const [c, x, z] = open.splice(bi, 1)[0];
        if (x === ex && z === ez) {
          const out = []; let k = z * W + x;
          while (from.has(k)) { out.unshift({ x: k % W, z: Math.floor(k / W) }); k = from.get(k); }
          return out;
        }
        if (c > cost.get(z * W + x)) continue;
        for (const [dx, dz] of Object.values(DIRS)) {
          const nx = x + dx, nz = z + dz, t = this.tile(nx, nz), end = nx === ex && nz === ez;
          if (SOLID.has(t) && !end) continue;
          let s = 1;
          if (this.isGap(nx, nz)) { if (who !== 'dave') continue; s = 14; }
          if (t === '|' && who === 'dave') s = 6;
          if (t === '|' && who === 'guard') continue;
          if (mon.has(nx + ',' + nz) && !end) s += 25;
          if (who === 'dave' && this.lego.some((l) => l.x === nx && l.z === nz)) s += 4;
          const k = nz * W + nx, nc = c + s;
          if (nc < (cost.has(k) ? cost.get(k) : 1e9)) { cost.set(k, nc); from.set(k, z * W + x); open.push([nc, nx, nz]); }
        }
      }
      return null;
    }
  }

  // ---------- typy misji: start, tick (true = koniec), prog, targets ----------
  const spotsM = (s) => (s.spots.M || []).slice();
  const takeRandom = (s, arr) => arr.splice(Math.floor(s.rnd() * arr.length), 1)[0];
  const pad = (s, n) => s.pads[n - 1];
  const MISSIONS = (DWD.MISSIONS = {
    kill: {
      start(s, m, def) {
        const sp = spotsM(s); m.n = def.n;
        for (let i = 0; i < def.n; i++) {
          const p = sp.length ? takeRandom(s, sp) : s.freeFloor(s.dave, 4);
          s.spawnMon(p, { hp: def.hp || 6, weak: def.weak ? def.weak[i % def.weak.length] : null, shooter: !!def.shoot, look: def.look });
        }
      },
      tick(s, m) {
        const near = s.mons.slice().sort((a, b) => dist(a, s.dave) - dist(b, s.dave));
        const open = near.find((q) => !q.weak || q.weak === s.dave.weapon);
        m.need = near.length && !open ? near[0].weak : null;
        return !s.mons.length;
      },
      prog: (s, m) => `${m.n - s.mons.length}/${m.n}`,
      targets: (s) => s.mons,
    },
    collect: {
      start(s, m, def) { m.n = def.n; for (let i = 0; i < def.n; i++) s.crystals.push({ id: s.id(), ...s.freeFloor(s.dave, 3) }); },
      tick(s) {
        for (const c of [...s.crystals]) if (dist(c, s.dave) < 0.65) { s.crystals.splice(s.crystals.indexOf(c), 1); s.emit('crystal', { x: c.x, z: c.z }); }
        return !s.crystals.length;
      },
      prog: (s, m) => `${m.n - s.crystals.length}/${m.n}`,
      targets: (s) => s.crystals,
    },
    go: {
      start(s, m) { m.i = 0; },
      tick(s, m, def) {
        if (dist(pad(s, def.path[m.i]), s.dave) < 0.7) { s.emit('crystal', pad(s, def.path[m.i])); m.i++; }
        return m.i >= def.path.length;
      },
      prog: (s, m, def) => `${m.i}/${def.path.length}`,
      targets: (s, m, def) => (m.i < def.path.length ? [pad(s, def.path[m.i])] : []),
    },
    carry: {
      start(s, m, def) { m.i = 0; this.next(s, m, def); },
      next(s, m, def) { const [a] = def.legs[m.i]; s.pals = [{ id: s.id(), x: pad(s, a).x, z: pad(s, a).z, held: false, look: def.look, i: m.i }]; },
      tick(s, m, def) {
        const p = s.pals[0], to = pad(s, def.legs[m.i][1]);
        if (!p.held && dist(p, s.dave) < 0.75) { p.held = true; s.emit('carry', { x: p.x, z: p.z }); }
        if (p.held) {
          p.x = s.dave.x; p.z = s.dave.z;
          if (dist(to, s.dave) < 0.8) { s.emit('crystal', to); m.i++; if (m.i >= def.legs.length) return true; this.next(s, m, def); }
        }
        return false;
      },
      prog: (s, m, def) => `${m.i}/${def.legs.length}`,
      targets: (s, m, def) => (s.pals[0] && !s.pals[0].held ? s.pals : m.i < def.legs.length ? [pad(s, def.legs[m.i][1])] : []),
    },
    survive: {
      start(s, m, def) { m.left = def.sec; m.sp = 2; },
      tick(s, m, def, dt) {
        m.left -= dt; m.sp -= dt;
        if (m.sp <= 0 && m.left > 2) {
          m.sp = def.every || 1.5;
          const a = s.rnd() * Math.PI * 2;
          s.ghosts.push({ id: s.id(), x: s.dave.x + cos(a) * 7, z: s.dave.z + sin(a) * 6, sp: 1.3 + s.lvl * 0.07 });
        }
        return m.left <= 0;
      },
      prog: (s, m) => `${Math.max(0, Math.ceil(m.left))} s`,
      targets: (s) => s.ghosts,
    },
    chase: {
      start(s, m, def) { m.n = def.n; for (let i = 0; i < def.n; i++) s.spawnMon(s.freeFloor(s.dave, 5), { hp: 3, flee: 2.3 + s.lvl * 0.05, look: def.look, r: 0.35 }); },
      tick: (s) => !s.mons.length,
      prog: (s, m) => `${m.n - s.mons.length}/${m.n}`,
      targets: (s) => s.mons,
    },
    deliver: {
      start(s, m, def) { // kolejność próśb jest losowa, bez dwóch takich samych pod rząd
        const left = def.list.slice(); m.i = 0; m.list = [];
        while (left.length) {
          const last = m.list[m.list.length - 1], n = {}; left.forEach((k) => (n[k] = (n[k] || 0) + 1));
          const max = Math.max(...Object.values(n)), must = left.find((k) => n[k] === max && max * 2 > left.length && k !== last), ok = left.filter((k) => k !== last);
          const k = must || (ok.length ? s.pick(ok) : left[0]); m.list.push(k); left.splice(left.indexOf(k), 1);
        }
        if (m.list[0] === s.dave.weapon && m.list.length > 1) m.list.reverse();
        m.need = m.list[0];
      },
      tick(s, m, def) {
        if (s.dave.weapon === m.list[m.i]) { s.emit('crystal', s.dave); m.i++; }
        m.need = m.list[m.i] || null;
        return m.i >= m.list.length;
      },
      prog: (s, m, def) => `${m.i}/${def.list.length}`,
      targets: () => [],
    },
    // samouczek: jeden krok = jedna czynność. m.sD i m.sR = która wersja podpowiedzi, m.rt = cel współlokatora, m.go = jak blisko ma podejść bot
    learn: {
      start(s, m, def) {
        const lamp = (o) => s.spawnMon(s.spots.M[0], { hp: 2, look: ['lamp', 'skeleton'], ...o }), k = def.step;
        m.sD = m.sR = 0; m.step = k; s.noise = 0; s.lego = [];
        if (k === 'walk') { m.rt = pad(s, 2); m.go = 0.3; }
        if (k === 'hit' || k === 'quiet') lamp();
        if (k === 'lull') s.noise = 70;
        if (k === 'pillow') lamp({ shield: true });
        if (k === 'phone') { m.rt = s.noisy[0]; m.rt.on = true; m.rt.t = 0; s.emit('ring', m.rt); }
        if (k === 'lego') { for (const [dx, dz] of [[-2, -1], [-4, 0]]) s.lego.push({ id: s.id(), x: s.spots[2][0].x + dx, z: s.spots[2][0].z + dz }); m.go = 0.3; }
        if (k === 'vase') { m.rt = s.vases[0]; m.go = 1.1; }
        if (k === 'shoot') lamp({ weak: 'banana', look: ['toaster', 'imp'] });
      },
      tick(s, m) {
        const { dave: d, mate: r } = s, k = m.step, item = (q) => (r.hold && r.hold.kind === q ? r.hold : s.items.find((o) => o.kind === q));
        s.nextRing = 99; s.noise = Math.min(s.noise, 80); // w samouczku nic nie dzwoni znienacka i nie da się obudzić Dave'a
        if (k === 'walk') {
          for (const [w, e, n] of [['sD', d, 1], ['sR', r, 2]]) if (!m[w] && dist(e, pad(s, n)) < 0.7) { m[w] = 1; s.emit('crystal', pad(s, n)); }
          if (m.sR) m.rt = m.go = null;
          return m.sD && m.sR;
        }
        if (k === 'dodge') return d.dash > 0;
        if (k === 'lull') { s.quiet = 0; m.sR = dist(r, d) < 2.4 && !r.hold ? 1 : 0; m.rt = m.sR ? null : d; return s.noise <= 25; } // bez śpiewu hałas tu nie opada
        if (k === 'pillow') { const p = item('pillow'); m.sR = r.hold === p ? 1 : 0; m.rt = m.sR ? s.mons[0] : p; return s.muffled(s.mons[0]); }
        if (k === 'phone') return !m.rt.on;
        if (k === 'lego') { m.rt = s.lego[0]; return !s.lego.length; }
        if (k === 'vase') { if (dist(m.rt, r) >= 1.25) m.rt.wob = 0.6; return m.rt.wob <= 0.05; }
        m.need = (k === 'weapon' || k === 'shoot') && d.weapon !== 'banana' ? 'banana' : null;
        if (m.need) { const b = item('banana'); m.sR = r.hold === b ? 1 : 0; m.rt = m.sR ? d : b; } else m.rt = null;
        return k === 'weapon' ? !m.need : !s.mons.length;
      },
      prog: () => '',
      targets: (s, m) => (m.step === 'walk' ? (m.sD ? [] : [pad(s, 1)]) : ['hit', 'quiet', 'shoot'].includes(m.step) ? s.mons : []),
    },
    // who = kto naciska; kolejność widzi ten drugi
    simon: {
      start(s, m, def) { m.padsFor = def.who; m.round = 0; this.roll(s, m, def); },
      roll(s, m, def) { m.i = 0; m.seq = []; while (m.seq.length < def.len + m.round) { const n = 1 + Math.floor(s.rnd() * 4); if (n !== m.seq[m.seq.length - 1]) m.seq.push(n); } },
      press(s, m, def, p) {
        p.lit = 0.5;
        if (m.seq[m.i] === p.n) {
          m.i++; s.emit('padOk', { x: p.x, z: p.z, n: p.n });
          if (m.i >= m.seq.length) { m.round++; if (m.round < def.rounds) this.roll(s, m, def); else m.done = true; }
        } else { m.i = 0; s.emit('padBad', { x: p.x, z: p.z }); s.addNoise(12, p, 'NIE TEN!'); }
      },
      tick(s, m, def, dt, inD) {
        s.pads.forEach((p) => (p.lit -= dt));
        if (def.who === 'D' && inD.aP) { const p = s.pads.find((q) => dist(q, s.dave) < 0.8); if (p) this.press(s, m, def, p); }
        return !!m.done;
      },
      prog: (s, m, def) => `runda ${Math.min(m.round + 1, def.rounds)}/${def.rounds}`,
      targets: () => [],
    },
    sync: {
      start(s, m, def) { m.at = pad(s, def.at); m.ok = 0; m.per = 2.2; this.beat(m); },
      beat(m) { m.clock = 0; m.show = 0; m.res = ''; m.hit = { D: null, R: null }; m.early = { D: 0, R: 0 }; },
      // Liczy się kliknięcie od 0,4 s przed do 0,6 s po właściwej chwili (więcej po, bo przez internet kliknięcia dochodzą później).
      // Za wczesne kliknięcie nic nie psuje, można poprawić.
      tick(s, m, def, dt, inD, inR) {
        m.ready = dist(m.at, s.dave) < 1.6 && dist(m.at, s.mate) < 1.9 && !s.noisy.some((n) => n.on); // dzwoni telefon? najpierw go uciszcie
        m.freeze = m.ready;
        if (!m.ready) { this.beat(m); return false; }
        if (m.show > 0) { m.show -= dt; if (m.show > 0) return false; this.beat(m); return m.ok >= def.n; }
        const was = m.clock; m.clock += dt;
        for (const [at, n] of [[m.per - 1.2, 2], [m.per - 0.6, 1], [m.per, 0]]) if (was < at && m.clock >= at) s.emit('beat', { n });
        for (const [w, i] of [['D', inD], ['R', inR]]) {
          m.early[w] -= dt;
          if (!(i.aP || i.bP) || m.hit[w] !== null) continue;
          if (m.clock < m.per - 0.4) { m.early[w] = 0.7; s.emit('early', { who: w }); } else { m.hit[w] = m.clock - m.per; s.emit('press', { who: w }); }
        }
        const { D, R } = m.hit;
        if (D !== null && R !== null) {
          m.ok++; m.show = 0.8; m.res = Math.abs(D) < 0.2 && Math.abs(R) < 0.2 ? 'super' : 'ok';
          s.noise = Math.max(0, s.noise - (m.res === 'super' ? 10 : 3)); s.emit('padOk', { ...m.at, sync: m.res });
        } else if (m.clock > m.per + 0.6) {
          m.show = 1; m.res = D === null && R === null ? 'both' : D === null ? 'D' : 'R';
          s.addNoise(5, m.at, 'NIERÓWNO!'); s.emit('padBad', m.at);
        }
        return false;
      },
      prog: (s, m, def) => `${m.ok}/${def.n}`,
      targets: (s, m) => [m.at],
    },
    // krok jednego gracza pokazuje się na ekranie drugiego
    dance: {
      start(s, m, def) {
        m.at = pad(s, def.at); m.i = 0; m.steps = []; m.left = 3; m.pd = m.pr = null;
        for (let i = 0; i < def.n; i++) m.steps.push({ who: s.rnd() < 0.5 ? 'D' : 'R', dir: s.pick('UDLR'.split('')) });
      },
      dir(i) { // liczą się wciśnięte strzałki, a nie kierunek w świecie
        const x = i.rx === undefined ? i.x : i.rx, z = i.rz === undefined ? i.z : i.rz;
        if (hypot(x, z) < 0.6) return null;
        return Math.abs(x) > Math.abs(z) ? (x > 0 ? 'R' : 'L') : z > 0 ? 'D' : 'U';
      },
      tick(s, m, def, dt, inD, inR) {
        m.ready = dist(m.at, s.dave) < 1.6 && dist(m.at, s.mate) < 1.9 && !s.noisy.some((n) => n.on); // dzwoni telefon? najpierw go uciszcie
        m.freeze = m.ready;
        if (!m.ready) return false;
        const a = this.dir(inD), b = this.dir(inR), st = m.steps[m.i];
        const pressed = st.who === 'D' ? (a !== m.pd ? a : null) : b !== m.pr ? b : null;
        m.pd = a; m.pr = b; m.left -= dt;
        if (pressed || m.left <= 0) {
          if (pressed === st.dir) s.emit('padOk', m.at);
          else { s.addNoise(9, m.at, 'PO PALCACH!'); s.emit('padBad', m.at); }
          m.i++; m.left = def.beat || 2.4;
        }
        return m.i >= m.steps.length;
      },
      prog: (s, m) => `${m.i}/${m.steps.length}`,
      targets: (s, m) => [m.at],
    },
    boss: {
      start(s, m, def) {
        const p = s.spots.X[0];
        m.b = s.spawnMon(p, { boss: true, r: 0.85, hp: def.hp, look: def.look, shield: true });
        m.ph = s.bossPhase || 0; m.mode = 'atk'; m.left = 14; m.act = 1.5; m.k = 0; m.j = s.lvl + m.ph; m.jobT = 1; this.set(s, m, def);
      },
      set(s, m, def) { const f = def.phases[m.ph]; s.bossPhase = m.ph; m.b.weak = f.weak || null; m.b.hp = m.b.max = def.hp; m.pat = f.pat; },
      // Pancerz spada, gdy współlokator wykona zajęcie. Gdy mu nie idzie, spada sam, ale późno i na krótko.
      tick(s, m, def, dt, inD, inR) {
        const b = m.b, d = s.dave;
        m.need = b.weak && b.weak !== d.weapon ? b.weak : null;
        if (b.hp <= 0) {
          m.ph++;
          if (m.ph >= def.phases.length) { s.mons = []; s.shots = []; s.zones = []; s.emit('bossDead', { x: b.x, z: b.z }); return true; }
          this.set(s, m, def); m.mode = 'atk'; m.left = 14; m.act = 1.4; m.jobT = 1; b.shield = true; b.vx = b.vz = 0;
          s.emit('phase', { x: b.x, z: b.z, n: m.ph + 1 });
        }
        if (m.mode === 'atk' && !s.job && (m.jobT -= dt) <= 0) { m.jobT = 1; s.newJob(BOSSJOBS[m.j++ % BOSSJOBS.length], true); }
        m.grip = !b.shield && !!inR.b && !s.mate.hold && dist(b, s.mate) < 2; // przytrzymany boss dłużej jest bezbronny
        m.left -= dt * (m.grip ? 0.45 : 1);
        if (b.rush) this.rush(s, b, dt);
        else if (m.mode === 'atk' && dist(b, s.spots.X[0]) > 0.4) { // po szarży wraca na środek, żeby nie zakleszczyć Dave'a w rogu
          if (!b.path || !b.path.length) b.path = s.path(b, s.spots.X[0], 'guard') || [];
          const q = b.path[0], l = q ? dist(b, q) : 0;
          if (l < 0.15) b.path.shift(); else { b.x += ((q.x - b.x) / l) * 1.8 * dt; b.z += ((q.z - b.z) / l) * 1.8 * dt; }
        }
        if (m.left <= 0 && !b.rush) {
          if (m.mode === 'atk') { m.mode = 'dizzy'; m.left = m.stun || 3.5; m.stun = 0; s.job = null; b.shield = false; s.emit('dizzy', { x: b.x, z: b.z }); }
          else { m.mode = 'atk'; m.left = 14; m.act = 0.6; m.jobT = 0.5; b.shield = true; }
        }
        if (m.mode === 'atk') {
          m.act -= dt;
          if (m.act <= 0) {
            const p = s.job && s.job.t === 'catch' ? ['aim', 'ring'][m.k++ % 2] : m.pat[m.k++ % m.pat.length], a = atan2(d.z - b.z, d.x - b.x);
            m.act = { aim: 1.1, ring: 1.9, rain: 1.7, charge: 2.6, summon: 2.2 }[p];
            if (p === 'aim') for (const o of [-0.28, 0, 0.28]) s.shoot(b, a + o, 4);
            if (p === 'ring') { const o = s.rnd(); for (let i = 0; i < 10; i++) s.shoot(b, o + (i * Math.PI) / 5, 3); }
            if (p === 'rain') { s.zones.push({ id: s.id(), x: d.x, z: d.z, r: 1.1, t: 1.3, max: 1.3 }); for (let i = 0; i < 4; i++) s.zones.push({ id: s.id(), x: d.x + (s.rnd() - 0.5) * 7, z: d.z + (s.rnd() - 0.5) * 6, r: 1, t: 1.2 + s.rnd() * 0.5, max: 1.5 }); }
            if (p === 'charge') b.rush = { t: 0.9, dx: cos(a), dz: sin(a), run: 1.1 };
            if (p === 'summon') for (let i = 0; i < 3; i++) { const q = s.rnd() * 6.28; s.ghosts.push({ id: s.id(), x: b.x + cos(q) * 1.5, z: b.z + sin(q) * 1.5, sp: 1.6 }); }
            s.emit('bossAtk', { x: b.x, z: b.z, p });
          }
        }
        return false;
      },
      rush(s, b, dt) {
        const q = b.rush;
        if (q.t > 0) { q.t -= dt; return; }
        q.run -= dt;
        const nx = b.x + q.dx * 7 * dt, nz = b.z + q.dz * 7 * dt;
        // boss zatrzymuje się na przeszkodach i dziurach, żeby zawsze dało się do niego dojść
        const free = !s.solidFor(nx + q.dx * 0.5, nz + q.dz * 0.5, true) && !s.solidFor(nx, nz, true) && !['|', 'P'].includes(s.tile(nx, nz));
        if (free) { b.x = nx; b.z = nz; }
        const hit = dist(b, s.dave) < 1.25;
        if (hit) s.hurtDave(14, 'STAROWANY!');
        if (hit || !free || q.run <= 0) { b.rush = null; b.path = null; }
      },
      prog: (s, m, def) => `faza ${Math.min(m.ph + 1, def.phases.length)}/${def.phases.length}`,
      targets: (s, m) => [m.b],
    },
  });

  DWD.Sim = Sim; DWD.dist = dist; DWD.SOLID = SOLID;
})(typeof window === 'undefined' ? globalThis : window);
