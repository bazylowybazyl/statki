// Piksel materiału okrętu policzony w Node z prawdziwego WGSL (bez karty): kadłub, belki, maszyny, szyby. three buduje shader i uniformy
// na atrapie urządzenia, a `wgslPiksel.mjs` wykonuje kod w jednym punkcie. Osie widoku = osie sceny (kamera bez obrotu, w początku sceny).
//   const S = await scenaKadluba({ slonce: [0, 1, 0] });
//   const m = S.material(materiałThree);   m([x, y, z], [nx, ny, nz]) → [r, g, b]
//   S.grid — siatka świateł gry: S.swiatla([[x, y, z, zasięg, r, g, b], …]) ustawia światła klatki
import * as THREE from 'three/webgpu';
import { atrapaGpu } from './atrapaGpu.mjs';
import { opisTekstury, probnikTekstury, tlumaczRysunek } from './wgslPiksel.mjs';
import { GridLighting, LightGrid } from '../../src/3d/fx/lightGrid.js';

export const GGX = {
  V_GGX_SmithCorrelated: (a, l, v) => { const q = a * a; return 0.5 / Math.max(l * Math.sqrt(q + (1 - q) * v * v) + v * Math.sqrt(q + (1 - q) * l * l), 1e-6); },
  D_GGX: (a, h) => { const q = a * a, d = 1 - h * h * (1 - q); return q / (d * d) / Math.PI; }
};
/** Próbnik tekstury 3D RGBA8 (trójliniowo, brzeg przycięty) zgodny z `textureSampleLevel`. */
export function probnik3D(t, G) {
  const { data: d, width: w, height: h, depth: g } = t.image, przytnij = (i, n) => (i < 0 ? 0 : i >= n ? n - 1 : i);
  return { lod(u, v, q) {
    const x = u * w - 0.5, y = v * h - 0.5, z = q * g - 0.5, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = x - i, b = y - j, c = z - k;
    G[0] = G[1] = G[2] = G[3] = 0;
    for (let n = 0; n < 8; n++) {
      const W = (n & 1 ? a : 1 - a) * (n & 2 ? b : 1 - b) * (n & 4 ? c : 1 - c), o = 4 * ((przytnij(k + (n >> 2), g) * h + przytnij(j + (n >> 1 & 1), h)) * w + przytnij(i + (n & 1), w));
      for (let e = 0; e < 4; e++) G[e] += W * d[o + e] / 255;
    }
  } };
}

export async function scenaKadluba({ slonce = [0, 1, 0], barwa = 0xffffff, moc = 1.45, tekstury = null, probkaCienia = null } = {}) {
  const A = atrapaGpu(), renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }), grid = new LightGrid();
  renderer.lighting = new GridLighting(grid);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  await renderer.init();
  const B = renderer.backend, rysuj = B.draw, scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(50, 1, 1, 1e6), sun = new THREE.DirectionalLight(barwa, moc);
  let ostatni = null;
  B.draw = function (o, i) { ostatni = o; return rysuj.call(this, o, i); };
  sun.castShadow = true; sun.position.set(...slonce); scena.add(sun);      // światło Słońca gry poznaje się po mapie cienia (renderer testu jej nie rysuje)
  // Opcjonalny wynik odczytu mapy. Three używa wtedy swojej zwykłej ścieżki odbioru cienia.
  if (probkaCienia) { renderer.shadowMap.enabled = true; sun.shadow.shadowNode = probkaCienia; }
  const swiatla = (lista) => { grid.begin(0, 0); for (const s of lista) grid.add(...s); grid.build(-6000, -6000, 6000, 6000); };
  swiatla([]);
  /** Funkcja piksela materiału; każde wywołanie liczy uniformy klatki od nowa. */
  function material(mat, geometria = new THREE.PlaneGeometry(2, 2)) {
    const siatkaM = new THREE.Mesh(geometria, mat);
    siatkaM.receiveShadow = !!probkaCienia;
    siatkaM.frustumCulled = false;
    let P = null, O = null;
    const zlacz = (ro) => {
      P = tlumaczRysunek(ro.getNodeBuilderState().fragmentShader, { galezie: true, funkcje: GGX });
      const G = new Float64Array(4);
      O = { g: G, uniformy: {}, bufory: { fxGridIndex: grid.index, fxGridLights: grid.lights }, tekstury: {} };
      for (const g of ro.getBindings()) for (const b of g.bindings) {
        if (b.uniforms) for (const x of b.uniforms) Object.defineProperty(O.uniformy, x.name, { get: () => x.getValue(), enumerable: true, configurable: true });
        else if (b.isSampledTexture) {
          // moduł może podmienić teksturę w gotowym programie: próbnik bierze tę, którą wiązanie ma teraz
          const zrob = (t) => tekstury?.(t, G) ?? (t.isData3DTexture ? probnik3D(t, G) : t.isDataTexture && t.image?.data ? probnikTekstury(opisTekstury(t), G) : { load() { G.fill(0); }, lod() { G.fill(0); }, grad() { G.fill(0); } });
          let t = null, p = null;
          Object.defineProperty(O.tekstury, b.name, { get: () => { if (b.texture !== t) { t = b.texture; p = zrob(t); } return p; }, enumerable: true, configurable: true });
        }
      }
    };
    return (punkt, normalna) => {
      scena.add(siatkaM); ostatni = null;
      renderer.render(scena, kamera);
      scena.remove(siatkaM);
      if (!P) zlacz(ostatni);
      const I = new Float64Array(P.rozmiarWe), W = new Float64Array(P.rozmiarWy), zera = new Float64Array(P.pochodne), l = Math.hypot(...normalna);
      for (const w of P.wejscia) for (let i = 0; i < w.n; i++) {
        const n = w.nazwa;
        if (/positionViewDirection/i.test(n)) I[w.od + i] = -punkt[i];
        else if (/positionView|WidokCiala/i.test(n)) I[w.od + i] = punkt[i];
        else if (/normal|vFtN/i.test(n)) I[w.od + i] = normalna[i] / l;
        else if (material.wejscia?.[n]) I[w.od + i] = material.wejscia[n][i] ?? 0;
        else if (w.wbudowane === 'front_facing') I[w.od] = 1;
      }
      P.f(I, O, W, { v: new Float64Array(P.pochodne), dx: zera, dy: zera });
      return [W[0], W[1], W[2]];
    };
  }
  return { renderer, grid, swiatla, material, sun, A };
}
export const luminancja = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
