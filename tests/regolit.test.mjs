// Merkury i Luna w skali lotu: grunt bez powietrza i cieczy, lot i lądowanie w próżni, miejsce w układzie.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { mozeBycSucho, mozeBycZielono, probka } from '../src/game/planeta21/pole.js';
import { poleRegolitu } from '../src/game/planeta21/regolit.js';
import * as PROFILE from '../src/game/planeta21/profileRegolitu.js';
import { lonSiatki } from '../src/game/planeta21/marsDane.js';
import { CIALA_LOTU, KRES, ORBITA, gestoscPowietrza, osieGlobu } from '../src/game/planeta21/uklad.js';
import { celePodrozy } from '../src/gra/naped/kule.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { createBeltWorld } from '../src/game/beltWorld.js';
import { ustawGruboscPasa } from '../src/game/beltVolume.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { PLANETY_LOTU, strefaBezSkal, ukladZLotem } from '../src/gra/planeta21/planetyLotu.js';
import { oplyw, rozkazLotu } from '../src/okrety-szkielet/aerodynamika.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { czyWoda, dobieg } from '../src/okrety-szkielet/przyziemienie.js';
import { terenWraku } from '../src/okrety-szkielet/wrakPlanety.js';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { daneModelu } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';

const RAD = Math.PI / 180;

// Mały plik w układzie `siatka-lotu.py`: bajty nachylenia, potem młodsze i starsze bajty drugich różnic wysokości / 8 m.
function plikSiatki(w, wysokosc, nachylenie) {
  const n = w * w / 2, W = 4 * w, N = 16 * n, bajty = new Uint8Array(33 * n), h = (x, y) => x < 0 || y < 0 ? 0 : Math.round(wysokosc(x, y) / 8);
  for (let i = 0; i < n; i++) bajty[i] = nachylenie(i % w, Math.floor(i / w));
  for (let i = 0; i < N; i++) {
    const x = i % W, y = Math.floor(i / W), d = h(x, y) - h(x - 1, y) - h(x, y - 1) + h(x - 1, y - 1), kod = d < 0 ? -2 * d - 1 : 2 * d;
    bajty[n + i] = kod & 255; bajty[n + N + i] = kod >> 8;
  }
  return bajty.buffer;
}
const pole = (wysokosc, bajt, profil = PROFILE.PROFIL_LUNY) => poleRegolitu(plikSiatki(64, () => wysokosc, () => bajt), CIALA_LOTU.luna, profil);

test('grunt bez cieczy zostaje suchy także poniżej zera, a roślin nie ma nigdzie', () => {
  const p = pole(-160, 0), s = {};
  for (const [lon, lat] of [[0.3, 0.2], [4, -1.1], [6.2, 1.5]]) {
    probka(p, lon, lat, s);
    assert.ok(Math.abs(s[0] + 160) < 1e-6);
    assert.ok(s.h < 0 && s.h === s.teren && s.gladka === s.h && !czyWoda(s), 'wysokość nie jest podniesiona do zera');
    assert.ok(mozeBycSucho(p, lon, lat) && !mozeBycZielono(p, lon, lat));
    assert.ok(Object.values(s).every(v => typeof v !== 'number' || Number.isFinite(v)));
  }
  // Wrak i podwozie czytają tę samą próbkę.
  const wrak = terenWraku({ x: 0, y: 0, R: p.R, id: 'luna' }, p, osieGlobu(0.3, 0.2, new Float64Array(9)) ?? new Float64Array(9));
  assert.equal(wrak.powietrze, 0);
  assert.equal(terenWraku({ x: 0, y: 0, R: 1, id: 'mars' }, p, new Float64Array(9)).powietrze, 1);
});

test('kratery i fale nie robią uskoków, wyżyna jest nierówniejsza od morza, a z wysoka zostaje sam pomiar', () => {
  const R = CIALA_LOTU.luna.R, rozrzut = [];
  for (const bajt of [0, 255]) {
    const p = pole(4000, bajt), s = {}, h = [];
    for (let i = 0; i < 1500; i++) {
      const lon = i * 2.399, lat = Math.asin((i * 0.618) % 1 * 1.9 - 0.95), a = probka(p, lon, lat, s).h;
      h.push((a - 4000) ** 2);
      const b = probka(p, lon + 0.5 / (R * Math.cos(lat)), lat, s).h;
      assert.ok(Math.abs(a - b) < 0.8, `uskok ${Math.abs(a - b)} na 0,5 m`);
      assert.ok(Math.abs(probka(p, lon, lat, s, 2e5).gladka - 4000) < 1e-6);
    }
    rozrzut.push(Math.sqrt(h.reduce((x, y) => x + y) / h.length));
  }
  assert.ok(rozrzut[1] > 3 * rozrzut[0] && rozrzut[0] > 0.5, rozrzut.join(' / '));
});

