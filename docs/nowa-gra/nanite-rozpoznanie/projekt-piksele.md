# Gdy czas zjadają piksele, nie trójkąty — projekt (2026-12-23)

[M] = zmierzone na karcie (raport głównej sesji `.tmp/ring21-geometria/raport.json`, 10:14–10:18, 2560×1440, MSAA 4×), [Z] = policzone w Node,
[K] = przeczytane w kodzie, [P] = przypuszczenie. Three: `node_modules/three/src`. Kod ringu z tego worktree (HEAD), nie z folderu głównego.

## 0. Najkrócej

1. W stoczni (R01, D01, KANAL, TUNEL) piksele to ok. 80% passa gry. W mieście 53–66%, reszta to wierzchołki.
2. Powód w stoczni: `R01` i `R01-Arc` rysują się w kolejności modelu, a leży tam jedna za drugą 10–14 warstw. W D01 najdroższy materiał liczy 23 mln pikseli,
   widocznych jest 3,8 mln. Odsiew zasłoniętych grup tego nie leczy, bo widoczne grupy zasłaniają się nawzajem.
3. ZALECAM przebieg głębi dla trzech siatek stoczni, według wzoru z okrętów. Działa z ringiem, nie rusza zakazanych plików.
   Spodziewany zysk: 0,4–0,9 ms w widokach stoczni, 0 w mieście.
4. NOWY TROP, być może większy: tło i planeta kosztują 0,65–0,8 ms w KAŻDYM widoku, a ring zakrywa 79–99% kadru. Głębia gruntu i korpusu narysowana przed
   tłem (ok. 100 tys. trójkątów) mogłaby oszczędzić do 0,5–0,8 ms. To górna granica, trzeba zmierzyć. Wymaga małej zmiany w `core3d.js`.
5. Zmiana kolejności siatek, przebieg głębi dla miasta i drobne trójkąty dają po kilka setnych ms. Nie zaczynać od nich.

## 1. Skąd liczby

`nakladanie.mjs` to programowy rasteryzator: prawdziwe siatki, kamery z gry, 4 próbki na piksel, kolejność rysowania three, odwrócone ściany odrzucone.
Obrazy kontrolne (`piksele/obraz-*.png`) zgadzają się ze zrzutami gry. Liczy „uruchomienia shadera”: 4 na każdy kafel 2×2 px, w którym coś przeszło test głębi.
Sprawdzian wobec karty: (pass gry − same wierzchołki) ÷ uruchomienia wychodzi prawie stałe.

| widok | uruchomień [mln] | ms na mln, pełna rozdz. [M] | ms na mln, połowa boku [M] |
|---|--:|--:|--:|
| ALEJA / CENTRUM / DZIELNICA / R01 | 8,7 / 10,4 / 11,7 / 16,3 | 0,059 / 0,055 / 0,061 / 0,061 | 0,067 / 0,064 / 0,065 / 0,064 |
| ULICE / D01 / KANAL / TUNEL | 13,8 / 25,8 / 26,1 / 16,6 | zakłócone | 0,058 / 0,064 / 0,054 / 0,064 |

UWAGA NA MEDIANY. Na karcie pracował drugi Chrome. Passy krótsze od ok. 1 ms są czyste, dłuższe bywają przerywane i mediana skacze do 3–16 ms
(ULICE: 2,8 / 7,3 / 15 ms). Dla ULICE, D01, KANAL i TUNEL podaję więc model, sprawdzony na czystym pomiarze w połowie boku. W pozostałych biorę dolne 10%.

| pass gry [ms] | ALEJA | CENTRUM | ULICE | DZIELNICA | R01 | D01 | KANAL | TUNEL |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| same wierzchołki [M] | 0,46 | 0,48 | 0,49 | 0,36 | 0,27 | 0,26 | 0,31 | 0,29 |
| dziś, wolna karta | 0,98 [M] | 1,05 [M] | ~1,24 | 1,07 [M] | 1,26 [M] | ~1,82 | ~1,68 | ~1,30 |
| drugi raz na gotowej głębi [M] | 0,71 | 0,90 | 1,02 | 0,82 | 0,60 | 0,67 | 0,76 | 0,67 |
| **najwięcej, ile odda nakładanie** | 0,27 | 0,15 | 0,22 | 0,25 | 0,66 | 1,15 | 0,92 | 0,63 |

