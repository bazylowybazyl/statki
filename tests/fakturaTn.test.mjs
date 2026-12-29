import './helpers/bezKarty.mjs';
import { readFileSync } from 'node:fs'; import { test } from 'node:test'; import assert from 'node:assert/strict';
import { BOK, ILE_WARSTW, MIPY, WARSTWY, wypiekFaktury } from '../dema/budowa-miasta/fakturaTnWypiek.js';

const M = wypiekFaktury(), kanal = (nr, m, c) => { const b = BOK >> m, o = nr * b * b * 4, out = new Float64Array(b * b); for (let i = 0; i < out.length; i++) out[i] = M[m][o + i * 4 + c]; return out; };
const srednia = (a) => a.reduce((s, v) => s + v, 0) / a.length, powierzchnie = Object.entries(WARSTWY).filter(([n]) => n !== 'brud');

test('wypiek: komplet mipmap, mieści się w pamięci, za każdym razem ten sam', () => {
  assert.equal(M.length, MIPY); M.forEach((d, m) => assert.equal(d.length, (BOK >> m) ** 2 * 4 * ILE_WARSTW));
  assert.ok(M.reduce((s, d) => s + d.length, 0) < 9 * 1048576);
  assert.deepEqual(wypiekFaktury()[3], M[3]);
});
test('z daleka zostaje dawna barwa i płaska normalna', () => {
  for (const [n, { nr }] of powierzchnie) {
    assert.ok(Math.abs(srednia(kanal(nr, 0, 2)) - 128) < 1, `${n}: średnia barwa ${srednia(kanal(nr, 0, 2))}`);
    for (const c of [0, 1, 2]) assert.ok(Math.abs(kanal(nr, MIPY - 1, c)[0] - 128) <= 1, `${n}: najmniejsza mipmapa, kanał ${c}`);
  }
  const plik = readFileSync(new URL('../dema/budowa-miasta/fakturaTn.js', import.meta.url), 'utf8'), plamy = Number(/SREDNIA_PLAM = ([\d.]+)/.exec(plik)[1]);
  assert.ok(Math.abs(M[MIPY - 1][WARSTWY.brud.nr * 4 + 1] / 255 - plamy) < 0.005, 'SREDNIA_PLAM zgodna z wypiekiem');
});
test('kafel nie ma szwu: różnica przez krawędź jak w środku', () => {
  for (const [n, { nr }] of Object.entries(WARSTWY)) for (const c of [0, 1, 2, 3]) {
    // pary sąsiednich kolumn i wierszy: para na szwie ma być zwykła, nie największa z wyraźną przewagą
    const a = kanal(nr, 0, c), kol = (i) => { let s = 0; for (let j = 0; j < BOK; j++) s += Math.abs(a[j * BOK + i] - a[j * BOK + (i + 1) % BOK]); return s / BOK; }, wiersz = (j) => { let s = 0; for (let i = 0; i < BOK; i++) s += Math.abs(a[j * BOK + i] - a[((j + 1) % BOK) * BOK + i]); return s / BOK; };
    for (const f of [kol, wiersz]) { const w = Array.from({ length: BOK - 1 }, (_, k) => f(k)); assert.ok(f(BOK - 1) <= Math.max(...w) * 1.1 + 0.3, `${n} kanał ${c}: szew ${f(BOK - 1).toFixed(2)}, najwięcej ${Math.max(...w).toFixed(2)}`); }
  }
});
test('nierówności, które giną w mipmapie, przechodzą do szorstkości', () => {
  const s = [0, 3, 6].map((m) => srednia(kanal(WARSTWY.zwir.nr, m, 3)));
  assert.ok(s[1] > s[0] + 5 && s[2] >= s[1], `żwir: ${s.map((v) => v.toFixed(1))}`);
  const x = kanal(WARSTWY.metal.nr, 0, 0), y = kanal(WARSTWY.metal.nr, 0, 1), roz = (a) => srednia(a.map((v) => Math.abs(v - 128)));
  assert.ok(roz(y) > 4 * roz(x), 'rysy metalu idą wzdłuż u');
});

// Wspólny węzeł three (`positionViewDirection`, `normalView`…) zapisuje się w WGSL przy pierwszym użyciu. Gdy pada ono w `If` faktury,
// poza gałęzią zostaje zero i model światła wybiela wszystko, czego faktura nie liczy.
test('WGSL: wspólne zmienne three są policzone przed gałęziami faktury', async () => {
  const { atrapaGpu } = await import('./helpers/atrapaGpu.mjs'), A = atrapaGpu(), THREE = await import('three/webgpu'), T = await import('three/tsl');
  const { fakturaTn } = await import('../dema/budowa-miasta/fakturaTn.js');
  const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init();
  const R = Object.fromEntries(['okladzina', 'wneka', 'grafit', 'zloto', 'okno', 'okno-klatka', 'dach', 'nawierzchnia', 'urzadzenia', 'plama', 'pasy'].map((n, k) => [n, k]));
  const dane = T.varying(T.attribute('dane', 'vec4'), 'vDane'), F = fakturaTn({ R, rola: dane.x, ziarno: dane.y, par: T.vec3(dane.z), pL: T.varying(T.positionGeometry, 'vPL'), uv: T.varying(T.attribute('uv', 'vec2'), 'vUV'), ao: dane.w });
  const m = new THREE.MeshStandardNodeMaterial(), pow = F.powierzchnia(T.vec4(0.5)); m.colorNode = T.vec4(pow.rgb, 1); m.roughnessNode = pow.a; m.metalnessNode = F.metal(T.float(0)); m.normalNode = F.normalna(T.normalView);
  const g = new THREE.BufferGeometry(); for (const [n, s] of [['position', 3], ['normal', 3], ['uv', 2], ['dane', 4]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * s), s));
  const L = new THREE.DirectionalLight(), scena = new THREE.Scene(); scena.add(L);
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(g, m), renderer); Object.assign(b, { material: m, scene: scena, camera: new THREE.PerspectiveCamera(), lightsNode: T.lights([L]) }); b.context.material = m; b.build();
  const kod = b.fragmentShader, wspolne = [...kod.matchAll(/var(?:<private>)? (\w+)\s*:/g)].map((q) => q[1]).filter((n) => !/^(nodeVar|fk|tn)/.test(n));
  assert.ok(wspolne.includes('positionViewDirection') && kod.includes('textureSampleGrad'));
  let g0 = 0; const widziane = new Set();
  for (const l of kod.slice(kod.indexOf('fn main(')).split(/\n/)) {
    const cel = l.match(/^\s*(\w+)\s*=[^=]/)?.[1];
    if (cel && wspolne.includes(cel) && !widziane.has(cel)) { widziane.add(cel); assert.equal(g0, 1, `${cel} pierwszy raz w gałęzi`); }
    for (const z of l) g0 += z === '{' ? 1 : z === '}' ? -1 : 0;
  }
  assert.ok(widziane.has('positionViewDirection'));
});
