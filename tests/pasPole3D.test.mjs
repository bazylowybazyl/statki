// Pas asteroid jako POLE 3D (nowa gra, 2026-12-14; reguła `pas-asteroid`, „Nowa gra: pole 3D”): wysokość skały jako dana
// świata (src/game/beltVolume.js), dywan bit w bit, okno pola w perspektywie, odsiew bryłą widoku, grafy materiałów w Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  wysokoscSkalyPasa, ustawGruboscPasa, slonceSkalyWysokosc, stanPasa, zasiegWysokosciPasa, poleObjetosci, beltPlayZOrVolume, beltBackZOrVolume,
  GRUBOSCI_PASA, TRYBY_PASA, GRUBOSC_PASA_GRY, PRZYCIECIE, MNOZNIK_PASMA
} from '../src/game/beltVolume.js';
import { beltPlayZ } from '../src/game/beltPlayZ.js';
import { AsteroidBeltField, BELT_BAND } from '../src/game/asteroidBeltField.js';
import { View3D } from '../src/game/view3D.js';
import { rockPx3D } from '../src/3d/asteroids/rockLayers.js';

// Prawdziwe skały pola (gęste miejsce pasa głównego — szczyt pola) ze wszystkich pasm.
function skalyPola() {
  const field = new AsteroidBeltField({ origin: { x: 6e6, y: 6e6 }, auToWorld: 42253.52 });
  const pk = field.familyPeaks()[0];
  const out = [];
  for (let b = 0; b < field.bands.length; b++) {
    const band = field.bands[b];
    for (const oct of band.octaves) {
      const cs = oct.cell;
      const cx = Math.floor(pk.x / cs), cy = Math.floor(pk.y / cs);
      for (let dy = -2; dy <= 2 && out.length < 40000; dy++) for (let dx = -2; dx <= 2; dx++) out.push(...field.cellRocks(b, oct.k, cx + dx, cy + dy));
    }
  }
  return out;
}

test('dywan: dane jak dziś (beltPlayZ / −z), bez trybu pola', () => {
  assert.equal(stanPasa.tryb, 'dywan', 'domyślny tryb modułu — dywan (dema i inne strony bez zmian)');
  const skaly = skalyPola();
  assert.ok(skaly.length > 500, `skały pola: ${skaly.length}`);
  for (const r of skaly) {
    assert.equal(wysokoscSkalyPasa(r), null);
    assert.equal(beltPlayZOrVolume(r), beltPlayZ(r));
    assert.equal(beltBackZOrVolume(r), -r.z);
  }
  assert.equal(zasiegWysokosciPasa('dywan'), 0);
  assert.equal(poleObjetosci('dywan'), false);
});

test('pole 3D: z powtarzalne, w zakresie, rozkład symetryczny wokół z = 0, pasma tła też wokół płaszczyzny', () => {
  const skaly = skalyPola();
  for (const tryb of ['cienki', 'gruby']) {
    const T = GRUBOSCI_PASA[tryb].T;
    let suma = 0, n = 0, nad = 0, pod = 0, blisko = 0;
    const naPasmo = new Map();
    for (const r of skaly) {
      const z = wysokoscSkalyPasa(r, tryb);
      assert.equal(z, wysokoscSkalyPasa({ ...r }, tryb), 'ta sama skała — to samo z');
      const lim = PRZYCIECIE * T * MNOZNIK_PASMA[r.band];
      assert.ok(Math.abs(z) <= lim + 1e-9, `|z| ${z} ≤ ${lim}`);
      assert.ok(Math.abs(z) <= zasiegWysokosciPasa(tryb));
      suma += z; n++;
      if (z > 0) nad++; else pod++;
      if (Math.abs(z) < 0.42 * T) blisko++;
      const p = naPasmo.get(r.band) || { nad: 0, pod: 0 };
      if (z > 0) p.nad++; else p.pod++;
      naPasmo.set(r.band, p);
    }
    const srednia = suma / n;
    assert.ok(Math.abs(srednia) < 0.06 * T, `${tryb}: średnie z ${srednia.toFixed(0)} blisko 0 (T ${T})`);
    assert.ok(Math.abs(nad - pod) / n < 0.08, `${tryb}: nad ${nad} / pod ${pod}`);
    assert.ok(blisko / n > 0.45, `${tryb}: okręt na z = 0 leci PRZEZ pole — ${(blisko / n * 100).toFixed(0)}% skał w ±σ`);
    for (const [b, p] of naPasmo) {
      if (p.nad + p.pod < 200) continue;
      assert.ok(p.nad / (p.nad + p.pod) > 0.35 && p.pod / (p.nad + p.pod) > 0.35, `${tryb}: pasmo ${b} po obu stronach płaszczyzny (${p.nad}/${p.pod})`);
    }
  }
  // gruby grubszy niż cienki
  const r = skaly.find((q) => q.band === BELT_BAND.PLAY);
  assert.ok(zasiegWysokosciPasa('gruby') > zasiegWysokosciPasa('cienki'));
  assert.ok(r);
});

