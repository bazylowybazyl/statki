---
paths:
  - "src/game/ringSzeroki/**"
  - "src/3d/ringSzeroki/**"
  - "src/gra/ringSzeroki/**"
  - "src/game/ringStocznia/wyspy21.js"
  - "src/game/ringStocznia/bryly21/lico21.js"
  - "src/okrety-szkielet/ring/gruntLadu.js"
  - "src/okrety-szkielet/ring/konstrukcjaRingu.js"
  - "src/okrety-szkielet/naped/trasaRingu.js"
  - "tests/ringSzeroki*.test.mjs"
  - "tests/ringKonstrukcja.test.mjs"
  - "assets/terra-nova/konstrukcja/**"
  - "scripts/ring-konstrukcja/**"
  - "scripts/webgpu/ring-konstrukcja-*.mjs"
  - "scripts/webgpu/ring-do-ziemi.mjs"
  - "scripts/webgpu/ring-jazda.mjs"
  - "scripts/webgpu/ring-lot.mjs"
  - "scripts/webgpu/ring-kadry.mjs"
  - "scripts/webgpu/ring-arkusz.mjs"
---

# Terra Nova nad Ziemią

Duża Ziemia ma jeden ring o szerokości 150 km. `duzyUklad.js` przekazuje wspólne `ladRingu` (promień, kąt R01 i ziarno) orbicie, planecie i rdzeniowi lotu. Nad Planetą 21 nie ma tego pola. G0001 pozostaje celem „Ring Terra Novy”. Nie ma przełączników kształtu, szerokości ani przylotu.

## Przekrój

Łuk s rośnie od R01 zgodnie z ruchem w kanale. Kanał stoi na z = 0, bok b rośnie od jego osi ku kosmosowi. Pion portu to +Z. W metrach od osi ląd leży na b = −6000 − h, plecy na +4000. Współrzędna d terenu biegnie od z = −150000 w górę do z = −4330. Przy otwartym torze między miastami półka schodzi do −7300, by przepuścić dolny pas. Pod portem zachodzi na płaski spód (−4350) na 20 m. Zostaje 36 m odstępu od tunelu. Kil sięga −5540.

`wyspy21.js` ogranicza zabudowę, ruch i cień do siedmiu wysp. `szerokoscTarasu` przycina także przekrój właściwego kadłuba i jego pole odległości. Pomiędzy wyspami kadłub sięga 6,4 km ku Ziemi. Zachowuje pełny profil przy grodziach i pod Palmą.

Kolizje miasta (`bryly21/miasto21.js`) stawiają nad Ziemią samą płytę wysp i te domy, które stoją w obrazie, bez fali, stropu i pasaży. Krawędź płyty i kadłuba liczy `bryly21/lico21.js` jako łamaną na wierszach siatki. Korzystają z niej kadłub, miasto i prześwit kamery (`przeswitOka.js`). Domy na danym łuku mieszczą się w `pasDomow21`. Zgodność pola z obrazem w obie strony sprawdza `HULLFALL_TESTY_DLUGIE=1 node --test tests/kolizje21Obraz.test.mjs`.

Nad Planetą 21 miasto z falą zostaje dookoła ringu, więc testy dawnego miasta (Korona, nawis, sąsiedzi Palmy) biorą Planetę 21, a testy Ziemi miejsce na wyspie. Łuki 80, 113 i 200 km leżą między wyspami. Welon w Palma Nova zaczyna się 6,7 km nad płaszczyzną gry, gdzie nie ma już dachu miasta (test `todo` w `tests/kadrPunkty.test.mjs`).

## Teren i lot

`teren.js` wyprowadza z ziarna wysokość, wilgotność i wodę. Wynik `przekroj` żyje do następnego wywołania. `siatka.js` zagęszcza przekroje przy oku i składa krawędzie na trójkątach rzadszej siatki. Pozycje powstają w double. Shader składa grube przesunięcie względem oka i lokalną resztę. Ląd i osady korzystają ze wspólnej rozgrzewki Core3D. Cień daje `sunVisibility()`, światło odbite od Ziemi daje `swiatloPlanety`, kierunek Słońca wynika z jego położenia. Materiał odczytuje pył w granicach `BeltMedium.U.active`, z dwiema kolumnami zapasu na filtr.

