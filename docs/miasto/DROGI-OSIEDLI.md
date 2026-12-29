# Drogi osiedli: układ, sieć i wpięcie

Stan 2026-12-28. Układ przyjęty po rysunkach: „Układ osiedli z drogami i chodnikami - ok ale msuze potestowac w prawdziwej grze”. Drogi są na
stronie budowy, z gruntem 3D i autami agentów. Ostateczna ocena po obejrzeniu w mieście. Zasady pracy: reguła `drogi-osiedli`.

## Skąd to się wzięło

Słowa użytkownika z 27.12: „jak zbuduje ci sie duze osedle to w srodku jest blok obnok bloku nie ma sciezek i drog dojazdowych”.
Dawny układ stawia budynki ściana przy ścianie i nie zostawia miejsca na drogę, więc same ścieżki by nie wystarczyły. Zmienił się układ
budynków, a drogi są jego szkieletem.

## Rysunki (`docs/miasto/`)

| Plik | Co pokazuje |
|---|---|
| `drogi-osiedli-przed-po.png` | cztery rodzaje stref, poziom 1 i 3, dziś i z drogami |
| `drogi-osiedli-poziom-4.png` | cztery rodzaje stref, poziom 4, dziś i z drogami |
| `drogi-osiedli-rondo.png` | strefy dookoła ronda, poziom 1 i 3, dziś i z drogami |
| `drogi-osiedli-z-bliska.png` | jedno osiedle z podpisami |
| `drogi-osiedli-poziomy.png` | to samo osiedle na poziomach 1–4 |
| `drogi-osiedli-za-sklepami.png` | sklepy w pierwszym rzędzie komórek, mieszkania za nimi |
| `drogi-osiedli-miasto.png` | całe miasto próbne „srednie” |

Odświeżenie: `node scripts/miasto/plansza-osiedli.mjs przed-po` (albo `poziom-4`, `rondo`, `z-bliska`, `poziomy`, `za-sklepami`, `miasto`). Rysuje Python z PIL.

## Układ

Szkielet dróg zależy tylko od kształtu strefy i jej ulic. Poziom zabudowy ani budynki go nie zmieniają, więc osiedle rośnie, a drogi zostają.
Wyjątkiem są największe budynki, które zajmują kawałek drogi (niżej).

- **Wjazd**: przerwa w pierwszym rzędzie, najdalej co 243 m, tak żeby między wjazdami mieściły się całe kwartały i dwa najdłuższe bloki poziomu 4.
  Nie wypada na zakręcie ulicy, na rondzie ani przy skrzyżowaniu (w miastach próbnych najbliższy jest 45 m od środka skrzyżowania). Biura mają
  wjazdy najdalej co 141 m, bo pracuje tam najwięcej ludzi.
- **Droga na wylot**: gdy osiedle leży między dwiema równoległymi ulicami, wjazdy ustawiają się naprzeciw siebie i droga idzie prosto od ulicy do
  ulicy, nie gęściej niż co 200 m. Domy mają wyjazd na obie ulice, a pieszy nie obchodzi całego osiedla.
- **Droga osiedla**: równolegle do ulicy, zaraz za pierwszym rzędem. Garaże pierwszego rzędu są od jej strony, drzwi od ulicy.
- **Druga droga**: w głębi, gdy za nią mieści się jeszcze rząd domów. Koniec drogi to pętla albo plac manewrowy.
- **Zaułek**: między rzędami domów w niskiej zabudowie. Gdy na jego miejscu staje kwartał, znika. Wraca na poziomie 4 mieszkań, patrz niżej.
- **Rondo**: droga osiedla obchodzi je łukiem za pierwszym rzędem, domy gną się razem z nią, a wjazdy są tylko z ulic, które do ronda dochodzą.
  Siatki komórek sąsiednich ulic nie schodzą się przy rondzie i w narożach, więc w kształcie strefy zostają małe dziury (do 900 m²).
  `sasiedztwoOsiedli` dokłada je do strefy, jeśli nie ma w nich komórki, budowli, ulicy ani innej strefy.
- **Zielone kieszenie** w narożach i na końcach dróg zostają wolne: wypełnienia stawiają tam place zabaw, place i drzewa.
- **Przemysł**: grzebień prostych dróg od ulicy w głąb co ok. 124 m, a między dwiema ulicami na wylot. Działki stoją po obu stronach, ściana
  w ścianę. Huta mieści się między dwiema drogami, za nią dwie małe działki. Kombinat zajmuje dwa takie miejsca i drogę między nimi, a na
  poziomie 4 dwa albo trzy kombinaty stoją obok siebie między jedną parą dróg, z bramami od ulicy. Na zewnątrz zakrętu ulicy sąsiednie drogi łączy łuk.
- **Strefa za inną strefą** (mieszkania za rzędem sklepów): droga osiedla idzie tuż za tamtą strefą, a tamta zostawia przerwy na wjazdy. Gdy
  sama ma wjazdy, drogi się pokrywają. Z zabudowy z przodu ustępują tylko domy przy samym przejeździe.

| Mieszkania, handel, biura | głębokość od chodnika ulicy [m] |
|---|---|
| pierwszy rząd | 0–23,2 |
| droga osiedla: oś, jezdnia, chodnik z każdej strony | 31 · 5,5 · 2,25 |
| zabudowa za drogą, miejsce na kwartały do 85 m głębokości | od 36,6 |
| zaułek: oś, jezdnia, chodnik | 93,3 · 5 · 1,5 |
| druga droga: oś, jezdnia, chodnik | 125,9 · 5,5 · 1,85 |
| ostatni rząd | 130,9–154,1 |