test('profile to same liczby, więc przechodzą do workera fizyki bez zmian', () => {
  for (const profil of Object.values(PROFILE)) {
    assert.deepEqual(structuredClone(profil), profil);
    assert.ok(profil.regolit.kratery.every(([i, a, b, zatarcie]) => i >= 0 && a <= b && b <= 1 && zatarcie >= 1));
  }
  assert.throws(() => poleRegolitu(new ArrayBuffer(5000), CIALA_LOTU.luna, PROFILE.PROFIL_LUNY), /Niepełne/);
});

test('w próżni nie ma nośności, oporu, liczby Macha ani klap, zostaje samo ciążenie', () => {
  const p = strefaPlanety({ id: 'luna', x: 0, y: 0, R: CIALA_LOTU.luna.R }, null), a = p.stan, s = { vx: 900, vy: 40, vz: -120 };
  p.aktywna = true; a.h = 800; a.reczny = true;
  assert.equal(gestoscPowietrza(p.k), 0);
  assert.equal(rozkazLotu(p, 'klapy'), false);
  for (let i = 0; i < 120; i++) oplyw(p, s, 1 / 60);
  assert.deepEqual([s.vx, s.vy, s.vz], [900, 40, -120]);
  assert.deepEqual([a.rho, a.q, a.mach, a.nosna, a.zar, a.klapy], [0, 0, 0, 0, 0, 0]);
  assert.ok(!a.przeciagniecie && Object.values(a).every(v => typeof v !== 'number' || Number.isFinite(v)));
  // Ta sama wysokość nad Marsem, gdzie jest powietrze.
  const m = strefaPlanety({ id: 'mars', x: 0, y: 0, R: CIALA_LOTU.mars.R }, null), t = { ...s };
  m.stan.h = 800;
  oplyw(m, t, 1 / 60);
  assert.ok(m.stan.q > 1000 && t.vx < 900);
});

test('dobieg na Lunie trwa dłużej niż na Marsie, bo stopy trzyma ciężar', () => {
  const droga = id => {
    const p = strefaPlanety({ id, x: 0, y: 0, R: 1 }, null), s = { vx: 20, vy: 0, vz: 0, ciag: 1 }, b = { angVel: {} };
    Object.assign(p.stan, { vx: 20, vy: 0, piasek: 1 });
    let d = 0;
    for (let i = 0; i < 6000 && p.stan.vx > 0; i++) { dobieg(p, s, b, 1 / 60); p.stan.vx = s.vx; d += s.vx / 60; }
    return d;
  };
  assert.ok(droga('luna') > 4 * droga('mars'), `${droga('luna')} m i ${droga('mars')} m`);
});

test('Luna i Merkury stoją w układzie z miejscem na lot, a cel podróży jest jeden', () => {
  for (const [tryb, id] of [['luna', 'luna'], ['lunaSol', 'luna'], ['merkury', 'mercury'], ['merkurySol', 'mercury']]) for (const seed of [undefined, 0, 21]) {
    const u = ukladZLotem(seed, 1, tryb), k = u.ladowanie;
    assert.equal(k.id, id);
    assert.equal(k.R, CIALA_LOTU[id].R);
    assert.ok(k.glob > k.R && k.glob < k.R + CIALA_LOTU[id].szczyt);
    for (const c of [u.SUN, ...u.planets]) if (c.id !== id) assert.ok(Math.hypot(c.x - k.x, c.y - k.y) > k.R + KRES, `${id} obok ${c.id}`);
    assert.equal(celePodrozy(u).filter(c => c.id === id).length, 1);
  }
  assert.equal(ukladZLotem(undefined, 1, 'merkury').skalaOrbit, PLANETY_LOTU.mercury.skala);
  // Zwykły układ nie dostaje dodatkowego ciała.
  assert.ok(!zbudujUklad(undefined, { orbity: 10 }).planets.some(c => c.id === 'luna'));
});

