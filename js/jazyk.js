// Přepínání jazyka (čeština / angličtina). Načítá se v <head> dřív než ostatní skripty.
// HTML: anglický text je přímo u prvku: data-en="…" nahradí obsah, data-en-aria-label, data-en-title,
// data-en-alt, data-en-content a data-en-aria-roledescription nahradí atribut. Český originál zůstává v HTML.
// Skripty: T("česky", "anglicky") vrátí text v aktuálním jazyce; L(…) vrací objekt, který se převede na text
// až při vypsání (hodí se do popisků, které se po přepnutí kreslí znovu). Po přepnutí přijde událost „jazyk“.
// Volba se pamatuje v localStorage; bez ní se řídí jazykem prohlížeče (vyhledávače vidí češtinu).
(() => {
  const ATR = ["aria-label", "title", "alt", "content", "aria-roledescription"];
  const SEL = ["[data-en]", ...ATR.map((a) => `[data-en-${a}]`)].join(",");
  let lang = "cs";
  try {
    const ulozeny = localStorage.getItem("jazyk");
    if (ulozeny === "cs" || ulozeny === "en") lang = ulozeny;
    else if (!/bot|crawl|spider|slurp|lighthouse/i.test(navigator.userAgent)) {
      const jazyky = navigator.languages?.length ? navigator.languages : [navigator.language || "cs"];
      lang = jazyky.some((l) => /^(cs|sk)\b/i.test(l)) ? "cs" : "en";
    }
  } catch {}
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "cs" || q === "en") lang = q;

  const T = (cs, en) => (lang === "en" ? en : cs);
  const L = (cs, en) => ({ toString: () => T(cs, en) });
  const puvodni = new WeakMap(); // prvek → český obsah a atributy

  function preloz(koren = document) {
    document.documentElement.lang = lang;
    for (const el of koren.querySelectorAll(SEL)) {
      let o = puvodni.get(el);
      if (!o) { o = { html: el.innerHTML, atr: {} }; for (const a of ATR) if (el.hasAttribute(`data-en-${a}`)) o.atr[a] = el.getAttribute(a); puvodni.set(el, o); }
      if (el.hasAttribute("data-en")) { const h = lang === "en" ? el.getAttribute("data-en") : o.html; if (el.innerHTML !== h) el.innerHTML = h; }
      for (const a in o.atr) el.setAttribute(a, lang === "en" ? el.getAttribute(`data-en-${a}`) : o.atr[a]);
    }
    for (const b of document.querySelectorAll("[data-jazyk]")) b.setAttribute("aria-pressed", String(b.dataset.jazyk === lang));
  }

  function nastav(novy) {
    if ((novy !== "cs" && novy !== "en") || novy === lang) return;
    lang = novy;
    try { localStorage.setItem("jazyk", lang); } catch {}
    preloz();
    document.dispatchEvent(new CustomEvent("jazyk", { detail: lang }));
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-jazyk]");
    if (!b) return;
    e.preventDefault();
    nastav(b.dataset.jazyk);
    if (e.detail > 0) b.blur(); // po kliknutí myší ať klávesy dál ovládají stránku (Enter / Esc na úvodu)
  });
  // <title> a <meta> v hlavičce jsou už načtené, zbytek stránky až po DOMContentLoaded
  if (lang !== "cs") preloz(document.head);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => preloz(), { once: true });
  else preloz();

  window.jazyk = { get lang() { return lang; }, nastav, preloz };
  window.T = T;
  window.L = L;
})();
