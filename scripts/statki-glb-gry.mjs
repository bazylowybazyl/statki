#!/usr/bin/env node
// ============================================================
// MODELE OKRĘTÓW Z BLENDERA → PLIKI GRY (assets/ships3d/<model>.glb).
//
// Źródło: eksporty sesji Blendera `.tmp/blender/<model>/eksport/<model>.glb` (tylko czytane; układ eksportu: Blender
// +X dziób, +Y lewa burta, +Z góra, 1 j. = 1 j. gry, środek płótna sprite'a kadłuba = (0, 0); GLB +Y w górę).
// Wynik: GLB w tym samym układzie, jedna siatka, prymityw na materiał (nazwy materiałów z eksportu — gra mapuje je na
// paletę modeli, src/3d/ships3d/ships/shipGlb.js), POSITION + NORMAL + indeksy, kompresja EXT_meshopt_compression
// (dekoder: three/addons/libs/meshopt_decoder.module.js). Kroki:
//   1. bez wież z pliku (`detal__bron-*` — gra rysuje własne obrotowe wieże w gniazdach gry) i bez naklejek (tekstury
//      z alfą; materiały `naklejka*`);
//   2. orientacja ścian jak w demie (dema/statki-3d/obraz/modelGlbDane.js, scianyDwustronne): materiały eksportu są
//      dwustronne, gra rysuje jedną stronę — bryła zamknięta o ujemnej objętości jest odwracana, ściana bryły otwartej
//      dostaje kopię tyłem;
//   3. bez geometrii niewidocznej z ŻADNEGO kierunku (programowy bufor głębi z kierunków na całej sferze, tylko ściany
//      zwrócone do widza) — wnętrze pod pancerzem znika, rowy i prześwity zostają;
//   4. poziomy szczegółów LOD0 / LOD1 / LOD2 — każdy odchudzony z pełnego zestawu do swojego budżetu (meshoptimizer,
//      błąd bezwzględny rośnie, aż suma ≤ budżet); w LOD0 materiały świecące (lampy, okna, żar) bez odchudzania;
//      `pelny` — dodatkowy plik `_pelny` z całą widoczną geometrią (bez odchudzania);
//      `uklad` we wpisie MODELE — skala i przesunięcie źródła, gdy eksport nie jest w układzie sprite'a kadłuba gry;
//      `zrodlaLod` — poziom z własnego pliku eksportu (ręcznie złożone bryły) zamiast odchudzania pełnego modelu;
//   5. normalne od nowa z kątem załamania (gładko poniżej KAT_ZALAMANIA, krawędź ostra powyżej);
//   6. BARWY WIERZCHOŁKÓW (COLOR_0, bajty RGBA): R = ton panelu × 0,5 + 0,5 (ton −1..1 z COLOR_0.r eksportu, losowy na
//      panel; geometria i odchudzanie bez zmian — ton trójkąta wyniku z najbliższej ściany źródła o zgodnej normalnej,
//      wierzchołki rozdzielone na granicy tonów), G = AO — odsetek nieba widziany z wierzchołka wyniku (ważony cosinusem
//      półkuli normalnej, średnia z próbki w wierzchołku i w jego trójkątach) z programowego bufora głębi PEŁNEJ siatki
//      widocznej; próbka odsunięta od powierzchni co najmniej o błąd odchudzenia poziomu. Poziom z brył z wpisem
//      `aoZPelnego` bierze AO z PEŁNEGO modelu (indeksAo: średnia w kuli wokół próbki, ważona tym, co widzi kamera gry)
//      zamiast liczyć je na bryłach — AO samych brył (duże otwarte płyty) robiło z daleka białą bryłę.
//
// Użycie:  node scripts/statki-glb-gry.mjs                 — wszystkie modele z tabeli MODELE
//          node scripts/statki-glb-gry.mjs fregata-tn       — wybrane (nazwy z tabeli)
//          --kierunki=<n> (domyślnie 96)  --raport=<plik.json>
//          --kierunkiAo=<n> (AO, 128)  --aoRozdzielczosc=<px na rozpiętość> (2800)
//          --zrodla=<katalog> (domyślnie .tmp/blender — eksporty sesji Blendera; worktree bez .tmp: folder główny)
//          --wyjscie=<katalog> (domyślnie assets/ships3d; inny katalog — bez zapisu sprite'a)
//          --brzegi=wolne|lod0|zamek (A/B: brzegi siatek materiałów zablokowane przy odchudzaniu — w LOD0 albo wszędzie)
//          --aoZPelnego=0 | <poziom>:<promień>[:brud],… (A/B: AO poziomów z brył z pełnego modelu zamiast wpisu `aoZPelnego`)
//          --aoWzm=<x> (A/B: wzmocnienie AO przy uśrednianiu `aoZPelnego`; 1 — zwykła średnia)
//          --aoWidok=0 (A/B: uśrednianie `aoZPelnego` bez wagi widoku kamery gry — samym polem)
//          diagnostyka: --kierunki=0 (bez usuwania geometrii niewidocznej)  --budzet0=<n> (budżet LOD0 zamiast tabeli)
//          --budzety=<LOD0>,<LOD1>,<LOD2> (A/B budżetów poziomów zamiast tabeli)
// Wymaga devDependency `meshoptimizer` (npm i).
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import { decodePng } from './webgpu/png.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Modele wpięte w grę: źródło (folder `.tmp/blender/<zrodlo>/eksport/<zrodlo>.glb`) i budżety trójkątów poziomów
 * szczegółów [LOD0 z bliska, LOD1 zwykły zoom, LOD2 z daleka] (budżety 2026-12-03 — sesja „Izometryczny rzut i
 * niszczenie”: superkapitał 100–150 / 25–40 / 3–5 tys., pancernik 60–100 / 15–25 / 2–4 tys., niszczyciel i fregata
 * 20–40 / 5–10 / 1–2 tys.). Pliki: `<model>.glb` (LOD0), `<model>_lod1.glb`, `<model>_lod2.glb`; `pelny: true` — też
 * `<model>_pelny.glb` (cała widoczna geometria, bez odchudzania — opcja grafiki „Geometria okrętów: Wysoka”). Gra wybiera
 * poziom wg długości okrętu na ekranie i opcji geometrii (shipGlb.js, SHIP_GLB_QUALITY); skóra FFD dzieli długie
 * krawędzie z krokiem poziomu (przyrost ≤ 1,2–1,25 × trójkąty pliku).
 */
export const MODELE = [
  { zrodlo: 'fregata-tn', budzety: [26000, 7000, 1500], pelny: true },
  // `zrodlaLod` (okręty TN, 2026-12-03): LOD1 i LOD2 złożone w Blenderze z brył modelu — `gra/lod_bryly.py` w folderze modelu
  // na rdzeniu `.tmp/blender/lod-wspolne/lod_tn.py`; odchudzanie tysięcy osobnych płyt gubiło skrzydła delty (LOD2) i gniotło LOD1
  // Hasta 2026-12-07 (ten sam objaw co Bellator, ta sama poprawka): LOD2 z mapą materiałów (`mapa` 6 × 5 j., `mapa_ciemne` 0,2;
  // 1 870 trójkątów — budżet 1 800 → 1 900, w zakresie klasy 1–2 tys.), AO obu poziomów z pełnego modelu w kuli 3 j. (A/B: kula
  // 4–6 j. dawała poziomy ciemniejsze o 0,015–0,03; tryb brudu na LOD2 — jasność ±0,01, ale płaska plama: odchylenie −0,03…−0,05)
  {
    zrodlo: 'niszczyciel-tn', budzety: [38000, 9000, 1900], pelny: true, zrodlaLod: { 1: 'niszczyciel-tn-lod1', 2: 'niszczyciel-tn-lod2' },
    aoZPelnego: { 1: 3, 2: 3 }
  },
  // Bellator: LOD2 z odchudzania (2026-12-04, user: „na maks oddaleniu zmienia sie w brzydkiego”) — ciemna, poszarpana rufa i burty z luźnych trójkątów
  // 2026-12-06 (user: „finalnie widzę białą bryłę na oddaleniu”): poziomy z brył z daleka o 5–10% jaśniejsze i gładsze niż LOD0 —
  // LOD2 z mapą materiałów modelu głównego na wierzchu płyt (rdzeń TN, `mapa`; 3 414 trójkątów — budżet 3 600, w zakresie klasy
  // 2–4 tys.), AO obu poziomów z pełnego modelu (`aoZPelnego`: LOD1 — średnie AO w kuli 6 j., LOD2 — kula 8 j. i AO o średnim
  // brudzie zagłębień: duże płyty LOD2 ze średnim AO dostawały brud na całej powierzchni i wychodziły ciemniejsze niż LOD0)
  {
    zrodlo: 'pancernik-tn', budzety: [70000, 20000, 3600], pelny: true, zrodlaLod: { 1: 'pancernik-tn-lod1', 2: 'pancernik-tn-lod2' },
    aoZPelnego: { 1: 6, 2: { promien: 8, brud: true } }
  },
  // Flagowiec nie ma sprite'a z gry — sprite (maska silnika belek, ikony UI) to rzut modelu z góry: płótno
  // [−polX, polX] × [−polY, polY] j. wokół (0, 0) modelu, pxNaJ pikseli na jednostkę (gniazda edytora = model × pxNaJ).
  { zrodlo: 'flagowiec-tn', budzety: [130000, 32000, 4500], pelny: true, sprite: { plik: 'src/assets/ships/flagowiec-tn.png', pxNaJ: 2, polX: 800, polY: 240 } },
  // Atlas — okręt gracza (kadłub `atlas`, 2026-12-04). Eksport leży na sprite'cie gry assets/capital_ship_rect_v1.png
  // (płótno 1800 × 806 j. = profil 3000 × 0,6; 1 j. = 1 j. gry, środek płótna = (0, 0)) — bez `uklad` i bez własnego
  // sprite'a. Budżety klasy superkapitału; cała widoczna geometria LOD0 (~61,5 tys.) mieści się pod budżetem, więc LOD0 =
  // plik pełny (bez odchudzania). LOD1 i LOD2 z brył (`gra/lod_bryly.py` w folderze modelu, blokout v3).
  { zrodlo: 'atlas', budzety: [130000, 32000, 4500], pelny: true, zrodlaLod: { 1: 'atlas-lod1', 2: 'atlas-lod2' } },
  // Prom międzystacyjny TN (kadłuby `inter_station_shuttle` i `crew_shuttle`, klasa „proxy ruchu” 5–15 / 1–4 tys. /
  // 300–800). Eksport jest w skali frachtowca TN (ten sam kontener 54 × 33 × 28 j., x = 0 środek ramy-pierścienia) —
  // `uklad` kładzie go na sprite'cie kadłuba gry (assets/inter_station_shuttle.png: płótno 120 × 60 j., obrys alfy
  // 63,5 × 29,2 j., środek obrysu (−0,10; +0,41) j. od środka płótna): długość modelu 373,5 j. × 0,17 = 63,5 j.
  // `zrodlaLod`: LOD1 i LOD2 z WŁASNYCH plików eksportu (`eksport/prom-tn-lod1.glb`, `-lod2.glb` — bryły modelu złożone
  // w Blenderze, `.tmp/blender/prom-tn/gra/lod_bryly.py`). Model z tysięcy osobnych płyt odchudzony do kilkuset trójkątów
  // rozsypuje się na odłamki (LOD2 z odchudzania: błąd 26 j. przy 63 j. długości), a mały kadłub rysuje się w grze
  // prawie zawsze na LOD1 / LOD2 (LOD0 dopiero od 900 px długości na ekranie).
  { zrodlo: 'prom-tn', budzety: [15000, 4000, 800], pelny: true, uklad: { skala: 0.17, dx: -2.61, dy: 0.4 }, zrodlaLod: { 1: 'prom-tn-lod1', 2: 'prom-tn-lod2' } },
  // Megafrachtowiec TN (kadłub ruchu `megafreighter`, 2026-12-03): eksport w skali frachtowca TN (2144 × 284 j., środek
  // x −69) — `uklad` rozciąga go na płótno kadłuba gry 2760 j. (profil 4600 × 0,6): 2144 × 1,285 = 2755 j., środek w (0, 0).
  // Sprite kadłuba to rzut tego modelu z góry (płótno 2760 × 400 j., 1 px/j. — gniazda i strefy w px = j.); `pusty` — ten
  // sam rzut bez kontenerów i pokryw (obraz pustej ładowni dla tabel ładunku, cargoBays.js / cargoContainers.js).
  // Budżety klasy superkapitału (100–150 / 25–40 / 3–5 tys.) — najdłuższy kadłub gry (2760 j.); przy budżecie pancernika
  // (90 tys., błąd odchudzania 3,5 j.) zbiorniki i beczki silników wychodziły pogniecione.
  {
    zrodlo: 'megafrachtowiec-tn', budzety: [140000, 32000, 4500], pelny: true, uklad: { skala: 1.285, dx: 88.67, dy: 0 },
    sprite: {
      plik: 'assets/ships/megafrachtowiec-tn.png', pxNaJ: 1, polX: 1380, polY: 200,
      pusty: { plik: 'assets/ships/megafrachtowiec-tn_empty.png', bezObiektow: /^detal__(kontener|pokrywa)-/ }
    }
  },
  // Niszczyciel piratów „Reaver” (kadłub `pirate_destroyer`, 2026-12-03 — pierwszy własny model piratów, kierunek
  // „składak z łupów”). Eksport w skali frachtowca TN (648 j. z taranem i dzwonami dysz, środek x −14) — `uklad` kładzie
  // go na płótnie kadłuba gry 360 j. (profil 600 × 0,6): 648 × 0,5287 = 342,6 j. (długość obrysu dawnego sprite'a
  // Reavera), środek w (0, 0), oś dysz w osi płótna. Sprite kadłuba to rzut tego modelu z góry (płótno 360 × 120 j.,
  // 4 px/j. — gniazda edytora = j. gry × 4, y odwrócone); wieże i działka w kontenerach (`detal__bron-*`) wycięte —
  // w ich miejscach wieże gry z gniazd.
  {
    zrodlo: 'niszczyciel-piraci', budzety: [38000, 9000, 1800], pelny: true, uklad: { skala: 0.5287, dx: 7.4, dy: 0 },
    sprite: { plik: 'src/assets/ships/niszczyciel-piraci.png', pxNaJ: 4, polX: 180, polY: 60 },
    // LOD1 i LOD2 z brył (masy kadłuba + otoczki części, `gra/lod_bryly.py` w folderze modelu): odchudzanie tysięcy osobnych
    // nitowanych płyt do 9 tys. trójkątów dawało pogniecioną blachę
    zrodlaLod: { 1: 'niszczyciel-piraci-lod1', 2: 'niszczyciel-piraci-lod2' }
  },
  // Pancernik piratów „Iron Skull” (kadłub `pirate_battleship`, 2026-12-04 — drugi własny model piratów, ta sama flota
  // co Reaver). Eksport w skali Reavera (1300 j. od taranu do wylotu dysz, środek w x 0) — `uklad` kładzie go na płótnie
  // kadłuba gry 720 j. (profil 1200 × 0,6): 1300 × 0,5195 = 675,4 j. (długość obrysu dawnego sprite'a Iron Skulla), oś
  // dysz w osi płótna. Sprite kadłuba to rzut tego modelu z góry (płótno 720 × 320 j., 2 px/j. — gniazda edytora =
  // j. gry × 2, y odwrócone); wieże w `detal__bron-*` wycięte — w ich miejscach wieże gry z gniazd. LOD1 i LOD2 z brył
  // (`gra/lod_bryly.py` w folderze modelu, jak u Reavera). Budżet LOD0 96 tys.: świecące materiały LOD0 nie są odchudzane,
  // więc plik wychodzi ~3 tys. ponad budżet (98 846 — w zakresie klasy 60–100 tys.; przy 100 tys. było 101 835).
  {
    zrodlo: 'pancernik-piraci', budzety: [96000, 25000, 4000], pelny: true, uklad: { skala: 0.5195, dx: 0, dy: 0 },
    sprite: { plik: 'src/assets/ships/pancernik-piraci.png', pxNaJ: 2, polX: 360, polY: 160 },
    zrodlaLod: { 1: 'pancernik-piraci-lod1', 2: 'pancernik-piraci-lod2' }
  },
  // Frachtowiec TN S / M / L (2026-12-03, ruch cywilny 3D — kadłuby ruchu i modele zastępcze, src/data/trafficHullModels.js):
  // eksporty w układzie Blendera frachtowca (S 634, M 914, L 914 × 176 j.); na kadłub gry kładzie je gra (`uklad` z tabeli
  // src/data/trafficHullLayouts.js — scripts/kadluby-ruchu-3d.mjs), plik zostaje w układzie eksportu. Budżety ponad klasę
  // „proxy ruchu”: model z tysięcy płyt przy 15 / 4 / 0,8 tys. rozsypywał się (błąd 50–380 j.), przy 30 / 14 / 6 tys. — 2 / 5 / 10 j.; LOD1 ponad dwa LOD2 (strażnik statkiGlb)
  // LOD1 / LOD2 z brył (2026-12-04, user: „frachtowce na maks lod” brzydkie — LOD2 z odchudzania to same żebra ram bez
  // kontenerów i kręgosłupa): `gra/lod_bryly.py` w folderze frachtowca (masy z poszycie(), kręgosłup z pełnych belek, kontenery
  // i pokrywy jako pudła z nazwami ładunku `detal__kontener-*` / `detal__pokrywa-*`); budżety LOD1 / LOD2 z brył
  { zrodlo: 'frachtowiec-tn-s', plikZrodla: 'frachtowiec-tn/eksport/s/frachtowiec-tn-s.glb', budzety: [30000, 5000, 1500], pelny: true, zrodlaLod: { 1: 'frachtowiec-tn-s-lod1', 2: 'frachtowiec-tn-s-lod2' } },
  { zrodlo: 'frachtowiec-tn-m', plikZrodla: 'frachtowiec-tn/eksport/frachtowiec-tn.glb', budzety: [34000, 7000, 2000], pelny: true, zrodlaLod: { 1: 'frachtowiec-tn-m-lod1', 2: 'frachtowiec-tn-m-lod2' } },
  { zrodlo: 'frachtowiec-tn-l', plikZrodla: 'frachtowiec-tn/eksport/l/frachtowiec-tn-l.glb', budzety: [46000, 9000, 3000], pelny: true, zrodlaLod: { 1: 'frachtowiec-tn-l-lod1', 2: 'frachtowiec-tn-l-lod2' } },
  // Citadella (lotniskowiec, 2026-12-03): sprite z rzutu jak flagowiec — płótno 1080 × 400 j. (długość profilu 1800 ×
  // 0,6 = 1080 j. jak dawny sprite). `bezMaterialow`: pole siłowe wylotów hangarów — w eksporcie półprzezroczysta
  // emisja, a materiał modeli gry jest nieprzezroczysty: płaszczyzna zasłoniłaby wnętrza hangarów (i test widoczności
  // z 96 kierunków by je wyciął) — pole znaczy obrzeże `obrysPola`.
  { zrodlo: 'citadella-tn', budzety: [90000, 22000, 3500], pelny: true, bezMaterialow: ['poleSilowe'], sprite: { plik: 'src/assets/ships/citadella-tn.png', pxNaJ: 2, polX: 540, polY: 200 } }
];

