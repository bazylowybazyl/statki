// Strona podglądu radaru 3D: sceny z `radar3d-sceny.mjs` w rozmiarze szyby wieżyczki (`skala` — px na jednostkę pasa walki), powiększone
// `lupa` razy bez wygładzania. Steruje nią `radar3d-podglad.mjs`; ręcznie w Vite — z `?pokaz=1` (wszystkie sceny).
import { utworzObraz } from '/src/ui/radar3d/obraz.js';
import { NAPIS_ORIENTACJI, SZYBA } from '/src/ui/radar3d/wejscie.js';
import { ustawBarwy } from '/src/gra/interfejs/barwy.js';
import { barwyRadaru } from '/src/gra/interfejs/radar3d.js';
import { godlo } from '/src/gra/interfejs/rysik.js';
import { RadarKokpitu } from '/src/ui/radar3d/widok.js';
import { SCENY, rozbieg, zbudujScene } from './radar3d-sceny.mjs';

const siatka = document.getElementById('siatka');

function przygotuj(nazwa, skala, o = {}) {
  localStorage.setItem('hullfall.radar3d.orientacja', o.orientacja || 'kamera');
  const s = zbudujScene(nazwa), widok = new RadarKokpitu(utworzObraz());
  s.podlacz(widok);
  ustawBarwy(o.barwy || 'tn'); widok.we.znak = godlo; widok.we.barwy = barwyRadaru();
  if (o.zasieg) { s.we.zasieg = o.zasieg; widok.setRange(o.zasieg); widok.rangeShown = o.zasieg; }
  const c = document.createElement('canvas');
  c.width = Math.round(SZYBA.szer * skala); c.height = Math.round(SZYBA.wys * skala);
  widok.ustawKadr(c.width, c.height, 1);
  const zegar = { t: 1000 };
  const feed = rozbieg(s, widok, zegar, o.sekundy || 8);
  return { s, widok, c, zegar, feed };
}

/** Jeden kafel. mysz — nazwa kontaktu, nad którym stoi kursor. */
function kafel(nazwa, skala, lupa, o = {}) {
  const p = przygotuj(nazwa, skala, o), ctx = p.c.getContext('2d'), kamera = o.kamera ?? p.s.kamera;
  p.zegar.t += 16;
  p.widok.klatka(ctx, p.zegar.t, kamera);
  if (o.mysz) {
    const w = p.widok.obraz.wskazania().find((x) => x.slad.name === o.mysz);
    if (w) p.widok.setHover(w.x, w.y);
  }
  for (let i = 0; i < 40; i++) { p.zegar.t += 8; p.widok.odswiez(); p.widok.klatka(ctx, p.zegar.t, kamera); }
  const d = document.createElement('div');
  d.className = 'kafel';
  d.style.setProperty('--u', `${skala * lupa}px`);
  p.c.style.width = `${p.c.width * lupa}px`;
  p.c.style.height = `${p.c.height * lupa}px`;
  const wrog = p.widok.counts.hostile;
  d.innerHTML = `<p>${nazwa}${o.mysz ? `, kursor: ${o.mysz}` : ''}, wrogów ${wrog}, zasięg ${p.widok.range / 1000} km ${NAPIS_ORIENTACJI[o.orientacja || 'kamera']}: ${p.s.opis}</p><div class="wieza"></div>`;
  d.querySelector('.wieza').append(p.c);
  siatka.appendChild(d);
}

window.__podglad = {
  /** Siatka kafli: lista { scena, mysz?, kamera? [rad], zasieg?, orientacja? }. */
  pokaz(lista, { skala = 4 / 3, lupa = 2, kolumn = 2 } = {}) {
    siatka.textContent = '';
    siatka.style.gridTemplateColumns = `repeat(${kolumn}, max-content)`;
    for (const k of lista) kafel(k.scena, skala, lupa, k);
    return [document.documentElement.scrollWidth, document.documentElement.scrollHeight];
  },
  sceny: Object.keys(SCENY),
  /**
   * Koszt samego rysunku na scenie [ms] przy obracającej się kamerze (najgorszy przypadek), bez kroku śledzenia.
   * `raster` — z wymuszonym rastrem płótna (odczyt piksela), bez niego sama praca strony.
   */
  koszt(nazwa, { skala = 4 / 3, n = 300, raster = false } = {}) {
    const p = przygotuj(nazwa, skala), g = p.c.getContext('2d', { willReadFrequently: raster }), t = [];
    for (let i = 0; i < n + 60; i++) {
      p.zegar.t += 1000 / 60;
      p.s.krok(1 / 60);
      if (i % 6 === 0) p.feed = p.s.feed();
      p.widok.render(null, 0, 0, p.feed, { now: p.zegar.t });
      const t0 = performance.now();
      p.widok.klatka(g, p.zegar.t, i * 0.01);
      if (raster) g.getImageData(0, 0, 1, 1);
      if (i >= 60) t.push(performance.now() - t0);
    }
    t.sort((a, b) => a - b);
    return { srednia: t.reduce((a, b) => a + b, 0) / t.length, mediana: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)], slady: p.widok.tracker.list.length };
  }
};
if (new URLSearchParams(location.search).has('pokaz')) window.__podglad.pokaz(Object.keys(SCENY).map((scena) => ({ scena })));
document.fonts.ready.then(() => { window.__podglad.gotowe = true; });
