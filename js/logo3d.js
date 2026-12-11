// 3D logo v hlavičce: bílá písmena O a S z index.html vytažená do hloubky.
// Samo se pořád otáčí z boku na bok (vždy čelem k nám), při najetí (a po dosednutí z úvodu) se roztočí rychleji.
// Když WebGL nejde, zůstane pod ním původní ploché logo.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { outlines } from "./logo-tvar.js?v=1";

const mark = document.querySelector(".logo .logo-mark");
const link = mark?.closest(".logo");
const dO = document.getElementById("logo-pismeno-o")?.getAttribute("d");
const dS = document.getElementById("logo-pismeno-s")?.getAttribute("d");
if (mark && dO && dS) init();

function init() {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const canvas = document.createElement("canvas");
  canvas.className = "logo-3d";
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return; }
  mark.append(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;
  const key = new THREE.DirectionalLight("#fff", 1.7);
  key.position.set(-60, 90, 120);
  scene.add(key);
  const back = new THREE.DirectionalLight("#fff", 1.7); // světlo zezadu na boky
  back.position.set(60, 90, -120);
  scene.add(back);

  const css = getComputedStyle(root);
  const WHITE = new THREE.Color(css.getPropertyValue("--text").trim() || "#ededee");
  const ORANGE = new THREE.Color(css.getPropertyValue("--accent").trim() || "#ff6a3d");
  // každé písmeno: čelo ve své barvě, boky tmavé, aby byla vidět hloubka a mezera mezi O a S
  const letter = () => ({
    face: new THREE.MeshPhysicalMaterial({ roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.3, emissiveIntensity: 0.3 }),
    side: new THREE.MeshPhysicalMaterial({ roughness: 0.6, emissiveIntensity: 0.08 }),
  });
  const O = letter(), S = letter();
  const paint = (m, from, to, k) => {
    m.face.color.lerpColors(from, to, k);
    m.face.emissive.copy(m.face.color);
    m.side.color.copy(m.face.color).multiplyScalar(0.13);
    m.side.emissive.copy(m.side.color);
  };

  const DEPTH = 13, BEVEL = 0.7;
  const logo = new THREE.Group();
  for (const [d, m] of [[dO, O], [dS, S]]) {
    const geo = new THREE.ExtrudeGeometry(outlines(d).map((pts) => new THREE.Shape(pts)), {
      depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelOffset: -BEVEL * 0.6, bevelSegments: 3, curveSegments: 1,
    });
    geo.translate(0, 0, -DEPTH / 2);
    logo.add(new THREE.Mesh(geo, [m.face, m.side]));
  }
  scene.add(logo);

  // Plátno je větší než samotné logo (CSS .logo-3d), aby se při otáčení neořízlo.
  // Kamera je nastavená tak, že čelo má přesně velikost původního plochého loga.
  const FOV = 24;
  const cam = new THREE.PerspectiveCamera(FOV, 1, 10, 1000);
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight, base = mark.clientWidth;
    if (!w || !h || !base) return;
    renderer.setPixelRatio(Math.min(4, 2 * (window.devicePixelRatio || 1) + 1)); // plátno je malé → kreslí se ve vyšším rozlišení a zmenší, ať jsou hrany hladké
    renderer.setSize(w, h, false);
    const viewH = h * (114.3 / base); // kolik jednotek loga se vejde na výšku plátna
    cam.position.z = viewH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
  resize();

  // ---------- pohyb ----------
  const IDLE = 1, FAST = 4, KICK = 11;      // rychlost otáčení v rad/s: v klidu (z boku na bok ~3 s), při najetí, po kliknutí / z úvodu
  let angle = -0.52, speed = IDLE, hover = 0, hoverTo = 0, ty = 0, py = 0;
  const spin = () => { speed = KICK; };

  function pose(t) {
    // náklon se směrem k boku narovná, aby oba boky vypadaly stejně a přeskok mezi nimi nebyl vidět
    logo.rotation.x = (0.16 + py * 0.2 + Math.sin(t * 0.9) * 0.05) * Math.cos(angle);
    logo.rotation.y = angle;
    logo.scale.setScalar(1 + hover * 0.06);
    paint(O, WHITE, ORANGE, hover); // při najetí zoranžoví
    paint(S, WHITE, ORANGE, hover);
  }
  const draw = (t) => { pose(t); renderer.render(scene, cam); };

  draw(0);
  mark.classList.add("is-3d");

  link.addEventListener("pointerenter", (e) => { if (e.pointerType === "touch") return; hoverTo = 1; if (reduceMotion) { hover = 1; draw(0); } });
  link.addEventListener("pointerleave", () => { hoverTo = 0; if (reduceMotion) { hover = 0; draw(0); } });
  link.addEventListener("click", spin);
  window.addEventListener("resize", () => { resize(); if (reduceMotion) draw(0); });
  if (reduceMotion) return;

  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = mark.getBoundingClientRect();
    ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (window.innerHeight * 0.8)));
  }, { passive: true });

  // dosednutí z úvodní animace (js/intro.js přidá třídu intro-out) → otočka
  if (root.classList.contains("intro-on")) {
    const mo = new MutationObserver(() => {
      if (root.classList.contains("intro-out")) { mo.disconnect(); setTimeout(spin, 430); }
      else if (!root.classList.contains("intro-on")) mo.disconnect();
    });
    mo.observe(root, { attributes: true, attributeFilter: ["class"] });
  }

  let last = performance.now();
  const loop = (now) => {
    requestAnimationFrame(loop);
    if (now - last < 10.5) return; // rychlé monitory: stačí 60–90 snímků za vteřinu
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (root.classList.contains("intro-on") && !root.classList.contains("intro-out")) return; // pod úvodem není vidět
    py += (ty - py) * Math.min(1, dt * 5);
    hover += (hoverTo - hover) * Math.min(1, dt * 9);
    speed += ((hoverTo ? FAST : IDLE) - speed) * Math.min(1, dt * 2.5);
    angle += speed * dt;
    if (angle > Math.PI / 2) angle -= Math.PI; // na boku přeskočí na druhý bok, takže písmena nikdy nejsou vidět zezadu (zrcadlově)
    draw(now / 1000);
  };
  requestAnimationFrame(loop);
}
