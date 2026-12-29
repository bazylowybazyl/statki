import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { przeplywChmur } from '../dema/ladowanie-cytadeli/przeplywChmur.js';

const R = 5675000, KROK = 1 / 60;
const utworz = () => przeplywChmur({ oslona: { r: 104 }, hamulce: [] }, R, null);
const punkt = lon => new Vector3(-Math.cos(lon), 0, Math.sin(lon));

test('bez wyboru gracza ławicy nie ma, choć cel się zmienia', () => {
  const c = utworz();
  for (let i = 0; i < 200; i++) { c.osLadowiska.copy(punkt(i * 0.01)); c.krokLawicy(KROK, false); assert.equal(c.lawica.value, 0); }
});

test('ławica narasta i gaśnie bez skoku, a pełna ma dokładnie 1', () => {
  const c = utworz();
  c.osLadowiska.copy(punkt(0.3));
  let przed = 0;
  for (let i = 0; i < 200; i++) { c.krokLawicy(KROK, true); assert.ok(c.lawica.value - przed < 0.01 && c.lawica.value >= przed); przed = c.lawica.value; }
  assert.equal(c.lawica.value, 1);
  for (let i = 0; i < 100; i++) { c.krokLawicy(KROK, false); assert.ok(przed - c.lawica.value < 0.02); przed = c.lawica.value; }
  assert.equal(c.lawica.value, 0);
});

test('po zmianie celu najpierw znika nad starym miejscem, a potem narasta nad nowym', () => {
  const c = utworz(), stary = punkt(0.3), nowy = punkt(0.5);
  c.osLadowiska.copy(stary);
  for (let i = 0; i < 300; i++) c.krokLawicy(KROK, true);
  const w = dir => c.osLawicy.value.distanceTo(dir) * R;
  c.osLadowiska.copy(nowy);
  let najnizej = 1, przed = 1;
  for (let i = 0; i < 400; i++) {
    c.krokLawicy(KROK, true);
    if (c.lawica.value > 0 && i < 40) assert.ok(w(stary) < 1, 'gaśnie na starym miejscu');
    assert.ok(Math.abs(c.lawica.value - przed) < 0.02);
    przed = c.lawica.value; najnizej = Math.min(najnizej, przed);
  }
  assert.equal(najnizej, 0);
  assert.equal(c.lawica.value, 1);
  assert.ok(w(nowy) < 1);
});
