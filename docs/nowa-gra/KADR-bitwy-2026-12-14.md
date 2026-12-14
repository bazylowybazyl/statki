# Kadr bitwy w nowej grze — pomiary (2026-12-14)

Zasady i wpięcie: reguła `kamera`, § „Nowa gra: kadr bitwy”. Tu liczby z przebiegów `node scripts/webgpu/gra-zrzuty.mjs
--sceny kadrWalki` (1600 × 900 i 2560 × 720 — proporcja 32:9), zasięg dział ×4 przełącznikiem, wróg z prawdziwego F3.

## Wróg z AI na `main` trzyma ~3–5 tys. j., nie 6,3

Przy zasięgu ×4 Bellator z AI z F3 trzymał w przebiegach 3,1 / 4,0 / 5,2 tys. j. (dystans z mediany zasięgów baterii
× osobowość; liczba 6,3 tys. j. pochodzi z gałęzi broni). Scena dlatego PRZESTAWIA gracza 6,3 tys. j. na południe od wroga
(wróg u góry kadru), robi zrzut przy przełączniku „stała” i przełącza na „sama oddala”. Wróg z AI podchodzi potem do swojego
dystansu (po 4 s ~4 tys. j.) i kadr się przybliża (histereza: po 1,2 s, gdy wymagany zoom jest bliższy o > 0,12 w log).

## Liczby

### 1600 × 900 (16:9; zoom gracza 0,1875 — Atlas 320 px)

| krok | wynik |
|---|---|
| stała, wróg 6,3 tys. j. na północ | wróg nad górną krawędzią (y −54 px), w kadrze grot „6,23 km” — problem ze zgłoszenia |
| sama oddala | wróg w kadrze po 0,33 s; 90% oddalenia po 1,23 s; zoom 0,1875 → 0,1342 (× 0,72) przy 6 tys. j., potem wróg podchodzi do ~4 tys. j. i kadr wraca do 0,146 (histereza 1,2 s); przeregulowanie 0; Atlas 249 px, wróg (Bellator) 66 px, nad kokpitem (kopuła od y 684) |
| cel 65 tys. j. na zachód, namiar T | zoom na granicy 0,0529 (Atlas 90 px = 10% wysokości), skala celów 0,22, gracz w x 437 (kadr pochylony ku celowi o 60% przesunięcia riga), cel poza kadrem — grot „CEL 65 km · POZA ZASIĘGIEM” |
| koniec walki (wróg usunięty) | zoom rusza po 3,4 s (opóźnienie 2,5 s + sprężyna), człon dokładnie 0 po 10,1 s, zoom 0,18749 / gracza 0,1875 |
| kółko w walce (−240, przybliżenie) | zoom na ekranie 0,1336 → 0,1624 po 2 klatkach → 0,1779 po 0,4 s → 0,1782 po 3 s; automat nie wraca (ręka, człon 0) |
| ładowanie skoku w walce | człon −0,239 → wygaszony (> −0,02) po 0,56 s; kamera napędu prowadzi |
| przebieg | kod 0, 0 błędów konsoli, 0 pipeline'ów synchronicznych |

### Głębia (scena `zoom` osobno — `--sceny zoom`, 1600 × 900, pauza, zoom × 1,002)

| zoom | odległość oka | near | krok głębi przy okręcie | zmienione px okrętu |
|---|---|---|---|---|
| 1,6 | 603 j. | 60 | 0,00036 j. | 0,80% |
| 0,19 (domyślny) | 5079 j. | 508 | 0,003 j. | 0,52% |
| 0,0528 — granica kadru bitwy (Atlas 10% wysokości) | 18 270 j. | 1827 | 0,011 j. | 0,17% |
| 0,02 | 48 251 j. | 4825 | 0,029 j. | 1,13% |

