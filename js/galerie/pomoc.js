// Společné pomůcky scén 3D galerie: načtení modelu (Blender → GLB/Draco) a zapečené stíny v záhybech (AO ve vrcholech)
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

let loader;
export function nactiModel(soubor) {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setDRACOLoader(new DRACOLoader().setDecoderPath("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/"));
  }
  return loader.loadAsync(new URL(`../../assets/3d/${soubor}`, import.meta.url).href).then((g) => {
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const c = o.geometry.getAttribute("color");
      if (c) { o.geometry.setAttribute("aAo", c); o.geometry.deleteAttribute("color"); }
    });
    return g.scene;
  });
}

// materiál čte AO z vrcholů (atribut aAo); extra(shader) = další úpravy (sníh, mokro), klic je odliší v mezipaměti shaderů
export function sAO(m, sila = 1, extra, klic = "", uAo = { value: 1 }) {
  m.vertexColors = false;
  m.onBeforeCompile = (s) => {
    s.uniforms.uAo = uAo;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aAo; varying float vAo;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAo = aAo;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vAo; uniform float uAo;").replace("#include <aomap_fragment>", `
      float aoV = mix(1.0, vAo, ${sila.toFixed(2)} * uAo);
      reflectedLight.indirectDiffuse *= aoV; reflectedLight.directDiffuse *= mix(1.0, aoV, .35);
      #if defined( USE_CLEARCOAT )
        clearcoatSpecularIndirect *= aoV;
      #endif
      #if defined( USE_ENVMAP ) && defined( STANDARD )
        reflectedLight.indirectSpecular *= computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), aoV, material.roughness );
      #endif`);
    extra?.(s);
  };
  m.customProgramCacheKey = () => `ao${sila}${klic}`;
  return m;
}

// Všechny díly modelu, které mají v tabulce obyčejný materiál, se spojí do jedné sítě: barva, hrubost a kovovost
// se uloží do vrcholů. Místo desítek vykreslení je jedno a shader se kompiluje jen jednou.
// tab(jmeno) → { color, roughness, metalness } nebo null (díl zůstane samostatný)
export function slouc(model, tab, patri = () => true) {
  const geo = [], pryc = [], c = new THREE.Color();
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    const t = o.isMesh && patri(o) && tab(o.material.name);
    if (!t) return;
    const s = o.geometry, g = new THREE.BufferGeometry(), n = s.attributes.position.count, ao = s.getAttribute("aAo");
    const kop = (a) => { const v = new Float32Array(n * 3); for (let i = 0; i < n; i++) { v[i * 3] = a.getX(i); v[i * 3 + 1] = a.getY(i); v[i * 3 + 2] = a.getZ(i); } return new THREE.BufferAttribute(v, 3); };
    g.setAttribute("position", kop(s.attributes.position)); g.setAttribute("normal", kop(s.attributes.normal));
    const A = new Float32Array(n), B = new Float32Array(n * 3), R = new Float32Array(n * 2);
    c.set(t.color);
    for (let i = 0; i < n; i++) { A[i] = ao ? ao.getX(i) : 1; c.toArray(B, i * 3); R[i * 2] = t.roughness ?? 1; R[i * 2 + 1] = t.metalness ?? 0; }
    g.setAttribute("aAo", new THREE.BufferAttribute(A, 1)); g.setAttribute("color", new THREE.BufferAttribute(B, 3)); g.setAttribute("aRm", new THREE.BufferAttribute(R, 2));
    g.setIndex(s.index ? new THREE.BufferAttribute(Uint32Array.from(s.index.array), 1) : Array.from({ length: n }, (_, i) => i));
    g.applyMatrix4(o.matrixWorld); geo.push(g); pryc.push(o);
  });
  pryc.forEach((o) => { o.removeFromParent(); o.geometry.dispose(); });
  return geo.length ? mergeGeometries(geo) : null;
}
// shader pro sloučenou síť: barva z vrcholů + hrubost a kovovost z aRm
export function zVrcholu(s) {
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aRm; varying vec2 vRm;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRm = aRm;");
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vRm;").replace("#include <roughnessmap_fragment>", "float roughnessFactor = vRm.x;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vRm.y;");
}

