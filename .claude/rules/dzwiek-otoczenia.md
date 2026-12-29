---
paths:
  - "src/gra/dzwiekOtoczenia/**"
  - "src/audio/przelot3d.js"
  - "src/audio/echo3d.js"
  - "src/audio/blachy3d.js"
  - "src/audio/nagraniaZderzen.js"
  - "public/sounds/zderzenia/**"
  - "scripts/dzwieki-rallybench.mjs"
  - "scripts/dzwiek-otoczenia-pomiar.mjs"
  - "scripts/webgpu/dzwiek-otoczenia-gra.mjs"
  - "tests/dzwiekOtoczenia.test.mjs"
---

# Dźwięk otoczenia w nowej grze: przelot z Dopplerem, echo, blacha i szkło

> Reguła obszaru. Zasady przekrojowe: `AGENTS.md`. Silniki gracza, działa, rakiety, poziomy i decyzje o brzmieniu: `dzwiek`; zderzenia: `kolizje-ringu`.

Trzy elementy przeniesione metodą z RallyBench (użytkownik 2026-12-27 wybrał je z listy). Moduł strony `src/gra/dzwiekOtoczenia/`, na liście modułów zaraz po walce: wnętrzności zdejmują `wnetrznosci.zdKroku` po przeczytaniu, a syk go potrzebuje.

- F2 → „Dźwięk przelotu i echo” (`dzwiekPrzelotu`) i „Dźwięki blachy i szkła” (`dzwiekBlach`), na żywo, domyślnie włączone. TYMCZASOWE: czekają na ocenę użytkownika.
- PRZELOT (`src/audio/przelot3d.js`): obce okręty, myśliwce i statki kanału, najwyżej osiem głosów. Doppler wychodzi z linii opóźniającej, nie z `playbackRate`. Opóźnienie liczy się od OKRĘTU GRACZA, głośność i strona od kamery: inaczej kółko myszy zmieniałoby ton wszystkiego. Tempo opóźnienia bierze się z prędkości z fizyki i tylko powoli dogania odległość, a czas z wygładzonego zegara klatek (`currentTime` skacze co kilkanaście ms). Statek lecący równo z graczem jest prawie niemy (`rowno`).
- ECHO (`src/audio/echo3d.js`): dwa odbicia z prawdziwej odległości ścian kanału albo gruntu i pogłos hali ze splotu. Wpięte w szynę silników i `szynaDzial`, więc każdy mikser na tej szynie dostaje je sam. Poza ringiem i nisko nad planetą z powietrzem wejście jest odłączone.
- Umowna prędkość dźwięku jest jedna dla obu: `PREDKOSC_DZWIEKU` 3400 j./s.
- BLACHA I SZKŁO (`src/audio/blachy3d.js`, co słychać: `dzwiekOtoczenia/blachy.js`): warstwa POD dotychczasowe uderzenia, nic nie zastępuje. Zderzenia podaje `kolizje/modul.js` przez `ctx.blachy`, płyty i szyby idą z `stan.zdarzenia` i `stan.rozbicia`. Późniejsze dźwięki (szkło się sypie, metal osiada) czekają na czas gry, więc pauza je trzyma.
- Nagrania: `public/sounds/zderzenia/`, CC BY 4.0 „Trollvei 84” by @matthewabides. Podpis musi zostać w napisach i w paczce (`LICENCJA.md`).
- Sprawdzenie: `node --test tests/dzwiekOtoczenia.test.mjs`, `node scripts/dzwiek-otoczenia-pomiar.mjs` (ton, echo i poziomy na prawdziwym Web Audio, próbki WAV), `node scripts/webgpu/dzwiek-otoczenia-gra.mjs` (w grze).
