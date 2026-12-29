// Demo statków 3D — ŁADUNEK RUDY we frachtowcu (`dema/statki-3d/ladunek/`): zapas z kontenerów, wysyp przy śmierci,
// ranie i odłamie, bilans ziaren (zapas + lecące + usunięte = stan początkowy), budżet puli, odbicia ziaren od kadłubów,
// kształt bryłki z huty i WGSL obrazu. Moduły czyste w Node (bez GPU, bez czasu ściany).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';

globalThis.window = globalThis.window || {};
const R = await import('../dema/statki-3d/ladunek/ruda.js');
const { daneBryly } = await import('../dema/statki-3d/ladunek/bryla.js');
const { ZiarnaObraz } = await import('../dema/statki-3d/ladunek/obraz.js');
const { utworzCialoOkretu, krokCial } = await import('../dema/statki-3d/fizyka/cialo.js');
const { pudlaKontenerow } = await import('../dema/statki-3d/obraz/modelGlbDane.js');
const { GRAIN, ORES } = await import('../dema/ring-dzielnice/huta/ruda/rudy.js');
const { utworzScene } = await import('../dema/statki-3d/obraz/scena.js');
const { allocatedBytes, untilSteady } = await import('./helpers/alokacje.mjs');

function zZiarnem(s, fn) {
  const orig = Math.random;
  let a = s >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}

test('ładunek: pudła kontenerów z obiektów modelu (pokrywa łączy się z kontenerem), zapas na komórkę z objętości', () => {
  const box = (x0, y0, z0, x1, y1, z1) => { const pos = new Float32Array([x0, y0, z0, x1, y1, z1, x0, y1, z1]); return pos; };
  const L = pudlaKontenerow([
    { obiekt: 'detal__kontener-11-L-D', pos: box(0, 0, 0, 55, 33, 28) },
    { obiekt: 'detal__kontener-11-L-D', pos: box(0, 0, 0, 10, 10, 10) },
    { obiekt: 'pokrywa-kont_j', pos: box(0, 0, 28, 55, 33, 29) },
    { obiekt: 'pancerz__plyta', pos: box(-500, -500, 0, 500, 500, 10) },
  ]);
  assert.equal(L.length, 1);
  assert.deepEqual(L[0].min, [0, 0, 0]); assert.deepEqual(L[0].max, [55, 33, 29]);
  const s = { nx: 10, ny: 10, cs: 15, X0: -30, Y0: -30 };
  const z = R.zapasZKontenerow(s, L, null, 1);
  const V = 55 * 33 * 29;
  assert.ok(Math.abs(z.start - V / R.OBJ_ZIARNA) < 12, `ziarna ${z.start} ≈ ${(V / R.OBJ_ZIARNA).toFixed(0)}`);
  assert.equal(R.OBJ_ZIARNA, GRAIN.cell * GRAIN.cell * GRAIN.layer);
  let kom = 0; for (const v of z.zapas) if (v > 0) kom++;
  assert.ok(kom >= 9 && kom <= 12, `komórek z ładunkiem ${kom}`);
  // szablon wycina komórki poza okrętem
  const sz = new Uint8Array(100); const z2 = R.zapasZKontenerow(s, L, sz, 1);
  assert.equal(z2.start, 0);
});

/** Okręt próbny z ładunkiem w pasie komórek (prostokąt w środku). */
function okretZLadunkiem(o = {}) {
  const c = utworzCialoOkretu({ x: 0, y: 0, kat: 0 });
  const s = c.siatka;
  const ladownie = [{ min: [-120, -40, -10], max: [120, 40, 20] }];
  const l = new R.LadunekRudy({ siatka: s, ladownie, szablon: c.szablon, ruda: 'zelazo', ...o });
  return { c, s, l };
}

