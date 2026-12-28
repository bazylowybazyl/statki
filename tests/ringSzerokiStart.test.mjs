import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/ladRingu.mjs';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { DOL, LICO } from '../src/game/ringSzeroki/wymiary.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { PODEJSCIE_ZIEMI } from '../src/gra/stocznia/stanStoczni.js';
import { miejscaLadu, startTestowy, startPoF2, pamietajF2, startLotu, miejsceLotu, START_KOLEI, TEREN_WZORCOWY } from '../src/gra/ringSzeroki/start.js';

test('Wcześniejszy wybór w F2 nie zmienia startu gałęzi ani opcji innego układu', () => {
  const opcje = miejscaLadu(PODEJSCIE_ZIEMI, { droga: { orbita: { ladRingu: {} } } });
  assert.equal(miejscaLadu(PODEJSCIE_ZIEMI, { droga: { orbita: {} } }), PODEJSCIE_ZIEMI);
  const magazyn = { getItem: () => JSON.stringify({ 'podejscieC.duzaZiemia': 'TUNEL', planeta21: 'mars', ukladPlanet: 'dawny' }), setItem() {} };
  const R = utworzRejestr({ magazyn, start: startTestowy(true) });
  assert.equal(R.dodaj(opcje), START_KOLEI);
  assert.equal(utworzRejestr({ start: startTestowy(false) }).dodaj(opcje), 'BRAMA');
  assert.equal(utworzRejestr({ magazyn }).dodaj(opcje), 'TUNEL');
  for (const id of ['RONDO', 'NAD_LADEM', TEREN_WZORCOWY, 'PLECY', 'MIASTO_ALEJA', 'MIASTO_PLAC', 'MIASTO_DOKI', 'MIASTO_WYSOKO', START_KOLEI]) {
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

test('Start „Teren wzorcowy” stoi w Słońcu nad lądem przed odcinkiem, z kursem w jego stronę', () => {
  const uklad = zbudujDuzyUklad(20261213), ring = uklad.planets.find(p => p.ringTN).ringTN, { orbita: o, srodek: S } = ring.plan, u = { X: 0, Y: 0 };
  const lad = utworzLad(o); let g = null;
  assert.ok(miejsceLotu(TEREN_WZORCOWY) && !miejsceLotu(START_KOLEI));
  startLotu({ uklad, u, F: { ustawGracza: (x, y, z, kurs) => { g = { x: x - S.x, y: y - S.y, z, kurs }; } } }, { srodekRingu: S, droga: { orbita: o } }, TEREN_WZORCOWY);
  const rho = Math.hypot(g.x, g.y), s = ((o.kat - Math.atan2(g.y, g.x)) * o.r + o.obwod) % o.obwod;
  assert.ok(s > 4374000 && s < 4640000, 'w Słońcu, przed masywem');
  assert.ok(o.r + LICO - rho - lad.probka(lad.przekroj(s), g.z - DOL, {}).h > 4000);
  const a = Math.atan2(g.y, g.x); assert.ok(Math.cos(g.kurs) * Math.sin(a) - Math.sin(g.kurs) * Math.cos(a) > .999);
});

test('Starty w mieście wojskowym stoją w wolnym miejscu, w alei i na placu dziobem wzdłuż alei', async () => {
  const { orientacjaStartu } = await import('../src/okrety-szkielet/lotPlanetarny.js'), { utworzMiastoWojskowe } = await import('../src/game/ringSzeroki/miastoZderzenia.js');
  const uklad = zbudujDuzyUklad(20261213), P = uklad.planets.find(p => p.ringTN), { orbita: o, srodek: S } = P.ringTN.plan, miasto = utworzMiastoWojskowe({ orbita: o }), Q = new Float64Array(8);
  for (const [id, wPoprzek] of [['MIASTO_ALEJA', 1], ['MIASTO_PLAC', 1], ['MIASTO_DOKI', 0], ['MIASTO_WYSOKO', 1]]) startLotu({ uklad, u: { X: 0, Y: 0 }, F: { ustawGracza: (x, y, z, kurs) => {
    const R = orientacjaStartu({ baza: new Float64Array(9), k: { x: S.x, y: S.y, R: 6371000, ladRingu: o.ladRingu } }, x, y, z, kurs), a = Math.atan2(y - S.y, x - S.x); assert.ok(Math.abs(R[6] - wPoprzek) < .001, `${id}: dziób ${R[6]}`); assert.ok(-Math.cos(a) * R[2] - Math.sin(a) * R[5] > .999, `${id}: góra kadłuba ku Ziemi`);
    for (let d = 0; d < 2500; d += 250) { Q[0] = (o.kat - a) * o.r + (wPoprzek ? 0 : d) + (o.kat - a < 0 ? 2 * Math.PI * o.r : 0); Q[1] = Math.hypot(x - S.x, y - S.y) - o.r; Q[2] = z + (wPoprzek ? d : 0); Q[3] = 400; miasto.zbierz(Q); assert.ok(Q[3] > 340, `${id}: ${Q[3]} m do ściany po ${d} m`); }
  } } }, { srodekRingu: S, droga: { orbita: o } }, id);
});
