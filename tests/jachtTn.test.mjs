// Jacht „Stella Nova” (reguła `jacht-tn`): szyby pękają i tłuką się w miejscu, pomieszczenia tracą powietrze, ludzie lecą w próżnię.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { daneModelu } from './helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { POZA_FLOAT, LOT_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { POLA_RYSY, STROJ_SZKLA } from '../src/okrety-szkielet/plyty/szklo.js';
import { TYP_WN, ZD_WN } from '../src/okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { przedzialyModelu } from '../src/okrety-szkielet/wnetrznosci/przedzialy.js';
import { zbierzKrok, zastosujKrok, zbierzPaczke, zastosujPaczke } from '../src/okrety-szkielet/migawka.js';
import { LECACY, LUDZIE, LudzieOkretu, MAKS_LOTOW, OSOBA, POZA, STAN, kwatRazy, kwatZMacierzy } from '../src/gra/ludzie/pokladnicy.js';

const KAT = 'assets/statki-szkielet/jacht-tn';
const json = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const d = await daneModelu('jacht-tn');
const o = { gracz: null, kukly: ['jacht-tn'], szkielet: 'rzadki', masy: 'gra', trybKukiel: 'dzialajace', zgniot: 'wgryzanie' };
const szyby = d.M.klasa.map((k, i) => (k === 'szyba' ? i : -1)).filter((i) => i >= 0);
const ile = (ok, s) => szyby.reduce((n, i) => n + (ok.stan.stan[i] === s ? 1 : 0), 0);

function scena() {
  const sc = new ScenaSzkieletu({ 'jacht-tn': d }, o);
  sc.wnetrznosci.ustaw(true);
  for (let i = 0; i < 4; i++) sc.krok();
  return { sc, ok: sc.kukly[0] };
}
/** Strzał z góry w punkt modelu. */
const strzal = (sc, ok, bron, x, y) => sc.strzelM(bron, x - d.com[0], y - d.com[1], 300, 0, 0, -1, ok);

test('pliki: ta sama kolejność części, każda tafla ma pomieszczenie i normalną, belki w oszklonych wnętrzach są ukryte', () => {
  const pelny = json(`${KAT}/plyty.json`), rzadki = json(`${KAT}/rzadki/plyty.json`);
  assert.deepEqual(rzadki.obiekty.map((q) => q.nazwa), pelny.obiekty.map((q) => q.nazwa));
  const T = rzadki.obiekty.filter((q) => q.klasa === 'szyba');
  assert.equal(T.length, 440);
  for (const q of T) {
    assert.ok(q.przedzial >= 0 && q.przedzial < rzadki.przedzialy.length, q.nazwa);
    assert.ok(Math.abs(Math.hypot(...q.normalna) - 1) < 0.01, q.nazwa);
  }
  const S = json(`${KAT}/rzadki/szkielet-fizyka.json`), ukryte = S.belki.filter((b) => b.ukryta).length;
  assert.ok(ukryte > 200 && ukryte < S.belki.length / 2, `ukrytych belek ${ukryte}`);
  const { ok } = scena();
  assert.equal(ok.sz.niewid.reduce((s, q) => s + q, 0), ukryte + S.belki.filter((b) => b.obiekt != null).length);
});

test('barwy: zieleń, drewno i woda mają swój kolor, nie biel z nieprzeniesionej tekstury', () => {
  const b = fs.readFileSync(`${KAT}/jacht-tn-plyty.glb`), g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
  for (const m of g.materials) if (/zielen|trawa|drewno|woda|planeta/.test(m.name)) assert.ok(Math.min(...m.pbrMetallicRoughness.baseColorFactor.slice(0, 3)) < 0.4, m.name);
});

