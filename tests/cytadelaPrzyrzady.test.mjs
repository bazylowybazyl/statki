import test from 'node:test';
import assert from 'node:assert/strict';
import { odczytyIglicy } from '../dema/ladowanie-cytadeli/odczyty.js';
import { odczyty, utworzPrzyrzady } from '../src/gra/planeta21/przyrzady.js';

const rad = Math.PI / 180;
const lot = {
  cel: { wysokosc: 724, stokX: 2 * rad, stokY: -rad },
  h: 11700, nad: 10500, v: 300, vh: -180, mach: 0.9, katPodstawy: 45 * rad
};

test('Iglica po łuku ma odrębną wysokość nad morzem, podłoże pod sobą i prędkość pionową', () => {
  const bufor = {};
  assert.equal(odczytyIglicy(lot, bufor), bufor);
  const o = odczyty(bufor);
  assert.equal(o.h, 12424);
  assert.equal(o.przeswit, 10500);
  assert.equal(o.v, 300);
  assert.equal(o.vz, -180);
  assert.equal(o.mach, 0.9);
  assert.equal(o.kat, 45);
  assert.equal(o.grunt, null);
});

test('przy zejściu pionowym przyrządy uwzględniają obie osie stoku i wyrównanie pod podporami', () => {
  const s = { ...lot, h: 1000, nad: 1000, katPodstawy: 0 };
  const bufor = odczytyIglicy(s, {});
  const { wzgledem } = odczyty(bufor).grunt;
  assert.ok(Math.abs(wzgledem.kat + 2) < 1e-10);
  assert.ok(Math.abs(wzgledem.przechyl - 1) < 1e-10);
  s.h = s.nad = 560;
  odczytyIglicy(s, bufor);
  assert.ok(Math.abs(Math.tan(bufor.stokX) - Math.tan(s.cel.stokX) / 2) < 1e-10);
  s.h = s.nad = 10;
  const nisko = odczyty(odczytyIglicy(s, bufor));
  assert.deepEqual(nisko.grunt.wzgledem, { kat: 0, przechyl: 0 });
  assert.equal(nisko.przeswit, 10);
});

test('horyzont Iglicy podpisuje podstawę, domyślny horyzont okrętu zachowuje dziób', () => {
  const napisy = [];
  const g = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    fillText: napis => napisy.push(napis)
  }, { get: (obiekt, klucz) => obiekt[klucz] ?? (() => {}) });
  const s = odczytyIglicy(lot, {});
  utworzPrzyrzady({ podpisPochylenia: 'podstawa' }).rysuj(g, s, 0);
  assert.ok(napisy.some(n => n.startsWith('podstawa +45°')));
  assert.ok(napisy.includes('−180'));
  napisy.length = 0;
  utworzPrzyrzady().rysuj(g, s, 0);
  assert.ok(napisy.some(n => n.startsWith('dziób +45°')));
});
