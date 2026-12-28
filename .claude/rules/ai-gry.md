---
paths:
  - "src/okrety-szkielet/ai/**"
  - "src/okrety-szkielet/swiat/floty.js"
  - "src/gra/ai/**"
  - "src/data/aiOkretow.js"
  - "src/ai/capitalAiTuning.js"
  - "tests/aiGry.test.mjs"
  - "tests/flotyGry.test.mjs"
  - "tests/aiGryAlokacje.test.mjs"
  - "tests/helpers/aiScena.mjs"
  - "tests/aiOdwrot.test.mjs"
---

# Nowa gra: AI okrętów — przeciwnik lata i strzela (krok 5 planu)

> Reguła obszaru. Plan: `docs/PLAN-nowa-gra-3d.md` (krok 5); audyt AI: `docs/nowa-gra/AUDYT-ai-2026-12-13.md`; rdzeń i jego
> granica: reguła `gra-3d`; wieże i pociski: reguła `walka-3d`. Stan i zasady w czasie teraźniejszym.

## Co gracz ma

- Wrogi okręt LATA tym samym modelem lotu co Atlas (stery, nie teleport), podchodzi na dystans bojowy, trzyma go na
  kotwiczonym namiarze z zygzakiem, ustawia się dziobem albo burtą według swoich wież, wisi 60 j. nad celem (gracz w górę
  albo w dół — idzie za nim w pionie), omija inne okręty i kule planet (strefa: kula z atmosferą albo płyta ringu + 700 j.),
  bez tarczy WALCZY DALEJ (odwrót na odbudowę ma tylko agresja „ostrożny” — sekcja niżej), aż stanie
  się wrakiem), strzela seriami
  z przerwami (Tempesty, baterie, rakiety od 1,2 km; obrona punktowa NIE jest bronią AI — bije sama małe cele, reguła
  `walka-3d`, § „Obrona punktowa”), traci wieże z płytami. Rozbity (próg wraku
  `ocenRozbicie`, brak nośności kadłuba lub zniszczenie reaktora) milknie i DRYFUJE z pędem. Gracz w skoku znika z wykrycia,
  po 3 s pamięci okręt odpuszcza i staje. W ręcznym hipercruise gracz pozostaje celem, również podczas hamowania.
- Klawisze deweloperskie: F3 — wrogi Bellator z AI 5 km przed dziobem (kolejne na zmianę w lewo i w prawo, co 900 j.),
  F1 — AI okrętów BOJOWYCH strony wroga wł. / wył. (`bojowyWrog`: piraci z działami / baterią; frachtowiec i TN zostają
  bierne — nie mają jeszcze zachowania ucieczki, decyzja sesji prowadzącej 12-14). F6 / F10 kroku 3 dalej dodają i usuwają
  kukły bez AI.
