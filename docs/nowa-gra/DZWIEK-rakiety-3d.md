# Dźwięki rakiet i torped w HULLFALL 3D

## Odsłuch

W [demie](../../dema/dzwieki-ai.html#rakiety) można posłuchać bitwy Atlasa z Bellatorem oraz [porównać 13 typów](../../dema/dzwieki-ai.html#typy-rakiet). Bitwa to nagranie z gry. Porównanie powstało w tym samym mikserze Web Audio z kontrolowanymi przelotami na krótkich odcinkach. Obejmuje również karty z katalogu, których okręty obecnie nie używają. W [nagraniu z Marsa](../../dema/dzwieki-ai.html#mars) słychać jeszcze dwa stopnie Hydry.

W grze **F2 → Głośność rakiet** reguluje cały zestaw niezależnie od dział. „Pełna” zachowuje poziom miksera, „ciszej” ustawia 55%, a „wyłączone” zatrzymuje głosy. Nadal obowiązują główna głośność i odległość od kamery.

## Profile

Każdy wpis `MASTER_WEAPONS` z kategorią `rocket` lub `torpedo` ma profil w `src/audio/brzmieniaRakiet.js`. Profil łączy wyrzutnię, zapłon, silnik i głowicę. Określa też wysokość i głośność. Opóźnienie wynika z `parametryRakiety`. Dla pilonów jest zerowe jak w `Walka._parMaszyny`.

| Uzbrojenie | Wyrzut | Silnik | Trafienie w kadłub |
| --- | --- | --- | --- |
| Cruise | komora | marszowy | głowica |
| Fast | komora | szybki | rozprysk |
| Rój, Grad | kaseta | mikro | rozprysk |
| Hydra (`hydra_mirv`) | komora | marszowy | kasetowa |
| Hydra Marsa | wyrzut nosiciela | lot nosiciela | detonacja nosiciela, jeśli nie doszło do rozdziału |
| Mikrorakiety Marsa | otwarcie kasety | rój | małe detonacje |
| Osa Mk I | kaseta | szybki | rozprysk |
| Żądło | pylon | mikro | rozprysk |
| Grom | pylon | szybki | głowica |
| Torpeda lotnicza | pylon | napęd torpedy | ciężki wybuch |
| Siege Mk I i Mk II | prowadnica | napęd torpedy | ciężki wybuch |
| Salwa torped | prowadnica | napęd torpedy | kasetowa |
| Supernova | silos | korona | wybuch plazmowy |

`public/sounds/rakiety/` zawiera 35 zmontowanych plików stereo FLAC 44,1 kHz, w tym 7 pętli. Materiał źródłowy pochodzi z `public/sounds/ai/`, z dogranych warstw według `scripts/dzwieki-elevenlabs.lista-rakiety.mjs` i z syntezy. Dziewięć montaży Hydry korzysta m.in. z `rakKaseta`, `rakKomora`, `rakZaplon`, `rakLotCruise`, `rakLotMale` i `rakGlowica`. Utrata pola i rozpad okrętu są wspólne z działami. `src/gra/walka/torWalki.js` dekoduje każdy adres raz na kontekst audio.

## Zdarzenia i koszt

- `src/gra/walka/dzwiekRakiet.js` czyta po kroku `walka.zd`. `ZD_STRZAL` uruchamia wyrzut. Pierwsze przekroczenie czasu zapłonu przez wiek rakiety uruchamia zapłon. Pocisk przechwycony wcześniej nie zapala silnika.
- `ZD_TRAF` rozróżnia detonację na celu, zapalnik w przestrzeni i przechwycenie (`ZD_ZESTRZELENIE`). Przechwyceniu towarzyszy krótki odgłos odłamków. `ZD_TARCZA` dodaje rezonans i ewentualne wygaszenie pola. Promień testowy F7 ma tylko start i skutek trafienia. Bomby są poza zestawem.
- Hydra Marsa (`mars_hydra`) zapala dyszę po 0,26 s. `ZD_ROZDZIAL` w polu rodzaju `ZD_TRAF` nosiciela uruchamia otwarcie kasety i zapłon roju w tym samym punkcie. Mikrorakiety (`mars_hydra_sub`) zaczynają z czasem silnika ustawionym na próg zapłonu. Nie mają własnych zdarzeń wylotu z wieży. Ich lot i uderzenia są grupowane. Każdy stopień da się osobno zestrzelić.
- Po kroku zostaje lista indeksów rakiet z bieżącej migawki. W klatce `src/audio/rakiety3d.js` dostaje pozycję przesuniętą o prędkość razy `dtO`, jak smuga. Kierunek stereo wynika z prawej osi kamery, a wysokość z prędkości rakiety wzdłuż linii do kamery. Zoom zmienia tłumienie. Pełny poziom obowiązuje do 600 j., cisza od 16 tys. j.
- Każda rodzina silników ma dwa głosy. Głośność salwy ogranicza poziom najbliższej rakiety danej rodziny. Zmiana liczby pocisków nie uruchamia pętli od nowa. Zniknięcie ostatniej rakiety wycisza i zatrzymuje źródło. Pauza, ukrycie karty, warp, wyłączenie i reset wygaszają cały zestaw.
- Pozostałe efekty korzystają z osobnej puli 16 głosów miksera salw w `src/audio/dziala3d.js`. Zgrupowane trafienia Cruise w jednym miejscu mogą inicjować wybuch co 142 ms. Dotyczy to wyłącznie odsłuchu.

## Weryfikacja

`node --test tests/dzwiekRakiet.test.mjs tests/dzwiekDzial.test.mjs` sprawdza m.in. pokrycie kart, nagrania, zapłon, przechwycenia, trafienia, pozycję, limity i zatrzymanie. Liczniki w grze są w `__gra.walka.stats().audioRakiet`. Pole `rakiety` liczy słyszalne silniki, `silniki` liczy aktywne pętle, a `gra` krótkie efekty.

W nagraniu z gry dwie salwy po 57 Cruise i odpowiedź Bellatora wymagały najwyżej 2 pętli i 11 krótkich efektów jednocześnie. W osobnej próbie czterech eskadr w locie wystąpiły Żądło, Grom i torpeda lotnicza. Szczyt wyniósł 6 pętli i 16 efektów. Oba przebiegi zakończyły się bez błędów konsoli i bez synchronicznej kompilacji potoków GPU w klatce.

W pomiarze w Node mediana samej aktualizacji dźwięku dla stałej migawki 57 Cruise wyniosła 3,15 µs, a 95. percentyl 3,80 µs (100 serii po 320 wywołań po rozgrzewce). Przy 512 rakietach ze wszystkich rodzin mediana wyniosła 27,40 µs (100 serii po 60 wywołań). Pomiar z atrapą Web Audio pomija odbiór zdarzeń, tworzenie źródeł, dekodowanie i pracę wątku audio.

W nagraniu Marsa cztery wyrzutnie wypuściły po dwa pociski nośne. Osiem rozdziałów dało dwie grupy odgłosów otwarcia i zapłonu roju. Wszystkie 48 mikrorakiet trafiło w Atlasa. Mikser zagrał cztery grupy trafień i żadnej detonacji nosiciela. Wspólny lot obu stopni zajmował do czterech pętli silników.

W osobnej próbie 48 mikrorakiet Hydry w locie korzystało z dwóch pętli. Dla tej samej migawki po rozgrzewce mediana aktualizacji pozycji wyniosła 2,55 µs, a 95. percentyl 3,11 µs (130 serii po 300 wywołań na atrapie Web Audio).
