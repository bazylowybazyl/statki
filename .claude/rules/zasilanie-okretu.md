---
paths:
  - "src/game/shipPower.js"
  - "src/okrety-szkielet/naped/*.js"
  - "src/3d/okretySzkielet/zasilanie.js"
  - "src/game/hullPower.js"
  - "src/game/gasCover.js"
  - "src/game/shipAlarms.js"
  - "src/data/shipDeckLights.js"
  - "scripts/lampy-pokladowe.mjs"
  - "tests/shipPower.test.mjs"
  - "tests/powerSignature.test.mjs"
  - "tests/shipDeckLights.test.mjs"
  - "tests/zasilanie*.test.mjs"
---

# Zasilanie okrętu: włącz / wyłącz, sygnatura i gaz, lampy pokładowe, alarmy, prąd z siatki belek, reflektor dziobowy

> STAN 2026-12-13: opis wpięcia w starą grę jest historyczny (tag `checkpoint-stara-gra-2026-12-13`); nowa gra — `docs/PLAN-nowa-gra-3d.md`.

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i pomiary — do `docs/`.

## Nowa gra 3D

- Gracz zaczyna z działającym reaktorem i silnikami. Minus (także numeryczny) albo przycisk pod licznikiem przełącza zasilanie. Klawisz 0 (także numeryczny) przełącza same silniki główne. Stan w kokpicie pochodzi z lustra fizyki.
- W workerze rozkaz `zasilanie('okret' | 'silniki', wl?, id?)` zwraca, czy zmienił stan. Brak `wl` przełącza, brak `id` wybiera gracza. Narzędzia strony mają `__gra.naped.zasilanie(wl?, id?)` i `__gra.naped.silniki(wl?, id?)`. Ten sam cykl ma NPC, mózg nie przełącza go sam.
- `krokZasilania` w `src/okrety-szkielet/naped/zasilanie.js` wywołuje oba automaty raz na krok fizyki przed lotem. Pauza zatrzymuje zegary. Migawka przenosi w `ramy` pola `shipPower { state, t, serial }` i `engineIgn { state, t, serial, hot }` na każdy okręt. Lustro zachowuje tożsamość obu obiektów. Obraz opisuje reguła `gra-3d` w części „ZASILANIE I DYSZE”.
- Zimny start uruchamia silniki automatycznie przy pierwszym przekroczeniu `powerAllowsEngines` (3,5 s). Od tego kroku działa też sterowanie boczne, obrotem i pionem. Po 1,4 s dymu następuje 0,7 s narastania strugi. Systemy ruszają po 5 s od włączenia, główny ciąg po 5,6 s. Ponowne włączenie w gaszeniu zaczyna rozruch od końca rozjarzania reaktora. Osobny gorący zapłon silników omija dym.
- Odcięcie zasilania od razu blokuje stery, stabilizację, AI, wieże, salwy, PD, bomby, skan X, tarczę i jej odbudowę oraz starty i odbudowę myśliwców. Pociski i maszyny już w locie zostają. Kadłub dryfuje. Gaszenie silników trwa 1 s, okrętu 2 s. Zasięg wykrycia przez AI i pasywne czujniki zależy od sygnatury celu (`powerSignatureMul`), czujniki gracza w gaszeniu i po wyłączeniu działają z mocą `powerSensorMul`.
- AKCENTY WIEŻ (kreski Valkyrie, pierścienie laserów, lampki Hydry i CIWS, żar w lufach Aquili) wiszą na obwodach lamp kadłuba. `ZasilanieObrazu.mocObwodu(x, nr płyty)` daje wieży jasność lampy stojącej w tym samym miejscu: gaśnie i wraca falą od reaktora, w rozruchu migocze. Wieże wraku i wieża oderwana od kadłuba są ciemne. Błyski i smugi strzałów od zasilania nie zależą. Każda rodzina wież dostaje to sama (`wieze3D.js`, reguła `walka-3d`). Wieże Iron Skulla nie mają świecących farb.
- PLATFORMA TORU (reguła `tor-ringu`) gasi okręt przy wpięciu i włącza go przed puszczeniem. Klawisz − odmawia wtedy z komunikatem (`blokadaZasilania` w
  `tor.js`, sprawdza worker). `ustawZasilanie(sc, ok, wl)` ustawia stan od razu, bez gaszenia i rozruchu.
- Sprawdzenie cyklu, blokad, komend napędu, zmian sygnatury i odczytu w kokpicie obejmuje `node --test tests/zasilanieGry.test.mjs tests/shipPower.test.mjs tests/engineIgnition.test.mjs`, świateł kadłuba i wież — `tests/zasilanieObraz.test.mjs tests/zasilanieWiez.test.mjs`.

