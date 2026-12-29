// Wnętrze ran okrętów (2026-12-08): wypiek wnętrza modelu (scripts/statki-wnetrze-gry.mjs), plik i jego odczyt w grze
// (src/3d/ships3d/hullInterior3D.js), ściany przekroju po konturze pola komórek (src/3d/ships3d/hullCutWalls.js), rana od
// broni jako kula (src/3d/hullWoundHeights.js + zapis pola skóry), WGSL materiałów wnętrza i przekroju budowany w Node.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const W8 = await import('../scripts/statki-wnetrze-gry.mjs');
const { parseInteriorVolume, placeInteriorVolume, interiorVolumeRect } = await import('../src/3d/ships3d/hullInterior3D.js');
const { buildCutWalls, createCutWallBuffers, CUT_WALL_TUNE } = await import('../src/3d/ships3d/hullCutWalls.js');
const { HullWoundHeights, WOUND_HEIGHT } = await import('../src/3d/hullWoundHeights.js');
const { probeHullHeights } = await import('../src/3d/ships3d/shipModels3DGame.js');
const THREE = await import('three/webgpu');
const SK = await import('../src/3d/ships3d/hullSkin3D.js');

// pudło zamknięte (12 trójkątów, normalne na zewnątrz) w układzie modelu
function box(x0, y0, z0, x1, y1, z1, out = []) {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  for (const t of f) for (const i of t) out.push(...v[i]);
  return out;
}

function voxelAt(w, x, y, z, c) {
  const i = Math.floor((x - w.origin[0]) / w.oczko), j = Math.floor((y - w.origin[1]) / w.oczko), k = Math.floor((z - w.origin[2]) / w.oczko);
  return w.dane[(i + j * w.nx + k * w.nx * w.ny) * 4 + c];
}

test('wypiek: płyta pancerza pełna w środku, pustka między pokładami zostaje pustką, ściana otwarta — obecność', () => {
  // pancerz: płyta 100 × 60 × 20 j.; szkielet: dwa pokłady 4 j. grubości z pustką 26 j. między nimi; systemy: otwarty kwadrat
  const R = Float64Array.from(box(0, 0, 0, 100, 60, 20));
  const G = Float64Array.from([...box(0, 0, 40, 100, 60, 44), ...box(0, 0, 70, 100, 60, 74)]);
  const B = Float64Array.from([10, 10, 100, 60, 10, 100, 60, 50, 100]);   // jeden trójkąt (bryła otwarta)
  const A = new Float64Array(0);
  const w = W8.wypieczWnetrze([R, G, B, A], { oczko: 5 });
  assert.equal(voxelAt(w, 52, 32, 10, 0), 255, 'środek płyty pancerza — pełny metal');
  assert.equal(voxelAt(w, 52, 32, 57, 1), 0, 'pustka między pokładami');
  assert.equal(voxelAt(w, 52, 32, 57, 0), 0, 'pustka między pokładami — bez pancerza');
  assert.ok(voxelAt(w, 52, 32, 42, 1) >= 200, 'pokład (4 j. w wokselu 5 j.) — prawie pełny kanał');
  assert.ok(voxelAt(w, 30, 20, 100, 2) >= Math.round(W8.OBECNOSC_POWIERZCHNI * 255) - 1, 'ściana otwarta zaznaczona');
  assert.equal(voxelAt(w, 52, 32, 10, 1), 0, 'kanały rozdzielone');
  assert.deepEqual(w.raport.zamkniete.slice(0, 3), [12, 24, 0]);
});

test('wypiek: bryła o odwróconym zwrocie i dwie nakładające się bryły — wnętrze pełne (liczba nawinięcia)', () => {
  const a = box(0, 0, 0, 40, 40, 40);
  // odwrócony zwrot (każdy trójkąt b ↔ c)
  const inv = [];
  for (let t = 0; t < a.length; t += 9) inv.push(a[t], a[t + 1], a[t + 2], a[t + 6], a[t + 7], a[t + 8], a[t + 3], a[t + 4], a[t + 5]);
  const R = Float64Array.from([...inv, ...box(20, 0, 0, 60, 40, 40)]);   // druga zachodzi na pierwszą
  const w = W8.wypieczWnetrze([R, new Float64Array(0), new Float64Array(0), new Float64Array(0)], { oczko: 5 });
  assert.equal(voxelAt(w, 12, 22, 22, 0), 255);
  assert.equal(voxelAt(w, 32, 22, 22, 0), 255, 'część wspólna nie znika (parzystość dałaby dziurę)');
  assert.equal(voxelAt(w, 52, 22, 22, 0), 255);
});

