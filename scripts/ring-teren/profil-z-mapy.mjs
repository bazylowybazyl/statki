// Sam profil toru z gotowej mapy (sekunda zamiast całego wypieku): po zmianie zasad w `profil-toru.mjs`. Mapa jest zaokrąglona, więc portale gór zostają z poprzedniego zapisu.
//   node scripts/ring-teren/profil-z-mapy.mjs
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { KROK_H, ZERO_H, rozpakujMape } from '../../src/game/ringSzeroki/mapa.js';
import { PROFIL } from '../../src/game/tor21/profilGlownego.js';
import { zapiszProfil } from './profil-toru.mjs';

const b = gunzipSync(readFileSync(new URL('../../assets/terra-nova/lad-21.bin', import.meta.url))), m = rozpakujMape(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), n = m.nx * m.ny;
const z = new Float32Array(n), poziom = new Float32Array(n).fill(NaN);
for (let i = 0; i < n; i++) { z[i] = m.h[i] * KROK_H + ZERO_H; const l = m.poziomy[m.bajt[i] & 15]; if (m.bajt[i] >> 4 === 15 && l > z[i]) z[i] = poziom[i] = l; }
zapiszProfil({ nx: m.nx, ny: m.ny, z, poziom, krok: 2 * Math.PI * 6721000 / m.nx }, console.log, PROFIL.tunele.flatMap((t) => t.slice(0, 2)));