W biurach zaułek i druga droga leżą o 0,8 m bliżej ulicy, bo nowe biurowce mają 25,7 m głębokości. Rzuty 51,7 × 25,7, 25,7 × 25,7 i 51,7 × 51,7 m
mieszczą się w każdym rzędzie i mają dojazd (test na wymiarach ich modeli). Nowe rodzaje budynków można przymierzyć bez zmiany katalogu, przez
`katalog.programOsiedla(strefa, poziom, styl)`.

Przemysł: jezdnia 8, chodnik 3 z każdej strony, działki 54,4 m w głąb od drogi, 51,7 albo 77,7 m wzdłuż niej.

### Największe budynki

Żaden budynek dzisiejszego układu nie znika, pilnuje tego test.

- **Mieszkania, poziom 4**: w trzech czwartych przęseł (między dwiema drogami w głąb) staje drugi rząd wieżowców 112 × 48 m, frontem do zaułka.
  Zajmuje miejsce drugiej drogi i jej rzędów domów. Wszystkie drogi zostają pod gołym niebem, nic nie wjeżdża pod budynki. Tu sieć osiedla
  zmienia się najbardziej: druga droga częściowo znika, a wraca zaułek z poziomu 1. Droga osiedla i wjazdy zostają.
- **Osiedla 104 × 104 m** (poziom 2 i 3): jedno na strefę, w miejscu drugiej drogi, tylko w dużych strefach.
- **Handel, poziom 4**: wielkie centrum 224 × 154 m zajmuje całe przęsło, od ulicy po tył strefy, więc droga osiedla urywa się po
  obu jego stronach. Wjeżdża się do niego z dróg po bokach.
  Tak samo staną największe biurowce Terra Novy, Korona (117 × 155 m) i Brama (117 × 103,7 m). Ich szerokość jest dobrana do odstępu wjazdów
  w biurach (141 m, `odstepBiur`), więc zmiana tego odstępu wymaga uzgodnienia z sesją biurowców.
- **Przemysł, poziom 4**: rozkład kombinatów i hut wybiera programowanie dynamiczne, najwięcej miejsc pracy na odcinku ulicy.
- **Biura, poziom 3 i 4**: największa wieża (101 × 76 m) staje raz na strefę.
- **Dawne zestawy** handlu i przemysłu (przyciski w „Wygląd”) zostają w dawnym układzie, bez dróg (`maDrogi`).

## Moduły (`src/game/cityBuilder/`, czysty JS)

| Plik | Co robi |
|---|---|
| `osiedleGeometria.js` | linie równoległe do ulicy, głębokość strefy, kolizje |
| `osiedleUklad.js` | `szkieletOsiedla(strefa)`, `zabudujOsiedle(strefa, poziom, { ziarno, katalog, styl, styki })` |
| `osiedlePrzemysl.js` | szkielet i działki strefy przemysłowej (wołane z `osiedleUklad.js`) |
| `drogiOsiedli.js` | `drogiOsiedla(stan, strefa, budynki)`, `siecOsiedla(strefa, budynki)`, `sasiedztwoOsiedli(stan, strefy, { komorka })`, `dopisekDrog`, `wersjaDrog` |
| `osiedleGrunt.js` | `przeszkodyDrog(siec, klucz, przejazdy)`, `dojsciaBudynkow(siec)`, `WYPELNIENIA_OSIEDLA`, `brylyOsiedla(strefa, baza)` |
| `osiedleSiatka.js` | `siatkaStrefy(stan, strefa, domy, ziarno)`: jezdnia, krawężniki, chodniki, place, podjazdy, przejścia, meble ulicy; `WYS_OSIEDLA`, `DETAL`, `MEBLE` |
| `osiedlePlyta.js` | `plytaBezDrog(trojkaty, dziury)`: trawnik strefy z wyciętą jezdnią i chodnikami |
| `podlogaBudynku.js` | `podlogaBudynku(b, wysokosc)`: jedyny wzór na wysokość podłogi domu |
| `tarasyOsiedla.js` | `krokiTarasow({ typ, budynki, siec, grunt })`: poziomy domów na zboczu, ścięty pod nimi grunt, mury i podwórka; `poziomDomu`, `TARASY` |
| `podworkaOsiedla.js` | `krokiUkladu(rzut, opcje)` układ podwórka z ziarna domu, `polozPodworko`, `pasPrzyMurze`, `balustrada`; `PODWORKA` |
| `wjazdyFabryk.js` | gdzie model fabryki ma wjazd w płocie; podjazd osiedla celuje dokładnie tam (1379 z 1379 w miastach próbnych, wcześniej 307) |
| `podworkaModeli.js` | tabela: gdzie na działce modelu stoją ściany, meble i drzwi (robi ją `scripts/budowa-podworka-modeli.mjs`) |

`zabudujOsiedle` zwraca te same rekordy co `zabudujStrefeBudowy`, bez pola `rodzaj` (dokłada je koniec tamtej funkcji).

## Sieć dla aut i pieszych