test('plik wnętrza: zapis → odczyt w grze, układ kadłuba ruchu i prostokąt uniformów', () => {
  const w = W8.wypieczWnetrze([Float64Array.from(box(0, 0, 0, 30, 20, 10)), new Float64Array(0), new Float64Array(0), new Float64Array(0)], { oczko: 4 });
  const buf = W8.zapiszWnetrze(w);
  assert.equal(buf.length, 32 + w.nx * w.ny * w.nz * 4);
  const v = parseInteriorVolume(buf);
  assert.deepEqual([v.nx, v.ny, v.nz, v.voxel], [w.nx, w.ny, w.nz, 4]);
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(v.origin[k] - w.origin[k]) < 1e-5);
  assert.deepEqual(Array.from(v.data.subarray(0, 64)), Array.from(w.dane.subarray(0, 64)));
  const p = placeInteriorVolume(v, [0.5, 10, -2]);
  assert.ok(Math.abs(p.origin[0] - (v.origin[0] * 0.5 + 10)) < 1e-6 && Math.abs(p.origin[1] - (v.origin[1] * 0.5 - 2)) < 1e-6);
  assert.equal(p.voxel, 2);
  const r = interiorVolumeRect(v);
  assert.ok(Math.abs(r.inv.x * v.nx * v.voxel - 1) < 1e-6);
  assert.throws(() => parseInteriorVolume(Buffer.from('ZLE0' + ' '.repeat(40))));
});

// kratownica W × H z kwadratową dziurą (komórki martwe) i obrysem (komórki spoza konstrukcji przy brzegu)
function lattice(W, H, dead, never = () => false) {
  const occ = new Uint8Array(W * H), alive = new Int32Array(W * H).fill(-1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = x + y * W;
    if (never(x, y)) continue;
    occ[c] = 1;
    if (!dead(x, y)) alive[c] = c;
  }
  return { occ, alive };
}
const flat = { heightAt: () => 30, bottomAt: () => -20 };

