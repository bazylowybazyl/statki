import './helpers/bezKarty.mjs';
import { readFileSync } from 'node:fs'; import { test } from 'node:test'; import assert from 'node:assert/strict';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';

const A = atrapaGpu(), THREE = await import('three/webgpu'), T = await import('three/tsl');
const { utworzMaterialGruntu } = await import('../src/3d/miasto/gruntMiasta3D.js'), { teksturyUlicy, wezlyUlicy, WARSTWY_ULICY } = await import('../src/3d/miasto/ulica.tsl.js'), { RODZAJE } = await import('../src/game/cityPlan/grunt/przekroje.js');
const opis = JSON.parse(readFileSync('assets/miasto/ulica.json', 'utf8')), plik = readFileSync('assets/miasto/ulica.bin'), dane = plik.buffer.slice(plik.byteOffset, plik.byteOffset + plik.length);

test('plik tekstur: warstwy w kolejności materiału, komplet mipmap, mieści się w 40 MB', () => {
  assert.deepEqual(opis.warstwy.map((w) => w.nazwa), Object.keys(WARSTWY_ULICY)); assert.deepEqual(Object.values(WARSTWY_ULICY).map((w) => w.nr), opis.warstwy.map((_, i) => i));
  assert.equal(opis.spis.length, 2 * (Math.log2(opis.bok) + 1)); let od = 0;
  for (const [, m, a, ile] of opis.spis) { assert.equal(a, od); assert.equal(ile, Math.max(1, (opis.bok >> m) / 4) ** 2 * 16 * opis.warstwy.length); od += ile; }
  assert.equal(od, plik.length); assert.ok(od < 40 * 1048576);
});
test('WGSL ulicy: dwa nowe próbniki, próbki tylko z gradientem, wspólne zmienne three przed gałęziami', async () => {
  const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init(); const ile = (c, r) => (c.match(r) || []).length;
  const kod = (ulica) => {
    let m;
    if (ulica) { const P = T.attribute('pow', 'vec4'), w = wezlyUlicy({ tekstury: ulica, P, NC: T.attribute('noc', 'vec4'), kod: Object.fromEntries(RODZAJE.map((n, k) => [n, k])), pozycja: T.positionWorld, stara: T.vec3(0.2), staraSz: T.float(0.9), hasz21: (q) => T.fract(T.dot(q, T.vec2(12.9, 78.2))), szum: (q) => T.fract(q.x) }); m = new THREE.MeshStandardNodeMaterial(); m.colorNode = w.barwa; m.roughnessNode = w.szorstkosc; m.normalNode = w.normalna; }
    else m = utworzMaterialGruntu({ rodzaje: RODZAJE }).material;
    const g = new THREE.BufferGeometry(); for (const [n, s] of [['position', 3], ['normal', 3], ['pow', 4], ['noc', 4]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * s), s));
    const L = new THREE.DirectionalLight(), scena = new THREE.Scene(); scena.add(L); const b = renderer.backend.createNodeBuilder(new THREE.Mesh(g, m), renderer); Object.assign(b, { material: m, scene: scena, camera: new THREE.PerspectiveCamera(), lightsNode: T.lights([L]) }); b.context.material = m; b.build(); return b.fragmentShader;
  };
  const dawny = kod(null), nowy = kod(teksturyUlicy(opis, dane));
  assert.equal(ile(nowy, /: sampler/g), ile(dawny, /: sampler/g) + 2);
  const wlasne = ile(nowy, /textureSampleGrad\(/g); assert.ok(wlasne >= 16 && wlasne <= 34, `próbek ${wlasne}`);
  const wspolne = new Set([...nowy.matchAll(/var(?:<private>)? (\w+)\s*:/g)].map((q) => q[1]).filter((n) => !/^(nodeVar|ul)/.test(n))), widziane = new Set(); let g0 = 0;
  for (const l of nowy.slice(nowy.indexOf('fn main(')).split('\n')) { const cel = l.match(/^\s*(\w+)\s*=[^=]/)?.[1]; if (wspolne.has(cel) && !widziane.has(cel)) { widziane.add(cel); assert.equal(g0, 1, `${cel} pierwszy raz w gałęzi`); } for (const z of l) g0 += z === '{' ? 1 : z === '}' ? -1 : 0; }
});
test('wysokości lica krawężnika w materiale zgadzają się z siatką dróg i osiedli', async () => {
  const { WYS } = await import('../src/game/cityPlan/grunt/przekroje.js'), { WYS_OSIEDLA } = await import('../src/game/cityBuilder/osiedleSiatka.js'), zrodlo = readFileSync('src/3d/miasto/ulica.tsl.js', 'utf8');
  const para = (n) => new RegExp(`${n} = mix\\(float\\(([\\d.]+)\\), ([\\d.]+)`).exec(zrodlo).slice(1).map(Number);
  assert.deepEqual(para('zDol'), [WYS.jezdnia, WYS_OSIEDLA.jezdnia]); assert.deepEqual(para('zGora'), [WYS.chodnik, WYS_OSIEDLA.chodnik]);
});
