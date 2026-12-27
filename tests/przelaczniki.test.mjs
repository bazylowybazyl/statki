// Rejestr przełączników w grze (`src/gra/przelaczniki.js`) i panel (`src/gra/przelaczniki/`): domyślna, zapis i odczyt
// z wstrzykniętego magazynu, wartość spoza opcji, nadpisanie z adresu (nie zapisuje się), słuchacze, tryby; skala układu
// bez wyboru i bez parametru — ×10 (decyzja użytkownika 2026-12-14), `?orbity=1` — układ mapy bit w bit jak przed rejestrem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { utworzRejestr, opisOdchylen, KLUCZ_ZAPISU } from '../src/gra/przelaczniki.js';
import { PRZELACZNIK_SKALI_UKLADU, SKALA_UKLADU_DOMYSLNA, zbudujUklad, skalaOrbitZAdresu, ZIARNO_STARTU } from '../src/gra/mapaUkladu.js';
import { AKCJE_PRZELACZNIKOW } from '../src/gra/przelaczniki/akcje.js';
import { AKCJE_GRY, KODY_BEZ_DOMYSLNEJ, akcjaZbocza, sciagaKlawiszy } from '../src/gra/akcje.js';
import { adresBezParametru, modulPrzelacznikow } from '../src/gra/przelaczniki/modul.js';

function magazyn(start = {}) {
  const m = new Map(Object.entries(start));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, m };
}
const WPIS_NA_ZYWO = () => ({ id: 'ton', nazwa: 'Tony', opis: 'próba', opcje: [{ wartosc: 'aces', etykieta: 'ACES' }, { wartosc: 'agx', etykieta: 'AgX' }], domyslna: 'aces', tryb: 'naZywo' });

test('panel bitwy przechowuje wybór poza listą F2', () => {
  const m = magazyn(), R = utworzRejestr({ magazyn: m });
  R.dodaj({ ...WPIS_NA_ZYWO(), panel: 'floty' });
  R.dodaj(PRZELACZNIK_SKALI_UKLADU);
  assert.deepEqual(R.lista().map(p => p.id), ['orbity']);
  assert.deepEqual(R.lista('floty').map(p => p.id), ['ton']);
  assert.ok(R.ustaw('ton', 'agx'));
  assert.equal(utworzRejestr({ magazyn: m }).dodaj({ ...WPIS_NA_ZYWO(), panel: 'floty' }), 'agx');
});

test('rejestr: bez zapisu i adresu — domyślna; lista w kolejności rejestracji', () => {
  const R = utworzRejestr({ magazyn: magazyn() });
  assert.equal(SKALA_UKLADU_DOMYSLNA, 10, 'skala ×10 na stałe (decyzja użytkownika 2026-12-14)');
  assert.equal(R.dodaj(PRZELACZNIK_SKALI_UKLADU), 10);
  assert.equal(R.dodaj(WPIS_NA_ZYWO()), 'aces');
  assert.deepEqual(R.lista().map((p) => [p.id, p.wartosc, p.wybor, p.nadpisana]), [['orbity', 10, 10, false], ['ton', 'aces', 'aces', false]]);
  assert.equal(opisOdchylen(R.lista()), '');
  assert.throws(() => R.dodaj(WPIS_NA_ZYWO()), /już jest/);
  assert.throws(() => R.dodaj({ ...WPIS_NA_ZYWO(), id: 'x', domyslna: 'nie' }), /spoza opcji/);
  assert.throws(() => R.dodaj({ ...WPIS_NA_ZYWO(), id: 'y', tryb: 'inny' }), /tryb/);
  assert.throws(() => R.wartosc('brak'), /nie ma takiego/);
});

test('rejestr: zapis do jednego klucza i odczyt przy następnym starcie (typ wartości z opcji)', () => {
  const mg = magazyn();
  const R = utworzRejestr({ magazyn: mg });
  R.dodaj(PRZELACZNIK_SKALI_UKLADU);
  assert.equal(R.ustaw('orbity', '5'), true);                 // tekst z przycisku → liczba z opcji
  assert.deepEqual([...mg.m.keys()], [KLUCZ_ZAPISU]);
  assert.deepEqual(JSON.parse(mg.m.get(KLUCZ_ZAPISU)), { orbity: 5 });
  // przeladuj: gra działa dalej z wartością startu, wybór czeka na przeładowanie
  assert.equal(R.wartosc('orbity'), 10);
  assert.equal(R.wybor('orbity'), 5);
  const R2 = utworzRejestr({ magazyn: mg });
  assert.equal(R2.dodaj(PRZELACZNIK_SKALI_UKLADU), 5);
  assert.equal(opisOdchylen(R2.lista()), 'skala układu ×5');
});