test('słońce skały z wysokością: dywan bez zmian, nad i pod gęstą warstwą jaśniej, symetrycznie, w [T, 1]', () => {
  for (const T of [0, 0.2, 0.7, 1]) {
    assert.equal(slonceSkalyWysokosc(T, -3000, 'dywan'), T);
    assert.ok(Math.abs(slonceSkalyWysokosc(T, 0, 'gruby') - (T + (1 - T) * 0.3)) < 1e-12, 'środek warstwy: podłoga 30%');
    assert.equal(slonceSkalyWysokosc(T, 5000, 'gruby'), slonceSkalyWysokosc(T, -5000, 'gruby'));
    const g = slonceSkalyWysokosc(T, 20000, 'gruby');
    assert.ok(g >= T && g <= 1);
  }
  assert.ok(slonceSkalyWysokosc(0.1, 8000, 'gruby') > slonceSkalyWysokosc(0.1, 3000, 'gruby'));
});

test('przełącznik grubości: wersja rośnie przy zmianie, zła wartość — wyjątek, tryb gry z listy', () => {
  const w0 = stanPasa.wersja;
  ustawGruboscPasa('cienki');
  assert.equal(stanPasa.wersja, w0 + 1);
  ustawGruboscPasa('cienki');
  assert.equal(stanPasa.wersja, w0 + 1, 'ten sam tryb — bez przepisania');
  assert.notEqual(beltPlayZOrVolume({ id: 12345, x: 1, y: 2, band: 0, r: 100, type: 7, sx: 1, sy: 1, sz: 1 }),
    beltPlayZ({ id: 12345, x: 1, y: 2, band: 0, r: 100, type: 7, sx: 1, sy: 1, sz: 1 }));
  assert.throws(() => ustawGruboscPasa('kopiec'));
  ustawGruboscPasa('dywan');
  assert.ok(TRYBY_PASA.includes(GRUBOSC_PASA_GRY));
});

test('okno pola w perspektywie obejmuje skały nad i pod okrętem; odsiew bryłą widoku', () => {
  // kamera zablokowana: z południa, 40° od pionu, 6000 j. od okrętu w (0, 0, 0) — układ sceny
  const d = 6000, k = 40 * Math.PI / 180;
  const eye = { x: 0, y: -d * Math.sin(k), z: d * Math.cos(k) };
  View3D.setLookAt(eye, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 50, 1600, 900, 10, 1e6);
  const zMax = zasiegWysokosciPasa('gruby');
  const b0 = View3D.groundBox(60000, { x: 0, y: 0, halfW: 0, halfH: 0 });
  const bG = View3D.groundBox(60000, { x: 0, y: 0, halfW: 0, halfH: 0 }, zMax);
  const bD = View3D.groundBox(60000, { x: 0, y: 0, halfW: 0, halfH: 0 }, -zMax);
  // bez planeZ — dawny wynik (argument domyślny)
  const b00 = View3D.groundBox(60000, { x: 0, y: 0, halfW: 0, halfH: 0 }, 0);
  assert.deepEqual(b0, b00);
  // punkt widziany w środku kadru na wysokości ±zMax leży w pudle swojej płaszczyzny
  for (const [b, z] of [[bG, zMax], [bD, -zMax]]) {
    const t = (z - eye.z) / (0 - eye.z);
    const gx = eye.x + (0 - eye.x) * t, gy = -(eye.y + (0 - eye.y) * t);
    if (t > 0) assert.ok(Math.abs(gx - b.x) <= b.halfW + 1 && Math.abs(gy - b.y) <= b.halfH + 1, `pudło na z = ${z}`);
  }
  // bryła widoku: skała nad i pod okrętem na osi widzenia — w kadrze; za kamerą i daleko w bok — nie
  const v = { ex: eye.x, ey: eye.y, ez: eye.z, fx: View3D.fwd.x, fy: View3D.fwd.y, fz: View3D.fwd.z,
    rx: View3D.right.x, ry: View3D.right.y, rz: View3D.right.z, ux: View3D.up.x, uy: View3D.up.y, uz: View3D.up.z,
    tH: Math.tan(25 * Math.PI / 180) * 16 / 9 * 1.12, tV: Math.tan(25 * Math.PI / 180) * 1.12, kH: 1, kV: 1, focal: 450 / Math.tan(25 * Math.PI / 180) };
  v.kH = Math.sqrt(1 + v.tH * v.tH); v.kV = Math.sqrt(1 + v.tV * v.tV);
  assert.ok(rockPx3D(v, 0, 0, 2000, 300) > 0, 'skała nad okrętem');
  assert.ok(rockPx3D(v, 0, 0, -2000, 300) > 0, 'skała pod okrętem');
  assert.ok(rockPx3D(v, 0, -2 * d, 2 * d, 300) < 0, 'skała za kamerą');
  assert.ok(rockPx3D(v, 40000, 0, 0, 300) < 0, 'skała daleko w bok');
  // rozmiar na ekranie = ogniskowa / głębia (ten sam wzór co shader)
  const px = rockPx3D(v, 0, 0, 0, 100);
  assert.ok(Math.abs(px - 100 * v.focal / d) < 1e-6, `px ${px}`);
});

