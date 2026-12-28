---
paths:
  - "dema/budowa-miasta/ogien*"
  - "dema/ladowanie-cytadeli/pozarLasu*"
  - "dema/ladowanie-cytadeli/ogienLasu*"
  - "dema/ladowanie-cytadeli/kikutyLasu*"
  - "scripts/blender/ogien/**"
  - "assets/ogien/**"
  - "tests/ogienMiasta.test.mjs"
  - "tests/pozarLasu.test.mjs"
  - "tests/ogienDym.test.mjs"
  - "tests/ogienShadery.test.mjs"
---

# Ogień i dym: obraz (las po lądowaniu, pożary budynków)

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Kiedy i co się pali w mieście: `pozary-miasta`. Lądowanie i budowa: `budowa-planeta`.
> Zlecenie użytkownika 2026-12-28: „pozary i ogien. / potrzebe zeby dzialal straz pozarna i pcozatek - ladowanie cytadeli - powinno wypalic drzewa.”
> Wzór wyglądu wskazał on sam: przykład three.js `webgpu_volume_fire`, z uwagą „pewnie bedzie obciazajacy i slaby wydajnosciowo”.

## Zapis ognia

- Ogień i dym są policzone RAZ, a gra odtwarza zapętlony zapis z `assets/ogien/` (`ogien.json` i dwa pliki `.bin` spakowane gzipem, razem 18 MB na karcie).
- PŁOMIEŃ to symulacja płynu z Blendera: `blender -b -t 2 --factory-startup --python scripts/blender/ogien/symulacja.py -- 128 62`, potem
  `python scripts/blender/ogien/atlas.py`. Podgląd bez zapisu: `--podglad`, plansza w `.tmp/pozary/`.
- DYM liczy sam Python (`scripts/blender/ogien/dym.py`, `licz 0 2` i `licz 1 2` naraz, potem `zloz`, razem ok. 6 min): kłęby z komórkowego szumu w bryle
  i światło z marszu z pięciu stron. Obraz to kawałek słupa, który domyka się w pionie i w czasie.
- STROJENIE płomienia stoi w `STR` (`symulacja.py`). Więcej wirów albo mocniejszy puls robi z niego puchatą kulę, a mały wylot go rozlewa. Mała siatka (64) daje kłąb zamiast języków.
- KAMERA PATRZY Z GÓRY, więc każda klatka płomienia jest zapisana z czterech wysokości oka. Ogień przełącza się między nimi w innym miejscu niż sąsiad, więc przejścia nie widać.
- Między klatkami obraz JEDZIE w górę (`skok`), a nie przenika sam w siebie. Większy ogień gra wolniej, z pierwiastkiem wysokości.
- Atlas płomienia: natężenie (pierwiastek), temperatura, sadza. Barwę daje paleta gry `gasFirePalette`, więc zmiana barw nie wymaga nowego zapisu.
  Atlas dymu: nachylenie światła w poprzek i wzdłuż słupa, ile światła dochodzi, krycie. Dlatego dym ma prawdziwe światło o każdej porze doby, a ogień świeci na niego od spodu.

## Rysowanie (`ogienObraz.js`, `ogienDym.js`, `ogienWoda.js`)

- Wszystkie płomienie jednego bufora to jeden rysunek, iskry drugi, dym trzeci, woda czwarty. Rekord ognia: `REKORD` × vec4, opis w nagłówku `ogienObraz.js`.
- SŁUP DYMU to płat zwrócony do oka. Procesor podaje 14 miejsc na drodze dymu, co tyle samo PROMIENI słupa (`rozstaw`): przy równych odstępach czasu dym nad wąską wieżą
  rozpadał się na kule. Każde miejsce ma swój kawałek obrazu, a piksel miesza 2–3 najbliższe, od bliższego oka do dalszego, i bliższe zasłaniają dalsze.
- Sprawdzaj dym Z KAŻDEJ STRONY, także gdy wiatr wieje na kamerę: w mieście kamerę można obrócić. Uśrednianie samych współrzędnych obrazu dawało wtedy smugi i pierścienie,
  osobne kłęby na kwadach wyglądały jak wata, a wstęga łamała się na zakrętach. Nie wracaj do nich.
