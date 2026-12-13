---
paths:
  - "src/game/cityPlan/grunt/**"
  - "src/3d/miasto/**"
  - "dema/drogi-miasta.html"
  - "dema/drogi-miasta.js"
  - "dema/budowa-miasta.html"
  - "dema/budowa-miasta.js"
  - "dema/budowa-miasta/**"
  - "tests/budowaNaPlanecie.test.mjs"
  - "dema/miasto-razem.html"
  - "dema/miasto-razem-panel.js"
  - "scripts/webgpu/drogi-zrzuty.mjs"
  - "scripts/miasto/**"
  - "tests/gruntMiasta.test.mjs"
  - "tests/ukladPlan.test.mjs"
  - "tests/gestoscMiasta.test.mjs"
  - "dema/miasto-lot/**"
  - "tests/miastoLot.test.mjs"
  - "dema/budynki-miasta/**"
  - "tests/zabudowaLukow.test.mjs"
  - "tests/giecieBudynkow.test.mjs"
  - "tests/poziomyZabudowy.test.mjs"
---
# Grunt i drogi miasta w 3D, strona złożona z osiedlami (moduł + dema, niewpięte)

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Stan i zasady w czasie teraźniejszym.

## Stan (2026-12-05)

- Z planu miasta (`plan-miasta`) czysta funkcja `gruntMiasta(plan, { okno, bezTerenu })` (`src/game/cityPlan/grunt/`,
  bez three, DOM, Math.random) liczy SIATKI w kawałkach 1 km (warstwa 'grunt' — przyjmuje cień, 'estakady' — rzuca)
  i DANE dla późniejszych modułów: `pasy` (osie pasów ruchu z kierunkiem, prędkością, `nastepne`), `laczniki`
  (skrzyżowania: prosto / prawo / lewo / zawróć; węzły: zjazd / wjazd), `chodniki` (krawężnik i linia zewnętrzna,
  szerokość, klasa, strefa — pod propy), `przejscia`, `liniaStopu`, `filary`, `torKolei`, `wiadukty`, `lacznice`,
  `polaczenia`.
- Obraz: `src/3d/miasto/gruntMiasta3D.js` — `utworzMaterialGruntu({ rodzaje })` (jeden MeshStandardNodeMaterial, TSL;
  albedo z tabeli rodzaju × szum świata, wzory z (s, t), noc z `uNoc`), `zbudujSiatkiGruntu(dane, material)`. Moduł nie
  importuje src/game i nie czyta window / DOM.
- Pokaz dróg: `dema/drogi-miasta.html` (adres jak mapa planu + `?kadr=centrum|wezel|skrzyzowanie`, `?noc=1`,
  `?pochylenie=55`, `?zoom=`); własny WebGPURenderer, kamera ortograficzna pochylona, słońce z cieniem, post jak gra.
- STRONA ZŁOŻONA `dema/miasto-razem.html` (= `drogi-miasta.html?osiedla=1`): grunt i drogi + osiedla strony budynków
  (`dema/budynki-miasta/miasto.js`) z planu — `ukladMiasta(…, { plan })`, `zbudujMiasto({ rekord, plan, grunt: false,
  kliny })`; scena dema statków (jak strona budynków), cień za oknem zabudowy, kamera 40° jak gra, kadry centrum /
  arteria / węzeł / nabrzeże / skrzyżowanie / rondo. Widok (grupa panelu): Miasto albo PLANSZA KSZTAŁTÓW
  (`?plansza=1`) — strefy `planszaStref.js` z gruntem `gruntPlanszy` (bruk, chodnik 6 m, krawężnik i płyta po
  obrysie) i zabudową `ukladPlanszy` (`dema/budynki-miasta/uklad.js`, `zbudujMiasto({ uklad: ({ lz }) => … })`);
  kadry: cała plansza i każda strefa z bliska. Wybór PRZYCISKAMI w panelu `dema/miasto-razem-panel.js` (klik = ten sam
  adres z nowym parametrem i przeładowanie; `?panel=0` — bez panelu, harness): budynki `lz` (domyślnie — budowle
  łączone z kupionego generatora, wieże `ccg` w klinach) albo stare osiedla (`lz=0`, frakcja `zestaw`, wieże `ccg`),
  kliny (wieże / bruk), widok (miasto / plansza kształtów), układ miasta, wielkość, położenie, ziarno. Nowy
  przełącznik = grupa w `GRUPY` panelu.
- Katalogi modeli (`dema/budynki-miasta/modele/`, `ccg/`, `lz/`) nie są w repozytorium — strona złożona potrzebuje ich
  na dysku; testy czytają migawki z `tests/helpers/` (`lzSpis.json`, `pokrycieKlockow.json`).
- LOT BELLATOREM (2026-12-05, stan DOMYŚLNY strony złożonej; panel „Statek”: Bellator — lot / Bez statku, `?statek=0`;
  moduły `dema/miasto-lot/`, ładowane dynamicznie tylko na stronie złożonej): pancernik Terra Novy z gry nad miastem.
  OBRAZ (`bellator.js`): kadłub z pliku gry `assets/ships3d/pancernik-tn*.glb` (loader `parseShipGlb` / `ShipGlbBuilder`,
  materiał modeli gry `createShipMaterial({ shade: true })`, paleta `SHIP_GLB_PALETTES.tn`; bez haków Core3D), poziomy
  pełny (`_pelny`, w tle) / LOD0 / LOD1 / LOD2 wg długości na ekranie (`PROGI_LOD`, histereza) — podmiana `geometry`,
  ten sam pipeline; 21 wież gry w gniazdach z raportu eksportu Blendera (`gniazda.js`: Tempest Mk II, Helios PD, Grad /
  Cruise, w osi Yamato L; klasa `Turret` dema Atlasa, modele z Blendera dla `tempest2` / `yamato2`, skala klasy L =
  barbety modelu), wieże idą za gruntem pod kursorem; strugi czterech dysz MAIN (wyloty dzwonów z pliku: x −310,4 /
  −288,4) — kwad na osi dyszy obrócony do kamery, paleta „wodór”, moc z modelu lotu. LOT (`lot.js`, czysty): napęd gry
  `createDriveTransmission({ hullClass: 'battleship' })` (tabela `terran_battleship`) + regulator, hamulec, automat
  retro, opór i dopalacz jak `physicsStep` gracza; oś pionowa Spacja / C (jak w planie gry) z utrzymaniem wysokości; krok 60 Hz,
  obraz interpoluje. Strona (`drogi-miasta.js`): kamera za okrętem (punkt kamery = okręt, `widok.z`; dalsza płaszczyzna
  `far` o z / cos dalej), zoom kółkiem płynnie wokół okrętu, kadry panelu przenoszą okręt, okno zabudowy = pół przekątnej
  widocznego gruntu + zapas (krok 500 m, do 7 km) wokół gruntu w środku kadru, mapa cienia co klatkę, licznik lotu na
  dole (`#lot-hud`). Budynki nie zatrzymują okrętu (przelatuje przez bryły) — zderzenia, strzelanie i zniszczenia: etap 2.
