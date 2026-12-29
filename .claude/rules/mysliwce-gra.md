---
paths:
  - "src/okrety-szkielet/mysliwce/**"
  - "src/gra/mysliwce/**"
  - "src/ai/fighterBrain.js"
  - "tests/mysliwce*.test.mjs"
  - "tests/lodMaszynMarsa.test.mjs"
  - "scripts/mysliwce-mars-gry.mjs"
  - "scripts/blender/mars/eskadra/**"
---

# Nowa gra: myśliwce i bombowce — eskadry pod Z, wrogie maszyny, walka w 3D

> Reguła obszaru. Dawny system (mózg, pilot, role, karty, obraz) — reguła `mysliwce`; rdzeń nowej gry i jego granica — `gra-3d`;
> pula pocisków i tarcze — `walka-3d`, `tarcze`. Pomiary — `docs/nowa-gra/MYSLIWCE-2026-12-15.md`. Stan w czasie teraźniejszym.

## Stan (2026-12-15; słowa użytkownika: „myśliwce i bombowce klawisz Z”)

- F2 → „Modele floty (LOD)” obejmuje także myśliwiec, przechwytujący, bombowiec i torpedowiec.
  Auto wybiera szczegółowość każdej maszyny z jej średnicy w pikselach CSS (54 i 20 px, histereza ±12%).
  Osobna partia na rodzaj i używany poziom, materiał wspólny. Szturmowy i kanonierka zachowują bryły
  proceduralne. Liczniki `__gra.mysliwce.stan().obraz.f3d.lod` w kolejności 0/1/2. Tymczasowe wymuszanie
  poziomów służy ocenie progów. Przy wymuszeniu LOD 0,5 kadłubów maszyny używają LOD 0.
  Wypiek i zasady przełącznika w regule `gra-3d`.

- MASZYNY MARSA: okręt zbudowany przez Marsa (klucz modelu kończy się na `-mars` — `okretMarsa` w `mysliwce.js`; dziś
  `supercapital-mars`, po wpięciu też pancernik, niszczyciel, fregata) wypuszcza myśliwiec F-21 i bombowiec B-06 Marsa — jako
  gracz (F2 „Okręt gracza” = Mars, Z) i jako okręt z AI po stronie piratów (F2 „Wróg wypuszcza myśliwce”; okręt z AI innej
  strony maszyn nie wypuszcza — jak każdy nosiciel). Rdzeń daje rekordowi flagę MARS (`FLAGI_MASZYNY.MARS`, z nosiciela przy
  starcie z wyrzutni; narzędzia — `wrogaEskadra({ mars: true })`); logika, broń i promień trafień maszyny bez zmian. Obraz
  (`MASZYNY_MARSA` w `obraz.js`): myśliwiec, przechwytujący i szturmowy → myśliwiec Marsa (rodzaj ramki 6, promień 12),
  bombowiec, torpedowiec i kanonierka → bombowiec Marsa (rodzaj 7, promień 16). Malowanie Marsa to części palety z barw
  materiałów `Mars • *` (`FIGHTER_PART.MARS_*`, czerwone pasy stałe — bez akcentu strony i bez czerwieni piratów; strona
  widać w barwie dysz i kresek), lampy `led` / `lod` / `bialy` → lampa czerwona / błękitna / biała. Ten sam materiał i
  układ atrybutów (jeden pipeline); partie Marsa powstają tylko z modelem (`fighterGeometryRegistered`), bez pliku rodzaj
  Marsa rysują partie maszyny TN tej roli. Poziomy (trójkąty po teście widoczności; TN dla porównania — myśliwiec /
  przechwytujący / bombowiec / torpedowiec): myśliwiec Marsa 4452 / 1664 / 646 (TN 2660–3101 / 1560–1788 / 368–458),
  bombowiec Marsa 6581 / 1929 / 1051 (TN 4161–4688 / 1930–2078 / 478–572) — ≤ 2× najcięższej maszyny TN roli na każdym
  poziomie, strażnik `tests/lodMaszynMarsa.test.mjs`. Progi jak u maszyn TN (`LOD_MASZYN`: średnica 54 i 20 px CSS,
  histereza ±12%), wymuszenie F2 `lodFloty`. Pełny model sceny Blendera (90 / 260 tys. trójkątów) gra nie używa.
  ODTWORZENIE PLIKÓW: `node scripts/mysliwce-mars-gry.mjs --blender [--podglad=<katalog PNG>]` — Blender w tle
  (`scripts/blender/mars/eskadra/scena.py -- mysliwiec|bombowiec lod`, ~3 s) składa z BRYŁ generatora trzy poziomy gry
  (`oddalenie.py`, `LIMITY`: styl 1 — bryły z detalami, 2 — sylwetka z detalami, 3 — sama sylwetka: mniej wręg kadłuba
  i owiewki, bez pylonów, ramek i wnętrza zamkniętej komory) do `.tmp/blender/eskadra-mars/eksport/<maszyna>-mars-lod{0,1,2}.glb`
  katalogu roboczego, potem konwersja drogą maszyn TN (`konwertujMaszyne`, bez odchudzania, dysze z obiektów `Dysza •`,
  środek i promień z LOD 0 wspólne dla poziomów) → `assets/fighters3d/{fighter,bomber}-mars.bin` (+ `modele.json`) i
  `assets/lod3d/{fighter,bomber}-mars-lod{1,2}.bin`. Klapy komory bombowca zamknięte, wieża grzbietowa stała (jak TN).
  W przeglądarce: `node scripts/webgpu/gra-zrzuty.mjs --sceny mysliwceMars [--query okretGracza=supercapital-mars]`
  (okręt Marsa z AI, Z gracza, eskadra bombowców Marsa; zbliżenia auto i LOD 0 / 1 / 2, liczby `f3d.lod`; kod 1 — brak
  maszyn Marsa, auto bez zmiany poziomu, pipeline w klatce); koszt wobec TN — `--sceny mysliwcePomiar --marka mars`
  (te same eskadry z `wrogaEskadra({ mars })`, przebiegi po kolei z i bez `--marka`).
