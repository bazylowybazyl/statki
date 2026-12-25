---
paths:
  - "src/game/miastoB/**"
  - "src/3d/miastoB/**"
  - "src/gra/miastoB/**"
  - "scripts/blender/tor21/miasto-b/**"
  - "scripts/blender/tor21/koncepcje/miasto-rozrywki/**"
  - "assets/terra-nova/miasto-b/**"
  - "scripts/miasto-b-osiedla.mjs"
  - "scripts/miasto-b-bryly.mjs"
  - "scripts/miastoB-*.mjs"
  - "scripts/webgpu/miasto-b-podglad.mjs"
  - "dema/miasto-b.*"
  - "scripts/webgpu/miasto-b.mjs"
  - "tests/miastoB*.test.mjs"
  - "tests/helpers/miastoB.mjs"
---

# Miasto rozrywki „Palma Nova” na ringu Terra Novy

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Projekt (układ, wymiary, budżet): `docs/nowa-gra/KONTRAKT-miasto-rozrywki.md`,
> wygląd: `STYL-miasto-rozrywki.md`, umowa między plikami w grze: `KONTRAKT-miasto-rozrywki-w-grze.md`. Ring: `ring-terra-nova-21`, tor: `tor-ringu`.

## Co ma gracz

- F2 → „Miasto rozrywki” (`miastoRozrywki`, przeładowuje grę): Palma Nova (domyślnie) albo dawne miasto. TYMCZASOWY: czeka na ocenę użytkownika,
  potem miasto zostaje w ringu na stałe, a przełącznik i gałąź „dawne” znikają.
- Miejsca startu na liście „Podejście do ringu”: „Palma Nova: wyjazd z rampy” (`PALMA`, x = 0) i „Palma Nova: nad laguną” (`LAGUNA`).
- Okręt wlatuje w Zapadlisko i nad lagunę. Pole miasta trzyma go nad wodą i z dala od murów, jacht siada na wodzie.

## Osie i układ

- PLAN (x, g, h): x od Korony w kierunku lotu, g od kanału w głąb, h nad tarasem. Jest LEWOSKRĘTNY. RAMA MIASTA (X lot, Y kosmos, Z góra) jest
  prawoskrętna i w niej stoją siatki. Przeliczenia tylko przez `uklad.js` (`rama`, `zRamy`, `naRing`, `naPlan`) i `ramaB.js` w shaderze.
- Całe miasto przesuwa się tak, żeby ujście Zapadliska trafiło w połowę przęsła 1009: −86 m nad Planetą 21, +480 m nad Ziemią. Liczba
  „x” w kodzie to zawsze plan, nigdy łuk ringu.
- KRZYWIZNA: 30 m na końcach miasta. Egzemplarz stawia procesor (`uklad.rama`), długa siatka woła `zagnij` w `positionNode`.
- DANE powstają z projektu, nikt nie przepisuje liczb ręcznie: `python scripts/blender/tor21/miasto-b/uklad_gry.py` → `uklad.json`,
  `uklad-mapy.bin` (raster 20 m: brzeg, grunt, numer lustra). Po zmianie planera Terra Novy: `node scripts/miasto-b-osiedla.mjs`.
- WODA: `uklad.woda.poziom(x, g)` to jedyna odpowiedź na pytanie „czy tu jest woda i jak wysoko” (obraz, plusk, zderzenia).

## Wycięcia w ringu

- `orbita.miastoB` istnieje tylko z miastem i powstaje PRZED budową ringu (`stanMiasta.js: otworzMiasto`, woła je moduł stoczni). Bez niego
  ring jest bit w bit dawny: sprawdza to `node scripts/ring21-odcisk.mjs` (ma dać 0 różnic).
- NOWA PARTIA RINGU pyta tak samo jak o porty: `wPorcie21(o, luk, t, r)` (domy, ulice, auta; t ≤ 0 to pas pasażu przy kanale) i
  `montaz.obecny(adres)` (żebra, pasaż, ogrody). Oba wiedzą o mieście. Rzecz na dachu tarasu pyta tylko o przerwę toru: dach nad miastem zostaje.