```js
const D = drogiOsiedla(stan, strefa, budynki);
// D = { wezly: [[x, y]], odcinki: [{ a, b, pkt, szer, rodzaj, jedno, chodnik, klasa, dl }], wjazdy: [{ wezel, e, t, lewa, rodzaj }],
//       budynki: { [id]: { auto: { odc, s, x, y }, drzwi: { odc, s, x, y } } }, place: [{ wezel, x, y, r }], bezDojazdu: [id] }
```

- `droga` jest dla aut i pieszych, `sciezka` tylko dla pieszych. `szer` to jezdnia, `chodnik` to szerokość chodnika z każdej strony.
- `wjazdy`: krawędź stanu `e`, miejsce `t` 0…1 od `a` do `b`, strona `lewa`. Węzeł leży na zewnętrznej krawędzi chodnika ulicy.
- `s` to metry od początku odcinka, `x, y` to punkt na ścianie: brama garażu albo drzwi.
- `klasa`: `wjazd`, `glowna`, `tylna`, `petla`, `zaulek`, a przy ulicy `podjazd` (auto prosto z ulicy) i `prog` (drzwi prosto na chodnik).
- Drogi są dwukierunkowe, `jedno` jest zawsze `false`.
- Sieć ma pamięć po kluczu strefy i budynkach. W trakcie przebudowy podaj stare i nowe budynki razem.
- Dla dawnego układu też działa, ale budynki w środku trafiają do `bezDojazdu`, bo nie ma tam miejsca na drogę.

## Wpięcie we wspólne pliki

1. `zabudujStrefeBudowy(…, { osiedla: true })` układa budynki z drogami. Rekord budynku niesie `podloga`: przy czyim chodniku jest próg.
2. `przelicz` liczy najpierw kształty wszystkich stref, potem `sasiedztwoOsiedli`. Pola sąsiedztwa wchodzą do rekordu strefy, a do klucza dopisek
   `#drogi…` (`dopisekDrog`: wersja układu i podpis sąsiedztwa), więc baza klucza się nie zmienia.
3. Polecenie `{ typ: 'osiedla', wlacz: true | false }`, opcja `osiedla` w `utworzMiasto` i `wczytajMiasto` (nadpisuje zapis).
4. `wzrostBudowy.js`: przejście na inny układ na tym samym poziomie, opisane niżej.
5. `gruntStrefy(strefa, budynki, { stan, domyDrog })` dokłada drogi do gruntu strefy. `terenBudowy.js` wyrównuje pod nimi stok.
6. Strona (`dema/budowa-miasta.js`): nowe miasto od razu z drogami, przełącznik „Osiedla: z drogami / dawne” w „Wygląd”, `siecStrefy(klucz)` dla
   agentów, `przelewGruntu` (grunt strefy w trakcie ulepszenia, po jednym kroku na klatkę).

## Grunt 3D

Przekrój drogi osiedla: jezdnia, ściek z betonu 0,28 m, krawężnik 10 cm, chodnik z płyt 1,2 × 0,6 m. Droga osiedla i wjazdy mają kreski na osi, a przy
skrzyżowaniu z nimi są pasy z obniżonym krawężnikiem. Naroża są zaokrąglone promieniem 2–4,5 m, tak żeby opaska domu w narożniku została pod chodnikiem.

- **Wjazd** przechodzi równo przez chodnik ulicy: płyty chodnika biegną dalej przez jezdnię, przy ulicy jest rampa i linia ustąpienia.
- **Podjazd** 3,2 m do każdego garażu przecina obniżony chodnik. Dojście 1,8 m prowadzi do drzwi, które nie wychodzą prosto na chodnik.
- **Plac do zawracania** ma 7,5 m promienia, chodnik dookoła i wyokrąglony wlot.
- **Meble ulicy**: latarnie co ok. 27 m, na przemian po obu stronach. Ławki, kosze i niskie lampy tam, gdzie za chodnikiem jest zieleń. Wiata za chodnikiem
  drogi głównej dłuższej niż 150 m, sygnalizator po prawej stronie wyjeżdżających na ulicę, stojak na rowery przy co czwartych drzwiach, szafka i hydrant co
  90 m, donice co 17 m przy sklepach i co 46 m przy domach, w handlu i biurach także donica z małym drzewem. Na 25 strefach (50 km dróg) nic nie stoi w domu,
  na jezdni, w dojściu do drzwi ani na innym meblu. Na zboczu strona zdejmuje meble, które trafiłyby w bieg schodów domu.
- **Poziom ulicy**: jezdnia leży 7 cm, chodnik 18 cm nad gruntem, tak jak na ulicach miasta. Do 28.12 osiedle było o 15–20 cm wyższe: ludzie i auta grzęźli
  w nawierzchni, a podjazdy i dojścia leżały na chodniku jak luźne płyty. W handlu i biurach plac dochodzi do chodnika z różnicą centymetra, a przy domach
  szpara do 0,9 m między chodnikiem a działką ma płyty zamiast wąskiego paska trawy.
- **Światło nocne** to plamy latarń w materiale gruntu, jak na ulicach. Strefa bez prądu gaśnie razem z drogami.

Podjazd przy placu do zawracania zaczyna się na jego krawężniku i idzie prosto od środka koła.

Strefa z drogami ma średnio 49 tys. trójkątów gruntu, dawna 22 tys. (12 stref na zboczu). Najwięcej biorą krawężniki, bo każda wąska listwa dzieli się
na oczkach terenu tak samo jak jezdnia.

