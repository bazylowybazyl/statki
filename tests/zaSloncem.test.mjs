// Ciało za Słońcem samo zdejmuje z siebie znacznik zasłony (`src/3d/slonce/zaSloncem.tsl.js`). Bufor głębi z daleka tego nie rozstrzyga
// i na nocnej stronie Merkurego zostawały rzędy czarnych kresek (zgłoszenie użytkownika 2026-12-23).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { SLONCE_OD_OKA, zaSloncemCpu } from '../src/3d/slonce/zaSloncem.tsl.js';
import { ZNACZNIK_PUSTKI } from '../src/3d/slonce/slonceWybory.js';
import { materialTlaZaSloncem } from '../src/3d/slonce/slonceNowe.tsl.js';
import { createPlanetCloudMaterial, createPlanetSurfaceMaterial, createSaturnSurfaceMaterial, odsunGlebie } from '../src/3d/planet3d.assets.tsl.js';
import { ustawTrybCieniCial3D } from '../src/3d/sunShadowMask.js';
import { powlokaGlobu } from '../dema/planeta-seamless/oslonaTSL.js';
import { PROFIL_WENUS } from '../src/game/planeta21/profilWenus.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
function fragment(material) {
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), material), renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material; b.build();
  return b.fragmentShader;
}
const uniformy = () => new Proxy({}, { get: () => ({ value: 0 }) });
const STRONA = /if \( \( \( (render\.nodeUniform\d+)\.w > 0\.5 \) && \( dot\( \( render\.cameraWorldMatrix \* vec4<f32>\( vWidokCiala, 0\.0 \) \)\.xyz, \1\.xyz \) > dot\( \1\.xyz, \1\.xyz \) \) \) \) \{\s*(nodeVar\d+) = -128\.0;\s*\} else \{\s*\2 = 1\.0;\s*\}/;

test('z daleka bufor głębi nie odróżnia Merkurego od płaszczyzny Słońca, a wektory tak', () => {
  // Układ ×600 [m]: oko przy Ziemi, Merkury na całej orbicie, bliska płaszczyzna jak przy okręcie. Głębia 24-bitowa: 1 − bliska / z.
  const ZIEMIA = 634e6, MERKURY = 203e6, R = 2.44e6, BLISKA = 100, krok = (z) => Math.round((1 - BLISKA / z) * (2 ** 24 - 1));
  const slonce = [-ZIEMIA, 0, 0];
  let najwiecej = 0;
  for (let st = 0; st < 360; st += 3) {
    const kat = st * Math.PI / 180, x = -ZIEMIA + MERKURY * Math.cos(kat), y = MERKURY * Math.sin(kat), za = x < -ZIEMIA;
    najwiecej = Math.max(najwiecej, Math.abs(krok(-x) - krok(ZIEMIA)));
    if (Math.abs(x + ZIEMIA) < 2 * R) continue;                     // kula przecina płaszczyznę
    for (const [a, b] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]]) assert.equal(zaSloncemCpu([x, y + a, b], slonce), za, `kąt ${st}`);
  }
  assert.ok(najwiecej <= 2, `cała orbita mieści się w ${najwiecej} krokach głębi`);
});

test('powierzchnia planet i pełna pokrywa Wenus piszą w alfę swoją stronę Słońca, bez nowego Słońca zostaje 1', () => {
  assert.deepEqual(SLONCE_OD_OKA.value.toArray(), [0, 0, 0, 0], 'dema i dawne Słońce: w = 0');
  assert.equal(ZNACZNIK_PUSTKI, -128);
  for (const [n, m] of [['planeta', createPlanetSurfaceMaterial(uniformy())], ['Saturn', createSaturnSurfaceMaterial(uniformy())],
    ['Wenus', powlokaGlobu(PROFIL_WENUS.oslona, new THREE.Texture()).mat]]) {
    const f = fragment(m), z = f.match(STRONA);
    assert.ok(z, `${n}: strona liczona z wektorów`);
    assert.ok(f.slice(f.indexOf('output.color')).includes(`, ${z[2]} );`), `${n}: znacznik idzie do alfy`);
  }
});

