// WYPIEK LĄDU TERRA NOVY: układ (`uklad.mjs`) → erozja i rzeki → `assets/terra-nova/lad-21.bin` (gzip). Ok. 8 minut, bez karty.
//   node scripts/ring-teren/wypiek.mjs
// Po zmianie układu gór i mórz puść to i testy `tests/ringSzeroki*.test.mjs tests/tor21Lad.test.mjs`.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { zbudujMape } from './mapa.mjs';
import { rozpakujMape, spakujMape } from '../../src/game/ringSzeroki/mapa.js';

const t0 = performance.now(), mow = (t) => console.log(((performance.now() - t0) / 1000).toFixed(0).padStart(4) + ' s', t);
const { m } = zbudujMape({ mow });
const surowe = spakujMape(m), k = rozpakujMape(surowe.buffer);
for (let i = 0; i < m.h.length; i++) if (m.h[i] !== k.h[i]) throw new Error('plik nie odtwarza mapy');
const plik = gzipSync(surowe, { level: 9 });
writeFileSync(new URL('../../assets/terra-nova/lad-21.bin', import.meta.url), plik);
mow(`plik ${(plik.length / 1e6).toFixed(1)} MB (${(surowe.length / 1e6).toFixed(1)} MB po rozpakowaniu)`);
