---
paths:
  - "src/okrety-szkielet/ring/**"
  - "src/okrety-szkielet/ai/ring.js"
  - "src/okrety-szkielet/naped/sciany.js"
  - "src/okrety-szkielet/naped/podejscieRingu.js"
  - "src/game/ringStocznia/bryly21/**"
  - "src/game/ringStocznia/coStoi21.js"
  - "src/game/tor21/miejscaSieci21.js"
  - "src/3d/ringStocznia/czolaTarasu21.js"
  - "assets/terra-nova/bryly21/**"
  - "src/gra/kolizje/**"
  - "src/gra/ruchRingu/szczatki.js"
  - "src/audio/kolizje3d.js"
  - "src/okrety-szkielet/fizyka/zdarzeniaStyku.js"
  - "src/game/miastoB/lot.js"
  - "scripts/ring21-bryly.mjs"
  - "scripts/ring21-bryly/**"
  - "scripts/kolizje21*.mjs"
  - "scripts/kolizje21/**"
  - "scripts/okrety-ring.mjs"
  - "scripts/webgpu/kolizje-ringu.mjs"
  - "tests/kolizje*.test.mjs"
  - "tests/podejscieRingu.test.mjs"
  - "tests/ringZderzenia.test.mjs"
  - "tests/ring21Bryly.test.mjs"
  - "tests/helpers/ringGry.mjs"
---

# Kolizje w ringu Terra Novy: ściany, statki, AI przy ścianach

> Reguła obszaru. Umowa, osie, liczby i braki części: `docs/nowa-gra/KONTRAKT-kolizje-ringu.md`. Ruch statków w kanale: reguła `ring-terra-nova-21`,
> „Ruch statków”. Ring: `ring-terra-nova-21`, tor: `tor-ringu`, dworce: `dworzec-ringu`, Palma Nova: `miasto-rozrywki`, AI: `ai-gry`.

Zlecenie użytkownika 2026-12-24: „kolizje w ringu oraz kolizje z ruchem - obecnie przez wszystko mozna przeleciec”.

## Jak to działa w grze

- FIZYKA, NIE NIEWIDZIALNA ŚCIANA. Okręt uderza w ring jak w drugi okręt: wolne otarcie (do 25 m/s ku ścianie, także w pełnym locie wzdłuż niej) ślizga się bez
  śladu, szybciej gnie blachy, pękają belki, odpadają płyty. Ring stoi i się nie niszczy. Zderza się każdy okręt: gracz, AI, wrak, odłam, oderwana płyta. Pociski, rakiety, wiązki, bomby
  i pociski myśliwców giną na ścianie, a myśliwce skręcają wzdłuż niej.
- OKRĘT DO ROZMIARU BELLATORA PRZY BURCIE KANAŁU (`GLADKA` w `ring/stan.js`, decyzje prowadzącego 2026-12-25: otarcie na pełnym gazie nie zabija). Jacht, fregata, niszczyciel, Bellator i Iron Skull mieszczą się
  w luce między filarami, więc zwykły ślizg kończył się czołem w następnym filarze. Okręt o promieniu do 400 m, szybszy wzdłuż ringu niż 90 m/s i lecący ku ścianie pod kątem do ok. 20°,
  opiera się o lica filarów, jakby luk nie było, a zgniata mu się tylko skraj poszycia (`tauOtarcia` w `kontakt.js`: do 300 m promienia krótko, Bellator i Iron Skull dłużej, bo są twardsze). Typowy ślizg zabiera 1–15% kadłuba, Bellatorowi pod 8° ok. 8–10%, pod 12° do 17%. Luka zostaje otwarta
  dla tego, kto leci wolno, bokiem albo pod większym kątem, a przeszkoda wystająca dalej niż lica i uderzenie czołem dalej zabijają. Zmienia się sama reakcja: pole, obraz, duże okręty i miasto bez zmian.
- CO CZUĆ I SŁYCHAĆ (`src/gra/kolizje/odczucia.js`, czysty): z `fiz.zdarzeniaRingu`, `fiz.ruchRingu.zdarzenia` i `fiz.zdarzeniaStyku` (okręt–okręt, wszędzie, także bez ringu) idą dźwięki (`src/audio/kolizje3d.js`, nagrania z `public/sounds/ai`: uderzenie,
  taran, zgniot, pętla ocierania; F2 „Głośność zderzeń”, `glosnoscKolizji`, czeka na wybór poziomu) i wstrząs kadru w rigu (`CAMERA_HIT` w `cameraRig.js`, reguła `kamera`).
  Kadrem szarpie tylko okręt gracza, siłą jego własnej zmiany prędkości: ściana daje całą, statek ruchu i drugi okręt część z podziału mas, więc prom ledwo rusza Atlasem.
