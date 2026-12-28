// Kolizje w ringu: AI i myśliwce pytają pole ścian co decyzję i co krok, więc nie mogą zostawiać śmieci na stercie. Osobny plik, bo pomiar potrzebuje własnego
// procesu: po testach z dwoma ringami V8 nie wkleja już funkcji pola, a w grze ring jest jeden.
import { test } from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { kroki, naRingu, postaw, ring, scenaPrzyRingu } from './helpers/ringGry.mjs';
import { ogladajRing } from '../src/okrety-szkielet/ai/ring.js';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' }, LUK = 200000;

test('AI i myśliwce pytają o ściany bez śmieci na stercie', { ...BEZ, skip: BEZ.skip || DLUGI.skip }, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w), G = sc.ring, p = naRingu(w, LUK, 1300, -1300), Q = new Float64Array(7); G.odstepT(Object.assign(Q, [p.x, p.y, p.z]), true); const n = [0, 0, 0]; assert.ok(Math.abs(Q[3] - G.odstepSwiat(p.x, p.y, p.z, n)) < 1e-9 && Math.abs(Q[4] - n[0]) < 1e-9 && Math.abs(Q[6] - n[2]) < 1e-9);
  const id = sc.dodajOkret('bellator', { ...naRingu(w, LUK + 900, 1000, -1300), strona: 'piraci', ai: true }), ok = sc.okrety.find((q) => q.id === id), f = () => ogladajRing(sc, ok, ok.ai, sc.gracz.model.bodies[0]); postaw(w, sc.gracz, { luk: LUK, z: -900 }); kroki(sc, 12); for (let i = 0; i < 3000; i++) f(); assert.ok(ok.ai.ring.n > 0);
  const b = await untilSteady(() => allocatedBytes(f, 400) / 400, (x) => x < 400, { rounds: 120, warm: () => { for (let i = 0; i < 1500; i++) f(); } }); assert.ok(b < 400, `${b.toFixed(0)} B na decyzję`);
});
