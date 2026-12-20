import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group } from 'three/webgpu';
import { loadWeaponGlbs } from '../src/3d/ships3d/weapons/weaponGlb.js';
import { WiezeObraz } from '../src/3d/okretySzkielet/wieze3D.js';
import { KadrWiez, lodWiezy } from '../src/3d/okretySzkielet/lodWiez.js';
import { LOT_FLOAT, POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';

const grupa = new Group();
grupa.position.set(6e7, -7e7, 17);
const cam = {
  position: { x: 6e7 + 100, y: -7e7 + 200, z: 1017 },
  przod: [0, 0, -1], gora: [0, 1, 0], prawo: [1, 0, 0],
  near: 10, far: 5000, aspect: 2, viewH: 1000, pxNaJednostke: 1, odleglosc: 1000
};

test('perspektywa wież uwzględnia początek fizyki, głębię, sześć płaszczyzn i lufę na brzegu', () => {
  const k = new KadrWiez();
  k.ustaw(cam, grupa.position);
  const px = (x, y, z) => k.piksele([100 + x, 200 + y, z], 10, 30);
  assert.equal(px(0, 0, 0), 30);
  assert.equal(px(0, 0, -1000), 15);
  for (const znak of [-1, 1]) {
    assert.equal(px(znak * 1013, 0, 0), 30);
    assert.equal(px(znak * 1015, 0, 0), -1);
    assert.equal(px(0, znak * 511, 0), 30);
    assert.equal(px(0, znak * 512, 0), -1);
  }
  assert.equal(px(0, 0, 1001), -1);
  assert.equal(px(0, 0, -4011), -1);
  assert.ok(px(0, 0, 995) > 0 && px(0, 0, -4005) > 0);
});

test('histereza zapobiega miganiu przy zmianie detalu i znikaniu małych działek', () => {
  assert.equal(lodWiezy(2.9, 1, 40), 2);
  assert.equal(lodWiezy(3.2, 2, 40), 2);
  assert.equal(lodWiezy(3.5, 2, 40), 1);
  assert.equal(lodWiezy(39, 0, 40), 0);
  assert.equal(lodWiezy(41, 1, 40), 1);
  assert.equal(lodWiezy(45, 1, 40), 0);
  assert.equal(lodWiezy(35, 0, 40), 1);
});

await loadWeaponGlbs({ fetchFn(url) {
  const b = readFileSync(new URL(url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
} });
const W = new WiezeObraz(grupa);
await W.przygotuj();

test('rozgrzewka obejmuje oba poziomy każdej rodziny, lufy i oba wyglądy kadłuba', () => {
  const siatki = new Set(W.siatkiRozgrzewki());
  const trojkaty = R => R.czesci.reduce((n, c) => n + c.na * c.geo.index.count / 3, 0);
  for (const R of W.rodziny.values()) {
    const L = R.daleka;
    assert.ok(trojkaty(L) < trojkaty(R) / 2, R.rodzina);
    assert.deepEqual(L.model.barrels, R.model.barrels);
    assert.deepEqual(L.model.trunnion, R.model.trunnion);
    assert.equal(L.model.muzzleX, R.model.muzzleX);
    if (/^(tempest|yamato)/.test(R.rodzina)) assert.equal(L.model.source, 'glb');
    for (const partia of [R, L]) for (const c of partia.czesci) {
      assert.ok(siatki.has(c.mesh) && c.mesh.count >= 2);
      assert.ok(Number.isFinite(partia.promien) && partia.promien > 0);
    }
  }
  for (const nowy of [false, true]) {
    W.ustawWyglad(nowy);
    for (const mesh of siatki) assert.equal(mesh.material, nowy ? W.materialNowy : W.materialDawny);
  }
});

function okret(id, x, z) {
  const def = [{ o: 0, rodzinaObrazu: 'tempest2', skala: 1, p: [0, 0, 0], gora: 1 }];
  const stan = { stan: new Uint8Array(1), poza: new Float32Array(POZA_FLOAT), lot: new Float32Array(LOT_FLOAT),
    kotwica: [100, 200, 0], tBazy: 0 };
  stan.poza[0] = stan.poza[5] = stan.poza[10] = 1;
  const ok = { id, stan, walka: { def, yaw: [0], pitch: [0] } };
  ok.ob = { okret: ok, partie: { grupa: { visible: true } }, lodWiez: new Int8Array([-1]),
    rama: { pos: [100 + x, 200, z], sh: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] } };
  return ok;
}

test('Yamato Capital — trzy lufy cofają się i wracają w obu poziomach detalu', () => {
  const gracz = okret(0, 0, 0), fiz = { gracz, okrety: [gracz] };
  gracz.walka.def[0].rodzinaObrazu = 'yamato';
  gracz.ob.ostatniStrzal = new Float64Array([1, 1, 1]);
  const R = W.rodziny.get('yamato');
  function lufy(t, daleko) {
    W.klatka(fiz, ok => ok.ob, t, 1, { ...cam, pxNaJednostke: daleko ? 0.3 : 1 });
    const r = daleko ? R.daleka : R;
    const { mesh } = r.czesci.find(c => c.nazwa === 'barrel');
    assert.equal(mesh.count, 3);
    return [0, 1, 2].map(i => mesh.instanceMatrix.array[16 * i + 12]);
  }
  const spoczynek = lufy(1, false), cofniete = lufy(1.08, false);
  assert.ok(cofniete.every((x, i) => x < spoczynek[i] - 7));
  assert.deepEqual(lufy(1.08, true), cofniete);
  assert.deepEqual(lufy(1.7, true), spoczynek);
});

test('Mars — odrzut Valkyrie i Flaka tylko w strzelającej lufie, z płynnym przejściem między LOD', () => {
  for (const rodzina of ['marsValkyrie', 'marsFlak']) {
    const gracz = okret(0, 0, 0), fiz = { gracz, okrety: [gracz] };
    gracz.walka.def[0].rodzinaObrazu = rodzina;
    gracz.ob.ostatniStrzal = new Float64Array([-1, 1, -1]);
    const R = W.rodziny.get(rodzina);
    function lufy(t, daleko) {
      W.klatka(fiz, ok => ok.ob, t, 1, { ...cam, pxNaJednostke: daleko ? 0.15 : 1 });
      const { mesh } = (daleko ? R.daleka : R).czesci.find(c => c.nazwa === 'barrel');
      assert.equal(mesh.count, 2);
      return [mesh.instanceMatrix.array[12], mesh.instanceMatrix.array[28]];
    }
    const t = 1 + 0.13 * R.model.powrot;
    const spoczynek = lufy(1, false), cofniete = lufy(t, false);
    assert.equal(cofniete[0], spoczynek[0]);
    assert.ok(cofniete[1] < spoczynek[1] - 2);
    assert.deepEqual(lufy(t, true), cofniete);
    assert.deepEqual(lufy(2, true), spoczynek);
  }
});

test('osobne partie na jednej klatce, ruch kamery zeruje stare instancje, wieża leci z płytą poza okrętem', () => {
  const gracz = okret(0, 0, 0), daleki = okret(1, 0, -1000), maly = okret(2, 0, -1000), poza = okret(3, 5000, 0);
  maly.walka.def[0].skala = 0.1;
  const fiz = { gracz, okrety: [gracz, daleki, maly, poza] };
  const klatka = (t, kamera = cam) => {
    W.klatka(fiz, ok => ok.ob, t, 1, kamera);
    const { wieze, lod0, lod1, male, pozaKadrem, wLocie } = W.stat;
    return [wieze, lod0, lod1, male, pozaKadrem, wLocie];
  };
  assert.deepEqual(klatka(0), [4, 1, 1, 1, 1, 0]);
  const R = W.rodziny.get('tempest2');
  for (const r of [R, R.daleka]) for (const c of r.czesci) assert.equal(c.mesh.count, c.na);
  // Płyta z okrętu poza kadrem wchodzi w kadr i po chwili z niego wylatuje.
  poza.stan.stan[0] = 1;
  poza.stan.lot[0] = -5000;
  poza.stan.lot[4] = 500;
  poza.stan.lot[8] = 1;
  assert.deepEqual(klatka(10), [4, 2, 1, 1, 0, 1]);
  assert.deepEqual(klatka(20), [4, 1, 1, 1, 1, 1]);
  assert.equal(poza.stan.stan[0], 1);
  assert.deepEqual(klatka(20, { ...cam, position: { ...cam.position, y: 0 } }), [4, 0, 0, 0, 4, 1]);
  for (const mesh of W.grupa.children) assert.ok(!mesh.visible && mesh.count === 0);
  assert.deepEqual(klatka(20), [4, 1, 1, 1, 1, 1]);
});
