import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OBJ_MAT, WEKTORY_NA_MATERIAL, ZasobyPlyt } from '../src/3d/okretySzkielet/partia.js';
import { wariantRzadki } from '../src/okrety-szkielet/scena.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { daneModelu } from './helpers/aiScena.mjs';

for (const nazwa of ['bellator', 'bellator-grodzie', 'hasta', 'custos']) {
  test(`${nazwa}: grafit i żółć Złomiarzy na każdym poziomie, bez oznaczeń Terra Novy także po trafieniu`, async () => {
    const grodzie = nazwa === 'bellator-grodzie';
    const d = wariantRzadki(await daneModelu(grodzie ? 'bellator' : nazwa, grodzie));
    const materialy = d.glb.partie.map(p => p.material.name);
    const zrodlo = structuredClone(d.glb.partie.map(p => p.material));
    const ukryte = new Set(wiezeModelu(d).filter(w => w.ukryjCzesc).map(w => w.o));
    const z = new ZasobyPlyt({ obiekty: 1, wektoryPbr: 256, nowyWyglad: true });
    const g = z.geometria(d, ukryte, { lod: true, faza: false });
    assert.deepEqual(d.glb.partie.map(p => p.material), zrodlo, 'malowanie nie zmienia współdzielonych materiałów GLB');
    const rgb = (nazwa, w = 0) => {
      const i = (g.pbr.baza + materialy.indexOf(nazwa) * WEKTORY_NA_MATERIAL + w) * 4;
      return Array.from(z.atrPbr.array.subarray(i, i + 3));
    };
    assert.deepEqual(rgb('pancerz'), [0.07, 0.077, 0.084].map(Math.fround));
    assert.deepEqual(rgb('pancerzCiemny'), [0.745, 0.366, 0.014].map(Math.fround));
    const [R, G, B] = rgb('okno', 1);
    assert.ok(R > G && G > B && B > 0, 'ciepła emisja okien');
    const sprawdz = (geo, indeks) => {
      const obj = geo.attributes.obj.array, uzyte = new Set();
      for (let t = 0; t < indeks.length; t += 3) uzyte.add(materialy[Math.floor(obj[indeks[t]] / OBJ_MAT)]);
      assert.ok(uzyte.has('pancerz') && uzyte.has('pancerzCiemny'));
      assert.ok(!uzyte.has('naklejkaTerraNova') && !uzyte.has('naklejkaOrzel'));
    };
    sprawdz(g.geo, g.indeksLod);
    sprawdz(g.geo, g.podzial.dokladne.tri);
    for (const l of [0.5, 1, 2]) {
      const b = readFileSync(`assets/lod3d/${nazwa}-lod${l}.bin`);
      z.dodajLod(d, l, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
      sprawdz(g.lod[l], g.lod[l].index.array);
    }
  });
}
