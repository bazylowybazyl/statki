import test from 'node:test';
import assert from 'node:assert/strict';

import { MASTER_WEAPONS } from '../src/data/weapons.js';

// Ogon p95 bitwy to GC po setkach tysięcy krótkich obiektów na sekundę
// (docs/AUDYT-wydajnosc-bitwa-2026-09-24.md, 2.9). Te testy pilnują, że gorące
// ścieżki pracują na obiektach wielokrotnego użytku: kolejne wywołania dają
// TE SAME referencje, tylko z nowymi wartościami.

test('opcje strzału AI to obiekty wielokrotnego użytku', async () => {
  const shots = [];
  globalThis.window = {
    npcs: [{ type: 'fighter', fighter: true, x: 300, y: 0, isPirate: true, friendly: false }],
    bullets: [], __npcRocketThreats: [], __playerRocketThreats: [],
    wrapAngle: (a) => Math.atan2(Math.sin(a), Math.cos(a)),
    getUnitKind: (n) => (n.fighter ? 'fighter' : 'frigate'),
    hasShipChip: () => false,
    isLineOfFireBlocked: () => false,
    spawnBulletAdapter: (owner, target, def, opts) => shots.push({ opts, hp: opts.hp, pdTarget: opts.pdTarget })
  };
  const { processAutonomousWeapons } = await import('../src/ai/capitalAI.js');
  const npc = {
    id: 'a', x: 0, y: 0, angle: 0, friendly: true,
    weapons: {
      main: [],
      aux: [
        { hp: { id: 'a0', type: 'aux', x: 0, y: 0, mount: 'ciws_mk1' }, weapon: MASTER_WEAPONS.ciws_mk1 },
        { hp: { id: 'a1', type: 'aux', x: 0, y: 5, mount: 'ciws_mk1' }, weapon: MASTER_WEAPONS.ciws_mk1 }
      ],
      missile: []
    }
  };
  for (let t = 0; t < 3; t += 0.05) processAutonomousWeapons(npc, 0.05);
  assert.ok(shots.length >= 2, `za mało strzałów: ${shots.length}`);
  assert.ok(shots.every((s) => s.opts === shots[0].opts), 'jeden obiekt opcji dla wszystkich strzałów');
  assert.ok(shots.every((s) => s.pdTarget && s.hp), 'wartości wpisane przed wywołaniem');
  assert.equal(shots[0].opts.pdTarget, null, 'po strzale opcje nie trzymają celu');
});

