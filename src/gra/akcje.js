// ============================================================
// NOWA GRA — REJESTR AKCJI WEJŚCIA (moduł czysty). Warstwa wejścia `src/input/` (klawisze po `KeyboardEvent.code`,
// pady, konteksty) z WŁASNYM układem klawiatury nowej gry — bez globali i katalogu akcji starej gry.
// Logika gry pyta o akcje (`trzymana`, `wejscieLotu`), powłoka (`wejscie.js`) przekłada zdarzenia DOM na `keyDown` /
// `keyUp` i zbocza na `akcjaZbocza(code)`.
//
// Klawisze lotu jak demo szkieletu (`dema/statki-szkielet.js` — W / S ciąg, A / D obrót, Q / E boki, Shift dopalacz),
// pion: R w górę, F w dół (decyzja użytkownika 2026-12-13: „r/f”). Alt — wolna kamera (docelowo tryb dowodzenia, plan § 4).
// Nowa akcja = wpis tutaj (id, nazwa, rodzaj, klawisze) + obsługa w powłoce; kolizje klawiszy pilnuje test `graAkcje`.
// ============================================================
import { createInput } from '../input/input.js';

/** rodzaj: 'hold' — trzymanie (czyta krok), 'edge' — zbocze (raz na wciśnięcie, `akcjaZbocza`). */
export const AKCJE_GRY = Object.freeze([
  { id: 'lot.naprzod', nazwa: 'Ciąg naprzód', rodzaj: 'hold', klawisze: ['KeyW'] },
  { id: 'lot.wstecz', nazwa: 'Hamulec / wsteczny', rodzaj: 'hold', klawisze: ['KeyS'] },
  { id: 'lot.lewo', nazwa: 'Obrót w lewo', rodzaj: 'hold', klawisze: ['KeyA'] },
  { id: 'lot.prawo', nazwa: 'Obrót w prawo', rodzaj: 'hold', klawisze: ['KeyD'] },
  { id: 'lot.bokL', nazwa: 'W bok w lewo', rodzaj: 'hold', klawisze: ['KeyQ'] },
  { id: 'lot.bokP', nazwa: 'W bok w prawo', rodzaj: 'hold', klawisze: ['KeyE'] },
  { id: 'lot.gora', nazwa: 'W górę', rodzaj: 'hold', klawisze: ['KeyR'] },
  { id: 'lot.dol', nazwa: 'W dół', rodzaj: 'hold', klawisze: ['KeyF'] },
  { id: 'lot.dopalacz', nazwa: 'Dopalacz', rodzaj: 'hold', klawisze: ['ShiftLeft', 'ShiftRight'] },
  { id: 'kamera.wolna', nazwa: 'Wolna kamera wł. / wył.', rodzaj: 'edge', klawisze: ['AltLeft', 'AltRight'] },
  { id: 'bron.lekka', nazwa: 'Broń lekka (Tempest)', rodzaj: 'edge', klawisze: ['Digit1', 'Numpad1'] },
  { id: 'bron.ciezka', nazwa: 'Broń ciężka (Yamato L)', rodzaj: 'edge', klawisze: ['Digit2', 'Numpad2'] },
  { id: 'bron.rakieta', nazwa: 'Rakieta', rodzaj: 'edge', klawisze: ['Digit3', 'Numpad3'] },
  { id: 'kukly.tryb', nazwa: 'Kukły: działające / wraki', rodzaj: 'edge', klawisze: ['KeyK'] },
  { id: 'scena.taran', nazwa: 'Taran pokazowy w pierwszą kukłę', rodzaj: 'edge', klawisze: ['KeyT'] },
  { id: 'scena.reset', nazwa: 'Okręty od nowa', rodzaj: 'edge', klawisze: ['Backspace'] },
  { id: 'gra.pauza', nazwa: 'Pauza', rodzaj: 'edge', klawisze: ['KeyP'] },
  { id: 'hud.ukryj', nazwa: 'HUD wł. / wył.', rodzaj: 'edge', klawisze: ['KeyH'] }
]);

export const AKCJA_GRY = Object.freeze(Object.fromEntries(AKCJE_GRY.map((a) => [a.id, a])));
/** Układ klawiatury dla `createInput` (id → kody). */
export const UKLAD_KLAWISZY_GRY = Object.freeze(Object.fromEntries(AKCJE_GRY.map((a) => [a.id, Object.freeze([...a.klawisze])])));
const ZBOCZE_Z_KODU = new Map();
for (const a of AKCJE_GRY) if (a.rodzaj === 'edge') for (const k of a.klawisze) ZBOCZE_Z_KODU.set(k, a.id);
/** Kody, którym powłoka zabiera domyślną akcję przeglądarki (Alt — menu okna, Backspace — wstecz, Shift + R — nic). */
export const KODY_BEZ_DOMYSLNEJ = Object.freeze(new Set(['AltLeft', 'AltRight', 'Backspace', 'Space', 'Tab']));

/** Warstwa wejścia gry: `createInput` z układem nowej gry (pady — bez odczytu w kroku 1). */
export function utworzWejscieGry(opcje = {}) {
  return createInput({ keyLayout: UKLAD_KLAWISZY_GRY, read: opcje.read || null });
}
/** Akcja zbocza dla kodu klawisza (albo null). */
export function akcjaZbocza(code) { return ZBOCZE_Z_KODU.get(code) || null; }
/** Akcja trzymana. */
export function trzymana(input, id) { return input.keyHeld(id); }

/** Wejście lotu fizyki (pola `wejscieLotu()` z `src/okrety-szkielet/lot.js`) z akcji — zapis w miejscu. */
export function wejscieLotuZAkcji(input, w) {
  w.naprzod = input.keyHeld('lot.naprzod'); w.wstecz = input.keyHeld('lot.wstecz');
  w.lewo = input.keyHeld('lot.lewo'); w.prawo = input.keyHeld('lot.prawo');
  w.gora = input.keyHeld('lot.gora'); w.dol = input.keyHeld('lot.dol');
  w.bokL = input.keyHeld('lot.bokL'); w.bokP = input.keyHeld('lot.bokP');
  w.dopalacz = input.keyHeld('lot.dopalacz');
  return w;
}

/** Jedna linia ściągi klawiszy do HUD. */
export function sciagaKlawiszy() {
  return 'W/S ciąg · A/D obrót · Q/E bok · R/F góra/dół · Shift dopalacz · LPM strzał · 1/2/3 broń · Alt wolna kamera (PPM obrót) · kółko zoom · K kukły · T taran · Backspace od nowa · P pauza · H HUD';
}
