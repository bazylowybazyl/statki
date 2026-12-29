// PACZKA MODELU `.tnm`: siatka budowli `tn-1` w układzie bufora karty (`upakuj` w `budowleTn.js`), skwantowana i spakowana. Zajmuje na dysku
// około dwudziestu razy mniej niż GLB, a tablice karty wychodzą w kilkanaście milisekund. Pisze ją `scripts/blender/budowle-miasta/spakuj.mjs`.
//
//   'TNM1' | długość nagłówka (uint32) | nagłówek JSON | strumienie meshopt w jednym `deflate-raw`
//   P położenie, N normalna (ośmiościan 12 bitów), Q metry płyt, U UV modułu, M wiersz palety i zacienienie, W paleta, I indeksy
//
// PALETA: rola z kluczem tafli, numer okna, `_par`, barwa i numer ruchu powtarzają się w całych ścianach, więc wierzchołek niesie numer wiersza.
// INDEKSY: ściany, za nimi szyby z wnętrzem, na końcu para (ta kolejność co w `geometria`). Bez three i DOM: plik czyta wątek poboczny.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const MAGIA_TNM = 0x544e4d31;                        // „TNM1”
/** Kolumny wiersza palety: rola (z kluczem tafli), numer, par × 3, barwa rgb 0…255, numer ruchu w modelu (0 — stoi). */
export const PALETA_TNM = 9;
/** Bajty na wierzchołek w strumieniach. */
export const KROKI_TNM = Object.freeze({ P: 12, N: 8, Q: 8, U: 4, M: 4 });

/**
 * Plik → tablice karty: { pos, nor, fl, kol, u1, idx, para, opis, trojkaty, wierzcholki }. `ruchOd` — od którego miejsca tablicy ruchów strony
 * stoją ruchy tego modelu, `mnoznik` — `MNOZNIK_RUCHU` z `ruchTn.js`.
 */
export async function rozpakujTnm(bufor, { ruchOd = 0, mnoznik = 64 } = {}) {
  const dv = new DataView(bufor);
  if (bufor.byteLength < 8 || dv.getUint32(0) !== MAGIA_TNM) throw new Error('to nie jest paczka modelu (TNM1)');
  const dl = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(bufor, 8, dl)));
  const B = new Uint8Array(await new Response(new Blob([new Uint8Array(bufor, 8 + dl)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  await MeshoptDecoder.ready;
  const n = H.wierzcholki, surowe = (k) => B.subarray(H.strumienie[k][0], H.strumienie[k][0] + H.strumienie[k][1]);
  const czytaj = (k, filtr) => { const w = new Uint8Array(n * KROKI_TNM[k]); MeshoptDecoder.decodeVertexBuffer(w, n, KROKI_TNM[k], surowe(k), filtr); return w.buffer; };
  const P = new Uint32Array(czytaj('P')), N = new Int16Array(czytaj('N', 'OCTAHEDRAL')), Q = new Uint32Array(czytaj('Q')), u1 = new Uint16Array(czytaj('U')), M = new Uint32Array(czytaj('M'));
  const W = new Float32Array(surowe('W').slice().buffer), I = new Uint8Array(H.indeksy * 4);
  MeshoptDecoder.decodeIndexBuffer(I, H.indeksy, 4, surowe('I'));
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), fl = new Float32Array(n * 7), kol = new Uint8Array(n * 4);
  const [x0, y0, z0] = H.min, [a0, b0] = H.minMetry, s = H.krok, t = H.krokMetry;
  for (let k = 0; k < n; k++) {
    const i = k * 3, f = k * 7, c = k * 4, w = (M[k] >>> 8) * PALETA_TNM;
    pos[i] = x0 + P[i] * s; pos[i + 1] = y0 + P[i + 1] * s; pos[i + 2] = z0 + P[i + 2] * s;
    const x = N[c], y = N[c + 1], z = N[c + 2], l = 1 / Math.sqrt(x * x + y * y + z * z);
    nor[i] = x * l; nor[i + 1] = y * l; nor[i + 2] = z * l;
    fl[f] = a0 + Q[k * 2] * t; fl[f + 1] = b0 + Q[k * 2 + 1] * t;
    fl[f + 2] = W[w] + (W[w + 8] ? mnoznik * (ruchOd + W[w + 8]) : 0);
    fl[f + 3] = W[w + 1]; fl[f + 4] = W[w + 2]; fl[f + 5] = W[w + 3]; fl[f + 6] = W[w + 4];
    kol[c] = W[w + 5]; kol[c + 1] = W[w + 6]; kol[c + 2] = W[w + 7]; kol[c + 3] = M[k] & 255;
  }
  const calosc = new Uint32Array(I.buffer), ile = H.indeksy - H.para;
  return { pos, nor, fl, kol, u1, idx: calosc.slice(0, ile), para: H.para ? calosc.slice(ile) : null, opis: H.opis, trojkaty: ile / 3, wierzcholki: n };
}