- ZABUDOWA ŁUKAMI — BUDYNKI GIĘTE (2026-12-06, stan DOMYŚLNY; panel „Zabudowa łuków”: Budynki gięte po łuku / Dawna
  (wieże), `?luki=0`): strefy nieregularne PRZY ŁUKACH planu (`strefaPrzyLuku` w `uklad.js` — ramka reszty bliżej
  środka ronda niż większa półoś + 80 m, koła węzła niż promień + 125 m, placu niż droga placu + 80 m; stolica: 99 stref),
  a na planszy kształtów każda strefa, zabudowują się `zabudujStrefeLukami`
  (`src/game/cityPlan/zabudowaLukow.js`, reguła `plan-miasta`): pierzeja z ELEMENTÓW (proste szeregi z kupionego
  generatora `lz-pz-<L>-<klasa>`, L 24 / 32 / 44 / 60 / 80 m frontu, klasy `n` kamienice 4–8 pięter, `w` 8–14 z trzonem
  z ekranami, `h` pary smukłych wież 22–40 pięter dla pierścieni wewnętrznych; rodzaj `pierzeja` w spisie `lz`, pola
  `klasa` i `luk` { yF, xMin, xMax }) wygięta po linii zabudowy — łuk ronda (elipsa), koło, zaokrąglone narożniki —
  kolejne rzędy po obrysie odsuniętym w głąb (koło i elipsa: pierścienie współśrodkowe z promienistymi BRAMAMI = osiedle
  okrągłe), wieże `ccg` w środku. Pozostałe strefy nieregularne miasta — jak dotąd (`zabudujStrefe`; strażnik „reszta
  układu bit w bit” w `tests/zabudowaLukow.test.mjs`). Pomiar 2026-12-06 (stolica, 1600 × 1000): budowa strony bez
  zmian (osiedla ~3,7–4,1 s), kadr ronda 62 rysunki, 1,8 mln trójkątów (dawniej 2,9 mln — wieże zastąpione niższą
  pierzeją), pipeline'y w klatce 0. OBRAZ: gięcie w materiale (`materialCcg(…, { giecie: true })`,
  rekord instancji partii giętej dłuższy o `iBmC` = (κ, yF, 0, 0) — `utworzPartie(…, giecie)` w `miasto.js`), wzór
  `src/game/cityPlan/giecieBudynkow.js` (x — długość łuku wzdłuż frontu, y − yF — odsunięcie po normalnej, normalne
  obrócone o κ·x). ZNISZCZENIA BUDYNKÓW GIĘTYCH (prośba użytkownika 2026-12-07 „Tak, dorób”; `zniszczenia.js`, BUDYNKI
  GIĘTE w nagłówku): pozycja z `luk` i odchyłką gięcia > 0,1 m to budynek gięty (b.luk, b.kappa, b.yF; stolica ~21,3 tys.),
  szablon wokseli na wygiętych pozycjach z wątku budowy (klucz model + przedział krzywizny — węzły ≤ 0,1 m od dokładnego
  gięcia; ~1200 kluczy, najczęstsze — narożniki kwartałów na łuku 42 m; z góry do 2 km od okrętu, dalej na żądanie; reguła `woksele-zawalen`, „Miasto lotu Bellatorem”),
  rama obrazu i kawałki siatki gięte w spoczynku jak instancja (`kawalkiBudynkow.js`: x_i + F_i · J_i⁻¹ · (g(p) − g(r_i))),
  geometria po stronie CPU przez odgięcie (`promien.js`: kursor, wysokość, pudła domina i taranu), przewrót wieży po łuku,
  przewroty bez solvera z gięciem (`przewrotyDalekie.js`, rekord + `iPrD`). Modele pierzei są w atlasie skóry, więc dalekie
  miasto rysuje je pudłami (proste — z daleka bez różnicy).
  Modele: wypiek `wypiek_lz.py … luk=1 ciecie=4` (bez płyty kwartału, jeden cokół sklepów na szereg, bryła cięta pionowo
  co 4 m), plany `plany_luk.py`, kolejka `wypiecz_luki.sh` — `.tmp/blender/miasto-ccg/` (README tam).
- ZNISZCZENIA BUDYNKÓW GIĘTYCH — szczegóły (silnik wokseli: `src/3d/woksele/szablon.js` — opcja `giecie`, `solver.js` —
  flaga `zginLuk`; przy obu notatki `AGENT:`, reguła `woksele-zawalen` jest pełna — limit rozmiaru):
  - Pula budynków miasta (`zniszczenia.js`) bierze też elementy pierzei GIĘTE po łuku (zabudowa łukami, kwartały poziomów
    1–2). SZABLON GIĘTY (`szablonBudynku(…, { giecie: { kappa, yF } })`, wątek budowy): układ,
    kolumny, części, ijk i kolejność węzłów jak w prostym modelu, a wypiek (`zbuduj`: R0 i L z pozycji, statyka CG,
    sprężenie) idzie na pozycjach węzłów WYGIĘTYCH (wzór `wygnijPunkt` z `giecieBudynkow.js`, kopia w `wygnijWezel` —
    moduł renderu nie importuje gry; zgodność pilnuje `tests/wokseleBudynkiGiete.test.mjs`). Wynik dokłada `posModelu`
    (pozycje w prostym modelu — dane obrazu i kawałki), `w.katWiazan` (κ · x środka wiązania; `pula.dopisz` pisze kąt
    wiązania = obrót budynku + katWiazan, więc kierunek projektowy sprężenia idzie po łuku) i `w.b0Luk`.
  - KRZYWIZNA SPOCZYNKOWA (flaga solvera `zginLuk`, tylko pula miasta): sprężyny zginania linii osi x liczą się od
    |b| = b0 środka linii (pole stanu stałego st1.z węzła — dawniej nieużywana „jasność”; `dopisz` pisze `b0Luk`), energia
    (kB/2)(|b| − b0)². Bez niej linie ciągnęły do prostej i element o promieniu ≤ 60 m rozsypywał się sam (wzorzec CPU:
    44-n przy 1/42 — 92 z 208 bitów zerwanych w 3 s); z nią i ze statyką na wygiętych pozycjach elementy n / w / h / m przy
    skrajnych gięciach stoją (≤ 0,13 m po 2 s, zero zerwanych). Bez flagi WGSL kerneli bajt w bajt jak dotąd. Wzorzec CPU
    czyta `w.b0Luk` tak samo.
  - KONTAKT W ELEMENTACH PIERZEI (`konce` = { xMin, xMax, szczelina } szablonu, `przytnijKontaktyKoncow`): sfera kontaktu
    węzła nie sięga dalej niż pół szczeliny (0,3 m) za koniec elementu, w giętym × skala wzdłuż frontu; ściśnięty tył
    (κ > 0) — sfera ≤ s · dx · 0,99 − 0,05 (węzły co drugą komórkę łuku 42 m stoją ~9,3 m od siebie, sfery do 9,9 m:
    wieża `h` odpychała sama siebie i wybuchała). Sąsiednie elementy kwartału stoją 0,3 m od siebie — bez przycięcia dwa
    obudzone odpychały się przy pobudce.
  - OBRAZ BUDYNKU GIĘTEGO (`dema/miasto-lot/kawalkiBudynkow.js`): kawałek siatki = x_i + F_i · Fs_i⁻¹ · (g(p) − g(r_i)),
    g — gięcie dokładnym κ instancji, Fs_i — rama węzła W SPOCZYNKU tak, jak liczy ją kObraz: kolumna x z cięciwy do sąsiadów
    (koniec elementu — kąt κb·(r.x ± dx/2)), y — promień łuku, z — pion, osie bez wiązań z iloczynu wektorowego albo rzutu
    ramy startowej. Shader odtwarza ją w postaci zamkniętej z maski wiązań osiowych węzła w spoczynku (dane obrazu
    [2i + 1].z — w mieście wolne; `wpiszObraz` w `zniszczenia.js`) i κb przedziału szablonu (rekord `iKaw.w`). Sam obrót
    i skala zamiast pełnej ramy dawały przy łuku 42 m średnio 0,8 m (do 5 m w węzłach bez wiązań pionowych); z ramą
    spoczynkową w Node ≤ 2 cm, w przeglądarce pobudka narożnika w zbliżeniu 2,4 px/m zmienia 0,003% pikseli > 24/255
    (prosty budynek 0,014%). Rama startowa w `wpiszObraz`: obrót κb·x, skala s (kObraz zastępuje ją od pierwszego kroku).
