// ============================================================
// NOWA GRA — CZUJKA, GRANICE WYKRYCIA, KONTAKTY: adaptery obrazu czujników (moduł czysty: bez three, DOM i okna).
// Obraz `src/3d/czujniki/` — reguła `kontakt-czujnikow`.
//
// Obraz czujników (`createSensorPicture`, `src/game/sensorPicture.js`) na encjach interfejsu: strony z `encje.js`
// (wróg = 'pirate' obrazu), czujniki z tabeli (`resolveShipSensors`), ślad z klasy (`getEntitySizeModifier`), wzrok
// (`visionRangeOf`), osłona — otwarta przestrzeń (pas asteroid daleko; pole pasa — gdy będzie lot przez pas),
// identyfikacja — zawsze (mgła wojny wyłączona), ciąg gracza ze sterów.
//
// W GRZE NIEWPIĘTE (2026-12-14): obraz czujki `src/3d/czujniki/` rysuje się tylko kamerą ortograficzną, a gra ma jedną
// kamerę perspektywy — moduł interfejsu nie importuje obrazu czujki (bez wpisów rozgrzewki i pipeline'ów), PPM w stanie
// zablokowanym nic nie robi. Ta część (adaptery, ciała, kierunek struny) nie zależy od kamery i czeka na rundę „czujka
// w perspektywie” (plan: reguła `interfejs-gry`).
// ============================================================
import { resolveShipSensors } from '../../game/scannerTargeting.js';
import { getEntitySizeModifier } from '../../game/sensorSystem.js';
import { powerSensorMul, powerSignatureMul, shipPowerOn } from '../../game/shipPower.js';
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
    passiveOf: (e) => resolveShipSensors(e).passiveRange * powerSensorMul(e),
    activeOf: (e) => shipPowerOn(e) ? resolveShipSensors(e).activeRange : 0,
    baseSigOf: (e) => getEntitySizeModifier(e) * powerSignatureMul(e),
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

/** Ciała układu dla błony czujki: { id, x, y, R, kind } z kul świata (`kuleSwiata`). */
export function cialaCzujki(kule, out = []) {
  out.length = 0;
  for (const k of kule) out.push({ id: k.id, x: k.x, y: k.y, R: k.R, kind: k.id === 'sun' ? 3 : 1 });
  return out;
}

/**
 * Kierunek struny czujki [rad, układ gry]: od okrętu `g` do punktu pod kursorem (mx, my) na wysokości okrętu (promień
 * kamery `widok.screenToWorld`). NaN — promień nie trafia płaszczyzny.
 */
export function kierunekCzujki(widok, g, mx, my, _w = { x: 0, y: 0 }) {
  const w = widok.screenToWorld(mx, my, _w, g.z || 0);
  return w ? Math.atan2(w.y - g.y, w.x - g.x) : NaN;
}
