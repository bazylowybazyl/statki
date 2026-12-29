// Pas asteroid jako POLE 3D (nowa gra, 2026-12-14; reguła `pas-asteroid`, „Nowa gra: pole 3D”): wysokość skały jako dana
// świata (src/game/beltVolume.js), dywan bit w bit, okno pola w perspektywie, odsiew bryłą widoku, grafy materiałów w Node.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  wysokoscSkalyPasa, ustawGruboscPasa, slonceSkalyWysokosc, stanPasa, zasiegWysokosciPasa, poleObjetosci, beltPlayZOrVolume, beltBackZOrVolume,
  GRUBOSCI_PASA, TRYBY_PASA, GRUBOSC_PASA_GRY, PRZYCIECIE, zasiegLotu, wysokoscPola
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

test('pole 3D: z powtarzalne; warstwa lotu (gra, gruz) symetryczna wokół z = 0, tło (środek, głębia) poza nią po obu stronach', () => {
  const skaly = skalyPola();
  for (const tryb of ['cienki', 'gruby']) {
    const T = GRUBOSCI_PASA[tryb].T;
    const lot = zasiegLotu(tryb);
    assert.equal(lot, PRZYCIECIE * T);
    let suma = 0, n = 0, nad = 0, pod = 0, blisko = 0;
    const tlo = new Map();
    for (const r of skaly) {
      const z = wysokoscSkalyPasa(r, tryb);
      assert.equal(z, wysokoscSkalyPasa({ ...r }, tryb), 'ta sama skała — to samo z');
      assert.equal(z, wysokoscPola(r.id, r.x, r.y, r.band, r.r, tryb));
      assert.ok(Math.abs(z) <= zasiegWysokosciPasa(tryb) + 1e-9);
      if (r.band === BELT_BAND.PLAY || r.band === BELT_BAND.RUBBLE) {
        assert.ok(Math.abs(z) <= lot + 1e-9, `warstwa lotu: |z| ${z} ≤ ${lot}`);
      } else {
        assert.ok(Math.abs(z) >= lot + r.r - 1e-9, `tło poza warstwą lotu: |z| ${z.toFixed(0)} ≥ ${lot} + r ${r.r.toFixed(0)}`);
        const p = tlo.get(r.band) || { nad: 0, pod: 0 };
        if (z > 0) p.nad++; else p.pod++;
        tlo.set(r.band, p);
      }
    }
    // symetria na szerokim obszarze (skupiska mają wspólną wysokość OKOLICY — w małym wycinku pola średnia odjeżdża):
    // 40 tys. skał gry i gruzu z id i miejscem rozrzuconym po 2 mln j.
    for (let i = 0; i < 40000; i++) {
      const id = 1e9 + i * 7919, x = 6e6 + ((i * 7.31) % 1) * 2e6, y = 6e6 + ((i * 3.77) % 1) * 2e6;
      const z = wysokoscPola(id, x, y, i & 1, 50, tryb);
      suma += z; n++;
      if (z > 0) nad++; else pod++;
      if (Math.abs(z) < 0.42 * T) blisko++;
    }
    const srednia = suma / n;
    assert.ok(Math.abs(srednia) < 0.06 * T, `${tryb}: średnie z ${srednia.toFixed(0)} blisko 0 (T ${T})`);
    assert.ok(Math.abs(nad - pod) / n < 0.08, `${tryb}: nad ${nad} / pod ${pod}`);
    assert.ok(blisko / n > 0.45, `${tryb}: okręt na z = 0 leci PRZEZ pole — ${(blisko / n * 100).toFixed(0)}% skał w ±σ`);
    assert.ok(tlo.size >= 1, 'są skały tła');
    for (const [b, p] of tlo) {
      if (p.nad + p.pod < 100) continue;
      assert.ok(p.nad / (p.nad + p.pod) > 0.35 && p.pod / (p.nad + p.pod) > 0.35, `${tryb}: tło pasma ${b} po obu stronach (${p.nad}/${p.pod})`);
    }
  }
  assert.ok(zasiegWysokosciPasa('gruby') > zasiegWysokosciPasa('cienki'));
});

