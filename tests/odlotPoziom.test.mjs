// Odlot z planety i poziom walki (reguła `poziom-walki`): R prowadzi od planety z każdej szerokości, na granicy
// strefy lotu nic nie ścina prędkości, bitwa z dala od płaszczyzny ringu toczy się na wysokości gracza, a Home odwozi okręt z powrotem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CIALA_LOTU, KRES, LOT_LOKALNY, bazaLotu, horyzontZWysokosci } from '../src/game/planeta21/uklad.js';
import { HORYZONT, krokHoryzontu, nowyHoryzont, zerujHoryzont } from '../src/okrety-szkielet/horyzont.js';
import { POZIOM, krokPoziomu, poziomOkretu, zerujPoziom } from '../src/okrety-szkielet/poziom.js';
import { PION, krokLotu, pedOdlotu, utworzLot, wejscieLotu } from '../src/okrety-szkielet/lot.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { TRASA, punktPowrotu } from '../src/okrety-szkielet/naped/trasa.js';
import { NAPED } from '../src/okrety-szkielet/naped/automat.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { ScenaSzkieletu, LOT_3D } from '../src/okrety-szkielet/scena.js';
import { zbierzKrok, zastosujKrok } from '../src/okrety-szkielet/migawka.js';
import { AI_OKRETOW } from '../src/data/aiOkretow.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { celePodrozy, kuleFizyki } from '../src/gra/naped/kule.js';
import { ustawKamerePlanety } from '../src/gra/planeta21/modul.js';
import { daneModelu, scenaAi } from './helpers/aiScena.mjs';

const DT = 1 / 60, RAD = Math.PI / 180, R = CIALA_LOTU.earth.R, OKRET = 'supercapital-tn';
const dl = (v) => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
const k = { x: 0, y: 0, R, id: 'earth' };
const punkt = (szer, h) => ({ x: (R + h) * Math.cos(szer * RAD), y: 0, z: (R + h) * Math.sin(szer * RAD) });