test('ściany przekroju: kontur pola komórek wokół dziury, normalne do środka dziury, bez ścian na obrysie', () => {
  const W = 9, H = 9, cs = 15;
  const { occ, alive } = lattice(W, H, (x, y) => x >= 3 && x <= 5 && y >= 3 && y <= 5, (x, y) => x === 0 || y === 0 || x === W - 1 || y === H - 1);
  const b = createCutWallBuffers();
  const n = buildCutWalls({ W, H, occ, alive, range: null, cs, ax: 0, ay: 0, k: 1, ...flat }, b);
  assert.ok(n > 0 && n % 6 === 0, `${n} wierzchołków`);
  assert.equal(b.caps, 0);
  let minR = Infinity, maxR = 0;
  for (let v = 0; v < n; v++) {
    const lx = b.aLat[v * 3], ly = b.aLat[v * 3 + 1];
    // kontur f = 0 leży w połowie między węzłem żywym a martwym: wokół dziury 3 × 3 (węzły 3..5) — kwadrat ±1,5 od środka
    const r = Math.max(Math.abs(lx - 4), Math.abs(ly - 4));
    minR = Math.min(minR, r); maxR = Math.max(maxR, r);
    // normalna do środka dziury
    const nx = b.normal[v * 3], ny = b.normal[v * 3 + 1];
    assert.ok(nx * (4 - lx) + ny * (4 - ly) > 0, 'normalna do środka dziury');
    // pozycja = (lat + ½)·cs − kotwica
    assert.ok(Math.abs(b.position[v * 3] - (lx + 0.5) * cs) < 1e-3);
    // od dna do pokładu
    const z = b.position[v * 3 + 2];
    assert.ok(z >= -20 - 1e-6 && z <= 30 + 1e-6);
    assert.ok(b.aCut[v * 4] >= 0 && b.aCut[v * 4] <= 1);
  }
  assert.ok(minR >= 1.2 && maxR <= 2.0, `kontur w pasie brzegu (${minR.toFixed(2)}..${maxR.toFixed(2)})`);
  // przód trójkąta zgodny z normalną (prawa ręka)
  for (let t = 0; t < n; t += 3) {
    const P = (k) => [b.position[(t + k) * 3], b.position[(t + k) * 3 + 1], b.position[(t + k) * 3 + 2]];
    const a = P(0), c1 = P(1), c2 = P(2);
    const e1 = [c1[0] - a[0], c1[1] - a[1], c1[2] - a[2]], e2 = [c2[0] - a[0], c2[1] - a[1], c2[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const dot = cr[0] * b.normal[t * 3] + cr[1] * b.normal[t * 3 + 1];
    assert.ok(dot > -1e-9, 'kolejność wierzchołków — przód do środka dziury');
  }
  // profil wysokości: 0 przy pokładzie i dnie (pancerz), 1 w głębi (kratownica wystaje)
  let p0 = Infinity, p1 = 0;
  for (let v = 0; v < n; v++) { const z = b.position[v * 3 + 2]; const p = b.aCut[v * 4]; if (z === 30 || z === -20) p0 = Math.min(p0, p); else p1 = Math.max(p1, p); }
  assert.equal(p0, 0);
  assert.ok(p1 > 0.9);
  // obrys (komórki spoza konstrukcji) bez dziury — zero ścian
  const L2 = lattice(W, H, () => false, (x, y) => x === 0 || y === 0);
  assert.equal(buildCutWalls({ W, H, occ: L2.occ, alive: L2.alive, range: null, cs, ax: 0, ay: 0, k: 1, ...flat }, b), 0);
});

test('ściany przekroju: rana-kula — ściana tylko w zakresie rany, strop i dno krateru', () => {
  const W = 9, H = 9, cs = 15;
  const { occ, alive } = lattice(W, H, (x, y) => x >= 3 && x <= 5 && y >= 3 && y <= 5);
  const range = new Float32Array(W * H * 2).fill(NaN);
  for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) { range[(x + y * W) * 2] = -5; range[(x + y * W) * 2 + 1] = 12; }
  const b = createCutWallBuffers();
  const n = buildCutWalls({ W, H, occ, alive, range, cs, ax: 0, ay: 0, k: 1, ...flat }, b);
  assert.ok(b.walls > 0 && b.caps > 0, `ściany ${b.walls}, płaty ${b.caps}`);
  let roof = 0, floor = 0;
  for (let v = 0; v < n; v++) {
    const z = b.position[v * 3 + 2];
    if (b.aCut[v * 4 + 2] === 0) assert.ok(z >= -5 - 1e-6 && z <= 12 + 1e-6, 'ściana w zakresie rany');
    else if (b.normal[v * 3 + 2] < 0) { roof++; assert.ok(Math.abs(z - 12) < 1e-6); }
    else { floor++; assert.ok(Math.abs(z + 5) < 1e-6); }
  }
  assert.ok(roof > 0 && floor > 0);
  // przód płatów zgodny z normalną (strop w dół, dno w górę)
  for (let t = 0; t < n; t += 3) {
    if (b.aCut[t * 4 + 2] !== 1) continue;
    const P = (k) => [b.position[(t + k) * 3], b.position[(t + k) * 3 + 1]];
    const a0 = P(0), a1 = P(1), a2 = P(2);
    const cz = (a1[0] - a0[0]) * (a2[1] - a0[1]) - (a1[1] - a0[1]) * (a2[0] - a0[0]);
    assert.ok(cz * b.normal[t * 3 + 2] >= -1e-9, 'kolejność wierzchołków płata');
  }
  // rana przy dnie (dół poniżej dna kadłuba) — bez dna krateru
  range.fill(NaN);
  for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) { range[(x + y * W) * 2] = -40; range[(x + y * W) * 2 + 1] = 12; }
  buildCutWalls({ W, H, occ, alive, range, cs, ax: 0, ay: 0, k: 1, ...flat }, b);
  for (let v = 0; v < b.count; v++) if (b.aCut[v * 4 + 2] === 1) assert.ok(b.normal[v * 3 + 2] < 0, 'tylko strop');
  // bufory: druga przebudowa w tych samych tablicach (bez wzrostu)
  const cap = b.cap;
  buildCutWalls({ W, H, occ, alive, range, cs, ax: 0, ay: 0, k: 1, ...flat }, b);
  assert.equal(b.cap, cap);
  assert.ok(CUT_WALL_TUNE.rows >= 4);
});

