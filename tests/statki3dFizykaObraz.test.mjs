// Generator statków 3D — OBRAZ fizyki okrętu (etap 2): przypięcie części do komórek z powieleniem wierzchołków
// (przypnijCzesc), poza wraku względem okrętu, celowanie promieniem (MapaWysokosci, trafPromien), stan komórek w obrazie
// (OkretObraz.ustawStan: bufor shadera, kopie siatek wraków, macierze), maska stanu w etapie wierzchołków WGSL
// (pozycja × maska, także w passie cienia). Testy w Node, bez GPU i bez czasu ściany.
// node --test tests/statki3dFizykaObraz.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';

import { MATERIALY, WARSTWY } from '../dema/statki-3d/gen/kontrakt.js';
import { utworzMaterialy, KOMOREK_MAX } from '../dema/statki-3d/obraz/materialy.js';
import { OkretObraz, WRAKI_MAX } from '../dema/statki-3d/obraz/okret.js';
import { indeksNajblizszych, kotwicaPunktu } from '../dema/statki-3d/fizyka/siatka.js';
import { utworzCialoOkretu } from '../dema/statki-3d/fizyka/cialo.js';
import { przypnijCzesc, komorkiTrojkatow } from '../dema/statki-3d/fizyka/przypiecie.js';
import { MapaWysokosci, pozaWzgledna, trafPromien } from '../dema/statki-3d/fizyka/obrazStanu.js';

const blisko = (a, b, eps, co = '') => assert.ok(Math.abs(a - b) <= eps, `${co} oczekiwane ${b} ± ${eps}, jest ${a}`);

/** Płyta z siatką kwadratów `krok` j. nad prostokątem (x0..x1, y0..y1) na wysokości z — wierzchołki wspólne. */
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

test('przypnijCzesc: trójkąt = jedna komórka (pod środkiem), wierzchołki powielone tylko na granicach, atrybuty bez zmian', () => {
  const c = utworzCialoOkretu();
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon);
  // płyta przez kilka komórek, krok 6 j. (nie dzieli 15 — trójkąty nad granicami)
  const cz = plyta(-60, 60, -42, 42, 30, 6);
  const r = przypnijCzesc(cz, s, ind);
  const nT = cz.idx.length / 3;
  assert.equal(r.idx.length, cz.idx.length);
  assert.ok(r.powielone > 0, 'płyta nad granicami komórek ma wierzchołki powielone');
  assert.equal(r.pos.length / 3, cz.pos.length / 3 + r.powielone);
  const { komorka: kt } = komorkiTrojkatow(cz.pos, cz.idx, s, ind);
  for (let t = 0; t < nT; t++) {
    for (let j = 0; j < 3; j++) {
      const v = r.idx[t * 3 + j], v0 = cz.idx[t * 3 + j];
      assert.equal(r.komorka[v], kt[t], `trójkąt ${t}: wierzchołek z komórką trójkąta`);
      for (let q = 0; q < 3; q++) assert.equal(r.pos[v * 3 + q], cz.pos[v0 * 3 + q]);
      for (let q = 0; q < 4; q++) assert.equal(r.dane[v * 4 + q], cz.dane[v0 * 4 + q]);
    }
  }
  // trójkąty jednej komórki dalej dzielą wierzchołki: wierzchołków wyjścia = par (wierzchołek wejścia, komórka trójkąta)
  const pary = new Set();
  for (let t = 0; t < nT; t++) for (let j = 0; j < 3; j++) pary.add(`${cz.idx[t * 3 + j]}:${kt[t]}`);
  assert.equal(r.pos.length / 3, pary.size, 'powielenie tylko tam, gdzie wierzchołek dzielą trójkąty różnych komórek');
  // komórka poza szablonem → najbliższa komórka szablonu
  const daleko = plyta(400, 412, 0, 12, 0, 6);
  const rd = przypnijCzesc(daleko, s, ind);
  for (const k of rd.komorka) { assert.ok(k >= 0); assert.equal(c.szablon[k], 1); }
});

