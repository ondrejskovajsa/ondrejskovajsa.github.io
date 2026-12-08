// Úvodní animace:
//  1) barevná plocha, v rozích popisky, počítadlo 000 → 100 a čára průběhu
//     → brána „Vstoupit“: prohlížeč pustí zvuk až po kliknutí, takže tím se zvuk zapne pro celé intro
//       (když prohlížeč zvuk povolí sám, brána se přeskočí)
//  2) obří zkosené logo se ve 3D oddálí a narovná, za ním letí obrysové ozvěny
//  3) logo se přetočí kolem svislé osy, krátký glitch
//  4) logo odletí do hlavičky a plocha se rozpadne na pixely
// Každý krok má svůj zvuk (js/zvuk.js).
// Po bráně kliknutí nebo klávesa úvod přeskočí. Při omezeném pohybu se vůbec nespustí (viz skript v <head>).
(() => {
  const root = document.documentElement;
  const intro = document.getElementById("intro");
  if (!intro || !root.classList.contains("intro-on")) { intro?.remove(); return; }
  window.introStarted = true;
  try {

  const mark = intro.querySelector(".intro-mark");
  const echoes = intro.querySelectorAll(".intro-echo");
  const ui = intro.querySelectorAll(".intro-ui > span");
  const count = document.getElementById("intro-count");
  const bar = intro.querySelector(".intro-bar i");
  const canvas = intro.querySelector(".intro-px");
  const ctx = canvas.getContext("2d");
  const color = getComputedStyle(root).getPropertyValue("--accent").trim() || "#ff6a3d";
  document.getElementById("intro-year").textContent = new Date().getFullYear();
  let finished = false;
  const snd = window.zvuk;
  const play = (name, opts) => snd?.play(name, opts);

  // Brána „Vstoupit / bez zvuku“ se ukáže při každém načtení, ať si člověk vybere
  const gate = intro.querySelector(".intro-gate");
  const needGate = !!snd;
  let gating = false, choose = null, gateDone = 0;

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Plátno přes celou obrazovku, zatím plně vybarvené
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = window.innerWidth, H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  intro.style.background = "transparent";

  // Během brány: tlačítko Vstoupit / Enter = se zvukem, „bez zvuku“ / Esc = bez zvuku. Potom kliknutí / klávesa úvod přeskočí.
  const onClick = (e) => {
    // klik / klávesa, která bránu potvrdila, nesmí hned intro přeskočit
    if (!gating) { if (performance.now() - gateDone > 500) finish(); return; }
    // jen samotná tlačítka, klik vedle nic nevybere (dřív se kvůli tomu omylem zapnul zvuk)
    if (e.target.closest(".intro-mute")) choose(false);
    else if (e.target.closest(".intro-enter")) choose(true);
  };
  const onKey = (e) => {
    if (!gating) { if (performance.now() - gateDone > 500) finish(); return; }
    if (e.key === "Tab") return;
    e.preventDefault();
    choose(e.key !== "Escape");
  };
  intro.addEventListener("click", onClick);
  window.addEventListener("keydown", onKey);
  const finish = () => {
    if (finished) return;
    finished = true;
    root.classList.remove("intro-on", "intro-out");
    snd?.allowMusic?.();
    intro.remove();
    window.removeEventListener("keydown", onKey);
  };
  const safety = () => setTimeout(finish, 8000); // pojistka, kdyby se cokoli zaseklo

  // Živé pozadí brány: vodorovné zvukové vlny, které se u kurzoru rozkmitají, a vlnky šířící se od tlačítka.
  // Vrací ovladač: hot(x) = cílová „energie“ (najetí na tlačítko, volba se zvukem).
  const gateWaves = (cv, btn) => {
    const c = cv.getContext("2d");
    const ink = "11,11,12";
    let w = 0, h = 0;
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);
    let px = -1e4, py = -1e4, near = 0, energy = 0, target = 0;
    const move = (e) => { px = e.clientX; py = e.clientY; near = 1; };
    gate.addEventListener("pointermove", move);
    const t0 = performance.now();
    const frame = (now) => {
      if (!gate.isConnected || finished) { window.removeEventListener("resize", resize); return; }
      const t = (now - t0) / 1000;
      energy += (target - energy) * .06;
      near *= .985;
      c.clearRect(0, 0, w, h);
      const r = btn.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width * .34;

      // vlnky od tlačítka (jako zvuk z reproduktoru), při najetí hustší
      const period = 1.9 - energy * .7;
      for (let k = 0; k < 4; k++) {
        const p = ((t / period) + k / 4) % 1;
        const rr = R * (1.05 + p * (3.2 + energy));
        c.beginPath();
        c.arc(cx, cy, rr, 0, Math.PI * 2);
        c.strokeStyle = `rgba(${ink},${(.28 + energy * .12) * (1 - p) * (1 - p)})`;
        c.lineWidth = 1.5;
        c.stroke();
      }

      // vodorovné vlny přes celou šířku; nejvyšší kolem středu, u kurzoru se rozkmitají
      const L = 9, gap = Math.min(h * .045, 30), step = 5;
      const env = w * .3, rad = 180;
      for (let i = 0; i < L; i++) {
        const y0 = cy + (i - (L - 1) / 2) * gap;
        const mid = 1 - Math.abs(i - (L - 1) / 2) / ((L - 1) / 2 + 1);
        c.beginPath();
        for (let x = -step; x <= w + step; x += step) {
          const dx = (x - cx) / env;
          let a = (6 + 18 * Math.exp(-dx * dx)) * (.45 + mid * .8) * (1 + energy * 1.3);
          const ddx = x - px, ddy = y0 - py;
          const bump = near * Math.exp(-(ddx * ddx + ddy * ddy) / (rad * rad));
          a += bump * 26;
          const y = y0
            + a * Math.sin(x * .012 + t * (1.6 + i * .13) + i * .8) * Math.sin(x * .0041 - t * .7 + i)
            + bump * 9 * Math.sin(x * .09 - t * 14);
          x < 0 ? c.moveTo(x, y) : c.lineTo(x, y);
        }
        c.strokeStyle = `rgba(${ink},${.1 + mid * .16 + energy * .06})`;
        c.lineWidth = 1.25;
        c.stroke();
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    return { hot: (v) => { target = v; } };
  };

  const askGate = () => new Promise((resolve) => {
    gating = true;
    gate.hidden = false;
    gate.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 400, easing: "cubic-bezier(.2,.7,.2,1)" });
    const btn = intro.querySelector(".intro-enter");
    btn.focus({ preventScroll: true, focusVisible: false });
    // magnetické tlačítko: táhne se ke kurzoru, světlá výplň vyjede z místa, kde kurzor vjel do kruhu
    const core = btn.querySelector(".enter-core");
    const waves = gateWaves(gate.querySelector(".gate-bg"), btn);
    btn.addEventListener("pointerenter", () => waves.hot(1));
    btn.addEventListener("pointerleave", () => waves.hot(0));
    const magnet = (e) => {
      if (!gating || e.pointerType === "touch") return;
      // nad „bez zvuku“ se tlačítko nepřitahuje, jinak by na něj vjelo
      if (e.target.closest(".intro-mute")) { btn.style.setProperty("--mx", "0px"); btn.style.setProperty("--my", "0px"); return; }
      const r = btn.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const k = Math.max(0, 1 - Math.hypot(dx, dy) / (r.width * 1.1));
      btn.style.setProperty("--mx", `${(dx * .22 * k).toFixed(1)}px`);
      btn.style.setProperty("--my", `${(dy * .22 * k).toFixed(1)}px`);
    };
    const enterFill = (e) => {
      const r = core.getBoundingClientRect();
      btn.style.setProperty("--fx", `${((e.clientX - r.left) / r.width * 100).toFixed(1)}%`);
      btn.style.setProperty("--fy", `${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`);
    };
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) gate.addEventListener("pointermove", magnet);
    core.addEventListener("pointerenter", enterFill);
    gate.addEventListener("pointerleave", () => { btn.style.setProperty("--mx", "0px"); btn.style.setProperty("--my", "0px"); });
    choose = (withSound) => {
      if (!gating) return;
      gating = false;
      gateDone = performance.now();
      waves.hot(withSound ? 2.5 : -.6);
      // se zvukem: počkáme, až prohlížeč zvuk opravdu pustí, a zahrajeme úvodní akord
      const ready = withSound
        ? snd.set(true, true, true).then(() => play("enter"))
        : (snd.set(false, false), snd.setMusic?.(false, false), Promise.resolve()); // „bez zvuku“ (i bez hudby) jen pro tuto návštěvu
      const fade = gate.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.92)" }], { duration: 260, easing: "ease-in", fill: "forwards" }).finished;
      // logo vyletí, až doznívá úvodní akord (max. 1 s čekání na zvuk)
      Promise.all([fade, Promise.race([ready, wait(1000)])]).then(() => wait(withSound ? 220 : 0)).then(() => { gate.remove(); resolve(); });
    };
  });

  const FLY = 1900;

  // Popisky v rozích naskočí jeden po druhém
  const showUi = () => ui.forEach((el, i) => el.animate(
    [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
    { duration: 400, delay: 80 * i, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" },
  ));

  // Počítadlo 000 → 100 a čára průběhu, s mírným zpomalením na konci
  const counter = (dur) => new Promise((resolve) => {
    const start = performance.now();
    let step = -1;
    const tick = (now) => {
      const p = Math.min((now - start) / dur, 1);
      const e = 1 - Math.pow(1 - p, 3);
      count.textContent = String(Math.round(e * 100)).padStart(3, "0");
      // tiché pípnutí po každých 10 %, čím dál výš
      const s = Math.floor(e * 10);
      if (s !== step) { step = s; play("count", { p: e }); }
      bar.style.transform = `scaleX(${e})`;
      if (p < 1 && !finished) requestAnimationFrame(tick); else resolve();
    };
    requestAnimationFrame(tick);
  });

  // Přílet loga: z obří zkosené plochy na malé a rovné; ozvěny letí se zpožděním
  const flyFrames = [
    { transform: "perspective(900px) rotateX(74deg) rotateZ(-16deg) scale(18)", offset: 0 },
    { transform: "perspective(900px) rotateX(66deg) rotateZ(-7deg) scale(1.5)", offset: .55, easing: "cubic-bezier(.2,.7,.3,1)" },
    { transform: "perspective(900px) rotateX(60deg) rotateZ(-4deg) scale(1)", offset: .78, easing: "cubic-bezier(.5,0,.2,1)" },
    { transform: "perspective(900px) rotateX(0deg) rotateZ(0deg) scale(1)", offset: 1 },
  ];
  const fly = () => {
    [mark, ...echoes].forEach((el) => { el.style.visibility = "visible"; });
    play("whoosh", { dur: FLY / 1000 });
    echoes.forEach((el, i) => {
      el.style.opacity = String(.55 - i * .15);
      el.animate(flyFrames, { duration: FLY, delay: 70 * (i + 1), easing: "cubic-bezier(.7,0,.25,1)", fill: "forwards" });
    });
    return mark.animate(flyFrames, { duration: FLY, easing: "cubic-bezier(.7,0,.25,1)", fill: "forwards" }).finished;
  };

  // Ozvěny se po dosednutí rozjedou do stran a zmizí, logo se přetočí kolem svislé osy
  const snap = () => {
    play("impact");
    play("flip");
    echoes.forEach((el, i) => el.animate(
      [{ opacity: el.style.opacity, transform: "scale(1)" }, { opacity: 0, transform: `scale(${1.25 + i * .2})` }],
      { duration: 500, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" },
    ));
    return mark.animate([
      { transform: "perspective(700px) rotateY(0deg) scale(1)" },
      { transform: "perspective(700px) rotateY(180deg) scale(1.12)", offset: .45 },
      { transform: "perspective(700px) rotateY(360deg) scale(1)" },
    ], { duration: 680, easing: "cubic-bezier(.5,0,.2,1)" }).finished;
  };

  // Krátký glitch (výřezy jsou v CSS) a s ním trhnutí celého loga
  const glitch = () => {
    mark.classList.add("glitch");
    play("glitch");
    mark.animate([
      { transform: "translate(0,0) skewX(0)" },
      { transform: "translate(-6px,2px) skewX(-6deg)" },
      { transform: "translate(5px,-1px) skewX(4deg)" },
      { transform: "translate(0,0) skewX(0)" },
    ], { duration: 340, easing: "steps(4)" });
    return wait(340).then(() => mark.classList.remove("glitch"));
  };

  // Logo odletí na své místo v hlavičce, popisky zmizí
  const land = () => {
    play("land");
    ui.forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" }));
    const target = document.querySelector(".logo-mark");
    const from = mark.getBoundingClientRect();
    const to = target ? target.getBoundingClientRect() : { left: 24, top: 17, width: 34, height: 34 };
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const s = to.width / from.width;
    return mark.animate([
      { transform: "translate(0,0) scale(1) rotate(0)", opacity: 1 },
      { transform: `translate(${dx * .15}px,${dy * .15}px) scale(1.12) rotate(-4deg)`, opacity: 1, offset: .25 },
      { transform: `translate(${dx}px,${dy}px) scale(${s}) rotate(0)`, opacity: 0 },
    ], { duration: 750, easing: "cubic-bezier(.65,0,.25,1)", fill: "forwards" }).finished;
  };

  // Plocha se rozpadne na čtverečky od středu ven, s trochou náhody
  const dissolve = () => new Promise((resolve) => {
    play("sparkle", { dur: 0.75 });
    const cell = W < 700 ? 22 : 30;
    const cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
    const cx = W / 2, cy = H / 2, maxD = Math.hypot(cx, cy);
    const cells = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const d = Math.hypot(x * cell + cell / 2 - cx, y * cell + cell / 2 - cy) / maxD;
        cells.push({ x: x * cell, y: y * cell, t: d * 520 + Math.random() * 260 });
      }
    }
    const flash = 90; // jak dlouho čtvereček problikne světlou barvou, než zmizí
    const end = Math.max(...cells.map((c) => c.t)) + flash;
    const start = performance.now();
    const frame = (now) => {
      const t = now - start;
      ctx.clearRect(0, 0, W, H);
      for (const c of cells) {
        if (t < c.t) { ctx.fillStyle = color; ctx.fillRect(c.x, c.y, cell, cell); }
        else if (t < c.t + flash) { ctx.fillStyle = "#ffd9cc"; ctx.fillRect(c.x, c.y, cell, cell); }
      }
      if (t < end && !finished) requestAnimationFrame(frame); else resolve();
    };
    requestAnimationFrame(frame);
  });

  // Počkáme na písmo popisků (max. 700 ms)
  const fontsReady = Promise.race([document.fonts?.ready ?? Promise.resolve(), wait(700)]);

  fontsReady
    .then(async () => {
      showUi();
      if (needGate) { await counter(1300); await askGate(); }
      else counter(FLY);
      safety();
      return fly();
    })
    .then(() => !finished && snap())
    .then(() => !finished && glitch())
    .then(() => wait(120))
    .then(() => {
      if (finished) return;
      root.classList.add("intro-out");
      return Promise.all([land(), wait(150).then(dissolve)]);
    })
    .then(finish, finish);
  } catch (err) {
    console.error(err);
    window.introFail?.();
  }
})();
