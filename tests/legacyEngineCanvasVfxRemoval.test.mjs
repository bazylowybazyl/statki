import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('engine flashes go through EngineVfxSystem in hexShips3D, not legacy canvas particles', async () => {
  const engine3d = await readFile(new URL('../src/3d/hexShips3D.js', import.meta.url), 'utf8');

  assert.match(engine3d, /EngineVfxSystem\.update\(visibleVfx[,)]/);
});