Przy 5120×1440 wierzchołki zostają, a uruchomień jest [Z]: ALEJA 18,9 mln (na gotowej głębi 7,8), ULICE 26,0 (15,0), R01 25,8 (8,7), D01 41,2 (9,5), KANAL 46,9 (12,5).
W D01 i KANAL to ok. 2,3–2,6 ms samych pikseli.

## 2. Co kosztuje w pikselu

Próbki i działania policzone ze zbudowanego WGSL (`piksele-wgsl.mjs`, statycznie, razem z gałęziami). Koszt na karcie: dopasowanie do 52 pomiarów
(`piksele-bilans.mjs`, średni błąd 0,017 ms); drugi koniec zakresu to osobne dopasowanie do samego CENTRUM (błąd 0,002 ms).

| materiał | próbek 2D + 3D | pętle świateł | działań + funkcji | ms na mln uruchomień |
|---|---|---|---|--:|
| `materialStoczniTN` (R01, Arc, Tunel) | 12: cień 9, blacha 1, biura 2 (w gałęzi) | walka | 1446 + 161 | 0,05–0,06 |
| TN2 (domy) | 8 + 3: cień 5, atlas, plan, taras, odbicia | walka, latarnie | 1363 + 152 | 0,05–0,065 |
| duże budynki, taras (`ikony`) | 16 + 3: cień 10 | walka, latarnie | 1263 + 151 | 0,07–0,08 |
| grunt `nawierzchnia21` | 21 + 1: cień 10, panorama 6 + 2 | walka | 1363 + 169 | 0,045–0,065 |
| jezdnie | 11 + 3: cień 10 | walka | 1111 + 131 | 0,05–0,057 |
| przęsła i bramy | 3 | walka | 917 + 111 | za mało ich w kadrach |
| korpus i porty C | 0 | brak | 789 + 91 | 0,01–0,015 |
| bryły domów `sylwety21` | 0, światło w wierzchołku | brak | 95 + 5 | 0,02–0,05, niepewne |

- Korpus liczy prawie wyłącznie widoczność Słońca (`widocznoscSlonca3D`, 6 ciał) i światło kanału, a jest pięć razy tańszy. Cień planet nie jest więc winny.
- Światło odbite mierzono osobno: +0,06…0,15 ms na kadr (`PLAN-swiatlo-ringu`, etap 2).

ODRZUCANIE PIKSELI [K]. `Discard` razem z zapisem głębi mają: TN2-P, bryły-P, WSZYSTKIE duże budynki (`blok` w `metropolia21.js` zawsze bierze `ikonyP`), drzewa i tunel
szynowy. Pomiar mówi, że to dziś nie boli: założenie „te materiały liczą też zasłonięte piksele” pasuje do karty 2–3 razy gorzej niż „test działa wcześnie”.
Zostaje tylko to, że same późno zasłaniają innych.

## 3. Kolejność rysowania i nakładanie

[K] Three sortuje nieprzezroczyste po `renderOrder`, potem po głębokości środka kuli siatki, potem po numerze (`renderers/common/RenderList.js:12`; środek liczy
`Renderer.js: _projectObject`, ~2955). Partie miasta mają jeden środek, więc decyduje numer. W obrębie siatki idzie kolejność bufora albo modelu.
Dziś: korpus, porty, przęsła, zieleń, duże budynki i taras (0) → domy pełne, średnie, dalekie (0,1–0,3) → bryły (0,5) → jezdnie (0,9–1) → grunt (1,5) → listy „-P” (2+).
Wyjątek: w R01, D01, KANAL i TUNEL miejsce `R01`, `R01-Arc` i korpusu między sobą zależy od kamery.

Uruchomienia shadera [mln] przy 2560×1440 [Z]:

