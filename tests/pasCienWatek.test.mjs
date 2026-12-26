// Cień pól pasa i lista ich szczytów z osobnego wątku (nowa gra, 2026-12-22): ekran ładowania na niego nie czeka, wątek
// pisze kolumny prosto w sektorach strony i daje te same bity co liczenie naraz. Wyrwa w trakcie liczenia nie zostawia
// kolumny z dawną gęstością, a po awarii wątku resztę liczy klatka. Wątek jest prawdziwy (`worker_threads`), siatka rzadka.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zbudujUklad, ZIARNO_STARTU } from '../src/gra/mapaUkladu.js';
import { BeltWorld } from '../src/game/beltWorld.js';
import { AsteroidBeltField, BELT_FIELD_CONFIG } from '../src/game/asteroidBeltField.js';
import { FieldSunOcclusion } from '../src/game/asteroidFieldLight.js';
import { modulNapedu } from '../src/gra/naped/modul.js';
import { pasFizyki, polePasa, punktPasa } from '../src/gra/naped/kule.js';
import { utworzUklad } from '../src/gra/uklad.js';
import { workerPrzegladarki } from './helpers/workerPrzegladarki.mjs';

const RZADKA = { dTheta: 1 / 40, sectorColumns: 8 };
const uklad = zbudujUklad(ZIARNO_STARTU);
const WATEK = new URL('../src/game/asteroidFieldLightWorker.js', import.meta.url);

/** Świat pasa z podstawionym wątkiem; `odbior(e, dalej, bw)` — wtrącenie przed obsługą wiadomości wątku. */
function swiat({ odbior = null, ...opcje } = {}) {
  const wyslane = [];
  const bw = new BeltWorld({
    planets: uklad.planets, sun: uklad.SUN, auToWorld: uklad.auInWorldUnits, lightConfig: RZADKA, createBuilder: () => ({}),
    createShadowWorker: () => {
      const w = workerPrzegladarki(WATEK), wyslij = w.postMessage;
      w.postMessage = (d) => { wyslane.push(d); wyslij(d); };
      return w;
    }, ...opcje
  });
  bw.cienWTle();
  if (odbior) { const w = bw._watekCienia, dalej = w.onmessage; w.onmessage = (e) => odbior(e, dalej, bw, w); }
  return { bw, wyslane };
}
/** Świat pasa z wątkiem-atrapą: nic się nie liczy, wiadomości wątku podaje test. */
function swiatZAtrapa() {
  const w = { wyslane: [], zamkniety: 0, postMessage: (d) => w.wyslane.push(d), terminate: () => { w.zamkniety++; } };
  return { w, bw: swiat({ createShadowWorker: () => w }).bw };
}
/** Klatki gry aż do końca liczenia (limit awaryjny). */
async function doKonca(bw, gx = NaN, gy = NaN) {
  for (const t0 = Date.now(); !bw.dokonczCien(50, gx, gy);) {
    if (Date.now() - t0 > 60000) throw new Error('cień nie kończy się w 60 s');
    await new Promise((ok) => setTimeout(ok, 2));
  }
}
const naraz = async (bw) => new FieldSunOcclusion(bw.field, RZADKA).precomputeAll();
const kolumna = (occ, c) => { const n = occ.config.sectorColumns, od = (c % n) * occ.rows; return occ._sectors.get(Math.floor(c / n)).data.subarray(od, od + occ.rows); };

test('wątek: te same bity co liczenie naraz; obraz ma sektory od razu, strona nie liczy ani próbki', async () => {
  const { bw } = swiat();
  const obraz = new FieldSunOcclusion(bw.createFieldReplica(), RZADKA);
  bw.onOcclusion((sektory) => obraz.adoptSectors(sektory));
  assert.equal(obraz.precomputed, true, 'obraz nie czeka na koniec liczenia');
  await doKonca(bw);
  const wzor = await naraz(bw);
  for (const [i, s] of wzor._sectors) assert.deepEqual(obraz._sectors.get(i).data, s.data, `sektor ${i}`);
  assert.equal(bw.occlusion.wersjaSwiatla, bw.occlusion.columns, 'każda kolumna zgłoszona obrazowi raz');
  const { samples, deferredSamples } = bw.occlusion.stats;
  assert.deepEqual([samples, deferredSamples, bw._watekCienia], [0, 0, null], 'po wszystkim wątek zamknięty');
});

