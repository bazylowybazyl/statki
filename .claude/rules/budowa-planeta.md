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
  - "src/game/cityBuilder/*Budowy.js"
  - "src/game/cityBuilder/trasaPolaczen.js"
  - "src/game/cityBuilder/widokSieci.js"
---

# Budowa miasta na planecie

## Lądowanie Iglicy B na Planecie 21

- Domyślne wejście do budowy miasta prowadzi przez `dema/ladowanie-cytadeli.html`. Także
  `dema/budowa-miasta.html` bez parametrów ani punktu przekierowuje na mapę lądowania.
  Moduły w `dema/ladowanie-cytadeli/` łączą model i dysze z budowy miasta z powierzchnią
  `planeta-seamless` oraz kamerą `src/gra/kamera.js`. Iglica leci automatycznie po własnym torze.
  Wymaga lokalnego eksportu Iglicy B opisanego poniżej. Uruchom przez Vite z WebGPU.
- „Pomiń lot” przesuwa zegar na koniec tej samej trasy. Po przyziemieniu „Buduj miasto” włącza budowę
  w tej samej scenie, bez przeładowania strony (§ Miasto na prawdziwej planecie). „Skrócone lądowanie” pod wyborem trasy prowadzi do
  osobnego wyboru przy rzece i krótkiej sekwencji przyziemienia (`#skrocone`).
- `planeta.js` włącza `nowaTrawa` i `gestyLas` gry na Planecie 21 oraz morze FFT, nurt i brzegi rzek
  (`wodyLadowania`). Krok oceanu idzie przez `krokiPlanety`, bo demo samo woła kroki. Kroki obliczeń wymagają
  rozgrzewki oraz aktualizacji razem z chmurami i gazem. Bez modeli gęstego lasu pozostaje
  obsługa roślinności z podstawowej sceny. Oświetlenie przy gruncie korzysta z kierunku
  `SLONCE_LADOWISKA`. Mapa, podgląd, lot i postój przechodzą przez ten sam cel HDR, bloom i ACES
  w Core3D. Przed startem narysuj oba poziomy szczegółów kadłuba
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
- CHMURY NA EKRANIE liczy `planeta-seamless/chmuryLotu.js` tą samą drogą co w grze: `start.js` podaje `efekty.glebia` = `Core3D.glebiaPlanety()`, marsz idzie
  w połowie rozdzielczości, a niebo dostaje prawdziwą przepuszczalność chmur, więc zasłaniają gwiazdy i Słońce. Bez `efekty.glebia` moduł wraca do pełnego marszu
  na piksel: oddalony widok przy 5120 × 1440 kosztuje wtedy 28 zamiast 15 ms, a gwiazdy prześwitują przez chmury. Cele z `glebiaPlanety` rysują się w kroku klatki, więc ich
  kompilację trzeba poczekać przed pierwszą klatką. Kadłub i roślinność liczą własną drogę do kamery. Zasady odczytu i skali: reguła `planeta-seamless`, „PŁYNNOŚĆ”.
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
- WYBÓR MIEJSCA. `skaner.js` odrzuca wodę, lód i różnicę wysokości ponad `MAX_ROZNICA` = 30 m na 300 m. Przy 16 m przechodziło 34% suchego
  lądu, przy 30 m 69%, a z każdego z 350 sprawdzonych miejsc dało się wyjechać drogą do 15% co najmniej z dwóch bram. Powyżej 32 m trafiają się
  miejsca bez prostego wyjazdu. `wskazMiejsce` zamiast odmowy bierze najbliższe dobre miejsce do 3 km (`przesuniecie`, panel pisze o ile i dokąd),
  więc odmowa zostaje na morzu, lodzie i w wysokich górach. Polecane miejsca trzymają się 16 m. Klik to ruch do 8 px od miejsca wciśnięcia, nie długość drogi myszy.
- PŁYTA I SKARPA. Lądowanie wyrównuje grunt do 188 m od środka, a do 430 m schodzi on do prawdziwego terenu (`WYSOKOSC.plyta`, `udzialTerenu`). Tę samą
  skarpę mają `TerenPlanety.punkt` (drogi, kursor, tunele), grunt i rośliny w `oddzialywanie.js` oraz pył. Zmiana liczby tylko w jednym miejscu.
- Drewno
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
- PLAZMA Z GRY (`plazmaGry.js`; użytkownik 2026-12-28: „dlaczego jest stare lądowanie? nie ma nowych efektow z gry?”): gaz, iskry i żar
  biorą się wprost z `src/3d/okretySzkielet/ogienWejscia/` (`ogienOkretu` z `opcje`), nie z kopii. `rama` obraca układ: podstawa Iglicy to dziób
  okrętu (+X). Moc to `plazma` z toru, bez drugiego bilansu. `oplyw.js` rysuje przy niej samą parę i wiry za klapami.
  Bryła jest tępa i bez pokładu, więc tylko ona ma: `fala` (grubsza warstwa pod osłoną), `zaslona` i `szyja` (gaz oderwany od krawędzi
  podstawy), `ogon` (najkrótszy, inaczej rozchodzi się jak wachlarz), `chowanie` (za małe: gaz owija otwarte położenie zamkniętych klap)
  i `jony` (różowy ogon także w wolniejszym zejściu pionowym). AGENT: bez `opcje` WGSL okrętów ma zostać co do znaku ten sam.
  Żar liczy `zarPoszycia` w materiale kadłuba. Kierunek prądu i wymiary klapy idą na obiekt, bo każdy węzeł ma własny układ.
  Po przewinięciu toru temperatura jest z nowej chwili. W zejściu pionowym plazma zaczyna się ok. 60 km, a pełna jest poniżej 30 km; z orbity od 74 km.
  Ogon bierze przekrój sprzed dysz (`rufa`), bo ich cienkie ściany dawały w nim kratkę, a cień szerokiej podstawy gaśnie szybciej niż na
  okręcie (`cien`), inaczej za koroną było przewężenie. Iskry startują z krawędzi podstawy (`iskryIglicy`): spod środka leciałyby w bryłę.
  Przełącznik „Plazma: jak w grze / Dawna” w panelu wyboru lądowiska czeka na ocenę. Test `cytadelaPlazma`.
