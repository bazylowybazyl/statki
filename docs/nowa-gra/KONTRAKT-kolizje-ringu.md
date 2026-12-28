# Kolizje w ringu Terra Novy i z ruchem — umowa (2026-12-24)

Zlecenie użytkownika (2026-12-24): „2. kolizje w ringu oraz kolizje z ruchem - obecnie przez wszystko mozna przeleciec”.

## Zasady

- FIZYKA, NIE NIEWIDZIALNA ŚCIANA. Okręt uderza w ring tak, jak w bryłę lodu albo w inny okręt: impuls, zgniot blach, pękanie szkieletu,
  iskry. Wolne otarcie ślizga się po ścianie bez szkody. Ring jest nieruchomy i się nie niszczy (na razie: iskry, dźwięk, osmalenie).
  Wzór w rdzeniu: `src/okrety-szkielet/pierscienie/stan.js` i `silnik._collideTerrain`.
- JEDNO ŹRÓDŁO PRAWDY o tym, gdzie stoi ściana: POLE BRYŁ RINGU. Czytają je okręt gracza, okręty AI (omijanie), pociski, myśliwce
  i kamera (reżyser kadru pyta o prześwit oka).
- Pole jest czyste (bez three, DOM, `window`), liczy je worker fizyki. Bez alokacji w kroku.
- Ring działa na dwóch planetach (dwa różne `planOrbity21`), z przerwą na tor i bez niej, z miastem rozrywki i bez niego, z dworcami i bez.
  Gdzie obraz czegoś nie stawia, pole też tego nie ma. Rzecz widoczna z bliska, przez którą da się przelecieć, to błąd; ściana, której
  nie widać, to gorszy błąd.

## Pole: osie i umowa wywołania

Osie RINGU: `luk` [m] wzdłuż kierunku lotu od R01, `bok` [m] od osi kanału (+ w kosmos, − ku miastu i planecie), `z` [m] w górę.
Przeliczenie z układu fizyki: `punktOrbity21` i odwrotność (w `rozpoznajRing`).

    const pole = utworzPoleRingu({ orbita, dane, miastoB });     // dane — wypieki z plików, wczytane raz
    pole.odstep(luk, bok, z, out)   // → metry do najbliższej ściany: + na zewnątrz, − w bryle; obcięte do ±PEWNE (np. 400 m)
                                    //   out = { n: [wzdłuż, w poprzek, w górę] jednostkowa normalna OD ściany, rodzaj }
    pole.wPoblizu(luk, bok, z)      // → szybkie NIE dla większości świata

- `src/game/ringStocznia/bryly21/` — kod pola; `assets/terra-nova/bryly21/` — wypieki. Budowa pola nie może wymagać three ani GLB w grze:
  z modeli wypieka się je narzędziem w `scripts/`.
- ELEMENTY POWTARZALNE (żebro, pasaż, brama G, hala, dok, krawędź kanału): pole wypieczone RAZ na model w jego osiach (raster odległości
  ze znakiem, oczko dobrane do modelu, najdrobniejsze 8–16 m przy przelotach) i czytane przez adres przęsła, bez list i bez szukania:
  `luk` → numer przęsła → co tam stoi (ta sama decyzja co `przesla21.js: wypelnij` i `montaz.obecny`) → odczyt w osiach modelu.
- MIASTO: domy, wieże, Korony i pałace z planera, którego używa obraz. Pojedyncza ulica między domami nie musi być przelotowa dla Atlasa,
  ale jacht ma móc lecieć nad dachami i alejami.
- Dokładność w kanale, bramach i dokach: błąd ściany do 8 m od strony wnętrza. W mieście do 20 m.

## Kto nie zderza się z ringiem

Okręt trzymany: platforma toru (od uchwycenia do puszczenia), uchwyty doku i dolot automatu, skok i hipercruise, kinematyka startu / F9.
Po puszczeniu, które wypadłoby w bryle, okręt najpierw wychodzi na zewnątrz, potem włączają się zderzenia. Żadna droga w grze (kanał, bramy G,
D01 / D02, wyrzutnia i zjazdy toru, dworce, Zapadlisko, hala C) nie może być zatkana: test przeprowadza obrys Atlasa i superkapitałów po
osi każdej z nich i wymaga prześwitu.

## Ruch

Statki w kanale, platformy toru, tabor doków, promy i taksówki mają w rdzeniu te same miejsca co na ekranie (jeden wzór z czasu gry albo
jedna migawka). Małe statki ustępują graczowi: hamują, odchodzą w bok, a gdy się nie da, zostają uderzone i wypadają z ruchu.

## Ruch rzeczy, które na razie są tylko obrazem

Kolejka „Golfsztrom”, Koło, ekspres miejski i pociągi dworców: osobny etap, po statkach w kanale.

## Część ZDERZENIE (rdzeń, `src/okrety-szkielet/ring/`): uzgodnienia

Czego rdzeń potrzebuje od pola, ponad `odstep` i `wPoblizu`:

- `out` w `odstep` może być `null`: wtedy pole oddaje samą odległość i nie liczy normalnej (tańsze; rdzeń pyta tak o całe kule kadłuba).
- Odległość NIE MOŻE być zawyżona o więcej niż `pole.blad` metrów (bez pola: 8). Rdzeń odrzuca kulę kadłuba, gdy `odstep(środek) > promień +
  droga w kroku + blad`, i tym samym krokiem idzie po odcinku ruchu. Zaniżenie kosztuje tylko czas. Na styku dwóch elementów i poza zasięgiem
  wypieku pole oddaje wartość ostrożną, nigdy skok „400 m → ściana”.
- W bryle odległość rośnie (co do modułu) ku środkowi także w ścianach 16–40 m, a normalna wskazuje bliższą stronę. Ścianę cieńszą od kroku
  okrętu rdzeń pilnuje sam (odcinek ruchu i pamięć strony, od której wszedł punkt).
- WERSJE ZBIORCZE, bez nich też działa, ale każde pojedyncze wywołanie z liczbami zostawia śmieci na stercie i kosztuje więcej:
  `pole.odstepy(P, n, D)` i `pole.odstepyN(P, n, D, N)`. P = Float64Array [luk, bok, z] × n, D = Float64Array n (metry), N = Float64Array 3n
  (normalna jak w `out.n`).
- `pole.pas = { bokOd, bokDo, zOd, zDo }` [m]: poza tym przekrojem ringu na pewno nic nie stoi. Bez niego rdzeń bierze −23000…13000 i −6500…4500.

Co rdzeń daje innym:

- `sc.ring` (null, gdy strona nie wysłała ringu): `sc.ring.odstepSwiat(x, y, z, out)` w układzie fizyki → metry i normalna w świecie `[x, y, z]`
  (AI, kamera, myśliwce); `sc.ring.wPoblizu(p)` — jak `sc.pierscienie.wPoblizu`.
