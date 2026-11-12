# Paliwo ze zbiorników bazy piratów: płyn z bezwładnością (2026-11-12)

Prośba użytkownika (2026-11-12): „puść sesję pomocniczą, żeby zaprogramowała fluidy, np. paliwo — rozwalone zbiorniki paliwa, w które nikt nie strzelił i nie zapłonęły — muszą dać w bezwładność paliwo. Ciężki efekt, ale na pewno wykonywalny.”

Stan i zasady obszaru: reguła `woksele-zawalen`, „PALIWO ZE ZBIORNIKÓW”. Tu: jak to działa w skrócie, pomiary, kadry, decyzje do podjęcia.

## Co widać

- Zbiornik P-1, P-2 albo P-3, który pęka bez zapłonu, wylewa paliwo przez wyrwę. Pod lustrem płynu wylot jest szybki (słup płynu nad wyrwą, jak w zwykłej beczce), nad lustrem ucieka sama para.
- Płyn ma pęd zbiornika: prędkość i obrót bryły sprzed chwili. Na uderzeniu zbiornik staje, a płyn leci dalej i napiera na przód. W spadającym zbiorniku płyn jest w nieważkości, więc wylewa się powoli i leci razem ze zbiornikiem.
- Porcja płynu to najpierw jedna bryła (strugi przy wyrwie), po ~0,6 s rozpada się na krople. W próżni około 35 % masy wrze (kłęby pary i mgiełka), reszta stygnie i zamarza w szron (bursztyn przechodzi w szarobiały).
- Krople spadają w tym samym polu co woksele i gruz (`solver.gPole`, ten sam sufit prędkości) i rozbryzgują się o planetoidę: korona po powierzchni i błysk pary. Przy uderzeniu szybszym niż ~0,8–3 km/s większość płynu paruje.

## Jak to policzone

- Zbiornik to rezerwuar, nie symulowany płyn. Wnętrza nikt nie widzi, więc porcje powstają dopiero na brzegu wyrwy. Stan płynu zbiornika (kernel na zbiornik): ruch sztywny ze 128 próbek ściany (środek, prędkość, obrót z najmniejszych kwadratów), wygładzone przyspieszenie, pęd płynu, pozorne ciążenie i poziom lustra z budżetu porcji.
- Budżet: 0,85 objętości wnętrza walca (z obrysu węzłów części) / porcja 32 000 j³. B1R przy dx = 40: P-1 3070, P-2 i P-3 po 2537 porcji.
- Wyrwa: węzeł ściany bez co najmniej dwóch wiązań wobec maski z wczytania, którego sąsiad z zerwanego wiązania zginął albo odjechał o ponad 1,6 dx. Pierwsza wersja liczyła każdy pęknięty węzeł: strefa spękana wokół krateru wylewała jak dziura wielkości strefy, P-2 tracił 1658 porcji w sekundę. Węzeł, który zginął, oddaje od razu swój udział rezerwuaru (pozostało / żywe węzły).
- Wzorzec CPU (`paliwoModel.js`, test `tests/wokselePaliwo.test.mjs`): ruch sztywny odtwarza obrót walca, wyciek ze stojącego zbiornika kończy się na wysokości wyrwy (wyrwa przy dnie opróżnia ~90 %), wylot rośnie ze słupem płynu, na uderzeniu z 3000 j./s płyn leci dalej z prędkością sprzed niego, a po sekundzie prawie stoi; w spadku swobodnym płyn nie ma dna.

## Demo: scenariusz `paliwo`

`node scripts/webgpu/woksele-baza-narzedzia.mjs --scenariusz paliwo --noc 1 --rozmiar 960x540 --out .tmp/paliwo/<kat> [--zap paliwoBezwl=1 | --zap paliwo=0]`

Plan: t = 1 s krater z boku P-2 na wysokości −350 (~480 j. pod lustrem) i ciężkie działo w środek P-1 (pocisk przechodzi przez puste wnętrze, krater w dnie); t = 7 s U (upadek jak HP 0); t = 19 s krater z boku spadającego P-3; chwila uderzenia P-3 o skałę z prędkości jego środka (odczyt solvera co 0,5 s) i kadry 0,2 / 0,6 / 1,3 s po niej. Kamera ze środka żywych węzłów części, więc kadry wszystkich wariantów są te same. Środki zbiorników i cele narzędzi z wypieku (scena z `main` po scaleniu 2026-11-12: miasto i liny, 123 578 węzłów, zbiorniki o +640 w x).

Scena po scaleniu `main` (liny ciągną zbiorniki, P-3 uderza w skałę około 28 s):

| chwila | z płynem | bez bezwładności (`?paliwoBezwl=1`) |
|---|---|---|
| t = 2 s | P-1 555 porcji z dna, P-2 1025 z boku | to samo |
| t = 21 s, P-3 w locie (środek z = −16 156) | porcje P-3 przy zbiorniku i niżej, v śr. 2079 j./s | porcje do z −8717 (do 7,4 km NAD zbiornikiem), v śr. 293 j./s |
| t = 28,2 s, P-3 tuż po uderzeniu | rozbryzg 2537 z 2537 porcji (płyn doleciał ze zbiornikiem) | rozbryzg 575, reszta 16–25 km wyżej |

Przed scaleniem (scena bez lin, P-3 uderzał około 30,5 s) wynik był ten sam: z bezwładnością 2537 z 2537 porcji na skale w chwili uderzenia, bez niej 554.

