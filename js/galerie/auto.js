// Terénní auto: barvy laku, světla, jízda a rozložení na díly. Model z Blenderu (assets/3d/auto.glb).
import * as THREE from "three";
import { nactiModel, sAO, zare, kuzel, tlum, hladce, nahoda } from "./pomoc.js?v=3";
// překlad textů (js/jazyk.js); vlastní jména, protože L a T jsou ve scénách i běžné proměnné
const jT = (cs, en) => window.T(cs, en), jL = (cs, en) => window.L(cs, en);

const BARVY = [["pisek", jL("Písková", "Sand"), "#b99a6b"], ["modra", jL("Modrá", "Blue"), "#2f5f8f"], ["zelena", jL("Zelená", "Green"), "#4a5d43"], ["cervena", jL("Červená", "Red"), "#a4301f"], ["bila", jL("Bílá", "White"), "#dcdcd6"]];

// materiály podle jmen z Blenderu
export function materialyAuta(uAo, extra = null, klic = "") {
  const P = (o) => sAO(o.clearcoat ? new THREE.MeshPhysicalMaterial(o) : new THREE.MeshStandardMaterial(o), 1, extra, klic, uAo);
  return {
    lak: P({ color: "#b99a6b", roughness: .42, clearcoat: 1, clearcoatRoughness: .06 }),
    lak2: P({ color: "#e9e6de", roughness: .4, clearcoat: 1, clearcoatRoughness: .08 }),
    plast: P({ color: "#1f2023", roughness: .62 }),
    guma: P({ color: "#121212", roughness: .88 }),
    ocel: P({ color: "#5d6064", roughness: .42, metalness: .9 }),
    lesk: P({ color: "#c9ccd0", roughness: .16, metalness: 1 }),
    disk: P({ color: "#e4e1d8", roughness: .28 }),
    ram: P({ color: "#3a3d42", roughness: .5, metalness: .4 }),
    odlitek: P({ color: "#8d9094", roughness: .5, metalness: .75 }),
    pruzina: P({ color: "#e0912c", roughness: .3 }),
    oranz_kov: P({ color: "#b5391d", roughness: .3 }),
    kuze: P({ color: "#7a4a2a", roughness: .5 }),
    sev: P({ color: "#5a3520", roughness: .7 }),
    interier: P({ color: "#26272a", roughness: .75 }),
    latka: P({ color: "#8a5a34", roughness: .95 }),
    drevo_box: P({ color: "#7b7766", roughness: .7 }),
    olive: P({ color: "#555a3a", roughness: .6 }),
    spz: P({ color: "#eceae4", roughness: .4 }),
    zrcadlo: P({ color: "#dfe6ea", roughness: .03, metalness: 1 }),
    displej: P({ color: "#05080c", roughness: .15, emissive: "#3f8ae0", emissiveIntensity: .35 }),
    sklo: new THREE.MeshStandardMaterial({ color: "#1b2328", roughness: .03, transparent: true, opacity: .42, envMapIntensity: 1.3, depthWrite: false }),
    svetlo_sklo: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: .05, transparent: true, opacity: .18, depthWrite: false }),
    svetlo: sAO(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: .14, metalness: .12, emissive: "#fff1d6", emissiveIntensity: 0, side: THREE.DoubleSide }), .3),
    led: sAO(new THREE.MeshStandardMaterial({ color: "#4b5157", roughness: .12, metalness: .25, emissive: "#fff2dc", emissiveIntensity: 0 }), .2),
    svetlo_z: sAO(new THREE.MeshStandardMaterial({ color: "#8f0f0c", roughness: .12, emissive: "#ff1a0a", emissiveIntensity: 0 }), .3),
    oranz: sAO(new THREE.MeshStandardMaterial({ color: "#e07a1c", roughness: .14, emissive: "#ff7a10", emissiveIntensity: 0 }), .3),
  };
}
export function oblec(model, M) {
  model.traverse((o) => {
    if (!o.isMesh) return;
    const m = M[o.material.name];
    if (!m) { console.warn("chybí materiál", o.material.name); return; }
    o.material = m; o.castShadow = o.receiveShadow = !m.transparent;
  });
}