- GRANICA (`granica.js`): dawne miasto znika tam, gdzie nowy grunt leży nad płytą tarasu. Raster ze znakiem w rozwinięciu tarasu, więc przecięty
  budynek znika w całości. Osiedle i pałac przy bulwarze (`osiedla.json`) zostają albo znikają całe (`zmiany`): osiedle na ścianie
  znika i zostawia nad wzgórzami goły skrawek płyty.
- PŁYTA TARASU (`nawierzchnia21.js`) nie ma płatów pod miastem do 177 sektorów od oka. Dalej wraca cała, dlatego klej chowa wtedy grupę miasta:
  zmieniaj oba progi razem.
- KADŁUB (`kadlubUjscia.js`): pół elipsa wycięta z gotowej siatki, więc działa z przerwą na tor i bez niej. Podkład stoi 14 m za murami i 8 m pod
  półkami: żaden model nie może liczyć na to, że go nie ma. Szczelinę między płytami kanału a wodą dna zamyka próg portu (`PROG_PORTU`).
- GRANICA MA BULWAR: `przytnijGrunt` (`morzeDane.js`) zostawia pas plaży i zieleni (`BULWAR_GRANICY`) między laguną a dawnym miastem, bo jego płyta i
  pałac wisiałyby nad wodą. Łódź, której tor tam wypada, nie powstaje (`zestawListy.js`). Skrawki dawnej płyty bez budynków porasta las (`skrawki.js`).
- PŁAT PŁYTY znika, gdy leży w mieście CAŁY (`calyWSrodku` dzieli go na ćwiartki): same rogi przepuszczały cypel pałacu.
- PASAŻ przy kanale: na przęsłach 1004–1006 zostaje jego przód do linii grobli, na 1011 odcinek w ramie bastionu (`pasazPrzyB.js`, te same modele
  przycięte płaszczyznami). Goła ściana podkładu w tym miejscu świeciła na niebiesko od lamp kanału, więc nie zastępuj nią pasażu.
- Żebra: od strony miasta znikają na przęsłach 1008–1010, na 1007 i 1011 to, które wchodzi w otwór, a z modelami bastionów oba. Zostaje po nich
  płyta dna (`PasDna`).

## Klej i części obrazu

- `src/gra/miastoB/modul.js` wczytuje części z listy `CZESCI` przez `import.meta.glob`, więc brak pliku nic nie psuje, a błąd jednej wyłącza tylko ją.
  Kształt części i wspólne uniformy `W`: umowa w grze. Część nie dodaje nic do sceny i nie rejestruje rozgrzewki.
- Warunek `import.meta.glob ? … : …` w przeglądarce jest zawsze fałszem (Vite podmienia tylko wywołanie). Zostaje `try`.
- Zasięg zwykłej części to 60 km od miasta, morza i gruntu bez granicy.
- NOC w grze nad tym miejscem nie zapada (ring stoi względem Słońca). Do oceny świateł: `__gra.miastoB.noc(true)`, zasłania Słońce ciemną kulą.

## Morze, plaże, marina

- GRUNT (`grunt.js`) to kafle z map 20 m i siatka stała (mury, lustra, skrawki). Plac Mariny Zero układa `marina.js` (mozaika, ogrody, baseny), jeden
  wzór dla barwy gruntu i drzew. Parasole: do 330–400 m od oka modele (`parasole.js`), dalej rysunek na piasku z tych samych losów.
- ATOLE: kępy palm dopisuje do kanału wzgórz `morzeTekstury.js: kepyAtoli` (raster zna tam sam piasek), shadery nic o atolach nie wiedzą.
- LOS Z VARYINGU: wierzchołek stawia go na stopniu (1/2048), fragment do niego zaokrągla. Interpolacja zmienia ostatni bit co piksel i okna „sypią kropkami”;
  samo zaokrąglenie we fragmencie zawodzi przy losie w połowie stopnia.
- OBRÓT WPISANY LICZBAMI: sinus licz z cosinusa. Przy ,82 i ,57 punkty 11 km od początku układu wracały 30 m obok.
- SIATKA BEZ INDEKSU rysuje najwyżej `position.count` wierzchołków. Rysunek z samego `vertexIndex` musi mieć `position` pełnej długości: drzewa gruntu
  były w grze niewidoczne, choć podgląd na procesorze je rysował.

## Pamięć strony

