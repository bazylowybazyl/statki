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

test('terminator: widoczność ciągła przez płaszczyznę terminatora (bez cięcia strony dziennej), także w powietrzu', () => {
  // krok mniejszy od tarczy Słońca (×10: 1,08° promienia) — gradient w pasie zachodu jest stromy, ale bez skoku
  for (const [D, atm, krok] of [[338028, null, 0.002], [10563380, ATMOSFERY_PLANET.earth, 0.0002]]) {
    const R = atm ? 37800 : 9000;
    const s = stan(D, R, atm);
    // punkt tuż nad powierzchnią (1,03 R) przesuwany przez płaszczyznę terminatora (x = D) wzdłuż okręgu
    const r = R * 1.03;
    let poprz = null;
    for (let k = -400; k <= 400; k++) {
      const kat = k * krok;                        // wokół terminatora
      const v = vis(s, D + r * Math.sin(kat), r * Math.cos(kat));
      if (poprz) for (let q = 0; q < 3; q++) assert.ok(Math.abs(v[q] - poprz[q]) < 0.05, `skok na terminatorze (${q}): ${poprz[q]} → ${v[q]} przy ${kat}`);
      poprz = v;
    }
  }
});

test('okręt nisko nad NOCNĄ stroną (0,5% R nad gruntem) — pełny cień; materiał powierzchni (wlasnaKula) — bez cienia własnej kuli', () => {
  const D = 420000, R = 37800;
  const s = stan(D, R);
  assert.equal(lum(vis(s, D + R * 1.005, 0)), 0);
  assert.equal(lum(vis(s, D + R * 1.1, 0)), 0);
  const v = C.widocznoscSloncaCpu(D + R * 1.005, 0, 0, s, [1, 1, 1], { wlasnaKula: 1.05 });
  assert.deepEqual(v, [1, 1, 1]);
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
  const z = new ZasobyPlyt({ obiekty: 64, wektoryPbr: 16, nowyWyglad: true });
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
  // Wąski trójkąt uproszczonego złomu może mieć narożnik lampy i dwa narożniki
  // pancerza. Przy MSAA środek piksela bywa daleko poza takim trójkątem.
  for (const nazwa of ['vPbrA', 'vPbrB', 'vPbrC']) {
    assert.match(fs, new RegExp('@interpolate\\(\\s*flat\\s*\\)\\s*' + nazwa + '\\b'), nazwa);
  }
  assert.match(fs, /@interpolate\(\s*perspective,\s*centroid\s*\)\s*vPlytaKolor/);
  assert.match(fs, /EmissiveColor = .*vPbrB\.xyz.*1\.0 - vPbrC\.z.*1\.0 - drobnyZlom/,
    'zasilanie odcięte w locie, żar krawędzi wygasa osobno z wielkością odłamka');
  assert.match(fs, /Roughness = .*drobnyZlom/, 'odległy złom ma rozproszony połysk');
  assert.ok(SWIATLO_KADLUBA.nowy.value === 1);
  // Planeta to nie punktowa lampa: jej połysk na płycie nie przekracza odbicia tarczy, a na krawędzi zostaje iskra jak od Słońca.
  // Bez tego pokład na łuku toru ringu był biały tam, gdzie odbijał środek Ziemi w kamerę.
  const odb = fs.indexOf('kadlubOdbicieTarczy = ');
  assert.ok(odb > 0 && /directSpecular = \( nodeVar\d+ \+ min\( \( directSpecular - nodeVar\d+ \), kadlubOdbicieTarczy \) \)/.test(fs.slice(odb)), 'połysk poświaty planety ograniczony jasnością jej tarczy');
  assert.match(fs.slice(odb), /kadlubOdbicieTarczy = mix\( kadlubOdbicieTarczy, max\( kadlubOdbicieTarczy, [^;]+kadlubMaskaKrawedzi \)/);
  assert.equal(SWIATLO_KADLUBA.granicaPoswiaty.value, 1);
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

test('kopia materiału z hakami niesie zwykłe pola three: mapę otoczenia, jej siłę i obrót, liczby i barwy', async () => {
  const { klonZHakami, zastosujSwiatloKadluba } = await import('../src/3d/okretySzkielet/swiatloKadluba.js');
  const m = zastosujSwiatloKadluba(new THREE.MeshStandardNodeMaterial(), { tag: 'proba' });
  m.envMap = new THREE.Texture(); m.envMapIntensity = 0.7; m.envMapRotation.set(0, 0.2, 1.1);
  m.roughness = 0.33; m.metalness = 0.9; m.color.set(0x336699); m.flatShading = true; m.uniforms = { a: { value: 1 } };
  const k = klonZHakami(m);
  assert.equal(k.envMap, m.envMap);
  assert.deepEqual([k.envMapIntensity, k.roughness, k.metalness, k.flatShading, k.color.getHex()], [0.7, 0.33, 0.9, true, 0x336699]);
  assert.ok(k.envMapRotation.equals(m.envMapRotation));
  k.envMapRotation.z = 2;
  assert.equal(m.envMapRotation.z, 1.1, 'obrót mapy każda kopia ma własny');
  assert.equal(k.gridLights, true);
  assert.equal(k.uniforms, undefined, 'wartości okrętu podaje właściciel kopii');
  assert.notEqual(k.uuid, m.uuid);
  assert.equal(k.customProgramCacheKey(), m.customProgramCacheKey(), 'ten sam program');
});

test('płyty odbijają otoczenie: każdy wygląd swoją mapę, jeden graf na wygląd, okręt w biegu bez budowy', async () => {
  const { atrapaGpu } = await import('./helpers/atrapaGpu.mjs');
  const { ZasobyPlyt, PartiePlyt } = await import('../src/3d/okretySzkielet/partia.js');
  const { wartosciDrgan } = await import('../src/3d/okretySzkielet/drganiaTSL.js');
  const { SWIATLO_KADLUBA } = await import('../src/3d/okretySzkielet/swiatloKadluba.js');
  const A = atrapaGpu(), renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  await renderer.init();
  const B = renderer.backend, buduj = B.createNodeBuilder, rysuj = B.draw;
  let budowy = 0, obiekty = [];
  B.createNodeBuilder = function (o, r) { if (o.name === 'płyty (wszystkie materiały)') budowy++; return buduj.call(this, o, r); };
  B.draw = function (ro, info) { obiekty.push(ro); return rysuj.call(this, ro, info); };
  // obie mapy tego samego rodzaju i z tymi samymi filtrami, jak w grze — three nie odróżnia ich w kluczu
  const mapa = (name) => Object.assign(new THREE.DataTexture(new Uint8Array(4 * 48 * 64), 48, 64), { name, mapping: THREE.CubeUVReflectionMapping,
    isPMREMTexture: true, pmremVersion: 1, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  const z = new ZasobyPlyt({ obiekty: 16, wektoryPbr: 16, nowyWyglad: true, envMap: mapa('studio'), envMapNowy: mapa('kosmos') });
  const g = new THREE.BoxGeometry(8, 6, 1), n = g.attributes.position.count, b4 = () => new Uint8Array(4 * n);
  const d = { klucz: 'test', M: { n: 1, rozmiar: [10], srodek: new Float32Array(3) }, glb: { partie: [{ material: { name: 'stal' }, pos: g.attributes.position.array,
    nor: g.attributes.normal.array, idx: g.index.array, obj: new Float32Array(n), col: b4(), skinA: b4(), skinB: b4() }] } };
  const scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(60, 1.6, 1, 500), okrety = [];
  kamera.position.z = 60; scena.add(new THREE.DirectionalLight());
  const dodaj = () => { const P = new PartiePlyt(z, d, wartosciDrgan(), null, { faza: false, naprawa: false }); okrety.push(P); scena.add(P.grupa); };
  const klatka = () => {
    budowy = 0; obiekty = [];
    renderer.render(scena, kamera);
    const mapy = okrety.map((P) => obiekty.find((ro) => ro.object === P.siatki[0]).getBindings().flatMap((q) => q.bindings)
      .filter((w) => w.isSampledTexture && w.texture.isPMREMTexture).map((w) => w.texture.name).join());
    return { budowy, mapy };
  };
  try {
    dodaj(); dodaj();
    assert.deepEqual(klatka(), { budowy: 1, mapy: ['kosmos', 'kosmos'] });
    for (const P of okrety) P.ustawWyglad(false);
    assert.deepEqual(klatka(), { budowy: 1, mapy: ['studio', 'studio'] }, 'dawny wygląd ma własny program z własną mapą');
    z.nowy = false; dodaj(); z.nowy = true; dodaj();
    assert.deepEqual(klatka(), { budowy: 0, mapy: ['studio', 'studio', 'studio', 'kosmos'] }, 'okręty z panelu flot');
    assert.deepEqual(A.zle, []);
    // siła łuny w nowym wyglądzie: wybór użytkownika 2026-12-22 („Mocniejsze”)
    assert.deepEqual([SWIATLO_KADLUBA.envOdb.value, SWIATLO_KADLUBA.envRozpr.value], [3, 3]);
  } finally { for (const P of okrety) P.zwolnij(); }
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

test('bez nowego wyglądu (dema): płyty i belki bez haka, cienia ciał, fazy i świateł siatki', async () => {
  const { ZasobyPlyt } = await import('../src/3d/okretySzkielet/partia.js');
  const { materialBelek } = await import('../src/3d/okretySzkielet/belki3D.js');
  const z = new ZasobyPlyt({ obiekty: 64, wektoryPbr: 16 });
  assert.equal(z.material, z.materialDawny);
  assert.notEqual(z.material.gridLights, true);
  assert.equal(Object.prototype.hasOwnProperty.call(z.material, 'setupLightingModel'), false);
  assert.equal(z.material.normalNode, null);
  const mb = materialBelek(null);
  const g = new THREE.BoxGeometry();
  const fs = zbuduj(mb, g).fs;
  assert.doesNotMatch(fs, /asin|kadlub/);
});

test('wybór ciał w aktualizujCienCial: odjęcie oka, sortowanie po rozmiarze kątowym, > 6 ciał, zerowanie miejsc, tarcze soczewki i ciała bez cienia w kadrze pominięte', () => {
  const S0 = { x: 0, y: 0, r: 200000 };
  // oko w (1e6, 0, 0): ciała między Słońcem a okiem (mogą zasłonić) i jedno daleko w bok (nie może)
  const kam = new THREE.PerspectiveCamera(); kam.position.set(1000000, 0, 500); kam.updateMatrixWorld();
  const D = new Float32Array(64 * 4), src = new Float32Array(64 * 3);
  const dodaj = (i, x, y, R, oś = 0) => { D.set([x, y, R, 1], i * 4); src.set([0, oś, 0], i * 3); };
  for (let k = 0; k < 8; k++) dodaj(k, 1000000 - 20000 - k * 1000, 0, 1000 + k * 300);   // 8 ciał między Słońcem a okiem
  dodaj(8, 1000000, 900000, 50000);                                                    // duże, ale daleko w bok
  dodaj(9, 1000000 - 30000, 0, 40000, 500);                                            // tarcza soczewki (oś ≠ środek)
  const C3 = { shaftDiscs: D, shaftDiscSrc: src, shaftDiscCount: 10, cameraPersp: kam, _sunShadowLight: null };
  C.ustawDaneCial([]);
  C.aktualizujCienCial(C3, S0, kam);
  const S = C.STAN_CIENIA;
  assert.equal(S.n, 6);
  assert.ok(S.stat.odrzucone >= 1, 'ciało w bok odrzucone');
  for (let q = 0; q < 5; q++) assert.ok(S.ciala[q].R / Math.abs(S.ciala[q].x - 1000000) >= S.ciala[q + 1].R / Math.abs(S.ciala[q + 1].x - 1000000) - 1e-9, 'malejąco');
  assert.ok(S.ciala.every((c) => c.R !== 40000 && c.R !== 50000), 'soczewka i ciało w bok poza listą');
  const u0 = C.cienCialUniforms.cialo[0].value;
  assert.ok(Math.abs(u0.x - (S.ciala[0].x - 1000000)) < 1e-6 && Math.abs(u0.z + 500) < 1e-6, 'względem oka');
  // jedno ciało → miejsca 1..5 wyzerowane
  C3.shaftDiscCount = 1; C.aktualizujCienCial(C3, S0, kam);
  assert.equal(S.n, 1);
  for (let q = 1; q < 6; q++) assert.equal(C.cienCialUniforms.cialo[q].value.w, 0);
});

test('lustro CPU nie zależy od kamery, a otoczenie oka rośnie z oddaleniem kamery (cień planety nie znika po oddaleniu)', () => {
  const S0 = { x: 0, y: 0, r: 200000 };
  const R = 37800, bx = 6400000;
  const D = new Float32Array(64 * 4), src = new Float32Array(64 * 3);
  D.set([bx, 0, R, 1], 0);
  // kamera daleko w bok od cienia (oko ~500 tys. j. od punktu w umbrze), near małe — ciało poza otoczeniem oka 60 tys. j.
  const kam = new THREE.PerspectiveCamera(); kam.position.set(bx + 2.2 * R, -400000, 300000); kam.near = 0.1; kam.updateMatrixWorld();
  const C3 = { shaftDiscs: D, shaftDiscSrc: src, shaftDiscCount: 1, cameraPersp: kam, _sunShadowLight: null };
  C.ustawDaneCial([]);
  C.aktualizujCienCial(C3, S0, kam);
  const S = C.STAN_CIENIA;
  assert.equal(S.n, 0, 'przy małym near ciało bez miejsca w shaderze (cień dalej niż otoczenie oka)');
  assert.equal(S.nWszystkich, 1);
  const v = C.widocznoscSloncaCpu(bx + 2.2 * R, 0, 0);
  assert.ok(C.luminancjaCpu(v) < 1e-6, `lustro w umbrze = 0 mimo kamery daleko (jest ${C.luminancjaCpu(v)})`);
  assert.ok(C.luminancjaCpu(C.widocznoscSloncaCpu(bx - 2.2 * R, 0, 0)) > 0.999, 'strona dzienna = 1');
  // kamera gry: near = 10% odległości oka od celu → otoczenie 3 × ta odległość obejmuje cień w kadrze
  kam.near = 50000; kam.updateMatrixWorld();
  C.aktualizujCienCial(C3, S0, kam);
  assert.equal(S.n, 1, 'oddalona kamera gry: ciało ma miejsce w shaderze');
  assert.ok(S.zasieg >= 1500000 - 1);
});

test('łuna mapy otoczenia: obrót y = elewacja − 49° kładzie łunę na kierunek światła (konwencja PMREMNode three)', () => {
  // three: odczyt mapy w kierunku R · (x, −y, z) (R z envMapRotation); łuna wypieczona na (cos 49°, 0, sin 49°)
  const e0 = Math.atan2(3000, 2600);
  for (const elDeg of [49.1, 30, 0, -30, -85]) {
    const el = elDeg * Math.PI / 180, R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, el - e0, 0.7));
    // kierunek świata, w którym widać łunę: R · flip(d) = f → d = flip(R⁻¹ f)
    const f = new THREE.Vector3(Math.cos(e0), 0, Math.sin(e0)).applyMatrix4(R.clone().invert());
    const d = new THREE.Vector3(f.x, -f.y, f.z);
    assert.ok(Math.abs(Math.asin(d.z) - el) < 1e-6, `elewacja łuny ${Math.asin(d.z) * 180 / Math.PI} ≠ ${elDeg}`);
    assert.ok(Math.abs(Math.atan2(d.y, d.x) - 0.7) < 1e-6, 'azymut za Słońcem');
  }
});

test('światła własne: tylko okręt w cieniu, gracz pierwszy, budżet lamp, lampa na płycie w locie gaśnie', async () => {
  const { krokSwiatel, SWIATLA_WLASNE, statSwiatelWlasnych } = await import('../src/3d/okretySzkielet/swiatlaWlasne.js');
  const { POZA_FLOAT, LOT_FLOAT } = await import('../src/okrety-szkielet/plyty/plyty.js');
  const { LightGrid } = await import('../src/3d/fx/lightGrid.js');
  // stan cienia: Słońce w (0, 0), ciało w (1e6, 0) R 40 000 — okręt za nim (1,1e6) w umbrze, drugi w słońcu (−1e6)
  const S = C.STAN_CIENIA;
  S.aktywny = true; S.wlaczony = true; S.slonce = { x: 0, y: 0, z: 0, R: 200000 };
  S.ciala[0] = { x: 1000000, y: 0, z: 0, R: 40000, atm: 0, tint: [1, 1, 1], albedo: [0.1, 0.1, 0.1], id: '' }; S.n = 1;
  // lustro CPU liczy po wszystkich ciałach klatki (niezależnie od kamery)
  S.wszystkie[0] = { x: 1000000, y: 0, z: 0, R: 40000, atm: 0, tint: [1, 1, 1] }; S.nWszystkich = 1;
  const okret = (x, nLamp) => {
    const n = 8, poza = new Float32Array(n * POZA_FLOAT), lot = new Float32Array(n * LOT_FLOAT);
    for (let o = 0; o < n; o++) { poza[o * POZA_FLOAT] = 1; poza[o * POZA_FLOAT + 5] = 1; poza[o * POZA_FLOAT + 10] = 1; }
    const grupaRodzic = { matrixWorld: new THREE.Matrix4().makeTranslation(x, 0, 0) };
    const grupa = { visible: true, parent: grupaRodzic, matrixWorld: new THREE.Matrix4().makeTranslation(x, 0, 0) };
    const lampy = Array.from({ length: nLamp }, (_, i) => ({ obj: i % n, x: i, y: 0, z: 2, nx: 0, ny: 0, nz: 1, rozm: 5, kol: [9, 8, 7], rodzaj: 'lampa' }));
    return { okret: {}, d: { obrys: { x0: -300, x1: 300 } }, rama: { pos: [0, 0, 0] }, partie: { lampy, poza, lot, grupa } };
  };
  const gracz = okret(1100000, 40), drugi = okret(1100000, 40), wSloncu = okret(-1000000, 40);
  drugi.partie.lot[3 * LOT_FLOAT + 7] = 1;                           // obiekt 3 w locie
  const swiat = { obrazy: [drugi, gracz, wSloncu], obrazGracza: () => gracz };
  const grid = new LightGrid(); grid.begin(1100000, 0);
  krokSwiatel(swiat, { grid, origin: { x: 1100000, y: 0 } });
  assert.equal(statSwiatelWlasnych.okrety, 2, 'okręt w słońcu bez lamp');
  assert.equal(grid.count, 2 * SWIATLA_WLASNE.lampNaOkret, 'budżet lamp na okręt');
  assert.ok(statSwiatelWlasnych.pominiete >= 1, 'lampa na płycie w locie zgaszona');
  assert.equal(grid.lights[0] + grid.originX, 1100000 + 0, 'gracz pierwszy (pierwsza lampa gracza w x = 0 obiektu)');
});

test('faza krawędzi: płyta dwustronna (kopia tylna) i krawędź z więcej niż dwoma trójkątami', async () => {
  const { fazaKrawedzi } = await import('../src/3d/okretySzkielet/fazaKrawedzi.js');
  // pudełko + kopia tylna jednej ściany (górnej): kopia nie jest sąsiadem — krawędzie górnej ściany zostają twarde
  const b = new THREE.BoxGeometry(10, 4, 2);
  const pos0 = Array.from(b.attributes.position.array), nor0 = Array.from(b.attributes.normal.array), idx0 = Array.from(b.index.array);
  const nV = pos0.length / 3;
  // ściana +y (indeksy trójkątów 6..11 w BoxGeometry: px, nx, py, …) — kopia z odwróconą normalną i nawinięciem
  const t0 = 2 * 6;
  for (let k = 0; k < 6; k++) { const v = idx0[t0 + k]; pos0.push(...pos0.slice(v * 3, v * 3 + 3)); nor0.push(-nor0[v * 3], -nor0[v * 3 + 1], -nor0[v * 3 + 2]); }
  for (let t = 0; t < 2; t++) idx0.push(nV + t * 3, nV + t * 3 + 2, nV + t * 3 + 1);
  const F = fazaKrawedzi(new Float32Array(pos0), new Float32Array(nor0), new Uint32Array(idx0));
  assert.ok(F.stat.krawedzieTwarde >= 24, `krawędzie pudełka dalej twarde: ${F.stat.krawedzieTwarde}`);
  // trzy płaty na jednej krawędzi (wachlarz): bez błędu, krawędź oceniona
  const pos = new Float32Array([0, 0, 0, 0, 0, 5, 5, 0, 0,  0, 0, 0, 0, 0, 5, 0, 5, 0,  0, 0, 0, 0, 0, 5, -5, -5, 0]);
  const nor = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0,  1, 0, 0, 1, 0, 0, 1, 0, 0,  0.7, -0.7, 0, 0.7, -0.7, 0, 0.7, -0.7, 0]);
  const G = fazaKrawedzi(pos, nor, new Uint32Array([0, 1, 2, 3, 4, 5, 6, 7, 8]));
  assert.equal(G.narozniki, 9);
});
