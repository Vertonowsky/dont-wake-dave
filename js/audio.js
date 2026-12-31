// Dźwięki i muzyka generowane w locie (WebAudio), bez plików.
(function (g) {
  const DWD = g.DWD;
  let ac, sfx, mus, echo, noiseBuf, next = 0, step = 0, pan = 0, weapon = 'slipper', last = {};
  // z której strony ekranu dobiega dźwięk przy podzielonym ekranie: -1 = Dave, 1 = współlokator
  const SIDE = { swing: -1, hit: -1, block: -1, kill: -1, dash: -1, hurt: -1, crystal: -1, fall: -1, grab: 1, drop: 1, throw: 1, pet: 1, talk: 1, pickup: 1, lull: 1, duck: 1, job: 1, jobHit: 1, jobMiss: 1, jobDone: 1, jobFail: 1, lamp: 1, stepD: -1, stepR: 1 };
  const rand = (a, b) => a + Math.random() * (b - a);
  const A = (DWD.audio = {
    vol: { sfx: 0.7, music: 0.4 }, tension: 0, boss: false, muted: false, split: false, root: 0,
    init() {
      if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
      const C = g.AudioContext || g.webkitAudioContext;
      if (!C) return;
      ac = new C(); sfx = ac.createGain(); mus = ac.createGain(); A.master = ac.createGain();
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; // żeby kilka dźwięków naraz nie trzeszczało
      sfx.connect(A.master); mus.connect(A.master); A.master.connect(comp); comp.connect(ac.destination);
      echo = ac.createDelay(0.5); echo.delayTime.value = 0.19; const fb = ac.createGain(), wet = ac.createGain(); fb.gain.value = 0.32; wet.gain.value = 0.22;
      sfx.connect(echo); echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(A.master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      A.apply();
    },
    apply() { if (!ac) return; sfx.gain.value = A.vol.sfx * 1.1; mus.gain.value = A.vol.music * 0.75; A.master.gain.value = A.muted ? 0 : 1; },
    out(n) { // strona, z której słychać
      const p = ac.createStereoPanner(); p.pan.value = pan; n.connect(p); p.connect(sfx);
    },
    tone(f, t = 0.12, type = 'square', v = 0.3, to = f, at = 0, out) {
      if (!ac) return;
      const o = ac.createOscillator(), n = ac.createGain(), s = ac.currentTime + at;
      o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t);
      n.gain.setValueAtTime(0.0001, s); n.gain.linearRampToValueAtTime(v, s + 0.006); n.gain.exponentialRampToValueAtTime(0.001, s + t);
      o.connect(n); out ? n.connect(out) : A.out(n); o.start(s); o.stop(s + t + 0.02);
    },
    hiss(t = 0.2, f = 1200, v = 0.4, to = f, at = 0, out) {
      if (!ac) return;
      const b = ac.createBufferSource(), q = ac.createBiquadFilter(), n = ac.createGain(), s = ac.currentTime + at;
      b.buffer = noiseBuf; b.loop = true; q.type = 'bandpass'; q.frequency.setValueAtTime(f, s); q.frequency.exponentialRampToValueAtTime(to, s + t);
      n.gain.setValueAtTime(v, s); n.gain.exponentialRampToValueAtTime(0.001, s + t);
      b.connect(q); q.connect(n); out ? n.connect(out) : A.out(n); b.start(s, Math.random()); b.stop(s + t + 0.02);
    },
    babble(base, n, type = 'sawtooth') { for (let i = 0; i < n; i++) { const f = base * rand(0.8, 1.35); A.tone(f, rand(0.06, 0.13), type, 0.22, f * rand(0.8, 1.2), i * 0.11); } }, // mówienie bez słów
    notes(list, len, type, v, gap) { list.forEach((f, i) => A.tone(f, len, type, v, f, i * gap)); },
    play(e) {
      if (!ac) return;
      const t = A.tone, h = A.hiss; pan = A.split ? (SIDE[e.type] || 0) * 0.55 : 0;
      if (e.type === 'swing') weapon = e.weapon;
      const fx = {
        swing: () => ({ banana: () => t(1500, 0.16, 'sawtooth', 0.2, 260), dryer: () => { h(0.4, 700, 0.5, 2600); t(90, 0.35, 'sawtooth', 0.15, 140); }, paper: () => h(0.3, 2400, 0.35, 900), pan: () => h(0.24, 350, 0.55, 1300) }[weapon] || (() => h(0.14, 900, 0.4, 2600)))(),
        hit: () => { ({ pan: () => { t(410, 0.7, 'triangle', 0.45, 395); t(1130, 0.5, 'sine', 0.25, 1110); h(0.08, 300, 0.7); }, fish: () => { h(0.12, 500, 0.8, 200); t(200, 0.1, 'sine', 0.4, 90); }, paper: () => h(0.16, 1800, 0.45, 700), banana: () => t(700, 0.14, 'square', 0.22, 120), baguette: () => { t(260, 0.06, 'square', 0.3, 140); h(0.05, 2600, 0.5); }, duster: () => { h(0.14, 900, 0.5, 400); t(330, 0.1, 'triangle', 0.35, 160); } }[weapon] || (() => { t(180, 0.13, 'square', 0.35, 65); h(0.1, 500, 0.6); }))(); if (e.boss) t(70, 0.3, 'sine', 0.7, 38); },
        block: () => { t(1250, 0.18, 'triangle', 0.35, 900); t(1870, 0.12, 'sine', 0.2, 1700); }, kill: () => { h(0.25, 900, 0.5, 3000); A.notes([500, 800, 1200], 0.12, 'square', 0.2, 0.07); },
        smash: () => { h(0.5, 5500, 0.9, 2200); for (let i = 0; i < 6; i++) t(rand(1800, 4200), 0.16, 'triangle', 0.2, rand(900, 2000), i * 0.05); }, fall: () => { t(900, 0.7, 'sawtooth', 0.3, 60); h(0.4, 400, 0.7, 120, 0.6); }, zap: () => { t(120, 0.4, 'sawtooth', 0.45, 90); h(0.35, 3500, 0.5); },
        hurt: () => { t(420, 0.25, 'sawtooth', 0.35, 150); t(110, 0.18, 'sine', 0.6, 50); }, crystal: () => A.notes([660, 880, 1320, 1760], 0.18, 'triangle', 0.32, 0.055), pickup: () => { t(500, 0.08, 'triangle', 0.35, 800); t(900, 0.08, 'triangle', 0.3, 1200, 0.07); },
        grab: () => { t(320, 0.09, 'triangle', 0.4, 520); h(0.06, 1200, 0.25); }, drop: () => { t(260, 0.1, 'triangle', 0.4, 140); h(0.08, 300, 0.5); }, plank: () => { t(170, 0.14, 'square', 0.35, 100); h(0.1, 400, 0.7); t(150, 0.1, 'square', 0.25, 90, 0.13); },
        give: () => A.notes([392, 523, 659, 784, 1047], 0.18, 'square', 0.18, 0.07), throw: () => h(0.28, 600, 0.45, 1900), dash: () => h(0.2, 500, 0.5, 2400), ring: () => 0, silence: () => { t(600, 0.14, 'triangle', 0.35, 200); h(0.1, 900, 0.3); },
        padOk: () => { t(620, 0.16, 'triangle', 0.4, 930); if (e.sync) A.notes(e.sync === 'super' ? [784, 988, 1175, 1568] : [784, 1047], 0.22, 'triangle', 0.35, 0.06); }, padBad: () => { t(160, 0.35, 'sawtooth', 0.35, 90); t(152, 0.35, 'sawtooth', 0.25, 84); },
        beat: () => (e.n ? t(520, 0.09, 'triangle', 0.4) : t(1040, 0.22, 'triangle', 0.55)), early: () => t(240, 0.1, 'triangle', 0.3, 200), press: () => { t(180, 0.08, 'square', 0.35, 90); h(0.05, 1500, 0.4); },
        talk: () => { A.babble(190, 5); setTimeout(() => A.babble(110, 4), 650); }, pet: () => { for (let i = 0; i < 9; i++) t(60, 0.05, 'sawtooth', 0.22, 50, i * 0.06); }, spotted: () => { A.notes([880, 990], 0.12, 'square', 0.3, 0.14); A.babble(120, 3); },
        animal: () => ({ cat: () => { t(520, 0.2, 'sawtooth', 0.3, 860); t(860, 0.3, 'sawtooth', 0.3, 420, 0.18); }, dog: () => [0, 0.2].forEach((x) => { t(330, 0.12, 'sawtooth', 0.45, 130, x); h(0.08, 700, 0.4, 300, x); }), goose: () => [0, 0.17, 0.34].forEach((x) => t(400, 0.13, 'sawtooth', 0.35, 310, x)), rat: () => A.notes([2100, 2500, 2200], 0.07, 'sine', 0.3, 0.09), pigeon: () => [0, 0.25].forEach((x) => t(300, 0.22, 'sine', 0.45, 220, x)), uncle: () => A.babble(130, 7) }[e.animal] || (() => t(700, 0.3, 'sawtooth', 0.25, 350)))(),
        lull: () => t([392, 440, 330, 349][Math.floor(Math.random() * 4)], 0.6, 'sine', 0.45), boom: () => { t(120, 0.4, 'sine', 0.8, 36); h(0.35, 300, 0.8, 90); }, shoot: () => t(460, 0.14, 'triangle', 0.25, 240), splat: () => { h(0.2, 700, 0.8, 200); t(200, 0.12, 'sine', 0.4, 80); },
        bossAtk: () => ({ charge: () => t(60, 0.8, 'sawtooth', 0.45, 190), rain: () => A.notes([900, 760, 640], 0.2, 'sine', 0.3, 0.1), summon: () => { t(180, 0.5, 'sawtooth', 0.25, 420); t(187, 0.5, 'sawtooth', 0.25, 436); }, ring: () => h(0.4, 300, 0.7, 2200) }[e.p] || (() => { t(150, 0.22, 'sawtooth', 0.35, 260); h(0.15, 900, 0.3); }))(),
        dizzy: () => { h(0.3, 2600, 0.6, 700); A.notes([1100, 900, 740, 600, 500], 0.14, 'sine', 0.35, 0.08); }, phase: () => { A.notes([98, 117, 139], 0.6, 'sawtooth', 0.35, 0.12); h(0.8, 200, 0.7, 900); }, bossDead: () => { h(1.3, 800, 0.9, 80); t(400, 1.2, 'sawtooth', 0.4, 32); A.notes([523, 659, 784, 1047, 1319, 1568], 0.3, 'square', 0.18, 0.1); },
        duck: () => [0, 0.17].forEach((x) => { t(620, 0.09, 'sawtooth', 0.35, 900, x); t(900, 0.09, 'sawtooth', 0.3, 500, x + 0.08); }), tick: () => t(900, 0.04, 'triangle', 0.3, 1200), carry: () => t(300, 0.25, 'triangle', 0.4, 640),
        job: () => (e.t === 'ask' ? (h(0.07, 200, 1), h(0.07, 200, 1, 200, 0.17), h(0.07, 200, 1, 200, 0.34)) : e.t === 'run' ? A.notes([1700, 2100, 1800, 2300], 0.06, 'sine', 0.3, 0.08) : e.t === 'hold' ? [0, 0.1, 0.23, 0.3].forEach((x) => t(rand(1500, 2300), 0.09, 'triangle', 0.3, 1400, x)) : A.notes([880, 660, 880], 0.1, 'square', 0.22, 0.1)),
        jobHit: () => t(500 + (e.k || 0) * 130, 0.14, 'square', 0.28, 700 + (e.k || 0) * 160), jobMiss: () => (e.t === 'ask' ? A.babble(150, 6) : (h(0.25, 3500, 0.7), t(100, 0.25, 'sawtooth', 0.4, 70))), jobFail: () => { h(0.7, 3200, 0.8, 300); t(200, 0.6, 'sawtooth', 0.35, 50); }, jobDone: () => { if (e.boss) { h(0.4, 4000, 0.7, 300); t(300, 0.5, 'sawtooth', 0.3, 40); } A.notes([659, 880, 1319], 0.16, 'square', 0.2, 0.08); }, lamp: () => t(1200, 0.05, 'sine', 0.22),
        mission: () => A.notes([440, 554], 0.12, 'triangle', 0.25, 0.1), missionDone: () => A.notes([523, 659, 784, 1047], 0.26, 'square', 0.2, 0.09), nightDone: () => A.notes([523, 659, 784, 1047, 784, 1047, 1319], 0.3, 'triangle', 0.4, 0.12),
        wake: () => { [0, 0.2, 0.4, 0.6, 0.8].forEach((x) => t(980, 0.14, 'square', 0.35, 980, x)); t(240, 0.8, 'sawtooth', 0.35, 520, 1); setTimeout(() => A.babble(130, 6), 1800); },
        stepD: () => h(0.07, 260, 0.3, 140), stepR: () => h(0.05, 420, 0.2, 240),
      }[e.type];
      if (fx) fx();
      pan = 0;
    },
    // dźwięki trwające: kroki, dzwonienie, chwiejący się wazon, serce przy pobudce, chrapanie
    world(s) {
      if (!ac || s.state !== 'play') return;
      const now = ac.currentTime, every = (k, sec) => { if (now - (last[k] || 0) < sec) return false; last[k] = now; return true; };
      for (const [k, e] of [['stepD', s.dave], ['stepR', s.mate]]) { const v = Math.hypot(e.vx, e.vz); if (v > 0.8 && every(k, 1.15 / v)) A.play({ type: k }); }
      pan = A.split ? 0.55 : 0;
      if (s.noisy.some((n) => n.on) && every('ring', 1.05)) ({
        phone: () => [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35].forEach((x, i) => A.tone(i % 2 ? 1250 : 1000, 0.05, 'square', 0.22, 1100, x)), radio: () => A.notes([523, 659, 523, 784], 0.13, 'sawtooth', 0.2, 0.22), siren: () => { A.tone(620, 0.5, 'sawtooth', 0.25, 1150); A.tone(1150, 0.5, 'sawtooth', 0.25, 620, 0.5); }, printer: () => { for (let i = 0; i < 6; i++) A.hiss(0.08, 1500, 0.5, 2400, i * 0.15); },
      }[s.night.noisy] || (() => A.notes([1000, 1250], 0.2, 'square', 0.25, 0.25)))();
      if (s.vases.some((v) => !v.broken && v.wob > 0.35) && every('vase', 0.16)) A.tone(rand(1500, 1900), 0.06, 'triangle', 0.22, 1400);
      if (s.job && s.job.t === 'hold' && every('plates', 0.2)) A.tone(rand(1900, 2600), 0.06, 'triangle', 0.13, 1800);
      if (s.job && s.job.t === 'ask' && every('knock', 2.6)) for (const x of [0, 0.15, 0.3]) A.hiss(0.07, 200, 0.7, 200, x);
      pan = 0;
      if (s.noise > 70 && every('heart', 0.95 - s.noise * 0.005)) { A.tone(62, 0.14, 'sine', 0.8, 45); A.tone(55, 0.14, 'sine', 0.6, 40, 0.17); }
      if (s.noise < 45 && every('snore', 4.2)) { A.hiss(1.2, 170, 0.32, 330); A.hiss(1.1, 480, 0.14, 230, 1.7); }
    },
    // sekwencja: kołysanka, która przyspiesza, gdy Dave jest bliski pobudki albo walczy z bossem
    music() {
      if (!ac) return;
      const spb = A.boss ? 0.15 : 0.24 - A.tension * 0.07;
      if (next < ac.currentTime) next = ac.currentTime + 0.05;
      while (next < ac.currentTime + 0.2) {
        const chords = A.boss ? [[45, 48, 52], [43, 46, 50], [41, 45, 48], [44, 47, 52]] : [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
        const c = chords[Math.floor(step / 16) % 4], at = next - ac.currentTime, f = (n) => 440 * Math.pow(2, (n + A.root - 69) / 12);
        const arp = [0, 1, 2, 1, 0, 2, 1, 2][step % 8];
        if (A.boss || step % 2 === 0) A.tone(f(c[arp] + 12), 0.25, A.boss ? 'square' : 'triangle', A.boss ? 0.11 : 0.28, f(c[arp] + 12), at, mus);
        if (step % 8 === 0) A.tone(f(c[0] - 12), 0.8, 'sine', 0.5, f(c[0] - 12), at, mus);
        if (step % 16 === 0) for (const n of c) A.tone(f(n), spb * 15, 'sine', 0.1, f(n), at, mus); // miękkie tło akordu
        if (!A.boss && Math.floor(step / 64) % 2 && step % 4 === 2) A.tone(f([76, 72, 74, 71, 72, 69, 67, 71][Math.floor(step / 4) % 8]), 0.5, 'sine', 0.2, undefined, at, mus); // melodia co drugą zwrotkę
        if (!A.boss && A.tension > 0.45 && step % 4 === 0) A.hiss(0.05, 5000, 0.2, 5000, at, mus);
        if (A.boss && step % 4 === 0) { A.tone(110, 0.13, 'sine', 0.8, 40, at, mus); if (step % 8 === 4) A.hiss(0.12, 1800, 0.5, 1800, at, mus); }
        if (A.boss && step % 2) A.hiss(0.04, 7000, 0.15, 7000, at, mus);
        next += spb; step++;
      }
    },
  });
})(window);
