// DROGA DO MIEJSC W RINGU TERRA NOVY (czysty moduł rdzenia: bez three, DOM i okna). Cięciwa między dwoma miejscami ringu idzie przez domy, a na
// odkrytym torze kanału nie ma, więc TRAVEL TO do stacji kolei, miasta rozrywki i doku prowadzi okręt górą: z kanału ponad dachy, wzdłuż ringu i z
// powrotem w dół nad celem. Jazdę po tej drodze liczy `przelotRingu.js`.
//
// Położenie: `s` [m] po łuku od R01 w kierunku lotu, `b` [m] od osi kanału (kosmos +, miasto i planeta −), `z` [m] w górę, `psi` — kurs względem
// kierunku lotu [rad, dodatni ku kosmosowi]. Droga to suma ruchów po osiach, każdy z łagodnym początkiem i końcem, więc prędkość nigdy nie skacze.
//
// GDZIE COŚ STOI mówią stałe `BRYLY` (góra budowli w pasach przekroju, dachy nad osią kanału), zmierzone na polu brył ringu. Test `tests/drogaRingu.test.mjs`
// prowadzi drogi przez samo pole, gdy jest w repozytorium. Nowa budowla nad kanałem albo wyższa od dachów miasta = poprawka tutaj.
import { WLOT_21, bramaWPrzerwie21, lukBramy21, najblizszaBrama21, planBram21 } from '../../game/ringStocznia/bramy21.js';
import { krawedzTarasu21, rozwiniecie21 } from '../../game/ringStocznia/dzielnice21.js';
import { HALA_C21, PORTY_C21 } from '../../game/ringStocznia/orbita21.js';

/** Przekrój ringu [m]. Wysokości to najwyższe punkty budowli na całym obwodzie obu planet. */
export const BRYLY = Object.freeze({
  dach: 9340,                       // dachy i Korony miasta, od krawędzi okapu ku planecie
  okap: -9900,                      // `b` krawędzi dachu razem z konsolami
  porty: 4700,                      // porty, suwnice, hala C, rozrywka: wszystko od okapu po kosmos
  brama: 7150,                      // Brama toru nad kanałem i obok niego
  tor: 1800,                        // odkryty tor między miastami
  zew: 15100, wew: -22100,          // skrajne nabrzeża i pancerz
  spod: -5600,
  // Dachy nad osią kanału: [początek, koniec, góra], drogi od R01 (tunel pod dworcem, hala C). Bramę dokłada `utworzRingLotu`.
  tunel: Object.freeze([9640, 14200, 2400]), hala: Object.freeze([-8520, 8530, 3150]), lukBramy: Object.freeze([-20, 2470, 7150])
});

export const PRZELOT = Object.freeze({
  pas: 600,                         // [m] tyle od osi kanału okręt może mieć po drodze w górę i w dół
  wysoko: 12000, naMetr: .0095, najwyzej: 30000,   // [m] wysokość nad ringiem: rośnie z długością drogi, żeby daleki przelot pokazywał cały ring
  nisko: 2400,                      // [m] między dwoma miejscami po stronie kosmosu
  kanalem: 30000,                   // [m] bliżej okręt leci samym kanałem, jeśli nic go nie przykrywa
  podejscie: 6500,                  // [m] ostatni odcinek dziobem do celu, gdy okręt nadlatuje z innej strony
  aS: 1000, aB: 620, aZ: 950, aKanalu: 420, aPodejscia: 270, aWylotu: 900, vWylotu: 2600,     // [m/s², m/s] szczyt przyspieszenia i prędkości ruchów
  czas: Object.freeze([16, 36, .38]), // [s] długi przelot: 16 + 36 · (droga / 1900 km)^0,38
  zejscie: .42,                     // część czasu przelotu, na której okręt schodzi
  dalej: 3e6,                       // [m] dłuższa droga po ringu idzie skokiem obok planety
  przyRingu: 60000,                 // [m] od osi kanału: bliżej okręt leci od razu nad ringiem, dalej najpierw skokiem do punktu wlotu
  wlot: Object.freeze({ b: 26000, z: 18000, wstecz: 14000 }),       // [m] punkt wlotu przybysza z daleka: od strony kosmosu, nad ringiem
  obrot: 42, aObrot: 34             // [°/s, °/s²]
});

