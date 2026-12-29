// Bomby i rakiety w demie lotu Bellatorem nad miastem (`dema/miasto-lot/`): fizyka fali i przewrotów bez solvera
// (`bombyFala.js`), lot rakiet (`rakietyLot.js`), prymitywy obrazu (`efektyDymu.js`: szum, kłęby od tyłu, wstęgi smug
// bez szpar), obraz wybuchów (`bombyObraz.js`), przewroty bez solvera na atrapie miasta (`przewrotyDalekie.js`) — WGSL
// z NodeBuildera w Node (bez GPU).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import {
  BOMBY, G_MIASTA, promienFrontu, czasFrontu, silaFali, wybierzDoSolvera, nowyPrzewrot, krokPrzewrotu, przewrotSkonczony,
  zawiasProstokata, torBomby, punktToru, kulaZakrywa,
} from '../dema/miasto-lot/bombyFala.js';
import { parametryRakiety, stanRakiety, wystrzel, krokRakiety, los } from '../dema/miasto-lot/rakietyLot.js';
import { danePolaSzumu, sortujOdTylu, utworzEfektyDymu } from '../dema/miasto-lot/efektyDymu.js';
import { utworzObrazBomb } from '../dema/miasto-lot/bombyObraz.js';
import { utworzPrzewrotyDalekie } from '../dema/miasto-lot/przewrotyDalekie.js';

const kamera = () => {
  const k = new THREE.OrthographicCamera(-800, 800, 450, -450, 1, 20000);
  k.position.set(0, -6000, 7000);
  k.up.set(0, 0, 1);
  k.lookAt(0, 0, 0);
  k.updateMatrixWorld();
  k.updateProjectionMatrix();
  return k;
};
const U = { uNoc: uniform(0), uZasilanie: uniform(1) };
const rendererNode = () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const r = new THREE.WebGPURenderer({ canvas });
  r.hasFeature = () => false;
  return r;
};
const wgsl = (renderer, scena, kam, m) => {
  const b = renderer.backend.createNodeBuilder(m, renderer);
  b.scene = scena; b.camera = kam; b.material = m.material;
  b.build();
  return b;
};

// ─────────────────────────────────────────────────────────── fala

test('front fali: rośnie, zwalnia, czasFrontu odwraca promienFrontu; atom i plazma przechodzą zasięg przewrotów w swoim czasie', () => {
  for (const B of [BOMBY.atom, BOMBY.plazma]) {
    const F = B.front;
    let r0 = 0, v0 = Infinity;
    for (let t = 0.01; t < F.T * 1.2; t += 0.01) {
      const r = promienFrontu(t, F);
      assert.ok(r > r0, `${B.id}: rośnie przy t ${t.toFixed(2)}`);
      const v = (r - r0) / 0.01;
      if (t > 0.05 && t <= F.T) assert.ok(v <= v0 + 1e-6, `${B.id}: front zwalnia (t ${t.toFixed(2)})`);
      v0 = v; r0 = r;
    }
    for (const r of [50, 300, 800, F.R * 0.99, F.R * 1.1]) assert.ok(Math.abs(promienFrontu(czasFrontu(r, F), F) - r) < 1e-6 * F.R, `${B.id}: odwrotność przy r ${r}`);
    const tP = czasFrontu(B.rPrzewrot, F);
    assert.ok(tP > 0.5 && tP < 4, `${B.id}: zasięg przewrotów po ${tP.toFixed(2)} s`);
  }
  assert.ok(czasFrontu(BOMBY.plazma.rPrzewrot, BOMBY.plazma.front) < czasFrontu(BOMBY.atom.rPrzewrot, BOMBY.atom.front), 'plazma szybsza');
  assert.equal(promienFrontu(0, BOMBY.atom.front), 0);
});

test('siła fali: 1 przy brzegu wyparowania, maleje, 0 na granicy przewrotów i dalej', () => {
  for (const B of [BOMBY.atom, BOMBY.plazma]) {
    assert.equal(silaFali(B.rPara, B), 1);
    assert.equal(silaFali(0, B), 1);
    assert.equal(silaFali(B.rPrzewrot, B), 0);
    assert.equal(silaFali(B.rPrzewrot + 500, B), 0);
    let s0 = 2;
    for (let d = B.rPara; d <= B.rPrzewrot; d += 25) { const s = silaFali(d, B); assert.ok(s <= s0 && s >= 0 && s <= 1); s0 = s; }
  }
});

