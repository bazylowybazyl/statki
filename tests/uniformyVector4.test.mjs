// three r183 gubi zmianę samej czwartej składowej uniformu Vector4 (`UniformsGroup.updateVector4`, `offset + 4`).
// Core3D poprawia prototyp przy pierwszej grupie uniformów. Klasy three prosto ze źródeł, bez karty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector4 } from 'three/webgpu';
import UniformsGroup from '../node_modules/three/src/renderers/common/UniformsGroup.js';
import { Core3D } from '../src/3d/core3d.js';

const pole = v => ({ isVector4Uniform: true, boundary: 16, itemSize: 4, offset: 0, index: 0, getValue: () => v, getType: () => 'vec4' });
function grupa(v) {
  const g = new UniformsGroup('object');
  g.addUniform(pole(v));
  const obok = pole(new Vector4(0, 0, 0, 0));
  obok.offset = 4;
  g.addUniform(obok);
  return g;
}
const w = g => g.buffer[3];

test('zmiana samego w trafia do bufora po poprawce Core3D, a bez niej ginie', () => {
  const v = new Vector4(0, 0, 0, 1), przed = grupa(v);
  przed.updateByType(przed.uniforms[0]);
  // Pierwszy zapis też się gubi, dopóki x, y i z są zerami jak świeży bufor.
  v.set(2, 0, 0, 1);
  assert.ok(przed.updateByType(przed.uniforms[0]));
  assert.equal(w(przed), 1);
  v.w = 0;
  assert.equal(przed.updateByType(przed.uniforms[0]), false, 'błąd three nadal jest: gdy zniknie, poprawka jest zbędna');
  assert.equal(w(przed), 1);

  class Wiazania { _update(g) { return g.bindings.map(b => b.updateByType(b.uniforms[0])); } }
  const renderer = { _bindings: new Wiazania() };
  Core3D._fixVector4Uniforms(renderer);
  assert.deepEqual(renderer._bindings._update({ bindings: [przed] }), [true]);
  assert.equal(w(przed), 0);
  assert.ok(!Object.hasOwn(renderer._bindings, '_update'), 'zaczep znika po pierwszym użyciu');
  assert.deepEqual(renderer._bindings._update({ bindings: [przed] }), [false], 'bez zmian nic się nie wysyła');
  v.set(1, 2, 3, 4);
  assert.deepEqual(renderer._bindings._update({ bindings: [przed] }), [true]);
  assert.deepEqual([...przed.buffer.slice(0, 4)], [1, 2, 3, 4]);
  // Drugi renderer nie owija prototypu po raz drugi.
  const proto = UniformsGroup.prototype.updateVector4, drugi = { _bindings: new Wiazania() };
  Core3D._fixVector4Uniforms(drugi);
  drugi._bindings._update({ bindings: [grupa(new Vector4())] });
  assert.equal(UniformsGroup.prototype.updateVector4, proto);
});
