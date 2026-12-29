// Generator statków 3D — ZŁOM, KTÓRY ZOSTAJE (demo dema/statki-3d.html?fizyka=1): przyczyna śmierci komórki, złom przy
// ranie (podpora, stos, przejścia), bryły-wraki (podział zdarzenia, kierunek na zewnątrz, budżet tylko poza kadrem),
// wiersz 3 bufora stanu, kopie brył w obrazie, miara „co zostaje”, WGSL gałęzi brył. Testy w Node, bez GPU i bez czasu ściany.
// node --test tests/statki3dZlom.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';

import { MATERIALY, WARSTWY } from '../dema/statki-3d/gen/kontrakt.js';
import { utworzMaterialy, KOMOREK_MAX, WIERSZE, BRYLY_MAX, WIERSZE_BRYLY } from '../dema/statki-3d/obraz/materialy.js';
import { OkretObraz, BRYLY_KOPIE } from '../dema/statki-3d/obraz/okret.js';
import { indeksNajblizszych } from '../dema/statki-3d/fizyka/siatka.js';
import { utworzCialoOkretu, krokCial, PRZYCZYNA } from '../dema/statki-3d/fizyka/cialo.js';
import { przypnijCzesc, kawalkiCzesci } from '../dema/statki-3d/fizyka/przypiecie.js';
import { zapiszKomorki } from '../dema/statki-3d/fizyka/zgniot.js';
import { ZlomOkretu, LOS, NASTAWY_ZLOMU } from '../dema/statki-3d/fizyka/zlom.js';
import * as STYK from '../dema/statki-3d/fizyka/styk.js';

/** Taran okrętu b w lewą burtę okrętu a z prędkością v; `kroki` kroków; złom obu okrętów po każdym stanie. */
function taran(v, kroki, styk = 'gra') {
  STYK.ustawStyk(styk);
  const a = utworzCialoOkretu({ x: 0, y: 0, kat: 0 });
  const s = a.siatka;
  const b = utworzCialoOkretu({ x: 0, y: s.Y0 + s.ny * s.cs + s.X0 + s.nx * s.cs + 3, kat: -Math.PI / 2 });
  b.okret.vy = v;
  const za = new ZlomOkretu({ siatka: s }), zb = new ZlomOkretu({ siatka: s, bazaBryl: 512 });
  let sa = a.stan(), sb = b.stan();
  sa.zlom = za; sb.zlom = zb;
  for (let i = 0; i < kroki; i++) {
    krokCial([a, b]);
    sa = a.stan(); sb = b.stan();
    za.aktualizuj(sa); zb.aktualizuj(sb);
  }
  STYK.ustawStyk('gra');
  return { a, b, sa, sb, za, zb, s };
}

/** Ciężki pocisk w okręt (z góry, sonda 12) w punkt (x, y) układu okrętu. */
function trafienie(x = 100, y = 40, bron = 'yamato') {
  const c = utworzCialoOkretu({ x: 0, y: 3000, kat: 0 });
  const z = new ZlomOkretu({ siatka: c.siatka });
  let st = c.stan();
  st.zlom = z;
  c.traf(x, 3000 + y, bron, { sonda: 12 });
  st = c.stan();
  z.aktualizuj(st);
  return { c, st, z };
}

test('przyczyna śmierci: trafienie — BROŃ z pędem broni; taran — ZGNIOT z pędem węzła względem ciała; właściciel w chwili śmierci', () => {
  const { st } = trafienie();
  let bron = 0, ped = 0;
  for (let k = 0; k < st.cialo.length; k++) {
    if (st.cialo[k] !== -1) continue;
    assert.equal(st.przyczyna[k], PRZYCZYNA.BRON);
    assert.equal(st.wlasciciel[k], 0);
    bron++;
    if (Math.hypot(st.ped[k * 3], st.ped[k * 3 + 1], st.ped[k * 3 + 2]) > 50) ped++;
  }
  assert.ok(bron > 20, `krater (${bron})`);
  assert.ok(ped > bron * 0.8, 'pęd broni zapisany');
  const { sa } = taran(800, 30);
  let zg = 0, kop = 0;
  for (let k = 0; k < sa.cialo.length; k++) {
    if (sa.cialo[k] !== -1) continue;
    assert.notEqual(sa.przyczyna[k], PRZYCZYNA.BRON, 'taran to nie broń');
    if (sa.przyczyna[k] === PRZYCZYNA.ZGNIOT) zg++;
    if (Math.hypot(sa.kop[k * 3], sa.kop[k * 3 + 1]) > 1) kop++;
  }
  assert.ok(zg > 0, 'zgniot w taranie');
  assert.ok(kop > zg * 0.5, `pęd węzłów względem ciała (${kop} / ${zg})`);
});