test('rana-kula: zakres wysokości z kuli, różne wysokości trafień, suma trafień aż do całej wysokości, słup i rozdarcie', () => {
  const clock = { t: 1000 };
  HullWoundHeights.reset(() => clock.t);
  const key = 7, cs = 15, out = [0, 0];
  HullWoundHeights.note(key, 10, 10, 30, cs, 0, 0.5);   // R = (30/15)·1,15 + 0,5 = 2,8 komórki
  const R = 2 * WOUND_HEIGHT.radiusMul + 0.5;
  assert.ok(HullWoundHeights.rangeAt(key, 10, 10, -100, 100, cs, out));
  assert.ok(Math.abs(out[0] + R * cs) < 1e-4 && Math.abs(out[1] - R * cs) < 1e-4, `środek: ±R (${out})`);
  assert.ok(HullWoundHeights.rangeAt(key, 12, 10, -100, 100, cs, out));
  const h = Math.sqrt(R * R - 4) * cs;
  assert.ok(Math.abs(out[1] - h) < 1e-3, 'kula: h = √(R² − d²)');
  assert.equal(HullWoundHeights.rangeAt(key, 14, 10, -100, 100, cs, out), false, 'poza kulą');
  // wysokość z haszu trafienia w zakresie tMin..tMax i różna dla różnych trafień
  const ts = new Set();
  for (let i = 0; i < 12; i++) {
    HullWoundHeights.note(100 + i, 5 + i * 3.3, 7 - i, 20, cs, i * 977);
    assert.ok(HullWoundHeights.rangeAt(100 + i, Math.round(5 + i * 3.3), Math.round(7 - i), 0, 200, cs, out));
    const mid = (out[0] + out[1]) / 2;
    assert.ok(mid >= 200 * WOUND_HEIGHT.tMin - 1 && mid <= 200 * WOUND_HEIGHT.tMax + 1);
    ts.add(Math.round(mid));
  }
  assert.ok(ts.size >= 4, `rany na różnych wysokościach (${ts.size})`);
  // kolejne trafienia — suma zakresów, aż do całej wysokości (wtedy komórka znika w całości)
  HullWoundHeights.note(key, 10, 10, 30, cs, 0, 0.0);
  assert.ok(HullWoundHeights.rangeAt(key, 10, 10, -100, 100, cs, out));
  assert.ok(out[0] < -100 + 1 && out[1] > R * cs - 1);
  HullWoundHeights.note(key, 10, 10, 30, cs, 0, 1.0);
  assert.equal(HullWoundHeights.rangeAt(key, 10, 10, -100, 100, cs, out), false, 'cała wysokość');
  // rozdarcie tuż po trafieniu w zasięgu rany (węzeł bez oparcia po kraterze) — bez zmian
  const v00 = HullWoundHeights.version(key);
  HullWoundHeights.forceFull(key, 12, 10);
  assert.equal(HullWoundHeights.version(key), v00, 'rozdarcie — skutek świeżego trafienia');
  // rozdarcie później (zgniot, rozpad) — cała wysokość; wersja rośnie
  clock.t += WOUND_HEIGHT.tearGraceMs + 1;
  const v0 = HullWoundHeights.version(key);
  HullWoundHeights.forceFull(key, 12, 10);
  assert.notEqual(HullWoundHeights.version(key), v0);
  assert.equal(HullWoundHeights.rangeAt(key, 12, 10, -100, 100, cs, out), false);
  // tryb słupa
  const v1 = HullWoundHeights.version(key);
  HullWoundHeights.setMode('column');
  assert.notEqual(HullWoundHeights.version(key), v1);
  assert.equal(HullWoundHeights.has(key), false);
  assert.equal(HullWoundHeights.rangeAt(key, 11, 11, -100, 100, cs, out), false);
  HullWoundHeights.reset();
});

test('rana-kula w polu skóry: martwy węzeł w ranie dostaje (dół, góra, 1, 0), bez rany — (0, 0, 0, 0); ponowny zapis po nowej ranie', () => {
  HullWoundHeights.reset();
  const nx = 6, ny = 4, n = nx * ny, cs = 15;
  const s = { count: n, ix: new Int32Array(n), iy: new Int32Array(n), iz: new Int32Array(n), active: new Uint8Array(n).fill(1),
    x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n) };
  for (let k = 0; k < n; k++) { s.ix[k] = k % nx; s.iy[k] = (k / nx) | 0; s.x[k] = (s.ix[k] + 0.5) * cs; s.y[k] = (s.iy[k] + 0.5) * cs; }
  const body = { nodeStore: s, latticeMin: { x: 0, y: 0, z: 0 }, cellSize: cs, dims: { x: nx, y: ny, z: 1 }, activeNodes: n, isSleeping: false, meshDirty: true };
  const hull = { body, anchorDX: 45, anchorDY: 30, revision: 0, world: true, dmgKey: 9 };
  const occ = new Uint8Array(n).fill(1);
  const st = SK.ensureHullSkinSlot(hull, occ);
  assert.ok(st);
  const F = SK.hullSkinField().value.array;
  const cellOf = (ix, iy) => (st.offset + (ix - st.cmin.x) + (iy - st.cmin.y) * st.cdim.x) * 4;
  s.active[2 + 1 * nx] = 0; s.active[4 + 2 * nx] = 0;
  body.activeNodes -= 2;
  const wound = { ver: 0, at: (ix, iy, out) => HullWoundHeights.rangeAt(9, ix, iy, -50, 50, cs, out) };
  SK.writeHullSkinField(hull, wound);
  assert.deepEqual(Array.from(F.subarray(cellOf(2, 1), cellOf(2, 1) + 4)), [0, 0, 0, 0], 'bez rany — słup');
  // rana przyszła po śmierci węzła: nowa wersja rejestru → ponowny przegląd mimo braku zmian w ciele
  HullWoundHeights.note(9, 2, 1, 20, cs, 0, 0.5);
  wound.ver = HullWoundHeights.version(9);
  body.isSleeping = true;
  SK.writeHullSkinField(hull, wound);
  const o = cellOf(2, 1);
  assert.ok(F[o] < 0 && F[o + 1] > 0 && F[o + 2] === 1 && F[o + 3] === 0, `zakres rany w komórce: ${Array.from(F.subarray(o, o + 4))}`);
  assert.deepEqual(Array.from(F.subarray(cellOf(4, 2), cellOf(4, 2) + 4)), [0, 0, 0, 0], 'komórka poza kulą — słup');
  assert.equal(F[cellOf(0, 0) + 3], 1, 'żywa komórka');
  SK.releaseHullSkinSlot(hull);
  HullWoundHeights.reset();
});