- CO GRACZ MA (`/gra.html`): Z — START z hangarów Atlasa (sześć wyrzutni, kolejka co 0,26 s na wyrzutnię, katapulta burtą,
  klin przy burcie) → ESKORTA (cele do 6 km, nie dalej niż 8 km od Atlasa) → Z: ATAK (cel z namiaru T / celów wskazanych
  pierwszy — `ctx.celeWalki`, 16 km) → Z: POWRÓT (lądowanie w wyrzutniach startu) → Z: ESKORTA…; po wylądowaniu wszystkich
  przy POWROCIE — bezczynne, następne Z startuje to, co jest w HANGARACH. HANGARY (decyzja prowadzącego 2026-12-15:
  „straty nie uzupełniają się od ręki”): zapas na wyrzutnię (`Mysliwce.zapas`), wylądowana maszyna wraca do zapasu,
  zniszczona i zostawiona w skoku — strata; ODBUDOWA: jedna maszyna na wyrzutnię co `MYSLIWCE.odbudowaS` = 15 s, gdy
  wyrzutni brakuje (pojemność − zapas − w locie − w kolejce); puste hangary — Z: „HANGARY PUSTE — ODBUDOWA TRWA”
  (`WYNIK_Z.PUSTE_HANGARY`); F9 — hangary pełne; ZMIANA SKŁADU — zapas = pojemność − w locie − w kolejce (maszyny
  poza hangarem zostają swoje, nic się nie dubluje). J — klawisz deweloperski: wroga eskadra
  6 km przed dziobem. Przełączniki F2 (na żywo): „Myśliwce” wł. / wył., „Skład hangarów Atlasa” (6 × myśliwce /
  4 × myśliwce + 2 × bombowce — domyślnie), „Wróg wypuszcza myśliwce” (okręt piratów z AI — F3 — wypuszcza partię
  maszyn z burt, gdy wróg jest w 12 km; skład dawnego `CARRIER_WING_MIX.pirate`: przechwytujące, kanonierka, bombowiec,
  myśliwiec, torpedowiec). Stan eskadr stoi przy klawiszu Z na pasie walki („Eskorta 54”),
  komunikaty nad taśmą broni (`ctx.komunikatWalki`).
