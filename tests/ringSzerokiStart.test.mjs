import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { PODEJSCIE_ZIEMI } from '../src/gra/stocznia/stanStoczni.js';
import { miejscaLadu, startTestowy, START_KOLEI } from '../src/gra/ringSzeroki/start.js';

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
