// PŁYNNOŚĆ NAD PLANETĄ. Gdy karta nie nadąża za ekranem, chmury i cieniowanie gruntu liczą się w mniejszej rozdzielczości.
// Okręt, efekty, krawędzie gór i interfejs zostają ostre. Stopień wybiera zmierzony czas karty (regulator z dawnych opcji
// grafiki, `src/game/dynamicResolution.js`). Zmiana stopnia nie tworzy tekstur ani pipeline'ów, więc nie zacina klatki.
import { DYN_RES_TUNE, createDynResClock, createDynResState, dynResSample, stepDynRes } from '../../game/dynamicResolution.js';

// [chmury, grunt]: udział boku ekranu. Chmury są miękkie, więc schodzą pierwsze i niżej niż grunt.
export const STOPNIE = Object.freeze([[1, 1], [0.75, 1], [0.6, 0.9], [0.5, 0.8], [0.4, 0.7]].map(Object.freeze));

// Zmiana nic nie kosztuje, więc regulator reaguje szybciej niż przy przebudowie celów całego ekranu. Przewidywany czas po
// kroku w górę liczy, jakby skalowała się cała klatka, a to tylko część, więc wolno mu podejść blisko budżetu.
const NASTAWY = Object.freeze({ ...DYN_RES_TUNE, maxSteps: STOPNIE.length - 1, minScale: 0.5, downHold: 0.25, minInterval: 0.4, settle: 0.3,
  upAt: 0.85, upHold: 1.5, upInterval: 3 });

// Tymczasowy: użytkownik ocenia, czy różnicę widać. Potem wybrana wartość zostaje na stałe albo idzie do opcji grafiki.
export const PRZELACZNIK_PLYNNOSCI = {
  id: 'plynnoscPlanet', nazwa: 'Płynność nad planetą', krotko: 'płynność planety', tryb: 'naZywo', domyslna: 'auto',
  opis: 'Automatyczna zmniejsza rozdzielczość chmur i gruntu, gdy karta nie nadąża. Okręt, krawędzie gór i interfejs zostają ostre. Zmienia się od razu.',
  opcje: [{ wartosc: 'auto', etykieta: 'Automatyczna' }, { wartosc: 'pelna', etykieta: 'Pełna ostrość' }, { wartosc: 'najlzejsza', etykieta: 'Najlżejsza' }]
};

/**
 * Klatek na sekundę, które pokaże ekran: z najkrótszego odstępu, jaki się powtarza. Klatka spóźniona przez kartę trwa
 * wielokrotność okresu ekranu, więc go nie zawyża. Zwraca funkcję (odstęp ms) → kl/s, od 60 do 240.
 */
export function czestotliwoscEkranu() {
  const kosze = new Uint16Array(80);     // co 0,25 ms
  let n = 0, fps = 60;
  return ms => {
    if (ms > 2 && ms < 20) kosze[Math.floor(ms * 4)]++;
    if (++n < 240) return fps;
    n = 0;
    let suma = 0, i = 0;
    while (i < 80 && (suma += kosze[i]) < 12) i++;
    if (i < 80) fps = Math.max(fps, Math.min(240, 1000 / ((i + 0.5) / 4)));
    kosze.fill(0);
    return fps;
  };
}

/**
 * Sterowanie obrazem planety: `obraz.skalaChmur(s)`, `obraz.skalaGruntu(s)`, `obraz.widac()`. `core` daje czas karty.
 * `najwyzej` — do ilu klatek na sekundę warto obniżać ostrość (miasto nie potrzebuje tylu co lot).
 */
export function utworzPlynnosc(core, obraz, { najwyzej = 240 } = {}) {
  const zegar = createDynResClock(), stan = createDynResState(), ekran = czestotliwoscEkranu();
  let tryb = 'auto', stopien = -1, ostatnio = -1, czas = 0;
  function zastosuj(i) {
    if (i === stopien) return;
    stopien = i;
    obraz.skalaChmur(STOPNIE[i][0]);
    obraz.skalaGruntu(STOPNIE[i][1]);
  }
  zastosuj(0);
  return {
    ustawTryb(t) {
      tryb = t;
      if (t !== 'auto') zastosuj(t === 'pelna' ? 0 : STOPNIE.length - 1);
    },
    /** Co klatkę. Nad pustą orbitą regulator stoi, żeby dolot nie zaczynał się od nowa z pełnej rozdzielczości. */
    klatka(terazMs) {
      const dt = ostatnio < 0 ? 0 : terazMs - ostatnio;
      ostatnio = terazMs;
      const fps = Math.min(najwyzej, ekran(dt));
      if (tryb !== 'auto') return;
      const probka = dynResSample(zegar, terazMs / 1000, core.gpuFrameSamples, core.gpuComputeSamples, core.gpuFrameMs, core.gpuComputeMs);
      if (!obraz.widac()) return;
      czas += Math.min(0.25, dt / 1000);
      const pierwszy = stan.lastT < 0;
      stepDynRes(stan, czas, 1, fps, probka, NASTAWY);
      // Start od najlżejszego stopnia: wejście w atmosferę jest płynne od pierwszej klatki, a ostrość rośnie, gdy jest zapas.
      if (pierwszy) stan.level = STOPNIE.length - 1;
      zastosuj(stan.level);
    },
    stan: () => ({ tryb, stopien, chmury: STOPNIE[stopien][0], grunt: STOPNIE[stopien][1], fps: Math.round(ekran(0)), ms: +stan.ema.toFixed(2) })
  };
}
