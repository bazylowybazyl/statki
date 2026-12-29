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
  - "src/okrety-szkielet/ring/filaryLadu.js"
  - "src/game/tor21/profil*.js"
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
  - "scripts/webgpu/ring-teren*.mjs"
  - "scripts/ring-teren/**"
  - "assets/terra-nova/lad-21.bin"
  - "scripts/miasto-wojskowe/**"
  - "scripts/blender/miasto_wojskowe/**"
  - "tests/miastoWojsko.test.mjs"
  - "tests/miastoObraz.test.mjs"
  - "tests/miastoZderzenia.test.mjs"
  - "scripts/stocznia*.mjs"
  - "scripts/stocznia-w-gry/**"
  - "scripts/blender/stocznia_wojskowa/**"
  - "tests/stocznia*.test.mjs"
  - "assets/terra-nova/miasto-w/**"
---

# Terra Nova nad Ziemią

Duża Ziemia ma jeden ring o szerokości 150 km. `duzyUklad.js` przekazuje wspólne `ladRingu` (promień, kąt R01 i ziarno) orbicie, planecie i rdzeniowi lotu. Nad Planetą 21 nie ma tego pola. G0001 pozostaje celem „Ring Terra Novy”. Nie ma przełączników kształtu, szerokości ani przylotu.

## Przekrój

Łuk s rośnie od R01 zgodnie z ruchem w kanale. Kanał stoi na z = 0, bok b rośnie od jego osi ku kosmosowi. Pion portu to +Z. W metrach od osi ląd leży na b = −6000 − h, plecy na +4000. Współrzędna d terenu biegnie od z = −150000 w górę do z = −4330. Przy otwartym torze między miastami półka schodzi do −7300, by przepuścić dolny pas. Pod portem zachodzi na płaski spód (−4350) na 20 m. Zostaje 36 m odstępu od tunelu. Kil sięga −5540.

`wyspy21.js` ogranicza zabudowę, ruch i cień do siedmiu wysp. `szerokoscTarasu` przycina także przekrój właściwego kadłuba i jego pole odległości. Pomiędzy wyspami kadłub sięga 6,4 km ku Ziemi. Zachowuje pełny profil przy grodziach i pod Palmą.

Kolizje miasta (`bryly21/miasto21.js`) stawiają nad Ziemią samą płytę wysp i te domy, które stoją w obrazie, bez fali, stropu i pasaży. Krawędź płyty i kadłuba liczy `bryly21/lico21.js` jako łamaną na wierszach siatki. Korzystają z niej kadłub, miasto i prześwit kamery (`przeswitOka.js`). Domy na danym łuku mieszczą się w `pasDomow21`. Zgodność pola z obrazem w obie strony sprawdza `HULLFALL_TESTY_DLUGIE=1 node --test tests/kolizje21Obraz.test.mjs`.

Nad Planetą 21 miasto z falą zostaje dookoła ringu, więc testy dawnego miasta (Korona, nawis, sąsiedzi Palmy) biorą Planetę 21, a testy Ziemi miejsce na wyspie. Łuki 80, 113 i 200 km leżą między wyspami. Welon w Palma Nova ma nad Ziemią własne źródło zamiast dachu miasta (reguła `miasto-rozrywki`, „Źródło Welonu”).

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

## Miasto wojskowe

- Wzorem jest rysunek przyjęty przez użytkownika 2026-12-27 (umowa `KONTRAKT-miasta-ringu-2026-12-27.md`): trzy kolumny, doki na obu krawędziach, centrum z placem, szybka kolej tunelem pod CAŁYM miastem. Zmiana układu nie może
  zatrzeć sąsiedztwa z rysunku, pilnuje tego `tests/miastoWojsko.test.mjs`. Miasto stoi na lądzie, górą ku Ziemi. Na krawędziach są tylko doki. Stoi zawsze, bez przełącznika.
- UKŁAD (`miastoWojsko.js`) daje z ziarna osie dróg, kwartały, pirsy i wieże. `miastoKwartal.js` liczy domy jednego kwartału na żądanie (ok. 5 ms), bo całe miasto to 1,7 mln domów. Nie zapisuj listy domów.
  `wysokoscDomow` i `wiezeMiasta` trzymają jedną sylwetkę: wysokość opada od placu. Nowy wysoki model podlega tej samej granicy.
