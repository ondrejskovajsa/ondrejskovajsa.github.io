// Mechanické hodinky s průhledem do strojku: ukazují skutečný čas a dají se rozložit na vrstvy. Celé postavené v kódu.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { tlum, mez, hladce, nahoda } from "./pomoc.js?v=3";
// překlad textů (js/jazyk.js); vlastní jména, protože L a T jsou ve scénách i běžné proměnné
const jT = (cs, en) => window.T(cs, en), jL = (cs, en) => window.L(cs, en);

const BARVY = [["modra", jL("Modrý ciferník", "Blue dial"), "#1d3f6e"], ["zelena", jL("Zelený ciferník", "Green dial"), "#1f4a38"], ["cerna", jL("Černý ciferník", "Black dial"), "#1a1b1e"], ["kremova", jL("Krémový ciferník", "Cream dial"), "#d9ceb6"]];
const PI = Math.PI;

function platno(n, kresli) { const c = document.createElement("canvas"); c.width = c.height = n; kresli(c.getContext("2d"), n); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

function studio(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color("#1d2026");
  const d = (w, h, x, y, z, b, c = "#fff") => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(b), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  d(7, 3, 0, 8, 3, 7); d(2.2, 7, -8, 1, 4, 5, "#fff1e0"); d(1.4, 8, 8, 1, 2, 8, "#e2ecff"); d(5, .7, 0, -5, 7, 3); d(1, 6, 3.5, 2, 9, 4); d(4, 2, -4, 5, -7, 6, "#dfe9ff"); d(9, 1, 0, 1.5, -9, 5);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, .015).texture; pm.dispose(); return t;
}

// ozubené kolo: zuby + vykroužené otvory mezi rameny
function kolo(r, zubu, ramen, t = .05, dira = .05) {
  const s = new THREE.Shape(), h = r * 2 * PI / zubu * .55;
  for (let i = 0; i < zubu; i++) for (const [q, rr] of [[0, r - h * .55], [.28, r - h * .55], [.4, r + h * .45], [.62, r + h * .45], [.74, r - h * .55]]) { const a = (i + q) / zubu * 2 * PI; s[i || q ? "lineTo" : "moveTo"](Math.cos(a) * rr, Math.sin(a) * rr); }
  s.closePath();
  const ven = r - h - r * .16, vn = Math.max(dira * 2.2, r * .2);
  if (ramen && ven > vn * 1.4) for (let i = 0; i < ramen; i++) {
    const a0 = (i + .13) / ramen * 2 * PI, a1 = (i + .87) / ramen * 2 * PI, b0 = (i + .26) / ramen * 2 * PI, b1 = (i + .74) / ramen * 2 * PI, p = new THREE.Path();
    p.absarc(0, 0, ven, a0, a1, false); p.absarc(0, 0, vn, b1, b0, true); p.closePath(); s.holes.push(p);
  }
  const d = new THREE.Path(); d.absarc(0, 0, dira, 0, 2 * PI, true); s.holes.push(d);
  return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: .008, bevelSize: .006, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -t / 2);
}
// rotační tvar kolem osy z (profil [r, z])
const rot = (p, seg = 96) => new THREE.LatheGeometry(p.map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(PI / 2);
// plochá tyč se zaoblenými konci z bodu A do B
function kapsle(ax, ay, bx, by, w, t) {
  const L = Math.hypot(bx - ax, by - ay), s = new THREE.Shape(); s.absarc(0, 0, w, PI / 2, PI * 1.5, false); s.absarc(L, 0, w * .86, -PI / 2, PI / 2, false); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2, curveSegments: 20 }).rotateZ(Math.atan2(by - ay, bx - ax)).translate(ax, ay, 0);
}

