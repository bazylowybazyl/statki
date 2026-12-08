---
paths:
  - "src/game/cityPlan/**"
  - "dema/plan-miasta.html"
  - "dema/plan-miasta.js"
  - "tests/cityPlan.test.mjs"
  - "tests/ksztalty.test.mjs"
  - "tests/zabudowaStrefy.test.mjs"
  - "tests/helpers/cityPlanCele.json"
---
# Plan miasta na planecie: strefy, drogi, kolej, korytarze powietrzne (moduł niewpięty)

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Stan i zasady w czasie teraźniejszym; historia i pomiary — do `docs/`.

## Stan (2026-12-03)

- PLAN miasta przyszłości jako DANE: czysty moduł `src/game/cityPlan/` (bez three, DOM, `Math.random`; przeglądarka
  i Node) + płaska mapa kontrolna `dema/plan-miasta.html` (Canvas 2D). Czyta go układ brył strony złożonej
  (`ukladMiasta(…, { plan })`, `dema/miasto-razem.html`) i warstwa gruntu (`grunt-miasta`); mapa planety
  (`src/3d/planetGen/planetGenCity.tsl.js`) jeszcze nie.
- Cel użytkownika: miasto jest sceną rozgrywki — ostrzał z orbity (baterie, osłony, bazy) → desant → RTS „w stylu
  Empire at War”, przejęcie kapitolu, bez rozbudowy bazy (reguła `planeta-z-bliska`, „Miasta na planecie”). Prośba
  o plan, dosłownie: „cala infrastruktura - drogi, skrzyzowania, rozmieszczenie(centrum, obrzeza), dzielnica
  fabryczna, autostrady, drogi "powietrzne" dla latajacych samochodow”.
- Decyzje użytkownika, które plan respektuje: miasto z OSIEDLI jak na ringu (plan nie przesuwa osiedli, oddaje im
  oczka „zabudowa”); każdy budynek z własnego ziarna; style frakcji (Terra Nova białe czyste, Mars czerwony
  cyberpunk, złomiarze ze złomu); wymiary z gotowych rzeczy — plan stoi na siatce układu brył, nie wprowadza nowej.
- Role stref w rozgrywce (przemysł = cel ostrzału, energetyka gasi dzielnice i osłony, kosmodrom = desant) to
  PROPOZYCJA sesji zlecającej, nie decyzja — plan daje pod nie dane (`energia`, działka kosmodromu), nic nie wymusza.

## Pliki

- `siatkaMiasta.js` — podstawa wspólna z `ukladMiasta`: obrys (64 promienie z harmonik ziarna), brzeg (cięciwa za
  najdalszym ku morzu celem), oczka 250 × 180 m obrócone o `rot`, bloki 3 × 3, pola celów, aleja monumentu, punkty
  i typy dzielnic, aleje między dzielnicami. Odtwarza KROK W KROK reguły `uklad.js` — zmiana tam = ta sama zmiana
  tutaj (test zgodności niżej). Jedyna różnica: rekord z `sea: null` (albo [0, 0]) to miasto BEZ morza
  (`brzeg.d` = null); `ukladMiasta` dziś zawsze stawia brzeg, a miasta `planetCities` zawsze mają morze.
  `osSiatki(O, szer)` — oś siatki z liniami między blokami o zmiennej szerokości; `siatkaMiasta(…, { linie })` —
  siatka gęsta (dzielnice z położeń siatki stałej, bez oddawania rzędów pod aleje, pas brzegu do drogi nabrzeżnej
  `ZAPAS_NABRZEZNEJ`).
- `geometria.js` — odcinki, łamane, objazd okręgów (`ominOkregi`: łuk po okręgu od wejścia do wyjścia; okręgi
  nachodzące na siebie łączy okrąg je obejmujący; łamana cała w okręgu → pusta), obcięcie półpłaszczyzną,
  prostokąt z zaokrąglonymi rogami w układzie siatki.
