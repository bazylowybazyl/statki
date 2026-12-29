// HUTA — BATERIA, etap 0: WNĘTRZE KOMORY NA EGZEMPLARZE (jeden graf, jeden komplet pipeline'ów, wartości per kocioł).
//   • obraz komory: trzy egzemplarze (glin, stal, miedź) = te same materiały i geometrie stałe, ten sam WGSL (budowa w Node);
//     wartości egzemplarzy niezależne (węzeł czyta zestaw rysowanej siatki — `userData.wytop`), siatka bez stanu — domyślne;
//   • zestaw linii: osobny egzemplarz wartości (scena, kamera, stan kotła z kopii; metal linii własny), światło linii pod
//     kotłem czyta zestaw linii;
//   • gaz komory: kernele compute wspólne (liczba węzłów i kod niezależne od liczby pól), tekstury trwałe pola z kolejnymi
//     `id` (klucz pamięci grup wiązań three różny dla każdego pola), podpięcie pola przed dispatchem; obraz gazu — jeden
//     graf, tekstury i uniformy obiektu;
//   • pole puste się nie liczy (cisza z księgi masy → zerowanie i sen), powrót gazu bez starych danych.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
async function nodeRenderer() {
  const THREE = await import('three/webgpu');
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const build = (mesh) => {
    const b = renderer.backend.createNodeBuilder(mesh, renderer);
    b.material = mesh.material;
    b.scene = new THREE.Scene();
    b.camera = new THREE.PerspectiveCamera();
    b.context.material = mesh.material;
    b.build();
    return { vertex: b.vertexShader, fragment: b.fragmentShader };
  };
  const cs = (node) => { const b = renderer.backend.createNodeBuilder(node, renderer); b.build(); return b.computeShader; };
  return { THREE, renderer, build, cs };
}

test('egzemplarze/wnętrze komory: trzy kotły = te same materiały i geometrie stałe, ten sam WGSL; tablice ze stałą nazwą', async () => {
  const { THREE, build } = await nodeRenderer();
  const { createMeltChamber } = await import('../dema/ring-dzielnice/huta/wytop/komora.js');
  const { WytopObraz } = await import('../dema/ring-dzielnice/huta/wytop/obraz.js');
  const O = [2, 0, 1].map((metal, i) => new WytopObraz({ root: new THREE.Group(), sim: createMeltChamber({ seed: 7 + i, metal }) }));
  const n = O[0].meshes.length;
  for (const o of O) assert.equal(o.meshes.length, n);
  const shared = ['static', 'display', 'oxygen', 'ball', 'mass', 'thread', 'membrane'];
  for (let k = 0; k < n; k++) {
    // (taśma komory — zestaw `kit/tasmociag3d.js`: lekki materiał na wspólnym grafie, wartości w `material.uniforms`)
    const m0 = O[0].meshes[k].material;
    const m1 = O[1].meshes[k].material;
    if (m0.name === 'Tasmociag') assert.ok(m1.vertexNode === m0.vertexNode && m1.fragmentNode === m0.fragmentNode, 'taśma: wspólny graf');
    else assert.equal(m1, m0, `${O[0].meshes[k].name}: ten sam materiał`);
    assert.equal(O[2].meshes[k].material.fragmentNode, O[0].meshes[k].material.fragmentNode);
  }
  for (const key of shared) assert.equal(O[2][key].geometry, O[0][key].geometry, `${key}: geometria wspólna`);
  // zestawy wartości osobne, przypięte do każdej siatki egzemplarza
  assert.notEqual(O[0].U, O[1].U);
  for (const o of O) for (const m of o.meshes) assert.equal(m.userData.wytop, o.U);
  // WGSL: każdy materiał egzemplarza 1 i 2 = egzemplarz 0 (pełna budowa), tablice ze stałą nazwą (bez `NodeBuffer_<id>`)
  const seen = new Set();
  for (let k = 0; k < n; k++) {
    const name = O[0].meshes[k].material.name;
    if (seen.has(name)) continue;
    seen.add(name);
    const w0 = build(O[0].meshes[k]);
    const w1 = build(O[1].meshes[k]);
    assert.equal(w1.vertex, w0.vertex, `${name}: wierzchołki`);
    assert.equal(w1.fragment, w0.fragment, `${name}: fragment`);
    assert.ok(!/NodeBuffer_\d/.test(w0.vertex + w0.fragment), `${name}: bufory ze stałą nazwą`);
    if (name === 'WytopKula' || name === 'WytopMasa') assert.equal(build(O[2].meshes[k]).fragment, w0.fragment);
  }
  assert.ok(seen.size >= 12, `rodzaje materiałów: ${seen.size}`);
});