- JEDEN DŹWIĘK NA STYK. Zdarzenie okręt–okręt powstaje raz na PARĘ (`fizyka/zdarzeniaStyku.js`: najmocniejszy styk kroku z `StykOkretow.odcz`, co 0,1 s). `Odczucia` grają uderzenie na początku styku,
  osobny zgniot dopiero 1,2 s po nim (nagranie taranu samo ma rwanie blach), a długie tarcie to jedna pętla. Ściana i okręt naraz to dalej jedna pętla, wygrywa mocniejsze tarcie. Drobne części (`bezZgniotu`) milczą.
- ROZBITY STATEK RUCHU zostawia po wybuchu kilkanaście kawałków z puli odłamków broni (`src/gra/ruchRingu/szczatki.js`): sam obraz, 6–11 s, bez zderzeń i bez nowego pipeline'u.
- KTO SIĘ NIE ZDERZA: okręt prowadzony (`duch` w `ScenaSzkieletu.krok`): platforma toru, dojazd do niej, dok, skok, hipercruise (swobodny tylko powyżej 2 km/s). Kto prowadzi, ten pilnuje, żeby nie
  oddać sterów w ścianie (sekcja „Kto prowadzi okręt przy ścianach”).
- WYPROWADZANIE. Okręt, który mimo to stoi w bryle (włączony przełącznik F2, narzędzia, taran), nie zderza się, dopóki cały z niej nie wyjdzie. W 2–5 s zsuwa się do
  najbliższego miejsca, z którego jest otwarta droga, a lot wzdłuż ściany zostaje pilotowi (`ring/stan.js: _wyprowadz`, `ok.ring.wychodzi`).
- F2 „Kolizje w ringu” (`kolizjeRingu`, na żywo, domyślnie włączone; `src/gra/kolizje/stanKolizji.js`) przełącza ściany i statki razem. Wyłączone znaczy gra
  sprzed kolizji, bit w bit (test). TYMCZASOWY: czeka na ocenę użytkownika, jak mocno okręt się rozbija. Po niej znika wpis, dawne pole Palma Nova
  (`bryly.bin`, mury i budowle w `lot.js`) i droga „wyłączone”.
- PALMA NOVA: przy włączonych kolizjach `LotMiasta` trzyma tylko PODUSZKĘ NAD WODĄ (duży okręt 60 m nad lustrem, jacht siada −6 m). Mury, grunt i budowle
  są w polu ścian. Tafla nie jest ścianą, twarde jest dno 25 m pod nią. Dwa pola na jednej ścianie to raz miękkie hamowanie, raz zderzenie.

## Droga danych

- JEDNO ŹRÓDŁO: pole „ile metrów do najbliższej ściany” (`bryly21/pole21.js`), z wypieków w `assets/terra-nova/bryly21/`. Co stoi w przęśle, rozstrzyga
  `coStoi21.js` dla obrazu i kolizji naraz. Nowa budowla ringu bez wpisu w polu jest dziurą, przez którą się przelatuje.
- MIASTO NAD DUŻĄ ZIEMIĄ stoi tylko na wyspach (`orbita.ladRingu`, reguła `ring-do-ziemi`). `miasto21.js` czyta ten sam wypiek co nad Planetą 21, ale liczy płaską płytę z krawędzią z `lico21.js`,
  a o dom pyta `wPorcie21` raz i pamięta odpowiedź. Między wyspami nie ma ani płyty, ani domów, zostają oranżerie i perony przy kanale.
- STRONA (`src/gra/kolizje/modul.js`) wczytuje pliki raz i oddaje je workerowi bez kopii (`ringPlik`), potem wysyła opis ringu (`ring`, `ring/dane.js`).
  WORKER buduje z niego tę samą orbitę i pole (`ring/budowa.js`) i podpina je do sceny (`sc.ring`). Wyłącznik `ringWl` zdejmuje ściany, pole zostaje w pamięci.
  Kurtyna startu czeka na pole.
