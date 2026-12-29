// Generator statków 3D — ŻYWE ZNISZCZENIA (demo dema/statki-3d.html?fizyka=1): stan komórek dla shadera (wgniecenia,
// fałd, śmierć komórki z pędem), kawałki komórek, krok wspólny dwóch okrętów (taran), kopie siatek z zakresami kolumn,
// kopia odłamków, drugi okręt na wspólnej geometrii, WGSL etapu wierzchołków. Testy w Node, bez GPU i bez czasu ściany.
// node --test tests/statki3dZywe.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';

import { MATERIALY, WARSTWY } from '../dema/statki-3d/gen/kontrakt.js';
import { utworzMaterialy, KOMOREK_MAX, WIERSZE } from '../dema/statki-3d/obraz/materialy.js';
import { OkretObraz, WRAKI_MAX, sortujPoKolumnach } from '../dema/statki-3d/obraz/okret.js';
import { indeksNajblizszych } from '../dema/statki-3d/fizyka/siatka.js';
import { utworzCialoOkretu, krokCial, impulsBroni } from '../dema/statki-3d/fizyka/cialo.js';
import { przypnijCzesc, kawalkiCzesci } from '../dema/statki-3d/fizyka/przypiecie.js';
import { zapiszKomorki } from '../dema/statki-3d/fizyka/zgniot.js';

/** Płyta z siatką kwadratów `krok` j. nad prostokątem na wysokości z (wierzchołki wspólne), gruba na `h` j. (dno). */
function plyta(x0, x1, y0, y1, z, krok) {
  const nx = Math.round((x1 - x0) / krok), ny = Math.round((y1 - y0) / krok);
  const pos = [], nor = [], dane = [], idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    pos.push(x0 + i * krok, y0 + j * krok, z); nor.push(0, 0, 1); dane.push(0, 0.8, 1, 0);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i;
    idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
  }
  return { warstwa: 'pancerz', material: 'pancerz', pos: new Float32Array(pos), nor: new Float32Array(nor), dane: new Float32Array(dane), idx: new Uint32Array(idx) };
}

function okretZPlyta(materialy, c, opcje = {}) {
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon);
  const cz = plyta(-285, 305, -180, 180, 30, 5);
  const r = kawalkiCzesci({ ...cz, ...przypnijCzesc(cz, s, ind) }, s);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY, ...opcje });
  okret.zbuduj({ bounds: { min: [-300, -200, -10], max: [320, 200, 40] }, czesci: [{ ...r, warstwa: 'pancerz', material: 'pancerz' }] }, { siatka: s });
  return { okret, s, ind };
}

test('zapiszKomorki: cztery wiersze na komórkę, nietknięty okręt bez fałdu, ściśnięcie daje fałd, martwa trzyma ostatnie wgniecenie', () => {
  const c = utworzCialoOkretu();
  const st = c.stan();
  const N = st.nx * st.ny;
  const out = new Float32Array(KOMOREK_MAX * WIERSZE * 4), tmp = new Float32Array(2 * N);
  const g0 = zapiszKomorki(st, out, 0, tmp);
  assert.equal(g0, 0, 'nietknięty: zgniot 0');
  for (let k = 0; k < N; k++) {
    assert.equal(out[k * 16], st.cialo[k]);
    assert.ok(out[k * 16 + 3] === 0, 'bez fałdu');
    assert.equal(out[k * 16 + 4], -1e4, 'nigdy nie zginęła');
  }
  // sztuczne ściśnięcie: kolumna komórek przesunięta ku sąsiadom
  const k0 = st.cialo.findIndex((v, k) => v === 0 && st.cialo[k + 1] === 0 && st.cialo[k - 1] === 0 && st.cialo[k + st.nx] === 0 && st.cialo[k - st.nx] === 0);
  st.przesun[(k0 - 1) * 2] = 4; st.przesun[(k0 + 1) * 2] = -4;
  const g1 = zapiszKomorki(st, out, 7, tmp);
  assert.ok(g1 > 0.1, `ściśnięcie → zgniot (${g1})`);
  assert.notEqual(out[(7 + k0) * 16 + 3], 0, 'fałd w pionie w ściśniętej komórce');
  assert.ok(out[k0 * 16 + 3] === 0, 'baza 7: okręt pisze od swojej komórki, nie od zera');
  // martwa komórka: kod −1, wgniecenie sprzed śmierci (przesunOst)
  st.cialo[k0] = -1; st.przesunOst[k0 * 2] = 2.5;
  zapiszKomorki(st, out, 0, tmp);
  assert.equal(out[k0 * 16], -1);
  assert.equal(out[k0 * 16 + 1], 2.5);
});