test('złom przy ranie: każda zgnieciona komórka ma żywą podporę tego samego ciała, stos ma warstwy 0 … n−1, przejście startuje z miejsca komórki', () => {
  const { sa, za, sb, zb, s } = taran(800, 120);
  for (const [st, z] of [[sa, za], [sb, zb]]) {
    const stosy = new Map();
    let zlom = 0;
    for (let k = 0; k < st.cialo.length; k++) {
      if (st.cialo[k] !== -1 || z.los[k] !== LOS.ZLOM) continue;
      zlom++;
      const p = z.podpora[k];
      assert.ok(p >= 0 && st.cialo[p] >= 0, 'podpora żyje');
      assert.ok(Math.abs(Math.hypot(z.kierX[k], z.kierY[k]) - 1) < 1e-4, 'kierunek jednostkowy');
      if (!stosy.has(p)) stosy.set(p, []);
      stosy.get(p).push(z.warstwa[k]);
    }
    assert.ok(zlom > 10, `złom (${zlom})`);
    for (const [, w] of stosy) {
      w.sort((x, y) => x - y);
      w.forEach((v, i) => assert.equal(v, i, 'warstwy stosu bez dziur i powtórzeń'));
    }
  }
  // pierwsze przypisanie: środek warstwy + Δ = środek komórki z wgnieceniem sprzed śmierci (przejście bez skoku)
  STYK.ustawStyk('gra');
  const a = utworzCialoOkretu({ x: 0, y: 0, kat: 0 });
  const b = utworzCialoOkretu({ x: 0, y: s.Y0 + s.ny * s.cs + s.X0 + s.nx * s.cs + 3, kat: -Math.PI / 2 });
  b.okret.vy = 800;
  const z = new ZlomOkretu({ siatka: s });
  let st = a.stan(); st.zlom = z;
  let sprawdzone = 0;
  for (let i = 0; i < 40 && !sprawdzone; i++) {
    krokCial([a, b]);
    st = a.stan();
    z.aktualizuj(st);
    for (let q = 0; q < st.liczbaNowych; q++) {
      const k = st.noweSmierci[q];
      if (z.los[k] !== LOS.ZLOM || z.warstwa[k] !== 0) continue;
      const w = z.srodekWarstwy(k, st.przesun[z.podpora[k] * 2], st.przesun[z.podpora[k] * 2 + 1], [0, 0]);
      const cx = s.X0 + ((k % s.nx) + 0.5) * s.cs + st.przesunOst[k * 2], cy = s.Y0 + (Math.floor(k / s.nx) + 0.5) * s.cs + st.przesunOst[k * 2 + 1];
      assert.ok(Math.abs(w[0] + z.dX[k] - cx) < 1e-3 && Math.abs(w[1] + z.dY[k] - cy) < 1e-3, 'Δ: start w miejscu komórki');
      assert.ok(Math.abs(z.tR[k] - st.smierc[k * 4]) < 1e-6, 'przejście startuje w chwili śmierci');
      sprawdzone++;
    }
  }
  assert.ok(sprawdzone > 0, 'była komórka z pierwszą warstwą');
});

