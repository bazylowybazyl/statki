// Gazowe olbrzymy: ciało bez gruntu w fizyce, profil chmur, faza doby i jeden graf marszu dla wszystkich planet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import '../src/3d/tsl/pamiecTypow.js';
import { CIALA_DUZE, zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { PLANETY_LOTU, miejsceLotu, tylkoDuzyUklad, ukladZLotem } from '../src/gra/planeta21/planetyLotu.js';
import { odczytHud } from '../src/gra/hud.js';
import { bary, stopnie } from '../src/gra/planeta21/wskazniki.js';
import { CIALA_LOTU, ORBITA, bezGruntu, osieGlobu } from '../src/game/planeta21/uklad.js';
import { powietrzeCiala } from '../src/game/planeta21/powietrzeCial.js';
import { teren } from '../src/game/planeta21/teren.js';
import { POLA, WEKTORY_PROFILU, naUniformy, pelnyProfil, swiatloWGlebi } from '../src/game/olbrzymy/profil.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { PRZEPLYWY } from '../src/3d/olbrzymy/przeplywy.js';
import { scenaOlbrzymow } from '../src/3d/olbrzymy/scena.js';
import { rytmOkien } from '../src/3d/olbrzymy/okno.js';
import { kierunekMapy, mapaNaGeografie } from '../src/game/olbrzymy/doba.js';
import { osPlanety } from '../src/data/osiePlanet.js';
import { kuleFizyki } from '../src/gra/naped/kule.js';
import { punktPrzyCiele } from '../src/okrety-szkielet/naped/trasa.js';
import { pylNadOlbrzymem } from '../src/gra/pyl/stanPylu.js';
import { daneModelu } from './helpers/aiScena.mjs';

const KATALOG = new URL('../src/game/olbrzymy/profile/', import.meta.url);
const PROFILE = [];
for (const plik of readdirSync(KATALOG)) PROFILE.push(...Object.values(await import(new URL(plik, KATALOG))));
const OLBRZYMY = Object.keys(CIALA_LOTU).filter(id => bezGruntu({ id }));

test('olbrzym ma promień widocznej kuli, wiersz lotu i powietrze sięgające w głąb', () => {
  assert.ok(OLBRZYMY.includes('jupiter'));
  for (const id of OLBRZYMY) {
    assert.equal(CIALA_LOTU[id].R, CIALA_DUZE[id].R, id);
    assert.ok(PLANETY_LOTU[id].duzy && PLANETY_LOTU[id].slonce, id);
    const p = h => powietrzeCiala({ id }, h, {});
    assert.ok(Math.abs(p(0).cis / 1e5 - 1) < 0.02, id + ': R leży na 1 barze');
    let dawne = Infinity;
    for (let h = -300000; h <= 190000; h += 5000) { const { cis, rho, temp } = p(h); assert.ok(cis > 0 && cis < dawne && rho > 0 && temp > 30, `${id} ${h}`); dawne = cis; }
  }
  const j = powietrzeCiala({ id: 'jupiter' }, -132000, {});
  assert.ok(Math.abs(j.cis / 1e5 - 22) < 0.1 && Math.abs(j.temp - 428) < 1, 'pomiar sondy Galileo');
});

test('profile: komplet liczb, literówka i zła długość rzucają błąd, światło tylko słabnie w głąb', () => {
  assert.ok(PROFILE.length >= 2);
  for (const p of PROFILE) {
    const w = pelnyProfil(p), u = naUniformy(w);
    assert.equal(u.length, 4 * WEKTORY_PROFILU);
    assert.equal(u[4 * POLA.gestosc[0] + POLA.gestosc[1]], Math.fround(w.pokrywa.gestosc), p.id);
    assert.ok(PRZEPLYWY[w.przeplyw], p.id);
    let dawne = [2, 2, 2];
    for (let h = 60; h > -200; h -= 5) { const s = swiatloWGlebi(w, h); s.forEach((x, i) => assert.ok(x >= 0 && x <= dawne[i] + 1e-9, `${p.id} ${h}`)); dawne = [...s]; }
  }
  assert.throws(() => pelnyProfil({ id: 'x', pokrywa: { gestosci: 1 } }), /nieznane pole pokrywa.gestosci/);
  assert.throws(() => pelnyProfil({ id: 'x', pokrywa: { wierzch: [1] } }), /ma mieć 2/);
  assert.throws(() => pelnyProfil({ id: 'x', chmury: {} }), /nieznane pole chmury/);
});

test('miejsce startu ma zadaną wysokość Słońca przy każdym ziarnie, a dawny układ olbrzyma nie bierze', () => {
  const m = new Float64Array(9);
  for (const id of OLBRZYMY) for (const seed of [0, 7, 21, 20261213, 99991]) {
    const u = zbudujDuzyUklad(seed, Object.keys(PLANETY_LOTU[id].tryby)[0]), k = u.ladowanie;
    osieGlobu(...miejsceLotu(k), m);
    const dx = u.SUN.x - k.x, dy = k.y - u.SUN.y;
    const wys = Math.asin((m[6] * dx + m[7] * dy) / Math.hypot(dx, dy)) * 180 / Math.PI;
    assert.ok(Math.abs(wys - PLANETY_LOTU[id].slonce[0]) < 0.01, `${id} ${seed}: ${wys}`);
  }
  assert.ok(tylkoDuzyUklad('jowisz') && !tylkoDuzyUklad('mars'));
  assert.equal(ukladZLotem(0, 10, 'jowisz'), null);
});

test('mapa olbrzyma stoi w osi planety: ten sam biegun co u kuli i pierścieni, start i punkty mapy zgodne z fizyką', () => {
  for (const seed of [0, 21, 20261213]) for (const id of OLBRZYMY) {
    const u = zbudujDuzyUklad(seed, Object.keys(PLANETY_LOTU[id].tryby)[0]), k = u.ladowanie, M = k.bazaMapy, p = u.planets.find(c => c.id === id);
    const kol = i => M.slice(3 * i, 3 * i + 3), il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) assert.ok(Math.abs(il(kol(i), kol(j)) - (i === j ? 1 : 0)) < 1e-12, id);
    const q = new THREE.Matrix4().makeBasis(...[0, 1, 2].map(i => new THREE.Vector3(...kol(i))));
    assert.ok(Math.abs(q.determinant() - 1) < 1e-12, id + ': bez odbicia');
    const os = p.pierscienie?.n ?? osPlanety(id, u.SUN.x - k.x, k.y - u.SUN.y);
    if (os) for (let i = 0; i < 3; i++) assert.ok(Math.abs(kol(1)[i] - os[i]) < 1e-12, `${id}: oś`);
    else assert.equal(id, 'jupiter', 'planeta bez osi to tylko Jowisz');
    // Punkt mapy: ta sama prosta z fizyki (`geografia`) i z obrazu.
    const m = new Float64Array(9), d = kierunekMapy(k, 1.1, -0.4);
    osieGlobu(...mapaNaGeografie(k, 1.1, -0.4), m);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(m[6 + i] - d[i]) < 1e-12, id);
  }
  assert.ok(pylNadOlbrzymem({ gaz: true, h: 20000 }) === 0 && pylNadOlbrzymem({ gaz: true, h: 141000 }) === 1 && pylNadOlbrzymem({ h: 100 }) === 1 && pylNadOlbrzymem(null) === 1);
});

