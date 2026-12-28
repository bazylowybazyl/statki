import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Fn, cameraWorldMatrix, float, normalViewGeometry, vec4 } from 'three/tsl';
import { LOT_FLOAT, POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { MAX_MOC } from '../src/okrety-szkielet/plyty/mocowania.js';
import { zastosujSwiatloKadluba, swiatloBelek } from '../src/3d/okretySzkielet/swiatloKadluba.js';
import { ZRODLA } from '../src/3d/swiatloZrodel.js';
import { acesGryCpu, linearDoSrgbCpu } from '../src/3d/tsl/kolorGry.js';
import { scenaKadluba } from './helpers/pikselKadluba.mjs';
import { WYRWY, WyrwyOkretu, ileLamp, odblask, zarWygasa, zywaBelka } from '../src/3d/okretySzkielet/swiatloWyrw.js';
import { SwiatloWyrw } from '../src/3d/okretySzkielet/swiatloWyrw3D.js';
import { ZasilanieObrazu } from '../src/3d/okretySzkielet/zasilanie.js';
import { wartosciDrgan } from '../src/3d/okretySzkielet/drganiaTSL.js';
import { LightGrid, LIGHT_FLOATS, MODEL_LIGHT_OWNER, OMNI, OMNI_WYRWA } from '../src/3d/fx/lightGrid.js';
import { compileAsyncNaCelu } from '../src/3d/rozgrzewka.js';
import { createShipPower } from '../src/game/shipPower.js';
import { ustawSlady } from '../src/gra/walka/sladyTrafien.js';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { WYDAJNOSC } from './helpers/wydajnosc.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const komora = { rdzen: { x: 0, y: 0, z: -30, r: 20 } };
const model = { oczko: 1, promien: 600, glb: { partie: [{ material: { name: 'rdzenNiebieski', emissiveFactor: [0.05, 0.3, 1] } }] } };

function probka(n = 5) {
  const M = { n: 1024, rozmiar: new Float32Array(1024).fill(60) };
  const sz = { a: new Int32Array(n), b: new Int32Array(n), niewid: new Uint8Array(n),
    klasa: new Uint8Array(n), przekroj: new Float32Array(n).fill(16) };
  const X = new Float64Array(6 * n);
  for (let i = 0; i < n; i++) {
    sz.a[i] = 2 * i; sz.b[i] = 2 * i + 1;
    const x = (i - 2) * 32;
    X.set([x, -10, -12, x, 10, -12], i * 6);
  }
  const ok = { sz, X, stan: { M }, czescWezla: new Uint8Array(2 * n), zerw: new Uint8Array(n),
    d: model, dzialajacy: true, zniszczony: false, wnStan: { rdzen: 1 } };
  const S = new WyrwyOkretu(ok, komora);
  return { ok, S, w: S.lista[0] };
}

function otworz(S, ile = 8) {
  for (let i = 0; i < ile; i++) S.oderwanie(i, i % 2, 0, 0, 0);
}

test('tylko odsłonięte całe belki kadłuba, jedna płyta bez lampy, naprawa i reset', () => {
  const { ok, S, w } = probka();
  otworz(S, 1);
  assert.equal(ileLamp(w), 0);
  otworz(S);
  assert.equal(w.n, 8, 'to samo oderwanie tylko raz');
  assert.equal(ileLamp(w), 3);
  assert.equal(S.ile, 1);
  assert.equal(w.komora, komora.rdzen);
  ok.zerw[2] = 1; ok.czescWezla[2] = 1; ok.sz.niewid[0] = 1;
  const kol = new Int32Array(10);
  kol[8] = kol[9] = -1;
  S.wybierz(ok, kol, 3, 100);
  assert.equal(w.ile, 1);
  assert.equal(w.miejsca[0].e, 3);
  ok.X[18] = NaN;
  assert.equal(zywaBelka(ok, 3, kol), false);
  for (let i = 0; i < 7; i++) S.napraw(i);
  assert.equal(ileLamp(w), 0);
  S.napraw(7);
  assert.equal(S.ile, 0);
  otworz(S);
  S.zgas(5);
  S.reset();
  assert.equal(S.smierc, Infinity);
  assert.equal(S.ile, 0);
  assert.ok(!S.plyty.some(Boolean));
  S.oderwanie(0, 800, 0, 0, 7);
  assert.equal(w.ile, 0);
  assert.equal(w.komora, null);
});

test('sześć drobnych ubytków ustępuje miejsca salwie w inną część kadłuba', () => {
  const { S } = probka();
  for (let i = 0; i < 6; i++) S.oderwanie(i, i * 200, 0, 0, i);
  for (let i = 6; i < 20; i++) S.oderwanie(i, -500, 0, 0, 8);
  assert.equal(S.ile, 6);
  assert.equal(ileLamp(S.lista[0]), 3);
  assert.equal(S.plyty[0], 0);
  S.napraw(0);
  assert.equal(S.lista[0].n, 14);
});

test('setki oderwań mają jeden budżet przeglądu, na wraku bez przeglądu', () => {
  const { S, ok } = probka(3500);
  for (let i = 0; i < 1000; i++) S.oderwanie(i, i % 10 * 200, 0, 0, 5);
  assert.equal(S.ile, 6);
  assert.ok(S.lista.every(w => w.szukaj === 0 && ileLamp(w) <= 3));
  assert.equal(S.wybierz(ok, null, 6, WYRWY.belkiNaKlatke), 0);
  assert.equal(S.lista.reduce((s, w) => s + w.szukaj, 0), WYRWY.belkiNaKlatke);
  ok.zniszczony = true;
  assert.equal(S.wybierz(ok, null, 7, WYRWY.belkiNaKlatke), WYRWY.belkiNaKlatke);
});

test('ciepło przechodzi płynnie w alarm, ciężkie trafienie lokalnie gasi lampę, przerwy między seriami 1–6 s', () => {
  const { S, w, ok } = probka();
  otworz(S);
  const yamato = { r: 130, czas: 7.4 };
  S.trafienie([0,0,0], 0.1, yamato);
  assert.equal(zarWygasa(w, 1), 0);
  assert.ok(zarWygasa(w, 3) > 0 && zarWygasa(w, 3) < zarWygasa(w, 5));
  assert.equal(zarWygasa(w, 8), 1);
  S.trafienie([800,0,0], 12, yamato);
  S.wybierz(ok, null, 12, 100);
  const z = { faza: { x: 2 } };
  S.animuj(w, z, 0, 12);
  const p = w.puls[0];
  assert.ok(p >= 0.25);
  S.trafienie([0,0,0], 12, yamato);
  S.animuj(w, z, 0, 12);
  assert.ok(w.puls[0] < p * 0.1);
  for (let i = 0; i < 8; i++) {
    const koniec = w.nastepna + w.seria;
    S.animuj(w, z, 0, w.nastepna);
    assert.equal(w.wiek, 0);
    S.animuj(w, z, 0, koniec);
    assert.equal(w.wiek, -1);
    assert.ok(w.nastepna - koniec >= 1 && w.nastepna - koniec <= 6);
  }
  assert.ok(odblask({ rdzen: 0.4 }, 8) > odblask({ rdzen: 1 }, 8));
  assert.equal(odblask({ rdzen: 0.4, rdzenZniszczony: true }, 8), 0);
});

function bitwa(n = 1) {
  const fx = new SwiatloWyrw(), grid = new LightGrid(), kamera = new THREE.PerspectiveCamera();
  const sw = { obrazy: [], fiz: {}, grupa: new THREE.Group() };
  kamera.position.set(1e7, -5e6, 2500);
  kamera.updateMatrixWorld();
  for (let i = 0; i < n; i++) {
    const { ok, S, w } = probka();
    const grupa = new THREE.Group(), zasilanie = new ZasilanieObrazu(ok.d);
    zasilanie.ustaw(ok);
    grupa.position.set(1e7 + i * 8, -5e6 + 0.125, 0);
    grupa.updateMatrixWorld();
    otworz(S); w.nastepna = 20;
    sw.obrazy.unshift({ d: ok.d, okret: ok, drg: wartosciDrgan(), bryly: new Map([[ok.sz, { kol: null }]]),
      partie: { grupa, zasilanie, slady: { swiatlo: S } } });
  }
  const krok = t => { grid.begin(1e7, -5e6); fx.klatka(sw, grid, kamera, t); };
  return { fx, sw, grid, kamera, krok, ob: sw.obrazy[0] };
}

test('światła i bryły są w tym samym miejscu, odcięcie, prąd, ręczny wrak i ostatnie zwarcie', () => {
  const { fx, grid, krok, ob, sw } = bitwa();
  const ok = ob.okret, z = ob.partie.zasilanie;
  krok(20);
  assert.equal(grid.count, 5);
  assert.equal(fx.stat.lampy, 3);
  assert.equal(fx.stat.blyski, 1);
  assert.equal(fx.stat.odblaski, 1);
  assert.equal(grid.lights[15], MODEL_LIGHT_OWNER);
  assert.equal(grid.lights[1], 0.125);
  assert.deepEqual(grid.lights.slice(0,3), fx.lampy.buf.array.slice(0,3));
  assert.ok(fx.luki.ile > 6);
  ok.zerw[2] = 1;
  krok(20); assert.equal(fx.stat.lampy, 2);
  ok.czescWezla.fill(1);
  krok(20); assert.equal(grid.count, 0);
  ok.czescWezla.fill(0);
  ok.shipPower = createShipPower(false); z.ustaw(ok);
  krok(20); assert.equal(grid.count + fx.luki.ile, 0);
  ok.shipPower = createShipPower(); z.ustaw(ok);
  ok.dzialajacy = false;
  krok(20); assert.equal(grid.count + fx.luki.ile, 0);
  sw.fiz.gracz = ok;
  krok(20); assert.ok(grid.count > 0);
  ok.zniszczony = true; z.ustaw(ok);
  krok(21); assert.ok(fx.stat.lampy && fx.stat.blyski && !fx.stat.odblaski);
  krok(22); assert.ok(fx.stat.lampy && !fx.luki.ile);
  krok(27); assert.equal(grid.count + fx.luki.ile + fx.lampy.ile, 0);
});

test('najbliższe okręty mają pierwszeństwo, światło działa bez F2', () => {
  const { fx, grid, krok } = bitwa(30);
  let wpis;
  ustawSlady({ okr3d: { zasoby: {}, swiatloWyrw: fx }, przelaczniki: { dodaj(w) {
    if (w.id === 'swiatloWyrw') wpis = w;
    return w.domyslna;
  } } });
  assert.equal(wpis, undefined);
  krok(10);
  assert.equal(grid.count, WYRWY.zrodla);
  assert.ok(Math.abs(grid.lights[0]) < 1);
  assert.ok(Math.abs(grid.lights[64] - grid.lights[0] - 8) < 1e-5);
  fx.wl = false; krok(10);
  assert.equal(grid.count, 0);
  assert.ok(!fx.lampy.mesh.visible && !fx.luki.mesh.visible);
  fx.wl = true; krok(10);
  assert.equal(grid.count, WYRWY.zrodla);
});

// Najbliższą oprawę zasłania przytwierdzona płyta nr 8. Dalsza jest odsłonięta.
function dodajGrodzie(ob, ile = 2) {
  const ok = ob.okret, st = ok.stan, M = st.M, n = st.n = M.n;
  M.srodek = new Float32Array(3 * n);
  M.nMoc = new Uint8Array(n);
  M.punkt = new Float32Array(n * 3 * MAX_MOC);
  M.nMoc[10] = 1;
  st.stan = new Uint8Array(n); st.zapasPozy = new Float32Array(n);
  st.poza = new Float32Array(n * POZA_FLOAT); st.lot = new Float32Array(n * LOT_FLOAT);
  for (let i = 8; i <= 12; i++) st.poza.set([1,0,0,0, 0,1,0,0, 0,0,1,0], i * POZA_FLOAT);
  const aabb = new Float32Array(6 * n).fill(1000), triStart = new Int32Array(n + 1).fill(3, 9);
  aabb.set([-1,-1,-3, 2,1,-3], 8 * 6);
  const trafienia = { aabb, triStart, pos: new Float32Array([-1,-1,-3, 2,-1,-3, 0.5,1,-3]), tri: new Uint32Array([0,1,2]) };
  const oprawy = { n: 4, obiekt: new Int32Array([9, 10, 11, 12]),
    punkt: new Float32Array([0.5,0,-8, 12,0,-12, -30,0,-10, 0,32,-10]),
    kierunek: new Float32Array([0,1,0, 1,0,0, 0,1,0, 1,0,0]) };
  ob.d = ok.d = { ...model, oprawy, klucz: 'bellator', glb: { ...model.glb, trafienia } };
  const S = ob.partie.slady.swiatlo = new WyrwyOkretu(ok, komora);
  otworz(S, ile);
  S.lista[0].nastepna = 20;
  return S;
}

test('gródź z oprawą podąża za pozą i skórą, zerwanie i odcięcie gaszą klosz, łuk zostaje na belkach', () => {
  const { fx, grid, krok, ob } = bitwa(), S = dodajGrodzie(ob), st = ob.okret.stan;
  const b = POZA_FLOAT * 10;
  for (let i = 0; i < 4; i++) krok(10);
  assert.equal(fx.stat.lampy, 1);
  assert.equal(grid.lights[0], 12, 'najbliższa widoczna, bez prześwitu przez płytę nr 8');
  assert.equal(grid.lights[11], OMNI_WYRWA);
  assert.equal(grid.lights[LIGHT_FLOATS + 11], OMNI_WYRWA);
  assert.equal(grid.lights[LIGHT_FLOATS + 4], Math.fround(0.1 * odblask({ rdzen: 1 }, 10)));
  st.poza.set([0,-1,0,4, 1,0,0,3, 0,0,1,1, 2,0,0,0], b);
  krok(10);
  assert.deepEqual([...grid.lights.slice(0, 3)], [4, 17.125, -11]);
  assert.deepEqual([...fx.lampy.buf.array.slice(4, 7)], [0, 1, 0]);
  assert.deepEqual(grid.lights.slice(0, 3), fx.lampy.buf.array.slice(0, 3));
  for (const [tab, i] of [[st.poza, b + 15], [st.lot, 10 * LOT_FLOAT + 7], [st.stan, 10]]) {
    tab[i] = 1; krok(10); assert.equal(fx.stat.lampy, 0); tab[i] = 0;
  }
  S.lista[0].kabel = true;
  krok(20);
  assert.equal(fx.stat.blyski, 1);
  assert.equal(grid.lights[LIGHT_FLOATS + 11], OMNI, 'łuk zachowuje własny typ światła');
  const luk = grid.lights.slice(LIGHT_FLOATS, LIGHT_FLOATS + 3);
  st.poza[b + 3] += 10;
  krok(20);
  assert.deepEqual(grid.lights.slice(LIGHT_FLOATS, LIGHT_FLOATS + 3), luk);
  S.napraw(1); krok(20); assert.equal(fx.stat.lampy, 0);
  S.reset();
  assert.ok(!S.grodzie.zajete.some(Boolean));
  st.stan[8] = 1;
  otworz(S);
  for (let i = 0; i < 3; i++) krok(10);
  assert.equal(grid.lights[0], 0.5, 'po odsłonięciu wygrywa najbliższa oprawa');
  assert.equal(fx.stat.lampy, 3);
  ob.okret.zerw.fill(1);
  krok(10); assert.equal(fx.stat.lampy, 3, 'oprawy grodzi nie wiszą na belkach');
});

test('cały rdzeń ma stałą moc, Terra Nova i Bellator mają turkus, pozostałe modele barwę rdzenia', () => {
  const { ok, S } = probka();
  assert.deepEqual(S.barwa, [0.05, 0.3, 1]);
  for (const klucz of ['supercapital-tn', 'pancernik-tn', 'bellator', 'frachtowiec']) {
    ok.d = { ...model, klucz };
    assert.deepEqual(new WyrwyOkretu(ok, komora).barwa, [0.1, 0.85, 0.9]);
  }
  for (const t of [0, 2, 45]) assert.equal(odblask({ rdzen: 1 }, t), 2.75 * 3.8);
});

test('ciepłe alarmy mają odrębne fazy i pulsują do ćwierci własnej mocy, jedna lampa dominuje', () => {
  const { grid, krok, fx } = bitwa();
  const min = [Infinity, Infinity, Infinity], max = [0, 0, 0], szczyt = [0, 0, 0];
  for (let j = 0; j < 180; j++) {
    krok(10 + j / 60);
    for (let i = 0; i < 3; i++) {
      const b = i * LIGHT_FLOATS + 4, r = grid.lights[b];
      assert.ok(Math.abs(grid.lights[b + 1] / r - 0.15) < 1e-6);
      assert.ok(Math.abs(grid.lights[b + 2] / r - 0.07) < 1e-6);
      assert.ok(16 * fx.lampy.buf.array[8 * i + 7] > 1, 'środek klosza pozostaje w HDR');
      if (i) assert.ok(r < grid.lights[4]);
      if (r > max[i]) { max[i] = r; szczyt[i] = j; }
      min[i] = Math.min(min[i], r);
    }
  }
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(min[i] / max[i] - 0.25) < 0.001);
    for (let j = 0; j < i; j++) assert.ok(Math.abs(szczyt[i] - szczyt[j]) > 15);
  }
  assert.ok(max[0] > 2 * max[1] && max[1] > max[2]);
});

