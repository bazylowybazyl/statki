---
paths:
  - "electron/**"
  - "package.json"
  - "vite.config.js"
  - "scripts/wydanie.mjs"
  - "scripts/testuj-gre.mjs"
  - "TESTUJ-GRE.bat"
  - "scripts/webgpu/electron-gra.mjs"
  - "ZBUDUJ-*.bat"
---

# Electron, paczka i wydanie

> STAN 2026-12-21: paczka niesie NOWĄ GRĘ (`gra.html`) — § „Nowa gra w paczce”. Opis wersji w menu (`__HULLFALL_VERSION__` w `index.html`) i opcji startu (VSync z Opcji → Grafika) dotyczy starej gry (tag `checkpoint-stara-gra-2026-12-13`) — nowa gra jeszcze nie ma menu ani opcji grafiki.

> Reguła obszaru (podział AGENTS.md, 2026-10-19). Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Odnośnik „§ X” = nagłówek sekcji w tej albo innej regule (`grep -rn "## X" .claude/rules`). Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/`.

## Pliki obszaru (z mapy repozytorium)

- **`package.json`** — serwer dev i zależności; sekcja `build` = pakowanie Electrona (`npm run package` → `dist-electron/HULLFALL-Setup-<wersja>.exe`, instalator NSIS, ikona `build/icon.ico`). Wydanie z podbiciem wersji: dwuklik `ZBUDUJ-INSTALATOR.bat` (`scripts/wydanie.mjs`; nieudany build cofa wersję); przenośny exe bez instalacji: `ZBUDUJ-PORTABLE.bat` (`wydanie.mjs --portable`, `npm run package:portable` → `dist-electron/HULLFALL-Portable-<wersja>.exe`; `--oba` — oba naraz, wybór „t” — bez podbicia wersji; przy każdym starcie rozpakowuje ~650 MB do `%TEMP%\HULLFALL-portable` — okno po ~20 s; zapis gry ten sam co w instalacji, `Dokumenty\HULLFALL`). Brak `node_modules/electron/dist` (postinstall Electrona się nie wykonał) wywala oba buildy — `node node_modules/electron/install.js`; `"version"` to jedyne źródło numeru — menu gry dostaje go przez `__HULLFALL_VERSION__` w `index.html` (wtyczka w `vite.config.js`). `appId` (`com.hullfall.game`) zostaje stały — po nim Windows rozpoznaje instalację przy aktualizacji. `electronDist` = Electron z `node_modules` (rozpakowanie z zipa kończy się zmianą nazwy `win-unpacked.tmp`, którą na maszynie użytkownika blokuje antywirus: EPERM). three jest w `devDependencies` — Vite wkleja go do bundla, paczka nie potrzebuje `node_modules`.

- **`electron/main.js`** — okno Electrona, gra z `dist/` przez schemat `app://` (WebGPU, COOP/COEP). Dane (localStorage, profil Chromium) w `Dokumenty\HULLFALL` (decyzja użytkownika 2026-10-07); pierwsze uruchomienie kopiuje `Local Storage` z dawnego `%APPDATA%\Statki Demo`. Ustawienia STARTU (flagi Chromium czytane tylko przy starcie procesu — dziś VSync, § „Opcje grafiki”) w `Dokumenty\HULLFALL\uruchomienie.json`; strona ma do nich most `electron/preload.js` → `window.hullfallApp` (stan tego uruchomienia, zapis wyboru, `relaunch`; IPC tylko dla strony z `app://bundle/`). Narzędzia kopiujące `main.js` z podmianami (`electron-gra.mjs`, `render-worker-proto.mjs --electron`) szukają dosłownych fragmentów — zmiana tych linii = poprawka narzędzi.

## Nowa gra w paczce

- **Test podczas pracy innych sesji.** Dwuklik `TESTUJ-GRE.bat` uruchamia `scripts/testuj-gre.mjs`, który buduje grę
  w `.tmp/testuj-gre/` i otwiera `http://127.0.0.1:4174/gra.html` przez Vite preview. F5 wczytuje tę samą kopię.
  Skrypt rezerwuje port przed budową, żeby kolejne uruchomienie nie nadpisało aktywnej gry. Zakończenie testu
  przez `q` i Enter w oknie skryptu zwalnia port. Następny dwuklik buduje aktualną wersję.