test('egzemplarze/wartości: węzeł czyta zestaw rysowanej siatki (wektory i tablice), zapis do A nie zmienia B, bez stanu — domyślne', async () => {
  const { THREE, build } = await nodeRenderer();
  const { createMeltChamber } = await import('../dema/ring-dzielnice/huta/wytop/komora.js');
  const { WytopObraz } = await import('../dema/ring-dzielnice/huta/wytop/obraz.js');
  const { wytopNodes, wytopStateOf } = await import('../dema/ring-dzielnice/huta/wytop/wspolneTSL.js');
  const N = wytopNodes();
  assert.equal(wytopNodes(), N, 'węzły raz na moduł');
  const A = new WytopObraz({ root: new THREE.Group(), sim: createMeltChamber({ seed: 3, metal: 0 }) });
  const B = new WytopObraz({ root: new THREE.Group(), sim: createMeltChamber({ seed: 4, metal: 1 }) });
  // budowa materiałów kuli i masy (bufory tablic uniformów powstają przy budowie grafu)
  build(A.ball);
  build(A.mass);
  A.U.ball.value.set(10, 0.5, 0.9, 12);
  B.U.ball.value.set(20, 1.5, 0.7, 40);
  N.ball.update({ object: A.ball });
  assert.equal(N.ball.value.x, 10);
  N.ball.update({ object: B.ball });
  assert.equal(N.ball.value.x, 20);
  assert.equal(A.U.ball.value.x, 10, 'zapis do B nie zmienia A');
  // barwy metalu: każdy kocioł swoje
  N.ramp2.update({ object: A.display });
  const rA = N.ramp2.value.clone();
  N.ramp2.update({ object: B.display });
  assert.notDeepEqual(N.ramp2.value.toArray(), rA.toArray(), 'stal i miedź: inne rampy żaru');
  // tablica (pole masy w leju): bufor węzła = tablica egzemplarza rysowanej siatki
  A.U.masa.array[5].set(9, 0.25, 0, 0);
  B.U.masa.array[5].set(3, 0.75, 0, 0);
  N.masa.update({ object: A.mass });
  assert.equal(N.masa.value[20], 9);
  N.masa.update({ object: B.mass });
  assert.equal(N.masa.value[20], 3);
  assert.equal(N.masa.value[21], 0.75);
  A.U.modes.array[1].set(0.1, 0.2, 0.3, 0.4);
  N.modes.update({ object: A.ball });
  assert.ok(Math.abs(N.modes.value[4] - 0.1) < 1e-7);
  // siatka bez stanu (ani na przodkach) — wartości domyślne (zera, strojenie z wartości początkowych), nie wyjątek
  const lone = new THREE.Mesh();
  N.ball.update({ object: lone });
  assert.deepEqual(N.ball.value.toArray(), [0, 0, 0, 0]);
  N.t1.update({ object: lone });
  assert.equal(N.t1.value.x, 0.5);
  // dziecko siatki bez własnego stanu bierze stan przodka
  const child = new THREE.Object3D();
  A.ball.add(child);
  assert.equal(wytopStateOf(child), A.U);
});

