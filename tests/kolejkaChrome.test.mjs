// Kolejka Chrome narzędzi na cały komputer (dema/kolejka-chrome.js; prośba użytkownika 2026-12-14: „2 chromy naraz
// maks”): limit, kolejność biletów, proces z wieloma Chrome, martwe wpisy i sieroty, prawdziwe procesy.
// node --test tests/kolejkaChrome.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, writeFileSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { KolejkaChrome, limitChrome, pidZyje, MARTWY_MS, LIMIT_DOMYSLNY } from '../dema/kolejka-chrome.js';

const katalog = () => mkdtempSync(join(tmpdir(), 'kolejka-chrome-test-'));
const krok = () => new Promise((r) => setImmediate(r));
/** Czeka na warunek (stan, nie czas ściany); limit awaryjny w sekundach. */
async function czekajNa(war, limitS = 20) {
  const t0 = Date.now();
  while (!war()) {
    if (Date.now() - t0 > limitS * 1000) throw new Error('limit awaryjny: warunek nie nadszedł');
    await new Promise((r) => setTimeout(r, 5));
  }
}
/** „Proces” w teście: osobna kolejka z własnym numerem; żywe numery w zbiorze. */
const zywe = new Set();
const proces = (dir, pid, max, o = {}) => {
  zywe.add(pid);
  return new KolejkaChrome({ dir, pid, max, opis: `test ${pid}`, zyje: (p) => zywe.has(p), sleep: krok, log: () => {}, pulsMs: 0, ...o });
};
const pliki = (dir, re) => readdirSync(dir).filter((n) => re.test(n));

test('limit z HULLFALL_CHROME_MAX: domyślnie 2, 0 = bez kolejki, śmieci → domyślny', () => {
  assert.equal(LIMIT_DOMYSLNY, 2);
  assert.equal(limitChrome({}), 2);
  assert.equal(limitChrome({ HULLFALL_CHROME_MAX: '' }), 2);
  assert.equal(limitChrome({ HULLFALL_CHROME_MAX: '3' }), 3);
  assert.equal(limitChrome({ HULLFALL_CHROME_MAX: '0' }), 0);
  assert.equal(limitChrome({ HULLFALL_CHROME_MAX: 'dwa' }), 2);
  assert.equal(limitChrome({ HULLFALL_CHROME_MAX: '-1' }), 2);
});

test('pidZyje: ten proces żyje, numer 0 i ujemny nie', () => {
  assert.equal(pidZyje(process.pid), true);
  assert.equal(pidZyje(0), false);
  assert.equal(pidZyje(-5), false);
});

