// Drzewa z kartek (`dema/budynki-miasta/drzewaLiscie3D.js`) i barwy koron (`src/3d/miasto/barwyKoron.js`): materiały
// budują WGSL w Node (kartki, przebieg głębi, obrazki; grunt z barwami koron), rekordy lasu `lasy3D` → drzewa z kartek
// (skala z wysokości źródła, przerzedzenie, znacznik boru), poziomy szczegółu w rzucie ortho, przełącznik barw.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const MIASTO = 'dema/budynki-miasta/drzewa-liscie/miasto.json';

/** Zestaw zastępczy: manifest jak `drzewa-liscie-1` (3 odmiany, 8 azymutów × 3 wysokości), siatki po jednym trójkącie. */
async function zestawZastepczy(THREE) {
  const siatka = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 4));
    return g;
  };
  const odmiany = [15, 15.7, 14.8].map((wysokosc, v) => ({
    nazwa: `buk-liscie-${v + 1}`, wysokosc, srodekObrazka: [0, 0, 7.5], bokObrazka: 17.5,
    lod: [0, 1].map((k) => ({ wezel: `drzewo__buk-liscie-${v + 1}__lod${k}` }))
  }));
  const geometrie = new Map();
  for (const o of odmiany) for (const l of o.lod) geometrie.set(l.wezel, siatka());
  const tex = () => { const t = new THREE.Texture(); t.image = { width: 4, height: 4 }; return t; };
  return {
    manifest: { atlas: { szer: 2048, wys: 1024 }, odmiany, impostory: { azymuty: 8, elewacje: [20, 50, 80], szer: 1024, wys: 1152 } },
    geometrie, tekstury: { liscie: tex(), kora: tex(), imp: tex(), impN: tex() }
  };
}

async function srodowisko() {
  globalThis.window = globalThis.window || {};
  const THREE = await import('three/webgpu');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const wgsl = (material, geo) => {
    const b = renderer.backend.createNodeBuilder(new THREE.Mesh(geo, material), renderer);
    b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material;
    b.build();
    return { v: b.vertexShader, f: b.fragmentShader };
  };
  return { THREE, wgsl };
}

test('drzewa z kartek: kartki, przebieg głębi i obrazki budują WGSL w Node; dither w masce, paleta koron w wierzchołkach', async () => {
  const { THREE, wgsl } = await srodowisko();
  const D = await import('../dema/budynki-miasta/drzewaLiscie3D.js');
  const zestaw = await zestawZastepczy(THREE);
  const drz = D.utworzDrzewaLiscie({ zestaw });
  assert.equal(drz.materialy.length, 3, 'kartki, obrazki, głębia');
  for (const pa of drz.partie) {
    const s = wgsl(pa.mesh.material, pa.mesh.geometry);
    assert.match(s.f, /discard/, `${pa.mesh.name}: maska poziomu (discard)`);
    assert.match(s.v, /barwyKoron/, `${pa.mesh.name}: paleta koron w etapie wierzchołków`);
    if (pa.meshGl) assert.ok(wgsl(pa.meshGl.material, pa.meshGl.geometry).f.length > 0, 'przebieg głębi');
  }
  // przełącznik barw to uniform — ten sam kod
  const przed = wgsl(drz.partie.at(-1).mesh.material, drz.partie.at(-1).mesh.geometry).f;
  drz.ustawBarwy(false);
  assert.equal(drz.U.uBarwy.value, 0);
  assert.equal(wgsl(drz.partie.at(-1).mesh.material, drz.partie.at(-1).mesh.geometry).f, przed);
});

