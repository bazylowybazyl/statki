/**
 * UKŁADY GWIEZDNE — rejestr układów, które gra umie zbudować (2026-11-07, decyzja użytkownika: układów ma być
 * dużo, podróż między nimi jak w Starsectorze — strefa międzygwiezdna; najtańsza droga: przeładowanie strony).
 *
 * Strona gry buduje JEDEN układ przy starcie (świat, planety, pasy, stacje powstają raz), więc przejście do innego
 * układu = przeładowanie strony z innym `systemId` (zapis gracza `src/game/playerSave.js` albo `?uklad=<id>`).
 * W obrębie jednej strony identyfikatory ciał są lokalne dla układu ('earth', 'mars') — nie zderzają się, bo drugi
 * układ nigdy nie jest załadowany obok. Globalny identyfikator (mapa gwiezdna, zapis) = `<systemId>:<idLokalny>`
 * (`globalBodyId`).
 *
 * Układ Słoneczny (`sol`) to ręcznie zrobiony rdzeń: geometria z `systemMap.js` (orbity rozgrywkowe, księżyce,
 * gigantyczne słońce), a jego treść — fabuła, ekonomia ruchu v2 (rynki `src/data/markets.js`), ringi „Halo”,
 * hala K-7, przelot NEA — jest przypięta do jego lokalnych id. UKŁADY PROCEDURALNE (2026-11-24) to wpisy z sektora
 * mapy gwiezdnej (`src/game/sector/`: `generateSector({ seed: SECTOR_SEED })` → `sectorRegistryEntries`) — te same
 * pola, planety `p<n>` z rodzajem i ziarnem generatora planet (`src/3d/planetGen/`), `home: null`, `handmade: false`.
 * Sektor buduje się LENIWIE (pierwsze pytanie o układ spoza ręcznych, ~15 ms): worker ruchu i testy, które czytają
 * tylko `SOL_SYSTEM`, go nie liczą.
 *
 * Pola układu:
 *  - `id`, `name` (UI), `label` (krótki podpis gwiazdy na radarze i w CIC);
 *  - `star`: `r` (promień tarczy w j. — obraz, radar, CIC, studnia), `spectral`, `color` (rdzeń / środek / brzeg tarczy);
 *  - `planets`, `moons` — tabele w formacie `systemMap.js` (`buildSystemMap(…, { planets })`);
 *  - `home` — dom gracza w tym układzie: `planetId` (port wezwań, POWRÓT, holownik), `stationId` (start gry swobodnej
 *    przy tej stacji), `berthIds` (stanowiska domowe gracza w ruchu v2) — null, gdy układ nie ma domu;
 *  - `handmade` — treść ręczna (fabuła, ekonomia z tabel, ringi) istnieje tylko dla tego układu;
 *  - tylko układy z sektora: planety z `type` i `seed` (generator planet), `belts` (`{ id, kind: 'asteroid' | 'ice',
 *    innerAU, outerAU }`), `companion` (gwiazda towarzysząca), `sector` (położenie, strefa, frakcja…).
 *
 * Moduł czysty (strona, worker ruchu, testy node): importuje tylko `systemMap.js` i czyste moduły sektora (bez cyklu —
 * sektor nie importuje rejestru).
 */
import { SYSTEM_MAP_CONSTANTS, SYSTEM_MAP_PLANETS, SYSTEM_MAP_MOONS } from './systemMap.js';
import { generateSector } from '../game/sector/sectorGen.js';
import { sectorRegistryEntries } from '../game/sector/sectorRegistry.js';

export const DEFAULT_STAR_SYSTEM_ID = 'sol';

export const SOL_SYSTEM = Object.freeze({
  id: 'sol',
  name: 'Układ Słoneczny',
  label: 'SOL',
  star: Object.freeze({
    id: 'sun',
    spectral: 'G2V',
    r: SYSTEM_MAP_CONSTANTS.sunRadius,
    color: Object.freeze({ core: '#ffe88a', mid: '#ffbe3b', rim: '#ff8c1a' })
  }),
  planets: SYSTEM_MAP_PLANETS,
  moons: SYSTEM_MAP_MOONS,
  home: Object.freeze({
    planetId: 'earth',
    stationId: 'earth',
    // C-01 hali K-7 nr 0 (reguła `ruch-banka`, STANOWISKO DOMOWE) — ten sam wpis czyta worker ruchu (trafficProtocol.js)
    berthIds: Object.freeze(['earth:K7-1:C-01'])
  }),
  handmade: true
});

/**
 * STRONA PUSTKI (`?strefa=1`, strefa międzygwiezdna w grze — docs/PLAN-mapa-gwiezdna.md § „SPEC wdrożenia w grze”,
 * reguła `strefa-w-grze`): świat bez planet, pasów, stacji i treści ręcznej, w którym gra stoi w trybie strefy (lot po
 * mapie gwiezdnej) albo bitwy po przechwyceniu. Gwiazda NIERYSOWANA (`star.hidden`; tarcza mała — bez studni i
 * przeszkody w środku świata bitwy), światło kierunkowe zostaje (kadłuby oświetlone). Poza `allStarSystems()` i
 * `getStarSystem` — zapis gracza nie wskazuje pustki (`systemId` = ostatnio opuszczony układ).
 */
