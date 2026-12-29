// Wnętrze gryzu Ziemi w architekturze Terra Novy: bryły zgodne ze ścianami gryzu i materiał budujący się w Node bez GPU.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { BETA, RODZAJ, TARASY, UKLAD, krawedzTarasu, promienSciany, zaBrzegiem } from '../src/3d/ziemiaLot/terraNova/uklad.js';
import { zbudujTerraNova } from '../src/3d/ziemiaLot/terraNova/bryly.js';
import { RUCH, ruchRobotow, siatkaRobotow } from '../src/3d/ziemiaLot/terraNova/roboty.js';
import { createPlantLook } from '../src/3d/earthBitePlant.js';
import { ROZMIARY_GRYZU } from '../src/game/planeta21/ziemiaGryz.js';

const look = createPlantLook(), D = Math.PI / 180;

test('Bryły są skończone, mają znane rodzaje i mieszczą się w budżecie', () => {
  const B = zbudujTerraNova(0.16, look);
  let zle = 0, rodzaje = 0, dol = 9;
  // Odcinek profilu o zerowej długości nie ma normalnej ani trójkątów, więc liczą się tylko użyte wierzchołki.
  for (const i of new Set(B.I.subarray(0, B.n))) {
    const n = Math.hypot(B.N[i * 3], B.N[i * 3 + 1], B.N[i * 3 + 2]);
    if (!Number.isFinite(B.P[i * 3] + B.P[i * 3 + 1] + B.P[i * 3 + 2] + B.U[i * 2] + B.U[i * 2 + 1]) || Math.abs(n - 1) > 0.02) zle++;
    rodzaje |= 1 << B.A[i * 4];
    dol = Math.min(dol, B.P[i * 3 + 1]);
  }
  assert.equal(zle, 0);
  assert.equal(rodzaje, (1 << Object.keys(RODZAJ).length) - 1, 'każdy rodzaj powierzchni ma swoje miejsce');
  assert.ok(dol > -0.03, 'nic nie wystaje pod dno: ' + dol);
  assert.ok(B.v < 1.3e6 && B.n / 3 < 1.1e6, `${B.v} wierzchołków, ${B.n / 3} trójkątów`);
});

test('Ta sama budowa daje te same bryły', () => {
  const suma = B => B.P.slice(0, B.v * 3).reduce((s, q, i) => s + q * (i % 97), 0);
  assert.equal(suma(zbudujTerraNova(0.16, look)), suma(zbudujTerraNova(0.16, look)));
});

for (const { nazwa, b } of ROZMIARY_GRYZU) test(`Gryz ${nazwa.toLowerCase()}: tarasy trzymają się skały, szlaki trafiają na pełny taras`, () => {
  for (const t of TARASY) {
    let pelne = 0;
    for (let i = 0; i < 360; i++) {
      const w = promienSciany(i * D, t.h, b) - krawedzTarasu(t, i * D);
      if (w > 0.6 * t.szer) pelne++;
      assert.ok(w < t.szer + 0.02, `taras ${t.h} w azymucie ${i}° wisi przed skałą`);
    }
    assert.ok(pelne > 180 && pelne < 340, `taras ${t.h} ma przerwy: ${pelne}°`);
    for (let i = 0; i < UKLAD.mosty; i++) {
      const phi = i / UKLAD.mosty * 2 * Math.PI;
      assert.ok(promienSciany(phi, t.h, b) - krawedzTarasu(t, phi) > 0.015, `szlak ${i} omija taras ${t.h}`);
      assert.ok(krawedzTarasu(t, phi) > UKLAD.rdzenR + 0.01, 'most ma długość');
    }
  }
});

test('Roboty: wszystkie rodzaje ruchu, tory na tarasach, jedna siatka w budżecie', () => {
  const { roboty } = zbudujTerraNova(0.16, look), G = siatkaRobotow(roboty), { position, aRuch1, aRuch2 } = G.attributes;
  for (const r of Object.values(RUCH)) assert.ok(roboty.some(q => q.rodzaj === r), 'brak ruchu ' + r);
  for (const q of roboty) assert.ok([...q.a, ...q.b, q.s].every(Number.isFinite) && q.a.length === 4 && q.b.length === 3);
  assert.ok(position.count === aRuch1.count && position.count === aRuch2.count && position.count < 2.4e5, position.count + ' wierzchołków');
  // Ramiona i cele dronów stoją na tarasie albo pokładzie, nie w powietrzu.
  const poziomy = [...TARASY.map(t => t.h), ...UKLAD.poklady];
  for (const q of roboty) if (q.rodzaj === RUCH.RAMIE) assert.ok(poziomy.some(h => Math.abs(h - q.a[1]) < 0.002), 'ramię na wysokości ' + q.a[1]);
});

test('Winda stoi na powierzchni Ziemi za brzegiem', () => {
  for (const { b } of ROZMIARY_GRYZU) {
    const q = zaBrzegiem(1, 0.034, b);
    assert.ok(Math.abs(Math.hypot(q.rho, q.y - BETA + q.Rp) - q.Rp) < 1e-9);
    assert.ok(q.rho > zaBrzegiem(1, 0, b).rho);
  }
});

test('Materiał Terra Novy i skała z cieniem tarasów budują poprawny WGSL', async () => {
  const { uniformyGryzu } = await import('../src/3d/ziemiaLot/ksztaltTSL.js');
  const { materialTN } = await import('../src/3d/ziemiaLot/terraNova/material.js');
  const { wnetrzeGryzu } = await import('../src/3d/ziemiaLot/wnetrze3D.js');
  const { N } = await import('../src/game/planeta21/pole.js');
  const g = uniformyGryzu(6371000, new Uint8Array(N * N * N * 4));
  const geo = new THREE.BufferGeometry();
  for (const [n, ile] of [['position', 3], ['normal', 3], ['uv', 2], ['aPart', 4], ['aRuch1', 4], ['aRuch2', 4]]) geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * ile), ile));
  for (const o of [new THREE.Mesh(geo, materialTN(g)), new THREE.Mesh(geo, materialTN(g, () => ruchRobotow(g.tn.czas))), wnetrzeGryzu(g)]) {
    const kod = zbuduj(o);
    assert.ok(kod.length > 4000);
    assert.doesNotMatch(kod, /\b(NaN|Infinity|undefined)\b/);
  }
});

function zbuduj(o) {
  const scena = new THREE.Scene();
  scena.add(o);
  const renderer = new THREE.WebGPURenderer({ canvas: { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null } });
  renderer.hasFeature = () => false;
  const b = renderer.backend.createNodeBuilder(o, renderer);
  b.material = b.context.material = o.material;
  b.camera = new THREE.PerspectiveCamera();
  b.scene = scena;
  b.build();
  return b.vertexShader + b.fragmentShader;
}
