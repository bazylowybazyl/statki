---
paths:
  - "dema/budowa-miasta.html"
  - "dema/budowa-miasta.js"
  - "dema/budowa-miasta/**"
  - "dema/ladowanie-cytadeli.html"
  - "dema/ladowanie-cytadeli/**"
  - "scripts/webgpu/ladowanie-cytadeli-demo.mjs"
  - "tests/cytadela*.test.mjs"
  - "tests/budowa*.test.mjs"
---

# Budowa miasta na planecie

## Lądowanie Iglicy B na Planecie 21

- Domyślne wejście do budowy miasta prowadzi przez `dema/ladowanie-cytadeli.html`. Także
  `dema/budowa-miasta.html` bez parametrów ani punktu przekierowuje na mapę lądowania.
  Moduły w `dema/ladowanie-cytadeli/` łączą model i dysze z budowy miasta z powierzchnią
  `planeta-seamless` oraz kamerą `src/gra/kamera.js`. Iglica leci automatycznie po własnym torze.
  Wymaga lokalnego eksportu Iglicy B opisanego poniżej. Uruchom przez Vite z WebGPU.
- „Pomiń lot” przesuwa zegar na koniec tej samej trasy. Po przyziemieniu „Buduj miasto” otwiera
  edytor w miejscu wybranym na mapie. „Skrócone lądowanie” pod wyborem trasy prowadzi do
  osobnego wyboru przy rzece i krótkiej sekwencji przyziemienia (`#skrocone`).
- `planeta.js` włącza `nowaTrawa` i `gestyLas` gry na Planecie 21. Kroki obliczeń wymagają
  rozgrzewki oraz aktualizacji razem z chmurami i gazem. Bez modeli gęstego lasu pozostaje
  obsługa roślinności z podstawowej sceny. Oświetlenie przy gruncie korzysta z kierunku
  `SLONCE_LADOWISKA`. Podgląd, lot i postój przechodzą przez ten sam cel HDR, bloom i ACES
  w Core3D. Mapa trafia wprost na ekran. Przed startem narysuj oba poziomy szczegółów kadłuba
  z aktywną mapą cienia, także gdy model leży poza kadrem mapy.
- `odczyty.js` podaje prędkość, pion, wysokość i pochylenie podstawy do przyrządów z gry
  (`src/gra/planeta21/przyrzady.js`). Przy widoku poniżej 1200 × 640 panel używa liczb.
  `skaner.js` dopasowuje płaszczyznę do próbek pod podporami. Wskaźniki i teren używają tego
  samego `udzialStoku` podczas wyrównywania lądowiska. Opływ korzysta z palety `barwyPlazmy.js` gry.
- Na mapie LPM obraca planetę, klik skanuje wybrany punkt, kółko przybliża. Alt przełącza mapę
  i widok cytadeli przed startem, podczas lotu włącza wolną kamerę. PPM obraca, Shift + PPM przesuwa,
  spacja zatrzymuje lot, H ukrywa panel. Powrót do mapy odtwarza stan wyboru.
- P przełącza nakładkę wydajności na mapie, w locie i po przyziemieniu. H chowa ją razem z HUD.
  `perf.js` mierzy odstępy po `FrameLimiter.tick` ze znaczników rAF, także na pauzie i przy
  ukrytej nakładce. Pokazuje FPS z ostatniego pół sekundy, skoki w oknie 5 s na czerwono
  i czas ostatniego skoku. Próg wyznacza wspólny z grą `src/gra/perf/oknoKlatek.js`.
  Zmiana widoczności karty i przerwa ponad sekundę zerują historię.
  Test `tests/cytadelaPerf.test.mjs` podaje sztuczny skok, a `--perf` w narzędziu dema
  sprawdza skróty i zapisuje kadry `perf-mapa` oraz `perf-lot`.
- W locie i w mieście `scalKadlub.js` łączy sztywne części Iglicy osobno dla każdego poziomu szczegółów
  i każdego ruchomego węzła. Wywołaj go po odczytaniu oryginalnych siatek przez opływ
  i tunel, przed dodaniem silników i efektów. Przy zmianie animacji sprawdź zbiór
  ruchomych węzłów i `tests/cytadelaPoszycie.test.mjs`.
