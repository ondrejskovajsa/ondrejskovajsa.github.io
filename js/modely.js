// Malé 3D modely u projektů v sekci Práce. Stejný styl jako klávesnice nahoře:
// zaoblené tvary, měkké světlo a barva projektu. Všech šest kreslí jeden WebGL renderer
// (každý model do svého plátna), kreslí se jen to, co je zrovna vidět.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = matchMedia("(hover: none)").matches;
const boxes = [...document.querySelectorAll(".wk-model")];

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
} catch {
  document.documentElement.classList.add("no-3d-models");
}
if (renderer && boxes.length) { renderer.debug.checkShaderErrors = false; init(); }

// ---------- pomocníci ----------
const ease = (t) => 1 - Math.pow(1 - t, 3);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const damp = (a, b, k, dt) => a + (b - a) * Math.min(1, k * dt);
const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.5, ...o });

function canvasTex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let shadowTex;
function softShadow(size, y) {
  shadowTex ??= canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, "rgba(0,0,0,.6)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}

function label(text, { ink = "#111", bg = null, w = 256, h = 128, size = 64, weight = 600 } = {}) {
  return canvasTex(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.fillStyle = ink;
    g.font = `${weight} ${size}px "Geist Mono", ui-monospace, Consolas, monospace`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

// ---------- modely ----------
// Každý vrací { root, update(t, dt, act) } – act je 0..1, jak moc je projekt „aktivní“ (najetí myší)

function pizza() {
  const root = new THREE.Group();
  const R = 1.05, CUT = Math.PI / 4, TOP = 0.075, RT = R - 0.1;
  const rand = (() => { let x = 7; return () => ((x = (x * 16807) % 2147483647) / 2147483647); })(); // stejná pizza při každém načtení

  // vrch pizzy jako textura: omáčka, roztavená mozzarella s propečenými místy (souřadnice textury sedí na víčko válce)
  const N = 1024;
  const toPx = (x, z) => [(z / RT * 0.5 + 0.5) * N, (0.5 - x / RT * 0.5) * N];
  const topCv = document.createElement("canvas"), bumpCv = document.createElement("canvas");
  topCv.width = topCv.height = bumpCv.width = bumpCv.height = N;
  const g = topCv.getContext("2d"), bg = bumpCv.getContext("2d");
  g.fillStyle = "#b8321c"; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 260; i++) { // zrnitá rajčatová omáčka
    g.fillStyle = `rgba(${rand() < 0.5 ? "120,20,10" : "230,90,50"},${0.15 + rand() * 0.2})`;
    g.beginPath(); g.arc(rand() * N, rand() * N, 4 + rand() * 18, 0, 7); g.fill();
  }
  bg.fillStyle = "#000"; bg.fillRect(0, 0, N, N);
  const blob = (ctx, x, y, r, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    for (let k = 0; k <= 24; k++) {
      const a = k / 24 * Math.PI * 2, rr = r * (0.75 + rand() * 0.45);
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.fill();
  };
  // mozzarella: velké nepravidelné skvrny, mezi nimi prosvítá omáčka
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 0.42 * N;
    const x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d, r = 40 + rand() * 70;
    blob(g, x, y, r, "#f6e2a8");
    blob(bg, x, y, r, "#9a9a9a");
  }
  for (let i = 0; i < 120; i++) { // zlatavé a propečené bublinky na sýru
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 0.42 * N;
    const x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d, r = 5 + rand() * 16;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rand() < 0.3 ? "rgba(120,60,20,.75)" : "rgba(214,150,60,.7)");
    gr.addColorStop(1, "rgba(214,150,60,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    bg.fillStyle = "#fff"; bg.beginPath(); bg.arc(x, y, r * 0.7, 0, 7); bg.fill();
  }
  const topTex = new THREE.CanvasTexture(topCv); topTex.colorSpace = THREE.SRGBColorSpace; topTex.anisotropy = 4;
  const bumpTex = new THREE.CanvasTexture(bumpCv);
  const topMat = mat("#ffffff", { map: topTex, bumpMap: bumpTex, bumpScale: 2.5, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.35 });

  // okraj: zlatavé těsto s typickými připálenými puchýřky
  const crustTex = canvasTex(512, 128, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#e8b878"); gr.addColorStop(0.5, "#c98a4a"); gr.addColorStop(1, "#e0aa6a");
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = rand() * w, y = h * (0.2 + rand() * 0.45), r = 2 + rand() * 7;
      const sg = c.createRadialGradient(x, y, 0, x, y, r * 1.8);
      sg.addColorStop(0, "rgba(40,22,10,.95)"); sg.addColorStop(0.5, "rgba(80,40,15,.5)"); sg.addColorStop(1, "rgba(80,40,15,0)");
      c.fillStyle = sg; c.beginPath(); c.arc(x, y, r * 1.8, 0, 7); c.fill();
    }
    for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(255,240,200,${rand() * 0.25})`; c.fillRect(rand() * w, rand() * h, 1.5, 1.5); } // mouka
  });
  crustTex.wrapS = THREE.RepeatWrapping;
  const crustMat = mat("#ffffff", { map: crustTex, roughness: 0.85, clearcoat: 0 });
  const doughMat = mat("#e3b47c", { roughness: 0.9, clearcoat: 0 });
  // řez: těsto dole, tenká omáčka a sýr nahoře
  const cutTex = canvasTex(64, 64, (c, w, h) => {
    const gr = c.createLinearGradient(0, h, 0, 0);
    gr.addColorStop(0, "#d9a466"); gr.addColorStop(0.62, "#f0cf98"); gr.addColorStop(0.66, "#b8321c"); gr.addColorStop(0.8, "#b8321c"); gr.addColorStop(0.84, "#f6e2a8"); gr.addColorStop(1, "#f3d58c");
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  });
  const cutMat = mat("#ffffff", { map: cutTex, roughness: 0.7, side: THREE.DoubleSide });

  function part(start, len) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.02, R - 0.06, 0.07, 64, 1, false, start, len), doughMat);
    base.position.y = 0.02;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(RT, RT, 0.012, 64, 1, false, start, len), [doughMat, topMat, doughMat]);
    top.position.y = TOP - 0.006;
    // nadýchaný okraj: zploštělý torus se zvlněním
    const tg = new THREE.TorusGeometry(R - 0.07, 0.085, 14, 96, len);
    const tp = tg.attributes.position;
    for (let k = 0; k < tp.count; k++) {
      const x = tp.getX(k), y = tp.getY(k), z = tp.getZ(k), a = Math.atan2(y, x);
      const wob = 1 + 0.08 * Math.sin(a * 9 + 1) + 0.05 * Math.sin(a * 23);
      const cx = Math.cos(a) * (R - 0.07), cy = Math.sin(a) * (R - 0.07);
      tp.setXYZ(k, cx + (x - cx) * wob, cy + (y - cy) * wob, z * 1.25 * wob);
    }
    tg.computeVertexNormals();
    const crust = new THREE.Mesh(tg, crustMat);
    crust.rotation.x = Math.PI / 2;
    crust.rotation.z = Math.PI / 2 - start - len;
    crust.position.y = 0.06;
    // plochy řezu na obou koncích výseče
    [start, start + len].forEach((a) => {
      const cut = new THREE.Mesh(new THREE.PlaneGeometry(R - 0.08, 0.09), cutMat);
      cut.rotation.y = a - Math.PI / 2;
      cut.position.set(Math.sin(a) * (R - 0.08) / 2, 0.035, Math.cos(a) * (R - 0.08) / 2);
      g.add(cut);
    });
    g.add(base, top, crust);
    return g;
  }
  const whole = part(CUT, Math.PI * 2 - CUT);
  const slice = part(0, CUT);
  root.add(whole, slice);

  // salám: plátky s tukovými zrnky a propečeným okrajem, mírně prohnuté
  const salamiTex = canvasTex(128, 128, (c, w, h) => {
    const gr = c.createRadialGradient(64, 64, 20, 64, 64, 64);
    gr.addColorStop(0, "#b4322a"); gr.addColorStop(0.82, "#9a2420"); gr.addColorStop(1, "#4a120e");
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(250,${200 + rand() * 40},${190 + rand() * 30},.85)`; c.beginPath(); c.arc(14 + rand() * 100, 14 + rand() * 100, 1.5 + rand() * 3.5, 0, 7); c.fill(); }
  });
  const salamiMat = mat("#ffffff", { map: salamiTex, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const salamiGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.025, 28);
  { const p = salamiGeo.attributes.position; for (let k = 0; k < p.count; k++) { const r2 = (p.getX(k) ** 2 + p.getZ(k) ** 2) / 0.0256; p.setY(k, p.getY(k) + r2 * 0.03); } salamiGeo.computeVertexNormals(); }
  const spots = [[0.55, 1.3], [0.62, 2.35], [0.28, 3.0], [0.64, 3.75], [0.6, 4.85], [0.3, 5.45], [0.6, 0.42]];
  spots.forEach(([r, a], i) => {
    const s = new THREE.Mesh(salamiGeo, salamiMat);
    s.position.set(Math.sin(a) * r, TOP + 0.012, Math.cos(a) * r);
    s.rotation.set((rand() - 0.5) * 0.12, rand() * 6, (rand() - 0.5) * 0.12);
    (i === spots.length - 1 ? slice : whole).add(s);
  });

  // bazalka: tvarované lístky se žilkou
  const leaf = new THREE.Shape();
  leaf.moveTo(0, -0.13);
  leaf.quadraticCurveTo(0.09, -0.04, 0, 0.13);
  leaf.quadraticCurveTo(-0.09, -0.04, 0, -0.13);
  const leafGeo = new THREE.ExtrudeGeometry(leaf, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 10 });
  { const p = leafGeo.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) + Math.abs(p.getX(k)) * 0.35); leafGeo.computeVertexNormals(); }
  const basil = mat("#2f8a3e", { roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  [[0.42, 1.85], [0.76, 3.25], [0.18, 4.35], [0.76, 5.75], [0.45, 0.25]].forEach(([r, a], i) => {
    const b = new THREE.Mesh(leafGeo, basil);
    b.rotation.set(-Math.PI / 2, 0, rand() * 6);
    b.position.set(Math.sin(a) * r, TOP + 0.03, Math.cos(a) * r);
    (i === 4 ? slice : whole).add(b);
  });
  // černé olivy
  const olive = mat("#1d1a1c", { roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });
  const oliveGeo = new THREE.TorusGeometry(0.045, 0.022, 10, 20);
  [[0.75, 1.75], [0.45, 2.85], [0.8, 4.3], [0.4, 5.0], [0.78, 5.25], [0.15, 1.0]].forEach(([r, a]) => {
    const o = new THREE.Mesh(oliveGeo, olive);
    o.rotation.x = -Math.PI / 2;
    o.position.set(Math.sin(a) * r, TOP + 0.015, Math.cos(a) * r);
    whole.add(o);
  });

  // natahující se sýr: každé vlákno je jiné (silný pruh, tenká napjatá nitka, plochá blána, rozdvojené vlákno),
  // jen ze sýra u řezu (ne z okraje); liší se tloušťkou, zploštěním, místem zúžení, hrbolky, zkroucením a odstínem
  const cheeseMats = ["#fbe7b4", "#f6dc9a", "#fff0c8"].map((c) => mat(c, { roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.3, emissive: "#3a2a10", side: THREE.DoubleSide }));
  const SEG = 24, RAD = 8;
  const strandIdx = [];
  for (let i = 0; i < SEG; i++) for (let k = 0; k < RAD; k++) {
    const a0 = i * RAD + k, a1 = i * RAD + (k + 1) % RAD, b0 = a0 + RAD, b1 = a1 + RAD;
    strandIdx.push(a0, a1, b0, a1, b1, b0);
  }
  const KINDS = {
    rope:   () => ({ w: 0.034 + rand() * 0.016, fl: 0.55 + rand() * 0.2, neck: 0.32, sag: 0.7 + rand() * 0.5, lump: 0.18 }),
    thread: () => ({ w: 0.009 + rand() * 0.006, fl: 0.9, neck: 0.55, sag: 0.15 + rand() * 0.2, lump: 0.08 }),
    sheet:  () => ({ w: 0.05 + rand() * 0.02, fl: 0.18 + rand() * 0.1, neck: 0.4, sag: 0.5 + rand() * 0.4, lump: 0.25 }),
    drip:   () => ({ w: 0.026 + rand() * 0.01, fl: 0.75, neck: 0.22, sag: 1.3 + rand() * 0.5, lump: 0.35 }),
  };
  // [úhel, vzdálenost od středu, druh]; „fork“ = jedno silné vlákno, které se u dílku rozdělí na dvě tenká
  const layout = [[0.02, 0.14, "rope"], [0.0, 0.27, "thread"], [0.03, 0.36, "sheet"], [0.01, 0.5, "drip"], [0.0, 0.6, "thread"], [0.02, 0.7, "fork"],
    [CUT - 0.02, 0.18, "thread"], [CUT - 0.03, 0.3, "rope"], [CUT - 0.01, 0.45, "fork"], [CUT - 0.02, 0.56, "sheet"], [CUT - 0.0, 0.66, "thread"], [CUT - 0.03, 0.74, "rope"]];
  const strings = [];
  const addStrand = (ang, r, kind, extra = {}) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((SEG + 1) * RAD * 3), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array((SEG + 1) * RAD * 3), 3));
    geo.setIndex(strandIdx);
    const m = new THREE.Mesh(geo, cheeseMats[(rand() * cheeseMats.length) | 0]);
    m.frustumCulled = false; m.visible = false;
    root.add(m);
    const side = ang < CUT / 2 ? -1 : 1; // na zbytku pizzy začíná kousek za řezem, na dílku kousek před ním
    const st = {
      m, ...KINDS[kind](),
      p: new THREE.Vector3(Math.sin(ang + side * (0.03 + rand() * 0.04)) * r, TOP + 0.002, Math.cos(ang + side * (0.03 + rand() * 0.04)) * r),
      q: new THREE.Vector3(Math.sin(ang - side * (0.02 + rand() * 0.03)) * (r + (rand() - 0.5) * 0.05), TOP + 0.002, Math.cos(ang - side * (0.02 + rand() * 0.03)) * (r + (rand() - 0.5) * 0.05)),
      ph: rand() * 6, bow: (rand() - 0.5) * 0.5, tw: (rand() - 0.5) * 4, lf: 2 + rand() * 4, delay: rand() * 0.25,
      ...extra,
    };
    strings.push(st);
    return st;
  };
  layout.forEach(([ang, r, kind]) => {
    if (kind !== "fork") return addStrand(ang, r, kind);
    // rozdvojené: dvě tenká vlákna se společným tlustým kořenem na pizze, konce na dílku od sebe
    const base = addStrand(ang, r, "rope", { neck: 0.7, sag: 0.5, w: 0.03 });
    [-1, 1].forEach((k) => {
      const t2 = addStrand(ang, r, "thread", { w: 0.011, sag: 0.35 + rand() * 0.3 });
      t2.p.copy(base.p).lerp(base.q, 0.0); // stejný kořen
      t2.q.copy(base.q).add(new THREE.Vector3(Math.cos(ang) * k * 0.05, 0, -Math.sin(ang) * k * 0.05));
      t2.fork = true;
    });
    base.stub = true; // kořen dosahuje jen do třetiny délky, dál pokračují tenká vlákna
  });

  // dřevěné prkénko pod pizzou
  const woodTex = canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = "#8a5a32"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const y0 = rand() * h, amp = 3 + rand() * 8, f = 0.008 + rand() * 0.01, ph = rand() * 6;
      c.strokeStyle = `rgba(${rand() < 0.5 ? "60,35,15" : "190,140,90"},${0.1 + rand() * 0.2})`;
      c.lineWidth = 0.6 + rand() * 2.5;
      c.beginPath();
      for (let x = 0; x <= w; x += 8) c.lineTo(x, y0 + Math.sin(x * f + ph) * amp);
      c.stroke();
    }
  });
  const board = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.34, 0.08, 72), [mat("#6e4526", { roughness: 0.7 }), mat("#ffffff", { map: woodTex, roughness: 0.6, clearcoat: 0.3 }), mat("#6e4526")]);
  board.position.y = -0.05;
  root.add(board);
  root.add(softShadow(3.4, -0.1));
  root.rotation.x = 0.12;
  root.position.y = -0.22; // místo nahoře pro zvednutý dílek

  const dir = new THREE.Vector3(Math.sin(CUT / 2), 0, Math.cos(CUT / 2));
  const tiltAxis = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(); // kůrka nahoru, špička dolů
  const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), C = new THREE.Vector3(), P = new THREE.Vector3(), T = new THREE.Vector3(), Nn = new THREE.Vector3(), Bn = new THREE.Vector3(), ref = new THREE.Vector3();
  // jedno vlákno: kvadratická křivka, která se prověsí dolů; průřez se uprostřed ztenčí
  const C2 = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function strand(st, e, t) {
    P0.copy(st.p);
    P1.copy(st.q).applyMatrix4(slice.matrix);
    if (st.stub) P1.lerp(P0, 0.62); // kořen rozdvojeného vlákna
    const len = P0.distanceTo(P1);
    // dvě řídicí body: vlákno se prověsí dolů, vyboulí ven a každé trochu jinak do strany; pomalu se pohupuje
    side.subVectors(P1, P0).cross(up).normalize();
    const sway = Math.sin(t * 1.6 + st.ph) * 0.015 * e;
    C.lerpVectors(P0, P1, 0.33); C2.lerpVectors(P0, P1, 0.66);
    [C, C2].forEach((c, i) => {
      c.y -= len * 0.2 * st.sag * (i ? 0.8 : 1.1);
      c.addScaledVector(dir, len * 0.1 * st.sag);
      c.addScaledVector(side, len * st.bow * (i ? 0.6 : 1) + sway);
    });
    const thin = Math.max(0.25, 1 - len * (st.w < 0.015 ? 0.4 : 1)); // delší = tenčí, nitky se ztenčují míň
    const pos = st.m.geometry.attributes.position, nor = st.m.geometry.attributes.normal;
    for (let i = 0; i <= SEG; i++) {
      const s = i / SEG, u = 1 - s;
      // kubická Bézierova křivka
      P.set(0, 0, 0).addScaledVector(P0, u * u * u).addScaledVector(C, 3 * u * u * s).addScaledVector(C2, 3 * u * s * s).addScaledVector(P1, s * s * s);
      T.set(0, 0, 0).addScaledVector(C.clone().sub(P0), 3 * u * u).addScaledVector(C2.clone().sub(C), 6 * u * s).addScaledVector(P1.clone().sub(C2), 3 * s * s).normalize();
      ref.set(0, 1, 0); if (Math.abs(T.y) > 0.9) ref.set(1, 0, 0);
      Nn.crossVectors(T, ref).normalize(); Bn.crossVectors(T, Nn);
      // průřez: zúžení v místě „neck“, tlusté u úchytů, hrbolky po délce, na konci rozdvojeného kořene do špičky
      const d = s < st.neck ? (st.neck - s) / st.neck : (s - st.neck) / (1 - st.neck);
      let r = st.w * (thin * 0.55 + Math.pow(d, 2.5) * 0.9) * (1 + st.lump * Math.sin(s * st.lf * 6.28 + st.ph) * (1 - Math.pow(d, 4)));
      if (st.stub) r *= 1 - Math.pow(s, 3) * 0.7;
      if (st.fork) r *= 0.6 + 0.4 * Math.min(1, s * 3);
      const tw = st.tw * s;
      for (let k = 0; k < RAD; k++) {
        const ang = k / RAD * Math.PI * 2 + tw, cx = Math.cos(ang), cy = Math.sin(ang) * st.fl;
        const j = i * RAD + k;
        pos.setXYZ(j, P.x + (Nn.x * cx + Bn.x * cy) * r, P.y + (Nn.y * cx + Bn.y * cy) * r, P.z + (Nn.z * cx + Bn.z * cy) * r);
        const ny = Math.sin(ang) / st.fl;
        nor.setXYZ(j, Nn.x * Math.cos(ang) + Bn.x * ny, Nn.y * Math.cos(ang) + Bn.y * ny, Nn.z * Math.cos(ang) + Bn.z * ny);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
  return {
    root, cam: [0, 3.6, 5.3],
    update(t, dt, act) {
      root.rotation.y = t * 0.25;
      // dílek se zvedne nahoru za kůrku (jako když si ho bereš rukou) a lehce se pohupuje
      const e = act * act * (3 - 2 * act);
      slice.position.copy(dir).multiplyScalar(e * 0.1);
      slice.position.y = e * 0.55 + Math.sin(t * 2.4) * 0.02 * e;
      slice.quaternion.setFromAxisAngle(tiltAxis, e * 0.38);
      slice.updateMatrix();
      strings.forEach((st) => {
        st.m.visible = e > 0.02 + st.delay * 0.5; // některá se „odlepí“ až o kousek později
        if (st.m.visible) strand(st, e, t);
      });
    },
  };
}

function faktura() {
  const root = new THREE.Group();
  const paper = new THREE.Group();
  const sheet = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.05, 2.2, 3, 0.02), mat("#efedf5", { roughness: 0.85, clearcoat: 0 }));
  paper.add(sheet);
  const ink = mat("#3a3a44", { roughness: 0.7, clearcoat: 0 });
  const violet = mat("#8b7cff", { roughness: 0.5 });
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.012, 0.16), violet);
  head.position.set(-0.42, 0.03, -0.82);
  paper.add(head);
  [[-0.3, 0.9], [-0.1, 0.6], [0.14, 1.2], [0.32, 1.0], [0.5, 0.7]].forEach(([z, w]) => {
    const l = new THREE.Mesh(new THREE.BoxGeometry(w, 0.01, 0.055), ink);
    l.position.set(-0.68 + w / 2, 0.03, z);
    paper.add(l);
  });
  // QR kód vpravo dole
  const qr = new THREE.Group();
  const cell = new THREE.BoxGeometry(0.06, 0.012, 0.06);
  for (let x = 0; x < 7; x++) for (let z = 0; z < 7; z++) {
    const corner = (x < 2 && z < 2) || (x > 4 && z < 2) || (x < 2 && z > 4);
    if (!corner && ((x * 7 + z * 3 + x * z) % 3 === 0)) continue;
    const c = new THREE.Mesh(cell, ink);
    c.position.set(x * 0.068, 0, z * 0.068);
    qr.add(c);
  }
  qr.position.set(0.26, 0.03, 0.45);
  paper.add(qr);
  // otisk razítka „ZAPLACENO“
  const markMat = new THREE.MeshBasicMaterial({
    map: canvasTex(512, 200, (g) => {
      g.strokeStyle = g.fillStyle = "#7a6af0";
      g.lineWidth = 14;
      g.strokeRect(14, 14, 484, 172);
      g.font = '700 92px "Geist Mono", ui-monospace, monospace';
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("ZAPLACENO", 256, 106);
    }),
    transparent: true, opacity: 0, depthWrite: false,
  });
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.45), markMat);
  mark.rotation.x = -Math.PI / 2;
  mark.rotation.z = 0.22;
  mark.position.set(-0.12, 0.035, -0.05);
  paper.add(mark);
  paper.rotation.y = -0.35;
  root.add(paper);

  // razítko
  const stamp = new THREE.Group();
  const pad = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.12, 0.32, 3, 0.04), mat("#8b7cff"));
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.3, 20), mat("#2a2a2f", { metalness: 0.5, roughness: 0.4 }));
  neck.position.y = 0.2;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), mat("#2a2a2f", { metalness: 0.5, roughness: 0.35 }));
  knob.position.y = 0.42;
  stamp.add(pad, neck, knob);
  stamp.rotation.y = -0.35 + 0.22;
  root.add(stamp);
  root.add(softShadow(3.4, -0.04));

  let phase = 0, was = 0, ceka = 0, hotovo = false;
  return {
    root, cam: [0, 4.6, 4.95],
    // přepnutí na jinou aplikaci: příště začít zase s čistým papírem
    reset() { phase = ceka = markMat.opacity = 0; hotovo = false; },
    update(t, dt, act, ukaz) {
      // vteřinu po zobrazení faktury se sama orazítkuje; další najetí myší to zopakuje
      if (ukaz) {
        ceka += dt;
        if (!hotovo && ceka >= 1) { hotovo = true; if (reduceMotion) markMat.opacity = 1; else phase = 0.0001; }
      } else { ceka = 0; hotovo = false; }
      if (hotovo && act > 0.5 && was <= 0.5 && phase === 0) phase = 0.0001;
      was = act;
      const idleY = 0.85 + Math.sin(t * 1.6) * 0.05;
      let y = idleY;
      if (phase > 0) {
        phase += dt / 0.9;
        const p = phase;
        if (p < 0.35) y = idleY + (0.09 - idleY) * ease(p / 0.35);         // dolů
        else if (p < 0.5) y = 0.09;                                          // přitisk
        else y = 0.09 + (idleY - 0.09) * ease(clamp01((p - 0.5) / 0.5));    // nahoru
        if (p >= 0.35) markMat.opacity = 1;
        if (p >= 1) phase = 0;
      }
      if (!ukaz && phase === 0) markMat.opacity = damp(markMat.opacity, 0, 3, dt);
      stamp.position.set(-0.12, y, -0.02);
      const pressing = phase > 0.33 && phase < 0.52;
      pad.scale.y = pressing ? 0.8 : 1;
      root.rotation.y = Math.sin(t * 0.5) * 0.12;
    },
  };
}