| | dziś | na gotowej głębi | żywych px dziś → na gotowej | główny winowajca |
|---|--:|--:|--:|---|
| ALEJA | 8,7 | 3,7 | 7,4 → 3,3 | korpus 2,0 → 0 (tani), duże budynki 2,0 → 0,3 |
| CENTRUM | 10,4 | 6,3 | 7,7 → 4,3 | korpus 1,8 → 0, duże budynki 3,0 → 1,9 |
| ULICE | 13,8 | 8,3 | 9,9 → 5,4 | korpus 2,7 → 0, duże 4,0 → 2,7, domy 3,3 → 2,5 |
| DZIELNICA | 11,7 | 6,6 | 8,2 → 4,2 | R01-Arc 4,4 → 1,3 |
| R01 | 16,3 | 4,9 | 14,4 → 3,8 | R01 15,2 → 4,2 |
| D01 | 25,8 | 5,5 | 23,8 → 4,3 | R01 24,7 → 4,7 |
| KANAL | 26,1 | 6,8 | 21,8 → 4,7 | R01-Arc 12,8 → 3,8, R01 7,1 → 1,3 |
| TUNEL | 16,6 | 5,5 | 13,7 → 3,9 | R01-Arc 9,2 → 3,2, R01 5,1 → 1,1 |

## 4. Przebieg głębi stoczni (zalecany pierwszy krok)

CZY WZÓR Z OKRĘTÓW DZIAŁA: tak. `glebiaKadluba.js` daje gotowe `materialGlebi(positionNode)` i `niezmiennaPozycja(m)`. Sprawdziłem 20 nieprzezroczystych materiałów ringu
(`piksele-invariant.mjs`): `@invariant` jest w obu programach, a wzór pozycji jest co do znaku ten sam [Z]. Łatka idzie z zewnątrz na gotowy materiał, więc zakazane
pliki zostają nietknięte. Musi iść przed rozgrzewką.

RÓŻNICE WOBEC OKRĘTÓW
- Materiał stoczni nie ma `Discard`, więc NIE wyłączamy mu zapisu głębi. Domyślny test to „nie dalej niż” (`materials/Material.js:209`), równe przechodzi.
  Nie trzeba kopii materiału bez zapisu ani drugiej budowy grafu. Dochodzi jeden lekki pipeline.
- `materialGlebi` ustawia `DoubleSide` na sztywno. Ring rysuje same przody. Trzeba nadpisać: `g.side = m.side`, inaczej tył otwartej bryły zapisze głębię tam,
  gdzie nic się potem nie narysuje, i zostanie dziura.
- `addPassDepthStamp` w nowej grze NIE zadziała: `_runScenePass` pomija znaczki przy wspólnej głębi (`core3d.js:2685`, `!sharedDepth`), czyli zawsze w perspektywie.
  Przebieg ma być zwykłą siatką w passie gry z ujemnym `renderOrder`, jak u okrętów (one mają −1000).

```js
// src/3d/ringStocznia/glebiaRingu.js — wołane raz w klockiStoczni3D.js: dodaj(), po dodaniu siatek, przed grupa.updateMatrixWorld (l. 402)
export function glebiaRingu(grupa, siatki, stan = { wlaczona: true, gotowa: false }) {
  const glebie = new Map(), pary = siatki.filter((m) => /:R01(:|$)/.test(m.name)).map((m) => {
    let g = glebie.get(m.material);                      // trzy siatki mają wspólny materiał
    if (!g) { niezmiennaPozycja(m.material); g = materialGlebi(m.material.positionNode); g.side = m.material.side; glebie.set(m.material, g); }
    const s = new Mesh(m.geometry, g); s.name = m.name + ':głębia'; s.renderOrder = -900; s.visible = false;
    s.matrixAutoUpdate = false; s.matrix = m.matrix; s.matrixWorld = m.matrixWorld;   // wspólne obiekty: żadna klatka się nie rozjedzie
    grupa.add(s); return { m, s };
  });
  // Krok co klatkę: przebieg istnieje dokładnie wtedy, gdy rysuje się oryginał (tunel bywa chowany w `przekroj`).
  return { stan, krok() { for (const { m, s } of pary) { s.visible = stan.wlaczona && stan.gotowa && m.visible; if (s.geometry !== m.geometry) s.geometry = m.geometry; } } };
}
```
Szkic nie był uruchamiany. `gotowa` dopiero po własnym wpisie `Core3D.warmup` (wzór: `obrazOkretow.js: _rozgrzejGlebie`).
Przełącznik zmienia tylko `visible` siatek przebiegu, więc A/B co klatkę nie tworzy pipeline'ów.

