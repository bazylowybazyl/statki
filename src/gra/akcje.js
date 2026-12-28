// ============================================================
// NOWA GRA — REJESTR AKCJI WEJŚCIA (moduł czysty). Warstwa wejścia `src/input/` (klawisze po `KeyboardEvent.code`,
// pady, konteksty) z WŁASNYM układem klawiatury nowej gry — bez globali i katalogu akcji starej gry.
// Logika gry pyta o akcje (`trzymana`, `wejscieLotu`), powłoka (`wejscie.js`) przekłada zdarzenia DOM na `keyDown` /
// `keyUp` i zbocza na `akcjaZbocza(code)`.
//
// Klawisze lotu jak demo szkieletu (`dema/statki-szkielet.js` — W / S ciąg, A / D obrót, Q / E boki, Shift dopalacz),
// pion: R w górę, F w dół (decyzja użytkownika 2026-12-13: „r/f”). Alt — dowodzenie: widok z góry i z powrotem (w ringu wolna kamera), `kadr/czynnosci.js`.
// Nowa akcja = wpis tutaj (id, nazwa, rodzaj, klawisze) + obsługa w powłoce; kolizje klawiszy pilnuje test `graAkcje`.
// ============================================================
import { createInput } from '../input/input.js';
import { AKCJE_NAPEDU } from './naped/akcje.js';
import { AKCJE_PLANETY } from './planeta21/akcje.js';
import { AKCJE_WALKI } from './walka/akcje.js';
import { AKCJE_INTERFEJSU } from './interfejs/akcje.js';
import { AKCJE_PRZELACZNIKOW } from './przelaczniki/akcje.js';
import { AKCJE_PYLU } from './pyl/akcje.js';
import { AKCJE_SLONCA } from './slonce/akcje.js';
import { AKCJE_SWIATLA } from './swiatlo/akcje.js';
import { AKCJE_SWIATEL } from './swiatla/akcje.js';
import { AKCJE_AI } from './ai/akcje.js';
import { AKCJE_KADRU } from './kadr/akcje.js';
import { AKCJE_TARCZ } from './tarcze/akcje.js';
import { AKCJE_WNETRZNOSCI } from './wnetrznosci/akcje.js';
import { AKCJE_BOMB } from './bomby/akcje.js';
import { AKCJE_MYSLIWCOW } from './mysliwce/akcje.js';
import { AKCJE_PERF } from './perf/akcje.js';
import { AKCJE_TORU } from './tor/akcje.js';
import { AKCJE_DOKU } from './dok/akcje.js';
import { AKCJE_MAPY } from './mapa/akcje.js';
import { AKCJE_WEZWAN } from './wezwania/akcje.js';
import { AKCJE_UZBROJENIA } from './uzbrojenie/akcje.js';

/**
 * rodzaj: 'hold' — trzymanie (czyta krok), 'edge' — zbocze (raz na wciśnięcie, `akcjaZbocza`), 'tap' — STUKNIĘCIE: akcja
 * przy PUSZCZENIU klawisza, tylko gdy między wciśnięciem a puszczeniem nie było innego klawisza ani utraty fokusu
 * (`utworzStukniecia`) — Alt + Tab, Alt + F4, Alt + strzałka nie przełączają wolnej kamery.
 */