function prevod() {
  const root = new THREE.Group();
  // dokument se zahnutým rohem, ze dvou půlek: zepředu HEIC, zezadu JPG
  const W = 1.05, H = 1.4, F = 0.32;
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, -H / 2); shape.lineTo(W / 2, -H / 2); shape.lineTo(W / 2, H / 2 - F);
  shape.lineTo(W / 2 - F, H / 2); shape.lineTo(-W / 2, H / 2); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.02, bevelSegments: 3, curveSegments: 1 });
  const doc = new THREE.Group();
  const front = new THREE.Mesh(geo, mat("#d7d6de", { roughness: 0.6 }));
  const back = new THREE.Mesh(geo, mat("#fb923c", { roughness: 0.45 }));
  back.position.z = -0.07;
  doc.add(front, back);
  const lf = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshBasicMaterial({ map: label("HEIC", { ink: "#26262c" }), transparent: true, toneMapped: false }));
  lf.position.set(0, -0.12, 0.08);
  const lb = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshBasicMaterial({ map: label("JPG", { ink: "#2a1405" }), transparent: true, toneMapped: false }));
  lb.position.set(0, -0.12, -0.1);
  lb.rotation.y = Math.PI;
  doc.add(lf, lb);
  // ohnutý roh
  const fold = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(W / 2 - F, H / 2), new THREE.Vector2(W / 2 - F, H / 2 - F), new THREE.Vector2(W / 2, H / 2 - F)])), mat("#b9b8c2", { side: THREE.DoubleSide }));
  fold.position.z = 0.075;
  doc.add(fold);
  root.add(doc);

  // kruhová šipka kolem dokumentu
  const ring = new THREE.Group();
  const arcMat = mat("#fb923c", { emissive: "#fb923c", emissiveIntensity: 0.25 });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.045, 10, 64, Math.PI * 1.55), arcMat);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 20), arcMat);
  const a = Math.PI * 1.55;
  tip.position.set(Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0);
  tip.rotation.z = a;
  ring.add(arc, tip);
  ring.rotation.x = Math.PI / 2 - 0.55;
  ring.position.y = -0.1;
  root.add(ring);
  root.add(softShadow(3, -1.0));

  let flip = 0, spin = 0;
  return {
    root, cam: [0, 2.0, 5.0],
    update(t, dt, act) {
      // v klidu se jednou za čas otočí, při najetí se točí pořád (převádí)
      const idle = reduceMotion ? 0 : (Math.floor(t / 3.2) + ease(clamp01((t % 3.2 - 2.4) / 0.8))) * Math.PI;
      spin += dt * act * 5.5;
      flip = idle + spin;
      doc.rotation.y = flip + 0.35;
      doc.position.y = Math.sin(t * 1.4) * 0.06 + 0.05;
      ring.rotation.z += dt * (0.6 + act * 3.5);
    },
  };
}

