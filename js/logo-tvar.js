// Tvar písmen loga pro 3D (hlavička js/logo3d.js, vstupní klávesa js/brana3d.js).
import * as THREE from "three";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";

// Obrys je obkreslený z obrázku a trochu se vlní – ve 3D by to dělalo fleky na bocích,
// proto se rozdělí na stejně dlouhé kousky a lehce vyhladí.
export function outlines(d) {
  const svg = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`);
  return svg.paths[0].subPaths.map(smooth);
}
function smooth(curve) {
  const n = Math.round(curve.getLength() / 0.7);
  let pts = curve.getSpacedPoints(n);
  if (pts[0].distanceTo(pts[pts.length - 1]) < 0.2) pts.pop();
  const L = pts.length;
  for (let k = 0; k < 3; k++) {
    pts = pts.map((p, i) => {
      const a = pts[(i + L - 1) % L], b = pts[(i + 1) % L];
      return new THREE.Vector2(p.x * 0.5 + (a.x + b.x) * 0.25, p.y * 0.5 + (a.y + b.y) * 0.25);
    });
  }
  // SVG má osu y dolů → převrátit a vycentrovat (viewBox 114,3 × 74,5)
  return pts.map((p) => new THREE.Vector2(p.x - 57.15, 37.25 - p.y));
}
