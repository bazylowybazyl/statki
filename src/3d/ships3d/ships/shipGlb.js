// src/3d/ships3d/ships/shipGlb.js
//
// MODELE OKRĘTÓW Z BLENDERA (GLB) w rejestrze modeli gry (2026-12-02, przejście na same statki 3D). Pliki gry
// `assets/ships3d/<model>.glb` robi `scripts/statki-glb-gry.mjs` z eksportów sesji Blendera (`.tmp/blender/<model>/
// eksport/`): bez wież z pliku (wieże rysuje partia wież gry w gniazdach gry), bez naklejek i bez geometrii
// niewidocznej z zewnątrz, odchudzone, kompresja EXT_meshopt_compression. Układ pliku = układ eksportu Blendera
// (glTF +Y w górę): 1 j. = 1 j. gry, środek płótna sprite'a kadłuba = (0, 0) — model leży dokładnie na kratownicy
// kadłuba ze sprite'a (HullBodies.createHull — fizyka bez zmian).
//
// Wynik w kształcie buildShip3D (ships3D.js): `builder` z toGeometry(THREE, skala) (position, normal, uv — rzut
// pudełkowy jak MeshBuilder3D, aMat — materiał palety z nazwy materiału pliku, aShade — ton panelu i AO z COLOR_0
// pliku: R = ton × 0,5 + 0,5, G = AO; plik bez barw — (0, 1)), `palette` — paleta okrętów z Blendera
// (SHIP_GLB_PALETTES: biel Terra Novy; piraci — ta sama paleta z czerwonym pancerzem, wybór per obiekt), heightAt /
// bottomAt / contains — z mapy wysokości rzutu z góry (wieże na pokładzie, osie dysz SIDE, ścianki przekroju).
//
// Pliki idą w tle od importu shipModels3DGame.js (loadShipGlbs — razem z bronią z GLB), gra czeka na nie przed
// rozgrzewką ekranu ładowania (prepareShipModels3D). Model, o który zapytano, zanim plik doszedł, nie jest jeszcze
// gotowy (shipGlbState: 'loading') — shipModels3DGame czeka; brak pliku / błąd → dawny model z ships3D.js.

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Vector3, Matrix3 } from 'three';
import { SHIP3D_MAT as M } from '../meshBuilder3D.js';
// Kadłuby ruchu v2 (2026-12-03, ruch cywilny tylko w 3D): kadłub → model (własny albo zastępczy) i ułożenie modelu na
// kadłubie (generowane — scripts/kadluby-ruchu-3d.mjs).
import { TRAFFIC_HULL_MODELS } from '../../../data/trafficHullModels.js';
import { TRAFFIC_HULL_LAYOUTS } from '../../../data/trafficHullLayouts.js';

/**
 * Wpisy rejestru kadłubów ruchu v2 (TRAFFIC_HULL_MODELS bez okrętów z ramą NPC): plik modelu i `uklad` [skala, dx, dy] —
 * kilka kadłubów dzieli plik (prom, frachtowiec S / M / L), każdy dostaje własną kopię pozycji ułożoną na swoim kadłubie
 * (loadShipGlbs). Wpis jawny niżej (prom, megafrachtowiec, okręty) ma pierwszeństwo.
 */
function trafficGlbEntries() {
  const out = {};
  for (const [id, m] of Object.entries(TRAFFIC_HULL_MODELS)) {
    if (m.frame) continue;
    const L = TRAFFIC_HULL_LAYOUTS[id];
    // model kładziony na kadłub (`fit`) bez wygenerowanego ułożenia — jeszcze nie w grze
    if (m.fit && !(L && L.uklad)) continue;
    out[id] = Object.freeze({
      file: m.file,
      label: `Kadłub ruchu ${id} — model ${m.file}${m.own ? '' : ' (zastępczy)'}`,
      uklad: L && L.uklad ? L.uklad : null
    });
  }
  return out;
}

/**
 * id modelu gry (= profil kadłuba) → plik w assets/ships3d/ (bez .glb). Model musi pasować do sprite'a profilu
 * (środek płótna, rozmiar renderu) — inaczej skóra FFD gubi części leżące poza kratownicą.
 */