test('pozaWzgledna: okręt = tożsamość, wrak w ramie okrętu zgodny z naSwiat obu ciał', () => {
  const c = utworzCialoOkretu({ x: 40, y: -25, kat: 0.6 });
  c.tnij(...c.naSwiat(0, 150, -300), ...c.naSwiat(0, 150, 300));
  for (let i = 0; i < 90; i++) c.krok();
  const st = c.stan();
  assert.ok(st.liczbaCial >= 2 && st.ciala[1].zywe > 0, 'rzaz odcina dziób');
  const p = { c: 0, s: 0, tx: 0, ty: 0 };
  assert.ok(pozaWzgledna(st, 0, p));
  blisko(p.c, 1, 1e-12); blisko(p.s, 0, 1e-12); blisko(p.tx, 0, 1e-9); blisko(p.ty, 0, 1e-9);
  assert.ok(pozaWzgledna(st, 1, p));
  // punkt okrętu q wraku: świat przez wrak = świat przez okręt z punktem w ramie okrętu
  for (const [qx, qy] of [[250, 30], [300, -90], [180, 150]]) {
    const w = c.naSwiat(1, qx, qy, [0, 0]);
    const rx = p.c * qx - p.s * qy + p.tx, ry = p.s * qx + p.c * qy + p.ty;
    const w2 = c.naSwiat(0, rx, ry, [0, 0]);
    blisko(w2[0], w[0], 1e-6, 'X'); blisko(w2[1], w[1], 1e-6, 'Y');
  }
  assert.equal(pozaWzgledna(st, st.liczbaCial, p), false, 'ciała poza listą nie ma');
});

test('trafPromien: promień z góry trafia komórkę pod sobą; przez martwą komórkę leci dalej; wrak w swojej pozie', () => {
  const c = utworzCialoOkretu();
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon);
  const cz = plyta(-285, 305, -180, 180, 30, 5);
  const mapa = new MapaWysokosci({ min: [-300, -200, 0], max: [320, 200, 40] }, 4).dodaj(cz.pos, cz.idx);
  const out = { k: -1, x: 0, y: 0, z: 0 };
  let st = c.stan();
  assert.ok(trafPromien([0, 10, 500], [0, 0, -1], mapa, st, s, ind, out));
  assert.equal(out.k, 0); blisko(out.x, 0, 1e-6); blisko(out.y, 10, 1e-6); blisko(out.z, 30, 1.01);
  // promień ukośny (kamera pochylona): trafienie na płycie, w linii promienia
  const d = [0, Math.sin(1), -Math.cos(1)];
  assert.ok(trafPromien([0, -470 * Math.tan(1), 500], d, mapa, st, s, ind, out));
  blisko(out.z, 30, 1.01); blisko(out.y, 0, 2);
  // krater: komórka pod punktem martwa → promień z góry chybia (pod płytą nic nie ma)
  c.traf(0, 0, 'yamato', { sonda: 12 });
  st = c.stan();
  const kom = kotwicaPunktu(s, ind, 0, 0);
  assert.equal(st.cialo[kom], -1, 'komórka pod kraterem martwa');
  assert.equal(trafPromien([0, 0, 500], [0, 0, -1], mapa, st, s, ind, out), false, 'przez dziurę promień przechodzi');
  // wrak po rzazie: promień w punkt wraku w ramie obrazu trafia ciało 1 w jego układzie okrętu
  c.tnij(150, -300, 150, 300);
  for (let i = 0; i < 60; i++) c.krok();
  st = c.stan();
  const p = { c: 1, s: 0, tx: 0, ty: 0 };
  assert.ok(pozaWzgledna(st, 1, p));
  const qx = 260, qy = 20;
  assert.equal(st.cialo[kotwicaPunktu(s, ind, qx, qy)], 1, 'punkt dziobu należy do wraku');
  const X = p.c * qx - p.s * qy + p.tx, Y = p.s * qx + p.c * qy + p.ty;
  assert.ok(trafPromien([X, Y, 500], [0, 0, -1], mapa, st, s, ind, out));
  assert.equal(out.k, 1);
  blisko(out.x, qx, 1e-3); blisko(out.y, qy, 1e-3);
});