test('kula zakrywa pion budynku: oba końce (grunt i dach) w kuli; za szeroko, za wysoko albo kula nad gruntem — nie', () => {
  // kula atomu w pełnym rozmiarze: R 305, środek 170 m nad gruntem — na gruncie sięga sqrt(305² − 170²) ≈ 253 m
  assert.equal(kulaZakrywa(127, 160, 305, 170), true);
  assert.equal(kulaZakrywa(0, 470, 305, 170), true);
  assert.equal(kulaZakrywa(0, 480, 305, 170), false);           // dach nad kulą
  assert.equal(kulaZakrywa(250, 20, 305, 170), true);
  assert.equal(kulaZakrywa(256, 20, 305, 170), false);          // brzeg rzutu poza śladem kuli na gruncie
  assert.equal(kulaZakrywa(10, 30, 160, 170), false);           // kula jeszcze nie sięga gruntu
  assert.equal(kulaZakrywa(100, 60, 250, 0), true);             // kula plazmy na gruncie
});

test('wybór do solvera: tylko w kadrze, z szablonem, od najbliższych, w budżecie węzłów, powtarzalny', () => {
  const kand = [
    { id: 1, d: 500, n: 3000, wKadrze: true }, { id: 2, d: 300, n: 5000, wKadrze: true }, { id: 3, d: 200, n: 4000, wKadrze: false },
    { id: 4, d: 900, n: 2000, wKadrze: true }, { id: 5, d: 250, n: 0, wKadrze: true }, { id: 6, d: 700, n: 9000, wKadrze: true },
  ];
  const s = wybierzDoSolvera(kand, 10000);
  assert.deepEqual([...s].sort(), [1, 2, 4]);                // 2 (5000) + 1 (3000) + 4 (2000); 6 się nie mieści, 3 poza kadrem, 5 bez szablonu
  assert.deepEqual([...wybierzDoSolvera(kand, 10000)].sort(), [1, 2, 4]);
  assert.equal(wybierzDoSolvera(kand, 0).size, 0);
});

// ─────────────────────────────────────────────────────────── przewrót bez solvera

test('przewrót bez solvera: wieża pada na zewnątrz w całości, ląduje raz (odbicie), potem zgniecenie; dane skończone', () => {
  const s = nowyPrzewrot([{ L: 220, zc: 0 }, { L: 120, zc: 40 }], 0.6, BOMBY.atom, 0.37);
  let uderzenia = 0, t = 0;
  const thLad = s.wieze.map((w) => w.thLad);
  for (; t < 6 && !przewrotSkonczony(s); t += 1 / 60) {
    uderzenia += krokPrzewrotu(s, 1 / 60, G_MIASTA);
    for (const w of s.wieze) { assert.ok(Number.isFinite(w.th) && w.th >= 0 && w.th <= Math.PI * 0.7, `θ ${w.th}`); }
    assert.ok(s.u >= 0 && s.u <= 1);
  }
  assert.equal(uderzenia, 2, 'każda wieża uderza w grunt raz');
  assert.ok(przewrotSkonczony(s), `skończony po ${t.toFixed(2)} s`);
  assert.ok(t < 4, `wieża 220 m leży i jest zgnieciona po ${t.toFixed(2)} s (g = 400)`);
  s.wieze.forEach((w, k) => assert.ok(Math.abs(w.th - thLad[k]) < 1e-9, 'leży na gruncie'));
  // wieża na podeście (cięcie 40 m nad gruntem) kładzie się niżej niż 90°
  assert.ok(thLad[1] > Math.PI / 2 && thLad[0] <= Math.PI / 2 + 1e-9);
});

test('przewrót bez solvera: bryła szeroka (bez wież) osiada z przechyłem na zewnątrz', () => {
  const s = nowyPrzewrot([], 1, BOMBY.atom);
  assert.ok(s.osiada);
  for (let k = 0; k < 60 * 3; k++) krokPrzewrotu(s, 1 / 60);
  assert.equal(s.u, 1);
  assert.ok(s.th > 0.05 && s.th < 0.2, `przechył ${s.th}`);
  assert.ok(przewrotSkonczony(s));
});

