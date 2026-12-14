// ============================================================
// NOWA GRA — RZUT HUD-u (moduł czysty: bez three, DOM i okna).
//
// Jeden obiekt `view` dla wszystkich nakładek interfejsu (skan X, kwadraty IFF, znaczniki krawędzi, celownik, karta
// celu) — kontrakt audytu (`docs/nowa-gra/AUDYT-interfejs-skaner-2026-12-13.md` § 2.2): `project(x, y, out, z)` →
// { x, y, depth } w px CSS kadru (depth ≤ 0 — za kamerą), `screenToWorld(sx, sy, out, z)` → punkt płaszczyzny na wysokości
// z, `screenAngle(kąt)`, `circle()` (zawsze null — koło rysuje się łamaną z rzutów), `poseOf(e)`.
// Wejście: UKŁAD GRY (x w prawo, y w dół) + WYSOKOŚĆ z; scena = (x, −y, z) (`uklad.js`).
// JEDNA KAMERA (decyzja użytkownika 2026-12-13): perspektywa w stanie zablokowanym i wolnym — rzut i promień WYŁĄCZNIE
// przez czyste funkcje kamery gry `rzutNaEkran(t.cam, X, Y, Z)` / `promienEkranu(t.cam, px, py)` (`src/gra/kamera.js`,
// te same macierze co Core3D — test `jedenSwiat`); kontrakt `t.cam` — nagłówek `src/gra/moduly.js`.
// Punkt za kamerą: surowy wynik rzutu perspektywy (odbity przez środek kadru), depth ≤ 0 — znaczniki krawędzi
// (`contactMarkers.js`, grot celu) odbijają go z powrotem i wskazują prawdziwą stronę.
// ============================================================
import { rzutNaEkran, promienEkranu } from '../kamera.js';

/** Widok HUD-u nad kamerą gry `kam` (obiekt z `kamera.js`; czyta `kam.cam` — kamerę tej klatki). */
export function utworzWidok(kam) {
  const _r = { o: [0, 0, 0], d: [0, 0, 0] };
  const _e = { x: 0, y: 0, glebia: 0, przed: false };
  const _a = { x: 0, y: 0, depth: 1 }, _b = { x: 0, y: 0, depth: 1 };
  const v = {
    W: kam.viewW, H: kam.viewH, kam, time: 0, ship: null,
    /** Wysokość dla wywołań bez z (fala skanu, rzuty pomocnicze modułów starej gry) — wysokość okrętu gracza. */
    zDomyslne: 0,
    /** Stan kamery tej klatki: 'zablokowana' | 'wolna' | 'powrot'. */
    get tryb() { return kam.cam.stan; },
    /** Po `krokKamery` (rozmiar okna mógł się zmienić). */
    ustaw() { v.W = kam.cam.viewW; v.H = kam.cam.viewH; return v; },
    /** Punkt gry (x, y w dół) na wysokości z → px kadru. */
    project(x, y, out, z = v.zDomyslne) { return rzutSceny(kam.cam, x, -y, z, out, _e); },
    /** Punkt SCENY (X, Y, Z) → px kadru (punkt celowania kroku 3). */
    projectScene(X, Y, Z, out) { return rzutSceny(kam.cam, X, Y, Z, out, _e); },
    /** Piksel kadru → punkt płaszczyzny poziomej na wysokości z (gra: x, y w dół). null — promień jej nie trafia. */
    screenToWorld(sx, sy, out = { x: 0, y: 0 }, z = 0) {
      const r = promienEkranu(kam.cam, sx, sy, _r);
      if (Math.abs(r.d[2]) < 1e-9) return null;
      const t = (z - r.o[2]) / r.d[2];
      if (t <= 0) return null;
      out.x = r.o[0] + r.d[0] * t;
      out.y = -(r.o[1] + r.d[1] * t);
      return out;
    },
    /** Kąt kierunku w płaszczyźnie gry (rad, układ gry) → kąt na ekranie (rad, ekran: y w dół). */
    screenAngle(a, x = kam.cam.x, y = kam.cam.y, z = v.zDomyslne) {
      v.project(x, y, _a, z);
      v.project(x + Math.cos(a) * 100, y + Math.sin(a) * 100, _b, z);
      return Math.atan2(_b.y - _a.y, _b.x - _a.x);
    },
    /** Koło poziome jako elipsa ekranu — w perspektywie nie ma; moduły rysują łamaną z `project`. */
    circle() { return null; },
    planeYScale() { return 1; },
    /** Poza HUD-u bytu: encja interfejsu sama ma x, y, z (poza obrazu). */
    poseOf(e) { return e && Number.isFinite(e.z) ? e : null; },
    /** Półboki kadłuba w osiach świata (ramka skanu): połowa długości. */
    halfExtents(e, out) {
      const h = Math.max(20, 0.5 * (e?.dlugosc || 2 * (e?.radius || 40)));
      out.hx = out.hy = h;
      return out;
    },
    /** px CSS na jednostkę świata przy punkcie (x, y, z) — długość odcinka 1 j. wzdłuż x w rzucie. */
    skalaPrzy(x, y, z = 0) {
      v.project(x, y, _a, z);
      v.project(x + 100, y, _b, z);
      if (!(_a.depth > 0 && _b.depth > 0)) return 0;
      return Math.sqrt((_b.x - _a.x) ** 2 + (_b.y - _a.y) ** 2) / 100;
    }
  };
  return v;
}

/**
 * Punkt sceny → { x, y, depth } przez `rzutNaEkran`; depth = głębia wzdłuż osi widoku (≤ 0 — za kamerą, wtedy x, y to
 * surowy, odbity rzut). Punkt w płaszczyźnie oka (głębia ~0) — środek kadru, depth 0.
 */
export function rzutSceny(cam, X, Y, Z, out, _e = { x: 0, y: 0, glebia: 0, przed: false }) {
  const e = rzutNaEkran(cam, X, Y, Z, _e);
  if (!(Math.abs(e.glebia) > 1e-6) || !Number.isFinite(e.x) || !Number.isFinite(e.y)) { out.x = cam.viewW / 2; out.y = cam.viewH / 2; out.depth = 0; return out; }
  out.x = e.x; out.y = e.y; out.depth = e.glebia;
  return out;
}

/**
 * Punkt celowania kroku 3 (hak `window.__gra.walka.punktCelowania` — funkcja albo pole) → punkt SCENY `out` [3].
 * Przyjmuje `scena: [X, Y, Z]` (kontrakt kroku 3 po zmianie) albo `fizyka: [x, y, z]` (+ początek `u`). null — brak haka
 * albo punktu (celownik się wtedy nie rysuje).
 */
export function punktCelowaniaSceny(walka, u, out = [0, 0, 0]) {
  const h = walka?.punktCelowania;
  if (!h) return null;
  let p;
  try { p = typeof h === 'function' ? h() : h; } catch { return null; }
  if (!p) return null;
  const s = Array.isArray(p) ? p : p.scena;
  if (s && s.length >= 3 && Number.isFinite(s[0]) && Number.isFinite(s[1]) && Number.isFinite(s[2])) {
    out[0] = s[0]; out[1] = s[1]; out[2] = s[2]; return out;
  }
  const f = p.fizyka;
  if (u && f && f.length >= 3 && Number.isFinite(f[0]) && Number.isFinite(f[1]) && Number.isFinite(f[2])) {
    out[0] = u.X + f[0]; out[1] = u.Y + f[1]; out[2] = f[2]; return out;
  }
  return null;
}
