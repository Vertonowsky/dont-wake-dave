// Pętla gry, sterowanie, HUD i menu.
(function (g) {
  const DWD = g.DWD, { Sim, Bot, View, NIGHTS, ITEMS, JOBS, audio, dist } = DWD;
  const $ = (q, e = document) => e.querySelector(q);
  const ui = $('#ui'), hud = $('#hud'), marks = $('#marks'), floats = $('#float');
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

  // ---------- zapis ----------
  const KEY = 'dont-wake-dave-1';
  const save = { unlocked: 1, stars: {}, dict: [], endless: 0, sfx: 0.7, music: 0.4, shake: true, sens: 1 };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* uszkodzony zapis = nowa gra */ }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* tryb prywatny: gramy bez zapisu */ } };
  audio.vol.sfx = save.sfx; audio.vol.music = save.music;

  let view;
  try { view = new View($('#c')); } catch (e) {
    ui.append(el('<div class="screen"><h2>Nie udało się uruchomić grafiki 3D</h2><p>Włącz akcelerację sprzętową (WebGL) w przeglądarce i odśwież stronę.</p></div>'));
    throw e;
  }
  view.shakeOn = save.shake;

  // ---------- wejście ----------
  // Bez Shift i Ctrl: Shift wywołuje klawisze trwałe w Windows, a Ctrl+W zamyka kartę.
  const SETS = [
    { u: ['KeyW'], d: ['KeyS'], l: ['KeyA'], r: ['KeyD'], a: ['KeyF', 'Space'], b: ['KeyG'], sl: ['KeyQ'], sr: ['KeyE'], show: ['WASD', 'F', 'G', 'Q E'] },
    { u: ['ArrowUp'], d: ['ArrowDown'], l: ['ArrowLeft'], r: ['ArrowRight'], a: ['Enter', 'KeyK', 'NumpadEnter'], b: ['Slash', 'KeyL', 'Numpad0'], sl: ['Comma'], sr: ['Period'], show: ['strzałki', 'Enter', '/ lub L', ', .'] },
  ];
  const down = new Set(), pressed = new Set(), padPrev = [{}, {}];
  let lastPad = 0;
  addEventListener('keydown', (e) => {
    audio.init();
    if (e.code === 'Escape') return onEscape();
    if (e.code === 'KeyM' && e.target.tagName !== 'INPUT' && !e.repeat) { audio.muted = !audio.muted; audio.apply(); }
    if (mode === 'play' && !paused) { if (!e.repeat) pressed.add(e.code); down.add(e.code); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => down.delete(e.code));
  addEventListener('blur', () => { down.clear(); if (mode === 'play' && !paused) pause(); });
  addEventListener('pointerdown', (e) => {
    audio.init();
    if (mode !== 'play' || paused || mouseSet() < 0) return;
    pressed.add('Mouse' + e.button); down.add('Mouse' + e.button); // kliknięcie liczy się też wtedy, gdy dopiero przejmuje mysz
    if (!document.pointerLockElement && !noLock) lockMouse();
  });
  addEventListener('pointerup', (e) => down.delete('Mouse' + e.button));
  addEventListener('contextmenu', (e) => { if (mode === 'play') e.preventDefault(); });

  // ---------- patrzenie ----------
  const look = { D: { yaw: 0, pitch: -0.1, spin: 0 }, R: { yaw: 0, pitch: -0.1, spin: 0 } };
  let mdx = 0, mdy = 0, hadLock = false, noLock = false, edge = 0; // noLock = przeglądarka (np. okno podglądu) nie umie przejąć myszy
  const split = () => setup.players === '2' && !net; // dwoje graczy przy jednym komputerze
  const mouseSet = () => (split() ? setup.mouse : 0); // który zestaw ma mysz; -1 = żaden
  const lockMouse = () => { if (mouseSet() < 0) return; try { const p = $('#c').requestPointerLock(); if (p && p.catch) p.catch((e) => { noLock = e.name === 'WrongDocumentError'; }); } catch (e) { /* bez blokady kursora zostają klawisze */ } };
  addEventListener('mousemove', (e) => { if (mode === 'play' && !paused && mouseSet() >= 0) { mdx += e.movementX; mdy += e.movementY; } edge = e.clientX > innerWidth * 0.94 ? 1 : e.clientX < innerWidth * 0.06 ? -1 : 0; });
  document.addEventListener('pointerlockchange', () => { // Esc zwalnia kursor bez zdarzenia klawisza
    if (!document.pointerLockElement && hadLock && mode === 'play' && !paused) pause();
    hadLock = !!document.pointerLockElement;
  });
  // zamienia sterowanie „przód, bok, obrót” na ruch w świecie
  function toWorld(role, o, dt) {
    const l = look[role], dance = sim.mission.t === 'dance' && sim.m.freeze;
    if (!dance) {
      l.spin += (o.turn * 2.7 - l.spin) * Math.min(1, dt * 14);
      l.yaw -= l.spin * dt + o.lx * 0.0024 * save.sens;
      l.pitch = Math.max(-1.1, Math.min(0.8, l.pitch - o.ly * 0.0024 * save.sens));
    }
    const s = Math.sin(l.yaw), c = Math.cos(l.yaw);
    return { ...o, ...DWD.steer(l.yaw, o.fwd, o.str), fx: s, fz: c, rx: Math.max(-1, Math.min(1, o.str + o.turn)), rz: -o.fwd };
  }
  // na starcie patrz tam, gdzie jest najwięcej miejsca
  function faceOpen() {
    for (const [role, e] of [['D', sim.dave], ['R', sim.mate]]) {
      let best = -1;
      for (const [dx, dz] of Object.values(DWD.DIRS)) { let n = 0; while (n < 30 && !DWD.SOLID.has(sim.tile(e.x + dx * (n + 1), e.z + dz * (n + 1)))) n++; if (n > best) { best = n; look[role].yaw = Math.atan2(dx, dz); e.fx = dx; e.fz = dz; } }
      look[role].pitch = -0.1; look[role].spin = 0;
    }
  }

  function readPad(i) {
    const p = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(Boolean)[i];
    if (!p) return null;
    const B = (n) => !!(p.buttons[n] && p.buttons[n].pressed), dz = (v) => (Math.abs(v) < 0.25 ? 0 : v);
    const o = { lx: dz(p.axes[2] || 0), ly: dz(p.axes[3] || 0), x: dz(p.axes[0] || 0) + (B(15) ? 1 : 0) - (B(14) ? 1 : 0), z: dz(p.axes[1] || 0) + (B(13) ? 1 : 0) - (B(12) ? 1 : 0), a: B(0) || B(7), b: B(2) || B(1) || B(6), start: B(9) };
    const q = padPrev[i];
    o.aP = o.a && !q.a; o.bP = o.b && !q.b; o.startP = o.start && !q.start; o.nav = (o.x || o.z) && !(q.x || q.z);
    padPrev[i] = { a: o.a, b: o.b, start: o.start, x: o.x, z: o.z };
    return o;
  }
  // set 0/1 = gracz 1/2; 'both' = solo, działają oba zestawy
  function readInput(which, pads) {
    const o = { fwd: 0, str: 0, turn: 0, lx: 0, ly: 0, a: false, b: false, aP: false, bP: false };
    for (const i of which === 'both' ? [0, 1] : [which]) {
      const k = SETS[i], any = (l, s) => l.some((c) => s.has(c));
      const side = any(k.r, down) - any(k.l, down), mouse = mouseSet() === i;
      o.fwd += any(k.u, down) - any(k.d, down); o.str += any(k.sr, down) - any(k.sl, down);
      if (mouse) { o.str += side; o.lx += mdx; o.ly += mdy; mdx = mdy = 0; if (noLock) o.turn += edge; /* kursor stoi przy krawędzi, więc obracaj dalej */ o.a = down.has('Mouse0'); o.b = down.has('Mouse2'); o.aP = pressed.has('Mouse0'); o.bP = pressed.has('Mouse2'); } else o.turn += side;
      o.a = o.a || any(k.a, down); o.b = o.b || any(k.b, down); o.aP = o.aP || any(k.a, pressed); o.bP = o.bP || any(k.b, pressed);
      const p = pads[i];
      if (p) { o.str += p.x; o.fwd -= p.z; o.turn += p.lx; o.ly += p.ly * 9; for (const f of ['a', 'b', 'aP', 'bP']) o[f] = o[f] || p[f]; }
    }
    o.a = o.a || o.aP; o.b = o.b || o.bP; // bardzo krótkie kliknięcie też się liczy
    for (const f of ['fwd', 'str', 'turn']) o[f] = Math.max(-1, Math.min(1, o[f]));
    return o;
  }

  // ---------- stan ----------
  let sim, mode = 'menu', paused = false, night = 0, endless = null, bots = {}, acc = 0;
  let net = null; // pokój internetowy: { host, role, g, link, stall, … }
  const nightOf = (n) => (n < 0 ? DWD.TUTORIAL : NIGHTS[n]), other = (r) => (r === 'D' ? 'R' : 'D');
  const setup = { players: '2', swap: false, mouse: 0 }; // players: '2' | 'D' (solo jako Dave) | 'R' (solo jako współlokator)
  const LVL = () => (endless ? Math.min(12, 2 + endless.done) : night + 1);

  function newSim(n, level, seed = (Math.random() * 1e9) | 0) {
    view.solo = mode === 'play' && net ? net.role : null; hud.className = view.solo ? 'solo' + view.solo : '';
    sim = new Sim(n, { level, seed }); faceOpen(); view.load(sim); clearFx(); view.look = mode === 'play' ? { D: bots.D ? null : look.D, R: bots.R ? null : look.R } : null;
  }
  function attract() { mode = 'menu'; paused = false; hud.hidden = true; endless = null; bots = { D: new Bot('D'), R: new Bot('R') }; newSim(NIGHTS[Math.floor(Math.random() * save.unlocked)], 3); }
  function start(n, o) { // o = ustalenia od gospodarza pokoju
    if (net && !o) {
      o = { n, seed: (Math.random() * 1e9) | 0, delay: net.delay(), g: net.g + 1 };
      net.send({ t: 'start', ...o, role: other(net.role) });
    }
    night = n; mode = 'play'; paused = false; endless = null;
    if (net) Object.assign(net, { g: o.g, link: new DWD.Lockstep(o.delay), stall: 0, sums: {}, fixed: 0, fix: false, re: false });
    bots = net ? {} : setup.players === 'D' ? { R: new Bot('R') } : setup.players === 'R' ? { D: new Bot('D') } : {};
    newSim(nightOf(n), n + 1, o && o.seed); hud.hidden = false; show();
    paused = true;
    const N = nightOf(n), you = net ? `<p><b>${net.role === 'D' ? 'Jesteś Dave’em. Widzisz tylko sen, więc mów, co się dzieje i czego chcesz.' : 'Jesteś współlokatorem. Widzisz tylko jawę, więc mów Dave’owi, na co ma uważać.'}</b></p>` : '';
    dialog(`<h2>${n < 0 ? '' : `Noc ${n + 1}: `}${N.name}</h2><p class="lead">${N.intro}</p>${you}${n === 0 && !save.learned ? help() : n < 0 ? '' : `<p><b>Dave śni:</b> ${N.dreamName}</p>`}`, [['Dobranoc', () => { paused = false; show(); lockMouse(); }, 'main']]);
  }
  function endlessNight() {
    const i = Math.floor(Math.random() * NIGHTS.length), n = NIGHTS[i];
    const pool = n.missions.slice(0, -1).sort(() => Math.random() - 0.5).slice(0, 3);
    if (endless.done && endless.done % 6 === 3) pool.push(n.missions[n.missions.length - 1]);
    return { ...n, missions: pool };
  }
  function startEndless() {
    const keep = { done: 0 }; mode = 'play'; paused = false;
    bots = setup.players === 'D' ? { R: new Bot('R') } : setup.players === 'R' ? { D: new Bot('D') } : {};
    endless = keep; newSim(endlessNight(), LVL()); hud.hidden = false; show(); lockMouse();
  }

  // ---------- ekrany ----------
  function show(node) { ui.replaceChildren(); if (node) { ui.append(node); const b = $('button.main', node) || $('button:not(:disabled)', node); if (b) b.focus({ preventScroll: true }); } }
  function buttons(list) { const r = el('<div class="row"></div>'); for (const [t, f, c] of list) { const b = el(`<button class="${c || ''}"></button>`); b.textContent = t; b.onclick = () => { audio.init(); audio.play({ type: 'tick' }); f(b); }; r.append(b); } return r; }
  function dialog(html, list) { const s = el(`<div class="screen"><div class="dialog">${html}</div></div>`); s.firstChild.append(buttons(list)); show(s); return s; }
  const keyLine = (i, a, b) => `<p><kbd>${SETS[i].show[0]}</kbd> ${mouseSet() === i ? 'ruch, mysz: rozglądanie, lewy i prawy przycisk: akcje' : 'przód, tył i obrót'}</p><p><kbd>${SETS[i].show[3]}</kbd> krok w bok</p><p><kbd>${SETS[i].show[1]}</kbd> ${a}</p><p><kbd>${SETS[i].show[2]}</kbd> ${b}</p>`;
  const keySet = (role) => (split() ? ((role === 'D') === setup.swap ? 1 : 0) : 0);
  const keyName = (role, k) => { const i = keySet(role); return mouseSet() === i ? (k === 'a' ? 'lewy klik' : 'prawy klik') : SETS[i].show[k === 'a' ? 1 : 2]; };
  function help() {
    const d = keySet('D'), r = keySet('R');
    return `<div class="keys"><div><b>DAVE (lewy ekran, śni)</b>${keyLine(d, 'uderz', 'unik')}</div>
      <div><b>WSPÓŁLOKATOR (prawy ekran, nie śpi)</b>${keyLine(r, 'weź / odłóż / daj Dave’owi', 'użyj, uspokój, rzuć. Z pustymi rękami przy Dave’ie: przytrzymaj, żeby śpiewać kołysankę. Wystarczą dwie sekundy: potem Dave śpi głęboko przez 14 s. Uspokaja go też każda Twoja robota')}</div></div>
      <p>Hałas otwiera Dave’owi oczy. Poduszka obok celu tłumi uderzenia. Stań przy wazonie, żeby nie spadł. Klocki zbierasz, wchodząc na nie. <b>Dave widzi, jakiej broni potrzebuje, ale tylko współlokator widzi, czym ona naprawdę jest.</b></p><p><b>Współlokator</b> dostaje w nocy nagłe zajęcia (sąsiad, talerze, bezpieczniki, chomik, kable), a w walce z bossem zdejmuje mu pancerz i przytrzymuje go, gdy Dave bije.</p><p>Pady (najwygodniejsze we dwóch): lewa gałka ruch, prawa rozglądanie, A lub RT = pierwszy przycisk, X lub LT = drugi, Start = pauza. Na mapce góra to kierunek, w który patrzysz.${split() ? '' : ' Strzałki, Enter i L też działają.'}</p>`;
  }
  function title() {
    if (net) { net.close(); net = null; }
    if (mode !== 'menu') attract();
    const s = el(`<div class="screen title"><h1><span>DON'T</span><span class="z">WAKE</span><span>DAVE</span></h1>
      <p class="lead">Jeden gracz lunatykuje i walczy ze smokiem. Drugi widzi, że to lodówka. Gra dla dwóch osób: przy jednym ekranie albo przez internet.</p></div>`);
    const c = el('<div class="col"></div>');
    c.append(buttons([[save.unlocked > 1 ? `Graj dalej (noc ${Math.min(save.unlocked, 10)})` : 'Graj', nights, save.learned || save.unlocked > 1 ? 'main' : ''], ['Samouczek (3 minuty)', learn, save.learned || save.unlocked > 1 ? '' : 'main'], ['Zagraj przez internet', online]]), buttons([['Bezsenność (bez końca)', endlessMenu], ['Sennik', dict], ['Sterowanie', () => dialog('<h2>Sterowanie</h2>' + help(), [['Wróć', title, 'main']])], ['Opcje', () => options(title)]]));
    s.append(c); show(s);
  }
  function learn() {
    const s = el(`<div class="screen"><h2>Samouczek</h2><p class="lead">Krótka noc próbna. Jedna czynność naraz, a następna dopiero, gdy ją wykonacie. Nie da się przegrać.</p></div>`);
    s.append(setupRow(learn), buttons([['Zaczynamy', () => start(-1), 'main'], ['Wróć', title]])); show(s);
  }
  // ---------- pokoje ----------
  function online(msg) {
    const s = el(`<div class="screen"><h2>Zagraj przez internet</h2><p class="lead">Jedno z Was tworzy pokój i podaje drugiemu numer. Każde widzi tylko swój świat na całym ekranie, więc zadzwońcie do siebie: bez rozmowy się nie uda.</p>
      <p class="err" role="alert"></p><form class="row"><label>Numer pokoju <input id="code" inputmode="numeric" autocomplete="off" maxlength="5" size="6"></label><button>Dołącz</button></form></div>`);
    if (typeof msg === 'string') $('.err', s).textContent = msg;
    $('form', s).onsubmit = (e) => { e.preventDefault(); const c = $('#code', s).value.trim(); if (/^\d{5}$/.test(c)) enter(c); else $('.err', s).textContent = 'Numer pokoju ma 5 cyfr.'; };
    s.insertBefore(buttons([['Utwórz pokój', () => enter(null), 'main']]), $('.err', s)); s.append(buttons([['Wróć', title]])); show(s);
  }
  function enter(code) {
    const wait = (html) => dialog(html, [['Anuluj', title]]);
    wait(`<h2>${code ? `Łączę z pokojem ${code}…` : 'Tworzę pokój…'}</h2>`);
    const me = DWD.openRoom(code, {
      code: (c) => net === me && wait(`<h2>Twój pokój</h2><p class="code">${c}</p><p>Podaj ten numer drugiej osobie. U siebie wybiera „Zagraj przez internet” i wpisuje go. Zostaw to okno na wierzchu.</p>`),
      open: () => { if (net === me) me.host ? nights() : guestWait('Połączono!'); },
      data: (m) => net === me && onNet(m),
      error: (t) => { if (net === me) { net = null; online(t); } },
      close: () => { if (net !== me) return; net = null; if (document.pointerLockElement) document.exitPointerLock(); attract(); dialog('<h2>Partner się rozłączył</h2><p>Postęp ukończonych nocy jest zapisany. Możecie założyć nowy pokój.</p>', [['Nowy pokój', online, 'main'], ['Menu', title]]); },
    });
    net = Object.assign(me, { role: code ? 'R' : 'D', g: 0, link: null });
  }
  const guestWait = (h) => dialog(`<h2>${h}</h2><p>Gospodarz pokoju wybiera noc i role.</p>`, [['Opuść pokój', title]]);
  function onNet(m) {
    if (m.t === 'start' && !net.host) {
      if (!Number.isInteger(m.n) || m.n < -1 || m.n >= NIGHTS.length || !Number.isInteger(m.g) || !Number.isInteger(m.seed) || !(m.delay >= 1 && m.delay <= 30)) return;
      net.role = m.role === 'D' ? 'D' : 'R'; if (document.pointerLockElement) document.exitPointerLock(); start(m.n, m);
    }
    if (!net.link || m.g !== net.g) return; // spóźnione pakiety z poprzedniej nocy
    if (m.t === 'i') net.link.take(m.l);
    if (m.t === 'c' && !net.host) compare(m.k, m.c);
    if (m.t === 'bad' && net.host && m.k > net.fixed) net.fix = true;
  }
  // gospodarz co sekundę wysyła skrót stanu; gość porównuje go ze swoim z tego samego kroku
  function compare(k, c) {
    const old = net.sums[k];
    if (old === undefined) { net.sums[k] = c; return; }
    delete net.sums[k];
    if (old !== c) net.send({ t: 'bad', g: net.g, k });
  }
  function netInputs(pads) { // [Dave, współlokator] albo null, gdy trzeba czekać na partnera
    const l = net.link;
    if (l.wants) {
      const i = toWorld(net.role, readInput('both', pads), STEP);
      if (net.re) { i.re = true; net.re = false; }
      if (net.fix) { i.sy = { seed: (Math.random() * 1e9) | 0, m: sim.missionIdx, w: sim.wakes, k: sim.duckFound }; net.fix = false; net.fixed = l.tick + l.delay + 1; }
      net.out.push(l.push(i)); clearPressed(pads);
    }
    const two = l.next();
    if (!two) return null;
    const sy = (net.host ? two[0] : two[1]).sy;
    if (sy) { newSim(sim.night, LVL(), sy.seed); sim.wakes = sy.w; sim.duckFound = sy.k; if (sy.m && sy.m < sim.night.missions.length) sim.startMission(sy.m); net.sums = {}; }
    else if (sim.state === 'play' && (two[0].re || two[1].re)) sim.restartMission();
    return net.role === 'D' ? two : [two[1], two[0]];
  }

  function setupRow(redraw) {
    if (net) return buttons([['Ja: Dave (sen)', 'D'], ['Ja: współlokator (jawa)', 'R']].map(([t, v]) => [t, () => { net.role = v; redraw(); }, net.role === v ? 'on' : '']));
    const r = el('<div class="col"></div>');
    const p = buttons([['2 graczy', '2'], ['Solo: jestem Dave’em', 'D'], ['Solo: jestem współlokatorem', 'R']].map(([t, v]) => [t, () => { setup.players = v; redraw(); }, setup.players === v ? 'on' : '']));
    if (setup.players === '2') p.append(...buttons([[setup.swap ? 'Dave: strzałki i pad 2 (zamień)' : 'Dave: WASD i pad 1 (zamień)', () => { setup.swap = !setup.swap; redraw(); }], ['Mysz: ' + ['nikt', 'gracz WASD', 'gracz strzałki'][setup.mouse + 1], () => { setup.mouse = setup.mouse === 1 ? -1 : setup.mouse + 1; redraw(); }]]).children);
    r.append(p); return r;
  }
  function nights() {
    const s = el('<div class="screen"><h2>Wybierz noc</h2></div>'); s.append(setupRow(nights));
    const grid = el('<div class="nights"></div>');
    if (net) { const b = el('<button><span>Samouczek<small>najlepszy na początek</small></span></button>'); b.onclick = () => start(-1); grid.append(b); }
    NIGHTS.forEach((n, i) => {
      const st = save.stars[i] || 0, open = i < save.unlocked;
      const b = el(`<button ${open ? '' : 'disabled'} class="${i === Math.min(save.unlocked, 10) - 1 ? 'main' : ''}"><span>${i + 1}. ${open ? n.name : 'Dave jeszcze tam nie doszedł'}<small>${open ? n.dreamName : ''}</small></span><span class="stars" aria-label="${st} z 3 gwiazdek">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span></button>`);
      b.onclick = () => start(i); grid.append(b);
    });
    s.append(grid, el('<p>Gwiazdki: ukończona noc, najwyżej jedna pobudka, znaleziona gumowa kaczka (widzi ją tylko współlokator).</p>'), buttons([[net ? 'Opuść pokój' : 'Wróć', title]]));
    show(s);
  }
  function endlessMenu() {
    const s = el(`<div class="screen"><h2>Bezsenność</h2><p class="lead">Losowe miejsca, losowe misje, coraz trudniej. Jedna pobudka kończy grę. Rekord: ${save.endless} misji.</p></div>`);
    s.append(setupRow(endlessMenu), buttons([['Zaśnij', startEndless, 'main'], ['Wróć', title]])); show(s);
  }
  function dict() {
    const rows = Object.entries(ITEMS).filter(([k]) => !ITEMS[k].tool).map(([k, v]) => (save.dict.includes(k) || k === 'slipper' ? `<tr><td>${v.re} ${v.real}</td><td>${v.de} ${v.dream}</td></tr>` : '<tr><td>?</td><td>jeszcze się nie przyśniło</td></tr>')).join('');
    dialog(`<h2>Sennik</h2><p>Co Dave widzi, gdy podajesz mu różne rzeczy.</p><table><tr><th>Na jawie</th><th>We śnie</th></tr>${rows}</table>`, [['Wróć', title, 'main']]);
  }
  function options(back) {
    const s = dialog(`<h2>Opcje</h2><p>Klawisz <kbd>M</kbd> wycisza całą grę.</p><label>Dźwięki <input type="range" min="0" max="1" step="0.05" id="oS" value="${save.sfx}"></label><label>Muzyka <input type="range" min="0" max="1" step="0.05" id="oM" value="${save.music}"></label><label>Czułość myszy <input type="range" min="0.3" max="2.5" step="0.1" id="oC" value="${save.sens}"></label><label><input type="checkbox" id="oK" ${save.shake ? 'checked' : ''}> Trzęsienie i kołysanie obrazu (wyłącz, jeśli Cię mdli)</label>`,
      [['Gotowe', back, 'main'], ['Pełny ekran', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}))]]);
    $('#oS', s).oninput = (e) => { save.sfx = audio.vol.sfx = +e.target.value; audio.apply(); persist(); };
    $('#oM', s).oninput = (e) => { save.music = audio.vol.music = +e.target.value; audio.apply(); persist(); };
    $('#oC', s).oninput = (e) => { save.sens = +e.target.value; persist(); };
    $('#oK', s).onchange = (e) => { save.shake = view.shakeOn = e.target.checked; persist(); };
  }
  function pause() {
    paused = true; if (document.pointerLockElement) document.exitPointerLock();
    dialog(`<h2>Pauza</h2><p>Dave chrapie i czeka.${net ? ' Partner też.' : ''}</p>`, [['Graj dalej', () => { paused = false; down.clear(); show(); lockMouse(); }, 'main'], ...(endless ? [] : [['Zacznij misję od nowa', () => { if (net) net.re = true; else { sim.restartMission(); faceOpen(); } paused = false; down.clear(); show(); lockMouse(); }]]), ['Sterowanie', () => dialog('<h2>Sterowanie</h2>' + help(), [['Wróć', pause, 'main']])], ['Opcje', () => options(pause)], [net ? 'Opuść pokój' : 'Wyjdź do menu', title]]);
  }
  function onEscape() { if (mode === 'play' && !paused) pause(); }

  const GUEST = [['Czekaj na gospodarza', () => guestWait('Dobra robota!'), 'main'], ['Opuść pokój', title]];
  function nightDone() {
    if (endless) { newSim(endlessNight(), LVL()); return; }
    paused = true; if (document.pointerLockElement) document.exitPointerLock();
    if (night < 0) {
      save.learned = true; persist();
      dialog(`<h2>Umiecie już wszystko</h2><p class="lead">${sim.night.outro}</p>`, net && !net.host ? GUEST : [['Zacznij noc 1', () => start(0), 'main'], net ? ['Wybierz noc i role', nights] : ['Menu', title]]);
      return;
    }
    const st = 1 + (sim.wakes <= 1 ? 1 : 0) + (sim.duckFound ? 1 : 0), n = NIGHTS[night];
    save.stars[night] = Math.max(save.stars[night] || 0, st);
    save.unlocked = Math.max(save.unlocked, Math.min(NIGHTS.length, night + 2)); persist();
    const last = night === NIGHTS.length - 1;
    dialog(`<h2>Raport poranny</h2><p class="lead">${n.outro}</p><p><b class="stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</b> Pobudki: ${sim.wakes}. Czas: ${Math.floor(sim.time / 60)} min ${Math.floor(sim.time % 60)} s. Kaczka: ${sim.duckFound ? 'znaleziona' : 'gdzieś tam jest'}.</p>
      <table><tr><th>Co się śniło</th><th>Co się stało</th></tr>${n.missions.map((m) => `<tr><td>${m.d}</td><td>${m.r}</td></tr>`).join('')}</table>${last ? '<h2>KONIEC</h2><p>Dave się obudził. Sam. Wypoczęty. Teraz zamieńcie się rolami i zobaczcie to samo z drugiej strony.</p>' : ''}`,
      net ? (net.host ? [...(last ? [] : [['Następna noc', () => start(night + 1), 'main']]), ['Powtórz noc', () => start(night)], ['Wybierz noc i role', nights], ['Opuść pokój', title]] : GUEST) :
      [...(last ? [['Zamieńcie się rolami', () => { setup.swap = !setup.swap; setup.players = setup.players === 'D' ? 'R' : setup.players === 'R' ? 'D' : '2'; start(0); }, 'main']] : [['Następna noc', () => start(night + 1), 'main']]), ['Powtórz noc', () => start(night)], ['Menu', title]]);
  }

  // ---------- HUD ----------
  const QUIPS = ['„Czemu trzymam kapeć?”', '„Mamo?”', '„Kto zgasił smoka?”', '„Która godzina… CZEMU JA STOJĘ?”', '„Śnił mi się kurczak. Miał twoje oczy”.', '„Nie idę dziś do szkoły”. Dave ma 34 lata.', '„Oddaj koronę”.'];
  function clearFx() { floats.replaceChildren(); marks.replaceChildren(); for (const n of document.querySelectorAll('.feed, #gain, #banner')) n.replaceChildren(); }
  const half = (role) => $(role === 'D' ? '#hD' : '#hR');
  // linijka „co się stało i co z tym zrobić”; powtórka tego samego tylko odświeża wpis
  function say(role, txt, kind = '') {
    const f = $('.feed', half(role)), old = [...f.children].find((p) => p.textContent === txt); if (old) old.remove();
    const p = el(`<p class="${kind}"></p>`); p.textContent = txt; p.onanimationend = () => p.remove();
    f.append(p); while (f.children.length > 3) f.firstChild.remove();
  }
  function flash(role, color) {
    if (!save.shake) return; // ta sama opcja co trzęsienie ekranu
    const f = $('.flash', half(role)); f.style.background = `radial-gradient(#0000 45%, ${color})`; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  }
  const pop = (box, html) => { const n = el(html); $(box).replaceChildren(n); n.onanimationend = (e) => { if (e.animationName !== 'pop') n.remove(); }; };
  const WHY = { // dlaczego był hałas i jak go uniknąć
    'AUĆ! KLOCEK!': ['Au! Niewidzialna pułapka na podłodze', 'Dave wszedł na klocek. Zbieraj je przed nim'],
    'CHLUP!': ['Trafienie! Uciekaj w bok albo zrób unik', 'Dave oberwał. Możesz zasłonić go sobą'],
    'ŁUP W CZOŁO!': ['Spadło na Ciebie. Wychodź z różowych kół', 'Dave oberwał z góry. Ostrzegaj go przed cieniami'],
    'BZZZ!': ['Zjawa Cię dopadła. Bij je, zanim podlecą', 'Ćma obudziła Dave’a. Łap je, wchodząc w nie'],
    'STAROWANY!': ['Szarża! Uciekaj w bok, nie do tyłu', 'Szef staranował Dave’a'],
    'ŁUBUDU!': ['Upadek w przepaść! Poproś Kurczaka o most', 'Dave wpadł w dziurę. Połóż deskę'],
    'BZZZT! ALARM!': ['Parzy! Poproś Kurczaka, żeby zgasił płomienie', 'Alarm! Stań na zielonej płytce, to wyłącza lasery'],
    'NIE TEN!': ['Nie to pole. Kolejność zaczyna się od nowa', 'Nie to pole. Kolejność zaczyna się od nowa'],
    'NIERÓWNO!': ['', ''],
    'PO PALCACH!': ['Zły krok!', 'Zły krok!'],
    puf: ['', 'Poduszka stłumiła cios'],
  };
  const both = (d, r, kind) => { if (d) say('D', d, kind); if (r) say('R', r, kind); };
  function feedback(e) {
    const b = (c, n, o, g) => view.burst(e.x, e.z, c, n, o, g), i = ITEMS[e.kind], t = e.type;
    if (t === 'noise') {
      const w = WHY[e.txt]; if (w) both(w[0], w[1], e.txt === 'puf' ? 'good' : 'bad');
      if (e.txt === sim.night.animalSound) both('Coś futrzastego plącze się pod nogami', 'Dave wpadł na zwierzaka. Głaszcz go zawczasu', 'bad');
      if (e.txt === 'puf') b('#ffffff', 8, null, -1); else view.ring(e.x, e.z, e.n > 10 ? '#ff4a4a' : '#ffe08a', 0.8 + e.n * 0.1, 'r');
      if (e.n >= 8) pop('#gain', `<b>+${Math.round(e.n)} hałasu</b>`);
    }
    if (t === 'smash') both('Magiczna kula pękła!', 'Wazon rozbity! Stawaj przy nim, gdy Dave przechodzi', 'bad');
    if (t === 'hurt') { flash('D', '#ff2a2acc'); view.shake = Math.max(view.shake, 0.6); }
    if (t === 'fall' || t === 'zap') { flash('D', '#ff8a1fcc'); view.shake = 0.8; }
    if (t === 'dash') { view.d.kick = 1; view.burst(sim.dave.x, sim.dave.z, '#ffffff', 6, null, -1); }
    if (t === 'grab') {
      b('#ffe45c', 6, 'r', -1);
      say('R', `Masz: ${i.real}. ${e.kind === 'pillow' ? 'Połóż przy tym, co bije Dave' : e.kind === 'plank' ? 'Stań przy dziurze i połóż' : 'Zanieś to Dave’owi'}`, 'tip');
      if (!i.tool) say('D', `Kurczak niesie: ${i.dream}`);
    }
    if (t === 'drop') { view.ring(e.x, e.z, '#ffffff', 0.7, 'r'); const l = sim.items[sim.items.length - 1]; say('R', l && l.kind === 'pillow' ? (sim.mons.some((m) => sim.muffled(m)) ? 'Poduszka leży. Ciosy będą tu ciche' : 'Odłożone. Poduszka tłumi tylko to, co jest tuż obok') : 'Odłożone', l && l.kind === 'pillow' ? 'tip' : ''); }
    if (t === 'give') {
      b(['#ffe45c', '#ffffff'], 18); view.ring(e.x, e.z, '#ffe45c', 1.6); flash('D', '#ffd23f99');
      both(`Nowa broń: ${i.dream}${i.shot ? '. Strzela na odległość' : i.shield ? '. Blokuje pociski z przodu' : i.dmg >= 3 ? '. Bije mocno, ale głośno' : ''}`, `Podane: ${i.real}. Dave widzi: ${i.dream}`, 'good');
    }
    if (t === 'throw') say('R', 'Rzucone!');
    if (t === 'plank') { b(['#7ee8ff', '#ffffff'], 12); view.ring(e.x, e.z, '#7ee8ff', 1.2); both('Pojawił się kryształowy most!', 'Most gotowy. Dave może przejść', 'good'); }
    if (t === 'ring') both('Słychać wycie banshee! Powiedz Kurczakowi', `${sim.night.noisyName || 'Telefon'} hałasuje! Biegnij do 🔔`, 'bad');
    if (t === 'silence') { view.ring(e.x, e.z, '#8effa8', 1.6); both('Wycie ucichło', 'Cisza! Hałas już nie rośnie', 'good'); }
    if (t === 'pet') { b(['#ff9ec7', '#ff5fa8'], 10, 'r', -1); say('R', 'Zwierzak spokojny na 18 sekund', 'good'); }
    if (t === 'talk') { view.ring(e.x, e.z, '#8effa8', 1.4, 'r'); both('Oko patrzy gdzie indziej. Teraz!', 'Strażnik zagadany na 8 sekund', 'good'); }
    if (t === 'spotted') { flash('D', '#ff2a2a99'); view.ring(e.x, e.z, '#ff4a4a', 2); both('Zejdź z pola widzenia Oka!', 'Strażnik widzi Dave’a! Zagadaj go', 'bad'); }
    if (t === 'lull') { view.burst(sim.mate.x, sim.mate.z, ['#cdb8ff', '#ffffff'], 5, null, -1); view.ring(sim.mate.x, sim.mate.z, '#cdb8ff', 2.4); say('D', 'Kurczak śpiewa. Robisz się senny i wolniejszy'); say('R', 'Pośpiewaj chwilę, a Dave zaśnie głęboko', 'good'); }
    if (t === 'deep') { view.ring(e.x, e.z, '#8effa8', 2); both('Śpisz głęboko', 'Głęboki sen! Możesz odejść: przez 14 sekund hałas liczy się w połowie', 'good'); audio.play({ type: 'silence' }); }
    if (t === 'calm') { const g = $('#gain'), n = Math.round(e.n); if (n > 0) { const x = el(`<b class="less">−${n} hałasu</b>`); g.replaceChildren(x); setTimeout(() => x.remove(), 1600); } }
    if (t === 'scatter') both('Bronie są teraz gdzie indziej', 'Rzeczy leżą w nowych miejscach. Zerknij na mapę', 'tip');
    if (t === 'pickup') { b('#7fa4ff', 6, 'r'); say('R', 'Klocek zebrany. Dave już na niego nie wejdzie', 'good'); }
    if (t === 'splat') both('', 'Pocisk zatrzymany! Dave jest bezpieczny', 'good');
    if (t === 'kill') { view.ring(e.x, e.z, '#c79bff', 1.4, 'd'); if (!sim.m.b && sim.mission.t !== 'survive') both(`Pokonany! ${sim.mons.length ? 'Zostało: ' + sim.mons.length : 'To już wszystkie'}`, '', 'good'); }
    if (t === 'block') {
      view.ring(e.x, e.z, '#c9e4ff', 0.9, 'd');
      const m = sim.mons.find((q) => q.x === e.x && q.z === e.z);
      if (e.txt === 'ODPORNY!' && m) { const w = ITEMS[m.weak]; both(`Ta broń nie działa. Poproś o: ${w.dream}`, 'Dave ma złą broń. Zapytaj, czego chce', 'bad'); }
      if (e.txt === 'PANCERZ!') say('D', sim.m.b ? 'Pancerz! Czekaj, aż przeciwnik się ogłuszy' : 'Pancerz! Jeszcze nie teraz', 'tip');
      if (e.txt === 'ZABLOKOWANE!') say('D', 'Tarcza odbiła pocisk', 'good');
    }
    if (t === 'crystal') { view.ring(e.x, e.z, '#ffe45c', 1); if (['collect', 'go', 'carry', 'deliver'].includes(sim.mission.t)) { const p = sim.progress(); both(`Zaliczone: ${p}`, `Dave zrobił postęp: ${p}`, 'good'); } }
    if (t === 'carry') both('Niesiesz przyjaciela. Idź do ⭐, teraz bez walki', 'Dave kogoś niesie i idzie wolniej', 'tip');
    if (t === 'padOk') view.ring(e.x, e.z, '#4cd97b', 1.2);
    if (t === 'padBad') view.ring(e.x, e.z, '#ff4a4a', 1.2);
    if (t === 'dizzy') { view.ring(e.x, e.z, '#8effa8', 2.5); both('Przeciwnik ogłuszony! Bij teraz!', 'Dave ma okazję. Podłóż poduszkę!', 'good'); }
    if (t === 'phase') { view.ring(e.x, e.z, '#ff9ee0', 4); const w = sim.m.b && sim.m.b.weak; both(w ? `Nowa faza! Potrzebujesz: ${ITEMS[w].dream}` : 'Nowa faza!', 'Nowa faza. Zapytaj Dave’a, czego potrzebuje', 'tip'); }
    if (t === 'bossAtk') view.ring(e.x, e.z, '#ff8a1f', 1.8);
    if (t === 'boom') view.ring(e.x, e.z, '#ff6a1f', 1.4);
    if (t === 'duck') { b('#ffe03f', 20, 'r'); say('R', 'Gumowa kaczka! Masz dodatkową gwiazdkę', 'good'); }
    if (t === 'job') { const J = JOBS[e.t]; say('R', e.boss ? `Zdejmij pancerz: ${{ cable: 'wyrwij kabel w kolorze od Dave’a', panel: 'odkręć klapkę bossa', catch: 'złap 3 pociski i odrzuć' }[e.t]}` : `${J.re} ${J.name} ${J.tip}`, 'tip'); if (e.t === 'cable') say('D', 'Widzisz kolor kabla. Powiedz go Kurczakowi!', 'tip'); }
    if (t === 'jobHit') { b('#8effa8', 8, 'r', -1); view.ring(e.x, e.z, '#4cd97b', 0.9, 'r'); if (e.t === 'catch') say('R', e.k >= 3 ? 'Komplet! Odrzuć w bossa' : `Złapane ${e.k}/3`, 'good'); }
    if (t === 'jobMiss') { b('#ffe45c', 10, 'r'); flash('R', '#ffd23f99'); say('R', { cable: 'To nie ten kabel! Zapytaj Dave’a o kolor', panel: 'Kopnął prąd! Czekaj na zielone', ask: 'Sąsiad w to nie uwierzył' }[e.t], 'bad'); }
    if (t === 'jobFail') { b(['#ffffff', '#ff8080'], 16, 'r'); view.ring(e.x, e.z, '#ff4a4a', 3, 'r'); say('R', 'Za późno! Zrobił się hałas', 'bad'); }
    if (t === 'jobDone') {
      b(['#8effa8', '#ffe45c', '#ffffff'], 18, e.boss ? null : 'r'); view.ring(e.x, e.z, '#8effa8', e.boss ? 3 : 1.6); flash('R', '#4cd97b77');
      if (e.boss) { view.shake = 0.8; both('Kurczak zdjął pancerz! BIJ!', 'Pancerz zdjęty! Teraz przytrzymaj bossa', 'good'); } else say('R', { hold: 'Talerze uratowane!', ask: 'Sąsiad poszedł spać', panel: 'Prąd wrócił do normy', run: 'Chomik złapany!', cable: 'Zwarcie zażegnane' }[e.t] + ' Hałas spada', 'good');
    }
    if (t === 'missionDone') {
      flash('D', '#4cd97b88'); flash('R', '#4cd97b88');
      const left = sim.night.missions.length - e.i - 1;
      if (left) pop('#banner', `<div>Zadanie wykonane!<small>${endless ? 'Następne już czeka' : `Zostało: ${left}`}</small></div>`);
    }
  }
  function float(side, x, z, txt, color) {
    if (!view.shows(side)) return;
    const p = view.project(side, x, 1.3, z), { x: lo, w } = view.rect(side);
    const f = el('<div class="fl"></div>'); f.textContent = txt; f.style.cssText = `left:${Math.max(lo + 130, Math.min(lo + w - 130, p.x))}px;top:${Math.max(90, Math.min(innerHeight - 90, p.y))}px;color:${color}`;
    floats.append(f); setTimeout(() => f.remove(), 1100);
  }
  function onEvent(e) {
    if (mode === 'play') audio.play(e);
    if (mode === 'play' && e.type === 'job') audio.play({ type: 'tick' });
    const D = view.d, R = view.w, b = (c, n, o) => view.burst(e.x, e.z, c, n, o);
    if (e.type === 'hit') { b('#ffe45c', 8); view.shake = Math.max(view.shake, e.boss ? 0.5 : 0.25); }
    if (e.type === 'kill') { b(['#c79bff', '#ff9ee0', '#ffe45c'], 14, 'd'); b(['#8d8f97', '#e8e8e8'], 8, 'r'); }
    if (e.type === 'smash') { b(['#3f8fd0', '#ffffff'], 16); view.shake = 0.6; }
    if (e.type === 'boom') { b(['#ff6a1f', '#ffe45c'], 10, 'd'); b('#d9d3c5', 6, 'r'); view.shake = Math.max(view.shake, 0.4); }
    if (e.type === 'bossDead') { b(['#ff5fa8', '#ffd23f', '#7ee8ff'], 60); view.shake = 1.5; }
    if (e.type === 'crystal' || e.type === 'padOk') b('#ffe45c', 8);
    if (e.type === 'splat') b(['#ffd9e6', '#ff7fa8'], 10);
    if (mode !== 'play') return;
    feedback(e);
    if (e.type === 'noise') { float(R, e.x, e.z, `${e.txt || 'HAŁAS'} +${Math.round(e.n)}`, e.n > 10 ? '#ff8080' : '#ffe08a'); }
    if (e.type === 'block') float(D, e.x, e.z, e.txt, '#c9e4ff');
    if (e.type === 'fall') float(D, e.x, e.z, 'LAWAAA!', '#ffb23f');
    if (e.type === 'zap') float(D, e.x, e.z, 'PARZY!', '#ffb23f');
    if (e.type === 'dizzy') { float(D, e.x, e.z, 'OGŁUSZONY! BIJ!', '#8effa8'); float(R, e.x, e.z, 'Chwila spokoju', '#8effa8'); }
    if (e.type === 'phase') { float(D, e.x, e.z, `FAZA ${e.n}!`, '#ff9ee0'); view.shake = 1; }
    if (e.type === 'splat' || e.type === 'pickup') float(R, e.x, e.z, e.txt, '#bfe0ff');
    if (e.type === 'lull') float(R, e.x, e.z, ['♪ aaa…', '♫ kotki dwa…', '♪ śpij…'][Math.floor(Math.random() * 3)], '#cdb8ff');
    if (e.type === 'talk') float(R, e.x, e.z, ['„A jak wnuki?”', '„Ładna latarka!”', '„To cosplay”.'][Math.floor(Math.random() * 3)], '#bfe0ff');
    if (e.type === 'pet') float(R, e.x, e.z, 'Dobry, dobry…', '#bfe0ff');
    if (e.type === 'duck') float(R, e.x, e.z, 'KACZKA! ★', '#ffe03f');
    if (e.type === 'spotted') { float(D, e.x, e.z, 'OKO CIĘ WIDZI!', '#ff8080'); float(R, e.x, e.z, '„Halo, proszę pana?!”', '#ff8080'); }
    if (e.type === 'give') { const i = ITEMS[e.kind]; float(D, e.x, e.z, `${i.de} ${i.dream}!`, '#ffe45c'); float(R, e.x, e.z, `${i.re} ${i.real}`, '#fff'); if (!save.dict.includes(e.kind)) { save.dict.push(e.kind); persist(); } }
    if (e.type === 'missionDone' && endless) { endless.done++; if (endless.done > save.endless) { save.endless = endless.done; persist(); } }
    if (e.type === 'restart') faceOpen();
    if (e.type === 'mission') for (const c of document.querySelectorAll('.card')) { c.classList.remove('new'); void c.offsetWidth; c.classList.add('new'); }
    if (e.type === 'wake') { $('#woke p').textContent = QUIPS[Math.floor(Math.random() * QUIPS.length)] + (endless ? '' : ' Spróbujcie tę misję jeszcze raz.'); view.shake = 1.5; }
    if (e.type === 'nightDone') nightDone();
  }
  const setHtml = (n, h) => { if (n._h !== h) { n._h = h; n.innerHTML = h; } };
  const setTxt = (n, h) => { if (n._h !== h) { n._h = h; n.textContent = h; } };
  const ARW = { U: '⬆', D: '⬇', L: '⬅', R: '➡' }, ARWN = { U: 'w górę', D: 'w dół', L: 'w lewo', R: 'w prawo' };
  const moveTip = (role) => { // jak chodzić, zależnie od tego, czym gra dana osoba
    const i = keySet(role);
    if (mouseSet() === i) return `Chodź: <kbd>${SETS[i].show[0]}</kbd>, rozglądaj się myszą`;
    return i ? '<kbd>↑</kbd> <kbd>↓</kbd> chodzisz, <kbd>←</kbd> <kbd>→</kbd> obracasz się' : '<kbd>W</kbd> <kbd>S</kbd> chodzisz, <kbd>A</kbd> <kbd>D</kbd> obracasz się';
  };
  // pierścień kurczy się do białej linii; zielony pas = kliknięcie się liczy
  function syncHud(q, me) {
    const he = other(me), key = `<kbd>${keyName(me, 'a')}</kbd>`, k = Math.max(0.2, 1 - 0.6 * (q.clock / q.per)), on = q.clock >= q.per - 0.4;
    const txt = q.res ? { super: 'IDEALNIE! ★', ok: 'Razem! Dobrze', both: 'Nikt nie kliknął', [me]: 'Za późno! Kliknij na zielonym', [he]: 'Partner nie zdążył' }[q.res] : q.hit[me] !== null ? 'Masz to! Teraz partner…' : q.early[me] > 0 ? 'Za wcześnie, kliknij jeszcze raz' : on ? `TERAZ! ${key}` : `Kliknij ${key}, gdy pierścień wejdzie na zielone`;
    const dot = (w, name) => `<span class="${q.hit[w] !== null ? 'on' : ''}">${q.hit[w] !== null ? '✔' : '○'} ${name}</span>`;
    return `<div class="bubble sync ${q.res ? (q.res === 'super' || q.res === 'ok' ? 'good' : 'bad') : on ? 'now' : ''}"><div class="ring"><b></b><i style="transform:scale(${(q.res ? 0.4 : k).toFixed(3)})"></i></div><div class="txt">${txt}</div><div class="who2">${dot(me, 'Ty')}${dot(he, 'Partner')}</div></div>`;
  }
  // co ma teraz zrobić współlokator (i co powinien mu powiedzieć Dave)
  function jobHud(j) {
    const J = JOBS[j.t], dots = (n) => '●'.repeat(Math.floor(j.k)) + '○'.repeat(n - Math.floor(j.k)), kR = (k) => `<kbd>${keyName('R', k)}</kbd>`, c = j.c && `<span class="big" style="color:${DWD.PAD_COLORS[j.c]};-webkit-text-stroke:2px #1b1226">${DWD.PAD_SYM[j.c]}</span>${DWD.PAD_NAMES[j.c]}`;
    const ask = DWD.ASK[j.q || 0], near = sim.jobNear(), boss = j.boss ? '<small>Zdejmij pancerz bossa!</small>' : '';
    const R = {
      hold: `${J.tip} ${kR('b')} ${Math.round((100 * j.k) / j.n)}%`, run: J.tip, cable: `${J.tip}, wyrwij właściwy: ${kR('b')}`,
      panel: `${j.boss ? 'Odkręć klapkę z tyłu. ' : ''}${J.tip}: ${kR('b')} <span class="lamp ${j.on ? 'on' : ''}">${dots(j.n)}</span>`,
      catch: j.k >= j.n ? `Masz jogurty! Podejdź i odrzuć: ${kR('b')}` : `Stań między bossem a Dave’em. Złapane: ${dots(j.n)}`,
      ask: near ? `${ask[0]}<br>${kR('a')} ${ask[j.good ? 1 : 2]}<br>${kR('b')} ${ask[j.good ? 2 : 1]}` : J.tip,
    }[j.t];
    return { D: j.t === 'cable' ? `<div class="bubble"><small>Powiedz Kurczakowi, który kabel wyrwać:</small>${c}</div>` : j.boss ? `<div class="bubble"><small>${j.t === 'catch' ? 'Stój tak, żeby Kurczak łapał pociski za Ciebie' : 'Kurczak rozbraja pancerz. Unikaj ataków!'}</small></div>` : '', R: `<div class="bubble">${boss || `<small>${J.re} ${J.name}</small>`}${R}</div>` };
  }
  const TASK_ICO = { kill: '⚔️', collect: '⭐', go: '👣', carry: '🫶', survive: '⏳', chase: '💨', deliver: '📦', simon: '🎨', sync: '🎯', dance: '💃', learn: '🎓', boss: '👑' };
  // kartka z zadaniem: która to misja, co robić, ile zostało i co będzie potem
  function taskCard(half, txt, next, prog) {
    const n = endless ? 0 : sim.night.missions.length, c = $('.card', half), p = /(\D*)(\d+)\/(\d+)/.exec(prog), max = p ? +p[3] : 0;
    setTxt($('.task', c), txt); setTxt($('.ico', c), TASK_ICO[sim.mission.t]); c.classList.toggle('boss', sim.mission.t === 'boss');
    setHtml($('.steps', c), endless ? `misja ${endless.done + 1}` : `<span class="sr">Zadanie ${sim.missionIdx + 1} z ${n}</span>` + Array.from({ length: n }, (_, i) => `<i class="${i < sim.missionIdx ? 'ok' : i === sim.missionIdx ? 'now' : ''}">${i < sim.missionIdx ? '✓' : i === sim.missionIdx ? i + 1 : ''}</i>`).join(''));
    setHtml($('.prog', c), max ? `<span class="pips">${Array.from({ length: max }, (_, i) => `<i class="${i < p[2] - (p[1] ? 1 : 0) ? 'ok' : ''}"></i>`).join('')}</span><b>${prog}</b>` : prog ? `<b>${prog}</b>` : '');
    setTxt($('.next', c), next ? 'Potem: ' + next : '');
  }
  function drawHud() {
    const s = sim, m = s.mission, q = s.m, hD = $('#hD'), hR = $('#hR');
    const nx = endless || m.t === 'learn' ? null : s.night.missions[s.missionIdx + 1];
    taskCard(hD, m.d, nx && nx.d, s.progress()); taskCard(hR, m.r, nx && nx.r, s.progress());
    if (hud._mis !== m || hud._w !== innerWidth) for (const h of [hD, hR]) { hud._mis = m; hud._w = innerWidth; hud.style.setProperty(h === hD ? '--cd' : '--cr', $('.card', h).offsetHeight + 'px'); }
    const n = Math.min(100, s.noise), w = $('#wake');
    const calm = s.mate.lull && n > 1; hud.classList.toggle('danger', n > 75 && s.state === 'play' && !paused);
    w.className = calm || s.deep > 0 ? 'calm' : n > 75 ? 'hot' : n > 45 ? 'warm' : ''; w.setAttribute('aria-valuenow', Math.round(n));
    $('#bar i').style.width = n + '%'; $('#eye i').style.setProperty('--o', (n / 100).toFixed(2));
    setTxt($('#wakeTxt'), calm ? 'Dave zasypia ♪' : s.deep > 0 ? `Głęboki sen ${Math.ceil(s.deep)} s` : n > 75 ? 'ZARAZ SIĘ OBUDZI!' : n > 45 ? 'Dave mruczy…' : 'Dave śpi');
    $('#woke').hidden = s.state !== 'wake';
    // podpowiedzi krzyżowe
    let iD = '', iR = '';
    if (q.need) { const i = ITEMS[q.need]; iD = `<div class="bubble"><small>Potrzebuję!</small><span class="big">${i.de}</span>${i.dream}</div>`; iR = `<div class="bubble"><small>Dave czegoś chce. Zapytaj go, czego, i zgadnij, co to naprawdę jest</small></div>`; }
    if (m.t === 'learn') {
      const tip = (role, list, k) => `<div class="bubble">${(list[k] || list[0]).replace(/\{(\w+)\}/g, (_, w) => (w === 'move' ? moveTip(role) : `<kbd>${keyName(role, w)}</kbd>`))}</div>`;
      iD = tip('D', m.D, q.sD); iR = tip('R', m.R, q.sR);
    }
    if (m.t === 'simon') {
      const seq = `<div class="bubble">${m.who === 'R' ? 'Mów Kurczakowi, co przełączać:' : 'Szepcz Dave’owi, w co uderzać:'}<div class="seq">${q.seq.map((c, i) => `<i class="${i < q.i ? 'ok' : i === q.i ? 'now' : ''}" style="background:${DWD.PAD_COLORS[c]}" title="${DWD.PAD_NAMES[c]}">${DWD.PAD_SYM[c]}</i>`).join('')}</div></div>`;
      if (m.who === 'R') { iD = seq; iR = '<div class="bubble">Słuchaj Dave’a i przełączaj pola</div>'; } else { iR = seq; iD = '<div class="bubble">Słuchaj Kurczaka: stań na polu i uderz</div>'; }
    }
    if (m.t === 'sync' || m.t === 'dance') {
      if (!q.ready) iD = iR = '<div class="bubble">Stańcie obaj na zaznaczonym polu</div>';
      else if (m.t === 'sync') { iD = syncHud(q, 'D'); iR = syncHud(q, 'R'); }
      else { const st = q.steps[q.i]; if (st) { const b = (who) => `<div class="bubble"><small>${who}</small><span class="big">${ARW[st.dir]}</span>${ARWN[st.dir]}</div>`, wait = '<div class="bubble">Słuchaj partnera!</div>'; if (st.who === 'D') { iR = b('Powiedz Dave’owi:'); iD = wait; } else { iD = b('Powiedz Kurczakowi:'); iR = wait; } } }
    }
    if (s.job && s.state === 'play') { const h = jobHud(s.job); iD += h.D; iR += h.R; }
    else if (q.b && !q.b.shield) iR += `<div class="bubble">${q.grip ? 'Trzymasz go! Dave ma więcej czasu' : `Boss ogłuszony! Podejdź z pustymi rękami i trzymaj go: <kbd>${keyName('R', 'b')}</kbd>`}</div>`;
    setHtml($('.info', hD), iD); setHtml($('.info', hR), iR);
    // po Esc przeglądarka przez chwilę odmawia przejęcia myszy, wtedy wystarczy kliknąć w grę
    const stall = net && net.stall > 0.5, free = mouseSet() >= 0 && !noLock && !document.pointerLockElement && !(navigator.getGamepads && [...navigator.getGamepads()].some(Boolean));
    $('#wait').hidden = paused || !(stall || free); setTxt($('#wait'), stall ? 'Czekam na partnera…' : 'Kliknij, żeby rozglądać się myszą');
    const kD = [0, keyName('D', 'a'), keyName('D', 'b')], kR = [0, keyName('R', 'a'), keyName('R', 'b')], wp = ITEMS[s.dave.weapon];
    setHtml($('.hold', hD), `<b>${wp.de} ${wp.dream}</b><span><kbd>${kD[1]}</kbd> uderz</span><span class="${s.dave.dashCd > 0 ? 'off' : ''}"><kbd>${kD[2]}</kbd> unik</span>`);
    const u = s.usable(), h = s.mate.hold, near = dist(s.dave, s.mate);
    let act = h ? (!ITEMS[h.kind].tool && near < 1.7 ? 'daj Dave’owi' : h.kind === 'plank' && s.gapNear() ? 'połóż most' : 'odłóż') : s.itemAhead() ? 'weź: ' + ITEMS[s.itemAhead().kind].real : s.bridgeAhead() ? 'weź deskę' : '';
    let use = u ? u.txt : h ? (h.kind === 'plank' ? '' : 'rzuć') : near < 2.4 ? 'śpiewaj (trzymaj)' : '';
    setHtml($('.hold', hR), `<b>${h ? ITEMS[h.kind].re + ' ' + ITEMS[h.kind].real : 'Puste ręce'}</b>${act ? `<span><kbd>${kR[1]}</kbd> ${act}</span>` : ''}${use ? `<span><kbd>${kR[2]}</kbd> ${use}</span>` : ''}`);
    // podpowiedź przy celowniku: tylko gdy przycisk coś teraz zrobi
    const foe = view.target(view.d), bad = foe && foe.weak && foe.weak !== s.dave.weapon;
    setHtml($('.prompt', hD), !foe ? '' : foe.shield ? '🛡️ Pancerz, czekaj' : bad ? `Potrzebujesz: ${ITEMS[foe.weak].de} ${ITEMS[foe.weak].dream}` : `<kbd>${kD[1]}</kbd> uderz`);
    setHtml($('.prompt', hR), !view.target(view.w) || (u && u.t === 'job' && s.job.t === 'ask') ? '' : u ? `<kbd>${kR[2]}</kbd> ${u.txt}` : act ? `<kbd>${kR[1]}</kbd> ${act}` : '');
    const bs = $('#boss'); bs.hidden = !q.b;
    if (q.b) { setTxt($('span', bs), q.b.shield ? 'Pancerz! Współlokator musi go zdjąć' : q.grip ? 'Przytrzymany! BIJ!' : 'Ogłuszony! BIJ!'); $('i', bs).style.width = (100 * Math.max(0, q.b.hp)) / q.b.max + '%'; bs.className = q.b.shield ? '' : 'open'; }
    drawMarks(); drawMap($('#mD'), true); drawMap($('#mR'), false);
  }
  // okrągła mapka: góra = kierunek patrzenia
  function drawMap(cv, dream) {
    const s = sim, e = dream ? s.dave : s.mate, c = cv.getContext('2d'), S = cv.width, u = S / 17, yaw = (dream ? view.d : view.w).yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), q = dream ? s.night.dream : s.night.real;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S, S); c.save();
    c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 3, 0, 7); c.clip(); if (dream) { const p = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); p.addColorStop(0, '#c9a56a'); p.addColorStop(1, '#8a6236'); c.fillStyle = p; } else c.fillStyle = '#0c1122'; c.fillRect(0, 0, S, S); // sen: mapa na pergaminie
    // świat -> mapka: w prawo to (-fz, fx), w górę to (fx, fz)
    c.setTransform(-fz * u, -fx * u, fx * u, -fz * u, S / 2 + (e.x * fz - e.z * fx) * u, S / 2 + (e.x * fx + e.z * fz) * u);
    const R = 9;
    if (dream) { c.fillStyle = '#5a3a1c'; for (let z = Math.round(e.z) - R; z <= e.z + R; z++) for (let x = Math.round(e.x) - R; x <= e.x + R; x++) { const t = (s.grid[z] || [])[x]; if (t && t !== '#') c.fillRect(x - 0.72, z - 0.72, 1.44, 1.44); } } // atramentowy kontur
    for (let z = Math.round(e.z) - R; z <= e.z + R; z++) for (let x = Math.round(e.x) - R; x <= e.x + R; x++) {
      const t = (s.grid[z] || [])[x]; if (!t || t === '#') continue;
      c.fillStyle = s.isGap(x, z) ? (dream ? q.lava : '#000') : t === '|' && !s.gateOpen ? '#ff3f3f' : DWD.SOLID.has(t) ? (dream ? '#b98f56' : q.wall) : dream ? '#f4e3b8' : q.floor[1]; c.fillRect(x - 0.52, z - 0.52, 1.04, 1.04);
      if (t === 'P' && !dream) { c.fillStyle = '#59e08a'; c.fillRect(x - 0.3, z - 0.3, 0.6, 0.6); }
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.textAlign = 'center'; c.textBaseline = 'middle';
    const put = (o, txt, size = 1.5) => { // dalekie cele przyklejają się do krawędzi
      let dx = o.x - e.x, dz = o.z - e.z, x = (-dx * fz + dz * fx) * u, y = -(dx * fx + dz * fz) * u; const l = Math.hypot(x, y), m = S / 2 - u; if (l > m) { x *= m / l; y *= m / l; }
      c.font = `${u * size}px Grand, sans-serif`; c.fillText(txt, S / 2 + x, S / 2 + y);
    };
    const dot = (o, color, r = 0.35) => { const dx = o.x - e.x, dz = o.z - e.z; c.fillStyle = color; c.beginPath(); c.arc(S / 2 + (-dx * fz + dz * fx) * u, S / 2 - (dx * fx + dz * fz) * u, r * u, 0, 7); c.fill(); };
    if (s.m.padsFor || ['go', 'carry'].includes(s.mission.t)) s.pads.forEach((p) => dot(p, DWD.PAD_COLORS[p.n], 0.45));
    s.shots.forEach((o) => o.mine || dot(o, '#ff8a1f', 0.25)); s.ghosts.forEach((o) => dot(o, '#fff', 0.3)); s.guards.forEach((o) => put(o, dream ? '👁️' : '👮'));
    if (dream) { if (s.mission.t !== 'survive') s.targets().forEach((o) => put(o, o.hp ? '⚔️' : '⭐', 1.4)); put(s.mate, '🐔'); }
    else { s.items.forEach((o) => put(o, ITEMS[o.kind].re, ITEMS[o.kind].tool ? 1 : 1.4)); s.mons.forEach((o) => dot(o, '#ff5a5f', o.boss ? 0.8 : 0.4)); s.noisy.forEach((o) => o.on && put(o, '🔔', 1.8)); if (s.job) (s.job.opts || [s.job]).forEach((o) => put(o, o.c && s.job.opts ? DWD.PAD_SYM[o.c] : JOBS[s.job.t].re, 1.7)); if (['sync', 'dance'].includes(s.mission.t)) s.targets().forEach((o) => put(o, '⭐')); if (s.m.rt && s.m.rt !== s.dave) put(s.m.rt, '⭐'); put(s.dave, '😴', 1.7); }
    c.fillStyle = '#ffd23f'; c.strokeStyle = '#1e1838'; c.lineWidth = 2; c.beginPath(); c.moveTo(S / 2, S / 2 - u); c.lineTo(S / 2 + u * 0.65, S / 2 + u * 0.7); c.lineTo(S / 2 - u * 0.65, S / 2 + u * 0.7); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
  function drawMarks() {
    const s = sim, l = [];
    const D = (o, i) => l.push({ side: view.d, x: o.x, z: o.z, i }), R = (o, i, c) => l.push({ side: view.w, x: o.x, z: o.z, i, c });
    const near = (a, p, n) => a.slice().sort((x, y) => dist(x, p) - dist(y, p)).slice(0, n);
    if (s.mission.t !== 'survive') near(s.targets(), s.dave, 2).forEach((o) => { D(o, o.hp ? (o.weak ? ITEMS[o.weak].de : '⚔️') : '⭐'); if (o.hp && !o.boss) l[l.length - 1].p = o.hp / o.max; });
    if (s.m.padsFor === 'D') s.pads.forEach((p) => D(p, DWD.PAD_SYM[p.n]));
    if (s.m.padsFor === 'R') s.pads.forEach((p) => R(p, DWD.PAD_SYM[p.n]));
    s.noisy.filter((n) => n.on).forEach((n) => R(n, '🔔', 1));
    s.vases.filter((v) => !v.broken && v.wob > 0.3).forEach((v) => { R(v, '⚠️', 1); l[l.length - 1].p = v.wob; });
    const j = s.job;
    if (j && j.t === 'cable') j.opts.forEach((o) => { R(o, DWD.PAD_SYM[o.c]); if (!j.boss) l[l.length - 1].p = j.left / j.max; });
    else if (j) { R(j.t === 'catch' && j.k < j.n ? s.dave : j, j.t === 'panel' ? (j.on ? '🟢' : '🔴') : JOBS[j.t].re, !j.boss); if (!j.boss) l[l.length - 1].p = j.left / j.max; }
    if (s.m.b && !s.m.b.shield && !s.mate.hold) R(s.m.b, '✊');
    s.guards.filter((q) => q.talk <= 0 && dist(q, s.dave) < 7).forEach((q) => R(q, '👮', q.sees));
    if (dist(s.dave, s.mate) > 5 || s.m.rt === s.dave) R(s.dave, '😴');
    if (s.m.rt && s.m.rt !== s.dave && !['phone', 'vase'].includes(s.m.step)) R(s.m.rt, '⭐');
    if (['sync', 'dance'].includes(s.mission.t)) s.targets().forEach((o) => R(o, '⭐'));
    if (s.mate.hold && s.mate.hold.kind === 'pillow') near(s.mons.filter((o) => !o.flee && !s.muffled(o)), s.mate, 1).forEach((o) => R(o, '🛏️'));
    if (view.solo) l.splice(0, l.length, ...l.filter((o) => view.shows(o.side)));
    while (marks.children.length < l.length) marks.append(el('<div class="mark"></div>'));
    [...marks.children].forEach((n, k) => {
      const o = l[k]; n.hidden = !o; if (!o) return;
      const p = view.project(o.side, o.x, 1.7, o.z), { x: lo, w } = view.rect(o.side), sz = n.offsetWidth || 40;
      const x = Math.max(lo + 12, Math.min(lo + w - sz - 12, p.x - sz / 2)), y = Math.max(130, Math.min(innerHeight - 110, p.y - sz));
      setTxt(n, o.i); n.className = o.c ? 'mark real2' : 'mark'; n.style.transform = `translate(${x}px,${y}px)`; if (o.p === undefined) n.style.removeProperty('--p'); else n.style.setProperty('--p', Math.round(Math.max(0, o.p) * 100) + '%');
    });
  }

  // ---------- pętla ----------
  const STEP = 1 / 60;
  const clearPressed = (pads) => { pressed.clear(); pads.forEach((p) => p && (p.aP = p.bP = false)); };
  function advance(dt) { // jeden krok gry; osobno, żeby dało się go wołać z testów
    const pads = [readPad(0), readPad(1)];
    if (mode === 'play' && !paused && pads.some((p) => p && p.startP)) { pause(); return; }
    if (mode !== 'play' || paused) menuPad(pads);
    if (paused) return;
    acc = Math.min(0.1, acc + dt); if (net) net.out = [];
    while (acc >= STEP) {
      acc -= STEP;
      const two = mode === 'play' && split(), online = mode === 'play' && net && netInputs(pads);
      if (mode === 'play' && net) { if (!online) { net.stall += dt; acc = 0; break; } net.stall = 0; }
      const iD = online ? online[0] : bots.D ? bots.D.tick(sim, STEP) : toWorld('D', readInput(two ? keySet('D') : 'both', pads), STEP);
      const iR = online ? online[1] : bots.R ? bots.R.tick(sim, STEP) : toWorld('R', readInput(two ? keySet('R') : 'both', pads), STEP);
      sim.tick(STEP, iD, iR);
      if (online) { const k = net.link.tick; if (k % 60 === 0) { const c = DWD.checksum(sim); if (net.host) net.send({ t: 'c', g: net.g, k, c }); else compare(k, c); } }
      else clearPressed(pads);
      const ev = sim.events.splice(0);
      for (const e of ev) onEvent(e);
      if (mode === 'menu' && sim.state === 'done') attract();
      if (endless && sim.state === 'wake' && sim.wakeT < 0.1) { const n = endless.done; paused = true; if (document.pointerLockElement) document.exitPointerLock(); dialog(`<h2>Dave wstał</h2><p class="lead">Przespał ${n} ${n === 1 ? 'misję' : 'misji'}. Rekord: ${save.endless}.</p>`, [['Jeszcze raz', startEndless, 'main'], ['Menu', title]]); }
      if (paused) break;
    }
    if (net && net.out.length) net.send({ t: 'i', g: net.g, l: net.out });
  }
  function menuPad(pads) {
    const p = pads.find((q) => q && (q.nav || q.aP)); if (!p) return;
    const b = [...ui.querySelectorAll('button:not(:disabled), input')]; if (!b.length) return;
    let i = b.indexOf(document.activeElement);
    if (p.aP) { if (i >= 0) b[i].click(); return; }
    b[(i + (p.x > 0 || p.z > 0 ? 1 : -1) + b.length) % b.length].focus();
  }
  let last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (t - last) / 1000 || 0); last = t;
    view.adapt(dt * 1000); advance(dt);
    view.render(paused ? 0 : dt);
    if (mode === 'play') { drawHud(); audio.boss = !!sim.m.b && !paused; audio.tension = sim.noise / 100; audio.split = !view.solo; audio.root = [0, 3, 5, -2, 2, -4, 1, 4, -1, 6][night] || 0; if (!paused) audio.world(sim); }
    else audio.boss = false;
    audio.music();
  }
  DWD.closeOnExit(() => net);
  attract(); title(); requestAnimationFrame(frame);
  // dostęp dla testów i narzędzi deweloperskich
  DWD.game = { get sim() { return sim; }, get net() { return net; }, view, save, setup, start, title, advance, bots: (b) => (bots = b), jump: (i) => sim.startMission(i) };
})(window);