test('ładunek: rozerwana komórka sypie się porcjami z miejsca śmierci, rana wysypuje część zapasu; bilans = 0 po każdym kroku', () => zZiarnem(3, () => {
  const { c, s, l } = okretZLadunkiem();
  const pula = new R.PulaZiaren(4096);
  const bil = () => R.bilansRudy([l], pula);
  assert.ok(l.start > 200, `zapas ${l.start}`);
  assert.equal(bil().roznica, 0);
  let st = c.stan(); l.aktualizuj(st, pula, { energia: 300, tZ: st.czas });
  // trafienie w środek ładunku
  c.traf(0, -20, 'yamato', { sonda: 12 });
  st = c.stan(); l.aktualizuj(st, pula, { energia: 300, tZ: st.czas });
  assert.ok(st.liczbaNowych > 0);
  assert.ok(pula.zywe > 0, 'ziarna w locie od razu');
  assert.equal(bil().roznica, 0);
  const po1 = pula.zywe;
  for (let i = 0; i < 40; i++) { krokCial([c]); st = c.stan(); l.aktualizuj(st, pula, { energia: 300, tZ: st.czas }); assert.equal(bil().roznica, 0, `krok ${i}`); }
  assert.ok(pula.zywe > po1 + 100, `struga przez kolejne kroki: ${po1} → ${pula.zywe}`);
  // ziarna startują przy komórkach okrętu (w pobliżu ładowni), lecą w obie półkule pionu
  const P = [0, 0, 0]; let gora = 0, dol = 0;
  for (let i = 0; i < pula.uzyte; i++) {
    const o = i * R.ZIARNO_FLOAT;
    if (pula.dane[o + 15] === 0) continue;
    assert.ok(Math.abs(pula.dane[o]) < 400 && Math.abs(pula.dane[o + 1]) < 300, 'start przy ładowni');
    if (pula.dane[o + 6] > 0) gora++; else dol++;
    pula.pozycja(i, st.czas + 1, P);
    assert.ok(Number.isFinite(P[0] + P[1] + P[2]));
  }
  assert.ok(gora > 10 && dol > 10, `pion: w górę ${gora}, w dół ${dol}`);
  c.zwolnij();
}));

test('ładunek: budżet usuwa najstarsze poza kadrem; przy pełnej puli w kadrze ziarna przepadają; bilans zostaje 0', () => zZiarnem(4, () => {
  const { c, l } = okretZLadunkiem();
  const pula = new R.PulaZiaren(256, { ...R.NASTAWY_RUDY, rezerwa: 64 });
  const bil = () => R.bilansRudy([l], pula);
  let st = c.stan();
  c.traf(0, -20, 'yamato', { sonda: 12 }); c.traf(-80, -20, 'yamato', { sonda: 12 }); c.traf(80, -20, 'yamato', { sonda: 12 });
  st = c.stan(); l.aktualizuj(st, pula, { energia: 500, tZ: st.czas });
  let t = st.czas;
  for (let i = 0; i < 60; i++) {
    krokCial([c]); st = c.stan(); t = st.czas; l.aktualizuj(st, pula, { energia: 500, tZ: t });
    // kadr: tylko x < 0 (połowa ziaren poza kadrem)
    pula.budzet(t + 8, (x) => x < 0, [0, 0]);
    assert.equal(bil().roznica, 0, `krok ${i}`);
    assert.ok(pula.zywe <= 256);
  }
  assert.ok(pula.licz.budzet > 0, 'budżet usuwał');
  const P = [0, 0, 0];
  let wKadrze = 0;
  for (let i = 0; i < pula.uzyte; i++) if (pula.dane[i * R.ZIARNO_FLOAT + 15]) { pula.pozycja(i, t + 8, P); if (P[0] < 0) wKadrze++; }
  assert.ok(wKadrze > 0);
  // odlot: dalej niż odlotMax od środka — usuwane zawsze
  const ile = pula.zywe;
  pula.budzet(t + 1000, null, [0, 0]);
  assert.ok(pula.zywe < ile);
  assert.equal(bil().roznica, 0);
  c.zwolnij();
}));

test('ładunek: odbicie ziarna od kadłuba — ciągłe położenie i orientacja w chwili odbicia, ziarno wychodzi', () => {
  const nx = 20, ny = 10, N = nx * ny;
  const st = { nx, ny, cs: 15, X0: 0, Y0: 0, cialo: new Int16Array(N), liczbaCial: 1, ciala: [{ zywe: N, c: 1, s: 0, tx: 0, ty: 0, x: 0, y: 0, vx: 0, vy: 0, w: 0 }] };
  const h = { st, pozy: null, mapa: { w: (x, y) => (x >= 0 && y >= 0 && x < 300 && y < 150 ? 30 : -Infinity), zMax: 30, zMin: -10 }, zMin: new Float32Array(N).fill(-10) };
  const pula = new R.PulaZiaren(64);
  const i = pula.dodaj(150, 75, 60, 0, 5, 0, -150, 7, 123456);
  pula.zakres([0, 0]);
  const p0 = [0, 0, 0], p1 = [0, 0, 0];
  let tb = -1;
  for (let n = 1; n < 60 && tb < 0; n++) {
    const t = n / 60;
    pula.pozycja(i, t, p0);
    if (pula.odbijZiarna([h], t) > 0) { tb = t; pula.pozycja(i, t, p1); }
  }
  assert.ok(tb > 0);
  for (let j = 0; j < 3; j++) assert.ok(Math.abs(p1[j] - p0[j]) < 1e-3);
  const o = i * R.ZIARNO_FLOAT;
  assert.ok(pula.dane[o + 6] > 0 && pula.dane[o + 6] < 150, `vz ${pula.dane[o + 6]}`);
  const z = pula.zakres([0, 0]);
  assert.deepEqual(z, [i, 1], 'wiersz do wysyłki');
  // co 2: połowa ziaren na krok
  const ile = pula.licz.odbicia;
  for (let n = 1; n < 30; n++) pula.odbijZiarna([h], tb + n / 60, 2, n);
  assert.equal(pula.licz.odbicia, ile, 'po odbiciu już wychodzi');
});