- **Build = sama nowa gra.** `vite build` (też w `npm run package*`) ma jedno wejście — `gra.html` (`build.rollupOptions.input`
  w `vite.config.js`, NAPISEM: narzędzie z własnym wejściem-obiektem, np. `render-worker-proto.mjs`, zastępuje je zamiast
  doklejać grę). `index.html` (spis gry i dem) i dema zostają stronami dev — w `dist/` ich nie ma. Okno Electrona otwiera
  `app://bundle/gra.html`, adres `/` też prowadzi do gry (`resolveBundledPath`).
- **Dane w biegu spoza `public/`.** Pliki, które gra pobiera ŚCIEŻKĄ w biegu (fetch / loader), a które leżą w głównym
  `assets/` albo w `dema/`, kopiuje do katalogu wyjścia wtyczka `hullfall-dane-gry` (`KATALOGI_DANYCH_GRY`, tylko build ze stroną gry):
  dziś `assets/statki-szkielet` (~220 MB — okręty na szkielecie, `/assets/statki-szkielet/…` z `src/okrety-szkielet/modele.js`),
  `assets/ludzie` (postacie jachtu, 5 MB, z licencją MIT, która musi jechać z grą), `assets/propaganda` (23 MB — ekrany na ringu
  Planety 21) i `dema/budynki-miasta/drzewa-liscie` (4,7 MB poza gitem — drzewa lotu na planetę).
  Pliki przez `new URL(…, import.meta.url)` (LOD-y `assets/lod3d`, myśliwce, modele GLB broni) Vite bierze do buildu sam;
  `public/` (planety, niebo, `mars_lot.bin`) idzie w całości. Nowy katalog danych pobierany ścieżką → wpis w
  `KATALOGI_DANYCH_GRY`, nie kopia do `public/` (AGENTS.md, zasada 10).
- **Sprawdzenie:** `node scripts/webgpu/electron-gra.mjs [--razy 2]` — build, start gry z `dist/` w Electronie z repo (kopia
  `main.js` z podmianami: profil w %TEMP%, zapisy gracza nietknięte, okno bez fokusu, bez dźwięku; kolejka Chrome),
  czas do gotowej gry, braki plików (404 i `[app://] brak pliku` procesu głównego), błędy konsoli, pipeline'y synchroniczne,
  zrzut; kod 1 przy którymkolwiek. `--razy N` — kolejne starty z tym samym profilem (pamięć shaderów na dysku, jak drugie
  uruchomienie gracza). Porównanie: `--tryb build` (ten sam `dist/` w Chrome headless), `--tryb dev` (serwer Vite);
  `--bez-buildu` — bez ponownego `vite build`. Raport: `.tmp/electron-gra/raport-<tryb>.json`.
- **Build nie skraca startu** (pomiar 2026-12-21, komputer zajęty dwoma innymi narzędziami): Chrome headless — `dist/`
  63–66 s, serwer Vite 60–67 s; Electron 79 s (nowy profil), 66 s (drugi start, pamięć shaderów na dysku). Start to w ~połowie
  kompilacja shaderów (`flush` rozgrzewki 29–36 s, limit 30 s), w ~⅓ budowa świata (cień pasa 7–12 s, bryły ringu 3–5 s,
  szczyty i GPU pasa ~2 + 2 s), równolegle dane okrętów 9–15 s (~217 MB JSON + GLB i ich przeróbka). `dist/` ~806 MB. Cień
  i szczyty pasa liczy dziś osobny wątek (`docs/nowa-gra/LADOWANIE-cien-pasa-2026-12-22.md`).

## Znane długi

- ZASŁUGI W PACZCE (2026-12-14): kod przetłumaczony z cudzych projektów (dziś Worldsmith, MIT — Słońce i blask nowej gry,
  pole pasa; `docs/ZASLUGI.md`) niesie notę autora i licencji w komentarzach nagłówków, a minifikacja Vite je zjada — MIT
  wymaga noty przy każdej kopii. Do zrobienia przy najbliższym wydaniu: `docs/ZASLUGI.md` (albo wycinek z tekstem
  licencji) w paczce (`dist/` / zasoby Electrona) i odnośnik w grze (np. „O grze”).