test('TRAVEL TO do każdego olbrzyma kończy się tuż nad strefą lotu, w dzień, skądkolwiek leci okręt', () => {
  for (const seed of [0, 21, 20261213]) {
    const u = zbudujDuzyUklad(seed), kule = kuleFizyki(u, { X: 0, Y: 0 }), S = kule.find(k => k.id === 'sun');
    for (const id of OLBRZYMY) for (const skad of kule.filter(k => k.id !== id)) {
      const k = kule.find(q => q.id === id), p = punktPrzyCiele(k, skad), v = [p.x - k.x, p.y - k.y, p.z], r = Math.hypot(...v), s = [S.x - k.x, S.y - k.y, 0];
      assert.ok(r - k.R > ORBITA && r - k.R < ORBITA + 20000, `${id} z ${skad.id}: ${r - k.R}`);
      const wys = Math.asin(Math.min(1, (v[0] * s[0] + v[1] * s[1]) / r / Math.hypot(...s))) * 180 / Math.PI;
      assert.ok(wys > 15, `${id} z ${skad.id}: Słońce ${wys}`);
    }
  }
});

test('okręt schodzi z orbity głęboko pod 1 bar i wraca, bez gruntu, wody i wykopu', async () => {
  const id = 'jupiter', R = CIALA_LOTU[id].R, pole = { gaz: true, R, profil: null }, atlas = await daneModelu('atlas');
  assert.ok(teren(pole, 1, 0.2, {}).h < -1e6);
  const sc = new ScenaSzkieletu({ atlas }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  const strefa = sc.planeta21 = strefaPlanety({ x: 0, y: 0, R, id }, pole), a = strefa.stan, m = new Float64Array(9);
  osieGlobu(0.4, -0.3, m);
  const xyz = m.slice(6).map(v => v * (R + ORBITA - 60000));
  sc.gracz.ustawPoze(...xyz, Math.PI / 2, 0, 0, 0, orientacjaStartu(strefa, ...xyz, Math.PI / 2));
  sc.krok();
  Object.assign(sc.wejscie, { dol: true, dopalacz: true });
  let n = 0;
  for (; n < 6000 && a.h > -40000; n++) sc.krok();
  assert.ok(a.h <= -40000 && !a.naGruncie && !a.rozbity && !a.wbity && !strefa.osrodek, `h ${a.h} po ${n} krokach`);
  assert.equal(odczytHud(null, null, 0, a).z, Math.round(a.h), 'wysokość w HUD liczy się od 1 bara, nie od dna');
  assert.ok(a.cis > 3e5 && a.temp > 230 && Object.values(a).every(v => typeof v !== 'number' || Number.isFinite(v)));
  Object.assign(sc.wejscie, { dol: false, gora: true });
  for (n = 0; n < 6000 && a.h < 30000; n++) sc.krok();
  assert.ok(a.h >= 30000 && !a.rozbity, 'powrót nad chmury');
});

test('panel: ciśnienie w barach i temperatura w stopniach', () => {
  assert.deepEqual([500, 43000, 1e5, 2.2e6].map(bary), ['<0,01 bar', '0,43 bar', '1,0 bar', '22,0 bar']);
  assert.deepEqual([166, 428].map(stopnie), ['−107°C', '155°C']);
});

test('okna pod kamerą: wypiek po ruchu i po czasie, najwyżej jedno naraz, w bezruchu spokój', () => {
  const r = rytmOkien(14157.5);
  assert.deepEqual([r.wybierz(1, 0.2, 50, 0), r.wybierz(1, 0.2, 50, 0), r.wybierz(1, 0.2, 50, 0)], [1, 0, -1], 'najpierw dalekie: jego wysokości czyta cień bliskiego');
  assert.equal(r.wybierz(1, 0.2, 50, 0.01), -1);
  assert.deepEqual([r.wybierz(1, 0.2, 50, 0.6), r.wybierz(1, 0.2, 50, 0.6)].sort(), [0, 1], 'po dalekim od razu bliskie');
  assert.equal(r.wybierz(1 + 12 / 14157.5, 0.2, 50, 0.02), 0, '12 km ruchu przesuwa bliskie okno');
  assert.ok(r.zasieg(50) < r.zasieg(1500) && r.zasieg(1900) <= 1.6);
});

// Shadery bez karty: atrapa kuli z uniformami przepływu.
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
const kula = klucze => ({ uniforms: { ...Object.fromEntries(klucze.map(k => [k, { value: new THREE.Vector4(0, 9, 1, 1) }])),
  dayTexture: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }, uBrightness: { value: 0.92 }, uSunIntensity: { value: 0.92 },
  uHazeBeta: { value: new THREE.Vector3(0.1, 0.2, 0.3) }, uHazeStrength: { value: 0.3 } } });
