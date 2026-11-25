// src/data/fleetHulls.js
//
// KADŁUBY GRY DLA KLAS FLOT SEKTORA (bitwa w strefie — etap 2, docs/PLAN-mapa-gwiezdna.md § „Model walki”, reguła
// `strefa-w-grze`): skład floty z mapy gwiezdnej (`fleetComposition` — klasy `FLEET_HULL_CLASSES`: fregata, niszczyciel,
// pancernik, lotniskowiec, frachtowce) → klucz wezwania gry (`callInSupport` / `spawnCallInShip` w index.html — te same
// kadłuby, uzbrojenie `equipNpcWeapons` przez politykę wezwania) i tryb strony (`mode`: 'pirate' — wróg,
// 'friendly' — Terra Nova; atak na floty frakcji przyjdzie z piractwem gracza). Wybór wariantu z hasza id floty i indeksu
// okrętu w składzie (bez `Math.random` — ta sama banda ma zawsze te same kadłuby). Moduł czysty.

import { hashU32 } from '../game/sector/sectorRandom.js';

/** Warianty kadłuba na klasę: { key (klucz wezwania), mode }. Piraci — kadłuby rajderskie, frakcje — Terra Nova. */
export const FLEET_HULLS = Object.freeze({
  pirate: Object.freeze({
    fregata: Object.freeze([{ key: 'frigate_pd', mode: 'pirate' }]),
    niszczyciel: Object.freeze([{ key: 'destroyer', mode: 'pirate' }]),
    pancernik: Object.freeze([{ key: 'pirate_battleship', mode: 'pirate' }]),
    // piraci nie mają lotniskowców — gdyby skład go podał, staje pancernik
    lotniskowiec: Object.freeze([{ key: 'pirate_battleship', mode: 'pirate' }])
  }),
  faction: Object.freeze({
    fregata: Object.freeze([{ key: 'frigate_pd', mode: 'friendly' }, { key: 'frigate_laser', mode: 'friendly' }]),
    niszczyciel: Object.freeze([{ key: 'destroyer', mode: 'friendly' }]),
    pancernik: Object.freeze([{ key: 'battleship', mode: 'friendly' }]),
    lotniskowiec: Object.freeze([{ key: 'carrier', mode: 'friendly' }])
  })
});

/** Klasy floty, które bitwa wystawia (frachtowce konwoju — poza bitwą w tej wersji). */
export const FLEET_COMBAT_CLASSES = Object.freeze(['fregata', 'niszczyciel', 'pancernik', 'lotniskowiec']);

/** Kadłub gry dla okrętu `index` klasy `cls` floty `fleet` → { key, mode } albo null (klasa bez kadłuba bitwy). */
export function fleetHullFor(fleet, cls, index) {
  const table = fleet?.kind === 'pirate' ? FLEET_HULLS.pirate : FLEET_HULLS.faction;
  const opts = table[cls];
  if (!opts || !opts.length) return null;
  const h = hashU32('kadłub floty', String(fleet?.id || ''), String(cls), index | 0);
  return opts[h % opts.length];
}