// Poprawka 2026-12-09 (test użytkownika w grze: „nadal prostokąty”): kadłub w miejscu trafienia jest niski (Bellator: mediana
// 62 j., 10% komórek < 33 j.), środek komórki brzegowej bywa poza obrysem modelu z góry (NaN w mapie wysokości).
test('rana-kula na NISKIM kadłubie: jedno trafienie każdej wielkości to kula (nie sięga pokładu ani dna), ok. 10 trafień w to samo miejsce — słup', () => {
  const cs = 15, out = [0, 0];
  for (const [rad, H] of [[Math.sqrt(1 / Math.PI) * cs, 33], [24.7, 33], [24.7, 62], [60, 62], [60, 95]]) {
    HullWoundHeights.reset();
    HullWoundHeights.note(3, 10, 4, rad, cs, 17);
    assert.ok(HullWoundHeights.rangeAt(3, 10, 4, 0, H, cs, out), `promień ${rad.toFixed(1)} j., wysokość ${H} j. — kula`);
    assert.ok(out[0] > 0 && out[1] < H, `pancerz nad i pod raną (${out[0].toFixed(1)}..${out[1].toFixed(1)} z 0..${H})`);
    let n = 1;
    while (n < 40 && HullWoundHeights.rangeAt(3, 10, 4, 0, H, cs, out)) { HullWoundHeights.note(3, 10 + (n % 3) * 0.2, 4, rad, cs, 17 + n * 5); n++; }
    assert.ok(n >= 6 && n <= 14, `słup po ${n} trafieniach (promień ${rad.toFixed(1)}, wysokość ${H})`);
  }
  // seria w to samo miejsce trzyma wysokość (gładki szum, mały rozrzut) — nie rozciąga rany w pionową szczelinę
  HullWoundHeights.reset();
  const mids = [];
  for (let i = 0; i < 6; i++) {
    HullWoundHeights.reset();
    HullWoundHeights.note(50, 20 + i * 0.3, 8, 24.7, cs, i * 101);
    HullWoundHeights.rangeAt(50, 20, 8, 0, 100, cs, out);
    mids.push((out[0] + out[1]) / 2);
  }
  assert.ok(Math.max(...mids) - Math.min(...mids) <= 100 * (2 * WOUND_HEIGHT.tJitter + 0.06), `wysokości jednej serii ${mids.map((m) => m.toFixed(0))}`);
  HullWoundHeights.reset();
});

test('wysokość kadłuba w komórce brzegowej: środek poza obrysem modelu (NaN) — próbka 3 × 3', () => {
  // model tylko dla y ≥ 0: środek komórki przy brzegu (y = −1) poza obrysem
  const mh = { heightAt: (x, y) => (y >= 0 ? 40 : NaN), bottomAt: (x, y) => (y >= 0 ? -20 : NaN) };
  const o = new Float64Array(2);
  assert.ok(Number.isNaN(mh.heightAt(0, -1)));
  assert.ok(probeHullHeights(mh, 0, -1, 6, o));
  assert.deepEqual(Array.from(o), [-20, 40]);
  assert.equal(probeHullHeights(mh, 0, -20, 6, o), false, 'daleko poza modelem — brak');
});