test('zawias: punkt krawędzi prostokąta w kierunku upadku', () => {
  const o = [0, 0];
  assert.deepEqual(zawiasProstokata(-10, -20, 10, 20, 1, 0, o), [10, 0]);
  assert.deepEqual(zawiasProstokata(-10, -20, 10, 20, 0, -1, o), [0, -20]);
  zawiasProstokata(0, 0, 40, 40, Math.SQRT1_2, Math.SQRT1_2, o);
  assert.ok(Math.abs(o[0] - 40) < 1e-9 && Math.abs(o[1] - 40) < 1e-9, 'po przekątnej — róg');
});

// ─────────────────────────────────────────────────────────── tor bomby

test('tor bomby: start pod lukiem okrętu, koniec w punkcie wybuchu z góry, czas w granicach, bez NaN', () => {
  for (const B of [BOMBY.atom, BOMBY.plazma]) {
    for (const cel of [[0, 900, 170], [1500, -400, 300], [-300, 50, 0]]) {
      const tor = torBomby([10, 20, 720], [0, 300, 0], cel, B);
      assert.ok(tor.T >= B.lot.czasMin && tor.T <= B.lot.czasMax);
      const p = [0, 0, 0, 0, 0, 0];
      punktToru(tor, 0, p);
      assert.deepEqual(p.slice(0, 3), [10, 20, 720 - B.lot.zrzut]);
      assert.ok(p[5] < 0, 'na starcie w dół');
      punktToru(tor, tor.T, p);
      for (let i = 0; i < 3; i++) assert.ok(Math.abs(p[i] - cel[i]) < 1e-6, 'koniec w celu');
      assert.ok(p[5] < -0.4 * Math.hypot(p[3], p[4], p[5]), 'wejście z góry');
      for (let t = 0; t <= tor.T; t += tor.T / 50) { punktToru(tor, t, p); assert.ok(p.every(Number.isFinite)); assert.ok(p[2] > -5, `nad gruntem (z ${p[2].toFixed(1)})`); }
    }
  }
});

// ─────────────────────────────────────────────────────────── rakiety

test('rakiety: salwy z karty broni gry (Grad 24, Cruise 3), każda trafia cel z dowolnego kierunku w ≤ 3 s, łukiem nad wyrzutnią', () => {
  const G = parametryRakiety('grad_launcher'), C = parametryRakiety('missile_rack');
  assert.equal(G.salwa, 24);
  assert.equal(C.salwa, 3);
  const L = los(11);
  for (const P of [G, C]) {
    for (const cel of [[1500, 800, 0], [600, 200, 150], [-900, 2200, 60], [200, -300, 0], [-1800, -900, 40]]) {
      for (let k = 0; k < P.salwa; k += Math.max(1, Math.floor(P.salwa / 6))) {
        const r = stanRakiety();
        const kurs = Math.atan2(cel[1], cel[0]), el = (35 * Math.PI) / 180;
        wystrzel(r, P, 0, 0, 760, Math.cos(kurs) * Math.cos(el), Math.sin(kurs) * Math.cos(el), Math.sin(el), 0, 250, 0, cel[0], cel[1], cel[2], k, P.salwa, L);
        let t = 0, zMax = r.z, zMinZimny = r.z;
        while (r.zyje && t < 5) {
          krokRakiety(r, 1 / 240);
          t += 1 / 240;
          zMax = Math.max(zMax, r.z);
          if (r.t < P.zaplon) zMinZimny = Math.min(zMinZimny, r.z);
          for (const v of [r.x, r.y, r.z, r.vx, r.vy, r.vz]) assert.ok(Number.isFinite(v));
        }
        assert.ok(!r.zyje && r.wybuch, `${P.id} → ${cel}: wybuchła`);
        assert.ok(t < 3, `${P.id} → ${cel}: czas ${t.toFixed(2)} s`);
        assert.ok(Math.hypot(r.wx - cel[0], r.wy - cel[1], r.wz - cel[2]) < 1e-6, `${P.id} → ${cel}: w celu (zapalnik)`);
        assert.ok(zMax > 800, `${P.id}: łuk nad wyrzutnią (z maks ${zMax.toFixed(0)})`);
      }
    }
  }
});

// ─────────────────────────────────────────────────────────── efekty