test('WGSL alarmu daje lokalną plamę na graficie, światło na belkach i tylko na brzegu pancerza', async t => {
  const { grid, krok, ob } = bitwa();
  ob.partie.slady.swiatlo.lista[0].faza = Math.PI / 2 - 10 * 2.65;
  krok(10);
  const lampa = Array.from(grid.lights.slice(0, LIGHT_FLOATS));
  // Szczyt pulsu jednej lampy. Klosz wystaje nad blachę o ok. 4,3 j.
  lampa.splice(0, 3, 0, 0, -895.7);
  const S = await scenaKadluba(), poprzednio = ZRODLA.nowe.value;
  ZRODLA.nowe.value = 1;
  t.after(() => { ZRODLA.nowe.value = poprzednio; S.renderer.dispose(); });
  const stal = (g, b, sadza = false) => S.material(zastosujSwiatloKadluba(new THREE.MeshStandardNodeMaterial({
    color: new THREE.Color(0.083 * 0.4, 0.091 * 0.38, 0.105 * 0.35).multiplyScalar(sadza ? 0.07 : 1),
    roughness: sadza ? 0.95 : 0.5, metalness: 0.6
  }), { tag: 'test-' + g + b + sadza, grodz: float(g), brzegWyrwy: float(b) }));
  const grodz = stal(1, 0), pancerz = stal(0, 0), brzeg = stal(0, 1);
  const m = new THREE.MeshBasicNodeMaterial();
  m.fragmentNode = Fn(() => vec4(swiatloBelek(cameraWorldMatrix.mul(vec4(normalViewGeometry, 0)).xyz, S.grid).otoczenie.mul(0.08), 1))();
  const belka = S.material(m), N = [0, -0.15, 1];
  const roznica = (f, x) => {
    const P = [x, 0, -900];
    S.swiatla([]); const ciemno = f(P, N);
    S.swiatla([lampa]); return f(P, N).map((c, i) => c - ciemno[i]);
  };
  S.swiatla([lampa]);
  const R = [2, 40, 80].map(x => Math.round(255 * linearDoSrgbCpu(acesGryCpu(grodz([x, 0, -900], N)[0]))));
  t.diagnostic('Grafit przy kloszu, po 40 i 80 j. (R po ACES i sRGB, bez bloomu) ' + R.join(', '));
  assert.ok(Math.abs(R[0] - 200) <= 15 && R[1] >= 70 && R[1] <= 110 && R[2] < 30, String(R));
  for (const f of [grodz, stal(1, 0, true), belka]) {
    const [r, g, b] = roznica(f, 40);
    assert.ok(r > 0.002 && r > g && g > b && b > 0, String([r, g, b]));
    assert.ok(roznica(f, 80)[0] < r * 0.2);
    assert.equal(roznica(f, 115)[0], 0);
  }
  assert.ok(roznica(brzeg, 10)[0] > 0.002);
  assert.equal(roznica(brzeg, 50)[0], 0);
  assert.equal(roznica(pancerz, 10)[0], 0);
  lampa[11] = OMNI;
  assert.ok(roznica(pancerz, 10)[0] > 0.002, 'zwykła lampa zewnętrzna nadal świeci na kadłub');
});

