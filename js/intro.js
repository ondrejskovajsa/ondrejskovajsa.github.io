// Úvodní animace:
//  1) tmavý reliéf z trojúhelníků (světlo jde za kurzorem), v rozích popisky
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
  const canvas = intro.querySelector(".intro-px");
  const ctx = canvas.getContext("2d");
  document.getElementById("intro-year").textContent = new Date().getFullYear();
  let finished = false;
  const snd = window.zvuk;
  const play = (name, opts) => snd?.play(name, opts);

  // Brána „Vstoupit / bez zvuku“ se ukáže při každém načtení, ať si člověk vybere
  const gate = intro.querySelector(".intro-gate");
  const needGate = !!snd;
  let gating = false, choose = null, gateDone = 0;

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Plátno přes celou obrazovku (kreslí ho reliéf níž)
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = window.innerWidth, H = window.innerHeight;

  // Během brány: tlačítko Vstoupit / Enter = se zvukem, „bez zvuku“ / Esc = bez zvuku. Potom kliknutí / klávesa úvod přeskočí.
  const onClick = (e) => {
    if (e.target.closest?.(".jazyk")) return; // přepínač jazyka úvod nepřeskočí ani nepotvrdí
    // klik / klávesa, která bránu potvrdila, nesmí hned intro přeskočit
    if (!gating) { if (performance.now() - gateDone > 500) finish(); return; }
    // jen samotná tlačítka, klik vedle nic nevybere (dřív se kvůli tomu omylem zapnul zvuk)
    if (e.target.closest(".intro-mute")) choose(false);
    else if (e.target.closest(".intro-enter")) choose(true);
  };
  const onKey = (e) => {
    if (e.target.closest?.(".jazyk") && (e.key === "Enter" || e.key === " ")) return; // ovládá přepínač jazyka
    if (!gating) { if (performance.now() - gateDone > 500) finish(); return; }
    if (e.key === "Tab") return;
    e.preventDefault();
    // Enter / mezerník na tlačítku „bez zvuku“ musí pustit dovnitř potichu
    choose(e.key !== "Escape" && !e.target.closest?.(".intro-mute"));
  };
  intro.addEventListener("click", onClick);
  window.addEventListener("keydown", onKey);
  const finish = () => {
    if (finished) return;
    finished = true;
    root.classList.remove("intro-on", "intro-out");
    relief.stop();
    snd?.allowMusic?.();
    intro.remove();
    window.removeEventListener("keydown", onKey);
  };
  const safety = () => setTimeout(finish, 8000); // pojistka, kdyby se cokoli zaseklo

  // Pozadí úvodu: tmavý reliéf z trojúhelníkových plošek. Každý bod sítě má náhodnou výšku
  // a každá ploška se nasvítí podle toho, jak je natočená ke světlu. Hlavní světlo pomalu
  // obchází, druhé (bodové) nese kurzor; na dotykových displejích krouží samo.
  const relief = (() => {
    let w = 0, h = 0, P = [], T = [], stopped = false, raf = 0, last = 0, barvy = new Uint8Array(0);
    let mx = null, my = null, px = W / 2, py = H / 2;
    const build = () => {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const S = Math.max(58, Math.min(w, h) / 8), R = S * .866;
      const cols = Math.ceil(w / S) + 3, rows = Math.ceil(h / R) + 3;
      P = []; T = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const z = Math.random() * S * 1.15;
        P.push({ x: (c - 1) * S + (r % 2) * S / 2 + (Math.random() - .5) * S * .55, y: (r - 1) * R + (Math.random() - .5) * R * .55, z, z0: z, f: Math.random() * 6.283, a: S * .07 });
      }
      const id = (r, c) => r * cols + c;
      for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
        if (r % 2 === 0) T.push([id(r, c), id(r, c + 1), id(r + 1, c)], [id(r + 1, c), id(r + 1, c + 1), id(r, c + 1)]);
        else T.push([id(r, c), id(r, c + 1), id(r + 1, c + 1)], [id(r + 1, c), id(r + 1, c + 1), id(r, c)]);
      }
    };
    const onMove = (e) => { if (e.pointerType === "touch" && e.buttons === 0) return; mx = e.clientX; my = e.clientY; };
    const onLeave = () => { mx = my = null; };
    const frame = (now) => {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      if (now - last < 28) return; // stačí ~35 snímků za sekundu, zbytek výkonu má 3D klávesa
      const step = Math.min(4, (now - last) / 16.7); last = now;
      const t = now / 1000, H0 = Math.min(w, h) * .5;
      const ax = mx ?? w * (.5 + .34 * Math.sin(t * .21)), ay = my ?? h * (.46 + .3 * Math.sin(t * .29 + 1));
      const k = 1 - Math.pow(.92, step);
      px += (ax - px) * k; py += (ay - py) * k;
      const an = t * .11, lx = -.5 + Math.cos(an) * .3, ly = -.6 + Math.sin(an) * .25, lz = .62, ll = Math.hypot(lx, ly, lz);
      for (const p of P) p.z = p.z0 + Math.sin(t * .45 + p.f) * p.a;
      ctx.lineWidth = .9; ctx.lineJoin = "round";
      if (barvy.length !== T.length) barvy = new Uint8Array(T.length);
      let ti = 0;
      for (const [i, j, q] of T) {
        const A = P[i], B = P[j], C = P[q];
        const ux = B.x - A.x, uy = B.y - A.y, uz = B.z - A.z, vx = C.x - A.x, vy = C.y - A.y, vz = C.z - A.z;
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
        const cx = (A.x + B.x + C.x) / 3, cy = (A.y + B.y + C.y) / 3, cz = (A.z + B.z + C.z) / 3;
        const d = Math.max(0, (nx * lx + ny * ly + nz * lz) / ll);
        const qx = px - cx, qy = py - cy, qz = H0 - cz, ql = Math.hypot(qx, qy, qz);
        const pd = Math.max(0, (nx * qx + ny * qy + nz * qz) / ql) * Math.exp(-(qx * qx + qy * qy) / (H0 * H0 * 1.6));
        const v = Math.min(235, 5 + 78 * d * d * d * d + 165 * pd * pd * pd * pd) | 0;
        barvy[ti++] = v;
        ctx.fillStyle = ctx.strokeStyle = `rgb(${v},${v},${v + 2})`;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      // tmavší okraje, ať oko zůstane uprostřed u tlačítka
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .25, w / 2, h / 2, Math.hypot(w, h) * .62);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.6)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // reliéf zakrývá celou obrazovku, takže pozadí úvodu může být průhledné: při rozpadu je pod ním rovnou web
      if (intro.style.background !== "transparent") intro.style.background = "transparent";
    };
    build();
    window.addEventListener("resize", build);
    window.addEventListener("pointermove", onMove);
    document.addEventListener("pointerleave", onLeave);
    raf = requestAnimationFrame(frame);
    return {
      get w() { return w; }, get h() { return h; },
      // trojúhelníky z posledního snímku i s barvou (ztmavení okrajů započtené), pro rozpad úvodu
      tris() {
        const r0 = Math.min(w, h) * .25, r1 = Math.hypot(w, h) * .62;
        return T.map(([i, j, q], n) => {
          const A = P[i], B = P[j], C = P[q], mx = (A.x + B.x + C.x) / 3, my = (A.y + B.y + C.y) / 3;
          const vg = 1 - .6 * Math.min(1, Math.max(0, (Math.hypot(mx - w / 2, my - h / 2) - r0) / (r1 - r0)));
          return { mx, my, p: [A.x - mx, A.y - my, B.x - mx, B.y - my, C.x - mx, C.y - my], v: (barvy[n] || 5) * vg };
        });
      },
      stop() { stopped = true; cancelAnimationFrame(raf); window.removeEventListener("resize", build); window.removeEventListener("pointermove", onMove); document.removeEventListener("pointerleave", onLeave); },
    };
  })();

  const askGate = () => new Promise((resolve) => {
    gating = true;
    gate.hidden = false;
    gate.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 400, easing: "cubic-bezier(.2,.7,.2,1)" });
    const btn = intro.querySelector(".intro-enter");
    // magnetické tlačítko: táhne se ke kurzoru, světlá výplň vyjede z místa, kde kurzor vjel do kruhu
    const core = btn.querySelector(".enter-core");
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
      try { sessionStorage.setItem("vstoupeno", "1"); } catch {} // další obnovení už nebude skákat nahoru (skript v <head>)
      if (withSound) btn.classList.add("stisk"); // klávesa se zamáčkne (js/brana3d.js)
      // se zvukem: počkáme, až prohlížeč zvuk opravdu pustí, a zahrajeme úvodní akord
      const ready = withSound
        ? snd.set(true, true, true).then(() => { play("keyDown", { big: true }); play("enter"); })
        : (snd.set(false, false), snd.setMusic?.(false, false), Promise.resolve()); // „bez zvuku“ (i bez hudby) jen pro tuto návštěvu
      const fade = wait(withSound ? 230 : 0).then(() => gate.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.92)" }], { duration: 260, easing: "ease-in", fill: "forwards" }).finished);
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

  // 3D klávesa (js/brana3d.js) se načítá zvlášť: chvilku na ni počkáme, ať před ní neblikne záložní kulaté tlačítko
  const gateReady = () => {
    const btn = intro.querySelector(".intro-enter");
    if (btn.classList.contains("is-3d")) return Promise.resolve();
    return Promise.race([new Promise((r) => btn.addEventListener("brana-hotova", r, { once: true })), wait(1800)]);
  };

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

  // Reliéf se rozpadne po jednotlivých trojúhelnících od středu ven: každý krátce problikne,
  // zmenší se do svého středu, trochu se pootočí a zmizí. Pod nimi se objeví web.
  const dissolve = () => new Promise((resolve) => {
    const tris = relief.tris();
    relief.stop();
    play("sparkle", { dur: 0.75 });
    const w = relief.w, h = relief.h, cx = w / 2, cy = h / 2, maxD = Math.hypot(cx, cy);
    const DUR = 430;
    for (const t of tris) { t.t0 = Math.hypot(t.mx - cx, t.my - cy) / maxD * 560 + Math.random() * 260; t.rot = (Math.random() - .5) * 2.4; }
    const end = Math.max(...tris.map((t) => t.t0)) + DUR;
    const start = performance.now();
    ctx.lineJoin = "round";
    const frame = (now) => {
      const tt = now - start;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (const t of tris) {
        const k = (tt - t.t0) / DUR;
        if (k >= 1) continue;
        let v = t.v, s = 1, rot = 0;
        if (k > 0) {
          const e = k * k * (3 - 2 * k);
          s = 1 - e; rot = t.rot * e;
          v += (230 - v) * (k < .2 ? k / .2 : 1 - (k - .2) / .8) * .55; // krátké zablesknutí
        }
        const c = `rgb(${v | 0},${v | 0},${(v + 2) | 0})`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.translate(t.mx, t.my);
        if (rot) ctx.rotate(rot);
        if (s !== 1) ctx.scale(s, s);
        ctx.fillStyle = ctx.strokeStyle = c;
        ctx.lineWidth = k > 0 ? 0 : .9;
        const p = t.p;
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); ctx.lineTo(p[4], p[5]); ctx.closePath();
        ctx.fill(); if (k <= 0) ctx.stroke();
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (tt < end && !finished) requestAnimationFrame(frame); else resolve();
    };
    requestAnimationFrame(frame);
  });

  // Počkáme na písmo popisků (max. 700 ms)
  const fontsReady = Promise.race([document.fonts?.ready ?? Promise.resolve(), wait(700)]);

  fontsReady
    .then(async () => {
      showUi();
      if (needGate) { await gateReady(); await askGate(); }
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