- Oba widoki Iglicy korzystają z `budowa-miasta/elewacjaCytadeli.js`. Na obu poziomach modelu
  galerie Palma Novy omijają osiem doków na wysokości 79 m. Pancerz z orłem Terra Novy
  dziedziczy ruch klapy, a ćwiartki pierścienia na dachu obracają się z pokrywami napędu.
  `oknaCytadeli.js` odczytuje współrzędne pokoi z `oknaTn` (znormalizowane Uint16, 256 jednostek
  na pokój). Siatki z pliku dostają ten sam atrybut wyzerowany, aby można je było scalać.
  Tunel pomija `userData.elewacja` i pobiera kształt z GLB. Kontrola prześwitów, geometrii
  i materiału w `tests/cytadelaElewacja.test.mjs`.
- Demo lądowania cytadeli włącza `scenaPlanety` z opcją `zPrzelotem`. Od 120 km n.p.m.
  `przelot.js` rysuje kulę i tło, między 85 a 120 km materiał gruntu i tło mieszają oba
  widoki. Niżej pozostaje pełny model. Po wypieku frontów wykonaj raz `przelot.wypiek`.
  Mapa RGBA8 5120 × 2560 z mipmapami przechowuje krycie trzech pięter chmur w RGB
  i niskich kłębów w A. Ruch, paralaksa, światło i cień zależą od bieżącego kadru.
  Na niskiej orbicie `klebyPrzelotu` dodaje szczegół z pola gęstości. W przejściu
  używaj `v.suche` dla osadów, by zmieścić się w 16 samplerach fragmentu.
- W lądowaniu `wycinek.js` grupuje oryginalne trójkąty pierścieni po azymucie.
  Kamera jest na lokalnej osi Z. Rzuty narożników kadru na XY ograniczają zakres
  indeksów gruntu w jednym rysunku. Dodatkowe pół koła indeksów obsługuje szew.
  Gdy widok obejmuje pion lub przekracza półkole, rysujemy pełną siatkę.
  Test `tests/cytadelaWycinek.test.mjs` sprawdza zmianę kierunku i nachylenia.
- Hak pogody w `przeplywChmur.js` dostaje funkcję próbkującą front. W środku
  wymuszonej ławicy wystarcza pogoda lokalna. Na brzegu mieszamy oba pola.
  Przy liczeniu światła z opływem sprawdzaj profil po przesunięciu próbki przez gaz.
- Podczas lotu `planeta-seamless/chmuryLotu.js` liczy pełny odcinek powłoki raz
  na piksel bufora, po aktualizacji gazu i przed rysowaniem. Krok rozgrzewa oba
  kernele. Wariant ławicy wymaga, by cały stożek widoku wraz z próbkami światła
  mieścił się w jej wnętrzu z dala od oka niżu. Oba wykorzystują `objetosc`
  w `chmury.js`, z tą samą fazą, erozją, oświetleniem i śladem.
  Tekstury RGBA32F i RG32F zajmują 24 bajty na piksel. Zawierają światło,
  przepuszczalność dla tła, moment odległości do kropel i surową przepuszczalność
  dla smug. Odczyt `storageTexture(...).setSampler(false).toReadOnly()` wymaga
  całkowitych współrzędnych. Bez filtrowania i bez historii poprzednich klatek.
  Gdy promień wcześniej trafia w stok, materiał liczy krótszy odcinek. Kadłub
  i roślinność zawsze liczą własną drogę do kamery. Poniżej podstawy chmur,
  nad wysokim terenem i od początku przejścia orbitalnego krok jest nieaktywny.
- `node scripts/webgpu/ladowanie-cytadeli-demo.mjs --kosztMapy --width 2611 --height 1279 --out .tmp/przelot`
  mierzy mapę, obrót, niską orbitę i przelot z cytadelą. GPU to znaczniki renderu,
  CPU obejmuje samo wywołanie `render`. FPS pochodzi z osobnej serii bez limitu
  i bez odczytów GPU. Krok lotu 1/240 s ustala trasę testową. Porównanie mapy
  z pełnym materiałem uruchom osobno z `--wzorzec` i innym katalogiem `--out`.
- `node scripts/webgpu/ladowanie-cytadeli-demo.mjs --kosztLotu --width 2611 --height 1279 --out .tmp/atmosfera`
  zapisuje dziesięć kadrów i `lot.json` z pionowego zejścia. Każdy etap ma stały czas pogody,
  16 klatek rozgrzewki i serię 96 klatek z krokiem trasy 1/240 s. Wynik w ms obejmuje
  całą klatkę i opróżnienie kolejki GPU na końcu serii. `--rozklad` dodaje osobne próby
  w zatrzymanym kadrze bez chmur i bez rysowania opływu. Symulacja gazu pozostaje włączona.
  Dodaj `--porownajChmury` dla pary pomiarów po 64 klatki w identycznej pozie
  z marszem w materiale i z obliczeniami przed rysowaniem. `roznicaRGB` mierzy
  największą różnicę kanału w każdym pikselu. `--naturalnie` wyłącza wymuszenie ławicy.