test('drzewa z kartek: rekordy lasu → skala z wysokości źródła, przerzedzenie, znacznik boru; poziomy w rzucie ortho', async () => {
  const { THREE } = await srodowisko();
  const D = await import('../dema/budynki-miasta/drzewaLiscie3D.js');
  const zestaw = await zestawZastepczy(THREE);
  const drz = D.utworzDrzewaLiscie({ zestaw });
  // dwa źródła po 300 drzew (rekord lasy3D: x, y, z, kąt, skala, odcień, ziarno, rzadka)
  const zrodlo = (n, x0, rzadka) => {
    const rek = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) rek.set([x0 + (i % 20) * 7, Math.floor(i / 20) * 7, 0, i * 0.1, 1.1, 0.3, (i * 0.618) % 1, rzadka], i * 8);
    return rek;
  };
  drz.ustawRekordy([
    { rek: zrodlo(300, 0, 1), n: 300, wysokosc: 13, rzadka: 1.4 },
    { rek: zrodlo(300, 200, 0), n: 300, wysokosc: 20, rzadka: 1.4, iglaste: true }
  ]);
  assert.equal(drz.liczba(), 600);
  // kamera ortho z góry nad całym płatem: zoom 2 px/m < progu obrazków (7) — same obrazki, bez kartek
  const kam = new THREE.OrthographicCamera(-400, 400, 300, -300, 1, 5000);
  kam.coordinateSystem = THREE.WebGPUCoordinateSystem;     // jak po pierwszym rysunku WebGPURenderer (obcinanie w module)
  kam.position.set(200, 70, 1000); kam.up.set(0, 1, 0); kam.lookAt(200, 70, 0); kam.updateProjectionMatrix(); kam.updateMatrixWorld();
  const zmiany = drz.ustawWidok(kam, 600, 2);
  const st = drz.stats();
  assert.equal(st.obrazki, 600, 'wszystkie jako obrazki');
  assert.equal(st.lod0 + st.lod1, 0);
  assert.equal(zmiany, 600, 'pierwsze przypisanie — każde drzewo zmienia postać rzucającą cień');
  assert.equal(drz.ustawWidok(kam, 600, 2), 0, 'ten sam widok — bez zmian');
  const obr = drz.partie.at(-1), A = obr.dane;
  const wys = zestaw.manifest.odmiany.map((o) => o.wysokosc);
  let bor = 0, lisc = 0;
  for (let i = 0; i < obr.n; i++) {
    const o = i * 8, x = A[o], sk = A[o + 4], odc = A[o + 5], v = A[o + 7];
    const zrodloBoru = x >= 200;
    const h = zrodloBoru ? 20 : 13, rz = zrodloBoru ? 1 : 1.4;   // drugie źródło: rzadka = 0 — bez mnożnika
    const oczek = Math.min(1.5, Math.max(0.3, (h * 1.1) / wys[v])) * rz;
    assert.ok(Math.abs(sk - oczek) < 1e-5, `skala ${sk} ≠ ${oczek}`);
    if (zrodloBoru) { assert.ok(Math.abs(odc - 4.3) < 1e-5, 'znacznik boru w odcieniu'); bor++; } else { assert.ok(Math.abs(odc - 0.3) < 1e-5); lisc++; }
  }
  assert.equal(bor, 300); assert.equal(lisc, 300);
  // zoom ponad progiem kartek pełnych (10 px/m) — wszystko na lod0, obrazki puste
  drz.ustawWidok(kam, 600, 12);
  assert.equal(drz.stats().lod0, 600);
  assert.equal(drz.stats().obrazki, 0);
  // pojemność partii rośnie bez utraty rekordów
  assert.ok(drz.stats().pojemnosc >= 600 * 2);
});

