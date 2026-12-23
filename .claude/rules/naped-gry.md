---
paths:
  - "src/okrety-szkielet/naped/**"
  - "src/gra/naped/**"
  - "src/gra/planeta21/**"
  - "src/game/planeta21/**"
  - "src/okrety-szkielet/lotPlanetarny.js"
  - "src/okrety-szkielet/obrotKadluba.js"
  - "src/okrety-szkielet/aerodynamika.js"
  - "src/okrety-szkielet/oporPowietrza.js"
  - "src/okrety-szkielet/przyziemienie.js"
  - "src/okrety-szkielet/skrzydlaAtlasa.js"
  - "src/okrety-szkielet/wrakPlanety.js"
  - "src/3d/okretySzkielet/atmosfera.js"
  - "src/3d/okretySzkielet/przyGruncie.js"
  - "src/3d/okretySzkielet/podwozie3D.js"
  - "src/3d/okretySzkielet/podmuch3D.js"
  - "src/3d/okretySzkielet/oplyw3D.js"
  - "scripts/webgpu/atlas-planeta21.mjs"
  - "scripts/webgpu/atlas-oplyw.js"
  - "tests/atlasSladChmur.test.mjs"
  - "tests/oporPowietrza.test.mjs"
  - "scripts/opor-powietrza.mjs"
  - "tests/atlasLadowanie.test.mjs"
  - "tests/atlasAtmosfera3D.test.mjs"
  - "tests/atlasPlaneta21.test.mjs"
  - "tests/marsLot.test.mjs"
  - "tests/podroz3D.test.mjs"
  - "tests/napedGry.test.mjs"
  - "tests/helpers/napedSym.mjs"
---

# Nowa gra 3D — napęd i lot od planety do planety (krok 2 planu)

> Reguła obszaru. Plan prowadzący: `docs/PLAN-nowa-gra-3d.md` (krok 2, § 5); strona, rdzeń i jeden świat 3D — reguła
> `gra-3d`; dawny warp starej gry (wzory, decyzje użytkownika o warpie) — reguły `warp`, `warp-efekty`, `hipercruise`
> (opis wpięcia w starą grę historyczny). Stan i zasady w czasie teraźniejszym; pomiary — do `docs/`.

## Co gracz robi

- Minus lub przycisk w kokpicie przełącza zasilanie, 0 same silniki główne (reguła `zasilanie-okretu`). Przy włączonym okręcie i zgaszonych silnikach W / S uruchamiają zapłon. TRAVEL TO, warp i hipercruise również uruchamiają zapłon i czekają na jego koniec. Ponowienie przełącznika w trakcie zapłonu odwołuje żądanie. Wyłączenie silników lub okrętu odwołuje podróż. Oba przełączniki są zablokowane, gdy `NapedGracza.zajety()` (także ładowanie i wyjście).

- Panel CELE PODRÓŻY (prawy górny róg, DOM modułu): planety od Słońca (polskie nazwy), „Start (kukły)” przy Ziemi
  (początek fizyki — tam stoją kukły) i „Pas asteroid” (najbliższe GĘSTE pole pasa — szczyty pól `familyPeaks` modelu pasa; środek szerokości pasa
  bywa pustą przestrzenią), z odległością
  od brzegu strefy omijania. N / B — wybór, Enter — TRAVEL TO (w podróży: przerwij), O — hipercruise kursem (drugi raz /
  S — wyjście), CapsLock / 9 — warp: skok kursem w dziób (w skoku — wyjście teraz, w ładowaniu — przerwanie). Klawisze
  jak w starej grze (decyzja 2026-10-05: warp CapsLock / 9, Shift = dopalacz; hipercruise O); N / B / Enter — nowe.
  CapsLock w skoku TRAVEL TO kończy CAŁĄ podróż (cel zostaje wybrany, automat nie skacze dalej).
- TRAVEL TO: trasa odcinkami po prostej omijająca kule; na odcinek napęd z długości: ≥ 40 tys. j. — warp (obrót
  autopilotem bojowym do stożka ±20°, ładowanie 0,8 s z dociąganiem dzioba, skok, rampa wyjścia, ŚLIZG Z PĘDEM, hamulec),
  ≥ próg hipercruise'u (6 km + droga zatrzymania z 1000 j/s) — hipercruise z celem (rozruch ze skróconym czasem,
  wyjście przed punktem, ślizg, hamulec), krótszy — dolot autopilotem bojowym. Stery ręczne (W S A D Q E) w locie
  zwykłym przerywają podróż (cel zostaje), w skoku i hipercruise'ie nie (warp nietykalny).
- Podróż trwa zwykle 40–60 s, niezależnie od skali układu (liczby: `docs/nowa-gra/SKALA-x10-2026-12-14.md`,
  `UKLAD-duzych-planet-2026-12-22.md`).

## Lot planetarny Atlasa

- F2 → Lot planetarny → Zastosuj wybiera ciało i miejsce startu. W domyślnym układzie dużych planet wyłączony zostawia start przy
  ringu Ziemi, a teren mają wszystkie ciała z tabeli niżej (reguła `duzy-uklad`). Reszta punktu dotyczy dawnego układu (F2 „Układ
  Słoneczny”): wyłączony (domyślnie) pomija wypiek i obraz. Planeta 21 ze startem przy Ziemi dodaje cel podróży za zewnętrznym pasem.
  Start nad Planetą 21 ustawia gracza 141 km nad Doliną Nery. Ten sam Atlas może wrócić przez TRAVEL TO.
  Opcja Terra Nova (`ring`) wybiera podejścia stoczniowe na wysokości 350 km i zapisuje je w osobnym polu.
  Dla startu nad doliną (`orbita`) lub ławicą (`lawica`) stocznia pomija własne ustawianie gracza.
- Planety Sol z lotem do gruntu to wiersze tabeli `PLANETY_LOTU` (`src/gra/planeta21/planetyLotu.js`): tryby i wpisy F2,
  miejsce startu, wysokości przejścia w glob, dane terenu, własny przełącznik wyglądu (`wyglad`). Promień, ciążenie
  i najwyższy szczyt są w `CIALA_LOTU` (`src/game/planeta21/uklad.js`), bo czyta je też worker. Moduły lotu i obrazu
  pytają o pola wiersza, nie o nazwę planety. W danej grze działa jedna strefa, `uklad.ladowanie` (planeta Sol) albo
  `uklad.planeta21`. Mars jest ciałem Sol o id `mars`, Ziemię opisuje reguła `ziemia-proba`. Start nad Valles Marineris (`mars`, także F9) daje 141 km
  nad płaskowyżem 60°W, 7°S. Start przy Ziemi (`marsSol`) zostawia dolot graczowi przez TRAVEL TO.
  Promień 3 389 500 m, przyspieszenie 3,71 m/s², powietrze jak na terraformowanej Planecie 21. Przełącznik wyłącza
  mały ring Marsa, który znalazłby się w ziemi. Skala orbit co najmniej ×10, przy bliskiej koniunkcji z Ziemią ×12.
  Merkury i Luna są ciałami bez powietrza i cieczy: brak nośności, klap i chmur, własna scena gruntu (reguła `regolit`).
  Zwykły Mars i jego ring zostają w pozostałych trybach. Kolor, MOLA i próby lotu opisuje reguła `mars-proba`.
  Nad ławicą chmur ustawia gracza na 14,4 km nad poziomem morza w naturalnym froncie nad lasem.
  Start i F9 ustawiają wolną kamerę 6° od pionu, Alt wraca do izometrii. Przytrzymaj F do przyziemienia.
  Poniżej 18 km Y ustawia obserwatora 5 m nad powierzchnią obok toru okrętu. W tej kamerze PPM
  rozgląda się, kółko zmienia pole widzenia, Y lub Alt oddaje poprzedni kadr. Lot i pogoda trwają.
  Przekrój, orientację i próbę wlotu w cień opisuje reguła `stocznia-ringu`.
- `src/gra/planeta21/modul.js` dopisuje kulę do `kuleSwiata` przez `uklad.planeta21`. Standardowy automat omija
  atmosferę (135 km) z zapasem 2 km. Do końca podróży steruje automat. Napęd podróżny wymaga wysokości 137 km.
  `src/game/planeta21/uklad.js` trzyma wspólne osie. Do 160 km pion jest radialny, do 310 km wraca płynnie do Z.
