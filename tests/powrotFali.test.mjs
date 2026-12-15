import test from 'node:test';
import assert from 'node:assert/strict';
import { StanPlyt, LOT_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { POWROT, PowrotyFal } from '../src/okrety-szkielet/plyty/powrotFali.js';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { DT } from '../src/okrety-szkielet/stale.js';

function odlamki() {
  const M = { n: 5, srodek: new Float32Array(15), typ: [0, 0, 1, 0, 0], klasa: [], wytrz: [1, 1, 1, 1, 1],
    masa: [1, 1, 1, 1, 1], rozmiar: [7, 94, 20, 7, 7] };
  const st = new StanPlyt(M, { P0: new Float32Array(3) });
  st.tBazy = 100;
  for (let i = 0; i < 4; i++) {
    st.wolne.push(i);
    st.stan[i] = 1;
    st.tOderwania[i] = 100.25;
    st.wp[3 * i] = 6e6 + (i === 3 ? 1400 : 210);
    st.wv[3 * i] = 85;
    st.wq[4 * i] = 1;
    st._kotwicz(i, 100.5);
  }
  st.wezLotBrud(() => {});
  return st;
}

test('powrót przecina ruchome odłamki raz, lekka płyta zawraca, ciężka zwalnia i obraca się', () => {
  for (const hz of [60, 120]) {
    const st = odlamki(), okrety = [{ stan: st }], fale = new PowrotyFal();
    fale.dodaj(POWROT.atom, 100, 6e6, 0, 0, POWROT.atom.kula);
    for (let i = 1; i <= 2 * hz; i++) {
      fale.krok(okrety, 100 + i / hz);
      if (i <= hz) assert.equal(st.licz.poruszoneFala, 0);
    }
    assert.equal(fale.n, 0);
    assert.equal(st.licz.poruszoneFala, 3);
    assert.ok(st.wv[0] < 0 && st.wv[3] > 0 && st.wv[3] < 85);
    assert.notEqual(st.ww[4], 0);
    assert.equal(st.wv[9], 85, 'poza falą');
    assert.equal(st.stan[4], 0, 'przypięta');
    assert.equal(st.lotBrudN, 3);
    assert.ok(Math.abs(st.lotP0[0] - 6e6 - 210 - 85 * (st.lotT0[0] - 100.5)) < 1e-6, 'ciągłość położenia');
    assert.equal(st.lot[15], 0.25, 'czas oderwania zachowany po zmianie prędkości');
    assert.equal(st.lot[2 * LOT_FLOAT + 15], -1e6, 'część bez żaru');
    st.tBazy += 60;
    st._zapiszLot(0);
    assert.equal(st.lot[15], -59.75, 'zmiana bazy czasu zachowuje wiek');
  }
});

test('dwa powroty w tym samym czasie są niezależne, zwolniony bit można wykorzystać ponownie', () => {
  const st = odlamki(), okrety = [{ stan: st }], fale = new PowrotyFal();
  for (const t of [100, 100, 102]) {
    if (t === 102) {
      fale.krok(okrety, 101.7);
      assert.equal(st.licz.poruszoneFala, 6);
      assert.equal(fale.n, 0);
    }
    fale.dodaj(POWROT.atom, t, 6e6, 0, 0, POWROT.atom.kula);
  }
  fale.krok(okrety, 103.7);
  assert.ok(st.licz.poruszoneFala > 6);
});

test('Bellator po wybuchu reaktora przekazuje do obrazu lot płyt z pierwotnym czasem oderwania', { skip: !saDaneOkretow }, async () => {
  const sc = await scenaAi('atlas', ['bellator']);
  sc.wnetrznosci.ustaw(true);
  sc.krok();
  const cel = sc.kukly[0], st = cel.stan;
  cel.wn.hp = 0;
  sc.krok();
  assert.equal(sc.powrotyFal.n, 1);
  for (let i = 0; i < Math.ceil(1.3 / DT); i++) sc.krok();
  assert.equal(sc.powrotyFal.n, 0);
  const o = st.wolne.find(i => st.powroty[i] && st.M.typ[i] === 0 && st.stan[i] === 1);
  assert.ok(o >= 0);
  assert.ok(st.lot[o * LOT_FLOAT + 3] > st.lot[o * LOT_FLOAT + 15] + 0.4);
  assert.ok(st.licz.poruszoneFala <= st.licz.oderwane);
});
