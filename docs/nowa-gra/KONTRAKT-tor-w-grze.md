# Tor szybkiego ruchu w grze: umowa między częściami

> Zlecenie użytkownika 2026-12-22: „kolej ringowa, ta szybkiego ruchu platformą, nią się mogę przejechać?” i zgoda „Tak, zacznij teraz”, od gotowych odcinków. Wymiary, odcinki i wygląd: `KONTRAKT-tor-ringu-planety21.md`. Umowę zmienia sesja prowadząca.

## Pierwsza wersja

Przejazd od przęsła 195 do Korony miasta B: przedmieście, pustka, fabryki, pustka, Akwedukt, szybki tunel, nawa, rampa, puszczenie w kanale. Ok. 68 s. Modele zaczynają się na 192 (koniec zejścia); trzy przęsła zapasu chowają koniec szyn za kadrem. Start stoi na platformie z zamkniętymi uchwytami. Wyrzutnia w mieście A, zejście i czoła miast dojdą później (powstają osobno w Blenderze); do tego czasu krawędzie miast są zamknięte prostą ścianą.

Działa na ringu Planety 21 i na ringu dużej Ziemi. Bez toru (przełącznik wyłączony) gra i ring mają być identyczne jak przed zmianą: te same instancje, te same shadery, zero kosztu.

## Czyste moduły (gotowe, testy `tests/tor21Trasa.test.mjs`)

- `src/game/tor21/przerwa21.js`: `ustawPrzerwe21(orbita)` zaraz po `planOrbity21`; `sektorWPrzerwie21(o, k)`, `wPrzerwie21(o, s, r)`. Bez przerwy zawsze false.
- `src/game/tor21/trasa21.js`: `utworzTrase21(orbita, { start })` → `os`, `poza`, `krok`, `limit`, `pojazdy`, `przeslo`, `srodek`, granice (`sStart`, `sA`, `sB`, `sRampy`, `sKorony`); tabele `ODCINKI_TORU`, `KOTWICE_TORU`, `PASY_TORU`, `RUCH_TORU`, `modulToru(n)`.
- Położenia z `poza` są względem środka ringu w osiach sceny (jak `punktOrbity21`), metry = jednostki gry. Osie części toru: +X kierunek jazdy, +Y kosmos, +Z góra, zero na osi pasa.

## Pliki i właściciele

| Część | Pliki |
|---|---|
| Eksport | `scripts/blender/tor21/eksport_gry.py`, `scripts/tor21-gry.mjs`, `assets/terra-nova/tor21/*`, `tests/tor21Zestaw.test.mjs` |
| Rdzeń | `src/okrety-szkielet/naped/tor.js`, wpięcia w `scena.js`, `fizyka.worker.js`, `migawka.js`, `fizykaZdalna.js`, `tests/tor21Lot.test.mjs` |
| Obraz | `src/3d/tor21/*`, `tests/tor21Obraz.test.mjs` |
| Przerwa w ringu | małe wstawki w `src/game/ringStocznia/*`, `src/3d/ringStocznia/*`, `src/game/propaganda/ukladCiagow.js`, `tests/tor21Przerwa.test.mjs` |
| Klej | `src/gra/tor/*`, wpis w `src/gra/moduly.js`, wstawki w `src/gra/stocznia/*`, `src/gra/kamera.js` tylko gdy trzeba, `scripts/webgpu/tor-gra.mjs`, `tests/tor21Klej.test.mjs`, reguła `.claude/rules/tor-ringu.md` i wiersz w `AGENTS.md` |

Pliki ringu i okrętów edytują w tym samym folderze także inne sesje. Tylko małe wstawki narzędziem Edit, plik czytany tuż przed zmianą, żadnego przepisywania całych plików, cofania cudzych zmian, `git stash`, `checkout` ani commitów.

## Zestaw modeli `assets/terra-nova/tor21/`

