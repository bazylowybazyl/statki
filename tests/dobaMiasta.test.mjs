import test from 'node:test';
import assert from 'node:assert/strict';
import { GODZINA_STARTU, GODZINA_TRYBU, HORYZONT, KrokiCienia, NieboMiasta, PORY, kierunekSlonca, nieboMiasta, poraGodziny, roznicaGodzin } from '../src/game/cityBuilder/dobaMiasta.js';
import { SLONCE_LADOWISKA } from '../dema/ladowanie-cytadeli/skaner.js';

const kat = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.reduce((s, v, i) => s + v * b[i], 0)))) * 180 / Math.PI;
const nowe = h => nieboMiasta(h, { slonce: [0, 0, 0], swiatlo: [0, 0, 0] });

test('pory: noc krótsza od dnia, przejścia przez północ', () => {
  const ile = { swit: 0, dzien: 0, zmierzch: 0, noc: 0 };
  for (let m = 0; m < 1440; m++) ile[poraGodziny(m / 60)] += 1.25 / 60;
  assert.deepEqual(Object.fromEntries(Object.entries(ile).map(([k, v]) => [k, +v.toFixed(2)])), { swit: 2.5, dzien: 16.25, zmierzch: 3.75, noc: 7.5 });
  assert.equal(poraGodziny(-1), 'noc'); assert.equal(poraGodziny(PORY.zmierzch + 24), 'zmierzch');
  assert.equal(roznicaGodzin(23, 1), 2); assert.equal(roznicaGodzin(1, 23), -2);
});

test('Słońce wschodzi i zachodzi o swojej godzinie, a na starcie stoi tam, gdzie w lądowaniu', () => {
  for (const h of [HORYZONT.wschod, HORYZONT.zachod]) assert.ok(Math.abs(kierunekSlonca(h)[2]) < 1e-9);
  const l = Math.sqrt(SLONCE_LADOWISKA.reduce((s, v) => s + v * v, 0));
  assert.ok(kat(kierunekSlonca(GODZINA_STARTU), SLONCE_LADOWISKA.map(v => v / l)) < 0.4);
  assert.ok(kierunekSlonca(8)[0] > 0.8 && kierunekSlonca(19)[0] < -0.7, 'rano na wschodzie, wieczorem na zachodzie');
});

test('światło bez skoku przez całą dobę i nigdy pod horyzontem', () => {
  const dt = 1 / 60 / 75;                                                                    // klatka 1/60 s przy 1×
  let a = nowe(0), azymut = 0, najwiecej = 0;
  for (let h = dt; h <= 24 + dt; h += dt) {
    const b = nowe(h);
    assert.ok(Math.abs(b.swiatlo[0] ** 2 + b.swiatlo[1] ** 2 + b.swiatlo[2] ** 2 - 1) < 1e-9);
    assert.ok(b.swiatlo[2] >= 0.0119);
    najwiecej = Math.max(najwiecej, kat(a.swiatlo, b.swiatlo));
    for (const k of ['wysoko', 'ksiezyc', 'cieplo', 'lampy', 'okna']) assert.ok(Math.abs(b[k] - a[k]) < 0.002, `${k} skacze o ${h}`);
    const obrot = a.swiatlo[1] * b.swiatlo[0] - a.swiatlo[0] * b.swiatlo[1];                   // na zegarze, patrząc z góry
    assert.ok(obrot > 0, `azymut cofa się o ${h}`);
    azymut += obrot / Math.sqrt((a.swiatlo[0] ** 2 + a.swiatlo[1] ** 2) * (b.swiatlo[0] ** 2 + b.swiatlo[1] ** 2));
    a = b;
  }
  // 1800 s doby: światło idzie najwyżej kilka setnych stopnia na klatkę.
  assert.ok(najwiecej < 0.02, `krok światła ${najwiecej}°`);
  assert.ok(Math.abs(azymut - 2 * Math.PI) < 0.01, 'jeden obrót na dobę');
});