`gruntLadu.js` opiera kadłub na tym samym generatorze w kroku sceny, także po wyłączeniu opcjonalnych kolizji portu. Próbkuje obrys okrętu w przechyle, usuwa zagłębienie oraz składową prędkości do stoku, poszycia lub krawędzi. Tylko w zasięgu gór dzieli powierzchnię obrysu co najwyżej co 100 m. Na grzbietach i w dolinie kontakt pozostaje sztywny, bez naliczania uszkodzeń. Współrzędne szumu przechodzą przez wspólny bufor na instancję lądu. Okręty prowadzone przez platformę i automat omijają styk. Obwiednie drogi i ograniczenie hipercruise’u uwzględniają port oraz obręcz. `horyzontRingu` podaje ćwiartki obrotu, 0 w porcie, −1 nad lądem, ±2 od spodu i +1 nad plecami. Interpolacja okrętu i kamery zawija różnicę przez spód.

Przy powrocie Home i TRAVEL TO spod skosu pancerza pierwsza część drogi wychodzi promieniowo. Okręt nabiera wysokości dopiero za burtą.

## Konstrukcja: klamry, dolna ściana, plecy, tarcza

Znakiem ringu są 72 klamry z dwóch łuków. Rytm liczy `konstrukcja.js`: przęsło 29,3 km (żebro na plecach i kolumna z wieżami na dolnej ścianie), co dwudzieste stoi klamra. Faza rytmu wynika z odnogi: oba przewroty przez krawędź (`PRZELECZ`, `POWROT`) mają wypaść w połowie przęsła, gdzie ściana jest najniższa. Zmiana drogi przewrotu wymaga zgody tych liczb, pilnuje tego test. Rogi pod szyną stoją tylko pod prostym odcinkiem odnogi, bo na łukach za przewrotami szyna idzie skosem i by je przecięła.

Miejsca miast są w `MIASTA_RINGU` (wzór: `docs/nowa-gra/KONTRAKT-miasta-ringu-2026-12-27.md`). Klamra, która stanęłaby w porcie, w Palma Novie albo w mieście, odsuwa się o kilka przęseł, a reszta rozstawu zostaje. Odcinki dolnej ściany oddane na doki wpisuje się w `PRZERWY_SCIANY`: ściana kończy się wtedy na kolumnach `koniec`, a między nimi zostaje płaska `grodz`.

Arkady dolnej ściany pokazują, co trzyma ring (`konstrukcjaMaszyny.js`): przez wszystkie biegnie rura wirnika w obręczach magnesów, a między filarami stoją na zmianę cewki, żyroskopy, naciągi albo reaktory. Użytkownik dwa razy odrzucił okna na budowlach technicznych: okna ma tylko jedna mała sterownia przy wieży, doki na plecach też mają rury zamiast okien. Skalę mówi drobnica (barierki, drabiny, wózki, rzędy małych lamp), rysowana do 16 km. Źródło tarczy widać (`konstrukcjaGenerator.js`): w arkadach po obu stronach klamry stoi na rurze wirnika generator, ramię mocy oddaje prąd do pasa, a przewód prowadzi po łuku do płaskich głowic co ok. 7 km. Sama tarcza jest niewidoczna; po przelocie okrętu błysk biegnie z generatorów po głowicach obu sąsiednich klamer (`K.impuls(s)`). Na otwartym torze między miastami portu (`OTWARTY_TOR`, granice jak `PRZERWA_21`) plecy kończą się gzymsem, bo nie ma nad nimi kadłuba. `DOLNA_SCIANA = false` zostawia wszędzie płaską grodź na z = −146,4 km.