export const SHIP_GLB_MODELS = Object.freeze({
  ...trafficGlbEntries(),
  terran_frigate: Object.freeze({ file: 'fregata-tn', label: 'Custos — fregata Terra Nova' }),
  terran_destroyer: Object.freeze({ file: 'niszczyciel-tn', label: 'Hasta — niszczyciel Terra Nova' }),
  terran_battleship: Object.freeze({ file: 'pancernik-tn', label: 'Bellator — pancernik Terra Nova' }),
  // Flagowiec = dopracowany Colossus (decyzja użytkownika 2026-12-03): superkapitał TN lata ramą flagowca (ships.js,
  // NPC_HULL_REPLACED), Colossus z Blendera (`colossus-tn`, user: słabo) poza grą. Kadłub tylko z GLB (sprite to rzut
  // tego modelu): bez pliku nie ma modelu (skóra sprite'a).
  terran_flagship: Object.freeze({ file: 'flagowiec-tn', label: 'Flagowiec Terra Nova', only: true }),
  // Atlas — okręt gracza (2026-12-04): model leży na dawnym sprite'cie kadłuba (assets/capital_ship_rect_v1.png, 1 j. =
  // 1 j. gry, bez `uklad`); własna paleta `atlas` (grafitowy pancerz w trzech tonach, niebieski żar dysz). Bez pliku —
  // dawny model z budowniczego (atlasHull3D.js).
  atlas: Object.freeze({ file: 'atlas', label: 'Atlas — okręt gracza', paint: 'atlas' }),
  // Prom międzystacyjny TN (2026-12-03, wzór „prom b” — rodzeństwo frachtowca TN): kadłub ruchu v2 po awansie do NPC,
  // wahadłowiec z wezwań i kadłub gracza z portu; prom rotacyjny lata tym samym sprite'em, więc i tym samym modelem.
  // Model leży na sprite'cie kadłuba przez `uklad` narzędzia (skala 0,17). Proxy ruchu w bańce rysują dalej sprite.
  inter_station_shuttle: Object.freeze({ file: 'prom-tn', label: 'Prom międzystacyjny Terra Nova' }),
  crew_shuttle: Object.freeze({ file: 'prom-tn', label: 'Prom rotacyjny Terra Nova' }),
  // Megafrachtowiec TN (2026-12-03, największe rodzeństwo frachtowca TN): kadłub ruchu v2 `megafreighter` po awansie do
  // NPC. Sprite kadłuba to rzut tego modelu z góry (assets/ships/megafrachtowiec-tn.png, `uklad` narzędzia: skala 1,285);
  // kontenery są częścią modelu. Moduły pociągu gracza (`megafreighter_front` / `_wagon` / `_back`) zostają przy dawnych.
  megafreighter: Object.freeze({ file: 'megafrachtowiec-tn', label: 'Megafrachtowiec Terra Nova' }),
  // Niszczyciel piratów „Reaver” (2026-12-03, pierwszy własny model piratów — „składak z łupów”): rama `pirate_destroyer`,
  // sprite kadłuba to rzut tego modelu z góry (src/assets/ships/niszczyciel-piraci.png, `uklad` narzędzia: skala 0,5287).
  // `paint` — własna paleta modelu (rdza, łaty, farby piratów) zamiast malowania per egzemplarz (biel TN / czerwień).
  // Wieże 3D gry na nim u NPC — w skali klasy kadłuba (M) jak u każdego NPC (turretTier3D, shipModels3DGame.js): barbety r 13 j.
  pirate_destroyer: Object.freeze({ file: 'niszczyciel-piraci', label: 'Reaver — niszczyciel piratów', paint: 'reaver' }),
  // Pancernik piratów „Iron Skull” (2026-12-04, ta sama flota co Reaver): rama `pirate_battleship`, sprite kadłuba to rzut
  // tego modelu z góry (src/assets/ships/pancernik-piraci.png, `uklad` narzędzia: skala 0,5195), paleta `reaver`.
  pirate_battleship: Object.freeze({ file: 'pancernik-piraci', label: 'Iron Skull — pancernik piratów', paint: 'reaver' }),
  // Citadella (2026-12-03): sprite kadłuba to rzut tego modelu z góry (`src/assets/ships/citadella-tn.png`), dawny model z
  // automatu (autoHulls3D) buduje się z tego samego sprite'a — zapas, gdy pliku brak.
  terran_carrier: Object.freeze({ file: 'citadella-tn', label: 'Citadella — lotniskowiec Terra Nova' })
});

/**
 * Adres pliku poziomu szczegółów: LOD0 `<plik>.glb`, LOD1 / LOD2 `<plik>_lod1.glb` / `<plik>_lod2.glb`, pełna geometria
 * (`lod` = 'pelny') `<plik>_pelny.glb`.
 */
export function shipGlbUrl(file, lod = 0) {
  const name = lod === 'pelny' ? `${file}_pelny` : lod > 0 ? `${file}_lod${lod}` : file;
  return new URL(`../../../../assets/ships3d/${name}.glb`, import.meta.url).href;
}

/**
 * POZIOMY SZCZEGÓŁÓW (2026-12-03; budżety trójkątów — tabela MODELE w scripts/statki-glb-gry.mjs): LOD0 z bliska, LOD1
 * zwykły zoom, LOD2 z daleka. Wybór wg długości okrętu na ekranie [px] z histerezą (`shipGlbLodFor`). Skóra FFD
 * (hullSkin3D.js) dzieli krawędzie dłuższe niż krok × komórka kratownicy (wgniecenia z węzłów potrzebują wierzchołków),
 * a duże płaskie płyty mnożyły trójkąty ×4–9 (flagowiec 128 tys. → 1,2 mln przy kroku 2) — krok poziomu to najmniejszy
 * z `edgeSteps` od `edgeCells[lod]`, przy którym skóra ma najwyżej `skinGrowth[lod]` × trójkąty pliku (`skinEdgeCells`).
 */
export const SHIP_GLB_LODS = 3;
export const SHIP_GLB_LOD = Object.freeze({
  lod0Px: 900,     // długość na ekranie ≥ → LOD0
  lod2Px: 130,     // długość na ekranie < → LOD2
  hysteresis: 0.15,
  edgeCells: Object.freeze([2, 4, 12]),
  edgeSteps: Object.freeze([2, 3, 4, 6, 8, 12, 16, 24, 32, 48]),
  skinGrowth: Object.freeze([1.2, 1.25, 1.2])
});

/**
 * Krok podziału krawędzi skóry [komórki] dla geometrii poziomu `lod` (indeksowanej, j. modelu × skala) na kratownicy
 * o komórce `cs`: szacunek trójkątów skóry jak w buildHullSkinGeometry (poziom podziału trójkąta = ⌈log₂(najdłuższa
 * krawędź / krok)⌉, najwyżej 7, każdy poziom ×4) — najdrobniejszy krok, który mieści się w przyroście poziomu.
 */