- GRUNT: pod miastem zostaje sama gładka mapa, bez drobnej rzeźby i rzek. Baseny doków, równe nabrzeża i grobla pod aleją są w `doki.js`, jednym wzorem dla rdzenia i karty. Na ±53,5 km ląd nie rysuje gruntu
  (`Discard` w `material.js`), bo leży tam posadzka miasta. Dwie powierzchnie jedna nad drugą migotałyby z daleka. Portale toru stoją na ±63 km (`portal` w `miasta.js`), dolna ściana ma przerwę na pięć przęseł (`PRZERWY_SCIANY`).
- WZÓR WYGLĄDU to obrazy przyjęte przez użytkownika (kadry `obrazAleja`, `obrazPlac`, `obrazDoki`, `obrazPrzeladunek`, `obrazLot` mają te same kamery). Nic, co na nich widać, nie znika bez jego zgody: ogrody z kanałami i złota linia toru
  w alei, plac z kopułą dworca, pylony, grodź z maszynownią pod dokami. Przekrój alei, plac, elewacje i mury tarasów w `dachy.js` i `elewacje.js` to przepisy z `tworzywa_m.py` i `panele.py`. Zmieniasz jedno, sprawdź kadr obok obrazu.
- ELEWACJE SĄ SPOKOJNE: ściana jest ciemna i równa, a świecą tylko całe podwójne piętra i pionowe atria między żebrami (`palaWiezy`). Brama ma same piętra, bo w jej ukośnej belce atria łamały się w schodki.
  Losowe okna i plamy dały ściany jak z desek i zostały odrzucone dwa razy. Domy na tarasach mają ciemniejszy kamień niż mury tarasów (`tonDomu`), inaczej zlewają się w jasny szum. Z ponad 30 km różnice między domami zanikają.
- DOM Z DALEKA to pudło z piętrami liczonymi w shaderze, od razu za pełnym modelem. Średni model mają tylko domy, które robią sylwetkę (`WYSOKIE`), bez płyt stropów i z jedną barwą ściany: zwykłe uproszczenie robiło z nich strzępy.
- WODA (`woda.js`) liczy odbicie w pikselu z kierunku patrzenia: brzeg Ziemi z chmurami, nad kanałem tarasy i pylony, na placu kopuła, wieże i bramy. Bez luster, celów i passów. Miejsca pylonów w odbiciu pilnuje test.
- OBRAZ to cztery rysunki (`src/3d/ringSzeroki/miasto/`): siatka stała z ulicami, tarasami i nabrzeżami (`miastoStale.js`, ta sama z bliska i z orbity), modele z jednej puli kawałkami po 64 trójkąty, pudła domów i najcięższe bryły całego miasta.
  Dom ma pełny model do 1,5 km, dalej trzy pudła, a wysoki jeszcze średni model do 3,8 km. Gdy kawałków jest za dużo, zasięg pełnych modeli się skraca (`gesto`). Od 11 do 22 km domy ubywają po jednym, każdy przy własnym progu (`ustepuje`), a dach w tym samym tempie dostaje namalowane klocki, więc nie ma linii zasięgu.
  Rysunek ulic na dachu i domy biorą tę samą kratkę (`uliceKwartalu`), nie rozdzielaj ich. Smukły sprzęt i pylony nie zamieniają się w pudła, tylko znikają.
- GRODŹ KONSTRUKCJI schodzi pod baseny doków (`WIERZCH_GRODZI`, moduły `grodz`, `grodz-od`, `grodz-do`, zderzenia `doGrodzi`), a wysoka zostaje tylko przy kolumnach. Stała wysoka zasłaniała doki belką i zatrzymywała okręty między pirsami.
- RUCH NAD ALEJĄ jeszcze nie istnieje: statki `ruchRingu21.js` obracają się tylko wokół osi obręczy i lecą wzdłuż obwodu, a aleja biegnie w poprzek.
- PASY NA DRODZE filtruje się osobno w poprzek i wzdłuż (`posadzka`): pod ostrym kątem piksel jest długi i wąski, a jedna wspólna miara rozlewała złotą linię na pół alei.
- DZIELNICE mają charakter w `miastoBarwy.js`: barwa ścian i dachów, udział zieleni, światło, wielkość klocka. Z 75 km strona towaru ma być ciemna i ciężka, centrum jasne, strona mieszkań zielona.
- MODELE domów i statków: `assets/terra-nova/miasto-w/domy.bin` z `scripts/miasto-wojskowe/modele.mjs`, a potem `domy-gry.mjs` (źródła leżą poza gitem). Wieże, hale, pirsy i sprzęt liczy gra w `miastoBryly.js` z tych samych przepisów co Blender.
  Okręt przed uproszczeniem traci wszystko, czego nie widać z zewnątrz (`zWierzchu`), a małych kawałków usuwać nie wolno: to płyty pancerza, spod których wychodzi czarne wnętrze.
