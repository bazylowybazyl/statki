import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { createHaloRingLayout } from '../src/3d/haloRing/haloRingLayout.js';
import { HALO_EARTH_GAME_GEOMETRY, haloPortSites } from '../src/3d/haloRing/haloRingConfig.js';
import { createHaloUniforms } from '../src/3d/haloRing/haloRingUniforms.js';
import { MiastoTerraNovy } from '../src/3d/haloRing/terraNova/miasto.js';
import { Partia } from '../src/3d/haloRing/terraNova/partia.js';
import { Podszycie } from '../src/3d/haloRing/terraNova/podszycie.js';
import { poleTerenu, rezerwacje, rozpakujTeren } from '../src/3d/haloRing/terraNova/teren.js';
import { kwartaly } from '../src/3d/haloRing/terraNova/kwartaly.js';
import { utworzGrunt } from '../src/3d/haloRing/terraNova/grunt.js';

const layout = createHaloRingLayout(HALO_EARTH_GAME_GEOMETRY);
const L = layout.circumference, W = layout.floor.length;
test('Terra Nova — przesunięcie kadru wysyła wyłącznie zmienione sloty, również przy zamianie LOD', () => {
  const a = new THREE.StorageBufferAttribute(400 * 2, 4), sloty = new Uint32Array(200);
  const partie = [0, 1].map(i => new Partia('test', new THREE.BoxGeometry(), null, 8, 200, a, i * 1600, sloty));
  const seria = (numer, ile) => {
    const r = new Float32Array(ile * 8);
    r.numer = numer;
    for (let k = 0; k < ile; k++) r[k * 8] = numer + k;
    return r;
  };
  const x = seria(0, 2), y = seria(2, 158), z = seria(160, 40);
  function kadr(blisko, daleko = []) {
    const serie = [blisko, daleko];
    for (const [i, p] of partie.entries()) {
      p.zacznij();
      for (const s of serie[i]) assert.ok(p.dopisz(s));
    }
    for (const p of partie) p.zwolnij();
    for (const [i, p] of partie.entries()) {
      assert.equal(p.zakoncz(), serie[i].reduce((n, d) => n + d.length / 8, 0));
      for (const d of serie[i]) for (let j = 0; j < d.length; j += 8) {
        const slot = sloty[d.numer + j / 8];
        assert.ok(slot < p.n);
        assert.equal(p.dane[slot * 8], d[j]);
      }
    }
    const rozmiar = a.updateRanges.reduce((s, zakres) => s + zakres.count * 4, 0);
    a.clearUpdateRanges();
    return rozmiar;
  }
  assert.equal(kadr([x, y, z]), 200 * 32);
  assert.equal(kadr([z, x, y]), 0);
  assert.equal(kadr([y, z]), 2 * 32);
  assert.equal(kadr([y, z], [x]), 2 * 32);
  kadr([z, x], [y]);
  kadr([y], [z, x]);
  kadr([], []);
  kadr([x, y, z]);
});

test('Terra Nova — styk pni z gruntem zawija się na szwie i znika po odejściu od drzew', () => {
  const pole = new Podszycie(L, null);
  const dane = new Float32Array(24);
  dane[0] = L - 1;
  dane[4] = 8;
  dane[12] = -2;
  dane[16] = 9;
  const b = { dane, od: 160, n: 2, przybylo: 2 };
  pole.aktualizuj(b, 0);
  assert.deepEqual([...pole.a.array.filter(Boolean)], [43]);
  const v = pole.a.version;
  b.przybylo = 0;
  pole.aktualizuj(b, 2);
  assert.equal(pole.a.version, v);
  b.n = 0;
  pole.aktualizuj(b, 2);
  assert.ok(pole.a.version > v);
  assert.ok(!pole.a.array.some(Boolean));
  pole.indeks.dispose();
});