export function skinEdgeCells(position, index, cs, lod, scale = 1) {
  const L = SHIP_GLB_LOD;
  const n = index.length / 3;
  const e2 = new Float32Array(n);
  for (let t = 0; t < n; t++) {
    const a = index[t * 3] * 3, b = index[t * 3 + 1] * 3, c = index[t * 3 + 2] * 3;
    const ab = (position[a] - position[b]) ** 2 + (position[a + 1] - position[b + 1]) ** 2 + (position[a + 2] - position[b + 2]) ** 2;
    const bc = (position[b] - position[c]) ** 2 + (position[b + 1] - position[c + 1]) ** 2 + (position[b + 2] - position[c + 2]) ** 2;
    const ca = (position[c] - position[a]) ** 2 + (position[c + 1] - position[a + 1]) ** 2 + (position[c + 2] - position[a + 2]) ** 2;
    e2[t] = Math.max(ab, bc, ca) * scale * scale;
  }
  const cap = (L.skinGrowth[lod] || 1.2) * n;
  const steps = L.edgeSteps.filter((s) => s >= (L.edgeCells[lod] || 2));
  for (const step of steps) {
    const lim2 = (step * cs) ** 2;
    let count = 0;
    for (let t = 0; t < n && count <= cap; t++) {
      if (e2[t] <= lim2) { count++; continue; }
      const d = Math.min(7, Math.ceil(0.5 * Math.log2(e2[t] / lim2)));
      count += 4 ** d;
    }
    if (count <= cap) return step;
  }
  return steps[steps.length - 1];
}

/**
 * GEOMETRIA OKRĘTÓW — opcja grafiki (2026-12-03, user: „geometria low/med/high w ustawieniach”; graphicsQuality.js,
 * pole `shipGeometry`): progi wyboru poziomu [px długości na ekranie] i czy z bliska zamiast LOD0 idzie pełna geometria
 * (`<plik>_pelny.glb` — cała widoczna geometria bez odchudzania; odchudzenie do budżetu LOD0 zostawia kropkowane rysy
 * wzdłuż krawędzi). Średnia = progi sprzed opcji (SHIP_GLB_LOD). Niska — najwyżej LOD1, LOD2 wcześniej.
 * Wysoka (2026-12-09, user: „LOD ma wchodzić dopiero na 0,02 na prawie maks oddaleniu”): pełna geometria do 128 px
 * długości, przy oddalaniu schodzi poniżej 128 · (1 − histereza) ≈ 109 px — Atlas (1698 j.) przy zoomie 0,064, na
 * wskaźniku ZOOM (zoom / maxZoom 3,2) X0,02; LOD2 dopiero poniżej 50 px (Atlas przy najdalszym zoomie 0,035 ma 59 px — zostaje na LOD1).
 */
export const SHIP_GEOMETRY_LEVELS = Object.freeze(['low', 'medium', 'high']);
export const SHIP_GLB_QUALITY = Object.freeze({
  low: Object.freeze({ lod0Px: Infinity, lod2Px: 220, hysteresis: SHIP_GLB_LOD.hysteresis, full: false }),
  medium: Object.freeze({ lod0Px: SHIP_GLB_LOD.lod0Px, lod2Px: SHIP_GLB_LOD.lod2Px, hysteresis: SHIP_GLB_LOD.hysteresis, full: false }),
  high: Object.freeze({ lod0Px: 128, lod2Px: 50, hysteresis: SHIP_GLB_LOD.hysteresis, full: true })
});
/** Wpis SHIP_GLB_QUALITY ustawienia (nieznane — średnia). */
export function shipGlbQuality(level) { return SHIP_GLB_QUALITY[level] || SHIP_GLB_QUALITY.medium; }

/**
 * Poziom szczegółów okrętu o długości `px` na ekranie przy poprzednim poziomie `prev` (−1 — bez historii). `force` —
 * poziom wymuszony (0 / 1 / 2) albo null; `q` — progi ustawienia geometrii (SHIP_GLB_QUALITY, domyślnie średnia).
 */
export function shipGlbLodFor(prev, px, force = null, q = SHIP_GLB_LOD) {
  if (force === 0 || force === 1 || force === 2) return force;
  const L = q, h = L.hysteresis;
  if (!(px > 0)) return prev >= 0 ? prev : 1;
  if (prev === 0 && px >= L.lod0Px * (1 - h)) return 0;
  if (prev === 2 && px < L.lod2Px * (1 + h)) return 2;
  return px >= L.lod0Px ? 0 : px < L.lod2Px ? 2 : 1;
}