- OGIEŃ ZA DYMEM: płomienie rysują się po dymie, więc każdy sam liczy w wierzchołku, ile go widać (`przezDym`). Bez tego ogień zza słupa wisiał na nim jak krople w powietrzu.
- PROPORCJE płomienia zostają z zapisu (wysoki na dwie szerokości). Rozciągnięty w pionie wygląda jak spadająca kropla. Końce języków ciemnieją od dymu (`dymek`), bez tego
  ogień na jasnej ścianie był płaską żółtą plamą.
- WODA to pasma półprzezroczystych kropel różnej jasności. Nakładają się po kilka, więc gęstsze krople robią z niej białą rurę.
- KOSZT na karcie przy 5120 × 1440 (2026-12-28): 30 płonących budynków naraz 0,73–0,85 ms, płonący las 0,3–0,5 ms z kamery gry, 0,14 ms z 5 km i 0,1 ms z najdalszego widoku, a po
  pożarze zero. Same płomienie to setne części milisekundy. Płacą dym, światło na ścianach (zasięg najwyżej 98 m) i szum osmalenia, więc oszczędzaj tam.
- AGENT: na krawędzi trójkąta cieńszego od piksela (MSAA) wartości z wierzchołków wychodzą daleko poza swój zakres. Wzór w pikselu musi to znieść (`max(0, …)`, `clamp`), inaczej
  iskra zostawia czarny piksel, a kurcząca się gałąź biały błysk na dwie klatki. Na zrzucie tego nie widać, w filmie bardzo.
- Dym nie ma stanu: miejsca liczą się z wieku dymu i siły ognia w chwili, w której powstał. Pauza, 3× i przewijanie działają same, a dym zostaje po zgaszeniu.
  Obraz jest do dymu przyklejony (`s` rośnie z wiekiem). Gdy słup się rozszerza, przenikają w niego kłęby dwa razy większe. Tuż przy oku dym się rozstępuje.
- TEMPO ŹRÓDŁA JEST STAŁE. Pętle liczą fazę jako czas gry razy tempo, a czas gry to tysiące sekund. Gdy tempo zależy od czegoś, co się zmienia (wysokość ognia, wysokość słupa,
  odległość celu wody), każda drobna zmiana przewija pętlę o dziesiątki klatek. Na zrzucie tego nie widać. Stąd `klasaTempa` w ziarnie płomienia i `bieg` słupa dymu.
- ŚWIATŁO DYMU o każdej porze doby liczy jedna funkcja (`oswietlDym`), wspólna dla lasu i miasta. O zmierzchu dym jest ciepły i gaśnie razem ze Słońcem, a nocą ciemniejszy od nieba:
  widać go od żaru, a nie od księżyca. Mnożnik nocy gruntu nie wystarcza, bo noc planety jest jasna i dym świecił w niej jak wata.
  Blask ognia na dymie jest w dzień cztery razy słabszy niż nocą: mocniejszy robił z dymu płonącego domu ochrowy kurz.
- Ogień świeci sam: noc planety mnoży gotową barwę (`nocPlanety.js`), więc blask i żar w materiałach planety są przez nią dzielone (`odNocy`, `MOC_WALKI`).

## Las po lądowaniu (`pozarLasuLiczby.js`, `pozarLasu.js`, `kikutyLasu.js`, `ogienLasu.js`)

- Pod strugami (do 235 m) las spala się w chwili, zanim cytadela stanie, i zostaje popiół. Dalej idzie fala ognia, w 11 s do 452 m. Za nią do 625 m płoną pojedyncze drzewa, a liście
  reszty brązowieją od strony ognia.
