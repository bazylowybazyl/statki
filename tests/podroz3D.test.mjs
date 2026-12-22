// Podróż w pełnym 3D (`src/okrety-szkielet/naped/`): TRAVEL TO znad dowolnego miejsca planety kończy się w punkcie dolotu,
// trasa idzie najkrótszą stroną kuli (także górą), a dziób prowadzi skok w osi lotu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { ukladZLotem } from '../src/gra/planeta21/planetyLotu.js';
import { kuleFizyki, pasFizyki } from '../src/gra/naped/kule.js';
import { planujTrase, trasaWolna } from '../src/okrety-szkielet/naped/trasa.js';
import { NAPED, slizgPoWyjsciu } from '../src/okrety-szkielet/naped/automat.js';
import { PION } from '../src/okrety-szkielet/lot.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { utworzSym, modelLotu, DT } from './helpers/napedSym.mjs';
import { daneModelu } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';

const ZIARNO = 20261213, OSIE = { X: 0, Y: 0 };
const dl = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

/** Podróże z `n` miejsc rozłożonych równo 6 km nad atmosferą kuli `skad` do ciała `dokad`; zwraca najgorsze wyniki. */
function podrozeZnad(uklad, skad, dokad, n) {
  const kule = kuleFizyki(uklad, OSIE), pas = pasFizyki(uklad, OSIE), A = kule.find((k) => k.id === skad), B = kule.find((k) => k.id === dokad);
  const w = { z: 0, blad: 0, czas: 0, bryla: Infinity, nad: 0 };
  for (let i = 0; i < n; i++) {
    const z = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - z * z), f = i * 2.399963, d = A.R + A.atm + 6000;
    const S = utworzSym(kule, { x: A.x + Math.cos(f) * r * d, y: A.y + Math.sin(f) * r * d, z: z * d, yaw: i }, pas);
    S.n.ustawSkale(uklad.skalaOrbit); S.n.ustawCel({ id: dokad }); S.n.lec();
    let t = 0;
    do { S.krok(); t += DT; } while (t < 240 && (S.n.podroz || t < 0.1));
    const o = S.n.ostatniaPodroz;
    assert.ok(o && !S.n.podroz, `${skad} → ${dokad}, miejsce ${i} (z ${z.toFixed(2)}): brak przylotu, etap ${S.n.podroz?.etap}`);
    w.z = Math.max(w.z, Math.abs(S.st.z)); w.blad = Math.max(w.blad, o.blad); w.czas = Math.max(w.czas, t);
    w.bryla = Math.min(w.bryla, S.log.minOdBryly); w.nad = Math.max(w.nad, Math.abs(dl(S.st, B) - B.rOmin - 6000));
  }
  return w;
}
function sprawdz(w, opis, maks = 100) {
  assert.ok(w.z < NAPED.przylotZ + 10, `${opis}: ${w.z.toFixed(0)} m od płaszczyzny gry`);
  assert.ok(w.blad < NAPED.przylot, `${opis}: błąd dolotu ${w.blad.toFixed(0)} m`);
  assert.ok(w.bryla > 0, `${opis}: okręt wszedł w atmosferę (${w.bryla.toFixed(0)} m)`);
  assert.ok(w.czas < maks, `${opis}: ${w.czas.toFixed(0)} s`);
}

test('TRAVEL TO znad całej kuli, także z biegunów, kończy się w punkcie dolotu w płaszczyźnie gry', () => {
  const duzy = zbudujDuzyUklad(ZIARNO);
  for (const [a, b, n] of [['mars', 'earth', 40], ['earth', 'luna', 16], ['luna', 'mercury', 16], ['mars', 'mars', 10]]) sprawdz(podrozeZnad(duzy, a, b, n), `${a} → ${b}`);
  // dzisiejszy układ z Marsem w skali lotu (audyt `swiat-4`: 370 z 400 miejsc kończyło ponad 1 km od płaszczyzny)
  sprawdz(podrozeZnad(ukladZLotem(ZIARNO, 10, 'marsSol'), 'mars', 'earth', 24), 'dzisiejszy układ');
});

test('TRAVEL TO z 400 miejsc i między wszystkimi ciałami, kilka ziaren', DLUGI, () => {
  sprawdz(podrozeZnad(zbudujDuzyUklad(ZIARNO), 'mars', 'earth', 400), 'mars → earth, 400 miejsc');
  for (const seed of [0, 424242]) {
    const u = zbudujDuzyUklad(seed), id = u.planets.map((p) => p.id);
    for (const a of id) for (const b of id) sprawdz(podrozeZnad(u, a, b, 3), `ziarno ${seed}: ${a} → ${b}`, 130);
  }
});

