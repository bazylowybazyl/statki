// Nagrania zderzeń z RallyBench („Trollvei 84” by @matthewabides, https://github.com/matthewthedude/rallybench) → `public/sounds/zderzenia/`.
// Strumień Opus przechodzi bez ponownej kompresji. Tabela to miejsca nagrań w próbkach 48 kHz, liczonych od kliknięcia na początku pliku.
//   node scripts/dzwieki-rallybench.mjs <folder rallybench>            zapis
//   node scripts/dzwieki-rallybench.mjs <folder rallybench> --pomiar   same poziomy (potrzebny ffmpeg)
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { zmierzPoziom } from '../src/audio/dzwiekiLogika.js';
import { potnijNagrania } from '../src/audio/nagraniaZderzen.js';

const [folder, ...opcje] = process.argv.slice(2);
if (!folder) { console.error('podaj folder rallybench'); process.exit(1); }
const b = readFileSync(join(folder, 'public/assets/audio/crash.pack'));
if (b.toString('latin1', 0, 4) !== 'VPK1') throw new Error('to nie jest crash.pack');
const n = b.readUInt32LE(4), h = JSON.parse(b.toString('utf8', 8, 8 + n)), a = h.arrays.ogg;
if (a.codec !== 'raw') throw new Error('nieznany zapis: ' + a.codec);
const ogg = b.subarray(8 + n + a.offset, 8 + n + a.offset + a.bytes), tabela = { znak: h.meta.mark, nagrania: h.meta.at };
const cel = new URL('../public/sounds/zderzenia/', import.meta.url);

if (opcje.includes('--pomiar')) {
  const w = spawnSync('ffmpeg', ['-v', 'error', '-i', '-', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-'], { input: ogg, maxBuffer: 1 << 28 });
  if (w.status !== 0) throw new Error(String(w.stderr || w.error));
  const x = new Float32Array(w.stdout.buffer, w.stdout.byteOffset, w.stdout.length / 4), P = potnijNagrania(x, tabela);
  for (const [id, L] of Object.entries(P)) { const q = L.map((d) => zmierzPoziom([d], 48000)); console.log(id.padEnd(20), 'RMS', q.map((p) => p.rmsDb.toFixed(1).padStart(6)).join(' '), ' szczyt', Math.max(...q.map((p) => p.szczytDb)).toFixed(1)); }
} else {
  writeFileSync(new URL('nagrania.ogg', cel), ogg);
  writeFileSync(new URL('nagrania.json', cel), JSON.stringify(tabela) + '\n');
  console.log('zapisane', ogg.length, 'B,', Object.keys(tabela.nagrania).length, 'dźwięków');
}