- V8 liczy tablice i obrazy, które three trzyma po wysyłce, a gra stoi tuż pod jego pułapem (dawne miasto też). Za progiem odśmieca bez przerwy:
  co kilkanaście klatek jedna trwa 12 ms zamiast 4. `modul.js: zwolnijKopie` oddaje kopie (`zwolnijPamiec.js`): część ma metodę `zwolnij(renderer)`
  → bajty, a wielkie siatki spoza miasta stoją na liście `NIERUCHOME`. Kto później czyta te tablice, dostaje pustą. Zwalnianie nie zależy od
  widoczności miasta: odśmiecanie szarpało też na zwykłym miejscu startu i w tunelu toru.
- Jeden bufor wierzchołków = jeden `InterleavedBuffer`. Drugi widok tej samej pamięci (bajty obok słów) to na karcie druga kopia.
- Sprawdzenie w sesji skryptu: `gc x s` (ma być 1–2 `MajorGC` na 3 s), `sterta x s`, `profil x s`, `migawka` i `scripts/webgpu/sterta-tablice.mjs`.

## Zestaw modeli (budowle, Koło, Zapadlisko, palma, podpory, łodzie)

- DROGA MODELU: `scripts/blender/tor21/miasto-b/<część>/zestaw.py` (czysty numpy) → `python …/miasto-b/eksport.py [część]` → `scripts/miastoB-gry.mjs`
  → `assets/terra-nova/miasto-b/miasto-b.json` i `<część>.bin`. Plików zestawu nie poprawia się ręcznie. Umowa z polami: `KONTRAKT-miasto-rozrywki-w-grze.md`, „Zestaw”.
- TRZY RYSUNKI na wszystko (`src/3d/miastoB/zestaw.js`): bryły, bryły w pasie progu, szkło. Wszystkie siatki leżą w jednym buforze, a każda para
  (model, poziom) to rekord `drawIndexedIndirect` z `firstInstance` = początek jego kawałka listy. Nowy model nie dokłada rysunku ani materiału.
- LISTY (`zestawListy.js`, czyste) przebudowują się co 45 m lotu, 3° obrotu albo 6 s ruchu statków, ok. 0,5 ms. Na postoju nic się nie liczy. Próg
  poziomu to odległość od KULI egzemplarza; ten sam wzór ma shader (`zanik`), więc zmieniaj `PAS` tylko razem. `JAKOSC.progi` przesuwa wszystkie progi naraz.
- MATERIAŁ (`zestawMaterial.js`) jest jeden, bez tekstur poza mapą cienia. Kody powierzchni w alfie jak na torze plus 0,50 / 0,52 / 0,88 / 0,475. Okna 0,35
  mają pokoje liczone wzorem: z bliska wnęki, dalej bloki 13,5 × 7 m, na końcu średnia. Strojenie dnia i nocy: `WYGLAD`.
- ZWROTY ŚCIAN: gra rysuje jedną stronę. Eksport dokłada tył pojedynczym arkuszom, a o bryle otwartej z natury część mówi `otwarte: True`. Ostrzeżenie „od tyłu” oznacza dziurę.
- DRZEWA MODELI (`zestawDrzewa.js`): miejsca niosą modele (`opis['drzewa']`), jeden rysunek, spis widocznych powstaje razem z listami. Grunt sadzi `drzewaMorza.js`.
- KĘPY: model z co najmniej 12 drzewami dostaje w poziomie 1 zielone bryły (`miastoB-gry.mjs: zKepami`), inaczej park znika z progiem drzew.
- ŁODZIE (`lodzie/zestaw.py`): tory płynących są rozłączne, regaty krążą szykiem wokół wspólnego środka, kotwice omijają tory i rzeczy innych części z ostatniego manifestu. Pilnuje tego test.
- PO EKSPORCIE puść `node scripts/miasto-b-bryly.mjs` (pole lotu czyta bryły z zestawu). Eksport podmienia pliki w całości, ale działająca gra trzyma stary zestaw do F5.
- CIEŃ SŁOŃCA miasta to jedna mapa 10 m na teksel (`cienMiastaB.js`), liczona na procesorze pod kurtyną z uproszczonych poziomów. Czyta ją każdy materiał
  miasta przez `cienMiasta(W)(p, n)` (dziewięć próbek, bez schodków na wodzie). Model z ruchem cienia nie rzuca. Po rozgrzewce mapa leży tylko na
  karcie i więcej się nie liczy.
