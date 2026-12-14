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

### Głębia (scena `zoom`, 1600 × 900, pauza, zoom × 1,002)

| zoom | odległość oka | near | krok głębi przy okręcie | zmienione px okrętu |
|---|---|---|---|---|
| 1,6 | 604 j. | 60 | 0,00036 j. | 0,76% |
| 0,19 (domyślny) | 5084 j. | 508 | 0,003 j. | 1,21% |
| GRANICA_WIERSZ |
| 0,02 | 48 294 j. | 4829 | 0,029 j. | 31,9% (Atlas ~34 px — prawie same brzegi, zmiana skali) |

### 2560 × 720 (32:9)

WYNIKI_32

## Zrzuty

`.tmp/kadr-1600/30-kadr-*.png`, `.tmp/kadr-32x9/30-kadr-*.png` (katalog `.tmp/` poza repozytorium — przebieg do powtórzenia
tym samym poleceniem): 1 — stała, wróg poza kadrem (grot), 2 — sama oddala, 2b — cel 65 tys. j. z namiarem (granica,
pochylenie, grot), 3 — po walce, 4 — kółko w walce, 5 — ładowanie skoku.
