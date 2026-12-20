// ============================================================
// NOWA GRA — LOGIKA SKANU X (moduł czysty: bez three, DOM i okna; docelowo do rdzenia symulacji).
//
// Wzór: logika skanera starej gry (`index.html` z tagu `checkpoint-stara-gra-2026-12-13`, okolice linii 26434–26900:
// `collectScannerContacts`, `triggerScanWave`, `revealScannerContact`, `scannerContactRevealTime`) — bez frakcji,
// reputacji, dźwięku i globali. Impuls X: fala z pozycji okrętu (Z WYSOKOŚCIĄ — w jednym świecie 3D fala to kula),
// rozpędza się profilem `scanPulseRadius` (`src/ui/radar/radarConfig.js`, ten sam co obraz fali w świecie i malowanie
// radaru) do zasięgu aktywnego czujników okrętu (`resolveShipSensors` — tabela `SHIP_SENSOR_PROFILES`); kontakt jest
// WYKRYTY, gdy fala do niego dotrze (`czasOdkrycia`) — wtedy `naOdkrycie(encja, kontakt)` (obraz skanu, karta, radar).
// Kto jest kandydatem (żywy, nie gracz, nie ukryty mgłą wojny — `ukryty(e)`), rozstrzyga ten moduł; obraz robi
// `scanOverlay.js` w kleju strony.
// ============================================================
import { scanPulseRadius, scanPulseTime } from '../../ui/radar/radarConfig.js';
import { resolveShipSensors } from '../../game/scannerTargeting.js';
import { shipPowerOn } from '../../game/shipPower.js';

/** Najkrótszy czas od impulsu do odkrycia kontaktu [s] (stara gra: SCANNER_CONTACT_REVEAL_DELAY). */
export const OPOZNIENIE_ODKRYCIA = 0.22;
/** Jak długo wynik skanu żyje w kokpicie i w świecie [s] (`SCAN_TAG_LIFE` nakładki). */
export const ZYCIE_WYNIKU = 10;

export function utworzSkaner() {
  return {
    numer: 0,             // licznik impulsów (kokpit: wyniki skanu przez 10 s — `scanSerial`)
    pingSerial: 0,        // licznik fal (radar: malowanie kontaktów — `feed.pingSerial`)
    fala: null,           // bieżąca fala: { x, y, z, t0, predkosc, zasieg, kontakty: [{ encja, odl, tOdkrycia }], nast }
    wykryte: [],          // [{ encja, odl, czas }] — ostatni impuls, w kolejności odkrycia
    _pula: []
  };
}

/** Zasięg aktywny i prędkość fali czujników okrętu (`sensors` encji gracza). */
export function czujnikiOkretu(gracz) {
  return resolveShipSensors(gracz || {});
}

/** Odległość 3D od punktu fali do encji (gra: x, y; wysokość z). */
function odl3(x, y, z, e) {
  const dx = e.x - x, dy = e.y - y, dz = (e.z || 0) - z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Czas dotarcia fali do kontaktu na odległość `odl` [s] (ten sam profil co obraz fali). */
export function czasOdkrycia(odl, predkosc) {
  return Math.max(OPOZNIENIE_ODKRYCIA, scanPulseTime(Math.max(0, odl), Math.max(1, predkosc)));
}

/**
 * Kandydaci skanu: encje w zasięgu (3D) od punktu, żywe, nie gracz, nie część (odłamki nie są kontaktami), nie ukryte.
 * Zwraca tablicę `out` posortowaną rosnąco po odległości: [{ encja, odl, tOdkrycia }].
 */
export function kandydaciSkanu(gracz, encje, zasieg, predkosc, ukryty = null, out = []) {
  out.length = 0;
  if (!gracz) return out;
  for (let i = 0; i < encje.length; i++) {
    const e = encje[i];
    if (!e || e === gracz || e.dead || e.czesc) continue;
    if (ukryty && ukryty(e)) continue;
    const d = odl3(gracz.x, gracz.y, gracz.z || 0, e);
    if (d > zasieg) continue;
    out.push({ encja: e, odl: d, tOdkrycia: czasOdkrycia(d, predkosc) });
  }
  out.sort((a, b) => a.odl - b.odl);
  return out;
}

/**
 * Impuls X z pozycji gracza w chwili `czas` [s]. Zwraca falę (do obrazu: `scanOverlay.ping(x, y, predkosc, zasieg)`).
 * opcje: { ukryty(e) — mgła wojny, zasieg, predkosc — nadpisanie czujników (testy) }.
 */
export function impuls(sk, gracz, encje, czas, opcje = {}) {
  if (!gracz || !shipPowerOn(gracz)) return null;
  const cz = czujnikiOkretu(gracz);
  const zasieg = opcje.zasieg ?? cz.activeRange;
  const predkosc = opcje.predkosc ?? cz.scanWaveSpeed;
  const kontakty = kandydaciSkanu(gracz, encje, zasieg, predkosc, opcje.ukryty || null, sk._pula);
  sk.numer++;
  sk.pingSerial++;
  sk.wykryte.length = 0;
  sk.fala = { x: gracz.x, y: gracz.y, z: gracz.z || 0, t0: czas, predkosc, zasieg, kontakty: kontakty.slice(), nast: 0 };
  return sk.fala;
}

/**
 * Krok skanu w chwili `czas` [s] (rytm fizyki): odkrywa kontakty, do których fala już dotarła — `naOdkrycie(encja, k)`.
 * Kontakt, który w międzyczasie zginął, przepada. Fala gaśnie po dojściu do zasięgu. Zwraca liczbę odkryć w kroku.
 */
export function krokSkanera(sk, czas, naOdkrycie = null) {
  const f = sk.fala;
  if (!f) return 0;
  const wiek = czas - f.t0;
  let n = 0;
  while (f.nast < f.kontakty.length && f.kontakty[f.nast].tOdkrycia <= wiek) {
    const k = f.kontakty[f.nast++];
    if (!k.encja || k.encja.dead) continue;
    sk.wykryte.push({ encja: k.encja, odl: k.odl, czas });
    k.encja._skanCzas = czas;
    n++;
    if (naOdkrycie) naOdkrycie(k.encja, k);
  }
  if (f.nast >= f.kontakty.length && scanPulseRadius(wiek, f.predkosc) >= f.zasieg) sk.fala = null;
  return n;
}

/** Promień fali w chwili `czas` [j.] (0 — brak fali). */
export function promienFali(sk, czas) {
  const f = sk.fala;
  return f ? Math.min(f.zasieg, scanPulseRadius(Math.max(0, czas - f.t0), f.predkosc)) : 0;
}

/** Czy encja ma świeży wynik skanu (≤ `ZYCIE_WYNIKU` s). */
export function zeskanowana(e, czas) {
  return !!e && Number.isFinite(e._skanCzas) && czas - e._skanCzas <= ZYCIE_WYNIKU;
}