test('kawalkiCzesci: płyta dzieli się na kawałki w komórkach, każdy trójkąt ma jeden środek kawałka, środki w swojej komórce', () => {
  const c = utworzCialoOkretu();
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon);
  const cz = plyta(-60, 60, -40, 40, 30, 2.5);
  const p = przypnijCzesc(cz, s, ind);
  const r = kawalkiCzesci({ ...cz, ...p }, s);
  const n = r.pos.length / 3;
  assert.equal(r.kawalek.length, n * 4);
  assert.equal(r.komorka.length, n);
  assert.equal(r.idx.length, p.idx.length, 'te same trójkąty');
  assert.ok(r.liczbaKawalkow >= 32, `kawałki ~ komórki pod płytą (${r.liczbaKawalkow})`);
  for (let t = 0; t < r.idx.length / 3; t++) {
    const a = r.idx[t * 3], b = r.idx[t * 3 + 1], q = r.idx[t * 3 + 2];
    for (let j = 0; j < 4; j++) {
      assert.equal(r.kawalek[a * 4 + j], r.kawalek[b * 4 + j]);
      assert.equal(r.kawalek[a * 4 + j], r.kawalek[q * 4 + j]);
    }
    assert.equal(r.komorka[a], r.komorka[b]);
    // środek kawałka nad komórką trójkąta (± pół komórki zapasu na kawałki przy brzegu)
    const k = r.komorka[a], ix = k % s.nx, iy = (k - ix) / s.nx;
    const x = r.kawalek[a * 4], y = r.kawalek[a * 4 + 1];
    assert.ok(x >= s.X0 + ix * s.cs - 1e-3 && x <= s.X0 + (ix + 1) * s.cs + 1e-3 && y >= s.Y0 + iy * s.cs - 1e-3 && y <= s.Y0 + (iy + 1) * s.cs + 1e-3);
  }
  // powielone wierzchołki mają te same atrybuty co oryginał
  for (let v = p.pos.length / 3; v < n; v++) assert.ok(Number.isFinite(r.pos[v * 3]) && r.nor[v * 3 + 2] === 1);
});

test('śmierć komórki: trafienie zapisuje czas, pozę i pęd (pocisk wzdłuż toru, wybuch w górę), bez trafienia — nic', () => {
  const c = utworzCialoOkretu();
  for (let i = 0; i < 6; i++) c.krok();
  let st = c.stan();
  assert.equal(st.liczbaNowych, 0);
  const p = c.naSwiat(0, 0, 260, [0, 0]);
  c.traf(p[0], p[1], 'yamato', { kierunek: [0, -1] });
  st = c.stan();
  assert.ok(st.liczbaNowych > 5, `krater zabił komórki (${st.liczbaNowych})`);
  let wzdluz = 0;
  for (let j = 0; j < st.liczbaNowych; j++) {
    const k = st.noweSmierci[j];
    assert.equal(st.cialo[k], -1);
    assert.ok(Math.abs(st.smierc[k * 4] - st.czas) < 1e-6, 'czas śmierci = zegar fizyki');
    for (let q = 1; q < 4; q++) assert.ok(Number.isFinite(st.smierc[k * 4 + q]));
    assert.ok(Math.abs(st.smiercPoza[k * 4] - 1) < 1e-9, 'poza okrętu w chwili śmierci (kurs 0)');
    wzdluz += -st.smierc[k * 4 + 2];
  }
  assert.ok(wzdluz / st.liczbaNowych > 50, 'ciężki pocisk: kawałki lecą wzdłuż toru (−Y)');
  const out = [0, 0, 0];
  impulsBroni('wybuch', 0, 0, 1, 0, 10, 0, 3, out);
  assert.ok(out[2] > 50 && out[0] > 0, 'wybuch: promieniście i w górę');
  impulsBroni('ciecie', 0, 0, 0, 1, -10, 5, 3, out);
  assert.ok(out[0] < 0, 'cięcie: na boki od linii rzazu, po stronie komórki');
  // kolejny stan bez akcji — bez nowych śmierci
  c.krok();
  assert.equal(c.stan().liczbaNowych, 0);
});

