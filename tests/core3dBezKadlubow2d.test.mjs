// Strażnik przecięcia łańcucha Core3D → silnik kadłubów 2D (krok 0 nowej gry 3D, 2026-12-13; docs/PLAN-nowa-gra-3d.md § 3).
// Dawniej core3d.js → fx/fxFrame.js → fx/lightGrid.js → game/hullMounts.js → game/hullBodies.js ciągnęło silnik belek
// (hullBodies, destructorBeams3D i ich zależności) do KAŻDEGO dema z Core3D. Teraz hullMounts.js nie importuje
// hullBodies.js — hullBodies.js zgłasza się sam przy wczytaniu (registerHullBodies). Jeden import w hullMounts.js
// (albo w innym module osiąganym z core3d.js) przywróciłby łańcuch po cichu — ten test to łapie.
// node --test tests/core3dBezKadlubow2d.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { grafImportow } from '../scripts/webgpu/grafGry.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
const ZAKAZANE = ['src/game/hullBodies.js', 'src/game/destructorBeams3D.js'];

function sciezka(graf, start, cel) {
  const prev = new Map([[start, null]]);
  const q = [start];
  while (q.length) {
    const r = q.shift();
    for (const im of graf.get(r)?.imports || []) {
      if (!im.resolved || prev.has(im.resolved)) continue;
      prev.set(im.resolved, r);
      q.push(im.resolved);
    }
  }
  if (!prev.has(cel)) return null;
  const out = [];
  for (let c = cel; c; c = prev.get(c)) out.push(c);
  return out.reverse().join(' → ');
}

test('graf importów od src/3d/core3d.js nie sięga silnika kadłubów 2D (hullBodies, destructorBeams3D)', () => {
  const graf = grafImportow('src/3d/core3d.js', repo);
  assert.ok(graf.has('src/3d/fx/lightGrid.js') && graf.has('src/game/hullMounts.js'), 'graf core3d.js sięga lightGrid i hullMounts');
  for (const cel of ZAKAZANE) {
    const s = sciezka(graf, 'src/3d/core3d.js', cel);
    assert.equal(s, null, `Core3D znów ciągnie ${cel}: ${s}`);
  }
});

test('hullBodies.js zgłasza się w hullMounts.js (mocowania lamp i dysz działają, gdy silnik belek jest wczytany)', async () => {
  const mounts = readFileSync(new URL('../src/game/hullMounts.js', import.meta.url), 'utf8');
  assert.doesNotMatch(mounts, /from\s+['"]\.\/hullBodies\.js['"]/, 'hullMounts.js bez importu hullBodies.js');
  const M = await import('../src/game/hullMounts.js');
  const { HullBodies } = await import('../src/game/hullBodies.js');
  assert.equal(typeof M.registerHullBodies, 'function');
  // encja z rekordem kadłuba belek: mountHullOf zwraca go dopiero przy zgłoszonym HullBodies (zgłasza się przy imporcie)
  const e = {};
  e.beamHull = { entity: e, body: {} };
  assert.equal(M.mountHullOf(e), e.beamHull);
  assert.ok(HullBodies.engine, 'HullBodies.engine');
});
