import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { PODEJSCIE_ZIEMI } from '../src/gra/stocznia/stanStoczni.js';
import { miejscaLadu, startTestowy, startPoF2, pamietajF2, START_KOLEI } from '../src/gra/ringSzeroki/start.js';

test('Wcześniejszy wybór w F2 nie zmienia startu gałęzi ani opcji innego układu', () => {
  const opcje = miejscaLadu(PODEJSCIE_ZIEMI, { droga: { orbita: { ladRingu: {} } } });
  assert.equal(miejscaLadu(PODEJSCIE_ZIEMI, { droga: { orbita: {} } }), PODEJSCIE_ZIEMI);
  const magazyn = { getItem: () => JSON.stringify({ 'podejscieC.duzaZiemia': 'TUNEL', planeta21: 'mars', ukladPlanet: 'dawny' }), setItem() {} };
  const R = utworzRejestr({ magazyn, start: startTestowy(true) });
  assert.equal(R.dodaj(opcje), START_KOLEI);
  assert.equal(utworzRejestr({ start: startTestowy(false) }).dodaj(opcje), 'BRAMA');
  assert.equal(utworzRejestr({ magazyn }).dodaj(opcje), 'TUNEL');
  for (const id of ['RONDO', 'NAD_LADEM', 'PLECY', START_KOLEI]) {
    assert.equal(R.ustaw('podejscieC', id), true);
    assert.equal(R.wartosc('podejscieC'), id);
  }
  assert.equal(R.wpis('podejscieC').tryb, 'naZywo');
});

test('Świadomy wybór Dawnego układu i Planety 21 w F2 działa w tej karcie po Zastosuj', () => {
  const m = new Map(), sesja = { getItem: k => m.get(k), setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
  const start = startPoF2(sesja, true);
  const R = utworzRejestr({ start });
  pamietajF2(R, sesja, start);
  for (const [id, wartosc] of [['ukladPlanet', 'dawny'], ['planeta21', 'ring']]) {
    R.dodaj({ id, domyslna: start[id], tryb: 'przeladuj', opcje: [{ wartosc: start[id] }, { wartosc }] });
    R.ustaw(id, wartosc);
  }
  assert.equal(startPoF2(sesja, false), null);
  assert.deepEqual(startPoF2(sesja, true), { ...start, ukladPlanet: 'dawny', planeta21: 'ring' });
  assert.deepEqual(startPoF2(sesja, true), start);
});
