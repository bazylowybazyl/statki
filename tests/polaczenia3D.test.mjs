// Obraz linii i rur (`polaczenia3D.js`): siatka bez dziur w danych, właściwa strona ścian, materiał buduje się w Node, front budowy.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { lights } from 'three/tsl';
import { geometriaTrasy } from '../src/game/cityBuilder/trasaPolaczen.js';
import { siatkaPolaczenia, utworzPolaczenia3D } from '../dema/budowa-miasta/polaczenia3D.js';

const wys = (x, y) => 0.04 * x + 2 * Math.sin(y / 60), zajete = (x) => (x > 180 && x < 206 ? 'droga' : x > 300 && x < 360 ? 'strefa' : '');
const G = (rodzaj) => geometriaTrasy({ id: 'a', rodzaj, p: [[0, 0], [260, 40], [700, 300]] }, { wys, zajete });

for (const rodzaj of ['linia', 'rury']) test(`${rodzaj}: siatka ma całe dane, ściany patrzą na zewnątrz, kształt mieści się przy trasie`, () => {
  const g = G(rodzaj); assert.equal(g.blad, null);
  const { geometria: q, srodek } = siatkaPolaczenia(g), P = q.getAttribute('position').array, N = q.getAttribute('normal').array, I = q.index.array;
  for (const n of ['position', 'normal', 'cz', 'kotw']) assert.ok(q.getAttribute(n).array.every(Number.isFinite), n);
  assert.ok(I.length / 3 < 60 * 700, `trójkątów: ${I.length / 3}`);
  let zle = 0, ile = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], u = [0, 1, 2].map((d) => P[b + d] - P[a + d]), v = [0, 1, 2].map((d) => P[c + d] - P[a + d]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], pole = Math.hypot(...n);
    if (pole < 1e-5) continue;
    ile++; if (n[0] * (N[a] + N[b] + N[c]) + n[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + n[2] * (N[a + 2] + N[b + 2] + N[c + 2]) <= 0) zle++;
  }
  assert.equal(zle, 0, `odwróconych ścian: ${zle} z ${ile}`);
  for (let i = 0; i < P.length; i += 3) { const x = P[i] + srodek[0], y = P[i + 1] + srodek[1], z = P[i + 2]; assert.ok(z > wys(x, y) - 8 && z < wys(x, y) + 60); }
});

test('materiał buduje się, front budowy należy do połączenia i przeżywa zmianę kształtu', () => {
  const O = utworzPolaczenia3D(), r = new THREE.WebGPURenderer({ canvas: { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } } });
  r.hasFeature = () => false;
  O.ustaw('a', G('linia')); O.ustawFront('a', 120); O.ustaw('a', G('linia')); O.ustaw('b', G('rury'));
  const [, a, b] = O.grupa.children.slice().sort((p, q) => (p.name.includes('__') ? -1 : p.name < q.name ? -1 : 1));
  assert.equal(a.userData.front, 120); assert.ok(b.userData.front > 1e6); assert.deepEqual(O.lista(), ['a', 'b']);
  const w = r.backend.createNodeBuilder(a, r); w.material = w.context.material = a.material; w.scene = new THREE.Scene(); w.camera = new THREE.PerspectiveCamera(); w.lightsNode = lights([]); w.build();
  const kod = w.vertexShader + w.fragmentShader; assert.doesNotMatch(kod, /\bNaN\b|Infinity|undefined/); assert.match(w.vertexShader, /kotw/);
  assert.equal(O.usun('a'), true); assert.equal(O.usun('a'), false);
});
