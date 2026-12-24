// Dworce ringu Terra Novy: tabela miejsc, rozkład jazdy i zegar (czyste moduły).
import test from 'node:test';
import assert from 'node:assert/strict';
import { planOrbity21, montazOrbity21, PORTY_C21 } from '../src/game/ringStocznia/orbita21.js';
import { poleBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { DLUGOSC_SKLADU, DWORCE_21, WYMIARY_DWORCA as W, dworce21, odlegloscDworca21, punktDworca21, stanowiska21, zastepowane21 } from '../src/game/dworzec21/miejsca21.js';
import { JAZDA, celKursu, drogaKursu, godzina21, kursPrzyPeronie, odjazdy21, pociagi21, predkoscKursu, wskazowki21, zegar21 } from '../src/game/dworzec21/jazda21.js';

const M = { dlugosc: 13584, gruboscBramy: 400, odRingu: 2000, polowaObrysu: 9000 };
const orbita = (R) => planOrbity21({ x: 0, y: 0, R }, { x: 1e9, y: 0 }, M).orbita;
const RINGI = { 'Planeta 21': orbita(5675000), Ziemia: orbita(6371000) };

for (const [nazwa, o] of Object.entries(RINGI)) {
  const D = dworce21(o), S = D.filter((d) => d.rodzaj === 'sciana');
  test(`${nazwa}: dworce w ścianie omijają bramy, porty, halę i przerwę na tor`, () => {
    assert.ok(S.length >= 3);
    for (const d of S) {
      const [a, b] = d.przesla;
      assert.ok(d.dl > 11000 && d.dl < 19000, `${d.id} ma ${d.dl} m`);
      for (let i = a - 1; i <= b; i++) {
        if (d.brzegi.includes(1)) assert.equal(poleBramy21(o, i), 0, `${d.id}: brama G w przęśle ${i}`);
        assert.ok(i < 160 || i >= 858, `${d.id}: przęsło ${i} w przerwie toru`);
      }
      for (const [port, s] of Object.entries(PORTY_C21)) if (d.brzegi.includes(1)) assert.ok(Math.abs((d.od + d.do) / 2 - s) > d.dl / 2 + 9500, `${d.id} zachodzi na ${port}`);
      assert.ok(d.do < -9460 || d.od > 17974, `${d.id} w ścianach portu R01`);
      assert.ok(Math.abs((d.od + d.do) / 2 - o.hala) > d.dl / 2 + 9100, `${d.id} w hali C`);
    }
  });
  test(`${nazwa}: pola i wieże leżą na siatce żeber, moduły mieszczą się w metrach`, () => {
    for (const d of S) {
      assert.equal(d.pola.length, 2 * (d.przesla[1] - d.przesla[0]));
      assert.ok(Math.abs(d.pole - W.pole) < .05, 'długość pola z Blendera pasuje do podziału orbity');
      assert.equal(d.wieze.length, d.pola.length / 2 + 1);
      assert.ok(Math.abs(d.wieze[0] - d.od) < 1e-6 && Math.abs(d.wieze.at(-1) - d.do) < 1e-6);
      for (const p of d.pola) assert.deepEqual(d.pola[d.pola.length - 1 - p.nr].sciana, p.sciana, 'układ symetryczny');
    }
  });
  test(`${nazwa}: zastępowane miejsca montażu są prawdziwe i nie powtarzają się`, () => {
    const m = montazOrbity21(o);
    for (const d of S) {
      const z = zastepowane21(d, m.pola), adresy = z.map((q) => m.adres(q.sektor, q.pole));
      assert.equal(new Set(adresy).size, adresy.length);
      for (const id of adresy) m.ustaw(id, false);
      assert.ok(adresy.every((id) => !m.obecny(id)));
      if (!d.brzegi.includes(1)) assert.ok(z.every((q) => q.pole !== m.pola.zaklad && q.pole !== m.pola.zebra && q.pole !== m.pola.zebra + 2), 'brzeg kosmosu zostaje');
    }
  });
}

test('tory zostają poza torem lotu, a pociąg mieści się w skrajni', () => {
  for (const d of dworce21(RINGI.Ziemia).filter((q) => q.rodzaj === 'sciana')) for (const t of d.tory) { assert.ok(Math.abs(t.bok) - W.pociag.szerokosc / 2 > 1100); assert.ok(W.pociag.szerokosc + 6 < W.skrajnia.tor); }
});

test('kurs: ciągła droga i prędkość, postój z drzwiami, hamowanie bez szarpnięć', () => {
  let p = drogaKursu(-200), v = predkoscKursu(-200);
  for (let t = -200; t <= 260; t += .05) { const q = drogaKursu(t), u = predkoscKursu(t); assert.ok(q >= p - 1e-9); assert.ok(q - p <= JAZDA.v * .05 + 1e-6); assert.ok(Math.abs(u - v) <= JAZDA.a * .05 + 1e-6); p = q; v = u; }
  for (let t = 0; t <= JAZDA.postoj; t += 1) assert.equal(drogaKursu(t), 0);
});

test('dwa składy na jednym torze nigdy się nie spotykają, a każdy tor żyje', () => {
  const d = dworce21(RINGI.Ziemia)[0], ile = new Map(); let najblizej = Infinity;
  for (let czas = 0; czas < 1600; czas += 1.7) {
    const naTorze = new Map(); pociagi21(d, czas, (T, k, s) => { (naTorze.get(T.nr) ?? naTorze.set(T.nr, []).get(T.nr)).push(s); });
    for (const [nr, l] of naTorze) { ile.set(nr, (ile.get(nr) ?? 0) + 1); l.sort((a, b) => a - b); for (let i = 1; i < l.length; i++) najblizej = Math.min(najblizej, l[i] - l[i - 1]); }
  }
  assert.equal(ile.size, d.tory.length); assert.ok(najblizej > DLUGOSC_SKLADU + 150, `odstęp środków ${najblizej.toFixed(0)} m`);
});

test('pociąg wjeżdża i wyjeżdża przez skrajną wieżę: pojawia się i znika cały za nią', () => {
  const d = dworce21(RINGI.Ziemia)[0], stan = new Map(), pol = DLUGOSC_SKLADU / 2, dt = .25;
  for (let czas = 0; czas < 700; czas += dt) {
    const teraz = new Map(); pociagi21(d, czas, (T, k, s) => teraz.set(T.nr + ':' + k, s));
    for (const [id, s] of teraz) if (!stan.has(id) && czas > 0) assert.ok(s < d.od - pol + JAZDA.v * dt + 1 || s > d.do + pol - JAZDA.v * dt - 1, `kurs ${id} pojawił się w ${s - d.od}`);
    for (const [id, s] of stan) if (!teraz.has(id)) assert.ok(s < d.od - pol + JAZDA.v * dt + 1 || s > d.do + pol - JAZDA.v * dt - 1, `kurs ${id} zniknął w ${s - d.od}`);
    stan.clear(); for (const [id, s] of teraz) stan.set(id, s);
  }
});

test('miejsce postoju mieści skład między wieżami', () => {
  for (const d of dworce21(RINGI.Ziemia).filter((q) => q.rodzaj === 'sciana')) for (const t of d.tory) assert.ok(t.stoi - DLUGOSC_SKLADU / 2 > d.od + 150 && t.stoi + DLUGOSC_SKLADU / 2 < d.do - 150);
});

test('zegar liczy z czasu gry, a wskazówki zgadzają się z godziną', () => {
  assert.equal(godzina21(0), '10:08'); assert.equal(godzina21(60 * 52), '11:00'); assert.deepEqual({ ...zegar21(14 * 3600) }, { h: 0, m: 8, s: 0 });
  const w = wskazowki21(0), T = 2 * Math.PI; assert.ok(Math.abs(w[0] - (10 + 8 / 60) / 12 * T) < 1e-9); assert.ok(Math.abs(w[1] - 8 / 60 * T) < 1e-9); assert.equal(w[2], 0);
});

test('tablica odjazdów mówi prawdę: o podanej godzinie pociąg rusza z podanego peronu', () => {
  for (const d of dworce21(RINGI.Ziemia).filter((q) => q.rodzaj === 'sciana')) for (const czas of [0, 333.3, 5000]) {
    const o = odjazdy21(d, czas, 10); assert.equal(o.length, 10);
    for (const q of o) {
      assert.ok(q.czas >= czas); const T = d.tory[q.peron - 1], k = kursPrzyPeronie(T.nr, q.czas - .01); assert.ok(Math.abs(k.t - JAZDA.postoj) < .02);
      assert.equal(celKursu(d, T, k.kurs), q.cel); assert.notEqual(q.cel, d.skrot);
    }
  }
});

test('punkty na misje: stanowiska, wejścia, perony', () => {
  for (const d of dworce21(RINGI.Ziemia).filter((q) => q.rodzaj === 'sciana')) {
    const st = stanowiska21(d); assert.ok(st.length >= 6); assert.deepEqual(punktDworca21(d, 'stanowisko:2'), st[1]);
    for (const q of [punktDworca21(d, 'peron:1'), punktDworca21(d, 'wejscie:1'), punktDworca21(d, 'zegar:2')]) assert.ok(q && q.s >= d.od && q.s <= d.do);
    assert.equal(punktDworca21(d, 'peron:99'), null);
  }
});

test('odległość do dworca działa przez szew obwodu', () => {
  const o = RINGI.Ziemia, d = dworce21(o)[0]; assert.equal(odlegloscDworca21(o, d, (d.od + d.do) / 2 + o.obwod), 0); assert.ok(Math.abs(odlegloscDworca21(o, d, d.do + 500 - o.obwod) - 500) < 1e-3);
});
test('tabela jest spójna', () => { const id = DWORCE_21.map((d) => d.id); assert.equal(new Set(id).size, id.length); for (const d of DWORCE_21) if (d.przy) assert.ok(id.indexOf(d.przy) < id.indexOf(d.id)); });

const o = RINGI['Planeta 21'];
test('dno kanału: każde odłączone żebro ma pod sobą dno ringu, a nad rampami, klapą kolejki i studniami szybkiego toru zostaje otwór', async () => {
  const { dno21 } = await import('../src/game/dworzec21/dno21.js'), { otworyDna21, studniaNawy } = await import('../src/game/ringStocznia/krawedziePrzerwy21.js'), { ustawPrzerwe21 } = await import('../src/game/tor21/przerwa21.js');
  const pola = { zebra: 0, pasaz: 4, zaklad: 5, ogrod: 6 }, tor = { ...o }; ustawPrzerwe21(tor); const zebra = (d) => zastepowane21(d, pola).filter((q) => q.pole < 4).length;
  for (const d of dworce21(o)) assert.equal(dno21(d, o, pola).length, zebra(d), d.id);      // pełny ring: bez otworów
  const R = otworyDna21(tor), cw = tor.krok / 4; let otworow = 0;
  for (const d of dworce21(tor)) {
    const w = dno21(d, tor, pola); otworow += zebra(d) - w.length;
    for (const m of w) { for (const q of R) assert.ok(m.t <= q.od - cw || m.t >= q.do + cw, `${d.id}: płyta nad otworem (${m.sektor})`); assert.ok(!studniaNawy(m.sektor), 'studnia ' + m.sektor); assert.ok(Math.abs(m.t - (m.sektor + .5) * tor.krok) < tor.krok / 2); }
  }
  assert.ok(otworow >= 4, 'otworów ' + otworow);
});
