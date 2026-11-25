// src/game/zone/zoneFxSpecs.js
//
// EFEKTY PRZEJŚĆ STREFY — wpisy rejestru gry (`ZoneTransitionFx.register(kind, { name, durations, minHold, cover })`,
// SPEC § „Haki przejść (API)”, docs/PLAN-mapa-gwiezdna.md). Czysty moduł (bez three i DOM): czasy faz i funkcja
// zakrycia `cover(phase, u)` pochodzą z osi czasu efektów (`src/render/zoneFxLook.js` — ta sama, z której rysuje obraz
// `src/3d/zoneFx/`), więc gra i obraz liczą zakrycie jednym wzorem: `cover = 1` = kadr zakryty w całości.
//
// Nazwy efektów: skoki ('depart', 'arrive', 'intercept', 'disengage') — 'tunel': zakrycie rysuje obraz (czoło błysku
// w scenie Core3D), strona nie kładzie czerni; mapa układu ↔ mapa gwiezdna ('mapOpen', 'mapClose') — 'fade': zakrycie
// to ciemna kurtyna, którą strona rysuje na kanwie gry jak dawniej (`drawZoneTransitionCover` — także nad CIC, którego
// Core3D nie rysuje), z czasami i krzywą efektu.
//
// Przełącznik A/B i zapas: `?przejscia=fade` — bez wpisów (dawne wygaszenie 0,35 s); `?strefaObraz=0` — też bez wpisów
// (obraz strefy wyłączony = nie ma kto narysować czoła błysku).
import { ZONE_FX_TIMING, ZONE_FX_KINDS } from '../../render/zoneFxLook.js';
import { ZoneTransitionFx } from './zoneTransitions.js';

/** Nazwa efektu na rodzaj przejścia (`transition.fx`; 'fade' — zakrycie rysuje strona). */
export const ZONE_FX_NAMES = Object.freeze({
  depart: 'tunel', arrive: 'tunel', intercept: 'tunel', disengage: 'tunel', mapOpen: 'fade', mapClose: 'fade'
});

/** Wpisy rejestru: rodzaj → { name, durations, minHold, cover }. */
export function zoneFxSpecs() {
  const out = {};
  for (const kind of ZONE_FX_KINDS) {
    const t = ZONE_FX_TIMING[kind];
    out[kind] = { name: ZONE_FX_NAMES[kind], durations: { ...t.durations }, minHold: t.minHold, cover: t.cover };
  }
  return out;
}

/** Efekty włączone? `search` — adres strony (`location.search`). */
export function zoneFxEnabled(search = '') {
  const q = String(search || '');
  return !/[?&]przejscia=fade\b/.test(q) && !/[?&]strefaObraz=0\b/.test(q);
}

/**
 * Wpisuje efekty do rejestru przejść (raz, przed pierwszym przejściem — także przed wznowieniem po przeładowaniu
 * strony). Zwraca true, gdy wpisane; false — `?przejscia=fade` albo `?strefaObraz=0` (zostaje efekt domyślny).
 */
export function installZoneFxSpecs(search = '', registry = ZoneTransitionFx) {
  if (!zoneFxEnabled(search)) return false;
  const specs = zoneFxSpecs();
  for (const kind of ZONE_FX_KINDS) registry.register(kind, specs[kind]);
  return true;
}
