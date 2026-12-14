// Rejestr przełączników w grze (`src/gra/przelaczniki.js`) i panel (`src/gra/przelaczniki/`): domyślna, zapis i odczyt
// z wstrzykniętego magazynu, wartość spoza opcji, nadpisanie z adresu (nie zapisuje się), słuchacze, tryby; skala układu
// bez wyboru i bez parametru — układ bit w bit jak przed rejestrem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { utworzRejestr, opisOdchylen, KLUCZ_ZAPISU } from '../src/gra/przelaczniki.js';
import { PRZELACZNIK_SKALI_UKLADU, zbudujUklad, skalaOrbitZAdresu, ZIARNO_STARTU } from '../src/gra/mapaUkladu.js';
import { AKCJE_PRZELACZNIKOW } from '../src/gra/przelaczniki/akcje.js';
import { AKCJE_GRY, KODY_BEZ_DOMYSLNEJ, akcjaZbocza, sciagaKlawiszy } from '../src/gra/akcje.js';
import { adresBezParametru, modulPrzelacznikow } from '../src/gra/przelaczniki/modul.js';

function magazyn(start = {}) {
  const m = new Map(Object.entries(start));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, m };
}
const WPIS_NA_ZYWO = () => ({ id: 'ton', nazwa: 'Tony', opis: 'próba', opcje: [{ wartosc: 'aces', etykieta: 'ACES' }, { wartosc: 'agx', etykieta: 'AgX' }], domyslna: 'aces', tryb: 'naZywo' });

test('rejestr: bez zapisu i adresu — domyślna; lista w kolejności rejestracji', () => {
  const R = utworzRejestr({ magazyn: magazyn() });
  assert.equal(R.dodaj(PRZELACZNIK_SKALI_UKLADU), 1);
  assert.equal(R.dodaj(WPIS_NA_ZYWO()), 'aces');
  assert.deepEqual(R.lista().map((p) => [p.id, p.wartosc, p.wybor, p.nadpisana]), [['orbity', 1, 1, false], ['ton', 'aces', 'aces', false]]);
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
  assert.equal(R.wartosc('orbity'), 1);
  assert.equal(R.wybor('orbity'), 5);
  const R2 = utworzRejestr({ magazyn: mg });
  assert.equal(R2.dodaj(PRZELACZNIK_SKALI_UKLADU), 5);
  assert.equal(opisOdchylen(R2.lista()), 'skala układu ×5');
});

test('rejestr: wartość spoza opcji — z zapisu wraca do domyślnej, ustaw ją odrzuca; zepsuty zapis i magazyn rzucający', () => {
  const mg = magazyn({ [KLUCZ_ZAPISU]: JSON.stringify({ orbity: 7, ton: 'filmowy' }) });
  const R = utworzRejestr({ magazyn: mg });
  assert.equal(R.dodaj(PRZELACZNIK_SKALI_UKLADU), 1);
  assert.equal(R.dodaj(WPIS_NA_ZYWO()), 'aces');
  assert.equal(R.ustaw('orbity', 3), false);
  assert.equal(R.ustaw('ton', 'filmowy'), false);
  assert.equal(utworzRejestr({ magazyn: magazyn({ [KLUCZ_ZAPISU]: '{zepsuty' }) }).dodaj(PRZELACZNIK_SKALI_UKLADU), 1);
  const zly = { getItem() { throw new Error('prywatny'); }, setItem() { throw new Error('pełny'); } };
  const R3 = utworzRejestr({ magazyn: zly });
  assert.equal(R3.dodaj(PRZELACZNIK_SKALI_UKLADU), 1);
  assert.equal(R3.ustaw('orbity', 10), true);
  assert.equal(utworzRejestr({ magazyn: null }).dodaj(PRZELACZNIK_SKALI_UKLADU), 1);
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
  R.ustaw('orbity', 10);
  assert.deepEqual(zd.at(-1), { id: 'orbity', wartosc: 1, wybor: 10, przeladuj: true });
  odepnij();
  R.ustaw('ton', 'aces');
  assert.equal(zd.length, 3);
  assert.deepEqual(zmiany.at(-1), ['aces', 'agx']);
});

