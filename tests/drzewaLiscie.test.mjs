// Drzewa z kartek (`dema/budynki-miasta/drzewaLiscie3D.js`) i barwy koron (`src/3d/miasto/barwyKoron.js`): materiały
// budują WGSL w Node (kartki, przebieg głębi, obrazki; grunt z barwami koron), rekordy lasu `lasy3D` → drzewa z kartek
// (skala z wysokości źródła, przerzedzenie, znacznik boru), poziomy szczegółu w rzucie ortho, przełącznik barw.
import test from 'node:test';
import assert from 'node:assert/strict';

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
    const oczek = Math.min(1.5, Math.max(0.6, (h * 1.1) / wys[v])) * rz;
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
