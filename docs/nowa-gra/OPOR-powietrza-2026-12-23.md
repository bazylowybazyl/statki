# Opór powietrza: liczby przed i po (2026-12-23)

Prośba użytkownika: „dodaj opór powietrza - statki kosmiczne wolniej latają w atmosferze, ciężej manewrują”. Stan i zasady: reguła
`naped-gry`, § „Opór powietrza”. Pomiar: `node scripts/opor-powietrza.mjs` (rdzeń w Node, płaski sztuczny teren, `supercapital-tn`).

## Prędkość ustalona na pełnym ciągu, lot na wprost [m/s]

Ziemia (Mars i Planeta 21 mają to samo powietrze):

| Wysokość | W przed | W po | W + Shift przed | W + Shift po |
|---|---|---|---|---|
| grunt | 1484 | 536 | 3429 | 975 |
| 2 km | 1495 | 578 | 3783 | 1053 |
| 5 km | 1509 | 650 | 4424 | 1188 |
| 10 km | 1527 | 814 | 5000 | 1465 |
| 15 km | 1539 | 1062 | 5052 | 1859 |
| 20 km | 1545 | 1375 | 5078 | 2342 |
| 30 km | 1549 | 1479 | 5095 | 3619 |
| 40 km | 1550 | 1516 | 5099 | 4981 |
| 60 km | 1550 | 1540 | 5100 | 5067 |
| 100 km | 1550 | 1550 | 5100 | 5099 |

Wenus przy gruncie: W 1033 → 324, W + Shift 1634 → 532. Jowisz na 1 barze: 1540 → 832 i 5060 → 1426, 40 km głębiej 645 i 1047.

## Zejście z 141 km do gruntu i start do 135 km [s]

| | Ziemia przed | Ziemia po | Wenus przed | Wenus po |
|---|---|---|---|---|
| F + Shift | 55 | 61 | 143 | 185 |
| samo F | 110 | 125 | 240 | 308 |
| nurkowanie W + Shift, najpóźniejsze S, potem F + Shift | 46 | 53 | 55 | 110 |
| start R + Shift | 47 | 59 | 146 | 190 |
| start R | 107 | 127 | 250 | 325 |

W nurkowaniu nad Ziemią trzeba było zacząć hamować na 11,8 km przy 5005 m/s, teraz wystarcza 1,8 km przy 1116 m/s. Największe hamowanie
samym oporem w pionowym nurkowaniu: ok. 510 m/s² na ok. 21 km, zmiana przyspieszenia najwyżej 3 m/s² na krok (bez „ściany”).
`supercapital-mars` ma te same czasy z dokładnością do sekundy.

## Manewry na 6 km nad Ziemią

| | Aquila przed | Aquila po | Mars przed | Mars po | Aquila nad Wenus po |
|---|---|---|---|---|---|
| kurs 90° (A / D) | 5,9 s | 8,1 s | 5,8 s | 8,1 s | 13,1 s |
| dziób 45° | 2,5 s | 3,4 s | 2,6 s | 3,5 s | 5,3 s |
| beczka 90° | 1,8 s | 2,3 s | 1,6 s | 2,2 s | 3,3 s |
| w bok po 3 s Q | 190 m/s | 108 m/s | 190 m/s | 108 m/s | 60 m/s |

Zwrot o 90° w locie z ciągiem na 3 km: tor lotu obraca się w 10,7 s zamiast 8,4 s.

## Sprawdzone i odrzucone

- Opór proporcjonalny do samej gęstości: cała utrata prędkości z orbity wypadała na ostatnich kilkunastu kilometrach. Potęga 0,65 dawała
  szczyt 646 m/s² na 14 km i 1270 m/s na 3 km w nurkowaniu, pierwiastek 511 m/s² na 21 km i ok. 1170 m/s.
- Limit gazu malejący z wysokością: to obcięcie prędkości, a nie opór, i nie rusza okrętu, który wpada z orbity bez ciągu.
