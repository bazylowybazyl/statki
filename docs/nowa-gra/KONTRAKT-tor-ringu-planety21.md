# Tor szybkiego ruchu na ringu Planety 21: wspólne wymiary części

> Kontrakt dla koncepcji, modeli z Blendera i kodu lotu (próba zlecona przez użytkownika 2026-12-22). Wymiary i styki są wspólne: zmiana wymaga zgody sesji prowadzącej. Liczby układu są propozycją sesji prowadzącej do oceny w grze. Ring i jego pułapki: reguła `ring-terra-nova-21`.

## Co widzi gracz

Koniec miasta A → w kanale czeka platforma magnetyczna, chwyta Atlasa i rozpędza go do 30 km/s → odkryty odcinek: planeta z prawej, kosmos z lewej, przęsła uciekają pod kadłubem, obok pędzą platformy z jachtami i liniowcami → na horyzoncie rośnie czoło megamiasta B → wlot w jasny tunel pod pokładem → hamowanie → rampa przez dno kanału, platforma puszcza okręt w centrum, między wieżami Korony. Całość ok. 70 s.

## Wymagania użytkownika (2026-12-22)

- Bez wyników zastępczych: „wolę modele wysokiej jakości”.
- Przyspieszacz magnetyczny i ruch: platformy trzymające statki mają pędzić po ringu, to przejazd „dla najbogatszych”. Gracz widzi przelatujące obok statki.
- Tunel oświetlony.
- Osiedla nie są cięte w połowie: ani krawędzią miasta, ani pasażem przerzuconym nad ich środkiem.
- Miasto to nie same bloki: lasy, parki, drzewa, góry, zieleń.
- Ekrany i hologramy propagandy są wbudowane w budowle, w długich ciągach, a nie dostawiane jako tablice. Czoło miasta i tunel mają na nie przygotowane powierzchnie. Obraz i mechanizm ciągu daje moduł `src/3d/propaganda/` (osobna sesja).
- Dworce, w których zbierają się szyny, są odłożone na później. Miejsce na nie zostaje wolne (niżej).

## Poprzeczka

Wynik docelowy, jakość AAA. Kolejność: koncepcja wybrana przez użytkownika → szara bryła obok koncepcji → detal → poziomy uproszczone → sprawdzenie w świetle gry. Element po elemencie, każdy oceniony przed następnym.

## Układ współrzędnych

Metry. Lokalnie +X kierunek lotu, +Y na zewnątrz (kosmos), −Y do planety, +Z góra, środek na osi kanału. Eksport jak `scripts/blender/r01-orbita.py` (skala 1:1000 w GLB). Oś ringu: promień 6025 km, przęsło 1891,958 m, kąt maleje w kierunku lotu. Krzywizna na przęśle to 7 cm, więc moduł jest prosty. Granice przęseł leżą na całkowitych wielokrotnościach długości przęsła.

## Układ wzdłuż ringu (kilometraż od R01)

| Miejsce | km | Uwagi |
|---|---|---|
| Koniec miasta A | 302,713 | granica przęsła 160, tuż przed pominiętą bramą G, taras zagięty w pełni, Korona zespołu 2 cała |
| Rozpęd | 302,7–452,7 | 10 s, 3 km/s² |
| Zejście osi lotu z 0 na −3600 | 302,7–362,7 | pierwsze 60 km |
| Czoło miasta B | 1623,300 | granica przęsła 858, dach tarasu ok. 8600 m |
| Tunel | 1623,3–1886,3 | na końcu hamowanie 30 → 2,5 km/s, ok. 89 km |
| Miejsce na przyszły dworzec | 1874,9–1886,3 | sześć przęseł, 991–997; na razie zwykły tunel |
| Rampa i wylot | 1886,3–1900,1 | oś lotu −3600 → 0, prędkość 2,5 → 0,5 km/s |
| Centrum B | 1900,1 | zespół nr 13 z Koroną po obu stronach |

Obie krawędzie wypadają między okrągłymi osiedlami planu miasta (pozycje w planie 7826 i 1419 m). Dawne krawędzie stały na granicy okresu planu, a tam trzy osiedla przechodzą przez szew i były cięte w połowie. Budynek, którego obrys przecina krawędź, znika w całości. Krawędź zabudowy domyka czoło miasta.

