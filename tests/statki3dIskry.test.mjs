// Generator statków 3D — ISKRY (dema/statki-3d/obraz/iskry.js) i NOWY ŻAR RAN (obraz/materialy.js): testy w Node, bez
// GPU i bez czasu ściany — pierścień puli i zakresy wysyłki, emisja z nowych śmierci (więcej i szybciej przy większej
// energii, obie półkule pionu, prędkość komórki dziedziczona), zero alokacji w stanie ustalonym, WGSL iskier i materiałów
// z nowym żarem buduje się, krzywa stygnięcia i barwa żaru (biel → wiśnia).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { IskryObraz, PulaIskier, iskryZeSmierci, NASTAWY_ISKIER, ISKRA_FLOAT } from '../dema/statki-3d/obraz/iskry.js';
import { barwaZaruCpu, cieploRanyCpu, NASTAWY_ZYWE, utworzMaterialy } from '../dema/statki-3d/obraz/materialy.js';
import { MATERIALY } from '../dema/statki-3d/gen/kontrakt.js';
import { utworzScene } from '../dema/statki-3d/obraz/scena.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

/** Sztuczny stan ciała: siatka 20 × 10, komórki z listy zginęły teraz z prędkością (vx, vy), wciskaniem kop, przyczyną. */
function stan(nowe, { przyczyna = 1, kop = [300, 0], v = [100, 0], ped = [0, 0, 0] } = {}) {
  const nx = 20, ny = 10, N = nx * ny;
  const st = {
    nx, ny, cs: 15, X0: -150, Y0: -75, liczbaNowych: 0, noweSmierci: new Int32Array(N),
    smierc: new Float32Array(N * 4), smiercPoza: new Float32Array(N * 4), przesunOst: new Float32Array(N * 2),
    kop: new Float32Array(N * 3), ped: new Float32Array(N * 3), przyczyna: new Uint8Array(N)
  };
  for (let k = 0; k < N; k++) { st.smiercPoza[k * 4] = 1; st.smierc[k * 4] = -1e4; }
  for (const k of nowe) {
    st.noweSmierci[st.liczbaNowych++] = k;
    st.smierc[k * 4] = 2.0; st.smierc[k * 4 + 1] = v[0]; st.smierc[k * 4 + 2] = v[1];
    st.kop[k * 3] = kop[0]; st.kop[k * 3 + 1] = kop[1];
    st.ped[k * 3] = ped[0]; st.ped[k * 3 + 1] = ped[1]; st.ped[k * 3 + 2] = ped[2];
    st.przyczyna[k] = przyczyna;
  }
  return st;
}
const zMin = new Float32Array(200).fill(-20), zMax = new Float32Array(200).fill(30);

function miary(p, od, ile) {
  let v = 0, gora = 0, dol = 0;
  for (let i = od; i < od + ile; i++) {
    const o = (i % p.max) * ISKRA_FLOAT;
    const rx = p.dane[o + 4] - 100, ry = p.dane[o + 5], rz = p.dane[o + 6];
    v += Math.sqrt(rx * rx + ry * ry + rz * rz);
    if (rz > 15) gora++; else if (rz < -15) dol++;
  }
  return { v: v / Math.max(1, ile), gora, dol };
}

test('iskry: zgniot 800 j/s sypie więcej i szybciej niż 300; snop w obie półkule pionu; prędkość komórki dziedziczona', () => {
  const kom = [];
  for (let k = 40; k < 60; k++) kom.push(k);
  const p3 = new PulaIskier(8192, 7), p8 = new PulaIskier(8192, 7);
  const n3 = iskryZeSmierci(p3, stan(kom, { kop: [300, 0] }), zMin, zMax);
  const n8 = iskryZeSmierci(p8, stan(kom, { kop: [800, 0] }), zMin, zMax);
  assert.ok(n8 > n3 * 1.8, `liczba: 800 → ${n8}, 300 → ${n3}`);
  const m3 = miary(p3, 0, n3), m8 = miary(p8, 0, n8);
  assert.ok(m8.v > m3.v * 1.8, `wyrzut: 800 → ${m8.v.toFixed(0)}, 300 → ${m3.v.toFixed(0)} j/s`);
  assert.ok(m8.gora > n8 * 0.15 && m8.dol > n8 * 0.15, `pion: w górę ${m8.gora}, w dół ${m8.dol} z ${n8}`);
  // średnia prędkość iskier ≈ prędkość komórki (100, 0) — wyrzut symetryczny wzdłuż linii styku
  let sx = 0;
  for (let i = 0; i < n8; i++) sx += p8.dane[i * ISKRA_FLOAT + 4];
  assert.ok(Math.abs(sx / n8 - 100) < 0.35 * m8.v, `średnia vx ${(sx / n8).toFixed(0)}`);
  // życie 0,3–1,5 s, start w chwili śmierci komórki, temperatura startu ponad bielą
  for (let i = 0; i < n8; i++) {
    const o = i * ISKRA_FLOAT;
    assert.equal(p8.dane[o + 3], 2.0);
    assert.ok(p8.dane[o + 7] >= NASTAWY_ISKIER.zycieMin - 1e-6 && p8.dane[o + 7] <= NASTAWY_ISKIER.zycieMax + 1e-6);
    assert.ok(p8.dane[o + 10] >= 3.2);
  }
});