- `ustawRing(sc, { pole, x, y, r, kat, obwod })`: x, y = środek ringu w układzie fizyki, r / kat / obwod z `planOrbity21`. `pole = null` wyłącza.
- `sc.ring.przygotuj(ok)` liczy punkty okrętu na zapas (ok. 10 ms na model); woła to samo `ustawRing`, reset i `dodajOkret`.

Dokładność pola przy ścianie: zapis co ok. pół metra (tak jest w obu formatach) wystarcza, zapis co 2 m zamienia szybki ślizg wzdłuż skośnej
ściany w serię uderzeń (jacht przy 400 m/s tracił kilkanaście belek). Rdzeń wygładza normalną na 40 m poślizgu, ale schodków nie wymyśli.

JAK DZIAŁA. Kadłub to kulki pod poszyciem co 8–32 m w drzewie kul (`punkty.js`). Punkt w styku ma KOTWICĘ na powierzchni po tej stronie, od
której wszedł, więc nie przejdzie przez ścianę cieńszą od kroku. Prawo (`PRAWO_RINGU` w `kontakt.js`): do 25 m/s zbliżania ściana zatrzymuje
sztywny kadłub bez śladu, szybciej prędkość gaśnie ze stałą czasową 0,05–0,36 s, a resztę drogi bierze zgniot; od 90 m/s belki przy ścianie pękają
łatwiej. Tarcie 0,2 (w zgniocie 0,32). Zadrapania i pogięte blachy także od samego poślizgu powyżej 60 m/s. Okręt prowadzony (tor, dok, skok,
hipercruise) nie ma kotwic. Puszczony w bryle jest WYPROWADZANY do najbliższego wolnego miejsca i do tego czasu z niczym się nie zderza (część „Poprawki”).
PRZEPUSTKĘ dostaje już tylko pojedynczy punkt, który zgniot wcisnął głęboko za ścianę: nie zderza się, dopóki z niej nie wyjdzie.

Czołem w ścianę 20 m, pole zastępcze (zgniot dziobu / zerwane belki / oderwane płyty / zapas nośności kadłuba):

| | 50 m/s | 150 m/s | 300 m/s | 500 m/s | 1000 m/s |
|---|---|---|---|---|---|
| Atlas | 1 m / 0 / 0 / 1,00 | 12 m / 10 / 9 / 0,99 | 74 m / 28 / 42 / 0,96 | 118 m / 75 / 123 / 0,89 | 99 m / 216 / 196 / 0,68 |
| Aquila | 4 m / 0 / 0 / 1,00 | 68 m / 3 / 9 / 0,99 | 71 m / 36 / 32 / 0,96 | 65 m / 88 / 76 / 0,90 | 74 m / 190 / 113 / 0,82 |
| jacht | 2 m / 2 / 0 / 1,00 | 8 m / 23 / 39 / 0,86 | 1 m / 90 / 156 / 0,28 | ginie: 31 m / 253 / 246 / 0 | ginie: 34 m / 555 / 437 / 0 |

Zgniot to przesunięcie węzłów, które zostały w kadłubie; przy 1000 m/s najbardziej zgniecione już odpadły, więc liczba bywa mniejsza niż przy 500.

Koszt kroku z polem zastępczym (ok. 40 ns na pytanie, 200–350 pytań na okręt przy ścianie): przy burcie i w ślizgu mediana 0,01–0,05 ms, 95% kroków
poniżej 0,15 ms, dziesięć okrętów w kanale 0,09 ms, środek kanału 0,01 ms, daleko od ringu 0,001 ms. Pole, które liczy jedno pytanie dłużej niż
ok. 350 ns, wyjdzie poza 0,15 ms na okręt. Pierwsze kroki po wczytaniu i sam zgniot (kilka ms razem z rozpadem kadłuba) są droższe. Próba w Node: `node scripts/okrety-ring.mjs --okret atlas --scena brama --v 90,500`
(sceny brama, burta, slup). Testy: `tests/ringZderzenia.test.mjs`.

DO PODPIĘCIA PRZY ZŁOŻENIU:

- Rozkaz workera, np. `ring: (dane) => ustawRing(sc, dane && { ...dane, pole: utworzPoleRingu(…) })`, i ten sam `ustawRing` na lustrze strony, jeśli
  kamera ma pytać o ściany (lustro nie liczy styku, wystarczy mu pole).
- Iskry już idą: styk ze ścianą jest w migawce parą z drugim okrętem 0, więc rysuje je kod iskier okrętów. Zdarzenia dla dźwięku, wstrząsu kamery
  i osmalenia ściany: `sc.zdarzeniaRingu` na lustrze (`Float64Array` po `ZD_RINGU` liczb albo null, tylko w kroku zdarzenia; `TYP_RINGU`: UDAR,
  TARCIE, ZGNIOT, POCISK). Styk okrętów i brył lodu nie ma dziś w grze ani dźwięku, ani wstrząsu, więc trzeba je dopiero podłączyć.
- Pole Palma Nova (`LotMiasta`) obok ścian ringu: zostaje tylko PODUSZKA NAD WODĄ (gałąź `woda`: jacht siada −6 m, duży okręt wisi 60 m nad lustrem) i
  łagodne podejście do lustra. Budowle z `bryly.bin`, mury Zapadliska, grunt i odstęp od nich oddaje pole ringu, bo dwa pola na jednej ścianie
  dają raz miękkie hamowanie, raz zderzenie. Tafla wody nie jest ścianą w polu ringu, dno jest.
- Granica wysokości ±1000 m (`LOT_3D.granicaZ`) nadal działa w kanale, choć dno jest na −2540.

## Część „Miasto, tor, dworce i rozrywka” (uzgodnienia)

- PLIKI: `src/game/ringStocznia/bryly21/` — `cegly21.js` (odczyt pól modeli), `miasto21.js`, `tor21.js`, `dworce21.js`, `rozrywka21.js`, `zabudowa21.js` (ich suma),
  `pole21.js` (całość: ta suma i `kanal21.js`), `lico21.js` (krawędź kadłuba i płyty miasta nad dużą Ziemią). Wypieki `assets/terra-nova/bryly21/`: `miasto21.bin` 2,6 MB, `tor21.bin` 22,7 MB, `dworce21.bin` 1,4 MB,
  `rozrywka21.bin` 4 MB (gzip). W pamięci workera razem ok. 125 MB (z tego tor 77), wczytanie ok. 2 s.
- NARZĘDZIA: `node scripts/kolizje21-miasto.mjs [tor|dworce|miasto|rozrywka]` piecze (razem ok. 4 min na czterech rdzeniach), `node scripts/kolizje21-sprawdz.mjs
  miasto|tor|dworce|rozrywka` porównuje pole z tym, co rysuje gra, i zapisuje przekroje. Testy: `kolizje21Pole`, `kolizje21Przeloty`, `kolizje21Obraz` (długi).