- PRZENIESIONE, NIE NAPISANE OD NOWA: mózg (`src/ai/fighterBrain.js` — dawny `fighterAI.js` z decyzjami bez zmian; świat
  przez obiekt `SW`, `ustawSwiatMozgu`; `fighterAI.js` to dziś cienka warstwa starej gry: `window` → `SW`, testy `fighter*`
  bit w bit), pilot (`fighterFlight.js` bez zmian), karty eskadr, geometria startu (`fighterLaunch.js`), spadek bomb
  (`bombFallTime`), obraz (`src/3d/fighters/` — partie na rodzaj, modele z Blendera). DOPISKI W MÓZGU tylko za polami świata,
  których stara gra nie podaje (bit w bit): `SW.altRef` — wysokość odniesienia maszyny (nosiciel): przelot, lądowanie,
  start, przezbrojenie, środek pasa kotła i podejście od dołu liczą się względem niej (okręty nowej gry latają na różnych
  wysokościach); `SW.guardDeadZone` — szyk ZBIEŻNY: dolot do miejsca w szyku najwyżej √(przeciążenie · odległość / 2)
  względem lidera, w 60 j. od miejsca — lot z liderem (dawny regulator przy stojącym nosicielu krążył wokół miejsca
  ~500 j. — ~40 zawrotek / min; po zmianie ~3).
- RDZEŃ (`src/okrety-szkielet/mysliwce/`, czysty, worker): `mysliwce.js` — `Mysliwce` na scenie (`sc.mysliwce`): PULA obiektów
  maszyn (512, jeden kształt — leniwe pola mózgu i pilota zadeklarowane z góry `POLA_LENIWE`; zerowanie ich na
  `undefined` przy ponownym użyciu obiektu robiło pola ogólne i każdy zapis liczby pakował ją na stercie), mózg w takcie
  20 Hz (`ticksAt120(6)`, faza z numeru slotu), pilot i całkowanie co krok, siatka maszyn (2D, kubełki z łańcuchem,
  współrzędne komórek całkowite `| 0`), kolejka startów, wrogie nosiciele, widoki okrętów dla mózgu, migawka. Krok po walce
  (`ScenaSzkieletu.krok`: trafienia pocisków tego kroku już na maszynach), przed bombami. `swiatMozgu.js` — adapter `SW`:
  siatka AI, strony (`ai/strony.js`), geometria celu z obrysu mapy wysokości, punkt nad kadłubem = komórka mapy z bryłą
  (prawdziwa bryła zamiast dawnego pasa sprite'a), wybór i ocena celu (kopie `aiPickBestTarget` / `scoreAiTarget` /
  `getLeadAim` — `aiUtils.js` publikuje się przez `window`), separacja par maszyn w 3D, broń, lądowanie, bomby, losowanie
  (`prng` sceny). `hangary.js` — wyrzutnie z danych kadłuba (niżej).
- UKŁAD MÓZGU: x, y — fizyka; z — nad poziomem walki (`sc.poziom`, reguła `poziom-walki`); sufit pilota = `LOT_3D.granicaZ` + 600 (ustawia
  rdzeń w `FIGHTER_FLIGHT_TUNE.altCeil` — moduł pilota wspólny, ale stara gra liczy w innym procesie). Okręt dla mózgu =
  WIDOK (`_widoki`, obiekt trwały na id): środek obrysu, kurs ramy M, półosie obrysu, pas wysokości z obrysu i ramy
  (`__hullBand` w kształcie `hullBandOf`), prędkość ciała, `isCapitalShip`. WRAK — widok neutralny (nie cel, dalej
  przeszkoda prześwitu); okręt BIERNY (bez AI, nie gracz) — cel tylko wskazany (jak automat dział, `aktywny`).
- HANGARY: Atlas nie ma w danych z Blendera części „hangar”. Wyrzutnie z WNĘK BURTOWYCH (`czesc__wneka-*`, 76 ścian wnęk
  maszynowni za płytami): rozpiętość wnęk wzdłuż kadłuba w trzech pasmach, w każdym paśmie na każdej burcie wnęka najdalej
  od osi — Atlas: x ≈ 544 / 45 / −251…−370 j. ramy M, |y| ≈ 156 / 228 / 285 j. (6 wyrzutni, 3 na burtę, jak dawne 6
  hardpointów `hangar`). Okręt bez wnęk (Bellator, Iron Skull, frachtowiec) — skrajne komórki mapy wysokości w pasmach
  środkowej połowy kadłuba. Punkt lądowania — wyrzutnia startu za burtą (`__tubeLocal`, względem środka obrysu).
