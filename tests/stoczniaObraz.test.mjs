// Obraz stoczni wojskowej bez karty: plik modelu, poziomy, mapa cienia, shader, klej strony i miejsce startu „dok startowy”.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import nodeTest from 'node:test';
import { gunzipSync } from 'node:zlib';
import './helpers/ladRingu.mjs';
import { zbuduj } from './helpers/swiatlaProbne.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { ustawTrybCieniCial3D } from '../src/3d/sunShadowMask.js';
import { PROGI, TWORZYW, czytajStocznie, miejscaStrefy, poziomStrefy } from '../src/3d/ringSzeroki/stocznia/plik.js';
import { utworzStocznie } from '../src/3d/ringSzeroki/stocznia/stocznia.js';
import { SWIATLO_DOKU } from '../src/3d/okretySzkielet/swiatloKadluba.js';
import { STOCZNIA_W, redaStoczni } from '../src/game/ringSzeroki/stocznia.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { START_DOKU, miejscaLadu, miejsceLotu, startLotu } from '../src/gra/ringSzeroki/start.js';
import { PODEJSCIE_ZIEMI } from '../src/gra/stocznia/stanStoczni.js';

ustawTrybCieniCial3D(true);
// AGENT: pominięcie znika razem z pierwszym plikiem modelu w repo.
const plik = new URL('../assets/terra-nova/stocznia-w/stocznia.bin', import.meta.url), jest = existsSync(plik), test = (nazwa, f) => nodeTest(nazwa, { skip: !jest && 'brak modelu stoczni: czeka na wypiek z Blendera' }, f), D = jest ? czytajStocznie(new Uint8Array(gunzipSync(readFileSync(plik)))) : null;
const uklad = zbudujDuzyUklad(20261213), { orbita: o, srodek: S } = uklad.planets.find((p) => p.ringTN).ringTN.plan, O = D && utworzStocznie(D, { orbita: o, srodek: S }), P = STOCZNIA_W.pirs;
/** Kamera w (x, b, z) stoczni, patrzy ku (tx, tb, tz). */
const kamera = (x, b, z, tx, tb, tz) => { const a = O.wScenie(x, b, z, {}), t = O.wScenie(tx, tb, tz, {}), l = Math.hypot(t.x - a.x, t.y - a.y, t.z - a.z), f = [(t.x - a.x) / l, (t.y - a.y) / l, (t.z - a.z) / l]; return { fov: 50, aspect: 1.78, matrixWorld: { elements: [0, 0, 0, 0, 0, 0, 0, 0, -f[0], -f[1], -f[2], 0, a.x, a.y, a.z, 1] }, position: a }; };

test('plik: stocznia mieści się na swoim odcinku pokładu i w pamięci karty, a gniazdo gracza jest puste', () => {
  assert.ok(D.paleta.length <= TWORZYW); assert.ok(O.stan.bajty < 40e6, `${(O.stan.bajty / 1e6).toFixed(1)} MB`); const tr = D.poziomy.map((L) => L.reduce((s, q) => s + q.trojkaty, 0)); assert.ok(tr[0] < 850000 && tr[1] < tr[0] / 3 && tr[2] < 45000, tr.join(' / '));
  for (const [k, L] of D.poziomy.entries()) for (const q of L) { let m = 0; for (const i of q.I) if (i > m) m = i; assert.ok(m < q.ile, `poziom ${k}, strefa ${q.nr}: indeks`); assert.ok(q.pudlo[0] > STOCZNIA_W.od - 700 && q.pudlo[3] < STOCZNIA_W.do + 250 && q.pudlo[1] > 400 && q.pudlo[4] < 12800 && q.pudlo[2] > -5000 && q.pudlo[5] < 2400, `strefa ${q.nr}: ${q.pudlo.map(Math.round)}`); }
  const g = D.poziomy[0].find((q) => q.nr === 0), M = miejscaStrefy(g), w = [0, 0, 0]; let naj = Infinity; for (let i = 0; i < M.length; i += 3) { const dx = Math.max(0, Math.abs(M[i] - P.postoj * (1 + P.b / o.r)) - 80), db = Math.max(0, Math.abs(M[i + 1] - (P.b - P.postoj ** 2 / 2 / o.r)) - 36), dz = Math.max(0, Math.abs(M[i + 2]) - 25), d = Math.hypot(dx, db, dz); if (d < naj) { naj = d; w[0] = M[i]; w[1] = M[i + 1]; w[2] = M[i + 2]; } } assert.ok(naj > 20, `${naj.toFixed(0)} m od kadłuba fregaty: ${w.map(Math.round)}`);
});

