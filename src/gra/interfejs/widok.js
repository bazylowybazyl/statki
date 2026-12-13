// ============================================================
// NOWA GRA — RZUT HUD-u DLA OBU KAMER (moduł czysty: bez three, DOM i okna).
//
// Jeden obiekt `view` dla wszystkich nakładek interfejsu (skan X, kwadraty IFF, znaczniki krawędzi, celownik, karta
// celu) — kontrakt audytu (`docs/nowa-gra/AUDYT-interfejs-skaner-2026-12-13.md` § 2.2): `project(x, y, out, z)` →
// { x, y, depth } w px CSS kadru (depth ≤ 0 — za kamerą), `screenToWorld(sx, sy, out, z)` → punkt płaszczyzny na wysokości
// z, `screenAngle(kąt)`, `circle(x, y, r)` (koło płaszczyzny jako elipsa — tylko kamera pochylona), `poseOf(e)`.
// Wejście: UKŁAD GRY (x w prawo, y w dół) + WYSOKOŚĆ z (scena). JEDEN ŚWIAT 3D: każdy znacznik rzutuje punkt
// z wysokością — kamera pochylona 40° to rzut równoległy ze ścięciem (lustro `scenaNaEkranPochylony`, `uklad.js`),
// wolna — perspektywa z bazy i FOV kamery (`kamera.js`: ta sama baza, co promień strzału `promienEkranu`).
// Stan kamery czyta z obiektu kamery gry (`utworzKamere`) — po `krokKamery` tej klatki (`ustawKamere`).
// ============================================================
import { scenaNaEkranPochylony } from '../uklad.js';
import { promienEkranu } from '../kamera.js';

const DEG = Math.PI / 180;

/** Widok HUD-u nad kamerą gry `kam` (obiekt z `kamera.js`). */
export function utworzWidok(kam) {
  const _p = [0, 0];
  const _r = { o: [0, 0, 0], d: [0, 0, 0] };
  const _c = { x: 0, y: 0, r: 0, ys: 1 };
  const _a = { x: 0, y: 0, depth: 1 }, _b = { x: 0, y: 0, depth: 1 };
  const v = {
    W: kam.viewW, H: kam.viewH, kam, time: 0, ship: null,
    /** Wysokość dla wywołań bez z (fala skanu, rzuty pomocnicze modułów starej gry) — wysokość okrętu gracza. */
    zDomyslne: 0,
    /** Tryb kamery tej klatki: 'gra' (pochylona 40°) | 'wolna' (perspektywa). */
    get tryb() { return kam.tryb; },
    /** Po `krokKamery` (rozmiar okna mógł się zmienić). */
    ustaw() { v.W = kam.viewW; v.H = kam.viewH; return v; },
    /** Punkt gry (x, y w dół) na wysokości z → px kadru. */
    project(x, y, out, z = v.zDomyslne) {
      if (kam.tryb === 'wolna') return rzutWolnej(kam, x, -y, z, out);
      scenaNaEkranPochylony(kam.cam, x, -y, z, kam.viewW, kam.viewH, _p);
      out.x = _p[0]; out.y = _p[1]; out.depth = 1;
      return out;
    },
    /** Piksel kadru → punkt płaszczyzny poziomej na wysokości z (gra: x, y w dół). null — promień jej nie trafia. */
    screenToWorld(sx, sy, out = { x: 0, y: 0 }, z = 0) {
      const r = promienEkranu(kam, sx, sy, _r);
      if (Math.abs(r.d[2]) < 1e-9) return null;
      const t = (z - r.o[2]) / r.d[2];
      if (t <= 0) return null;
      out.x = r.o[0] + r.d[0] * t;
      out.y = -(r.o[1] + r.d[1] * t);
      return out;
    },
    /** Kąt kierunku w płaszczyźnie gry (rad, układ gry) → kąt na ekranie (rad, ekran: y w dół). */
    screenAngle(a, x = kam.cam.x, y = kam.cam.y, z = 0) {
      v.project(x, y, _a, z);
      v.project(x + Math.cos(a) * 100, y + Math.sin(a) * 100, _b, z);
      return Math.atan2(_b.y - _a.y, _b.x - _a.x);
    },
    /** Koło poziome na wysokości `zDomyslne` jako elipsa ekranu — kamera pochylona; wolna — null (łamana z rzutów). */
    circle(x, y, r) {
      if (kam.tryb === 'wolna') return null;
      v.project(x, y, _a, v.zDomyslne);
      _c.x = _a.x; _c.y = _a.y; _c.r = r * kam.cam.zoom; _c.ys = Math.cos(kam.cam.tilt || 0);
      return _c;
    },
    planeYScale() { return kam.tryb === 'wolna' ? 1 : Math.cos(kam.cam.tilt || 0); },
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

/** Rzut perspektywy wolnej kamery (scena: X, Y, Z) → px kadru; depth = odległość wzdłuż osi patrzenia. */
export function rzutWolnej(kam, X, Y, Z, out) {
  const f = kam.free, b = kam.baza;
  const dx = X - f.position.x, dy = Y - f.position.y, dz = Z - f.position.z;
  const zc = dx * b.przod[0] + dy * b.przod[1] + dz * b.przod[2];
  const xc = dx * b.prawo[0] + dy * b.prawo[1] + dz * b.prawo[2];
  const yc = dx * b.gora[0] + dy * b.gora[1] + dz * b.gora[2];
  const h = kam.viewH / 2, t = Math.tan((f.fov || 50) * DEG / 2);
  out.depth = zc;
  // za kamerą: kierunek odwrócony (znaczniki krawędzi wskazują stronę), depth ≤ 0
  const zz = Math.abs(zc) < 1e-6 ? 1e-6 : Math.abs(zc);
  out.x = kam.viewW / 2 + (xc / zz) * h / t;
  out.y = h - (yc / zz) * h / t;
  return out;
}
