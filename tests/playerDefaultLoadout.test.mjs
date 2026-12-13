import test from 'node:test';
import assert from 'node:assert/strict';

import { SHIP_EDITOR_DEFAULTS } from '../src/data/hardpointEditorDefaults.js';
import { MASTER_WEAPONS } from '../src/data/weapons.js';

// Hexlance (broń z gniazda `builtin`) musi mieć na Atlasie gdzie usiąść.

test('hexlance siedzi na gnieździe builtin, a Atlas takie gniazdo ma', () => {
  assert.equal(MASTER_WEAPONS.hexlance_siege.mountType, 'builtin');
  const builtins = SHIP_EDITOR_DEFAULTS.ships.atlas.hardpoints
    .filter(hp => String(hp?.type || '').toLowerCase() === 'builtin');
  assert.equal(builtins.length, 1, 'Atlas ma mieć dokładnie jedno gniazdo built-in');
});
