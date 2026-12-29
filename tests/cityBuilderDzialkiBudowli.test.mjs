// Budowle na zboczu: ziemia nie wychodzi nad podłogę działki, obok droga zostaje na swojej wysokości, a różnicę zamyka mur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUDOWLE } from '../src/game/cityBuilder/budowleBudowy.js';
import { DZIALKA, PoleZabudowy, brylyZabudowy, wysokoscDzialki } from '../src/game/cityBuilder/terenBudowy.js';
import { muryDzialki } from '../src/game/cityBuilder/muryDzialek.js';
import { R } from '../src/game/cityPlan/grunt/przekroje.js';

const teren = (f) => ({ baza: f, wysokosc: f, punkt: (x, y) => ({ z: f(x, y), woda: 999 }), pamiec: new Map() });
const STOK = teren((x) => 0.05 * x);
/** Ulica pod górę wzdłuż X i dwie działki przy niej: małe kasyno, a wyżej hotel. */
const [K, H] = [BUDOWLE['kasyno-male'], BUDOWLE['hotel-miejski']], Y = 13;
const kasyno = { id: 1, rodzaj: 'kasyno-male', x: 700, y: Y + K.gl / 2, obrot: 0 }, hotel = { id: 2, rodzaj: 'hotel-miejski', x: 700 + K.dl / 2 + H.dl / 2, y: Y + H.gl / 2, obrot: 0 };
const stan = (budowle) => ({ wezly: [{ x: 300, y: 0 }, { x: 1200, y: 0 }], krawedzie: [{ a: 0, b: 1, klasa: 'ulica' }], budowle, cytadela: null });
const pole = (budowle, T = STOK) => { const p = new PoleZabudowy({ N: 512 }); p.ustaw(brylyZabudowy(stan(budowle), [], T), T); return p; };
/** Punkty działki, `m` metrów od jej brzegu w głąb. */
function* punkty(b, m = 0.05) {
  const k = BUDOWLE[b.rodzaj], c = Math.cos(b.obrot), s = Math.sin(b.obrot), hx = k.dl / 2 - m, hy = k.gl / 2 - m;
  for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const u = hx * i / 12, v = hy * j / 12; yield [b.x + u * c - v * s, b.y + u * s + v * c]; }
}

test('ziemia nigdzie na działce nie wychodzi nad podłogę budowli, także na skos i obok wyższego sąsiada', () => {
  const zasypane = [];
  for (const budowle of [[kasyno], [kasyno, hotel], [{ ...kasyno, y: 60, obrot: 0.6 }], [{ ...kasyno, y: -60, obrot: Math.PI }]]) {
    const p = pole(budowle); let bylo = 0;
    for (const b of budowle) {
      const L = wysokoscDzialki(STOK, b);
      for (const [x, y] of punkty(b)) {
        bylo = Math.max(bylo, p.bezTarasow(x, y) - L);
        assert.ok(p.wysokosc(x, y) <= L + 1e-6, `${b.rodzaj} (${x.toFixed(1)}, ${y.toFixed(1)}): ${(p.wysokosc(x, y) - L).toFixed(2)} m nad podłogą`);
        assert.ok(p.wysokoscPo(STOK, x, y) <= L + 1e-6);
      }
    }
    zasypane.push(bylo);
  }
  assert.ok(zasypane[0] > 0.3 && zasypane[1] > 1, `stok za łagodny na ten test: ${zasypane.map((v) => v.toFixed(2))}`);
});

test('jezdnia i chodnik obok zostają na swojej wysokości, a grunt bez działek jest ten sam', () => {
  const p = pole([kasyno, hotel]);
  for (let x = 640; x < 860; x += 7) for (const y of [-10, 0, 10]) assert.ok(Math.abs(p.wysokosc(x, y) - p.bezTarasow(x, y)) < 1e-9);
  const pusto = pole([]); assert.ok(!pusto.wDzialce.some((v) => v)); assert.equal(pusto.dzialka(700, 40), null);
});

test('karta dostaje numer działki w każdym oczku, w którym ma ściąć ziemię, a w spornym niższą', () => {
  const p = pole([kasyno, hotel]), nr = (x, y) => p.wDzialce[Math.floor((y - p.x0) / p.oczko) * p.N + Math.floor((x - p.x0) / p.oczko)];
  for (const b of [kasyno, hotel]) { const L = wysokoscDzialki(STOK, b); for (const [x, y] of punkty(b, 0.01)) { const d = p.sloty[nr(x, y)]; assert.ok(d && d.z <= L + 1e-9); } }
  // przejście do wyższego gruntu mieści się w zapasie poza działką, więc oczka muszą go obejmować
  for (const [x, y] of punkty({ ...kasyno }, -DZIALKA.zapas + 0.01)) assert.ok(nr(x, y) > 0, `(${x}, ${y})`);
});

test('po zburzeniu wszystko wraca, a numery działek nie skaczą, gdy dochodzi następna', () => {
  const p = pole([kasyno]), nr = [...p.numery.values()][0], bylo = pole([]);
  p.ustaw(brylyZabudowy(stan([kasyno, hotel]), [], STOK), STOK); assert.equal([...p.numery.values()][0], nr); assert.equal(p.numery.size, 2);
  p.ustaw(brylyZabudowy(stan([]), [], STOK), STOK); assert.equal(p.numery.size, 0); assert.ok(!p.wDzialce.some((v) => v));
  for (const [x, y] of punkty(kasyno)) assert.ok(Math.abs(p.wysokosc(x, y) - bylo.wysokosc(x, y)) < 1e-6);
});

test('mur stoi z boków i z tyłu tam, gdzie obok jest wyżej, a front zostaje otwarty', () => {
  const p = pole([kasyno]), L = wysokoscDzialki(STOK, kasyno), W = muryDzialki(kasyno, L, (x, y) => p.bezTarasow(x, y)); assert.ok(W.length);
  let prawy = 0, naj = -Infinity;
  for (const k of W) {
    assert.ok(k.bezwzgledne);
    for (let i = 0; i < k.pozycje.length / 3; i++) {
      const x = k.pozycje[3 * i] + k.ox - kasyno.x, y = k.pozycje[3 * i + 1] + k.oy - kasyno.y, z = k.pozycje[3 * i + 2]; naj = Math.max(naj, z);
      assert.ok(Math.abs(x) <= K.dl / 2 + 0.11 && Math.abs(y) <= K.gl / 2 + 0.11, `mur poza działką: ${x}, ${y}`);
      if (k.pow[4 * i] === R.kraweznik && k.normalne[3 * i + 2] > 0.9) { assert.ok(y > -K.gl / 2 + 0.45, `korona muru przy samym froncie: ${x}, ${y}`); if (x > K.dl / 2 - 0.5) prawy++; }
    }
  }
  assert.ok(prawy > 4, 'mur od strony wyższego sąsiada'); assert.ok(naj > L + 0.5 && naj < L + 4);
  const rowno = teren(() => 3); assert.deepEqual(muryDzialki(kasyno, 3, rowno.baza), []);
});
