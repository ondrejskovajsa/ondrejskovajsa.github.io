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
if (renderer && boxes.length) init();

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
  const R = 1.05, CUT = Math.PI / 4;
  const dough = mat("#d9a05b", { roughness: 0.8, clearcoat: 0 });
  const sauce = mat("#c8442c", { roughness: 0.6 });
  const cheese = mat("#f2cf72", { roughness: 0.45, clearcoat: 0.4 });
  const salami = mat("#a3301f", { roughness: 0.5 });
  const basil = mat("#3d9a4c", { roughness: 0.6 });

  // část pizzy: korpus, omáčka, sýr a okraj jako výseč (start, délka)
  function part(start, len) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.1, 48, 1, false, start, len), dough);
    const sa = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.1, R - 0.1, 0.03, 48, 1, false, start, len), sauce);
    sa.position.y = 0.06;
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.16, R - 0.16, 0.03, 48, 1, false, start, len), cheese);
    ch.position.y = 0.085;
    const crust = new THREE.Mesh(new THREE.TorusGeometry(R - 0.04, 0.1, 12, 48, len), dough);
    crust.rotation.x = Math.PI / 2;
    crust.rotation.z = Math.PI / 2 - start - len;
    crust.position.y = 0.06;
    g.add(base, sa, ch, crust);
    [base, sa, ch].forEach((m) => (m.material.side = THREE.DoubleSide));
    return g;
  }
  const whole = part(CUT, Math.PI * 2 - CUT);
  const slice = part(0, CUT);
  root.add(whole, slice);

  // obloha: salám a bazalka (na výseči taky kousek)
  const spots = [[0.55, 1.3], [0.6, 2.4], [0.3, 3.1], [0.62, 3.7], [0.62, 4.8], [0.32, 5.3], [0.62, 0.4]];
  spots.forEach(([r, a], i) => {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 20), salami);
    // three.js měří úhel válce od osy +z, sin/cos tomu odpovídá
    s.position.set(Math.sin(a) * r, 0.11, Math.cos(a) * r);
    (i === spots.length - 1 ? slice : whole).add(s);
  });
  [[0.42, 1.9], [0.75, 3.4], [0.2, 4.4], [0.75, 5.7]].forEach(([r, a]) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), basil);
    b.scale.set(1.3, 0.25, 0.7);
    b.rotation.y = a;
    b.position.set(Math.sin(a) * r, 0.12, Math.cos(a) * r);
    whole.add(b);
  });
  root.add(softShadow(3.2, -0.12));
  root.rotation.x = 0.12;

  const dir = new THREE.Vector3(Math.sin(CUT / 2), 0, Math.cos(CUT / 2));
  return {
    root, cam: [0, 2.9, 3.9],
    update(t, dt, act) {
      root.rotation.y = t * 0.25;
      // výseč se vysune a zvedne, jako by si ji někdo bral
      slice.position.copy(dir).multiplyScalar(act * 0.45);
      slice.position.y = act * 0.32 + Math.sin(t * 3) * 0.02 * act;
      slice.rotation.x = act * 0.18;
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

  let phase = 0, was = 0;
  return {
    root, cam: [0, 4.0, 4.3],
    update(t, dt, act) {
      if (act > 0.5 && was <= 0.5 && phase === 0) phase = 0.0001; // spustit razítkování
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
      if (act < 0.05 && phase === 0) markMat.opacity = damp(markMat.opacity, 0, 3, dt);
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
  const board = new THREE.Mesh(
    new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.04, bevelSegments: 3, curveSegments: 24 }),
    mat("#c99662", { roughness: 0.7, clearcoat: 0.3 })
  );
  board.rotation.x = -Math.PI / 2;
  root.add(board);

  const colors = ["#ff6a3d", "#facc15", "#5eeaa0", "#38bdf8", "#a78bfa"];
  const spots = [[-0.55, -0.55], [0.05, -0.68], [0.6, -0.45], [0.9, 0.12], [0.35, 0.45]];
  const blobs = colors.map((c, i) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), mat(c, { roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
    b.position.set(spots[i][0], 0.14, spots[i][1]);
    b.scale.set(1, 0.42, 1);
    root.add(b);
    return b;
  });

  // štětec
  const brush = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.5, 16), mat("#1f1f24", { clearcoat: 0.8 }));
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.2, 16), mat("#c9c9d1", { metalness: 0.9, roughness: 0.25 }));
  ferrule.position.y = -0.85;
  const tipMat = mat("#38bdf8", { roughness: 0.4 });
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 16), tipMat);
  tip.rotation.x = Math.PI;
  tip.position.y = -1.08;
  brush.add(handle, ferrule, tip);
  root.add(brush);
  root.add(softShadow(3.4, -0.06));
  root.rotation.y = 0.3;

  const col = new THREE.Color();
  return {
    root, cam: [0, 3.9, 4.3],
    update(t, dt, act) {
      blobs.forEach((b, i) => {
        const hop = Math.max(0, Math.sin(t * 6 - i * 0.9)) * act;
        b.position.y = 0.14 + hop * 0.28;
        b.scale.set(1 - hop * 0.15, 0.42 + hop * 0.3, 1 - hop * 0.15);
      });
      // štětec krouží nad paletou a postupně nabírá barvy
      const a = t * (0.5 + act * 1.2);
      brush.position.set(Math.cos(a) * 0.5 + 0.1, 1.22 + Math.sin(t * 2) * 0.05, Math.sin(a) * 0.4 - 0.1);
      brush.rotation.set(0.5 * Math.sin(a), 0, 0.5 + 0.2 * Math.cos(a));
      const idx = Math.floor(((a / (Math.PI * 2)) % 1 + 1) % 1 * colors.length);
      tipMat.color.lerp(col.set(colors[idx]), Math.min(1, dt * 4));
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
  // fotka, ze které při najetí zmizí pozadí: zůstane jen postava na průhledné šachovnici
  const root = new THREE.Group();
  const W = 1.9, H = 1.3;
  const bgTex = canvasTex(512, 350, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#2b3d8f"); sky.addColorStop(0.55, "#e0739a"); sky.addColorStop(1, "#ffb36b");
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = "#ffe6a6"; g.beginPath(); g.arc(w * 0.8, h * 0.36, 34, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#3b2a5c";
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.62); g.lineTo(w * 0.22, h * 0.42); g.lineTo(w * 0.42, h * 0.66); g.lineTo(w * 0.58, h * 0.5); g.lineTo(w * 0.8, h * 0.7); g.lineTo(w, h * 0.55); g.lineTo(w, h); g.fill();
    g.fillStyle = "#1f1736";
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.8); g.lineTo(w * 0.3, h * 0.7); g.lineTo(w * 0.55, h * 0.85); g.lineTo(w * 0.8, h * 0.74); g.lineTo(w, h * 0.82); g.lineTo(w, h); g.fill();
  });
  const checkTex = canvasTex(384, 264, (g, w, h) => {
    const n = 24;
    for (let y = 0; y < h; y += n) for (let x = 0; x < w; x += n) {
      g.fillStyle = ((x + y) / n) % 2 ? "#d9d9de" : "#f4f4f6"; g.fillRect(x, y, n, n);
    }
  });
  // postava: hlava a ramena v mikině
  const personTex = canvasTex(256, 300, (g, w, h) => {
    const body = g.createLinearGradient(0, 150, 0, h);
    body.addColorStop(0, "#5eeaa0"); body.addColorStop(1, "#2a9d68");
    g.fillStyle = body;
    g.beginPath(); g.moveTo(18, h); g.bezierCurveTo(18, 200, 60, 170, 128, 170); g.bezierCurveTo(196, 170, 238, 200, 238, h); g.fill();
    g.fillStyle = "#e9b48a"; g.fillRect(108, 130, 40, 50);
    g.beginPath(); g.ellipse(128, 100, 52, 62, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#3a2a22";
    g.beginPath(); g.ellipse(128, 66, 56, 36, 0, Math.PI, Math.PI * 2); g.fill();
    g.fillRect(72, 60, 112, 16);
  });
  const frame = new THREE.Mesh(new RoundedBoxGeometry(W + 0.12, H + 0.12, 0.06, 3, 0.025), mat("#e9e7ee", { roughness: 0.6 }));
  const check = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: checkTex, toneMapped: false }));
  check.position.z = 0.031;
  const bgMat = new THREE.MeshBasicMaterial({ map: bgTex, toneMapped: false, transparent: true });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(W, H), bgMat);
  bg.position.z = 0.033;
  const person = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.92), new THREE.MeshBasicMaterial({ map: personTex, toneMapped: false, transparent: true }));
  person.position.set(-0.2, -H / 2 + 0.46, 0.04);
  // „skener“: zelená linka, která přejede přes fotku, když se pozadí maže
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(0.03, H + 0.06), new THREE.MeshBasicMaterial({ color: "#5eeaa0", toneMapped: false, transparent: true }));
  scan.position.z = 0.05;
  const pic = new THREE.Group();
  pic.add(frame, check, bg, person, scan);
  pic.rotation.x = -0.28;
  pic.position.y = 0.15;
  root.add(pic);
  root.add(softShadow(3.4, -0.75));

  let k = 0;
  return {
    root, cam: [0, 1.0, 5.0],
    update(t, dt, act) {
      // v klidu se pozadí občas samo „odstraní“ a vrátí, při najetí zmizí a zůstane pryč
      const idle = reduceMotion ? 0 : clamp01(Math.sin(t * 0.7) * 2.2 - 1.2);
      k = damp(k, Math.max(act, idle), 4, dt);
      bgMat.opacity = 1 - k;
      person.position.z = 0.04 + k * 0.22;
      person.scale.setScalar(1 + k * 0.06);
      scan.position.x = -W / 2 + W * k;
      scan.material.opacity = Math.sin(Math.PI * k) * 0.95;
      root.rotation.y = Math.sin(t * 0.45) * 0.22;
      pic.position.y = 0.15 + Math.sin(t * 1.1) * 0.04;
    },
  };
}

