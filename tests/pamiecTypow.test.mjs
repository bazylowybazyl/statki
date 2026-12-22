// Pamięć typów węzłów TSL (`src/3d/tsl/pamiecTypow.js`): ten sam kod WGSL co bez niej, a pytań o typ jest liniowo wiele.
// Liczymy wywołania, nie czas ściany (reguła `webgpu-tsl`, pułapka 40).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.env.PAMIEC_TYPOW) {
  const THREE = await import('three/webgpu');
  const { Fn, If, clamp, cross, dot, float, instancedArray, instanceIndex, int, length, mix, positionLocal, select, smoothstep, uniform, uniformArray, uv, vec2, vec3, vec4 } = await import('three/tsl');
  // pytania docierające do three, czyli te, na które pamięć nie odpowiedziała
  let pytan = 0;
  for (const K of new Set(Object.values(THREE))) {
    const p = typeof K === 'function' && K.prototype;
    if (!p || !(p instanceof THREE.Node || K === THREE.Node) || !Object.hasOwn(p, 'getNodeType')) continue;
    const f = p.getNodeType;
    p.getNodeType = function (...a) { pytan++; return f.apply(this, a); };
  }
  if (process.env.PAMIEC_TYPOW === 'z') await import('../src/3d/tsl/pamiecTypow.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const u = uniform(new THREE.Vector4(1, 2, 3, 4)), tab = uniformArray([new THREE.Vector4(), new THREE.Vector4()]), buf = instancedArray(16, 'vec4');
  // podgraf użyty dwa razy na każdym piętrze: bez pamięci 2^n pytań
  const wieza = (v, n) => { let a = v; for (let i = 0; i < n; i++) a = i % 3 === 2 ? select(a.x.greaterThan(0.1), a, a.zyx) : i % 3 ? mix(a, cross(a, a.yzx), 0.5) : a.mul(a).add(0.1); return a; };
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.positionNode = positionLocal.add(wieza(positionLocal, 9).mul(0.01));
  mat.colorNode = Fn(() => {
    const c = vec3(0).toVar();
    If(uv().x.greaterThan(u.x), () => { c.assign(wieza(vec3(uv(), u.y), 12)); }).Else(() => { c.addAssign(tab.element(int(uv().y.mul(2))).xyz); });
    return vec4(c.mul(smoothstep(0, 1, length(vec2(dot(c, c), clamp(u.z, 0, 1))))), 1);
  })();
  const jadro = Fn(() => { buf.element(instanceIndex).assign(vec4(wieza(vec3(float(instanceIndex)), 12), 1)); })().compute(16);
  const kod = [];
  for (const o of [new THREE.Mesh(new THREE.PlaneGeometry(), mat), jadro]) {
    const b = renderer.backend.createNodeBuilder(o, renderer);
    if (o.material) { b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); }
    b.build();
    kod.push(b.vertexShader, b.fragmentShader, b.computeShader);
  }
  // numery buforów zależą od liczby węzłów w procesie, nie od pamięci
  console.log(JSON.stringify({ kod, pytan }));
} else {
  const przebieg = (tryb) => {
    const r = spawnSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url)], { env: { ...process.env, PAMIEC_TYPOW: tryb, NODE_TEST_CONTEXT: '' }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout.trim().split('\n').at(-1));
  };
  test('pamięć typów nie zmienia ani znaku WGSL, a pytań o typ jest wielokrotnie mniej', () => {
    const bez = przebieg('bez'), z = przebieg('z');
    assert.deepEqual(z.kod, bez.kod);
    assert.ok(z.kod.filter(Boolean).every((k) => k.length > 500));
    assert.ok(z.pytan * 4 < bez.pytan, `${z.pytan} wobec ${bez.pytan}`);
  });
}
