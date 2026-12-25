// KASKADY CIENIA SŁOŃCA W NODE (`src/3d/slonce/kaskadySlonca.js`): rysunek od Słońca na procesorze i prawdziwy WGSL kernela pakującego.
// Używają go testy i podgląd światła portu (`scripts/ring21-podglad-swiatla.mjs`).
import { srodowisko, tlumacz } from './wgslNaJs.mjs';

export const BOK_KASKAD = 1536;
const N = BOK_KASKAD;
/** Rysunek głębi od Słońca: największe położenie wzdłuż promienia w środku teksela, jak test głębi na karcie. */
function rysujGlebie(rob, okno) {
  const { rzuca, kolejka, S } = rob, G = new Float32Array(N * N), O = okno.osie, e = okno.e, zakres = S.zakres.value, w = [0, 0, 0], p = new Float64Array(9);
  const ile = rob.ileRysunkow;
  for (let k = 0; k < ile; k++) {
    const r = rzuca[kolejka[k]], g = r.zrodlo, M = r.siatka.matrixWorld.elements, P = g.attributes.position, I = g.index, od = g.drawRange.start, ix = Math.min(I ? I.count : P.count, od + g.drawRange.count);
    const egz = r.wlasna ? r.wlasna.instanceCount : 1, os = g.attributes.osadzenie, iA = g.attributes.iA, iB = g.attributes.iB, iD = g.attributes.iD, dw = g.attributes.dw0;
    for (let q = 0; q < egz; q++) {
      let c = 1, s = 0, tx = 0, ty = 0, tz = 0, sx = 1, sy = 1, sz = 1, kz = 1, pz = 0, spad = 0;
      const a = os || dw || iA;
      if (a) { tx = a.getX(q); ty = a.getY(q); tz = a.getZ(q); c = Math.cos(a.getW(q)); s = Math.sin(a.getW(q)); }
      if (iA) { sx = 2 * iB.getX(q); sy = 2 * iB.getY(q); sz = 2 * iB.getZ(q); kz = iD.getX(q); pz = iD.getY(q); spad = iD.getZ(q); }
      for (let t = od; t < ix; t += 3) {
        for (let j = 0; j < 3; j++) {
          const i = I ? I.getX(t + j) : t + j; let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
          if (iA) { const f = y + .5; x = x * sx * (1 + (kz - 1) * f) + pz * (f - .5); y *= sy; z = z * sz + x * spad; }
          const X = x * c - y * s + tx + M[12], Y = x * s + y * c + ty + M[13], Z = z + tz + M[14];
          p[3 * j] = (O[0] * X + O[1] * Y + O[2] * Z - okno.u0) / e; p[3 * j + 1] = (O[3] * X + O[4] * Y + O[5] * Z - okno.v0) / e; p[3 * j + 2] = (O[6] * X + O[7] * Y + O[8] * Z - okno.w0) / zakres + .5;
        }
        const x0 = Math.max(0, Math.ceil(Math.min(p[0], p[3], p[6]) - .5)), x1 = Math.min(N - 1, Math.floor(Math.max(p[0], p[3], p[6]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(p[1], p[4], p[7]) - .5)), y1 = Math.min(N - 1, Math.floor(Math.max(p[1], p[4], p[7]) - .5));
        if (x0 > x1 || y0 > y1) continue;
        const d = (p[3] - p[0]) * (p[7] - p[1]) - (p[6] - p[0]) * (p[4] - p[1]); if (Math.abs(d) < 1e-12) continue;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const u = x + .5, v = y + .5; w[1] = ((u - p[0]) * (p[7] - p[1]) - (p[6] - p[0]) * (v - p[1])) / d; w[2] = ((p[3] - p[0]) * (v - p[1]) - (u - p[0]) * (p[4] - p[1])) / d; w[0] = 1 - w[1] - w[2];
          if (w[0] < 0 || w[1] < 0 || w[2] < 0) continue;
          const z = Math.min(1, Math.max(1 / 65535, w[0] * p[2] + w[1] * p[5] + w[2] * p[8])), i = y * N + x; if (z > G[i]) G[i] = z;
        }
      }
    }
  }
  return G;
}
/** Kaskady `K` (`kaskadySlonca`) policzone na procesorze: harmonogram, rysunek i kernel jak na karcie. Zwraca bajty warstw i podaje je materiałom. */
export function kaskadyNaProcesorze(renderer, K, { oko, przod, odleglosc, L }, warstw = 5) {
  const rob = K.robocze, warstwy = Array.from({ length: warstw }, () => new Uint8Array(new SharedArrayBuffer(N * N * 4))), H = K.harmonogram; let G = null, f = null, O = null, nr = 0;
  const cel = { load: (x, y) => [G[(N - 1 - y) * N + x], 0, 0, 1] }, wyj = { store([x, y, l], v) { const o = 4 * (y * N + x); for (let k = 0; k < 4; k++) warstwy[l][o + k] = Math.round(Math.min(1, Math.max(0, v[k])) * 255); } };
  H.reset(); H.odNowa();
  for (let z = H.krok(oko, przod, odleglosc, L, 0); z; z = H.nastepna()) {
    if (z.faza === 'rysunek') { if (z.pierwszy) { z.rysunkow = rob.ileRysunkow = rob.zaloz(z.okno, z.poziom); G = rysujGlebie(rob, z.okno); } continue; }
    rob.S.wiersz.value = z.pas * N / 4;
    if (!f) {
      renderer.compute(rob.kernel, [0, 1, 1]);
      ({ kod: f, O } = srodowisko(renderer, rob.kernel, new Map([[rob.cel.texture, cel], [K.tekstura, wyj]])));
      f = tlumacz(f.replace(/textureStore\( (\w+), (\w+), ([\w.]+), (\w+) \);/g, 'textureStore( $1, vec3<u32>( $2, u32( $3 ) ), $4 );'));
    }
    for (let i = 0; i < N * N / 4; i++) f(i, O);
    H.zamknij(); nr++;
  }
  rob.podajUniformy();
  return { warstwy, okien: nr / 4 };
}