- DYM LASU to jeden pióropusz (`slupyLasu`): osiem słupów różnej wysokości po stronie, w którą wieje, zbiega się wyżej w jeden (`zbiega`), a po innych stronach stoją tylko niskie dymy.
  Cytadela i plac budowy mają zostać czytelne z kamery gry. Słupy gasną między 20 a 37 s od lądowania, rzadki obłok znika do ok. 75 s, a cienkie smużki poza terenem zabudowy do ok. 140 s.
  Dalej nie ma nic i nic się nie liczy. Równy pierścień białych słupów wokół cytadeli został odrzucony (2026-12-28): zasłaniał ją prawie całą. Dym z wiekiem jaśnieje i rzednie
  (`rzednieOd`): z samym wygaszaniem źródła po minucie wisiał nad lasem ciemny obwarzanek.
- Korony i pnie oświetla też sam silnik (`swiatloDrzewa`, uniform `strugi`): bez tego strugi rozjaśniały ziemię między drzewami, a las stał ciemny.
- Płomień drzewa stoi przed koroną (`przed` w `materialPlomieni`), inaczej z niskiego kąta zasłaniają go liście. Płomienie lasu są chłodniejsze i ciemniejsze niż w mieście
  (`ZAR`, `MOC`), bo w ścianie ognia nakładają się tysiącami: przy pełnej sile była białą plamą.
- AGENT: siatka z rozkazem pośrednim musi mieć `instanceCount` > 0, inaczej three nie rysuje jej wcale i nic o tym nie mówi. Licznik `ogienLasu()` pokazuje wtedy płomienie, których nie widać.
- STAN DRZEWA to jedna liczba: los + sekundy od zapłonu, z odległości, czasu i ziarna drzewa. Liczą ją osobno kernel drzew, wierzchołek obrazka i kernel płomieni, więc trzymaj te same
  mnożniki ziarna. Losy: popiół (większość), pniak, przewrócony pień, stojący osmalony pień, ocalałe drzewo.
- KIKUT TO PIEŃ, nie szkielet drzewa: gruba, popękana kora, zwężenie ku górze, postrzępione złamanie na własnej wysokości i kilka krótkich, tępych konarów. Kształt po ułamaniu ma każdy wierzchołek
  kory z góry (`kikutyLasu.js`), a shader tylko do niego przechodzi: konar cofa się do swojej nasady, gdy ogień przekroczy jego grubość. AGENT: pień sam się nie cofa, a gałązka znika razem
  z konarem, z którego wyrasta (`rodzic`). Bez tego w powietrzu wisiały krążki, a cienkie, zwężone gałęzie wyglądały jak czarne kolce wyrastające z ziemi w gwiazdę.
  Model zwęża koniec każdej rury mocniej, niż grube są jej gałęzie. Liście to chowają, a goły konar wyglądał jak sznur kiełbasek, więc spalony pogrubia końce (`dalej`).
- BARWA KORY PO OGNIU: czerń, grafit i popiół na wierzchu płatów, jaśniejsze drewno w pęknięciach i na złamaniu, żar tylko przez pierwsze 2,5 minuty. Rzeźba płatów liczy światło drugi raz,
  dla swojej normalnej, dlatego `barwaKory` dostaje z `gestyLas.js` funkcję `swiatlo(n)` i `probka`. AGENT: spadek wysokości bierz z różnicy o teksel. Pochodna samej próbki jest stała
  w całym tekselu i z pięciu metrów robi z kory mozaikę kwadratów.
- SPRZĄTANIE: spalone drzewo bliżej niż 13 m od działki, ulicy albo budowli znika, a leżący pień także wtedy, gdy wpada na nie czubkiem. Miejsce sprawdza ten sam hak co żywe rośliny (`ladowisko.rosliny`).
- ODRASTANIE (`odrost`, uniform z `miasto.dni`): młoda trawa wschodzi płatami od ok. jednej trzeciej doby gry, po dobie zajmuje blisko połowę pogorzeliska, po dwóch prawie całe, a po czterech
  grunt jest znowu zwykłą łąką planety. Najdłużej czarna zostaje skorupa pod strugami. Żółta obwódka na skraju znika razem z popiołem. Kikuty poza miastem zostają.