test('taran wariantu „taran”: stos bez podpory odpada jako bryła ze złomu (prędkość czoła); nic nie znika', () => {
  const { sa, za } = taran(800, 160, 'taran');
  let martwe = 0, platki = 0, brak = 0;
  for (let k = 0; k < sa.cialo.length; k++) {
    if (sa.cialo[k] !== -1) continue;
    martwe++;
    if (za.los[k] === LOS.PLATKI) platki++;
    if (za.los[k] === LOS.BRAK) brak++;
    if (za.los[k] === LOS.BRYLA || za.los[k] === LOS.BRYLA_ZE_ZLOMU) assert.ok(za.bryla[k] >= 0 && za.b.zywa[za.bryla[k]], 'bryła komórki żyje');
  }
  assert.ok(martwe > 50, `zgniot głęboki (${martwe})`);
  assert.equal(platki, 0, 'taran bez płatków');
  assert.equal(brak, 0, 'bez budżetu nic nie znika');
  const p = za.podsumowanie();
  assert.ok(p.komorkiZlomu + p.komorkiBryl === martwe, 'każda martwa komórka: złom albo bryła');
});

test('bryły z trafienia: podział spójny, po kilka komórek, płatki tylko na brzegu (≤ 10%), lot na zewnątrz od żywej masy', () => {
  const { st, z, c } = trafienie();
  const s = c.siatka, nx = s.nx;
  const komorki = new Map();
  let martwe = 0, platki = 0;
  for (let k = 0; k < st.cialo.length; k++) {
    if (st.cialo[k] !== -1) continue;
    martwe++;
    if (z.los[k] === LOS.PLATKI) { platki++; continue; }
    assert.equal(z.los[k], LOS.BRYLA);
    if (!komorki.has(z.bryla[k])) komorki.set(z.bryla[k], []);
    komorki.get(z.bryla[k]).push(k);
  }
  assert.ok(platki <= Math.floor(martwe * NASTAWY_ZLOMU.platki), `płatki ≤ 10% (${platki} / ${martwe})`);
  assert.ok(komorki.size >= 3, `kilka brył (${komorki.size})`);
  const cap = Math.ceil(NASTAWY_ZLOMU.brylaCel * 1.6) + 3;
  const male = [...komorki.values()].filter((k) => k.length <= 2).length;
  assert.ok(male <= Math.ceil(komorki.size / 3), `mało brył z 1–2 komórek (${male} / ${komorki.size})`);
  for (const [i, kom] of komorki) {
    assert.ok(kom.length <= cap, `bryła ${i}: ${kom.length} ≤ ${cap}`);
    // spójność (sąsiedztwo 4)
    const zb = new Set(kom), odw = new Set([kom[0]]), fala = [kom[0]];
    for (let h = 0; h < fala.length; h++) {
      const k = fala[h];
      for (const d of [-1, 1, -nx, nx]) {
        const q = k + d;
        if ((d === -1 && k % nx === 0) || (d === 1 && k % nx === nx - 1)) continue;
        if (zb.has(q) && !odw.has(q)) { odw.add(q); fala.push(q); }
      }
    }
    assert.equal(odw.size, kom.length, `bryła ${i} spójna`);
    // prędkość względem okrętu (stoi) nie wchodzi w żywą masę: składowa ku środkowi żywej masy w pobliżu ≤ 0
    const b = z.b, m = z._zywaMasa(st.cialo, b.px[i], b.py[i], 4, -1, [0, 0, 0]);
    if (m[2] > 0) {
      const ox = b.px[i] - m[0], oy = b.py[i] - m[1], ol = Math.hypot(ox, oy);
      if (ol > 1) assert.ok((b.vx[i] * ox + b.vy[i] * oy) / ol > -1, `bryła ${i} nie leci w kadłub`);
    }
    assert.ok(Math.hypot(b.wx[i], b.wy[i], b.wz[i]) > 0.02, 'bryła się obraca');
    assert.ok(b.r[i] > s.cs * 0.7, 'promień bryły');
  }
  // powtarzalność: ten sam strzał = te same losy i bryły
  const drugi = trafienie();
  assert.deepEqual(Array.from(drugi.z.los), Array.from(z.los));
  assert.deepEqual(Array.from(drugi.z.bryla), Array.from(z.bryla));
});

