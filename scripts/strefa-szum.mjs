// KAFLE SZUMU CHMUR STREFY DO PLIKÓW (reguła `strefa-obraz`): `src/3d/sector/zoneCloudNoise.js` (czysty JS, bez GPU)
// → `public/assets/strefa/chmury-a.png`, `chmury-b.png` (PNG bezstratny, RGB dane liniowe). Gra wczytuje pliki; ten sam
// wzór liczy sama tylko jako zapas. Strażnik `tests/zoneView.test.mjs` porównuje pliki z kodem bajt w bajt.
//
//   node scripts/strefa-szum.mjs [--out .tmp/strefa-szum]     (bez --out: public/assets/strefa)
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCloudNoise, CLOUD_NOISE } from '../src/3d/sector/zoneCloudNoise.js';
import { writePng } from './webgpu/png.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const i = process.argv.indexOf('--out');
const dir = resolve(repo, i > 0 ? process.argv[i + 1] : 'public/assets/strefa');
mkdirSync(dir, { recursive: true });
const t0 = performance.now();
const N = buildCloudNoise();
console.log(`szum ${N.size}×${N.size}: ${Math.round(performance.now() - t0)} ms, gradient przycięty w ${(N.stats.clipped * 100).toFixed(3)}% tekseli`);
writePng(join(dir, CLOUD_NOISE.files[0]), { width: N.size, height: N.size, data: N.a });
writePng(join(dir, CLOUD_NOISE.files[1]), { width: N.size, height: N.size, data: N.b });
// stempel: pola wypieku obrazów tła zostają (pliki tła zależą tylko od ziarna sektora, nie od jego wersji), część `szum`
// i wersja sektora z kodu — po zmianie nastaw wypieku tła i tak trzeba `scripts/webgpu/strefa-wypiek.mjs --zapisz 1`
const { zoneBakeStamp } = await import('../src/3d/sector/zoneBakeStamp.js');
const { SECTOR_SEED } = await import('../src/data/starSystems.js');
const { SECTOR_VERSION } = await import('../src/game/sector/index.js');
const code = zoneBakeStamp(SECTOR_SEED, SECTOR_VERSION);
const sp = join(dir, 'stempel.json');
const old = existsSync(sp) ? JSON.parse(readFileSync(sp, 'utf8')) : {};
if (old.hash !== undefined && old.hash !== code.hash) console.log('UWAGA: hasz nastaw wypieku tła w pliku inny niż w kodzie — obrazy tła do wypieku od nowa');
writeFileSync(sp, JSON.stringify({ ...old, sectorSeed: code.sectorSeed, sectorVersion: code.sectorVersion, szum: code.szum }, null, 2) + '\n');
console.log('stempel', JSON.stringify(code.szum), 'wersja sektora', code.sectorVersion);
console.log('katalog', dir);