- CAŁOŚĆ: `utworzPoleRingu({ orbita, dane: odczytajPole21({ kanal, miasto, tor, dworce, rozrywka }), dworce, rozjazdy })`. Bajty rozpakowane; pliku, którego ring nie
  potrzebuje (`tor` bez przerwy, `rozrywka` bez Palma Nova, `dworce` wyłączone w F2), nie trzeba wczytywać. `dworce` = `dworce21(orbita)` albo null. Metody: `odstep`,
  `zbierz(Q)`, `odstepy`, `odstepyN`, `wPoblizu`, `pas`, `blad` = 11 (kanał sam: 8).
- GRANICA Z CZĘŚCIĄ KANAŁU. Moje jest: wszystko, co rysuje `metropolia21.js` (taras z płytą od pokładu z = −842 w górę, ściana, strop z okapem, dach, pancerz do
  −842, pasaże techniczne, domy, wieże, Korona, bulwar, loggie, konsole okapu, oranżerie i perony przy t = −235), wszystkie części z `tor21.json`, moduły
  dworców i miasto Palma Nova. Kanału: wszystko, co stawia `przesla21.js`, i kadłub (`korpusOrbity21`) z otworami.
- WSPÓLNE WYWOŁANIE KAWAŁKA. Każdy kawałek pola ma oprócz `odstep(luk, bok, z, out)` metodę `zbierz(Q)`: `Q` to `Float64Array(8)` =
  [luk, bok, z, najbliżej, nWzdłuż, nWPoprzek, nWGórę, rodzaj]. Kawałek zmienia pola 3–7 tylko wtedy, gdy jego ściana jest bliżej niż `Q[3]`, więc suma kawałków
  to `Q[3] = 400` i kolejne `zbierz(Q)`. Bliska ściana od pierwszego kawałka skraca pracę następnych.
- RODZAJ ściany (`RODZAJ_MIASTA21`): 20 grunt, 21 dom, 22 wieża i pałac, 23 dach i okap, 24 pasaż techniczny, 25 oranżeria, 26 tor, 27 czoło miasta, 28 dworzec,
  29 Palma Nova. Kanał ma 1–11.

Jak to liczy:

- MODEL → POLE. Każdy model (dom, wieża, przęsło toru, moduł dworca, budowla Palma Nova) ma własne pole odległości ze znakiem w swoich osiach: oczko 8–16 m
  tam, gdzie się lata, 24–40 m na otwartym torze i wysoko na czołach. Pudło dzieli się na bloki po 8 oczek, a blok przy ścianie ma cegłę 3³, 5³ albo 9³ bajtów, zależnie od
  detalu. Modele mają jedną stronę ścian i bywają bez dna, więc co jest bryłą, mówi zalewanie z zewnątrz i głosowanie z sześciu kierunków.
- MIASTO nie jest mapą wysokości, tylko listą działek planu z polem modelu każdej (175 domów, 12 wież, pierzeje w ośmiu rozmiarach…). Mapa o oczku 32 m myliłaby się przy
  ulicach o 20–30 m i nie umiałaby wyjąć jednej działki. Zamiast niej jest siatka „odległość od zabudowy z daleka” (128 × 128 × 64 m), dzięki której pytanie z góry nie ogląda domów.
- TE SAME DECYZJE CO OBRAZ: działki pytają `wPorcie21`, `przejscie21` (wyjęta z `metropolia21.js` do `dzielnice21.js`), `wPrzerwie21`, `montaz.obecny`, `typWiezy21`; miejsca części
  toru z rozkładu i łuku obwodu porównuje test co do 5 cm; moduły dworców daje `bryly21(d)`.
- PALMA NOVA liczy modele z zestawu (441 modeli, 4841 egzemplarzy, dokładniej niż dawne `bryly.bin` o oczku 64 m), grunt z rastra i podkład Zapadliska wzorem. Woda
  nie jest ścianą, twarde jest dno 25 m pod lustrem. `bryly.bin` czyta już tylko `lot.js`.

Dokładność (porównanie z trójkątami obrazu, losowe miejsca obu planet): powierzchnia, którą widać, nigdy nie leży w wolnym miejscu pola głębiej niż 2 m (drobiazgi do 12 m i
grunt na zboczach Palma Nova do 6 m); ściana pola stoi przed widoczną zwykle o 3–8 m, najwyżej o 10 m w mieście i na dworcach, o 13–20 m na otwartym torze i wysoko na Bramie i Klifie. Odległość jest
zawyżona zwykle do 5 m, na torze i przy dworcu miejskim do 11 m (stąd `blad`). Wyjątek: przy lampach, słupkach i innych drobiazgach, których pole celowo nie zna.

Koszt pytania (moja część, spokojny komputer): kanał miasta 0,1 µs, tor 0,3–0,8 µs, dworzec 0,4 µs, nad dachami ok. 1 µs, laguna 0,6–0,9 µs, zagajniki i mariny Palma Nova do 1,8 µs.
Całe pole z kanałem, zmierzone przy obciążonym komputerze: 0,4–1,3 µs, nad dachami, w Zapadlisku i zagajnikach 1,8–2,3 µs. To więcej niż 350 ns, przy których rdzeń mieści się w 0,15 ms na okręt,
więc koszt kroku okrętu przy ścianie miasta trzeba zmierzyć po złożeniu. Śmieci: 0–50 B na pytanie.

Czego nie ma i co wiedzieć:

- NIE SĄ BRYŁĄ: drzewa, latarnie, wiadukt ekspresu, pojazdy, pociągi, ławki i wózki na peronach, składy i belka toru „Golfsztromu”, gondole, łodzie, modele Palma Nova mniejsze niż 20 m
  promienia i luźne drobiazgi (lampy, poręcze) poniżej ok. 10 m.
- RUCHOME CZĘŚCI PALMA NOVA też nie są bryłą: korona ukwiału (promień 292 m, przęsło 1013,39, bok −2708, z −243), łupina kołyski (164 m, 1013,22 / −3500 / −343), 32 gondole Koła (ok. 140 m)
  i 33 barki w Zapadlisku. Zrobić razem z gondolami: miejsce liczone z czasu gry w rdzeniu.
- WĄSKIE WNĘTRZA: zakamarek, do którego prowadzi szpara węższa niż ok. 2,5 oczka (20–40 m, na czołach miast wyżej do 95 m), jest pełny.
- IGLICE ZWROTNICY I MOSTU POWROTU leżą na starcie w szynach, jak w obrazie, i w polu ich wtedy nie ma. Podnosi je rdzeń (`ring/budowa.js`): `iglica(true)`, gdy platforma ma wybrany powrót albo
  jest na obwodzie, `iglicaMostu(true)`, gdy wraca z miasta B (metody kawałka toru w `pole.zabudowa.kawalki`). Okręt na platformie i tak się nie zderza, więc to dotyczy tylko kogoś, kto lata przy torze sam.