function paleta() {
  const root = new THREE.Group();
  const TOP = 0.12; // horní plocha palety
  const s = new THREE.Shape();
  s.moveTo(0, -0.95);
  s.bezierCurveTo(0.95, -1.0, 1.35, -0.35, 1.25, 0.25);
  s.bezierCurveTo(1.15, 0.85, 0.45, 1.05, -0.2, 0.98);
  s.bezierCurveTo(-0.85, 0.92, -1.3, 0.5, -1.28, -0.05);
  s.bezierCurveTo(-1.25, -0.4, -0.95, -0.5, -0.7, -0.42);
  s.bezierCurveTo(-0.45, -0.34, -0.35, -0.55, -0.45, -0.72);
  s.bezierCurveTo(-0.5, -0.88, -0.35, -0.95, 0, -0.95);
  const hole = new THREE.Path();
  hole.absellipse(-0.72, 0.08, 0.16, 0.13, 0, Math.PI * 2);
  s.holes.push(hole);

  // dřevo: teplý podklad a jemná vlnitá léta
  const wood = canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, "#d9a466"); gr.addColorStop(1, "#c18248");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const y0 = Math.random() * h, amp = 4 + Math.random() * 10, f = 0.006 + Math.random() * 0.01, ph = Math.random() * 6;
      g.strokeStyle = `rgba(${Math.random() < 0.5 ? "120,70,30" : "245,205,150"},${0.08 + Math.random() * 0.14})`;
      g.lineWidth = 0.6 + Math.random() * 2.2;
      g.beginPath();
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1) * amp * 0.25);
      g.stroke();
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(0.38, 0.38);
  const board = new THREE.Mesh(
    new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.045, bevelSegments: 5, curveSegments: 40 }),
    mat("#ffffff", { map: wood, roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.4, envMapIntensity: 0.55 })
  );
  board.rotation.x = -Math.PI / 2;
  root.add(board);

  // míchací plocha: tahy štětcem se kreslí do průhledné textury a pomalu blednou
  const MW = 0.95, MD = 0.62, MC = new THREE.Vector2(-0.16, 0.3);
  const mixCanvas = document.createElement("canvas");
  mixCanvas.width = 256; mixCanvas.height = 168;
  const mg = mixCanvas.getContext("2d");
  const mixTex = new THREE.CanvasTexture(mixCanvas);
  mixTex.colorSpace = THREE.SRGBColorSpace;
  const mix = new THREE.Mesh(
    new THREE.PlaneGeometry(MW, MD),
    new THREE.MeshPhysicalMaterial({ map: mixTex, transparent: true, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.2, envMapIntensity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  mix.rotation.x = -Math.PI / 2;
  mix.position.set(MC.x, TOP + 0.002, MC.y);
  root.add(mix);

  // kapky barvy: měkká hromádka se špičkou, trochu nepravidelná
  const colors = ["#e3330c", "#f09a00", "#00a067", "#0878d0", "#6a32d8"];
  const spots = [[-0.55, -0.55], [0.05, -0.7], [0.62, -0.47], [0.92, 0.08], [0.62, 0.5]];
  const prof = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16; // 0 = špička, 1 = okraj
    prof.push(new THREE.Vector2(0.21 * Math.sin(u * Math.PI / 2) ** 0.8, 0.15 * (1 - u ** 1.6) + 0.035 * Math.max(0, 1 - u * 5) ** 2));
  }
  prof.reverse();
  const blobs = colors.map((c, i) => {
    const geo = new THREE.LatheGeometry(prof, 40);
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), z = p.getZ(k), y = p.getY(k), a = Math.atan2(z, x);
      const r = 1 + 0.09 * Math.sin(3 * a + i * 1.7) + 0.05 * Math.sin(5 * a + i);
      // špička se trochu stáčí na stranu
      const tw = (y / 0.18) ** 2 * 0.04;
      p.setXYZ(k, x * r + Math.cos(i) * tw, y, z * r + Math.sin(i) * tw);
    }
    geo.computeVertexNormals();
    const b = new THREE.Mesh(geo, mat(c, { roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 0.25, specularIntensity: 0.5 }));
    b.position.set(spots[i][0], TOP - 0.005, spots[i][1]);
    b.rotation.y = i * 1.3;
    root.add(b);
    return b;
  });

  // štětec: špička je v počátku skupiny, rukojeť míří nahoru
  const brush = new THREE.Group();
  const lathe = (pts, m, seg = 28) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), m);
  const bristles = new THREE.Group();
  const hair = lathe([[0, 0], [0.03, 0.012], [0.058, 0.06], [0.068, 0.15], [0.062, 0.27], [0.06, 0.3]], mat("#efe0c2", { roughness: 0.8, clearcoat: 0 }));
  const tipMat = mat(colors[0], { roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 0.25, specularIntensity: 0.5 });
  const wet = lathe([[0, -0.004], [0.034, 0.01], [0.062, 0.06], [0.071, 0.13], [0.069, 0.14]], tipMat);
  bristles.add(hair, wet);
  const ferrule = lathe([[0.066, 0.28], [0.074, 0.3], [0.074, 0.46], [0.07, 0.5], [0.062, 0.53]], mat("#d8c690", { metalness: 1, roughness: 0.22 }));
  const handle = lathe([[0.06, 0.52], [0.068, 0.62], [0.056, 1.05], [0.04, 1.42], [0.034, 1.48], [0, 1.5]], mat("#17171b", { roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 }));
  const band = lathe([[0.042, 1.3], [0.044, 1.36], [0.04, 1.42]], tipMat);
  brush.add(bristles, ferrule, handle, band);
  brush.scale.setScalar(0.9);
  root.add(brush);
  root.add(softShadow(3.4, -0.06));
  root.rotation.y = 0.3;

  // dráha štětce: z místa tahu ke kapce, namočit, zpátky a táhnout po míchací ploše
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const stroke = (u, n) => {
    const off = ((n * 0.37) % 1 - 0.5) * 0.32;
    return v3(MC.x - 0.32 + 0.64 * u, TOP + 0.01, MC.y + off + 0.09 * Math.sin(u * Math.PI * 1.6 + n * 2.1));
  };
  const above = (i) => v3(spots[i][0], TOP + 0.55, spots[i][1]);
  const dip = (i) => v3(spots[i][0], TOP + 0.07, spots[i][1]);
  const sstep = (a, b, t) => ease(clamp01((t - a) / (b - a)));
  const tip = new THREE.Vector3(), prev = new THREE.Vector3(), last = { x: null, y: null };
  const col = new THREE.Color();
  let cyc = 0, contact = 0, fadeT = 0;

  const stamp = (x, z, c) => {
    const cx = ((x - MC.x) / MW + 0.5) * mixCanvas.width, cy = ((z - MC.y) / MD + 0.5) * mixCanvas.height;
    const from = last.x == null ? { x: cx, y: cy } : last;
    const d = Math.hypot(cx - from.x, cy - from.y), n = Math.max(1, Math.ceil(d / 2));
    mg.fillStyle = c;
    for (let k = 1; k <= n; k++) {
      const px = from.x + (cx - from.x) * k / n, py = from.y + (cy - from.y) * k / n;
      mg.beginPath(); mg.ellipse(px, py, 13, 10, 0, 0, Math.PI * 2); mg.fill();
    }
    last.x = cx; last.y = cy;
  };

  return {
    root, cam: [0, 3.9, 4.3],
    update(t, dt, act) {
      cyc += dt * (0.32 + act * 0.5);
      const n = Math.floor(cyc), p = cyc - n, i = n % colors.length;
      const from = stroke(1, n - 1);
      let painting = false;
      if (p < 0.25) {
        const k = sstep(0, 0.25, p);
        tip.lerpVectors(from, above(i), k);
        tip.y += Math.sin(k * Math.PI) * 0.25;
      } else if (p < 0.38) tip.lerpVectors(above(i), dip(i), sstep(0.25, 0.38, p));
      else if (p < 0.5) tip.lerpVectors(dip(i), above(i), sstep(0.38, 0.5, p));
      else if (p < 0.64) {
        const k = sstep(0.5, 0.64, p);
        tip.lerpVectors(above(i), stroke(0, n), k);
      } else {
        const u = sstep(0.64, 0.97, p);
        tip.copy(stroke(u, n));
        painting = p < 0.97;
      }
      // namočení: kapka se zmáčkne, štětec nabere barvu
      blobs.forEach((b, j) => {
        const press = j === i ? clamp01((TOP + 0.22 - tip.y) / 0.15) * clamp01(1 - Math.hypot(tip.x - spots[j][0], tip.z - spots[j][1]) / 0.2) : 0;
        b.scale.set(1 + press * 0.12, 1 - press * 0.3 + Math.sin(t * 2 + j) * 0.015, 1 + press * 0.12);
        if (press > 0.5) tipMat.color.lerp(col.set(colors[j]), Math.min(1, dt * 10));
      });
      contact = damp(contact, painting ? 1 : 0, 14, dt);
      bristles.scale.set(1 + contact * 0.3, 1 - contact * 0.2, 1 + contact * 0.3);
      // nakloněný štětec, při tahu se víc položí proti směru pohybu
      const vx = dt > 0 ? (tip.x - prev.x) / dt : 0;
      prev.copy(tip);
      brush.position.copy(tip);
      brush.rotation.set(-0.25, 0, 0.42 - contact * THREE.MathUtils.clamp(vx * 0.12, -0.25, 0.25));
      // míchací plocha: kreslení a pomalé blednutí
      // (po malých krocích by se 8bitová průhlednost zaokrouhlila na nulu, proto jednou za čas)
      fadeT += dt;
      if (fadeT > 0.25) {
        fadeT = 0;
        mg.globalCompositeOperation = "destination-out";
        mg.fillStyle = "rgba(0,0,0,.04)";
        mg.fillRect(0, 0, mixCanvas.width, mixCanvas.height);
        mg.globalCompositeOperation = "source-over";
      }
      if (painting) stamp(tip.x, tip.z, "#" + tipMat.color.getHexString(THREE.SRGBColorSpace));
      else last.x = null;
      mixTex.needsUpdate = true;
      root.rotation.y = 0.3 + Math.sin(t * 0.4) * 0.15;
    },
  };
}