export const VOID_SYSTEM_ID = 'pustka';
export const VOID_SYSTEM = Object.freeze({
  id: VOID_SYSTEM_ID,
  name: 'Strefa międzygwiezdna',
  label: 'STREFA',
  star: Object.freeze({
    id: 'sun',
    spectral: '—',
    r: 2000,
    hidden: true,
    color: Object.freeze({ core: '#ffe88a', mid: '#ffbe3b', rim: '#ff8c1a' })
  }),
  planets: Object.freeze([]),
  moons: Object.freeze([]),
  belts: Object.freeze([]),
  home: null,
  handmade: false,
  void: true
});

/** Adres strony pustki: `?strefa=1`. */
export function isVoidPageSearch(search) {
  try { return new URLSearchParams(String(search || '')).get('strefa') === '1'; } catch { return false; }
}

/** Układy z treścią ręczną (dziś tylko Słońce) — wchodzą do rejestru sektora w swoje miejsca. */
export const STAR_SYSTEMS = Object.freeze({ [SOL_SYSTEM.id]: SOL_SYSTEM });

/**
 * ZIARNO SEKTORA (decyzja 2026-11-24): stałe ziarno kampanii — każdy gracz ma ten sam sektor, a `systemId` z zapisu
 * gracza (np. 'hf-0042') zawsze wskazuje ten sam układ. Zapis gracza nie niesie ziarna sektora; gdy strefa
 * międzygwiezdna wejdzie do gry, zapis dostanie `sectorSeed` / `sectorVersion` (docs/PLAN-mapa-gwiezdna.md,
 * „Wpięcie w grę” p. 5), a to ziarno zostanie domyślnym. Zmiana generatora sektora, która przenumerowuje układy
 * (`SECTOR_VERSION` + 1), może zmienić treść układu pod tym samym id — id dalej się wczytuje.
 */
export const SECTOR_SEED = 1;

let _sector = null;
let _sectorSystems = null;

/** Sektor mapy gwiezdnej (`generateSector({ seed: SECTOR_SEED })`) — liczony raz, leniwie. */
export function starSector() {
  if (!_sector) _sector = generateSector({ seed: SECTOR_SEED });
  return _sector;
}

/** Cały rejestr: układy sektora (proceduralne) z ręcznymi w swoich miejscach — { id: wpis }, zamrożony. */
export function allStarSystems() {
  if (!_sectorSystems) _sectorSystems = sectorRegistryEntries(starSector(), { handmade: STAR_SYSTEMS });
  return _sectorSystems;
}

const own = (table, key) => Object.prototype.hasOwnProperty.call(table, key);

/** Układ po id (ręczny albo z sektora) albo null. */
export function getStarSystem(id) {
  const key = String(id || '').trim().toLowerCase();
  if (!key) return null;
  if (own(STAR_SYSTEMS, key)) return STAR_SYSTEMS[key];
  const all = allStarSystems();
  return own(all, key) ? all[key] : null;
}

/**
 * Który układ zbudować przy starcie strony: `?uklad=<id>` (narzędzia, A/B), potem `savedSystemId` (zapis gracza),
 * potem domyślny. Nieznany id → domyślny, z polem `rejected` (do dziennika). Wynik: { id, source, rejected }.
 * `source`: 'url' | 'save' | 'default'.
 */
export function resolveStarSystemId(search, savedSystemId, systems = null) {
  let param = null;
  try { param = new URLSearchParams(String(search || '')).get('uklad'); } catch { param = null; }
  // Domyślnie cały rejestr (ręczne + sektor, `getStarSystem`); `systems` — własna tabela (testy).
  const known = (id) => {
    const key = String(id || '').trim().toLowerCase();
    if (!key) return null;
    if (systems) return own(systems, key) ? key : null;
    return getStarSystem(key) ? key : null;
  };
  let rejected = null;
  if (param !== null && param !== '') {
    const id = known(param);
    if (id) return { id, source: 'url', rejected };
    rejected = String(param);
  }
  if (savedSystemId !== null && savedSystemId !== undefined && savedSystemId !== '') {
    const id = known(savedSystemId);
    if (id) return { id, source: 'save', rejected };
    rejected = rejected || String(savedSystemId);
  }
  return { id: DEFAULT_STAR_SYSTEM_ID, source: 'default', rejected };
}

/** Globalny identyfikator ciała (mapa gwiezdna, zapis): `<systemId>:<idLokalny>`. */
export function globalBodyId(systemId, localId) {
  return `${String(systemId || DEFAULT_STAR_SYSTEM_ID)}:${String(localId || '')}`;
}

/** Dom gracza w układzie albo null (układ bez domu — start i POWRÓT bez portu macierzystego). */
export function systemHome(system) {
  return system && system.home ? system.home : null;
}