test('OkretObraz.ustawStan: kody komórek do bufora shadera, kopie siatek wraków z pozą, bez przypięcia — nic się nie zmienia', () => {
  const materialy = utworzMaterialy(MATERIALY);
  const c = utworzCialoOkretu();
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  const cz = plyta(-285, 305, -180, 180, 30, 5);
  const r = przypnijCzesc(cz, s, ind);
  const bez = plyta(-50, 50, -50, 50, 0, 10);
  bez.warstwa = 'systemy'; bez.material = 'stal';
  okret.zbuduj({ bounds: { min: [-300, -200, -10], max: [320, 200, 40] }, czesci: [{ ...cz, ...r, warstwa: 'pancerz', material: 'pancerz' }, bez] });
  const sp = okret.siatki.find((m) => m.name.startsWith('pancerz/')), sb = okret.siatki.find((m) => m.name.startsWith('systemy/'));
  assert.ok(sp.userData.komorki && !sb.userData.komorki, 'tylko siatka z przypięciem zna swoje komórki');
  assert.equal(okret.kopie.length, WRAKI_MAX, 'kopie tylko dla siatki z przypięciem');
  assert.ok(okret.kopie.every((k) => !k.visible && k.geometry.attributes.position === sp.geometry.attributes.position && k.geometry.index === sp.geometry.index && k.material === sp.material && k.userData.s3dCialo >= 1), 'kopie: własna geometria na wspólnych atrybutach i indeksie');
  assert.equal(okret.odlamki.length, 1, 'jedna kopia odłamków na siatkę z przypięciem');
  assert.equal(sb.geometry.attributes.aKomorka.getX(0), -1);
  assert.equal(okret.statystyki().wierzcholkiPrzypiete, r.pos.length / 3);

  const sk = materialy.stanKomorek;
  assert.equal(sk.tablica.length, KOMOREK_MAX * 16, 'cztery wiersze vec4 na komórkę');
  let st = c.stan();
  const w0 = sk.atrybut.version;
  assert.equal(okret.ustawStan(st), true, 'pierwszy stan — zmiana');
  assert.ok(sk.atrybut.version > w0, 'bufor stanu do wysłania');
  for (let k = 0; k < st.cialo.length; k++) assert.equal(sk.tablica[k * 16], st.cialo[k]);
  const slotyPrzed = Array.from(okret._sloty);
  okret.ustawStan(st);
  assert.deepEqual(Array.from(okret._sloty), slotyPrzed, 'ten sam stan — sloty bez zmian');

  c.tnij(150, -300, 150, 300);
  for (let i = 0; i < 120; i++) c.krok();
  st = c.stan();
  assert.equal(okret.ustawStan(st), true);
  const widoczne = okret.kopie.filter((k) => k.visible);
  assert.equal(widoczne.length, 1, 'jeden wrak → jedna kopia siatki pancerza');
  const kopia = widoczne[0];
  assert.equal(kopia.userData.s3dCialo, 1);
  const p = { c: 1, s: 0, tx: 0, ty: 0 };
  pozaWzgledna(st, 1, p);
  const e = kopia.matrix.elements;
  blisko(e[0], p.c, 1e-12); blisko(e[1], p.s, 1e-12); blisko(e[12], p.tx, 1e-9); blisko(e[13], p.ty, 1e-9);
  // determinant +1 (bez odbicia — ten sam pipeline co siatka okrętu, pułapka 37)
  blisko(kopia.matrix.determinant(), 1, 1e-9);
  // kula i obrys z wrakami nie mniejsze niż bez nich
  const ob = okret.dolozWraki(okret.obrys({ min: [0, 0, 0], max: [0, 0, 0] }), st);
  assert.ok(ob.max[0] >= okret.bounds.max[0] && ob.min[0] <= okret.bounds.min[0]);

  // reset: nowe ciało — bufor przepisany od nowa, kopie schowane
  const c2 = utworzCialoOkretu();
  okret.ustawStan(c2.stan());
  assert.equal(okret.kopie.filter((k) => k.visible).length, 0);
  for (let k = 0; k < st.cialo.length; k++) assert.equal(sk.tablica[k * 16], c2.stan().cialo[k]);
});

// WGSL bez GPU (wzór tests/statki3dMaterialy.test.mjs)
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;

