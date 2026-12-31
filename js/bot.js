// Boty: partner w trybie solo i automatyczny tester wszystkich poziomów.
(function (g) {
  const DWD = g.DWD, dist = DWD.dist;
  const idle = () => ({ x: 0, z: 0, a: false, b: false, aP: false, bP: false });

  class Bot {
    constructor(who) { this.who = who; this.path = null; this.re = 0; this.press = 0; }
    me(s) { return this.who === 'D' ? s.dave : s.mate; }
    // idzie w stronę celu; zwraca true, gdy jest w odległości stop
    goto(s, i, t, stop, dt) {
      const e = this.me(s);
      if (dist(e, t) <= stop) return true;
      this.re -= dt;
      if (this.re <= 0 || !this.path || !this.goal || dist(this.goal, t) > 0.8) {
        this.re = 0.3; this.goal = { x: t.x, z: t.z };
        this.path = s.path(e, t, this.who === 'D' ? 'dave' : 'mate');
      }
      if (!this.path) return false;
      while (this.path.length && dist(e, this.path[0]) < 0.25) this.path.shift();
      const n = this.path[0] || t;
      if (this.who === 'D' && (s.isGap(n.x, n.z) || (s.tile(n.x, n.z) === '|' && !s.gateOpen))) { s.wants = { x: n.x, z: n.z, gate: s.tile(n.x, n.z) === '|' }; return false; }
      if (this.who === 'D') {
        const gate = [{ x: e.x, z: e.z }, ...this.path.slice(0, 4)].find((q) => s.tile(q.x, q.z) === '|');
        if (gate) s.wants = { x: gate.x, z: gate.z, gate: true };
      }
      const l = dist(e, n) || 1;
      i.x = (n.x - e.x) / l; i.z = (n.z - e.z) / l;
      return false;
    }
    // ruch w danym kierunku, ale nie w dziurę ani w laser
    steer(s, i, dx, dz) {
      const d = this.me(s), l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      for (const [x, z] of [[dx, dz], [dz, -dx], [-dz, dx], [-dx, -dz]]) {
        const px = d.x + x * 0.8, pz = d.z + z * 0.8;
        if (s.solidFor(px, pz, true) || s.tile(px, pz) === '|') continue;
        i.x = x; i.z = z; return;
      }
    }
    face(s, i, t) { const e = this.me(s), l = dist(e, t) || 1; i.x = ((t.x - e.x) / l) * 0.25; i.z = ((t.z - e.z) / l) * 0.25; }
    tap(i, k, dt) { this.press -= dt; if (this.press <= 0) { i[k] = i[k + 'P'] = true; this.press = 0.35; } }

    tick(s, dt) {
      const i = idle();
      if (s.state !== 'play') return i;
      this.who === 'D' ? this.dave(s, i, dt) : this.mate(s, i, dt);
      return i;
    }
    rhythm(s, i, dt) { // sync i dance; true = zajęty
      const m = s.m, t = s.mission.t;
      if (t !== 'sync' && t !== 'dance') return false;
      if (this.who === 'R' && s.wants) { this.bridge(s, i, s.wants, dt); return true; }
      if (!this.goto(s, i, m.at, this.who === 'D' ? 1.2 : 1.5, dt) && !m.ready) return true;
      i.x = i.z = 0;
      if (!m.ready) return true;
      if (t === 'sync') { if (m.clock > m.per && m.hit[this.who] === null) i.a = i.aP = true; }
      else {
        const st = m.steps[m.i];
        this.wait = this.lastStep === m.i ? this.wait - dt : 0.7; this.lastStep = m.i;
        if (st.who === this.who && this.wait <= 0) [i.x, i.z] = DWD.DIRS[st.dir];
      }
      return true;
    }
    dave(s, i, dt) {
      s.wants = null;
      const d = s.dave, m = s.m, t = s.mission.t;
      if (this.rhythm(s, i, dt)) return;
      for (const z of s.zones) if (dist(z, d) < z.r + 0.5) return this.steer(s, i, d.x - z.x || 1, d.z - z.z);
      if (s.tile(d.x, d.z) !== '|') for (const q of s.shots) {
        if (q.mine) continue;
        const sp = Math.hypot(q.vx, q.vz), ux = q.vx / sp, uz = q.vz / sp, rx = d.x - q.x, rz = d.z - q.z;
        const along = rx * ux + rz * uz, side = rx * -uz + rz * ux;
        if (along > 0 && along < 2.2 && Math.abs(side) < 0.75) return this.steer(s, i, -uz * (side < 0 ? -1 : 1), ux * (side < 0 ? -1 : 1));
      }
      const b = m.b;
      if (b && b.rush && dist(b, d) < 6.5) {
        const side = (d.x - b.x) * -b.rush.dz + (d.z - b.z) * b.rush.dx;
        if (Math.abs(side) < 1.6) return this.steer(s, i, -b.rush.dz * (side < 0 ? -1 : 1), b.rush.dx * (side < 0 ? -1 : 1));
      }
      const gh = s.ghosts.find((q) => dist(q, d) < 1.4);
      if (gh && t !== 'survive') { this.face(s, i, gh); i.a = true; return; }
      if (s.noise > 72 && t !== 'survive') return; // czeka na kołysankę
      if (t === 'simon') { if (m.padsFor === 'D') { const p = s.pads[m.seq[m.i] - 1]; if (this.goto(s, i, p, 0.5, dt)) this.tap(i, 'a', dt); } return; }
      if (t === 'survive') { const q = s.ghosts.slice().sort((a, b) => dist(a, d) - dist(b, d))[0]; if (q && dist(q, d) < 2) { this.face(s, i, q); if (dist(q, d) < 1.4) i.a = true; } return; }
      if (m.step === 'dodge') i.bP = true;
      if (m.need) return;
      const w = DWD.ITEMS[d.weapon];
      const far = (q) => dist(q, d) - (q === this.tg ? 1.5 : 0); // trzyma się wybranego celu, inaczej drepcze między dwoma równie bliskimi
      const tg = this.tg = s.targets().filter((q) => !q.weak || q.weak === d.weapon).sort((a, b) => far(a) - far(b))[0];
      if (!tg) return;
      if (tg.hp) {
        const reach = (w.shot ? (w.shot === 'fire' ? 2.6 : 4) : w.range) + tg.r - 0.45;
        if (tg.boss && tg.shield && dist(tg, d) < 5) { if (dist(tg, d) < 3) this.steer(s, i, d.x - tg.x, d.z - tg.z); return; }
        if (dist(tg, d) <= reach && (!w.shot || s.los(d, tg))) { this.face(s, i, tg); if (s.noise < 65 || s.muffled(tg)) i.a = true; }
        else this.goto(s, i, tg, w.shot ? 1.4 : reach * 0.9, dt);
      } else this.goto(s, i, tg, 0.2, dt);
    }
    bridge(s, i, w, dt) {
      const r = s.mate;
      if (w.gate) {
        if (r.hold) return this.tap(i, 'a', dt);
        const p = s.spots.P.map((q) => ({ q, l: (s.path(r, q, 'mate') || { length: 999 }).length })).sort((a, b) => a.l - b.l)[0].q;
        this.goto(s, i, p, 0.4, dt); return;
      }
      if (r.hold && r.hold.kind === 'plank') {
        let best = null, bl = 1e9;
        for (const [dx, dz] of Object.values(DWD.DIRS)) {
          const p = { x: w.x + dx, z: w.z + dz };
          if (s.solidFor(p.x, p.z, true)) continue;
          const q = s.path(r, p, 'mate');
          if (q && q.length < bl) { bl = q.length; best = p; }
        }
        if (!best) { // sam jest odcięty: najpierw most dla siebie
          const gap = (s.path(r, w, 'dave') || []).find((q) => s.isGap(q.x, q.z));
          if (gap && s.key(gap.x, gap.z) !== s.key(w.x, w.z)) return this.bridge(s, i, gap, dt);
        }
        if (best && this.goto(s, i, best, 0.25, dt)) {
          const dx = w.x - r.x, dz = w.z - r.z;
          i.x = dx; i.z = dz;
          if (s.gapNear() && s.key(s.gapNear().x, s.gapNear().z) === s.key(w.x, w.z)) this.tap(i, 'a', dt);
        }
        return;
      }
      const pl = s.items.filter((q) => q.kind === 'plank').map((q) => ({ q, p: s.path(r, q, 'mate') })).filter((o) => o.p).sort((a, b) => a.p.length - b.p.length)[0];
      if (pl) return this.fetch(s, i, pl.q, dt);
      // wszystkie deski leżą w mostach: rozbierz ten, który nie prowadzi do celu
      if (r.hold) return this.tap(i, 'a', dt);
      for (const k of s.bridges) {
        const [x, z] = k.split(',').map(Number);
        if (Math.abs(x - w.x) + Math.abs(z - w.z) < 3) continue;
        for (const [dx, dz] of Object.values(DWD.DIRS)) {
          const p = { x: x + dx, z: z + dz };
          if (s.tile(p.x, p.z) === '~' || !s.path(r, p, 'mate')) continue;
          if (this.goto(s, i, p, 0.25, dt)) { this.face(s, i, { x, z }); this.tap(i, 'a', dt); }
          return;
        }
      }
    }
    job(s, i, dt) {
      const j = s.job, r = s.mate;
      if (j.t === 'cable') { if (this.goto(s, i, j.opts.find((o) => o.c === j.c), 0.8, dt)) this.tap(i, 'b', dt); return; }
      if (j.t === 'catch') {
        if (j.k >= j.n) { if (this.goto(s, i, s.m.b, 6, dt)) this.tap(i, 'b', dt); return; }
        const d = s.dave, b = s.m.b, l = dist(b, d) || 1; this.goto(s, i, { x: d.x + ((b.x - d.x) / l) * 0.9, z: d.z + ((b.z - d.z) / l) * 0.9 }, 0.2, dt); return; // między bossem a Dave'em
      }
      if (!this.goto(s, i, j, j.t === 'run' ? 0.3 : j.boss ? 1.7 : 1.2, dt)) return;
      if (j.t === 'hold') i.b = true;
      else if (j.t === 'ask') this.tap(i, j.good ? 'a' : 'b', dt);
      else if (j.t === 'panel' && j.on && j.flip < 0.7) this.tap(i, 'b', dt);
    }
    fetch(s, i, it, dt) {
      const r = s.mate;
      if (!s.path(r, it, 'mate')) { // rzecz za dziurą: najpierw most dla siebie
        const gap = (s.path(r, it, 'dave') || []).find((q) => s.isGap(q.x, q.z));
        if (gap && (!r.hold || r.hold.kind === 'plank')) return this.bridge(s, i, gap, dt);
      }
      if (r.hold) { this.tap(i, 'a', dt); return; }
      if (this.goto(s, i, it, 1.2, dt)) this.tap(i, 'a', dt);
    }
    mate(s, i, dt) {
      const r = s.mate, d = s.dave, m = s.m;
      if (this.rhythm(s, i, dt)) return;
      const ring = s.noisy.filter((n) => n.on).sort((a, b) => dist(a, r) - dist(b, r))[0];
      if (ring) { if (this.goto(s, i, ring, 1.4, dt)) this.tap(i, 'b', dt); return; }
      if (s.wants && s.wants.gate && !r.hold) return this.bridge(s, i, s.wants, dt);
      this.calming = s.noise > (m.need ? 68 : 50) || (this.calming && s.noise > 25);
      if (this.calming && !(m.need && r.hold && dist(r, d) < 5)) {
        if (r.hold) return this.tap(i, 'a', dt);
        if (this.goto(s, i, d, 1.6, dt)) { if (s.usable()) this.tap(i, 'b', dt); else i.b = true; }
        if (this.path || dist(r, d) < 1.7) return;
      }
      const seen = s.guards.find((q) => q.talk <= 1 && dist(q, d) < 6);
      if (seen && !(m.need && s.items.some((q) => q.kind === m.need && dist(q, r) < 4)) && s.path(r, seen, 'mate')) { if (this.goto(s, i, seen, 1.8, dt)) this.tap(i, 'b', dt); return; }
      if (s.job && !s.job.boss && s.job.t !== 'run') return this.job(s, i, dt);
      if (s.wants) { this.want = s.wants; this.wantT = 3; } else this.wantT -= dt; // Dave potrafi na chwilę zmienić zdanie, a bot nie biega wtedy w kółko
      if (this.wantT > 0 && !this.want.gate && s.isGap(this.want.x, this.want.z)) return this.bridge(s, i, this.want, dt);
      if (s.wants) return this.bridge(s, i, s.wants, dt);
      if (m.need) {
        if (r.hold && r.hold.kind === m.need) { if (this.goto(s, i, d, 1.3, dt)) this.tap(i, 'a', dt); return; }
        const it = s.items.find((q) => q.kind === m.need);
        if (it) return this.fetch(s, i, it, dt);
      }
      if (m.padsFor === 'R') {
        const p = s.pads[m.seq[m.i] - 1];
        if (this.goto(s, i, p, 0.6, dt)) this.tap(i, 'b', dt);
        return;
      }
      if (m.go && m.rt) { this.goto(s, i, m.rt, m.go, dt); return; }
      if (s.job) return this.job(s, i, dt);
      if (m.b && !m.b.shield && !r.hold && s.noise < 45) { if (this.goto(s, i, m.b, 1.7, dt)) i.b = true; return; }
      const mon = s.mons.filter((q) => !q.flee).sort((a, b) => dist(a, d) - dist(b, d))[0];
      if (mon && !s.muffled(mon)) {
        if (r.hold && r.hold.kind === 'pillow') { if (this.goto(s, i, mon, 1.5, dt)) this.tap(i, 'a', dt); return; }
        const pil = s.items.filter((q) => q.kind === 'pillow' && s.path(r, q, 'mate')).sort((a, b) => dist(a, r) - dist(b, r))[0];
        if (pil) return this.fetch(s, i, pil, dt);
      }
      const an = s.animals.find((a) => a.calm <= 0 && dist(a, d) < 4);
      if (an) { if (this.goto(s, i, an, 1.2, dt)) this.tap(i, 'b', dt); return; }
      const v = s.vases.filter((q) => !q.broken && q.wob > 0.15 && dist(q, d) < 3).sort((a, b) => b.wob - a.wob)[0];
      if (v) { this.goto(s, i, v, 1.15, dt); return; }
      const l = s.lego.filter((q) => dist(q, d) < 4).sort((a, b) => dist(a, d) - dist(b, d))[0];
      if (l && s.path(r, l, 'mate')) { this.goto(s, i, l, 0.3, dt); return; }
      this.goto(s, i, d, 1.8, dt);
    }
  }
  DWD.Bot = Bot;
})(typeof window === 'undefined' ? globalThis : window);
