// 3D galerie v sekci Práce: jedno plátno, tři scény (dům, auto, hodinky).
// Načte se, až když se galerie blíží k obrazovce; kreslí se, jen když je vidět. Bez WebGL zůstane obrázek.
// Kvalita (rozlišení, hustota trávy a deště) se sama přizpůsobí tomu, co zařízení stíhá.
const box = document.getElementById("galerie");
if (box) {
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    start().catch((e) => { console.warn("3D galerie:", e); box.classList.add("gl-bez3d"); box.querySelector(".gl-okno").classList.remove("is-nacita"); });
  }, { rootMargin: "700px 0px" });
  io.observe(box);
}

// nápověda nad modelem: šipky do stran a tečka (prst / kurzor), která se mezi nimi pohybuje
const TIP_IKONA = '<svg class="gl-tip-ik" viewBox="0 0 44 20" aria-hidden="true"><path d="M7 5 2 10l5 5M37 5l5 5-5 5M2 10h9M33 10h9"/><circle cx="22" cy="10" r="5"/></svg>';

const SCENY = {
  dum: () => import("./dum.js?v=22"),
  auto: () => import("./auto.js?v=8"),
  hodinky: () => import("./hodinky.js?v=5"),
};

async function start() {
  const THREE = await import("three");
  const okno = box.querySelector(".gl-okno"), stav = box.querySelector(".gl-stav"), panel = box.querySelector(".gl-ovladani");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobil = matchMedia("(max-width: 760px), (hover: none)").matches;
  const nast = { antialias: true, alpha: true, powerPreference: "high-performance" };
  let renderer, slabe = !!navigator.connection?.saveData || (navigator.deviceMemory || 8) <= 2;
  try { renderer = new THREE.WebGLRenderer({ ...nast, failIfMajorPerformanceCaveat: true }); }
  catch { renderer = new THREE.WebGLRenderer({ ...nast, antialias: false }); slabe = true; } // bez grafické karty: jede to, ale pomalu
  {
    const gl = renderer.getContext(), e = gl.getExtension("WEBGL_debug_renderer_info");
    if (e && /swiftshader|llvmpipe|softpipe|basic render/i.test(gl.getParameter(e.UNMASKED_RENDERER_WEBGL))) slabe = true; // kreslí procesor
  }
  if (slabe) { // slabé zařízení nebo úspora dat: 3D se spustí až na ťuknutí
    const b = Object.assign(document.createElement("button"), { type: "button", className: "gl-spustit", textContent: T("Spustit 3D", "Start 3D") });
    okno.append(b); await new Promise((r) => b.addEventListener("click", r, { once: true })); b.remove();
  }
  renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has("ladit"); // kontrola shaderů by blokovala stránku
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // o překreslení stínů si scéna řekne sama
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  okno.prepend(canvas);

  const ctx = { THREE, renderer, reduceMotion, mobil, zmena: () => probud(), stav: (s) => { if (stav.textContent !== s) stav.textContent = s; },
    hlaska: (s) => { ctx.stav(s); clearTimeout(hlaskaT); hlaskaT = setTimeout(() => ctx.stav(""), 3200); },
    doleti: (az, el) => { // kamera přeletí na jiný pohled
      K.az = Math.atan2(Math.sin(K.az), Math.cos(K.az)); K.vaz = K.vel = 0; K.klid = 0;
      if (reduceMotion) { const p = cur.pohled(); K.az = az; K.el = el; K.dc = p.d; K.cil.set(...p.cil); K.let = null; } else K.let = { az, el };
      okno.classList.add("is-sahl");
    } };
  let hlaskaT = 0;
  const hotove = new Map();
  let cur = null, jmeno = "", raf = 0, vidim = true, last = 0, cas = 0, poradi = 0, tah = null;
  // kamera: úhly kolem cíle, tah myší/prstem, dojezd; scéna určuje meze
  const K = { az: 0, el: .3, dc: 10, vaz: 0, vel: 0, zoom: 1, klid: 9, smer: 1, cil: new THREE.Vector3(), let: null };

  // ---------- kvalita ----------
  const ROZL = mobil ? [.8, 1, 1.25, 1.5, 1.75] : [.6, .8, 1, 1.25, 1.5], Q = { u: slabe ? 0 : mobil ? 2 : 3, strop: 4, n: 0, suma: 0, zmena: 0, nahoru: false, pred: 0, marne: 0, zamek: false, uspora: false };
  try { const q = sessionStorage.getItem("gl-kvalita"); if (q !== null) Q.u = Q.strop = Math.min(4, Math.max(0, +q || 0)); } catch { /* nejde-li uložit, nevadí */ }
  function uroven(u, now) {
    Q.u = u; Q.n = Q.suma = 0; Q.zmena = now; velikost(); cur?.kvalita?.(u / 4);
    try { sessionStorage.setItem("gl-kvalita", u); } catch { /* nevadí */ }
  }
  function zmer(ms, now) { // ms = čas mezi dvěma vykreslenými snímky
    if (Q.zamek || ms > 400 || now - Q.zmena < 700) return;
    Q.n++; Q.suma += ms;
    if (Q.n < 40) return;
    const prum = Q.suma / Q.n; Q.n = Q.suma = 0;
    if (prum > 23) {
      if (Q.pred && prum > Q.pred * .95 && ++Q.marne >= 2) { // nižší kvalita nepomáhá: brzdí něco jiného (třeba úsporný režim baterie)
        Q.zamek = true; uroven(Math.min(4, Q.u + 2), now); return;
      }
      if (Q.nahoru) Q.strop = Math.max(0, Q.u - 1);
      Q.nahoru = false; Q.pred = prum;
      if (Q.u > 0) uroven(Math.max(0, Q.u - (prum > 45 ? 2 : 1)), now); else if (prum > 45) Q.uspora = true; // hýbe se jen při ovládání
    } else {
      Q.pred = 0; Q.marne = 0;
      if (prum < 18.5 && Q.u < Q.strop && now - Q.zmena > 4000) { Q.nahoru = true; uroven(Q.u + 1, now); }
      else if (now - Q.zmena > 6000) Q.nahoru = false;
    }
  }

  let w = 0, h = 0, pomer = 0;
  function velikost() {
    const nw = okno.clientWidth, nh = okno.clientHeight, pr = Math.min(devicePixelRatio || 1, ROZL[Q.u]);
    if (!nw || !nh || (nw === w && nh === h && pr === pomer)) return;
    w = nw; h = nh; pomer = pr;
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
    if (cur) { cur.camera.aspect = w / h; cur.camera.updateProjectionMatrix(); }
    probud();
  }
  new ResizeObserver(velikost).observe(okno);

  const _c = new THREE.Vector3();
  function kamera(dt) {
    const k = cur.kamera; let p = cur.pohled?.() ?? {};
    if (K.let && !tah) {
      const r = Math.atan2(Math.sin(K.let.az - K.az), Math.cos(K.let.az - K.az)), dal = Math.abs(r) > .7;
      if (dal) p = { d: Math.max(p.d ?? k.d, k.d) };                              // dokola se letí zdálky, ať kamera neprojde domem
      const tempo = dal && K.dc < k.d * .75 ? .15 : 1;
      K.az += Math.sign(r) * Math.min(Math.abs(r), (Math.abs(r) * 2.1 + .15) * dt * tempo); K.el += (K.let.el - K.el) * Math.min(1, dt * 2.5); K.klid = 0;
      if (Math.abs(r) < .004 && Math.abs(K.let.el - K.el) < .004) K.let = null;
    }
    if (!tah) {
      K.klid += dt;
      K.az += K.vaz * dt; K.el += K.vel * dt;
      const f = Math.exp(-dt * 4); K.vaz *= f; K.vel *= f;
      if (K.klid > 2.5 && !reduceMotion && k.sama && !K.let) K.az += k.sama * dt * Math.min(1, (K.klid - 2.5) / 2) * K.smer;
    }
    if (k.az && !K.let) { // meze: u kraje se samovolné otáčení obrátí
      K.az -= Math.PI * 2 * Math.round((K.az - (k.az[0] + k.az[1]) / 2) / (Math.PI * 2)); // stejný směr, jen bez celých otáček
      if (K.az > k.az[1]) { K.az = k.az[1]; K.vaz = 0; K.smer = -1; }
      if (K.az < k.az[0]) { K.az = k.az[0]; K.vaz = 0; K.smer = 1; }
    }
    K.el = Math.min(k.el[1], Math.max(k.el[0], K.el));
    const asp = w / h, uzky = asp < 1.5 ? Math.pow(1.5 / asp, k.uzky ?? .72) : 1;
    K.dc += ((p.d ?? k.d) - K.dc) * Math.min(1, dt * 3.5);
    K.cil.lerp(_c.set(...(p.cil ?? k.cil)), Math.min(1, dt * 3.5));
    const d = K.dc * uzky * K.zoom, cam = cur.camera;
    cam.position.set(K.cil.x + d * Math.sin(K.az) * Math.cos(K.el), K.cil.y + d * Math.sin(K.el), K.cil.z + d * Math.cos(K.az) * Math.cos(K.el));
    const zem = cur.zem?.(cam.position);
    if (zem !== undefined && cam.position.y < zem) cam.position.y = zem;
    cam.lookAt(K.cil);
  }

  const kresli = () => (cur.render ? cur.render() : renderer.render(cur.scene, cur.camera));
  let posl = 0;
  function snimek(now) {
    raf = 0;
    if (!cur) return;
    if (vidim && !document.hidden && !(Q.uspora && !tah && K.klid > 1.5)) raf = requestAnimationFrame(snimek);
    if (now - posl < 10.5) return;                    // rychlé monitory: stačí 60–90 snímků za vteřinu
    zmer(now - posl, now); posl = now;
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now; cas += dt;
    kamera(dt); cur.update(dt, cas); kresli(); umistiBody();
  }
  function probud() { if (Q.uspora) K.klid = Math.min(K.klid, 0); if (!raf && vidim && !document.hidden && cur) { posl = 0; Q.n = Q.suma = 0; last = performance.now(); raf = requestAnimationFrame(snimek); } }
  new IntersectionObserver(([e]) => { vidim = e.isIntersecting; probud(); }).observe(okno);
  // grafika o plátno přišla (uspání telefonu, výměna ovladače): zatím obrázek, pak se scéna postaví znovu
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); okno.classList.remove("is-3d"); cur = null; });
  canvas.addEventListener("webglcontextrestored", () => { const nm = jmeno || "dum"; hotove.clear(); jmeno = ""; ukaz(nm).catch((e) => console.warn("3D galerie:", e)); });
  document.addEventListener("visibilitychange", probud);

  // ---------- klikací místa ----------
  // Scéna je má v poli body: { p: kde je tečka, n: kterým směrem je vidět, box: plocha na klikání, text(), klik(), kdy() }
  const vrstva = Object.assign(document.createElement("div"), { className: "gl-body" }), paprsek = new THREE.Raycaster(), mys = new THREE.Vector2(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
  let mista = [], nad = null, ukaz0 = null;
  okno.append(vrstva);
  function spust(b) { b.klik(); pisMista(); K.klid = 0; okno.classList.add("is-sahl"); probud(); }
  function pisMista() { for (const m of mista) { const t = m.kdy && !m.kdy() ? "" : m.text(); if (t && t !== m.t) { m.t = t; m.sp.textContent = t; m.b.setAttribute("aria-label", t); } } }
  function postavBody(s) {
    vrstva.replaceChildren(); nad = null;
    mista = (s.body ?? []).map((d) => {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "gl-bod", hidden: true }), sp = document.createElement("span"), m = Object.assign(Object.create(d), { b, sp, t: "", x: -1, y: -1, vid: false });
      b.append(sp); b.addEventListener("click", () => spust(m)); vrstva.append(b); return m;
    });
    pisMista();
  }
  const zakryto = (p) => { // stojí mezi kamerou a místem dům?
    const r = paprsek.ray; r.origin.copy(cur.camera.position); r.direction.copy(p).sub(r.origin); const d = r.direction.length(); r.direction.normalize();
    return (cur.prekazky?.() ?? []).some((x) => r.intersectBox(x, _q) && _q.distanceTo(r.origin) < d - .05);
  };
  function umistiBody() {
    if (!mista.length) return;
    for (const m of mista) {
      let vid = !m.kdy || !!m.kdy();
      if (vid) {
        _p.set(...(typeof m.p === "function" ? m.p() : m.p)); const c = cur.camera.position;
        if (m.n && (c.x - _p.x) * m.n[0] + (c.y - _p.y) * m.n[1] + (c.z - _p.z) * m.n[2] < .6) vid = false;
        else if (zakryto(_p)) vid = false;
        else { _p.project(cur.camera); if (_p.z > 1 || Math.abs(_p.x) > 1 - 36 / w || Math.abs(_p.y) > 1 - 36 / h) vid = false; }
      }
      if (vid !== m.vid) { m.vid = vid; m.b.hidden = !vid; if (vid) m.x = -1; }
      if (!vid) continue;
      const x = (_p.x * .5 + .5) * w, y = (.5 - _p.y * .5) * h;
      if (Math.abs(x - m.x) + Math.abs(y - m.y) < .3) continue;
      m.x = x; m.y = y; m.b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      m.b.classList.toggle("je-vlevo", x < 130); m.b.classList.toggle("je-vpravo", x > w - 130); m.b.classList.toggle("je-nahore", y < 70);
    }
    pisMista();
    if (ukaz0 && !tah) { const m = najdi(ukaz0.x, ukaz0.y); ukaz0 = null; zvyrazni(m); }
  }
  function zvyrazni(m) { if (m === nad) return; nad?.b.classList.remove("is-nad"); nad = m; nad?.b.classList.add("is-nad"); okno.classList.toggle("je-nad", !!m); }
  function najdi(cx, cy) { // na co míří ukazatel
    const o = okno.getBoundingClientRect(); paprsek.setFromCamera(mys.set((cx - o.left) / w * 2 - 1, 1 - (cy - o.top) / h * 2), cur.camera);
    let naj = null, d0 = Infinity; const r = paprsek.ray, d = (x) => (r.intersectBox(x, _q) ? _q.distanceTo(r.origin) : Infinity);
    for (const x of cur.prekazky?.() ?? []) d0 = Math.min(d0, d(x));
    for (const m of mista) { if (m.kdy && !m.kdy()) continue; const k = d(typeof m.box === "function" ? m.box() : m.box); if (k < d0) { d0 = k; naj = m; } }
    return naj;
  }
  okno.addEventListener("pointerleave", () => zvyrazni(null));

  // ---------- tah ----------
  okno.addEventListener("pointerdown", (e) => {
    if (e.button || e.target.closest("button") || !cur) return;
    tah = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, t0: e.timeStamp, cesta: 0 }; zvyrazni(null);
    if (!cur.kamera.az) K.let = null;
    okno.setPointerCapture(e.pointerId); okno.classList.add("is-tah"); K.vaz = K.vel = 0; probud();
  });
  okno.addEventListener("pointermove", (e) => {
    if (!tah && e.pointerType === "mouse" && mista.length) ukaz0 = e.target.closest("button") ? null : { x: e.clientX, y: e.clientY };
    if (!tah || e.pointerId !== tah.id) return;
    const dx = e.clientX - tah.x, dy = e.clientY - tah.y, dt = Math.max(.008, (e.timeStamp - tah.t) / 1000), svisle = e.pointerType !== "touch";
    const q = 3.4 / Math.max(420, w);
    K.az -= dx * q; if (svisle) K.el += dy * q;
    K.vaz = -dx * q / dt * .5; K.vel = svisle ? dy * q / dt * .4 : 0;
    tah.cesta += Math.abs(dx) + Math.abs(dy);
    tah.x = e.clientX; tah.y = e.clientY; tah.t = e.timeStamp; K.klid = 0;
    if (Math.abs(dx) > 2) okno.classList.add("is-sahl");
  });
  const pust = (e) => {
    if (!tah || e.pointerId !== tah.id) return;
    if (e.timeStamp - tah.t > 80) K.vaz = K.vel = 0;
    K.vaz = Math.max(-3, Math.min(3, K.vaz)); K.vel = Math.max(-2, Math.min(2, K.vel));
    const klik = e.type === "pointerup" && tah.cesta < 7 && e.timeStamp - tah.t0 < 500;
    tah = null; okno.classList.remove("is-tah"); K.klid = 0;
    if (klik && mista.length) { const m = najdi(e.clientX, e.clientY); if (m) spust(m); }
  };
  okno.addEventListener("pointerup", pust); okno.addEventListener("pointercancel", pust);
  okno.addEventListener("dragstart", (e) => e.preventDefault());
  okno.addEventListener("keydown", (e) => {
    const m = { ArrowLeft: [-.9, 0], ArrowRight: [.9, 0], ArrowUp: [0, .6], ArrowDown: [0, -.6] }[e.key];
    if (!m || e.target !== okno) return;
    e.preventDefault(); if (!cur.kamera.az) K.let = null; K.vaz = m[0]; K.vel = m[1]; K.klid = 0; probud(); okno.classList.add("is-sahl");
  });
  // kolečko přibližuje jen na celé obrazovce, jinak by bránilo posunu stránky
  okno.addEventListener("wheel", (e) => {
    if (document.fullscreenElement !== box) return;
    e.preventDefault(); K.zoom = Math.min(1.25, Math.max(.55, K.zoom * Math.exp(e.deltaY * .0008))); probud();
  }, { passive: false });
  const cele = box.querySelector(".gl-cele");
  if (!box.requestFullscreen) cele.hidden = true;
  cele.addEventListener("click", () => (document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen()));
  document.addEventListener("fullscreenchange", () => { if (document.fullscreenElement !== box) K.zoom = 1; });

  // ---------- ovládání ----------
  const el = (tag, o = {}, ...deti) => { const n = Object.assign(document.createElement(tag), o); n.append(...deti); return n; };
  const popisek = (t) => { const n = el("span", { className: "gl-popis", textContent: t }); n.setAttribute("aria-hidden", "true"); return n; };
  function postavOvladani(s) {
    panel.replaceChildren();
    for (const o of s.ovladani) {
      if (o.typ === "vyber" || o.typ === "barvy") {
        const g = el("div", { className: o.typ === "barvy" ? "gl-barvy" : "gl-vyber" });
        g.setAttribute("role", "group"); g.setAttribute("aria-label", o.popis);
        const tl = o.volby.map(([id, text, barva]) => {
          const b = el("button", { type: "button", textContent: barva ? "" : text });
          if (barva) { b.style.setProperty("--b", barva); b.title = text; b.setAttribute("aria-label", text); }
          b.setAttribute("aria-pressed", String(id === o.ted()));
          b.addEventListener("click", () => { o.nastav(id); tl.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); probud(); });
          return b;
        });
        g.append(...tl); panel.append(el("div", { className: "gl-skupina" }, popisek(o.popis), g));
      } else if (o.typ === "prepinac") {
        const b = el("button", { type: "button", className: "gl-prep", textContent: o.popis });
        const pis = () => b.setAttribute("aria-pressed", String(!!o.ted()));
        b.addEventListener("click", () => { o.nastav(!o.ted()); pis(); probud(); });
        o.obnov = pis; pis(); panel.append(b);
      } else if (o.typ === "tah") {
        const inp = el("input", { type: "range", min: o.min, max: o.max, step: o.krok, className: o.cas ? "je-cas" : "" });
        inp.setAttribute("aria-label", o.popis);
        const out = o.text ? el("output") : null;
        const pis = () => { if (out) { out.textContent = o.text(o.ted()); inp.setAttribute("aria-valuetext", out.textContent); } };
        inp.addEventListener("input", () => { o.nastav(+inp.value); pis(); probud(); });
        o.obnov = () => { inp.value = o.ted(); pis(); }; o.obnov();
        const l = el("label", { className: "gl-tah" });
        l.append(popisek(o.popis), ...(out ? [out] : []), inp); panel.append(l);
      }
    }
  }

  // nápověda dole v okně; po přepnutí jazyka se ovládání, tečky i nápověda napíšou znovu
  const napisTip = (s) => { box.querySelector(".gl-tip").innerHTML = TIP_IKONA + `<b>${T("Držte a hýbejte", "Hold and drag")}</b>` + (s.body?.length ? `<span>${T("na tečky klikněte", "click the dots")}</span>` : ""); };
  document.addEventListener("jazyk", () => { if (!cur) return; postavOvladani(cur); for (const m of mista) m.t = ""; pisMista(); napisTip(cur); });

  // ---------- přepínání scén ----------
  const tlacitka = [...box.querySelectorAll(".gl-sceny button")];
  // postaví scénu a zkompiluje její shadery na pozadí, takže stránka mezitím nezamrzne
  async function priprav(nm) {
    const s = await (await SCENY[nm]()).postav(ctx);
    s.kvalita?.(Q.u / 4); s.prijd?.(); s.update(.016, cas);
    await renderer.compileAsync(s.scene, s.camera);
    return s;
  }
  async function ukaz(nm) {
    if (nm === jmeno) return;
    jmeno = nm; const moje = ++poradi, prvni = !cur;
    tlacitka.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.scena === nm)));
    if (!prvni) { okno.classList.add("is-meni"); await new Promise((r) => setTimeout(r, 260)); }
    if (moje !== poradi) return;
    if (!hotove.has(nm)) { okno.classList.add("is-nacita"); hotove.set(nm, priprav(nm)); }
    let s;
    try { s = await hotove.get(nm); } catch (e) {
      hotove.delete(nm); okno.classList.remove("is-nacita", "is-meni"); jmeno = "";
      if (prvni) throw e;
      console.warn("3D galerie:", e); return;
    }
    if (moje !== poradi) return;
    okno.classList.remove("is-nacita");
    cur?.odejdi?.(); cur = s; ctx.stav(""); s.prijd?.(); okno.dataset.scena = nm;
    const k = s.kamera, p = s.pohled?.() ?? {};
    Object.assign(K, { let: null, az: k.start[0], el: k.start[1], vaz: 0, vel: 0, klid: 2.5, smer: 1, dc: p.d ?? k.d, zoom: 1 });
    K.cil.set(...(p.cil ?? k.cil));
    s.camera.aspect = w / h; s.camera.updateProjectionMatrix();
    postavOvladani(s); postavBody(s); napisTip(s); s.kvalita?.(Q.u / 4); renderer.shadowMap.needsUpdate = true;
    kamera(.016); s.update(.016, cas); kresli(); umistiBody();
    okno.classList.add("is-3d"); okno.classList.remove("is-meni");
    Q.zmena = performance.now() + 800; probud();
  }
  tlacitka.forEach((b) => b.addEventListener("click", () => ukaz(b.dataset.scena).catch((e) => console.warn("3D galerie:", e))));
  velikost();
  const chci = new URLSearchParams(location.search).get("model");
  window.galerie3d = { K, Q, kvalita: () => Q.u + (Q.uspora ? "u" : ""), get cur() { return cur; }, renderer, ukaz };
  await ukaz(SCENY[chci] ? chci : "dum");
}
