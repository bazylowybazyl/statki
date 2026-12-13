// ============================================================
// NOWA GRA — CZUJKA, GRANICE WYKRYCIA, KONTAKTY: adaptery obrazu czujników i wejście widoku (moduł czysty: bez three,
// DOM i okna). Obraz `src/3d/czujniki/` (reguła `kontakt-czujnikow`) rysuje go klej strony (`modul.js`).
//
// Obraz czujników (`createSensorPicture`, `src/game/sensorPicture.js`) na encjach interfejsu: strony z `encje.js`
// (wróg = 'pirate' obrazu), czujniki z tabeli (`resolveShipSensors`), ślad z klasy (`getEntitySizeModifier`), wzrok
// (`visionRangeOf`), osłona — otwarta przestrzeń (pas asteroid daleko; pole pasa — gdy będzie lot przez pas),
// identyfikacja — zawsze (mgła wojny wyłączona), ciąg gracza ze sterów.
//
// JEDEN ŚWIAT 3D, KAMERA 40°: obraz czujników kładzie koła i strunę na płaszczyźnie z = 0 (shadery w px płaszczyzny
// `planePx`), a okręt na wysokości z stoi w kadrze z · sin(40°) wyżej. Punkt (x, y, z) i punkt płaszczyzny
// (x, y − z · tg 40°) dają w rzucie ukośnym ten sam piksel — widok czujki dostaje więc pozycje PRZESUNIĘTE o −z · tg
// (gracz i kontakty, każdy o swoje z; `naPlaszczyzne`), a obraz zostaje bez zmian. Odległości wykrywania liczy obraz
// czujników z prawdziwych pozycji poziomych (`posOf`). Wolna kamera: czujka gaśnie (rzut nakładki tylko ortho).
// ============================================================
import { resolveShipSensors } from '../../game/scannerTargeting.js';
import { getEntitySizeModifier } from '../../game/sensorSystem.js';
import { visionRangeOf } from '../../game/fogOfWar.js';
import { SENSOR_DRIVE, DETECTION_TUNE } from '../../game/sensorDetection.js';

/** Adaptery `createSensorPicture` na encjach interfejsu. opcje: { ciagGracza() → 0…1, dopalacz() → bool }. */
export function adapteryObrazuCzujnikow(opcje = {}) {
  return {
    alive: (e) => !!e && !e.dead && !e.isWreck && !e.czesc,
    sideOf: (e) => (e.strona === 'gracz' || e.strona === 'sojusznik' ? 'friendly' : e.strona === 'wrog' ? 'pirate' : null),
    isStation: () => false,
    isBuilding: () => false,
    posOf(e, out) { out.x = e.x; out.y = e.y; return out; },
    passiveOf: (e) => resolveShipSensors(e).passiveRange,
    activeOf: (e) => resolveShipSensors(e).activeRange,
    baseSigOf: (e) => getEntitySizeModifier(e),
    visionOf: (e) => visionRangeOf(e),
    coverAt: () => DETECTION_TUNE.cover.open,
    identified: () => true,
    cloaked: () => false,
    writeState(e, s, isPlayer) {
      s.thrust = isPlayer && opcje.ciagGracza ? Math.max(0, Math.min(1, opcje.ciagGracza())) : 0;
      s.drive = isPlayer && opcje.dopalacz?.() ? SENSOR_DRIVE.boost : SENSOR_DRIVE.combat;
      s.silent = false;
    }
  };
}

/** Punkt (x, y gry, z) → punkt płaszczyzny z = 0 o tym samym pikselu w kamerze pochylonej o `tilt` [rad]. */
export function naPlaszczyzne(x, y, z, tilt, out) {
  out.x = x;
  out.y = y - (z || 0) * Math.tan(tilt || 0);
  return out;
}

/** Ciała układu dla błony czujki: { id, x, y, R, kind } z kul świata (`kuleSwiata`). */
export function cialaCzujki(kule, out = []) {
  out.length = 0;
  for (const k of kule) out.push({ id: k.id, x: k.x, y: k.y, R: k.R, kind: k.id === 'sun' ? 3 : 1 });
  return out;
}

/**
 * Wejście widoku czujki (`stepCzujkaView`) — obiekt trwały `inp`. we = { gracz, widok, mysz { x, y }, ppm (bool),
 * tryb ('gra' | 'wolna'), tilt, czas, obraz (sensorPicture), ciala }.
 */
export function wejscieCzujki(inp, we) {
  const g = we.gracz;
  const pokaz = !!g && we.tryb !== 'wolna';
  inp.time = we.czas;
  inp.show = pokaz;
  inp.on = pokaz && !!we.ppm;
  inp.picture = we.obraz || null;
  inp.bodies = we.ciala || inp.bodies || [];
  inp.alpha = 1;
  if (!g) return inp;
  naPlaszczyzne(g.x, g.y, g.z, we.tilt, inp._p || (inp._p = { x: 0, y: 0 }));
  inp.px = inp._p.x; inp.py = inp._p.y;
  inp.shipLen = Math.max(g.dlugosc || 0, g.szerokosc || 0) || 1000;
  inp.sig = 1;
  if (inp.on && we.widok) {
    // kierunek kursora od okrętu: punkt pod kursorem na wysokości okrętu → ten sam kąt na płaszczyźnie
    const w = we.widok.screenToWorld(we.mysz.x, we.mysz.y, inp._w || (inp._w = { x: 0, y: 0 }), g.z || 0);
    if (w) inp.aim = Math.atan2(w.y - g.y, w.x - g.x);
  }
  return inp;
}

/** Poza bytu dla widoku czujki (koło granicy przy identyfikowanym wrogu): pozycja przesunięta na płaszczyznę. */
export function pozaCzujki(tilt) {
  return (e, out) => { naPlaszczyzne(e.x, e.y, e.z, tilt, out); return true; };
}