- `grafDrog.js` — `GrafDrog`: węzły, krawędzie z klasą, kratka indeksu, `wstawLamana(pts, klasa, { laczy })`
  (przecięcie z krawędzią e: `laczy(e)` → wspólny węzeł, inaczej przejazd bezkolizyjny w `przejazdy`), składowa
  spójna, `aGwiazdka` (koszt = długość / prędkość klasy × waga), `aGwiazdkaZakretami` (A* z karą za zakręt).
  `KLASY_DROG`: ulica 26 m 50 km/h, aleja 60 m,
  arteria 70 m, autostrada 90 m 130 km/h (estakada), dojazd 14 m.
- `planMiasta.js` — `planMiasta(miasto, cele, { rzeka })` i tabele (`STREFY`, `UZYCIA`, `STYLE_PLANU`,
  `POZIOMY_POWIETRZA`, `ZAKAZ_LOTOW`, `WEZEL_R`, `DZIALKI`).
- `zapytaniaPlanu.js` — `strefaW`, `uzycieW`, `dzielnicaW`, `dzialkaW`, `oczkoW`, `najblizszaDroga`,
  `trasa(plan, x0, y0, x1, y1, { klasy, waga })` → { punkty, dl, czas, krawedzie }; indeks w `WeakMap` (plan zostaje
  czystymi danymi, da się go serializować); `osiePlanu`, `srodekOczkaW`, `prostokatDzialki` — pozycje oczek ZAWSZE
  przez nie (na siatce gęstej `i · 250` jest błędem).
- `ksztalty.js` — kształty jako dane (drzewo JSON: prostokąt, koło, elipsa, wielokąt, wycinek pierścienia, pas,
  suma, część wspólna, różnica, odsunięcie) z funkcją odległości ze znakiem; obrys `naWielokaty` (marsz kwadratów
  z doprecyzowaniem, łuki z tolerancją, ostre naroża), `naTrojkaty`, `poleKsztaltu`, `obwodKsztaltu`,
  `prostokatWKsztalcie` (test zachowawczy ~0,05 m), `odcinkiKrawedzi`. Obrys w pamięci per OBIEKT kształtu
  (WeakMap, klucz tolerancji) — układ i grunt biorą ten sam obiekt (`reszta` strefy) i jedną pamięć.
- `wypelnienia.js` — WYPEŁNIENIA MIĘDZY BUDYNKAMI (trawnik, chodniki wokół elementów pierzei, place zabaw, place,
  ogrody, ścieżki, drzewa; parki planu i wyspy rond): `wypelnieniaMiasta(uklad, { katalog, ziarno, plan, kamera })` →
  nawierzchnie w kawałkach `Bufor` (rodzaje `trawnik`, `sciezka`, `plac_zabaw`, `plac_kamien` dopisane na końcu
  `RODZAJE`) i propy { rodzina, wariant, x, y, z, kat, skala, ziarno }. Wolna ziemia — raster i dwie mapy odległości
  (`edt` Felzenszwalba: do budynku `dB`, do brzegu obszaru `dO`); `parkiPlanu(plan)` — czworokąty oczek działek `park`
  jak płyty gruntu. Obraz, decyzje i pułapki: reguła `grunt-miasta`, „WYPEŁNIENIA MIĘDZY BUDYNKAMI”.
- `lasy.js` — LASY I GATUNKI DRZEW: katalog gatunków (`KATALOG_DRZEW`, `katalogDrzew(manifest)`), mapa pokrycia terenu
  `mapaLasow(plan)` (las / łąka / drzewostan / wiek), drzewa komórki `drzewaKomorki` z rangą hierarchiczną, gatunki drzew
  miejskich (`gatunekObszaru`, `drzewoGatunku`, `krzewyZagajnikow`) dla `wypelnieniaMiasta(…, { gatunki })`. Obraz,
  decyzje i pułapki: reguła `grunt-miasta`, „LASY I GATUNKI DRZEW”.
- `ronda.js` — `RONDO` (udział 0,3, odstęp 1,4 km, koło 80 m / elipsa 118 × 78 m pół na pół, zapas 160 m, pierścień
  klasy ulica, łuki co 15°), `wybierzRonda`, `wstawRondo`, `obrysRonda`.
