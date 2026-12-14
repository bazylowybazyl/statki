// src/game/beltVolume.js
//
// PAS ASTEROID JAKO POLE 3D (nowa gra, 2026-12-14) — WYSOKOŚĆ SKAŁY jako dana świata, nie obrazu (moduł czysty: bez
// three, DOM i okna). Każda skała pola (`AsteroidBeltField` — wszystkie pasma) dostaje powtarzalne z z własnego id
// i miejsca, więc przyszłe kolizje i wydobycie liczą to samo, co widać. Obraz (`src/3d/asteroids/asteroidBelt.js`)
// i świat pasa (`src/game/beltWorld.js: playZ`) czytają je stąd.
//
// TRYB („grubość pasa”, do oceny użytkownika — przełącznik w grze, reguła `pas-asteroid`, „Nowa gra: pole 3D”):
//   dywan  — dawny obraz: skały gry pod płaszczyzną (`beltPlayZ`), pasma tła głęboko pod nią (`−rock.z`) — bit w bit;
//   cienki / gruby — pole w objętości wokół płaszczyzny gry (z = 0): okręt leci PRZEZ pole.
// Domyślny tryb modułu to `dywan` — każda strona poza nową grą (dema, testy) ma dawne dane. Nową grę przestawia
// `src/gra/swiat.js` (`GRUBOSC_PASA_GRY`) przed startem pasa; zmiana w biegu (`ustawGruboscPasa`) podbija `wersja`, a obraz
// przepisuje wczytane skały w następnej klatce.
//
// ROZKŁAD — metoda z Worldsmith (`src/render/special/asteroids.js`, `beltRock` — © 2026 Ovidiu Ionescu, licencja MIT;
// nota w `docs/ZASLUGI.md`): wysokość z rozkładu normalnego o σ = 0,42 · T (T — grubość warstwy) z ciężkim ogonem
// (× (1 + u₁ · u₂)), a 30% skał w SKUPISKACH — wokół wspólnej, falującej wysokości skupiska (σ skupiska 0,35 · T) z małym
// rozrzutem (0,12 · T — nasz wybór; wzorzec rozrzuca skupisko wokół jego środka o 0,35 promienia skupiska).
// Rozmiary (rozkład potęgowy: duże rzadko, drobnica gęsto) i skupiska w płaszczyźnie ma już nasze
// pole (`asteroidBeltField.js`: oktawy z β pasma, gęstość pól i rodzin) — z nich zostają nasze dane rozgrywki (typy, rudy,
// olbrzymy, rumowiska). Środek skupiska to szum wartości pola w skali `SKALA_SKUPISK` (te same skały sąsiednie mają
// podobną wysokość — wyspy i półki zamiast równej mgły). Wynik przycięty do ±`PRZYCIECIE` · T.
//
// WARSTWA LOTU (decyzja sesji prowadzącej 2026-12-14, przegląd): w objętości, przez którą leci okręt, są tylko pasmo gry
// i gruz (drobnica bez kolizji) — rozkład wyżej, |z| ≤ `PRZYCIECIE` · T (`zasiegLotu`). Środek i głębia (duże bryły tła,
// których świat gry nie zna) leżą POZA warstwą lotu po obu stronach: |z| = zasięg lotu + promień skały + |N(0; 0,42 T · k)|
// (k: środek 1, głębia 1,8; |g| ≤ 2,5) — głębia kadru nad i pod polem, nie tafla. Wyłączenia wokół olbrzymów liczy pole
// skał bryłą w 3D dla wszystkich pasm (`AsteroidBeltField.zObjetosci` = `wysokoscPola`, `_excluded3D`).

import { hash32, valueNoise2 } from './asteroidBeltField.js';
import { beltPlayZ } from './beltPlayZ.js';

/** Tryby grubości: T [j.] — grubość warstwy (Worldsmith `belt.thickness`). */
export const GRUBOSCI_PASA = Object.freeze({
  dywan: null,
  cienki: Object.freeze({ T: 5000 }),
  gruby: Object.freeze({ T: 14000 })
});
export const TRYBY_PASA = Object.freeze(['dywan', 'cienki', 'gruby']);
/** Tryb nowej gry (`src/gra/swiat.js`), dopóki użytkownik nie wybierze innego przełącznikiem. */
// 'cienki' od rundy poprawek 2026-12-14: po wyjęciu środka i głębi z warstwy lotu 'gruby' rozmywa pole (rzadkie z ukosa),
// a 'cienki' w pomiarze A/B nie jest droższy od dywanu (docs/nowa-gra/PAS-pole-3d-2026-12-14.md).
export const GRUBOSC_PASA_GRY = 'cienki';

