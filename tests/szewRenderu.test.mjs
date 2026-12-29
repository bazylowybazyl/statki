// Strażnik szwu gra ↔ warstwa renderu (RW-01, docs/PLAN-render-worker.md § 2, § 4 Etap 0).
//
// Zapadka liczników z scripts/webgpu/szewRenderu.mjs: każdy licznik ≤ sufit, klucz bez sufitu = 0. Liczba może spaść
// (sufit wolno wtedy obniżyć — nie trzeba), nie może wzrosnąć bez wpisu z powodem przy sufice (komentarz w tej linii:
// data, zadanie, dlaczego). Nowy import z renderu do src/game / src/ai = także wpis w KLASY_IMPORTOW (klasa A–E).
// Obecne liczby: `node scripts/webgpu/szewRenderu.mjs` (podsumowanie), `--sufity` (blok niżej), `--json plik` (miejsca).
// Sufity z 2026-10-15 (stan main 45431670; liczby 2026-10-07 dla porównania — PLAN § 2 „2026-10-15 vs 2026-10-07”).
// Od kroku 0 nowej gry 3D (2026-12-13) graf = korzenie gry (scripts/webgpu/grafGry.mjs `korzenieGry`: gra.html, strony dem, cały
// kod obrazu src/3d, src/vfx, src/render); moduły obrazu, które dotąd ładowały tylko dema, mają sufity z tym powodem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { szewRenderu, grafGry, KLASY_IMPORTOW } from '../scripts/webgpu/szewRenderu.mjs';
import { repo } from '../scripts/webgpu/grafGry.mjs';