test('materiały: pozycja × maska stanu komórek w etapie wierzchołków (storage tylko do odczytu), uniform ciała z siatki', () => {
  const materialy = utworzMaterialy(MATERIALY);
  for (const r of ['pancerz', 'metal', 'emisja']) {
    const m = materialy.rodzaje[r];
    assert.ok(m.positionNode && m.positionNode.isNode, `${r}: positionNode`);
    const g = new THREE.BufferGeometry();
    const ib = new THREE.InterleavedBuffer(new Float32Array(15 * 3), 15);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    g.setAttribute('aDane', new THREE.InterleavedBufferAttribute(ib, 4, 6));
    g.setAttribute('aDane2', new THREE.InterleavedBufferAttribute(ib, 4, 10));
    g.setAttribute('aKomorka', new THREE.InterleavedBufferAttribute(ib, 1, 14));
    const siatka = new THREE.Mesh(g, m);
    siatka.userData.s3d = materialy.dla(r === 'pancerz' ? 'pancerz' : r === 'metal' ? 'stal' : 'okno').wartosci;
    const b = renderer.backend.createNodeBuilder(siatka, renderer);
    b.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera();
    b.lightsNode = renderer.lighting.getNode(b.scene, b.camera);
    b.context.material = m;
    b.build();
    const v = b.vertexShader;
    assert.ok(/aKomorka/.test(v), `${r}: aKomorka w etapie wierzchołków`);
    assert.ok(/var<storage,\s*read>\s*s3dKomorki/.test(v) || /s3dKomorki/.test(v), `${r}: bufor stanu komórek w wierzchołkach`);
    assert.ok(!/var<storage,\s*read_write>\s*s3dKomorki/.test(v), `${r}: stan tylko do odczytu`);
    assert.ok(!/NaN|undefined|Infinity/.test(v), `${r}: bez NaN / undefined`);
    // uniform ciała siatki z userData (onObjectUpdate): kopia wraku 3, siatka okrętu 0
    const ciala = [];
    for (const n of b.updateNodes) {
      if (!n.isUniformNode || typeof n.value !== 'number') continue;
      n.update({ object: siatka, material: m, scene: b.scene, camera: b.camera, renderer });
      const z0 = n.value;
      siatka.userData.s3dCialo = 3;
      n.update({ object: siatka, material: m, scene: b.scene, camera: b.camera, renderer });
      ciala.push([z0, n.value]);
      delete siatka.userData.s3dCialo;
    }
    assert.ok(ciala.some(([a, c]) => a === 0 && c === 3), `${r}: uniform ciała z userData.s3dCialo (${JSON.stringify(ciala)})`);
  }
});

// ------------------------------------------------------------------------------------------- weryfikacja (etap 3)

/** Sztuczny StanCiala: komórki szablonu po kolei przydzielone ciałom z listy `kody` (kod na komórkę), pozy jednostkowe. */
/** Ten sam obiekt przy każdym wołaniu (jak `cialo.stan()`; nowy obiekt = reset obrazu), wersja rośnie. */
function stanSztuczny(c, kody, liczbaCial) {
  const st = c.stan();
  const cialo = st.cialo;
  let i = 0;
  for (let k = 0; k < cialo.length; k++) cialo[k] = c.szablon[k] ? (i < kody.length ? kody[i++] : -1) : -2;
  st.ciala.length = 0;
  for (let k = 0; k < liczbaCial; k++) st.ciala.push({ nr: k, zywe: 0, wrak: k > 0, c: 1, s: 0, tx: 0, ty: 0, x: 0, y: 0, kat: 0, vx: 0, vy: 0, w: 0 });
  for (const v of cialo) if (v >= 0) st.ciala[v].zywe++;
  st.liczbaCial = liczbaCial;
  st.wersja++;
  return st;
}

