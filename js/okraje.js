// Okraje obrazovky: obsah, který se blíží k hornímu nebo dolnímu okraji,
// se prohne dozadu, protáhne, rozmaže a barevně rozdvojí (inspirace 6g-studio.com).
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const sel = ".hero-text, .keys, .sec-head, .card, .about-in > *, .contact .wrap > *";
  let els = [];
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
    const band = Math.max(110, vh * 0.2);
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.bottom < -50 || r.top > vh + 50) { clear(el); continue; }
      // u vysokých bloků se měří okraj, který je blíž ke kraji obrazovky
      const tall = r.height > vh * 0.5;
      const yTop = tall ? r.top + vh * 0.25 : r.top + r.height / 2;
      const yBot = tall ? r.bottom - vh * 0.25 : r.top + r.height / 2;
      let sTop = Math.min(1, Math.max(0, 1 - (yTop - top) / band));
      let sBot = Math.min(1, Math.max(0, 1 - (vh - yBot) / band));
      const up = sTop >= sBot;
      let s = up ? sTop : sBot;
      if (s <= 0.001) { clear(el); continue; }
      s = s * s * (3 - 2 * s); // změkčení náběhu
      const dir = up ? 1 : -1;
      el.style.transformOrigin = up ? "50% 100%" : "50% 0%";
      el.style.rotate = `x ${(-dir * s * 34).toFixed(2)}deg`;
      el.style.scale = `1 ${(1 + s * 0.32).toFixed(3)}`;
      const blur = (s * 5).toFixed(2), off = (s * 6).toFixed(1);
      el.style.filter = `blur(${blur}px) drop-shadow(0 ${-dir * off}px 0 rgba(255,106,61,${(s * 0.45).toFixed(2)})) drop-shadow(0 ${dir * off}px 0 rgba(90,120,255,${(s * 0.4).toFixed(2)}))`;
      // prvek, který ještě čeká na animaci objevení, nechá průhlednost na ní
      el.style.opacity = el.classList.contains("reveal") && !el.classList.contains("in") ? "" : (1 - s * 0.55).toFixed(3);
      el._smear = true;
    }
  }

  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };

  function init() {
    els = [...document.querySelectorAll(sel)];
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    reduce.addEventListener?.("change", queue);
    queue();
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", init) : init();
})();
