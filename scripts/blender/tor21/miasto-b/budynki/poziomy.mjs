// BUDYNKI MIASTA B · odchudzanie siatek dla poziomów 1 i 2 (meshoptimizer). Woła je poziomy.py: `node poziomy.mjs zadanie.json`.
// zadanie: [{ poz, idx, atr, cel, blad, wagi, flagi, wynik }] — pliki surowych tablic; `sposob`: 'zwykly' | 'powloka' (siatka z wokseli, tylko widoczny obrys).
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';

const f32 = p => { const b = readFileSync(p); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const u32 = p => { const b = readFileSync(p); return new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const zapisz = (p, a) => writeFileSync(p, Buffer.from(a.buffer, a.byteOffset, a.byteLength));

await S.ready;
for (const z of JSON.parse(readFileSync(process.argv[2], 'utf8'))) {
  let poz = f32(z.poz), idx = u32(z.idx);
  if (z.sposob === 'powloka' || z.sposob === 'wprost') {
   if (z.sposob === 'powloka') {
    const s = S.remesh(idx, poz, 3, z.rozdzielczosc, ['Shell']);
    const mapa = new Map(), p = [], i = new Uint32Array(s.length / 3);              // sklejenie wierzchołków powłoki
    for (let k = 0; k < i.length; k++) {
      const a = s[k * 3], b = s[k * 3 + 1], c = s[k * 3 + 2], klucz = `${Math.round(a * 50)},${Math.round(b * 50)},${Math.round(c * 50)}`;
      let n = mapa.get(klucz);
      if (n === undefined) { n = p.length / 3; mapa.set(klucz, n); p.push(a, b, c); }
      i[k] = n;
    }
    poz = new Float32Array(p); idx = i;
   }
    // normalne powłoki wygładzone po sąsiadach: bez schodków wokseli i bez „szlifu” na dużych trójkątach
    let nor = new Float32Array(poz.length);
    for (let k = 0; k < idx.length; k += 3) {
      const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3], ux = poz[b] - poz[a], uy = poz[b + 1] - poz[a + 1], uz = poz[b + 2] - poz[a + 2], vx = poz[c] - poz[a], vy = poz[c + 1] - poz[a + 1], vz = poz[c + 2] - poz[a + 2];
      for (const q of [a, b, c]) { nor[q] += uy * vz - uz * vy; nor[q + 1] += uz * vx - ux * vz; nor[q + 2] += ux * vy - uy * vx; }
    }
    for (let raz = 0; raz < (z.sposob === 'powloka' ? 2 : 0); raz++) {
      const m = Float32Array.from(nor);
      for (let k = 0; k < idx.length; k += 3) for (let j = 0; j < 3; j++) { const a = idx[k + j] * 3, b = idx[k + (j + 1) % 3] * 3; for (let e = 0; e < 3; e++) { m[a + e] += nor[b + e] * .5; m[b + e] += nor[a + e] * .5; } }
      nor = m;
    }
    zapisz(z.wynik + '.nor', nor);
    let [w] = S.simplify(idx, poz, 3, Math.min(z.cel * 3, idx.length), z.blad, ['ErrorAbsolute', 'Prune']);
    if (w.length > z.cel * 3.6) [w] = S.simplifySloppy(w, poz, 3, null, Math.min(z.cel * 3, w.length), 1);
    zapisz(z.wynik + '.poz', poz); zapisz(z.wynik + '.idx', w); console.log(JSON.stringify({ z: z.wynik.split(/[\\/]/).pop(), z0: idx.length / 3, na: w.length / 3 }));
    continue;
  }
  const atr = f32(z.atr), n = z.wagi.length; let [w, e] = S.simplifyWithAttributes(idx, poz, 3, atr, n, z.wagi, z.zamki ? new Uint8Array(readFileSync(z.zamki)) : null, Math.min(z.cel * 3, idx.length), z.blad, z.flagi);
  if (z.sloppy && w.length > z.cel * 3 * 1.15) [w, e] = S.simplifySloppy(w, poz, 3, null, z.cel * 3, z.blad);
  zapisz(z.wynik + '.idx', w); console.log(JSON.stringify({ z: z.wynik.split(/[\\/]/).pop(), z0: idx.length / 3, na: w.length / 3, blad: +e.toFixed(2) }));
}