// Šum pro shadery: předpočítaná textura místo počítání v každém bodě obrazu (R = náhodné hodnoty, G+B = hotový fbm).
export const SUM = `
  uniform sampler2D uSum;
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float sm(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3.-2.*f); return texture2D(uSum, (i + f + .5) / 512.).r; }
  float fbm(vec2 p){ vec2 t = texture2D(uSum, p / 32.).gb; return t.x + t.y / 255.; }`;
let sumT;
export function sumTextura() {
  if (sumT) return sumT;
  const N = 512, d = new Uint8Array(N * N * 4), v = new Float32Array(N * N), b = new Float32Array(N * N), r = nahoda(1234);
  for (let i = 0; i < b.length; i++) b[i] = r();
  let amp = .5;
  for (let o = 0; o < 5; o++, amp *= .5) {          // 32 jednotek na stranu, každá oktáva 2× jemnější
    const k = 16 >> o, m = 32 << o;
    for (let y = 0; y < N; y++) {
      const j = Math.floor(y / k), a = y / k - j, g = a * a * (3 - 2 * a), y0 = ((j % m) * 211 + o * 37) % N * N, y1 = (((j + 1) % m) * 211 + o * 37) % N * N;
      for (let x = 0; x < N; x++) {
        const i = Math.floor(x / k), q = x / k - i, f = q * q * (3 - 2 * q), x0 = i % m, x1 = (i + 1) % m;
        v[y * N + x] += amp * ((b[y0 + x0] * (1 - f) + b[y0 + x1] * f) * (1 - g) + (b[y1 + x0] * (1 - f) + b[y1 + x1] * f) * g);
      }
    }
  }
  for (let i = 0; i < v.length; i++) { const h = v[i] * 255, c = Math.floor(h); d[i * 4] = b[i] * 255; d[i * 4 + 1] = c; d[i * 4 + 2] = (h - c) * 255; d[i * 4 + 3] = 255; }
  sumT = new THREE.DataTexture(d, N, N); sumT.wrapS = sumT.wrapT = THREE.RepeatWrapping; sumT.magFilter = THREE.LinearFilter; sumT.minFilter = THREE.LinearMipmapLinearFilter; sumT.generateMipmaps = true; sumT.needsUpdate = true;
  return sumT;
}
// nechá prohlížeč mezi kroky stavby scény vydechnout, ať se stránka nezasekne
export const dech = () => new Promise((r) => setTimeout(r, 0));

// měkká záře (světlomety, lampy)
export function zare(barva = "255,240,210") {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${barva},1)`); gr.addColorStop(.15, `rgba(${barva},.5)`); gr.addColorStop(.45, `rgba(${barva},.12)`); gr.addColorStop(1, `rgba(${barva},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// kužel světla před reflektorem (světlo v prachu nebo dešti)
export function kuzel(delka, r) {
  const g = new THREE.ConeGeometry(r, delka, 40, 1, true); g.translate(0, -delka / 2, 0); g.rotateZ(Math.PI / 2);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { sila: { value: 0 }, L: { value: delka } },
    vertexShader: "varying float vx; varying vec3 n, e; void main(){ vx = position.x; vec4 p = modelViewMatrix * vec4(position,1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
    fragmentShader: "varying float vx; varying vec3 n, e; uniform float sila, L; void main(){ float k = 1. - clamp(vx / L, 0., 1.); float f = pow(abs(dot(normalize(n), normalize(e))), 1.6); gl_FragColor = vec4(1., .93, .78, 1.) * k * k * f * sila; }",
  }));
}

export const tlum = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const mez = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const hladce = (a, b, x) => { const t = mez((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function nahoda(s) { return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
