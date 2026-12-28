// MIARA KADRU W RINGU (`scripts/ring-kadr-miara.mjs`): czy przyrząd mierzy to, co mówi. Najpierw prosty przekrój ringu i tory lotu, potem prawdziwa kamera
// i na końcu kamery zepsute celowo: każdą wadę z umowy przyrząd ma wytknąć. Bez karty. Umowa: docs/nowa-gra/KONTRAKT-rezyser-kadru-ringu.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ringMiary } from '../scripts/ring-kadr/ring.mjs';
import { odPudla, odWielokata, utworzMury } from '../scripts/ring-kadr/mury.mjs';
import { KOL, OKRETY, SCENY, TOR, torSceny } from '../scripts/ring-kadr/sceny.mjs';
import { miejscaZGry, obok, wKadrze, wlasneMiejsca } from '../scripts/ring-kadr/miejsca.mjs';
import { KOLUMN, Z, dodane, ocen, podsumuj, przebieg, tempa, zmianyKierunku } from '../scripts/ring-kadr/miara.mjs';
import { przeswitZGry, sterownikWariantu } from '../scripts/ring-kadr/warianty.mjs';
import { daneSceny, tabela } from '../scripts/ring-kadr/opis.mjs';
import { PROGI } from '../scripts/ring-kadr/progi.mjs';
import { lukDoku } from './helpers/ringGry.mjs';

const R = ringMiary('ziemia'), mury = utworzMury(R), miejsca = wlasneMiejsca(R), pamiec = new Map();
const bieg = (id, o = {}) => { const k = id + JSON.stringify(o); if (!pamiec.has(k)) pamiec.set(k, przebieg(R, id, { mury, miejsca, ...o })); return pamiec.get(k); };
const kol = (B, n, i) => B.Z[i * KOLUMN + Z[n]], wadliwe = (w) => w.map((o) => o.prog);
/** Kopia przebiegu ze zmienioną klatką: `f(klatka, i)` dostaje pola i może je poprawić. */
function zepsuj(B, f) { const C = { ...B, Z: B.Z.slice() }; for (let i = 0; i < B.n; i++) { const q = Object.fromEntries(Object.entries(Z).map(([n, c]) => [n, C.Z[i * KOLUMN + c]])); f(q, i); for (const [n, c] of Object.entries(Z)) C.Z[i * KOLUMN + c] = q[n]; } return C; }
const obroc = (q, a) => { const c = Math.cos(a), s = Math.sin(a), x = q.px; q.px = x * c - q.py * s; q.py = x * s + q.py * c; };

