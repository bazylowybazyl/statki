// Tor szybkiego ruchu na ringu Terra Novy: oś, przerwa, jazda i ruch na pasach bocznych, na Planecie 21 i przy dużej Ziemi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planOrbity21, punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { PRZERWA_21, sektorWPrzerwie21, ustawPrzerwe21, wPrzerwie21 } from '../src/game/tor21/przerwa21.js';
import { KOTWICE_TORU, ODCINKI_TORU, PASY_TORU, POL_PLATFORMY, RUCH_TORU, Z_TORU, modulToru, utworzTrase21 } from '../src/game/tor21/trasa21.js';

const M = wymiaryStoczni(undefined, 'C');
const ring = (R) => planOrbity21({ R, x: 0, y: 0 }, { x: 1.5e8, y: 9.5e6, R: 7e6 }, M).orbita;
const PLANETY = [['Planeta 21', 5675000], ['Ziemia', 6371000]];

test('Tor 21: odcinki stykają się i zgadzają z tabelą z Blendera', () => {
  for (let i = 1; i < ODCINKI_TORU.length; i++) assert.equal(ODCINKI_TORU[i][0], ODCINKI_TORU[i - 1][1]);
  assert.deepEqual([159, 160, 238, 239, 240, 397, 398, 509, 746, 747, 857, 858, 972, 973, 997, 1040].map(modulToru),
    [null, 'o_grzbiet', 'o_grzbiet', 'kotwice', 'o_struna', 'kotwice', 'o_akcelerator', 'kotwice', 'kotwice', 'o_akwedukt', 'o_akwedukt', 't_struna', 't_struna', 't_akwedukt', 't_akwedukt', null]);
  assert.deepEqual(Object.keys(KOTWICE_TORU).map(Number), [239, 397, 509, 746, 972]);
});