- `src/okrety-szkielet/lotPlanetarny.js` w workerze przelicza prędkość i kurs na płaszczyznę styczną dla
  `krokLotu`. R/F zawsze sterują pionem, również na plecach. F dobiera tempo do prześwitu, R startuje.
  Po TRAVEL TO z dziobem w stronę planety automat zatrzymuje obrót. W podejmuje nurkowanie, Spacja
  wyrównuje do zwykłego lotu, F wybiera podejście pionowe. Pierwsze ustawienie nad Doliną Nery jest poziome.
  Strzałki działają bez zmiany trybu w kosmosie i nad planetą. ↓ / ↑ (jak drążek, decyzja użytkownika 2026-12-21) obracają dziób ku dachowi /
  spodowi KADŁUBA: pochylenie od horyzontu × cos przechyłu do ±76°, resztę niesie skręt kursu (przechył w lewo + ↓ =
  skręt w lewo, na plecach ↓ opuszcza dziób; przez `obrotZ` — poza kursem modelu lotu), ←/→ obracają wokół osi dziobu
  do 90°/s. Obrót bierze się z momentu dysz manewrowych i bezwładności kadłuba; po puszczeniu dysze hamują i trzymają
  ustawienie (stabilizacja) — § „Obrót kadłuba z dysz”. Spacja wyrównuje obie osie.
  W daje ciąg wzdłuż kadłuba, Shift włącza dopalacz, K steruje skrzydłami i klapami do 160 km.
  Pole `reczny` w migawce oznacza swobodny lot aerodynamiczny po manewrze lub W z klapami.
  S do zatrzymania oddaje zawis. Podczas zniżania i po rozpoczęciu hamowania S działa do puszczenia klawisza.
  Ponowne S z zawisu daje wsteczny. Hamulec i sterowanie pionowe mają ograniczony ciąg. A/D obracają, Q/E przesuwają.
  Rozkazy zboczowe idą przez `akcje.js` do workera (`steryPlanety`). Kąt i przechył są obrotem ciała
  szkieletu. `obrotKadluba.js` prowadzi obrót ustawienia w osiach kadłuba (§ „Obrót kadłuba z dysz”). Odczyt skrętu
  odejmuje pionową składową obrotu ustawienia (`obrotZ`) po tłumieniu silnika belek. Ster dysz uwzględnia przechył kadłuba.
  Migawka `atmosfera` niesie lokalne odczyty do kamery i kokpitu. Wysokość podawana jest w metrach.
  Cel Planeta 21 w nawigacji pokazuje wysokość n.p.m. w 3D. Granica omijania rOmin służy wyznaczaniu trasy.
- `aerodynamika.js` liczy nośność, opór, przeciągnięcie, napór i ochronę klap. Profil gazu i model fali
  `src/game/planeta21/atmosfera.js` są wspólne z Cytadelą. Współczynniki kadłuba i progi szkód są parametrami gry.
  Opór bryły i ociężałość w gęstym powietrzu dokłada `oporPowietrza.js` (§ „Opór powietrza”).
- `przyziemienie.js` mierzy prześwit pod obrysem GLB, na jego skrajach, na klapach i czterech podporach,
  korzysta z tych samych wymiarów co obraz (`skrzydlaAtlasa.js`). Liczy stok i prędkość w punkcie
  kontaktu z obrotem. Przy wodowaniu ogranicza zanurzenie głębokością pod stępką. Fale dotyczą obrazu.
  Po kontakcie tłumione zawieszenie ugina się pod obciążeniem. Kadłub wyrównuje się w trakcie osiadania.
  Pęd poziomy gaśnie w dobiegu pod wpływem
  tarcia podpór lub oporu wody. S skraca dobieg. Strumienie pyłu i wody przechodzą z dysz do miejsc styku.
  Poniżej 1,1 km nad terenem panel pokazuje też prędkość poziomą, przechył, stok i stan podpór albo prześwit pod stępką.
  Twarde lądowanie przenosi impuls na szkielet przy miejscu styku. Przy katastrofie `uderzenieWGrunt`
  rozstrzyga śmierć albo wybuch rdzenia raz, a `wrakPlanety.js` prowadzi swobodne ciała po terenie.
  W zderzeniach „kruchych” (gra; przełącznik F2 „Zderzenia dużych okrętów”) wrak wchodzi w grunt z prędkością lotu,
  a reaktor wybucha, gdy komora dojdzie do gruntu — reguła `zniszczenia-kadluba`, „ZDERZENIA KRUCHE”.
  Kontakt z dnem wynika z rzędnej gruntu. Opór wody i wypór działają na poszczególne zanurzone
  węzły szkieletu z uwzględnieniem obrotu. Zalewanie rozbitego kadłuba przez 46 s zmniejsza wypór,
  a kamera śledzi wrak do powierzchni. Po przyziemieniu lub utracie statku strugi główne wygasają.
  Piana po rozpadzie jest przybliżona obwiednią aktywnych węzłów stępki przeciętych lustrem wody.
  Po zanurzeniu ostatniego węzła obwiednia znika.
  Pole kontaktu wraku jest liczone na kuli osobno dla każdego ciała. Grawitacja i opór płyt
  aktualizują odcinki lotu po powrocie fali w grupach po 15 Hz. Zmiana prostej zachowuje lotT0
  i nie przedłuża okna zderzeń okrętów. Przy nowym odbiciu grunt jest sprawdzany od razu.
  F9 po katastrofie resetuje scenę i przywraca Atlasa na orbitę. Wskaźniki są w `planeta21/wskazniki.js`.
- `src/gra/planeta21/obraz.js` wypieka ziarno 21 raz przy starcie i przekazuje pole workerowi. Wspólny próbnik
  terenu i rzek jest w `src/game/planeta21/`, demo `planeta-seamless` eksportuje go dalej. Model terenu,
  biomy, woda i pogoda korzystają z `scenaPlanety` (reguła `planeta-seamless`). Jedna kamera Core3D, warstwa 6
  za blaskiem Słońca w kolejności rysowania. Inaczej kadłub przesłania poświatę przez pełną chmurę.
  Światło chmur i powietrza wskazuje tarczę z pozycji oka (`uklad.SUN`), bez korekty elewacji dla modeli.
  Przy oddalaniu paralaksa zanika płynnie do kierunku ze środka planety.
  Od 120 km działa kula z atlasem chmur. Poza kadrem odpada również praca obliczeniowa.
  `nieboGry.js` utrzymuje tę samą perspektywę i sferę gwiazd po obu stronach przejścia.
  Poświata zależy od słupa powietrza wzdłuż promienia. Odległy rysunek mieści się w rzucie powłoki.
- W `src/3d/okretySzkielet/` moduły `podwozie3D` i `oplyw3D` dziedziczą interpolowaną pozę gracza.
  `src/gra/planeta21/strugi.js` przecina osie dolnych dysz i głównych skupisk z powierzchnią w ramie planety.
  Te same trafienia napędzają `podmuch3D` oraz `przyGruncie` (wgłębienie wody, piana, cień i ślad burt).
  Uderzenie kadłuba w wodę rysuje plusk (reguła `plusk-wody`), dawny rozbryzg wraca przełącznikiem F2 „Okręt wpada do wody”.
  Bufor 2,4 s przechowuje rodzaj wyrzuconego materiału dla każdej próbki. Punkt pierwszego kontaktu
  z fizyki daje ślad na lądzie lub falę na wodzie. Źródła z ujemnym promieniem oznaczają dym i parę.
  Wyłączone dysze, odpadające płyty i wyłączenie sterowania wygaszają wpływ. Grunt w głębi i kolorze ma
  to samo wychylenie fal. Efekty korzystają ze wspólnej rozgrzewki Core3D.
- W atmosferze Atlasa `dema/planeta-seamless/chmuryLotu.js` wyznacza jeden przekrój dla gruntu i nieba
  w bieżącej klatce. `Core3D.glebiaPlanety()` rysuje tę samą siatkę i pozycje wierzchołków tą samą kamerą
  do osobnego celu bez MSAA. Wspólny `grunt` zachowuje wysokość fal, w wariancie głębi pomija normalne
  oraz cienie gór i ostańców. R niesie odległość do powierzchni w km ze znakiem materiału, G jej wysokość w km.
  Zero R to niebo, ujemne R to matowe podłoże. Przy wyznaczaniu odległości zawsze używaj wartości bezwzględnej.
  W przejściu 85–120 km ZW niosą też kolor przelotu. Dwa składniki po 12 bitów w skali pierwiastkowej
  mieszczą się dokładnie w jednej liczbie float32. Nie włączaj filtrowania celu.
- Ślad Atlasa jest częścią chmur Planety 21. `sladAtlasa.js` zapisuje kolejne położenia kadłuba
  w układzie niesionym wiatrem. Impuls wynika z rzutu kadłuba i wysuniętych skrzydeł na kierunek
  napływu, z oporu w migawce oraz z czynnych dysz głównych i bocznych. `pedChmur.js` i
  `poleChmur.js` współdzielą z Cytadelą całkę impulsu i odwrotny transport kropel na brzeg wyrwy.
  Po 35 s ślad zaczyna zarastać, po 180 s wygasa. F9 czyści historię. Powrót przez te same wysokości
  i zakręty zachowują poprzedni tor. Przestawienie okrętu nie tworzy prześwitu między punktami.
  `poleSladu.js` dzieli tor na zajęte kafle po 1600 m. W `transport3D.js` jedna tekstura zawiera
  tablicę adresów oraz próbki wektora i odległości od osi. Kafle mają wspólną próbkę na granicy.
  `wirChmur.js` cofa opływ i transport kropel w każdym odczycie gęstości, również w cieniu i promieniach.
  Nie wolno wycinać gotowego obrazu, przesuwać pola z kamerą ani zmieniać pogody po lądowaniu.
