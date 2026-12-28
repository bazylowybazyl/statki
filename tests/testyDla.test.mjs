// Wybór testów do zmienionych plików (scripts/testy-dla.mjs): zasięg importów, pomocniki testów, strażnicy czytający kod.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { rozwinPliki, testyDla } from '../scripts/testy-dla.mjs';

const PLIKI = {
  'src/a.js': 'export const a = 1;',
  'src/b.js': "import { a } from './a.js'; export const b = a;",
  'src/c.js': "export * from './b.js';",
  'src/inny/d.js': 'export const d = 1;',
  'tests/helpers/scena.mjs': "export { a } from '../../src/a.js';",
  'tests/wprost.test.mjs': "import { a } from '../src/a.js';",
  'tests/przezModul.test.mjs': "import { b } from '../src/b.js';",
  'tests/przezPomocnik.test.mjs': "import { a } from './helpers/scena.mjs';",
  'tests/daleko.test.mjs': "import { b } from '../src/c.js';",
  'tests/straznik.test.mjs': "const p = ['src/a.js']; // czyta tekst pliku",
  'tests/inny.test.mjs': "import { d } from '../src/inny/d.js';"
};

test('testyDla: wprost, przez jeden moduł, przez pomocnik testów i po ścieżce w tekście; dłuższy łańcuch osobno', () => {
  const root = mkdtempSync(join(tmpdir(), 'testy-dla-'));
  try {
    for (const [p, t] of Object.entries(PLIKI)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), t); }
    const nazwy = (l) => l.map((t) => t.slice(6, -9)).sort();
    const a = testyDla(new Set(['src/a.js']), { root });
    assert.deepEqual(nazwy(a.blisko), ['przezModul', 'przezPomocnik', 'straznik', 'wprost']);
    assert.deepEqual(nazwy(a.dalej), ['daleko']);
    const folder = rozwinPliki(['src/inny'], root);
    assert.deepEqual([...folder], ['src/inny/d.js']);
    assert.deepEqual(nazwy(testyDla(folder, { root }).blisko), ['inny']);
    assert.deepEqual(nazwy(testyDla(new Set(['tests/inny.test.mjs']), { root }).blisko), ['inny'], 'zmieniony test uruchamia sam siebie');
    assert.throws(() => rozwinPliki(['src/nie-ma.js'], root), /Nie ma takiego pliku/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
