// Tafle budynków tn-1 stoją na nogach: eksport glTF odwraca `v`, a materiał liczy rolety, poprzeczki i znaki od dołu szyby.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prostujTafle } from '../dema/budowa-miasta/budowleTn.js';
import { PALETA_TN } from '../dema/budowa-miasta/materialTn.js';

const KROK = 13, UV1 = 3, ROLA = 8;
/** Po dwa wierzchołki (dół i góra tafli) na rolę, tak jak przychodzą ze starego eksportu: u dołu v = 1, u góry 0. */
function dane(role) {
  const st = new Float32Array(role.length * 2 * KROK);
  role.forEach((r, i) => { for (const g of [0, 1]) { const o = (2 * i + g) * KROK; st[o + UV1] = 1 - g; st[o + ROLA] = r; } });
  return st;
}
const nr = nazwa => PALETA_TN.indexOf(nazwa);

test('model bez znacznika: okna, drzwi, witryny, szyldy i ekrany dostają dół na dole', () => {
  const role = ['okno', 'okno-biuro', 'drzwi', 'witryna', 'szyld', 'ekran', 'szklo-hali', 'para', 'zar'].map(nr);
  assert.ok(role.every(r => r >= 0));
  // Rola niesie też wnętrze loggii (+32), numer ruchu (× 64) i ułamek klucza szyby.
  const st = dane([...role, nr('okno') + 32, nr('okno') + 64 * 5 + 0.25]);
  assert.equal(prostujTafle(st, st.length / KROK, { umowa: 'tn-1' }), st.length / KROK);
  for (let k = 0; k < st.length / KROK; k++) assert.equal(st[k * KROK + UV1], k % 2, `wierzchołek ${k}`);
});

test('model ze znacznikiem i role bez góry i dołu zostają bez zmian', () => {
  const st = dane([nr('okno'), nr('witryna')]), kopia = st.slice();
  assert.equal(prostujTafle(st, 4, { uv1_v: 'w-gore' }), 0);
  assert.deepEqual(st, kopia);
  const inne = dane(['okladzina', 'neon-cyjan', 'lampa-ostrz', 'pasy'].map(nr)), k2 = inne.slice();
  assert.equal(prostujTafle(inne, 8, {}), 0);
  assert.deepEqual(inne, k2);
});

test('znacznik mają nowe modele, a stare domy go nie mają', () => {
  const uv = n => JSON.parse(readFileSync(new URL(`../dema/budynki-miasta/tn2/${n}.json`, import.meta.url))).uv1_v;
  assert.equal(uv('tn-bo-hotel-miejski'), 'w-gore');
  assert.equal(uv('tn-dw-78x52-h-z1'), undefined);
});
