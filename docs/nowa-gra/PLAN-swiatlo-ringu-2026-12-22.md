# Światło i geometria ringu Terra Novy „jak w dużych silnikach” — plan etapów (2026-12-22)

Zamówienie użytkownika 2026-12-22: „okej rozwiazmy te problemy, z tej tabelki damy rade to robic tak jak zaawansowane
silniki? dorabiamy global illumination i system wzorowany nanite?”. Tabela: światło liczone osobno w każdym materiale,
lampy i wybuchy nie oświetlają ringu, uproszczone cienie, brak przyciemnienia zakamarków i światła odbitego, brak łączenia
klatek, listy widocznych obiektów układane na procesorze.

## Co wykorzystujemy

Miasto to JEDEN plan 36 864 × 18 432 m powtarzany po obwodzie, z mapą wysokości dachów (`miasto-21.bin`, kanał A) i nocnym
rzutem świateł (kanał B). Wszystko, co zależy tylko od planu (lampy, zasłonięcie nieba, barwa odbicia), liczy się RAZ
i działa na całym ringu. Unreal nie może tego założyć, my tak — dlatego te same efekty wychodzą taniej.

## Etapy

| Etap | Co | Odpowiednik | Koszt w klatce |
|---|---|---|---|
| 1 | Wspólny moduł światła ringu, latarnie z listą na komórkę planu, światła walki z `Core3D.fx.grid` | MegaLights | odczyt komórki na piksel, procesor 0 |
| 2 | Zasłonięcie nieba i światło odbite: sondy w układzie planu wokół oka, promienie po mapie wysokości (compute), odbicie Słońca i lamp z planu | Lumen | compute w porcjach |
| 3 | Cienie: blisko mapa cienia Słońca z kaskadami (okręty też rzucają cień na miasto), daleko mapa wysokości; zakamarki w poście (GTAO) | Virtual Shadow Maps | mapa bliska odświeżana przy ruchu |
| 4 | Łączenie klatek: wektory ruchu z siatek ringu i okrętów, TRAA, potem mniejsza rozdzielczość liczenia | TSR | 1 pass |
| 5 | Wybór widocznych obiektów na karcie: odsiew kadrem i piramidą głębi, rysunki pośrednie na poziom szczegółowości | HZB | compute, zdejmuje przebudowę list z procesora |
| 6 | Modele dzielone na grupy ~128 trójkątów z ciągłym wyborem szczegółu (doki, wieże, przęsła z Blendera) | Nanite | compute, na wynikach etapu 5 |

KOLEJNOŚĆ PRAC: 1 → 2 → 5 → 6, potem 3 i 4. Użytkownik 2026-12-22: „po ringu odpowiednik nanite chyba”. Numery etapów
zostają. Etap 6 potrzebuje odsiewu z etapu 5, więc idą razem jako jeden blok. Etapy 3 i 4 potrzebują tylko wspólnego światła
z etapu 1, a cienie skorzystają z odsiewu. Każdy etap ma przełącznik w F2 do decyzji użytkownika i pomiar czasu karty na
zmianę w jednym uruchomieniu.

## Czego nie robimy

- Kopii Nanite 1:1: WebGPU nie ma 64-bitowych operacji atomowych na teksturze ani mesh shaderów, więc rasteryzacji
  programowej drobnych trójkątów nie ma. Grupy trójkątów rysuje zwykły `drawIndexedIndirect`.
- Sprzętowego ray tracingu: promienie idą po mapie wysokości planu, nie po trójkątach.

## Etap 1 — ustalenia

- Siatka świateł walki dzieli płaszczyznę XY na słupy, a zasięg sprawdza w 3D (`LightGrid.loop`), więc działa też na
  zakrzywionym ringu. Prostokąt siatki obejmuje ±16 km od okrętu gracza (`FX_GRA_SWIATLA_HALF`).
- Latarnie nie idą do tej siatki: jest ich kilkadziesiąt tysięcy na okres planu. Mają własne listy w układzie planu.
- Błąd osi w `materialMetropolii.js`: oś Y działki to w planie (sin, −cos), a odczyt mapy wysokości brał (−sin, cos), czyli
  punkt odbity względem osi domu. Domów skośnych jest 192 790 z 199 628.