- BROŃ przez pulę walki (`walka.js`: `pociskZewnetrzny`, `wiazkaZewnetrzna` — laser przechwytujących, `rakietaZewnetrzna` —
  Żądło / Grom / torpeda lotnicza; cel rakiety — okręt i punkt w jego ramie M albo maszyna `rakCel = −2 − slot`,
  `bombaZewnetrzna`): te same trafienia w pole i płyty co pociski wież, te same efekty obrazu. Pocisk maszyny niesie stronę
  (`Walka.stronaP` — jedno pole strony każdego pocisku, rakiety i wiązki; pocisk maszyny = broń z kartą `mountType: 'fighter'`,
  tablica `BRON_MASZYN` w `walka.js` — nie strzelec −1, który mają też pociski testowe) — przechodzi przez okręty i maszyny niewrogie (dawne `friendlyFire.js`), trafia maszyny wroga kulą w RUCHU
  WZGLĘDNYM (`Mysliwce.trafOdcinek` — maszyny ruszają się w kroku po walce: p → p + v·DT); okręt bliżej na odcinku wygrywa.
  Działka maszyn (kategoria `ciws`) w OKRĘTY — 20% obrażeń karty (`bronOkretu`; decyzja użytkownika 2026-12-03), maszyna
  w maszynę — pełne. Pociski wież okrętów maszyn nie trafiają (działa główne nie biorą myśliwców — decyzja użytkownika;
  obrona punktowa — kontrakt małych celów, niżej).
  CEL WSKAZANY (namiar T, cele walki) KAŻDEJ strony jest celem maszyn gracza (decyzja prowadzącego 2026-12-15 — jak
  wieże): `SW.isEnemyUnit` przyjmuje widok z `wskazany` dla `playerOwned`, `celNamiaru` nie wymaga wrogiej strony, pocisk
  maszyny gracza nie przelatuje przez okręt wskazany (`Mysliwce.wskazany(id)` w `_zderzenie`). Pocisk maszyny w okręt z
  polem: liczniki `walka.licz.maszynySpodPola` / `maszynyPrzezDziure` / `maszynyBezPola` — spod pola (początek odcinka już
  w polu) 0,4–1% trafień w kadłub (Node, atak na Bellatora z tarczą, 40 s) — przelot przez pole zostaje bez zmian.
  Celowanie: wyprzedzenie 3D (`leadAim3D`) z prędkością względną, okręt —
  wysokość promienia nosa w pasie (`shipAimHeight`), rozrzut karty w dwóch osiach.
- BOMBOWCE: dawny nalot (`runBombRun`: oś kadłuba, prosty przelot NAD kadłubem, seria `bombsPerPass`, dobieg, nawrót,
  przezbrojenie przy nosicielu po zużyciu bomb). `SW.FighterBombs` = `Mysliwce.bomby`: punkt upadku (dawne `impactPoint`,
  spadek 3D) i zrzut — bomba to pocisk puli walki z PRZYSPIESZENIEM ku kadłubowi (`Walka.az`, ±720 j/s², tor dokładny w
  kroku), rozrzut karty; trafienie tą samą drogą co pociski: pole, płyty (wybuch 34 j. — `bronOkretu`, kategoria `bomb`),
  belki, rdzeń reaktora przez wnętrzności (`tRdzenia`). Pomiar (Node, 12 bombowców na Bellatora, 30 s): z tarczą 68 bomb —
  60 w kadłub, 1 w pole (pole zbiły wcześniej działka), bez tarczy 64 / 68. Torpedowiec (torpeda — rakieta puli walki
  w okręt) i kanonierka (orbita, wieżyczka) działają tymi samymi drogami (wrogi nosiciel je wypuszcza). RAKIETY I TORPEDY
  MASZYN lecą lotem `rakietyLot.js` z parametrami maszyn (`Walka._parMaszyny`: bez zimnego wyrzutu, wachlarza salwy
  okrętowej, kluczenia i łuku przelotowego — zapłon od razu; torpeda ze skrętem 22°/s po wachlarzu 30° uciekała w bok),
  punkt celu w okręcie — ŚRODEK GRUBOŚCI KADŁUBA z mapy wysokości pod celowanym punktem (wysokość z pasu całego obrysu
  wisiała nad niskim pokładem i rakieta wybuchała w próżni); dawny profil zejścia torpedy `torpedoDescentVz` — nie przeniesiony
  (prawdziwa bryła zamiast pasa).
- Maszyny wroga wybierają gracza według `duchSceny` jak okręty. W ręcznym hipercruise gracz pozostaje celem także przy
  dużej prędkości, gdy jego własne maszyny wracają do hangaru.