// ---------------------------------------------------------------------------
// Paleta: nazwa materiału eksportu → wpis palety modeli (SHIP3D_MAT) i jego barwa. Sloty bez specjalnego zachowania
// shadera (tylko DECK — tekstura sprite'a i E_ENGINE — mnożnik ciągu są szczególne) dostają barwy z eksportu;
// kolejność slotów nie ma znaczenia dla shadera, więc paleta modeli z Blendera nadpisuje znaczenie kilku z nich.
// Barwy — sRGB z wartości liniowych eksportu (raport.json), moce świateł w skali gry (próg bloomu ~0,9), szwy paneli
// wyłączone (płyty są w geometrii).
// ---------------------------------------------------------------------------
export const SHIP_GLB_MATERIAL_SLOT = Object.freeze({
  pancerz: M.PAINT,
  pancerzNadbudowka: M.BRIGHT,
  pancerzCiemny: M.PANEL,
  maszynownia: M.DARK,
  stal: M.STEEL,
  stalCiemna: M.METAL,
  miedz: M.TRIM,
  okno: M.E_WINDOW,
  lampaBiala: M.E_WHITE,
  lampaCzerwona: M.E_RED,
  lampaZielona: M.E_MINT,
  // żar dzwonów dysz MAIN: wnętrze dyszy (E_ENGINE) — świeci za stanem silników okrętu (shipModels3DGame.js,
  // syncEngineGlow); do 2026-12-04 E_AMBER — świecił stale, także przy wyłączonych silnikach
  zar: M.E_ENGINE,
  rdzenNiebieski: M.E_CYAN,
  superlaserMieta: M.E_TURQ,
  poleSilowe: M.E_ICE,
  // napisy i godła (naklejki eksportu zamienione na geometrię farby — scripts/statki-glb-gry.mjs, NAKLEJKI)
  napis: M.DARK,
  pasOstrzegawczy: M.HANGAR,
  farbaOstrzegawcza: M.HANGAR,
  // Kontenery na pokładzie (frachtowce i prom TN): lakier kontenerów w dwóch wolnych wpisach palet GLB (GLASS,
  // E_MAGENTA — modele z Blendera ich nie używają; w palecie to zwykłe barwy bez emisji), ciemny = grafit.
  kontenerJasny: M.GLASS,
  kontenerBialy: M.E_MAGENTA,
  kontenerCiemny: M.DARK,
  // Okręty piratów z własnego modelu (paleta `reaver`): pancerz, łaty i farby zestawu pirackiego. Wolne wpisy palety
  // (GLASS, E_MAGENTA, E_CYAN, E_TURQ, E_ICE) są w tej palecie zwykłymi barwami bez emisji.
  piratPancerz: M.PAINT,
  piratPancerzJasny: M.BRIGHT,
  piratPancerzCiemny: M.PANEL,
  piratLata: M.PANEL,
  piratLataRdza: M.E_TURQ,
  piratZbiornik: M.E_TURQ,
  piratStalGola: M.STEEL,
  piratBialy: M.GLASS,
  piratCzerwony: M.E_MAGENTA,
  piratCzerwonyCiemny: M.E_MAGENTA,
  piratKontenerCzerwony: M.E_MAGENTA,
  piratKontenerSzary: M.E_CYAN,
  piratKontenerZielony: M.E_ICE,
  piratZolty: M.HANGAR,
  piratCzarny: M.DARK,
  piratWaz: M.DARK,
  oknoPirat: M.E_WINDOW,
  // Citadella (2026-12-03): lampy wrót dachowych jak żar, obrzeże pola siłowego wylotów hangarów jak pole siłowe, ciemne
  // skrzydła wrót jak grafit (wolnych slotów palety nie ma — GLASS i E_MAGENTA to lakier kontenerów)
  lampaBursztynowa: M.E_AMBER,
  obrysPola: M.E_ICE,
  pancerzWrota: M.DARK,
  // Atlas (paleta `atlas`, 2026-12-04): trzy tony pancerza w slotach pancerza TN, żar dzwonów dysz MAIN jak `zar`
  // (E_ENGINE — świeci za stanem silników), w palecie Atlasa niebieski
  atlasPancerz: M.PAINT,
  atlasPancerzJasny: M.BRIGHT,
  atlasPancerzCiemny: M.PANEL,
  atlasZar: M.E_ENGINE
});

const lin2srgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
/** Barwa liniowa [r, g, b] → '#rrggbb' sRGB. */
export function linearToSrgbHex(rgb) {
  return '#' + rgb.map((c) => Math.round(Math.min(1, Math.max(0, lin2srgb(c))) * 255).toString(16).padStart(2, '0')).join('');
}

const solid = (lin, rough, metal) => ({ color: linearToSrgbHex(lin), rough, metal, emissive: '#000000', power: 0, seams: 0 });
const light = (lin, power) => ({ color: '#0a0a0a', rough: 0.3, metal: 0, emissive: linearToSrgbHex(lin), power, seams: 0 });

// Biel floty Terra Novy — paleta DEMA statki-3d (dema/statki-3d/gen/kontrakt.js: PALETA_TN i MATERIALY; 2026-12-03,
// zgłoszenie użytkownika po zestawieniu gra kontra demo: „skąd różnica w kolorach kadłuba?”, „rdzeń w demie ładnie świeci
// i ma inny odcień”). Do 2026-12-03 barwy szły z materiałów eksportu Blendera (pancerz 0,60 / 0,545 / 0,445 — żółtszy beż,
// rdzeń czysto niebieski 0,05 / 0,3 / 1): w świetle gry dawały różowawą, ciemniejszą biel niż demo. Rdzeń reaktora w demie
// dostaje materiał okien (najbliższy klucz emisji) — jasny cyjan, który po bloomie świeci biało-niebiesko.
const TN = {
  [M.PAINT]: solid([0.631, 0.604, 0.552], 0.62, 0),        // #d0ccc4 płyty pancerza
  [M.BRIGHT]: solid([0.687, 0.665, 0.617], 0.58, 0),       // #d8d5ce nadbudówki
  [M.PANEL]: solid([0.216, 0.191, 0.153], 0.68, 0.15),     // kopuły, pas malowany, fartuchy
  [M.DARK]: solid([0.117, 0.102, 0.084], 0.7, 0.3),        // dno i ściany rowów (maszynownia); napisy i godła
  [M.STEEL]: solid([0.361, 0.337, 0.292], 0.5, 0.75),      // #a29d93 jasne rury, obejmy
  [M.METAL]: solid([0.107, 0.102, 0.098], 0.5, 0.75),      // ciemne rury, beczki silników
  [M.TRIM]: solid([0.242, 0.114, 0.058], 0.45, 1),         // rury miedziane
  [M.HANGAR]: solid([0.3, 0.21, 0.02], 0.55, 0),
  // lakier kontenerów (SHIP_GLB_MATERIAL_SLOT: kontenerJasny / kontenerBialy) — barwy eksportu
  [M.GLASS]: solid([0.6, 0.6, 0.585], 0.55, 0.05),
  [M.E_MAGENTA]: solid([0.8, 0.795, 0.775], 0.5, 0.05),
  [M.E_WINDOW]: light([0.521, 0.863, 1], 2.5),             // #bfefff okna
  [M.E_WHITE]: light([1, 0.93, 0.8], 3.6),
  [M.E_RED]: light([1, 0.07, 0.04], 4.2),
  [M.E_MINT]: light([0.08, 1, 0.22], 3.8),
  [M.E_AMBER]: light([1, 0.5, 0.18], 5.5),
  [M.E_ENGINE]: light([1, 0.5, 0.18], 5.5),                // żar dzwonów dysz (`zar`) — barwa i moc dawnego E_AMBER
  [M.E_CYAN]: light([0.521, 0.863, 1], 3.2),               // rdzeń reaktora: jasny cyjan jak okna dema, mocniej (bloom)
  [M.E_TURQ]: light([0.15, 1, 0.53], 4.5),
  [M.E_ICE]: light([0.2, 0.6, 1], 2.2)
};

