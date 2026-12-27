---
paths:
  - "dema/ring-dzielnice/huta/ruda/**"
  - "assets/terra-nova/frachtowiec-m03/gniazda.json"
---

# Huta Terra Novy (port H02) — nowa huta 3D, budowana elementami

> Reguła obszaru. Zasady i indeks: `AGENTS.md`. Stara huta (pod kamerę 2D, źródło fizyki i procesu): `huta`, `huta-bateria`. Frachtowiec M03: `okrety-glb`, `docs/nowa-gra/frachtowiec-m03.md`. Ring i styl R01: `ring-terra-nova-21`, `stocznia-ringu`.
> AGENT: po pierwszym commicie dopisz do `paths`: `dema/huta-tn/**`, `dema/huta-tn-ruda.*`, `scripts/blender/h02-ruda.py`, `scripts/webgpu/huta-tn-ruda-demo.mjs`, `tests/hutaTnRuda.test.mjs`, `assets/terra-nova/h02-ruda/**` (glob bez śledzonego pliku nie przechodzi `tests/agentsMd.test.mjs`).

## Decyzje użytkownika

- 2026-12-22: stara huta była pod grę 2D, robimy nową 3D w stylu Terra Novy; frachtowce wożą kontenery. Przyjęte („Tak, zacznij od rudy”): SKALA 0,3 starej huty i ruda W KONTENERACH z wywrotnicą. Ssawa z cyklonem i statki z otwartą ładownią odpadają.
- Obowiązuje dalej z starej huty: fizyczne ziarna („to jest to”), zamknięte obudowy bez nóg, elementy pojedynczo z oceną przed następnym, styl ≠ funkcja (maszyny i roboty, bez mieszkań i ogrodów).

## Stan

- ELEMENT 1, WYŁADUNEK RUDY (demo `dema/huta-tn-ruda.html`, NIEWPIĘTE w grę; ocena użytkownika czeka). M03 łapie dziobem sworzeń, otwiera burty, cztery wywrotnice na burtę wyciągają po parze kontenerów, wysypują rudę do zasieku i odstawiają puste. Dwie burty = to samo stanowisko obrócone o 180° wokół środka ładowni (gniazda M03 są względem niego symetryczne). Obieg statku ok. 88 s, wyładunek ok. 43 s, 360 t.
- Następne w kolejce (nie zaczynać bez zgody): piec z kulą i oknem na lej (z kamery 40° leja nie widać), walcownia, wyroby. Arkusz (192 m) i krąg (88 m) w skali 0,3 nie mieszczą się w kontenerze 30 × 18 × 16 m — do rozstrzygnięcia przed wyrobami.

## Pliki

- `dema/huta-tn/uklad.js` — wymiary [m] i ramki; fizyka ziaren liczy w jednostkach rudy (1 j.r. = 0,3 m, ziarno 6 j.r.). Zmiana wymiaru = zmiana w `uklad.js` ORAZ w `scripts/blender/h02-ruda.py` (test porównuje pudła części).
- `skrzynia.js` — ruda w przechylanym kontenerze: zderzenia 1 440 kul w układzie skrzyni (grawitacja obrócona, siły odśrodkowa, Coriolisa i Eulera). `wywrotnica.js` — obieg maszyny z planów S5. `nabrzeze.js` — stanowiska, statek, księga ziaren. `nabrzeze.worker.js` — wątek i migawki 60 Hz.
- `swiatlo.js` — jedno światło dla wszystkiego (mapy cienia nabrzeża i statku raz na CPU, cień wywrotnic wprost z pudeł, oprawy), `bryly.js` — partie części GLB i M03, `ziarna.js`, `pyl.js`.

## Zasady i pułapki

- Bilans ziaren 0 po każdym kroku; miejsce u odbiorcy sprawdza się PRZED zdjęciem ziarna. Zmiana takta, zapasu albo wymiaru zasieku → długi test (`HULLFALL_TESTY_DLUGIE=1`): przy złych liczbach kopiec wychodzi ponad koronę dopiero po drugim statku.
- Ładunek leżący to jeden WZÓR (raz uspokojony) z cechami z haszu partii; liczenie rusza przy 24° przechyłu. Obraz leżący i liczony muszą dawać tę samą klatkę — wspólne: `wSciankach`, `promienBrylki`, hasz cech, dwie warstwy ziaren. Sprawdzać kadrem `t26.866` obok `t26.883`.
- Bryłka w rysunku jest większa od kuli w fizyce, więc przy ściance jej środek odsuwa `wSciankach` (inaczej przebija blachę).
- Napisy R01 (`napis`) mają głębokość do 13 m — w tej skali tylko przez `tekst()` skryptu.
- Lewa burta: przekształcenia przez obrót (`OB[1]`, `par.x = −1`), nigdy odbicie.

## Sprawdzanie

- `node --test tests/hutaTnRuda.test.mjs`; bryły: `blender -b --factory-startup --python-exit-code 1 --python scripts/blender/h02-ruda.py -- assets/terra-nova/h02-ruda/h02-ruda.glb [--podglad <katalog>]` (ok. 30 s).
- `node scripts/webgpu/huta-tn-ruda-demo.mjs [--plan "26.6:1;28.15:0,1"] [--zywo "2:1"] [--pomiar 6] [--cien 1]`. Strona: `window.__hutaTn` (`naprzod(s)`, `widok(i)`, `kadr({…})`, `stats()`).
