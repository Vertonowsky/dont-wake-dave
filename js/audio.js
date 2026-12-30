// Dźwięki i muzyka generowane w locie (WebAudio), bez plików.
(function (g) {
  const DWD = g.DWD;
  let ac, sfx, mus, noiseBuf, next = 0, step = 0;
  const A = (DWD.audio = {
    vol: { sfx: 0.7, music: 0.4 }, tension: 0, boss: false,
    init() {
      if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
      const C = g.AudioContext || g.webkitAudioContext;
      if (!C) return;
      ac = new C(); sfx = ac.createGain(); mus = ac.createGain(); sfx.connect(ac.destination); mus.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      A.apply();
    },
    apply() { if (!ac) return; sfx.gain.value = A.vol.sfx * 0.5; mus.gain.value = A.vol.music * 0.28; },
    tone(f, t = 0.12, type = 'square', v = 0.3, to = f, at = 0, out = sfx) {
      if (!ac) return;
      const o = ac.createOscillator(), n = ac.createGain(), s = ac.currentTime + at;
      o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t);
      n.gain.setValueAtTime(v, s); n.gain.exponentialRampToValueAtTime(0.001, s + t);
      o.connect(n); n.connect(out); o.start(s); o.stop(s + t + 0.02);
    },
    hiss(t = 0.2, f = 1200, v = 0.4, to = f, at = 0, out = sfx) {
      if (!ac) return;
      const b = ac.createBufferSource(), q = ac.createBiquadFilter(), n = ac.createGain(), s = ac.currentTime + at;
      b.buffer = noiseBuf; b.loop = true; q.type = 'bandpass'; q.frequency.setValueAtTime(f, s); q.frequency.exponentialRampToValueAtTime(to, s + t);
      n.gain.setValueAtTime(v, s); n.gain.exponentialRampToValueAtTime(0.001, s + t);
      b.connect(q); q.connect(n); n.connect(out); b.start(s); b.stop(s + t + 0.02);
    },
    play(e) {
      const t = A.tone, h = A.hiss;
      const fx = {
        swing: () => h(0.12, 900, 0.25, 2400), hit: () => { t(180, 0.12, 'square', 0.3, 70); h(0.1, 500, 0.4); }, block: () => t(900, 0.09, 'triangle', 0.3, 500),
        kill: () => { t(500, 0.1, 'square', 0.2, 900); t(800, 0.14, 'square', 0.2, 1400, 0.08); }, smash: () => { h(0.35, 5000, 0.6, 2500); t(2200, 0.2, 'triangle', 0.2, 900); },
        fall: () => t(700, 0.5, 'sawtooth', 0.25, 60), zap: () => { t(120, 0.35, 'sawtooth', 0.4, 90); h(0.3, 3000, 0.3); }, hurt: () => t(300, 0.2, 'sawtooth', 0.3, 120),
        crystal: () => [660, 880, 1320].forEach((f, i) => t(f, 0.12, 'triangle', 0.3, f, i * 0.06)), pickup: () => t(500, 0.08, 'triangle', 0.25, 800), grab: () => t(320, 0.08, 'triangle', 0.3, 480), drop: () => t(300, 0.08, 'triangle', 0.25, 180),
        plank: () => { t(160, 0.1, 'square', 0.3, 110); h(0.08, 400, 0.4); }, give: () => [392, 523, 659, 784].forEach((f, i) => t(f, 0.16, 'square', 0.16, f, i * 0.07)), throw: () => h(0.25, 600, 0.25, 1600), dash: () => h(0.18, 500, 0.3, 2000),
        ring: () => [0, 0.12, 0.24, 0.36].forEach((x) => t(1250, 0.08, 'square', 0.2, 1100, x)), silence: () => t(600, 0.12, 'triangle', 0.3, 200), padOk: () => t(620, 0.14, 'triangle', 0.35, 930), padBad: () => t(160, 0.3, 'sawtooth', 0.3, 90),
        talk: () => [0, 0.1, 0.2, 0.32].forEach((x, i) => t(170 + (i % 2) * 50, 0.08, 'sawtooth', 0.2, 150, x)), pet: () => t(90, 0.5, 'sawtooth', 0.15, 110), animal: () => t(700, 0.3, 'sawtooth', 0.25, 350), spotted: () => [0, 0.14].forEach((x) => t(880, 0.1, 'square', 0.3, 990, x)),
        lull: () => t([392, 440, 330, 349][step % 4], 0.45, 'sine', 0.3), boom: () => { t(110, 0.3, 'square', 0.35, 40); h(0.25, 300, 0.5); }, shoot: () => t(400, 0.12, 'triangle', 0.15, 250), bossAtk: () => t(140, 0.2, 'sawtooth', 0.25, 220), splat: () => h(0.15, 700, 0.5, 250),
        dizzy: () => [900, 750, 620, 500].forEach((f, i) => t(f, 0.12, 'sine', 0.3, f * 0.9, i * 0.09)), phase: () => [130, 156, 185].forEach((f, i) => t(f, 0.4, 'sawtooth', 0.25, f, i * 0.12)), duck: () => [0, 0.15].forEach((x) => t(500, 0.12, 'sawtooth', 0.25, 380, x)), tick: () => t(1000, 0.03, 'square', 0.12), carry: () => t(300, 0.2, 'triangle', 0.3, 600),
        missionDone: () => [523, 659, 784, 1047].forEach((f, i) => t(f, 0.22, 'square', 0.16, f, i * 0.09)), nightDone: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => t(f, 0.26, 'triangle', 0.3, f, i * 0.12)), bossDead: () => { h(0.9, 800, 0.6, 100); t(400, 0.9, 'sawtooth', 0.3, 40); },
        wake: () => { [0, 0.2, 0.4, 0.6, 0.8].forEach((x) => t(980, 0.14, 'square', 0.3, 980, x)); t(240, 0.8, 'sawtooth', 0.25, 520, 1); },
      }[e.type];
      if (fx && ac) fx();
    },
    // prosta sekwencja: kołysanka, która przyspiesza, gdy Dave jest bliski pobudki albo walczy z bossem
    music() {
      if (!ac) return;
      const spb = A.boss ? 0.15 : 0.24 - A.tension * 0.07;
      if (next < ac.currentTime) next = ac.currentTime + 0.05;
      while (next < ac.currentTime + 0.2) {
        const chords = A.boss ? [[45, 48, 52], [43, 46, 50], [41, 45, 48], [44, 47, 52]] : [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
        const c = chords[Math.floor(step / 16) % 4], at = next - ac.currentTime, f = (n) => 440 * Math.pow(2, (n - 69) / 12);
        const arp = [0, 1, 2, 1, 0, 2, 1, 2][step % 8];
        if (A.boss || step % 2 === 0) A.tone(f(c[arp] + 12), 0.25, A.boss ? 'square' : 'triangle', A.boss ? 0.13 : 0.3, f(c[arp] + 12), at, mus);
        if (step % 8 === 0) A.tone(f(c[0] - 12), 0.6, 'sine', 0.55, f(c[0] - 12), at, mus);
        if (A.boss && step % 4 === 0) { A.tone(110, 0.12, 'sine', 0.8, 40, at, mus); if (step % 8 === 4) A.hiss(0.1, 1800, 0.4, 1800, at, mus); }
        if (!A.boss && step % 32 === 8) A.hiss(1.1, 180, 0.5, 320, at, mus); // chrapanie
        if (!A.boss && step % 32 === 20) A.hiss(0.9, 420, 0.25, 240, at, mus);
        next += spb; step++;
      }
    },
  });
})(window);
