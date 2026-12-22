# Płynność przy kadłubach okrętów (22.12.2026)

Zlecenie: „Przyspiesz Atlasa”, a w trakcie pracy: „atlas wyleci z gry zaraz - jak juz to statki marsa, nowa terrra nova”. Przyczynę znalazłem na Atlasie, a wyniki i porównania obrazu są z „Marsa”, Aquili, Pancernika Marsa i jachtu. Poprawka siedzi we wspólnym kodzie, więc obejmuje każdy okręt na szkielecie.

Pomiary: 5120 × 1440, RTX 5080, gra w Chrome bez okna. Na karcie pracowały w tym czasie inne sesje, dlatego liczby to najszybsze 5–15% próbek, a warianty szły na przemian w tym samym kadrze.

## Skąd brał się koszt

Pass gry z Atlasem na pół kadru (kanion na Marsie):

| Wariant | Pass gry |
|---|---|
| wszystko | 4,30 ms |
| bez płyt kadłuba | 0,27 ms |
| te same trójkąty z najprostszym materiałem | 0,52 ms |
| bez wież albo bez belek | 4,29–4,32 ms |

Płaciliśmy za shader pikseli, nie za geometrię. Płyty leżą warstwami (pancerz, detal, wnętrze, spody) i idą jednym rysunkiem w kolejności modelu, więc ten sam piksel liczył się wiele razy (z czasów wychodzi, że ok. ośmiu).

## Co zrobione

**Przebieg głębi** (`src/3d/okretySzkielet/glebiaKadluba.js`). Najpierw rysuje się sama głębia wszystkich okrętów, potem kadłuby bez zapisu głębi. Karta odrzuca zasłonięte piksele przed shaderem.

- Kadłub nie zapisuje głębi, bo ma `Discard` (okręt za górą albo w chmurze). Razem z zapisem wyłącza to karcie wczesny test: wyżyny 3,83 → 1,31 ms z zapisem, a → 0,86 ms bez niego.
- Pozycja wierzchołka ma w obu programach `@invariant`, żeby kompilator karty nie policzył jej inaczej.
- Działa od 60 px długości okrętu na ekranie. Przy flocie 24 okrętów próg 60 px zamiast 160 px daje karcie dodatkowe 0,2–0,95 ms, a wątek strony kosztuje 0,015 ms na okręt.
- Rusza dopiero po rozgrzewce. Ładowanie urosło o ok. 17 ms, bo kopia bez zapisu dzieli gotowy kod z oryginałem.

**Cień okrętu, który dochodzi w biegu** (`SwiatOkretow3D._wspolnyCien`). three trzyma węzły mapy cienia osobno dla każdego materiału, więc każdy przylatujący okręt budował shader cienia od nowa. Klatka przylotu: 20–23 ms → 4,2 ms.

## Wyniki

| Kadr | Pass gry przed → po | Cała karta przed → po |
|---|---|---|
| „Mars” z bliska (700 j. w pionie) | 4,6–5,1 → 1,2–1,3 ms | 6,2 → 2,7 ms |
| „Mars” cały (1800 j.) | 2,6 → 0,7 ms | – |
| Aquila z bliska | 4,3–4,7 → 1,0–1,1 ms | 5,8 → 2,6 ms |
| Aquila cała | 2,3 → 0,6 ms | – |
| Pancernik Marsa z bliska (500 j.) | 2,8 → 0,6 ms | – |
| jacht „Stella Nova” z bliska | 5,4 → 1,9 ms | 6,1 → 2,8 ms |
| dziewięć okrętów nad kanionem na Marsie | 6,2 → 1,8 ms | 10,2 → 5,6 ms |
| flota 24 okrętów, kadr 4200 j. | 3,1 → 1,7 ms | – |
| flota 24 okrętów, kadr 16 000 j. | 1,7 → 0,8 ms | – |

„Cała karta” to suma etapów od 0,1 ms w górę.

## Sprawdzenie obrazu

Zatrzymana gra, ten sam kadr bez przebiegu, z nim i drugi raz bez (poziom szumu), porównanie każdego piksela:

- „Mars”, Aquila, Pancernik Marsa i jacht ze szkłem i ludźmi, z bliska i z daleka, z cieniem Słońca i bez: różnica najwyżej 1 poziom na 255;
- po ostrzale (zerwane blachy, żar, belki w środku, płyty w locie): najwyżej 1;
- dawny wygląd kadłuba, wymuszone poziomy szczegółów 0,5 i 1: najwyżej 1;
- nad Marsem, z powietrzem i chmurami: 0;
- okręty wbite w zbocze: 3 piksele z 7,4 mln na linii, gdzie grunt przecina kadłub (różnica do 25).

Błędów i pipeline'ów kompilowanych w klatce nie było.

## Co nie pomogło

- Pusty shader piksela w przebiegu głębi: bez różnicy, sterownik sam go pomija.
- Rysowanie samych przednich ścian: tylko 4,3 → 2,6 ms i inny obraz (części otwarte, np. wyloty dysz).

## Jak zmierzyć ponownie

Pulpit `scripts/webgpu/planeta-lotu/pulpit.mjs`, okręty z `__gra.walka.dodajOkret(model, { x, y, z, kurs })`. Przebieg wyłącza na żywo `__gra.wnetrze.okr3d.zasoby.glebiaGotowa = false`. Mapa cienia Słońca idzie w tym samym passie co okręty, więc jej czas trzeba odłożyć osobno.