- `oplywKadluba.js` liczy lokalny przepływ na siatce MAC w P0 (64 × 40 × 36 komórek po 44 m, 60 Hz).
  Przeszkodami są maska z mapy górnej i dolnej powierzchni Atlasa oraz ruchome skrzydła z klapami.
  Strugi dysz i adwekcja RK2 poprzedzają 7 iteracji ważonego Jacobiego i rzut ciśnienia wspólny
  z Cytadelą. Wynik zmienia ruch kropel. Siły aerodynamiczne na okręt liczy worker.
  `Core3D.fx` liczy opływ i długi ślad przed światłem oraz marszem chmur. Po opuszczeniu warstwy
  wyłącza opływ. Poza kadrem i gdy piksel obejmuje ponad 3200 m pomija też wypiek śladu. Tor nadal
  starzeje się z czasem gry, przy powrocie kamery odtwarzamy pole nawet w pauzie.
- Od 120 km nad powierzchnią `przelot.js` stosuje tę samą zmianę gęstości do trzech pięter wypieku
  wzdłuż drogi do oka i do Słońca. Przy okręcie pod chmurami `atlasZaslonaPrzelotu` odtwarza tę samą
  kolumnę do wysokości statku w oknie wokół rzutu kadłuba. Używa początku istniejącego bufora
  przekroju, bez powtórnego marszu na ekranie. W kosmosie nad chmurami okno jest wyłączone.
- `obiektyWChmurach.js` w marszu zapisuje krycie przed ośmioma głębokościami w pobliżu okrętu.
  W `src/3d/okretySzkielet/atmosfera.js` funkcja `widokWAtmosferze` nakłada odpowiedni odcinek na materiały
  kadłuba, dział, belek, dysz i tarczy. Za nieprzezroczystą chmurą zostaje piksel tła. Poszycie w półcieniu
  korzysta z tych samych smug światła co niebo. Pod chmurami pełna warstwa zasłania okręt, nad nimi widać go
  w całości. Głębia terenu zasłania poszycie także przy wyłączonej pogodzie. Rejestracja przed kompilacją
  materiałów jest przypisana do renderera. Bez Planety 21 grafy nie czytają jej tekstur.
- `wycinkiLotu` w `wycinek.js` dzieli grunt na instancje po 16 kierunków z pasem wspólnych wierzchołków.
  Liczba instancji ogranicza azymut. `drawRange` ogranicza pierścienie wspólnie dla głębi i koloru.
  Przy zmianie skali wysokości uwzględnij granice przy wycinaniu: dolną −200 m i górną z `p.szczyt` (Mars 26 km,
  bez pola 24 km).
  Te same cztery rogi kamery ograniczają obszar wypieku światła w prześwitach. Przy skrajnym promieniu
  skierowanym mniej niż 0,15 w dół działa pełna mapa. Testy są w `tests/atlasWycinki.test.mjs`.
- Przy bliskim przelocie (0,5–12 km) `atlasBliskieSwiatlo` liczy przepuszczalność ku Słońcu w oknie
  6,25 km o kroku 78,125 m. Środek wyprzedza oko o 0,45–2,95 km wzdłuż osi widoku.
  Przesuwamy okno o całe komórki. Węzły są związane z planetą niezależnie od obrotu. Interpolacja
  pierwszego i drugiego momentu daje średnią i wariancję. Tylko ciemne, jednolite wnętrza korzystają
  z przybliżenia. Pod Słońce, na brzegu i przy lokalnych zaburzeniach działa pełny marsz światła.
- Głębia gruntu powstaje przed każdym z pięter chmur. Dolne piętro zapisuje wynik na 2 × 2 piksele.
  Krok bliskiego marszu i filtr gęstości odpowiadają pełnemu buforowi. ZW drogi światła ograniczają
  niepusty odcinek lokalny. XY do 7,8 km służą smugom Słońca, a powyżej 15 km przechowują pierwszy
  moment odległości i transmisję drobnych kłębów. Krok w km wynosi `max(0.68, min(60, długość) / 40)`.
  Licz go z całej powłoki. Góra ucina końcówkę całki bez przesuwania próbek przed nią. Po interpolacji
  obu wielkości liczymy światło w środku widocznej masy na promieniu każdego piksela. Górne piętro
  działa w przejściu 40–120 km i również przycina odcinek do gruntu.
- Przy horyzoncie na wysokościach do 14 km sąsiednie promienie próbkują przedziały w ¼ i ¾ długości.
  Udział par maleje od 9,8 km. Pod światło w oknie opływu Atlasa (`wirChmur.oknoOplywu` w km)
  stosujemy cztery fazy również patrząc w górę. Dodatkowy podział w promieniu do 2,5 km
  od kadłuba zachowuje końce przedziałów. Podświetlony wał nie rozpada się na jasne łuki.
  `atlasPolaczPary` łączy fazy w tej samej klatce filtrem 1:2:1 w obu osiach. Zapisuje do bufora
  górnego piętra, który jest wtedy wolny. Granice chmury i odległość do terenu pozostają niezależne.
  Na ostrym brzegu całej chmury dokładny promień dzieli dalsze komórki. Przy przecięciu przez teren
  zachowuje zwykły krok i zatrzymuje się na powierzchni. W demie Cytadeli nie ma tego filtra.
- `atlasAtmosfera` składa piętra na pełnej siatce, wylicza cień i całkę smug.
  Promienie w przekroju Atlasa czytają światło po cztery próbki, z wagą zero za końcem odcinka.
  Na liściach i w demach całka biegnie pojedynczo w tej samej kolejności.
  Przy dużym kontraście albo przecięciu przez teren `atlasAtmosfera` dopisuje piksel do kolejki na GPU. `atlasKrawedzie`
  rozwiązuje te promienie osobno. Kolejka przechowuje dwie 16-bitowe współrzędne w RGBA8, bez odczytu
  przez CPU i bez historii klatek. Po zmianie rozmiaru tekstur odnów wiązania również u czytelników.
- Na grani z MSAA dobór przekroju uwzględnia głębokość fragmentu. Po przekątnych szukamy tylko wtedy,
  gdy środek i czterej bezpośredni sąsiedzi przekraczają tolerancję głębokości. Cień i transmisję czytamy
  z tego samego piksela. Przy zerowym wkładzie matowego podłoża pod jasną ławicą pomijamy obliczenie cienia
  z zapasem na zaokrąglenie koloru i transmisji przy zapisie FP16. Rośliny kończą marsz
  na liściu i korzystają tylko z lokalnego piętra. Pochodne w materiale gruntu muszą powstać przed warunkiem
  widoczności. Pod jasną ławicą wkład podłoża narasta od 0,2 do 0,4% transmisji. Woda i pas brzegowy
  zachowują pełną transmisję w zasięgu ostrego refleksu (`KRES_REFLEKSU`). Wariant z zaburzeniem od
  kadłuba (Cytadela) zachowuje własną siatkę 1:1.
