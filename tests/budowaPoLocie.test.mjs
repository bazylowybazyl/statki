import { test } from 'node:test';
import assert from 'node:assert/strict';
import { przygotujPole, probka, TAU } from '../src/game/planeta21/pole.js';
import { pokrycieLasu, wilgocGruntu, zwarcie } from '../src/game/planeta21/pokrycie.js';
import { skanuj } from '../dema/ladowanie-cytadeli/skaner.js';
import { mapaLadowiska } from '../dema/budowa-miasta/mapaLadowiska.js';
import { adresBudowy, odczytajLadowisko } from '../dema/budowa-miasta/ladowisko.js';
import { mapaWMiescie, przesunKierunek } from '../dema/budowa-miasta/miejscePlanety.js';

function teren(h) {
  const width = 32, height = 16, n = width * height;
  return przygotujPole({ width, height, data: new Uint8Array(4 * n), heightM: new Int16Array(n).fill(h),
    temp: new Uint8Array(n).fill(178), moist: new Uint8Array(n).fill(165) }, 5675000, 21);
}
const cel = { lon: 0.5, lat: 0.36 };
const p = teren(210), n = 65, a = mapaLadowiska(p, cel, n);
const mapa = mapaWMiescie({ ...a, n }, a.srodek);
const srodek = (n - 1) / 2;

test('adres przenosi współrzędne w radianach bez zaokrąglenia i pomija błędne lądowiska', () => {
  for (const punkt of [cel, { lon: -Math.PI, lat: 1.568 }, { lon: 1.15e-9, lat: -0.7216984523493178 }]) {
    const url = new URL(adresBudowy(punkt), 'http://localhost/dema/ladowanie-cytadeli.html');
    assert.equal(url.pathname, '/dema/budowa-miasta.html');
    assert.deepEqual(odczytajLadowisko(url.hash), punkt);
  }
  for (const hash of ['', '#skrocone', '#ladowisko=,0', '#ladowisko=3.15,0', '#ladowisko=0,1.57',
    '#ladowisko=NaN,0', '#ladowisko=Infinity,0', '#ladowisko=0,0,1']) {
    assert.equal(odczytajLadowisko(hash), null);
  }
});

test('budowa po locie zaczyna się dokładnie pod Iglicą, także po obrocie o 360°', () => {
  const skan = skanuj(p, zwarcie, cel.lon, cel.lat);
  assert.deepEqual(a.miejsce.skan, skan);
  assert.equal(a.height[srodek * n + srodek], Math.fround(skan.wysokosc));
  assert.equal(a.srodek.odSrodka, 0);
  assert.equal(mapa.co(0, 0).wysokosc, 0);
  assert.equal(mapa.co(0, 0).woda, false);
  assert.equal(mapa.pokrycie(0, 0, {}).las, 0);
  const b = mapaLadowiska(p, { ...cel, lon: cel.lon + TAU }, n);
  assert.deepEqual(a.cover, b.cover);
  assert.deepEqual(a.pokrycie, b.pokrycie);
  assert.throws(() => mapaLadowiska(teren(-1000), cel, 5), /Ocean/);
});

test('północ jest w górze rastra, wschód po prawej, las i normalne pochodzą z próbek lotu', () => {
  let skrajLasu = false;
  for (const [x, y] of [[0, 500], [500, 0], [-600, 400], [0, -600], [500, -480], [480, 440]]) {
    const [X, Y, Z] = przesunKierunek(a.miejsce.dir, x, y, p.R / 1000);
    const s = probka(p, Math.atan2(Z, -X), Math.asin(Y));
    const k = (srodek - y / a.cellM) * n + srodek + x / a.cellM;
    assert.equal(a.height[k], Math.fround(s.h));
    assert.ok(Math.abs(mapa.co(x, y).wysokosc - (s.h - a.miejsce.skan.wysokosc)) < 0.006);
    const gestosc = pokrycieLasu(p, s, wilgocGruntu(s));
    assert.ok(Math.abs(mapa.pokrycie(x, y, {}).las - gestosc) < 1 / 255);
    if (gestosc > 0.05 && gestosc < 0.95) skrajLasu = true;
    const dx = a.height[k + 1] - a.height[k - 1], dy = a.height[k - n] - a.height[k + n];
    const skala = 127 / Math.sqrt(dx * dx + dy * dy + 4 * a.cellM * a.cellM);
    assert.equal(a.pokrycie[4 * k + 2], Math.round(128 - dx * skala));
    assert.equal(a.pokrycie[4 * k + 3], Math.round(128 - dy * skala));
  }
  assert.ok(skrajLasu, 'przynajmniej jedna próbka zawiera częściowe pokrycie lasem');
});
