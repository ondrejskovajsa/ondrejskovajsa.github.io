// Zvuky webu. Nic se nestahuje: každý zvuk se skládá přímo v prohlížeči (Web Audio) ze šumu a tónů,
// takže nejsou potřeba žádné cizí nahrávky ani licence.
// Prohlížeče pustí zvuk až po první interakci (klik, klávesa, ťuknutí); do té doby se nic nehraje.
// Použití: zvuk.play("tick"), zvuk.on, zvuk.set(true/false), zvuk.onChange(fn)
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
    out.connect(comp).connect(ctx.destination);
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
    setup()?.resume?.();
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

  function noise(t, { dur, type = "bandpass", f = 2000, q = 1, f2, peak = 0.3, attack = 0.001, rev = 0, dest = out, sweep }) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const fl = ctx.createBiquadFilter();
    fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + (sweep ?? attack + dur));
    const g = ctx.createGain();
    env(g, t, peak, attack, dur);
    s.connect(fl).connect(g).connect(dest);
    if (rev) { const r = ctx.createGain(); r.gain.value = rev; g.connect(r).connect(wet); }
    s.start(t, Math.random() * 0.5);
    s.stop(t + attack + dur + 0.05);
  }

  function tone(t, { f, f2, dur, type = "sine", peak = 0.2, attack = 0.002, rev = 0, dest = out, sweep }) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + (sweep ?? attack + dur));
    const g = ctx.createGain();
    env(g, t, peak, attack, dur);
    o.connect(g).connect(dest);
    if (rev) { const r = ctx.createGain(); r.gain.value = rev; g.connect(r).connect(wet); }
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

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
    count(t, { p = 0 } = {}) {
      tone(t, { f: 420 + p * 900, dur: 0.025, type: "square", peak: 0.025 });
    },
    whoosh(t, { dur = 1.9 } = {}) {
      noise(t, { dur: 0.35, type: "bandpass", f: 180, f2: 2600, sweep: dur * 0.8, q: 1.2, peak: 0.22, attack: dur * 0.75, rev: 0.35 });
      tone(t, { f: 55, f2: 110, sweep: dur * 0.8, dur: 0.3, type: "sine", peak: 0.16, attack: dur * 0.7 });
    },
    impact(t) {
      tone(t, { f: 120, f2: 38, dur: 0.6, peak: 0.6, rev: 0.4 });
      noise(t, { dur: 0.12, type: "lowpass", f: 2400, f2: 300, q: 0.7, peak: 0.45, rev: 0.5 });
    },
    flip(t) {
      noise(t, { dur: 0.2, type: "bandpass", f: 900, f2: 4800, q: 3, peak: 0.16, attack: 0.12 });
      tone(t + 0.3, { f: 1568, dur: 0.35, type: "triangle", peak: 0.08, rev: 0.7 });
    },
    glitch(t) {
      for (let i = 0; i < 7; i++) {
        tone(t + i * 0.045, { f: rnd(120, 1600), dur: 0.035, type: "square", peak: rnd(0.04, 0.08) });
        if (i % 2) noise(t + i * 0.045, { dur: 0.03, type: "highpass", f: rnd(1500, 6000), peak: 0.08 });
      }
    },
    land(t) {
      noise(t, { dur: 0.5, type: "bandpass", f: 3000, f2: 400, q: 1.5, peak: 0.12, attack: 0.05, rev: 0.4 });
    },
    sparkle(t, { dur = 0.8 } = {}) {
      for (let i = 0; i < 16; i++) {
        const at = t + (i / 16) * dur + rnd(0, 0.03);
        tone(at, { f: rnd(1800, 4200) * (1 - i / 40), dur: 0.08, type: "sine", peak: 0.05 * (1 - i / 20), rev: 0.6 });
      }
    },
  };

  function play(name, opts) {
    if (!ready()) return;
    const fn = SOUNDS[name];
    if (!fn) return;
    // stejný zvuk nejvýš jednou za 25 ms (rychlé přejetí myší přes víc prvků)
    const now = ctx.currentTime;
    if (last[name] && now - last[name] < 0.025) return;
    last[name] = now;
    try { fn(now + 0.005, opts); } catch {}
  }

  // remember = false: jen pro tuto návštěvu (např. „bez zvuku“ v úvodu), uložená volba se nemění
  function set(v, remember = true) {
    on = !!v;
    if (remember) try { localStorage.setItem(KEY, on ? "on" : "off"); } catch {}
    if (on) { setup()?.resume?.().then(() => play("soundOn")); }
    else if (ctx) ctx.suspend();
    listeners.forEach((fn) => fn(on));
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
  };
})();
