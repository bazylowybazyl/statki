#!/usr/bin/env node
// PODGLĄD MODELU STOCZNI BEZ KARTY: rysuje plik gry na procesorze, w kamerach z `ring-teren-kadry.mjs` (oko i cel w osiach projektu). Widać bryły, poziomy, barwy tworzyw, wypieczone światło i cień Słońca;
// nie ma nieba, okrętu, sprzętu doku ani poświaty.
//   node scripts/stocznia-w-gry/podglad.mjs [kadry=stoczniaStart,stoczniaBasen] [poziom=0] [szer=1280] [katalog=.tmp/stocznia-podglad]
//   … oko=-6.42,6.23,.22 cel=-6.1,6.2,0 [fov=50] [nazwa=wlasny] — własne ujęcie w km projektu (x, b, z)
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { LUZ_CIENIA, czytajStocznie, miejscaStrefy, tekselCienia } from '../../src/3d/ringSzeroki/stocznia/plik.js';
import { KADRY } from '../webgpu/ring-teren-kadry.mjs';
import * as PNG from '../ring-teren/png.mjs';
import { MODEL, REPO } from './wspolne.mjs';

const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.split('='))), W = Number(arg.szer || 1280), H = Math.round(W * 9 / 16), poziom = Number(arg.poziom || 0), kat = path.resolve(REPO, arg.katalog || '.tmp/stocznia-podglad'), D = czytajStocznie(new Uint8Array(gunzipSync(fs.readFileSync(MODEL)))), r = 6721000; fs.mkdirSync(kat, { recursive: true });
const zgiete = ([x, b, z]) => { const X = (x - 41324.7) * 1000, B = b * 1000; return [(r + B) * Math.sin(X / r), (r + B) * Math.cos(X / r) - r, z * 1000]; }, L = D.slonce, odejmij = (a, b) => a.map((v, i) => v - b[i]), il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], jedn = (a) => { const l = Math.sqrt(il(a, a)) || 1; return a.map((v) => v / l); }, X_ = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const KADRY_ = { ...KADRY }, wGniezdzie = (p) => [0, 1, 2].every((k) => p[k] > D.cienG.box[k] && p[k] < D.cienG.box[k + 3]);
/** Ten sam filtr co w materiale gry: szesnaście próbek z wagą sześciennego splajnu i częścią teksela, którą zajmuje zasłona. */
function oswietlone(p) {
  const gn = wGniezdzie(p), C = gn ? D.cienG : D.cien, u = p[0] * L[1] - p[1] * L[0], s = p[0] * L[0] + p[1] * L[1] + (gn ? 3 : 15) + LUZ_CIENIA[poziom], x = (u - C.u[0]) / (C.u[1] - C.u[0]) * C.szer - .5, y = (p[2] - C.z[0]) / (C.z[1] - C.z[0]) * C.wys - .5, i0 = Math.floor(x), j0 = Math.floor(y), waga = (f) => { const g = 1 - f; return [g * g * g / 6, f * f * (f - 2) / 2 + 2 / 3, g * g * (g - 2) / 2 + 2 / 3, f * f * f / 6]; }, wx = waga(x - i0), wy = waga(y - j0); let jasne = 0, czesci = 0;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const t = tekselCienia(C, Math.min(C.szer - 1, Math.max(0, i0 + i - 1)), Math.min(C.wys - 1, Math.max(0, j0 + j - 1))), w = wx[i] * wy[j]; if (t.s <= s) jasne += w; else czesci += w * (1 - t.czesc); } return Math.min(1, jasne + czesci * Math.min(1, 8 * jasne));
}
if (arg.oko) { const p = (s) => s.split(',').map(Number), o = (s) => { const [x, b, z] = p(s); return [x + 41324.7, b, z]; }; arg.kadry = arg.nazwa || 'wlasny'; KADRY_[arg.kadry] = { oko: o(arg.oko), cel: o(arg.cel), fov: Number(arg.fov || 50) }; }
for (const nazwa of (arg.kadry || 'stoczniaStart,stoczniaNadBasenem,stoczniaKosmos,stoczniaBrama').split(',')) {
  const k = KADRY_[nazwa], oko = zgiete(k.oko), f = jedn(odejmij(zgiete(k.cel), oko)), pr = jedn(X_(f, [0, 0, 1])), g = X_(pr, f), sk = H / 2 / Math.tan(k.fov * Math.PI / 360), Z = new Float32Array(W * H), O = new Float32Array(3 * W * H).fill(.004); let n = 0;
  for (const S of D.poziomy[poziom]) {
    const M = miejscaStrefy(S), V = S.V, w = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let t = 0; t < S.I.length; t += 3) {
      const id = [S.I[t], S.I[t + 1], S.I[t + 2]], R3 = id.map((i) => [M[3 * i], M[3 * i + 1], M[3 * i + 2]]), T = D.paleta[V[4 * id[0] + 1] >>> 16 & 255], N = jedn(X_(odejmij(R3[1], R3[0]), odejmij(R3[2], R3[0]))), nl = Math.max(0, il(N, L)), pl = Math.max(0, .5 - N[1] * .5);
      let W3 = id.map((i, k) => { const q = V[4 * i + 3], e = q ? 2 ** ((q >>> 24) - 128) / 255 : 0, v = (V[4 * i + 1] >>> 24) / 230, d = odejmij(R3[k], oko); return [il(d, pr), il(d, g), il(d, f), ...R3[k], (q & 255) * e + v * pl * .30, (q >>> 8 & 255) * e + v * pl * .36, (q >>> 16 & 255) * e + v * pl * .46]; });
      if (W3.every((q) => q[2] < 2)) continue; if (W3.some((q) => q[2] < 2)) { const Wy = []; for (let q = 0; q < 3; q++) { const a = W3[q], b = W3[(q + 1) % 3]; if (a[2] >= 2) Wy.push(a); if ((a[2] >= 2) !== (b[2] >= 2)) { const s = (2 - a[2]) / (b[2] - a[2]); Wy.push(a.map((v, i) => v + (b[i] - v) * s)); } } W3 = Wy; }
      for (let q = 1; q + 1 < W3.length; q++) trojkat([W3[0], W3[q], W3[q + 1]]);
      function trojkat(G) {
        G.forEach((v, q) => { w[q][0] = W / 2 + v[0] / v[2] * sk; w[q][1] = H / 2 - v[1] / v[2] * sk; w[q][2] = 1 / v[2]; }); const P = G.map((v) => v.slice(3, 6)), sw = G.map((v) => v.slice(6));
        const [a, b, c] = w, po = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (po >= -1e-4) return; const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - .5)), x1 = Math.min(W - 1, Math.floor(Math.max(a[0], b[0], c[0]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - .5)), y1 = Math.min(H - 1, Math.floor(Math.max(a[1], b[1], c[1]) - .5)); if (x0 > x1 || y0 > y1) return; n++;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = ((x + .5 - a[0]) * (c[1] - a[1]) - (y + .5 - a[1]) * (c[0] - a[0])) / po, v = ((b[0] - a[0]) * (y + .5 - a[1]) - (b[1] - a[1]) * (x + .5 - a[0])) / po; if (u < 0 || v < 0 || u + v > 1) continue; const o = 1 - u - v, iz = o * a[2] + u * b[2] + v * c[2], i = y * W + x; if (iz <= Z[i]) continue; Z[i] = iz;
        if (T.e && T.r !== 5) { for (let q = 0; q < 3; q++) O[3 * i + q] = T.e[q]; continue; } let sl = 0; if (nl > 0) { const p = [0, 1, 2].map((q) => (o * a[2] * P[0][q] + u * b[2] * P[1][q] + v * c[2] * P[2][q]) / iz); sl = nl * oswietlone(p); } for (let q = 0; q < 3; q++) O[3 * i + q] = T.b[q] * ((o * a[2] * sw[0][q] + u * b[2] * sw[1][q] + v * c[2] * sw[2][q]) / iz + .01 + sl * [1.62, 1.55, 1.42][q]) + (T.r === 5 ? T.e[q] : 0);
      }
      }
    }
  }
  const px = new Uint8Array(3 * W * H); for (let i = 0; i < px.length; i++) { const x = O[i] * .9; px[i] = 255 * Math.min(1, Math.max(0, (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14))) ** (1 / 2.2); } const plik = path.join(kat, `${nazwa}-${poziom}.png`); PNG.zapiszPng(plik, px, W, H); console.log(nazwa, 'trójkątów w kadrze', n, plik);
}
