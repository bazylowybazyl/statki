// Miasta planety generatora (src/3d/planetGen/planetGenCities.js): miejsca z ziarna i danych spływu — przy ujściach
// rzek i na wybrzeżu, powtarzalne, daleko od siebie, stolica przy miejscu-bohaterze; rekordy dla uniformów.
// node --test tests/planetGenCities.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeDrainage, riverMouths } from '../src/3d/planetGen/planetGenDrainage.js';
import { dirToUv, uvToDir, encodeClimate, PLACE_T, PLACE_M } from '../src/3d/planetGen/planetGenPlace.js';
import { DRAIN_SEA_K } from '../src/3d/planetGen/planetGenDrainage.js';
import {
  planetCities, cityCandidates, packCities, nearestCity, tangentFrame, CITY_MAX, CITY_RADIUS_KM, CITY_SEPARATION, CITY_LAT_MAX, CITY_HERO_KM,
  CITY_STYLES, CITY_STYLE_DEFAULT, CITY_STYLE_BY_FACTION, cityStyleFor
} from '../src/3d/planetGen/planetGenCities.js';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';

// planeta próbna: teren z sumy sinusów (komórka siatki ~18 km — jak siatka 2048 na planecie 6000 km), spływ policzony
// naprawdę, klimat z szerokości (zimno przy biegunach)
const W = 512;
const H = 256;
const R_KM = 1500;
function fakeBaked({ seed = 5, cities = 0.7, temp = null } = {}) {
  const h = new Float32Array(W * H);
  let s = seed >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const waves = [];
  for (let k = 0; k < 28; k++) waves.push([1 + Math.floor(rnd() * (2 + k)), 1 + Math.floor(rnd() * (1 + k)), rnd() * 6.283, rnd() * 6.283, 1 / (1 + k * 0.6)]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let v = -0.1;
      for (const [fx, fy, p1, p2, amp] of waves) v += Math.sin(x / W * 2 * Math.PI * fx + p1) * Math.sin(y / H * Math.PI * fy + p2) * amp;
      h[y * W + x] = v * 0.35;
    }
  }
  const d = computeDrainage(h, null, W, H);
  const n = W * H;
  const heightM = new Int16Array(n);
  const tArr = new Uint8Array(n);
  for (let y = 0; y < H; y++) {
    const aL = Math.abs((y + 0.5) / H - 0.5) * 2;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      heightM[i] = Math.round(h[i] * 1000);
      tArr[i] = encodeClimate(temp ?? (1.0 - aL * 1.2), PLACE_T);
    }
  }
  return {
    spec: { type: 'terran', seed: 77 + seed, rKm: R_KM, night: { cities } },
    drainage: { ...d, heightM, temp: tArr, moist: new Uint8Array(n).fill(encodeClimate(0.7, PLACE_M)) },
    h
  };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cellOf = (b, dir) => {
  const { u, v } = dirToUv(dir);
  return { x: Math.min(W - 1, Math.floor(u * W)), y: Math.min(H - 1, Math.floor(v * H)) };
};
const isLand = (b, x, y) => { const o = (y * W + ((x % W) + W) % W) * 4; return b.drainage.data[o] !== 0 || b.drainage.data[o + 1] !== 0; };

test('miasta: powtarzalne, bez Math.random, liczba z gęstości cywilizacji; planeta dzika bez miast', () => {
  const src = readFileSync(new URL('../src/3d/planetGen/planetGenCities.js', import.meta.url), 'utf8');
  assert.ok(!/Math\.random|fxRandom/.test(src.replace(/\/\/.*$/gm, '')), 'losowość tylko z ziarna planety');
  const b = fakeBaked();
  const a1 = planetCities(b);
  const a2 = planetCities(b);
  assert.deepEqual(a1, a2);
  assert.ok(a1.length >= 3 && a1.length <= CITY_MAX, `miast: ${a1.length}`);
  assert.equal(a1.length, Math.round(2 + 0.7 * 6));
  assert.deepEqual(planetCities(fakeBaked({ cities: 0 })), [], 'planeta dzika');
  assert.equal(planetCities(fakeBaked({ cities: 0 }), { count: 3 }).length, 3, 'liczba wprost');
  assert.deepEqual(planetCities({ spec: b.spec, drainage: null }), [], 'planeta bez danych spływu');
  // inne ziarno planety (ten sam teren) = inny wybór albo inne wartości miast
  const b2 = { ...b, spec: { ...b.spec, seed: b.spec.seed + 1 } };
  assert.notDeepEqual(planetCities(b2), a1);
});