- POZIOMY ZABUDOWY (2026-12-06, stan DOMYŚLNY miasta w trybie `lz`; panel „Poziomy zabudowy (miasto)”: Według dzielnic /
  Bez poziomów (dawne), `?poziomy=0`; reguła `plan-miasta`, `poziomyZabudowy.js`): `ukladMiasta` liczy poziom miejsca
  (`poziomyMiasta`: centrum = koło placu planu do `rCentrum`, bez planu — kapitol + zapas zespołów; `rhoSrednia` =
  (pas + 1) / 2). Poziomy 1–2: pełne oczka to kwartały z elementów pierzei (`szablonKwartalu` — blok obwodowy: dwa pierścienie
  kamienic z zaokrąglonymi narożnikami i element w środku; odmiana z haszu oczka, obrót 0 / π — `pozycjaZSzablonu`),
  w `budowleLaczone` bez budowli wielkich; poziom 3: kwartały wieżowe `lz` bez
  budowli wielkich; poziom 4: jak dawniej (centra, megabudynki, landmarki). Strefy nieregularne — KAŻDA zabudową łukami
  z klasami poziomu (wieże od 3; na 1–2 rzędy idą do środka strefy). Stolica: ~39 tys. pozycji (elementy n 16,8 tys.,
  w 17,3 tys., h 3,0 tys., m 243; kwartały wieżowe 1479, megabudynki 78, centra 34, landmarki 6, wieże `ccg` 67; wg
  poziomu 1 — 13,6 tys., 2 — 19,6 tys., 3 — 3,5 tys., 4 — 2,4 tys.), układ ~2–3,8 s w Node (jak bez poziomów). Pomiar
  2026-12-06 (strona, 1600 × 1000): osiedla 2,9 s, od startu 10,2 s, kadr Poziom 2 — 6,6 tys. instancji, 3,5 mln
  trójkątów, 61 rysunków, CPU renderu ~1 ms; pipeline'y w klatce 0. Kadry `poziom1`…`poziom3` (przyciski
  „Poziom 1–3”, klawisze 7–9): dzielnica poziomu z największą liczbą budowli; poziom 4 — kadr Centrum. PLANSZA POZIOMÓW
  (panel „Widok”: Plansza poziomów, `?plansza=2`, `strefyPoziomow` w `planszaStref.js`): pełny blok, łuk ronda i koło
  w czterech kolumnach (strefa ma `poziom` i `grupa` p1…p4; `ukladPlanszy` z `s.poziom`, na MEGA co trzecie oczko
  landmark); kadry `poziomy` i `p1`…`p4` — zbliżenie na łuk ronda poziomu (strefa z `zblizenie`, `kadrPlanszy`). Elementy MEGA: na razie jeden gięty (`lz-pz-96-m`, 445 m);
  64 i 130 m czekają na wolną pamięć (wypiek ~1,8 mln trójkątów źródła zjadał ~5 GB wolnej pamięci).
- Niewpięte: propy, ruch pojazdów, budowle szczególne na działkach (zastępczo kwartały), planeta, gra.

- WYPEŁNIENIA MIĘDZY BUDYNKAMI (2026-12-07, stan domyślny; panel „Między budynkami”: „Bez (dawne)” = `?wypelnienia=0`,
  dawna szara płyta): plan w czystym JS `src/game/cityPlan/wypelnienia.js` (`wypelnieniaMiasta(uklad, { katalog, ziarno,
  plan, kamera })`), obraz — nawierzchnie w siatkach gruntu (`zbudujSiatkiGruntu`, ten sam materiał gruntu) i propy
  z Blendera `dema/budynki-miasta/wypelnienia3D.js`. Co powstaje:
  - TRAWNIK pod oczkiem kwartału z elementów i pod strefą łuków poziomów 0–2 (pasy koszenia wzdłuż kwartału), PŁYTY pod
    strefą poziomu 3–4; CHODNIK (fartuch 3 m z płyt, wygięty jak budynek) za tyłem i szczytami każdego elementu pierzei,
    przed frontem tylko rzędu wewnętrznego (front rzędu 0 stoi przy chodniku ulicy),
  - MIEJSCA w wolnych kołach: PLAC ZABAW (miękka nawierzchnia w 12 klinach morska zieleń / indygo, jasna podłoga pod
    kopułą-geodą albo wieżą z rurą zjeżdżalni, huśtawki, piaskownica, bujaki, obręcz z neonem — nocą emiter HDR),
    PLAC (kamień w pierścieniach, fontanna albo rzeźba świetlna, ławki na łuku, latarnie z pierścieniem, od r 12 m
    pierścień drzew w kratach z ławkami), OGRÓD (altana ze stołem, donice, żywopłoty), BOISKO (prostokąt 26 × 14,
    20 × 11 albo 16 × 9 m z liniami — nocą neon, barierki, latarnie, ławki, gracze; oś wzdłuż najbliższej ściany);
    ŚCIEŻKI z płyt od miejsca do najbliższego chodnika budynku albo brzegu (ulicy), na nich ludzie; DRZEWA (odstęp
    ≥ 7 m, ≥ 4 m od ściany, ≥ 4,2 m od brzegu obszaru),
  - ZAGĘSZCZENIE (prośba użytkownika 2026-12-07, § „Decyzje”): KĄCIKI — małe płyty z zestawem propów w pasach przy
    chodnikach (płyta dotyka chodnika budynku, ścieżki albo brzegu): skwer, stolik, automaty, kiosk, lądowisko drona,
    ładowarka z robotem, recykling, technika, tablica, ogródek, pomnik, mały plac zabaw (losowanie z wagami, płyta na
    miarę zestawu); MEBLE na chodnikach przy budynkach co ~8 m (niskie lampy, ławki, kosze, hydranty, automaty, słupki,
    ludzie; przodem od ściany); RABATY kwiatowe na trawnikach (wzór gruntu `rabata`, cztery motywy barw, część wokół
    drzew; nocą kwiaty lekko świecą) — w parkach rzadko i tylko przy alejkach (inaczej „konfetti”). Rejestr zajętej
    ziemi (`Zajete`) pilnuje, żeby nic na siebie nie wchodziło: miejsca → ścieżki → meble → kąciki → drzewa → rabaty.
  - PARKI planu (działki `park`; grunt `park` zostaje): plac w środku, place zabaw i ogrody, aleje do ulic, zagajniki
    (szum wartości — łąki między nimi); WYSPY ROND: pomnik (rzeźba świetlna w skali) na kamiennym kole, dwa pierścienie
    drzew.
  - Układ (`uklad.js`) zapisuje `wypelnienia` = { kwartaly (oczko, obrót, poziom, klucz szablonu), strefy (kształt,
    poziom), szablony (elementy w układzie oczka) }; kwartał z szablonu liczy wolną ziemię RAZ na szablon i obrót.
  - Propy: partie na węzeł `prop__*` zestawu `dema/propy-miasta` (materiał propów bez lamp analitycznych, `uNoc` jak
    grunt), OKNO wokół kadru (pół przekątnej × 1,3, do 7 km; przeliczenie po wyjściu kadru z okna albo zmianie pasma
    szczegółu), prop od zoomu, przy którym ma ≥ 3 px, drzewa poniżej 1 px/m — bryła korony (20 trójkątów).
  - Stolica po zagęszczeniu: ~380 tys. propów (180 tys. mebli, 45 tys. drzew, 26 tys. kącików), 72 tys. rabat;
    w oknie kadru do kilkunastu tysięcy, ale małe propy rysują się dopiero z bliska (≥ 3 px); liczenie ~3 s pod
    kurtyną (mapa odległości stref, plan, nawierzchnie). GPU na kadrze poziomu 1 (1600 × 1000): 0,93 ms bez wypełnień,
    1,32 ms z nimi.

