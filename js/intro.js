// Úvodní animace:
//  1) barevná plocha, v rozích popisky, počítadlo 000 → 100 a čára průběhu
//  2) obří zkosené "OS" se ve 3D oddálí a narovná, za ním letí obrysové ozvěny
//  3) písmena se rozskočí, S se přetočí, krátký glitch
//  4) logo odletí do hlavičky a plocha se rozpadne na pixely
// Kliknutí nebo klávesa ji přeskočí. Při omezeném pohybu se vůbec nespustí (viz skript v <head>).
(() => {
  const root = document.documentElement;
  const intro = document.getElementById("intro");
  if (!intro || !root.classList.contains("intro-on")) { intro?.remove(); return; }

  const mark = intro.querySelector(".intro-mark");
  const letters = intro.querySelectorAll(".intro-l");
  const echoes = intro.querySelectorAll(".intro-echo");
  const ui = intro.querySelectorAll(".intro-ui > span");
  const count = document.getElementById("intro-count");
  const bar = intro.querySelector(".intro-bar i");
  const canvas = intro.querySelector(".intro-px");
  const ctx = canvas.getContext("2d");
  const color = getComputedStyle(root).getPropertyValue("--accent").trim() || "#ff6a3d";
  document.getElementById("intro-year").textContent = new Date().getFullYear();
  let finished = false;

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Plátno přes celou obrazovku, zatím plně vybarvené
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = window.innerWidth, H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  intro.style.background = "transparent";

  const finish = () => {
    if (finished) return;
    finished = true;
    root.classList.remove("intro-on", "intro-out");
    intro.remove();
    window.removeEventListener("keydown", finish);
  };
  intro.addEventListener("click", finish);
  window.addEventListener("keydown", finish);
  setTimeout(finish, 8000); // pojistka, kdyby se cokoli zaseklo

  const FLY = 1900;

  // Popisky v rozích naskočí jeden po druhém
  const showUi = () => ui.forEach((el, i) => el.animate(
    [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
    { duration: 400, delay: 80 * i, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" },
  ));

  // Počítadlo 000 → 100 a čára průběhu, s mírným zpomalením na konci
  const counter = () => new Promise((resolve) => {
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / FLY, 1);
      const e = 1 - Math.pow(1 - p, 3);
      count.textContent = String(Math.round(e * 100)).padStart(3, "0");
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
    echoes.forEach((el, i) => {
      el.style.opacity = String(.55 - i * .15);
      el.animate(flyFrames, { duration: FLY, delay: 70 * (i + 1), easing: "cubic-bezier(.7,0,.25,1)", fill: "forwards" });
    });
    return mark.animate(flyFrames, { duration: FLY, easing: "cubic-bezier(.7,0,.25,1)", fill: "forwards" }).finished;
  };

  // Ozvěny se po dosednutí rozjedou do stran a zmizí, písmena se rozskočí a S se přetočí
  const snap = () => {
    echoes.forEach((el, i) => el.animate(
      [{ opacity: el.style.opacity, transform: "scale(1)" }, { opacity: 0, transform: `scale(${1.25 + i * .2})` }],
      { duration: 500, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" },
    ));
    const [o, s] = letters;
    o.animate([
      { transform: "translateX(0)" },
      { transform: "translateX(-.14em) rotate(-8deg)", offset: .4 },
      { transform: "translateX(0)" },
    ], { duration: 620, easing: "cubic-bezier(.5,0,.2,1)" });
    return s.animate([
      { transform: "perspective(600px) translateX(0) rotateY(0deg)" },
      { transform: "perspective(600px) translateX(.14em) rotateY(180deg)", offset: .4 },
      { transform: "perspective(600px) translateX(0) rotateY(360deg)" },
    ], { duration: 620, easing: "cubic-bezier(.5,0,.2,1)" }).finished;
  };

  // Krátký glitch (výřezy jsou v CSS) a s ním trhnutí celého loga
  const glitch = () => {
    mark.classList.add("glitch");
    mark.animate([
      { transform: "translate(0,0) skewX(0)" },
      { transform: "translate(-6px,2px) skewX(-6deg)" },
      { transform: "translate(5px,-1px) skewX(4deg)" },
      { transform: "translate(0,0) skewX(0)" },
    ], { duration: 340, easing: "steps(4)" });
    return wait(340).then(() => mark.classList.remove("glitch"));
  };

  // Logo odletí na místo "OS" v hlavičce, popisky zmizí
  const land = () => {
    ui.forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" }));
    const target = document.querySelector(".logo-mark");
    const from = mark.getBoundingClientRect();
    const to = target ? target.getBoundingClientRect() : { left: 24, top: 17, width: 34, height: 34 };
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const s = (to.height * .55) / from.height;
    return mark.animate([
      { transform: "translate(0,0) scale(1) rotate(0)", opacity: 1 },
      { transform: `translate(${dx * .15}px,${dy * .15}px) scale(1.12) rotate(-4deg)`, opacity: 1, offset: .25 },
      { transform: `translate(${dx}px,${dy}px) scale(${s}) rotate(0)`, opacity: 0 },
    ], { duration: 750, easing: "cubic-bezier(.65,0,.25,1)", fill: "forwards" }).finished;
  };

  // Plocha se rozpadne na čtverečky od středu ven, s trochou náhody
  const dissolve = () => new Promise((resolve) => {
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

  // Počkáme na písmo (max. 700 ms), ať "OS" naskočí rovnou ve správném fontu
  const fontsReady = Promise.race([document.fonts?.ready ?? Promise.resolve(), wait(700)]);

  fontsReady
    .then(() => { showUi(); counter(); return fly(); })
    .then(() => !finished && snap())
    .then(() => !finished && glitch())
    .then(() => wait(120))
    .then(() => {
      if (finished) return;
      root.classList.add("intro-out");
      return Promise.all([land(), wait(150).then(dissolve)]);
    })
    .then(finish, finish);
})();
