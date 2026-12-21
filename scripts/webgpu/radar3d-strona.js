// Strona podglądu radaru 3D: sceny z `radar3d-sceny.mjs` × warianty, w rozmiarze kopuły gry (`skala` = `--s` kokpitu),
// powiększone `lupa` razy bez wygładzania. Steruje nią `radar3d-podglad.mjs`; można też otworzyć ręcznie w Vite.
import { RadarKokpitu } from '/src/ui/radar3d/widok.js';
import { NAPIS_ORIENTACJI } from '/src/ui/radar3d/kontrakt.js';
import { utworzRadarA } from '/src/ui/radar3d/a/radarA.js';
import { utworzRadarB } from '/src/ui/radar3d/b/radarB.js';
import { SCENY, rozbieg, zbudujScene } from './radar3d-sceny.mjs';

const WARIANTY = { a: utworzRadarA, b: utworzRadarB };
const q = new URLSearchParams(location.search);
const siatka = document.getElementById('siatka');

function przygotuj(wariant, nazwa, skala, o = {}) {
  localStorage.setItem('hullfall.radar3d.orientacja', o.orientacja || 'kamera');
  const s = zbudujScene(nazwa), widok = new RadarKokpitu(WARIANTY);
  if (wariant !== '2d') widok.ustawWariant(wariant);
  s.podlacz(widok);
  if (o.zasieg) { s.we.zasieg = o.zasieg; widok.setRange(o.zasieg); widok.rangeShown = o.zasieg; }
  const c = document.createElement('canvas');
  c.width = Math.round(236 * skala); c.height = Math.round(130 * skala);
  widok.ustawKadr(c.width, c.height, 1);
  const zegar = { t: 1000 };
  const feed = rozbieg(s, widok, zegar, o.sekundy || 8);
  return { s, widok, c, ctx: c.getContext('2d'), zegar, feed };
}

/** Jeden kafel. mysz — nazwa kontaktu, nad którym stoi kursor. */
function kafel(wariant, nazwa, skala, lupa, o = {}) {
  const p = przygotuj(wariant, nazwa, skala, o);
  const kamera = o.kamera ?? p.s.kamera, pochyl = (o.pochylenie ?? 40) * Math.PI / 180;
  p.zegar.t += 16;
  p.widok.klatka(p.ctx, p.zegar.t, kamera, pochyl);
  if (o.mysz) {
    const w = p.widok.obraz.wskazania().find((x) => x.slad.name === o.mysz);
    if (w) { p.widok.setHover(w.x, w.y); }
  }
  for (let i = 0; i < 40; i++) { p.zegar.t += 8; p.widok.odswiez(); p.widok.klatka(p.ctx, p.zegar.t, kamera, pochyl); }
  const d = document.createElement('div');
  d.className = 'kafel';
  d.style.setProperty('--u', `${skala * lupa}px`);
  p.c.style.width = `${p.c.width * lupa}px`;
  p.c.style.height = `${p.c.height * lupa}px`;
  const wrog = p.widok.counts.hostile;
  d.innerHTML = `<p>${wariant.toUpperCase()} · ${nazwa}${o.mysz ? ` · kursor: ${o.mysz}` : ''}${o.pochylenie !== undefined ? ` · kamera ${o.pochylenie}° od pionu` : ''} — ${p.s.opis}</p><div class="kopula"><div class="gora">${wrog ? `<b>WRÓG ${wrog}</b>` : ''}<i>${p.widok.range / 1000}K</i><span>${NAPIS_ORIENTACJI[o.orientacja || 'kamera']}</span></div></div>`;
  d.querySelector('.kopula').prepend(p.c);
  d.querySelector('.kopula').style.width = `${p.c.width * lupa}px`;
  siatka.appendChild(d);
}

window.__podglad = {
  /** Siatka kafli: lista { wariant, scena, mysz?, kamera? [rad], pochylenie? [° od pionu], zasieg?, orientacja? }. */
  pokaz(lista, { skala = 4 / 3, lupa = 2, kolumn = 2 } = {}) {
    siatka.textContent = '';
    siatka.style.gridTemplateColumns = `repeat(${kolumn}, max-content)`;
    for (const k of lista) kafel(k.wariant, k.scena, k.skala || skala, lupa, k);
    return [document.documentElement.scrollWidth, document.documentElement.scrollHeight];
  },
  sceny: Object.keys(SCENY),
  /**
   * Koszt rysunku na tej samej scenie [ms, mediana i 95. percentyl]: `n` klatek z obracającą się kamerą (3D) albo rysunek
   * tarczy po kroku śledzenia (2D — tak rysuje kokpit). `raster` — z odczytem piksela po każdej klatce (raster w koszcie).
   */
  koszt(wariant, nazwa, { skala = 4 / 3, n = 400, raster = false } = {}) {
    const p = przygotuj(wariant, nazwa, skala), t = [];
    const c2 = document.createElement('canvas');
    c2.width = c2.height = Math.round(280 * skala);
    const g2 = c2.getContext('2d');
    for (let i = 0; i < n + 60; i++) {
      p.zegar.t += 1000 / 60;
      p.s.krok(1 / 60);
      if (i % 6 === 0) p.feed = p.s.feed();
      if (wariant !== '2d') p.widok.render(null, 0, 0, p.feed, { now: p.zegar.t });
      const t0 = performance.now();
      if (wariant === '2d') {
        p.widok.render(g2, c2.width, c2.height, p.feed, { mode: 'dome', dpr: 1, shrink: 0.842857, now: p.zegar.t });
        if (raster) g2.getImageData(0, 0, 1, 1);
      } else {
        p.widok.klatka(p.ctx, p.zegar.t, i * 0.01, 0.7);
        if (raster) p.ctx.getImageData(0, 0, 1, 1);
      }
      if (i >= 60) t.push(wariant === '2d' && !raster ? p.widok.stats.drawMs : performance.now() - t0);
    }
    t.sort((a, b) => a - b);
    return { mediana: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)], slady: p.widok.tracker.list.length };
  }
};
if (q.has('pokaz')) window.__podglad.pokaz(Object.keys(SCENY).map((scena) => ({ wariant: q.get('pokaz') || 'a', scena })));
document.fonts.ready.then(() => { window.__podglad.gotowe = true; });