- `strefyZabudowy.js` — `strefyZabudowy(plan)`: lista stref zabudowy w prawdziwych kształtach (pole niżej).
- `zabudowaStrefy.js` — `zabudujStrefe(strefa, { ziarno, katalog })`, `KATALOG_STREF` (kwartał 224 × 154 — siatka,
  wieże `ccg-wieza-01..05`), `ZABUDOWA` (przerwa 3 m, ostry narożnik 35°, do 4 rzędów).
- `planszaStref.js` — plansza kształtów dema: `strefyPlanszy`, `gruntPlanszy`, `kadrStrefy`.
- `giecieBudynkow.js` — GIĘCIE prostego modelu po łuku krzywizny κ (x = długość łuku wzdłuż frontu y = yF, y − yF =
  odsunięcie po normalnej, z bez zmian; κ > 0 — środek łuku po stronie budynku): `wygnijPunkt`, `wygnijKierunek`,
  `wygnijDoSwiata` (jak rekord instancji: środek prostego rzutu, obrót osi x), odwrotność `odegnijPunkt` /
  `odegnijZeSwiata` (świat → prosty model; zniszczenia: kursor, wysokość pod punktem), `ramaGiecia` (pochodna gięcia
  w punkcie: obrót κ·x, skala 1 − κ·(y − yF) wzdłuż frontu), `krzywiznaTrzechPunktow`, `lancuchRzutu`
  (rzut wygiętego jako czworokąty wypukłe); |κ| < `KAPPA_ZERO` liczy się jak ±KAPPA_ZERO. Ten sam wzór liczy materiał
  TSL budynków (`dema/budynki-miasta/ccg.js`, `giecie: true`) — zmiana wzoru = zmiana w obu miejscach (strażnik źródła
  w `tests/giecieBudynkow.test.mjs`).
- `zabudowaLukow.js` — ZABUDOWA ŁUKAMI jednej strefy: `zabudujStrefeLukami(strefa, { ziarno, pierzeje, wieze, kwartal })`,
  `liniaZabudowy(pierścień)`, `ZABUDOWA_LUKOW`. Kolejność: (0) kwartały siatki, jak `zabudujStrefe`; BRAMY — gdy obrys
  zewnętrzny to jeden bieg zamknięty BEZ NAROŻY (`gladki`: koło, elipsa), promieniste przejścia 18 m od środka (liczba:
  obwód / 420 m, 3–6) zajmują indeks; wielokąt z zaokrąglonymi narożami też daje jeden bieg zamknięty, ale bram nie dostaje; (1) LINIA ZABUDOWY: wierzchołek ze skrętem ≥ 22° to naroże — wypukłe ≤ 140° dostaje łuk zaokrąglenia
  r 28–42 m (styczne ≤ 45% sąsiednich boków), wklęsłe, ostrzejsze i STYKAJĄCE SIĘ z łukiem wklęsłym (krawędź o sumie
  skrętów < −0,15 rad: rondo, plac, koło węzła — łuki zaokrągleń zjadały krótki łuk ronda i front na rondo zostawał
  pusty) przerywa bieg; łuki kształtu idą gęsto; (2) ELEMENTY wzdłuż biegu: klasa z wag rzędu (`klasyRzedow`: rząd 0
  w 0,55 / n 0,25 / h 0,2, rząd 1 h / w, …) i haszu, długość od preferowanej z haszu w dół; PRÓBNIK — początek odcinka
  (5 m, głębokość min(najpłytszy element − 1 m, 6 m)) zajęty → krok bez kandydatów; gięcie z okręgu przez początek, środek i koniec
  odcinka linii; kolejność sprawdzeń od najtańszego: ściśnięcie tyłu ≥ 0,34 (wypukłe) / rozciągnięcie ≤ 2,3 (wklęsłe),
  odchyłka frontu od linii ≤ 1,2 m, kolizje łańcucha czworokątów (ogniwo 8 m, SAT 0,25 m, kratka indeksu 48 m), na końcu
  (tylko rząd 0) zawieranie z funkcji odległości kształtu — front wychodzi ze strefy ≤ 0,3 m, tył w każdej próbce, przód
  i środek co drugą (próbki co 4 m); przerwa 0,3 m, brak miejsca — krok 3 m; (3) rząd następny po obrysie odsuniętym
  o głębokość najgłębszego elementu POSTAWIONEGO w rzędzie (nie katalogu) + ulicę wewnętrzną `pas` 12 m (`odsuniecie`),
  do `rzedyMaks` 5 rzędów; (4) wieże na kratce w środku. Czas: 99 stref
  stolicy (rondo, plac, węzły) ~0,8 s narzutu na układ miasta w Node. Wynik: budynki jak `zabudujStrefe` + `luk` { kappa, yF, xMin, xMax } elementów giętych.