test('miasta: na lądzie, przy morzu, w klimacie bez mrozu, daleko od siebie; stolica największa', () => {
  for (const seed of [5, 9, 23]) {
    const b = fakeBaked({ seed });
    const list = planetCities(b);
    assert.ok(list.length >= 2, `ziarno ${seed}: ${list.length} miast`);
    const cellKm = Math.PI * R_KM / H;
    list.forEach((c, k) => {
      assert.ok(Math.abs(Math.hypot(...c.dir) - 1) < 1e-5, 'kierunek jednostkowy');
      const { x, y } = cellOf(b, c.dir);
      assert.ok(isLand(b, x, y), `ziarno ${seed}, miasto ${k}: środek na lądzie`);
      assert.ok(Math.abs(c.lat) <= CITY_LAT_MAX + 1, `szerokość ${c.lat}`);
      // morze w zasięgu: odległość od morza z siatki spływu (kanał B) najwyżej ~promień miasta + 2 komórki
      const seaCells = b.drainage.data[(y * W + x) * 4 + 2] / DRAIN_SEA_K;
      assert.ok(seaCells * cellKm <= c.radiusKm + 2.5 * cellKm, `ziarno ${seed}, miasto ${k}: ${Math.round(seaCells * cellKm)} km od morza`);
      assert.ok(c.seaShare > 0.05 && c.seaShare <= 0.7, `udział morza ${c.seaShare}`);
      assert.ok(Math.abs(Math.hypot(...c.sea) - 1) < 1e-3, 'kierunek ku morzu jednostkowy');
      const range = k === 0 ? CITY_RADIUS_KM.capital : CITY_RADIUS_KM.city;
      assert.ok(c.radiusKm >= range[0] - 1e-6 && c.radiusKm <= range[1] + 1e-6, `promień ${c.radiusKm}`);
      assert.ok(Math.abs(c.radius - c.radiusKm / R_KM) < 1e-6);
      assert.equal(c.capital, k === 0);
      assert.ok(c.rot >= 0 && c.rot <= Math.PI / 2 && c.seed >= 0 && c.seed <= 1000);
      assert.ok(c.kind === 'ujscie' || c.kind === 'wybrzeze');
      for (let j = 0; j < k; j++) assert.ok(dot(c.dir, list[j].dir) < Math.cos(CITY_SEPARATION * 0.9), `miasta ${j} i ${k} za blisko`);
    });
    assert.ok(list.slice(1).every((c) => c.radiusKm < list[0].radiusKm), 'stolica największa');
  }
});