test('egzemplarze/linia: osobny zestaw wartości — scena, kamera i stan kotła z kopii, metal linii własny; kocioł i linia czytają zestaw linii', async () => {
  const { THREE, build } = await nodeRenderer();
  const { createMeltChamber } = await import('../dema/ring-dzielnice/huta/wytop/komora.js');
  const { WytopObraz } = await import('../dema/ring-dzielnice/huta/wytop/obraz.js');
  const W = await import('../dema/ring-dzielnice/huta/wytop/wspolneTSL.js');
  const { metalOf } = await import('../dema/ring-dzielnice/huta/wytop/metale.js');
  const { ZlozenieObraz } = await import('../dema/ring-dzielnice/huta/formowanie/obrazZlozenia.js');
  const { KociolObraz } = await import('../dema/ring-dzielnice/huta/kociol/obraz.js');
  const root = new THREE.Group();
  const K = new WytopObraz({ root, sim: createMeltChamber({ seed: 7, metal: 2 }) });       // kocioł z glinem
  const L = W.setLineMetal(W.createWytopValues(), metalOf(0));                             // linia ze stalą
  root.userData.wytop = L;
  K.U.cam.value.set(1, 2, 3);
  K.U.frame.value.set(0.25, 1234, 1.5, 0.01);
  K.U.ball.value.set(200, 1, 0.9, 77);
  K.U.fun.value.set(0, 0, 0.3, 0.8);
  K.U.t4.value.set(0.7, 1, 1, 1);
  K.U.sunDir.value.set(0, 1, 0);
  W.syncLineValues(L, K.U);
  for (const k of [...W.WYTOP_SCENA, ...W.WYTOP_KAMERA, ...W.WYTOP_KOCIOL_DLA_LINII]) assert.deepEqual(L[k].value.toArray(), K.U[k].value.toArray(), `${k}: kopia z kotła`);
  for (const k of W.WYTOP_METAL_LINII.filter((q) => q !== 'light')) assert.notDeepEqual(L[k].value.toArray(), K.U[k].value.toArray(), `${k}: metal linii (stal) ≠ metal kotła (glin)`);
  assert.deepEqual(L.ramp2.value.toArray(), metalOf(0).ramp[2]);
  // siatki linii i kotła czytają zestaw linii
  const z = new ZlozenieObraz({ root, U: L });
  assert.equal(z.mesh.userData.wytop, L);
  assert.equal(W.wytopStateOf(z.mesh), L);
  const LU = z.LU;
  const k1 = new KociolObraz({ root, numer: 1, metal: 2, line: { U: L, LU } });
  const k2 = new KociolObraz({ root, numer: 2, metal: 0, line: { U: L, LU } });
  assert.equal(k1.mesh.userData.wytop, L);
  assert.equal(k1.material, k2.material, 'kotły baterii: jeden materiał');
  const N = W.wytopNodes();
  N.ramp2.update({ object: k1.mesh });
  assert.deepEqual(N.ramp2.value.toArray(), metalOf(0).ramp[2], 'światło linii pod kotłem: paleta linii');
  N.ramp2.update({ object: K.ball });
  assert.deepEqual(N.ramp2.value.toArray(), metalOf(2).ramp[2], 'kula: paleta kotła');
  // ten sam graf otoczenia dla innego zestawu linii (graf na węzłach modułu)
  const z2 = new ZlozenieObraz({ root: new THREE.Group(), U: W.createWytopValues() });
  assert.equal(build(z2.mesh).fragment, build(z.mesh).fragment);
});

