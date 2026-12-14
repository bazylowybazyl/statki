// Cień ciał niebieskich 3D na okrętach i światło kadłuba (nowa gra, zadanie 2026-12-14): lustro CPU widoczności Słońca
// (`src/3d/slonce/cienCial.js` — umbra, półcień, antumbra, strona dzienna, pas zachodu, skala układu ×1 / ×10), tryb 3D
// `sunVisibility()` (bez trybu WGSL jak dawniej — bajt w bajt), WGSL materiału płyt z hakiem (`swiatloKadluba.js`).
import test from 'node:test';
import assert from 'node:assert/strict';

const THREE = await import('three/webgpu');
const TSL = await import('three/tsl');
const C = await import('../src/3d/slonce/cienCial.js');
const M = await import('../src/3d/sunShadowMask.js');
const { daneCialZKul } = await import('../src/gra/swiatlo/modul.js');
const { ATMOSFERY_PLANET } = await import('../src/data/atmosferyPlanet.js');

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
function nodeRenderer() {
  const r = new THREE.WebGPURenderer({ canvas });
  r.hasFeature = () => false;
  return r;
}
function zbuduj(material, geometry = new THREE.PlaneGeometry(), lights = [], renderer = nodeRenderer()) {
  const mesh = new THREE.Mesh(geometry, material);
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material;
  const ln = renderer.lighting.getNode(b.scene);
  ln.setLights(lights);
  b.lightsNode = ln;
  b.build();
  return { fs: b.fragmentShader, vs: b.vertexShader };
}

// ─── geometria testowa: Słońce w (0, 0, 0), Ziemia jak w grze (R ~ 37 800 j., atmosfera 4 · hs) ───────────────
const RS = 200000;
function stan(D, R = 37800, atm = null) {
  const a = atm ? Math.min(atm.grubosc, 4 * atm.hs) * R : 0;
  return {
    slonce: { x: 0, y: 0, z: 0, R: RS },
    ciala: [{ x: D, y: 0, z: 0, R, atm: a, tint: C.barwaZachodu(atm) }],
    n: 1
  };
}
const lum = (v) => C.luminancjaCpu(v);
const vis = (s, x, y, z = 0) => C.widocznoscSloncaCpu(x, y, z, s, [1, 1, 1]);

test('nakrycie tarcz: brzegi wzoru (rozłączne, zawarte, połowa)', () => {
  assert.equal(C.nakrycieTarczCpu(0.1, 0.1, 0.25), 0);
  assert.equal(C.nakrycieTarczCpu(0.1, 0.3, 0.05), 1);                // tarcza ciała większa, Słońce w środku — umbra
  assert.ok(Math.abs(C.nakrycieTarczCpu(0.1, 0.05, 0.0) - 0.25) < 1e-12); // antumbra: (b / a)²
  const pol = C.nakrycieTarczCpu(0.1, 10, 10);                          // półpłaszczyzna przez środek Słońca ~ połowa
  assert.ok(Math.abs(pol - 0.5) < 0.01, `pół: ${pol}`);
  // ciągłość na granicach przedziałów
  assert.ok(Math.abs(C.nakrycieTarczCpu(0.1, 0.06, 0.04 + 1e-9) - 0.36) < 1e-4);
  assert.ok(C.nakrycieTarczCpu(0.1, 0.06, 0.16 - 1e-9) < 1e-4);
});

