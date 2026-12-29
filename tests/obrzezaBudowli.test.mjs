// Obrzeża budowli: grunt strefy dochodzi do działki budowli, która w nią wjechała; bez malowania i bez budowli obrzeży nie ma.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gruntStrefy, utworzMiasto, wczytajMiasto, wykonaj, zapiszMiasto } from '../src/game/cityBuilder/miastoBudowy.js';
import { BUDOWLE, dopasujBudowle, wBudowli } from '../src/game/cityBuilder/budowleBudowy.js';
import { obrzezaBudowli } from '../src/game/cityBuilder/obrzezaBudowli.js';
import { komorkaPod } from '../src/game/cityBuilder/komorkiBudowy.js';
import { poleKsztaltu, wKsztalcie } from '../src/game/cityPlan/ksztalty.js';

const ok = (m, p) => { const r = wykonaj(m, p); assert.ok(r.ok, `${p.typ}: ${r.blad}`); return r; };
function miasto(strefa) {
  const m = utworzMiasto({ ziarno: 417 }), w = m.stan.wezly.find((q) => q.wylot === 'E'), E = [w.x, w.y];
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 700, E[1]]], klasa: 'aleja' });
  if (strefa) ok(m, { typ: 'wylej', x: E[0] + 300, y: E[1] + 40, strefa });
  return { m, E };
}

test('między działką a strefą nie zostaje goła ziemia', () => {
  const { m, E } = miasto('mieszkaniowa'), siatka = [];
  for (let x = E[0] + 200; x < E[0] + 420; x += 3) for (let y = E[1] + 20; y < E[1] + 120; y += 3) if (komorkaPod(m.komorki, x, y)) siatka.push([x, y]);
  assert.ok(siatka.length > 200);
  assert.deepEqual(obrzezaBudowli(m), []);
  const b = dopasujBudowle(m.stan, 'przychodnia', E[0] + 311, E[1] + 60);
  ok(m, { typ: 'budowla', ...b });
  const O = obrzezaBudowli(m), stoi = m.stan.budowle[0];
  assert.ok(O.length >= 1); assert.equal(O[0].typ, 'mieszkaniowa');
  // każdy punkt dawnych komórek jest teraz komórką, działką albo obrzeżem (z zapasem na brzeg)
  const dziury = siatka.filter(([x, y]) => !komorkaPod(m.komorki, x, y) && !wBudowli(stoi, x, y, 0.3) && !O.some((s) => wKsztalcie(s.ksztalt, x, y)));
  assert.ok(dziury.length <= 0.01 * siatka.length, `dziur: ${dziury.length} z ${siatka.length}`);
  for (const s of O) assert.ok(!wKsztalcie(s.ksztalt, stoi.x, stoi.y), 'obrzeże nie wchodzi pod budowlę');
  const { kawalki } = gruntStrefy(O[0], [], { wypelnienia: false });
  assert.ok(kawalki.length >= 1 && kawalki.every((k) => k.pozycje.every(Number.isFinite)));
  assert.ok(poleKsztaltu(O[0].ksztalt) < BUDOWLE.przychodnia.dl * BUDOWLE.przychodnia.gl);
  // pochodna stanu: te same klucze po zapisie i wczytaniu, cofnięcie zdejmuje obrzeże
  assert.deepEqual(obrzezaBudowli(wczytajMiasto(zapiszMiasto(m))).map((s) => s.klucz), O.map((s) => s.klucz));
  ok(m, { typ: 'cofnij' }); assert.deepEqual(obrzezaBudowli(m), []);
});

test('budowla poza strefą stoi w naturze', () => {
  const { m, E } = miasto(null);
  ok(m, { typ: 'budowla', ...dopasujBudowle(m.stan, 'szpital', E[0] + 300, E[1] + 60) });
  assert.deepEqual(obrzezaBudowli(m), []);
});
