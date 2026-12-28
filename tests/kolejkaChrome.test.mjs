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
import { KolejkaChrome, StraznikBezczynnosci, limitChrome, limitCiszyMs, progDrugiegoGB, pidZyje, MARTWY_MS, LIMIT_DOMYSLNY, DRUGIE_GB, REZERWA_GB } from '../dema/kolejka-chrome.js';
import { Cdp, potrzebaGB, rodzajPrzebiegu, RAM_GRA_GB, RAM_DEMO_GB } from '../dema/rdzen-cdp.js';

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

test('limit z HULLFALL_CHROME_MAX: domyślnie 1, 0 = bez kolejki, śmieci → domyślny', () => {
  assert.equal(LIMIT_DOMYSLNY, 1);
  assert.equal(limitChrome({}), 1);
  assert.equal(limitChrome({ HULLFALL_CHROME_MAX: '' }), 1);
  assert.equal(limitChrome({ HULLFALL_CHROME_MAX: '3' }), 3);
  assert.equal(limitChrome({ HULLFALL_CHROME_MAX: '0' }), 0);
  assert.equal(limitChrome({ HULLFALL_CHROME_MAX: 'dwa' }), 1);
  assert.equal(limitChrome({ HULLFALL_CHROME_MAX: '-1' }), 1);
});

test('limit bezczynności z HULLFALL_CHROME_CISZA: domyślnie 60 s, 0 = bez strażnika', () => {
  assert.equal(limitCiszyMs({}), 60_000);
  assert.equal(limitCiszyMs({ HULLFALL_CHROME_CISZA: '' }), 60_000);
  assert.equal(limitCiszyMs({ HULLFALL_CHROME_CISZA: 'x' }), 60_000);
  assert.equal(limitCiszyMs({ HULLFALL_CHROME_CISZA: '15' }), 15_000);
  assert.equal(limitCiszyMs({ HULLFALL_CHROME_CISZA: '0' }), 0);
});

test('strażnik bezczynności: zamyka po limicie i tylko wtedy, gdy ktoś czeka; polecenie liczy od nowa', () => {
  const stan = { wToku: false, licznik: 3 };
  let czeka = false, zamkniete = 0;
  const s = new StraznikBezczynnosci({ stan: () => stan, ktosCzeka: () => czeka, zamknij: () => { zamkniete++; }, limitMs: 60_000, krokMs: 5000 });
  const tyki = (n) => { for (let i = 0; i < n; i++) s.tyk(); };
  tyki(40);
  assert.equal(zamkniete, 0, 'nikt nie czeka — Chrome zostaje');
  czeka = true; stan.licznik++;
  tyki(12);   // pierwszy krok widzi nowe polecenie, 11 bez pracy = 55 s
  assert.equal(zamkniete, 0);
  stan.licznik++;
  tyki(12);
  assert.equal(zamkniete, 0, 'polecenie w ostatniej chwili liczy od nowa');
  stan.wToku = true;
  tyki(100);
  assert.equal(zamkniete, 0, 'długie polecenie w toku to praca');
  stan.wToku = false;
  tyki(11);
  assert.equal(zamkniete, 0);
  assert.equal(s.tyk(), true);
  assert.equal(zamkniete, 1);
});