test('wraki w slotach kopii: wrak o numerze > WRAKI_MAX ma obraz, gdy żywych wraków jest najwyżej WRAKI_MAX', () => {
  const c = utworzCialoOkretu();
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon);
  const materialy = utworzMaterialy(MATERIALY);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  // płyta nad całym oknem maski (obrys zderzeń z okapem i silnikami) — każda komórka szablonu ma geometrię
  const cz = plyta(-320, 325, -210, 210, 30, 5);
  okret.zbuduj({ bounds: { min: [-320, -210, -10], max: [325, 210, 40] }, czesci: [{ ...cz, ...przypnijCzesc(cz, s, ind), warstwa: 'pancerz', material: 'pancerz' }] });
  assert.ok(okret.kopie.every((k) => k.userData.s3dCialo > 1000), 'kopia bez wraku: ciało, którego nie ma żadna komórka');
  // wraki 1…19 już nie istnieją; żyją 20 i 21 (numery tylko rosną)
  const kody = [];
  for (let i = 0; i < 300; i++) kody.push(0);
  for (let i = 0; i < 20; i++) kody.push(20);
  for (let i = 0; i < 20; i++) kody.push(21);
  okret.ustawStan(stanSztuczny(c, kody, 22));
  const cialaKopii = okret.kopie.filter((k) => k.visible).map((k) => k.userData.s3dCialo).sort((a, b) => a - b);
  assert.deepEqual(cialaKopii, [20, 21], 'wraki 20 i 21 mają kopie');
  assert.equal(okret.statystyki().wrakiBezSlotu, 0);
  // WRAKI_MAX + 1 żywych wraków naraz: jeden bez obrazu (zgłoszony w statystykach)
  const kody2 = [];
  for (let k = 1; k <= WRAKI_MAX + 1; k++) for (let i = 0; i < 5; i++) kody2.push(k + 30);
  okret.ustawStan(stanSztuczny(c, kody2, WRAKI_MAX + 32));
  const zObrazem = new Set(okret.kopie.filter((k) => k.visible).map((k) => k.userData.s3dCialo));
  assert.equal(zObrazem.size, WRAKI_MAX);
  assert.equal(okret.statystyki().wrakiBezSlotu, 1);
  // wrak, który został, trzyma slot; slot zniszczonego wraca do puli
  const slotPrzed = okret.kopie.find((k) => k.visible && k.userData.s3dCialo === 33).userData.slot;
  const kody3 = kody2.map((v) => (v === 31 ? -1 : v));
  okret.ustawStan(stanSztuczny(c, kody3, WRAKI_MAX + 32));
  assert.equal(okret.kopie.find((k) => k.visible && k.userData.s3dCialo === 33).userData.slot, slotPrzed, 'wrak 33 w tym samym slocie');
  assert.equal(okret.statystyki().wrakiBezSlotu, 0, 'wrak bez slotu dostał zwolniony');
});

test('maska brzegu dziury: odrzucenie piksela w wyjściu i w cieniu, siatka komórek w uniformie (wyłączona bez fizyki)', () => {
  const materialy = utworzMaterialy(MATERIALY);
  for (const r of ['pancerz', 'metal', 'emisja']) {
    const m = materialy.rodzaje[r];
    assert.ok(m.maskShadowNode && m.maskShadowNode.isNode, `${r}: maska cienia`);
    assert.ok(m.outputNode && m.outputNode.isNode, `${r}: wyjście z odrzuceniem`);
    assert.equal(m.maskNode, null, `${r}: bez maskNode (odrzucenie po wzorze, nie przed)`);
  }
  assert.equal(typeof materialy.ustawSiatkeKomorek, 'function');
  assert.equal(materialy.ustawSiatkeKomorek(null), false, 'bez fizyki: nx = 0 — nic nie jest odrzucane');
  const c = utworzCialoOkretu();
  const ind = indeksNajblizszych(c.siatka, c.szablon);
  assert.ok(ind.ex * ind.ey <= KOMOREK_MAX, 'tabela najbliższych mieści się w buforze');
  assert.equal(materialy.ustawSiatkeKomorek(c.siatka, ind), true);
  // WGSL: odrzucenie czyta tabelę najbliższych i stan komórek
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  const cz = plyta(-60, 60, -40, 40, 30, 6);
  okret.zbuduj({ bounds: { min: [-300, -200, -10], max: [320, 200, 40] }, czesci: [{ ...cz, ...przypnijCzesc(cz, c.siatka, ind), warstwa: 'pancerz', material: 'pancerz' }] });
  const siatka = okret.siatki[0];
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  const b = renderer.backend.createNodeBuilder(siatka, renderer);
  b.material = siatka.material; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera();
  const swiatla = renderer.lighting.getNode(b.scene, b.camera);
  swiatla.setLights([new THREE.AmbientLight(0xffffff, 1)]);
  b.lightsNode = swiatla;
  b.context.material = siatka.material;
  b.build();
  const f = b.fragmentShader;
  assert.ok(/s3dNajblizsze/.test(f) && /s3dKomorki/.test(f) && /discard/.test(f), 'fragment: tabela najbliższych, stan komórek, odrzucenie');
  assert.ok(!/var<storage,\s*read_write>\s*s3dNajblizsze/.test(f), 'tabela tylko do odczytu');
});

