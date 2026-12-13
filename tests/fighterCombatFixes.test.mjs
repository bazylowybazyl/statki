import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Poprawki z audytu myśliwców (2026-09-23) — strażniki strukturalne modułów obrazu.

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
// Słuchacz 3D strzałów: WeaponFx (efekty broni z dema bronie-webgpu, zadanie 17 — dawniej
// src/3d/weapon3DSystem.js).
const weaponFx = read('../src/3d/weapons/weaponFx.js');
const core3d = read('../src/3d/core3d.js');

function sliceFunction(source, header) {
  const start = source.indexOf(header);
  assert.ok(start >= 0, `brak: ${header}`);
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`niedomknięta funkcja: ${header}`);
}

test('the 3D listener of weapon-fired events looks only at the shooter turrets', () => {
  // Lufa, odrzut i wstrząs tylko z wieżyczek strzelca (wylot i wiązka ciągła).
  assert.match(weaponFx, /this\._muzzle\(w, x, y, detail\.shooter \|\| null, detail\.dirX, detail\.dirY, pre\)/);
  // RW-26: wylot tylko z wieżyczek strzelca (shotMuzzle — bez odrzutu); odrzut zadaje strona gry tą samą regułą.
  assert.match(weaponFx, /Turret2D\.shotMuzzle\(key, x, y, shooter\)/);
  assert.match(weaponFx, /Turret2D\.findTurretSlot\([^;]*detail\.shooter/);
});

// Wstrząs od strzałów dokładał tylko Core3D.syncCamera — sceny Three drgały,
// a kanwa 2D (wieżyczki, myśliwce) stała i warstwy się rozjeżdżały.
test('Core3D.syncCamera does not add weapon shake on its own (shake belongs to the shared camera)', () => {
  const sync = sliceFunction(core3d, 'syncCamera(gameCamera, viewWidth, viewHeight, viewOffsetX = 0) {');
  assert.doesNotMatch(sync, /shake\?\.[xy]/, 'syncCamera nie może sam dokładać wstrząsu');
});
