// Zvuky webu. Nic se nestahuje: každý zvuk se skládá přímo v prohlížeči (Web Audio) ze šumu a tónů,
// takže nejsou potřeba žádné cizí nahrávky ani licence.
// Prohlížeče pustí zvuk až po první interakci (klik, klávesa, ťuknutí); do té doby se nic nehraje.
// Použití: zvuk.play("tick"), zvuk.on, zvuk.set(true/false), zvuk.onChange(fn), zvuk.allowMusic()
// Plus hudba na pozadí (viz „Hudba na pozadí“ níže) s vlastním vypínačem zvuk.setMusic().
(() => {
  const KEY = "zvuk";
  let on = true;
  try {
    const v = localStorage.getItem(KEY) ?? localStorage.getItem("keys-sound"); // dřív jen pro klávesy
    on = v !== "off";
  } catch {}

  // hudba má vlastní vypínač (tlačítko s vlnkou v hlavičce); „on“ platí jen pro ostatní zvuky webu
  let mOn = true;
  try { mOn = localStorage.getItem("hudba-zap") !== "off"; } catch {}
  const mListeners = new Set();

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
    if (!on && !mOn) return;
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
    s.loop = true; // delší šumy (vítr, náběhy) než 1 s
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
  // 10 vlastních skladeb ve stylu tmavého ambientního trapu se syntetickým vokálem. Žádné nahrávky: všechno se
  // skládá a syntetizuje za běhu. Každá skladba je celá písnička (intro, sloka, refrén, zlom, refrén, outro;
  // zhruba 2 minuty), pak jede znovu. Melodie i vokál jsou pro každou skladbu pevně složené (stejné semínko),
  // takže se dají poznat. Hraje jen se zapnutým zvukem a na viditelné kartě.
  // Výběr skladby: zvuk.setTrack(i), uloží se do localStorage „hudba“.
  const M = { bus: null, voice: null, duck: null, flt: null, echo: null, delay: null, timer: 0, step: 0, next: 0, track: 0, lastLp: 20000, allowed: !document.documentElement.classList.contains("intro-on") };
  try { const v = parseInt(new URLSearchParams(location.search).get("hudba"), 10); if (v >= 0) M.track = v; } catch {} // výchozí 0 = „Noc“

  function mBus() {
    if (M.bus) return;
    M.bus = ctx.createGain();
    M.bus.gain.value = 0.0001;
    M.bus.connect(out);
    M.an = ctx.createAnalyser(); M.an.fftSize = 512; M.bus.connect(M.an); // pro vlnku v hlavičce
    const rs = ctx.createGain(); rs.gain.value = 0.4; M.bus.connect(rs).connect(wet);
    // ozvěna, každé opakování tmavší (čas se nastaví podle tempa skladby)
    M.delay = ctx.createDelay(2);
    const fb = ctx.createGain(); fb.gain.value = 0.42;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800;
    M.echo = ctx.createGain(); M.echo.gain.value = 0.5;
    M.echo.connect(M.delay); M.delay.connect(lp).connect(fb).connect(M.delay); lp.connect(M.bus);
  }
  const V = () => M.voice; // bicí a basa
  const D = () => M.duck;  // plochy, akordy, melodie a vokál: na chvilku uhnou kopáku (sidechain)

  // --- bicí ---
  function mKick(t, v = 1) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(155, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    env(g, t, 0.36 * v, 0.002, 0.2);
    o.connect(g).connect(V());
    o.start(t); o.stop(t + 0.3);
    noise(t, { dur: 0.006, type: "highpass", f: 3000, peak: 0.07 * v, dest: V() });
    const dk = D().gain;
    dk.cancelScheduledValues(t);
    dk.setValueAtTime(0.4, t);
    dk.setTargetAtTime(1, t + 0.02, 0.09);
  }
  // 808: sinus s měkkým zkreslením, dlouhé doznění, volitelně sklouznutí z jiného tónu
  function m808(t, f, dur, v = 1, from = 0) {
    const o = ctx.createOscillator(), w = ctx.createWaveShaper(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    o.frequency.setValueAtTime(from || f, t);
    if (from) o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    w.curve = shaper(3.4);
    fl.type = "lowpass"; fl.frequency.value = 2200;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.21 * v, t + 0.006);
    g.gain.setTargetAtTime(0.14 * v, t + 0.04, 0.35);
    g.gain.setTargetAtTime(0.0001, t + Math.max(0.05, dur - 0.06), 0.05);
    o.connect(w).connect(fl).connect(g).connect(V());
    o.start(t); o.stop(t + dur + 0.4);
  }
  // tlesknutí (tři rychlé záblesky šumu + dozvuk), volitelně s tělem snaru
  function mClap(t, v = 1, snare = 0.5) {
    [0, 0.01, 0.021].forEach((d, i) => noise(t + d, { dur: i === 2 ? 0.14 : 0.01, f: 1250, q: 1.3, peak: 0.11 * v, dest: V(), rev: i === 2 ? 0.7 : 0 }));
    if (snare) {
      noise(t, { dur: 0.12, type: "highpass", f: 2500, peak: 0.045 * v * snare, dest: V() });
      tone(t, { f: 200, f2: 150, dur: 0.06, type: "triangle", peak: 0.06 * v * snare, dest: V() });
    }
  }
  const mHat = (t, v = 1, open = false) => noise(t, { dur: open ? 0.24 : 0.034, type: "highpass", f: 7000, q: 0.8, peak: 0.24 * v, dest: V(), pan: 0.2 });
  const mRim = (t, v = 1) => { noise(t, { dur: 0.025, f: 1800, q: 6, peak: 0.08 * v, dest: V(), pan: -0.3 }); tone(t, { f: 820, dur: 0.03, type: "triangle", peak: 0.03 * v, dest: V(), pan: -0.3 }); };
  const mShaker = (t, v = 1) => noise(t, { dur: 0.04, type: "highpass", f: 6500, attack: 0.02, peak: 0.03 * v, dest: V(), pan: -0.4 });

  // --- plochy a melodické nástroje ---
  function mPad(t, freqs, dur, { peak = 0.035, types = ["sawtooth"], lo = 400, hi = 1300, attack = 1.5, rel = 0.8, det = [-9, 0, 9] } = {}) {
    const fl = ctx.createBiquadFilter();
    fl.type = "lowpass"; fl.Q.value = 0.5;
    fl.frequency.setValueAtTime(lo, t);
    fl.frequency.linearRampToValueAtTime(hi, t + dur * 0.5);
    fl.frequency.linearRampToValueAtTime(lo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + Math.max(attack, dur - rel));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + rel);
    fl.connect(g).connect(D());
    const n = freqs.length * det.length;
    freqs.forEach((f, i) => det.forEach((dt) => {
      const o = ctx.createOscillator();
      o.type = types[i % types.length]; o.frequency.value = f; o.detune.value = dt;
      const og = ctx.createGain(); og.gain.value = 1 / n;
      o.connect(og).connect(fl);
      o.start(t); o.stop(t + dur + rel + 0.1);
    }));
  }
  function mPluck(t, f, v, { decay = 0.6, bright = 2600, type = "triangle", echo = true, pan = 0.4 } = {}) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    o2.frequency.value = f * 2; o2.detune.value = 4; g2.gain.value = 0.25;
    fl.type = "lowpass";
    fl.frequency.setValueAtTime(bright, t);
    fl.frequency.exponentialRampToValueAtTime(450, t + 0.35);
    env(g, t, 0.055 * v, 0.004, decay);
    o.connect(fl); o2.connect(g2).connect(fl);
    fl.connect(g).connect(panTo(t, rnd(-pan, pan), decay + 0.1, D()));
    if (echo) g.connect(M.echo);
    [o, o2].forEach((x) => { x.start(t); x.stop(t + decay + 0.1); });
  }
  // elektrické piano: sinus + krátký kovový „tine“ (FM)
  function mKeys(t, freqs, dur, v = 1) {
    freqs.forEach((f, i) => {
      const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
      c.frequency.value = f; m.frequency.value = f * 14;
      mg.gain.setValueAtTime(f * 0.9, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.25);
      m.connect(mg).connect(c.frequency);
      const at = t + i * 0.014;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.03 * v, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.012 * v, at + 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      c.connect(g).connect(panTo(at, (i / (freqs.length - 1 || 1) - 0.5) * 0.6, dur, D()));
      g.connect(M.echo);
      [c, m].forEach((x) => { x.start(at); x.stop(at + dur + 0.05); });
    });
  }
  // zvonek (FM), s ozvěnou
  function mBell(t, f, v = 1, dur = 2.4, bright = 0.6, ratio = 3.5) {
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    c.frequency.value = f; m.frequency.value = f * ratio;
    mg.gain.setValueAtTime(f * bright, t); mg.gain.exponentialRampToValueAtTime(1, t + dur * 0.5);
    m.connect(mg).connect(c.frequency);
    env(g, t, 0.04 * v, 0.004, dur);
    c.connect(g).connect(panTo(t, rnd(-0.6, 0.6), dur, D()));
    g.connect(M.echo);
    [c, m].forEach((x) => { x.start(t); x.stop(t + dur + 0.1); });
  }
  // flétna: sinus s vibratem a nádechem
  function mFlute(t, f, dur, v = 1) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), vib = ctx.createOscillator(), vg = ctx.createGain(), g2 = ctx.createGain(), g = ctx.createGain();
    o.frequency.value = f; o2.type = "triangle"; o2.frequency.value = f * 2; g2.gain.value = 0.15;
    vib.frequency.value = 4.8;
    vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.01, t + 0.3);
    vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05 * v, t + 0.07);
    g.gain.setValueAtTime(0.045 * v, t + Math.max(0.08, dur - 0.05));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.15);
    o.connect(g); o2.connect(g2).connect(g);
    g.connect(panTo(t, rnd(-0.3, 0.3), dur, D()));
    g.connect(M.echo);
    noise(t, { dur: 0.08, f: Math.min(9000, f * 2.5), q: 2, peak: 0.012 * v, attack: 0.03, dest: D() });
    [o, o2, vib].forEach((x) => { x.start(t); x.stop(t + dur + 0.25); });
  }
  // Vokál: zdroj jako hlasivky (pily s vibratem) přes tři formantové filtry samohlásky; samohláska se může
  // během tónu přelít do jiné (např. „o“ → „a“). Na začátku krátký nádech.
  const VOW = { a: [800, 1150, 2900], o: [450, 800, 2830], e: [400, 1700, 2600], i: [300, 2200, 3000], u: [325, 700, 2530] };
  function mVox(t, f, dur, { vowel = "a", to, v = 1, glide = 0, pan = 0, shift = 1.12, peak = 0.05, echo = true, breath = 1 } = {}) {
    const src = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain(), g = ctx.createGain();
    vib.frequency.value = 5.2;
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(f * 0.013, t + Math.min(0.4, dur * 0.6));
    vib.connect(vg);
    [[0, 0.5], [7, 0.3], [-6, 0.3]].forEach(([dt, lv]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = "sawtooth"; o.detune.value = dt;
      o.frequency.setValueAtTime(glide ? f * glide : f, t);
      if (glide) o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
      vg.connect(o.frequency);
      og.gain.value = lv;
      o.connect(og).connect(src);
      o.start(t); o.stop(t + dur + 0.3);
    });
    vib.start(t); vib.stop(t + dur + 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak * v, t + 0.03);
    g.gain.setValueAtTime(peak * v, t + Math.max(0.04, dur - 0.06));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.14);
    const A = VOW[vowel], B = VOW[to || vowel];
    [[1, 7], [0.5, 10], [0.25, 13]].forEach(([amp, q], k) => {
      const bp = ctx.createBiquadFilter(), ag = ctx.createGain();
      bp.type = "bandpass"; bp.Q.value = q;
      bp.frequency.setValueAtTime(A[k] * shift, t);
      if (to) bp.frequency.linearRampToValueAtTime(B[k] * shift, t + dur * 0.7);
      ag.gain.value = amp * 3.2;
      src.connect(bp).connect(ag).connect(g);
    });
    if (breath) noise(t, { dur: 0.05, f: 2600, q: 0.8, peak: 0.018 * v * breath, attack: 0.012, dest: D() });
    g.connect(panTo(t, pan, dur, D()));
    if (echo) g.connect(M.echo);
  }

  // --- efekty přechodů ---
  const fxRiser = (t, len) => {
    noise(t, { dur: 0.06, type: "bandpass", f: 300, f2: 6000, sweep: len, q: 1.2, peak: 0.07, attack: len, dest: V(), pan: [-0.6, 0.6] });
    tone(t, { f: 110, f2: 440, sweep: len, dur: 0.05, type: "sawtooth", peak: 0.015, attack: len, dest: D() });
  };
  const fxImpact = (t) => {
    tone(t, { f: 90, f2: 30, dur: 1.6, peak: 0.28, drive: 2, dest: V() });
    noise(t, { dur: 1.8, type: "lowpass", f: 4000, f2: 300, peak: 0.06, dest: V(), rev: 0.8 });
  };
  const fxDown = (t, len) => noise(t, { dur: len, type: "bandpass", f: 4000, f2: 200, sweep: len, q: 1, peak: 0.05, attack: 0.01, dest: V() });
  const fxSwell = (t, len) => noise(t, { dur: 0.04, type: "highpass", f: 2500, peak: 0.045, attack: len, dest: V(), pan: [0.6, -0.6] });

  // --- vzory hi-hatů (lvl 1 = zlom: jen tiše, 2 = sloka, 3 = refrén: víc rollů a otevřených) ---
  // Hi-haty v plném tempu: osminy a k tomu rychlé trioly; lvl 2 = sloka, 3 = refrén (víc triol a otevřených)
  const trip = (t, S, v, n = 3) => { for (let k = 0; k < n; k++) mHat(t + k * S * 2 / n, v * (0.55 + 0.45 * k / n)); };
  const HATS = {
    // osminy, náhodné trioly, na konci fráze roll
    roll(t, pos, bar, S, fill, lvl) {
      if (pos % 2) return;
      if (fill && pos >= 12) return trip(t, S, 0.9, pos === 14 ? 4 : 3);
      if (Math.random() < (lvl > 2 ? 0.3 : 0.18)) trip(t, S, pos % 4 ? 0.75 : 1);
      else mHat(t, pos % 4 ? 0.75 : 1);
      if (lvl > 2 && pos === 6 && bar % 2) mHat(t + S, 0.6, true);
    },
    // drill: trioly přes celé doby, občas vynechaná
    triplet(t, pos, bar, S, fill, lvl) {
      if (pos % 4) return;
      for (let i = 0; i < 3; i++) {
        const at = t + i * S * 4 / 3;
        if (fill && pos === 12 && i === 2) trip(at, S * 2 / 3, 0.8, 4);
        else if (i !== 1 || Math.random() < 0.85) mHat(at, i ? 0.7 : 1);
      }
    },
    // šestnáctiny s přízvuky, které poskakují
    bounce(t, pos, bar, S, fill, lvl) {
      const acc = [1, 0.4, 0.65, 0.4, 0.9, 0.45, 0.65, 0.85][pos % 8];
      if (fill && pos >= 12) return trip(t, S / 2, acc, 2);
      if (pos % 2 && Math.random() < 0.25) return;
      mHat(t, acc * 0.9);
    },
    // osminy, přízvuk na dobách, otevřený hi-hat na konci taktu
    open(t, pos, bar, S, fill, lvl) {
      if (pos % 2) return;
      if (fill && pos >= 12) return trip(t, S, 0.85, 3);
      mHat(t, pos % 4 ? 0.65 : 1, lvl > 2 && pos === 14);
      if (lvl > 2 && pos % 8 === 6 && Math.random() < 0.4) trip(t, S, 0.6);
    },
  };
  // --- doprovodné akordy ---
  const CHORDS = {
    keys(t, s, pos, S, c, v) {
      if (s % 32 === 0) mKeys(t, c.map((f) => f * 2), S * 26, 0.75 * v);
      if (pos === 10 && Math.random() < 0.35) mKeys(t, c.slice(1).map((f) => f * 2), S * 5, 0.4 * v);
    },
    arp(t, s, pos, S, c, v) {
      if (pos % 2) return;
      const n = [0, 2, 1, 3, 2, 1, 3, 2][(s / 2) % 8 | 0];
      mPluck(t, c[n] * 2, 0.42 * v, { decay: 0.4, bright: 1800, echo: pos % 4 === 0 });
    },
    stab(t, s, pos, S, c, v) {
      if (pos === 0 || pos === 10 || (pos === 6 && s % 32 >= 16)) mPad(t, c.map((f) => f * 2), S * 2, { peak: 0.028 * v, lo: 2200, hi: 1400, attack: 0.01, rel: 0.15, types: ["sawtooth", "square"] });
    },
    glass(t, s, pos, S, c, v) {
      if (pos === 0 || pos === 6 || pos === 12) mBell(t, c[(pos / 6) | 0] * 4, 0.3 * v, 1.6, 0.4);
    },
  };
  // --- melodický nástroj skladby ---
  const LEADS = {
    bell: (t, f, d, v) => mBell(t, f, v, Math.max(1.2, d * 1.5)),
    glass: (t, f, d, v) => mBell(t, f * 2, v * 0.7, 1.4, 1.2, 4.2),
    pluck: (t, f, d, v) => mPluck(t, f, v, { decay: Math.min(1, d + 0.2) }),
    flute: (t, f, d, v) => mFlute(t, f, d, v),
    keys: (t, f, d, v) => mKeys(t, [f], Math.max(0.8, d * 1.4), v * 1.4),
  };

  // --- hudební teorie ---
  const hz = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI číslo → Hz
  const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], phryg: [0, 1, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11], dorian: [0, 2, 3, 5, 7, 9, 10] };
  // stupeň stupnice → MIDI (stupně mohou přetéct do vyšší/nižší oktávy)
  const sn = (tr, d, oct = 0) => tr.root + 12 * (Math.floor(d / 7) + oct) + SCALES[tr.scale][((d % 7) + 7) % 7];
  const chordOf = (tr, d) => [0, 2, 4, 6].map((i) => hz(sn(tr, d + i)));
  const bassOf = (tr, d) => { let m = sn(tr, d); while (m > 41) m -= 12; while (m < 29) m += 12; return hz(m); };
  const seeded = (x) => () => ((x = (x * 16807) % 2147483647) / 2147483647);

  // Složení melodie a vokálu (jednou pro každou skladbu, ze semínka): fráze na 2 takty, otázka a odpověď.
  // Stupně jsou vztažené ke kořeni akordu, takže melodie jde s harmonií; na silných dobách jsou akordové tóny.
  function compose(tr) {
    if (tr.leadA) return;
    const r = seeded(tr.seed), pick = (a) => a[(r() * a.length) | 0];
    const LR = [[0, 3, 6, 8, 12, 14, 16, 19, 22, 24, 28], [0, 2, 6, 10, 12, 16, 18, 22, 26], [0, 4, 6, 10, 14, 16, 20, 22, 24, 28, 30], [2, 4, 8, 11, 14, 18, 20, 24, 27, 30], [0, 6, 12, 14, 16, 22, 26, 28], [0, 3, 6, 10, 16, 19, 22, 26, 28]];
    const VR = [[0, 6, 12, 16, 22, 28], [2, 8, 14, 18, 24], [0, 10, 16, 20, 26], [0, 3, 8, 16, 19, 24], [0, 4, 12, 16, 20, 28], [4, 10, 16, 22, 26]];
    const line = (rh, top, cap, chordy) => {
      let d = pick([0, 2, 4]);
      return rh.map((st, i) => {
        if (i) {
          d = Math.max(-2, Math.min(top, d + pick([-2, -1, 1, 2, -3, 3, 1, -1])));
          if (chordy || st % 8 === 0) d = Math.round(d / 2) * 2;
        }
        return [st, d, Math.min(cap, (rh[i + 1] ?? 32) - st)];
      });
    };
    tr.leadA = line(pick(LR), 8, 6);
    tr.leadB = tr.leadA.map((n, i, a) => (i < a.length - 3 ? n : [n[0], i === a.length - 1 ? 0 : n[1] + pick([-2, -1, 1, 2]), n[2]]));
    tr.voxA = line(pick(VR), 6, 10, true).map((n, i) => [...n, tr.vowels[i % tr.vowels.length]]);
    tr.voxB = tr.voxA.map((n, i, a) => (i < a.length - 2 ? n : [n[0], i === a.length - 1 ? pick([0, 2, 4]) : n[1] + pick([-2, 2]), n[2], n[3]]));
  }

  // Forma písničky: lp = jak otevřený je filtr celé skladby, drums 0–3, bass 0–2 (1 = dlouhé tóny), vox 0–2 (2 = hlavní háček)
  const form = ({ intro = 4, verse = 16, hook = 16, brk = 4, verse2 = 8, outro = 4 } = {}) => [
    { n: "intro", bars: intro, lp: 1600, pad: 1, vox: 1, lead: 0, chords: 1, drums: 0, bass: 1, fx: "swell" },
    { n: "verse", bars: verse, lp: 18000, pad: 1, vox: 0, lead: 1, chords: 1, drums: 2, bass: 2, fx: "impact" },
    { n: "hook", bars: hook, lp: 18000, pad: 1.3, vox: 2, lead: 0.7, chords: 1, drums: 3, bass: 2, choir: 1, fx: "impact" },
    { n: "break", bars: brk, lp: 2500, pad: 1.2, vox: 1, lead: 0, chords: 1, drums: 1, bass: 1, fx: "down" },
    { n: "verse", bars: verse2, lp: 18000, pad: 1, vox: 1, lead: 1, chords: 1, drums: 2, bass: 2, fx: "impact" },
    { n: "hook", bars: hook, lp: 18000, pad: 1.3, vox: 2, lead: 0.7, chords: 1, drums: 3, bass: 2, choir: 1, fx: "impact" },
    { n: "outro", bars: outro, lp: 2000, pad: 1, vox: 1, lead: 0.6, chords: 1, drums: 1, bass: 1, fx: "down" },
  ];

  // prog = stupně akordů (každý 2 takty), progB pro refrén; bass = [pozice v taktu, délka v krocích, síla, sklouznutí]
  const TRACKS = [
    { name: "Noc", bpm: 140, root: 54, scale: "phryg", seed: 11, prog: [0, 1, 0, 5], progB: [5, 1, 0, 6], hats: "roll", lead: "bell", chords: "glass", vowels: ["o", "a", "o", "u"],
      kick: [0, 6, 10, 14], slide: "down", pad: { types: ["sawtooth", "sine"], lo: 300, hi: 1100 } },
    { name: "Stín", bpm: 136, root: 51, scale: "minor", seed: 23, prog: [0, 5, 3, 4], progB: [5, 3, 0, 4], hats: "roll", lead: "pluck", chords: "arp", vowels: ["a", "e", "a"],
      kick: [0, 3, 7, 10], slide: "up", pad: { lo: 350, hi: 1000 } },
    { name: "Beton", bpm: 144, root: 48, scale: "phryg", seed: 37, prog: [0, 1, 0, 6], progB: [5, 1, 6, 0], hats: "triplet", lead: "bell", chords: "stab", vowels: ["o", "u", "o"],
      kick: [0, 3, 8, 11], slide: "oct", pad: { types: ["square", "sine"], lo: 250, hi: 900 } },
    { name: "Mlha", bpm: 130, root: 59, scale: "minor", seed: 41, prog: [0, 5, 2, 6], progB: [3, 5, 0, 4], hats: "open", lead: "flute", chords: "keys", vowels: ["a", "o", "e"], echo: 6,
      kick: [0, 7, 10], slide: "up", pad: { types: ["sine", "triangle"], lo: 400, hi: 1500, peak: 0.045 }, form: form({ intro: 8, brk: 8 }) },
    { name: "Puls", bpm: 142, root: 56, scale: "minor", seed: 53, prog: [0, 3, 5, 4], progB: [5, 4, 0, 3], hats: "bounce", lead: "pluck", chords: "glass", vowels: ["e", "i", "a"],
      kick: [0, 3, 6, 10, 13], slide: "oct", pad: { lo: 400, hi: 1400 } },
    { name: "Sklo", bpm: 150, root: 57, scale: "minor", seed: 67, prog: [0, 6, 5, 4], progB: [3, 4, 0, 6], hats: "open", lead: "glass", chords: "glass", vowels: ["i", "e", "i", "a"],
      kick: [0, 6, 10, 11], slide: "up", pad: { types: ["triangle", "sine"], lo: 500, hi: 1800 } },
    { name: "Popel", bpm: 138, root: 50, scale: "harm", seed: 79, prog: [0, 5, 3, 4], progB: [0, 3, 5, 4], hats: "roll", lead: "flute", chords: "keys", vowels: ["u", "o", "a"],
      kick: [0, 3, 10, 14], slide: "down", pad: { lo: 300, hi: 1000 } },
    { name: "Déšť", bpm: 145, root: 52, scale: "dorian", seed: 97, prog: [0, 3, 0, 6], progB: [5, 6, 0, 3], hats: "bounce", lead: "bell", chords: "arp", vowels: ["a", "e", "a", "o"],
      kick: [0, 6, 9, 14], slide: "oct", pad: { lo: 400, hi: 1600 } },
    { name: "Ozvěna", bpm: 132, root: 53, scale: "minor", seed: 103, prog: [0, 5, 6, 4], progB: [5, 6, 0, 0], hats: "open", lead: "keys", chords: "stab", vowels: ["o", "a"], echo: 6,
      kick: [0, 7, 10, 15], slide: "down", pad: { lo: 300, hi: 1200, peak: 0.04 }, form: form({ brk: 8 }) },
    { name: "Půlnoc", bpm: 140, root: 49, scale: "minor", seed: 131, prog: [0, 5, 2, 6], progB: [5, 6, 0, 4], hats: "triplet", lead: "bell", chords: "arp", vowels: ["a", "o", "a", "e"],
      kick: [0, 3, 6, 10, 14], slide: "oct", pad: { lo: 350, hi: 1300, peak: 0.04 } },
  ];
  TRACKS.forEach((tr) => { tr.form ||= form(); tr.bars = tr.form.reduce((a, f) => a + f.bars, 0); });
  M.track = Math.min(M.track, TRACKS.length - 1);

  // jeden krok (šestnáctina) písničky
  function songStep(tr, t, s, S) {
    const songBar = Math.floor(s / 16) % tr.bars, pos = s % 16, s32 = s % 32;
    let acc = 0, si = 0;
    while (acc + tr.form[si].bars <= songBar) acc += tr.form[si++].bars;
    const sec = tr.form[si], sb = songBar - acc, next = tr.form[(si + 1) % tr.form.length];
    const fill = sb % 4 === 3, lastBar = sb === sec.bars - 1;
    const prog = sec.n === "hook" && tr.progB ? tr.progB : tr.prog;
    const cd = prog[Math.floor(sb / 2) % prog.length];
    const chord = chordOf(tr, cd), bassF = bassOf(tr, cd), v = rnd(0.85, 1.05);
    const phrase = Math.floor(sb / 2) % 2; // otázka / odpověď

    // začátek části: filtr celé skladby a přechodový efekt
    if (sb === 0 && pos === 0) {
      M.flt.frequency.cancelScheduledValues(t);
      M.flt.frequency.setTargetAtTime(sec.lp, t, sec.lp > M.lastLp ? 0.04 : 0.8);
      M.lastLp = sec.lp;
      if (sec.fx === "impact") fxImpact(t);
      if (sec.fx === "down") fxDown(t, S * 16);
    }
    if (next.fx === "impact" && sb === sec.bars - 2 && pos === 0) fxRiser(t, S * 32);
    if (sec.fx === "swell" && sb === 0 && pos === 0) fxSwell(t, S * 16);
    const gap = next.fx === "impact" && lastBar && pos >= 12; // pauza těsně před nástupem

    // plocha a sbor
    if (sec.pad && s32 === 0) mPad(t, chord, S * 32, { ...tr.pad, lo: (tr.pad.lo ?? 400) * 1.8, hi: (tr.pad.hi ?? 1300) * 2.2, peak: (tr.pad.peak ?? 0.035) * sec.pad * 1.3 });
    if (sec.choir && s32 === 0) chord.slice(0, 3).forEach((f, i) => mVox(t + i * 0.02, f, S * 30, { vowel: tr.vowels[i % tr.vowels.length], to: tr.vowels[(i + 1) % tr.vowels.length], peak: 0.016, pan: (i - 1) * 0.5, echo: false, breath: 0 }));
    // 808
    if (sec.bass === 1 && s32 === 0) m808(t, bassF, S * 30, 0.6);
    if (sec.bass === 2 && !gap && tr.kick.includes(pos)) {
      // 808 hraje s kopákem a drží do dalšího úderu; na konci fráze sklouzne
      const ki = tr.kick.indexOf(pos), nx = tr.kick[ki + 1] ?? 16, last = ki === tr.kick.length - 1;
      const sl = fill && last ? tr.slide : null;
      if (sl === "oct") m808(t, bassF * 2, S * (nx - pos), 0.9, bassF);
      else m808(t, bassF, S * (nx - pos + (last ? 0 : 0.5)), ki ? 0.9 : 1, sl === "up" ? bassF * 0.75 : sl === "down" ? bassF * 1.5 : 0);
    }
    // bicí v plném tempu: snare na 2 a 4 (kroky 4 a 12), v refrénu ghosty a rimshot
    if (sec.drums >= 2 && !gap) {
      if (tr.kick.includes(pos) && (pos === 0 || Math.random() > 0.1)) mKick(t, v);
      if (pos === 4 || pos === 12) mClap(t, v, 0.6);
      if (sec.drums >= 3 && (pos === 10 || pos === 15) && Math.random() < 0.3) mClap(t, 0.3, 0.8);
      if (sec.drums >= 3 && pos === 14 && fill) mRim(t, 0.8);
      if (sec.drums >= 3 && pos % 4 === 2) mShaker(t, rnd(0.6, 1));
    }
    if (sec.drums === 1 && pos % 2 === 0) mHat(t, pos % 4 ? 0.3 : 0.5);
    else if (sec.drums >= 2 && !gap) HATS[tr.hats](t, pos, sb, S, fill, sec.drums);
    // akordy, melodie, vokál
    if (sec.chords) CHORDS[tr.chords](t, s, pos, S, chord, v);
    if (sec.lead) (phrase ? tr.leadB : tr.leadA).forEach(([st, d, len]) => { if (st === s32) LEADS[tr.lead](t, hz(sn(tr, cd + d, 1)), S * len, v * sec.lead); });
    if (sec.vox) {
      (phrase ? tr.voxB : tr.voxA).forEach(([st, d, len, vw], i, a) => {
        if (st !== s32 || (sec.vox === 1 && i % 2)) return;
        mVox(t, hz(sn(tr, cd + d, 1)), S * len, { vowel: vw, to: a[(i + 1) % a.length][3], v: v * (sec.vox === 1 ? 0.75 : 1), pan: rnd(-0.25, 0.25), glide: i % 3 === 1 ? 0.93 : 0 });
      });
      // v refrénu na konci fráze rozsekaný vokál (stutter)
      if (sec.vox === 2 && fill && pos === 12) for (let k = 0; k < 4; k++) mVox(t + k * S / 2, hz(sn(tr, cd + 4, 1)), S * 0.4, { vowel: tr.vowels[0], peak: 0.035 + k * 0.006, breath: 0, pan: k % 2 ? 0.4 : -0.4 });
    }
  }

  function mTick() {
    if (!ctx || ctx.state !== "running") return;
    const tr = TRACKS[M.track], S = 60 / tr.bpm / 4;
    const now = ctx.currentTime;
    if (M.next < now) M.next = now + 0.05;
    while (M.next < now + 0.25) {
      const swing = M.step % 2 ? S * (tr.swing ?? 0.02) : 0;
      try { songStep(tr, M.next + swing, M.step, S); } catch (e) { console.warn("hudba", e); }
      M.step++;
      M.next += S;
    }
  }
  function newVoice() {
    if (M.voice) { const old = M.voice; old.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15); setTimeout(() => old.disconnect(), 1500); }
    const tr = TRACKS[M.track];
    compose(tr);
    M.voice = ctx.createGain();
    M.flt = ctx.createBiquadFilter();
    M.flt.type = "lowpass"; M.flt.Q.value = 0.7;
    M.flt.frequency.value = M.lastLp = tr.form[0].lp;
    M.duck = ctx.createGain();
    M.duck.connect(M.voice);
    // zjasnění celé skladby (výšky nahoru), pak filtr částí
    const shelf = ctx.createBiquadFilter(); shelf.type = "highshelf"; shelf.frequency.value = 2500; shelf.gain.value = 9;
    const pres = ctx.createBiquadFilter(); pres.type = "peaking"; pres.frequency.value = 900; pres.Q.value = 0.7; pres.gain.value = 7;
    M.voice.connect(pres).connect(shelf).connect(M.flt).connect(M.bus);
    M.delay.delayTime.setValueAtTime(60 / tr.bpm / 4 * (tr.echo || 3), ctx.currentTime);
  }
  function musicStart() {
    if (!M.allowed || !mOn || !ctx || ctx.state !== "running" || M.timer || document.hidden) return;
    mBus();
    if (!M.voice) newVoice();
    M.bus.gain.cancelScheduledValues(ctx.currentTime);
    M.bus.gain.setTargetAtTime(0.8, ctx.currentTime, 1.2);
    M.timer = setInterval(mTick, 50);
    mTick();
  }
  function musicStop() {
    if (!M.timer) return;
    clearInterval(M.timer);
    M.timer = 0;
    M.bus?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25);
  }
  // fromBar: začít od daného taktu písničky (např. rovnou refrén)
  function setTrack(i, fromBar = 0) {
    M.track = Math.max(0, Math.min(TRACKS.length - 1, i | 0));
    M.step = Math.max(0, fromBar | 0) * 16;
    if (ctx && M.bus) { newVoice(); M.next = ctx.currentTime + 0.1; }
    musicStart();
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
    else if (ctx && !mOn) setTimeout(() => { if (!on && !mOn) ctx.suspend(); }, 400);
    listeners.forEach((fn) => fn(on));
    return p;
  }

  function setMusic(v, remember = true) {
    mOn = !!v;
    if (remember) try { localStorage.setItem("hudba-zap", mOn ? "on" : "off"); } catch {}
    if (mOn) (setup()?.resume?.() ?? Promise.resolve()).then(musicStart).catch(() => {});
    else { musicStop(); if (ctx) setTimeout(() => { if (!on && !mOn) ctx.suspend(); }, 400); }
    mListeners.forEach((fn) => fn(mOn));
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
    // hudba zvlášť: zvuk.music, zvuk.setMusic(true/false, remember), zvuk.onMusic(fn), zvuk.musicLevel() = 0..1
    get music() { return mOn; },
    setMusic,
    toggleMusic: () => setMusic(!mOn),
    onMusic(fn) { mListeners.add(fn); },
    musicLevel() {
      if (!M.an || !M.timer) return 0;
      const b = M.lvlBuf ||= new Float32Array(M.an.fftSize);
      M.an.getFloatTimeDomainData(b);
      let s = 0; for (let i = 0; i < b.length; i++) s += b[i] * b[i];
      return Math.min(1, Math.sqrt(s / b.length) * 4);
    },
    // výběr skladby na pozadí
    get tracks() { return TRACKS.map((t) => t.name); },
    get track() { return M.track; },
    setTrack,
  };
})();