- LASY I GATUNKI DRZEW (2026-12-07, stan domyślny; panel „Drzewa i lasy”: „Dawne (trzy drzewa, pola)” = `?lasy=0`):
  - ZESTAW DRZEW `dema/propy-miasta/modele/drzewa-neon.glb` + `.json` (umowa `drzewa-1` — `dema/propy-miasta/README.md`):
    30 pozycji (gatunek-wariant) × 3 poziomy szczegółu z jednego opisu drzewa (LOD0 model 160–540 trójkątów, LOD1
    70–200, LOD2 gładka bryła korony 20–32). Z własnego generatora w Blenderze: dąb ×3, brzoza ×3, topola ×2, świerk ×3,
    sosna ×3, krzew ×3, podszyt ×3, runo ×4 (kłoda, pniak, głaz, suchy pień); PRZEROBIONE Z DODATKU EASY TREE: buk ×4
    i suche drzewo ×2 (szkielet gałęzi z atrybutów siatki dodatku → rury low-poly, położenia liści → kępy k-średnimi).
    Skrypty poza gitem: `.tmp/blender/drzewa-miasta/` (README; Blender bez okna, most na porcie 47981).
  - ROZMIESZCZENIE `src/game/cityPlan/lasy.js` (czysty JS): `mapaLasow(plan)` — MAPA POKRYCIA TERENU (raster 20 m na
    kawałkach terenu warstwy gruntu; kanały las / łąka / drzewostan / wiek): las tylko za obrysem (pas łąki 40 m; oczka
    planu wystające za obrys należą do miasta), ≥ 15 m od wody, poza korytarzami dróg i kolei (test dokładny pnia
    `wolnyPien`), plamy z fBm (próg z kwantyla — udział 0,58; po polanach i skraju ~0,5 lądu za obrysem), polany, miękki
    skraj. `drzewaKomorki(mapa, katalog, kx, ky)` — czysta funkcja komórki 192 m (siatka 32 × 32, rozrzut na całe
    oczko): gatunek z drzewostanu (bór ↔ mieszany ↔ liściasty) i skupisk, skraj — brzozy, niższe drzewa i krzewy;
    w lesie podszyt i runo; RANGA HIERARCHICZNA — prefiks listy posortowanej po randze = las równomiernie przerzedzony.
    Gatunek ze `skala` (buk, suche, runo): wysokość = wysokość MODELU wariantu × skala, nie wspólny przedział gatunku.
  - MIASTO: `wypelnieniaMiasta(…, { gatunki })` — trawniki kwartałów i stref (gatunek dominujący obszaru, promień korony
    ≤ 5,4 m), parki (zagajniki gęstsze — odstęp 6 m, skupiska gatunków, krzewy na skraju, podszyt), wyspy rond (jeden
    gatunek na pierścień) dostają `rodzina: 'las'`; `gatunki: null` → wynik jak bez lasów (test). Drzewa „w kratach” na
    dużych placach zostają propem `drzewo`.
  - OBRAZ `dema/budynki-miasta/lasy3D.js`: jeden lekki materiał TSL (rekord instancji 8 liczb; kołysanie wiatrem
    × `COLOR_0.B`; światło nieba jak propy, nocą × 2,4), na pozycję katalogu JEDEN bufor instancji i trzy siatki LOD.
    Poziom jest globalny z zoomu (kamera ortograficzna): LOD0 od 5 px/m, LOD1 od 2,2, LOD2 niżej; poniżej 1,5 px/m
    PRZERZEDZENIE f = (zoom / 1,5)² przez prefiks rangi (korony × min(1,8; 1/√f)), poniżej 0,3 px/m drzewa lasu
    wyłączone. Komórki liczą się leniwie w budżecie 3 ms klatki (okno = widok + 35%), rysowany prostokąt = widok + 8%.
  - GRUNT POD LASEM: `utworzMaterialGruntu({ pokrycie: true })` + `ustawPokrycie` — mapa jako tekstura RGBA8: łąka
    zamiast pól, pod lasem ściółka z mchem, a z daleka (piksel 1,2–2,5 m) BARWA KORON z kopułami i plamistością 25 m.
  - Liczby (stolica, 1600 × 1000): mapa 0,24 s; kadr lasu przy 1,6 px/m — 17 tys. drzew, 0,45 mln trójkątów,
    +26 rysunków, GPU 0,70 ms (to samo miejsce bez lasów 0,53); parki i centrum bez różnicy. 5120 × 1440, najgęstszy
    las: szacunek do ~3,8 mln trójkątów lasu (LOD1 przy 2,2 px/m). Lot 1440 j/s nad lasem: komórki zawsze gotowe,
    przepisanie okna ~0,5 ms, pipeline'y w klatce 0.
- STYL TERRA NOVA W MIEŚCIE ZŁOŻONYM (2026-12-09, nie domyślny; panel „Styl miasta”, `?zabudowa=tn`, tylko tryb `lz`;
  bez parametru strona bit w bit): przekład układu `src/game/cityBuilder/terraNovaMiasta.js` (`ukladTerraNovy`, hak
  `zbudujMiasto({ przeksztalcUklad })`, pozycje `tn` bez partii `miasto.js`): pełne oczka — wzorce
  `zabudujStrefeBudowy` strony budowy, ulice handlowe przy arteriach i połowie odcinków alei (24% oczek), elementy
  łuków w miejscu z gięciem, megaramię → 6 budowli po tym samym łuku, wieże klinów → największy typ głęboki w rzucie;
  tylko budowle ze spisu `dema/budynki-miasta/tn2/spis.json`; `uklad.zrodlo` — kadry. Obraz: moduły strony budowy
  (`dema/budowa-miasta/budynki3D.js` z `tn1: true` + `dolozBudowleTn`, wspólny materiał `materialTn.js`, poziom
  szczegółu na egzemplarz, okno zabudowy przez `miasto.poOknie`, cień — prostokąt kadru). ZNISZCZENIA w tym stylu są
  wyłączone (panel chowa grupy): budowle tn-1 nie mają tekstur do „skóry”, kawałków siatki w materiale `ccg` ani partii
  `miasto.js` do chowania przy pobudce. Koszt: lot nad śródmieściem ~2× GPU megamiasta (bryła daleka tn-1 ma 0,9–3,7 tys.
  trójkątów). Liczby i dowody: notatka sesji `laczenie-stron-miasta.md`, arkusze `.tmp/miasto-razem/terranova/arkusze/`.
- LAS I WYPEŁNIENIA NA STRONIE BUDOWY (2026-12-09, domyślnie; przycisk „Las i wypełnienia: tak / bez (dawne)”, `?las=0`
  — dawna ścieżka kodu): `src/game/cityBuilder/lasBudowy.js` — pokrycie terenu z JEDNEJ wymiennej funkcji
  `pokrycie(x, y, out)` (podmiana w biegu `hak.pokrycieTerenu(fn)` — miejsce na teren planety), mapa w kształcie
  `mapaLasow` z polem `wolny`, MASKA ZABUDOWY (raster 4 m: drogi rodzaju 0 i 1 — grunt, most, pochylnia, wykop zjazdu
  z zapasem 8 m; tunel w pełni pod ziemią nie; strefy + 5 m; cokół cytadeli) → zmienione komórki lasu
  (`lasy3D.uniewaznij`, przeliczenie w budżecie klatki), tekstura gruntu pod lasem tylko w nich; cofnięcie polecenia
  przywraca las co do drzewa. Wypełnienia z propami w strefach mieszkaniowych, handlowych i biurowych:
  `gruntStrefy(…, { katalog, gatunki, handel })`, propy `wypelnienia3D` z `wszystkie` + `ustawPropy`, drzewa stref
  `lasy3D.ustawMiejskie`. Las jest tylko obrazem — niczego nie blokuje. Uproszczenia: zestaw propów tylko „neon”;
  w kamerze 3D jeden poziom szczegółu lasu na okno (drzewa tuż przed kamerą bywają bryłą korony).
- DRZEWA Z KARTEK NA STRONIE BUDOWY (2026-12-12, domyślnie przy lesie; przycisk „Drzewa: z kartek / dawne” — `?drzewa=dawne`
  to dawna ścieżka kodu, przeładowanie z tym samym miastem; „Korony: różnokolorowe / zielone” — uniformy, bez
  przeładowania): las liczy się jak dotąd (`lasy3D`: komórki, okno, przerzedzenie), ale pozycje dąb, buk, brzoza, topola,
  świerk i sosna (`GATUNKI_KARTEK` w `budowa-miasta.js`) rysuje `drzewaLiscie3D.js` — `lasy3D` z opcją `zastap` liczy ich
  rekordy i oddaje je po każdym przepisaniu (`poPrzepisaniu` → `ustawRekordy`: wysokość drzewa ze źródła, skala
  przerzedzenia, znacznik boru w odcieniu), a poziom szczegółu i kadr liczy moduł na egzemplarz z kamery (`widokKartek`,
  tylko po zmianie kamery albo rekordów; mapa cienia po zmianie postaci rzucającej cień, najwyżej co 250 ms). Suche,
  krzewy, podszyt i runo — dawne modele. BARWY KORON (`src/3d/miasto/barwyKoron.js`): paleta 8 barw (zielenie, złota,
  pomarańczowa, ruda, purpurowa) w plamach szumu ~70 m z domieszką egzemplarza — ta sama funkcja barwi korony liściaste
  z daleka na gruncie (`utworzMaterialGruntu({ barwyKoron: true })`); świerki i sosny — stała zieleń boru (dwa odcienie).
  Start z orbity: to samo przygaszenie światła nieba co dawne drzewa i wspólny uniform zaniku na skraju okna (`uSkraj`).
  Pomiar 1024 × 768: CPU renderu w kadrze lasu 4,3 ms (dawne 6,2), GPU drzew w próbie — kamera gry jak dawne (0,26 ms),
  kamera 3D 0,6–0,8 ms wobec 0,2–0,3 (kartki z wycinaną alfą); pipeline'y w klatce 0.