- `node --test tests/atlasPlaneta21.test.mjs` sprawdza trasę, osie, rzut i lot przy 60 i 120 Hz.
  `tests/atlasLadowanie.test.mjs` sprawdza manewry i kolizje w rdzeniu, `tests/atlasAtmosfera3D.test.mjs` geometrię,
  dysze i grafy. W narzędziu poniżej `--ladowanie --podroz --kadry przylot --lot --powrot` prowadzi jeden
  okręt z Ziemi przez nurkowanie, lądowanie i start do Ziemi. `--ladowanie --spoczynek` sprawdza też wrak,
  wznowienie F9, podwozie i wodowanie. `--chmury --zaslona --kadry podFrontem,wLawicy,przedFrontem` porównuje
  piksele z okrętem i bez niego. Z `--ruch --rozmiar` także po ruchu kamery i zmianie rozmiaru okna.
  `--ladowanie --spoczynek --poPozarze --kadry rozbicie,zderzenieWoda` sprawdza skutki katastrofy
  na lądzie i wodzie oraz stan wraku po 42 s.
  `--ladowanie --kadry szybowanie,dobieg` sprawdza przekroczenie Ma 1, lot bez ciągu i hamowanie po kontakcie.
  `--ladowanie --kadry beczka` sprawdza strzałki, pion na plecach i wyrównanie Spacją bez zmiany kursu.
  `--ladowanie --kadry przebicie --bezHud` porównuje ujęcia lotu i widok Y z tą samą chmurą bez śladu.
  Z `--lawica` używa startu z F2 i wiatru, sprawdza widok z orbity, zasłonięcie okrętu i reset F9.
  Na wysokościach 2,56 km i 2,15 km nad lasem mierzy prążki na oświetlonym obrzeżu widzianym z gruntu.
  Bez tej opcji schodzi nad ocean w stałej fazie pogody. Dodatkowe `--gaz` mierzy na GPU przepływ
  wokół modelu, korektę ciśnienia, wpływ klap i samych dysz oraz zanik po wyłączeniu napływu.
  Na pięciu wysokościach w jednorodnej chmurze porównuje ubytek kropel w środku i przyrost na brzegu.
  `tests/atlasSladChmur.test.mjs` sprawdza dysze, siatkę, ruch układu względem planety, zanik i kamerę.
  Opcja `--oszczednie` ogranicza obraz w próbach lądowania do 25 kl./s przy współdzielonej karcie.
  `node scripts/webgpu/atlas-planeta21.mjs --width 2611 --height 1279` z opcją `--lot` leci na sterach do gruntu
  i z powrotem. `--podroz` zaczyna przy Ziemi, a `--lot --powrot` po wzniesieniu wysyła Atlasa do Ziemi.
  `--kosmos` porównuje te same kadry z planetą i bez niej. Każdy wariant ma osobny proces Chrome,
  żeby zasoby pierwszej gry nie zajmowały pamięci karty podczas drugiego przebiegu.
  `--chmury --kontrola` porównuje zatrzymane kadry z chmurami i bez nich przy stałym czasie pogody
  (`--kadry dolina,stok,front,bok,nisko,wejscie,wysoko,orbita` wybiera podzbiór). Koszt GPU to suma median
  `render` i `compute`. We wszystkich trybach narzędzie dopuszcza do ośmiu klatek gry w kolejce GPU.
  Mierzy czas między ukończeniem pierwszej i ostatniej porcji pracy na karcie po rozgrzewce.
  W `--lot` zapis `lot-<od>-<do>` podaje środkowy i 95. percentyl czasu GPU w paśmie
  wysokości w metrach po numerze klatki Core3D. `--chmury --lot` dodaje zejście przez ścianę niżu po pomiarach statycznych.
  `--chmury --kadry podejscie,gory60,gory100,goryBok --gory` sprawdza widoki nad zachmurzonym pasmem
  i zejście na sterach z 112 do 35 km. `--chmury --gory --lot` przedłuża je aż nad szczyty.
  Na początku pomiaru zejścia z `--chmury` zegar pogody startuje
  od zera i biegnie w tempie symulacji. `zejscie.json` przechowuje pary [wysokość w m, GPU w ms].
  `--ruch` porównuje okna po obu stronach kadłuba po obrocie kamery
  i powrocie do tej samej pozycji i pogody. `--rozmiar` zmienia też wymiary bufora podczas obrotu.
  Przy co najmniej 1920 × 1080 dopuszczamy 0,5% pikseli z różnicą ponad 2/255 w oknach kontrolnych.
  `gpuFrameMsOf` łączy render i compute dla tej samej klatki z pełnymi znacznikami. W zwykłym locie
  i w `--kosmos` zestawienie `gpuRazem` podaje liczbę takich klatek, medianę i 95. percentyl w ms.
  Metoda i porównanie obrazów są w `docs/nowa-gra/CHMURY-atlasa-2026-12-20.md`.
  Brak pełnych par oznacza `null`. Odczyt samego renderu nie zawiera czasu obliczeń chmur.
  W zwykłym locie i w `--kosmos` pole `seria` to średnie FPS odcinka, `fps` to odczyt chwilowy gry.
  W zatrzymanych kadrach `--chmury` pole `fps` opisuje całą serię. `sync` ma pozostać zerem.

## Opór powietrza (2026-12-23)

- Prośba użytkownika (2026-12-23): „dodaj opór powietrza - statki kosmiczne wolniej latają w atmosferze, ciężej manewrują”.
  Całość jest w `src/okrety-szkielet/oporPowietrza.js` (czysty), strojenie w `OPOR_POWIETRZA`. Działa z gęstości, więc na każdym ciele
  z powietrzem bez wpisu na planetę. W próżni (nad 135 km, Merkury, Luna, gryz Ziemi, kosmos) lot jest co do bitu bez oporu.
- PRĘDKOŚĆ: `oporBryly` dokłada w `oplyw` hamowanie ~ √gęstości · v², większe koło prędkości dźwięku. Ciąg ustala się tam, gdzie opór go
  zrównoważy: przy gruncie Ziemi W ok. 540 m/s, W + Shift ok. 980 m/s, na 10 km 810 / 1470, od ok. 40 km limity gazu 1550 / 5100.
  Limity w `lot.js` i `sterPionowy` dalej są dwiema liczbami i wiążą tylko w rzadkim powietrzu. Nie obniżaj ich z wysokością
  ani nie przycinaj prędkości: za szybki okręt ma zwalniać oporem. Pierwiastek, a nie sama gęstość, daje łagodne hamowanie z orbity
  od ok. 40 km (w pionowym nurkowaniu do ok. 510 m/s²).
- KLAPY I CIĄG WSTECZNY: `a.klapy` i `a.rewers` (0…1, brak pola = 0) z migawki strefy zwiększają opór bryły o kilkanaście procent. Główną siłę
  mają u siebie: klapy w `cd` wzoru `oplyw`, ciąg wsteczny w swoim module. Nie podnoś obu naraz, bo liczyłyby się podwójnie.
- MANEWRY: `manewryWPowietrzu` po `postawaLotu` (ona co krok ustawia mnożniki od nowa) osłabia moment dysz i Q / E (przy gruncie Ziemi
  × 0,5) i obniża sufit tempa obrotu (× 0,6). Bardzo gęste powietrze schodzi najniżej do × 0,3. Działają przez `s.obrotPostawa`,
  `s.obrotMaksPostawa` i `s.bokPowietrza`, więc droga hamowania obrotu i autopilot liczą się z nich same. Bez stabilizacji obrót
  w powietrzu gaśnie (`s.tlumObrotu`), w próżni trwa.
- „HAMUJ” (`a.hamuj`) pyta `zdazyStanac`, które wlicza opór rosnący ku ziemi. Bez tego ostrzeżenie świeciłoby od 70 km.
- PRZEŁĄCZNIK F2 „Opór powietrza” nowy / dawny (`oporPowietrza`, na żywo, `src/gra/planeta21/oporF2.js`, rozkaz workera `opor`,
  `ScenaSzkieletu.ustawOpor`, przeżywa reset). TYMCZASOWY, czeka na ocenę użytkownika (jak wolno i jak ciężko). Potem wpis,
  `F.opor`, `p.oporDawny` i wariant dawny znikają.
- Strojenie sprawdzaj na `supercapital-tn` i `supercapital-mars`: `node scripts/opor-powietrza.mjs [--okret …] [--ciala venus]` (tabela
  prędkości, zejście, nurkowanie, start, obroty; kilka sekund, bez przeglądarki) i `node --test tests/oporPowietrza.test.mjs`.
  Liczby przed i po: `docs/nowa-gra/OPOR-powietrza-2026-12-23.md`.

## Obrót kadłuba z dysz (2026-12-21)

- Prośba użytkownika (2026-12-21): „czy to skręcanie strzałkami jest fizyczne — silnikowe? mam wrażenie, że hardcoded
  i fake, a nie wychodzi z fizyki i silników manewrowych”. STAN: strzałki, A/D i trzymanie ustawienia obracają kadłub gracza
  PRZYSPIESZENIEM KĄTOWYM z momentu dysz manewrowych, nie wpisaną prędkością (tryb `'dysze'`, domyślny).
- MOMENT (`src/okrety-szkielet/momentDysz.js`, czysty): dysze pionowe i boczne z rozstawu okrętu (`DYSZE_MODELI` albo
  `rozstawDysz` — ten sam rozstaw co obraz dysz). Siła dyszy z modelu lotu: dysze jednego kierunku razem dają masa
  × przyspieszenie (pion `PION.przysp` 140 j/s² — 6 dolnych / 6 górnych dysz Atlasa, bok `strafeAccel` — po 2 na burtę),
  czyli te same dysze, które przesuwają okręt (R / F, Q / E), go obracają. Moment τ = r × F (r względem środka masy,
  rama P0). Budżet osi kadłuba w każdą stronę = suma momentów dysz, które w tę stronę POMAGAJĄ (składowa ≥ `PROG_POMOCY`
  0,15 najlepszej dyszy osi). Przyspieszenie = budżet × (I⁻¹)ₖₖ z tensora ciała silnika belek (`invInertiaLocal` — masy
  węzłów szkieletu, po rozpadzie przeliczany; masa w sile — ciało przy pierwszym liczeniu, więc kadłub lżejszy po
  stracie części obraca się szybciej). Atlas (rzadki, masy z gry): beczka 62,5°/s², pochylenie 20,3 (dziób w dół) /
  18,9°/s² (w górę), zwrot 10,4°/s².