test('kilka gatunków w jednym rysunku: karta dostaje rekordy pośrednie, a egzemplarze leżą ułożone odmianami', async () => {
  const { THREE } = await srodowisko();
  const D = await import('../dema/budynki-miasta/drzewaLiscie3D.js');
  const zestaw = await zestawZastepczy(THREE), geo = zestaw.geometrie.get('drzewo__buk-liscie-1__lod0');
  ['topola', 'swierk', 'krzew'].forEach((gatunek, i) => {
    zestaw.manifest.odmiany.push({ nazwa: gatunek, gatunek, wysokosc: [18, 17, 2][i], srodekObrazka: [0, 0, 5], bokObrazka: 18, lod: [0, 1].map((k) => ({ wezel: `drzewo__${gatunek}__lod${k}` })) });
    for (const k of [0, 1]) zestaw.geometrie.set(`drzewo__${gatunek}__lod${k}`, geo.clone());
  });
  const drz = D.utworzDrzewaLiscie({ zestaw }), rek = (n, x0) => { const r = new Float32Array(n * 8); for (let i = 0; i < n; i++) r.set([x0 + i, 0, 0, 0, 1, 0, (i * 0.618) % 1, 0], i * 8); return r; };
  // gatunki lasu w kolejności katalogu: kształt bez modelu (brzoza, sosna) to buk, podszyt to krzew
  drz.ustawRekordy([['topola', 7, 18], ['brzoza', 5, 12], ['swierk', 4, 15], ['podszyt', 6, 1.4], ['sosna', 3, 16]].map(([gatunek, n, wysokosc], i) => ({ gatunek, n, wysokosc, rek: rek(n, 100 * i), iglaste: gatunek === 'swierk' })));
  const kam = new THREE.OrthographicCamera(-400, 400, 300, -300, 1, 5000); kam.coordinateSystem = THREE.WebGPUCoordinateSystem; kam.position.set(200, 0, 1000); kam.lookAt(200, 0, 0); kam.updateProjectionMatrix(); kam.updateMatrixWorld();
  drz.ustawWidok(kam, 600, 12);
  const [L0, , obr] = drz.partie;
  assert.equal(drz.partie.length, 3, 'dwa poziomy kartek i obrazki, bez względu na liczbę gatunków'); assert.equal(L0.n, 25); assert.equal(obr.n, 0);
  const R = L0.mesh.geometry.indirect.array, adresy = L0.mesh.geometry.indirectOffset, ile = Array.from({ length: 6 }, (_, v) => R[5 * v + 1]);
  assert.equal(ile[0] + ile[1] + ile[2], 8, 'brzoza i sosna rysują się bukiem'); assert.deepEqual(ile.slice(3), [7, 4, 6]);
  assert.deepEqual(adresy, ile.map((n, v) => [n, v]).filter(([n]) => n).map(([, v]) => 20 * v), 'tylko odmiany, które coś rysują');
  let od = 0;
  for (let v = 0; v < 6; v++) {
    assert.equal(R[5 * v], 3); assert.equal(R[5 * v + 2], 3 * v, 'indeks odmiany'); assert.equal(R[5 * v + 4], od, 'pierwszy egzemplarz odmiany'); od += ile[v];
    for (let i = 0; i < ile[v]; i++) { const x = L0.dane[8 * (R[5 * v + 4] + i)], zrodlo = Math.floor(x / 100); assert.ok({ 3: [0], 4: [2], 5: [3] }[v]?.includes(zrodlo) ?? [1, 4].includes(zrodlo), `odmiana ${v} dostała drzewo ze źródła ${zrodlo}`); }
  }
  // siatka wspólna: numery wierzchołków każdej odmiany wskazują jej własny kawałek
  const I = L0.mesh.geometry.index; for (let i = 0; i < I.count; i++) assert.equal(Math.floor(I.getX(i) / 3), Math.floor(i / 3));
  assert.equal(L0.meshGl.geometry, L0.mesh.geometry, 'przebieg głębi bierze te same rekordy');
});

