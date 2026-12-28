---
paths:
  - "src/data/pierscienie.js"
  - "src/game/pierscienie/**"
  - "src/3d/pierscienie/**"
  - "src/gra/pierscienie/**"
  - "src/okrety-szkielet/pierscienie/**"
  - "src/okrety-szkielet/naped/dysk.js"
  - "tests/pierscienie*.test.mjs"
  - "scripts/webgpu/pierscienie-gra.mjs"
---

# Pierścienie planet (nowa gra, duży układ): dysk, bryły lodu, cienie, zderzenia, trasy

> Reguła obszaru. Układ i tabela ciał: `duzy-uklad`; mapa i pasy Saturna: `planety`; bank skał: `pas-asteroid`. Pomiary, stan
> i historia: `docs/nowa-gra/SATURN-2026-12-23.md`.

## Stan i zasady

- Decyzja użytkownika (2026-10-09): pierścienie przecinają płaszczyznę gry, pod kątem, z asteroidami. DO ZATWIERDZENIA przez
  użytkownika: warstwa brył gruba na 3 km (naprawdę ok. 10 m) i nachylenie Saturna 26,7° jak w rzeczywistości.
- JEDNO ŹRÓDŁO: wiersz planety w `src/data/pierscienie.js` → `profil.js` (tablica promień → krycie, udział brył, barwa; z ziarna)
  → dysk, bryły, cień na kuli i zderzenia. Przerwa widoczna z daleka jest pusta także z bliska. Nie dopisuj struktury pasm
  w shaderze ani w obrazie brył. SKUPISKA mniejsze niż próbka profilu liczy jeden szum (`szum.js`): karta dostaje go jako teksturę,
  a generator brył czyta tym samym wzorem, więc kępa widoczna na dysku jest po zbliżeniu tą samą kępą brył. Zmiana skali, siły albo
  smugi — w obu miejscach naraz (`KAFLE`, `SMUGA`, `SILA`). Skala, której kafel ma na ekranie kilkanaście pikseli, musi gasnąć
  do średniej (`naEkranie`), inaczej powtórzenia układają się w kratkę albo żebra.
- OŚ: `pierscienieSwiata` (`uklad.js`) daje środek, bazę (e1, e2, n) i kierunek Słońca w osiach SCENY. n to biegun planety: kula
  (`planetaZPierscieniami.js`) obraca się wokół n, bo pierścienie leżą w równiku. `duzyUklad.js` wpisuje wynik w `p.pierscienie`,
  resztę modułów obchodzi tylko to pole. Dawny układ i dema mają stary płaski dysk.
- ŚWIATŁO DYSKU (`dysk.tsl.js`) to rozpraszanie w cienkiej warstwie: strona oświetlona, ciemna, przezroczystość i ostry kąt wychodzą
  z jednego wzoru. Kilka plastrów daje co do wzoru ten sam obraz co jeden dysk, więc liczbę plastrów i grubość wolno zmieniać
  z odległością. Zmiana wzoru, która zależy od głębokości plastra inaczej niż przez całkę, robi skok jasności przy zbliżaniu.
- ZBLIŻANIE: poniżej 17 km nad warstwą dysk ustępuje bryłom (`DYSK_TUNE.otwarcie`, `blisko`, `mgla`), bryła rośnie od zera przy końcu
  zasięgu swojej klasy. Każdy plaster ma przy warstwie własne ziarno z prześwitami i ciemnieje w głąb; bez tego dysk czyta się jak
  grunt (uwaga obu krytyków). Plaster na wysokości oka gaśnie, inaczej rysuje poziomą linię przez kadr.
- LÓD, NIE SKAŁA (`MaterialLodu`): kratery są wypieczone w kształtach banku, więc materiał czyta rzeźbę z dalszej mipmapy (`GLADKOSC`),
  a rodziny kraterowane nie są losowane. Krawędź pod Słońce prześwieca. W środku dysku plastry mają dziurę pod okiem (`BLISKI_BRZEG`).