- DYSZA SKOŚNA (prośba użytkownika 2026-12-22: „dorób opcję skośnych dysz”): wpis `DYSZE_MODELI` może mieć pełny kierunek
  wydechu `nx, ny, nz`. Struga, obudowa i siła idą wzdłuż niego (`kierunekDyszy`). Ciąg ruchu R / F / Q / E zostaje ten sam
  (siła dzielona przez sumę składowych wzdłuż osi grupy), a moment skośnej liczy się tylko w osiach jej grupy: pion — beczka
  i pochylenie, bok — zwrot. Wpis bez skosu daje te same liczby co do bitu. Dziś ma je Aquila (61,8 / 23,3–22,6 / 10,2°/s²).
- USZKODZENIA I PRĄD: dysza żyje, gdy płyta pod nią (najbliższy środek płyty — reguła obrazu) jest przypięta i leży w ciele
  głównym (część odcięta od kadłuba nie ma prądu z rdzenia — jak wieże i silniki wnętrzności). Martwa dysza odejmuje swój
  moment od osi i strony, którym pomagała (pytanie: „Uszkodzone albo bez prądu dysze mają osłabiać obrót?” — odpowiedź
  użytkownika 2026-12-21: „tak”). Okręt wyłączony (`powerAllowsEngines` = false) — strzałki i A/D nic nie robią. Tryb TARCZE —
  budżet × `obrotPostawa`, sufity temp × `obrotMaksPostawa` (moc do pola, jak A/D).
- KURS A/D TEŻ Z DYSZ (prośba użytkownika 2026-12-21: „przenieś też A/D na moment z dysz”): tempo kursu `s.omega` (wokół
  pionu) prowadzi model lotu (`lot.js`, `krokKursuDysz`), ale rozpędza je i hamuje najwyżej `s.alfaKursu` [w lewo, w prawo]
  — budżet żywych dysz wzdłuż pionu w bieżącym ustawieniu kadłuba (scena `_kursZDysz`, `alfaWzdluz`). Z tabeli zostaje
  sufit tempa (`turnRate` 18°/s); `turnAccel`, `obrotK` silników i tłumienie silnika belek gracza nie dotyczą. Moment
  z niesymetrii ciągu dysze równoważą z tego samego budżetu (sufit `momentMaks` × CAŁE dysze: całe przeważają, rozbite
  nie). Reszta budżetu osi po A/D (`s.dKurs`) idzie na ustawienie (`reszta`) — razem nie przekraczają momentu osi.
  AUTOPILOT hamuje obrót z tych samych liczb (`naped.alfaKursu`); bez dysz zwrotu w którąś stronę TRAVEL TO się przerywa.
  AI, dema, tryb dawny i kinematyka automatu: `alfaKursu` = null — tabela.
- REGULATOR (`obrotKadluba.js`, `obrocKadlubDysze`): obrót ciała = kurs A/D + obrót USTAWIENIA. Ustawienie czyta z ciała
  (poziome składowe + pionowa `obrotZ0` z poprzedniego kroku — przechył od zderzenia też tu wchodzi i dysze go wyhamowują),
  w osiach kadłuba zmienia najwyżej o budżet × dt i pisze z kompensatą tłumienia silnika belek (`angularDamping`) —
  w próżni obrót sam nie gaśnie.
  - STABILIZACJA (słowa użytkownika 2026-12-21 o tym, co po puszczeniu strzałki: „to zależy czy będzie włączona
    stabilizacja. dzisiaj jej w grze nie ma, więc załóżmy, że JEST domyślnie”) — komputer lotu: strzałka zadaje tempo
    (dziób 23°/s, beczka 90°/s — `STER_OBROTU`), kąt zadany idzie za kadłubem do miejsca, w którym okręt stanie, hamując
    pełnym budżetem krokami dt (w · dt / 2 + w² / 2α); po puszczeniu prawo trzymania ku niemu (P `poziomuj` 2,5/s,
    ≤ √(2 · 0,75 · α · |e|)). Granica ±76° — dysze hamują przed nią. Trzyma też KURS (`zadanyKurs`, obrót wokół pionu),
    gdy nie zmieniają go A/D ani drążek w przechyle; Spacja, automat i przestawienie okrętu biorą go od nowa
    (`wyrownajKadlub` → NaN). Osie przycinane osobno, nie całość do najciaśniejszej.
  - BEZ STABILIZACJI (`s.surowyObrot`) klawisz to pełny moment dysz wokół osi KADŁUBA: strzałki wokół −Y i X, A/D wokół Z
    (na plecach skręca odwrotnie), bez sufitu tempa; puszczony — okręt obraca się dalej. Włączenie stabilizacji hamuje
    płynnie. Spacja, Home i automat napędu wyrównują także wtedy (`poziomowanie`): koniec gasi obrót DO ZERA, strzałka
    przerywa. `przylot` po TRAVEL TO — dysze hamują i trzymają ustawienie.
  - Oś z udziałem < 0,1 nie ogranicza (`alfaWzdluz`) — oś z wybitymi dyszami blokowałaby wyrównanie przy ułamku stopnia.
- OBRAZ DYSZ: udziały budżetu osi (−1…1) → `s.uDysz` → `sterDysz.beczka` (X), `sterDysz.pochyl` (Y), zwrot (Z) dokłada się
  do `sterDysz.obrot` (scena `_dyszeObrotu`); obraz zapala dysze tą samą regułą (`udzialDyszy`) — reguła `silniki`,
  „Dysze okrętów na szkielecie”.
- STABILIZACJA W GRZE: klawisz L + stan w kokpicie (decyzja użytkownika 2026-12-21: „klawisz l + kokpit”; akcja
  `naped.stabilizacja`, rozkaz workera `stabilizacja(wl?)` — bez argumentu przełącza, przeżywa reset, domyślnie włączona).
  Linia nad kopułą: „STABILIZACJA [L]”, wyłączona — „STABILIZACJA WYŁ. [L]” na żółto; napis przy celowniku przy zmianie.
- POWRÓT DO PŁASZCZYZNY GRY — klawisz Home (prośba użytkownika 2026-12-21: „potrzebny jeszcze jeden przycisk — powrót do
  płaszczyzny gameplayowej”; nad strzałkami — prawa ręka zostaje przy dziobie i beczce): `ScenaSzkieletu.powrotDoPlaszczyzny`
  (rozkaz `powrotPlaszczyzny` → `{ wl, powod }`, akcja `naped.plaszczyzna`). Dysze pionowe prowadzą okręt do wysokości
  płaszczyzny startu (`zStartu`): tempo ku niej ≤ `PION.maks`, ≤ √(2 · 165 · d) (hamowanie z zapasem, pełne —
  `PION.trzymaj`), ≤ 1,2 · d przy samej płaszczyźnie (`POWROT_PLASZCZYZNY`); kadłub się wyrównuje (`wyrownajKadlub` —
  kąt i przechył 0, kurs zostaje), koniec przy |dz| i |pion| < 0,5 i kadłubie w poziomie (potem zwykłe trzymanie
  wysokości). W / A / D / Q / E działają dalej; R / F i strzałki przejmują stery (przerywa), drugi Home przerywa, automat
  napędu i utrata zasilania też. Odmowa w locie planetarnym (płaszczyzny gry tam nie ma), w skoku / hipercruise'ie, bez
  zasilania — napis przy celowniku. Kokpit: „· DO PŁASZCZYZNY [Home]” w linii stabilizacji. Migawka: `stab`, `powrot`,
  `trybObrotu` → lustro `sc.stabilizacja`, `sc.powrotPlaszczyzny`, `sc.trybObrotu`.
- PRZEŁĄCZNIK W GRZE (F2, na żywo, moduł napędu `src/gra/naped/modul.js`, rozkaz workera `obrotKadluba({ tryb })`,
  przeżywa reset): „Obrót okrętu (strzałki i A/D)” dysze / dawny (`obrotStrzalek`). TYMCZASOWY — czeka na ocenę użytkownika (wyczucie:
  jak ciężko / szybko), potem dawny tryb znika z gry.
- LICZBY (budżety, czasy, uszkodzenia, co nie działało): `docs/nowa-gra/OBROT-z-dysz-2026-12-21.md`. Beczka 90° — 2,4 s,
  dziób 45° — 3,1 s, A/D 90° — 6,75 s.