// Piraci (decyzja użytkownika 2026-12-02): okręty Terra Novy pomalowane na czerwono — pancerz w czerwieni, reszta jak TN.
const PIRATE = {
  ...TN,
  [M.PAINT]: solid([0.36, 0.035, 0.025], 0.52, 0),
  [M.BRIGHT]: solid([0.45, 0.06, 0.04], 0.5, 0),
  [M.PANEL]: solid([0.13, 0.025, 0.02], 0.6, 0)
};

// Własne modele piratów („składak z łupów”, 2026-12-03 — niszczyciel Reaver): rdzawy pancerz, łaty, resztki farb.
// Barwy z eksportu (raport.json; pancerz i stal × ~1,4 — w grze bez słońca rendera wychodziły za ciemne), okna bursztynowe.
const REAVER = {
  ...TN,
  [M.PAINT]: solid([0.18, 0.088, 0.048], 0.7, 0.3),
  [M.BRIGHT]: solid([0.235, 0.13, 0.076], 0.68, 0.3),
  [M.PANEL]: solid([0.062, 0.05, 0.043], 0.62, 0.5),
  [M.DARK]: solid([0.05, 0.043, 0.038], 0.62, 0.5),
  [M.STEEL]: solid([0.27, 0.2, 0.15], 0.5, 0.65),
  [M.METAL]: solid([0.095, 0.078, 0.065], 0.5, 0.7),
  [M.TRIM]: solid([0.19, 0.085, 0.042], 0.5, 0.9),
  [M.HANGAR]: solid([0.5, 0.27, 0.025], 0.58, 0),
  [M.GLASS]: solid([0.4, 0.36, 0.3], 0.62, 0),
  [M.E_MAGENTA]: solid([0.24, 0.03, 0.018], 0.6, 0),
  [M.E_CYAN]: solid([0.15, 0.155, 0.16], 0.6, 0.1),
  [M.E_TURQ]: solid([0.2, 0.085, 0.036], 0.78, 0.2),
  [M.E_ICE]: solid([0.062, 0.095, 0.08], 0.62, 0),
  [M.E_WINDOW]: light([1, 0.62, 0.2], 2.4),
  [M.E_WHITE]: light([1, 0.9, 0.7], 3.2)
};

// Atlas — okręt gracza (2026-12-04): pancerz z materiałów eksportu (raport.json — liniowo, metaliczność, szorstkość),
// reszta jak TN; żar dzwonów dysz (`atlasZar` → E_ENGINE) niebieski — barwa emisji eksportu, moc jak żar TN.
const ATLAS = {
  ...TN,
  // szare płyty i jasne łaty przyciemnione względem materiałów eksportu (0,27 / 0,56) do jasności płyt sprite'a kadłuba —
  // w świetle gry okręt wychodził jasnoszary zamiast grafitowego
  [M.PAINT]: solid([0.17, 0.19, 0.245], 0.5, 0.15),         // atlasPancerz
  [M.BRIGHT]: solid([0.38, 0.41, 0.48], 0.48, 0.1),         // atlasPancerzJasny
  [M.PANEL]: solid([0.06, 0.07, 0.09], 0.52, 0.25),         // atlasPancerzCiemny
  [M.E_ENGINE]: light([0.25, 0.62, 1], 5.5)                 // atlasZar
};

/** Palety modeli z Blendera (wpisy w tablicy palet wspólnego grafu modeli — shipModels3DGame.js, SHARED_PALETTES). */
export const SHIP_GLB_PALETTES = Object.freeze({ tn: Object.freeze(TN), pirate: Object.freeze(PIRATE), reaver: Object.freeze(REAVER), atlas: Object.freeze(ATLAS) });

/** Malowanie egzemplarza: piraci — czerwone, reszta — biel TN. Model z własną paletą (`paint` wpisu) — zawsze ona. */
export function shipGlbPaintOf(entity) {
  return entity && entity.isPirate === true ? 'pirate' : 'tn';
}
/** Własna paleta modelu (wpis `paint` w SHIP_GLB_MODELS) albo null — malowanie per egzemplarz (shipGlbPaintOf). */
export function shipGlbOwnPaint(id) {
  return SHIP_GLB_MODELS[id]?.paint || null;
}

// ---------------------------------------------------------------------------
// Scena glTF → dane modelu
// ---------------------------------------------------------------------------
const _vp = new Vector3();
const _vn = new Vector3();
const _nm = new Matrix3();

// Przyrostek materiału ŁADUNKU w pliku gry (scripts/statki-glb-gry.mjs: kontenery i pokrywy ładowni) — atrybut aCargo.
const CARGO_SUFFIX = '~ladunek';

function materialSlot(name, unknown) {
  const key = String(name || '').replace(/\.\d+$/, '').replace(CARGO_SUFFIX, '');
  const slot = SHIP_GLB_MATERIAL_SLOT[key];
  if (slot !== undefined) return slot;
  unknown.add(key || '(bez nazwy)');
  return M.PANEL;
}