- STACJA W MIEŚCIE B I MOST POWROTU nie mają własnych modeli: to `wyrzutnia-jarzma`, `wiraz-szyna` i `wiraz-kil`, a ich miejsca liczy `miejscaToru21` tymi samymi wzorami co obraz (porównuje je test).
- OBWÓD jest w polu na całej długości (do 181 km pod ringiem), dlatego `pas` sięga −200 km w bok i −190 km w dół. Bez rozjazdów tych części nie ma.
- PO ZMIANIE MODELI trzeba puścić wypiek: `tor` po `tor21-gry.mjs`, `dworce` po `dworzec21-gry.mjs`, `miasto` po `orbita-21.glb`, `tn2.bin` albo `terra-nova-orbita.mjs`, `rozrywka` po
  `miastoB-gry.mjs` (test porównuje odcisk zestawu). To zdanie powinno trafić do reguł `tor-ringu`, `dworzec-ringu`, `ring-terra-nova-21` i `miasto-rozrywki`.

## Część RUCH (statki, które gracz mija w ringu): opis i uzgodnienia

PLIKI: `src/game/ringStocznia/ruchRingu21.js` (gdzie jest który statek), `src/game/ringStocznia/ustepowanie21.js` (kto komu ustępuje),
`src/okrety-szkielet/ruchRingu/stan.js` (krok rdzenia, zderzenia, migawka), `src/gra/ruchRingu/modul.js` (klej strony, wybuchy).
Testy: `tests/ruchRingu21.test.mjs`, `tests/ruchRingu21Pamiec.test.mjs`, `tests/ruchRinguZderzenia.test.mjs`,
`tests/ruchRinguKlej.test.mjs`.

### Skąd obraz bierze położenie statków

| Co | Gdzie w kodzie | Wzór | Zegar | Ile przy okręcie |
|---|---|---|---|---|
| Kanał: dwa pasy ±705 m, z −1110, 285 i 205 m/s, na zmianę prom, kontenerowiec, frachtowiec 508 m | `tabor21.js` | czysty z numeru i czasu | był zegar strony (`Core3D.frameNowMs`), jest czas gry | co 1851 m, widać 10–25 |
| Promy zmianowe: cztery linie, z −794 i −1225, 190–320 m/s | `tabor21.js`, `ruchPromow21.js` | czysty, rozrzut z hasza numeru | jak wyżej | ok. 190 w zasięgu 12,8 km |
| Kursy bram G: fracht z 363 i promy z 563, wlot łukiem i dalej nad kanałem | `tabor21.js`, `bramy21.js` | czysty | jak wyżej | 30–90 |
| Stanowiska we wnęce bramy G, z −460 | `odbiorBramy21` | czysty, okres 128 s | jak wyżej | 4 na bramę |
| Wielkie frachtowce na pochylniach (1,73 km) | `przesla21.js`, `tabor21.zajmijDok` | stoją, wybór z numeru przęsła | — | 0–8 w ±8 przęsłach |
| Statki przy molu dworca (liniowiec, jacht, kurier) | `bryly21.js: statek21` | czysty, wizyty 300–1080 s | czas gry (tak było) | ok. 60 przy Centralnej |
| Kolejka platform toru przy wyrzutni | `naped/kolejkaToru.js` | STAN w rdzeniu, obraz ma go z migawki (`tor.kolejka.statki`) | rdzeń | do 13 |
| Pasy toru szybkiego ruchu (13–96 km/s) | `tor21/ruch21.js`, `rozklad21.js` | czysty | czas gry (tak było) | sznury po 3–16 |
| Taksówki, autobusy, furgony, ekspres miejski, auta na dachu | `transport21.js` | czyste | zegar strony | tysiące, na jezdniach |
| Łodzie Palma Nova (728 sztuk po 33–99 m: 330 na kotwicy, reszta na okręgach 240–1130 m, 4–15 m/s) i barki w Zapadlisku (33, kołyszą się w miejscu) | `zestawListy.js: ustawEgzemplarze`, ruch liczy shader `zestawMaterial.js` | czysty, faza z numeru egzemplarza | zegar strony modulo 3600 s | kilkanaście |
| Statek przeładunkowy M03 | `przeladunekM03.js` | stoi, rusza się suwnica | zegar strony | 1 |

Osobnych latających taksówek nie ma: „taksówka” to pojazd na ulicy. Promów Palma Nova też nie ma, na liście części gry jest tylko pusty wpis „statki i łodzie”.

### Co jest zrobione

- JEDNO MIEJSCE. Kanał, promy, kursy bram, stanowiska, pochylnie i mola liczy `utworzRuchRingu21({ orbita, montaz, dworce })`, a `tabor21.js` tylko dobiera
  model. Obraz się nie zmienił: `ring21-odcisk` 0 różnic, a w ringu z przerwą na tor 0 różnic w 384 miejscach i 60 797 statkach wobec dawnego kodu.
- CZAS GRY zamiast zegara strony dla statków `tabor21.js`: rdzeń nie zna zegara strony. Pauza zatrzymuje więc statki, a F9 zaczyna ich ruch od nowa. Pojazdy
  na ulicach zostają przy zegarze strony, bo nie zderzają się z okrętem.
- WYWOŁANIE. `R.WE` = [czas, s, bok, z, najdalszy zasięg, cofnięcie obrazu za migawką], `n = R.zbierz()`, statki 0…n−1 w tablicach `S`, `BOK`, `Z`, `KURS`
  (dziób), `KAT` (szlak), `V`, `VB`, `VZ`, `TYP`, `LINIA`, `KLUCZ` (numer stały w czasie), `D2`. Dziób w scenie: `kat − s / r − π/2 + KURS`. Wymiary: `STATKI_RUCHU[TYP]`.
- USTĘPOWANIE. Rdzeń przewiduje tor każdego okrętu na 14 s. Statek schodzi w bok w swoim korytarzu, a gdy z boku nie ma miejsca, nurkuje pod okręt albo się nad niego
  wznosi; w ostateczności hamuje i staje, a za nim cała kolejka w odstępie 40 m. Po minięciu wraca na szlak i nadrabia spóźnienie o 25% szybciej. Przy zatorze (10
  stojących) dalsze statki wypadają z ruchu, zanim ktoś je zobaczy.
- UDERZONY statek znika od razu, jego miejsce jest puste, dopóki gracz je widzi (najkrócej 30 s), potem jedzie nim następny. Przy molu następny przypływa z kolejną wizytą.
- ZDERZENIA (Node, prawdziwe modele, czołowo): frachtowiec odbiera Atlasowi 10–24 płyty i 12–18 belek i się rozpada, prom Atlasowi i Bellatorowi jedną płytę, a jachtowi
  ok. 33 płyty i 20 belek. Fregata Custos traci na frachtowcu jedną trzecią masy przy 100 m/s, a przy 250 m/s zostaje z niej wrak.