- PRZEMYSŁ TERRA NOVY NA STRONIE BUDOWY (2026-12-09, domyślnie; przycisk „Przemysłowa: Terra Nova — fabryki / dawne
  place”, styl strefy `terranova-przemysl` w stanie miasta): fabryki z generatora (umowa tn-1 § 10,
  `tn2/spis-przemysl.json` — `spisBudowliTn` czyta sumę spisów) na działkach frontem do drogi (`zabudowaPrzemysluTn`,
  `zabudowaBudowy.js`): rząd frontowy z kolejki programu poziomu (`PROGRAMY_PRZEMYSLU_TN`: 1 małe fabryki, 2 huta,
  3–4 kombinat 155,7 × 155,7 m), dopełnienie za działkami, szczelina 0,3 m, wariant pliku w `b.wariant` (sąsiedzi bez
  powtórzeń); łuki — działki na cięciwie, reszta strefy placem. Materiał `materialTn.js`: role 24–30 (żar, lampy
  ostrzegawcze, taśmy, szkło hal, plamy światła, pasy — z czasu strony `uCzasTn`); para — osobny materiał przezroczysty
  `materialTnPara` (zbudowany raz; trójkąty roli 25 w osobnym indeksie, siatka pary dzieli bufor rekordów partii,
  rozgrzewka `brylaParyTn`); fabryki podniesione o 5 cm (`iBmB.w` rekordu — plac budowli 0,12 m leżał pod płytą strefy
  0,155 m); granica kamery z wysokości bez pary (`hBezPary`). Decyzje użytkownika: strefa przemysłowa to same fabryki
  („fabryka produkuje, ma kominy”, mogą mieć mały przyzakładowy magazyn i animacje pracy); elektrownia i magazyn to
  osobne budowle poza strefą. Ruch suwnic niewdrożony (propozycja: umowa § 10a). Liczby i dowody: notatka
  `przemysl-w-budowie.md`, arkusze `.tmp/budowa-miasta/przemysl/arkusze/`.
- STOPNIOWY WZROST ZABUDOWY NA STRONIE BUDOWY (2026-12-10, domyślnie; przyciski „Czas: pauza / 1× / 3×” i „Wzrost:
  stopniowy / od razu (dawne)”): logika `src/game/cityBuilder/wzrostBudowy.js` (czysta, zegar symulacji w stałych
  krokach 0,1 s — przewinięcie = kroki klatek; stan w `stan.wzrost`, zapis wersji 6 — zapisy 4–5 = wszystko zbudowane):
  nowa strefa zaczyna od placów budowy na układzie poziomu 1 (`budynkiPoziomu`), klasa drogi to SUFIT wzrostu; budują
  DRUKARKI z doków wieży cytadeli (`WZROST.drukarki` = 8; decyzja użytkownika: „drukarki z cytadeli. one beda
  drukowac”), działki w kolejności z ziarna (rząd frontowy, bliżej cytadeli). Gotowa strefa dojrzewa
  (`WZROST.dojrzewanie`) i przechodzi na poziom wyżej GRUPAMI PRZEJŚCIA (nowy budynek + stare, na które zachodzi;
  rozbiórka linią w dół — ujemne tempo w `iBmC.z` — potem druk), ≤ `rownolegle` grup naraz, nowe strefy mają
  pierwszeństwo; przebudowa drogi (nowy klucz strefy) przejmuje budynki poprzedniej strefy (`poprzedniaStrefa`, poziom
  min(poprzedni, sufit)). Obraz `dema/budowa-miasta/drukarki3D.js` (drukarki, wiązki, place, doki — partie rozgrzane na
  starcie): drukarka-suwnica rozsuwa się do szerokości budynku (decyzja użytkownika; rozpiętość na egzemplarz `rozs` ×
  `iDC.z`, dwie drukarki przy budowli szerszej niż `suwnica.rozpMax`). Druk w materiale: wariant `materialTn(U, { druk:
  true })` (osobny graf, dwustronny, `maskNode` / `maskShadowNode` nad linią druku) zakładany tylko partiom z budynkiem
  w druku (`budynki3D.js`: `drukuj`); stan w rekordzie `iBmB.z` = t0, `iBmC.z` = tempo linii [m/s] (0 — gotowy), czas
  `ustawCzasWzrostuTn`. Dawne zestawy (inne materiały) — budynek pojawia się po druku. „Od razu” = ścieżka sprzed
  wzrostu (bez `stan.wzrost`, obraz bit w bit). Haki strony: `__budowa.czas`, `przewin`, `wzrost`. Liczby i dowody:
  notatka `wzrost-zabudowy.md`, arkusze `.tmp/budowa-miasta/wzrost/p3/arkusze/` i `p2/arkusze/`.

- Start z orbity, lądowanie cytadeli, teren planety, światło i woda w demie budowy → reguła `budowa-planeta`.
- PASEK BUDOWY (2026-12-11, `dema/budowa-miasta/ui/pasek.js` + `pasek.css`, wzór `.tmp/ui-budowy/ui-v2.html`): dolny pasek
  jak w Cities: Skylines jest SKÓRĄ dawnego panelu — narzędzia klikają istniejące przyciski `#panel` (`[data-klasa]`,
  `[data-ksztalt]`, `[data-rondo]`, `[data-strefa]`, `#n-…`, `#p-…`, `#w-…`), stan czyta z DOM (MutationObserver: `.wl`,
  tekst, `disabled`, `display`), podpowiedź to lustro `#podpowiedz` / `#stan`. Nowy przycisk dawnego panelu w grupach
  „Wzrost zabudowy” i „Widok” pojawia się sam w panelu „Wygląd” (tekst „Etykieta: wartość” → wiersz z etykietą) — paska
  nie trzeba ruszać. Drogi: Jednopasmowa = `dojazd`, Dwupasmowa = `ulica`, Trzypasmowa = `aleja`, Czteropasmowa =
  `arteria`; Autostrada i Budowle (Elektrownia, Magazyn, Landmark) — wyłączone, „wkrótce”. Przełącznik „Interfejs: nowy /
  dawny (panel)” — `localStorage['budowa-miasta.interfejs']`, klasy `body.ui-nowy` / `body.ui-dawny`; pasek schowany przy
  `body.czysto`, `tryb-orbita`, `tryb-lot`. Kompas i skala z `__budowa.kompas()` (`kurs`, `skala` px/m). Ludność i popyt
  pokazują „—” (bez modelu); ikony dróg to rysunki z makiety (miniatury z prawdziwej drogi — do zrobienia).
- BUDŻET (decyzja użytkownika „drogi mają kosztować pieniądze”): `src/game/cityBuilder/budzetBudowy.js` (czysty, tabela
  `BUDZET` do strojenia, testy `cityBuilderBudzet`). Koszt polecenia = max(0, `wartoscDrog(po)` − `wartoscDrog(przed)`) —
  droga za metr wg klasy z dopłatą mostu / tunelu ze średniej wysokości końców, rondo — kwota stała; ulepszenie = różnica
  stawek, buldożer bez zwrotu. Brak środków = polecenie wycofane jak „zbuduj + cofnij” w tej samej chwili (bez klatki
  między), komunikat w `#stan`. „Cofnij” zwraca ostatni wpis księgi — księga ma tyle wpisów co `miasto.historia` (każde
  polecenie poza `cofnij`, choćby za 0). Miesiąc gry z zegara pętli × prędkość czasu (`krokCzasu`, podstawa bilansu —
  funkcja liczona dopiero na koniec miesiąca): podatki od GOTOWYCH działek wzrostu wg poziomu strefy minus utrzymanie
  dróg za km. Zapis: pole opcjonalne `budzet` w `hak.zapisz` / `hak.wczytaj` (wersja stanu bez zmian; po wczytaniu księga
  pusta, bo historia pusta). Haki: `__budowa.budzet()` (konto, przychód, koszty, różnica, postęp miesiąca),
  `__budowa.konto(v)` (próby „brak środków”). PUŁAPKA: `wykonaj` podmienia tablice w TYM SAMYM obiekcie `miasto.stan` —
  migawka „przed” to referencje `wezly` / `krawedzie` / `ronda` / `budowle` sprzed polecenia, nie sam obiekt stanu.
- BUDOWLE OSOBNE (2026-12-12, usługi i media): paczka z drugiego komputera → `scripts/blender/budowle_osobne_tn.py` →
  `tn2/tn-bo-*`; logika, zasady i otwarte — nagłówek `src/game/cityBuilder/budowleBudowy.js`; strona: narzędzie „Budowle”.

## Decyzje użytkownika

- 2026-12-03, po pierwszym złożeniu: „zbyt rzadko, oczekuje zatloczonych dzielnic i budynkow obok siebie. prawdziwe
  miasto nie ma takich luk - wszedzie cos jest” — każdy kawałek ziemi jest budynkiem, ulicą, placem albo nazwanym
  parkiem; resztek trawy i pustych płyt nie ma. Po zagęszczeniu: „tak znacznie lepiej”.