test('egzemplarze/gaz kernele: jeden komplet węzłów compute na preset niezależnie od liczby pól, tekstury trwałe z kolejnymi id, klucze grup wiązań różne, podpięcie pola', async () => {
  const { cs } = await nodeRenderer();
  const { GazSiatka, gazJadraStats } = await import('../dema/ring-dzielnice/huta/wytop/gazSiatka.js');
  const s0 = gazJadraStats();
  const G = [0, 1, 2].map(() => new GazSiatka({ preset: 0 }));
  const s1 = gazJadraStats();
  assert.ok(s1.rdzenie - s0.rdzenie <= 1, 'najwyżej jeden nowy rdzeń (preset oszczędny)');
  const kernels = G.map((g) => g.kernels);
  assert.equal(G[0].core, G[2].core);
  for (let i = 0; i < kernels[0].length; i++) {
    assert.equal(kernels[1][i].node, kernels[0][i].node, `${kernels[0][i].node.name}: ten sam węzeł`);
    assert.equal(kernels[2][i].node, kernels[0][i].node);
  }
  // czwarte pole nie dokłada węzłów; kod kerneli z budowy (wspólny) — jeden
  const before = gazJadraStats().kernele;
  new GazSiatka({ preset: 0 });
  assert.equal(gazJadraStats().kernele, before, 'liczba kerneli nie rośnie z liczbą pól');
  const code = cs(kernels[0][1].node);
  assert.equal(cs(kernels[2][1].node), code);
  // tekstury robocze wspólne, trwałe — każde pole swoje, z kolejnymi id (ten sam układ w bloku)
  assert.equal(G[1].velB, G[0].velB);
  assert.notEqual(G[1].velA, G[0].velA);
  const P = ['velA', 'denA', 'prsB', 'obrA', 'kol'];
  const lay = (g) => P.map((k) => g[k].id - g.velA.id).join(',');
  for (const g of G) assert.equal(lay(g), lay(G[0]), 'układ id tekstur trwałych');
  // klucz pamięci grup wiązań three (`Bindings._update`: Σ id · 10^k po teksturach grupy) — różny dla każdego pola
  for (const q of G[0].core.kernels) {
    const names = [...q.reads, q.writes].filter(Boolean);
    if (!names.some((k) => P.includes(k) || k === 'obrB')) continue;
    for (const perm of [names, [...names].reverse()]) {
      const keys = G.map((g) => perm.reduce((a, k) => a * 10 + g[k].id, 0));
      assert.equal(new Set(keys).size, G.length, `${q.node.name}: klucze ${keys.join(' / ')}`);
    }
  }
  // podpięcie: węzły bazowe tekstur i uniformy pola (uchwyty), tablice źródeł
  const C = G[0].core;
  C.bind(G[1]);
  assert.equal(C.TS.velA.value, G[1].velA);
  assert.equal(C.TW.denA.value, G[1].denA);
  assert.equal(C.TS.kol.value, G[1].kol);
  assert.equal(C.N.k.value, G[1].U.k.value);
  assert.equal(C.N.srcA.array, G[1].U.srcA.array);
  G[1].U.seed.value = 77;
  C.bind(G[2]);
  assert.equal(C.TS.velA.value, G[2].velA);
  assert.notEqual(C.N.seed.value, 77);
  C.bind(G[1]);
  assert.equal(C.N.seed.value, 77);
  // lista kroku: kernel obrazu stanu pola (preset bez przenikania — zawsze obrA)
  assert.equal(C.stepList(1)[C._imageAt], C.kObrazA);
  // pamięć: trwałe pola + robocze wspólne = pole liczone samodzielnie
  assert.equal(G[0].ownBytes + G[0].sharedBytes, G[0].bytes);
});

test('egzemplarze/gaz obraz: jeden graf marszu i drgania, tekstury i uniformy obiektu — siatka pola A czyta pole A', async () => {
  const { THREE, build } = await nodeRenderer();
  const { GazSiatka } = await import('../dema/ring-dzielnice/huta/wytop/gazSiatka.js');
  const { GazObraz, gazObrazWspolne } = await import('../dema/ring-dzielnice/huta/wytop/gazObraz.js');
  const A = new GazObraz({ grid: new GazSiatka({ preset: 1 }) });
  const B = new GazObraz({ grid: new GazSiatka({ preset: 1 }) });
  assert.equal(A.front.material, B.front.material);
  assert.equal(A.heat.material, B.heat.material);
  assert.equal(A.front.geometry, B.front.geometry);
  assert.equal(build(B.front).fragment, build(A.front).fragment);
  assert.equal(build(B.heat).fragment, build(A.heat).fragment);
  const R = gazObrazWspolne(A.grid);
  R.T.obrA.update({ object: B.front });
  assert.equal(R.T.obrA.value, B.grid.obrA);
  R.T.obrB.update({ object: A.back });
  assert.equal(R.T.obrB.value, A.grid.obrB);
  R.T.kol.update({ object: B.heat });
  assert.equal(R.T.kol.value, B.grid.kol);
  R.T.obrA.update({ object: new THREE.Mesh() });
  assert.ok(R.T.obrA.value && R.T.obrA.value.isTexture, 'bez stanu — tekstura zastępcza');
  A.frame({ cam: [10, 2400, 0], alpha: 0.5, frame: 1, body: [0, 0, 0, 200, 200], on: true });
  B.frame({ cam: [-30, 900, 5], alpha: 0.5, frame: 1, body: [0, 0, 0, 0, 0], on: true });
  R.N.cam.update({ object: A.front });
  assert.equal(R.N.cam.value.y, 2400);
  R.N.body.update({ object: B.front });
  assert.equal(R.N.body.value.y, -1e6, 'pole B bez bryły');
  R.N.seg.update({ object: A.front });
  assert.equal(R.N.seg.array, A.U.seg.array);
});

