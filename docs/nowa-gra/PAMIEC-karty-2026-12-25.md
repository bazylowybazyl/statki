# Pamięć gry poza stroną (2026-12-25) — W TOKU, bez pomiaru w grze

Zasady dla kodu: reguła `pamiec-gry`. Cel użytkownika: „Gra powinna zabierać 7gb maks”. Gałąź `claude/pamiec-7gb-da716a`, baza `main` af671edf.

## Stan
Zrobione w kodzie, przetestowane w Node, NIEZMIERZONE w grze (jedyna próba stanęła na błędzie startu, poprawionym w fb7e64c9; wcześniejszych commitów nie scalać):

| Co | Gdzie | Spodziewane, z audytu 24.12 |
|---|---|---|
| Moduły shaderów tylko na czas budowy pipeline'u | `src/3d/pamiecKarty.js` | 1,5 GB RAM-u procesu karty (zmierzone w próbie audytu) |
| Wysyłki w porcjach po 4 MB, mapy planet czekają na kartę | `pamiecKarty.js`, `mapyPlanet.js` | do ok. 1 GB pamięci wspólnej w obu procesach (wyliczone) |
| Cele ekranowe, cienie ruin, barwa mapy cienia, atlas wydobycia | `core3d.js`, `cienMiasta.js`, `minedRocks.js` | ok. 0,3 GB karty przy 1080p (wyliczone) |
| Mapy planet w BC7, F2, domyślnie wyłączone | `src/3d/mapyBc7.js` | 853 → ok. 340 MB karty przy planecie; decyzja użytkownika |

Pomiar „przed” (audyt, RAM po starcie): karta 3,4 GB, strona 5,9 GB; cudza próba 25.12: 10,9 GB razem. Szczyt przy ładowaniu nieznany.

## Od czego zacząć
1. `node .tmp/pamiec7/start.mjs` (bierze miejsce w kolejce, plan w `.tmp/pamiec7/PLAN.txt`: `gra1.mjs pusta.mjs`): port z łatami i bez (`?pamiecKarty=0`), potem pusta strona,
   ile pamięci wspólnej zostawia każdy sposób wysyłki. Sprawdzić: gra wstaje, pipeline'y w klatce 0, błędy 0, zrzuty `.tmp/pamiec7/zrzuty` bez różnic.
2. Gdy odchudzona strona (`claude/miasto-rozrywki`) wejdzie do `main`: włączyć `main`, `gra2.mjs` (port, Palma Nova, przejazd koleją, planeta), do reguły dopisać `src/gra/pamiec.js`.
3. `bc7.mjs`: Ziemia i Mars, mapy pełne dwa razy (szum) i BC7; pokazać użytkownikowi i zapytać, czy włączyć.
4. Szczyt ładowania: pliki dwunastu okrętów (226 MB) leżą naraz na stronie i w kopii dla workera (`src/gra/okrety.js`, `fizykaZdalna.js`), po scaleniu `claude/kolizje-ringu`.
5. Pełne testy (`node scripts/pelne-testy.mjs`), nowy próg w `dema/rdzen-cdp.js` (`_pamiec`, dziś 11 GB) ze zmierzonego szczytu, liczby tutaj, commit dla sesji prowadzącej.

Zostaje poza tą gałęzią: dawna mgławica `assets/nebula.webp` (83 MB karty, `planet3d.assets.js` ma cudze niezapisane zmiany), hala K-7 wczytywana przy imporcie (28 MB strony).