test('zestaw miasta na dysku: wszystkie gatunki, siatki w budżecie buka, barwa igieł równa średniej liści', { skip: !existsSync(MIASTO) && 'brak zestawu na dysku (nie ma go w gicie)' }, async () => {
  const man = JSON.parse(readFileSync(MIASTO, 'utf8')), D = await import('../dema/budynki-miasta/drzewaLiscie3D.js');
  assert.deepEqual([...new Set(man.odmiany.map((o) => o.gatunek))].sort(), [...new Set(Object.values(D.KSZTALT_GATUNKU))].sort());
  for (const o of man.odmiany) { assert.ok(o.lod[0].trojkaty <= 1300 && o.lod[1].trojkaty <= 400, `${o.nazwa}: ${o.lod.map((l) => l.trojkaty)}`); assert.ok(o.bokObrazka >= o.wysokosc * 0.99); }
  assert.equal(man.impostory.wys, man.odmiany.length * 3 * 128); assert.equal(man.atlas.wys, 2048);
  for (const p of [man.atlas.plik, man.impostory.plik, man.impostory.normalne, man.glb, man.kora.plik]) assert.ok(existsSync(MIASTO.replace('miasto.json', p)), p);
});

test('barwy koron na gruncie: opcja `barwyKoron` buduje WGSL z paletą, bez opcji kod gruntu bez palety', async () => {
  const { THREE, wgsl } = await srodowisko();
  const { utworzMaterialGruntu } = await import('../src/3d/miasto/gruntMiasta3D.js');
  const { RODZAJE } = await import('../src/game/cityPlan/grunt/przekroje.js');
  const g = new THREE.BufferGeometry();
  for (const [n, k] of [['position', 3], ['normal', 3], ['pow', 4], ['noc', 4]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
  const z = utworzMaterialGruntu({ rodzaje: RODZAJE, pokrycie: true, barwyKoron: true });
  assert.ok(z.U.pokrycie.uBarwyKoron, 'uniform przełącznika barw koron');
  assert.match(wgsl(z.material, g).f, /barwyKoron/);
  const bez = utworzMaterialGruntu({ rodzaje: RODZAJE, pokrycie: true });
  assert.ok(!bez.U.pokrycie.uBarwyKoron);
  assert.doesNotMatch(wgsl(bez.material, g).f, /barwyKoron/);
});

test('miasto na planecie: jasność liści idzie za lasem planety, poza nią nic się nie zmienia', async () => {
  const { THREE } = await srodowisko();
  const D = await import('../dema/budynki-miasta/drzewaLiscie3D.js'), biale = new THREE.Color(1, 0.87, 0.71), o = (z) => new THREE.Vector3(Math.sqrt(1 - z * z), 0, z);
  const drz = D.utworzDrzewaLiscie({ zestaw: await zestawZastepczy(THREE), doMiasta: new THREE.Matrix4() }), dawne = D.utworzDrzewaLiscie({ zestaw: await zestawZastepczy(THREE) });
  const jasnosc = (z, moc) => { drz.ustawSlonce(o(z), biale, moc); return drz.U.uJasnosc21.value.x; }, niebo = () => drz.U.uJasnosc21.value.x * drz.U.uNieboLisci.value;
  const wieczor = jasnosc(0.3, 3.18), n0 = niebo(), poludnie = jasnosc(0.8, 3.18), n1 = niebo(), noc = jasnosc(0.25, 0.5);
  assert.equal(drz.U.uLas21.value, 1); assert.ok(poludnie < wieczor * 0.9 && poludnie > wieczor * 0.8, 'w wysokim słońcu liść jest ciemniejszy'); assert.ok(Math.abs(n1 / n0 - 1) < 1e-6, 'światło nieba zostaje takie samo'); assert.ok(noc < wieczor && noc > wieczor * 0.8);
  let przed = jasnosc(0, 3.18); for (let z = 0.01; z <= 1; z += 0.01) { const v = jasnosc(z, 3.18); assert.ok(v <= przed + 1e-9 && przed - v < 0.02, 'bez skoków w ciągu dnia'); przed = v; }
  const u = dawne.U.uNieboLisci.value; dawne.ustawSlonce(o(0.8), biale, 3.18); assert.equal(dawne.U.uLas21.value, 0); assert.equal(dawne.U.uNieboLisci.value, u);
});
