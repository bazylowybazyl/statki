// Obraz pola ośrodka (`src/3d/osrodek/`): haki terenu budują się bez karty, na kartę idzie tylko zmieniony prostokąt, wykop i woda
// trafiają we właściwe miejsce w osiach terenu, a pole bez pakietu nic nie kosztuje.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Fn, float, positionLocal, varyingProperty, vec3, vec4 } from 'three/tsl';
import { DanePola, KWANT, N } from '../src/3d/osrodek/danePola.js';
import { PoleOsrodka3D, zarPo } from '../src/3d/osrodek/pole3D.js';
import { WAGI, probekCienia, zOsrodkiem } from '../src/3d/osrodek/poleTSL.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { pluski } from '../src/gra/planeta21/pluski.js';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { pakietSztuczny, wodaSztuczna, ziemiaSztuczna } from './helpers/poleSztuczne.mjs';

const R = 5675000;
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const bezKarty = new THREE.WebGPURenderer({ canvas });
bezKarty.hasFeature = () => false;
const kamera = new THREE.PerspectiveCamera(50, 1.6, 1, 1e6);
kamera.position.set(R + 1500, 0, 0);
const slonce = new THREE.Vector3(0.6, 0.3, 0.2).normalize();
const teren = { position: new THREE.Vector3(R + 300, 0, 0), quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)) };
// Środek pola na osi x planety, oś u wzdłuż y, oś v wzdłuż z.
const baza = [0, 1, 0, 0, 0, 1, 1, 0, 0];
const maly = (i0, j0, w, h, dz, slad = 255) => ({ i0, j0, w, h, dz: new Int16Array(w * h).fill(Math.round(dz / KWANT)), slad: new Uint8Array(w * h).fill(slad) });

function wgsl(o, scene) {
  const b = bezKarty.backend.createNodeBuilder(o, bezKarty);
  b.material = b.context.material = o.material; b.scene = scene; b.camera = kamera; b.build();
  return { v: b.vertexShader, f: b.fragmentShader };
}

test('haki terenu budują się i mieszczą w limitach karty, także bez wody', () => {
  const p = new PoleOsrodka3D({ renderer: null }, { x: 0, y: 0, R }), wolane = [];
  const hak = zOsrodkiem({ grunt: lok => { wolane.push('grunt'); return lok; }, barwa: (lok, b) => b, rosliny() { wolane.push('rosliny'); } }, p.kod);
  const lok = varyingProperty('vec3', 'vLok'), u = { E: vec3(1, 0, 0), N: vec3(0, 1, 0), baza: float(200) };
  for (const powietrze of [true, false]) {
    const m = new THREE.MeshBasicNodeMaterial();
    m.positionNode = Fn(() => {
      const q = (powietrze ? hak.grunt(positionLocal, { warunki: vec4(-50, 0.4, 0.4, 0.1).toVar() }) : hak.odksztalc(positionLocal)).toVar();
      hak.rosliny(q); hak.kamienie(q); lok.assign(q); return q;
    })();
    m.colorNode = Fn(() => {
      const piksel = float(3).toVar(), pion = vec3(0, 0, 1), n = pion.sub(hak.rzezba(lok, piksel, u)).normalize().toVar();
      if (powietrze) n.addAssign(hak.fale(lok, piksel, u));
      const g = hak.gleba({ lok, piksel, barwa: vec3(0.1, 0.2, 0.05), normalna: n, pion, snieg: powietrze ? float(0.4) : undefined, wysokosc: float(200), u });
      const c = g.barwa.mul(g.slonce.add(g.niebo).add(g.rosliny)).add(g.zar).add(n).toVar();
      return powietrze ? hak.piana({ lok, piksel, barwa: c, pion, slonce: float(1), cien: float(1), sun: vec3(0, 0, 1), wysokosc: float(-20), u }) : c;
    })();
    const { v, f } = wgsl(new THREE.Mesh(new THREE.PlaneGeometry(), m), new THREE.Scene());
    for (const s of [v, f]) {
      assert.ok(!/NaN|undefined|Infinity/.test(s));
      assert.equal((s.match(/var \w+ : texture_/g) || []).length, 3, 'pole, stan sprzed pakietu i kafel ziemi');
    }
    // Jedna próbka pola (16 odczytów, dwa poziomy, każdy ze stanem sprzed pakietu) na piksel mimo kilku haków.
    assert.equal((f.match(/textureLoad\(/g) || []).length, 64);
  }
  assert.ok(wolane.includes('grunt') && wolane.includes('rosliny'));
});

test('wagi wygładzania sumują się do jedności, a ich pochodna do zera', () => {
  const suma = w => w.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(suma(WAGI[0]) - 1) < 1e-9);
  for (const w of WAGI.slice(1)) assert.ok(Math.abs(suma(w)) < 1e-6);
});

/** Atrapa karty, która pamięta zapisy tekstury. */
async function zKarta() {
  const A = atrapaGpu(), zapisy = [];
  A.device.queue.writeTexture = (cel, dane, uklad, rozmiar) => zapisy.push({ poziom: cel.mipLevel, x: cel.origin.x, y: cel.origin.y, w: rozmiar.width, h: rozmiar.height, wiersz: uklad.bytesPerRow, dane: dane.slice(0, 4) });
  const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  await renderer.init();
  return { A, renderer, zapisy };
}