const WYJSCIE = path.join(KORZEN, 'assets', 'ships3d');
const AO_W_GLAB = 0.35;                       // próbki AO w trójkątach wierzchołka: ułamek drogi wierzchołek → środek
const AO_PIKSEL_MAX = 0.3;                     // j. — najgrubszy piksel bufora głębi AO (rowki paneli ~1 j.)
// wzmocnienie AO w shaderze modeli (SHIP3D_SHADE.aoGain, src/3d/ships3d/shipMaterials3D.tsl.js) — AO z pełnego modelu
// (`aoZPelnego`) uśrednia się po nim (indeksAo); strażnik równości: tests/statkiGlb.test.mjs
export const AO_WZMOCNIENIE_GRY = 1.25;
const KAT_ZALAMANIA = 40;                      // ° — normalne gładkie między ścianami bliższymi niż ten kąt
const SPAW = 256;                              // spawanie wierzchołków: krata 1/256 j.
const KLUCZ_KRAWEDZI = 67108864;               // 2^26 — klucz pary wierzchołków < 2^52
const MAT_BEZ_ODCHUDZANIA = /^(lampa|okno|zar|atlasZar|rdzen|superlaser|pole)/i;
// NAKLEJKI → GEOMETRIA (2026-12-03, „napisy TERRA NOVA i godła jak w demie”): prostokąt z teksturą z alfą nad płytą staje
// się ciemną farbą z prostokątów tuż nad pancerzem (materiał `napis` — shipGlb.js: slot DARK). Oczko maski per poziom:
// plik pełny drobniej, LOD0 grubiej; LOD1 / LOD2 bez napisów (okręt krótszy niż ~450–900 px — napis ma kilkadziesiąt px).
export const NAKLEJKI = Object.freeze({
  material: 'napis', barwa: [0.05, 0.047, 0.043], szorstkosc: 0.62, metal: 0,
  oczkoPelny: 0.125,     // j. — bok komórki maski w pliku `_pelny`
  oczkoLod0: 0.25,       // j. — w LOD0
  nad: 0.3,              // j. — farba nad powierzchnią płyty (krok głębi warstwy modeli w grze przy 450 px okrętu ~0,1 j.)
  kwant: 0.05,           // j. — kwant wysokości przy łączeniu komórek w prostokąty
  mapa: 0.25,            // j. — oczko mapy wysokości płyt pod naklejką
  nawis: 0.5,            // j. — płyta wyżej niż naklejka o więcej: nawis innej bryły, komórka pusta
  // napisy najwyżej tyle budżetu trójkątów LOD0 (ponad — oczko × 2, aż się zmieszczą); plik pełny: ten sam mnożnik oczka
  udzialBudzetu: 0.08
});
// Wieże broni z pliku i wielkie wieże główne (Bellator, flagowiec) — w ich miejscu gra stawia własne obrotowe wieże
// (gniazda gry; wielkie działa = Yamato L / Yamato, decyzja użytkownika 2026-12-02); naklejki — tekstury z alfą.
const POMIN_OBIEKT = (n) => /^detal__bron-/.test(n) || /wieza-glowna/.test(n) || /naklejka/.test(n);
const POMIN_MATERIAL = (n) => /^naklejka/i.test(n);
// ŁADUNEK (2026-12-03, ruch cywilny 3D): kontenery i pokrywy ładowni (frachtowce, prom, megafrachtowiec TN) dostają
// w pliku gry materiał z przyrostkiem `~ladunek` (bit LADUNEK w numerze materiału przy grupowaniu) — gra chowa je na
// pustym przebiegu (shipGlb.js: atrybut aCargo, partia proxy ruchu). Barwy i sloty palety jak bez przyrostka.
const OBIEKT_LADUNKU = /^detal__(kontener|pokrywa)-/;
const LADUNEK = 0x2000;
export const PRZYROSTEK_LADUNKU = '~ladunek';

// ------------------------------------------------------------------------------------------------ odczyt GLB

export function czytajGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('to nie GLB');
  let o = 12, json = null, bin = null;
  while (o < buf.length) {
    const len = buf.readUInt32LE(o), typ = buf.readUInt32LE(o + 4);
    const dane = buf.subarray(o + 8, o + 8 + len);
    if (typ === 0x4e4f534a) json = JSON.parse(dane.toString('utf8'));
    else if (typ === 0x004e4942) bin = dane;
    o += 8 + len;
  }
  if (!json) throw new Error('GLB bez JSON');
  return { json, bin };
}

const ROZMIAR = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const TYP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };

/** Akcesor → tablica liczb (Float32Array; indeksy → Uint32Array). */
export function akcesor({ json, bin }, i, naIndeksy = false) {
  const a = json.accessors[i];
  const k = ROZMIAR[a.type], [Typ, bajty] = TYP[a.componentType];
  const out = naIndeksy ? new Uint32Array(a.count * k) : new Float32Array(a.count * k);
  if (a.bufferView === undefined) return out;
  const bv = json.bufferViews[a.bufferView];
  const krok = bv.byteStride || k * bajty;
  const start = bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0);
  const dv = new DataView(bin.buffer);
  const czyt = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
  const norm = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 0;
  for (let e = 0; e < a.count; e++) {
    for (let c = 0; c < k; c++) {
      let v = dv[czyt](start + e * krok + c * bajty, true);
      if (norm) v = Math.max(-1, v / norm);
      out[e * k + c] = v;
    }
  }
  if (a.sparse) throw new Error('akcesor rzadki — nieobsługiwany');
  void Typ;
  return out;
}

export function macierzWezla(n) {
  if (n.matrix) return n.matrix.slice();
  const [tx, ty, tz] = n.translation || [0, 0, 0];
  const [qx, qy, qz, qw] = n.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale || [1, 1, 1];
  const xx = qx * qx, yy = qy * qy, zz = qz * qz, xy = qx * qy, xz = qx * qz, yz = qy * qz, wx = qw * qx, wy = qw * qy, wz = qw * qz;
  return [
    (1 - 2 * (yy + zz)) * sx, 2 * (xy + wz) * sx, 2 * (xz - wy) * sx, 0,
    2 * (xy - wz) * sy, (1 - 2 * (xx + zz)) * sy, 2 * (yz + wx) * sy, 0,
    2 * (xz + wy) * sz, 2 * (yz - wx) * sz, (1 - 2 * (xx + yy)) * sz, 0,
    tx, ty, tz, 1
  ];
}
export function razy(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}

/**
 * Trójkąty sceny w układzie świata glTF, pogrupowane po OBIEKTACH (najbliższy przodek z nazwą `warstwa__…`).
 * `bezMaterialow` — nazwy materiałów pomijanych w tym modelu (jak naklejki: ani w widoczności, ani w pliku, ani w rzucie).
 * @returns {{ obiekty: Map<string, { tri: number[], mat: number[] }>, materialy: string[], pominiete: object }}
 */
