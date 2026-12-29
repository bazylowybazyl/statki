---
paths:
  - "src/3d/pamiecKarty.js"
  - "src/3d/tsl/kopiaCpu.js"
  - "src/gra/pamiec.js"
  - "src/3d/renderTargetResize.js"
  - "tests/pamiecKarty.test.mjs"
  - "scripts/webgpu/pamiec-*.mjs"
---

# Pamięć gry: cel 7 GB na całą grę

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Stan i zasady tutaj, pomiary w `docs/nowa-gra/PAMIEC-*.md`.

Cel użytkownika (2026-12-25): gra bierze najwyżej 7 GB RAM, licząc wszystkie procesy przeglądarki. Pilnuje go `gra-zrzuty.mjs` (suma na końcu
scen, kod wyjścia 1 powyżej `PROG_RAM_MB`), a miejsca gry po kolei mierzy `scripts/webgpu/pamiec-procesow.mjs`. Strona sprząta po ładowaniu dopiero po kilkudziesięciu
sekundach, więc wynik ponad progiem oba narzędzia mierzą drugi raz po 45 s (`pamiecUstalona`). Szczyt ładowania (ok. 9,4 GB) strażnika nie ma.
Zapas w grze to ok. 0,6 GB (1920 × 1080). Liczby: `docs/nowa-gra/PAMIEC-karty-2026-12-25.md`.

- MODUŁY SHADERÓW żyją tylko na czas budowy pipeline'u (`lekkieModulyShaderow`): three trzymałby je do końca gry, a za każdym stoi w procesie
  karty rozebrany kod (ok. 60 bajtów na znak WGSL, razem 1,5 GB). Surowy moduł poza three (kernel z tekstu) trzymaj w zmiennej lokalnej budowy, nie w obiekcie.
- WYSYŁKA NA KARTĘ: Chrome daje każdej dużej wysyłce kawałek pamięci wspólnej, który zostaje na zawsze, i to w obu procesach. Obrazy idą same pasami po 4 MB
  (`obrazyPasami`). Seria setek MB w jednym zadaniu musi czekać na kartę: wzór `MapyPlanet._pilnuj` (najwyżej kilka pasów w drodze, `onSubmittedWorkDone`). Buforów i tekstur z danych
  nie dzielić na `writeBuffer` / `writeTexture`: strona stoi w nich na ładowaniu, aż karta zbuduje shadery (zmierzone 9 s).
- CEL EKRANOWY używany rzadko → 1 × 1 do pierwszego rysunku: w `resize` obok `sunShadowTarget`, przed rysunkiem `_pelnyCel(cel)`. Poza Core3D
  wzór w `cienMiasta.js` (`resizeRenderTarget` w chwili rysunku, kompilacja na 1 × 1). Bok mapy w shaderze jako stała, nie z `textureSize`.
- `?pamiecKarty=0` wyłącza obie łaty (tylko pomiary A/B). Zmiana wersji three → `tests/pamiecKarty.test.mjs` pilnuje miejsc, które łaty zakładają.
- KOPIE NA STRONIE (tablice i obrazy po wysłaniu): spis nieruchomych siatek `src/gra/pamiec.js`, reguły `webgpu-tsl` („Moduły 3D”) i `miasto-rozrywki`. Mapy planet: reguła `planety`, „Pamięć map”.
- ŚMIECI Z ŁADOWANIA (2026-12-29): ok. 1,75 GB tablic czeka na V8, które sprząta dopiero, gdy przybywa nowych. `utworzPamiec().klatka` woła raz `performance.measureUserAgentSpecificMemory()` (sprząta w tle, do 20 s; strona musi mieć izolację COOP / COEP). Bez tego gra trzyma je kilka minut po starcie.
