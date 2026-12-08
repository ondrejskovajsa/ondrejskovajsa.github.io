// Drobnosti stránky: rok v patičce, stín hlavičky, objevování sekcí, kopírování e-mailu, zvuky
document.documentElement.classList.add("js");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

document.getElementById("year").textContent = new Date().getFullYear();

// Hlavička dostane linku, jakmile se stránka posune
const header = document.querySelector(".top");
const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// Plynulé objevení nadpisů, karet a textů při posouvání
const revealEls = document.querySelectorAll(".sec-head, .wk, .about-in > *, .contact h2, .contact-lead, .mail-row, .links");
revealEls.forEach((el) => el.classList.add("reveal"));
if ("IntersectionObserver" in window && !reduceMotion) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      if (e.target.classList.contains("sec-head")) window.zvuk?.play("reveal");
      io.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -8% 0px" });
  revealEls.forEach((el) => io.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add("in"));
}

// Kopírování e-mailu
document.querySelectorAll("[data-copy]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const label = btn.querySelector("span");
    try {
      await navigator.clipboard.writeText(btn.dataset.copy);
      label.textContent = "Zkopírováno";
      window.zvuk?.play("chime");
      btn.classList.add("done");
    } catch {
      label.textContent = "Kopírování nejde";
    }
    setTimeout(() => { label.textContent = "Kopírovat"; btn.classList.remove("done"); }, 2000);
  });
});

// ---------- Zvuky (js/zvuk.js) ----------
const zvuk = window.zvuk;
const sndBtn = document.getElementById("snd");
if (zvuk && sndBtn) {
  const show = (on) => {
    sndBtn.setAttribute("aria-pressed", String(on));
    sndBtn.title = on ? "Zvuky webu: zapnuté" : "Zvuky webu: vypnuté";
  };
  show(zvuk.on);
  zvuk.onChange(show);
  sndBtn.addEventListener("click", () => zvuk.toggle());

  // Hudba: vlastní tlačítko s vlnkou. Hraje-li hudba, vlnka se vlní podle její hlasitosti, jinak je to pomlčka.
  const musBtn = document.getElementById("mus");
  if (musBtn && zvuk.setMusic) {
    const cv = musBtn.querySelector("canvas"), g = cv.getContext("2d");
    const W = 30, H = 20, dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr; g.scale(dpr, dpr);
    let amp = 0, lvl = 0, raf = 0, t0 = performance.now();
    const showMus = (on) => {
      musBtn.setAttribute("aria-pressed", String(on));
      musBtn.title = on ? "Hudba: zapnutá" : "Hudba: vypnutá";
      if (!raf) raf = requestAnimationFrame(draw);
    };
    function draw(now) {
      raf = 0;
      const playing = zvuk.music ? zvuk.musicLevel() : 0;
      lvl += (playing - lvl) * 0.25;                                     // rychle sleduje beat
      const target = zvuk.music && playing > 0.002 ? 0.35 + lvl * 1.6 : 0; // hraje → vlní se, jinak pomlčka
      amp += (Math.min(1, target) - amp) * 0.12;
      const t = (now - t0) / 1000;
      g.clearRect(0, 0, W, H);
      g.strokeStyle = getComputedStyle(musBtn).color;
      g.lineWidth = 1.8; g.lineCap = "round"; g.lineJoin = "round";
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const x = i / 40, env = Math.sin(Math.PI * x) ** 2;              // uprostřed nejvíc, na krajích rovně
        const wave = Math.sin(x * 14 - t * 9) * 0.7 + Math.sin(x * 23 + t * 6) * 0.3;
        g.lineTo(2 + x * (W - 4), H / 2 + wave * env * amp * (H / 2 - 2));
      }
      g.stroke();
      // dokud se něco hýbe, kreslí dál; vypnutá a usazená pomlčka nic nestojí
      if (zvuk.music || amp > 0.01) raf = requestAnimationFrame(draw);
    }
    showMus(zvuk.music);
    zvuk.onMusic(showMus);
    musBtn.addEventListener("click", () => zvuk.toggleMusic());
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !raf) raf = requestAnimationFrame(draw); });
  }

  // Najetí myší: jemné ťuknutí, každý typ prvku trochu jinak vysoko
  const HOVER = [
    [".wk-link", 0.8],
    [".tech li", 1.25],
    [".nav a, .snd, .mus, .logo", 1.1],
    [".btn, .copy, .keys-sound, .links a, .mail, .sec-head a", 1],
  ];
  const sel = HOVER.map(([q]) => q).join(", ");
  let lastEl = null;
  if (window.matchMedia("(hover: hover)").matches) {
    document.addEventListener("pointerover", (e) => {
      if (e.pointerType !== "mouse") return;
      const el = e.target.closest?.(sel);
      if (el === lastEl) return;
      lastEl = el;
      if (!el) return;
      const pitch = HOVER.find(([q]) => el.matches(q))?.[1] ?? 1;
      zvuk.play("tick", { pitch: pitch * (0.97 + Math.random() * 0.06) });
    });
  }

  // Kliknutí na odkazy a tlačítka (přepínač zvuku a kopírování mají vlastní zvuk)
  document.addEventListener("click", (e) => {
    const el = e.target.closest?.("a, button");
    if (!el || el.matches("#snd, .copy, .keys-sound, .intro-enter, .intro-mute")) return;
    zvuk.play("tap");
  });
}

// ---------- Návrat z projektu ----------
// Při kliknutí na projekt si zapamatujeme, kde na stránce byl (sessionStorage platí jen v tomhle panelu).
const isProject = (u) => u.hostname.endsWith(".ondrejskovajsa.cz") || (u.origin === location.origin && u.pathname.startsWith("/projekty/"));
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href]");
  if (!a) return;
  let u; try { u = new URL(a.href, location.href); } catch { return; }
  if (!isProject(u)) return;
  try { sessionStorage.setItem("navrat", JSON.stringify({ href: a.href, top: a.getBoundingClientRect().top, y: scrollY, t: Date.now() })); } catch {}
});
// Po návratu (bez úvodu, viz <head>) posunout stránku zpět; dokud se nenačte písmo a obrázky, pozice se ještě doladí,
// ale jen pokud mezitím člověk sám neposunul.
if (window.navrat?.pos) {
  const p = window.navrat.pos;
  let touched = false;
  for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(t, () => (touched = true), { once: true, passive: true });
  const restore = () => {
    if (touched) return;
    const el = [...document.querySelectorAll("a[href]")].find((a) => a.href === p.href);
    const y = el ? el.getBoundingClientRect().top + scrollY - p.top : p.y;
    scrollTo({ top: Math.max(0, y), behavior: "instant" });
  };
  restore();
  document.fonts?.ready.then(restore);
  addEventListener("load", restore, { once: true });
}