const wgsl = o => { const b = renderer.backend.createNodeBuilder(o, renderer); b.build(); return b.computeShader; };

test('marsz, mgła i cień to jeden graf: druga planeta i drugi profil nie zmieniają shadera, zasoby mieszczą się w limitach', () => {
  const s = scenaOlbrzymow({}), wspolne = () => [s.jadra.marsz, s.jadra.mgla, s.jadra.swiatlo].map(wgsl);
  const klucze = id => Object.keys(PRZEPLYWY[id].model.uniformKeys);
  s.dodajPlanete('jupiter', { profil: PROFILE.find(p => p.id === 'jupiter'), R: 14157.5, cialo: kula(klucze('jupiter')), przeplyw: PRZEPLYWY.jupiter });
  s.wczytaj('jupiter');
  const przed = wspolne(), wersja = s.jadra.marsz.version;
  s.dodajPlanete('saturn', { profil: { ...PROFILE.find(p => p.id === 'proba'), przeplyw: 'saturn' }, R: 13321, cialo: kula(klucze('saturn')), przeplyw: PRZEPLYWY.saturn });
  s.wczytaj('saturn');
  assert.equal(s.uniformy.R.value, 13321);
  assert.deepEqual(wspolne(), przed);
  assert.equal(s.jadra.marsz.version, wersja);
  // Lodowe z osią, pierścieniami i wysokimi chmurami. Zwolnienie planety bez danych nie rusza tej, nad którą się leci.
  for (const id of ['uran', 'neptun']) {
    const c = kula(klucze(id));
    c.uniforms.specularTexture = { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) };
    c.uniforms.uPierscien = { value: new THREE.Vector4(1.5, 2, 0.01, 1) };
    c.uniforms.pierscienTexture = { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) };
    s.dodajPlanete(id, { profil: PROFILE.find(p => p.przeplyw === id), R: 10000, cialo: c, przeplyw: PRZEPLYWY[id] });
    s.wczytaj(id);
    s.zwolnij('jupiter');
    assert.equal(s.profil().przeplyw, id);
    assert.deepEqual(wspolne(), przed, id);
  }
  for (const kod of [...przed, ...s.jadra.okna().map(wgsl)]) {
    assert.ok((kod.match(/var \w+ : sampler/g) ?? []).length <= 16);
    assert.ok((kod.match(/var<uniform>/g) ?? []).length <= 12);
    assert.ok((kod.match(/var \w+ : texture_(?!storage)/g) ?? []).length <= 16);
  }
});