test('planeta z własną głębią liczy miejsce punktu w wierzchołku: rzut z daleka gubi odległość i zacieniałaby sama siebie', () => {
  // Rzut i jego odwrócenie we float32, jak `positionView` w pikselu przy własnym `vertexNode`. Bliska 59 m, planeta 100 tys. km dalej.
  const f = Math.fround, cam = new THREE.PerspectiveCamera(50, 16 / 9, 59, 1e10);
  cam.coordinateSystem = THREE.WebGPUCoordinateSystem; cam.updateProjectionMatrix();
  const P = cam.projectionMatrix.elements.map(f), I = cam.projectionMatrixInverse.elements.map(f);
  let blad = 0;
  for (let i = 0; i < 500; i++) {
    const z = -(1e8 + i * 4001), cz = f(f(P[10] * z) + P[14]), cw = f(-z);
    blad = Math.max(blad, Math.abs(f(f(f(I[10] * cz) + f(I[14] * cw)) / f(f(I[11] * cz) + f(I[15] * cw))) - z));
  }
  assert.ok(blad > 2.44e6, `odtworzona odległość myli się o ${Math.round(blad / 1000)} km, więcej niż promień Merkurego`);
  ustawTrybCieniCial3D(true);
  try {
    for (const [n, m] of [['planeta', createPlanetSurfaceMaterial(uniformy())], ['chmury', createPlanetCloudMaterial(uniformy())]]) {
      odsunGlebie(m);
      const kod = fragment(m);
      assert.ok(!kod.includes('cameraProjectionMatrixInverse'), `${n}: bez odtwarzania pozycji z rzutu`);
      assert.match(kod, /render\.cameraWorldMatrix \* vec4<f32>\( vWidokCiala, 0\.0 \)/, `${n}: cień ciał z pozycji z wierzchołka`);
    }
  } finally { ustawTrybCieniCial3D(false); }
});

test('chmury mieszają kolor jak dawniej, a znacznik z kuli pod nimi zostaje', () => {
  const m = createPlanetCloudMaterial(uniformy());
  assert.deepEqual([m.blending, m.blendEquation, m.blendSrc, m.blendDst], [THREE.CustomBlending, THREE.AddEquation, THREE.SrcAlphaFactor, THREE.OneMinusSrcAlphaFactor]);
  assert.deepEqual([m.blendEquationAlpha, m.blendSrcAlpha, m.blendDstAlpha], [THREE.AddEquation, THREE.ZeroFactor, THREE.OneFactor]);
  assert.equal(m.premultipliedAlpha, false);
});

test('kwadrat tła za Słońcem jest odsunięty od oka dalej, niż sięgają zaokrąglenia rzutu, więc nie nadpisuje ciała przed Słońcem', () => {
  const m = materialTlaZaSloncem();
  assert.equal(m.polygonOffset, true);
  assert.equal(m.polygonOffsetFactor, 0);
  // Rzut na karcie: z = w − bliska we float32, potem z / w. Błąd głębi wierzchołka w krokach bufora, orbity ×60 i ×600.
  const f = Math.fround;
  let blad = 0;
  for (const w0 of [4e7, 6.34e7, 9e7, 4e8, 6.34e8, 9e8, 1.2e9]) for (const bliska of [59, 80, 106]) for (let i = 0; i < 400; i++) {
    const w = f(w0 * (1 + i * 1.37e-5)), z = f(f(w) - f(bliska));
    blad = Math.max(blad, Math.abs(f(z / w) - (1 - bliska / w)) * 2 ** 24);
  }
  assert.ok(blad > 0.9, `zaokrąglenia są rzędu kroku (${blad.toFixed(2)})`);
  assert.ok(m.polygonOffsetUnits > 2 * blad + 2, `zapas ${m.polygonOffsetUnits} kroków przy błędzie ${blad.toFixed(2)} na kwadracie i na kuli`);
});

test('Słońce co klatkę podaje swoje miejsce względem oka i gasi znacznik, gdy go nie ma', () => {
  const n = read('src/3d/slonce/slonceNowe.js');
  assert.match(n, /SLONCE_OD_OKA\.value\.w = 0;\s*if \(!on\)/);
  assert.match(n, /_srodek\.set\(sx, sy, sz\);\s*SLONCE_OD_OKA\.value\.set\(sx - _oko\.x, sy - _oko\.y, sz - _oko\.z, 1\);/);
});
