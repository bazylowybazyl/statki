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

test('bilans miesięczny z czasu gry: podatki minus utrzymanie dróg i budowli, wiersz rat tylko z pożyczką', () => {
  const miasto = { przychody: [['Podatek od mieszkańców', 4_000], ['Podatek od przemysłu', 1_500.4]], drogiKmWgKlasy: { ulica: 2 } };
  const bil = bilansMiesieczny(miasto);
  assert.equal(bil.roznica, 5_500 - 2 * BUDZET.utrzymanieKm.ulica);
  assert.equal(BUDZET.podatekBudynku, undefined, 'budynek sam nic nie płaci');
  assert.equal(bilansMiesieczny({ budowle: 600, raty: 250 }).roznica, -850);
  assert.deepEqual(bilansMiesieczny({ raty: 250 }).koszty.map((w) => w[0]), ['Utrzymanie dróg', 'Raty pożyczek']);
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

test('podstawa bilansu: km dróg wg klasy i gotowe wiersze podatków; liczona raz, na koniec miesiąca', async () => {
  const { bazaBilansu } = await import('../src/game/cityBuilder/budzetBudowy.js');
  const st = { wezly: [{ x: 0, y: 0 }, { x: 0, y: 2000 }], krawedzie: [{ a: 0, b: 1, klasa: 'aleja' }], budynki: [{ poziom: 1 }, { poziom: 3 }] };
  assert.deepEqual(bazaBilansu(st), { drogiKmWgKlasy: { aleja: 2 } });
  const wiersze = [['Podatek od mieszkańców', 900]];
  assert.deepEqual(bazaBilansu(st, wiersze), { drogiKmWgKlasy: { aleja: 2 }, przychody: wiersze });
  const b = utworzBudzet(0); let wywolan = 0; const po = [];
  krokCzasu(b, BUDZET.miesiacS * 0.25, () => { wywolan++; return bazaBilansu(st, wiersze); });
  assert.equal(wywolan, 0, 'podstawa liczona dopiero na koniec miesiąca');
  krokCzasu(b, BUDZET.miesiacS, () => { wywolan++; return bazaBilansu(st, wiersze); }, (bil) => po.push(bil.roznica));
  assert.equal(wywolan, 1);
  assert.equal(b.konto, 900 - 2 * BUDZET.utrzymanieKm.aleja);
  assert.deepEqual(po, [b.konto]);
});

test('dług: licznik miesięcy pod kreską, powrót na plus go zeruje, pomoc raz, potem koniec; stary zapis bez tych pól', () => {
  const D = BUDZET.dlug, b = utworzBudzet(-100), zd = [], minus = { drogiKmWgKlasy: { ulica: 1 } }, plus = { przychody: [['x', 1e6]] };
  krokCzasu(b, BUDZET.miesiacS, minus, null, zd);
  assert.deepEqual(zd, [{ typ: 'dlug', miesiac: 1, zostalo: D.miesiecy - 1 }]);
  krokCzasu(b, BUDZET.miesiacS, plus, null, zd);
  assert.equal(b.podKreska, 0);
  b.konto = -500_000;
  krokCzasu(b, BUDZET.miesiacS * D.miesiecy, minus, null, zd);
  assert.equal(zd.at(-1).typ, 'pomoc'); assert.equal(b.konto, D.pomoc); assert.equal(b.pomoce, 1);
  b.konto = -500_000;
  krokCzasu(b, BUDZET.miesiacS * (D.miesiecy + 2), minus, null, zd);
  assert.equal(b.przegrana, true); assert.equal(zd.filter((z) => z.typ === 'bankructwo').length, 1);
  assert.deepEqual(zapiszBudzet(wczytajBudzet(JSON.parse(JSON.stringify(zapiszBudzet(b))))), zapiszBudzet(b));
  const stary = wczytajBudzet({ konto: 700, ksiega: [], czasMiesiaca: 3, miesiace: 2 });
  assert.deepEqual([stary.podKreska, stary.pomoce, stary.przegrana], [0, 0, false]);
});