test('szum: powtarzalny, pełny zakres, zawijany (brzegi pasują)', () => {
  const a = danePolaSzumu(64, 5), b = danePolaSzumu(64, 5), c = danePolaSzumu(64, 6);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  for (let ch = 0; ch < 4; ch++) {
    let mn = 255, mx = 0;
    for (let i = ch; i < a.length; i += 4) { mn = Math.min(mn, a[i]); mx = Math.max(mx, a[i]); }
    assert.ok(mx - mn > 120, `kanał ${ch}: zakres ${mn}–${mx}`);
  }
  // zawijanie: różnica przez szew (kolumna N−1 → 0) jak między sąsiednimi kolumnami
  const N = 64, roznica = (i0, i1) => { let s = 0; for (let j = 0; j < N; j++) s += Math.abs(a[4 * (j * N + i0)] - a[4 * (j * N + i1)]); return s / N; };
  assert.ok(roznica(N - 1, 0) < 3 * roznica(10, 11) + 4, `szew ${roznica(N - 1, 0).toFixed(1)} wobec ${roznica(10, 11).toFixed(1)}`);
});

test('sortowanie od tyłu: malejąco po głębi, bez alokacji tablic', () => {
  const klucz = new Float32Array(500), idx = new Uint16Array(500);
  const L = los(3);
  for (let i = 0; i < 500; i++) { klucz[i] = L() * 1000 - 500; idx[i] = i; }
  sortujOdTylu(idx, 500, klucz);
  for (let i = 1; i < 500; i++) assert.ok(klucz[idx[i - 1]] >= klucz[idx[i]]);
});

test('efekty: kłęby od tyłu, smuga bez szpar (wspólna styczna w punkcie), dane skończone, wszystko gaśnie', () => {
  const scena = new THREE.Scene();
  const ef = utworzEfektyDymu({ scena, U, slonce: () => new THREE.Vector3(0.3, 0.2, 0.9) });
  const kam = kamera();
  for (let i = 0; i < 40; i++) ef.kleb(i * 13 - 200, (i * 37) % 300, 50 + i * 5, 0, 0, 10, 10, 40, 3, 0.5, 0.4, 0.4, 0.4);
  const k = ef.slad(2, 10, 2, 0.6, 0.8, 0.8, 0.8);
  for (let i = 0; i <= 12; i++) { ef.punktSladu(k, i * 30, Math.sin(i) * 40, 300 + i * 5, true); ef.klatka(1 / 60, kam); }
  ef.swiatlo(0, 0, 100, 0, 0, 80, 2, 1, 0.5, 0.2, 10, 0);
  ef.kadlubek(0, 0, 100, 0, 0, 1, 6, 0.4, 0.5, 0.5, 0.5);
  ef.klatka(1 / 60, kam);
  const st = ef.stats();
  assert.equal(st.kleby, 40);
  assert.equal(st.segmenty, 12);
  assert.equal(st.poswiaty, 1);
  assert.equal(st.kadlubki, 1);
  const [siatkaS, siatkaK] = ef.siatki;
  const dK = siatkaK.geometry.getAttribute('iKlA').data.array;
  const kier = new THREE.Vector3();
  kam.getWorldDirection(kier);
  for (let q = 1; q < st.kleby; q++) {
    const g0 = dK[16 * (q - 1)] * kier.x + dK[16 * (q - 1) + 1] * kier.y + dK[16 * (q - 1) + 2] * kier.z;
    const g1 = dK[16 * q] * kier.x + dK[16 * q + 1] * kier.y + dK[16 * q + 2] * kier.z;
    assert.ok(g0 >= g1 - 1e-3, 'od tyłu');
  }
  const dS = siatkaS.geometry.getAttribute('iSdA').data.array;
  for (let i = 0; i < 24 * st.segmenty; i++) assert.ok(Number.isFinite(dS[i]));
  for (let q = 1; q < st.segmenty; q++) {
    // koniec B odcinka q − 1 = początek A odcinka q; styczna w B (q − 1) = styczna w A (q)
    for (let c = 0; c < 4; c++) assert.ok(Math.abs(dS[24 * (q - 1) + 4 + c] - dS[24 * q + c]) < 1e-4, 'wspólny punkt i szerokość');
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(dS[24 * (q - 1) + 12 + c] - dS[24 * q + 8 + c]) < 1e-4, 'wspólna styczna');
  }
  ef.koniecSladu(k);
  for (let i = 0; i < 60 * 6; i++) ef.klatka(1 / 60, kam);
  const st2 = ef.stats();
  assert.equal(st2.kleby, 0);
  assert.equal(st2.segmenty, 0);
  assert.equal(st2.slady, 0);
  assert.equal(st2.poswiaty, 0);
});

