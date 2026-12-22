// Radar 3D kokpitu w testach: płótna zastępcze i widok na scenie — sceny z `scripts/webgpu/radar3d-sceny.mjs` idą prawdziwą
// drogą gry (feed → tracker → `RadarKokpitu`).
import { odswiezEnv, utworzEnvRadaru } from '../../src/gra/interfejs/radar.js';
import { podlaczRadar3D } from '../../src/gra/interfejs/radar3d.js';
import { createRadarFeed } from '../../src/ui/radar/radarFeed.js';
import { utworzObraz } from '../../src/ui/radar3d/obraz.js';
import { RadarKokpitu } from '../../src/ui/radar3d/widok.js';
import { rozbieg, zbudujScene } from '../../scripts/webgpu/radar3d-sceny.mjs';

const MIARA = { width: 0, actualBoundingBoxLeft: 0, actualBoundingBoxRight: 0, actualBoundingBoxAscent: 7, actualBoundingBoxDescent: 2 };
const GRADIENT = { addColorStop() {} };
const L = (v) => typeof v !== 'number' || Number.isFinite(v);

/** Płótno zastępcze: liczy rysunki, łapie liczby nieskończone i niesparowane save / restore. Bez alokacji. */
export class PlotnoTestowe {
  constructor() {
    this.zle = []; this.stos = 0; this.rysunki = 0; this.napisy = null;
    this.globalAlpha = 1; this.lineWidth = 1; this.fillStyle = ''; this.strokeStyle = ''; this.font = ''; this.textAlign = ''; this.textBaseline = '';
    this.lineCap = 'butt'; this.lineJoin = 'miter'; this.lineDashOffset = 0; this.globalCompositeOperation = 'source-over'; this.miterLimit = 10;
    this.canvas = { width: 0, height: 0 };
  }
  spr(nazwa, a, b, c, d, e, f, g) {
    if (!(L(a) && L(b) && L(c) && L(d) && L(e) && L(f) && L(g)) || !Number.isFinite(this.lineWidth) || !Number.isFinite(this.globalAlpha)) {
      if (this.zle.length < 8) this.zle.push(`${nazwa}(${a}, ${b}, ${c}, ${d}, ${e}, ${f}, ${g})`);
    }
  }
  save() { this.stos++; }
  restore() { this.stos--; if (this.stos < 0) this.zle.push('restore bez save'); }
  beginPath() {}
  closePath() {}
  moveTo(a, b) { this.spr('moveTo', a, b); }
  lineTo(a, b) { this.spr('lineTo', a, b); }
  rect(a, b, c, d) { this.spr('rect', a, b, c, d); }
  roundRect(a, b, c, d) { this.spr('roundRect', a, b, c, d); }
  arc(a, b, r, d, e) { this.spr('arc', a, b, r, d, e); if (r < 0) this.zle.push(`arc: promień ${r}`); }
  arcTo(a, b, c, d, e) { this.spr('arcTo', a, b, c, d, e); }
  ellipse(a, b, rx, ry, e, f, g) { this.spr('ellipse', a, b, rx, ry, e, f, g); if (rx < 0 || ry < 0) this.zle.push(`ellipse: półosie ${rx}, ${ry}`); }
  quadraticCurveTo(a, b, c, d) { this.spr('quadraticCurveTo', a, b, c, d); }
  bezierCurveTo(a, b, c, d, e, f) { this.spr('bezierCurveTo', a, b, c, d, e, f); }
  clip() {}
  fill() { this.rysunki++; this.spr('fill'); }
  stroke() { this.rysunki++; this.spr('stroke'); }
  fillRect(a, b, c, d) { this.rysunki++; this.spr('fillRect', a, b, c, d); }
  strokeRect(a, b, c, d) { this.rysunki++; this.spr('strokeRect', a, b, c, d); }
  clearRect(a, b, c, d) { this.spr('clearRect', a, b, c, d); }
  setTransform(a, b, c, d, e, f) { this.spr('setTransform', a, b, c, d, e, f); }
  transform(a, b, c, d, e, f) { this.spr('transform', a, b, c, d, e, f); }
  resetTransform() {}
  translate(a, b) { this.spr('translate', a, b); }
  rotate(a) { this.spr('rotate', a); }
  scale(a, b) { this.spr('scale', a, b); }
  setLineDash() {}
  getLineDash() { return []; }
  drawImage(img, a, b, c, d) { this.rysunki++; this.spr('drawImage', a, b, c, d); }
  fillText(t, a, b) { this.rysunki++; this.spr('fillText', a, b); if (this.napisy) this.napisy.push({ tekst: t, x: a, y: b, font: this.font }); }
  strokeText(t, a, b) { this.spr('strokeText', a, b); }
  measureText(t) { const w = String(t).length * 5.4; MIARA.width = MIARA.actualBoundingBoxRight = w; return MIARA; }
  createLinearGradient(a, b, c, d) { this.spr('createLinearGradient', a, b, c, d); return GRADIENT; }
  createRadialGradient(a, b, c, d, e, f) { this.spr('createRadialGradient', a, b, c, d, e, f); return GRADIENT; }
  createConicGradient(a, b, c) { this.spr('createConicGradient', a, b, c); return GRADIENT; }
}

