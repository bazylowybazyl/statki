// Modele na trasie linii i rur (`modeleSieci.js`): który model gdzie stoi, obroty końców, stacje przy ulicy, wysokość słupa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { utworzMiasto, wykonaj } from '../src/game/cityBuilder/miastoBudowy.js';
import { polSzerokosci } from '../src/game/cityBuilder/katalogBudowy.js';
import { dopasujKoniec } from '../src/game/cityBuilder/polaczeniaBudowy.js';
import { geometriaTrasy, zajetoscTrasy } from '../src/game/cityBuilder/trasaPolaczen.js';
import { MODELE_SIECI, dachSlupa, modeleTrasy, scenaSieci, stykiTrasy } from '../src/game/cityBuilder/modeleSieci.js';

function scena(rodzaj, wys = () => 0, woda = () => Infinity) {
  const m = utworzMiasto({ ziarno: 417 }), E = m.stan.wezly.find((q) => q.wylot === 'E'), rob = (p) => { const r = wykonaj(m, p); assert.ok(r.ok, r.blad); };
  rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[E.x, E.y], [E.x + 900, E.y]] }); rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[200, 1500], [1200, 1500]] });
  const a = dopasujKoniec(m.stan, 700, E.y + 20), b = dopasujKoniec(m.stan, 900, 1480); rob({ typ: 'polaczenie', rodzaj, p: [[a.x, a.y], [700, 800], [b.x, b.y]] });
  const licz = (q) => { const t = { wys, woda, zajete: zajetoscTrasy(m.stan, []) }, g = geometriaTrasy({ ...q, styk: stykiTrasy(m.stan, q) }, t); assert.equal(g.blad, null); return { g, l: modeleTrasy(m.stan, q, g, t) }; };
  return { m, rob, licz, q: m.stan.polaczenia[0], ...licz(m.stan.polaczenia[0]) };
}
const ile = (l, n) => l.filter((q) => q.model === `tn-bo-siec-${n}`), naOs = (q) => [Math.cos(q.obrot), Math.sin(q.obrot)];

test('linia: końce schodzą w ziemię, w załamaniu mocny słup, stacje frontem do ulicy i nie na jezdni', () => {
  const { m, g, l, q } = scena('linia'), k = ile(l, 'slup-koncowy');
  assert.equal(k.length, 2); assert.equal(ile(l, 'slup-mocny').length, 1); assert.equal(ile(l, 'slup').length, g.slupy.length - 3);
  // kabel schodzi od strony +X modelu, czyli na zewnątrz trasy: na początku w dół (do ulicy), na końcu w górę
  assert.ok(naOs(k[0])[1] < -0.9 && naOs(k[1])[1] > 0.9);
  const st = ile(l, 'stacja-prad'); assert.equal(st.length, 2);
  for (const s of st) {
    const P = s.s ? q.p.at(-1) : q.p[0], ulica = s.s ? 1500 : q.p[0][1] - 5, front = [Math.sin(s.obrot), -Math.cos(s.obrot)];
    assert.ok(front[1] * (ulica - s.y) > 0.9 * Math.abs(ulica - s.y), 'front patrzy na ulicę'); assert.ok(Math.hypot(s.x - P[0], s.y - P[1]) < 10);
  }
  for (const s of st) for (const e of m.stan.krawedzie.filter((e) => !e.pierscien)) { const A = m.stan.wezly[e.a], B = m.stan.wezly[e.b]; if (Math.abs(A.y - B.y) < 1 && s.x > Math.min(A.x, B.x) && s.x < Math.max(A.x, B.x)) assert.ok(Math.abs(s.y - A.y) > polSzerokosci(e.klasa) + 2.4); }
  assert.equal(new Set(l.map((r) => r.id)).size, l.length);
});

test('odnoga od linii: na styku zwykły słup, bez stacji i bez zejścia', () => {
  const { m, rob, licz } = scena('linia'), c = dopasujKoniec(m.stan, 706, 500, 'linia'), d = dopasujKoniec(m.stan, 300, 1480); assert.equal(c.typ, 'polaczenie');
  rob({ typ: 'polaczenie', rodzaj: 'linia', p: [[c.x, c.y], [d.x, d.y]] }); const { l } = licz(m.stan.polaczenia[1]);
  assert.equal(ile(l, 'slup-koncowy').length, 1); assert.equal(ile(l, 'stacja-prad').length, 1); assert.equal(l[0].model, 'tn-bo-siec-slup');
});

test('rury: podpory na osi rury, w wodzie filary, wejścia w ziemię na obu końcach, armatura i pompownia tylko na równym', () => {
  const R = scena('rury', () => 0, (x, y) => (y > 900 && y < 1000 ? -10 : 50)), { g, l } = R;
  assert.equal(ile(l, 'gardlo').length, 2); assert.ok(ile(l, 'podpora-woda').length >= 7); assert.ok(ile(l, 'armatura').length >= 5); assert.ok(ile(l, 'pompownia').length >= 2);
  for (const p of ile(l, 'podpora')) assert.ok(g.podpory.some((q) => Math.abs(q.z1 - p.z) < 1e-9 && Math.abs(q.s - p.s) < 1e-9));
  const po = ile(l, 'pompownia'); for (const p of po) assert.ok(!l.some((q) => /podpora|armatura/.test(q.model) && Math.abs(q.s - p.s) < 6), 'w pawilonie nie stoi podpora');
  assert.ok(g.rury[0][0][2] < 0 && g.rury[0].at(-1)[2] < 0, 'przy ulicy rura jest już w ziemi');
  assert.equal(ile(scena('rury', (x, y) => 0.12 * y).l, 'pompownia').length, 0, 'na stoku pawilon nie stanie');
});

test('wysokość słupa: odwrotność wygładzania karty; lampki; wszystkie modele są na dysku', () => {
  const s = (x) => x * x * (3 - 2 * x); for (const h of [24, 30, 41, 48, 60, 72]) assert.ok(Math.abs(24 + 48 * s(dachSlupa(h)) - h) < 1e-6);
  assert.deepEqual([{ stan: 'urwane' }, { stan: 'zbedne', czynna: false }, { stan: 'dziala', przeciazona: true }, { stan: 'dziala' }].map(scenaSieci), [2, 0, 1, 0]);
  for (const n of MODELE_SIECI) assert.ok(existsSync(new URL(`../dema/budynki-miasta/tn2/${n}.glb`, import.meta.url)), n);
});