## Decyzje użytkownika (2026-11-11)

- Okręt da się włączyć i wyłączyć; wyłączony wygląda inaczej i ma mniejszą sygnaturę radarową.
- Wyłączenie gasi WSZYSTKO NARAZ: silniki MAIN i SIDE, tarczę, broń z obroną punktową, systemy F, skan X, hangary, drony, maskowanie, wydobycie, zbiórkę i reflektor.
- Sygnatura spada TAK SZYBKO JAK GASZENIE (nie 15 s). Scenariusz: „ktoś cię goni, wchodzisz w chmurę gazową, wyłączasz i jest cisza”.
- NPC dostaje tę samą OPCJĘ (`ShipPower.off / on`), żaden mózg jej dziś nie używa. Używa jej fabuła: okręty w doku bazy piratów (misja 1) stoją wyłączone do alarmu (reguła `fabula`; `storyPowerNpc` / `storyPowerOnNow` w `index.html`). Flaga `__powerManualIgnite` — rozruch NPC NIE odpala silników sam (zapłon robi właściciel, np. zegar wodowania).
- Obraz czujników (`sensorPicture`, czujka i granice w grze) liczy zasilanie jak AI: moc × `powerSensorMul`, ślad × `powerSignatureMul` × reflektor (adaptery w bloku „ZASIĘG RADARÓW” `index.html`).
- Wieże bez zasilania przestają strzelać (część kadłuba odcięta od komory reaktora).
- Przyjęte: lampy pokładowe (mini lampy oświetlające kadłub — mostek, reaktor, broń, hangary), alarmy (jeden naraz, po kilku sekundach ciszej), migotanie świateł przy trafieniu dużego kalibru, reflektor dziobowy za myszą (podnosi sygnaturę), lampki gotowości przy wieżach, czerwone światło bojowe floty, reflektory podejścia w K-7, miganie lamp zatok przed wyrzutem kapsuł, iskry przy ranach zasilanej części.

## Stan zasilania (`src/game/shipPower.js`, czysty)

- Automat na encji `shipPower { state, t, serial }`: PRACA → GASZENIE (`shutdownTime` 2 s) → WYŁ. → ROZRUCH (`startupTime` 5 s) → PRACA. Encja bez stanu = PRACA. Strojenie `SHIP_POWER_TUNE`.
- Bramki rozgrywki: `shipPowerOn` — systemy (broń, PD, tarcza, F, skan, hangary, drony) tylko w PRACY; `powerAllowsEngines` — silniki od `enginesAt` (70%) rozruchu; `powerSignatureMul` — 1 w pracy i rozruchu, w gaszeniu gładko do `offSignature` 0,3; `powerSensorMul` — wyłączony ma tylko czujniki bierne (× 0,6).
- KANAŁY ŚWIATEŁ z samego stanu i czasu fazy: `shipPowerLook(state, t, out)` — `front` (czoło fali od reaktora: lampa w odległości d świeci przy d ≤ front, `powerWaveAt`), `reactor`, `bridge`, `flood`, `flicker`, `nav`, `emergency`, `level`. Ta sama funkcja liczy po stronie gry i renderu — do workera idą dwie liczby (ENT `PWR_STATE`, `PWR_T`).
- WYŁĄCZNIK W KOKPICIE (prośba użytkownika 2026-11-11: „dodaj do UI pod licznik wyłącznik”): przycisk `#pwrSwitch` pod odczytem prędkości w kopule licznika (`src/ui/cockpitUI.js`, styl `.power-switch` w `assets/css/cockpit-ui.css`) — klik = klawisz − (`dispatchGameKey('Minus')`, te same bramki), stan z `sysData` (`power`, `powerLeft`): PRACA zielona, ROZRUCH z odliczaniem i GASZENIE bursztynowe (miga), WYŁ. czerwona. Kokpit żyje w shadow DOM — narzędzia sięgają po przycisk przez `cockpitUI.els.pwrSwitch`.
- Gra (`index.html`, blok „ZASILANIE OKRĘTU”): klawisz − (`ship.power`), `PlayerPower` / `ShipPower` w konsoli, `stepPlayerPower` w `physicsStep` przed autopilotem i silnikami. Wyłączenie (`entityPowerDownEffects`) gasi silniki (`shutdownEngine`), zakłada tarczy wymuszenie z własnością zasilania (`__powerShieldOff` — wymuszeń sceny dźwięków i konsoli nie zdejmuje), kasuje TRAVEL, autopilot, ładowanie warpa, dopalacz, skan, maskowanie, wydobycie, torpedy, kolejkę startów myśliwców, drony i superbroń. Koniec rozruchu zdejmuje tarczy wymuszenie; NPC sam odpala silniki od `enginesAt`.
- Lot wyłączonego gracza (`_unpowered` w `physicsStep`): wejście dysz zerowane, stabilizator, tłumik C, hamowanie obrotu i regulator prędkości bez mocy — okręt dryfuje (opór liniowy świata zostaje). NPC wyłączony (`npcStep`): bez mózgu, broni i modelu lotu — dryf jak hulk, `aiOffStepEligible` go pomija.
- Bramki broni: `env.canFire` kierowania ogniem, `_fireSpecialGroup`, ładowanie specjali, Hexlance, rakiety, torpedy, `ciwsStep` (po `syncThreats` — bufory rakiet czytają też NPC), energia, hangary, drony R, zbiórka, F, skan, tryby (maskowanie, wydobycie, torpedy, hipercruise), dopalacz, TRAVEL; zabezpieczenie na końcu — `fireWeaponCore` (strzelec z `shipPower` bez pracy). NPC — `processAutonomousWeapons` (`capitalAI.js`).