/** Najgęstszy punkt pasa głównego na okręgu 38,6 AU. */
function rdzenPola() {
  const { field, au } = new BeltWorld({ planets: uklad.planets, sun: uklad.SUN, auToWorld: uklad.auInWorldUnits, createBuilder: () => ({}) });
  let p = null;
  for (let i = 0; i < 3600; i++) {
    const a = i / 3600 * 2 * Math.PI, x = uklad.SUN.x + Math.cos(a) * 38.6 * au, y = uklad.SUN.y + Math.sin(a) * 38.6 * au;
    const c = field.sampleMacro(x, y).cluster;
    if (!p || c > p.c) p = { x, y, c };
  }
  return p;
}
const wyrwa = (p) => [{ id: 'w', x: p.x, y: p.y, r: 9000, depth: 1 }];

for (const [nazwa, przed] of [['kolumny w drodze do strony', 1], ['kolumny już przyjęte', 2]]) {
  test(`wyrwa w trakcie liczenia (${nazwa}): cień jak liczony od zera z wyrwą`, async () => {
    // gracz stoi w wyrwie, więc jej kolumny idą w pierwszej wiadomości wątku; wyrwa pada tuż przed obsługą wiadomości `przed`
    const p = rdzenPola();
    let nr = 0, przyjete = [];
    const { bw, wyslane } = swiat({ odbior: (e, dalej, b) => {
      if (++nr === przed) { przyjete = [...b.occlusion._kolejnosc.slice(0, b.occlusion.wersjaSwiatla)]; b.setHoles(wyrwa(p)); }
      dalej(e);
    } });
    await doKonca(bw, p.x, p.y);
    assert.ok(wyslane.some((d) => d.kolumny?.length), 'strona odesłała kolumny z dawną gęstością');
    const wzor = await naraz(bw), occ = bw.occlusion;
    assert.equal(przyjete.includes(occ._kolumnaPunktu(p.x, p.y)), przed === 2);
    for (let c = 0; c < occ.columns; c++) {
      const a = kolumna(occ, c), b = kolumna(wzor, c);
      // przyjęte przed wyrwą przelicza strona (`recomputeRect`, tolerancja zbieżności), resztę wątek od zera
      if (przyjete.includes(c)) assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 2e-3), `kolumna ${c}`); else assert.deepEqual(a, b, `kolumna ${c}`);
    }
  });
}

test('wyrwa w połowie kolumny liczonej przez klatkę: kolumna zaczyna od nowa', async () => {
  const p = rdzenPola(), { bw } = swiat({ createShadowWorker: () => null }), occ = bw.occlusion, k = occ._kolumnaPunktu(p.x, p.y);
  bw.dokonczCien(0, p.x, p.y);
  assert.ok(occ.wersjaSwiatla === 0 && kolumna(occ, k).some((v) => v < 0.9), 'kolumna gracza policzona już za wyrwę');
  bw.setHoles(wyrwa(p));
  await doKonca(bw, p.x, p.y);
  const wzor = await naraz(bw);
  for (const [i, s] of wzor._sectors) assert.deepEqual(occ._sectors.get(i).data, s.data, `sektor ${i}`);
});