/** Mapa wysokości rzutu z góry (siatka `cell` j.): góra i dół bryły w każdej komórce. */
export function buildHeightMap(position, index, cell) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i], y = position[i + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const W = Math.max(1, Math.ceil((x1 - x0) / cell) + 1), H = Math.max(1, Math.ceil((y1 - y0) / cell) + 1);
  const top = new Float32Array(W * H).fill(-Infinity);
  const bot = new Float32Array(W * H).fill(Infinity);
  const put = (ix, iy, z) => {
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
    const p = iy * W + ix;
    if (z > top[p]) top[p] = z;
    if (z < bot[p]) bot[p] = z;
  };
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ax = (position[a] - x0) / cell, ay = (position[a + 1] - y0) / cell, az = position[a + 2];
    const bx = (position[b] - x0) / cell, by = (position[b + 1] - y0) / cell, bz = position[b + 2];
    const cx = (position[c] - x0) / cell, cy = (position[c + 1] - y0) / cell, cz = position[c + 2];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const ix0 = Math.floor(Math.min(ax, bx, cx)), ix1 = Math.ceil(Math.max(ax, bx, cx));
    const iy0 = Math.floor(Math.min(ay, by, cy)), iy1 = Math.ceil(Math.max(ay, by, cy));
    // wierzchołki zawsze (pionowe ściany i trójkąty mniejsze od komórki)
    put(Math.round(ax), Math.round(ay), az); put(Math.round(bx), Math.round(by), bz); put(Math.round(cx), Math.round(cy), cz);
    if (Math.abs(area) < 1e-9) continue;
    const inv = 1 / area;
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const l0 = ((bx - ix) * (cy - iy) - (by - iy) * (cx - ix)) * inv;
        const l1 = ((cx - ix) * (ay - iy) - (cy - iy) * (ax - ix)) * inv;
        const l2 = 1 - l0 - l1;
        if (l0 < -1e-4 || l1 < -1e-4 || l2 < -1e-4) continue;
        put(ix, iy, l0 * az + l1 * bz + l2 * cz);
      }
    }
  }
  return { x0, y0, cell, W, H, top, bot };
}

function sampleMap(map, arr, x, y) {
  const ix = Math.round((x - map.x0) / map.cell), iy = Math.round((y - map.y0) / map.cell);
  if (ix < 0 || iy < 0 || ix >= map.W || iy >= map.H) return NaN;
  const v = arr[iy * map.W + ix];
  return Number.isFinite(v) ? v : NaN;
}

/** Wysokość pokładu: mediana górnych wysokości zajętych komórek (osie dysz SIDE — połowa burty). */
function deckHeight(map) {
  const vals = [];
  for (let i = 0; i < map.top.length; i++) if (Number.isFinite(map.top[i])) vals.push(map.top[i]);
  if (!vals.length) return 0;
  vals.sort((a, b) => a - b);
  return vals[Math.floor(vals.length * 0.5)];
}

/**
 * Scena glTF (three, po parse) → dane modelu: { position, normal, uv, mat, index, vertexCount, triangleCount,
 * unknownMaterials, bounds }. glTF +Y w górę → układ modeli gry (X dziób, Y = −y sprite'a, Z w górę):
 * (x, y, z) = (x_gltf, −z_gltf, y_gltf).
 */
export function shipGlbDataFromScene(scene) {
  scene.updateMatrixWorld(true);
  const pos = [], nrm = [], uvs = [], mat = [], car = [], shd = [], idx = [];
  const unknown = new Set();
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
    if (!P) return;
    const matName = Array.isArray(o.material) ? o.material[0]?.name : o.material?.name;
    const slot = materialSlot(matName, unknown);
    const cargo = String(matName || '').includes(CARGO_SUFFIX) ? 1 : 0;
    const base = pos.length / 3;
    _nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < P.count; i++) {
      _vp.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
      const px = _vp.x, py = -_vp.z, pz = _vp.y;
      if (N) _vn.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); else _vn.set(0, 1, 0);
      const nx = _vn.x, ny = -_vn.z, nz = _vn.y;
      pos.push(px, py, pz);
      nrm.push(nx, ny, nz);
      // rzut pudełkowy jak MeshBuilder3D._v (uvScale 1)
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (az >= ax && az >= ay) uvs.push(px, py);
      else if (ax >= ay) uvs.push(py, pz);
      else uvs.push(px, pz);
      mat.push(slot);
      car.push(cargo);
      // ton panelu (−1..1) i AO (0..1) z COLOR_0 (bajty znormalizowane — getX / getY oddają 0..1)
      if (C) shd.push(C.getX(i) * 2 - 1, C.getY(i)); else shd.push(0, 1);
    }
    const flip = o.matrixWorld.determinant() < 0;
    if (g.index) {
      for (let i = 0; i + 2 < g.index.count; i += 3) {
        const a = g.index.getX(i) + base, b = g.index.getX(i + 1) + base, c = g.index.getX(i + 2) + base;
        if (flip) idx.push(a, c, b); else idx.push(a, b, c);
      }
    } else {
      for (let i = 0; i + 2 < P.count; i += 3) {
        if (flip) idx.push(base + i, base + i + 2, base + i + 1); else idx.push(base + i, base + i + 1, base + i + 2);
      }
    }
  });
  const vc = pos.length / 3;
  const position = Float32Array.from(pos);
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < position.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = position[i + k];
      if (v < bounds.min[k]) bounds.min[k] = v;
      if (v > bounds.max[k]) bounds.max[k] = v;
    }
  }
  return {
    position,
    normal: Float32Array.from(nrm),
    uv: Float32Array.from(uvs),
    mat: Float32Array.from(mat),
    // 1 — wierzchołek ładunku (kontener, pokrywa ładowni): partia proxy ruchu chowa go na pustym przebiegu
    cargo: Float32Array.from(car),
    shade: Float32Array.from(shd),
    index: vc > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx),
    vertexCount: vc,
    triangleCount: idx.length / 3,
    unknownMaterials: [...unknown],
    bounds
  };
}

/** ArrayBuffer GLB → dane modelu (shipGlbDataFromScene). Działa też w Node (dekoder meshopt — WebAssembly). */
export async function parseShipGlb(arrayBuffer) {
  await MeshoptDecoder.ready;
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.parse(arrayBuffer, '', (gltf) => {
      try { resolve(shipGlbDataFromScene(gltf.scene)); } catch (e) { reject(e); }
    }, reject);
  });
}