- Sprawdzenie: `node --test tests/obrotDysz.test.mjs` (budżet z rozstawu i tensora, 2 × bezwładność → √2 × czas,
  stabilizacja trzyma / bez niej obrót trwa — także A/D, uszkodzone i odcięte dysze, bez zasilania, ster dysz i reguła
  obrazu, 60 i 120 Hz, L — przełączanie i migawka do lustra, Home — powrót, przerwania, odmowy), `tests/atlasLadowanie.test.mjs`
  (manewry strzałkami w czasach dysz), `tests/kursDysz.test.mjs` (A/D: moment i bezwładność, rozbite dysze, wspólny
  budżet, ciąg niesymetryczny, autopilot bez przestrzału, 60 i 120 Hz); gra:
  `node scripts/webgpu/atlas-planeta21.mjs --ladowanie --kadry beczka` (najpierw dziób ↑, potem beczka — strzałka dziobu
  przy przechyle skręca kurs).

## Pliki

- RDZEŃ (czysty — strażnik `rdzenCzysty`; liczony w WORKERZE fizyki):
  - `src/okrety-szkielet/naped/trasa.js` — omijanie kul w 3D: `planujTrase` (punkt objazdu × 1,18 promienia omijania w stronę
    najbliższego punktu odcinka, także górą; podział rekurencyjny, uproszczenie), `punktPrzyCiele` (cel przy ciele = `rOmin` + 6000 j. od strony okrętu, z = 0),
    `promienDoKuli` (skok kursem, bezpiecznik hipercruise'u). Wylot ze strefy startu na zewnątrz jest wolny.
  - `src/okrety-szkielet/naped/automat.js` — `NapedGracza`: tryby z JEDNEJ tabeli `src/data/driveModes.js` (Atlas —
    warp Mk II 175 tys. j/s, hipercruise Mk I 20 tys. j/s; `playerHullDrives`), wzory skoku z `src/game/warpDrive.js`
    (`planWarpCruise` z `warpTripTuneFor`, `warpFlybySlowdown` × strefa pasa 0,8, `warpSpeedFactor`, `createWarpExitRamp`
    z `vEnd` = `WARP_EXIT_MOMENTUM.k` × limit bojowy, `sampleWarpExitRamp`), automat hipercruise'u
    `src/game/flight/hypercruise.js`, dociąganie dzioba `warpChargeTurn`. Droga po wyjściu (ślizg + hamulec) z symulacji
    TEGO SAMEGO modelu lotu (`drogaPoWyjsciu` — `lot.js`, wstrzyknięty), więc punkt przylotu = koniec ślizgu i hamowania.
  - `src/okrety-szkielet/naped/wpiecie.js` — `utworzNapedSceny(sc)` (worker, po `new ScenaSzkieletu`), `krokNapedu(sc, dt)`
    (przed lotem gracza w `ScenaSzkieletu.krok`), `zastosujKinematyke` (prędkość i obrót ciała z automatu).
- Wpięcia w pliki wspólne z krokiem 3 (bloki `AGENT (krok 2 — napęd)`): `scena.js` (krok napędu przed `krokLotu`,
  stery autopilota zamiast sterów gracza w modelu lotu, kinematyka, duch — bez styku par gracza), `fizyka.worker.js`
  (`sc.naped`, rozkaz `naped`), `migawka.js` (pole `naped` pakietu kroku → `sc.napedStan` lustra), `plyty/plyty.js`
  (kotwica płyt w locie za okrętem — dług FLOAT32).
- STRONA (`src/gra/naped/`, moduł przez haki `src/gra/moduly.js`): `kule.js` (czysty: kule i pas w układzie fizyki,
  cele, odległości), `akcje.js`, `modul.js` (panel, rozkazy, linia HUD, hak `__gra.naped`), `obrazSkoku.js` (kadr skoku
  i warp „Nurt”), `dzwiekSkoku.js` (ładowanie, strzał, pętla lotu i wyjście z tej samej migawki, reguła `dzwiek`).
- DŹWIĘK SKOKU (F2, `dzwiekSkoku`, na żywo) — domyślnie Echo, opcjonalnie Stal lub wyciszenie.
  Zmiana czasu `WARP_DRIVE.chargeTime` lub zwolnienia `WARP_EXIT.slow` wymaga dopasowania nagrań.
- SILNIKI GRACZA — `dzwiekNapedu.js` łączy skok i zwykły napęd. Migawka `sterDysz` przenosi także ciąg główny,
  obroty, dopalacz i hamowanie z modelu lotu. W kroku prowadzonym kinematycznie te pola są zerowane.
  Boki i pion czytają zawory po kroku fizyki. Po kadrze skoku `t.cam` i rama obrazu gracza dają odległość
  i kierunek czynnych dysz względem kamery. F2 → „Głośność silników” ustala maksimum z bliska (reguła `dzwiek`).
- WEJŚCIA DLA INTERFEJSU (namierzanie ciał kursorem — krok 4, reguła `interfejs-gry`; te same ścieżki co klawisze, bez
  nowej logiki), w haku `__gra.naped`: `celeSwiata()` — cele podróży z pozycją (układ FIZYKI), promieniem kuli R (0 —
  punkt: start, pas) i odległością jak w panelu (lista TRWAŁA, odświeżana w miejscu; pas — punkt, do którego poleci
  TRAVEL TO), `wybrany()` — id wybranego celu, `wybierz(id)` — wybór jak N / B (panel od następnego odświeżenia),
  `lecDoWybranego()` — TRAVEL TO jak Enter, ale trwającej podróży NIE przerywa (→ false).

## Zasady

- ROZKAZY (strona → rdzeń): `F.zdalna.rozkaz('naped', nazwa, …)` — `kule(lista, pas)` (raz przy starcie modułu),
  `cel({ id } | { x, y, z, nazwa })`, `lec(cel?)`, `warp`, `hiper`, `przerwij(powód)`, `stan`. MIGAWKA: `fiz.napedStan`
  (`NapedGracza.migawka()`: tryb, `warp` w kształcie warpa gry — stan, ładowanie, kierunek, prędkość, rampa z wiekiem,
  ślizg — `hiper`, `podroz` z etapem i trasą, `ostatniaPodroz`, komunikat). Strona nie liczy napędu.
- KULE (`kule.js`): Słońce i planety z `kuleSwiata` (promienie jak obraz jednego świata) z `rOmin` = max(R + atmosfera,
  zewnętrzna krawędź płyty ringu „Halo”) + zapas (planety 2000 j., Słońce 20 000 j.). Nowe ciało, którego trasa ma nie
  przecinać → do listy kul. Księżyce (ruchome: orbity 220–1016 s) trasa dziś pomija — „Co nie działa”.
- KINEMATYKA i DUCH: w ładowaniu (obrót), skoku, rampie i hipercruise'ie (lot, wyjście) prędkość i obrót ciała gracza
  pisze automat (bez modelu lotu, pion 0); w skoku, rampie i hipercruise'ie gracz jest duchem — scena pomija styk jego
  par (`naped.wyj.duch`) i zeruje ich ślady (`styk.nSladow = 0` — inaczej migawka co krok niosłaby stare ślady, a iskry
  sypałyby się przez skok). Ślizg i hamulec to zwykły model lotu (regulator ścina nadmiar) ze sterami autopilota.
- PLATFORMA TORU (reguła `tor-ringu`): `krokToru` zastępuje `krokNapedu`, póki `sc.tor.trzyma`; napęd odmawia.
- WYJŚCIE ZE SKOKU sprawdzane PRZED ruchem kroku: gdy po kroku z prędkością `vNext` zostałoby mniej niż droga rampy
  + ślizgu, wyjście teraz z prędkością początku rampy dobraną bisekcją (`_v0Rampy`), żeby koniec ślizgu wypadł w punkcie.
  Przelot sięga ~400 tys. j/s (Mk II, skok 10 mln j.; Mk III ~580 tys.) — krok fizyki to ~7–10 tys. j.; sprawdzenie po
  ruchu przestrzeliwało punkt o krok (test z Mk III).
- WYSOKOŚĆ W PODRÓŻY (2026-12-22): skok, hipercruise z celem, plan i zwolnienie przy ciałach liczą się w 3D (`warp.dir` ma `z`).
  Punkt dolotu leży w płaszczyźnie gry (z = 0), pod ringiem Terra Novy nad nią (`duzy-uklad`). Hamuje S, W albo Q / E, zależnie od
  kierunku prędkości. `warp.cel` to cel skoku minus ślizg i hamowanie, osobno w poziomie i w pionie (`slizgPoWyjsciu`, co 5°
  pochylenia, pion hamują dysze). Automat zadaje pochylenie dzioba `wyj.kat` (do 82°),
  prowadzi do niego scena tym samym regulatorem co strzałki (`s.zadanyKat`); skok rusza przy odchyłce pochylenia < 6°.
  Szybszego pionu po skoku sterami nie ruszać: model lotu ścina go do 280 j/s w jednym kroku (`_pionStery`). Granica ±1000 j.
  od płaszczyzny (`LOT_3D.granicaZ`) nie działa pod automatem. Skok kursem (CapsLock) i ręczny hipercruise idą za
  pochylonym dziobem tylko poza płaszczyzną gry (|z| > 1000 j.), w niej lecą poziomo.
- PO ZATRZYMANIU trasa liczy się od nowa z BIEŻĄCEGO miejsca do celu (`_przeplanuj`: ślizg zostawia okręt
  obok punktu trasy, a prosta stamtąd do następnego punktu mogła przeciąć kulę).
- JEDNA KAMERA 3D (decyzja użytkownika 2026-12-13, plan § 4; kamera w `main` od 12-14 — `t.cam`, nagłówek
  `src/gra/moduly.js`): obraz skoku i hipercruise'u działa w kamerze PERSPEKTYWY. Za flagą `Core3D.jedenSwiat` (dema bez
  zmian): pass `kilwater` w perspektywie (`LAYERS_ALL_ACTIVE_JEDEN_SWIAT` w `core3d.js`), warstwa DIST siatek
  w perspektywie (opływ hipercruise'u — kierunki z `modelViewMatrix`; źródła analityczne zniekształceń w kamerze 3D dalej
  wyłączone — liczą rzut z góry), tafla kilwatera liczy kierunek refrakcji w osiach ekranu (`kilwaterTSL.js:
  U.uOsEkranu` — odwrotność jakobianu piksel → tafla z pochodnych ekranu; 0 = wzór dema, ustawia `kilwaterGracza.js`
  z flagi). Ścieżki kamery ortho w `core3d.js` i kilwaterze zostają (dema) — z kodu GRY zniknęły.
