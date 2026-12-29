// City builder — AGENCI, LOTY: patrycjusze (i kto jeszcze dostanie skrzydła) latają z dachu na dach. Czysty JS, bez three, DOM i Math.random.
//
// Auto latające nie stoi w korku i nie wchodzi do symulacji pasów. Leci NAD ULICAMI, tą samą najkrótszą drogą co pieszy, na piętrze zależnym od
// kierunku: wschód, północ, zachód i południe mają osobne wysokości, więc loty się krzyżują, ale nie spotykają na czołowe. Cały lot (tor, prędkość
// na zakrętach, przechył, start i lądowanie) powstaje przy starcie, a miejsce w każdej chwili to odczyt z tabeli, jak u pieszych.
import { AGENCI } from './agenciLiczby.js';
import { ulicami, poOsi } from './agenciPiesi.js';

const C = AGENCI.lot, G = 9.81;
/** Piętro korytarza [m nad ulicą] dla kierunku lotu. */
export const pietro = (dx, dy) => C.pietra[Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : dy >= 0 ? 1 : 3];

/**
 * Lot z dachu na dach: `A` i `B` = { x, y, dach — wysokość bezwzględna lądowiska }, `a` i `b` — ich dojścia do ulicy. Zwraca tabelę { n, x, y, z, t, s,
 * kurs, przechyl, czas, L } albo null, gdy ulice nie łączą tych miejsc.
 */
export function trasaLotu(Z, A, B, a, b) {
  const { S } = Z, l = ulicami(Z, a, b), teren = S.wysokosc || (() => 0);
  if (!l) return null;
  const U = [];
  for (const k of l) poOsi(S, k, C.odOsi, U);
  // nad ulicą: co najwyżej co 60 m punkt nad prawdziwym terenem, zmiana piętra na pierwszych metrach nowego kierunku
  const P = [];
  let bylo = -1;
  for (let i = 0; i + 1 < U.length; i++) {
    const dx = U[i + 1][0] - U[i][0], dy = U[i + 1][1] - U[i][1], dl = Math.sqrt(dx * dx + dy * dy);
    if (dl < 0.5) continue;
    const h = pietro(dx, dy), punkt = (d, w) => { const x = U[i][0] + (dx * d) / dl, y = U[i][1] + (dy * d) / dl; P.push([x, y, teren(x, y) + w]); };
    punkt(0, bylo < 0 ? h : bylo);
    const zm = bylo >= 0 && bylo !== h ? Math.min(45, dl * 0.6) : 0;
    if (zm) punkt(zm, h);
    for (let d = zm + 60; d < dl - 20; d += 60) punkt(d, h);
    if (i + 2 === U.length) punkt(dl, h);
    bylo = h;
  }
  if (P.length < 2) return null;
  // z dachu i na dach: najpierw w górę, potem na bok nad ulicę, a z wieży łagodnie w dół wzdłuż ulicy
  const ga = A.dach + C.nadDachem, gb = B.dach + C.nadDachem, m = P.length - 1;
  P[0][2] = Math.max(P[0][2], ga); P[m][2] = Math.max(P[m][2], gb);
  return zDachuNaDach(A, B, P);
}
/** Lot na sygnale: z dachu na dach w linii prostej, ponad budynkami. */
export function trasaWprost(A, B, teren = () => 0) {
  const dx = B.x - A.x, dy = B.y - A.y, L = Math.sqrt(dx * dx + dy * dy), n = Math.max(2, Math.ceil(L / 80)), P = [];
  for (let i = 1; i < n; i++) { const x = A.x + (dx * i) / n, y = A.y + (dy * i) / n; P.push([x, y, Math.max(teren(x, y) + C.wprost.nad, A.dach + C.nadDachem, B.dach + C.nadDachem)]); }
  // wznosi się i opada w locie, nie w miejscu
  P.unshift([A.x + (dx / L) * 6, A.y + (dy / L) * 6, A.dach + C.nadDachem]); P.push([B.x - (dx / L) * 6, B.y - (dy / L) * 6, B.dach + C.nadDachem]);
  for (let i = 1; i < P.length; i++) P[i][2] = Math.min(P[i][2], P[i - 1][2] + 0.7 * Math.sqrt((P[i][0] - P[i - 1][0]) ** 2 + (P[i][1] - P[i - 1][1]) ** 2));
  for (let i = P.length - 2; i >= 0; i--) P[i][2] = Math.min(P[i][2], P[i + 1][2] + 0.7 * Math.sqrt((P[i][0] - P[i + 1][0]) ** 2 + (P[i][1] - P[i + 1][1]) ** 2));
  return tabela(zaokragl([[A.x, A.y, A.dach], [A.x, A.y, A.dach + C.nadDachem], ...P, [B.x, B.y, B.dach + C.nadDachem], [B.x, B.y, B.dach]]), C.wprost.v, C.wprost.a);
}
function zDachuNaDach(A, B, P) {
  const ga = A.dach + C.nadDachem, gb = B.dach + C.nadDachem, m = P.length - 1;
  const plasko = (i) => Math.sqrt((P[i + 1][0] - P[i][0]) ** 2 + (P[i + 1][1] - P[i][1]) ** 2);
  for (let i = 0; i < m; i++) P[i + 1][2] = Math.max(P[i + 1][2], P[i][2] - 0.6 * plasko(i));
  for (let i = m - 1; i >= 0; i--) P[i][2] = Math.max(P[i][2], P[i + 1][2] - 0.6 * plasko(i));
  return tabela(zaokragl([[A.x, A.y, A.dach], [A.x, A.y, ga], ...P, [B.x, B.y, gb], [B.x, B.y, B.dach]]));
}