const DEG = Math.PI / 180, T0 = PRZELOT;
const zawin = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Czas ruchu o `d` metrów, w którym przyspieszenie nie przekracza `a`. */
const czas = (d, a) => Math.sqrt(5.78 * Math.abs(d) / a);
/** Obrót o kąt `k` [rad] z ograniczonym tempem [s]. */
export function czasObrotu(k) { const d = Math.abs(k) / DEG, g = T0.obrot * T0.obrot / T0.aObrot; return d > g ? d / T0.obrot + T0.obrot / T0.aObrot : 2 * Math.sqrt(d / T0.aObrot); }

/**
 * Ring dla lotu. `d` — same liczby ze strony (`daneRingu`): { x, y (środek w układzie fizyki), r, kat, krok, obwod, liczba, przerwa: [od, do] | null, planeta }.
 */
export function utworzRingLotu(d) {
  const o = { r: d.r, kat: d.kat, krok: d.krok, obwod: d.obwod, liczba: d.liczba, przerwa: d.przerwa ? { od: d.przerwa[0], do: d.przerwa[1] } : null };
  o.wloty = planBram21(o);
  const B = BRYLY, dachy = [[...B.tunel], [HALA_C21 + B.hala[0], HALA_C21 + B.hala[1], B.hala[2]]];
  if (o.przerwa) { const sA = o.przerwa.od * o.krok; dachy.push([sA + B.lukBramy[0], sA + B.lukBramy[1], B.lukBramy[2]]); }
  return { ...d, o, u: rozwiniecie21(o), dachy, zew: d.r + B.zew + 2000 };
}

/** Punkt fizyki → miejsce w ringu, `s` w (−pół obwodu, pół obwodu]. */
export function naRing(R, x, y, z, wy) {
  const dx = x - R.x, dy = y - R.y, a = Math.atan2(dy, dx), s = (R.kat - a) * R.r;
  wy.s = s - R.obwod * Math.round(s / R.obwod); wy.b = Math.sqrt(dx * dx + dy * dy) - R.r; wy.z = z; wy.kurs0 = a - Math.PI / 2;
  return wy;
}
/** Miejsce w ringu → punkt fizyki i kurs lotu w tym miejscu. */
export function zRingu(R, s, b, z, wy) {
  const a = R.kat - s / R.r, r = R.r + b;
  wy.x = R.x + r * Math.cos(a); wy.y = R.y + r * Math.sin(a); wy.z = z; wy.kurs = a - Math.PI / 2;
  return wy;
}
export const wPrzerwie = (R, s) => !!R.o.przerwa && s > R.o.przerwa.od * R.krok && s < R.o.przerwa.do * R.krok;

/** Dach nad osią kanału w miejscu `s` albo null; `zapas` [m] — ile okręt wystaje przed i za środek. */
export function dachKanalu(R, s, zapas) {
  for (const D of R.dachy) if (s > D[0] - zapas && s < D[1] + zapas) return D;
  return null;
}

/** Najniższa bezpieczna wysokość środka okrętu nad budowlami w (s, b); −Infinity, gdy obok ringu. `pol` — połowa długości okrętu. */
export function sufit(R, s, b, pol) {
  const B = BRYLY, nad = .6 * pol + 260;
  if (b > B.zew + pol + 150 || b < B.wew - pol - 150) return -Infinity;
  if (b < B.okap + pol + 100) return B.dach + nad;
  const L = R.dachy[2];
  if (L && s > L[0] - pol - 900 && s < L[1] + pol + 900) return B.brama + nad;
  return (wPrzerwie(R, s) ? B.tor : B.porty) + nad;
}

