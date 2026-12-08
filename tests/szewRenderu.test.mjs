// Strażnik szwu gra ↔ warstwa renderu (RW-01, docs/PLAN-render-worker.md § 2, § 4 Etap 0).
//
// Zapadka liczników z scripts/webgpu/szewRenderu.mjs: każdy licznik ≤ sufit, klucz bez sufitu = 0. Liczba może spaść
// (sufit wolno wtedy obniżyć — nie trzeba), nie może wzrosnąć bez wpisu z powodem przy sufice (komentarz w tej linii:
// data, zadanie, dlaczego). Nowy import z renderu do src/game / src/ai = także wpis w KLASY_IMPORTOW (klasa A–E).
// Obecne liczby: `node scripts/webgpu/szewRenderu.mjs` (podsumowanie), `--sufity` (blok niżej), `--json plik` (miejsca).
// Sufity z 2026-10-15 (stan main 45431670; liczby 2026-10-07 dla porównania — PLAN § 2 „2026-10-15 vs 2026-10-07”).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { szewRenderu, grafGry, KLASY_IMPORTOW } from '../scripts/webgpu/szewRenderu.mjs';
import { repo } from '../scripts/webgpu/grafGry.mjs';

const SUFITY = {
  'gpu:src/3d/woksele/solver.js': 8, // 2026-11-06 wiązane woksele w grze: siedem odczytów stanu z GPU tylko w testach silnika (odczyt, odczytLekki), a ósmy to rzadki odczyt liczników kubełków upadku (odczytGinie, co 0,25 s tylko po HP 0, sam obraz uderzeń)
  // index.html → render, per grupa (§ 2.1)
  'index:aktualizacja': 123, // 2026-12-02 myśliwce 3D, etap E2: +1 — obraz maszyn i bomb w trybie off (sharedFighters3D().update obok kapsuł; ramkę — mgła, soczewka, maskowanie, kadr — składa gra w src/game/fighterRenderFrame.js; worker — sam z bloku fighters), dawny rysunek kanwy (sprite, bomby) tylko za ?mysliwce2d=1; 2026-11-11 czujniki w grze (czujka na PPM, granice wykrycia, kontakty): +1 — obraz czujników w trybie off (Czujniki.submit obok SpaceGas.submit — widok liczy strona w src/ui/czujkaView.js; worker — sam z bloku czujniki); 2026-11-10 scalenie kapsuł ratunkowych (E22 K2) z E24: +1 — obraz kapsuł w trybie off (sharedEscapePods3D().update obok sharedLootContainers3D: kadłubki, lampy i płomienie; worker — sam z bloku pods); na gałęzi kapsuł mieścił się w zapasie sufitu (118 przy 119); 2026-11-08 E24 (górnicy i złomiarze NPC w bańce): +1 — obraz pracy w trybie off (TrafficWork3D.update obok sharedLootContainers3D: drony i lasery górników w MiningView pasa, palniki, iskry i wiązka holu złomiarzy; worker — sam z bloku trafficWork); 2026-10-27 kontenery-łup K2: +1 — obraz paczek, lampek i wiązki w trybie off (sharedLootContainers3D().update obok sharedPortCargo3D; worker — sam z bloku loot); 2026-10-23 E14 (doki portów bez ringu): +1 — budowle doków w trybie off (updatePortDocks3D obok ShipProxyBatch3D.drawList; worker — sam z bloku portDocks); 2026-10-22 E12 (przeładunek w portach): +2 — obraz przeładunku w trybie off (sharedPortCargo3D().update przed ShipProxyBatch3D.drawList; worker — sam z bloku cargoOps); 2026-10-22 E6 (bańka ruchu v2): +1 — proxy statków ruchu w trybie off (ShipProxyBatch3D.drawList przed updateHexShips3D; worker — sam z bloku traffic); 2026-10-22 scalenie E2 + E11: 103 + 7 (E2, przesunięcie) + 4 (E11, gaz przestrzeni — wejście klatki i kadłuby do SpaceGas w trybie off / inline); 2026-10-22 E2 (jedna ekonomia): przesunięcie między grupami, nie wzrost — te same odwołania startów misji z kryjówką i stocznią piratów (attachPirateStation3D, mainScene3D, initWorld3D) przestały być osiągalne z physicsStep po usunięciu updateStationEconomies → UI stacji, więc narzędzie liczy je jako aktualizację, nie zdarzenie / zapytanie: aktualizacja +7, zdarzenie −4, zapytanie −3 (suma sufitów bez zmian); 2026-10-19 scena „Wojna” — bitwa w głębi: +2 — obraz tłumu nad i pod płaszczyzną gry i planety w głębi (src/3d/warBackdrop/) w trybie off / inline wołany po wyrwach bazy (warunek i wywołanie; worker — sam z bloku warBackdrop); 2026-10-19 wyrwy bazy piratów: +2 — obraz wyrw (dekompresja, pożary — src/3d/pirateBaseVents3D.js) w trybie off / inline wołany po kadłubach (warunek i wywołanie; worker — sam z bloku pirateVents); 2026-10-16 RW-11b krok 1: +4 — stacje (warunek i wywołanie) i mostki (Bridge3D, BridgeFx3D) drugi raz w gałęzi luster za fazą begin (D4); RW-11a/b: +4 — gałąź luster `?szew=inline` (drugie wywołania updateHexShips3D, syncShipModels3D, updateShields3D na listach luster + most Turret2D.recordsFor lustra → obiekt gry, do bloku TURRETS); RW-11c: +1 rejestracja bloku migawki gasObst (createGasObstBlock — szew do workera, nie render); wcześniej 90 zmierzone po scaleniu RW-28 (harmonogram warpa w grze — zapytania i zdarzenia do WarpNurt zeszły; +1 konfiguracja i +1 dane za dekoder WARP_*) z main (RW-10, RW-22)
  'index:dane': 18, // 2026-10-16 zmierzone po scaleniu RW-28 (harmonogram warpa w grze — zapytania i zdarzenia do WarpNurt zeszły; +1 konfiguracja i +1 dane za dekoder WARP_*) z main (RW-10, RW-22)
  'index:konfiguracja': 164, // 2026-12-03 geometria okrętów (opcja grafiki): +1 — setShipGeometryQuality w applyGraphicsSettings (modele strony w trybie off; worker dostaje pole rekordu obrazu gfxRenderRecord); 2026-10-25 nowy warp, etap W: −1 — hak WarpNurt.onShake strony zniknął (wstrząsy warpa zgłasza gra — src/game/warpShakes.js); 2026-10-22 gaz przestrzeni (E11): +2 — uchwyty konsoli (window.SpaceGas, strojenie okna i map) jak HallDust; 2026-10-19 scena „Wojna” — bitwa w głębi: +4 — tworzenie obrazu (uchwyt, fabryka, Core3D, warunek Core3D.noDevice: tylko gdy rysuje strona — tryb off / inline; w workerze tworzy go render.worker.js); 2026-10-19 baza piratów: +4 — tworzenie obrazu wyrw przy fabryce wybuchów (uchwyt, fabryka, Core3D, reżyser wybuchów — tryb off / inline; dekompresja i pożary); +1 — instalacja dekodera ROCK_IMPACT na czytelniku strumienia rozkazów (installRockImpactCommands, wzór installExplosionCommands; w workerze ten sam dekoder w makeReader); 2026-10-16 RW-41c: +1 — preset pierwszego uruchomienia z adaptera workera (Core3D.configureQuality na stronie, strona bez urządzenia); RW-40a: +2 — skala renderu i MSAA strony (Core3D.renderScale, Core3D.msaaBoot) do workera przy starcie trybu worker; wcześniej 151 zmierzone po scaleniu RW-28 (harmonogram warpa w grze — zapytania i zdarzenia do WarpNurt zeszły; +1 konfiguracja i +1 dane za dekoder WARP_*) z main (RW-10, RW-22)
  'index:zapytanie': 21, // 2026-10-22 E2 (jedna ekonomia): przesunięcie między grupami, nie wzrost — te same odwołania startów misji z kryjówką i stocznią piratów (attachPirateStation3D, mainScene3D, initWorld3D) przestały być osiągalne z physicsStep po usunięciu updateStationEconomies → UI stacji, więc narzędzie liczy je jako aktualizację, nie zdarzenie / zapytanie: aktualizacja +7, zdarzenie −4, zapytanie −3 (suma sufitów bez zmian); 2026-10-16 zmierzone po scaleniu RW-28 (harmonogram warpa w grze — zapytania i zdarzenia do WarpNurt zeszły; +1 konfiguracja i +1 dane za dekoder WARP_*) z main (RW-10, RW-22)
  'index:zdarzenie': 18, // 2026-10-22 E2 (jedna ekonomia): przesunięcie między grupami, nie wzrost — te same odwołania startów misji z kryjówką i stocznią piratów (attachPirateStation3D, mainScene3D, initWorld3D) przestały być osiągalne z physicsStep po usunięciu updateStationEconomies → UI stacji, więc narzędzie liczy je jako aktualizację, nie zdarzenie / zapytanie: aktualizacja +7, zdarzenie −4, zapytanie −3 (suma sufitów bez zmian); 2026-10-16 zmierzone po scaleniu RW-28 (harmonogram warpa w grze — zapytania i zdarzenia do WarpNurt zeszły; +1 konfiguracja i +1 dane za dekoder WARP_*) z main (RW-10, RW-22)
  // importy render → src/game / src/ai (lista dozwolona; klasy A–E w KLASY_IMPORTOW, § 2.2)
  'import:src/game/asteroidBeltField.js': 1,
  'import:src/game/asteroidFieldLight.js': 1,
  'import:src/game/asteroidGiants.js': 1,
  'import:src/game/asteroidMining.js': 1, // 2026-10-15 RW-25/27/24: rozgrywka pasa, ringu i bazy po stronie gry
  'import:src/game/asteroidMiningRig.js': 1, // 2026-10-15 RW-25/27/24: rozgrywka pasa, ringu i bazy po stronie gry
  'import:src/game/asteroidRockKinds.js': 5,
  'import:src/game/asteroidRotation.js': 2,
  'import:src/game/asteroidShapeRadius.js': 1, // 2026-10-15 RW-25: promień kształtów banku skał — jedno źródło arytmetyki fizyki skał (gra) i banku (render), klasa A
  'import:src/game/asteroidStorms.js': 3,
  'import:src/game/beamBand3D.js': 1,
  'import:src/game/beltPlayZ.js': 1, // 2026-10-15 RW-25: głębokość skał pasma PLAY — wspólna dla platformy wydobywczej (gra) i warstwy PLAY (obraz), klasa A
  'import:src/game/cargoPortOps.js': 1,
  'import:src/game/carrierVelocity.js': 16, // 2026-12-03 −1 — src/vfx/canvasParticleSystem.js usunięty (kanwa 2D → 3D); 2026-11-11 łuki przy ranach zasilanych okrętów (src/3d/powerArcsFx3D.js): nośnik łuku, iskier i błysku = kadłub w pozie renderu (ActiveCarrier / writeCarrier jak łuki agonii mostka), klasa B
  'import:src/game/cloakLook.js': 8,
  'import:src/game/coldWrecks.js': 1,
  'import:src/game/cometNucleus.js': 1,
  'import:src/game/comets.js': 1,
  'import:src/game/coreModel.js': 3,
  'import:src/game/engineIgnition.js': 4, // 2026-12-04 żar dysz modelu: +1 — shipModels3DGame.js gasi wnętrza dysz (E_ENGINE, materiał `zar` modeli z Blendera) za mocą strugi z automatu zapłonu (enginePlumeScale na lustrze `engineIgn`, ta sama czysta funkcja co struga MAIN), klasa A
  'import:src/game/fxRandomGame.js': 1, // 2026-10-15 RW-20 (rw-bronie): strumień losowy gry dla modułów kanwy wątku głównego (collisionSparks; canvasParticleSystem usunięty 2026-12-03)
  'import:src/game/haloRingPlanets.js': 2,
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
  'import:src/game/sector/index.js': 4, // 2026-11-24 strefa międzygwiezdna w Core3D (etap 1B mapy gwiezdnej): src/3d/sector/ (zoneImage, zoneFleets, zoneBakes, zoneView) — sektor z ziarna w workerze (generateSector, createFleets — te same funkcje co gra), stałe obrazu (klasy gwiazd, położenie burzy, skład floty, poziomy eksploracji, ZONE) — czyste dane i matematyka sektora, klasa A
  'import:src/game/shipPower.js': 6, // 2026-12-04 modele okrętów z Blendera: +1 — shipModels3DGame.js liczy kanały zasilania (okna mostka, rdzeń, lampy palety modelu — mostek i obudowa reaktora są w geometrii modelu, dawne bridge3D / reactor3D przy nim schowane) tą samą czystą funkcją shipPowerLook na lustrze `shipPower { state, t }`, klasa A; 2026-11-11 łuki przy ranach (powerArcsFx3D.js): +1 — iskrzy tylko okręt w PRACY (shipPowerOn na lustrze `shipPower { state, t }`); 2026-11-11 lampki gotowości wież: +1 — src/vfx/turret2D.js (rekordy wież liczy GRA, RW-26) pyta shipPowerOn o kod lampki (wyłączony okręt — bez lampki, akcenty wież przygaszone), klasa A; 2026-11-11 stan zasilania okrętu: bridge3D.js (okna mostka i lampy awaryjne), engineVfxSystem.js (płomyk dyżurny i żar dysz wyłączonego okrętu), hexShips3D.js liczy kanały świateł kadłuba (fala od reaktora, lampy pokładowe, nawigacyjne, migotanie) z SAMEGO stanu i czasu fazy z lustra — czysta funkcja shipPowerLook, ta sama co w grze, klasa A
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
  'import:src/game/warpDrive.js': 4, // 2026-12-08 kilwater jednostek (src/3d/warp/kilwater/kilwaterJednostek.js, etap B): +1 — profil wlotu przylotu NPC (sampleWarpRush — prędkość strug z osi rejestru gry, jak arrivals.js), czysta funkcja, klasa A; 2026-12-08 kilwater skoku gracza (src/3d/warp/kilwater/kilwaterGracza.js): +1 — oś odlotu gry (createWarpDeparture — punkt skoku wiru zbierania), wielkość okrętu (warpSizeScale) i profil rampy wyjścia (sampleWarpExitRamp — prędkość strug przy wyjściu) z tych samych czystych funkcji co gra, klasa A; 2026-10-16 RW-28: warpNurt.js nie planuje już przylotów (oś — rejestr gry)
  'import:src/game/warpTraffic.js': 3, // 2026-10-16 RW-28: osie przylotu / odlotu, wymiary kadłuba i paleta WARP z rejestru ruchu warpa gry — czyste funkcje (obraz bierze oś, harmonogramu nie rusza), klasa A
  'import:src/game/weaponAim.js': 1,
  'import:src/game/weaponFeel.js': 2,
  'import:src/game/weaponShotBus.js': 1,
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
  'gpu:src/3d/gas/gasGrid.js': 5,
  'gpu:src/3d/haloRing/haloRingWorldGen.js': 1,
  'gpu:src/3d/shield3D.js': 2,
  'gpu:src/3d/tsl/zapisF16.js': 2,
  'gpu:src/3d/swarm/swarmSim.js': 1, // 2026-10-22 E12: odczyt stanu dronów dla wieży roju (SwarmReadback — pierścień MAP_READ, asynchronicznie, bez czekania w klatce; worker renderu)
  'gpu:src/3d/sector/zoneBakes.js': 1, // 2026-11-24 strefa międzygwiezdna (etap 1B): eksport pikseli wypieku do plików public/assets/strefa (ZoneBakes.exportPixels — narzędzie scripts/webgpu/strefa-wypiek.mjs i porównanie w strefa-obraz-gra.mjs); gra go nie woła
  'gpu:src/3d/skybake/skyBaker.js': 1, // 2026-11-24 strefa międzygwiezdna (etap 1B): wypiekacz nieba w grze (tło i mgławice strefy, src/3d/sector/zoneBakes.js) — odczyt to eksport PNG narzędzia nieba (exportPixels), gra go nie woła
  'gpu:src/3d/planetGen/planetGenBaker.js': 3, // 2026-11-24 układy proceduralne w grze (planetGenGame.js): wypiek planet układu RAZ przy starcie — odczyt prób (kwantyle) i wejścia spływu wody (jeden na układ, asynchronicznie, na ekranie ładowania); trzeci (pole regionu) — tylko planeta z bliska, gra go nie woła
  // Math.random w renderze (RW-20)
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