- SZUM (`szum.js`) jest sumą fal o losowym kierunku. Szum z siatki komórek ma stały odstęp plam i pod ostrym kątem układał się w żebra.
- BRYŁY (`bryly.js`): komórka (klasa, i, j) z ziarna daje zawsze te same bryły, więc strona i worker nie przesyłają list. Stoją
  względem planety. Klasy podobne do siebie w skali: nowa klasa = wiersz `KLASY`. Obraz (`bryly3D.js`) bierze bank, materiał i koszyki
  LOD pasa asteroid (`LodBuckets`), z własnym `createRockShared`. Nie wołaj `bank.dispose()`.
- KOLEJNOŚĆ w passie gry (`kolejnosc.js`): dysk za planetą (−6), powłoka atmosfery (−5), dysk przed planetą (−4), potem reszta
  przezroczystych. Zasłanianie dysku przez planetę liczy shader, bo krok głębi przy planecie to kilometry.
  Obie połówki leżą dlatego 6 kroków głębi bliżej oka (`ODSUNIECIE_DYSKU`), inaczej z daleka kula przebija przez przednią część
  ciemnymi kropkami. Przesunięcie musi być to samo w obu: `polygonOffset` nie wchodzi do klucza pipeline'u three, a połówki mają jeden shader.
- DUŻE LICZBY: `d` w shaderze to punkt względem rzutu oka na dysk, promień = r0 z CPU + przyrost. Szum: rzut oka modulo
  `OKRES_SZUMU`. Bryły i odłamki mają początek w oku z ostatniej przebudowy.
- CIEŃ NA KULI: rodzaj grafu z hakiem `surface` → `sunVis` (gasi też mgiełkę) i `emit` (blask pierścieni w nocy).
  Rodzaje `saturn`, `surface` i reszta mają kod bez zmian.

## Rdzeń (`src/okrety-szkielet/pierscienie/`)

- Rozkaz `pierscienie(lista)` (`F.pierscienie.ustaw`, x i y w układzie fizyki); bez niego `sc.pierscienie` = null i nic się nie liczy.
  Pliki wspólne rdzenia mają tylko pojedyncze wywołania, logika zostaje w tym katalogu.
- Duża bryła (klasy 0–1) to nieruchoma kula dla węzłów szkieletu (`_collideTerrain`), mała (2–3) uderza jak pocisk i zawsze pęka,
  tarcza ją zatrzymuje. Najmniejsza klasa jest tylko obrazem. Pytanie o bryły obejmuje obrys razem z polem tarczy.
- Pociski, rakiety i wiązki zatrzymuje pierwsza bryła na torze (`odcinek`, jedno wywołanie w `walka._zderzenie`); wytrzymałość ~ r².
- Zdarzenia `{ nr, ip, k, i, j, m, x, y, z, cx, cy, cz, r, n, predkosc, rodzaj }` są numerowane; lustro trzyma tylko ostatni krok,
  więc czytaj je w `poKrokuFizyki`. F9 przywraca wszystkie bryły.
- Gracz lata tu na dowolnej wysokości, jak wszędzie (reguła `poziom-walki`).
- TRASY (`naped/dysk.js`): podróż do każdego olbrzyma kończy się tuż nad jego strefą lotu, w dzień (`punktNadChmurami`, osie i Słońce w `dzien`
  z `kule.js`), a z pierścieniami na półkuli po oświetlonej stronie dysku. Wiersz pierścieni nic o tym nie mówi. Gęste pierścienie mają osobny cel „Pierścienie Saturna”, 600 km nad dyskiem przy 2,2 promienia. Żaden punkt trasy nie leży
  w warstwie, trasa obok omija cały dysk, skok kursem i ręczny hipercruise wychodzą przed bryłami.
