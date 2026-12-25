---
paths:
  - "src/game/dworzec21/**"
  - "src/3d/dworzec21/**"
  - "src/gra/dworzec/**"
  - "scripts/blender/dworzec21/**"
  - "scripts/dworzec21-gry.mjs"
  - "scripts/webgpu/dworzec-gra.mjs"
  - "assets/terra-nova/dworzec21/**"
  - "tests/dworzec21*.test.mjs"
---

# Dworce ringu Terra Novy

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Ring, montaż przęseł, światło: `ring-terra-nova-21`; tor szybkiego ruchu: `tor-ringu`;
> ekrany haseł: `propaganda`; szyby: `szklo`.

## Co ma gracz

- F2 → „Dworce na ringu” (`dworceRingu`, przeładowuje grę, domyślnie włączone). PRZEŁĄCZNIK TYMCZASOWY: czeka na ocenę wyglądu i kosztu przez
  użytkownika, potem dworce zostają na stałe, a wpis znika.
- Miejsca startu „Dworzec …” są na liście F2 „Ring Ziemi — miejsce startu” (nad Planetą 21: „lot wzdłuż ringu”); F9 powtarza wybrane.
- WZÓR WYGLĄDU wybrany przez użytkownika (2026-12-23): biała architektura z łukami, wieże zegarowe, pociągi w trzech kondygnacjach kanału, tarasy
  z ogrodami ku miastu. Słowa użytkownika, które obowiązują: „gdzie są szyny maglevov zbierajace sie w dworcu?”, „nie podoba mi sie ze budowle
  pomocnicze maja wszedzie mieszkania okna”. Dworzec nie ma mozaiki mieszkalnych okien; ekrany i tablice są w ścianach na całą szerokość.

## Miejsca (`src/game/dworzec21/miejsca21.js`)

| Id | Gdzie | Co |
|---|---|---|
| `TN-C` Terra Nova Centralna | przęsła 144–152, oba brzegi | główny dworzec miasta mieszkalnego, od kosmosu wielka hala, molo i płyta promów |
| `TN-P` Port R01 | −13…−6, brzeg miasta | naprzeciw bramy G0001 |
| `PN` Palma Nova | 991–998, brzeg miasta | miasto rozrywki, odmiana „rzeczy z morza”, nad nawą tunelu szybkiego toru |
| `TN-M1`, `PN-M1` | w tkance miasta, przy ekspresie i alei | dworzec miejski z halą ekspresu i kolejką alejową |

- Miejsce podaje się przęsłami, więc tabela działa nad Ziemią i nad Planetą 21, z torem szybkiego ruchu i bez. Nowe miejsce sprawdź testem `dworzec21Uklad`
  (bramy, porty, przerwa).
- Dworzec miejski stoi w powtórzeniu planu, w którym taras miasta jest płaski (`miejski`): na zawiniętym tarasie stałby na pionowej ścianie.
- PUNKTY NA MISJE przewozu pasażerów (samych misji nie ma): `punktDworca21(d, 'stanowisko:2' | 'wejscie:1' | 'peron:4' | 'hala' | 'zegar')`,
  `stanowiska21(d)`; w scenie `__gra.dworzec.punkt('TN-C', 'peron:4')`.
- Dworzec w ścianie ZASTĘPUJE przęsła: `zastepowane21` podaje adresy, klej odłącza je w montażu ringu. Dworzec miejski odłącza działki z
  `dzialki21.json` (domy z placu, dawny przystanek, siedem odcinków estakady). Po zmianie planu miasta: `HULLFALL_ZAPISZ=1 node --test tests/dworzec21Miejski.test.mjs`.

## Czas i ruch

- WSZYSTKO JEST FUNKCJĄ CZASU GRY (`fiz.czas`), bez stanu i losowania w biegu: `jazda21.js` (pociągi, zegar, odjazdy), `kolejka21.js` (kolejka), `bryly21.js`
  (statki przy molu), `tlum21.js` (ludzie). Nowa rzecz, która się rusza, liczy się tak samo: wtedy godzina na wieży, tablica i otwarte drzwi się zgadzają,
  pauza wszystko zatrzymuje, a F9 niczego nie rozstraja.