test('miasta: kierunek ku morzu wskazuje morze; miasto przy ujściu stoi przy rzece', () => {
  const b = fakeBaked({ seed: 9 });
  const list = planetCities(b);
  const cellKm = Math.PI * R_KM / H;
  let mouths = 0;
  for (const c of list) {
    // punkt przesunięty o ~40 km ku morzu częściej jest morzem niż punkt przesunięty w głąb lądu
    const { e, n } = tangentFrame(c.dir);
    const at = (k) => {
      const a = k * 40 / R_KM;
      const p = [0, 1, 2].map((j) => c.dir[j] + (e[j] * c.sea[0] + n[j] * c.sea[1]) * a);
      const l = Math.hypot(...p);
      const { x, y } = cellOf(b, p.map((v) => v / l));
      return isLand(b, x, y) ? 1 : 0;
    };
    assert.ok(at(1) + at(1.6) <= at(-1) + at(-1.6), 'ku morzu jest mniej lądu niż w głąb');
    if (c.kind === 'ujscie') {
      mouths++;
      assert.ok(c.flowKm2 > 0);
      const { x, y } = cellOf(b, c.dir);
      // w promieniu miasta (+ 2 komórki) leży ujście rzeki
      const near = riverMouths(b.drainage, 4, 512).some((m) => {
        const dx = Math.min(Math.abs(m.x - x), W - Math.abs(m.x - x)) * Math.cos(((y + 0.5) / H - 0.5) * Math.PI);
        return Math.hypot(dx, m.y - y) * cellKm <= c.radiusKm + 2.5 * cellKm;
      });
      assert.ok(near, 'ujście rzeki przy mieście');
    }
  }
  assert.ok(mouths >= 1, 'co najmniej jedno miasto przy ujściu rzeki');
});

test('miasto bohater: stolica staje przy wskazanym miejscu, reszta zachowuje odstępy', () => {
  const b = fakeBaked({ seed: 9 });
  const base = planetCities(b);
  // miejsce startowe: 100 km od trzeciego miasta planety
  const c3 = base[2];
  const { e } = tangentFrame(c3.dir);
  const a = 100 / R_KM;
  const hero = [0, 1, 2].map((j) => c3.dir[j] * Math.cos(a) + e[j] * Math.sin(a));
  const list = planetCities(b, { hero });
  assert.equal(list.length, base.length);
  assert.ok(list[0].hero && list[0].capital, 'pierwsze miasto to bohater i stolica');
  assert.ok(list.slice(1).every((c) => !c.hero));
  const near = nearestCity(list, hero, R_KM);
  assert.equal(near.index, 0, 'najbliższe miejscu startowemu jest miasto bohater');
  assert.ok(near.distKm <= CITY_HERO_KM + 30, `bohater ${Math.round(near.distKm)} km od miejsca startowego`);
  // gdy w okolicy jest ujście rzeki, bohater staje przy nim (nie na gołym wybrzeżu)
  const { cands } = cityCandidates(b);
  const dotH = (c) => c.dir0[0] * hero[0] + c.dir0[1] * hero[1] + c.dir0[2] * hero[2];
  if (cands.some((c) => c.kind === 'ujscie' && Math.acos(Math.min(1, dotH(c))) * R_KM < CITY_HERO_KM * 0.5)) assert.equal(list[0].kind, 'ujscie');
  assert.ok(list[0].radiusKm >= CITY_RADIUS_KM.capital[0]);
  for (let k = 1; k < list.length; k++) for (let j = 0; j < k; j++) assert.ok(dot(list[k].dir, list[j].dir) < Math.cos(CITY_SEPARATION * 0.9));
  assert.deepEqual(planetCities(b, { hero }), list, 'powtarzalne');
  // bohater na planecie dzikiej: jedno miasto
  const wild = planetCities(fakeBaked({ seed: 9, cities: 0 }), { hero });
  assert.equal(wild.length, 1);
  assert.ok(wild[0].hero);
  // planeta zimna (żadnego kandydata): bohater i tak staje na lądzie przy miejscu startowym
  const cold = fakeBaked({ seed: 9, temp: -0.3 });
  const frozen = planetCities(cold, { hero });
  assert.equal(frozen.length, 1);
  const cell = cellOf(cold, frozen[0].dir);
  assert.ok(isLand(cold, cell.x, cell.y));
  assert.deepEqual(planetCities(cold), [], 'bez bohatera planeta zimna nie ma miast');
});