test('lekkie trafienie: tafla dostaje pajęczynę w miejscu uderzenia, a po kolejnych rozpryskuje się w miejscu', () => {
  const { sc, ok } = scena(), S = ok.stan.szklo, C = d.M.srodek, N = S.normalna;
  // duża tafla dachu patrząca w górę: strzał prosto w jej środek
  const t = szyby.filter((i) => N[i * 3 + 2] > 0.9 && d.M.rozmiar[i] > 10).find((i) => strzal(sc, ok, 'lekka', C[i * 3] + d.com[0], C[i * 3 + 1] + d.com[1]).traf?.o === i);
  assert.ok(t !== undefined, 'trafiona tafla dachu');
  const X = C[t * 3] + d.com[0], Y = C[t * 3 + 1] + d.com[1];
  assert.equal(ok.stan.stan[t], 0);
  assert.ok(S.rysa[t] > 0.2 && S.rysa[t] < 1);
  const P = ok.stan.poza, b = t * POZA_FLOAT;
  assert.ok(Math.abs(P[b + POLA_RYSY[0]] - S.rysa[t]) < 1e-6, 'siła pęknięć idzie do obrazu w pozie płyty');
  assert.ok(Math.abs(P[b + POLA_RYSY[1]] - C[t * 3]) < 1 && Math.abs(P[b + POLA_RYSY[2]] - C[t * 3 + 1]) < 1, 'punkt uderzenia w układzie tafli');
  let n = 1;
  while (ok.stan.stan[t] === 0 && n < 12) { strzal(sc, ok, 'lekka', X, Y); n++; }
  assert.equal(ok.stan.stan[t], 3, 'stłuczona od razu, bez odlatywania w całości');
  assert.ok(n >= 2 && n < 12, `strzałów ${n}`);
  assert.ok(ok.stan.lot[t * LOT_FLOAT + 7] >= 2, 'rekord lotu odłamków');
});

test('ciężkie trafienie: szyby się tłuką, żadna nie odlatuje w całości; powietrze ucieka i strona widzi to samo', () => {
  const { sc, ok } = scena(), lu = new ScenaSzkieletu({ 'jacht-tn': d }, { ...o, lustro: true }), znane = { wolne: new Map(), stan: new Map() };
  const krok = () => {
    const k = structuredClone(zbierzKrok(sc, sc.krok()));
    zastosujKrok(lu, k); zastosujPaczke(lu, structuredClone(zbierzPaczke(sc, znane, false).paczka));
  };
  krok();
  strzal(sc, ok, 'ciezka', 60, 0);
  let otwory = 0;
  for (let i = 0; i < 90; i++) {
    krok();
    const Z = lu.wnetrznosci.zdKroku;
    if (Z) for (let k = 0; k < Z.length; k += ZD_WN) if (Z[k] === TYP_WN.OTWOR) { otwory++; assert.ok(Z[k + 13] >= 0 && Z[k + 12] > 0 && Z[k + 12] <= 1); }
    lu.wnetrznosci.zdKroku = null;
  }
  assert.ok(ile(ok, 3) >= 15, `stłuczonych ${ile(ok, 3)}`);
  assert.equal(ile(ok, 1) + ile(ok, 2), 0, 'szyba nie odlatuje jak blacha');
  assert.ok(otwory >= 15, `otworów ${otwory}`);
  const P = ok.wn.przedzialy, L = lu.kukly[0];
  assert.ok(P.zostalo() < 0.97 && P.zostalo() > 0.5, `powietrza zostało ${P.zostalo()}`);
  assert.deepEqual([...L.cisnienia].map((p) => +p.toFixed(3)), [...P.p].map((p) => +p.toFixed(3)));
  assert.deepEqual([...L.stan.stan], [...ok.stan.stan]);
});

test('pęknięta szyba pod ciśnieniem puszcza sama, bez powietrza za sobą zostaje', () => {
  const { sc, ok } = scena(), S = ok.stan.szklo, D = przedzialyModelu(d).obiektow, a = szyby[0], b = szyby.find((i) => D[i] !== D[a]);
  for (const i of [a, b]) S.zarysuj(ok.stan, i, 0.8, 0, 0, 0);
  ok.wn.przedzialy.p[D[b]] = 0;
  for (let i = 0; i < Math.ceil(60 * 0.25 / STROJ_SZKLA.pelzanie) && ok.stan.stan[a] === 0; i++) sc.krok();
  assert.equal(ok.stan.stan[a], 3);
  assert.equal(ok.stan.stan[b], 0);
});