/** Płótno do pomiaru alokacji: puste metody (wklejane przez V8) — sprawdzanie liczb w `PlotnoTestowe` samo pakuje liczby. */
export class PlotnoCiche {
  constructor() {
    this.globalAlpha = 1; this.lineWidth = 1; this.fillStyle = ''; this.strokeStyle = ''; this.font = ''; this.textAlign = ''; this.textBaseline = '';
    this.lineCap = 'butt'; this.lineJoin = 'miter'; this.lineDashOffset = 0; this.globalCompositeOperation = 'source-over'; this.miterLimit = 10;
  }
  measureText() { return MIARA; }
  getLineDash() { return BEZ_KRESEK; }
  createLinearGradient() { return GRADIENT; }
  createRadialGradient() { return GRADIENT; }
  createConicGradient() { return GRADIENT; }
}
const BEZ_KRESEK = [];
for (const m of ['save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'rect', 'roundRect', 'arc', 'arcTo', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'clip',
  'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'setTransform', 'transform', 'resetTransform', 'translate', 'rotate', 'scale', 'setLineDash', 'drawImage', 'fillText',
  'strokeText']) PlotnoCiche.prototype[m] = function () {};

/** Element strony zastępczy: płótno, klasy CSS i słuchacze myszy — tyle, ile bierze `plotno.js`. */
function element() {
  const p = new PlotnoCiche(), klasy = new Set(), sluchacze = {};
  return {
    width: 0, height: 0, style: {}, klasy, sluchacze, getContext: () => p, setAttribute() {}, appendChild() {},
    addEventListener(n, f) { sluchacze[n] = f; },
    classList: { toggle(k, v) { if (v) klasy.add(k); else klasy.delete(k); }, contains: (k) => klasy.has(k) },
    getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; }
  };
}

// Płótna pomocnicze (stemple symboli i napisów, warstwy dysku) jak w przeglądarce — bez nich moduły radaru rysują ścieżkami
// (dziesiątki tablic kresek na klatkę) i pomiar alokacji mierzyłby drogę, której w grze nie ma.
if (typeof globalThis.document === 'undefined') globalThis.document = { body: element(), createElement: element };

/** Radar na scenie w stanie ustalonym. skala — `--s` kokpitu (1,333 przy 5120 × 1440, 0,833 przy 1600 × 900). */
export function widokSceny(nazwa, skala = 4 / 3) {
  const s = zbudujScene(nazwa);
  const widok = new RadarKokpitu(utworzObraz());
  widok.orientacja = 'kamera';
  s.podlacz(widok);
  widok.ustawKadr(Math.round(236 * skala), Math.round(130 * skala), 1);
  const zegar = { t: 1000 };
  const feed = rozbieg(s, widok, zegar);
  return { s, widok, zegar, feed, we: widok.we, obraz: widok.obraz };
}

/**
 * Radar postawiony tak jak w grze — klejem `podlaczRadar3D`: encje → `odswiezEnv` → zbieracz → śledzenie → obraz → płótno
 * z myszą. swiat — listy świata interfejsu (`npcs`, `maszyny`, `czesci`); env — pola wejścia, których gra jeszcze nie
 * wypełnia (`loot`, `bodies`); cele — `ctx.celeFabuly`; ctx — płótno rysunku.
 */
export function radarGry(swiat, { cele = new Map(), env = {}, zasieg = 20000, skala = 4 / 3, ctx = new PlotnoTestowe() } = {}) {
  // `plotno.js` czyta rozmiar okna i gęstość ekranu w każdej klatce
  if (typeof globalThis.window === 'undefined') Object.assign(globalThis, { window: { devicePixelRatio: 1 }, innerWidth: 5120, innerHeight: 1440 });
  const s = zbudujScene('pusto'), wejscie = Object.assign(utworzEnvRadaru(), env), zbieracz = createRadarFeed(), wybrane = [];
  Object.assign(s.sw, swiat);
  s.we.zasieg = zasieg;
  const kp = { scale: skala, radar: null, shadow: element(), els: { radarCanvas: { after() {} } }, selectRadarTrack: (t) => wybrane.push(t), cycleRadarRange() {} };
  const radar = podlaczRadar3D({ celeFabuly: cele, kule: [] }, kp, s.sw, wejscie), { widok, plotno } = radar;
  widok.orientacja = 'kamera';
  widok.setRange(zasieg);
  widok.rangeShown = zasieg;
  plotno.ctx = ctx;
  let teraz = 1000, feed = null;
  const klatka = () => radar.klatka({ teraz, cam: { prawo: [1, 0, 0] } });
  return {
    widok, wybrane, ctx, we: widok.we,
    /** Kroki śledzenia 30 Hz z rysunkiem, zbieranie wejścia co trzeci. */
    graj(sekundy) {
      for (let i = 0, n = Math.round(sekundy * 30); i < n; i++) {
        s.krok(1 / 30);
        if (i % 3 === 0) feed = zbieracz.collect(odswiezEnv(wejscie, s.we));
        teraz += 1000 / 30;
        widok.render(null, 0, 0, feed, { now: teraz });
        klatka();
      }
    },
    /** Jeszcze jeden rysunek bez kroku śledzenia. */
    rysuj() { widok.odswiez(); teraz += 4; klatka(); },
    /** Zdarzenie myszy w punkcie płótna: 'pointermove' | 'click'. */
    mysz(rodzaj, x, y) { plotno.el.sluchacze[rodzaj]({ clientX: x, clientY: y }); },
    raczka: () => plotno.el.klasy.has('nad-kontaktem'),
    /** Symbol encji z ostatniego rysunku. */
    symbol: (e) => widok.obraz.wskazania().find((w) => w.slad.key === e) || null
  };
}