function kostky() {
  const root = new THREE.Group();
  const PIPS = {
    1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };
  // stěny: [normála, číslo]; protilehlé dávají dohromady 7
  const FACES = [[[0, 1, 0], 1], [[0, -1, 0], 6], [[1, 0, 0], 2], [[-1, 0, 0], 5], [[0, 0, 1], 3], [[0, 0, -1], 4]];
  function die(body, pip) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 5, 0.17), mat(body, { roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.2 })));
    const pg = new THREE.SphereGeometry(0.085, 14, 10);
    const pm = mat(pip, { roughness: 0.5 });
    const n = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
    for (const [normal, num] of FACES) {
      n.set(...normal);
      u.set(normal[1] !== 0 ? 1 : 0, 0, normal[1] !== 0 ? 0 : 1).cross(n).normalize();
      if (u.lengthSq() === 0) u.set(1, 0, 0);
      v.crossVectors(n, u);
      for (const [a, b] of PIPS[num]) {
        const p = new THREE.Mesh(pg, pm);
        p.position.copy(n).multiplyScalar(0.49).addScaledVector(u, a * 0.25).addScaledVector(v, b * 0.25);
        p.scale.set(normal[0] ? 0.3 : 1, normal[1] ? 0.3 : 1, normal[2] ? 0.3 : 1); // placaté tečky
        g.add(p);
      }
    }
    return g;
  }
  const dice = [die("#f4f1ea", "#1d1d22"), die("#f472b6", "#fff6fb")];
  dice[0].position.set(-0.62, 0, 0.1);
  dice[1].position.set(0.62, 0, -0.15);
  dice[1].scale.setScalar(0.9);
  root.add(...dice);
  root.add(softShadow(3.4, -0.52));

  // hod: kostky vyskočí, protočí se a dopadnou na náhodnou stěnu
  const st = dice.map((d, i) => ({
    // pořadí YXZ: otočení kolem svislé osy až nakonec, takže kostka vždy leží rovně na stěně
    from: new THREE.Euler(0, 0.5 + i, i * Math.PI / 2, "YXZ"), to: new THREE.Euler(0, 0, 0, "YXZ"), p: 1,
  }));
  dice.forEach((d, i) => d.rotation.copy(st[i].from));
  const q = Math.PI / 2, rnd = () => Math.round(Math.random() * 3) * q;
  function roll() {
    st.forEach((s, i) => {
      s.from.copy(dice[i].rotation);
      s.to.set(rnd() + Math.PI * 2 * (i ? -1 : 1), s.from.y + (Math.random() - 0.5) * 1.2, rnd() + Math.PI * 2);
      s.p = 0;
    });
  }
  let was = 0, next = 2.5;
  return {
    root, cam: [0, 2.8, 5.0],
    update(t, dt, act) {
      if (act > 0.5 && was <= 0.5) roll();
      was = act;
      if (!reduceMotion && act < 0.1 && t > next) { roll(); next = t + 5 + Math.random() * 3; }
      st.forEach((s, i) => {
        if (s.p < 1) {
          s.p = Math.min(1, s.p + dt / (0.95 + i * 0.12));
          const e = ease(s.p);
          dice[i].rotation.set(
            s.from.x + (s.to.x - s.from.x) * e,
            s.from.y + (s.to.y - s.from.y) * e,
            s.from.z + (s.to.z - s.from.z) * e
          );
          dice[i].position.y = Math.sin(s.p * Math.PI) * 0.9 * (1 - s.p * 0.3);
        } else {
          // po dopadu úhly zkrátit, ať čísla nerostou donekonečna
          s.from.copy(dice[i].rotation);
          dice[i].position.y = Math.sin(t * 1.5 + i) * 0.04;
        }
      });
      root.rotation.y = Math.sin(t * 0.35) * 0.2;
    },
  };
}

