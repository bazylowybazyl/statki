import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { Fn, float, positionLocal, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { parametryFal, swiatloWody, wysokoscFali } from '../dema/planeta-seamless/woda.js';
import { Ocean } from '../src/3d/ocean/ocean.js';
import { cienPokrycia } from '../dema/planeta-seamless/roslinnosc.js';
import { ustawPolozenie } from '../dema/planeta-seamless/planeta.js';
import { SKALE } from '../src/game/planeta21/pole.js';

test('rzeka: przesunięcie oka o centymetry nie przesuwa pasm piany przy utracie cyfr w f32', () => {
  const p = { w: 2048, h: 1024, R: 5675000 }, krok = Math.PI * p.R / p.h;
  const wektor = () => uniform(new T.Vector3());
  const u = { Z: wektor(), E: wektor(), N: wektor(), sun: wektor(), cell: wektor(),
    faza: SKALE.map(wektor), wezel: SKALE.map(wektor), poprawkaNurtu: uniform(new T.Vector2()) };
  const sun = new T.Vector3(1, 0, 0);
  for (const lon of [0.63, -0.02, 2 * Math.PI - 0.000001]) for (const d of [-0.071, 0, 0.03]) {
    const lat = 0.335 + d / p.R, kat = lon + d / p.R;
    const r = p.R * Math.cos(lat);
    ustawPolozenie(p, u, kat, lat, { x: -r * Math.cos(kat), y: p.R * Math.sin(lat), z: r * Math.sin(kat) }, sun);
    for (const os of ['x', 'y']) {
      const xy = u.cell.value[os], korekta = Math.fround(u.poprawkaNurtu.value[os]);
      assert.ok(Math.abs((Math.fround(xy) - xy) * krok + korekta) < 1e-6);
    }
  }
});

// Obie pozycje F2 muszą działać w jednym materiale i korzystać z jednej
// tekstury drobnych fal. Ten test obejmuje też obie ścieżki lustra FFT.
function material(rzeka) {
  const renderer = new T.WebGPURenderer({ canvas: { width: 1, height: 1 } });
  renderer.hasFeature = () => false;
  const m = new T.MeshBasicNodeMaterial(), mapa = new T.DataTexture(new Uint8Array(4), 1, 1);
  mapa.minFilter = T.LinearMipmapLinearFilter;
  mapa.magFilter = T.LinearFilter;
  const ocean = new Ocean({ addFxStep() {} });
  const u = { ladowisko: { ocean: ocean.kod, rzeka }, fale: parametryFal(), czas: uniform(0), wys: uniform(10),
    E: vec3(1, 0, 0), N: vec3(0, 1, 0), Z: vec3(0, 0, 1), sun: vec3(0, 0.6, 0.8) };
  const podstawa = cienPokrycia(u, 112, [0.105, 1.16]);
  const v = { delta: positionLocal, pos: positionLocal, lod: vec4(0), warunki: vec4(10, 0.4, 0.8, -0.003),
    cien: float(0), nurt: vec4(0.6, 0.8, 0.01, 0.007), koryto: vec4(positionLocal.xy, 0.83, 1) };
  const h = float(10), nurt = float(-0.003), piksel = uniform(0.05), krok = 17411;
  m.positionNode = Fn(() => {
    const bok = vec2(0).toVar();
    const z = wysokoscFali(u, { ...v, przyboj: float(0).toVar() }, mapa, positionLocal, u.Z, h, nurt, piksel, krok, bok);
    return positionLocal.add(vec3(bok, z));
  })();
  m.colorNode = Fn(() => {
    const n = vec3(0).toVar();
    const kolor = swiatloWody(u, { ...v, przyboj: float(0) }, mapa, {
      h, nurt, piksel, krok, pion: u.Z, dir: u.Z, ray: u.Z.negate(), promien: vec3(1), cien: float(1),
      slonce: float(0.8), dal: float(0), plamy: float(0), dx: u.E, dy: u.N, atmosfera: () => vec3(1),
      podstawa, pokrycie: podstawa.probkuj(v.pos), stokFali: uniform(new T.Vector3()).setName('stokTrafien'), naFali: n
    });
    return kolor.mul(n.z);
  })();
  const b = renderer.backend.createNodeBuilder(new T.Mesh(new T.PlaneGeometry(), m), renderer);
  b.material = b.context.material = m;
  b.scene = new T.Scene();
  b.camera = new T.PerspectiveCamera();
  b.build();
  return [b.vertexShader, b.fragmentShader];
}

test('rzeka: przełącznik steruje geometrią i światłem bez nowych samplerów ani utraty fal po trafieniu', () => {
  const gra = material({ wl: uniform(1).setName('wlaczRzeke'), g: 9.80665 });
  const baza = material(null);
  for (const [i, kod] of gra.entries()) {
    assert.doesNotMatch(kod, /NaN|undefined|Infinity/);
    assert.match(kod, /wlaczRzeke/);
    assert.match(kod, /inverseSqrt/);
    // Widmo, FFT, a w pikselu również istniejąca mapa kamieni.
    assert.equal(kod.match(/: sampler\b/g)?.length, 2 + i);
    assert.equal(kod.match(/texture_2d<f32>/g)?.length, 1 + i);
    assert.equal(kod.match(/texture_2d_array<f32>/g)?.length, 1);
    assert.equal(kod.match(/: sampler\b/g)?.length, baza[i].match(/: sampler\b/g)?.length);
    assert.doesNotMatch(kod, /textureSample\(/, 'rozbieżne gałęzie potrzebują jawnego LOD lub gradientu');
    assert.doesNotMatch(baza[i], /wlaczRzeke/);
  }
  assert.match(gra[1], /stokTrafien/);
});