const _g = {};
/**
 * Skąd najpierw trzeba wylecieć, żeby nad okrętem było niebo: lista miejsc { s, b, z } po kolei, pusta pod gołym niebem. Przejście bramy G, pochylnia
 * portu, hala C, tunel pod dworcem, łuk Bramy toru, dach miasta, spód ringu.
 */
export function wyloty(R, p, pol) {
  const B = BRYLY, nad = .6 * pol + 260, { s, b, z } = p, W = WLOT_21, naZewnatrz = B.zew + pol + 300, lista = [];
  if (z < B.spod + 2400 && b > B.wew - pol && b < B.zew + pol) return [{ s, b: naZewnatrz + 1200, z }];
  // pod krawędzią nabrzeży
  if (b > 11500 && b < B.zew + pol && z < -900) return [{ s, b: naZewnatrz + 600, z }];
  const L = R.dachy[2], H = R.dachy[1], wHali = s > H[0] && s < H[1] && z < 2700, wBok = (os, polSzer, koniec, gora) => Math.abs(s - os) < polSzer && b > 1650 && b < koniec + pol && z < gora;
  // przejścia w poprzek ringu: bliżej w kosmos albo do kanału
  const i = najblizszaBrama21(R.o, s), poprzeczne = !bramaWPrzerwie21(R.o, i) && wBok(lukBramy21(R.o, i), W.polSzerokosci, W.koniec, W.gora + 300)
    || wBok(3110, 1300, 12680, 2700) || wBok(-3110, 1300, 12680, 2700) || wBok(PORTY_C21.H02, 1500, 14300, 1300) || wBok(PORTY_C21.M03, 1500, 14300, 1300) || wBok(PORTY_C21.P04, 1500, 14300, 1300);
  if (poprzeczne) return [{ s, b: b > 6200 ? naZewnatrz : 0, z: Math.max(-250, Math.min(250, z)) }];
  if (wBok(HALA_C21, 2200, 18000, 3000) && b > 4600) return [{ s, b: 18000 + pol + 200, z }];
  // przy Bramie toru, obok kanału: wzdłuż ringu, spod jej skrzydeł
  if (L && Math.abs(b) >= 1750 && b > B.okap && b < 9000 && z < L[2] && s > L[0] - pol - 100 && s < L[1] + pol + 100)
    return [{ s: s < (L[0] + L[1]) / 2 ? L[0] - pol - 320 : L[1] + pol + 320, b, z: Math.max(z, 700) }];
  const D = (Math.abs(b) < 1750 || wHali && Math.abs(b) < 4600) && dachKanalu(R, s, pol + 120);
  if (D && z < D[2] - 400) {
    // pod Bramą toru zawsze do kanału miasta: po drugiej stronie jest już tylko szyna
    const zaBrama = D === L && s > D[1], tyl = D[0] - pol - 320, przod = D[1] + pol + 320, cel = zaBrama || D !== L && przod - s < s - tyl ? przod : tyl, zK = Math.max(zaBrama ? 200 : -700, Math.min(450, z));
    if (Math.abs(b) > 350 || zK !== z) lista.push({ s, b: 0, z: zK });
    lista.push({ s: cel, b: 0, z: zK });
    return lista;
  }
  // przy ścianie kanału: najpierw od niej
  if (Math.abs(b) > 650 && Math.abs(b) < 1750 && z > -2300 && z < 2500) return [{ s, b: Math.sign(b) * 500, z }];
  if (b < B.okap + pol + 100 && b > B.wew - pol && !wPrzerwie(R, s)) {
    const K = krawedzTarasu21(R.u, s, _g), bokiem = Math.max(-8900 + Math.max(0, pol - 913), K.przod + pol + 300);
    if (K.f > .12 && b < K.przod + pol + 200 && z < K.dach && b > K.tyl) {
      const zK = Math.max(z, Math.min(1500, K.dach - 844 * K.h - nad - 200));
      if (zK > z + 150) lista.push({ s, b, z: zK });
      lista.push({ s, b: bokiem, z: zK });
    }
  }
  return lista;
}