- Grunt lądowania zajmuje 16 z 16 próbników (`wgsl-planety.mjs --tryby cytadela`): nowa tekstura tylko przez `textureLoad`
  z `setSampler(false)` na `NearestFilter`. Drobne fale wiatru strona ma (`woda.js`, ocean FFT). `zmarszczki.js` z gry to kręgi po strzałach
  i dyszach nad wodą: tu nie ma ich co wywołać, bo `skaner.js` odrzuca lądowisko z wodą pod dyszami (hamulce sięgają 153 m od osi).
- `sladChmur.js` rozkłada impuls oporu osłony i strug hamujących na przekroje co 50 m n.p.m.
  Pozycje i czas przejścia pochodzą z toru lotu. Ekspansja korzysta z czasu fizyki, dryf
  z wiatru chmur i zegara pogody. Po 35 s prześwit zaczyna zarastać, po 180 s zanika.
  `przeplywChmur.js` przenosi krople na obrzeże przekroju i zagęszcza je zgodnie z pochodną
  odwzorowania pola. Widok, samoocienienie i cień na ziemi czytają to samo pole.
  Powrót do mapy zeruje ślad. Domyślnie jest pogoda planety, ta sama co w grze (użytkownik 2026-12-28: „pojawaiaja sie nagle
  wokolo niego chmury”). „Ławica nad celem” na mapie ułatwia obejrzenie efektu. Zmienia ją tylko `krokLawicy`: narasta 3 s, a po
  zmianie celu gaśnie w starym miejscu, zanim wróci nad nowym. Na czystym niebie prześwit nie powstaje.
  `chmury.osLadowiska` niesie stały pion wybranego celu do `ustawFazeChmur`. Przy obrocie
  pod Altem oko przesuwa się w trzech osiach. Położenie próbek uwzględnia cały ten ruch
  względem podstawy chmur nad celem. Pion kadłuba i położenie śladu są liczone osobno.
- Zapłon po wejściu w atmosferę wyznacza początek hamowania na torze lotu. `przyziemienie.js`
  podaje wysokość, czas od zapłonu i czas od kontaktu do `efektyPrzyziemienia` z budowy miasta.
  Moc optyczna 36 strug i rozlew przy gruncie są wspólne dla obu dem. Siła hamowania w symulacji
  pozostaje niezależna. Fala uderzeniowa przesuwa próbki obrazu i bloomu. Płonący las, popiół
  i osmalenie opisuje reguła `ogien-obraz`. `pylNaStoku.js` pobiera siatkę 65 × 65 wysokości dla odblasku i dla ognia.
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
  `--budowa` po locie klika „Buduj miasto”, stawia drogę i strefę, wraca na mapę i do miasta, włącza noc
  i pilnuje, że strona się nie przeładowała. Kod shaderów sprawdza `node scripts/webgpu/wgsl-planety.mjs --tryby cytadela`.
  `--turbulencje` sprawdza 6144 sondy GPU przed i po projekcji, temperaturę, koncentrację
  elektronów, poświatę i bezruch pola na pauzie. Kadr `jonizacja` pokazuje odczyty panelu.
  `--film` zapisuje 5 s obrazu z kanwy dema w czasie rzeczywistym w `wejscie.webm`.

## Miasto na prawdziwej planecie

Decyzja użytkownika 2026-12-27: „prawdziwa planeta, bez przeladowywania z »buduj miasto«”. Docelowo ten sam builder działa w grze
(misja założenia kolonii, wybór planety, lądowanie) i osobno, więc nic w nim nie zakłada Planety 21 na sztywno.

- `ladowanie-cytadeli/miasto.js` wczytuje stronę budowy w tle na mapie, prowadzi najazd kamery, powrót na mapę i do miasta.
  `uruchomBudowe(G)` w `budowa-miasta.js` to ta sama strona co dawniej, tylko u gospodarza `G` (`budowa-miasta/naPlanecie.js`):
  bez własnego renderera, nieba, gruntu, lasu i postu. Pętlę prowadzi `start.js`: `hak.klatka()` → kamera miasta →
  `kadr.ustawBudowe` → rysunek Core3D. HTML i CSS panelu są w `ui/strona.js`, wspólne dla obu wejść.