/** Rogi łamanej 3D ścięte łukiem. */
function zaokragl(P) {
  const Q = P.filter((p, i) => !i || (p[0] - P[i - 1][0]) ** 2 + (p[1] - P[i - 1][1]) ** 2 + (p[2] - P[i - 1][2]) ** 2 > 0.01), out = [];
  Q.forEach((q, i) => {
    const p = Q[i - 1], z = Q[i + 1];
    if (!p || !z) { out.push(q); return; }
    const a = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], b = [z[0] - q[0], z[1] - q[1], z[2] - q[2]], la = Math.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2), lb = Math.sqrt(b[0] ** 2 + b[1] ** 2 + b[2] ** 2);
    if ((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb) < -0.999) { out.push(q); return; }
    const d = Math.min(C.zakret, la * 0.48, lb * 0.48);
    for (let k = 0; k <= 7; k++) { const t = k / 7, u = 1 - t, wa = (u * u * d) / la, wb = (t * t * d) / lb; out.push([q[0] + a[0] * wa + b[0] * wb, q[1] + a[1] * wa + b[1] * wb, q[2] + a[2] * wa + b[2] * wb]); }
  });
  return out;
}

/** Prędkość, czas, kurs i przechył w punktach toru. */
function tabela(P, vMaks = C.v, a = C.a) {
  const n = P.length, T = { n, i: 0, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), t: new Float32Array(n), s: new Float32Array(n), v: new Float32Array(n), kurs: new Float32Array(n), przechyl: new Float32Array(n), czas: 0, L: 0 };
  const ds = new Float32Array(n), poz = new Float32Array(n);                    // długość odcinka za punktem i jego część pozioma
  for (let i = 0; i < n; i++) {
    T.x[i] = P[i][0]; T.y[i] = P[i][1]; T.z[i] = P[i][2];
    if (i + 1 === n) break;
    const dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], dz = P[i + 1][2] - P[i][2];
    poz[i] = Math.sqrt(dx * dx + dy * dy); ds[i] = Math.max(1e-3, Math.sqrt(poz[i] * poz[i] + dz * dz)); T.s[i + 1] = T.s[i] + ds[i];
  }
  T.L = T.s[n - 1];
  // kurs z poziomej części lotu; w pionie zostaje sąsiedni
  let kurs = NaN;
  for (let i = 0; i < n; i++) {
    if (i + 1 < n && poz[i] > 0.35 * ds[i]) { const k = Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0]); kurs = kurs === kurs ? kurs + Math.atan2(Math.sin(k - kurs), Math.cos(k - kurs)) : k; }
    T.kurs[i] = kurs;
  }
  let q = 0; while (q < n && T.kurs[q] !== T.kurs[q]) q++;
  for (let i = 0; i < q; i++) T.kurs[i] = q < n ? T.kurs[q] : 0;
  // prędkość: zakręt, pion, rozpęd i hamowanie
  const kat = (i) => { const a = i - 1; let c = 0; for (const [u, w] of [[P[i][0] - P[a][0], P[i + 1][0] - P[i][0]], [P[i][1] - P[a][1], P[i + 1][1] - P[i][1]], [P[i][2] - P[a][2], P[i + 1][2] - P[i][2]]]) c += u * w; return Math.acos(Math.max(-1, Math.min(1, c / (ds[a] * ds[i])))); };
  for (let i = 0; i < n; i++) {
    let v = vMaks;
    if (i > 0 && i + 1 < n) { const k = kat(i); if (k > 0.002) v = Math.min(v, Math.sqrt((C.bok * (ds[i - 1] + ds[i])) / 2 / k)); }
    if ((i + 1 < n && poz[i] < 0.35 * ds[i]) || (i > 0 && poz[i - 1] < 0.35 * ds[i - 1])) v = Math.min(v, C.pion);
    T.v[i] = Math.max(1.2, v);
  }
  T.v[0] = T.v[n - 1] = 0.5;
  for (let i = 1; i < n; i++) T.v[i] = Math.min(T.v[i], Math.sqrt(T.v[i - 1] ** 2 + 2 * a * ds[i - 1]));
  for (let i = n - 2; i >= 0; i--) T.v[i] = Math.min(T.v[i], Math.sqrt(T.v[i + 1] ** 2 + 2 * a * ds[i]));
  for (let i = 0; i + 1 < n; i++) T.t[i + 1] = T.t[i] + (2 * ds[i]) / (T.v[i] + T.v[i + 1]);
  T.czas = T.t[n - 1];
  // przechył w zakręcie: w prawo dodatni
  for (let i = 1; i + 1 < n; i++) T.przechyl[i] = Math.max(-0.42, Math.min(0.42, (-(T.kurs[i + 1] - T.kurs[i - 1]) / (ds[i - 1] + ds[i])) * T.v[i] ** 2 / G));
  return T;
}