test('obie partie w rozgrzewce, jedna i wiele instancji bez nowych pipeline’ów na atrapie WebGPU', async () => {
  const { fx, sw, kamera, krok } = bitwa();
  const A = atrapaGpu(), scene = new THREE.Scene();
  const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  await renderer.init();
  renderer.highPrecision = true;
  renderer.outputColorTransform = false;
  renderer.setRenderTarget(new THREE.RenderTarget(640, 480, { type: THREE.HalfFloatType, samples: 4 }));
  let wpis;
  fx.podepnij({ scene, warmup: { add(w) { wpis = w; } }, addFxStep() {} }, sw);
  assert.equal(wpis.phase, 'loading');
  assert.equal(wpis.objects.length, 2);
  try {
    krok(20);
    const przywroc = wpis.objects.map(o => wpis.variant.apply(o));
    await compileAsyncNaCelu(renderer, scene, kamera);
    przywroc.forEach(f => f());
    let sync = 0;
    const pipeline = A.device.createRenderPipeline;
    A.device.createRenderPipeline = d => { sync++; return pipeline(d); };
    for (const n of [1, 2, 1]) {
      for (const m of wpis.objects) m.geometry.instanceCount = n;
      renderer.render(scene, kamera);
    }
    assert.ok(A.licz.rysunki >= 6);
    assert.equal(sync, 0);
    assert.deepEqual(A.zle, []);
  } finally { renderer.dispose(); }
});