## Wybrana trasa (decyzja użytkownika 2026-12-22)

Słowa użytkownika po obejrzeniu czterech koncepcji: „wewnątrz struna i akwedukt podobają mi się najbardziej. najlepszy »trzymak« oraz szyny ma struna. akwedukt i struna mają fajne otoczenie. Struna pasuje najlepiej tam gdzie miasta nie ma, akwedukt i grzbiet przy mieście, akcelerator fabryczny.”

Z tego wynika jedna trasa z jednym układem jezdnym i zmiennym otoczeniem. Kilometry i kolejność odcinków dobrała sesja prowadząca:

| Odcinek | Przęsła | km | Czas | Otoczenie |
|---|---|---|---|---|
| Przedmieście miasta A | 160–239 | 302,7–452,2 | 10 s, cały rozpęd | Grzbiet: tarasy, ogrody pod szkłem, wieże |
| Pustka 1 | 239–398 | 452,2–753,0 | 10 s | Struna |
| Pas fabryczny | 398–509 | 753,0–963,0 | 7 s | Akcelerator: jarzma, miedź, rozdzielnie, zakłady |
| Pustka 2 | 509–747 | 963,0–1413,3 | 15 s | Struna |
| Podejście do miasta B | 747–858 | 1413,3–1623,3 | 7 s | Akwedukt: łuki, arkada, galerie |
| Tunel, pełna prędkość | 858–973 | 1623,3–1840,9 | 8 s | Struna: gładka muszla ze wstęgami światła |
| Tunel, hamowanie | 973–997 | 1840,9–1886,3 | 4 s | Akwedukt: nawa z oknami i studniami |
| Rampa | 997 i dalej | 1886,3–1900,1 | 9 s | Akwedukt |

- Szyny i platformy ze Struny na całej długości. Trzy klingi (główna i dwie boczne), szczeliny cewek, fala światła i płaszczki mają wszędzie ten sam przekrój i tę samą siatkę. Otoczenie nie ma własnych szyn ani platform.
- Otoczenie niesie klingi: każde ma własne wsporniki, które dochodzą do kling w tych samych punktach mocowania. Szczeliny wzdłuż toru zostają wolne.
- Na granicy odcinków stoi kotwica: potężna budowla, w której kończą się liny i cięciwa Struny, a zaczyna następne otoczenie. Otoczenia nie urywają się w pół formy.
- Cztery koncepcje wyjściowe zostają w `scripts/blender/tor21/koncepcje/` jako wzór. Trasa powstaje w `koncepcje/trasa/`.
- Szkło: gra ma przezroczyste szkło z odbiciami (reguła `szklo`). Dostają je dachy ogrodów Grzbietu, pasaż Akweduktu i wielkie okna studni w tunelu. Szyba to jeden arkusz bez grubości, z normalną na zewnątrz i z oświetlonym wnętrzem za sobą. Zwykłe okna zostają malowane.

### Powierzchnie na ekrany

Wymagania modułu `src/3d/propaganda/` (sesja propagandy, 2026-12-22). Dotyczą części siatki o nazwie „Ekran …” w tunelu, na arkadzie Akweduktu i na czole miasta.

- Jeden jednostronny arkusz bez grubości, normalna ku widzowi, cofnięty ok. 3 m za ramę. Bez cięcia na kafle: spoiny i raster diod robi materiał.
- U w metrach w stronę czytania (od lewej do prawej patrzącego), 0 w środku modułu, na łuku mierzone po łuku. V = 0 na dole i 1 na górze; w Blenderze wpisuje się 1 − v, bo eksport glTF odwraca V.
- Pas na hasła: długość co najmniej 15 wysokości, bez poziomych ram w środku; pionowe podziały są dozwolone. Wzór z kanału: 148 m wysokości, bez końca.
- Okno z panoramą: co najmniej 300 m wysokości i szerokość nie mniejsza od wysokości.

## Przyspieszacz i platformy