- AI brył nie widzi: okręty NPC lecą przez pierścień na wprost i zderzają się z nimi.

## Wiersz planety (Uran, Neptun)

- `promienKm` (prawdziwy promień równikowy; wszystkie promienie w km prawdziwej planety), `od`, `dokad` (zakres profilu z zapasem
  na najdalszy pierścień), `nachylenie` (oś do orbity: Uran 97,8, Neptun 28,3), `poraRoku` (odchylenie osi od Słońca, 0 — Słońce
  najwyżej nad dyskiem, 90 — równonoc, dysk ciemny), `grubosc` [m], `ziarno`, `przodem` (0 lód … 1 pył).
- `strefy`: szerokie pasy `{ nazwa, od, dokad, tau: [początek, koniec], barwa (albedo liniowe), zmiennosc, bryly (0 — sam pył) }`.
  Wąski pierścień dostaje bryły tylko wtedy, gdy strefa pod nim ma `bryly` większe od zera. Przy samych zerach `odBryl` jest nieskończone
  i napęd nie wychodzi przed nimi z hipercruise'u (Uran: ślad 0,01 w strefach `pyl` i `epsilon`).
  `pasma`: wąskie pierścienie `[środek, szerokość, tau]` (barwa ze strefy pod spodem, więc wąski pierścień w pustce potrzebuje
  bardzo rzadkiej strefy o swojej barwie). `przerwy`: `[środek, szerokość]`. `fale`: fale gęstości od księżyców.
- Planeta z wierszem w `osiePlanet.js` (Uran, Neptun) bierze stamtąd `nachylenie` i `poraRoku` (`...os(id)`): kula i dysk mają jedną oś.
- URAN: szerokości i jasność są powiększone (naprawdę 2–10 km i albedo 0,04), półosie prawdziwe, epsilon 51 149 km = 2,001 R.
- LODOWE OLBRZYMY mają hak cienia na stałe w grafie `'lodowy'`: uniformy wpisuje `wpiszCienPierscieni`, bez pierścieni siła cienia to 0.
  Blasku pierścieni w nocy (`emit`) nie biorą, bo ich pierścienie są rzadkie i ciemne.
- NEPTUN: Galle, Le Verrier i Adams, szerokości i jasność powiększone jak u Urana. `luki` + `lukiPas` (łuki Adamsa) czyta dysk: tekstura
  wzdłuż obwodu (`teksturaLukow`) mnoży tau w wąskim pasie promieni. Bez łuków siła w uniformie to 0. Cień na kuli łuków nie zna.
- `pyl: true` (Neptun): pierścienie z samego pyłu. Nie mają brył ani zderzeń, a trasy ich nie widzą (`kuleFizyki` nie daje pola `dysk`),
  więc TRAVEL TO kończy się przy chmurach, a nie nad dyskiem.
- Pierścień węższy niż próbka profilu (zakres / 8192) znika: dobierz `od` i `dokad` ciasno albo podnieś `PROBKI`.
- Planeta z żywą atmosferą: własny rodzaj przez `rodzajZCieniem(nazwa, klucze, barwa)` w `planetaZPierscieniami.js`; sama mapa bierze
  `mapaPierscienie` bez dopisywania.
- Czysty wiersz wystarczy: dysk, bryły, cienie, zderzenia i trasy włączają się same przez `pierscienieSwiata`.

## Sprawdzenie

- `node --test tests/pierscienieTSL.test.mjs tests/pierscienieRdzen.test.mjs`.
- Gra: `node scripts/webgpu/pierscienie-gra.mjs [--sceny start,daleko,blisko,przejscie,przelot,przerwa,migot,pomiar] [--kadry b4,b6]`
  (`--planeta uranus --lot uran` ma własne kadry przy epsilonie, `migot` przesuwa oko o ułamki piksela);
  F2 → „Lot planetarny” → „Saturn · start nad pierścieniami”, F9 wraca na start.