test('20 okrętów, aktualizacja pul w stanie ustalonym bez alokacji na okręt', async () => {
  const { krok, sw } = bitwa(20);
  for (let i = 0; i < sw.obrazy.length; i += 2) dodajGrodzie(sw.obrazy[i], 8);
  // Zegar spoza pomiaru. Tablica referencji przechowuje już spakowane liczby,
  // więc wywołanie z ułamkiem sekundy nie tworzy obiektu w samym teście.
  const czasy = new Array(12).fill(null);
  for (let i = 0; i < czasy.length; i++) czasy[i] = 20 + i / 60;
  const klatka = i => krok(czasy[i % czasy.length]);
  const warm = () => { for (let i = 0; i < 600; i++) klatka(i); };
  warm();
  const bajty = await untilSteady(() => allocatedBytes(klatka, 512), b => b < 6144, { warm });
  assert.ok(bajty < 6144, 'alokacje w 512 klatkach: ' + bajty);
});

test('gotowy rekord światła przechodzi ten sam limit kadru i zapis co add', () => {
  const g = new LightGrid().begin().setBounds(-100, -100, 100, 100);
  const a = new Float64Array([1.5, 2, 3, 10, 4, 5, 6, 0.3, 0, 0, -1, OMNI, 0, 0, 0, MODEL_LIGHT_OWNER]);
  assert.equal(g.add(...a), 0);
  assert.equal(g.addPacked(a), 1);
  assert.deepEqual(g.lights.slice(0, LIGHT_FLOATS), g.lights.slice(LIGHT_FLOATS, 2 * LIGHT_FLOATS));
  assert.equal(g.addPacked(a.subarray(0, 8)), -1);
  a[1] = -111;
  assert.equal(g.addPacked(a), -1);
  assert.equal(g.culled, 1);
  assert.equal(g.count, 2);
});