test('egzemplarze/gaz pusty: pole bez gazu w księdze zeruje się i zasypia (bez kroku i rysunku), gaz w księdze trzyma krok, powrót od zera', async () => {
  const { THREE } = await nodeRenderer();
  const { createWytopGaz, GAZ_SLEEP_AFTER } = await import('../dema/ring-dzielnice/huta/wytop/gazKrok.js');
  const { GAZ_IN, GAZ_IN_N } = await import('../dema/ring-dzielnice/huta/wytop/gaz.js');
  const calls = [];
  let cols = 0;
  const R = {
    backend: {},
    compute(list) { calls.push((Array.isArray(list) ? list : [list]).map((n) => n.name)); },
    getArrayBufferAsync: async () => new ArrayBuffer(cols * 16)
  };
  const fx = [];
  const Core = { renderer: R, scene: { add() {}, remove() {} }, addFxStep(s) { fx.push(s); }, setDistortLayerActive() {} };
  const gaz = createWytopGaz(Core, { root: new THREE.Group(), preset: 0 });
  cols = gaz.grid.cols;
  const inp = new Float32Array(GAZ_IN_N);
  inp[GAZ_IN.dt] = 1 / 60;
  const step = () => gaz.stepNow(inp);
  const frame = () => gaz.frame({ cam: [0, 2400, 0], alpha: 1, frame: 0, body: [0, 0, 0, 0, 0], on: true });
  const isStep = (c) => c[0] === 'gazWiry';
  const isZero = (c) => c.every((n) => n.startsWith('gazZeruj'));
  // emisja → krok pola
  inp[GAZ_IN.emitT] = 0.4;
  inp[GAZ_IN.gasAirT] = 2;
  for (let k = 0; k < 30; k++) step();
  assert.ok(calls.filter(isStep).length === 30 && !gaz.asleep);
  frame();
  assert.ok(gaz.image.front.visible, 'gaz rysowany');
  // bez emisji, ale gaz w komorze wg księgi (> 0,05 t) — pole liczy się dalej (rozwiewanie)
  inp[GAZ_IN.emitT] = 0;
  calls.length = 0;
  for (let k = 0; k < (GAZ_SLEEP_AFTER + 2) * 60; k++) step();
  assert.equal(calls.filter(isStep).length, (GAZ_SLEEP_AFTER + 2) * 60, 'gaz w księdze: krok co krok');
  // księga: gaz rozwiany → po ciszy pole zeruje się RAZ i zasypia; dalej bez dispatchy i bez rysunku
  inp[GAZ_IN.gasAirT] = 0.01;
  calls.length = 0;
  for (let k = 0; k < (GAZ_SLEEP_AFTER + 3) * 60; k++) step();
  const zeroAt = calls.findIndex(isZero);
  assert.ok(zeroAt > 0 && gaz.asleep, 'zerowanie i sen');
  assert.equal(calls.filter(isZero).length, 1, 'zerowanie raz');
  assert.equal(calls.slice(zeroAt + 1).length, 0, 'uśpione pole nie kosztuje dispatchy');
  assert.ok(Math.abs(calls.filter(isStep).length - GAZ_SLEEP_AFTER * 60) <= 2, `kroki do zaśnięcia: ${calls.filter(isStep).length}`);
  frame();
  assert.ok(!gaz.image.front.visible && !gaz.image.back.visible, 'uśpione pole się nie rysuje');
  assert.equal(gaz.stats.mass, 0);
  // powrót gazu: pierwszy dispatch to krok na wyzerowanym polu (bez starych danych), rysunek wraca
  calls.length = 0;
  inp[GAZ_IN.emitT] = 0.2;
  step();
  assert.ok(!gaz.asleep && calls.length >= 1 && isStep(calls[0]), 'krok od razu po emisji');
  frame();
  assert.ok(gaz.image.front.visible);
  // kernele rozgrzane raz: krok efektów z `warm` (puste dispatche + zerowanie)
  assert.equal(fx.length, 1);
  calls.length = 0;
  fx[0].warm({ renderer: R });
  assert.ok(calls.some((c) => c.includes('gazSonda')) && calls.some(isZero) && gaz.warmed);
});