/** Aquila nad Ziemią na szerokości `szer`, `h` metrów nad gruntem, już w locie od planety z prędkością `v`. */
async function nadZiemia(szer, h, v = 0, opcje = {}) {
  const sc = new ScenaSzkieletu({ [OKRET]: await daneModelu(OKRET) }, { gracz: OKRET, kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', ...opcje });
  // pole bez gruntu wystarcza: loty zaczynają się nad atmosferą
  const p = sc.planeta21 = strefaPlanety({ ...k }, { R, w: 2, h: 2, profil: { regolit: false } }), q = punkt(szer, h), r = R + h;
  sc.gracz.ustawPoze(q.x, q.y, q.z, Math.PI / 2, v * q.x / r, 0, v * q.z / r, orientacjaStartu(p, q.x, q.y, q.z, Math.PI / 2));
  const b = sc.gracz.model.bodies[0];
  const od = () => (b.pos.x * b.vel.x + b.pos.y * b.vel.y + b.pos.z * b.vel.z) / dl(b.pos);
  let skok = 0;
  const lec = (s) => { for (let i = 0; i < s * 60; i++) { const { x, y, z } = b.vel; sc.krok(); skok = Math.max(skok, dl({ x: b.vel.x - x, y: b.vel.y - y, z: b.vel.z - z })); } };
  return { sc, p, b, lec, od, h: () => dl(b.pos) - R, skok: () => skok };
}

test('R trzymane od 45° S, 45° N i spod bieguna prowadzi od planety daleko za strefę lotu, bez skoku prędkości', async () => {
  for (const szer of [-45, 45, -89, 0]) {
    const S = await nadZiemia(szer, 290000, 5000);
    S.sc.wejscie.gora = S.sc.wejscie.dopalacz = true;
    S.lec(12);
    assert.ok(S.h() > KRES + 35000, `${szer}°: ${(S.h() / 1000).toFixed(0)} km`);
    assert.ok(S.od() > 4950, `${szer}°: od planety ${S.od().toFixed(0)} m/s`);
    assert.ok(S.skok() < 10, `${szer}°: ${S.skok().toFixed(1)} m/s w jednym kroku`);
    assert.equal(S.sc.horyzont.t, 1, 'dopóki R jest trzymane, góra się nie zmienia');
  }
});

test('puszczone R: okręt hamuje, a horyzont obraca się powoli do poziomu kosmosu razem z kadłubem', async () => {
  const S = await nadZiemia(-45, 290000, 4000), { sc, b } = S;
  sc.wejscie.gora = sc.wejscie.dopalacz = true; S.lec(6);
  sc.wejscie.gora = sc.wejscie.dopalacz = false;
  let obrot = 0, t = 0;
  for (; t < 40 && sc.horyzont.t > 0; t += DT) { S.lec(DT); obrot = Math.max(obrot, dl(b.angVel)); }
  assert.ok(t > 8 && t < 25, `obrót trwał ${t.toFixed(1)} s`);
  assert.ok(obrot < 1.5 * HORYZONT.tempo, `najszybciej ${(obrot / RAD).toFixed(0)}°/s`);
  S.lec(6);
  const M = sc.gracz.model.D._refreshRot(b);
  assert.ok(M[8] > 0.999, 'kadłub w poziomie kosmosu');
  assert.ok(!sc.planeta21.aktywna && S.h() > KRES && S.skok() < 12, `skok prędkości ${S.skok().toFixed(1)}`);
});

test('dziób w górę i W: za strefą okręt leci prosto z tą samą prędkością, puszczony gaz ją wytraca, S hamuje', async () => {
  const S = await nadZiemia(-45, 141000), { sc, p, b } = S;
  sc.wejscie.dziobGora = true; while (p.stan.kat < 65 * RAD) S.lec(DT);
  sc.wejscie.dziobGora = false; sc.wejscie.naprzod = sc.wejscie.dopalacz = true;
  S.lec(40);
  const v = dl(b.vel), kier = [b.vel.x / v, b.vel.y / v, b.vel.z / v];
  assert.ok(v > 4900);
  S.lec(22);
  const v2 = dl(b.vel);
  assert.ok(!p.aktywna && Math.abs(v2 - v) < 40, `${v.toFixed(0)} → ${v2.toFixed(0)} m/s`);
  assert.ok((b.vel.x * kier[0] + b.vel.y * kier[1] + b.vel.z * kier[2]) / v2 > 0.999, 'obrót horyzontu nie skręca toru');
  sc.wejscie.naprzod = sc.wejscie.dopalacz = false; S.lec(5);
  assert.ok(dl(b.vel) < v2 - 1000 && dl(b.vel) > v2 - 3000, `po 5 s ${dl(b.vel).toFixed(0)} m/s`);
  assert.ok(S.skok() < 12);
});

test('lot ku planecie dziobem i W z kosmosu: okręt wchodzi w strefę prosto, bez zatrzymania na granicy', async () => {
  const S = await nadZiemia(-45, 330000), { sc, p, b } = S, r = dl(b.pos);
  // dziób prosto w planetę, dach dowolny
  const n = [-b.pos.x / r, 0, -b.pos.z / r], l = [0, 1, 0], d = [-n[2], 0, n[0]];
  sc.gracz.ustawPoze(b.pos.x, b.pos.y, b.pos.z, 0, 400 * n[0], 0, 400 * n[2], Float64Array.of(n[0], l[0], d[0], n[1], l[1], d[1], n[2], l[2], d[2]));
  sc.lot.zadanyKat = Math.asin(n[2]); zerujHoryzont(sc.horyzont);
  sc.wejscie.naprzod = true; S.lec(90);
  assert.ok(p.aktywna && S.h() < 265000, `${(S.h() / 1000).toFixed(0)} km`);
  assert.ok(S.od() < -900, `ku planecie ${(-S.od()).toFixed(0)} m/s`);
  assert.equal(sc.horyzont.t, 1); assert.ok(S.skok() < 14, `skok ${S.skok().toFixed(1)}`);
});

test('horyzont: do 295 km planety, wyżej kosmosu, w skoku szybko, a przestawiony okręt dostaje go od razu', () => {
  const H = nowyHoryzont(), krok = (szer, h, trzyma, skok, n) => { for (let i = 0; i < n; i++) krokHoryzontu(H, k, punkt(szer, h), trzyma, skok, DT); return H.t; };
  assert.equal(krok(-60, 200000, false, false, 1), 1);
  assert.equal(krok(-60, KRES + 1000, true, false, 600), 1, 'R trzyma horyzont planety');
  const po1s = krok(-60, KRES + 1000, false, false, 60);
  assert.ok(po1s > 0.9 && po1s < 1);
  assert.equal(krok(-60, KRES + 1000, false, true, Math.ceil(HORYZONT.wSkoku * 60)), 0);
  assert.equal(H.k, null);
  // dolot skokiem: horyzont idzie za wysokością, więc nad atmosferą jest już pełny
  assert.equal(krok(-60, LOT_LOKALNY, false, true, 1), 1);
  zerujHoryzont(H); assert.equal(krok(-60, KRES + 5000, false, false, 1), 0);
  // R trzymane bardzo daleko od planety nie zatrzymuje obrotu na zawsze
  zerujHoryzont(H); krok(10, 200000, false, false, 1);
  assert.ok(krok(10, HORYZONT.daleko + 1000, true, false, 60) < 1);
  const a = new Float64Array(9), c = new Float64Array(9), q = punkt(30, 235000);
  bazaLotu(q.x, q.y, q.z, R, a); bazaLotu(q.x, q.y, q.z, R, c, horyzontZWysokosci(235000));
  assert.deepEqual(a, c, 'bez podanego udziału liczy się z wysokości, jak dotąd');
});

test('model lotu: pion szybszy niż dysze nie jest cięty, a zwykłe limity zostają', () => {
  const s = utworzLot({ x: 0, y: 0, z: 1000, kurs: 0 }), w = wejscieLotu();
  w.gora = true; s.vz = 2000; krokLotu(s, w, DT); assert.equal(s.vz, 2000);
  w.gora = false; w.dol = true; krokLotu(s, w, DT); assert.ok(Math.abs(s.vz - (2000 - PION.trzymaj * DT)) < 1e-9);
  s.vz = 0; w.dol = false; w.gora = true; for (let i = 0; i < 200; i++) { s.z = 1000; krokLotu(s, w, DT); }
  assert.equal(s.vz, PION.maks);
  const q = { ped: 4000, vx: 4000, vy: 0, vz: 0, spec: { maxSpeed: 600 } };
  pedOdlotu(q, 4000, true, DT); assert.equal(q.ped, 4000);
  pedOdlotu(q, 1000, true, DT); assert.ok(q.ped < 1100, 'zderzenie odbiera pęd');
  q.ped = 4000; pedOdlotu(q, 4000, false, DT); assert.equal(q.pedPoziom, 4000 - PION.trzymaj * DT);
  pedOdlotu(q, 500, false, DT); assert.equal(q.ped, 0);
});

test('poziom walki: przy ringu stoi, dalej idzie za graczem płynnie, wraca z zapasem, a daleka podróż go przestawia', () => {
  const b = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } }, sc = { zStartu: 0, gracz: { zniszczony: false, model: { bodies: [b] } }, ring: null };
  const na = (z, n = 1) => { b.pos.z = z; for (let i = 0; i < n; i++) krokPoziomu(sc, DT); return sc.poziom; };
  zerujPoziom(sc);
  assert.equal(na(990, 60), 0);
  const po = na(1200); assert.ok(po > 0 && po < 10, 'bez skoku');
  assert.equal(na(1200, 600), 1200);
  assert.equal(na(900, 600), 900, 'wraca dopiero poniżej 800');
  assert.equal(na(700, 600), 0);
  assert.equal(na(-4.6e6), -4.6e6);
  sc.ring = { _wPasie: () => true }; assert.equal(na(3000), 0, 'nad pokładem ringu poziomem zostaje ring');
  // okręt daleko od gracza trzyma swój poziom
  const ok = { model: { bodies: [{ pos: { x: 0, y: 0, z: 30 } }] } }, A = { poziom: NaN };
  sc.poziom = b.pos.z = -4.6e6; assert.equal(poziomOkretu(sc, ok, A), 0);
  ok.model.bodies[0].pos.z = b.pos.z + POZIOM.spotkanie / 2; assert.equal(poziomOkretu(sc, ok, A), sc.poziom);
  assert.equal(LOT_3D.granicaZ, POZIOM.granica);
});