test('trasa omija kulę najkrótszą stroną: w płaszczyźnie zostaje w płaszczyźnie, znad bieguna idzie górą', () => {
  const R = 1000, kula = [{ id: 'p', x: 0, y: 0, z: 0, R, rOmin: 1030 }], r = 1040;
  const dlugosc = (a, t) => { let s = 0, p = a; for (const q of t) { s += dl(p, q); p = q; } return s; };
  const cel = { x: 9000, y: 0, z: 0 };
  for (const [lat, lon] of [[0, 180], [0, 150], [10, 180], [-10, 180], [35, 175], [60, 180], [89, 40], [-80, 100], [90, 0]]) {
    const f = lat * Math.PI / 180, g = lon * Math.PI / 180, a = { x: r * Math.cos(f) * Math.cos(g), y: r * Math.cos(f) * Math.sin(g), z: r * Math.sin(f) };
    const t = planujTrase(a, cel, kula);
    assert.ok(trasaWolna(a, t, kula), `${lat}, ${lon}`);
    // najkrótsza droga: łuk przy kuli do punktu styczności i prosta do celu
    const kat = Math.acos(Math.max(-1, Math.min(1, a.x / r))), styk = Math.acos(1030 / 9000);
    const luk = Math.max(0, kat - styk) * 1030, min = luk > 0 ? luk + Math.sqrt(9000 ** 2 - 1030 ** 2) : dl(a, cel);
    assert.ok(dlugosc(a, t) < min * 1.12, `${lat}, ${lon}: ${dlugosc(a, t).toFixed(0)} wobec ${min.toFixed(0)}`);
    const zMaks = Math.max(...t.map((q) => Math.abs(q.z)));
    if (lat === 0) assert.equal(zMaks, 0);
    // po drugiej stronie kuli trasa trzyma się półkuli, z której rusza
    if (Math.abs(lat) >= 10 && lon === 180) assert.ok(t.some((q) => Math.sign(q.z) === Math.sign(lat) && Math.abs(q.z) > R * 0.5), `${lat}: trasa bokiem`);
  }
});

test('ślizg po skoku: droga w poziomie maleje z pochyleniem, a w pionie wynika z hamowania dysz modelu lotu', () => {
  assert.equal(NAPED.pionLot, PION.maks); assert.equal(NAPED.pionHamuj, PION.trzymaj);
  const T = slizgPoWyjsciu(1500, modelLotu());
  for (let i = 2; i < T.length; i += 2) { assert.ok(T[i] < T[i - 2]); assert.ok(T[i + 1] > T[i - 1]); }
  assert.ok(Math.abs(T.at(-1) - 1500 ** 2 / (2 * PION.trzymaj)) < 1e-6);
});

test('Atlas w prawdziwej scenie: znad 70° szerokości Marsa dziób idzie w osi skoku, na końcu okręt jest w poziomie', async () => {
  const uklad = zbudujDuzyUklad(ZIARNO), kule = kuleFizyki(uklad, OSIE), mars = kule.find((k) => k.id === 'mars');
  for (const k of kule) { if (k !== mars) { k.x -= mars.x; k.y -= mars.y; } }
  mars.x = mars.y = 0;
  const sc = new ScenaSzkieletu({ atlas: await daneModelu('atlas') }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  // pole bez gruntu wystarcza: podróż zaczyna i kończy się nad atmosferą
  const strefa = sc.planeta21 = strefaPlanety({ id: 'mars', x: 0, y: 0, R: mars.R }, { R: mars.R, w: 2, h: 2, profil: { regolit: false } });
  sc.naped = utworzNapedSceny(sc);
  sc.naped.rozkaz('kule', kule, null, { skala: uklad.skalaOrbit });
  const f = 70 * Math.PI / 180, r = mars.R + 320000, p = [-r * Math.cos(f), 0, r * Math.sin(f)];
  sc.gracz.ustawPoze(...p, Math.PI / 2, 0, 0, 0, orientacjaStartu(strefa, ...p, Math.PI / 2) ?? undefined);
  const b = sc.gracz.model.bodies[0], N = sc.naped;
  N.rozkaz('lec', { id: 'earth' });
  let t = 0, odchylka = 0, probek = 0, wPionie = 0;
  while (t < 200 && (N.podroz || t < 0.1)) {
    sc.krok(); t += DT;
    const v = Math.hypot(b.vel.x, b.vel.y, b.vel.z);
    if (N.warp.state === 'active' && v > 50000) {
      const M = sc.gracz.model.D._refreshRot(b);
      odchylka = Math.max(odchylka, Math.acos(Math.min(1, (M[0] * b.vel.x + M[3] * b.vel.y + M[6] * b.vel.z) / v)) * 180 / Math.PI);
      wPionie = Math.max(wPionie, Math.abs(b.vel.z)); probek++;
    }
  }
  assert.ok(N.ostatniaPodroz, `przylot, etap ${N.podroz?.etap}, ${N.komunikat?.tekst}`);
  assert.ok(probek > 30 && wPionie > 20000, `skok niesie wysokość: ${wPionie.toFixed(0)} m/s`);
  assert.ok(odchylka < 6, `dziób odchylony od lotu o ${odchylka.toFixed(1)}°`);
  assert.ok(Math.abs(b.pos.z - (sc.zStartu ?? 0)) < NAPED.przylotZ + 10, `wysokość ${b.pos.z.toFixed(0)}`);
  for (let i = 0; i < 300; i++) sc.krok();
  assert.ok(Math.abs(sc.gracz.model.D._refreshRot(b)[6]) < 0.02, 'po przylocie okręt w poziomie');
});