- UKŁAD. Scena stoi pod okiem, więc co klatkę jedzie cała grupa miasta. Wzór przypięty do świata bierze `pozycja` gospodarza
  (metry miasta), nie `positionWorld`. Materiał, który sam liczy położenie kamery względem egzemplarza, potrzebuje `doMiasta`.
- WYSOKOŚĆ MIASTA (2026-12-27, zlecenie „rob zobcza i mosty”). Miasto stoi na `wysokosc(x, y)`: terenie rozmytym na 40 m, płaskim
  w kręgu cytadeli (`WysokoscMiasta`, `teren.baza`), a pod drogą i działką równym w poprzek (`PoleZabudowy.wysokosc`). Zależy tylko
  od planety, więc kolejność budowy niczego nie zmienia, a robót ziemnych jest zwykle do 2–6 m. Logika dróg i stref zostaje płaska.
  Nowa rzecz w mieście bierze wysokość z tej funkcji (strona podaje ją jako `wysokosc`), nigdy z z = 0. Po zmianie drogi obok
  `G.zabudowa` zwraca ramkę, w której wysokość się ruszyła, i strona przestawia w niej grunt, komórki, budynki i cokoły.
- GRUNT. `PoleZabudowy` (`src/game/cityBuilder/terenBudowy.js`) trzyma na kratce 8 m odległość od zabudowy, odległość od wszystkiego,
  co usuwa rośliny (także mostów), i wysokość `f`. `terenMiasta.tsl.js` wpina ją w haki `ladowisko`: grunt dochodzi do `f`, przechodzi
  skarpą w stok, rośliny znikają, a budynki rzucają cień na łąkę. Siatki dróg i stref kładzie na tej samej kratce `polozNaTerenie`
  (`naTerenie.js`). ZIEMIA MIASTA TO TRÓJKĄTY OCZEK: dwa na oczko, z przekątną od (i, j) do (i + 1, j + 1). Tak samo łamią ją logika (`PoleZabudowy.ziemia`),
  siatki (cięcie dokładnie po tych liniach) i planeta (`ziemia` w TSL), więc warstwy leżące centymetr nad sobą nie przecinają się na żadnym stoku.
  Zmiana jednej z trzech kopii wymaga zmiany pozostałych. Odczyt dwuliniowy (`czytaj`) zostaje tylko dla odległości od zabudowy.
  Wzór skarpy ma dwie kopie: `wyrownanie` (JS) i lustro w TSL. Haki działają od `U.czynne`.
  Rośliny: najpierw miasto, potem hak lądowania. On chowa korony nad obserwatorem pod ziemię, a wyrównanie podniosłoby je z powrotem.
- RÓWNA JEZDNIA. W kratce `f` odcinki drogi ważą według odległości od osi i od swojego końca (`wagaDrogi`). Średnia po równo daje garb
  przy każdym węźle, do pół metra. Jezdnia mostu na pierwszych 14 m od styku leży na `f`, dlatego `obrazSkladowej` bierze `wysokosc`.
- WSKAZYWANIE. Promień kursora jest w wysokościach bezwzględnych, a `w.z` w stanie to wysokość nad gruntem. `drogiPodPromieniem` dostaje więc
  `grunt`, inaczej na wzgórzu buldożer łapie inną drogę.
- GDZIE WOLNO (`problemyTerenu`, liczby w `WYSOKOSC` i `TEREN`). Droga ma granicę nachylenia wzdłuż osi: 17% jednopasmowa, 15%
  dwupasmowa, 12% i 10% szersze. Pod górę prowadzi się ją ukosem. Komórka strefy powstaje do 26% i nie nad wodą. Działka budowli
  osobnej jest pozioma, do 14 m przesuniętej ziemi. Test `tests/terenBudowy.test.mjs`.
- MOST NAD WODĄ powstaje sam: `mostyNadWoda` znajduje wodę na trasie i wynosi jezdnię łukiem od przyczółka do przyczółka (węzły
  z `w.z` co 28 m). Dalej to zwykły poziom drogi. `obrazSkladowej(…, { teren })` rysuje go w wysokościach bezwzględnych, z filarami
  do dna, a niski początek leży na nasypie z gruntu. Most kończący się w wodzie jest odrzucany.
- TUNEL (`src/game/cityBuilder/tunelePlanety.js`, test `tests/tunelePlanety.test.mjs`). W stanie są tylko węzły z ujemnym `w.z`.
  Wykop, portale i mury wynikają z różnicy między prawdziwym gruntem a prostą jezdnią (`przekrojTunelu`). Tunel zaczyna się przy 5,4 m
  gruntu nad jezdnią, mniej niż poziom −1, inaczej na równym byłby sam wykop. Poziom pod gruntem na którymkolwiek końcu i wzgórze
  na trasie dają przejazd na wylot z końcami na gruncie (`tunelPrzezWzgorze`). Odmowy: mur ponad 15 m, wjazd bliżej niż 24 m
  od wody, mniej niż 7 m ziemi nad stropem pod wodą, koniec w zboczu. Skrzyżowanie pod ziemią kończy łańcuch i nie ma własnej komory. Zagłębienie
  terenu do 70 m między dwoma tunelami zostaje przysypane, inaczej płytki tunel miałby dziurę pośrodku.