- PLATFORMY KOLEJKI TORU: odbicie. Okręt uderza w statek na siodle jak w ruchomą ścianę, platforma jedzie dalej. Szybsza niż 1200 m/s (już za Bramą) nie liczy styku.

### Czego nie ma i co z tym

- PASY TORU, 13–96 km/s: w jednym kroku statek robi do 1,6 km, więc styk nie ma sensu. Na razie okręt przelatuje. Propozycja: tor ma zasłonę skrajni w polu brył, a okręt, który
  w nią wejdzie, jest spychany na bok, zanim nadjedzie sznur.
- OMIJANIE GRACZA PRZEZ PLATFORMY: jest. Pierwszy statek kolejki nie rusza, gdy okręt gracza zagradza szynę przed nim (`tor.js: zaslaniaTor`, piąty argument `kolejkaToru.js: krok`).
- EKSPRES miejski i pociągi dworców: osobny etap, tak jak w umowie. Jadą po jezdniach i peronach, które ma pole brył.
- ŁODZIE PALMA NOVA: miejsce trzeba liczyć z `E.dane` (`ustawEgzemplarze`), dlatego strona musi wysłać rdzeniowi listę [środek, kurs, promień, prędkość kątowa, faza, wymiary], a klej
  miasta przejść na czas gry. Dziś poduszka nad wodą trzyma duży okręt 60 m nad lustrem, więc styk grozi tylko jachtowi i masztom żaglówek (do 70 m).
- POCISKI przelatują przez statki ruchu. Miejsce na to jest: `sc.pierscienie.odcinek` w `walka.js` ma dokładnie ten kształt.
- WRAK po rozbitym statku: jest wybuch, nie ma szczątków.

### DO PODPIĘCIA PRZY ZŁOŻENIU

Strona jest podpięta (moduł na liście, lustro w `okrety.js`, czas gry w kleju stoczni) i bez rdzenia nic nie robi: rozkaz wraca pusty. Zostają trzy pliki rdzenia:

    // fizyka.worker.js
    import { ustawRuchRingu } from './ruchRingu/stan.js';
    ruchRingu: (dane) => ustawRuchRingu(sc, dane),                 // w ROZKAZY

    // scena.js
    this.ruchRingu = null;                                          // konstruktor, przed this.reset()
    this.ruchRingu?.wyczysc();                                      // reset(), obok pierscienie?.wyczysc()
    this.ruchRingu?.poczatekKroku();                                // początek krok(), obok pierscienie?.poczatekKroku()
    if (this.ruchRingu !== null) this.ruchRingu.krok(this, duch);   // po pierscienie.krok, PRZED ring.krok: ściana ma ostatnie słowo

    // migawka.js
    ruchRingu: sc.ruchRingu?.migawka() ?? null,                     // zbierzKrok
    if (sc.ruchRingu) sc.ruchRingu.zastosuj(k.ruchRingu);           // zastosujKrok

- Krok ma być przed `this.czas += DT`: ruch liczy miejsca na koniec kroku (`sc.czas + DT`).
- Zderzenia ma każdy okręt sceny w promieniu 14 km od gracza (do 48). Ruch ustępuje dwunastu: graczowi i tym, którzy są najbliżej szlaków.
- `duch` (skok, platforma toru, dok) nie zderza się, ale statki go omijają.
- Zdarzenia na lustrze: `sc.ruchRingu.zdarzenia` (`rozbicie`, `styk`) z miejscem styku, normalną, prędkością i statkiem. Wybuchy już z nich idą; iskry, dźwięk
  i wstrząs kamery trzeba podłączyć.
- Pole brył NIE ma frachtowców na pochylniach (sama pochylnia tak) i tak ma zostać: zderza się z nimi ta część.
- AI okrętów, kamera i myśliwce mogą pytać o statki tym samym `R.zbierz()` z własnym egzemplarzem modułu albo czytać `sc.ruchRingu.R` po kroku.
- Koszt kroku: poza zasięgiem ruchu ok. 0,001 ms, w środku kanału 0,03–0,08 ms, najgorszy losowy lot 0,15 ms. Obraz: ok. 0,02 ms na klatkę przy 280 statkach, 70 B śmieci.

## Część ZŁOŻENIE (2026-12-24)

Stan i zasady całości: reguła `.claude/rules/kolizje-ringu.md`. Rzeczy „do podpięcia przy złożeniu” z części wyżej są podpięte, poza wymienionymi na końcu.

- PLIKI: `src/okrety-szkielet/ring/{dane,budowa,miejsce}.js`, `src/okrety-szkielet/ai/ring.js`, `src/gra/kolizje/{modul,stanKolizji}.js`, narzędzie
  `scripts/webgpu/kolizje-ringu.mjs`, testy `kolizjeRinguRdzen`, `kolizjeRinguKlej`, pomocnik `tests/helpers/ringGry.mjs` (prawdziwy ring w scenie Node).
- ROZKAZY workera: `ringPlik(nazwa, bajty)`, `ring(opis | null)`, `ringWl(bool)`, `ringOdstep(x, y, z)`, `ringPrzeswit(id)`, `ringStan()`, `ruchRingu(dane | null)`.
- POPRAWKA W POLU MIASTA: w pasie, który oddało miasto Palma Nova, wzór tarasu trzymał ścianę frontową (t = 0, od pokładu w dół) w poprzek ujścia Zapadliska. Obraz jej tam nie
  stawia. Porównanie z obrazem pomijało wszystko poniżej pokładu, dlatego nie wyszła wcześniej.
- WCZYTANIE w Node: ring bez toru 2,5 s (pliki 1,6 s, pole 0,7 s) i 116 MB w pamięci workera, z torem 3,8 s i 216 MB.
- KOSZT KROKU ścian na prawdziwym polu (Atlas): środek kanału 0,014 ms, nad miastem 0,017, laguna i Zapadlisko 0,03, daleko 0,000; nisko nad domami 0,2, przy ciągłym zgniocie
  o burtę 0,8 (3200 pytań, a cały krok 3,3 ms przez belki). Statki w ringu 0,03–0,05 ms.
- AI: bez omijania Bellator lecący od kosmosu do gracza w kanale rozbija się o nabrzeże po 5–14 s, z omijaniem cztery sceny pogoni po 45 s kończą się bez jednej rysy.
- ZOSTAJE: osmalenie z `sc.zdarzeniaRingu`; superbronie przez ściany; pasy toru; łodzie i kolejka Palma Nova; pociski w statki ruchu; prześwit oka
  kamery (reżyser kadru); granica wysokości ±1000 m w kanale.

