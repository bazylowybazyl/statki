# Bomby Atlasa w grze 3D

## Odsłuch

[Z bliska](../../dema/dzwieki-ai.html#bomby) pokazuje zrzut z Atlasa, lot i trafienie w dwa Bellatory. Pierwsza leci bomba atomowa (5). Od 10,25 s słychać bombę plazmową (6). W [drugim nagraniu](../../dema/dzwieki-ai.html#bomby-przelot) kamera znajduje się obok trasy lotu, kilka kilometrów od celu. Atomowa przelatuje z prawej na lewą, plazmowa w przeciwnym kierunku. Oba nagrania z gry mają tę samą korektę poziomu przy eksporcie.

[Supernova (7)](../../dema/dzwieki-ai.html#supernova) ma osobne nagranie z kamery, która leci za gwiazdą i oddala się przy wybuchu. W [porównaniu z atomową](../../dema/dzwieki-ai.html#supernova-porownanie) kamera stoi w miejscu. Oba wybuchy mają ten sam cel i wspólną korektę poziomu przy eksporcie.

W grze **F2 → Głośność bomb** reguluje na żywo trzy bomby Atlasa. Domyślna jest pełna głośność zestawu. „Ciszej” ustawia 55%, a „wyłączone” zatrzymuje wszystkie głosy bomb. Nadal działają poziom główny i tłumienie z odległością. Bomby lotnicze pozostają poza tym zestawem.

## Zdarzenia

- `src/gra/bomby/dzwiekBomb.js` odczytuje `ctx.fiz.bomby.lustro` po kroku. Pierwsza próbka lotu w `LOT_BOMBY` uruchamia wyrzut. Odrzucony rozkaz jest cichy. Kolejne odczyty tego samego pakietu nie powtarzają zdarzeń.
- `wyrzutAtomu` i `wyrzutPlazmy` łączą mechanizm luku z zapłonem. Płomień w `ObrazBomb._lot` i dźwięk ciągu zaczynają się po 0,35 s i narastają przez 0,2 s. `lotAtomu` i `lotPlazmy` to pętle stereo. Pozycja z migawki jest przesuwana do czasu obrazu za pomocą prędkości bomby. Zbliżanie i oddalanie zmieniają ton. W ostatnich 0,165 s lotu ciąg cichnie.
- Wybuch odtwarza `ZD_BOMBA` w punkcie detonacji. W atomowej po pierwszym uderzeniu słychać kolejne grzmoty. W plazmowej impuls po implozji przypada w 0,16 s, a zamknięcie kuli w 1,28 s od zdarzenia. To suma czasów implozji, wzrostu, trwania i zapadania w `ObrazBomb._plazma`. Zmiana tych czasów wymaga dostosowania montażu. Próbki wyrzutu i eksplozji mają stałe tempo.
- Supernova to bomba pod 7. Rakieta Supernova Barrage korzysta z osobnych nagrań. Z chwilą wyrzutu z luku (`wyrzutSupernovy`) gwiazda zostawia smugę, więc od razu narasta pulsująca pętla `lotSupernovy`. W ciągu ⅓ s osiąga pełną moc. Zdarzenie `ZD_BOMBA` rozpoczyna `zapadanieGwiazdy` o długości dokładnie `BOMBY.supernova.implozja` (0,8 s). Odwrócony grzmot i świst urywają się około 0,1 s przed błyskiem. Gdy zegar obrazu osiąga czas błysku, `supernova` łączy dwa uderzenia, ryk strug i wygasający przez 11,57 s pogłos.
- `src/audio/bomby3d.js` przechowuje środek wybuchu i czas błysku. Gdy front liczony przez `promienFrontu` pierwszy raz obejmuje oko kamery do czasu `front.T`, słychać dodatkowe niskie uderzenie. Dla atomowej i plazmowej to `fala` o zasięgu 1600 i 1050 j. Dla Supernovy to `falaSupernovy` o zasięgu 9000 j. Działa niezależnie od ustawień grafiki. Ponowne wejście w ten sam front pozostaje ciche.
- Detonacje mają szerszą panoramę i łagodniejsze tłumienie niż start i lot. Pełny poziom obowiązuje do 600 j., a przy 16 tys. j. nastaje cisza. Pauza, skok, ukrycie karty, wyciszenie i reset wygaszają dźwięk i anulują oczekujące uderzenia fali. Jeśli gracz włączy pauzę podczas zapadania gwiazdy, wybuch i jego fala czekają na wznowienie. Wyciszenie lub reset w pauzie również je anuluje.
- `public/sounds/bomby/` zawiera dwanaście nagrań FLAC 44,1 kHz w stereo. Montaż łączy syntezę, wcześniejsze efekty gry i materiał z grup „Bomby 3D” i „Supernova 3D” w `public/sounds/ai/manifest.json`. Opisy źródeł są w `scripts/dzwieki-elevenlabs.lista-bomby.mjs` i `scripts/dzwieki-elevenlabs.lista-supernova.mjs`.

## Weryfikacja

`node --test tests/dzwiekBomb.test.mjs tests/dzwiekRakiet.test.mjs tests/dzwiekDzial.test.mjs` sprawdza m.in. kompletność nagrań, ruch względem kamery, odrzucone zrzuty, zasięg i jednokrotność fali oraz czyszczenie stanu. `__gra.bomby.stats().audio` udostępnia liczniki. Wspólny kod miksera lotu w `src/audio/rakiety3d.js` pozwala bombom użyć najwyżej 6 pętli (po dwie na rodzaj). Osobna pula 12 głosów do krótkich efektów i wybuchów korzysta z miksera salw w `src/audio/dziala3d.js`.

W nagraniu z bliska uderzenie fali przypadło 0,97 s po zdarzeniu atomowej oraz 0,84 s po zdarzeniu plazmowej. W próbie z boku obie fale skończyły się przed kamerą. Przy pięciu podwójnych zrzutach z odstępem około 40 ms między dotarciem obu frontów mikser odtworzył dziesięć detonacji i pięć uderzeń fali. Impulsy fali w tym samym miejscu dzieli co najmniej 90 ms. Po rozsunięciu celów różnica wzrosła do 450 ms i zagrało dziesięć osobnych uderzeń. Szczyt serii przed eksportem wyniósł około −3,2 dBFS.

W porównaniu pod klawiszami 5 i 7 odległość kamery od obu detonacji wyniosła 1099,4 j. W pierwszych 3 s od błysku poziom RMS nagrania z gry wyniósł −18,83 dBFS dla atomowej i −14,25 dBFS dla Supernovy. Fala atomowej dotarła po 1,23 s, a Supernovy po 0,13 s. W ujęciu z oddalającą się kamerą i dwunastoma Bellatorami fala Supernovy dotarła po 1,89 s. W osobnej próbie z pauzą podczas zapadania wybuch zabrzmiał dopiero po wznowieniu gry.

W pomiarze w Node dla jednej bomby w locie mediana aktualizacji pozycji wyniosła 0,20 µs, a 95. percentyl 0,27 µs. Dwie bomby w locie i dwa wybuchy dały odpowiednio 0,58 i 0,74 µs. Pomiar powtarza tę samą klatkę na atrapie Web Audio w 100 seriach po 800 wywołań po rozgrzewce. Pomija tworzenie źródeł, odbiór zdarzeń, dekodowanie i pracę wątku audio.
