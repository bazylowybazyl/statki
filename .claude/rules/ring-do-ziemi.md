---
paths:
  - "src/game/ringSzeroki/**"
  - "src/3d/ringSzeroki/**"
  - "src/gra/ringSzeroki/**"
  - "src/game/ringStocznia/wyspy21.js"
  - "src/okrety-szkielet/ring/gruntLadu.js"
  - "src/okrety-szkielet/naped/trasaRingu.js"
  - "src/okrety-szkielet/ring/filaryLadu.js"
  - "src/game/tor21/profil*.js"
  - "tests/ringSzeroki*.test.mjs"
  - "scripts/webgpu/ring-do-ziemi.mjs"
  - "scripts/webgpu/ring-jazda.mjs"
  - "scripts/webgpu/ring-lot.mjs"
  - "scripts/webgpu/ring-kadry.mjs"
  - "scripts/webgpu/ring-arkusz.mjs"
  - "scripts/webgpu/ring-teren*.mjs"
  - "scripts/ring-teren/**"
  - "assets/terra-nova/lad-21.bin"
---

# Terra Nova nad Ziemią

Duża Ziemia ma jeden ring o szerokości 150 km. `duzyUklad.js` przekazuje wspólne `ladRingu` (promień, kąt R01 i ziarno) orbicie, planecie i rdzeniowi lotu. Nad Planetą 21 nie ma tego pola. G0001 pozostaje celem „Ring Terra Novy”. Nie ma przełączników kształtu, szerokości ani przylotu.

## Przekrój

Łuk s rośnie od R01 zgodnie z ruchem w kanale. Kanał stoi na z = 0, bok b rośnie od jego osi ku kosmosowi. Pion portu to +Z. W metrach od osi ląd leży na b = −6000 − h, plecy na +4000. Współrzędna d terenu biegnie od z = −150000 w górę do z = −4330. Przy otwartym torze między miastami półka schodzi do −7300, by przepuścić dolny pas. Pod portem zachodzi na płaski spód (−4350) na 20 m. Zostaje 36 m odstępu od tunelu. Kil sięga −5540.

`wyspy21.js` ogranicza zabudowę, ruch i cień do siedmiu wysp. `szerokoscTarasu` przycina także przekrój właściwego kadłuba i jego pole odległości. Pomiędzy wyspami kadłub sięga 6,4 km ku Ziemi. Zachowuje pełny profil przy grodziach i pod Palmą. Nie wczytujemy wypieku kolizji dawnej fali. Kanał, bramy, doki, dworce i kolej mają własne bryły.

## Teren

Ląd powstaje w trzech krokach. Każdy ma własne miejsce i nie zagląda do następnego.

1. WYPIEK (poza grą, ok. 11 minut, sam procesor): `scripts/ring-teren/uklad.mjs` mówi, gdzie są góry, morza i jeziora, `erozja.mjs` liczy z tego rzeźbę ze spływu wody, `rzeki.mjs` wyznacza rzeki,
   a `wypiek.mjs` zapisuje całość w `assets/terra-nova/lad-21.bin` (24 MB, wysokość co 644 m, lustra wody i odcinki rzek). Po każdej zmianie układu puść `node scripts/ring-teren/wypiek.mjs`.
2. SZCZEGÓŁ liczy się z mapy: gładka powierzchnia, żleby biegnące w dół zbocza, fałdy i koryta rzek. Ten sam wzór jest w `src/game/ringSzeroki/teren.js` (rdzeń, zderzenia) i w `src/3d/ringSzeroki/terenTSL.js` (karta).
   Zmiana idzie w obu, pilnuje tego `tests/ringSzerokiTeren.test.mjs`. Adresy są całkowite: obwód ma 2^25 jednostek po ok. 1,2585 m, więc wzór jest dokładny na całym ringu.
3. OKNA: wokół oka leży jedenaście poziomów mapy od 5 m do 5 km na oczko (`src/game/ringSzeroki/okna.js`). Karta liczy tylko odsłonięte prostokąty, najpierw kształt, potem wygląd (`wypiekLadu.js`: spadek, cień gór, zasłonięcie
   nieba, barwa pokrycia, latarnie). Siatka z płatów 32 × 32 i materiał (`obraz.js`, `material.js`) czytają gotowe okna. Przy 90 km/s to ok. 0,2 ms karty na klatkę, bez pracy na wątku strony.