test('krokCial: taran 300 j/s — oba okręty się wgniatają, pęd przechodzi na okręt 2; ten sam scenariusz = ten sam wynik', () => {
  const scenariusz = () => {
    const c2 = utworzCialoOkretu({ x: 0, y: 0, kat: 0 });
    const c1 = utworzCialoOkretu({ x: 0, y: 190 + 310 + 3, kat: -Math.PI / 2 });
    c1.okret.vy = 300;
    for (let i = 0; i < 40; i++) krokCial([c1, c2]);
    const a = c1.stan(), b = c2.stan();
    const wg = (st) => { let m = 0; for (let i = 0; i < st.przesun.length; i++) m = Math.max(m, Math.abs(st.przesun[i])); return m; };
    return { wg1: wg(a), wg2: wg(b), v2: Math.sqrt(b.ciala[0].vx ** 2 + b.ciala[0].vy ** 2), y1: a.ciala[0].y, y2: b.ciala[0].y };
  };
  const r = scenariusz();
  assert.ok(r.wg1 > 3 && r.wg2 > 3, `oba okręty wgniecione (${r.wg1.toFixed(1)}, ${r.wg2.toFixed(1)})`);
  assert.ok(r.v2 > 60, `okręt 2 dostał pęd (${r.v2.toFixed(0)} j/s)`);
  assert.deepEqual(scenariusz(), r, 'determinizm');
});

test('OkretObraz: trójkąty po kolumnach, kopia wraku rysuje zakres kolumn swojego ciała, odłamki żyją do końca życia kawałka', () => {
  const materialy = utworzMaterialy(MATERIALY);
  const c = utworzCialoOkretu();
  const { okret, s } = okretZPlyta(materialy, c);
  const sp = okret.siatki[0];
  const kol = sp.userData.kolumny;
  assert.ok(kol && kol.length === s.nx + 1 && kol[s.nx] * 3 === sp.geometry.index.count, 'początki kolumn w trójkątach');
  // kolumny rosną, a trójkąty kolumny ix mają komórki z kolumny ix
  const arr = sp.geometry.attributes.position.data.array;
  for (let ix = 0; ix < s.nx; ix++) {
    assert.ok(kol[ix + 1] >= kol[ix]);
    for (let t = kol[ix]; t < kol[ix + 1]; t += 37) assert.equal(Math.round(arr[sp.geometry.index.array[t * 3] * 19 + 14]) % s.nx, ix);
  }
  assert.equal(okret.odlamki.length, 1);
  // rzaz → wrak: kopia rysuje tylko swoje kolumny
  c.tnij(...c.naSwiat(0, 150, -300, [0, 0]), ...c.naSwiat(0, 150, 300, [0, 0]));
  for (let i = 0; i < 120; i++) c.krok();
  const st = c.stan();
  okret.ustawStan(st, null);
  okret.ustawPozy(null, st.czas);
  const kopia = okret.kopie.find((k) => k.visible);
  assert.ok(kopia, 'wrak ma kopię');
  assert.ok(kopia.geometry.drawRange.count < sp.geometry.index.count * 0.6, `kopia rysuje część siatki (${kopia.geometry.drawRange.count} z ${sp.geometry.index.count})`);
  assert.ok(sp.visible && sp.geometry.drawRange.count < sp.geometry.index.count, 'okręt po odcięciu dziobu też rysuje mniej');
  // odłamki: tuż po rzazie widoczne, po życiu kawałka — nie
  assert.equal(okret.odlamki[0].visible, true, 'kawałki rzazu w locie');
  okret.ustawPozy(null, st.czas + 3);
  assert.equal(okret.odlamki[0].visible, false, 'po 3 s nic nie zostało');
  const stat = okret.statystyki();
  assert.ok(stat.rysowane.trojkaty < stat.rysowane.trojkatyBezZakresow);
});

test('drugi okręt: wspólna geometria (atrybuty, indeks), własna baza w buforze stanu, własne kopie', () => {
  const materialy = utworzMaterialy(MATERIALY);
  const c = utworzCialoOkretu();
  const { okret, s } = okretZPlyta(materialy, c);
  const N = s.nx * s.ny;
  const o2 = new OkretObraz({ materialy, warstwy: WARSTWY, baza: N, nazwa: 'okręt 2' });
  o2.zbudujZ(okret);
  assert.equal(o2.siatki.length, okret.siatki.length);
  assert.equal(o2.siatki[0].geometry.attributes.position.data, okret.siatki[0].geometry.attributes.position.data, 'bufor wierzchołków wspólny');
  assert.equal(o2.siatki[0].geometry.index, okret.siatki[0].geometry.index);
  assert.notEqual(o2.siatki[0].geometry, okret.siatki[0].geometry, 'własny drawRange');
  assert.equal(o2.kopie.length, WRAKI_MAX);
  assert.ok([...o2.siatki, ...o2.kopie, ...o2.odlamki].every((m) => m.userData.s3dBaza === N));
  const c2 = utworzCialoOkretu({ x: 0, y: -480 });
  c2.traf(...c2.naSwiat(0, 0, 260, [0, 0]), 'yamato', { kierunek: [0, -1] });
  const st2 = c2.stan();
  okret.ustawStan(c.stan(), { c: 1, s: 0, tx: 0, ty: 0 });
  o2.ustawStan(st2, { c: 1, s: 0, tx: 0, ty: 0 });
  const t = materialy.stanKomorek.tablica;
  for (let k = 0; k < N; k++) {
    assert.equal(t[k * 16], c.stan().cialo[k]);
    assert.equal(t[(N + k) * 16], st2.cialo[k]);
  }
  // rama świata: okręt 2 stoi 480 j. niżej
  assert.ok(Math.abs(o2.siatki[0].matrix.elements[13] + 480) < 1e-6);
  okret.zwolnij(); o2.zwolnij();
});

