// NAKLEJKI → GEOMETRIA w plikach gry okrętów (2026-12-03, „napisy TERRA NOVA i godła jak w demie”): scripts/statki-glb-gry.mjs
// zamienia prostokąty z teksturą z alfą na prostokąty ciemnej farby tuż nad pancerzem (materiał `napis`).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { geometriaNaklejek, NAKLEJKI, czytajGlb } from '../scripts/statki-glb-gry.mjs';
import { SHIP_GLB_MATERIAL_SLOT, SHIP_GLB_PALETTES } from '../src/3d/ships3d/ships/shipGlb.js';
import { SHIP3D_MAT as M } from '../src/3d/ships3d/meshBuilder3D.js';

// Płyta: dwa poziomy (x < 0 na y = 10, x ≥ 0 na y = 12), ściany zwrócone ku górze (+Y), układ glTF.
function plyta(x0, x1, z0, z1, y) {
  // obieg tak, żeby normalna szła w +Y
  return [x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0];
}
const T = Float32Array.from([...plyta(-8, 0, -4, 4, 10), ...plyta(0, 8, -4, 4, 12)]);

// Naklejka 16 × 4 j. nad płytami (y = 12,5), uv: u wzdłuż X, v wzdłuż Z; maska: lewa połowa pełna, prawa — pasek.
function naklejka() {
  const W = 32, H = 8, alfa = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) alfa[y * W + x] = x < 16 ? 255 : (y >= 2 && y < 4 ? 255 : 0);
  return {
    obiekt: 'detal__naklejka-test', material: 'naklejkaTest',
    pos: Float64Array.from([-8, 12.5, -2, 8, 12.5, -2, 8, 12.5, 2, -8, 12.5, 2]),
    uv: Float32Array.from([0, 0, 1, 0, 1, 1, 0, 1]),
    maska: { szer: W, wys: H, alfa }
  };
}

test('naklejka: prostokąty farby leżą `nad` j. nad płytą pod sobą (każdy poziom płyty osobno), normalne ku górze', () => {
  const g = geometriaNaklejek([naklejka()], T, T.length / 9, { oczko: 0.5 });
  assert.equal(g.raport.naklejki, 1);
  assert.equal(g.raport.bezPlyty, 0);
  assert.ok(g.raport.prostokaty >= 2 && g.raport.prostokaty <= 4, `prostokąty: ${g.raport.prostokaty}`);
  assert.equal(g.idx.length, g.raport.prostokaty * 6);
  // pole farby = pole maski: lewa połowa 8 × 4, prawa pasek 8 × 1
  let pole = 0;
  for (let t = 0; t < g.idx.length; t += 3) {
    const a = g.idx[t] * 3, b = g.idx[t + 1] * 3, c = g.idx[t + 2] * 3, P = g.pos;
    const ny = (P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]);
    assert.ok(ny > 0, 'trójkąt zwrócony ku górze (+Y)');
    pole += ny / 2;
    for (const v of [a, b, c]) {
      const want = (P[v] < -1e-6 ? 10 : P[v] > 1e-6 ? 12 : null);
      if (want !== null) assert.ok(Math.abs(P[v + 1] - (want + NAKLEJKI.nad)) < NAKLEJKI.kwant, `wysokość ${P[v + 1]} przy x ${P[v]}`);
    }
  }
  assert.ok(Math.abs(pole - (32 + 8)) < 1e-3, `pole farby ${pole}`);
  for (let i = 0; i < g.nor.length; i += 3) assert.deepEqual([g.nor[i], g.nor[i + 1], g.nor[i + 2]], [0, 1, 0]);
});

test('naklejka poza płytą albo pod nawisem: komórki puste; drobniejsze oczko — to samo pole', () => {
  const n = naklejka();
  // przesunięta w bok: połowa nad płytą, połowa poza nią
  for (let i = 0; i < n.pos.length; i += 3) n.pos[i] += 8;
  const g = geometriaNaklejek([n], T, T.length / 9, { oczko: 0.5 });
  assert.ok(g.raport.bezPlyty > 0, 'komórki bez płyty pod spodem');
  for (let i = 0; i < g.pos.length; i += 3) assert.ok(g.pos[i] <= 8 + 1e-6, 'farba tylko nad płytą');
  // płyta wysoko nad naklejką (nawis) nie podnosi farby
  const TN = Float32Array.from([...T, ...plyta(-8, 8, -4, 4, 30)]);
  const h = geometriaNaklejek([naklejka()], TN, TN.length / 9, { oczko: 0.5 });
  for (let i = 1; i < h.pos.length; i += 3) assert.ok(h.pos[i] < 13, `farba pod nawisem na płycie, nie na nawisie: ${h.pos[i]}`);
  const a = geometriaNaklejek([naklejka()], T, T.length / 9, { oczko: 0.5 }), b = geometriaNaklejek([naklejka()], T, T.length / 9, { oczko: 0.25 });
  const pole = (g2) => { let s = 0; for (let t = 0; t < g2.idx.length; t += 3) { const x = g2.idx[t] * 3, y = g2.idx[t + 1] * 3, z = g2.idx[t + 2] * 3, P = g2.pos; s += ((P[y + 2] - P[x + 2]) * (P[z] - P[x]) - (P[y] - P[x]) * (P[z + 2] - P[x + 2])) / 2; } return s; };
  assert.ok(Math.abs(pole(a) - pole(b)) < 1e-3);
});

test('gra: materiał `napis` ma wpis palety (ciemna farba bez emisji), a plik Bellatora niesie napisy w LOD0 i w pliku pełnym', () => {
  assert.equal(SHIP_GLB_MATERIAL_SLOT[NAKLEJKI.material], M.DARK);
  for (const pal of Object.values(SHIP_GLB_PALETTES)) assert.equal(pal[M.DARK].power, 0, 'napis nie świeci');
  const tris = (plik) => {
    const g = czytajGlb(fs.readFileSync(new URL(`../assets/ships3d/${plik}.glb`, import.meta.url)));
    const mi = g.json.materials.findIndex((m) => m.name === NAKLEJKI.material);
    if (mi < 0) return 0;
    let n = 0;
    for (const p of g.json.meshes[0].primitives) if (p.material === mi) n += g.json.accessors[p.indices].count / 3;
    return n;
  };
  assert.ok(tris('pancernik-tn') > 1000, 'LOD0 z napisami');
  assert.ok(tris('pancernik-tn_pelny') >= tris('pancernik-tn'), 'plik pełny drobniej');
  assert.equal(tris('pancernik-tn_lod1'), 0, 'LOD1 bez napisów');
  assert.equal(tris('pancernik-tn_lod2'), 0);
});
