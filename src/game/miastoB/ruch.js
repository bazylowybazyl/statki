// PALMA NOVA — STATKI NAD MIASTEM I NA WODZIE (czyste: bez three, DOM i okna). Położenie każdego statku jest funkcją czasu, bez stanu:
// ten sam wzór daje obraz (`src/3d/miastoB/ruchome.js`) i da rdzeniowi do zderzeń. Linie i przystanki: `ruchPlan.js`.
//
//   const R = utworzRuch(uklad), wy = nowaPozaStatku();
//   for (const id of R.idy) for (let i = 0; i < R.ile(id); i++) R.poza(id, i, t, wy);      // t [s] zegara klatki, bez zawijania
//
// ŚCIEŻKA to zamknięty rozkład jednego statku: postoje i loty między nimi. Lot idzie po łamanej z wygładzonymi narożnikami, prędkość wynika z
// przyspieszenia, promienia łuku i prędkości pionowej (tabela `STATKI`), a start i hamowanie są gładkie. Wynik to tabela co ok. 1 s; w biegu
// czyta się ją krzywą trzeciego stopnia, więc ruch nie ma skoków prędkości.
// Wszystkie okresy dzielą `OKRES`: po 40 minutach cały obraz się powtarza i `scripts/miastoB-ruch.mjs` sprawdza go co do sekundy (budowle,
// kolejka, gondole, statki między sobą, pas gracza).
import { planRuchu } from './ruchPlan.js';

export const OKRES = 2400;
const { floor, sqrt, sin, cos, atan2, min, max, abs, exp, PI, round, ceil, hypot } = Math, TAU = PI * 2, G = 9.81, RAD = PI / 180;

/**
 * Rodzaje statków. `pudlo` — [tył, bok, dół, dziób, góra] od zera modelu [m] przy skali 1 zestawu; `v`, `a`, `bok`, `pion` — prędkość [m/s], przyspieszenie,
 * największe przyspieszenie w łuku [m/s²], prędkość pionowa; `r` — wygładzenie narożników [m]; `start` — rozmycie startu [s]; `skret` — bezwładność
 * kursu [s]; `przechyl` — [ile z kąta łuku, najwyżej °]; `zanurzenie` — stępka pod lustrem [m]; `nad` — od tylu do tylu metrów nad postojem kurs przechodzi
 * z zadanego w kierunek lotu (niżej statek stałby bokiem do suwnic pomostu).
 */
export const STATKI = Object.freeze({
  liniowiec: Object.freeze({ pudlo: [-320, 53, -69, 314, 130], v: 88, a: .9, bok: 1.2, pion: 6.5, r: 200, start: 7, skret: 24, przechyl: [.5, 5], zanurzenie: 8, nad: [90, 200] }),
  jacht: Object.freeze({ pudlo: [-216, 87.4, -45.6, 220.5, 58.3], v: 95, a: 2, bok: 2.6, pion: 9, r: 100, start: 4, skret: 9, przechyl: [.8, 11], zanurzenie: 8, nad: [80, 165] }),
  prom: Object.freeze({ pudlo: [-47.8, 19, -14.5, 47.5, 12], v: 100, a: 5, bok: 6, pion: 12, r: 42, start: 1.6, skret: 5.2, przechyl: [.9, 24], zanurzenie: 3, nad: [10, 105] }),
  taksowka: Object.freeze({ pudlo: [-8.5, 4.2, -2.4, 8.6, 2.6], v: 46, a: 6, bok: 7, pion: 12, r: 26, start: .8, skret: 1.1, przechyl: [.9, 28], zanurzenie: 0, nad: [4, 12] }),
  motorowka: Object.freeze({ pudlo: [-37, 6.8, -2, 36, 14], v: 21, a: 2, bok: 2.2, pion: 9, r: 60, start: 1, skret: 1.6, przechyl: [-.35, 5], zanurzenie: 1.6, nad: [1, 2] })
});
/** Wysokość zera modelu nad lustrem, gdy statek stoi na wodzie. */
export const naWodzie = (rodzaj, skala = 1) => (-STATKI[rodzaj].pudlo[2]) * skala - STATKI[rodzaj].zanurzenie;