const AKCJE_BAZOWE = [
  { id: 'lot.naprzod', nazwa: 'Ciąg naprzód', rodzaj: 'hold', klawisze: ['KeyW'] },
  { id: 'lot.wstecz', nazwa: 'Hamulec / wsteczny', rodzaj: 'hold', klawisze: ['KeyS'] },
  { id: 'lot.lewo', nazwa: 'Obrót w lewo', rodzaj: 'hold', klawisze: ['KeyA'] },
  { id: 'lot.prawo', nazwa: 'Obrót w prawo', rodzaj: 'hold', klawisze: ['KeyD'] },
  { id: 'lot.bokL', nazwa: 'W bok w lewo', rodzaj: 'hold', klawisze: ['KeyQ'] },
  { id: 'lot.bokP', nazwa: 'W bok w prawo', rodzaj: 'hold', klawisze: ['KeyE'] },
  { id: 'lot.gora', nazwa: 'W górę', rodzaj: 'hold', klawisze: ['KeyR'] },
  { id: 'lot.dol', nazwa: 'W dół', rodzaj: 'hold', klawisze: ['KeyF'] },
  // dziób odwrócony jak drążek (decyzja użytkownika 2026-12-21): ↓ podnosi, ↑ opuszcza
  { id: 'lot.dziobGora', nazwa: 'Podnieś dziób', rodzaj: 'hold', klawisze: ['ArrowDown'] },
  { id: 'lot.dziobDol', nazwa: 'Opuść dziób', rodzaj: 'hold', klawisze: ['ArrowUp'] },
  { id: 'lot.beczkaL', nazwa: 'Beczka w lewo', rodzaj: 'hold', klawisze: ['ArrowLeft'] },
  { id: 'lot.beczkaP', nazwa: 'Beczka w prawo', rodzaj: 'hold', klawisze: ['ArrowRight'] },
  { id: 'lot.wyrownaj', nazwa: 'Wyrównaj dziób i przechył', rodzaj: 'edge', klawisze: ['Space'] },
  { id: 'lot.dopalacz', nazwa: 'Dopalacz', rodzaj: 'hold', klawisze: ['ShiftLeft', 'ShiftRight'] },
  { id: 'kamera.wolna', nazwa: 'Dowodzenie: widok z góry i z powrotem (stuknięcie)', rodzaj: 'tap', klawisze: ['AltLeft', 'AltRight'] },
  // wieże (moduł walki): 1 / 2 — działa / bateria AUTO ↔ RĘKA, 3 — salwa rakiet w cele; broń testowa (F7) — jak demo
  { id: 'bron.lekka', nazwa: 'Działa (Tempest): AUTO ↔ RĘKA (broń testowa: lekka)', rodzaj: 'edge', klawisze: ['Digit1', 'Numpad1'] },
  { id: 'bron.ciezka', nazwa: 'Bateria główna (Yamato Capital) — AUTO ↔ RĘKA (broń testowa: ciężka)', rodzaj: 'edge', klawisze: ['Digit2', 'Numpad2'] },
  { id: 'bron.rakieta', nazwa: 'Salwa rakiet w cele (broń testowa: rakieta)', rodzaj: 'edge', klawisze: ['Digit3', 'Numpad3'] },
  // klawisze deweloperskie: F4 taran, F8 kukły, F9 od nowa (krok 3 — F6 dodaj kukłę, F7 broń testowa, F10 usuń dodany);
  // F5 zostaje przeładowaniem strony (decyzja 2026-12-14 — użytkownik odświeża nim grę); litery T, K i Backspace — interfejs
  { id: 'kukly.tryb', nazwa: 'Kukły: działające / wraki', rodzaj: 'edge', klawisze: ['F8'] },
  { id: 'scena.taran', nazwa: 'Taran pokazowy w pierwszą kukłę', rodzaj: 'edge', klawisze: ['F4'] },
  { id: 'scena.reset', nazwa: 'Okręty od nowa', rodzaj: 'edge', klawisze: ['F9'] },
  // pauza: Pause i ` / ~ (P to od 2026-12-15 nakładka wydajności — `perf/akcje.js`; F10 zajęty przez „usuń dodany”)
  { id: 'gra.pauza', nazwa: 'Pauza', rodzaj: 'edge', klawisze: ['Pause', 'Backquote'] },
  { id: 'hud.ukryj', nazwa: 'HUD wł. / wył.', rodzaj: 'edge', klawisze: ['KeyH'] }
];
/** Wszystkie akcje gry: powłoka + moduły kroków planu (`src/gra/moduly.js`); kolizje klawiszy pilnuje test `graNowa`. */
export const AKCJE_GRY = Object.freeze([...AKCJE_BAZOWE, ...AKCJE_NAPEDU, ...AKCJE_PLANETY, ...AKCJE_WALKI, ...AKCJE_INTERFEJSU, ...AKCJE_PYLU, ...AKCJE_SLONCA, ...AKCJE_SWIATLA, ...AKCJE_SWIATEL, ...AKCJE_AI, ...AKCJE_TARCZ, ...AKCJE_KADRU, ...AKCJE_WNETRZNOSCI, ...AKCJE_BOMB, ...AKCJE_MYSLIWCOW, ...AKCJE_PERF, ...AKCJE_TORU, ...AKCJE_DOKU, ...AKCJE_MAPY, ...AKCJE_WEZWAN, ...AKCJE_UZBROJENIA, ...AKCJE_PRZELACZNIKOW]);

export const AKCJA_GRY = Object.freeze(Object.fromEntries(AKCJE_GRY.map((a) => [a.id, a])));
/** Układ klawiatury dla `createInput` (id → kody). */
export const UKLAD_KLAWISZY_GRY = Object.freeze(Object.fromEntries(AKCJE_GRY.map((a) => [a.id, Object.freeze([...a.klawisze])])));
const ZBOCZE_Z_KODU = new Map();
for (const a of AKCJE_GRY) if (a.rodzaj === 'edge') for (const k of a.klawisze) ZBOCZE_Z_KODU.set(k, a.id);
/** Kody, którym powłoka zabiera domyślną akcję przeglądarki (Alt — menu okna, Backspace — wstecz, F2 — panel przełączników,
 * F1 / F3 / F4 / F6 / F7 / F8 / F9 / F10 — klawisze deweloperskie (F1 pomoc, F3 szukaj — AI kroku 5), Tab — fokus,
 * Home — przewijanie; w grze powrót do płaszczyzny).
 * F5 (przeładowanie), F11 (pełny ekran) i F12 (narzędzia) zostają przeglądarce. */
