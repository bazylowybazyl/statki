// WIELKA KOLEJKA · obraz modelu bez Blendera: node podglad.mjs <surowe.bin> <wynik.png> '{"oko":[…],"cel":[…],"fov":40,"w":1280,"h":720,"noc":0}'
// Surowe siatki zapisuje `model.py`: float32 poz (3), nor (3), kol (4), par (2) na narożnik. Osie modelu: x przód, y bok, z góra.
import { readFileSync } from 'node:fs';
import { Plotno, kamera, zapiszPng } from './plotno.mjs';
import { oswietl } from './swiatlo.mjs';

const [, , plik, wynik, opcje = '{}'] = process.argv, O = { oko: [60, 60, 40], cel: [0, 0, 0], fov: 40, w: 1280, h: 720, noc: 0, ss: 2, ...JSON.parse(opcje) };
const b = readFileSync(plik), D = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4), n = D.length / 12, cam = kamera(O), A = 9, V = new Float64Array(n * (3 + A));
for (let i = 0; i < n; i++) { const o = i * (3 + A), q = i * 12; V[o] = D[q] - O.oko[0]; V[o + 1] = D[q + 1] - O.oko[1]; V[o + 2] = D[q + 2] - O.oko[2]; for (let k = 0; k < 9; k++) V[o + 3 + k] = D[q + 3 + k]; }
const P = new Plotno(O.w, O.h, O.ss); P.tlo((x, y, o) => { const t = y / O.h; o[0] = O.noc ? .004 : .05 + .05 * t; o[1] = O.noc ? .008 : .10 + .14 * t; o[2] = O.noc ? .016 : .16 + .16 * t; });
const S = oswietl({ noc: O.noc });
P.trojkaty(cam, V, A, n / 3, (px, wy) => { const a = px.a; px.my = px.y + O.oko[1]; if (O.tyl && a[0] * px.x + a[1] * px.y + a[2] * px.z > 0) { wy[0] = 2; wy[1] = 0; wy[2] = 2; return; } S(px, a[0], a[1], a[2], a[3], a[4], a[5], a[6], 1, a[7], a[8], wy); }, { odTylu: !!O.tyl });
zapiszPng(wynik, P.obraz(), O.w, O.h); console.log(wynik, n / 3);
