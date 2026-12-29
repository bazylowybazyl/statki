// Obraz gry z lustra walki i bomb. Duże liczby świata, jedna salwa, przełączanie w pauzie.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { ObrazRakiet } from '../src/gra/walka/smugiRakiet.js';
import { ObrazBomb } from '../src/gra/bomby/obraz.js';
import { ID_BRONI } from '../src/okrety-szkielet/walka/walka.js';
import { RODZAJ } from '../src/okrety-szkielet/walka/bronie.js';

function scena() {
  const X = 6e6, Y = -6e6;
  const cam = { cel: [X, Y, 0], position: { x: X, y: Y, z: 5000 }, przod: [0, 0, -1], prawo: [1, 0, 0], gora: [0, 1, 0] };
  const ctx = {
    u: { X, Y }, okr3d: { grupa: new THREE.Group() }, fiz: { bomby: {} },
    przelaczniki: { styl: 'nowe', ma: id => id === 'efektyRakiet', wartosc() { return this.styl; } }
  };
  return { ctx, cam };
}

function dane(siatka, nazwa) {
  const g = siatka.geometry, b = g.getAttribute(nazwa).data;
  return b.array.slice(0, b.stride * g.instanceCount);
}

test('salwa pod 3: nitki zanikają, dawny wybór nie zmienia smug, płomień stoi na pauzie', () => {
  const { ctx, cam } = scena();
  const W = ctx.fiz.walka = {
    n: 1, serial: [7], bron: [ID_BRONI.indexOf('missile_rack')], rodzaj: [RODZAJ.RAKIETA],
    px: [0], py: [0], pz: [120], vx: [0], vy: [0], vz: [1300], wiek: [1]
  };
  const r = new ObrazRakiet(ctx);
  const [smugi, , ogien, stare, nowe] = r.efekty.siatki;
  for (let i = 0; i <= 10; i++) {
    W.pz[0] += 130;
    r.przedRenderem(i * 0.1, 0, cam);
  }
  const plomien = dane(ogien, 'iPwA'), slad = dane(smugi, 'iSdA');
  assert.equal(plomien[11], 4);
  assert.ok(plomien[6] < plomien[2] && plomien.every(Number.isFinite));
  assert.equal(slad[19], 3);
  assert.ok(slad[11] < slad[slad.length - 13], 'starsze punkty zanikają');
  assert.equal(nowe.geometry.instanceCount, 1);
  assert.equal(stare.geometry.instanceCount, 0);
  r.przedRenderem(1, 0, cam);
  assert.deepEqual(dane(ogien, 'iPwA'), plomien);
  assert.deepEqual(dane(smugi, 'iSdA'), slad);
  ctx.przelaczniki.styl = 'dawne';
  r.przedRenderem(1, 0, cam);
  assert.deepEqual(dane(smugi, 'iSdA'), slad);
  assert.equal(stare.geometry.instanceCount, 0);
  assert.ok(nowe.geometry.instanceCount > 0);
  W.n = 0;
  for (let i = 11; i <= 30; i++) r.przedRenderem(i * 0.1, 0, cam);
  assert.equal(smugi.geometry.instanceCount + nowe.geometry.instanceCount + ogien.geometry.instanceCount, 0);
});

test('salwa: rozbłyski na wysokości trafień, drobiny w 3D i wygaszenie także bez aktywnej smugi', () => {
  const { ctx, cam } = scena();
  ctx.fiz.walka = { n: 0 };
  const r = new ObrazRakiet(ctx), [, kleby, ogien] = r.efekty.siatki;
  for (let i = 0; i < 57; i++) r.trafienia.dodaj(r.efekty, [22, -75, 120, 0, 1, 0, 0, 0, 0], 0, 0, i % 2);
  r.przedRenderem(0.03, 0, cam);
  const pw = dane(ogien, 'iPwA');
  assert.ok(ogien.geometry.instanceCount > 500 && pw.every(Number.isFinite));
  assert.deepEqual([...pw.slice(0, 3)], [22, -75, 120]);
  assert.ok(pw.some((v, i) => i % 12 === 2 && v > 126));
  r.przedRenderem(0.03, 0, cam);
  assert.deepEqual(dane(ogien, 'iPwA'), pw);
  r.przedRenderem(0.1, 0, cam);
  assert.ok(kleby.geometry.instanceCount > 0);
  for (let i = 2; i < 20; i++) r.przedRenderem(i * 0.1, 0, cam);
  assert.equal(kleby.geometry.instanceCount + ogien.geometry.instanceCount + r.trafienia.n, 0);
});