- LIŚCIE znikają przez podniesienie progu krycia, dlatego kurczą się od brzegu i brzeg się żarzy. GAŁĘZIE giną od najcieńszych.
- Domyślna kamera stoi ok. kilometra od lasu, więc bliższa część kadru to drzewa 3D, a dalsza obrazki. Pożar musi działać w obu. Osmalony pień obrazka rysuje shader (`kikut`), bo na obrazku zasłania go korona.
- ZEGAR (`zegarPozaru`): w locie z toru, po nim z zegara strony, w budowie z czasu miasta. „Pomiń lot” pokazuje las 34 s po przyziemieniu: fala przeszła, brzeg jeszcze się pali.
  Miasto wczytane z mapy ma las dopalony. Do zrzutów: `__cytadela.pozar(sekundy)`, licznik płomieni `await __cytadela.ogienLasu()`.
- Płomień drzewa schowanego przez budowę się nie rysuje.
- AGENT: haki `ladowisko.pozar` i `ladowisko.spalone` są opcjonalne. Bez nich WGSL lasu, trawy i runa gry ma zostać co do znaku ten sam (`wgsl-planety.mjs --tryby gra,trawa,las --wzor`).

## Pożary budynków (`ogienMiasta.js`, `ogienNaScianie.tsl.js`, `ogienSwiatlo.js`)

- Moduł czyta `G.pozary.lista` i niczego w niej nie zmienia. Płomienie wychodzą z prawdziwych okien i dachu: role w wierzchołkach modelu, a w modelach bez ról pionowe ściany. Otwory liczą się raz na model, po kawałku w klatkach.
- DROGA OGNIA: od jednego okna, w górę szybko, w bok wolniej, w dół najwolniej, dach na końcu. Ten sam wzór (`drogaOgnia`) ma sadza na ścianach, więc budynek czernieje tam, gdzie był ogień.
- OSMALENIE siedzi w rekordzie egzemplarza: `iBmB.y` od 8 w górę (ognisko i zasięg) i ujemne `iBmC.z`. Stany 0–2 i numery druku działają jak dotąd. Budynek w druku nie dostaje osmalenia.
- DYM rusza znad najwyższego z mocnych płomieni i przed ścianą, a nie z dachu ani ze środka muru.
- ZEGAR: gospodarka liczy co pełną sekundę, więc ogień prowadzi własny, płynny (`klatka`), który tylko się jej trzyma. Z zegarem gospodarki płomienie stały i skakały raz na sekundę.
- WODA: wóz z `agenci.gasza` (`agenciPostoj.js`) leje w najmocniej płonące okno po swojej stronie. Lufę obraca obraz (`celujDzialko`), bo on wie, w które okno leci woda: zaczyna, gdy załoga
  wysiada, a woda rusza, gdy lufa już tam patrzy, i potem nie przerywa. Strumień wychodzi z wylotu lufy (`w.dysza`), więc miejsce czytaj po obrocie.
- ŚWIATŁO idzie przez siatkę świateł gry. `swiatloPozarow` musi powstać przed pierwszym rysunkiem planety, bo wpina się w jej materiały. Z włączonym światłem grunt ma 19 zmiennych
  między etapami: ponad domyślne 16 WebGPU, ale Core3D bierze limit karty.
- Nowy model budowli: okna i drzwi muszą mieć swoje role, inaczej ogień nie ma skąd wyjść.

## Jak sprawdzić

- `node --test tests/pozarLasu.test.mjs tests/ogienMiasta.test.mjs tests/ogienDym.test.mjs tests/ogienShadery.test.mjs`, shadery: `node scripts/webgpu/wgsl-planety.mjs --tryby cytadela`.
- RUCH sprawdzaj na filmie, nie na zrzutach: przeskok dymu, zegar gospodarki i błyski gałęzi były widoczne dopiero w różnicach kolejnych klatek.
- W przeglądarce: lądowanie, `__cytadela.czasLotu(dotyk + s)` zatrzymuje kadr w wybranej chwili. Pożary budynków do zrzutów: `__budowa.probaPozarow(lista, { wolne, wozy })`.