test('przekrój ringu: wolne jest tam, gdzie się lata, a pełne tam, gdzie stoi ściana', () => {
  assert.ok(Math.abs(odPudla(3, 0, 0, 1, 1, 1) - 2) < 1e-9 && odPudla(.5, 0, 0, 1, 1, 1) === -.5); const kw = [[0, 0], [2, 0], [2, 2], [0, 2]]; assert.equal(odWielokata(kw, 1, 1), -1); assert.equal(odWielokata(kw, 4, 1), 2);
  const o = (s, bok, z) => mury.naRingu(s, bok, z), plan = (x, g, h) => o(R.B.droga(x), -2160 - g, h - 419);
  assert.ok(o(130000, 0, 0) > 1000 && o(130000, 0, 1600) > 1500, 'oś kanału'); assert.ok(o(130000, 0, -2800) < 0, 'pod dnem kanału'); const dok = lukDoku(R, 130000); assert.ok(o(dok, 1800, 0) < 0 && o(dok, 1800, 1200) > 200, 'dok na lewym pokładzie i miejsce nad nim'); assert.ok(o(-14300, 5000, -400) < 0 && o(-14300, 5000, 400) > 200, 'hala stacji PORT i miejsce nad nią');
  assert.ok(o(12000, 0, 0) > 1300 && o(12000, 0, 1700) < 0, 'tunel R01 ma strop'); assert.ok(o(-17974, 8000, 0) > 500 && o(-17974, 8000, 1700) < 0 && o(-17974 + 2300, 8000, 0) < 0, 'brama G: przelot, strop, ściana');
  assert.ok(o(3110, 2060 + 6000, 0) > 500 && o(1500, 2060 + 6000, 0) < 0, 'dok D01 i jego ściana'); assert.ok(o(R.trasa.sA, 0, 0) > 1000 && o(R.trasa.sA, 0, 2000) < 0, 'łuk Bramy miasta A'); assert.equal(o(R.trasa.sA + 20000, 0, 0), mury.DALEKO);
  assert.ok(o(142000, -9000, 100) < 0 && o(142000, -9000, 900) > 300, 'miasto na wyspie i miejsce nad nim'); assert.ok(o(200000, -9000, -600) > 1500 && o(200000, -5000, -1200) < 0, 'między wyspami wolno aż do wąskiego kadłuba'); assert.ok(plan(1300, 1700, 520) > 300, 'nad laguną'); assert.ok(plan(9920, -100, -1500) > 300, 'wolny szyb Zapadliska'); assert.ok(plan(9900, 3000, -1500) < 0, 'mur Zapadliska');
  const p = {}, q = {}; R.naScene(130000, 0, 1500, p); R.naScene(133000, 0, 0, q); assert.ok(mury.widac(p.x, p.y, p.z, q.x, q.y, q.z)); R.naScene(133000, 0, -4000, q); assert.ok(!mury.widac(p.x, p.y, p.z, q.x, q.y, q.z), 'przez dno kanału nie widać');
});

test('tory lotu: okręt nie wpada w ściany i nie robi nic, czego nie umie', () => {
  for (const id of Object.keys(SCENY)) {
    const { T, n, tor } = torSceny(R, id), O = OKRETY[SCENY[id].okret ?? 'atlas'], I = tor ? TOR.ILE : KOL.ILE; assert.ok(T.every((v, i) => Number.isFinite(v) || (!tor && i % I >= KOL.ws)), id + ': liczby'); if (tor) continue;
    let blisko = Infinity, skret = 0; for (let i = 0; i < n; i += 60) { const j = i * I; blisko = Math.min(blisko, mury.naRingu(T[j], T[j + 1], T[j + 2])); if (i) skret = Math.max(skret, Math.abs(T[j + 3] - T[j - 60 * I + 3]) * 4); }
    assert.ok(blisko > 300, `${id}: środek okrętu ${blisko.toFixed(0)} m od ściany`); assert.ok(skret <= O.obrot + 1e-6, `${id}: obrót ${skret}`);
  }
});

test('dzisiejsza kamera w kanale: okręt w polu, droga widać, prześwit dodatni, ta sama przy 60 i 240 kl./s', () => {
  const B = bieg('kanal-700'), W = podsumuj(B, { B240: bieg('kanal-700', { fps: 240, lekko: true, miejsca: [] }) });
  assert.deepEqual(wadliwe(W.ocena).filter((p) => p !== 'pokazane'), []); assert.ok(W.droga.najmniej >= PROGI.droga && W.przeswit.blisko > 500 && W.fps.kat < .2 && W.fps.px < 1);
  const a = przebieg(R, 'kanal-700', { mury, miejsca }); assert.deepEqual([...a.Z.subarray(0, 40 * KOLUMN)].filter(Number.isFinite), [...B.Z.subarray(0, 40 * KOLUMN)].filter(Number.isFinite), 'drugi przebieg daje to samo');
  // Korona stoi na dachu miasta, 9 km nad kanałem: zwykły kadr sięga ledwo ponad horyzont, więc nad kadrem, a nie z boku. Nad dużą Ziemią dachu nie ma, stoi nad Planetą 21.
  assert.ok(!W.miejsca.lista.some((m) => m.id.startsWith('korona'))); const R21 = ringMiary('21'), K = podsumuj(przebieg(R21, 'kanal-700', { mury: utworzMury(R21), miejsca: wlasneMiejsca(R21) })).miejsca.lista.find((m) => m.id === 'korona-1'); assert.ok(K.obokS > 10 && K.wKadrzeS === 0 && K.powod === 'nad kadrem' && K.brakW > 10);
});