- Strona POLA NIE TRZYMA (120 MB, z torem 220; pamięć strony stoi przy pułapie V8). Pytanie ze strony idzie rozkazem `ringOdstep` / `ringPrzeswit`.
  Celownik na razie nie pyta.
- KAMERA MA WŁASNY PRZEŚWIT (`src/gra/stocznia/przeswitOka.js`, 138 kB, kolumny co 236 × 118 m, reguła `kamera`). Pyta w każdej klatce i dostaje odpowiedź od razu, a pole ścian leży w workerze.
  Zamiana opłaci się dopiero wtedy, gdy kadrowi zabraknie dokładności (rusztowania toru w przerwie, Zapadlisko): worker liczyłby odstęp w kilku punktach wokół oka i oddawał go migawką. Druga
  kopia pola na stronie odpada, to 120–220 MB. Dopóki prześwit oka czyta `miasto-b/bryly.bin`, ten plik zostaje także po usunięciu drogi „kolizje wyłączone”.
- KROK (`scena.js`): styki okrętów → bryły lodu → statki ringu (`ruchRingu`) → ŚCIANY (`ring.krok`, mają ostatnie słowo) → płyty w locie. Rozkazy `ring*`
  i `ruchRingu` przeżywają reset.
- MIGAWKA: `sc.zdarzeniaRingu` (uderzenia, tarcie, zgniot, pociski, `ZD_RINGU` liczb na rekord), ślady iskier jako para z „okrętem” 0, `sc.ruchRingu` (poprawki
  statków i zdarzenia), czasy `stat.ringMs` i `stat.ruchRinguMs`.
- W rdzeniu o ścianę pyta się `sc.ring.odstepSwiat(x, y, z, normalna)`. Bez ringu i z wyłączonymi kolizjami `sc.ring` jest `null`.

## Lewa strona i kolej miasta A

- MIEJSCA CZĘŚCI SĄ JEDNE. Kolej (szyny, wykopy, portale, rury, komory, tor główny pod kanałem, rampa portu, zajezdnia) rozstawia `src/game/tor21/miejscaSieci21.js`, moduły pokładu `lewa21.js`. Te same listy
  czyta obraz, więc nie rób drugiej. Kształty: `tor21.bin` (części z `tor21.json`, także pole `lewa`) i `lewa21.bin` (keja, hala, znak, pawilony, maszty, parkingi, skraj).
- WNĘTRZA (`bryly21/wnetrza21.js`). Pole kanału zna kadłub jako pełną bryłę, i to także w wypiekach portów, bram i doków, które stoją nad tunelami. Puste miejsca na kolej wycina się dopiero z gotowej odpowiedzi
  kanału. Nowy tunel albo dziura w pokładzie wymaga wpisu tutaj, inaczej statek w tunelu stoi w litej bryle. Sąsiednie wnętrza muszą na siebie zachodzić, bo na styku bez zakładki stoi niewidzialna ściana.
- CO SIĘ RUSZA, ma stan w polu toru: iglice zwrotnicy i mostów, iglica zejścia spod Bramy (na starcie podniesiona, opuszcza ją jazda tunelem) i pomosty wind gracza z kawałkiem szyny (najbliższy okrętowi jest
  opuszczony). Ustawia je `ring/budowa.js: przedKrokiem`, tak samo jak strona w `src/gra/tor/rozjazd.js`. Zmieniasz jedno, zmień drugie.
- NAD SZYBEM WINDY JEST ZAWSZE POKŁAD, a klapa kolejki w dnie kanału stoi otworem: klapy zamykają się tylko wtedy, gdy okręt prowadzi stacja albo platforma.
- STATKI NA PARKINGACH (stojące, przylatujące i odlatujące) to linia PARKING w `ruchRingu21.js`. Mały ginie w miejscu dotyku, jacht i statki od 150 m zderzają się jak duże. Rozbity znika z łoża także w obrazie
  (`lewaStrona.js: ruch`), dopóki gracz je widzi. Kolejka na pokładzie zderza się jak kolejka przy Bramie.

## Kto prowadzi okręt przy ścianach

- `sc.ring.pozy` (`ring/pozy.js`) odpowiada o CAŁYM KADŁUBIE w dowolnej pozie: `przeswit`, `droga` po prostej, `obrot` w miejscu, `wyjscie` z bryły. Liczy z tych samych
  punktów, którymi okręt się zderza, więc rozbity okręt pyta o swój dzisiejszy kształt.
