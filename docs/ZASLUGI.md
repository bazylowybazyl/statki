# Zasługi — metody i kod z cudzych projektów

Każda metoda albo fragment przeniesiony z projektu spoza repozytorium ma tu wpis: projekt, autor, licencja, wersja
źródła, co przenieśliśmy i gdzie leży u nas. Moduł, który z niej korzysta, ma odnośnik w nagłówku. Układ: jeden wpis na
projekt, w nim podpunkt na każdy obszar gry (kolejne sesje dopisują swój podpunkt), pełne teksty licencji na końcu pliku.

## Worldsmith

- Projekt: Worldsmith — `https://github.com/ovidiuvio/worldsmith`, klon obok repozytorium
  (`C:\Users\Szymon\Documents\GitHub\worldsmith`), wersja źródła: commit `6d1c239` (6d1c239acbc2b243bdedfde0dd28bd76fbcd884b).
- Autor i licencja: © 2026 Ovidiu Ionescu, licencja MIT (tekst — „Licencje” na końcu pliku).
- Przenosimy METODY, nie kod: wzorzec to WebGL2 z GLSL i własnymi passami, u nas TSL na jednym rendererze `Core3D`.

### Pola asteroid (2026-12-14, pas asteroid nowej gry jako pole 3D)

- Rozkład skał w objętości pasa (`src/render/special/asteroids.js`, `beltRock`): wysokość z rozkładu normalnego o σ = 0,42
  grubości warstwy z ciężkim ogonem, 30% skał w skupiskach o wspólnej wysokości i małym rozrzucie →
  `src/game/beltVolume.js` (`wysokoscPola`).
- Fotometria powierzchni bez atmosfery — wzmocnienie opozycyjne regolitu (`dbrAirless`: × (1 + 0,35 · exp(−(1 − cos fazy)
  · 30))) → `src/3d/asteroids/surfaceLighting.js` (słońce pola, uniform `opposition`, tylko rozproszenie); mieszanie
  Lamberta z Lommelem–Seeligerem nasze skały miały wcześniej (`lunarK`).
- Mgiełka pyłu z głębokości w polu (wzorzec: objętościowy pył w połowie rozdzielczości) — u nas tanio w materiale skał,
  z odległości ponad cel kamery → `src/3d/asteroids/rockMaterial.js` (`L.view3D`, `L.hazeNear`).
- Opis: reguła `.claude/rules/pas-asteroid.md`, sekcja „Nowa gra: pole 3D”; pomiary — `docs/nowa-gra/PAS-pole-3d-2026-12-14.md`.

## Licencje

### Worldsmith — MIT

```
MIT License

Copyright (c) 2026 Ovidiu Ionescu

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
