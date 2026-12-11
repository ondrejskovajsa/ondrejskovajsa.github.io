// Tlačítko „Vstoupit“ na úvodní obrazovce jako velká 3D klávesa Enter (stejný styl jako klávesnice na webu).
// Naklání se za kurzorem, logo na ní každou chvíli poskočí a přetočí se, při stisku se klávesa zamáčkne.
// Kliknutí i klávesnici řeší js/intro.js (při vstupu dá tlačítku třídu „stisk“). Dokud se 3D nenačte
// (nebo když nejde), je na místě původní kulaté tlačítko.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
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
  scene.environmentIntensity = 0.75;
  const sun = new THREE.DirectionalLight("#fff", 2);
  sun.position.set(-3, 6, 3);
  scene.add(sun);

  const INK = new THREE.Color("#0b0b0c"), PAPER = new THREE.Color("#f3f1ec");
  const CAP = new THREE.Color("#0d0d0f"), TOP = new THREE.Color("#141417");
  const CAP_ON = new THREE.Color("#b5b0a6"), TOP_ON = new THREE.Color("#dbd7ce");
  const W = 3, D = 2.3;

  const tilt = new THREE.Group();
  scene.add(tilt);
  const box = (w, h, d, r, m) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, r), m);

  // měkký stín na oranžové ploše
  const sc = document.createElement("canvas");
  sc.width = sc.height = 256;
  const sg = sc.getContext("2d");
  const gr = sg.createRadialGradient(128, 128, 20, 128, 128, 128);
  gr.addColorStop(0, "rgba(255,255,255,.75)"); gr.addColorStop(0.5, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); // barvu dává materiál
  sg.fillStyle = gr; sg.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.75, D * 1.9), new THREE.MeshBasicMaterial({ color: "#280800", map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.1, -0.62, 0.3);
  scene.add(shadow);

  // hliníkový rámeček, do kterého se klávesa zamačkává
  const plate = box(W + 0.5, 0.34, D + 0.5, 0.16, new THREE.MeshStandardMaterial({ color: "#131315", metalness: 0.8, roughness: 0.35 }));
  plate.position.y = -0.3;
  tilt.add(plate);

  // klávesa: zkosený spodek a menší vršek
  const key = new THREE.Group();
  tilt.add(key);
  const capMat = new THREE.MeshPhysicalMaterial({ color: CAP, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.45 });
  const topMat = new THREE.MeshPhysicalMaterial({ color: TOP, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const skirt = box(W, 0.8, D, 0.18, capMat);
  const sp = skirt.geometry.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const f = 1 - 0.11 * (sp.getY(i) / 0.8 + 0.5);
    sp.setXYZ(i, sp.getX(i) * f, sp.getY(i), sp.getZ(i) * f);
  }
  key.add(skirt);
  const top = box(W * 0.89 - 0.22, 0.16, D * 0.89 - 0.26, 0.08, topMat);
  top.position.set(0, 0.39, -0.03);
  key.add(top);
  const SURF = 0.47;

  // popisek „VSTOUPIT ↵“
  const lc = document.createElement("canvas");
  lc.width = 1024; lc.height = 200;
  const g = lc.getContext("2d");
  g.fillStyle = g.strokeStyle = "#fff";
  g.font = '500 116px "Geist Mono", ui-monospace, Consolas, monospace';
  g.textBaseline = "middle"; g.textAlign = "left";
  const word = "VSTOUPIT", gap = 12;
  const widths = [...word].map((c) => g.measureText(c).width + gap);
  const textW = widths.reduce((a, b) => a + b, 0), arrowW = 100, total = textW + 46 + arrowW;
  let x = (1024 - total) / 2;
  [...word].forEach((c, i) => { g.fillText(c, x, 104); g.lineWidth = 4; g.strokeText(c, x, 104); x += widths[i]; });
  x += 46;
  g.lineWidth = 14; g.lineCap = g.lineJoin = "round";
  g.beginPath(); g.moveTo(x + arrowW, 62); g.lineTo(x + arrowW, 112); g.lineTo(x + 6, 112); g.moveTo(x + 40, 78); g.lineTo(x + 6, 112); g.lineTo(x + 40, 146); g.stroke();
  const lt = new THREE.CanvasTexture(lc);
  lt.colorSpace = THREE.SRGBColorSpace;
  lt.anisotropy = 8;
  const inkMat = new THREE.MeshBasicMaterial({ map: lt, color: PAPER, transparent: true, toneMapped: false, depthWrite: false });
  const legend = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.45), inkMat);
  legend.rotation.x = -Math.PI / 2;
  legend.position.set(0, SURF + 0.005, 0.53);
  key.add(legend);

  // logo OS vystupující z klávesy
  const logo = new THREE.Group();
  const logoMat = new THREE.MeshPhysicalMaterial({ color: PAPER, roughness: 0.45, clearcoat: 0.3, emissive: PAPER, emissiveIntensity: 0.25 });
  const logoSide = new THREE.MeshPhysicalMaterial({ roughness: 0.6 }); // boky tmavší, ať je vidět mezera mezi O a S
  for (const id of ["logo-pismeno-o", "logo-pismeno-s"]) {
    const d = document.getElementById(id)?.getAttribute("d");
    if (!d) continue;
    const geo = new THREE.ExtrudeGeometry(outlines(d).map((pts) => new THREE.Shape(pts)), {
      depth: 5, bevelEnabled: true, bevelThickness: 0.7, bevelSize: 0.7, bevelOffset: -0.42, bevelSegments: 4, curveSegments: 1,
    });
    geo.translate(0, 0, -2.5);
    logo.add(new THREE.Mesh(geo, [logoMat, logoSide]));
  }
  logo.scale.setScalar(1.42 / 114.3);
  const pivot = new THREE.Group();
  logo.rotation.x = -Math.PI / 2;
  pivot.add(logo);
  const LOGO_Y = SURF + 0.05;
  pivot.position.set(0, LOGO_Y, -0.2);
  key.add(pivot);
  // stín pod logem, když vyskočí
  const ls = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1), shadow.material.clone());
  ls.material.color.set("#000"); // stín na klávese černý (stín na oranžové ploše je do hněda)
  ls.rotation.x = -Math.PI / 2;
  ls.position.set(0, SURF + 0.004, -0.22);
  key.add(ls);

  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    // kreslí se aspoň ve dvojnásobném rozlišení a prohlížeč to zmenší → hladké hrany
    renderer.setPixelRatio(Math.min(3, Math.max(2, (window.devicePixelRatio || 1) * 1.5)));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    // na šířku plátna se vždycky vejde 6 jednotek (klávesa s rámečkem má 3,5)
    const dist = 6 / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / cam.aspect;
    cam.position.set(0, 1, 0.36).normalize().multiplyScalar(dist);
    cam.lookAt(0, 0, 0);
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
    // pružina klávesy: najetí ji trochu zvedne, stisk zamáčkne do rámečku
    const target = pressed ? -0.34 : hover ? 0.1 : 0;
    const k = pressed ? 900 : 260, c = pressed ? 46 : 17;
    vy += ((target - y) * k - vy * c) * dt;
    y += vy * dt;
    key.position.y = y + 0.1;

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

    // najetí: klávesa zesvětlá, písmo a logo ztmavnou
    on += ((hover || pressed ? 1 : 0) - on) * Math.min(1, dt * 9);
    capMat.color.lerpColors(CAP, CAP_ON, on);
    topMat.color.lerpColors(TOP, TOP_ON, on);
    inkMat.color.lerpColors(PAPER, INK, on);
    logoMat.color.copy(inkMat.color);
    logoMat.emissive.copy(inkMat.color);
    logoSide.color.copy(inkMat.color).multiplyScalar(0.3);
    renderer.render(scene, cam);
  };
  requestAnimationFrame(frame);
}
