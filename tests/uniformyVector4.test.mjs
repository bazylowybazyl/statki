// Zmiana samej czwartej składowej uniformu Vector4 trafia do bufora (three gubiło ją do r187: porównanie z `offset + 4`; grunt pod
// okrętem trzymał wtedy stary cień). Klasy three prosto ze źródeł, bez karty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector4 } from 'three/webgpu';
import UniformsGroup from '../node_modules/three/src/renderers/common/UniformsGroup.js';

const pole = (v, offset = 0) => ({ isVector4Uniform: true, boundary: 16, itemSize: 4, offset, index: 0, getValue: () => v, getType: () => 'vec4' });

test('zmiana samego w trafia do bufora, a bez zmian nic się nie wysyła', () => {
  const v = new Vector4(2, 0, 0, 1), g = new UniformsGroup('object');
  g.addUniform(pole(v));
  g.addUniform(pole(new Vector4(0, 0, 0, 0), 4));
  assert.ok(g.updateByType(g.uniforms[0]));
  assert.equal(g.buffer[3], 1);
  v.w = 0;
  assert.equal(g.updateByType(g.uniforms[0]), true);
  assert.equal(g.buffer[3], 0);
  assert.equal(g.updateByType(g.uniforms[0]), false);
});