/** Czy środek okrętu w (s, b, z) ma wokół siebie wolne miejsce: obok ringu, ponad budowlami albo w otwartym słupie nad kanałem, startem i celem. */
export function wolneMiejsce(R, s, b, z, pol, P0 = null, P1 = null) {
  if (z >= sufit(R, s, b, pol)) return true;
  if (P0 && Math.abs(s - P0.s) < 420 && Math.abs(b - P0.b) < 420 && z > P0.z - 100) return true;
  if (P1) { const c = Math.cos(P1.psi), n = Math.sin(P1.psi), wzdluz = (s - P1.s) * c + (b - P1.b) * n, bok = Math.abs((b - P1.b) * c - (s - P1.s) * n); if (bok < 420 && wzdluz < 420 && wzdluz > -P1.dojazd && z > P1.z - 100) return true; }
  if (Math.abs(b) > T0.pas || z < -950) return false;
  const D = dachKanalu(R, s, pol + 100);
  if (D) return z >= D[2] + .6 * pol + 200;
  return !wPrzerwie(R, s) || z > BRYLY.tor + .6 * pol;
}

/** Ruchy drogi: `R[i]` = [oś 0 s · 1 b · 2 z, od [s], trwa [s], ile [m]]. */
export function utworzPlan() { return { od: [0, 0, 0], v: [0, 0, 0], Tv: 0, ruchy: [], T: 0, tWylot: 0, tCel: 0, kier: 1, wylot: 0, cel: null, H: 0, dlugosc: 0, kanalem: false, wDoku: false, zla: false, pol: 900 }; }

/** Położenie i prędkość w chwili `t` drogi → wy.p, wy.v (s, b, z). Bez alokacji. */
export function miejsceNaDrodze(P, t, wy) {
  const p = wy.p, v = wy.v, Tv = P.Tv;
  p[0] = P.od[0]; p[1] = P.od[1]; p[2] = P.od[2]; v[0] = v[1] = v[2] = 0;
  if (Tv > 0) {      // prędkość, z którą okręt zaczął, gaśnie łagodnie
    const u = Math.min(1, t / Tv), u4 = u * u * u * u, d = Tv * (u - u4 * (2.5 - 3 * u + u * u)), h = 1 - u * u * u * (10 - 15 * u + 6 * u * u);
    for (let q = 0; q < 3; q++) { p[q] += P.v[q] * d; v[q] += P.v[q] * h; }
  }
  for (let i = 0; i < P.ruchy.length; i++) {
    const m = P.ruchy[i], u = (t - m[1]) / m[2], q = m[0];
    if (u <= 0) continue;
    if (u >= 1) { p[q] += m[3]; continue; }
    p[q] += m[3] * u * u * u * (10 - 15 * u + 6 * u * u); v[q] += m[3] / m[2] * 30 * u * u * (1 - u) * (1 - u);
  }
  return wy;
}

const nowy = () => ({ p: [0, 0, 0], v: [0, 0, 0] });

/**
 * Plan drogi. `start` { s, b, z, psi, vs, vb, vz } — prawdziwe miejsce i prędkość okrętu, `cel` { s, b, z, psi, dojazd? } — gdzie i dziobem dokąd ma
 * stanąć, `pol` — połowa długości okrętu [m]. Zwraca plan dla `miejsceNaDrodze`.
 */
