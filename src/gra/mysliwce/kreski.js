// ============================================================
// NOWA GRA — KRESKI WYSOKOŚCI OKRĘTÓW (moduł czysty: bez three, DOM i okna; testy `tests/kreskiWysokosci.test.mjs`).
// Słowa użytkownika (2026-12-16, o kreskach myśliwców): „zostawic kreski i dodac kreski do statkow”.
//
// Każdy okręt (gracz i pozostałe) dostaje pionową kreskę od środka kadłuba do PŁASZCZYZNY STARTU (ta sama co kreski
// maszyn — `zRef` lustra myśliwców = `sc.zStartu`) i znak u stopy: odcinek wzdłuż kursu (dłuższy ku dziobowi — widać,
// w którą stronę okręt stoi) i krótką poprzeczkę w punkcie stopy. Barwa strony jak u maszyn (gracz i sojusznik —
// niebieska, wróg — czerwona), neutralny — stonowany bursztyn; stronę daje `stronaInterfejsu` (`interfejs/encje.js`).
// PRÓG: kreska chowałaby się w kadłubie, gdy |Δz| ≤ pół wysokości kadłuba — do progu + `zapas` jej nie ma, potem narasta
// gładko (smoothstep) na drodze `narost`. Okręt zniszczony — bez kreski.
// Rysuje je obraz myśliwców (`obraz.js`) w TEJ SAMEJ siatce `LineSegments` co kreski maszyn (zero dodatkowych rysunków),
// pozycje względem punktu odniesienia siatki (punkt gracza w fizyce — małe liczby w f32), barwa addytywnie (jasność × barwa,
// pod progiem bloomu). Obraz nie zmienia wyniku gry.
// ============================================================

export const KRESKI_OKRETOW = Object.freeze({
  pion: 0.2,             // jasność kreski pionowej (addytywnie, × barwa; < próg bloomu ~0,9)
  stopa: 0.32,           // jasność znaku u stopy
  przod: 0.32,           // odcinek kursu: ku dziobowi [× długość kadłuba] od stopy
  tyl: 0.18,             //   ku rufie
  poprzeczka: 0.06,      // pół szerokości poprzeczki [× długość kadłuba]
  zapas: 10,             // [j.] ponad pół wysokości kadłuba, zanim kreska zacznie narastać
  narost: 0.6,           // droga narastania [× pół wysokości kadłuba] …
  narostMin: 30,         //   … nie krótsza niż [j.]
  skokTau: 0.25,         // [s] wygaszanie / powrót przy skoku i hipercruisie gracza
  barwy: Object.freeze({
    swoj: Object.freeze([0.24, 0.75, 1.0]),
    wrog: Object.freeze([1.0, 0.29, 0.25]),
    neutralny: Object.freeze([0.9, 0.66, 0.34])
  })
});

/** Odcinki na okręt (pion + kurs + poprzeczka). */
export const ODCINKI_OKRETU = 3;

/** Barwa kreski dla strony interfejsu ('gracz' | 'sojusznik' | 'wrog' | 'neutralny'). */
export function barwaKreski(strona, T = KRESKI_OKRETOW) {
  return strona === 'gracz' || strona === 'sojusznik' ? T.barwy.swoj : strona === 'wrog' ? T.barwy.wrog : T.barwy.neutralny;
}

/** Widoczność kreski (0..1) z wysokości nad płaszczyzną `dz` i wysokości kadłuba `wys` (z1 − z0). */
export function progKreski(dz, wys, T = KRESKI_OKRETOW) {
  const a = dz < 0 ? -dz : dz, h = (wys > 0 ? wys : 0) * 0.5;
  const p0 = h + T.zapas, d = Math.max(T.narostMin, h * T.narost);
  const t = (a - p0) / d;
  if (!(t > 0)) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}

/** Bufory kreski pośrednio (bez alokacji). */
function odcinek(P, C, k, x0, y0, z0, x1, y1, z1, kol, a) {
  const o = k * 6;
  P[o] = x0; P[o + 1] = y0; P[o + 2] = z0; P[o + 3] = x1; P[o + 4] = y1; P[o + 5] = z1;
  const r = kol[0] * a, g = kol[1] * a, b = kol[2] * a;
  C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = r; C[o + 4] = g; C[o + 5] = b;
  return k + 1;
}

/**
 * Kreska jednego okrętu → odcinki `P` (pozycje, 6 liczb na odcinek) i `C` (barwy) od indeksu `k`; zwraca nowy indeks.
 * d = { x, y, z (środek okrętu, fizyka — rama obrazu), yaw (kurs fizyki), dlugosc, wys (z1 − z0), strona, zniszczony };
 * o = { x, y, z } — punkt odniesienia siatki (fizyka); zPl — płaszczyzna startu; mnoz — dodatkowy mnożnik (skok gracza);
 * maks — pojemność buforów w odcinkach (brak miejsca na cały znak → bez kreski).
 */
export function kreskaOkretu(P, C, k, maks, d, o, zPl, mnoz = 1, T = KRESKI_OKRETOW) {
  if (!d || d.zniszczony || !(mnoz > 0) || k + ODCINKI_OKRETU > maks) return k;
  const dz = d.z - zPl;
  const w = progKreski(dz, d.wys, T) * mnoz;
  if (!(w > 0)) return k;
  const kol = barwaKreski(d.strona, T);
  const bx = d.x - o.x, by = d.y - o.y, bz = d.z - o.z, fz = zPl - o.z;
  const L = d.dlugosc > 0 ? d.dlugosc : 0;
  const cx = Math.cos(d.yaw || 0), sy = Math.sin(d.yaw || 0);
  const ap = T.pion * w, as = T.stopa * w;
  k = odcinek(P, C, k, bx, by, bz, bx, by, fz, kol, ap);
  const p = T.przod * L, t = T.tyl * L, q = T.poprzeczka * L;
  k = odcinek(P, C, k, bx - cx * t, by - sy * t, fz, bx + cx * p, by + sy * p, fz, kol, as);
  k = odcinek(P, C, k, bx + sy * q, by - cx * q, fz, bx - sy * q, by + cx * q, fz, kol, as);
  return k;
}

/** Wygaszanie przy skoku / hipercruisie gracza: blokada z migawki napędu (`fiz.napedStan`) — jak kadr bitwy. */
export function napedBlokujeKreski(st) {
  if (!st) return false;
  const w = st.warp, h = st.hiper;
  if (w && ((w.state && w.state !== 'idle') || w.slide || w.exitSlide || w.exitRamp)) return true;
  return !!(h && h.state && h.state !== 'idle');
}

/** Krok mnożnika skoku (wykładniczo, stała `tau`); dt ≤ 0 — bez zmiany. */
export function krokMnoznika(m, cel, dt, tau = KRESKI_OKRETOW.skokTau) {
  if (!(dt > 0)) return m;
  const v = m + (cel - m) * (1 - Math.exp(-dt / tau));
  return Math.abs(cel - v) < 1e-3 ? cel : v;
}
