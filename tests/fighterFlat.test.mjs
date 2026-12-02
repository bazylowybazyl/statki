// Myśliwce 3D, etap E3: GŁÓWNY WYŁĄCZNIK `FighterAITune.flat` (?mysliwcePlasko=1). Przy wyłączniku lot i decyzje
// myśliwców mają być BIT W BIT takie same jak przed E3 (commit 6aa5db3e, pokrętło cruiseAlt = 0): ślad ról na
// mini-symulacji (przelot myśliwca i szturmowego, kocioł z obroną, bombowiec, torpedowiec, kanonierka, przezbrojenie,
// POWRÓT z lądowaniem, szyk) — skrót stanu po każdym kroku. Wzorce nagrane na drzewie `src/` z 6aa5db3e
// (`git archive 6aa5db3e src`, helpers/fighterRoleTrace.mjs). Nowa zmiana, która ma zmienić lot przy wyłączniku,
// nagrywa wzorce od nowa świadomie.
import test from 'node:test';
import assert from 'node:assert/strict';

import { fighterRoleTraces } from './helpers/fighterRoleTrace.mjs';

const TRACES_BEFORE_E3 = {
  strafe_multirole: 'a6e6c226',
  strafe_strike: 'c62e5aa8',
  dogfight: 'ec168c5f',
  bomber: 'c6f720e1',
  torpedo: '088436f5',
  gunship: '45b31b4c',
  rearm: 'a0d9e40d',
  rtb: 'c72c0a29',
  guard: 'a2867f34'
};

test('flat master switch: roles fly and decide bit-identically to the code before E3', async () => {
  const got = await fighterRoleTraces(new URL('../src/', import.meta.url), {
    prep: ({ ai }) => { ai.FIGHTER_AI_TUNE.flat = true; }
  });
  assert.deepEqual(got, TRACES_BEFORE_E3);
});

test('default (3D) differs from the flat trace — the switch really switches', async () => {
  const got = await fighterRoleTraces(new URL('../src/', import.meta.url), {
    prep: ({ ai }) => { ai.FIGHTER_AI_TUNE.flat = false; }
  });
  for (const k of ['strafe_multirole', 'bomber', 'gunship']) assert.notEqual(got[k], TRACES_BEFORE_E3[k], k);
});