- STYKI: SKOK / HIPERCRUISE GRACZA (decyzja prowadzącej 2026-12-15, zmieniona w przeglądzie rund 2–3; `_stanSkoku`:
  1 — rozkaz TRAVEL TO ze skokiem albo hipercruise'em (`naped.podroz`, już w obrocie przed nim), ładowanie skoku, rozruch
  hipercruise'u; 2 — duch napędu): POWRÓT od rozkazu podróży (raz; napęd na maszyny nie czeka — ładowanie skoku trwa tylko
  0,8 s, `driveModes.js` `chargeTime`; obrót TRAVEL TO daje maszynom czas), w skoku maszyny, które nie wylądowały, ZNIKAJĄ
  (zdarzenie `ZD_TYP.ZNIKNIECIE`; obraz — błysk GLINT i mała fala, ~0,45 s) i WRACAJĄ DO HANGARU BEZ STRATY (test na prawdziwym
  automacie napędu: ten sam krok skoku z maszynami i bez),
  kolejka startów gracza wraca do zapasu; Z w ładowaniu i w skoku — „W SKOKU NIE STARTUJĄ”; zniszczony nosiciel gracza — maszyny zostają w szyku przy wraku (widok neutralny), Z nie wydaje
  POWROTU; zniszczony nosiciel wroga — jego maszyny walczą dalej bez nosiciela (przezbrojenie w kręgu — dawne `rearmTimeAlone`);
  reset sceny (F9) = świeża scena: maszyny, kolejka, losowanie (`prng` tym samym ziarnem), numery maszyn, kolejność wolnych
  slotów, hangary pełne (przełączniki zostają; test „F9: przebieg po resecie = świeża scena”). PONOWNE UŻYCIE SLOTU: rakieta
  na maszynę niesie (slot, generacja) — `punktMaszyny(slot, gen, out)`, maszyna z nową generacją nie przejmuje rakiety (leci na
  ostatni punkt); `_nowa` czyści u innych maszyn `target`, `forceTarget`, `squad.leader` i `__threat` wskazujące obiekt.
  Rakieta trafiająca maszynę wprost: obrażenia trafienia raz, wybuch pomija trafiony slot (`wybuch(…, pomin)`). Kamera walki (kadr bitwy) maszyn nie śledzi — liczy
  tylko okręty.
- MIGAWKA (`zbierzMysliwce` / `zastosujMysliwce`, pole `mysliwce` pakietu kroku): rekord `POLA_MASZYNY` (17 liczb: id,
  pozycja świata, prędkość, kurs, przechył z ω · v / przeciążenie × 65°, rodzaj, strona, hp, stan, flagi, nosiciel,
  pochylenie, ciąg), zdarzenia (`ZD_MYS`: start, lądowanie, śmierć, zniknięcie), `gracz` — Float64Array 8 (w locie, w kolejce,
  pełny skład, rozkaz, wrogie, w hangarach, numer i kod wyniku Z), przełączniki, liczniki (co 30 kroków i przy zdarzeniach —
  lustro trzyma ostatnie);
  lustro: `sc.mysliwce.lustro`. Pakiet walki niesie stronę pocisku (`stronaP`) — obraz bomb w barwie strony. Rakiety i torpedy maszyn rysuje
  obraz myśliwców (korpus) i receptura `WeaponFx` (płomień); `ObrazRakiet` (smugi rakiet okrętowych) je pomija.