test('sortujPoKolumnach: zliczanie po (ix, iy), kolejność w komórce bez zmian', () => {
  const buf = new Float32Array(6 * 19);
  const kom = [5, 1, 4, 0, 2, 1];   // nx 2, ny 3: komórka k = ix + iy · 2
  for (let v = 0; v < 6; v++) buf[v * 19 + 14] = kom[v];
  const idx = new Uint32Array([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5]);
  const r = sortujPoKolumnach(idx, buf, 2, 3);
  // kolumna 0: komórki 0, 2, 4 (iy rosnąco) — wierzchołki 3, 4, 2; kolumna 1: 1, 1, 5 — wierzchołki 1, 5, 0
  assert.deepEqual(Array.from(r.idx).filter((_, i) => i % 3 === 0), [3, 4, 2, 1, 5, 0]);
  assert.deepEqual(Array.from(r.kolumny), [0, 3, 6]);
});

// WGSL bez GPU (wzór tests/statki3dMaterialy.test.mjs)
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;

test('materiały: etap wierzchołków — pole wgnieceń z bufora vec4 (tylko odczyt), normalna z jakobianu do normalLocal, odłamki w gałęzi trybu', () => {
  const materialy = utworzMaterialy(MATERIALY);
  for (const r of ['pancerz', 'metal', 'emisja']) {
    const m = materialy.rodzaje[r];
    const g = new THREE.BufferGeometry();
    const ib = new THREE.InterleavedBuffer(new Float32Array(19 * 3), 19);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    g.setAttribute('aDane', new THREE.InterleavedBufferAttribute(ib, 4, 6));
    g.setAttribute('aDane2', new THREE.InterleavedBufferAttribute(ib, 4, 10));
    g.setAttribute('aKomorka', new THREE.InterleavedBufferAttribute(ib, 1, 14));
    g.setAttribute('aKawalek', new THREE.InterleavedBufferAttribute(ib, 4, 15));
    const siatka = new THREE.Mesh(g, m);
    siatka.userData.s3d = materialy.dla(r === 'pancerz' ? 'pancerz' : r === 'metal' ? 'stal' : 'okno').wartosci;
    const b = renderer.backend.createNodeBuilder(siatka, renderer);
    b.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera();
    b.lightsNode = renderer.lighting.getNode(b.scene, b.camera);
    b.context.material = m;
    b.build();
    const v = b.vertexShader;
    assert.ok(/var<storage,\s*read>\s*s3dKomorki\s*:\s*array<\s*vec4<f32>/.test(v) || /s3dKomorki[^;]*vec4<f32>/.test(v), `${r}: bufor stanu vec4`);
    assert.ok(!/read_write>\s*s3dKomorki/.test(v), `${r}: stan tylko do odczytu`);
    assert.ok(/aKawalek/.test(v), `${r}: kawałki w etapie wierzchołków`);
    // emisja nie czyta normalnej, więc three wycina ją z kodu
    if (r !== 'emisja') assert.ok(/normalLocal\s*=\s*node(?:Var|Const)\d+;/.test(v), `${r}: normalna po odkształceniu do normalLocal`);
    assert.ok(/if\s*\(\s*\(\s*(?:object|render)\.nodeUniform\d+\s*>\s*0\.5\s*\)\s*\)/.test(v), `${r}: odłamki w gałęzi uniformu trybu`);
    assert.ok(!/NaN|undefined|Infinity/.test(v), `${r}: bez NaN / undefined`);
    // uniformy obiektu: ciało, baza, tryb z userData
    const wartosci = [];
    for (const n of b.updateNodes) {
      if (!n.isUniformNode || typeof n.value !== 'number') continue;
      siatka.userData.s3dCialo = 3; siatka.userData.s3dBaza = 1040; siatka.userData.s3dTryb = 1;
      n.update({ object: siatka, material: m, scene: b.scene, camera: b.camera, renderer });
      wartosci.push(n.value);
    }
    for (const x of [3, 1040, 1]) assert.ok(wartosci.includes(x), `${r}: uniform z userData ${x} (${JSON.stringify(wartosci)})`);
  }
});
