# Atlas — koszt pozycjonowania silników, 18 grudnia 2026

## Lot w grze

Pomiar lokalny w Chrome z WebGPU, 1440 × 810, w grze przy Ziemi. Atlas leciał na MAIN z dopalaczem.
W każdej serii kamera powtarzała ten sam ruch po łuku ze zmianą odległości od 1000 do 3600 j.
Przy wyłączonej aktualizacji pętle nadal grały z ostatnio ustawioną panoramą i głośnością.
Podczas pomiaru rejestracja obrazu była wyłączona.

Trzy powtórzenia w kolejności włączone, zatrzymane, zatrzymane, włączone. Po 24 klatkach rozbiegu
na serię zebrano po 180 klatek, łącznie 2160. Czas na wątku gry mierzono przez `performance.now()`
wokół wywołania `modulNapedu.dzwiek` w tej samej klatce co odstęp między wywołaniami.

| Pomiar | Pozycjonowanie włączone | Pozycja zamrożona |
|---|---:|---:|
| Średni czas wywołania na wątku gry | 0,00736 ms | 0,00022 ms |
| Mediana z median odstępów między klatkami w seriach | 4,175 ms | 4,173 ms |

Wywołanie obejmuje całą aktualizację dźwięku napędu, w tym 19 części silników głównych.
To około 0,18% budżetu klatki przy 240 Hz. Różnica odstępów między klatkami mieści się
w rozrzucie między seriami. Zmiana nie dodaje rysunków ani obliczeń GPU.

## Osobny test miksera

W `OfflineAudioContext` stereo 48 kHz mierzono czas wykonania `startRendering()` dla 12 sekund materiału.
Próbki z gry dekodowano przed pomiarem. Po rozgrzewce wykonano po osiem prób na wariant.
Punkt odniesienia to miks ze stałą panoramą boków, z głównym napędem i pionem pośrodku.
W wariancie przestrzennym na każdej czynnej grupie zmieniano parametry głośności i panoramy
240 razy na sekundę, nawet przy małych różnicach, które w grze są pomijane.

| Aktywne ścieżki | Mediana stałego miksu | Mediana miksu przestrzennego | Różnica na 12 s materiału |
|---|---:|---:|---:|
| MAIN i dopalacz | 15,2 ms | 37,4 ms | +22,2 ms |
| MAIN, dopalacz, obie burty i pion | 34,3 ms | 90,4 ms | +56,1 ms |

To czas przetworzenia całego nagrania poza pętlą gry. Rzeczywiste obciążenie wątku audio
zależy od urządzenia i konfiguracji. Wyniki dotyczą napędu jednego okrętu gracza.

## Odsłuch

W osobnym nagraniu z gry na stałym ciągu mnożnik głośności MAIN wynosił 0,133 w szerokim kadrze,
0,995 przy rufie, 0,040 po oddaleniu i 0 poza zasięgiem. Przy przesunięciu kamery w poprzek
rufy panorama zmieniała się od +0,45 do −0,45. Przez cały ruch grała jedna pętla z jednym zapłonem.

## Reaktor i bieg jałowy

Po dodaniu zasilania mierzyłem koszt aktualizacji w spoczynku, z dwiema grającymi pętlami i nieruchomą
kamerą. W 109 klatkach gry przy Ziemi porównałem w obrębie każdej klatki 1500 wywołań aktualizacji
na tej samej migawce z pustą pętlą. Kolejność zmieniała się co klatkę. Mediana czasu jednego wywołania
wyniosła 1,14 µs. Ten pomiar obejmuje odczyt stanu, pozycjonowanie komory rdzenia i 19 części silników
oraz sprawdzenie, czy trzeba zmienić parametry Web Audio. Przy stałej kamerze parametry się powtarzają.

Osobno mierzyłem wykonanie 16 s dźwięku w `OfflineAudioContext` stereo 48 kHz przez odtwarzacz gry.
Planowanie zmian co 1/240 s i dekodowanie FLAC zakończyły się przed pomiarem. Po rozgrzewce wykonałem
osiem prób na wariant, naprzemiennie w kolejności z tabeli i odwrotnej.

| Stan | Mediana czasu miksowania 16 s |
|---|---:|
| Bez czynnych źródeł | 24,2 ms |
| Reaktor i MAIN na biegu jałowym, kamera nieruchoma | 44,8 ms |
| Te same pętle, kamera przesuwana w pionie i na boki | 77,3 ms |

Przy bliskiej nieruchomej kamerze poziom obu pętli razem wyniósł −35,9 dBFS RMS. W tej samej próbie
MAIN z dopalaczem, obydwoma burtami i pionem osiągnął −20,4 dBFS RMS. W nagraniu z gry od wyłączenia
całego okrętu do ponownego rozruchu oba kanały po wygaśnięciu sekwencji były ciche.