test('rejestr: wartość spoza opcji — z zapisu wraca do domyślnej, ustaw ją odrzuca; zepsuty zapis i magazyn rzucający', () => {
  const mg = magazyn({ [KLUCZ_ZAPISU]: JSON.stringify({ orbity: 7, ton: 'filmowy' }) });
  const R = utworzRejestr({ magazyn: mg });
  assert.equal(R.dodaj(PRZELACZNIK_SKALI_UKLADU), 10);
  assert.equal(R.dodaj(WPIS_NA_ZYWO()), 'aces');
  assert.equal(R.ustaw('orbity', 3), false);
  assert.equal(R.ustaw('ton', 'filmowy'), false);
  assert.equal(utworzRejestr({ magazyn: magazyn({ [KLUCZ_ZAPISU]: '{zepsuty' }) }).dodaj(PRZELACZNIK_SKALI_UKLADU), 10);
  const zly = { getItem() { throw new Error('prywatny'); }, setItem() { throw new Error('pełny'); } };
  const R3 = utworzRejestr({ magazyn: zly });
  assert.equal(R3.dodaj(PRZELACZNIK_SKALI_UKLADU), 10);
  assert.equal(R3.ustaw('orbity', 5), true);
  assert.equal(utworzRejestr({ magazyn: null }).dodaj(PRZELACZNIK_SKALI_UKLADU), 10);
});

test('rejestr: parametr adresu wygrywa z zapisem, sam się nie zapisuje; zAdresu przyjmuje wartości narzędzi spoza opcji', () => {
  const mg = magazyn({ [KLUCZ_ZAPISU]: JSON.stringify({ orbity: 5 }) });
  const R = utworzRejestr({ magazyn: mg, adres: '?ziarno=7&orbity=10' });
  assert.equal(R.dodaj(PRZELACZNIK_SKALI_UKLADU), 10);
  assert.equal(R.nadpisana('orbity'), true);
  assert.equal(R.wybor('orbity'), 5);
  assert.deepEqual(JSON.parse(mg.m.get(KLUCZ_ZAPISU)), { orbity: 5 }, 'adres nie trafia do zapisu');
  assert.equal(utworzRejestr({ magazyn: magazyn(), adres: '?orbity=3' }).dodaj(PRZELACZNIK_SKALI_UKLADU), 3, 'narzędzia: ?orbity=3');
  assert.equal(utworzRejestr({ magazyn: mg, adres: '?orbity=abc' }).dodaj(PRZELACZNIK_SKALI_UKLADU), 5, 'zły parametr → zapis');
  // wpis bez zAdresu: tylko wartości z opcji
  assert.equal(utworzRejestr({ adres: '?ton=agx' }).dodaj(WPIS_NA_ZYWO()), 'agx');
  assert.equal(utworzRejestr({ adres: '?ton=xyz' }).dodaj(WPIS_NA_ZYWO()), 'aces');
});

test('rejestr: naZywo — od razu, przyZmianie i słuchacze; przeladuj — słuchacze z flagą przeładowania', () => {
  const R = utworzRejestr({ magazyn: magazyn() });
  const zmiany = [], zd = [];
  R.dodaj({ ...WPIS_NA_ZYWO(), przyZmianie: (v, p) => zmiany.push([v, p]) });
  R.dodaj(PRZELACZNIK_SKALI_UKLADU);
  const odepnij = R.sluchaj((z) => zd.push({ id: z.id, wartosc: z.wartosc, wybor: z.wybor, przeladuj: z.przeladuj }));
  R.sluchaj(() => { throw new Error('zły słuchacz'); });
  assert.equal(R.ustaw('ton', 'agx'), true);
  assert.equal(R.wartosc('ton'), 'agx');
  assert.deepEqual(zmiany, [['agx', 'aces']]);
  R.ustaw('ton', 'agx');
  assert.equal(zmiany.length, 1, 'ta sama wartość — bez przyZmianie');
  R.ustaw('orbity', 1);
  assert.deepEqual(zd.at(-1), { id: 'orbity', wartosc: 10, wybor: 1, przeladuj: true });
  odepnij();
  R.ustaw('ton', 'aces');
  assert.equal(zd.length, 3);
  assert.deepEqual(zmiany.at(-1), ['aces', 'agx']);
});

test('skala układu: bez wyboru i parametru — ×10; ×1 z zapisu albo adresu — układ mapy bit w bit jak dotąd', () => {
  const R = utworzRejestr({ magazyn: magazyn(), adres: '' });
  const a = zbudujUklad(ZIARNO_STARTU, { orbity: R.dodaj(PRZELACZNIK_SKALI_UKLADU) });
  assert.deepEqual(a, zbudujUklad(ZIARNO_STARTU, { orbity: skalaOrbitZAdresu('?orbity=10') }));
  assert.equal(a.skalaOrbit, 10);
  const R1 = utworzRejestr({ magazyn: magazyn({ [KLUCZ_ZAPISU]: '{"orbity":1}' }) });
  const b = zbudujUklad(ZIARNO_STARTU, { orbity: R1.dodaj(PRZELACZNIK_SKALI_UKLADU) });
  assert.deepEqual(b, zbudujUklad(ZIARNO_STARTU, { orbity: skalaOrbitZAdresu('') }));
  assert.deepEqual(b, zbudujUklad(ZIARNO_STARTU));
  assert.equal(b.skalaOrbit, 1);
  const R5 = utworzRejestr({ magazyn: magazyn({ [KLUCZ_ZAPISU]: '{"orbity":5}' }) });
  assert.deepEqual(zbudujUklad(ZIARNO_STARTU, { orbity: R5.dodaj(PRZELACZNIK_SKALI_UKLADU) }), zbudujUklad(ZIARNO_STARTU, { orbity: skalaOrbitZAdresu('?orbity=5') }));
});