test('budżet brył: ponad budżetem znikają NAJSTARSZE i tylko poza kadrem; w kadrze — zostają', () => {
  const { z } = trafienie();
  const zywe = () => { let n = 0; for (let i = 0; i < z.M; i++) if (z.b.zywa[i]) n += z.b.komorek[i]; return n; };
  const przed = zywe();
  z.n.budzetKomorek = 5;
  assert.equal(z.budzet(10, () => true), 0, 'wszystkie w kadrze — nic nie znika');
  assert.equal(zywe(), przed);
  const wersja = z.wersja;
  const usuniete = z.budzet(10, () => false);
  assert.ok(usuniete > 0 && zywe() <= 5, `poza kadrem — do budżetu (${zywe()})`);
  assert.ok(z.wersja > wersja, 'zmiana wersji (obraz przelicza zakresy)');
  let brak = 0;
  for (let k = 0; k < z.N; k++) if (z.los[k] === LOS.BRAK) { brak++; assert.equal(z.bryla[k], -1); }
  assert.ok(brak > 0, 'komórki usuniętych brył — los BRAK');
});

test('wiersz 3 bufora: los i nr bryły w tabeli (z bazą okrętu); bez złomu — zera jak dawniej', () => {
  const { st, z } = trafienie();
  const N = st.cialo.length;
  const out = new Float32Array(KOMOREK_MAX * WIERSZE * 4), tmp = new Float32Array(2 * N);
  z.bazaBryl = 512;
  zapiszKomorki(st, out, 0, tmp);
  for (let k = 0; k < N; k++) {
    if (st.cialo[k] !== -1) { assert.equal(out[k * 16 + 13], 0); continue; }
    assert.equal(out[k * 16 + 13], z.los[k]);
    if (z.los[k] === LOS.BRYLA) assert.equal(out[k * 16 + 14], 512 + z.bryla[k]);
  }
  const st2 = { ...st, zlom: null };
  zapiszKomorki(st2, out, 0, tmp);
  for (let k = 0; k < N; k++) assert.ok(out[k * 16 + 13] === 0 && out[k * 16 + 14] === 0);
  // tabela brył i bufor złomu
  // (runda 2: WIERSZE_BRYLY × vec4 na bryłę — wiersze 0–3 jak w rundzie 1)
  const W = WIERSZE_BRYLY * 4;
  const tab = new Float32Array(BRYLY_MAX * W);
  z.zapiszBryly(tab);
  const i = z.bryla.find((v) => v >= 0);
  assert.equal(tab[(512 + i) * W + 7], 1, 'żywa');
  assert.ok(Math.abs(tab[(512 + i) * W] - z.b.px[i]) < 1e-4);
});

test('złom wyłączony (?zlom=0): każda zabita komórka to płatki, bez brył i złomu', () => {
  const c = utworzCialoOkretu({ x: 0, y: 3000, kat: 0 });
  const z = new ZlomOkretu({ siatka: c.siatka, wlaczony: false });
  let st = c.stan(); st.zlom = z;
  c.traf(100, 3040, 'yamato', { sonda: 12 });
  st = c.stan();
  assert.equal(z.aktualizuj(st), false);
  for (let k = 0; k < st.cialo.length; k++) assert.equal(z.los[k], LOS.PLATKI);
});

