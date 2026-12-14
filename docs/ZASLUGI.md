# Zasługi i licencje cudzych prac

Rzeczy, które gra bierze z cudzych projektów — kod, metody, liczby, dane. Każdy wpis: co, skąd, na jakiej licencji, gdzie
u nas. Nowe zapożyczenie = nowy wpis tutaj i odnośnik w nagłówku modułu.

## Worldsmith — Słońce i blask (nowa gra, 2026-12-14)

- Projekt: Worldsmith, `github.com/ovidiuvio/worldsmith` (klon obok repo, `C:\Users\Szymon\Documents\GitHub\worldsmith`,
  commit `6d1c239`). Autor: Ovidiu Ionescu. Licencja: MIT (pełny tekst niżej).
- Co przenieśliśmy: METODĘ i liczby, nie kod (wzorzec to GLSL na WebGL2 z własnymi passami; u nas TSL na jednym rendererze
  Core3D):
  - `src/render/sky.js` — program `SUN_FS` (tarcza z pociemnieniem brzegowym, granulacja i plamy tylko na dużej tarczy,
    pochodnie, chromosfera i protuberancje na brzegu, korona z wewnętrzną poświatą, strugami równikowymi i drobnymi
    promieniami, aureola) i `starAppearance` (najmniejszy rysowany promień ~1,7 px z zachowaniem energii, jasność powierzchni
    malejąca z rozmiarem kątowym, głębszy odcień dużej tarczy);
  - `src/render/post.js` — `lensFlareOf` (poświata wokół źródła, sześcioramienna gwiazda dyfrakcji, drobne promienie, smuga,
    odbicia soczewki, pierścień widma), `PROBE_FS` (sonda zasłonięcia: 64 próbki tarczy w obrazie HDR wobec jasności
    oczekiwanej) i `project` (siła z rozmiaru kątowego, wygaszanie przy krawędzi kadru);
  - opis: `docs/SKY.md` wzorca.
- U nas: `src/3d/slonce/slonceNowe.tsl.js`, `src/3d/slonce/slonceNowe.js`, `src/3d/slonce/blaskSlonca.js`,
  `src/3d/slonce/slonceWybory.js` (reguła `planety`, § „Nowa gra: Słońce i blask”).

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
