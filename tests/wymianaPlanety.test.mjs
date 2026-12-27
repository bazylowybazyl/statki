// Kilka planet z lądowaniem w jednej grze (układ dużych planet): opis planety bez danych ma te same cechy co jej prawdziwe
// pole, a wymiana danych w locie nigdy nie zostawia okrętu bez terenu i trzyma dane najwyżej jednej planety.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { PLANETY_LOTU } from '../src/gra/planeta21/planetyLotu.js';
import { utworzWymiane, wybierzPlanete, wysokoscNad } from '../src/gra/planeta21/wymiana.js';
import { buforyDoOddania, udostepnij } from '../src/gra/planeta21/plikPlanety.js';
import { daneKarty } from '../dema/planeta-seamless/daneKarty.js';
import { KRES } from '../src/game/planeta21/uklad.js';
import { utworzGryz } from '../src/3d/ziemiaLot/gryz3D.js';
import { szum3D } from '../src/game/planeta21/pole.js';

const klatka = () => new Promise((ok) => setImmediate(ok));

test('opis planety bez danych ma te same cechy, wymiary i profil co pole z pliku gry', async () => {
  const dawny = globalThis.fetch;
  globalThis.BAZA_STRONY = new URL('../public/', import.meta.url).href;
  globalThis.fetch = async (u) => new Response(readFileSync(new URL(u)));
  try {
    for (const [id, w] of Object.entries(PLANETY_LOTU)) {
      const k = { id, ...w.cialo, wyglad: w.wyglad?.domyslna ?? w.cialo?.wyglad }, pole = udostepnij(await w.pole(k)), opis = await w.opis(k);
      const cechy = (p) => Object.fromEntries(Object.entries(p).filter(([, v]) => !ArrayBuffer.isView(v)).map(([n, v]) => [n, n === 'rzezba' ? { w: v.w, h: v.h, wspolna: v.wspolna } : n === 'gory' ? !!v : v]));
      const bezLicznikow = ({ zliczenia, ...r }) => r;       // statystyka wczytania, shadery jej nie czytają
      assert.deepEqual(cechy(opis), bezLicznikow(cechy(pole)), id);
      if (pole.gaz) { assert.deepEqual(Object.keys(pole).filter((n) => ArrayBuffer.isView(pole[n])), [], id); continue; }   // olbrzym nie ma terenu
      // cechy, które shader poznaje po samej obecności tablicy
      assert.equal(!!opis.jeziora, !!pole.jeziora, id); assert.equal(!!opis.rzezba, !!pole.rzezba, id);
      assert.equal(opis.mapa ?? opis.stoki, undefined, id);
      // pole idzie do fizyki bez kopii, a tablice karty mają rozmiary tekstur
      const karta = daneKarty(pole), n = pole.rzezba ? pole.rzezba.w * pole.rzezba.h : pole.w * pole.h;
      if (pole.rzezba?.wspolna) {
        assert.equal(karta.pasma, null, id); // grunt używa tej samej tekstury co glob
        assert.equal(pole.rzezba.wys.length, n, id);
      } else assert.equal(karta.pasma.length, n, id);
      if (pole.gory) {
        assert.equal(pole.gory.atlas.length, pole.gory.aw * pole.gory.ah, id);
        assert.ok(pole.gory.indeks.buffer instanceof SharedArrayBuffer && pole.gory.atlas.buffer instanceof SharedArrayBuffer, id);
      }
      if (!pole.stoki) assert.deepEqual([karta.odcinki.length, karta.poziomy.length], [4 * pole.w * pole.h, (pole.jeziora ? 2 : 1) * pole.w * pole.h], id);
      for (const v of Object.values(pole)) if (ArrayBuffer.isView(v)) assert.ok(v.buffer instanceof SharedArrayBuffer, id);
      assert.ok(buforyDoOddania(pole, karta).every((b) => b instanceof ArrayBuffer));
    }
  } finally { globalThis.fetch = dawny; delete globalThis.BAZA_STRONY; }
});

test('gryz Ziemi: zbudowany z samego opisu, po wczytaniu danych ma tę samą krawędź co zbudowany z danymi', async () => {
  const dawny = globalThis.fetch;
  globalThis.BAZA_STRONY = new URL('../public/', import.meta.url).href;
  globalThis.fetch = async (u) => new Response(readFileSync(new URL(u)));
  try {
    const w = PLANETY_LOTU.earth, b = w.cialo.gryz, dane = await w.pole({ id: 'earth' }), opis = await w.opis({ id: 'earth' });
    opis.noise = szum3D(21); opis.gryz = dane.gryz = 0;
    const wzor = utworzGryz(dane), gryz = utworzGryz(opis), krawedz = (g) => g.uniformy.brzeg.image.data;
    wzor.ustawRozmiar(b); gryz.ustawRozmiar(b);
    gryz.ustaw(0, 0, 3 * dane.R, { x: 1, y: 0, z: 0 }, 0);           // klatka z samym globem, jeszcze bez danych
    let klatki = 0;
    Object.assign(opis, dane, { gryz: b });
    await gryz.wczytaj(async () => { klatki++; });
    assert.deepEqual(krawedz(gryz).slice(0, 4096), krawedz(wzor).slice(0, 4096));
    assert.ok(krawedz(gryz).some((h) => h > 100) && klatki >= 8);
  } finally { globalThis.fetch = dawny; delete globalThis.BAZA_STRONY; }
});

