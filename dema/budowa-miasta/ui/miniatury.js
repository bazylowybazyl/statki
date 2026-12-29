// Miniatury budowli na kartach paska: rodzaj z `BUDOWLE` → portret modelu (320 × 232, przezroczyste tło, miękki cień), leży obok modelu w `tn2`.
// Robi je i uzupełnia tę listę `scripts/blender/budowle-miasta/miniatury.py` (samo po eksporcie budowli). Bez portretu karta pokazuje ikonę grupy. `linia` i `rury` to karty tras, nie budowle.
import { BUDOWLE } from '../../../src/game/cityBuilder/budowleBudowy.js';

const Z_PORTRETEM = [
  'stacja-mediow', 'elektrownia', 'turbina', 'mala-elektrownia', 'farma-sloneczna', 'magazyn-energii', 'ujecie-wody', 'oczyszczalnia',
  'magazyn', 'komisariat', 'straz-pozarna', 'szpital', 'przychodnia', 'posterunek', 'szkola', 'uczelnia', 'port-kolonistow', 'stacja-aut',
  'ratusz', 'bank', 'baza-robotow', 'park-maly', 'park-sredni', 'park-duzy', 'wesole-miasteczko', 'stadion-maly', 'stadion-duzy',
  'stadion-galaktyczny', 'kasyno-male', 'kasyno-lodzik', 'kasyno-miejskie', 'kasyno-luksusowe', 'hotel-tani', 'hotel-miejski',
  'hotel-luksusowy', 'linia', 'rury'
];
export const MINIATURY = Object.freeze(Object.fromEntries(Z_PORTRETEM.map((r) => [r, `/dema/budynki-miasta/tn2/${BUDOWLE[r]?.model ?? `tn-bo-${r}`}.webp`])));