function orez() {
  // Fotka psa v horách. Děj: skener přejede fotku a pozadí se za ním rozsype na čtverečky → pes vyskočí
  // z fotky do 3D a dostane bílý obrys → ořezové rohy se stáhnou a fotka se ořízne na čtverec → všechno se vrátí.
  const root = new THREE.Group();
  const W = 1.9, H = 1.36, DOGX = -0.14;
  const bgTex = canvasTex(1024, 733, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#27398f"); sky.addColorStop(0.5, "#d2699c"); sky.addColorStop(0.8, "#ffb36b");
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(w * 0.8, h * 0.34, 20, w * 0.8, h * 0.34, 190);
    glow.addColorStop(0, "rgba(255,236,180,.8)"); glow.addColorStop(1, "rgba(255,236,180,0)");
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff0c4"; g.beginPath(); g.arc(w * 0.8, h * 0.34, 62, 0, 7); g.fill();
    const hills = (color, ys) => {
      g.fillStyle = color; g.beginPath(); g.moveTo(0, h);
      ys.forEach((y, i) => g.lineTo((i / (ys.length - 1)) * w, y * h));
      g.lineTo(w, h); g.fill();
    };
    hills("#8a4f86", [0.58, 0.44, 0.56, 0.4, 0.55, 0.47, 0.6, 0.5]);
    hills("#54346f", [0.7, 0.6, 0.72, 0.58, 0.7, 0.74, 0.6, 0.68]);
    hills("#2c1f4c", [0.82, 0.78, 0.86, 0.8, 0.9, 0.84, 0.78, 0.84]);
  });
  const checkTex = canvasTex(512, 512, (g, w) => {
    const n = 32;
    for (let y = 0; y < w; y += n) for (let x = 0; x < w; x += n) {
      g.fillStyle = ((x + y) / n) % 2 ? "#c9ccd3" : "#e9ebef"; g.fillRect(x, y, n, n);
    }
  });
  checkTex.wrapS = checkTex.wrapT = THREE.RepeatWrapping;

  const pic = new THREE.Group();
  pic.rotation.x = -0.2;
  root.add(pic);

  // podklad: bílá deska + šachovnice (průhledno); při ořezu se zužuje, proto šachovnice mění i výřez textury
  const frame = new THREE.Mesh(new RoundedBoxGeometry(1, 1, 0.07, 4, 0.03), mat("#f1eff5", { roughness: 0.6 }));
  const check = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: checkTex, toneMapped: false }));
  check.position.z = 0.037;
  pic.add(frame, check);

  // pozadí fotky rozřezané na čtverečky (jedna geometrie, body se počítají při rozpadu)
  const NX = 20, NY = 14, N = NX * NY;
  const cw = W / NX, ch = H / NY;
  const pos = new Float32Array(N * 12), uv = new Float32Array(N * 8), index = [];
  const cells = [];
  for (let j = 0, c = 0; j < NY; j++) for (let i = 0; i < NX; i++, c++) {
    cells.push({ x: -W / 2 + (i + 0.5) * cw, y: -H / 2 + (j + 0.5) * ch, d: Math.random() * 0.22, a: Math.random() * 6.28, s: 0.6 + Math.random() * 0.8 });
    const u0 = i / NX, u1 = (i + 1) / NX, v0 = j / NY, v1 = (j + 1) / NY;
    uv.set([u0, v0, u1, v0, u1, v1, u0, v1], c * 8);
    const q = c * 4;
    index.push(q, q + 1, q + 2, q, q + 2, q + 3);
  }
  const tiles = new THREE.BufferGeometry();
  tiles.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  tiles.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  tiles.setIndex(index);
  const photo = new THREE.Mesh(tiles, new THREE.MeshBasicMaterial({ map: bgTex, toneMapped: false, side: THREE.DoubleSide }));
  photo.frustumCulled = false;
  pic.add(photo);
  let lastK = -1;
  function breakUp(k) {
    if (k === lastK) return;
    lastK = k;
    const x = -W / 2 + (W + 0.75) * k; // kam dojel skener
    const hw = cw / 2 + 0.0015, hh = ch / 2 + 0.0015;
    cells.forEach((c, n) => {
      const p = clamp01((x - c.x - c.d) / 0.5), o = p * p, sc = 1 - p;
      const ca = Math.cos(c.a * o), sa = Math.sin(c.a * o), tilt = Math.cos(o * 5 * c.s);
      const cx = c.x + o * 0.5 * c.s, cy = c.y + o * 0.35 * Math.sin(c.a), cz = 0.041 + o * 0.75 * c.s;
      [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].forEach(([dx, dy], m) => {
        const px = dx * sc * tilt, py = dy * sc, i = n * 12 + m * 3;
        pos[i] = cx + px * ca - py * sa; pos[i + 1] = cy + px * sa + py * ca; pos[i + 2] = cz;
      });
    });
    tiles.attributes.position.needsUpdate = true;
  }

  // skener: svítící zelená čára se závojem za sebou
  const scan = new THREE.Group();
  const beamTex = canvasTex(64, 4, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "rgba(94,234,160,0)"); gr.addColorStop(1, "rgba(94,234,160,.75)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(0.4, H), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, toneMapped: false }));
  veil.position.x = -0.2;
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.028, H + 0.16, 0.028), new THREE.MeshBasicMaterial({ color: "#7dffbd", toneMapped: false }));
  scan.add(veil, line);
  scan.position.z = 0.07;
  pic.add(scan);

  // ořezové rohy
  const cornerMat = mat("#12a868", { roughness: 0.5, clearcoat: 0, emissive: "#12a868", emissiveIntensity: 0.25 });
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => {
    const g = new THREE.Group();
    const L = 0.24, T = 0.055;
    const a = new THREE.Mesh(new RoundedBoxGeometry(L, T, T, 3, 0.02), cornerMat);
    const b = new THREE.Mesh(new RoundedBoxGeometry(T, L, T, 3, 0.02), cornerMat);
    a.position.x = -sx * (L - T) / 2; b.position.y = -sy * (L - T) / 2;
    g.add(a, b);
    g.userData = { sx, sy };
    pic.add(g);
    return g;
  });

  // ---------- pes ----------
  const dog = new THREE.Group();
  const fur = mat("#c4611a", { roughness: 0.85, clearcoat: 0 }), cream = mat("#e9d2ae", { roughness: 0.9, clearcoat: 0 });
  const dark = mat("#231815", { roughness: 0.25, clearcoat: 0.8 }), green = mat("#0f9d63"), pink = mat("#d8485c");
  const ball = new THREE.SphereGeometry(1, 32, 24);
  const dome = new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const add = (parent, geo, m, p, s, r) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(...p); o.scale.set(...(Array.isArray(s) ? s : [s, s, s]));
    if (r) o.rotation.set(...r);
    parent.add(o);
    return o;
  };
  add(dog, dome, fur, [0, 0, 0], [0.43, 0.56, 0.3]);
  add(dog, dome, cream, [0, 0, 0.09], [0.25, 0.48, 0.25]);
  const collar = add(dog, new THREE.TorusGeometry(0.235, 0.05, 14, 40), green, [0, 0.45, 0.03], 1, [Math.PI / 2 - 0.12, 0, 0]);
  add(dog, ball, mat("#e0a020", { roughness: 0.3, metalness: 0.3 }), [0, 0.39, 0.29], [0.06, 0.06, 0.03]);
  const paws = [-1, 1].map((s) => add(dog, ball, cream, [s * 0.25, 0.04, 0.3], [0.115, 0.09, 0.13]));
  const head = new THREE.Group();
  head.position.set(0, 0.74, 0.06);
  dog.add(head);
  add(head, ball, fur, [0, 0.02, 0], [0.38, 0.335, 0.31]);
  for (const s of [-1, 1]) {
    add(head, ball, cream, [s * 0.15, -0.1, 0.13], [0.185, 0.15, 0.17]); // tváře
    add(head, ball, cream, [s * 0.14, 0.165, 0.245], [0.055, 0.036, 0.03]); // obočí
  }
  add(head, ball, cream, [0, -0.09, 0.26], [0.135, 0.105, 0.14]); // čumák
  add(head, ball, dark, [0, -0.03, 0.385], [0.06, 0.044, 0.04]);
  const tongue = add(head, ball, pink, [0, -0.2, 0.31], [0.055, 0.085, 0.025], [0.25, 0, 0]);
  const eyes = [-1, 1].map((s) => {
    const e = new THREE.Group();
    e.position.set(s * 0.145, 0.06, 0.27);
    add(e, ball, dark, [0, 0, 0], [0.046, 0.054, 0.035]);
    add(e, ball, new THREE.MeshBasicMaterial({ color: "#fff" }), [0.014, 0.02, 0.031], 0.014);
    head.add(e);
    return e;
  });
  const ears = [-1, 1].map((s) => {
    const e = new THREE.Group();
    e.position.set(s * 0.235, 0.23, -0.02);
    e.rotation.z = -s * 0.3;
    const cone = new THREE.ConeGeometry(0.14, 0.29, 28);
    add(e, cone, fur, [0, 0.1, 0], [1, 1, 0.6]);
    add(e, cone, cream, [0, 0.08, 0.045], [0.6, 0.7, 0.4]);
    head.add(e);
    return e;
  });
  // bílý obrys kolem vystřiženého psa: zvětšené kopie kreslené pod ním
  const uOut = { value: 0 };
  const outMat = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false, side: THREE.BackSide, depthWrite: false });
  outMat.onBeforeCompile = (sh) => {
    sh.uniforms.uOut = uOut;
    sh.vertexShader = "uniform float uOut;\n" + sh.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\n vec2 outDir = normalize((normalMatrix * normal).xy + vec2(1e-5));\n mvPosition.xy += outDir * uOut;\n gl_Position = projectionMatrix * mvPosition;");
  };
  const solids = [];
  dog.traverse((o) => { if (o.isMesh) solids.push(o); });
  solids.forEach((o) => {
    o.renderOrder = 3;
    if (![fur, cream].includes(o.material)) return;
    const c = new THREE.Mesh(o.geometry, outMat);
    c.renderOrder = 2;
    o.add(c);
  });
  // stín psa na desce
  const dogShadow = softShadow(1.5, 0);
  dogShadow.rotation.x = 0;
  dogShadow.material = dogShadow.material.clone();
  dogShadow.renderOrder = 1;
  dogShadow.position.set(DOGX + 0.05, -0.2, 0.043);
  pic.add(dogShadow);
  dog.position.x = DOGX;
  pic.add(dog);
  const floor = softShadow(3.4, -0.86);
  floor.material = floor.material.clone();
  floor.renderOrder = -1;
  root.add(floor);
  // stíny se musí nakreslit před obrysem, jinak by ho zašedily → vlastní míchání, které je pustí mezi neprůhledné
  for (const m of [floor.material, dogShadow.material]) {
    m.transparent = false;
    m.blending = THREE.CustomBlending;
    m.blendSrcAlpha = THREE.OneFactor;
    m.blendDstAlpha = THREE.OneMinusSrcAlpha;
  }

  // ---------- děj ----------
  const LOOP = 9.5, SCAN0 = 1.2, SCAN1 = 2.9, POP = 2.5, CROP = 3.9, HOLD = 7.0, BACK = 8.4;
  const smooth = (a, b, t) => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };
  const spring = (t) => (t <= 0 ? 0 : 1 - Math.exp(-5.5 * t) * Math.cos(9 * t)); // vyskočí, přestřelí a ustálí se
  let T = reduceMotion ? 5.5 : 0, was = 0;
  return {
    root, cam: [0, 0.72, 4.85],
    update(t, dt, act) {
      if (!reduceMotion) {
        // najetí spustí děj znovu od skenu, a dokud je myš na projektu, zůstane pes vystřižený
        if (act > 0.3 && was <= 0.3 && (T < SCAN0 || T > HOLD)) T = SCAN0;
        was = act;
        T += dt;
        if (act > 0.5 && T > HOLD - 0.1) T = HOLD - 0.1;
        if (T > LOOP) T -= LOOP;
      }
      const back = smooth(HOLD, BACK, T); // 0 → 1 návrat do původní fotky
      const cut = T < HOLD ? smooth(SCAN0, SCAN1, T) : 1 - smooth(HOLD + 0.2, BACK, T);
      const pop = T < HOLD ? spring(T - POP) : 1 - back;
      const handles = T < HOLD ? spring((T - CROP) * 1.1) : 1 - back;       // rohy se stáhnou,
      const crop = T < HOLD ? spring((T - CROP - 0.45) * 1.4) : 1 - back;   // deska je hned dožene

      breakUp(cut);
      scan.visible = T > SCAN0 - 0.1 && T < SCAN1 - 0.2;
      scan.position.x = -W / 2 + (W + 0.75) * cut;
      if (scan.position.x > W / 2) scan.visible = false;
      veil.scale.x = Math.max(0.01, Math.min(1, (W * 1.39 * cut) / 0.4)); // na začátku závoj nekouká z fotky ven
      veil.position.x = -0.2 * veil.scale.x;

      // výřez: z celé fotky (W × H) na čtverec kolem psa, střed se přitom posune na psa
      const w = W + (H - W) * crop, cx = DOGX * crop;
      frame.scale.set(w + 0.12, H + 0.12, 1); frame.position.x = cx;
      check.scale.set(w, H, 1); check.position.x = cx;
      checkTex.repeat.set(w / 2.3, H / 2.3);
      checkTex.offset.set((cx - w / 2) / 2.3, 0);
      const hw = W + (H - W) * handles, hx = DOGX * handles;
      corners.forEach((c) => c.position.set(hx + c.userData.sx * (hw / 2 + 0.05), c.userData.sy * (H / 2 + 0.05), 0.07));
      pic.scale.setScalar(1 + crop * 0.12); // čtverec je užší, tak se přiblíží
      pic.position.x = -cx;

      // pes: ve fotce je skoro placatý, pak vystoupí do prostoru
      const look = Math.sin(t * 1.1) * pop;
      dog.scale.set(1 + pop * 0.09, 1 + pop * 0.09, 0.1 + pop * 0.95);
      dog.position.set(DOGX, -H / 2 - pop * 0.03, 0.05 + pop * 0.36);
      dog.rotation.z = Math.sin(Math.max(0, T - POP) * 14) * 0.1 * Math.exp(-Math.max(0, T - POP) * 2.5) * (T > POP && T < HOLD ? 1 : 0);
      head.rotation.set(0, look * 0.3, Math.sin(t * 0.8) * 0.09 * pop);
      ears.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * 0.3 + Math.sin(t * 9 + i) * 0.1 * Math.max(0, Math.sin(t * 0.9 + i * 0.7) - 0.75) * 4 * pop; });
      const blink = (t % 3.4) < 0.14 ? 0.12 : 1;
      eyes.forEach((e) => { e.scale.y = blink; });
      tongue.position.y = -0.17 - 0.035 * pop + Math.sin(t * 8) * 0.012 * pop;
      uOut.value = 0.032 * clamp01(pop);
      dogShadow.material.opacity = 0.85 * clamp01(pop);

      root.rotation.y = -0.06 + Math.sin(t * 0.45) * 0.2;
      pic.position.y = 0.06 + Math.sin(t * 1.1) * 0.03;
    },
  };
}