test('sprawdzPrzypiecie: stan po trafieniach i rzazie — maska zgodna z komórkami, pozy wraków = węzły silnika', async () => {
  const { sprawdzPrzypiecie } = await import('../dema/statki-3d/fizyka/sprawdz.js');
  const { komorkaPod } = await import('../dema/statki-3d/fizyka/siatka.js');
  const { HullBodies } = await import('../src/game/hullBodies.js');
  const c = utworzCialoOkretu({ x: 40, y: -20, kat: 0.4 });
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon);
  const materialy = utworzMaterialy(MATERIALY);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  const cz = plyta(-285, 305, -180, 180, 30, 7);
  okret.zbuduj({ bounds: { min: [-300, -200, -10], max: [320, 200, 40] }, czesci: [{ ...cz, ...przypnijCzesc(cz, s, ind), warstwa: 'pancerz', material: 'pancerz' }] });
  const p = (x, y) => c.naSwiat(0, x, y, [0, 0]);
  { const q = p(-100, 150); c.traf(q[0], q[1], 'yamato', { sonda: 12 }); }
  { const a = p(150, -300), b = p(150, 300); c.tnij(a[0], a[1], b[0], b[1]); }
  for (let i = 0; i < 120; i++) c.krok();
  const st = c.stan();
  okret.ustawStan(st);
  for (const k of okret.kopie) k.updateMatrix = () => {};   // macierz kopii pisze ustawStan
  const opis = (m, zrodlo, cialo, macierz) => {
    const arr = m.geometry.attributes.position.data.array;
    return { zrodlo, cialo, widoczna: m.visible, idx: m.geometry.index.array, macierz,
      pos: (v) => [arr[v * 19], arr[v * 19 + 1], arr[v * 19 + 2]], kom: (v) => arr[v * 19 + 14] };
  };
  const siatki = okret.siatki.map((m, i) => opis(m, i, 0, Array.from(m.matrix.elements)));
  for (const k of okret.kopie) siatki.push(opis(k, okret.siatki.indexOf(k.userData.oryginal), k.userData.s3dCialo, Array.from(k.matrix.elements)));
  const ciala = [];
  for (let nr = 0; nr < st.liczbaCial; nr++) {
    const e = c.encja(nr), h = e && e.beamHull;
    if (!h || h.entity !== e || !h.body || h.body.dead) continue;
    ciala.push({ nr, wezly(cb) { const n = h.body.nodeStore; for (let i = 0; i < n.count; i++) if (n.active[i] && n.iz[i] === 0) { const w = HullBodies.nodeWorld(h, i, { x: 0, y: 0 }); cb(n.ix[i], n.iy[i], w.x, -w.y); } } });
  }
  assert.ok(st.liczbaCial >= 2, 'rzaz odciął wrak');
  const r = sprawdzPrzypiecie({ st, siatki, tablica: materialy.stanKomorek.tablica, s, ind, ciala, kotwicaPunktu, komorkaPod });
  assert.equal(r.buforZgodny, true);
  for (const pole of ['rozjechane', 'zlaKomorka', 'widoczneNadMartwa', 'ukryteNadZywa', 'nan']) assert.equal(r[pole], 0, pole);
  assert.ok(r.poza.wezly > 0 && r.poza.maxBlad < 1e-3, `pozy obrazu = węzły silnika (${r.poza.maxBlad})`);
  assert.deepEqual(r.poza.cialaBezObrazu, []);
});