## Stare zapisy i przełączanie w grze

W dzisiejszym układzie pierwszy rząd domów jest ciągły: prosty wjazd 5,5 m nie mieści się w żadnym miejscu ulicy przy mieszkaniach i handlu
(przy blokach poziomu 2 najwyżej w 1% miejsc), w przemyśle w 5%, na skraju strefy. Droga równoległa miejscami by weszła, ale nie ma do niej jak
wjechać. Dlatego drogi nie da się poprowadzić samymi odstępami i stare osiedle trzeba przebudować.

- Dom, który stoi na drodze, przecina ją: sieć urywa się przed nim i otwiera, gdy domu już nie ma. Żaden dom nie stoi na jezdni także w trakcie
  przebudowy.
- Strefa przechodzi na nowy układ zwykłym ulepszeniem pod rusztowaniem, na tym samym poziomie. Domy ustępują grupami, mieszkańcy i praca
  przechodzą do nowych budynków. Tak samo działa wczytanie starego zapisu (`uzgodnijStrefy`), przełącznik w grze i nowe osiedle domalowane
  za sklepami (sklepy robią miejsce na wjazd). Cofnięcie wraca od razu.
- Sprawdzone na `tests/dane/miasto-osiedla-bez-drog.json`, zapisie zrobionym starym kodem: osiedle gotowe, osiedle w połowie budowy, handel
  w trakcie ulepszenia, biura w przebudowie i przemysł. Po wczytaniu stoją wszystkie 123 budynki. Pięć stref przebudowuje się w ok. 10 minut
  gry, dróg przybywa od zera do 7,9 km, mieszkańców jest cały czas co najmniej tylu, ilu na początku (3561, na końcu 5059).
- WERSJA UKŁADU: zmiana szkieletu albo ustawiania budynków przesuwa drogi, a domy z zapisu zostają na starych miejscach i je zastawiają. Tak stało
  się 28.12 z miastami próbnymi agentów po zmianie odstępu wjazdów: osiedle miało 6 wjazdów, zostawał 1. Dlatego klucz strefy niesie wersję
  (`WERSJA_UKLADU` w `osiedleUklad.js`). Podnieś ją przy takiej zmianie, a osiedla z zapisów przebudują się same.
- Koszt polecenia w mieście z 45 strefami jest taki jak bez dróg. Pierwsze wczytanie starego zapisu z włączonymi drogami trwa o 1,5–2 s dłużej,
  bo układa wszystkie strefy od nowa.

## Budowla w środku osiedla

Działka przychodni, parku albo stadionu wycina komórki strefy. Gdyby drogi liczyły się z takiego wyciętego kształtu, wjazdy ustawiałyby się od nowa i
przesuwały wszystkie rzędy domów za nimi. Dlatego strefa z budowlą niesie w rekordzie `pelna`, czyli siebie z miasta bez budowli (`zPelnych`). Z niej biorą
się szkielet dróg i domy. Działka przecina drogi i zabiera tylko te domy, na które wchodzi, a wolne miejsce obok domykają nowe.

| Jedna budowla w strefie, która już stoi | dawny układ | z drogami |
|---|---|---|
| zostaje domów (12 prób: przychodnia, park, turbina, stacja, trzy poziomy, cztery typy stref) | 49–88% | 94–99% |
| stref, które się ruszają | 1 | 1 |
| czas polecenia | 37–177 ms | 60–130 ms |

Droga przecięta działką kończy się krawężnikiem i chodnikiem. Wielka budowla potrafi rozciąć strefę na dwie: każda bierze swoją część wspólnego układu. Gdy
zabrałaby strefie dojazd z ulicy, układ liczy się z wyciętego kształtu, jak dotąd. Próba losowa (`.tmp/drogi-osiedli/proba/t/budowle-los.mjs`): 40 miast, 113
budowli, 10 tys. domów, bez dojazdu 0, nakładania 0, dróg przez działki 0, a po zburzeniu wszystkich budowli każde miasto wraca do układu sprzed nich.

## Koszt (najkrótszy z trzech powtórzeń, trzy miasta próbne, ms na strefę, średnio / najwięcej)

| Miasto | szkielet | układ, poziom 1 · 3 · 4 | dziś układ, poziom 1 · 3 · 4 | sieć, poziom 1 · 3 · 4 |
|---|---|---|---|---|
| male | 19 / 31 | 19 / 30 · 22 / 40 · 19 / 34 | 15 / 37 · 14 / 43 · 15 / 46 | 7,0 / 22,7 · 4,5 / 13,6 · 4,2 / 12,7 |
| srednie | 8 / 30 | 7 / 29 · 8 / 26 · 9 / 27 | 27 / 130 · 9 / 42 · 17 / 124 | 1,8 / 8,4 · 1,6 / 6,9 · 1,4 / 4,7 |
| duze | 5 / 18 | 3 / 10 · 5 / 12 · 5 / 27 | 15 / 82 · 6 / 25 · 10 / 70 | 1,1 / 6,2 · 1,0 / 4,5 · 0,9 / 3,6 |

Szkielet liczy się raz na kształt strefy, układ raz na poziom, sieć raz na zmianę budynków. Sąsiedztwo całego miasta: do 0,2 s przy
pierwszym liczeniu (z szkieletami), potem do 2,5 ms na polecenie.