Bez migotania przy granicy kadru (zmiana skali przy zoomie × 1,002 — same brzegi). Uwaga: ta sama scena puszczona zaraz po
`kadrWalki` w jednym przebiegu dała przy 0,02 31,9% zmienionych px — po tamtej scenie w świecie zostają okręty i efekty
(ruch między zrzutami), więc liczby migotania bierz z przebiegu samej sceny `zoom`.

### 2560 × 720 (32:9)

Zoom gracza 0,15 (Atlas 256 px). Sama oddala: wróg w kadrze po 0,28 s, 90% oddalenia po 1,25 s, zoom 0,15 → 0,1195 przy
~4 tys. j. (wróg na północy — szerokość 32:9 nic nie daje, wysokość kadru w j. jest ta sama), przeregulowanie 0, Atlas
204 px, wróg 54 px. Cel 65 tys. j.: zoom na granicy 0,0423 (Atlas 72 px = 10% z 720 wierszy; przy 1440 — 144 px), skala celów
0,44 (szerszy kadr — więcej mieści), gracz w x ≈ 712. Koniec walki: rusza po 3,55 s, człon 0 po 10,2 s. Kółko: 0,1064 → 0,1299
(2 klatki) → 0,1416 (0,4 s) → 0,1418 (3 s), ręka. Ładowanie skoku: człon −0,237 zgaszony po 0,56 s. Kod 0, 0 błędów, 0
pipeline'ów synchronicznych.

## Zrzuty

`.tmp/kadr-1600/30-kadr-*.png`, `.tmp/kadr-32x9/30-kadr-*.png` (katalog `.tmp/` poza repozytorium — przebieg do powtórzenia
tym samym poleceniem): 1 — stała, wróg poza kadrem (grot), 2 — sama oddala, 2b — cel 65 tys. j. z namiarem (granica,
pochylenie, grot), 3 — po walce, 4 — kółko w walce, 5 — ładowanie skoku.

## Runda 2 (przegląd niezależny, 2026-12-14)

Ciągłość środka kadru przy przejściu celu przez granicę oddalenia (czysta geometria, Atlas 1704 j., kokpit, granica 10%;
skrypt pomiaru jak test `granica oddalenia: środek kadru bez skoku…`):

| kadr | kierunek | granica | środek kadru od gracza | największy skok środka na 25 j. ruchu celu |
|---|---|---|---|---|
| 1920 × 1080 | wschód | ~24,6 tys. j. | 728 px (cel 20 tys.) → 709 (26 tys.) → 649 (32 tys.) | 0,36 px (przed poprawką: 728 → 437 px na 100 j.) |
| 5120 × 1440 | wschód | ~49,8 tys. j. | 1944 → 1920 (51 tys.) → 1787 (60 tys.) | 0,48 px (przed: 1944 → 1166) |
| 1920 × 1080 | północ | ~21 tys. j. | 205 → 219 → 219 | 0,10 px |

Cel krążący 23,5 ± 0,8 tys. j. na wschodzie (1920 × 1080): środek stoi (728 px; przed poprawką 441–694 px w rytmie celu); przy
samej granicy (25 ± 0,8 tys. j.) 711–728 px. Granica na wschodzie ~24,6 tys. j. (było ~23,3) — przesunięcie środka jest teraz
przycinane, nie odrzucane.