export function planujPrzelot(R, start, cel, pol) {
  const P = utworzPlan(), v0 = Math.sqrt(start.vs ** 2 + start.vb ** 2 + start.vz ** 2), r = P.ruchy;
  P.pol = pol; P.cel = { ...cel, dojazd: cel.dojazd ?? 1800, s: cel.s - R.obwod * Math.round((cel.s - start.s) / R.obwod) };
  P.od = [start.s, start.b, start.z];
  if (v0 > 4) { P.v = [start.vs, start.vb, start.vz]; P.Tv = v0 < 800 ? 1.4 : 3.6; }
  const p = { s: start.s + P.v[0] * P.Tv / 2, b: start.b + P.v[1] * P.Tv / 2, z: start.z + P.v[2] * P.Tv / 2 }, C = P.cel;
  // w osi doku, tuż przed celem albo za nim: prosto do niego
  const osC = Math.cos(C.psi), osN = Math.sin(C.psi), wzdluz = (p.s - C.s) * osC + (p.b - C.b) * osN, wBok = Math.abs((p.b - C.b) * osC - (p.s - C.s) * osN);
  if (Math.abs(osN) > .7 && wBok < 320 && Math.abs(wzdluz) < 9000 && Math.abs(p.z - C.z) < 700) {
    const trwa = Math.max(2.5, czas(wzdluz, T0.aPodejscia), czas(wBok, 150), czas(p.z - C.z, 150));
    r.push([0, 0, trwa, C.s - p.s], [1, 0, trwa, C.b - p.b], [2, 0, trwa, C.z - p.z]);
    P.tCel = 0; P.wDoku = true; P.T = Math.max(trwa, czasObrotu(zawin(C.psi - start.psi)) + .4); P.dlugosc = Math.abs(wzdluz);
    return P;
  }
  let t = 0, koniecWylotu = 0;
  for (const w of wyloty(R, p, pol)) {
    const d = Math.max(Math.abs(w.s - p.s), Math.abs(w.b - p.b), Math.abs(w.z - p.z)), trwa = Math.max(1.5, czas(d, T0.aWylotu), 1.875 * d / T0.vWylotu);
    if (w.s !== p.s) r.push([0, t, trwa, w.s - p.s]); if (w.b !== p.b) r.push([1, t, trwa, w.b - p.b]); if (w.z !== p.z) r.push([2, t, trwa, w.z - p.z]);
    P.wylot += d; koniecWylotu = t + trwa; t += .8 * trwa; p.s = w.s; p.b = w.b; p.z = w.z;
  }
  P.tWylot = t;
  const L = Math.abs(C.s - p.s), obok = BRYLY.zew + pol + 150, c = Math.cos(C.psi), n = Math.sin(C.psi), start1 = { ...p };
  P.dlugosc = Math.sqrt(L * L + (C.b - p.b) ** 2);
  // blisko siebie w otwartym kanale: prosto nim, bez wznoszenia
  const w0 = Math.min(p.s, C.s), w1 = Math.max(p.s, C.s);
  if (Math.abs(p.b) < T0.pas + 300 && Math.abs(C.b) < T0.pas && Math.abs(p.z) < 900 && L < T0.kanalem && !wPrzerwie(R, p.s) && !R.dachy.some((D) => D[1] > w0 - pol && D[0] < w1 + pol)) {
    const trwa = Math.max(2.5, czas(L, T0.aKanalu), czas(C.b - p.b, 150), czas(C.z - p.z, 150)), obr = L > 60 ? czasObrotu(zawin((C.s > p.s ? 0 : Math.PI) - start.psi)) : 0, ts = t + .5 * obr;
    P.kanalem = true; P.kier = C.s >= p.s ? 1 : -1; P.T = ts + trwa;
    r.push([0, ts, trwa, C.s - p.s], [1, ts, trwa, C.b - p.b], [2, ts, trwa, C.z - p.z]);
    P.tCel = L > 60 ? P.T - czasObrotu(P.kier > 0 ? C.psi : Math.PI - C.psi) - .4 : ts; P.T = Math.max(P.T, P.tCel + czasObrotu(C.psi) + .4);
    return P;
  }
  // ostatni odcinek dziobem do celu, chyba że okręt i tak nadlatuje z tej strony
  const kier0 = C.s >= p.s ? 1 : -1, zTylu = kier0 * c < .7, A = zTylu ? T0.podejscie : 0, sA = C.s - A * c, bA = C.b - A * n, kier = sA >= p.s ? 1 : -1, D = Math.abs(sA - p.s);
  const bokiem = p.b > obok && bA > obok, bP = bokiem ? Math.max(p.b, bA) : 0;
  const H = Math.max(p.z, bokiem ? T0.nisko : Math.min(T0.najwyzej, T0.wysoko + T0.naMetr * D));
  const Ts = Math.max(2, Math.min(czas(D, bokiem ? 420 : T0.aS), T0.czas[0] + T0.czas[1] * (D / 1.9e6) ** T0.czas[2])), Tu = H > p.z ? Math.max(1.5, czas(H - p.z, T0.aZ)) : 0;
  const Tb1 = Math.max(.01, czas(bP - p.b, T0.aB)), Tb2 = Math.max(.01, czas(bA - bP, T0.aB)), Ta = A ? czas(A, T0.aPodejscia) : 0, Td = Math.max(T0.zejscie * Ts, czas(H - C.z, .75 * T0.aZ));
  const obrot = czasObrotu(zawin((kier > 0 ? 0 : Math.PI) - start.psi));
  P.kier = kier; P.H = H;
  let wczesnie = t + Math.min(2, .35 * obrot), wyzej = 0;
  const ile = r.length, wy = nowy(), dt = .05;
  // Okręt rusza w bok i wzdłuż ringu dopiero, gdy jest dość wysoko, a schodzi, gdy pod nim jest już tylko cel: chwile przesuwa się, aż droga jest wolna.
  for (let proba = 0; proba < 160; proba++) {
    r.length = ile;
    const tm = wczesnie + Ts, tb2 = Math.max(wczesnie + Tb1 * .8, tm - .85 * Tb2), ta = Math.max(tm - .5 * Ta, bA === bP ? 0 : tb2 + .6 * Tb2), T = Math.max(tm, A ? ta + Ta : 0, bA === bP ? 0 : tb2 + Tb2, t + .7 * Tu + Td) + wyzej;
    if (Tu) r.push([2, t, Tu, H - p.z]);
    r.push([0, wczesnie, Ts, sA - p.s]);
    if (bP !== p.b) r.push([1, wczesnie, Tb1, bP - p.b]);
    if (bA !== bP) r.push([1, tb2, Tb2, bA - bP]);
    if (A) { r.push([0, ta, Ta, A * c], [1, ta, Ta, A * n]); }
    r.push([2, T - Td, Td, C.z - H]);
    P.T = T; P.tCel = A ? ta + .1 * Ta : T - czasObrotu(zawin(C.psi - (kier > 0 ? 0 : Math.PI))) - 1.4;
    let zle = -1;
    for (let q = koniecWylotu; q < T; q += dt) { miejsceNaDrodze(P, q, wy); if (!wolneMiejsce(R, wy.p[0], wy.p[1], wy.p[2], pol, start1, C)) { zle = q; break; } }
    if (zle < 0) return P;
    if (zle < t + Tu || zle < wczesnie + .3 * Ts) wczesnie += .3; else wyzej += .3;
  }
  P.zla = true;      // nie powinno się zdarzyć: pilnuje tego test ze wszystkich miejsc startu
  return P;
}

/** Punkt wlotu dla okrętu z daleka: nad ringiem, od strony kosmosu, za plecami celu. */
export function miejsceWlotu(cel) {
  const W = T0.wlot, c = Math.cos(cel.psi), n = Math.sin(cel.psi);
  return Math.abs(c) > .5 ? { s: cel.s - W.wstecz * c, b: W.b, z: W.z } : { s: cel.s, b: cel.b - 24000 * n, z: 9000 };
}

/**
 * Pierwszy odcinek skoku, gdy okręt jest bliżej planety niż ring (np. tuż po starcie z gruntu): w górę ponad ring, na zewnątrz jego strefy. null — nie trzeba.
 */
export function ponadRing(R, x, y, z) {
  const dx = x - R.x, dy = y - R.y, h = Math.sqrt(dx * dx + dy * dy), k = 20 * DEG, r = 1.06 * R.zew;
  if (h * h + z * z > R.zew * R.zew) return null;
  const c = h > 1 ? dx / h : 1, n = h > 1 ? dy / h : 0;
  return { x: R.x + r * Math.cos(k) * c, y: R.y + r * Math.cos(k) * n, z: (z < -20000 ? -1 : 1) * r * Math.sin(k) };
}
