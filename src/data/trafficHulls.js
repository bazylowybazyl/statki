// src/data/trafficHulls.js
//
// Kadłuby ruchu v2 (docs/PLAN-ruch-v2-w-grze.md § 3.1 i § 5, zadanie Z4).
//
// Kurs ruchu zna tylko `unitClass`: klasę z gry (`freighter-medium`), kadłub
// statku firmy albo kupca (`container_ship`, `heavy_freighter`) albo rolę
// (`raider`, `tug`, `warfleet`). Tu klasa dostaje profil kadłuba
// (HULL_RENDER_PROFILES) i sprite. Bez tego każda klasa bez profilu spadała
// w dokach na obrys kontenerowca (dockLayout.hullFootprint), a render proxy
// w bańce nie miałby czego narysować.
//
// Czyste dane bez DOM i Three — czyta je render proxy (src/3d/shipProxyBatch3D.js),
// a gabaryty może brać i worker ruchu. Sprite'y przez `new URL(literał,
// import.meta.url)`: Vite dołącza plik do builda, w node to ścieżka file://.
import { HULL_RENDER_PROFILES, HULL_RENDER_WORLD_SCALE, getHullRenderSize } from './ships.js';
import { WORK_HULLS } from './workHulls.js';
// Ruch cywilny tylko w 3D (2026-12-03): kadłub z modelem 3D (src/data/trafficHullModels.js) ma sprite = rzut modelu
// z góry (maska fizyki) i dysze MAIN z modelu — tabela generowana scripts/kadluby-ruchu-3d.mjs.
import { TRAFFIC_HULL_LAYOUTS } from './trafficHullLayouts.js';

/**
 * Kadłuby, które ruch v2 umie narysować.
 *   sprite  URL obrazka
 *   png     [szer., wys.] płótna PNG — rozmiar w grze bez czekania na obraz
 *           (getHullRenderSize), pilnuje go test z nagłówkiem pliku
 *   main    dysze MAIN [x, y, d] w pikselach PNG od środka płótna (+x dziób,
 *           +y prawa burta = dół obrazka, jak markery edytora), d = średnica
 *           wylotu; zmierzone na sprite'ach 2026-09-26 (rufa = lewa krawędź)
 *   editorKey  zamiast `main`: dysze i rozmiar silników z danych edytora
 *           (SHIP_EDITOR_DEFAULTS, ENGINE_FX_DEFAULTS) jak u NPC
 *   fx      palety silników, gdy inne niż zapasowe (ENGINE_FX_FALLBACK)
 */
const PIRATE_FX = Object.freeze({ mainPalette: 'rakieta', warpPalette: 'crimson' });
/**
 * Statek roboczy złomowania z kreatora kadłubów: płótno i dysze MAIN z tabeli generowanej (src/data/workHulls.js),
 * sprite wypieczony z kompozytora (assets/ships/work/ — scripts/webgpu/kreator-kadluby-gry.mjs). URL jako literał
 * (Vite dołącza plik do builda).
 */
const workHull = (id, sprite) => Object.freeze({ sprite, png: WORK_HULLS[id].png, main: WORK_HULLS[id].main });