const BUILDERS = { pizza, faktura, prevod, paleta, kostky, orez };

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
    const item = box.closest(".wk");
    const link = box.closest(".wk-link");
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
        v.ty = THREE.MathUtils.clamp((e.clientX - (r.left + r.width / 2)) / r.width, -1.5, 1.5) * 0.35;
        v.tx = THREE.MathUtils.clamp((e.clientY - (r.top + r.height / 2)) / r.height, -1.5, 1.5) * 0.2;
      });
      link.addEventListener("focus", () => (v.hover = true));
      link.addEventListener("blur", () => (v.hover = false));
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
  let px = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.round(boxes[0].clientWidth * dpr);
    if (!size || size === px) return;
    px = size;
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    views.forEach((v) => { v.canvas.width = v.canvas.height = size; draw(v); });
  }
  function draw(v) {
    renderer.render(v.scene, v.camera);
    v.ctx.clearRect(0, 0, px, px);
    v.ctx.drawImage(renderer.domElement, 0, 0);
  }

  let running = false;
  const clock = new THREE.Clock();
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    let any = false;
    for (const v of views) {
      if (!v.visible) continue;
      any = true;
      v.t += reduceMotion ? 0 : dt;
      v.act = damp(v.act, v.hover ? 1 : 0, 5, dt);
      v.m.update(v.t, dt, v.act);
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
  views.forEach((v) => io.observe(v.box));
  document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
  new ResizeObserver(resize).observe(boxes[0]);
  resize();
  // první snímek všech (i neviditelných), ať při rychlém posunu nebliká prázdné místo
  views.forEach((v) => { v.m.update(v.t, 0, 0); draw(v); });
  document.documentElement.classList.add("models-ready");
}
