// Kontrakt wariantu radaru 3D (`src/ui/radar3d/kontrakt.js`) — wspólne sprawdzenia dla wariantu A i B: sceny z
// `scripts/webgpu/radar3d-sceny.mjs` idą prawdziwą drogą gry (feed → tracker → `RadarKokpitu`), rysunek na płótnie zastępczym.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RadarKokpitu } from '../../src/ui/radar3d/widok.js';
import { brakiWariantu, pochylenieKamery, thetaKamery } from '../../src/ui/radar3d/kontrakt.js';
import { angleDelta } from '../../src/ui/radar/radarTracker.js';
import { SCENY, rozbieg, zbudujScene } from '../../scripts/webgpu/radar3d-sceny.mjs';
import { allocatedBytes, untilSteady } from './alokacje.mjs';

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

// Płótna pomocnicze (stemple symboli i napisów, `nowePlotno`) jak w przeglądarce — bez nich moduły radaru rysują ścieżkami
// (dziesiątki tablic kresek na klatkę) i pomiar alokacji mierzyłby drogę, której w grze nie ma.
if (typeof globalThis.document === 'undefined') {
  globalThis.document = { createElement: () => { const p = new PlotnoCiche(); return { width: 0, height: 0, getContext: () => p }; } };
}

/** Widok z wariantem na scenie w stanie ustalonym. skala — `--s` kokpitu (1,333 przy 5120 × 1440, 0,833 przy 1600 × 900). */
export function widokSceny(fabryka, nazwa, skala = 4 / 3) {
  const s = zbudujScene(nazwa);
  const widok = new RadarKokpitu({ t: fabryka });
  assert.equal(widok.ustawWariant('t'), '');
  widok.orientacja = 'kamera';
  s.podlacz(widok);
  widok.ustawKadr(Math.round(236 * skala), Math.round(130 * skala), 1);
  const zegar = { t: 1000 };
  const feed = rozbieg(s, widok, zegar);
  return { s, widok, zegar, feed, we: widok.we, obraz: widok.obraz };
}

const migawka = (we) => JSON.stringify([we.okret, we.theta, we.pochylenieKamery, we.zasieg, we.czas, we.kadr, we.teren.kule, we.teren.pierscienie, we.teren.pasy, we.celeFabuly.map((m) => [m.etykieta, m.x, m.y]),
  we.slady.map((t) => [t.sx, t.sy, t.sz, t.no, t.classified, t.locked, t.selected, t.objective, t.dist, t.pingT, Object.keys(t).length])]);