test('mapa cienia: ściana zwrócona ku Słońcu, której nic nie zasłania, jest w niej na swoim miejscu', () => {
  const C = D.cien, L = D.slonce; let oswietlone = 0, przed = 0, n = 0; for (const q of D.poziomy[0]) { const M = miejscaStrefy(q); for (let t = 0; t < q.I.length; t += 33) {
    const [a, b, c] = [q.I[t], q.I[t + 1], q.I[t + 2]].map((i) => [M[3 * i], M[3 * i + 1], M[3 * i + 2]]), e = b.map((v, i) => v - a[i]), f = c.map((v, i) => v - a[i]), N = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...N); if (l < 200 || (N[0] * L[0] + N[1] * L[1]) / l < .6) continue;
    const p = a.map((v, i) => (v + b[i] + c[i]) / 3), x = Math.floor((p[0] * L[1] - p[1] * L[0] - C.u[0]) / (C.u[1] - C.u[0]) * C.szer), y = Math.floor((p[2] - C.z[0]) / (C.z[1] - C.z[0]) * C.wys); if (x < 0 || y < 0 || x >= C.szer || y >= C.wys) continue; const i = 2 * (y * C.szer + x), m = C.s[0] + (C.dane[i] + 256 * C.dane[i + 1]) / 65535 * (C.s[1] - C.s[0]), d = m - p[0] * L[0] - p[1] * L[1]; n++; if (Math.abs(d) < 14) oswietlone++; if (d < -40) przed++; } }
  assert.ok(n > 1500 && oswietlone / n > .2, `${n} ścian, na wierzchu ${(oswietlone / n * 100).toFixed(0)}%`); assert.ok(przed / n < .02, `przed mapą ${(przed / n * 100).toFixed(1)}%: mapa jest odwrócona albo przesunięta`);
});

test('shader buduje się jeden na całą stocznię, nie odrzuca pikseli i nie dokłada świateł sceny', () => {
  const b = zbuduj(O.siatki[0]); assert.ok(b.vertexShader.length > 2500 && b.fragmentShader.length > 5000); assert.doesNotMatch(b.fragmentShader, /\bdiscard\b/); assert.doesNotMatch(b.vertexShader + b.fragmentShader, /\bNaN\b|undefined/); assert.equal(new Set(O.siatki.map((s) => s.material)).size, 1); assert.ok((b.vertexShader.match(/var<storage/g) ?? []).length <= 8);
});

test('strefy: przy oku pełny model, dalej lżejsze, po drugiej stronie Ziemi nic; osie zgadzają się z ringiem', () => {
  const q = O.wScenie(P.postoj, P.b, 0, {}), w = punktOrbity21(S, o, STOCZNIA_W.s + P.postoj, P.b); assert.ok(Math.hypot(q.x - w.x, q.y - w.y) < .05, `${Math.hypot(q.x - w.x, q.y - w.y)} m`);
  O.ustaw(kamera(P.postoj - 245, P.b, 82, -4000, P.b, 0), null); assert.ok(Math.abs(O.oko.x - (P.postoj - 245)) < 7 && Math.abs(O.oko.y - P.b) < 7, JSON.stringify(O.oko)); assert.equal(O.stan.poziomy[0], 0); assert.ok(O.stan.rysunki >= 5 && O.stan.rysunki <= 9); const pelne = O.stan.trojkaty;
  O.ustaw(kamera(0, 6000, 40000, 0, 6001, 0), null); assert.ok([...O.stan.poziomy].every((k) => k === 2)); assert.ok(O.stan.trojkaty < pelne / 10); O.ustaw(kamera(0, 6000, 40000, 0, 6001, 90000), null); assert.equal(O.stan.rysunki, 0, 'za plecami kamery'); O.ustaw(kamera(3e5, -9e5, 0, 0, 0, 0), null); assert.ok(O.siatki.every((s) => !s.visible));
  assert.equal(poziomStrefy(PROGI.bliski + 100, 0), 0, 'na granicy poziom się nie przełącza tam i z powrotem'); assert.equal(poziomStrefy(PROGI.bliski + 100, 1), 1); assert.equal(poziomStrefy(PROGI.kres + 1, 2), -1);
});

