import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUDZET, utworzBudzet, kosztDrogi, pobierz, zwrot, bilansMiesieczny, krokCzasu, zapiszBudzet, wczytajBudzet
} from '../src/game/cityBuilder/budzetBudowy.js';

test('koszt drogi: metr × stawka klasy, dopłata za most i tunel, rondo stałe', () => {
  assert.equal(kosztDrogi({ klasa: 'ulica', dlugosc: 100 }), 100 * BUDZET.zaMetr.ulica);
  assert.ok(kosztDrogi({ klasa: 'arteria', dlugosc: 100 }) > kosztDrogi({ klasa: 'dojazd', dlugosc: 100 }));
  assert.equal(kosztDrogi({ klasa: 'ulica', dlugosc: 100, poziom: 2 }), Math.round(100 * BUDZET.zaMetr.ulica * (1 + 2 * BUDZET.doplataMost)));
  assert.equal(kosztDrogi({ klasa: 'ulica', dlugosc: 100, poziom: -1 }), Math.round(100 * BUDZET.zaMetr.ulica * (1 + BUDZET.doplataTunel)));
  assert.equal(kosztDrogi({ klasa: 'aleja', rondo: true }), BUDZET.rondo);
  assert.throws(() => kosztDrogi({ klasa: 'autostrada', dlugosc: 10 }));
});

test('pobranie, odmowa przy braku środków, pełny zwrot przy cofnięciu', () => {
  const b = utworzBudzet(10_000);
  assert.deepEqual(pobierz(b, 4_000, { id: 1 }), { ok: true, koszt: 4_000 });
  assert.equal(b.konto, 6_000);
  const r = pobierz(b, 7_000, { id: 2 });
  assert.equal(r.ok, false); assert.equal(r.brakuje, 1_000); assert.match(r.powod, /Brak środków/);
  assert.equal(b.konto, 6_000, 'odmowa nie rusza konta');
  pobierz(b, 1_000, { id: 3 });
  assert.equal(zwrot(b), 1_000); assert.equal(b.konto, 6_000);
  assert.equal(zwrot(b, 1), 4_000); assert.equal(b.konto, 10_000);
  assert.equal(zwrot(b), 0, 'pusta księga — nic do zwrotu');
});

test('bilans miesięczny z czasu gry: podatki od zabudowy minus utrzymanie dróg', () => {
  const miasto = { budynkiWgPoziomu: { 1: 10, 2: 2 }, drogiKmWgKlasy: { ulica: 2 } };
  const bil = bilansMiesieczny(miasto);
  assert.equal(bil.roznica, 10 * BUDZET.podatekBudynku[1] + 2 * BUDZET.podatekBudynku[2] - 2 * BUDZET.utrzymanieKm.ulica);
  const b = utworzBudzet(0);
  assert.equal(krokCzasu(b, BUDZET.miesiacS * 0.5, miasto), 0);
  assert.equal(b.konto, 0);
  assert.equal(krokCzasu(b, BUDZET.miesiacS * 2, miasto), 2, 'pół + dwa miesiące = dwa pełne');
  assert.equal(b.konto, 2 * bil.roznica);
  assert.equal(krokCzasu(b, 0, miasto), 0, 'pauza — bez rozliczenia');
});

test('zapis opcjonalny: stary zapis bez pola = konto startowe, zapis wraca bit w bit', () => {
  assert.equal(wczytajBudzet(undefined).konto, BUDZET.kontoStart);
  assert.equal(wczytajBudzet({ konto: 'x' }).konto, BUDZET.kontoStart);
  const b = utworzBudzet(5_000); pobierz(b, 1_200, { id: 7, opis: 'droga (ulica)' }); krokCzasu(b, 30, {});
  const c = wczytajBudzet(JSON.parse(JSON.stringify(zapiszBudzet(b))));
  assert.deepEqual(zapiszBudzet(c), zapiszBudzet(b));
  assert.equal(zwrot(c, 7), 1_200); assert.equal(c.konto, 5_000);
});

test('wartość sieci dróg: koszt polecenia = przyrost (droga, ulepszenie klasy, most, rondo; buldożer bez zwrotu)', async () => {
  const { wartoscDrog } = await import('../src/game/cityBuilder/budzetBudowy.js');
  const w = [{ x: 0, y: 0 }, { x: 300, y: 400 }, { x: 600, y: 400, z: 12 }];
  const stan = (krawedzie, ronda = []) => ({ wezly: w, krawedzie, ronda });
  const pusty = stan([]);
  const droga = stan([{ a: 0, b: 1, klasa: 'ulica' }]);
  assert.equal(wartoscDrog(droga) - wartoscDrog(pusty), 500 * BUDZET.zaMetr.ulica, 'droga 500 m');
  const lepsza = stan([{ a: 0, b: 1, klasa: 'arteria' }]);
  assert.equal(wartoscDrog(lepsza) - wartoscDrog(droga), 500 * (BUDZET.zaMetr.arteria - BUDZET.zaMetr.ulica), 'ulepszenie = różnica stawek');
  const most = stan([{ a: 1, b: 2, klasa: 'dojazd' }]);
  assert.equal(wartoscDrog(most), Math.round(300 * BUDZET.zaMetr.dojazd * (1 + BUDZET.doplataMost)), 'pochylnia 0 → +2 poziomy: średnio +1');
  assert.equal(wartoscDrog(stan([], [{}])), BUDZET.rondo);
  assert.ok(wartoscDrog(pusty) - wartoscDrog(droga) < 0, 'buldożer: przyrost ujemny — strona pobiera max(0, …)');
});

test('podstawa bilansu: km dróg wg klasy, gotowe działki wzrostu wg poziomu strefy (bez wzrostu — wszystkie budynki)', async () => {
  const { bazaBilansu } = await import('../src/game/cityBuilder/budzetBudowy.js');
  const st = { wezly: [{ x: 0, y: 0 }, { x: 0, y: 2000 }], krawedzie: [{ a: 0, b: 1, klasa: 'aleja' }], budynki: [{ poziom: 1 }, { poziom: 1 }, { poziom: 3 }] };
  assert.deepEqual(bazaBilansu(st), { drogiKmWgKlasy: { aleja: 2 }, budynkiWgPoziomu: { 1: 2, 3: 1 } });
  const W = { strefy: { a: { poziom: 1, e: [{ st: 2 }, { st: 1 }, { st: 2 }] }, b: { poziom: 2, e: [{ st: 0 }] } } };
  assert.deepEqual(bazaBilansu(st, W).budynkiWgPoziomu, { 1: 2 }, 'tylko gotowe (st = 2)');
  const b = utworzBudzet(0); let wywolan = 0;
  krokCzasu(b, BUDZET.miesiacS * 0.25, () => { wywolan++; return bazaBilansu(st); });
  assert.equal(wywolan, 0, 'podstawa liczona dopiero na koniec miesiąca');
  krokCzasu(b, BUDZET.miesiacS, () => { wywolan++; return bazaBilansu(st); });
  assert.equal(wywolan, 1);
  assert.equal(b.konto, bilansMiesieczny(bazaBilansu(st)).roznica);
});