export async function postav({ renderer, reduceMotion, mobil, stav }) {
  const scene = new THREE.Scene(); scene.environment = studio(renderer);
  const key = new THREE.DirectionalLight("#fff", 1.5); key.position.set(-3, 5, 7); key.castShadow = true; key.shadow.mapSize.setScalar(mobil ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 18 }); key.shadow.bias = -.0005; key.shadow.normalBias = .01; key.shadow.radius = 4; scene.add(key);

  const pruhy = platno(256, (g, n) => { for (let i = 0; i < 8; i++) { const gr = g.createLinearGradient(i * n / 8, 0, (i + 1) * n / 8, 0); gr.addColorStop(0, "#222"); gr.addColorStop(.5, "#ddd"); gr.addColorStop(1, "#222"); g.fillStyle = gr; g.fillRect(i * n / 8, 0, n / 8, n); } }); pruhy.repeat.set(1.5, 1.5);
  const perly = platno(512, (g, n) => { g.fillStyle = "#777"; g.fillRect(0, 0, n, n); for (let y = 0; y <= 16; y++) for (let x = 0; x <= 16; x++) { const px = x * 32, py = y * 32; for (let k = 0; k < 7; k++) { g.strokeStyle = k % 2 ? "#4a4a4a" : "#aaa"; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 3 + k * 2.6, 0, 7); g.stroke(); } } }); perly.repeat.set(1, 1);
  const kuzeT = platno(256, (g, n) => { const r = nahoda(9); g.fillStyle = "#888"; g.fillRect(0, 0, n, n); for (let i = 0; i < 2600; i++) { g.fillStyle = r() < .5 ? "rgba(0,0,0,.12)" : "rgba(255,255,255,.1)"; g.beginPath(); g.ellipse(r() * n, r() * n, 1 + r() * 4, 1 + r() * 2.4, r() * 6, 0, 7); g.fill(); } }); kuzeT.repeat.set(1.4, 1.4);
  const P = (o) => (o.clearcoat ? new THREE.MeshPhysicalMaterial(o) : new THREE.MeshStandardMaterial(o));
  const M = {
    ocel: P({ color: "#c3c7cc", metalness: 1, roughness: .3 }), lesk: P({ color: "#d8dbe0", metalness: 1, roughness: .07 }), mustek: P({ color: "#b9bdc4", metalness: 1, roughness: .3, bumpMap: pruhy, bumpScale: .22 }),
    deska: P({ color: "#4c4f57", metalness: 1, roughness: .42, bumpMap: perly, bumpScale: .5 }), mosaz: P({ color: "#d3a553", metalness: 1, roughness: .26 }), medZl: P({ color: "#c98d5c", metalness: 1, roughness: .22 }),
    rubin: P({ color: "#c0103c", roughness: .08, clearcoat: 1, emissive: "#70001c", emissiveIntensity: .5 }), modry: P({ color: "#1b3f8f", metalness: 1, roughness: .18 }),
    cif: P({ color: BARVY[0][2], metalness: .55, roughness: .34, clearcoat: .8, clearcoatRoughness: .15 }), bila: P({ color: "#f3f1ea", roughness: .5 }), lume: P({ color: "#eef2e4", roughness: .6 }), oranz: P({ color: "#ff6a3d", roughness: .35, clearcoat: .6 }),
    sklo: P({ color: "#ffffff", roughness: .015, transparent: true, opacity: .07, envMapIntensity: 1.6, depthWrite: false }), kuze: P({ color: "#5b331b", roughness: .68, bumpMap: kuzeT, bumpScale: 1.4, clearcoat: .12, clearcoatRoughness: .6 }), nit: P({ color: "#d9c7a5", roughness: .9 }), tmava: P({ color: "#15161a", roughness: .5 }),
  };
  const W = new THREE.Group(); scene.add(W);
  const vrstvy = {};
  const vrstva = (n, kam) => { const g = new THREE.Group(); g.userData.kam = kam; W.add(g); vrstvy[n] = g; return g; };
  const dej = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = !m.transparent; g.add(o); return o; };

  // ---------- pouzdro a řemínek ----------
  const pouzdro = vrstva("pouzdro", -1.1);
  dej(pouzdro, rot([[1.72, -.40], [1.86, -.44], [1.99, -.36], [2.05, -.24], [2.07, -.06], [2.07, .10], [2.04, .16], [1.94, .22], [1.72, .24], [1.72, -.40]], 128), M.ocel);
  const ucho = new THREE.Shape([[1.5, .16], [1.95, .12], [2.3, -.06], [2.52, -.32], [2.54, -.5], [2.42, -.54], [2.1, -.42], [1.5, -.36]].map(([a, b]) => new THREE.Vector2(a, b)));
  const uchoG = new THREE.ExtrudeGeometry(ucho, { depth: .2, bevelEnabled: true, bevelThickness: .045, bevelSize: .045, bevelSegments: 4, curveSegments: 12 }).translate(0, 0, -.1);
  uchoG.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
  for (const x of [-.98, .98]) { dej(pouzdro, uchoG, M.ocel, x, 0, 0); dej(pouzdro, uchoG.clone().rotateZ(PI), M.ocel, x, 0, 0); }
  // korunka
  dej(pouzdro, new THREE.CylinderGeometry(.09, .09, .2, 20).rotateZ(PI / 2), M.ocel, 2.12, 0, -.1);
  dej(pouzdro, kolo(.23, 36, 0, .22, .01).rotateY(PI / 2), M.lesk, 2.33, 0, -.1); dej(pouzdro, new THREE.CylinderGeometry(.17, .17, .02, 32).rotateZ(PI / 2), M.ocel, 2.455, 0, -.1);
  const dno = vrstva("dno", -2.0);
  dej(dno, rot([[1.35, -.44], [1.8, -.47], [1.78, -.52], [1.6, -.57], [1.38, -.57], [1.35, -.44]], 96), M.ocel);
  dej(dno, new THREE.CircleGeometry(1.38, 64), M.sklo, 0, 0, -.53);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI + .3; dej(dno, new THREE.CylinderGeometry(.06, .06, .03, 20).rotateX(PI / 2), M.lesk, Math.cos(a) * 1.58, Math.sin(a) * 1.58, -.575); }
  const remen = vrstva("remen", -1.1), stehy = [];
  for (const sm of [1, -1]) {
    const cesta = new THREE.CatmullRomCurve3([[0, 2.0, -.34], [0, 2.5, -.42], [0, 3.1, -.75], [0, 3.6, -1.35], [0, 3.85, -2.1], [0, 3.8, -2.95]].map(([x, y, z]) => new THREE.Vector3(x, y * sm, z))), N = 60, prof = [], S = 22;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, c = cesta.getPointAt(u), t = cesta.getTangentAt(u), n = new THREE.Vector3(0, -t.z, t.y).multiplyScalar(sm).normalize(), w = .80 - u * .16, k = i === 0 || i === N ? .3 : 1;
      for (let j = 0; j < S; j++) { const a = j / S * 2 * PI, cx = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), .22) * w, cz = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), .6) * (.105 - .03 * u + .03 * (1 - Math.abs(cx / w))) * k; pos.push(cx, c.y + n.y * cz, c.z + n.z * cz); uv.push(cx, u * 3.4); }
      if (i && i < N && i % 2 === 0) for (const s of [-1, 1]) stehy.push([s * (w - .11), c.y + n.y * .108 * 1, c.z + n.z * .108, Math.atan2(t.z, t.y)]);
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + (j + 1) % S, f = [a, b, a + S, b, b + S, a + S]; if (sm > 0) f.reverse(); idx.push(...f); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const o = dej(remen, g, M.kuze); o.material.side = THREE.DoubleSide;
  }
  { const im = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.013, .075, 3, 8), M.nit, stehy.length), m = new THREE.Matrix4(); stehy.forEach(([x, y, z, a], i) => im.setMatrixAt(i, m.makeRotationX(a).setPosition(x, y, z))); remen.add(im); }

  // ---------- strojek ----------
  const deska = vrstva("deska", -.5);
  dej(deska, rot([[0, -.30], [1.66, -.30], [1.70, -.27], [1.70, -.20], [1.66, -.18], [0, -.18]], 96), M.deska);
  dej(deska, rot([[1.36, -.18], [1.70, -.18], [1.70, .12], [1.62, .12], [1.40, -.04], [1.36, -.18]], 96), M.tmava);
  const soukoli = vrstva("soukoli", 0);
  // kola strojku: střed, poloměr, počet zubů, ramena
  const K = [[-.50, .52, .60, 72, 0], [.397, .44, .30, 36, 4], [.583, -.255, .42, 50, 5], [.077, -.68, .24, 29, 4], [-.356, -.604, .20, 15, 3]].map(([x, y, r, z, ra], i) => {
    const g = new THREE.Group(); g.position.set(x, y, -.06 + (i % 2) * .012); soukoli.add(g);
    dej(g, kolo(r, z, ra, .055), i === 4 ? M.ocel : i % 2 ? M.medZl : M.mosaz);
    dej(g, kolo(Math.max(.07, r * .24), 10, 0, .16, .02), M.ocel); dej(g, new THREE.CylinderGeometry(.018, .018, .34, 12).rotateX(PI / 2), M.lesk);
    return { g, r, z };
  });
  // pérovník: víčko s drážkou
  dej(K[0].g, rot([[.0, .03], [.42, .03], [.44, .045], [.46, .03], [.50, .03], [.50, .05], [.40, .07], [.12, .07], [.10, .10], [0, .10]], 64), M.mosaz); for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI; dej(K[0].g, new THREE.BoxGeometry(.004, .22, .006), M.tmava, Math.cos(a + PI / 2) * .27, Math.sin(a + PI / 2) * .27, .072).rotation.z = a; }
  // středové kolečko pod ručičkami
  const stred = new THREE.Group(); soukoli.add(stred); dej(stred, kolo(.15, 18, 0, .08, .03), M.mosaz, 0, 0, .06);
  dej(soukoli, new THREE.CylinderGeometry(.045, .045, .5, 16).rotateX(PI / 2), M.ocel, 0, 0, .05);

  // můstky, kameny a šroubky
  const mustky = vrstva("mustky", .75), sroub = new THREE.CylinderGeometry(.055, .055, .03, 24).rotateX(PI / 2), drazka = new THREE.BoxGeometry(.09, .014, .012), sedlo = rot([[.062, 0], [.088, 0], [.088, .012], [.062, .004]], 32);
  const kamen = (x, y, z) => { dej(mustky, rot([[.024, 0], [.06, 0], [.066, .012], [.052, .02], [.024, .006]], 32), M.rubin, x, y, z); dej(mustky, rot([[.066, 0], [.084, 0], [.084, .014], [.066, .02]], 32), M.mosaz, x, y, z); };
  const rnd = nahoda(13);
  [[0, 152], [1, 48], [2, -20], [3, -78], [4, -122]].forEach(([i, uhel], j) => {
    const { x, y } = K[i].g.position, a = uhel * PI / 180, ex = Math.cos(a) * 1.22, ey = Math.sin(a) * 1.22, z = .045 + j * .0015;
    dej(mustky, kapsle(x, y, ex, ey, i === 0 ? .17 : .125, .06), M.mustek, 0, 0, z); kamen(x, y, z + .085);
    dej(mustky, sedlo, M.lesk, ex, ey, z + .078); dej(mustky, sroub, M.modry, ex, ey, z + .085); dej(mustky, drazka, M.tmava, ex, ey, z + .099).rotation.z = rnd() * 3;
  });

  // setrvačka s vláskem
  const setr = vrstva("setrvacka", 1.25), BX = -.64, BY = -.30, bal = new THREE.Group(); bal.position.set(BX, BY, .17); setr.add(bal);
  dej(bal, rot([[.335, -.03], [.40, -.03], [.40, .03], [.335, .03], [.335, -.03]], 64), M.medZl);
  for (const a of [0, PI / 2]) dej(bal, new THREE.BoxGeometry(.70, .045, .025), M.medZl).rotation.z = a;
  for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI + .39; dej(bal, new THREE.CylinderGeometry(.022, .022, .07, 10).rotateZ(PI / 2).rotateZ(a), M.mosaz, Math.cos(a) * .425, Math.sin(a) * .425, 0); }
  dej(bal, new THREE.CylinderGeometry(.03, .03, .16, 16).rotateX(PI / 2), M.ocel);
  const vlasek = (() => { const p = []; for (let i = 0; i <= 260; i++) { const t = i / 260, a = t * 2 * PI * 6; p.push(new THREE.Vector3(Math.cos(a) * (.05 + .21 * t), Math.sin(a) * (.05 + .21 * t), 0)); } return dej(setr, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 520, .0055, 4), M.modry, BX, BY, .225); })();
  dej(setr, kapsle(BX, BY, -1.22, -.06, .10, .05), M.mustek, 0, 0, .27); { const z = .345; dej(setr, rot([[.024, 0], [.05, 0], [.054, .012], [.024, .006]], 32), M.rubin, BX, BY, z); dej(setr, sroub, M.modry, -1.22, -.06, z); dej(setr, drazka, M.tmava, -1.22, -.06, z + .014).rotation.z = .7; }

  // ---------- ciferník, ručičky, luneta, sklo ----------
  const cif = vrstva("cifernik", 2.05);
  { const s = new THREE.Shape(); s.absarc(0, 0, 1.69, 0, 2 * PI, false); const d = new THREE.Path(); d.absarc(0, 0, 1.26, 0, 2 * PI, true); s.holes.push(d); dej(cif, new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2, curveSegments: 96 }), M.cif, 0, 0, .15); }
  dej(cif, rot([[1.255, .155], [1.285, .155], [1.285, .205], [1.255, .205], [1.255, .155]], 96), M.lesk);
  const ryskG = [], znG = [];
  for (let i = 0; i < 60; i++) { const a = i / 60 * 2 * PI, g = new THREE.BoxGeometry(i % 5 ? .008 : .016, i % 5 ? .045 : .06, .006).translate(0, 1.635, .196).rotateZ(a); ryskG.push(g); }
  for (let i = 0; i < 12; i++) for (const dx of i ? [0] : [-.045, .045]) znG.push([new THREE.BoxGeometry(i % 3 ? .05 : .06, .2, .05).translate(dx, 1.46, .22).rotateZ(-i / 12 * 2 * PI), new THREE.BoxGeometry(i % 3 ? .024 : .032, .165, .01).translate(dx, 1.46, .247).rotateZ(-i / 12 * 2 * PI)]);
  const ryska = dej(cif, mergeGeometries(ryskG), M.bila); dej(cif, mergeGeometries(znG.map((z) => z[0])), M.lesk); dej(cif, mergeGeometries(znG.map((z) => z[1])), M.lume);

  const ruc = vrstva("rucicky", 2.75);
  const rucicka = (L, w, z) => {
    const g = new THREE.Group(), s = new THREE.Shape([[-w * .55, -.02], [-w, L * .55], [0, L], [w, L * .55], [w * .55, -.02]].map(([a, b]) => new THREE.Vector2(a, b))), v = new THREE.Path([[-w * .3, L * .22], [-w * .55, L * .55], [0, L * .86], [w * .55, L * .55], [w * .3, L * .22]].map(([a, b]) => new THREE.Vector2(a, b)));
    s.holes.push(v); dej(g, new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: true, bevelThickness: .012, bevelSize: .010, bevelSegments: 2 }), M.lesk);
    dej(g, new THREE.ShapeGeometry(new THREE.Shape(v.getPoints())), M.lume, 0, 0, .022).castShadow = false; dej(g, new THREE.CylinderGeometry(.105, .105, .04, 32).rotateX(PI / 2), M.lesk, 0, 0, .012); g.position.z = z; ruc.add(g); return g;
  };
  const hod = rucicka(.98, .085, .285), min = rucicka(1.5, .07, .345), vt = new THREE.Group(); vt.position.z = .40; ruc.add(vt);
  dej(vt, new THREE.BoxGeometry(.02, 2.05, .014).translate(0, .6, 0), M.oranz); dej(vt, new THREE.CylinderGeometry(.075, .075, .024, 32).rotateX(PI / 2), M.oranz); dej(vt, new THREE.BoxGeometry(.06, .3, .014).translate(0, -.4, 0), M.oranz); dej(vt, new THREE.CylinderGeometry(.035, .035, .06, 24).rotateX(PI / 2), M.lesk);

  const lun = vrstva("luneta", 3.5);
  dej(lun, rot([[1.70, .20], [1.96, .22], [1.99, .27], [1.97, .33], [1.88, .42], [1.80, .445], [1.73, .43], [1.70, .36], [1.70, .20]], 128), M.lesk);
  const skl = vrstva("sklo", 4.2); dej(skl, rot([[0, .50], [.6, .497], [1.1, .485], [1.5, .46], [1.68, .435], [1.72, .41], [1.72, .37], [1.5, .40], [0, .44]], 96), M.sklo).renderOrder = 3;

  // díly téže skupiny ze stejného materiálu se spojí: místo 127 vykreslení na snímek jich stačí pár desítek
  const slite = [];
  W.traverse((g) => {
    const sk = new Map();
    for (const o of g.children) if (o.isMesh && !o.isInstancedMesh && o !== vlasek) { const k = o.material.uuid + o.castShadow; sk.set(k, [...(sk.get(k) ?? []), o]); }
    for (const l of sk.values()) if (l.length > 1) {
      const geo = l.map((o) => { o.updateMatrix(); const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(o.matrix); for (const n of Object.keys(q.attributes)) if (!["position", "normal", "uv"].includes(n)) q.deleteAttribute(n); return q; });
      const m = new THREE.Mesh(mergeGeometries(geo), l[0].material); m.castShadow = l[0].castShadow; m.receiveShadow = l[0].receiveShadow; m.renderOrder = l[0].renderOrder;
      slite.push([g, m, l]);
    }
  });
  for (const [g, m, l] of slite) { l.forEach((o) => { g.remove(o); o.geometry.dispose(); }); g.add(m); }

  // ---------- stav ----------
  const S = { barva: "modra", dily: 0, rychle: false }, A = { dily: 0 }, cil = new THREE.Color(BARVY[0][2]);
  const ovl = [
    { typ: "barvy", popis: jL("Ciferník", "Dial"), volby: BARVY, ted: () => S.barva, nastav: (v) => { S.barva = v; cil.set(BARVY.find((b) => b[0] === v)[2]); } },
    { typ: "prepinac", popis: jL("Zrychlit čas", "Speed up time"), ted: () => S.rychle, nastav: (v) => { S.rychle = v; } },
    { typ: "tah", popis: jL("Rozložit", "Take apart"), min: 0, max: 100, krok: 1, ted: () => Math.round(S.dily * 100), nastav: (v) => { S.dily = v / 100; } },
  ];
  let posun = 0, takt = 0;
  return {
    scene, camera: new THREE.PerspectiveCamera(30, 1.8, .1, 60), ovladani: ovl,
    kamera: { start: [.42, .16], el: [-.5, 1.0], d: 11.6, cil: [0, 0, 0], sama: .1, az: [-1.25, 1.25], uzky: .66 },
    pohled: () => ({ d: 11.6 + A.dily * 4.2, cil: [0, 0, 0] }),
    prijd() { renderer.toneMappingExposure = 1.25; },
    update(dt, t) {
      A.dily = tlum(A.dily, S.dily, 5, dt); renderer.shadowMap.needsUpdate = true;
      M.cif.color.lerp(cil, 1 - Math.exp(-dt * 6)); M.bila.color.set(S.barva === "kremova" ? "#4a3c28" : "#f3f1ea");
      if (S.rychle) posun += dt * 1000 * 600; else posun = Math.abs(posun) < 1000 ? 0 : posun * Math.exp(-dt * 3);
      const d = new Date(Date.now() + posun), vter = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000;
      // strojek tiká šestkrát za vteřinu
      const q = vter * 6, tik = reduceMotion ? Math.floor(vter) : (Math.floor(q) + hladce(0, .45, q % 1)) / 6;
      vt.rotation.z = -tik / 60 * 2 * PI; min.rotation.z = -vter / 3600 * 2 * PI; hod.rotation.z = -vter / 43200 * 2 * PI;
      stred.rotation.z = min.rotation.z;
      const pohon = S.rychle ? (takt += dt * 3.2) : (takt += 0, tik % 3600) ; // zrychlený čas: kola se jen točí rychleji
      const zaklad = (pohon * 15 / 6) * (2 * PI / K[4].z) * (S.rychle ? 4 : 1);
      let sm = 1; for (let i = 4; i >= 0; i--) { K[i].g.rotation.z = sm * zaklad * K[4].z / K[i].z * (i === 4 ? 1 : .32); sm = -sm; }
      const kmit = reduceMotion ? 0 : Math.sin(t * 2 * PI * (S.rychle ? 4 : 3)) * 2.2; bal.rotation.z = kmit; vlasek.rotation.z = kmit * .25; vlasek.scale.setScalar(1 + kmit * .018);
      for (const g of Object.values(vrstvy)) { const k = g.userData.kam; g.position.z = k * A.dily; }
      W.rotation.set(-.12 + (reduceMotion ? 0 : Math.sin(t * .7) * .025), -.38 * hladce(0, 1, A.dily) + (reduceMotion ? 0 : Math.sin(t * .5) * .04), 0); W.position.y = -.05 + (reduceMotion ? 0 : Math.sin(t * .9) * .04); W.position.x = -mez(A.dily) * .1; W.position.z = -A.dily * 1.0;
      stav(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`);
    },
  };
}