## Próba w grze (2026-12-25, po scaleniu ze stacją B, reżyserem kadru i Palma Nova etap 2)

`scripts/webgpu/kolizje-ringu.mjs` (Atlas i jacht, wszystkie sceny) i `tor-stacja.mjs --sceny dok,jazda,powrot`, 1920 × 1080, RTX 5080. Zero pipeline'ów w biegu, zero błędów konsoli.

- KOSZT w kanale: krok fizyki 0,335 ms z kolizjami i 0,280 bez (ściany 0,035, statki 0,015), procesor strony 7,3 ms na klatkę i karta 1,9 ms w obu wersjach. Worker fizyki trzyma 540–560 MB
  buforów, z tego pole ścian z torem 217 MB. Strona pola nie ma. Pole wczytuje się pod kurtyną: 2,1–2,5 s odczytu i 0,7–1 s budowy w workerze.
- DROGI WOLNE bez dotknięcia ściany: brama G, pełny obrót na osi, dok R01 z rezygnacją nad murami, O w burtę i z kosmosu, TRAVEL TO spod burty, Zapadlisko, laguna, kolej A → B → A i obwód.
- SIŁA USZKODZEŃ (Atlas): otarcie burty pod kątem 5–8° przy 505 m/s 3–7 belek, 5–9 płyt, kadłub 99%; czołem w wieżyczkę bramy przy 507 m/s 68–84 belki, ok. 100 płyt, kadłub 86–88% i okręt
  staje w 2 s; wieża miasta to samo; frachtowiec czołem 11 belek, 6 płyt, kadłub 98%, a on się rozpada.
- JACHT jest dużo słabszy: otarcie pod kątem 8° przy pełnym gazie go niszczy. Mieści się w lukach między filarami kanału i trafia czołem w skos następnego (120–240 m/s ku ścianie), a `ROG` pomija progi
  tylko do kilkunastu metrów. W Node z gazem trzymanym 25 s: 3–5° zostawia mu 25–30% kadłuba, od 8° ginie; Atlas i Aquila tracą wtedy 2–6%. Czołem w bramę przy 507 m/s i czołem we frachtowiec jacht ginie od razu. Siła czeka na ocenę użytkownika.
- Ściana tarasu przy hali C od strony przęsła 21 (`czolaTarasu21.js`) stoi w cieniu Słońca i jest prawie czarna, widać na niej tylko lampy. (Poprawione, następna część.)

## Otarcie małych okrętów, wstrząs, dźwięk, szczątki (2026-12-25, po południu)

- OTARCIE. Kadłub, który zostaje po ślizgu z trzymanym W, start 500 m/s, 25 s, bez ruchu statków (Node, prawdziwe pole):

| Okręt | 3° | 5° | 8° (dwa miejsca) | 12° | 15° | 25° | czołem 300 / 500 |
|---|---|---|---|---|---|---|---|
| jacht przed | ginie | 24% | ginie, ginie | 4% | ginie | ginie | ginie |
| jacht po | 99% | 99% | 92, 96% | 89% | 95% | ginie | ginie |
| Custos przed | ginie | ginie | ginie, ginie | ginie | ginie | ginie | ginie |
| Custos po | 94% | 95% | 98, 83% | 87% | 46% | ginie | ginie |
| Hasta przed | ginie | ginie | ginie, ginie | ginie | ginie | ginie | ginie |
| Hasta po | 98% | 98% | 97, 92% | 94% | 79% | ginie | ginie |
| Atlas przed i po | 98% | 97% | 98, 97% | 91% | 96% | — | 88 / 86% |

- W GRZE jacht po 16 s ślizgu: 98% (5°), 93 i 96% (8°), najwolniej 495 m/s; przedtem 8° go niszczyło. Atlas 98%. Custosa w grze nie sprawdzono: nie ma go na liście okrętów gracza (F2), jego liczby są z Node.
- BELLATOR (promień 377 m) jest za duży na gładką ścianę i nic się u niego nie zmieniło: 5° 63%, 8° 75 i 44%, od 12° może zginąć.
- KOSZT kroku ścian dla jachtu przy burcie: mediana 0,24 ms zamiast 0,03, 95% kroków do 0,87 ms zamiast 0,65 (zajęty komputer). Na środku kanału i dla dużych okrętów bez zmian.
- WSTRZĄS (Atlas): czołem 501 m/s 12,5 px, ślizg 8,7–10,6 px w chwili uderzenia; jacht 2,6–4,6 px. Celownik był przy tym najwyżej 2,6 px od kursora. W Node przesunięcie od samego wstrząsu jest zerowe,
  więc reszta to ruch okrętu między krokami; osobnego pomiaru bez wstrząsu nie było.
- DŹWIĘK: 13 nagrań wczytanych, żadne nie jest nowe. Głośna część po wyrównaniu: uderzenie i zgniot −17 dB, taran −13…−14, rozpad −15, pętla ocierania −25; działa −15…−18. Nikt go jeszcze nie słuchał.
- SZCZĄTKI: 26 kawałków po frachtowcu rozchodzi się spod dymu. Po próbie stygną szybciej, bo pod koniec świeciły czystą czerwienią; tej barwy w grze nie sprawdzono.

## Bellator przy burcie, zderzenia okręt–okręt (2026-12-25, wieczór)

- BELLATOR, kadłub po ślizgu (Node, 500 m/s, 25 s gazu; kilka miejsc) przed → po: 3° 87 → 100%, 5° 63 → 94%, 8° 44–75 → 90–92%, 12° ginie, 33 i 53 → 82–90%, 15° 58 → 79%, 25° ginie → 44%.
  Czołem ginie jak dawniej, co do belki. W grze po 16 s: 5° 95%, 8° 93 i 86%, 12° 89%, najwolniej 496 m/s. Bellatora dopisało do listy gracza narzędzie, w samej grze go tam nie ma.
- Tą samą regułą objęty jest IRON SKULL (promień 355 m): 8° 80–94%, 12° 78%, przedtem 12° go zabijało. PANCERNIK MARSA (423 m) nie jest: 8° 75% albo ginie, 12° 50% albo ginie.
- KOSZT kroku ścian Bellatora przy burcie: mediana 0,40 ms zamiast 0,05, 95% kroków bez zmian (0,7 ms).
- TARAN W GRZE, Atlas 507 m/s w burtę, 16 s pchania: superkapitał Marsa — wstrząs 9,1 px, jeden taran, jeden zgniot; pancernik Marsa — wstrząs 3,3 px, jeden taran i dwa lekkie uderzenia w odłamy. Celownik najwyżej
  3 px od kursora. Wynik fizyki jest co do bitu ten sam co przed zmianą (trzy tarany w Node, w tym „kruche”), zapis styku niczego nie liczy od nowa.