export function nowaPozaStatku() { return { x: 0, g: 0, h: 0, xx: 1, xg: 0, xh: 0, yx: 0, yg: 1, yh: 0, zx: 0, zg: 0, zh: 1, skala: 1, widac: true, v: 0, moc: 0 }; }

// ── Budowa ścieżki ──
const POLA = 8;      // x, g, h, kurs (bez zawijania), pochylenie, przechył, moc napędu, prędkość w poziomie
const gladko = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Wagi dzwonu o odchyleniu `s` próbek. */
function dzwon(s) { const n = max(1, ceil(s * 3)), w = new Float64Array(n * 2 + 1); let suma = 0; for (let i = -n; i <= n; i++) suma += w[i + n] = exp(-.5 * (i / max(s, 1e-6)) ** 2); return w.map((v) => v / suma); }

/** Łamana → punkty co `ds` z zaokrąglonymi narożnikami. Otwarta zachowuje oba końce, zamknięta (`petla`) zawija się. `P` = [[x, g, h, v?, kurs?]]: `v` — najwyższa prędkość, `kurs` — kurs trzymany (lot bokiem) od tego punktu do następnego. */
function gladkaTrasa(P, r, ds, petla, vMax) {
  const Q = petla ? [...P, P[0]] : P, dl = [0]; for (let i = 1; i < Q.length; i++) dl.push(dl[i - 1] + hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1], Q[i][2] - Q[i - 1][2]));
  const L = dl[dl.length - 1], n = max(4, round(L / ds)), krok = L / n, S = new Float64Array((n + 1) * 4), K = new Float64Array(n + 1).fill(NaN);
  for (let i = 0, j = 0; i <= n; i++) { const s = min(L, i * krok); while (j < Q.length - 2 && dl[j + 1] <= s) j++; const f = dl[j + 1] > dl[j] ? (s - dl[j]) / (dl[j + 1] - dl[j]) : 0; for (let k = 0; k < 3; k++) S[i * 4 + k] = Q[j][k] + (Q[j + 1][k] - Q[j][k]) * f; S[i * 4 + 3] = Q[j][3] ?? vMax; if (Q[j][4] !== undefined) K[i] = Q[j][4]; }
  const w = dzwon(r / krok), m = w.length >> 1, W = new Float64Array((n + 1) * 4);
  // za końcem otwartej trasy idzie jej odbicie w punkcie, więc koniec zostaje na miejscu; `Z` — trasa z tym zapasem z obu stron
  const Z = new Float64Array((n + 1 + 2 * m) * 3); for (let i = -m; i <= n + m; i++) for (let k = 0; k < 3; k++) Z[(i + m) * 3 + k] = petla ? S[(((i % n) + n) % n) * 4 + k] : i < 0 ? 2 * S[k] - S[min(n, -i) * 4 + k] : i > n ? 2 * S[n * 4 + k] - S[max(0, 2 * n - i) * 4 + k] : S[i * 4 + k];
  for (let i = 0; i <= n; i++) { let x = 0, g = 0, h = 0; for (let j = 0, o = i * 3; j <= 2 * m; j++, o += 3) { const q = w[j]; x += q * Z[o]; g += q * Z[o + 1]; h += q * Z[o + 2]; } W[i * 4] = x; W[i * 4 + 1] = g; W[i * 4 + 2] = h; W[i * 4 + 3] = S[i * 4 + 3]; }
  return { P: W, n, K };
}

