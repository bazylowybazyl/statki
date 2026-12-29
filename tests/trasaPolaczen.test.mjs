// Kształt połączeń w terenie (`trasaPolaczen.js`): słupy i przewody, rura na podporach i pod ulicą, pas bez drzew.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strefaMiasta, utworzMiasto, wykonaj } from '../src/game/cityBuilder/miastoBudowy.js';
import { polSzerokosci } from '../src/game/cityBuilder/katalogBudowy.js';
import { TRASA_3D, brylyPolaczen, geometriaTrasy, przewodW, zajetoscTrasy } from '../src/game/cityBuilder/trasaPolaczen.js';

const linia = (rodzaj, p, id = 'p1') => ({ id, rodzaj, p }), plasko = { wys: () => 0 }, P = TRASA_3D.slup;
const ok = (m, p) => { const r = wykonaj(m, p); assert.ok(r.ok, `${p.typ}: ${r.blad}`); return r; };
function miasto() {
  const m = utworzMiasto({ ziarno: 417 }), w = m.stan.wezly.find((q) => q.wylot === 'E'), E = [w.x, w.y];
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 600, E[1]]], klasa: 'ulica' });
  return { m, E };
}
/** Najmniejszy prześwit przewodów nad gruntem. */
const przeswit = (G, wys) => Math.min(...G.przesla.map(({ a, b }) => { const A = G.slupy[a], B = G.slupy[b], l = B.s - A.s; let d = Infinity; for (let t = 0.02; t < 1; t += 0.02) d = Math.min(d, przewodW(A.z + A.h - 2, B.z + B.h - 2, l, t) - wys(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t)); return d; }));

test('słupy: odstęp 60–120 m, stoją na końcach i załamaniach', () => {
  const l = linia('linia', [[0, 0], [430, 0], [800, 300]]), G = geometriaTrasy(l, plasko);
  assert.equal(G.blad, null); assert.equal(G.przesla.length, G.slupy.length - 1);
  assert.deepEqual([G.slupy[0].x, G.slupy.at(-1).x, G.slupy.at(-1).y], [0, 800, 300]);
  assert.ok(G.slupy.some((s) => Math.abs(s.x - 430) < 0.01 && Math.abs(s.y) < 0.01), 'słup w załamaniu');
  for (const { a, b } of G.przesla) { const d = G.slupy[b].s - G.slupy[a].s; assert.ok(d >= P.od && d <= P.do + 1, `przęsło ${d}`); }
  assert.ok(przeswit(G, () => 0) >= P.przeswit);
});

test('rzeka: żaden słup nie stoi w wodzie, przewód przechodzi nad nią jednym przęsłem, a za szeroka woda odmawia', () => {
  const woda = (a, b) => (x) => (x < a ? a - x : x > b ? x - b : -Math.min(x - a, b - x)), G = geometriaTrasy(linia('linia', [[0, 0], [900, 0]]), { wys: () => 0, woda: woda(300, 520) });
  assert.equal(G.blad, null);
  for (const s of G.slupy) assert.ok(s.x <= 300 - P.odWody + 0.01 || s.x >= 520 + P.odWody - 0.01, `słup w ${s.x}`);
  assert.equal(G.przesla.filter(({ a, b }) => G.slupy[b].s - G.slupy[a].s > P.do + 1).length, 1);
  assert.ok(przeswit(G, () => 0) >= P.przeswit - 0.01); assert.ok(Math.max(...G.slupy.map((s) => s.h)) > P.wys, 'nad rzeką stoją wyższe słupy');
  const duza = geometriaTrasy(linia('linia', [[0, 0], [1200, 0]]), { wys: () => 0, woda: woda(300, 800) }); assert.equal(duza.blad, null, 'największe rzeki mają ok. 500 m'); assert.ok(przeswit(duza, () => 0) >= P.przeswit);
  assert.match(geometriaTrasy(linia('linia', [[0, 0], [1600, 0]]), { wys: () => 0, woda: woda(300, 1200) }).blad, /za szeroko/);
  assert.match(geometriaTrasy(linia('linia', [[0, 0], [400, 0], [400, 300]]), { wys: () => 0, woda: woda(300, 520) }).blad, /słup nie stanie w wodzie/);
});

