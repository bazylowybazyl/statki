# Obrót okrętu gracza z momentu dysz — pomiary i historia (2026-12-21)

Stan i zasady: reguła `naped-gry`, § „Obrót kadłuba z dysz”. Tu tylko liczby i to, co po drodze nie działało.

## Budżety dysz (przyspieszenie kątowe osi kadłuba, wszystkie dysze żywe, szkielet rzadki, masy z gry)

| Okręt | Beczka (X) | Dziób w dół / w górę (Y) | Zwrot (Z) | Tabela A/D przed zmianą |
|---|---|---|---|---|
| Atlas | 62,5°/s² | 20,3 / 18,9°/s² | 10,4°/s² | 12°/s² + tłumienie silnika belek 0,2 /s |
| Supercapital Marsa | 72,1°/s² | 18,4 / 16,0°/s² | 11,1°/s² | 12°/s² |

Atlas: masa 800 000, bezwładność z węzłów 1,33 · 10¹⁰ / 1,37 · 10¹¹ / 1,46 · 10¹¹. Pozostałe okręty rejestru mają dysze
zwrotu w obie strony (21–128°/s²) — gracz nimi dziś nie lata.

## Czasy (Atlas, 60 Hz; trzymanie tak, by stanął na kącie; „stoi” — tempo < 0,2°/s)

| Manewr | Dysze: trzymaj / stoi po | Dawny tryb |
|---|---|---|
| Beczka 90° | 1,2 / 2,4 s | 1,0 / 2,1 s |
| Dziób 45° | ~2,0 / 3,1 s | 2,0 / 3,8 s (ogon regulatora P) |
| A/D 30° | 1,7 / 3,4 s | 1,9 / 3,2 s |
| A/D 90° | 5,0 / 6,75 s | 5,2 / 6,5 s |
| Beczka w lewo 90°, bez 3 górnych dysz lewej burty (30,6°/s²) | 2,0 / 3,0 s | — |
| Dziób w górę 45°, bez 2 dolnych dysz dziobu (8,3°/s²) | 2,8 / 3,9 s | — |
| A/D w lewo 90°, bez dyszy dziobu skręcającej w lewo | 6,7 / 8,4 s | — |
| A/D w prawo 90°, ta sama dysza rozbita (rozpęd pełny, hamowanie słabe) | 3,3 / 8,4 s | — |

Powrót do płaszczyzny gry (Home): 100 j. — 4,9 s, 400 j. z przechyłem — 6,8 s, ±950 j. (także z pleców) — 8,8 s,
bez przestrzału.

## Co nie działało po drodze

- Kąt zadany liczony z tempa sprzed kroku: okręt przestrzeliwał o ~3%; z ciągłym w² / 2α stawał o w · dt / 2 przed kątem
  i regulator dochodził ~0,5 s.
- Beczka zaczęta w czasie hamowania pochylenia zostawiała skręt ~1,2° (oś obrotu musi nadążać za dziobem, a dysze zwrotu
  są najsłabsze). Skalowanie całej zmiany do najciaśniejszej osi pogorszyło to kilka razy; pomogło trzymanie kursu.
- Bez stabilizacji Spacja i Home kończyły wyrównywanie z resztką 0,17°/s — po 30 s ~5° przechyłu.
- Kurs zapamiętany bez ruchu ostatniego kroku hamowania (0,003°) — sekunda niepotrzebnego dociągania.