- 2026-12-03: budynki z kupionego generatora (`lz`, `ccg`) są stanem DOMYŚLNYM strony złożonej; warianty przełącza się
  przyciskami na stronie, nie flagami w adresie („prosze porządne demo z klikaniem zamiast flagami”).
- 2026-12-03: „programujemy nieregularne strefy, kola,elipsy oraz niestandardowe ksztalty” — strefa przy rondzie (kąt
  prosty z jednej strony, łuk elipsy z drugiej) zabudowuje się po łuku; grunt idzie po tym samym obrysie (moduły
  i zasady: reguła `plan-miasta`).
- 2026-12-05: „zrobimy cos »szalonego« - wgrasz mi tam statek z gry - belleatora (tego z blendera) tak zebym mogl nim
  latac - tak samo jak w grze ale z ta roznica ze gora/dol i wlaczysz - nastepnie wgramy fizyke znsizczen i strzelanie
  w budynki”, „naraziebellator i latanie po mapie” — etap 1 (okręt i lot) zrobiony; etap 2 — fizyka zniszczeń budynków
  i strzelanie w nie (wieże mają już `fire` z wylotami luf w świecie, moduł miasta — `trafienie(x, y)` ze stanami
  klocków 0 / 1 / 2).
- 2026-12-06: „teraz rodzaje zabudowy. level 1 - niska, level 2 - średnia, level 3 - wysoka, level 4 - MEGA” — cztery
  poziomy zabudowy (strefa / dzielnica ma poziom). Moja interpretacja (nie jego słowa): w generowanym mieście poziom maleje
  od środka (MEGA w śródmieściu, niska na skraju); dawny wygląd — przycisk „Bez poziomów”.
- 2026-12-06: na pytanie o nowe typy budynków z kupionego generatora wybrał „Zabudowa przy rondzie”, a w trakcie
  dopisał: „brakuje ci budynkow eliptycznych, rysujacych i genberujacych sie po roznych lukach”, „osiedle okragle tez”
  („takie tipy”) — przy rondzie i w strefach z łukami stoją budynki GIĘTE po łuku (dowolnym: elipsa, koło, zaokrąglenie),
  a koło / elipsa to osiedle okrągłe z pierścieni. Moja interpretacja (nie jego słowa): pierścień identycznych wież
  przy rondzie zastąpiła pierzeja gięta; dawny wygląd został przyciskiem.
- 2026-12-07: „dorbze fillery miedzy budynkami - place, chodniki, trawa, place zabwa futurystyczne” — wypełnienia ziemi
  między budynkami (§ „Stan”). Moja interpretacja (nie jego słowa): także parki planu (dotąd gołe zielone prostokąty)
  i wyspy rond; propy z zestawu z Blendera (`dema/propy-miasta`, styl neon), dawny wygląd — przycisk „Bez (dawne)”.
- 2026-12-07, po zrzucie dziedzińca z jednym okrągłym placem: „potrzebuje zebys wypelnial - mocniej zagescil. zobacz
  0- tylko jeden okragly plac, mozna tam napackac roznych innych rzeczy” — wypełnienia mają być GĘSTE i różnorodne:
  więcej miejsc (boiska), kąciki z różnymi propami, meble na chodnikach, rabaty, ludzie. Moja interpretacja: w parkach
  gęstość z umiarem (rabaty przy alejkach), bo rozsypane równo wyglądały sztucznie.
- 2026-12-07: lasy i drzewa — pytanie „robi to fable? czy szukać jakichś drzew gotowych?” rozstrzygnięte własnym
  generatorem w Blenderze; w trakcie pracy: „ulatwilem robote - mamy dodatek do blendera easy tree” — dodatek Easy Tree
  (Blender 5.2, extensions.blender.org, GPL-3.0; tekstury CC0) jest ŹRÓDŁEM kształtu buka i suchego drzewa. Jego drzew
  wprost użyć się nie da (200–570 tys. trójkątów na drzewo, liście-kartki z teksturą, tylko liściaste) — bierzemy
  szkielet i rozkład liści, bez siatek i tekstur dodatku. Moja interpretacja (nie jego słowa): zakres miejsc (lasy za
  obrysem, parki, trawniki, wyspy rond; bez szpalerów w pasach zieleni dróg) i to, że drzewa z Easy Tree DOCHODZĄ do
  zestawu obok drzew generatora — obie rzeczy czekają na jego potwierdzenie.
- 2026-12-12: „wgraj do dema nowe drzewa - różnokolorowe” (po naprawie pasa cienia w próbie drzew) — drzewa z kartek na
  stronie budowy, korony w barwach. Moja interpretacja (nie jego słowa): „różnokolorowe” = plamy jesiennych barw w zieleni
  (paleta `barwyKoron.js`), iglaste (świerk, sosna) też z kartek, ale w zieleni boru — dawne bryły LOD2 obok koron
  z teksturą wyglądały jak z innej gry; dawne drzewa i sama zieleń — przyciskami.

## Zasady (rozstrzygnięcia sesji, nie decyzje użytkownika)

- Przekroje z klas planu (`przekroje.js`): ulica 2 + 2 pasy 3,5 m, chodniki 5,5 m, podwójna linia; dojazd 1 + 1;
  aleja 3 + 3, pas zieleni 10 m, chodniki 13,5 m; arteria 4 + 4, pas zieleni 8 m, chodniki 16 m; autostrada 4 + 4
  × 3,75 m, pobocze 3 m, bariery. Ruch prawostronny. Droga na linii siatki szerszej niż jej przekrój (siatka gęsta
  planu, `e.szer` krawędzi) — chodnik dopełniony do szerokości linii, płyty bloków zaczynają się na jego krawędzi.
- Wysokości: teren 0, jezdnia 0,02, farba 0,04, chodnik i płyty 0,15 (krawężnik), estakada 12 m (płyta 1,8 m),
  tor kolei 24 m (garb +8 m przy skrzyżowaniu z linią o niższym numerze), woda −2,2 m.
- Połączenia: 2 ramiona tego samego przekroju i skręt < 40° — styk na skos; inne — ŁATA: ramiona cofnięte do końca
  łuku naroża (promień `R` przekroju), naroża chodników z krawężnikiem, przejścia na ramionach, linia stopu na
  skrzyżowaniu ze światłami.
- Autostrada: obwodnica 12 m; wylotowa w węźle zaczyna się w poziomie gruntu i wznosi przed pierwszym przejazdem, na
  końcu w terenie schodzi do 0. Arteria w kole węzła (1,3 r + 110 m) ma przekrój autostrady. Pod estakadą w obrysie
  miasta — utwardzony pas 70 m (pod drogami gruntu i płytami).
- Węzeł 4-ramienny: w każdej ćwiartce łącznica (skręt w prawo) i pętla 270° (skręt w lewo); półkoniczyna — same
  łącznice. Łącznica wchodząca na pole celu znika. Przy styku łącznicy bariera głównej jezdni znika (pas włączenia).
- Filary: autostrada co 40 m, nie na jezdni w poziomie gruntu ani na łącznicy; kolej co 42 m — słup w pasie
  środkowym, brama nad jezdnią bez pasa środkowego, słup poza drogą.
- Płyty: oczka zabudowy / działek / celów na 0,15 m (położenia z osi planu — `osiePlanu`), krawędź na kwartale przy
  linii między blokami; działka węzła i plac bez płyt; park — rodzaj `park`; kosmodrom — płyta jak plac; pole celu —
  krąg na płycie; reszta strefy nieregularnej (`plan.strefyZabudowy[].reszta`) — płyta po obrysie kształtu
  (`naTrojkaty`, tol 0,05 m: łuk, nie schodki), krawężnik na krawędziach bez płyty oczka obok; oczko celu przy planie
  ze strefami nie ma płyty pola (poza kręgiem jest resztą strefy); wyspa ronda — elipsa zieleni z krawężnikiem. Ziemia
  w obrysie poza zabudową, drogami, placem i parkami — rodzaj `bruk` (płyty 8 m); za obrysem teren (trawa, pola).
  Teren z maski lądu (morze, kanał): kwadraty maszerujące 20 m w kawałkach z wodą, ściany brzegu.
- Noc: emisja = albedo × barwa × plama latarni (`noc.w` — odstęp latarń; < 0 — plama okrągła łaty; > 1000 — kratka
  placu 64 m, tło poświaty 62%), tło 30%; linie świetlne (barierki autostrad, pas środkowy, belka kolei, peron,
  pierścień kapitolu) — emiter HDR > 1.