/** Mnożnik rozrzutu tła poza warstwą lotu (indeks `BELT_BAND`: PLAY, RUBBLE — 0 = w warstwie lotu; MID, DEEP). */
export const MNOZNIK_TLA = Object.freeze([0, 0, 1, 1.8]);
/** Największy promień skały tła (głębia: d ≤ 4200 — `BELT_BANDS` w asteroidBeltField.js). */
export const R_MAX_TLA = 2100;
export const SKALA_SKUPISK = 22000;
export const UDZIAL_SKUPISK = 0.3;
export const PRZYCIECIE = 1.6;
export const PRZYCIECIE_TLA = 2.5;
const ZIARNO = 0x7A51;

/** Stan trybu (jeden na stronę i na worker). `wersja` rośnie przy każdej zmianie — obraz przepisuje skały. */
export const stanPasa = { tryb: 'dywan', wersja: 0 };

export function ustawGruboscPasa(tryb) {
  const t = String(tryb);
  if (!Object.prototype.hasOwnProperty.call(GRUBOSCI_PASA, t)) throw new Error(`pas: nieznana grubość ${tryb} (${TRYBY_PASA.join(' | ')})`);
  if (stanPasa.tryb !== t) { stanPasa.tryb = t; stanPasa.wersja++; }
  return stanPasa.tryb;
}

/** Czy tryb to pole w objętości (nie dywan). */
export function poleObjetosci(tryb = stanPasa.tryb) {
  return !!GRUBOSCI_PASA[tryb];
}

/** Największe |z| skały warstwy lotu (pasmo gry, gruz) — 0 w dywanie. */
export function zasiegLotu(tryb = stanPasa.tryb) {
  const g = GRUBOSCI_PASA[tryb];
  return g ? PRZYCIECIE * g.T : 0;
}

/** Największe |z| skały w trybie (z tłem poza warstwą lotu) — okno pasm tła obrazu; 0 w dywanie. */
export function zasiegWysokosciPasa(tryb = stanPasa.tryb) {
  const g = GRUBOSCI_PASA[tryb];
  if (!g) return 0;
  let k = 0;
  for (let i = 0; i < MNOZNIK_TLA.length; i++) if (MNOZNIK_TLA[i] > k) k = MNOZNIK_TLA[i];
  return PRZYCIECIE * g.T + R_MAX_TLA + PRZYCIECIE_TLA * 0.42 * g.T * k;
}

function u01(idLo, idHi, salt) {
  return (hash32(ZIARNO, idLo, idHi, salt) + 0.5) / 4294967296;
}

/** Rozkład normalny N(0, 1) z dwóch haszy id (Box–Muller). */
function gauss(idLo, idHi, salt) {
  const a = u01(idLo, idHi, salt);
  const b = u01(idLo, idHi, salt + 1);
  return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b);
}

/**
 * Wysokość środka skały pola w trybie pola 3D (z sceny = z gry, z = 0 — płaszczyzna gry) albo null w dywanie (wołający
 * bierze wtedy dawne z: `beltPlayZ` / `−rock.z`). Czysta funkcja id, miejsca, pasma i promienia skały.
 */
export function wysokoscPola(id, x, y, band, r, tryb = stanPasa.tryb) {
  const g = GRUBOSCI_PASA[tryb];
  if (!g) return null;
  const idn = Number(id) || 0;
  const idLo = idn >>> 0;
  const idHi = Math.floor(idn / 4294967296) >>> 0;
  const T = g.T;
  const kt = MNOZNIK_TLA[band | 0] || 0;
  if (kt > 0) {
    // tło poza warstwą lotu: strona z haszu, odległość od jej brzegu z |N(0; 0,42 T · k)|
    const strona = u01(idLo, idHi, 23) < 0.5 ? -1 : 1;
    let a = gauss(idLo, idHi, 29);
    a = a < 0 ? -a : a;
    if (a > PRZYCIECIE_TLA) a = PRZYCIECIE_TLA;
    return strona * (PRZYCIECIE * T + (Number(r) || 0) + a * 0.42 * T * kt);
  }
  let z;
  if (u01(idLo, idHi, 11) < UDZIAL_SKUPISK) {
    // skupisko: wspólna, falująca wysokość okolicy (szum wartości, ~N(0, 0,35 T)) + mały rozrzut
    const n = valueNoise2(x / SKALA_SKUPISK, y / SKALA_SKUPISK, ZIARNO + (band | 0) * 31)
      + valueNoise2(x / (SKALA_SKUPISK * 0.37), y / (SKALA_SKUPISK * 0.37), ZIARNO + 977) * 0.5;
    const srodek = (n / 1.5 - 0.5) * 2 * 0.6 * T;   // szum ~równomierny w [−0,6 T; 0,6 T] — σ ≈ 0,35 T
    z = srodek + gauss(idLo, idHi, 13) * 0.12 * T;
  } else {
    // pole: N(0, 0,42 T) z ciężkim ogonem (Worldsmith: × (1 + 0,5 · u · u · 2))
    z = gauss(idLo, idHi, 17) * 0.42 * T * (1 + u01(idLo, idHi, 19) * u01(idLo, idHi, 20));
  }
  const lim = PRZYCIECIE * T;
  return z > lim ? lim : (z < -lim ? -lim : z);
}