### W grze (28.12, planeta, 1600 × 900, trzy przebiegi)

| Co | Z drogami | Dawny układ |
|---|---|---|
| klatka przy przelocie nad miastem (połowa klatek / 95%), dwa miejsca | 4,9 / 10,8 i 5,9 / 12,8 ms | 5,1 / 11,1 i 5,9 / 12,8 ms |
| najdłuższa klatka przy malowaniu strefy, 30 stref | zwykle 39 ms, 9 na 10 do 71, najwięcej 84 | nie do porównania: komputer był wtedy zajęty |
| najdłuższa klatka przy postawieniu budowli w osiedlu, 4 budowle | 52–92 ms | jak wyżej |
| zostaje domów przy tych samych 4 budowlach | 757 z 766 | 669 z 707 |
| shadery kompilowane w klatce, błędy strony | 0 | 0 |

Klatkę mierzyły trzy pary przelotów na zmianę. W tabeli jest ostatnia, najspokojniejsza, a w dwóch pierwszych raz wolniejszy był jeden układ, raz drugi.
Stary zapis wczytuje się w dawnym układzie ze wszystkimi 111 domami i 3561 mieszkańcami. Po przełączeniu przebudowuje się bez utraty ludzi
(po 4 minutach gry 3654).

## Ile się mieści względem dzisiejszego układu

Trzy miasta próbne, wszystkie strefy, tak jak ułoży je gra. Cel sesji głównej: najwyżej 10% mniej niż dziś.

| Poziom | mieszkańcy | praca w handlu | praca w biurach | praca w przemyśle |
|---|---|---|---|---|
| 1 | 57 051 → 62 747 (110%) | 9 634 → 13 940 (145%) | 10 636 → 12 584 (118%) | 20 920 → 22 840 (109%) |
| 2 | 108 533 → 123 769 (114%) | 19 461 → 28 865 (148%) | 19 554 → 22 308 (114%) | 24 540 → 24 140 (98%) |
| 3 | 237 238 → 252 158 (106%) | 28 122 → 37 846 (135%) | 56 074 → 61 212 (109%) | 30 600 → 29 300 (96%) |
| 4 | 1 185 864 → 1 101 953 (93%) | 18 167 → 33 689 (185%) | 49 156 → 65 072 (132%) | 34 600 → 34 460 (100%) |

Największych budynków jest mniej, bo muszą mieć obok drogę: osiedla 104 m 12 → 6 (poziom 2) i 28 → 8 (poziom 3), galerie 104 m 14 → 8, centra
handlowe 224 m 12 → 4. Kombinatów jest więcej (32 → 45 na poziomie 4).

## Bramy i ruch

Dwie bramy albo więcej ma w swojej sieci 98% domów i 99% biurowców. Według pomiaru agentów jedna brama przepuszcza ok. 20 aut na minutę w każdą
stronę. Ilu dojeżdżających przypada na najbardziej obciążoną bramę, gdy strefa jest pełna: mieszkania poziomu 2 ok. 1,3 tys., handel do 1,7 tys.,
biura poziomu 4 ok. 7,5 tys. (przy odstępie 243 m byłoby 11,5 tys.), mieszkania poziomu 4 ok. 14 tys. Dla wieżowców żadna liczba bram nie
wystarczy: potrzebna jest komunikacja zbiorowa albo mniejszy udział aut.

## Puste miejsca

Słowa użytkownika: „prawdziwe miasto nie ma takich luk - wszedzie cos jest”. Miara na trzech miastach próbnych: jaka część strefy leży dalej niż
15 m od budynku, a w przemyśle, gdzie nie ma zieleni ani placów, dalej niż 3 m od budynku albo drogi. Mniej znaczy lepiej.

| Strefa | poziom 1: dziś → z drogami | poziom 3: dziś → z drogami | poziom 4: dziś → z drogami |
|---|---|---|---|
| mieszkaniowa | 3–16% → 2–7% | 4–14% → 2–7% | 7–14% → 3–8% |
| handlowa | 4% → 2–8% | 9–12% → 2–8% | 24–35% → 2–7% |
| biurowa | 17–20% → 3–6% | 45–47% → 6–8% | 50–52% → 6–7% |
| przemysłowa | 23–33% → 8–13% | 17–24% → 10–16% | 14–23% → 9–20% |

Gorzej wypadł handel poziomu 1 w miastach „srednie” (3,5% → 6,0%) i „duze” (4,4% → 8,4%), a mieszkania w „male” są na równi (2,6% → 3,0%).
W mieszkaniach, handlu i biurach nie ma miejsca dalej niż 6 m od budynku, drogi, ścieżki, placu albo drzewa.

## Zbocze

Policzone na prawdziwym polu wysokości Planety 21, na pięciu lądowiskach przy rzece (nachylenie pod drogami do 26%). W grze jeszcze nieobejrzane.

- Droga osiedla potrzebuje własnej półki, inaczej przechyla się tak jak stok (w 10% miejsc o ponad 15%). `brylyOsiedla` daje bryły w kształcie
  `brylyZabudowy`: równo w poprzek do 4 m od chodnika, przejście w stok na 14 m. Przechył spada do 1% w 90% miejsc. Półka jest węższa niż przy
  ulicy, bo szeroka psuła pierwszy rząd domów.