test('ładunek: wysyp i odbicia bez alokacji w kroku', async () => {
  const { c, l } = okretZLadunkiem();
  const pula = new R.PulaZiaren(8192);
  const st0 = c.stan();
  const nx = 20, ny = 10, N = nx * ny;
  const sth = { nx, ny, cs: 15, X0: -150, Y0: -75, cialo: new Int16Array(N), liczbaCial: 1, ciala: [{ zywe: N, c: 1, s: 0, tx: 0, ty: 0, x: 0, y: 0, vx: 0, vy: 0, w: 0 }] };
  const h = [{ st: sth, pozy: null, mapa: { w: () => 30, zMax: 30, zMin: -10 }, zMin: new Float32Array(N).fill(-10) }];
  zZiarnem(5, () => { c.traf(0, -20, 'yamato', { sonda: 12 }); });
  const st = c.stan();
  l.aktualizuj(st, pula, { energia: 300, tZ: st.czas });
  const opc = { energia: 300, tZ: st.czas };
  const krok = () => { opc.tZ += 1 / 60; st.liczbaNowych = 0; l.aktualizuj(st, pula, opc); pula.odbijZiarna(h, opc.tZ); };
  const b = await untilSteady(() => allocatedBytes(krok, 100), (x) => x < 8000, { warm: () => { for (let i = 0; i < 50; i++) krok(); } });
  assert.ok(b < 8000, `${b} B na 100 kroków`);
  c.zwolnij();
  void st0;
});

test('ładunek: bryłka z generatora huty (4 kroje, 12 ścian, promień ≤ 1); WGSL obrazu buduje się, pula = bufor instancji', () => {
  const { verts, data } = daneBryly();
  assert.equal(verts, 12 * 3);
  let rmax = 0; for (let v = 0; v < verts; v++) for (let s = 0; s < 4; s++) rmax = Math.max(rmax, Math.hypot(data[v * 12 + s * 3], data[v * 12 + s * 3 + 1], data[v * 12 + s * 3 + 2]));
  assert.ok(rmax <= 1 + 1e-6 && rmax > 0.99);
  const pula = new R.PulaZiaren(64);
  const ob = new ZiarnaObraz({ pula, ruda: 'miedz' });
  assert.ok(ob.bufor.isInstancedInterleavedBuffer && ob.bufor.array === pula.dane);
  assert.equal(ob.ruda.id, 'miedz');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const sc = utworzScene();
  const b = renderer.backend.createNodeBuilder(ob.siatka, renderer);
  b.material = ob.material; b.scene = sc.scena; b.camera = new THREE.OrthographicCamera();
  const ln = renderer.lighting.getNode(b.scene, b.camera); ln.setLights([sc.slonce, sc.wypelnienie]); b.lightsNode = ln;
  b.context.material = ob.material;
  b.build();
  assert.ok(b.vertexShader.length > 500 && b.fragmentShader.length > 200);
  // zmiana rudy = wartości uniformów (ten sam materiał)
  const m0 = ob.material;
  for (const o of ORES) { ob.ustawRude(o.id); assert.equal(ob.material, m0); }
  ob.zwolnij();
});

// ------------------------------------------------------------------------------------------------------------- pył

const PY = await import('../dema/statki-3d/ladunek/pyl.js');
const { PylObraz } = await import('../dema/statki-3d/ladunek/pylObraz.js');

test('pył: kłąb z wysypu — jedzie prędkością wysypu bez hamowania, rośnie i rzednie (gęstość ∝ (r0 / r)²), gaśnie', () => {
  const p = new PY.PulaPylu(64);
  const W = p.wej;
  W.set([100, 50, 5, 300, 0, 0, 1.0, 40, 1]);
  const i = p.zdarzenie();
  assert.ok(i >= 0);
  const o = i * PY.KLAB_FLOAT, D = p.dane;
  // ruch: prędkość wysypu + rozrzut ≤ `rozrzut`
  assert.ok(Math.hypot(D[o + 4] - 300, D[o + 5], D[o + 6]) <= PY.NASTAWY_PYLU.rozrzut + 1e-6);
  const s = [0, 0, 0];
  const a = p.stan(i, 1.1, [0, 0, 0]).slice(), b = p.stan(i, 2.0, [0, 0, 0]).slice();
  assert.ok(b[0] > a[0], 'rośnie');
  assert.ok(b[1] < a[1], 'rzednie');
  p.stan(i, 1.0 + D[o + 7] + 0.01, s);
  assert.equal(s[1], 0, 'po życiu — martwy');
  assert.equal(p.stan(i, 0.5, s)[1], 0, 'przed narodzinami — nic');
});

