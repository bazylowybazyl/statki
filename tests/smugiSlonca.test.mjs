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
const { zbudujSmugiSlonca, SMUGI_MASKA, SMUGI_ODCINEK, katTeksela, uKierunku, widocznoscOdcinkaCpu } = await import('../src/3d/slonce/smugiSlonca.js');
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

test('siła i kształt smug: poziomy przełącznika, wygaszenie za kadrem i przy tarczy zalewającej kadr; mała tarcza — dalekie snopy', () => {
  assert.deepEqual(W.silaSmug('wylaczone', 0.1, 1), { jasne: 0, ciemne: 0 });
  const sub = W.silaSmug('subtelne', 0.1, 1), moc = W.silaSmug('mocne', 0.1, 1);
  assert.ok(moc.jasne > sub.jasne && moc.ciemne > sub.ciemne && sub.jasne > 0, 'mocne > subtelne > 0');
  assert.ok(moc.ciemne <= 1);
  let p = Infinity;
  for (const R of [0.1, 0.4, 0.6, 0.8, 1.0, 1.2, 1.3, 2]) { const o = W.silaSmug('mocne', R, 1); assert.ok(o.jasne <= p + 1e-12); p = o.jasne; }
  assert.equal(W.silaSmug('mocne', 2, 1).jasne, 0);
  assert.equal(W.silaSmug('mocne', 0.1, 0).ciemne, 0, 'za kadrem — jak blask');
  assert.ok(Math.abs(W.silaSmug('mocne', 0.1, 0.5).jasne - moc.jasne * 0.5) < 1e-12, 'liniowo w wygaszeniu');
  const mala = W.ksztaltSmug(0.04), duza = W.ksztaltSmug(0.44);
  assert.ok(mala.jasne >= 0.5 && mala.jasne <= 0.8 && mala.jasne > duza.jasne, 'mała tarcza: snopy e-krotnie ~0,6–0,7 pół wysokości kadru (nie „latarnia”)');
  assert.ok(duza.kliny < 0.8, 'duża tarcza: kontrast klinów gaśnie w poświacie');
  assert.ok(mala.wylanianie > 0);
});