- `src/game/ringSzeroki/konstrukcja*.js` to czyste dane: `konstrukcjaSiatki.js` liczy moduły z przekrojów w czterech szczegółowościach, `konstrukcjaUklad.js` rozstawia je na przęsłach, `konstrukcjaZderzenia.js` daje pole odstępu dla rdzenia. Projekt i rendery wzorcowe są w `scripts/blender/ring_tn/`, wieże na kolumnach to modele z portu powiększone 1,55 raza (`wieze21`), takie same z obu stron, i na razie nie strzelają.
- `src/3d/ringSzeroki/konstrukcja.js` rysuje całość czterema rysunkami z jednej puli: bryły, bryły na progu dwóch poziomów, linie światła, daleka skorupa obwodu. Poziom wybiera odległość piksela, nie modułu, bo przęsło ma 29 km. Osobne maszyny stoją do 210 km, dalej jedna bryła na odmianę arkady. Kręcące się części obraca shader (`obrot` w układzie). Bliższy poziom gaśnie o `ZAKLADKA` dalej, niż zaczyna się dalszy; bez tego w ścianach zostają dziurki. Od 1600 km klamra jest wstęgą, która nie schodzi poniżej piksela, tylko blednie.
- Cień Słońca liczy się w pikselu (`konstrukcjaCien.js`). Działa to dlatego, że Słońce leży w płaszczyźnie obręczy i promień zostaje w przekroju z = const. Klamry nie rzucają cienia na ląd.
- Światło lamp, widoczność Ziemi i nieba są wypieczone w `assets/terra-nova/konstrukcja/swiatlo.bin`. Po KAŻDEJ zmianie kształtu w `konstrukcjaSiatki.js` albo `konstrukcjaMaszyny.js` puść `node scripts/ring-konstrukcja/wypiek.mjs` (kilka minut na trzech wątkach, bez karty). Światło siedzi w wierzchołkach, więc długa część potrzebuje ich także po drodze, nie tylko na końcach ukrytych w innej bryle. Plik niesie odcisk siatek, niezgodny jest odrzucany z ostrzeżeniem, a test pada.
- Ląd ustępuje konstrukcji w `ladKonstrukcji.js`: góry schodzą do tarasu 650 m przy ścianie, w obrazie dolna krawędź i spód lądu chowają się za grodź i poszycie. `BURTA_KONSTRUKCJI = null` w `konstrukcja.js` przywraca ląd z własną burtą. Obraz i rdzeń biorą ląd stąd, nie wprost z `teren.js`.
- `konstrukcjaRingu.js` w rdzeniu opiera okręt o ścianę albo grodź, plecy, klamry, kolumny i bramę. Arkada jest dla zderzeń pełna, w doki na plecach można wpłynąć. Pociski, rakiety i omijanie przeszkód przez AI nie znają konstrukcji.
- Tarcza nad lądem (`tarczaRingu.js`) nie ma barwy, nie świeci i niczego nie zatrzymuje. Przelot okrętu przez błonę daje falę samej refrakcji na warstwie DIST.

Podgląd kształtu i materiału bez karty: `node scripts/ring-konstrukcja/podglad.mjs c,d,e,f lad=1` (prawdziwy WGSL na procesorze, kilka sekund na kadr). Zwrot ścian: `scripts/ring-konstrukcja/zwrot.mjs`. Te same kamery w grze i koszt samej konstrukcji: `node scripts/webgpu/ring-do-ziemi.mjs --konstrukcja --szer 1920 --wys 1080`.

## Start i sprawdzanie

Domyślny punkt gry to G0001. Na gałęzi do oceny stała `START_NA_PLATFORMIE` w `src/gra/ringSzeroki/start.js` uruchamia Atlasa na zjeździe bez nadpisywania ustawień F2. Wyraźny wybór innego świata przez „Zastosuj” działa przy najbliższym przeładowaniu karty. „Ring Ziemi — miejsce startu” zmienia pozycję w trakcie gry. F9 powtarza wybrane podejście. Przejazd opisuje reguła `tor-ringu`.

Testy terenu i lotu są w `tests/ringSzeroki*.test.mjs`. Poniższe polecenia uruchamiaj po kolei z katalogu gry. Arkusz powstaje z dwunastu PNG bez korekty ekspozycji. Do pomiaru służą kadry c, d, e w porcie, nad środkiem lądu i obok dolnego łuku. Dwa ostatnie mają stałą kamerę bez okrętu, aby dało się porównać ten sam wycinek świata sprzed budowy kolei. Zrzuty z jazdy powstają z kamery gracza.

```powershell
node scripts/webgpu/ring-do-ziemi.mjs --jazda --lot --out .tmp/ring-do-ziemi/petla
node scripts/webgpu/ring-do-ziemi.mjs --pomiar --kadry --out .tmp/ring-do-ziemi/widoki
node scripts/webgpu/ring-do-ziemi.mjs --arkusz
```