- STYK TUNELU Z DROGĄ: pierwszy przekrój tunelu leży na cięciu drogi (`kier` w `tuneleStanu`, skręcenie zanika w głąb), a jego jezdnia na
  wysokości drogi zmierzonej w poprzek węzła (zanika na 14 m, `TUNEL.styk`). Droga dobudowana po tunelu i budowla obok wyrównują grunt bez
  zmiany kształtu tunelu, dlatego siatka powstaje od nowa po zmianie `podpisGruntu`, nie tylko klucza. Bez tego w styku widać na wylot przez otwór w gruncie.
- OTWÓR W GRUNCIE (`budowa-miasta/tuneleTerenu.tsl.js`) to `Discard` pikseli z rzadkiej kratki `KratkaOtworow` (kafelki co 2 m tylko
  przy wykopach). Ten sam odczyt chowa drzewa, trawę i kamienie. Haki tuneli idą po hakach miasta. `brylyZabudowy` i obraz mostów
  omijają krawędzie tunelu (`krawedzTunelu`, `bezTuneli`), bo nasyp zasypałby wykop. Dojazd, dopóki leży na ziemi,
  wyrównuje `brylyTunelu`. Rośliny kończą się 6,5 m przed murem, inaczej korony zakrywają wjazd. Lądowanie chowa
  kamienie z płyty płytko pod ziemię, więc nad tunelem schodzą głębiej (kanał G kratki), bo wystawałyby z jego stropu. Mury i nawierzchnia idą do `grunt.ustawStrefe`
  z `bezwzgledne`. Wnętrze ma własne światło: mapa cienia miasta nie zna gór planety.
- BUDYNEK stoi poziomo na wysokości z `podlogaBudynku` (`iBmB.w` rekordu, materiały z `podnies`). Różnicę do ulicy zasłania mur
  z `cokoly3D.js`, a od strony wzniesienia dom osiedla ma ścięty taras (reguła `drogi-osiedli`, „Zbocze”). Grunt planety znika pod tarasem przez kanał A
  tekstury odległości (`wyslijTarasy`: 0 w oczkach przy tarasie) i `Discard` w `gleba`, tylko w głębi zabudowy, gdzie zakrywają go siatki miasta.
- KLIK W BUDYNEK (bez narzędzia) trafia promieniem w bryłę rzutu z wysokością modelu (`budynekPodKursorem`), nie w grunt pod kursorem:
  wieża zasłania ulicę za sobą. Kartę rysuje `ui/pasek.js` z `hak.budynek()`. Panele podatków i imprez stoją w tym samym miejscu, więc
  otwiera je `otworzPanel`, który zamyka drugi.
- PANELE PASKA odświeżają się co 500 ms tylko przez `wpisz(id, html)`. Zwykła podmiana `innerHTML` między wciśnięciem a puszczeniem myszy gubi klik.
- MAPA WARTOŚCI MIEJSCA (`wartosc3D.js`): siatka tylko na komórkach miasta, barwa z tekstury 160 × 160. Włącza ją panel ludności, wartość
  z powodami pokazuje etykieta przy kursorze (bez narzędzia).
- TAFLE MODELI tn-1: eksport glTF odwraca `v` drugiego UV, a materiał liczy szybę od dołu. `prostujTafle` prostuje role szyb, drzwi, szyldów i ekranów
  w modelach bez `uv1_v: 'w-gore'` w JSON-ie. `para` i `zar` też (dawniej para wisiała oderwana nad kominem).
- KAMERA patrzy na średnią wysokość okolicy, kursor trafia w prawdziwy grunt marszem promienia. Nad dachami oko się unosi, a nie odsuwa
  (`ogranicz`), bo cofnięte trafiałoby nad następny dach i skakało. Nakładki narzędzi przesuwa w głębi `nadLasem.js`, bo inaczej siatkę
  i komórki zasłaniałyby korony. Na zabudowanej ziemi przesunięcia nie ma (atrybut `las`), bo zakryłoby niskie domy.
- KOSZT POLECENIA. Zmiana drogi przestawia wierzchołki stref w ramce (`przelozNaTerenie`), a wysokość liczy tylko przy drogach i działkach.
  Układ i grunt przeciętych dzielnic liczy `przygotujObraz` po jednej na klatkę, zanim `przebudujObraz` podmieni obraz. Grunt stref bierz przez
  `gruntStrefyZPamieci`. Polecenie trwa więc kilka klatek: klik i następne polecenie w tym czasie czekają na swoją kolej.
  Kafle `WysokoscMiasta` powstają na zapas w klatce (`dogrzej`), bo jeden nowy to 20–150 ms.
- PRÓBNIKI. Grunt lądowania zajmuje 16 z 16. Nowa tekstura w hakach tylko przez `textureLoad` i z filtrem `NearestFilter`, bo three
  zakłada próbnik każdej teksturze, którą da się filtrować (`setSampler(false)` tego nie zmienia). Dlatego mapa cienia
  (`cienMiasta.js`) nie ma porównania sprzętowego. Pilnuje `wgsl-planety.mjs --tryby cytadela`.
- ŚWIATŁO. Światła strony budowy są opisem (`utworzScene`), rysuje jedno Słońce sceny. Mapa cienia odświeża się tylko po zmianie,
  a jej macierz jedzie razem z grupą, inaczej cienie pływają pod kamerą. Mgła i cień chmur wchodzą przez `outputNode`
  (`owin`). Nowy materiał miasta dostaje je sam, nakładki (`MeshBasicNodeMaterial`) nie.