test('walka: przyrząd widzi wroga przed dziobem i wie, że tego za rufą kadr nie pokazuje', () => {
  const w = (id) => podsumuj(bieg(id)).miejsca.lista.find((m) => m.id === 'wrog'), p = w('walka-przod'), t = w('walka-tyl'); assert.ok(p.wKadrzeS > .95 * p.obokS); assert.ok(t.obokS > 30 && t.wKadrzeS === 0 && t.waga === 3);
  assert.ok(wadliwe(podsumuj(bieg('walka-tyl')).ocena).includes('wrog') && !wadliwe(podsumuj(bieg('walka-przod')).ocena).includes('wrog'));
});

test('zepsute kamery: każda wada z umowy wychodzi w ocenie', () => {
  const B = bieg('kanal-300'), f = B.fps, W = (C) => podsumuj(C, { baza: B }), ma = (C, ...p) => { const w = wadliwe(W(C).ocena); for (const x of p) assert.ok(w.includes(x), `brak „${x}”: ${w}`); };
  assert.deepEqual(wadliwe(W(B).ocena).filter((p) => p !== 'pokazane'), []); assert.deepEqual([W(B).dodane.wychylenie, W(B).dodane.tempo], [0, 0]);
  ma(zepsuj(B, (q, i) => obroc(q, .7 * Math.sin(i / f * 1.4))), 'wychylenie', 'tempoRezysera', 'obrotPonad', 'przyspObrotu', 'zmianNaMinute');
  ma(zepsuj(B, (q, i) => obroc(q, i > 20 * f ? .3 : 0)), 'obrotPonad', 'przyspObrotu', 'tempoRezysera'); assert.ok(W(zepsuj(B, (q, i) => obroc(q, .4 * Math.min(1, i / f / 12)))).dodane.tempo < 3, 'wolne wychylenie jest w porządku');
  assert.ok(!wadliwe(W(zepsuj(B, (q, i) => obroc(q, .35 * Math.min(1, Math.max(0, i / f - 5) / 10)))).ocena).some((p) => p !== 'pokazane'), 'umiarkowany, wolny obrót mieści się w umowie');
  ma(zepsuj(B, (q, i) => { if (i > 600 && i < 900) q.x = .15; }), 'pole', 'skokOkretuPx'); ma(zepsuj(B, (q) => { q.x1 = .995; }), 'margines'); ma(zepsuj(B, (q, i) => { if (i % 700 < 60) q.droga = 1; }), 'droga'); ma(zepsuj(B, (q) => { q.zakryta = .9; }), 'zakryta');
  ma(zepsuj(B, (q, i) => { if (i === 1000) q.blisko = -5; }), 'przeswit'); ma(zepsuj(B, (q) => { q.statek = 0; }), 'zasloniety'); ma(zepsuj(B, (q, i) => { if (i > 1000) q.odl *= 1.4; }), 'odleglosc');
  const C = zepsuj(bieg('kanal-300', { fps: 240, lekko: true, miejsca: [] }), (q) => obroc(q, .03)); assert.ok(wadliwe(podsumuj(B, { B240: C }).ocena).includes('roznicaFps'));
  assert.ok(wadliwe(ocen({ ...W(B), okret: { ...W(B).okret, wystaje: 40 } })).includes('margines') && !wadliwe(ocen({ ...W(B), okret: { ...W(B).okret, wystaje: 40 } }, 'dok')).includes('margines'), 'dok ma własny kadr na miarę okrętu');
});

