// Menu budowli paska budowy: każda budowla katalogu ma jedno miejsce, zablokowane się nie pokazują, w rzędzie najpierw najtańsza.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { BUDOWLE, RODZAJE_BUDOWLI } from '../src/game/cityBuilder/budowleBudowy.js';
import { KATEGORIE, kartyGrupy, menuBudowli, miejsceBudowli } from '../dema/budowa-miasta/ui/menuBudowli.js';
import { MINIATURY } from '../dema/budowa-miasta/ui/miniatury.js';
import { POLACZENIA } from '../src/game/cityBuilder/polaczeniaBudowy.js';

const wszystkie = (menu) => menu.flatMap((k) => (k.grupy ? k.grupy.flatMap((g) => g.budowle) : k.budowle));

test('każda budowla katalogu ma w menu dokładnie jedno miejsce', () => {
  assert.deepEqual(wszystkie(KATEGORIE).sort(), Object.keys(BUDOWLE).sort());
  assert.deepEqual(KATEGORIE.map((k) => k.nazwa), ['Usługi', 'Przemysł', 'Rozrywka']);
  assert.deepEqual(KATEGORIE[0].grupy.slice(0, 5).map((g) => g.nazwa), ['Prąd', 'Woda i ścieki', 'Zdrowie', 'Policja', 'Straż pożarna']);
});

test('menu pokazuje tylko to, co da się postawić, od najtańszej', () => {
  const m = menuBudowli();
  assert.deepEqual(wszystkie(m).sort(), [...RODZAJE_BUDOWLI].sort());
  for (const k of m) for (const l of k.grupy ? k.grupy.map((g) => g.budowle) : [k.budowle]) {
    assert.ok(l.length > 0 && l.length <= 9, 'pusta grupa znika, a cyfra wybiera każdą pozycję');
    for (let i = 1; i < l.length; i++) assert.ok(BUDOWLE[l[i]].koszt >= BUDOWLE[l[i - 1]].koszt);
  }
  // pusta grupa i pusta kategoria znikają
  const tylko = menuBudowli(['turbina', 'szpital']);
  assert.deepEqual(tylko.map((k) => k.klucz), ['uslugi']); assert.deepEqual(tylko[0].grupy.map((g) => g.klucz), ['prad', 'woda', 'zdrowie'], 'w wodzie zostają same rury');
});

test('miejsce budowli: grupa z jedną pozycją nie ma własnej strony', () => {
  const m = menuBudowli();
  assert.deepEqual(miejsceBudowli(m, 'turbina'), { kategoria: 'uslugi', grupa: 'prad' });
  assert.deepEqual(miejsceBudowli(m, 'straz-pozarna'), { kategoria: 'uslugi', grupa: null });
  assert.deepEqual(miejsceBudowli(m, 'magazyn'), { kategoria: 'przemysl', grupa: null });
  assert.equal(miejsceBudowli(m, 'nieznana'), null);
});

test('ikony menu są w pasku, a miniatury na dysku', () => {
  const pasek = readFileSync(new URL('../dema/budowa-miasta/ui/pasek.js', import.meta.url), 'utf8');
  for (const i of KATEGORIE.flatMap((k) => [k.ikona, ...(k.grupy || []).map((g) => g.ikona)])) assert.ok(pasek.includes(`id="ub-i-${i}"`), i);
  for (const [r, adres] of Object.entries(MINIATURY)) { assert.ok(BUDOWLE[r] ?? POLACZENIA[r], r); assert.ok(existsSync(new URL(`..${adres}`, import.meta.url)), adres); }
});

test('panele paska mają wspólny sposób użycia: otworz, odswiez i otwarty() jako funkcja', () => {
  // panel pożarów podawał `otwarty` jako pole i co pół sekundy przerywał odświeżanie ludności
  const kod = (n) => readFileSync(new URL(`../dema/budowa-miasta/ui/${n}.js`, import.meta.url), 'utf8'), pasek = kod('pasek');
  for (const n of ['podatki', 'imprezy', 'bank']) assert.match(kod(n), /return \{[^}]*otworz, odswiez, otwarty: \(\) => otwarty \}/, n);
  assert.match(kod('pozary'), /get otwarty\(\)/); assert.match(pasek, /panelPozarow = \{[^}]*otwarty: \(\) => pozary\.otwarty \}/);
});

test('linia energetyczna i rury: pierwsza karta w prądzie i w wodzie', () => {
  const m = menuBudowli(), g = (k) => m[0].grupy.find((q) => q.klucz === k);
  assert.equal(kartyGrupy(g('prad'))[0], 'linia'); assert.equal(kartyGrupy(g('woda'))[0], 'rury'); assert.deepEqual(kartyGrupy(g('zdrowie')), g('zdrowie').budowle);
  assert.deepEqual(miejsceBudowli(m, 'linia'), { kategoria: 'uslugi', grupa: 'prad' }); assert.ok(m.flatMap((k) => k.grupy || []).every((q) => kartyGrupy(q).length <= 9));
});