test('WGSL efektów i obrazu bomb buduje się w Node (kłęby, smugi, poświaty, kadłubki, kula ognia, kula plazmy, ślad)', () => {
  const scena = new THREE.Scene();
  const ef = utworzEfektyDymu({ scena, U });
  const ob = utworzObrazBomb({ scena, efekty: ef, U });
  const r = rendererNode(), kam = kamera();
  const jeden = [...ef.siatki, ...ob.siatki.filter((m, i, a) => a.findIndex((x) => x.material === m.material) === i)];
  assert.equal(jeden.length, 7);
  for (const m of jeden) {
    if (m.geometry.isInstancedBufferGeometry) m.geometry.instanceCount = 2;
    const b = wgsl(r, scena, kam, m);
    for (const kod of [b.vertexShader, b.fragmentShader]) assert.ok(!/NaN/.test(kod), `${m.name}: NaN w kodzie`);
  }
  // jeden graf na rodzaj: wszystkie kule ognia, kule plazmy i ślady dzielą materiał
  assert.equal(new Set(ob.siatki.map((m) => m.material)).size, 3);
  // światło wybuchu w scenie od startu, zgaszone
  assert.ok(scena.children.includes(ob.swiatlo) && ob.swiatlo.intensity === 0 && !ob.swiatlo.castShadow);
});

test('post: źródło fali na gruncie — środek z rzutu kamery, promień w px bufora, pion × cos pochylenia; nieużyte wyzerowane', () => {
  const scena = new THREE.Scene();
  const ef = utworzEfektyDymu({ scena, U });
  const ob = utworzObrazBomb({ scena, efekty: ef, U });
  const kam = kamera();
  const renderer = { getDrawingBufferSize: (v) => v.set(1600, 900) };
  const P = ob.post;
  P.poczatek(renderer);
  P.fala(0, 0, 0, 400, 50, 12, 0, true, kam);
  P.koniec();
  const A = P.uFA[0].value, B = P.uFB[0].value;
  assert.ok(Math.abs(A.x - 800) < 1 && Math.abs(A.y - 450) < 1, `środek ${A.x}, ${A.y}`);
  assert.ok(Math.abs(A.z - 400) < 1e-6, 'px na m = 1 (kadr 1600 m na 1600 px)');
  const kier = new THREE.Vector3(); kam.getWorldDirection(kier);
  assert.ok(Math.abs(B.y - Math.abs(kier.z)) < 1e-6, 'skala pionu = cos pochylenia');
  assert.equal(P.uFB[1].value.x, 0, 'nieużyte źródło bez siły');
});

// ─────────────────────────────────────────────────────────── przewroty bez solvera na atrapie miasta

test('przewroty bez solvera: przejęcie chowa instancję miasta, rekord w tym samym miejscu (θ = 0), wieża pada, odbudowa czyści', () => {
  const geo = new THREE.BoxGeometry(40, 40, 200);
  geo.translate(0, 0, 100);
  const material = new THREE.MeshStandardNodeMaterial();
  const ukryte = new Set();
  const miasto = {
    uklad: { pozycje: [{ x: 500, y: 100, obrot: 0.3, ziarno: 0.4, k: 1 }] },
    modele: new Map([['ccg-wieza-x', { geo, material }]]),
    ukryj: (i, v) => { if (v) ukryte.add(i); else ukryte.delete(i); },
  };
  const b = { id: 0, i: 0, plik: 'ccg-wieza-x', x: 500, y: 100, obrot: 0.3, r: 30, h: 200, stan: 'zgaszony' };
  const zn = { katalog: [b], szablony: new Map(), ZNISZCZENIA: { pula: { maxKolumn: 90 } } };
  const scena = new THREE.Scene();
  const dal = utworzPrzewrotyDalekie({ scena, miasto, zn, pliki: ['ccg-wieza-x'] });
  let uderzenia = 0;
  dal.naUderzenie = (bb, x, y, z, fx, fy, dl) => { uderzenia++; assert.ok(Number.isFinite(x + y + z + fx + fy + dl)); };
  assert.ok(dal.dodaj(b, 1, 0, 0.7, BOMBY.atom));
  assert.ok(ukryte.has(0), 'instancja miasta schowana');
  const m = dal.siatki[0];
  const d = m.geometry.getAttribute('iPrA').data.array;
  assert.equal(m.geometry.instanceCount, 1);
  assert.deepEqual([d[0], d[1]], [500, 100]);
  assert.ok(Math.abs(d[2] - Math.cos(0.3)) < 1e-6 && Math.abs(d[3] - Math.sin(0.3)) < 1e-6);
  assert.equal(d[7], 1, 'bez szablonu: tryb całości');
  assert.equal(d[15], 0, 'w chwili przejęcia θ = 0 (obraz bez zmiany)');
  for (let k = 0; k < 60 * 4; k++) dal.klatka(1 / 60);
  assert.ok(d[15] > 1.4, `leży (θ ${d[15].toFixed(2)})`);
  assert.equal(uderzenia, 1);
  assert.equal(d[14], 1, 'zgnieciona');
  assert.equal(d[5], 2, 'spalona po zgnieceniu');
  // kierunek upadku w układzie modelu: fala z +X świata, budynek obrócony o 0,3
  assert.ok(Math.abs(d[12] - Math.cos(-0.3)) < 1e-6 && Math.abs(d[13] - Math.sin(-0.3)) < 1e-6);
  dal.odbuduj();
  assert.equal(m.geometry.instanceCount, 0);
  // WGSL siatki przewrotów (klon materiału bazowego z własną pozycją) buduje się
  m.geometry.instanceCount = 2;
  const b2 = wgsl(rendererNode(), scena, kamera(), m);
  assert.ok(/przewrotyKolumny/.test(b2.vertexShader), 'kolumny szablonu w wierzchołku');
});

