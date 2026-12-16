// PROMIENIE WYBUCHU REAKTORA i jego ŚWIATŁO NA KADŁUBACH: przesunięcie alfy za wybuchem i jego odczyt (także przez znaczniki
// Słońca), siła w czasie, wybór źródła bez skoku, rzut, zero przy braku wybuchu, WGSL kerneli i „uber” budowany w Node bez GPU.
// node --test tests/promienieWybuchu.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.window = globalThis.window || {};
const THREE = await import('three/webgpu');
const W = await import('../src/3d/slonce/slonceWybory.js');
const P = await import('../src/3d/wybuchReaktora/promienieProfil.js');
const { PROMIENIE_MASKA, utworzKwadPromieni, zbudujPromienieWybuchu } = await import('../src/3d/wybuchReaktora/promienie.tsl.js');
const { utworzBlaskSlonca, zbudujSondeSlonca } = await import('../src/3d/slonce/blaskSlonca.js');
const { zbudujSmugiSlonca } = await import('../src/3d/slonce/smugiSlonca.js');
const { createPostUniforms, createUberPost, hdrBezpieczny } = await import('../src/3d/tsl/postGry.js');
const { wybuchDoTestow, STROJENIE, czasDoBlysku } = await import('../src/3d/wybuchReaktora/fable/index.js');
const S = await import('../src/3d/okretySzkielet/swiatloKadluba.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false; renderer.highPrecision = true;
function buildFrag(material) {
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(new THREE.PlaneGeometry(), material), renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material; b.build();
  return b.fragmentShader;
}
const buildCompute = (node) => { const b = renderer.backend.createNodeBuilder(node, renderer); b.build(); return b.computeShader; };

test('przesunięcie alfy: kto stoi przed wybuchem zasłania, reszta nie; znaczniki Słońca po odczycie jak bez wybuchu', () => {
  const q = W.PRZESUNIECIE_WYBUCHU;
  for (const a of [1, 2.5, 6]) assert.equal(W.zaWybuchem(a), 0, `nieprzezroczysty przed wybuchem (alfa ${a})`);
  for (const a of [1 - q, 4 - q, 1 + 7 - q, W.ZNACZNIK_PUSTKI - q, W.ZNACZNIK_TARCZY - q, W.ZNACZNIK_PUSTKI]) assert.equal(W.zaWybuchem(a), 1, `za wybuchem (alfa ${a})`);
  for (const a of [1, 1.7, W.ZNACZNIK_PUSTKI, W.ZNACZNIK_TARCZY, -60]) {
    assert.equal(W.bezPrzesuniecia(a, false), a, 'bez wybuchu — ta sama liczba');
    assert.ok(Math.abs(W.bezPrzesuniecia(a - q, true) - a) < 1e-9, 'za wybuchem — przesunięcie odjęte');
  }
  assert.equal(W.bezPrzesuniecia(1, true), 1, 'zasłona przed wybuchem zostaje zasłoną Słońca');
  assert.equal(W.pustkaZAlfy(W.bezPrzesuniecia(W.ZNACZNIK_PUSTKI, true)), 1, 'niebo poza kwadem dalej puste');
  assert.equal(W.pustkaZAlfy(W.bezPrzesuniecia(1 - q, true)), 0, 'planeta za wybuchem dalej zasłania Słońce');
});

test('kwad znacznika: zmienia tylko alfę, test głębi bez zapisu, po warstwach wybuchu', () => {
  const s = utworzKwadPromieni(), m = s.material;
  assert.deepEqual([m.blendSrc, m.blendDst, m.blendSrcAlpha, m.blendDstAlpha], [THREE.ZeroFactor, THREE.OneFactor, THREE.OneFactor, THREE.OneFactor]);
  assert.ok(m.depthTest && !m.depthWrite && m.transparent && m.forceSinglePass && !s.visible);
  assert.ok(wybuchDoTestow().siatki.every((x) => x.renderOrder < s.renderOrder));
  assert.match(buildFrag(m), new RegExp(`-${W.PRZESUNIECIE_WYBUCHU}\\.0`));
});

test('wybór źródła: pierwszy od razu, zmiana przez zero bez skoku, zniknięcie gasi', () => {
  const X = { klucz: -1, sila: 0 }, dt = 1 / 60;
  P.przejscieZrodla(X, 2, dt); assert.deepEqual(X, { klucz: 2, sila: 1 });
  let prev = 1, przez0 = false;
  for (let i = 0; i < 60; i++) {
    const k = X.klucz; P.przejscieZrodla(X, 4, dt);
    assert.ok(Math.abs(X.sila - prev) <= dt / P.PROMIENIE_TUNE.przejscie + 1e-9);
    if (X.klucz !== k) { przez0 = true; assert.equal(X.sila, 0); }
    prev = X.sila;
  }
  assert.ok(przez0 && X.klucz === 4 && X.sila === 1);
  P.przejscieZrodla(X, -1, dt); assert.deepEqual(X, { klucz: -1, sila: 0 });
});

test('rzut źródła: zasięg w długościach okrętu, gaśnie za kadrem, za okiem i przy źródle zalewającym kadr', () => {
  const o = { x: 0, y: 0, l: 0, R: 0, kraw: 0 }, r = (...a) => ({ ...P.rzutZrodla(...a, o) });
  const a = r(0, 0, 6000, 600, 0.5, 0.5, 16 / 9), b = r(0, 0, 12000, 600, 0.5, 0.5, 16 / 9);
  assert.equal(a.kraw, 1); assert.ok(Math.abs(a.l - 2 * b.l) < 1e-12 && Math.abs(a.R - 2 * b.R) < 1e-12);
  assert.equal(r(0, 0, -6000, 600, 0.5, 0.5, 16 / 9).kraw, 0);
  assert.equal(r(40000, 0, 6000, 600, 0.5, 0.5, 16 / 9).kraw, 0);
  assert.equal(r(0, 0, 150, 600, 0.9, 0.5, 16 / 9).kraw, 0);
  let p = Infinity; for (let x = 0; x <= 9; x += 0.05) { const m = P.mgielkaWybuchu(x, 2, x); assert.ok(m <= p + 1e-12); p = m; } assert.ok(p < 1e-9);
});

const rodzic = () => { const r = new THREE.Object3D(); r.position.set(5.2e6, -3.1e6, 0); r.updateMatrixWorld(true); return r; };
const kam = () => { const k = new THREE.PerspectiveCamera(50, 16 / 9, 1, 1e6); k.position.set(5.2e6, -3.1e6 - 3000, 3600); k.lookAt(5.2e6, -3.1e6, 0); k.updateMatrixWorld(true); return k; };
const egzemplarz = () => { const w = wybuchDoTestow(rodzic()); w.Core3D = { frameNowMs: () => 0, composerTarget: { height: 1440 } }; w.kwad = utworzKwadPromieni(); w.grupa.add(w.kwad); return w; };

test('zgłoszenie w czasie: przed błyskiem słabiej niż w błysku, na końcu zero; wyłączone i bez wybuchu — nic', () => {
  const w = egzemplarz(), k = kam(), poczatek = [100, 50, 0], K = { t: 0, kamera: k, poczatek }, bl = czasDoBlysku(600);
  w.start({ x: 120, y: 40, z: 10, vx: 3, L: 600, t0: 10, ziarno: 0.3 });
  const chwila = (s) => { K.t = 10 + s; w.klatka(K); return { on: w.promienie.on, j: w.promienie.jasne, n: w.nKadlubow, m: w.nKadlubow ? Math.max(w.kadluby[4], w.kadluby[5], w.kadluby[6]) : 0, kwad: w.kwad.visible }; };
  const kula = chwila(bl - 0.3), blysk = chwila(bl + 0.1), plateau = chwila(bl + 2), chmura = chwila(bl + 6.5), kon = chwila(bl + 12.2);
  assert.ok(kula.on && kula.j > 0.1 && blysk.j > 0 && plateau.j > 0.1 && chmura.j > 0.1);
  assert.ok(blysk.m > plateau.m && plateau.m > chmura.m && chmura.m > 0 && kula.m < 0.35 * blysk.m, 'światło na burtach: błysk najmocniejszy');
  assert.ok(!kon.on && !kon.kwad && kon.n === 0);
  let p = chwila(0).j; for (let s = 0; s < bl + 12.5; s += 0.01) { const j = chwila(s).j; assert.ok(Math.abs(j - p) < 0.15, `skok siły w ${s.toFixed(2)} s`); p = j; }
  chwila(bl + 1); const r = w.promienie;
  assert.ok(Math.abs(r.x - (5.2e6 + 120 + 3 * (bl + 1))) < 0.5 && Math.abs(r.y - (-3.1e6 + 40)) < 0.5 && r.L === 600);
  assert.ok(Math.abs(Math.max(...r.barwa) - 1) < 1e-6 && r.zal.every(Number.isFinite));
  w.ustawPromienie('wylaczone'); const z = chwila(bl + 1); assert.ok(!z.on && !z.kwad && z.n === 1, 'wyłączone promienie zostawiają światło na kadłubach');
  w.ustawPromienie('mocne'); const m = chwila(bl + 1); w.ustawPromienie('zwykle'); assert.ok(m.j > chwila(bl + 1).j);
  w.wyczysc(); assert.ok(!w.promienie.on && !w.kwad.visible && w.nKadlubow === 0);
});

test('dwa światła na kadłubach: z trzech wybuchów zostają najmocniejsze; n = 0 gasi uniformy', () => {
  const w = egzemplarz(), k = kam(), bl = czasDoBlysku(600);
  w.start({ x: 0, y: 0, z: 0, L: 600, t0: 0 }); w.start({ x: 500, y: 0, z: 0, L: 600, t0: 5 }); w.start({ x: 900, y: 0, z: 0, L: 600, t0: 6 });
  w.klatka({ t: 6 + bl + 0.1, kamera: k, poczatek: [0, 0, 0] });
  assert.equal(w.nKadlubow, 2);
  assert.deepEqual([w.kadluby[0], w.kadluby[8]].map((x) => Math.round(x - 5.2e6)).sort((a, b) => a - b), [500, 900]);
  S.ustawSwiatloWybuchu(w.kadluby, 2, k);
  const U = S.SWIATLO_WYBUCHU[0]; assert.equal(U.poz.value.w, STROJENIE.kadluby.zasieg * 600); assert.ok(Math.abs(U.poz.value.z + 3600) < 1e-6, 'miejsce względem oka');
  S.ustawSwiatloWybuchu(null, 0, null); for (const Z of S.SWIATLO_WYBUCHU) assert.ok(Z.poz.value.w === 0 && Z.barwa.value.x === 0);
  assert.equal(S.spadekWybuchu(0, 480, 6600), 1); assert.ok(Math.abs(S.spadekWybuchu(480, 480, 1e9) - 0.5) < 1e-9); assert.equal(S.spadekWybuchu(6600, 480, 6600), 0);
});

test('WGSL: kernele promieni i „uber”; bez wybuchu gałąź za uniformem, znaczniki Słońca z dodatkiem 0', () => {
  const rt = new THREE.RenderTarget(64, 32, { type: THREE.HalfFloatType, samples: 4 }), B = utworzBlaskSlonca();
  zbudujSondeSlonca(B, rt.texture, hdrBezpieczny); zbudujSmugiSlonca(B, rt.texture, hdrBezpieczny);
  const U = zbudujPromienieWybuchu(B, rt.texture, hdrBezpieczny);
  assert.equal(U.kernele.length, 2); assert.equal(U.kernele[0].count, PROMIENIE_MASKA.katy * PROMIENIE_MASKA.promienie);
  for (const k of U.kernele) assert.match(buildCompute(k), /textureStore/);
  assert.equal(B.uPrzesWybuchu.value, 0); assert.equal(U.uSila.value.z, 0);
  const m = new THREE.NodeMaterial(); m.fragmentNode = createUberPost({ sceneTexture: rt.texture, uniforms: createPostUniforms(), blask: B });
  assert.match(buildFrag(m), /promienieWybuchu/);
  const bez = new THREE.NodeMaterial(); bez.fragmentNode = createUberPost({ sceneTexture: rt.texture, uniforms: createPostUniforms(), blask: null });
  assert.doesNotMatch(buildFrag(bez), /promienieWybuchu|slonceSmugi/, 'strony bez jednego świata — „uber” bez gałęzi');
});

test('WGSL kadłuba: dwie gałęzie światła wybuchu za zasięgiem > 0', () => {
  const m = new THREE.MeshStandardNodeMaterial(); S.zastosujSwiatloKadluba(m);
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(new THREE.SphereGeometry(), m), renderer);
  b.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = m; b.build();
  assert.ok(b.fragmentShader.length > 1000);
  const src = read('src/3d/okretySzkielet/swiatloKadluba.js');
  assert.match(src, /for \(const Z of SWIATLO_WYBUCHU\) If\(Z\.poz\.w\.greaterThan\(0\.0\)/);
});

test('Core3D: promienie po blasku, gaszone co render, kernele tylko ze zgłoszeniem, rozgrzane; przełącznik i klej', async () => {
  const c = read('src/3d/core3d.js');
  assert.match(c, /if \(blask\) zbudujPromienieWybuchu\(blask, sceneTexture, hdrBezpieczny\);/);
  assert.match(c, /uPrzesWybuchu\.value = 0; this\._blask\.promienie\.uSila\.value\.z = 0;/);
  assert.match(c, /if \(this\._promienieDue\) \{/);
  assert.match(c, /w\.run\('Core3D: promienie wybuchu \(compute\)'/);
  assert.match(read('src/3d/wybuchReaktora/fable/index.js'), /warmup\?\.add\(\{ name: 'wybuch reaktora \(Fable\): znacznik promieni'/);
  const { PRZELACZNIK_PROMIENI_WYBUCHU: X } = await import('../src/gra/wnetrznosci/wybuchReaktora.js');
  assert.deepEqual(X.opcje.map((o) => o.wartosc), Object.keys(P.POZIOMY_PROMIENI)); assert.equal(X.domyslna, 'zwykle'); assert.equal(X.tryb, 'naZywo');
});

test('klatka z promieniami i światłem kadłubów bez alokacji', async () => {
  const { allocatedBytes, untilSteady } = await import('./helpers/alokacje.mjs');
  const w = egzemplarz(), kamera = kam(), K = { t: 0, kamera, poczatek: [100, 50, 0] };
  w.start({ x: 0, y: 0, z: 0, L: 600, t0: 10, ziarno: 0.3 }); w.start({ x: 900, y: 0, z: 0, L: 1700, t0: 11, ziarno: 0.7 });
  let i = 0, zgloszone = 0;
  const krok = () => { K.t = 11 + (i++ % 900) * 0.01; w.klatka(K); S.ustawSwiatloWybuchu(w.kadluby, w.nKadlubow, kamera); if (w.promienie.on) zgloszone++; };
  // próg jak w `wybuchReaktora.test.mjs` (64 B — liczby na wejściu), z zapasem na liczby w polach zgłoszenia; obiekt na klatkę to więcej
  const b = await untilSteady(() => allocatedBytes(krok, 2000), (x) => x < 256000, { warm: () => { for (let q = 0; q < 2000; q++) krok(); } });
  assert.ok(zgloszone > 1000); assert.ok(b < 256000, `klatka alokuje: ${b} B / 2000 klatek`);
  console.log(`# alokacje: ${(b / 2000).toFixed(0)} B / klatkę`);
});