test('pył: budżet — scalanie zdarzeń w kroku (jedna zasłona), tempo kłębów, pierścień; wyłączony — nic', () => {
  const p = new PY.PulaPylu(PY.NASTAWY_PYLU.cap);
  const W = p.wej;
  // 200 zdarzeń w jednym kroku w kwadracie 60 × 60 j. — scalone do kilku kłębów
  for (let j = 0; j < 200; j++) { W.set([(j % 10) * 6, Math.floor(j / 10) * 3, 0, 0, 0, 0, 1.0, 5, 0]); p.zdarzenie(); }
  assert.ok(p.licz.klebyNowe <= PY.NASTAWY_PYLU.naKrok, `kłęby w kroku ${p.licz.klebyNowe}`);
  assert.ok(p.licz.scalone > 100, `scalone ${p.licz.scalone}`);
  // 10 s zdarzeń rozproszonych, 60 kroków/s — kłębów najwyżej tempo × czas (+ zapas pierwszego kroku)
  const n0 = p.licz.klebyNowe;
  for (let k = 1; k <= 600; k++) for (let j = 0; j < 5; j++) { W.set([k * 100 + j * 40, 0, 0, 0, 0, 0, 1.0 + k / 60, 3, 0]); p.zdarzenie(); }
  const nowe = p.licz.klebyNowe - n0;
  assert.ok(nowe <= PY.NASTAWY_PYLU.tempo * 10 + PY.NASTAWY_PYLU.naKrok + 1, `kłębów ${nowe} w 10 s`);
  assert.ok(nowe > PY.NASTAWY_PYLU.tempo * 10 * 0.9);
  assert.ok(p.uzyte <= p.cap);
  // pierścień: cap > tempo × życie — nadpisywany kłąb już zgasł
  assert.ok(PY.NASTAWY_PYLU.cap > PY.NASTAWY_PYLU.tempo * PY.NASTAWY_PYLU.zycieMax);
  p.wlaczony = false;
  const z = p.licz.zdarzenia;
  W.set([0, 0, 0, 0, 0, 0, 20, 5, 1]);
  assert.equal(p.zdarzenie(), -1);
  assert.equal(p.licz.zdarzenia, z);
});

test('pył: wysyp ładunku zgłasza kłęby (rozerwanie i struga), bez alokacji w kroku', async () => {
  const { c, l } = okretZLadunkiem();
  const pula = new R.PulaZiaren(8192), pyl = new PY.PulaPylu();
  l.pyl = pyl;
  zZiarnem(6, () => { c.traf(0, -20, 'yamato', { sonda: 12 }); });
  const st = c.stan();
  const opc = { energia: 300, tZ: st.czas };
  l.aktualizuj(st, pula, opc);
  assert.ok(pyl.licz.zdarzenia > 0 && pyl.licz.klebyNowe > 0);
  const krok = () => { opc.tZ += 1 / 60; st.liczbaNowych = 0; l.aktualizuj(st, pula, opc); };
  const b = await untilSteady(() => allocatedBytes(krok, 100), (x) => x < 8000, { warm: () => { for (let i = 0; i < 50; i++) krok(); } });
  assert.ok(b < 8000, `${b} B na 100 kroków`);
  c.zwolnij();
});

test('pył: WGSL obrazu buduje się (kula z normalną, słońce sceny, krycie pod progiem), materiał przezroczysty jednoprzebiegowy', () => {
  const p = new PY.PulaPylu(32);
  const ob = new PylObraz({ pula: p, ruda: 'glin' });
  assert.ok(ob.bufor.isInstancedInterleavedBuffer && ob.bufor.array === p.dane);
  const m = ob.material;
  assert.equal(m.transparent, true); assert.equal(m.depthWrite, false); assert.equal(m.forceSinglePass, true); assert.equal(m.lights, false);
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const sc = utworzScene();
  const b = renderer.backend.createNodeBuilder(ob.siatka, renderer);
  b.material = m; b.scene = sc.scena; b.camera = new THREE.OrthographicCamera();
  b.context.material = m;
  b.build();
  assert.ok(b.vertexShader.length > 300 && b.fragmentShader.length > 500);
  assert.doesNotMatch(b.vertexShader + b.fragmentShader, /\bpow\s*\(/, 'bez pow()');
  ob.zwolnij();
});