- Tor to silnik liniowy: szyny, cewki i zasilanie. Statek nie leci sam, trzyma go platforma lewitująca nad szynami.
- Po co uchwyty: przy 30 km/s na promieniu 6025 km siła odśrodkowa to ok. 15 g w stronę kosmosu (+Y). Bez platformy statek wyleciałby z ringu. Dlatego ciężka szyna oporowa i masywne konstrukcje stoją po stronie +Y, a strona planety (−Y) zostaje lekka i otwarta na widok.
- Działanie ma być widać: cewki rozświetlają się falą razem z przejazdem platformy, uchwyty obejmują kadłub, pod platformą świeci szczelina lewitacji.
- Platforma duża (Atlas, okręty): do 1900 × 900 m, pod kadłubem i po jego bokach, w całości w Z od −450 do +120 względem osi lotu. Nie zasłania rufy, dysz ani widoku z kamery gry.
- Platforma mała (jacht „Stella Nova” 437 × 175 × 112 m, liniowce, kurierzy): do 640 × 360 m.
- Wejście: w ostatnich dwóch przęsłach kanału miasta A platforma czeka na wysokości osi lotu, okręt wpływa od tyłu, uchwyty się zamykają. Wyjście: po rampie puszcza okręt i chowa się pod dno kanału.

## Pasy ruchu

| Pas | Oś Y | Kierunek | Ruch |
|---|---|---|---|
| Główny | 0 | z lotem | Atlas i okręty wojskowe |
| Wewnętrzny | −1550 (planeta) | z lotem | jachty i liniowce 24–27 km/s, kurierzy 33 km/s, odstęp średnio 15 km: gracz wyprzedza kogoś co ok. 5 s, a kurierzy wyprzedzają jego |
| Zewnętrzny | +1550 (kosmos) | pod prąd | 28 km/s, odstęp średnio 30 km: krótkie błyski świateł |

- Skrajnia pasa bocznego względem jego osi: |ΔY| ≤ 300, Z od −250 do +300. Osie wszystkich pasów na odkrytym odcinku i w tunelu mają Z = −3600.
- Pasy boczne biegną prosto pod miastami przez cały ring: wychodzą portalami z czoła miasta A i wchodzą portalami w czoło miasta B. Tylko pas główny schodzi z kanału i wspina się rampą.
- Druga para pasów (Y = ±2350) jest dozwolona. Konstrukcja toru mieści się w |Y| ≤ 2900.

### Pasy dołożone 2026-12-23 (rozjazdy)

Na odkrytym torze, między krawędziami miast (przęsła 160–857), od strony planety stoją trzy dodatkowe pasy. Prędkości zależą od miejsca (tabele w `src/game/tor21/ruch21.js`): przy miastach 9–25 km/s, w pustce więcej.

| Pas | Oś Y | Z osi | Kierunek | Ruch |
|---|---|---|---|---|
| Mały powrotny | −2200 | −3600 | pod prąd | sznury po 3–8 statków, w pustce 28 km/s |
| Wielki powrotny | −3550 | −3600 | pod prąd | Atlas, Aquila, pancernik, frachtowce, 9–24 km/s; tym pasem wraca gracz |
| Dolny szybki | −5150 | −5050 | z lotem | kurierzy i jachty, do 96 km/s |

- Skrajnia wielkiego pasa jest ta sama co głównego. Konstrukcja od planety mieści się w Y ≥ −5600 i nie wystaje ponad szyny wyżej niż czubki wręg.
- Pod miastami nowych pasów nie ma: kończą się w portalach przed czołami. Tunel pod miastem B (z od −4300 do −2750) i rampa bez zmian.
- Rozjazd na przęśle 800: prosto miasto B, w prawo obwód. Droga, przechył i zjazd do miasta A: `src/game/tor21/obwod21.js`.
- Łącznice dolnego pasa: przęsła 217, 452, 575 (środek dworca), ramię 22 przęsła, bok −9450, wysokość pasów. Droga: `src/game/tor21/lacznice21.js`. Dworzec: skrajnia
  |y| ≤ 300, z −250…+300 od osi szyny, do 45 tys. trójkątów; dźwigar do 5 tys.

## Skrajnia pasa głównego (musi zostać pusta)

