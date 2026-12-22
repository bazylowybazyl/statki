// Latarnie planu ringu 21: liczba, zapełnienie siatki i stosunek „światło latarni na fasadzie ÷ kanał B planu”
// (`POSWIATA_ULICY` w `src/3d/ringStocznia/materialMetropolii.js`). Bez GPU, kilka sekund.   node scripts/ring21-latarnie.mjs
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { PLAN_TN as P } from '../src/game/ringStocznia/dzielnice21.js';
import { planSwiatel21, planUlic21 } from '../src/game/ringStocznia/ruchUlic21.js';
import { SIATKA_LAMP, lampyPlanu21, swiatloLatarniCpu } from '../src/game/ringStocznia/lampyUlic21.js';

let b = readFileSync(new URL('../assets/terra-nova/miasto-21.bin', import.meta.url));
if (b[0] === 0x1f) b = gunzipSync(b);
b = new Uint8Array(b);
const [, X, Y, n, k] = new Uint32Array(b.buffer, 0, 8);
const domy = new Float32Array(b.buffer, 32, n * 8), drogi = new Float32Array(b.buffer, 32 + n * 32, k * 12), mapa = b.subarray(32 + n * 32 + k * 48);
const ciagi = [];
for (let pas = 0; pas < 8; pas++) {
  const km = [], odcinki = []; let dl = 0;
  for (let j = 0; j < drogi.length; j += 12) if (drogi[j + 9] === pas) { km.push(dl); odcinki.push(j); dl += Math.hypot(drogi[j + 3] - drogi[j], drogi[j + 4] - drogi[j + 1]); }
  km.push(dl); ciagi.push({ km, odcinki, dl });
}
const S = lampyPlanu21(drogi, planSwiatel21(drogi, ciagi, planUlic21(drogi)).wygas);
console.log(`latarnie ${S.n}, wpisy ${S.razem}, najwięcej w komórce ${S.maks}, średnio ${(S.razem / (SIATKA_LAMP.nx * SIATKA_LAMP.ny)).toFixed(2)}, pamięć ${((S.lampy.byteLength + S.indeks.byteLength) / 1e6).toFixed(2)} MB`);
let suma = 0, wagi = 0, probek = 0, swieci = 0;
for (let i = 0; i < n; i += 7) {
  const s = domy[8 * i], t = domy[8 * i + 1], kat = domy[8 * i + 2], a = domy[8 * i + 4], g = domy[8 * i + 5];
  if (t < 0 || t >= P.W) continue;
  // średnia kanału B jak poziom 3 mipmap: kwadrat 8 × 8 tekseli pod domem
  const x0 = Math.floor(s / P.L * X / 8) * 8, y0 = Math.min(Y - 8, Math.floor(t / P.W * Y / 8) * 8);
  let B = 0;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) B += mapa[((y0 + y) * X + ((x0 + x) % X + X) % X) * 4 + 2];
  B /= 64 * 255;
  for (const [ns, nt, r] of [[Math.cos(kat), Math.sin(kat), a], [-Math.cos(kat), -Math.sin(kat), a], [Math.sin(kat), -Math.cos(kat), g], [-Math.sin(kat), Math.cos(kat), g]])
    for (const h of [3, 9, 15]) {
      const E = swiatloLatarniCpu(S, s + ns * r * .5, t + nt * r * .5, h, ns, nt, 0);
      suma += E; wagi += B * Math.exp(-h / 13); probek++; if (E > .02) swieci++;
    }
}
console.log(`fasady: średnie natężenie ${(suma / probek).toFixed(4)}, oświetlonych próbek ${(100 * swieci / probek).toFixed(1)}%, POSWIATA_ULICY = ${(suma / wagi).toFixed(3)}`);
