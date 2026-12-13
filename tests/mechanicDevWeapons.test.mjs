import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { WeaponInventory, fillWeaponInventory } from '../src/game/weaponInventory.js';

test('developer fill tops up every weapon in the master catalog', () => {
  const inventory = new WeaponInventory({
    railgun_mk1: 2,
    railgun_mk2: 120
  });

  const changed = fillWeaponInventory(inventory, Object.values(MASTER_WEAPONS), 99);

  // Broń maszyn eskadr (mountType 'fighter') nie trafia do magazynu okrętu.
  const shipWeapons = Object.values(MASTER_WEAPONS).filter((w) => w.mountType !== 'fighter');
  assert.equal(changed, shipWeapons.length - 1);
  for (const weapon of shipWeapons) {
    assert.ok(inventory.count(weapon.id) >= 99, `${weapon.id} should be available for loadout testing`);
  }
  for (const weapon of Object.values(MASTER_WEAPONS)) {
    if (weapon.mountType === 'fighter') assert.equal(inventory.count(weapon.id), 0, `${weapon.id}: broń maszyn eskadr poza magazynem`);
  }
  assert.equal(inventory.count('railgun_mk2'), 120, 'a larger existing stock must not be reduced');
});

test('mechanic cheat control in the fitting panel exists only with api.dev', () => {
  const panel = readFileSync(new URL('../src/ui/station/fittingPanel.js', import.meta.url), 'utf8');

  // WYPOSAŻENIE (src/ui/station/fittingPanel.js): przycisk DEV tylko z api.dev.
  assert.match(panel, /\$\{api\.dev \? '<button class="fit-btn" type="button" data-act="dev-fill">/);
  assert.match(panel, /act === 'dev-fill'\) \{ api\.dev\?\.fillWeapons\?\.\(\);/);
});