/** Lot po trasie → próbki co `dt`: { n, dane: x, g, h na próbkę }. Otwarty zaczyna i kończy na postoju (cisza 3 · start z obu stron). */
function lot(typ, P, dt, petla) {
  const { P: T, n, K } = gladkaTrasa(P, typ.r, max(2, typ.r / 8), petla, typ.v), dl = new Float64Array(n + 1), V = new Float64Array(n + 1), p = (i, k) => T[(petla ? ((i % n) + n) % n : min(n, max(0, i))) * 4 + k];
  for (let i = 1; i <= n; i++) dl[i] = dl[i - 1] + hypot(p(i, 0) - p(i - 1, 0), p(i, 1) - p(i - 1, 1), p(i, 2) - p(i - 1, 2));
  for (let i = 0; i <= n; i++) {
    const ax = p(i, 0) - p(i - 1, 0), ag = p(i, 1) - p(i - 1, 1), ah = p(i, 2) - p(i - 1, 2), bx = p(i + 1, 0) - p(i, 0), bg = p(i + 1, 1) - p(i, 1), bh = p(i + 1, 2) - p(i, 2), la = hypot(ax, ag, ah) || 1e-9, lb = hypot(bx, bg, bh) || 1e-9;
    const krzyw = hypot(bx / lb - ax / la, bg / lb - ag / la, bh / lb - ah / la) / ((la + lb) / 2), pion = abs(ah + bh) / (la + lb);
    V[i] = min(T[i * 4 + 3], sqrt(typ.bok / max(krzyw, 1e-9)), pion > .02 ? typ.pion / pion : 1e9);
  }
  if (!petla) V[0] = V[n] = .4;
  // rozpęd i hamowanie; w pętli dwa obiegi, żeby zawinięcie też je znało
  for (let q = 0; q < (petla ? 2 : 1); q++) { for (let i = 1; i <= n; i++) V[i] = min(V[i], sqrt(V[i - 1] ** 2 + 2 * typ.a * (dl[i] - dl[i - 1]))); if (petla) V[0] = min(V[0], V[n]); for (let i = n - 1; i >= 0; i--) V[i] = min(V[i], sqrt(V[i + 1] ** 2 + 2 * typ.a * (dl[i + 1] - dl[i]))); if (petla) V[n] = min(V[n], V[0]); }
  const t = new Float64Array(n + 1); for (let i = 1; i <= n; i++) t[i] = t[i - 1] + 2 * (dl[i] - dl[i - 1]) / max(.2, V[i] + V[i - 1]);
  return { T, n, dl, t, K, czas: t[n], petla };
}
/** Miejsce na trasie w metrze `s` → wy[o…]. */
function naTrasie({ T, n, dl }, s, wy, o) { let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (dl[m] <= s) a = m; else b = m; } const f = min(1, max(0, (s - dl[a]) / (dl[b] - dl[a] || 1))); for (let k = 0; k < 3; k++) wy[o + k] = T[a * 4 + k] * (1 - f) + T[b * 4 + k] * f; return a; }
function drogaPo({ dl, t, n }, c) { let a = 0, b = n; if (c <= 0) return 0; if (c >= t[n]) return dl[n]; while (b - a > 1) { const m = (a + b) >> 1; if (t[m] <= c) a = m; else b = m; } return dl[a] + (dl[b] - dl[a]) * (c - t[a]) / (t[b] - t[a] || 1); }

/**
 * Cały rozkład → { T, dt, n, dane, obrot (o ile zawija się kurs po okresie), postoje: [[od, do, nr]], luz }.
 * `kroki` = [{ x, g, h, kurs, czas, waga? }, { przez: [[x, g, h, v?], …] }, …] na przemian postój i lot; albo { petla: [[x, g, h, v?], …] }.
 * Wolny czas okresu rozchodzi się po postojach według `waga` (domyślnie 1). `loty` — najkrótszy czas każdego lotu [s]: sznur promów (`sznur`) ma ze
 * wszystkich stanowisk te same loty, wolny czas okresu idzie w lot, a postój trwa tyle, ile zapisano. Nikt nikogo nie dogania.
 */