- Lot Bellatorem: w płaszczyźnie liczby i klawisze gracza w grze (W — ciąg 325 j/s² z obrotami rdzenia, limit 643 j/s;
  S — hamulec 400 j/s², wsteczny od 22 j/s do 0,4 limitu; W + S — sam hamulec; A / D — 30°/s przy 34°/s², puszczony ster
  gaśnie tym samym przyspieszeniem; Q / E — 80 j/s²; Shift — ciąg × 2,5 do 1440 j/s, bez paliwa dopalacza); obrót bez
  pchnięcia w bok odchylonych dysz głównych (gra je ma). Pion (`PION`): 140 j/s², do 280 j/s, puszczone Spacja / C — pion
  gaśnie 240 j/s² (wysokość stoi), środek okrętu 110–2000 m, start 720 m nad punktem kadru (najwyższe budowle stolicy
  ~650 m, kapitol na placu 625 m), dziobem na północ. Poza obrazu: przechył w zakręcie i przy Q / E (do 12°), pochylenie
  przy wznoszeniu (do 8°), struga: jałowy 0,12, ciąg 1, dopalacz 1,5. Kadr: wysokość okna ≈ 1300 m na starcie, zoom
  0,15–8 px/m. Cel wież — grunt (z = 0) pod kursorem.

## Weryfikacja

- `node --test tests/gruntMiasta.test.mjs` (3 miasta): powtarzalność, bez NaN i trójkątów zdegenerowanych, bez
  długich trójkątów (krawędź nawierzchni < 250 m), jezdnie poza polami celów i działkami, ciągłość pasów, prześwit
  wiaduktów ≥ 5 m, 8 łącznic w węźle 4-ramiennym.
- `node --test tests/ukladPlan.test.mjs` — plan na siatce stałej z samą zabudową = układ bez planu (bit w bit); bryły
  tylko na oczkach „zabudowa” (strefy nieregularne i zastępcze — osobno); klocków co najmniej tyle, co bez planu;
  ziemia przy łukach rond zabudowana (≥ 90% próbek 30 m za pierścieniem).
- `node --test tests/gestoscMiasta.test.mjs` — tryb `lz`: każde oczko zabudowy i działka zastępcza z klockiem,
  pokrycie terenu budowlanego płytami i bryłami w strefach, puste pasy > 30 m.
- Bilans powierzchni: `node scripts/miasto/bilans-miasta.mjs [--lz 1] [--zestaw neon] [--maski
  .tmp/miasto-gestosc/maski-klockow.json] [--out …]` (raster 5 m z warstwy gruntu i masek modeli, mapa PNG — magenta
  = środek pustego pasa > 30 m); maski: `node scripts/miasto/pokrycie-klockow.mjs`.
- Wypełnienia: `node --test tests/wypelnieniaMiasta.test.mjs` (EDT dokładny, wolna ziemia, przedpole od kamery, plansza
  poziomów — nawierzchnie nad płytą, miejsca ≥ r + 2 m od budynków, propy poza budynkami, drzewa ≥ 4 m od ścian,
  powtarzalnie; miasto z planem — parki i wyspy rond; WGSL gruntu). Zbliżenia w przeglądarce: `drogi-zrzuty.mjs --razem
  --kadry rondo-dzien,poziom1-dzien --miejsca zabawa,plac,ogrod [--zoomMiejsc 5]` (największe z 25 miejsc najbliżej
  środka ostatniego kadru, dzień i noc; kadr poziomu 1 na końcu — w MEGA miejsca chowają wieżowce).
- Zrzuty: `node scripts/webgpu/drogi-zrzuty.mjs [--razem]` (strona złożona: kadry dzień / noc — także `rondo-dzien`,
  `rondo-noc`; raport: czasy, rysunki, pipeline'y w klatce = 0) i `--plansza` (plansza kształtów: cała dzień / noc,
  łuk ronda, koło, wycinek, klin). Tylko gdy ciężkie narzędzia są dozwolone (użytkownik bywa w grze). Strona złożona
  idzie w harnessie bez okrętu (`statek=0`); `--statek 1` — z lotem.
- Poziomy: `node --test tests/poziomyZabudowy.test.mjs` (próg poziomów, kwartał z elementów w rzucie oczka i tylko
  z klasami poziomu, łuki bez klas wyższych, plansza poziomów, miasto — budowle wielkie tylko na MEGA, dawny układ
  bez poziomów); zrzuty `drogi-zrzuty.mjs --poziomy` i `--razem --kadry poziom1-dzien,poziom2-dzien,poziom3-dzien`.
- Zabudowa łukami: `node --test tests/zabudowaLukow.test.mjs tests/giecieBudynkow.test.mjs` (strefy planszy: w strefie,
  bez nakładania, front na obrysie i nie dalej niż 0,3 m za nim, gięcie w granicach; koło — pierścienie i wieże;
  miasto — gięte tylko w strefach przy rondach, reszta układu bit w bit; wzór gięcia = materiał TSL). Podgląd 2D bez
  przeglądarki: `node scripts/miasto/plansza-lukow.mjs` (`.tmp/strefy/plansza-lukow.png`, katalog ze spisu `lz`).
  W przeglądarce: `drogi-zrzuty.mjs --razem --kadry rondo-dzien,rondo-noc` i `--plansza --kadry plansza-dzien,luk-dzien,kolo-dzien`.
- Zniszczenia budynków giętych: `node --test tests/wokseleBudynkiGiete.test.mjs` (wzór gięcia szablonu = gra, kolumny
  i części jak prosty model, kąty wiązań, krzywizna spoczynkowa, kontakt końców, budynek gięty stoi na wzorcu CPU i bez
  krzywizny spoczynkowej się sypie, odgięcie / kursor / pudła, dopisanie do puli). W przeglądarce:
  `node scripts/webgpu/miasto-zniszczenia.mjs --scenariusz skora,stoi,ostrzal --giete 1 --kadr poziom1` (cel i budynki
  „stoi” spośród giętych, najmocniej wygięte najpierw; kadr „stoi-przed” — porównanie pobudki), `--scenariusz taran,atom`.
  Pomiar 2026-12-07: pobudka 6 narożników (łuk 42 m) — 0% zerwanych, 0° wychylenia po 6 s, kadr przed / po pobudce różni
  się w 0,03% pikseli (≤ 16/255); bomba atomowa w dzielnicy poziomu 1 — 1127 budynków w solverze, 1654 przewrotów bez
  solvera, odstęp klatek p95 7,3 ms, pipeline'y w klatce 0.
- Lot: `node --test tests/miastoLot.test.mjs` (napęd = tabela lotu Bellatora z gry, limity i dopalacz, hamulec
  i wsteczny, obrót, boki, pion i granice wysokości, zegar kroków i interpolacja, powtarzalność, gniazda i skale wież,
  dysze, progi poziomów szczegółów). W przeglądarce: `__drogi.lot` (`wejscie.naprzod = true` … — jak klawisze, `stan()`,
  `model`, A/B `cienCoKlatke = false`), `__drogi.stats().lot` (poza, prędkość, poziom kadłuba, rodziny wież, okno)
  i `pipelineSync` (ma być 0 także po zmianie poziomu szczegółów). Pomiar 2026-12-05 (1024 × 768, panel w tle): GPU
  ~3,3–4,5 ms na klatkę z mapą cienia co klatkę i bez (bez różnicy w szumie), CPU renderu ~4,5–7 ms z mapą co klatkę
  wobec ~3 ms bez.
- Drzewa z kartek: `node --test tests/drzewaLiscie.test.mjs` (WGSL kartek, przebiegu głębi i obrazków w Node, maska
  poziomu, paleta w wierzchołkach, przełącznik barw bez zmiany kodu, rekordy lasu → skala i znacznik boru, poziomy w rzucie
  ortho, grunt z `barwyKoron` i bez). W przeglądarce: `__budowa.stats().las.kartki` (drzewa, lod0 / lod1 / obrazki,
  przypisanie ms), `__budowa.las.partie()` (pozycje katalogu w oknie, które rysuje kto), `__budowa.barwyKoron(b)`.