- `poziomyZabudowy.js` — POZIOMY ZABUDOWY (decyzja użytkownika 2026-12-06: „level 1 — niska, level 2 — średnia, level 3 —
  wysoka, level 4 — MEGA”): `POZIOMY_ZABUDOWY` (na poziom: wagi klas elementów w rzędach zabudowy łukami, klasy
  zapasowe — bez wyższych, wieże w środku od 3, pełne oczko: 1–2 kwartał z elementów, 3–4 kwartał wieżowy `lz`, budowle
  wielkie tylko 4; poziomy 1–2: ulica między rzędami 8 m i do 9 rzędów — bez wież w środku rzędy idą do środka strefy), `poziomMiejsca(dz, x, y, { centrum, rhoSrednia })` (maleje od środka: centrum i śródmieście 4,
  mieszkaniowa 3, obrzeża do `rhoSrednia` 2, skraj 1), `parametryPoziomu`, `szablonKwartalu(poziom, odmiana, pierzeje)`
  (zabudowa łukami prostokąta oczka 224 × 154 m, `ODMIANY_KWARTALU` = 6, z pamięci: blok obwodowy — dwa pierścienie
  kamienic z zaokrąglonymi narożnikami i element w środku, pokrycie oczka 66–68%). Klasy elementów: `n` 4–8 pięter,
  `w` 8–14 z trzonem z ekranami, `h` smukłe wieże 22–40 pięter, `m` megaramiona 95–140 pięter.
- Wejście jak w `ukladMiasta`: rekord `planetCities` (`radiusKm`, `sea`, `rot`, `seed`, `style`, `capital`,
  opcjonalnie `kind`) i `cityTargets([rekord], rKm)`. Wyjście w METRACH, x = wschód, y = północ, środek miasta = 0.

## Wynik planu (pola)

- `oczka` { N, W, uzycie, strefa, dzielnica, dzialka } — raster (2N + 1)² oczek, indeks `(i + N) · W + (j + N)`;
  `UZYCIA`: poza, zabudowa, cel, droga, dzialka, plac, woda, brzeg. Tylko „zabudowa” idzie pod osiedla układu brył.
  `STREFY`: poza, centrum, srodmiescie, osiedla, przemysl, energetyka, kosmodrom, port, obrzeza.
- `dzielnice` (te same id, typ i środek co w układzie brył + `strefa`), `strefy` (oczek, środek), `przemysl` (id
  dzielnic), `port` (odcinek brzegu), `plac` (środek, promień placu, drogi placu, centrum).
- `drogi` { wezly [{ id, x, y, typ: skrzyzowanie | swiatla | wezel | brama | wylot | punkt | koniec }], krawedzie
  [{ id, a, b, klasa, szer, dl, poziom, linia, most, teren }] } — graf spójny (składowa ze środkiem miasta).
- `obwodnica`, `arterie` [{ typ siatka | przekatna | os, punkty, wylot }], `wezly` (węzły wielopoziomowe: typ
  koniczyna / turbina / polkoniczyna, promień rzutu, `ramiona` [{ krawedz, klasa, kat }], działka), `wyloty`,
  `mosty` [{ typ most | wiadukt, … }], `rzeka`.
- `kolej` { h: 24, linie [{ nazwa M1 | M2 | M3 | T1, rodzaj, zamknieta, punkty, dl }], stacje [{ x, y, linie, typ
  zwykla | przesiadkowa | centralna, dzialka }] }.
- `powietrze` { poziomy, korytarze [{ poziom, h, szer, rola, punkty, zamknieta }], ladowiska [{ typ hub | kosmodrom |
  port | przemysl | stacja | dach, korytarz, dolot }], zakazane [{ cel, kind, x, y, r }] }.