/** Ten sam lot `k` razy wolniej. */
export function zwolnijLot(T, k) { for (let i = 0; i < T.n; i++) { T.t[i] *= k; T.v[i] /= k; } T.czas = T.t[T.n - 1]; return T; }
/** Miejsce w locie `T` po `t` sekundach → o = [x, y, z, kurs, droga, przechył, prędkość]. */
export function pozaLotu(T, t, o) {
  const n = T.n;
  let i = T.i;
  if (T.t[i] > t) i = 0;
  while (i < n - 2 && T.t[i + 1] < t) i++;
  T.i = i;
  // na odcinku przyspieszenie jest stałe
  const dt = T.t[i + 1] - T.t[i] || 1e-3, q = Math.max(0, Math.min(dt, t - T.t[i])), v0 = T.v[i], v1 = T.v[i + 1], d = v0 * q + ((v1 - v0) * q * q) / (2 * dt), f = Math.max(0, Math.min(1, d / (T.s[i + 1] - T.s[i] || 1e-3))), m = (a) => a[i] + (a[i + 1] - a[i]) * f;
  o[0] = m(T.x); o[1] = m(T.y); o[2] = m(T.z); o[3] = m(T.kurs); o[4] = m(T.s); o[5] = m(T.przechyl); o[6] = v0 + ((v1 - v0) * q) / dt;
  return o;
}