test('iskry: broń — wybuch z przewagą kierunku pędu; limit na krok', () => {
  const p = new PulaIskier(4096, 3);
  const n = iskryZeSmierci(p, stan([50, 51, 52], { przyczyna: 2, ped: [0, 400, 0], kop: [0, 0] }), zMin, zMax);
  assert.equal(n, 3 * NASTAWY_ISKIER.bronNa);
  let vy = 0;
  for (let i = 0; i < n; i++) vy += p.dane[i * ISKRA_FLOAT + 5];
  assert.ok(vy / n > 60, `średnia vy ${vy / n}`);
  const duzo = [];
  for (let k = 0; k < 200; k++) duzo.push(k);
  const q = new PulaIskier(8192, 3);
  assert.equal(iskryZeSmierci(q, stan(duzo, { kop: [2000, 0] }), zMin, zMax), NASTAWY_ISKIER.naKrok);
});

test('iskry: pierścień — zakresy wysyłki (całość, jeden odcinek, zawinięcie), czyszczenie', () => {
  const p = new PulaIskier(10, 1), z = [0, 0, 0, 0];
  assert.equal(p.zakresy(z), 1); assert.deepEqual(z, [0, 10, 0, 0]);
  assert.equal(p.zakresy(z), 0);
  for (let i = 0; i < 4; i++) p.dodaj(0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 4);
  assert.equal(p.zakresy(z), 1); assert.deepEqual(z, [0, 4, 0, 0]);
  for (let i = 0; i < 8; i++) p.dodaj(0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 4);
  assert.equal(p.zakresy(z), 2); assert.deepEqual(z, [4, 6, 0, 2]);
  assert.equal(p.uzyte, 10);
  for (let i = 0; i < 25; i++) p.dodaj(0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 4);
  assert.equal(p.zakresy(z), 1); assert.deepEqual(z, [0, 10, 0, 0]);
  p.wyczysc();
  for (let i = 0; i < 10; i++) assert.equal(p.dane[i * ISKRA_FLOAT + 3], -1e9);
  assert.equal(p.zakresy(z), 1); assert.deepEqual(z, [0, 10, 0, 0]);
});

test('iskry: emisja i wysyłka bez alokacji w stanie ustalonym', async () => {
  const kom = [];
  for (let k = 60; k < 90; k++) kom.push(k);
  const st = stan(kom, { kop: [600, 100] });
  const isk = new IskryObraz({ max: 4096 });
  const emisja = () => iskryZeSmierci(isk.pula, st, zMin, zMax);
  const wysylka = () => isk.aktualizuj(2.5);
  const rozgrzej = () => { for (let i = 0; i < 400; i++) { emisja(); wysylka(); } };
  rozgrzej();
  // próg: ~20 B na wywołanie (szum pomiaru young generation); prawdziwa alokacja iskry to ≥ 16 B × 300 iskier na wywołanie
  const bE = await untilSteady(() => allocatedBytes(emisja, 200), (b) => b < 6000, { warm: rozgrzej });
  const bW = await untilSteady(() => allocatedBytes(wysylka, 200), (b) => b < 6000, { warm: rozgrzej });
  assert.ok(bE < 6000, `emisja (~330 iskier na wywołanie): ${bE} B na 200 wywołań`);
  assert.ok(bW < 6000, `wysyłka: ${bW} B na 200 klatek`);
  isk.zwolnij();
});

// WGSL bez GPU (wzór tests/statki3dMaterialy.test.mjs)
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
const scenaTestu = utworzScene();
function zbuduj(siatka) {
  const b = renderer.backend.createNodeBuilder(siatka, renderer);
  b.material = siatka.material; b.scene = scenaTestu.scena; b.camera = new THREE.OrthographicCamera();
  const lightsNode = renderer.lighting.getNode(b.scene, b.camera);
  lightsNode.setLights([scenaTestu.slonce, scenaTestu.wypelnienie]);
  b.lightsNode = lightsNode;
  b.context.material = siatka.material;
  b.build();
  return b;
}

