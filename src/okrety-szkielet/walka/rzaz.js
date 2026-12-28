// RZAZ: cięcie kadłuba gorącą wiązką (użytkownik 2026-12-27: „jak przetniesz gorącym Gungnirem statek w pół, to rana jaka jest? zasklepiona
// po obu stronach, metal się rozpuścił i świeci, żarzy”). Moduł czysty, wspólny dla rdzenia i strony. Zapis cięcia to kształt w układzie
// spoczynkowym części (P0): szczelina (płaszczyzna N przez C, pół szerokości r) od wiązki, która zamiata, albo tunel (oś N przez C, promień r)
// od wiązki, która leci lub wierci na wprost. Wiązka dochodzi do punktu p w chwili S·p + s0, więc rana otwiera się i stygnie za nią.
// Rdzeń (`lamanie.js`) wysyła zapis raz na cięcie i część, a strona rysuje z niego brzeg płyt i ścianę zakrzepłego metalu.
import { MAX_MOC } from '../plyty/mocowania.js';

/** NADCIECIE: szczelina, która rośnie kołem od punktu C (`nadciecie.js`): S = [zasięg w chwili s0, zasięg docelowy, j./s], s0 — ostatni impuls. */
export const TYP_RZAZU = Object.freeze({ SZCZELINA: 0, TUNEL: 1, KONIEC: 2, NADCIECIE: 3 });
/** Rana z dwiema stronami (płaszczyzna), nie rura. */
export const plaskaRana = (z) => z.typ !== TYP_RZAZU.TUNEL;
/** Rekord migawki: okręt, numer cięcia, typ, część, N (3), C (3), S (3), s0, r, chwila. KONIEC: od chwili `s0` wiązka już nie tnie. */
export const ZD_RZAZU = 16;
/** Najwięcej zapamiętanych cięć jednego okrętu. */
export const RZAZOW_NA_OKRET = 6;

/** Odległość punktu od środka rany (szczelina: ze znakiem strony). */
export function odRzazu(z, x, y, w) {
  const a = x - z.C[0], b = y - z.C[1], c = w - z.C[2], N = z.N, s = a * N[0] + b * N[1] + c * N[2];
  if (z.typ !== TYP_RZAZU.TUNEL) return s;
  return Math.sqrt(Math.max(0, a * a + b * b + c * c - s * s));
}

/** Chwila, w której wiązka dochodzi do punktu; Infinity — nadcięcie jeszcze tam nie sięga. */
export function chwilaRzazu(z, x, y, w) {
  if (z.typ !== TYP_RZAZU.NADCIECIE) return z.S[0] * x + z.S[1] * y + z.S[2] * w + z.s0;
  const a = x - z.C[0], b = y - z.C[1], c = w - z.C[2], s = a * z.N[0] + b * z.N[1] + c * z.N[2], q = Math.sqrt(Math.max(0, a * a + b * b + c * c - s * s));
  return q <= z.S[0] ? z.s0 : q <= z.S[1] ? z.s0 + (q - z.S[0]) / z.S[2] : Infinity;
}

/** Pudło A[i … i + 5] wobec rany: out = [najbliżej, najdalej] od jej środka (szczelina: ze znakiem, tunel: od osi, najbliżej z dołu). */
export function pudloRzazu(z, A, i, out) {
  const x = 0.5 * (A[i] + A[i + 3]), y = 0.5 * (A[i + 1] + A[i + 4]), w = 0.5 * (A[i + 2] + A[i + 5]);
  const a = 0.5 * (A[i + 3] - A[i]), b = 0.5 * (A[i + 4] - A[i + 1]), c = 0.5 * (A[i + 5] - A[i + 2]), d = odRzazu(z, x, y, w);
  if (z.typ !== TYP_RZAZU.TUNEL) {
    const e = a * Math.abs(z.N[0]) + b * Math.abs(z.N[1]) + c * Math.abs(z.N[2]);
    out[0] = d - e; out[1] = d + e;
    return out;
  }
  let daleko = 0;
  for (let k = 0; k < 8; k++) daleko = Math.max(daleko, odRzazu(z, x + (k & 1 ? a : -a), y + (k & 2 ? b : -b), w + (k & 4 ? c : -c)));
  out[0] = Math.max(0, d - Math.sqrt(a * a + b * b + c * c)); out[1] = daleko;
  return out;
}

