// Okręt wybrany w F2 w trakcie gry: klapy hamulcowe powstają dopiero w locie, gdy dane obrazu modelu są już oddane (`oddajPartie`).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { daneModelu } from './helpers/aiScena.mjs';
import { oddajPartie } from '../src/okrety-szkielet/obraz/glb.js';
import { klapyModelu } from '../src/okrety-szkielet/klapy.js';
import { barwyModelu, barwyPoszycia } from '../src/3d/okretySzkielet/brylyMechanizacji.js';
import { klapyOkretu } from '../src/3d/okretySzkielet/klapy3D.js';
import { SwiatOkretow3D } from '../src/3d/okretySzkielet/obrazOkretow.js';

/** Prosty wzór: trójkąty partii z barwą pierwszego wierzchołka, bez odcinków. */
function zPartii(d) {
  const w = [];
  for (const P of d.glb.partie) for (let i = 0; i < P.wierzcholki; i += 97) {
    const f = P.material?.pbrMetallicRoughness?.baseColorFactor;
    w.push(!f || P.material.emissiveFactor ? null : [0, 1, 2].map(q => f[q] * P.col[i * 4 + q] / 255));
  }
  return w;
}
function zOdcinkow(d) {
  const { od, barwa } = barwyModelu(d), w = [];
  let baza = 0;
  for (const P of d.glb.partie) { for (let i = 0; i < P.wierzcholki; i += 97) { let k = 0; while (k + 1 < od.length && od[k + 1] <= baza + i) k++; w.push(barwa[k]); } baza += P.wierzcholki; }
  return w;
}

test('klapy okrętu wymienionego w locie mają barwę poszycia, choć dane obrazu są już oddane', async () => {
  const fiz = { modele: {}, dane: k => fiz.modele[k] };
  for (const k of ['fregata-tn', 'olimp-mars', 'custos']) fiz.modele[k] = await daneModelu(k);
  // wzór spisany wcześniej, a odcinki dopiero po oddaniu danych: pilnuje, że `poWczytaniu` samo zapamiętuje barwy
  const wzor = Object.fromEntries(Object.entries(fiz.modele).map(([k, d]) => [k, zPartii(d)]));
  const okno = { fiz, nowyWyglad: false, stat: { oddaneMB: 0 }, _oddajKopie() {} };
  SwiatOkretow3D.prototype.poWczytaniu.call(okno);
  assert.ok(okno.stat.oddaneMB > 5);
  for (const [k, d] of Object.entries(fiz.modele)) {
    assert.throws(() => d.glb.partie[0].idx, /oddajPartie/);
    assert.deepEqual(zOdcinkow(d), wzor[k], k);
    const { hamulce } = klapyModelu(d), barwy = barwyPoszycia(d, hamulce), grupa = new THREE.Group();
    assert.equal(barwy.length, hamulce.length);
    assert.ok(barwy.every(b => b.length === 3 && b.every(v => v >= 0 && v <= 1)), k);
    const { od } = barwyModelu(d);
    assert.ok(od.length < 20000, `${k}: ${od.length} odcinków barw`);
    klapyOkretu({ warmup: { add() {} }, addFxStep() {} }, grupa, { envMap: null, obrotOtoczenia: new THREE.Euler() }, d, new THREE.MeshStandardNodeMaterial());
    assert.ok(grupa.children.some(m => m.name === 'klapy hamulcowe' && m.instanceColor), `${k}: klapy z barwą`);
  }
});