- PUSTE PARTIE. Typów budowli jest ponad pół tysiąca i każda partia bez egzemplarzy kosztowałaby w klatce tyle co rysowana.
  `sprawdzPusta` chowa je maską warstw, nie `visible`, bo tym polem rządzą moduły budynków i lasu.
- NOC (`ladowanie-cytadeli/nocPlanety.js`). Materiały planety znają jedno źródło światła, więc księżyc jest tym samym Słońcem
  po zachodzie: kierunek wraca nad horyzont, a gotowa barwa jest mnożona przez `NOC.ksiezyc`. Mnożnik wchodzi przez `pogoda.widok`,
  `pogoda.powietrze`, hak `barwa` oraz wyjście gruntu i nieba, bez zmian w `planeta-seamless`. Nowy materiał planety musi przejść przez
  jedno z tych miejsc, inaczej nocą świeci jak w dzień. Jasność nieba o zmierzchu ogranicza `POSWIATA.niebo`, a przy samym Słońcu `przySloncu`, żeby chmury wokół
  niego oślepiały jak w grze. Kadłub bierze `widokKadluba`, bo świecą go lampy sceny. Poświata miasta to udział
  zabudowy na kratce 64 m. Porę prowadzi `dobaMiasta.js` (niżej: DOBA).
  Samo obniżenie Słońca daje brudny brąz, a Słońce pod horyzontem czerń. Niebo ciemnieje do `NOC.niebo` tuż nad horyzontem
  (`NAD_HORYZONTEM`): przy samej linii ma jasność mgły na gruncie, inaczej widać twardą kreskę.
- NIEBO, SŁOŃCE I GWIAZDY Z GRY (`ladowanie-cytadeli/niebosklon.js`). Scena powstaje z `gra` = true, więc niebo to `nieboGry.js` z alfą, a za nim stoją
  tarcza i korona `SlonceNowe` oraz sfera gwiazd. Blask, sondę zasłonięcia i smugi od sylwetek składa post w `przyziemienie.js` z modułów `src/3d/slonce/`.
  Rachunek siły bierze `Core3D._updateSunGlare` na obiekcie dziedziczącym po Core3D, bez flagi `jedenSwiat`. KOLEJNOŚĆ: wszystko za powietrzem jest na liście
  nieprzezroczystych (grunt → gwiazdy 2 → tarcza 3 → korona 5 → niebo 10; z tej odległości gwiazdy i tarcza mają tę samą głębię, więc rozstrzyga kolejność), a szkło, para i plazma dopiero po niej, inaczej niebo by je zakryło. Alfa celu niesie
  znaczniki Słońca (reguła `slonce-gry`): nieprzezroczysty materiał z własnym `fragmentNode` oddaje 1. Tarczę prowadzi `G.doba.slonce`, nie kierunek światła, bo nocą to księżyc.
  Nocą gwiazdy przepuszcza uniform `gwiazdyNoca` w `nieboGry.js` (tylko ta strona), a zasłania je prawdziwa przepuszczalność chmur. Teksturę, jasność i obrót podaje `G.nieboNocy`.
- DOBA (`src/game/cityBuilder/dobaMiasta.js`, test `tests/dobaMiasta.test.mjs`; decyzja użytkownika 2026-12-28: „robimy dobę ze zmieniającym się
  niebem”). Zegar miasta daje godzinę (30 min na dobę przy 1×), a ten moduł kierunek światła, barwę i zapalanie lamp. Długość nocy wynika
  z toru Słońca, nie z tempa zegara. Tor o `GODZINA_STARTU` przechodzi przez `SLONCE_LADOWISKA`: po zmianie jednego policz drugie. Księżyc to odbicie Słońca spod
  horyzontu, więc światło nigdy nie przeskakuje. Tryb nieba (`NieboMiasta`) zatrzymuje tylko obraz, zegar idzie dalej.
- ZEGAR NA STRONIE: `zegar` (`zegarMiasta.js`) rusza w klatce przed gospodarką i idzie razem z nią w `hak.przewin`. Tę samą godzinę dostają gospodarka
  (prąd, imprezy, agenci) i `G.godzina` (niebo), także w pauzie. `S.pora` na planecie jest skutkiem nieba (`G.noc`), nie wyborem: przycisk i P
  przełączają `G.niebo` (doba, zawsze dzień, zawsze noc). Zapis ma pole `zegar`, dawny bez niego zaczyna rano. Do zrzutów: `hak.zegar(godzina)`.
  Okna zapalają się po kolei (`zapalanie.tsl.js`, uniform `uOkna`), płaska strona go nie ma i świeci wszystkim naraz.
- BUDOWLE ZE STANEM (`stanyBudowli.js`, test `stanyBudowli`): magazyn energii świeci tyloma polami, ile ma prądu, ratusz pokazuje godzinę miasta na
  tarczach i salę obrad w godzinach pracy, prom siada w porcie z przylotem ludzi. Strona pyta co klatkę i podaje wynik przez `budynki.ustawStan`
  (pisze tylko zmianę). Następna taka budowla = wpis w tym module. Do zrzutów: `hak.stanBudowli(rodzaj, { scena, dach })`.
