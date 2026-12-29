import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { utworzLot } from '../dema/ladowanie-cytadeli/lot.js';
import { brylaGazu, N, DX, POD, KOMORKI } from '../dema/ladowanie-cytadeli/brylaGazu.js';
import { utworzTunel } from '../dema/ladowanie-cytadeli/tunel.js';

function iglica() {
  const grupa = new THREE.Group();
  const dol = new THREE.Mesh(new THREE.BoxGeometry(252, 252, 54));
  dol.position.z = 27;
  const wieza = new THREE.Mesh(new THREE.BoxGeometry(72, 81, 200));
  wieza.position.z = 154;
  const klapa = new THREE.Mesh(new THREE.BoxGeometry(72, 54, 18));
  klapa.position.set(105, 0, 144);
  klapa.name = 'klapa_E';
  grupa.add(dol, wieza, klapa);
  const M = { klapy: [{ nazwa: klapa.name, zawias: [66,0,139], szerokosc_plata: 54, grubosc_plata: 7.75 }] };
  const dysze = { hamulce: [{ p:[90,27,5], d:[0,0,-1], r: 9 }], naped: [{ p:[0,0,261], d:[0,0,1], r: 18 }] };
  return { grupa, M, dysze };
}

test('maska trójkątów Iglicy uwzględnia dysze, zostawia ruchome klapy solverowi i jest lokalna', () => {
  const model = iglica();
  const maska = brylaGazu(model).image.data;
  const kanal = (x, y, z, k = 0) => maska[4 * ((POD + Math.floor(z/DX)) * N * N +
    (Math.floor(y/DX) + N/2) * N + Math.floor(x/DX) + N/2) + k];
  assert.equal(kanal(0,0,180), 255);
  assert.equal(kanal(100,0,20), 255);
  assert.equal(kanal(100,0,144), 0);
  assert.equal(kanal(160,0,10), 0);
  assert(kanal(90,27,-10,1) > 0);
  assert(kanal(0,0,270,2) > 0);
  assert.equal(kanal(90,27,-10,2), 0);
  const elewacja = new THREE.Mesh(new THREE.BoxGeometry(80, 80, 35));
  elewacja.userData.elewacja = true;
  elewacja.position.set(105, 0, 144);
  model.grupa.add(elewacja);
  assert.deepEqual(brylaGazu(model).image.data, maska);
  model.grupa.position.set(5e6, 3e6, -7e6);
  model.grupa.rotation.set(0.7, -0.5, 0.1);
  const obrocona = brylaGazu(model).image.data;
  assert.equal(obrocona.findIndex((v, i) => v !== maska[i]), -1);
});

test('stały krok, pauza, reset i rozgrzewka tych samych kerneli', () => {
  const tunel = utworzTunel(iglica()), lot = utworzLot({ R: 5675000 });
  const konce = [null, { x: 150, z: 198 }, { x: 150, z: 198 }];
  const kroki = [];
  const ctx = { renderer: { compute(n) { kroki.push(...[n].flat()); } } };
  const pokaz = t => {
    kroki.length = 0;
    tunel.ustaw(lot.stan(t), t, 0, 0, konce);
    tunel.krok.update(ctx);
    return kroki.filter(k => k.name === 'iglicaProjekcja').length;
  };
  tunel.krok.warm(ctx);
  const cieple = new Set(kroki);
  assert.equal(pokaz(0), 0);
  assert.ok(pokaz(20) > 0);
  assert(kroki.every(k => cieple.has(k)));
  assert.equal(pokaz(20), 0);
  assert.equal(pokaz(20.05), 3);
  assert.equal(pokaz(20.10), 3);
  assert(pokaz(19) > 0);
  assert.equal(kroki[0].name, 'iglicaNaplyw');
  assert.equal(pokaz(lot.czas), 0);
});

test('WGSL oblicza transport i projekcję na siatce 3D', () => {
  const tunel = utworzTunel(iglica());
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  for (const k of tunel.jadra) {
    const b = renderer.backend.createNodeBuilder(k, renderer);
    b.build();
    assert.doesNotMatch(b.computeShader, /NaN|Infinity|undefined/);
    if (k.name === 'iglicaSondy') continue;
    assert.equal(k.count, KOMORKI);
    assert.match(b.computeShader, /textureStore/);
    if (k.name === 'iglicaTransport') {
      assert.match(b.computeShader, /cross\(/);
      assert.match(b.computeShader, /textureSampleLevel/);
    }
  }
});

test('pasmom plazmy odpowiada droga w sekundach pokazu również przy zmianie tempa', () => {
  for (const orbitalny of [true, false]) {
    const lot = utworzLot({ R: 5675000, orbitalny });
    for (const t of [14, 21, 29, 37]) {
      const s = lot.stan(t), za = lot.stan(t + 1/30);
      const predkosc = (za.drogaGazu - s.drogaGazu) * 30;
      assert(Math.abs(predkosc - Math.min(2450, 0.78 * s.v)) < 22);
      assert.equal(lot.stan(t).drogaGazu, s.drogaGazu);
    }
    assert(lot.stan(21.1).drogaGazu - lot.stan(21).drogaGazu > 170);
  }
});