const SUFITY = {
  'gpu:src/3d/woksele/solver.js': 8, // 2026-11-06 wiązane woksele w grze: siedem odczytów stanu z GPU tylko w testach silnika (odczyt, odczytLekki), a ósmy to rzadki odczyt liczników kubełków upadku (odczytGinie, co 0,25 s tylko po HP 0, sam obraz uderzeń)
  // index.html → render (`index:` aktualizacja / dane / konfiguracja / zapytanie / zdarzenie): 0 od kroku 0 nowej gry 3D (2026-12-13) — index.html to strona z odnośnikami, pętla starej gry jest w tagu checkpoint-stara-gra-2026-12-13
  // gra.html → moduł wejścia src/gra/start.js → render (`gra:<grupa>`; grupy dzieli klasyfikator starej pętli po nazwach jednostek, więc w nowej powłoce prawie wszystko to „konfiguracja”)
  'gra:konfiguracja': 24, // 2026-12-27 gondole Aquili: +1 — `brylyGondoli()` (start.js: worker liczy bryły silników ~2 s obok budowy świata; wołane dopiero przy okrętach wydłużałoby ładowanie). 2026-12-25 nowy interfejs: +1 — `Core3D.renderZone` (start.js: ekran na całym oknie — mapa układu, uzbrojenie — rysuje własną scenę zamiast świata; ta sama kanwa i post, bez drugiego renderera). 2026-12-14 cień ciał 3D: +1 — `ustawTrybCieniCial3D(true)` (start.js zaraz po Core3D.init: tryb `sunVisibility()` czytany przy budowie węzłów — musi go ustawić powłoka przed materiałami, inne strony bez niego). 2026-12-13 rejestr modułów gry: +1 — `ctx.Core3D` (start.js podaje Core3D modułom kroków planu, `src/gra/moduly.js`; moduły nie importują powłoki). Wcześniej: 2026-12-13 krok 1, jeden świat 3D: +2 — flaga Core3D.jedenSwiat (start.js, zaraz po init — tryb Core3D i planet tylko dla gra.html) i hak narzędzi __gra.pozycjeCial (pozycje i skale siatek ciał z window._entities planet3d.assets.js — test „pozycje ciał nie zależą od kamery”); 2026-12-13 krok 0 (runda poprawek): licznik strony obejmuje gra.html — stan faktyczny kroku 1: start.js inicjuje Core3D (init, resize, cień płaszczyzny, renderer), tworzy obraz okrętów (SwiatOkretow3D), co klatkę syncCamera + render, warmup.flush
  'gra:zapytanie': 1, // 2026-12-13 krok 0 (runda poprawek): start.js czeka na Core3D.ready przed pierwszą klatką
  // importy render → src/game / src/ai (lista dozwolona; klasy A–E w KLASY_IMPORTOW, § 2.2)
  'import:src/game/asteroidBeltField.js': 1,
  'import:src/game/asteroidFieldLight.js': 1,
  'import:src/game/asteroidGiants.js': 1,
  'import:src/game/asteroidMining.js': 1, // 2026-10-15 RW-25/27/24: rozgrywka pasa, ringu i bazy po stronie gry
  'import:src/game/asteroidMiningRig.js': 1, // 2026-10-15 RW-25/27/24: rozgrywka pasa, ringu i bazy po stronie gry
  'import:src/game/asteroidRockKinds.js': 6, // 2026-12-23 bryły pierścieni planet (src/3d/pierscienie) biorą kształty z banku skał pasa
  'import:src/game/asteroidRotation.js': 2,
  'import:src/game/asteroidShapeRadius.js': 1, // 2026-10-15 RW-25: promień kształtów banku skał — jedno źródło arytmetyki fizyki skał (gra) i banku (render), klasa A
  'import:src/game/asteroidStorms.js': 3,
  'import:src/game/beamBand3D.js': 1,
  'import:src/game/beltPlayZ.js': 1, // 2026-10-15 RW-25: głębokość skał pasma PLAY — wspólna dla platformy wydobywczej (gra) i warstwy PLAY (obraz), klasa A
  'import:src/game/beltVolume.js': 2, // 2026-12-14 +1 rockLayers.js (setOrigin: dawna droga w dywanie, skrót x / y w polu 3D); pas jako pole 3D nowej gry: wysokość skały pola (beltPlayZ / −z w dywanie, rozkład w objętości w trybie pola) — jedna dana dla gry (beltWorld.playZ) i warstw skał (asteroidBelt.js), klasa A
  'import:src/game/cargoPortOps.js': 2, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — +1 src/3d/cargoDrones3D.js (demo przeładunku); liczby ze starego zakresu bez zmian
  'import:src/game/carrierVelocity.js': 17, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — +1 src/3d/damageFx/damageFx.js (demo zniszczeń kadłuba); liczby ze starego zakresu bez zmian; 2026-12-03 −1 — src/vfx/canvasParticleSystem.js usunięty (kanwa 2D → 3D); 2026-11-11 łuki przy ranach zasilanych okrętów (src/3d/powerArcsFx3D.js): nośnik łuku, iskier i błysku = kadłub w pozie renderu (ActiveCarrier / writeCarrier jak łuki agonii mostka), klasa B
  'import:src/game/cityPlan/geometria.js': 1, // 2026-12-20 Terra Nova na ringu: przecięcie odcinków i długość ulic w rozwinięciu walca, klasa A
  'import:src/game/cityPlan/grunt/przekroje.js': 1, // 2026-12-20 Terra Nova na ringu: wspólne wymiary dróg, estakad i kolei z planu miasta, klasa A
  'import:src/game/cloakLook.js': 8,
  'import:src/game/coldWrecks.js': 1,
  'import:src/game/cometNucleus.js': 1,
  'import:src/game/comets.js': 1,
  'import:src/game/coreModel.js': 3,
  'import:src/game/engineIgnition.js': 6, // 2026-12-18 okręty szkieletu: +1 — okretySzkielet/zasilanie.js, żar dysz, strugi i dym z engineIgn lustra (czyste funkcje klasy A); 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — +1 src/3d/hallGas3d/hallGas3d.js (demo gazu hali); liczby ze starego zakresu bez zmian; 2026-12-04 żar dysz modelu: +1 — shipModels3DGame.js gasi wnętrza dysz (E_ENGINE, materiał `zar` modeli z Blendera) za mocą strugi z automatu zapłonu (enginePlumeScale na lustrze `engineIgn`, ta sama czysta funkcja co struga MAIN), klasa A
  'import:src/game/fxRandomGame.js': 1, // 2026-10-15 RW-20 (rw-bronie): strumień losowy gry dla modułów kanwy wątku głównego (collisionSparks; canvasParticleSystem usunięty 2026-12-03)
  'import:src/game/haloRingPlanets.js': 2,
  'import:src/game/earthBiteShape.js': 1, // 2026-12-22 wzór gryzu przeniesiony z src/3d (czysty rdzeń: liczy z niego fizyka lotu), obraz bierze go przez src/3d/earthBiteShape.js, klasa A
  'import:src/game/planeta21/marsDane.js': 1, // Mars z reguł liczy wilgoć od wody jak teren i bierze ten sam poziom morza, klasa A
  'import:src/game/planeta21/profilMarsa.js': 1, // profil gruntu i powietrza wspólny dla kuli i lotu, czyste liczby, klasa A
  'import:src/game/planeta21/profilWenus.js': 1, // Wenus bez map ma ten sam profil fal co fizyka, klasa A
  'import:src/game/planeta21/lawa.js': 1, // Wenus bez map zaokrągla fałdy lawy jak fizyka, klasa A
  'import:src/game/planeta21/pole.js': 8, // +1 dla odczytu klimatu Marsa, klasa A // +1 dla skal fałd Wenus, klasa A // 2026-12-22 Ziemia w skali lotu (src/3d/ziemiaLot): te same osie szumu, skale i próbka gruntu co fizyka, także pod kwartałami miast, klasa A; 2026-12-25 +2: planeta z reguł bez map (src/3d/planetaReguly) ma ten sam szum co grunt
  'import:src/game/planeta21/goryPomiaru.js': 3, // 2026-12-25 planeta z reguł bez map: układ kafli gór co 2 km (liczby siatki, rozpakowanie) wspólny z fizyką, czyste liczby, klasa A
  'import:src/game/planeta21/kratery.js': 1, // 2026-12-26 Merkury i Luna bez map: profil krateru (stałe misy i wału) wspólny z fizyką, czyste liczby, klasa A
  'import:src/game/planeta21/regolit.js': 3, // 2026-12-26 Merkury i Luna bez map: udział fal gruntu, kod nachylenia i rozpakowanie pomiaru w workerze, wspólne z fizyką, czyste funkcje, klasa A
  'import:src/game/planeta21/profileRegolitu.js': 1, // 2026-12-26 Merkury i Luna bez map: te same tabele fal i kraterów co teren pod okrętem, czyste liczby, klasa A
  'import:src/game/planeta21/rzezbaPomiaru.js': 6, // +1 dla głębokości i spadku lustra jezior Marsa, klasa A // 2026-12-25 planeta z reguł bez map: format drobnych wysokości (BIAS, RAZY, rozpakowanie) wspólny z fizyką, czyste liczby, klasa A
  'import:src/game/planeta21/ziemiaDane.js': 1, // 2026-12-25 Ziemia z reguł: cechy gruntu z pliku earth_lot.bin, ten sam odczyt co fizyka, klasa A
  'import:src/game/planeta21/ziemiaMiasta.js': 3, // 2026-12-22 plan ruin: rozstawienie brył i shader ulic z jednego wzoru oraz omijanie otworu gryzu, czysta geometria z ziarna, klasa A
  'import:src/game/planeta21/ziemiaMaszyny.js': 1, // 2026-12-22 ruch Żniwiarzy i robotów jako czysta funkcja planu i czasu (ozdoba bez kolizji), klasa A
  // 2026-12-23 pierścienie planet: profil, układ dysku i bryły są te same w obrazie i w zderzeniach, klasa A
  'import:src/game/pierscienie/uklad.js': 4, 'import:src/game/pierscienie/profil.js': 2, 'import:src/game/pierscienie/bryly.js': 1, 'import:src/game/pierscienie/szum.js': 2,
  'import:src/game/olbrzymy/profil.js': 4, // 2026-12-23 gazowe olbrzymy (src/3d/olbrzymy): profil chmur to czysta tabela liczb wspólna z panelem i testami, klasa A
  'import:src/game/planeta21/ziemiaGryz.js': 3, // 2026-12-22 Ziemia w skali lotu: rama i rzeźba gryzu z jednego źródła dla fizyki i obrazu, klasa A
  'import:src/game/ringSzeroki/okna.js': 5, // 2026-12-27 ląd szerokiego ringu: rozkład okien mapy lądu: adresy, które liczy procesor i czyta karta, czyste liczby, klasa A
  'import:src/game/ringSzeroki/mapa.js': 8, // 2026-12-28 +1 miasto wojskowe: położenie odcinka bez gruntu; 2026-12-27 ląd szerokiego ringu: miara lądu (obwód = 2^25 jednostek) i format mapy, wspólne z kontaktem okrętu, czyste liczby, klasa A
  'import:src/game/ringSzeroki/miasta.js': 1, // 2026-12-27 ląd szerokiego ringu: miejsca pod miasta wspólne z układem lądu i osadami, czysta lista, klasa A
  'import:src/game/ringSzeroki/teren.js': 1, // 2026-12-27 ląd szerokiego ringu: skale żlebów i fałd: karta liczy ten sam grunt co kontakt okrętu, czyste liczby, klasa A
  'import:src/game/ringSzeroki/wymiary.js': 9, // 2026-12-28 +2 miasto wojskowe na lądzie: promień lica obręczy; 2026-12-28 +1 tunel toru i powietrze zamiast domów, +1 lampy toru; 2026-12-27 ląd szerokiego ringu: wymiary obręczy wspólne z rdzeniem lotu, czyste liczby, klasa A
  'import:src/game/ringSzeroki/drogi.js': 3, // 2026-12-28 ląd szerokiego ringu: siatka dróg i mosty: karta maluje nawierzchnię, obraz stawia mosty w tych samych miejscach, czyste funkcje, klasa A
  'import:src/game/ringSzeroki/krainy.js': 1, // 2026-12-28 ląd szerokiego ringu: pogoda krain wspólna z wypiekiem rzeźby, same liczby, klasa A
  'import:src/game/tor21/profilToru.js': 7, // 2026-12-28 ląd szerokiego ringu: wysokość toru głównego: szyny, filary, tunele i wykop w terenie z tej samej liczby co rdzeń, czyste funkcje, klasa A
  'import:src/game/ringSzeroki/podpory.js': 2, // 2026-12-27 ląd szerokiego ringu: filary toru głównego z mapy lądu, czysta geometria, klasa A
  'import:src/game/ringSzeroki/doki.js': 3, // 2026-12-28 miasto wojskowe na lądzie ringu: linie nabrzeży i odcinek bez gruntu, wspólne z terenem rdzenia, czyste funkcje i stałe, klasa A
  'import:src/game/ringSzeroki/stocznia.js': 1, // 2026-12-29 stocznia wojskowa: początek osi modelu na obwodzie, ten sam co w zderzeniach i doku, czyste stałe, klasa A
  'import:src/game/ringSzeroki/miastoBryly.js': 1, // 2026-12-28 miasto wojskowe na lądzie ringu: wymiary kopuły i pylonów do odbicia w wodzie, stałe, klasa A
  'import:src/game/ringSzeroki/miastoDomy.js': 3, // 2026-12-28 miasto wojskowe na lądzie ringu: miejsca domów, wież i sprzętu z ziarna, te same co w zderzeniach, czyste funkcje i stałe, klasa A
  'import:src/game/ringSzeroki/miastoBarwy.js': 1, // 2026-12-28 miasto wojskowe na lądzie ringu: barwy dzielnic i tabela kwartałów dla karty, czyste funkcje i stałe, klasa A
  'import:src/game/ringSzeroki/miastoStale.js': 2, // 2026-12-28 miasto wojskowe na lądzie ringu: siatka ulic, tarasów i nabrzeży liczona z układu, czyste funkcje i stałe, klasa A
  'import:src/game/ringSzeroki/miastoOsie.js': 2, // 2026-12-28 miasto wojskowe na lądzie ringu: osie ulic w tabeli, którą czyta karta, czyste funkcje i stałe, klasa A
  'import:src/game/ringSzeroki/miastoKwartal.js': 2, // 2026-12-28 miasto wojskowe na lądzie ringu: kratka ulic na dachu ta sama, przy której stoją domy, czyste funkcje i stałe, klasa A
  'import:src/game/ringSzeroki/miastoModele.js': 2, // 2026-12-28 miasto wojskowe na lądzie ringu: zapis wierzchołka wspólny z eksportem modeli, czyste funkcje i stałe, klasa A
  'import:src/game/ringSzeroki/miastoWojsko.js': 2, // 2026-12-28 miasto wojskowe na lądzie ringu: szerokości alei i ulic z układu miasta, czyste funkcje i stałe, klasa A
  'import:src/game/ringSzeroki/drzewa.js': 1, // 2026-12-27 ląd szerokiego ringu: wybór kęp drzew wokół oka, czysta funkcja, klasa A
  'import:src/game/ringStocznia/orbita21.js': 1, // P21, wiersze siatki kadłuba, wspólne z pokładem lewej strony (jedna krawędź), klasa A
  'import:src/game/ringStocznia/coStoi21.js': 1, // P21, co stoi w przęśle ringu: jedna decyzja dla obrazu i kolizji (w miejsce orbita21, bramy21, dzielnice21, krawedziePrzerwy21 i przerwa21 w przesla21.js), klasa A
  'import:src/game/ringSzeroki/konstrukcja.js': 4, // 2026-12-27 rytm klamer, przęseł i pól konstrukcji ringu: obraz stawia bryły tam, gdzie rdzeń ma twarde ściany, czyste funkcje i stałe, klasa A
  'import:src/game/ringSzeroki/konstrukcjaCien.js': 1, // 2026-12-27 przekroje klamry i rogów, z których shader liczy cień Słońca, czyste funkcje i stałe, klasa A
  'import:src/game/ringSzeroki/konstrukcjaMaszyny.js': 1, // 2026-12-27 wymiary komory maszynowni: które wierzchołki leżą w jej wnętrzu bez Słońca, czyste stałe, klasa A
  'import:src/game/ringSzeroki/konstrukcjaModuly.js': 1, // 2026-12-27 spis modułów w kolejności wspólnej z wypiekiem światła, czyste funkcje i stałe, klasa A
  'import:src/game/ringSzeroki/konstrukcjaPetla.js': 1, // 2026-12-28 oś pasa klamry: daleka wstęga biegnie tą samą pętlą co bryły i zderzenia, czysta funkcja, klasa A
  'import:src/game/ringSzeroki/konstrukcjaTworzywa.js': 3, // 2026-12-28 numery i barwy tworzyw wspólne dla siatek, wypieku i materiału, czyste stałe, klasa A
  'import:src/game/ringSzeroki/konstrukcjaUklad.js': 1, // 2026-12-27 rozstawienie modułów na przęsłach, to samo co w zderzeniach i testach, czyste funkcje i stałe, klasa A
  'import:src/game/ringStocznia/lewa21.js': 10, // 2026-12-25 +1 mur.js — linie światła muru mają przerwy tam, gdzie stoją porty i bramy; +2 miejscaSieci21.js, siecToru21.js — szyny, zjazdy, windy i komory kolei stoją tam, gdzie każe ten układ; lewa strona ringu: jeden czysty układ mówi obrazowi, co stoi w którym przęśle (pokład, moduły, łoża, otwory), klasa A
  'import:src/game/ringStocznia/brzeg21.js': 2, // 2026-12-25, kształt lewego brzegu ringu: jeden czysty wzór szerokości dla pokładu, muru, kadłuba i zderzeń, klasa A
  'import:src/game/ringStocznia/wieze21.js': 3, // 2026-12-25, miejsca i zarys wież na murze: obraz wież oraz ich cień na pokładzie i na murze biorą tę samą czystą listę co zderzenia, klasa A
  'import:src/game/ringStocznia/bramy21.js': 1, // P21, wspólne osie bram, kierunki na tablicach i łuki przelotów
  'import:src/game/ringStocznia/dzielnice21.js': 13, // 2026-12-25 +2 cienTarasu21.js i poleSwiatla21.js — wymiary planu miasta do cienia dachu tarasu i światła ulic od spodu okrętu; P21, jeden profil w metrach dla gruntu, budynków, ruchu i cieni; 2026-12-22 +1 miejscePlanu.js — wymiary planu do odwrotności ramy miasta na karcie, klasa A; 2026-12-23 +2 rzucajacy21.js, cienSlonca21.js — które budynki rzucają cień i grunt mapy Słońca, klasa A; + las na skrawkach dawnego miasta przy Palma Nova (`skrawki.js`): ten sam czysty przekrój tarasu
  'import:src/game/ringStocznia/ruchRingu21.js': 3, // P21, miejsca statków w ringu z czasu gry, te same co w rdzeniu zderzeń (w miejsce ruchPromow21): obraz statków i dworca, a od 2026-12-25 także numery statków na parkingach, żeby rozbity zniknął z łoża, klasa A
  'import:src/game/ringStocznia/ruchParkingu21.js': 1, // 2026-12-25 przyloty i odloty z parkingów z czasu gry: ten sam wzór w obrazie i w rdzeniu zderzeń (przeniesiony z src/3d/lewa21), klasa A
  'import:src/game/ringStocznia/poleSwiatla21.js': 1, // P21, światło ringu na okrętach: układ siatki wypieku i numer bloku dla przęsła, ten sam na karcie, w narzędziu i w testach — czyste funkcje, klasa A
  'import:src/game/slonce/kaskady.js': 2,             // harmonogram kaskad cienia portu i średnia widoczność (moduł czysty; `kaskadySlonca.js`, `cienPortu21.js`)
  'import:src/game/ringStocznia/cienPortuCpu.js': 1,   // cień brył ringu dla lamp okrętów na procesorze (moduł czysty; `cienPortu21.js`)
  'import:src/game/ringStocznia/lampyUlic21.js': 1, // P21, latarnie planu: jedna lista dla karty i testów, stałe wzoru światła
  'import:src/game/ringStocznia/odbiciaPlanu21.js': 1, // P21, światło odbite miasta: stałe kerneli, piramida wysokości, tabela tarasu i harmonogram okna — czyste funkcje planu i miejsca oka, klasa A
  'import:src/game/ringStocznia/miejscePlanu21.js': 1, // P21, oko kamery nad planem miasta (double, raz na klatkę) dla uniformów miejscePlanu.js — czysta funkcja, klasa A
  'import:src/game/ringStocznia/krawedziePrzerwy21.js': 1, // 2026-12-25 +1 miejscaSieci21.js — otwory w dnie kanału, przez które wychodzi rampa portu; P21, krawędzie miast przy torze szybkiego ruchu: przekrój ścian kadłuba i otwór rampy — czyste funkcje planu, klasa A
  'import:src/game/slonce/oknaMapy.js': 1, // P21, harmonogram okien mapy Słońca (które paski policzyć) i kroki promieni — czyste funkcje, klasa A
  'import:src/game/dworzec21/bryly21.js': 1, // P21, dworce ringu (src/3d/dworzec21): lista modułów i statków przy molu, czyste funkcje czasu gry, klasa A
  'import:src/game/dworzec21/jazda21.js': 3, // P21, dworce ringu: ten sam rozkład czytają pociągi, tablice i podróżni na peronach, klasa A
  'import:src/game/dworzec21/kolejka21.js': 1, // P21, dworzec miejski: trasa i rozkład kolejki alejowej, czyste funkcje czasu gry, klasa A
  'import:src/game/dworzec21/miejsca21.js': 2, // P21, dworce ringu: tabela miejsc i wymiary wspólne z Blenderem, klasa A
  'import:src/game/dworzec21/tlum21.js': 2, // P21, dworce ringu: wzór ruchu ludzi, na karcie i dla sylwetek przy oku, klasa A
  'import:src/game/tor21/objazd21.js': 1, // P21, statki kanału miasta A omijają wyrzutnię toru: czysty wzór miejsca na szlaku, klasa A
  'import:src/game/tor21/przerwa21.js': 4, // P21, tor szybkiego ruchu: każda partia ringu pyta, czy jej miejsce leży w przerwie (przęsła, zabudowa, ulice, statki, nawierzchnia, rzucające cień), klasa A
  'import:src/game/miastoB/kolejka.js': 5, // miasto rozrywki: położenie składów wielkiej kolejki z rozkładu, ten sam czysty wzór dla obrazu, dźwięku i misji; trzeci: laguna kładzie belkę w mapie odbić wody; dwa: przeliczenie osi statków do ramy miasta bez śmieci pamięci, klasa A
  'import:src/game/miastoB/morzeDane.js': 3, // miasto rozrywki: raster gruntu, kafle siatki morza i szerokość bulwaru przy granicy (łodzie), czyste funkcje bez stanu gry, klasa A
  'import:src/game/miastoB/park.js': 2, // miasto rozrywki: ruch atrakcji parku z czasu, klasa A
  'import:src/game/miastoB/ruch.js': 2, // miasto rozrywki: położenie statków z rozkładu, ten sam czysty wzór dla obrazu i dla zderzeń w rdzeniu, klasa A
  'import:src/game/miastoB/pojazdyB.js': 1, // miasto rozrywki: auta i kolejka alejowa z rozkładu, czysty wzór z czasu, klasa A
  'import:src/game/miastoB/przejscie.js': 1, // miasto rozrywki: ogrody i aleje przy dawnym mieście, liczone raz przy wczytaniu z rastra, klasa A
  'import:src/game/miastoB/tlum.js': 2, // miasto rozrywki: spis ludzi liczony raz przy wczytaniu i jego stałe dla rysunku, klasa A
  'import:src/game/miastoB/zycie.js': 3, // miasto rozrywki: miejsca mebli, palm i tras na promenadach liczone raz oraz stałe przekroju ulicy, klasa A
  'import:src/game/miastoB/uklad.js': 3, // miasto rozrywki: stałe osi planu, klasa A
  'import:src/game/miastoB/welon.js': 4, // miasto rozrywki: czy nad tym ringiem stoi źródło Welonu (egzemplarze, tory wody, drzewa za granią) i obrót wirników z czasu, klasa A
  'import:src/game/tor21/miejscaSieci21.js': 2, 'import:src/game/tor21/stale21.js': 4, // 2026-12-25 kolej w mieście A: rozstawienie części i jego stałe przeniesione z src/3d/tor21 do gry, bo z tej samej listy bierze ściany pole kolizji; w zamian ubył import tunelA21, klasa A
  'import:src/game/tor21/trasa21.js': 4, // 2026-12-25 +1 siecToru21.js — klapa kolejki i numer odcinka drogi dla kolei w mieście A; P21, obraz toru szybkiego ruchu (src/3d/tor21: zestaw, rozkład, obwód, siatki): ta sama oś, obwód, łącznice i pasy co jazda w rdzeniu — czyste funkcje i stałe, jedne drzwi, klasa A
  'import:src/game/ringStocznia/ruchUlic21.js': 3, // P21, wczytanie dróg, ruch aut i przejścia dla pieszych ze światłami
  'import:src/game/hullBodies.js': 8,
  'import:src/game/hullCraters.js': 1,
  'import:src/game/hullMounts.js': 3, // 2026-11-11 zasilanie z siatki belek: src/vfx/turret2D.js — lampka gotowości wieży w części kadłuba odciętej od komory reaktora gaśnie (hullPointPowered, ta sama funkcja co bramka strzału), klasa A
  'import:src/game/reactorCore.js': 1,
  'import:src/game/repairRig.js': 1,
  'import:src/game/repairSwarm.js': 1,
  'import:src/game/shipBridge.js': 3,
  'import:src/game/shipBridgeBeams.js': 3, // 2026-11-11 łuki przy ranach zasilanych okrętów (src/3d/powerArcsFx3D.js): kadłub belkowy encji i siatka → świat w pozie renderu (bridgeBeamHull, beamLatticePose, beamLatticeToWorldPosed — czyste przekształcenia, działają na lustrach ciał), klasa A
  'import:src/game/shipBridgeRuntime.js': 1,
  'import:src/game/shipLightRuntime.js': 5,
  'import:src/game/hullPower.js': 1, // 2026-11-11 zasilanie z siatki belek: powerArcsFx3D.js — brzeg rany w części bez prądu z komory reaktora nie iskrzy (maska węzłów liczona tą samą czystą funkcją na lustrze ciała), klasa A
  'import:src/game/sector/index.js': 5, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — +1 src/3d/sector/zoneViewDev.js (lekka strona strefy narzędzi); liczby ze starego zakresu bez zmian; 2026-11-24 strefa międzygwiezdna w Core3D (etap 1B mapy gwiezdnej): src/3d/sector/ (zoneImage, zoneFleets, zoneBakes, zoneView) — sektor z ziarna w workerze (generateSector, createFleets — te same funkcje co gra), stałe obrazu (klasy gwiazd, położenie burzy, skład floty, poziomy eksploracji, ZONE) — czyste dane i matematyka sektora, klasa A
  'import:src/game/shipPower.js': 7, // 2026-12-18 okręty szkieletu: +1 — okretySzkielet/zasilanie.js, kanały lamp, okien i napędu z shipPower lustra (czyste funkcje klasy A); 2026-12-04 modele okrętów z Blendera: +1 — shipModels3DGame.js liczy kanały zasilania (okna mostka, rdzeń, lampy palety modelu — mostek i obudowa reaktora są w geometrii modelu, dawne bridge3D / reactor3D przy nim schowane) tą samą czystą funkcją shipPowerLook na lustrze `shipPower { state, t }`, klasa A; 2026-11-11 łuki przy ranach (powerArcsFx3D.js): +1 — iskrzy tylko okręt w PRACY (shipPowerOn na lustrze `shipPower { state, t }`); 2026-11-11 lampki gotowości wież: +1 — src/vfx/turret2D.js (rekordy wież liczy GRA, RW-26) pyta shipPowerOn o kod lampki (wyłączony okręt — bez lampki, akcenty wież przygaszone), klasa A; 2026-11-11 stan zasilania okrętu: bridge3D.js (okna mostka i lampy awaryjne), engineVfxSystem.js (płomyk dyżurny i żar dysz wyłączonego okrętu), hexShips3D.js liczy kanały świateł kadłuba (fala od reaktora, lampy pokładowe, nawigacyjne, migotanie) z SAMEGO stanu i czasu fazy z lustra — czysta funkcja shipPowerLook, ta sama co w grze, klasa A
  'import:src/game/simClock.js': 14, // 2026-12-03 −1 — canvasParticleSystem.js usunięty; 2026-10-19: +1 — src/3d/pirateBaseVents3D.js (nośnik cząstek wyrw: czas pozy SimClock.sim jak Fx3D i wybuchy), klasa A
  'import:src/game/skyRegion.js': 1,
  'import:src/game/swarm/berthTransfer.js': 2, // 2026-10-22 E12: geometria placu i czasy postoju przy stanowisku (czyste funkcje: stoły, taśma, okno, wrota) czytane przez obraz portCargo3D i pulę roju swarmBerthPool, klasa A
  'import:src/game/swarm/swarmPort.js': 4, // 2026-10-22 E12: rój z dema w grze (decyzja użytkownika „na żywo liczone na GPU”) — układy rekordów drona / zadania / jednostki i budowa portu slotu (swarmSim, swarmDrones.tsl, swarmUnits.tsl, swarmBerthPool), klasa A
  'import:src/game/swarm/swarmPlanner.js': 1, // 2026-10-22 E12: wieża portu roju (księga kontenerów slotu, przydział zadań) — logika obrazu bez stanu gry, w workerze renderu obok symulacji (swarmBerthPool), klasa A
  'import:src/game/swarm/swarmExecCpu.js': 1, // 2026-10-22 E12: czasy chwytu i odłożenia (SWARM_OP_TIMES) — stałe wspólne kernelowi i lustru CPU (swarmSim), klasa A
  'import:src/game/swarm/swarmOrca.js': 1, // 2026-10-22 E12: liczba linii ORCA (SWARM_ORCA_LINES) — stała wspólna kernelowi i lustru CPU (swarmSim), klasa A
  'import:src/game/traffic/dockLayout.js': 2,
  'import:src/game/traffic/shipyards.js': 2,
  'import:src/game/view3D.js': 1,
  'import:src/game/warpDrive.js': 3, // 2026-12-08 kilwater skoku gracza (src/3d/warp/kilwater/kilwaterGracza.js): +1 — oś odlotu gry (createWarpDeparture — punkt skoku wiru zbierania), wielkość okrętu (warpSizeScale) i profil rampy wyjścia (sampleWarpExitRamp — prędkość strug przy wyjściu) z tych samych czystych funkcji co gra, klasa A; 2026-10-16 RW-28: warpNurt.js nie planuje już przylotów (oś — rejestr gry)
  'import:src/game/warpTraffic.js': 3, // 2026-10-16 RW-28: osie przylotu / odlotu, wymiary kadłuba i paleta WARP z rejestru ruchu warpa gry — czyste funkcje (obraz bierze oś, harmonogramu nie rusza), klasa A
  'import:src/game/weaponAim.js': 1,
  'import:src/game/weaponFeel.js': 2,
  'import:src/game/weaponShotBus.js': 1,
  'import:src/game/hullDesign/hullDesignSchema.js': 1, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — src/3d/hullDesign/ kreatora kadłubów (demo); liczby ze starego zakresu bez zmian
  'import:src/game/hullDesign/hullDesignCargo.js': 1, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — src/3d/hullDesign/ kreatora kadłubów (demo); liczby ze starego zakresu bez zmian
  'import:src/game/hullDesign/hullDesignPaint.js': 1, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — src/3d/hullDesign/ kreatora kadłubów (demo); liczby ze starego zakresu bez zmian
  'import:src/game/hullDesign/hullDesignSystems.js': 1, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — src/3d/hullDesign/ kreatora kadłubów (demo); liczby ze starego zakresu bez zmian
  'import:src/game/hullDesign/hullDesignBoard.js': 1, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — src/3d/hullDesign/ kreatora kadłubów (demo); liczby ze starego zakresu bez zmian
  'import:src/game/hullDesign/hullEmblems.js': 1, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — src/3d/hullDesign/ kreatora kadłubów (demo); liczby ze starego zakresu bez zmian
  'import:shieldSystem.js': 3, // 2026-10-15 RW-35: shieldSystem.js (korzeń repo) liczony od teraz jako symulacja — importy były już wcześniej
  // zmienne gry czytane w modułach przenoszonych (§ 2.4): 0 od RW-12 (2026-10-15) — tylko przez fasadę
  // RenderWorld (src/render/renderWorld.js); `okno:` / `okno-wartosc:` / `gamestate:` nie mają sufitów
  'import:src/game/worldBodies.js': 1, // 2026-10-15 RW-25/27/24: rozgrywka pasa, ringu i bazy po stronie gry
  // zmienne gry czytane w modułach kanwy 2D (zostają na wątku głównym)
  'okno-kanwa:CICDisplay': 1,
  'okno-kanwa:PHYS_HZ': 1,
  'okno-kanwa:SparkSystem3D': 1,
  'okno-kanwa:__interpShipTurretAngles': 2,
  'okno-kanwa:__weaponAimAlpha': 2,
  'okno-kanwa:ship': 1,
  // DOM i okno przeglądarki w modułach przenoszonych (§ 2.9): 0 od RW-35 (2026-10-15) — kanwy i obrazy przez
  // src/3d/canvas2d.js, praca w tle przez src/3d/harmonogram.js, okno i strona przez RenderWorld; `dom:` bez sufitów
  // odczyty GPU → CPU (§ 2.6)
  'gpu:src/3d/asteroids/rockBank.js': 1,
  'gpu:src/3d/three/znacznikiGpu.js': 1, // 2026-12-29 three r188: pula znaczników czasu karty przeszła z three do gry (three nie mierzy już osobno passów i compute); odczyt co kilka klatek, asynchronicznie, bez czekania
  'gpu:src/3d/gas/gasGrid.js': 5,
  'gpu:src/3d/haloRing/haloRingWorldGen.js': 2, // drugi odczyt tylko przy budowie Terra Novy, pełna wysokość pod fundamenty, poza pętlą gry
  'gpu:src/3d/shield3D.js': 2,
  'gpu:src/3d/tsl/zapisF16.js': 2,
  'gpu:src/3d/swarm/swarmSim.js': 1, // 2026-10-22 E12: odczyt stanu dronów dla wieży roju (SwarmReadback — pierścień MAP_READ, asynchronicznie, bez czekania w klatce; worker renderu)
  'gpu:src/3d/sector/zoneBakes.js': 1, // 2026-11-24 strefa międzygwiezdna (etap 1B): eksport pikseli wypieku do plików public/assets/strefa (ZoneBakes.exportPixels — narzędzie scripts/webgpu/strefa-wypiek.mjs i porównanie w strefa-obraz-gra.mjs); gra go nie woła
  'gpu:src/3d/skybake/skyBaker.js': 1, // 2026-11-24 strefa międzygwiezdna (etap 1B): wypiekacz nieba w grze (tło i mgławice strefy, src/3d/sector/zoneBakes.js) — odczyt to eksport PNG narzędzia nieba (exportPixels), gra go nie woła
  'gpu:src/3d/planetGen/planetGenBaker.js': 3, // 2026-11-24 układy proceduralne w grze (planetGenGame.js): wypiek planet układu RAZ przy starcie — odczyt prób (kwantyle) i wejścia spływu wody (jeden na układ, asynchronicznie, na ekranie ładowania); trzeci (pole regionu) — tylko planeta z bliska, gra go nie woła
  // Math.random w renderze (RW-20)
  'okno:SUN': 1, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — src/3d/cargoContainers3D.js (demo kontenerów) czyta window.SUN; liczby ze starego zakresu bez zmian
  'okno:RenderWorkerHost': 2, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — src/3d/sector/zoneViewDev.js (lekka strona strefy narzędzi); liczby ze starego zakresu bez zmian
  'dom:src/3d/hullDesign/hullDecalAtlas.js': 2, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — atlas emblematów kreatora kadłubów (demo); liczby ze starego zakresu bez zmian
  'dom:src/3d/sector/zoneViewDev.js': 5, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — lekka strona strefy narzędzi; liczby ze starego zakresu bez zmian
  'gpu:src/3d/hallGas/hallGasProbe.js': 2, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — sonda gazu hali K-7 narzędzia hala-gaz-e1.mjs; liczby ze starego zakresu bez zmian
  'gpu:src/3d/hullDesign/hullComposer.js': 1, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — kompozytor kreatora kadłubów (demo); liczby ze starego zakresu bez zmian
  'gpu:src/3d/planetGen/planetGenFiles.js': 1, // 2026-12-13 krok 0 nowej gry: korzenie strażnika = gra.html + strony dem + cały kod obrazu (dawniej index.html starej gry) — mapy planet z plików (demo generatora planet); liczby ze starego zakresu bez zmian
  'random:src/3d/planet3d.assets.js': 7 // 2026-10-25 nowy warp, etap W2: −1 — faza Luny z węzła gry (systemMap), nie z Math.random
};

