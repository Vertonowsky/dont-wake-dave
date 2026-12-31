// Rysuje tę samą symulację dwa razy, oczami dwóch graczy: „sen” (lewa połowa, Dave) i „jawa” (prawa połowa, współlokator).
(function (g) {
  const DWD = g.DWD, T = g.THREE;
  const SHOT = { laser: ['bananaShot', 'laser'], fire: ['air', 'fire'], paper: ['paperShot', 'lasso'], bad: ['yogurt', 'fireball'] };
  const EYE = 1.12, ROOM = 2.7; // wysokość oczu i pomieszczeń
  const TALL = { shelf: 1.5, column: 2, tree: 2, tower: 1.7, crystal: 1.5, statue: 1.5, statueGold: 1.5, mushroom: 1.8, bones: 1.2 };
  const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  // wysokość podłogi; symulacja jest płaska, więc spadki muszą być łagodne
  const height = (DWD.height = (n, x, z) => {
    const { k, a } = n.relief, w = n.map[0].length, h = n.map.length;
    if (k === 'step') return a * smooth((x - w * 0.22) / (w * 0.5));
    if (k === 'hills') return (a * (1 + Math.sin(x * 0.42) * Math.cos(z * 0.4))) / 2;
    if (k === 'dais') return a * (1 - smooth((Math.hypot((x - w / 2) * 0.8, z - h / 2) - 2) / 8));
    return 0;
  });

  class Side {
    constructor(dream) {
      this.dream = dream;
      this.scene = new T.Scene();
      this.cam = new T.PerspectiveCamera(72, 1, 0.04, 140); this.cam.rotation.order = 'YXZ';
      this.yaw = 0; this.pitch = -0.1; this.bob = 0;
      this.hemi = dream ? new T.HemisphereLight(0xfff2ff, 0xb08ad0, 2.0) : new T.HemisphereLight(0xb4c4f0, 0x5a4a58, 1.7);
      this.sun = new T.DirectionalLight(dream ? 0xfff0c8 : 0xc3d3ff, dream ? 2.1 : 1.0);
      this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.bias = -0.002; this.sun.shadow.normalBias = 0.04;
      Object.assign(this.sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
      this.scene.add(this.hemi, this.sun, this.sun.target, this.cam);
      if (!dream) { // latarka współlokatora
        this.torch = new T.SpotLight(0xffdca8, 6, 14, 0.62, 0.6, 0.5); this.torch.position.set(-0.15, 0.25, 0); /* z tego miejsca stożek omija własne ręce */ this.torch.target.position.set(0, -0.15, -4);
        this.cam.add(this.torch, this.torch.target);
      }
      this.arms = new T.Group(); this.cam.add(this.arms); // ręce i przedmiot przed oczami
      this.objs = new Map(); this.fx = []; this.rings = []; this.kick = 0;
      this.aim = new T.Mesh(new T.RingGeometry(0.42, 0.52, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: dream ? '#ff4f5e' : '#ffe45c', transparent: true, depthWrite: false, side: T.DoubleSide })); // podświetla to, na co zadziała przycisk
      this.scene.add(this.aim);
      if (dream) { // smuga po ciosie
        this.slash = new T.Mesh(new T.TorusGeometry(0.5, 0.03, 4, 24, 2.4), new T.MeshBasicMaterial({ color: '#fff6c9', transparent: true, depthWrite: false }));
        this.slash.position.set(0, -0.12, -0.85); this.cam.add(this.slash);
      }
      this.fxMesh = new T.InstancedMesh(new T.BoxGeometry(0.09, 0.09, 0.09), new T.MeshBasicMaterial(), 160);
      this.fxMesh.frustumCulled = false; this.scene.add(this.fxMesh);
      this.fxMesh.setColorAt(0, new T.Color(1, 1, 1));
    }
  }

  class View {
    constructor(canvas) {
      this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFSoftShadowMap;
      this.r.setScissorTest(true);
      this.d = new Side(true); this.w = new Side(false);
      this.look = null; // { D:{yaw,pitch}, R:{...} } od graczy; bez wpisu kamera idzie za postacią bota
      this.quality = 1; this.slow = 0; this.frames = 0;
      this.shake = 0; this.t = 0; this.shakeOn = true;
      this.resize(); addEventListener('resize', () => this.resize());
    }
    // prostokąt ekranu danego świata; solo ('D' | 'R') = gra przez internet, widać tylko swój świat
    shows(side) { return !this.solo || (this.solo === 'D') === side.dream; }
    rect(side) { return this.solo ? { x: 0, w: this.W } : { x: side.dream ? 0 : this.W / 2, w: this.W / 2 }; }
    resize() {
      this.W = innerWidth; this.H = innerHeight;
      this.r.setPixelRatio(Math.min(devicePixelRatio, 1) * this.quality); this.r.setSize(this.W, this.H, false);
      for (const s of [this.d, this.w]) { s.cam.aspect = this.rect(s).w / this.H; s.cam.fov = this.solo ? 62 : 72; s.cam.updateProjectionMatrix(); }
    }
    h(x, z) { return height(this.sim.night, x, z); }

    // ---------- statyczna mapa ----------
    load(sim) {
      this.sim = sim; this.quality = 1; this.slow = this.frames = 0; this.resize();
      const n = sim.night, H = (x, z) => height(n, x, z), top = n.relief.a + ROOM;
      const rnd = (i, k) => { const v = Math.sin(i * 91.7 + k * 37.3) * 43758.5; return v - Math.floor(v); };
      for (const side of [this.d, this.w]) {
        if (side.map) { side.scene.remove(side.map); side.map.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) { o.geometry.dispose(); o.material.dispose(); } }); }
        for (const o of side.objs.values()) side.scene.remove(o);
        side.objs.clear(); side.fx.length = 0; for (const r of side.rings) side.scene.remove(r); side.rings.length = 0;
        const dr = side.dream, q = dr ? n.dream : n.real, k = dr ? 1 : 0, map = (side.map = new T.Group()), roof = !dr && !n.outdoor;
        const own = (geo, mat) => { const m = new T.Mesh(geo, mat); m.userData.own = true; map.add(m); return m; };
        side.scene.background = new T.Color(q.bg);
        side.scene.fog = dr ? new T.Fog(new T.Color(q.bg).lerp(new T.Color('#ffffff'), 0.45), 14, 75) : new T.Fog(q.bg, 7, n.outdoor ? 45 : 26);
        const c = q.floor.map((x) => new T.Color(x)), cw = new T.Color(q.wall), edge = c[0].clone().multiplyScalar(0.55), skirt = new T.Color('#6e6258'), rail = new T.Color('#d8d0c4');
        const wall = [], trim = [], deco = {}, decor = {}, lamps = [];
        const pos = [], col = [], quad = (a, b, d, e, color) => { for (const v of [a, b, d, a, d, e]) { pos.push(...v); col.push(color.r, color.g, color.b); } };
        const gapAt = (x, z) => sim.tile(x, z) === '~', deep = n.water ? -0.45 : -5;
        side.beams = []; side.belts = []; side.padMesh = {};
        for (let z = 0; z < sim.h; z++) for (let x = 0; x < sim.w; x++) {
          const ch = sim.grid[z][x], y = H(x, z);
          if (ch === '#') {
            const inner = [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([dx, dz]) => sim.grid[z + dz] && sim.grid[z + dz][x + dx] && sim.grid[z + dz][x + dx] !== '#');
            const tall = roof ? top : y + 1.7;
            if (!dr) wall.push({ x, z, y: y - 1, s: [1, tall - y + 1, 1], color: cw });
            if (!dr && inner.length && n.outdoor) trim.push({ x, z, y });
            for (const [dx, dz] of inner) {
              if (roof) for (const [lo, hi, color] of [[0, 0.16, skirt], [0.98, 1.04, rail]]) { // listwy idą po skosie razem z podłogą
                const p = (e, up) => { const px = x + dx * 0.52 + dz * e, pz = z + dz * 0.52 - dx * e; return [px, H(px, pz) + up, pz]; };
                quad(p(-0.52, lo), p(0.52, lo), p(0.52, hi), p(-0.52, hi), color);
              }
              const i = x * 57 + z * 131 + dx * 7 + dz * 3, v = rnd(i, k + 1);
              if ('~TSCO'.includes(sim.grid[z + dz][x + dx]) || v > 0.3 || (!dr && n.outdoor)) continue;
              const name = dr ? (v < 0.13 ? 'torch' : 'banner') : v < 0.1 ? 'sconce' : v < 0.2 ? 'window' : 'picture';
              (deco[name] = deco[name] || []).push({ x: x + dx * 0.5, z: z + dz * 0.5, y, ry: Math.atan2(dx, dz) });
            }
            continue;
          }
          const A = [x - 0.5, H(x - 0.5, z - 0.5), z - 0.5], B = [x - 0.5, H(x - 0.5, z + 0.5), z + 0.5], C = [x + 0.5, H(x + 0.5, z + 0.5), z + 0.5], D = [x + 0.5, H(x + 0.5, z - 0.5), z - 0.5];
          if (ch === '~') { // ściany przepaści albo basenu
            if (dr) continue; // sen rysuje dream.js
            const low = (v) => [v[0], y + deep - 0.2, v[2]];
            for (const [dx, dz, p, r] of [[0, -1, A, D], [0, 1, C, B], [-1, 0, B, A], [1, 0, D, C]]) if (!gapAt(x + dx, z + dz)) quad(p, low(p), low(r), r, edge);
            const Y = (v) => [v[0], v[1] + deep, v[2]];
            const lc = new T.Color(n.water ? '#2f86b8' : '#03050a').multiplyScalar(1 - ((x + z) % 2) * 0.12);
            (side.liquid = side.liquid || { pos: [], col: [] });
            for (const v of [Y(A), Y(B), Y(C), Y(A), Y(C), Y(D)]) { side.liquid.pos.push(...v); side.liquid.col.push(lc.r, lc.g, lc.b); }
            continue;
          }
          if (!dr) quad(A, B, C, D, c[(x + z) % 2]);
          if (n.decor[ch]) { const name = n.decor[ch][k], sy = TALL[name] || 1; (decor[name] = decor[name] || []).push({ x, z, y: y - 0.03, s: [1, sy, 1], ry: 'bush rock crystal mushroom cloud bones statue statueGold tree'.split(' ').includes(name) ? ((x * 7 + z * 13) % 6) - 3 : 0 }); }
          if (ch === 'P') { const p = DWD.model(dr ? 'plateDream' : 'plate'); p.position.set(x, y, z); map.add(p); }
          if (ch === '|') { const b = DWD.model(dr ? 'flame' : 'beam'); b.position.set(x, y, z); b.scale.setScalar(1.5); map.add(b); side.beams.push(b); }
          if (ch === '<' || ch === '>') {
            const a = own(new T.ConeGeometry(0.22, 0.4, 3), new T.MeshBasicMaterial({ color: dr ? '#38e0c8' : '#ffd23f' }));
            a.userData.dir = ch === '>' ? 1 : -1; a.userData.x = x; a.rotation.z = (-a.userData.dir * Math.PI) / 2; a.position.set(x, y - 0.08, z); side.belts.push(a);
          }
          if (roof && x % 4 === 2 && z % 4 === 2) lamps.push({ x, z, y: top });
        }
        const mesh = (p, cl, mat) => { const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(p, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); geo.computeVertexNormals(); return own(geo, mat); };
        if (dr) DWD.dreamMap(side, sim, map, own, H, deep, deco.torch);
        else mesh(pos, col, new T.MeshToonMaterial({ vertexColors: true, gradientMap: DWD.mats.ramp, side: T.DoubleSide })).receiveShadow = true;
        if (side.liquid) { mesh(side.liquid.pos, side.liquid.col, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })); side.liquid = null; }
        if (!dr) map.add(DWD.instances('wall', wall));
        if (!dr && n.outdoor) map.add(DWD.instances('fence', trim));
        for (const set of [decor, deco]) for (const [name, list] of Object.entries(set)) map.add(DWD.instances(name, list));
        if (roof) {
          const cl = own(new T.PlaneGeometry(sim.w, sim.h), new T.MeshBasicMaterial({ color: cw.clone().multiplyScalar(0.42) }));
          cl.rotation.x = Math.PI / 2; cl.position.set((sim.w - 1) / 2, top, (sim.h - 1) / 2);
          map.add(DWD.instances('ceilLamp', lamps));
        } else this.sky(side, n, map, own, rnd);
        for (const p of sim.pads) {
          const m = own(new T.CylinderGeometry(0.42, 0.45, 0.07, [3, 3, 24, 4, 8][p.n]), new T.MeshToonMaterial({ color: DWD.PAD_COLORS[p.n], gradientMap: DWD.mats.ramp, emissive: DWD.PAD_COLORS[p.n], emissiveIntensity: 0.15 }));
          m.position.set(p.x, H(p.x, p.z) + 0.04, p.z); side.padMesh[p.n] = m;
        }
        side.scene.add(map);
        side.dave = side.dave || this.addRig(side, dr ? 'daveDream' : 'daveReal');
        side.mate = side.mate || this.addRig(side, dr ? 'mateDream' : 'mateReal');
        // własnego ciała nie widać
        (dr ? side.dave : side.mate).root.visible = false;
        const e = dr ? sim.dave : sim.mate; side.yaw = Math.atan2(e.fx, e.fz);
      }
    }
    sky(side, n, map, own, rnd) {
      const dr = side.dream, w = n.map[0].length, h = n.map.length, cx = w / 2, cz = h / 2;
      if (dr) DWD.dreamSky(side, n.dream, own, new T.Vector3(-0.42, 0.5, 0.62)).position.set(cx, 0, cz);
      else {
      // kopuła z przejściem kolorów
      const geo = new T.SphereGeometry(110, 24, 14), a = new T.Color(n.real.bg), b = a.clone().lerp(new T.Color('#4a5fa8'), 0.5), cl = [];
      for (let i = 0; i < geo.attributes.position.count; i++) { const t = a.clone().lerp(b, 1 - smooth(Math.abs(geo.attributes.position.getY(i)) / 60)); cl.push(t.r, t.g, t.b); }
      geo.setAttribute('color', new T.Float32BufferAttribute(cl, 3));
      own(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false })).position.set(cx, 0, cz);
      const moon = own(new T.SphereGeometry(5, 24, 16), new T.MeshBasicMaterial({ color: '#f3f0dc', fog: false })); moon.position.set(cx + 34, 34, cz - 70);
      }
      const ring = (count, r0, r1, f) => Array.from({ length: count }, (_, i) => { const t = (i / count) * 6.283 + rnd(i, 4) * 0.3, r = r0 + rnd(i, 5) * (r1 - r0); return { x: cx + Math.cos(t) * r, z: cz + Math.sin(t) * r, ry: rnd(i, 6) * 6, ...f(i) }; });
      if (dr) {
        map.add(DWD.instances('cloudBig', ring(34, 24, 52, (i) => { const s = 1.4 + rnd(i, 7) * 2.6; return { y: -4 + rnd(i, 8) * 20, s: [s, s * 0.8, s] }; }), [['s', '#ffffff', [0.9], [-0.7, 0, 0]], ['s', '#ffffff', [1.2], [0.4, 0.2, 0]], ['s', '#ffffff', [0.7], [1.5, -0.1, 0.2]]]));
        const { floor, wall, lava } = n.dream; // kolory z palety nocy, żeby nad lawą nie rosła zielona trawa
        map.add(DWD.instances('island' + n.name, ring(9, 25, 44, (i) => { const s = 1 + rnd(i, 9) * 1.8; return { y: 1 + rnd(i, 3) * 8, s: [s, s, s] }; }),
          [['k', wall, [2.2, 3.4, 7], [0, -1.7, 0], [Math.PI, 0, 0]], ['c', floor[1], [2.25, 2.2, 0.35, 9], [0, 0.1, 0]], ['c', '#fff3d9', [0.4, 0.5, 2], [0.4, 1.2, 0]], ['k', lava, [0.65, 1.1], [0.4, 2.7, 0]], ['c', '#fff3d9', [0.28, 0.34, 1.3], [-0.7, 0.9, 0.4]], ['k', lava, [0.48, 0.8], [-0.7, 1.9, 0.4]]]));
      } else {
        const win = []; for (let y = 0; y < 5; y++) for (const x of [-0.3, 0, 0.3]) if ((x * 10 + y * 7) % 3) for (const s of [1, -1]) win.push(['b', '!#ffce7a', [0.14, 0.1, 0.02], [x, 0.12 + y * 0.18, 0.5 * s]], ['b', '!#ffce7a', [0.02, 0.1, 0.14], [0.5 * s, 0.12 + y * 0.18, x]]);
        map.add(DWD.instances('house', ring(46, 20, 40, (i) => ({ y: -6, s: [4 + rnd(i, 2) * 3, 9 + rnd(i, 7) * 13, 4 + rnd(i, 8) * 3] })), [['b', '#26304a', [1, 1, 1], [0, 0.5, 0]], ...win]));
        const st = []; for (let i = 0; i < 260; i++) { const t = rnd(i, 1) * 6.283, p = 0.15 + rnd(i, 2) * 1.3; st.push(cx + Math.cos(t) * Math.cos(p) * 100, Math.sin(p) * 100, cz + Math.sin(t) * Math.cos(p) * 100); }
        const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(st, 3));
        const pts = new T.Points(pg, new T.PointsMaterial({ color: '#dfe8ff', size: 2.2, sizeAttenuation: false, fog: false })); pts.userData.own = true; map.add(pts);
      }
    }
    addRig(side, name) { const q = DWD.rigs[name](); side.scene.add(q.root); return q; }

    // ---------- obiekty ruchome ----------
    obj(side, id, make) {
      let o = side.objs.get(id);
      if (!o) { o = make(); side.objs.set(id, o); side.scene.add(o); }
      o.userData.seen = this.frame;
      return o;
    }
    animRig(q, e, t, dt) {
      const sp = Math.hypot(e.vx, e.vz), sw = Math.sin(t * 11) * Math.min(1, sp / 2.5) * 0.8;
      q.root.position.set(e.x, this.h(e.x, e.z) + Math.abs(Math.sin(t * 11)) * Math.min(1, sp / 3) * 0.07, e.z);
      const want = Math.atan2(e.fx, e.fz); let dr = want - q.root.rotation.y;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr)); q.root.rotation.y += dr * Math.min(1, dt * 14);
      q.legL.rotation.x = sw; q.legR.rotation.x = -sw;
      return sw;
    }
    // partner stojący w tym samym miejscu zasłoniłby cały ekran, więc rysuj go co najmniej krok dalej
    apart(q, side, e) {
      const p = q.root.position; let dx = p.x - e.x, dz = p.z - e.z; const l = Math.hypot(dx, dz);
      if (l >= 1) return;
      if (l < 0.05) { dx = Math.sin(side.yaw); dz = Math.cos(side.yaw); } else { dx /= l; dz /= l; }
      p.x = e.x + dx; p.z = e.z + dz;
    }
    setHand(q, name) {
      if (q.handName === name) return;
      q.handName = name; q.hand.clear();
      if (name) q.hand.add(DWD.model(name));
    }
    // kładzie płaską siatkę (y lokalne = góra) na pofalowanej podłodze
    drape(m, ox, oz, ry, s) {
      const p = m.geometry.attributes.position, c = Math.cos(ry), n = Math.sin(ry), h0 = this.h(ox, oz);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i) * s, z = p.getZ(i) * s; p.setY(i, this.h(ox + x * c + z * n, oz - x * n + z * c) - h0); }
      p.needsUpdate = true;
    }
    viewModel(side, name, dt) {
      const a = side.arms, s = this.sim, dr = side.dream, e = dr ? s.dave : s.mate;
      if (a.userData.name !== name) {
        a.userData.name = name; a.clear();
        const skin = dr ? '#ffd23f' : '#f3c6a0', two = !dr && name && DWD.ITEMS[name.slice(2)].tool;
        const arm = (x) => { const m = DWD.model('fp' + (dr ? 'D' : 'R'), [['c', skin, [0.035, 0.045, 0.34], [0, 0, -0.17], [Math.PI / 2, 0, 0]], ['s', dr ? '#fff0a8' : skin, [0.05], [0, 0, 0.01]]]); m.position.set(x, 0, 0); return m; };
        if (name) { const it = DWD.model(name); it.scale.setScalar(two ? 0.42 : 0.48); it.position.set(two ? -0.25 : 0, two ? 0.02 : 0.03, two ? 0.06 : 0); a.add(it); }
        a.add(arm(0)); if (two || !name) a.add(arm(-0.5));
        a.traverse((o) => { o.castShadow = o.receiveShadow = false; });
        a.rotation.order = 'YXZ';
      }
      const hit = dr ? Math.max(0, s.dave.swing) / 0.22 : 0, sw = Math.sin(hit * Math.PI), b = this.shakeOn ? side.bob : 0;
      a.position.set(0.25 + Math.cos(b * 0.5) * 0.008 - sw * 0.16, -0.31 + Math.abs(Math.sin(b * 0.5)) * 0.012 + sw * 0.07 + (e.lull ? Math.sin(this.t * 4) * 0.03 : 0), -0.55 - sw * 0.1);
      a.rotation.set(-0.28 + sw * 0.45, Math.PI - (name ? 0.15 : 0) + sw * 0.9, 0);
    }
    sync(side, dt) {
      const s = this.sim, dr = side.dream, t = this.t, pre = dr ? 'd_' : 'r_';
      const D = side.dave, R = side.mate, hold = s.mate.hold;
      if (dr) DWD.dreamTick(side, t);
      if (!dr) { // śpiący Dave oczami współlokatora
        this.animRig(D, s.dave, t, dt); this.apart(D, side, s.mate);
        const hit = Math.max(0, s.dave.swing) / 0.22;
        D.armR.rotation.x = -hit * 1.6; D.armL.rotation.x = Math.sin(t * 2) * 0.08;
        D.hand.rotation.x = -Math.sin(hit * Math.PI) * 1.5; D.hand.position.y = 0.72 + Math.sin(hit * Math.PI) * 0.25;
        this.setHand(D, pre + s.dave.weapon);
        D.root.rotation.z = Math.sin(t * 1.7) * 0.06;
        D.root.visible = !(s.dave.hurt > 0 && Math.floor(t * 14) % 2);
        if (s.state === 'wake') { D.root.visible = true; D.root.position.y += Math.abs(Math.sin(t * 9)) * 0.5; }
      } else { // współlokator, czyli kurczak, oczami Dave'a
        const sr = this.animRig(R, s.mate, t + 0.4, dt); this.apart(R, side, s.dave);
        R.armL.rotation.z = -Math.abs(sr) * 0.8; R.armR.rotation.z = Math.abs(sr) * 0.8;
        R.root.rotation.z = s.mate.lull ? Math.sin(t * 4) * 0.15 : 0;
        this.setHand(R, hold ? pre + hold.kind : null);
        R.hand.position.set(0, 1.32, 0.05);
      }
      this.viewModel(side, dr ? (s.pals.some((p) => p.held) ? null : pre + s.dave.weapon) : hold ? pre + hold.kind : null, dt);

      const put = (e, name, y = 0) => { const o = this.obj(side, e.id, () => DWD.model(name)); o.position.set(e.x, this.h(e.x, e.z) + y, e.z); return o; };
      const at = (id, name, e, y = 0) => { const o = this.obj(side, id, () => DWD.model(name)); o.position.set(e.x, this.h(e.x, e.z) + y, e.z); return o; };
      for (const i of s.items) { const tool = DWD.ITEMS[i.kind].tool, o = put(i, pre + i.kind, (i.y || 0) + (tool ? 0.02 : 0.45 + Math.sin(t * 2 + i.id) * 0.05)); if (!tool) o.rotation.y = t * 0.8 + i.id; o.rotation.x = i.fly ? t * 8 : 0; }
      for (const v of s.vases) {
        at('b' + v.id, dr ? 'orbBase' : 'vase', v);
        if (v.broken) { if (!dr) at('x' + v.id, 'shards', v); }
        else at(v.id, dr ? 'orbTop' : 'vaseTop', v, 0.5).rotation.z = Math.sin(t * 16) * v.wob * 0.55;
      }
      for (const n of s.noisy) { const o = put(n, dr ? 'banshee' : s.night.noisy), k = n.on ? 1 + Math.sin(t * 30) * 0.12 : 1; o.scale.set(k, 2 - k, k); o.rotation.z = n.on ? Math.sin(t * 40) * 0.1 : 0; o.rotation.y = dr ? Math.atan2(s.dave.x - n.x, s.dave.z - n.z) : 0; }
      if (!dr) for (const l of s.lego) put(l, 'lego');
      if (!dr) for (const k of s.ducks) put(k, 'duck').rotation.y = t;
      const j = s.job;
      if (!dr && j) {
        if (j.t === 'cable') for (const o of j.opts) put(o, 'jCable' + o.c);
        else if (!j.boss) {
          const o = at('j' + j.id + (j.t === 'panel' && j.on ? 'on' : ''), { hold: 'jPlates', panel: j.on ? 'jFuseOn' : 'jFuseOff', ask: 'jNeighbor', run: 'jHamster' }[j.t], j);
          if (j.t === 'hold') o.rotation.z = Math.sin(t * 9) * 0.13 * (1 - j.k / j.n);
          if (j.t === 'ask') { o.rotation.y = Math.atan2(s.mate.x - j.x, s.mate.z - j.z); o.position.y += Math.abs(Math.sin(t * 8)) * 0.06; }
          if (j.t === 'run') { o.rotation.y = Math.atan2(j.vx, j.vz); o.position.y += Math.abs(Math.sin(t * 16)) * 0.07; }
        }
      }
      for (const c of s.crystals) { const o = put(c, dr ? 'gem' : 'sock', dr ? 0.2 + Math.sin(t * 3 + c.id) * 0.1 : 0); if (dr) o.rotation.y = t * 2; }
      for (const p of s.pals) {
        const o = put(p, dr ? p.look[1] : p.look[0]);
        if (!p.held) { o.rotation.set(0, Math.atan2((dr ? s.dave : s.mate).x - p.x, (dr ? s.dave : s.mate).z - p.z), dr ? 0 : Math.sin(t * 1.5) * 0.08); continue; }
        // na rękach Dave'a: u niego przed oczami, u współlokatora na ramieniu
        const y = dr ? side.yaw : D.root.rotation.y, f = dr ? 0.75 : 0.25;
        o.position.x += Math.sin(y) * f + Math.cos(y) * 0.55; o.position.z += Math.cos(y) * f - Math.sin(y) * 0.55; o.position.y += dr ? 0.55 : 0.85;
        o.rotation.order = 'YXZ'; o.rotation.set(0, y, Math.PI / 2);
      }
      for (const m of s.mons) {
        const o = put(m, dr ? m.look[1] : m.look[0]);
        const mov = Math.hypot(m.vx, m.vz) > 0.1;
        const face = mov ? Math.atan2(m.vx, m.vz) : m.boss && m.rush ? Math.atan2(m.rush.dx, m.rush.dz) : Math.atan2(s.dave.x - m.x, s.dave.z - m.z);
        o.rotation.y = face;
        const dizzy = m.boss && !m.shield;
        const br = dr ? 1 + Math.sin(t * 4 + m.id) * 0.04 : 1 + (m.boss && !dizzy ? Math.sin(t * 26) * 0.015 : 0);
        o.scale.set(2 - br, br, 2 - br);
        o.rotation.z = dizzy ? Math.sin(t * 5) * 0.16 : m.rush && m.rush.t > 0 ? Math.sin(t * 50) * 0.06 : 0;
        if (o.children[0]) o.children[0].material = m.flash > 0 ? DWD.mats.flashMat : DWD.mats.solidMat;
      }
      for (const q of s.shots) { const o = put(q, SHOT[q.kind][dr ? 1 : 0], q.mine ? 0.1 : 0.15); o.rotation.y = Math.atan2(q.vx, q.vz); if (!dr && q.kind === 'laser') o.rotation.x = t * 12; }
      for (const q of s.ghosts) { const o = put(q, dr ? 'ghost' : 'moth', Math.sin(t * 6 + q.id) * 0.12); o.rotation.y = Math.atan2(s.dave.x - q.x, s.dave.z - q.z); if (!dr) o.scale.x = 0.6 + Math.abs(Math.sin(t * 25 + q.id)) * 0.6; }
      for (const a of s.animals) { const o = put(a, dr ? 'puff' : s.night.animal, Math.abs(Math.sin(t * 9)) * Math.min(0.1, Math.hypot(a.vx, a.vz))); if (Math.hypot(a.vx, a.vz) > 0.1) o.rotation.y = Math.atan2(a.vx, a.vz); }
      for (const q of s.guards) {
        const o = this.obj(side, 'rig' + q.id, () => {
          const r = DWD.rigs[dr ? 'guardDream' : 'guardReal'](), geo = new T.CircleGeometry(4.2, 20, Math.PI / 2 - 0.64, 1.28).rotateX(Math.PI / 2);
          r.cone = new T.Mesh(geo, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide })); r.cone.position.y = 0.06; r.cone.frustumCulled = false;
          r.root.add(r.cone); r.root.userData.rig = r; return r.root;
        });
        const r = o.userData.rig; this.animRig(r, q, t, dt); this.drape(r.cone, q.x, q.z, r.root.rotation.y, 1);
        r.cone.visible = q.talk <= 0; r.cone.material.color.set(q.sees ? '#ff3f3f' : '#ffe08a'); r.cone.material.opacity = q.sees ? 0.5 : 0.32;
      }
      for (const z of s.zones) {
        const o = this.obj(side, z.id, () => {
          const grp = new T.Group(), mk = (geo, color, op) => { const m = new T.Mesh(geo.rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: T.DoubleSide })); grp.add(m); return m; };
          mk(new T.CircleGeometry(z.r, 28), dr ? '#ff3fa0' : '#000000', 0.45); mk(new T.RingGeometry(z.r * 0.9, z.r, 32), '#ff4f5e', 0.95);
          for (const m of grp.children) this.drape(m, z.x, z.z, 0, 1);
          const drop = DWD.model(dr ? 'fireball' : 'yogurt'); drop.scale.setScalar(1.6); grp.add(drop); return grp; // spadający pocisk widać też z poziomu oczu
        });
        const k = Math.max(0.05, Math.min(1, 1.15 - z.t / z.max));
        o.position.set(z.x, this.h(z.x, z.z) + 0.07, z.z); o.children[0].scale.set(k, 1, k); o.children[2].position.y = z.t * 6 - 0.6; o.children[2].visible = z.t < 0.9;
      }
      for (const key of s.bridges) { const [x, z] = key.split(',').map(Number); at('br' + key, dr ? 'crystalTile' : 'plankTile', { x, z }, -0.03); }
      for (const b of side.beams) { b.visible = !s.gateOpen; if (dr) b.scale.y = 1.6 + Math.sin(t * 9 + b.position.x + b.position.z) * 0.3; }
      for (const a of side.belts) a.position.x = a.userData.x + a.userData.dir * (((t * 1.7) % 1) - 0.5);
      for (const p of s.pads) { const m = side.padMesh[p.n], on = p.lit > 0 || s.m.padsFor; m.material.emissiveIntensity = p.lit > 0 ? 1.2 : on ? 0.35 + Math.sin(t * 4) * 0.15 : 0.1; }
      // sprzątanie tego, co zniknęło z symulacji
      for (const [id, o] of side.objs) if (o.userData.seen !== this.frame) { side.scene.remove(o); side.objs.delete(id); }
      // fale dźwięku z dzwoniących rzeczy, smuga za rzuconym przedmiotem
      const every = (sec) => Math.floor(t / sec) !== Math.floor((t - dt) / sec);
      if (every(0.55)) for (const n of s.noisy) if (n.on) this.ring(n.x, n.z, '#ff8080', 2.2, dr ? 'd' : 'r');
      if (every(0.05)) for (const i of s.items) if (i.fly) this.burst(i.x, i.z, '#ffffff', 1, dr ? 'd' : 'r', -1);
      const a = this.target(side), k = side.aim; k.visible = !!a;
      if (a) { const q = (a.r ? a.r * 2 : 1) * (1.1 + Math.sin(t * 7) * 0.1); k.position.set(a.x, this.h(a.x, a.z) + 0.09, a.z); k.scale.set(q, 1, q); k.material.opacity = 0.75; }
      if (dr) { const w = DWD.ITEMS[s.dave.weapon], q = Math.max(0, s.dave.swing) / 0.22; side.slash.visible = q > 0 && !w.shot; side.slash.material.opacity = q * 0.8; side.slash.rotation.z = 0.2 + q * 1.4; }
      this.particles(side, dt);
    }
    // na co zadziała teraz przycisk danego gracza
    target(side) {
      const s = this.sim, r = s.mate, w = DWD.ITEMS[s.dave.weapon];
      if (s.state !== 'play') return null;
      if (side.dream) return s.mons.find((m) => s.inArc(m, w.shot ? 5 : w.range + m.r - 0.3)) || null;
      const u = s.usable(); if (u) return u.t === 'grip' && s.m.grip ? null : u.o;
      if (!r.hold) return s.itemAhead();
      if (r.hold.kind === 'plank') return s.gapNear();
      return !DWD.ITEMS[r.hold.kind].tool && DWD.dist(r, s.dave) < 1.7 ? s.dave : null;
    }
    sides(only) { return only === 'd' ? [this.d] : only === 'r' ? [this.w] : [this.d, this.w]; }
    ring(x, z, color, r = 1.5, only) { // rozchodząca się fala na podłodze
      for (const side of this.sides(only)) {
        if (!this.shows(side) || side.rings.length > 20) continue;
        const m = new T.Mesh(this.ringGeo = this.ringGeo || new T.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: T.DoubleSide }));
        m.position.set(x, this.h(x, z) + 0.12, z); m.userData = { t: 0, r }; side.rings.push(m); side.scene.add(m);
      }
    }
    // g = ciężar cząstek; ujemny unosi je w górę
    burst(x, z, color, n = 12, only, g = 9) {
      for (const side of this.sides(only)) if (this.shows(side)) for (let i = 0; i < n && side.fx.length < 160; i++) {
        const a = Math.random() * 6.28, v = 1 + Math.random() * 2.5, y = this.h(x, z);
        const up = g > 0 ? 1 : 0.25;
        side.fx.push({ g, x, y: y + 0.7, y0: y + 0.05, z, vx: Math.cos(a) * v * up, vy: (1.5 + Math.random() * 3) * up, vz: Math.sin(a) * v * up, t: 0.7 + Math.random() * 0.3, c: new T.Color(Array.isArray(color) ? color[i % color.length] : color) });
      }
    }
    particles(side, dt) {
      const m = new T.Matrix4(); let i = 0;
      side.fx = side.fx.filter((p) => (p.t -= dt) > 0);
      for (const p of side.fx) {
        p.vy -= p.g * dt; p.x += p.vx * dt; p.y = Math.max(p.y0, p.y + p.vy * dt); p.z += p.vz * dt;
        const k = Math.min(1, p.t * 2); m.makeScale(k, k, k).setPosition(p.x, p.y, p.z);
        side.fxMesh.setMatrixAt(i, m); side.fxMesh.setColorAt(i, p.c); i++;
      }
      side.rings = side.rings.filter((r) => {
        const u = r.userData; u.t += dt / 0.6;
        if (u.t >= 1) { side.scene.remove(r); r.material.dispose(); return false; }
        const k = 0.2 + u.r * (1 - (1 - u.t) ** 2); r.scale.set(k, 1, k); r.material.opacity = 0.8 * (1 - u.t); return true;
      });
      side.fxMesh.count = i; side.fxMesh.instanceMatrix.needsUpdate = true; side.fxMesh.instanceColor.needsUpdate = true;
    }

    // rzut punktu (y liczone od podłogi) na piksele ekranu; behind = za plecami, wtedy x wskazuje krótszą stronę obrotu
    project(side, x, y, z) {
      const v = new T.Vector3(x, y + this.h(x, z), z).applyMatrix4(side.cam.matrixWorldInverse), { x: lo, w } = this.rect(side);
      if (v.z > -0.15) return { x: v.x > 0 ? lo + this.W : lo - this.W, y: this.H * 0.45, behind: true };
      v.applyMatrix4(side.cam.projectionMatrix);
      return { x: ((v.x + 1) / 2) * w + lo, y: ((1 - v.y) / 2) * this.H };
    }
    // co 60 klatek: jeśli wiele z nich się spóźniło, zmniejsz rozdzielczość; pojedyncze przycięcia (wczytanie mapy) się nie liczą
    adapt(ms) {
      if (ms > 18 && ms < 80) this.slow++;
      if (++this.frames < 60) return;
      if (this.slow > 12 && this.quality > 0.55) { this.quality *= 0.85; this.resize(); }
      this.slow = this.frames = 0;
    }
    render(dt) {
      this.frame = (this.frame || 0) + 1; this.t += dt;
      this.shake = Math.max(0, this.shake - dt * 2.5);
      for (const side of [this.d, this.w]) {
        if (!this.shows(side)) continue;
        const e = side.dream ? this.sim.dave : this.sim.mate, look = this.look && this.look[side.dream ? 'D' : 'R'];
        if (look) { side.yaw = look.yaw; side.pitch = look.pitch; }
        else { // bot: łagodne podążanie, żeby kamera nie szarpała
          const d = Math.atan2(e.fx, e.fz) - side.yaw; side.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 3.5); side.pitch = -0.12;
        }
        const sp = Math.min(1, Math.hypot(e.vx, e.vz) / 3); side.bob += dt * 11 * sp;
        const bob = this.shakeOn ? Math.abs(Math.sin(side.bob * 0.5)) * 0.035 * sp : 0, sh = this.shakeOn ? this.shake * 0.025 : 0;
        const y = this.h(e.x, e.z) + EYE + bob; side.eyeY = Math.abs((side.eyeY || 0) - y) > 1 ? y : side.eyeY + (y - side.eyeY) * Math.min(1, dt * 14 || 1);
        side.cam.position.set(e.x, side.eyeY, e.z);
        if (side.kick > 0) { side.kick = Math.max(0, side.kick - dt * 4); side.cam.fov = (this.solo ? 62 : 72) + (this.shakeOn ? side.kick * 12 : 0); side.cam.updateProjectionMatrix(); } // szarpnięcie przy uniku
        // kamera three.js patrzy w -z, a postacie w +z
        side.cam.rotation.set(side.pitch + Math.cos(this.t * 53) * sh, side.yaw + Math.PI + Math.sin(this.t * 61) * sh, side.dream && this.shakeOn ? Math.sin(this.t * 0.8) * 0.012 : 0);
        side.cam.updateMatrixWorld(); // przed sync, bo HUD rzutuje z tej macierzy
        this.sync(side, dt);
        side.sun.target.position.set(e.x, 0, e.z); side.sun.position.set(e.x - 6, 15, e.z + 5);
        const { x, w } = this.rect(side);
        this.r.setViewport(x, 0, w, this.H); this.r.setScissor(x, 0, w, this.H);
        this.r.render(side.scene, side.cam);
      }
    }
  }
  DWD.View = View;
})(window);