- ŚWIATŁO: Słońce świeci spod lądu, więc wprost pada tylko na to, co wystaje za dolną krawędź. Ściany są białe dzięki lampom ulic, listwom na okapach i światłu odbitemu od ulic (`swiatlo.js`), bez stałej jasności tła.
  Drogi i doki świecą chłodno, wnętrza ciepło, palą się całe ciągi okien. Kwartały towaru pokazują maszynerię, okien prawie nie mają.
- ZDERZENIA: `miastoZderzenia.js` jest kawałkiem pola ścian ringu (`zabudowa21.js`, reguła `kolizje-ringu`), więc działa na okręty, pociski i AI. Tarasy, wieże, bramy i kopułę bierze z obrysów obrazu, do tego pirsy, nabrzeża, grodź, pylony i statki w dokach.
  Buduje się, gdy worker dostanie mapę lądu. Domy na dachach, suwnice, drzewa i wiadukty nie zatrzymują okrętu.
- PRZEJAZD ALEJĄ: nad lądem pionem jest promień ku Ziemi, więc okręt leci dziobem także w poprzek ringu. Miejsca startu w F2 („Miasto wojskowe: aleja”, „plac”, „doki”, „z wysoka”) ustawiają go dziobem wzdłuż alei.
- PODGLĄD BEZ KARTY: `node scripts/ring-teren/obraz.mjs miasto=1 lad=0 kadry=miastoAleja,miastoPlac,miastoDoki szer=1280` (ten sam kod co w grze, kilkanaście sekund na kadr, `lad=1` dolicza grunt dookoła). Plan z góry i sceny Blendera:
  `scripts/miasto-wojskowe/`, `scripts/blender/miasto_wojskowe/render.py`, potem `odszum.py`. Świeża kopia robocza potrzebuje katalogu `dema/budynki-miasta/drzewa-liscie/` (poza gitem), inaczej gra nie wstaje. Testy: `tests/miastoWojsko`, `miastoObraz`, `miastoZderzenia`.
- W GRZE jednym wejściem do kolejki Chrome: `node scripts/webgpu/ring-teren.mjs --sesja scripts/webgpu/sesje/miasto-wojskowe.txt --out .tmp/miasto-gra` (kadry z czasem karty, starty z F2, lot pod bramami, uderzenie w wieżę, tunel, potoki w klatce).
  Przed sesją sprawdź, czy użytkownik nie gra w coś innego: port 5173 i jego Chrome tego nie pokażą, patrz na listę procesów i obciążenie karty (`nvidia-smi`). Gra — nie zaczynaj, a trwającą sesję zamknij.

## Stocznia wojskowa i dok startowy

- MIEJSCE: pokład górnej krawędzi od strony kosmosu, za kanałem portu, przęsła −485…−474. Początek osi x stoi 4,3 km przed środkiem miasta (`STOCZNIA_W` w `src/game/ringSzeroki/stocznia.js`), żeby droga
  z bramy stoczni (x + b = 9700) szła prosto przez kanał w wylot alei, a brama G obok została wolna. W tych przęsłach nie ma zwykłych doków ani krawędzi pokładu (`lewa21.js`, przeszkoda `stocznia`).
- BASEN to otwór w pokładzie (`otwory`, rodzaj `basen`, zawsze otwarty) i pusty kawałek kadłuba w polu ścian (`wnetrza21.js`). Dno −1500 m i ściany ma model stoczni.
- MODEL robi Blender (`scripts/blender/stocznia_wojskowa/`): `gra.py -- etap=siatki` (bryły, trzy poziomy, lampy), potem `etap=wypiek` (światło lamp, planety i odbite Słońce w wierzchołkach).
  Pakują go `node scripts/stocznia-w-gry.mjs model` i `… zderzenia`. Po każdej zmianie brył puść oba. Podgląd bez karty: `node scripts/stocznia-w-gry/podglad.mjs`.
