import test from 'node:test';
import assert from 'node:assert/strict';
import { createIffMarkers, IFF_TUNE, IFF_HOSTILE, IFF_FRIENDLY, IFF_NEUTRAL, IFF_RGB } from '../src/ui/iffMarkers.js';
import { RADAR_RGB } from '../src/ui/radar/radarConfig.js';

// Kwadraty IFF (prośba użytkownika 2026-11-20): wróg czerwony, sojusznik zielony, neutralny niebieski; nigdy ramka
// na cały ekran.
function canvasSpy() {
  const rects = [];
  const strokes = [];
  return {
    rects, strokes, strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, setLineDash() {}, beginPath() {},
    rect: (x, y, w, h) => rects.push({ x, y, w, h }),
    stroke() { strokes.push(this.strokeStyle); },
    reset() { rects.length = 0; strokes.length = 0; }
  };
}
const view = (zoom = 1) => ({
  W: 1000, H: 700,
  project(x, y, out) { out.x = 500 + x * zoom; out.y = 350 + y * zoom; out.depth = 1; return out; }
});

test('kwadraty IFF: barwy stron jak radar, neutralny niebieski', () => {
  assert.equal(IFF_RGB[IFF_HOSTILE], RADAR_RGB.hostile);
  assert.equal(IFF_RGB[IFF_FRIENDLY], RADAR_RGB.friendly);
  assert.equal(IFF_RGB[IFF_NEUTRAL], RADAR_RGB.neutral);
  const [r, g, b] = RADAR_RGB.neutral.split(',').map(Number);
  assert.ok(b > r + 100 && b > g + 60, `neutralny ma być niebieski: ${RADAR_RGB.neutral}`);
});

test('kwadraty IFF: bok z długości kadłuba, mały kwadrat myśliwca, kolejność rysunku wróg na wierzchu', () => {
  const iff = createIffMarkers(), ctx = canvasSpy(), v = view(1);
  iff.begin(v);
  assert.ok(iff.add(-200, 0, 40, IFF_HOSTILE));
  assert.ok(iff.add(0, 0, 40, IFF_FRIENDLY));
  assert.ok(iff.add(200, 0, 40, IFF_NEUTRAL));
  assert.ok(iff.add(0, 200, 0, IFF_HOSTILE, true));
  assert.equal(iff.draw(ctx), 4);
  const sizes = ctx.rects.map((r) => r.w);
  assert.ok(sizes.includes(Math.round(2 * (40 + IFF_TUNE.pad))), sizes.join(','));
  assert.ok(sizes.includes(2 * IFF_TUNE.smallHalf), 'myśliwiec — stały mały kwadrat');
  // ostatnia kreska barwna = wrogowie (na wierzchu)
  const colored = ctx.strokes.filter((s) => !s.startsWith('rgba(0, 0, 0'));
  assert.ok(colored[colored.length - 1].includes(RADAR_RGB.hostile), colored.join(' | '));
});

test('kwadraty IFF: okręt wypełniający kadr nie dostaje kwadratu (bez ramki na cały ekran)', () => {
  const iff = createIffMarkers(), ctx = canvasSpy();
  // kadłub 2 km przy zoomie 0,5: półbok 500 px na ekranie 1000×700
  iff.begin(view(0.5));
  assert.equal(iff.add(0, 0, 1000, IFF_HOSTILE), false);
  // średni: w paśmie gaśnięcia — rysowany słabiej
  const mid = (IFF_TUNE.fadeFrom + IFF_TUNE.fadeTo) / 2 * 700;
  assert.equal(iff.add(0, 0, (mid - IFF_TUNE.pad) / 0.5, IFF_HOSTILE), true);
  iff.draw(ctx);
  for (const r of ctx.rects) assert.ok(r.w < 2 * IFF_TUNE.fadeTo * 700, `kwadrat ${r.w} px`);
  assert.ok(ctx.strokes.some((s) => /rgba\(255, 74, 74, 0\.[0-7]/.test(s)), ctx.strokes.join(' | '));
});

test('kwadraty IFF: poza kadrem i za kamerą — bez kwadratu', () => {
  const iff = createIffMarkers();
  iff.begin(view(1));
  assert.equal(iff.add(5000, 0, 40, IFF_HOSTILE), false);
  iff.begin({ W: 1000, H: 700, project(x, y, out) { out.x = 500; out.y = 350; out.depth = -1; return out; } });
  assert.equal(iff.add(0, 0, 40, IFF_HOSTILE), false);
  assert.equal(iff.count(), 0);
});
