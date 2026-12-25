// Całości planu miasta, których granica Palma Nova nie tnie (okrągłe osiedla i pałace przy bulwarze): `node scripts/miasto-b-osiedla.mjs`
// → assets/terra-nova/miasto-b/osiedla.json. Uruchom po zmianie planera Terra Novy (`terra-nova-orbita.mjs`). Planer nie wydaje listy
// osiedli, więc czytamy ją z jego własnej kopii w pamięci: tuż przy zapisie środka forum dopisujemy środek i półosie obrysu.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import katalog from '../src/3d/haloRing/terraNova/katalog.json' with { type: 'json' };
import { PLAN_TN } from '../src/game/ringStocznia/dzielnice21.js';

const { L, W } = PLAN_TN, KAT = new URL('../src/3d/haloRing/terraNova/', import.meta.url), WZOR = '          centra.push({';
const zrodlo = readFileSync(new URL('plan.js', KAT), 'utf8').replace(/\r\n/g, '\n');
if (zrodlo.split(WZOR).length !== 2) throw new Error('plan.js: zmienił się zapis środków osiedli');
const kopia = zrodlo.replace(WZOR, '          globalThis.__osiedla.push([sr.s, sr.t, d / 2, h / 2]);\n' + WZOR)
  .replace(/from '(\.[^']+)'/g, (_, p) => `from '${new URL(p, KAT).href}'`);
const kat = mkdtempSync(join(process.env.TEMP ?? '/tmp', 'osiedla-')), plik = join(kat, 'plan.mjs');
writeFileSync(plik, kopia);
globalThis.__osiedla = [];
try {
  const { planTerraNova } = await import(pathToFileURL(plik).href);
  const sektory = [{ name: 'AURELIA', centerAngle: 0, startAngle: 0, span: 0, type: 'city' }, { type: 'landscape' }, { type: 'port' }, { type: 'agora' }];
  planTerraNova({ L, W, sektory, katalog, teren: () => 6, wolne: (s, t, r) => t >= r && t <= W - r, emituj() {} });
} finally { rmSync(kat, { recursive: true }); }
const osiedla = globalThis.__osiedla.map(([s, t, a, b]) => [s - L * Math.floor(s / L), t, a, b].map((v) => Math.round(v * 10) / 10)).sort((p, q) => p[0] - q[0]);
// Pałace (modele 270–272, 1800 × 960 m) stoją już w gotowym planie, nagłówek jak w `daneDzielnic21.js`.
const b = readFileSync(new URL('../assets/terra-nova/miasto-21.bin', import.meta.url)), p = b[0] === 0x1f ? gunzipSync(b) : b, n = p.readUInt32LE(12), domy = new Float32Array(p.buffer.slice(p.byteOffset + 32, p.byteOffset + 32 + n * 32)), palace = [];
for (let j = 0; j < domy.length; j += 8) if (domy[j + 3] >= 270 && domy[j + 3] < 280) palace.push([domy[j], domy[j + 1], domy[j + 4] / 2, domy[j + 5] / 2, domy[j + 3] - 270, domy[j + 2]].map((v) => Math.round(v * 1000) / 1000));
writeFileSync(new URL('../assets/terra-nova/miasto-b/osiedla.json', import.meta.url), JSON.stringify({ opis: 'środek (s, t) w planie miasta i półosie [m]: osiedle jako elipsa, pałac jako prostokąt; pałac ma jeszcze numer modelu (Arkadia 0–2) i obrót [rad]', okres: L, osiedla, palace }) + '\n');
console.log(osiedla.length, 'osiedli', JSON.stringify(osiedla), palace.length, 'pałaców', JSON.stringify(palace));
