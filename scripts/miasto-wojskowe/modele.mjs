// MODELE MIASTA DLA BLENDERA: budynki tn2 i w stylu Terra Novy, wieże i terminal z Palma Novy, okręty, frachtowiec. Jeden wspólny układ pól, żeby scena miała
// jeden materiał: barwa, własne światło (nocą), okna z kratki, szyba.
//   node scripts/miasto-wojskowe/modele.mjs [nazwa,nazwa]      → .tmp/miasto-wojskowe/dane/modele/<nazwa>.<poziom>.bin i .json
// Pola: P f32×3 [m, +Z góra], N f32×3, C f32×4 (barwa liniowa, chropowatość), E f32×3 (światło), U f32×2, I u32×3, S u8 na trójkąt (0 zwykła, 1 szyba, 2 okna z kratki UV, 3 okna z miejsca).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODELE } from '../../src/game/ringSzeroki/miastoKwartal.js';
import { mocKodu } from '../miastoB-gry.mjs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
await MeshoptDecoder.ready;

const TU = dirname(fileURLToPath(import.meta.url)), KOPIA = resolve(TU, '../..'), GRA = resolve(KOPIA, '../..'), WY = join(GRA, '.tmp/miasto-wojskowe/dane/modele'), BUD = join(GRA, 'dema/budynki-miasta'), ST = join(GRA, '.tmp/stocznia-wojskowa/dane'); mkdirSync(WY, { recursive: true });
const TYPY = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }, BAJT = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, ILE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, MAKS = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const hasz = (a, b = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

function glb(plik) {
  const b = readFileSync(plik), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString('utf8')), bin = b.subarray(28 + n);
  const widoki = (j.bufferViews ?? []).map((v) => { const e = v.extensions?.EXT_meshopt_compression ?? v.extensions?.KHR_meshopt_compression; if (!e) return { d: bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), krok: v.byteStride }; const d = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(d, e.count, e.byteStride, new Uint8Array(bin.buffer, bin.byteOffset + (e.byteOffset ?? 0), e.byteLength), e.mode, e.filter); return { d, krok: e.byteStride }; });
  const pole = (nr) => { const a = j.accessors[nr], v = widoki[a.bufferView], ile = ILE[a.type], krok = v.krok || ile * BAJT[a.componentType], wy = new Float64Array(a.count * ile), dv = new DataView(v.d.buffer, v.d.byteOffset), f = TYPY[a.componentType], dz = a.normalized ? MAKS[a.componentType] : 1; for (let i = 0; i < a.count; i++) for (let k = 0; k < ile; k++) wy[i * ile + k] = dv[f]((a.byteOffset ?? 0) + i * krok + k * BAJT[a.componentType], true) / dz; return wy; };
  return { j, pole };
}
const nowy = () => ({ P: [], N: [], C: [], E: [], U: [], I: [], S: [] });
function zapisz(nazwa, poziom, m, info = {}) {
  const f = (a) => Buffer.from(Float32Array.from(a).buffer), cz = [f(m.P), f(m.N), f(m.C), f(m.E), f(m.U), Buffer.from(Uint32Array.from(m.I).buffer), Buffer.from(Uint8Array.from(m.S))], n = m.P.length / 3, t = m.I.length / 3;
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < m.P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], m.P[i]); hi[i % 3] = Math.max(hi[i % 3], m.P[i]); }
  writeFileSync(join(WY, `${nazwa}.${poziom}.bin`), Buffer.concat(cz)); writeFileSync(join(WY, `${nazwa}.${poziom}.json`), JSON.stringify({ n, t, lo, hi, ...info })); console.log(nazwa.padEnd(24), poziom, String(t).padStart(7), 'tr', hi.map((x, i) => Math.round(x - lo[i])).join('×'));
}

