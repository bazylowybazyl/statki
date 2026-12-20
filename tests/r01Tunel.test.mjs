import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Matrix4, Ray, Triangle, Vector3 } from 'three/webgpu';
import { wczytajPortyC } from '../src/3d/ringStocznia/portyC.js';
import { KlockiStoczni3D } from '../src/3d/ringStocznia/klockiStoczni3D.js';
import { ATLAS, ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { wejscieStoczni, PODEJSCIE_C } from '../src/gra/stocznia/stanStoczni.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';

const uklad = ukladStoczni(wejscieStoczni(zbudujUklad(), [], 'C'));
const port = uklad.punkty.porty.find(p => p.id === 'R01');
const start = uklad.punkty.podejscia.TUNEL, lot = 14800;

test('R01: 14,8 km przelotu przez sklepienie i wolna przestrzeń na obu pasach cywilnych', async t => {
  assert.ok(PODEJSCIE_C.opcje.some(o => o.wartosc === 'TUNEL'));
  const glb = readFileSync(new URL('../assets/porty-c.glb', import.meta.url));
  const [r01] = await wczytajPortyC([{ ...port, kurs: 0 }], glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length));
  const siatki = [r01.geo, r01.kanal, r01.tunel];
  t.after(() => siatki.forEach(g => g.dispose()));

  // W osiach startu pełna skrajnia lotu jest prostopadłościanem, także pomiędzy próbkami.
  const doLotu = new Matrix4().makeRotationZ(-start.kurs)
    .multiply(new Matrix4().makeTranslation(port.x - start.x, port.y - start.y, -start.z))
    .multiply(new Matrix4().makeRotationZ(port.kurs));
  const l = ATLAS.L / 2 + 160, w = ATLAS.W / 2 + 30, h = ATLAS.H / 2 + 150;
  const atlas = new Box3(new Vector3(-l, -w, -h), new Vector3(lot + l, w, h));
  // Dwa pasy ±705 biegną po łuku. Kolejne obwiednie uwzględniają krzywiznę i gondole.
  const { os, ruch } = uklad.droga.przekroj, r = uklad.rim + os, z = ruch - start.z;
  const s = new Vector3(0, -r - 2060, 0).applyMatrix4(doLotu);
  const y = x => s.y + Math.sqrt(r * r - (x - s.x) ** 2);
  const cywile = [];
  const krok = lot / 20;
  for (let x = 0; x < lot; x += krok) {
    const y0 = y(x), y1 = y(x + krok);
    cywile.push(new Box3(new Vector3(x, Math.min(y0, y1) - 900, z - 120),
      new Vector3(x + krok, Math.max(y0, y1) + 900, z + 120)));
  }
  const pion = new Ray(new Vector3(9500, 0, 0), new Vector3(0, 0, 1));
  const trafienie = new Vector3();
  let podDachem = false;
  const trojkat = new Triangle();
  for (const g of siatki) {
    g.applyMatrix4(doLotu);
    const { attributes: { position }, index } = g;
    for (let i = 0; i < index.count; i += 3) {
      trojkat.setFromAttributeAndIndices(position, index.getX(i), index.getX(i+1), index.getX(i+2));
      if (atlas.intersectsTriangle(trojkat)) assert.fail('przeszkoda na torze Atlasa');
      const { a, b, c } = trojkat;
      if (Math.min(a.z, b.z, c.z) <= z + 120 && cywile.some(pas => pas.intersectsTriangle(trojkat)))
        assert.fail('przeszkoda w pasach cywilnych');
      if (g === r01.tunel && !podDachem && pion.intersectTriangle(a, b, c, true, trafienie))
        podDachem = true;
    }
  }
  // Trasa rzeczywiście przechodzi pod dachem, zaczyna się i kończy na otwartym odcinku.
  r01.tunel.computeBoundingBox();
  const { min, max } = r01.tunel.boundingBox;
  assert.ok(min.x > l && max.x < lot - l && max.x - min.x > 4400);
  assert.ok(podDachem && min.y < -w && max.y > w && min.z < 0 && max.z > 1450);
});

test('R01: tylko wysoka kamera odsłania tunel i tylko przy przejściu pod dworcem', () => {
  const obraz = new KlockiStoczni3D(uklad, { porty: [{ p: port, kanal: true }] });
  obraz.tunel = {};
  obraz.rozgrzany = true;
  function widoczny(d, oko) {
    obraz.przekroj(start.x + d * Math.cos(start.kurs), start.y + d * Math.sin(start.kurs), start.z, oko);
    return obraz.tunel.visible;
  }
  assert.equal(widoczny(0, 4000), true);
  assert.equal(widoczny(9500, 4000), false);
  assert.equal(widoczny(9500, 700), true);
  assert.equal(widoczny(lot, 4000), true);
});
