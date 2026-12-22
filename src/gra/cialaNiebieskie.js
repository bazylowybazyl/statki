// ============================================================
// NOWA GRA — CIAŁA NIEBIESKIE JAKO KULE JEDNEGO ŚWIATA 3D (moduł czysty: bez three, DOM i okna).
//
// Decyzja użytkownika 2026-12-13 (po pierwszym locie): kamera pochylona i wolna patrzą na TĘ SAMĄ scenę — Słońce, planety
// i ich ringi stoją w prawdziwym miejscu: środek kuli w płaszczyźnie gry (z = 0), promień = promień rysowanej kuli
// (`planet3d.assets.js` w trybie `Core3D.jedenSwiat`). Nad planetą się nie przelatuje: okręt za kulą jest zasłonięty,
// a wlot w kulę (z atmosferą) to w przyszłości początek lądowania — dziś tylko wykrycie i linia HUD.
// Promienie liczone tak samo jak obraz: planeta z ringiem — `resolveRingPlanetWorldRadius`, inne — r · 4,5
// (`PLANET_SIZE_MULTIPLIER` w `planet3d.assets.js` — strażnik w `tests/graNowa.test.mjs`), Słońce — `SUN.r`.
// Układ: GRA 2D (x, y w dół) + wysokość z — jak mapa układu (`mapaUkladu.js`); przeliczenie z fizyki w `uklad.js`.
// ============================================================
import { resolveRingPlanetWorldRadius, RING_PLANET_WORLD_RADII, normalizeRingPlanetKey } from '../3d/ringScale.js';
import { atmosferaPlanetyDane } from '../data/atmosferyPlanet.js';

/** Mnożnik promienia planet bez ringu w obrazie (kopia `PLANET_SIZE_MULTIPLIER` z `planet3d.assets.js`). */
export const MNOZNIK_PROMIENIA_PLANETY = 4.5;
/**
 * Grubość atmosfery = wysokość powłoki atmosfery z obrazu [ułamek R]: `ATMOSFERY_PLANET` (`src/data/atmosferyPlanet.js` —
 * liczby z dema `planeta-zblizenie`, 2026-12-13; dawniej 1250 / 700 / 2400 j. — wysokość płaskiej poświaty limbu starej
 * gry). Ziemia 0,07 R = 2646 j., Mars 1800, Jowisz 3360. Planety bez atmosfery (Merkury) — 0.
 */

/** Promień rysowanej kuli planety [j.]. */
export function promienPlanety(p) {
  if (p.ladowanie) return p.ladowanie.R;
  return RING_PLANET_WORLD_RADII[normalizeRingPlanetKey(p)] ? resolveRingPlanetWorldRadius(p) : (Number(p.r) || 100) * MNOZNIK_PROMIENIA_PLANETY;
}
/** Grubość atmosfery planety [j.]. */
export function atmosferaPlanety(p) {
  if (p.ladowanie) return p.ladowanie.atm;
  const d = atmosferaPlanetyDane(p);
  return d ? promienPlanety(p) * d.grubosc : 0;
}

/** Lista kul świata: { id, nazwa, x, y (gra), R, atm } — Słońce i planety układu. */
export function kuleSwiata(uklad) {
  const out = [{ id: 'sun', nazwa: 'Słońce', x: uklad.SUN.x, y: uklad.SUN.y, R: uklad.SUN.r, atm: 0 }];
  for (const p of uklad.planets) out.push(p.ladowanie ?? { id: p.id, nazwa: p.label || p.name || p.id, x: p.x, y: p.y, R: promienPlanety(p), atm: atmosferaPlanety(p) });
  if (uklad.planeta21) out.push(uklad.planeta21);
  return out;
}

/**
 * Okręt (gra: x, y, wysokość z) wewnątrz kuli ciała z atmosferą? → { id, nazwa, glebokosc (od brzegu atmosfery, > 0),
 * wysokosc (nad powierzchnią; < 0 — pod nią) } najgłębszego trafienia albo null.
 */
export function wlotWCialo(kule, x, y, z) {
  let best = null;
  for (const k of kule) {
    const dx = x - k.x, dy = y - k.y, d = Math.sqrt(dx * dx + dy * dy + z * z);
    const zew = k.R + k.atm;
    if (d >= zew) continue;
    const g = zew - d;
    if (!best || g > best.glebokosc) {
      best = { id: k.id, nazwa: k.nazwa, glebokosc: g, wysokosc: d - k.R };
      if (k.tryb) best.ladowanie = true;
    }
  }
  return best;
}

/**
 * Punkt (gra: x, y, z) zasłonięty kulą przy patrzeniu jak poza zablokowana kamery (z południa, `tilt` od pionu — kierunek
 * z daleka; kamera perspektywy z bliska widzi podobnie)? Promień od punktu
 * do kamery: scena (0, −sin, cos) — w grze (0, +sin, cos). Zwraca kulę, która zasłania, albo null (tylko kule, sam punkt
 * poza nimi). Wzór dla testów i wyboru miejsc (start, kadr) — obraz liczy to samo wspólną głębią.
 */
export function zaslonietyWKameraPochylonej(kule, x, y, z, tilt) {
  const s = Math.sin(tilt), c = Math.cos(tilt);
  for (const k of kule) {
    const px = x - k.x, py = y - k.y, pz = z;                // względem środka kuli (gra: y w dół)
    const dx = 0, dy = s, dz = c;                            // kierunek do kamery w osiach gry
    const b = px * dx + py * dy + pz * dz, cc = px * px + py * py + pz * pz - k.R * k.R;
    if (cc <= 0) continue;                                   // punkt w kuli — nie „za” nią
    const disc = b * b - cc;
    if (disc >= 0 && -b - Math.sqrt(disc) > 0) return k;     // przecięcie przed punktem (t > 0)
  }
  return null;
}