test('ruch oka nie tworzy obiektów', async () => {
  const k = kamera(-7000, 6200, 300, 0, 6200, 0), krok = (i) => { k.matrixWorld.elements[14] = 300 + (i % 7) * 40; O.ustaw(k, null); }; const b = await untilSteady(() => allocatedBytes(krok, 400) / 400, (x) => x < 300, { warm: () => { for (let i = 0; i < 400; i++) krok(i); }, rounds: 25 }); assert.ok(b < 900, `${b} B na klatkę`);
});

test('klej strony: rozgrzewka zna wszystkie poziomy, a lampy gniazda świecą tylko na okręt w gnieździe', async () => {
  const dawny = globalThis.fetch, dodane = [], rozgrzewka = []; globalThis.fetch = async (u) => new Response(readFileSync(new URL(u)));
  try {
    const { LAMPY_GNIAZDA, mocLamp, wepnijStocznie } = await import('../src/gra/ringSzeroki/stocznia.js'), u = { X: Math.round(S.x), Y: Math.round(S.y) }, okret = { rama: { pos: [0, 0, 0] } }, postaw = (x, b, z) => { const q = O.wScenie(x, b, z, {}); okret.rama.pos = [q.x - u.X, q.y - u.Y, z]; };
    const m = await wepnijStocznie({ uklad, u, okr3d: { obrazGracza: () => okret }, Core3D: { height: 1080, renderer: null, scene: { add: (s) => dodane.push(s), remove() {} }, warmup: { add: (q) => rozgrzewka.push(q) } } }, o, S), k = kamera(P.postoj - 245, P.b, 82, -4000, P.b, 0);
    assert.equal(rozgrzewka.length, 1); assert.deepEqual(rozgrzewka[0].objects().map((s) => s.name).sort(), dodane.map((s) => s.name).sort()); postaw(P.postoj, P.b, 0); m.klatka(k); assert.ok(m.swieci && Math.abs(SWIATLO_DOKU[0].value.w - LAMPY_GNIAZDA.moc) < 1e-3); const [a, b] = SWIATLO_DOKU.map((q) => q.value); assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - 2 * LAMPY_GNIAZDA.bok) < .5, 'po obu stronach'); assert.equal(m.obraz.stan.cien, true, 'Słońce gry stoi tam, gdzie w wypieku');
    postaw(P.wylot + 1500, P.b, 0); m.klatka(k); assert.equal(m.swieci, false); assert.ok(mocLamp(P.postoj, P.b, 0) > mocLamp(P.wylot + 100, P.b, 0)); m.dispose();
  } finally { globalThis.fetch = dawny; }
});

test('F2 „Miasto wojskowe: dok startowy”: fregata zaczyna w uchwytach, Atlas i Olimp na redzie, a domyślne miejsce startu się nie zmienia', async () => {
  const L = miejscaLadu(PODEJSCIE_ZIEMI, { droga: { orbita: o } }); assert.equal(L.domyslna, PODEJSCIE_ZIEMI.domyslna); assert.equal(L.opcje.find((q) => q.wartosc === START_DOKU).etykieta, 'Miasto wojskowe: dok startowy'); assert.ok(miejsceLotu(START_DOKU));
  const start = (dl, szer, dok) => { let g = null; const w = startLotu({ uklad, u: { X: 0, Y: 0 }, dok, fiz: { gracz: { d: { obrys: { x0: -dl / 2, x1: dl / 2, y0: -szer / 2, y1: szer / 2 } } } }, F: { ustawGracza: (x, y, z, kurs) => (g = { x, y, z, kurs }) } }, { srodekRingu: S, droga: { orbita: o } }, START_DOKU); return { g, w }; };
  assert.equal(start(160, 72, { naStart: () => 'uchwyty' }).w, 'uchwyty'); for (const [dl, szer, [x, b, z]] of [[160, 72, [P.postoj, P.b, 0]], [1704, 600, redaStoczni(1704)], [5328, 2424, redaStoczni(5328)]]) { const { g } = start(dl, szer, dl > 1000 ? { naStart: () => assert.fail('za duży na gniazdo') } : null), q = punktOrbity21(S, o, STOCZNIA_W.s + x, b); assert.ok(Math.hypot(g.x - q.x, g.y - q.y) < 1 && g.z === z, `${dl} m`); assert.ok(Math.cos(g.kurs - q.kurs) > .9999, 'dziobem wzdłuż złotej linii'); }
});
