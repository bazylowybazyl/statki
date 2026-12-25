// ============================================================
// RADAR 3D KOKPITU — RZUT DYSKU, SKALA WYSOKOŚCI, OKRĘGI PRZYCIĘTE DO DYSKU (moduł czysty).
//
// Dysk = płaszczyzna na wysokości własnego okrętu, promień dysku = zasięg radaru. Oko stoi przed dyskiem (bliżej gracza)
// i nad nim; płaszczyzna obrazu jest PIONOWA (jak kadr aparatu z korektą zbieżności), więc nóżki kontaktów są na ekranie
// dokładnie pionowe — kreska stoi na całym pikselu i jest ostra — a okręgi dysku są prawdziwymi elipsami o wzorze zwartym.
//   punkt (X w prawo, Y w głąb, Z w górę) [promienie dysku]:  d = D + Y,  x = cx + F · X / d,  y = yh + F · (h − Z) / d
//   punkt dysku pod pikselem (Z = 0):                          d = F · h / (y − yh),  Y = d − D,  X = (x − cx) · d / F
//   okrąg o promieniu ρ wokół środka:  y0 = yh + F · h · D / (D² − ρ²),  a = F · ρ / √(D² − ρ²),  b = F · h · ρ / (D² − ρ²)
// ============================================================

/** Geometria w jednostkach projektu dysku i w promieniach dysku. */
export const DYSK = Object.freeze({
  oko: 6,          // odległość oka od środka dysku [promienie] — im mniej, tym mocniejsza perspektywa
  polos: 101,      // pozioma półoś dysku
  wysokosc: 74,    // wysokość dysku na ekranie (skraj bliższy − dalszy)
  srodek: 79,      // y środka dysku (własnego okrętu), gdy kadr nie podaje swojego
  nozka: 27        // najdłuższa nóżka przy środku dysku
});

/** Skala wysokości: od `z0` j. zaczyna się ściskanie, `zMax` j. = pełna nóżka. */
export const WYSOKOSC = Object.freeze({ z0: 30, zMax: 4000 });

const LOG_MAX = Math.log1p(WYSOKOSC.zMax / WYSOKOSC.z0);

/**
 * Różnica wysokości [j.] → długość nóżki jako ułamek najdłuższej, −1…1: logarytm, więc ±60 j. widać (0,22), a ±1000 j.
 * (0,72) i ±3000 j. (0,94) dalej się różnią. Ponad `zMax` — pełna nóżka.
 */
export function scisnijWysokosc(dz) {
  const v = Math.log1p(Math.abs(dz) / WYSOKOSC.z0) / LOG_MAX;
  const w = v < 1 ? v : 1;
  return dz < 0 ? -w : w;
}

/** Rzut dla kadru: `u` — px na jednostkę projektu, `cx` — środek płótna w poziomie. Obiekt trwały (`out`). */
export function ustawRzut(kadr, out = {}) {
  const g = DYSK, D = g.oko, u = kadr.u;
  out.D = D;
  out.F = g.polos * u * Math.sqrt(D * D - 1);
  out.h = g.wysokosc * u * (D * D - 1) / (2 * out.F);
  out.cx = kadr.srodek ? kadr.srodek.x : kadr.kolo.x;
  out.cy = kadr.srodek ? kadr.srodek.y : g.srodek * u;
  out.yh = out.cy - out.F * out.h / D;
  out.H = g.nozka * u * D / out.F;     // wysokość pełnej nóżki [promienie dysku]
  out.R = g.polos * u;                 // px na promień dysku przy środku (w poziomie, w przybliżeniu)
  return out;
}

/** Punkt dysku (X, Y w promieniach) i wysokość `w` (ułamek nóżki, −1…1) → out.x, out.y [px], out.s (skala: 1 przy środku). */
export function rzutuj(r, X, Y, w, out) {
  const k = r.F / (r.D + Y);
  out.x = r.cx + X * k;
  out.y = r.yh + (r.h - w * r.H) * k;
  out.s = r.D / (r.D + Y);
  return out;
}

/** Kąt na ekranie kierunku (vX, vY) płaszczyzny w punkcie (X, Y) dysku — obrót klina myśliwca i grota rakiety. */
export function katNaEkranie(r, X, Y, vX, vY) {
  const d = r.D + Y;
  return Math.atan2(-(r.h / d) * vY, vX - X * vY / d);
}

/** Piksel → punkt dysku (out.X, out.Y w promieniach); false nad horyzontem. */
export function naDysk(r, x, y, out) {
  const q = y - r.yh;
  if (!(q > 1e-6)) { out.X = 0; out.Y = Infinity; return false; }
  const d = r.F * r.h / q;
  out.X = (x - r.cx) * d / r.F;
  out.Y = d - r.D;
  return true;
}

/** Elipsa okręgu o promieniu `ro` (promienie dysku) wokół własnego okrętu: out.y (środek), out.a, out.b [px]. */
export function elipsa(r, ro, out) {
  const m = r.D * r.D - ro * ro;
  out.y = r.yh + r.F * r.h * r.D / m;
  out.a = r.F * ro / Math.sqrt(m);
  out.b = r.F * r.h * ro / m;
  return out;
}

/**
 * Koło (środek X, Y, promień ρ — promienie dysku) wobec dysku jednostkowego. Zwraca out.stan:
 *   0 — poza dyskiem, 1 — całe w dysku, 2 — przykrywa cały dysk, 3 — przecina brzeg.
 * Przy 3: łuk KOŁA leżący w dysku [a0, a1] (kąty wokół środka koła) i łuk BRZEGU leżący w kole [b0, b1] (kąty wokół środka
 * dysku), oba przeciwnie do zegara w układzie X w prawo, Y w głąb. Wielkie koła (planeta o promieniu 12 zasięgów) liczą
 * się bez rzutowania punktów spoza dysku — tam perspektywa nie ma sensu.
 */
export function koloWDysku(X, Y, ro, out) {
  const d = Math.sqrt(X * X + Y * Y);
  out.a0 = 0; out.a1 = Math.PI * 2; out.b0 = 0; out.b1 = 0;
  if (!(ro > 0) || d >= 1 + ro) { out.stan = 0; return out; }
  if (d + ro <= 1) { out.stan = 1; return out; }
  if (ro >= 1 + d) { out.stan = 2; return out; }
  const p = (d * d + ro * ro - 1) / (2 * d * ro), q = (d * d + 1 - ro * ro) / (2 * d);
  const a = Math.acos(p > 1 ? 1 : p < -1 ? -1 : p), b = Math.acos(q > 1 ? 1 : q < -1 ? -1 : q);
  const doDysku = Math.atan2(-Y, -X), doKola = Math.atan2(Y, X);
  out.a0 = doDysku - a; out.a1 = doDysku + a;
  out.b0 = doKola - b; out.b1 = doKola + b;
  out.stan = 3;
  return out;
}
