// ŹRÓDŁO WELONU · miasto do rendera w Blenderze: bryły zestawu w planie (x, g, h) i grunt z rastra. Bez karty.
//   node scripts/blender/tor21/miasto-b/welon/kontekst.mjs [katalog]      → <katalog>/miasto.bin i miasto.json (domyślnie .tmp/welon/dane)
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { KATALOG, KORZEN, plikiZKatalogu, ukladTestowy } from '../../../../miastoB-scena.mjs';
import { STRIDE } from '../../../../../src/3d/miastoB/zestawPliki.js';
import { ustawEgzemplarze } from '../../../../../src/3d/miastoB/zestawListy.js';

const wy = process.argv[2] ?? join(KORZEN, '.tmp/welon/dane'), U = ukladTestowy(5675000), Z = await plikiZKatalogu(KATALOG), E = ustawEgzemplarze(Z.modele, Z.miejsca, U);
const slowa = new Uint16Array(Z.wierzcholki.buffer, Z.wierzcholki.byteOffset, Z.wierzcholki.byteLength / 2), bajty = Z.wierzcholki, P = [], C = [], I = []; let n = 0; const w = {};
for (let i = 0; i < E.n; i++) {
  const m = Z.modele[E.model[i]], D = E.dane, o = i * 16, r = m.r * Math.max(D[o + 8], D[o + 9], D[o + 10]); if (r < 45 || /^(polka|welon)/.test(m.id)) continue;
  const q = m.poziomy[r > 700 ? 0 : r > 150 ? 1 : 2], b = q.pudlo, s = [0, 1, 2].map((k) => (b[k + 3] - b[k]) / 65535), [qx, qy, qz, qw] = [4, 5, 6, 7].map((k) => D[o + k]);
  for (let v = q.baza; v < q.baza + q.wierzcholki; v++) {
    const a = v * STRIDE / 2, x = (slowa[a] * s[0] + b[0]) * D[o + 8], y = (slowa[a + 1] * s[1] + b[1]) * D[o + 9], z = (slowa[a + 2] * s[2] + b[2]) * D[o + 10], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    U.zRamy(x + qw * tx + qy * tz - qz * ty + D[o], y + qw * ty + qz * tx - qx * tz + D[o + 1], z + qw * tz + qx * ty - qy * tx + D[o + 2], w); P.push(w.x, w.g, w.h); const c = v * STRIDE + 8; C.push(bajty[c], bajty[c + 1], bajty[c + 2], bajty[c + 3]);
  }
  for (let k = q.od; k < q.od + q.ile; k++) I.push(Z.indeksy[k] + n); n += q.wierzcholki;
}
const G = [], K = 60, x0 = -900, g0 = 0, nx = Math.floor(38600 / K) + 1, ng = Math.floor(11300 / K) + 1; for (let j = 0; j < ng; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * K, g = g0 + j * K, lustro = U.woda.poziom(x, g); G.push(U.grunt(x, g), lustro ?? -9999); }
mkdirSync(wy, { recursive: true }); const cz = [Float32Array.from(P), Uint8Array.from(C), Uint32Array.from(I), Float32Array.from(G)];
writeFileSync(join(wy, 'miasto.bin'), Buffer.concat(cz.map((q) => Buffer.from(q.buffer)))); writeFileSync(join(wy, 'miasto.json'), JSON.stringify({ wierzcholki: n, indeksy: I.length, grunt: { krok: K, x0, g0, nx, ng } })); console.log(n, 'wierzchołków', I.length / 3, 'trójkątów');
