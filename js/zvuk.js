// Zvuky webu. Nic se nestahuje: každý zvuk se skládá přímo v prohlížeči (Web Audio) ze šumu a tónů,
// takže nejsou potřeba žádné cizí nahrávky ani licence.
// Prohlížeče pustí zvuk až po první interakci (klik, klávesa, ťuknutí); do té doby se nic nehraje.
// Použití: zvuk.play("tick"), zvuk.on, zvuk.set(true/false), zvuk.onChange(fn), zvuk.allowMusic()
// Plus hudba na pozadí (viz „Hudba na pozadí“ níže), řídí ji stejný přepínač zvuku.
(() => {
  const KEY = "zvuk";
  let on = true;
  try {
    const v = localStorage.getItem(KEY) ?? localStorage.getItem("keys-sound"); // dřív jen pro klávesy
    on = v !== "off";
  } catch {}

  let ctx = null, out = null, wet = null, noiseBuf = null;
  const listeners = new Set();
  const last = {};

  function setup() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // kompresor hlídá, aby se víc zvuků naráz nepřebudilo
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.12;
    out = ctx.createGain();
    out.gain.value = 0.7;
    // limiter na konci: ani víc zvuků naráz (úder + akord + basy) výstup nepřebudí
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    out.connect(comp).connect(lim).connect(ctx.destination);
    // krátký dozvuk (impulz z doznívajícího šumu) pro „prostorové“ zvuky úvodu
    const len = Math.floor(ctx.sampleRate * 1.2);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    wet = ctx.createGain();
    wet.gain.value = 0.28;
    wet.connect(verb).connect(out);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    return ctx;
  }

  // Odemčení zvuku první interakcí
  const unlock = () => {
    if (!on) return;
    setup()?.resume?.().then(() => musicStart()).catch(() => {});
  };
  ["pointerdown", "keydown", "touchend"].forEach((t) => window.addEventListener(t, unlock, { capture: true, passive: true }));

  const ready = () => on && ctx && ctx.state === "running";

  // ---------- Stavební kameny ----------
  const rnd = (a, b) => a + Math.random() * (b - a);

  // obálka: rychlý náběh a exponenciální doznění
  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  // Stereo: pan je číslo (-1 vlevo … 1 vpravo) nebo [od, do] pro zvuk, který přeletí z jedné strany na druhou
  function panTo(t, pan, len, dest) {
    if (pan == null || !ctx.createStereoPanner) return dest;
    const p = ctx.createStereoPanner();
    const [a, b] = Array.isArray(pan) ? pan : [pan, pan];
    p.pan.setValueAtTime(a, t);
    if (b !== a) p.pan.linearRampToValueAtTime(b, t + len);
    p.connect(dest);
    return p;
  }

  // výstup zvuku: suchý signál + volitelně část do dozvuku
  function send(g, rev) {
    if (rev) { const r = ctx.createGain(); r.gain.value = rev; g.connect(r).connect(wet); }
  }

  function noise(t, { dur, type = "bandpass", f = 2000, q = 1, f2, peak = 0.3, attack = 0.001, rev = 0, dest = out, sweep, pan }) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const fl = ctx.createBiquadFilter();
    fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + (sweep ?? attack + dur));
    const g = ctx.createGain();
    env(g, t, peak, attack, dur);
    s.connect(fl).connect(g).connect(panTo(t, pan, attack + dur, dest));
    send(g, rev);
    s.start(t, Math.random() * 0.5);
    s.stop(t + attack + dur + 0.05);
  }

  function tone(t, { f, f2, dur, type = "sine", peak = 0.2, attack = 0.002, rev = 0, dest = out, sweep, pan, detune = 0, drive = 0 }) {
    const o = ctx.createOscillator();
    o.type = type;
    o.detune.value = detune;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + (sweep ?? attack + dur));
    const g = ctx.createGain();
    env(g, t, peak, attack, dur);
    let src = o;
    if (drive) { const w = ctx.createWaveShaper(); w.curve = shaper(drive); o.connect(w); src = w; }
    src.connect(g).connect(panTo(t, pan, attack + dur, dest));
    send(g, rev);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  // měkké zkreslení: basy pak znějí sytě i na malých reproduktorech
  const shapers = {};
  function shaper(k) {
    if (shapers[k]) return shapers[k];
    const c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); }
    return (shapers[k] = c);
  }

  // Zvonek (FM syntéza): nosný tón + neharmonický modulátor, který rychle odezní → kovový „ting“
  function bell(t, { f, dur = 1.2, peak = 0.08, pan, rev = 0.6, bright = 1.4 }) {
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    c.frequency.value = f;
    m.frequency.value = f * 2.76;
    mg.gain.setValueAtTime(f * bright, t);
    mg.gain.exponentialRampToValueAtTime(1, t + dur * 0.6);
    m.connect(mg).connect(c.frequency);
    env(g, t, peak, 0.003, dur);
    c.connect(g).connect(panTo(t, pan, dur, out));
    send(g, rev);
    [c, m].forEach((o) => { o.start(t); o.stop(t + dur + 0.1); });
  }

  // Pad: akord z rozladěných pil přes otevírající se filtr – teplá plocha pod efekty
  function pad(t, { freqs, dur = 2, attack = 0.3, peak = 0.06, cut = 600, cut2 = 2400, rev = 0.8, pan }) {
    const fl = ctx.createBiquadFilter();
    fl.type = "lowpass"; fl.Q.value = 0.8;
    fl.frequency.setValueAtTime(cut, t);
    fl.frequency.exponentialRampToValueAtTime(cut2, t + attack + dur * 0.5);
    const g = ctx.createGain();
    env(g, t, peak, attack, dur);
    fl.connect(g).connect(panTo(t, pan, attack + dur, out));
    send(g, rev);
    freqs.forEach((f, i) => [-8, 8].forEach((d) => {
      const o = ctx.createOscillator();
      o.type = "sawtooth"; o.frequency.value = f; o.detune.value = d + (i % 2 ? 3 : -3);
      const og = ctx.createGain(); og.gain.value = 1 / (freqs.length * 2);
      o.connect(og).connect(fl);
      o.start(t); o.stop(t + attack + dur + 0.1);
    }));
  }

  // Ladění intra: D dur s nónou, pentatonika pro jiskry
  const CHORD = [146.83, 220, 329.63, 369.99, 554.37];
  const CHORD_HI = [293.66, 440, 659.25, 739.99, 1108.73];
  const PENTA = [587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51, 1479.98, 1760, 1975.53, 2349.32];

  // ---------- Zvuky ----------
  const SOUNDS = {
    // Mechanická klávesa: ostré cvaknutí spínače + dutý „thock“ krytky. Puštění je kratší a světlejší.
    keyDown(t, { big = false } = {}) {
      const p = rnd(0.94, 1.06);
      noise(t, { dur: 0.012, f: 4200 * p, q: 1.4, peak: 0.55 });
      noise(t + 0.004, { dur: 0.05, f: (big ? 700 : 1100) * p, q: 2.5, peak: 0.32 });
      tone(t + 0.002, { f: (big ? 150 : 230) * p, f2: (big ? 80 : 120) * p, dur: big ? 0.09 : 0.06, peak: big ? 0.5 : 0.38 });
    },
    keyUp(t, { big = false } = {}) {
      const p = rnd(0.94, 1.06);
      noise(t, { dur: 0.01, f: 5200 * p, q: 1.6, peak: 0.28 });
      tone(t, { f: (big ? 260 : 380) * p, f2: (big ? 170 : 240) * p, dur: 0.035, peak: 0.16 });
    },
    // Jemné ťuknutí při najetí myší
    tick(t, { pitch = 1 } = {}) {
      noise(t, { dur: 0.008, type: "highpass", f: 5200 * pitch, q: 0.7, peak: 0.1 });
      tone(t, { f: 1900 * pitch, dur: 0.018, type: "triangle", peak: 0.025 });
    },
    // Kliknutí na tlačítko nebo odkaz
    tap(t) {
      tone(t, { f: 720, f2: 330, dur: 0.06, peak: 0.22 });
      noise(t, { dur: 0.01, f: 3000, q: 1, peak: 0.2 });
    },
    // Úspěch (zkopírovaný e-mail)
    chime(t) {
      [1318.5, 1975.5, 2637].forEach((f, i) => tone(t + i * 0.075, { f, dur: 0.5, type: "triangle", peak: 0.12, rev: 0.6 }));
    },
    soundOn(t) {
      tone(t, { f: 520, dur: 0.07, type: "triangle", peak: 0.18 });
      tone(t + 0.08, { f: 780, dur: 0.12, type: "triangle", peak: 0.18, rev: 0.4 });
    },
    // Objevení nadpisu sekce: tichý vzdušný nádech
    reveal(t) {
      noise(t, { dur: 0.3, type: "bandpass", f: 500, f2: 2400, q: 0.9, peak: 0.05, attack: 0.18, rev: 0.5 });
      tone(t + 0.05, { f: 196, dur: 0.45, type: "sine", peak: 0.035, attack: 0.15, rev: 0.6 });
    },

    // --- úvodní animace ---
    // Klik na „Vstoupit“: hluboký pokles basu, záblesk šumu a první akord se zvonkem
    enter(t) {
      tone(t, { f: 95, f2: 42, dur: 0.9, peak: 0.55, drive: 2 });
      noise(t, { dur: 0.25, type: "lowpass", f: 3000, f2: 400, peak: 0.25, rev: 0.6 });
      pad(t, { freqs: CHORD, dur: 1.4, attack: 0.04, peak: 0.07, cut: 2400, cut2: 500 });
      bell(t + 0.02, { f: 880, dur: 1.6, peak: 0.07 });
    },
    // počítadlo 000 → 100: tiché tóny stoupající po pentatonice
    count(t, { p = 0 } = {}) {
      bell(t, { f: PENTA[Math.min(PENTA.length - 1, Math.floor(p * 8))], dur: 0.25, peak: 0.025, rev: 0.3, bright: 0.6, pan: p * 1.2 - 0.6 });
    },
    // Přílet loga: stoupající „riser“ (šum + dvě rozladěné pily), zrychlující tikání
    // a v půlce přelet, který projede zleva doprava
    whoosh(t, { dur = 1.9 } = {}) {
      noise(t, { dur: 0.12, type: "bandpass", f: 200, f2: 3200, sweep: dur, q: 1.1, peak: 0.2, attack: dur * 0.92, rev: 0.4, pan: [-0.5, 0.5] });
      [-12, 12].forEach((d, i) => tone(t, { f: 98, f2: 196, sweep: dur, dur: 0.08, type: "sawtooth", detune: d, peak: 0.05, attack: dur * 0.95, pan: i ? 0.4 : -0.4 }));
      tone(t, { f: 49, f2: 98, sweep: dur, dur: 0.1, peak: 0.18, attack: dur * 0.9, drive: 1.5 });
      const n = 14;
      for (let i = 1; i < n; i++) {
        const at = t + dur * Math.pow(i / n, 0.55);
        noise(at, { dur: 0.015, type: "highpass", f: 3500 + i * 250, peak: 0.02 + i * 0.004, pan: i % 2 ? -0.35 : 0.35 });
      }
      noise(t + dur * 0.42, { dur: 0.5, type: "bandpass", f: 1500, f2: 350, q: 1.4, peak: 0.16, attack: 0.18, pan: [-0.9, 0.9], rev: 0.3 });
    },
    // Dosednutí loga: sytý basový úder, prásknutí, akord a dlouhý dozvuk
    impact(t) {
      tone(t, { f: 120, f2: 30, dur: 0.95, peak: 0.75, drive: 3, sweep: 0.5 });
      noise(t, { dur: 0.07, type: "highpass", f: 900, peak: 0.45, rev: 0.7 });
      noise(t, { dur: 0.45, type: "lowpass", f: 2200, f2: 180, peak: 0.3, rev: 0.6 });
      pad(t, { freqs: CHORD, dur: 1.1, attack: 0.006, peak: 0.1, cut: 3200, cut2: 420, rev: 1 });
    },
    // Otočka loga: přelet zleva doprava a dva skleněné tóny na konci
    flip(t) {
      noise(t, { dur: 0.12, type: "bandpass", f: 500, f2: 5200, sweep: 0.34, q: 4, peak: 0.2, attack: 0.24, pan: [-0.9, 0.9] });
      bell(t + 0.33, { f: 1760, dur: 1.1, peak: 0.07, pan: 0.35 });
      bell(t + 0.37, { f: 2637, dur: 0.9, peak: 0.04, pan: -0.35 });
    },
    // Glitch: digitální koktání náhodně vlevo/vpravo a na konci „zastavení pásky“
    glitch(t) {
      const notes = [220, 330, 440, 660, 880, 1320];
      for (let i = 0; i < 8; i++) {
        const at = t + i * 0.036, pan = rnd(-0.9, 0.9);
        tone(at, { f: notes[(Math.random() * notes.length) | 0], dur: 0.026, type: "square", peak: rnd(0.035, 0.06), pan });
        if (i % 2) noise(at, { dur: 0.022, type: "bandpass", f: rnd(2000, 7000), q: 6, peak: 0.1, pan: -pan });
      }
      tone(t + 0.29, { f: 420, f2: 35, sweep: 0.16, dur: 0.16, type: "sawtooth", peak: 0.07, drive: 2 });
    },
    // Logo odletí do hlavičky (vlevo nahoře): nasátí, které odjede doleva, a jemné cvaknutí na místě
    land(t) {
      noise(t, { dur: 0.06, type: "bandpass", f: 400, f2: 3500, sweep: 0.6, q: 1.6, peak: 0.13, attack: 0.6, pan: [0, -0.75] });
      tone(t + 0.1, { f: 660, f2: 1320, sweep: 0.55, dur: 0.06, peak: 0.03, attack: 0.5, pan: [0, -0.75] });
      noise(t + 0.7, { dur: 0.012, type: "highpass", f: 4000, peak: 0.12, pan: -0.75 });
      bell(t + 0.7, { f: 1174.66, dur: 0.9, peak: 0.05, pan: -0.75 });
    },
    // Rozpad na pixely: jiskry po pentatonice rozházené do stran a teplý závěrečný akord
    sparkle(t, { dur = 0.8 } = {}) {
      for (let i = 0; i < 18; i++) {
        const at = t + (i / 18) * dur + rnd(0, 0.025);
        const f = PENTA[PENTA.length - 1 - Math.floor((i / 18) * 6) - ((Math.random() * 4) | 0)];
        bell(at, { f, dur: 0.5, peak: 0.035 * (1 - i / 30), pan: rnd(-0.95, 0.95), rev: 0.8, bright: 0.9 });
      }
      pad(t + 0.15, { freqs: CHORD_HI, dur: 2.6, attack: 0.5, peak: 0.05, cut: 700, cut2: 2600, rev: 1 });
      tone(t + 0.15, { f: 73.42, dur: 2.2, peak: 0.12, attack: 0.4 });
    },
  };

  // ---------- Hudba na pozadí ----------
  // Vlastní skladba skládaná za běhu: klidný elektronický groove v D dur (stejné ladění jako úvod).
  // Akordy: Dmaj9 → Bm9 → Gmaj9 → Asus, basa, jemné bicí a melodie z pentatoniky s ozvěnou;
  // melodie se pokaždé poskládá trochu jinak. Hraje jen se zapnutým zvukem a jen na viditelné kartě.
  const M = { bus: null, echo: null, timer: 0, step: 0, next: 0, mi: 4, allowed: !document.documentElement.classList.contains("intro-on") };
  const BPM = 88, S = 60 / BPM / 4; // délka šestnáctinové noty
  const PROG = [
    { b: 73.42, c: [185, 220, 277.18, 329.63] },
    { b: 61.74, c: [185, 220, 277.18, 293.66] },
    { b: 49.0, c: [185, 220, 246.94, 293.66] },
    { b: 55.0, c: [164.81, 220, 246.94, 277.18] },
  ];
  const MEL = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880];

  function mBus() {
    if (M.bus) return;
    M.bus = ctx.createGain();
    M.bus.gain.value = 0.0001;
    M.bus.connect(out);
    const rs = ctx.createGain(); rs.gain.value = 0.35; M.bus.connect(rs).connect(wet);
    // ozvěna na tečkovanou osminu, každé opakování tmavší
    const d = ctx.createDelay(1); d.delayTime.value = S * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.4;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2000;
    M.echo = ctx.createGain(); M.echo.gain.value = 0.55;
    M.echo.connect(d); d.connect(lp).connect(fb).connect(d); lp.connect(M.bus);
  }

  function mPad(t, freqs, dur) {
    const fl = ctx.createBiquadFilter();
    fl.type = "lowpass"; fl.Q.value = 0.5;
    fl.frequency.setValueAtTime(450, t);
    fl.frequency.linearRampToValueAtTime(1300, t + dur * 0.5);
    fl.frequency.linearRampToValueAtTime(550, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 1.4);
    g.gain.setValueAtTime(0.05, t + dur - 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.8);
    fl.connect(g).connect(M.bus);
    freqs.forEach((f, i) => [-7, 7].forEach((dt) => {
      const o = ctx.createOscillator();
      o.type = i % 2 ? "triangle" : "sawtooth";
      o.frequency.value = f; o.detune.value = dt;
      const og = ctx.createGain(); og.gain.value = 1 / (freqs.length * 2);
      o.connect(og).connect(fl);
      o.start(t); o.stop(t + dur + 0.9);
    }));
  }
  function mBass(t, f, dur, v = 1) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator();
    o.type = "triangle"; o.frequency.value = f; o2.frequency.value = f;
    const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 320;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.15 * v, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); o2.connect(fl); fl.connect(g).connect(M.bus);
    [o, o2].forEach((x) => { x.start(t); x.stop(t + dur + 0.05); });
  }
  function mKick(t, v = 1) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(115, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    const g = ctx.createGain();
    env(g, t, 0.3 * v, 0.003, 0.3);
    o.connect(g).connect(M.bus);
    o.start(t); o.stop(t + 0.4);
  }
  function mPluck(t, f, v) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator();
    o.type = "triangle"; o.frequency.value = f;
    o2.frequency.value = f * 2; o2.detune.value = 4;
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    const fl = ctx.createBiquadFilter(); fl.type = "lowpass";
    fl.frequency.setValueAtTime(3200, t);
    fl.frequency.exponentialRampToValueAtTime(500, t + 0.35);
    const g = ctx.createGain();
    env(g, t, 0.05 * v, 0.004, 0.7);
    o.connect(fl); o2.connect(g2).connect(fl);
    fl.connect(g).connect(panTo(t, rnd(-0.5, 0.5), 0.8, M.bus));
    g.connect(M.echo);
    [o, o2].forEach((x) => { x.start(t); x.stop(t + 0.8); });
  }

  function mStep(t, s) {
    const bar = Math.floor(s / 16), pos = s % 16;
    const ch = PROG[Math.floor(bar / 2) % PROG.length];
    const start = bar < 4;                    // první 4 takty jen plocha a melodie
    const drums = !start && (bar % 32) < 28;  // před koncem každé smyčky na chvíli bez bicích
    if (s % 32 === 0) mPad(t, ch.c, S * 32);
    if (!start) {
      if (pos === 0) mBass(t, ch.b, S * 7);
      if (pos === 10) mBass(t, ch.b, S * 3, 0.8);
      if (pos === 14 && Math.random() < 0.5) mBass(t, ch.b * 2, S * 2, 0.6);
    }
    if (drums) {
      if (pos === 0) mKick(t);
      if (pos === 10) mKick(t, 0.75);
      if (pos === 4 || pos === 12) {
        noise(t, { dur: 0.11, f: 1900, q: 0.8, peak: 0.07, dest: M.bus });
        tone(t, { f: 210, f2: 150, dur: 0.07, type: "triangle", peak: 0.05, dest: M.bus });
      }
      if (pos % 2 === 0) noise(t, { dur: 0.03, type: "highpass", f: 7500, q: 0.7, peak: pos % 4 ? 0.025 : 0.04, dest: M.bus, pan: 0.25 });
      else if (Math.random() < 0.25) noise(t, { dur: 0.02, type: "highpass", f: 8500, q: 0.7, peak: 0.015, dest: M.bus, pan: 0.25 });
    }
    if (pos % 2 === 0 && Math.random() < (start ? 0.18 : 0.3)) {
      M.mi = Math.max(0, Math.min(MEL.length - 1, M.mi + [-2, -1, 1, 2][(Math.random() * 4) | 0]));
      mPluck(t, MEL[M.mi], rnd(0.6, 1));
    }
  }
  function mTick() {
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    if (M.next < now) M.next = now + 0.05;
    while (M.next < now + 0.25) {
      const swing = M.step % 2 ? S * 0.14 : 0;
      try { mStep(M.next + swing, M.step); } catch (e) { console.warn("hudba", e); }
      M.step++;
      M.next += S;
    }
  }
  function musicStart() {
    if (!M.allowed || !on || !ctx || ctx.state !== "running" || M.timer || document.hidden) return;
    mBus();
    M.bus.gain.cancelScheduledValues(ctx.currentTime);
    M.bus.gain.setTargetAtTime(0.55, ctx.currentTime, 1.2);
    M.timer = setInterval(mTick, 50);
    mTick();
  }
  function musicStop() {
    if (!M.timer) return;
    clearInterval(M.timer);
    M.timer = 0;
    M.bus?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25);
  }
  document.addEventListener("visibilitychange", () => (document.hidden ? musicStop() : musicStart()));

  function play(name, opts) {
    if (!ready()) return;
    const fn = SOUNDS[name];
    if (!fn) return;
    // stejný zvuk nejvýš jednou za 25 ms (rychlé přejetí myší přes víc prvků)
    const now = ctx.currentTime;
    if (last[name] && now - last[name] < 0.025) return;
    last[name] = now;
    try { fn(now + 0.005, opts); } catch (e) { console.warn("zvuk", name, e); }
  }

  // remember = false: jen pro tuto návštěvu (např. „bez zvuku“ v úvodu), uložená volba se nemění
  // quiet = true: bez potvrzovacího pípnutí (intro má vlastní zvuk). Vrací Promise, která se splní, až zvuk opravdu běží.
  function set(v, remember = true, quiet = false) {
    on = !!v;
    if (remember) try { localStorage.setItem(KEY, on ? "on" : "off"); } catch {}
    let p = Promise.resolve();
    if (on) { p = (setup()?.resume?.() ?? Promise.resolve()).then(() => { if (!quiet) play("soundOn"); musicStart(); }).catch(() => {}); }
    else { musicStop(); if (ctx) setTimeout(() => { if (!on) ctx.suspend(); }, 400); }
    listeners.forEach((fn) => fn(on));
    return p;
  }

  window.zvuk = {
    get on() { return on; },
    get ready() { return ready(); },
    play, set,
    toggle: () => set(!on),
    unlock,
    // Zkusí zvuk připravit hned (pro úvod); vrací true, pokud ho prohlížeč pustí i bez interakce
    tryStart() {
      if (!on || !setup()) return false;
      if (ctx.state !== "running") ctx.resume().catch(() => {});
      return ctx.state === "running";
    },
    onChange(fn) { listeners.add(fn); },
    // hudba se pustí až po úvodu (intro.js to zavolá na konci)
    allowMusic() { M.allowed = true; musicStart(); },
  };
})();
