// Droga w kształcie łuku zaczęta na innej drodze: łata skrzyżowania potrzebuje prostego początku, a łuk go nie ma.
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzMiasto, wykonaj } from '../src/game/cityBuilder/miastoBudowy.js';
import { problemySkrzyzowan } from '../src/game/cityBuilder/grafBudowy.js';

function miastoZUlica() {
  const m = utworzMiasto({});
  assert.ok(wykonaj(m, { typ: 'droga', klasa: 'ulica', ksztalt: 'prosta', punkty: [[182, 0], [1282, 0]] }).ok);
  return m;
}
/** Ćwierć okręgu o promieniu R z punktu (422, 0), odchylona o `kat` stopni od prostopadłej do ulicy. */
function luk(R, kat = 0) {
  const o = kat * Math.PI / 180, p = a => { const x = R - R * Math.cos(a), y = -R * Math.sin(a); return [422 + x * Math.cos(o) - y * Math.sin(o), x * Math.sin(o) + y * Math.cos(o)]; };
  return [p(0), p(Math.PI / 4), p(Math.PI / 2)];
}

test('łuk zaczęty prostopadle na ulicy powstaje w każdej klasie i przy każdym zwykłym promieniu', () => {
  for (const klasa of ['dojazd', 'ulica', 'aleja', 'arteria']) for (const R of [100, 140, 180, 220, 260, 320, 400]) {
    const m = miastoZUlica(), w = wykonaj(m, { typ: 'droga', klasa, ksztalt: 'luk', punkty: luk(R) });
    assert.ok(w.ok, `${klasa} R ${R}: ${w.blad}`);
    assert.deepEqual(problemySkrzyzowan(m.stan), []);
  }
});

test('odchylony łuk i zgłoszone przypadki też przechodzą', () => {
  for (const kat of [-20, -8, 5, 15, 25]) { const w = wykonaj(miastoZUlica(), { typ: 'droga', klasa: 'ulica', ksztalt: 'luk', punkty: luk(240, kat) }); assert.ok(w.ok, `${kat}°: ${w.blad}`); }
  for (const punkty of [[[422, 0], [498.15, -183.85], [682, -260]], [[422, 0], [486.44, -155.56], [642, -220]]]) {
    const w = wykonaj(miastoZUlica(), { typ: 'droga', klasa: 'ulica', ksztalt: 'luk', punkty });
    assert.ok(w.ok, w.blad);
  }
});