W grze (scena `kadrWalki`, runda 2; kod 0 w obu rozmiarach, 0 błędów konsoli, 0 pipeline'ów synchronicznych):

| krok | 1600 × 900 | 2560 × 720 (32:9) |
|---|---|---|
| przejście celu przez granicę (krok 250 j., namiar, na zachód) | 20,4–27,6 tys. j.: największy skok środka 3 px | 40,9–55,1 tys. j.: 3 px |
| kółko w walce | 0,1336 → 0,1634 (2 klatki) → 0,1779 (0,4 s) → 0,1782 (3 s); zoom gracza 0,1875 nietknięty; po walce 0,18749 = sprzed walki | 0,1064 → 0,1283 → 0,1416 → 0,1418; zoom gracza 0,15; po walce 0,15 |
| skok z walki (przy Ziemi skok nie rusza — hipercruise; blokada 226 / 130 klatek) | człon −0,379; zoom kamery 0,1284 → nigdy wyżej, najniżej 0,0731 (oddalenie napędu), największa zmiana na klatkę 0,011 (log); po przerwaniu i końcu walki 0,18749 = sprzed walki | człon −0,384; 0,1022 → nigdy wyżej, najniżej 0,0578, 0,018 na klatkę; po — 0,15 |
| koniec walki | zoom rusza po 3,5 s, zoom gracza po 10,1 s | 3,4 s / 9,9 s |

Odwrót AI (punkt 8 przeglądu) — w grze niesprawdzony: tarcze i scena `aiOdwrot` nie są jeszcze w `main` tej gałęzi; w kodzie
wróg w trybie „odwrót” trzyma walkę do 2,0 × zasięg (test w Node).

## Po scaleniu z kierowaniem ognia, tarczami i odwrotem AI (`main` cb7a45d7)

Przebieg `--sceny start,kadrWalki,kierowanie,kadrOdwrot,aiOdwrot` (1600 × 900; 0 błędów konsoli, 0 pipeline'ów synchronicznych;
kod 1 tylko z dawnego progu „zmiana zoomu na klatkę” w skoku z walki — poprawiony, niżej):

- CEL WSKAZANY: neutralna kukła frachtowca wskazana (`walka.wskaz`) 7 tys. j. od gracza — walka kadru, człon −0,43, frachtowiec
  w kadrze; 40 tys. j. (na liście celów, w progu wskazania 86 tys. j.) — walka kadru zgasła, zoom 0,1875 = zoom gracza.
- SKOK Z WALKI (warp ruszył): pierwsza próbka blokady 0,1284 → 0,1266 (0,014 w log — złożenie członu bez skoku); dalej
  oddalenie ładowania napędu 0,127 → 0,066 w 0,8 s (największa zmiana na próbkę 0,076 — to ruch napędu, nie kadru), po kopie
  +0,03 (impuls napędu); zoom kamery ani razu ponad zoom sprzed skoku; po przerwaniu i końcu walki 0,1875.
- ODWRÓT AI (`kadrOdwrot`, kamera nietknięta, próbki 4 Hz): odwrót po 4,2 s ostrzału, wróg najdalej 15,4 tys. j., powrót do
  walki po 34,5 s. Walka kadru przerwana 0 razy; zoom idzie za odległością — podejście (log −0,66 → −0,50), odwrót (−0,38 →
  −1,00, zoom 0,128 → 0,069), postój na najdalszym (19–31 s, histereza przybliżenia), powrót (−1,00 → −0,64); 2 zawrócenia
  kierunku = podejście → odwrót → powrót wroga, bez pompowania. Scena `aiOdwrot` (sesji tarcz) w tym przebiegu: wyjście poza
  zasięg dział gracza po 9,2 s, najdalej 15,4 tys. j., powrót przy tarczy 71% po 22,5 s, znów w walce po 31,9 s, 1 zmiana trybu.
- `kierowanie`: automat 96 strzałów / 94 trafienia wroga, cele wskazane, salwa w 2 cele — bez uwag.

Powtórka `kadrWalki` po poprawce pomiaru (kod 0 w obu; 0 błędów, 0 pipeline'ów synchronicznych): skok z walki ruszył jako warp;
złożenie członu 0,0051 (1600 × 900) i 0,0023 (32:9) w log; największa zmiana na próbkę 0,035 / 0,062 — w ładowaniu warpa
(oddalenie napędu); zoom kamery najwyżej 0,1277 / 0,1020 przy starcie 0,1284 / 0,1022 (bez przybliżania); po przerwaniu
i walce — zoom sprzed walki. Cel wskazany 7 tys. j. w kadrze (człon −0,43), 40 tys. j. — kadr wraca; kółko, granica (skok
środka 3 px), powrót po walce — jak wyżej.