## Sygnatura i osłona gazu (prawdziwe wykrywanie)

- `fleetAwareness.js`: hak `setAwarenessSignatureHook(fn)` — gra liczy `__sigMul` bytu raz na odświeżenie obrazu AI: zasilanie × osłona gazu × reflektor (`__spotSigMul`); `detectedBy` mnoży zasięg przez `__sigMul`. Bez haka i w stanie neutralnym mnożnik 1 — wykrywanie bit w bit jak dawniej.
- Mgła gracza (`fogOfWar.js`): koło wzroku × `__sigMul` bytu z podłogą `visionSigFloor` 0,5 (`fogPointVisibleMul`), strefy fabuły bez mnożnika.
- Osłona gazu (`src/game/gasCover.js`, `gasCoverAtGame` w index.html): obwiednia z pola pasa i pola ringu w budowie — ten sam wzór co wejście obrazu gazu (`sampleEnv`), nie zależy od kamery ani opcji grafiki; cienka mgła pasa ~0, gęste skupisko pełna osłona (sygnatura × 0,4). Chmury gazu są tylko w pasie asteroid i przy ringu Jowisza w budowie. Kanały wyżłobione przez okręty są tylko w obrazie (D7 planu gazów). Ścieżki AI, które nie pytają o wykrycie (wieże NPC w zasięgu broni, myśliwce, misja najemnika, uraza ruchu, `_detected` misji 1), mnożnika nie widzą — do decyzji przy wpięciu modelu czujników (reguła `zasieg-czujnikow`).

## Obraz

