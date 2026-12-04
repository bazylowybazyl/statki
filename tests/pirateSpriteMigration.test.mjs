import test from 'node:test';
import assert from 'node:assert/strict';
import { migratePirateSpriteLayout } from '../src/data/pirateSpriteMigration.js';
import { SHIP_EDITOR_DEFAULTS } from '../src/data/hardpointEditorDefaults.js';
import { NAV_LIGHT_LAYOUT } from '../src/data/shipNavLights.js';

test('Iron Skull: sprite z rzutu modelu z Blendera (rewizja 3) — zapis sprzed rewizji ustępuje układowi domyślnemu', () => {
  const base = SHIP_EDITOR_DEFAULTS.ships.pirate_battleship;
  assert.equal(base.spriteRevision, 3);
  // liczby gniazd jak przed modelem (zestawy broni NPC i gracza bez zmian): 8 głównych, 6 pomocniczych, 5 specjalnych, 4 dysze MAIN
  const count = (t) => base.hardpoints.filter((p) => p.type === t).length;
  assert.deepEqual([count('main'), count('aux'), count('special'), base.engines.main.length], [8, 6, 5, 4]);
  for (const saved of [
    { hardpoints: [{ id: 'm_p5pgvkj', type: 'special', x: -145.47, y: -105.35, mount: 'rail' }] },
    { spriteRevision: 2, hardpoints: [{ id: 'm_p5pgvkj', type: 'special', x: -235.5, y: -189.5 }] }
  ]) {
    const migrated = migratePirateSpriteLayout('pirate_battleship', saved);
    assert.deepEqual(migrated.hardpoints, base.hardpoints);
    assert.deepEqual(migrated.engines, base.engines);
    assert.equal(migrated.spriteRevision, 3);
    assert.notStrictEqual(migrated, base, 'kopia — zapis nie dzieli obiektów z tabelą domyślną');
    assert.strictEqual(migratePirateSpriteLayout('pirate_battleship', migrated), migrated);
  }
});

test('Reaver: sprite z rzutu modelu z Blendera (rewizja 3) — zapis sprzed rewizji ustępuje układowi domyślnemu', () => {
  const base = SHIP_EDITOR_DEFAULTS.ships.pirate_destroyer;
  assert.equal(base.spriteRevision, 3);
  for (const saved of [
    { hardpoints: [{ id: 'm_bcebjuk', type: 'main', x: -100, y: -70 }] },
    { spriteRevision: 2, hardpoints: [{ id: 'm_bcebjuk', type: 'main', x: -316, y: -191 }] }
  ]) {
    const migrated = migratePirateSpriteLayout('pirate_destroyer', saved);
    assert.deepEqual(migrated.hardpoints, base.hardpoints);
    assert.deepEqual(migrated.engines, base.engines);
    assert.equal(migrated.spriteRevision, 3);
    assert.notStrictEqual(migrated, base, 'kopia — zapis nie dzieli obiektów z tabelą domyślną');
    assert.strictEqual(migratePirateSpriteLayout('pirate_destroyer', migrated), migrated);
  }
});

test('custom markers retain normalized position and empty arrays remain intentional', () => {
  const saved = {
    hardpoints: [{ id: 'custom', x: 140.8, y: -153.6, type: 'aux', rot: 33 }],
    engines: { main: [], side: [{ id: 'side', x: 0, y: -153.6, offsetX: 28.16 }] },
    cores: [{ id: 'reactor', x: 0, y: 0, r: 20 }],
    lights: { navLayout: NAV_LIGHT_LAYOUT, position: [{ id: 'light', x: 140.8, y: 0, color: '#ff0000' }] }
  };
  const migrated = migratePirateSpriteLayout('pirate_frigate', saved);
  assert.ok(Math.abs(migrated.hardpoints[0].x - 97.1) < 1e-9);
  assert.ok(Math.abs(migrated.hardpoints[0].y + 80.9) < 1e-9);
  assert.equal(migrated.hardpoints[0].rot, 33);
  assert.deepEqual(migrated.engines.main, []);
  assert.ok(Math.abs(migrated.engines.side[0].offsetX - 19.42) < 1e-9);
  assert.equal(migrated.lights.position[0].color, '#ff0000');
  assert.strictEqual(migratePirateSpriteLayout('battleship', saved), saved);
});

test('current defaults survive save/reload without being rescaled', () => {
  for (const id of ['pirate_battleship', 'pirate_destroyer', 'pirate_frigate']) {
    const saved = JSON.parse(JSON.stringify(SHIP_EDITOR_DEFAULTS.ships[id]));
    assert.equal(saved.spriteRevision, id === 'pirate_frigate' ? 2 : 3);
    assert.strictEqual(migratePirateSpriteLayout(id, saved), saved);
  }
});