- `tor21.json`: `{ wersja, przeslo: 1891.958, czesci: { <id>: { modul, odmiana, rodzaj: 'przeslo'|'wyroznione'|'tunel'|'rampa'|'szyny'|'platforma', poziomy: [{ plik, trojkaty, prostokat }, …], szklo?, ekrany? } }, przesla: { "<n>": ["<id>", …] }, zamkniecia: … }`. Numery przęseł 192–1040; rozkład bierze się z funkcji `odmiana(n)` modułów Blendera, nigdy z drugiej tabeli w JS.
- Siatki części: jedna geometria na część i poziom, metry, atrybuty `position`, `normal`, `color` (RGB liniowe + kod powierzchni w alfie, słownik w kontrakcie wymiarów). Szkło (kody 0,471–0,474) i powierzchnie „Ekran …” (z UV) jako osobne geometrie części.
- Trzy poziomy: 0 pełny (do 60 / 90 tys. trójkątów), 1 średni (do 6 / 8 tys.), 2 daleki (do 300 / 400). Sylwetka i barwa poziomów mają się zgadzać, bo przełączenie widać z bliska.
- Szyny są osobną częścią wspólną dla całego toru, z maską cewek (fala światła) w danych.
- Rampa: szyna główna wygięta po osi rampy, reszta prosta. Długość rampy na obu planetach różni się o ok. 0,5 km (Korona względem przęsła 997), więc koniec dopasowuje obraz, a nie model.
- Platforma Atlasa i pięć małych (jacht, liniowiec, kurier, fregata, niszczyciel, obie strony ruchu) jako części `platforma`.

## Rdzeń

- `sc.tor` istnieje tylko, gdy strona wyśle rozkaz `tor('trasa', dane)` (R planety, kąt, krok, początek fizyki, start). Rozkazy: `start` (ustawia gracza na platformie w `sStart`), `jedz` (rusza), `przerwij` (hamuje i puszcza dopiero w kanale; w przerwie uchwyty trzymają).
- Na platformie okręt jest prowadzony kinematycznie, jak w hipercruisie: prędkość ciała = prawdziwa prędkość po łuku (czyta ją rozmycie ruchu), ustawienie dokładnie wzdłuż osi toru z pochyleniem, bez zderzeń (`duch`), broń i tarcza działają. Bez dryfu: po 65 s błąd położenia poniżej 1 m.
- Napęd (warp, hipercruise, TRAVEL TO) jest na platformie zablokowany z komunikatem. Po puszczeniu przy Koronie wraca zwykły lot z prędkością 500 m/s wzdłuż kanału.
- Migawka: `tor: { stan: 'czeka'|'jedzie'|'puszcza'|null, s, v, czas, zostalo, uchwyt, trzyma, hamuje, pusta }`, lustro strony `fiz.torStan`. `pusta` { s, v, uchwyt } albo null — platforma, która oddała okręt i zjeżdża szyną za Koroną (`trasa.pozaPustej`); jej czas nie zależy od `stan`. Stan `puszcza` trwa jeszcze 4 s po uwolnieniu okrętu, więc kamera, sterowanie i blokady patrzą na `trzyma`, nie na `stan`.

## Obraz

- `wczytajTor21({ trasa, uklad, slonce, zestaw? })` → `{ siatki, pozycja(oko, czas, gotowe, cam), gracz(s, uchwyt, rama, jedzie), pojazdy(czas), stan, bryly(R), dispose }`. Jeden rysunek na część i poziom (instancje), siatki trafiają do grupy `RingStocznia`, rozgrzewka jak reszta ringu.
- Jeden materiał przęseł w TSL: ten sam słownik kodów co na ringu, światło i cień jak przęsła (`swiatloPortu`, `swiatloRingu().walka`), powłoka fabryki jako odchyłka, bez tekstur poza wspólnymi arkuszami.
- Fala światła: jasność cewki = maska × funkcja odległości od platformy (wzór `fala.py`). Rytm 250–1000 m wygaszany z prędkością według reguły `rozmycie-ruchu`.
- Statki na pasach bocznych: gotowe modele gry z instancjami i poziomami, dysze i światła, pudła dla rozmycia ruchu.
- Precyzja: pozycje instancji względem początku przy oku, duże liczby tylko na CPU.
- Budżet: do 1,5 mln trójkątów i 40 rysunków w kadrze, praca procesora poniżej 0,5 ms na klatkę bez zmiany przęsła; zero pipeline'ów w biegu.