test('kernele smug: maska biegunowa (scena w pełnej rozdzielczości, siatka NaN / Inf), suma narastająca, stan — WGSL bez pow()', () => {
  const rt = new THREE.RenderTarget(64, 32, { type: THREE.HalfFloatType, samples: 4 });
  const B = utworzBlaskSlonca();
  zbudujSondeSlonca(B, rt.texture, hdrBezpieczny);
  const S = zbudujSmugiSlonca(B, rt.texture, hdrBezpieczny);
  assert.equal(B.smugi, S);
  assert.equal(S.kernele.length, 3, 'maska + suma + stan');
  const [maska, suma, stan] = S.kernele.map(buildCompute);
  assert.match(maska, /fn hdrBezpieczny/);
  assert.equal((maska.match(/textureSampleLevel\(/g) || []).length, 2, 'dwa odczyty sceny na teksel maski');
  assert.match(maska, /atan2\(/, 'punkt w prawdziwej tarczy z kąta');
  for (const [n, w] of [['maska', maska], ['suma', suma], ['stan', stan]]) bezPow(w, n);
  assert.match(suma, /for \(/, 'suma po promieniu w pętli');
  assert.match(suma, /textureStore\(/);
  assert.match(stan, /slonceSmugiStan/);
  // rozmiar stały, liczba wątków: maska — teksele, suma — kąty, stan — 1
  assert.equal(S.maska.image.width, SMUGI_MASKA.katy); assert.equal(S.suma.image.height, SMUGI_MASKA.promienie);
  assert.deepEqual(S.kernele.map((k) => k.count), [SMUGI_MASKA.katy * SMUGI_MASKA.promienie, SMUGI_MASKA.katy, 1]);
  assert.equal(S.przygotuj(5120, 1440), S.kernele, 'ta sama lista; tekstury maski mają STAŁY rozmiar (nie idą za buforem sceny)');
  for (const u of [S.uKier, S.uPar, S.uSila, S.uKsztalt]) assert.deepEqual(u.value.toArray(), [0, 0, 0, 0], 'pułapka 46');
});

test('ZNACZNIK TARCZY w alfie: tarcza go pisze, maska i sonda go czytają, „uber” przywraca alfę 1; lustro CPU', async () => {
  assert.ok(W.ZNACZNIK_TARCZY < -100, 'duży i ujemny — dodatki emiterów go nie zjadają');
  assert.equal(W.widocznoscZAlfy(W.ZNACZNIK_TARCZY), 1, 'cała tarcza');
  assert.equal(W.widocznoscZAlfy(1), 0, 'nieprzezroczyste przed tarczą');
  assert.ok(Math.abs(W.widocznoscZAlfy(0.5 * W.ZNACZNIK_TARCZY + 0.5) - 0.5) < 1e-12, 'MSAA: pół piksela');
  assert.ok(W.widocznoscZAlfy(W.ZNACZNIK_TARCZY + 3) > 0.99, 'addytywny emiter (alfa +3) — przezroczysty');
  const t = read('src/3d/slonce/slonceNowe.tsl.js');
  assert.match(t, /return vec4\(max\(U\.rad\.mul\(surf\), vec3\(0\.0\)\), ZNACZNIK_TARCZY\);/);
  const b = read('src/3d/slonce/blaskSlonca.js');
  assert.match(b, /sceneColor\.a\.assign\(select\(sceneColor\.a\.lessThan\(0\.0\), float\(1\.0\), sceneColor\.a\)\)/, 'znacznik nie wychodzi na kanwę');
  assert.ok(b.indexOf('sceneColor.a.assign(') < b.indexOf('If(S0.add(W0)'), 'alfa naprawiana poza gałęzią blasku');
  assert.match(read('src/3d/slonce/smugiSlonca.js'), /div\(1\.0 - ZNACZNIK_TARCZY\)/, 'maska smug z alfy');
});

test('odcinek promienia ciągły na brzegu tarczy (bez zarysu tarczy na zasłonach)', () => {
  const O = SMUGI_ODCINEK;
  const dl = (rho) => { const t = Math.min(1, Math.max(0, (rho - O.przejscieOd) / (O.przejscieDo - O.przejscieOd))); return O.wTarczy + (O.pozaTarcza - O.wTarczy) * t * t * (3 - 2 * t); };
  // [a, b] na brzegu z obu stron ten sam
  const ab = (rho) => { const b = Math.min(rho, 1); return [Math.max(b - dl(rho), 0), b]; };
  const [a1, b1] = ab(0.9999), [a2, b2] = ab(1.0001);
  assert.ok(Math.abs(a1 - a2) < 1e-3 && Math.abs(b1 - b2) < 1e-3);
  assert.ok(O.przejscieOd >= 1, 'w tarczy odcinek krótki — piksel zasłaniający sam siebie');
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
  assert.ok(post.indexOf('smugi.przygotuj(') > 0, 'lista kerneli smug (maska biegunowa stałego rozmiaru)');
  assert.match(post, /this\._smugiPoprz = this\._smugiDue/, 'czy smugi szły w tym renderze (stan po przerwie)');
  assert.ok(post.indexOf('this.bloomPass.render(this.renderer, extra)') > post.indexOf('this._smugiDue = false'), 'w tym samym passie compute');
  const uni = body(core, '  _updatePostUniforms(heatOn, sourceCount, nowSec) {');
  assert.match(uni, /this\._blask\.smugi\.uSila\.value\.z = 0;/);
  assert.match(uni, /this\._smugiDue = false;/);
  const glare = body(core, '  _updateSunGlare(freePerspective) {');
  assert.match(glare, /silaSmug\(SLONCE_STAN\.smugi, R, kraw, this\._smugiOut\)/);
  assert.match(glare, /this\._smugiDue = true;/);
  assert.match(body(core, '  _registerPostWarmups() {'), /'Core3D: smugi Słońca \(compute\)'/);
});

test('lustro CPU: bez zasłon N = 1 po całym promieniu (także w środku tarczy) i poza nią', () => {
  const C = (r) => Math.min(1, r);   // widoczność 1 → suma narastająca = ρ
  for (let rho = 0; rho <= 2.5; rho += 0.0013) {
    const n = widocznoscOdcinkaCpu(C, rho);
    assert.ok(Math.abs(n - 1) < 1e-6, `N(${rho.toFixed(4)}) = ${n}`);
  }
  // zasłona pierścienia [0,6; 1] — poza tarczą N = 0, w środku tarczy (odsłonięty) N = 1
  const Cz = (r) => Math.min(r, 0.6);
  assert.ok(widocznoscOdcinkaCpu(Cz, 1.8) < 0.02, 'zasłonięty pierścień (odczyt liniowy przez załom C — błąd rzędu teksela)');
  assert.ok(Math.abs(widocznoscOdcinkaCpu(Cz, 0.3) - 1) < 1e-6);
  // ciągłość na brzegu tarczy
  for (const C2 of [C, Cz, (r) => r * r]) assert.ok(Math.abs(widocznoscOdcinkaCpu(C2, 0.9999) - widocznoscOdcinkaCpu(C2, 1.0001)) < 1e-3);
});

test('lustro CPU: kąt teksela maski ↔ u w „uber” (y w górę, szew ±π)', () => {
  const NA = SMUGI_MASKA.katy;
  for (const i of [0, 1, NA / 4, NA / 2 - 1, NA / 2, NA - 2, NA - 1]) {
    const th = katTeksela(i);
    const u = uKierunku(Math.cos(th), Math.sin(th));
    assert.ok(Math.abs(u - (i + 0.5) / NA) < 1e-9, `teksel ${i}: u ${u}`);
  }
  // szew: tuż nad i tuż pod osią −x — sąsiednie teksele brzegowe (repeat po kącie)
  const uA = uKierunku(-1, 1e-9), uB = uKierunku(-1, -1e-9);
  assert.ok(Math.abs(uA - 1) < 1e-6 && Math.abs(uB) < 1e-6);
  assert.equal(SMUGI_MASKA.katy * 0 + 1, 1);
  // kierunek w górę kadru (y w górę) → u = 0,75
  assert.ok(Math.abs(uKierunku(0, 1) - 0.75) < 1e-12);
});

test('smugi nie zależą od bramki sondy; stan po przerwie bez wygładzania i bez NaN; atan2(0, 0) osłonięte', () => {
  const b = read('src/3d/slonce/blaskSlonca.js');
  const fn = b.slice(b.indexOf('export function zastosujBlaskSlonca'));
  const bramka = fn.indexOf('If(vis.greaterThan(0.002)');
  assert.ok(fn.indexOf('smugiWUber(B, p)') < bramka, 'N liczone przed bramką sondy');
  const snop = fn.indexOf('const snop =');
  // snop poza blokiem bramki: blok bramki zamyka się przed nim (licznik nawiasów od bramki)
  let g = 0, koniec = -1;
  for (let i = fn.indexOf('{', bramka); i < fn.length; i++) { if (fn[i] === '{') g++; else if (fn[i] === '}') { g--; if (g === 0) { koniec = i; break; } } }
  assert.ok(koniec > 0 && snop > koniec, 'jasne snopy poza gałęzią sondy (vis ≈ 0 przy wyłanianiu z sierpa)');
  const m = read('src/3d/slonce/smugiSlonca.js');
  assert.match(m, /select\(prevOk\.and\(uPar\.z\.lessThan\(0\.5\)\), clamp\(B\.uSondaRad\.w, 0\.0, 1\.0\), float\(1\.0\)\)/, 'po przerwie k = 1');
  assert.match(m, /mix\(select\(prevOk, prev\.x, zmierzona\), zmierzona, k\)/, 'NaN w stanie nie przeżywa');
  assert.match(m, /length\(cross\(d, S\.uKier\.xyz\)\)\.add\(1e-20\)/);
  assert.match(read('src/3d/core3d.js'), /S\.uPar\.value\.set\(th, aspekt, this\._smugiPoprz \? 0 : 1,/);
});