## Etap 2 — ustalenia

Wybór z trzech projektów (sędzia, na 60 pkt): „Wypiek w planie” 45, „Stożki w materiale” 41, „Sondy wokół kamery” 38. Błąd
światła pośredniego wobec wzorca promieniowego: ok. 10,8%, przed etapem 47–63%. Opis działania i zasady: reguła
`ring-terra-nova-21`, „Światło odbite”.

- KOSZT całego etapu wobec kodu etapu 1 (RTX 5080, 2560 × 1440, mediana klatki, po 3 uruchomienia na zmianę): CENTRUM −.02 ms,
  ALEJA +.14, ULICE +.19, DZIELNICA +.07. Sam przełącznik: +.06…+.15 ms, w ULICACH między przebiegami od +.15 do +.38.
  5120 × 1440: +.20 i +.23 ms. Wypiek ok. 0,8 s czasu karty, ładowanie gry średnio +1,0 s. Pipeline'ów w klatce 0.
- Kernel ze szkicu (teksel na wątek) kosztował 25 s wypieku. Jeden promień na wątek i trzy rozkazy dały 0,8 s.
- PRZEGLĄDY (trzy, niezależne) znalazły m.in. nocną linię na wieżach na 90 m, bulwary w cieniu niewidzialnych domów, czarne
  wiadukty nocą i ciche zaciemnienie miasta po nieudanym wypieku. Poprawione, z testami.
- ZOSTAJE: nocą bryły ciemniejsze od modeli o 16–20% (tak jak przed etapem), słupy latarni i kanał z portami bez światła
  odbitego, estakady bez cienia na jezdni pod nimi (etap 3), 21 MB buforów roboczych po wypieku. Cień Słońca na gruncie
  zawiniętego tarasu ma z bliska ziarno, także w dawnym świetle. Prawdopodobna przyczyna: normalna z pochodnych położenia w
  siatce (`nawierzchnia21.js`), a nie względem oka.
- RUNDA PO KRYTYKACH (2026-12-22 i 23). Doszły cienie wybuchów, cień styku aut, pieszych i słupów, spokojniejsza noc ciemniejąca
  ku dachom, słabsze wypełnienie cienia w dzień i grunt ciemniejszy przy ścianach. Przeglądy: własny i Astry (kod), 23 uwagi
  potwierdzone i poprawione, z testami.
  - Cień wybuchu z mapy w kernelu, nie z marszu w pikselu: zgodność z dokładnym promieniem ok. 90%, marsz w pikselu trafiał tak
    samo, a kosztował 1,1–1,6 ms. Sam stożek nieba trafia w 77% punktów i nie rysuje klinów za wieżami.
  - Marsz ma 96 kroków. Przy 48 świecił mimo zasłony co trzeci dach (światło 60–260 m nad miastem, zasięg 3000 m: 33–43%), teraz
    5–21%. Promień bez kroków (do 10% zasłoniętych dachów) oddaje miejsce stożkowi nieba.
  - Jedna mapa: .17–.25 ms compute, najwyżej jedna na klatkę, światło stojące liczy ją raz.
  - Salwa nad ALEJĄ z poziomu ulicy: biel 7,5% → 0% kadru, Gungnir .9% → 0%. CENTRUM z góry bez zmian (średnia jasność 58,8
    wobec 58,6, z Gungnirem 74,6 wobec 74,9).
  - Koszt karty całej rundy wobec kodu sprzed niej: CENTRUM +.015 ms, ALEJA +.004, ULICE +.05, salwa w CENTRUM +.15. Samo
    domknięcie (poprawki po przeglądach) bez salwy ok. 0, z salwą do +.04 ms w CENTRUM i +.01 w ULICACH. Przełącznik światła odbitego: CENTRUM +.13, ALEJA +.15 (razem z cieniem styku).