## Klej

- F2 „Tor szybkiego ruchu” (`torRingu`, przeładowuje grę): włączony (domyślnie) / wyłączony. Włączony robi przerwę w ringu, wczytuje tor i dokłada do listy startów stację i platformę; działa z ringiem Planety 21 i z układem „Duże planety”. Bez ringu Terra Novy nic nie robi i mówi o tym w opisie.
- W rusza platformę, F9 wraca na start. HUD pokazuje prędkość, odcinek i czas do miasta.
- Kamera: niski kadr za rufą z kontraktu (oko 3249 m od celu, strop 650 m, w tunelu 575 m), Alt i kółko działają jak w ringu.
- Ekrany na torze obsługuje moduł propagandy, jeśli da się to zrobić bez przebudowy; inaczej zostają zgaszone i jest to zapisane.

## Uzgodnienia z sesją światła ringu (2026-12-22, 23:32)

- `nawierzchnia21.js`, `swiatloRingu.js`, `odbiciaRingu.js`, `materialMetropolii.js`, `sylwety21.js`, `swiatloUlicy.js`: tamta sesja ma je w pracy. `nawierzchnia21.js` zmieniamy na samym końcu, dopiero po jej sygnale (plik `.tmp/tor21-przerwa/nawierzchnia-wolna` tworzy sesja prowadząca). Pozostałych nie ruszamy.
- Wolne: `dzielnice21.js`, `orbita21.js`, `bramy21.js`, `przesla21.js`, `ukladCiagow.js`. Punktowe wstawki dozwolone: `modul.js`, `transport21.js`, `metropolia21.js`. Pliki zawsze w stanie, który się uruchamia: na tym drzewie idą pomiary w grze.
- „Identyczne bez przerwy” sprawdzamy względem kopii drzewa sprzed naszych wstawek, nie względem HEAD: drzewo różni się od HEAD także cudzymi zmianami.
- Światło w przerwie: `posrednie`, `posrednieGruntu`, `swiatloUlicy`, `latarnie` i `cienDzielnicy` czytają plan miasta, który o przerwie nie wie, więc tor dostałby cienie nieistniejących domów. Materiały toru ich nie używają. `walka(N, rel)` jest bezpieczne, bez trzeciego argumentu.
- Zmiany tamtej sesji nie są w commicie. Do commita idą tylko nasze fragmenty plików wspólnych.

## Rozjazdy i obwód (2026-12-23, wieczór)

- Rozwiązanie „dokąd prowadzi dalej”: jedna przerwa w ringu i dwa miasta wystarczają na pętlę. Zwrotnica stoi 58 przęseł przed miastem B, obwód zawraca łukiem nad planetą na
  wielki pas z naprzeciwka i kończy się przed Bramą miasta A. Każdy kierunek da się przejechać do końca.
- Trasa: `utworzTrase21(orbita, { start, rozjazdy })`. Bez `rozjazdy` droga na ringu, prędkości i czas przejazdu są takie jak przedtem. `start` ≥ `NA_OBWODZIE` (1e5) to kilometry od zwrotnicy (narzędzia).
- Rdzeń: `tor('trasa', dane)` ma pole `rozjazdy` (0 / 1), rozkaz `tor('kierunek', 'zjazd' | 'prosto')` działa od stania w wyrzutni, `tor('priorytet', bool)` włącza i wyłącza pierwszeństwo.
  Migawka toru ma dodatkowo `wybor`. Po `trasa`, `start` i osadzeniu na platformie w mieście A kierunek to 'zjazd', czyli miasto B (Palma Nova).