test('moduły profilu są czyste: bez three, strony i okna', () => {
  for (const plik of ['profil.js', 'doba.js', ...readdirSync(KATALOG).map(p => 'profile/' + p)]) {
    const kod = readFileSync(new URL('../src/game/olbrzymy/' + plik, import.meta.url), 'utf8');
    assert.ok(!/from 'three|\bwindow\.|\bdocument\./.test(kod), plik);
  }
});

test('Neptun: ciemna plama otwiera pokrywę, wysokie chmury i włókna z grafu kuli wchodzą do okna, reszta planet ma je wyłączone', async () => {
  const { PROFIL_NEPTUNA } = await import('../src/game/olbrzymy/profile/neptun.js'), { PRZEPLYWY } = await import('../src/3d/olbrzymy/przeplywy.js');
  const { NEPTUN_ATMOSFERA } = await import('../src/data/neptunAtmosfera.js'), { PLANETY_LOTU } = await import('../src/gra/planeta21/planetyLotu.js');
  const p = pelnyProfil(PROFIL_NEPTUNA), u = naUniformy(p), pole = n => u[POLA[n][0] * 4 + POLA[n][1]];
  assert.ok(pole('otwarcieWiru') === 1 && pole('krycie4') === 1 && pole('spod4') < pole('wierzch4'));
  assert.ok(p.pietra[0].wierzch < p.pokrywa.wierzch[0] - 20, 'pod plamą jest wyraźnie niżej');
  assert.equal(naUniformy(pelnyProfil({ id: 'x' }))[POLA.otwarcieWiru[0] * 4 + POLA.otwarcieWiru[1]], 0);
  assert.ok(PRZEPLYWY.neptun.wlokna > 0);
  for (const id of ['jupiter', 'saturn', 'uran']) assert.ok(!PRZEPLYWY[id].wlokna, id);
  // start leży na brzegu Wielkiej Ciemnej Plamy
  const W = NEPTUN_ATMOSFERA.wiry[0], [E, N] = PLANETY_LOTU.neptune.start, ro = Math.hypot((E + 180 - W.u) / W.a, (N - W.lat) / W.b);
  assert.ok(ro > 0.8 && ro < 1.25, `ro ${ro}`);
});
