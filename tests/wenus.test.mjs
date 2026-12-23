// Wenus: grunt z pomiaru Magellana, lawa zamiast wody i roślin, lot i lądowanie w gęstym powietrzu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { mozeBycZielono, probka } from '../src/game/planeta21/pole.js';
import { poleRegolitu } from '../src/game/planeta21/regolit.js';
import { faldaLawy, jezoryLawy, profilKopuly } from '../src/game/planeta21/lawa.js';
import { PROFIL_WENUS, PROFIL_WENUS_PRZERWY } from '../src/game/planeta21/profilWenus.js';
import { gestoscOdczuwalna, oporPrzyGruncie, powietrzeCiala } from '../src/game/planeta21/powietrzeCial.js';
import { lonSiatki } from '../src/game/planeta21/marsDane.js';
import { CIALA_LOTU, KRES, ORBITA, osieGlobu } from '../src/game/planeta21/uklad.js';
import { PLANETY_LOTU, ukladZLotem, ustawWyglad } from '../src/gra/planeta21/planetyLotu.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { celePodrozy } from '../src/gra/naped/kule.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { czyWoda } from '../src/okrety-szkielet/przyziemienie.js';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { daneModelu } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';

const RAD = Math.PI / 180, W = CIALA_LOTU.venus;
let pole;
const wenus = () => pole ??= (() => {
  const b = gunzipSync(readFileSync(new URL('../public/assets/planety/solar/venus/venus_lot.bin', import.meta.url)));
  return poleRegolitu(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), W, PROFIL_WENUS);
})();

test('kształty lawy są ciągłe, a jęzory i kopuły mają rozsądną wysokość', () => {
  const { lawa } = PROFIL_WENUS.regolit;
  for (let n = -1.2; n < 1.2; n += 0.001) {
    assert.ok(Math.abs(jezoryLawy(lawa, n + 0.001) - jezoryLawy(lawa, n)) < 2);
    assert.ok(Math.abs(faldaLawy(n + 0.001, 1) - faldaLawy(n, 1)) < 0.004);
    assert.equal(faldaLawy(n, 0), n);
  }
  for (const los of [0, 0.4, 0.58, 1]) for (let t = 0; t < 1.75; t += 0.002) {
    const z = profilKopuly(t, los);
    assert.ok(z > -0.01 && z < 0.21 && Math.abs(profilKopuly(t + 0.002, los) - z) < 0.004, `${los} ${t}: ${z}`);
  }
  assert.ok(Math.abs(profilKopuly(1.75, 0)) < 1e-9 && Math.abs(profilKopuly(1.75, 1)) < 1e-9);
  // Oktawy, z których składa się lawa, liczy pętla fal.
  const { od, do: kres } = PROFIL_WENUS.regolit.fale;
  for (const [i] of [...lawa.wagi, ...lawa.faldy]) assert.ok(i >= od && i <= kres);
});

test('profile to same liczby, a oba warianty chmur różnią się tylko lukami', () => {
  assert.deepEqual(structuredClone(PROFIL_WENUS), PROFIL_WENUS);
  const { luki, ...reszta } = PROFIL_WENUS_PRZERWY.oslona;
  assert.ok(luki[0] < luki[1]);
  assert.deepEqual({ ...reszta, srednia: 0 }, { ...PROFIL_WENUS.oslona, srednia: 0 });
  const k = { id: 'venus' };
  for (const { wartosc } of PLANETY_LOTU.venus.wyglad.opcje) {
    ustawWyglad(k, wartosc);
    assert.equal(k.wyglad, wartosc);
    for (const plik of Object.values(k.mapyGruntu ?? {})) assert.ok(existsSync(new URL('../public/' + plik, import.meta.url)), plik);
  }
});

test('grunt: prawdziwe wysokości, sucho, bez roślin, bez uskoków', () => {
  const p = wenus(), s = {};
  // Maxwell Montes ok. 11 km, Lakshmi Planum ok. 3–4,5 km, równiny blisko poziomu odniesienia, kanion Diany pod nim.
  for (const [E, N, od, dokad] of [[3, 64.5, 6500, 11200], [-32.3, 69.2, 2200, 4600], [0, 45, -1500, 800], [155, -14.8, -3800, -200]]) {
    const h = probka(p, lonSiatki(E), N * RAD, s).h - W.poziom;
    assert.ok(h > od && h < dokad, `${E} ${N}: ${h}`);
    assert.ok(!czyWoda(s) && !mozeBycZielono(p, lonSiatki(E), N * RAD) && s.sucho);
  }
  for (let i = 0; i < 4000; i++) {
    const lon = i * 2.399, lat = Math.asin((i * 0.618) % 1 * 1.9 - 0.95), a = probka(p, lon, lat, s).h;
    assert.ok(a > -100 && a < W.szczyt, `${a}`);
    assert.ok(Math.abs(a - probka(p, lon + 0.5 / (p.R * Math.cos(lat)), lat, s).h) < 1.6, `uskok ${i}`);
    assert.ok(Object.values(s).every(v => typeof v !== 'number' || Number.isFinite(v)));
  }
});