- Pętla powrotna do miasta A (obwód) wymaga rozkazu `kierunek: 'prosto'` po `start` albo po osadzeniu. Z miasta B zwrotnicy nie ma i `wybor` to 'prosto'.
- Zestaw: pole `obwod` w `tor21.json` = { luk: [[id…] na przęsło], zjazd, podpora }, a nowe części mają `obwod: true` w opisie. Statki `atlas`, `frachtowiec`, `pancernik`, `aquila` w `tor21-statki`.

## Stan po złożeniu (2026-12-23)

- Pochylenie w `os()` to cięciwa pod platformą ±800 m (`POL_PLATFORMY`), nie styczna do toru: na wjeździe na rampę platforma nie wcina się w szyny.
- Zestaw modeli ma dodatkowo pola `fala` (cewki), `para` (warstwa pary, rysowana do ok. 16 km) i `lampy`. Podgląd zestawu bez gry: `scripts/tor21-podglad.mjs`.
- Studnie nawy przebijają dno kanału (`studniaNawy(n)` w `krawedziePrzerwy21.js`); gdy oko jest w tunelu, `klockiStoczni3D.podMiastem` chowa miasto nad nim.
- Opis dla kolejnych sesji: reguła `.claude/rules/tor-ringu.md`. Przejazd w prawdziwej grze sprawdza `scripts/webgpu/tor-gra.mjs`.
- Wyrzutnia, zejście i czoła miast są w grze (2026-12-23): przęsła zestawu od 157, start na 158,4672 (`PRZESLO_STARTU`), Brama na 160, Klif na 858. Nowe pola `tor21.json`: `czola.<nazwa>` = `{ przeslo, czesci }`, `wysokosci.<n>.<id>` (o ile część stoi wyżej niż oś pasów), a w części czoła `czolo`, `luna`, `bloki` i ekrany z `nazwa`. Część zejścia z jednym poziomem w `poziomy` nie ma uproszczonych: wozi je konstrukcja tego przęsła.
- Budżet w kadrze: do 1,75 mln trójkątów i 42 rysunków na torze; na zejściu, gdzie każde przęsło jest inne, do 110 rysunków.
- Ekrany czół i pasy haseł zejścia mają treść (2026-12-23): `src/game/propaganda/ukladCzol.js`, `src/3d/propaganda/ekranyCzol.js`, dane `EKRANY_CZOL` i `TASMY_CZOL`. Napis na czole stoi z miastem, pas zejścia jedzie z platformą jak reszta toru. `obraz.ekrany` ma dla czół pole `przesloCzola`, a `pokazEkrany(false)` chowa wszystkie własne tafle zestawu.
- Do zrobienia: przerwa w radarze i w trasach podróży.
- Platformę gracza wybiera `src/gra/tor/platforma.js` z wymiarów kadłuba (jacht ma własną). Hasła na torze: `src/game/propaganda/ukladToru.js`, w pędzie treść jedzie razem z platformą.
- Cienie Słońca na mieście (`src/3d/ringStocznia/{cienSlonca21,rzucajacy21}.js`, sesja światła ringu, 2026-12-23): materiały toru nie używają `cienSlonca`, bo mapa zna tylko budynki miasta. Warunek „czy budynek stoi” z `wPrzerwie21` jest w `metropolia21.js` i `rzucajacy21.js`: zmiana idzie w oba miejsca (test `ring21CienSloncaMiasto`).

## Dokowanie i kolejka (2026-12-23)

Zlecenie użytkownika: „nie uzywamy silnikow statku […] statek nalezy wylaczyc wpinajac sie , wlaczyc na koncu przejzadzki. Do tego musimy dorobic dokowanie na szybka kolej - interfejs zamawiajacy platforme.” Opis zachowania: reguła `tor-ringu`, sekcja „Stacja”.

| Część | Pliki |
|---|---|
| Kolejka (czysta) | `src/okrety-szkielet/naped/kolejkaToru.js`, `tests/tor21Kolejka.test.mjs` |
| Dokowanie (czyste) | `src/okrety-szkielet/naped/dokowanieToru.js`, wpięcie w `tor.js`, `tests/tor21Dokowanie.test.mjs` |
| Panel i klej | `src/gra/tor/{opisKolei,panelKolei,akcje}.js`, `modul.js`, `stanToru.js` |
| Rysunek statków kolejki | hak `goscie` w `src/3d/tor21/rozklad21.js` |

