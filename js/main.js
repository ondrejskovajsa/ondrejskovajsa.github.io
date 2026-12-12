// Drobnosti stránky: rok v patičce, stín hlavičky, objevování sekcí, kopírování e-mailu, zvuky
document.documentElement.classList.add("js");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

document.getElementById("year").textContent = new Date().getFullYear();
// odkazy na projekty nesou ?lang=en podle jazyka (js/jazyk.js); návrat z projektu je porovnává bez něj
function bezJazyka(h) { return h.replace(/[?&]lang=(cs|en)$/, ""); }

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
      label.textContent = T("Zkopírováno", "Copied");
      window.zvuk?.play("chime");
      btn.classList.add("done");
    } catch {
      label.textContent = T("Kopírování nejde", "Copying failed");
    }
    setTimeout(() => { label.textContent = T("Kopírovat", "Copy"); btn.classList.remove("done"); }, 2000);
  });
});

// ---------- Zvuky (js/zvuk.js) ----------
const zvuk = window.zvuk;
const sndBtn = document.getElementById("snd");
if (zvuk && sndBtn) {
  const show = (on) => {
    sndBtn.setAttribute("aria-pressed", String(on));
    sndBtn.title = on ? T("Zvuky webu: zapnuté", "Site sounds: on") : T("Zvuky webu: vypnuté", "Site sounds: off");
  };
  show(zvuk.on);
  zvuk.onChange(show);
  document.addEventListener("jazyk", () => show(zvuk.on));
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
      musBtn.title = on ? T("Hudba: zapnutá", "Music: on") : T("Hudba: vypnutá", "Music: off");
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
    document.addEventListener("jazyk", () => showMus(zvuk.music));
    musBtn.addEventListener("click", () => zvuk.toggleMusic());
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !raf) raf = requestAnimationFrame(draw); });
  }

  // Najetí myší: jemné ťuknutí, každý typ prvku trochu jinak vysoko
  const HOVER = [
    [".kr-sipka", 1.05],
    [".kr-snimek a", 0.9],
    [".app-nazev, a.wk-go", 0.8],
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
    let idx = 0, busy = null, oznac = null;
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
      oznac?.();
      if (announce) live.textContent = `${idx + 1} ${T("z", "of")} ${slides.length}: ${nxt.querySelector("b").textContent}`;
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
    // seznam webů vedle (široká obrazovka): najetí, kliknutí nebo Tab ukáže vybraný web
    const seznam = document.createElement("ol");
    seznam.className = "weby-seznam";
    const tl = slides.map((sl, i) => {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "app-nazev", textContent: sl.querySelector("b").textContent });
      if (sl.dataset.obor) b.append(Object.assign(document.createElement("span"), { textContent: T(sl.dataset.obor, sl.dataset.oborEn || sl.dataset.obor) }));
      let ceka = 0;
      const ukaz = () => { clearTimeout(ceka); show(i, 1, false); };
      b.addEventListener("click", ukaz);
      b.addEventListener("focus", () => { if (b.matches(":focus-visible")) ukaz(); });
      b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { clearTimeout(ceka); ceka = setTimeout(ukaz, 140); } });
      b.addEventListener("pointerleave", () => clearTimeout(ceka));
      const li = document.createElement("li");
      li.append(b); seznam.append(li);
      return b;
    });
    box.before(seznam);
    oznac = () => tl.forEach((b, i) => b.setAttribute("aria-pressed", i === idx));
    oznac();
    // přepnutí jazyka: obor u webu (názvy firem zůstávají)
    document.addEventListener("jazyk", () => tl.forEach((b, i) => {
      const o = slides[i].dataset, sp = b.querySelector("span");
      if (sp) sp.textContent = T(o.obor, o.oborEn || o.obor);
    }));
    // po návratu z některého webu ukázat právě ten
    const back = window.navrat?.pos?.href;
    const from = back ? slides.findIndex((s) => bezJazyka(s.querySelector("a").href) === back) : -1;
    if (from > 0) show(from, 0, false);
  }
}

