// Dům v krajině: denní doba (slunce, soumrak, noc) a počasí (déšť, bouřka, sníh, mlha).
// Klikací místa (dveře, vrata, světla, oheň…) jsou v poli body dole; kreslí je galerie.js.
// Dům a auto jsou z Blenderu (assets/3d/*.glb), krajina, stromy, obloha a počasí se počítají tady.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { nactiModel, sAO, slouc, zVrcholu, SUM, sumTextura, dech, zare, kuzel, tlum, mez, hladce, nahoda } from "./pomoc.js?v=3";
import { materialyAuta, oblec } from "./auto.js?v=6";
// překlad textů (js/jazyk.js); vlastní jména, protože L a T jsou ve scénách i běžné proměnné
const jT = (cs, en) => window.T(cs, en), jL = (cs, en) => window.L(cs, en);

const C = (h) => new THREE.Color(h);
// hodina, nebe nahoře, u obzoru, barva slunce, síla slunce, síla měsíce, expozice
const DEN = [
  [0, "#0c1638", "#22345f", "#ff9a6a", 0, 1.1, 1.3], [4.6, "#0c1638", "#22345f", "#ff9a6a", 0, 1.1, 1.3],
  [5.6, "#2b3d74", "#8a6a80", "#ff9a6a", .15, .4, 1.1], [6.5, "#4f7cc0", "#f2b184", "#ffb27a", 2.4, 0, .98],
  [8.5, "#3a7fd4", "#b8d8f0", "#ffe2bd", 4.6, 0, .96], [13, "#2a70ce", "#a9d2f0", "#fff3e0", 5.6, 0, .95], [17, "#3a7cca", "#c6d4d8", "#ffe0b0", 5.0, 0, .97],
  [18.8, "#4f80c4", "#eec294", "#ffb366", 3.8, 0, .98], [19.6, "#43599e", "#e79f78", "#ff8a4c", 2.4, 0, .98], [20.3, "#2b4384", "#8390b8", "#ff8a68", .25, .3, 1.3],
  [21.4, "#121d46", "#31427a", "#ff6a50", 0, .9, 1.2], [24, "#0c1638", "#22345f", "#ff9a6a", 0, 1.1, 1.3],
].map(([h, z, o, s, si, mi, e]) => ({ h, z: C(z), o: C(o), s: C(s), si, mi, e }));

const POCASI = {
  jasno: { mraky: .46, sero: 0, tma: 1, dest: 0, snezeni: 0, mlha: .0034, vitr: .35, mokro: 0, snih: 0, blesk: 0 },
  dest: { mraky: 1, sero: .86, tma: .72, dest: .75, snezeni: 0, mlha: .0105, vitr: .6, mokro: 1, snih: 0, blesk: 0 },
  bourka: { mraky: 1, sero: .95, tma: .42, dest: 1, snezeni: 0, mlha: .0115, vitr: 1, mokro: 1, snih: 0, blesk: 1 },
  snih: { mraky: .95, sero: .7, tma: .95, dest: 0, snezeni: 1, mlha: .0115, vitr: .3, mokro: 0, snih: 1, blesk: 0 },
  mlha: { mraky: .8, sero: .75, tma: .9, dest: 0, snezeni: 0, mlha: .036, vitr: .12, mokro: .35, snih: 0, blesk: 0 },
};

const KONEC = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}";

// společné hodnoty počasí pro všechny shadery
const G = { uSnih: { value: 0 }, uMokro: { value: 0 }, uNoc: { value: 0 }, uCas: { value: 0 }, uVitr: { value: .35 }, uDest: { value: 0 }, uSum: { value: null }, uLampy: { value: new THREE.Vector4() }, uLampy2: { value: new THREE.Vector4() }, uSvetla: { value: new THREE.Vector4() }, uPracovna: { value: 0 } };
// Večerní lampy (okno obýváku, dveře, garáž, ohniště) se počítají přímo v shaderech: jsou mnohem levnější než skutečná světla.
const LAMPY = `uniform vec4 uLampy, uLampy2;
  float lampa(vec3 d, float dosah){ float q = dot(d, d); float w = max(1. - q / (dosah * dosah), 0.); return w * w * pow(q + .05, -.8); }
  vec3 lampy(vec3 p, vec3 n){
    vec3 a = vec3(-2.2, 2.6, 2.9) - p, b = vec3(2.2, 1.95, 3.5) - p, c = vec3(7.2, 2.1, 3.4) - p, e = vec3(-1.35, .95, 5.15) - p;
    float okno = lampa(a, 13.) * max(dot(n, normalize(a)), 0.) * smoothstep(.5, .99, dot(normalize(a), vec3(.092, .593, -.8))) * 1.6;
    vec3 zad = vec3(0.);
    if (uLampy2.x + uLampy2.y + uLampy2.z > .01) { // světelný řetěz, skleník, otevřená garáž
      vec3 f = vec3(-2.9, 2.35, -4.9) - p, g = vec3(7.8, 1.7, -9.2) - p, h = vec3(7.2, 2., 1.9) - p;
      zad = vec3(1., .52, .2) * (lampa(f, 10.) * max(dot(n, normalize(f)), 0.) * uLampy2.x + lampa(h, 9.) * max(dot(n, normalize(h)), 0.) * smoothstep(2.3, 2.6, p.z) * uLampy2.z) + vec3(1., .5, .75) * min(lampa(g, 7.), .62) * max(dot(n, normalize(g)), 0.) * uLampy2.y;
    }
    return zad + vec3(1., .44, .13) * okno * uLampy.x + vec3(1., .48, .16) * (lampa(b, 8.) * max(dot(n, normalize(b)), 0.) * uLampy.y + lampa(c, 9.) * max(dot(n, normalize(c)), 0.) * uLampy.z) + vec3(1., .2, .025) * lampa(e, 7.) * max(dot(n, normalize(e)), 0.) * uLampy.w;
  }`;

// sníh na plochách obrácených nahoru, mokro všude; ao = materiál zná zapečené stíny (pod okap nesněží)
const pocasi = (ao = true, barva = "", vrchol = "") => (s) => {
  Object.assign(s.uniforms, G);
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp; uniform float uCas, uVitr, uSnih;")
    .replace("#include <begin_vertex>", `#include <begin_vertex>\n${vrchol}`)
    .replace("#include <project_vertex>", `vec4 wpp = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wpp = instanceMatrix * wpp;
      #endif
      vWp = (modelMatrix * wpp).xyz;
      #include <project_vertex>`);
  s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vWp; uniform float uSnih, uMokro, uNoc, uCas, uDest;${SUM}${LAMPY}`)
    .replace("#include <color_fragment>", `#include <color_fragment>\n${barva}`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      vec3 wN = inverseTransformDirection(normal, viewMatrix);
      float sn = 0.;
      if (uSnih + uMokro > .002) {
        vec2 sq = vWp.xz + vWp.y * .37; float nz = smoothstep(.22, .74, fbm(sq * .8) * .6 + fbm(mat2(.8, .6, -.6, .8) * sq * 2.7 + 7.) * .4);
        float otev = ${ao ? "smoothstep(.16, .42, vAo)" : "1."};
        if (vWp.x > 5.05 && vWp.x < 9.4 && vWp.z > -2.6 && vWp.z < 2.4 && vWp.y < 2.7) otev = 0.;          // v garáži
        if (vWp.x > 6.56 && vWp.x < 9.04 && vWp.z > -10.94 && vWp.z < -7.46 && vWp.y < 1.85) otev = 0.;   // ve skleníku
        float mk = uMokro * mix(.35, 1., smoothstep(-.1, .5, wN.y)) * otev;
        diffuseColor.rgb *= 1. - .42 * mk * step(.2, roughnessFactor); roughnessFactor = mix(roughnessFactor, roughnessFactor * .34 + .03, mk);
        sn = smoothstep(0., .3, uSnih * 1.6 - nz * .85) * smoothstep(.28, .55, wN.y + (nz - .5) * .22) * otev;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .88, .95), sn); roughnessFactor = mix(roughnessFactor, .82, sn); metalnessFactor *= 1. - sn;
      }
      if (dot(uLampy + uLampy2, vec4(1.)) > .01 && vWp.z > -17. && vWp.z < 17.) totalEmissiveRadiance += diffuseColor.rgb * (1. - metalnessFactor) * lampy(vWp, wN);`);
};

// obyčejné povrchy domu: [barva, hrubost, kovovost]; všechny se spojí do jedné sítě
const POVRCHY = {
  omitka: ["#e9e4da", .92], drevo: ["#9a6a42", .7], terasa: ["#8f6d50", .72], drevo_n: ["#8a6444", .7], strecha: ["#34383d", .48, .35], ram: ["#232629", .5, .2], kov: ["#9aa0a6", .32, .9],
  beton: ["#a39e96", .9], dlazba: ["#8e8a84", .88], podklad: ["#2a2724", .95], strk: ["#77736c", .98], rohoz: ["#3d352d", 1], vrata: ["#3b3f44", .5, .2], dvere: ["#7d4f2f", .55], solar: ["#0d1524", .1, .3],
  latka: ["#c9c0b0", 1], keramika: ["#b4633f", .75], ocel: ["#4a3a32", .75, .5], poleno: ["#a98258", .9], poleno2: ["#8f6a45", .9],
  hlina: ["#3d2c1f", 1], kamen: ["#87847c", .9], kamen2: ["#6f6d68", .92], kamen3: ["#94856d", .92], leknin: ["#3f6b34", .6], kvet: ["#e8b7c6", .8], rajce: ["#b8301c", .45], salat: ["#5d8a3a", .8], posta: ["#c23a20", .5], posta_t: ["#2f4a43", .42, .25], papir: ["#efeae0", .85], lano: ["#b79f78", 1], dyne: ["#d9772a", .6], rez: ["#cfc8bc", .9],
};
// vnitřek domu: [barva, jak svítí večer] (bez skutečných lamp, ty by prosvítaly zdí)
const VNITREK = {
  i_zed: ["#d8cbb6", .8], i_podlaha: ["#8d6a47", .7], i_drevo: ["#8d623c", .8], i_tmava: ["#26262a", .6], i_kamen: ["#b9b4aa", .8], i_latka: ["#7d8577", .9], i_oranz: ["#c2622f", .9], i_koberec: ["#a89880", .7],
  i_kniha1: ["#7d3a2c", 1], i_kniha2: ["#2f4a58", 1], i_kniha3: ["#b08a3e", 1], i_obraz: ["#3f5f73", .9], i_zaves: ["#d9cdb8", 1.1], i_lampa: ["#ffe2b0", 6],
  i_papir: ["#e9e3d8", .8], i_perina: ["#c3c8bd", .85], i_prehoz: ["#b4623a", .9], i_list: ["#4c6b3c", .8], i_kov: ["#9aa0a6", .5], i_garaz: ["#c4c0b6", .7], i_beton: ["#7f7c76", .6], i_ram: ["#1c6670", .75], i_bok: ["#a5783f", .6], i_kuze: ["#6b3f22", .75], i_kov2: ["#5c6066", .6], i_krabice: ["#a68a63", .8], i_dvere: ["#b08a5f", .75], i_dvere2: ["#8a6842", .75],
};
// jeden materiál pro všechny sloučené povrchy (dům, kmeny, auto)
function povrch() {
  const p = pocasi();
  const m = sAO(new THREE.MeshStandardMaterial(), 1, (s) => { p(s); zVrcholu(s); }, "povrch"); m.vertexColors = true; return m;
}
function materialyDomu() {
  const i = sAO(new THREE.MeshStandardMaterial({ roughness: .85 }), 1, (s) => {
    s.uniforms.uSvetla = G.uSvetla; s.uniforms.uPracovna = G.uPracovna; s.uniforms.uNoc = G.uNoc; zVrcholu(s);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp; uniform vec4 uSvetla; uniform float uPracovna; uniform float uNoc;").replace("float roughnessFactor = vRm.x;", "float roughnessFactor = .85;").replace("float metalnessFactor = vRm.y;", "float metalnessFactor = 0.;")
      .replace("#include <emissivemap_fragment>", "float sviti = vWp.x > 5.01 ? uSvetla.w : vWp.x > 2.35 && vWp.y < 2.8 ? (vWp.z > -.45 ? uSvetla.y : uPracovna) : vWp.x > .35 && vWp.y < 2.8 ? uSvetla.z : uSvetla.x; totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .93, .84) * .2 * (1. - uNoc) * (.2 + .8 * vAo); totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .66, .34) * sviti * vRm.x * (.25 + .75 * sqrt(vAo));");
  }, "vnitrek"); i.vertexColors = true;
  return {
    povrch: povrch(), vnitrek: i,
    svit_r: new THREE.MeshStandardMaterial({ color: "#fff3dc", emissive: "#ffb765", emissiveIntensity: 0 }),
    svit_s: new THREE.MeshStandardMaterial({ color: "#fff", emissive: "#ff9ad0", emissiveIntensity: 0 }),
    svit: new THREE.MeshStandardMaterial({ color: "#fff3dc", emissive: "#ffc27a", emissiveIntensity: 0 }),
    sklo: new THREE.MeshStandardMaterial({ color: "#0f1a20", roughness: .03, transparent: true, opacity: .26, envMapIntensity: 1.25, depthWrite: false }),
    sklo_s: new THREE.MeshStandardMaterial({ color: "#101c26", roughness: .04, metalness: .1, emissive: "#ffb061", emissiveIntensity: 0 }),
  };
}

// ---------- krajina ----------
const sumJS = (() => {
  const h = (x, y) => { const a = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return a - Math.floor(a); };
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g; };
  return (x, y) => { let a = .5, s = 0; for (let i = 0; i < 4; i++) { s += a * n(x, y); x *= 2.03; y *= 2.03; a *= .5; } return s; };
})();
function vyska(x, z) {
  const r = Math.hypot(x - 1.5, z - 1);
  let y = hladce(17, 60, r) * (sumJS(x * .03 + 9, z * .03 + 4) - .42) * 9;
  y += hladce(45, 150, r) * sumJS(x * .011 + 2, z * .011 + 7) * 19 * (z < 20 ? 1 : .55);
  return y - hladce(16, 60, z) * 3.2 - .03;
}
// osa příjezdové cesty (od garáže dopředu)
const cestaX = (z) => 7.24 + Math.sin(Math.max(0, z - 10) * .06) * 7 * hladce(10, 40, z);

// Mapa zahrady: kde je štěrk (R), záhon s hlínou (G) a sekaný trávník (B). Čte ji povrch země i tráva, která tam pak neroste.
const MAPA = { x: -14, z: -16, w: 28, h: 14, px: 32 };
let mapaD;
function mapaZahrady() {
  const c = document.createElement("canvas"), k = MAPA.px; c.width = MAPA.w * k; c.height = MAPA.h * k;
  const g = c.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
  g.setTransform(k, 0, 0, k, -MAPA.x * k, -MAPA.z * k); g.lineCap = g.lineJoin = "round"; g.globalCompositeOperation = "lighter";
  g.fillStyle = "#00f"; g.fillRect(-12, -15.1, 25.2, 12.4);
  const cara = (barva, sirka, b) => { g.strokeStyle = barva; g.lineWidth = sirka; g.beginPath(); b.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); };
  // záhony podél plotu a u domu (vlnitý okraj)
  const vlna = (x0, z0, x1, z1, s) => { const b = []; for (let i = 0; i <= 40; i++) { const t = i / 40; b.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]); } b.forEach(([x, z], i) => { g.fillStyle = "#0f0"; g.beginPath(); g.arc(x, z, s * (1 + .28 * Math.sin(i * .62) + .12 * Math.sin(i * 1.7)), 0, 7); g.fill(); }); };
  vlna(-11.5, -14.5, 12.7, -14.5, .58); vlna(-11.6, -4.2, -11.6, -14.5, .48); vlna(12.8, -6.6, 12.8, -14.5, .46); vlna(.2, -3.1, 4.4, -3.1, .75); vlna(5.1, -2.8, 9.4, -2.8, .7); vlna(-5.35, -3, -5.35, -6, .42); vlna(-10.4, -13.4, -10.2, -13.6, .7);
  // štěrkové cesty
  cara("#f00", 1.15, [[-.9, -5.25], [.6, -5.45], [2.2, -5.95], [4.2, -6.45], [6.2, -6.75], [7.9, -6.95]]); cara("#f00", 1.1, [[1.25, -5.9], [1.25, -13]]); cara("#f00", 1.0, [[-2.25, -6], [-2.25, -8.7]]); cara("#f00", 1.9, [[.9, -13.4], [1.6, -13.4]]); cara("#f00", .9, [[7.8, -7], [7.8, -7.4]]);
  g.fillStyle = "#f00"; g.fillRect(1.75, -12.3, 3.1, 5); // štěrk mezi záhony
  g.fillStyle = "#f00"; g.beginPath(); for (let i = 0; i <= 80; i++) { const u = i / 80 * 6.2832, k = tvarJ(u) * (1.13 + .04 * Math.sin(u * 5) + .03 * Math.sin(u * 9 + 1)); g[i ? "lineTo" : "moveTo"](JEZ.x + JEZ.a * k * Math.cos(u), JEZ.z - JEZ.b * k * Math.sin(u)); } g.fill(); // břeh jezírka
  mapaD = g.getImageData(0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
const naMape = (x, z) => { const i = Math.floor((x - MAPA.x) * MAPA.px), j = Math.floor((z - MAPA.z) * MAPA.px); if (!mapaD || i < 0 || j < 0 || i >= mapaD.width || j >= mapaD.height) return [0, 0, 0]; const o = (j * mapaD.width + i) * 4; return [mapaD.data[o], mapaD.data[o + 1], mapaD.data[o + 2]]; };
// tvar jezírka (stejný jako obruba z kamenů v Blenderu); úhel se měří směrem dozadu
const JEZ = { x: -2.7, z: -10.95, a: 2.95, b: 1.9, v: -.09 }, tvarJ = (u) => 1 + .085 * Math.sin(2 * u + .6) + .055 * Math.sin(3 * u + 2); // v = výška hladiny
// 0 = střed jezírka, 1 = břeh
const JEZG = `float jezQ(vec2 p){ vec2 d = (p - vec2(${JEZ.x}, ${JEZ.z})) / vec2(${JEZ.a}, ${JEZ.b}); if (max(abs(d.x), abs(d.y)) > 1.4) return 9.; float u = atan(-d.y, d.x); return length(d) / (1. + .085 * sin(2. * u + .6) + .055 * sin(3. * u + 2.)); }`;
const dnoJ = (q) => -.03 - .11 * hladce(1.03, .93, q) - .14 * hladce(.94, .84, q) - .48 * hladce(.76, .4, q); // mělčina a hlubší střed
const vJezirku = (x, z, k = 1) => { const dx = (x - JEZ.x) / JEZ.a, dy = -(z - JEZ.z) / JEZ.b; return Math.hypot(dx, dy) < tvarJ(Math.atan2(dy, dx)) * k; };

function teren(mobil) {
  const N = mobil ? 88 : 128, g = new THREE.PlaneGeometry(2, 2, N, N).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // hustší síť u domu
    const u = p.getX(i), v = p.getZ(i), x = Math.sign(u) * Math.pow(Math.abs(u), 1.9) * 190, z = Math.sign(v) * Math.pow(Math.abs(v), 1.9) * 190;
    p.setXYZ(i, x, vyska(x, z), z);
  }
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: "#fff", roughness: .95 });
  const uMapa = { value: mapaZahrady() }, zaklad = pocasi(false, `
    if (jezQ(vWp.xz) < 1.015) discard; // tady je jezírko
    float r0 = length(vWp.xz - vec2(1.5, 1.));
    float t1 = fbm(vWp.xz * .35), t2 = sm(vWp.xz * 4.) * .5 + sm(vWp.xz * 13.) * .5;
    vec3 trava = mix(vec3(.075, .125, .028), vec3(.15, .185, .05), t1) * (.75 + .5 * t2);
    // pole a louky v dálce
    vec2 pq = mat2(.86, .5, -.5, .86) * vWp.xz / vec2(44., 30.); pq.x += .18 * sin(pq.y * 2.1); float ph = h21(floor(pq) + 3.);
    vec3 pole = ph < .35 ? vec3(.12, .17, .045) : ph < .6 ? vec3(.30, .25, .085) : ph < .8 ? vec3(.085, .135, .04) : vec3(.19, .13, .075);
    vec2 pf = abs(fract(pq) - .5); pole *= mix(.55, 1., smoothstep(.5, .48, max(pf.x, pf.y)));
    trava = mix(trava, pole * (.85 + .3 * t2), smoothstep(48., 70., r0));
    vec2 mu = (vWp.xz - vec2(-14., -16.)) / vec2(28., 14.); vec3 mp = vec3(0.);
    if (mu.x > 0. && mu.x < 1. && mu.y > 0. && mu.y < 1.) {
      mp = texture2D(uMapa, mu).rgb; float o = (t2 - .5) * .5;
      vec3 sek = mix(vec3(.10, .165, .035), vec3(.135, .195, .048), smoothstep(-.12, .12, sin((vWp.x * .96 + vWp.z * .28) * 4.4))) * (.82 + .36 * t2); // pruhy po sekačce
      trava = mix(trava, sek, smoothstep(.3, .7, mp.b) * .85);
      trava = mix(trava, vec3(.072, .046, .028) * (.6 + .8 * t2), smoothstep(.35, .6, mp.g + o));
      trava = mix(trava, vec3(.30, .265, .215) * (.62 + .76 * sm(vWp.xz * 24.)), smoothstep(.38, .62, mp.r + o));
    }
    float cz = vWp.z, cx = 7.24 + sin(max(0., cz - 10.) * .06) * 7. * smoothstep(10., 40., cz);
    float cesta = smoothstep(1.95, 1.6, abs(vWp.x - cx) + (t2 - .5) * .5) * smoothstep(2.4, 2.8, cz) * smoothstep(130., 90., cz);
    vec3 sterk = vec3(.26, .235, .205) * (.65 + .7 * sm(vWp.xz * 21.)) * mix(.8, 1.1, smoothstep(.2, 1.1, abs(abs(vWp.x - cx) - .75)));
    diffuseColor.rgb = mix(trava, sterk, cesta);
    // hlína u zdí
    vec2 dd = max(abs(vWp.xz - vec2(2.25, 0.)) - vec2(7.3, 3.0), 0.); diffuseColor.rgb = mix(diffuseColor.rgb * .5, diffuseColor.rgb, smoothstep(0., .5, length(dd)));`);
  m.onBeforeCompile = (s) => {
    zaklad(s); s.uniforms.uMapa = uMapa; s.fragmentShader = "uniform sampler2D uMapa;\n" + JEZG + "\n" + s.fragmentShader;
    // kaluže na cestě a v dolících: hladká hladina s kroužky od kapek
    s.fragmentShader = s.fragmentShader.replace("#include <lights_physical_fragment>", `
      float kal = uMokro < .01 ? 0. : smoothstep(.0, .08, fbm(vWp.xz * .55 + 3.) - mix(.78, .56, uMokro) + cesta * .06) * uMokro * step(r0, 60.) * (1. - sn) * smoothstep(.6, 1., uMokro + .3);
      vec3 kr = vec3(0.);
      if (kal > .01 && uDest > .01) for (int i = 0; i < 2; i++) { vec2 q = vWp.xz * (2.1 + float(i) * 1.3) + float(i) * 7.7; vec2 c = floor(q), f2 = fract(q) - .5; float tt = fract(uCas * .9 + h21(c + 1.7)); vec2 o = f2 - (vec2(h21(c + 5.), h21(c + 9.)) - .5) * .5; float l = length(o); kr.xz += normalize(o + 1e-4) * sin((l - tt * .45) * 42.) * smoothstep(.09, 0., abs(l - tt * .45)) * (1. - tt); }
      vec3 vodN = normalize(vec3(0., 1., 0.) + kr * .28 * uDest);
      normal = normalize(mix(normal, (viewMatrix * vec4(vodN, 0.)).xyz, kal)); roughnessFactor = mix(roughnessFactor, .04, kal); diffuseColor.rgb *= 1. - .55 * kal;
      #include <lights_physical_fragment>`);
  };
  m.customProgramCacheKey = () => "teren";
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return mesh;
}

