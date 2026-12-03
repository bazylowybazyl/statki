// src/game/stationCapacity.js — pojemności magazynów stacji, które gra wysyła do ekonomii (ruch v2: start świata
// i `trafficV2.setCapacity`, `index.html` — blok „RUCH v2”; worker przelicza je na skalę świata w
// `src/game/traffic/markets.js`). Zapasem, produkcją i cenami rządzi ruch v2 — tu są same pojemności.
//
// Dawniej liczyła je zakładka INFRASTRUCTURE panelu stacji (siatka budynków wokół stacji, `src/ui/infrastructureUI.js`,
// usunięta 2026-12-02 — decyzja usera „usuń infrastructure”). Pojemność podnosiły tylko magazyny, a gracz nie stawiał
// ich w grze — zostały te, które zakładka stawiała przy starcie (`autopopulate`): Ziemia po 2 każdego rodzaju, Mars po
// 1, Jowisz 1 magazyn paliwa. Liczby są te same co przed usunięciem (odczyt z gry 2026-12-02, test
// `tests/stationCapacity.test.mjs`). Czysty moduł (bez three, DOM i `window`).
import { RESOURCES, RESOURCE_KEYS, TIER, CATEGORY, getResourceCapacityFactor } from '../data/resources.js';

const ECONOMY_BASE_CAPACITY_BY_TIER = { [TIER.RAW]: 250, [TIER.REFINED]: 150, [TIER.COMPONENT]: 60 };
// `capacityFactor` odróżnia skrzynię amunicji od torpedy — obie są komponentem T2, ale port trzyma dziesiątki tysięcy
// jednych i kilkaset drugich. Bez tego mnożnika gra liczyłaby magazyny inaczej niż demo i skrypt pomiarowy.
export const ECONOMY_BASE_CAPACITY = Object.freeze(Object.fromEntries(
  RESOURCE_KEYS.map(key => [key,
    (ECONOMY_BASE_CAPACITY_BY_TIER[RESOURCES[key].tier] ?? 100) * getResourceCapacityFactor(key)])
));

// Magazyn podnosi pojemność wszystkiego, co należy do jego kategorii (uzbrojenie — magazyn metalu, amunicja — tworzyw).
const STORAGE_BONUS_CATEGORIES = Object.freeze({
  storage_metal: { categories: [CATEGORY.ORE, CATEGORY.METAL, CATEGORY.SALVAGE, CATEGORY.WEAPON], amount: 320 },
  storage_fuel: { categories: [CATEGORY.FUEL], amount: 240 },
  storage_gas: { categories: [CATEGORY.GAS, CATEGORY.VOLATILE], amount: 260 },
  storage_plastics: {
    categories: [CATEGORY.CHEMICAL, CATEGORY.COMPONENT, CATEGORY.ELECTRONIC, CATEGORY.ORDNANCE],
    amount: 180
  }
});
const ECONOMY_STORAGE_BONUS = Object.freeze(Object.fromEntries(
  Object.entries(STORAGE_BONUS_CATEGORIES).map(([buildingId, spec]) => [
    buildingId,
    Object.freeze(Object.fromEntries(
      RESOURCE_KEYS
        .filter(key => spec.categories.includes(RESOURCES[key].category))
        .map(key => [key, spec.amount])
    ))
  ])
));

/** Magazyny stacji (klucz: id stacji małymi literami — jak dawne `autopopulate`). */
export const STATION_STORAGE_BUILDINGS = Object.freeze({
  earth: Object.freeze({ storage_metal: 2, storage_fuel: 2, storage_gas: 2, storage_plastics: 2 }),
  mars: Object.freeze({ storage_metal: 1, storage_fuel: 1, storage_gas: 1, storage_plastics: 1 }),
  jupiter: Object.freeze({ storage_fuel: 1 })
});

/** Pojemności z liczby magazynów (baza + premie kategorii). */
export function computeStorageCapacity(counts) {
  const capacity = { ...ECONOMY_BASE_CAPACITY };
  for (const [buildingId, bonus] of Object.entries(ECONOMY_STORAGE_BONUS)) {
    const count = counts?.[buildingId] || 0;
    if (!count) continue;
    for (const [res, value] of Object.entries(bonus)) capacity[res] = (capacity[res] || 0) + value * count;
  }
  return Object.freeze(capacity);
}

const _byKey = new Map();

/** Pojemności magazynów stacji (obiekt zamrożony — wołający kopiuje); stacja bez magazynów — baza. */
export function getStationCapacity(station) {
  const key = String(station?.id ?? '').toLowerCase();
  const counts = STATION_STORAGE_BUILDINGS[key];
  if (!counts) return ECONOMY_BASE_CAPACITY;
  let cap = _byKey.get(key);
  if (!cap) _byKey.set(key, cap = computeStorageCapacity(counts));
  return cap;
}