KOSZT. Wierzchołki trzech siatek drugi raz: 0,07 ms (R01 0,02, Arc 0,04, Tunel 0,005) [M]. Zapis głębi 24–46 mln pikseli: 0,05–0,2 ms [P]. Procesor: 3 rysunki, ok. 0,06 ms.

ZYSK NETTO [wyliczone]: D01 ok. −0,9 ms, KANAL −0,7…−0,8, R01 i TUNEL −0,4…−0,5, DZIELNICA ok. 0. Przy 5120×1440 w pikselach ok. dwa razy tyle. W mieście siatek stoczni
nie ma w kadrze: zostaje sam koszt wierzchołków, dlatego gasić przebieg, gdy kula siatki jest poza kadrem (`frustumCulled` jak w oryginale).

MSAA. Głębia jest osobna dla każdej z 4 próbek i oba rysunki rasteryzują się tak samo, więc na krawędziach wygrywają te same próbki. Przy remisie wygrywa rysowany później,
tak jak dziś. Obraz powinien być identyczny (u okrętów różnica najwyżej 1/255 [D: `PLYNNOSC-kadlubow`]).

### Połączenie z odsiewem na karcie
- Zasłaniaczem jest DOKŁADNIE ta sama lista grup, którą rysuje materiał. Oba rysunki dzielą jeden obiekt geometrii, czyli ten sam indeks i ten sam `geometry.indirect`
  (`WebGPUBackend.js:1631`). Wtedy przebieg nie może zapisać głębi czegoś, czego potem nie ma. Uproszczony zasłaniacz musiałby leżeć w środku bryły, więc go nie robić.
- Kolejność klatki: kernele (kadr + piramida z poprzedniej klatki) → przebieg głębi z listy → materiał z tej samej listy. Piramida bieżącej klatki wymagałaby przerwania
  passa MSAA. Nie na start.
- Odsiew sam nie wystarczy, bo nawet idealny (zostają tylko grupy z żywym pikselem) zostawia dużo [Z, uruchomień w mln]:

| | dziś | idealny odsiew | grupy od przodu, bez odsiewu | odsiew + grupy od przodu | przebieg głębi |
|---|--:|--:|--:|--:|--:|
| R01 | 16,3 | 14,5 | 8,9 | 8,6 | 5,1 |
| D01 | 25,8 | 13,6 | 14,3 | 11,5 | 5,6 |
| KANAL | 26,1 | 19,6 | 17,5 | 16,7 | 7,6 |
| TUNEL | 16,6 | 11,1 | 11,8 | 9,2 | 5,9 |

- Odsiew potrzebny jest przebiegowi po to, żeby nie płacić drugi raz za schowane trójkąty: w R01 żywy piksel ma 1124 z 7404 grup w kadrze, w D01 890 z 6261, w KANAL 4137 z 6646.
- Lista „od przodu” to rozwiązanie zapasowe, gdyby zapis głębi okazał się drogi. Wymaga sortowania kubełkowego w kernelu (stabilnego, inaczej remisy będą migotać).

Dla MIASTA przebiegu nie robić: piksele spadłyby o 0,05–0,11 ms, a same wierzchołki TN2 to 0,15–0,17 ms (modele bez indeksu). Po odsiewie do kadru można wrócić, zysk najwyżej kilka setnych.

## 5. Głębia ringu PRZED tłem i planetą (do sprawdzenia, być może największy zysk)

- [M] Pass `bg` (niebo) 0,28–0,33 ms, pass `ringPlanets` (planeta z chmurami, `planeta21/obraz.js:113`) 0,33–0,50 ms, w każdym widoku. Idą przed passem gry, więc liczą także to, co ring
  zaraz zakryje. W CENTRUM to 0,73 ms wobec 1,05 ms całego passa gry.