- DOK R01 I STACJA KOLEI jadą osiami przez `StrazScian` (`ring/straz.js`): oś, która weszłaby w ścianę, hamuje i czeka, a pozostałe jadą. Liczy się cała droga hamowania
  i rozpęd wszystkich osi naraz, bo okręt przy 300 m/s przelatywał między dwiema próbkami przez jarzmo. Gdy nic nie może ruszyć, straż szuka objazdu: inna wysokość, lot
  po jednej osi na miejsce zbiórki przed bramą, tam zejście. Z nielicznych zakamarków drogi nie ma: automat oddaje stery z komunikatem, w wolnym miejscu. Rezygnacja
  zatrzymuje okręt (`naped.zatrzymaj`), bo prędkość prowadzenia niosła go potem w mur.
- HIPERCRUISE SWOBODNY (`naped/podejscieRingu.js`) ogranicza prędkość całego ruchu 3D z drogi do obwiedni zabudowy i oddaje stery przed nią. Pas ścian z torem sięga 200 km w stronę planety, więc łuk obwodu dostaje osobne próbki z osi szyny. Na niskiej orbicie liczy się tor po łuku. W pierwszej próbie HUD pomija namiar bramy. Sprawdzenie z polem i Atlasem przez `HULLFALL_TESTY_DLUGIE=1` w `tests/podejscieRingu.test.mjs`.
- NAPĘD (`naped/sciany.js`): dawny hipercruise i skok kursem nie ruszają w ścianę, tylko mówią, gdzie ona jest. Dawny hipercruise bez celu sam staje przed ringiem, najbliżej 700 m od ściany. Przerwany skok kończy się dopiero
  w wolnym miejscu z wolną drogą na rampę. TRAVEL TO przed obrotem odsuwa okręt dyszami nad szlaki statków, a gdy nie ma jak, odmawia. Przez ring napęd nadal przelatuje
  jako duch.
- PO OBWODZIE TORU i po powrocie z miasta B `tor.js: ustawNaOs` prowadzi okręt na oś kanału NAD kolejką do wyrzutni i dopiero za nią wraca na płaszczyznę gry. Ruch steru oddaje go pilotowi.
- Na odkrytym torze, w przęsłach 822–825, łuk obwodu przecina płaszczyznę gry na osi ringu. To widoczna przeszkoda: AI ją omija, pilot musi sam.

## AI przy ringu (`src/okrety-szkielet/ai/ring.js`, liczby `AI_OKRETOW.ring`)

- Co decyzję (10 Hz) mózg ogląda ściany wokół kadłuba i na drodze hamowania i zapisuje ograniczenia: w stronę tej ściany najwyżej tyle m/s. Pilot nakłada je
  na prędkość zadaną w każdym kroku. Osobno: czy wolno jeszcze skręcić (dziób długiego okrętu zamiata setki metrów).
- MIASTO jest dla AI jedną bryłą: w pogoni zostaje nad kanałem albo po swojej stronie ringu. Wyjątek to odkryty tor między miastami.
- Droga hamowania ma dwa rodzaje ograniczeń: przy ścianie obok kursu okręt się ześlizguje, a gdy punkt kadłuba naprawdę w coś trafi (krawędź, belka: normalna patrzy tam w bok), hamuje wprost. Bez
  drugiego Bellator wjeżdżał z 640 m/s w krawędź doku między wolnymi przęsłami.
- Gdy ring zasłania cel, okręt nie strzela i szuka namiaru, z którego go widać. Trasy przez kanał nie planuje: za ścianą stoi i czeka.
- Okręt przywołany w biegu (F3, F6, floty G) staje w najbliższym wolnym miejscu (`ring/miejsce.js`), a szyk floty w kanale rośnie w głąb.

## Pułapki