export function zbudujSciezke(rodzaj, opis, T) {
  const typ = STATKI[rodzaj], n = max(8, round(T / 1)), dt = T / n, D = new Float32Array(n * POLA), X = new Float64Array(n * 3), kursZadany = new Float64Array(n), waga = new Float64Array(n), postoje = []; let luz = 0, trwanie = [];
  if (opis.petla) {
    const L = lot(typ, opis.petla, dt, true), k = L.czas / T; if (k > 1.03) throw new Error(`${opis.nazwa}: pętla trwa ${L.czas.toFixed(0)} s, a okres ma ${T} s`);
    luz = T - L.czas; for (let i = 0; i < n; i++) naTrasie(L, drogaPo(L, i * dt * k), X, i * 3);
  } else {
    const loty = [], K = opis.kroki, S = K.filter((q) => !q.przez), cisza = typ.start * 3; let suma = 0;
    for (let i = 0; i < K.length; i++) if (K[i].przez) { const A = K[(i - 1 + K.length) % K.length], B = K[(i + 1) % K.length], L = lot(typ, [[A.x, A.g, A.h], ...K[i].przez, [B.x, B.g, B.h]], dt, false); L.wolniej = max(1, (opis.loty?.[loty.length] ?? 0) / L.czas); L.razem = L.czas * L.wolniej + 2 * cisza; loty.push(L); suma += L.razem; }
    for (const q of S) suma += q.czas; const W = S.reduce((s, q) => s + (q.waga ?? 1), 0); luz = T - suma; if (luz < -1e-6) throw new Error(`${opis.nazwa}: rozkład trwa ${suma.toFixed(0)} s, a okres ma ${T} s`);
    // droga każdego lotu w czasie, rozmyta dzwonem: start i koniec bez szarpnięcia
    for (const L of loty) { const m = ceil(L.razem / .25) + 1, d = new Float64Array(m), w = dzwon(typ.start / .25), h = w.length >> 1, ostra = Float64Array.from({ length: m + 2 * h }, (_, i) => drogaPo(L, ((i - h) * .25 - cisza) / L.wolniej)); for (let i = 0; i < m; i++) { let q = 0; for (let j = 0; j <= 2 * h; j++) q += w[j] * ostra[i + j]; d[i] = q; } d[0] = 0; d[m - 1] = L.dl[L.n]; L.droga = (c) => { const a = min(m - 1.001, max(0, c / .25)), i = a | 0; return d[i] + (d[i + 1] - d[i]) * (a - i); }; }
    trwanie = loty.map((L) => L.czas); let t0 = 0, nr = 0; const odcinki = [];
    for (let i = 0; i < K.length; i++) { const q = K[i]; if (q.przez) { const L = loty[nr++]; odcinki.push({ od: t0, do: t0 + L.razem, L }); t0 += L.razem; } else { const c = q.czas + luz * (q.waga ?? 1) / W; postoje.push([t0, t0 + c, S.indexOf(q)]); odcinki.push({ od: t0, do: t0 + c, q }); t0 += c; } }
    for (let i = 0, j = 0; i < n; i++) { const t = i * dt; while (j < odcinki.length - 1 && t >= odcinki[j].do) j++; const o = odcinki[j]; if (o.L) { const k = o.L.K[naTrasie(o.L, o.L.droga(t - o.od), X, i * 3)]; if (k === k) { kursZadany[i] = k * RAD; waga[i] = -1; } } else { X[i * 3] = o.q.x; X[i * 3 + 1] = o.q.g; X[i * 3 + 2] = o.q.h; kursZadany[i] = o.q.kurs * RAD; waga[i] = -1; } }
  }
  // ── Kurs: w ruchu kierunek jazdy, na postoju zadany; pomiędzy obraca się płynnie ──
  const w3 = (i) => (((i % n) + n) % n) * 3, vx = (i) => (X[w3(i + 1)] - X[w3(i - 1)]) / (2 * dt), vg = (i) => (X[w3(i + 1) + 1] - X[w3(i - 1) + 1]) / (2 * dt), vh = (i) => (X[w3(i + 1) + 2] - X[w3(i - 1) + 2]) / (2 * dt);
  const cel = new Float64Array(n), wg = new Float64Array(n), prog = typ.v * .05 + 1.5;
  for (let i = 0; i < n; i++) { const a = vx(i), b = vg(i); if (waga[i] < 0) { cel[i] = kursZadany[i]; wg[i] = 1; } else { cel[i] = atan2(b, a); wg[i] = gladko(prog, prog * 3, sqrt(a * a + b * b)); } }
  let skad = 0; while (skad < n - 1 && wg[skad] <= .02) skad++;
  // rozwinięcie kąta od próbki `skad` dookoła okresu; `obrot` — ile pełnych obrotów statek robi w okresie
  const u = new Float64Array(n), W = new Float64Array(n); let ost = cel[skad];
  for (let k = 0; k < n; k++) { const i = (skad + k) % n; if (wg[i] > .02) ost = cel[i] + round((ost - cel[i]) / TAU) * TAU; u[k] = ost; W[k] = max(1e-4, wg[i]); }
  const obrot = round((ost - u[0]) / TAU) * TAU, wK = dzwon(typ.skret / dt), hK = wK.length >> 1, kU = new Float64Array(n), kurs = new Float64Array(n);
  for (let k = 0; k < n; k++) { let a = 0, b = 0; for (let j = -hK; j <= hK; j++) { const o = floor((k + j) / n), m = k + j - o * n, q = wK[j + hK] * W[m]; a += q * (u[m] + o * obrot); b += q; } kU[k] = a / b; }
  for (let i = 0; i < n; i++) kurs[i] = i >= skad ? kU[i - skad] : kU[i - skad + n] - obrot;
  // tuż nad miejscem postoju kurs jest dokładnie zadany: obrót zaczyna się dopiero nad pomostem
  if (!opis.petla) for (let i = 0; i < n; i++) for (const q of opis.kroki) if (!q.przez) { const d = hypot(X[i * 3] - q.x, X[i * 3 + 1] - q.g), h = abs(X[i * 3 + 2] - q.h), b = (1 - gladko(typ.nad[0], typ.nad[1], h)) * (1 - gladko(typ.pudlo[3] * .08, typ.pudlo[3] * .4, d)); if (b > 0) { const a = q.kurs * RAD; kurs[i] += (a + round((kurs[i] - a) / TAU) * TAU - kurs[i]) * b; } }
  // ── Pochylenie, przechył, moc ──
  const dK = (i) => ((i + 1 < n ? kurs[i + 1] : kurs[0] + obrot) - (i ? kurs[i - 1] : kurs[n - 1] - obrot)) / (2 * dt), wz = dzwon(max(.8, typ.skret * .35) / dt), hz = wz.length >> 1, pr = new Float64Array(n), po = new Float64Array(n), mo = new Float64Array(n), vv = new Float64Array(n);
  // przy wodzie i nad stanowiskiem statek stoi równo: pochylenie i przechył rosną dopiero w górze
  const dno = opis.petla ? -1e9 : min(...opis.kroki.filter((q) => !q.przez).map((q) => q.h)), rowno = (i) => (opis.petla ? 1 : gladko(4, 60, X[i * 3 + 2] - dno));
  for (let i = 0; i < n; i++) vv[i] = sqrt(vx(i) ** 2 + vg(i) ** 2 + vh(i) ** 2);
  for (let i = 0; i < n; i++) {
    const v = vv[i], a = (vv[(i + 1) % n] - vv[(i - 1 + n) % n]) / (2 * dt), vp = sqrt(vx(i) ** 2 + vg(i) ** 2), [ile, naj] = typ.przechyl;
    pr[i] = max(-naj, min(naj, atan2(vp * dK(i), G) / RAD * ile)) * RAD; po[i] = max(-.16, min(.16, atan2(vh(i), max(vp, 1)) * .55 * gladko(typ.v * .12, typ.v * .45, vp) + a / G * .10)); mo[i] = waga[i] < 0 ? 0 : min(1, .16 + .62 * v / typ.v + max(0, a) / typ.a * .28 + abs(vh(i)) / typ.pion * .14);
  }
  const gl = (A, i) => { let s = 0; for (let j = -hz; j <= hz; j++) s += wz[j + hz] * A[(i + j + n * 8) % n]; return s; };
  for (let i = 0; i < n; i++) { const o = i * POLA; D[o] = X[i * 3]; D[o + 1] = X[i * 3 + 1]; D[o + 2] = X[i * 3 + 2]; D[o + 3] = kurs[i]; D[o + 4] = gl(po, i) * rowno(i); D[o + 5] = gl(pr, i) * rowno(i); D[o + 6] = gl(mo, i); D[o + 7] = sqrt(vx(i) ** 2 + vg(i) ** 2); }
  return { T, dt, n, dane: D, obrot, postoje, luz, loty: opis.petla ? [] : trwanie };
}