- [Z] Sam grunt z korpusem (20–117 tys. trójkątów w kadrze) zakrywa 61% kadru w ALEI, 78% w CENTRUM, 99% w ULICACH, 79% w DZIELNICY, 70–91% w stoczni. Z R01, Arc i Tunelem: 82–99% w stoczni.
- [K] Niebo planety testuje głębię (`dema/planeta-seamless/planeta.js:927`), a kamera jest jedna i głębia przechodzi między passami. Kosmos ma `depthTest = false`
  (`skySphere.tsl.js:103`), więc sam znaczek go nie przytnie. Trzeba włączyć test i dać mu głębię dali.
- Co zmienić: warunek w `core3d.js:2685`, żeby znaczek mógł zgłosić się do perspektywy (`stamp.wPerspektywie`). `getPassCamera(true)` zwraca wtedy tę samą kamerę perspektywy (l. 1902), a czyszczenie
  celu idzie już ze znaczkiem. Dawny znaczek skał ma zostać tylko dla kamery z góry. Scena znaczka ma własne macierze, właściciel je odświeża.
- Górna granica zysku to czas obu passów × zakryta część kadru: ALEJA 0,5, CENTRUM 0,57, ULICE 0,8, D01 0,76 ms. Prawdziwy będzie mniejszy: część `ringPlanets` to stały koszt i grunt planety
  w mniejszym celu [P]. Koszt znaczka: grunt i korpus 0,04 ms wierzchołków [M]. Znaczek zastępuje przebieg z § 4, nie dokłada się do niego.
- Warunek: znaczek rysuje tylko to, co pass gry na pewno narysuje. Schowany ring z żywym znaczkiem to czarna dziura w planecie.

## 6. Inne drogi

Pliki zakazane oznaczam (Z).

- KOLEJNOŚĆ SIATEK (`renderOrder`, da się z adaptera). Korpus po gruncie: usuwa 2–2,7 mln uruchomień, ale to najtańszy materiał, więc zysk do 0,02 ms. W KANAL kolejność bez przebiegu POGARSZA wynik
  (+0,2 ms), bo korpus zasłania dziś część R01. Duże budynki między domami: ALEJA −0,08 ms, reszta ±0,02. Nie warto bez przebiegu głębi.
- GAŁĘZIE W `materialStoczniTN.js` (plik wolny, obraz ten sam). Kilkanaście członów (oprawy, spaw, odbicia na pokładzie) mnoży się przez `strefa`, a poza nią leży 92% powierzchni R01-Arc i 98% Tunelu [Z]. Do `If(strefa > 0)`. Cień
  z 9 próbek (`przeslona`) i cień okrętu zawsze mnożą się przez `lam`, więc liczyć je przy `lam > 0`. Zmienne przypisać przed gałęzią (pułapka 29). Razem może 10–25% materiału: do 0,1 ms w KANAL dziś, ok. 0,04 ms po przebiegu [P].
- LISTA BEZ ODRZUCANIA DLA DUŻYCH BUDYNKÓW. Kernel może rozdzielić egzemplarze na pas progu i resztę, a reszta dostać `materialMetropolii` bez przenikania. Według § 2 zysk najwyżej kilka setnych. Dopiero gdyby
  powstawał przebieg głębi dla miasta.
- TAŃSZY WARIANT Z DALEKA. Cień gruntu i dużych budynków ma 10 kroków także daleko, domy i bryły 5. Duże budynki z daleka: −0,03…−0,06 ms, grunt podobnie [P]. Zmienia obraz
  i leży w `materialMetropolii.js` (Z) i `nawierzchnia21.js` (Z). Uzgodnić z sesją światła.
- DROBNE TRÓJKĄTY (kafle 2×2). Uruchomień na żywy piksel po przebiegu: 1,1 w ALEI, 1,3 w R01, 1,45 w KANAL, 1,5–1,6 w CENTRUM, ULICACH i DZIELNICY. Gdyby zniknęły wszystkie zbędne, byłoby to 0,11–0,16 ms w mieście
  i ok. 0,1 ms w KANAL. Grupy z poziomami wezmą z tego małą część: R01-Arc ok. 0,03 ms, a domów nie dotyczą (32 i 6 trójkątów). Przy dzisiejszych modelach etap 6 nie przyspieszy pikseli,
  jego sens to gęstsze modele i mniej migotania.