export function trojkatySceny(glb, { bezObiektow = null, bezMaterialow = [] } = {}) {
  const { json } = glb;
  const pominObiekt = (n) => POMIN_OBIEKT(n) || (bezObiektow ? bezObiektow.test(n) : false);
  const pomin = (n) => POMIN_MATERIAL(n) || bezMaterialow.includes(n);
  const materialy = (json.materials || []).map((m) => String(m.name || '').replace(/\.\d+$/, ''));
  const obiekty = new Map();
  const pominiete = { obiekty: new Set(), trojkatyObiektow: 0, trojkatyMaterialow: 0 };
  const odwiedz = (ni, rodzic, nazwaRodzica) => {
    const n = json.nodes[ni];
    const m = razy(rodzic, macierzWezla(n));
    const wlasna = String(n.name || '');
    const nazwa = /^[a-z]+__/.test(wlasna) ? wlasna : (nazwaRodzica || wlasna);
    if (pominObiekt(nazwa)) {
      pominiete.obiekty.add(nazwa);
      const licz = (k) => { const w = json.nodes[k]; if (w.mesh !== undefined) for (const p of json.meshes[w.mesh].primitives) pominiete.trojkatyObiektow += (p.indices !== undefined ? json.accessors[p.indices].count : json.accessors[p.attributes.POSITION].count) / 3; for (const c of w.children || []) licz(c); };
      licz(ni);
      return;
    }
    if (n.mesh !== undefined) {
      const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
      for (const p of json.meshes[n.mesh].primitives) {
        if (p.mode !== undefined && p.mode !== 4) continue;
        const mat = p.material ?? -1;
        const pos = akcesor(glb, p.attributes.POSITION);
        const idx = p.indices !== undefined ? akcesor(glb, p.indices, true) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
        if (mat >= 0 && pomin(materialy[mat])) { pominiete.trojkatyMaterialow += idx.length / 3; continue; }
        let o = obiekty.get(nazwa);
        if (!o) { o = { tri: [], mat: [], ton: [] }; obiekty.set(nazwa, o); }
        // ton panelu: COLOR_0.r = ton × 0,5 + 0,5 (eksport Blendera, ton per ściana) — średnia rogów trójkąta
        const kol = p.attributes.COLOR_0 !== undefined ? akcesor(glb, p.attributes.COLOR_0) : null;
        const kk = kol ? kol.length / (pos.length / 3) : 0;
        const W = new Float64Array(pos.length);
        for (let i = 0; i < pos.length; i += 3) {
          const x = pos[i], y = pos[i + 1], z = pos[i + 2];
          W[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
          W[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
          W[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
        }
        for (let t = 0; t + 2 < idx.length; t += 3) {
          const a = idx[t], b = det < 0 ? idx[t + 2] : idx[t + 1], c = det < 0 ? idx[t + 1] : idx[t + 2];
          o.tri.push(W[a * 3], W[a * 3 + 1], W[a * 3 + 2], W[b * 3], W[b * 3 + 1], W[b * 3 + 2], W[c * 3], W[c * 3 + 1], W[c * 3 + 2]);
          o.mat.push(mat);
          o.ton.push(kol ? ((kol[a * kk] + kol[b * kk] + kol[c * kk]) / 3) * 2 - 1 : 0);
        }
      }
    }
    for (const c of n.children || []) odwiedz(c, m, nazwa);
  };
  const jedn = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of json.scenes[json.scene || 0].nodes) odwiedz(r, jedn, '');
  return { obiekty, materialy, pominiete: { obiekty: [...pominiete.obiekty].sort(), trojkatyObiektow: pominiete.trojkatyObiektow, trojkatyMaterialow: pominiete.trojkatyMaterialow } };
}

// ------------------------------------------------------------------------------------------------ spawanie

/** Spawanie po pozycji (krata 1/SPAW j.): T — 9 liczb na trójkąt → { idx (3 na trójkąt), pos (unikalne) }. */
export function spawaj(T, nT) {
  const q = (v) => Math.round(v * SPAW);
  let rozm = 1024;
  while (rozm < nT * 6) rozm *= 2;
  const tab = new Int32Array(rozm).fill(-1);
  const kx = new Int32Array(nT * 3), ky = new Int32Array(nT * 3), kz = new Int32Array(nT * 3);
  const pos = new Float32Array(nT * 9);
  const idx = new Uint32Array(nT * 3);
  let nV = 0;
  for (let c = 0; c < nT * 3; c++) {
    const x = q(T[c * 3]), y = q(T[c * 3 + 1]), z = q(T[c * 3 + 2]);
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (rozm - 1);
    for (;;) {
      const w = tab[h];
      if (w < 0) {
        tab[h] = nV; kx[nV] = x; ky[nV] = y; kz[nV] = z;
        pos[nV * 3] = T[c * 3]; pos[nV * 3 + 1] = T[c * 3 + 1]; pos[nV * 3 + 2] = T[c * 3 + 2];
        idx[c] = nV++;
        break;
      }
      if (kx[w] === x && ky[w] === y && kz[w] === z) { idx[c] = w; break; }
      h = (h + 1) & (rozm - 1);
    }
  }
  return { idx, pos: pos.subarray(0, nV * 3), nV };
}

// ------------------------------------------------------------------------------------------------ orientacja

/**
 * Orientacja ścian obiektu (scianyDwustronne dema): trójkąty łączone w bryły przez wspólne krawędzie; bryła zamknięta
 * i zgodnie zorientowana o ujemnej objętości — odwrócona, każda inna — kopia tyłem. Zwraca nowe T i M (i X — kopię
 * dodatkowej wartości na trójkąt, np. tonu panelu, gdy podana).
 */
export function orientuj(T, M, X = null) {
  const nT = M.length;
  const { idx } = spawaj(T, nT);
  const rodzic = new Int32Array(nT);
  for (let i = 0; i < nT; i++) rodzic[i] = i;
  const znajdz = (v) => { let r = v; while (rodzic[r] !== r) r = rodzic[r]; while (rodzic[v] !== r) { const n = rodzic[v]; rodzic[v] = r; v = n; } return r; };
  const numer = new Map();
  const pierwszy = [], wPrzod = [], wTyl = [];
  const zdeg = new Uint8Array(nT);
  for (let t = 0; t < nT; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    if (a === b || b === c || c === a) { zdeg[t] = 1; continue; }
    for (let e = 0; e < 3; e++) {
      const x = e === 0 ? a : e === 1 ? b : c, y = e === 0 ? b : e === 1 ? c : a;
      const klucz = x < y ? x * KLUCZ_KRAWEDZI + y : y * KLUCZ_KRAWEDZI + x;
      let k = numer.get(klucz);
      if (k === undefined) { k = pierwszy.length; numer.set(klucz, k); pierwszy.push(t); wPrzod.push(0); wTyl.push(0); }
      else { const r1 = znajdz(pierwszy[k]), r2 = znajdz(t); if (r1 !== r2) rodzic[r2] = r1; }
      if (x < y) wPrzod[k]++; else wTyl[k]++;
    }
  }
  const otwarta = new Uint8Array(nT);
  for (let k = 0; k < pierwszy.length; k++) if (wPrzod[k] !== 1 || wTyl[k] !== 1) otwarta[znajdz(pierwszy[k])] = 1;
  const obj = new Float64Array(nT);
  for (let t = 0; t < nT; t++) {
    if (zdeg[t]) continue;
    const r = znajdz(t);
    if (otwarta[r]) continue;
    const o = t * 9;
    const ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3], by = T[o + 4], bz = T[o + 5], cx = T[o + 6], cy = T[o + 7], cz = T[o + 8];
    obj[r] += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  const T2 = [], M2 = [], X2 = [];
  let odwrocone = 0, powielone = 0;
  for (let t = 0; t < nT; t++) {
    if (zdeg[t]) continue;
    const r = znajdz(t), o = t * 9;
    const wprost = [T[o], T[o + 1], T[o + 2], T[o + 3], T[o + 4], T[o + 5], T[o + 6], T[o + 7], T[o + 8]];
    const wspak = [T[o], T[o + 1], T[o + 2], T[o + 6], T[o + 7], T[o + 8], T[o + 3], T[o + 4], T[o + 5]];
    const x = X ? X[t] : 0;
    if (otwarta[r]) { T2.push(...wprost, ...wspak); M2.push(M[t], M[t]); X2.push(x, x); powielone++; }
    else if (obj[r] < -1e-9) { T2.push(...wspak); M2.push(M[t]); X2.push(x); odwrocone++; }
    else { T2.push(...wprost); M2.push(M[t]); X2.push(x); }
  }
  return { T: Float32Array.from(T2), M: Int16Array.from(M2), X: X ? Float32Array.from(X2) : null, odwrocone, powielone };
}

// ------------------------------------------------------------------------------------------------ widoczność

/** Kierunki patrzenia na sferze (Fibonacci). */
export function kierunkiSfery(n) {
  const out = [];
  const zl = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), f = i * zl;
    out.push([Math.cos(f) * r, y, Math.sin(f) * r]);
  }
  return out;
}

/**
 * Trójkąty widoczne z któregoś kierunku: dla każdego kierunku rzut prostokątny, bufor głębi ze ścian zwróconych do widza
 * (próbki w środkach pikseli; trójkąt mniejszy od piksela — próbka w pikselu środka ciężkości), potem test każdego
 * trójkąta (głębia ≤ bufor + eps). h — bok piksela [j.].
 */
export function widoczne(T, nT, kierunki, h) {
  const vis = new Uint8Array(nT);
  const X = new Float32Array(nT * 3), Y = new Float32Array(nT * 3), Z = new Float32Array(nT * 3);
  const eps = 2 * h;
  for (const d of kierunki) {
    const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let u = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]];
    const ul = Math.hypot(...u); u = u.map((v) => v / ul);
    const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < nT * 3; i++) {
      const px = T[i * 3], py = T[i * 3 + 1], pz = T[i * 3 + 2];
      const x = px * u[0] + py * u[1] + pz * u[2], y = px * v[0] + py * v[1] + pz * v[2];
      X[i] = x; Y[i] = y; Z[i] = px * d[0] + py * d[1] + pz * d[2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const W = Math.ceil((x1 - x0) / h) + 2, H = Math.ceil((y1 - y0) / h) + 2;
    for (let i = 0; i < nT * 3; i++) { X[i] = (X[i] - x0) / h + 0.5; Y[i] = (Y[i] - y0) / h + 0.5; }
    const zb = new Float32Array(W * H).fill(Infinity);
    for (let tryb = 0; tryb < 2; tryb++) {
      for (let t = 0; t < nT; t++) {
        if (tryb === 1 && vis[t]) continue;
        const i0 = t * 3, i1 = i0 + 1, i2 = i0 + 2;
        const ax = X[i0], ay = Y[i0], bx = X[i1], by = Y[i1], cx = X[i2], cy = Y[i2];
        const pole = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (!(pole < -1e-9)) continue;                       // tyłem albo bokiem do widza
        const az = Z[i0], bz = Z[i1], cz = Z[i2];
        const mnx = Math.min(ax, bx, cx), mxx = Math.max(ax, bx, cx), mny = Math.min(ay, by, cy), mxy = Math.max(ay, by, cy);
        const ix0 = Math.ceil(mnx - 0.5), ix1 = Math.floor(mxx - 0.5), iy0 = Math.ceil(mny - 0.5), iy1 = Math.floor(mxy - 0.5);
        let trafione = 0;
        if (ix0 <= ix1 && iy0 <= iy1) {
          const inv = 1 / pole;
          for (let iy = iy0; iy <= iy1 && !(tryb === 1 && vis[t]); iy++) {
            const sy = iy + 0.5;
            for (let ix = ix0; ix <= ix1; ix++) {
              const sx = ix + 0.5;
              const l0 = ((bx - sx) * (cy - sy) - (by - sy) * (cx - sx)) * inv;
              const l1 = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) * inv;
              const l2 = 1 - l0 - l1;
              if (l0 < 0 || l1 < 0 || l2 < 0) continue;
              trafione++;
              const z = l0 * az + l1 * bz + l2 * cz, p = iy * W + ix;
              if (tryb === 0) { if (z < zb[p]) zb[p] = z; }
              else if (z <= zb[p] + eps) { vis[t] = 1; break; }
            }
          }
        }
        if (!trafione) {
          const p = Math.floor((ay + by + cy) / 3) * W + Math.floor((ax + bx + cx) / 3);
          const z = (az + bz + cz) / 3;
          if (tryb === 0) { if (z < zb[p]) zb[p] = z; }
          else if (z <= zb[p] + eps) vis[t] = 1;
        }
      }
    }
  }
  return vis;
}

// ------------------------------------------------------------------------------------------------ AO

/**
 * AO wierzchołków („ile nieba widać”): dla każdego kierunku d bufor głębi rzutu prostokątnego ze ścian zwróconych do
 * widza (jak `widoczne`; widz po stronie −d), punkt próbki = wierzchołek + normalna × `przesun` [j.]; punkt jest
 * oświetlony z kierunku −d, gdy w jego pikselu nic nie leży bliżej widza (głębia ≥ próbka − eps). AO = Σ cos · jasny /
 * Σ cos po kierunkach półkuli normalnej (cos = n · (−d)). P, N — 3 liczby na punkt; h — bok piksela [j.]; `przesunP`
 * (opcjonalnie, na punkt) — własne odsunięcie punktu (powierzchnia odchudzona leży do błędu odchudzenia pod prawdziwą).
 * @returns {Float32Array} AO 0..1 na punkt
 */
export function aoPunktow(T, nT, P, N, kierunki, h, { przesun = 2 * h, eps = h, przesunP = null } = {}) {
  const nP = P.length / 3;
  const suma = new Float32Array(nP), wagi = new Float32Array(nP);
  const X = new Float32Array(nT * 3), Y = new Float32Array(nT * 3), Z = new Float32Array(nT * 3);
  let zb = null;
  for (const d of kierunki) {
    const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let u = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]];
    const ul = Math.hypot(...u); u = u.map((v) => v / ul);
    const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < nT * 3; i++) {
      const px = T[i * 3], py = T[i * 3 + 1], pz = T[i * 3 + 2];
      const x = px * u[0] + py * u[1] + pz * u[2], y = px * v[0] + py * v[1] + pz * v[2];
      X[i] = x; Y[i] = y; Z[i] = px * d[0] + py * d[1] + pz * d[2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    x0 -= 4 * h; y0 -= 4 * h;
    const W = Math.ceil((x1 - x0) / h) + 6, H = Math.ceil((y1 - y0) / h) + 6;
    if (!zb || zb.length < W * H) zb = new Float32Array(W * H);
    zb.fill(Infinity, 0, W * H);
    for (let i = 0; i < nT * 3; i++) { X[i] = (X[i] - x0) / h; Y[i] = (Y[i] - y0) / h; }
    for (let t = 0; t < nT; t++) {
      const i0 = t * 3, i1 = i0 + 1, i2 = i0 + 2;
      const ax = X[i0], ay = Y[i0], bx = X[i1], by = Y[i1], cx = X[i2], cy = Y[i2];
      const pole = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (!(pole < -1e-9)) continue;                       // tyłem albo bokiem do widza
      const az = Z[i0], bz = Z[i1], cz = Z[i2];
      const ix0 = Math.ceil(Math.min(ax, bx, cx) - 0.5), ix1 = Math.floor(Math.max(ax, bx, cx) - 0.5);
      const iy0 = Math.ceil(Math.min(ay, by, cy) - 0.5), iy1 = Math.floor(Math.max(ay, by, cy) - 0.5);
      let trafione = 0;
      if (ix0 <= ix1 && iy0 <= iy1) {
        const inv = 1 / pole;
        for (let iy = iy0; iy <= iy1; iy++) {
          const sy = iy + 0.5;
          for (let ix = ix0; ix <= ix1; ix++) {
            const sx = ix + 0.5;
            const l0 = ((bx - sx) * (cy - sy) - (by - sy) * (cx - sx)) * inv;
            const l1 = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) * inv;
            const l2 = 1 - l0 - l1;
            if (l0 < 0 || l1 < 0 || l2 < 0) continue;
            trafione++;
            const z = l0 * az + l1 * bz + l2 * cz, p = iy * W + ix;
            if (z < zb[p]) zb[p] = z;
          }
        }
      }
      if (!trafione) {
        const p = Math.floor((ay + by + cy) / 3) * W + Math.floor((ax + bx + cx) / 3);
        const z = (az + bz + cz) / 3;
        if (z < zb[p]) zb[p] = z;
      }
    }
    for (let k = 0; k < nP; k++) {
      const nx = N[k * 3], ny = N[k * 3 + 1], nz = N[k * 3 + 2];
      const cos = -(nx * d[0] + ny * d[1] + nz * d[2]);
      if (cos <= 0) continue;
      const o = przesunP ? przesunP[k] : przesun;
      const px = P[k * 3] + nx * o, py = P[k * 3 + 1] + ny * o, pz = P[k * 3 + 2] + nz * o;
      const sx = (px * u[0] + py * u[1] + pz * u[2] - x0) / h, sy = (px * v[0] + py * v[1] + pz * v[2] - y0) / h;
      const z = px * d[0] + py * d[1] + pz * d[2];
      const ix = Math.floor(sx), iy = Math.floor(sy);
      let jasny = 1;
      if (ix >= 0 && iy >= 0 && ix < W && iy < H && zb[iy * W + ix] < z - eps) jasny = 0;
      suma[k] += cos * jasny;
      wagi[k] += cos;
    }
  }
  const ao = new Float32Array(nP);
  for (let k = 0; k < nP; k++) ao[k] = wagi[k] > 0 ? suma[k] / wagi[k] : 1;
  return ao;
}