- MENU PASKA (układ użytkownika 2026-12-28: „1. drogi 2. strefy 3. Uslugi […] 4. Przemysl 5. Rozrywka”): podział budowli w `ui/menuBudowli.js`, test `menuBudowli`.
  Nowa budowla w katalogu = wpis tam, inaczej test pada. Usługi i Rozrywka mają dwa stopnie, każda grupa jest osobną stroną tacy, więc przejście to zwykła zmiana jej
  kształtu. Grupa z jedną budowlą od razu ją wybiera. Cyfra przy zamkniętej tacy otwiera kategorię, przy otwartej wybiera pozycję. Esc: odłóż budowlę, stopień wyżej,
  zamknij. Buldożer (B) i Cofnij stoją przy sterowaniu kamerą. Miniatury kart: `ui/miniatury.js`, bez wpisu jest ikona grupy.
- OBRZEŻA BUDOWLI (`obrzezaBudowli.js`, test `obrzezaBudowli`): budowla zdejmuje całe komórki strefy, więc pomalowane komórki obok działki dostają sam
  grunt strefy, bez domów. To pochodna stanu, zapis jej nie zna.
- PRACA W PORCJACH po poleceniu: `porcjami()` mieści w klatce kilka kroków (6 ms) i czeka na samą klatkę. `czekajKlatek` domyślnie czeka też na kartę
  graficzną, to jest dla pomiarów i zrzutów.
- CIEŃ PRZY RUCHOMYM SŁOŃCU (`cienMiasta.js`): nowa mapa co 0,5° (`KrokiCienia`), a obraz stale przechodzi z poprzedniej w nową. W klatce
  rysowania mapy światło sceny stoi tam, gdzie mapa. Tekstura głębi bez celu dostaje w three liczbę próbek bieżącego celu, dlatego obie
  mają `renderTarget`.
- RZECZY W NIESKOŃCZONOŚCI (gwiazdy, tarcza Słońca, korona) przechodzą przez `naDalekiej` (`ladowanie-cytadeli/dalekieNiebo.tsl.js`, test
  `tests/dalekieNiebo.test.mjs`): stała głębia tuż przed daleką płaszczyzną, bez zapisu, kolejność z `renderOrder`. Sfera w prawdziwej
  odległości dostaje we float32 głębię 1 albo większą, zależnie od `kamera.near`, i karta odcina jej trójkąty.
- NOCNE NIEBO (`src/game/cityBuilder/nieboNocy.js`, wypiek `scripts/webgpu/niebo-miasta.mjs`): trzy sfery `public/assets/niebo-miasta-*.webp` bez
  gwiazd, przełącznik „Niebo nocą” czeka na wybór użytkownika. Pochylona kamera widzi ok. 15° nieba, więc mgławice mają po kilkanaście stopni
  i leżą na 8–25°. Obrót idzie wokół pionu, inaczej uciekłyby pod horyzont. Mgła na gruncie i niebo przy horyzoncie ciemnieją nocą tym
  samym `U.mgla`, osobno robią twardą kreskę.
- OKNA WEDŁUG MIESZKAŃCÓW (`src/game/cityBuilder/oknaDomu.js`, na karcie `zapalanie.tsl.js`; użytkownik 2026-12-28: „jak ludzie wchodza to sie zapala tyle
  ilu ma ludzi”). `budynki.ustawMieszkancow(id, udzial 0–1 | null)`: wieczorem świeci dokładnie tyle lokali, zawsze te same, nowe po jednym; pusty dom jest
  ciemny razem z klatką, drzwiami i lampami. `null` — dawny wygląd z losu. Kod siedzi w `iBmC.w` nad flagami rysunku i cienia (`flagi + 4 × kod`), więc bity
  flag czytać przez resztę z dzielenia. Los lokalu liczy się na liczbach całkowitych: `hasz31` zaokrągla się na karcie inaczej niż na procesorze i liczba
  okien by się nie zgadzała. Tylko budowle tn-1. Szyby cokołu na zboczu (`cokoly3D.js`) nie znają mieszkańców.
  JEDNO MIESZKANIE = JEDEN STAN: zajęcie i chwila zapalenia o zmierzchu (`losZapalania`) liczą się z numeru lokalu, nigdy z miejsca na ścianie, bo kratka
  tnie okno na kawałki. Szyby takiego domu nie odbijają zmyślonych zapalonych okien z naprzeciwka (`cudze` w `szkloMiasta.js`): na ciemnym domu wyglądały
  jak usterka.
- PRÓBA PRĄDU: `budynki.ustawProbePradu(id, postep 0–1 | null)`, ok. 5 s czasu PRAWDZIWEGO, naraz 8 domów. Postęp idzie uniformem, rekordów co klatkę nie
  przepisuje. Mruga miękko i najwyżej 3 razy na sekundę, także w grze 3×. Światło na ulicy (`swiatloOkien`) idzie za mieszkańcami skokami co 1/8, a na próbę
  prądu nie reaguje, bo każda zmiana to nowe liczenie bloków dookoła domu.
- NEONY na połowę (wybór użytkownika 2026-12-27: „daj polowe”): `SILA_NEONOW` w `budowa-miasta/budynki3D.js`, dzień i noc, na planecie
  i na płaskiej stronie. Przełącznika nie ma. Neony i okna budynków z kupionego generatora są w jednej teksturze, więc przygasają razem.
  Inne strony wołają `materialCcg` bez `sila` i mają dawny obraz.
