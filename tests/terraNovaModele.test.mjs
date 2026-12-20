// Testujemy wynik dostępny w repo. GLB z lokalnego eksportu Blendera nie są potrzebne.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SRGBColorSpace } from 'three/webgpu';
import katalog from '../src/3d/haloRing/terraNova/katalog.json' with { type: 'json' };
import { BOK_ATLASU, POCZATKI, TROJKATY, WIERZCHOLKI, wczytajModele } from '../src/3d/haloRing/terraNova/modele.js';
import { dachyTN } from '../src/3d/haloRing/terraNova/cienie.js';

async function daneTestu(t) {
  t.mock.method(globalThis, 'fetch', async url => new Response(readFileSync(url)));
  const wypiek = await wczytajModele();
  t.after(() => wypiek.atlas.dispose());
  return wypiek;
}

test('TN2 · wszystkie siatki LOD mieszczą się na działce, stoją na gruncie i sięgają tej samej wysokości', async t => {
  const { dane } = await daneTestu(t);
  assert.equal(dane.length, WIERZCHOLKI * 4);
  assert.equal(new Set(katalog.map(m => m.nazwa)).size, katalog.length);
  assert.ok(katalog.length >= 175);
  let podciecia = 0;
  for (const [lod, trojkaty] of TROJKATY.entries()) {
    for (const [id, m] of katalog.entries()) {
      const start = 4 * (POCZATKI[lod] + id * trojkaty * 3);
      const opis = `${m.nazwa}, LOD ${lod}`;
      let dol = Infinity, szczyt = -Infinity, puste = false;
      let liczba = 0, spod = false;
      for (let j = start; j < start + trojkaty * 12; j += 12) {
        if (!dane[j + 3]) {
          puste = true;
          for (let i = j; i < j + 12; i++) assert.equal(dane[i], 0, opis);
          continue;
        }
        assert.ok(!puste, opis);
        liczba++;
        const os = Math.floor((Math.abs(dane[j + 3]) - 1) / BOK_ATLASU ** 2);
        if (os === 2 && dane[j + 3] < 0 && dane[j + 2] > 2) spod = true;
        const u = (os + 1) % 3, v = (os + 2) % 3;
        const pole = (dane[j + 4 + u] - dane[j + u]) * (dane[j + 8 + v] - dane[j + v])
          - (dane[j + 8 + u] - dane[j + u]) * (dane[j + 4 + v] - dane[j + v]);
        assert.ok(os <= 2 && pole * dane[j + 3] > 0, opis);
        for (let i = j; i < j + 12; i += 4) {
          const x = dane[i], y = dane[i + 1], z = dane[i + 2];
          assert.ok(Math.abs(x) <= m.dl / 2 + 0.0001 && Math.abs(y) <= m.gl / 2 + 0.0001, opis);
          dol = Math.min(dol, z); szczyt = Math.max(szczyt, z);
          const q = Math.abs(dane[i + 3]) - 1;
          const s = q % BOK_ATLASU - id % 14 * 144;
          const t = Math.floor(q / BOK_ATLASU) % BOK_ATLASU - Math.floor(id / 14) * 156;
          assert.ok(s >= 0 && s < 144 && t >= 0 && t < 156, opis);
        }
      }
      assert.equal(dol, 0, opis);
      assert.equal(szczyt, Math.fround(m.h), opis);
      if (lod === 2) {
        // Po uproszczeniu nie mogą zostać same anteny i bryły wewnętrzne.
        assert.ok(liczba > 700, opis);
        if (spod) podciecia++;
      }
    }
  }
  assert.ok(podciecia > katalog.length / 2, 'Zniknęły podcięcia balkonów i galerii TN2');
});

test('TN2 · maski okien, zieleń na dachach i koszt mipmap w atlasie', async t => {
  const { dane, atlas } = await daneTestu(t);
  const dachy = dachyTN(dane, POCZATKI[1], TROJKATY[1] * 3, katalog);
  const krok = dachy.length / katalog.length;
  for (const [i, m] of katalog.entries()) {
    assert.equal(Math.max(...dachy.subarray(i * krok, (i + 1) * krok)), Math.round(m.h * 1.5), m.nazwa);
  }
  assert.equal(atlas.colorSpace, SRGBColorSpace);
  assert.ok(atlas.generateMipmaps);
  const { data, width, height } = atlas.image;
  assert.equal(width, BOK_ATLASU);
  assert.equal(height, BOK_ATLASU);
  // Siatki 175 modeli ze spodami balkonów i detalami TN2 + pełne mipy.
  // 37 MiB biblioteki zostawia 89 MB z budżetu 128 MB na resztę miasta.
  assert.ok(dane.byteLength + data.byteLength * 4 / 3 < 37 * 1024 ** 2);
  let ogrody = 0, tarasy3d = 0;
  for (const [id, m] of katalog.entries()) {
    let okna = 0, zielen = 0;
    for (let y = 0; y < 156; y++) {
      for (let x = 0; x < 144; x++) {
        const j = ((Math.floor(id / 14) * 156 + y) * width + id % 14 * 144 + x) * 4;
        if (x < 96 && y < 96) {
          if (data[j + 1] > data[j] * 1.2 && data[j + 1] > data[j + 2] * 1.16) zielen++;
        } else if (data[j + 3] > 64) okna++;
      }
    }
    assert.ok(okna > 0 && okna < 144 * 156 - 96 ** 2, m.nazwa);
    if (zielen > 64) ogrody++;
    // Pionowe boki nasadzeń korzystają z jednolitego, ciemniejszego
    // zielonego materiału. Sprawdzamy rzeczywiste trójkąty nad gruntem.
    const start = 4 * (POCZATKI[2] + id * TROJKATY[2] * 3);
    let boki = 0;
    for (let j = start; j < start + TROJKATY[2] * 12; j += 12) {
      const w = dane[j + 3];
      if (!w || w !== dane[j + 7] || w !== dane[j + 11] || dane[j + 2] < 2) continue;
      const q = Math.abs(w) - 1;
      if (q >= 2 * width * height) continue;
      const i = (q % (width * height)) * 4;
      if (data[i + 1] > data[i] * 1.2 && data[i + 1] > data[i + 2] * 1.16) boki++;
    }
    if (boki >= 8) tarasy3d++;
  }
  assert.ok(ogrody > katalog.length / 2);
  assert.ok(tarasy3d > katalog.length / 2);
});
