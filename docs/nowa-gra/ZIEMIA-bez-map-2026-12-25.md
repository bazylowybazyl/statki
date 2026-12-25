# Ziemia bez map: wygląd z reguł na każdej odległości (od 2026-12-25)

Zlecenie użytkownika (25.12): „to ktorys agent zle mnie zinterpretowal. chcialem pozbyc sie map - tak jak planeta 21 nie miala map - tak miec w grze. mapy na tak
duzych planteach zle wygladaja i z ringa widze pikseloze. temat zostal spierdolony, nie uwazasz?”. Prowadzi sesja `local_75a7096f-439c-4ca3-b9ae-9162be5b40c8`,
gałąź `claude/ziemia-bez-map-831ad1`. Barwa z obrazka naciągniętego na kulę jest z definicji porażką, także z obrazka mniejszego albo pociętego.

## Jak to działa

- JEDEN zestaw reguł: `src/3d/ziemiaLot/regulyZiemi.js` (barwa, woda, rzeźba, śnieg, miasta, odkrywki, światła nocy) na wspólnym `src/3d/planetaReguly/teren.js`
  (pomiar wysokości, szum, żleby). Wejście to punkt kuli i `piksel`, czyli metry gruntu na piksel ekranu: on decyduje, które szczegóły wchodzą.
- Reguły wykonują się w dwóch miejscach z tego samego pliku: na karcie (`three/tsl`) i w Node (`scripts/planety/reguly/tslCpu.mjs`).
- LICZBY zamiast map: `earth_rzezba.bin` (ETOPO 8192 × 4096, `scripts/planety/ziemia-rzezba.py`, format jak u Marsa, 85 MB na karcie z mipmapami), cechy z `earth_lot.bin`
  (szorstkość, lód, ruiny, głębokość mórz, 8 MB), położenia dróg i odkrywek (`earth_lot_maski.bin`, 33,5 MB, do zastąpienia tabelą), tabela 58 prowincji w kodzie.
- Kula bierze reguły hakiem `surface` grafu globu gry (`globZRegul.js`), więc światło, mgiełka, zachód i powłoka powietrza zostają te same.
- Przełącznik `ziemiaObraz` (`generator` / `mapa`), na razie domyślnie `mapa`.

## Podgląd bez Chrome

`node scripts/planety/reguly-podglad.mjs --kadry ring,himalaje,europa,nocUSA [--skala 0.999] [--mapa]`: 1–8 s na kadr. `--skala 0.999` liczy środek kadru 2560 × 1440 piksel w piksel.

## Stan

- [x] Reguły dnia i nocy, dane wysokości, wpięcie w kulę dema i gry.
- [ ] Bramka 1: widok z ringu w grze obok dzisiejszego, czas karty obu wersji, rozstrzygnięcie dróg.
- [ ] Bramka 2: chmury z pogody silnika (`pogodaPrzelotu`, atlas już się wypieka), grunt pod okrętem z tych samych reguł, `p.rzezba` Ziemi w siatce i fizyce, daleka tarcza, brzeg gryzu, lód, odkrywki z tabeli.
- [ ] Bramka 3: przełącznik domyślnie na `generator`, pamięć, ładowanie, klatka.