- KADR SKOKU (`obrazSkoku.js`, hak `poKamerze`): rig `stepCameraRigWarp` na `ctx.kam.rig` (jawny wyjątek kontraktu
  `moduly.js`; kurs w osiach pozy zablokowanej — północ w górę, jak układ gry); kadr przez `zastosujKadr(t.cam, {
  oddalenie, przesuniecie }, ctx.kule)` (`src/gra/kamera.js` — oko, cel, odległość, skala px, near / far i x / y razem):
  oddalenie = oko cofnięte wzdłuż osi widoku (cel stoi); kop: w pozie zablokowanej przez wyprzedzenie rigu w `kamera.js`
  (rig niesie `warpLagPx` w offsecie), w stanie wolnym — oko i cel cofnięte wzdłuż kursu. Bez obrotu kadru (kilwater gracza pod `roll` = 0 — reguła
  `warp-efekty`). Nastawy A/B: `__gra.naped.kadr({ kop, oddalenie })`.
- OBRAZ SKOKU (`obrazSkoku.js`): stan napędu → obiekt `warp` i `hyper` w kształcie gry (UKŁAD GRY: y w dół, kąt −yaw)
  + osobna encja gracza dla „Nurtu” (`w` = długość, `h` = szerokość kadłuba — konwencja `entityWarpHullLength`;
  NIE `stan.ship`, gdzie `h` = długość) → `WarpNurt.update` w haku `poKamerze` (po kamerze, przed `syncCamera`).
  Skok = kilwater etapu A (bez soczewki świata — warp nie rusza świata), hipercruise = jego obraz. Z „Nurtu” w grze
  tylko KILWATER i OPŁYW hipercruise'u: `lensAllowed` = true (opływ `HyperFlow` liczy się tylko przy nim), a flaga klatki
  `tylkoKilwater` (`warpNurt.js`) wyłącza gałęzie liczone z góry niezależnie od adresu — soczewkę świata, smugi gwiazd
  i ich limit kamery (niebo nieruchome), smugi `?warpSW=1` gracza, boki kadru. `?warp=stary` na `gra.html` daje dawny
  obraz gracza bez soczewki (nie sprawdzany). Przeliczenia znaków fizyka ↔ gra — `uklad.js` (`predkoscNaGre`,
  `wektorGryNaFizyke`, `katNaGre`). LOT I WYJŚCIE skoku rysuje BRYŁA kilwatera (prototyp Gemini 3D, 2026-12-14 —
  reguła `warp-efekty`, „Bryła kilwatera”): sterownik `LejekKilwatera` w trybie 'bryla', wejście co klatkę ze środkiem
  kadłuba W SCENIE (`fizykaNaScene`), wybór obrazu lotu — przełącznik w grze „Obraz skoku (warp)” (panel F2: bryła 3D /
  tafla / lejek); w bryle także ładowanie (na osi DZIOBU, nie `warp.dir` — do kopu niesie kierunek poprzedniego skoku;
  przełącznik „Ładowanie warpa”) i wyjście (wiązka zwiastuna do miejsca zatrzymania) — tafla i płaskie drobiny gracza
  ukryte.
- PAS ASTEROID w jednym świecie: skała stoi tam, gdzie jest w 3D — `asteroidBelt.js` bez przesunięcia sylwetki ku
  miejscu z rozgrywki 2D (`tiltKx / tiltKy` = 0 przy `Core3D.jedenSwiat`; dema bez zmian). W wolnej kamerze pas liczy
  okno pola z `View3D` (`src/game/view3D.js` — widok kamery 3D): `obrazSkoku.js` ustawia go co klatkę z kamery 3D
  (`_widok3D`, po oddaleniu i kopie). Bez niego pas w perspektywie nie rysuje skał — przy przenosinach do kamery
  (`kamera.js` / `start.js`) przenieść, nie zgubić. Skały pasa leżą w
  OBJĘTOŚCI wokół płaszczyzny (pole 3D, 2026-12-14 — `src/game/beltVolume.js`, reguła `pas-asteroid`, „Nowa gra: pole
  3D”): okręt na z = 0 leci PRZEZ pole, bez kolizji.
- DUŻE LICZBY: przy skali układu ×N świat ma ~6,4·N mln j. od zera (×10: krok float32 8 j.) — każdy odczyt w shaderze z `positionWorld` / `cameraPosition` / `modelWorldMatrix` gubi tyle; odczyt cienia Słońca jest względem kamery (reguła `core3d`, mapa cienia; lista miejsc bezpiecznych i do obserwacji — `docs/nowa-gra/CIEN-duze-liczby-2026-12-14.md`). Fizyka f64 wokół początku przy starcie (Ziemia); lot do Jowisza = 3,1 mln j. od początku — rama i płyty
  przypięte idą macierzami w double; bufory float32 obrazu mają początek za graczem: strugi i tuleje dysz (`pocz` =
  rama gracza co klatkę), pierścień iskier (lepki początek, przeskok > 3000 j. z przesuwem żywych), płyty w locie
  (kotwica rekordów przeskakuje na ramę okrętu > 4000 j. — `KOTWICA_ZA_OKRETEM`). Nowy bufor float32 przy okręcie →
  ten sam wzór (dane względem początku przy graczu, początek w `position` siatki). Przeskok w skoku zdarza się co 1–4
  klatki, więc wysyłka tylko tego, co się zmieniło: iskry — przesuw ŻYWYCH i zakres `[0, uzyte)` (`PulaIskier.doUzytych`;
  same martwe — bez wysyłki), płyty — rekordy w locie na liście zmian (`lotO` / `lot`), nie cała karta (`lotWszystko`).
- MIGAWKA AUTOMATU: `NapedGracza.migawka()` zwraca JEDEN trwały obiekt pisany w miejscu (podobiekty pól opcjonalnych
  niewyliczalne — `postMessage` ich nie niesie); trasa podróży — tablica przeliczana tylko przy nowej trasie.

## Skala układu ×10 (decyzja użytkownika 2026-12-14: „X10”)

- STAN: sekcja dotyczy dawnego układu (F2 „Układ Słoneczny”); domyślny duży układ liczy własną skalę (reguła `duzy-uklad`). Dawny układ
  powstaje w skali ×10 (`SKALA_UKLADU_DOMYSLNA` = 10 w `src/gra/mapaUkladu.js` — domyślna przełącznika
  „Skala układu”). Przełącznik ×1 / ×5 / ×10 (panel F2, `PRZELACZNIK_SKALI_UKLADU`, tryb `przeladuj`; reguła `gra-3d`,
  § „Przełączniki w grze”) zostaje do czasu, aż użytkownik obejrzy przeliczenie — potem do zdjęcia. `?orbity=N` — NADPISANIE dla narzędzi (wygrywa z zapisem, N z [1, 20]);
  narzędzie zrzutów bez `--query` gra w ×10, ×1 sprawdza `--query orbity=1`.
- JEDNO MIEJSCE SKALI: `zbudujUklad(seed, { orbity })` — jednostka AU mapy × N: odległości planet od Słońca, promienie
  i szerokości pól pasa (pas liczy się z `auInWorldUnits`) × N; rozmiary planet, ringów i Słońca, księżyce przy
  planetach, start przy ringu Ziemi i kukły — bez zmian. `zbudujUklad` bez opcji = ×1 (czysty rachunek mapy, bit w bit
  jak przed skalą — test); wynik `uklad.skalaOrbit`. Liczby ×10: `docs/nowa-gra/SKALA-x10-2026-12-14.md`.