test('dwa procesy wchodzą od razu, trzeci czeka do zwolnienia', async () => {
  const dir = katalog();
  try {
    const a = proces(dir, 101, 2), b = proces(dir, 102, 2), c = proces(dir, 103, 2);
    const ma = await a.zajmij();
    await b.zajmij();
    let mc = null;
    c.zajmij().then((m) => { mc = m; });
    await czekajNa(() => pliki(dir, /^czeka-/).length === 1);
    for (let i = 0; i < 50; i++) await krok();   // trzeci przegląda kolejkę wiele razy i dalej czeka
    assert.equal(mc, null);
    assert.equal(pliki(dir, /^trzyma-/).length, 2);
    ma.zwolnij();
    await czekajNa(() => mc !== null);
    assert.equal(c.trzyma, true);
    assert.equal(a.trzyma, false);
    assert.equal(pliki(dir, /^trzyma-/).length, 2);
    assert.equal(pliki(dir, /^czeka-/).length, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('proces z miejscem otwiera kolejne Chrome bez czekania; miejsce znika po ostatnim', async () => {
  const dir = katalog();
  try {
    const a = proces(dir, 201, 1);
    const m1 = await a.zajmij();
    const m2 = await a.zajmij();          // przy limicie 1 — bez zakleszczenia samego ze sobą
    m1.profil(join(dir, 'p1')); m2.profil(join(dir, 'p2'));
    assert.equal(pliki(dir, /^trzyma-/).length, 1);
    m1.zwolnij();
    m1.zwolnij();                          // drugi raz nic nie robi
    assert.equal(a.trzyma, true);
    m2.zwolnij();
    assert.equal(a.trzyma, false);
    assert.equal(pliki(dir, /\.json$/).length, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('dwa wywołania naraz w czekającym procesie — jeden bilet, oba dostają miejsce', async () => {
  const dir = katalog();
  try {
    const a = proces(dir, 301, 1), b = proces(dir, 302, 1);
    const ma = await a.zajmij();
    const wyniki = [];
    b.zajmij().then((m) => wyniki.push(m));
    b.zajmij().then((m) => wyniki.push(m));
    await czekajNa(() => pliki(dir, /^czeka-/).length === 1);
    ma.zwolnij();
    await czekajNa(() => wyniki.length === 2);
    assert.equal(pliki(dir, /^trzyma-/).length, 1);
    wyniki[0].zwolnij();
    assert.equal(b.trzyma, true);
    wyniki[1].zwolnij();
    assert.equal(b.trzyma, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('kolejka po kolei: wcześniejszy bilet dostaje zwolnione miejsce pierwszy', async () => {
  const dir = katalog();
  try {
    let t = 1_000;
    const a = proces(dir, 401, 1);
    const b = proces(dir, 402, 1, { teraz: () => t });
    const c = proces(dir, 403, 1, { teraz: () => t });
    const ma = await a.zajmij();
    const kolejnosc = [];
    b.zajmij().then(() => kolejnosc.push('b'));
    await czekajNa(() => pliki(dir, /^czeka-/).length === 1);
    t = 2_000;
    c.zajmij().then(() => kolejnosc.push('c'));
    await czekajNa(() => pliki(dir, /^czeka-/).length === 2);
    ma.zwolnij();
    await czekajNa(() => kolejnosc.length === 1);
    assert.deepEqual(kolejnosc, ['b']);
    for (let i = 0; i < 50; i++) await krok();
    assert.deepEqual(kolejnosc, ['b'], 'c czeka, póki b trzyma');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('martwy wpis (proces nie żyje) zwalnia miejsce, a jego profile idą do ubicia sierot', async () => {
  const dir = katalog();
  try {
    writeFileSync(join(dir, 'trzyma-999-abc.json'), JSON.stringify({ pid: 999, profile: ['C:/x/webgpu-cdp-1-a'] }));
    writeFileSync(join(dir, 'czeka-000000000000001-0000000998-abc.json'), '{}');   // martwy bilet przed nami
    const sieroty = [];
    const a = proces(dir, 501, 1, { sieroty: (p) => sieroty.push(...p) });
    const m = await a.zajmij();
    assert.deepEqual(sieroty, ['C:/x/webgpu-cdp-1-a']);
    assert.deepEqual(pliki(dir, /\.json$/).length, 1);
    m.zwolnij();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('wpis żywego numeru bez pulsu dłużej niż MARTWY_MS = martwy (numer procesu użyty ponownie)', async () => {
  const dir = katalog();
  try {
    zywe.add(601);
    const p = join(dir, 'trzyma-601-abc.json');
    writeFileSync(p, '{}');
    const stary = new Date(Date.now() - MARTWY_MS - 60_000);
    utimesSync(p, stary, stary);
    const a = proces(dir, 602, 1);
    const m = await a.zajmij();
    assert.equal(a.trzyma, true);
    m.zwolnij();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('porzucony zamek (proces padł w przeglądzie) nie blokuje kolejki', async () => {
  const dir = katalog();
  try {
    const z = join(dir, 'zamek');
    writeFileSync(z, '');
    const stary = new Date(Date.now() - 120_000);
    utimesSync(z, stary, stary);
    const a = proces(dir, 701, 1);
    const m = await a.zajmij();
    assert.equal(a.trzyma, true);
    m.zwolnij();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('limit 0 = bez kolejki (żadnych plików)', async () => {
  const dir = katalog();
  try {
    const a = proces(dir, 801, 0);
    const m = await a.zajmij();
    m.zwolnij();
    assert.equal(readdirSync(dir).length, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('zwolnijSync (wyjście procesu) usuwa także bilet czekającego', async () => {
  const dir = katalog();
  try {
    const a = proces(dir, 901, 1), b = proces(dir, 902, 1);
    const ma = await a.zajmij();
    b.zajmij();
    await czekajNa(() => pliki(dir, /^czeka-/).length === 1);
    b.zwolnijSync();
    assert.equal(pliki(dir, /^czeka-/).length, 0);
    ma.zwolnij();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('prawdziwe procesy: przy limicie 2 trzeci czeka; ubity twardo zwalnia miejsce', async () => {
  const dir = katalog();
  const url = pathToFileURL(join(process.cwd(), 'dema', 'kolejka-chrome.js')).href;
  // dziecko: bierze miejsce, pisze „mam”, oddaje po wierszu „puść” na wejściu
  const kod = `
    import { KolejkaChrome } from ${JSON.stringify(url)};
    const k = new KolejkaChrome({ dir: ${JSON.stringify(dir)}, max: 2, krokMs: 20, log: () => {} });
    const m = await k.zajmij();
    process.stdout.write('mam\\n');
    process.stdin.on('data', (d) => { if (String(d).includes('puść')) { m.zwolnij(); process.exit(0); } });
  `;
  const dzieci = [];
  const start = () => {
    const ch = spawn(process.execPath, ['--input-type=module', '-e', kod], { stdio: ['pipe', 'pipe', 'inherit'] });
    const d = { ch, mam: false, koniec: false };
    ch.stdout.on('data', (b) => { if (String(b).includes('mam')) d.mam = true; });
    ch.on('exit', () => { d.koniec = true; });
    dzieci.push(d);
    return d;
  };
  try {
    const d1 = start(), d2 = start();
    await czekajNa(() => d1.mam && d2.mam, 30);
    const d3 = start();
    await czekajNa(() => pliki(dir, /^czeka-/).length === 1, 30);
    assert.equal(d3.mam, false);
    d1.ch.stdin.write('puść\n');
    await czekajNa(() => d3.mam, 30);
    await czekajNa(() => d1.koniec, 30);
    const d4 = start();
    await czekajNa(() => pliki(dir, /^czeka-/).length === 1, 30);
    assert.equal(d4.mam, false);
    d2.ch.kill('SIGKILL');                        // twarde ubicie: bez sprzątania, plik zostaje
    await czekajNa(() => d4.mam, 30);
    assert.equal(pliki(dir, /^trzyma-/).length, 2);
  } finally {
    for (const d of dzieci) if (!d.koniec) d.ch.kill('SIGKILL');
    await czekajNa(() => dzieci.every((d) => d.koniec), 30).catch(() => {});
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
