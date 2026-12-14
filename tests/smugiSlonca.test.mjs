// SMUGI SŁOŃCA („god rays”, nowa gra — `Core3D.jedenSwiat`; src/3d/slonce/smugiSlonca.js): czyste funkcje siły i zasięgu,
// WGSL kerneli compute (maska, trzy przebiegi rozmycia) i „uber” z blaskiem i smugami zbudowany w Node bez GPU, przełącznik
// w grze, wpięcie w Core3D (kernele w passie compute bloomu, rozgrzewka, gaszenie co render) i przypadek „bez flagi nic
// się nie zmienia” (bez jednego świata nie ma blasku ani smug — „uber” bez gałęzi, bez kerneli i tekstur).
// node --test tests/smugiSlonca.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.window = globalThis.window || {};
const THREE = await import('three/webgpu');
const { utworzBlaskSlonca, zbudujSondeSlonca } = await import('../src/3d/slonce/blaskSlonca.js');
const { zbudujSmugiSlonca } = await import('../src/3d/slonce/smugiSlonca.js');
const W = await import('../src/3d/slonce/slonceWybory.js');
const { createPostUniforms, createUberPost, hdrBezpieczny } = await import('../src/3d/tsl/postGry.js');
const { WPISY_PRZELACZNIKOW_SLONCA } = await import('../src/gra/slonce/przelaczniki.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
function buildFrag(material) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material);
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material;
  b.build();
  return b.fragmentShader;
}
const buildCompute = (node) => { const b = renderer.backend.createNodeBuilder(node, renderer); b.build(); return b.computeShader; };
const bezPow = (wgsl, m) => assert.doesNotMatch(wgsl, /\bpow\s*\(/, `${m}: bez pow() (ujemna podstawa = NaN w WGSL)`);
const body = (src, start) => { const i = src.indexOf(start); assert.ok(i >= 0, start); const j = src.indexOf('\n  },\n', i); return src.slice(i, j); };

test('siła smug: poziomy przełącznika, wygaszenie za kadrem i przy tarczy zalewającej kadr; zasięg rozmycia', () => {
  assert.deepEqual(W.silaSmug('wylaczone', 0.1, 1), { jasne: 0, ciemne: 0 });
  const sub = W.silaSmug('subtelne', 0.1, 1), moc = W.silaSmug('mocne', 0.1, 1);
  assert.ok(moc.jasne > sub.jasne && moc.ciemne > sub.ciemne && sub.jasne > 0, 'mocne > subtelne > 0');
  assert.ok(moc.ciemne <= 1);
  // duża tarcza (Merkury ×1) — gaśnie płynnie, monotonicznie
  let p = Infinity;
  for (const R of [0.1, 0.4, 0.6, 0.8, 1.0, 1.2, 1.3, 2]) { const o = W.silaSmug('mocne', R, 1); assert.ok(o.jasne <= p + 1e-12); p = o.jasne; }
  assert.equal(W.silaSmug('mocne', 2, 1).jasne, 0);
  assert.equal(W.silaSmug('mocne', 0.1, 0).ciemne, 0, 'za kadrem — jak blask');
  assert.ok(Math.abs(W.silaSmug('mocne', 0.1, 0.5).jasne - moc.jasne * 0.5) < 1e-12, 'liniowo w wygaszeniu');
  // Λ: promień z najdalszego rogu sięga tarczy, w granicach
  const a = 32 / 9;
  for (const [x, y, R] of [[0, 0, 0.04], [0, 0, 0.4], [3, 0.5, 0.01], [0, 0, 5]]) {
    const L = W.zasiegSmug(x, y, R, a);
    assert.ok(L >= W.SMUGI_TUNE.zasiegMin && L <= W.SMUGI_TUNE.zasiegMax);
  }
  assert.ok(W.zasiegSmug(0, 0, 0.04, a) > W.zasiegSmug(0, 0, 0.4, a), 'mała tarcza — dłuższy zasięg');
});

test('kernele smug: WGSL w Node — maska czyta scenę poziomem 0 przez siatkę NaN / Inf, przebiegi po 8 próbek, bez pow()', () => {
  const rt = new THREE.RenderTarget(64, 32, { type: THREE.HalfFloatType, samples: 4 });
  const B = utworzBlaskSlonca();
  zbudujSondeSlonca(B, rt.texture, hdrBezpieczny);
  const S = zbudujSmugiSlonca(B, rt.texture, hdrBezpieczny);
  assert.equal(B.smugi, S);
  assert.equal(S.kernele.length, 4, 'maska + 3 przebiegi');
  const [maska, ...przebiegi] = S.kernele.map(buildCompute);
  assert.match(maska, /fn hdrBezpieczny/);
  assert.equal((maska.match(/textureSampleLevel\(/g) || []).length, 4, 'cztery odczyty sceny na teksel');
  assert.match(maska, /textureStore\(/);
  assert.match(maska, /atan2\(/, 'pokrycie tarczy z kąta');
  bezPow(maska, 'maska');
  for (const [i, w] of przebiegi.entries()) {
    bezPow(w, `przebieg ${i + 1}`);
    assert.match(w, /for \(/, `przebieg ${i + 1}: pętla próbek`);
    assert.match(w, /textureStore\(/);
    assert.match(w, /exp\(/, 'odstępy w skali logarytmicznej');
  }
  // pułapka 46: wektory uniformów od zer
  for (const u of [S.uKier, S.uPar, S.uSila]) assert.deepEqual(u.value.toArray(), [0, 0, 0, 0]);
  // rozmiar za buforem sceny × skala, liczba wątków
  const k = S.przygotuj(5120, 1440);
  const w = Math.round(5120 * W.SMUGI_TUNE.skala), h = Math.round(1440 * W.SMUGI_TUNE.skala);
  assert.equal(S.maska.image.width, w); assert.equal(S.druga.image.height, h);
  for (const n of k) assert.equal(n.count, w * h);
  assert.equal(S.przygotuj(5120, 1440), k, 'ta sama lista (bez alokacji)');
});

test('„uber” z blaskiem i smugami: odczyt tekstury smug w gałęzi, bez pow(); bez flagi (blask null) — bez blasku i smug', () => {
  const rt = new THREE.RenderTarget(64, 32, { type: THREE.HalfFloatType, samples: 4 });
  const mat = (blask) => { const m = new THREE.NodeMaterial(); m.fragmentNode = createUberPost({ sceneTexture: rt.texture, uniforms: createPostUniforms(), blask }); return m; };
  const B0 = utworzBlaskSlonca(); zbudujSondeSlonca(B0, rt.texture, hdrBezpieczny);
  const B1 = utworzBlaskSlonca(); zbudujSondeSlonca(B1, rt.texture, hdrBezpieczny); zbudujSmugiSlonca(B1, rt.texture, hdrBezpieczny);
  const bez = buildFrag(mat(null)), blask = buildFrag(mat(B0)), smugi = buildFrag(mat(B1));
  assert.ok(smugi.length > blask.length, 'smugi dokładają kod');
  assert.equal((smugi.match(/\bpow\s*\(/g) || []).length, (bez.match(/\bpow\s*\(/g) || []).length, 'bez nowych pow()');
  assert.equal((smugi.match(/texture_2d<f32>/g) || []).length, (blask.match(/texture_2d<f32>/g) || []).length + 1, 'jedno wiązanie tekstury smug');
  assert.doesNotMatch(bez, /slonceSonda/, 'bez flagi: brak blasku');
  assert.equal((bez.match(/texture_2d<f32>/g) || []).length < (smugi.match(/texture_2d<f32>/g) || []).length, true);
});

test('przełącznik w grze „Smugi Słońca”: na żywo, trzy poziomy, domyślny w opcjach; hak narzędzi', () => {
  const w = WPISY_PRZELACZNIKOW_SLONCA.find((q) => q.id === 'slonceSmugi');
  assert.ok(w); assert.equal(w.tryb, 'naZywo');
  assert.deepEqual(w.opcje.map((o) => o.wartosc), ['wylaczone', 'subtelne', 'mocne']);
  assert.ok(w.opcje.some((o) => o.wartosc === w.domyslna));
  w.przyZmianie('subtelne'); assert.equal(W.SLONCE_STAN.smugi, 'subtelne');
  w.przyZmianie('wylaczone'); assert.equal(W.SLONCE_STAN.smugi, 'wylaczone');
  W.ustawSlonce(W.SLONCE_DOMYSLNE);
  assert.match(read('src/gra/slonce/modul.js'), /smugi: 'slonceSmugi'/);
});

test('Core3D: smugi tylko przy blasku (jeden świat), kernele w passie compute bloomu, gaszone co render, rozgrzane', () => {
  const core = read('src/3d/core3d.js');
  const create = body(core, '  _createPost(renderer) {');
  assert.match(create, /const blask = this\.jedenSwiat === true \? utworzBlaskSlonca\(\) : null;/);
  assert.match(create, /if \(blask\) \{ zbudujSondeSlonca\(blask, sceneTexture, hdrBezpieczny\); zbudujSmugiSlonca\(blask, sceneTexture, hdrBezpieczny\); \}/, 'smugi tylko z blaskiem — bez flagi ani kerneli, ani tekstur');
  const post = body(core, '  _renderPost() {');
  assert.ok(post.indexOf('this._smugiDue') > post.indexOf('this._sondaDue'), 'smugi po sondzie');
  assert.ok(post.indexOf('smugi.przygotuj(this.composerTarget.width, this.composerTarget.height)') > 0, 'tekstury za rozmiarem celu sceny');
  assert.ok(post.indexOf('this.bloomPass.render(this.renderer, extra)') > post.indexOf('this._smugiDue = false'), 'w tym samym passie compute');
  const uni = body(core, '  _updatePostUniforms(heatOn, sourceCount, nowSec) {');
  assert.match(uni, /this\._blask\.smugi\.uSila\.value\.z = 0;/);
  assert.match(uni, /this\._smugiDue = false;/);
  const glare = body(core, '  _updateSunGlare(freePerspective) {');
  assert.match(glare, /silaSmug\(SLONCE_STAN\.smugi, R, kraw, this\._smugiOut\)/);
  assert.match(glare, /this\._smugiDue = true;/);
  assert.match(body(core, '  _registerPostWarmups() {'), /'Core3D: smugi Słońca \(compute\)'/);
});