test('wyrwa w połowie kolumny liczonej przez wątek: kolumna zaczyna od nowa', async (t) => {
  // moduł wątku na miejscu, porcje woła test: zegar daje jeden kawałek na porcję, więc wyrwa pada dokładnie w środku kolumny
  let czas = 0;
  const { MessageChannel } = globalThis, port1 = {}, gotowe = [], p = rdzenPola();
  t.mock.method(performance, 'now', () => (czas += 1000));
  globalThis.self = { postMessage: (d) => gotowe.push(d) };
  globalThis.MessageChannel = function () { return { port1, port2: { postMessage() {} } }; };
  t.after(() => { delete globalThis.self; globalThis.MessageChannel = MessageChannel; });
  await import('../src/game/asteroidFieldLightWorker.js');
  const { bw } = swiat({ createShadowWorker: () => null }), occ = bw.occlusion, k = occ._kolumnaPunktu(p.x, p.y);
  const strona = (data) => globalThis.self.onmessage({ data });
  strona({ start: { fieldArgs: bw.fieldArgs, lightConfig: RZADKA, sektory: occ.exportSectors() }, gracz: [p.x, p.y] });
  port1.onmessage();
  assert.ok(!gotowe.length && kolumna(occ, k).some((v) => v < 0.9), 'kolumna gracza policzona już za wyrwę');
  bw.setHoles(wyrwa(p));
  strona({ wyrwy: wyrwa(p), wersja: bw.field.holeVersion });
  while (!gotowe.length) port1.onmessage();
  assert.deepEqual([gotowe[0].wersja, ...gotowe[0].kolumny], [bw.field.holeVersion, k]);
  assert.deepEqual(kolumna(occ, k), kolumna(await naraz(bw), k));
});

test('awaria wątku: resztę kolumn liczy klatka, wynik ten sam', async (t) => {
  const blad = t.mock.method(console, 'error', () => {});
  let nr = 0;
  const { bw } = swiat({ odbior: (e, dalej, b, w) => { if (++nr === 1) dalej(e); else if (nr === 2) w.onerror(new Error('próba')); } });
  while (bw._watekCienia) await new Promise((ok) => setTimeout(ok, 2));
  assert.equal(blad.mock.callCount(), 1, 'awaria widoczna w konsoli');
  assert.ok(bw.occlusion.deferredPending && bw.occlusion.wersjaSwiatla > 0, 'część kolumn z wątku');
  await doKonca(bw);
  assert.ok(bw.occlusion.stats.deferredSamples > 0);
  const wzor = await naraz(bw);
  for (const [i, s] of wzor._sectors) assert.deepEqual(bw.occlusion._sectors.get(i).data, s.data, `sektor ${i}`);
});

test('miejsce gracza idzie do wątku tylko po zmianie kolumny, a jego kolumna liczy się pierwsza', async () => {
  const { bw, w } = swiatZAtrapa(), S = uklad.SUN, r = 38.6 * bw.au;
  for (const [x, y] of [[S.x + r, S.y + 9], [S.x + r, S.y + 9], [S.x + r, S.y + 10], [NaN, NaN], [S.x - 9, S.y + r]]) assert.equal(bw.dokonczCien(1, x, y), false);
  assert.deepEqual(w.wyslane.slice(1), [{ gracz: [S.x + r, S.y + 9] }, { gracz: [S.x - 9, S.y + r] }]);
  assert.equal(bw.occlusion.stats.deferredSamples, 0, 'strona nie liczy, gdy pracuje wątek');

  const { bw: b } = swiat();
  await doKonca(b, S.x - 9, S.y + r);
  assert.equal(b.occlusion._kolejnosc[0], b.occlusion._kolumnaPunktu(S.x - 9, S.y + r));
});

test('układ bez pól: nie ma czego liczyć — bez wątku, wszędzie pełne słońce', () => {
  const bw = new BeltWorld({ planets: [], sun: { x: 0, y: 0 }, auToWorld: 42253.52, beltDefs: [], createBuilder: () => ({}), createShadowWorker: () => assert.fail('wątek niepotrzebny') });
  bw.cienWTle();
  assert.equal(bw.dokonczCien(1, 1e6, 0), true);
  assert.equal(bw.sunT(1e6, 0), 1);
});