test('kod: obraz czyta wysokość z modułu świata, materiały mają drogę pola 3D z uniformem (dawna — ×0)', () => {
  const belt = readFileSync(new URL('../src/3d/asteroids/asteroidBelt.js', import.meta.url), 'utf8');
  assert.match(belt, /this\.playZ = beltPlayZOrVolume;/);
  assert.match(belt, /zOf: beltBackZOrVolume/);
  assert.match(belt, /Core3D\.jedenSwiat === true && poleObjetosci\(\)/, 'pole 3D tylko za flagą jednego świata');
  const mat = readFileSync(new URL('../src/3d/asteroids/rockMaterial.js', import.meta.url), 'utf8');
  assert.match(mat, /view3D: uniform\(0\)/);
  assert.match(mat, /opposition: uniform\(0\)/);
  const world = readFileSync(new URL('../src/game/beltWorld.js', import.meta.url), 'utf8');
  assert.match(world, /this\.playZ = beltPlayZOrVolume;/);
});

test('grafy materiałów skał budują się w Node (WGSL z drogą pola 3D i wzmocnieniem opozycyjnym)', async () => {
  // Otoczenie pasa bez GPU — wzór tests/miningRenderTSL.test.mjs (WebGPURenderer bez init, atrapa kanwy).
  globalThis.window = globalThis.window || {};
  const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : (k in t ? t[k] : () => ({ addColorStop() {} }))), set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
  const THREE = await import('three/webgpu');
  const { LightGrid, GridLighting } = await import('../src/3d/fx/lightGrid.js');
  const { RockShapeBankGPU } = await import('../src/3d/asteroids/rockBank.js');
  const { createRockShared, RockNodeMaterial } = await import('../src/3d/asteroids/rockMaterial.js');
  const { RockSet } = await import('../src/3d/asteroids/rockLayers.js');
  const { getBeltMedium } = await import('../src/3d/asteroids/beltMedium.js');
  const bank = new RockShapeBankGPU({ count: 40 });
  bank.targetA = bank._makeArrayTarget(THREE.HalfFloatType, true);
  bank.targetB = bank._makeArrayTarget(THREE.UnsignedByteType, true);
  const noise = new THREE.Storage3DTexture(8, 8, 8);
  const shared = createRockShared(bank, noise);
  shared.noise = noise;
  shared.volume = getBeltMedium();
  const grid = new LightGrid();
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const wgsl = new THREE.WebGPURenderer({ canvas });
  wgsl.hasFeature = () => false;
  wgsl.lighting = new GridLighting(grid, { mode: 'optIn' });
  for (const backdrop of [false, true]) {
    const material = new RockNodeMaterial({ shared, backdrop });
    const set = new RockSet({ parent: new THREE.Group(), bank, material, name: 'test' });
    const mesh = set.buckets.lods[2].mesh;
    const b = wgsl.backend.createNodeBuilder(mesh, wgsl);
    b.material = mesh.material;
    b.scene = new THREE.Scene();
    b.camera = new THREE.PerspectiveCamera();
    b.context.material = mesh.material;
    b.build();
    const vs = b.vertexShader, fs = b.fragmentShader;
    assert.ok(vs.length > 1000 && fs.length > 1000, `WGSL ${backdrop ? 'tła' : 'gry'}`);
    assert.match(fs, /exp\(/, 'wzmocnienie opozycyjne w programie');
    for (const code of [vs, fs]) assert.ok((code.match(/var<uniform>/g) || []).length <= 12, 'limit 12 buforów uniform');
  }
});