- `dzialki` [{ id, rodzaj, strefa, i0, j0, ni, nj, x, y, obrot, dl, gl, oczek, dojazd, … }] — prostokąt oczek;
  rzut = ni · 250 − 26 × nj · 180 − 26 m (ulice brzegowe poza działką), długi bok wzdłuż u (`obrot` = `rot`).
  Kosmodrom ma `pady`, węzeł — `r` i `typWezla`, stacja — `stacja`.
- `energia` { elektrownia, podstacje [{ dzialka, zasila [dzielnice], cele [id celów] }] } — każda dzielnica z jednej
  podstacji (grupy ~4 dzielnic), cel z najbliższej.
- `cele` (jak w układzie + `dojazd` — węzeł grafu, `brama` — węzeł na skraju pola).
- `siatka.linie` { u, v: [[c, m]] } — szerokości linii między blokami (linia c między blokiem c i c + 1, oś
  w t = 3c + 1,5); działki `park` (z `nazwa`).
- `ronda` [{ x, y, typ: kolo | elipsa, a, b, obrot, pas }] — oś pierścienia, wyspa = elipsa (a − pas / 2) ×
  (b − pas / 2).
- `strefyZabudowy` [{ id: 'a,b', blok, ksztalt, reszta, regularna, dzielnica, strefa, siatka: { u, oczka, kwartal },
  ciete }] — `ksztalt` = teren bloku minus przeszkody (pasy dróg, wyspy rond, koła węzłów, pola celów, plac, rzeka,
  działki, morze, obrys), `reszta` = część strefy w komórkach oczek bez kwartału (null w strefie regularnej);
  `liczby.ronda`, `liczby.strefyZabudowy`, `liczby.strefyNieregularne`. Pole `strefy` zostaje podsumowaniem stref
  miasta (centrum, osiedla, port…).

## Zasady planu (rozstrzygnięcia sesji, nie decyzje użytkownika)

- ULICE to linie między BLOKAMI (co 750 m w u, 540 m w v), graf na rogach bloków. Ulice między oczkami w bloku
  należą do osiedla (kompleks przykrywa je podium) i nie są w grafie. W KOLE WĘZŁA wielopoziomowego (`WEZEL_R`) nie
  ma ulic ani alei w poziomie.
- SIATKA GĘSTA: szerokie drogi siatki leżą NA liniach między blokami, linia ma szerokość najszerszej drogi na niej
  (`SZER_LINII`: aleja 60, arteria 70, obwodnica 50 — pomost estakady 41,5 m), bloki się rozsuwają — oczka po obu
  stronach stoją przy chodniku. Plan liczy się w dwóch przebiegach (siatka stała → `szkieletSiatki`: linie arterii,
  boki obwodnicy, linie alei → siatka gęsta). Aleje między dzielnicami = krawędzie rogów na granicy dzielnic (klasa
  alei, gdy linia ma ≥ 60 m); przedłużenie alei — dalsze krawędzie tej samej linii do szerokiej drogi w zasięgu
  1,6 km. Drogi poza siatką (przekątne, łuki obwodnicy, droga placu, nabrzeżna, objazdy) zajmują oczka, których
  kwartał wchodzi na ich pas. Ziemia bloku przecięta drogą poza siatką, łukiem ronda, polem celu, rzeką albo placem
  to STREFA NIEREGULARNA: jej reszta (komórki oczek bez kwartału ∩ strefa w prawdziwym kształcie) zabudowuje się po
  krawędzi — `zabudujStrefe`: kwartały tylko w całości w strefie, narożniki, pierzeja po cięciwach łuku pod dowolnym
  kątem, rzędy w głąb, wieże w środku; bez wyjścia poza obrys i bez nakładania (przerwa 3 m); wynik strefy zależy
  tylko od niej i ziarna (zmiana jednej strefy nie przestawia innych — kierunek city buildera). Powód: rząd oczek oddany pod drogę 60–90 m zostawiał po bokach pasy trawy 60–95 m, a użytkownik chce
  miasta bez luk (reguła `grunt-miasta`, „Decyzje użytkownika”).