test('skały pasa nie wiszą nad gruntem Luny ani w nim nie tkwią', () => {
  ustawGruboscPasa('cienki');
  const u = ukladZLotem(undefined, 10, 'luna'), k = u.ladowanie, r = k.R + k.atm;
  const pas = createBeltWorld({ planets: u.planets, sun: u.SUN, auToWorld: u.auInWorldUnits }), pole = pas.field;
  const wStrefie = () => {
    let n = 0;
    pole.bands.forEach((pasmo, b) => pasmo.octaves.forEach(({ cell }, o) => {
      for (let i = 0; i < 48; i++) {
        const a = i / 24 * Math.PI, x = Math.floor((k.x + Math.cos(a) * k.R) / cell), y = Math.floor((k.y + Math.sin(a) * k.R) / cell);
        for (const s of pole.cellRocks(b, o, x, y)) if (Math.hypot(s.x - k.x, s.y - k.y) < r) n++;
      }
    }));
    return n;
  };
  assert.ok(wStrefie() > 20, 'bez wyłączenia skały są na wysokości gruntu');
  pas.setExtraExclusions('ladowanie', strefaBezSkal(u));
  assert.equal(wStrefie(), 0);
  assert.deepEqual(strefaBezSkal({}), []);
});

// W układzie dużych planet Słońce jest kilka razy dalej, więc nad tym samym miejscem stoi na innej wysokości.
const UKLADY = { dzisiejszy: tryb => ukladZLotem(undefined, 10, tryb), duzy: tryb => zbudujDuzyUklad(undefined, tryb) };
test('Słońce stoi nisko nad miejscem startu w obu układach, więc rzeźbę widać w cieniach', () => {
  for (const uklad in UKLADY) for (const [tryb, id] of [['luna', 'luna'], ['merkury', 'mercury']]) {
    const u = UKLADY[uklad](tryb), k = u.ladowanie, m = new Float64Array(9), [E, N] = PLANETY_LOTU[id].start;
    osieGlobu(lonSiatki(E), N * RAD, m);
    const n = m.slice(6), v = [u.SUN.x - k.x - n[0] * k.R, k.y - u.SUN.y - n[1] * k.R, -n[2] * k.R];
    const kat = Math.asin((v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) / Math.hypot(...v)) / RAD;
    assert.ok(kat > 10 && kat < 33, `${uklad}, ${tryb}: ${kat.toFixed(1)}°`);
  }
});

test('shadery gruntu z cieniem okrętu i pyłu w próżni budują się i mieszczą w limitach karty', async () => {
  const THREE = await import('three/webgpu');
  const { scenaRegolitu } = await import('../dema/planeta-seamless/scenaRegolitu.js');
  const { przyGruncie } = await import('../src/3d/okretySzkielet/przyGruncie.js');
  const { podmuch } = await import('../src/3d/okretySzkielet/podmuch3D.js');
  const osiem = () => Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0));
  const strugi = { miejsca: osiem(), rodzaj: osiem(), trafienia: osiem() }, core = { scene: new THREE.Scene(), warmup: { add() {} } };
  const p = pole(4000, 120), { slady } = p.profil, kamera = new THREE.PerspectiveCamera(50, 1.8, 1, p.R);
  podmuch(core, strugi, slady);
  const s = scenaRegolitu(p, kamera, przyGruncie(strugi, slady).kod, { dzien: new THREE.Texture(), noc: new THREE.Texture(), poczatek: 145000, koniec: 245000 });
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  assert.equal(s.scena.children.length, 3, 'grunt, kamienie i głazy, bez nieba i roślin');
  for (const o of [...s.scena.children, ...core.scene.children]) {
    const b = renderer.backend.createNodeBuilder(o, renderer);
    b.material = b.context.material = o.material; b.scene = s.scena; b.camera = kamera;
    b.build();
    for (const kod of [b.vertexShader, b.fragmentShader]) {
      assert.doesNotMatch(kod, /\b(NaN|Infinity|undefined)\b/);
      assert.ok((kod.match(/var \w+ : sampler/g) || []).length <= 16 && (kod.match(/var<uniform>/g) || []).length <= 12, o.name);
    }
  }
});