- UKŁAD CAŁEGO RINGU („B”, wybór użytkownika 2026-12-28) stoi w `src/game/ringSzeroki/krainy.js`: siedem pasm gór w poprzek dzieli obręcz na krainy, dwa oceany sięgają od krawędzi do krawędzi, do tego wyżyna i pojezierza.
  Każda kraina ma swoją pogodę (wilgoć, las, bór, pola, ciepło), którą dodaje karta w `wypiekLadu.js`. Odcinek wzorcowy km 4600–5150 zostaje osobny (masyw do 7,8 km, rzeka z gór, jezioro, morze z wyspami).
  Rysunek układu: `scripts/ring-teren/propozycja.mjs` i `propozycja.py`.
- KRAWĘDŹ: przy dolnej ścianie ląd schodzi do równego tarasu 650 m (`TARAS` w `wymiary.js`, te same liczby co `BURTA_KONSTRUKCJI`). Robi to generator w obu językach, bo okna liczy karta: opakowanie samego rdzenia
  dałoby inny grunt pod kadłubem niż na ekranie. Morze kończy się przed tarasem brzegiem. Pole `lad.burta` { prog, spod } cofa krawędź i spód obrazu za ścianę.
- MIASTA: `src/game/ringSzeroki/miasta.js` to lista środków i połówek długości. Pod nimi teren jest niski, bez gór, jezior, wału na krawędzi i lokalnych dróg, a przejście ma 25 km. Miejsce miasta zmienia się tylko w tej liście, potem wypiek.
- TOR GŁÓWNY W TERENIE (`pasToru` w `mapa.mjs`): w rdzeniu pasma stoi zwarty grzbiet, który tor przebija jednym tunelem, a poza nim trasa biegnie doliną niższą niż 1 km. Grzbiet wraca w trakcie erozji co kilka kroków,
  inaczej zapora zalewa doliny. Wypiek układa z tej rzeźby profil toru (`profil-toru.mjs` → `src/game/tor21/profilGlownego.js`, zasady w regule `tor-ringu`), a sam profil z gotowej mapy liczy `profil-z-mapy.mjs`.
  Wykop, nasyp nad niskim tunelem i osuszenie wody robi generator (`przekop` w `teren.js` i to samo w `terenTSL.js`), więc teren zawsze pasuje do szyny.
- PASY WYSOKOŚCI: szybki lot, AI i wezwania trzymają się 8,2 km nad lądem na całej szerokości (`PASY_LADU` w `trasaRingu.js`), bo góry idą w poprzek. Pod odnogą, powrotem i łącznicami ronda grunt jest niski.
- WODA: lustra są poziome, rzeka tylko opada. Fale bierze z jednej symulacji gry (`src/3d/ocean`, `klatkaRingu`), fazy liczy procesor z położenia oka, a nurt rzek z bliska idzie z `src/3d/ocean/rzeka.js`. Tafla odbija Ziemię z chmurami, drugą stronę
  obręczy i Słońce, nie niebo, bo nad ringiem go nie ma. Fale mniejsze od piksela wracają jako rozrzut nachylenia (`reszta`): to on rozciąga odbicie Ziemi i ścieżkę Słońca. Ścieżka nasyca się tuż nad bielą, żeby poświata nie zalewała kadru.
- POWIETRZE (`powietrze.js`) to próba, w grze wyłączona, czeka na wybór użytkownika. Rozprasza tylko światło Słońca i Ziemi. Włącza je narzędzie: polecenie `powietrze 1` w sesji `ring-teren.mjs`, w podglądzie `powietrze=1`.
- CIEŃ GÓR to kąt horyzontu w stronę Słońca, policzony w oknie. Słońce leży w płaszczyźnie obręczy, więc wystarcza jeden kierunek. Nowa rzecz na lądzie bierze go z `T.spadek.z`.
- SKAŁA na ścianach dostaje fakturę z boku, a nie z góry. Rzut z góry rozciąga ją w smugi.
- DROGI: `drogi.js` (czyste) układa skrzyżowania na płaskim, suchym gruncie i łączy sąsiadów łukami, karta maluje nawierzchnię i latarnie (`drogiTSL.js`), a nad rzekami stoją mosty (`mostyKratki`, lista przy oku w `mosty.js`).
  Osad na lądzie nie ma: domy bez podwórek i ulic wyglądały jak klocki, a ludzie mieszkają w wielkich miastach. Puste miejsca zostają polami i łąką.
- LAS: z daleka malowany w oknie, do 6,4 km z drzew (`las.js`, obrazki toru `tor21-drzewa`). Miejsce drzewa liczy karta ze skrótu i pyta okno o maskę lasu, więc zmiana maski od razu przesuwa drzewa.
- LAMPY TORU (`lampyToru.js`): ciągłe listwy po obu stronach szyny. Z tego samego miejsca i mocy świecą na siebie szyna i kil (`materialToru.js`, numer świateł 16, w tunelu 32), filary, grunt i woda pod mostem, więc nocą
  widać most tylko z jego własnych lamp. Z daleka listwa jest wstążką szeroką na piksel i słabszą, dodaje światło i niczego nie zasłania.