export async function postav({ renderer, reduceMotion, mobil, stav }) {
  const model = await nactiModel("auto.glb?v=6");
  const scene = new THREE.Scene();

  // studio: velká měkká světla nad autem a po stranách (jen do odrazů)
  const st = new THREE.Scene(); st.background = new THREE.Color("#121317");
  const soft = (w, h, x, y, z, b, c = "#fff") => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(b), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); st.add(m); };
  soft(10, 2.6, 0, 7, 0.01, 10); soft(14, 1.3, 0, 3.1, 8, 9, "#fff3e2"); soft(14, .5, 0, 1.2, 8, 3, "#fff3e2"); soft(14, 1.0, 0, 3.0, -8, 10, "#dfeaff");
  soft(1.6, 5, 9, 2.6, 2.5, 8); soft(1.6, 5, -9, 2.6, -2.5, 10, "#cfe0ff"); soft(1.2, 4, 7, 2.5, 7, 9); soft(1.2, 4, -7, 2.5, -7, 9, "#e3ecff");
  const pod = new THREE.Mesh(new THREE.CircleGeometry(14, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#1a1b1e" })); pod.position.y = -.6; st.add(pod);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(st, .02).texture; pm.dispose();

  const key = new THREE.DirectionalLight("#fff", 1.6); key.position.set(3.5, 7, 4); key.castShadow = true;
  key.shadow.mapSize.setScalar(mobil ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 18 }); key.shadow.radius = 7; key.shadow.bias = -.0004; key.shadow.normalBias = .02;
  scene.add(key);

  // podlaha: pruh asfaltu, do stran mizí do tmy
  const U = { posun: { value: 0 }, jizda: { value: 0 }, uDily: { value: 0 } };
  const podl = new THREE.MeshStandardMaterial({ color: "#1b1c1f", roughness: .72, transparent: true });
  podl.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vW; uniform float posun, jizda, uDily;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float sm(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      vec2 q = vec2(mod(vW.x + posun, 400.), vW.z);
      float zr = sm(q * 60.) * .6 + sm(q * 23.) * .4;
      diffuseColor.rgb *= .85 + .28 * zr;
      diffuseColor.rgb *= mix(mix(.12, .6, uDily), 1., smoothstep(0., .8, length(max(abs(vW.xz) - vec2(1.62, .5), 0.))));
      // stín přímo pod koly, ať auto stojí na zemi
      vec2 kp = (abs(vW.xz) - vec2(1.27, .8 + .8 * uDily)) * vec2(2.7, 4.6);
      float kStin = (1. - .95 * exp(-dot(kp, kp))) * mix(mix(.35, .8, uDily), 1., smoothstep(0., .75, length(max(abs(vW.xz) - vec2(1.5, .55), 0.))));
      float car = smoothstep(.07, .055, abs(abs(vW.z) - 2.25)) * smoothstep(.0, .03, .26 - abs(fract(q.x / 4.) - .5));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62), car * jizda * (.55 + .45 * zr));
      float okr = 1. - smoothstep(1.2, mix(5.4, 7.5, jizda), length(vW.xz * vec2(mix(.85, .5, jizda), 1.)));`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = .5 + .35 * zr;")
      .replace("#include <opaque_fragment>", "outgoingLight *= kStin; diffuseColor.a = okr * okr;\n#include <opaque_fragment>");
  };
  const zem = new THREE.Mesh(new THREE.CircleGeometry(26, 64).rotateX(-Math.PI / 2), podl); zem.receiveShadow = true; zem.renderOrder = -1; scene.add(zem);

  const uAo = { value: 1 }, M = materialyAuta(uAo); oblec(model, M);
  const auto = new THREE.Group(); auto.add(model); scene.add(auto);
  const D = {}; model.children.forEach((o) => { D[o.name] = { o, p: o.position.clone() }; });
  // díly, které při jízdě péruje odpružení
  const odp = new Set(["strecha", "nosic", "naklad", "kapota", "dvere_l", "dvere_p", "okno_dvere_l", "okno_dvere_p", "skla", "sterace", "telo", "interier", "vyklop", "sklo_z", "svetla_z", "rezerva", "maska", "naraznik_p", "naraznik_z", "motor"]);
  // kam který díl odjede při rozložení (dopředu, nahoru, do strany) a kdy
  const R = {
    naklad: [0, 2.35, 0, 0], nosic: [0, 2.0, 0, .04], strecha: [0, 1.6, 0, .1], skla: [0, 1.02, 0, .16], sterace: [.4, 1.1, 0, .16], interier: [-.05, .95, 0, .3], telo: [0, .5, 0, .34],
    kapota: [.75, 1.2, 0, .08], motor: [1.7, .4, 0, .24], maska: [1.05, .6, 0, .14], naraznik_p: [1.35, .02, 0, .1],
    dvere_l: [0, .5, -1.2, .12], okno_dvere_l: [0, .5, -1.2, .12], dvere_p: [0, .5, 1.2, .12], okno_dvere_p: [0, .5, 1.2, .12],
    vyklop: [-1.1, .5, 0, .12], sklo_z: [-1.1, .5, 0, .12], rezerva: [-1.75, .5, 0, .06], svetla_z: [-.62, .5, 0, .16], naraznik_z: [-1.0, .02, 0, .1],
    ram: [0, .06, 0, .4], napravy: [0, 0, 0, .4], kolo_pl: [0, 0, -.8, .2], kolo_zl: [0, 0, -.8, .2], kolo_pp: [0, 0, .8, .2], kolo_zp: [0, 0, .8, .2],
  };

  // světla auta
  const zt = zare(), ztc = zare("255,60,40"), odlesky = [];
  const zarovka = (map, x, y, z, vel, k) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); s.position.set(x, y, z); s.scale.setScalar(vel); auto.add(s); odlesky.push([s, k]); };
  for (const z of [-.545, .545]) {
    zarovka(zt, 1.97, .925, z, 1.5, .9); zarovka(ztc, -2.0, .98, Math.sign(z) * .72, .9, .7);
    const k = kuzel(7, 1.5); k.position.set(1.95, .92, z); k.rotation.z = -.07; auto.add(k); odlesky.push([k, .34]);
  }
  for (let i = 0; i < 8; i++) zarovka(zt, .40, 1.96, -.42 + i * .12, .42, .55); // rampa na střeše
  zarovka(zt, .42, 1.96, 0, 2.2, .45);
  for (const z of [-.5, .5]) zarovka(zt, 2.1, .59, z, .7, .7);                  // mlhovky
  { const k = kuzel(6, 1.9); k.position.set(.4, 1.95, 0); k.rotation.z = -.1; auto.add(k); odlesky.push([k, .2]); }
  const refl = new THREE.SpotLight("#ffe9c4", 0, 14, .62, 1, 1.4); refl.position.set(2.0, .95, 0); refl.target.position.set(5, -.2, 0); auto.add(refl, refl.target);

  // prach za koly při jízdě
  const N = mobil ? 60 : 120, rn = nahoda(5), pg = new THREE.BufferGeometry();
  pg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3)); pg.setAttribute("f", new THREE.BufferAttribute(Float32Array.from({ length: N }, rn), 1));
  const UP = { t: { value: 0 }, sila: { value: 0 }, px: { value: 1 } };
  const prach = new THREE.Points(pg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: UP,
    vertexShader: `attribute float f; uniform float t, px; varying float a;
      float h(float n){ return fract(sin(n) * 43758.5453); }
      void main(){ float k = fract(t * (.55 + .35 * h(f * 91.)) + f * 7.); float s = h(f * 17.) > .5 ? 1. : -1.;
        vec3 p = vec3((h(f * 33.) > .5 ? -1.4 : 1.1) - k * (2.2 + 2.6 * h(f * 51.)), .06 + k * (.25 + .75 * h(f * 71.)), s * (.78 + (h(f * 13.) - .5) * .3 + k * .5 * (h(f * 23.) - .3)));
        a = (1. - k) * smoothstep(0., .12, k); vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = px * (.16 + .8 * k) / -m.z; }`,
    fragmentShader: "varying float a; uniform float sila; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.42, .38, .33), a * sila * .16 * smoothstep(1., 0., d)); }",
  })); prach.frustumCulled = false; scene.add(prach);

  const S = { barva: "pisek", svetla: false, jizda: false, dily: 0 }, A = { svetla: 0, jizda: 0, dily: 0, uhel: 0 };
  let stinKlic = "";
  const cilBarva = new THREE.Color(BARVY[0][2]);
  const camera = new THREE.PerspectiveCamera(30, 1.8, .1, 60);
  const ovl = {
    barva: { typ: "barvy", popis: jL("Barva laku", "Paint"), volby: BARVY, ted: () => S.barva, nastav: (v) => { S.barva = v; cilBarva.set(BARVY.find((b) => b[0] === v)[2]); } },
    svetla: { typ: "prepinac", popis: jL("Světla", "Lights"), ted: () => S.svetla, nastav: (v) => { S.svetla = v; } },
    jizda: { typ: "prepinac", popis: jL("Jízda", "Drive"), ted: () => S.jizda, nastav: (v) => { S.jizda = v; if (v) { S.dily = 0; ovl.dily.obnov?.(); } } },
    dily: { typ: "tah", popis: jL("Rozložit", "Take apart"), min: 0, max: 100, krok: 1, ted: () => Math.round(S.dily * 100), nastav: (v) => { S.dily = v / 100; if (v > 2 && S.jizda) { S.jizda = false; ovl.jizda.obnov?.(); } } },
  };
  return {
    scene, camera,
    kamera: { start: [.75, .17], el: [.04, 1.1], d: 8.6, cil: [0, .9, 0], sama: .16 },
    pohled: () => ({ d: 8.6 + A.dily * 5.2, cil: [A.dily * .15, .9 + A.dily * .95, 0] }),
    zem: () => .15,
    ovladani: Object.values(ovl),
    prijd() { renderer.toneMappingExposure = .95; stinKlic = ""; },
    update(dt, t) {
      A.svetla = tlum(A.svetla, S.svetla ? 1 : 0, 6, dt); A.jizda = tlum(A.jizda, S.jizda ? 1 : 0, 2.2, dt); A.dily = tlum(A.dily, S.dily, 5, dt);
      M.lak.color.lerp(cilBarva, 1 - Math.exp(-dt * 6));
      const j = reduceMotion ? 0 : A.jizda, v = j * 9;
      A.uhel += v / .42 * dt; U.posun.value = (U.posun.value + v * dt) % 400; U.jizda.value = A.jizda;
      // odpružení: karoserie se vlní, kola poskakují
      const hop = j * (Math.sin(t * 7.3) * .012 + Math.sin(t * 11.9 + 1) * .008), pitch = j * (Math.sin(t * 5.1) * .006 - .012), roll = j * Math.sin(t * 3.7) * .008;
      for (const [n, d] of Object.entries(D)) {
        const r = R[n] || [0, 0, 0, 0], k = hladce(r[3] * .6, r[3] * .6 + .6, A.dily);
        d.o.position.set(d.p.x + r[0] * k, d.p.y + r[1] * k, d.p.z + r[2] * k);
        if (n.startsWith("kolo")) { d.o.rotation.z = -A.uhel; d.o.position.y += j * Math.max(0, Math.sin(t * 13 + d.p.x * 5 + d.p.z * 3)) * .014; }
        else if (odp.has(n)) { d.o.position.y += hop + d.p.x * pitch - d.p.z * roll; d.o.position.x -= d.p.y * pitch; d.o.position.z += d.p.y * roll; d.o.rotation.set(roll, 0, pitch + (n === "kapota" ? k * .25 : 0)); }
      }
      // stíny se překreslí, jen když se díly hýbou
      const sk = j > .01 ? t : A.dily.toFixed(3); if (sk !== stinKlic) { stinKlic = sk; renderer.shadowMap.needsUpdate = true; }
      uAo.value = 1 - A.dily * .75; U.uDily.value = A.dily;
      const l = A.svetla, sv = l * (1 - A.dily);
      M.svetlo.emissiveIntensity = l * 9; M.led.emissiveIntensity = l * 9; M.svetlo_z.emissiveIntensity = l * 2.6; M.oranz.emissiveIntensity = l * .9; M.displej.emissiveIntensity = .35 + l * .8;
      for (const [o, k] of odlesky) { if (o.isSprite) o.material.opacity = sv * k; else o.material.uniforms.sila.value = sv * k; o.visible = sv > .01; }
      refl.intensity = sv * 160; key.intensity = 1.6 - l * 1.15; scene.environmentIntensity = 1 - l * .62;
      UP.t.value += dt * j; UP.sila.value = j; UP.px.value = renderer.domElement.height * 1.6; prach.visible = j > .01;
      stav(A.dily > .5 ? `${model.children.length} ${jT("dílů", "parts")}` : "");
    },
  };
}
