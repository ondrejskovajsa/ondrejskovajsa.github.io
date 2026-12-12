// Přepínání jazyka (čeština / angličtina). Načítá se v <head> dřív než ostatní skripty.
// Stránka je napsaná v jednom jazyce (<html lang>): / česky, /en/ anglicky (tu generuje tools/portfolio/anglicky.py).
// Druhý jazyk je přímo u prvku: data-en="…" (na /en/ data-cs="…") nahradí obsah, data-en-aria-label, data-en-title,
// data-en-alt, data-en-content a data-en-aria-roledescription nahradí atribut. Originál zůstává v HTML.
// Skripty: T("česky", "anglicky") vrátí text v aktuálním jazyce; L(…) vrací objekt, který se převede na text
// až při vypsání (hodí se do popisků, které se po přepnutí kreslí znovu). Po přepnutí přijde událost „jazyk“.
// Odkazy na aplikace a ukázkové weby (*.ondrejskovajsa.cz) dostanou ?lang=en, ať se otevřou ve stejném jazyce.
(() => {
  const ATR = ["aria-label", "title", "alt", "content", "aria-roledescription"];
  const zaklad = document.documentElement.lang === "en" ? "en" : "cs"; // v jakém jazyce je HTML napsané
  const druhy = zaklad === "en" ? "cs" : "en";
  const SEL = [`[data-${druhy}]`, ...ATR.map((a) => `[data-${druhy}-${a}]`)].join(",");
  let lang = zaklad;
  // Na české adrese platí uložená volba, jinak jazyk prohlížeče (vyhledávače vidí češtinu).
  // Anglická adresa /en/ je vždy anglicky, ať odkaz sdílený v angličtině ukáže angličtinu.
  if (zaklad === "cs") {
    try {
      const ulozeny = localStorage.getItem("jazyk");
      if (ulozeny === "cs" || ulozeny === "en") lang = ulozeny;
      else if (!/bot|crawl|spider|slurp|lighthouse/i.test(navigator.userAgent)) {
        const jazyky = navigator.languages?.length ? navigator.languages : [navigator.language || "cs"];
        lang = jazyky.some((l) => /^(cs|sk)\b/i.test(l)) ? "cs" : "en";
      }
    } catch {}
  }
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "cs" || q === "en") lang = q;

  const T = (cs, en) => (lang === "en" ? en : cs);
  const L = (cs, en) => ({ toString: () => T(cs, en) });
  const puvodni = new WeakMap(); // prvek → původní obsah a atributy

  function odkazy(koren) {
    for (const a of koren.querySelectorAll('a[href*=".ondrejskovajsa.cz"]')) {
      let u; try { u = new URL(a.href); } catch { continue; }
      if (!u.hostname.endsWith(".ondrejskovajsa.cz")) continue;
      if (lang === "en") u.searchParams.set("lang", "en"); else u.searchParams.delete("lang");
      if (u.href !== a.href) a.href = u.href;
    }
  }

  function preloz(koren = document) {
    document.documentElement.lang = lang;
    for (const el of koren.querySelectorAll(SEL)) {
      let o = puvodni.get(el);
      if (!o) { o = { html: el.innerHTML, atr: {} }; for (const a of ATR) if (el.hasAttribute(`data-${druhy}-${a}`)) o.atr[a] = el.getAttribute(a); puvodni.set(el, o); }
      if (el.hasAttribute(`data-${druhy}`)) { const h = lang === druhy ? el.getAttribute(`data-${druhy}`) : o.html; if (el.innerHTML !== h) el.innerHTML = h; }
      for (const a in o.atr) el.setAttribute(a, lang === druhy ? el.getAttribute(`data-${druhy}-${a}`) : o.atr[a]);
    }
    for (const b of document.querySelectorAll("[data-jazyk]")) b.setAttribute("aria-pressed", String(b.dataset.jazyk === lang));
    if (koren === document) odkazy(document);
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
  if (lang !== zaklad) preloz(document.head);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => preloz(), { once: true });
  else preloz();

  window.jazyk = { get lang() { return lang; }, nastav, preloz };
  window.T = T;
  window.L = L;
})();