test('ktosCzeka: widzi cudzy żywy bilet, nie widzi swojego, martwego ani samego trzymającego', async () => {
  const dir = katalog();
  try {
    const a = proces(dir, 801, 1), b = proces(dir, 802, 1);
    const ma = await a.zajmij();
    assert.equal(a.ktosCzeka(), false);
    let mb = null;
    b.zajmij().then((m) => { mb = m; });
    await czekajNa(() => pliki(dir, /^czeka-/).length === 1);
    assert.equal(a.ktosCzeka(), true);
    assert.equal(b.ktosCzeka(), false, 'własny bilet się nie liczy');
    zywe.delete(802);
    assert.equal(a.ktosCzeka(), false, 'martwy proces nie czeka');
    zywe.add(802);
    ma.zwolnij();
    await czekajNa(() => mb !== null);
    mb.zwolnij();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

/** Czeka, aż „proces” na pewno kilka razy przejrzy kolejkę, i mówi, czy wszedł. */
async function wszedl(kolejka) {
  const p = kolejka.zajmij();
  await czekajNa(() => kolejka.trzyma || kolejka.przeglady >= 5);
  return { ma: kolejka.trzyma, p };
}
/** Kolejka licząca przeglądy; `minelo` przesuwa jej zegar (wiek miejsca trzymanego przez inne demo). */
const licznik = (dir, pid, o) => {
  const k = proces(dir, pid, 1, o), p = k._przeglad;
  k.przeglady = 0;
  k._przeglad = async (b) => { const r = await p.call(k, b); k.przeglady++; return r; };
  return k;
};
const DAWNO = () => Date.now() - 10 * 60_000;

test('drugie miejsce: demo wchodzi obok dema przy 10 GB, trzecie czeka', async () => {
  const dir = katalog();
  try {
    const a = licznik(dir, 901, { rodzaj: 'demo', wolnaGB: () => 12, teraz: DAWNO });
    const b = licznik(dir, 902, { rodzaj: 'demo', wolnaGB: () => DRUGIE_GB });
    const c = licznik(dir, 903, { rodzaj: 'demo', wolnaGB: () => 30 });
    const ma = await wszedl(a), mb = await wszedl(b), mc = await wszedl(c);
    assert.deepEqual([ma.ma, mb.ma, mc.ma], [true, true, false]);
    (await ma.p).zwolnij();
    (await mc.p).zwolnij();   // c wchodzi w miejsce a
    (await mb.p).zwolnij();
    assert.equal(pliki(dir, /./).length, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('drugie miejsce: za mało RAM albo próg 0 = czeka; obok świeżego dema trzeba zapasu na jego wczytanie', async () => {
  for (const [wolne, teraz, drugieGB, ma] of [
    [DRUGIE_GB - 0.1, DAWNO, undefined, false], [DRUGIE_GB, Date.now, undefined, false],
    [DRUGIE_GB + REZERWA_GB, Date.now, undefined, true], [30, DAWNO, 0, false]]) {
    const dir = katalog();
    try {
      const a = licznik(dir, 911, { rodzaj: 'demo', teraz }), b = licznik(dir, 912, { rodzaj: 'demo', wolnaGB: () => wolne, drugieGB });
      const wa = await wszedl(a), wb = await wszedl(b);
      assert.equal(wb.ma, ma, `wolne ${wolne}, próg ${drugieGB}`);
      (await wa.p).zwolnij(); (await wb.p).zwolnij();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
});

test('gra i pomiar zawsze same: nie wchodzą obok dema, demo nie wchodzi obok nich ani obok wpisu bez rodzaju', async () => {
  for (const [r1, r2] of [['demo', 'sam'], ['sam', 'demo'], ['sam', 'sam']]) {
    const dir = katalog();
    try {
      const a = licznik(dir, 921, { rodzaj: r1, teraz: DAWNO }), b = licznik(dir, 922, { rodzaj: r2, wolnaGB: () => 30 });
      const wa = await wszedl(a), wb = await wszedl(b);
      assert.equal(wb.ma, false, `${r2} obok ${r1}`);
      (await wa.p).zwolnij(); (await wb.p).zwolnij();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  const dir = katalog();
  try {
    zywe.add(931);
    writeFileSync(join(dir, 'trzyma-931-stary.json'), JSON.stringify({ pid: 931, opis: 'stary kod', od: new Date(DAWNO()).toISOString(), profile: [] }));
    const b = licznik(dir, 932, { rodzaj: 'demo', wolnaGB: () => 30 }), wb = await wszedl(b);
    assert.equal(wb.ma, false);
    zywe.delete(931);
    (await wb.p).zwolnij();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('demo nie wyprzedza czekającej gry', async () => {
  const dir = katalog();
  try {
    const a = licznik(dir, 941, { rodzaj: 'demo', teraz: DAWNO }), gra = licznik(dir, 942, { rodzaj: 'sam' }), c = licznik(dir, 943, { rodzaj: 'demo', wolnaGB: () => 30, teraz: () => Date.now() + 1000 });
    const wa = await wszedl(a), wg = await wszedl(gra), wc = await wszedl(c);
    assert.deepEqual([wg.ma, wc.ma], [false, false]);
    (await wa.p).zwolnij();
    const mg = await wg.p;
    const przed = c.przeglady;
    await czekajNa(() => c.przeglady >= przed + 5);
    assert.equal(c.trzyma, false, 'demo czeka, póki gra trwa');
    mg.zwolnij();
    (await wc.p).zwolnij();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('progDrugiegoGB: domyślnie 10, 0 = wyłączone', () => {
  assert.equal(progDrugiegoGB({}), 10);
  assert.equal(progDrugiegoGB({ HULLFALL_CHROME_DRUGIE_GB: '' }), 10);
  assert.equal(progDrugiegoGB({ HULLFALL_CHROME_DRUGIE_GB: 'x' }), 10);
  assert.equal(progDrugiegoGB({ HULLFALL_CHROME_DRUGIE_GB: '0' }), 0);
  assert.equal(progDrugiegoGB({ HULLFALL_CHROME_DRUGIE_GB: '12' }), 12);
});

test('rodzajPrzebiegu: demo tylko bez gry i bez pomiaru w kodzie, argumentach i plikach z argumentów', () => {
  const dir = katalog();
  try {
    const plik = (n, t) => { const p = join(dir, n); writeFileSync(p, t); return p; };
    const D = "// dawny pomiar opisany w komentarzu\nurl = base + '/dema/ladowanie-cytadeli.html'";
    const demo = plik('zrzuty.mjs', D), czysty = plik('plan-a.mjs', 'export default async () => {}'), mierzy = plik('plan-b.mjs', 'const w = { p95: 3 }');
    assert.equal(rodzajPrzebiegu([demo, '--przebieg', 'p4'], {}), 'demo');
    assert.equal(rodzajPrzebiegu([demo, czysty], {}), 'demo');
    assert.equal(rodzajPrzebiegu([demo, mierzy], {}), 'sam');
    assert.equal(rodzajPrzebiegu([demo, '--pomiar'], {}), 'sam');
    assert.equal(rodzajPrzebiegu([plik('a.mjs', D + '\nCore3D.gpuFrameMs')], {}), 'sam');
    assert.equal(rodzajPrzebiegu([plik('b.mjs', D + "\n'/gra.html'")], {}), 'sam');
    assert.equal(rodzajPrzebiegu([plik('c-gra.mjs', D)], {}), 'sam');
    assert.equal(rodzajPrzebiegu([plik('d.mjs', 'bez adresu')], {}), 'sam');
    assert.equal(rodzajPrzebiegu([join(dir, 'brak.mjs')], {}), 'sam');
    assert.equal(rodzajPrzebiegu([], {}), 'sam');
    assert.equal(rodzajPrzebiegu([demo], { HULLFALL_CHROME_RODZAJ: 'sam' }), 'sam');
    assert.equal(rodzajPrzebiegu([mierzy], { HULLFALL_CHROME_RODZAJ: 'demo' }), 'demo');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Cdp po zerwaniu: polecenia w toku i nowe kończą się błędem z powodem, nie wiszą', async () => {
  const wyslane = [];
  const cdp = new Cdp({ addEventListener() {}, send: (t) => wyslane.push(t) });
  const wToku = cdp.send('Runtime.evaluate');
  cdp.zerwij('Chrome zamknięte: próba');
  await assert.rejects(wToku, /Chrome zamknięte: próba/);
  await assert.rejects(cdp.send('Page.captureScreenshot'), /Chrome zamknięte: próba/);
  assert.equal(wyslane.length, 1);
  assert.equal(cdp.pending.size, 0);
});

test('potrzebaGB: mniej tylko dla skryptu strony dema; gra i niepewne — jak gra', () => {
  const dir = katalog();
  try {
    const plik = (n, t) => { const p = join(dir, n); writeFileSync(p, t); return p; };
    assert.equal(potrzebaGB(plik('a-demo.mjs', "url = base + '/dema/ladowanie-cytadeli.html'"), {}), RAM_DEMO_GB);
    assert.equal(potrzebaGB(plik('sesja.mjs', "waitFor(cdp, 'window.__cytadela?.ready || window.__budowa?.ready')"), {}), RAM_DEMO_GB);
    assert.equal(potrzebaGB(plik('sesja2.mjs', "window.__cytadela?.ready || window.__gra?.gotowa"), {}), RAM_GRA_GB);
    assert.equal(potrzebaGB(plik('b.mjs', "import '../../dema/rdzen-cdp.js'; url = base + '/gra.html'"), {}), RAM_GRA_GB);
    assert.equal(potrzebaGB(plik('c.mjs', "'/dema/x.html'; '/gra.html'"), {}), RAM_GRA_GB);
    assert.equal(potrzebaGB(plik('d-gra.mjs', "'/dema/x.html'"), {}), RAM_GRA_GB);
    assert.equal(potrzebaGB(plik('e.mjs', "import '../../dema/rdzen-cdp.js'"), {}), RAM_GRA_GB);
    assert.equal(potrzebaGB(join(dir, 'brak.mjs'), {}), RAM_GRA_GB);
    assert.equal(potrzebaGB(plik('f.mjs', "'/gra.html'"), { HULLFALL_CHROME_RAM: '3' }), 3);
  } finally { rmSync(dir, { recursive: true, force: true }); }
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