for (const [nazwa, R] of PLANETY) {
  const o = ring(R), T = utworzTrase21(o), wy = {};

  test(`Tor 21, ${nazwa}: oś przechodzi z kanału na tor i z powrotem bez skoku, pochylenie to cięciwa pod platformą`, () => {
    assert.equal(T.os(T.sA - 1, wy).z, 0);
    assert.equal(T.os(T.sZejscia + 1, wy).z, Z_TORU);
    assert.equal(T.os(T.sRampy, wy).z, Z_TORU);
    assert.ok(Math.abs(T.os(T.sKorony, wy).z) < 1e-6);
    const h = 5, P = POL_PLATFORMY;
    for (let s = T.sA - 2000; s < T.sKorony + 2000; s += 971) {
      const w = (x) => T.os(x, {}).z, kat = T.os(s, {}).kat;
      assert.ok(Math.abs((w(s + P) - w(s - P)) / (2 * P) - Math.tan(kat)) < 1e-9, `cięciwa w ${s}`);
      assert.ok(Math.abs((w(s + h) - w(s - h)) / (2 * h) - Math.tan(kat)) < .024, `styczna w ${s}`);      // do 1,3°, tylko przy końcach rampy
      assert.ok(Math.abs(kat) < .4);
    }
    assert.ok(Math.abs(T.os(T.sKorony, wy).kat) < 1.4 * Math.PI / 180 && T.os(T.sKorony + P, wy).kat === 0);
    // wjazd na rampę i wyjazd z niej: tempo pochylenia narasta, zamiast zacząć się od razu (krok 60 Hz, prędkość jazdy)
    let tempo = 0, skok = 0;
    for (let s = T.sRampy - 1500, k0 = 0; s < T.sKorony;) {
      const v = T.limit(s), k = T.os(s += v / 60, wy).kat, t = (k - k0) * 60;
      skok = Math.max(skok, Math.abs(t - tempo)); tempo = t; k0 = k;
    }
    assert.ok(skok < 1.2 * Math.PI / 180, `skok tempa pochylenia ${skok * 180 / Math.PI}°/s`);
  });

  test(`Tor 21, ${nazwa}: poza leży na osi ringu, planeta po prawej, dziób wzdłuż jazdy`, () => {
    for (const s of [T.sStart, 1000e3, T.sRampy + 5000]) {
      const p = T.poza(s, 0, 0, {}), q = punktOrbity21({ x: 0, y: 0 }, o, s), d = T.poza(s + 1, 0, 0, {});
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1e-6 && Math.abs(p.kurs - q.kurs) < 1e-12);
      const v = [d.x - p.x, d.y - p.y], dl = Math.hypot(...v);
      assert.ok((v[0] * Math.cos(p.kurs) + v[1] * Math.sin(p.kurs)) / dl > .999999);
      // na prawo od dzioba jest środek ringu
      assert.ok(-p.x * Math.sin(p.kurs) + -p.y * -Math.cos(p.kurs) > 0);
      const nad = T.poza(s, 0, 100, {});
      assert.ok(Math.abs(Math.hypot(nad.x - p.x, nad.y - p.y, nad.z - p.z) - 100) < 1e-6);
    }
    const b = T.poza(T.sRampy + 9000, 1550, 0, {}, true);
    assert.equal(b.z, Z_TORU); assert.equal(b.kat, 0);
  });

  test(`Tor 21, ${nazwa}: wyrzutnia, trzy etapy prędkości z kopami przy kotwicach, hamowanie przed miastem i prędkość bojowa przy Koronie`, () => {
    for (const dt of [1 / 60, 1 / 120]) {
      const st = { s: T.sStart, v: 0 };
      const K = o.krok, w = {}, przy = {}, kop = { 239: 0, 509: 0 }; assert.equal(st.s, 158.4672 * K);
      let vMax = 0, t = 0, poprzednia = 0, koniec = false, vRampy = 0, naj = 0, szczyt = 0, hamulec = 0, granica = '';
      while (!koniec && t < 200) {
        koniec = T.krok(st, dt); t += dt; vMax = Math.max(vMax, st.v);
        if (!vRampy && st.s >= T.sRampy) vRampy = st.v;
        const n = st.s / K, a = (st.v - poprzednia) / dt;
        for (const q of [160, 239, 398, 509, 747, 858]) if (n >= q) przy[q] ??= st.v;
        if (a > 9000) kop[n < 400 ? 239 : 509] += dt;
        szczyt = Math.max(szczyt, a); if (n < 858) hamulec = Math.min(hamulec, a); else granica = Math.min(granica || 0, a);
        if (st.v > 89000) naj += dt;
        if (n >= RUCH_TORU.do && n < 997) assert.ok(st.v <= 30000, `w tunelu ${st.v}`);
        assert.ok(st.v >= 0 && !(n < 239) || st.v <= 30000);
        poprzednia = st.v;
      }
      assert.ok(koniec && Math.abs(vMax - RUCH_TORU.najszybciej) < 1 && RUCH_TORU.etapy.at(-1).v === RUCH_TORU.najszybciej);
      assert.ok(przy[160] > 3500 && przy[160] <= 4100, `pod Bramą ${przy[160]}`);
      for (const [q, v] of [[239, 30000], [398, 60000], [509, 60000], [747, 90000], [858, RUCH_TORU.tunel]]) assert.ok(Math.abs(przy[q] - v) < 400, `przęsło ${q}: ${przy[q]}`);
      // kop trwa ok. dwóch sekund powyżej 9 km/s² i jest dużo mocniejszy od rozpędu z miasta
      for (const q of Object.values(kop)) assert.ok(q > 1.4 && q < 2.6, `kop ${q} s`);
      assert.ok(szczyt > 2.5 * RUCH_TORU.etapy[1].a && szczyt < 22000 && hamulec < -30000 && hamulec > -40000 && granica > -5600, `${szczyt} / ${hamulec} / ${granica}`);
      assert.ok(naj > 3.1, `pełna prędkość ${naj} s`);
      assert.equal(T.nastepnyKop(240 * K, w).droga, 269 * K); assert.equal(w.v, 60000); assert.equal(T.nastepnyKop(510 * K, w).droga, Infinity);
      assert.ok(Math.abs(vRampy - RUCH_TORU.rampa) < 120, `na rampie ${vRampy}`);
      assert.equal(st.s, T.sKorony); assert.equal(st.v, RUCH_TORU.koniec);
      assert.ok(Math.abs(t - T.czasPrzejazdu()) < .2 && t > 46 && t < 52, `czas ${t}`);
    }
  });

  test(`Tor 21, ${nazwa}: bez rozjazdów zostają dwa dawne pasy boczne, a statki jadą po nich płynnie`, () => {
    assert.deepEqual(Object.keys(T.ruch.pasy).sort(), Object.keys(PASY_TORU).sort());
    for (const [pas, P] of Object.entries(T.ruch.pasy)) {
      const zbierz = (t) => { const w = []; T.ruch.pojazdy(pas, t, P.od * o.krok, P.do * o.krok, (s, r, i, v) => w.push({ s, i, v })); return w.sort((x, y) => x.s - y.s); };
      for (let t = 0; t < 400; t += 47.3) {
        const w = zbierz(t); assert.ok(w.length > 20, `${pas}: ${w.length}`);
        for (let i = 1; i < w.length; i++) assert.ok(w[i].s - w[i - 1].s > 950, `${pas}: odstęp ${w[i].s - w[i - 1].s}`);
        const s0 = w[4], po = zbierz(t + 1 / 60).find((q) => q.i === s0.i && Math.abs(q.s - s0.s) < 2000);
        assert.ok(po && Math.abs((po.s - s0.s) * 60 - P.zwrot * s0.v) < 400);
      }
    }
  });

  test(`Tor 21, ${nazwa}: przerwa obejmuje przęsła 160–857, także po okrążeniu, i nie zmienia ringu bez niej`, () => {
    const q = ring(R);
    assert.equal(sektorWPrzerwie21(q, 500), false); assert.equal(wPrzerwie21(q, 1e6, 500), false);
    ustawPrzerwe21(q);
    for (const [k, tak] of [[159, false], [160, true], [857, true], [858, false], [500 - q.liczba, true], [500 + 2 * q.liczba, true], [-10, false]]) assert.equal(sektorWPrzerwie21(q, k), tak, `przęsło ${k}`);
    const a = PRZERWA_21.od * q.krok, b = PRZERWA_21.do * q.krok;
    for (const [s, r, tak] of [[a - 100, 0, false], [a - 100, 150, true], [a + 1, 0, true], [b - 1, 0, true], [b + 100, 0, false], [b + 100, 150, true], [a + 1 - q.obwod, 0, true], [0, 9000, false]]) assert.equal(wPrzerwie21(q, s, r), tak, `s ${s} r ${r}`);
    ustawPrzerwe21(q, null); assert.equal(sektorWPrzerwie21(q, 500), false);
    assert.throws(() => ustawPrzerwe21(q, { od: 5, do: 5 }), RangeError);
  });
}