- Domyślne „Pionowo” zaczyna się z zawisu na 320 km n.p.m. nad wybranym punktem. To warunek
  początkowy dema. Dolot do zawisu i skasowanie prędkości orbitalnej są poza symulacją.
  Napęd na koronie nadaje prędkość w dół. Położenie geograficzne pozostaje stałe.
  „Z orbity” zachowuje podejście z orbity kołowej z impulsem wstecznym i łukiem na mapie.
- `skaner.js` odrzuca m.in. wodę, lód i deniwelację ponad 16 m w próbkach pod podstawą. Drewno
  zależy od pokrycia lasem. Ruda i węgiel korzystają z dwóch proceduralnych pól geologicznych.
  Indeksy 0–100 dotyczą okolicy do 1,8 km. Demo nie prowadzi wydobycia ani gospodarki.
- `lot.js` liczy tor punktowy w metrach, krokiem 1/60 s. Masa, opór i nośność
  są założeniami demonstratora. Atmosfera ma ziemski profil. Siły, Mach i strumień ciepła sterują
  osłoną, klapami i objętościowym gazem w `oplyw.js`. Zegar pokazu przyspiesza długie odcinki.
  W pionie `zapasOporu` przewiduje hamowanie przez kolumnę powietrza nad lądowiskiem.
  `hipersonika.js` bilansuje falę normalną na osi osłony z drganiami i dysocjacją N₂/O₂.
  W zakresie Mach 3–5 opór przechodzi płynnie do nacisku wyznaczonego z fali.
  Oba tory używają tej samej ekspozycji i bilansu ciepła. `temperatura` dotyczy osłony,
  `tempFali` gazu, `plazma` jasności całego żaru, a `jonizacja` udziału elektronów.
  Panel podaje ten ostatni w ppm. Przy zejściu pionowym żar jest wyraźny mimo śladowej
  jonizacji. Najsilniejszą jonizację widać po wybraniu „Z orbity”.
  `oddzialywanie.js` przygotowuje grunt pod podporami. Brak kolizji z przeszkodami na trasie.
- `tunel.js` liczy lokalny, nieściśliwy przepływ za łukiem uderzeniowym w kroku efektów Core3D
  (60 Hz czasu pokazu, 64 × 64 × 96 komórek po 9 m). Na GPU pozostają prędkość na ścianach
  komórek, ciśnienie, wirowość, przemieszczenie gazu i żar. Adwekcja RK2, wzmocnienie wirów,
  11 iteracji ważonego Jacobiego i rzut prędkości. Ważenie 0,8 tłumi oscylacje ciśnienia
  między sąsiadami. Rzut ciśnienia w `planeta-seamless/rzutCisnienia.js` jest wspólny z Atlasem.
  `brylaGazu.js` buduje maskę z trójkątów LOD1 w pozie lotu przed
  dodaniem efektów do modelu. Pozycje dysz pochodzą z manifestu, cztery symetryczne
  klapy z zawiasu i bieżącej krawędzi spływu. Przy podejściu grunt jest lokalnie płaski.
  Pauza zatrzymuje pole. Przewijanie poza 8 kroków lub wstecz odtwarza napływ od nowa.
  Ruch gazu zmienia opływ i pozycje kropel chmur. Siły toru i grzanie osłony liczy `lot.js`.
  Wraz z gazem płyną nadwyżka temperatury, elektrony, miara koncentracji atomów N i O
  i poświata. Stałe reakcji NO⁺ są wspólne z `hipersonika.js`. Na osi łuk może być
  cieńszy od komórki. Odstęp od osłony i świecenie na czole bierz wtedy z bilansu fali.
  Szczegóły modelu i ograniczenia opisuje „Gaz za falą Iglicy” w `docs/BRIEF-planeta-seamless.md`.
  Włókna w `oplyw.js` niesie całka prędkości warstwy ścinania w czasie pokazu (`drogaGazu`).