/**
 * AO Z PEŁNEGO MODELU dla poziomów z brył (wpis MODELE `aoZPelnego`, 2026-12-06 — Bellator: „finalnie widzę białą bryłę na
 * oddaleniu”). AO liczone na samych bryłach poziomu jest za jasne: duża otwarta płyta widzi prawie całe niebo (AO pancerza
 * LOD2 0,83), a pokład pełnego modelu jest zagracony detalem (0,54) — a AO mnoży w grze światło pośrednie, część słońca
 * (`aoDir`) i steruje zużyciem (brud zagłębień), więc z daleka poziom z brył wychodził o ~10% jaśniejszy i gładszy niż LOD0.
 * Indeks trójkątów pliku pełnego (albo LOD0): środek, normalna, pole, AO = średnia AO rogów (krok 6 `konwertuj`), w siatce
 * kubełków o boku `kom`. `srednia(x, y, z, nx, ny, nz, R)` → AO pełnego modelu uśrednione po powierzchni w kuli R
 * (ważone polem, tylko trójkąty o normalnej zgodnej: cos > 0,5 — bez ścian tyłem i kopii płyt otwartych); NaN — nic w kuli.
 * `wzmocnienie` — średnia AO TAK, JAK JE UŻYWA SHADER: min(1, AO × aoGain) uśrednione, potem ÷ aoGain (shader liczy
 * min(1, AO × aoGain) — przy zwykłej średniej pokład z AO 0,8–1 i zakamarki dawały za jasno).
 * `widok` (na trójkąt, widokGry) — waga „ile tego trójkąta widzi kamera gry”: pole × widok. Bez niej średnia brała z pełną
 * wagą dna szczelin i powierzchnie widoczne tylko z boku albo z dołu (ciemne AO) — poziom z brył wychodził ciemniejszy niż LOD0.
 */
export function indeksAo(prymitywy, kom, { wzmocnienie = 1, widok = null } = {}) {
  let n = 0;
  for (const pr of prymitywy) n += pr.idx.length / 3;
  const C = new Float32Array(n * 3), Nf = new Float32Array(n * 3), A = new Float32Array(n), O = new Float32Array(n);
  const Z = new Float32Array(n);                    // brud zagłębień trójkąta (zaglebienie(AO) — zapytanie z `brud`)
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  let t = 0;
  for (const pr of prymitywy) {
    const I = pr.idx, Q = pr.pos, K = pr.kol;
    for (let c = 0; c < I.length; c += 3, t++) {
      const a = I[c] * 3, b = I[c + 1] * 3, d = I[c + 2] * 3;
      const ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2];
      const vx = Q[d] - Q[a], vy = Q[d + 1] - Q[a + 1], vz = Q[d + 2] - Q[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      A[t] = (l / 2) * (widok ? widok[t] : 1);
      if (l > 0) { Nf[t * 3] = nx / l; Nf[t * 3 + 1] = ny / l; Nf[t * 3 + 2] = nz / l; }
      for (let k = 0; k < 3; k++) {
        const s = (Q[a + k] + Q[b + k] + Q[d + k]) / 3;
        C[t * 3 + k] = s;
        if (s < mn[k]) mn[k] = s; if (s > mx[k]) mx[k] = s;
      }
      const ao = (K[I[c] * 4 + 1] + K[I[c + 1] * 4 + 1] + K[I[c + 2] * 4 + 1]) / 765;
      O[t] = Math.min(1, ao * wzmocnienie);
      Z[t] = zaglebienie(ao);
    }
  }
  const D = [0, 1, 2].map((k) => Math.max(1, Math.ceil((mx[k] - mn[k]) / kom) + 1));
  const kub = (k, v) => Math.min(D[k] - 1, Math.max(0, Math.floor((v - mn[k]) / kom)));
  // kubełki: sortowanie trójkątów po kluczu kubełka (początek i koniec zakresu na kubełek)
  const klucz = new Int32Array(n), kol = new Int32Array(n);
  for (let i = 0; i < n; i++) { klucz[i] = kub(0, C[i * 3]) + D[0] * (kub(1, C[i * 3 + 1]) + D[1] * kub(2, C[i * 3 + 2])); kol[i] = i; }
  kol.sort((a, b) => klucz[a] - klucz[b]);
  const start = new Map();
  for (let i = 0; i < n; i++) { const k = klucz[kol[i]]; if (!start.has(k)) start.set(k, [i, i + 1]); else start.get(k)[1] = i + 1; }
  // średnia wartości trójkątów V w kuli R, ważona polem (× widok), normalna zgodna
  const zbierz = (V, x, y, z, nx, ny, nz, R) => {
    const r = Math.ceil(R / kom), R2 = R * R;
    const bx = Math.floor((x - mn[0]) / kom), by = Math.floor((y - mn[1]) / kom), bz = Math.floor((z - mn[2]) / kom);
    let s = 0, w = 0;
    for (let k = Math.max(0, bz - r); k <= Math.min(D[2] - 1, bz + r); k++) {
      for (let j = Math.max(0, by - r); j <= Math.min(D[1] - 1, by + r); j++) {
        for (let i = Math.max(0, bx - r); i <= Math.min(D[0] - 1, bx + r); i++) {
          const z0 = start.get(i + D[0] * (j + D[1] * k));
          if (!z0) continue;
          for (let q = z0[0]; q < z0[1]; q++) {
            const t = kol[q];
            if (Nf[t * 3] * nx + Nf[t * 3 + 1] * ny + Nf[t * 3 + 2] * nz < 0.5) continue;
            const dx = C[t * 3] - x, dy = C[t * 3 + 1] - y, dz = C[t * 3 + 2] - z;
            if (dx * dx + dy * dy + dz * dz > R2) continue;
            s += A[t] * V[t]; w += A[t];
          }
        }
      }
    }
    return w > 0 ? s / w : NaN;
  };
  const srednia = (x, y, z, nx, ny, nz, R, brud = false) => {
    const a = zbierz(O, x, y, z, nx, ny, nz, R) / wzmocnienie;
    return brud && Number.isFinite(a) ? aoDlaZaglebienia(zbierz(Z, x, y, z, nx, ny, nz, R), a) : a;
  };
  return { srednia, trojkaty: n, kom };
}

// BRUD ZAGŁĘBIEŃ shadera modeli (createShipMaterial, ZUŻYCIE): zagl = 1 − smoothstep(0,42; 0,97; min(1, AO × aoGain)) —
// strażnik stałych: tests/statkiGlb.test.mjs (czyta źródło shadera)
export const BRUD_AO = Object.freeze([0.42, 0.97]);
export function zaglebienie(ao) {
  const x = Math.min(1, Math.max(0, (Math.min(1, ao * AO_WZMOCNIENIE_GRY) - BRUD_AO[0]) / (BRUD_AO[1] - BRUD_AO[0])));
  return 1 - x * x * (3 - 2 * x);
}
/**
 * AO o średnim brudzie zagłębień `g` (tryb `brud` indeksAo): brud shadera jest nieliniowy w AO, więc AO uśrednione po pokładzie
 * pełnego modelu (jasne wierzchy + ciemne szczeliny) dawało brud na CAŁEJ płycie (z daleka brązowa nadbudówka, ciemniej niż
 * LOD0) — tu AO takie, by brud płyty = średni brud pełnego modelu. Poza zakresem przejścia (brud 0 albo 1) — średnie AO `a`.
 */
export function aoDlaZaglebienia(g, a) {
  if (!(g > 1e-3 && g < 1 - 1e-3)) return a;
  const sm = 1 - g, x = 0.5 - Math.sin(Math.asin(1 - 2 * sm) / 3);       // odwrotność smoothstep 3x² − 2x³
  return (BRUD_AO[0] + (BRUD_AO[1] - BRUD_AO[0]) * x) / AO_WZMOCNIENIE_GRY;
}

// Kierunki patrzenia kamery gry (glTF: Y w górę): z góry i pochylona 40° (domyślna) — w pierścieniu 8 kursów okrętu.
export const KIERUNKI_KAMERY_GRY = Object.freeze((() => {
  const out = [[0, -1, 0]], a = (40 * Math.PI) / 180;
  for (let k = 0; k < 8; k++) { const f = (k * Math.PI) / 4; out.push([Math.sin(a) * Math.cos(f), -Math.cos(a), Math.sin(a) * Math.sin(f)]); }
  return out;
})());

/**
 * Waga widoku kamery gry na trójkąt prymitywów (indeksAo `widok`): średnia po KIERUNKI_KAMERY_GRY z (trójkąt widoczny
 * z kierunku — bufor głębi `widoczne`) × cos kąta do widza — pole rzutu widziane przez kamerę gry na jednostkę pola.
 */
export function widokGry(prymitywy, h) {
  let n = 0;
  for (const pr of prymitywy) n += pr.idx.length / 3;
  const T = new Float32Array(n * 9), Nf = new Float32Array(n * 3);
  let t = 0;
  for (const pr of prymitywy) {
    const I = pr.idx, Q = pr.pos;
    for (let c = 0; c < I.length; c += 3, t++) {
      for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) T[t * 9 + k * 3 + j] = Q[I[c + k] * 3 + j];
      const o = t * 9, ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2];
      const vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      Nf[t * 3] = nx / l; Nf[t * 3 + 1] = ny / l; Nf[t * 3 + 2] = nz / l;
    }
  }
  const w = new Float32Array(n);
  for (const d of KIERUNKI_KAMERY_GRY) {
    const vis = widoczne(T, n, [d], h);
    for (let i = 0; i < n; i++) if (vis[i]) w[i] += Math.max(0, -(Nf[i * 3] * d[0] + Nf[i * 3 + 1] * d[1] + Nf[i * 3 + 2] * d[2]));
  }
  for (let i = 0; i < n; i++) w[i] /= KIERUNKI_KAMERY_GRY.length;
  return w;
}

// ------------------------------------------------------------------------------------------------ normalne

/**
 * Normalne z kątem załamania: idx (3 na trójkąt), pos → { pos, nor, idx, src, ton } z wierzchołkami rozdzielonymi na
 * krawędziach (`src` — wierzchołek wejścia każdego wierzchołka wyniku). `tonT` (opcjonalny, na trójkąt) — wierzchołki
 * rozdzielone też na granicy tonów (ton panelu jest wartością ściany), `ton` — ton wierzchołka wyniku.
 */
export function normalneZalamania(idx, pos, katStopnie = KAT_ZALAMANIA, tonT = null) {
  const nT = idx.length / 3, nV = pos.length / 3;
  const fn = new Float32Array(nT * 3), fu = new Float32Array(nT * 3);
  for (let t = 0; t < nT; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    fn[t * 3] = nx; fn[t * 3 + 1] = ny; fn[t * 3 + 2] = nz;
    const l = Math.hypot(nx, ny, nz) || 1;
    fu[t * 3] = nx / l; fu[t * 3 + 1] = ny / l; fu[t * 3 + 2] = nz / l;
  }
  const start = new Uint32Array(nV + 1);
  for (let i = 0; i < idx.length; i++) start[idx[i] + 1]++;
  for (let v = 0; v < nV; v++) start[v + 1] += start[v];
  const lista = new Uint32Array(idx.length), wst = start.slice(0, nV);
  for (let i = 0; i < idx.length; i++) lista[wst[idx[i]]++] = (i / 3) | 0;
  const cosZ = Math.cos(katStopnie * Math.PI / 180);
  const P = [], N = [], S = [], TN = [], I = new Uint32Array(idx.length);
  const mapa = new Map();
  for (let i = 0; i < idx.length; i++) {
    const v = idx[i], t = (i / 3) | 0;
    let nx = 0, ny = 0, nz = 0;
    for (let k = start[v]; k < start[v + 1]; k++) {
      const f = lista[k];
      if (fu[t * 3] * fu[f * 3] + fu[t * 3 + 1] * fu[f * 3 + 1] + fu[t * 3 + 2] * fu[f * 3 + 2] < cosZ) continue;
      nx += fn[f * 3]; ny += fn[f * 3 + 1]; nz += fn[f * 3 + 2];
    }
    const l = Math.hypot(nx, ny, nz);
    if (l > 1e-12) { nx /= l; ny /= l; nz /= l; } else { nx = fu[t * 3]; ny = fu[t * 3 + 1]; nz = fu[t * 3 + 2]; }
    const tq = tonT ? Math.round(tonT[t] * 127) : 0;
    const klucz = `${v}|${Math.round(nx * 512)}|${Math.round(ny * 512)}|${Math.round(nz * 512)}|${tq}`;
    let w = mapa.get(klucz);
    if (w === undefined) {
      w = P.length / 3;
      mapa.set(klucz, w);
      P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
      N.push(nx, ny, nz);
      S.push(v);
      TN.push(tq / 127);
    }
    I[i] = w;
  }
  return { pos: Float32Array.from(P), nor: Float32Array.from(N), idx: I, src: Uint32Array.from(S), ton: Float32Array.from(TN) };
}

// ------------------------------------------------------------------------------------------------ zapis GLB

const wyrownaj = (n) => (n + 3) & ~3;

/**
 * Prymitywy { material: { nazwa, barwa, metal, szorstkosc, emisja }, pos, nor, idx, kol? } → GLB (EXT_meshopt_compression).
 * `kol` — Uint8Array RGBA na wierzchołek (COLOR_0, znormalizowane bajty: R ton, G AO).
 */
