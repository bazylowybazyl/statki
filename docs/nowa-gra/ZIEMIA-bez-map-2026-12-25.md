# Ziemia bez map: wygląd z reguł na każdej odległości (od 2026-12-25)

Zlecenie użytkownika (25.12): „to ktorys agent zle mnie zinterpretowal. chcialem pozbyc sie map - tak jak planeta 21 nie miala map - tak miec w grze. mapy na tak
duzych planteach zle wygladaja i z ringa widze pikseloze. temat zostal spierdolony, nie uwazasz?”. Prowadzi sesja `local_75a7096f-439c-4ca3-b9ae-9162be5b40c8`,
gałąź `claude/ziemia-bez-map-831ad1`. Barwa z obrazka naciągniętego na kulę jest z definicji porażką, także z obrazka mniejszego albo pociętego.

## Jak to działa

- JEDEN zestaw reguł: `src/3d/ziemiaLot/regulyZiemi.js` (barwa, woda, rzeźba, śnieg, miasta, odkrywki, światła nocy) na wspólnym `src/3d/planetaReguly/teren.js`
  (pomiar wysokości, szum, żleby). Wejście to punkt kuli i `piksel`, czyli metry gruntu na piksel ekranu: on decyduje, które szczegóły wchodzą.
- Reguły wykonują się w dwóch miejscach z tego samego pliku: na karcie (`three/tsl`) i w Node (`scripts/planety/reguly/tslCpu.mjs`).
- LICZBY zamiast map, żadna nie pochodzi z obrazu:
  - `earth_rzezba.bin`: wysokości ETOPO 8192 × 4096 (`scripts/planety/ziemia-rzezba.py`, format Marsa, 85 MB na karcie z mipmapami);
  - `earth_splyw.bin`: sieć spływu i panwie solne 4096 × 2048, policzone z tych wysokości (`scripts/planety/ziemia-splyw.mjs`, 33,5 MB na karcie);
  - `earth_lot.bin`: szorstkość, lód, głębokość mórz (8 MB);
  - tabele: 170 metropolii, 143 kopalnie, 17 rurociągów (`src/data/ziemiaPrzemysl.js`) i 58 prowincji (`regulyZiemi.js`). Drogi to drzewo rozpinające między nimi (`przemysl.js`).
  - Masek z przebiegu dawnej mapy (`earth_lot_maski.bin`) nowa Ziemia NIE czyta. Zostają do czasu usunięcia wariantu z mapą.
- FORMY, które da się nazwać (`src/3d/planetaReguly/formy.js`, wspólne dla planet): koryta z równiną zalewową, panwie, uskoki, stożki wulkaniczne, wydmy, spękania. Każda oddaje własne
  nachylenie, więc ma jasny i ciemny bok. Szum tylko wygina ich brzegi: sam szum na płaskim gruncie wygląda jak marmur, a żleby poza prawdziwym stokiem dają gwiazdki.
- Kula bierze reguły hakiem `surface` grafu globu gry (`globZRegul.js`), więc światło, mgiełka, zachód i powłoka powietrza zostają te same.
- Przełącznik `ziemiaObraz` (`generator` / `mapa`), na razie domyślnie `mapa`.

## Podgląd bez Chrome

`node scripts/planety/reguly-podglad.mjs --kadry ring,himalaje,europa,nocUSA [--skala 0.999] [--mapa]`: 1–8 s na kadr. `--skala 0.999` liczy środek kadru 2560 × 1440 piksel w piksel.

## Która droga (pomiar 25.12, demo, 2560 × 1440, Ziemia na całym ekranie z 368 km, mediana)

| Droga | Karta | Wniosek |
|---|---|---|
| dawna mapa z chmurami | 1,24 ms | punkt odniesienia |
| reguły w pikselu kuli (bez chmur) | 1,86 ms, dziś taniej niż +0,5 ms tylko przy Ziemi na części ekranu | WYBRANA |
| teren silnika Planety 21 z tej wysokości | 5,89 ms bez chmur, 7,76 ms z chmurami | odpada |
| okna generatora z tych samych reguł | klatka jak z mapą, wypiek okna 4096 × 2048 to 2,3 raza tyle pikseli co ekran, 100–130 MB | zapas, gdyby reguły w pikselu były za drogie |