- STRONA (`src/gra/mysliwce/`): `modul.js` (Z, J, przełączniki, cele walki → rozkaz `cele`, wynik Z → komunikat,
  ENCJE INTERFEJSU — `ctx.encjeDodatkowe` → OSOBNA lista interfejsu `sw.maszyny` (nie `npcs`): radar (klin myśliwca —
  `env.npcs` składane z obu list w rytmie radaru) i małe romby przy wrogich maszynach (sojusznicze — bez); NAMIAR T / Tab, skan X,
  `SensorSystem` i znaczniki krawędzi — tylko okręty (decyzja prowadzącego 2026-12-15; strażnik `fighter` w
  `moznaNamierzyc` i `encjaPodKursorem`); encje klatki w dwóch tablicach na zmianę (zniknięcia z poprzedniej, bez
  iteracji mapy), cele walki porównane liczbami (bez klucza tekstowego)), `obraz.js` (partie
  `sharedFighters3D` z ramką `createFighterFrame`: pozycja na chwilę obrazu p + v·(czas obrazu − czas kroku), NAJMNIEJSZY
  promień na ekranie 5 px CSS liczony w perspektywie z odległości od oka; KRESKI — jedna siatka `LineSegments` addytywna:
  wskazówka wysokości do płaszczyzny gry z krzyżykiem u stopy (alfa 0,13, blednięcie w tłumie ponad 12 maszyn) i ślad
  0,07 s lotu — wysyłka zakresami `zakresyWysylki.js`, bez DynamicDrawUsage; bomby w locie — partia bomb; śmierć —
  `WeaponFx.impact` rakiety maszyn; zniknięcie w skoku — `WeaponFx.glint`). Obraz walki (`efekty.js`) pomija bomby
  w pociskach, a ich trafienie rysuje `WeaponFx.bombBlast`. OBRAZ BRONI MASZYN (`EFEKTY_MASZYN` w `efekty.js`; budżet
  pełnych błysków i trafień `WeaponFx` — 48 na klatkę — zostaje wieżom okrętów): działka — pełny błysk i trafienie co 4.,
  reszta tani błysk (`WeaponFx.cheapMuzzleAt` / `cheapImpactAt` — jeden GLOW, bez świateł i budżetu); laser — impuls bez
  błysku wylotu (receptura dokładała światło siatki na każdy impuls); iskry fizyczne trafień działek i lasera co 4., rakiet,
  torped i bomb ≤ 30 (`iskryStrzalu(…, nMaks)`); strzał bez okrętu nie szuka okrętu (`okrety.find`). Hak narzędzi
  `ustaw({ tanieEfekty })` — A/B w jednym przebiegu.
- KRESKI OKRĘTÓW (decyzja użytkownika 2026-12-16: „zostawic kreski i dodac kreski do statkow”): każdy okręt (gracz
  i pozostałe) ma w TEJ SAMEJ siatce co kreski maszyn (`obraz.js`, zero dodatkowych rysunków, odcinki okrętów pierwsze —
  miejsce 64 × 3 odcinki zarezerwowane przed maszynami) kreskę od środka kadłuba do poziomu walki (`L.zRef`, bez
  lustra maszyn — z gracza przy starcie) i znak u stopy: odcinek wzdłuż kursu (0,32 długości kadłuba ku dziobowi, 0,18 ku
  rufie) i poprzeczkę w stopie (± 0,06 długości). Czysta część `kreski.js` (`kreskaOkretu`, `progKreski`, `barwaKreski`,
  `napedBlokujeKreski`; test `tests/kreskiWysokosci.test.mjs`). Pozycja i kurs z RAMY OBRAZU (`okr3d.obrazy[i].rama` — chwila
  obrazu), strona przez `stronaInterfejsu` (gracz / sojusznik — niebieska jak maszyny, wróg — czerwona, neutralny —
  bursztyn 0,9 / 0,66 / 0,34); jasność addytywnie pion 0,2, stopa 0,32 × barwa (pod progiem bloomu). PRÓG: |Δz| ≤ pół
  wysokości kadłuba (obrys z0–z1) + 10 j. — bez kreski, potem smoothstep na max(30 j., 0,6 · pół wysokości). Zniszczony
  (`ok.zniszczony`) i gracz ukryty (`pokazGracza`) — bez kreski; w skoku i hipercruisie gracza (ładowanie, lot, rampa,
  rozruch — jak blokada kadru bitwy) kreski okrętów gasną wykładniczo (τ 0,25 s), kreski maszyn bez zmian. Bez
  przełącznika F2. Hak `ukryj({ kreski })` chowa wszystkie kreski; `stan().obraz`: `odcinkiOkretow`, `okretyZKreska`.
  Nad Planetą 21 kreska gracza gaśnie razem z przejściem na lokalny pion (310–160 km).
  Wysokość i prześwit podaje panel lotu. Płaszczyzna startowa w kosmosie jest tu poza kadrem.
  Koszt (scena `kreski` narzędzia — pomiar na zamrożonym obrazie): `docs/nowa-gra/MYSLIWCE-2026-12-15.md`, „Kreski okrętów”.