export function zapiszGlb(prymitywy, { nazwa = 'okręt', extras = {} } = {}) {
  const json = {
    asset: { version: '2.0', generator: 'HULLFALL scripts/statki-glb-gry.mjs' },
    extensionsUsed: ['EXT_meshopt_compression'],
    extensionsRequired: ['EXT_meshopt_compression'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: nazwa, mesh: 0 }],
    meshes: [{ name: nazwa, primitives: [] }],
    materials: [],
    accessors: [],
    bufferViews: [],
    buffers: [],
    extras
  };
  const kawalki = [];
  let binDl = 0, zapasDl = 0;
  const widok = (dane, count, stride, tryb, target) => {
    const kod = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(dane.buffer, dane.byteOffset, dane.byteLength), count, stride, tryb);
    const bv = {
      buffer: 1, byteOffset: zapasDl, byteLength: dane.byteLength, target,
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: binDl, byteLength: kod.length, byteStride: stride, count, mode: tryb } }
    };
    if (tryb === 'ATTRIBUTES') bv.byteStride = stride;
    kawalki.push({ o: binDl, kod });
    binDl = wyrownaj(binDl + kod.length);
    zapasDl = wyrownaj(zapasDl + dane.byteLength);
    json.bufferViews.push(bv);
    return json.bufferViews.length - 1;
  };
  for (const p of prymitywy) {
    const nV = p.pos.length / 3;
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < nV; i++) for (let k = 0; k < 3; k++) { const v = p.pos[i * 3 + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
    const bvP = widok(p.pos, nV, 12, 'ATTRIBUTES', 34962);
    json.accessors.push({ bufferView: bvP, componentType: 5126, count: nV, type: 'VEC3', min: mn, max: mx });
    const aP = json.accessors.length - 1;
    const bvN = widok(p.nor, nV, 12, 'ATTRIBUTES', 34962);
    json.accessors.push({ bufferView: bvN, componentType: 5126, count: nV, type: 'VEC3' });
    const aN = json.accessors.length - 1;
    let aC = -1;
    if (p.kol) {
      const bvC = widok(p.kol, nV, 4, 'ATTRIBUTES', 34962);
      json.accessors.push({ bufferView: bvC, componentType: 5121, normalized: true, count: nV, type: 'VEC4' });
      aC = json.accessors.length - 1;
    }
    const i16 = nV <= 65535;
    const ind = i16 ? Uint16Array.from(p.idx) : p.idx;
    const bvI = widok(ind, ind.length, i16 ? 2 : 4, 'TRIANGLES', 34963);
    json.accessors.push({ bufferView: bvI, componentType: i16 ? 5123 : 5125, count: ind.length, type: 'SCALAR' });
    const aI = json.accessors.length - 1;
    const m = p.material;
    const wpis = { name: m.nazwa, pbrMetallicRoughness: { baseColorFactor: [...(m.barwa || [0.5, 0.5, 0.5]), 1], metallicFactor: m.metal ?? 0, roughnessFactor: m.szorstkosc ?? 0.5 } };
    if (m.emisja) { wpis.emissiveFactor = m.emisja.barwa; if (m.emisja.sila > 1) wpis.extensions = { KHR_materials_emissive_strength: { emissiveStrength: m.emisja.sila } }; }
    json.materials.push(wpis);
    const atr = { POSITION: aP, NORMAL: aN };
    if (aC >= 0) atr.COLOR_0 = aC;
    json.meshes[0].primitives.push({ attributes: atr, indices: aI, material: json.materials.length - 1 });
  }
  if (json.materials.some((m) => m.extensions?.KHR_materials_emissive_strength)) json.extensionsUsed.push('KHR_materials_emissive_strength');
  json.buffers.push({ byteLength: binDl });
  json.buffers.push({ byteLength: zapasDl, extensions: { EXT_meshopt_compression: { fallback: true } } });
  const bin = Buffer.alloc(binDl);
  for (const k of kawalki) Buffer.from(k.kod.buffer, k.kod.byteOffset, k.kod.byteLength).copy(bin, k.o);
  let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  const jPad = wyrownaj(jsonBuf.length) - jsonBuf.length;
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jPad, 0x20)]);
  const out = Buffer.alloc(12 + 8 + jsonBuf.length + 8 + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(jsonBuf.length, 12); out.writeUInt32LE(0x4e4f534a, 16); jsonBuf.copy(out, 20);
  const o = 20 + jsonBuf.length;
  out.writeUInt32LE(bin.length, o); out.writeUInt32LE(0x004e4942, o + 4); bin.copy(out, o + 8);
  return out;
}

// ------------------------------------------------------------------------------------------------ model

function opisMaterialu(json, i) {
  const m = json.materials?.[i] || {};
  const pbr = m.pbrMetallicRoughness || {};
  const sila = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
  const e = m.emissiveFactor;
  return {
    nazwa: String(m.name || 'bez-nazwy').replace(/\.\d+$/, ''),
    barwa: (pbr.baseColorFactor || [0.5, 0.5, 0.5]).slice(0, 3),
    metal: pbr.metallicFactor ?? 1,
    szorstkosc: pbr.roughnessFactor ?? 1,
    emisja: e && (e[0] + e[1] + e[2]) > 0 ? { barwa: e.slice(0, 3), sila } : null
  };
}

// ------------------------------------------------------------------------------------------------ naklejki

/**
 * Naklejki eksportu (prymitywy z materiałem `naklejka*`, tekstura barwy z alfą): pozycje w układzie świata glTF, uv
 * (v = 0 — górny wiersz obrazu) i maska alfy obrazu (wiersz 0 = góra). Obraz, którego dekoder nie czyta — pominięta.
 * @returns {{ obiekt: string, material: string, pos: Float64Array, uv: Float32Array, maska: { szer: number, wys: number, alfa: Uint8Array } }[]}
 */
export function naklejkiSceny(glb, { log = () => {} } = {}) {
  const { json, bin } = glb;
  const materialy = (json.materials || []).map((m) => String(m.name || '').replace(/\.\d+$/, ''));
  const maski = new Map();
  const maskaMaterialu = (mi) => {
    if (maski.has(mi)) return maski.get(mi);
    let maska = null;
    try {
      const tex = json.materials[mi]?.pbrMetallicRoughness?.baseColorTexture?.index;
      const img = tex !== undefined ? json.images?.[json.textures[tex].source] : null;
      if (img && img.bufferView !== undefined) {
        const bv = json.bufferViews[img.bufferView];
        const png = decodePng(Buffer.from(bin.buffer, bin.byteOffset + (bv.byteOffset || 0), bv.byteLength));
        const alfa = new Uint8Array(png.width * png.height);
        for (let i = 0; i < alfa.length; i++) alfa[i] = png.data[i * 4 + 3];
        maska = { szer: png.width, wys: png.height, alfa };
      }
    } catch (e) { log(`  naklejka ${materialy[mi]}: obraz nieczytelny (${e?.message || e}) — pominięta`); }
    maski.set(mi, maska);
    return maska;
  };
  const out = [];
  const odwiedz = (ni, rodzic, nazwaRodzica) => {
    const n = json.nodes[ni];
    const m = razy(rodzic, macierzWezla(n));
    const wlasna = String(n.name || '');
    const nazwa = /^[a-z]+__/.test(wlasna) ? wlasna : (nazwaRodzica || wlasna);
    if (n.mesh !== undefined) {
      for (const p of json.meshes[n.mesh].primitives) {
        const mi = p.material ?? -1;
        if (mi < 0 || !POMIN_MATERIAL(materialy[mi]) || p.attributes.TEXCOORD_0 === undefined) continue;
        // etykiety kontenerów i pokryw ładowni: ładunek gra chowa na pustym przebiegu (aCargo) — napis wisiałby w powietrzu
        if (OBIEKT_LADUNKU.test(nazwa)) continue;
        const maska = maskaMaterialu(mi);
        if (!maska) continue;
        const pos = akcesor(glb, p.attributes.POSITION), uv = akcesor(glb, p.attributes.TEXCOORD_0);
        const W = new Float64Array(pos.length);
        for (let i = 0; i < pos.length; i += 3) {
          const x = pos[i], y = pos[i + 1], z = pos[i + 2];
          W[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
          W[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
          W[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
        }
        out.push({ obiekt: nazwa, material: materialy[mi], pos: W, uv, maska });
      }
    }
    for (const c of n.children || []) odwiedz(c, m, nazwa);
  };
  const jedn = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of json.scenes[json.scene || 0].nodes) odwiedz(r, jedn, '');
  return out;
}

/**
 * Naklejki → trójkąty farby (układ glTF, +Y w górę; wzór: dema/statki-3d/obraz/modelGlbDane.js `naklejkiNaCzesci`): maska
 * alfy uśredniona do komórek o boku `oczko` j., komórki zapalone łączone w prostokąty (ciągi w wierszu, przedłużane
 * w pionie), każdy prostokąt `nad` j. NAD powierzchnią płyt pod nim (mapa wysokości ze ścian zwróconych ku górze —
 * farba leży na podniesionych panelach i w kieszeniach). Komórka bez płyty pod spodem albo pod nawisem — pusta.
 * @param {object[]} naklejki   wynik naklejkiSceny (po układzie źródła)
 * @param {Float32Array} T      trójkąty modelu (9 liczb), `nT` — ich liczba
 * @returns {{ pos: Float32Array, nor: Float32Array, idx: Uint32Array, raport: object }}
 */
export function geometriaNaklejek(naklejki, T, nT, { oczko = NAKLEJKI.oczkoLod0, nad = NAKLEJKI.nad } = {}) {
  const raport = { naklejki: 0, pominiete: [], prostokaty: 0, trojkaty: 0, komorki: 0, bezPlyty: 0 };
  const P = [], I = [];
  const pomin = (n, powod) => { if (raport.pominiete.length < 40) raport.pominiete.push(`${n.obiekt}: ${powod}`); };
  for (const n of naklejki || []) {
    const pos = n.pos, uv = n.uv, nW = pos.length / 3;
    if (!n.maska || nW < 3 || uv.length < nW * 2) { pomin(n, 'brak maski, pozycji albo uv'); continue; }
    // odwzorowanie afiniczne uv → pozycja z trzech wierzchołków o największym polu w uv
    let i1 = -1, i2 = -1, detNaj = 0;
    for (let a = 1; a < nW; a++) for (let b = a + 1; b < nW; b++) {
      const det = (uv[a * 2] - uv[0]) * (uv[b * 2 + 1] - uv[1]) - (uv[b * 2] - uv[0]) * (uv[a * 2 + 1] - uv[1]);
      if (Math.abs(det) > Math.abs(detNaj)) { detNaj = det; i1 = a; i2 = b; }
    }
    if (!(Math.abs(detNaj) > 1e-9)) { pomin(n, 'zdegenerowane uv'); continue; }
    const du1 = uv[i1 * 2] - uv[0], dv1 = uv[i1 * 2 + 1] - uv[1], du2 = uv[i2 * 2] - uv[0], dv2 = uv[i2 * 2 + 1] - uv[1];
    const A = [0, 0, 0], B = [0, 0, 0], P0 = [0, 0, 0];
    for (let d = 0; d < 3; d++) {
      const p1 = pos[i1 * 3 + d] - pos[d], p2 = pos[i2 * 3 + d] - pos[d];
      A[d] = (p1 * dv2 - p2 * dv1) / detNaj;
      B[d] = (p2 * du1 - p1 * du2) / detNaj;
      P0[d] = pos[d] - uv[0] * A[d] - uv[1] * B[d];
    }
    // poziomo: X i Z (glTF), w górę: Y
    const dlA = Math.hypot(A[0], A[2]), dlB = Math.hypot(B[0], B[2]);
    if (!(dlA > 1e-6 && dlB > 1e-6)) { pomin(n, 'naklejka pionowa albo zerowa'); continue; }
    const { szer: W, wys: H, alfa } = n.maska;
    const nx = Math.max(1, Math.min(W, Math.round(dlA / oczko))), ny = Math.max(1, Math.min(H, Math.round(dlB / oczko)));
    const kom = new Uint8Array(nx * ny);
    let zapalone = 0;
    for (let cy = 0; cy < ny; cy++) {
      const y0 = Math.floor((cy * H) / ny), y1 = Math.max(y0 + 1, Math.floor(((cy + 1) * H) / ny));
      for (let cx = 0; cx < nx; cx++) {
        const x0 = Math.floor((cx * W) / nx), x1 = Math.max(x0 + 1, Math.floor(((cx + 1) * W) / nx));
        let sm = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sm += alfa[y * W + x];
        if (sm >= 127.5 * (x1 - x0) * (y1 - y0)) { kom[cy * nx + cx] = 1; zapalone++; }
      }
    }
    if (!zapalone) { pomin(n, 'pusta maska'); continue; }
    // mapa wysokości płyt pod naklejką: najwyższa ściana zwrócona ku górze, nie wyżej niż naklejka + nawis
    let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity, by1 = -Infinity;
    for (let i = 0; i < nW; i++) {
      bx0 = Math.min(bx0, pos[i * 3]); bx1 = Math.max(bx1, pos[i * 3]);
      bz0 = Math.min(bz0, pos[i * 3 + 2]); bz1 = Math.max(bz1, pos[i * 3 + 2]);
      by1 = Math.max(by1, pos[i * 3 + 1]);
    }
    const kr = NAKLEJKI.mapa, mx = Math.ceil((bx1 - bx0) / kr) + 1, mz = Math.ceil((bz1 - bz0) / kr) + 1;
    const mapa = new Float32Array(mx * mz).fill(-Infinity);
    const sufit = by1 + NAKLEJKI.nawis;
    for (let t = 0; t < nT; t++) {
      const o = t * 9;
      const ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3], by = T[o + 4], bz = T[o + 5], cx = T[o + 6], cy = T[o + 7], cz = T[o + 8];
      if (Math.max(ax, bx, cx) < bx0 || Math.min(ax, bx, cx) > bx1 || Math.max(az, bz, cz) < bz0 || Math.min(az, bz, cz) > bz1) continue;
      // normalna ku górze (Y): składowa y iloczynu wektorowego
      const ny2 = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      const pole = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      if (!(ny2 > 1e-9) || Math.abs(pole) < 1e-12) continue;
      const gx0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - bx0) / kr)), gx1 = Math.min(mx - 1, Math.ceil((Math.max(ax, bx, cx) - bx0) / kr));
      const gz0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - bz0) / kr)), gz1 = Math.min(mz - 1, Math.ceil((Math.max(az, bz, cz) - bz0) / kr));
      const inv = 1 / pole;
      for (let gz = gz0; gz <= gz1; gz++) {
        const z = bz0 + (gz + 0.5) * kr;
        for (let gx = gx0; gx <= gx1; gx++) {
          const x = bx0 + (gx + 0.5) * kr;
          const l1 = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) * inv;
          const l2 = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) * inv;
          const l0 = 1 - l1 - l2;
          if (l0 < -1e-4 || l1 < -1e-4 || l2 < -1e-4) continue;
          const y = l0 * ay + l1 * by + l2 * cy;
          if (y > sufit) continue;
          const mi = gz * mx + gx;
          if (y > mapa[mi]) mapa[mi] = y;
        }
      }
    }
    const BRAK = -2147483648;
    const wys = new Int32Array(nx * ny);
    for (let cy = 0; cy < ny; cy++) for (let cx = 0; cx < nx; cx++) {
      const m = cy * nx + cx;
      if (!kom[m]) { wys[m] = BRAK; continue; }
      const u = (cx + 0.5) / nx, v = (cy + 0.5) / ny;
      const x = P0[0] + u * A[0] + v * B[0], z = P0[2] + u * A[2] + v * B[2];
      const gx = Math.floor((x - bx0) / kr), gz = Math.floor((z - bz0) / kr);
      const h = gx >= 0 && gz >= 0 && gx < mx && gz < mz ? mapa[gz * mx + gx] : -Infinity;
      if (!(h > -Infinity)) { wys[m] = BRAK; raport.bezPlyty++; continue; }
      wys[m] = Math.round((h + nad) / NAKLEJKI.kwant);
      raport.komorki++;
    }
    const prostokat = (c0, c1, r0, r1, hq) => {
      const y = hq * NAKLEJKI.kwant, v0 = P.length / 3;
      const rog = (cu, cv) => { const u = cu / nx, v = cv / ny; P.push(P0[0] + u * A[0] + v * B[0], y, P0[2] + u * A[2] + v * B[2]); };
      rog(c0, r0); rog(c1, r0); rog(c1, r1); rog(c0, r1);
      // obieg tak, żeby normalna szła ku górze (+Y)
      const q = v0 * 3;
      const ny3 = (P[q + 5] - P[q + 2]) * (P[q + 6] - P[q]) - (P[q + 3] - P[q]) * (P[q + 8] - P[q + 2]);
      if (ny3 >= 0) I.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3); else I.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
      raport.prostokaty++;
    };
    let otwarte = new Map();
    for (let cy = 0; cy <= ny; cy++) {
      const teraz = new Map();
      if (cy < ny) {
        for (let cx = 0; cx < nx;) {
          const hq = wys[cy * nx + cx];
          if (hq === BRAK) { cx++; continue; }
          let c1 = cx + 1;
          while (c1 < nx && wys[cy * nx + c1] === hq) c1++;
          const klucz = `${cx}|${c1}|${hq}`;
          teraz.set(klucz, otwarte.has(klucz) ? otwarte.get(klucz) : cy);
          cx = c1;
        }
      }
      for (const [klucz, r0] of otwarte) {
        if (teraz.has(klucz)) continue;
        const [c0, c1, hq] = klucz.split('|').map(Number);
        prostokat(c0, c1, r0, cy, hq);
      }
      otwarte = teraz;
    }
    raport.naklejki++;
  }
  const nV = P.length / 3;
  const nor = new Float32Array(nV * 3);
  for (let i = 0; i < nV; i++) nor[i * 3 + 1] = 1;
  raport.trojkaty = I.length / 3;
  return { pos: Float32Array.from(P), nor, idx: Uint32Array.from(I), raport };
}