test('tempa i zmiany kierunku liczą się przez północ i bez drgań poniżej progu', () => {
  assert.equal(zmianyKierunku([0, 3, 5, 1, -.5, -4, -6, .3, 4]), 2); assert.equal(zmianyKierunku([.5, -.5, .5, -.5]), 0);
  const n = 240, B = { n, fps: 60, Z: new Float64Array(n * KOLUMN) }; for (let i = 0; i < n; i++) { const a = 3 + i / 60 * .2; B.Z[i * KOLUMN + Z.px] = Math.cos(a); B.Z[i * KOLUMN + Z.py] = Math.sin(a); B.Z[i * KOLUMN + Z.odl] = 3000; B.Z[i * KOLUMN + Z.kurs] = a; }
  const Q = tempa(B); for (let i = 2; i < n; i++) assert.ok(Math.abs(Q.wAz[i] - .2 * 180 / Math.PI) < 1e-6 && Math.abs(Q.wKurs[i] - Q.wAz[i]) < 1e-6); assert.equal(dodane(B, B).wychylenie, 0);
});

test('miejsca: liczy się to, co stoi obok i czego widać dość dużo', async () => {
  const p = { x: 0, y: 0, z: 0 }; R.naScene(134000, 0, 0, p); const G = miejsca.find((m) => m.id === 'brama-G0004'), c = Math.cos(p.kurs), s = Math.sin(p.kurs);
  assert.ok(Number.isFinite(obok(G, p.x, p.y, p.z, c, s)) && obok(G, p.x, p.y, p.z, -c, -s) === Infinity, 'za plecami pilota już nie jest obok');
  const cam = { position: { x: p.x, y: p.y, z: 1400 }, przod: [c, s, 0], prawo: [s, -c, 0], gora: [0, 0, 1], fov: 50, aspect: 16 / 9, viewW: 1920, viewH: 1080, near: 300 }, w = wKadrze(cam, G, null, {}); assert.ok(w.widac > 0 && w.x < .5, 'brama jest po stronie kosmosu, z lewej');
  const L = await miejscaZGry(R); if (L) { assert.ok(L.length > 20 && L.every((m) => m.P.every(Number.isFinite) && m.waga >= 1 && m.waga <= 3 && m.nazwa)); assert.ok(L.some((m) => m.waga === 3)); }
});

test('własny przekrój i `przeswitOka` z gry nie przeczą sobie na drodze oka', async (t) => {
  const g = await przeswitZGry(R); if (!g) return t.skip('prześwitu gry jeszcze nie ma'); let n = 0, zle = 0;
  for (const id of ['kanal-700', 'tunel-r01', 'brama-lewo', 'hala-c', 'dok-d01']) { const B = przebieg(R, id, { mury, miejsca: [], przeswitGry: g }); for (let i = 0; i < B.n; i += 6) { const a = kol(B, 'oko', i), b = kol(B, 'okoGry', i); n++; if ((a < -40 && b > 150) || (b < -40 && a > 150)) zle++; } }
  assert.ok(n > 1500 && zle <= n * .01, `${zle} sprzecznych z ${n}`);
});

test('wariant bez reżysera to dzisiejsza kamera; opis sceny i tabela mają wszystko, czego potrzebuje rysunek', async () => {
  const s = await sterownikWariantu(R, 'wylaczony'), a = bieg('szarpanie'), b = przebieg(R, 'szarpanie', { mury, miejsca, sterownik: s, wariant: 'wylaczony' }); assert.ok(a.Z.every((v, i) => Object.is(v, b.Z[i])), 'bit w bit'); await assert.rejects(() => sterownikWariantu(R, 'nieznany'));
  const W = podsumuj(a), d = JSON.parse(JSON.stringify(daneSceny(R, mury, 'szarpanie', [{ wariant: 'wylaczony', B: a, W }]))); assert.equal(d.przebiegi[0].kadry.length, 6); assert.ok(d.pudla.length > 5 && d.przebiegi[0].klatki.t.length === d.przebiegi[0].klatki.oko.length); assert.ok(d.przebiegi[0].klatki.oko.flat().every(Number.isFinite));
  assert.ok(W.kamera.wzmocnienie > 0); const T = tabela([{ scena: 'szarpanie', wariant: 'wylaczony', ...W }]).split('\n'); assert.equal(T.length, 3); assert.ok(T[2].startsWith('szarpanie'));
});