/** Wspólne testy kontraktu dla wariantu `nazwa`. naKontakt — dozwolona alokacja na kontakt i klatkę [B]. */
export function sprawdzKontrakt(nazwa, fabryka, { naKontakt = 80 } = {}) {
  // pierwszy: kod widzi jedno płótno (puste metody się wklejają); po testach z drugim V8 pakuje liczby przy każdym wywołaniu
  test(`${nazwa}: bez alokacji na klatkę w stanie ustalonym`, async () => {
    const { widok, zegar, we } = widokSceny(fabryka, 'tlok');
    const ctx = new PlotnoCiche();
    let kat = 0;
    const klatka = () => { kat += 0.004; zegar.t += 4; widok.odswiez(); widok.klatka(ctx, zegar.t, kat, 0.7 + 0.5 * Math.sin(kat * 3)); };
    for (let i = 0; i < 400; i++) klatka();
    // próg: liczby zmiennoprzecinkowe stempli (~16 B na symbol) i rzutu; obiekt albo napis na kontakt go przekracza
    const n = 60, prog = 1500 + naKontakt * we.slady.length;
    const b = await untilSteady(() => allocatedBytes(klatka, n) / n, (v) => v < prog, { warm: () => { for (let i = 0; i < 120; i++) klatka(); }, rounds: 12 });
    assert.ok(b < prog, `alokacja na klatkę: ${Math.round(b)} B`);
  });

  test(`${nazwa}: spełnia kontrakt wariantu`, () => {
    assert.deepEqual(brakiWariantu(fabryka()), []);
  });

  for (const scena of Object.keys(SCENY)) {
    test(`${nazwa}: scena „${scena}” — rysunek poprawny, wejście nietknięte, wskazania w płótnie`, () => {
      for (const skala of [4 / 3, 0.833, 2.5]) {
        const { widok, zegar, we, obraz } = widokSceny(fabryka, scena, skala);
        const ctx = new PlotnoTestowe();
        for (let i = 0; i < 24; i++) {
          zegar.t += 1000 / 60;
          const kat = angleDelta(0, i * 0.27);
          widok.odswiez();
          const pion = i * 0.066;   // kamera od pionu (z góry) do poziomu
          assert.equal(widok.klatka(ctx, zegar.t, thetaKamery([Math.cos(kat), Math.sin(kat), 0]), pochylenieKamery([0, Math.sin(pion), -Math.cos(pion)])), true);
          assert.ok(Math.abs(angleDelta(we.theta, kat)) < 1e-9, 'orientacja kamery');
          const przed = migawka(we);
          obraz.rysuj(ctx, we);
          assert.equal(migawka(we), przed, 'wejście bez zmian');
          assert.deepEqual(ctx.zle, [], `skala ${skala}, klatka ${i}`);
          assert.equal(ctx.stos, 0, 'save / restore sparowane');
          for (const w of obraz.wskazania()) {
            assert.ok(we.slady.includes(w.slad), 'wskazanie należy do śladu z wejścia');
            assert.ok(w.x >= 0 && w.x <= we.kadr.W && w.y >= 0 && w.y <= we.kadr.H, `symbol w płótnie: ${w.slad.name} (${w.x.toFixed(1)}, ${w.y.toFixed(1)})`);
            assert.ok(w.r > 0);
          }
        }
        assert.ok(ctx.rysunki > 0);
      }
    });
  }

  test(`${nazwa}: wskazanie myszą trafia w narysowany kontakt, pusto poza nimi`, () => {
    for (const scena of ['bitwa', 'wysokosci', 'tlok']) {
      const { widok, zegar, we, obraz } = widokSceny(fabryka, scena);
      const ctx = new PlotnoTestowe();
      widok.klatka(ctx, zegar.t + 16, 0);
      const W = obraz.wskazania();
      assert.ok(W.length >= 8, `${scena}: narysowane kontakty (${W.length})`);
      let samotne = 0;
      for (const w of W) {
        const t = widok.pick(w.x, w.y, 1);
        assert.ok(t, `${scena}: klik w środek symbolu daje kontakt`);
        const sasiad = W.some((q) => q !== w && Math.hypot(q.x - w.x, q.y - w.y) < 3 * (q.r + w.r));
        if (!sasiad) { samotne++; assert.equal(t, w.slad, `${scena}: ${w.slad.name}`); }
        const blisko = W.find((q) => q.slad === t);
        assert.ok(blisko && Math.hypot(blisko.x - w.x, blisko.y - w.y) <= Math.max(blisko.r, 1) * 1.6 + 1, 'wskazany symbol leży pod kursorem');
      }
      if (scena !== 'tlok') assert.ok(samotne >= 3);
      assert.equal(widok.pick(-50, -50, 6), null);
      assert.equal(we.slady.length >= W.length, true);
    }
  });

  test(`${nazwa}: namiar, cele fabuły i przemytnik widoczne i klikalne`, () => {
    const { widok, zegar, we, obraz, s } = widokSceny(fabryka, 'tlok');
    const ctx = new PlotnoTestowe();
    widok.klatka(ctx, zegar.t + 16, 0);
    const zly = [...s.znaki.values()][0].entity;
    assert.equal(we.celeFabuly.length, 1);
    const w = obraz.wskazania().find((q) => q.slad.key === zly);
    assert.ok(w, 'przemytnik narysowany');
    assert.equal(widok.pick(w.x, w.y, 6)?.key, zly, 'klik w przemytnika w tłoku wybiera jego');
  });
}