/** Układ źródła → układ gry na trójkątach sceny (w miejscu); `uklad` null — bez zmian. Wspólne dla plików i rzutu sprite'a. */
function zastosujUklad(obiekty, uklad) {
  if (!uklad) return;
  const s = Number(uklad.skala) > 0 ? Number(uklad.skala) : 1, dx = Number(uklad.dx) || 0, dy = Number(uklad.dy) || 0;
  for (const o of obiekty.values()) {
    const t = o.tri;
    for (let i = 0; i < t.length; i += 3) { t[i] = t[i] * s + dx; t[i + 1] *= s; t[i + 2] = t[i + 2] * s - dy; }
  }
}

/** Plik eksportu (Buffer) → { poziomy: [{ glb: Buffer, raport }] (LOD0…), raport }. */
export async function konwertuj(buf, { budzety, kierunki = 96, kierunkiAo = 128, aoPiksel = 1 / 2800, nazwa = 'okręt', log = () => {}, zamekBrzegow = false, pelny = false, uklad = null, bezMaterialow = [], naklejki = true, tonObcy = null, indeksAoKom = 0, indeksAoWzm = AO_WZMOCNIENIE_GRY, indeksAoWidok = true, aoObce = null } = {}) {
  await MeshoptSimplifier.ready;
  await MeshoptEncoder.ready;
  const t0 = Date.now();
  const glb = czytajGlb(buf);
  const { obiekty, pominiete } = trojkatySceny(glb, { bezMaterialow });
  // 1b. układ źródła → układ gry (wpis MODELE `uklad`: eksport w innej skali albo z innym początkiem niż środek płótna
  // sprite'a kadłuba). W osiach okrętu: x' = skala · x + dx (dziób), y' = skala · y + dy (lewa burta), z' = skala · z
  // (oś dysz MAIN zostaje na z = 0); glTF: X = x, Y = z, Z = −y.
  zastosujUklad(obiekty, uklad);
  // 1c. naklejki (napisy, godła): osobno od trójkątów modelu — nie biorą udziału w widoczności ani odchudzaniu, do
  // poziomów wchodzą jako geometria farby (krok 5b)
  const nakl = naklejki ? naklejkiSceny(glb, { log }) : [];
  if (uklad && nakl.length) {
    const sk = Number(uklad.skala) > 0 ? Number(uklad.skala) : 1, dx = Number(uklad.dx) || 0, dy = Number(uklad.dy) || 0;
    for (const n of nakl) for (let i = 0; i < n.pos.length; i += 3) { n.pos[i] = n.pos[i] * sk + dx; n.pos[i + 1] *= sk; n.pos[i + 2] = n.pos[i + 2] * sk - dy; }
  }
  // 2. orientacja per obiekt
  let T = [], M = [], X = [], wejscie = 0, odwrocone = 0, powielone = 0;
  for (const [nazwaObiektu, o] of obiekty) {
    wejscie += o.mat.length;
    if (OBIEKT_LADUNKU.test(nazwaObiektu)) for (let i = 0; i < o.mat.length; i++) if (o.mat[i] >= 0) o.mat[i] |= LADUNEK;
    const r = orientuj(Float32Array.from(o.tri), o.mat, o.ton);
    odwrocone += r.odwrocone; powielone += r.powielone;
    T.push(r.T); M.push(r.M); X.push(r.X);
  }
  const nT = M.reduce((s, m) => s + m.length, 0);
  const TT = new Float32Array(nT * 9), MM = new Int16Array(nT), TON = new Float32Array(nT);
  { let o = 0; for (let i = 0; i < T.length; i++) { TT.set(T[i], o * 9); MM.set(M[i], o); TON.set(X[i], o); o += M[i].length; } }
  T = null; M = null; X = null;
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nT * 3; i++) for (let k = 0; k < 3; k++) { const v = TT[i * 3 + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
  const rozpietosc = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  log(`  obiekty ${obiekty.size}, trójkąty ${wejscie} (bez wież ${pominiete.trojkatyObiektow}, naklejek ${pominiete.trojkatyMaterialow}); po orientacji ${nT} (odwr. ${odwrocone}, kopie tyłem ${powielone}) — ${Date.now() - t0} ms`);
  // 3. widoczność
  const h = rozpietosc / 1400;
  const vis = kierunki > 0 ? widoczne(TT, nT, kierunkiSfery(kierunki), h) : new Uint8Array(nT).fill(1);
  let nVis = 0;
  for (let t = 0; t < nT; t++) nVis += vis[t];
  log(`  widoczne ${nVis} z ${nT} (piksel ${h.toFixed(3)} j., kierunki ${kierunki}) — ${Date.now() - t0} ms`);
  // 4. per materiał: spawanie, odchudzenie
  // AGENT: próby 2026-12-03 (sesja „wpięcie modeli TN”) — ściany otwarte odchudzane jedną stroną (osobna grupa albo w
  // grupie z bryłami, kopia tyłem po odchudzeniu) i zamek brzegów dawały GORSZY LOD0 niż ta droga (płyty kurczą się albo
  // błąd rośnie do 20 j.); kropkowane rysy wzdłuż krawędzi bierze odchudzenie drobnych detali, pełna geometria ich nie ma.
  const grupy = new Map();
  for (let t = 0; t < nT; t++) {
    if (!vis[t]) continue;
    let g = grupy.get(MM[t]);
    if (!g) { g = []; grupy.set(MM[t], g); }
    g.push(t);
  }
  const siatki = [];
  let doOdchudzenia = 0, stale = 0;
  for (const [mat, lista] of grupy) {
    const Tm = new Float32Array(lista.length * 9);
    const tonT = new Float32Array(lista.length);
    lista.forEach((t, i) => { Tm.set(TT.subarray(t * 9, t * 9 + 9), i * 9); tonT[i] = TON[t]; });
    const s = spawaj(Tm, lista.length);
    const opis = opisMaterialu(glb.json, mat >= 0 ? mat & (LADUNEK - 1) : mat);
    if (mat >= 0 && (mat & LADUNEK)) opis.nazwa += PRZYROSTEK_LADUNKU;
    const bez = MAT_BEZ_ODCHUDZANIA.test(opis.nazwa);
    // `tonObcy` — ton z innego pliku (poziom z brył bez COLOR_0 bierze ton paneli pełnego modelu: najbliższa ściana)
    siatki.push({ mat, opis, idx: s.idx, pos: Float32Array.from(s.pos), bez, tony: tonObcy || indeksTonu(Tm, tonT, lista.length) });
    if (bez) stale += lista.length; else doOdchudzenia += lista.length;
  }
  // 4b–5. poziomy szczegółów: każdy z pełnego zestawu widocznych trójkątów (nie z poprzedniego poziomu) — LOD0 bez
  // odchudzania świateł, LOD1+ odchudza też światła (lampy i okna z daleka mają kilka pikseli)
  // napisy LOD0 mieszczą się w budżecie poziomu: odchudzanie dostaje budżet pomniejszony o ich trójkąty
  let nakLod0 = null, nakSkala = 1;
  if (nakl.length) {
    const limit = NAKLEJKI.udzialBudzetu * budzety[0];
    for (let proba = 0; proba < 5; proba++, nakSkala *= 2) {
      nakLod0 = geometriaNaklejek(nakl, TT, nT, { oczko: NAKLEJKI.oczkoLod0 * nakSkala });
      if (nakLod0.idx.length / 3 <= limit) break;
    }
  }
  const trNak0 = nakLod0 ? nakLod0.idx.length / 3 : 0;
  const poziomy = budzety.map((budzet, lod) => poziom(siatki, { budzet: lod === 0 ? Math.max(1, budzet - trNak0) : budzet, lod, rozpietosc, stale, doOdchudzenia, nazwa, log, t0, zamekBrzegow }));
  // PEŁNY (2026-12-03, opcja grafiki „Geometria okrętów: Wysoka”): cała widoczna geometria bez odchudzania — z bliska
  // zamiast LOD0 (odchudzenie drobnych detali do budżetu LOD0 zostawia kropkowane rysy wzdłuż krawędzi)
  if (pelny) poziomy.push(poziom(siatki, { budzet: Infinity, lod: 0, plik: 'pelny', rozpietosc, stale, doOdchudzenia, nazwa, log, t0, zamekBrzegow }));
  // 5b. NAKLEJKI → geometria farby w LOD0 i w pliku pełnym (LOD1 / LOD2 bez napisów): ponad budżetem poziomu, bez
  // odchudzania; ton 0, AO jak reszta (krok 6)
  if (nakl.length) {
    for (const p of poziomy) {
      if (p.raport.lod !== 0) continue;
      const g = p.raport.przyrostek === '_pelny' ? geometriaNaklejek(nakl, TT, nT, { oczko: NAKLEJKI.oczkoPelny * nakSkala }) : nakLod0;
      if (!g.idx.length) continue;
      const nV = g.pos.length / 3, K = new Uint8Array(nV * 4);
      for (let v = 0; v < nV; v++) { K[v * 4] = 128; K[v * 4 + 1] = 255; K[v * 4 + 3] = 255; }
      p.prymitywy.push({ material: { nazwa: NAKLEJKI.material, barwa: NAKLEJKI.barwa, metal: NAKLEJKI.metal, szorstkosc: NAKLEJKI.szorstkosc, emisja: null }, pos: g.pos, nor: g.nor, idx: g.idx, kol: K });
      p.raport.trojkaty += g.idx.length / 3;
      if (p.raport.budzet !== null) p.raport.budzet += g.idx.length / 3;   // budżet poziomu z tabeli (odchudzanie miało pomniejszony)
      p.raport.wierzcholki += nV;
      p.raport.materialy.push({ nazwa: NAKLEJKI.material, trojkaty: g.idx.length / 3 });
      p.raport.naklejki = g.raport;
      log(`  naklejki${p.raport.przyrostek || ' LOD0'}: ${g.raport.naklejki} z ${nakl.length}, ${g.raport.prostokaty} prostokątów (${g.idx.length / 3} trójkątów), komórki bez płyty ${g.raport.bezPlyty}${g.raport.pominiete.length ? `, pominięte: ${g.raport.pominiete.join('; ')}` : ''}`);
    }
  }
  // 6. AO wierzchołków wszystkich poziomów (pozycja i normalna wyniku) z PEŁNEJ siatki widocznej — wszystkie materiały
  // zasłaniają wszystkie; jeden przebieg kierunków dla wszystkich poziomów. AO wierzchołka = średnia próbki w wierzchołku
  // i próbek w jego trójkątach (AO_W_GLAB drogi do środka trójkąta): na dużych trójkątach odchudzonych poziomów sam
  // wierzchołek w zakamarku rozmazywał ciemny klin na całą płytę. Odsunięcie próbek ≥ błąd odchudzenia poziomu
  // (odchudzona płyta leży pod prawdziwą — inaczej czarna).
  const hAo = Math.min(rozpietosc * aoPiksel, AO_PIKSEL_MAX);
  let aoObceRaport = null;
  if (kierunkiAo > 0) {
    const Tv = new Float32Array(nVis * 9);
    for (let t = 0, i = 0; t < nT; t++) if (vis[t]) Tv.set(TT.subarray(t * 9, t * 9 + 9), (i++) * 9);
    let nP = 0;
    for (const p of poziomy) for (const pr of p.prymitywy) nP += pr.pos.length / 3 + pr.idx.length;
    const P = new Float32Array(nP * 3), N = new Float32Array(nP * 3), wl = new Uint32Array(nP), od = new Float32Array(nP);
    let o = 0, nW = 0;
    for (const p of poziomy) {
      const odsun = Math.max(2 * hAo, p.raport.bladOdchudzania || 0);
      const o0 = o;
      for (const pr of p.prymitywy) {
        const n = pr.pos.length / 3, I = pr.idx;
        for (let v = 0; v < n; v++) {
          for (let k = 0; k < 3; k++) { P[o * 3 + k] = pr.pos[v * 3 + k]; N[o * 3 + k] = pr.nor[v * 3 + k]; }
          wl[o++] = nW + v;
        }
        for (let c = 0; c < I.length; c++) {
          const v = I[c], t0 = c - (c % 3);
          for (let k = 0; k < 3; k++) {
            const sr = (pr.pos[I[t0] * 3 + k] + pr.pos[I[t0 + 1] * 3 + k] + pr.pos[I[t0 + 2] * 3 + k]) / 3;
            P[o * 3 + k] = pr.pos[v * 3 + k] + (sr - pr.pos[v * 3 + k]) * AO_W_GLAB;
            N[o * 3 + k] = pr.nor[v * 3 + k];
          }
          wl[o++] = nW + v;
        }
        nW += n;
      }
      od.fill(odsun, o0, o);
    }
    const aoP = aoPunktow(Tv, nVis, P, N, kierunkiSfery(kierunkiAo), hAo, { przesunP: od });
    // `aoObce` ({ indeks: indeksAo pełnego modelu, promien [j.], brud }) — poziom z brył: AO próbki = AO pełnego modelu
    // uśrednione w kuli wokół niej (normalna zgodna; `brud` — AO o średnim brudzie zagłębień); bez powierzchni pełnego
    // modelu w kuli — AO własne (wyżej)
    if (aoObce) {
      let z = 0;
      for (let k = 0; k < nP; k++) {
        const a = aoObce.indeks.srednia(P[k * 3], P[k * 3 + 1], P[k * 3 + 2], N[k * 3], N[k * 3 + 1], N[k * 3 + 2], aoObce.promien, aoObce.brud === true);
        if (Number.isFinite(a)) { aoP[k] = a; z++; }
      }
      log(`  AO z pełnego modelu (kula ${aoObce.promien} j.${aoObce.brud ? ', brud zagłębień' : ''}): ${z} z ${nP} próbek`);
      aoObceRaport = { promien: aoObce.promien, brud: aoObce.brud === true, probki: nP, zPelnego: z };
    }
    const suma = new Float32Array(nW), licz = new Uint16Array(nW);
    for (let k = 0; k < nP; k++) { suma[wl[k]] += aoP[k]; licz[wl[k]]++; }
    o = 0;
    for (const p of poziomy) {
      for (const pr of p.prymitywy) {
        const n = pr.pos.length / 3;
        let m = 0;
        for (let v = 0; v < n; v++) {
          const a = suma[o + v] / Math.max(1, licz[o + v]);
          pr.kol[v * 4 + 1] = Math.round(Math.min(1, Math.max(0, a)) * 255);
          m += a;
        }
        pr.aoSrednio = m / Math.max(1, n);
        o += n;
      }
    }
    const lod0 = poziomy[0].prymitywy.map((pr) => `${pr.material.nazwa} ${pr.aoSrednio.toFixed(2)}`).join(', ');
    log(`  AO ${nW} wierzchołków poziomów (${nP} próbek, piksel ${hAo.toFixed(3)} j., kierunki ${kierunkiAo}); LOD0 średnio (obie strony płyt otwartych — tył w grze niewidoczny): ${lod0} — ${Date.now() - t0} ms`);
  }
  // indeks AO pełnego modelu (pliku `_pelny`, bez niego LOD0) dla poziomów z brył (`aoZPelnego` wpisu MODELE)
  let aoIndeks = null;
  if (indeksAoKom > 0 && kierunkiAo > 0) {
    const zr = poziomy[pelny ? poziomy.length - 1 : 0].prymitywy;
    aoIndeks = indeksAo(zr, indeksAoKom, { wzmocnienie: indeksAoWzm, widok: indeksAoWidok ? widokGry(zr, h) : null });
    log(`  indeks AO pełnego modelu (${aoIndeks.trojkaty} trójkątów${indeksAoWidok ? ', waga widoku kamery gry' : ''}) — ${Date.now() - t0} ms`);
  }
  for (const p of poziomy) {
    p.glb = zapiszGlb(p.prymitywy, { nazwa: `${nazwa}${p.raport.przyrostek}`, extras: { zrodlo: nazwa, lod: p.raport.lod, ...(p.raport.przyrostek === '_pelny' ? { poziom: 'pelny' } : {}), trojkaty: p.raport.trojkaty, wierzcholki: p.raport.wierzcholki } });
    p.raport.bajty = p.glb.length;
    if (p.prymitywy[0]?.aoSrednio !== undefined) p.raport.aoSrednio = Object.fromEntries(p.prymitywy.map((pr) => [pr.material.nazwa, +pr.aoSrednio.toFixed(3)]));
    delete p.prymitywy;
  }
  const raport = {
    zrodloTrojkaty: wejscie, bezWiez: pominiete.trojkatyObiektow, bezNaklejek: pominiete.trojkatyMaterialow,
    poOrientacji: nT, widoczne: nVis, budzety, aoPiksel: +hAo.toFixed(4), kierunkiAo,
    barwyWierzcholkow: 'COLOR_0 (bajty): R = ton panelu × 0,5 + 0,5, G = AO (niebo widziane z wierzchołka)',
    pudlo: { min: mn.map((v) => +v.toFixed(2)), max: mx.map((v) => +v.toFixed(2)) },
    poziomy: poziomy.map((p) => p.raport),
    ...(aoObceRaport ? { aoZPelnego: aoObceRaport } : {}),
    pominieteObiekty: pominiete.obiekty,
    czasMs: Date.now() - t0
  };
  // indeks tonu ścian widocznych całego modelu (leniwie) — dla poziomów z własnych plików bez COLOR_0 (`zrodlaLod`)
  const tonModelu = () => {
    const Tv = new Float32Array(nVis * 9), tv = new Float32Array(nVis);
    for (let t = 0, i = 0; t < nT; t++) if (vis[t]) { Tv.set(TT.subarray(t * 9, t * 9 + 9), i * 9); tv[i++] = TON[t]; }
    return indeksTonu(Tv, tv, nVis);
  };
  return { poziomy, raport, tonModelu, aoIndeks };
}

// ------------------------------------------------------------------------------------------------ ton paneli

/**
 * Indeks tonu ścian źródła (siatka kubełków środków trójkątów): T — 9 liczb na trójkąt, ton — wartość na trójkąt.
 * `zapytaj(cx, cy, cz, nx, ny, nz)` → ton najbliższej ściany o zgodnej normalnej (kara za kąt), 0 bez ścian.
 */
export function indeksTonu(T, ton, nT) {
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const C = new Float32Array(nT * 3), Nf = new Float32Array(nT * 3);
  let sumaKrawedzi = 0;
  for (let t = 0; t < nT; t++) {
    const o = t * 9;
    for (let k = 0; k < 3; k++) {
      const c = (T[o + k] + T[o + 3 + k] + T[o + 6 + k]) / 3;
      C[t * 3 + k] = c;
      if (c < mn[k]) mn[k] = c; if (c > mx[k]) mx[k] = c;
    }
    const ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2];
    const vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    Nf[t * 3] = nx / l; Nf[t * 3 + 1] = ny / l; Nf[t * 3 + 2] = nz / l;
    sumaKrawedzi += Math.hypot(ux, uy, uz);
  }
  // kubełek ~2 × średnia krawędź (najwyżej ~2 mln kubełków)
  let kom = Math.max(0.05, 2 * sumaKrawedzi / Math.max(1, nT));
  const rozm = (k) => Math.max(1, Math.ceil((mx[k] - mn[k]) / kom) + 1);
  while (rozm(0) * rozm(1) * rozm(2) > 2e6) kom *= 1.25;
  const D = [rozm(0), rozm(1), rozm(2)];
  const kub = (k, v) => Math.min(D[k] - 1, Math.max(0, Math.floor((v - mn[k]) / kom)));
  const klucz = new Map();
  for (let t = 0; t < nT; t++) {
    const key = kub(0, C[t * 3]) + D[0] * (kub(1, C[t * 3 + 1]) + D[1] * kub(2, C[t * 3 + 2]));
    let l = klucz.get(key);
    if (!l) { l = []; klucz.set(key, l); }
    l.push(t);
  }
  const zapytaj = (cx, cy, cz, nx, ny, nz) => {
    const bx = kub(0, cx), by = kub(1, cy), bz = kub(2, cz);
    let best = -1, bestS = Infinity;
    for (let R = 1; R <= 4; R++) {
      for (let z = bz - R; z <= bz + R; z++) {
        if (z < 0 || z >= D[2]) continue;
        for (let y = by - R; y <= by + R; y++) {
          if (y < 0 || y >= D[1]) continue;
          for (let x = bx - R; x <= bx + R; x++) {
            if (x < 0 || x >= D[0]) continue;
            // tylko nowa powłoka pierścienia R (wnętrze sprawdzone przy R − 1)
            if (R > 1 && Math.abs(x - bx) < R && Math.abs(y - by) < R && Math.abs(z - bz) < R) continue;
            const l = klucz.get(x + D[0] * (y + D[1] * z));
            if (!l) continue;
            for (const t of l) {
              const dx = C[t * 3] - cx, dy = C[t * 3 + 1] - cy, dz = C[t * 3 + 2] - cz;
              const cos = Nf[t * 3] * nx + Nf[t * 3 + 1] * ny + Nf[t * 3 + 2] * nz;
              const s = dx * dx + dy * dy + dz * dz + (1 - cos) * kom * kom * 8;
              if (s < bestS) { bestS = s; best = t; }
            }
          }
        }
      }
      if (best >= 0 && bestS < (R * kom) ** 2) break;
    }
    return best >= 0 ? ton[best] : 0;
  };
  return { zapytaj, kom };
}

