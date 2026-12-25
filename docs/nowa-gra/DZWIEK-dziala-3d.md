# Dźwięki dział w HULLFALL 3D

## Odsłuch

W [demie](../../dema/dzwieki-ai.html#dziala) są dwa nagrania stereo dział Atlasa i pozostałych okrętów. „Walka” to 30 sekund z gry, z cięciami między ujęciami. „Arsenał” to 40 sekund montażu z rozdzieleniem wystrzału i trafienia w czasie i panoramie. Przyciski przewijają do wskazanej broni. Na początku drugiego nagrania Tempest kolejno trafia w tarczę i w pancerz.

[Uzbrojenie Marsa](../../dema/dzwieki-ai.html#mars) ma osobne nagranie z gry. Wybór okrętu w grze jest pod **F2 → Okręt gracza → Mars → Zastosuj**. Dwa stopnie Hydry opisuje [dźwięk rakiet](DZWIEK-rakiety-3d.md). W [porównaniu broni](../../dema/dzwieki-ai.html#mars-arsenal) wylot jest z lewej, a trafienie z prawej.

W grze F2 → „Głośność dział” steruje całym zestawem na żywo. Ustawienie pełne korzysta ze wspólnego poziomu głównego 70%. „Ciszej” skaluje poziom dział do 55%, a „wyłączone” zatrzymuje wszystkie głosy. Przy blokadzie automatycznego odtwarzania pierwszy klawisz lub kliknięcie wznawia wspólny kontekst napędu i uzbrojenia.

## Od strzału do wybuchu

- `src/audio/brzmieniaDzial.js` wiąże 48 kart broni z wystrzałami i trafieniami. Kalibry w rodzinie różnią się siłą i wysokością. Część kart to zapas katalogu. Zestaw pomija wyrzutnie, torpedy, bomby i hangary.
- `src/gra/walka/dzwiekDzial.js` odczytuje po kroku migawkę `walka.zd` gracza, innych okrętów i myśliwców. Wylot bierze z `ZD_STRZAL`, pancerz lub mały cel z `ZD_TRAF`, a pole i jego utratę z `ZD_TARCZA`. Trafienie czeka na wynik fizyki. Pudło pozostawia tylko wystrzał. Zestrzelenie rakiety nie dodaje odgłosu jej eksplozji.
- Trafieniu z działa w tym samym kroku co zdarzenie `RDZEN` lub `SMIERC` tego okrętu towarzyszy wybuch rozpadu. Przy równoczesnych obrażeniach z kilku źródeł to przybliżenie, bo zdarzenie utraty okrętu nie podaje sprawcy. F7 używa odpowiednio dźwięku Tempesta albo Yamato L dla testowych promieni z kamery.
- Hexlance i Gungnir zaczynają ładowanie w fazie `ladowanie`, wystrzał wynika ze zmiany licznika `strzal`. Przebicie i cięcie wymagają kontaktu z uszkodzeniem belek lub płyt. Po przerwaniu ładowanie wygasa. Po pauzie zaczyna od aktualnej fazy. Jeśli zmienia się `chargeTime`, trzeba też zmienić długość nagrania.
- Na Marsie `ok.deimos.stan` prowadzi ładowanie przez 3 s w punkcie osi baterii. Strzały wynikają z `ZD_STRZAL` każdej lufy. Dwa zdarzenia w parze łączą się w jeden huk, następne pary nadchodzą co 0,30 s, dopóki trwa ostrzał. Każda wieża Valkyrie ładuje obie lufy przez 0,28 s według `ok.walka.ladowanie[i]`. Źródło znajduje się w jej czopie. Przerwanie ładowania, zniknięcie okrętu lub zmiana fazy wygasza dany głos.
- Dwa warianty Phobosa oddają naprzemienne impulsy. Krótszy laser PD i Phobos mają wspólne trafienie wiązką. Flak rozdziela wystrzał i odłamki na pozycji zapalnika także przy celu o id −1.
- `src/audio/dziala3d.js` obsługuje maksymalnie 28 głosów, w tym do sześciu najlepiej słyszalnych źródeł ładowania. Mikser rozpoznaje źródło po broni, okręcie i numerze wieży. Grupuje równoczesne strzały pobliskich luf (do 1050 j.), zachowuje dwa oddalone miejsca na brzmienie i dodaje najwyżej 2 dB za liczbę luf. Dla każdej serii odtwarza krótkie impulsy zgodne z rytmem zdarzeń. Zmiana nagrania i lekkie odstrojenie są deterministyczne.
- Pozycje w scenie to `u.X + x, u.Y + y, z`. Mikser aktualizuje odległość i panoramę po ustawieniu kamery. Tłumienie z `przestrzenSilnikow.js` jest podniesione do potęgi 0,75. Dźwięk jest pełny do 600 j. i zanika do zera przy 16 tys. j. Pauza, ukrycie karty, warp i reset przerywają odtwarzanie.
- W `public/sounds/dziala/` jest 56 gotowych plików FLAC stereo 44,1 kHz. Montaż łączy syntezę, filtrację i pogłos z próbkami z manifestu, w tym z grupą „Artyleria 3D” z `scripts/dzwieki-elevenlabs.lista-dziala.mjs`. Dla Marsa powstało 15 montaży m.in. z próbek `wiazkaPuls`, `laserPD`, `dzialaSzyny`, `dzialaPlyta`, `flakM`, `flakRozprysk`, `mjolnirStrzal` i `atlasPrzelom`. Pliki źródłowe są w `public/sounds/ai/`. Gra czyta gotowe FLAC.

## Sprawdzenie

`node --test tests/dzwiekDzial.test.mjs` sprawdza karty, pliki, salwy, odległość, strony, wykluczenia, skutki trafień, pauzę, ładowanie i limit głosów. W narzędziach `__gra.walka.stats().audio` pokazuje liczbę wczytanych nagrań, odtworzenia wg brzmienia, aktywne głosy i maksimum.

W próbach Chrome z WebGPU w 1440 × 810 wystąpiły trafienia Tempestem w pole, detonacja Yamato, przebicie i rozpad, cięcie Gungnirem, obie baterie Iron Skulla, CIWS Atlasa i Helios PD frachtowca. Maksimum w przebiegu z obroną punktową wyniosło 9 głosów, z 19 wieżami CIWS Atlasa. Licznik synchronicznej kompilacji podczas gry wyniósł 0.

W próbie Marsa w Chrome z WebGPU w 1440 × 810 anulowanie ładowania klawiszem 4 wygasiło dźwięk bez strzału. Po ponownym potwierdzeniu celu osiem wylotów dało cztery odgłosy strzału i cztery przebicia Atlasa. Cała scena z Phobosem, Valkyrie, Hydrą i obroną przed 57 rakietami przeciwnika zajęła maksymalnie 10 głosów dział. Liczniki pominiętych głosów i synchronicznych kompilacji wyniosły zero. W ujęciu obrony rakiety grają na poziomie „ciszej” (55%).

Pomiar samego odświeżenia pozycji po obsłużeniu kolejki na tej samej klatce, po 320 powtórzeń, dał medianę 0,20 µs i 95. percentyl 0,27 µs w 175 klatkach z aktywnym dźwiękiem. Przy obu tych próbkach grały dwa głosy. Pomiar pomija tworzenie źródeł, odbiór zdarzeń fizyki, dekodowanie i pracę wątku audio. Nie jest miarą całkowitego kosztu walki.

Na stałej migawce Marsa z jednoczesnym ładowaniem Deimosa i dwóch wież Valkyrie odświeżenie głosów w Node trwało zwykle 0,34 µs (95. percentyl 0,55 µs). Przy 12 Marsach i 36 ładowaniach wynik wyniósł 3,60 i 4,56 µs. Próba na atrapie Web Audio po rozgrzewce obejmuje 130 serii po 500 i 240 klatek, bez tworzenia źródeł i bez pracy wątku audio.
