// Gra przez internet. Oba komputery liczą tę samą symulację krok po kroku i wymieniają tylko sterowanie (lockstep).
(function (g) {
  const DWD = (g.DWD = g.DWD || {});
  const VERSION = 1, PREFIX = 'dont-wake-dave-';

  // jedyne pola, które wolno przyjąć od drugiej strony; obie strony grają dokładnie na tym samym obiekcie
  const num = (v, lim) => (Number.isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0);
  const clean = (DWD.cleanInput = (i) => {
    i = i || {};
    const o = { x: num(i.x, 2), z: num(i.z, 2), a: !!i.a, b: !!i.b, aP: !!i.aP, bP: !!i.bP };
    if (Number.isFinite(i.fx) && Number.isFinite(i.fz)) { o.fx = num(i.fx, 1); o.fz = num(i.fz, 1); }
    if (Number.isFinite(i.rx) && Number.isFinite(i.rz)) { o.rx = num(i.rx, 1); o.rz = num(i.rz, 1); }
    if (i.re) o.re = true; // misja od nowa
    if (i.sy) o.sy = { seed: Math.abs(num(i.sy.seed, 1e9)) | 0, m: Math.abs(num(i.sy.m, 99)) | 0, w: Math.abs(num(i.sy.w, 999)) | 0, k: !!i.sy.k }; // naprawa rozjazdu
    return o;
  });

  // krok gry rusza dopiero, gdy znane jest sterowanie obu graczy; delay = zapas kroków na podróż pakietu
  DWD.Lockstep = class {
    constructor(delay) {
      this.delay = delay; this.tick = 0;
      this.mine = []; this.theirs = [];
      for (let k = 0; k < delay; k++) { this.mine.push({ x: 0, z: 0 }); this.theirs.push({ x: 0, z: 0 }); }
    }
    get wants() { return this.mine.length <= this.delay; }
    push(i) { const c = clean(i); this.mine.push(c); return c; }
    take(list) { if (Array.isArray(list)) for (const i of list.slice(0, 60)) this.theirs.push(clean(i)); }
    next() { // [moje, partnera] albo null, gdy trzeba czekać
      if (!this.mine.length || !this.theirs.length) return null;
      this.tick++; return [this.mine.shift(), this.theirs.shift()];
    }
  };
  // skrót stanu do wykrywania rozjazdu symulacji
  DWD.checksum = (s) => [s.dave.x, s.dave.z, s.mate.x, s.mate.z, s.noise, s.seed, s.nid, s.missionIdx].join();

  const ERR = {
    'peer-unavailable': 'Nie ma takiego pokoju. Sprawdź numer albo poproś o nowy.',
    timeout: 'Nie udało się połączyć. Spróbujcie jeszcze raz albo w innej sieci (część firmowych sieci to blokuje).',
    full: 'W tym pokoju grają już dwie osoby.',
    version: 'Macie różne wersje gry. Odświeżcie stronę u obu graczy.',
  };
  // code = null tworzy pokój, numer dołącza. on: code(numer), open(), data(wiadomość), close(), error(tekst)
  DWD.openRoom = (code, on) => {
    const host = !code, room = { host, rtt: 80 };
    let peer, conn = null, live = false, over = false, tries = 0, timer = 0, ping = 0;
    const finish = (f, arg) => { if (over) return; over = true; clearTimeout(timer); clearInterval(ping); if (peer) setTimeout(() => peer.destroy(), 300); if (f) f(arg); };
    const fail = (type) => (live ? 0 : finish(on.error, ERR[type] || 'Brak połączenia z serwerem pokoi. Sprawdź internet i spróbuj ponownie.'));
    const send = (m) => { if (conn && conn.open) conn.send(m); };
    const bind = (c) => {
      c.on('open', () => {
        if (host && conn) { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); return; }
        conn = c; send({ t: 'hello', v: VERSION });
      });
      c.on('data', (m) => {
        if (c !== conn || !m || over) return;
        if (m.t === 'full') return fail('full');
        if (m.t === 'ping') return send({ t: 'pong', s: m.s });
        if (m.t === 'pong') { room.rtt = room.rtt * 0.6 + Math.min(1000, performance.now() - m.s) * 0.4; return; }
        if (m.t === 'hello') {
          if (m.v !== VERSION) return fail('version');
          clearTimeout(timer); live = true; ping = setInterval(() => send({ t: 'ping', s: performance.now() }), 400); on.open(); return;
        }
        if (live) on.data(m);
      });
      c.on('close', () => { if (c === conn) { if (live) finish(on.close); else conn = null; } });
      c.on('error', () => { if (c === conn && live) finish(on.close); });
    };
    const open = () => {
      const id = host ? String(10000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90000)) : null;
      const p = (peer = host ? new g.Peer(PREFIX + id) : new g.Peer());
      p.on('open', () => { if (over) return; if (host) { room.code = id; on.code(id); } else { const c = p.connect(PREFIX + code, { reliable: true, serialization: 'json' }); bind(c); } });
      p.on('connection', bind);
      p.on('disconnected', () => { if (!over && !live && !p.destroyed && room.code) setTimeout(() => { if (!over && p.disconnected && !p.destroyed) p.reconnect(); }, 1000); });
      p.on('error', (e) => { if (e.type === 'unavailable-id' && host && ++tries < 5) { p.destroy(); open(); } else if (!(host && room.code)) fail(e.type); });
    };
    if (!host) timer = setTimeout(() => fail('timeout'), 20000);
    room.send = send; room.close = () => finish();
    room.delay = () => Math.max(4, Math.min(15, Math.ceil(room.rtt / 2 / 16.7) + 3)); // kroki po 1/60 s
    open();
    return room;
  };
  if (g.addEventListener) DWD.closeOnExit = (get) => g.addEventListener('pagehide', () => { const r = get(); if (r) r.close(); });
})(typeof window === 'undefined' ? globalThis : window);
