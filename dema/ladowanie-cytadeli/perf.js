import { utworzOknoKlatek, OKNO_MS, PRZERWA_MS } from '../../src/gra/perf/oknoKlatek.js';

// Odstępy między narysowanymi klatkami, także na pauzie. Historia pozostaje
// dostępna po P, więc można sprawdzić skok zauważony przy schowanej nakładce.
export function utworzPerf(hud) {
  const okno = utworzOknoKlatek({ nCzesci: 0 });
  const panel = hud.querySelector('.lc-perf');
  const fps = panel.querySelector('[data-fps]'), skoki = panel.querySelector('[data-skoki]');
  const ostatni = panel.querySelector('[data-ostatni]');
  const wykres = panel.querySelector('canvas'), g = wykres.getContext('2d');
  const dt = new Float32Array(4096), skok = new Uint8Array(dt.length);
  const kolumny = new Float32Array(100), czerwone = new Uint8Array(kolumny.length);
  let poprzednia = -1, odswiez = 0;

  function pokaz(ms) {
    okno.odswiez(ms);
    const n = okno.kopiujOdstepy(dt, skok);
    kolumny.fill(0);
    czerwone.fill(0);
    // Oś czasu biegnie od lewej do prawej. W kolumnie zostaje najdłuższa
    // klatka, a bieżące FPS liczymy z ostatniej połowy sekundy.
    let czas = 0, liczba = 0, suma = 0;
    for (let i = n - 1; i >= 0; --i) {
      const x = kolumny.length - 1 - Math.floor(czas * kolumny.length / OKNO_MS);
      if (x < 0) break;
      if (czas < 500) { ++liczba; suma += dt[i]; }
      kolumny[x] = Math.max(kolumny[x], dt[i]);
      czerwone[x] |= skok[i];
      czas += dt[i];
    }
    fps.textContent = suma ? Math.round(1000 * liczba / suma) : '—';
    skoki.textContent = okno.nSkokow;
    skoki.classList.toggle('lc-skok', okno.nSkokow > 0);
    const rekord = okno.skokOd(0);
    ostatni.textContent = rekord ? rekord.dt.toFixed(1).replace('.', ',') + ' ms' : '—';
    const h = wykres.height, dx = wykres.width / kolumny.length;
    const skala = h / Math.max(1, okno.maksDt, 3 * okno.mediana);
    g.clearRect(0, 0, wykres.width, h);
    for (let x = 0; x < kolumny.length; x++) {
      if (!kolumny[x]) continue;
      g.fillStyle = czerwone[x] ? '#ff826d' : '#7bdbc2';
      g.fillRect(x * dx, h, dx - 1, -Math.max(2, Math.round(kolumny[x] * skala)));
    }
  }

  function reset() {
    okno.wyczysc();
    poprzednia = -1;
    odswiez = 0;
  }
  function klatka(ms) {
    if (poprzednia >= 0) {
      okno.p.dt = ms - poprzednia;
      okno.p.teraz = ms;
      if (okno.p.dt > PRZERWA_MS) reset();
      else okno.zapisz();
    }
    poprzednia = ms;
    if (panel.hidden || hud.hidden || ms < odswiez) return;
    odswiez = ms + 250;
    pokaz(ms);
  }
  function przelacz() {
    panel.hidden = !panel.hidden;
    odswiez = 0;
  }
  return { klatka, przelacz, reset };
}