Arkusze kadrów (lokalnie, nie w repo): `.tmp/paliwo/arkusz-wyciek.png` (bez płynu / z płynem: struga z boku P-2, dno P-1), `.tmp/paliwo/arkusz-bezwladnosc.png` (bez płynu / bez bezwładności / z bezwładnością: P-3 w locie i na skale).

## Koszt

- Demo B1R po scaleniu, RTX 5080, 960 × 540: trzy kernele płynu 0,075 ms GPU na krok (mediana 7 list, w locie i na skale). Rysunek obrazu w locie (P-3 wylewa, ~1750 porcji i ~4700 kłębów pary w kadrze z boku) 0,68 ms z płynem, 0,57 ms bez; na skale tuż po uderzeniu 0,59 kontra 0,55 ms.
- Pierwsze pomiary (0,07 ms i „rysunek bez różnicy”) były błędne: harness mierzył po przewinięciu czasu wstecz, które resetuje scenę bez kraterów, a pętla dema przywracała widoczność siatek płynu przed pomiarem „bez”.
- Pipeline'y po rozgrzewce: 0, synchroniczne 0 (wszystkie przebiegi demo i gry).
- Bufory: porcje 16 384 × 64 B, para 16 384 × 64 B, węzły zbiorników 16 384 × 4 B, stan 4 × 10 vec4. Rysunek: 2 rysunki (98 304 i 16 384 instancji kwadu), puste sloty wychodzą poza bryłę obcinania w wierzchołku.

## W grze

`wGrze.js`: zbiornik wylewa od pierwszej wyrwy, także przed HP 0 (decyzja użytkownika 2026-11-12, niżej). Zbiornik pęknięty przed HP 0 (`voxBreak` P-x: reakcja łańcuchowa łamie wszystkie zbiorniki, albo pęknięcie pod ostrzałem gracza) jest w ogniu i przestaje lać. Siatki w passie tła, rysowane od trafienia w rzut zbiornika albo od HP 0, światło z maski słońca jak gruz.

`gpu-baza-gra.mjs` (1280 × 720, cała misja bez okna, ostrzał etapów habitatu bez zbiorników, przed scaleniem `main`): po HP 0 stan `paliwo: P-1 / P-2 / P-3: wylewa`, 0 pipeline'ów synchronicznych, bez błędów konsoli. Z kamery fabuły (13 km nad bazą) trzy zbiorniki uderzają w skałę w jednej chwili i dają błysk pary. Pierwsza wersja błysku rysowała trzy płaskie białe talerze o ostrym brzegu (tysiące jednakowych kłębów z jednego miejsca), stąd kłąb tylko z co trzeciej porcji, z losową wielkością i rozrzutem.

Po scaleniu `main` (miasto, liny, 123 578 węzłów; ten sam harness): finał z etapów, po HP 0 `P-1 / P-2 / P-3: wylewa`, 0 pipeline'ów synchronicznych, bez błędów konsoli. Liny ciągną zbiorniki ku habitatowi i zbiorniki pękają już w locie: z kamery fabuły widać białe chmury kropli i pary przy spadających zbiornikach przez kilka kadrów serii (co 2 s), potem rozbryzg na skale. Kadry: `.tmp/paliwo/gra2-seria.png` (lokalnie).

Przestrzelony zbiornik cieknie przed HP 0 (po decyzji użytkownika, ten sam harness z `--zoom 0.06 --przedOstrzalem <skrypt>`: przed ostrzałem habitatu P-2 i P-3 dostają po 200 obrażeń w środek zwykłą drogą `applyDamageToStation`, kawałki nie pękają): `paliwoTrafione: true`, `P-1 / P-2 / P-3: wylewa`, finał z etapów, 0 pipeline'ów synchronicznych. Z kamery nad bazą od pierwszych kadrów ostrzału rośnie przy zbiornikach szara chmura kropli i pary (paliwo z dziur w dnie spada ku planetoidzie), zanim habitat padnie. Kadry: `.tmp/paliwo/gra3-seria.png` (lokalnie).

## Decyzje dla użytkownika

1. ROZSTRZYGNIĘTE (użytkownik 2026-11-12: „ma cieknąć”): przestrzelony, ale niezniszczony zbiornik cieknie od pierwszej wyrwy, także przed HP 0. Strzał w środek zbiornika robi krater w dnie (promień z płaszczyzny gry przechodzi przez puste wnętrze), więc paliwo leje się w dół, ku planetoidzie.
2. Barwa paliwa: bursztyn (nafta). Lód na paliwo z planetoidy sugeruje też paliwo kriogeniczne (bezbarwne, od razu mgła i szron).
3. Ilość: 0,85 wypełnienia i porcja 32 000 j³ (~2500–3100 porcji na zbiornik). Mniej porcji = rzadsza struga, więcej = gęstsza i droższa pamięć.

## Otwarte

- Płyn nie dotyka pokładu ani brył (siatka kubełków solvera jest po kroku pusta, a własna kosztowałaby wstawienie wszystkich węzłów): struga przechodzi przez pomost pod zbiornikiem, rozbryzg jest tylko o skałę i grunt sceny. Planeta z atmosferą (Ziemia, Mars) nie pali płynu.
- Kłąb pary przy samej skale bywa ucięty testem głębi (brak miękkich cząstek: pass nie ma głębi sceny do odczytu).
- Rozbryzg z bliska (kamera ~2 km od skały): zamarznięte krople korony wyglądają jak grad, rozlanej plamy na skale nie ma (mapa kraterów dostaje tylko kratery i spaleniznę).
- Struga w nieważkości (przestrzelony zbiornik w locie) to chmura kropli i mgiełki wokół wyrwy, bez wyraźnej strugi: wylatuje tylko z ciśnienia par (160 j./s).
