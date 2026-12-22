// Port debugowania przeglądarki narzędzi (dema/port-chrome.js): port z pliku w profilu, czekanie na plik, serwer i kartę,
// błąd po limicie, dwa starty naraz, drugi start z tym samym profilem. Bez Chrome i bez czasu ściany — zegar (`sleep`)
// jest wstrzyknięty.
// node --test tests/portChrome.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { argPortuChrome, czytajPortChrome, czekajNaKarteChrome } from '../dema/port-chrome.js';

const katalog = () => mkdtempSync(join(tmpdir(), 'port-chrome-test-'));
const zapisz = (profil, tresc) => writeFileSync(join(profil, 'DevToolsActivePort'), tresc);
/** Zegar testu: `sleep` nie czeka, tylko liczy czas i woła `poKroku(numer)`. */
function zegar(poKroku = () => {}) {
  const z = { ms: 0, kroki: 0, sleep: async (ms) => { z.ms += ms; poKroku(++z.kroki); } };
  return z;
}
const strona = (id) => ({ type: 'page', id });

test('port z pliku w profilu; brak pliku albo plik zapisany nie do końca = jeszcze nie ma portu', () => {
  const profil = katalog();
  try {
    assert.equal(czytajPortChrome(profil), null, 'brak pliku');
    for (const [tresc, port] of [
      ['51234\n/devtools/browser/6f1c', 51234], ['51234\r\n/devtools/browser/6f1c', 51234],
      ['', null], ['512', null], ['0\n/devtools/browser/6f1c', null], ['70000\n', null], ['port\n51234\n', null]
    ]) {
      zapisz(profil, tresc);
      assert.equal(czytajPortChrome(profil), port, JSON.stringify(tresc));
    }
  } finally { rmSync(profil, { recursive: true, force: true }); }
});

test('czeka na plik z portem i nikogo wcześniej nie pyta o karty', async () => {
  const profil = katalog();
  try {
    const z = zegar((n) => {
      if (n === 3) zapisz(profil, '');
      if (n === 4) zapisz(profil, '512');
      if (n === 5) zapisz(profil, '51234\n/devtools/browser/6f1c');
    });
    const pytane = [];
    const karta = await czekajNaKarteChrome(profil, { sleep: z.sleep, pobierz: async (p) => { pytane.push(p); return [strona('moja')]; } });
    assert.equal(karta.id, 'moja');
    assert.deepEqual(pytane, [51234]);
    assert.equal(z.ms, 5 * 250);
  } finally { rmSync(profil, { recursive: true, force: true }); }
});

test('serwer i karta mogą przyjść po pliku; `pasuje` wybiera kartę', async () => {
  const odpowiedzi = [null, [], [{ type: 'service_worker' }], [strona('pusta'), { ...strona('gra'), url: 'app://gra' }]];
  const z = zegar();
  const karta = await czekajNaKarteChrome('profil', {
    sleep: z.sleep, czytajPort: () => 51234, pasuje: (t) => t.type === 'page' && !!t.url?.startsWith('app://'),
    pobierz: async () => { const o = odpowiedzi.shift(); if (!o) throw new Error('ECONNREFUSED'); return o; }
  });
  assert.equal(karta.id, 'gra');
  assert.equal(z.ms, 3 * 250);
});

test('po 80 × 250 ms błąd mówi, na czym start stanął', async () => {
  const odmowa = async () => { throw new Error('ECONNREFUSED'); };
  for (const [opcje, tresc] of [
    [{ czytajPort: () => null }, /^Chrome nie wystartował: po 20 s nie ma portu w pliku .*DevToolsActivePort$/],
    [{ czytajPort: () => null, proces: { exitCode: 21, signalCode: null } }, /DevToolsActivePort; proces zakończony \(21\)$/],
    [{ czytajPort: () => 51234, pobierz: odmowa, proces: { exitCode: null, signalCode: null } }, /po 20 s port 51234 nie odpowiada$/],
    [{ czytajPort: () => 51234, pobierz: async () => [{ type: 'service_worker' }] }, /po 20 s pod portem 51234 nie ma karty strony$/]
  ]) {
    const z = zegar();
    await assert.rejects(czekajNaKarteChrome('profil', { sleep: z.sleep, ...opcje }), (e) => { assert.match(e.message, tresc); return true; });
    assert.equal(z.ms, 20_000);
  }
  const z = zegar();
  await assert.rejects(czekajNaKarteChrome('dane', { sleep: z.sleep, czytajPort: () => null, nazwa: 'Electron', proby: 120 }), /^Error: Electron nie wystartował: po 30 s /);
  assert.equal(z.kroki, 120);
});

test('dwa starty naraz: każdy dostaje kartę spod portu z własnego profilu', async () => {
  // dwa serwery `/json/list` zamiast dwóch Chrome; odczyt pliku i zapytanie HTTP prawdziwe
  const starty = await Promise.all(['A', 'B'].map(async (id) => {
    const serwer = createServer((req, res) => res.end(JSON.stringify(req.url === '/json/list' ? [strona(id)] : null)));
    await new Promise((ok) => serwer.listen(0, '127.0.0.1', ok));
    return { id, serwer, profil: katalog() };
  }));
  try {
    const [a, b] = starty;
    const wpisz = ({ profil, serwer }) => zapisz(profil, `${serwer.address().port}\n/devtools/browser/x`);
    // B zapisuje port wcześniej niż A
    const karty = await Promise.all([
      czekajNaKarteChrome(a.profil, { sleep: zegar((n) => { if (n === 4) wpisz(a); }).sleep }),
      czekajNaKarteChrome(b.profil, { sleep: zegar((n) => { if (n === 1) wpisz(b); }).sleep })
    ]);
    assert.deepEqual(karty.map((k) => k.id), ['A', 'B']);
  } finally {
    for (const { serwer, profil } of starty) { serwer.close(); serwer.closeAllConnections(); rmSync(profil, { recursive: true, force: true }); }
  }
});

test('drugi start z tym samym profilem nie bierze portu z pierwszego', async () => {
  const profil = katalog();
  try {
    zapisz(profil, '50001\n/devtools/browser/pierwszy');
    // Chrome zapisuje plik tylko przy porcie 0; po `--remote-debugging-port=<liczba>` narzędzia rozpoznają cudze Chrome
    assert.equal(argPortuChrome(profil), '--remote-debugging-port=0');
    const z = zegar((n) => { if (n === 2) zapisz(profil, '50002\n/devtools/browser/drugi'); });
    const karta = await czekajNaKarteChrome(profil, { sleep: z.sleep, pobierz: async (p) => [strona(p)] });
    assert.equal(karta.id, 50002);
  } finally { rmSync(profil, { recursive: true, force: true }); }
  assert.equal(argPortuChrome(profil), '--remote-debugging-port=0', 'profilu jeszcze nie ma');
});

test('strażnik: narzędzia nie wybierają portu same i nie szukają karty poza pomocnikiem', () => {
  const root = new URL('..', import.meta.url);
  const zle = [];
  for (const dir of ['dema', 'scripts']) {
    for (const plik of readdirSync(new URL(dir, root), { recursive: true })) {
      const rel = `${dir}/${plik.replace(/\\/g, '/')}`;
      if (!/\.[cm]?js$/.test(rel) || rel === 'dema/port-chrome.js') continue;
      if (/--remote-debugging-port=(?:\$\{|\d)|\/json\/list/.test(readFileSync(new URL(rel, root), 'utf8'))) zle.push(rel);
    }
  }
  assert.deepEqual(zle, [], 'port i karta tylko przez dema/port-chrome.js (argPortuChrome, czekajNaKarteChrome)');
});