/**
 * Dane modelu ułożone na kadłubie (`uklad` [skala, dx, dy] — wpis kadłuba ruchu, src/data/trafficHullLayouts.js): nowe
 * pozycje (x, y, z) → (s · x + dx, s · y + dy, s · z) i pudło; normalne, uv (wzór paneli skaluje się z modelem),
 * materiały, ładunek, ton i AO oraz indeks wspólne z danymi pliku. Bez `uklad` — te same dane.
 */
export function placeShipGlbData(data, uklad) {
  if (!data || !uklad) return data;
  const [sc, dx, dy] = uklad;
  const src = data.position;
  const position = new Float32Array(src.length);
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i] * sc + dx, y = src[i + 1] * sc + dy, z = src[i + 2] * sc;
    position[i] = x; position[i + 1] = y; position[i + 2] = z;
    if (x < bounds.min[0]) bounds.min[0] = x; if (x > bounds.max[0]) bounds.max[0] = x;
    if (y < bounds.min[1]) bounds.min[1] = y; if (y > bounds.max[1]) bounds.max[1] = y;
    if (z < bounds.min[2]) bounds.min[2] = z; if (z > bounds.max[2]) bounds.max[2] = z;
  }
  return { ...data, position, bounds };
}

// Ton i AO danych (dane zarejestrowane bez `shade` — testy, dawne wywołania: ton 0, AO 1).
function shadeOf(d) {
  if (d.shade && d.shade.length === d.vertexCount * 2) return Float32Array.from(d.shade);
  const s = new Float32Array(d.vertexCount * 2);
  for (let i = 1; i < s.length; i += 2) s[i] = 1;
  return s;
}