- OTOCZENIE miasta (PMREM, `otoczenieMiasta.js`) powstaje przed `debug.ready`: generator tworzy cztery pipeline'y synchronicznie.
- CHMURY zostają po horyzont z każdej wysokości. Zasłaniałyby plac budowy dopiero nad swoją podstawą, więc od 700 do 1230 m n.p.m. rozsuwają się w kole wokół
  miasta, które obejmuje oko, punkt patrzenia i 1,6 km zapasu (`przejasnienie.js`, test `przejasnienieMiasta`). Koło nie zależy od kierunku patrzenia, więc obrót kamery
  niczego nie topi. Wchodzi przez hak `pogoda` w `przeplywChmur.js`: na brzegu ubywa masy frontu (kłęby kruszeją, zamiast blednąć), a środek pomija wszystkie odczyty. Nie gaś
  `obloki` dla całej planety: razem z chmurami znikają smugi Słońca (`promienie.js`).
- LAS STOI WOKÓŁ MIASTA (`planeta-seamless/oknoNaStale.js`, `LAS_STALY` w `gestyLas.js`, testy `lasStaly`; użytkownik 2026-12-28: „widac linie drzew albo puste drzewa […] Drzewa lubia
  tez miec »zaplon«”). Okna siewu są przypięte do lądowiska (`zakotwicz` w `start.js`) i większe od zasięgu rysunku, więc kamera nad miastem niczego nie dosiewa. Gdzie płatu jeszcze nie
  ma, granica cofa się przed niego od razu (`zasiegBezDziur`): drzewa 3D przechodzą w obrazki, a obrazki w korony w pikselu gruntu (`u.dalekiLas.koniec`). Wraca przenikaniem w 0,4 s.
  Daleki las ma ziarno (`ziarnoLasu` w `dalekiLas.js`), bo sama średnia barwa kończyła się na granicy obrazków gładką plamą. W grze wszystko po staremu (`opcje.lasStaly`).
- PROMIENIE SŁOŃCA (`ladowanie-cytadeli/promienieMiasta.js`, test `promienieMiasta`; użytkownik 2026-12-28: „w builderze nie moglem dostrzec god raysow”). Smugi planety świecą
  tylko pod Słońce, a kamera budowania patrzy 50° w dół. Osobny przebieg po narysowaniu sceny idzie z głębi całego kadru przez prześwity w chmurach i przez mapę cienia miasta, a filtr
  porównuje UDZIAŁ drogi w słońcu z otoczeniem (nie jasność, bo ta rośnie z odległością), więc jest snop, nie mgła. Mały kontrast tłumi `KOLANO`, a równa mgiełka
  (`MGIELKA`) zaczyna się dopiero 1,5 km od oka: bliżej wybiela zieleń i fasady. Chmury i budynki mają
  osobny kontrast (kanał A celu): powietrze między budynkami mnoży jedna próbka cienia chmur, a liczona razem rysowała o zmierzchu rząd kresek nad pustym lasem. DZIURA W CHMURACH jest tylko w obrazie: światło i cień biorą pełną pogodę (`doSwiatla` w `chmury.js`).
  Smugi gasną między 5° a 0,5° nad horyzontem (`SMUGI_NISKO`), w grze jak dotąd. Przełącznik `w-promienie` (delikatne / mocne / wyłączone) czeka na wybór użytkownika.
- AGENT: `Core3D._post` jest rozgrzany shaderem gry, zanim strona poda swoje wyjście. Po zmianie `outputNode` ustaw `needsUpdate = true`, inaczej three bez błędu rysuje dalej stary shader.
- PŁYNNOŚĆ MIASTA: `start.js` używa regulatora z gry (`src/gra/planeta21/plynnosc.js`, `gruntWSkali.js`) z granicą `KLATEK` = 100. Schodzą chmury i cieniowanie gruntu, miasto, korony
  i krawędzie gór zostają ostre. Regulator czyta zegar karty, więc pętla woła `Core3D._gpuTimerGate()` i `_gpuTimerAfterRender()`. Otwór tunelu musi być też w `maskNode` gruntu
  (`pozaOtworem`), bo `Discard` z `gleba` nie działa w siatce, która tylko odczytuje mniejszy cel. W przejściu w glob (`START_PRZELOTU`) grunt jest zawsze pełny.