test('okręt bez szyb liczy się jak dawniej: bez szkła i bez pomieszczeń', async () => {
  const e = await daneModelu('custos'), sc = new ScenaSzkieletu({ custos: e }, { ...o, kukly: ['custos'] });
  sc.wnetrznosci.ustaw(true); sc.krok();
  assert.equal(sc.kukly[0].stan.szklo, null);
  assert.ok(!sc.kukly[0].wn?.przedzialy);
});

// ---------------------------------------------------------------------------------------------------- ludzie

const dane = json(`${KAT}/pasazerowie.json`);
const losy = (z = 7) => () => { z = (z * 48271) % 2147483647; return z / 2147483647; };
const glowaPostaci = () => { const b = fs.readFileSync('assets/ludzie/postacie.bin'); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString('utf8')); };
const klatki = glowaPostaci().klatki;
const RAMA = { pos: [5e6, -7e6, 12], R: [0, -1, 0, 1, 0, 0, 0, 0, 1], sh: [0, 0, 0] };
const stoi = (x, y, z, out) => { out[0] = out[1] = out[2] = 0; return out; };

test('pasażerowie: każdy stoi na istniejącej części i w istniejącym pomieszczeniu; licencja postaci jedzie z grą', () => {
  const D = przedzialyModelu(d), A = d.glb.trafienia.aabb;
  assert.equal(dane.pasazerowie.length, 1905);
  for (const w of dane.pasazerowie) {
    assert.ok(w[0] >= 0 && w[0] < d.M.n && d.M.klasa[w[0]] !== 'szyba');
    assert.ok(w[1] >= 0 && w[1] < D.V.length);
    const a = w[0] * 6;
    for (let q = 0; q < 3; q++) assert.ok(w[2 + q] - d.com[q] > A[a + q] - 1.6 && w[2 + q] - d.com[q] < A[a + 3 + q] + 1.6, `osoba poza swoją podłogą: ${w.slice(0, 5)}`);
  }
  assert.match(fs.readFileSync('assets/ludzie/LICENSE.md', 'utf8'), /MIT License[\s\S]*Microsoft/);
});

test('otwór porywa najbliższych dorosłych, nigdy dzieci; lot nie zależy od liczby klatek', () => {
  const nowi = () => new LudzieOkretu(dane, klatki, d.com, losy()), L = nowi(), M = nowi();
  const [p, lista] = [...L.wPrzedziale].sort((a, b) => b[1].length - a[1].length)[0], i = lista[40], C = [L.P[i * 3], L.P[i * 3 + 1], L.P[i * 3 + 2] + 8];
  const n = L.otwor(p, C, [0, 0, 1], 90, 1, 10);
  assert.equal(M.otwor(p, C, [0, 0, 1], 90, 1, 10), n);
  assert.ok(n > 20);
  for (let k = 0; k < 240; k++) L.lec(10 + k / 60, RAMA, stoi);
  M.lec(10.5, RAMA, stoi); M.lec(12, RAMA, stoi); M.lec(14, RAMA, stoi); L.lec(14, RAMA, stoi);
  const kto = [...L.lot.osoba].filter((q) => q >= 0);
  assert.equal(kto.length, n);
  for (const q of kto) assert.equal(L.dziecko[q], 0);
  for (let k = 0; k < n; k++) for (let q = 0; q < LECACY; q++) {
    // znak kwaternionu jest dowolny
    assert.ok(Math.abs(Math.abs(L.dane[k * LECACY + q]) - Math.abs(M.dane[k * LECACY + q])) < 2e-2, `miejsce ${k}, liczba ${q}`);
  }
  const daleko = kto.filter((_, k) => L.dane[k * LECACY + 2] > C[2] + 5).length;
  assert.ok(daleko > n * 0.8, `na zewnątrz ${daleko} z ${n}`);
  assert.equal(L.naPokladzie, L.n - n - L.zniknelo);
  L.reset();
  assert.equal(L.naPokladzie, L.n);
  assert.deepEqual([...L.stan].filter((q) => q !== STAN.POKLAD), []);
});