/** Wysokość skały pola (rekord `AsteroidBeltField`: id, x, y, band, r) — `wysokoscPola`. */
export function wysokoscSkalyPasa(rock, tryb = stanPasa.tryb) {
  return wysokoscPola(rock.id, rock.x, rock.y, rock.band, rock.r, tryb);
}

/** z skały pasma gry: pole 3D (tryb ze `stanPasa`) albo dawne `beltPlayZ` (dywan — bit w bit). */
export function beltPlayZOrVolume(rock) {
  const z = wysokoscSkalyPasa(rock);
  return z === null ? beltPlayZ(rock) : z;
}

/** z skały pasma tła (gruz, środek, głębia): pole 3D albo dawne `−rock.z` (dywan — bit w bit). */
export function beltBackZOrVolume(rock) {
  const z = wysokoscSkalyPasa(rock);
  return z === null ? -rock.z : z;
}

/**
 * Słońce skały pola 3D z wysokością: cień pól (`T` — transmitancja z widoku z góry, `asteroidFieldLight.js`) gęstnieje
 * w środku warstwy; skała nad nią albo pod nią łapie więcej światła (słońce pada pod kątem ~49° — `src/gra/start.js`).
 * T' = T + (1 − T) · max(PODLOGA_SLONCA, smoothstep(0,15 · T, 0,9 · T, |z|)) (T warstwy z trybu): także skała w środku
 * gęstej warstwy dostaje 30% brakującego światła — „noc pola” z widoku z góry (czarna z założenia dawnego dema) w kamerze
 * perspektywy zalewała kadr czernią. W dywanie — T bez zmian.
 */
export const PODLOGA_SLONCA = 0.3;
export function slonceSkalyWysokosc(T, z, tryb = stanPasa.tryb) {
  const g = GRUBOSCI_PASA[tryb];
  if (!g) return T;
  const a = 0.15 * g.T, b = 0.9 * g.T;
  const az = z < 0 ? -z : z;
  const t = az <= a ? 0 : (az >= b ? 1 : (az - a) / (b - a));
  const k = t * t * (3 - 2 * t);
  return T + (1 - T) * (k > PODLOGA_SLONCA ? k : PODLOGA_SLONCA);
}

/**
 * PRZEŁĄCZNIK W GRZE „Pas asteroid” (rejestr `src/gra/przelaczniki.js`, panel F2 — reguła `gra-3d`, „Przełączniki w grze”):
 * grubość pola na żywo (`naZywo` — pas wczytuje skały od nowa w następnych klatkach, bez nowych pipeline'ów). Rejestruje
 * go `src/gra/start.js` przed budową świata (wartość startu → `startSwiata({ trybPasa })`).
 */
export const PRZELACZNIK_GRUBOSCI_PASA = Object.freeze({
  id: 'pasGrubosc',
  nazwa: 'Pas asteroid',
  krotko: 'pas',
  opis: 'Grubość pola asteroid: dywan (dawny — skały pod płaszczyzną), cienka albo gruba warstwa skał wokół okrętu.',
  opcje: [{ wartosc: 'dywan', etykieta: 'dywan (dawny)' }, { wartosc: 'cienki', etykieta: 'cienki' }, { wartosc: 'gruby', etykieta: 'gruby' }],
  domyslna: GRUBOSC_PASA_GRY,
  tryb: 'naZywo',
  przyZmianie: (v) => { ustawGruboscPasa(v); }
});
