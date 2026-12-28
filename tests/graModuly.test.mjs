// Rejestr modułów nowej gry (`src/gra/moduly.js`, `hakiModulow.js`): kolejność haków, akcja kończy na pierwszym module,
// błąd modułu nie zatrzymuje gry, listy akcji modułów wchodzą do `AKCJE_GRY` bez kolizji klawiszy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startModulow, hakModulow, akcjaModulow, wskaznikModulow, linieHudModulow, hakiNarzedziModulow } from '../src/gra/hakiModulow.js';
import { AKCJE_GRY } from '../src/gra/akcje.js';
import { AKCJE_NAPEDU } from '../src/gra/naped/akcje.js';
import { AKCJE_WALKI } from '../src/gra/walka/akcje.js';
import { AKCJE_INTERFEJSU } from '../src/gra/interfejs/akcje.js';

test('haki modułów: kolejność listy, start po kolei, błąd modułu zgłoszony i pominięty', async () => {
  const slad = [], bledy = [];
  const ctx = { zglos: (t) => bledy.push(t) };
  const moduly = [
    { nazwa: 'a', async start() { await null; slad.push('a.start'); }, przedKrokiem(c, t) { slad.push(`a.przed:${t.n}`); t.n++; } },
    { nazwa: 'b', start() { throw new Error('bum'); }, przedKrokiem() { throw new Error('trzask'); } },
    { nazwa: 'c', start() { slad.push('c.start'); }, przedKrokiem(c, t) { slad.push(`c.przed:${t.n}`); } }
  ];
  await startModulow(moduly, ctx);
  const t = { n: 1 };
  hakModulow(moduly, 'przedKrokiem', ctx, t);
  hakModulow(moduly, 'poRenderze', ctx, t);     // nikt nie ma tego haka — nic się nie dzieje
  assert.deepEqual(slad, ['a.start', 'c.start', 'a.przed:1', 'c.przed:2']);
  assert.equal(bledy.length, 2);
  assert.match(bledy[0], /Moduł b: start/);
  assert.match(bledy[1], /Moduł b: przedKrokiem/);
});

test('akcja i wskaźnik: pierwszy moduł, który zwróci true, kończy; reszta nie jest pytana', () => {
  const slad = [];
  const moduly = [
    { nazwa: 'a', akcja: (id) => { slad.push(`a:${id}`); return id === 'x'; }, wskaznik: () => false },
    { nazwa: 'b', akcja: (id) => { slad.push(`b:${id}`); return true; }, wskaznik: (typ) => typ === 'down' },
    { nazwa: 'c', akcja: () => { slad.push('c'); return true; }, wskaznik: () => { slad.push('c.w'); return true; } }
  ];
  assert.equal(akcjaModulow(moduly, 'x', {}), true);
  assert.equal(akcjaModulow(moduly, 'y', {}), true);
  assert.deepEqual(slad, ['a:x', 'a:y', 'b:y']);
  assert.equal(akcjaModulow([{ nazwa: 'z' }], 'y', {}), false);
  assert.equal(wskaznikModulow(moduly, 'down', {}, {}), true);
  assert.deepEqual(slad, ['a:x', 'a:y', 'b:y'], 'c nie pytany o wskaźnik, gdy b go zużył');
  assert.equal(wskaznikModulow(moduly.slice(0, 2), 'move', {}, {}), false);
});

test('linia HUD i haki narzędzi modułów', () => {
  const moduly = [{ nazwa: 'a', liniaHud: () => 'warp 12%' }, { nazwa: 'b', liniaHud: () => '' }, { nazwa: 'c', liniaHud: () => 'cel: Mars', hak: () => ({ f: 1 }) }];
  assert.equal(linieHudModulow(moduly, {}), 'warp 12% · cel: Mars');
  const hak = {};
  hakiNarzedziModulow(moduly, hak, {});
  assert.deepEqual(hak, { c: { f: 1 } });
});

test('akcje modułów wchodzą do AKCJE_GRY; lista modułów i pliki modułów na miejscu', () => {
  for (const a of [...AKCJE_NAPEDU, ...AKCJE_WALKI, ...AKCJE_INTERFEJSU]) assert.ok(AKCJE_GRY.includes(a), a.id);
  const src = readFileSync(new URL('../src/gra/moduly.js', import.meta.url), 'utf8');
  assert.match(src, /MODULY_GRY = Object\.freeze\(\[modulPerf, modulPlanety, modulNapedu, modulWalki, modulDzwiekuOtoczenia, modulTarcz, modulWnetrznosci, modulSpadania, modulLudzi, modulBomb, modulMysliwcow, modulPylu, modulSlonca, modulSwiatla, modulSwiatel, modulSzkla, modulAi, modulStoczni, modulSzerokiegoRingu, modulToru, modulMiasta, modulDoku, modulDworca, modulRuchuRingu, modulKolizji, modulWiez, modulPierscieni, modulPropagandy, modulRozmycia, modulKadru, modulRezysera, modulMapy, modulWezwan, modulUzbrojenia, modulInterfejsu, modulOdczucia, modulPrzelacznikow\]\)/);
  const start = readFileSync(new URL('../src/gra/start.js', import.meta.url), 'utf8');
  for (const h of ['przedKrokiem', 'poKrokuFizyki', 'poKamerze', 'przedRenderem', 'poRenderze']) assert.ok(start.includes(`modulyHak('${h}'`), `start.js woła hak ${h}`);
  for (const f of ['modulyStart(ctx)', 'modulyAkcja(id, ctx)', "modulyWskaznik('down'", 'modulyLinieHud(ctx)', 'modulyHakiNarzedzi(hak, ctx)']) assert.ok(start.includes(f), f);
});