test('budżet CPU przy 20 rannych okrętach i 1000 oderwaniach', WYDAJNOSC, t => {
  const { krok, grid, sw } = bitwa(20);
  const { S, ok } = probka(3500);
  const pomiar = (opis, fn, prog) => {
    const wyniki = [];
    for (let i = 0; i < 2000; i++) fn(i);
    for (let r = 0; r < 31; r++) {
      const start = performance.now();
      for (let i = 0; i < 100; i++) fn(i);
      wyniki.push((performance.now() - start) / 100);
    }
    wyniki.sort((a, b) => a - b);
    t.diagnostic(opis + ' w ms, mediana ' + wyniki[15].toFixed(4) + ', p95 średnich serii ' + wyniki[29].toFixed(4));
    assert.ok(wyniki[29] < prog);
  };
  pomiar('20 okrętów', i => krok(20 + (i % 12) / 60), 0.2);
  assert.equal(grid.count, WYRWY.zrodla);
  for (const ob of sw.obrazy) dodajGrodzie(ob, 8);
  pomiar('20 okrętów z grodziami', i => krok(20 + (i % 12) / 60), 0.2);
  assert.equal(grid.count, WYRWY.zrodla);
  assert.equal(sw.obrazy[0].partie.slady.swiatlo.lista[0].ileOpraw, 3);
  pomiar('1000 płyt i pierwsze 1024 belki', () => {
    S.reset();
    for (let i = 0; i < 1000; i++) S.oderwanie(i, i % 10 * 200, 0, 0, 5);
    S.wybierz(ok, null, 6, WYRWY.belkiNaKlatke);
  }, 1);
});
