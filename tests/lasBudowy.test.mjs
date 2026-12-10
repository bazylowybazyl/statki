// Las wokół miasta gracza (src/game/cityBuilder/lasBudowy.js) i wypełnienia stref strony budowy: pokrycie terenu
// z funkcji (wymiennej), polana wokół cytadeli, maska zabudowy — droga, most, pochylnia i wykop wypierają las, tunel
// w pełni pod ziemią nie; cofnięcie przywraca te same drzewa; lista zmienionych komórek; `wolnyPien` bez maski jak dotąd;
// `gruntStrefy` bez nowych opcji — te same kawałki, z opcjami — propy i wypełnienia w strefie handlowej.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mapaLasuBudowy, pokrycieDomyslne, MaskaZabudowy, danePokrycia, wypelnijMape, LAS_BUDOWY } from '../src/game/cityBuilder/lasBudowy.js';
import { drzewaKomorki, KATALOG_DRZEW, LASY, wolnyPien } from '../src/game/cityPlan/lasy.js';
import { utworzMiasto, wykonaj, gruntStrefy, strefaMiasta, zapiszMiasto, wczytajMiasto } from '../src/game/cityBuilder/miastoBudowy.js';

const K = LASY.komorka;
const drzewaPasa = (mapa, x0, x1, y0, y1) => {
  let n = 0;
  for (let kx = Math.floor(x0 / K); kx <= Math.floor(x1 / K); kx++) for (let ky = Math.floor(y0 / K); ky <= Math.floor(y1 / K); ky++) {
    const c = drzewaKomorki(mapa, KATALOG_DRZEW, kx, ky);
    for (let q = 0; q < c.n; q++) if (c.x[q] >= x0 && c.x[q] <= x1 && c.y[q] >= y0 && c.y[q] <= y1) n++;
  }
  return n;
};
const podpis = (mapa, kx0, kx1, ky0, ky1) => {
  const out = [];
  for (let kx = kx0; kx <= kx1; kx++) for (let ky = ky0; ky <= ky1; ky++) { const c = drzewaKomorki(mapa, KATALOG_DRZEW, kx, ky); out.push(c.n, ...Array.from(c.x.subarray(0, c.n)), ...Array.from(c.y.subarray(0, c.n))); }
  return out;
};
const wylot = (m, b) => { const q = m.stan.wezly.find((w) => w.wylot === b); return [q.x, q.y]; };

test('pokrycie domyślne: powtarzalne, polana wokół cytadeli, las wokół; wymiana funkcji w miejscu', () => {
  const c = { x: 0, y: 0 };
  const a = mapaLasuBudowy({ pokrycie: pokrycieDomyslne({ ziarno: 417, cytadela: c }), ziarno: 417 });
  const b = mapaLasuBudowy({ pokrycie: pokrycieDomyslne({ ziarno: 417, cytadela: c }), ziarno: 417 });
  assert.deepEqual(a.las, b.las);
  assert.ok(a.liczby.pokrycie > 0.3 && a.liczby.pokrycie < 0.9, `pokrycie lasem: ${a.liczby.pokrycie}`);
  // polana: w promieniu `cytadela.od` bez lasu
  const r = LAS_BUDOWY.cytadela.od;
  for (let j = 0; j < a.H; j += 3) for (let i = 0; i < a.W; i += 3) {
    const x = a.x0 + (i + 0.5) * a.krok, y = a.y0 + (j + 0.5) * a.krok;
    if (Math.hypot(x, y) < r) assert.equal(a.las[j * a.W + i], 0, `las przy cytadeli (${x}, ${y})`);
  }
  assert.ok(drzewaPasa(a, -1200, 1200, -1200, 1200) > 1000, 'za mało drzew wokół cytadeli');
  // wymiana pokrycia (np. z terenu planety): te same tablice, nowe dane
  const tab = a.las;
  wypelnijMape(a, (x, y, o) => { o.las = x > 0 ? 1 : 0; o.laka = 0; o.typ = 0.5; o.wiek = 0.7; return o; });
  assert.equal(a.las, tab);
  assert.equal(a.las[Math.floor(a.H / 2) * a.W + a.W - 2], 255);
  assert.equal(a.las[Math.floor(a.H / 2) * a.W + 1], 0);
});

