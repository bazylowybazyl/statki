import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { ZAPAS, naDalekiej } from '../dema/ladowanie-cytadeli/dalekieNiebo.tsl.js';

const f = Math.fround, R = 6e6, KATY = Array.from({ length: 281 }, (_, i) => i / 4 * Math.PI / 180);
const NEAR = [0.1, 0.4, 1, 2, 5, 10, 20, 100, 700, 4000];
/** Trzecia i czwarta współrzędna wierzchołka w odległości `d` wzdłuż osi, tak jak liczy je karta. */
const rzut = (near, d) => {
  const k = new THREE.PerspectiveCamera(40, 2.4, near, 9 * R);
  k.coordinateSystem = THREE.WebGPUCoordinateSystem; k.updateProjectionMatrix();
  const { elements: e } = k.projectionMatrix;
  return f(f(f(e[10]) * f(-d)) + f(e[14]));
};

test('głębia gwiazd, tarczy i korony: ta sama przy każdym near, kącie i odległości, nigdy równa 1', () => {
  const mnoznik = f(1 - ZAPAS);
  for (const promien of [8, 8.5]) for (const kat of KATY) {
    const w = f(promien * R * Math.cos(kat)), z = f(w * mnoznik), g = f(z / w);
    assert.ok(z < w, 'wierzchołek przed daleką płaszczyzną');
    assert.ok(g < 1 && g > 0.9999995, `głębia ${g} przy ${kat}`);
  }
  // Dawny sposób przy near rzędu kilku metrów: część wierzchołków poza kamerą. Ten błąd widział użytkownik.
  assert.ok(KATY.some(kat => { const d = f(8.5 * R * Math.cos(kat)); return rzut(5, d) > d; }));
});

test('grunt po horyzont zasłania niebo z każdej wysokości kamery miasta', () => {
  for (const near of NEAR) for (const wys of [3, 100, 2000, 8000, 20000]) {
    // Bardzo bliski near zdarza się tylko nisko: z góry kamera ma co najmniej 0,4 m.
    if (near < 0.4 && wys > 2000) continue;
    const d = f(Math.sqrt(2 * R * wys + wys * wys)), g = f(rzut(near, d) / d);
    if (near < d) assert.ok(g < f(1 - ZAPAS) - 1e-7, `near ${near}, wysokość ${wys}: grunt na ${g}`);
  }
});

test('materiał: głębia z wierzchołka, bez zapisu, z testem', () => {
  const m = naDalekiej(new THREE.NodeMaterial());
  assert.ok(m.vertexNode && m.depthTest && !m.depthWrite);
  assert.equal(m.depthFunc, THREE.LessEqualDepth);
});

test('shadery gwiazd, tarczy i korony: wierzchołek na dalekiej płaszczyźnie, reszta materiału bez zmian', async () => {
  const { createSkySphereUniforms } = await import('../src/3d/skySphere.tsl.js');
  const { materialNocnegoNieba } = await import('../dema/ladowanie-cytadeli/gwiazdyNocy.tsl.js');
  const { materialKoronySlonca, materialTarczySlonca } = await import('../src/3d/slonce/slonceNowe.tsl.js');
  const buduj = material => {
    const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
    const renderer = new THREE.WebGPURenderer({ canvas });
    renderer.hasFeature = () => false;
    const b = renderer.backend.createNodeBuilder(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 4), material), renderer);
    Object.assign(b, { material, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() });
    b.context.material = material;
    b.build();
    return b;
  };
  const nowe = [() => materialNocnegoNieba(createSkySphereUniforms(new THREE.Texture(), new THREE.Texture())), materialTarczySlonca, materialKoronySlonca];
  for (const nowy of nowe) {
    const przed = buduj(nowy()), po = buduj(naDalekiej(nowy()));
    assert.match(po.vertexShader, /\.w \* 0\.9999997/, 'głębia z w wierzchołka');
    assert.doesNotMatch(przed.vertexShader, /0\.9999997/);
    assert.equal(po.fragmentShader.length, przed.fragmentShader.length);
  }
});

test('gwiazdy miasta: drobne prawie tylko w Drodze Mlecznej, jasnych kilkanaście w kadrze', async () => {
  const { DROBNE, JASNE, SIATKI } = await import('../dema/ladowanie-cytadeli/gwiazdyNocy.tsl.js');
  const { SKY_SPHERE_TEX_PER_RAD, skyStarDensityCpu } = await import('../src/3d/skyStars.tsl.js');
  assert.ok(skyStarDensityCpu(0.2, DROBNE) / skyStarDensityCpu(0.004, DROBNE) > 20);
  assert.ok(skyStarDensityCpu(0.2, JASNE) / skyStarDensityCpu(0.004, JASNE) < 2);
  // Kadr kamery budowy z pasem nieba 66° × 15° to ok. 0,3 sr.
  const wKadrze = i => 0.3 * (SKY_SPHERE_TEX_PER_RAD / SIATKI.grids[i].cell) ** 2 * SIATKI.grids[i].prob * skyStarDensityCpu(0.004, i < 2 ? DROBNE : JASNE);
  assert.ok(wKadrze(3) > 6 && wKadrze(3) < 25, `najjaśniejszych ${wKadrze(3)}`);
  assert.ok(wKadrze(0) > 8 * wKadrze(2), 'dużo słabych, mało jasnych');
  // Połowa gwiazd każdej siatki ma strumień bliski najmniejszemu.
  for (const G of SIATKI.grids) assert.ok((G.fmax / G.fmin) ** (0.5 ** G.gamma) < 1.7);
});