- FILARY TORU (`podpory.js` w obu katalogach) mają dwa rodzaje: niską podporę co trzy przęsła na równinie i wysoki kwiat co dziewięć nad morzem i doliną. Wysokość kila bierze się z profilu toru, w tunelu i wykopie nie ma żadnego.
- TUNELE (`tunel.js` w `src/3d/ringSzeroki/`): rura z czterema ciągłymi liniami światła i portale z trzema łukami. Przy 90 km/s na klatkę przypada 1,5 km, więc wszystko, co powtarza się wzdłuż rury, gaśnie z drogą na klatkę (`naKlatke`).
  W świetle rury materiał lądu odrzuca grunt (`Discard`), bo siatka rozpięta między dnem wykopu a skałą zasłaniałaby wjazd.
- MATERIAŁ odczytuje pył w granicach `BeltMedium.U.active`, z dwiema kolumnami zapasu na filtr. Światło daje `sunVisibility()` i `swiatloPlanety`. Lądu nie rozjaśnia się dodatkowym światłem.

## Lot

`gruntLadu.js` opiera kadłub na tym samym generatorze w kroku sceny, także po wyłączeniu opcjonalnych kolizji portu. Próbkuje obrys okrętu w przechyle, usuwa zagłębienie oraz składową prędkości do stoku, poszycia lub krawędzi. Tylko w zasięgu gór dzieli powierzchnię obrysu co najwyżej co 100 m. Na grzbietach i w dolinie kontakt pozostaje sztywny, bez naliczania uszkodzeń. Współrzędne szumu przechodzą przez wspólny bufor na instancję lądu. Okręty prowadzone przez platformę i automat omijają styk. Obwiednie drogi i ograniczenie hipercruise’u uwzględniają port oraz obręcz. `horyzontRingu` podaje ćwiartki obrotu, 0 w porcie, −1 nad lądem, ±2 od spodu i +1 nad plecami. Interpolacja okrętu i kamery zawija różnicę przez spód.

Przy powrocie Home i TRAVEL TO spod skosu pancerza pierwsza część drogi wychodzi promieniowo. Okręt nabiera wysokości dopiero za burtą.

## Start i sprawdzanie

Domyślny punkt gry to G0001. Na gałęzi do oceny stała `START_NA_PLATFORMIE` w `src/gra/ringSzeroki/start.js` uruchamia Atlasa na zjeździe bez nadpisywania ustawień F2. Pozycja „Teren wzorcowy” na liście miejsc startu stawia okręt nad lądem przed odcinkiem, w Słońcu. Wyraźny wybór innego świata przez „Zastosuj” działa przy najbliższym przeładowaniu karty. „Ring Ziemi — miejsce startu” zmienia pozycję w trakcie gry. F9 powtarza wybrane podejście. Przejazd opisuje reguła `tor-ringu`.

Testy terenu i lotu są w `tests/ringSzeroki*.test.mjs`. Test, który dotyka lądu, importuje `tests/helpers/ladRingu.mjs` (wczytuje mapę).

PODGLĄD BEZ KARTY: `node scripts/ring-teren/obraz.mjs kadry=gory,rzeka szer=1600 las=1` liczy prawdziwe kernele i materiał na procesorze (ok. minuty, `las=1` po `python scripts/ring-teren/drzewa-surowe.py`), a sam kształt
pokazuje `podglad.mjs`. Kadry są w `scripts/webgpu/ring-teren-kadry.mjs`. W grze: `node scripts/webgpu/ring-teren.mjs --kadry gory,morze --pomiar 1 --jazda 4720,4960`, a `--sesja plik` trzyma jeden Chrome i czyta polecenia z pliku.

 Poniższe polecenia uruchamiaj po kolei z katalogu gry. Arkusz powstaje z dwunastu PNG bez korekty ekspozycji. Do pomiaru służą kadry c, d, e w porcie, nad środkiem lądu i obok dolnego łuku. Dwa ostatnie mają stałą kamerę bez okrętu, aby dało się porównać ten sam wycinek świata sprzed budowy kolei. Zrzuty z jazdy powstają z kamery gracza.

```powershell
node scripts/webgpu/ring-do-ziemi.mjs --jazda --lot --out .tmp/ring-do-ziemi/petla
node scripts/webgpu/ring-do-ziemi.mjs --pomiar --kadry --out .tmp/ring-do-ziemi/widoki
node scripts/webgpu/ring-do-ziemi.mjs --arkusz
```
