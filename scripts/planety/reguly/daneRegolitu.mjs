// Dane planet skalistych dla reguł liczonych na procesorze (`tslCpu.mjs`): te same pliki i te same odczyty co na karcie.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CIALA_LOTU } from '../../../src/game/planeta21/uklad.js';
import { NACHYLENIE, poleRegolitu } from '../../../src/game/planeta21/regolit.js';
import { PROFIL_WENUS } from '../../../src/game/planeta21/profilWenus.js';
import { PROFIL_MARSA } from '../../../src/game/planeta21/profilMarsa.js';
import { PROFIL_LUNY, PROFIL_MERKUREGO } from '../../../src/game/planeta21/profileRegolitu.js';
import { BIAS, rozpakujRzezbe } from '../../../src/game/planeta21/rzezbaPomiaru.js';
import { czytajCechyMarsa, polaMarsa, pomiaryMarsa } from '../../../src/3d/marsLot/daneMarsa.js';
import { SIATKI } from '../../../src/3d/planetaReguly/siecObiektow.js';
import * as T from './tslCpu.mjs';
import { wlasna } from './tslCpu.mjs';

const S = 'public/assets/planety/solar/', zawin = (x, w) => ((x % w) + w) % w, przytnij = (y, h) => Math.min(h - 1, Math.max(0, y));
const czytaj = p => { const b = gunzipSync(readFileSync(S + p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
export const CIALA = {
  mars: { lot: 'mars/mars_lot.bin', rzezba: 'mars/mars_rzezba.bin', profil: PROFIL_MARSA, cialo: CIALA_LOTU.mars, pola: polaMarsa, reguly: async () => (await import('../../../src/3d/marsLot/regulyMarsa.js')).regulyMarsa },
  wenus: { lot: 'venus/venus_lot.bin', profil: PROFIL_WENUS, cialo: CIALA_LOTU.venus, pola: async () => (await import('../../../src/3d/wenusLot/daneWenus.js')).polaWenus(), reguly: async () => (await import('../../../src/3d/wenusLot/regulyWenus.js')).regulyWenus },
  merkury: { lot: 'mercury/mercury_lot.bin', cechy: 'mercury/mercury_cechy.bin', profil: PROFIL_MERKUREGO, cialo: CIALA_LOTU.mercury, pola: async () => (await import('../../../src/3d/regolitLot/daneMerkurego.js')).polaMerkurego(), reguly: async () => (await import('../../../src/3d/regolitLot/regulyMerkurego.js')).regulyMerkurego },
  luna: { lot: 'moons/luna_lot.bin', cechy: 'moons/luna_cechy.bin', profil: PROFIL_LUNY, cialo: CIALA_LOTU.luna, pola: async () => (await import('../../../src/3d/regolitLot/daneLuny.js')).polaLuny(), reguly: async () => (await import('../../../src/3d/regolitLot/regulyLuny.js')).regulyLuny }
};
export function poleCiala(nazwa) {
  const c = CIALA[nazwa], lot = czytaj(c.lot);
  if (nazwa !== 'mars') return poleRegolitu(lot, c.cialo, c.profil);
  const drobny = czytaj(c.rzezba), { noise, cechy, rzezba: mala } = pomiaryMarsa(lot, drobny);
  return { rzezba: rozpakujRzezbe(drobny).rzezba, mala, noise, cechy };
}

/** Odczyt dwuliniowy: długość zawinięta, szerokość przycięta. `z(p, k)` wartość kanału k w komórce p. */
const liniowo = (ile, w, h, z) => uv => wlasna(ile, (i, wy, u, v) => {
  const x = u[i] * w - 0.5, y = v[i] * h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0, X0 = zawin(x0, w), X1 = zawin(x0 + 1, w), Y0 = przytnij(y0, h) * w, Y1 = przytnij(y0 + 1, h) * w;
  for (let k = 0; k < ile; k++) wy[k][i] = (z(Y0 + X0, k) * (1 - a) + z(Y0 + X1, k) * a) * (1 - b) + (z(Y1 + X0, k) * (1 - a) + z(Y1 + X1, k) * a) * b;
}, uv);

/** Tablice ciała, liczone raz w wątku głównym: wątki podglądu dostają je bez kopiowania. */
export async function tabliceRegolitu(nazwa) {
  const C = CIALA[nazwa], { rzezba, mala, cechy, stoki, noise } = poleCiala(nazwa), wspolna = t => { const w = new t.constructor(new SharedArrayBuffer(t.byteLength)); w.set(t); return w; }, mipy = [rzezba], P = await C.pola();
  for (const k of ['ktoTrasy', 'ktoObiekt']) P[k] = wspolna(P[k]);
  let drugiPoziom;
  while (mipy.at(-1).w > 8) {
    const { wys, w, h } = mipy.at(-1), W = w >> 1, H = h >> 1, nowe = new Float32Array(new SharedArrayBuffer(4 * W * H));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) nowe[y * W + x] = (wys[2 * y * w + 2 * x] + wys[2 * y * w + 2 * x + 1] + wys[(2 * y + 1) * w + 2 * x] + wys[(2 * y + 1) * w + 2 * x + 1]) / 4;
    const kolejny = { wys: nowe, w: W, h: H };
    // Na karcie od poziomu 2 w górę działa sam mały pomiar. Poniżej 2 filtr miesza jeszcze w pełnym.
    if (mala && mipy.length === 2) {
      drugiPoziom = kolejny;
      mipy.push({ ...mala, wys: wspolna(mala.wys) });
    } else mipy.push(kolejny);
  }
  return { mipy, drugiPoziom, stoki, noise, cechy: cechy ? wspolna(cechy) : C.cechy && wspolna(new Uint8Array(czytaj(C.cechy))), P };
}

export async function daneRegolituCpu(nazwa, tablice = null) {
  const C = CIALA[nazwa], { mipy, drugiPoziom, stoki, noise, cechy, P } = tablice ?? await tabliceRegolitu(nazwa), rzezba = mipy[0];
  const zPoziomu = (p, u, v, pelny = false) => { const { wys, w, h } = pelny && drugiPoziom && p === 2 ? drugiPoziom : mipy[p], x = u * w - 0.5, y = v * h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0, z = (i, j) => wys[przytnij(y0 + j, h) * w + zawin(x0 + i, w)];
    return (z(0, 0) * (1 - a) + z(1, 0) * a) * (1 - b) + (z(0, 1) * (1 - a) + z(1, 1) * a) * b; };
  const kto = (dane, { w, h, ile }) => (x, y, nr) => wlasna(1, (i, [o], X, Y, K) => { const k = 2 * (ile * (przytnij(Y[i], h) * w + zawin(X[i], w)) + K[i]); o[i] = dane[k] + 256 * dane[k + 1]; }, x, y, nr);
  const tablica = ({ dane, w, rzedow = 1 }) => (wiersz, nr) => wlasna(4, (i, wy, n) => { const k = 4 * (wiersz * rzedow * w + Math.max(0, Math.round(n[i]))); for (let c = 0; c < 4; c++) wy[c][i] = dane[k + c]; }, nr);
  return { R: C.cialo.R, profil: C.profil, siatki: SIATKI[nazwa], ileMlodych: P.mlode?.w,
    wezel: (x, y) => wlasna(1, (i, [o], X, Y) => { o[i] = rzezba.wys[przytnij(Y[i], rzezba.h) * rzezba.w + zawin(X[i], rzezba.w)] - BIAS; }, x, y),
    poziom: (uv, lod) => wlasna(1, (i, [o], u, v, l) => { const p = Math.min(mipy.length - 1, Math.max(0, l[i])), a = Math.floor(p), r = p - a, z = zPoziomu(a, u[i], v[i]); o[i] = (r > 0 ? z * (1 - r) + zPoziomu(Math.min(a + 1, mipy.length - 1), u[i], v[i], p < 2) * r : z) - BIAS; }, uv, lod),
    // Hasz pcg3d jak na karcie (`daneRegul.js`).
    losowe: p => wlasna(4, (i, wy, X, Y, Z) => {
      let x = Math.imul(Math.trunc(X[i]), 1664525) + 1013904223 | 0, y = Math.imul(Math.trunc(Y[i]), 1664525) + 1013904223 | 0, z = Math.imul(Math.trunc(Z[i]), 1664525) + 1013904223 | 0;
      for (let k = 0; k < 2; k++) { x = x + Math.imul(y, z) | 0; y = y + Math.imul(z, x) | 0; z = z + Math.imul(x, y) | 0; if (!k) { x ^= x >>> 16; y ^= y >>> 16; z ^= z >>> 16; } }
      wy[0][i] = (x & 65535) / 65535; wy[1][i] = (y & 65535) / 65535; wy[2][i] = (z & 65535) / 65535; wy[3][i] = (x >>> 16) / 65535;
    }, p),
    kostka: p => wlasna(4, (i, wy, X, Y, Z) => { const k = 4 * ((X[i] & 63) + 64 * ((Y[i] & 63) + 64 * (Z[i] & 63))); for (let c = 0; c < 4; c++) wy[c][i] = noise[k + c] / 255; }, p),
    stoki: stoki && liniowo(2, 2048, 1024, (p, k) => NACHYLENIE * (stoki[2 * p + k] / 255) ** 2),
    cechy: nazwa === 'mars' ? czytajCechyMarsa(T, (x, y) => wlasna(4, (i, wy, X, Y) => {
      const p = 4 * (przytnij(Y[i], 1024) * 2048 + zawin(X[i], 2048));
      for (let k = 0; k < 4; k++) wy[k][i] = cechy[p + k] / 255;
    }, x, y)) : liniowo(4, 1024, 512, (p, k) => k === 0 ? cechy[4 * p] + 256 * cechy[4 * p + 1] : k === 3 ? 0 : cechy[4 * p + k + 1] / 255),
    krainy: P.krainy && liniowo(4, P.krainy.w, P.krainy.h, (p, k) => P.krainy.dane[4 * p + k] / 255),
    mlody: P.mlode && tablica(P.mlode), luk: tablica(P.luki), obiekt: tablica(P.obiekty), ktoTrasy: kto(P.ktoTrasy, SIATKI[nazwa].trasy), ktoObiekt: kto(P.ktoObiekt, SIATKI[nazwa].obiekty) };
}