- Atlas po taranie w superkapitał ma w grze 3% kadłuba: tak działa włączone „Zderzenia: kruche”, nie ta zmiana.

## Część „Kanał i porty” (uzgodnienia)

- PLIKI: `src/game/ringStocznia/coStoi21.js` (co stoi w przęśle: jedna decyzja dla obrazu i kolizji), `src/game/ringStocznia/bryly21/{drzewo21,kadlub21,kanal21}.js`
  (format i odczyt wypieku, kadłub liczony wzorem, pole), wypiek `assets/terra-nova/bryly21/kanal21.bin` (gzip, 3,2 MB; w pamięci 46 MB, wczytanie ok. 1 s,
  więc w workerze albo pod kurtyną), narzędzie `scripts/ring21-bryly.mjs` (ok. 15 min, 4 wątki), obrazki przekroju `scripts/ring21-bryly/obrazy.mjs`, test
  `tests/ring21Bryly.test.mjs`.
- WYWOŁANIE: `const K = utworzKanal21({ orbita, bryly: odczytajDrzewa(bajty), dworce, montaz })`. `orbita` po `ustawPrzerwe21` i `ustawMiastoB` (jak przed
  `ukladStoczni`), `bajty` rozpakowane, `dworce: true`, gdy gra je stawia (F2). Metody z umowy: `odstep`, `wPoblizu`, `zbierz(Q)`, `odstepy`, `odstepyN`,
  `pas`, `blad` (9 m). Po zmianie montażu (`montaz.rewizja`): `K.odswiez()` (ok. 0,1 s).
- CO JEST W POLU: kadłub ringu (z obniżeniem pod halą C, ścianami miast przy przerwie, tunelem, ślepymi szybami, klapą, rampą i zjazdem, ujściem Zapadliska
  i nabrzeżem za laguną), żebra ze ścianą i dnem, krawędzie Nabrzeże / Taras, wnęki, pasaż (też oba przycięte), kil, wymienniki, chłodnie, pochylnia,
  warsztat, bramy G z terminalami, porty R01 (doki, suwnice w spoczynku, ściany kanału, tunel, zabudowa z modelu `R01-Arc`), H02, M03 z halą przeładunku,
  P04, hala C z portalami C01–C03 i okrętami, które stoją w jej dokach. Dno kanału pod dworcami też. `rodzaj`: `RODZAJ_KANALU` (1–11).
- CZEGO NIE MA: miasto, tor, moduły dworców i Zapadlisko (mury, półki, dno, bastiony) — sąsiednie części. Jednostka TN-L w pochylni, frachtowiec pod suwnicą M03
  i sprzęt doku (`dok21.glb`: wózki, ramiona, barka) to ruch, nie ściana. Suwnica R01 w pracy: pole trzyma ją w miejscu spoczynku, a okręt jest wtedy w uchwytach.
  Pominięte celowo: kable, poręcze, maszty i skrzynki cieńsze niż 9 m w dwóch wymiarach oraz pasy i znaki namalowane nad posadzką.
- STUDNIE NAWY (co trzecie przęsło nawy): z kanału widać tam płytę dna, od spodu niebo. Pole ma płytę, bo tamtędy patrzy się z góry; od strony tunelu okręt
  trzyma platforma.
- BRAMA G to jedno pole trzech części. Odłączenie samego przelotu albo odprawy z montażu niczego w kolizji nie zmienia, odłączenie portalu usuwa całość.
- DOKŁADNOŚĆ (promienie z osi przejść do trójkątów modeli, 12 miejsc na obu planetach): na ścianie pole mówi od −10 do +7 m (99% trafień), odległość zawyża
  najwyżej o 5,4 m w 99% i 8,2 m w 99,9% punktów, normalna odchyla się do 30° na 82–97% trafień. Pojedyncze czubki drobiazgów: do 18 m. Elewacje od kosmosu
  i zabudowa przy R01 są luźniejsze (ok. 14 i 20 m). Szczeliny węższe niż ok. 10–20 m i sale za wąskim oknem są zalane. Dalej od ściany pole zaniża odległość
  do ok. 40%. Koszt odczytu z normalną 0,1–0,25 µs.
- OBRAZ się nie zmienił: `przesla21.js` bierze listę z `coStoi21.js`, `ring21-odcisk.mjs` daje 0 różnic. Nowa budowla przęsła: wpis w `CO21`, postać w
  `przesla21.js: stawiaj`, przepis w `scripts/ring21-bryly/przepisy.mjs`, pole w `kanal21.js`. Po zmianie `orbita-21.glb`, `porty-c.glb` albo klocków hali C
  test „plik powstał z dzisiejszych modeli” (`HULLFALL_TESTY_DLUGIE=1`) wskaże pole do przepieczenia.

## Część „Poprawki po kontroli” (2026-12-25)

Kontrola przeszła drogi, ściany i fizykę na prawdziwym polu. Co z niej wynikło w kodzie; zasady są w regule `kolizje-ringu`.