/** Miejsca liczb w tablicy położenia: punkt, oś w przód, w prawo (+Y modelu w planie), w górę, prędkość w poziomie, moc napędu. */
export const POZA = Object.freeze({ P: 0, X: 3, Y: 6, Z: 9, V: 12, MOC: 13, ILE: 14 });
/**
 * Położenie na ścieżce w tablicy: wejście `q[0]` — chwila [s], wynik w układzie `POZA`. Liczby chodzą przez tablicę, a nie przez argumenty i pola, bo tędy
 * idzie kilkaset położeń na klatkę, a w V8 każda taka liczba byłaby nowym obiektem.
 */
export function pozaDoTablicy(S, q) {
  const T = S.T, n = S.n, D = S.dane, obrot = S.obrot, t = q[0], c = (t - floor(t / T) * T) / S.dt, i1 = min(n - 1, floor(c)), f = c - i1, i0 = i1 ? i1 - 1 : n - 1, i2 = i1 + 1 < n ? i1 + 1 : 0, i3 = i2 + 1 < n ? i2 + 1 : 0, a = i0 * POLA, b = i1 * POLA, d = i2 * POLA, e = i3 * POLA, u = 1 - f;
  // wagi krzywej trzeciego stopnia (Catmull–Rom)
  const f2 = f * f, f3 = f2 * f, wa = -.5 * f3 + f2 - .5 * f, wb = 1.5 * f3 - 2.5 * f2 + 1, wd = -1.5 * f3 + 2 * f2 + .5 * f, we = .5 * f3 - .5 * f2;
  q[0] = D[a] * wa + D[b] * wb + D[d] * wd + D[e] * we; q[1] = D[a + 1] * wa + D[b + 1] * wb + D[d + 1] * wd + D[e + 1] * we; q[2] = D[a + 2] * wa + D[b + 2] * wb + D[d + 2] * wd + D[e + 2] * we;
  const k = (D[a + 3] - (i0 > i1 ? obrot : 0)) * wa + D[b + 3] * wb + (D[d + 3] + (i2 < i1 ? obrot : 0)) * wd + (D[e + 3] + (i3 < i1 ? obrot : 0)) * we, p = D[b + 4] * u + D[d + 4] * f, r = D[b + 5] * u + D[d + 5] * f;
  const ck = cos(k), sk = sin(k), cp = cos(p), sp = sin(p), cr = cos(r), sr = sin(r), zx = -ck * sp, zg = -sk * sp;
  q[3] = ck * cp; q[4] = sk * cp; q[5] = sp; q[6] = -sk * cr - zx * sr; q[7] = ck * cr - zg * sr; q[8] = -cp * sr; q[9] = zx * cr - sk * sr; q[10] = zg * cr + ck * sr; q[11] = cp * cr; q[12] = D[b + 7] * u + D[d + 7] * f; q[13] = D[b + 6] * u + D[d + 6] * f; return q;
}
const POM = new Float64Array(POZA.ILE);
/** To samo z chwilą `t` w argumencie i wynikiem w polach (`nowaPozaStatku`): dla rdzenia, testów i narzędzi. */
export function pozaNaSciezce(S, t, wy) {
  const q = POM; q[0] = t; pozaDoTablicy(S, q); wy.x = q[0]; wy.g = q[1]; wy.h = q[2]; wy.xx = q[3]; wy.xg = q[4]; wy.xh = q[5]; wy.yx = q[6]; wy.yg = q[7]; wy.yh = q[8]; wy.zx = q[9]; wy.zg = q[10]; wy.zh = q[11]; wy.v = q[12]; wy.moc = q[13]; wy.skala = 1; wy.widac = true; return wy;
}