- DO DECYZJI: w dzień droga w cieniu wieżowca ma ok. 10–13% dawnej jasności, tyle co grunt obok. Gdyby była za czarna:
  dla ulic `GI.reszta` .05 → ok. .13.

## Etap 3, część pierwsza — cienie Słońca z promieni (2026-12-23)

Użytkownik: „jakis szybki ray/path tracing?”, potem „ok jak domkniesz to sprobuj z cieniami slonca”. WebGPU nie ma sprzętowego
ray tracingu, więc promienie idą w compute po mapie głębi narysowanej z prawdziwych trójkątów budynków. Opis: reguła
`ring-terra-nova-21`, „Cienie Słońca z promieni”.

- BŁĄD wobec promieni po trójkątach (kadr ULIC, grunt): 12% → 1,0% nad Planetą 21 i 1,7% przy Ziemi. Światło na ścianach: 67% → 6–7%,
  bo wieże przestały stać w cieniu własnego obrysu z planu. Rzadki poziom 13,5 m ma 8–12%, więc daleko zysk jest mały.
- KOSZT w grze (RTX 5080, 2560 × 1440): na postoju −0,01…−0,03 ms, mapa w locie 1 km/s 0,03–0,06 ms na klatkę, kawałek mapy ok. 0,2 ms
  przy Ziemi i 0,15 nad Planetą 21. Pamięć ok. 215 MB. Pipeline'ów w klatce 0.
- ODRZUCONE: dokładniejszy marsz po mapie planu 9 m (18% błędu, bo obrysy w planie są większe od modeli), pole wysokości co 2 m
  (nie widzi przewężeń wież), zwykła mapa cienia (jedna miękkość wszędzie; plan awaryjny).
- ZOSTAJE: dach tarasu, okręty, estakady, pasaże i drzewa jako rzucające cień; zakamarki w poście.

## Etapy 5 i 6 — odpowiednik Nanite, zaraz po świetle ringu

Zlecenie dla osobnej sesji i wynik rozpoznania: `ZLECENIE-nanite-ringu-2026-12-23.md`, `nanite-rozpoznanie/`.

Stan na 2026-12-22 (`assets/porty-c.glb`, `assets/terra-nova/orbita-21.glb`): `R01-Arc` to jedna siatka 521 tys. trójkątów,
`R01` 238 tys., `R01-Tunel` 72 tys. Zespoły ringu mają 5–30 tys. trójkątów, najlepszy model domu 1728. Listy miasta układa
procesor: 4–6 ms na przebudowę, w porcjach. Rysunki pośrednie są już w grze (`worldSkinBatch.js`, `woksele/obraz.js`).

1. POMIAR: ile trójkątów i pikseli liczy się na darmo w `ALEJA`, `CENTRUM`, `DZIELNICA` i w doku R01. Od wyniku zależy,
   czy zaczynamy od miasta, czy od stoczni.
2. ODSIEW NA KARCIE (etap 5): kadr i piramida głębi z poprzedniej klatki, rysunek pośredni na poziom szczegółowości.
   Progi z `lodDomow21.js` i przenikanie zostają, znika układanie list na procesorze.
3. GRUPY TRÓJKĄTÓW (etap 6): narzędzie w Node tnie modele na grupy ok. 128 trójkątów i liczy uproszczenia ze wspólnymi
   brzegami. Pierwszy kandydat to `R01-Arc`, potem `R01`, wieże i przęsła.
4. GĘSTSZE MODELE z Blendera dopiero po 3. Sam podział nie dodaje szczegółu, pozwala go tylko dodać bez kosztu z daleka.

WYNIK POMIARU (2026-12-23, `nanite-rozpoznanie/pomiar.md`): ograniczają piksele, nie trójkąty. Użytkownik wybrał start od stoczni, przebieg głębi doku R01 jest
zrobiony (D01 1,90 → 0,94 ms). Odsiew do kadru dałby ok. 0,2 ms w mieście, grupy trójkątów przy dzisiejszych modelach prawie nic. Dalsza kolejność czeka na decyzję.

