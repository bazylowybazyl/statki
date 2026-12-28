// Start nowej gry nie wczytuje modułów, których domyślny świat nie używa (2026-12-28, prośba użytkownika „jak ograniczyć
// wczytywanie kodu”). Jeden zwykły import potrafi wciągnąć kilkadziesiąt plików i ich wpisy do rozgrzewki — graf z importów
// statycznych od gra.html. Moduł potrzebny na żądanie → `import()` w miejscu użycia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { importsOf, lex, loadSource, rel, repo, resolveSpec } from '../scripts/webgpu/grafGry.mjs';

const NA_ZADANIE = {
  'src/3d/hexShips3D.js': 'dawny rysownik kadłubów (predykat ukrycia: src/3d/ukrycieEncji.js)',
  'src/3d/haloRing/haloRingGame.js': 'ringi „Halo” — tylko planety w skali mapy (src/gra/swiat.js)',
  'src/game/haloRingWorld.js': 'świat ringów „Halo” (src/gra/swiat.js)',
  'src/3d/earthBitePlant.js': 'elektrownia KOREK dawnej Ziemi (src/3d/planet3d.assets.js)',
  'src/3d/planetGenGame.js': 'generator planet układów proceduralnych (src/3d/planet3d.assets.js)'
};

test('gra.html nie wciąga na start modułów wczytywanych na żądanie', () => {
  const start = join(repo, 'gra.html'), skad = new Map([[start, null]]), kolejka = [start];
  while (kolejka.length) {
    const p = kolejka.pop(), html = p.endsWith('.html'), raw = readFileSync(p, 'utf8'), js = html ? loadSource(p).js : raw;
    for (const i of importsOf(p, lex(js).noCom, raw)) {
      if (i.kind === 'dynamic' || i.kind === 'worker') continue;
      const c = resolveSpec(p, i.spec);
      if (c && /\.m?js$/.test(c) && !skad.has(c)) { skad.set(c, p); kolejka.push(c); }
    }
  }
  assert.ok(skad.size > 500, `graf startu urwany: ${skad.size} plików`);
  for (const [m, opis] of Object.entries(NA_ZADANIE)) {
    const p = join(repo, m);
    if (!skad.has(p)) continue;
    const droga = []; for (let q = p; q; q = skad.get(q)) droga.unshift(rel(q));
    assert.fail(`${m} — ${opis} — wraca na start gry: ${droga.join(' → ')}`);
  }
});