- KIERUNEK SŁOŃCA przy stoczni jest w `miary.py` (`SLONCE`), policzony z układu gry w skali orbit ×600 (`slonceStoczni` w `scripts/stocznia-w-gry/model.mjs`), nie z portu R01. Biorą go wypiek i mapy cienia. Zmiana skali orbit
  albo miejsca ringu = nowa liczba, wypiek i model; do 0,08 rad gra bierze wypiek mimo różnicy, dalej wyłącza cień (`U.cien`). Gniazdo gracza ma własną, sześć razy gęstszą mapę (`cienG`), a lżejsze poziomy modelu mają większy zapas głębi (`LUZ_CIENIA`).
  Teksel mapy niesie drogę powierzchni (13 bitów) i część, którą zajmuje (3 bity), więc brzeg cienia idzie po krawędzi bryły bez większej mapy (`tekselCienia`).
- CIEMNE MIEJSCE rozjaśnia lampa w projekcie przy widocznej oprawie (`basen.py: oswietlenie`, `kanal.py: latarnia`), nigdy mnożnik jasności. Potem siatki, wypiek, model i zderzenia.
- UPRASZCZANIE w `gra.py`: bryły projektu zlewają ścianki o małym kącie, a ułamek trójkątów jest tylko dla modeli z gry (zwykłe upraszczanie rozrywało żebra i wręgi). Rzecz leżąca na posadzce musi stać wyżej niż jej pachwiny, bo
  zlane dno przykrywa linie i lampy. `wypiek.py` wyrzuca schowane trójkąty: bez zasłony `pokrywa` (kadłub ringu, którego projekt nie rysuje) „widać” spód posadzek, a zasłona stojąca przed ścianą kasuje tę ścianę. Dziur w dnie
  pilnuje `tests/stoczniaObraz.test.mjs`.
- OBRAZ (`src/3d/ringSzeroki/stocznia/`): dziewięć stref po trzy poziomy, jeden materiał, bez świateł sceny. Świecące paski mają zamiast normalnej kierunek w poprzek i z daleka grubieją do piksela.
- OKRĘT W GNIEŹDZIE dostaje światło tej samej pary lamp co w doku R01 (`ustawSwiatloDoku`), ustawia ją `src/gra/ringSzeroki/stocznia.js` po module stoczni ringu.
- START: F2 „Miasto wojskowe: dok startowy”. Okręt do 332 × 150 m zaczyna w uchwytach gniazda N1 (reguła `dok-okretu`), większy na redzie za pirsem (`redaStoczni`). F9 i ponowny wybór w F2 oddają okręt
  cały i zatankowany, także wrak (`startLotu`: reset okrętów i start w jednej kolejce rozkazów). Domyślne miejsce startu gry jest dawne:
  czeka, aż użytkownik zobaczy stocznię.
- PRĘDKOŚĆ (`src/okrety-szkielet/ring/predkoscStoczni.js`, rdzeń): od gniazda do bramy zwykły ciąg trzyma do 300 m/s, dopalacz to przełamuje. Kto wlatuje szybciej, zwalnia 200 m/s², a za bramą limit rośnie na 1,5 km do
  zwykłej prędkości okrętu. Dotyczy tylko sterów gracza przy włączonych ścianach ringu, nie automatu napędu, AI ani wyższych pułapów (od 500 m nad poziomem gry gaśnie). Pasek dostaje napis z migawki (`limitV`).
- PRÓBY W GRZE: sesja `scripts/webgpu/sesje/stocznia-wojskowa.txt`; `odlot 300`, `odlot W` i `odlot W dopalacz` prowadzą okręt złotą linią (`steryZlotej`) przez bramę nad kanał, `powrot` sprawdza automat, `klawisz F9` powtórny start.
- DROGA (`node scripts/stocznia-trasa.mjs`, prawdziwe kadłuby w prawdziwym polu): na poziomie gry mieszczą się fregata i niszczyciel, Atlas przechodzi bramę z 15 m zapasu, Aquila już nie. Większe okręty lecą
  nad stocznią. Olimp i Augusta mieszczą się nad kanałem od 2000 m, na wjeździe w aleję od 3200 m nad lądem (rufa zwisa, dopóki pion przechyla się ku Ziemi), a dalej na 800–900 m pod bramą placu albo
  powyżej 3100 m nad nią.

## Lot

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