test('panel: F2 bez kolizji i bez domyślnej przeglądarki, moduł na liście, ściąga, adres bez parametru', () => {
  assert.deepEqual(AKCJE_PRZELACZNIKOW.map((a) => a.klawisze), [['F2']]);
  assert.ok(AKCJE_GRY.some((a) => a.id === 'przelaczniki.panel'));
  assert.equal(akcjaZbocza('F2'), 'przelaczniki.panel');
  assert.ok(KODY_BEZ_DOMYSLNEJ.has('F2'));
  assert.match(sciagaKlawiszy(), /F2 przełączniki/);
  assert.match(readFileSync(new URL('../src/gra/moduly.js', import.meta.url), 'utf8'), /modulInterfejsu, modulOdczucia, modulPrzelacznikow\]/);
  assert.equal(adresBezParametru('http://x/gra.html?orbity=5&ziarno=3', 'orbity'), 'http://x/gra.html?ziarno=3');
  assert.equal(adresBezParametru('http://x/gra.html', 'orbity'), null);
  // moduł bez DOM (Node): start nie rzuca, akcja przełącza stan, linia HUD z odchyleń
  const R = utworzRejestr({ magazyn: magazyn({ [KLUCZ_ZAPISU]: '{"orbity":5}' }) });
  R.dodaj(PRZELACZNIK_SKALI_UKLADU);
  const m = Object.create(modulPrzelacznikow);
  m.start({ przelaczniki: R });
  assert.equal(m.akcja('przelaczniki.panel'), true);
  assert.equal(m.otwarty, true);
  assert.equal(m.akcja('inna'), false);
  assert.equal(m.liniaHud(), 'skala układu ×5');
  // przeladuj: wybór czeka (bez zapisu), ten sam co bieżący — kasuje oczekiwanie
  assert.equal(m.wybierz('orbity', '1'), true);
  assert.equal(m.oczekujace.get('orbity'), 1);
  assert.equal(R.wybor('orbity'), 5, 'klik opcji przeladuj nic nie zapisuje');
  m.wybierz('orbity', 5);
  assert.equal(m.oczekujace.has('orbity'), false);
  // kilka przełączników „przeladuj” naraz (prośba użytkownika 2026-12-21): jedno „Zastosuj” zapisuje wszystkie, przeładowanie RAZ
  assert.equal(adresBezParametru('http://x/gra.html?orbity=5&ziarno=3&proba=b', ['orbity', 'proba']), 'http://x/gra.html?ziarno=3');
  assert.equal(adresBezParametru('http://x/gra.html?ziarno=3', ['orbity', 'proba']), null);
  R.dodaj({ id: 'proba', nazwa: 'Próba', opis: '', opcje: [{ wartosc: 'a', etykieta: 'A' }, { wartosc: 'b', etykieta: 'B' }], domyslna: 'a', tryb: 'przeladuj' });
  const przeladowania = [];
  m._przeladuj = (ids) => przeladowania.push(ids);
  assert.equal(m.zastosuj(), false, 'bez zaznaczeń — bez przeładowania');
  m.wybierz('orbity', 1); m.wybierz('proba', 'b');
  assert.equal(m.oczekujace.size, 2);
  assert.equal(R.wybor('orbity'), 5); assert.equal(R.wybor('proba'), 'a');
  assert.equal(m.zastosuj('inny'), false, 'id spoza zaznaczonych — nic');
  assert.equal(m.zastosuj(), true);
  assert.deepEqual(przeladowania, [['orbity', 'proba']], 'jedno przeładowanie dla obu');
  assert.equal(R.wybor('orbity'), 1); assert.equal(R.wybor('proba'), 'b');
  assert.equal(R.wartosc('orbity'), 5, 'gra działa z wartością startu do przeładowania');
  assert.equal(m.oczekujace.size, 0);
  // anuluj jeden / wszystkie
  m.wybierz('orbity', 10); m.wybierz('proba', 'b');
  assert.equal(m.oczekujace.size, 2);
  m.anuluj('orbity');
  assert.deepEqual([...m.oczekujace.keys()], ['proba']);
  m.anuluj();
  assert.equal(m.oczekujace.size, 0);
  // start.js bierze skalę z rejestru, nie wprost z adresu
  const start = readFileSync(new URL('../src/gra/start.js', import.meta.url), 'utf8');
  assert.match(start, /przelaczniki\.dodaj\(PRZELACZNIK_SKALI_UKLADU\)/);
  assert.doesNotMatch(start, /skalaOrbitZAdresu\(location/);
  // rejestr czysty: bez DOM i okna
  const rej = readFileSync(new URL('../src/gra/przelaczniki.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(rej, /\b(window|document|localStorage|location)\b/);
});