- Atlas: 1698 × 594 × 376 m. Kamera leci ok. 3250 m za nim i do 650 m wyżej.
- Względem osi lotu: |Y| ≤ 1000, Z od −450 do +700, na całej długości toru, tunelu i rampy. Wjeżdżać w nią może tylko platforma.
- Kanał: ściany Y = ±1540, dno Z = −2700, pokład miasta −842, taras miasta od Y = −2160, Z = −419. Spód kadłuba pod kanałem −4350 (Y od −3100 do +7020), głębiej po stronie planety: −5540 od Y = −5000.
- Tunel mieści się między dnem kanału a spodem: wnętrze Z od −4050 do −2900, konstrukcja od −4300 do −2750. Szerokość do |Y| = 2900.

## Co widać przy 30 km/s

- Przęsło przelatuje w 60 ms, a droga z migawki 1/120 s to 250 m. Wszystko, co powtarza się wzdłuż toru częściej niż co 500 m, zlewa się w jednolity pas.
- Pęd niosą linie ciągłe (szyny, listwy, krawędzie), duże rzeczy co 1892 m albo rzadziej i mijane statki. Drobny detal jest na postój w kanale, hamowanie i rampę.
- Prześwity na planetę i kosmos biegną wzdłuż toru jako ciągłe szczeliny. Między gęstymi poprzeczkami w pędzie znikają i tor robi się pełnym dywanem.
- Gra musi rozmyć tor sama, zależnie od prędkości: uśrednienie barwy wzdłuż X w shaderze przęsła. Bez tego poprzeczki migoczą i pozornie się cofają.

## Światło w tunelu

Ściany, strop i sylwetkę okrętu czyta się na całej długości. Ciągłe linie światła wzdłuż biegu, mocne światło w studniach i przy rozjazdach, blask cewek biegnący z platformą. Ani jeden kadr nie jest czarny: średnia jasność obrazu z kamery gry co najmniej 0,16, a piksele prawie czarne (poniżej 0,03) zajmują mniej niż 30%.

## Krajobraz miasta

Stan z planu `assets/terra-nova/miasto-21.bin`: zieleń zajmuje 12% powierzchni i są to same małe skwery. Nie ma lasu, wody ani wzniesienia, bo `scripts/terra-nova-orbita.mjs` podaje planerowi płaski teren (`teren = () => 6`), choć `src/3d/haloRing/terraNova/plan.js` umie rzeki, jeziora, nabrzeża i rzeźbę.

- Cel: ok. jednej trzeciej powierzchni miasta to przyroda w dużych, czytelnych z kanału i z góry kawałkach, a zabudowa między nimi zagęszcza się w pionie. Bez rozrzedzania osiedli trawnikami: każdy kawałek ziemi jest czymś.
- Góry opierają się o ścianę tam, gdzie płaska część tarasu zagina się w górę (t od 8800 do 12570 m rozwinięcia), do ok. 3500 m nad płaską częścią. Rzeźbę liczymy w pionie (+Z), nie po normalnej: normalne łuku zbiegają się 2400 m nad gruntem. Las na stokach, skała i śnieg wyżej, miasto wspina się tarasami.
- U ich stóp dolina z rzeką i jeziorami wzdłuż ringu, lasy po obu brzegach. Kliny zieleni w poprzek pasa oddzielają dzielnice.
- W dzielnicach: szpalery, parki osiedlowe, ogrody na dachach i tarasach.
- Pasaże techniczne nad miastem (`pasmo21`) biegną obok arterii, nie nad środkami osiedli.

## Części

| Część | Rozmiar i styk | Trójkąty: blisko / średnio / daleko |
|---|---|---|
| Przęsło toru | 1892 m, powtarzalne, styk na X = ±946 z tym samym przekrojem; pas główny i dwa boczne, cewki, szyna oporowa | 60 tys. / 6 tys. / 300 |
| Przęsło wyróżnione | jak wyżej, co kilka przęseł: stacja zasilania albo wieżyczki obrony | 90 tys. / 8 tys. / 400 |
| Platforma duża | dla Atlasa, uchwyty otwarte i zamknięte | 120 tys. / 12 tys. / 1 tys. |
| Platforma mała | dla jachtów, w dziesiątkach egzemplarzy | 40 tys. / 4 tys. / 300 |
| Czoło miasta | cały przekrój: Y od −22100 do +11800, Z od −5540 do ok. 8690; portal główny i dwa boczne na Z = −3600; koniec miasta A to ten sam zestaw z wyjściem kanału | 400 tys. / 40 tys. / 4 tys. |
| Segment tunelu | 1892 m, powtarzalny; w wybranych segmentach studnia z widokiem na poziomy miasta | 40 tys. / 5 tys. / 300 |
| Rampa i wylot | 13,8 km; wycięcie w dnie kanału, rozjazd: pas główny w górę, boczne prosto | 250 tys. / 25 tys. / 2 tys. |

