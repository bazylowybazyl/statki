// NOWE SŁOŃCE I BLASK (nowa gra — `Core3D.jedenSwiat`; src/3d/slonce/, metoda z projektu Worldsmith, MIT — docs/ZASLUGI.md):
// grafy tarczy i korony budują się w Node (WGSL bez GPU) — graf raz, bez pow(), stan mieszania i głębi; „uber” z blaskiem
// i kernel sondy zasłonięcia (compute); siła blasku jako czysta funkcja rozmiaru kątowego i widoczności (monotoniczna,
// z sufitem, liniowa w widoczności); wygląd tarczy (najmniejszy promień w px, energia zachowana); bez flagi jednego świata
// nic się nie zmienia (Core3D nie włącza blasku, DirectSun nie tworzy nowego Słońca, „uber” bez blasku gałęzi nie ma).
// node --test tests/slonce.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.window = globalThis.window || {};
const THREE = await import('three/webgpu');
const { texture } = await import('three/tsl');
const { materialTarczySlonca, materialKoronySlonca, grafySlonca, SLONCE_U } = await import('../src/3d/slonce/slonceNowe.tsl.js');
const { utworzBlaskSlonca, zbudujSondeSlonca } = await import('../src/3d/slonce/blaskSlonca.js');
const W = await import('../src/3d/slonce/slonceWybory.js');
const { createPostUniforms, createUberPost, hdrBezpieczny } = await import('../src/3d/tsl/postGry.js');
const { Core3D } = await import('../src/3d/core3d.js');
const { WPISY_PRZELACZNIKOW_SLONCA } = await import('../src/gra/slonce/przelaczniki.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
function build(mesh, material) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = material;
  b.build();
  return { v: b.vertexShader, f: b.fragmentShader };
}
const buildCompute = (node) => { const b = renderer.backend.createNodeBuilder(node, renderer); b.build(); return b.computeShader; };
const bezPow = (wgsl, m) => assert.doesNotMatch(wgsl, /\bpow\s*\(/, `${m}: bez pow() (ujemna podstawa = NaN w WGSL)`);

test('grafy tarczy i korony: WGSL w Node, graf raz, bez pow(), stan głębi i mieszania', () => {
  const t1 = materialTarczySlonca(), t2 = materialTarczySlonca(), k = materialKoronySlonca();
  assert.equal(t1.fragmentNode, t2.fragmentNode, 'graf raz na moduł (zasada żelazna 4)');
  assert.equal(t1.fragmentNode, grafySlonca().tarcza);
  // tarcza: nieprzezroczysta, zapis głębi (planeta przed nią zasłania, ring za nią nie wychodzi na tarczę)
  assert.equal(t1.transparent, false); assert.equal(t1.depthWrite, true); assert.equal(t1.lights, false);
  // korona: (One, One), test głębi bez zapisu, jeden rysunek
  assert.equal(k.transparent, true); assert.equal(k.depthWrite, false); assert.equal(k.depthTest, true);
  assert.equal(k.blending, THREE.CustomBlending); assert.equal(k.blendSrc, THREE.OneFactor); assert.equal(k.blendDst, THREE.OneFactor);
  assert.equal(k.premultipliedAlpha, false); assert.equal(k.forceSinglePass, true);
  const tw = build(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 4), t1), t1);
  const kw = build(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), k), k);
  for (const [n, w] of [['tarcza', tw.f], ['tarcza (wierzchołki)', tw.v], ['korona', kw.f]]) {
    bezPow(w, n);
    assert.doesNotMatch(w, /NaN|Infinity/, n);
  }
  assert.match(tw.f, /fn slonceKomorki/, 'granulacja z komórek');
  assert.match(tw.v, /fn slonceSzum/, 'pole plam w wierzchołkach');
  assert.match(kw.f, /atan2\(/, 'wysokość nad brzegiem z kąta od środka');
  // pułapka 46: wektory uniformów od zer
  assert.deepEqual(SLONCE_U.rad.value.toArray(), [0, 0, 0]);
});

