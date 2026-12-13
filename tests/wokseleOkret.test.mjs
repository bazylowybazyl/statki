// Próba „okręt na wokselach” (`dema/miasto-lot/szablonOkretu.js`, `celeOkretow.js`; flaga solvera `ramy`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseShipGlb } from '../src/3d/ships3d/ships/shipGlb.js';
import { szablonOkretu, promienKadluba } from '../dema/miasto-lot/szablonOkretu.js';
import { createWokseleSolver, BITY_RAMY } from '../src/3d/woksele/solver.js';
import { KIND } from '../src/3d/woksele/scena.js';
import { BIT_KOLO } from '../src/3d/woksele/budowa.js';

async function bellator() {
  const b = readFileSync(new URL('../assets/ships3d/pancernik-tn.glb', import.meta.url));
  let d = parseShipGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  if (d && typeof d.then === 'function') d = await d;
  return d;
}

test('szablon Bellatora: kadłub z ramą (kil i wręgi), bez sierot, odcinki ciągłe wzdłuż osi, antygrawitacja od ramy', async () => {
  const d = await bellator();
  const sz = szablonOkretu({ pozycje: d.position, indeksy: d.index, normalne: null, dx: 10, g: 400, nakladka: { skalaBud: 0.35 } });
  assert.ok(sz.n > 5000 && sz.n < 12000, `węzłów ${sz.n}`);
  assert.equal(sz.sieroty, 0);
  assert.ok(sz.kotwic > 50);
  // kotwice = rama: nieruchome, etykieta 0; wszystkie węzły nie ważą przy ramie (bit 1 flag)
  let kot = 0;
  for (let i = 0; i < sz.n; i++) {
    if (sz.w.kind[i] === KIND.KOTWICA) { kot++; assert.equal(sz.w.nieruchomy[i], 1); assert.equal(sz.w.etyk[i], 0); }
    assert.equal(sz.w.flagi[i] & 2, 2);
  }
  assert.equal(kot, sz.kotwic);
  assert.equal(sz.info.grupy.dysk.sieroty, 0);
  // bez sprężenia (brak obciążenia projektowego)
  assert.ok(sz.w.F0.every((f) => f === 0));
  // odcinki: ciągłe zakresy węzłów, rosnące x
  let start = 0;
  for (const c of sz.czesci) {
    assert.equal(c.start, start);
    start += c.n;
    for (let q = c.start; q < c.start + c.n; q++) assert.ok(sz.w.ijk[3 * q] >= c.i0 && sz.w.ijk[3 * q] <= c.i1);
  }
  assert.equal(start, sz.n);
  // promień z góry w środek kadłuba trafia w bryłę
  assert.ok(Number.isFinite(promienKadluba(sz, [0, 0, 500], [0, 0, -1])));
  assert.equal(promienKadluba(sz, [0, 2000, 500], [0, 0, -1]), Infinity);
});

test('numer ramy w bitach flag nad bitami wypieku (bit koła, kotwica, nośny)', () => {
  assert.ok(BITY_RAMY > BIT_KOLO);
  assert.ok(((31 << BITY_RAMY) >>> 0) < 2 ** 24, 'flagi w float32 dokładnie');
});

test('solver: bez flagi `ramy` kernele i lista kroku jak dotąd; z flagą — kRama po kStatek', () => {
  const a = createWokseleSolver({ maxNodes: 256, statek: true, statekZ: true });
  const b = createWokseleSolver({ maxNodes: 256, statek: true, statekZ: true, ramy: 4 });
  assert.equal(a.ramy, null);
  assert.ok(!('kRama' in a.kernele));
  assert.ok(!a.sekwencja.some(([n]) => n === 'kRama'));
  assert.deepEqual(Object.keys(b.kernele).filter((k) => k !== 'kRama'), Object.keys(a.kernele));
  const sb = b.sekwencja.map(([n]) => n);
  const ia = sb.indexOf('kStatek'), ir = sb.indexOf('kRama');
  assert.ok(ia >= 0 && ir === ia + 1);
  assert.equal(b.ramy.n, 4);
  // ramy wymagają kadłuba (licznik podkroków kStatekTakt)
  assert.equal(createWokseleSolver({ maxNodes: 256, ramy: 4 }).ramy, null);
});