test('Terra Nova zachowuje przekrój, płyty portów, korytarze tranzytów, kopuły i szew zerowy', () => {
  assert.deepEqual([layout.width, layout.radii.max - layout.radii.min, W], [9000, 3500, 8400]);
  const wysokosci = rozpakujTeren(new Uint16Array([0x3c00, 0x4000, 0x4200, 0xc800]), 2, 2);
  assert.deepEqual([...wysokosci], [1, 2, 3, -8]);
  for (const k7 of [true, false]) {
    const zajete = rezerwacje(layout, [], [{ theta: 0, t: 7123, r: 111 }], k7);
    const { teren, wolne } = poleTerenu({ L, W, w: 2, h: 2, wysokosci, zajete });
    assert.equal(teren(0, W / 4), 1.5);
    assert.equal(teren(L, W / 4), 1.5);
    assert.equal(teren(-L / 4, 3 * W / 4), -8);
    assert.ok(!wolne(L - 5, 7123, 10));
    assert.ok(!wolne(L - 192, 7123, 1), 'wejście w kołnierzu kopuły');
    for (const p of haloPortSites(layout.radii.floorMid)) {
      const t = (p.zMin + p.zMax) / 2 - layout.z.botIn;
      assert.equal(wolne(p.theta * layout.radii.floorMid, t, 3), !k7 && p.kind !== 'transit', p.kind);
    }
  }
});

test('Terra Nova — trzy grafy WGSL, te same pozycje i wysokości w trzech LOD, odcięcie horyzontu', () => {
  const renderer = new THREE.WebGPURenderer({ canvas: { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } } });
  renderer.hasFeature = () => false;
  const a = kwartaly({ L, W, katalog: [{ dl: 52, gl: 26, h: 123 }], sektory: layout.sectors });
  for (const s of [13, L / 2]) {
    a.dom({ s, t: W / 2, kat: 0.1, model: 0, h: 7 });
    a.bryla(s, W / 2, 4, 0, 52, 26, 3, 0, 2, 0xff8800, 0);
  }
  const grunt = utworzGrunt({ teren: () => 6, wolne: () => true, katalog: [], bryla: a.bryla });
  grunt({ typ: 'plac', s: 225, t: W / 2, h: 12, dol: 6, dl: 98, gl: 86, kat: 0, forum: true });
  const p = a.zamknij();
  const miasto = new MiastoTerraNovy(layout, createHaloUniforms(layout), p, {
    dane: new Float32Array(400), atlas: new THREE.DataTexture(new Uint8Array(16), 2, 2)
  });
  const kadry = new THREE.Frustum();
  for (const f of kadry.planes) f.constant = 100000;
  const oko = new THREE.Vector3();
  for (const [lod, d] of [[2, 400], [1, 1700], [0, 8200]]) {
    oko.set(layout.radii.floorMid + d, 0, 0);
    miasto.update(oko, 0.001, kadry);
    assert.equal(miasto.stats.widoczne, 1);
    assert.equal(miasto.stats.lod[lod], 1);
    const dane = miasto.partie[lod].dane;
    assert.deepEqual([dane[0], dane[1], dane[2], dane[5]], [13, W / 2, 7, 123]);
  }
  oko.set(layout.radii.floorMid + 17000, 0, 0);
  miasto.update(oko, 0.001, kadry);
  const g = miasto.meshes[3].geometry, inst = miasto.partie[3];
  let najwyzszy = 0;
  for (let k = 0; k < g.instanceCount * inst.krok; k += inst.krok) {
    najwyzszy = Math.max(najwyzszy, inst.dane[k + 2] + inst.dane[k + 6]);
  }
  assert.equal(najwyzszy, 12 + 218, 'również przy 0,059 px/m pozostaje cała korona Forum');
  assert.equal(new Set(miasto.meshes.map(o => o.material)).size, 3);
  for (const mesh of [miasto.meshes[0], miasto.meshes[3], miasto.meshes[4]]) {
    const b = renderer.backend.createNodeBuilder(mesh, renderer);
    b.material = mesh.material;
    b.context.material = mesh.material;
    b.scene = new THREE.Scene();
    b.camera = new THREE.PerspectiveCamera();
    b.build();
    assert.match(b.fragmentShader, /haloSunVisibility/);
    assert.match(b.fragmentShader, /texture_2d_array/);
    assert.match(b.vertexShader, /iTnBaza/);
    assert.doesNotMatch(b.vertexShader + b.fragmentShader, /NaN|undefined/);
  }
  miasto.dispose();
});