for (const skala of [1, 10]) {
  test(`umbra, półcień i antumbra za planetą bez atmosfery (orbity ×${skala})`, () => {
    const D = 420000 * skala, R = 37800;
    const s = stan(D, R);
    // stożek umbry: wierzchołek za planetą w odległości L = D · R / (RS − R)
    const L = D * R / (RS - R);
    // tuż za planetą, na osi — pełny cień
    assert.equal(lum(vis(s, D + R * 1.5, 0)), 0);
    // strona dzienna (między Słońcem a planetą) — pełne słońce
    assert.deepEqual(vis(s, D - R * 1.5, 0), [1, 1, 1]);
    assert.deepEqual(vis(s, D - R * 1.2, R * 0.5), [1, 1, 1]);
    // półcień: idąc w bok od osi przy x = D + 2R widoczność rośnie monotonicznie od 0 do 1
    const x = D + 2 * R;
    let prev = -1, bylPolcien = false;
    for (let y = 0; y <= 3 * R; y += R / 40) {
      const v = lum(vis(s, x, y));
      assert.ok(v >= prev - 1e-9, `monotonicznie (y = ${y}): ${v} < ${prev}`);
      if (v > 0.02 && v < 0.98) bylPolcien = true;
      prev = v;
    }
    assert.ok(bylPolcien, 'jest pas półcienia');
    assert.ok(prev > 0.999, 'daleko od osi — pełne słońce');
    // granica umbry na osi = wierzchołek stożka (geometria): przed nim 0, za nim antumbra częściowa ≈ 1 − (b / a)²
    if (D + L < 1e9) {
      assert.equal(lum(vis(s, D + L * 0.9, 0)), 0);
      const xa = D + L * 1.6;
      const a = Math.asin(RS / xa), b = Math.asin(R / (xa - D));
      const v = lum(vis(s, xa, 0));
      assert.ok(v > 0 && v < 1, `antumbra częściowa: ${v}`);
      assert.ok(Math.abs(v - (1 - (b * b) / (a * a))) < 1e-9, `antumbra = 1 − (b/a)²: ${v}`);
    }
  });
}

test('pas zachodu: planeta z atmosferą barwi brzeg cienia na czerwono, ciało bez atmosfery — szaro', () => {
  const D = 420000;
  const s = stan(D, 37800, ATMOSFERY_PLANET.earth);
  const bez = stan(D, 37800, null);
  const x = D + 37800 * 2;
  let najcieplej = 0;
  for (let y = 0; y <= 37800 * 3; y += 300) {
    const v = vis(s, x, y);
    if (lum(v) > 0.02 && lum(v) < 0.95) najcieplej = Math.max(najcieplej, v[0] / Math.max(1e-6, v[2]));
    const w = vis(bez, x, y);
    assert.ok(Math.abs(w[0] - w[2]) < 1e-12, 'bez atmosfery — bez barwy');
  }
  assert.ok(najcieplej > 1.5, `czerwień w półcieniu: r / b = ${najcieplej}`);
  // atmosfera poszerza cień: punkt tuż poza półcieniem bez atmosfery jest przy atmosferze przygaszony
  const t = C.barwaZachodu(ATMOSFERY_PLANET.earth);
  assert.ok(t[0] >= t[1] && t[1] >= t[2], `barwa zachodu Ziemi ciepła: ${t}`);
  const tm = C.barwaZachodu(ATMOSFERY_PLANET.mars);
  assert.ok(tm[2] >= tm[0], `zachód Marsa chłodny: ${tm}`);
});

test('własna kula: punkt na powierzchni ciała (≤ 1,02 R) nie dostaje jego cienia', () => {
  const D = 420000, R = 37800;
  const s = stan(D, R);
  // nocna strona tuż przy powierzchni — bez cienia własnego (planeta liczy terminator sama)
  assert.deepEqual(vis(s, D + R * 1.01, 0), [1, 1, 1]);
  assert.equal(lum(vis(s, D + R * 1.1, 0)), 0);
});

test('dane ciał z mapy układu: grubość pierścienia powietrza, barwa zachodu, albedo (scena: y = −y gry)', () => {
  const d = daneCialZKul([{ id: 'sun', x: 0, y: 0, R: 200000 }, { id: 'earth', x: 100, y: 50, R: 37800 }, { id: 'mercury', x: 1, y: 2, R: 5000 }]);
  assert.equal(d.length, 2);
  assert.equal(d[0].y, -50);
  assert.ok(Math.abs(d[0].atm - 4 * 0.012 * 37800) < 1e-6);
  assert.equal(d[1].atm, 0);
  assert.ok(d[0].albedo[2] > d[0].albedo[0], 'Ziemia błękitna');
});

// ─── TSL ────────────────────────────────────────────────────────────────────────────────────────────
function materialOdbiorca() {
  const m = new THREE.MeshBasicNodeMaterial();
  m.colorNode = TSL.vec4(TSL.vec3(M.sunVisibility()), 1.0);
  return m;
}

