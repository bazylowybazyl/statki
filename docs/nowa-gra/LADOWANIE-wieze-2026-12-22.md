# Ładowanie nowej gry: wieże okrętów na jednej budowie shadera (22.12.2026)

Zlecenie: skrócić ekran ładowania o budowy shaderów wież, obraz ma zostać ten sam.

## Skąd brał się koszt

- three r183 wkłada numer (uuid) `InstancedMesh` do klucza programu. Wieże miały osobną taką siatkę na każdą część każdej rodziny
  i poziomu szczegółów, więc ten sam materiał budował się od nowa dla każdej z nich: 114 razy w grze (106 części rodzin i osobne
  malowania obudów Iron Skulla).
- W tej samej rozgrzewce wszystkie pozostałe materiały gry razem to 311 budów i 5,7 s. Wieże zajmowały 9,3 s.
- Ukryty koszt po starcie: części z jedną sztuką na wieżę trzymały macierze w buforze uniformów, który three wysyła w całości
  (64 KB na siatkę), nawet gdy w kadrze stoi jedna wieża.

## Co zrobione

- Zwykły `Mesh` z `InstancedBufferGeometry`. Macierz instancji to cztery atrybuty w jednym buforze z przeplotem, a pozycję i normalną
  składa materiał (`MaterialWiez` w `src/3d/okretySzkielet/wieze3D.js`) tym samym wzorem, którym robił to three.
- Wszystkie części mają ten sam zestaw atrybutów. `aAO` z plików Blendera nie wchodzi do geometrii: materiał wież go nie czyta,
  a sama jego obecność w części rodzin dałaby drugi klucz.
- Dawny wygląd kadłuba (F2) ma teraz własną mapę otoczenia także na wieżach (`osobneMapy`). Kosztuje to jedną budowę więcej;
  poprzednia próba na `InstancedMesh` dokładała 10 s.

## Wyniki

Gra w Chrome bez okna, RTX 5080, te same ustawienia, dwie pary przebiegów jeden po drugim (druga w odwrotnej kolejności). Na komputerze
pracowały w tym czasie inne sesje, więc obok jest kontrola: budowy wszystkich pozostałych materiałów, których ta zmiana nie dotyka.

| | przed | po |
|---|---|---|
| budowy shaderów wież | 114 | 2 |
| ich czas | 9,3 i 8,7 s | 0,18 i 0,16 s |
| wpis rozgrzewki „wieże okrętów (gra)” | 8,3 i 8,0 s | 0,06 i 0,11 s |
| wpis „drugi wygląd kadłuba” (teraz z własną mapą) | 0,05 i 0,04 s | 0,14 i 0,13 s |
| cały etap kompilacji | 14,3 i 13,3 s | 6,1 i 6,6 s |
| kontrola: pozostałe materiały, 311 budów | 5,7 i 4,8 s | 5,5 i 5,8 s |
| macierze wież wysyłane na kartę w locie | 644 KB na klatkę | 9 KB na klatkę |

Część budów wież wypada poza ich własnym wpisem (wieże widoczne w pierwszej klatce kompiluje przegląd sceny), stąd 9,3 s wobec 8,3 s.

Całe ładowanie na zegarze waha się o kilka sekund zależnie od tego, co liczą inne sesje, dlatego obok stoi czas procesora wątku strony.
Cztery ładowania na przemian w jednej przeglądarce (przed, po, po, przed):

| | przed | po |
|---|---|---|
| całe ładowanie | 67,8 i 64,0 s | 59,2 i 60,5 s |
| procesor wątku strony | 50,5 i 44,2 s | 37,8 i 36,3 s |

Dwie wcześniejsze pary: 66,1 → 56,9 s oraz 56,4 → 56,7 s (w tej drugiej etapy przed kompilacją, których zmiana nie dotyka, trwały akurat
o 7 s dłużej). Średnio z dziewięciu ładowań: 64 s przed, 57 s po.

## Co zostało na ekranie ładowania

Te same dziewięć ładowań, etapy z `__gra.stats().czasy`:

| etap | czas |
|---|---|
| cień pasa asteroid (`beltWorld.precompute`, wątek strony) | 10,5–17,8 s |
| okręty: obraz, worker fizyki, pliki LOD | 12,2–20,7 s |
| pas: start na karcie (`asteroidBelt.initGpu`) | 3,4–8,5 s |
| moduły gry | 4,6–7,1 s |
| kompilacja shaderów po tej zmianie | 5,4–7,3 s |
| ring Ziemi | 3,9–4,9 s |

Cień pasa zszedł z ekranu ładowania tego samego dnia: `LADOWANIE-cien-pasa-2026-12-22.md`.

## Obraz

Dawny i nowy moduł rysowały te same wieże w tej samej otwartej grze, na tej samej klatce z zatrzymanym zegarem. **0 pikseli różnicy we
wszystkich 25 kadrach** (1600 × 900), przy zerowym szumie między dwoma zrzutami tej samej wersji.

- Kadry: Atlas, Bellator, Iron Skull, superkapitały Marsa i Terra Novy z bliska, cała grupa z daleka, 57 wież lecących po oderwaniu,
  galeria po jednej wieży każdej rodziny. Kadłuby przechylone, różne kursy i pochylenia luf, wirniki w obrocie, lufy w trakcie odrzutu.
- Galeria pokazuje 28 wież naraz: każdą rodzinę i każde malowanie Iron Skulla, raz w pełnym, raz w uproszczonym modelu, w obu wyglądach
  kadłuba. Wszystkie są w kadrze (sprawdzone na pikselach), więc porównanie obejmuje każdą ze 114 części.
- Kontrola, że porównanie coś mierzy (14 z tych kadrów): na zrzucie „przed” karta rysowała wyłącznie siatki dawnego modułu, na „po”
  wyłącznie nowego, a zrzut bez wież różni się od nich o co najmniej 75 tys. pikseli.
- W ruchu (lot z beczką i zwrotem) 78 buforów macierzy odczytanych z karty zgadza się z macierzami swojej klatki.
- 11 modeli okrętów dodanych w biegu, trzy kadry, oba wyglądy: 0 pipeline'ów skompilowanych w klatce.

## Przy okazji: łuna Słońca na wieżach

Mapa otoczenia ma łunę wypieczoną w jednym kierunku i obraca się za Słońcem. Obrót dostawały tylko płyty, więc na wieżach łuna stała
w miejscu: przy domyślnym starcie gry 110° od Słońca. Teraz wieże biorą ten sam obiekt obrotu co płyty (`SwiatOkretow3D.obrotOtoczenia`),
w obu wyglądach, bez dodatkowej budowy shadera.

Sprawdzone w grze przy domyślnym starcie: obrót na płytach i na wieżach jest ten sam. Na wielkiej wieży „Marsa” z bliska zmienia się
6–10% pikseli kadru, średnio o 8–10 / 255: ściany odwrócone od Słońca gasną, znika fałszywy błysk przy nasadzie luf. Na Atlasie z daleka to około
tysiąca pikseli i gołym okiem tego nie widać. Porównanie obrazu wyżej ma ten sam obrót po obu stronach, więc mierzy samą przeróbkę wież.

## Jak sprawdzić

- `node --test tests/lodWiez.test.mjs`: prawdziwe wpisy rozgrzewki na atrapie karty dają dokładnie dwie budowy (po jednej na wygląd),
  każdy wygląd wiąże swoją mapę, w klatce nic się nie kompiluje, a na kartę idą tylko macierze narysowanych wież.
- W grze: `Core3D.warmup.stats.grupy` (wpisy „wieże okrętów…”) i `__gra.stats().pipelineSync` = 0.
