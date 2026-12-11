// Tlačítko „Vstoupit“ na úvodní obrazovce jako velká 3D klávesa Enter (stejný styl jako klávesnice na webu).
// Naklání se za kurzorem, logo na ní každou chvíli poskočí a přetočí se, při stisku se klávesa zamáčkne.
// Kliknutí i klávesnici řeší js/intro.js (při vstupu dá tlačítku třídu „stisk“). Dokud se 3D nenačte
// (nebo když nejde), je na místě původní kulaté tlačítko.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { outlines } from "./logo-tvar.js?v=1";

const gate = document.querySelector(".intro-gate");
const btn = gate?.querySelector(".intro-enter");
if (btn && document.documentElement.classList.contains("intro-on")) init();

async function init() {
  const canvas = document.createElement("canvas");
  canvas.className = "enter-3d";
  canvas.setAttribute("aria-hidden", "true");
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return; }
  try { await Promise.race([document.fonts.load('500 100px "Geist Mono"'), new Promise((r) => setTimeout(r, 600))]); } catch {}
  if (!btn.isConnected) { renderer.dispose(); return; }
  btn.append(canvas);
  btn.classList.add("is-3d");
  btn.dispatchEvent(new Event("brana-hotova")); // js/intro.js na to čeká, než bránu ukáže

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
  // hlavní světlo zleva shora, slabé zprava a ostré zezadu, ať boky klávesy mají jiný jas než vršek
  const sun = new THREE.DirectionalLight("#fff", 2.4);
  sun.position.set(-3, 6, 3);
  const fill = new THREE.DirectionalLight("#dfe6ff", 0.35);
  fill.position.set(4, 1.5, 2);
  const rim = new THREE.DirectionalLight("#fff", 2.2);
  rim.position.set(1.5, 3, -5);
  scene.add(sun, fill, rim);

  // světlá klávesa na tmavém reliéfu, po najetí oranžová jako Enter na klávesnici na webu
  const INK = new THREE.Color("#141416");
  const CAP = new THREE.Color("#a9a69f"), TOP = new THREE.Color("#d9d6cf");
  const CAP_ON = new THREE.Color("#d8532b"), TOP_ON = new THREE.Color("#ff6a3d");
  // všechny rozměry klávesy, podložky, díry a záběru (vyladěné uživatelem v panelu 2026-12-11)
  const R = {
    kSirka: 2.89, kHloubka: 2.26, kVyska: 1.13, kZuzeni: 0.135, kZaobleni: 0.2, kZapusteni: 0.17,
    vVelikost: 0.84, vTloustka: 0.16, vZaobleni: 0.08, popisek: 0.85,
    pSirka: 3.51, pHloubka: 2.98, pTloustka: 0.7, pZaobleni: 0.2,
    dSirka: 2.89, dDelka: 2.1, dHloubka: 0.67, dZaobleni: 0.33,
    kamSklon: 0.92, kamZaber: 6,
  };
  const PLATE_TOP = -0.13; // horní hrana podložky zůstává na místě

  const tilt = new THREE.Group();
  scene.add(tilt);
  const zaobl = (w, h, d, r) => Math.max(0.001, Math.min(r, Math.min(w, h, d) / 2 - 0.002));
  const box = (w, h, d, r, m) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, zaobl(w, h, d, r)), m);

  // měkký stín pod klávesou
  const sc = document.createElement("canvas");
  sc.width = sc.height = 256;
  const sg = sc.getContext("2d");
  const gr = sg.createRadialGradient(128, 128, 20, 128, 128, 128);
  gr.addColorStop(0, "rgba(255,255,255,.75)"); gr.addColorStop(0.5, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); // barvu dává materiál
  sg.fillStyle = gr; sg.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#000", map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  // hliníkový rámeček, do kterého se klávesa zamačkává
  // podložka je rámeček s otvorem: klávesa v něm sedí s úzkou mezerou kolem a při stisku do něj zajede
  const plate = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: "#000000", metalness: 0, roughness: 0.85 })); // černá, matná
  const dno = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: "#000000" })); // černé dno otvoru
  tilt.add(plate, dno);
  const zaoblObd = (path, w, d, r) => { // obdélník se zaoblenými rohy, střed v 0
    r = Math.max(0.001, Math.min(r, w / 2 - 0.001, d / 2 - 0.001));
    const x = -w / 2, y = -d / 2;
    path.moveTo(x + r, y); path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r);
    path.lineTo(x + w, y + d - r); path.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
    path.lineTo(x + r, y + d); path.quadraticCurveTo(x, y + d, x, y + d - r);
    path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
    return path;
  };

  // klávesa: zkosený spodek a menší vršek
  const key = new THREE.Group();
  tilt.add(key);
  const capMat = new THREE.MeshPhysicalMaterial({ color: CAP, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const topMat = new THREE.MeshPhysicalMaterial({ color: TOP, roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.35 });
  const skirt = box(1, 1, 1, 0.1, capMat);
  key.add(skirt);
  const top = box(1, 1, 1, 0.1, topMat);
  key.add(top);
  let SURF = 0, LOGO_Y = 0;

  // popisek „VSTOUPIT ↵“ (anglicky „ENTER ↵“), po přepnutí jazyka se nakreslí znovu
  const lc = document.createElement("canvas");
  lc.width = 1024; lc.height = 200;
  const g = lc.getContext("2d");
  const kresliPopisek = () => {
    g.clearRect(0, 0, lc.width, lc.height);
    g.fillStyle = g.strokeStyle = "#fff";
    g.font = '500 116px "Geist Mono", ui-monospace, Consolas, monospace';
    g.textBaseline = "middle"; g.textAlign = "left";
    const word = window.T ? T("VSTOUPIT", "ENTER") : "VSTOUPIT", gap = 12;
    const widths = [...word].map((c) => g.measureText(c).width + gap);
    const textW = widths.reduce((a, b) => a + b, 0), arrowW = 100, total = textW + 46 + arrowW;
    let x = (1024 - total) / 2;
    [...word].forEach((c, i) => { g.lineWidth = 4; g.fillText(c, x, 104); g.strokeText(c, x, 104); x += widths[i]; });
    x += 46;
    g.lineWidth = 14; g.lineCap = g.lineJoin = "round";
    g.beginPath(); g.moveTo(x + arrowW, 62); g.lineTo(x + arrowW, 112); g.lineTo(x + 6, 112); g.moveTo(x + 40, 78); g.lineTo(x + 6, 112); g.lineTo(x + 40, 146); g.stroke();
  };
  kresliPopisek();
  const lt = new THREE.CanvasTexture(lc);
  document.addEventListener("jazyk", () => { kresliPopisek(); lt.needsUpdate = true; });
  lt.colorSpace = THREE.SRGBColorSpace;
  lt.anisotropy = 8;
  const inkMat = new THREE.MeshBasicMaterial({ map: lt, color: INK, transparent: true, toneMapped: false, depthWrite: false });
  const legend = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.43), inkMat);
  legend.rotation.x = -Math.PI / 2;
  key.add(legend);

  // logo OS vystupující z klávesy
  const logo = new THREE.Group();
  const logoMat = new THREE.MeshPhysicalMaterial({ color: INK, roughness: 0.45, clearcoat: 0.3 });
  const logoSide = new THREE.MeshPhysicalMaterial({ color: "#050506", roughness: 0.6 }); // boky tmavší, ať je vidět mezera mezi O a S
  for (const id of ["logo-pismeno-o", "logo-pismeno-s"]) {
    const d = document.getElementById(id)?.getAttribute("d");
    if (!d) continue;
    const geo = new THREE.ExtrudeGeometry(outlines(d).map((pts) => new THREE.Shape(pts)), {
      depth: 5, bevelEnabled: true, bevelThickness: 0.7, bevelSize: 0.7, bevelOffset: -0.42, bevelSegments: 4, curveSegments: 1,
    });
    geo.translate(0, 0, -2.5);
    logo.add(new THREE.Mesh(geo, [logoMat, logoSide]));
  }
  const pivot = new THREE.Group();
  logo.rotation.x = -Math.PI / 2;
  pivot.add(logo);
  key.add(pivot);
  // stín pod logem, když vyskočí
  const ls = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1), shadow.material.clone());
  ls.rotation.x = -Math.PI / 2;
  key.add(ls);

  // postaví klávesu a podložku podle rozměrů v R
  const prestav = () => {
    const kw = R.kSirka, kd = R.kHloubka, kh = R.kVyska;
    // rámeček: vnější obrys a otvor o mezeru větší než spodek klávesy, hrany zaoblené zkosením
    // zaoblení se přidává ven i do otvoru, takže nesmí být větší než polovina šířky rámečku (jinak by se otvor zmenšil pod klávesu)
    const okrajX = (R.pSirka - R.dSirka) / 2, okrajZ = (R.pHloubka - R.dDelka) / 2;
    const bev = Math.max(0.005, Math.min(R.pZaobleni, R.pTloustka / 2 - 0.01, okrajX / 2 - 0.01, okrajZ / 2 - 0.01));
    const ow = R.pSirka - 2 * bev, od = R.pHloubka - 2 * bev;
    const hw = R.dSirka + 2 * bev, hd = R.dDelka + 2 * bev;
    const tvar = zaoblObd(new THREE.Shape(), ow, od, R.pZaobleni * 1.6);
    tvar.holes.push(zaoblObd(new THREE.Path(), Math.min(hw, ow - 0.02), Math.min(hd, od - 0.02), R.dZaobleni + bev));
    const depth = Math.max(0.01, R.pTloustka - 2 * bev);
    const pg = new THREE.ExtrudeGeometry(tvar, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 14, curveSegments: 28 });
    pg.rotateX(-Math.PI / 2); // výška rámečku teď jde po ose y (od -bev do depth + bev)
    pg.translate(0, PLATE_TOP - depth - bev, 0);
    // spojit stejné body, ať se zaoblení stínuje hladce a ne po ploškách
    pg.deleteAttribute("uv"); pg.deleteAttribute("normal");
    const hladka = mergeVertices(pg, 1e-4);
    pg.dispose();
    hladka.computeVertexNormals();
    plate.geometry.dispose();
    plate.geometry = hladka;
    plate.position.y = 0;
    // dno díry: jak hluboko pod horní hranou podložky (nejvýš na její spodek)
    dno.scale.set(R.dSirka + 0.1, 0.03, R.dDelka + 0.1);
    dno.position.y = PLATE_TOP - Math.min(R.dHloubka, R.pTloustka - 0.03) - 0.015;
    skirt.geometry.dispose();
    const sg2 = new RoundedBoxGeometry(kw, kh, kd, 6, zaobl(kw, kh, kd, R.kZaobleni)), sp = sg2.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const f = 1 - R.kZuzeni * (sp.getY(i) / kh + 0.5);
      sp.setXYZ(i, sp.getX(i) * f, sp.getY(i), sp.getZ(i) * f);
    }
    sg2.computeVertexNormals();
    skirt.geometry = sg2;
    const tw = Math.max(0.2, kw * R.vVelikost - 0.2), td = Math.max(0.2, kd * R.vVelikost - 0.24);
    top.geometry.dispose();
    top.geometry = new RoundedBoxGeometry(tw, R.vTloustka, td, 6, zaobl(tw, R.vTloustka, td, R.vZaobleni));
    top.position.set(0, kh / 2 + R.vTloustka / 2 - 0.09, -0.03);
    SURF = kh / 2 + R.vTloustka - 0.09;
    const s = R.popisek;
    legend.scale.setScalar(s);
    legend.position.set(0, SURF + 0.005, 0.5 * s);
    logo.scale.setScalar(1.42 * s / 114.3);
    LOGO_Y = SURF + 0.05;
    pivot.position.set(0, LOGO_Y, -0.2 * s);
    ls.scale.setScalar(s);
    ls.position.set(0, SURF + 0.004, -0.22 * s);
    shadow.scale.set(R.pSirka * 1.5, R.pHloubka * 1.65, 1);
    shadow.position.set(0.25, PLATE_TOP - R.pTloustka - 0.03, 0.45);
  };
  prestav();

  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50), LOOK = new THREE.Vector3(0, 0.25, 0);
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    // kreslí se aspoň ve dvojnásobném rozlišení a prohlížeč to zmenší → hladké hrany
    renderer.setPixelRatio(Math.min(3, Math.max(2, (window.devicePixelRatio || 1) * 1.5)));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    // na šířku plátna se vždycky vejde 6 jednotek (klávesa s rámečkem má 3,5)
    const dist = R.kamZaber / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / cam.aspect;
    // víc ze strany než dřív (dřív skoro shora a klávesa vypadala plochá), boky jsou vidět
    cam.position.set(0, 1, R.kamSklon).normalize().multiplyScalar(dist).add(LOOK);
    cam.lookAt(LOOK);
    cam.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(canvas);

  // ---------- pohyb ----------
  let tx = 0, ty = 0, rx = 0, ry = 0, hover = false, down = false, on = 0, y = 0, vy = 0;
  let hop = -1, nextHop = 0.9;
  const jump = () => { if (hop < 0) hop = 0; };
  gate.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = btn.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2)));
    ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2)));
  });
  btn.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") { hover = true; jump(); } });
  btn.addEventListener("pointerleave", () => { hover = down = false; });
  btn.addEventListener("pointerdown", () => (down = true));
  window.addEventListener("pointerup", () => (down = false));

  let last = performance.now(), t = 0;
  const frame = (now) => {
    if (!btn.isConnected) { renderer.dispose(); renderer.forceContextLoss(); return; }
    requestAnimationFrame(frame);
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    if (gate.hidden) return;
    t += dt;
    const pressed = down || btn.classList.contains("stisk");
    // pružina klávesy: stisk ji zamáčkne do rámečku (po najetí zůstává na místě, jen zoranžoví)
    const target = pressed ? -0.8 * (R.kVyska - R.kZapusteni - 0.33) : 0; // zamáčkne se o 20 % méně než dřív (přání uživatele)
    // tlumení je kritické: po puštění se klávesa vrátí plynule a nevyletí nad svou výchozí polohu
    const k = pressed ? 900 : 260, c = pressed ? 60 : 34;
    vy += ((target - y) * k - vy * c) * dt;
    y += vy * dt;
    if (!pressed && y > 0) { y = 0; vy = 0; }
    key.position.y = y + R.kVyska / 2 + PLATE_TOP - R.kZapusteni; // spodek klávesy je kZapusteni pod horní hranou podložky

    rx += (ty * 0.1 - rx) * Math.min(1, dt * 6);
    ry += (tx * 0.15 - ry) * Math.min(1, dt * 6);
    // jen mírný náklon, ať je vršek s logem pořád čelem k návštěvníkovi
    tilt.rotation.set(rx + Math.sin(t * 0.9) * 0.02, ry * 0.25 + Math.sin(t * 0.7) * 0.025, -ry);
    tilt.position.y = Math.sin(t * 1.3) * 0.04;

    // logo: výskok s otočkou
    if (hop < 0 && !pressed && (nextHop -= dt) <= 0) jump();
    let p = 0;
    if (hop >= 0) {
      hop += dt / 1.05;
      if (hop >= 1) { hop = -1; nextHop = 2.4; } else p = hop;
    }
    const up = Math.sin(Math.PI * p);
    const turn = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    pivot.position.y = LOGO_Y + up * 0.85;
    pivot.rotation.z = turn * Math.PI * 2;
    ls.material.opacity = up * 0.45;

    // najetí: klávesa zoranžoví, písmo a logo zůstanou tmavé
    on += ((hover || pressed ? 1 : 0) - on) * Math.min(1, dt * 9);
    capMat.color.lerpColors(CAP, CAP_ON, on);
    topMat.color.lerpColors(TOP, TOP_ON, on);
    renderer.render(scene, cam);
  };
  requestAnimationFrame(frame);
}