- Skład staje co `JAZDA.odstep` 104 s na każdym torze, postój 36 s, tory są przesunięte złotym podziałem. Krótszy odstęp zbliża odjeżdżający skład do
  następnego (test pilnuje 250 m luzu). Skład znika w przejeździe ostatniej wieży (tory ściany) i w bloku wylotowym hali (60 m za końcem).
- WIELKA HALA ma osiem torów na posadzce i dwa na estakadach pod sklepieniem (poziom 4). Użytkownik ocenił obrazy „Podoba mi się, fajne”, a wzór robi
  wrażenie pociągami na kilku poziomach, tłumem i ciepłym światłem: nie opróżniaj peronów ani nie wydłużaj odstępu składów.
- WZÓR TŁUMU jest w dwóch językach: `osoba21` (procesor, sylwetki przy oku) i `osobaTSL` w `ludzie.js` (karta). Zmieniaj oba razem. Czekający stoją w grupach przy
  drzwiach, spacerowicze idą trzema strumieniami, a pod każdą osobą do 420 m leży miękki cień (osobny rysunek z tym samym wzorem).
- BARWY POCIĄGU wzięte ze wzoru: biały płaszcz, ciemne pasy okien z listwą światła pod sufitem, granatowy pas, mosiężne linie. Skład z daleka ma je w `skladZDaleka`.
- BUDOWLE TECHNICZNE ringu (Nabrzeże, Taras, Wnęka) stoją na adresie swojego żebra i znikają razem z nim, więc w dworcu ich nie ma. Mieszczą się w swojej połówce
  przęsła, więc sąsiednie nie wchodzą w dworzec.
- Istniejący ekspres i szlak nad oranżeriami jeżdżą dalej swoim rozkładem przez dworce (wiadukt w `taras.py`, hala dworca miejskiego).

## Obraz (`src/3d/dworzec21/`)

- POSTACIE: pełny moduł przy oku (`PROGI_DWORCA.blisko`), uproszczony do 7,2 km, dalej cały dworzec jako jedna scalona siatka (do 340 km, bo żebra kanału
  zniknęły z montażu i bez niej byłaby tam dziura). Progi liczą się od piksela, w pasie ±1,5% (`PAS`) dwie postacie dzielą piksele szumem. Materiał z odrzucaniem dostają
  tylko listy „-P”.
- LISTY STAŁE powstają od nowa po 40 m ruchu oka albo 3° obrotu, z zapasem. Pociągi, statki i ludzie mają nowe miejsca co klatkę.
- MODUŁ ZZA ŚCIANY (tarasy widziane z dna kanału, ściana zza hali) schodzi na uproszczoną postać dużo bliżej (`zaPlecami`).
- CIEŃ SŁOŃCA (`cien.js`): mapa głębi jednego okresu (dwa pola, 1892 m) zawijana wzdłuż dworca, liczona na procesorze. Dwie warstwy: tarasy z rotundą i bez.
  Mapę ma tylko najbliższy dworzec; zmiana kierunku Słońca liczy ją od nowa porcjami. Cały dworzec z daleka ma widoczność Słońca w wierzchołkach.
- ŚWIATŁO przychodzi ze wspólnych wzorów ringu (`swiatloPortu`, `walka`), a łuna lamp i zacienienie są wypieczone w wierzchołkach (`scripts/dworzec21-gry.mjs`):
  zacienienie w dwóch zasięgach (kondygnacja i cień styku), wartości wyrównane na wspólnych narożnikach. `SALE` dokłada ciepłe światło sali tam, gdzie nie dochodzi Słońce
  (dworzec miejski).
- CIENKIE LINIE ŚWIATŁA (`linie.js`): świecące pasy węższe od 1,7 m (z daleka 14 m) eksport oddaje do osobnych siatek `linie0` i `linie2`. Wierzchołek
  poszerza je do piksela, a jasność spada o tyle samo. W zwykłej siatce rysowałyby się w kropki i migotały. Nowa listwa lampy trafia tam sama.
- DNO KANAŁU rysuje ring, nie dworzec (`dno.js`, miejsca: `src/game/dworzec21/dno21.js`): te same płyty z żeber `Pylon*`, ten sam materiał i ta sama zmiana postaci,
  więc droga nie zmienia barwy na granicy dworca. Nad rampą szybkiego toru i studniami nawy dna nie ma, bo tamtędy przelatuje okręt. Własna podłoga w module
  dworca zasłoniłaby ten otwór.