- CENTRUM: plac wokół kapitolu (miasto bez kapitolu — plac ratusza w środku) i droga placu (aleja) — z niej wychodzą
  ARTERIE: cztery wzdłuż siatki, przekątne wg stylu (neon 4, ziemski 2, monument 0; miasto do 12 km najwyżej 2),
  w monumencie oś od przodu kapitolu (aleja układu brył, 320 m). Arteria nie wchodzi w kąt < 40° od osi.
- OBWODNICA: prostokąt siatki z zaokrąglonymi rogami ~0,7 promienia obrysu (bok z najmniejszą liczbą pól celów
  w pobliżu), od morza obcięta przed nabrzeżem; łączy się z arteriami w WĘZŁACH, nad resztą — wiadukty.
  Za węzłem arteria przechodzi w AUTOSTRADĘ WYLOTOWĄ (bez skrzyżowań w poziomie) do obrysu i 900 m w teren
  (krawędzie `teren`, węzeł `wylot`). Arteria, która trafia w drogę nabrzeżną, kończy się na niej (bez wylotu).
- DROGA NABRZEŻNA (aleja) biegnie 174 m od brzegu (jezdnia z chodnikiem kończy się 4 m przed pasem nabrzeży);
  zabudowa do 4 m przed nią; ulice z rogów na lądzie dochodzą do niej łącznikami.
- PARKI: zieleń tylko w nazwanych parkach — park 2 × 1 i skwer 1 × 1 w każdej dzielnicy poza przemysłem, przy linii
  między blokami. Działki 1 × 1 (podstacja, stacja, skwer) tylko na oczkach przy linii między blokami; dojazd działki
  nie podpina się do środka węzła wielopoziomowego.
- RONDA: ~30% skrzyżowań alei / arterii z czterema ramionami w poziomie gruntu (bez autostrad i dojazdów, nie przy
  węzłach, celach i placu, co najmniej 1,4 km od siebie) — koło R 80 m albo elipsa 118 × 78 m wzdłuż siatki; pierścień
  ulicą (linia −6), wloty skrócone do elipsy, oczka pod pierścieniem idą na „droga”. Prośba użytkownika (2026-12-03):
  „programujemy nieregularne strefy, kola,elipsy oraz niestandardowe ksztalty” — strefa z kątem prostym i łukiem
  elipsy przy rondzie ma się zabudować.
- POLA CELÓW zostają tam, gdzie daje je `cityTargets`: drogi je omijają (zapas: połowa jezdni + 30 m), do każdego celu
  prowadzi dojazd z bramą na skraju pola. Działki i ulice nie wchodzą na pola.
- STREFY: z typu dzielnicy układu (śródmieście / osiedla / obrzeża), PRZEMYSŁ — dzielnice poza śródmieściem przy
  morzu (bez morza — z wiatrem z ziarna), ~7–13% dzielnic wg stylu, spójna grupa; PORT — pas 750 m od brzegu na
  odcinku najbliżej przemysłu; CENTRUM — do max(plac + 700 m, 0,1 R) od środka; KOSMODROM i ENERGETYKA — działki.
- DZIAŁKI (kolejność, każda tylko na oczkach „zabudowa”): węzły (koło rzutu), kosmodrom (3 × 2 bloki w stolicy,
  2 × 2 w mieście, mniejsze jako zapas; na zewnątrz, od strony lądu, przy autostradzie wylotowej), elektrownia (pełny
  blok na skraju przemysłu, przy morzu), przemysł i terminale portu (blok albo prostokąt 3 × 2 / 2 × 3 w bloku),
  obrzeża (odsalarnia / stacja wody, recykling przy przemyśle, farmy pod szkłem), podstacje, stacje kolei (oczko
  najbliżej stacji), zajezdnia (3 × 1 w przemyśle przy linii).
- KOLEJ magnetyczna jedzie ESTAKADĄ NAD szerokimi drogami (trasa A* z wagami: arteria 1, autostrada 1,15, aleja 1,3,
  ulica 6) — nad zabudową nie ma miejsca (podia 16 m, wieże do 675 m). M1: kosmodrom → centrum → port (albo
  przemysł); M2: w poprzek, między węzłami obwodnicy; M3: obwodowa nad obwodnicą (stolica albo od `kolejObwodowa`);
  T1: towarowa port → przemysł. Stacje co `stacjaCo` (neon 1,2 km, ziemski 1,4, monument 1,6; obwodowa × 1,4), wspólne
  przy przecięciach linii. Trasa: A* z karą za zakręt (`aGwiazdkaZakretami`, ~600 m arterii za 90°); M1 zaczyna się
  na węźle arterii / autostrady wylotowej najbliżej kosmodromu (do 2,5 km). Zajezdnia (3 × 1 oczko) leży w jednym
  bloku.