- `sladChmur.js` rozkłada impuls oporu osłony i strug hamujących na przekroje co 50 m n.p.m.
  Pozycje i czas przejścia pochodzą z toru lotu. Ekspansja korzysta z czasu fizyki, dryf
  z wiatru chmur i zegara pogody. Po 35 s prześwit zaczyna zarastać, po 180 s zanika.
  `przeplywChmur.js` przenosi krople na obrzeże przekroju i zagęszcza je zgodnie z pochodną
  odwzorowania pola. Widok, samoocienienie i cień na ziemi czytają to samo pole.
  Powrót do mapy zeruje ślad. „Ławica nad celem” ułatwia obejrzenie efektu. Na mapie
  można przełączyć na naturalną pogodę. Na czystym niebie prześwit nie powstaje.
  `chmury.osLadowiska` niesie stały pion wybranego celu do `ustawFazeChmur`. Przy obrocie
  pod Altem oko przesuwa się w trzech osiach. Położenie próbek uwzględnia cały ten ruch
  względem podstawy chmur nad celem. Pion kadłuba i położenie śladu są liczone osobno.
- Zapłon po wejściu w atmosferę wyznacza początek hamowania na torze lotu. `przyziemienie.js`
  podaje wysokość, czas od zapłonu i czas od kontaktu do `efektyPrzyziemienia` z budowy miasta.
  Moc optyczna 36 strug i rozlew przy gruncie są wspólne dla obu dem. Siła hamowania w symulacji
  pozostaje niezależna. Fala uderzeniowa przesuwa próbki obrazu i bloomu. `sladSilnikow.js` daje
  osmalenie i obrzeże popiołu. `pylNaStoku.js` pobiera siatkę 65 × 65 wysokości dla odblasku.
  W pełnym locie `podmuch.js` grupuje dysze w osiem sektorów i zasila objętościowy pył
  z `podmuch3D.js` okrętów. Przy przewijaniu odtwarza z toru ostatnie 24 próbki co 0,1 s.
  Krótkie podejście w edytorze zachowuje własny pył na płaskim podłożu.
- `kadr.js` utrzymuje rzeczywistą skalę modelu. Po wyborze celu zmienia się punkt początku toru.
  Ikona pojazdu i łuk są widoczne na mapie tylko w trybie orbitalnym. Przy przejęciu kadru
  zmienia się odległość oka od pojazdu. Dane planety i trajektoria pozostają w double do odjęcia
  pozycji kamery. Wszystkie próbki lądowania i znaczniki używają tej samej sfery i pola terenu.
- „Kamera gry” od pierwszej klatki po wyborze do postoju śledzi punkt 145 m nad podstawą
  w osi Iglicy. Na obu torach zachowuje kąt gry 40° od lokalnego pionu i zoom gracza.
  Zapłon, prędkość, wysokość, pochylenie kadłuba i kontakt z gruntem nie sterują kamerą.
  Alt pozwala swobodnie zmieniać kadr i wrócić do widoku z góry z zachowaniem zoomu.
  G lub „Z ziemi” podczas lotu i po lądowaniu ustawia obserwatora obok lądowiska.
  PPM obraca widok, kółko zmienia pole widzenia, ponowne G przywraca poprzednią kamerę.
  Animacja przejścia między mapą a podglądem Iglicy dotyczy tylko ekranu wyboru.
- Weryfikacja przez `node --test tests/cytadelaLot.test.mjs tests/cytadelaHipersonika.test.mjs tests/cytadelaMapa.test.mjs tests/cytadelaOplyw.test.mjs tests/cytadelaSilniki.test.mjs tests/cytadelaChmury.test.mjs tests/cytadelaTunel.test.mjs`
  i `node scripts/webgpu/ladowanie-cytadeli-demo.mjs --cel 0` (indeksy 0–3, kadry w `.tmp/cytadela/`).
  Kadry `niebo` i `niebo-obrot` pokazują obrót po lądowaniu z zatrzymaną pogodą.
  `--slad` zapisuje też przebicie z obu stron i porównuje widok z ziemi z zarośniętym prześwitem.
  `--ciagly` sprawdza także lot bez przewijania, `--orbitalny` wybiera podejście po łuku.
  `--budowa` sprawdza wejście z budowy miasta, pominięcie drugiego lotu, zgodność skanu,
  drogę od bramy i powrót z orbity. Kod shaderów sprawdza `node scripts/webgpu/wgsl-planety.mjs --tryby cytadela`.
  `--turbulencje` sprawdza 6144 sondy GPU przed i po projekcji, temperaturę, koncentrację
  elektronów, poświatę i bezruch pola na pauzie. Kadr `jonizacja` pokazuje odczyty panelu.
  `--film` zapisuje 5 s obrazu z kanwy dema w czasie rzeczywistym w `wejscie.webm`.

