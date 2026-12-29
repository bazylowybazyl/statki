// Gondola silnika (`src/okrety-szkielet/gondola/`): kolejność hamowania, przerwanie w pół drogi, stygnięcie, ciągłość ruchu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STREFY, krokGondoli, silaHamowania, utworzGondole } from '../src/okrety-szkielet/gondola/mechanizm.js';

const DT = 1 / 60;
const idz = (s, t, co = () => {}) => { for (let i = 0; i < Math.round(t / DT); i++) { krokGondoli(s, DT); co(s, (i + 1) * DT); } return s; };
const wCiagu = () => { const s = utworzGondole(); s.gaz = 1; return idz(s, 6); };

test('rozruch: najpierw plazma dochodzi do gardzieli, potem ciąg', () => {
  const s = utworzGondole();
  s.gaz = 1;
  idz(s, 1);
  assert.ok(s.komora > 0.1 && s.ciag === 0);
  idz(s, 4);
  assert.ok(s.ciag > 0.98);
});

test('hamowanie: zamki, płaszcz, przesłony, gaz wsteczny — po kolei, w półtorej sekundy', () => {
  const s = wCiagu(), t = {};
  s.hamulec = true;
  idz(s, 4, (g, czas) => {
    if (g.zamki > 0.5) t.zamki ??= czas;
    if (g.plaszcz > 0.02) t.plaszcz ??= czas;
    if (g.drzwi > 0.02) t.drzwi ??= czas;
    if (g.wstecz > 0.02) t.wstecz ??= czas;
    if (g.wstecz > 0.8) t.pelny ??= czas;
    assert.ok(!(g.wstecz > 0.05 && g.ciag > 0.05), 'gaz nie idzie w obie strony naraz');
    if (g.wstecz > 0.05 && g.hamulec) assert.ok(g.drzwi > 0.9 && g.plaszcz > 0.9, 'gaz wsteczny tylko przez zamknięty kanał');
  });
  assert.ok(t.zamki < t.plaszcz && t.plaszcz < t.drzwi && t.drzwi < t.wstecz, JSON.stringify(t));
  assert.ok(t.pelny > 1.1 && t.pelny < 2.2, `pełny ciąg wsteczny po ${t.pelny} s`);
});

test('części nie przeskakują: krok ≤ prędkość · dt, także przy przerwanym hamowaniu', () => {
  const s = wCiagu();
  let p = { ...s };
  for (let i = 0; i < 1500; i++) {
    s.hamulec = (Math.floor(i / 37) % 2 === 0) !== (i > 700 && i < 900);
    krokGondoli(s, DT);
    for (const [k, v] of [['plaszcz', 1.8], ['drzwi', 2.7], ['iglica', 2.5], ['zamki', 7.1], ['platki', 0.95]]) {
      const ile = Math.abs(s[k] - p[k]);
      // przesłony mogą być zatrzymane przez cofający się płaszcz: wtedy jadą z jego prędkością / 0,55
      assert.ok(ile <= (k === 'drzwi' ? 3.4 : v) * DT + 1e-9, `${k} skoczyło o ${ile} w kroku ${i}`);
    }
    if (s.drzwi > 0.02) assert.ok(s.plaszcz > 0.35, 'przesłony w kanale tylko za iglicą');
    p = { ...s };
  }
});

test('po puszczeniu hamulca wszystko wraca i ciąg się odbudowuje', () => {
  const s = wCiagu();
  s.hamulec = true; idz(s, 4);
  s.hamulec = false; idz(s, 5);
  assert.equal(s.drzwi, 0); assert.equal(s.plaszcz, 0); assert.equal(s.zamki, 0);
  assert.ok(s.ciag > 0.95 && s.wstecz === 0);
});

test('żar stygnie kilka sekund, łopatki szybciej niż gardziel', () => {
  const s = wCiagu();
  s.hamulec = true; idz(s, 6);
  const l0 = s.zar[STREFY.LOPATKI], g0 = s.zar[STREFY.GARDZIEL];
  assert.ok(l0 > 0.7 && g0 > 0.6);
  s.wlaczony = false; idz(s, 2);
  const l = s.zar[STREFY.LOPATKI] / l0, g = s.zar[STREFY.GARDZIEL] / g0;
  assert.ok(l < g && g > 0.5 && l < 0.5, `${l} ${g}`);
});

test('siła hamowania rośnie razem z ruchem części', () => {
  const s = wCiagu();
  s.hamulec = true;
  let p = 0;
  idz(s, 3, (g) => { const f = silaHamowania(g); assert.ok(f >= p - 1e-9); p = f; });
  assert.ok(p > 0.97);
});

// ------------------------------------------------------------------------------------------ szeroki silnik Marsa
const { krokSzerokiego, silaSzczek, utworzSzeroki } = await import('../src/okrety-szkielet/gondola/szczeki.js');
const idzM = (s, t, co = () => {}) => { for (let i = 0; i < Math.round(t / DT); i++) { krokSzerokiego(s, DT); co(s, (i + 1) * DT); } return s; };