Planeta 21 powyżej 120 km też rysuje kulę z barwą w pikselu (`barwaGlobu` w `przelot.js`), a nie teren. To ta sama droga.

## Koszt przy starcie w grze (25.12, 2560 × 1440, obie wersje w jednym przebiegu, mediana całej klatki)

| | Karta |
|---|---|
| z mapą | 2,86 ms |
| z generatora, kula przez błąd rysowana przed ringiem | 4,18 ms |
| z generatora, dobra kolejność wymuszona w pomiarze | 2,42 ms |
| bez kuli | 1,69 ms |

Po poprawce, drugi przebieg, obie wersje po kolei (mediana, w nawiasie 10. percentyl):

| Kadr | Z generatora | Z mapą |
|---|---|---|
| start, 2560 × 1440 | 2,89 ms (2,87) | 3,00 ms (2,63) |
| start, 5120 × 1440 | 4,53 ms (4,22) | 3,82 ms (3,64) |
| cała kula z góry, 2560 × 1440 | 2,83 ms (sama kula 1,34) | 1,86 ms (sama kula 0,20) |
| demo, Ziemia na całym ekranie z 368 km | 3,05 ms | 1,25 ms |

Pipeline'y w klatce: 0 w obu. Wczytanie gry 74 s (generator) i 170 s (mapa), ale maszyna była zajęta innymi sesjami, więc to tylko kierunek.

Przyczyną nadwyżki był warunek `freePerspective === true` w `core3d.js`: funkcja oddaje obiekt, więc kula nigdy nie przechodziła za ring. Dlatego zostaje liczenie w pikselu, bez okien.
Ławka na pełnym ekranie: reguły 1,50 ms, chmury 0,03 ms osobno i 0,20 ms razem z gruntem, reguły z chmurami za zasłoną 65% ekranu 0,74 ms.

## Kafle (25.12, wieczór): koszt po zmianie

Liczenie w pikselu spełniało warunek przy starcie, ale na pełnym ekranie kosztowało 3,05 ms, a przy gruncie dochodziło jeszcze 5 ms. Reguły liczą się teraz raz na miejsce, do kafli
(`kafle.js`, `kafleTSL.js`). Mediana całej klatki na karcie:

| Kadr | Generator | Mapa |
|---|---|---|
| gra, start, 2560 × 1440 | 2,66 ms | 2,91 ms |
| gra, start, 5120 × 1440 | 3,10 ms | 3,82 ms (z poprzedniego przebiegu, w tym zakłócony) |
| gra, cała kula z góry | 2,18 ms | 1,57 ms |
| demo, Ziemia na całym ekranie z 368 km | 1,30 ms | 1,26 ms |
| demo, 120 / 60 / 20 km nad pampą, prosto w dół | 6,85 / 7,21 / 6,81 ms | 7,50 / 7,51 / 6,94 ms |
| demo, 30 km nad Himalajami, ukośnie | 6,35 ms | 4,96 ms |
| demo, noc nad miastem, 30 km / 8 km | 7,71 / 7,88 ms | 7,47 / 7,37 ms |
| demo, 2 km nad pampą | 5,76 ms | 5,57 ms |

Zejście 1500 → 18 km w 13 miejscach (`ziemia-ciaglosc.mjs --query zrodlo=generator`): w dzień różnica sąsiednich wysokości prawie wszędzie do 4%, najwięcej na ile i solnisku (5–6%).
Noc skakała o 104%, bo próg świateł liczył się ze średniego losu kwartału, a nie ze średniej wyniku. Lądolód ma do 14%, ale to kadr o zmierzchu, prawie czarny.

Noc między 140 a 18 km ciemnieje o ok. 30% na każdym kroku testu. To celowe: światła przygasają, zanim grunt przejmie ciemniejszy plan ulic silnika.