- KORYTARZE powietrzne: poziom 1 (90 m) nad alejami — między wieżami, poziom 2 (220 m) nad arteriami, poziom 3 (750 m,
  ponad wieżami do 675 m) — tranzyt z placu do kosmodromu, portu i przemysłu oraz obwodowy nad obwodnicą. Style:
  neon 1 + 2 + 3, ziemski 1 + 3 (arterie na 1), monument 2 + 3. Omijają strefy ZAKAZANE wokół celów (pole +
  bateria 700 m, osłona i baza 450 m, kapitol 150 m). Lądowiska łączą się dolotem z najbliższym korytarzem.
- RZEKA: miasto u ujścia (`kind: 'ujscie'`) dostaje kanał od brzegu w głąb lądu z ziarna (`opcje.rzeka` — łamana [km]
  podana przez wołającego zastępuje go); oczka „woda”, każda droga przez rzekę — most. Kanał z ziarna NIE jest rzeką
  z mapy spływu planety — przy wpięciu łamaną daje wypiek planety.

## Warstwa gruntu i układ brył czytają plan

- Grunt (`gruntMiasta(plan)`, reguła `grunt-miasta`) liczy z planu siatki gruntu i dróg; układ brył
  (`ukladMiasta(…, { plan })`, `dema/budynki-miasta/uklad.js`) w siatce gęstej odtwarza `siatkaMiasta(…, { linie })`
  krok w krok: oczko wolne ⇔ `plan.oczka.uzycie` = zabudowa, dzielnice z planu, działki dostają zabudowę zastępczą,
  strefy nieregularne (`plan.strefyZabudowy[].reszta`) — `zabudujStrefe` (kwartał `lz` tam, gdzie mieści się cały,
  wieże `ccg` przy `kliny`). Bez planu `ukladMiasta` daje wynik jak przed planem (bit w bit).
- Zmiana pól planu → testy `cityPlan`, `gruntMiasta`, `ukladPlan`, `gestoscMiasta`, `zabudowaStrefy`.
- Czego brakuje w klockach (zamówienie dla Blendera, stan 2026-12-06): pierzeja po łuku i zaokrąglone narożniki są —
  elementy GIĘTE `lz-pz-…` (zabudowa łukami, strefy przy rondach i plansza; reguła `grunt-miasta`); dalej brak: kliny
  w ostrych narożach (< 40°, dziś przerwa biegu i plac), mniejsze kwartały (112 × 154, 150 × 100 m), niskie bryły
  podwórkowe; strefy nieregularne z dala od rond nadal stoją na wieżach `ccg` (`zabudujStrefe`).
- Do zrobienia po stronie układu: strefa wybiera zestaw klocków (przemysł — hale i warsztaty, port — magazyny przy
  nabrzeżach, obrzeża — niska zabudowa), działki → bryły budowli szczególnych w `x, y, obrot`.

## Jak plan ma czytać mapa planety (propozycja, niezrobione)

- `planetGenCity.tsl.js`: CPU wypieka z planu mapę miasta (klasa drogi / użycie / strefa, ~20 m na teksel, jedna
  tekstura na miasto albo atlas) i `cityAt` próbkuje ją w układzie lokalnym [km] zamiast własnego wzoru ulic
  w obrysie; drogi wylotowe z `plan.wyloty` zamiast sześciu kątów z haszu; poza obrysem wzór pól bez zmian.

## Weryfikacja