test('oderwana podłoga zabiera swoich, a w pomieszczeniu bez powietrza reszta się osuwa', () => {
  const L = new LudzieOkretu(dane, klatki, d.com, losy(3)), st = new Uint8Array(d.M.n), ob = L.obiekt[300], tam = [...L.obiekt].filter((q) => q === ob).length;
  st[ob] = 1;
  L.podlogi(st, 5); L.lec(5.1, RAMA, stoi);
  assert.equal(L.wylecialo + L.zniknelo, tam);
  assert.equal(L.rek[L.lot.osoba[0] * OSOBA + 18], POZA.PROZNI);
  const [p, lista] = [...L.wPrzedziale].find(([, l]) => l.length > 30 && l.every((i) => L.stan[i] === STAN.POKLAD)), c = new Float32Array(200).fill(1);
  c[p] = LUDZIE.dusno / 2;
  L.powietrze(c, 6);
  assert.equal(L.osunelo, lista.filter((i) => !L.dziecko[i]).length);
  assert.ok(L.nLotow <= MAKS_LOTOW);
});

test('poziomy szczegółów: listy nie przekraczają pojemności, poza kadrem nikogo', () => {
  const L = new LudzieOkretu(dane, klatki, d.com, losy()), listy = [20, 60, 2048].map((max) => ({ t: new Float32Array(max * 2), n: 0, max }));
  const K = { e: [150, 0, 60], f: [0, 0, -1], r: [1, 0, 0], u: [0, 1, 0], skala: 965, tx: 0.83, ty: 0.466, blisko: 3 };
  for (let q = 0; q < 40; q++) { L.wybierz(K, listy); for (const l of listy) assert.ok(l.n <= l.max); }
  assert.ok(listy[0].n + listy[1].n + listy[2].n > 50);
  assert.ok(L.progi[0] > LUDZIE.px[0], 'przy zbyt wielu bliskich próg rośnie');
  K.f = [0, 0, 1];
  assert.equal(L.wybierz(K, listy), 0);
});

test('kwaterniony lotu: złożenie i zamiana z macierzy zgodne z obrotem', () => {
  const R = [0, -1, 0, 1, 0, 0, 0, 0, 1], q = kwatZMacierzy(R, [0, 0, 0, 1]);
  assert.ok(Math.abs(q[2] - Math.SQRT1_2) < 1e-9 && Math.abs(q[3] - Math.SQRT1_2) < 1e-9);
  const w = kwatRazy(q, q, [0, 0, 0, 1]);
  assert.ok(Math.abs(Math.abs(w[2]) - 1) < 1e-9, '90° + 90° = 180° wokół pionu');
});

// ---------------------------------------------------------------------------------------------------- obraz

const THREE = await import('three/webgpu');
const { ZasobyPlyt } = await import('../src/3d/okretySzkielet/partia.js');
const { KawalkiModelu, KawalkiOkretu, PulaSzkla, geometriaProbna } = await import('../src/3d/okretySzkielet/odlamkiSzyb.js');
const { Ludzie3D, czytajPostacie } = await import('../src/3d/ludzie/ludzie3D.js');
const { Upust3D } = await import('../src/3d/dekompresja/upust3D.js');

