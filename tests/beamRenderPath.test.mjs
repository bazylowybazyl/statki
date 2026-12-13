import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { WEAPON_FX } from '../src/3d/weapons/weaponFxTable.js';
import { RECIPES } from '../src/3d/weapons/recipes.js';

const weaponFx = readFileSync(new URL('../src/3d/weapons/weaponFx.js', import.meta.url), 'utf8');

// Wiązki rysuje tylko 3D (WeaponFx, src/3d/weapons/weaponFx.js — zadanie 17).
test('WeaponFx łapie każdą wiązkę ze zdarzenia (ciągła, impuls, PD)', () => {
  // Strona 3D łapie każdą wiązkę ze zdarzenia: ciągła (stan na emitterUid), impuls, laser PD.
  assert.match(weaponFx, /if \(detail\.isBeam && detail\.beam\) \{/);
  assert.match(weaponFx, /kind === 'pd' \? BEAM\.PD : BEAM\.PULSE/);
});

// Każda broń wiązkowa (także laser PD na gnieździe aux) ma recepturę z konfiguracją wiązki.
test('każda broń wiązkowa ma recepturę wiązki w tabeli efektów', () => {
  let checked = 0;
  for (const [id, def] of Object.entries(MASTER_WEAPONS)) {
    if (def.category !== 'beam') continue;
    const entry = WEAPON_FX[id];
    assert.ok(entry, `${id}: brak wpisu w WEAPON_FX`);
    assert.ok(RECIPES[entry.fx]?.beam, `${id}: receptura ${entry.fx} bez wiązki`);
    checked++;
  }
  assert.ok(checked >= 3, `spodziewano się co najmniej 3 wiązek (ciągła, impuls, PD), sprawdzono ${checked}`);
});
