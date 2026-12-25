// Przeloty przez pole kolizji ringu: obrys okrętu (pudło z manifestu toru) próbkowany co kilkadziesiąt metrów i prowadzony po drodze.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';

const TN = new URL('../../assets/terra-nova/', import.meta.url);
export const plikPola21 = (n) => new Uint8Array(gunzipSync(fs.readFileSync(new URL('bryly21/' + n, TN))));
export const STATKI21 = JSON.parse(fs.readFileSync(new URL('tor21/tor21.json', TN), 'utf8')).statki;
/** Punkty powierzchni pudła { lo, hi } co najwyżej `co` metrów: [x wzdłuż, y w lewo (kosmos przy locie z drogą), z] × n. Dziób i rufa zwężone jak w kadłubach. */
export function obrys({ lo, hi }, co = 60) {
  const w = [], n = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - lo[k]) / co)));
  for (let i = 0; i <= n[0]; i++) for (let j = 0; j <= n[1]; j++) for (let k = 0; k <= n[2]; k++) { if (i && j && k && i < n[0] && j < n[1] && k < n[2]) continue; const f = i / n[0], zw = f > .85 ? 1 - .5 * (f - .85) / .15 : f < .08 ? .85 : 1; w.push(lo[0] + (hi[0] - lo[0]) * f, (lo[1] + (hi[1] - lo[1]) * j / n[1]) * zw, lo[2] + (hi[2] - lo[2]) * k / n[2]); }
  return Float64Array.from(w);
}
/** Najmniejszy odstęp obrysu w pozie { s, bok, z, skos (kurs względem lotu, dodatni ku kosmosowi), kat (pochylenie) }. */
export function odstepObrysu(pole, P, { s, bok, z, skos = 0, kat = 0 }, wy = null) {
  const c = Math.cos(skos), n = Math.sin(skos), ck = Math.cos(kat), sk = Math.sin(kat); let naj = 1e9;
  for (let i = 0; i < P.length; i += 3) { const x = P[i] * ck - P[i + 2] * sk, h = P[i] * sk + P[i + 2] * ck, d = pole.odstep(s + x * c - P[i + 1] * n, bok + x * n + P[i + 1] * c, z + h, null); if (d < naj) { naj = d; if (wy) wy.gdzie = [s + x * c - P[i + 1] * n, bok + x * n + P[i + 1] * c, z + h].map(Math.round); } }
  return naj;
}