const TRAFFIC_HULLS_BASE = Object.freeze({
  inter_station_shuttle: Object.freeze({
    sprite: new URL('../../assets/inter_station_shuttle.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-448, -114, 70], [-448, 104, 70]]
  }),
  container_ship: Object.freeze({
    sprite: new URL('../../assets/container_ship.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-785, -156, 68], [-814, -12, 90], [-785, 132, 68]]
  }),
  long_haul_freighter: Object.freeze({
    sprite: new URL('../../assets/long_haul_freighter.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-786, -148, 68], [-805, -18, 95], [-786, 114, 68]]
  }),
  // Sprite Z11 (E13, 2026-10-23): ładownia 3 × 8 (puste pokłady — heavy_freighter_empty.png, cargoBays.js),
  // 4 bębny dysz na rufie jak holownik serwisowy (ten sam obrys płótna).
  heavy_freighter: Object.freeze({
    sprite: new URL('../../assets/ships/heavy_freighter.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-815, -181, 90], [-815, -71, 92], [-815, 40, 92], [-815, 148, 90]]
  }),
  // Jeden sprite całego składu (2760 j.) — tyle, ile widać z daleka i w porcie. Awans do NPC (E6, 2026-10-26):
  // JEDEN kadłub na belkach z tego sprite'a (~8,7 tys. węzłów, budowa ~2,3 ms — scripts/koszt-kadluba-ruchu.mjs), nie
  // pociąg megafreighterTrain.js; mostek — wariant `sklad` strefy lokomotywy (resolveBridgeVariant).
  // MODEL Z BLENDERA (megafrachtowiec TN, 2026-12-03): sprite to rzut modelu `megafrachtowiec-tn` z góry (płótno 2760 ×
  // 400 j., 1 px/j. — scripts/statki-glb-gry.mjs), kadłub 2755 × 365 j. Pięć dysz MAIN jak na modelu: duża w osi i cztery
  // w narożach rufy (górna i dolna na każdej burcie leżą w rzucie jedna nad drugą — markery rozsunięte o ±2 px, żeby
  // każdy trafił w swoją oś, src/data/mainNozzleAxes.js). Dawny sprite składu (assets/megafreighter.png) zostaje w demach.
  megafreighter: Object.freeze({
    sprite: new URL('../../assets/ships/megafrachtowiec-tn.png', import.meta.url).href,
    png: [2760, 400],
    main: [[-1372, 0, 116], [-1335, -120, 80], [-1335, -116, 80], [-1335, 116, 80], [-1335, 120, 80]]
  }),
  heavy_harvester: Object.freeze({
    sprite: new URL('../../assets/heavy_harvester.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-797, -193, 74], [-838, -96, 43], [-827, -24, 51], [-837, 50, 44], [-797, 145, 74]]
  }),
  belter: Object.freeze({
    sprite: new URL('../../assets/belter.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-594, -161, 85], [-591, -22, 76], [-594, 116, 85]]
  }),
  surveyor: Object.freeze({
    sprite: new URL('../../assets/surveyor.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-740, -43, 60], [-740, 29, 60]]
  }),
  refinery_tender: Object.freeze({
    sprite: new URL('../../assets/refinery_tender.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-757, -186, 84], [-758, -18, 117], [-757, 150, 84]]
  }),
  tanker: Object.freeze({
    sprite: new URL('../../assets/tanker.png', import.meta.url).href,
    png: [1780, 884],
    main: [[-784, -153, 69], [-806, -17, 97], [-784, 121, 69]]
  }),
  salvage_hauler: Object.freeze({
    sprite: new URL('../../assets/salvage_hauler.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-789, -149, 65], [-808, -16, 97], [-789, 118, 65]]
  }),
  work_zlomiarz: workHull('work_zlomiarz', new URL('../../assets/ships/work/zlomiarz.png', import.meta.url).href),
  work_paszcza: workHull('work_paszcza', new URL('../../assets/ships/work/paszcza.png', import.meta.url).href),
  work_mlyn: workHull('work_mlyn', new URL('../../assets/ships/work/mlyn.png', import.meta.url).href),
  work_rafineria: workHull('work_rafineria', new URL('../../assets/ships/work/rafineria.png', import.meta.url).href),
  work_rampowiec: workHull('work_rampowiec', new URL('../../assets/ships/work/rampowiec.png', import.meta.url).href),
  work_dzwig: workHull('work_dzwig', new URL('../../assets/ships/work/dzwig.png', import.meta.url).href),
  construction_tug: Object.freeze({
    sprite: new URL('../../assets/construction_tug.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-727, -132, 77], [-728, -18, 71], [-727, 97, 77]]
  }),
  // Holownik serwisowy (src/game/serviceTug.js): sprite zastępczy = przebarwiony heavy_freighter_empty.png (ten sam
  // obrys, 4 bębny dysz na rufie); docelowy wg assets/ships/service_tug.prompt.md. Poza klasami ruchu v2.
  service_tug: Object.freeze({
    sprite: new URL('../../assets/ships/service_tug.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-822, -181, 85], [-822, -71, 85], [-822, 40, 85], [-822, 148, 85]]
  }),
  // Rajder to okręt bojowy: po awansie do NPC walczy (trafficPromotion.js), mostek poziomu II, gniazda w edytorze.
  pirate_raider: Object.freeze({
    sprite: new URL('../../assets/pirate_raider.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-784, -122, 68], [-778, -2, 64], [-784, 118, 68]],
    fx: PIRATE_FX
  }),
  smuggler: Object.freeze({
    sprite: new URL('../../assets/smuggler.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-732, -111, 73], [-730, -11, 50], [-732, 89, 73]],
    fx: PIRATE_FX
  }),
  repair_drone: Object.freeze({
    sprite: new URL('../../assets/repair_drone.png', import.meta.url).href,
    png: [1536, 1024],
    main: [[-320, -116, 80], [-320, 34, 80]]
  }),
  distress_beacon_ship: Object.freeze({
    sprite: new URL('../../assets/distress_beacon_ship.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-560, -72, 77], [-560, 98, 77]]
  }),
  // Okręty Terra Novy: role bez własnych sprite'ów (łowca, policja, wojna) i zapas
  // okrętów frakcji w halach K-7 / na redzie wojskowej (shipyards.WARSHIP_CLASSES,
  // portParking.placeFleetStock).
  terran_frigate: Object.freeze({
    sprite: new URL('../assets/ships/terranfrigate.png', import.meta.url).href,
    png: [2400, 1792],
    editorKey: 'frigate'
  }),
  terran_destroyer: Object.freeze({
    sprite: new URL('../assets/ships/terrandestroyer.png', import.meta.url).href,
    png: [768, 573],
    editorKey: 'destroyer'
  }),
  terran_battleship: Object.freeze({
    sprite: new URL('../assets/ships/terranbattleship.png', import.meta.url).href,
    png: [1158, 714],
    editorKey: 'battleship'
  }),
  terran_carrier: Object.freeze({
    sprite: new URL('../assets/ships/citadella-tn.png', import.meta.url).href,
    png: [2160, 800],
    editorKey: 'terran_carrier'
  }),
  // Okręty piratów (demo dema/wybuchy-webgpu.html — okręty przy pomostach bazy jako proxy); w grze te kadłuby mają
  // pełni NPC (index.html, HULL_SPRITE_PATHS_BY_ID).
  pirate_frigate: Object.freeze({
    sprite: new URL('../assets/ships/piratefrigate.png', import.meta.url).href,
    png: [1942, 809],
    editorKey: 'pirate_frigate'
  }),
  pirate_destroyer: Object.freeze({
    // sprite = rzut modelu z Blendera `niszczyciel-piraci` (scripts/statki-glb-gry.mjs, 4 px/j.)
    sprite: new URL('../assets/ships/niszczyciel-piraci.png', import.meta.url).href,
    png: [1440, 480],
    editorKey: 'pirate_destroyer'
  }),
  pirate_battleship: Object.freeze({
    // sprite = rzut modelu z Blendera `pancernik-piraci` (scripts/statki-glb-gry.mjs, 2 px/j.)
    sprite: new URL('../assets/ships/pancernik-piraci.png', import.meta.url).href,
    png: [1440, 640],
    editorKey: 'pirate_battleship'
  }),
  // Sprite'y Z11 (E13, 2026-10-22; opisy assets/ships/*.prompt.md): role łowcy, policji i ratownika dostały własne
  // kadłuby zamiast fregaty Terra Novy i statku z boją. Na końcu rejestru — indeksy TRAFFIC_HULL_IDS starszych
  // kadłubów (blok migawki `traffic`) bez zmian. Dysze zmierzone na kanale alfa (oś wylotu ~25 px za rufą).
  bounty_hunter: Object.freeze({
    sprite: new URL('../../assets/ships/bounty_hunter.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-812, -124, 140], [-812, 115, 140]]
  }),
  police_cutter: Object.freeze({
    sprite: new URL('../../assets/ships/police_cutter.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-754, -172, 150], [-754, 173, 150]]
  }),
  rescue_ship: Object.freeze({
    sprite: new URL('../../assets/ships/rescue_ship.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-770, -172, 135], [-770, 168, 135]]
  }),
  // PROMY Z LUDŹMI (workforce W7, docs/PROPOZYCJA-workforce.md § 4.1): własne kadłuby pasażerskie. Do czasu sprite'ów
  // z generatora (prompty `assets/ships/<id>.prompt.md` — edycja frachtowca tej samej ładowni) rysują się OBECNYMI
  // sprite'ami frachtowców bazowych (decyzja użytkownika D14: prom międzystacyjny, kontenerowiec, dalekiego zasięgu),
  // więc dysze, mostek, rdzeń, zbiornik, lampy i obrys 3D mają liczby kadłuba bazowego.
  // AGENT: po PNG z generatora (`assets/ships/<id>.prompt.md`, płótno 1774 × 887 jak bazowy) podmienić `sprite` na `assets/ships/<id>.png`, ustawić markery na nowo (mostek, rdzeń, zbiornik, dysze MAIN / SIDE — reguła `ruch-banka`, „Kadłuby ruchu”) i przeliczyć tabele obrazu proxy: `node scripts/rdzenie-auto-ruchu.mjs`, `node scripts/lampy-nawigacyjne.mjs --zapisz` (reguła `ruch-banka`, „MODELE I CIEŃ NA PROXY”).
  crew_shuttle: Object.freeze({
    sprite: new URL('../../assets/inter_station_shuttle.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-448, -114, 70], [-448, 104, 70]]
  }),
  crew_liner: Object.freeze({
    sprite: new URL('../../assets/container_ship.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-785, -156, 68], [-814, -12, 90], [-785, 132, 68]]
  }),
  colony_liner: Object.freeze({
    sprite: new URL('../../assets/long_haul_freighter.png', import.meta.url).href,
    png: [1774, 887],
    main: [[-786, -148, 68], [-805, -18, 95], [-786, 114, 68]]
  })
});

/**
 * Kadłuby ruchu, które ruch v2 umie narysować (opis pól wyżej). Kadłub z ułożonym modelem 3D (TRAFFIC_HULL_LAYOUTS):
 * `sprite` = rzut modelu z góry (maska fizyki: kolizje, trafienia, rany — rysuje się model), `main` = dysze modelu,
 * płótno `png` i rozmiar w grze bez zmian. Kolejność = kolejność wpisów wyżej (indeksy TRAFFIC_HULL_IDS bloku migawki).
 */
export const TRAFFIC_HULLS = Object.freeze(Object.fromEntries(Object.entries(TRAFFIC_HULLS_BASE).map(([id, def]) => {
  const L = TRAFFIC_HULL_LAYOUTS[id];
  if (!L) return [id, def];
  return [id, Object.freeze({ ...def, sprite: L.sprite, main: L.main && L.main.length ? L.main : def.main })];
})));

/**
 * Klasy i role kursów, które nie są same id kadłuba. Klasa będąca kadłubem
 * z TRAFFIC_HULLS (statki firm: `hullForVanClass`, kupcy: `agentFleets`)
 * rozwiązuje się na siebie.
 */
export const TRAFFIC_UNIT_HULLS = Object.freeze({
  // Kursy bez przypisanego statku — przewozy i wyprawy górnicze (trafficDirector
  // unitClassFor → shipmentOrders.pickVanClass). Sylwetki jak vany w index.html
  // (FREIGHTER_HULL_BY_TYPE) poza `capital`: klasy heavy i mega (≥ 380 t) to
  // ciężki frachtowiec, jak statki firm (transportCompanies.hullForVanClass).
  'freighter-small': 'inter_station_shuttle',
  'freighter-medium': 'container_ship',
  'freighter-large': 'long_haul_freighter',
  'freighter-capital': 'heavy_freighter',
  // Piractwo (piracy.js): rejd i przemyt.
  raider: 'pirate_raider',
  smuggler: 'smuggler',
  // Łowca nagród frakcji (piracy.js, kurs PATROL): sprite Z11, kadłub bojowy z mostkiem i gniazdami.
  hunter: 'bounty_hunter',
  // Złomiarze (scrapperFleets.js): holownik po wrak — tnie albo holuje.
  // Od 2026-11-11 złomiarz z kreatora kadłubów (widły, 4 wysięgniki, kosz) — dawny sprite: 'salvage_hauler'.
  tug: 'work_zlomiarz',
  // Wyprawa wojenna (warDispatcher.js): jeden kurs = cała flota. TODO AGENT:
  // rodziny frakcyjne z Z11 (mars_/inner_/belt_/outer_destroyer…, z mostkami)
  // i szyk kilku proxy na kurs; dziś jeden niszczyciel Terra Novy.
  warfleet: 'terran_destroyer',
  // Role, których ruch v2 jeszcze nie wystawia — kadłuby Z11: kuter policji (bojowy, mostek i 2 gniazda)
  // i statek ratunkowy (cywilny, mostek cywilny bez gniazd).
  police: 'police_cutter',
  rescue: 'rescue_ship',
  // Promy z ludźmi (workforce — src/data/workforce.js `CREW_CLASS_BY_VAN`): własne kadłuby pasażerskie (W7) na
  // obrysie frachtowca tej samej ładowni (te same gabaryty — stanowiska i doki bez zmian).
  'crew-small': 'crew_shuttle',
  'crew-medium': 'crew_liner',
  'crew-large': 'colony_liner'
});

/** Klasa spoza rejestru: obrys jak w dockLayout.hullFootprint (kontenerowiec). */
export const TRAFFIC_FALLBACK_HULL = 'container_ship';

/** Id kadłuba dla klasy kursu (zawsze kadłub z TRAFFIC_HULLS). */
export function resolveTrafficHullId(unitClass) {
  const key = String(unitClass || '');
  const mapped = TRAFFIC_UNIT_HULLS[key];
  if (mapped) return mapped;
  return TRAFFIC_HULLS[key] ? key : TRAFFIC_FALLBACK_HULL;
}

/** Czy klasa kursu ma w rejestrze własny kadłub (bez zapasowego obrysu). */
export function isKnownTrafficUnitClass(unitClass) {
  const key = String(unitClass || '');
  return !!(TRAFFIC_UNIT_HULLS[key] || TRAFFIC_HULLS[key]);
}

/** Profil kadłuba klasy kursu (HULL_RENDER_PROFILES). */
export function trafficHullProfile(unitClass) {
  return HULL_RENDER_PROFILES[resolveTrafficHullId(unitClass)];
}

/**
 * Gabaryty klasy kursu w jednostkach świata — ten sam wzór co
 * dockLayout.hullFootprint (długość × 0,6, 2 × promień × 0,6), tylko klasa
 * przechodzi przez rejestr zamiast spadać na kontenerowiec.
 */
export function trafficHullFootprint(unitClass) {
  const profile = trafficHullProfile(unitClass);
  return {
    length: profile.length * HULL_RENDER_WORLD_SCALE,
    width: profile.radius * 2 * HULL_RENDER_WORLD_SCALE
  };
}

/**
 * Płaszczyzna sprite'a w grze { w, h } (j. świata) — getHullRenderSize z płótnem
 * PNG, jak kadłub pełnego NPC z tego obrazka (index.html, getNpcHexInitSource).
 */
export function trafficHullRenderSize(hullId) {
  const hull = TRAFFIC_HULLS[hullId];
  if (!hull) return null;
  return getHullRenderSize(hullId, hull.png[0], hull.png[1]);
}