test('gęste powietrze: odczuwalna gęstość rośnie powoli, a poniżej ziemskiej zostaje prawdziwa', () => {
  for (const r of [0, 0.3, 1.225, 1.4]) assert.equal(gestoscOdczuwalna(r), r);
  let z = 1.4;
  for (let r = 1.45; r < 80; r += 0.05) { const n = gestoscOdczuwalna(r); assert.ok(n > z && n < r); z = n; }
  assert.ok(z < 6, `${z}`);
  assert.ok(powietrzeCiala({ id: 'venus' }, W.poziom, {}).rho > 60);
  assert.equal(oporPrzyGruncie({ id: 'luna' }), 0);
  assert.equal(oporPrzyGruncie({ id: 'mars' }), 1);
  assert.ok(oporPrzyGruncie({ id: 'venus' }) > 3 && oporPrzyGruncie({ id: 'venus' }) < 6);
});

test('Wenus stoi w obu układach z miejscem na lot, jest jednym celem podróży', () => {
  for (const seed of [undefined, 0, 21]) for (const tryb of ['wenus', 'wenusSol']) {
    for (const u of [ukladZLotem(seed, 1, tryb), zbudujDuzyUklad(seed, tryb)]) {
      const k = u.duzy ? u.planets.find(c => c.id === 'venus').ladowanie : u.ladowanie;
      assert.equal(k.R, W.R);
      for (const c of [u.SUN, ...u.planets]) if (c.id !== 'venus') assert.ok(Math.hypot(c.x - k.x, c.y - k.y) > k.R + KRES, c.id);
      assert.equal(celePodrozy(u).filter(c => c.id === 'venus').length, 1);
    }
  }
});

// Zejście z orbity na trzymanym F, postój i powrót nad strefę. Dwa okręty, bo Atlas ma zniknąć z gry.
for (const [nazwa, okret, E, N] of [['Lakshmi (Ishtar Terra)', 'supercapital-tn', ...PLANETY_LOTU.venus.start], ['równina lawowa', 'supercapital-tn', 0, 45], ['Lakshmi (Ishtar Terra)', 'atlas', ...PLANETY_LOTU.venus.start]])
  test(`${okret} ląduje: ${nazwa}, i wraca na orbitę`, DLUGI, async () => {
    const p = wenus(), dane = await daneModelu(okret);
    const sc = new ScenaSzkieletu({ [okret]: dane }, { gracz: okret, kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
    const strefa = sc.planeta21 = strefaPlanety({ x: 0, y: 0, R: p.R, id: 'venus' }, p), a = strefa.stan, m = new Float64Array(9);
    osieGlobu(lonSiatki(E), N * RAD, m);
    const xyz = m.slice(6).map(v => v * (p.R + ORBITA + 6000));
    sc.gracz.ustawPoze(...xyz, Math.PI / 2, 0, 0, 0, orientacjaStartu(strefa, ...xyz, Math.PI / 2));
    sc.krok();
    sc.wejscie.dol = sc.wejscie.dopalacz = true;
    let i = 0;
    for (; i < 15000 && !a.naGruncie && !a.rozbity; i++) sc.krok();
    assert.ok(a.naGruncie && !a.rozbity && !a.twardo && !a.woda, `${a.powod} po ${i / 60} s`);
    assert.ok(i < 200 * 60, `zejście ${i / 60} s`);
    for (let j = 0; j < 120; j++) sc.krok();
    assert.ok(a.naGruncie && a.zanurzenie === 0);
    sc.wejscie.dol = false; sc.wejscie.gora = true;
    for (i = 0; i < 15000 && a.h < ORBITA; i++) sc.krok();
    assert.ok(!a.naGruncie && !a.rozbity && a.h >= ORBITA, `wznoszenie ${i / 60} s, ${a.h} m`);
    assert.ok(i < 200 * 60, `wznoszenie ${i / 60} s`);
  });