Pomiar gry powtórzony dwa razy później wieczorem nic nie mówi: karta była w 100% zajęta z zewnątrz (mediana wersji z mapą skakała od 1,6 do 18 ms). Powtórzyć start w 5120 × 1440 na wolnej karcie.

## Pamięć i wczytanie (cała gra, 2560 × 1440, wersje na przemian, `mapy-pamiec.mjs`)

| | Generator | Mapa |
|---|---|---|
| tekstury na karcie | 3971 MB | 4556 MB |
| w tym Ziemia | ok. 300 MB (kafle 128, rzeźba 85, linie i spływ ok. 50, góry 25) | ok. 885 MB |
| proces karty | 10,6–10,8 GB | 11,2 GB |
| proces strony | 3,2 GB | 3,1–3,2 GB |
| wczytanie, dwie pary | 82 s i 100 s | 77 s i 101 s |

Procesor był w czasie wczytywania zajęty w 36–63% innymi sesjami, ale obie wersje miały podobnie.

## Co już jest z bramki 2

- GRUNT: hak `u.zOrbity` bierze barwę, nachylenie, wodę i noc z zestawu reguł (`szczegolZRegul` w `gruntZOrbity.js`), bez żadnej mapy.
- RZEŹBA: `earth_rzezba.bin` jest w fizyce i siatce gruntu (`poleZiemi({ drobny })`), na karcie jedna tekstura wspólna z kulą. Everest ma teraz 7,5 km nad dawnym morzem (z siatki 20 km miał 6,4).
- CHMURY: `obloki.js` na atlasie pogody silnika, bez `chmuryGlobu`, więc pogoda jest jedna z orbity i z gruntu. Zastąpiły `pogodaPrzelotu` (ok. 45 odczytów, rozmyte placki).
- DALEKA TARCZA: od 12–24 km na piksel reguły liczą się w czterech punktach piksela (`zDaleka.js`). Porównanie z obrazem 4 razy gęstszym ze 100 tys. km: średnia różnica 0,021 (bez tego 0,033).
- KOLEJNOŚĆ: kula rysuje się po ringu i okrętach (`Core3D.rysujPoSwiecie`), więc zasłonięte piksele nic nie kosztują.
- SHADER: skale tego samego szumu idą jedną pętlą (`seria`), komórki sąsiednie też (`sasiedzi`). Kod reguł skrócił się z 4919 do ok. 2200 wierszy WGSL, wynik ten sam.
- Pozostałe planety: kod WGSL dziewięciu scen (gra, trawa, las, demo, cytadela, Mars, dawna Ziemia, regolit, Wenus) identyczny ze stanem sprzed zmian (`wgsl-planety.mjs --wzor`).

## Stan

- [x] Reguły dnia i nocy, dane wysokości, wpięcie w kulę dema i gry, test `ziemiaReguly` (barwy 14 krain, ta sama jasność przy pikselu 240 m, 2 km i 12 km).
- [x] Uwagi sesji prowadzącej (25.12): dno startu z nazwanych form, rzeki z danych spływu, nierówne światła miast, tabela zamiast masek, bez gwiazdek i odcisków palców.
- [x] Bramka 1 (przyjęta przez sesję prowadzącą 25.12, `.tmp/bez-map/bramka1.jpg`): miejsce startu, Himalaje i horyzont z 368 km z chmurami obok dzisiejszej wersji, wycinki 1:1, czas karty przy starcie (najwyżej +0,5 ms). Najpierw do sesji prowadzącej, do użytkownika dopiero po jej słowie.
- [ ] Bramka 2 (zrobione, czeka na przyjęcie): pogoda planety z reguł, kafle, światła nocy z daleka, zejście, grunt pod okrętem z tych samych reguł, `p.rzezba` Ziemi w siatce i fizyce, daleka tarcza, brzeg gryzu, lód, odkrywki z tabeli.
- [ ] Bramka 3: przełącznik domyślnie na `generator`, pamięć, ładowanie, klatka.