- PODGLĄD BEZ KARTY: `node scripts/miastoB-podglad.mjs gra 1500 7500 --noc` (także `punkt`, `model`, `miara`). Piksele liczy prawdziwy WGSL przetłumaczony na JS,
  listy i poziomy daje kod gry; woda, grunt i kanał są umowne. Na karcie bez gry: `dema/miasto-b.html` i `node scripts/webgpu/miasto-b-podglad.mjs`.
- Test: `node --test tests/miastoBZestaw.test.mjs` (manifest, budżet, przejścia bez dziur, postój, cień, WGSL także policzony w JS, zero pipeline'ów w biegu).

## Lot (`src/game/miastoB/lot.js`, worker)

- Z KOLIZJAMI W RINGU (F2, domyślnie; reguła `kolizje-ringu`) z tego pola zostaje poduszka nad wodą: duży okręt wisi 60 m nad lustrem, jacht siada na nim.
  Mury Zapadliska, półki, grunt i budowle są twarde (`bryly21/rozrywka21.js`), uderzenie gniecie kadłub, a AI i pociski je znają. Po zmianie zestawu puść też
  `node scripts/kolizje21-miasto.mjs rozrywka`. Punkty niżej o murach, gruncie i budowlach dotyczą wyłączonych kolizji.
- Pole ogranicza prędkość ZBLIŻANIA do wody, gruntu, półek i murów: dozwolona maleje jak √(2 · a · odstęp), więc okręt hamuje, a nie uderza.
  Prześwity i hamowania: `LOT_B`. Krok kosztuje ok. 20 µs. Na platformie toru i w skoku pole nie działa.
- BUDOWLE zna z pola odległości `bryly.bin` (oczko 64 m, bryły poziomu 2, bez rzeczy ruchomych i drobnych), a kadłub to rząd kul. Atlas mieści
  się w obręczy Koła, przez nią nie przelatuje. Po każdej zmianie zestawu: `node scripts/miasto-b-bryly.mjs`; stare pole gra wypisuje w konsoli.
- Przy mieście nie działa granica ±1000 m od płaszczyzny startu (dno Zapadliska leży na z −2570).
- Kamera w Zapadlisku idzie za rufą (`src/gra/miastoB/kadr.js`): widok z góry zasłaniałby pokład ringu. Ramię kończy się przed murem za okrętem,
  bo mury mają tylko lico od środka.
- CZEGO NIE MA: składy kolejki, gondole, łodzie i belka toru nie zatrzymują okrętu.

## Jak sprawdzić

- `node --test tests/miastoBUklad.test.mjs tests/miastoBWyciecia.test.mjs tests/miastoBLot.test.mjs tests/miastoBKlej.test.mjs`.
- `node scripts/webgpu/miasto-b.mjs` — prawdziwa gra: osiem miejsc przelotu i ujęcia z projektu, dzień i noc, czas karty i procesora, pipeline'y,
  `--lot 30`, `--zejscie 1`, `--bez <część>`, `--wersje palma,dawne`, `--sesja 1` (poprawka w kodzie → `przeladuj` → nowe kadry w tym samym Chrome;
  `punkt nazwa x,g,h x,g,h` daje dowolny kadr). Sesja z dwiema wersjami czeka na `koniec` w KAŻDEJ i do tego czasu trzyma kolejkę Chrome.
  Skrypt najpierw przechodzi moduły przez Vite: przy zimnym cache strona dostaje dwa egzemplarze three i nie wstaje
  („Cannot read properties of null (reading 'If')”). Sam ten krok: `--graf 1`.
- Trójkąty z licznika three są zawyżone o cały bufor zestawu (rysunki pośrednie). Prawdziwe liczby podają części (`stan().czesci`).
- Koszt (2026-12-24, 1920 × 1080): karta 1,5–1,9 ms w kanale wobec 1,45–1,5 z dawnym miastem, procesor w obu 2,6–3,2 ms, miasto 0,5–2,6 mln trójkątów
  (nad Zapadliskiem 2,2 ms i 4,6 mln), rysunki 150–180 wobec 165–175. Lot 30 s: mediana 4,15 ms, p99 5,8 ms, 0 pipeline'ów w klatce.