/** Część (znacznik z `czesc`), która trzyma większość żywych mocowań płyty o; −1 — żadna. */
export function czescPlyty(M, o, X, czesc) {
  const od = o * MAX_MOC, m = M.nMoc[o];
  let naj = -1, ile = 0;
  for (let k = 0; k < m; k++) {
    const w = M.wezel[od + k];
    if (!(X[w * 3] === X[w * 3])) continue;
    let n = 0;
    for (let j = 0; j < m; j++) { const v = M.wezel[od + j]; if (X[v * 3] === X[v * 3] && czesc[v] === czesc[w]) n++; }
    if (n > ile) { ile = n; naj = czesc[w]; }
  }
  return naj;
}

/** Strona szczeliny (+1 / −1), po której leży część `nr`; 0 — żadna albo część sięga po obu (szczelina jej nie rozdzieliła). */
export function stronaCzesci(z, P0, X, czesc, nr) {
  let plus = 0, minus = 0;
  for (let k = 0; k < czesc.length; k++) {
    if (czesc[k] !== nr || !(X[k * 3] === X[k * 3])) continue;
    if (odRzazu(z, P0[k * 3], P0[k * 3 + 1], P0[k * 3 + 2]) >= 0) plus++; else minus++;
  }
  if (!plus && !minus) return 0;
  return plus > 9 * minus ? 1 : minus > 9 * plus ? -1 : 0;
}

/**
 * Położenie części: obrót R (wierszami) i przesunięcie p z P0 do ramy M, najlepiej pasujące do jej żywych węzłów (Horn: obrót to główny
 * wektor macierzy 4 × 4). out = [R (9), p (3)]. → liczba węzłów; mniej niż 3 — bez zmian w `out`.
 */
const _K = new Float64Array(16), _K2 = new Float64Array(16), _q = new Float64Array(4);
export function pozaCzesci(P0, X, czesc, nr, out) {
  let n = 0, ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0;
  for (let k = 0; k < czesc.length; k++) {
    const i = k * 3;
    if ((nr >= 0 && czesc[k] !== nr) || !(X[i] === X[i])) continue;
    n++; ax += P0[i]; ay += P0[i + 1]; az += P0[i + 2]; bx += X[i]; by += X[i + 1]; bz += X[i + 2];
  }
  if (n < 3) return n;
  ax /= n; ay /= n; az /= n; bx /= n; by /= n; bz /= n;
  let xx = 0, xy = 0, xz = 0, yx = 0, yy = 0, yz = 0, zx = 0, zy = 0, zz = 0;
  for (let k = 0; k < czesc.length; k++) {
    const i = k * 3;
    if ((nr >= 0 && czesc[k] !== nr) || !(X[i] === X[i])) continue;
    const a = P0[i] - ax, b = P0[i + 1] - ay, c = P0[i + 2] - az, u = X[i] - bx, v = X[i + 1] - by, w = X[i + 2] - bz;
    xx += a * u; xy += a * v; xz += a * w; yx += b * u; yy += b * v; yz += b * w; zx += c * u; zy += c * v; zz += c * w;
  }
  const K = _K;
  K[0] = xx + yy + zz; K[1] = K[4] = yz - zy; K[2] = K[8] = zx - xz; K[3] = K[12] = xy - yx;
  K[5] = xx - yy - zz; K[6] = K[9] = xy + yx; K[7] = K[13] = zx + xz;
  K[10] = yy - xx - zz; K[11] = K[14] = yz + zy; K[15] = zz - xx - yy;
  let skala = 0;
  for (let i = 0; i < 16; i++) skala += K[i] * K[i];
  skala = Math.sqrt(skala) || 1;
  // potęga macierzy przez podnoszenie do kwadratu (512 razy): zostaje sam główny wektor, w każdej kolumnie ten sam
  for (let i = 0; i < 16; i++) K[i] = K[i] / skala + (i % 5 === 0 ? 1 : 0);
  for (let t = 0; t < 9; t++) {
    let naj = 0;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const s = K[i * 4] * K[j] + K[i * 4 + 1] * K[4 + j] + K[i * 4 + 2] * K[8 + j] + K[i * 4 + 3] * K[12 + j];
      _K2[i * 4 + j] = s; naj = Math.max(naj, Math.abs(s));
    }
    for (let i = 0; i < 16; i++) K[i] = _K2[i] / (naj || 1);
  }
  let kol = 0;
  for (let j = 1; j < 4; j++) if (K[j * 5] > K[kol * 5]) kol = j;
  const dl = Math.sqrt(K[kol] ** 2 + K[4 + kol] ** 2 + K[8 + kol] ** 2 + K[12 + kol] ** 2) || 1;
  for (let i = 0; i < 4; i++) _q[i] = K[i * 4 + kol] / dl;
  const w = _q[0], x = _q[1], y = _q[2], z = _q[3];
  out[0] = 1 - 2 * (y * y + z * z); out[1] = 2 * (x * y - w * z); out[2] = 2 * (x * z + w * y);
  out[3] = 2 * (x * y + w * z); out[4] = 1 - 2 * (x * x + z * z); out[5] = 2 * (y * z - w * x);
  out[6] = 2 * (x * z - w * y); out[7] = 2 * (y * z + w * x); out[8] = 1 - 2 * (x * x + y * y);
  out[9] = bx - out[0] * ax - out[1] * ay - out[2] * az;
  out[10] = by - out[3] * ax - out[4] * ay - out[5] * az;
  out[11] = bz - out[6] * ax - out[7] * ay - out[8] * az;
  return n;
}