- PO ZMIANIE MODELI RINGU PUŚĆ WYPIEK, inaczej kolizje zostają przy starych bryłach: kanał, bramy, porty, hala C (`orbita-21.glb`, `porty-c.glb`, klocki) →
  `node scripts/ring21-bryly.mjs` (15 min); tor (`tor21-gry.mjs`, `tor21-lewa-gry.mjs`; same miejsca części, jak most powrotu, jarzma stacji B i cała kolej miasta A, liczą się bez wypieku), dworce (`dworzec21-gry.mjs`), lewy pokład (`lewa21-gry.mjs`), miasto (`orbita-21.glb`, `tn2.bin`, `terra-nova-orbita.mjs`), Palma Nova
  (`miastoB-gry.mjs`) → `node scripts/kolizje21-miasto.mjs [tor|lewa|dworce|miasto|rozrywka]` (6 min, najdłużej tor). Które pole jest nieaktualne, mówią testy z `HULLFALL_TESTY_DLUGIE=1`.
- STOCZNIA WOJSKOWA ma własny plik `stocznia21.bin` (`node scripts/stocznia-w-gry.mjs zderzenia`, 3 min) i kawałek pola `src/game/ringSzeroki/stoczniaZderzenia.js`. Leży w układzie zgiętym po obręczy, jak jej siatka,
  a pusty basen wycina z kadłuba `wnetrza21.js`.
- ŚCIANA, KTÓREJ NIE WIDAĆ, to gorszy błąd niż dziura. Wzory (taras miasta) sprawdzaj tam, gdzie obraz coś wycina: ujście Zapadliska miało ścianę frontową
  tarasu, bo wzór nie znał wycięcia (`miasto21.js: taras`). Po zmianie wzoru przeprowadź okręt przez każde wycięcie, także poniżej pokładu.
- Pole nie może ZAWYŻAĆ odległości o więcej niż `pole.blad` (11 m) ani skakać z 400 m na ścianę: rdzeń odrzuca na tej podstawie całe kule kadłuba.
- Kanał ma ŻEBRA. Kadłub, który sunie wzdłuż burty, wsuwa się w lukę między nimi i trafiałby czołem w bok następnego. Dlatego próg niższy niż ok. 15–30 m punkt od razu
  przekracza po wierzchu (`ROG` w `ring/stan.js`). Warunek: ta sama ściana ciągnie się też za okrętem, więc wieża, filar i czoło bramy zatrzymują jak dawniej. Zmieniasz `ROG` →
  test „wolny ślizg wzdłuż ściany z żebrami” i uderzenie czołem w bramę.
- Wyprowadzanie przesuwa MIEJSCE ciała, nie prędkość: pion gasi model lotu, więc pchanie prędkością 60 m/s² zostawiało okręt w dnie kanału na zawsze. Punkt w bryle nie może
  też dostać zwykłego styku, bo żebra i wnęki trzymały okręt od środka.
- `wyjscie` szuka porcjami po 6000 pytań na krok (`noweSzukanie`), a okręt czeka wtedy w miejscu. Wolna komora wewnątrz budowli nie jest wyjściem (`_otwarte`).
- PUSTE KOMORY. Pole ma w środku budowli wolne miejsca, do których nie prowadzi żadna szpara (pod dworcem, za bastionami Zapadliska, pod portalami hali C). Skoki odległości na ich
  brzegach niczemu nie szkodzą. Zanim uznasz taki skok za błąd, sprawdź, czy da się tam dolecieć.
- STRONA ODDAJE KOPIE GEOMETRII po wczytaniu gry (`src/gra/pamiec.js`), a worker dane obrazu partii okrętów (`oddajPartie`): tablice ringu są potem puste, a `nor`, `skinA`, `idx`… partii rzucają błąd.
  Kolizje w biegu czytają tylko mapę wysokości, pozycje trafień i szkielet. Scena testów (`tests/helpers/ringGry.mjs`) oddaje partie tak samo, więc sięgnięcie po nie wychodzi w teście.
- Dorobiona ściana obrazu bez modelu: czoła tarasu miasta przy portach (`czolaTarasu21.js`). Zmiana granic portu (`wPorcie21`) przesuwa je razem z polem (`korpus.tarasy`, `KRANCE`).
- Nowa rzecz, która leci sama (pocisk, maszyna, bomba), musi zapytać o ścianę; sama fizyka zna tylko okręty i ich części. Superbronie (Hexlance, Gungnir) jeszcze nie pytają.
- Nowe prowadzenie kinematyczne okrętu (jak tor albo dok) dopisz do `duch`, inaczej zderzy się na szynie, i prowadź je przez `StrazScian`, inaczej odda stery w murze.
- RUCH ZDERZA SIĘ Z KAŻDYM okrętem do 14 km od gracza (do 48), a ustępuje dwunastu: graczowi i tym najbliżej szlaków (`ruchRingu/stan.js`, `USTEPUJE`). Lista musi być posortowana,
  inaczej przez dalsze okręty bitwy statki przelatują na wylot.