/** Część modelu z interfejsem MeshBuilder3D (build / toGeometry / vcount) — kopie tablic, jak budowniczy. */
export class ShipGlbBuilder {
  constructor(data) { this.data = data; this.source = 'glb'; }
  vcount() { return this.data.vertexCount; }
  build() {
    const d = this.data;
    return {
      position: Float32Array.from(d.position), normal: Float32Array.from(d.normal), uv: Float32Array.from(d.uv),
      mat: Float32Array.from(d.mat), cargo: d.cargo ? Float32Array.from(d.cargo) : new Float32Array(d.vertexCount),
      shade: shadeOf(d), index: d.index.slice(), vertexCount: d.vertexCount, triangleCount: d.triangleCount
    };
  }
  toGeometry(THREE, scale = 1) {
    const d = this.build();
    if (scale !== 1) for (let i = 0; i < d.position.length; i++) d.position[i] *= scale;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
    g.setAttribute('aMat', new THREE.BufferAttribute(d.mat, 1));
    // ładunek (aCargo — czyta tylko partia proxy ruchu, proxyModelBatch3D.js; materiały NPC go nie wiążą)
    g.setAttribute('aCargo', new THREE.BufferAttribute(d.cargo, 1));
    g.setAttribute('aShade', new THREE.BufferAttribute(d.shade, 2));
    g.setIndex(new THREE.BufferAttribute(d.index, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * Wynik w kształcie buildShip3D (ships3D.js) z danych pliku. `spec` — wpis SHIP3D_MODELS (etykieta, frakcja, sprite).
 * Wieże, dysze, lampy i mostki rysuje gra ze swoich danych — listy puste.
 */
export function shipGlbHull(id, data, spec = {}, lods = null) {
  const b = data.bounds;
  const cell = Math.max(0.5, (b.max[0] - b.min[0]) / 1024);
  const hm = buildHeightMap(data.position, data.index, cell);
  const deckZ = deckHeight(hm);
  return {
    id,
    label: spec.label || id,
    faction: spec.faction || 'terran',
    tier: spec.tier || null,
    editorKey: spec.editor || null,
    profile: id,
    sprite: { width: b.max[0] - b.min[0], height: b.max[1] - b.min[1] },
    scale: 1,
    palette: SHIP_GLB_PALETTES[SHIP_GLB_MODELS[id]?.paint] || SHIP_GLB_PALETTES.tn,
    paint: SHIP_GLB_MODELS[id]?.paint || null,
    deckZ,
    builder: new ShipGlbBuilder(data),
    // poziomy szczegółów (LOD0 = builder): ten sam układ atrybutów — ten sam pipeline; brak pliku poziomu — sąsiedni
    lodBuilders: (lods || [data]).map((d) => new ShipGlbBuilder(d || data)),
    source: 'glb',
    file: SHIP_GLB_MODELS[id]?.file || null,
    mounts: [], nozzles: [], rcs: [], hangars: [], lights: [], bridges: [], hexlanceMuzzle: null,
    // mapa wysokości rzutu z góry (x0, y0, cell, W, H, top, bot) — też cień własny modelu (shipLight3D.tsl.js)
    heightMap: hm,
    heightAt: (x, y) => sampleMap(hm, hm.top, x, y),
    bottomAt: (x, y) => sampleMap(hm, hm.bot, x, y),
    contains: (x, y) => Number.isFinite(sampleMap(hm, hm.top, x, y))
  };
}

// ---------------------------------------------------------------------------
// Rejestr (id → dane pliku); buildShip3D pyta synchronicznie
// ---------------------------------------------------------------------------
const _data = new Map();     // id → dane modelu (LOD0)
const _lods = new Map();     // id → [dane LOD0, LOD1, LOD2] (brakujący plik — dane sąsiedniego poziomu)
const _full = new Map();     // id → dane pełnej geometrii (`_pelny`, wczytane przy ustawieniu „Wysoka”)
let _fullLoading = null;
const _state = new Map();    // id → 'loading' | 'ready' | 'failed'
let _loading = null;

/** Czy model ma wpis GLB w tej sesji (`?statkiGlb=0` / window.__SHIP_GLB = false — dawne modele, A/B). */
export function shipGlbEnabled(config = null, search = '') {
  if (config && config.shipGlb === false) return false;
  try {
    const q = search ? new URLSearchParams(search) : null;
    if (q && q.get('statkiGlb') === '0') return false;
  } catch (e) { /* bez adresu */ }
  return true;
}

/** Stan modelu GLB: 'ready' | 'loading' | 'failed' | null (bez wpisu GLB). */
export function shipGlbState(id) {
  if (!SHIP_GLB_MODELS[id]) return null;
  return _state.get(id) || null;
}

/** Dane modelu z pliku (gotowe, LOD0) albo null. */
export function shipGlbData(id) { return _data.get(id) || null; }

/** Dane poziomów szczegółów [LOD0, LOD1, LOD2] (gotowe) albo null. */
export function shipGlbLods(id) { return _lods.get(id) || null; }

/** Rejestracja danych (loader, testy w Node): `lods` — [LOD0, LOD1, LOD2] albo samo LOD0. */
export function registerShipGlb(id, data, lods = null) {
  const list = [];
  for (let k = 0; k < SHIP_GLB_LODS; k++) list.push((lods && lods[k]) || null);
  list[0] = data;
  for (let k = 1; k < SHIP_GLB_LODS; k++) if (!list[k]) list[k] = list[k - 1];
  _data.set(id, data);
  _lods.set(id, list);
  _state.set(id, 'ready');
}

async function fetchArrayBuffer(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.arrayBuffer();
}

/**
 * Wczytuje pliki wszystkich modeli z SHIP_GLB_MODELS (raz — kolejne wywołania: ta sama obietnica). Nie odrzuca:
 * błąd pliku = ostrzeżenie, model zostaje dawny (ships3D.js).
 */
export function loadShipGlbs({ fetchFn = fetchArrayBuffer, enabled = true } = {}) {
  if (_loading) return _loading;
  if (!enabled) { _loading = Promise.resolve({ files: [], disabled: true }); return _loading; }
  for (const id of Object.keys(SHIP_GLB_MODELS)) if (!_state.has(id)) _state.set(id, 'loading');
  // Plik wczytany RAZ na nazwę (kilka kadłubów ruchu dzieli model — prom, frachtowiec S / M / L), kadłub dostaje dane
  // ułożone swoim `uklad` (placeShipGlbData).
  const files = new Map();
  const fileLods = (file) => {
    let p = files.get(file);
    if (!p) {
      p = (async () => {
        const data = await parseShipGlb(await fetchFn(shipGlbUrl(file)));
        if (data.unknownMaterials.length) console.warn(`[statki GLB] ${file}: nieznane materiały ${data.unknownMaterials.join(', ')} — PANEL`);
        // LOD1 / LOD2 (równolegle): brak pliku = ostrzeżenie, poziom bierze sąsiedni (registerShipGlb)
        const more = await Promise.all(Array.from({ length: SHIP_GLB_LODS - 1 }, (_, i) => i + 1).map(async (k) => {
          try { return await parseShipGlb(await fetchFn(shipGlbUrl(file, k))); } catch (e) {
            console.warn(`[statki GLB] ${file}_lod${k}: ${e?.message || e} — poziom z sąsiedniego`);
            return null;
          }
        }));
        return [data, ...more];
      })();
      files.set(file, p);
    }
    return p;
  };
  _loading = Promise.all(Object.entries(SHIP_GLB_MODELS).map(async ([id, m]) => {
    try {
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      const lods = (await fileLods(m.file)).map((d) => placeShipGlbData(d, m.uklad));
      const data = lods[0];
      registerShipGlb(id, data, lods);
      return { id, file: m.file, ok: true, triangles: lods.map((d) => d?.triangleCount || 0), ms: Math.round((typeof performance !== 'undefined' ? performance.now() : 0) - t0) };
    } catch (err) {
      _state.set(id, 'failed');
      console.warn(`[statki GLB] ${m.file}: ${err?.message || err} — dawny model z ships3D.js`);
      return { id, file: m.file, ok: false };
    }
  })).then((files) => ({ files }));
  return _loading;
}

/** Dane pełnej geometrii (`<plik>_pelny.glb`, gotowe) albo null. */
export function shipGlbFull(id) { return _full.get(id) || null; }
/** Rejestracja pełnej geometrii (loader, testy w Node). */
export function registerShipGlbFull(id, data) { if (data) _full.set(id, data); }

/**
 * Wczytuje pliki pełnej geometrii (`_pelny`) wszystkich modeli — dopiero przy ustawieniu geometrii „Wysoka” (~22 MB,
 * nie przy każdym starcie). Raz; brak pliku = ostrzeżenie, z bliska zostaje LOD0. `onModel(id)` — po każdym modelu.
 */
export function loadShipGlbFull({ fetchFn = fetchArrayBuffer, onModel = null } = {}) {
  if (_fullLoading) return _fullLoading;
  const files = new Map();
  _fullLoading = Promise.all(Object.entries(SHIP_GLB_MODELS).map(async ([id, m]) => {
    try {
      let p = files.get(m.file);
      if (!p) { p = fetchFn(shipGlbUrl(m.file, 'pelny')).then(parseShipGlb); files.set(m.file, p); }
      const data = placeShipGlbData(await p, m.uklad);
      registerShipGlbFull(id, data);
      if (onModel) onModel(id);
      return { id, ok: true, triangles: data.triangleCount };
    } catch (err) {
      console.warn(`[statki GLB] ${m.file}_pelny: ${err?.message || err} — z bliska LOD0`);
      return { id, ok: false };
    }
  })).then((files) => ({ files }));
  return _fullLoading;
}

/** Testy: zapomina stan rejestru. */
export function resetShipGlbs() { _data.clear(); _lods.clear(); _full.clear(); _state.clear(); _loading = null; _fullLoading = null; }