/** Płyta przez cały okręt, przypięta do komórek (jak w statki3dZywe). */
function plyta(x0, x1, y0, y1, z, krok) {
  const nx = Math.round((x1 - x0) / krok), ny = Math.round((y1 - y0) / krok);
  const pos = [], nor = [], dane = [], idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { pos.push(x0 + i * krok, y0 + j * krok, z); nor.push(0, 0, 1); dane.push(0, 0.8, 1, 0); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
  return { warstwa: 'pancerz', material: 'pancerz', pos: new Float32Array(pos), nor: new Float32Array(nor), dane: new Float32Array(dane), idx: new Uint32Array(idx) };
}

test('OkretObraz: kopie brył, ciągi kolumn brył, złom w zakresie ciała podpory, płatki tylko z losem płatków, miara „co zostaje”', () => {
  const materialy = utworzMaterialy(MATERIALY);
  const c = utworzCialoOkretu({ x: 0, y: 0, kat: 0 });
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon);
  const cz = plyta(-285, 305, -180, 180, 30, 5);
  const r = kawalkiCzesci({ ...cz, ...przypnijCzesc(cz, s, ind) }, s);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  okret.zbuduj({ bounds: { min: [-300, -200, -10], max: [320, 200, 40] }, czesci: [{ ...r, warstwa: 'pancerz', material: 'pancerz' }] }, { siatka: s });
  assert.equal(okret.bryly.length, BRYLY_KOPIE, 'kopie brył na siatkę z przypięciem');
  for (const b of okret.bryly) {
    assert.equal(b.material, materialy.dwustronny(okret.siatki[0].material));
    assert.equal(b.material.colorNode, okret.siatki[0].material.colorNode, 'ten sam graf (klon na wspólnych węzłach)');
    assert.equal(b.material.positionNode, okret.siatki[0].material.positionNode);
    assert.equal(b.userData.s3dTryb, 2);
  }
  // trójkąty na komórkę (jak strona)
  const N = s.nx * s.ny, trKom = new Float64Array(N);
  for (let t = 0; t < r.idx.length; t += 3) trKom[Math.round(r.komorka[r.idx[t]])]++;
  const z = new ZlomOkretu({ siatka: s, trojkaty: trKom });
  let st = c.stan(); st.zlom = z;
  okret.ustawStan(st);
  assert.ok(okret.bryly.every((b) => !b.visible), 'bez brył — kopie ukryte');
  c.traf(100, 40, 'yamato', { sonda: 12 });
  st = c.stan(); z.aktualizuj(st);
  okret.ustawStan(st, null);
  okret.ustawPozy(null, st.czas + 0.1);
  const widoczne = okret.bryly.filter((b) => b.visible);
  assert.ok(widoczne.length >= 1, 'bryły widać');
  // indeks kopii brył: DOKŁADNIE trójkąty komórek żywych brył (każdy trójkąt kopii nad komórką bryły, liczba = suma)
  const b0 = widoczne[0], buf = b0.geometry.attributes.position.data.array, indB = b0.geometry.index.array;
  const ileTr = b0.geometry.drawRange.count / 3;
  let oczekiwane = 0;
  for (let k = 0; k < N; k++) if (z.los[k] === LOS.BRYLA) oczekiwane += trKom[k];
  assert.equal(ileTr, oczekiwane, 'kopia brył rysuje tylko trójkąty brył');
  for (let t = 0; t < ileTr; t++) assert.equal(z.los[Math.round(buf[indB[t * 3] * 19 + 14])], LOS.BRYLA);
  // miara: po 10 s bryły dalej są (płatki zgasły)
  okret.ustawPozy(null, st.czas + 10);
  const m = okret.miaraZlomu(trKom, st.czas + 10);
  assert.ok(m.zabite > 0 && m.udzial >= 0.8, `co zostaje po 10 s: ${m.udzial}`);
  assert.equal(m.platki, 0, 'płatki po 10 s zgasły');
  // rozgrzewka: kopie brył widoczne (rysunek bez obrazu — pipeline), potem z powrotem ze stanu
  okret.rozgrzewka(true);
  assert.ok(okret.bryly.every((b) => b.visible && b.geometry.drawRange.count > 0));
  okret.rozgrzewka(false);
  assert.equal(okret.bryly.filter((b) => b.visible).length, widoczne.length);
  // stara ścieżka (?zlom=0): miara 0 po 10 s
  const c2 = utworzCialoOkretu({ x: 0, y: 0, kat: 0 });
  const z2 = new ZlomOkretu({ siatka: s, trojkaty: trKom, wlaczony: false });
  const ok2 = new OkretObraz({ materialy, warstwy: WARSTWY });
  ok2.zbudujZ(okret);
  let st2 = c2.stan(); st2.zlom = z2;
  c2.traf(100, 40, 'yamato', { sonda: 12 });
  st2 = c2.stan(); z2.aktualizuj(st2);
  ok2.ustawStan(st2);
  assert.ok(ok2.odlamki.some((o) => { ok2.ustawPozy(null, st2.czas + 0.1); return o.visible; }), 'płatki widać zaraz po trafieniu');
  assert.equal(ok2.miaraZlomu(trKom, st2.czas + 10).udzial, 0, '?zlom=0: po 10 s nic nie zostaje');
});