- To, co stoi w ringu na stałe (olbrzym na pochylni, platforma na szynie), zatrzymuje okręt jak ściana (`_zatrzymaj`). Sam impuls silnika przegrywał z ciągiem.
- Kolejka toru nie rusza, gdy okręt gracza zagradza szynę przed jej pierwszym statkiem (`tor.js: zaslaniaTor`, obie stacje), bo platforma uderzyłaby go od tyłu. Kto wisi za kolejką albo nad nią, nie liczy się.
- Koszt: krok ścian to 0,01–0,05 ms, przy długim zgniocie o burtę ok. 1 ms (reszta kroku, belki, kosztuje wtedy więcej). Jedno pytanie do pola 0,1–2 µs.

## Czego nie ma

- Platformy, która w zajezdni wyjeżdża windą i zjeżdża, drzew i okręgów światła na pokładzie: przenikają.
- Osmalenia i rys na ścianie po uderzeniu (dane są w `sc.zdarzeniaRingu`).
- Pasów toru szybkiego ruchu (13–96 km/s), ekspresu miejskiego, pociągów, kolejki „Golfsztrom” i ruchomych części Palma Nova (gondole Koła, łodzie, barki, korona ukwiału, łupina kołyski): przenikają. Pociski nie trafiają w statki ruchu.
- Granica wysokości ±1000 m działa w kanale jak dotąd, choć dno leży na −2540 m. Przed jej zniesieniem poszerz w dół okno gęstego pola pod Bramą miasta A (kończy się na z −4500).
- Wraku po rozbitym statku ruchu: kawałki są tylko obrazem i dogasają. Pancernik Marsa (promień 423 m) i większe okręty nie znają gładkiej ściany: pancernik przy pełnym gazie ginie w Node już pod 8–12°, Atlas i większe to znoszą.
- Siły uszkodzeń dużych okrętów nie strój: zostaje (decyzja prowadzącego 2026-12-25).
- Pod cokołem Klifu (przęsła 857,3–857,95, bok −7000 … −4000) pole kończy się na brzegu pudła modelu: jacht i myśliwiec znajdą tam niewidoczny sufit.

## Jak sprawdzić

```text
node --test "tests/kolizjeRingu*.test.mjs"        prawdziwe pole, scena, worker i strona: bramy, miasto, Zapadlisko, dok, tor, obie stacje kolei, AI, przełącznik
node --test tests/ringZderzenia.test.mjs tests/ring21Bryly.test.mjs tests/kolizje21Pole.test.mjs tests/kolizje21Przeloty.test.mjs   prawo zderzenia i pola części
node --test tests/kolizjeRinguLewa.test.mjs       lewa strona: dokowanie i jazda ze wszystkich stacji czterema kadłubami, bramy, dok, parking, pole wobec trójkątów (`HULLFALL_TESTY_DLUGIE=1` — wszystko na obu planetach)
node scripts/okrety-ring.mjs --okret atlas --scena brama --v 90,500                 strojenie `PRAWO_RINGU` (`kontakt.js`) bez obrazu
node scripts/webgpu/kolizje-ringu.mjs [--okret …] [--sceny otarcie,brama,…]         prawdziwa gra: zrzuty uderzeń, czasy klatek z kolizjami i bez; `zblizka` — uderzenia z boku, wolną kamerą;
                                                                                    `taran` — Atlas w okręty Marsa; `slizg`, `czucie` — okręty przy burcie, wstrząs, celownik i dźwięk (kilka okrętów po przecinku w jednym Chrome, okręt spoza listy F2, np. `iron-skull`, dopisuje się do niej tylko w tym przebiegu)
node scripts/webgpu/lewa21-gra.mjs --sciany 1 --kadry km-13                         uderzenia w keję, halę, zjazd i parking w prawdziwej grze
```

Hak `window.__gra.kolizje`: `stan()`, `odstep()`, `przeswit()`, `uderzenia(n)`, `gdzie()`, `postaw({ luk, bok, z, kurs, v })`, `odczucia()` (wstrząs w px, liczniki dźwięku), `ustaw(wl)`. W Node to samo daje `tests/helpers/ringGry.mjs`.