test('na kartę idzie sam zmieniony prostokąt z pomniejszeniami, a bez zmian nic', async () => {
  const { renderer, zapisy } = await zKarta();
  const d = new DanePola(renderer);
  assert.deepEqual(zapisy.map(z => [z.poziom, z.w]), [[0, 512], [1, 256], [2, 128], [3, 64], [4, 32], [0, 512]], 'zera na start: pole z pomniejszeniami i stan sprzed pakietu');
  zapisy.length = 0;
  const pola = () => zapisy.filter(z => z.wiersz === 8 * z.w), dawne = () => zapisy.filter(z => z.wiersz === 4 * z.w);
  assert.equal(d.wyslij(), false);
  // Rdzeń podaje prostokąt z zapasem zer: wysyłka i zasięg obejmują tylko zmianę.
  const r = maly(200, 100, 40, 40, 0, 0);
  for (let j = 10; j < 20; j++) for (let i = 8; i < 24; i++) { r.dz[j * 40 + i] = -1000; r.slad[j * 40 + i] = 255; }
  d.wpisz(r, false);
  assert.deepEqual(d.ziemia, { i0: 208, j0: 110, i1: 224, j1: 120 });
  assert.equal(d.wyslij(1), true);
  assert.deepEqual(dawne().map(z => [z.x, z.y, z.w, z.h, ...z.dane.slice(0, 2)]), [[208, 110, 16, 10, 0, 0]]);
  assert.deepEqual([d.droga(0, 1), d.droga(0, 1.5), d.droga(1, 1)], [0, 1, 1]);
  assert.deepEqual(pola().map(z => [z.poziom, z.x, z.y, z.w, z.h, z.wiersz]), [[0, 208, 110, 16, 10, 128], [1, 104, 55, 8, 5, 64], [2, 52, 27, 4, 3, 32], [3, 26, 13, 2, 2, 16], [4, 13, 6, 1, 2, 8]]);
  const pol = THREE.DataUtils.fromHalfFloat;
  assert.deepEqual([...pola()[0].dane].map(pol), [-50, 1, 0, 0]);
  assert.ok(Math.abs(pol(pola()[1].dane[0]) + 50) < 0.1);
  zapisy.length = 0;
  d.wpisz(r, false);
  assert.equal(d.wyslij(), false, 'te same wartości');
  // Następna zmiana obok: druga tekstura dostaje stan z karty, także tam, gdzie zmieniło się poprzednio.
  d.wpisz(maly(224, 110, 1, 1, -10), false); d.wyslij(1.02);
  assert.deepEqual(dawne().map(z => [z.x, z.y, z.w, z.h, pol(z.dane[0])]), [[208, 110, 17, 10, -50]]);
  // Woda się uspokaja: zerowy prostokąt nad całą okolicą zwalnia jej zasięg.
  d.wpisz({ i0: 10, j0: 10, w: 4, h: 4, eta: new Int16Array(16).fill(40), piana: new Uint8Array(16) }, true);
  assert.deepEqual(d.woda, { i0: 10, j0: 10, i1: 14, j1: 14 });
  d.wpisz({ i0: 8, j0: 8, w: 8, h: 8, eta: new Int16Array(64), piana: new Uint8Array(64) }, true);
  assert.ok(d.woda.i1 <= d.woda.i0);
  d.wyslij(2); d.czysc(); zapisy.length = 0;
  assert.equal(d.wyslij(2.1), true);
  assert.deepEqual([pola()[0].x, pola()[0].y, pola()[0].w, pola()[0].h], [208, 110, 17, 10], 'czyszczenie zeruje zajętą część');
  assert.deepEqual([...pola()[0].dane, ...dawne()[0].dane.slice(0, 2)], [0, 0, 0, 0, 0, 0]);
  assert.equal(d.droga(0, 2.1), 1, 'po wyczyszczeniu nie ma przejścia od dawnego krateru');
});