/** Zapis cięcia z ramy M do P0 części o położeniu T (`pozaCzesci`). `P` — normalna płaszczyzny, po której część się rozchodzi. */
export function rzazDoP0(z, T) {
  const obrot = (v) => new Float64Array([T[0] * v[0] + T[3] * v[1] + T[6] * v[2], T[1] * v[0] + T[4] * v[1] + T[7] * v[2], T[2] * v[0] + T[5] * v[1] + T[8] * v[2]]);
  return { ...z, N: obrot(z.N), P: obrot(z.P || z.N), C: obrot([z.C[0] - T[9], z.C[1] - T[10], z.C[2] - T[11]]), S: obrot(z.S), s0: z.s0 + z.S[0] * T[9] + z.S[1] * T[10] + z.S[2] * T[11] };
}

/** Rekord migawki → zapis cięcia. */
export function zRekordu(D, i) {
  return { nr: D[i + 1], typ: D[i + 2], czesc: D[i + 3], N: D.slice(i + 4, i + 7), C: D.slice(i + 7, i + 10), S: D.slice(i + 10, i + 13), s0: D[i + 13], r: D[i + 14], t: D[i + 15], koniec: Infinity };
}

/** Płyty okrętu nadcięte wiązką (rdzeń): trzymają się na jednym mocowaniu, pociski lecą przez szczelinę, a po rozpadzie płyta ma jedną stronę. */
export class RzazyPlyt {
  constructor(n) { this.plyta = new Uint8Array(n); this.strona = new Int8Array(n); this.lista = []; }

  /** Czy punkt płyty (P0) jest już wypalony. */
  wewnatrz(o, x, y, w) {
    const L = this.lista, bit = this.plyta[o];
    for (let k = 0; k < L.length; k++) {
      if (!(bit & (1 << k))) continue;
      const z = L[k], d = odRzazu(z, x, y, w);
      const t = chwilaRzazu(z, x, y, w);
      if (t > z.koniec || t === Infinity) continue;
      if (Math.abs(d) < z.r || (plaskaRana(z) && this.strona[o] * d < 0)) return true;
    }
    return false;
  }

  napraw(o) { this.plyta[o] = 0; this.strona[o] = 0; if (!this.plyta.some(Boolean)) this.lista.length = 0; }
}