/** Budynki tn2: rola wierzchołka mówi, co to za powierzchnia (uproszczone jak w `galerie-miasta/podglad.py`). */
function tn2(nazwa) {
  const { j, pole } = glb(join(BUD, 'tn2', nazwa + '.glb'));
  j.nodes.forEach((w) => {
    if (w.mesh === undefined) return; const p = j.meshes[w.mesh].primitives[0], a = p.attributes, X = pole(a.POSITION), N = pole(a.NORMAL), K = pole(a.COLOR_0), R = pole(a._ROLA), Q = pole(a._PAR), I = p.indices !== undefined ? pole(p.indices) : Float64Array.from({ length: X.length / 3 }, (_, i) => i), m = nowy(), n = X.length / 3;
    const szyba = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      m.P.push(X[i * 3], -X[i * 3 + 2], X[i * 3 + 1]); m.N.push(N[i * 3], -N[i * 3 + 2], N[i * 3 + 1]); m.U.push(0, 0);
      const r = Math.round(R[i * 2]) % 32, id = R[i * 2 + 1], px = Q[i * 3], py = Q[i * 3 + 1], lh = hasz(id + .5), b = [K[i * 4] * 2, K[i * 4 + 1] * 2, K[i * 4 + 2] * 2]; let k = b, e = [0, 0, 0], sz = .5;
      const sw = (c, q) => { e = c.map((v) => v * q); };
      if (r === 11) sw(b[0] > b[1] * 1.7 && b[2] > b[1] * 1.2 ? [.55, .43, .29] : b, Math.max(0, px) * 3.2); else if (r === 22) sw([1, .62, .34], .62); else if (r === 16 || r === 17) sw([1, .70, .42], .5); else if (r === 4) sw([1, .78, .52], hasz(Math.floor(X[i * 3 + 1] / 9), nazwa.length + nazwa.charCodeAt(6) + nazwa.charCodeAt(nazwa.length - 1)) > .62 && lh > .2 ? .42 : 0); else if (r === 23) sw([1, .78, .52], hasz(Math.floor(X[i * 3 + 1] / 9), nazwa.charCodeAt(5)) > .5 ? .5 : .03); else if (r === 13) sw([1, .8, .52], .5); else if (r === 3) sw([1, .66, .26], .8); else if (r >= 18 && r <= 21) sw([1, .70, .36], .9);
      if (r === 4 || r === 5 || r === 22 || r === 23 || r === 16) { k = [.03, .09, .10]; sz = .12; } else if (r === 3) { k = [.70, .44, .11]; sz = .35; } else if (r === 10) { k = [.03, .045, .10]; sz = .15; }
      m.C.push(...k, sz); m.E.push(...e); szyba[i] = r === 31 || (r === 14 && px * py > 16) ? 1 : 0;
    }
    for (let t = 0; t < I.length; t += 3) { m.I.push(I[t], I[t + 1], I[t + 2]); m.S.push(szyba[I[t]]); }
    zapisz(nazwa, w.name.endsWith('0') ? 0 : 1, m, { front: -Math.PI / 2 });
  });
}
/** Budynki „terra”: barwa z tabeli materiałów, okna z kratki 3,4 × 4 m w UV. */
function terra(nazwa) {
  const { j, pole } = glb(join(BUD, 'modele', nazwa + '.glb')), q = JSON.parse(readFileSync(join(BUD, 'modele', nazwa + '.json'), 'utf8')), M = Object.fromEntries(q.materialy.map((m) => [m.id, m])), L = Object.fromEntries(q.swiatla.map((s) => [s.id, s.barwa])), m = nowy();
  for (const w of j.nodes) {
    if (w.mesh === undefined) continue; const T = w.translation ?? [0, 0, 0];
    for (const p of j.meshes[w.mesh].primitives) {
      const a = p.attributes, X = pole(a.POSITION), N = pole(a.NORMAL), K = pole(a.COLOR_0), V = pole(a.TEXCOORD_0), I = pole(p.indices), od = m.P.length / 3, rod = [];
      for (let i = 0; i < X.length / 3; i++) {
        m.P.push(X[i * 3] + T[0], -(X[i * 3 + 2] + T[2]), X[i * 3 + 1] + T[1]); m.N.push(N[i * 3], -N[i * 3 + 2], N[i * 3 + 1]); m.U.push(V[i * 2], V[i * 2 + 1]);
        const mt = M[Math.round(K[i * 4 + 1] * 15)] ?? M[0], s = Math.round(K[i * 4 + 2] * 8), ton = .72 + .56 * K[i * 4]; m.C.push(...mt.barwa.map((v) => Math.min(.85, v * ton)), mt.szorstkosc);
        const c = L[s] ?? [1, 1, 1], moc = s === 0 || s === 1 ? 0 : s === 4 ? 1.4 : s === 2 || s === 3 ? 2.2 : 1.1; m.E.push(...(s === 5 ? [1, .78, .46] : c).map((v) => v * moc)); rod.push(s === 1 ? 2 : 0);
      }
      for (let t = 0; t < I.length; t += 3) { m.I.push(od + I[t], od + I[t + 1], od + I[t + 2]); m.S.push(rod[I[t]]); }
    }
  }
  zapisz(nazwa, 0, m, { front: 0 });
}
/** Zestaw Palma Novy: 16 bajtów na wierzchołek (`scripts/miastoB-gry.mjs`), światło lamp już wypieczone. */
let PALMA = null;
function palma(nazwa) {
  PALMA ??= { opis: JSON.parse(readFileSync(join(KOPIA, 'assets/terra-nova/miasto-b/miasto-b.json'), 'utf8')), bin: readFileSync(join(KOPIA, 'assets/terra-nova/miasto-b/budynki.bin')) }; const o = PALMA.opis.modele[nazwa];
  o.poziomy.forEach((g, nr) => {
    const [av, bv, nv] = g.v, [ai, bi, ni] = g.i, v = new Uint8Array(nv * 16), I = new Uint8Array(ni * 4); MeshoptDecoder.decodeVertexBuffer(v, nv, 16, new Uint8Array(PALMA.bin.subarray(av, av + bv))); MeshoptDecoder.decodeIndexBuffer(I, ni, 4, new Uint8Array(PALMA.bin.subarray(ai, ai + bi)));
    const d = new DataView(v.buffer), T = new Uint32Array(I.buffer), m = nowy(), pu = g.pudlo, rod = new Uint8Array(nv);
    for (let i = 0; i < nv; i++) {
      const o8 = i * 16, x = [0, 1, 2].map((k) => pu[k] + d.getUint16(o8 + k * 2, true) / 65535 * (pu[k + 3] - pu[k])), oc = d.getUint16(o8 + 6, true); let u = (oc >> 8) / 127.5 - 1, w = (oc & 255) / 127.5 - 1; const z = 1 - Math.abs(u) - Math.abs(w); if (z < 0) { const a = (1 - Math.abs(w)) * (u < 0 ? -1 : 1), b = (1 - Math.abs(u)) * (w < 0 ? -1 : 1); u = a; w = b; } const l = Math.hypot(u, w, z) || 1;
      const c = [0, 1, 2].map((k) => (v[o8 + 8 + k] / 255) ** 2), kod = v[o8 + 11] / 255, moc = mocKodu(kod), lu = [0, 1, 2].map((k) => (v[o8 + 13 + k] / 255) ** 2 * 4); rod[i] = Math.abs(kod - .35) < .03 ? 3 : 0;
      m.P.push(...x); m.N.push(u / l, w / l, z / l); m.U.push(0, 0); m.C.push(...(moc ? [.05, .05, .05] : c), Math.abs(kod - .17) < .03 ? .3 : .5); m.E.push(...(moc ? c.map((q) => q * moc) : c.map((q, k) => q * lu[k])));
    }
    for (let t = 0; t < ni; t += 3) { m.I.push(T[t], T[t + 1], T[t + 2]); m.S.push(rod[T[t]]); }
    zapisz(nazwa, nr, m, { front: Math.PI / 2 });
  });
}
/** Siatki odczytane już dla stoczni: okręty (farby z tabeli) i statki portu (barwa z kodem powierzchni). */
function zeStoczni(nazwa, cel = nazwa, skala = 1) {
  const q = JSON.parse(readFileSync(join(ST, nazwa + '.json'), 'utf8')), b = readFileSync(join(ST, nazwa + '.bin')), F = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + q.n * 40)), I = new Uint32Array(b.buffer.slice(b.byteOffset + q.n * 40, b.byteOffset + q.n * 40 + q.t * 16)), m = nowy(), n = q.n, wM = new Int32Array(n).fill(-1);
  for (let t = 0; t < q.t; t++) for (let k = 0; k < 3; k++) wM[I[t * 3 + k]] = I[q.t * 3 + t];
  for (let i = 0; i < n; i++) {
    const P = [F[i * 3], F[i * 3 + 1], F[i * 3 + 2]], N = [F[n * 3 + i * 3], F[n * 3 + i * 3 + 1], F[n * 3 + i * 3 + 2]], C = [0, 1, 2, 3].map((k) => F[n * 6 + i * 4 + k]), mt = q.materialy[Math.max(0, wM[i])]; m.U.push(0, 0);
    if (q.tn || !mt) { const moc = mocKodu(C[3]); m.P.push(...P.map((v) => v * skala)); m.N.push(...N); const lak = Math.abs(C[3] - .52) < .01; m.C.push(...(moc ? [.05, .05, .05] : lak ? [.60, .57, .50] : C.slice(0, 3)), .45); m.E.push(...(moc ? C.slice(0, 3).map((v) => v * moc) : [0, 0, 0])); } else { m.P.push(P[0] * skala, -P[2] * skala, P[1] * skala); m.N.push(N[0], -N[2], N[1]); const zar = /zar|rdzen|blask/i.test(mt.nazwa); m.C.push(...mt.barwa.slice(0, 3), Math.max(.28, mt.szorst)); const e = Math.max(...mt.emisja, 1e-9); m.E.push(...mt.emisja.map((v) => v / e * Math.min(e, zar ? 6 : 5))); }
  }
  for (let t = 0; t < q.t; t++) { m.I.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); m.S.push(0); }
  zapisz(cel, 0, m, { front: 0 });
}
function zwyklyGlb(plik, cel, filtr = () => true) {
  const { j, pole } = glb(join(KOPIA, plik)), m = nowy(), mac = (q) => { if (q.matrix) return q.matrix; const [x, y, z, w] = q.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = q.scale ?? [1, 1, 1], [a, b, c] = q.translation ?? [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, a, b, c, 1]; }, razy = (A, B) => { const C = []; for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { let s = 0; for (let l = 0; l < 4; l++) s += A[l * 4 + k] * B[i * 4 + l]; C.push(s); } return C; };
  const wezel = (nr, A) => {
    const w = j.nodes[nr], B = razy(A, mac(w)); if (w.mesh !== undefined && filtr(w)) for (const p of j.meshes[w.mesh].primitives) {
      const a = p.attributes, X = pole(a.POSITION), N = a.NORMAL !== undefined ? pole(a.NORMAL) : null, K = a.COLOR_0 !== undefined ? pole(a.COLOR_0) : null, kn = K ? ILE[j.accessors[a.COLOR_0].type] : 0, mt = j.materials?.[p.material] ?? {}, bk = mt.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1], em = (mt.emissiveFactor ?? [0, 0, 0]).map((v) => Math.min(5, v * (mt.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1))), I = p.indices !== undefined ? pole(p.indices) : Float64Array.from({ length: X.length / 3 }, (_, i) => i), od = m.P.length / 3;
      for (let i = 0; i < X.length / 3; i++) { const [x, y, z] = [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]], q = [B[0] * x + B[4] * y + B[8] * z + B[12], B[1] * x + B[5] * y + B[9] * z + B[13], B[2] * x + B[6] * y + B[10] * z + B[14]], [u, v, s] = N ? [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]] : [0, 1, 0], r = [B[0] * u + B[4] * v + B[8] * s, B[1] * u + B[5] * v + B[9] * s, B[2] * u + B[6] * v + B[10] * s], l = Math.hypot(...r) || 1, ko = K && kn > 3 ? K[i * kn + 3] : 1, moc = K && kn > 3 && ko < .999 ? mocKodu(ko) : 0, c = [0, 1, 2].map((k) => bk[k] * (K ? K[i * kn + k] : 1)); m.P.push(q[0], -q[2], q[1]); m.N.push(r[0] / l, -r[2] / l, r[1] / l); m.U.push(0, 0); m.C.push(...c, .45); m.E.push(...(moc ? c.map((q) => q * moc) : em)); }
      for (let t = 0; t < I.length; t += 3) { m.I.push(od + I[t], od + I[t + 1], od + I[t + 2]); m.S.push(0); }
    } for (const d of w.children ?? []) wezel(d, B);
  };
  for (const nr of j.scenes?.[j.scene ?? 0]?.nodes ?? []) wezel(nr, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); zapisz(cel, 0, m, { front: 0 });
}

const tylko = process.argv[2]?.split(','), chce = (n) => !tylko || tylko.includes(n);
for (const [n] of MODELE) { if (!chce(n) || n.startsWith('mw-')) continue; if (n.startsWith('tn-')) tn2(n); else if (n.startsWith('fala')) palma(n); else terra(n); }
for (const n of ['manta', 'skrytka_0', 'skrytka_2', 'kaskada']) if (chce(n)) palma(n);
for (const n of ['aquila', 'augusta', 'pancernik', 'niszczyciel', 'velox', 'statek-38', 'statek-62', 'statek-96', 'statek-150', 'statek-220', 'kula-wielka', 'jarzmo-wielkie', 'baszta-rog']) if (chce(n) && existsSync(join(ST, n + '.json'))) zeStoczni(n, n, n === 'augusta' ? 3 : 1);
if (chce('m03')) zwyklyGlb('assets/terra-nova/frachtowiec-m03/TN-M-M03_LOD1.glb', 'm03'); for (const k of ['cegla', 'kreda', 'miod', 'petrol']) if (chce('k03-' + k)) zwyklyGlb(`assets/terra-nova/frachtowiec-m03/K03-${k}.glb`, 'k03-' + k);