test('kaseta rakiet w ruchu ma wspólny środek błysku, światła i kuli ognia, przed kolejną detonacją gaśnie', () => {
  const { ctx, cam } = scena();
  ctx.fiz.walka = { n: 0 };
  const r = new ObrazRakiet(ctx), [, kleby, ogien] = r.efekty.siatki;
  r.przedRenderem(0, 0, cam);
  r.trafienia.zKasety(r.efekty, [22, -75, 120, 0, 0, 1, 200, -40, 20, 0]);
  const lampy = [];
  r.trafienia.rysuj({ swiatlo() {} }, 0.025, (...a) => lampy.push(a));
  r.przedRenderem(0.025, 0, cam);
  const pw = dane(ogien, 'iPwA');
  assert.deepEqual([...pw.slice(0, 3)], [27, -76, 120.5]);
  assert.deepEqual(lampy[0].slice(0, 3), [27, -76, 120.5]);
  assert.ok(pw[7] > 3 && lampy[0][7] < 120);
  for (let i = 2; i <= 7; i++) r.przedRenderem(i * 0.025, 0, cam);
  const k = dane(kleby, 'iKlA');
  const s = k.findIndex((v, i) => i % 16 === 7 && v > 6) - 7;
  assert.ok(s >= 0 && k[3+s] * 2 >= 45 && k[3+s] * 2 <= 60);
  assert.deepEqual([...k.slice(s, s + 3)], [57, -82, 123.5]);
  for (let i = 8; i <= 16; i++) r.przedRenderem(i * 0.025, 0, cam);
  const dym = dane(kleby, 'iKlA');
  assert.ok(dym.length && dym.every((v, i) => i % 16 !== 7 || v < 0.2));
  for (let i = 17; i <= 26; i++) r.przedRenderem(i * 0.025, 0, cam);
  assert.equal(kleby.geometry.instanceCount + ogien.geometry.instanceCount + r.trafienia.n, 0);
  r.trafienia.zKasety(r.efekty, [22, -75, 120, 0, 0, 1, 200, -40, 20, 0.65]);
  r.przedRenderem(1.33, 0, cam);
  assert.equal(kleby.geometry.instanceCount + ogien.geometry.instanceCount + r.trafienia.n, 0, 'po długiej klatce');
});

test('5 i 6: odmienne korony w przestrzeni, pauza, F2, reset bez pozostałości', () => {
  for (const nr of [0, 1]) {
    const { ctx, cam } = scena(), o = new ObrazBomb(ctx);
    const ogien = o.efekty.siatki[2];
    ctx.fiz.bomby.lustro = { n: 0, nZd: 1, zd: new Float64Array([nr, 300, -170, 35, 1, 1, 0, 0]) };
    o.poKroku();
    o.przedRenderem(0.52, 1, cam);
    const pw = dane(ogien, 'iPwA');
    assert.ok(pw.every(Number.isFinite));
    assert.equal(pw.some((v, i) => i % 12 === 11 && v >= 5), nr === 0, 'strugi ognia tylko pod 5');
    assert.ok(!nr || pw.filter((v, i) => i % 12 === 11 && v === 1).length >= 126);
    o.przedRenderem(0.52, 1, cam);
    assert.deepEqual(dane(ogien, 'iPwA'), pw);
    ctx.przelaczniki.styl = 'dawne';
    o.przedRenderem(0.52, 1, cam);
    assert.deepEqual(dane(ogien, 'iPwA'), pw);
    assert.equal(o.wybuchy[0].kula.userData.nowy, 1);
    o.poResecie();
    assert.equal(ogien.geometry.instanceCount, 0);
    assert.ok(o.kule.siatki.every(m => !m.visible));
  }
});