test('lista szczytów pól: liczy ją wątek, a strona i obraz dostają te same bity bez wspinania się po szumie', async () => {
  // własne skale pola i rodzin, jak w domyślnym układzie gry — wątek ma je wziąć ze świata pasa
  const { bw } = swiat({ fieldConfig: { clusterScale: BELT_FIELD_CONFIG.clusterScale / 2 }, familyConfig: { peakScanStep: 30000 } });
  const pola = [bw.field, bw.createFieldReplica()];
  for (const f of pola) f._climbPeak = () => assert.fail('szczyty liczone na stronie');
  bw.familyPeaks();
  await doKonca(bw);
  const wzor = new AsteroidBeltField(bw.fieldArgs).familyPeaks();
  assert.ok(wzor.length > 100);
  for (const f of pola) assert.deepEqual(f._famPeaks, wzor);
});

test('wątek zamyka się dopiero z kompletem: cień i lista, w dowolnej kolejności', () => {
  for (const kolejnosc of [[0, 1], [1, 0]]) {
    const { bw, w } = swiatZAtrapa();
    bw.familyPeaks();
    const wiadomosci = [{ szczyty: new Float64Array(2) }, { wersja: bw.field.holeVersion, kolumny: Array.from({ length: bw.occlusion.columns }, (_, c) => c) }];
    const zamkniecia = kolejnosc.map((i) => { w.onmessage({ data: wiadomosci[i] }); return w.zamkniety; });
    assert.deepEqual(zamkniecia, [0, 1], `kolejność ${kolejnosc}`);
  }
});

test('awaria wątku: brakującą listę szczytów liczy od razu strona, gotowej nie liczy drugi raz', (t) => {
  t.mock.method(console, 'error', () => {});
  const { bw, w } = swiatZAtrapa(), obraz = bw.createFieldReplica(), wzor = new AsteroidBeltField(bw.fieldArgs);
  bw.familyPeaks();
  w.onerror(new Error('próba'));
  for (const f of [bw.field, obraz]) assert.deepEqual(f._famPeaks, wzor.familyPeaks());

  const { bw: b, w: v } = swiatZAtrapa();
  b.familyPeaks();
  v.onmessage({ data: { szczyty: wzor.familyPeakPositions() } });
  b.field.familyPeakPositions = () => assert.fail('lista już jest');
  v.onerror(new Error('próba'));
});

test('cel podróży „Pas asteroid”: bez listy środek szerokości pasa, z listą najbliższe gęste pole; klatka jej nie liczy', () => {
  const { bw, w } = swiatZAtrapa(), u = utworzUklad(uklad.SUN.x, -uklad.SUN.y), pas = pasFizyki(uklad, u), pos = { x: 5e5, y: 1e5, z: 0 };
  const naped = Object.assign(Object.create(modulNapedu), { pas, ctx: { u, sw: { beltWorld: bw }, fiz: { gracz: { model: { bodies: [{ pos }] } } } } });
  const cel = () => { const { x, y, z } = naped._celRdzenia({ id: 'pas', nazwa: 'Pas asteroid' }); return { x, y, z }; };
  bw.familyPeaks();
  bw.field._climbPeak = () => assert.fail('szczyty liczone w klatce');
  const srodek = punktPasa(pas, pos.x, pos.y), wzor = new AsteroidBeltField(bw.fieldArgs);
  assert.deepEqual(cel(), srodek);
  w.onmessage({ data: { szczyty: wzor.familyPeakPositions() } });
  const pole = polePasa(pas, wzor.familyPeaks().filter((q) => wzor.densityAt(q.x, q.y) > 0), u, pos.x, pos.y);
  assert.notDeepEqual(pole, srodek);
  assert.deepEqual(cel(), pole);
});

test('start nowej gry nie czeka na cień pól i nie liczy listy szczytów na stronie', () => {
  const kod = readFileSync(new URL('../src/gra/swiat.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.match(kod, /beltWorld\.cienWTle\(\);[\s\S]*beltWorld\.familyPeaks\(\);/);
  assert.doesNotMatch(kod, /precompute|familyPeaks[\s\S]*cienWTle/);
});
