// Granice kawałków gruntu miasta (`graniceSiatki.js`): za małe ucinałyby grunt na brzegu kadru.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { graniceSiatki } from '../src/game/cityBuilder/graniceSiatki.js';
import { gruntStrefy, strefaMiasta, utworzMiasto, wykonaj } from '../src/game/cityBuilder/miastoBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { utworzGrunt } from '../dema/budowa-miasta/grunt3D.js';

/** Każdy punkt leży w pudełku i w kuli, a kula nie jest większa niż przekątna pudełka. */
function sprawdz(P, mn, mx, srodek, promien, opis) {
  const naj = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) {
    for (let k = 0; k < 3; k++) { const v = P[i + k]; naj[k] = Math.min(naj[k], v); naj[k + 3] = Math.max(naj[k + 3], v); assert.ok(v >= mn[k] && v <= mx[k], `${opis}: punkt ${i / 3} poza pudełkiem`); }
    assert.ok(Math.hypot(P[i] - srodek[0], P[i + 1] - srodek[1], P[i + 2] - srodek[2]) <= promien, `${opis}: punkt ${i / 3} poza kulą`);
  }
  assert.deepEqual([...mn, ...mx], naj, `${opis}: pudełko za luźne`);
  assert.ok(promien <= Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) * 0.50001, `${opis}: kula za duża`);
}

test('granice siatki obejmują każdy punkt: punkty z ziarna, jeden punkt, płaski kawałek, pusta tablica', () => {
  let z = 7; const los = () => (z = (z * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let n = 1; n < 400; n += 13) { const P = Float32Array.from({ length: n * 3 }, () => (los() - 0.5) * 2000), q = graniceSiatki(P); sprawdz(P, q.mn, q.mx, q.srodek, q.promien, `${n} punktów`); }
  const plaski = Float32Array.from([10, 20, 0.07, 990, 20, 0.07, 990, 870, 0.07]), q = graniceSiatki(plaski); sprawdz(plaski, q.mn, q.mx, q.srodek, q.promien, 'płaski');
  assert.deepEqual(graniceSiatki(new Float32Array(0)), { mn: [0, 0, 0], mx: [0, 0, 0], srodek: [0, 0, 0], promien: 0 });
});

test('siatki gruntu miasta mają granice ze wszystkich swoich wierzchołków, także po przebudowie i na zboczu', () => {
  const O = 26, m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA, osiedla: true });
  assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[7 * O, 0], [26 * O, 0]] }).ok); assert.ok(wykonaj(m, { typ: 'wylej', strefa: 'mieszkaniowa', x: 16 * O, y: 60 }).ok);
  const s = m.stan.strefy[0], { strefa, budynki } = strefaMiasta(m, s.klucz), kawalki = gruntStrefy(strefa, budynki, { ziarno: 417, stan: m.stan }).kawalki;
  for (const [opis, wysokosc] of [['płasko', null], ['zbocze', (x, y) => 0.09 * x + 6 * Math.sin(y / 47)]]) {
    const G = utworzGrunt({ material: new THREE.MeshBasicMaterial(), wysokosc });
    for (let raz = 0; raz < 2; raz++) {
      G.przebuduj(G.ustawStrefe('s', raz ? kawalki.slice(0, 1) : kawalki));
      let widac = 0;
      for (const [nazwa, siatka] of G.siatki) { if (!siatka.visible) continue; widac++; const { boundingBox: b, boundingSphere: k, attributes } = siatka.geometry; sprawdz(attributes.position.array, b.min.toArray(), b.max.toArray(), k.center.toArray(), k.radius, `${opis} ${nazwa}`); }
      assert.ok(widac > 0);
    }
  }
});