/** Jeden poziom szczegółów: odchudzenie do budżetu (błąd bezwzględny rośnie, aż suma ≤ budżet), ton trójkątów, normalne (GLB — konwertuj, po AO). */
function poziom(siatki, { budzet, lod, plik = null, rozpietosc, stale, doOdchudzenia, nazwa, log, t0, zamekBrzegow = false }) {
  const przyrostek = plik ? `_${plik}` : lod ? `_lod${lod}` : '';
  const wszystkie = lod > 0;
  const staleL = wszystkie ? 0 : stale;
  const doOdchL = wszystkie ? stale + doOdchudzenia : doOdchudzenia;
  const cel = Math.max(0, budzet - staleL);
  let blad = rozpietosc * (lod === 0 ? 0.0008 : lod === 1 ? 0.002 : 0.006), wynik = null, suma = 0;
  for (let proba = 0; proba < 14; proba++) {
    wynik = [];
    suma = staleL;
    for (const s of siatki) {
      const bez = s.bez && !wszystkie;
      if (bez || doOdchL <= cel) { wynik.push({ ...s, idxW: s.idx }); if (!bez) suma += s.idx.length / 3; continue; }
      const docel = Math.max(3, Math.floor((s.idx.length / 3) * (cel / doOdchL)) * 3);
      // ZAMEK BRZEGÓW: siatka materiału jest odchudzana osobno, a jej brzegi to styki z innymi materiałami i z innymi
      // bryłami — bez blokady wierzchołki brzegu sąsiadów zjeżdżają różnie i na styku zostaje szczelina (przy pochylonej
      // kamerze kropkowane rysy wzdłuż krawędzi ścian: widać przez nie wnętrze i tło)
      // (A/B, domyślnie bez zamka: w grze nie poprawił kropkowanych rys, a dławi odchudzanie — LOD1 flagowca potrzebował
      // błędu 32 j. zamiast ~3)
      const zamek = zamekBrzegow === true || (zamekBrzegow === 'lod0' && lod === 0);
      const flagi = zamek ? ['ErrorAbsolute', 'Prune', 'LockBorder'] : ['ErrorAbsolute', 'Prune'];
      const [idxW] = MeshoptSimplifier.simplify(s.idx, s.pos, 3, docel, blad, flagi);
      wynik.push({ ...s, idxW });
      suma += idxW.length / 3;
    }
    if (suma <= budzet * 1.04) break;
    blad *= 1.6;
  }
  log(`  ${plik ? plik.toUpperCase() : `LOD${lod}`}: ${Number.isFinite(budzet) ? `odchudzone do ${suma} (budżet ${budzet}, błąd ${blad.toFixed(2)} j.)` : `bez odchudzania, ${suma}`} — ${Date.now() - t0} ms`);
  const prymitywy = [];
  let trojkaty = 0, wierzcholki = 0;
  for (const s of wynik.slice().sort((a, b) => a.opis.nazwa.localeCompare(b.opis.nazwa))) {
    if (!s.idxW.length) continue;
    // ton trójkąta wyniku: najbliższa ściana źródła o zgodnej normalnej (środek trójkąta)
    const nTw = s.idxW.length / 3;
    const tonT = new Float32Array(nTw);
    for (let t = 0; t < nTw; t++) {
      const a = s.idxW[t * 3] * 3, b = s.idxW[t * 3 + 1] * 3, c = s.idxW[t * 3 + 2] * 3, Q = s.pos;
      const ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2];
      const vx = Q[c] - Q[a], vy = Q[c + 1] - Q[a + 1], vz = Q[c + 2] - Q[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      tonT[t] = s.tony.zapytaj((Q[a] + Q[b] + Q[c]) / 3, (Q[a + 1] + Q[b + 1] + Q[c + 1]) / 3, (Q[a + 2] + Q[b + 2] + Q[c + 2]) / 3, nx / l, ny / l, nz / l);
    }
    const n = normalneZalamania(s.idxW, s.pos, KAT_ZALAMANIA, tonT);
    const idx = Uint32Array.from(n.idx);
    const [remap, nU] = MeshoptEncoder.reorderMesh(idx, true, false);
    const P = new Float32Array(nU * 3), N = new Float32Array(nU * 3), K = new Uint8Array(nU * 4);
    for (let v = 0; v < remap.length; v++) {
      const r = remap[v];
      if (r === 0xffffffff || r >= nU) continue;
      P[r * 3] = n.pos[v * 3]; P[r * 3 + 1] = n.pos[v * 3 + 1]; P[r * 3 + 2] = n.pos[v * 3 + 2];
      N[r * 3] = n.nor[v * 3]; N[r * 3 + 1] = n.nor[v * 3 + 1]; N[r * 3 + 2] = n.nor[v * 3 + 2];
      K[r * 4] = Math.round(Math.min(1, Math.max(0, n.ton[v] * 0.5 + 0.5)) * 255);
      K[r * 4 + 1] = 255;                                  // AO — po poziomach (konwertuj, krok 6)
      K[r * 4 + 3] = 255;
    }
    prymitywy.push({ material: s.opis, pos: P, nor: N, idx, kol: K });
    trojkaty += idx.length / 3;
    wierzcholki += nU;
  }
  const raport = {
    lod, przyrostek, budzet: Number.isFinite(budzet) ? budzet : null, trojkaty, wierzcholki, bladOdchudzania: Number.isFinite(budzet) && doOdchL > cel ? +blad.toFixed(3) : 0, bajty: 0,
    materialy: prymitywy.map((p) => ({ nazwa: p.material.nazwa, trojkaty: p.idx.length / 3 }))
  };
  return { prymitywy, raport };
}