- NAPĘD (rdzeń): skala idzie rozkazem `kule(lista, pas, { skala })` → `NapedGracza.ustawSkale(N)`: plan skoku
  `tuneSkokuSkali` (człon drogi / N, krótki odcinek i granice prędkości × N — skok N razy dłuższy trwa tyle samo), skok
  kursem × N, hipercruise RĘCZNY (O) × N (prędkość, przyspieszenie, hamowanie). Odcinki hipercruise'u TRAVEL TO są
  < `minWarp` (objazd ciała — długość z rozmiaru ciał) i lecą prędkością z tabeli (`_hcSkala(1)`); inaczej objazd Ziemi
  skracał podróż o ~10 s. Tabela `driveModes.js` zostaje źródłem prędkości. Testy napędu (`swiat()` w
  `tests/napedGry.test.mjs`) liczą w skali gry.
- WYJŚCIE ZE SKOKU w punkcie przy każdej prędkości: droga rampy liczona tak, jak przejdzie ją okręt krokami (`_drogaRampy` —
  rampa prowadzi prędkością z końca kroku, Euler gubi (v₀ − vWyjścia) · dt / 2: ×1 ~1 tys. j., ×10 ~10 tys. j.); prędkość
  kroku zostaje z końca — ślizg startuje dokładnie z vWyjścia. Dolot w mini-symulacji: ~1 j. od punktu w ×1, ×5, ×10.
- KAMERA: `farMax` w obiekcie kamery (`utworzKamere(W, H, { farMax })`, `start.js`: `KAMERA_GRY.farMax` × N).
- CEL „Pas asteroid”: tylko szczyty pól o gęstości > 0 (skan szczytów sięga marginesu przed wewnętrzną krawędzią pasa).
- PAS przy AU × N: gęstość skał na j² bez zmian (pola mają stały rozmiar w świecie, jest ich N² razy więcej), szczytów
  pól ×10 — 5379 (×1 — 51). ŁADOWANIE (ekran startu): szczyty liczy RAZ pole gry (~2 s przy ×10), kopie pola (obraz,
  worker renderu) dostają położenia w operacji `peaks` (`adoptFamilyPeaks` — wynik bit w bit); cień pól liczy osobny wątek
  w tle (reguła `pas-asteroid`, „CIEŃ PÓL W TLE”): kolumny od kąta gracza, także po skoku, niegotowa — T = 1. Gotowa
  podnosi `occlusion.wersjaSwiatla`; obraz pasa (`AsteroidBelt._odswiezSwiatlo`, co `SWIATLO_CO_KLATEK` = 12 klatek i na
  końcu) odświeża słońce wczytanych skał warstw, których prostokąt dotyka gotowych kolumn (`RockLayer.odswiezSlonce` —
  `zmianySwiatla`), i mapę pola. Worker renderu (odłożony) tego nie widzi: bez SharedArrayBuffer sektory idą kopią —
  z workerem po `dokonczCien` → true wysłać `beltOcc` jeszcze raz (notatki `AGENT:` w `renderWorkerHost.js`
  i `render.worker.js`). `createBeltWorld` — singleton z kluczem skali (inna skala =
  nowy świat). Części startu w `stats().czasy.swiat`,
  liczby i dalsza droga — `docs/nowa-gra/SKALA-x10-2026-12-14.md`.
- Sprawdzenie: `node --test tests/napedGry.test.mjs tests/pasStartSkali.test.mjs` (mapa × N, czas Ziemia → Mars ×5 / ×10
  w ±12% ×1, skok punktowy × 10 w czasie ×1, kopia szczytów, cień w tle = liczony naraz); gra:
  `node scripts/webgpu/gra-zrzuty.mjs --sceny start,zoom,wenus,lot,pas,drganie --seriaSkoku 1` (scena `wenus` — kadr
  spod Wenus na Ziemię i Marsa, tarcze w stopniach i pikselach w raporcie; `--seriaSkoku` — zrzuty przylotu co 2 s
  skoku ostatniego odcinka, kamera za okrętem wzdłuż kursu), `--sceny chmury` (odblask chmur nad Ziemią — duże liczby).

## Co nie działa (do decyzji / następnych kroków)

- Hipercruise w kamerze 3D: żar dysz, kop i oddalenie, opływ DIST (na pustym tle subtelny) — bez smug gwiazd i bez strug
  dysz MAIN w opływie (okręty szkieletu nie zgłaszają dysz `HyperFlow.nozzle`). Niebo ma stać (plan § 4 „Niebo
  nieruchome”), więc wrażenie prędkości hipercruise'u trzeba dać efektem napędu — dziś za słabe (do decyzji).
- Tafla kilwatera leży na płaszczyźnie z = 0 wokół statku: okręt na wysokości (do ±1000 j. w zwykłym locie) ma ją pod
  sobą; tafla przed planetą bliżej kamery niż tafla nie jest przez nią zasłaniana (pass bez testu głębi).
- Księżyce nie są w kulach trasy: skok może przejść przez księżyc (nie ma kolizji, wlot = linia HUD). W układzie dużych planet
  jest w nich Luna, księżyców Jowisza nie ma.
- Skały pasa: bez kolizji (pole 3D wokół z = 0 od 2026-12-14 — kolizje mają liczyć z `wysokoscSkalyPasa`); grubość pola
  — decyzja użytkownika (przełącznik).
- Studni grawitacji (blokady startu skoku przy planecie, strefy × 0,3 przy planetach) nie ma — warp startuje
  wszędzie, skok kursem kończy się przed kulą.
- Wiek rampy wyjścia idzie z kroku fizyki 60 Hz, między krokami dosuwa go zegar obrazu (`obrazSkoku.js`).
- TRAVEL TO z dwoma odcinkami hipercruise'u przy objeździe planety startu jest powolny (obrót 18°/s Atlasa).

## Znane długi (przegląd 2026-12-14 — do zrobienia przy podanej okazji)

- KULE I CEL „PAS” Z OBRAZU: kule tras (`kule.js` — promienie jak obraz jednego świata) i szczyty pól pasa (`modul.js`,
  `_celRdzenia` — `beltWorld.field.familyPeaks()` modelu obrazu) liczy strona i wysyła rozkazem. Przy podmianie obrazu
  albo przeniesieniu rdzenia — do rdzenia (dane układu i pasa jako tabela, nie z modułów obrazu).
- `View3D` pisze moduł napędu (`obrazSkoku.js: _widok3D`), a `WarpNurt.update` woła strona — z workerem renderu oba do
  migawki / kamery obrazu (`View3D` — razem z kamerą w `kamera.js` / `start.js`).
- STAŁE KROKU: przyrost prędkości skoku `min(1, 6 · dt)` (`automat.js`, gonienie przelotu) i `drogaPoWyjsciu` z dt = 1/60
  zależą od kroku fizyki — przy `?physHz=120` przez `stepDecay120` / symulację z `DT` sceny.
- `wpiecie.js: utworzNapedSceny` liczy model lotu, długość kadłuba i spec RAZ przy starcie workera — inny okręt gracza
  po resecie (inny kadłub) wymaga nowego automatu.
- STERY AUTOPILOTA (obrót, ślizg, hamulec, pion) idą do modelu lotu w workerze, ale nie do obrazu dysz MAIN / SIDE (strona
  zapala dysze ze sterów gracza `F.stery`) — autopilot leci „bez płomienia”; do zdjęcia razem z „STERY DYSZ WYPRZEDZAJĄ
  CIĄG” (reguła `gra-3d`): stery kroku w migawce.

## Jak sprawdzić

- `node --test tests/napedGry.test.mjs` (kule, omijanie kul — 5 ziaren × 80 par, automat skoku, wyjście z pędem,
  hipercruise z bezpiecznikiem, skok kursem przed kulą, stery ręczne, migawka, wyjście Mk III bez przestrzelenia,
  przeplanowanie po zatrzymaniu, CapsLock w podróży, ślady styku ducha w prawdziwej scenie, zakres iskier,
  `zastosujKadr`; mini-symulacja `tests/helpers/napedSym.mjs` na modelu lotu gry — odległość od kuli i od bryły
  z atmosferą i płytą ringu), `tests/rdzenCzysty.test.mjs`.
- Gra: `node scripts/webgpu/gra-zrzuty.mjs --sceny lot,pas,powrot,drganie` (podróże w kamerze 3D: poza jak izometryczna
  i z boku) — TRAVEL TO Ziemia → Mars, Ziemia → pas
  (+ widoki pasa w obu kamerach i przelot dopalaczem) → Jowisz, Jowisz → Ziemia → start (kukły na miejscu), drganie
  przy Ziemi i Jowiszu (`__gra.naped.drganie(n)`: ruch ramy, największa współrzędna dysz, odległość od początków pul);
  zrzuty `11-*` … `14-*`, w raporcie czasy podróży, etapy, `pipelineSyncPodroz` (ma być 0).
