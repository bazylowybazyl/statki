import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { poziomDetalu, dlugoscNaEkranie, odczytajLod, podpisModelu, podpisIndeksu, MAGIA_MASKI, LOD_MASZYN } from '../src/3d/okretySzkielet/lod.js';
import { OBJ_MAT, PartiePlyt, ZasobyPlyt } from '../src/3d/okretySzkielet/partia.js';
import { wartosciDrgan } from '../src/3d/okretySzkielet/drganiaTSL.js';
import { wariantRzadki } from '../src/okrety-szkielet/scena.js';
import { MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { daneModelu } from './helpers/aiScena.mjs';
import { createFighters3D } from '../src/3d/fighters/fighters3D.js';
import { createFighterFrame } from '../src/render/blocks/fighterBlock.js';
import { FIGHTER_MODEL_KINDS, parseFighterModel } from '../src/3d/fighters/fighterModels.js';
import { PRZELACZNIK_LOD } from '../src/gra/lod.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';

function plik(k, l) {
  const b = readFileSync(`assets/lod3d/${k}-lod${l}.bin`);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

test('LOD floty zależy od rzutu w perspektywie, uwzględnia początek świata i nie migocze na granicach', () => {
  const cam = { position: { x: 8e6, y: -3e6, z: 500 }, przod: [0, 0.6, -0.8], near: 2, pxNaJednostke: 0.3, odleglosc: 1000 };
  const pocz = { x: 8e6, y: -3e6 + 1000, z: 0 };
  assert.equal(dlugoscNaEkranie(cam, pocz, [0, 0, 0], 1000), 300);
  assert.equal(dlugoscNaEkranie(cam, pocz, [0, 600, -800], 1000), 150);
  assert.deepEqual([310, 290, 115, 90, 55].map(x => poziomDetalu(x)), [0, 0.5, 0.5, 1, 2]);
  let l = -1;
  assert.deepEqual([380, 280, 250, 310, 340, 110, 97, 55, 50, 62, 70, 120, 132, 400].map(x => l = poziomDetalu(x, l)),
    [0, 0, 0.5, 0.5, 0, 0.5, 1, 1, 2, 2, 1, 1, 0.5, 0]);
  assert.deepEqual([60, 33, 10].map(x => poziomDetalu(x, -1, LOD_MASZYN)), [0, 1, 2]);
});

for (const k of ['atlas', 'supercapital-tn', 'augusta-tn', 'olimp-mars', 'supercapital-mars', 'pancernik-mars', 'niszczyciel-mars', 'fregata-mars', 'bellator', 'hasta', 'custos', 'iron-skull', 'frachtowiec', 'jacht-tn']) {
  test(`LOD ${k} ma właściwy układ, materiały i mocowania rzadkiego szkieletu`, async () => {
    const d = wariantRzadki(await daneModelu(k));
    const ukryte = new Set(wiezeModelu(d).filter(w => w.ukryjCzesc).map(w => w.o));
    const z = new ZasobyPlyt({ obiekty: 1, wektoryPbr: 256, nowyWyglad: true });     // jak w grze: szyby mają własny rysunek
    const pelny = z.geometria(d, ukryte, { lod: true, faza: false });
    const idx = pelny.indeksLod;
    const maska = plik(k, 0.5);
    new Uint8Array(maska)[8] ^= 1;
    assert.throws(() => z.dodajLod(d, 0.5, maska), /nie pasuje/);
    z.dodajLod(d, 0.5, plik(k, 0.5));
    const pol = pelny.lod[0.5];
    for (const [n, attr] of Object.entries(pelny.geo.attributes)) assert.equal(pol.attributes[n], attr);
    assert.ok(pol.index.count < idx.length);
    const chronione = d.M.nazwa.map(n => /^czesc__(bron-|gniazdo-|wieza-|silos-)/.test(n));
    const obj = pol.attributes.obj.array;
    const zlicz = I => {
      const licz = new Uint32Array(d.M.n);
      for (let j = 0; j < I.length; j += 3) {
        const kod = obj[I[j]], o = kod % OBJ_MAT;
        if (chronione[o] || pelny.pbr.emisyjne[Math.floor(kod / OBJ_MAT)]) licz[o]++;
      }
      return licz;
    };
    const liczby = zlicz(idx);
    assert.deepEqual(zlicz(pol.index.array), liczby, 'komplet dział, gniazd i świateł');
    if (k === 'iron-skull') {
      assert.equal(ukryte.size, 12, 'wszystkie pirackie wieże ruchome');
      assert.equal(liczby.filter((n, o) => n && d.M.nazwa[o].startsWith('czesc__bron-')).length, 0, 'bez nieruchomych kopii');
    }
    if (k === 'supercapital-mars') {
      const wieze = wiezeModelu(d);
      assert.equal(wieze.length, 19);
      assert.equal(wieze.filter(w => w.gora < 0).length, 6);
      assert.ok(wieze.every(w => !w.ukryjCzesc && liczby[w.o] > 0), 'widoczne podstawy ruchomych wież Marsa');
      assert.ok(liczby[d.M.nazwa.indexOf('czesc__bron-deimos-001')] > 0, 'stała bateria dziobowa Deimosa');
    }
    if (k === 'bellator') assert.ok(liczby.some((n, o) => n && d.M.nazwa[o].startsWith('czesc__wieza-glowna')));
    let indeksy = pol.index.count;
    for (const l of [1, 2]) {
      const ab = plik(k, l);
      const G = odczytajLod(ab, d, OBJ_MAT);
      assert.ok(G.idx.length < indeksy);
      indeksy = G.idx.length;
      assert.equal(G.skA.length, 4 * G.obj.length);
      assert.equal(G.skB.length, 4 * G.obj.length);
      assert.ok(Number.isFinite(G.zapas));
      const b = new THREE.Box3().setFromArray(G.pos);
      for (const a of ['x', 'y', 'z']) {
        const rozmiar = d.obrys[a + '1'] - d.obrys[a + '0'];
        assert.ok(Math.abs(b.min[a] - d.obrys[a + '0']) < rozmiar * 0.2, a + ' min');
        assert.ok(Math.abs(b.max[a] - d.obrys[a + '1']) < rozmiar * 0.2, a + ' max');
      }
      assert.ok(G.obj.every(o => !ukryte.has(o % OBJ_MAT)));
      // Same podstawy w LOD z Blendera też potrafią dostać numer najbliższej wieży.
      // Sprawdź obecność lufy i wysokość bryły nad podstawą na obu dalekich poziomach.
      for (let o = 0; o < d.M.n; o++) {
        if (ukryte.has(o) || !/^czesc__(bron-|wieza-glowna-)/.test(d.M.nazwa[o])) continue;
        const pudlo = new THREE.Box3(), punkt = new THREE.Vector3();
        for (const i of G.idx) if (G.obj[i] % OBJ_MAT === o) pudlo.expandByPoint(punkt.fromArray(G.pos, i * 3));
        const P = d.glb.trafienia.aabb, j = 6 * o;
        // sama podstawa (wieżę rysuje gra) nie ma lufy, a z daleka może zgubić śruby na obwodzie
        assert.ok(pudlo.max.x - pudlo.min.x > (MODELE_SZKIELETU[k].wiezeZPodstawy ? 0.85 : 0.9) * (P[j + 3] - P[j]), d.M.nazwa[o] + ' lufa');
        assert.ok(pudlo.max.z > P[j + 2] + 0.6 * (P[j + 5] - P[j + 2]), d.M.nazwa[o] + ' wieża');
      }
      new Uint8Array(ab)[4] ^= 1;
      assert.throws(() => odczytajLod(ab, d, OBJ_MAT), /inny model/);
    }
  });
}

test('LOD 0,5 zachowuje trójkąty po zmianie numerów wierzchołków niezależnie od kolejności pliku i workera', () => {
  const d = { klucz: 'test', com: [0, 0, 0], glb: { partie: [] }, M: { nazwa: ['a'], n: 1 } };
  const z = new ZasobyPlyt({ obiekty: 2, wektoryPbr: 16 });
  const idx = new Uint32Array([0, 1, 2, 2, 3, 0]);
  const poFazie = { pos: new Float32Array(21), nor: new Float32Array(21), obj: new Float32Array(7),
    col: new Uint8Array(28), skA: new Uint8Array(28), skB: new Uint8Array(28), idx: new Uint32Array([4, 5, 6, 2, 3, 0]) };
  const maska = new ArrayBuffer(17);
  new Uint32Array(maska, 0, 4).set([MAGIA_MASKI, podpisModelu(d), podpisIndeksu(idx), 2]);
  new Uint8Array(maska)[16] = 1;
  for (const plikPierwszy of [true, false]) {
    const G = { geo: new THREE.BufferGeometry(), lod: {}, siatki: new Set(), faza: {}, podpis: podpisIndeksu(idx), indeksLod: idx };
    z.geometrie.set(d.klucz, G);
    const s = new THREE.Mesh(G.geo);
    G.siatki.add(s);
    if (plikPierwszy) {
      z.dodajLod(d, 0.5, maska);
      s.geometry = G.lod[0.5];
    }
    z._podmienGeometrie(G, poFazie, {});
    if (!plikPierwszy) z.dodajLod(d, 0.5, maska);
    assert.equal(s.geometry, plikPierwszy ? G.lod[0.5] : G.geo);
    assert.deepEqual([...G.lod[0.5].index.array], [4, 5, 6]);
    assert.equal(G.lod[0.5].attributes.faza, G.geo.attributes.faza);
  }
});

test('F2 i Auto na jednej siatce kadłuba i cienia, powrót do aktualnej geometrii po fazowaniu', async () => {
  const d = wariantRzadki(await daneModelu('custos'));
  const z = new ZasobyPlyt({ obiekty: 2 * d.M.n, wektoryPbr: 16 });
  const G = { geo: new THREE.BufferGeometry(), pbr: { baza: 0 }, lod: [], siatki: new Set(), faza: {} };
  z.geometrie.set(d.klucz, G);
  z.dodajLod(d, 1, plik('custos', 1));
  const a = new PartiePlyt(z, d, wartosciDrgan()), b = new PartiePlyt(z, d, wartosciDrgan());
  const s = a.siatki[0], mat = s.material;
  a.ustawKule([], 0);
  a.ustawLod(10);
  assert.equal(a.lod, 1, 'brak LOD 2 daje LOD 1');
  z.dodajLod(d, 2, plik('custos', 2));
  a.ustawLod(10);
  b.ustawLod(400);
  assert.equal(s.geometry, G.lod[2]);
  assert.ok(s.castShadow && s.receiveShadow);
  assert.equal(s.boundingSphere.radius, a.promienBazowy + G.lod[2].userData.zapasLod);
  z._podmienGeometrie(G, odczytajLod(plik('custos', 1), d, OBJ_MAT), {});
  assert.equal(s.geometry, G.lod[2]);
  assert.equal(b.siatki[0].geometry, G.geo);
  a.ustawLod(180);
  assert.equal(a.lod, 0, 'brak poziomu pośredniego zachowuje pełny detal');
  G.lod[0.5] = new THREE.BufferGeometry();
  const reg = utworzRejestr();
  assert.equal(reg.dodaj({ ...PRZELACZNIK_LOD, przyZmianie: l => a.ustawLod(10, l) }), -1);
  for (const l of [0, 0.5, 1, 2, 0, -1]) {
    reg.ustaw('lodFloty', l);
    assert.equal(s.geometry, l === 0 ? G.geo : G.lod[l < 0 ? 2 : l]);
    assert.equal(s.material, mat);
    assert.equal(b.siatki[0].geometry, G.geo);
  }
});

test('różne LOD maszyn tego samego rodzaju trafiają do rozgrzanych partii, jeden rysunek na aktywny poziom', () => {
  const mod = createFighters3D({ scene: new THREE.Scene(), activeCam1: { x: 0, y: 0, zoom: 1 } });
  for (const k of FIGHTER_MODEL_KINDS) {
    let n = parseFighterModel(readFileSync(`assets/fighters3d/${k}.bin`)).triangles;
    for (const l of [1, 2]) {
      const dane = parseFighterModel(plik(k, l));
      assert.ok(dane.triangles < n, k);
      n = dane.triangles;
      mod.addLod(k, l, dane);
    }
  }
  const meshes = mod.warmupMeshes();
  assert.equal(meshes.length, 16);
  assert.ok(meshes.every(s => s.material === meshes[0].material));
  mod.warm = true;
  const frame = createFighterFrame(5);
  frame.count = 5;
  frame.radius.fill(12);
  frame.kind[4] = 2; // szturmowy bez modelu LOD
  mod.update(frame, { zoom: 1 }, null, [0, 1, 2, 2, 2]);
  assert.deepEqual([...mod.stats.lod], [2, 1, 2]);
  assert.deepEqual([0, 6, 7].map(i => meshes[i].geometry.instanceCount), [1, 1, 2]);
  mod.update(frame, { zoom: 1 }, null);
  assert.deepEqual([...mod.stats.lod], [5, 0, 0]);
  assert.equal(meshes[7].geometry.instanceCount, 0);
  mod.update(null);
  assert.deepEqual([...mod.stats.lod], [0, 0, 0]);
});