test('bez trybu 3D (dema, inne strony): sunVisibility() = dawny wzór — WGSL bajt w bajt, bez uniformów cienia ciał', () => {
  M.ustawTrybCieniCial3D(false);
  const a = zbuduj(materialOdbiorca()).fs;
  const dawny = new THREE.MeshBasicNodeMaterial();
  dawny.colorNode = TSL.vec4(TSL.vec3(TSL.float(1.0).sub(M.sunShadowSample().x)), 1.0);
  const b = zbuduj(dawny).fs;
  assert.equal(a, b);
  assert.doesNotMatch(a, /asin|acos/);
});

test('tryb 3D: sunVisibility() liczy cień kul z pozycji względem oka (positionView, obrót kamery)', () => {
  M.ustawTrybCieniCial3D(true);
  try {
    const fs = zbuduj(materialOdbiorca()).fs;
    assert.match(fs, /asin/);
    assert.match(fs, /acos/);
    assert.match(fs, /cameraWorldMatrix/);
    assert.match(fs, /v_positionView|positionView/);
    assert.equal(M.trybCieniCial3D().tryb3D, true);
  } finally { M.ustawTrybCieniCial3D(false); }
});

test('płyty okrętów: dwa materiały (nowy / dawny) na jednym grafie z hakiem światła kadłuba; WGSL się buduje', async () => {
  const { ZasobyPlyt } = await import('../src/3d/okretySzkielet/partia.js');
  const { SWIATLO_KADLUBA } = await import('../src/3d/okretySzkielet/swiatloKadluba.js');
  const z = new ZasobyPlyt({ obiekty: 64, wektoryPbr: 16 });
  assert.notEqual(z.material, z.materialDawny);
  assert.equal(z.material.positionNode, z.materialDawny.positionNode, 'ten sam graf');
  assert.equal(z.material.setupLightingModel, z.materialDawny.setupLightingModel, 'ten sam hak');
  assert.match(z.material.customProgramCacheKey(), /swiatloKadluba:plyty/);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
  g.setAttribute('skinA', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
  g.setAttribute('skinB', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
  g.setAttribute('obj', new THREE.BufferAttribute(new Float32Array(3), 1));
  g.setAttribute('faza', new THREE.Float16BufferAttribute(new Uint16Array(12), 4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.45); sun.castShadow = true;
  const amb = new THREE.AmbientLight(0x1b2c80, 0.5);
  const { klonZHakami } = await import('../src/3d/okretySzkielet/swiatloKadluba.js');
  const m = klonZHakami(z.material);
  m.uniforms = { bazaOb: { value: 0 }, bazaMat: { value: 0 }, t: { value: 0 }, rmT: { value: new THREE.Matrix3() }, pm: { value: new THREE.Vector3() }, drgQ: { value: new THREE.Vector4() }, drgOs: { value: new THREE.Vector4() }, drgR: { value: new THREE.Vector4() } };
  const { fs } = zbuduj(m, g, [sun, amb]);
  assert.match(fs, /asin/);          // cień ciał
  assert.match(fs, /acos/);          // faza poświaty planety / nakrycie tarcz
  assert.match(fs, /vFaza/);         // faza krawędzi płyt (atrybut narożników)
  assert.ok(SWIATLO_KADLUBA.nowy.value === 1);
  // światła własne: siatka świateł (renderer gry — GridLighting „optIn”) za bramką ze zmiennej modelu światła
  assert.equal(m.gridLights, true);
  const { LightGrid, GridLighting } = await import('../src/3d/fx/lightGrid.js');
  const rg = nodeRenderer(); rg.lighting = new GridLighting(new LightGrid());
  const fsG = zbuduj(m, g, [sun, amb], rg).fs;
  assert.match(fsG, /gridItem/);
  assert.match(fsG, /kadlubBramkaSiatki/);
  // bramka przypisana PRZED pętlą świateł siatki (zmienna z modelu światła — pułapka 39)
  assert.ok(fsG.indexOf('kadlubBramkaSiatki =') >= 0 && fsG.indexOf('kadlubBramkaSiatki =') < fsG.indexOf('gridItem'), 'bramka przed pętlą');
});

test('faza krawędzi: pudełko — krawędzie twarde i wypukłe, odległość narożnika od krawędzi = wysokość trójkąta, ściany płaskie miękkie', async () => {
  const { fazaKrawedzi, FAZA_DUZO } = await import('../src/3d/okretySzkielet/fazaKrawedzi.js');
  const b = new THREE.BoxGeometry(10, 4, 2);
  const pos = b.attributes.position.array, nor = b.attributes.normal.array, idx = b.index.array;
  const F = fazaKrawedzi(pos, nor, idx);
  assert.equal(F.narozniki, idx.length);
  // 12 trójkątów × 3 krawędzie: przekątne ścian (6 × 2 = 12 połówek) miękkie, krawędzie pudełka (12 × 2 strony) twarde
  assert.equal(F.stat.krawedzieTwarde, 24);
  assert.equal(F.stat.wklesle, 0);
  // każda składowa: albo DUŻO we wszystkich narożnikach, albo (h, 0, 0) z h > 0
  for (let t = 0; t < idx.length / 3; t++) for (let e = 0; e < 3; e++) {
    const v = [0, 1, 2].map((q) => F.faza[(t * 3 + q) * 4 + e]);
    if (v[0] === FAZA_DUZO) assert.deepEqual(v, [FAZA_DUZO, FAZA_DUZO, FAZA_DUZO]);
    else { assert.ok(v[e] > 0); for (let q = 0; q < 3; q++) if (q !== e) assert.equal(v[q], 0); }
  }
  // rozindeksowanie zachowuje dane
  const p2 = F.rozindeksuj(pos, 3);
  assert.equal(p2.length, idx.length * 3);
  assert.equal(p2[3], pos[idx[1] * 3]);
});

test('faza krawędzi: wklęsła krawędź (litera L) bez fazy', async () => {
  const { fazaKrawedzi } = await import('../src/3d/okretySzkielet/fazaKrawedzi.js');
  // dwie ściany: podłoga (z = 0, normalna +z) i ściana (x = 0, normalna +x) — kąt wklęsły wzdłuż osi y
  const pos = new Float32Array([0, 0, 0, 5, 0, 0, 0, 5, 0,  0, 0, 0, 0, 5, 0, 0, 0, 5]);
  const nor = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1,  1, 0, 0, 1, 0, 0, 1, 0, 0]);
  const idx = new Uint32Array([0, 1, 2, 3, 4, 5]);
  const F = fazaKrawedzi(pos, nor, idx);
  assert.equal(F.stat.wklesle, 2);
});

test('faza krawędzi: krawędź bez sąsiada (szew płyt, cięcie naprawy, brzeg blachy) — bez fazy; float16 = float32', async () => {
  const { fazaKrawedzi, FAZA_DUZO, naF16 } = await import('../src/3d/okretySzkielet/fazaKrawedzi.js');
  // dwie płaskie płyty obok siebie (nie spawane — szew w x = 5)
  const pos = new Float32Array([0, 0, 0, 5, 0, 0, 0, 5, 0,  5.0001, 0, 0, 10, 0, 0, 5.0001, 5, 0]);
  const nor = new Float32Array(18); for (let i = 0; i < 6; i++) nor[i * 3 + 2] = 1;
  const F = fazaKrawedzi(pos, nor, new Uint32Array([0, 1, 2, 3, 4, 5]));
  assert.equal(F.stat.krawedzieTwarde, 0);
  assert.ok(F.faza.every((v, i) => i % 4 === 3 || v === FAZA_DUZO));
  // pudełko: float16 z szybkiej zamiany = dokładnie zaokrąglona wartość float32
  const b = new THREE.BoxGeometry(10, 4, 2);
  const G = fazaKrawedzi(b.attributes.position.array, b.attributes.normal.array, b.index.array);
  for (let i = 0; i < G.faza.length; i++) assert.equal(G.fazaH[i], THREE.DataUtils.toHalfFloat(G.faza[i]), `float16 ${G.faza[i]}`);
  assert.equal(naF16(4096), THREE.DataUtils.toHalfFloat(4096));
});