test('krater od pokładu: komórka w głębi kadłuba — rana otwarta od pokładu (misa), na burcie — kula w połowie wysokości', async () => {
  const { hullEdgeAt } = await import('../src/3d/ships3d/shipModels3DGame.js');
  const cs = 15, H = 62, out = [0, 0];
  HullWoundHeights.reset();
  HullWoundHeights.note(4, 10, 6, 36, cs, 29);
  // w głębi: od pokładu w dół, nie do dna; misa płytsza ku brzegowi rany
  assert.ok(HullWoundHeights.rangeAt(4, 10, 6, 0, H, cs, out, false));
  assert.ok(out[1] >= H && out[0] > 0, `misa od pokładu (${out[0].toFixed(1)}..${out[1].toFixed(1)} z 0..${H})`);
  const dCenter = H - out[0];
  assert.ok(dCenter <= WOUND_HEIGHT.bowl * H + 1e-9);
  assert.ok(HullWoundHeights.rangeAt(4, 12, 6, 0, H, cs, out, false));
  assert.ok(H - out[0] < dCenter, 'płycej ku brzegowi rany');
  // burta: kula pod pokładem (dawny wzór, domyślnie edge = true)
  assert.ok(HullWoundHeights.rangeAt(4, 10, 6, 0, H, cs, out));
  assert.ok(out[1] < H && out[0] > 0);
  // brzeg obrysu modelu: model tylko w |y| ≤ 30
  const mh = { heightAt: (x, y) => (Math.abs(y) <= 30 ? 40 : NaN), bottomAt: (x, y) => (Math.abs(y) <= 30 ? -20 : NaN) };
  assert.equal(hullEdgeAt(mh, 0, 0, 22), false, 'środek kadłuba');
  assert.equal(hullEdgeAt(mh, 0, 20, 22), true, 'przy burcie');
  HullWoundHeights.reset();
});

// --- WGSL w Node (bez GPU) ---
const { LightGrid, GridLighting } = await import('../src/3d/fx/lightGrid.js');
function nodeRenderer() {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  renderer.lighting = new GridLighting(new LightGrid());
  return renderer;
}
function build(renderer, material, geometry) {
  const mesh = new THREE.Mesh(geometry, material);
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera(); b.context.material = material;
  b.lightsNode = renderer.lighting.createNode([new THREE.DirectionalLight(0xffffff, 1), new THREE.AmbientLight(0x202020, 1)]);
  b.build();
  return b;
}
function skinGeo() {
  const g = new THREE.BoxGeometry(10, 4, 3).toNonIndexed();
  const n = g.attributes.position.count;
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aLat', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aOwn', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aShade', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2));
  return g;
}
function cutGeo() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 1, 0, 0, 1, 0, 0]), 3));
  g.setAttribute('aLat', new THREE.BufferAttribute(new Float32Array(9), 3));
  g.setAttribute('aCut', new THREE.BufferAttribute(new Float32Array(12), 4));
  return g;
}
const bad = (code) => /\bNaN\b|undefined|\binf\b/.test(code);

test('WGSL: wnętrze ran (tylne ściany) — graf skóry na materiale nieoświetlanym, strona tylna, głębia z odsunięciem', async () => {
  const { applyModelSlabDepth } = await import('../src/3d/ships3d/modelSlabDepth.js');
  const m = SK.makeHullInteriorMaterial();
  applyModelSlabDepth(m, null, { slab: 0.05, real: 0.6 });
  assert.equal(m.side, THREE.BackSide);
  const b = build(nodeRenderer(), m, skinGeo());
  assert.ok(!bad(b.vertexShader) && !bad(b.fragmentShader), 'bez NaN / undefined');
  assert.match(b.vertexShader, /hullSkin3DField/, 'pole skóry (FFD)');
  assert.match(b.fragmentShader, /discard/, 'maska dziury');
  assert.match(b.fragmentShader, /frag_depth|@builtin\( frag_depth \)|depth/, 'głębia warstwy');
  assert.doesNotMatch(b.fragmentShader, /envMap|cubeUV|textureCube/i, 'bez odbić nieba');
});

test('WGSL: maska skóry z raną-kulą (zakres wysokości martwej komórki) — kod bez NaN, wysokość z wierzchołka', async () => {
  const { createShipMaterial } = await import('../src/3d/ships3d/shipMaterials3D.tsl.js');
  const m = SK.makeHullSkinMaterial(createShipMaterial({ shade: true }), { wounds: true });
  const b = build(nodeRenderer(), m, skinGeo());
  assert.ok(!bad(b.vertexShader) && !bad(b.fragmentShader));
  assert.match(b.vertexShader + b.fragmentShader, /vHullSkin3DRestZ/);
  // wariant bez ran (okręt bez zabitych komórek) — dawny graf: bez wysokości rany i bez odkształcenia
  const plain = build(nodeRenderer(), SK.makeHullSkinMaterial(createShipMaterial({ shade: true })), skinGeo());
  assert.doesNotMatch(plain.vertexShader + plain.fragmentShader, /vHullSkin3DRestZ|vHullSkin3DNrm/);
});