test('wymiana: pole liczy się od TRAVEL TO, stara planeta oddaje dane dopiero nad strefą lotu, dane ma najwyżej jedna', async () => {
  const uklad = zbudujDuzyUklad(7), lista = uklad.planets.map((p) => p.ladowanie).filter((k) => PLANETY_LOTU[k.id]), u = { X: 0, Y: 0 };
  const k = Object.fromEntries(lista.map((c) => [c.id, c])), nad = (id, h) => ({ x: k[id].x, y: -k[id].y, z: k[id].R + h });
  const dziennik = [], maDane = new Set();
  let gotowePole = null;
  const w = utworzWymiane({ lista, u, licz: (c) => { dziennik.push('licz ' + c.id); return new Promise((ok) => { gotowePole = () => ok({ id: c.id }); }); },
    zwolnij: (id) => { dziennik.push('zwolnij ' + id); maDane.delete(id); },
    wczytaj: async (id) => { maDane.add(id); assert.equal(maDane.size, 1); await klatka(); dziennik.push('wczytaj ' + id); }, blad: assert.fail });
  const start = w.zacznij('earth'); gotowePole(); await start;
  assert.equal(w.aktywna(), 'earth');
  const krok = async (poz, oko, cel) => { w.klatka(poz, oko, cel); await klatka(); await klatka(); };
  await krok(nad('earth', 400000), nad('earth', 405000));
  assert.deepEqual(dziennik, ['licz earth', 'wczytaj earth']);
  // obrót na kurs przy Ziemi: pole Marsa już się liczy, Ziemia dalej ma teren
  await krok(nad('earth', 200000), nad('earth', 205000), 'mars');
  gotowePole(); await krok(nad('earth', 200000), nad('earth', 205000), 'mars');
  assert.equal(w.aktywna(), 'earth'); assert.ok(!dziennik.includes('zwolnij earth'));
  // okręt odleciał, ale kamera jeszcze patrzy z bliska na Ziemię
  await krok(nad('earth', 2e6), nad('earth', 300000), 'mars');
  assert.equal(w.aktywna(), 'earth');
  await krok(nad('earth', 2e6), nad('earth', 2e6), 'mars'); await krok(nad('mars', 1e6), nad('mars', 1e6), 'mars');
  assert.equal(w.aktywna(), 'mars');
  assert.deepEqual(dziennik.slice(2), ['licz mars', 'zwolnij earth', 'wczytaj mars']);
  // zmiana zdania w trakcie: cel Merkury, potem Luna, zanim pole Merkurego będzie gotowe
  await krok(nad('mars', 1e6), nad('mars', 1e6), 'mercury'); const merkury = gotowePole;
  await krok(nad('mars', 9e6), nad('mars', 9e6), 'luna'); merkury();
  await krok(nad('mars', 9e6), nad('mars', 9e6), 'luna'); await krok(nad('mars', 9e6), nad('mars', 9e6), 'luna'); await krok(nad('mars', 9e6), nad('mars', 9e6), 'luna');
  gotowePole(); await krok(nad('luna', 1e6), nad('luna', 1e6), 'luna'); await krok(nad('luna', 1e6), nad('luna', 1e6), 'luna');
  assert.equal(w.aktywna(), 'luna');
  assert.ok(!dziennik.includes('wczytaj mercury'));
});

test('wymiana po błędzie danych: jeden komunikat, a następna próba dopiero po wybraniu innej planety', async () => {
  const uklad = zbudujDuzyUklad(7), lista = uklad.planets.map((p) => p.ladowanie).filter((k) => PLANETY_LOTU[k.id]), u = { X: 0, Y: 0 };
  const bledy = [], prosby = [], pustka = { x: 0, y: 0, z: 9e8 };
  let psuj = false;
  const w = utworzWymiane({ lista, u, licz: async (c) => { prosby.push(c.id); if (psuj) throw new Error('brak pliku'); return {}; },
    zwolnij() {}, wczytaj: async () => {}, blad: (e) => bledy.push(e.message) });
  await w.zacznij('earth');
  const kroki = async (cel) => { for (let i = 0; i < 6; i++) { w.klatka(pustka, pustka, cel); await klatka(); } };
  psuj = true; await kroki('mars');
  assert.deepEqual([prosby, bledy, w.aktywna()], [['earth', 'mars'], ['brak pliku'], 'earth']);
  psuj = false; await kroki('luna'); await kroki('mars');
  assert.deepEqual([prosby.slice(2), bledy.length, w.aktywna()], [['luna', 'mars'], 1, 'mars']);
});

test('wymiana bez podróży: dolot na sterach wybiera najbliższą planetę, pustka zostawia dotychczasową', () => {
  const uklad = zbudujDuzyUklad(0), lista = uklad.planets.map((p) => p.ladowanie).filter((k) => PLANETY_LOTU[k.id]), u = { X: 0, Y: 0 };
  const m = lista.find((k) => k.id === 'mars'), p = { x: m.x + m.R * 1.5, y: -m.y, z: 0 };
  assert.equal(Math.round(wysokoscNad(m, u, p.x, p.y, p.z)), Math.round(m.R / 2));
  assert.equal(wybierzPlanete(lista, u, p, null, 'earth'), 'mars');
  assert.equal(wybierzPlanete(lista, u, p, 'jupiter', 'earth'), 'jupiter');    // cel podróży ma pierwszeństwo
  assert.equal(wybierzPlanete(lista, u, p, 'sun', 'earth'), 'mars');           // Słońce nie ma lotu w głąb
  assert.equal(wybierzPlanete(lista, u, { x: m.x, y: -m.y, z: 60 * m.R }, null, 'earth'), 'earth');
  assert.ok(KRES > 0);
});