test('szczęki: rygle, zamknięcie z uderzeniem, dopiero potem gaz do przodu, w około 2 s', () => {
  const s = utworzSzeroki(), t = {};
  s.gaz = 1; idzM(s, 8);
  assert.ok(s.ciag > 0.98);
  s.hamulec = true;
  let v = 0, f = 0;
  idzM(s, 4, (g, czas) => {
    if (g.zamki > 0.5) t.zamki ??= czas;
    if (g.drzwi > 0.02) t.szczeki ??= czas;
    if (g.drzwi === 1) { if (!t.zatrzask) { t.zatrzask = czas; assert.ok(v > 1 && g.drganie > 1, 'szczęki uderzają o siebie'); } }
    if (g.wstecz > 0.05) { t.wstecz ??= czas; assert.equal(g.drzwi, 1); assert.ok(g.ciag < 0.05); }
    if (g.wstecz > 0.85) t.pelny ??= czas;
    v = g.vDrzwi;
    const q = silaSzczek(g); assert.ok(q >= f - 1e-9); f = q;
  });
  assert.ok(t.zamki < t.szczeki && t.szczeki < t.zatrzask && t.zatrzask <= t.wstecz, JSON.stringify(t));
  assert.ok(t.pelny > 1.1 && t.pelny < 2.2, `pełny ciąg wsteczny po ${t.pelny} s`);
  s.hamulec = false; idzM(s, 6);
  assert.ok(s.drzwi === 0 && s.zamki === 0 && s.ciag > 0.95 && s.wstecz === 0);
});

test('szczęki nie przeskakują przy przerywanym hamowaniu', () => {
  const s = utworzSzeroki();
  s.gaz = 1; idzM(s, 8);
  let p = s.drzwi;
  for (let i = 0; i < 1200; i++) { s.hamulec = Math.floor(i / 41) % 2 === 0; krokSzerokiego(s, DT); assert.ok(Math.abs(s.drzwi - p) <= 1.4 * DT, `skok ${s.drzwi - p} w kroku ${i}`); assert.ok(s.drzwi >= 0 && s.drzwi <= 1); p = s.drzwi; }
});

// ------------------------------------------------------------------------------------------ poprzeczny silnik Marsa: lamele
const { krokLameli, silaLameli, utworzLamele, wFali } = await import('../src/okrety-szkielet/gondola/lamele.js');
const idzL = (s, t, co = () => {}) => { for (let i = 0; i < Math.round(t / DT); i++) { krokLameli(s, DT); co(s, (i + 1) * DT); } return s; };

test('lamele: fala od środka do brzegów, potem wargi, gaz do przodu dopiero przy szczelnej ścianie, w około sekundę', () => {
  const s = utworzLamele(), t = {};
  s.gaz = 1; idzL(s, 7);
  assert.ok(s.ciag > 0.98 && s.drzwi === 0);
  s.hamulec = true;
  let f = 0;
  idzL(s, 3, (g, czas) => {
    if (wFali(g.drzwi, 0.08) > 0.5) t.srodek ??= czas;
    if (wFali(g.drzwi, 1) > 0.5) t.brzeg ??= czas;
    if (g.zamki > 0.05) t.wargi ??= czas;
    if (g.wstecz > 0.05) { t.wstecz ??= czas; assert.ok(g.drzwi > 0.98 && g.zamki > 0.98 && g.ciag < 0.05); }
    if (g.wstecz > 0.85) t.pelny ??= czas;
    const q = silaLameli(g); assert.ok(q >= f - 1e-9); f = q;
  });
  assert.ok(t.srodek + 0.12 < t.brzeg && t.wargi < t.brzeg && t.brzeg < t.wstecz, JSON.stringify(t));
  assert.ok(t.pelny > 0.7 && t.pelny < 1.5, `pełny ciąg wsteczny po ${t.pelny} s`);
  s.hamulec = false; idzL(s, 5);
  assert.ok(s.drzwi === 0 && s.zamki === 0 && s.ciag > 0.95 && s.wstecz === 0);
});

test('lamele nie przeskakują przy przerywanym hamowaniu', () => {
  const s = utworzLamele();
  s.gaz = 1; idzL(s, 7);
  let p = s.drzwi, w = s.zamki;
  for (let i = 0; i < 1200; i++) { s.hamulec = Math.floor(i / 37) % 2 === 0; krokLameli(s, DT); assert.ok(Math.abs(s.drzwi - p) <= 1.95 * DT && Math.abs(s.zamki - w) <= 3.1 * DT, `skok w kroku ${i}`); assert.ok(s.drzwi >= 0 && s.drzwi <= 1); p = s.drzwi; w = s.zamki; }
});