- „Kukły przy starcie” w F2 sterują bojowymi kukłami resetu po stronie wroga (`ok.kuklaResetu`) także po F9.
  W panelu bitwy pod [ gracz wybiera celność (niska, średnia, wysoka) i agresję (ostrożny, zwykły, agresywny).
  Oba wybory działają na żywo i korzystają ze wspólnego zapisu przełączników.
- STRONY (`src/okrety-szkielet/ai/strony.js`): gracz i TN kontra piraci, neutralny nikogo nie bije i nie jest celem AI.
  Kukły i okręty bez jawnej strony biorą ją z `STRONA_MODELU`. Złomiarze (Bellator, Hasta, Custos) oraz Iron Skull to domyślnie
  przeciwnicy (`piraci`), frachtowiec jest neutralny, Atlas, Pancernik TN, Niszczyciel TN i Velox to sojusznicy (`tn`).
  Wrogi Bellator ma w interfejsie stronę WRÓG (`e.wrogi`), ale nie flagę pirata (`isPirate` — tylko okręty
  pirackie z modelu: Iron Skull). Panel bitwy testowej przekazuje stronę jawnie (`dodajOkret(…, { strona: 'tn' })`, hak `ai.dodaj(model, { strona: 'tn' })`). Ogień
  gracza nie pyta o stronę. Interfejs (IFF, karta celu, radar, skan) bierze stronę z rdzenia (`stronaInterfejsu`
  w `src/gra/interfejs/encje.js`: piraci → wróg, TN → sojusznik).

## Bitwy testowe i posiłki (`[`)

- „Bitwa testowa” obok F2 (klawisz `[`; G należy do wezwań gracza, reguła `ekrany-gry`) otwiera panel `src/gra/ai/panelFlot.js`. „Dodaj okręt” przywołuje jedną jednostkę po wybranej
  stronie, „Skład flot” zmienia liczby niezależnie. Presety 1, 3, 5, 10, 15, 20, 25, 30 na stronę powtarzają po stronie gracza Pancernik TN,
  Niszczyciel TN i Velox, a po stronie wroga Bellatora, Hastę i Custosa. Od pięciu pierwsze miejsca zajmują Atlas i Iron Skull.
  0 zeruje oba składy. Frachtowiec TN M ma tylko obronę punktową i jest do wyboru
  ręcznie. Lista i sylwetki korzystają z wczytanych danych modeli. Gracz nie wchodzi w liczby flot.
- „Dodaj swoich” / „Dodaj wrogów” wzmacnia jedną stronę w biegu. Dodanie z panelu usuwa kukły startowe (ściągałyby
  ogień TN), zachowuje okręty dodane w biegu i gracza. „Nowa bitwa” stawia obie strony równocześnie na czystej
  scenie z graczem przy Ziemi, zamyka panel i zeruje okno pomiaru P. Pauza zostaje. F9 odtwarza zwykłą scenę z kukłami.
- Jeden rozkaz `F.floty({ tn, piraci, odNowa })` z listami kluczy. Worker wybiera miejsca na podstawie pozy gracza,
  promieni kadłubów i kul napędu (`swiat/floty.js`). Cały plan albo odmowa bez zmian. Limit panelu to 60 NPC i 120 000
  obiektów płyt łącznie z graczem, z zapasem na skróty. Lustro stosuje ten sam plan przed jedną migawką. Przy nowej
  bitwie obowiązują haki resetu i pełna paczka. Obraz zwalnia zakresy płyt z poprzedniej bitwy przed przydziałem nowych.
- `node --test tests/flotyGry.test.mjs` i `node scripts/webgpu/gra-zrzuty.mjs --sceny zmianaOkretu,floty --naStrone 30 --tarcze wl
  --out .tmp/gra-floty` sprawdzają ustawienie, posiłki w pauzie, ogień obu stron i reset.

## Rdzeń (czyste moduły, worker fizyki — granica: reguła `gra-3d`)

- `ai/ai.js` — `AiSceny` na scenie (`sc.ai`, tworzona RAZ w konstruktorze sceny: ustawienia i przełącznik kukieł
  przeżywają reset): rekord okrętu `ok.ai = { wl, zam, wej, lot, m, steruje }`, rozkazy, krok, migawka (`zbierzAi` /
  `zastosujAi`). Krok AI w `ScenaSzkieletu.krok` PRZED stabilizatorami kukieł: decyzje w takcie (`ticksAt120(12)` = co 6 kroków,
  faza `(krokSwiata + id) % takt` — mózgi rozłożone), pilot co krok. Okręt sterowany pilotem pomija stabilizator; w oknie styku
  OKRĘT ↔ OKRĘT (`ostatniStykOkretu`, taran — nie trafienie pociskiem) działa tłumik kukły (`stabilizuj(…, mocne)`).
- `ai/pilot.js` — stery z zamiaru (`steryZZamiaru`, czyste) → `krokLotu` (`lot.js`, tabela lotu kadłuba z
  `createDriveTransmission`, ta sama ścieżka co gracz: stan lotu z ciała, prędkość i ω.z z powrotem, poziomowanie, granica
  ± `LOT_3D.granicaZ` od poziomu walki — `poziom.js`, reguła `poziom-walki`). Prędkość zadana = prędkość punktu + dolot z hamowaniem tabeli
  (`decel × pilot.hamowanie`) + separacja; kurs: szybki lot dziobem naprzód, wolno — kurs bojowy, cofanie zostaje dziobem
  do wroga (`backFace` capitalAI); pion — regulator ku `zc` z `PION.trzymaj`. Pilot NIE pisze pozycji. Zamiar ma też `limit`
  (najwyższa prędkość zadana) i `wychyl` (ile dziób odchodzi od `face`): używa ich eskorta wezwanych okrętów, reszta ma ∞. Wezwany
  okręt po 1,2 s zwarcia steruje dalej, bo dwa stykające się kadłuby same by się nie rozeszły (reguła `ekrany-gry`, „Wezwania”).
- `ai/mozg.js` — DECYZJE capitalAI (`engageTarget` mózgu pancernika bez szyku) przez CZYSTĄ warstwę decyzji
  `src/ai/capitalAiTuning.js`: osobowość (`AI_PERSONALITIES`), dystans bojowy (`resolveCapitalIdealRange` — mediana
  skutecznych zasięgów broni `main` z wież modelu × osobowość, podłoga z promieni), pasmo trzymania (`resolveHoldRange`,
  z obiektem wyniku `out`), presja i odwrót (`updateCombatPressure` z tarczą okrętu — sekcja „Odwrót na odbudowę
  tarczy”), punkt na kotwiczonym
  namiarze (kotwica 6 s, zygzak `AI_OKRETOW.zygzak`), prędkość punktu = prędkość celu poza pasmem trzymania. Samego
  `capitalAI.js` rdzeń nie importuje (69 × `window`, klej starej gry) — algorytm `engageTarget` jest przepisany na „świat AI”
  (adapter `npc` z okrętu sceny); nowe zachowanie mózgu = najpierw `capitalAiTuning.js` (czysty), potem `mozg.js`.
  - KURS BOJOWY Z WIEŻ (`burtyModelu`, raz na model, `d._aiBurty`). Co 5° liczymy działa grup 1 i 2,
    które sięgają wspólnego punktu 2500 j. od osi okrętu i `AI_OKRETOW.nadCelem` poniżej niej.
    Dla obu pokładów obowiązuje lokalny zakres pochylenia i linia od wylotu lufy 0 (`wylotLufy`)
    na mapie ognia, tak jak przed spustem w `Walka._wieze`. Przy remisie wygrywa większa liczba
    ciężkich baterii. Dziób ma pierwszeństwo przy ≥ 75% najlepszej liczby dział, a przy symetrii
    wygrywa bliższa burta. Bellator walczy dziobem, Iron Skull pod kątem. Test w `aiGry` porównuje
    rzeczywiste salwy Iron Skulla na wprost i na kursie AI. Frachtowiec nie ma dział głównych.
  - WYSOKOŚĆ (`mozg.js`, `Z.zc`): nad graczem o `nadCelem`, a wobec okrętu AI w pół drogi między nim a poziomem walki. Dwa okręty AI, z których każdy chce być
    nad drugim, wspinałyby się inaczej razem do granicy 1000 j., a gracz zostawałby pod bitwą (test w `aiGry`).
  - WYBÓR CELU (dawne `aiPickTarget` z `index.html`): najbliższy działający okręt wrogiej strony w wykryciu, co 1,5–2 s.
  - ZASIĘG BRONI — JEDNO MIEJSCE (`zasiegBroni` / `zasiegSkuteczny` w `mozg.js`): LOT broni ŻYWYCH wież okrętu po
    nastawach walki — `sc.walka.lot(W.bron[i])` (mnożnik zasięgu pod 3D: reguła `walka-3d`, § „Zasięgi pod 3D”; pola `zasieg`,
    `predkosc`, pamięć po id broni) — ta sama droga, z której `walka.js` liczy życie pocisku, wyprzedzenie i bramkę
    `W.tylkoWZasiegu`; liczony w KAŻDEJ decyzji (`zasiegiWiez`, BEZ grupy OBRONA — CIWS / laser PD nie strzelają do okrętów,
    rozstrzygnięcie sesji prowadzącej 2026-12-15; dystans Bellatora bez zmian, ~6,27 tys. j.: największy w grupie → spust grupy i wzrok, mediana
    skutecznych zasięgów dział i baterii × osobowość → `npc.engageRange` → `resolveCapitalIdealRange`). Ani `B.zasieg`
    (karta, ×1 — mnożnik zmienia lot, nie rekord broni), ani karta gry (`MASTER_WEAPONS`). Rdzeń bez rozkazu `nastawyWalki`
    strzela ×1; gra wysyła nastawy gry (działa ×4, rakiety ×3 — decyzja użytkownika 12-14) przy starcie i po resecie — dystans
    bojowy Bellatora rośnie wtedy z ~1,9 tys. j. (×1) do ~3,2 tys. j. (×2) i ~6,3 tys. j. (×4; wzrok 1,3 × zasięg rakiet
    = 23,4 tys. j.).
  - OGIEŃ: cel wież = punkt na kadłubie celu w JEGO ramie M (środkowa część kadłuba) + błąd celności × odległość (nowy co
    serię — cała seria z tą samą poprawką); wyprzedzenie liczy wieża (`walka.js`). Spust grupy, gdy cel w zasięgu grupy;
    seria / przerwa z agresji; rakiety od `rakietyOd` (1,2 km) i nie przy ostrożnym. Wieża NPC strzela tylko na cel w swoim
    zasięgu (`W.tylkoWZasiegu`, `walka.js`).
- Zasilanie (reguła `zasilanie-okretu`) zatrzymuje pilota i decyzje przy zgaszonych silnikach. Zasięg zarówno wyszukania, jak i utrzymania kontaktu uwzględnia mnożnik sygnatury celu `powerSignatureMul`.
- WYKRYWANIE W RDZENIU (warunek reguły `interfejs-gry`: AI nie czyta skanu ani namiaru strony): okręt widzi okręt wrogiej
  strony bliżej niż jego WZROK (3D, pozy kroku fizyki): większe z (`AI_OKRETOW.wykrycie` 12 tys. j., 1,3 × największy
  zasięg jego żywej broni — wzrok dalej niż broń także przy mnożnikach zasięgu). O niewidoczności decyduje `duchSceny`
  (`wyj.duch && !wyj.reczny3D`). DOCELOWO: `SensorSystem` (`src/game/sensorSystem.js` — czujniki × sygnatura × osłona,
  reguła `zasieg-czujnikow`) jako czysty moduł rdzenia liczony w workerze na tych samych pozach; mózg pyta go w `wybierzCel`
  zamiast progu odległości (jedno miejsce), a skan / namiar strony czytają wynik z migawki — nie odwrotnie.
- WALKA (`walka.js`, dopiski kroku 5): okręt NPC, który przestał działać, nie strzela (`blokada`); gracz-duch nie dostaje
  trafień (`_zderzenie` pomija `_duch`); `W.tylkoWZasiegu`.
- PRZY RINGU TERRA NOVY (`ai/ring.js`, reguła `kolizje-ringu`): ściany ograniczają prędkość zadaną pilota i skręt, miasto jest dla AI bryłą, a zasłonięty cel
  wstrzymuje ogień. Działa tylko z kolizjami w ringu (`sc.ring`).
- USYPIANIE: pilot budzi ciało tylko pracą sterów (klawisz wciśnięty); okręt bez celu, który stoi w punkcie, zasypia i silnik
  belek go nie liczy (pomiar: `docs/nowa-gra/KROK5-ai-2026-12-14.md`).
- WRAK OKRĘTU Z WŁĄCZONYM AI dryfuje: wygaszanie ruchu poligonu (`POLIGON`) pomija okręty z `ok.ai.wl` (wrak z AI
  wyłączonym wygasa jak kukła; zostaje tłumienie liniowe silnika
  belek 0,02/s — jak każde ciało — i łagodne wygaszanie obrotu wraków).
- ROZKAZY (worker `ai(nazwa, …)`, strona `F.ai(nazwa, …)` — bez wyniku, z najbliższym krokiem): `wlacz(id, wl)`,
  `wszystkie(wl)` (bojowe strony wroga), `kukly(wl)` (bojowe kukły resetu teraz i po każdym resecie), `ustawienia({ celnosc, agresja })`,
  `strona(id, s)` (gracza nie). Okręt z AI w biegu: `dodajOkret(klucz, { …, strona, ai: true })` — lustro wykonuje to samo.
- MIGAWKA: pole `ai` pakietu kroku (Float64Array, 6 liczb na okręt w kolejności `sc.okrety`: indeks strony, AI wł., tryb
  `TRYB_AI`, id celu, odległość 3D do celu, wystrzały od powstania); lustro: `ok.strona`, `ok.aiStan` { wl, tryb, cel, odl },
  `ok.strzalyLicz`. Okręt ma pola `strona`, `ai`, `aiStan`, `ostatniStyk`, `ostatniStykOkretu`, `strzalyLicz` od
  konstruktora (jeden kształt obiektu). Zdarzeń kroku walki (`fiz.walka.zd`) moduł AI nie czyta — czytają je obraz walki i obraz tarcz, każdy po tożsamości pakietu (bez zerowania).
- TABELA `src/data/aiOkretow.js`: takt, wykrycie, pamięć, zmiana celu, `nadCelem`, zygzak, separacja (unik taranu),
  strefa kul planet (kule automatu napędu `sc.naped.kule` — tylko worker: większe z R + atmosfera i krawędzi płyty ringu
  `ring`, + 700 j.; NIE `rOmin` — ten ma zapas tras 2000 j., a start gry stoi 400 j. za `rOmin` Ziemi: wróg stawał w kanale
  między kukłami a strefą;
  kolejno: punkt zamiaru w strefie → na brzeg, prędkość punktu bez składowej w głąb; zamiar za kulą → punkt objazdu
  400 j. za brzegiem po stronie najbliższego punktu odcinka, cel za środkiem kuli — strona z pamięci okrętu; potem
  odpychanie z BEZWZGLĘDNEJ głębokości w strefie (/ 700 j., najwyżej × 2 limitu bojowego) liczonej z drogą hamowania
  przy ruchu ku kuli, ze składową styczną), odwrót (`odwrot`, `odwrotKadlub`, `odwrotZapas`, `odwrotWzrok`), pilot, poziomy
  celności i agresji. Prędkości i przyspieszenia lotu — tylko z tabeli lotu kadłuba (nie tutaj).
- DETERMINIZM: losowość mózgu z `prng` okrętu (ziarno z id); dwa przebiegi z tym samym ziarnem — bit w bit (test).

## Bez tarczy okręt walczy dalej; odwrót na odbudowę tylko „ostrożny” (decyzja użytkownika 2026-12-17)

- Słowa użytkownika po dużej bitwie: „uciekanie statków, jak nie mają tarczy, jest nużące […] wszyscy tylko uciekają, jak im
  tarcza padnie”. Agresja zwykła (domyślna) i agresywna: z pękniętą tarczą okręt zostaje na swoim dystansie bojowym i strzela,
  aż stanie się wrakiem. Odwrót ma tylko agresja z `odwrot: true` w `AI_AGRESJA` (ostrożny; panel bitwy „Przeciwnik: agresja”) —
  opis niżej dotyczy jej. Zmiana agresji w trakcie odwrotu kończy go od razu. Bitwa 4 na 4 w Node (150 s): czas w odwrocie
  57% → 0%, średnia odległość do celu 9,9 → 5,5 tys. j.

- Mózg podaje warstwie decyzji `npc.shield` = tarcza rdzenia (`ok.tarcza`: `val`, `max` — reguła `tarcze`, § „Nowa gra:
  tarcze 3D”) TYLKO przy włączonych tarczach sceny (`sc.tarczeWl`); bez tarczy (przełącznik „Tarcze” wył., model bez
  tarczy) `null` — odwrotu nie ma, okręt walczy do wraku. `updateCombatPressure` z HISTEREZĄ osobowości: odejście poniżej
  `backoffShield`, powrót od `recoverShield` (agresja niska — ostrożny 45% → 85%, zwykła — 30% → 70%, wysoka — 15% → 50%).
  PRÓG KADŁUBA WYŁĄCZONY (`AI_OKRETOW.odwrotKadlub` false — osobowość z `backoffHull` 0, `bezKadluba`): kadłub się nie
  odbudowuje, odwrót z kadłuba nie miałby warunku powrotu (dawny powód wyłączenia odwrotu).
- DYSTANS ODWROTU: większe z (dystans bojowy × `backoffRangeMul`, (zasięg dział i baterii CELU po nastawach —
  `zasiegDzialCelu`, rakiety pominięte — + promienie) × `odwrotZapas` 1,15) — okręt wychodzi poza zasięg ognia celu.
  W odwrocie widzi cel do dystansu ÷ `odwrotWzrok` (0,85). Po odbudowie tarczy utrzymuje ten zasięg śledzenia
  wyłącznie dla dotychczasowego kontaktu, do powrotu w zwykły zasięg, zmiany albo utraty celu (`powrotWzrok`).
- LOT W ODWROCIE: póki okręt jest bliżej niż 0,9 × dystans odwrotu — dziób w kierunku lotu (`Z.face = NaN`) i dopalacz;
  na dystansie — kurs bojowy (strzela, jeśli cel w zasięgu jego broni). Cofanie dziobem do wroga (dawne `backFace`)
  szło ~250 j./s i przy ×4 nie wychodziło z zasięgu ognia przed odbudową. Strefy kul planet i separacja działają jak
  w walce (zamiar odwrotu idzie przez `separacja`).
- Tryb `ODWROT` w migawce AI (`ok.aiStan.tryb`, „odwrót” w `__gra.ai.stan()`); wrak przerywa wszystko (`WRAK`, nie wraca).
- Liczby (Node, zasięgi ×4 / ×2, Bellator zwykły, gracz bierny, tarcza zbita do 10%): odejście po 0,08 s, poza zasięgiem
  dział Atlasa po ~9,7 s, najdalej ~15,4 tys. j., powrót przy 70% po ~18,8 s, znów w walce po ~31 s — pomiary i strona:
  `docs/nowa-gra/TARCZE-3d-2026-12-14.md` § „Odwrót AI”.

## Strona (`src/gra/ai/`)

- `modul.js` (w `MODULY_GRY` przed interfejsem), `akcje.js` (F1, F3 — w `KODY_BEZ_DOMYSLNEJ`), `stanAi.js` (czysty:
  przełączniki, `miejscePrzedDziobem`, odczyt z lustra, linia HUD). Moduł tylko wysyła rozkazy i czyta lustro.
- Hak `window.__gra.ai`: `stan()`, `dodaj(model, { odl, bok, dz, strona, ai })`, `dodajW(model, miejsce)`, `wlacz(id, wl)`,
  `wszystkie(wl)`, `kukly(wl)`, `strona(id, s)`, `ustaw({ celnosc, agresja })`, `ustawienia()`, `strzaly()` /
  `zerujStrzaly()`, `ogienGracza(grupy, trzymaj)` (narzędzia: kilka grup gracza naraz), `stats()` (AI i krok fizyki [ms]).

## Jak sprawdzić

- `node --test tests/aiOdwrot.test.mjs` — odwrót przy ×4 (odejście, wyjście z zasięgu dział gracza, powrót przy progu,
  jeden cykl, liczby w `t.diagnostic`), histereza, brak odwrotu bez tarcz i przy niskim kadłubie, koniec odwrotu po
  wyłączeniu tarcz, wrak nie wraca, kula planety na drodze odwrotu.
- `node --test tests/aiGry.test.mjs tests/aiGryAlokacje.test.mjs` — stery z zamiaru, kurs bojowy z wież, dolot i dystans
  (6 km → dystans bojowy ±20%, 60 j. nad celem, trafienia, gracz traci belki i płyty), cel w ruchu i 400 j. wyżej, wrak
  (0 strzałów, dryf), determinizm, usunięcie celu i reset (strony, przełącznik kukieł, F1), gracz-duch, migawka do lustra,
  czyste pomocniki strony; alokacje mózgu i sterów (osobny plik — własny proces).
- Strona: `node scripts/webgpu/gra-zrzuty.mjs --sceny aiPojedynek,aiOgien,aiTrzech,aiWysokosc --out .tmp/gra-krok5`
  (`--limitWraku` s — scena ognia gracza do wraku); odwrót: `--sceny aiOdwrot --out .tmp/odwrot` (zrzuty 38*).

## Znane braki i długi

- ALOKACJE: `krokLotu` (model lotu, `driveTransmission`) alokuje ~180 B na wywołanie (liczby w pudełkach V8 przy zapisie
  pól stanu napędu) — dług wspólny z lotem gracza; mózg — 70–150 B na decyzję (10 Hz, liczby w pudełkach V8, wynik zależy
  od JIT; strażnik 256 B łapie obiekt tworzony na każdą wieżę).
- Szyki, dowódca floty, rozkazy RTS, myśliwce, `fleetAwareness`, unik rakiet — następne kroki (plan § 5 „Dalej”). Frachtowiec
  TN nie ma broni przeciw okrętom (3 × laser PD) — z AI podchodzi i nie strzela.
- Separacja to odpychanie prędkości zadanej ze składową styczną (bez CPA z `aiNeighborKernels` i bez objazdu
  `computeObstacleDetour`), tylko w płaszczyźnie XY: dwa okręty AI lecące na siebie czołowo mogą się otrzeć. Kule planet —
  odpychanie, obejście i punkt na brzegu strefy, bez trasy (graf) wokół kilku kul; z dopalaczem okręt wchodzi w strefę
  kuli na kilkaset j. (zapas 700 j. ponad płytę ringu; test: najbliżej > płyta + pół promienia okrętu).
- `wstecz` modelu lotu (S) hamuje CAŁĄ prędkość: gdy pilot zwalnia wzdłuż dziobu, gasi też zadany ruch boczny (zygzak,
  separacja) — do rozdzielenia osi hamulca w pilocie albo w modelu lotu.
- Zasłona namiaru to tylko linia środek → środek z promieniem przeszkody × `zaslonaK` (0,8); rakiety lecą mimo zasłony;
  przy kilku przeszkodach o kierunku obrotu namiaru decyduje ostatnia na liście (`zaslona` w `mozg.js` — obrót może drgać).
- Przeładowania wież wszystkich okrętów losują ze wspólnego `prng` walki (`Walka.los`) — powtarzalne, ale okręt dodany
  w biegu przesuwa losowania pozostałych.
- Pole `ai` migawki to nowy `Float64Array` co krok (kopiowany do lustra) — jak reszta pakietu kroku.
- Blokada masy przy ręcznym hipercruise liczy odległość 3D do aktywnych wrogów (`wrogAutomatu`, bez wraków i biernych
  kukieł) niezależnie od wzroku AI. Próg `HYPERCRUISE_TUNE.massLockRange` w `driveModes.js`.
- Pojedynki z Bellatorem i przyczyny utraty okrętu mierzy `node scripts/walka-kadlub.mjs` (reguła `zniszczenia-kadluba`).
- Brak dźwięku i komunikatów kokpitu o ataku (np. „wróg namierza”).
