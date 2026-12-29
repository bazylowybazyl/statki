# Zasługi — metody i kod z cudzych projektów

Każda metoda albo fragment przeniesiony z projektu spoza repozytorium dostaje tu wpis: projekt, autor, licencja, co
przenieśliśmy i gdzie leży u nas. Moduł, który z niej korzysta, ma odnośnik w nagłówku. Układ: sekcja `##` na PROJEKT
(autor, licencja, pełny tekst licencji raz), w niej podsekcja `###` na MODUŁ gry (co, skąd, gdzie u nas) — nowy moduł
z tego samego projektu = nowa podsekcja, nowy projekt = nowa sekcja na końcu. Plik zasług wchodzi do paczki wydania
(minifikacja zjada komentarze z odnośnikami w kodzie — reguła `electron-wydanie`, dług).

## Worldsmith

- Projekt: Worldsmith — `https://github.com/ovidiuvio/worldsmith` (klon obok repo: `C:\Users\Szymon\Documents\GitHub\worldsmith`,
  commit `6d1c239`).
- Autor i licencja: © 2026 Ovidiu Ionescu, licencja MIT (pełny tekst niżej — musi iść z każdą kopią).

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

### Słońce i blask (nowa gra, 2026-12-14)

- KOD PRZETŁUMACZONY z GLSL na TSL (utwór zależny — nota licencji wyżej idzie z nim):
  - `src/render/post.js` → `src/3d/slonce/blaskSlonca.js`: `lensFlareOf` (poświata wokół źródła, sześcioramienna gwiazda
    dyfrakcji z pasmami barw, drobne promienie z szumu kąta, smuga, tabela sześciu odbić soczewki w kształcie przysłony,
    pierścień widma — stałe i wzory prawie 1:1) i `PROBE_FS` (sonda zasłonięcia: 64 próbki tarczy po złotym kącie wobec
    jasności oczekiwanej z pociemnieniem brzegowym);
  - `src/render/sky.js` (`SUN_FS`) → `src/3d/slonce/slonceNowe.tsl.js`: pociemnienie brzegowe (`starlimb`), fotosfera
    (granulacja z komórek, cętkowanie, plamy z półcieniem i włóknami, pochodnie), `prominences` (sześć łuków z haszu,
    nici, żywopłot), korona (wewnętrzna, zewnętrzna h^−3,1 ze strugami równikowymi i promieniami, aureola, chromosfera);
  - `src/render/sky.js` (`starAppearance`) i `src/render/post.js` (`project`) → `src/3d/slonce/slonceWybory.js`
    (najmniejszy rysowany promień z zachowaniem energii, jasność z rozmiaru kątowego, siła blasku z rozmiaru).
- Nasze zmiany: kula 3D i kwadrat korony w świecie zamiast passa nieba, sonda jako kernel compute w passie bloomu,
  blask z widocznej części tarczy (środek z sondy), odległości poświaty od brzegu tarczy, welon, rzut z kątów, mniej oktaw
  i tańsze odkształcenia, inne granice jasności (nasz bloom). Opis: reguła `planety`, § „Nowa gra: Słońce i blask”;
  pomiary: `docs/nowa-gra/SLONCE-2026-12-14.md`.

### Pola asteroid (nowa gra, 2026-12-14)

- METODA, bez kodu (wzorzec `src/render/special/asteroids.js` to WebGL2 z własnymi passami; u nas TSL na `Core3D`):
  - rozkład skał w objętości pasa (`beltRock`): wysokość z rozkładu normalnego o σ = 0,42 grubości warstwy z ciężkim
    ogonem, 30% skał w skupiskach o wspólnej wysokości i małym rozrzucie → `src/game/beltVolume.js` (`wysokoscPola`);
  - fotometria regolitu — wzmocnienie opozycyjne (`dbrAirless`: × (1 + 0,35 · exp(−(1 − cos fazy) · 30))) →
    `src/3d/asteroids/surfaceLighting.js` (słońce pola, uniform `opposition`, tylko rozproszenie); mieszanie Lamberta
    z Lommelem–Seeligerem skały miały wcześniej (`lunarK`);
  - pył w polu (wzorzec: objętościowy pył w połowie rozdzielczości) — u nas mgiełka z głębokości w materiale skał →
    `src/3d/asteroids/rockMaterial.js` (`L.view3D`, `L.hazeNear`).
- Opis: reguła `pas-asteroid`, § „Nowa gra: pole 3D”; pomiary: `docs/nowa-gra/PAS-pole-3d-2026-12-14.md`.

## RallyBench („Trollvei 84”)

- Projekt: `https://github.com/matthewthedude/rallybench` (klon obok repo: `C:\Users\Szymon\Documents\GitHub\rallybench`, commit `b138b7d`).
- Autor i licencja: © 2026 @matthewabides. Kod: MIT (pełny tekst niżej). Nagrania i pozostałe zasoby: CC BY 4.0
  (`https://creativecommons.org/licenses/by/4.0/`), podpis „Trollvei 84 by @matthewabides” z odnośnikiem do repozytorium.

```
MIT License

Copyright (c) 2026 @matthewabides (https://x.com/matthewabides)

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

### Dźwięk otoczenia (nowa gra, 2026-12-27)

- METODA, bez kodu:
  - `src/audio/space.ts` → `src/audio/przelot3d.js`: Doppler z samego czasu dolotu dźwięku, wydech głośniejszy i jaśniejszy z tyłu, wygładzony zegar między
    klatkami a kartą dźwiękową. U nas linie opóźniające przeglądarki zamiast własnego syntezatora;
  - `src/audio/space.ts` → `src/audio/echo3d.js`: otoczenie odbija dźwięk z odległości ścian. Odpowiedź hali liczymy sami;
  - `src/audio/crash.ts` → `src/gra/dzwiekOtoczenia/blachy.js`: trzy siły blachy, osiadanie po uderzeniu, szkło pęka od razu, a sypie się chwilę później.
- NAGRANIA (CC BY 4.0): `public/assets/audio/crash.pack` → `public/sounds/zderzenia/nagrania.ogg` i `nagrania.json`, strumień bez zmian. Oryginały z Freesound
  (CC0) wymienia `docs/sounds.md` tamtego projektu. Podpis jedzie z grą w `public/sounds/zderzenia/LICENCJA.md`.
- Opis: reguła `dzwiek-otoczenia`.

### Para i dym z rozdarć kadłuba (nowa gra, 2026-12-27)

- METODA, bez kodu (wzorzec `src/fx/steam.ts`, `steam.wgsl`, `leaks.ts`, `src/render/plumes.ts` to surowy WGSL z własnym rendererem; u nas TSL na `Core3D`):
  dysze rozłożone na brzegu prawdziwego otworu, porcje jako rozciągnięte kawałki zasłony, wypychanie z bryły kadłuba, małe obrazy pomocnicze zamiast rysowania
  w pełnej rozdzielczości → `src/3d/smugaWyrw/`, `src/gra/wnetrznosci/smugaWyrw.js`.
- Opis: reguła `smuga-wyrw`.