test('„uber” z blaskiem: odczyt sondy tylko w gałęzi blasku, bez pow(); bez blasku — bez odczytu; kernel sondy (compute)', () => {
  const rt = new THREE.RenderTarget(64, 32, { type: THREE.HalfFloatType, samples: 4 });
  const B = utworzBlaskSlonca();
  const kernel = zbudujSondeSlonca(B, rt.texture, hdrBezpieczny);
  const mat = (blask) => { const m = new THREE.NodeMaterial(); m.fragmentNode = createUberPost({ sceneTexture: rt.texture, uniforms: createPostUniforms(), blask }); return m; };
  const z = build(new THREE.Mesh(new THREE.PlaneGeometry(), mat(B)), mat(B)).f;
  const bez = build(new THREE.Mesh(new THREE.PlaneGeometry(), mat(null)), mat(null)).f;
  assert.match(z, /slonceSondaOdczyt/, 'odczyt sondy w „uber”');
  assert.doesNotMatch(bez, /slonceSonda/, 'bez blasku graf bez sondy');
  // barwa tarczy po krzywej tonów: wypalenie najjaśniejszego kanału po ACES (0,7 → 0,97) tylko w grafie z blaskiem
  const poKrzywej = /smoothstep\(\s*0\.7\s*,\s*0\.97\s*,/;
  assert.match(z, /smoothstep\(\s*0\.12\s*,\s*0\.3\s*,/, 'maska „to Słońce” (barwa przed krzywą zgodna z barwą Słońca)');
  assert.match(z, /smoothstep\(\s*0\.0\s*,\s*0\.25\s*,/, 'waga gaśnie z siłą blasku (brzeg kadru)');
  assert.match(z, poKrzywej, 'barwa po krzywej tonów w „uber” z blaskiem');
  assert.doesNotMatch(bez, poKrzywej, 'bez blasku — bez barwy po krzywej');
  assert.ok(z.search(/= acesGry\(/) >= 0 && z.search(/= acesGry\(/) < z.search(poKrzywej), 'barwa po krzywej PO krzywej tonów');
  assert.equal((z.match(/\bpow\s*\(/g) || []).length, (bez.match(/\bpow\s*\(/g) || []).length, 'blask nie dokłada pow() (ujemna podstawa = NaN w WGSL)');
  const c = buildCompute(kernel);
  assert.match(c, /textureSampleLevel\(/, 'sonda czyta scenę poziomem 0');
  assert.match(c, /fn hdrBezpieczny/, 'sonda przez siatkę NaN / Inf');
  assert.match(c, /for \(/, '64 próbki w pętli');
  bezPow(c, 'sonda');
  assert.deepEqual(Array.from(B.bufor.array), [1, 0, 0, 1], 'start: widoczność 1, środek widocznej części w środku tarczy');
});

test('siła blasku: czysta funkcja rozmiaru kątowego i widoczności — monotoniczna, z sufitem, liniowa w widoczności', () => {
  const katy = [0.001, 0.0023, 0.004, 0.0047, 0.01, 0.02, 0.05, 0.1, 0.187, 0.3, 0.53, 0.9, 1.3];
  for (const poziom of W.SLONCE_BLASKI) {
    let pb = -1, pw = -1;
    for (const k of katy) {
      const o = W.silaBlasku(k, 1, poziom);
      assert.ok(o.blask >= pb - 1e-12 && o.welon >= pw - 1e-12, `${poziom}: monotoniczna w kącie (${k})`);
      assert.ok(o.blask <= W.SLONCE_TUNE.blaskSufit + 1e-12 && o.welon <= W.SLONCE_TUNE.welonSufit + 1e-12, `${poziom}: sufit`);
      assert.ok(Number.isFinite(o.blask) && Number.isFinite(o.welon));
      pb = o.blask; pw = o.welon;
      let pv = -1;
      for (const v of [0, 0.1, 0.25, 0.5, 0.75, 1]) {
        const q = W.silaBlasku(k, v, poziom);
        assert.ok(q.blask >= pv - 1e-12, 'monotoniczna w widoczności');
        assert.ok(Math.abs(q.blask - o.blask * v) < 1e-12 && Math.abs(q.welon - o.welon * v) < 1e-12, 'liniowa w widoczności (shader mnoży przez sondę)');
        pv = q.blask;
      }
    }
    assert.deepEqual(W.silaBlasku(0.1, 0, poziom), { blask: 0, welon: 0 }, 'zasłonięte — zero');
  }
  // Słońce jako punkt (Neptun, skala ×10: ~0,004 rad) nadal błyszczy; z Merkurego (0,53 rad) welon zalewa kadr
  assert.ok(W.silaBlasku(0.004, 1).blask > 0.5, 'punkt błyszczy');
  assert.ok(W.silaBlasku(0.004, 1).welon < 0.01, 'punkt bez welonu');
  assert.ok(W.silaBlasku(0.53, 1).welon > 0.4, 'z bliska welon');
  // poziomy: słaby < średni < mocny
  const s = W.SLONCE_BLASKI.map((p) => W.silaBlasku(0.1, 1, p).blask);
  assert.ok(s[0] < s[1] && s[1] < s[2]);
  // krawędź kadru: w kadrze 1, daleko za nim 0, po drodze malejąco
  assert.equal(W.krawedzBlasku(0, 0, 0.01, 16 / 9), 1);
  let p = 2;
  for (const x of [1.7, 1.8, 1.9, 2.0, 2.1, 2.3]) { const e = W.krawedzBlasku(x, 0, 0.01, 16 / 9); assert.ok(e <= p + 1e-12); p = e; }
  assert.equal(W.krawedzBlasku(3, 0, 0.01, 16 / 9), 0);
  assert.equal(W.krawedzBlasku(1.9, 0, 0.2, 16 / 9), 1, 'brzeg dużej tarczy jeszcze w kadrze');
});

test('wygląd tarczy (wzorzec starAppearance): najmniejszy promień w px, energia zachowana, jasność z rozmiaru', () => {
  const pa = 2 * Math.tan(25 * Math.PI / 180) / 1440;
  const a = W.wygladSlonca(0.0001, pa), b = W.wygladSlonca(0.0002, pa);
  assert.ok(Math.abs(a.px - W.SLONCE_TUNE.minPx) < 1e-9, 'mała tarcza rysowana na minPx');
  // ta sama suma światła: jasność · promień² stała poniżej minimum, gdy jasność nie jest przycięta sufitem
  const a2 = W.wygladSlonca(0.0001, pa * 10), b2 = W.wygladSlonca(0.0002, pa * 10);
  assert.ok(a2.energia < b2.energia && a2.energia > 0);
  const d = W.wygladSlonca(0.53, pa), e = W.wygladSlonca(0.004, pa);
  assert.equal(d.jasnosc, W.SLONCE_TUNE.jasnoscMin, 'duża tarcza — dół jasności');
  assert.ok(e.jasnosc > d.jasnosc * 10, 'mała tarcza jaśniejsza (to samo światło na mniejszym kole)');
  assert.ok(d.barwa[2] < e.barwa[2], 'duża tarcza — głębszy odcień');
  for (const w of [a, b, d, e]) assert.ok(w.barwa.every((c) => c > 0 && c <= 1));
  const lb = W.pociemnienieBrzegu(1), lr = W.pociemnienieBrzegu(0);
  assert.deepEqual(lb, [1, 1, 1]);
  assert.ok(lr[2] < lr[1] && lr[1] < lr[0], 'brzeg czerwieńszy');
});

test('barwy Słońca: cieplejsze po kolei, bez czerwieni z bliska, ta sama luminancja tarczy', () => {
  const pa = 2 * Math.tan(25 * Math.PI / 180) / 1440;
  for (const r of [0.0047, 0.05, 0.53]) {
    const [d, c, p] = W.SLONCE_BARWY.map((k) => W.wygladSlonca(r, pa, undefined, k));
    const lum = (w) => w.barwa[0] * 0.2126 + w.barwa[1] * 0.7152 + w.barwa[2] * 0.0722;
    for (const w of [c, p]) {
      assert.ok(Math.abs(lum(w) - lum(d)) < 1e-12, `r ${r}: ta sama luminancja tarczy co dzisiejsza (${lum(w)} / ${lum(d)})`);
      assert.ok(w.barwa[0] > w.barwa[1] && w.barwa[1] > w.barwa[2], 'szczyt w czerwieni');
    }
    assert.ok(d.barwa[0] === 1 && d.barwa.every((v) => v <= 1), 'dzisiejsza bez mnożnika (szczyt 1)');
    const rel = (w, i) => w.barwa[i] / w.barwa[0];
    assert.ok(rel(d, 2) > rel(c, 2) && rel(c, 2) > rel(p, 2), `r ${r}: niebieski (wobec czerwieni) maleje z ociepleniem`);
    assert.ok(rel(d, 1) > rel(c, 1) && rel(c, 1) > rel(p, 1), `r ${r}: zielony (wobec czerwieni) maleje z ociepleniem`);
    assert.ok(d.jasnosc === c.jasnosc && c.jasnosc === p.jasnosc, 'jasność powierzchni z rozmiaru — ta sama');
    assert.ok(p.barwa[1] / p.barwa[0] >= 0.5 && p.barwa[2] / p.barwa[0] >= 0.2, `r ${r}: pomarańczowa, nie czerwony karzeł (${p.barwa})`);
  }
  assert.deepEqual(W.wygladSlonca(0.01, pa).barwa, W.wygladSlonca(0.01, pa, undefined, 'dzisiejsza').barwa, 'domyślnie wzorzec');
  assert.deepEqual(W.wygladSlonca(0.01, pa, undefined, 'zla').barwa, W.wygladSlonca(0.01, pa).barwa, 'klucz spoza listy — dzisiejsza');
});

test('przełączniki: wybory w jednym miejscu, wpisy rejestru (na żywo), ustawSlonce', () => {
  const ids = WPISY_PRZELACZNIKOW_SLONCA.map((w) => w.id);
  assert.deepEqual(ids, ['slonce', 'slonceBlask', 'slonceBarwa', 'slonceSmugi']);
  assert.deepEqual(W.SLONCE_DOMYSLNE, { wariant: 'nowe', blask: 'sredni', barwa: 'cieplejsza', smugi: 'mocne' }, 'decyzja użytkownika 2026-12-14; smugi mocne — cień bryły i mgiełka (runda 6, 2026-12-15)');
  for (const w of WPISY_PRZELACZNIKOW_SLONCA) {
    assert.equal(w.tryb, 'naZywo');
    assert.ok(w.opcje.length >= 2 && w.opcje.some((o) => o.wartosc === w.domyslna));
  }
  assert.deepEqual(W.ustawSlonce({ wariant: 'dawne', blask: 'mocny', barwa: 'pomaranczowa', smugi: 'subtelne' }), { wariant: 'dawne', blask: 'mocny', barwa: 'pomaranczowa', smugi: 'subtelne' });
  WPISY_PRZELACZNIKOW_SLONCA[0].przyZmianie('nowe');
  WPISY_PRZELACZNIKOW_SLONCA[1].przyZmianie('slaby');
  WPISY_PRZELACZNIKOW_SLONCA[2].przyZmianie('dzisiejsza');
  WPISY_PRZELACZNIKOW_SLONCA[3].przyZmianie('wylaczone');
  assert.deepEqual(W.ustawSlonce({ wariant: 'zle', blask: 'zle', barwa: 'zle', smugi: 'zle' }), { wariant: 'nowe', blask: 'slaby', barwa: 'dzisiejsza', smugi: 'wylaczone' }, 'wartości spoza list pomijane');
  W.ustawSlonce(W.SLONCE_DOMYSLNE);
});

test('bez flagi jednego świata: Core3D nie włącza blasku, DirectSun nie tworzy nowego Słońca', () => {
  const B = utworzBlaskSlonca();
  const fake = Object.assign(Object.create(Core3D), {
    _blask: B, jedenSwiat: false, slonceStats: { klatki: 0 }, _blaskOut: { blask: 0, welon: 0 }, _sondaDue: false,
    slonceNowe: { on: true, x: 0, y: 1e6, z: 0, kat: 0.1, katPrawdziwy: 0.1, rad: [3, 3, 3], barwa: [1, 1, 1] },
    cameraPersp: new THREE.PerspectiveCamera(50, 16 / 9, 1, 1e7)
  });
  fake.cameraPersp.up.set(0, 0, 1); fake.cameraPersp.lookAt(0, 1, 0); fake.cameraPersp.updateMatrixWorld(true);
  fake._updateSunGlare(true);
  assert.equal(B.uBlask.value.w, 0); assert.equal(fake._sondaDue, false);
  // z flagą i Słońcem przed kamerą — blask i sonda
  fake.jedenSwiat = true;
  fake.frameNowMs = () => 1000;
  fake._sondaT = -1;
  fake._updateSunGlare(true);
  assert.ok(B.uBlask.value.w > 0, 'blask w jednym świecie');
  assert.equal(fake._sondaDue, true);
  assert.ok(Math.abs(B.uBlask.value.x) < 1e-9 && Math.abs(B.uBlask.value.y) < 1e-9, 'Słońce na osi kamery — środek kadru');
  // kamera ortho / inne strony: bez blasku
  B.uBlask.value.w = 0; fake._sondaDue = false;
  fake._updateSunGlare(false);
  assert.equal(B.uBlask.value.w, 0);
  // za kamerą — bez blasku
  fake.cameraPersp.lookAt(0, -1, 0); fake.cameraPersp.updateMatrixWorld(true);
  fake._updateSunGlare(true);
  assert.equal(B.uBlask.value.w, 0);
  // źródła: DirectSun tworzy nowe Słońce tylko przy fladze; _updatePostUniforms gasi blask w każdym renderze
  const ps = read('src/3d/planet3d.assets.js');
  assert.match(ps, /if \(jedenSwiatOn\(\)\) this\.nowe = new SlonceNowe\(enableRingPlanetLayer, \[this\.mesh, this\.corona\]\);/, 'nowe Słońce tylko przy fladze; dawna kula i korona w jego rozgrzewce');
  const core = read('src/3d/core3d.js');
  const post = core.slice(core.indexOf('  _updatePostUniforms('), core.indexOf('\n  },', core.indexOf('  _updatePostUniforms(')));
  assert.match(post, /this\._blask\.uBlask\.value\.w = 0;/);
  const uber = read('src/3d/slonce/blaskSlonca.js');
  assert.match(uber, /If\(S0\.add\(W0\)\.greaterThan\(1e-5\)/, 'siła 0 — gałąź pominięta');
});

test('rzut tarczy z kątów: duża tarcza ze środkiem daleko poza kadrem wchodzi brzegiem (Merkury, 32:9)', () => {
  const th = Math.tan(25 * Math.PI / 180), asp = 32 / 9, kat = 0.6;
  const wOsi = (katOdOsi, bok = 1) => [Math.sin(katOdOsi) * bok, 0, Math.cos(katOdOsi)];
  // na osi: promień = tg(kąt) / tg(pół FOV), środek w środku kadru
  const r0 = W.rzutTarczy(0, 0, 1, kat, th, asp);
  assert.ok(Math.abs(r0.R - Math.tan(kat) / th) < 1e-12 && r0.kraw === 1 && r0.x === 0 && r0.y === 0);
  // środek 70° od osi w poziomie: brzeg na 70° − 34° = 36° < pół FOV w poziomie (~59° przy 32:9) — tarcza w kadrze
  const r1 = W.rzutTarczy(...wOsi(70 * Math.PI / 180), kat, th, asp);
  assert.equal(r1.kraw, 1, 'tarcza wchodzi bokiem w kadr — blask jest');
  assert.ok(r1.x > asp, 'środek poza kadrem');
  assert.ok(Math.abs((r1.x - r1.R) - Math.tan(70 * Math.PI / 180 - kat) / th) < 1e-9, 'koło styczne do prawdziwego najbliższego brzegu');
  // dawny rachunek (promień na osi, odstęp środka): x = tg 70° / tg 25° ≈ 5,9, R = tg 0,6 / tg 25° ≈ 1,47 — brzeg 2,8 za kadrem → 0
  assert.equal(W.krawedzBlasku(Math.tan(70 * Math.PI / 180) / th, 0, Math.tan(kat) / th, asp), 0);
  // środek ZA kamerą (100°), brzeg na 66° — poza kadrem 32:9 (~59°), ale w zapasie wygaszenia lub poza nim; 150° — nic
  const r2 = W.rzutTarczy(...wOsi(150 * Math.PI / 180), 0.3, th, asp);
  assert.equal(r2.kraw, 0);
  // brzeg tuż za krawędzią — wygaszenie malejące z odstępem (bez skoku)
  let p = 2;
  for (let a = 55; a <= 75; a += 2) { const r = W.rzutTarczy(...wOsi((a + 34.4) * Math.PI / 180), kat, th, asp); assert.ok(r.kraw <= p + 1e-12); p = r.kraw; }
  assert.equal(p, 0);
});

test('kwadrat korony z zasięgu tego, co widać (nie stałe 18 h); zegar animacji zawija się raz na dobę', async () => {
  const { zasiegKorony, OKRES_CZASU_SLONCA } = await import('../src/3d/slonce/slonceNowe.js');
  const { KORONA_H } = await import('../src/3d/slonce/slonceNowe.tsl.js');
  assert.equal(OKRES_CZASU_SLONCA, 86400);
  // duża ciemna tarcza (z Ziemi: kąt 0,2, blask 5) — kilka h, nie 18; punkt jasny (Neptun ×10) — dalej, ale ≤ KORONA_H
  const kk = (kat) => (kat / 0.0047) ** 2 * 1.6e-6;
  const duza = zasiegKorony(5, 5 * kk(0.2), 0.2), mala = zasiegKorony(60, 60 * kk(0.004), 0.004);
  assert.ok(duza > 1 && duza < 4, `duża tarcza ${duza}`);
  assert.ok(mala > duza && mala < KORONA_H, `punkt ${mala}`);
  // monotoniczny w jasności
  assert.ok(zasiegKorony(20, 0, 0.01) > zasiegKorony(5, 0, 0.01));
});

test('moduł Słońca: rejestruje trzy przełączniki w rejestrze gry (na żywo), wartość z zapisu działa od startu', async () => {
  const { utworzRejestr } = await import('../src/gra/przelaczniki.js');
  const { modulSlonca } = await import('../src/gra/slonce/modul.js');
  const pam = new Map([['hullfall.gra.przelaczniki', JSON.stringify({ slonceBlask: 'mocny' })]]);
  const magazyn = { getItem: (k) => pam.get(k) ?? null, setItem: (k, v) => pam.set(k, v) };
  const R = utworzRejestr({ magazyn });
  W.ustawSlonce(W.SLONCE_DOMYSLNE);
  await modulSlonca.start({ przelaczniki: R });
  assert.ok(R.ma('slonce') && R.ma('slonceBlask') && R.ma('slonceBarwa') && R.ma('slonceSmugi'));
  assert.equal(W.SLONCE_STAN.blask, 'mocny', 'zapisany wybór działa od startu');
  R.ustaw('slonce', 'dawne');
  assert.equal(W.SLONCE_STAN.wariant, 'dawne', 'na żywo');
  const h = modulSlonca.hak();
  assert.deepEqual(h.ustaw({ wariant: 'nowe', blask: 'slaby', barwa: 'pomaranczowa', smugi: 'subtelne', bezBlasku: true }), { wariant: 'nowe', blask: 'slaby', barwa: 'pomaranczowa', smugi: 'subtelne', bezBlasku: true });
  assert.equal(R.wartosc('slonceBlask'), 'slaby', 'hak narzędzi idzie przez rejestr');
  assert.equal(R.wartosc('slonceBarwa'), 'pomaranczowa');
  assert.equal(R.wartosc('slonceSmugi'), 'subtelne');
  h.ustaw({ bezBlasku: false });
  W.ustawSlonce(W.SLONCE_DOMYSLNE);
});
