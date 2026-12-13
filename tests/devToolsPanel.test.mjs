import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const read = (rel) => readFileSync(join(root, rel), 'utf8');

// Panel F12 odchudzony 2026-10-19 (decyzja użytkownika): kredyty, spawn jednostek, zerowanie zapisu. Strojenie
// renderu do panelu nie wraca — obraz rysuje worker renderu, a panel działałby na Core3D strony (bez wpływu na obraz).
test('panel F12: tylko kredyty, spawn i zerowanie zapisu — bez paneli strojenia', () => {
  for (const rel of ['src/ui/bloomTunerPanel.js', 'src/ui/cameraTunerPanel.js']) {
    assert.equal(existsSync(join(root, rel)), false, `${rel} usunięty`);
  }

  const panel = read('src/ui/devTools.js');
  // Bez importów renderu i gry: panel woła tylko globalne API gry (DevEconomy, spawnCallInShip, callServiceTug, …).
  const imports = [...panel.matchAll(/^import .* from '([^']+)';/gm)].map((m) => m[1]);
  assert.deepEqual(imports, ['../data/supportRoster.js']);
  for (const id of ['dt-add-credits-btn', 'dt-spawn-pirate-fleet-btn', 'dt-spawn-enemy-fighters-btn',
    'dt-spawn-support-fleet-btn', 'dt-spawn-unit-btn', 'dt-reset-save-btn']) {
    assert.match(panel, new RegExp(`id="${id}"`), id);
  }
  // Dawne martwe sekcje i haki (suwaki świata, oświetlenie Ziemi, HUD, Performance, panele, teleport) — nie wracają.
  assert.doesNotMatch(panel, /DevConfig|earthLight|hudOffsets|Core3DPerf|RingColors|__destructorPanel|__bloomPanel|devTeleportToPirateStation|setStationScale|localStorage\.setItem/);
});
