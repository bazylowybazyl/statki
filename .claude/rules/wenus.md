---
paths:
  - "src/game/planeta21/profilWenus.js"
  - "src/game/planeta21/lawa.js"
  - "src/game/planeta21/powietrzeCial.js"
  - "dema/planeta-seamless/lawaTSL.js"
  - "dema/planeta-seamless/oslonaTSL.js"
  - "dema/planeta-seamless/suchyGruntTSL.js"
  - "src/3d/wenusLot/**"
  - "src/data/wenusPrzemysl.js"
  - "scripts/planety/tabele-wenus.py"
  - "tests/wenusReguly.test.mjs"
  - "tests/chmuryWenusReguly.test.mjs"
  - "tests/wenus.test.mjs"
  - "tests/powietrzeCial.test.mjs"
---

# Wenus w skali lotu: sucha planeta pod zwartą pokrywą chmur

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Siatka, osie i grunt z pomiaru: `regolit`; silnik i profil:
> `planeta-seamless`; układ i wymiana planet: `duzy-uklad`; lot i lądowanie: `naped-gry`. Liczby i historia:
> `docs/nowa-gra/WENUS-2026-12-23.md`.

## W grze

- F2 → Lot planetarny → „Wenus · start nad fabrykami Ishtar Terra” (`wenus`) albo „start przy Ziemi” (`wenusSol`).
- PRZEŁĄCZNIK F2 „Chmury Wenus” (`chmuryWenus`): pełna pokrywa (domyślnie) albo z przerwami, przez które z orbity widać grunt i światła.
  TYMCZASOWY, czeka na wybór użytkownika. Potem przegrany profil, mapy i wpis znikają.
- Rola w fabule: huty, elektronika i kopalnie na wyżynach. Światła powstają z tych samych współrzędnych co zakłady, budynków 3D nie ma (osobna decyzja).

## Budowa

- Wenus to OPIS, nie wyjątek po nazwie. `profil.regolit` wybiera scenę suchego gruntu (`scenaRegolitu`), a `profil.oslona` dokłada
  do niej powietrze, chmury i światło rozproszone. `profil.regolit.lawa` zmienia kształt gruntu. Następne takie ciało (Tytan) to
  profil, wiersze w `CIALA_LOTU` i `PLANETY_LOTU` i siatka z `siatka-lotu.py`.
- W `obraz.js` `pogoda` oznacza chmury, wodę i rośliny Planety 21, a `powietrze` samą gęstość większą od zera. Wenus ma tylko drugie.
- R = 6 048 000 m to najniższy punkt, `poziom` 3800 m prowadzi do powierzchni odniesienia 6051,8 km. Wysokości osłony i tabeli
  powietrza liczą się od tej powierzchni.
- Wygląd z F2 zmienia też model orbitalny: `cialoWygladu` (mapy globu, `glob`, `mapyGruntu`) przez `ustawWyglad`. Przy pełnej pokrywie
  glob JEST wierzchem chmur (promień +65 km, jedna kula z materiałem `powlokaGlobu`), a dawna wersja wczytuje mapy gruntu z danymi planety.
- Wariant generowany pomija `mapyGruntu` także przy pełnej pokrywie. Wierzch pasm powstaje w `chmuryWenus.js` podczas rozgrzewki.
  Na ekranie M w pełnym wariancie wypiek jest już barwą dnia. Drugie nałożenie chmur dubluje cieniowanie.
- F2 „Wenus” (`wenusObraz`) wybiera niezależnie od `chmuryWenus` generator (domyślny) lub mapę. Wygląd generatora zaakceptowany. Dawna wersja jest do porównań do czasu przejścia pozostałych planet na reguły.
- `src/3d/wenusLot/`, wspólne kafle `regolitLot`, pomiar `venus_lot.bin` oraz położenia z `wenusPrzemysl.js`. Na globie, w powietrzu i na ekranie M ten sam wypiek pasm z karty. Łuna fabryk jest nieruchoma w osiach gruntu. Przy pełnej pokrywie daleki grunt można pominąć po zmniejszeniu pamięci kafli.
- Przejście przez chmury, prześwity i grunt sprawdzaj osobno. Sam widok pełnej pokrywy z orbity nie sprawdza gruntu. Opis i wyniki w `docs/nowa-gra/WENUS-bez-map-2026-12-26.md`.

## Powietrze i lot

- `powietrzeCial.js`: wiersz `POWIETRZE_CIAL[id]` daje temperaturę, gęstość, ciśnienie i prędkość dźwięku na wysokości. Ciało bez
  wpisu liczy się co do bitu jak Planeta 21 (test). Wspólne z olbrzymami.
- `gestoscOdczuwalna`: od 1,4 kg/m³ w górę kadłub czuje coraz mniejszą część powietrza. Prawdziwe 65 kg/m³ hamowałoby okręt do 100 m/s,
  a zejście trwałoby pięć minut. Liczba Macha, temperatura fali i panel biorą prawdziwe powietrze.
- Lot sprawdzaj na `supercapital-tn` (Aquila), nie tylko na Atlasie. Miejsce startu musi być równe pod okrętem, bo trzymane F kończy
  się tam lądowaniem (test).

## Grunt

- Kształt liczą dwa lustra: `lawa.js` z `probkaRegolitu` oraz `lawaTSL.js` z `gruntRegolitu`. Jęzory to progi na sumie tych samych oktaw,
  co fale, fałdy zamieniają falę w grzbiet na wyżynach, a kopuły to `oktawaKraterow` z innym profilem.
- Płyty bazaltu, szczeliny i świecąca lawa są tylko w pikselu (`suchyGruntTSL.js`).
- Cieni od Słońca nie ma. Bryłę pokazują: strona nieba, z której idzie więcej światła, ciemniejsze zagłębienia i mgła. Pomarańcz pochodzi
  ze światła, więc skała ma w profilu barwę szarego bazaltu.

## Osłona (`oslonaTSL.js`)

- `swiatloOslony` jest jedynym źródłem barwy światła na wysokości. Biorą je mgła, chmury, grunt, kamienie i kadłub, dlatego wlot w chmury
  nie ma szwu. Zmieniasz barwę, zmieniaj ją w profilu.
- Pokrywę liczy jedno jądro w połowie rozdzielczości na cały ekran. Nad jej spodem rysunek leży na gruncie, pod spodem za nim.
- Grunt dokłada mgłę tylko poniżej spodu pokrywy, resztę daje marsz. Okręt bierze obie części naraz (`okretWOslonie`).
- Materiały okrętów powstają raz na grę, więc mgła osłony leży w nich na każdej planecie, za warunkiem `aktywna`.
- Tarczę Słońca pod chmurami gasi `SWIATLO_SLONCA.przezPowietrze` (mnożnik światła z cieniem), a kadłub oświetla niebo.
- Pokrywa okrąża planetę w 4 doby (`obieg`). Glob obraca `obraz.js` o ten sam kąt.
- Błyskawice wynikają z czasu gry, bez losowania.

## Sprawdzenie

- `HULLFALL_TESTY_DLUGIE=1 node --test tests/wenus.test.mjs tests/powietrzeCial.test.mjs`.
- `node scripts/webgpu/wgsl-planety.mjs --tryby wenus,regolit [--wzor <katalog>]`: shadery bez karty, kod 1 także przy NaN w kodzie.
- `node scripts/webgpu/mars-gra.mjs --szybko --start wenus --slonce duzy --kadry …`: zrzuty ze Słońcem jak w domyślnym układzie.
  `--szybko --zgodnosc`: grunt z karty kontra fizyka.