test('wyłączenia wokół olbrzyma w polu 3D: bryła (bez komina nad i pod nim) dla wszystkich pasm; dywan — dawna elipsa pasma gry', () => {
  const mk = (tryb) => {
    const f = new AsteroidBeltField({ origin: { x: 6e6, y: 6e6 }, auToWorld: 42253.52 });
    const pk = f.familyPeaks()[0];
    f.setExclusions([{ x: pk.x, y: pk.y, rx: 6000, ry: 6000, rz: 3000 }]);
    if (tryb) f.zObjetosci = (id, x, y, band, r) => wysokoscPola(id, x, y, band, r, tryb);
    return { f, pk };
  };
  const zbierz = ({ f, pk }) => {
    const out = [];
    for (let b = 0; b < f.bands.length; b++) for (const oct of f.bands[b].octaves) {
      const cs = oct.cell;
      for (let cy = Math.floor((pk.y - 9000) / cs); cy <= Math.floor((pk.y + 9000) / cs); cy++)
        for (let cx = Math.floor((pk.x - 9000) / cs); cx <= Math.floor((pk.x + 9000) / cs); cx++) out.push(...f.cellRocks(b, oct.k, cx, cy));
    }
    return out;
  };
  // dywan: hak bez trybu pola (null) — identyczne skały jak pole bez haka
  const a = zbierz(mk(null));
  const bHook = mk(null); bHook.f.zObjetosci = (id, x, y, band, r) => wysokoscPola(id, x, y, band, r, 'dywan');
  const b = zbierz(bHook);
  assert.deepEqual(b.map((r) => [r.id, r.x, r.y, r.r, r.type]), a.map((r) => [r.id, r.x, r.y, r.r, r.type]), 'dywan z hakiem = dawna droga');
  const pkA = mk(null).pk;
  const wPlasz = a.filter((r) => r.band === BELT_BAND.PLAY && Math.hypot(r.x - pkA.x, r.y - pkA.y) < 6000 - r.r);
  assert.equal(wPlasz.length, 0, 'dywan: w elipsie olbrzyma brak skał gry');
  // gruby: skały gry nad i pod olbrzymem (poza bryłą) zostają, w bryle — żadnych skał żadnego pasma
  const g = mk('gruby');
  const rg = zbierz(g);
  let wBryle = 0, nadPod = 0;
  for (const r of rg) {
    const z = wysokoscPola(r.id, r.x, r.y, r.band, r.r, 'gruby');
    const q = ((r.x - g.pk.x) / (6000 + r.r)) ** 2 + ((r.y - g.pk.y) / (6000 + r.r)) ** 2 + (z / (3000 + r.r)) ** 2;
    if (q < 1) wBryle++;
    if (Math.hypot(r.x - g.pk.x, r.y - g.pk.y) < 3000 && Math.abs(z) > 3000 + r.r) nadPod++;
  }
  assert.equal(wBryle, 0, 'gruby: brak skał w bryle olbrzyma');
  assert.ok(nadPod > 0, 'gruby: skały nad i pod olbrzymem (bez komina)');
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
  // dawny algorytm (przed argumentem planeZ) — kopia wprost: z = 0, promienie w dół
  const stare = (reach) => {
    const R = Math.max(1, reach), e = View3D.eye;
    let minX = e.x, maxX = e.x, minY = -e.y, maxY = -e.y;
    const tanV = Math.tan(View3D.fov * 0.5 * Math.PI / 180), tanH = tanV * (View3D.width / View3D.height);
    const f = View3D.fwd, r = View3D.right, u = View3D.up;
    for (let i = 0; i < 4; i++) {
      const sxn = (i & 1) ? 1 : -1, syn = (i & 2) ? 1 : -1;
      let dx = f.x + r.x * sxn * tanH + u.x * syn * tanV, dy = f.y + r.y * sxn * tanH + u.y * syn * tanV, dz = f.z + r.z * sxn * tanH + u.z * syn * tanV;
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l;
      let t = R;
      if (dz < -1e-6) t = Math.min(R, -e.z / dz);
      if (t < 0) t = R;
      const gx = e.x + dx * t, gy = -(e.y + dy * t);
      if (gx < minX) minX = gx; if (gx > maxX) maxX = gx; if (gy < minY) minY = gy; if (gy > maxY) maxY = gy;
    }
    return { x: (minX + maxX) * 0.5, y: (minY + maxY) * 0.5, halfW: (maxX - minX) * 0.5, halfH: (maxY - minY) * 0.5 };
  };
  assert.deepEqual(b0, stare(60000), 'bez planeZ — dawny wynik');
  // punkt widziany na osi kadru na wysokości ±zMax leży w pudle swojej płaszczyzny (tam, gdzie oś ją przecina: t > 0)
  let sprawdzone = 0;
  for (const z of [zMax, -zMax, 2000, -2000]) {
    const b = View3D.groundBox(200000, { x: 0, y: 0, halfW: 0, halfH: 0 }, z);
    const f = View3D.fwd;
    const t = (z - eye.z) / f.z;
    if (!(t > 0)) continue;
    const gx = eye.x + f.x * t, gy = -(eye.y + f.y * t);
    assert.ok(Math.abs(gx - b.x) <= b.halfW + 1 && Math.abs(gy - b.y) <= b.halfH + 1, `pudło na z = ${z}`);
    sprawdzone++;
  }
  assert.ok(sprawdzone >= 2, `sprawdzone płaszczyzny: ${sprawdzone}`);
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

// --- Warstwa skał (RockLayer) bez GPU: dane w dywanie, odsiew bryłą widoku, zmiana trybu ---------------------------------
async function srodowiskoWarstwy() {
  globalThis.window = globalThis.window || {};
  const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : (k in t ? t[k] : () => ({ addColorStop() {} }))), set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
  const THREE = await import('three/webgpu');
  const { RockShapeBankGPU } = await import('../src/3d/asteroids/rockBank.js');
  const { createRockShared, RockNodeMaterial } = await import('../src/3d/asteroids/rockMaterial.js');
  const { RockLayer } = await import('../src/3d/asteroids/rockLayers.js');
  const bank = new RockShapeBankGPU({ count: 40 });
  bank.targetA = bank._makeArrayTarget(THREE.HalfFloatType, true);
  bank.targetB = bank._makeArrayTarget(THREE.UnsignedByteType, true);
  const shared = createRockShared(bank, new THREE.Storage3DTexture(8, 8, 8));
  const field = new AsteroidBeltField({ origin: { x: 6e6, y: 6e6 }, auToWorld: 42253.52 });
  field.zObjetosci = wysokoscPola;
  const pk = field.familyPeaks()[0];
  const warstwa = (o) => {
    const l = new RockLayer({ parent: new THREE.Group(), bank, material: new RockNodeMaterial({ shared }), field, bandIndex: BELT_BAND.PLAY, minPx: 0.7, maxLod: 5, ...o });
    l.setOrigin(pk.x, pk.y);
    return l;
  };
  const ramka = (v3 = null) => ({ cam: { x: pk.x, y: pk.y, zoom: 0.08, tiltKx: 0, tiltKy: 0 }, viewW: 1600, viewH: 900, focalPx: 965, time: 0, budgetMs: 1e6, fadeMinPx: 0, v3 });
  return { THREE, field, pk, warstwa, ramka };
}

function widok3D(pk, d = 9000) {
  const k = 40 * Math.PI / 180;
  const eye = { x: pk.x, y: -pk.y - d * Math.sin(k), z: d * Math.cos(k) };
  View3D.setLookAt(eye, { x: pk.x, y: -pk.y, z: 0 }, { x: 0, y: 0, z: 1 }, 50, 1600, 900, 10, 1e6);
  const tanV = Math.tan(25 * Math.PI / 180), tanH = tanV * 16 / 9;
  const v = { eyeX: eye.x, eyeY: eye.y, ez: eye.z, ex: 0, ey: 0, gx: eye.x, gy: -eye.y,
    fx: View3D.fwd.x, fy: View3D.fwd.y, fz: View3D.fwd.z, rx: View3D.right.x, ry: View3D.right.y, rz: View3D.right.z,
    ux: View3D.up.x, uy: View3D.up.y, uz: View3D.up.z, tH: tanH * 1.2, tV: tanV * 1.2, kH: 0, kV: 0, focal: 450 / tanV,
    dist: d, hazeNear: d, slabDist: 0, zMax: zasiegWysokosciPasa(),
    lot: { x0: pk.x - 30000, x1: pk.x + 30000, y0: pk.y - 30000, y1: pk.y + 30000 }, tlo: { x0: pk.x - 30000, x1: pk.x + 30000, y0: pk.y - 30000, y1: pk.y + 30000 } };
  v.kH = Math.sqrt(1 + v.tH * v.tH); v.kV = Math.sqrt(1 + v.tV * v.tV);
  return v;
}

test('warstwa skał: dywan — dane slotów jak dawną drogą (beltPlayZ, sunT); pole 3D — koszyki = pełny przegląd bryłą widoku; zmiana trybu przepisuje z', async () => {
  ustawGruboscPasa('dywan');
  const E = await srodowiskoWarstwy();
  const sunT = (x, y) => 0.25 + 0.5 * Math.abs(Math.sin(x * 1e-4 + y * 2e-4));
  const nowa = E.warstwa({ zOf: beltPlayZOrVolume, sunT, sunTz: (x, y, z) => slonceSkalyWysokosc(sunT(x, y), z) });
  const dawna = E.warstwa({ zOf: beltPlayZ, sunT });
  nowa.update(E.ramka()); dawna.update(E.ramka());
  let n = 0;
  for (let i = 0; i < nowa.octaves.length; i++) {
    const a = nowa.octaves[i], b = dawna.octaves[i];
    assert.equal(a.count, b.count);
    assert.deepEqual(Array.from(a.data.subarray(0, a.count * 20)), Array.from(b.data.subarray(0, b.count * 20)), `oktawa ${i}`);
    n += a.count;
  }
  assert.ok(n > 100, `skały w dywanie: ${n}`);
  // nowy początek: tylko x / y — z i słońce zostają z wczytania (te same liczby co pełne przepisanie)
  nowa.setOrigin(E.pk.x + 20000, E.pk.y - 7000); dawna.setOrigin(E.pk.x + 20000, E.pk.y - 7000);
  for (let i = 0; i < nowa.octaves.length; i++) {
    const a = nowa.octaves[i];
    for (let s = 0; s < a.count; s++) {
      const r = a.slotRock[s];
      assert.equal(a.data[s * 20], Math.fround(r.x - nowa.origin.x));
      assert.equal(a.data[s * 20 + 2], Math.fround(beltPlayZ(r)));
    }
  }
  // pole 3D: zmiana trybu → przeładowanie i z z modułu świata
  ustawGruboscPasa('gruby');
  E.field.clearCache();
  nowa.reloadAll();
  nowa.setOrigin(E.pk.x, E.pk.y);
  const v = widok3D(E.pk);
  nowa.update(E.ramka(v));
  let wczytane = 0, oczekiwane = 0;
  const minPx = nowa.effectiveMinPx;
  for (const o of nowa.octaves) {
    for (let s = 0; s < o.count; s++) {
      const r = o.slotRock[s];
      assert.equal(o.data[s * 20 + 2], Math.fround(wysokoscSkalyPasa(r)), 'z slotu = z świata');
      wczytane++;
      if (rockPx3D(v, o.data[s * 20], o.data[s * 20 + 1], o.data[s * 20 + 2], o.data[s * 20 + 3]) >= minPx) oczekiwane++;
    }
  }
  assert.ok(wczytane > 100, `wczytane w polu 3D: ${wczytane}`);
  assert.equal(nowa.stats.drawn, oczekiwane, '_compact3D = pełny przegląd skał bryłą widoku');
  ustawGruboscPasa('dywan');
});

test('przełącznik w grze „Pas asteroid”: rejestr podaje wartość startu, ustaw (naZywo) przestawia tryb pola, adres narzędzi nadpisuje', async () => {
  const { utworzRejestr } = await import('../src/gra/przelaczniki.js');
  const { PRZELACZNIK_GRUBOSCI_PASA } = await import('../src/game/beltVolume.js');
  ustawGruboscPasa('dywan');
  const R = utworzRejestr({ magazyn: null, adres: '' });
  assert.equal(R.dodaj(PRZELACZNIK_GRUBOSCI_PASA), GRUBOSC_PASA_GRY);
  assert.equal(PRZELACZNIK_GRUBOSCI_PASA.tryb, 'naZywo');
  assert.deepEqual(PRZELACZNIK_GRUBOSCI_PASA.opcje.map((o) => o.wartosc), TRYBY_PASA);
  const w0 = stanPasa.wersja;
  assert.ok(R.ustaw('pasGrubosc', 'gruby'));
  assert.equal(stanPasa.tryb, 'gruby');
  assert.ok(stanPasa.wersja > w0);
  assert.equal(R.ustaw('pasGrubosc', 'kopiec'), false);
  const R2 = utworzRejestr({ magazyn: null, adres: '?pasGrubosc=dywan' });
  assert.equal(R2.dodaj(PRZELACZNIK_GRUBOSCI_PASA), 'dywan');
  ustawGruboscPasa('dywan');
});