## 7. Tabela decyzji (2560×1440)

| droga | zysk | pliki | ryzyko dla obrazu | jak zmierzyć |
|---|---|---|---|---|
| 1. przebieg głębi stoczni | stocznia −0,4…−0,9 ms, miasto 0 (uzasadnienie § 4) | nowy `glebiaRingu.js`, 3 linie w `klockiStoczni3D.js` | małe: strona ściany, `@invariant`, zgodność `visible` | `visible` przebiegu na zmianę co klatkę; zrzuty tej samej klatki, różnica ≤ 1/255 |
| 2. głębia przed tłem i planetą | do −0,5…−0,8 ms wszędzie, realnie może połowa [P] | `core3d.js` (jeden warunek), `skySphere.tsl.js`, `glebiaRingu.js` | średnie: dziura po schowanym ringu, znacznik alfy przy smugach Słońca | najpierw sam pomiar: passy `bg` i `ringPlanets` przy ukrytym niebie i planecie |
| 3. grupy od przodu w liście z karty | R01 −0,35, D01 −0,5…−0,8, KANAL −0,4…−0,5, TUNEL −0,2…−0,4 | kernel grup | małe, sortowanie musi być stabilne | zamiast 1, nie obok: A/B na tej samej liście |
| 4. gałęzie w materiale stoczni | −0,04 po kroku 1, do −0,1 bez niego [P] | `materialStoczniTN.js` | brak, jeśli człony zerują się naprawdę | KANAL, TUNEL; porównanie WGSL i zrzutów |
| 5. kolejność siatek | ALEJA −0,08, reszta ±0,02, KANAL +0,2 | adapter | małe (remisy głębi) | nie robić |
| 6. przebieg głębi miasta | ±0 dziś, kilka setnych po odsiewie | adapter | jak 1 | po etapie 5 |
| 7. tańszy materiał z daleka | po 0,03–0,06 | (Z) | średnie: przeskok barwy | po sesji światła |
| 8. poziomy grup, drobne trójkąty | ok. 0,03 dla Arc | etap 6 | migotanie, znikanie detalu | połowa boku i pełny bok |

Kolejność: 1 → pomiar do 2 → 2 → odsiew do kadru na karcie (miasto, [M]: −0,16…−0,22 ms) → 4. Krok 3 tylko, gdy przebieg okaże się drogi.

## 8. Pomiar

- Reguła z narzędzia `ring21-geometria.mjs`: gdy „pełny” − „drugi raz” > 0,2 ms, przebieg głębi się opłaca. Dziś tak jest w czterech widokach stoczni.
- Dodać warianty: „głębia stoczni”, „bez nieba i planety”, „głębia przed tłem” (rysunek ringu samą głębią przed `bg`).
- Przy zajętej karcie brać dolne 10% i pomiar w połowie boku. Kontrola: piksele ÷ uruchomienia z tabeli § 1 ma dać 0,055–0,065 ms na mln.
- Testy w Node: WGSL obu programów ma `@invariant` i ten sam wzór pozycji (gotowe w `piksele-invariant.mjs`), strona ściany równa stronie oryginału, przebieg schowany razem z oryginałem (atrapa karty, wzór `tests/glebiaKadluba.test.mjs`).

## 9. Niesprawdzone

- Przebieg głębi ringu na prawdziwej karcie, czas zapisu samej głębi, zysk z § 5.
- Rasteryzator nie zna okrętu gracza, taboru, pieszych i prześwitów w listowiu. Widoki z postoju.
- `klockiStoczni3D.js` w folderze głównym MA dziś niezapisane zmiany innej sesji (7 linii w `przekroj`, tor szybkiego ruchu), choć zlecenie podaje go jako wolny.
  Z wpięciem w `dodaj()` nie kolidują, ale chowają miasto w tunelu, więc przebieg i znaczek muszą iść za `visible`.

Skrypty w `.tmp/odsiew/`: `nakladanie.mjs` (wyniki `nakladanie-*.txt`), `kalibracja.mjs`, `piksele-bilans.mjs`, `piksele-wgsl.mjs`, `piksele-invariant.mjs`, `piksele-strefa.mjs`, `zakrycie.mjs`.