test('miasta: rekordy uniformów (puste miejsca zerowe i skończone), najbliższe miasto, osobny strumień losowy', () => {
  const b = fakeBaked({ seed: 5 });
  const list = planetCities(b);
  const P = packCities(list);
  assert.equal(P.a.length, CITY_MAX);
  assert.equal(P.b.length, CITY_MAX);
  P.a.forEach((r, k) => {
    assert.ok(r.every(Number.isFinite) && P.b[k].every(Number.isFinite));
    if (k < list.length) {
      assert.ok(r[3] > 0 && Math.abs(Math.hypot(r[0], r[1], r[2]) - 1) < 1e-5);
      // numer stylu + 0,5 (stolica) / 0,25 (miasto): część całkowita = styl, ułamek zawsze > 0
      assert.equal(P.b[k][3], CITY_STYLES.indexOf(CITY_STYLE_DEFAULT) + (k === 0 ? 0.5 : 0.25));
    } else assert.deepEqual([...r, ...P.b[k]], [0, 0, 0, 0, 0, 0, 0, 0]);
  });
  assert.deepEqual(packCities(null).a[0], [0, 0, 0, 0]);
  const hit = nearestCity(list, list[1].dir, R_KM);
  assert.equal(hit.index, 1);
  assert.ok(hit.inside && hit.distKm < 1e-3);
  assert.equal(nearestCity([], [1, 0, 0], R_KM), null);
  // miasta nie należą do opisu planety: opis z ziarna jest ten sam co przed miastami (nic nie losuje ze strumieni opisu)
  const s1 = describePlanet({ type: 'terran', seed: 21 });
  planetCities({ spec: s1, drainage: b.drainage });
  assert.deepEqual(describePlanet({ type: 'terran', seed: 21 }), s1);
  assert.equal(uvToDir(0.5, 0.5).length, 3);
});

// ── graf miasta w wypieku (src/3d/planetGen/planetGenCity.tsl.js) ────────────────────────────────────────────────
import * as THREE from 'three/webgpu';
import { PlanetGenBaker } from '../src/3d/planetGen/planetGenBaker.js';
import { CITY_DEFS, CITY_PATTERN, CITY_COLORS, CITY_REACH, CITY_RELIEF, CITY_RELIEF_TOWER, cityUniforms } from '../src/3d/planetGen/planetGenCity.tsl.js';
import { MASK_DEFS } from '../src/3d/planetGen/planetGenBake.tsl.js';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
function buildQuad(material) {
  const quad = new THREE.QuadMesh(material);
  const b = renderer.backend.createNodeBuilder(quad, renderer);
  b.material = material;
  b.scene = new THREE.Scene();
  b.camera = quad.camera;
  b.context.material = material;
  b.build();
  return b.fragmentShader;
}

test('graf miasta: uniformy miast w przejściach pola, dnia i masek; WGSL buduje się; rodzaje bez miast dostają zera', DLUGI, () => {
  // rekordy miast + rekordy oblężenia (cele, trafienia, stożek trafień — planetGenSiege.js)
  assert.equal(Object.keys(CITY_DEFS).filter((k) => k.startsWith('uCt')).length, CITY_MAX * 2);
  assert.ok(CITY_DEFS.uTg0 && CITY_DEFS.uTg0b && CITY_DEFS.uHit0 && CITY_DEFS.uHitB);
  const baker = new PlanetGenBaker(renderer);
  for (const k of ['field:terran', 'day:terran', 'field:ocean', 'day:ocean', 'mask']) {
    const g = baker.graph(k);
    for (const name of Object.keys(CITY_DEFS)) assert.ok(g.U[name], `${k}: uniform ${name}`);
    const wgsl = buildQuad(g.material);
    assert.ok(wgsl.includes('fn main'), `${k}: WGSL`);
    assert.doesNotMatch(wgsl, /\bNaN\b/);
  }
  // maski są wspólne dla wszystkich rodzajów: uniformy miast w definicji (rodzaj bez miast podaje zera)
  for (const name of Object.keys(CITY_DEFS)) assert.equal(MASK_DEFS[name], 'vec4');
  assert.ok(!baker.graph('day:rocky').U.uCt0, 'rodzaj bez miast nie ma rekordów w grafie dnia');
  // wartości z listy miast: puste miejsca zerowe (promień 0 = brak miasta), miasto — kierunek i promień
  const U0 = cityUniforms([]);
  assert.deepEqual(U0.uCt0, [0, 0, 0, 0]);
  const list = planetCities(fakeBaked({ seed: 5 }));
  const U1 = cityUniforms(list);
  assert.equal(U1.uCt0[3], list[0].radius);
  assert.equal(U1.uCt0b[3], CITY_STYLES.indexOf(CITY_STYLE_DEFAULT) + 0.5);
  assert.deepEqual(U1[`uCt${CITY_MAX - 1}`], list.length >= CITY_MAX ? U1[`uCt${CITY_MAX - 1}`] : [0, 0, 0, 0]);
});