- Dom stoi na wysokości swojego progu (grunt przed środkiem frontu), nie środka działki. Podłoga leży 6 cm nad gruntem, więc beton działki modelu (14 cm wyżej)
  wychodzi centymetr albo dwa nad chodnik. Próg każdego domu wypada więc równo z chodnikiem; w dawnym układzie co dziesiąty miał drzwi ponad 2 m za wysoko albo za nisko.
  Część domu nad ziemią niesie cokół, a od strony wzniesienia grunt ścina taras (niżej).
- Wjazd ma do 13% nachylenia w 90% miejsc, najwyżej 24%. Ulice mają granicę 15–17%.
- Willa i pałac patrycjuszy w osiedlu przejmują taras domu, który zastępują. W dawnym układzie stoją na najwyższym rogu działki (`podloga: 'gora'`).
- Warstwy gruntu dzieliły się na trójkąty każda inaczej, więc na załamaniach stoku niższa wystawała przez wyższą: 1,6% powierzchni osiedli i ulic, połowa
  o 3,5 cm, 5% o ponad 20 cm. W grze było to widać jako poszarpany trawnik na alejkach i urwany chodnik przy wjeździe. Teraz wszystkie warstwy, także ulice
  i parki, tną się po tych samych liniach ziemi (`naTerenie.js`): 0 z 3,4 mln próbek, tyle samo trójkątów.
- Pod jezdnią osiedla trawnika nie ma wcale: płyta strefy ma ją wyciętą.

### Tarasy domów

Dom stoi poziomo na wysokości swojego progu, a stok szedł dalej pod nim i zasypywał ogródek razem z parterem. Teraz grunt pod każdym rzutem jest
ścięty do poziomu domu, a stok obok trzyma mur oporowy (`tarasyOsiedla.js`).

- POZIOM DOMU: próg przy chodniku. Dom idzie wyżej w trzech przypadkach: droga z garażem za domem leży ponad 0,6 m wyżej (w handlu ponad 2,8 m) i wtedy
  dom staje równo z nią; chodnik wzdłuż frontu wznosi się o ponad 1,2 m; mur z tyłu miałby ponad 4,5 m i wtedy dom idzie o 1–3 całe kondygnacje w górę.
  Zakład stoi zawsze równo z bramą.
- DOM WYŻEJ NIŻ ULICA ma od jej strony dolną kondygnację w barwie swoich ścian: okna, a co trzecie przęsło wejście albo brama w jasnej kamiennej oprawie. Przy różnicy 0,25–2,4 m
  do drzwi prowadzą schody wzdłuż frontu z poręczą (`cokoly3D.js`). Zakłady mają goły mur.
- MUR POWYŻEJ 6 m dzieli się na dwa stopnie z półką zieleni szeroką na 1,5–3,2 m. Na pięciu lądowiskach (poziomy 1–4, bez przemysłu) taki mur miały 24 z 4930
  domów. 17 ma teraz dwa niższe, a przy 7 zaraz za murem jest droga albo działka sąsiada i zostaje jeden, najwyższy 12,6 m.
- WSPÓLNY TARAS: w rzędzie grunt między sąsiednimi domami (przerwa do 6 m) należy do ich tarasów po połowie.
- MUR stoi na własnej działce, najwyżej 10 cm poza jej granicą, a przy samym chodniku albo sąsiedniej działce wcale. Przy wjeździe i drzwiach ma przerwę
  z krótką pochylnią. Od 1 m wysokości rzuca cień.
- REZYDENCJA przejmuje taras domu, który zastępuje. Jej własny mur w dół zostaje.

Ten sam pomiar przed i po, wszystkie domy na poziomach 1–4 (`.tmp/drogi-osiedli/proba/t/piec-ladowisk.mjs`). Ogródek pod ziemią: grunt na działce leży ponad 1,2 m
nad podłogą. Parter pod ziemią: ponad 3 m.

| Lądowisko | domów (poziomy 1–4) | ogródek pod ziemią, przed → po | parter pod ziemią, przed → po | stoi wyżej niż próg | mur za domem: połowa / 90% / najwyższy, m |
|---|---|---|---|---|---|
| 1 | 1342 | 65,9% → 0,0% | 40,2% → 0,0% | 45,4% | 1,0 / 3,7 / 12,7 |
| 2 | 912 | 36,8% → 0,0% | 13,6% → 0,0% | 22,5% | 0,2 / 2,6 / 10,9 |
| 3 | 177 | 28,8% → 0,0% | 9,6% → 0,0% | 19,2% | -1,3 / 0,7 / 4,3 |
| 4 | 957 | 29,4% → 0,0% | 15,3% → 0,0% | 20,0% | 0,1 / 2,7 / 8,5 |
| 5 | 1732 | 38,6% → 0,0% | 19,7% → 0,0% | 24,7% | 0,2 / 2,9 / 4,4 |
| razem | 5120 | 43,4% → 0,0% | 22,8% → 0,0% | 28,6% | 0,2 / 3,1 / 12,7 |

Mur wyższy niż 6 m ma około 1% domów, na największych działkach w najstromszym miejscu. Tarasy strefy liczą się 16–28 ms, po kawałku na klatkę
(najdłuższy krok 2–6 ms), i dokładają do gruntu strefy 15–22 tys. trójkątów. Samo położenie gruntu dużej strefy na terenie brało z tarasami do 40 ms w jednej klatce,
teraz idzie krokami po około 1 ms, najwyżej 4 ms.