Ryzyko: drobne trójkąty z daleka migoczą bez łączenia klatek (etap 4), więc próg grupy trzymamy powyżej ok. 1 piksela
błędu i oceniamy w ruchu. Zniszczenia wymagają zgodności z `montazTN.js` (część = zakres indeksów): grupa należy do
jednej części. Moduł nie zakłada planu ringu, żeby przyjął też miasta na planecie i okręty.

## Powierzchnia planety — po ringu

Użytkownik 2026-12-22: „nie zapomnij o planecie - na powierzchni tez sie bedzie dzialo - moze potem”. Kolejność poniżej
to propozycja, termin do jego decyzji. Kierunek rozgrywki na powierzchni (ostrzał, desant, RTS) opisał wcześniej.

Stan na 2026-12-22: scena planety (`dema/planeta-seamless/`, `src/gra/planeta21/`, `src/3d/ziemiaLot/`) ma cień gór
(`cienGor`) i przyciemnienie nieba z wysokości grzbietów (`pasma.js`). Światła odbitego nie ma. Światła walki doszły
2026-12-23 (punkt 1).

1. ŚWIATŁA WALKI na gruncie, roślinach, wodzie, skałach i budynkach: ZROBIONE 2026-12-23, F2 „Światło wybuchów na planetach”
   (nowe / dawne) czeka na ocenę użytkownika. Wspólny wzór jest w `src/3d/swiatloWalki.js`, planetarna część w
   `dema/planeta-seamless/walkaTSL.js` i `cienWzgorz.js`. Zasady i pułapki: reguła `planeta-seamless`.
   - Ring liczy to samo co przedtem: WGSL 14 z 15 materiałów różni się tylko kolejnością i nazwami uniformów, w jednym
     wariancie (bez adresu w planie) znikły trzy nieużywane zmienne.
   - KOSZT KARTY przed przeglądami (RTX 5080, 2560 × 1440, nowe i dawne na zmianę w jednym uruchomieniu, różnica median). Bez wybuchów od −0,02
     do +0,02 ms. Trzy błyski naraz: ruiny 0,19, Mars 0,07, Luna 0,03, pustkowie 0,03, las 0,13, łąka 0,08, trawa z bliska 0,15,
     korony z bliska 0,23, góry 0,03, woda 0,04 ms. Klatka, w której liczy się mapa cienia wzgórz: 0,04–0,07 ms więcej.
   - Pierwsza wersja liczyła światła w pikselu i kosztowała w lesie 0,48, w ruinach 0,60 i w trawie 0,33 ms. Przeniesienie
     pętli do wierzchołka dało liczby wyżej przy tym samym obrazie.
   - Czas wczytania gry z mapą cienia wzgórz i bez niej (4 starty na zmianę): 87–93 i 89–91 s, bez mierzalnej różnicy.
   - PO PRZEGLĄDACH (2026-12-23, wieczór). Wybuchy okrętów, zniszczenia kadłuba i reflektory świeciły w płaszczyźnie z = 0, więc nad
     planetą nie dawały nic. Teraz stoją przy okręcie, a wybuch śmierci ma nad planetą kulę ognia z gazu zamiast kilku iskier.
     Cień wzgórz zna krater i bruzdę po okręcie, a parę błysków w jednym miejscu traktuje jak jedno światło. Pocisk poznaje po
     prędkości, bo przy 240 klatkach na sekundę mapa liczyła się co klatkę jego lotu. Średni kierunek pozostałych błysków ma
     najwyżej długość 1 (smuga na wodzie była 4–15 razy za jasna).
   - RING po poprawkach: WGSL 15 materiałów identyczny z tym sprzed przeglądów, a kadr `CENTRUM` z salwą różni się od kodu z HEAD
     tylko autami na jezdniach (0,48% pikseli, tyle samo co ten sam przebieg 20 klatek później).
   - GRUNT W MNIEJSZEJ SKALI rysuje siatkę dwa razy i oba wierzchołki liczą światła. Zostaje tak: salwa kosztuje w ruinach 0,188 ms
     w najlżejszym stopniu i 0,194 ms w pełnym.
   - KRATER w cieniu wzgórz sprawdzony w grze na Lunie: błysk 90 m pod dawnym gruntem oświetla ściany, a przez szczerby wału światło
     pada pasami. Mapa sięga 0,74 zasięgu światła (było 0,62) i gaśnie szerzej, bo cień wału kończył się widoczną linią.
   - KOSZT PO POPRAWKACH (te same warunki, `planeta-swiatlo-walki.mjs`, 12 miejsc w nocy i w dzień). Bez wybuchów od −0,02 do +0,02 ms. Trzy błyski naraz: korony z bliska 0,23, ruiny 0,17, trawa z bliska 0,16, las 0,13, łąka 0,08,
     Mars 0,06, woda 0,04, góry, Luna, Wenus i zielone miejsce na Marsie po 0,03 ms. Pierwsza wersja poprawek kosztowała w koronach
     0,31 ms: cień liczy się teraz bez pierwiastka i z gotowego położenia światła (`l.poz`).
   - REFLEKTORY OKRĘTU świecą na grunt stale: do 0,02 ms, a nad ruinami 0,05–0,13 ms (pomiar zaszumiony, obok działała gra użytkownika).
     Przed pominięciem gruntu poza stożkiem było tam 0,2–0,36 ms.
   - NOWY LAS I TRAWA PLANETY 21 (`gestyLas.js`, `trawa.js`, w `main` od 2026-12-24) dostały to światło 2026-12-25. Liczy je kernel raz na kępę,
     drzewo i zagajnik, a nie wierzchołek. Karta, noc, trzy błyski / Gungnir / bomba atomowa: trawa z bliska 0,10 / 0,11 / 0,13, korony z bliska
     0,12 / 0,13 / 0,15, las 0,15 / 0,16 / 0,20, łąka 0,12 / 0,14 / 0,18 ms. Bez świateł od −0,01 do +0,01 ms, a „dawne” i „nowe” różnią się
     najwyżej o 1/255. Same reflektory okrętu kosztują nad lasem 0,075, a nad łąką 0,05 ms. Dawne rośliny pod przełącznikiem mają ten sam
     obraz co przedtem: trawa 0,16, las 0,14, łąka 0,10 ms. Koron z bliska ten przebieg nie rozstrzygnął: mediana 0,07, a 10% najkrótszych
     klatek 0,19 ms (wcześniej 0,23).
   - OSTATNI PRZEBIEG na końcowym kodzie (2026-12-25, 12 miejsc w nocy i w dzień, z prawdziwą baterią, śmiercią okrętu, rozerwanym silnikiem i bombą):
     bez usterek, 0 pipeline'ów w klatce, 0 błędów konsoli. Trzy błyski: ruiny 0,17, woda 0,08, góry 0,06, Mars 0,05, pustkowie i zielone miejsce
     na Marsie 0,04, Luna 0,03, Wenus 0,02 ms. Reflektory nad ruinami 0,05 ms, w innych miejscach bez lasu do 0,03 ms.
   - RING na dzisiejszym `main` (dworzec, miasto rozrywki): kadr `CENTRUM` z salwą różni się od kodu z HEAD tylko autami (0,46% pikseli, tyle samo
     co ten sam przebieg 20 klatek później), a światło walki kosztuje 0,414 ms wobec 0,416 ms.
2. MIASTA. Miasto stoi, więc niebo i noc można wypiec jak na ringu, osobno dla każdego planu miasta. Kernele biorą dziś
   wymiary i zawijanie planu ringu na stałe, więc to ma być parametr. Zburzony budynek wymaga przeliczenia kawałka
   wokół siebie (okno odbić już liczy się porcjami kolumn).
3. TEREN. Powierzchnia jest za duża na jeden wypiek. Potrzebne jest okno wokół oka: widoczność nieba w dolinach i odbicie
   od stoków z tej samej mapy wysokości, z której korzysta `cienGor`.
4. ETAPY 3–6 piszemy od początku także dla planety. Kaskady cieni, GTAO, łączenie klatek, odsiew na karcie i grupy
   trójkątów należą do Core3D i nie mogą zakładać planu ringu.