test('wzgórze: przewód nie dotyka ziemi, rura też nie, a jej stok jest łagodny', () => {
  const wys = (x) => 38 * Math.exp(-(((x - 400) / 90) ** 2)) + 3 * Math.sin(x / 17), t = { wys };
  const G = geometriaTrasy(linia('linia', [[0, 0], [800, 0]]), t);
  assert.equal(G.blad, null); assert.ok(przeswit(G, wys) > 3, `prześwit ${przeswit(G, wys)}`);
  const R = geometriaTrasy({ ...linia('rury', [[0, 0], [800, 0]]), styk: [true, true] }, t);      // oba końce na innych rurach, więc nie schodzą w ziemię
  assert.equal(R.rury.length, 1);
  const r = R.rury[0]; for (const q of r) assert.ok(q[2] - TRASA_3D.rura.r > wys(q[0]) - 0.35, `rura w ziemi w ${q[0]}`);
  for (let i = 1; i < r.length; i++) assert.ok(Math.abs(r[i][2] - r[i - 1][2]) / (r[i][3] - r[i - 1][3]) < 0.75);
  for (const p of R.podpory) assert.ok(p.z1 > p.z0);
  for (let i = 1; i < R.podpory.length; i++) assert.ok(R.podpory[i].s - R.podpory[i - 1].s <= TRASA_3D.rura.podpora * 1.5);
});

test('rura nad wodą idzie wysoko nad lustrem', () => {
  const woda = (x) => (x > 200 && x < 420 ? -10 : 50), G = geometriaTrasy(linia('rury', [[0, 0], [700, 0]]), { wys: () => 0, woda });
  for (const q of G.rury[0]) if (q[0] > 215 && q[0] < 405) assert.ok(q[2] >= 3);
});

test('pod ulicą rura schodzi pod ziemię i wraca, a przewód nad nią wisi', () => {
  const { m, E } = miasto(), x = E[0] + 300, zajete = zajetoscTrasy(m.stan), p = [[x, E[1] - 200], [x, E[1] + 200]], pol = polSzerokosci('ulica');
  const R = geometriaTrasy(linia('rury', p), { wys: () => 0, zajete });
  assert.deepEqual(R.odcinki.map((o) => o.pod), [false, true, false]); assert.equal(R.rury.length, 2);
  assert.ok(R.rury[0].at(-1)[2] < -1, 'koniec pierwszego kawałka jest pod ziemią'); assert.ok(R.rury[1][0][2] < -1);
  for (const r of R.rury) { for (let i = 1; i < r.length; i++) assert.ok(r[i][3] > r[i - 1][3], 'punkty po kolei'); for (const q of r) assert.ok(Math.abs(q[1] - E[1]) >= pol); }
  const G = geometriaTrasy(linia('linia', p), { wys: () => 0, zajete });
  assert.deepEqual(G.odcinki.map((o) => o.pod), [false]); for (const s of G.slupy) assert.equal(zajete(s.x, s.y), '');
  assert.ok(przeswit(G, () => 0) >= P.przeswit);
});

test('strefa: oba media idą pod nią', () => {
  const { m, E } = miasto(); ok(m, { typ: 'wylej', x: E[0] + 300, y: E[1] + 40, strefa: 'mieszkaniowa' });
  const strefy = m.stan.strefy.map((s) => strefaMiasta(m, s.klucz).strefa), zajete = zajetoscTrasy(m.stan, strefy), x = E[0] + 310;
  for (const medium of ['linia', 'rury']) { const G = geometriaTrasy(linia(medium, [[x, E[1] - 220], [x, E[1] + 420]]), { wys: () => 0, zajete }); assert.equal(G.blad, null); assert.equal(G.odcinki.filter((o) => o.pod).length, 1, medium); for (const s of G.slupy) assert.notEqual(zajete(s.x, s.y), 'strefa'); }
});

test('pas bez drzew: wąski, usuwa tylko rośliny', () => {
  const [b] = brylyPolaczen({ polaczenia: [linia('rury', [[0, 0], [300, 0]])] });
  assert.ok(b.most && b.wys === null); assert.equal(b.odl(150, TRASA_3D.pas.rury), 0); assert.ok(b.odl(150, 0) < 0); assert.deepEqual(brylyPolaczen({}), []);
});

test('koszt: migawka strony sprzed polecenia obejmuje połączenia, więc następne polecenie nie płaci za linię drugi raz', () => {
  const kod = readFileSync(new URL('../dema/budowa-miasta.js', import.meta.url), 'utf8');
  assert.match(kod, /const stanPrzed = \{ \.\.\.miasto\.stan \};/); assert.doesNotMatch(kod, /const stanPrzed = \{ wezly/);
});