// ─────────────────────────────────────────────────────────── pełny przebieg bomb na atrapie zniszczeń

test('bomby: pełny przebieg atomu i plazmy (40 s) na atrapie zniszczeń — fala przechodzi, kolejka pobudek pustoszeje, dane skończone', async () => {
  const { utworzBomby } = await import('../dema/miasto-lot/bomby.js');
  const geo = new THREE.BoxGeometry(40, 40, 160);
  geo.translate(0, 0, 80);
  const material = new THREE.MeshStandardNodeMaterial();
  const N = 400;
  const pozycje = [], katalog = [];
  for (let i = 0; i < N; i++) {
    const x = (i % 20) * 150 - 1425, y = Math.floor(i / 20) * 150 - 1425;
    pozycje.push({ x, y, obrot: (i % 7) * 0.3, ziarno: (i * 0.618) % 1, k: 1 });
    katalog.push({ id: i, i, plik: 'lz-x', x, y, obrot: (i % 7) * 0.3, r: 35, h: 160, stan: 'spi' });
  }
  const miasto = { uklad: { pozycje }, modele: new Map([['lz-x', { geo, material }]]), ukryj() {} };
  const liczniki = { pierscienie: 0, kolejka: 0, kula: 0, czeka: 0 };
  // atrapa `zniszczenia.falaWybuchu / falaBudynku / kulaWybuchu`: pierścień, budżet węzłów, solver z wybranych
  const zn = {
    katalog, szablony: new Map([['lz-x', { w: { n: 4000 } }]]), ZNISZCZENIA: { pojemnosc: 262144, pula: { maxKolumn: 90 } },
    stats: () => ({ wezly: 0 }),
    falaWybuchu(a, out) {
      for (const k of ['para', 'solver', 'dalekie', 'wyciecie']) out[k].length = 0;
      if (out.kolejka) out.kolejka.length = 0;
      out.czeka = 0;
      liczniki.pierscienie++;
      let budzet = a.maxWezly ?? Infinity;
      // jak `falaKandydat`: odłożone wyparowanie (`paraStan` 2 — bez znacznika fali), wyparowanie, solver w budżecie, reszta
      const kandydat = (b, d) => {
        const para = a.paraStan ? a.paraStan(b, d) : d < a.rPara ? 1 : 0;
        if (para === 2) { out.czeka++; liczniki.czeka++; return; }
        b.fala = a.id;
        if (para === 1) { b.stan = 'zgaszony'; out.para.push(b); return; }
        if (a.doSolvera(b)) {
          if (4000 > budzet && out.kolejka) { out.kolejka.push(b); return; }
          budzet -= 4000; b.stan = 'zyje'; out.solver.push(b);
        } else { b.stan = 'zgaszony'; out.dalekie.push(b); }
      };
      for (const b of katalog) {
        if (b.fala === a.id || b.stan !== 'spi') continue;
        const d = Math.hypot(b.x - a.x, b.y - a.y), dF = Math.max(0, d - 0.5 * b.r);
        if (dF < a.rOd) { if (a.paraStan && a.rCzeka > 0 && d <= a.rCzeka + b.r) kandydat(b, d); continue; }
        if (dF >= a.rDo) continue;
        kandydat(b, d);
      }
      return out;
    },
    falaBudynku(b, a, out) { liczniki.kolejka++; if (b.stan === 'spi') { b.stan = 'zyje'; out.solver.push(b); } return out; },
    kulaWybuchu() { liczniki.kula++; },
  };
  const scena = new THREE.Scene();
  const efekty = utworzEfektyDymu({ scena, U });
  const obraz = utworzObrazBomb({ scena, efekty, U });
  const dalekie = utworzPrzewrotyDalekie({ scena, miasto, zn, pliki: ['lz-x'] });
  const kratery = { n: 0, dodaj() { this.n++; return true; }, slad() { return true; } };
  const bomby = utworzBomby({ zn, efekty, obraz, dalekie, kratery });
  const kam = kamera();
  const renderer = { getDrawingBufferSize: (v) => v.set(1600, 900) };
  for (const rodzaj of ['atom', 'plazma']) {
    for (const b of katalog) { b.stan = 'spi'; b.fala = undefined; }
    const okret = { x: 0, y: -1400, z: 720, vx: 0, vy: 200, vz: 0 };
    assert.ok(bomby.zrzuc(rodzaj, [0, 0, 0], okret), `${rodzaj}: zrzut`);
    assert.equal(bomby.zrzuc(rodzaj, [0, 0, 0], okret), null, `${rodzaj}: przeładowanie`);
    let maxKleby = 0, swiatloMaks = 0, wybuchl = false;
    for (let k = 0; k < 60 * 30; k++) {
      bomby.klatka(1 / 60, kam, renderer);
      dalekie.klatka(1 / 60);
      efekty.klatka(1 / 60, kam);
      const st = bomby.stats();
      if (st.fazy.some((f) => f.includes(':wybuch:'))) wybuchl = true;
      maxKleby = Math.max(maxKleby, efekty.stats().kleby);
      swiatloMaks = Math.max(swiatloMaks, obraz.swiatlo.intensity);
      for (const u of [...obraz.post.uFA, ...obraz.post.uFB]) assert.ok([u.value.x, u.value.y, u.value.z, u.value.w].every(Number.isFinite), `${rodzaj}: post skończony`);
      assert.ok([obraz.post.uBlysk.value.x, obraz.post.uBlysk.value.w].every(Number.isFinite));
    }
    const st = bomby.stats();
    assert.ok(wybuchl, `${rodzaj}: wybuchła`);
    assert.equal(st.aktywne, 0, `${rodzaj}: bomba skończona (kolejka pusta)`);
    assert.ok(swiatloMaks > 0 && obraz.swiatlo.intensity === 0, `${rodzaj}: światło wybuchu zapalone i zgaszone`);
    assert.ok(maxKleby > 50 && maxKleby <= 4096, `${rodzaj}: kłęby ${maxKleby}`);
    if (rodzaj === 'atom') {
      // cztery budynki najbliżej epicentrum (rzut do 127 m, 160 m wysokości) kula ognia zakrywa całe — wyparowują,
      // a fala dochodzi do nich wcześniej, niż kula urośnie (czekają)
      assert.equal(st.para, 4, 'atom: wyparowane pod kulą');
      assert.ok(liczniki.czeka > 0, 'atom: budynki pod kulą czekały na kulę');
      assert.equal(katalog.filter((b) => Math.hypot(b.x, b.y) < 110 && b.stan !== 'zgaszony').length, 0);
    }
    const ruszone = katalog.filter((b) => b.stan !== 'spi').length;
    const zasieg = katalog.filter((b) => Math.hypot(b.x, b.y) - 17.5 < (rodzaj === 'atom' ? 1450 : 950)).length;
    assert.ok(ruszone >= zasieg * 0.95, `${rodzaj}: fala ruszyła ${ruszone} z ${zasieg} budynków w zasięgu`);
  }
  assert.ok(liczniki.kula > 3, 'plazma tnie kulą, gdy rośnie');
  assert.ok(kratery.n >= 2, 'krater w epicentrum każdej bomby');
  assert.ok(dalekie.stats().przejete > 0, 'przewroty bez solvera');
});
