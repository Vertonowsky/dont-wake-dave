// Wygląd mapy snu: teksturowane mury i podłogi, zacienione kąty, drobiazgi na ziemi, żywa lawa, niebo i pyłki.
// Tekstury są rysowane w locie (bez plików) w odcieniach szarości, a kolor nadaje paleta nocy (nights.js, dream).
(function (g) {
  const DWD = g.DWD, T = g.THREE, cache = {};
  const THEMES = {
    castle: { floor: 'grass', wall: 'brick', top: 'merlon', props: ['tuft', 'tuft', 'flower', 'pebble'], mote: '#fff3b0' },
    crypt: { floor: 'slab', wall: 'brick', top: 'merlon', props: ['pebble', 'bone', 'candle', 'shard'], mote: '#c79bff' },
    forest: { floor: 'grass', wall: 'hedge', top: 'leaf', props: ['tuft', 'flower', 'shroom', 'tuft'], mote: '#f6ff9a' },
    bazaar: { floor: 'tile', wall: 'brick', top: 'merlon', props: ['coin', 'pebble', 'pot', 'coin'], mote: '#ffe08a' },
    reef: { floor: 'sand', wall: 'rock', top: 'coral', props: ['star', 'weed', 'pebble', 'weed'], mote: '#9fe8ff' },
    tomb: { floor: 'slab', wall: 'brick', top: 'merlon', props: ['coin', 'pebble', 'bone', 'pot'], mote: '#ffd98a' },
    sky: { floor: 'slab', wall: 'brick', top: 'spike', props: ['shard', 'tuft', 'pebble'], mote: '#ffffff' },
    time: { floor: 'tile', wall: 'brick', top: 'ball', props: ['coin', 'shard', 'pebble'], mote: '#8ff5e6' },
    hell: { floor: 'crack', wall: 'rock', top: 'spike', props: ['bone', 'candle', 'pebble', 'bone'], mote: '#ff9a3f' },
    palace: { floor: 'tile', wall: 'brick', top: 'ball', props: ['flower', 'candle', 'flower'], mote: '#ffd0ea' },
  };
  const PROPS = {
    tuft: (d) => [-0.09, 0, 0.09].map((x, i) => ['k', d.floor[i % 2], [0.04, 0.2 + (i % 2) * 0.09, 4], [x, 0.1, (i % 2) * 0.05], [0, 0, -x * 3]]),
    flower: () => [['c', '#4f8a4a', [0.012, 0.012, 0.2, 4], [0, 0.1, 0]], ['s', '#ffd23f', [0.035], [0, 0.22, 0]], ...[0, 1, 2, 3, 4].map((i) => ['s', '#fff0f7', [0.04], [Math.cos(i * 1.257) * 0.06, 0.21, Math.sin(i * 1.257) * 0.06], [0, 0, 0], [1, 0.5, 1]])],
    pebble: (d) => [['i', d.wall, [0.09], [0, 0.04, 0], [0.4, 0, 0.2]], ['i', d.wall, [0.055], [0.13, 0.03, 0.05]]],
    bone: () => [['c', '#e9dfc6', [0.025, 0.025, 0.24, 6], [0, 0.03, 0], [0, 0.4, Math.PI / 2]], ['s', '#f2ead7', [0.04], [0.11, 0.03, -0.05]], ['s', '#f2ead7', [0.04], [-0.11, 0.03, 0.05]]],
    candle: () => [['c', '#fff1d6', [0.04, 0.05, 0.16, 8], [0, 0.08, 0]], ['k', '!#ffb347', [0.025, 0.09, 6], [0, 0.21, 0]]],
    shard: (d) => [['o', '!' + d.lava, [0.07], [0, 0.1, 0], [0, 0, 0.2], [0.6, 1.7, 0.6]], ['o', '#ffffff', [0.05], [0.08, 0.06, 0.03], [0, 0, -0.4], [0.6, 1.5, 0.6]]],
    shroom: () => [['c', '#fff1d6', [0.03, 0.04, 0.12, 8], [0, 0.06, 0]], ['s', '#ff6b7d', [0.09], [0, 0.13, 0], [0, 0, 0], [1, 0.65, 1]]],
    coin: () => [['c', '#ffd23f', [0.07, 0.07, 0.02], [0, 0.015, 0]], ['c', '#ffe27a', [0.07, 0.07, 0.02], [0.08, 0.035, 0.03], [0.2, 0, 0.1]]],
    pot: (d) => [['s', d.wall, [0.12], [0, 0.11, 0]], ['c', d.wall, [0.08, 0.06, 0.08, 10], [0, 0.23, 0]]],
    star: () => [0, 1, 2, 3, 4].map((i) => ['s', '#ff8f6b', [0.05], [Math.cos(i * 1.257) * 0.08, 0.02, Math.sin(i * 1.257) * 0.08], [0, -i * 1.257, 0], [1.6, 0.5, 0.7]]),
    weed: () => [-0.06, 0.02, 0.08].map((x, i) => ['k', ['#3fbf9a', '#2f9f8a', '#58d6a8'][i], [0.035, 0.4 + i * 0.1, 5], [x, 0.2 + i * 0.05, i * 0.04], [0.1, 0, x * 2]]),
  };
  const TOPS = {
    merlon: [['b', '#ffffff', [0.34, 0.36, 0.3], [-0.25, 0.18, -0.16]], ['b', '#ffffff', [0.34, 0.36, 0.3], [0.25, 0.18, -0.16]]],
    leaf: [['s', '#ffffff', [0.34], [-0.25, 0.05, -0.18], [0, 0, 0], [1, 0.8, 1]], ['s', '#ffffff', [0.28], [0.22, 0.12, -0.15]], ['s', '#ffffff', [0.2], [0.02, 0.24, -0.25]]],
    coral: [['c', '#ffffff', [0.05, 0.09, 0.5, 6], [-0.2, 0.22, -0.2], [0, 0, 0.3]], ['c', '#ffffff', [0.04, 0.07, 0.4, 6], [0.05, 0.2, -0.2], [0, 0, -0.35]], ['s', '#ffffff', [0.18], [0.3, 0.06, -0.2]]],
    spike: [['k', '#ffffff', [0.15, 0.62, 5], [-0.24, 0.3, -0.16]], ['k', '#ffffff', [0.11, 0.4, 5], [0.2, 0.2, -0.16]]],
    ball: [['b', '#ffffff', [0.3, 0.16, 0.3], [0, 0.08, -0.17]], ['s', '#ffd23f', [0.16], [0, 0.3, -0.17]]],
  };

  // ---------- tekstury ----------
  const S = 512;
  const paint = (name, size, draw, color) => {
    if (cache[name]) return cache[name];
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    draw(cv.getContext('2d'), rnd);
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (color !== false) t.colorSpace = T.SRGBColorSpace;
    return (cache[name] = t);
  };
  const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;
  const wrap = (c, x, y, r, f) => { for (const ox of [0, x < r ? S : x > S - r ? -S : 0]) for (const oy of [0, y < r ? S : y > S - r ? -S : 0]) { c.save(); c.translate(x + ox, y + oy); f(c); c.restore(); if (!oy) continue; } };
  const speckle = (c, rnd, n, lo, hi, a) => { for (let i = 0; i < n; i++) { const r = 1 + rnd() * 3; c.fillStyle = grey(lo + rnd() * (hi - lo) | 0, a); c.fillRect(rnd() * S, rnd() * S, r, r); } };
  const block = (c, x, y, w, h, v) => { // kamień z jasną górną i ciemną dolną krawędzią
    c.fillStyle = grey(v); c.beginPath(); c.roundRect(x, y, w, h, 7); c.fill();
    c.fillStyle = grey(255, 0.35); c.fillRect(x + 5, y + 2, w - 10, 4); c.fillRect(x + 2, y + 5, 3, h - 10);
    c.fillStyle = grey(0, 0.28); c.fillRect(x + 5, y + h - 6, w - 10, 5); c.fillRect(x + w - 5, y + 5, 4, h - 10);
  };
  // dwie najbliższe odległości do punktów rozrzuconych po zawijającej się płytce; różnica = szczelina
  const cells = (c, rnd, size, n, color) => {
    const p = Array.from({ length: n }, () => [rnd() * size, rnd() * size, rnd()]), im = c.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let a = 1e9, b = 1e9, k = 0;
      for (const q of p) { let dx = Math.abs(x - q[0]), dy = Math.abs(y - q[1]); dx = Math.min(dx, size - dx); dy = Math.min(dy, size - dy); const l = Math.hypot(dx, dy); if (l < a) { b = a; a = l; k = q[2]; } else if (l < b) b = l; }
      const o = (y * size + x) * 4, v = color((b - a) / size, k, a / size); im.data[o] = v[0]; im.data[o + 1] = v[1]; im.data[o + 2] = v[2]; im.data[o + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  };
  const g3 = (v) => [v, v, v];
  const TEX = {
    grass: (c, rnd) => { c.fillStyle = grey(196); c.fillRect(0, 0, S, S); for (let i = 0; i < 90; i++) { const r = 30 + rnd() * 60, v = rnd() < 0.5 ? 160 : 235; wrap(c, rnd() * S, rnd() * S, r, (q) => { const gr = q.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, grey(v, 0.35)); gr.addColorStop(1, grey(v, 0)); q.fillStyle = gr; q.fillRect(-r, -r, 2 * r, 2 * r); }); } for (let i = 0; i < 5200; i++) { const x = rnd() * S, y = rnd() * S, l = 6 + rnd() * 12; c.strokeStyle = grey(130 + rnd() * 125 | 0, 0.55); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 7, y - l); c.stroke(); } },
    sand: (c, rnd) => { c.fillStyle = grey(222); c.fillRect(0, 0, S, S); for (let k = 0; k < 16; k++) { c.beginPath(); for (let x = 0; x <= S; x += 8) c.lineTo(x, k * 32 + 16 + Math.sin((x / S) * 6.283 * 2 + k) * 7); c.strokeStyle = grey(170, 0.5); c.lineWidth = 7; c.stroke(); c.translate(0, 5); c.strokeStyle = grey(255, 0.6); c.lineWidth = 4; c.stroke(); c.translate(0, -5); } speckle(c, rnd, 2600, 140, 255, 0.4); },
    slab: (c, rnd) => { c.fillStyle = grey(92); c.fillRect(0, 0, S, S); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 188 + rnd() * 55 | 0, cut = rnd(); if (cut < 0.3) { block(c, x * 128 + 3, y * 128 + 3, 122, 58, v); block(c, x * 128 + 3, y * 128 + 67, 122, 58, v - 14); } else if (cut < 0.55) { block(c, x * 128 + 3, y * 128 + 3, 58, 122, v); block(c, x * 128 + 67, y * 128 + 3, 58, 122, v + 8); } else block(c, x * 128 + 3, y * 128 + 3, 122, 122, v); } speckle(c, rnd, 2200, 90, 255, 0.22); },
    tile: (c, rnd) => { c.fillStyle = grey(120); c.fillRect(0, 0, S, S); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { block(c, x * 128 + 2, y * 128 + 2, 124, 124, (x + y) % 2 ? 236 : 196); c.save(); c.translate(x * 128 + 64, y * 128 + 64); c.rotate(Math.PI / 4); c.fillStyle = grey((x + y) % 2 ? 200 : 240); c.fillRect(-24, -24, 48, 48); c.strokeStyle = grey(120, 0.6); c.lineWidth = 3; c.strokeRect(-24, -24, 48, 48); c.restore(); } speckle(c, rnd, 900, 120, 255, 0.16); },
    crack: (c, rnd) => cells(c, rnd, S, 60, (e, k, a) => g3(e < 0.008 ? 40 : 150 + k * 80 + Math.min(20, e * 500) - a * 160)),
    brick: (c, rnd) => { c.fillStyle = grey(88); c.fillRect(0, 0, S, S); for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) { const x = k * 128 + (r % 2) * 64, v = 182 + ((k * 37 + r * 53 + 400) % 7) * 10; block(c, x + 2, r * 64 + 2, 124, 60, v); if (x < 0) block(c, x + S + 2, r * 64 + 2, 124, 60, v); } speckle(c, rnd, 3000, 90, 255, 0.24); },
    rock: (c, rnd) => cells(c, rnd, S, 44, (e, k, a) => g3(Math.max(70, 130 + k * 90 - a * 420 + Math.min(40, e * 700)))),
    hedge: (c, rnd) => { c.fillStyle = grey(96); c.fillRect(0, 0, S, S); for (let i = 0; i < 2600; i++) { const v = 120 + (i / 2600) * 90 + rnd() * 45 | 0, r = 9 + rnd() * 8, t = rnd() * 6.28; wrap(c, rnd() * S, rnd() * S, 20, (q) => { q.rotate(t); q.fillStyle = grey(v); q.beginPath(); q.ellipse(0, 0, r, r * 0.55, 0, 0, 7); q.fill(); }); } },
  };
  const tex = (n) => paint(n, S, TEX[n]);
  const glow = () => paint('glow', 64, (c) => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.3, 'rgba(255,255,255,.45)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); });
  const lavaTex = (hex) => { const k = new T.Color(hex), v = [k.r, k.g, k.b].map((q) => Math.pow(q, 1 / 2.2) * 255); return paint('lava' + hex, 192, (c, rnd) => cells(c, rnd, 192, 22, (e, q) => { const s = Math.max(0, 1 - e * 9), b = 0.5 + q * 0.18; return v.map((w) => Math.min(255, w * (b + s * 0.65) + s * s * 95)); })); };

  // ---------- mapa ----------
  // solidna siatka z płaskich czworokątów: rogi, kolory rogów i współrzędne tekstury w metrach
  class Quads {
    constructor() { this.p = []; this.c = []; this.u = []; }
    add(v, col, uv) { for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...v[i]); this.c.push(col[i].r, col[i].g, col[i].b); this.u.push(...uv[i]); } }
    mesh(own, mat) { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); q.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); q.computeVertexNormals(); const m = own(q, mat); m.castShadow = m.receiveShadow = true; return m; }
  }
  DWD.dreamMap = function (side, sim, map, own, H, deep, torches) {
    const n = sim.night, d = n.dream, th = THEMES[d.theme] || THEMES.castle, rnd = (i, k) => { const v = Math.sin(i * 57.3 + k * 91.1) * 43758.5; return v - Math.floor(v); };
    const C = (h) => new T.Color(h), f0 = C(d.floor[0]), f1 = C(d.floor[1]), wall = C(d.wall).lerp(C(d.bg).lerp(C('#ffffff'), 0.45), 0.1), glowC = C(d.lava), hz = C(d.bg).lerp(C('#ffffff'), 0.45);
    const isW = (x, z) => sim.tile(x, z) === '#', isG = (x, z) => sim.tile(x, z) === '~';
    // cień w kątach przy murach i cieplejszy blask przy krawędzi lawy
    const near = (x, z, f) => { let k = 0; for (const [a, b] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) k += f(x + a, z + b) ? 0.25 : 0; return k; };
    const ground = (x, z) => f0.clone().lerp(f1, 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(z * 0.7) * 1.7)).multiplyScalar(1.12 - near(x, z, isW) * 0.75).lerp(glowC, near(x, z, isG) * 0.45);
    const floor = new Quads(), walls = new Quads(), pit = new Quads(), ledge = [], plinth = [], top = [], props = {}, low = wall.clone().multiplyScalar(0.8), mid = wall.clone().multiplyScalar(1.5), high = wall.clone().multiplyScalar(1.3).lerp(hz, 0.22), deepC = wall.clone().multiplyScalar(0.55).lerp(glowC, 0.55);
    for (let z = 0; z < sim.h; z++) for (let x = 0; x < sim.w; x++) {
      const ch = sim.grid[z][x], y = H(x, z);
      if (ch === '#') {
        const tall = (a, b) => H(a, b) + 2.35, P = [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]].map(([a, b]) => [x + a, z + b]);
        walls.add(P.map(([a, b]) => [a, tall(a, b), b]), [high, high, high, high], P.map(([a, b]) => [a / 4, b / 4]));
        for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          if (!sim.grid[z + dz] || !sim.grid[z + dz][x + dx] || isW(x + dx, z + dz)) continue;
          const cx = x + dx * 0.5, cz = z + dz * 0.5, L = [cx - dz * 0.5, cz + dx * 0.5], R = [cx + dz * 0.5, cz - dx * 0.5], gap = isG(x + dx, z + dz), u0 = (L[0] * dz - L[1] * dx) / 4, u1 = u0 + 0.25;
          const row = (lo, hi, a, b) => { const v = [[L[0], H(...L) + lo, L[1]], [R[0], H(...R) + lo, R[1]], [R[0], H(...R) + hi, R[1]], [L[0], H(...L) + hi, L[1]]]; walls.add(v, [a, a, b, b], [[u0, lo / 4], [u1, lo / 4], [u1, hi / 4], [u0, hi / 4]]); };
          if (gap) row(deep, 0, deepC, low); row(0, 0.7, low, mid); row(0.7, 2.35, mid, high);
          const at = { x: cx, z: cz, ry: Math.atan2(dx, dz) };
          ledge.push({ ...at, y: y + 2.33, color: high }); top.push({ ...at, y: y + 2.4, color: high }); if (!gap) plinth.push({ ...at, y, color: mid });
        }
        continue;
      }
      if (ch === '~') {
        const P = [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]].map(([a, b]) => [x + a, z + b]), w = new T.Color(1, 1, 1);
        pit.add(P.map(([a, b]) => [a, y + deep, b]), [w, w, w, w], P.map(([a, b]) => [a / 5, b / 5]));
        for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { // brzeg przepaści
          if (isG(x + dx, z + dz) || isW(x + dx, z + dz)) continue;
          const cx = x + dx * 0.5, cz = z + dz * 0.5, L = [cx + dz * 0.5, cz - dx * 0.5], R = [cx - dz * 0.5, cz + dx * 0.5], u = (L[0] + L[1]) / 4;
          walls.add([[L[0], y + deep - 0.2, L[1]], [R[0], y + deep - 0.2, R[1]], [R[0], H(...R), R[1]], [L[0], H(...L), L[1]]], [deepC, deepC, mid, mid], [[u, deep / 4], [u + 0.25, deep / 4], [u + 0.25, 0], [u, 0]]);
        }
        continue;
      }
      for (const a of [-0.5, 0]) for (const b of [-0.5, 0]) { const P = [[a, b], [a, b + 0.5], [a + 0.5, b + 0.5], [a + 0.5, b]].map(([p, q]) => [x + p, z + q]); floor.add(P.map(([p, q]) => [p, H(p, q), q]), P.map(([p, q]) => ground(p, q)), P.map(([p, q]) => [p / 4 + 0.125, q / 4 + 0.125])); }
      if (/[1-4P|<>~DR]/.test(ch) || 'TSCO'.includes(ch)) continue;
      // drobiazgi zbierają się pod murami, a środek przejścia zostaje czysty
      const edge = near(x, z, (a, b) => isW(a + Math.sign(a - x) * 0.4, b + Math.sign(b - z) * 0.4));
      for (let k = 0; k < 4; k++) if (rnd(x * 31 + z * 17, k) < (edge ? 0.62 : 0.16)) {
        const name = th.props[Math.floor(rnd(x * 13 + z * 7, k + 9) * th.props.length)], px = x + rnd(x + z * 40, k + 20) * 0.9 - 0.45, pz = z + rnd(x * 3 + z * 40, k + 30) * 0.9 - 0.45, s = 0.75 + rnd(x + z, k + 40) * 0.7;
        (props[name] = props[name] || []).push({ x: px, z: pz, y: H(px, pz), ry: rnd(x, z + k) * 6, s: [s, s, s] });
      }
    }
    const lambert = (t, bump) => new T.MeshLambertMaterial({ map: tex(t), bumpMap: tex(t), bumpScale: bump, vertexColors: true, side: T.DoubleSide });
    floor.mesh(own, lambert(th.floor, 1.5)).castShadow = false; walls.mesh(own, lambert(th.wall, 3));
    side.lava = null;
    if (pit.p.length) { const t = lavaTex(d.lava); side.lava = t; const m = pit.mesh(own, new T.MeshBasicMaterial({ map: t, vertexColors: true, side: T.DoubleSide, fog: false })); m.castShadow = m.receiveShadow = false; }
    map.add(DWD.instances('dreamLedge', ledge, [['b', '#ffffff', [1.04, 0.13, 0.16], [0, 0, 0.02]]]), DWD.instances('dreamPlinth', plinth, [['b', '#ffffff', [1.02, 0.2, 0.09], [0, 0.08, 0.03]]]), DWD.instances('dreamTop' + th.top, top, TOPS[th.top]));
    for (const [name, list] of Object.entries(props)) { const o = DWD.instances('dp_' + name + n.dreamName, list, PROPS[name](d)); o.traverse((q) => (q.castShadow = false)); map.add(o); }

    // blask pochodni, świec i pyłki unoszące się w powietrzu
    const pts = (list, size, color, op) => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(list.flat(), 3)); const m = new T.Points(q, new T.PointsMaterial({ map: glow(), color, size, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.userData.own = true; m.frustumCulled = false; map.add(m); return m; };
    side.halo = pts((torches || []).map((p) => [p.x + Math.sin(p.ry) * 0.22, p.y + 1.74, p.z + Math.cos(p.ry) * 0.22]), 2.1, '#ff9a3f', 0.55);
    pts((props.candle || []).map((p) => [p.x, p.y + 0.24, p.z]), 0.7, '#ffb347', 0.5);
    const mote = []; for (let i = 0; i < 260; i++) mote.push([rnd(i, 1) * sim.w, rnd(i, 2) * 3 + 0.1, rnd(i, 3) * sim.h]);
    side.motes = pts(mote, 0.11, th.mote, 0.9); side.motes.userData.base = mote;
    side.hemi.color.copy(hz); side.hemi.groundColor.copy(f0).multiplyScalar(0.55); side.hemi.intensity = 1.35; side.sun.intensity = 2.7;
  };
  // ruch lawy, pochodni i pyłków; woła go view.sync
  DWD.dreamTick = function (side, t) {
    if (side.lava) side.lava.offset.set(Math.sin(t * 0.13) * 0.12, t * 0.018);
    if (side.halo) side.halo.material.opacity = 0.5 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.04;
    if (side.skyMat) side.skyMat.uniforms.t.value = t;
    const m = side.motes; if (!m) return;
    const a = m.geometry.attributes.position; m.userData.base.forEach((b, i) => a.setXYZ(i, b[0] + Math.sin(t * 0.4 + i) * 0.5, (b[1] + t * (0.08 + (i % 5) * 0.03)) % 3.2, b[2] + Math.cos(t * 0.33 + i * 2) * 0.5)); a.needsUpdate = true;
  };

  // niebo: przejście barw, tarcza słońca z poświatą, wędrujące smugi chmur, a w ciemnych snach gwiazdy
  DWD.dreamSky = function (side, d, own, sun) {
    const bg = new T.Color(d.bg), hsl = bg.getHSL({}), hz = bg.clone().lerp(new T.Color('#ffffff'), 0.45), zen = new T.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.05), hsl.l * 0.62);
    side.skyMat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, hz: { value: hz }, zen: { value: zen }, low: { value: new T.Color(d.lava).lerp(hz, 0.55) }, sun: { value: sun.clone().normalize() }, stars: { value: hsl.l < 0.42 ? 1 : 0 } },
      vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 v; uniform float t, stars; uniform vec3 hz, zen, low, sun;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec3 d = normalize(v); float y = d.y;
          vec3 c = mix(hz, zen, smoothstep(0.0, 0.65, y)); c = mix(c, low, smoothstep(0.0, -0.35, y));
          if (y > 0.02) {
            vec2 p = d.xz / (y + 0.22) * 1.6 + t * 0.012;
            float n = ns(p) * 0.5 + ns(p * 2.1 + 7.0) * 0.3 + ns(p * 4.3) * 0.2;
            c = mix(c, vec3(1.0), smoothstep(0.52, 0.8, n) * 0.5 * smoothstep(0.02, 0.25, y));
            vec2 s = d.xz / (y + 0.6) * 60.0; float k = h2(floor(s));
            c += stars * step(0.985, k) * smoothstep(0.35, 0.0, length(fract(s) - 0.5)) * (0.6 + 0.4 * sin(t * 2.0 + k * 900.0));
          }
          float a = max(0.0, dot(d, sun)); c += vec3(1.0, 0.9, 0.7) * (pow(a, 350.0) * 0.9 + pow(a, 14.0) * 0.28);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    return own(new T.SphereGeometry(110, 32, 20), side.skyMat);
  };
})(window);