- OKNA ARKAD Z DALEKA (kod barwy 0,41): promień oka trafia w wymyśloną salę (posadzka z ludźmi, tylna ściana z witrynami i galerią, koło światła). Wysokości i
  rozstaw łuków są te same co w `sciana.wnetrze`: po zmianie modelu popraw oba. Kod 0 to kamień w blokach, 0,035 gładka powierzchnia bez spoin.
- KLOSZE, które „mają dziurę” na zrzucie, ucina bliska płaszczyzna kamery (ok. 10 m), nie błąd modelu. Oko w kadrach trzymaj dalej od lamp i ludzi.
- `smoothstep` z `material.js`, nie z TSL: progi dworca bywają odwrócone, a stałe krawędzie w złej kolejności to błąd budowy shadera na karcie.
- TABLICE (`tablice.js`): jedna plansza na kanwie, rysowana co 15 s czasu gry dla najbliższego dworca. Powierzchnie tablic są w siatkach `tablice`; numer toru
  wynika z miejsca na ścianie.
- NACHYLENIE członu kolejki jedzie w `dw2.x` przy warstwie `NACHYLENIE`: takie egzemplarze nie mają cienia z mapy.

## Modele (Blender, sam numpy)

```text
python scripts/blender/dworzec21/eksport.py [część …]      generatory → .tmp/dworzec21/surowe
node scripts/dworzec21-gry.mjs [część …]                   zacienienie, łuna, GLB → assets/terra-nova/dworzec21
python scripts/blender/dworzec21/miejski.py dane           perony, wejścia i zegary dworca miejskiego → miejski.json
python scripts/blender/dworzec21/miejski_gra.py            trasa kolejki → kolejka21.json
bash scripts/blender/dworzec21/render.sh kanal gra:-26000  obraz w scenie ringu (kolejka scen Blendera)
```

- STATKI PRZY MOLU (`bryly21.js: cumy21`, `statek21`): na przęsłach obok dworca stoją zakłady i warsztaty, więc przy końcach dworca wlot i odlot idą w stronę jego środka
  (`wjazd`, `odlot`), a kurier wznosi się 330 m ponad kil, zanim odleci. Nowe stanowisko sprawdza test „statki dworców nie przenikają budowli” (`kolizjeRinguPoprawki`).
- PO ZMIANIE CZĘŚCI puść `node scripts/kolizje21-miasto.mjs dworce`: okręt zderza się z polem wypieczonym z tych samych plików (reguła `kolizje-ringu`).
- Wymiary wspólne z grą: `src/game/dworzec21/wymiary.json`. Moduł ma 945,98 m (pół przęsła), y = g rośnie od osi kanału na zewnątrz. Na brzegu miasta gra
  obraca go o 180°, dlatego części końcowe mają wersję lustrzaną `-l`.
- Modele dworca miejskiego powstały w osiach planu miasta, a te z wysokością są lewoskrętne: `miejski_gra.py` odbija je w x i gnie wiadukt za osią alei.
- SKALA: peron 45 m, wagon 96 × 18,6 × 25 m, człowiek 1,75 m. Wyposażenie peronów (`meble`, `hala-meble`) to osobne części z krótkim zasięgiem.
- Drzewo to `drobne.drzewo` (miejsce i bryła zastępcza), w grze stoją obrazki gatunków z toru. Nowy styl = funkcje `czesci()` i `zegary()` w osobnym pliku.
- Tarcza zegara jest w modelu bez wskazówek; `ZEGARY` podaje punkt tuż PRZED jej taflą.

## Jak sprawdzić

- `node --test tests/dworzec21Uklad.test.mjs tests/dworzec21Miejski.test.mjs tests/dworzec21Klej.test.mjs tests/dworzec21Obraz.test.mjs`: miejsca, rozkład, tłum, budżet trójkątów, poziomy bez
  dziur, WGSL i zero pipeline'ów w biegu na atrapie karty.
- `node scripts/webgpu/dworzec-gra.mjs [--podejscia …] [--ab 1] [--lot 1] [--bez 1]`: gra, zrzuty, czas karty z dworcem i bez. `--sesja 600` trzyma jedną grę i bierze
  polecenia z pliku: przy długiej kolejce Chrome jedno wejście wystarcza na wiele kadrów.
- Szybki podgląd modelu bez Blendera: `scripts/blender/dworzec21/szkic.py`.