test('wróg 5000 km od płaszczyzny ringu walczy na wysokości gracza i wznosi się za nim', async () => {
  const sc = await scenaAi('atlas', []), g = sc.gracz, Z = 5e6;
  g.ustawPoze(0, 0, Z, 0);
  const id = sc.dodajOkret('bellator', { x: 5000, y: 0, z: Z - 700, kurs: Math.PI, strona: 'piraci', ai: true }), w = sc.okrety.find((o) => o.id === id);
  const dz = () => w.model.bodies[0].pos.z - g.model.bodies[0].pos.z;
  for (let i = 0; i < 60 * 10; i++) sc.krok();
  assert.ok(Math.abs(dz() - AI_OKRETOW.nadCelem) < 120, `na wejściu ${dz().toFixed(0)} j. od gracza`);
  sc.wejscie.gora = true; for (let i = 0; i < 60 * 10; i++) sc.krok();
  sc.wejscie.gora = false; for (let i = 0; i < 60 * 10; i++) sc.krok();
  assert.ok(g.model.bodies[0].pos.z > Z + 2000, 'gracz nie ma już ściany');
  assert.ok(Math.abs(dz() - AI_OKRETOW.nadCelem) < 150, `po wzniesieniu ${dz().toFixed(0)} j. od gracza`);
});

