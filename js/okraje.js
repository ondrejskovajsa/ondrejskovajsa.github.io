// Okraje obrazovky: obsah, který se blíží k hornímu nebo dolnímu okraji,
// se v perspektivě odkloní, zúží a protáhne ke kraji, rozmaže a barevně rozdvojí
// – jako by ho okraj nasával (inspirace 6g-studio.com).
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const sel = ".hero-text, .keys, .sec-head, .card, .about-in > *, .contact .wrap > *";
  let els = [], parents = [];
  let queued = false;

  const header = () => document.querySelector(".top")?.offsetHeight || 68;

  function clear(el) {
    if (!el._smear) return;
    el.style.rotate = el.style.scale = el.style.filter = el.style.transformOrigin = el.style.opacity = "";
    el._smear = false;
  }

  function update() {
    queued = false;
    if (reduce.matches) { els.forEach(clear); return; }
    const vh = innerHeight;
    const top = header();
    const band = Math.max(100, vh * 0.19);
    // společný úběžník všech prvků = střed obrazovky, jako kamera uprostřed válce
    for (const p of parents) p.style.perspectiveOrigin = `50% ${(top + (vh - top) / 2 - p.getBoundingClientRect().top).toFixed(0)}px`;
    // poloha se měří bez vlastní deformace, jinak by se efekt sám zesiloval
    for (const el of els) if (el._smear) el.style.rotate = el.style.scale = "";
    const rects = els.map((el) => el.getBoundingClientRect());
    els.forEach((el, i) => {
      const r = rects[i];
      if (r.bottom < top - 80 || r.top > vh + 80) { clear(el); return; }
      // rozhoduje střed té části prvku, která je opravdu vidět
      const vt = Math.max(r.top, top), vb = Math.min(r.bottom, vh);
      const c = vb > vt ? (vt + vb) / 2 : r.top < top ? top : vh;
      const up = c - top < vh - c;
      let s = Math.min(1, Math.max(0, 1 - (up ? c - top : vh - c) / band));
      if (s <= 0.001) { clear(el); return; }
      s = s * s * (3 - 2 * s);
      s = Math.pow(s, 1.5); // efekt se soustředí až těsně u kraje
      const dir = up ? 1 : -1;
      // kotva na straně dál od kraje: prvek se natahuje směrem ke kraji
      el.style.transformOrigin = up ? "50% 100%" : "50% 0%";
      el.style.rotate = `x ${(dir * s * 58).toFixed(2)}deg`;
      el.style.scale = `${(1 - s * 0.08).toFixed(3)} ${(1 + s * 1.15).toFixed(3)}`;
      const blur = (s * 4.5).toFixed(2), off = s * 14;
      el.style.filter =
        `blur(${blur}px)` +
        ` drop-shadow(0 ${(-dir * off).toFixed(1)}px ${(s * 6).toFixed(1)}px rgba(255,110,50,${(s * 0.75).toFixed(2)}))` +
        ` drop-shadow(0 ${(-dir * off * 0.5).toFixed(1)}px ${(s * 4).toFixed(1)}px rgba(255,210,90,${(s * 0.5).toFixed(2)}))` +
        ` drop-shadow(0 ${(dir * off * 0.45).toFixed(1)}px ${(s * 5).toFixed(1)}px rgba(80,130,255,${(s * 0.65).toFixed(2)}))`;
      // prvek, který ještě čeká na animaci objevení, nechá průhlednost na ní
      el.style.opacity = el.classList.contains("reveal") && !el.classList.contains("in") ? "" : (1 - s * 0.4).toFixed(3);
      el._smear = true;
    });
  }

  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };

  function init() {
    els = [...document.querySelectorAll(sel)];
    parents = [...new Set(els.map((el) => el.parentElement))];
    for (const p of parents) p.style.perspective = "900px";
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    reduce.addEventListener?.("change", queue);
    queue();
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", init) : init();
})();