- „Kamera gry” (K) to ta sama perspektywa zablokowana pod kątem 40° od pionu, z obrotem Q / E co 90°.
- Dawne wejścia zostają: `#skrocone`, `?start=dawny` i `#ladowisko=lon,lat` mają własny renderer i płaski teren.
- LINIE I RURY POZA ULICAMI (Usługi → Prąd „Linia energetyczna”, Usługi → Woda i ścieki „Rury”): stan, koszt i przepływy opisuje reguła `gospodarka-miasta`.
  Kształt robi `trasaPolaczen.js` z punktów gracza i terenu, nie z zapisu: słupy co 60–120 m, w wodzie i na ulicy nigdy, rura na podporach, a pod ulicą, strefą i
  budowlą w ziemi. Każde polecenie układa wszystkie trasy od nowa (`odswiezPolaczenia`), bo nowa ulica chowa rurę. Pas bez drzew: `brylyPolaczen` w `brylyZabudowy`.
  Obraz: `polaczenia3D.js`, jedna siatka na połączenie, jeden materiał, `front` budowy w `userData` (jedzie z dronami `budowaDrog.js`). Narzędzie `polaczenie`:
  klik w ulicę albo źródło zaczyna i kończy, każdy inny dokłada punkt, prawy przycisk cofa punkt.
  Słupy, podpory, armatura i stacje to modele `tn-bo-siec-*` rysowane jak budynki (`modeleSieci.js`, wczytanie przy pierwszym połączeniu); wysokość słupa niesie `dach`,
  lampki `scena`. Koniec rury bez styku z inną rurą schodzi w ziemię.
- MEBLE ULICY (`mebleUlicy3D.js`, model `tn2/tn-bo-ulica`): `ustaw(lista)` bierze swoje rodziny z listy propów, resztę rysuje dawny `propy`. Poziom na sztukę z
  odległości od kamery. Światło kloszy: `swiatloMiasta.propy` w `odswiezPropy`, tabela `KLOSZE`. `_par` = 1, 1, 1 to wartość DOMYŚLNA modeli tn-1, więc znacznik
  w `_par` musi się od niej różnić (drewno: x = 1, z = 0; goła szyba: z = 0), inaczej obejmie wszystkie budynki. Hak: `__budowa.meble`.
  Latarnie dróg głównych to ten sam rysownik: listę robi `latarnieUlic.js` (`latarnieDrogGlownych`), a światło co stały odstęp wtedy gaśnie. Rabaty: `P.rabaty.model`.
- BUDYNKI TUŻ PRZY KAMERZE: trzeci poziom modeli tn-1 z plików `<model>-blisko.tnm` (`POZIOM_TUZ` i `progiTuz` w `bliska3D.js`, rozpakowanie w wątku `tuzTn.worker.js`).
  Najwyżej 200 MB na karcie, potem schodzi model najdawniej widziany. Tymczasowy przełącznik `w-tuz` w „Wygląd” czeka na ocenę użytkownika.
- PUSTE PARTIE (`pustePartie.js`): siatkę bez egzemplarzy chowa maska warstw, `visible` zostaje true. Three kasuje graf węzłów po ostatnim użytkowniku, więc
  siatka, która ma trzymać graf rzadkiego materiału także w cieniu (partia rozgrzewkowa druku), dostaje `mesh.userData.trzymaGraf`. Test `pustePartie`.
- WSPÓLNY BUFOR REKORDÓW (szyby, para): po powiększeniu partii drugi rysunek dostaje NOWĄ geometrię (`podepnijRekordy` w `budowleTn.js`, test `partieRekordy`).
  Podmiana `InterleavedBufferAttribute` w tej samej geometrii three widzi od r188 (na r183 karta odrzucała klatkę, „Instance range”). Widać to tylko w `uncapturederror`.
- DZIAŁKI BUDOWLI NA ZBOCZU: budowla stoi poziomo, a kratka wysokości ma oczko 8 m, więc jej przejście do wyższego sąsiada wchodziło na działkę. Ziemia
  w prostokącie działki nie wychodzi nad jej poziom (`DZIALKA` w `terenBudowy.js`: `wysokosc` i `wysokoscPo`, na karcie `naDzialce` w `terenMiasta.tsl.js`,
  numer działki w kanale A). `f` zostaje bez zmian, bo leżą na niej ulice. Mury z boków i z tyłu: `muryDzialek.js`, front jest otwarty. Test `cityBuilderDzialkiBudowli`.
- PROMIENIE SŁOŃCA: tymczasowy przełącznik `w-promienie` w „Wygląd”, czeka na wybór użytkownika.
- NIEBO NOCĄ: tymczasowy przełącznik `w-niebo` w „Wygląd” (klucze `NIEBA` z `nieboNocy.js`, zapamiętany w przeglądarce). Czeka na wybór użytkownika, potem zostaje jedno niebo.
- REZYDENCJE: strona co sekundę podstawia za dom z `grupa === 'patrycjusze'` model z `rezydencjaNaDzialke` (`odswiezRezydencje`), a po upadku przywraca dom. Podłoga jest
  na tarasie zastąpionego domu, a bez dróg osiedla `gora`, zawsze bez cokołu, bo mur modelu sięga 14 m w dół. Modele wczytują się dopiero przy pierwszej rezydencji.
- WIDOK SIECI (`widokSieci.js` liczy, `siec3D.js` rysuje): pasek włącza go przez `hak.siec('prad' | 'woda')`, gdy otwarta jest grupa Prąd albo Woda. Miasto przygasa, fala
  biegnie od źródeł, część bez źródła jest czerwona i przerywana, a za słaba pomarańczowa. Materiały rysują się bez testu głębi i nie ruszają alfy celu.

## Budowa miasta na płaskim terenie (dawne wejścia)

- Z adresu `ladowisko.js` bierze tylko współrzędne w radianach w `#ladowisko=lon,lat`.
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
  przed `await`, cień odśwież po kompilacjach. `uSpalenie` to skalar (na r183 ginęła zmiana W przy „Pomiń”).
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