- Lasy: `node --test tests/lasyMiasta.test.mjs` (katalog, mapa — las tylko za obrysem / na lądzie / poza drogami, ranga
  i prefiks, komórka niezależna od sąsiadów, gatunki wg drzewostanu, wypełnienia z `gatunki: null` = dawny wynik, WGSL
  gruntu z mapą). W przeglądarce: `drogi-zrzuty.mjs --razem --kadry las-dzien,las-noc,skraj-dzien,park-dzien,park-noc
  [--zoomy 0.3,3,6.5] [--query gpuCzas=1]` (raport: drzewa, trójkąty, rysunki, pasmo, komórki); lot nad lasem —
  `node scripts/webgpu/lasy-lot.mjs` (pełny ciąg z dopalaczem: komórki gotowe / w kolejce, pipeline'y w klatce, zrzuty).
  Z `lasy=0` kadry `las` i `skraj` wskazują INNE miejsce (liczą się z mapy lasu) — A/B tego samego miejsca przez
  `--widok '{"x":…,"y":…,"zoom":…}'`. Kontrola pliku zestawu w Node: wzór `.tmp/lasy/sprawdz-glb.mjs` (GLTFLoader.parse).

## Pułapki

- WYPEŁNIENIA a kamera pochylona 40° (północ u góry): budynek o wysokości H zasłania ziemię 0,84 · H za sobą (na
  północ). Miejsce wybiera ocena min(d, 16) + 0,45 · przedpole (wolna ziemia od obręczy w stronę kamery do 22 m; brzeg
  obszaru = ulica — wolne) + 0,02 · d (remis w otwartym parku → miejsca od środka, nie pod brzegiem); bez przedpola
  place zabaw lądowały za budynkami. Mapa odległości rastra różni się od prawdziwej o ≤ 0,71 · h (komórki budynku
  z zapasem pół przekątnej) — promienie miejsc i próg drzew mają ten zapas odjęty / doliczony.
- Materiał gruntu: `atan2(0, 0)` jest w WGSL nieokreślony — kąt wokół środka (plac zabaw, plac) ma przesunięte s
  w samym środku; NaN z `mix(kol, X, 0)` (X = NaN) psułby też stare rodzaje (bloom rozlewa NaN na cały ekran). Nowe
  wzory gaszą wzór drobniejszy niż piksel (`fwidth`), linia neonu ma pokrycie piksela ograniczone szerokością linii.

- `Fn` TSL zwraca węzeł, nie obiekt — barwa, szorstkość i emisja to osobne `Fn`; emisja bierze albedo z
  `diffuseColor`.
- Styk łącznicy / pętli z jezdnią główną (uwaga użytkownika 2026-12-02, wzór: koniczyna w City Skylines): pas
  zjazdu wyrasta klinem ze skrajnej krawędzi jezdni, pas włączenia zwęża się do 0; krawędź jezdni głównej przy styku
  przerywana, między rozchodzącymi się jezdniami malowany klin, dopiero za nim bariery. Pas na pełnej szerokości obok
  jezdni czytał się jak „droga widmo”.
- Naroże łaty między ramionami prawie w jednej linii: punkty styku łuku krawężnika uciekają na kilometry — styk
  dalej niż min(cofnięcie, 4 × szerokość pasa) → naroże proste (test „bez długich trójkątów”).
- Węzeł planu typu `wezel` to dwa połączenia warstwy: grunt i estakada — klucz `węzeł|poziom` z wysokości końca biegu.
- Pozycje oczek ZAWSZE przez osie planu (`osiePlanu` / `srodekOczkaW` / `prostokatDzialki`) — `i · 250` jest błędem
  na siatce gęstej (linie między blokami mają szerokość drogi).
- Lot: tabela lotu bierze się z napędu gry (`naped.flightSpec` — `playerFlightSpec`, wpis kadłuba + domyślne klasy), nie
  z surowego `SHIP_FLIGHT_SPECS.terran_battleship` — ten nie ma pól klasy (`reverseSpeedFrac` → NaN).
- Plik gry Bellatora nie ma materiału `zar` (`E_ENGINE`) — żaru dzwonów z palety nie będzie; dysze świecą strugą
  (`DYSZE_BELLATORA` liczone z geometrii pliku). Wieże z pliku są wycięte (narzędzie `statki-glb-gry.mjs`) — bez wież
  z `gniazda.js` na pokładzie zostają puste barbety.
- Punkt kamery w locie to OKRĘT (z > 0), więc grunt w środku kadru leży z · tg 40° dalej na północ — okno zabudowy
  i cień idą za gruntem w środku kadru (`srodekGruntu`), nie za (x, y) okrętu.
- LASY: (1) raster mapy pokrycia ma pokrywać KAWAŁKI terenu (okno ±(R + 1600) zaokrąglone do pełnego km) — przy
  rastrze ±(R + 1600) las urywał się prostą linią przed końcem terenu; (2) rozrzut kandydata mniejszy niż całe oczko
  siatki zostawia widoczne rzędy drzew, a las przerzedzony (same punkty poziomu ≥ 1) wymaga rozrzutu rosnącego
  z poziomem (`rozrzutPoziomu`); (3) kopuły koron w barwie gruntu muszą zgasnąć, zanim mają < 3 px (kratka komórek
  dawała morę przy 0,3 px/m), a barwa koron z daleka to ŚREDNIA obrazu drzew przy ~1 px/m, nie barwa cienia (las
  ciemniał skokiem); (4) powiększenie bufora instancji = nowa geometria o tym samym układzie atrybutów (bez nowego
  pipeline'u), stare bufory GPU three r183 nie zwalnia — notatka `AGENT:` w `lasy3D.js`; (5) eksport Blendera daje
  `COLOR_0` jako VEC4 tylko z alfą barwy podpiętą w materiale eksportu (inaczej VEC3).
- POZIOMY Z DITHEREM A CIEŃ (drzewa z kartek, `dema/budynki-miasta/drzewaLiscie3D.js`, próba `dema/drzewa-proba.html`):
  dither przejścia poziomów tylko w `maskNode` (obraz), nie w alfie — alfa `colorNode` idzie też do passa cienia, a tam
  IGN liczy się w pikselach mapy cienia (ukośne kreski). Cień rzuca JEDNA postać na całe drzewo (`maskShadowNode`:
  kartki, gdy drzewo ma w kadrze choć trochę kartek, obrazek dopiero bez kartek), a obrazek odbiera cień z punktu
  przesuniętego wzdłuż promienia słońca do płaszczyzny własnego kwadu cienia (`receivedShadowPositionNode`; kierunek
  z `ustawSlonce` — strona musi go podawać). Bez tego w kamerze swobodnej przez las szedł ciemny, kreskowany pas w paśmie
  kartki ↔ obrazki (A/B: `?cienWlasny=1`). Wypiek obrazków zostawia korę w surowej barwie tekstury — mnożnik liści na
  całym obrazku dawał fioletowe pnie; kora / liść z zieloności piksela ((G − B) / G), kora × `uKora`.
- PODGLĄD BEZ KLATEK: schowany panel wbudowanej przeglądarki nie odpala `requestAnimationFrame` — próba drzew i strona
  budowy stoją na „kompilacji shaderów”. Kopia strony w `.tmp/` z zamiennikiem rAF na zegarze (`<script>` przed modułem
  strony, `src` modułu od `/dema/`), serwer „Vite Dev Server” (5199) z `.claude/launch.json`; strona budowy do miasta:
  `__budowa.planeta.wybierz(0)`, `laduj()`, `pomin()` w zejściu i lądowaniu.
- PARTIE NA WSPÓLNEJ GEOMETRII MODELU (`budynki3D.js`, `lasy3D.js`, `wypelnienia3D.js`): przy powiększaniu partii nie
  wołaj `dispose()` starej geometrii — three r183 niszczy wtedy na karcie WSZYSTKIE jej atrybuty i indeks, także wspólne
  z nową geometrią (pozycje, normalne, indeks modelu): „Buffer used in submit while destroyed”, obraz staje po pierwszej
  zmianie kadru (notatka `AGENT:` w `pojemnosc`).
- ROLE WSPÓLNEGO MATERIAŁU tn-1 (`materialTn.js`): paleta ról jest pełna przy fladze +32 — następna rola albo flaga +64
  (ruch suwnic) wymaga zmiany dekodowania `_rola.x`; maska handlu obejmuje tylko role 16–23.
- STAN DRUKU W REKORDZIE PARTII: pola `iBmB.z` / `iBmC.z` czytają też materiały kupionego generatora (`materialCcg` —
  mnożnik wysokości, warstwa tablic), więc stan druku wolno pisać tylko do partii materiału tn-1; nowy materiał budowli
  tn-1 musi czytać stan druku albo partia dostaje wariant druku tylko na czas druku. Zdarzenia jednego budynku z jednej
  paczki (długie przewinięcie czasu) składać do stanu końcowego — `zmien` zdejmuje przed dokładaniem.
