import test from 'node:test';
import assert from 'node:assert/strict';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { celePodrozy, kuleFizyki } from '../src/gra/naped/kule.js';
import { przylotRingu } from '../src/gra/naped/probaRingu.js';
import { krokKamery, rzutNaEkran, utworzKamere } from '../src/gra/kamera.js';
import { utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { PODEJSCIE_C } from '../src/gra/stocznia/stanStoczni.js';
import { ustawKamerePlanety } from '../src/gra/planeta21/modul.js';
import { BOK_KOSMOS } from '../src/game/ringSzeroki/wymiary.js';
import { KRES } from '../src/game/planeta21/uklad.js';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { strefaPlanety, orientacjaStartu } from '../src/okrety-szkielet/lotPlanetarny.js';
import { krokHoryzontu, nowyHoryzont } from '../src/okrety-szkielet/horyzont.js';
import { punktPowrotu, trasaPodrozy, trasaWolna } from '../src/okrety-szkielet/naped/trasa.js';
import { przecinaLadRingu } from '../src/okrety-szkielet/naped/trasaRingu.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { NAPED } from '../src/okrety-szkielet/naped/automat.js';
import { DT } from '../src/okrety-szkielet/stale.js';
import { daneModelu } from './helpers/aiScena.mjs';

const blisko = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} ≠ ${y}`);
const szerokosci = [80000, 150000, 220000];
function swiat(ksztalt, szerokosc = 150000, wariant = {}, seed = 20261213) {
  const uklad = zbudujDuzyUklad(seed, 'wyl', ksztalt ? { ksztalt, szerokosc, ...wariant } : null);
  const e = uklad.planets.find(p => p.ringTN), ring = e.ringTN, o = ring.plan.orbita;
  const u = { X: e.x, Y: -e.y }, kule = kuleFizyki(uklad, u), k = kule.find(q => q.id === 'earth');
  const cel = celePodrozy(uklad, u).find(c => c.id === 'start').punkt;
  return { uklad, e, ring, o, u, kule, k, cel };
}

test('dzisiejszy ring i płaski z przylotem do bramy kończą podróż w dawnym miejscu, dziobem w stronę G0001', () => {
  const d = swiat(null), p = swiat('plaski', 150000, { przylot: 'brama' });
  assert.equal(d.k.probaRingu, undefined);
  assert.deepEqual(d.cel, p.cel);
  assert.deepEqual(przylotRingu(d.ring), { ...d.ring.port, z: 0 });
  blisko(Math.hypot(d.cel.x, d.cel.y), d.o.r + 18000);
  assert.equal(d.cel.z, 0);
  blisko(Math.cos(d.cel.kurs - Math.atan2(d.cel.y, d.cel.x)), -1);
});

test('F9 z wyborem „do bramy” przywraca również prowadzenie kamery na G0001', () => {
  const { o, ring, u } = swiat('plaski', 150000, { przylot: 'brama' });
  const kam = utworzKamere(1600, 900), brama = { ...ring.port, y: -ring.port.y, z: 0 };
  const uklad = { rim: o.r, droga: { przekroj: { os: 0 }, orbita: o },
    punkty: { porty: [], podejscia: { BRAMA: brama } }, srodekRingu: ring.plan.srodek };
  kam.ring = utworzKadrRingu(uklad);
  const przelaczniki = { wartosc: id => id === PODEJSCIE_C.id ? 'PRZYLOT' : 'brama' };
  modulStoczni.podejscie.call({ uklad }, { kam, u, przelaczniki, F: { ustawGracza() {} } });
  assert.equal(kam.ring.start, brama);
});

test('panorama: 40°, oba brzegi i miejsce na Ziemię, Home zawsze do bramy', () => {
  for (const seed of [0, 7, 20261213]) for (const szer of szerokosci) {
    const { o, ring, u, kule, k, cel } = swiat('plaski', szer, { przylot: 'gora' }, seed);
    const kam = utworzKamere(1600, 900);
    kam.ring = utworzKadrRingu({ rim: o.r, droga: { przekroj: { os: 0 }, orbita: o }, punkty: { porty: [] }, srodekRingu: ring.plan.srodek });
    const c = krokKamery(kam, { dt: DT, u, poza: [cel.x, cel.y, cel.z], kule: [] });
    blisko(kam.kat, 40);
    const p = punktPowrotu(cel, kule, cel);
    assert.ok(p.port && p.z === 0);
    blisko(p.x, ring.port.x - u.X); blisko(p.y, -ring.port.y - u.Y);
    blisko(Math.cos(cel.kurs - Math.atan2(p.y - cel.y, p.x - cel.x)), 1);
    const brzeg = (bok, z) => rzutNaEkran(c, u.X - (o.r + bok) * Math.cos(cel.kurs), u.Y - (o.r + bok) * Math.sin(cel.kurs), z);
    const doki = brzeg(BOK_KOSMOS, 0), gory = brzeg(BOK_KOSMOS - szer, 8000);
    assert.ok(doki.przed && gory.przed && doki.y < 900 && gory.y > 90 && doki.y > gory.y + 300);
    blisko(doki.x, 800); blisko(gory.x, 800);
    assert.equal(przecinaLadRingu(cel, p, k), false);
  }
});

test('poziom nad i pod lądem płaskim do 60 km pozostaje poziomem pokładu nawet poniżej KRES', () => {
  const { k, o } = swiat('plaski', 220000), d = swiat(null);
  const t = (k, x, z) => {
    const H = nowyHoryzont();
    krokHoryzontu(H, k, { x, y: 0, z }, true, false, DT);
    return H.t;
  };
  for (const z of [-60000, -5000, 0, 5000, 60000]) {
    const r = o.r + BOK_KOSMOS - 220000;
    assert.ok(Math.hypot(r, z) < k.R + KRES);
    assert.equal(t(k, r, z), 0);
    assert.equal(t(d.k, r, z), 1);
    assert.equal(t(k, k.R + 135000, z), 1);
    assert.equal(t(k, r - 30000, z), 1);
    assert.equal(t(k, r, 100000), 1);
  }
});

test('trasy z obu stron Ziemi omijają bryłę wszystkich ułożeń, także z atmosfery pod ringiem', () => {
  for (const ksztalt of ['plaski', 'ziemia', 'kosmos']) for (const szer of szerokosci) {
    const { k, kule, cel } = swiat(ksztalt, szer);
    for (const z of [-500000, 0, 500000]) for (const r of [k.R + 138000, k.R + 3000000]) for (let i = 0; i < 16; i++) {
      const start = { x: r * Math.cos(i * Math.PI / 8), y: r * Math.sin(i * Math.PI / 8), z };
      for (const [a, b] of [[start, cel], [cel, start]]) {
        const trasa = trasaPodrozy(a, b, kule);
        assert.ok(trasaWolna(a, trasa, kule), JSON.stringify({ ksztalt, szer, a, b, trasa }));
        let od = a;
        for (const p of trasa) {
          assert.ok(!przecinaLadRingu(od, p, k), JSON.stringify({ ksztalt, szer, od, p }));
          od = p;
        }
        blisko(od.x, b.x); blisko(od.y, b.y); blisko(od.z, b.z);
      }
    }
  }
});

const walce = [['ziemia', -1], ['kosmos', 1]];
for (const [ksztalt, pion] of walce) test(`odlot u podnóża gór najpierw nabiera wysokości nad pasmem (${ksztalt})`, () => {
  for (const szer of szerokosci) for (const znak of [-1, 1]) {
    const { k, o, kule, cel } = swiat(ksztalt, szer);
    let p = { x: -o.r - pion * 6300, y: 0, z: znak * (szer / 6 - 100) };
    for (const q of trasaPodrozy(p, cel, kule)) {
      assert.ok(!przecinaLadRingu(p, q, k));
      p = q;
    }
  }
});

async function scena({ k, cel, kule, uklad }) {
  const sc = new ScenaSzkieletu({ atlas: await daneModelu('atlas') }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra' });
  sc.planeta21 = strefaPlanety(k, { R: k.R, w: 2, h: 2, profil: { regolit: false } });
  sc.naped = utworzNapedSceny(sc);
  sc.naped.rozkaz('kule', kule, null, { skala: uklad.skalaOrbit });
  sc.gracz.ustawPoze(cel.x, cel.y, cel.z, cel.kurs, 0, 0, 0, orientacjaStartu(sc.planeta21, cel.x, cel.y, cel.z, cel.kurs));
  return sc;
}

for (const [ksztalt, pion] of walce) test(`kadłub, kamera i ster R mają ten sam pion w słońcu, w nocy i na brzegu (${ksztalt})`, async () => {
  for (const start of ['slonce', 'noc']) for (const z of [0, -110000, 110000]) {
    const S = swiat(ksztalt, 220000, { start }), { cel, ring, o, k } = S;
    assert.equal(k.plyta, undefined);
    assert.equal(k.bramaRingu, undefined);
    assert.equal(cel.z, 0);
    const sc = await scena({ ...S, cel: { ...cel, z } });
    const n = Math.hypot(cel.x, cel.y), nx = pion * cel.x / n, ny = pion * cel.y / n;
    blisko(n, o.r + pion * 6000);
    const { slonce, srodek } = ring.plan, dx = slonce.x - srodek.x, dy = slonce.y - srodek.y;
    const padanie = (nx * dx + ny * dy) / Math.hypot(dx, dy);
    if (start === 'noc') blisko(padanie, -pion);
    else if (pion < 0) blisko(padanie, -Math.cos(98 * Math.PI / 180));
    else assert.ok(padanie > 0.50 && padanie < 0.65);
    const b = sc.gracz.model.bodies[0], R = sc.gracz.model.D._refreshRot(b);
    blisko(R[2], nx); blisko(R[5], ny); blisko(R[8], 0);
    b.pos.z = z; // Na skraju stawiamy dokładnie środek masy. Ustawienie pozy umieszcza tam oś modelu.
    sc.wejscie.gora = true;
    sc.krok();
    assert.equal(sc.horyzont.t, pion);
    const poz = [cel.x, cel.y, z], u = { X: 0, Y: 0 }, kam = utworzKamere(1600, 900);
    const c = krokKamery(kam, { dt: DT, u, poza: poz, kule: [] });
    ustawKamerePlanety(c, k, [], new Float64Array(9), [0, 0, 0], poz, u, false, sc.horyzont.t);
    blisko(-(nx * c.przod[0] + ny * c.przod[1]), Math.cos(40 * Math.PI / 180));
    for (let i = 1; i < 60; i++) sc.krok();
    assert.ok(nx * b.vel.x + ny * b.vel.y > 60 && Math.abs(b.vel.z) < 1);
  }
});

for (const szer of szerokosci) test(`Home w locie z panoramy ${szer/1000} km kończy podróż przed bramą G0001 i nie przecina lądu`, async () => {
  const S = swiat('plaski', szer), { k, cel, kule } = S, sc = await scena(S), b = sc.gracz.model.bodies[0];
  assert.ok(sc.powrotDoPlaszczyzny().podroz);
  const p = punktPowrotu(cel, kule, cel);
  sc.naped.rozkaz('lec', { id: 'poziom', nazwa: 'Ring', ...p });
  let poprzedni = { ...b.pos };
  for (let i = 0; i < 100 / DT && !sc.naped.ostatniaPodroz; i++) {
    sc.krok();
    assert.ok(!przecinaLadRingu(poprzedni, b.pos, k));
    poprzedni = { ...b.pos };
  }
  assert.equal(sc.naped.ostatniaPodroz?.id, 'poziom', sc.naped.podroz?.etap);
  assert.ok(Math.hypot(b.pos.x - p.x, b.pos.y - p.y) < NAPED.przylot);
  assert.ok(Math.abs(b.pos.z) < NAPED.przylotZ + 10);
  assert.ok(Math.cos(sc.gracz.kurs() - p.kurs) > .99);
});

for (const ksztalt of ['plaski', 'ziemia', 'kosmos']) test(`Podróż znad Ziemi do celu „Ring Terra Novy” kończy się w miejscu startu próby ${ksztalt}`, async () => {
  const S = swiat(ksztalt), { cel, k } = S, sc = await scena(S), b = sc.gracz.model.bodies[0];
  const r = k.R + 147000, a = Math.atan2(cel.y, cel.x);
  const x = r * Math.cos(a), y = r * Math.sin(a), z = -35000;
  sc.gracz.ustawPoze(x, y, z, a, 0, 0, 0, orientacjaStartu(sc.planeta21, x, y, z, a));
  sc.naped.rozkaz('lec', { id: 'start', nazwa: 'Ring Terra Novy', ...cel });
  let poprzedni = { ...b.pos };
  for (let i = 0; i < 180 / DT && !sc.naped.ostatniaPodroz; i++) {
    sc.krok();
    assert.ok(!przecinaLadRingu(poprzedni, b.pos, k), `${sc.naped.podroz?.etap}, ${JSON.stringify(b.pos)}`);
    poprzedni = { ...b.pos };
  }
  assert.equal(sc.naped.ostatniaPodroz?.id, 'start', sc.naped.podroz?.etap);
  assert.ok(Math.hypot(b.pos.x - cel.x, b.pos.y - cel.y) < NAPED.przylot);
  assert.ok(Math.abs(b.pos.z - cel.z) < NAPED.przylotZ + 10);
  assert.ok(Math.cos(sc.gracz.kurs() - cel.kurs) > .99);
  if (ksztalt !== 'plaski') {
    // Po oddaniu sterów przez automat stabilizator obraca kadłub do lokalnego pionu.
    for (let i = 0; i < 3 / DT; i++) sc.krok();
    const R = sc.gracz.model.D._refreshRot(b), pion = ksztalt === 'kosmos' ? 1 : -1;
    assert.ok(pion * (R[2]*cel.x + R[5]*cel.y) > 0.999 * Math.hypot(cel.x, cel.y));
  }
});