/** Pasy wody zajęte przez statki z rozkładu: [[x, g, pół szerokości]] co ok. 40 m. Omijają je łodzie laguny (`miasto-b/lodzie/zestaw.py`). */
export function torNaWodzie(R, lustro) {
  const wyn = []; for (const L of R.linie) { const p = STATKI[L.rodzaj].pudlo, pol = p[1] + (L.rodzaj === 'motorowka' ? 26 : 45); for (const S of L.sciezki) { let bx = 1e9, bg = 1e9; for (let i = 0; i < S.n; i++) { const o = i * POLA, x = S.dane[o], g = S.dane[o + 1]; if (S.dane[o + 2] + p[2] > lustro + 34 || hypot(x - bx, g - bg) < 40) continue; bx = x; bg = g; wyn.push([round(x), round(g), round(pol)]); } } }
  return wyn;
}

/** Od tej odległości wzdłuż ringu statki dalekich linii znikają (za nią zawracają poza kadrem) [m planu]. */
export const KONIEC_LINII = 56000;

export function utworzRuch(uklad) {
  const plan = planRuchu(uklad), grupy = new Map(), linie = [];
  for (const L of plan.linie) {
    let sciezki = L.sciezki.map((o) => zbudujSciezke(L.rodzaj, { nazwa: L.nazwa, ...o }, L.T));
    if (L.sznur) { const loty = sciezki[0].loty.map((_, i) => max(...sciezki.map((s) => s.loty[i]))), wolne = 1 + min(...sciezki.map((s) => s.luz - loty.reduce((a, v, i) => a + v - s.loty[i], 0))) * .999 / loty.reduce((a, v) => a + v, 0); for (let i = 0; i < loty.length; i++) loty[i] *= wolne; sciezki = L.sciezki.map((o) => zbudujSciezke(L.rodzaj, { nazwa: L.nazwa, ...o, loty }, L.T)); }
    linie.push({ nazwa: L.nazwa, rodzaj: L.rodzaj, T: L.T, sciezki, ile: L.statki.length });
    for (const [nr, faza, model] of L.statki) { const id = model ?? L.model; let g = grupy.get(id); if (!g) grupy.set(id, g = { id, rodzaj: L.rodzaj, skala: L.skala ?? 1, statki: [] }); g.statki.push({ S: sciezki[nr], faza, linia: L.nazwa }); }
  }
  return {
    plan, linie, idy: [...grupy.keys()], ma: (id) => grupy.has(id), ile: (id) => grupy.get(id)?.statki.length ?? 0, rodzaj: (id) => grupy.get(id).rodzaj, statek: (id, nr) => grupy.get(id).statki[nr],
    /** Położenie statku `nr` modelu `id` w chwili `t` [s]. `wy.skala` = 0 za końcem linii. */
    poza(id, nr, t, wy) {
      const g = grupy.get(id), q = g.statki[nr]; pozaNaSciezce(q.S, t + q.faza, wy); wy.skala = g.skala; wy.widac = wy.x < KONIEC_LINII; return wy;
    }
  };
}