// Štos oken prohlížeče se skutečnými weby. Je spojený s přepínačem (js/main.js posílá událost „kr-zmena“):
// při přepnutí přední okno odjede a dopředu se posune další web. V předním okně se web pomalu projíždí
// (dlouhý snímek assets/weby/*-dlouhy.webp), v liště je skutečná adresa a přes sklo jde odlesk.
function weby({ rotY = -0.52 } = {}) {
  const root = new THREE.Group();
  const stack = new THREE.Group();
  root.add(stack);
  const slides = [...document.querySelectorAll(".kr-snimek")];
  const srcs = slides.map((li) => li.querySelector("img")?.getAttribute("src") || "");
  const urls = slides.map((li) => {
    try { return new URL(li.querySelector("a").href).host.replace(/^127\.0\.0\.1(:\d+)?|^localhost(:\d+)?/, "ondrejskovajsa.cz") + new URL(li.querySelector("a").href).pathname.replace(/\/$/, ""); }
    catch { return "ondrejskovajsa.cz"; }
  });
  const n = Math.max(slides.length, 1);
  const wrap = (i) => ((i % n) + n) % n;
  const loader = new THREE.TextureLoader();
  const cache = new Map();
  // dlouhý snímek (3 obrazovky), když chybí, tak obyčejný náhled
  const base = (i) => {
    const s = srcs[wrap(i)];
    if (!cache.has(s)) {
      const t = new THREE.Texture();
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 16; // three.js omezí na maximum karty
      t.generateMipmaps = true;
      const done = (img) => { t.image = img; t.needsUpdate = true; };
      loader.load(s.replace(/\.webp$/, "-dlouhy.webp"), (x) => done(x.image), undefined, () => loader.load(s, (x) => done(x.image)));
      cache.set(s, t);
    }
    return cache.get(s);
  };
  const W = 1.92, H = 1.2, BAR = 0.15, D = 0.045;
  // lišta prohlížeče: tečky, adresní řádek se zámkem a skutečnou adresou
  const barCache = new Map();
  const barTex = (i) => {
    const k = wrap(i);
    if (barCache.has(k)) return barCache.get(k);
    const t = canvasTex(1024, Math.round((1024 * BAR) / W), (g, w, h) => {
      g.fillStyle = "#2b2c32"; g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(255,255,255,.06)"; g.fillRect(0, h - 2, w, 2);
      ["#ff5f57", "#febc2e", "#28c840"].forEach((c, j) => { g.fillStyle = c; g.beginPath(); g.arc(30 + j * 26, h / 2, 8, 0, 7); g.fill(); });
      const x0 = 118, pw = 770, ph = 44, y0 = (h - ph) / 2;
      g.fillStyle = "#1b1c20"; g.beginPath(); g.roundRect(x0, y0, pw, ph, 22); g.fill();
      // zámek
      g.strokeStyle = "#9a9aa2"; g.fillStyle = "#9a9aa2"; g.lineWidth = 2.4;
      g.beginPath(); g.arc(x0 + 26, y0 + 18, 5.5, Math.PI, 0); g.stroke();
      g.fillRect(x0 + 18.5, y0 + 18, 15, 12);
      g.font = '500 21px "Geist Mono", ui-monospace, Consolas, monospace';
      g.textBaseline = "middle"; g.fillStyle = "#d6d6dc";
      let u = urls[k];
      while (g.measureText(u).width > pw - 70 && u.length > 10) u = u.slice(0, -2);
      if (u !== urls[k]) u += "…";
      g.fillText(u, x0 + 46, y0 + ph / 2 + 1);
      // obnovit a menu vpravo
      g.strokeStyle = "#7d7d86"; g.lineWidth = 2.6;
      g.beginPath(); g.arc(w - 86, h / 2, 9, 0.5, 5.6); g.stroke();
      [0, 1, 2].forEach((j) => { g.fillStyle = "#7d7d86"; g.beginPath(); g.arc(w - 40, h / 2 - 9 + j * 9, 2.6, 0, 7); g.fill(); });
    });
    barCache.set(k, t);
    return t;
  };
  // odlesk skla: měkký šikmý pruh světla
  const sheenTex = canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, "rgba(255,255,255,0)");
    gr.addColorStop(0.38, "rgba(255,255,255,0)");
    gr.addColorStop(0.47, "rgba(255,255,255,.55)");
    gr.addColorStop(0.53, "rgba(255,255,255,.18)");
    gr.addColorStop(0.62, "rgba(255,255,255,0)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const bodyGeo = new RoundedBoxGeometry(W + 0.05, H + BAR + 0.045, D, 4, 0.022);
  const screenGeo = new THREE.PlaneGeometry(W, H);
  const barGeo = new THREE.PlaneGeometry(W, BAR);
  const win = () => {
    const g = new THREE.Group();
    const body = mat("#25262c", { metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.2, transparent: true });
    const screen = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false });
    const bar = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false });
    const sheen = new THREE.MeshBasicMaterial({ map: sheenTex.clone(), transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    g.add(new THREE.Mesh(bodyGeo, body));
    // lišta nahoře (střed H/2), pod ní obrazovka (střed −BAR/2); dohromady vystředěné v rámečku
    const b = new THREE.Mesh(barGeo, bar); b.position.set(0, H / 2, D / 2 + 0.001);
    const sc = new THREE.Mesh(screenGeo, screen); sc.position.set(0, -BAR / 2, D / 2 + 0.001);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.04, H + BAR + 0.03), sheen); sh.position.set(0, 0, D / 2 + 0.004);
    g.add(b, sc, sh);
    stack.add(g);
    return { g, body, screen, bar, sheen, idx: 0, scroll: 0, clock: 0 };
  };
  const setSite = (w, i) => {
    w.idx = wrap(i);
    w.screen.map?.dispose?.();
    w.screen.map = null; // vlastní kopie snímku (kvůli posunu) až po načtení, viz place()
    base(i);
    w.bar.map = barTex(i);
    w.screen.needsUpdate = w.bar.needsUpdate = true;
    w.scroll = 0; w.clock = 0;
  };
  // 4 okna: tři vidět, čtvrté čeká vzadu neviditelné
  let wins = [win(), win(), win(), win()];
  let cur = Math.max(0, slides.findIndex((li) => li.classList.contains("is-on"))), off = 0, from = 0, to = 0, p = 1;
  const paint = () => wins.forEach((w, k) => setSite(w, cur + k));
  paint();
  // přední okno odjelo: přesune se dozadu a dostane web o tři dál
  const rotate = () => { wins.push(wins.shift()); setSite(wins[3], cur + 3); off = 0; };
  document.addEventListener("kr-zmena", (e) => {
    const { idx, dir } = e.detail;
    if (!dir || reduceMotion) { cur = idx; paint(); off = 0; p = 1; return; }
    if (p < 1 && to === -1) rotate();   // rozjetá animace: doběhnout hned
    cur = idx;
    if (dir > 0) {
      from = 0; to = -1;
      // skok v seznamu přes několik webů: okna vzadu dostanou ty správné
      if (wins[1].idx !== wrap(cur)) [1, 2, 3].forEach((k) => setSite(wins[k], cur + k - 1));
    }
    else { wins.unshift(wins.pop()); setSite(wins[0], cur); from = -1; to = 0; }
    off = from; p = 0;
  });

  // posouvání webu v předním okně: chvíli nahoře, pomalu dolů, chvíli dole, zpátky nahoru
  const smooth = (x) => x * x * (3 - 2 * x);
  const scrollAt = (c) => {
    const T = c % 14;
    if (T < 2.5) return 0;
    if (T < 8.5) return smooth((T - 2.5) / 6);
    if (T < 10.5) return 1;
    if (T < 13) return 1 - smooth((T - 10.5) / 2.5);
    return 0;
  };
  const place = (w, s, spread, dt, t) => {
    let x, y, z, sc = 1, op = 1, light = 1, rx = 0;
    if (s >= 0) {
      x = s * 0.3 * spread; y = s * 0.17 * spread; z = -s * 0.5 * spread;
      sc = 1 - s * 0.05; light = 1 - Math.min(s, 2.5) * 0.22;
      op = s > 2 ? clamp01(3 - s) : 1;
    } else {
      const u = -s; // odjíždí dopředu dolů
      x = -u * 0.25; y = -u * 1.1; z = u * 0.7; rx = u * 0.5; op = 1 - u;
    }
    w.g.position.set(x, y, z);
    w.g.rotation.x = rx;
    w.g.scale.setScalar(sc);
    w.g.visible = op > 0.01;
    w.g.renderOrder = 10 - Math.round(s * 2);
    w.screen.color.setScalar(light);
    w.bar.color.setScalar(0.75 + light * 0.25);
    w.body.opacity = w.screen.opacity = w.bar.opacity = op;
    w.sheen.opacity = 0.09 * op * (0.6 + light * 0.4);
    // web v okně: přední se projíždí, ostatní se vrací nahoru
    const front = Math.abs(s) < 0.02 && p >= 1;
    if (front && !reduceMotion) { w.clock += dt; w.scroll = scrollAt(w.clock); }
    else w.scroll = damp(w.scroll, 0, 3, dt);
    if (!w.screen.map && cache.get(srcs[w.idx])?.image) { w.screen.map = cache.get(srcs[w.idx]).clone(); w.screen.needsUpdate = true; }
    w.screen.visible = !!w.screen.map;
    const m = w.screen.map, img = m?.image;
    if (img?.width) {
      const frac = Math.min(1, (H / W) / (img.height / img.width));
      m.repeat.set(1, frac);
      m.offset.set(0, (1 - frac) * (1 - w.scroll));
    }
    // odlesk se posouvá s náklonem a pomalu sám
    w.sheen.map.offset.x = -0.25 + Math.sin(t * 0.25 + s) * 0.08 - root.rotation.y * 0.6;
  };

  root.add(softShadow(3.8, -0.92));
  root.rotation.set(0.05, rotY, 0);
  return {
    root, cam: [0.3, 1.0, 7.0],
    update(t, dt, act) {
      if (p < 1) {
        p = Math.min(1, p + dt / 0.6);
        off = from + (to - from) * (1 - Math.pow(1 - p, 3));
        if (p >= 1 && to === -1) rotate();
      }
      const spread = 1 + act * 0.35;
      wins.forEach((w, k) => place(w, k + off, spread, dt, t));
      stack.position.set(-0.3, -0.12 + Math.sin(t * 1.3) * 0.04, 0.35);
      root.rotation.y = rotY + Math.sin(t * 0.45) * 0.06;
    },
  };
}