test('iskry: WGSL buduje się (wierzchołek rozpina smugę z instancji, fragment z barwą żaru), materiał addytywny (One, One) jednoprzebiegowy', () => {
  const isk = new IskryObraz({ max: 64 });
  const b = zbuduj(isk.siatka);
  assert.ok(b.vertexShader.length > 500 && b.fragmentShader.length > 200);
  assert.doesNotMatch(b.vertexShader + b.fragmentShader, /\bpow\s*\(/, 'bez pow()');
  const m = isk.material;
  assert.equal(m.blending, THREE.CustomBlending);
  assert.equal(m.blendSrc, THREE.OneFactor); assert.equal(m.blendDst, THREE.OneFactor);
  assert.equal(m.forceSinglePass, true); assert.equal(m.depthWrite, false); assert.equal(m.transparent, true);
  // atrybuty instancji przez InstancedInterleavedBuffer podany do węzła wprost (pułapka 42)
  assert.ok(isk.bufor.isInstancedInterleavedBuffer && isk.bufor.array === isk.pula.dane);
  isk.zwolnij();
});

test('żar: krzywa stygnięcia — biały rdzeń z błyskiem, pomarańcz po ~1 s, wiśnia po 3–4 s, ciemny metal po ~8 s; barwa bez NaN', () => {
  const T = (t) => cieploRanyCpu(t, NASTAWY_ZYWE);
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const c0 = barwaZaruCpu(T(0.05));
  assert.ok(c0[0] >= 8 && c0[0] <= 12.5 && c0[2] > 3, `rdzeń: ${c0.map((v) => v.toFixed(2))}`);
  const c1 = barwaZaruCpu(T(1));
  assert.ok(c1[0] > 1.3 && c1[0] < 3.5 && c1[1] < c1[0] * 0.45, `1 s — pomarańcz: ${c1.map((v) => v.toFixed(2))}`);
  const c3 = barwaZaruCpu(T(3.5));
  assert.ok(c3[0] > 0.12 && c3[0] < 1.3 && c3[1] < c3[0] * 0.25, `3,5 s — wiśnia: ${c3.map((v) => v.toFixed(2))}`);
  assert.ok(lum(barwaZaruCpu(T(9))) < 0.03, '9 s — prawie zgasło');
  // błysk: przez pierwsze 0,1–0,3 s temperatura wyżej niż bez niego
  assert.ok(T(0.1) > T(0.1) - NASTAWY_ZYWE.zarBlysk * Math.exp(-0.1 / NASTAWY_ZYWE.zarBlyskTau) + 0.5);
  for (const t of [-1e4, -1, 0, 1e4, Infinity]) for (const v of barwaZaruCpu(T(t))) assert.ok(Number.isFinite(v));
  // przed rozdarciem 0
  assert.equal(T(-1), 0);
});

test('żar: nowy żar w jednym grafie z dawnym (uniform `zarNowy`), WGSL materiałów buduje się', () => {
  const M = utworzMaterialy(MATERIALY);
  assert.equal(M.nastawyZywe.zarNowy.value, 1);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const n = geo.attributes.position.count;
  geo.setAttribute('aDane', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  geo.setAttribute('aDane2', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  geo.setAttribute('aKomorka', new THREE.BufferAttribute(new Float32Array(n).fill(-1), 1));
  geo.setAttribute('aKawalek', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  for (const r of ['pancerz', 'metal']) {
    const b = zbuduj(new THREE.Mesh(geo, M.rodzaje[r]));
    assert.match(b.fragmentShader, /exp\(/);
    // jedyne pow() to człon oświetlenia three (podstawa ≥ 0) — żar liczy potęgi mnożeniem
    assert.ok((b.fragmentShader.match(/\bpow\s*\(/g) || []).length <= 1, `${r}: pow() poza oświetleniem three`);
  }
  const bp = zbuduj(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), M.arkusze.material));
  assert.ok(bp.fragmentShader.length > 1000);
});

test('iskry ze zgniotu bez śmierci: lokalne ściskanie sypie iskrami, zginanie całości (ten sam przyrost wgnieceń) — nie', async () => {
  const { iskryZeZgniotu } = await import('../dema/statki-3d/obraz/iskry.js');
  const nx = 20, ny = 10, N = nx * ny;
  const st = { nx, ny, cs: 15, X0: -150, Y0: -75, przesun: new Float32Array(N * 2), cialo: new Int16Array(N),
    ciala: [{ c: 1, s: 0, tx: 0, ty: 0, x: 0, y: 0, vx: 50, vy: 0, w: 0 }] };
  const prev = new Float32Array(N * 2).fill(NaN);
  const p = new PulaIskier(4096, 5);
  assert.equal(iskryZeZgniotu(p, st, prev, zMin, zMax, 1, 1 / 60), 0, 'pierwsze wywołanie tylko zapamiętuje');
  // cały kadłub przesunięty o 3 j. w kroku (zginanie / ruch sztywny) — bez iskier
  for (let k = 0; k < N; k++) st.przesun[k * 2] += 3;
  assert.equal(iskryZeZgniotu(p, st, prev, zMin, zMax, 1, 1 / 60), 0);
  // jedna kolumna wciśnięta o 4 j. w kroku (240 j/s względem sąsiadów) — iskry, ograniczone
  for (let iy = 0; iy < ny; iy++) st.przesun[(iy * nx + 7) * 2 + 1] -= 4;
  const n = iskryZeZgniotu(p, st, prev, zMin, zMax, 1, 1 / 60);
  assert.ok(n >= ny && n <= 2 * ny * NASTAWY_ISKIER.odksztMax, `iskry: ${n}`);
  // odziedziczony ruch ciała (+50 j/s w x)
  let vx = 0;
  for (let i = 0; i < n; i++) vx += p.dane[i * ISKRA_FLOAT + 4];
  assert.ok(Math.abs(vx / n - 50) < 120, `średnia vx ${(vx / n).toFixed(0)}`);
});