| Co było | Co jest | Gdzie |
|---|---|---|
| Okręt w ścianie głębiej niż 60–90 m zostawał w niej na zawsze | wychodzi w 1–4 s z każdego sprawdzonego miejsca, bez rysy (Atlas, Aquila, jacht: burty, dno, nabrzeże, miasto) | `ring/stan.js: _wyprowadz`, `ring/pozy.js` |
| Dok D01 / D02: 2–4% dróg przez mury, rezygnacja puszczała w bryle (191 belek) | 1808 startów czterema okrętami z całej strefy, obie planety: żaden przez mury, jeden bez drogi (stery wracają z komunikatem, w wolnym miejscu) | `dok/dok.js`, `ring/straz.js` |
| Stacja kolei: to samo spod szyny i od burt | 1000 startów: żaden przez ściany, trzy bez drogi (spod szyny); kto wjechał w kieszeń, wraca po własnym śladzie i szuka objazdu | `naped/dokowanieToru.js`, `ring/straz.js` |
| Hipercruise i skok puszczały okręt w bryle, Atlas ginął | nie ruszają w ścianę, stają przed ringiem albo kończą w wolnym miejscu; 24 próby przerwania, 0 uderzeń | `naped/automat.js`, `naped/sciany.js` |
| TRAVEL TO obracał okręt o ściany (do 36 belek, 94 płyt) | najpierw odsuwa się dyszami; 18 lotów Atlasa bez uderzenia w ścianę | jw. |
| Powrót z obwodu prosto w kolejkę statków (Mars: 1049 płyt) | przelot nad kolejką i powrót na płaszczyznę za nią; cztery okręty, z ciągiem i bez, bez rysy | `naped/tor.js: ustawNaOs` |
| Ślizg wzdłuż burty rwał belki na żebrach (jacht 25–31 przy 500 m/s) | niski próg przechodzi się po wierzchu: Atlas 0–2 belki, Aquila 0–1, jacht 0–8 (kadłub najmniej 0,95) | `ring/stan.js: ROG`, `_rog` |
| Przez siódmy i dalszy okręt statki przelatywały | zderza się każdy do 14 km, lista od najbliższych szlakom | `ruchRingu/stan.js` |
| Platforma nie zatrzymywała okrętu z ciągiem | zbliżanie gaśnie jak przy ścianie; okręt lecący górą ześlizguje się ponad nią | `ruchRingu/stan.js: _zatrzymaj` |
| Niewidoczny pasaż w ujściu Zapadliska | cięcie takie jak w obrazie, ujście wolne na całej szerokości | `bryly21/miasto21.js`, `rozrywka21.js` |
| Pięć wielkich tarasów z budynkami przelotowych | w polu, zasięg liczony z modeli (h do 5,6 km, g do 13,7 km) | `rozrywka21.js` |
| Pokład przy końcach hali C 180 m za nisko | opada tak jak w siatce kadłuba, na obu planetach | `kadlub21.js`, `kanal21.js`, wypiek hali |
| M03: frachtowiec przelotowy, pasaż 179 m przed widocznym | oba w polu tam, gdzie stoją w obrazie | wypieki `m03-fracht`, `pasaz-m03` |
| Pas i promy przez obudowę rampy w mieście B | szlaki wznoszą się nad nią (przęsła 997–1011), najbliżej ściany 122 m | `tor21/objazd21.js` |
| Końce tarasu przy portach: ściana w polu, w obrazie dziura | obraz ma tam czoło tarasu z filarami i lampami | `3d/ringStocznia/czolaTarasu21.js` |
| Pod laguną Palma Nova pusta komora za ścianą, której nie widać | pole jest tam pełne do widocznego czoła grobli | `rozrywka21.js: laguna` |
| Końce dworców: płaska ściana 150 m przed widoczną | wnęka jak w obrazie | wypiek dworców |
| Statki dworca przez warsztat i zakład | przy końcach dworca podejście i odlot idą nad dworcem, kurier wznosi się wyżej | `dworzec21/bryly21.js: cumy21` |
| Klocki hali C bez kolizji, napis HUD po błędzie pliku | klocki od 14 × 24 m w polu; „ściany ringu: brak danych” i wyłączony ruch | `przepisy.mjs`, `gra/kolizje/modul.js` |

ZGODNOŚĆ Z OBRAZEM po poprawkach (te same okna co w kontroli): pole przepuszcza 0,06% trafionych rzeczy przy portach, hali C, dworcach i w losowych miejscach (było 0,5%), a w Palma
Nova żadnej (było 0,5%). Miejsca z prześwitem od 60 m zostały dwa: zamknięte studnie pod portalami hali C, do których kula o promieniu 20 m nie dolatuje, i środkowa szyna za końcem
obwodu (niżej). Ściany pola dalej niż 60 m od widocznych leżą pod cokołem i spodem
bram toru (niżej) albo w komorach, do których kula o promieniu 30 m nie dolatuje.

CZEGO NIE ZMIENIONO I DLACZEGO:

- Łuk obwodu w przęsłach 822–825 na osi ringu, z 0: bryła jest widoczna, a okręt AI ją omija (dwie próby pogoni przez łuk). Odsunięcie toru to decyzja o układzie ringu.
- Przestrzeń pod cokołem Klifu (857,3–857,95, bok −7000 … −4000) kończy się w polu na brzegu pudła modelu. Wlot ma ok. 90 m prześwitu, więc wleci tam tylko jacht i myśliwiec.
  Zatkanie go dałoby niewidoczną ścianę w widocznej szczelinie, a większe pudło czoła miasta to więcej pamięci workera.
- Środkowa szyna za końcem obwodu (162,9–164,5) rozjeżdża się z obrazem do 57 m: model gnie się tam w rzadkich wierzchołkach. Okręt puszczony z toru przelatuje ponad nią.
- Spód Bramy miasta A: okno gęstego pola kończy się 315 m pod widocznymi częściami, na z −4500. Poprawić razem ze zniesieniem granicy ±1000 m.
- Skoki odległości w polu (bastiony Zapadliska, spód dworców) leżą w zamkniętych komorach. Zalewanie kulą 20 m od strony kanału ich nie sięga.

## Część „Lewa strona i kolej miasta A” (2026-12-25)

Po złożeniu kolei dookoła ringu pole ścian poznało nowy pokład. Dawne bloki ORC zniknęły z niego razem z obrazem, bo oba czytają `coStoi21.js` i `lewa21.js`.

| Co | Gdzie | Uwagi |
|---|---|---|
| keja, hale, znak PORT, pawilony, maszty, parkingi, wieże nadzoru, skraj na całym obwodzie | `bryly21/lewaStrona21.js`, `lewa21.bin` (0,55 MB) | 17 kształtów, miejsca z `lewa21.js: moduly` |
| szyny, wykopy, portale, rury, komory, tunel, rampa portu, zajezdnia, windy | `bryly21/tor21.js`, `tor21.bin` (28,4 MB, było 22,7; w pamięci workera +25 MB) | 67 nowych kształtów; rozstawienie z `src/game/tor21/miejscaSieci21.js`, tego samego co obraz |
| puste miejsca w kadłubie, portach, bramach i dokach | `bryly21/wnetrza21.js` | przedtem tor główny był pełną bryłą pod P04 i portami, a wszystkie zjazdy w całości |
| iglica zejścia, iglice mostu do portu, pomosty wind | stany w `tor21.js`, ustawia je `ring/budowa.js` | tak samo jak `src/gra/tor/rozjazd.js` i `siecToru21.js` |
| statki na parkingach | linia PARKING w `ruchRingu21.js` | mały ginie od dotyku, od 150 m jak duży; rozbity znika z łoża w obrazie |

DROGI SPRAWDZONE na prawdziwym polu, okrętami z fizyką (Custos, jacht, Atlas, Aquila): dokowanie i rezygnacja na wszystkich sześciu stacjach z czterech miejsc startu, jazda PORT → Palma Nova → port każdym
kadłubem, jazda z M1…M5, bramy G0001–G0007, kanał od km −60 do 285 i dok R01 z obu stron. Najmniejszy prześwit w dokowaniu i jeździe jest większy niż 5 m, zwykle jest to odstęp od szyny pod okrętem.

ZGODNOŚĆ Z OBRAZEM (17 miejsc na obu planetach, próbki trójkątów w promieniu 600 m): żadna widoczna powierzchnia kolei ani pokładu nie jest przenikalna, pole nie zawyża odległości o więcej niż 11 m.
Ściana pola dalej niż 20 m od widocznej zdarza się tylko w zamkniętych szczelinach za burtami wykopów i nad gardzielą portalu.