function wgsl(material, geometry) {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const r = new THREE.WebGPURenderer({ canvas });
  r.hasFeature = () => false;
  const mesh = new THREE.Mesh(geometry, material), b = r.backend.createNodeBuilder(mesh, r);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material; b.lightsNode = r.lighting.getNode(b.scene);
  b.build();
  return b;
}
const postacie = () => { const b = fs.readFileSync('assets/ludzie/postacie.bin'); return czytajPostacie(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

test('kod karty: szkło z pajęczyną, odłamki, mgła i ludzie budują się, a bufory mieszczą się w limicie', () => {
  const Z = new ZasobyPlyt({ obiekty: 64, wektoryPbr: 256, nowyWyglad: true }), G = new Ludzie3D(postacie(), Z), U = new Upust3D(new THREE.Vector3(0, 0, 1), 64);
  const plaska = geometriaProbna();
  plaska.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
  plaska.setAttribute('faza', new THREE.Float16BufferAttribute(new Uint16Array(12), 4));
  const L = G.probna();
  for (const [m, g] of [[Z.materialSzyb, plaska], [Z.materialKawalkow, geometriaProbna()], [U.siatka.material, U.siatka.geometry], [L.material, L.geometry]]) {
    const b = wgsl(m, g);
    for (const k of [b.vertexShader, b.fragmentShader]) {
      assert.ok(k.length > 500, m.name);
      assert.ok((k.match(/var<storage/g) || []).length <= 8, m.name);
      assert.ok(!/NaN|undefined/.test(k), m.name);
    }
    assert.ok((b.vertexShader.match(/@location\( \d+ \) \w+ : /g) || []).length > 0);
  }
});

test('postacie: poziomy szczegółów mieszczą się w założeniach, tabele wskazują w obręb danych', () => {
  const P = postacie(), M = P.glowa.modele;
  assert.equal(M.length, 2 * P.glowa.postaci + P.glowa.figurki.length);
  assert.ok(P.poziomy[0].naroznikow <= 6100 && P.poziomy[1].naroznikow <= 1950 && P.poziomy[2].naroznikow <= 270, JSON.stringify(P.poziomy));
  for (let i = 0; i < M.length; i++) {
    const [idx, n, w, nV] = P.dane.subarray(i * 4, i * 4 + 4);
    assert.ok(idx + n <= P.dane.length && w + nV * 2 * M[i].klatek <= P.dane.length, M[i].nazwa);
    for (let k = 0; k < n; k += 97) assert.ok((P.dane[idx + k] & 4095) < nV && P.dane[idx + k] >> 12 < P.glowa.sloty.length);
  }
});

test('odłamki okrętu: indeks rośnie z liczbą stłuczonych tafli, a geometria po usuniętym okręcie wraca do puli', () => {
  // dwie tafle po dwa trójkąty: jeden kawałek leci, drugi zostaje w ramie
  const R = { pula: new Float32Array(64), kawalkiOd: 0, naglowkiOd: 0, start: Uint32Array.of(0, 6), lotne: Uint32Array.of(3, 3), ile: Uint32Array.of(6, 6), idx: Uint32Array.from({ length: 12 }, (_, i) => i),
    kawOd: Uint32Array.of(0, 2), kawIle: Uint32Array.of(2, 2), pos: new Float32Array(36), nor: new Int8Array(48), skA: new Uint8Array(48), skB: new Uint8Array(48), obj: new Float32Array(12), kaw: new Float32Array(12) };
  const K = new KawalkiModelu(R, new PulaSzkla(64)), lot = new Float32Array(2 * LOT_FLOAT), P = { lot, u: { t: { value: 1 } } };
  const nowe = () => new KawalkiOkretu(P, K, new THREE.MeshBasicMaterial()), A = nowe(), ile = () => A.siatka.geometry.drawRange.count, I = () => [...A.siatka.geometry.index.array.subarray(0, ile())];
  A.aktualizuj();
  assert.deepEqual([A.siatka.visible, I()], [true, [0, 0, 0]], 'dane idą na kartę od razu, trójkątem bez pola');
  A.siatka.onAfterRender(); A.aktualizuj();
  assert.equal(A.siatka.visible, false, 'po wgraniu nic się nie rysuje, póki szyby są całe');
  lot[7] = 2.4; A.zmien(0); A.aktualizuj();
  assert.deepEqual([A.siatka.visible, I()], [true, [0, 1, 2, 3, 4, 5]]);
  lot[LOT_FLOAT + 7] = 2; lot[LOT_FLOAT + 3] = 50; A.zmien(1); A.aktualizuj();
  assert.deepEqual(I(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 'druga tafla dopisana na końcu');
  P.u.t.value = 60; A.aktualizuj();
  assert.deepEqual(I(), [3, 4, 5, 6, 7, 8, 9, 10, 11], 'po locie z pierwszej tafli zostaje kawałek w ramie');
  lot[7] = 0; A.zmien(0); A.aktualizuj();
  assert.deepEqual(I(), [6, 7, 8, 9, 10, 11], 'tafla naprawiona po resecie wypada z indeksu');
  lot[7] = 2.4;
  const g = A.siatka.geometry;
  A.zwolnij();
  const B = nowe();
  B.zmien(0); B.aktualizuj();
  assert.equal(B.siatka.geometry, g);
});