- Shader kadłuba (`hexShips3D.tsl.js`): slot `HullObjectStore` ma 25 vec4 — `uPowerA` (czoło fali, lampy, nawigacyjne, tryb bojowy) i `uPowerB` (migotanie, liczba WŁASNYCH lamp payloadu); własne lampy × kanał (reflektory × lampy, nawigacyjne × nav), cudze bez zmian. Wartości pisze `syncEntityPowerUniforms` (`hexShips3D.js`); tryb bojowy (światło bojowe floty albo alarm) przechodzi w 1,2 s. Proxy ruchu — stała praca.
- LAMPY POKŁADOWE: typ 4 w pętli lamp kadłuba — świeci w dół na blachę (plama `DECK_LIGHT_LOOK.spread` × promień), jasność = kanał lamp × fala od reaktora (`d` lampy) × migotanie świetlówki w rozruchu (siła z `uPowerB.x`, ziarno lampy), barwa rejs (ciepła biel) → bojowa przygaszona czerwień. Miejsca: `SHIP_DECK_LIGHTS` (`src/data/shipDeckLights.js`, generator `node scripts/lampy-pokladowe.mjs --zapisz [--podglad .tmp/lampy-pokladowe/podglad]`: mostek, reaktor, skupiska broni i hangarów, grzbiet; `d` — odległość od obudowy rdzenia), rodzaj `deck` bloku lamp (`shipLightRuntime.js`) po kluczu kadłuba z lamp nawigacyjnych (`navLightHullKeyOf` — marker z tabeli albo kopia po miejscu), tylko w payloadzie własnego kadłuba (bez billboardów i grup), mocowania jak inne lampy; okręt rysowany MODELEM 3D dostaje je jako światła siatki (`addShipDeckLights` — reguła `modele-3d`, „ŚWIATŁA WŁASNE MODELI W SIATCE”; te same miejsca, fala od reaktora i czerwień bojowa). Nowy kadłub albo sprite → przeliczyć tabelę (strażnik `tests/shipDeckLights.test.mjs`).
- Światła zewnętrzne (`entityPowerLightGain` w `shipLightRuntime.js`): billboardy i rozlew lamp nawigacyjnych × nav, reflektory i światło dookoła okrętu w pasie × kanał lamp, migotanie po trafieniu przygasza. Dysze SIDE i płomyk dyżurny MAIN wyłączonego okrętu gasną (`engineVfxSystem.js`, jak hulk).
- Okna mostka (`bridge3D.js`): poza utratą dowodzenia okno świeci, gdy kanał `bridge` przekroczy jego próg (ziarno okna — gasną i zapalają się po kolei), przy zapalaniu migocze; co ósme okno (`bridgeEmergencyWindow`) świeci słabo na czerwono, gdy okręt jest wyłączony; światło bojowe — okna na czerwono; stroboskopy × nav.
- MODELE 3D Z BLENDERA (2026-12-04; zgłoszenie użytkownika o wyłączonym Bellatorze w cieniu planety: „dużo rzeczy jest włączone — biało-zielone światełka, rdzeń na środku świeci, działko Yamato, mostek też się pali”): okręt rysowany modelem ma mostek, rdzeń reaktora i lampy W GEOMETRII (światła palety E_*), a dawny model mostka (`bridge3D`) i obudowa reaktora są przy nim schowane (`bridgeModelVisibility` = 0) — okna i lampy wyżej działają tylko na skórze sprite'a. Materiał modelu gasi światła palety kanałami stanu (`shipPowerEmission`, `SHIP_POWER_LOOK` w `src/3d/ships3d/shipMaterials3D.tsl.js`, opcja `power` wspólnych grafów `_sharedBase`): okna `E_WINDOW` — kanał mostka, każde okno przy swoim progu (ziarno z `positionGeometry` w komórce ~3 j.; gasną i zapalają się po kolei jak okna `bridge3D`), rdzeń `E_CYAN` / `E_TURQ` — kanał reaktora, lampy `E_WHITE` / `HANGAR` — kanał lamp, czerwone i zielone `E_RED` / `E_MINT` — nawigacyjne, reszta (żar dysz `E_AMBER`, pole siłowe `E_ICE`) — poziom fali, wnętrza dysz `E_ENGINE` bez zmian; wyłączony — ~12% okien świeci słabo na czerwono (lampa awaryjna), światło bojowe / alarm — okna na czerwono (przejście 1,2 s), migotanie (rozruch, trafienie dużego kalibru) — zaniki okien i lamp. Wektory per obiekt `userData.pwrA` / `pwrB` siatek egzemplarza (kadłub sztywny i skóra) pisze `syncEntityPower` (`shipModels3DGame.js`) z `shipPowerLook` — CIEMNOŚĆ kanałów (1 − kanał), więc praca = zera (pułapka 46: wektor zerowany w biegu ma startować od zer; rozgrzewka i obiekty bez danych — zera). Wrak — ciemny cały; utrata dowodzenia (hulk mostka) — okna gasną, zostaje lampa awaryjna. Kule lamp dawnych modeli z budowniczego (`lightMesh`) gasną z kanałami nav i lamp. Akcenty wież wyłączonego okrętu gasną do 0 (`TURRET_LAMP_TUNE.darkGlow`; resztka 0,06 była w cieniu planety widoczną kreską). Proxy ruchu v2 — stała praca (inny materiał). Żar dzwonów dysz modelu (`zar` → `E_ENGINE`) idzie za stanem silników, nie kanałami zasilania — reguła `silniki`, „ŻAR DZWONÓW DYSZ NA MODELU”.

## Alarmy (`src/game/shipAlarms.js`, blok „ALARMY OKRĘTU” w index.html)

- Szyna `ShipAlarm`: warunki co krok fizyki (`stepShipAlarmConditions` po `ciwsStep`): kadłub < 25%, rdzeń KRYTYCZNY / STOPIENIE, zapadnięcie tarczy, rakieta lub torpeda z namiarem na gracza (bufor PD i `rocketSystem3D.collectIncoming`), trafiony mostek (`lastLossAt`), świeże wykrycie przez piratów. Jeden alarm naraz (priorytet), `state.volume` po 4 s łagodnie do 0,35. Stan `ShipAlarm.state`, zdarzenia `ShipAlarm.on(fn)`; dźwięk podpina sesja dźwięków (szyna sama nic nie gra). Konsola `ShipAlarmDev.set(id, sek)`.
- Obraz: komunikat z etykietą ALARM, czerwona ramka ekranu (`drawShipAlarmFrame`, pod celownikiem), koguty — dwa obracające się reflektory w barwie alarmu nad osią kadłuba gracza (krok `Core3D.fx` „koguty alarmu” w `hexShips3D.js`, kod alarmu w migawce ENT `ALARM`), lampy pokładowe na czerwono.