test('skala układu: bez wyboru i parametru — układ bit w bit jak dotąd (dawne wywołanie z adresu)', () => {
  const R = utworzRejestr({ magazyn: magazyn(), adres: '' });
  const a = zbudujUklad(ZIARNO_STARTU, { orbity: R.dodaj(PRZELACZNIK_SKALI_UKLADU) });
  const b = zbudujUklad(ZIARNO_STARTU, { orbity: skalaOrbitZAdresu('') });
  assert.deepEqual(a, b);
  assert.equal(a.skalaOrbit, 1);
  const R5 = utworzRejestr({ magazyn: magazyn({ [KLUCZ_ZAPISU]: '{"orbity":5}' }) });
  assert.deepEqual(zbudujUklad(ZIARNO_STARTU, { orbity: R5.dodaj(PRZELACZNIK_SKALI_UKLADU) }), zbudujUklad(ZIARNO_STARTU, { orbity: skalaOrbitZAdresu('?orbity=5') }));
});

test('panel: F2 bez kolizji i bez domyślnej przeglądarki, moduł na liście, ściąga, adres bez parametru', () => {
  assert.deepEqual(AKCJE_PRZELACZNIKOW.map((a) => a.klawisze), [['F2']]);
  assert.ok(AKCJE_GRY.some((a) => a.id === 'przelaczniki.panel'));
  assert.equal(akcjaZbocza('F2'), 'przelaczniki.panel');
  assert.ok(KODY_BEZ_DOMYSLNEJ.has('F2'));
  assert.match(sciagaKlawiszy(), /F2 przełączniki/);
  assert.match(readFileSync(new URL('../src/gra/moduly.js', import.meta.url), 'utf8'), /modulInterfejsu, modulPrzelacznikow\]/);
  assert.equal(adresBezParametru('http://x/gra.html?orbity=5&ziarno=3', 'orbity'), 'http://x/gra.html?ziarno=3');
  assert.equal(adresBezParametru('http://x/gra.html', 'orbity'), null);
  // moduł bez DOM (Node): start nie rzuca, akcja przełącza stan, linia HUD z odchyleń
  const R = utworzRejestr({ magazyn: magazyn({ [KLUCZ_ZAPISU]: '{"orbity":10}' }) });
  R.dodaj(PRZELACZNIK_SKALI_UKLADU);
  const m = Object.create(modulPrzelacznikow);
  m.start({ przelaczniki: R });
  assert.equal(m.akcja('przelaczniki.panel'), true);
  assert.equal(m.otwarty, true);
  assert.equal(m.akcja('inna'), false);
  assert.equal(m.liniaHud(), 'skala układu ×10');
  // przeladuj: wybór czeka (bez zapisu), ten sam co bieżący — kasuje oczekiwanie
  assert.equal(m.wybierz('orbity', '5'), true);
  assert.equal(m.oczekujace.get('orbity'), 5);
  assert.equal(R.wybor('orbity'), 10, 'klik opcji przeladuj nic nie zapisuje');
  m.wybierz('orbity', 10);
  assert.equal(m.oczekujace.has('orbity'), false);
  // start.js bierze skalę z rejestru, nie wprost z adresu
  const start = readFileSync(new URL('../src/gra/start.js', import.meta.url), 'utf8');
  assert.match(start, /przelaczniki\.dodaj\(PRZELACZNIK_SKALI_UKLADU\)/);
  assert.doesNotMatch(start, /skalaOrbitZAdresu\(location/);
  // rejestr czysty: bez DOM i okna
  const rej = readFileSync(new URL('../src/gra/przelaczniki.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(rej, /\b(window|document|localStorage|location)\b/);
});