W grze (28.12, planeta, 1600 × 900). Te same pięć lądowisk przed i po na gotowych osiedlach. Na dwóch z nich dodatkowo:

| Co | Wynik |
|---|---|
| klatka przy przelocie nad miastem, z tarasami i bez (połowa klatek / 95%, trzy pary na zmianę) | miejsce 1: 4,8–5,8 / 8,7–12,8 i 6,2–6,4 / 12,1–13,7 ms, miejsce 2: 6,0–9,4 / 12,3–18,0 i 9,0–9,9 / 20,0–27,5 ms |
| najdłuższa klatka, gdy po poleceniu dochodzą tarasy, 7 poleceń | 28–44 ms, do pół sekundy po poleceniu |
| grunt całego miasta (13 stref) | 626 tys. trójkątów, bez tarasów 503 tys. |
| wzrost od pustych działek, park w osiedlu na zboczu, dawny zapis i przełączenie układu, willa i pałac na tarasie | działa, obejrzane |
| ulepszenie miasta na zboczu na żywo, 510 domów, 60 s | połowa klatek 6 ms, 99% do 24 ms, najdłuższa 57 ms, 29 z 8783 ponad 30 ms; bez porównania z wersją bez tarasów |
| shadery kompilowane w klatce, błędy strony | 0 |

Najdłuższą klatkę robi przebudowa kawałka gruntu 1 km, ta sama co przy malowaniu strefy. Gdyby ulepszenia przycinały, tu jest zapas: każdy nowy plac przebudowuje cały
kawałek, choć zmienia się w nim kilka domów.

Ulepszenie strefy na zboczu, symulacja sekunda po sekundzie, 12 stref na lądowiskach 1, 2 i 5 (`.tmp/drogi-osiedli/proba/t/ulepszenie-stok.mjs`): taras musi powstać
razem z placem nowego domu. Gdy liczył się rzadziej, razem z drogami, na pierwszym lądowisku 12–24 nowych domów w każdej strefie stało w stoku zwykle 50–65 sekund, w najgorszym miejscu
prawie 12 m. Teraz zdarza się to najwyżej dwóm na strefę, i tylko półmetrowym paskiem przy starym domu, który czeka jeszcze na rozbiórkę.

### Podwórka

Duże domy (`tn-os`, `tn-kw`, `tn-pg`) mają na działce 400–4900 m² własnego betonu. Na zboczu przykrywał on całą trawę dziedzińca i był najjaśniejszą plamą w kadrze.
Teraz trawa zajmuje 74–87% tego miejsca, a beton zostaje jako obrzeże, dojścia i dojazd.

- Układ powstaje z ziarna domu: dojścia od furtki, bramy i każdych drzwi, potem boisko, plac zabaw, ogród albo plac z rzeźbą i kilka kącików, na końcu kępy drzew,
  krzewy, rabaty, ławki i lampy. Dwa sąsiednie domy tego samego modelu mają inne podwórka.
- Na krawędzi nad niższym gruntem stoi szklana balustrada, z przerwą przy schodach.
- Mała działka na tarasie dostaje pas trawy z krzewami między domem a murem oporowym.
- Trawa z bliska wygląda jak skoszony trawnik: krótkie źdźbła, drobne kępy i wąski, ciemniejszy brzeg przy krawężniku. Wzór gaśnie z odległością, zanim zejdzie poniżej piksela, więc z daleka zostaje równa zieleń.
  Brzeg to 280–870 trójkątów na podwórko.
- W wąskich pasach między działkami (8–11 m) rosną drzewa z koroną na miarę pasa: topole, brzozy, małe dęby i buki. Dotąd zostawał tam goły trawnik.
  Na ośmiu strefach próbnych jest teraz 1007 drzew zamiast 392, a siew trwa tyle samo.
- Średnio na podwórko: 46 drzew i 173 propy przy `tn-os`, 21 i 80 przy `tn-kw`, 9 i 28 przy `tn-pg`, siatka 1–3 tys. trójkątów. Układ liczy się 1–5 ms, w czterech krokach.

W grze (28.12, lądowisko 5, stojąca kamera, cztery pary na zmianę, reszta kolejki Chrome pusta), średni czas klatki:

| Widok | z zielenią | z betonem |
|---|---|---|
| nad podwórkiem z bliska | 2,9–3,0 ms | 3,0–3,9 ms |
| osiedle z góry | 4,7–5,1 ms | 4,5–4,6 ms |

Zieleń dokłada więc około 0,3 ms w widoku na całe osiedle, a z bliska ginie w szumie pomiaru. Powtórka z drzewami w pasach między działkami (dwie spokojne pary, środek
klatek): z bliska 4,0–4,1 ms wobec 3,4–3,9, osiedle z góry 5,1–6,0 wobec 5,9–6,2, czyli różnicy z góry nie widać.

Ulepszanie na żywo (lądowisko 2, 60 s, z profilerem): połowa klatek 7,4 ms, 99% do 32 ms, najdłuższa 114 ms. Zaraz potem bez podwórek: 12,9, 34 i 100 ms, ale na mocniej
zajętym komputerze. Najdłuższa klatka w obu przebiegach to budowa materiału cienia, raz na minutę, bez związku z podwórkami. Przebudowa siatki gruntu miasta trwa z podwórkami
do 53 ms, bez nich do 22 ms (przy innych domach, więc to nie jest czyste porównanie). Większość tego czasu to było liczenie granic bryły w `geometria` (`grunt3D.js`).
Od 28.12 robi to `graniceSiatki.js` jednym przejściem: na kawałku ze 139 tys. wierzchołków 1,5 ms zamiast 4,3 (pierwszy raz 4,2 zamiast 13,1), zmierzone w Node.

