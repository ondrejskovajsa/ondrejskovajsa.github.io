// Okraje obrazovky jako zakřivený válec (6g-studio.com): u horního a dolního okraje
// se obsah rozjíždí od středu – co je vlevo, jede doleva, co je vpravo, doprava,
// tím víc, čím dál od středu leží. Zespodu tak přijíždí zvenku ke středu,
// nahoře odjíždí od středu ven.
// Rozmazání je jen vodorovné (jako při rychlém pohybu) s lehkým barevným rozdvojením.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const sel = ".hero-text, .keys, .sec-head, .card, .about-in > *, .contact .wrap > *";
  const LEVELS = 12; // připravené stupně pohybového rozmazání
  let els = [], queued = false;

  const header = () => document.querySelector(".top")?.offsetHeight || 68;

  // SVG filtry: vodorovné rozmazání + červená a modrá složka posunuté do stran
  function buildFilters() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    let html = "";
    for (let k = 1; k <= LEVELS; k++) {
      const t = k / LEVELS, b = (t * 16).toFixed(1), o = (t * 9).toFixed(1);
      html += `<filter id="pohyb-${k}" x="-40%" y="-10%" width="180%" height="120%" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="${b} 0" result="b"/>
        <feOffset in="b" dx="${o}" result="r0"/><feColorMatrix in="r0" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
        <feColorMatrix in="b" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
        <feOffset in="b" dx="-${o}" result="b0"/><feColorMatrix in="b0" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="bl"/>
        <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="bl" mode="screen"/>
      </filter>`;
    }
    svg.innerHTML = html;
    document.body.prepend(svg);
  }

  function clear(el) {
    if (!el._smear) return;
    el.style.translate = el.style.filter = el.style.opacity = "";
    el._smear = false;
  }

  function update() {
    queued = false;
    if (reduce.matches) { els.forEach(clear); return; }
    const vh = innerHeight, vw = innerWidth, top = header();
    const band = Math.max(100, vh * 0.17);
    // poloha se měří bez vlastního posunu
    for (const el of els) if (el._smear) el.style.translate = "";
    const rects = els.map((el) => el.getBoundingClientRect());
    els.forEach((el, i) => {
      const r = rects[i];
      if (r.bottom < top - 80 || r.top > vh + 80) { clear(el); return; }
      // rozhoduje střed té části prvku, která je opravdu vidět
      const vt = Math.max(r.top, top), vb = Math.min(r.bottom, vh);
      const c = vb > vt ? (vt + vb) / 2 : r.top < top ? top : vh;
      const d = Math.min(c - top, vh - c);
      let s = Math.min(1, Math.max(0, 1 - d / band));
      if (s <= 0.001) { clear(el); return; }
      s = s * s * (3 - 2 * s);
      // posun úměrný vzdálenosti od středu obrazovky (vlevo doleva, vpravo doprava)
      const off = (r.left + r.width / 2 - vw / 2) / (vw / 2);
      el.style.translate = `${(off * s * vw * 0.42).toFixed(1)}px 0`;
      const k = Math.round(s * LEVELS);
      el.style.filter = k ? `url(#pohyb-${k})` : "";
      // prvek, který ještě čeká na animaci objevení, nechá průhlednost na ní
      el.style.opacity = el.classList.contains("reveal") && !el.classList.contains("in") ? "" : (1 - s * 0.75).toFixed(3);
      el._smear = true;
    });
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };

  function init() {
    els = [...document.querySelectorAll(sel)];
    buildFilters();
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    reduce.addEventListener?.("change", queue);
    queue();
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", init) : init();
})();