## Prąd z siatki belek (`src/game/hullPower.js`)

- Maska zasilania węzłów: BFS od komory reaktora (komórki `cellX / cellY` rdzeni gospodarza; komora wybita do zera — od żywych sąsiadów komory) po belkach poszycia, wnętrza i grodzi — WRĘGI NIE PRZEWODZĄ (po rozpadzie żywe węzły ciała są zawsze spójne belkami, prąd liczy tylko „okablowanie”). Rdzeń odcięty z odłamem = cały okręt bez prądu. Kadłub bez rdzenia — null (wszystko zasilane). Pamięć per ciało, od nowa przy zmianie liczby żywych węzłów, żywych belek (gra) albo komór. Działa też na lustrze ciała w workerze (rdzenie na lustrze gospodarza — `applyCores`).
- Mocowania (`refreshHullMountSet(set, hull, byt)`): lampy i dysze w części bez prądu gasną — także rozgrywka dysz MAIN (`engineDamage.js`). Wieże: `hullPointPowered(byt, gniazdo, sx, sy)` (`hullMounts.js`) — NPC w `processAutonomousWeapons`, gracz w `skip` kierowania ogniem.
- Migotanie po trafieniu (`notePowerFlick` w `applyHexImpact`, od 240 obrażeń, gaśnie 1,4 / s czasu gry; ENT `PWR_FLICK`) — sam obraz.

## Światło bojowe floty i reflektor dziobowy

- `fleetCoordinator.js` (`markBattleLights`): członkowie strony w szyku bojowym mają `__battleLights` (ENT_FLAG2 `BATTLE_LIGHTS`); gracz — razem ze stroną sojuszniczą (`getFleetPhase('friendly').battle`).
- Reflektor dziobowy (klawisz ;, `PlayerSearchlight`): kąt ku kursorowi w łuku ± 60° od kursu z ograniczoną prędkością obrotu (`__spotAng` → ENT `SPOT_ANG`), sygnatura × 1,6, gaśnie bez zasilania; obraz — stożek w siatce świateł z dziobu (krok „szperacz dziobowy” w `hexShips3D.js`: kadłuby, skały, pył, gaz). Snop widać wszędzie — bryła 3D z modułu snopów (reguła `core3d`, „Snopy światła 3D”; w pyle pasa snop liczy ośrodek pasa); cień skał od reflektora — nie (reflektory dalekie pasa mają własny slot cienia).

## Pułapki

- Moc / zasięg światła siatki ≥ ~0,002 oświetlenie kadłubów v2 bierze za BŁYSK (zanik skupiony, × 0,45) — koguty i reflektor trzymają stosunek ~0,0016.
- Kod wycinający funkcje z index.html do piaskownicy testów (PD, wieże, ładowanie specjali, wygląd broni) potrzebuje zaślepek `playerPowered` / `playerPowerRefuse`.
- Harness ze `scene.cam` stawia kamerę w trybie RTS — akcje okrętu (−, 0, ;) są wtedy zablokowane bramką `gaNotRts`; narzędzia wołają `PlayerPower.toggle()`.

## Jak sprawdzić

- `node --test tests/shipPower.test.mjs tests/powerSignature.test.mjs tests/shipDeckLights.test.mjs tests/hullMounts.test.mjs tests/shipLightRuntime.test.mjs tests/zasilanieModelu.test.mjs` (ostatni — kanały modelu: praca = zera, wyłączony, rozruch, wrak, hulk, tryb bojowy; WGSL materiału z kanałami).
- W grze: `node scripts/webgpu/zasilanie-gra.mjs [--query renderWorker=1] [--out .tmp/webgpu/zasilanie-gra]` — wyłączenie, gaszenie, dryf, sygnatura, rozruch (zrzuty fali), praca, światło bojowe, alarm (koguty, ramka), reflektor, NPC wyłączony / włączony, MODELE W CIENIU PLANETY (zrzuty `9*`: Bellator i mostek flagowca — praca, wyłączony, rozruch), pipeline'y synchroniczne (ma być 0; tryb off ma 4 pipeline'y PMREM mapy otoczenia modeli także bez tej zmiany — A/B 2026-12-04).