// ------------------------------------------------------------------------------------------------ sprite z rzutu

const lin2srgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

/**
 * Rzut z góry modelu (bez wież i naklejek, ściany zwrócone ku górze) → RGBA płótna sprite'a: barwa materiału eksportu
 * × światło (otoczenie + słońce z góry-dziobu-lewej burty), materiały świecące — barwą emisji. Nadpróbkowanie 2 × 2.
 * Układ obrazu jak sprite gry: dziób w prawo (+x), lewa burta u góry (y obrazu w dół = −Y modelu).
 */
export function rzutZGory(buf, { pxNaJ = 2, polX, polY, nad = 2, uklad = null, bezObiektow = null, bezMaterialow = [] } = {}) {
  const glb = czytajGlb(buf);
  const { obiekty } = trojkatySceny(glb, { bezObiektow, bezMaterialow });
  zastosujUklad(obiekty, uklad);
  const opisy = (glb.json.materials || []).map((_, i) => opisMaterialu(glb.json, i));
  const s = pxNaJ * nad, W = Math.round(2 * polX * s), H = Math.round(2 * polY * s);
  const zb = new Float32Array(W * H).fill(-Infinity);
  const rgb = new Float32Array(W * H * 3);
  const L = (() => { const v = [0.3, 0.86, -0.4]; const l = Math.hypot(...v); return v.map((x) => x / l); })(); // glTF
  for (const o of obiekty.values()) {
    const r = orientuj(Float32Array.from(o.tri), o.mat);
    const T = r.T, nT = r.M.length;
    for (let t = 0; t < nT; t++) {
      const k = t * 9;
      const ax = (T[k] + polX) * s, ay = (T[k + 2] + polY) * s, az = T[k + 1];
      const bx = (T[k + 3] + polX) * s, by = (T[k + 5] + polY) * s, bz = T[k + 4];
      const cx = (T[k + 6] + polX) * s, cy = (T[k + 8] + polY) * s, cz = T[k + 7];
      // normalna ściany (glTF); tylko ściany zwrócone ku górze (y > 0)
      const ux = T[k + 3] - T[k], uy = T[k + 4] - T[k + 1], uz = T[k + 5] - T[k + 2];
      const vx = T[k + 6] - T[k], vy = T[k + 7] - T[k + 1], vz = T[k + 8] - T[k + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz);
      if (!(nl > 1e-12)) continue;
      nx /= nl; ny /= nl; nz /= nl;
      if (ny <= 0.02) continue;
      const m = opisy[r.M[t]] || { barwa: [0.5, 0.5, 0.5] };
      const sw = 0.32 + 0.68 * Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      const col = m.emisja ? m.emisja.barwa.map((c) => Math.min(1, c * 0.9)) : m.barwa.map((c) => c * sw);
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      const inv = 1 / area;
      const ix0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), ix1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
      const iy0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), iy1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      for (let iy = iy0; iy <= iy1; iy++) {
        const py = iy + 0.5;
        for (let ix = ix0; ix <= ix1; ix++) {
          const px = ix + 0.5;
          const l0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * inv;
          const l1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * inv;
          const l2 = 1 - l0 - l1;
          if (l0 < 0 || l1 < 0 || l2 < 0) continue;
          const z = l0 * az + l1 * bz + l2 * cz, p = iy * W + ix;
          if (z <= zb[p]) continue;
          zb[p] = z;
          rgb[p * 3] = col[0]; rgb[p * 3 + 1] = col[1]; rgb[p * 3 + 2] = col[2];
        }
      }
    }
  }
  // zmniejszenie nad × nad → sRGB 8 bit, alfa = pokrycie
  const w = Math.round(W / nad), h = Math.round(H / nad);
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let dy = 0; dy < nad; dy++) for (let dx = 0; dx < nad; dx++) {
      const p = (y * nad + dy) * W + (x * nad + dx);
      if (zb[p] === -Infinity) continue;
      r += rgb[p * 3]; g += rgb[p * 3 + 1]; b += rgb[p * 3 + 2]; a++;
    }
    const o = (y * w + x) * 4;
    if (!a) continue;
    out[o] = Math.round(lin2srgb(r / a) * 255); out[o + 1] = Math.round(lin2srgb(g / a) * 255); out[o + 2] = Math.round(lin2srgb(b / a) * 255);
    out[o + 3] = Math.round((a / (nad * nad)) * 255);
  }
  return { w, h, rgba: out };
}

const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }

/** RGBA → PNG (Buffer). */
export async function zapiszPng(w, h, rgba) {
  const { deflateSync } = await import('node:zlib');
  const surowe = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { surowe[y * (w * 4 + 1)] = 0; rgba.copy(surowe, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const kawalek = (typ, dane) => {
    const b = Buffer.alloc(12 + dane.length);
    b.writeUInt32BE(dane.length, 0); b.write(typ, 4, 'ascii'); dane.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + dane.length)), 8 + dane.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), kawalek('IHDR', ihdr), kawalek('IDAT', deflateSync(surowe, { level: 9 })), kawalek('IEND', Buffer.alloc(0))]);
}

// ------------------------------------------------------------------------------------------------ CLI

/** Plik eksportu wpisu MODELE: `.tmp/blender/<zrodlo>/eksport/<zrodlo>.glb` albo `plikZrodla` (względem `.tmp/blender`). */
export function sciezkaZrodla(m, baza = path.join(KORZEN, '.tmp', 'blender')) {
  return m.plikZrodla ? path.join(baza, m.plikZrodla) : path.join(baza, m.zrodlo, 'eksport', `${m.zrodlo}.glb`);
}

const glowny = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (glowny) {
  const arg = process.argv.slice(2);
  const opcja = (n, d) => { const a = arg.find((s) => s.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
  const wybrane = arg.filter((s) => !s.startsWith('--'));
  const lista = wybrane.length ? MODELE.filter((m) => wybrane.includes(m.zrodlo)) : MODELE;
  if (!lista.length) { console.error(`brak modelu: ${wybrane.join(', ')} (tabela: ${MODELE.map((m) => m.zrodlo).join(', ')})`); process.exit(1); }
  const wyjscie = path.resolve(KORZEN, opcja('wyjscie', WYJSCIE));
  const glowneWyjscie = wyjscie === WYJSCIE;
  fs.mkdirSync(wyjscie, { recursive: true });
  const raporty = {};
  for (const m0 of lista) {
    // --budzety=a,b,c — A/B budżetów poziomów bez zmiany tabeli
    const m = opcja('budzety', null) ? { ...m0, budzety: opcja('budzety', '').split(',').map(Number) } : m0;
    const zr = sciezkaZrodla(m, path.resolve(opcja('zrodla', path.join(KORZEN, '.tmp', 'blender'))));
    if (!fs.existsSync(zr)) { console.warn(`${m.zrodlo}: brak eksportu ${zr} — pominięty`); continue; }
    console.log(`${m.zrodlo}: ${(fs.statSync(zr).size / 1e6).toFixed(1)} MB`);
    if (m.sprite && glowneWyjscie) {
      const r = rzutZGory(fs.readFileSync(zr), { ...m.sprite, uklad: m.uklad || null, bezMaterialow: m.bezMaterialow || [] });
      const cel = path.join(KORZEN, m.sprite.plik);
      fs.writeFileSync(cel, await zapiszPng(r.w, r.h, r.rgba));
      console.log(`  sprite → ${m.sprite.plik}: ${r.w} × ${r.h} px (${m.sprite.pxNaJ} px/j.)`);
      if (m.sprite.pusty) {
        const p = rzutZGory(fs.readFileSync(zr), { ...m.sprite, uklad: m.uklad || null, bezObiektow: m.sprite.pusty.bezObiektow });
        fs.writeFileSync(path.join(KORZEN, m.sprite.pusty.plik), await zapiszPng(p.w, p.h, p.rgba));
        console.log(`  sprite (pusta ładownia) → ${m.sprite.pusty.plik}`);
      }
      if (arg.includes('--sprite')) continue;
    } else if (arg.includes('--sprite')) continue;
    // `aoZPelnego` ({ poziom: promień kuli [j.] | { promien, brud } }, poziomy z brył) — AO poziomu z AO pełnego modelu
    // (indeksAo), nie z samych brył; `brud` — AO o średnim brudzie zagłębień (aoDlaZaglebienia)
    // (A/B bez zmiany tabeli: --aoZPelnego=0 — AO z samych brył, --aoZPelnego=1:6,2:8:brud — poziomy)
    const aoOpc = opcja('aoZPelnego', null);
    const aoSpec = !m.zrodlaLod ? null : aoOpc === null ? (m.aoZPelnego || null) : aoOpc === '0' ? null
      : Object.fromEntries(aoOpc.split(',').map((s) => { const [l, r, b] = s.split(':'); return [l, { promien: Number(r), brud: b === 'brud' }]; }));
    const aoZPelnego = aoSpec && Object.fromEntries(Object.entries(aoSpec).map(([l, v]) => [l, typeof v === 'number' ? { promien: v, brud: false } : v]));
    const { poziomy, raport, tonModelu, aoIndeks } = await konwertuj(fs.readFileSync(zr), {
      indeksAoKom: aoZPelnego ? Math.max(...Object.values(aoZPelnego).map((v) => v.promien)) : 0, indeksAoWzm: Number(opcja('aoWzm', AO_WZMOCNIENIE_GRY)), indeksAoWidok: opcja('aoWidok', '1') !== '0',
      budzety: opcja('budzet0', null) ? [Number(opcja('budzet0', 0)), ...m.budzety.slice(1)] : m.budzety, kierunki: Number(opcja('kierunki', 96)), pelny: m.pelny === true,
      kierunkiAo: Number(opcja('kierunkiAo', 128)), aoPiksel: 1 / Number(opcja('aoRozdzielczosc', 2800)), uklad: m.uklad || null, bezMaterialow: m.bezMaterialow || [], nazwa: m.zrodlo, log: console.log,
      zamekBrzegow: { wolne: false, zamek: true, lod0: 'lod0' }[opcja('brzegi', 'wolne')] ?? false
    });
    // poziomy z własnych plików źródłowych (wpis `zrodlaLod`: numer poziomu → nazwa pliku w folderze eksportu, bez .glb):
    // te same kroki (układ, orientacja, widoczność), odchudzenie tylko gdy plik przekracza budżet poziomu
    let tonPelnego = null;
    for (const [k, plik] of Object.entries(m.zrodlaLod || {})) {
      const lod = Number(k), zl = path.join(path.dirname(zr), `${plik}.glb`);
      if (!fs.existsSync(zl)) { console.warn(`  LOD${lod}: brak pliku ${zl} — poziom z odchudzania`); continue; }
      // plik brył nie niesie tonu paneli (COLOR_0) — ton z pełnego modelu (najbliższa ściana o zgodnej normalnej); bez napisów
      if (!tonPelnego) tonPelnego = tonModelu();
      const w = await konwertuj(fs.readFileSync(zl), {
        tonObcy: tonPelnego, naklejki: false, aoObce: aoIndeks && aoZPelnego[lod] ? { indeks: aoIndeks, ...aoZPelnego[lod] } : null,
        budzety: m.budzety.map((b, i) => (i === lod ? b : Infinity)), kierunki: Number(opcja('kierunki', 96)), uklad: m.uklad || null, nazwa: m.zrodlo,
        kierunkiAo: Number(opcja('kierunkiAo', 128)), aoPiksel: 1 / Number(opcja('aoRozdzielczosc', 2800))
      });
      poziomy[lod] = w.poziomy[lod];
      poziomy[lod].raport.zrodloPlik = path.relative(KORZEN, zl).replace(/\\/g, '/');
      if (w.raport.aoZPelnego) {
        poziomy[lod].raport.aoZPelnego = w.raport.aoZPelnego;
        console.log(`  LOD${lod}: AO z pełnego modelu (kula ${w.raport.aoZPelnego.promien} j.${w.raport.aoZPelnego.brud ? ', brud zagłębień' : ''}) w ${w.raport.aoZPelnego.zPelnego} z ${w.raport.aoZPelnego.probki} próbek, reszta — AO brył`);
      }
      raport.poziomy[lod] = poziomy[lod].raport;
      console.log(`  LOD${lod} z pliku ${plik}.glb: widoczne ${w.raport.widoczne} z ${w.raport.poOrientacji}, błąd odchudzania ${poziomy[lod].raport.bladOdchudzania} j.`);
    }
    for (const p of poziomy) {
      const cel = path.join(wyjscie, `${m.zrodlo}${p.raport.przyrostek}.glb`);
      fs.writeFileSync(cel, p.glb);
      console.log(`  → ${path.relative(KORZEN, cel)}: ${p.raport.trojkaty} trójkątów, ${p.raport.wierzcholki} wierzchołków, ${(p.raport.bajty / 1e6).toFixed(2)} MB`);
    }
    raport.zrodloPlik = path.relative(KORZEN, zr).replace(/\\/g, '/');
    raport.zrodloZmiana = fs.statSync(zr).mtime.toISOString();
    raporty[m.zrodlo] = raport;
    console.log(`  ${raport.czasMs} ms`);
  }
  const rp = opcja('raport', null);
  if (rp) fs.writeFileSync(rp, JSON.stringify(raporty, null, 1));
}