- Stacje są dwie: A w wyrzutni, a z rozjazdami także B przy Koronie (`src/okrety-szkielet/naped/stacjeToru.js`, droga `src/game/tor21/powrotB21.js`, test `tests/tor21Powrot.test.mjs`). Działają tylko przy trasie ze startem `PRZESLO_STARTU`. Trasa z innym przęsłem (narzędzia) nie ma kolejki, a okręt stoi na niej zgaszony od razu.
- Rozkazy `tor(...)`: `gracz` { wojskowy: 0 | 1, reputacja } — kto zamawia; `zamow` (te same dane, opcjonalnie) → { ok, przede, czas, priorytet } albo { ok: false, powod }; `rezygnuj`. `jedz` odmawia („Tor zajęty”), dopóki droga nie jest wolna. Dane `trasa` mają dodatkowo `pod` (platforma względem osi) i `pol` (połowa jej długości).
- Migawka `fiz.torStan` dostaje dwa pola, znaczenie dawnych się nie zmienia:
  - `priorytet` — zwykły ruch na torze ma ustąpić graczowi: jedzie okrętem wojskowym, przy każdej reputacji. Ważne od zamówienia, przez cały przejazd, do zejścia platformy. Pierwszeństwo w kolejce to osobne pole `kolejka.priorytet` i zależy też od reputacji.
  - `kolejka` — null bez stacji i dalej niż 120 km od niej, inaczej { `stacja` ('A' | 'B', od 2026-12-24), `faza`, `przede`, `czas` [s], `droga` (wolna), `wolno`, `nastawienie`, `priorytet`, `wStrefie`, `zaslania` (okręt gracza zagradza szynę przed kolejką), `odleglosc` [m wzdłuż toru], `blisko`, `plyta`: [s, y, z, kat, v] albo null, `statki`: [[rodzaj, s, y, z, kat, v], …] }. Bez zamówienia `przede`, `czas` i `priorytet` mówią, co dostałby zamawiający teraz. `z` to wysokość części `platforma-<rodzaj>` w świecie.
  - `faza`: null → 'kolejka' → 'naprowadza' → 'opada' → 'wpina' → 'gotowy'; 'stoi' (start na platformie, uchwyty otwarte); 'odpina' → 'unosi' po rezygnacji.
- `s` w stanie toru to droga jazdy: na ringu, na obwodzie `S_OBWODU` + metry, a z miasta B `S_POWROTU` + metry od Korony (od 2026-12-24). Także `s` w `plyta` i `statki` stacji B. Miejsce na ringu daje `trasa.sRingu(s)`, koniec jazdy `trasa.doKonca(s)`.
- `trzyma` jest prawdziwe dopiero od osadzenia na platformie. W czasie prowadzenia (`naprowadza`, `opada`, `unosi`) kamera, napisy i miasto działają jak w zwykłym locie w kanale.
- Gość rozkładu: { s, y, z, kat, rodzaj, v, zwrot, swieci, pusta }, `s` i `kat` w osiach rosnącej drogi ringu, `zwrot` −1 dla statków stacji B. Tablicę `obraz.rozklad.goscie` wypełnia klej przed `obraz.pozycja(...)`. `pusta` — sama platforma, bez statku.
- Rodzaj `'pusta'` w `kolejka.statki` to platforma gracza po rezygnacji. Klej podstawia za niego rodzaj platformy, na której miał jechać gracz (`PLATFORMY` w `rozklad21.js` ma też `atlas`).
- Goście rysują się od przęsła 153, statki pasów bocznych od 157.
- Otwory w dnie kanału: `otworyDna21(orbita)` → [rampa, zjazd pustych platform, klapa kolejki] { od, do } na łuku. Oś szyny za Koroną: `trasa.osPustej(s, wy)`, koniec zjazdu `trasa.sPustych`.
