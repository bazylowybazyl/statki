import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { KadrZlomu } from '../src/3d/okretySzkielet/zlom.js';
import { ZasobyPlyt, PartiePlyt } from '../src/3d/okretySzkielet/partia.js';
import { wartosciDrgan } from '../src/3d/okretySzkielet/drganiaTSL.js';
import { LOT_FLOAT, POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';

function proba() {
  const z = new ZasobyPlyt({ obiekty: 8, wektoryPbr: 16, nowyWyglad: true });
  const n = 3, pos = [], nor = [], idx = [], obj = [];
  for (let o = 0; o < n; o++) {
    const g = new THREE.BoxGeometry(8, 6, 1, 4, 3, 1);
    const v = pos.length / 3;
    for (const i of g.index.array) idx.push(i + v);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    while (obj.length < pos.length / 3) obj.push(o);
  }
  const b = () => new Uint8Array(4 * obj.length);
  const model = { klucz: 'test', M: { n, rozmiar: [10, 10, 10], srodek: new Float32Array(9) },
    glb: { partie: [{ material: { name: 'stal' }, pos, nor, col: b(), skinA: b(), skinB: b(), obj, idx }] } };
  const utworz = () => new PartiePlyt(z, model, wartosciDrgan(), null, { faza: false, naprawa: false });
  const P = utworz(), s = P.zlom.siatka, h = P.siatki[0];
  const kamera = new THREE.PerspectiveCamera(60, 1, 1, 50000);
  const kadr = new KadrZlomu(), poczatek = new THREE.Vector3(6e7, -7e7, 0), kotwica = [0, 0, 0];
  kamera.position.copy(poczatek);
  const rama = { R: [0,-1,0,1,0,0,0,0,1], pos: [4000, 0, -100], sh: [0,0,0] };
  P.ustawRame(rama);
  const grupa = new THREE.Group();
  grupa.position.copy(poczatek); grupa.add(P.grupa); grupa.updateMatrixWorld(true);
  const wolne = [0, 1];
  function lot(o, x, z, vx = 0) {
    P.lot.set([x, 0, z, 0, vx, 0, 0, 1, 1,0,0,0, 0,0,0,0, 0,0,0,10], o * LOT_FLOAT);
    P.wyslijLot([o], 1, false);
  }
  function klatka(t = 0, slonce = null, tryb = 0) {
    kamera.updateMatrixWorld();
    kadr.ustaw(kamera, 1000, slonce, tryb, 30);
    P.ustawLot(t, 0, rama, kotwica);
    P.ustawKule(wolne, 0);
    P.zlom.aktualizuj(kadr, wolne, poczatek, kotwica);
  }
  lot(0, 0, -100); lot(1, 8000, -100);
  P.wyslij(0, n);
  return { P, s, h, kadr, poczatek, kamera, klatka, lot, wolne, utworz, kotwica };
}

test('sam złom w kadrze po 90 s, wspólne wierzchołki i osobny indeks, brak zmian w stanie płyt', () => {
  const { P, s, h, kadr, klatka, wolne } = proba();
  const kopia = P.lot.slice();
  klatka(90);
  assert.equal(P.siatki.length, 2);
  assert.equal(s.geometry.attributes.position, h.geometry.attributes.position);
  assert.notEqual(s.geometry.index, h.geometry.index);
  assert.equal(s.material, h.material);
  assert.ok(h.userData.bezOdlamkow && !s.userData.bezOdlamkow);
  assert.ok(!kadr.gra.intersectsObject(h));
  assert.ok(s.visible && kadr.gra.intersectsObject(s));
  assert.equal(s.geometry.drawRange.count, P.G.zlom.pelny.triStart[1]);
  const wersja = s.geometry.index.version;
  klatka(90); klatka(90.5);
  assert.equal(s.geometry.index.version, wersja);
  assert.deepEqual(P.lot, kopia);
  assert.deepEqual(wolne, [0, 1]);
  P.ustawWyglad(false);
  assert.equal(s.material, P.mDawny);
});

test('lot między sektorami, zmiana trajektorii i rozbicie w obrębie jednego okna', () => {
  const { P, s, lot, klatka } = proba();
  lot(0, -2000, -100, 10000);
  klatka();
  assert.ok(s.visible, 'sfera obejmuje wlot w kadr w tym samym oknie');
  const wersja = s.geometry.index.version;
  klatka(0.2);
  assert.ok(s.visible, 'szybki odłamek wleciał w kadr');
  assert.equal(s.geometry.index.version, wersja, 'ruch nie wymaga ponownego wysłania indeksu');
  lot(0, 1500, -100);
  klatka(0.2);
  assert.ok(!s.visible);
  lot(1, 0, -100);
  klatka(0.2);
  assert.ok(s.visible);
  P.lot[LOT_FLOAT + 7] = 2;
  P.wyslijLot([1], 1, false);
  klatka(0.2);
  assert.ok(!s.visible);
});

test('oderwanie skrajnej płyty zmniejsza kulę nawet przy migawce samego lotu', () => {
  const { P, h, kadr, lot, klatka, wolne } = proba();
  P.poza[2 * POZA_FLOAT + 3] = 5000;
  P.wyslij(2, 3);
  klatka();
  assert.ok(kadr.gra.intersectsObject(h));
  wolne.push(2);
  lot(2, 0, -100);
  klatka(0.1);
  assert.ok(!kadr.gra.intersectsObject(h));
  assert.equal(P.zlom.ile, 2);
  assert.equal(P.zlom.sektory.od, 0, 'zmiana pojedynczej płyty nie przebudowuje sektorów');
});

test('zmiana kamery na pauzie przywraca pełny detal, mimo że okręt jest daleko', () => {
  const { s, kamera, klatka } = proba();
  klatka();
  const pelny = s.geometry.drawRange.count;
  kamera.position.z = 1000; klatka();
  assert.ok(s.visible && s.geometry.drawRange.count < pelny && s.geometry.drawRange.count > 0);
  kamera.position.z = 10000; klatka();
  assert.ok(!s.visible);
  kamera.position.z = 0; klatka();
  assert.ok(s.visible && s.geometry.drawRange.count === pelny);
});

test('odłamek poza ekranem nadal może rzucać cień, a tryb cienia działa osobno', () => {
  const { s, kadr, poczatek, klatka, lot } = proba();
  const slonce = new THREE.DirectionalLight();
  slonce.position.copy(poczatek); slonce.position.x += 1000;
  slonce.target.position.copy(slonce.position); slonce.target.position.z -= 100;
  slonce.castShadow = true;
  slonce.updateMatrixWorld(); slonce.target.updateMatrixWorld();
  lot(0, 1000, -100);
  klatka(0, slonce);
  assert.ok(s.visible && s.castShadow && kadr.cien.intersectsObject(s));
  assert.ok(!kadr.gra.intersectsObject(s));
  klatka(0, slonce, 1);
  assert.ok(!s.visible);
  lot(0, 0, -100);
  klatka(0, slonce, 2);
  assert.ok(s.visible && !s.castShadow);
});

test('wymiana okrętu oddaje indeks do puli bez usuwania danych wspólnego modelu', () => {
  const { P, s, utworz, klatka } = proba();
  klatka();
  const b = utworz();
  assert.notEqual(b.zlom.siatka.geometry.index, s.geometry.index);
  P.zwolnij();
  const c = utworz();
  assert.equal(c.zlom.siatka.geometry.index, s.geometry.index);
  assert.equal(c.zlom.siatka.geometry.drawRange.count, 0);
  assert.ok(!c.zlom.siatka.visible);
  assert.equal(P.G.odlamki.size, 2);
  b.zwolnij(); c.zwolnij();
});

test('zmiana kotwicy, cofnięcie czasu i nowa geometria z workera zachowują widoczną płytę', () => {
  const { P, s, h, kadr, klatka, lot, kotwica } = proba();
  klatka(91);
  const stara = s.geometry, a = h.geometry.attributes;
  const dane = { pos: a.position.array.slice(), nor: a.normal.array.slice(), col: a.color.array.slice(),
    skA: a.skinA.array.slice(), skB: a.skinB.array.slice(), obj: a.obj.array.slice(), idx: h.geometry.index.array.slice() };
  P.G.faza = {};
  P.z._podmienGeometrie(P.G, dane, {});
  klatka(91);
  assert.notEqual(s.geometry, stara);
  assert.equal(s.geometry.attributes.position, h.geometry.attributes.position);
  assert.ok(s.visible && s.geometry.drawRange.count > 0);
  kotwica[0] = 90000;
  lot(0, -90000, -100);
  klatka(2);
  assert.ok(kadr.gra.intersectsObject(s));
  assert.ok(!kadr.gra.intersectsObject(h));
});