// ---------- Aplikace: najetí, kliknutí nebo Tab vybere, vpravo se ukáže model a popis ----------
// Název jen přepíná, aplikaci otevírá až odkaz „Otevřít“.
{
  const apps = [...document.querySelectorAll(".app")];
  const siroke = window.matchMedia("(min-width: 981px) and (hover: hover)"); // stejné jako v css/style.css
  let ceka = 0;
  const vyber = (app) => {
    clearTimeout(ceka);
    for (const x of apps) {
      x.classList.toggle("on", x === app);
      x.querySelector(".app-nazev")?.setAttribute("aria-pressed", x === app);
    }
  };
  const start = apps.find((x) => bezJazyka(x.querySelector("a").href) === window.navrat?.pos?.href) || apps[0];
  for (const app of apps) {
    // krátká prodleva: šikmá cesta myši k popisu vpravo cestou nepřepne jinou aplikaci
    app.addEventListener("pointerenter", () => { if (!siroke.matches) return; clearTimeout(ceka); ceka = setTimeout(vyber, 90, app); });
    app.addEventListener("pointerleave", () => clearTimeout(ceka));
    app.addEventListener("focusin", () => { if (siroke.matches) vyber(app); });
    app.querySelector("h4").addEventListener("click", () => { if (siroke.matches) vyber(app); });
  }
  // na široké obrazovce je název tlačítko, v úzkých řádcích jen nadpis (odkaz je celý řádek)
  const uprav = () => {
    for (const app of apps) {
      const h = app.querySelector("h4");
      h.dataset.nazevCs ||= h.textContent;
      const nazev = T(h.dataset.nazevCs, h.dataset.nazevEn || h.dataset.nazevCs);
      if (siroke.matches) h.innerHTML = `<button class="app-nazev" type="button">${nazev}</button>`;
      else h.textContent = nazev;
    }
    vyber(siroke.matches ? apps.find((x) => x.classList.contains("on")) || start : null);
  };
  if (apps.length) { uprav(); siroke.addEventListener("change", uprav); document.addEventListener("jazyk", uprav); }
}

// ---------- Návrat z projektu ----------
// Při kliknutí na projekt si zapamatujeme, kde na stránce byl (sessionStorage platí jen v tomhle panelu).
const isProject = (u) => u.hostname.endsWith(".ondrejskovajsa.cz") || (u.origin === location.origin && u.pathname.startsWith("/projekty/"));
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href]");
  if (!a) return;
  let u; try { u = new URL(a.href, location.href); } catch { return; }
  if (!isProject(u)) return;
  try { sessionStorage.setItem("navrat", JSON.stringify({ href: bezJazyka(a.href), top: a.getBoundingClientRect().top, y: scrollY, t: Date.now() })); } catch {}
});
// Po návratu (bez úvodu, viz <head>) posunout stránku zpět; dokud se nenačte písmo a obrázky, pozice se ještě doladí,
// ale jen pokud mezitím člověk sám neposunul.
if (window.navrat?.pos) {
  const p = window.navrat.pos;
  let touched = false;
  for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(t, () => (touched = true), { once: true, passive: true });
  const restore = () => {
    if (touched) return;
    const el = [...document.querySelectorAll("a[href]")].find((a) => bezJazyka(a.href) === p.href);
    const y = el ? el.getBoundingClientRect().top + scrollY - p.top : p.y;
    scrollTo({ top: Math.max(0, y), behavior: "instant" });
  };
  restore();
  document.fonts?.ready.then(restore);
  addEventListener("load", restore, { once: true });
}

// ---------- Menu: zvýrazní sekci, která je právě na obrazovce ----------
{
  const odkazy = [...document.querySelectorAll('.nav a[href^="#"]')];
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    const a = odkazy.find((x) => x.hash === "#" + e.target.id);
    if (!e.isIntersecting) return a.removeAttribute("aria-current");
    odkazy.forEach((x) => x.removeAttribute("aria-current")); // na rozhraní dvou sekcí svítí jen ta nová
    a.setAttribute("aria-current", "true");
  }), { rootMargin: "-40% 0px -59% 0px" });
  odkazy.forEach((a) => { const c = document.querySelector(a.hash); if (c) io.observe(c); });
}