test('egzemplarze/obraz: siatki bez treści nie rysują się (partie bez instancji, błyski bez żywego błysku), A/B `cullEmpty`', async () => {
  const { THREE } = await nodeRenderer();
  const { createMeltChamber } = await import('../dema/ring-dzielnice/huta/wytop/komora.js');
  const { WytopObraz } = await import('../dema/ring-dzielnice/huta/wytop/obraz.js');
  const sim = createMeltChamber({ seed: 7, metal: 0 });
  const o = new WytopObraz({ root: new THREE.Group(), sim });
  const fa = { alpha: 1, cam: [0, 2400, 0], pxK: 1200, ppuBall: 1, minPx: 1.5, viewW: 1600, viewH: 900 };
  o.apply(sim.view);
  o.frame(fa);
  assert.equal(o.drops.mesh.visible, sim.view.nKrople > 0);
  assert.equal(o.sparks.mesh.visible, sim.view.nIskry > 0);
  let seenGrains = false;
  for (let k = 0; k < 60 * 20 && !seenGrains; k++) { sim.step(1 / 60); if (sim.view.nZiarna > 0) seenGrains = true; }
  o.apply(sim.view);
  o.frame(fa);
  assert.ok(seenGrains && o.grains.mesh.visible, 'ziarna w partii — rysowane');
  assert.equal(o.flashes.mesh.visible, false, 'bez żywego błysku');
  o.cullEmpty = false;
  o.apply(sim.view);
  o.frame(fa);
  assert.ok(o.flashes.mesh.visible && o.drops.mesh.visible, 'A/B: rysowanie jak przed etapem 0');
});

test('egzemplarze/ruda (etap 5b): obraz rudy i pył — materiały raz na moduł, partia stanowisk: ten sam kod przy każdej budowie grafu', async () => {
  const { THREE, build } = await nodeRenderer();
  const { createStationGeometry } = await import('../dema/ring-dzielnice/huta/ruda/geometria.js');
  const { TUNE } = await import('../dema/ring-dzielnice/huta/ruda/stanowisko.js');
  const { RudaObraz, RudaPartia, rudaMaterials, rudaSlotMaterials } = await import('../dema/ring-dzielnice/huta/ruda/obraz.js');
  const { RudaPyl, RudaPylPartia, pylMaterial } = await import('../dema/ring-dzielnice/huta/ruda/pyl.js');
  const geo = createStationGeometry();
  const layout = { movingLen: (TUNE.bodiesHold + TUNE.pipeCap + 2000) * 12 };
  const a = new RudaObraz({ root: new THREE.Group(), geo, tune: TUNE, sunDir: new THREE.Vector3(0, 1, 0), layout });
  const pa = new RudaPyl({ bgGroup: a.bgGroup, fgGroup: a.fgGroup });
  assert.equal(a.mats, rudaMaterials(), 'materiały stanowiska = materiały modułu');
  assert.equal(pa.material, pylMaterial());
  // partia: dwie partie (np. dwie strony) — te same materiały wariantu partii; kod WGSL powtarzalny (pułapki 25, 35)
  const P1 = new RudaPartia({ root: new THREE.Group(), geo, caps: { fg: 100, bg: 100 } });
  const P2 = new RudaPartia({ root: new THREE.Group(), geo, caps: { fg: 100, bg: 100 } });
  const D1 = new RudaPylPartia({ bgGroup: P1.bgGroup, fgGroup: P1.fgGroup });
  assert.equal(P1.mats, rudaSlotMaterials());
  assert.equal(P2.grids.hold.meshes[0].mesh.material, P1.grids.bunker.meshes[3].mesh.material, 'stos zasieku i ładowni: jeden materiał');
  const w1 = build(P1.grids.hold.meshes[0].mesh);
  const w2 = build(P2.grids.bunker.meshes[1].mesh);
  assert.equal(w2.vertex, w1.vertex);
  assert.equal(w2.fragment, w1.fragment);
  const d1 = build(D1.sets.bg.mesh);
  const d2 = build(new RudaPylPartia({ bgGroup: P2.bgGroup, fgGroup: P2.fgGroup }).sets.fg.mesh);
  assert.equal(d2.vertex, d1.vertex);
  // wariant partii ≠ graf stanowiska (osobny pipeline budowany raz), graf stanowiska bez tablicy stanowisk
  const ws = build(a.hold.underMesh);
  assert.ok(!/rudaSlots/.test(ws.vertex));
});

