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
const { zbudujSmugiSlonca, SMUGI_MASKA, SMUGI_ROZMYCIE, katTeksela, uKierunku, rhoZT, tZRho, profilTCpu, odczytTCpu } = await import('../src/3d/slonce/smugiSlonca.js');
const { createSkySphereMeshMaterial, createSkySphereUniforms } = await import('../src/3d/skySphere.tsl.js');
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

test('siła i kształt smug: jeden model, dwa poziomy siły; wygaszenie za kadrem i przy tarczy zalewającej kadr; mgiełka', () => {
  assert.deepEqual(W.silaSmug('wylaczone', 0.1, 1), { jasne: 0, ciemne: 0 });
  const sub = W.silaSmug('subtelne', 0.1, 1), moc = W.silaSmug('mocne', 0.1, 1);
  assert.ok(moc.jasne > sub.jasne && moc.ciemne > sub.ciemne && sub.jasne > 0, 'mocne > subtelne > 0');
  assert.ok(moc.ciemne <= 1);
  let p = Infinity;
  for (const R of [0.1, 0.4, 0.6, 0.8, 1.0, 1.2, 1.3, 2]) { const o = W.silaSmug('mocne', R, 1); assert.ok(o.jasne <= p + 1e-12); p = o.jasne; }
  assert.equal(W.silaSmug('mocne', 2, 1).jasne, 0);
  assert.equal(W.silaSmug('mocne', 0.1, 0).ciemne, 0, 'za kadrem — jak blask');
  assert.ok(Math.abs(W.silaSmug('mocne', 0.1, 0.5).jasne - moc.jasne * 0.5) < 1e-12, 'liniowo w wygaszeniu');
  assert.ok(W.ksztaltSmug(0.44).kliny < 0.8 && W.ksztaltSmug(0.04).kliny > 0, 'kontrast klinów');
  // mgiełka: 1 na brzegu, monotonicznie w dół, ogon do ~0,6–1,2 pół wysokości, zero na końcu zasięgu (bez skoku)
  assert.ok(Math.abs(W.mgielka(0) - 1) < 1e-12);
  let q = 2; for (let r = 0; r <= 2.2; r += 0.01) { const m = W.mgielka(r); assert.ok(m <= q + 1e-12); q = m; }
  assert.ok(W.mgielka(0.6) > 0.1 && W.mgielka(1.2) > 0.02 && W.mgielka(1.2) < 0.1, 'ogon wykładniczy');
  assert.equal(W.mgielka(W.SMUGI_TUNE.mgielkaKoniec), 0);
  assert.ok(Math.abs(W.mgielka(1.499) - W.mgielka(1.501)) < 1e-3, 'bez kolistego cięcia');
  // mgiełka słaba (runda 7: stała siła, gwiazdy i mgławica czytelne): „mocne” ≤ 0,3 HDR
  assert.ok(W.POZIOMY_SMUG.mocne.jasne <= 0.3 && W.POZIOMY_SMUG.subtelne.jasne < W.POZIOMY_SMUG.mocne.jasne);
  assert.equal(W.obecnoscMgielki, undefined, 'bez obecności zależnej od zasłonięcia (pulsowała)');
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
  assert.equal((maska.match(/textureSampleLevel\(/g) || []).length, 6, 'sześć odczytów alfy sceny na teksel maski (wzdłuż promienia)');
  assert.match(maska, /exp\(/, 'oś promienia: log poza tarczą');
  for (const [n, w] of [['maska', maska], ['suma', suma], ['stan', stan]]) bezPow(w, n);
  assert.match(suma, /for \(/, 'przepuszczalność po promieniu w pętli');
  assert.equal((suma.match(/textureSampleLevel\(/g) || []).length, 1 + 2 * SMUGI_ROZMYCIE.srodkowy[1] + 2 * SMUGI_ROZMYCIE.szeroki[1], 'kąt i sąsiedzi półcienia');
  assert.match(suma, /textureStore\(/);
  assert.match(stan, /slonceSmugiStan/);
  // rozmiar stały, liczba wątków: maska — teksele, suma — kąty, stan — 1
  assert.equal(S.maska.image.width, SMUGI_MASKA.katy); assert.equal(S.suma.image.height, SMUGI_MASKA.promienie);
  assert.deepEqual(S.kernele.map((k) => k.count), [SMUGI_MASKA.katy * SMUGI_MASKA.promienie, SMUGI_MASKA.katy, 1]);
  assert.equal(S.przygotuj(5120, 1440), S.kernele, 'ta sama lista; tekstury maski mają STAŁY rozmiar (nie idą za buforem sceny)');
  for (const u of [S.uPar, S.uSila, S.uKsztalt]) assert.deepEqual(u.value.toArray(), [0, 0, 0, 0], 'pułapka 46');
});

test('ZNACZNIK TARCZY i ZNACZNIK PUSTKI w alfie: tarcza i niebo je piszą, maska i sonda czytają, „uber” przywraca alfę ≥ 1; lustra CPU', async () => {
  assert.ok(W.ZNACZNIK_TARCZY < -100, 'duży i ujemny — dodatki emiterów go nie zjadają');
  assert.equal(W.widocznoscZAlfy(W.ZNACZNIK_TARCZY), 1, 'cała tarcza');
  assert.equal(W.widocznoscZAlfy(1), 0, 'nieprzezroczyste przed tarczą');
  assert.ok(Math.abs(W.widocznoscZAlfy(0.5 * W.ZNACZNIK_TARCZY + 0.5) - 0.5) < 1e-12, 'MSAA: pół piksela');
  assert.ok(W.widocznoscZAlfy(W.ZNACZNIK_TARCZY + 3) > 0.99, 'addytywny emiter (alfa +3) — przezroczysty');
  assert.ok(W.widocznoscZAlfy(W.ZNACZNIK_PUSTKI) < 0.2, 'niebo nie udaje tarczy (próg `naDysku` 0,2)');
  // PUSTKA (smugi z całej poświaty): niebo i tarcza — pusto, nieprzezroczyste — 0, emitery do ~13 HDR nie udają zasłony
  assert.ok(W.ZNACZNIK_PUSTKI < -10 && W.ZNACZNIK_PUSTKI > W.ZNACZNIK_TARCZY && W.ZNACZNIK_PUSTKI >= -2048, 'mieści się w HalfFloat');
  assert.equal(W.pustkaZAlfy(W.ZNACZNIK_PUSTKI), 1);
  assert.equal(W.pustkaZAlfy(W.ZNACZNIK_TARCZY), 1, 'tarcza też pusta (źródło widać)');
  assert.equal(W.pustkaZAlfy(1), 0);
  assert.equal(W.pustkaZAlfy(1 + 20), 0, 'emiter na kadłubie — dalej zasłona');
  for (const dodatek of [0.5, 3, 12]) assert.equal(W.pustkaZAlfy(W.ZNACZNIK_PUSTKI + dodatek), 1, `emiter +${dodatek} na niebie — pusto`);
  // W RZUCIE TARCZY skala znacznika tarczy (uwaga przeglądu rundy 4): pół piksela kadłuba → 0,5, dym α 0,5 → ułamek
  assert.ok(Math.abs(W.pustkaZAlfy(0.5 * 1 + 0.5 * W.ZNACZNIK_TARCZY, 0.5, 18) - 0.5) < 1e-3, 'pół piksela kadłuba na tarczy');
  assert.ok(Math.abs(W.pustkaZAlfy(0.25 * 1 + 0.75 * W.ZNACZNIK_TARCZY, 0.5, 18) - 0.75) < 1e-3, '1 z 4 próbek MSAA na kadłubie');
  { const e = W.pustkaZAlfy(0.5 + 0.5 * W.ZNACZNIK_TARCZY, 0.3, 18); assert.ok(e > 0.45 && e < 0.55, `dym α 0,5 na tarczy: ${e}`); }
  assert.equal(W.pustkaZAlfy(W.ZNACZNIK_TARCZY, 0.2), 1); assert.equal(W.pustkaZAlfy(1, 0.2), 0);
  { let mx = 0; for (let r = 0.7; r < 1.2; r += 1e-4) mx = Math.max(mx, Math.abs(W.pustkaZAlfy(-300, r + 1e-4, 18) - W.pustkaZAlfy(-300, r, 18))); assert.ok(mx < 0.01, `ciągłe przy przejściu skali (${mx})`); }
  for (const a of [0.25, 0.5, 0.9]) {
    const e = W.pustkaZAlfy(a + W.ZNACZNIK_PUSTKI * (1 - a));   // zwykłe mieszanie (dym) na niebie
    assert.ok(e > 1 - a - 1e-9 && e <= 1 && e < 1 - a + 0.3, `dym α ${a}: pustka ${e.toFixed(3)} — ułamkowa`);
  }
  const t = read('src/3d/slonce/slonceNowe.tsl.js');
  assert.match(t, /return vec4\(max\(U\.rad\.mul\(surf\), vec3\(0\.0\)\), ZNACZNIK_TARCZY\);/);
  const b = read('src/3d/slonce/blaskSlonca.js');
  assert.match(b, /sceneColor\.a\.assign\(max\(sceneColor\.a, float\(1\.0\)\)\)/, 'znaczniki nie wychodzą na kanwę');
  assert.ok(b.indexOf('sceneColor.a.assign(') < b.indexOf('If(S0.add(W0)'), 'alfa naprawiana poza gałęzią blasku');
  assert.match(read('src/3d/slonce/smugiSlonca.js'), /div\(\(1 - ZNACZNIK_PUSTKI\) \* PUSTKA_ZAPAS\)/, 'maska smug z alfy');
  assert.match(read('src/3d/sky3D.js'), /SkySphere\.core\?\.jedenSwiat === true;[\s\S]{0,200}pustka \? \{ alfa: ZNACZNIK_PUSTKI \} : undefined/, 'znacznik nieba tylko w jednym świecie');
});

test('niebo kamer 3D: bez flagi jednego świata WGSL bez zmian (alfa 1), z flagą — znacznik pustki w alfie', () => {
  const tex = new THREE.Texture(); const cache = new THREE.Texture();
  const U = createSkySphereUniforms(tex, cache);
  const zwykle = buildFrag(createSkySphereMeshMaterial(U));
  const jawne1 = buildFrag(createSkySphereMeshMaterial(U, { alfa: 1 }));
  const pustka = buildFrag(createSkySphereMeshMaterial(U, { alfa: W.ZNACZNIK_PUSTKI }));
  assert.equal(jawne1, zwykle, 'alfa 1 = kod dawny');
  assert.doesNotMatch(zwykle, /-128/);
  assert.match(pustka, /-128/, 'znacznik w wyjściu');
  assert.equal(pustka.split('\n').length, zwykle.split('\n').length, 'poza alfą ten sam kod');
});

test('oś promienia maski: liniowo w tarczy, log do końca mgiełki; t ↔ ρ odwracalne, ciągłe na brzegu tarczy', () => {
  const lnK = Math.log(W.zasiegSmug(0.025).rhoKoniec);
  assert.ok(W.zasiegSmug(0.025).rhoKoniec > 50, 'mała tarcza (×10): mgiełka sięga dziesiątek promieni');
  assert.ok(W.zasiegSmug(1).rhoKoniec >= 1.6);
  for (let t = 0; t <= 1; t += 1 / 97) assert.ok(Math.abs(tZRho(rhoZT(t, lnK), lnK) - t) < 1e-9);
  const T1 = SMUGI_MASKA.wTarczy / SMUGI_MASKA.promienie;
  assert.ok(Math.abs(rhoZT(T1 - 1e-9, lnK) - 1) < 1e-6 && Math.abs(rhoZT(T1 + 1e-9, lnK) - 1) < 1e-6);
  assert.ok(Math.abs(rhoZT(1, lnK) - Math.exp(lnK)) < 1e-9);
  assert.equal(tZRho(1e6, lnK), 1, 'za końcem — ostatni teksel');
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
  assert.match(uni, /this\._blask\.smugi\.uSila\.value\.x = 0; this\._blask\.smugi\.uSila\.value\.z = 0;/, 'mgiełka i smugi gaszone co render');
  assert.match(uni, /this\._smugiDue = false;/);
  const glare = body(core, '  _updateSunGlare(freePerspective) {');
  assert.match(glare, /silaSmug\(SLONCE_STAN\.smugi, R, kraw, this\._smugiOut\)/);
  assert.match(glare, /this\._smugiDue = true;/);
  assert.match(body(core, '  _registerPostWarmups() {'), /'Core3D: smugi Słońca \(compute\)'/);
});

test('lustro CPU: bez zasłon T = 1 DOKŁADNIE; zasłona zostawia cień DO KOŃCA promienia (bez wychodzenia światła za okrętem)', () => {
  for (const R of [0.0125, 0.025, 0.1, 0.4]) {
    const lnK = Math.log(W.zasiegSmug(R).rhoKoniec);
    const { T, D } = profilTCpu(() => 1, lnK);
    assert.equal(D, 1);
    for (const t of T) assert.equal(t, 1, `R ${R}: T bez zasłon`);
    for (let rho = 0; rho <= 200; rho += 0.37) assert.equal(odczytTCpu(T, rho, lnK), 1);
  }
  const R = 0.025, lnK = Math.log(W.zasiegSmug(R).rhoKoniec);
  // maszt w poświacie (ρ 3–3,6): przed nim T = 1, za nim 0 do końca (cień bryły, nie „klin, który się rozjaśnia”)
  const maszt = profilTCpu((r) => (r > 3 && r < 3.6 ? 0 : 1), lnK).T;
  assert.equal(odczytTCpu(maszt, 2.5, lnK), 1, 'między tarczą a masztem — bez zmian');
  for (const r of [5, 20, 60]) assert.ok(odczytTCpu(maszt, r, lnK) < 1e-6, `za masztem cień (ρ ${r})`);
  // maszt cieńszy niż teksel (częściowa pustka) — cień częściowy
  const cienki = profilTCpu((r) => (r > 3 && r < 3.04 ? 0 : 1), lnK).T;
  const c = odczytTCpu(cienki, 10, lnK);
  assert.ok(c > 0.2 && c < 0.95, `cienki maszt: ${c}`);
  // kadłub zasłania połowę tarczy wzdłuż kąta (ρ > 0,5) — źródło w połowie, a za brzegiem wszystko pod kadłubem w cieniu
  const pol = profilTCpu((r) => (r > 0.5 && r < 4 ? 0 : 1), lnK);
  assert.ok(Math.abs(pol.D - 0.25) < 0.05, 'D ważone polem (przegląd rundy 6): zewnętrzna połowa promienia = 3/4 pola'); assert.ok(odczytTCpu(pol.T, 8, lnK) < 1e-6);
  // tarcza widoczna, zasłona dalej nie — pełne światło
  assert.equal(odczytTCpu(profilTCpu(() => 1, lnK).T, 30, lnK), 1);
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
  assert.ok(fn.indexOf('smugiWUber(B, p, uvTex)') < bramka, 'T liczone przed bramką sondy');
  const mg = fn.indexOf('const mg = mgielkaTSL(');
  let g = 0, koniec = -1;
  for (let i = fn.indexOf('{', bramka); i < fn.length; i++) { if (fn[i] === '{') g++; else if (fn[i] === '}') { g--; if (g === 0) { koniec = i; break; } } }
  assert.ok(koniec > 0 && mg > koniec, 'mgiełka poza gałęzią sondy (tarcza schowana — mgiełka gaśnie z przepuszczalnością, nie z sondą)');
  const m = read('src/3d/slonce/smugiSlonca.js');
  assert.match(m, /select\(uPar\.z\.lessThan\(0\.5\), clamp\(B\.uSondaRad\.w, 0\.0, 1\.0\), float\(1\.0\)\)/, 'po przerwie k = 1');
  assert.match(m, /mix\(select\(okZ, prev\.z, zT\), zT, select\(okZ, k, float\(1\.0\)\)\)/, 'NaN w stanie nie przeżywa');
  assert.match(m, /atan\(d\.y, d\.x\.add\(1e-12\)\)/);
  assert.match(read('src/3d/core3d.js'), /S\.uPar\.value\.set\(th, aspekt, this\._smugiPoprz \? 0 : 1,/);
});

test('tło za Słońcem: kwadrat w płaszczyźnie środka pisze w alfę znacznik pustki, kolor celu bez zmian, test głębi bez zapisu; w rozgrzewce', async () => {
  const { materialTlaZaSloncem } = await import('../src/3d/slonce/slonceNowe.tsl.js');
  const m = materialTlaZaSloncem();
  assert.equal(m.blending, THREE.CustomBlending);
  assert.deepEqual([m.blendSrc, m.blendDst, m.blendSrcAlpha, m.blendDstAlpha], [THREE.ZeroFactor, THREE.OneFactor, THREE.OneFactor, THREE.ZeroFactor]);
  assert.equal(m.depthTest, true); assert.equal(m.depthWrite, false);
  assert.equal(m.depthFunc, THREE.LessDepth, 'ściśle mniejsza głębia — tarcza daleko nie traci znacznika');
  assert.match(buildFrag(m), /-128/);
  const n = read('src/3d/slonce/slonceNowe.js');
  assert.match(n, /for \(const warstwaTla of \[3, 5, 6\]\)/, 'rozgrzewka w passach ciał');
  assert.match(n, /this\.tloZa\.renderOrder = -1000;[\s\S]{0,200}enablePlanet3D\?\.\(this\.tloZa\);\s*this\.tloZa\.layers\.enable\(5\);\s*this\.tloZa\.layers\.enable\(6\);/, 'passy ciał, pierwszy wśród przezroczystych');
  assert.match(n, /SMUGI_TUNE\.mgielkaKoniec \* tgPol/, 'rozmiar = zasięg mgiełki smug');
});

test('MGIEŁKA w „uber”: stała siła × przepuszczalność × pustka² piksela, nie w tarczy, bramka zasięgu, sufit; bez obecności i promieni wyłaniania', () => {
  const b = read('src/3d/slonce/blaskSlonca.js');
  assert.match(b, /If\(B\.smugi\.uSila\.z\.greaterThan\(0\.5\)\.and\(sm\.z\.lessThan\(SMUGI_TUNE\.mgielkaKoniec\)\)\.and\(B\.smugi\.uSila\.x\.greaterThan\(0\.0\)\)/, 'bramka: smugi w tym renderze, zasięg i poziom');
  assert.match(b, /mgielkaTSL\(sm\.z\)\.mul\(sm\.w\)\.mul\(pp\.mul\(pp\)\)/, 'przepuszczalność i sylwetka');
  assert.match(b, /min\(B\.smugi\.uSila\.x\.mul\(mg\), float\(1\.0\)\)/, 'sufit, bez obecności');
  const m = read('src/3d/slonce/smugiSlonca.js') + b + read('src/3d/core3d.js') + read('src/3d/slonce/slonceWybory.js');
  for (const z of ['uWyl', 'uFazy', 'strukturaKata', 'fazyStruktury', 'slonceSmugiKaty', 'wylanianie', 'kierunekWylania', 'obecnoscMgielki', 'obecnoscSkala']) assert.ok(!m.includes(z), `bez śladu: ${z}`);
});

test('ŹRÓDŁO = tarcza + ciasna korona (lustro CPU): tarcza tuż za krawędzią — łuna z korony, głębiej — ciemno; gaśnie stopniowo', () => {
  const R = 0.025, lnK = Math.log(W.zasiegSmug(R).rhoKoniec);
  // kadłub zasłania od środka do ρ = g wzdłuż kąta (tarcza schowana na głębokość g − 1 za krawędzią), za nim pusto
  const T = (g) => odczytTCpu(profilTCpu((r) => (r < g ? 0 : 1), lnK).T, 12, lnK);
  let p = 2; const ciag = [];
  for (const g of [0.6, 0.9, 1.0, 1.1, 1.3, 1.5, 1.7, 1.9, 2.1, 2.5, 2.9, 3.3, 3.6]) { const t = T(g); ciag.push(t); assert.ok(t <= p + 1e-9, `monotonicznie (g ${g}: ${t})`); p = t; }
  assert.ok(T(1.1) > 0.3, `tarcza tuż za krawędzią — łuna z korony (${T(1.1)})`);
  const koniec = Math.max(...W.SMUGI_TUNE.zrodloStarty);
  assert.ok(T(koniec + 0.1) < 1e-9, `głęboko (za ostatnim startem korony, ${koniec} R) — ciemno`);
  for (let k = 1; k < ciag.length; k++) assert.ok(ciag[k - 1] - ciag[k] < 0.5, `bez skoku do zera: ${ciag}`);
  // cienki maszt za tarczą (ρ 3–3,1) — cień do końca promienia także od startów korony; maszt przy tarczy (ρ 1,2–1,3) —
  // starty korony leżą za nim: przeciek najwyżej śladowy z udziału korony? — nie: start 1,5 i 2 są ZA masztem, więc linia
  // jest jaśniejsza, ale wciąż wyraźna
  assert.ok(odczytTCpu(profilTCpu((r) => (r > 3 && r < 3.6 ? 0 : 1), lnK).T, 8, lnK) < 1e-9);
  const blisko = odczytTCpu(profilTCpu((r) => (r > 1.2 && r < 1.3 ? 0 : 1), lnK).T, 8, lnK);
  assert.ok(blisko < 0.6, `maszt przy tarczy — wyraźna linia (${blisko})`);
  // pod kadłubem (zasłona od środka aż za 2 R): ciemno
  assert.ok(odczytTCpu(profilTCpu((r) => (r < 4 ? 0 : 1), lnK).T, 10, lnK) < 1e-9);
});

test('PÓŁCIEŃ Z GEOMETRII: początek zasłony w buforze kątów, ostry kanał tuż za zasłoną, rozmycie z odległością OD ZASŁONY', () => {
  const R = 0.025, lnK = Math.log(W.zasiegSmug(R).rhoKoniec);
  const { tZas } = profilTCpu((r) => (r > 3 && r < 3.2 ? 0 : 1), lnK);
  assert.ok(tZas < 1 && Math.abs(rhoZT(tZas, lnK) - 3) < 0.3, `początek zasłony ~ρ 3 (${rhoZT(tZas, lnK)})`);
  assert.equal(profilTCpu(() => 1, lnK).tZas, 2, 'bez zasłony — 2');
  const T = W.SMUGI_TUNE;
  assert.ok(T.polcienOd > 0.03 && T.polcienOd < T.polcienSrodekDo && T.polcienSrodekDo < T.polcienSzerokiOd && T.polcienSzerokiOd < T.polcienSzerokiDo);
  const m = read('src/3d/slonce/smugiSlonca.js');
  assert.match(m, /S\.zasRW\.element\(i\)\.assign\(tZas\)/);
  assert.match(m, /smoothstep\(TT\.polcienOd, TT\.polcienSrodekDo, dz\)/, 'odległość od zasłony, nie od Słońca');
});

test('niebo bez flagi jednego świata: WGSL bajt w bajt jak w main sprzed rundy 4 (wzorzec skrótu, świeży proces)', async () => {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const repo = fileURLToPath(new URL('..', import.meta.url));
  let wyj;
  try {
    wyj = execFileSync(process.execPath, [fileURLToPath(new URL('./helpers/nieboWgsl.mjs', import.meta.url)), repo], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim().split('\n').pop();
  } catch (e) { assert.fail(`pomocnik skrótu WGSL nieba padł:\n${e.stderr || e.message}`); }
  // wzorzec: ten sam pomocnik na eksporcie main 68c6abe8 (przed znacznikiem pustki) — 2026-12-15
  assert.equal(wyj, '42ff859c1ecbda7c72c2c91587a3566f8458a8b82e8d223423f88fc4d17a8282 13955');
});

test('CZYSTY WIDOK PRZY MAŁEJ TARCZY (przegląd rundy 5): brzeg tarczy zmieszany z niebem w skali nieba — T = 1 dokładnie dla 1,7 / 3 / 6 / 18 px', () => {
  const T = W.ZNACZNIK_TARCZY, P = W.ZNACZNIK_PUSTKI;
  for (const rPx of [1.7, 3, 6, 18]) {
    const R = rPx * 2 / 900;          // pół wysokości kadru przy 900 px
    const lnK = Math.log(W.zasiegSmug(R).rhoKoniec);
    // alfa jak po MSAA i filtrze: tarcza do 1 px przed brzegiem, potem liniowo do nieba 1 px za brzegiem
    const alfa = (rho) => { const dpx = (rho - 1) * rPx; const f = Math.min(1, Math.max(0, (dpx + 1) / 2)); return T * (1 - f) + P * f; };
    const pustka = (rho) => W.pustkaZAlfy(alfa(rho), rho, rPx);
    for (let rho = 0; rho <= 3; rho += 0.01) assert.equal(pustka(rho), 1, `${rPx} px, ρ ${rho.toFixed(2)}`);
    const prof = profilTCpu(pustka, lnK).T;
    for (const n of prof) assert.equal(n, 1, `${rPx} px: T bez zasłon`);
  }
  // w głębi dużej tarczy dalej skala tarczy (przegląd rundy 4): pół piksela kadłuba → 0,5
  assert.ok(Math.abs(W.pustkaZAlfy(0.5 + 0.5 * T, 0.5, 18) - 0.5) < 1e-3);
});

test('PRZEGLĄD RUNDY 6 (1): wschód zza limbu — promienie od WIDOCZNEGO skrawka, nad limbem obok skrawka T ≈ 1 (bez czarnych wcięć)', () => {
  for (const h of [0.3, 0.5, 0.8]) {
    // tarcza R = 1 wokół (0, 0), limb poziomy na wysokości h: widać tylko y > h; środek ciężkości i promień jak z sondy
    let n = 0, sx = 0, sy = 0, wid = 0;
    for (let i = 0; i < 4000; i++) { const r = Math.sqrt((i + 0.5) / 4000), a = i * 2.39996323; const x = r * Math.cos(a), y = r * Math.sin(a); n++; if (y > h) { wid++; sx += x; sy += y; } }
    const o = [sx / wid, sy / wid], Rp = 1;   // promień źródła = pełny promień tarczy, środek — widoczny skrawek
    const R = 0.04, lnK = Math.log(1 + W.SMUGI_TUNE.mgielkaKoniec / (R * Rp));
    for (const kat of [8, 15, 25, 40]) {
      const a = kat * Math.PI / 180;
      for (const strona of [1, -1]) {
        const d = [strona * Math.cos(a), Math.sin(a)];
        const pustka = (rho) => ((o[1] + d[1] * rho * Rp) > h ? 1 : 0);
        const t = odczytTCpu(profilTCpu(pustka, lnK).T, 2 / (Rp), lnK);
        assert.ok(t > 0.9, `limb ${h} R, ${kat}° ${strona > 0 ? 'w prawo' : 'w lewo'}: T ${t.toFixed(3)}`);
      }
    }
  }
});

test('PRZEGLĄD RUNDY 6 (2): mały obiekt przechodzi brzeg tarczy od środka — przepuszczalność za nim zmienia się płynnie (bez skoku na brzegu)', () => {
  const R = 0.025, lnK = Math.log(W.zasiegSmug(R).rhoKoniec);
  const ciag = [];
  for (let c = 0.2; c <= 1.8 + 1e-9; c += 0.04) {
    const t = odczytTCpu(profilTCpu((r) => (Math.abs(r - c) < 0.15 ? 0 : 1), lnK).T, 10, lnK);
    ciag.push(t);
  }
  let skok = 0; for (let k = 1; k < ciag.length; k++) skok = Math.max(skok, Math.abs(ciag[k] - ciag[k - 1]));
  // krok obiektu 0,04 R (~0,7 px przy tarczy 18 px): dawniej 1 → 0 na ~1,5 px (≈ 0,5 na krok)
  assert.ok(skok < 0.15, `największy skok ${skok.toFixed(3)}: ${ciag.map((x) => x.toFixed(2)).join(' ')}`);
  assert.ok(ciag[0] > 0.8, 'obiekt przy środku tarczy — cień częściowy, nie pełny');
});

test('PRZEGLĄD RUNDY 7 (1): antena w półksiężycu nieba wokół przesuniętego źródła — cień jak przy całej tarczy, bez skoku na ρ = 1', () => {
  const R = 0.025;
  // cała tarcza: źródło w środku, antena 0,15–0,45 R za brzegiem wzdłuż +x
  const lnK0 = Math.log(1 + W.SMUGI_TUNE.mgielkaKoniec / R);
  const pelna = profilTCpu((r) => (r > 1.15 && r < 1.45 ? 0 : 1), lnK0);
  const tPelna = odczytTCpu(pelna.T, 1.6, lnK0);
  // kadłub kryje 60% tarczy (x < −0,2), źródło przesunięte do (0,54; 0,02): ten sam kierunek +x, ρ prawdziwe = 0,54 + ρ
  const sx = 0.54;
  const prz = profilTCpu((r) => { const x = sx + r; return x > 1.15 && x < 1.45 ? 0 : 1; }, lnK0, (r) => Math.abs(sx + r));
  const tPrz = odczytTCpu(prz.T, 1.6 - sx, lnK0);
  assert.ok(Math.abs(tPrz - tPelna) < 0.2, `cień tuż za anteną: przesunięte ${tPrz.toFixed(3)}, cała tarcza ${tPelna.toFixed(3)}`);
  assert.ok(tPrz < 0.8, `antena daje cień (${tPrz.toFixed(3)})`);
  // ciągłość przez ρ = 1 źródła (dawniej T = 1 aż do ρ = 1, potem skok)
  let skok = 0, prev = null;
  for (let r = 0.8; r <= 1.3; r += 0.01) { const t = odczytTCpu(prz.T, r, lnK0); if (prev != null) skok = Math.max(skok, Math.abs(t - prev)); prev = t; }
  assert.ok(skok < 0.15, `bez skoku na łuku (${skok.toFixed(3)})`);
});

test('PRZEGLĄD RUNDY 7 (2, 3): sonda — skrawek przy limbie 0,95 R trafiony pierścieniem, po klatce bez widoczności środek wprost; tarcza poza kadrem nie ucieka do kadru', async () => {
  const { sondaCpu } = await import('../src/3d/slonce/blaskSlonca.js');
  // limb 0,95 R: widać tylko y > 0,95; stary początek (0, 0) po zaćmieniu (zmierzona 0)
  const limb = (x, y) => (y > 0.95 ? 1 : 0);
  const po = sondaCpu(limb, { vis: 0, sx: 0, sy: 0, zmierzona: 0 }, 0.1);
  assert.ok(po.sy > 0.9, `środek od razu przy skrawku (${po.sy.toFixed(3)}), nie dojazd ze starego miejsca`);
  // wschód z PRZECIWNEJ strony: stary środek przy y = −0,9 (zachód po drugiej stronie), potem nic, potem skrawek u góry
  const s1 = sondaCpu(() => 0, { vis: 0.1, sx: 0, sy: -0.9, zmierzona: 0.05 }, 0.1);
  const s2 = sondaCpu(limb, s1, 0.1);
  assert.ok(s2.sy > 0.9, `wschód z drugiej strony — środek wprost (${s2.sy.toFixed(3)})`);
  // tarcza w połowie poza kadrem (x > 0 — poza), niezasłonięta: środek ~ środek tarczy (nie ~0,42 R do kadru)
  const pol = sondaCpu((x) => (x > 0 ? null : 1), { vis: 1, sx: 0, sy: 0, zmierzona: 1 }, 1);
  assert.ok(Math.abs(pol.sx) < 0.08, `źródło nie ucieka do kadru (${pol.sx.toFixed(3)})`);
  // widoczność (blask) dalej z próbek w kadrze — bez zmian dla całej tarczy
  assert.ok(Math.abs(pol.vis - 1) < 1e-9);
});