test('glob w przejściu ustępuje dolinom: głębia jak dwa razy dalej, miejsce na ekranie to samo', async () => {
  const THREE = await import('three/webgpu');
  const { createPlanetSurfaceMaterial, odsunGlebie } = await import('../src/3d/planet3d.assets.tsl.js');
  const oko = new THREE.PerspectiveCamera(50, 1.8, 700, 2e8), v = new THREE.Vector4(9000, -4000, -148000, 1);
  oko.coordinateSystem = THREE.WebGPUCoordinateSystem;
  oko.updateProjectionMatrix();
  const p = v.clone().applyMatrix4(oko.projectionMatrix), dalej = new THREE.Vector4(2 * v.x, 2 * v.y, 2 * v.z, 1).applyMatrix4(oko.projectionMatrix);
  assert.ok(Math.abs((p.z - oko.projectionMatrix.elements[14] / 2) / p.w - dalej.z / dalej.w) < 1e-12, 'wzór z `odsunGlebie`');
  assert.ok(Math.abs(p.x / p.w - dalej.x / dalej.w) < 1e-12);
  const zwykly = createPlanetSurfaceMaterial({}), ile = odsunGlebie(createPlanetSurfaceMaterial({}));
  assert.equal(ile.value, 0, 'bez przejścia głębia jest prawdziwa');
  assert.equal(zwykly.vertexNode, null, 'inne planety zostają przy zwykłym rzucie');
});

const czytaj = nazwa => {
  const b = gunzipSync(readFileSync(new URL('../public/assets/planety/solar/' + nazwa, import.meta.url)));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const CIALA = [
  ['luna', 'moons/luna_lot.bin', 'PROFIL_LUNY', [[-158.6, 5.4, 19680], [-172.5, -70.4, -28], [26.4, -11.4, null], [23.47, 0.67, 7050]]],
  ['mercury', 'mercury/mercury_lot.bin', 'PROFIL_MERKUREGO', [[61.1, -8.7, 9885], [56.9, 27.6, 20]]]
];

test('dane z pliku gry: znane szczyty i doły, prawdziwe rozmiary na miejscu', DLUGI, () => {
  for (const [id, plik, profil, miejsca] of CIALA) {
    const p = poleRegolitu(czytaj(plik), CIALA_LOTU[id], PROFILE[profil]);
    let max = -Infinity, min = Infinity;
    for (let i = 0; i < 60000; i++) {
      const g = probka(p, i * 2.39996, Math.asin((i + 0.5) / 30000 - 1));
      max = Math.max(max, g.h); min = Math.min(min, g.h);
    }
    assert.ok(max < CIALA_LOTU[id].szczyt && min > -200, `${id}: ${min} … ${max}`);
    for (const [E, N, h] of miejsca) {
      const g = probka(p, lonSiatki(E), N * RAD);
      if (h !== null) assert.ok(Math.abs(g[0] - h) < 260, `${id} ${E} ${N}: ${g[0]} zamiast ${h}`);
      assert.ok(!czyWoda(g));
    }
  }
});

test('Atlas schodzi z orbity, ląduje na regolicie i wraca nad strefę lądowania', DLUGI, async () => {
  const atlas = await daneModelu('atlas');
  for (const [id, plik, profil] of CIALA) {
    const p = poleRegolitu(czytaj(plik), CIALA_LOTU[id], PROFILE[profil]);
    const sc = new ScenaSzkieletu({ atlas }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
    const strefa = sc.planeta21 = strefaPlanety({ x: 0, y: 0, R: p.R, id }, p), a = strefa.stan, m = new Float64Array(9);
    const [E, N] = PLANETY_LOTU[id].start;
    osieGlobu(lonSiatki(E), N * RAD, m);
    const xyz = m.slice(6).map(v => v * (p.R + ORBITA + 6000));
    sc.gracz.ustawPoze(...xyz, Math.PI / 2, 0, 0, 0, orientacjaStartu(strefa, ...xyz, Math.PI / 2));
    sc.krok();
    sc.wejscie.dol = sc.wejscie.dopalacz = true;
    for (let i = 0; i < 6000 && !a.naGruncie && !a.rozbity; i++) sc.krok();
    assert.ok(a.naGruncie && !a.rozbity && !a.woda, `${id}: ${a.powod}`);
    for (let i = 0; i < 120; i++) sc.krok();
    assert.ok(a.naGruncie && a.zanurzenie === 0);
    sc.wejscie.dol = false;
    sc.wejscie.gora = true;
    for (let i = 0; i < 5000 && a.h < ORBITA; i++) sc.krok();
    assert.ok(!a.naGruncie && !a.rozbity && a.h >= ORBITA && a.mach === 0 && a.q === 0);
  }
});
