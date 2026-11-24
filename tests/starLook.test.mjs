// Barwy tarczy gwiazdy układu (src/3d/starLook.js): Słońce gry bit w bit jak graf, inne klasy — odcień z barw klasy,
// jasność (luminancja) jak u Słońca; kopia barw Słońca równa stałym grafu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { starSunColors, SOL_SUN_COLORS, SOL_DISK, hexToLinear } from '../src/3d/starLook.js';
import { SUN_COLORS } from '../src/3d/planet3d.assets.tsl.js';
import { SOL_SYSTEM, getStarSystem } from '../src/data/starSystems.js';
import { STAR_CLASSES } from '../src/game/sector/sectorStars.js';

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const KEYS = ['dark', 'mid', 'hot', 'limb', 'chromo', 'glow'];

test('Słońce gry: barwy grafu bez zmian (kopia = SUN_COLORS, G = Słońce)', () => {
  for (const k of KEYS) assert.deepEqual([...SOL_SUN_COLORS[k]], [...SUN_COLORS[k]], k);
  assert.deepEqual({ ...SOL_DISK }, { ...SOL_SYSTEM.star.color });
  for (const disk of [null, undefined, SOL_SYSTEM.star.color, STAR_CLASSES.G.disk, getStarSystem('tau-ceti').star.color]) {
    const c = starSunColors(disk);
    for (const k of KEYS) assert.deepEqual(c[k], [...SUN_COLORS[k]], k);
  }
});

test('inne klasy: odcień z barw klasy, luminancja jak Słońce, wartości skończone i dodatnie', () => {
  for (const id of ['O', 'B', 'A', 'F', 'K', 'M', 'KIII', 'D', 'N']) {
    const c = starSunColors(STAR_CLASSES[id].disk);
    for (const k of ['dark', 'mid', 'hot', 'chromo', 'glow']) {
      assert.ok(c[k].every((v) => Number.isFinite(v) && v > 0), `${id}.${k}`);
      assert.ok(Math.abs(lum(c[k]) - lum(SUN_COLORS[k])) < 1e-9, `${id}.${k}: luminancja`);
    }
    assert.ok(Math.abs(Math.max(...c.limb) - 1) < 1e-9, `${id}: brzeg`);
  }
  const m = starSunColors(STAR_CLASSES.M.disk);
  const b = starSunColors(STAR_CLASSES.B.disk);
  // czerwony karzeł czerwieńszy od Słońca, błękitna gwiazda — bardziej niebieska
  assert.ok(m.mid[1] / m.mid[0] < SUN_COLORS.mid[1] / SUN_COLORS.mid[0]);
  assert.ok(m.dark[1] / m.dark[0] < SUN_COLORS.dark[1] / SUN_COLORS.dark[0]);
  assert.ok(b.hot[2] / b.hot[0] > SUN_COLORS.hot[2] / SUN_COLORS.hot[0]);
  assert.ok(b.mid[2] / b.mid[0] > SUN_COLORS.mid[2] / SUN_COLORS.mid[0]);
  assert.equal(hexToLinear('zly'), null);
  assert.deepEqual(hexToLinear('#ffffff'), [1, 1, 1]);
});