test('maska zabudowy: droga, most i wykop wypierają las, tunel pod ziemią nie; cofnięcie przywraca te same drzewa', () => {
  const m = utworzMiasto({ ziarno: 417 });
  const maska = new MaskaZabudowy();
  const mapa = mapaLasuBudowy({ pokrycie: pokrycieDomyslne({ ziarno: 417, cytadela: m.stan.cytadela }), ziarno: 417, maska });
  maska.ustaw(m.stan, []);
  const E = wylot(m, 'E'), W = wylot(m, 'W');
  const przed = podpis(mapa, 0, 10, -3, 5);
  const przedW = podpis(mapa, -8, -1, -2, 1);
  assert.ok(drzewaPasa(mapa, E[0] + 100, E[0] + 1000, -10, 10) > 20, 'brak lasu na trasie drogi (zły kadr testu)');
  // droga w gruncie
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 1040, E[1]]], klasa: 'ulica' }).ok, true);
  let zm = maska.ustaw(m.stan, []);
  assert.ok(zm.length >= 6, `zmienione komórki: ${zm.length}`);
  assert.equal(drzewaPasa(mapa, E[0] + 30, E[0] + 1030, E[1] - 13, E[1] + 13), 0, 'drzewo na jezdni');
  // most (pochylnia na +1 i przęsło)
  const kE = [E[0] + 1040, E[1]];
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [kE, [kE[0], kE[1] + 260]], klasa: 'ulica', poziomy: [0, 1] }).ok, true);
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[kE[0], kE[1] + 260], [kE[0], kE[1] + 700]], klasa: 'ulica', poziomy: [1, 1] }).ok, true);
  // tunel: zjazd (wykop) i odcinek w pełni pod ziemią
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [W, [W[0] - 300, W[1]]], klasa: 'ulica', poziomy: [0, -2] }).ok, true);
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[W[0] - 300, W[1]], [W[0] - 1100, W[1]]], klasa: 'ulica', poziomy: [-2, -2] }).ok, true);
  zm = maska.ustaw(m.stan, []);
  assert.equal(drzewaPasa(mapa, kE[0] - 13, kE[0] + 13, kE[1] + 20, kE[1] + 690), 0, 'drzewo pod mostem');
  assert.equal(drzewaPasa(mapa, W[0] - 290, W[0] - 20, W[1] - 13, W[1] + 13), 0, 'drzewo w wykopie zjazdu');
  assert.ok(drzewaPasa(mapa, W[0] - 1080, W[0] - 700, W[1] - 13, W[1] + 13) > 0, 'nad tunelem las ma zostać');
  // strefa (kształt z zapasem)
  assert.equal(wykonaj(m, { typ: 'wylej', x: E[0] + 520, y: E[1] + 40, strefa: 'mieszkaniowa' }).ok, true);
  const ks = m.stan.strefy.map((s) => strefaMiasta(m, s.klucz).strefa);
  assert.ok(ks.length >= 1);
  zm = maska.ustaw(m.stan, ks);
  assert.ok(zm.length > 0, 'strefa nie zmieniła maski');
  assert.equal(drzewaPasa(mapa, E[0] + 200, E[0] + 840, E[1] + 30, E[1] + 120), 0, 'drzewo w strefie');
  // cofnięcie wszystkiego: maska jak na starcie, te same drzewa
  for (let k = 0; k < 6; k++) assert.equal(wykonaj(m, { typ: 'cofnij' }).ok, true);
  zm = maska.ustaw(m.stan, m.stan.strefy.map((s) => strefaMiasta(m, s.klucz).strefa));
  assert.ok(zm.length > 0);
  assert.deepEqual(podpis(mapa, 0, 10, -3, 5), przed);
  assert.deepEqual(podpis(mapa, -8, -1, -2, 1), przedW);
  // tekstura gruntu: tylko teksele zmienionych komórek = pełne przeliczenie
  const pelna = danePokrycia(mapa, maska), czesc = danePokrycia(mapa, null);
  danePokrycia(mapa, maska, czesc, ['4,0', '5,0', '-3,0']);
  const W4 = mapa.W;
  const tx = Math.floor((4 * K + 20 - mapa.x0) / mapa.krok), ty = Math.floor((20 - mapa.y0) / mapa.krok);
  assert.equal(czesc[4 * (ty * W4 + tx)], pelna[4 * (ty * W4 + tx)]);
});

test('wolnyPien: mapa bez maski (miasto złożone) — bez zmian; z maską — zajęte odpada', () => {
  const maska = new MaskaZabudowy();
  const mapa = mapaLasuBudowy({ pokrycie: pokrycieDomyslne(), maska });
  const bez = { ...mapa, wolny: null };
  assert.equal(wolnyPien(bez, 1000, 1000), true);
  maska.ustaw({ wezly: [{ x: 900, y: 1000 }, { x: 1100, y: 1000 }], krawedzie: [{ a: 0, b: 1, klasa: 'ulica' }] }, []);
  assert.equal(wolnyPien(mapa, 1000, 1000), false);
  assert.equal(wolnyPien(mapa, 1000, 1100), true);
  assert.equal(wolnyPien(bez, 1000, 1000), true);
});

test('gruntStrefy: bez opcji jak dotąd; z opcjami — propy, wypełnienia w handlowej; zapis i wczytanie miasta', () => {
  const m = utworzMiasto({ ziarno: 417, zabudowa: { mieszkaniowa: 'terranova-nowe', handlowa: 'terranova-handel' } });
  const E = wylot(m, 'E');
  wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 1040, E[1]]], klasa: 'ulica' });
  wykonaj(m, { typ: 'wylej', x: E[0] + 520, y: E[1] + 40, strefa: 'mieszkaniowa' });
  wykonaj(m, { typ: 'wylej', x: E[0] + 520, y: E[1] - 40, strefa: 'handlowa' });
  const [wm, wh] = ['mieszkaniowa', 'handlowa'].map((t) => strefaMiasta(m, m.stan.strefy.find((s) => s.typ === t).klucz));
  const a = gruntStrefy(wm.strefa, wm.budynki, { ziarno: 417 });
  const b = gruntStrefy(wm.strefa, wm.budynki, { ziarno: 417, katalog: null, gatunki: null, handel: false });
  assert.deepEqual(a.kawalki, b.kawalki);
  const hDawne = gruntStrefy(wh.strefa, wh.budynki, { ziarno: 417 });
  assert.equal(hDawne.propy, undefined, 'handlowa bez opcji — dawna płyta (bez propów)');
  const hNowe = gruntStrefy(wh.strefa, wh.budynki, { ziarno: 417, handel: true });
  assert.ok(hNowe.propy.length > 20 && hNowe.liczby.meble > 0, `propy handlowej: ${hNowe.propy?.length}`);
  assert.ok(a.propy.length > 20, `propy mieszkaniowej: ${a.propy.length}`);
  // przycisk strony (przeładowanie z zapisem): wczytane miasto ma te same strefy i budynki
  const w = wczytajMiasto(zapiszMiasto(m));
  assert.deepEqual(w.stan.strefy.map((s) => s.klucz), m.stan.strefy.map((s) => s.klucz));
  assert.equal(w.stan.budynki.length, m.stan.budynki.length);
});