To samo ulepszanie 29.12, po poprawce granic siatki i stałym użytkowniku grafu druku (`pustePartie.js`): połowa klatek 3,2 ms, 99% do 10 ms, najdłuższa 32 ms. Tarasy z przebudową
gruntu brały najwyżej 18 ms w klatce (wcześniej do 53). Bez poprawki grafu druku: 3,1, 8 i 73 ms, a graf cienia drukowanego budynku przepadał i składał się od nowa po 62–78 ms.
Szczegółowa trawa nie zmieniła czasu karty (5,35 wobec 5,33 ms), ale w kadrze, w którym trawnika było niewiele.

GRUNT W MNIEJSZEJ ROZDZIELCZOŚCI: gdy karta nie nadąża, strona lądowania rysuje grunt planety do mniejszego obrazu, a ten nie zna odrzuconych pikseli. Bez maski
`pozaTarasem` na tarasach leżała czarna płachta w miejscu dawnego zbocza. Sprawdzenie: `__cytadela.plynnosc('najlzejsza')`.

## Nawierzchnie

Grunt na planecie ma zajęte wszystkie 16 próbników tekstur, dlatego drogi używają tylko istniejących rodzajów z `RODZAJE`: `jezdnia`, `beton`,
`kraweznik`, `sciezka`, `kreska`, `zebra`, `farba`.

Chodnik ma się odcinać od reszty, inaczej droga ginie w jednej szarej płycie. Mieszkania stoją więc na trawniku na każdym poziomie, tak jak na
przyjętych rysunkach (dawny układ od poziomu 3 kładł wszędzie te same płyty co na chodniku). Handel i biura mają płyty kamienne `plac_kamien`,
przemysł asfalt i beton.

## Ograniczenia

- Strefa głęboka na jeden rząd komórek, leżąca za inną strefą, zostaje pusta: 26 m nie mieści drogi i domu.
- Drogi dwóch stref, które się pokrywają albo krzyżują, są w sieci osobnymi odcinkami. Auta obu stref nie widzą się tam nawzajem.
- Budowle osobne (także parki) i cokół cytadeli nie dostają połączenia z drogą osiedla, tylko z ulicą.
- Miasta próbne agentów (`dema/agenci-miasta/miasta/*.json`) mają budynki ułożone tym modułem. Po zmianie układu trzeba je zbudować od nowa
  (`.tmp/agenci-miasta/nowe-osiedla.mjs`), inaczej dawne domy zastawiają nowe drogi i testy agentów padają.

## Sprawdzenie

- `node --test tests/cityBuilderTarasy.test.mjs`: na zboczu żaden dom nie ma ziemi nad podłogą, mury stoją na swoich działkach i mają przerwy, tarasy są szczelne,
  po usunięciu grunt wraca. Poza repozytorium to samo na 26 losowych miastach i stokach (`.tmp/drogi-osiedli/proba/t/tarasy-los.mjs`): 0 z 4,7 tys. domów w ziemi.
- `node --test tests/cityBuilderPodworka.test.mjs`: tabela modeli zgodna z plikami, trawa na większości betonu, nic w ścianach, dojścia od wejść, różne podwórka, dom gięty,
  zbocze, półki w murach i meble ulicy.
- `node --test tests/cityBuilderDrogiZapis.test.mjs`: stary zapis, inna wersja układu i przełącznik.
- `node --test tests/cityBuilderDrogiBudowle.test.mjs`: budowla w osiedlu zostawia co najmniej 90% domów, drogi omijają działkę, buldożer oddaje układ.
- `node --test tests/cityBuilderDrogiGrunt.test.mjs`: jezdnia i chodniki bez szpar, nic nie wchodzi do domów, płyta bez dziur i bez trawnika pod jezdnią,
  droga na zboczu równa w poprzek, żadna warstwa nie wystaje na stoku, nic nie leży na placu do zawracania, podłogi domów. Poza repozytorium to samo na 32–40 losowych miastach (`.tmp/drogi-osiedli/siatki-los.mjs`,
  `plyty-los.mjs`): 0 szpar w jezdni na 1,7 mln próbek.
- `node --test tests/cityBuilderDrogiOsiedli.test.mjs`: trzy miasta próbne na czterech poziomach (dojazd, dojście, drogi poza budynkami, wjazdy na
  prawdziwych ulicach), rondo, resztki w kształcie strefy, pojemność i komplet budynków, stałość dróg przy wzroście, strefa za strefą.
- Próba losowa poza repozytorium (`.tmp/drogi-osiedli/losowe.mjs`): miasta z łukami, krzywymi, rondami i strefami malowanymi na wyrywki. Ostatni układ:
  40 miast, 14,4 tys. budynków. Bez dojazdu 0, nakładania 0 (także między strefami), dróg przez budynki 0, stref bez wyjazdu na ulicę 0.
- Parki: w trzech miastach (także w zapisie sprzed dróg) po dziewięć parków każdej wielkości, potem włączenie dróg. Żaden park się nie rusza,
  a domy i drogi na nie nie wchodzą.
