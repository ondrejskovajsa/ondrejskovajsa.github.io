// Drobnosti stránky: rok v patičce, stín hlavičky, objevování sekcí, 3D náklon karet, kopírování e-mailu, zvuky
document.documentElement.classList.add("js");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

document.getElementById("year").textContent = new Date().getFullYear();

// Hlavička dostane linku, jakmile se stránka posune
const header = document.querySelector(".top");
const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// Plynulé objevení nadpisů, karet a textů při posouvání
const revealEls = document.querySelectorAll(".sec-head, .card, .about-in > *, .contact h2, .contact-lead, .mail-row, .links");
revealEls.forEach((el) => el.classList.add("reveal"));
if ("IntersectionObserver" in window && !reduceMotion) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      // Karty vedle sebe naskakují s malým zpožděním
      const i = [...e.target.parentElement.children].indexOf(e.target);
      e.target.style.transitionDelay = e.target.classList.contains("card") ? `${(i % 3) * 80}ms` : "";
      e.target.classList.add("in");
      if (e.target.classList.contains("sec-head")) window.zvuk?.play("reveal");
      io.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -8% 0px" });
  revealEls.forEach((el) => io.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add("in"));
}

// Karty projektů: jemný 3D náklon a světlo pod kurzorem
if (!reduceMotion && window.matchMedia("(hover: hover)").matches) {
  document.querySelectorAll(".card").forEach((card) => {
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      card.style.setProperty("--mx", `${x * 100}%`);
      card.style.setProperty("--my", `${y * 100}%`);
      card.style.transitionDelay = "0ms";
      card.style.transform = `rotateX(${(0.5 - y) * 7}deg) rotateY(${(x - 0.5) * 9}deg) translateZ(0)`;
    });
    card.addEventListener("pointerleave", () => { card.style.transform = ""; });
  });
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

  // Najetí myší: jemné ťuknutí, každý typ prvku trochu jinak vysoko
  const HOVER = [
    [".card", 0.8],
    [".tech li", 1.25],
    [".nav a, .snd, .logo", 1.1],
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