const BUILDERS = { pizza, faktura, prevod, paleta, kostky, orez, weby };

// ---------- scény a kreslení ----------
async function init() {
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  try { await document.fonts.load('600 64px "Geist Mono"'); } catch {}

  const views = boxes.map((box) => {
    const item = box.closest(".app");
    const link = item; // myš nad celou aplikací
    const color = new THREE.Color(`rgb(${getComputedStyle(item).getPropertyValue("--c").trim()})`);
    const scene = new THREE.Scene();
    scene.environment = env;
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(-3, 6, 4);
    const tint = new THREE.PointLight(color, 7, 9, 2);
    tint.position.set(2.6, 1.4, 2);
    scene.add(key, tint);
    const m = BUILDERS[box.dataset.model]();
    const tiltG = new THREE.Group();
    tiltG.add(m.root);
    scene.add(tiltG);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    camera.position.set(...m.cam);
    camera.lookAt(0, 0, 0);
    const canvas = box.querySelector("canvas");
    const v = { box, item, link, scene, camera, m, tiltG, ctx: canvas.getContext("2d"), canvas, visible: false, hover: false, act: 0, t: Math.random() * 10, tx: 0, ty: 0, rx: 0, ry: 0 };

    if (!touch) {
      link.addEventListener("pointerenter", () => (v.hover = true));
      link.addEventListener("pointerleave", () => { v.hover = false; v.tx = v.ty = 0; });
      link.addEventListener("pointermove", (e) => {
        const r = box.getBoundingClientRect();
        v.ty = THREE.MathUtils.clamp((e.clientX - (r.left + r.width / 2)) / r.width, -0.6, 0.6) * 0.35; // víc ne: model by přečníval z plátna
        v.tx = THREE.MathUtils.clamp((e.clientY - (r.top + r.height / 2)) / r.height, -1.5, 1.5) * 0.2;
      });
      link.addEventListener("focusin", () => (v.hover = true));
      link.addEventListener("focusout", () => (v.hover = false));
    }
    return v;
  });

  // Na telefonu není najetí myší: projekt „ožije“, když je uprostřed obrazovky
  if (touch) {
    const mid = new IntersectionObserver((es) => es.forEach((e) => {
      const v = views.find((x) => x.item === e.target);
      v.hover = e.isIntersecting;
      v.item.classList.toggle("on", e.isIntersecting);
    }), { rootMargin: "-38% 0px -38% 0px" });
    views.forEach((v) => mid.observe(v.item));
  }

  // velikost: všechny modely jsou stejně velké, renderer má velikost jednoho
  let px = 0, edge = null;
  // maska okrajů: stíny pod modely jsou širší než plátno, tak se u kraje plynule ztratí místo ostrého řezu
  function makeEdge(size) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d"), f = size * 0.14;
    const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const e = (v) => Math.min(1, v / f);
      const a = e(x) * e(size - 1 - x) * e(y) * e(size - 1 - y);
      img.data[(y * size + x) * 4 + 3] = Math.round(255 * a * a * (3 - 2 * a));
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.round(boxes[0].clientWidth * dpr);
    if (!size || size === px) return;
    px = size;
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    edge = makeEdge(size);
    views.forEach((v) => { v.canvas.width = v.canvas.height = size; draw(v); });
  }
  function draw(v) {
    renderer.render(v.scene, v.camera);
    v.ctx.clearRect(0, 0, px, px);
    v.ctx.drawImage(renderer.domElement, 0, 0);
    if (edge) {
      v.ctx.globalCompositeOperation = "destination-in";
      v.ctx.drawImage(edge, 0, 0);
      v.ctx.globalCompositeOperation = "source-over";
    }
  }

  // široká obrazovka s myší: modely leží přes sebe, kreslí se jen vybraný (css/style.css, .app-detail)
  const prekryv = window.matchMedia("(min-width: 981px) and (hover: hover)");
  let running = false;
  const clock = new THREE.Clock();
  let posl = 0;
  function frame(now) {
    if (now - posl < 10.5) { requestAnimationFrame(frame); return; } // rychlé monitory: stačí 60–90 snímků za vteřinu
    posl = now;
    const dt = Math.min(clock.getDelta(), 0.05);
    let any = false;
    for (const v of views) {
      if (!v.visible) continue;
      any = true;
      const vybrany = !prekryv.matches || v.item.classList.contains("on");
      if (!vybrany) { v.m.reset?.(); continue; }
      v.t += reduceMotion ? 0 : dt;
      v.act = damp(v.act, v.hover ? 1 : 0, 5, dt);
      v.m.update(v.t, dt, v.act, touch ? v.hover : v.videno);
      v.rx = damp(v.rx, v.tx, 5, dt);
      v.ry = damp(v.ry, v.ty, 5, dt);
      v.tiltG.rotation.set(v.rx, v.ry, 0);
      draw(v);
    }
    if (any && !document.hidden) requestAnimationFrame(frame);
    else running = false;
  }
  function start() { if (running) return; running = true; clock.getDelta(); requestAnimationFrame(frame); }

  const io = new IntersectionObserver((es) => {
    es.forEach((e) => { views.find((v) => v.box === e.target).visible = e.isIntersecting; });
    start();
  }, { rootMargin: "120px" });
  // první skutečné zobrazení (ne jen blízko obrazovky): spouští razítko u Faktur
  const poprve = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    views.find((v) => v.box === e.target).videno = true;
    poprve.unobserve(e.target);
  }), { threshold: 0.6 });
  // shadery se zkompilují na pozadí (stránka mezitím nezamrzne), pak se teprve kreslí
  Promise.all(views.map((v) => renderer.compileAsync(v.scene, v.camera))).catch(() => {}).then(() => {
    views.forEach((v) => { io.observe(v.box); poprve.observe(v.box); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
    // první snímek všech (i neviditelných), ať při rychlém posunu nebliká prázdné místo
    views.forEach((v) => v.m.update(v.t, 0, 0));
    new ResizeObserver(resize).observe(boxes[0]);
    resize();
    document.documentElement.classList.add("models-ready");
  });
}

// ---------- velký štos oken v přepínači webů (sekce Práce, Weby pro firmy) ----------
// Vlastní renderer: plátno má jiný tvar než malé čtvercové modely. Když WebGL nejde, zůstanou ploché náhledy.
function initVelky(stage) {
  let r;
  try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { stage.classList.remove("is-3d"); return; }
  r.debug.checkShaderErrors = false;
  r.setClearColor(0x000000, 0);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
  const color = new THREE.Color(`rgb(${getComputedStyle(stage).getPropertyValue("--c").trim()})`);
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-3, 6, 4);
  const tint = new THREE.PointLight(color, 7, 9, 2);
  tint.position.set(2.6, 1.4, 2);
  scene.add(key, tint);
  const m = weby({ rotY: -0.16 });
  const tilt = new THREE.Group();
  tilt.add(m.root);
  scene.add(tilt);
  const cam = new THREE.PerspectiveCamera(26, 1.6, 0.1, 50);
  const canvas = r.domElement;
  canvas.className = "kr-3d";
  canvas.setAttribute("aria-hidden", "true");
  stage.prepend(canvas);
  stage.classList.add("is-3d");

  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.setSize(w, h, false);
    cam.aspect = w / h;
    // užší (vyšší) plátno na mobilu: kamera dál, ať se štos vejde na šířku
    // plátno je o 30 % vyšší než rámeček (místo pro stín), proto kamera úměrně dál
    const dist = 6.5 * Math.max(1, 1.45 / (stage.clientWidth / stage.clientHeight));
    cam.position.set(0.25, 0.75, dist);
    cam.lookAt(0.12, -0.5, 0);
    cam.updateProjectionMatrix();
  };
  new ResizeObserver(fit).observe(canvas);
  fit();

  // výchozí stav = jako při najetí myší: okna roztažená a štos nakloněný (přání uživatele); myš přidá jen malý náklon navíc
  const RX = -0.1, RY = -0.04;
  let hover = false, act = 1, tx = RX, ty = RY, rx = RX, ry = RY, t = 0, visible = false, raf = 0;
  if (!touch) {
    stage.addEventListener("pointerenter", () => (hover = true));
    stage.addEventListener("pointerleave", () => { hover = false; tx = RX; ty = RY; });
    stage.addEventListener("pointermove", (e) => {
      const b = stage.getBoundingClientRect();
      ty = RY + THREE.MathUtils.clamp((e.clientX - (b.left + b.width / 2)) / b.width, -1, 1) * 0.14;
      tx = RX + THREE.MathUtils.clamp((e.clientY - (b.top + b.height / 2)) / b.height, -1, 1) * 0.07;
    });
  }
  const clock = new THREE.Clock();
  let posl = 0;
  const frame = (now) => {
    raf = 0;
    if (now - posl < 10.5) { raf = requestAnimationFrame(frame); return; }
    posl = now;
    const dt = Math.min(clock.getDelta(), 0.05);
    t += reduceMotion ? 0 : dt;
    act = damp(act, hover ? 1.15 : 1, 5, dt);
    m.update(t, dt, act);
    rx = damp(rx, tx, 5, dt);
    ry = damp(ry, ty, 5, dt);
    tilt.rotation.set(rx, ry, 0);
    r.render(scene, cam);
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const go = () => { if (!raf && visible && !document.hidden) { clock.getDelta(); raf = requestAnimationFrame(frame); } };
  m.update(0, 0, act);
  tilt.rotation.set(rx, ry, 0);
  r.compileAsync(scene, cam).catch(() => {}).then(() => {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; go(); }, { rootMargin: "100px" }).observe(stage);
    document.addEventListener("visibilitychange", go);
    r.render(scene, cam);
  });
}
const velkyStage = document.querySelector(".kr-okno");
// Velké snímky (2048 px) se stahují, až když se karusel blíží k obrazovce
if (velkyStage && renderer !== undefined) {
  velkyStage.classList.add("is-3d");
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    initVelky(velkyStage);
  }, { rootMargin: "800px 0px" });
  io.observe(velkyStage);
}