test('WGSL: ściany przekroju — tekstura 3D wnętrza per obiekt, ten sam kod dla klonów (inna tekstura), bez NaN', () => {
  const base = SK.makeHullSectionMaterial();
  const clone = (tex) => {
    const c = base.clone();
    for (const k of Object.keys(base)) { const v = base[k]; if (c[k] !== v && (typeof v === 'function' || (v && v.isNode === true))) c[k] = v; }
    c.uniforms = { interiorVol: { value: tex } };
    return c;
  };
  const tex = new THREE.Data3DTexture(new Uint8Array(4 * 8), 2, 2, 2);
  const r = nodeRenderer();
  const a = build(r, clone(null), cutGeo());
  const b2 = build(r, clone(tex), cutGeo());
  assert.ok(!bad(a.vertexShader) && !bad(a.fragmentShader));
  assert.match(a.fragmentShader, /texture_3d/);
  assert.equal(a.fragmentShader, b2.fragmentShader, 'ten sam kod fragmentu dla klonów');
  assert.equal(a.vertexShader, b2.vertexShader, 'ten sam kod wierzchołków dla klonów');
  assert.match(a.vertexShader, /textureSampleLevel/, 'szum brzegu w etapie wierzchołków z poziomu 0');
});

// --- Krok D: głębia zgniotu i ran (2026-12-09) ---
test('krok D: siła płatków z rodzaju zdarzenia — broń, rozdarcie (zgniot), rzaz; zapis w stanie martwej komórki pola', async () => {
  const { PETAL } = await import('../src/3d/hullWoundHeights.js');
  const clock = { t: 0 };
  HullWoundHeights.reset(() => clock.t);
  assert.equal(HullWoundHeights.petalAt(5, 3, 3), PETAL.cut, 'ród bez wpisów — rzaz / nieznane');
  HullWoundHeights.forceFull(5, 9, 9);   // zgniot w rodzie bez ran-kul — zapamiętany
  assert.equal(HullWoundHeights.petalAt(5, 9, 9), PETAL.tear);
  assert.equal(HullWoundHeights.has(5), false, 'rozdarcie nie robi rany-kuli');
  HullWoundHeights.note(5, 3, 3, 20, 15, 0, 0.5);
  assert.equal(HullWoundHeights.petalAt(5, 3, 3), PETAL.weapon);
  assert.equal(HullWoundHeights.petalAt(5, 20, 20), PETAL.cut);
  assert.ok(PETAL.weapon > PETAL.tear && PETAL.tear > PETAL.cut);
  // pole: martwy wpis z `wound.petal` → stan −siła (dalej martwy: < 0,25)
  const nx = 4, ny = 3, n = nx * ny, cs = 15;
  const s = { count: n, ix: new Int32Array(n), iy: new Int32Array(n), iz: new Int32Array(n), active: new Uint8Array(n).fill(1),
    x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n) };
  for (let k = 0; k < n; k++) { s.ix[k] = k % nx; s.iy[k] = (k / nx) | 0; s.x[k] = (s.ix[k] + 0.5) * cs; s.y[k] = (s.iy[k] + 0.5) * cs; }
  const body = { nodeStore: s, latticeMin: { x: 0, y: 0, z: 0 }, cellSize: cs, dims: { x: nx, y: ny, z: 1 }, activeNodes: n, isSleeping: false, meshDirty: true };
  const hull = { body, anchorDX: 30, anchorDY: 22, revision: 0, world: true, dmgKey: 5 };
  const st = SK.ensureHullSkinSlot(hull, new Uint8Array(n).fill(1));
  s.active[1 + nx] = 0;
  SK.writeHullSkinField(hull, { ver: 1, at: () => false, petal: () => PETAL.tear });
  const F = SK.hullSkinField().value.array;
  const o = (st.offset + (1 - st.cmin.x) + (1 - st.cmin.y) * st.cdim.x) * 4;
  assert.ok(Math.abs(F[o + 3] + PETAL.tear) < 1e-6 && F[o + 3] < 0.25, `stan ${F[o + 3]}`);
  SK.releaseHullSkinSlot(hull);
  HullWoundHeights.reset();
});

