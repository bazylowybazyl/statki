import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { PartiePlyt, ZasobyPlyt } from '../src/3d/okretySzkielet/partia.js';
import { BelkiBryly } from '../src/3d/okretySzkielet/belki3D.js';
import { wartosciDrgan } from '../src/3d/okretySzkielet/drganiaTSL.js';
import { POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';

test('jedna geometria, odrębne kule kadłubów, kamery gry i cienia oraz lot poza kadrem okrętu', () => {
  const z = new ZasobyPlyt({ obiekty: 8, wektoryPbr: 16 });
  const d = { klucz: 'test', M: { n: 2, rozmiar: [8, 4], srodek: [0, 0, 0, 0, 0, 0] } };
  z.geometrie.set(d.klucz, { geo: new THREE.BufferGeometry(), pbr: { baza: 0 } });
  const a = new PartiePlyt(z, d, wartosciDrgan()), b = new PartiePlyt(z, d, wartosciDrgan());
  const rama = { R: [1,0,0,0,1,0,0,0,1], pos: [1000, 0, -100], sh: [0,0,0] };
  const gra = new THREE.PerspectiveCamera(60, 1, 1, 500);
  const cien = new THREE.OrthographicCamera(-1200, 1200, 200, -200, 1, 500);
  const widac = (kamera, partie) => new THREE.Frustum().setFromProjectionMatrix(kamera.projectionMatrix).intersectsObject(partie.siatki[0]);
  for (const p of [a, b]) {
    p.ustawRame(rama);
    p.grupa.updateMatrixWorld(true);
    p.wyslij(0, 2);
    p.ustawKule([], 0);
    assert.ok(p.siatki[0].frustumCulled && !widac(gra, p));
    assert.ok(widac(cien, p), 'kadłub poza ekranem nadal rzuca cień');
  }
  assert.equal(a.siatki[0].geometry, b.siatki[0].geometry);
  a.lot.set([10, 0, 0, 1, -100, 0, 0, 1]);
  a.lot[19] = 8;
  a.ustawLot(111, 100, rama, [990, 0, -100]);
  a.ustawKule([0], 0);
  assert.ok(widac(gra, a), 'po 10 s odłamek wciąż jest na ekranie');
  assert.ok(!widac(gra, b), 'inny egzemplarz pozostaje poza kadrem');
  a.ustawLot(111.2, 100, rama, [970, 0, -100]);
  a.ustawKule([0], 0);
  assert.ok(a.siatki[0].boundingSphere.radius >= 1040, 'lot w oknie i zmiana położenia ramy');
  a.lot[7] = 2;
  a.wyslijLot([0], 1, false);
  a.ustawKule([0], 0);
  assert.ok(!widac(gra, a), 'rozbity odłamek nie powiększa kuli');
  b.poza[POZA_FLOAT + 3] = -1000;
  b.wyslij(1, 2, [0, 1]);
  b.ustawKule([], 0);
  assert.ok(widac(gra, b), 'odcięta część z płytą widoczna w kadrze');
  a.zwolnij(); b.zwolnij();
});

test('rozdzielone zakresy pozy w puli GPU zostają do wysyłki także po pominięciu klatki', () => {
  const n = 400, z = new ZasobyPlyt({ obiekty: 2 * n, wektoryPbr: 16 });
  const d = { klucz: 'test', M: { n, rozmiar: new Float32Array(n).fill(1), srodek: new Float32Array(3 * n) } };
  z.geometrie.set(d.klucz, { geo: new THREE.BufferGeometry(), pbr: { baza: 0 } });
  const a = new PartiePlyt(z, d, wartosciDrgan()), b = new PartiePlyt(z, d, wartosciDrgan());
  const zmiany = new Uint8Array(n);
  zmiany[1] = zmiany[3] = zmiany[n - 1] = 1;
  assert.equal(b.wyslij(1, n, zmiany), 4);
  z.koniecKlatki();
  a.wyslij(5, 6);
  z.koniecKlatki();
  const zakresy = z.atrPoz.updateRanges.map(({ start, count }) => [start / POZA_FLOAT, count / POZA_FLOAT]);
  assert.deepEqual(zakresy, [[5, 1], [n + 1, 3], [2 * n - 1, 1]]);
  a.zwolnij(); b.zwolnij();
});

test('kula belek podąża za węzłami odciętej sekcji i pomija zniszczone', () => {
  const sz = { n: 2, pos: [0, 0, 0, 10, 0, 0], a: [0], b: [1], klasa: [1], przekroj: [4] };
  const b = new BelkiBryly(sz, new THREE.MeshBasicMaterial());
  b.ustawWezly([0, 0, 0, 300, 400, 0]);
  assert.ok(b.siatka.frustumCulled);
  assert.ok(b.geo.boundingSphere.radius > 500);
  b.ustawWezly([10, 0, 0, NaN, NaN, NaN]);
  assert.ok(b.geo.boundingSphere.radius < 20);
});