test('zmiana Słońca w księżyc wypada tam, gdzie światło kierunkowe jest zgaszone', () => {
  for (let h = 0; h < 24; h += 0.01) {
    const q = nowe(h);
    if (q.ksiezyc > 0.1 && q.ksiezyc < 0.5) assert.ok(q.wysoko < 0.12, `${h}: ${q.wysoko}`);
    assert.ok(q.okna >= q.lampy - 0.35);
  }
  const noc = nowe(GODZINA_TRYBU.noc), dzien = nowe(GODZINA_TRYBU.dzien);
  assert.ok(noc.ksiezyc === 1 && noc.lampy === 1 && noc.wysoko === 1 && noc.swiatlo[2] > 0.5);
  assert.ok(dzien.ksiezyc === 0 && dzien.lampy === 0 && dzien.wysoko === 1);
});

test('tryby nieba: przewijanie bez skoku, zegar idzie dalej, powrót do doby trafia w bieżącą godzinę', () => {
  const n = new NieboMiasta(12);
  let zegar = 12, bylo = 12, najwiecej = 0;
  const ruch = s => { for (let t = 0; t < s; t += 1 / 60) { zegar += 1 / 60 / 75; const h = n.krok(zegar, 1 / 60); najwiecej = Math.max(najwiecej, Math.abs(roznicaGodzin(bylo, h))); bylo = h; } };
  ruch(10);
  assert.ok(Math.abs(roznicaGodzin(n.godzina, zegar)) < 1e-9);
  assert.equal(n.dalej(), 'dzien'); ruch(6);
  assert.ok(Math.abs(n.godzina - GODZINA_TRYBU.dzien) < 1e-9);
  assert.equal(n.dalej(), 'noc'); ruch(1); assert.ok(n.przewija); ruch(6);
  assert.ok(Math.abs(n.godzina - GODZINA_TRYBU.noc) < 1e-9);
  // Zmiana zdania w połowie przewijania rusza z miejsca, w którym niebo jest.
  assert.equal(n.dalej(), 'doba'); ruch(0.8); n.ustaw('dzien'); ruch(0.5); n.ustaw('doba'); ruch(6);
  assert.ok(Math.abs(roznicaGodzin(n.godzina, zegar)) < 1e-9);
  assert.ok(najwiecej < 0.12, `skok nieba ${najwiecej} h na klatkę`);
  assert.throws(() => n.ustaw('poranek'));
});

test('kroki cienia: stały rytm bez dryfu, szybciej przy 3×, po zatrzymaniu ostatnia mapa w miejscu', () => {
  const przebieg = razy => {
    const c = new KrokiCienia({ kat: 0.5 }), kroki = [];
    let k;
    for (let i = 0, h = 9; i < 60 * 60; i++, h += razy / 60 / 75) { k = nowe(h).swiatlo; if (c.krok(k, 1 / 60)) kroki.push(i / 60); }
    return { c, kroki, k };
  };
  const a = przebieg(1), b = przebieg(3), odstep = q => (q.kroki.at(-1) - q.kroki[2]) / (q.kroki.length - 3);
  assert.ok(odstep(a) > 2.4 && odstep(a) < 3.2, `co ${odstep(a)} s`);
  assert.ok(Math.abs(odstep(a) / odstep(b) - 3) < 0.25);
  // Światło staje: cień dochodzi do niego i więcej map nie powstaje.
  let map = 0;
  for (let i = 0; i < 600; i++) if (a.c.krok(a.k, 1 / 60)) map++;
  assert.ok(map <= 1 && a.c.miks === 1 && kat(a.c.ostatni, a.k) < 0.01);
  // Długi bezruch nie spowalnia pierwszego kroku przy przewijaniu.
  for (let i = 0, h = 9.8; i < 30; i++, h += 0.05) a.c.krok(nowe(h).swiatlo, 1 / 60);
  assert.ok(a.c.czas < 0.2);
});