- Przy 30 km/s i 60 klatkach okręt pokonuje 500 m na klatkę. Rytm świateł rzadszy niż 1892 m albo linie ciągłe, inaczej światła migoczą i pozornie się cofają.
- Atrybuty: `position`, `normal`, `color` (RGB + kod materiału w alfie; słownik `typy` w `export()` z `scripts/blender/r01-warsztat.py`: 0 zwykły metal albo ceramika, 0,06 posadzka, 0,11 żółć przemysłowa, 0,17 mosiądz, 0,23 blacha perforowana, 0,35 szkło fasady z oknami, 0,47 szkło oranżerii, 0,61 ciepłe kabiny, 0,81 ciepła listwa, 0,85 oprawy, 0,89 godło i litery, 0,925 plazma, 1,0 cyjan; wszystko powyżej 0,55 świeci). Zajęte przez logikę ringu, nie używać: 0,28 (burty promów) i 0,70 (światła progu portalu). Bez własnych tekstur, jeden wspólny materiał TSL. Podział na części w manifeście montażu (`--montaz`).
- Styl: Terra Nova jak R01 i dworzec (kość, porcelana, tytan, mosiądz, ciepłe okna, cyjan i bursztyn w prowadzeniu ruchu). Palety i pomocniki: `scripts/blender/r01-*.py`.

## Podział pracy

Sesja prowadząca: układ, plan miasta z krajobrazem, lot po łuku, ruch platform, kamera, wpięcie, przełącznik F2. Modele: skrypty w `scripts/blender/tor21/<część>/`, wyniki robocze w `.tmp/blender/tor21/<część>/`. Sesje modelarskie nie zmieniają `src/`.

## Dwie planety i wpięcie w grę

Ten sam ring stoi od 2026-12-22 także nad Ziemią w układzie „Duże planety” i tam zaczyna się gra (reguła `duzy-uklad`). Tor ma działać na obu, więc kod liczy wszystko z numeru przęsła i promienia planety, nie z kilometrów tej tabeli.

| | Planeta 21 | Ziemia |
|---|---|---|
| Promień osi ringu | 6025 km | 6721 km |
| Długość przęsła | 1891,958 m | 1891,993 m |
| Krawędź A, przęsło 160 | km 302,713, w planie miasta 7826 m | km 302,719, w planie 7928 m |
| Krawędź B, przęsło 858 | km 1623,300, w planie 1419 m | km 1623,330, w planie 1962 m |
| Korona zespołu 13 (koniec rampy) | km 1900,118 | km 1899,587 |

- Krawędź B nad Ziemią wypada 540 m dalej w planie miasta, a Korona 530 m bliżej. Po zmianie planu (krajobraz) trzeba sprawdzić obie krawędzie na obu planetach, czy nie tną osiedli, a rampę zakończyć względem Korony, nie przęsła.
- W przerwie (przęsła 160–857) leży 34 bram tranzytowych G na obu planetach, najbliższe krawędziom to przęsła 161 i 853. Znikają razem z tablicami i światłami. Start gry i dolot do ringu prowadzą do bramy G0001 (przęsło −10), daleko od przerwy.
- Trasy podróży traktują ring jako pełny pierścień w płaszczyźnie gry (`ringZew` i `nadRingiem` w `src/okrety-szkielet/naped/trasa.js`): przez przerwę nie polecą. Na razie tak zostaje.
- Przerwa dotyka `orbita21.js`, `kadrRingu.js` i `src/gra/stocznia/modul.js`. W tym ostatnim są zmiany sesji od światła ringu, więc przed wejściem uzgodnić z nią.