- KOSZT (Node, 54 maszyny w eskorcie / kotle): część maszyn kroku ~0,15–0,45 ms (mózg ~0,1–0,3 ms, pilot ~0,05–0,13 ms);
  ostrzał 54 maszyn w kadłub: walka do ~2–3,5 ms w krokach z wieloma trafieniami w płyty (prawo trafienia `strzal` +
  belki — koszt na trafienie, nie maszyn). Alokacje: pilot, siatka, separacja, trafienia — 0 (pilot zależnie od JIT 0 albo
  ~48 B na maszynę); DŁUG: mózg ~600 B na takt (dawny mózg pakuje liczby — `Math.hypot`, wyniki niewklejonych funkcji;
  wspólny ze starą grą) — 20 Hz × 54 maszyny ≈ 650 KB/s śmieci w workerze; zdejmuje go przepisanie gorących funkcji mózgu na
  bufory (zmiana starej gry — testy `fighter*` bit w bit). Pakiet migawki maszyn powstaje co krok (paczka niesie kilka kroków),
  bufory idą `transfer` (`buforyMysliwcow`), nie kopią. Pomiar strony: scena
  `mysliwcePomiar` (`docs/nowa-gra/MYSLIWCE-2026-12-15.md`): 1600 × 900 — krok fizyki 0,16 → 0,58 ms (0 → 12 eskadr), GPU
  0,8 → 3,5 ms; 5120 × 1440 (headless) — krok < 1 ms przy 98 maszynach, GPU rośnie z efektami broni w kotle.
- MAŁE CELE (obrona punktowa — `walka/maleCele.js`, reguła `obrona-punktowa-gra`): każda maszyna w locie jest w rejestrze
  sceny (`sc.walka.male`, rodzaj MYSLIWIEC): `_maleCele` po ruchu kroku — nowa `dodaj` (strona, promień, hp, nosiciel,
  cel = id atakowanego okrętu — jego PD bierze ją pierwszą), żywa `przesun` (świat), `ustawHp` i `cel` co krok; wcielenie
  slotu `f.malyGen`; `_zwolnij` / `wyczysc` — `usun`. JEDNA PRAWDA hp: `f.hp` — trafienia innych broni idą w nie (rejestr
  dostaje je przez `ustawHp`), trafienie PD rejestr odejmuje u siebie, a obsługa trafienia (`_trafionaPd`) to samo w
  `f.hp`; obsługa śmierci (`_zestrzelonaPd`) zapomina slot, maszyna ginie w kroku maszyn (zdarzenie, strata hangaru).
  Obsługi zapina `_podlaczMale` przy zmianie rejestru (nowy po każdym resecie). Zapalnik zbliżeniowy CIWS w maszyny —
  rejestru. Rakiety i torpedy MASZYN są małymi celami (`rakietaZewnetrzna` → `dodaj` RAKIETA, cel — okręt) — PD celu je
  zestrzeliwuje. Działka maszyn rakiet nie biją (mózg ich nie celuje). Liczby (Node, ~50 maszyn, 19 × CIWS Atlasa + 6
  × Bellatora, 20 s): 12 maszyn i 8 rakiet maszyn zestrzelonych, 0 trafień PD w maszyny własnej strony (`licz.pdWlasne`),
  krok fizyki 0,83 → 0,88 ms, walka 0,46 → 0,52 ms. Dawne wejścia kontraktu zostają: `stanMalegoCelu(slot, out)`,
  `przyjmijObrazenia(slot, n)`, `punktMaszyny(slot, gen, out)`.
- WROGIE NOSICIELE MAJĄ HANGAR jak gracz (decyzja prowadzącej 2026-12-15): `ok.__hangar.zapas` (zatoki × maszyny na zatokę
  = 8), start bierze z zapasu, wylądowana wraca, strata — odbudowa po jednej maszynie na zatokę co `odbudowaS` (15 s;
  `licz.odbudowaneWroga`).
- BOMBY MASZYN maszyn nie trafiają (`walka.js`: pocisk z `az` ≠ 0 pomija `trafOdcinek` — spada na okręt). Maszyna z hp ≤ 0
  (zestrzelona w tym kroku walki) nie łapie dalszych pocisków (`trafOdcinek`, `przyjmijObrazenia`). Obrażenia działek
  maszyn w okręty: 20% tylko kategoria `ciws` (Szerszeń, Taran, działko obronne); laser przechwytującego (`beam`) i działko
  kanonierki (`autocannon`) — pełne (jak w starej grze; balans oceni użytkownik).
- LASER MASZYN rysuje wspólna ścieżka wiązek modułu walki (`efekty.js`, sesja obrony punktowej: impuls `pdLaser` z końca
  wiązki zdarzenia strzału, trafienie receptury wiązki) — rdzeń daje `ZD_STRZAL` z końcem i `ZD_TRAF` rodzaju WIAZKA.