test('krok D (WGSL): skóra z odkształceniem — 4 × 4 komórki pola, szum z poziomu 0, normalna z varyingu, bez NaN; ściany — samo wybrzuszenie', async () => {
  const { createShipMaterial } = await import('../src/3d/ships3d/shipMaterials3D.tsl.js');
  const m = SK.makeHullSkinMaterial(createShipMaterial({ shade: true }), { wounds: true });
  assert.ok(m.normalNode, 'normalna płatka (graf bez mapy pokładu)');
  const b = build(nodeRenderer(), m, skinGeo());
  assert.ok(!bad(b.vertexShader) && !bad(b.fragmentShader));
  assert.match(b.vertexShader, /vHullSkin3DNrm/);
  assert.match(b.vertexShader, /textureSampleLevel/);
  const ubo = Math.max((b.vertexShader.match(/var<uniform>/g) || []).length, (b.fragmentShader.match(/var<uniform>/g) || []).length);
  assert.ok(ubo <= 12, `${ubo} buforów uniformów`);
  // dawny model z mapą pokładu zostaje przy swojej normalnej
  const deck = SK.makeHullSkinMaterial(createShipMaterial({ shade: true, deckMapNode: new THREE.TextureNode(new THREE.Texture()), deckNormalNode: new THREE.TextureNode(new THREE.Texture()) }), { wounds: true });
  assert.ok(deck.normalNode && deck.normalNode !== m.normalNode);
  // wnętrze (strona tylna) i ściany przekroju też budują się z krokiem D
  const im = SK.makeHullInteriorMaterial();
  const bi = build(nodeRenderer(), im, skinGeo());
  assert.ok(!bad(bi.vertexShader));
  const sec = SK.makeHullSectionMaterial();
  const bs = build(nodeRenderer(), sec, cutGeo());
  assert.ok(!bad(bs.vertexShader) && !bad(bs.fragmentShader));
});

// --- Wnętrze tylko przez dziurę (2026-12-09: „fartuch” i kropki przy skorupie z LOD2) ---
test('wnętrze: mapa zawierania pełnego modelu — pokład i dno w RG, poza obrysem odrzucenie, bez mapy „zawsze w środku”', () => {
  const W = 3, H = 2;
  const top = new Float32Array([10, 20, NaN, 30, 40, 50]), bot = new Float32Array([-5, -6, NaN, -7, -8, -9]);
  const c = SK.hullContainTexture({ top, bot, W, H, x0: 1, y0: 2, cell: 0.5 });
  const D = c.texture.image.data;
  const h = (i) => THREE.DataUtils.fromHalfFloat(D[i]);
  assert.equal(h(0), 10); assert.equal(h(1), -5);
  assert.ok(h(4) < h(5), 'poza obrysem: góra < dół — piksel odrzucony');
  assert.equal(c.texture.magFilter, THREE.NearestFilter);
  assert.ok(Math.abs(c.rect.x - 0.75) < 1e-9 && Math.abs(c.rect.z - 1 / 1.5) < 1e-9);
  const f = SK.hullContainTexture(null);
  assert.ok(THREE.DataUtils.fromHalfFloat(f.texture.image.data[0]) > THREE.DataUtils.fromHalfFloat(f.texture.image.data[1]));
});

test('wnętrze (WGSL): skorupa wsunięta wzdłuż normalnych, piksel tylko w objętości pełnego modelu — ten sam kod dla klonów z inną mapą', async () => {
  const base = SK.makeHullInteriorMaterial();
  const clone = (tex) => {
    const c = base.clone();
    for (const k of Object.keys(base)) { const v = base[k]; if (c[k] !== v && (typeof v === 'function' || (v && v.isNode === true))) c[k] = v; }
    c.uniforms = { hullBox: { value: tex } };
    return c;
  };
  const r = nodeRenderer();
  const a = build(r, clone(null), skinGeo());
  const t = SK.hullContainTexture({ top: new Float32Array([5, 5, 5, 5]), bot: new Float32Array([-5, -5, -5, -5]), W: 2, H: 2, x0: 0, y0: 0, cell: 1 }).texture;
  const b = build(r, clone(t), skinGeo());
  assert.ok(!bad(a.vertexShader) && !bad(a.fragmentShader));
  assert.match(a.vertexShader, /vHullInteriorRest/);
  assert.match(a.fragmentShader, /vHullInteriorRest/);
  assert.equal(a.fragmentShader, b.fragmentShader);
  assert.equal(a.vertexShader, b.vertexShader);
  // skóra okrętu (nie wnętrze) bez tego testu
  const { createShipMaterial } = await import('../src/3d/ships3d/shipMaterials3D.tsl.js');
  const sk = build(r, SK.makeHullSkinMaterial(createShipMaterial({ shade: true }), { wounds: true }), skinGeo());
  assert.doesNotMatch(sk.vertexShader + sk.fragmentShader, /vHullInteriorRest/);
});