// vzdálené kopce jako kulisa
function kopce(r, vys, barva, seed) {
  const N = 160, pos = [], idx = [];
  for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, q = sumJS(Math.cos(a) * 3 + seed, Math.sin(a) * 3 + seed), h = vys * (.35 + q * 1.5) * (Math.sin(a) > 0 ? .7 : 1); pos.push(x, -14, z, x, h * .72, z, x * 1.08, h, z * 1.08); }
  for (let i = 0; i < N; i++) { const a = i * 3, b = a + 3; idx.push(a, a + 1, b, b, a + 1, b + 1, a + 1, a + 2, b + 1, b + 1, a + 2, b + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: barva, roughness: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = pocasi(false, "diffuseColor.rgb *= .8 + .5 * fbm(vWp.xz * .06 + vWp.y * .1);"); m.customProgramCacheKey = () => "kopce";
  return new THREE.Mesh(g, m);
}

// smrk: patra převislých větví se zubatým okrajem, u kmene tmavší (aAo)
function smrk(seed, jemny) {
  const r = nahoda(seed), pos = [], ao = [], H = 8.2;
  const tri = (a, b, c, x, y, z) => { pos.push(...a, ...b, ...c); ao.push(x, y, z); };
  const pater = jemny ? 20 : 14;
  for (let k = 0; k < pater; k++) {
    const t = k / pater, y0 = .6 + Math.pow(t, .88) * 7.35, R = (Math.pow(1 - t, .8) * 2.2 + .07) * (.88 + r() * .24), n = Math.round((jemny ? 10 : 8) - t * 3.5);
    for (let i = 0; i < n; i++) {
      const a = (i + r() * .7 + k * .37) / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), RR = R * (.78 + r() * .34), klesa = .42 + r() * .2, seg = jemny ? 4 : 2;
      let pL, pS, pR, pa;
      for (let j = 0; j <= seg; j++) {
        const q = j / seg, rr = .04 + RR * q, yy = y0 + .18 - RR * klesa * Math.pow(q, 1.3) + (q > .8 ? RR * .05 : 0), w = RR * (jemny ? .34 : .38) * Math.sin(Math.PI * (.14 + .80 * q)) * (j % 2 ? 1.1 : .78), d = w * .38;
        const S = [ca * rr, yy, sa * rr], Lf = [ca * (rr + w * .25) - sa * w, yy - d, sa * (rr + w * .25) + ca * w], Rt = [ca * (rr + w * .25) + sa * w, yy - d, sa * (rr + w * .25) - ca * w], aa = .22 + .78 * q;
        if (j) { tri(pS, pL, Lf, pa, pa * .8, aa * .85); tri(pS, Lf, S, pa, aa * .85, aa); tri(pS, S, pR, pa, aa, pa * .8); tri(pR, S, Rt, pa * .8, aa, aa * .85); }
        pL = Lf; pS = S; pR = Rt; pa = aa;
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aAo", new THREE.Float32BufferAttribute(ao, 1)); g.computeVertexNormals();
  // normály napůl ven z koruny: světlo na stromě je pak měkké
  const nn = g.attributes.normal, pp = g.attributes.position, v = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i < nn.count; i++) { v.fromBufferAttribute(nn, i); if (v.y < 0) v.negate(); o.set(pp.getX(i), .9, pp.getZ(i)).normalize(); v.lerp(o, .45).normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
  const km = new THREE.CylinderGeometry(.012, .17, H * .95, 7).translate(0, H * .475, 0).toNonIndexed(); km.deleteAttribute("uv"); km.setAttribute("aAo", new THREE.BufferAttribute(new Float32Array(km.attributes.position.count).fill(.12), 1));
  return mergeGeometries([g, km]);
}

// listnatý strom: kmen s větvemi + místa pro listy
function strom(seed, vyska0) {
  const r = nahoda(seed), kusy = [], listy = [];
  const vetev = (p, d, len, rad, hl) => {
    const q = p.clone().addScaledVector(d, len), c = new THREE.CylinderGeometry(rad * .62, rad, len, 7, 1).translate(0, len / 2, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); c.translate(p.x, p.y, p.z); kusy.push(c);
    if (hl <= 2) listy.push(q);
    if (hl === 0) return;
    const n = hl > 2 ? 3 : 3 + (r() > .6 ? 1 : 0), o = r() * 6.28;
    for (let i = 0; i < n; i++) { const a = o + i / n * 6.28 + r() * .5, s = .42 + r() * .42; vetev(q, new THREE.Vector3(Math.cos(a) * s + d.x * .7, .62 + d.y * .35, Math.sin(a) * s + d.z * .7).normalize(), len * (.66 + r() * .14), rad * .58, hl - 1); }
  };
  vetev(new THREE.Vector3(), new THREE.Vector3(.04, 1, .02).normalize(), vyska0 * .3, vyska0 * .03, 4);
  return { kmen: mergeGeometries(kusy), listy };
}

// ---------- obloha ----------
function obloha() {
  const U = { zen: { value: C("#3a7fd4") }, hor: { value: C("#c0def4") }, sunC: { value: C("#fff") }, sun: { value: new THREE.Vector3(0, 1, 0) }, mesic: { value: new THREE.Vector3(.5, .55, -.65).normalize() }, sila: { value: 1 }, noc: { value: 0 }, mraky: { value: .3 }, sero: { value: 0 }, mlha: { value: 0 }, blesk: { value: 0 }, snih: { value: 0 }, t: { value: 0 }, disk: { value: 1 }, uSum: G.uSum };
  const m = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: "varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 d; uniform vec3 zen, hor, sunC, sun, mesic; uniform float sila, noc, mraky, sero, mlha, blesk, snih, t, disk; ${SUM}
      void main(){
        vec3 v = normalize(d); float y = max(v.y, 0.);
        vec3 c = mix(hor, zen, pow(y, .34));
        float sd = max(dot(v, sun), 0.), jas = 1. - sero, den = 1. - noc;
        c += sunC * (pow(sd, 5.) * .22 + pow(sd, 48.) * .5) * jas * min(1., sila * .8 + .12) * smoothstep(0., .2, den + .05);
        c += sunC * smoothstep(.99965, .99985, sd) * 14. * disk * jas * step(.02, sila);
        // hvězdy a měsíc
        vec2 hu = v.xz / (y + .35) * 46.; vec2 hc = floor(hu); float hh = h21(hc);
        float hv = smoothstep(.975, 1., hh) * smoothstep(.22, .02, length(fract(hu) - .5 - (vec2(h21(hc + 3.), h21(hc + 8.)) - .5) * .5)) * (.6 + .4 * sin(t * 2. + hh * 90.));
        c += hv * noc * jas * disk * smoothstep(.03, .25, y) * .9;
        float md = dot(v, mesic); c += vec3(.75, .82, 1.) * noc * jas * (smoothstep(.9993, .99945, md) * 1.5 * disk + pow(max(md, 0.), 90.) * .12);
        // mraky
        if (v.y > .004) {
          vec2 p = v.xz / (v.y + .16) * 1.15 + vec2(t * .012, t * .004); float n = fbm(p + fbm(p * .7) * .55), kr = mix(.74, .22, mraky);
          float o = smoothstep(kr, kr + mix(.22, .34, mraky), n) * smoothstep(.0, .11, v.y);
          float hl = smoothstep(kr, kr + .5, fbm(p + sun.xz * .12 + .03));
          vec3 sv = mix(hor, sunC * mix(.35, 1., min(1., sila * .4)), .35 + .3 * sd) * mix(1.12, .16, noc) + sunC * pow(sd, 4.) * .35 * sila * .4;
          vec3 mc = mix(sv, mix(zen, hor, .5) * mix(.9, .72, noc), hl * .75); mc = mix(mc, hor * mix(.72, 1.12, n), sero);
          c = mix(c, mc, o * mix(.85, .95, sero));
        }
        c = mix(c, hor, mlha * exp(-y * 3.2));
        c = mix(c, hor * mix(vec3(.42, .45, .34), vec3(.95), max(snih, mlha)), smoothstep(0., -.22, v.y));
        c += blesk * vec3(.5, .55, .75) * (.35 + .65 * y);
        gl_FragColor = vec4(c, 1.);${KONEC}`,
  })); m.frustumCulled = false; m.renderOrder = 10; // kreslí se až po krajině, jen tam, kde je nebe opravdu vidět
  return { m, U };
}

export async function postav({ renderer, reduceMotion, mobil, hlaska, doleti }) {
  const model = await nactiModel("dum.glb?v=14");
  await dech(); G.uSum.value = sumTextura(); await dech();
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2("#c0def4", .0034);
  const camera = new THREE.PerspectiveCamera(30, 1.8, .5, 900);
  const M = materialyDomu();
  const tab = (T, f) => (n) => T[n] && f(T[n]);
  const bezny = tab(POVRCHY, ([color, roughness, metalness = 0]) => ({ color, roughness, metalness }));
  const vnitrni = tab(VNITREK, ([color, jas]) => ({ color, roughness: jas }));
  const sit = (g, m, stin) => { const o = new THREE.Mesh(g, m); o.castShadow = stin; o.receiveShadow = true; scene.add(o); return o; };
  // díly, které se hýbou (dveře, vrata, houpačka…): každý je skupina s počátkem v závěsu
  const dil = (jm) => {
    const n = model.getObjectByName(jm), g = new THREE.Group(); g.position.copy(n.position); n.position.set(0, 0, 0); n.removeFromParent();
    const sam = n.isMesh && (POVRCHY[n.material.name] || VNITREK[n.material.name]);
    for (const [geo, mat] of [[slouc(n, bezny), M.povrch], [slouc(n, vnitrni), M.vnitrek]]) if (geo) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); }
    if (!sam) { n.traverse((o) => { if (o.isMesh) o.material = M[o.material.name]; }); g.add(n); }
    g.userData.z = g.position.clone(); scene.add(g); return g;
  };
  const dVchod = dil("vchod"), dTeras = dil("teras"), dHoup = dil("houpacka"), dDopis = dil("dopis"), dDvirka = dil("schr_dvirka"), dVlajka = dil("vlajka"), dVrata = [0, 1, 2, 3, 4].map((i) => dil("vrata" + i)), dLoznice = dil("d_loznice"), dPracovna = dil("d_pracovna"), dSekacka = dil("sekacka"), dVrsek = ["nahore", "nahore_v", "nahore_s"].map(dil);
  sit(slouc(model, vnitrni), M.vnitrek, true); sit(slouc(model, bezny), M.povrch, true);
  model.traverse((o) => { if (o.isMesh) { o.material = M[o.material.name]; if (o.material === M.svit) o.castShadow = o.receiveShadow = true; } });
  scene.add(model);
  const neb = obloha(); scene.add(neb.m);
  await dech(); scene.add(teren(mobil), kopce(215, 15, "#33422c", 3.1), kopce(300, 25, "#37463a", 8.4));

  // obloha do odrazů a okolního světla (přepočítá se, jen když se změní)
  const nebSc = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer); let envRT = null, envKlic = "", envCas = -1e9;
  // shadery oblohy a odrazů připravíme na pozadí, ať se stránka nezasekne
  {
    const cil = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace });
    nebSc.add(neb.m); renderer.setRenderTarget(cil); const p = renderer.compileAsync(nebSc, camera); renderer.setRenderTarget(null); await p; scene.add(neb.m); cil.dispose();
  }
  function env(klic, ted) {
    if (klic === envKlic || ted - envCas < (mobil ? 900 : 320)) return;
    envKlic = klic; envCas = ted; neb.U.disk.value = 0; nebSc.add(neb.m);
    const rt = pm.fromScene(nebSc, 0, 1, 900);
    scene.add(neb.m); neb.U.disk.value = 1; scene.environment = rt.texture; envRT?.dispose(); envRT = rt;
  }

  await dech();
  // ---------- stromy ----------
  const rn = nahoda(77), mat4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color();
  const vitrStrom = "{ vec4 ko = instanceMatrix * vec4(0., 0., 0., 1.); float kv = max(0., position.y) * .012; transformed.x += sin(uCas * 1.4 + ko.x * .5 + ko.z * .3) * kv * uVitr; transformed.z += cos(uCas * 1.1 + ko.x * .4) * kv * uVitr * .6; }";
  const mSmrk = sAO(new THREE.MeshStandardMaterial({ color: "#41633a", roughness: .95, side: THREE.DoubleSide }), 1, (s) => {
    pocasi(false, "diffuseColor.rgb *= mix(.45, 1.15, vAo); if (vBliz < 1. && h21(floor(gl_FragCoord.xy)) >= vBliz) discard;", vitrStrom + " vBliz = smoothstep(7., 14., distance(cameraPosition.xz, instanceMatrix[3].xz));")(s); // strom těsně před kamerou se rozplyne
    s.vertexShader = "varying float vBliz;\n" + s.vertexShader; s.fragmentShader = "varying float vBliz;\n" + s.fragmentShader;
  }, "smrk");
  function les(geo, mista, stin) {
    const im = new THREE.InstancedMesh(geo, mSmrk, mista.length);
    mista.forEach(([x, z, s], i) => { mat4.compose(v3.set(x, vyska(x, z) - .1, z), q4.setFromEuler(e3.set((rn() - .5) * .06, rn() * 6.28, (rn() - .5) * .06)), s3.set(s, s * (.95 + rn() * .25), s)); im.setMatrixAt(i, mat4); im.setColorAt(i, col.setHSL(.29 + rn() * .05, .12 + rn() * .14, .72 + rn() * .28)); });
    im.castShadow = stin; im.receiveShadow = stin; im.computeBoundingSphere(); scene.add(im);
  }
  const bliz = [], dal = [];
  for (let i = 0; i < 36; i++) { const a = -Math.PI * (.03 + .94 * (i + rn() * .7) / 36), r = 37 + rn() * 10; (i % 3 ? dal : bliz).push([1.5 + Math.cos(a) * r, Math.sin(a) * r, 1.15 + rn() * .7]); } // pás lesa za zahradou
  for (let i = 0; dal.length < (mobil ? 120 : 270) && i < 5000; i++) {
    const a = rn() * 6.283, r = 40 + Math.pow(rn(), .8) * 86, x = 1.5 + Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > 62) continue;                                             // za kamerou
    if (z > -6 && r < 52) continue;                                   // vpředu volný výhled
    if (Math.abs(x - cestaX(z)) < 5 && z > 0) continue;
    if (sumJS(x * .035 + 20, z * .035 + 3) < (r < 55 ? .42 : .5)) continue;
    dal.push([x, z, .85 + rn() * .75]);
  }
  les(smrk(3, true), bliz, false);
  { // vzdálený les po výsečích: co není v záběru, se vůbec nepočítá
    const g = smrk(8, false), vys = Array.from({ length: 7 }, () => []);
    dal.forEach((d) => vys[Math.min(6, Math.floor((Math.atan2(d[1], d[0] - 1.5) + Math.PI) / (2 * Math.PI) * 7))].push(d));
    vys.forEach((v) => v.length && les(g, v, false));
  }
  await dech();

  // listnaté stromy, keře a květináče: listy jsou jeden velký InstancedMesh
  const kmenBarva = C("#5a4636");
  const L = [], jablka = [];   // L: [x, y, z, nx, ny, nz, velikost, odstín, sytost, jas]
  for (const [x, z, vv, sd, hue] of [[-9.6, -3.4, 7.6, 11, 0], [13.6, 4.6, 6.0, 29, .02], [-10.4, -13.5, 4.6, 17, .01], [11.7, -10.4, 4.3, 41, -.01]]) {
    const { kmen, listy } = strom(sd, vv), km = new THREE.Mesh(kmen, M.povrch), kn = kmen.attributes.position.count; kmen.setAttribute("aAo", new THREE.BufferAttribute(new Float32Array(kn).fill(1), 1)); kmen.setAttribute("color", new THREE.BufferAttribute(Float32Array.from({ length: kn * 3 }, (_, i) => [kmenBarva.r, kmenBarva.g, kmenBarva.b][i % 3]), 3)); kmen.setAttribute("aRm", new THREE.BufferAttribute(Float32Array.from({ length: kn * 2 }, (_, i) => (i % 2 ? 0 : .95)), 2)); km.position.set(x, vyska(x, z), z); km.castShadow = km.receiveShadow = true; scene.add(km);
    const st = new THREE.Vector3(); listy.forEach((p) => st.add(p)); st.divideScalar(listy.length);
    if (z < -5) for (let i = 0; i < 26; i++) { const p = listy[Math.floor(rn() * listy.length)]; jablka.push([p.x + x + (rn() - .5) * .7, p.y + vyska(x, z) - rn() * .35, p.z + z + (rn() - .5) * .7]); }
    for (const p of listy) for (let i = 0; i < (mobil ? 9 : vv < 5 ? 24 : 18); i++) {
      const o = v3.set(rn() - .5, rn() - .5, rn() - .5).multiplyScalar(vv * .16).add(p), n = o.clone().sub(st).normalize();
      L.push([o.x + x, o.y + vyska(x, z), o.z + z, n.x, n.y * .8 + .35, n.z, (vv < 5 ? .5 : .75) + rn() * (vv < 5 ? .3 : .4), hue + rn() * .03]);
    }
  }
  const jadra = [], ker = (x, y, z, r, n, hue = 0, syt = .5, jas = .13) => { if (r > .21 && jas < .16) jadra.push([x, y, z, r]); for (let i = 0; i < n * (mobil ? .6 : 1); i++) { const a = rn() * 6.283, c = rn() * 1.8 - .8, s = Math.sqrt(1 - Math.min(1, c * c)), rr = r * (.75 + rn() * .3); L.push([x + Math.cos(a) * s * rr, y + c * rr * .9, z + Math.sin(a) * s * rr, Math.cos(a) * s, c + .2, Math.sin(a) * s, .5 + rn() * .3, hue + rn() * .03, syt, jas]); } };
  ker(-.15, .86, 3.55, .3, 130); ker(.28, .66, 3.42, .22, 90); ker(-5.25, .9, 6.15, .36, 160, .01);
  for (const [x, z, r] of [[2.35, 3.55, .3], [3.1, 3.5, .27], [3.85, 3.55, .3], [4.6, 3.55, .28], [-5.75, 1.9, .5], [-5.8, .7, .42], [-5.7, -.6, .55], [-5.75, -1.9, .45], [10.4, 3.4, .55], [11.1, 2.6, .5], [10.6, -3.6, .6]]) ker(x, vyska(x, z) + r * .7, z, r, 190, -.015);
  // zahrada: keře v záhonech, zeleň ve skleníku, popínavé růže na oblouku a na pergole
  for (const [x, z, r] of [[-11.3, -14.4, .62], [-9.2, -14.75, .5], [-6.6, -14.7, .42], [-4.0, -14.75, .5], [-1.2, -14.7, .4], [3.6, -14.75, .48], [6.1, -14.7, .55], [8.6, -14.75, .44], [11.0, -14.5, .62], [12.6, -13.2, .5], [12.8, -10.6, .42], [12.8, -8.2, .5], [-11.8, -12.2, .5], [-11.8, -9.8, .42], [-11.8, -7.2, .55], [-11.8, -5.2, .42], [.55, -3.5, .3], [4.2, -3.75, .2]]) ker(x, vyska(x, z) + r * .75, z, r, 260 * r + 60, -.015);
  ker(-4.6, .86, -5.85, .24, 110, 0); ker(-1.25, .84, -5.85, .22, 80, 0); ker(-1.25, .95, -5.85, .2, 40, .72, .6, .4);
  for (let i = 0; i < 10; i++) ker(i % 2 ? 6.95 : 8.65, .85 + (i % 3) * .14, -7.75 - i * .31, .25, 80, -.02, .5, .17);
  ker(7.55, .42, -10.6, .2, 50, 0); ker(8.0, .34, -10.65, .16, 40, .02);
  for (let i = 0; i <= 26; i++) for (const z of [-7.05, -7.55]) { // oblouk
    const t = i / 26, u = (t * 5.5 - 1.65) , k = u < 0 ? [.68, 1.65 + u] : u > 1.8 ? [1.82, 1.65 - (u - 1.8)] : [1.25 - .57 * Math.cos(u / 1.8 * Math.PI), 1.65 + .55 * Math.sin(u / 1.8 * Math.PI)];
    if (k[1] > .1) { ker(k[0], k[1], z, .13, 22, -.02, .5, .14); if (rn() < .55) ker(k[0], k[1], z + (rn() - .5) * .2, .15, 6, .72, .62, .45); }
  }
  for (let i = 0; i < 9; i++) { ker(-4.9 + rn() * .3, 1.0 + i * .18, -6.02, .13, 24, -.01); ker(-4.8 + i * .22, 2.62, -5.9 + rn() * .5, .17, 30, -.01); if (i % 2) ker(-4.7 + i * .2, 2.5, -6.0, .13, 12, .51, .4, .42); }
  // normála listu míří ven z koruny, ne podle natočení lístku
  const nMekka = "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.;";
  const listG = new THREE.BufferGeometry(); listG.setAttribute("position", new THREE.Float32BufferAttribute([0, -.11, 0, .055, 0, .02, 0, .11, 0, -.055, 0, .02], 3)); listG.setIndex([0, 1, 2, 0, 2, 3]); listG.computeVertexNormals();
  const listM = new THREE.MeshStandardMaterial({ color: "#fff", roughness: 1, side: THREE.DoubleSide });
  const listP = pocasi(false, "", "transformed += vec3(sin(uCas * 2.6 + aN.x * 9. + aN.z * 7.), cos(uCas * 2.1 + aN.y * 8.), 0.) * .035 * uVitr;");
  listM.onBeforeCompile = (s) => {
    listP(s);
    s.vertexShader = s.vertexShader.replace("#include <common>", "attribute vec3 aN;\n#include <common>").replace("#include <normal_vertex>", "vNormal = normalize((viewMatrix * vec4(aN, 0.)).xyz);");
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", nMekka);
  };
  listM.customProgramCacheKey = () => "list";
  const listy = new THREE.InstancedMesh(listG, listM, L.length), aN = new Float32Array(L.length * 3);
  L.forEach(([x, y, z, nx, ny, nz, s, hue, syt = .5, jas = .13], i) => { mat4.compose(v3.set(x, y, z), q4.setFromEuler(e3.set(rn() * 6.28, rn() * 6.28, rn() * 6.28)), s3.setScalar(s * 1.45)); listy.setMatrixAt(i, mat4); listy.setColorAt(i, col.setHSL(.25 + hue + rn() * .03, syt, jas + rn() * .08)); aN.set([nx, ny, nz], i * 3); });
  listG.setAttribute("aN", new THREE.InstancedBufferAttribute(aN, 3)); listy.castShadow = true; listy.receiveShadow = true; listy.frustumCulled = false; scene.add(listy);

  { // tmavé jádro keřů, aby nebyly průhledné
    const m = new THREE.MeshStandardMaterial({ color: "#26381d", roughness: 1 }); m.onBeforeCompile = pocasi(false); m.customProgramCacheKey = () => "jadro";
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), m, jadra.length); jadra.forEach(([x, y, z, r], i) => im.setMatrixAt(i, mat4.compose(v3.set(x, y, z), q4.identity(), s3.set(r * .86, r * .78, r * .86)))); im.castShadow = im.receiveShadow = true; scene.add(im);
  }
  await dech();
  { // květiny, trávy, zelenina: jedna společná síť, barvy ve vrcholech, ohýbá je vítr (aVit)
    const P = [], B = [], W = [], N = [], c = new THREE.Color(), n = new THREE.Vector3(), zeme = (x, z) => vyska(x, z);
    const tri = (a, b, d, ca, cb, cd, y0, nx, nz) => { for (const [q, k] of [[a, ca], [b, cb], [d, cd]]) { P.push(q[0], q[1], q[2]); B.push(k[0], k[1], k[2]); W.push(Math.max(0, q[1] - y0)); n.set(nx * .55, .8, nz * .55).normalize(); N.push(n.x, n.y, n.z); } };
    const bar = (h, d = .12) => { c.set(h); const k = 1 + (rn() - .5) * d * 2; return [c.r * k, c.g * k, c.b * k]; };
    // list: obloukem ven od středu
    const list = (x, y, z, a, del, sir, vys, kon, tmava, svetla) => { const ca = Math.cos(a), sa = Math.sin(a), t = bar(tmava), sv = bar(svetla); let pl, pr, pk; for (let i = 0; i <= 4; i++) { const u = i / 4, r = del * u, h = y + vys * Math.sin(u * Math.PI * kon) / Math.max(.3, Math.sin(Math.min(.5, kon) * Math.PI)), w = sir * Math.sin(Math.PI * (.12 + .88 * u)) * (i === 4 ? 0 : 1), L0 = [x + ca * r - sa * w, h, z + sa * r + ca * w], R0 = [x + ca * r + sa * w, h, z + sa * r - ca * w], kk = t.map((q, j) => q + (sv[j] - q) * u); if (i) { tri(pl, L0, R0, pk, kk, kk, y, ca, sa); tri(pl, R0, pr, pk, kk, pk, y, ca, sa); } pl = L0; pr = R0; pk = kk; } };
    const stonek = (x, y, z, x2, y2, z2, w = .008, b = "#4c6a2c") => { const k = bar(b); tri([x - w, y, z], [x + w, y, z], [x2, y2, z2], k, k, k, y, 0, 1); tri([x, y, z - w], [x, y, z + w], [x2, y2, z2], k, k, k, y, 1, 0); };
    const hlava = (x, y, z, r, b, y0, d = 0) => { const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position; for (let i = 0; i < p.count; i += 3) { const k = bar(b, .2), q = [0, 1, 2].map((j) => [x + p.getX(i + j) * r, y + p.getY(i + j) * r * .85, z + p.getZ(i + j) * r]); tri(q[0], q[1], q[2], k, k, k, y0, p.getX(i), p.getZ(i)); } };
    const trs = { // [x, z] → jeden trs
      trava(x, z, v = .7, t = "#4f6a2a", k = "#b9b068") { const y = zeme(x, z); for (let i = 0; i < 20; i++) list(x, y, z, rn() * 6.28, v * (.35 + rn() * .4), .012, v * (.7 + rn() * .4), .45 + rn() * .35, t, k); },
      levandule(x, z, b = "#7b62c4") { const y = zeme(x, z); for (let i = 0; i < 16; i++) { const a = rn() * 6.28, r = rn() * .16, v = .34 + rn() * .16, x2 = x + Math.cos(a) * (r + .1), z2 = z + Math.sin(a) * (r + .1); stonek(x + Math.cos(a) * r * .5, y, z + Math.sin(a) * r * .5, x2, y + v, z2, .006, "#6f8460"); for (let k = 0; k < 3; k++) hlava(x2 - Math.cos(a) * k * .012, y + v - k * .035, z2 - Math.sin(a) * k * .012, .02 - k * .002, b, y); } for (let i = 0; i < 7; i++) list(x, y, z, rn() * 6.28, .16, .014, .16, .5, "#5f7350", "#8b9c74"); },
      salvej(x, z) { this.levandule(x, z, "#4f5bd0"); },
      kopretiny(x, z, b = "#f4f1e6", s = "#e2a72c", v = .4) { const y = zeme(x, z); for (let i = 0; i < 9; i++) { const a = rn() * 6.28, r = .04 + rn() * .2, x2 = x + Math.cos(a) * r, z2 = z + Math.sin(a) * r, y2 = y + v * (.7 + rn() * .5), R = .052; stonek(x + Math.cos(a) * r * .4, y, z + Math.sin(a) * r * .4, x2, y2, z2); const k = bar(b, .06), nk = 8; for (let j = 0; j < nk; j++) { const p = j / nk * 6.28, q = p + .62; tri([x2, y2 + .012, z2], [x2 + Math.cos(p) * R, y2 + .004, z2 + Math.sin(p) * R], [x2 + Math.cos(q) * R, y2 + .004, z2 + Math.sin(q) * R], k, k, k, y, 0, 0); } hlava(x2, y2 + .012, z2, .016, s, y); } for (let i = 0; i < 9; i++) list(x, y, z, rn() * 6.28, .2, .02, .16, .55, "#3c5a26", "#5f7d35"); },
      trapatky(x, z) { this.kopretiny(x, z, "#e9a41e", "#3a2416", .55); }, jiriny(x, z) { this.kopretiny(x, z, "#c9496a", "#e8c65a", .5); },
      hortenzie(x, z, b = "#9aa6e0") { const y = zeme(x, z); for (let i = 0; i < 26; i++) list(x, y + .05 + rn() * .35, z, rn() * 6.28, .3 + rn() * .12, .07, .1, .75, "#33541f", "#587a33"); for (let i = 0; i < 9; i++) { const a = rn() * 6.28, r = rn() * .28; hlava(x + Math.cos(a) * r, y + .52 + rn() * .16 - r * .5, z + Math.sin(a) * r, .095 + rn() * .03, b, y, 1); } },
      bohyska(x, z) { const y = zeme(x, z); for (let i = 0; i < 16; i++) list(x, y, z, rn() * 6.28, .26 + rn() * .16, .07, .2, .78, "#3a6132", "#8fae5d"); },
      tulipany(x, z, b = "#d8402f") { const y = zeme(x, z); for (let i = 0; i < 8; i++) { const a = rn() * 6.28, r = rn() * .18, x2 = x + Math.cos(a) * r, z2 = z + Math.sin(a) * r, v = .28 + rn() * .1; stonek(x2, y, z2, x2, y + v, z2); hlava(x2, y + v, z2, .035, b, y); list(x2, y, z2, rn() * 6.28, .1, .022, .2, .4, "#4c7038", "#6d9048"); } },
      zeli(x, z, b = "#8fb45a", y0 = .28) { for (let i = 0; i < 11; i++) list(x, y0, z, i * 2.4, .2 - i * .008, .075, .1 + i * .008, .7, "#4d7a33", b); hlava(x, y0 + .07, z, .07, b, y0); },
      nat(x, z, v = .3, b = "#6aa03e", y0 = .28) { for (let i = 0; i < 9; i++) list(x, y0, z, rn() * 6.28, v * .5, .02, v, .42, "#3f6b28", b); },
      rajce(x, z, y0 = .28) { for (let i = 0; i < 26; i++) list(x, y0 + .1 + i * .035, z, rn() * 6.28, .2, .05, .05, .8, "#355a22", "#56803a"); },
      slunecnice(x, z) { if (z < -13 && x > -6.4 && x < 1.4) return this.trapatky(x, z); const y = zeme(x, z), v = 1.5 + rn() * .5, a = 1.2 + rn() * .8; stonek(x, y, z, x, y + v, z, .02); for (let i = 0; i < 9; i++) list(x, y + .25 + i * .13, z, i * 2.4, .28, .09, .04, .9, "#3b6224", "#5d8636"); const nx = Math.cos(a), nz = Math.sin(a), R = .2, k = "#eeb01f"; for (let j = 0; j < 14; j++) { const p = j / 14 * 6.28, q = p + .8, b = (u, r) => [x + nx * .05 - nz * Math.cos(u) * r, y + v + Math.sin(u) * r, z + nz * .05 + nx * Math.cos(u) * r], kk = bar(k); tri(b(p, .08), b(p + .4, R), b(q, .08), kk, kk, kk, y, nx, nz); } for (let j = 0; j < 12; j++) { const p = j / 12 * 6.28, q = p + .53, b = (u, r) => [x + nx * .06 - nz * Math.cos(u) * r, y + v + Math.sin(u) * r, z + nz * .06 + nx * Math.cos(u) * r], kk = bar("#4a2e17"); tri(b(0, 0), b(p, .095), b(q, .095), kk, kk, kk, y, nx, nz); } },
      rakos(x, z, v = 1.1, y0 = -.1) { for (let i = 0; i < 13; i++) list(x + (rn() - .5) * .2, y0, z + (rn() - .5) * .2, rn() * 6.28, v * (.12 + rn() * .22), .014, v * (.6 + rn() * .5), .42, "#4d6a2c", "#8a9a4a"); for (let i = 0; i < 3; i++) { const x2 = x + (rn() - .5) * .25, z2 = z + (rn() - .5) * .25, h = v * (.85 + rn() * .25); stonek(x2, 0, z2, x2, h + .1, z2, .007); for (let k = 0; k < 5; k++) hlava(x2, h - k * .03, z2, .024, "#5b3a20", 0); } },
    };
    const rada = (x0, z0, x1, z1, krok, roz, typy) => { const d = Math.hypot(x1 - x0, z1 - z0), m = Math.round(d / (krok * (mobil ? 1.5 : 1))); for (let i = 0; i <= m; i++) { const t = i / m, [f, ...q] = typy[Math.floor(i / 2 + (rn() < .25 ? 1 : 0)) % typy.length]; trs[f](x0 + (x1 - x0) * t + (rn() - .5) * roz, z0 + (z1 - z0) * t + (rn() - .5) * roz, ...q); } };
    // zadní záhon: vzadu vyšší, vpředu nízké
    rada(-11, -14.55, 13, -14.55, .62, .3, [["trava", .85], ["slunecnice"], ["trapatky"], ["trava", .9, "#6a7a3a", "#d3c08a"], ["salvej"], ["jiriny"]]);
    rada(-11, -14.1, 12.8, -14.1, .48, .25, [["levandule"], ["kopretiny"], ["hortenzie", "#d58bb0"], ["salvej"], ["trapatky"], ["tulipany"], ["hortenzie"]]);
    rada(-11.5, -4.4, -11.5, -13, .55, .35, [["hortenzie", "#c9d0ea"], ["bohyska"], ["jiriny"], ["trava", .7], ["kopretiny"]]);
    rada(12.75, -7, 12.75, -14, .6, .3, [["trava", .8], ["trapatky"], ["salvej"], ["bohyska"]]);
    rada(1.0, -3.45, 4.1, -3.45, .45, .12, [["hortenzie", "#8f9fe6"], ["bohyska"], ["hortenzie", "#d58bb0"]]);
    rada(5.2, -3.1, 9.3, -3.1, .27, .06, [["levandule"]]); rada(-5.4, -3.3, -5.4, -5.9, .42, .1, [["trava", .6], ["levandule"], ["trava", .7, "#6a7a3a", "#d3c08a"]]);
    // podél cest a u oblouku
    for (const [x, z] of [[.5, -7.0], [.5, -7.6], [2.0, -7.0]]) trs.kopretiny(x, z); trs.tulipany(.5, -6.6, "#e8c23a"); trs.levandule(-.2, -6.35); trs.bohyska(.35, -6.2);
    // rostliny u jezírka: vysoké po stranách, vpředu k záhonu jen nízké
    {
      const misto = (u, k) => [JEZ.x + JEZ.a * tvarJ(u) * k * Math.cos(u), JEZ.z - JEZ.b * tvarJ(u) * k * Math.sin(u)];
      const kosatec = (x, z, b) => { for (let i = 0; i < 11; i++) list(x + (rn() - .5) * .12, -.1, z + (rn() - .5) * .12, rn() * 6.28, .1 + rn() * .12, .02, .5 + rn() * .18, .36, "#3c6a34", "#6f9a4a"); for (let i = 0; i < 4; i++) { const x2 = x + (rn() - .5) * .22, z2 = z + (rn() - .5) * .22, y2 = .5 + rn() * .16; stonek(x, -.1, z, x2, y2, z2, .007); for (let j = 0; j < 3; j++) { const a = j * 2.09 + rn(); list(x2, y2, z2, a, .085, .026, .035, .9, b, b); list(x2, y2, z2, a + 1.05, .03, .016, .07, .4, b, b); } hlava(x2, y2 + .02, z2, .012, "#e9c23a", -.1); } };
      const blatouch = (x, z) => { for (let i = 0; i < 14; i++) list(x, -.08, z, rn() * 6.28, .12 + rn() * .1, .06, .06 + rn() * .06, .8, "#3a6a2c", "#5f9440"); for (let i = 0; i < 8; i++) { const a = rn() * 6.28, r = rn() * .16; hlava(x + Math.cos(a) * r, .06 + rn() * .05, z + Math.sin(a) * r, .022, "#f2c31e", -.1); } };
      for (const [u, k, v] of [[2.28, .93, 1.15], [2.42, .97, 1.3], [2.58, .92, 1.0], [.55, .95, 1.2], [.68, .91, 1.0], [3.62, .95, 1.1], [3.78, .91, .95], [5.8, .94, .9]]) trs.rakos(...misto(u, k), v, -.22);
      for (const [u, k, b] of [[2.75, 1.02, "#6a5bd0"], [2.15, .95, "#6a5bd0"], [4.15, .96, "#e9c23a"], [5.45, .96, "#6a5bd0"], [.92, .95, "#e9c23a"], [5.2, 1.04, "#e9c23a"]]) kosatec(...misto(u, k), b);
      for (const [u, k] of [[1.35, .98], [1.75, 1.0], [1.95, .97], [4.0, 1.0], [5.6, .99], [3.45, 1.03], [1.1, 1.0]]) blatouch(...misto(u, k));
      for (const [u, k] of [[2.3, 1.2], [.75, 1.2], [3.85, 1.2], [5.35, 1.18]]) trs.bohyska(...misto(u, k));
      for (let i = 0; i < 26; i++) { const u = i / 26 * 6.28 + rn() * .12, [x, z] = misto(u, 1.13 + rn() * .08); if (Math.abs(x + 2.25) < .8 && z > JEZ.z || x > -.1) continue; trs.trava(x, z, .2 + rn() * .18, "#48682a", "#93a352"); }
      // lekníny: list s výřezem a zvednutým okrajem, květ ze dvou řad plátků
      const vl = JEZ.v + .012, leknin = (x, z, r, o, tm = "#2f6231", sv = "#5c9448") => { const t = bar(tm), s = bar(sv, .08), y = vl + rn() * .012, b = (a, k, h) => [x + Math.cos(a) * r * k, y + h, z + Math.sin(a) * r * k], n = 22; for (let i = 0; i < n; i++) { const a = o + .2 + i / n * 5.88, q = a + 5.88 / n, w = (u) => .006 + .012 * Math.max(0, Math.sin(u * 3 + o)); const zi = i % 2 ? s : s.map((v, j) => v * .86 + t[j] * .14); tri(b(a, .12, 0), b(a, .9, .001), b(q, .9, .001), zi, t, t, y, 0, 0); tri(b(a, .9, .001), b(a, 1, w(a)), b(q, .9, .001), t, s, t, y, 0, 0); tri(b(a, 1, w(a)), b(q, 1, w(q)), b(q, .9, .001), s, s, t, y, 0, 0); } };
      const kvetina = (x, z, b, r = .13) => { const bila = bar("#fff6f2", .02), y = vl + .012; for (const [n, d, vy, o] of [[9, 1, .30, 0], [8, .84, .62, .35], [6, .55, .85, .1]]) for (let i = 0; i < n; i++) { const a = o + i / n * 6.28, ca = Math.cos(a), sa = Math.sin(a), c2 = bar(b, .06), R = r * d, bod3 = (k, s, h) => [x + ca * R * k - sa * R * s, y + h * R, z + sa * R * k + ca * R * s]; tri(bod3(.08, 0, 0), bod3(.6, .2, vy * .55), bod3(1 - vy * .3, 0, vy), bila, c2, c2, y, ca, sa); tri(bod3(.08, 0, 0), bod3(.6, -.2, vy * .55), bod3(1 - vy * .3, 0, vy), bila, c2, c2, y, ca, sa); } hlava(x, y + .03, z, .024, "#f1c136", y); };
      for (const [x, z, r] of [[-4.35, -11.35, .30], [-4.78, -11.1, .22], [-4.1, -11.75, .20], [-4.62, -11.62, .17], [-3.92, -11.28, .15], [-4.45, -10.82, .18], [-3.8, -11.62, .12], [-1.5, -10.25, .26], [-1.12, -10.45, .18], [-1.75, -9.98, .16], [-1.2, -10.08, .13], [-2.75, -12.2, .22], [-2.38, -12.32, .16], [-3.05, -12.05, .13]]) leknin(x, z, r, rn() * 6.28, rn() < .25 ? "#5a4a2c" : "#2f6231");
      kvetina(-4.4, -11.33, "#e37fa6", .15); kvetina(-4.06, -11.5, "#f3d0dc", .12); kvetina(-1.45, -10.3, "#e37fa6", .14); kvetina(-2.6, -12.18, "#f6e7b4", .12);
    }
    // zelenina
    for (let i = 0; i < 6; i++) trs.rajce(2.35 + i * .38, -8); for (let i = 0; i < 5; i++) { trs.zeli(2.45 + i * .42, -9.55, i % 2 ? "#8fb45a" : "#a06a8a"); trs.nat(2.3 + i * .42, -9.98, .26); trs.nat(2.5 + i * .42, -10.0, .3, "#8cc04a"); }
    for (let i = 0; i < 7; i++) list(2.5 + i * .28, .28, -11.5 + (rn() - .5) * .4, rn() * 6.28, .4, .11, .14, .85, "#3f6a2a", "#6b933f"), list(2.5 + i * .28, .28, -11.5, rn() * 6.28, .4, .11, .14, .85, "#3f6a2a", "#6b933f");
    // sedmikrásky v trávníku
    for (let i = 0; i < (mobil ? 120 : 320); i++) { const x = -11.5 + rn() * 24, z = -3.5 - rn() * 10.2, m = naMape(x, z); if (m[0] > 40 || m[1] > 40 || vJezirku(x, z, 1.15) || (x > -5.2 && x < -.75 && z > -6.4) || (x > 6.2 && x < 9.4 && z < -7.2 && z > -11.2) || sumJS(x * .5, z * .5) < .5) continue; const y = zeme(x, z) + .06, k = bar("#f2efe4", .05), R = .022; tri([x - R, y, z], [x + R, y, z - R], [x, y + .006, z + R], k, k, k, y - .06, 0, 0); tri([x + R, y, z + R], [x - R, y, z + R * .5], [x, y + .006, z - R], k, k, k, y - .06, 0, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(B, 3)); g.setAttribute("aVit", new THREE.Float32BufferAttribute(W, 1));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), p = pocasi(false, "if (uSnih > .5 && vColor.b < .06 && ((vColor.r > .6 && vColor.g > .3) || (vColor.r > vColor.g * 2. && vColor.r < .13))) discard;", "transformed.x += sin(uCas * 1.9 + position.x * 1.3 + position.z * .9) * aVit * .09 * uVitr; transformed.z += cos(uCas * 1.6 + position.x * .8) * aVit * .07 * uVitr;");
    m.onBeforeCompile = (s) => { p(s); s.vertexShader = "attribute float aVit;\n" + s.vertexShader; s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", nMekka); }; m.customProgramCacheKey = () => "rostliny";
    const o = new THREE.Mesh(g, m); o.castShadow = !mobil; o.receiveShadow = true; scene.add(o);
  }
  await dech();

  // tráva kolem domu
  let travaIm;
  {
    const n = mobil ? 10000 : 30000, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-.026, 0, 0, .026, 0, 0, 0, 1, 0], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    const m = new THREE.MeshStandardMaterial({ color: "#fff", roughness: 1, side: THREE.DoubleSide });
    const p = pocasi(false, "", "transformed.y *= 1. - .8 * uSnih; { vec4 ko = instanceMatrix * vec4(0., 0., 0., 1.); transformed.x += position.y * .5 * uVitr * (sin(uCas * 2.2 + ko.x * .7 + ko.z * .5) * .6 + .5); }");
    m.onBeforeCompile = (s) => { p(s); s.vertexShader = s.vertexShader.replace("#include <normal_vertex>", "vNormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);"); s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", nMekka); };
    m.customProgramCacheKey = () => "trava";
    const im = new THREE.InstancedMesh(g, m, n); let i = 0;
    while (i < n) {
      const a = rn() * 6.283, r = Math.sqrt(rn()) * 27, x = 1.5 + Math.cos(a) * r, z = 1 + Math.sin(a) * r;
      if (x > -5.1 && x < 10.4 && z > -3.05 && z < 3.05) continue;
      if (x > -5.7 && x < .45 && z > 2 && z < 7.1) continue;
      if (x > -5.2 && x < -.75 && z > -6.5 && z < -3) continue;                          // zadní terasa
      const mp = naMape(x, z); if (mp[0] > 60 || mp[1] > 70 || vJezirku(x, z, 1.12)) continue;   // cesty, záhony, jezírko
      if (x > 10.3 && x < 12.8 && z > -5.3 && z < -3.2) continue;                         // domek
      if (x > 6.3 && x < 9.3 && z > -11.2 && z < -7.2) continue;                          // skleník
      if (Math.abs(x - cestaX(z)) < 1.9 && z > 2) continue;
      if (Math.abs(x - 1.27) < .75 && z > 2 && z < 9.2) continue;
      const sek = mp[2] > 120, s = (sek ? .045 + rn() * .035 : .07 + rn() * .08) + (sek ? 0 : hladce(13, 24, r) * .16 * rn());
      mat4.compose(v3.set(x, vyska(x, z), z), q4.setFromEuler(e3.set((rn() - .5) * .5, rn() * 6.28, (rn() - .5) * .5)), s3.set(.8 + rn() * .6, s, 1));
      im.setMatrixAt(i, mat4); const t = sumJS(x * .35, z * .35); const pr = sek && Math.sin((x * .96 + z * .28) * 4.4) > 0 ? 1.18 : 1; im.setColorAt(i, col.setRGB((.10 + t * .10 + rn() * .03) * pr, (.165 + t * .08 + rn() * .04) * pr, .04 + rn() * .015)); i++;
    }
    im.receiveShadow = true; im.frustumCulled = false; scene.add(im); travaIm = im;
  }
  await dech();

  // ---------- jezírko ----------
  const uVlna = { value: new THREE.Vector3(0, 0, 99) };
  // světla pod hladinou (zapínají se večer)
  const SVJEZ = "float jezSvetlo(vec3 p){ vec3 a = p - vec3(-4.7, -.3, -11.1), b = p - vec3(-2.5, -.35, -12.2), c = p - vec3(-1.0, -.3, -10.4); return 1. / (1. + 5. * dot(a, a)) + 1. / (1. + 5. * dot(b, b)) + 1. / (1. + 5. * dot(c, c)); }";
  const podVodou = (p, barva = "vec3(.55, 1., .85)") => (s) => { p(s); s.fragmentShader = s.fragmentShader.replace("void main() {", SVJEZ + "\nvoid main() {").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * " + barva + " * jezSvetlo(vWp) * uLampy2.w;"); };
  // prosvětlené vlnky na dně
  const KAUST = "float cw = sm(pq * 5. + uCas * vec2(.5, .35)) + sm(pq * 5.7 - uCas * vec2(.4, .5) + 9.) - 1.; diffuseColor.rgb *= 1. + .95 * pow(max(0., 1. - abs(cw) * 3.2), 3.) * smoothstep(.02, .2, hl0) * (1. - uNoc) * (1. - uDest) * (1. - smoothstep(.3, .7, uSnih));";
  const jezM = [];
  {
    // dno: mísa s mělčinou u břehu, na ní oblázky, v hloubce bahno
    const R = 18, S = 80, p = [], ix = []; for (let j = 0; j <= R; j++) { const q = 1.03 * Math.pow(j / R, .85); for (let i = 0; i < S; i++) { const u = i / S * Math.PI * 2, k = tvarJ(u) * q; p.push(JEZ.x + Math.cos(u) * k * JEZ.a, dnoJ(q) + (q > .9 ? 0 : .025 * Math.sin(u * 5 + q * 9)) * q, JEZ.z - Math.sin(u) * k * JEZ.b); if (j) { const a = (j - 1) * S + i, b = (j - 1) * S + (i + 1) % S, c = j * S + i, d = j * S + (i + 1) % S; ix.push(a, c, b, b, c, d); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: "#fff", roughness: .9 });
    m.onBeforeCompile = podVodou(pocasi(false, `
      vec2 pq = vWp.xz; float hl0 = clamp(-(vWp.y + .09) / .6, 0., 1.);
      pq += (vec2(sm(pq * 3. + uCas * .35), sm(pq * 3. + 7. - uCas * .3)) - .5) * .06 * smoothstep(0., .3, hl0); // dno se pod vlnkami chvěje
      vec2 k9 = pq * 15., c9 = floor(k9), f9 = fract(k9); float d1 = 9., d2 = 9., id = 0.;
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = vec2(float(i), float(j)), r = o + vec2(h21(c9 + o), h21(c9 + o + 17.)) * .8 + .1 - f9; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = h21(c9 + o + 3.); } else if (d < d2) d2 = d; }
      vec3 ob = id > .82 ? vec3(.27, .17, .11) : mix(vec3(.15, .145, .13), vec3(.36, .32, .25), id); ob *= (.5 + .5 * smoothstep(.0, .3, sqrt(d2) - sqrt(d1))) * (1.12 - .5 * d1); ob = mix(ob, vec3(.2, .185, .155), smoothstep(.2, .6, fwidth(k9.x) + fwidth(k9.y)));
      ob = mix(ob, vec3(.23, .205, .155) * (.75 + .5 * sm(pq * 21.)), smoothstep(.44, .62, fbm(pq * 1.6 + 4.)) * .85); // písek
      diffuseColor.rgb = mix(ob, vec3(.095, .1, .055) * (.6 + .8 * fbm(pq * 1.7)), smoothstep(.3, .95, hl0 + (fbm(pq * 1.3) - .5) * .6) * .75);
      ${KAUST}`)); m.customProgramCacheKey = () => "dno";
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; scene.add(o); jezM.push(o);
    // kameny pod hladinou
    const kg = new THREE.IcosahedronGeometry(1, 2), kp = kg.attributes.position; for (let i = 0; i < kp.count; i++) { const x = kp.getX(i), y = kp.getY(i), z = kp.getZ(i), k = 1 + .14 * Math.sin(x * 3 + 1) + .12 * Math.sin(y * 4 + 2) * Math.cos(z * 3); kp.setXYZ(i, x * k, y * k * .62, z * k); } kg.computeVertexNormals();
    const km = new THREE.MeshStandardMaterial({ color: "#fff", roughness: .9 }); km.onBeforeCompile = podVodou(pocasi(false, `vec2 pq = vWp.xz + vWp.y * .5; float hl0 = clamp(-(vWp.y + .09) / .6, 0., 1.); diffuseColor.rgb *= .7 + .6 * fbm(pq * 4.); ${KAUST}`)); km.customProgramCacheKey = () => "dnokameny";
    const kn = 34, ki = new THREE.InstancedMesh(kg, km, kn), rj = nahoda(5);
    for (let i = 0; i < kn; i++) { const u = rj() * 6.28, q = i < 22 ? .8 + rj() * .16 : .2 + rj() * .5, k = tvarJ(u) * q, r = (i < 22 ? .07 + rj() * .11 : .1 + rj() * .16); mat4.compose(v3.set(JEZ.x + Math.cos(u) * k * JEZ.a, dnoJ(q) + r * .15, JEZ.z - Math.sin(u) * k * JEZ.b), q4.setFromEuler(e3.set(rj() * .4, rj() * 6.28, rj() * .4)), s3.set(r * (.8 + rj() * .6), r, r * (.8 + rj() * .5))); ki.setMatrixAt(i, mat4); ki.setColorAt(i, col.set(["#6a675f", "#55534e", "#6b5f4c"][i % 3])); }
    ki.receiveShadow = true; scene.add(ki); jezM.push(ki);
  }
  {
    // hladina: u břehu průhledná, v hloubce tyrkysová, odráží oblohu
    const m = new THREE.MeshStandardMaterial({ color: "#fff", roughness: .05, envMapIntensity: 1.1, transparent: true, depthWrite: false });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, G, { uVlna });
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp; varying float vHl;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.)).xyz; vHl = length(position.xz) > .001 ? 1.03 : 0.;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vHl; varying vec3 vWp; uniform float uSnih, uCas, uDest, uVitr; uniform vec3 uVlna; uniform vec4 uLampy2; float jezPena, jezHl;${SUM}${SVJEZ}`)
        .replace("#include <color_fragment>", `float led = smoothstep(.35, .95, uSnih);
          jezHl = max(0., .11 * smoothstep(1.03, .93, vHl) + .14 * smoothstep(.94, .84, vHl) + .48 * smoothstep(.76, .4, vHl) - .06);
          diffuseColor.rgb = mix(vec3(.045, .10, .075), vec3(.010, .062, .066), smoothstep(.1, .6, jezHl));
          float pd = length((vWp.xz - vec2(-.42, -11.)) * vec2(1., .8)); jezPena = smoothstep(.42, .05, pd + (fbm(vWp.xz * 5. + vec2(uCas * .9, 0.)) - .5) * .5) * (1. - led); // pěna pod vodopádem
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75, .82, .84), jezPena);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .70, .76) * (.8 + .35 * fbm(vWp.xz * 2.)), led);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(mix(roughness, .38, led), .9, jezPena);")
        .replace("#include <normal_fragment_maps>", `{ vec2 q = vWp.xz, g = vec2(0.);
          vec2 w = q * 2.2 + uCas * vec2(.16, .1); float h0 = sm(w), e = .35; g += vec2(sm(w + vec2(e, 0.)) - h0, sm(w + vec2(0., e)) - h0) * (.06 + .14 * uVitr);
          vec2 w2 = mat2(.8, .6, -.6, .8) * q * 6.5 - uCas * vec2(.35, .22); h0 = sm(w2); g += vec2(sm(w2 + vec2(e, 0.)) - h0, sm(w2 + vec2(0., e)) - h0) * (.04 + .08 * uVitr);
          vec2 d = q - uVlna.xy; float l = length(d) + 1e-3, f = l - uVlna.z * .95; g += d / l * cos(f * 15.) * exp(-uVlna.z * .75) * smoothstep(.75, 0., abs(f + .3)) * .55;
          vec2 vp = q - vec2(-.42, -11.); float vl = length(vp) + 1e-3; g += vp / vl * cos((vl - uCas * .5) * 24.) * exp(-vl * 1.5) * .34; // vlnky od vodopádu
          if (uDest > .01) for (int i = 0; i < 2; i++) { vec2 k = q * (2.3 + float(i) * 1.4) + float(i) * 5.3, c = floor(k), o = fract(k) - .5; float t = fract(uCas * .9 + h21(c + 1.7)); o -= (vec2(h21(c + 5.), h21(c + 9.)) - .5) * .5; float r = length(o); g += normalize(o + 1e-4) * sin((r - t * .45) * 42.) * smoothstep(.09, 0., abs(r - t * .45)) * (1. - t) * .3 * uDest; }
          g *= 1. - led; normal = normalize((viewMatrix * vec4(normalize(vec3(-g.x, 1., -g.y)), 0.)).xyz); }`)
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vec3(.006, .05, .042) * jezSvetlo(vWp) * uLampy2.w * (1. - led * .6);")
        .replace("#include <opaque_fragment>", `{ // kolik vody je v pohledu, tolik zakryje dno; odlesky se přičtou navrch
          float vy = abs(normalize(cameraPosition - vWp).y), cesta = jezHl / sqrt(1. - (1. - vy * vy) / 1.77), al = 1. - exp(-cesta * 1.05);
          al = max(max(al, jezPena * .85), led * .97);
          float fr = .02 + .98 * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 5.), ls = dot(totalSpecular, vec3(.3, .5, .2));
          float A = clamp(1. - (1. - al) * (1. - max(fr, min(ls, 1.) * .8)), .02, 1.);
          gl_FragColor = vec4((totalDiffuse * al + totalSpecular + totalEmissiveRadiance) / A, A); }`);
    };
    m.customProgramCacheKey = () => "voda";
    const g = new THREE.BufferGeometry(), gp = [0, 0, 0], gi = []; for (let i = 0; i < 80; i++) { const u = i / 80 * Math.PI * 2, k = tvarJ(u) * 1.03; gp.push(Math.cos(u) * k * JEZ.a, 0, -Math.sin(u) * k * JEZ.b); gi.push(0, i + 1, (i + 1) % 80 + 1); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(gp, 3)); g.setIndex(gi); g.computeVertexNormals();
    const v = new THREE.Mesh(g, m); v.position.set(JEZ.x, JEZ.v, JEZ.z); v.receiveShadow = true; scene.add(v);
  }
  // vodopád: z horního kamene na stupeň a z něj do jezírka
  const UVo = { uCas: G.uCas, uSnih: G.uSnih, uSum: G.uSum, barva: { value: C("#fff") } };
  {
    const draha = new THREE.CatmullRomCurve3([[.62, .70], [.30, .695], [.02, .69], [-.07, .60], [-.11, .36], [-.18, .345], [-.27, .34], [-.35, .24], [-.40, .05], [-.42, -.12]].map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "centripetal");
    const p = [], uv = [], sk = [], ix = [], n = 44, nx = 6, pos = [.05, 0, -11]; let dl = 0, pr = null;
    for (let i = 0; i <= n; i++) { const b = draha.getPoint(i / n), t = draha.getTangent(i / n); if (pr) dl += b.distanceTo(pr); pr = b; const sir = .36 + .2 * i / n; for (let k = 0; k <= nx; k++) { const a = k / nx - .5; p.push(b.x - pos[0] - .03 * Math.cos(a * 9) * Math.abs(t.y), b.y, a * sir); uv.push(k / nx, dl); sk.push(Math.abs(t.y)); if (i && k) { const c = i * (nx + 1) + k; ix.push(c - nx - 2, c - nx - 1, c - 1, c - 1, c - nx - 1, c); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aSk", new THREE.Float32BufferAttribute(sk, 1)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: UVo, vertexShader: "attribute float aSk; varying vec2 q; varying float vS; void main(){ q = uv; vS = aSk; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec2 q; varying float vS; uniform float uCas, uSnih; uniform vec3 barva; ${SUM} void main(){ float t = uCas * (1. - smoothstep(.5, .9, uSnih)); float x = q.x + (fbm(vec2(q.x * 3., q.y * 2. - t)) - .5) * .06; float n = fbm(vec2(x * 9., q.y * .9 - t * 1.5)) * .55 + fbm(vec2(x * 22., q.y * 1.6 - t * 2.4)) * .45; float o = smoothstep(0., .14, x) * smoothstep(1., .86, x) * smoothstep(0., .12, q.y); float pr = mix(.10 + .25 * smoothstep(.55, .75, n), smoothstep(.3, .68, n) * .95, vS); float dopad = smoothstep(.16, 0., abs(q.y - 1.02)) * .4 * n; gl_FragColor = vec4(barva * mix(.75, 1.3, n), o * min(1., pr + dopad));${KONEC}` }));
    m.position.set(...pos); m.renderOrder = 1; scene.add(m);
  }
  // kapři koi: trup z prstenců, ploutve a ocas, skvrny maluje shader
  const rybG = (() => {
    const p = [], ix = [], tr = [[.30, .006], [.275, .034], [.21, .062], [.11, .078], [0, .074], [-.10, .056], [-.18, .036], [-.26, .016]], n = 10;
    tr.forEach(([x, r], j) => { for (let i = 0; i < n; i++) { const a = i / n * 6.2832; p.push(x, Math.sin(a) * r * 1.08, Math.cos(a) * r); if (j) { const A = (j - 1) * n + i, B = (j - 1) * n + (i + 1) % n, c = j * n + i, d = j * n + (i + 1) % n; ix.push(A, B, c, B, d, c); } } });
    const t3 = (...b) => { const o = p.length / 3; b.forEach((q) => p.push(...q)); for (let i = 2; i < b.length; i++) ix.push(o, o + i - 1, o + i); };
    t3([-.24, .012, 0], [-.34, .07, .05], [-.50, .075, .085], [-.40, .02, .015]); t3([-.24, -.012, 0], [-.40, .02, .015], [-.50, -.02, -.085], [-.34, -.04, -.05]);
    for (const s of [-1, 1]) { t3([.15, -.02, s * .06], [.06, -.03, s * .20], [.0, -.03, s * .19], [.04, -.02, s * .07]); t3([-.08, -.03, s * .045], [-.16, -.04, s * .12], [-.19, -.04, s * .10], [-.14, -.03, s * .04]); }
    t3([.10, .07, 0], [.04, .12, 0], [-.10, .09, 0], [-.13, .045, 0]);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  })();
  const RYB = 8, rybM = new THREE.MeshStandardMaterial({ color: "#fff", roughness: .45, side: THREE.DoubleSide }), rybP = podVodou(pocasi(false, `
    float ty = floor(vS * 4.), pt = smoothstep(.5, .56, sm(vP.xz * vec2(8., 13.) + vS * 37.)), cr = smoothstep(.64, .68, sm(vP.xz * 12. + vS * 61. + 5.));
    vec3 bila = vec3(1.15, 1.06, .95), oranz = vec3(1.25, .22, .015);
    diffuseColor.rgb = ty < 1. ? mix(bila, oranz, pt) : ty < 2. ? oranz : ty < 3. ? mix(mix(bila, oranz, pt), vec3(.02), cr) : vec3(1.2, .66, .05);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02), step(.225, vP.x) * step(vP.x, .252) * step(.032, abs(vP.z)) * step(0., vP.y));`,
    "vP = position; vS = aS; transformed.z += sin(position.x * 7. + uCas * 6. + aS * 40.) * .085 * smoothstep(.14, -.46, position.x);"), "vec3(.42, .36, .28)");
  rybM.onBeforeCompile = (s) => { rybP(s); s.vertexShader = "attribute float aS; varying float vS; varying vec3 vP;\n" + s.vertexShader; s.fragmentShader = "varying float vS; varying vec3 vP;\n" + s.fragmentShader; }; rybM.customProgramCacheKey = () => "koi";
  rybG.setAttribute("aS", new THREE.InstancedBufferAttribute(new Float32Array([.05, .30, .62, .18, .80, .10, .40, .68]), 1));
  const rybky = new THREE.InstancedMesh(rybG, rybM, RYB); rybky.frustumCulled = false; rybky.receiveShadow = true; scene.add(rybky); let rybT = 0, rybLek = 0;

  // světlušky v noci, motýli ve dne
  const svG = new THREE.BufferGeometry(); svG.setAttribute("position", new THREE.BufferAttribute(Float32Array.from({ length: 46 * 3 }, rn), 3));
  const USv = { uCas: G.uCas, sila: { value: 0 }, px: { value: 1 } };
  const svetlusky = new THREE.Points(svG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: USv,
    vertexShader: "uniform float uCas, sila, px; varying float a; void main(){ vec3 o = position; float t = uCas * .22 + o.x * 40.; vec3 p = vec3(-11.5 + o.x * 24. + sin(t * 1.3 + o.z * 9.) * .9, .3 + o.y * 1.5 + sin(t * 1.9) * .25, -4.5 - o.z * 10. + cos(t + o.y * 7.) * .9); a = sila * pow(max(0., sin(uCas * (.8 + o.y) + o.z * 50.)), 3.); vec4 m = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = px * .075 / -m.z + 1.; }",
    fragmentShader: "varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(.85, 1., .35, a * (smoothstep(1., 0., d) * .5 + smoothstep(.35, 0., d))); }" })); svetlusky.frustumCulled = false; scene.add(svetlusky);
  const motG = new THREE.BufferGeometry(); motG.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, .05, .075, .05, .06, .06, .04, -.05, 0, 0, -.04, -.075, .05, .06, -.06, .04, -.05], 3)); motG.setIndex([0, 1, 2, 0, 2, 3, 0, 4, 5, 0, 5, 3]); motG.computeVertexNormals();
  const motyli = new THREE.InstancedMesh(motG, new THREE.MeshStandardMaterial({ color: "#fff", roughness: 1, side: THREE.DoubleSide }), 8), motM = [[-9, -14], [-3, -14], [2, -14], [5, -14], [8, -3.6], [2.4, -3.6], [-11, -8], [1.2, -7.2]]; motM.forEach((_, i) => motyli.setColorAt(i, col.set(["#f2c14a", "#f4f1ea", "#e8803a", "#7f9bea"][i % 4]))); motyli.frustumCulled = false; scene.add(motyli);
  // robotická sekačka jezdí kolem houpačky
  const sekTrasa = new THREE.CatmullRomCurve3([[-6.3, -7.0], [-8.2, -6.3], [-10.6, -7.2], [-10.7, -9.8], [-8.6, -10.7], [-6.6, -9.9]].map(([x, z]) => new THREE.Vector3(x, 0, z)), true); let sekJede = true, sekU = .1, sekV = 1;
  // sloučí jednoduché tvary do jedné sítě se společným materiálem: [tvar, barva, hrubost]
  const tvary = (kusy) => new THREE.Mesh(mergeGeometries(kusy.map(([g, barva, hr = .8]) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute("uv"); const n = g.attributes.position.count, c = C(barva);
    g.setAttribute("aAo", new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); g.setAttribute("color", new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); g.setAttribute("aRm", new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 0 : hr)), 2));
    return g;
  })), M.povrch);
  { const j = tvary(jablka.map(([x, y, z]) => [new THREE.SphereGeometry(.075, 8, 6).translate(x, y, z), rn() < .7 ? "#b3281b" : "#c98a2a", .4])); j.castShadow = true; scene.add(j); }
  // sněhulák: vyroste, až napadne sníh
  const snehulak = new THREE.Group(), klobouk = tvary([[new THREE.CylinderGeometry(.14, .15, .2, 20).translate(0, .1, 0), "#26262a", .8], [new THREE.CylinderGeometry(.24, .24, .025, 24), "#26262a", .8], [new THREE.CylinderGeometry(.152, .156, .05, 20).translate(0, .04, 0), "#a8371f", .8]]);
  {
    const kus = [], snih = "#eef2f8", koule = (r, y) => kus.push([new THREE.SphereGeometry(r, 28, 20).translate(0, y, 0), snih, .9]), uhel = (x, y, z, r = .028) => kus.push([new THREE.SphereGeometry(r, 8, 6).translate(x, y, z), "#17171a", .7]);
    koule(.46, .40); koule(.34, 1.02); koule(.24, 1.49);
    uhel(-.085, 1.56, .22); uhel(.085, 1.56, .22); for (let i = -2; i <= 2; i++) uhel(i * .045, 1.41 + Math.abs(i) * .012, .222 - Math.abs(i) * .008, .016); uhel(0, 1.12, .33); uhel(0, 1.0, .345); uhel(0, .88, .32);
    kus.push([new THREE.ConeGeometry(.038, .26, 10).rotateX(Math.PI / 2).translate(0, 1.49, .35), "#d8701f", .7]);
    kus.push([new THREE.TorusGeometry(.21, .05, 8, 24).rotateX(Math.PI / 2).translate(0, 1.28, 0), "#a8371f", .95]);
    for (const s of [-1, 1]) { kus.push([new THREE.CylinderGeometry(.014, .02, .62, 6).translate(0, .31, 0).rotateZ(-s * 1.05).translate(s * .3, 1.08, 0), "#4a3526", .95]); kus.push([new THREE.CylinderGeometry(.01, .012, .16, 5).translate(0, .08, 0).rotateZ(-s * .35).translate(s * .68, 1.29, 0), "#4a3526", .95]); }
    const t = tvary(kus); t.castShadow = t.receiveShadow = klobouk.castShadow = true; klobouk.position.y = 1.68; klobouk.rotation.z = -.12; snehulak.add(t, klobouk); snehulak.position.set(3.35, vyska(3.35, 6.6), 6.6); snehulak.rotation.y = -.2; snehulak.visible = false; scene.add(snehulak);
  }
  // ptáci na stromě
  const pG = new THREE.BufferGeometry(); pG.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, .16, 0, 0, -.1, .34, .16, -.04, 0, 0, .16, -.34, .16, -.04, 0, 0, -.1], 3));
  const ptaci = new THREE.InstancedMesh(pG, new THREE.MeshBasicMaterial({ color: "#191c20", side: THREE.DoubleSide }), 16), ptD = Array.from({ length: 16 }, () => [rn(), rn(), rn(), rn()]); ptaci.frustumCulled = false; ptaci.visible = false; scene.add(ptaci); let ptT = 99;

  // ---------- světla ----------
  const sl = new THREE.DirectionalLight("#fff", 3); sl.castShadow = true; sl.shadow.mapSize.setScalar(mobil ? 1024 : 2048);
  Object.assign(sl.shadow.camera, { left: -21, right: 21, top: 17, bottom: -15, near: 1, far: 110 }); sl.shadow.bias = -.0005; sl.shadow.normalBias = .05; sl.shadow.radius = 2.5;
  sl.target.position.set(1.5, 1, 0); scene.add(sl, sl.target);
  const hemi = new THREE.HemisphereLight("#fff0dc", "#7d7a66", 0); scene.add(hemi);
  const zt = zare("255,190,110"), svetylka = [];
  const bod = (x, y, z, vel, sila, map = zt) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false })); s.position.set(x, y, z); s.scale.setScalar(vel); scene.add(s); svetylka.push([s, sila]); return s; };
  const zaVenku = [], LAMPICKY = [[.25, -4.75], [2.35, -6.65], [4.75, -7.25], [.45, -8.6], [2, -10.65], [.45, -12.6], [-3.15, -7.1], [-6.4, -9.6]];
  for (const [x, z] of LAMPICKY) zaVenku.push(bod(x, .48, z, .7, .5));
  // kruhy světla na zemi pod lampičkami (bez skutečných světel)
  const lampM = new THREE.MeshBasicMaterial({ map: zt, color: "#ffb469", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const lampZem = new THREE.Mesh(mergeGeometries(LAMPICKY.map(([x, z]) => new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2).translate(x, vyska(x, z) + .06, z))), lampM); lampZem.renderOrder = 2; scene.add(lampZem);
  for (const [x, z] of [[5.43, 2.64], [9.07, 2.64], [2.22, 3.12]]) { zaVenku.push(bod(x, 2.12, z, .9, .6), bod(x, 1.78, z, .9, .6)); }
  const zaObyvak = [bod(-2.2, 1.4, 3.3, 5.2, .16), bod(-5.3, 2.4, 0, 5.4, .14), bod(-3.1, 1.3, -3.3, 3.6, .14)], zaLoznice = [bod(3.5, 1.55, 3.3, 2.8, .15)], zaPracovna = [bod(3.5, 1.65, -3.3, 2.2, .12)], zaPredsin = [bod(1.35, 1.3, 3.2, 2.2, .16)], zaRetez = [[-2.95, 2.0, -5.95], [-3.95, 2.15, -4.8], [-1.95, 2.15, -4.8]].map(([x, y, z]) => bod(x, y, z, 2.6, .16)), zaSklenik = [bod(7.8, 1.5, -9.2, 4.6, .1, zare("255,150,205"))];
  const ohen = [0, 1, 2].map((i) => bod(-1.35 + (i - 1) * .1, .62, 5.15, .5, 0, zare("255,140,50")));
  // plameny a jiskry; hoří, jen když neprší a nesněží
  const UO = { uCas: { value: 0 }, sila: { value: 0 }, uSum: G.uSum };
  const plamen = new THREE.Mesh(new THREE.PlaneGeometry(2, 1).translate(0, .5, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: UO,
    vertexShader: "varying vec2 q; uniform float sila; void main(){ q = position.xy; vec3 c = vec3(-1.35, .47, 5.15), r = normalize(cross(vec3(0., 1., 0.), cameraPosition - c)); gl_Position = projectionMatrix * viewMatrix * vec4(c + r * position.x * .42 + vec3(0., position.y * (.55 + .5 * sila), 0.), 1.); }",
    fragmentShader: `varying vec2 q; uniform float uCas, sila; ${SUM}
      void main(){ float y = q.y, n = fbm(vec2(q.x * 1.7 + 3., y * 2.2 - uCas * 2.1)), n2 = fbm(vec2(q.x * 3.4 + 9., y * 3.6 - uCas * 3.4));
        float x = abs(q.x + (n - .5) * 1.5 * y), sir = .62 * pow(max(0., 1. - y), .7) + .02;
        float f = smoothstep(sir, sir * .2, x) * smoothstep(0., .05, y) * smoothstep(1., .35, y + (n2 - .42) * .9 + (1. - sila) * .6);
        vec3 c = mix(vec3(1.5, .22, .02), vec3(2.6, 1.25, .32), smoothstep(.25, 1., f * (1.25 - y))); gl_FragColor = vec4(c, smoothstep(.03, .5, f) * min(1., sila * 1.6));${KONEC}`,
  })); plamen.frustumCulled = false; plamen.renderOrder = 6; scene.add(plamen);
  const jG = new THREE.BufferGeometry(); jG.setAttribute("position", new THREE.BufferAttribute(Float32Array.from({ length: 24 * 3 }, rn), 3));
  const jiskry = new THREE.Points(jG, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: UO,
    vertexShader: "uniform float uCas, sila; varying float a; void main(){ float t = fract(uCas * (.22 + position.z * .25) + position.x); vec3 p = vec3(-1.35 + (position.y - .5) * .4 + sin(t * 9. + position.x * 20.) * .14 * t, .55 + t * 2.1, 5.15 + (position.z - .5) * .4 + t * .2); a = sila * (1. - t) * step(position.x, .7); vec4 m = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = 34. / -m.z; }",
    fragmentShader: "varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(1., .5, .12, smoothstep(.5, .1, d) * a); }",
  })); jiskry.frustumCulled = false; scene.add(jiskry);
  const dym = []; { const t = zare("255,255,255"); for (let i = 0; i < 9; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: "#8d9096", transparent: true, depthWrite: false, opacity: 0 })); scene.add(s); dym.push(s); } }

  // ---------- déšť, sníh, cákance ----------
  const UD = { uCas: G.uCas, uVitr: G.uVitr, sila: { value: 0 }, barva: { value: C("#fff") }, px: { value: 1 } };
  const krytDomem = "if (p.x > -5.4 && p.x < 5.4 && abs(p.z) < 3.5 && p.y < 5.6) p.y = -50.; if (p.x > 4.9 && p.x < 9.8 && p.z > -2.9 && p.z < 2.7 && p.y < 2.9) p.y = -50.;";
  const nD = mobil ? 1100 : 3200, dg = new THREE.InstancedBufferGeometry(); dg.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); dg.setIndex([0, 1, 2, 0, 2, 3]);
  dg.setAttribute("o", new THREE.InstancedBufferAttribute(Float32Array.from({ length: nD * 4 }, rn), 4)); dg.instanceCount = nD;
  const dest = new THREE.Mesh(dg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: UD,
    vertexShader: `attribute vec4 o; uniform float uCas, uVitr, sila; varying float a;
      void main(){ float v = 19. + o.w * 7.; vec3 sm2 = normalize(vec3(uVitr * 3.2, -v, uVitr * .8));
        vec3 p = vec3(1.5 + (o.x - .5) * 46., 0., 2. + (o.z - .5) * 46.); p.y = mod(o.y * 17. - uCas * v, 17.) - .2; p.xz += sm2.xz / -sm2.y * (9. - p.y); ${krytDomem}
        vec3 k = normalize(cross(sm2, cameraPosition - p)); float vz = distance(cameraPosition, p);
        vec3 w = p + k * position.x * (.006 + vz * .00032) - sm2 * position.y * (.5 + .5 * o.w);
        a = step(o.w * .98 + .01, sila) * (1. - .55 * position.y) * smoothstep(2., 7., vz); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `varying float a; uniform vec3 barva; void main(){ if (a < .01) discard; gl_FragColor = vec4(barva, a * .34);${KONEC}`,
  })); dest.frustumCulled = false; dest.renderOrder = 5; scene.add(dest);

  const nS = mobil ? 1500 : 4200, sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nS * 3), 3)); sg.setAttribute("o", new THREE.BufferAttribute(Float32Array.from({ length: nS * 4 }, rn), 4));
  const US = { uCas: G.uCas, uVitr: G.uVitr, sila: { value: 0 }, barva: UD.barva, px: UD.px };
  const snezeni = new THREE.Points(sg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: US,
    vertexShader: `attribute vec4 o; uniform float uCas, uVitr, sila, px; varying float a;
      void main(){ float v = 1.1 + o.w * 1.1; vec3 p; p.y = mod(o.y * 16. - uCas * v, 16.) - .1; float tt = uCas * .8 + o.w * 40.;
        p.x = 1.5 + (fract(o.x + uCas * uVitr * .018) - .5) * 46. + sin(tt) * .35; p.z = 2. + (o.z - .5) * 46. + cos(tt * .8) * .35; ${krytDomem}
        vec4 m = viewMatrix * vec4(p, 1.); a = step(o.w * .98, sila) * smoothstep(1., 5., -m.z); gl_Position = projectionMatrix * m; gl_PointSize = px * (.045 + .05 * o.x) / -m.z; }`,
    fragmentShader: `varying float a; uniform vec3 barva; void main(){ float d = length(gl_PointCoord - .5) * 2.; float k = a * smoothstep(1., .3, d); if (k < .02) discard; gl_FragColor = vec4(barva * 1.25, k * .9);${KONEC}`,
  })); snezeni.frustumCulled = false; snezeni.renderOrder = 5; scene.add(snezeni);

  const nC = mobil ? 160 : 420, cg = new THREE.InstancedBufferGeometry(); { const r = new THREE.RingGeometry(.72, 1, 18).rotateX(-Math.PI / 2); cg.index = r.index; cg.setAttribute("position", r.attributes.position); }
  const cp = new Float32Array(nC * 4);
  for (let i = 0; i < nC;) { const x = -11 + rn() * 25, zadni = rn() < .4, z = zadni ? -3.5 - rn() * 10.5 : 2.6 + rn() * 12; let y = vyska(x, z) + .05; if (zadni) { if (x > -5 && x < -.9 && z > -6.2) y = .135; else if (rn() < .55) continue; } else if (x < .4 && x > -5.6 && z > 3 && z < 6.6) y = .135; else if (x > 5.5 && x < 9.4) y = .075; else if (z < 3.2 || rn() < .45) continue; cp.set([x, y, z, rn()], i * 4); i++; }
  cg.setAttribute("o", new THREE.InstancedBufferAttribute(cp, 4)); cg.instanceCount = nC;
  const cakance = new THREE.Mesh(cg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: UD,
    vertexShader: "attribute vec4 o; uniform float uCas, sila; varying float a; void main(){ float k = fract(uCas * 1.9 + o.w * 13.); a = (1. - k) * sila; vec3 p = o.xyz + position * (.02 + .11 * k); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }",
    fragmentShader: `varying float a; uniform vec3 barva; void main(){ gl_FragColor = vec4(barva, a * .5);${KONEC}`,
  })); cakance.frustumCulled = false; scene.add(cakance);

  // rampouchy na okapu
  const rG = new THREE.ConeGeometry(.022, 1, 6).rotateX(Math.PI).translate(0, -.5, 0), rampM = new THREE.MeshPhysicalMaterial({ color: "#dfeaf5", roughness: .12, transparent: true, opacity: .8 });
  const ramp = new THREE.InstancedMesh(rG, rampM, 130), rampD = []; for (let i = 0; i < 130; i++) rampD.push([-5.1 + rn() * 10.2, .08 + Math.pow(rn(), 2) * .34]);
  ramp.frustumCulled = false; scene.add(ramp); let rampTed = -1;
  function rampouchy(k) {
    ramp.visible = k > .35 && poh.strecha.k < .05; if (Math.abs(k - rampTed) < .004) return; rampTed = k; ramp.visible = k > .35 && poh.strecha.k < .05;
    rampD.forEach(([x, d], i) => ramp.setMatrixAt(i, mat4.compose(v3.set(x, 2.74, i % 2 ? 3.5 : -3.5), q4.identity(), s3.set(1, Math.max(.001, d * hladce(.4, 1, k)), 1)))); ramp.instanceMatrix.needsUpdate = true;
  }

  // kouř z komína
  const kN = 16, kour = []; { const t = zare("255,255,255"); for (let i = 0; i < kN; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0 })); scene.add(s); kour.push(s); } }

  // blesk: klikatá čára nad kopci
  const bG = new THREE.BufferGeometry(), bleskM = new THREE.Mesh(bG, new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6.5, 8), fog: false, side: THREE.DoubleSide })); bleskM.visible = false; scene.add(bleskM);
  function novyBlesk() {
    const a = Math.atan2(1 - camera.position.z, 1.5 - camera.position.x) + (Math.random() - .5) * .9, z0 = 0, p = []; // vždy na straně, kam se zrovna dívá kamera
    bleskM.position.set(Math.cos(a) * 150, 0, Math.sin(a) * 150); bleskM.rotation.y = Math.atan2(camera.position.x - bleskM.position.x, camera.position.z - bleskM.position.z);
    const cara = (x, y, w, konec) => { while (y > konec) { const nx = x + (Math.random() - .5) * 9, ny = y - 3 - Math.random() * 5; p.push(x - w, y, z0, x + w, y, z0, nx, ny, z0, nx, ny, z0, x + w, y, z0, nx + w, ny, z0); if (w > .25 && Math.random() < .22) cara(nx, ny, w * .45, ny - 20 - Math.random() * 14); x = nx; y = ny; w *= .97; } };
    cara(0, 78, .5, 6); bG.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); bG.computeBoundingSphere();
  }

  // auto před garáží (dojede později, ať dům naskočí hned)
  let autoM = null, autoG = null, stinKlic = ""; const autoSv = [], autoKola = [];
  nactiModel("auto_maly.glb?v=6").then((a) => {
    const V = materialyAuta(undefined), zvl = { sklo: 1, svetlo_sklo: 1, svetlo: 1, led: 1, svetlo_z: 1, oranz: 1, displej: 1 };
    V.lak.color.set("#8f3325"); V.lak.roughness = V.lak2.roughness = .24;
    const g = new THREE.Group(), tabA = (n) => (zvl[n] ? null : V[n]);
    for (const jm of ["kolo_pl", "kolo_pp", "kolo_zl", "kolo_zp"]) { // kola se točí samostatně
      const n = a.getObjectByName(jm), k = new THREE.Group(); k.position.copy(n.position); n.removeFromParent(); n.position.set(0, 0, 0);
      const geo = slouc(new THREE.Group().add(n), tabA); if (geo) { const m = new THREE.Mesh(geo, M.povrch); m.castShadow = m.receiveShadow = true; k.add(m); } g.add(k); autoKola.push(k);
    }
    const telo = new THREE.Mesh(slouc(a, tabA), M.povrch); telo.castShadow = telo.receiveShadow = true;
    oblec(a, V); autoM = V; g.add(a, telo); g.position.set(7.25, .07, 7.4); g.rotation.y = -Math.PI / 2 + .04;
    const kz = zare();
    for (const z of [-.545, .545]) { const k = kuzel(8, 1.5); k.position.set(1.95, .92, z); k.rotation.z = -.06; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: kz, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false })); s.position.set(2, .925, z); s.scale.setScalar(1.6); g.add(k, s); autoSv.push(k, s); }
    for (const [x, y, z, vel] of [[.4, 1.96, -.36, .6], [.4, 1.96, -.12, .6], [.4, 1.96, .12, .6], [.4, 1.96, .36, .6], [.42, 1.96, 0, 2], [2.1, .59, -.5, .6], [2.1, .59, .5, .6]]) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: kz, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false })); s.position.set(x, y, z); s.scale.setScalar(vel); g.add(s); autoSv.push(s); }
    { const k = kuzel(7, 2); k.position.set(.4, 1.95, 0); k.rotation.z = -.1; g.add(k); autoSv.push(k); }
    return renderer.compileAsync(g, camera, scene).then(() => { scene.add(g); autoG = g; stinKlic = ""; });
  }).catch((e) => console.warn("auto:", e));

  // ---------- stav ----------
  const S = { hod: 20.2, poc: "jasno", bezi: false, pohled: "predek" }, A = { ...POCASI.jasno }, T = { z: C("#000"), o: C("#000"), s: C("#000"), si: 0, mi: 0, e: 1 };
  let blesk = 0, dalsi = 2, bleskT = 1;
  const sunD = new THREE.Vector3(), seda = C("#000");
  const cas = { typ: "tah", cas: true, popis: jL("Čas", "Time"), min: 0, max: 24, krok: .1, ted: () => S.hod, nastav: (v) => { S.hod = v; }, text: (h) => { const m = Math.round((h % 24) * 60); return `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, "0")}`; } };
  const ovladani = [
    { typ: "vyber", popis: jL("Počasí", "Weather"), volby: [["jasno", jL("Jasno", "Clear")], ["dest", jL("Déšť", "Rain")], ["bourka", jL("Bouřka", "Storm")], ["snih", jL("Sníh", "Snow")], ["mlha", jL("Mlha", "Fog")]], ted: () => S.poc, nastav: (v) => { S.poc = v; dalsi = 1.2; } },
    cas,
    { typ: "prepinac", popis: jL("Přehrát celý den", "Play the whole day"), ted: () => S.bezi, nastav: (v) => { S.bezi = v; } },
    { typ: "vyber", popis: jL("Pohled", "View"), volby: [["predek", jL("Zepředu", "Front")], ["zahrada", jL("Zahrada", "Garden")], ["jezirko", jL("Jezírko", "Pond")], ["obyvak", jL("Obývák", "Living room")], ["loznice", jL("Ložnice", "Bedroom")], ["pudorys", jL("Půdorys", "Floor plan")]], ted: () => S.pohled, nastav: (v) => letNa(v) },
  ];
  // ---------- pohledy ----------
  const POHLEDY = {
    predek: { d: 26.5, cil: [1.9, 3.35, .6], az: -.56, el: .085 }, zahrada: { d: 25, cil: [.4, 1.9, -4.4], az: 2.72, el: .27 },
    obyvak: { d: 6.6, cil: [-2.6, 1.25, .5], az: -.3, el: .13, meze: [-.75, .55] }, loznice: { d: 5.6, cil: [3.5, 1.1, .7], az: .16, el: .2, meze: [-.4, .5] },
    jezirko: { d: 8.2, cil: [-2.5, .05, -10.75], az: -2.75, el: .4, meze: [-3.6, -1.95], mezeEl: [.2, .95] },
    pudorys: { d: 20.5, cil: [1.6, .4, .1], az: -.78, el: .94 }, // bez střechy
  };
  const kamera = { start: [-.56, .085], el: [.02, .85], az: null, d: 26.5, cil: [1.9, 3.35, .6], sama: .045, uzky: .7 };
  function nastavMeze(jm) { const p = POHLEDY[jm]; if (jm === "pudorys" && S.pohled !== jm) poh.d_loznice.c = poh.d_pracovna.c = 1; S.pohled = jm; kamera.az = p.meze ?? null; kamera.el = p.meze ? p.mezeEl ?? [.02, .5] : jm === "pudorys" ? [.4, 1.35] : [.02, .85]; poh.strecha.c = jm === "pudorys" ? 1 : 0; kamera.sama = p.meze ? 0 : .045; kamera.uzky = p.meze ? .9 : .7; }
  function letNa(jm) { nastavMeze(jm); doleti(POHLEDY[jm].az, POHLEDY[jm].el); }

  // ---------- klikací místa ----------
  // světla: null = samo podle denní doby, jinak ručně zapnuto / vypnuto
  const svetla = { obyvak: null, loznice: null, pracovna: null, predsin: null, venku: null, retez: null, sklenik: null, jezirko: null, auto: null }, jas = { obyvak: 0, loznice: 0, pracovna: 0, predsin: 0, venku: 0, retez: 0, sklenik: 0, jezirko: 0, auto: 0 }; let svitTed = 0;
  const sviti = (k) => svetla[k] ?? svitTed > .4;
  const prepni = (k) => { const n = !sviti(k); svetla[k] = n === svitTed > .4 ? null : n; };
  // pohyby: k = kde je (0–1), c = kam jde, s = za jak dlouho
  const poh = { vchod: { k: 0, c: 0, s: 1.1 }, teras: { k: 0, c: 0, s: 1.2 }, vrata: { k: 0, c: 0, s: 2.6 }, auto: { k: 0, c: 0, s: 4.6 }, posta: { k: 0, c: 0, s: 1.5 }, klobouk: { k: 0, c: 0, s: .8 }, d_loznice: { k: 0, c: 0, s: 1 }, d_pracovna: { k: 0, c: 0, s: 1 }, strecha: { k: 0, c: 0, s: 1.7 } };
  const houp = { amp: 0, t: 0 }; let ohenZap = true, hori = 0, dymT = 99, horel = true, vlnT = 99;
  const srazky = () => S.poc === "dest" || S.poc === "bourka" || S.poc === "snih";
  const kv = (x, y, z, sx, sy, sz) => new THREE.Box3(new THREE.Vector3(x - sx / 2, y - sy / 2, z - sz / 2), new THREE.Vector3(x + sx / 2, y + sy / 2, z + sz / 2)), autoB = new THREE.Box3();
  const rozs = (k, kde, en) => () => (sviti(k) ? jT(`Zhasnout ${kde}`, `Turn off ${en}`) : jT(`Rozsvítit ${kde}`, `Turn on ${en}`)), dvere = (k, co, en) => () => (poh[k].c ? jT(`Zavřít ${co}`, `Close ${en}`) : jT(`Otevřít ${co}`, `Open ${en}`));
  const vGarazi = () => poh.auto.k > .6; // auto stojí uvnitř: jeho tečky se posunou do vrat, jinak by je schovala zeď
  const body = [
    { p: [1.28, 1.35, 3.1], n: [0, 0, 1], box: kv(1.275, .97, 2.95, 1.05, 1.85, .5), text: dvere("vchod", "dveře", "the door"), klik: () => { poh.vchod.c ^= 1; } },
    { p: [1.28, 2.2, 3.1], n: [0, 0, 1], box: kv(1.275, 2.2, 2.95, 1.05, .6, .5), kdy: () => S.pohled !== "pudorys", text: rozs("predsin", "v předsíni", "the hallway light"), klik: () => prepni("predsin") },
    { p: () => [7.2, vGarazi() ? 2.05 : 1.35, 2.62], n: [0, 0, 1], box: kv(7.2, 1.15, 2.45, 2.9, 2.28, .4), text: dvere("vrata", "garáž", "the garage"), klik: () => {
      const a = poh.auto; if (poh.vrata.c && a.k > 0 && a.k < 1) return hlaska(jT("Auto zrovna projíždí vraty", "The car is driving through the gate"));
      poh.vrata.c ^= 1; } },
    { p: () => (vGarazi() ? [7.2, .85, 2.75] : [autoG.position.x, 1.75, autoG.position.z]), box: () => autoB.setFromCenterAndSize(v3.set(autoG.position.x, vGarazi() ? .85 : 1.05, vGarazi() ? 2.5 : autoG.position.z), vGarazi() ? s3.set(1.9, 1.5, .5) : s3.set(2, 2, 4.3)), kdy: () => !!autoG, text: () => (poh.auto.c ? jT("Vyjet z garáže", "Drive out of the garage") : jT("Zajet do garáže", "Park in the garage")), klik: () => { poh.auto.c ^= 1; poh.vrata.c = 1; } },
    { p: () => (vGarazi() ? [8.15, .85, 2.75] : [autoG.position.x, 1.0, autoG.position.z + 2.15]), n: [0, 0, 1], box: () => autoB.setFromCenterAndSize(v3.set(autoG.position.x, 1.0, autoG.position.z + 2.12), s3.set(1.7, .6, .2)), kdy: () => autoG && (poh.auto.k < .5 || poh.vrata.k > .5), text: rozs("auto", "světla auta", "the car lights"), klik: () => prepni("auto") },
    { p: [-1.35, .9, 5.15], box: kv(-1.35, .55, 5.15, 1.0, 1.1, 1.0), text: () => (ohenZap && !srazky() ? jT("Uhasit oheň", "Put out the fire") : jT("Zapálit oheň", "Light the fire")), klik: () => {
      if (srazky()) return hlaska(S.poc === "snih" ? jT("Ve sněhu oheň nechytne", "The fire won't light in the snow") : jT("V dešti oheň nechytne", "The fire won't light in the rain"));
      ohenZap = !ohenZap; } },
    { p: [-3.4, 1.9, 3.1], n: [0, 0, 1], box: kv(-2.2, 1.35, 2.95, 4.2, 2.45, .3), text: rozs("obyvak", "v obýváku", "the living room lights"), klik: () => prepni("obyvak") },
    { p: [3.5, 1.75, 3.1], n: [0, 0, 1], box: kv(3.5, 1.5, 2.95, 2, 1.8, .3), text: rozs("loznice", "v ložnici", "the bedroom lights"), klik: () => prepni("loznice") },
    { p: [2.22, 1.95, 3.2], n: [0, 0, 1], box: kv(2.22, 1.95, 3.1, .35, .5, .4), text: rozs("venku", "venku", "the porch light"), klik: () => prepni("venku") },
    { p: [-.2, 1.5, 9.4], box: kv(-.2, .9, 9.3, .7, 1.6, .9), text: () => (poh.posta.c ? jT("Zavřít schránku", "Close the mailbox") : jT("Podívat se do schránky", "Check the mailbox")), klik: () => { poh.posta.c ^= 1; } },
    { p: [-9.6, 5.4, -3.4], box: kv(-9.6, 5.0, -3.4, 4.6, 4.4, 4.6), text: () => jT("Vyplašit ptáky", "Scare the birds"), klik: () => { if (ptT > 7) ptT = 0; } },
    { p: () => [3.35, 1.0, 6.9], box: kv(3.35, .95, 6.6, 1, 1.9, 1), kdy: () => A.snih > .75, text: () => jT("Pozdravit sněhuláka", "Say hi to the snowman"), klik: () => { poh.klobouk.k = 0; poh.klobouk.c = 1; } },
    // uvnitř (v půdorysu)
    { p: [2.2, 2.0, 1.35], box: kv(2.3, 1.1, 1.35, .5, 2.1, 1.0), kdy: () => S.pohled === "pudorys", text: dvere("d_loznice", "dveře do ložnice", "the bedroom door"), klik: () => { poh.d_loznice.c ^= 1; } },
    { p: [2.2, 2.0, -1.15], box: kv(2.3, 1.1, -1.15, .5, 2.1, 1.0), kdy: () => S.pohled === "pudorys", text: dvere("d_pracovna", "dveře do pracovny", "the study door"), klik: () => { poh.d_pracovna.c ^= 1; } },
    { p: [-2.6, .9, .2], box: kv(-2.6, .6, .2, 2, .6, 1.2), kdy: () => S.pohled === "pudorys", text: rozs("obyvak", "v obýváku", "the living room lights"), klik: () => prepni("obyvak") },
    { p: [1.6, 1.3, .3], box: kv(1.3, .5, 1.3, 1.5, .5, 2.6), kdy: () => S.pohled === "pudorys", text: rozs("predsin", "v předsíni", "the hallway light"), klik: () => prepni("predsin") },
    { p: [3.8, .8, 1.3], box: kv(3.8, .5, 1.2, 1.5, .5, 2), kdy: () => S.pohled === "pudorys", text: rozs("loznice", "v ložnici", "the bedroom lights"), klik: () => prepni("loznice") },
    { p: [3.8, .8, -1.7], box: kv(3.8, .5, -1.7, 1.5, .5, 2), kdy: () => S.pohled === "pudorys", text: rozs("pracovna", "v pracovně", "the study lights"), klik: () => prepni("pracovna") },
    // zahrada
    { p: () => [dSekacka.position.x, .4, dSekacka.position.z], box: () => autoB.setFromCenterAndSize(v3.set(dSekacka.position.x, .25, dSekacka.position.z), s3.set(1, .7, 1)), text: () => (sekJede ? jT("Zastavit sekačku", "Stop the mower") : jT("Pustit sekačku", "Start the mower")), klik: () => { sekJede = !sekJede; } },    { p: [-2.55, 1.35, -3.1], n: [0, 0, -1], box: kv(-3.1, 1.28, -2.95, 2.4, 2.35, .3), text: dvere("teras", "dveře na terasu", "the terrace door"), klik: () => { poh.teras.c ^= 1; } },
    { p: [3.5, 1.75, -3.1], n: [0, 0, -1], box: kv(3.5, 1.65, -2.95, 1.6, 1.5, .3), text: rozs("pracovna", "v pracovně", "the study lights"), klik: () => prepni("pracovna") },
    { p: [-4.3, 2.2, -6.0], box: kv(-2.95, 2.3, -6.0, 4.2, .6, .5), text: rozs("retez", "světýlka", "the string lights"), klik: () => prepni("retez") },
    { p: [-8.2, .65, -8.6], box: kv(-8.2, 1.2, -8.6, 1.6, 2.4, 1.5), text: () => jT("Zhoupnout", "Push the swing"), klik: () => { houp.amp = Math.min(.75, houp.amp + .45); } },
    { p: [-3.1, .25, -10.6], box: kv(-2.7, .05, -10.9, 5.4, .2, 3.2), text: () => jT("Hodit kamínek", "Skip a stone"), klik: () => {
      if (A.snih > .7) return hlaska(jT("Jezírko zamrzlo", "The pond is frozen"));
      uVlna.value.set(-3.4 + Math.random() * 1.8, -11.4 + Math.random() * .9, 0); vlnT = 0; rybLek = 1; } },
    { p: [-4.9, .25, -11.9], box: kv(-4.9, .1, -11.9, .7, .5, .7), kdy: () => A.snih < .5, text: rozs("jezirko", "jezírko", "the pond light"), klik: () => prepni("jezirko") },
    { p: [7.8, 1.6, -7.4], box: kv(7.8, 1.2, -9.2, 2.6, 2.4, 3.6), text: rozs("sklenik", "skleník", "the greenhouse light"), klik: () => prepni("sklenik") },
  ];
  // co zakrývá výhled na klikací místa
  const zakryva = [kv(0, 1.5, 0, 9.9, 3.0, 5.9), kv(0, 3.9, 0, 8, 1.6, 2.6), kv(7.3, 1.35, .1, 4.2, 2.6, 4.7)];
  // dráha lamely vrat: svisle nahoru a pak obloukem pod strop
  function lamela(g, i, k) {
    const s = .253 + i * .452 + k * 2.3, yv = 2.16, r = .32, ob = r * Math.PI / 2, z0 = g.userData.z.z;
    if (s < yv) { g.position.set(7.2, s, z0); g.rotation.x = 0; }
    else if (s < yv + ob) { const f = (s - yv) / r; g.position.set(7.2, yv + r * Math.sin(f), z0 - r * (1 - Math.cos(f))); g.rotation.x = -f; }
    else { g.position.set(7.2, yv + r, z0 - r - (s - yv - ob)); g.rotation.x = -Math.PI / 2; }
  }
  let posazeno = false;
  function hybej(dt, t) {
    let hybe = false;
    for (const n in poh) {
      const p = poh[n]; if (p.k === p.c || (n === "auto" && poh.vrata.k < .97)) continue;
      const kr = reduceMotion ? 1 : dt / p.s; p.k = p.k < p.c ? Math.min(p.c, p.k + kr) : Math.max(p.c, p.k - kr); hybe = true;
    }
    const e = (n) => hladce(0, 1, poh[n].k);
    if (hybe) {
      dVchod.rotation.y = -1.7 * e("vchod"); dTeras.position.x = dTeras.userData.z.x - 1.08 * e("teras"); dVrata.forEach((g, i) => lamela(g, i, e("vrata")));
      dLoznice.rotation.y = -1.6 * e("d_loznice"); dPracovna.rotation.y = 1.6 * e("d_pracovna"); // otvírají se do pokojů
      { const q = e("strecha"); dVrsek.forEach((g) => { g.visible = q < .999; g.position.set(0, q * 3.5, -q * q * 26); g.rotation.x = -q * .25; }); }
      const q = poh.posta.k; dDvirka.rotation.x = 1.75 * hladce(0, .55, q); dDopis.position.z = dDopis.userData.z.z + .15 * hladce(.4, .95, q); dVlajka.rotation.x = -1.57 * hladce(.5, 1, q);
      if (autoG) { const a = e("auto"); autoG.position.z = 7.4 - 7.45 * a; autoG.position.y = .07 - .015 * a; autoG.rotation.y = -Math.PI / 2 + .04 * (1 - a); autoG.position.x = 7.25 - .03 * a; for (const k of autoKola) k.rotation.z = (7.4 - autoG.position.z) / k.position.y; }
      const kl = poh.klobouk.k; klobouk.position.y = 1.68 + Math.sin(kl * Math.PI) * .55; klobouk.rotation.y = kl * 6.283; if (kl === 1) poh.klobouk.k = poh.klobouk.c = 0;
    }
    // houpačka: po zhoupnutí se uklidní, ve větru se jen kývá
    houp.t += dt; houp.amp *= Math.exp(-dt * .22); dHoup.rotation.x = reduceMotion ? 0 : Math.sin(houp.t * 2.25) * houp.amp + Math.sin(t * 1.3) * .035 * A.vitr;
    if (houp.amp > .03 && !reduceMotion) hybe = true;
    // sekačka, rybky, motýli
    if (sekJede && A.dest < .1 && A.snih < .2) { sekV = tlum(sekV, 1, 3, dt); } else sekV = tlum(sekV, 0, 3, dt);
    if (!reduceMotion || !posazeno) { posazeno = true; sekU = (sekU + dt * .018 * sekV) % 1; sekTrasa.getPointAt(sekU, v3); dSekacka.position.set(v3.x, vyska(v3.x, v3.z) + .02, v3.z); sekTrasa.getTangentAt(sekU, v3); dSekacka.rotation.y = Math.atan2(-v3.z, v3.x); }
    rybLek = Math.max(0, rybLek - dt * .5); rybT += reduceMotion ? 0 : dt * (.35 + 1.6 * rybLek); rybky.visible = A.snih < .7;
    for (let i = 0; i < RYB; i++) { const w = (.42 + i * .05) * (i % 3 === 2 ? -1 : 1), u = rybT * w + i * 2.4, r = .28 + .4 * (i / RYB) + .1 * Math.sin(rybT * .5 + i * 3), x = JEZ.x - .1 + Math.cos(u) * JEZ.a * r, z = JEZ.z + Math.sin(u) * JEZ.b * r, sm0 = Math.sign(w); mat4.compose(v3.set(x, -.225 - .02 * Math.sin(rybT * .8 + i * 2), z), q4.setFromEuler(e3.set(0, Math.atan2(-Math.cos(u) * JEZ.b * sm0, -Math.sin(u) * JEZ.a * sm0), 0)), s3.setScalar(.82 + .12 * (i % 3))); rybky.setMatrixAt(i, mat4); } rybky.instanceMatrix.needsUpdate = true;
    motyli.visible = svitTed < .3 && A.dest < .1 && A.snih < .1 && !reduceMotion;
    if (motyli.visible) { motM.forEach(([x, z], i) => { const u = t * (.5 + i * .04) + i * 4; mat4.compose(v3.set(x + Math.sin(u) * 1.1 + Math.sin(u * 2.7) * .3, .85 + Math.sin(u * 1.9 + i) * .28 + Math.sin(t * 6 + i) * .05, z + Math.cos(u * .8) * .6), q4.setFromEuler(e3.set(0, u * 1.2, 0)), s3.set(1, .4 + Math.sin(t * 22 + i * 2) * 1.5, 1)); motyli.setMatrixAt(i, mat4); }); motyli.instanceMatrix.needsUpdate = true; }
    USv.sila.value = hladce(.6, 1, svitTed) * (1 - A.dest) * (1 - A.snezeni) * (1 - A.snih) * (A.blesk > .2 ? 0 : 1); svetlusky.visible = USv.sila.value > .02;
    uVlna.value.z = vlnT += dt;
    ptT += dt; ptaci.visible = ptT < 8 && !reduceMotion;
    if (ptaci.visible) {
      ptD.forEach(([a, b, c, d], i) => {
        const u = Math.max(0, ptT - a * .5), v = 4.2 + b * 1.8;
        mat4.compose(v3.set(-9.6 + (c - .5) * 3 + u * v * (.55 + .25 * d), 5.2 + (d - .5) * 2.4 + u * (1.5 - b * .4) + Math.sin(u * 2 + i) * .2, -3.4 + (b - .5) * 3 + u * v * (.1 + .6 * (a - .6)) + Math.sin(u * .8 + i) * .4), q4.setFromEuler(e3.set(0, 1.35 - .6 * (a - .6), 0)), s3.set(.8, Math.sin(ptT * (15 + d * 4) + i * 2) * 1.5, .8)); ptaci.setMatrixAt(i, mat4);
      });
      ptaci.instanceMatrix.needsUpdate = true;
    }
    const sk = hladce(.5, .95, A.snih); snehulak.visible = sk > .01; snehulak.scale.setScalar(Math.max(.001, sk));
    if (hybe) renderer.shadowMap.needsUpdate = true;
  }
  dVrata.forEach((g, i) => lamela(g, i, 0));
  function den(h) {
    let i = 0; while (i < DEN.length - 2 && DEN[i + 1].h <= h) i++;
    const a = DEN[i], b = DEN[i + 1], k = hladce(a.h, b.h, h);
    T.z.lerpColors(a.z, b.z, k); T.o.lerpColors(a.o, b.o, k); T.s.lerpColors(a.s, b.s, k); T.si = a.si + (b.si - a.si) * k; T.mi = a.mi + (b.mi - a.mi) * k; T.e = a.e + (b.e - a.e) * k;
  }
  return {
    scene, camera, ovladani, body, prekazky: () => (S.pohled === "pudorys" ? [] : zakryva), kamera, ladeni: { A, G, S, sl, poh, svetla, get hori() { return hori; } },
    pohled: () => POHLEDY[S.pohled],
    zem: (p) => vyska(p.x, p.z) + 1.1,
    prijd() { envKlic = ""; stinKlic = ""; nastavMeze("predek"); },
    // u = 0 (slabý stroj) až 1
    kvalita(u) { travaIm.count = Math.round(travaIm.instanceMatrix.count * [.2, .45, .8, 1, 1][Math.round(u * 4)]); dg.instanceCount = Math.round(nD * (.35 + .65 * u)); sg.setDrawRange(0, Math.round(nS * (.35 + .65 * u))); },
    update(dt, t) {
      if (S.bezi) { S.hod = (S.hod + dt * .85) % 24; cas.obnov?.(); }
      const c = POCASI[S.poc], h = S.hod;
      for (const k of ["mraky", "sero", "tma", "dest", "snezeni", "mlha", "vitr", "blesk"]) A[k] = tlum(A[k], c[k], k === "dest" || k === "snezeni" ? 1.6 : 1.3, dt);
      A.mokro = tlum(A.mokro, c.mokro, c.mokro > A.mokro ? .9 : .5, dt);
      A.snih = c.snih > A.snih ? Math.min(c.snih, A.snih + dt * .17) : Math.max(c.snih, A.snih - dt * .34);
      den(h);
      // zatažená obloha: barvy zešednou a ztmavnou
      const lum = T.o.r * .3 + T.o.g * .55 + T.o.b * .15, ln = T.z.r * .3 + T.z.g * .55 + T.z.b * .15;
      neb.U.hor.value.copy(T.o).lerp(seda.setRGB(lum * .9, lum * .96, lum * 1.05), A.sero).multiplyScalar(1 + (A.tma - 1) * .9);
      neb.U.zen.value.copy(T.z).lerp(seda.setRGB(lum * .42 + ln * .3, lum * .46 + ln * .32, lum * .52 + ln * .36), A.sero).multiplyScalar(A.tma);
      const noc = 1 - hladce(.02, .5, T.si), th = (h - 6) / 14 * Math.PI;
      sunD.set(Math.cos(th) * .92, Math.sin(th) * .8, .62 - .2 * Math.max(0, Math.sin(th))).normalize(); // v poledne skoro nad hlavou, ať má slunce i zahrada
      neb.U.sun.value.copy(sunD); neb.U.sunC.value.copy(T.s); neb.U.sila.value = T.si; neb.U.noc.value = noc; neb.U.mraky.value = A.mraky; neb.U.sero.value = A.sero; neb.U.mlha.value = hladce(.006, .04, A.mlha); neb.U.snih.value = A.snih; neb.U.t.value = t;
      scene.fog.color.copy(neb.U.hor.value); scene.fog.density = A.mlha;
      // slunce / měsíc
      if (T.si > .02) { sl.color.copy(T.s); sl.intensity = T.si * (1 - .93 * A.sero); sl.position.set(sunD.x, Math.max(.09, sunD.y), sunD.z); }
      else { sl.color.set("#8fa8e8"); sl.intensity = T.mi * (1 - .9 * A.sero); sl.position.set(-.5, .62, .55); }
      sl.position.multiplyScalar(48).add(sl.target.position);
      // blesky (při omezeném pohybu vypnuté)
      blesk = Math.max(0, blesk - dt * 4.2); bleskT += dt;
      if (A.blesk > .5 && !reduceMotion) { dalsi -= dt; if (dalsi < 0) { dalsi = 4 + Math.random() * 4.5; blesk = 1; bleskT = 0; novyBlesk(); } }
      bleskM.visible = bleskT < .22 && A.blesk > .3; neb.U.blesk.value = blesk * .55; hemi.intensity = blesk * 2.2 + .85 * (1 - noc) * (1 - A.sero); // odražené teplé světlo, ať stíny nejsou modré
      // večerní světla, i za bouřky
      const svit = mez(1 - hladce(.5, 2.1, T.si * (1 - .55 * A.sero)) + A.blesk * .35);
      svitTed = svit; hybej(dt, t);
      for (const k in jas) jas[k] = tlum(jas[k], svetla[k] === null ? svit : svetla[k] ? 1 : 0, reduceMotion ? 99 : 7, dt);
      const gar = Math.max(hladce(0, .5, poh.vrata.k), poh.strecha.k) * (.3 + .7 * svit), noci = Math.max(.12, svit); // noci: ve dne není záře skoro vidět
      G.uNoc.value = svit; G.uSvetla.value.set(jas.obyvak, jas.loznice, jas.predsin, gar); G.uPracovna.value = jas.pracovna; M.svit.emissiveIntensity = jas.venku * 5; M.svit_r.emissiveIntensity = jas.retez * 6; M.svit_s.emissiveIntensity = jas.sklenik * 5; M.sklo_s.emissiveIntensity = svit * .32; M.sklo.opacity = .42 - .22 * svit;
      lampM.opacity = jas.venku * svit * .34; lampZem.visible = lampM.opacity > .01; UVo.barva.value.copy(neb.U.hor.value).multiplyScalar(.9).addScalar(.06);
      for (const [s, k] of svetylka) { const j = noci * (zaObyvak.includes(s) ? jas.obyvak : zaLoznice.includes(s) ? jas.loznice : zaPracovna.includes(s) ? jas.pracovna : zaVenku.includes(s) ? jas.venku : zaPredsin.includes(s) ? jas.predsin * (.3 + .7 * poh.vchod.k) : zaRetez.includes(s) ? jas.retez : jas.sklenik); s.material.opacity = j * k; s.visible = j > .02; }
      // oheň: hoří za jasna a v mlze, déšť, bouřka a sníh ho uhasí
      const chce = ohenZap && !srazky() && A.dest < .25 && A.snezeni < .25; if (chce !== horel) { horel = chce; if (!chce) dymT = 0; }
      hori = tlum(hori, chce ? 1 : 0, chce ? 1.6 : 2.6, dt); dymT += dt;
      const mih = .8 + .2 * Math.sin(t * 11) * Math.sin(t * 7.3 + 1);
      UO.uCas.value = reduceMotion ? 2.4 : t; UO.sila.value = hori; plamen.visible = jiskry.visible = hori > .03;
      G.uLampy.value.set(jas.obyvak * svit * 8.3, jas.venku * noci * 1.9, jas.venku * noci * 3.2, hori * svit * 2.9 * mih); G.uLampy2.value.set(jas.retez * noci * 5, jas.sklenik * noci * 2, gar * svit * 5, jas.jezirko * svit * 1.7);
      ohen.forEach((s, i) => { s.visible = hori > .02; s.material.opacity = hori * (.12 + .5 * svit) * (.75 + .25 * Math.sin(t * (9 + i * 3) + i)); s.scale.set(.8, 1.0 + .18 * Math.sin(t * (8 + i * 2.3) + i * 2), 1); s.position.y = .7 + .05 * Math.sin(t * 6 + i); });
      dym.forEach((s, i) => { const u = dymT - i * .28, k = u / 3.4; s.visible = u > 0 && k < 1; if (!s.visible) return; s.position.set(-1.35 + Math.sin(i * 5) * .1 + k * k * A.vitr * 2.4, .6 + k * 2.2, 5.15 + Math.cos(i * 3) * .1); s.scale.setScalar(.35 + k * 1.5); s.material.opacity = .42 * (1 - k) * Math.min(1, k * 8); s.material.color.copy(neb.U.hor.value).multiplyScalar(.75); });
      if (autoM) { const j = jas.auto; autoM.svetlo.emissiveIntensity = j * 7; autoM.led.emissiveIntensity = j * 8; autoM.svetlo_z.emissiveIntensity = j * 2; autoSv.forEach((o) => { o.visible = j > .02; if (o.isSprite) o.material.opacity = j * .8 * (.35 + .65 * svit); else o.material.uniforms.sila.value = j * svit * (.16 + .3 * Math.max(A.dest, hladce(.01, .03, A.mlha))); }); }
      // počasí
      G.uCas.value = reduceMotion ? 0 : t; G.uVitr.value = A.vitr; G.uMokro.value = A.mokro; G.uSnih.value = A.snih; G.uDest.value = A.dest;
      UD.sila.value = A.dest; US.sila.value = A.snezeni; dest.visible = cakance.visible = A.dest > .02; snezeni.visible = A.snezeni > .02;
      UD.barva.value.copy(neb.U.hor.value).multiplyScalar(1.25).addScalar(.05); UD.px.value = USv.px.value = renderer.domElement.height * 1.9;
      rampouchy(A.snih);
      const kk = Math.max(A.snih, svit * .7) * .3;
      kour.forEach((s, i) => { const k = (t * .13 + i / kN) % 1; s.visible = kk > .02 && poh.strecha.k < .05; s.position.set(2.9 + k * k * A.vitr * 5 + Math.sin(i * 7 + k * 5) * .15, 6.75 + k * 3.4, -1.1 + Math.sin(i * 3 + k * 4) * .2); s.scale.setScalar(.5 + k * 2.4); s.material.opacity = kk * (1 - k) * Math.min(1, k * 8); s.material.color.copy(neb.U.hor.value).multiplyScalar(.9); });
      // stíny se překreslí, jen když se pohne slunce
      const sk = `${(snehulak.scale.x * 5).toFixed(0)} ${sl.position.x.toFixed(1)} ${sl.position.y.toFixed(1)} ${sl.position.z.toFixed(1)}`;
      if (sk !== stinKlic) { stinKlic = sk; renderer.shadowMap.needsUpdate = true; }
      renderer.toneMappingExposure = T.e; scene.environmentIntensity = .74 + .6 * svit;
      env(`${(Math.round(h * 5) / 5).toFixed(1)} ${A.sero.toFixed(1)} ${A.tma.toFixed(1)} ${A.mlha.toFixed(2)} ${A.snih.toFixed(1)}`, performance.now());
    },
  };
}
