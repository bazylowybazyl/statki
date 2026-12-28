import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Strażnik JEDNEJ ekonomii (E2, docs/PLAN-ekonomia-rynki.md § 3.2): gospodarka stacji, przewozy i ceny liczą się
// tylko w ruchu v2 (worker, most src/game/trafficBridge.js). Gra nie trzyma własnych magazynów, nie produkuje,
// nie wycenia z marżą doku i nie wozi towaru vanami. Zastępuje strażnik integracji vanów z dawnego
// scripts/tests/transitController.test.mjs (CARGO_DISPATCH_ENABLED = true), który pilnował starej ścieżki.

const ROOT = new URL('../', import.meta.url);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(m?js)$/.test(name)) out.push(path);
  }
  return out;
}

test('stara ekonomia usunięta: pliki i importy', DLUGI, () => {
  for (const file of ['src/game/cargoFleet.js', 'src/game/transitController.js']) {
    assert.equal(existsSync(new URL(file, ROOT)), false, `${file} nie wraca`);
  }
  const offenders = walk(new URL('src', ROOT).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
    .filter(path => /from\s+['"][^'"]*(cargoFleet|transitController)\.js['"]/.test(readFileSync(path, 'utf8')));
  assert.deepEqual(offenders, [], 'nikt w src/ nie importuje starej ekonomii');
});

test('stationCapacity: gra daje ekonomii tylko pojemności magazynów, bez magazynu i produkcji', () => {
  // dawna zakładka INFRASTRUCTURE (src/ui/infrastructureUI.js) usunięta 2026-12-02 — pojemności w src/game/stationCapacity.js
  const cap = readFileSync(new URL('src/game/stationCapacity.js', ROOT), 'utf8');
  assert.ok(!cap.includes('stationEconomy'), 'bez window.Game.stationEconomy');
  assert.ok(!cap.includes('ECONOMY_BUILDING_RULES') && !cap.includes('applyEconomyProduction'), 'bez produkcji');
  assert.ok(cap.includes('export function getStationCapacity'), 'pojemności dla mostu');
  assert.ok(!existsSync(new URL('src/ui/infrastructureUI.js', ROOT)), 'zakładka INFRASTRUCTURE nie wraca');
});
