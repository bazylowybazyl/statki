// Dworzec miejski (src/game/dworzec21/kolejka21.js): miejsce na planie, płaski kawałek miasta, trasa kolejki nad prawdziwą aleją i działki,
// które mu ustępują. Reguła `dworzec-ringu`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { planOrbity21, montazOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { rozwiniecie21, zgiecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { ustawPrzerwe21, wPrzerwie21 } from '../src/game/tor21/przerwa21.js';
import { PRZYSTANEK_MIASTA as M, dworce21, punktDworca21 } from '../src/game/dworzec21/miejsca21.js';
import { JAZDA, fazaToru, odjazdy21 } from '../src/game/dworzec21/jazda21.js';
import { KOLEJKA, OS_ALEI, TORY_KOLEJKI, drogaKolejki, dzialkiDworca, osAlei, punktKolejki, skladyKolejki } from '../src/game/dworzec21/kolejka21.js';
import { wczytajDzielnice21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
globalThis.self ??= globalThis; globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }, orbity = [5675000, 6371000].map((R) => planOrbity21({ x: 0, y: 0, R }, { x: 5.9e7, y: 2.4e7 }, HALA).orbita), dane = await wczytajDzielnice21(), L = 36864, blisko = (s) => { const x = s - M.s; return x - L * Math.round(x / L); };

test('miejsce: na obu planetach płaskie miasto, także z przerwą na tor szybkiego ruchu', () => {
  for (const o of orbity) for (const zTorem of [false, true]) {
    const q = { ...o }; if (zTorem) ustawPrzerwe21(q); const u = rozwiniecie21(q), D = dworce21(q).filter((d) => d.rodzaj === 'miejski'); assert.equal(D.length, 2);
    for (const d of D) { for (const x of [-1300, 0, 1300]) assert.ok(zgiecie21(u, d.s + x) < .01, `${d.id}: taras zgięty ${zgiecie21(u, d.s + x)}`); assert.ok(!wPrzerwie21(q, d.s, 1500)); const B = d.id === 'TN-M1' ? 148 : 994.5; assert.ok(Math.abs(d.s / q.krok - B) < 60, `${d.id} przy przęśle ${d.s / q.krok | 0}`); }
    assert.notEqual(D[0].okres, D[1].okres);
  }
});

test('plan: przystanek i oś alei zgadzają się z danymi miasta', () => {
  assert.ok(dane.kolej.perony.some((p) => Math.abs(blisko(dane.domy[p.i])) < 1 && Math.abs(dane.domy[p.i + 1] - M.t) < .1 && Math.abs(dane.domy[p.i + 6] - M.h) < .1));
  let n = 0; const r = dane.drogi; for (const c of dane.ciagi) for (const j of c.odcinki) if (r[j + 9] === 6) { const x = blisko(r[j]), g = r[j + 1] - M.t; if (Math.abs(x) < 1450) { n++; assert.ok(Math.abs(osAlei(x) - g) < .2, `x ${x}: aleja ${g}, trasa ${osAlei(x)}`); } } assert.ok(n > 25 && OS_ALEI.length > 25);
  // wiadukt trzyma się osi alei: oba tory po równo z jej obu stron
  for (const T of TORY_KOLEJKI) for (const [x, g] of T.P) if (Math.abs(x) > 480 && Math.abs(x) < 1270) assert.ok(Math.abs(Math.abs(g - osAlei(x)) - 2.7) < 1.1, `tor w x ${x} odsunięty o ${g - osAlei(x)}`);
});

test('kolejka: staje w hali, jedzie prawą stroną, znika w portalu, a odstęp składów jest bezpieczny', () => {
  const w = {}; for (const [nr, T] of TORY_KOLEJKI.entries()) { punktKolejki(T, T.stop, w); assert.ok(Math.abs(w.x) < .5 && Math.abs(w.z) < .01 && Math.abs(w.g + 47) < 3.2, JSON.stringify(w)); assert.equal(Math.sign(w.kx), nr ? -1 : 1); assert.ok(T.P[0][2] < KOLEJKA.znika && T.P.at(-1)[2] < KOLEJKA.znika); }
  assert.ok(TORY_KOLEJKI[0].P[140][1] < TORY_KOLEJKI[1].P[140][1]);
  for (let c = 0; c < 400; c += 3.7) { const l = [[], []]; skladyKolejki(c, (nr, T, k, d) => l[nr].push(d)); for (const q of l) { assert.ok(q.length >= 1 && q.length <= 3); q.sort((a, b) => a - b); for (let i = 1; i < q.length; i++) assert.ok(q[i] - q[i - 1] > 400); } }
  for (let t = -120; t < 160; t += .5) assert.ok(drogaKolejki(t + .5) - drogaKolejki(t) <= KOLEJKA.v * .5 + 1e-6 && drogaKolejki(t + .5) >= drogaKolejki(t));
  const d = dworce21(orbity[0]).find((q) => q.id === 'TN-M1'), lista = odjazdy21(d, 500, 4); assert.equal(lista.length, 4); for (const o of lista) { const f = (o.czas - JAZDA.postoj - fazaToru(o.peron - 1)) / JAZDA.odstep; assert.ok(Math.abs(f - Math.round(f)) < 1e-6 && d.cele.flat().includes(o.cel)); }
});

test('działki: ustępuje stary przystanek, estakada w hali i domy na placu, a sąsiednie kwartały zostają', () => {
  const w = dzialkiDworca(dane), plik = new URL('../src/game/dworzec21/dzialki21.json', import.meta.url), zapis = JSON.parse(readFileSync(plik, 'utf8')); if (process.env.HULLFALL_ZAPISZ === '1') writeFileSync(plik, JSON.stringify({ ...zapis, dzialki: w }) + '\n'); else assert.deepEqual(zapis.dzialki, w, 'plan miasta się zmienił: HULLFALL_ZAPISZ=1 node --test tests/dworzec21Miejski.test.mjs');
  const domy = w.filter((i) => i < dane.n), tory = w.filter((i) => i >= dane.n); console.log(`# domów ${domy.length}, odcinków estakady ${tory.length}`);
  assert.ok(domy.some((i) => dane.domy[i * 8 + 3] === -2)); assert.equal(tory.length, 7); assert.ok(domy.length > 10 && domy.length < 60, 'domów ' + domy.length); assert.equal(new Set(w).size, w.length);
  const m = montazOrbity21(orbity[0]); m.zarejestrujDzielnice(dane.n + dane.drogi.length / 12); for (const i of w) { const id = m.dzialka(6, i); m.ustaw(id, false); assert.equal(m.obecny(id), false); assert.equal(m.obecny(m.dzialka(5, i)), true); }
  const d = dworce21(orbity[0]).find((q) => q.id === 'TN-M1'); for (const n of ['wejscie', 'peron:1', 'peron:2', 'peron:3', 'hala', 'zegar']) { const p = punktDworca21(d, n); assert.ok(p && Math.abs(p.s - d.s) < 300 && Math.abs(p.bok - d.bok) < 120, n); }
});
