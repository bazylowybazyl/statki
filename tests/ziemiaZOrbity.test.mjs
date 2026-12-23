// Grunt Ziemi w barwach globu (`src/3d/ziemiaLot/gruntZOrbity.js`): shader mieści się w limitach karty, a pozostałe planety go nie dostają.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const korzen = new URL('../', import.meta.url), czytaj = p => readFileSync(new URL(p, korzen));

test('Grunt Ziemi czyta mapę w pikselu i zostaje pod limitem 16 samplerów', () => {
  const out = mkdtempSync(join(tmpdir(), 'ziemia-orbita-'));
  try {
    execFileSync(process.execPath, ['--no-warnings', 'scripts/webgpu/wgsl-planety.mjs', '--tryby', 'ziemia,mars', '--grunt', '1', '--out', out], { cwd: korzen });
    const ziemia = JSON.parse(readFileSync(join(out, 'ziemia.json'), 'utf8')).shadery, plik = n => readFileSync(join(out, n), 'utf8');
    const [f] = Object.keys(ziemia).filter(n => n.endsWith('.f'));
    // W grze miasto, wykopy i fale dokładają trzy samplery. Ponad 16 grunt się nie buduje i poniżej 245 km jest czarno,
    // a demo tego nie pokazuje, bo nie ma wykopów ani fal.
    assert.ok(ziemia[f].samplery + 3 <= 15, `samplery ${ziemia[f].samplery}`);
    assert.match(plik(`ziemia/${f}.wgsl`), /vPowietrzeOrbity/);
    assert.doesNotMatch(plik(`ziemia/${f}.wgsl`), /\b(NaN|Infinity|undefined)\b/);
    for (const n of Object.keys(JSON.parse(readFileSync(join(out, 'mars.json'), 'utf8')).shadery)) assert.doesNotMatch(plik(`mars/${n}.wgsl`), /vPowietrzeOrbity/);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test('Maski dróg i odkrywek mają rozmiar z opisu i nie są puste', () => {
  const d = gunzipSync(czytaj('public/assets/planety/solar/earth/earth_lot_maski.bin'));
  assert.equal(d.length, 4096 * 2048 * 4);
  let drogi = 0, kola = 0, pasy = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] !== 255 || d[i + 1] !== 255) drogi++;
    if (d[i + 2]) kola++;
    if (d[i + 3] !== 128) pasy++;
  }
  assert.ok(drogi > 40000 && drogi < 200000, `drogi ${drogi}`);
  assert.ok(kola > 1000 && pasy > 5000, `${kola} ${pasy}`);
});