const graf = grafGry();
const wynik = szewRenderu(repo, { graf });

function przekroczenia(w) {
  const out = [];
  for (const [k, n] of Object.entries(w.liczniki)) {
    const sufit = SUFITY[k] ?? 0;
    if (n > sufit) out.push(`${k}: ${n} > ${sufit}\n    ${(w.szczegoly.miejsca[k] || []).slice(-8).join('\n    ')}`);
  }
  return out;
}

test('szew renderu: liczniki nie rosną ponad sufity', (t) => {
  const zle = przekroczenia(wynik);
  assert.deepEqual(zle, [], `szew renderu urósł (sufit w tests/szewRenderu.test.mjs — podnieść tylko z powodem):\n  ${zle.join('\n  ')}`);
  const nizej = Object.entries(SUFITY).filter(([k, s]) => (wynik.liczniki[k] || 0) < s).map(([k, s]) => `${k} ${wynik.liczniki[k] || 0}/${s}`);
  if (nizej.length) t.diagnostic(`poniżej sufitu (można obniżyć): ${nizej.join(', ')}`);
});

test('szew renderu: każdy moduł symulacji importowany przez render ma klasę A–E', () => {
  const bez = Object.keys(wynik.liczniki).filter((k) => k.startsWith('import:')).map((k) => k.slice(7)).filter((m) => !/^[A-E]$/.test(KLASY_IMPORTOW[m] || ''));
  assert.deepEqual(bez, [], 'nowy moduł symulacji importowany przez render — wpis w KLASY_IMPORTOW (scripts/webgpu/szewRenderu.mjs)');
  for (const k of Object.keys(SUFITY)) if (k.startsWith('import:')) assert.ok(KLASY_IMPORTOW[k.slice(7)], `sufit bez klasy: ${k}`);
});

test('szew renderu: strażnik łapie window.ship w src/3d i nowy import src/game z renderu (kopia w pamięci)', () => {
  const plik = 'src/3d/core3d.js';
  const text = readFileSync(join(repo, plik), 'utf8');
  const zmieniony = `import { stepDecay120 } from '../game/stepDecay.js';\n${text}\nexport const __szewProba = () => [window.ship, stepDecay120];\n`;
  const w = szewRenderu(repo, { graf, nadpisz: { [plik]: zmieniony } });
  const zle = przekroczenia(w).map((s) => s.split(':').slice(0, 2).join(':'));
  assert.ok(zle.includes('okno:ship'), `window.ship nie złapane: ${zle.join(', ')}`);
  assert.ok(zle.includes('import:src/game/stepDecay.js'), `nowy import nie złapany: ${zle.join(', ')}`);
  assert.equal((w.liczniki['okno:ship'] || 0) - (wynik.liczniki['okno:ship'] || 0), 1);
});
