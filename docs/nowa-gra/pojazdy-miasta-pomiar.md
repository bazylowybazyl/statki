# Pojazdy miasta: pomiar kosztu klatki

Stan modeli i modułu z 2026-12-28 (`dema/pojazdy-miasta/`, reguła `pojazdy-miasta`). RTX 5080, 1920 × 1080, MSAA 4, demo `dema/pojazdy-miasta.html`.
Karta: różnica czasu passa sceny z pojazdami i bez nich, klatki na przemian, mediana z 65 par. Dzień i noc różnią się o jeden krok znacznika czasu (0,07 ms).
Układanie partii i ruch: czas procesora na klatkę, mediana. Potoki tworzone w klatce: 0 we wszystkich widokach.

| Pojazdy | Widok | W kadrze | Rysunki | Trójkąty | Karta | Układanie partii | Ruch dema |
|---|---|---|---|---|---|---|---|
| 1000 | budowniczy, 430 m | 280 | 19 | 0,26 mln | 0,07 ms | 0,05 ms | 0,7 ms |
| 1000 | ulica | 260 | 24 | 0,57 mln | 0,13 ms | 0,05 ms | 0,7 ms |
| 1000 | całe miasto w kadrze | 1049 | 16 | 0,44 mln | 0,07 ms | 0,09 ms | 0,7 ms |
| 5000 | budowniczy, 430 m | 240 | 20 | 0,21 mln | 0,07–0,13 ms | 0,12 ms | 4,2 ms |
| 5000 | ulica | 800 | 28 | 0,95 mln | 0,20 ms | 0,14 ms | 4,2 ms |
| 5000 | całe miasto w kadrze | 4900 | 16 | 2,0 mln | 0,33 ms | 0,35 ms | 5 ms |

Pomiar robiony w podglądzie aplikacji, obok pracujących sesji, więc czasy procesora są zawyżone. Wcześniejsza wersja modeli zmierzona osobno
w Chrome (`node scripts/webgpu/pojazdy-demo.mjs --pomiar`, bez innych procesów na karcie) dała przy 5000 pojazdach 0,08–0,22 ms karty, 0,1–0,14 ms na
układanie partii i 2,5 ms na ruch, a cała strona szła 210–420 klatek na sekundę.