## Budowa miasta

- Po pełnym locie `ladowisko.js` przenosi tylko współrzędne w radianach w `#ladowisko=lon,lat`.
  Podczas rozgrzewki edytora worker odtwarza pole Planety 21, ponawia skan i liczy mapę
  (`mapaLadowiska.js`, 769 × 769 co 20 m). Środek wypada dokładnie w miejscu kontaktu.
  Wysokości służą do obliczeń i oświetlenia. Siatka budowy i drogi pozostają płaskie.
  Zasięg lasu i wilgotność korzystają z `src/game/planeta21/pokrycie.js` jak w locie.
  Edytor rozmieszcza pojedyncze drzewa i trawę własnymi partiami z maskami zabudowy.
  Po locie korony są zielone, paletę zmienia przycisk w „Wygląd”. Test `tests/budowaPoLocie.test.mjs`.
- START SKRÓCONY. `?start=dawny` zachowuje płaski poligon, obraz i materiał gruntu bez planety.
  W `dema/budowa-miasta/` kontroler `startZOrbity.js` prowadzi od orbity przez zejście i lądowanie do budowy
  i z powrotem (DOM, „Pomiń”, `__budowa.planeta`). `planeta3D.js` ma oddzielną scenę i RenderPipeline, wspólny
  renderer, kamerę orbity / lotu i planetę generatora bez jego miast. `miejscePlanety.js` liczy układ, słońce, porę,
  miejsca ze spływu, suchy środek przy rzece, `co(x,y)` (klasa, woda, las, wysokość, stok) i pokrycie lasu
  (`hak.pokrycieTerenu(fn)`). Teren płaski dla logiki. `terenMiejsca.worker.js` liczy mapę 1024, potem 2048
  z tym samym środkiem. `terenMiejsca3D.js` miesza kolor, szorstkość i normalne przez `mix` (pułapka 39).
  `sladMiasta3D.js` przenosi miasto z kanwy stanu na planetę. Błąd → `orbitaPadla`, dawny start, pasek i konsola.
- CYTADELA Z MODELU (domyślnie przy starcie z orbity; „Cytadela: model / dawna bryła” — `?cytadela=dawna`): Iglica B
  z Blendera, pliki w `dema/budynki-miasta/cytadela/` (poza repozytorium), `cytadelaModel3D.js` — LOD0 + LOD1, węzeł
  `Iglica` z obrotem jednostkowym (Z w górę), JEDEN materiał TSL z rolą z nazwy materiału `tn_*` (atrybut `rolaTn`), poza
  części z manifestu: klapy, stopy, wrota, korona (POKÓJ ↔ LOT jak `cytadela3.py`), działo główne (ALARM). Drukarki
  startują z doków modelu: `utworzWzrost({ doki })` — pole `doki` w stanie wzrostu; zapisy bez niego — dawne miejsca.
- KOŃCÓWKA LĄDOWANIA (domyślna po „Ląduj tutaj”; `ladowanieModelu.js` z `atmosfera: false`): po krótkim zejściu kamery
  planety i mgiełce — hamowanie z góry z ukosa (36 strug hamulców z niebiesko-białym rdzeniem, rozlew przy gruncie, pył:
  dysk i ściana — `hamowanie3D.js`), przyziemienie z FALĄ refrakcji w poście (`falaUderzeniowa.js`, charakter fali bomby
  z `dema/miasto-lot/bombyObraz.js`) i trwałym SPALONYM KRĘGIEM (420 m), klapy, wrota, dzwony w koronę, finał z działem
  (wyjazd i powrót do POKÓJ), kadr budowy. 0 pipeline'ów sync w przebiegu. PUŁAPKI: przy własnym `positionNode` three
  przypisuje `positionLocal` = wynik `positionNode` — we fragmencie surowy `attribute('position')`; szum przesuwany
  „od środka” (q / |q| · t) to wzór biegunowy (szprychy z góry).
  W SKRÓCONYM PODEJŚCIU WYŁĄCZONE: wejście w atmosferę (żar osłony, płaszcz plazmy, iskry, smugi klap, płaska warstwa chmur, ujęcia wejścia)
  — kod w `atmosfera3D.js` i fazy 4–5 w `ladowanieModelu.js` (`atmosfera: true`); strona go nie ładuje ani nie rozgrzewa.
  Decyzja użytkownika 2026-12-11: „trzeba to zrobic porzadnie… ja chce miec cala fizyke z tym zwiazana, przebjanie sie
  przez chmure, powietrze nie paski a prawidziwe wolumetryczne, majstersztyk a nie slop :) wiec na pozniej. Zostawmy
  poprostu koncowke” — pełne lądowanie po przejściu gry na 3D (lądowanie statków na planecie).