test('pakiet kotwiczy pole w osiach terenu, nowy numer zaczyna od zera', () => {
  const p = new PoleOsrodka3D({ renderer: null }, { x: 100, y: 200, R });
  const ter = { position: teren.position.clone().add(new THREE.Vector3(100, -200, 0)), quaternion: teren.quaternion };
  p.klatka(1, ter, kamera, slonce);
  assert.equal(p.U.czynne.value, 0);
  const { grunt, zd } = ziemiaSztuczna({ ksztalt: 'bruzda' });
  p.przyjmij(pakietSztuczny({ baza, R, nr: 4, grunt, zd }), 1);
  p.klatka(1.1, ter, kamera, slonce);
  const U = p.U;
  assert.equal(U.czynne.value, 1);
  assert.ok(Math.abs(U.srodek.value.z + 300) < 1e-3 && Math.hypot(U.srodek.value.x, U.srodek.value.y) < 1e-3, 'środek 300 m pod bazą');
  assert.ok(U.pion.value.z > 0.999999);
  const z = U.zakres.value;
  assert.ok(z.x < -1250 && z.z > 1250 && z.y > -900 && z.w < 900, 'zasięg obejmuje bruzdę, nie całe pole');
  assert.ok(U.slizg.value.x > 0.99 && U.slizg.value.z > 0.8, 'smugi wzdłuż drogi kadłuba');
  assert.ok(U.zarMoc.value.y > 0.3);
  p.klatka(30, ter, kamera, slonce);
  assert.equal(U.zarMoc.value.y, 0, 'żar gaśnie');
  p.przyjmij(pakietSztuczny({ baza, R, nr: 5, grunt: maly(300, 300, 2, 2, -20) }), 31);
  p.klatka(31, ter, kamera, slonce);
  assert.deepEqual(p.dane.ziemia, { i0: 300, j0: 300, i1: 302, j1: 302 });
  assert.equal(p.maWode, false);
  const { woda } = wodaSztuczna({ t: 0.3 });
  p.przyjmij(pakietSztuczny({ baza, R, nr: 5, woda }), 31.1);
  assert.equal(p.maWode, true);
  assert.equal(p.przyjmij(pakietSztuczny({ baza, R, nr: 6 }), 32), false, 'pusty pakiet z nowym numerem to reset');
  p.klatka(32, ter, kamera, slonce);
  assert.deepEqual([p.U.czynne.value, p.czynne, p.maWode], [0, false, false]);
});

test('okno pola jedzie za okrętem: żar, smugi i wzór brył zostają w terenie', () => {
  const p = new PoleOsrodka3D({ renderer: null }, { x: 0, y: 0, R });
  p.przyjmij(pakietSztuczny({ baza, R, nr: 1, grunt: maly(250, 250, 4, 4, -30), zd: [[700, -40, 0.9, 700, 80, 1e5, 0]] }), 1);
  const a = 1024 / R, dalej = [-Math.sin(a), Math.cos(a), 0, 0, 0, 1, Math.cos(a), Math.sin(a), 0];
  p.przyjmij(pakietSztuczny({ baza: dalej, R, nr: 2, grunt: maly(186, 250, 4, 4, -30) }), 1.1);
  p.klatka(1.2, teren, kamera, slonce);
  const { faza, zar, zarMoc, slizg } = p.U;
  assert.ok(Math.abs(faza.value.x - 1024) < 0.1 && Math.abs(faza.value.y) < 0.1);
  assert.ok(Math.abs(zar.value.x - (700 - 1024)) < 0.5 && Math.abs(zar.value.y + 40) < 0.5);
  assert.ok(zarMoc.value.y > 0.5 && slizg.value.x > 0.99);
  // Zderzenie gdzie indziej zaczyna od nowa.
  p.przyjmij(pakietSztuczny({ baza: [-1, 0, 0, 0, 0, 1, 0, 1, 0], R, nr: 3, grunt: maly(250, 250, 4, 4, -30) }), 9);
  p.klatka(9, teren, kamera, slonce);
  assert.deepEqual([faza.value.x, faza.value.y, zarMoc.value.y, slizg.value.z], [0, 0, 0, 0]);
});

test('żar zaczyna się pełny i gaśnie w kilkanaście sekund', () => {
  assert.equal(zarPo(0), 1); assert.ok(zarPo(5) < 0.35); assert.equal(zarPo(19), 0); assert.equal(zarPo(-1), 0);
});

test('okręt w polu wody: plusk zostawia samą wodę w powietrzu, lej i fale liczy rdzeń', () => {
  const szer = 32, wys = 16, morze = przygotujPole({ width: szer, height: wys, data: new Uint8Array(szer * wys * 4), heightM: new Int16Array(szer * wys).fill(-1400),
    temp: new Uint8Array(szer * wys).fill(150), moist: new Uint8Array(szer * wys) }, R, 21);
  const stan = { rozbity: true, kontaktWoda: true, czasWraku: 0.1, uderzenie: 300, poslizg: 100, kontaktX: R, kontaktY: 0, kontaktZ: 0, nad: 40, h: 40, woda: true, v: 100, vz: -50 };
  const kadlub = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)).setPosition(R + 40, 0, 0);
  for (const wPolu of [false, true]) {
    const miejsca = [], W = pluski({ dodaj: o => miejsca.push({ ...o }), czysc() {} }, { x: 0, y: 0, R }, morze);
    W.wPolu(wPolu);
    for (let t = 0.05; t < 0.9; t += 0.05) { stan.h = stan.nad = 40 - 60 * t; kadlub.setPosition(R + stan.h, 0, 0); W.okret(stan, kadlub, t); }
    assert.ok(miejsca.length > 3, 'uderzenie i ściany wody wzdłuż burt');
    assert.equal(miejsca.some(m => m.fala !== 0), !wPolu);
  }
});

test('próbek cienia jest tyle, ile trzeba przy tej wysokości Słońca', () => {
  assert.equal(probekCienia(5), 0);
  assert.ok(probekCienia(60) >= 5 && probekCienia(60) < probekCienia(300));
  assert.equal(probekCienia(1e5), 12);
});
