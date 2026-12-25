// Dane liczbowe Ziemi dla reguł liczonych na procesorze (`tslCpu.mjs`): te same pliki i te same odczyty co na karcie.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BIAS, rozpakujRzezbe } from '../../../src/game/planeta21/rzezbaPomiaru.js';
import { GORY, rozpakujGory } from '../../../src/game/planeta21/goryPomiaru.js';
import { cechyZiemi, warstwyZiemi } from '../../../src/game/planeta21/ziemiaDane.js';
import { poleProwincji } from '../../../src/3d/ziemiaLot/regulyZiemi.js';
import { KTO, LINIE, OBIEKTY, polaPrzemyslu } from '../../../src/3d/ziemiaLot/przemysl.js';
import { SIATKA_SPLYWU, przeplywWOknie } from '../../../src/3d/planetaReguly/formy.js';
import { wlasna } from './tslCpu.mjs';

const K = 'public/assets/planety/solar/earth/', czytaj = p => { const b = gunzipSync(readFileSync(K + p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const zawin = (x, w) => ((x % w) + w) % w, przytnij = (y, h) => Math.min(h - 1, Math.max(0, y));

/** Odczyt dwuliniowy tablicy `ile` kanałów w punkcie uv, jak próbnik karty: długość zawinięta, szerokość przycięta. */
function liniowo(ile, { dane, w, h }, zamien) {
  return uv => wlasna(ile, (i, wy, u, v) => {
    const x = u[i] * w - 0.5, y = v[i] * h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0;
    const X0 = zawin(x0, w), X1 = zawin(x0 + 1, w), Y0 = przytnij(y0, h) * w, Y1 = przytnij(y0 + 1, h) * w;
    for (let k = 0; k < ile; k++) {
      const z = p => zamien(dane[ile * p + k], k);
      wy[k][i] = (z(Y0 + X0) * (1 - a) + z(Y0 + X1) * a) * (1 - b) + (z(Y1 + X0) * (1 - a) + z(Y1 + X1) * a) * b;
    }
  }, uv);
}

export function daneZiemiCpu(R = 6371000) {
  const { rzezba } = rozpakujRzezbe(czytaj('earth_rzezba.bin')), lot = warstwyZiemi(czytaj('earth_lot.bin')), splyw = new Uint8Array(czytaj('earth_splyw.bin')), P = polaPrzemyslu(), G = rozpakujGory(czytaj('earth_gory.bin')), wOknie = przeplywWOknie(splyw);
  const mipy = [rzezba];
  while (mipy.at(-1).w > 8) {
    const { wys, w, h } = mipy.at(-1), W = w >> 1, H = h >> 1, nowe = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) nowe[y * W + x] = (wys[2 * y * w + 2 * x] + wys[2 * y * w + 2 * x + 1] + wys[(2 * y + 1) * w + 2 * x] + wys[(2 * y + 1) * w + 2 * x + 1]) / 4;
    mipy.push({ wys: nowe, w: W, h: H });
  }
  const zPoziomu = (p, u, v) => { const { wys, w, h } = mipy[p], x = u * w - 0.5, y = v * h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0;
    const z = (i, j) => wys[przytnij(y0 + j, h) * w + zawin(x0 + i, w)]; return (z(0, 0) * (1 - a) + z(1, 0) * a) * (1 - b) + (z(0, 1) * (1 - a) + z(1, 1) * a) * b; };
  return { R,
    wezel: (x, y) => wlasna(1, (i, [o], X, Y) => { o[i] = rzezba.wys[przytnij(Y[i], rzezba.h) * rzezba.w + zawin(X[i], rzezba.w)] - BIAS; }, x, y),
    poziom: (uv, lod) => wlasna(1, (i, [o], u, v, l) => { const p = Math.min(mipy.length - 1, Math.max(0, l[i])), a = Math.floor(p), t = p - a; const z = zPoziomu(a, u[i], v[i]);
      o[i] = (t > 0 ? z * (1 - t) + zPoziomu(Math.min(a + 1, mipy.length - 1), u[i], v[i]) * t : z) - BIAS; }, uv, lod),
    // Ten sam hasz co na karcie (`daneRegul.js`): pcg3d na liczbach 32-bitowych.
    losowe: p => wlasna(4, (i, wy, X, Y, Z) => {
      let x = Math.imul(Math.trunc(X[i]), 1664525) + 1013904223 | 0, y = Math.imul(Math.trunc(Y[i]), 1664525) + 1013904223 | 0, z = Math.imul(Math.trunc(Z[i]), 1664525) + 1013904223 | 0;
      for (let k = 0; k < 2; k++) { x = x + Math.imul(y, z) | 0; y = y + Math.imul(z, x) | 0; z = z + Math.imul(x, y) | 0; if (!k) { x ^= x >>> 16; y ^= y >>> 16; z ^= z >>> 16; } }
      wy[0][i] = (x & 65535) / 65535; wy[1][i] = (y & 65535) / 65535; wy[2][i] = (z & 65535) / 65535; wy[3][i] = (x >>> 16) / 65535;
    }, p),
    kafliGor: G.wRzedzie,
    kafelGor: (x, y) => wlasna(4, (i, wy, X, Y) => { const k = 4 * (przytnij(Y[i], GORY.th) * GORY.tw + zawin(X[i], GORY.tw)); for (let c = 0; c < 4; c++) wy[c][i] = G.indeks[k + c]; }, x, y),
    gora: (x, y) => wlasna(1, (i, [o], X, Y) => { o[i] = G.atlas[Y[i] * G.aw + X[i]]; }, x, y),
    cechy: liniowo(4, cechyZiemi(lot), v => v / 255), prowincje: liniowo(4, poleProwincji(), v => v / 255),
    splyw: (x, y) => wlasna(4, (i, wy, X, Y) => { const { w, h } = SIATKA_SPLYWU, k = przytnij(Y[i], h) * w + zawin(X[i], w); for (let c = 0; c < 3; c++) wy[c][i] = splyw[c * w * h + k]; wy[3][i] = wOknie[k]; }, x, y),
    linie: (x, y) => wlasna(4, (i, wy, X, Y) => { const k = 4 * (przytnij(Y[i], LINIE.h) * LINIE.w + zawin(X[i], LINIE.w)); for (let c = 0; c < 4; c++) wy[c][i] = P.linie[k + c]; }, x, y),
    kto: uv => wlasna(4, (i, wy, u, v) => { const k = 4 * (przytnij(Math.floor(v[i] * KTO.h), KTO.h) * KTO.w + zawin(Math.floor(u[i] * KTO.w), KTO.w)); for (let c = 0; c < 4; c++) wy[c][i] = P.kto[k + c]; }, uv),
    obiekt: (wiersz, nr) => wlasna(4, (i, wy, n) => { const k = 4 * (wiersz * OBIEKTY.w + Math.max(0, n[i] | 0)); for (let c = 0; c < 4; c++) wy[c][i] = P.obiekty[k + c]; }, nr) };
}