- ŚWIATŁO. `pogoda3D` łączy chmury i cień, `powietrze3D` korzysta z głębi i mapy słońca. Cel obu kamer oddaj
  przed `await`, cień odśwież po kompilacjach. `uSpalenie` to skalar (r183 gubi zmianę W przy „Pomiń”).
  Szczegóły i weryfikacja w `docs/AUDYT-swiatlo-budowy-miasta-2026-12-11.md`.

## Woda w demie budowy

- Materiał gruntu w `terenMiejsca3D` korzysta z `woda3D`. Worker zapisuje w alfie albedo odległość do lądu
  w jednostkach 1/32 teksela. Brzeg jest przy wartości 16, przed przeliczeniem na metry odejmujemy pół teksela.
  Pokrycie i wysokość dla budowy zostają bez zmian. Głębokość optyczna jest przybliżeniem na płaskim gruncie.
- Okresowa tekstura nachyleń i żwiru jest wspólna dla pięciu skal fal. Czas pochodzi z `pogoda3D`, więc pauza
  zatrzymuje wiatr, fale i kaustykę. Pochodne licz przed gałęzią wody. Kierunek do oka zależy od `uTryb`.
  Odbicie tarczy korzysta z barwy światła po filtrze budynków i chmur. Reszta gruntu zachowuje oświetlenie PBR.
- Alfa celu HDR po materiale gruntu przenosi znacznik tafli i nachylenie w kierunku oka (2 ± 0,45, poza taflą 1).
  W perspektywie `powietrze3D` szuka odbić obiektów w głębi i kolorze widocznego kadru przed rozpraszaniem.
  Poza ekranem lub przy chybieniu zostaje niebo z materiału. Post zwraca alfę 1.
- Weryfikacja przez `node --test tests/budowaNaPlanecie.test.mjs` i w Chrome na tej samej mapie po lądowaniu.
  Sprawdź oba tryby kamery, odbicie sylwetek i zachód słońca nisko nad rzeką, pauzę oraz powrót na orbitę.

## Trawa w demie budowy

- `pakujPokrycie(cover, n, normalXY)` daje w R gęstość trawy, w G las, w BA nachylenie. Klasy terenu i pytania
  o miejsce korzystają z oryginalnego `cover`. Brzeg i spalony krąg korzystają z tych samych współrzędnych
  na gruncie i u nasady źdźbeł. Ściółka pod trawą tłumi połysk pod słońce przed obliczeniem odbicia wody.
- `trawa3D` rysuje trzy gęstości źdźbeł i dwa pierścienie kęp w jednej partii. Ostatni sięga 462 m
  od oka w perspektywie. W kamerze gry okno liczy się od środka widoku na wysokości `460 / widok.zoom`.
  Obrót płatu wynika z jego miejsca w świecie. Źdźbła przyjmują cień, ruch bierze czas z `pogoda3D`.
  Po uśrednieniu kęp zostaje darń z mipmapami wilgotności, pasmami podmuchów i cieniem grup koron.
  Okno maski ma 1152 m i 3072 tekseli w osi. Zapas uwzględnia ruch kamery i obrót skrajnego płatu.
- Wariant ze startem z orbity ma własne progi `LASY_OBRAZ`. Przerzedzanie zaczyna się przy 1,06 px/m,
  obowiązuje próg gatunku 1,24 px i dolna granica 0,10 px/m. Półbok okna w locie wynosi 540–2800 m.
  Oceniaj też drzewa z kartek. Licznik instancji pozostałych gatunków pomija drzewa przeniesione do kartek.
- `maskaTrawy` rzutuje trójkąty gruntu i działki budowli osobnych na lokalne okno po zmianie `grunt.rewizja`
  albo przesunięciu kamery. Chodniki i drogi wycinają źdźbła, miejskie trawniki są niższe. Sprawdź budowę
  i cofnięcie ulicy w tym samym ujęciu na pauzie, brzeg, otwarty zjazd i trawę nad tunelem.
