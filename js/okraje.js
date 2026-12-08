// Okraje obrazovky jako na 6g-studio.com: co se blíží k hornímu nebo dolnímu
// okraji, okraj „nasaje“ – obraz se ke kraji protáhne do šmouhy, zúží se,
// barvy se rozejdou (duhový lem) a rozmaže se.
//
// Chrome/Edge: skutečná deformace po pixelech – SVG filtr s posunovací mapou
// (feDisplacementMap) jako backdrop-filter na pruzích u okrajů. Každý barevný
// kanál se posune trochu jinak, proto ten duhový lem.
// Ostatní prohlížeče backdrop-filter s SVG filtrem neumí, tam se deformují
// celé bloky obsahu (perspektiva, protažení, barevné stíny).
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const SVGNS = "http://www.w3.org/2000/svg";
  const header = () => document.querySelector(".top")?.offsetHeight || 68;
  const pixelWarp = /Chrome\/|Edg\//.test(navigator.userAgent) && !/Firefox|FxiOS|CriOS/.test(navigator.userAgent) && CSS.supports("backdrop-filter", "url(#a)");

  /* ---------- 1) deformace po pixelech ---------- */
  let svg, warps = [];

  // mapa: R = posun do strany, G = posun nahoru/dolů (0,5 = beze změny)
  function mapUrl(w, h, down, A, B, S) {
    const mw = 192, mh = 96, c = document.createElement("canvas");
    c.width = mw; c.height = mh;
    const g = c.getContext("2d"), img = g.createImageData(mw, mh), d = img.data;
    for (let y = 0; y < mh; y++) {
      const e = down ? y / (mh - 1) : 1 - y / (mh - 1); // 0 = u kraje, 1 = vnitřní okraj pruhu
      const k = (1 - e) * (1 - e);
      const dy = (down ? 1 : -1) * A * k; // u kraje se bere obraz z hloubky pruhu -> protažení
      for (let x = 0; x < mw; x++) {
        const xn = (x / (mw - 1)) * 2 - 1;
        const dx = B * xn * k; // bere se dál od středu -> obsah se u kraje zužuje
        const i = (y * mw + x) * 4;
        d[i] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + dx / S)));
        d[i + 1] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + dy / S)));
        d[i + 2] = 128; d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL("image/png");
  }

  function filterMarkup(id, url, w, h, S) {
    const ch = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const scales = [S, S * 1.07, S * 1.14]; // R, G, B se posunou různě daleko
    return `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feImage href="${url}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
      ${scales.map((s, i) => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${s.toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="d${i}"/>
      <feColorMatrix in="d${i}" type="matrix" values="${ch[i][0]} 0 0 0 0  0 ${ch[i][1]} 0 0 0  0 0 ${ch[i][2]} 0 0  0 0 0 1 0" result="c${i}"/>`).join("")}
      <feBlend in="c0" in2="c1" mode="screen" result="rg"/>
      <feBlend in="rg" in2="c2" mode="screen"/>
    </filter>`;
  }

  function buildWarp() {
    const w = innerWidth, vh = innerHeight;
    const h = Math.round(Math.min(180, Math.max(100, vh * 0.17)));
    const A = h * 0.47, B = Math.min(40, w * 0.02), S = 2.3 * Math.max(A, B);
    svg.innerHTML = filterMarkup("okraj-n", mapUrl(w, h, true, A, B, S), w, h, S) + filterMarkup("okraj-d", mapUrl(w, h, false, A, B, S), w, h, S);
    for (const el of warps) {
      el.style.height = `${h}px`;
      const f = `url(#${el.dataset.f})`;
      // změna id vynutí přepočet filtru po resize
      el.style.backdropFilter = el.style.webkitBackdropFilter = "none";
      requestAnimationFrame(() => { el.style.backdropFilter = el.style.webkitBackdropFilter = f; });
    }
  }

  function initWarp() {
    svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    document.body.prepend(svg);
    for (const [sel, f] of [[".edge-top", "okraj-n"], [".edge-bot", "okraj-d"]]) {
      const edge = document.querySelector(sel);
      if (!edge) continue;
      const u = document.createElement("u");
      u.className = "edge-warp"; u.dataset.f = f;
      edge.prepend(u); // pod vrstvami rozmazání
      warps.push(u);
    }
    document.documentElement.classList.add("okraj-warp");
    let t;
    addEventListener("resize", () => { clearTimeout(t); t = setTimeout(buildWarp, 150); });
    buildWarp();
  }

  /* ---------- 2) záloha: deformace celých bloků ---------- */
  const sel = ".hero-text, .keys, .sec-head, .card, .about-in > *, .contact .wrap > *";
  let els = [], parents = [], queued = false;

  function clear(el) {
    if (!el._smear) return;
    el.style.rotate = el.style.scale = el.style.filter = el.style.transformOrigin = el.style.opacity = "";
    el._smear = false;
  }

  function update() {
    queued = false;
    if (reduce.matches) { els.forEach(clear); return; }
    const vh = innerHeight, top = header(), band = Math.max(100, vh * 0.19);
    for (const p of parents) p.style.perspectiveOrigin = `50% ${(top + (vh - top) / 2 - p.getBoundingClientRect().top).toFixed(0)}px`;
    // poloha se měří bez vlastní deformace, jinak by se efekt sám zesiloval
    for (const el of els) if (el._smear) el.style.rotate = el.style.scale = "";
    const rects = els.map((el) => el.getBoundingClientRect());
    els.forEach((el, i) => {
      const r = rects[i];
      if (r.bottom < top - 80 || r.top > vh + 80) { clear(el); return; }
      const vt = Math.max(r.top, top), vb = Math.min(r.bottom, vh);
      const c = vb > vt ? (vt + vb) / 2 : r.top < top ? top : vh;
      const up = c - top < vh - c;
      let s = Math.min(1, Math.max(0, 1 - (up ? c - top : vh - c) / band));
      if (s <= 0.001) { clear(el); return; }
      s = Math.pow(s * s * (3 - 2 * s), 1.5);
      const dir = up ? 1 : -1;
      el.style.transformOrigin = up ? "50% 100%" : "50% 0%";
      el.style.rotate = `x ${(dir * s * 58).toFixed(2)}deg`;
      el.style.scale = `${(1 - s * 0.08).toFixed(3)} ${(1 + s * 1.15).toFixed(3)}`;
      const off = s * 14;
      el.style.filter = `blur(${(s * 4.5).toFixed(2)}px)` +
        ` drop-shadow(0 ${(-dir * off).toFixed(1)}px ${(s * 6).toFixed(1)}px rgba(255,110,50,${(s * 0.75).toFixed(2)}))` +
        ` drop-shadow(0 ${(-dir * off * 0.5).toFixed(1)}px ${(s * 4).toFixed(1)}px rgba(255,210,90,${(s * 0.5).toFixed(2)}))` +
        ` drop-shadow(0 ${(dir * off * 0.45).toFixed(1)}px ${(s * 5).toFixed(1)}px rgba(80,130,255,${(s * 0.65).toFixed(2)}))`;
      el.style.opacity = el.classList.contains("reveal") && !el.classList.contains("in") ? "" : (1 - s * 0.4).toFixed(3);
      el._smear = true;
    });
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };

  function initBlocks() {
    els = [...document.querySelectorAll(sel)];
    parents = [...new Set(els.map((el) => el.parentElement))];
    for (const p of parents) p.style.perspective = "900px";
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    reduce.addEventListener?.("change", queue);
    queue();
  }

  function init() {
    if (reduce.matches) return;
    pixelWarp ? initWarp() : initBlocks();
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", init) : init();
})();