- REJESTR MAŁYCH CELÓW: pula maszyn 512 + rakiety 512 = 1024 = `MALE_CELE.maks` — dziś się nie przepełni; dołożenie bomb
  (albo większej puli) do rejestru wymaga podniesienia limitu. `licz.pdWlasne` — trafienie PD od okrętu niewrogiego, który
  NIE jest celem maszyny (ma być 0); okręt wskazany (neutralny / sojuszniczy) atakowany przez maszyny gracza broni się —
  `licz.pdObrona`.
- NALOT (sondy przeglądu prowadzącej, Node; balans — decyzja użytkownika): 54 myśliwce gracza na Bellatora (6 CIWS) — po
  40 s strata 13 maszyn (24%), Bellator −1316 płyt i dalej działa; 9 wrogich myśliwców na Atlasa (19 CIWS) — 6 zabitych
  w 5 s, wszystkie w 15 s, Atlas bez strat płyt; 6 wrogich bombowców — wszystkie w 5 s, ani jednej bomby.
- ZNANE BRAKI: PRZEŚWIT przy okręcie ROZBITYM na części — widok i mapa wysokości idą z ramy M ciała głównego: część odcięta,
  która odpływa, nie jest dla mózgu przeszkodą (maszyna może przez nią przelecieć), a miejsce po niej dalej jest „bryłą”.
  Pas bez przechyłu (`__hullBand` z obrysu) wystarcza do wyboru wysokości przelotu, bo sam test „nad kadłubem” liczy się
  w ramie M (z przechyłem i pochyleniem okrętu); okręt mocno przechylony (> ~30°) ma pas niższy niż prawdziwa burta — do
  poprawy, gdy AI okrętów zacznie się przechylać. Dawny płomień i dym rakiet (`RocketFx`) — rakiety maszyn rysują korpus w partii rakiet (`obraz.js`, jak
  dawne `fillFighterMissileFrame`) i smugę pocisku walki; błysk pola wyrzutni przy starcie / lądowaniu i dźwięk; malowanie wieżyczki kanonierki (kąt
  0); pilotowanie maszyny przez gracza (Backspace) nie przeniesione; bomby maszyn nie są małymi celami (obrona punktowa bomb nie zestrzeliwuje — rozstrzygnięcie
  sesji prowadzącej); łączenie impulsów tarcz od działek maszyn — po rundzie 4 tarcz.
- SPRAWDZENIE: `node --test tests/mysliwceRdzen.test.mjs tests/mysliwceAlokacje.test.mjs` (wyrzutnie, Z: start → eskorta →
  atak → powrót i lądowanie, prześwit — maszyny poza bryłą okrętów z mapy wysokości, cel z namiaru, IFF, kocioł bez
  „szału” < 8 zawrotek / min, wrogi nosiciel, skok i reset, migawka, determinizm, bombowce z tarczą i bez; alokacje), stare
  testy `fighter*` (bit w bit); w `mysliwceRdzen` też: wybuch raz, slot z generacją, F9 = świeża scena, hangary i odbudowa,
  skok (POWRÓT w ładowaniu, zniknięcie w skoku), cel wskazany neutralny, prześwit przy Bellatorze z AI w ruchu; w
  `graInterfejs` — T / Tab w kotle biorą okręt, radar widzi maszyny; `mysliwceAlokacje` to strażnik progów (nie „zero”); strona — `node scripts/webgpu/gra-zrzuty.mjs --sceny mysliwce --tarcze wl --out .tmp/gra-mys`
  (prawdziwe Z / J, zrzuty 70–74 z kamery zablokowanej i wolnej, zbliżenie, liczby: trafienia w pole i płyty Bellatora,
  lądowania, zawrotki, T / Tab w kotle prawdziwymi klawiszami; kod 1 — brak startu, Bellator bez trafień, brak lądowań, namiar
  na maszynie, pipeline w klatce) i `--sceny mysliwcePomiar [--eskadry 0,2,6,12] [--efekty pelne,tanie] [--ab 1] [--pomiarS 8]
  [--rozm 5120x1440]` (5120 × 1440 — po zgłoszeniu sesji prowadzącej).


> Reguła obszaru (podział AGENTS.md, 2026-10-19). Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Odnośnik „§ X” = nagłówek sekcji w tej albo innej regule (`grep -rn "## X" .claude/rules`). Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/`.
