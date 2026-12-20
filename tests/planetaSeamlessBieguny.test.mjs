import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { TAU, krajobrazPolarny, przygotujPole, probka } from '../dema/planeta-seamless/pole.js';
import { LIMIT, okno } from '../dema/planeta-seamless/roslinnosc.js';
import { DRAIN_CODE_STEP, drainFlowEncode } from '../src/3d/planetGen/planetGenDrainage.js';
import { encodeClimate, PLACE_M, PLACE_T } from '../src/3d/planetGen/planetGenPlace.js';

const w = 256, h = 128, R = 712000;
const lon = i => (i + 0.5) * TAU / w, lat = j => (j + 0.5 - h / 2) * TAU / w;
const temp = t => encodeClimate(t, PLACE_T);
function pole(z, t, rzeka = false) {
  const data = new Uint8Array(w * h * 4);
  if (rzeka) data.set([6 * DRAIN_CODE_STEP, drainFlowEncode(510)], (w * 106 + 7) * 4);
  return przygotujPole({
    width: w, height: h, data, heightM: new Int16Array(w * h).fill(z),
    temp: new Uint8Array(w * h).fill(temp(t)), moist: new Uint8Array(w * h).fill(encodeClimate(0.77, PLACE_M))
  }, R, 21);
}

test('zimne morze ma lód nad dnem na północy oraz lądolód na południu, bez szwu na biegunach', () => {
  const p = pole(-1300, -0.44);
  for (const znak of [1, -1]) {
    const b = znak * Math.PI / 2;
    const s = probka(p, 0, b);
    if (znak > 0) {
      assert.equal(krajobrazPolarny(s), 'Czapa polarna');
      assert.ok(s.h > 0 && s.teren === -1300 && s.kra === 1);
    } else {
      assert.equal(krajobrazPolarny(s), 'Lądolód');
      assert.ok(s.h > 700 && s.h === s.teren);
    }
    for (const l of [0.3, 1.7, 3.1, 5.2]) assert.ok(Math.abs(probka(p, l, b).h - s.h) < 0.001);
    const z = probka(p, 0, b * 0.92).h;
    assert.ok(Math.abs(probka(p, TAU - 1e-10, b * 0.92).h - z) < 0.001);
  }
  const s = probka(p, 0, 1.45);
  probka(p, 0, 0.26, s);
  assert.equal(s.h + s.snieg + s.tundra + s.kra + s.fiord + s.lodowiec + s.goraLodowa, 0);
  assert.equal(krajobrazPolarny(s), '');
});

test('góry lodowe mają stałe położenie i wysokość przy zmianie pułapu', () => {
  const p = pole(-1200, -0.077);
  let gory = 0, woda = 0;
  for (let i = 0; i < 1800; i++) {
    const l = lon(i / 8), b = lat(115);
    const s = probka(p, l, b);
    if (s.h === 0) woda++;
    if (s.goraLodowa < 26) continue;
    assert.equal(krajobrazPolarny(s), 'Góra lodowa');
    assert.equal(s.teren, -1200);
    for (const wys of [2, 100, 29500, 9500000]) {
      const a = probka(p, l, b, {}, wys);
      assert.equal(a.h, s.h);
      assert.ok(Number.isFinite(a.gladka) && a.gladka >= 0);
    }
    gory++;
  }
  assert.ok(gory > 0 && woda > 0);
});

test('koryto na wybrzeżu tworzy fiord, wyżej jęzor lodowca, w cieple pozostaje rzeką', () => {
  const l = lon(7.5), b = lat(106);
  const p = pole(110, 0.093, true);
  const dno = probka(p, l, b);
  assert.ok(dno.rzeka < 0 && dno.teren < 0 && dno.fiord > 0.85);
  assert.ok(probka(p, l, lat(106.21)).h > 170);
  const lod = probka(pole(1260, -0.29, true), l, b);
  assert.equal(krajobrazPolarny(lod), 'Lodowiec');
  assert.ok(lod.h > lod[0]);
  const rzeka = probka(pole(110, 0.69, true), l, b);
  assert.equal(rzeka.rzeka, dno.rzeka);
  assert.equal(rzeka.fiord + rzeka.lodowiec + rzeka.snieg + rzeka.tundra, 0);
});

test('chłodne jezioro ma płaskie lustro bez oazy, a suchy brzeg należy do tundry', () => {
  const p = pole(180, 0.14);
  let ile = 0;
  for (let y = 105; y < 112; y++) for (let x = 0; x < w; x++) {
    const j = (y * w + x) * 4;
    if (p.suche[j + 3] !== 255) continue;
    const s = probka(p, lon(x), lat(y));
    if (s.jezioro >= 0) continue;
    assert.equal(krajobrazPolarny(s), 'Jezioro polodowcowe');
    assert.equal(s.oaza + s.susza, 0);
    assert.equal(s.h, 168);
    const brzeg = probka(p, lon(x + 0.11), lat(y));
    if (krajobrazPolarny(brzeg) === 'Tundra') ile++;
  }
  assert.ok(ile > 0);
});

test('krzewinki wracają w to samo miejsce po oddaleniu oraz nie rosną na śniegu', () => {
  const p = pole(180, 0.15);
  const korzen = new THREE.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4);
  const mesh = { geometry: { attributes: { korzen } } };
  const ustaw = okno(p, mesh, new THREE.Vector3(), 'krzewinki', 294);
  function widok(l, wys) {
    const b = lat(107), tu = probka(p, l, b);
    for (let i = 0; i < 32; i++) if (ustaw(l, b, wys, tu)) return;
    assert.fail('niepełne okno krzewinek');
  }
  widok(0, 2);
  assert.ok(mesh.visible && mesh.geometry.instanceCount > 0);
  const pozycje = () => korzen.array.slice(0, 4 * mesh.geometry.instanceCount);
  const start = pozycje();
  widok(0, 200);
  assert.deepEqual(pozycje(), start);
  widok(0, 400);
  assert.ok(!mesh.visible);
  widok(-0.02, 3);
  widok(0, 2);
  assert.deepEqual(pozycje(), start);
  for (let i = 1; i < p.mapa.length; i += 4) p.mapa[i] = -0.35;
  widok(0.04, 2);
  assert.ok(!mesh.visible);
});
