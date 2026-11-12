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

Plan: t = 1 s krater z boku P-2 na wysokości −350 (~480 j. pod lustrem) i ciężkie działo w środek P-1 (pocisk przechodzi przez puste wnętrze, krater w dnie); t = 7 s U (upadek jak HP 0); t = 19 s krater z boku spadającego P-3; uderzenie P-3 o skałę około 30,5 s. Kamera ze środka żywych węzłów części (odczyt solvera), więc kadry wszystkich wariantów są te same.

| chwila | z płynem | bez bezwładności (`?paliwoBezwl=1`) |
|---|---|---|
| t = 2 s | P-1 554 porcji z dna, P-2 866 z boku | to samo |
| t = 23 s, P-3 w locie (środek z = −11 628) | porcje P-3 między z −41 400 a −11 685 (przy zbiorniku), v śr. 2932 j./s | porcje do z −6144 (do 5,5 km NAD zbiornikiem), v śr. 822 j./s |
| t = 31,5 s, P-3 po uderzeniu | rozbryzg 2537 z 2537 porcji (płyn doleciał ze zbiornikiem) | rozbryzg 554, reszta wciąż spada 16–25 km wyżej |

Arkusze kadrów (lokalnie, nie w repo): `.tmp/paliwo/arkusz-wyciek.png` (bez płynu / z płynem: struga z boku P-2, dno P-1), `.tmp/paliwo/arkusz-bezwladnosc.png` (bez płynu / bez bezwładności / z bezwładnością: P-3 w locie i na skale).

## Koszt

- Demo B1R, RTX 5080, 960 × 540, t = 20 s (P-3 wylewa w locie, ~3000 porcji żywych): trzy kernele płynu 0,068–0,072 ms GPU na krok (mediana 7 list). Rysunek obrazu 0,52–0,54 ms z kroplami i parą i bez nich: różnica poniżej rozdzielczości pomiaru.
- Pipeline'y po rozgrzewce: 0, synchroniczne 0 (wszystkie przebiegi demo).
- Bufory: porcje 16 384 × 64 B, para 16 384 × 64 B, węzły zbiorników 16 384 × 4 B, stan 4 × 10 vec4. Rysunek: 2 rysunki (98 304 i 16 384 instancji kwadu), puste sloty wychodzą poza bryłę obcinania w wierzchołku.

## W grze

`wGrze.js`: zbiorniki wyłączone do HP 0 (`voxFall`), zbiornik pęknięty przed HP 0 (`voxBreak` P-x: reakcja łańcuchowa łamie wszystkie zbiorniki, albo pęknięcie pod ostrzałem gracza) jest w ogniu i nie wylewa nigdy. Siatki w passie tła, światło z maski słońca jak gruz.

## Decyzje dla użytkownika

1. Przestrzelony, ale niezniszczony zbiornik PRZED HP 0: dziś nie cieknie (płyn rusza dopiero przy upadku i wtedy wycieka przez te dziury). Cieknąca struga z dziury po strzale byłaby naturalna, ale to podpowiedź „tu jest paliwo” przy reakcji łańcuchowej, którą gracz ma odkryć sam. Włączenie to jedna linia w `wGrze.js` (`wlaczWszystkie(true)` przy `start`).
2. Barwa paliwa: bursztyn (nafta). Lód na paliwo z planetoidy sugeruje też paliwo kriogeniczne (bezbarwne, od razu mgła i szron).
3. Ilość: 0,85 wypełnienia i porcja 32 000 j³ (~2500–3100 porcji na zbiornik). Mniej porcji = rzadsza struga, więcej = gęstsza i droższa pamięć.

## Otwarte

- Płyn nie dotyka pokładu ani brył (siatka kubełków solvera jest po kroku pusta, a własna kosztowałaby wstawienie wszystkich węzłów): struga przechodzi przez pomost pod zbiornikiem, rozbryzg jest tylko o skałę i grunt sceny. Planeta z atmosferą (Ziemia, Mars) nie pali płynu.
- Kłąb pary przy samej skale bywa ucięty testem głębi (brak miękkich cząstek: pass nie ma głębi sceny do odczytu).