export const KODY_BEZ_DOMYSLNEJ = Object.freeze(new Set(['AltLeft', 'AltRight', 'Backspace', 'Space', 'Tab', 'Home',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'F2', 'F3', 'F4', 'F6', 'F7', 'F8', 'F9', 'F10']));

/** Warstwa wejścia gry: `createInput` z układem nowej gry (pady — bez odczytu w kroku 1). */
export function utworzWejscieGry(opcje = {}) {
  return createInput({ keyLayout: UKLAD_KLAWISZY_GRY, read: opcje.read || null });
}
const STUKNIECIE_Z_KODU = new Map();
for (const a of AKCJE_GRY) if (a.rodzaj === 'tap') for (const k of a.klawisze) STUKNIECIE_Z_KODU.set(k, a.id);
/** Akcja zbocza dla kodu klawisza (albo null). */
export function akcjaZbocza(code) { return ZBOCZE_Z_KODU.get(code) || null; }

/**
 * Stuknięcia (rodzaj 'tap'): `wcisniety(code)` — każde wciśnięcie (powtórzenia klawisza też: przytrzymany Alt nie
 * rozbraja sam siebie), `puszczony(code)` → id akcji albo null, `przerwij()` — utrata fokusu, ukryta karta, przycisk
 * myszy. Uzbrojone tylko jedno stuknięcie naraz; inny klawisz w trakcie je rozbraja.
 */
export function utworzStukniecia() {
  let uzbrojony = null;
  return {
    wcisniety(code) {
      if (code === uzbrojony) return;
      uzbrojony = STUKNIECIE_Z_KODU.has(code) && uzbrojony === null ? code : null;
    },
    puszczony(code) {
      if (code !== uzbrojony) { if (uzbrojony !== null && STUKNIECIE_Z_KODU.has(code)) uzbrojony = null; return null; }
      uzbrojony = null;
      return STUKNIECIE_Z_KODU.get(code);
    },
    przerwij() { uzbrojony = null; },
    get uzbrojony() { return uzbrojony; }
  };
}
/** Akcja trzymana. */
export function trzymana(input, id) { return input.keyHeld(id); }

/** Wejście lotu fizyki (pola `wejscieLotu()` z `src/okrety-szkielet/lot.js`) z akcji — zapis w miejscu. */
export function wejscieLotuZAkcji(input, w) {
  w.naprzod = input.keyHeld('lot.naprzod'); w.wstecz = input.keyHeld('lot.wstecz');
  w.lewo = input.keyHeld('lot.lewo'); w.prawo = input.keyHeld('lot.prawo');
  w.gora = input.keyHeld('lot.gora'); w.dol = input.keyHeld('lot.dol');
  w.dziobGora = input.keyHeld('lot.dziobGora'); w.dziobDol = input.keyHeld('lot.dziobDol');
  w.beczkaL = input.keyHeld('lot.beczkaL'); w.beczkaP = input.keyHeld('lot.beczkaP');
  w.bokL = input.keyHeld('lot.bokL'); w.bokP = input.keyHeld('lot.bokP');
  w.dopalacz = input.keyHeld('lot.dopalacz');
  return w;
}

/** Jedna linia ściągi klawiszy do HUD. */
export function sciagaKlawiszy() {
  return 'W/S ciąg · A/D kurs · Q/E bok · R/F pion · ↓↑ dziób (jak drążek) · ←→ beczka · Spacja wyrównaj · L stabilizacja · Home do płaszczyzny · Shift dopalacz · LPM strzał (grupy w RĘCE) · 1/2 działa/bateria AUTO↔RĘKA · 3 salwa rakiet · 4 Hexlance / Deimos · 5 atom · 6 plazma · 7 Supernova · 8 Gungnir · Ctrl lub C + LPM wskaż / zdejmij cel · Z myśliwce (start / eskorta / atak / powrót) · X skan · ; reflektor za kursorem · T cel · Tab następny cel · Alt widok z góry i z powrotem · PPM przeciągnij: rozejrzyj się · kółko zoom · U kolej ringu (przy stacji) · F2 przełączniki · F3 wróg z AI · F1 AI wł./wył. · F4 taran · F6 dodaj kukłę · F7 broń testowa · F8 kukły · F9 od nowa · F10 usuń dodaną · Pause lub ` pauza · P wydajność · H HUD';
}
