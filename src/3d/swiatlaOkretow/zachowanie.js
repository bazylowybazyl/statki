// ============================================================
// ZACHOWANIE LAMP (moduł czysty: bez three i DOM): rozpalanie i stygnięcie, migotanie po trafieniu i przy słabym prądzie, płynny
// obrót reflektora za myszą, ustępowanie z odległością. Czas podaje klatka; przy stojącym zegarze (dt = 0) wszystko wychodzi za każdym
// razem tak samo, a szum jest funkcją numeru lampy i chwili.
// ============================================================

export const ZACHOWANIE = Object.freeze({
  stygnie: 1.6,                               // [s] szkło żarzy się po zgaszeniu
  trafienie: 0.9, szumTrafienia: 18, glebia: 0.85,  // [s] zanik impulsu, [Hz], jak głęboko przygasa
  zapasc: Object.freeze([0.02, 0.09, 0.2]), zapascDo: 0.33,   // lampy tuż przy trafieniu gasną razem do tylu: spadek, dół, powrót [s]
  slabyPrad: 0.4, szumPradu: 6,               // poniżej tylu prądu lampy mrugają, [Hz]
  omega: 7, najszybciej: 2.2,                 // reflektor za myszą: sprężyna [1/s], prędkość [rad/s]
  luk: 60, lukPionu: 40,                      // [°] w bok i w pionie (decyzja użytkownika z 11 listopada)
  progi: Object.freeze([8, 40, 115, 300]), zapas: 0.12, przejscie: 0.35   // długość okrętu na ekranie [px CSS], [s]
});
const D = Math.PI / 180, ogr = (v, a, b) => (v < a ? a : v > b ? b : v);
export const gladko = (a, b, x) => { const t = ogr((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Obwiednia: wykładniczo do celu ze stałą `T`; końcówkę domyka, żeby zgaszona lampa naprawdę zgasła. */
export function krokObwiedni(E, cel, T, dt) {
  if (!(dt > 0)) return E;
  const v = E + (cel - E) * (1 - Math.exp(-dt / T));
  return Math.abs(cel - v) < 0.004 ? cel : v;
}
/** Waga przejścia: równym krokiem, `T` sekund od zera do jedynki. Przy dt = 0 od razu cel (kamera przeskoczyła, zegar stoi). */
export function krokWagi(w, cel, dt, T = ZACHOWANIE.przejscie) {
  if (!(dt > 0)) return cel;
  const k = dt / T;
  return cel > w ? Math.min(cel, w + k) : Math.max(cel, w - k);
}

/** Szum 0…1 lampy `nr` w chwili `t` [s], `f` zmian na sekundę. */
export function szum(nr, t, f) {
  const u = t * f, i = Math.floor(u), x = u - i, s = x * x * (3 - 2 * x);
  return hasz(nr, i) * (1 - s) + hasz(nr, i + 1) * s;
}
/** Hasz 0…1 z dwóch liczb całkowitych. */
export function hasz(a, b) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
/** Mnożnik lampy: `impuls` trafienia 0…1, `prad` 0…1. */
export function migotanie(nr, t, impuls, prad) {
  const Z = ZACHOWANIE;
  let m = 1;
  // zwarcie, nie falowanie: światło przeskakuje między pełnym i przygaszonym
  if (impuls > 0) m *= 1 - Z.glebia * impuls * gladko(0.3, 0.6, szum(nr, t, Z.szumTrafienia));
  if (prad < Z.slabyPrad && prad > 0) m *= 1 - (1 - prad / Z.slabyPrad) * szum(nr + 7919, t, Z.szumPradu);
  return m;
}
/** Rozpalanie ze zwarciami: `n` przygaśnięć, zanim obwiednia dojdzie do pełna. */
export function zaplon(E, rosnie, n) {
  if (!n || !rosnie || E >= 0.98) return E;
  let m = 1;
  for (let i = 0; i < n; i++) { const d = (E - (0.38 + i * 0.34 / Math.max(1, n - 1))) / 0.07; m *= 1 - 0.75 * Math.exp(-d * d); }
  return E * m;
}

/** Trafienia okrętu w pierścieniu po 5 liczb: chwila, siła, x, y, z (rama P0). */
export const MAX_TRAFIEN = 4;
/** Impuls 0…1 w miejscu lampy: gaśnie w `trafienie` sekund, z bliska mocniej. */
export function impulsTrafien(H, t, x, y, z, dl) {
  let s = 0;
  for (let i = 0; i < MAX_TRAFIEN; i++) {
    const b = i * 5, w = (t - H[b]) / ZACHOWANIE.trafienie;
    if (!(w >= 0 && w < 1) || !(H[b + 1] > 0)) continue;
    const dx = x - H[b + 2], dy = y - H[b + 3], dz = z - H[b + 4], q = Math.sqrt(dx * dx + dy * dy + dz * dz) / (0.22 * dl), v = Math.sqrt(H[b + 1]) * (1 - w) * (0.55 + 0.45 * Math.exp(-q * q));
    if (v > s) s = v;
  }
  return s > 1 ? 1 : s;
}

/** Krótka zapaść napięcia obok trafienia: mnożnik lampy `zapascDo`…1. Mruganie jest losowe, ta zapaść wspólna, więc trafienie widać na kadłubie. */
export function zapasc(H, t, x, y, z, dl) {
  const Z = ZACHOWANIE, [a, b, c] = Z.zapasc;
  let m = 1;
  for (let i = 0; i < MAX_TRAFIEN; i++) {
    const o = i * 5, w = t - H[o];
    if (!(w >= 0 && w < c) || !(H[o + 1] > 0)) continue;
    const dx = x - H[o + 2], dy = y - H[o + 3], dz = z - H[o + 4], r = 0.25 * dl, q = (dx * dx + dy * dy + dz * dz) / (r * r);
    const k = Math.min(1, 1.6 * Math.sqrt(H[o + 1])) * Math.exp(-q * q) * gladko(0, a, w) * (1 - gladko(b, c, w));
    m = Math.min(m, 1 - (1 - Z.zapascDo) * k);
  }
  return m;
}

/** Poziom szczegółu z długości na ekranie: 0 nic, 1 same szkła, 2 jeden snop, 3 dwa snopy, 4 komplet. Powrót wymaga 12% zapasu. */
export function poziomSwiatel(px, byl = -1) {
  const P = ZACHOWANIE.progi, z = byl < 0 ? 0 : ZACHOWANIE.zapas;
  let n = 0;
  for (let i = 0; i < P.length; i++) if (px >= P[i] * (i < byl ? 1 - z : 1 + z)) n = i + 1;
  return n;
}

/** Najniższe podniesienie reflektora za myszą [rad] w azymucie `az` [rad]: niżej świeciłby we własny kadłub. `dol` co 10° od −60°. */
export function dolLuku(dol, az) {
  const n = dol.length - 1, u = ogr((az / D + ZACHOWANIE.luk) / (2 * ZACHOWANIE.luk) * n, 0, n), i = Math.min(n - 1, Math.floor(u));
  return (dol[i] + (dol[i + 1] - dol[i]) * (u - i)) * D;
}
/** Kierunek do celu w ramie okrętu (x, y, z — od lampy do celu) obcięty do łuku lampy. out: wektor jednostkowy. */
export function kierunekSzukacza(x, y, z, dol, out) {
  const w = Math.sqrt(x * x + y * y);
  if (!(w + Math.abs(z) > 1e-6)) { out[0] = 1; out[1] = 0; out[2] = 0; return out; }
  const Z = ZACHOWANIE, az = ogr(Math.atan2(y, x), -Z.luk * D, Z.luk * D), el = ogr(Math.atan2(z, w), Math.max(-Z.lukPionu * D, dol ? dolLuku(dol, az) : -Z.lukPionu * D), Z.lukPionu * D), c = Math.cos(el);
  out[0] = c * Math.cos(az); out[1] = c * Math.sin(az); out[2] = Math.sin(el);
  return out;
}
/**
 * Krok reflektora za myszą: sprężyna krytycznie tłumiona na wektorze kierunku. `S` = [kierunek (3), prędkość (3)], `cel` — wektor
 * jednostkowy. Rozwiązanie jest dokładne, więc krok 0,1 s nie rozbuja lampy; prędkość ma sufit.
 */
export function krokSzukacza(S, cel, dt) {
  if (!(dt > 0)) return S;
  const w = ZACHOWANIE.omega, e = Math.exp(-w * dt), px = S[0], py = S[1], pz = S[2];
  for (let i = 0; i < 3; i++) {
    const x = S[i] - cel[i], v = S[3 + i], c = v + w * x;
    S[i] = cel[i] + (x + c * dt) * e; S[3 + i] = (v - w * c * dt) * e;
  }
  let l = Math.sqrt(S[0] * S[0] + S[1] * S[1] + S[2] * S[2]) || 1;
  S[0] /= l; S[1] /= l; S[2] /= l;
  // sufit prędkości: kąt między starym i nowym kierunkiem
  const c = ogr(px * S[0] + py * S[1] + pz * S[2], -1, 1), kat = Math.acos(c), naj = ZACHOWANIE.najszybciej * dt;
  if (kat > naj) {
    const f = Math.sin(kat) > 1e-6 ? 1 / Math.sin(kat) : 0, a = Math.sin(kat - naj) * f, b = Math.sin(naj) * f;
    S[0] = px * a + S[0] * b; S[1] = py * a + S[1] * b; S[2] = pz * a + S[2] * b;
    l = Math.sqrt(S[0] * S[0] + S[1] * S[1] + S[2] * S[2]) || 1;
    S[0] /= l; S[1] /= l; S[2] /= l;
  }
  // prędkość zostaje styczna do sfery i nie większa niż sufit
  const r = S[3] * S[0] + S[4] * S[1] + S[5] * S[2];
  for (let i = 0; i < 3; i++) S[3 + i] -= r * S[i];
  const v = Math.sqrt(S[3] * S[3] + S[4] * S[4] + S[5] * S[5]);
  if (v > ZACHOWANIE.najszybciej) for (let i = 3; i < 6; i++) S[i] *= ZACHOWANIE.najszybciej / v;
  return S;
}
