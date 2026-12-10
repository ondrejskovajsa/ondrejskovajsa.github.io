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
const revealEls = document.querySelectorAll(".sec-head, .wk, .about-in > *, .postup-in > h2, .kroky li, .contact h2, .contact-lead, .mail-row, .tel, .links");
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
    [".kr-sipka", 1.05],
    [".kr-snimek a", 0.9],
    ["a.wk-link", 0.8],
    [".tech li", 1.25],
    [".nav a, .snd, .mus, .logo", 1.1],
    [".btn, .copy, .keys-sound, .links a, .mail, .tel, .sec-head a", 1],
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

// ---------- Weby pro firmy: svislý přepínač (šipka nahoru / náhled / šipka dolů) ----------
{
  const box = document.querySelector(".wk-karusel");
  if (box) {
    const slides = [...box.querySelectorAll(".kr-snimek")];
    const count = box.querySelector(".kr-pocet b");
    const live = box.querySelector(".kr-hlas");
    const pad = (n) => String(n).padStart(2, "0");
    let idx = 0, busy = null;
    const mark = (i, on) => {
      slides[i].classList.toggle("is-on", on);
      slides[i].toggleAttribute("aria-hidden", !on);
      slides[i].querySelector("a").tabIndex = on ? 0 : -1;
    };
    const show = (next, dir, announce = true) => {
      next = (next + slides.length) % slides.length;
      if (next === idx) return;
      const cur = slides[idx], nxt = slides[next];
      if (busy) busy.forEach((an) => an.finish());
      mark(idx, false); mark(next, true);
      const hadFocus = cur.contains(document.activeElement);
      idx = next;
      count.textContent = pad(idx + 1);
      if (announce) live.textContent = `${idx + 1} z ${slides.length}: ${nxt.querySelector("b").textContent}`;
      if (hadFocus) nxt.querySelector("a").focus({ preventScroll: true });
      document.dispatchEvent(new CustomEvent("kr-zmena", { detail: { idx, dir } })); // 3D štos oken (js/modely.js)
      if (!dir) return;
      cur.classList.add("is-out");
      const opt = { duration: reduceMotion ? 220 : 650, easing: "cubic-bezier(.7, 0, .2, 1)" };
      // s 3D štosem se celý snímek nevysouvá (pohyb dělají okna ve 3D), jen popisek prolne s malým posunem
      const d3 = box.querySelector(".kr-okno").classList.contains("is-3d") ? 16 : null;
      const out = reduceMotion ? [{ opacity: 1 }, { opacity: 0 }] : d3 ? [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateY(${-dir * d3}px)` }] : [{ transform: "translateY(0)" }, { transform: `translateY(${-dir * 100}%)` }];
      const inn = reduceMotion ? [{ opacity: 0 }, { opacity: 1 }] : d3 ? [{ opacity: 0, transform: `translateY(${dir * d3}px)` }, { opacity: 1, transform: "none" }] : [{ transform: `translateY(${dir * 100}%)` }, { transform: "translateY(0)" }];
      const a1 = cur.animate(out, opt);
      const a2 = nxt.animate(inn, opt);
      busy = [a1, a2];
      a2.finished.catch(() => {}).then(() => { cur.classList.remove("is-out"); if (busy && busy[1] === a2) busy = null; });
    };
    box.querySelectorAll(".kr-sipka").forEach((b) => b.addEventListener("click", () => show(idx + +b.dataset.smer, +b.dataset.smer)));
    box.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const d = e.key === "ArrowUp" ? 1 : -1; // šipka nahoru = další web (číslo roste), stejně jako tlačítka
      show(idx + d, d);
    });
    // přejetí prstem do strany po náhledu (svislý tah nechává posun stránky): jen rychlý a výrazný tah
    let sy = 0, sx = 0, st = 0;
    const okno = box.querySelector(".kr-okno");
    okno.addEventListener("touchstart", (e) => { sy = e.touches[0].clientY; sx = e.touches[0].clientX; st = Date.now(); }, { passive: true });
    okno.addEventListener("touchend", (e) => {
      const dy = e.changedTouches[0].clientY - sy, dx = e.changedTouches[0].clientX - sx;
      if (Date.now() - st < 400 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) show(idx + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    }, { passive: true });
    // po návratu z některého webu ukázat právě ten
    const back = window.navrat?.pos?.href;
    const from = back ? slides.findIndex((s) => s.querySelector("a").href === back) : -1;
    if (from > 0) show(from, 0, false);
  }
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