test('Home: punkt powrotu przy planecie ringu to jego brama, gdzie indziej płaszczyzna orbit poza ciałami', () => {
  const uklad = zbudujDuzyUklad(20261213), u = { X: 0, Y: 0 }, kule = kuleFizyki(uklad, u), Z = kule.find((q) => q.id === 'earth'), M = kule.find((q) => q.id === 'mars');
  const port = celePodrozy(uklad, u).find((c) => c.id === 'start').punkt;
  const a = punktPowrotu({ x: Z.x + 4e6, y: Z.y, z: -4.8e6 }, kule, port);
  assert.ok(a.port && a.x === port.x && a.kurs === port.kurs);
  const c = punktPowrotu({ x: M.x + 1e6, y: M.y, z: 3.6e6 }, kule, port);
  assert.ok(!c.port && c.z === 0 && Math.abs(Math.hypot(c.x - M.x, c.y - M.y) - M.rOmin - TRASA.odstepDolotu) < 1);
  assert.deepEqual(punktPowrotu({ x: 1e12, y: 5, z: 9e4 }, kule, port), { x: 1e12, y: 5, z: 0 }, 'w pustce prosto w dół');
});

test('Home znad 45° S Ziemi: podróż kończy się przy bramie ringu w poziomie; blisko płaszczyzny prowadzą dysze', async () => {
  const S = await nadZiemia(-45, 330000), { sc, b } = S, uklad = zbudujDuzyUklad(20261213), E = uklad.planets.find((p) => p.id === 'earth'), u = { X: E.x, Y: -E.y };
  const kule = kuleFizyki(uklad, u), port = celePodrozy(uklad, u).find((c) => c.id === 'start').punkt;
  sc.naped = utworzNapedSceny(sc); sc.naped.rozkaz('kule', kule, null, { skala: uklad.skalaOrbit });
  assert.deepEqual(sc.powrotDoPlaszczyzny(), { wl: true, powod: '', podroz: true });
  sc.naped.rozkaz('lec', { id: 'poziom', nazwa: 'Ring', ...punktPowrotu({ x: b.pos.x, y: b.pos.y, z: b.pos.z }, kule, port) });
  let t = 0; while (t < 120 && (sc.naped.podroz || t < 0.1)) { sc.krok(); t += DT; }
  assert.ok(sc.naped.ostatniaPodroz && t < 60, `etap ${sc.naped.podroz?.etap}, ${t.toFixed(0)} s`);
  assert.ok(Math.hypot(b.pos.x - port.x, b.pos.y - port.y) < NAPED.przylot && Math.abs(b.pos.z) < NAPED.przylotZ + 10);
  assert.equal(sc.powrotDoPlaszczyzny().podroz, undefined); assert.ok(sc.powrotPlaszczyzny);
});

test('migawka niesie poziom i horyzont, a kamera obraca się tym samym horyzontem co stery', async () => {
  const S = await nadZiemia(-45, 290000, 4000), { sc, b } = S;
  sc.wejscie.gora = true; S.lec(6); sc.wejscie.gora = false; S.lec(5);
  const m = zbierzKrok(sc, DT);
  assert.deepEqual(m.horyzont, { id: 'earth', t: sc.horyzont.t }); assert.equal(m.poziom, sc.poziom);
  assert.ok(m.horyzont.t > 0 && m.horyzont.t < 1 && S.h() > KRES);
  const L = new ScenaSzkieletu({ [OKRET]: await daneModelu(OKRET) }, { gracz: OKRET, kukly: [], szkielet: 'rzadki', masy: 'gra', lustro: true });
  zastosujKrok(L, m); assert.equal(L.poziom, sc.poziom); assert.equal(L.horyzontStan.t, sc.horyzont.t);
  const baza = new Float64Array(9), poz = [b.pos.x, b.pos.y, b.pos.z];
  const kam = () => ({ cel: poz.slice(), przod: [0, 0, -1], prawo: [1, 0, 0], gora: [0, 1, 0], position: { x: 0, y: 0, z: 0 }, quaternion: { set() {} }, odleglosc: 1000, fov: 50, viewW: 1600, viewH: 900, zoom: 0.2 });
  const c = kam(); ustawKamerePlanety(c, k, [], baza, new Float64Array(3), poz, { X: 0, Y: 0 }, true, L.horyzontStan.t);
  const pion = [-c.przod[0], -c.przod[1], -c.przod[2]], P = sc.planeta21.baza;
  bazaLotu(...poz, R, P, sc.horyzont.t);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(pion[i] - P[6 + i]) < 1e-9, 'pion kamery = pion sterów');
  const d = kam(); ustawKamerePlanety(d, k, [], baza, new Float64Array(3), poz, { X: 0, Y: 0 }, true, 0);
  assert.deepEqual(d.przod, [0, 0, -1], 'po obrocie poza strefą kamera zostaje w poziomie kosmosu');
});