test('złom w obrazie: kolumny złomu w zakresie kopii ciała podpory', () => {
  const materialy = utworzMaterialy(MATERIALY);
  const { a, sa, za, s } = taran(800, 60);
  const ind = indeksNajblizszych(s, a.szablon);
  const cz = plyta(-285, 305, -180, 180, 30, 5);
  const r = kawalkiCzesci({ ...cz, ...przypnijCzesc(cz, s, ind) }, s);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  okret.zbuduj({ bounds: { min: [-300, -200, -10], max: [320, 200, 40] }, czesci: [{ ...r, warstwa: 'pancerz', material: 'pancerz' }] }, { siatka: s });
  okret.ustawStan(sa);
  const kol = okret.siatki[0].userData.kolumny, dr = okret.siatki[0].geometry.drawRange;
  let sprawdzone = 0;
  for (let k = 0; k < sa.cialo.length; k++) {
    if (za.los[k] !== LOS.ZLOM || sa.cialo[za.podpora[k]] !== 0) continue;
    const ix = k % s.nx;
    assert.ok(dr.start <= kol[ix] * 3 && dr.start + dr.count >= kol[ix + 1] * 3, `kolumna złomu ${ix} w zakresie okrętu`);
    sprawdzone++;
  }
  assert.ok(sprawdzone > 0);
});

test('materiały: WGSL — gałąź brył w etapie wierzchołków (tryb > 1,5), złom z bufora s3dZlom, tabela brył, front_facing we fragmencie', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const materialy = utworzMaterialy(MATERIALY);
  for (const r of ['pancerz', 'metal']) {
    for (const m of [materialy.rodzaje[r], materialy.rodzajeBryl[r]]) {
      const g = new THREE.BufferGeometry();
      const ib = new THREE.InterleavedBuffer(new Float32Array(19 * 3), 19);
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
      g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
      g.setAttribute('aDane', new THREE.InterleavedBufferAttribute(ib, 4, 6));
      g.setAttribute('aDane2', new THREE.InterleavedBufferAttribute(ib, 4, 10));
      g.setAttribute('aKomorka', new THREE.InterleavedBufferAttribute(ib, 1, 14));
      g.setAttribute('aKawalek', new THREE.InterleavedBufferAttribute(ib, 4, 15));
      const siatka = new THREE.Mesh(g, m);
      siatka.userData.s3d = materialy.dla(r === 'pancerz' ? 'pancerz' : 'stal').wartosci;
      const b = renderer.backend.createNodeBuilder(siatka, renderer);
      b.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera();
      b.lightsNode = renderer.lighting.getNode(b.scene, b.camera);
      b.context.material = m;
      b.build();
      const v = b.vertexShader, f = b.fragmentShader;
      assert.ok(/s3dZlom[^;]*vec4<f32>/.test(v) && !/read_write>\s*s3dZlom/.test(v), `${r}: bufor złomu tylko do odczytu`);
      assert.ok(/s3dBryly[^;]*vec4<f32>/.test(v), `${r}: tabela brył`);
      assert.ok(/object\.nodeUniform\d+\s*>\s*1\.5/.test(v), `${r}: gałąź brył (tryb 2)`);
      assert.ok(/front_facing/.test(f), `${r}: tył ścian brył we fragmencie`);
      assert.ok(/v_s3dLos/.test(v) && /v_s3dLos/.test(f), `${r}: los do fragmentu`);
      assert.ok(!/NaN|undefined|Infinity/.test(v + f), `${r}: bez NaN / undefined`);
    }
  }
});