- Testy: `node --test "tests/cityPlan.test.mjs"` — sześć miast (trzy style, z morzem i bez, stolice i miasta 5–11 km):
  powtarzalność (serializacja), graf spójny, dojazd do celów, działek i stref, działki bez kolizji z celami i sobą,
  drogi poza polami (autostrady z zapasem połowy jezdni), plan w obrysie (poza wylotami), węzły, kolej, korytarze poza
  strefami zakazanymi, zasilanie wszystkich dzielnic, zapytania (trasa z kosmodromu do każdego celu) oraz zgodność
  z `ukladMiasta` (R, obrys, brzeg, siatka, dzielnice, aleje) — gdy plik dema istnieje.
- CELE W TESTACH: żywe `cityTargets`, gdy `src/3d/planetGen/planetGenSiege.js` istnieje, inaczej nagrane
  `tests/helpers/cityPlanCele.json` (czyste pobranie repo bez pracy sesji miasta). `CITYPLAN_CELE=nagrane` wymusza
  nagranie, `CITYPLAN_CELE=zapisz` odświeża je z żywego modułu. Mapa dema ładuje moduł celów dynamicznie — bez niego
  rysuje plan bez celów.
- Mapa: `dema/plan-miasta.html?styl=neon|ziemski|monument&r=9&morze=1|0&kat=-37&rot=0.35&ziarno=417.3&stolica=1|0&rzeka=1|0`
  (`&zoom=3&x=600&y=0` — kadr startowy). Zrzuty bez Vite: serwer statyczny + `chrome --headless=new --screenshot`
  (Canvas 2D, bez WebGPU).
- Gęstość zabudowy: `node --test tests/gestoscMiasta.test.mjs`, bilans powierzchni z mapą:
  `node scripts/miasto/bilans-miasta.mjs` (reguła `grunt-miasta`, „Weryfikacja”).
- Kształty i strefy: `node --test tests/ksztalty.test.mjs` (prymitywy, działania, obrys, trójkąty, pole, test
  prostokąta), `node --test tests/zabudowaStrefy.test.mjs` (koło, elipsa, prostokąt z łukiem ronda, klin, L, wklęsły,
  wycinek pierścienia, prostokąt z otworem: w obrysie, bez nakładania, pokrycie ≥ 58%, front ≥ 68%, powtarzalność,
  niezależność stref; pełny blok = 9 kwartałów w środkach oczek; plansza); podgląd 2D bez przeglądarki:
  `node scripts/miasto/plansza-stref.mjs` (`.tmp/strefy/plansza.png`).

## Pułapki

- `ominOkregi` z okręgami nachodzącymi na siebie bez łączenia „odbijał” łamaną między nimi (korytarz między bazą
  a osłoną wchodził w obie strefy) — łączenie w okrąg obejmujący jest konieczne; łamana całkiem w okręgu wraca pusta,
  wołający ją pomija (ramię arterii, rzeka, obwodnica, droga nabrzeżna).
- Wierzchołek łamanej wstawianej bez łączenia (autostrada) nie może przyklejać się do cudzego węzła w pobliżu — byłby
  skrzyżowaniem w poziomie; `wstawLamana` tworzy dla wierzchołków nowe węzły (wyjątek: węzeł przecięcia dodany chwilę
  wcześniej).
- Droga nabrzeżna bez łączników z ulicami odpadała od grafu przy obcięciu do składowej spójnej.
- Pole planu `strefy` to podsumowanie stref miasta (czyta je mapa i test) — strefy zabudowy są w `strefyZabudowy`.
- `poleKsztaltu` z korektą łuków na kształcie o wielu składnikach (reszta strefy) liczy się minutami — pole reszt
  z `naWielokaty` (wzór pola wielokąta).
- Bieg zamknięty ≠ osiedle okrągłe: prostokąt (każdy wielokąt wypukły) z zaokrąglonymi narożami to też JEDEN bieg
  zamknięty linii zabudowy. Warunek bram bez sprawdzenia naroży dawał kwartałom z kamienic po trzy bramy 18 m —
  pierzeja rozpadała się na litery C / U (pokrycie oczka 43–49% zamiast 66–68%). Bramy tylko przy pierścieniu bez
  naroży (`gladki`).
- Odsunięcie następnego rzędu o najgłębszy element KATALOGU, nie rzędu: megaramię MEGA (48 m) odsuwało drugi pierścień
  kwartału z kamienic (23 m) tak daleko, że nic się już nie mieściło — liczy się najgłębszy element postawiony w rzędzie.