test('graf miasta: wzór w kilometrach — ulice węższe niż kwartały, zasięg dróg w odstępie między miastami, barwy pod progiem bloomu', () => {
  const P = CITY_PATTERN;
  // ulice co 1/4 i 1/8 odstępu alej: kwartał ma być kilka razy szerszy niż jezdnia
  assert.ok(P.avenueKm[0] / 8 > 6 * 2 * P.streetHalfKm, 'kwartał szerszy niż sześć jezdni');
  assert.ok(P.avenueHalfKm > P.streetHalfKm && P.highwayHalfKm >= P.avenueHalfKm);
  assert.ok(P.districtKm > 3 * P.avenueKm[1], 'dzielnica mieści kilka alej');
  // zasięg wpływu miasta (drogi wylotowe) mniejszy niż połowa odstępu między miastami — punkt leży w zasięgu najwyżej jednego
  const maxRad = CITY_RADIUS_KM.capital[1] / 5200;      // najmniejsza planeta terrańska
  assert.ok(CITY_REACH * maxRad < CITY_SEPARATION / 2, 'zasięgi miast nie nachodzą na siebie');
  for (const [k, c] of Object.entries(CITY_COLORS)) assert.ok(c.length === 3 && c.every((v) => v > 0 && v < 0.75), `barwa ${k}`);
  assert.ok(CITY_RELIEF > 0 && CITY_RELIEF < CITY_RELIEF_TOWER && CITY_RELIEF_TOWER <= 0.6, 'wieże wyższe w rzeźbie niż domy; 200 m × ułamek mieści się w 120 m alfy');
});

test('style miast: styl w rekordzie i w uniformach, z frakcji; ten sam układ miast w każdym stylu', () => {
  assert.deepEqual([...CITY_STYLES], ['ziemski', 'neon', 'monument']);
  assert.ok(CITY_STYLES.includes(CITY_STYLE_DEFAULT));
  const b = fakeBaked({ seed: 9 });
  const base = planetCities(b);
  assert.ok(base.every((c) => c.style === CITY_STYLE_DEFAULT));
  for (const style of CITY_STYLES) {
    const list = planetCities(b, { style });
    assert.ok(list.every((c) => c.style === style));
    // styl zmienia tylko wygląd: miejsca, rozmiary i ziarna miast te same
    assert.deepEqual(list.map((c) => ({ ...c, style: null })), base.map((c) => ({ ...c, style: null })));
    const P = packCities(list);
    assert.equal(Math.floor(P.b[0][3]), CITY_STYLES.indexOf(style));
    assert.ok(P.b[0][3] % 1 > 0 && P.b[1][3] % 1 > 0);
  }
  assert.equal(planetCities(b, { style: 'nieznany' })[0].style, CITY_STYLE_DEFAULT);
  // frakcje gry: każda z tabeli ma styl z listy, nieznana — domyślny
  for (const st of Object.values(CITY_STYLE_BY_FACTION)) assert.ok(CITY_STYLES.includes(st));
  assert.equal(cityStyleFor('terra_nova'), 'monument');
  assert.equal(cityStyleFor('brak-takiej'), CITY_STYLE_DEFAULT);
});