test('egzemplarze/ruda w komorze (K2-W, W3): boksyt w kotle glinu — światło robocze na rudzie odbarwione (`mlook.w`), stal i miedź bez zmian (w = 0, barwy rudy z tabeli); kula, światło kuli i zatoki bez zmian', async () => {
  const { THREE, build } = await nodeRenderer();
  const { createMeltChamber } = await import('../dema/ring-dzielnice/huta/wytop/komora.js');
  const { WytopObraz } = await import('../dema/ring-dzielnice/huta/wytop/obraz.js');
  const { METALE } = await import('../dema/ring-dzielnice/huta/wytop/metale.js');
  const { ORES } = await import('../dema/ring-dzielnice/huta/ruda/rudy.js');
  const O = [0, 1, 2].map((metal, i) => new WytopObraz({ root: new THREE.Group(), sim: createMeltChamber({ seed: 3 + i, metal }) }));
  // stal i miedź: w = 0 — mix(dcol, szarość, 0) = dcol (piksel w piksel jak przed zmianą); glin: wartość z tabeli metali
  assert.equal(O[0].U.mlook.value.w, 0);
  assert.equal(O[1].U.mlook.value.w, 0);
  assert.equal(O[2].U.mlook.value.w, METALE[2].look[3]);
  assert.ok(METALE[2].look[3] > 0.5 && METALE[2].look[3] <= 1, 'boksyt: światło robocze na rudzie wyraźnie odbarwione');
  for (const [k, o] of O.entries()) {
    const ore = ORES[METALE[k].ore];
    assert.deepEqual(o.U.shade1.value.toArray(), Array.from(ore.shades[1]), 'albedo rudy z tabeli rud (bez zmian)');
    // reszta wyglądu metalu bez zmian (kula: przygaszenie, lustro, kożuch)
    assert.deepEqual(o.U.mlook.value.toArray().slice(0, 3), Array.from(METALE[k].look).slice(0, 3));
  }
  // lustro CPU wzoru shadera: przy w = 0 światło robocze rudy = dcol dokładnie (IEEE: a·1 + b·0 = a)
  const dcol = [0.1653, 0.353, 0.4027];
  const l = 0.2126 * dcol[0] + 0.7152 * dcol[1] + 0.0722 * dcol[2];
  for (let i = 0; i < 3; i++) assert.equal(dcol[i] * (1 - 0) + l * 0, dcol[i]);
  // jeden graf: WGSL ziaren taki sam w trzech kotłach (wartość w uniformie obiektu)
  const w0 = build(O[0].grains.mesh);
  assert.equal(build(O[2].grains.mesh).fragment, w0.fragment);
  assert.ok(!/NaN|undefined/.test(w0.fragment));
});
