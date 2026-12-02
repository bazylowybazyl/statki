// Oblężenie miasta z orbity (src/3d/planetGen/planetGenSiege.js): cele z ziarna miasta, trafienia, osłony, stan desantu,
// rekordy dla uniformów. node --test tests/planetGenSiege.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  cityTargets, createSiege, siegeHit, siegeStatus, shieldOver, nextTarget, packSiege, surfaceKm,
  TARGET_MAX, HIT_MAX, TARGET_KINDS, TARGET_SPEC, HIT_RADIUS_KM
} from '../src/3d/planetGen/planetGenSiege.js';
import { tangentFrame } from '../src/3d/planetGen/planetGenCities.js';

const R_KM = 5675;
const dirOf = (latDeg, lonDeg) => { const a = latDeg * Math.PI / 180; const o = lonDeg * Math.PI / 180; return [Math.cos(a) * Math.cos(o), Math.sin(a), Math.cos(a) * Math.sin(o)]; };
const city = (k, o = {}) => ({ dir: dirOf(-25 + k * 31, 40 + k * 67), radiusKm: k === 0 ? 20.45 : 9 + k, radius: (k === 0 ? 20.45 : 9 + k) / R_KM, sea: [0.6, 0.8], rot: 0.3, seed: 123.45 + k * 77.7, capital: k === 0, style: 'neon', ...o });
const CITIES = [city(0), city(1), city(2), city(3)];
// punkt przesunięty od `dir` o (x, y) km na wschód / północ
const offset = (dir, x, y) => { const { e, n } = tangentFrame(dir); const p = [0, 1, 2].map((i) => dir[i] + (e[i] * x + n[i] * y) / R_KM); const l = Math.hypot(...p); return p.map((v) => v / l); };

test('cele: z ziarna miasta, powtarzalne, bez Math.random; stolica ma kapitol, osłony, bazy i baterie', () => {
  const src = readFileSync(new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url), 'utf8');
  assert.ok(!/Math\.random|fxRandom/.test(src.replace(/\/\/.*$/gm, '')));
  const a = cityTargets(CITIES, R_KM);
  assert.deepEqual(cityTargets(CITIES, R_KM), a);
  assert.ok(a.length <= TARGET_MAX);
  const cap = a.filter((t) => t.city === 0);
  const count = (k) => cap.filter((t) => t.kind === k).length;
  assert.deepEqual([count('kapitol'), count('oslona'), count('baza'), count('bateria')], [1, 2, 2, 4]);
  for (const k of [1, 2, 3]) assert.deepEqual(a.filter((t) => t.city === k).map((t) => t.kind).sort(), ['bateria', 'oslona']);
  a.forEach((t, j) => {
    assert.equal(t.id, j);
    assert.ok(TARGET_KINDS.includes(t.kind) && t.alive && Math.abs(Math.hypot(...t.dir) - 1) < 1e-6);
    assert.equal(t.radiusKm, TARGET_SPEC[t.kind].radiusKm);
    // położenie lokalne zgadza się z kierunkiem (do metrów) i leży w zabudowie miasta
    const c = CITIES[t.city];
    const d = surfaceKm(t.dir, c.dir, R_KM);
    assert.ok(Math.abs(d - Math.hypot(...t.local)) < 0.02, `cel ${j}: ${d} km kontra ${Math.hypot(...t.local)}`);
    assert.ok(d <= c.radiusKm * 0.85);
    assert.equal(t.shieldKm > 0, t.kind === 'oslona');
  });
  // cele nie nachodzą na siebie
  for (const t of a) for (const u of a) if (t.id < u.id && t.city === u.city) assert.ok(surfaceKm(t.dir, u.dir, R_KM) > t.radiusKm + u.radiusKm, `${t.id} i ${u.id}`);
  // inne ziarno miasta = inny układ (odbicie / obrót), te same rodzaje
  const b = cityTargets([city(0, { seed: 999.1 })], R_KM);
  assert.notDeepEqual(b.map((t) => t.local), cap.map((t) => t.local));
  assert.deepEqual(cityTargets(null, R_KM), []);
});

test('osłony: kapitol i jedna baza z baterią pod osłoną, reszta odsłonięta; trafienie pod osłoną pochłonięte', () => {
  for (const seed of [123.45, 7.07, 640.2, 311.9]) {
    const S = createSiege([city(0, { seed })], R_KM);
    const by = (k) => S.targets.filter((t) => t.kind === k);
    assert.ok(shieldOver(S, by('kapitol')[0].dir), 'kapitol pod osłoną');
    assert.equal(by('baza').filter((t) => shieldOver(S, t.dir)).length, 1, 'jedna baza pod osłoną');
    assert.equal(by('bateria').filter((t) => shieldOver(S, t.dir)).length, 1, 'jedna bateria pod osłoną');
    // emiter osłony nie chroni sam siebie ani drugiego generatora
    for (const g of by('oslona')) assert.equal(shieldOver(S, g.dir), null);
    const base = by('baza').find((t) => shieldOver(S, t.dir));
    const r = siegeHit(S, base.dir);
    assert.ok(r.absorbed && r.hit === null && S.hits.length === 0 && S.rev === 0 && base.alive);
    assert.equal(S.targets[r.by].kind, 'oslona');
  }
});

test('trafienia: krater i szkody w zasięgu, generator pada po dwóch, kapitol nie pada; desant po zniszczeniu obrony', () => {
  const S = createSiege(CITIES, R_KM);
  const cap = S.targets.filter((t) => t.city === 0);
  let st = siegeStatus(S, 0);
  assert.deepEqual([st.batteries, st.shields, st.bases, st.capitol, st.landingOpen], [[4, 4], [2, 2], [2, 2], true, false]);
  // trafienie w pole obok miasta: krater, bez szkód
  const miss = siegeHit(S, offset(CITIES[0].dir, 30, 30));
  assert.ok(!miss.absorbed && miss.destroyed.length === 0 && S.hits.length === 1 && S.rev === 1);
  assert.equal(miss.hit.radiusKm, HIT_RADIUS_KM);
  // odsłonięta bateria pada od jednego trafienia tuż obok (w zasięgu szkód), nie od trafienia 2 km dalej
  const bat = cap.find((t) => t.kind === 'bateria' && !shieldOver(S, t.dir));
  assert.equal(siegeHit(S, offset(bat.dir, 2, 0)).destroyed.length, 0);
  assert.deepEqual(siegeHit(S, offset(bat.dir, 0.3, 0.1)).destroyed, [bat.id]);
  assert.ok(!bat.alive);
  // kolejność ostrzału: baterie odsłonięte, potem generatory; po generatorach reszta
  let guard = 0;
  let sawShield = false;
  for (let t = nextTarget(S, 0); t && guard < 40; t = nextTarget(S, 0), guard++) {
    if (t.kind === 'oslona') sawShield = true;
    // tyle trafień, ile wytrzymałości (bateria 1, generator i baza 2): przedostatnie tylko uszkadza
    for (let k = TARGET_SPEC[t.kind].hp; k > 1; k--) assert.ok(siegeHit(S, t.dir).damaged.includes(t.id));
    assert.ok(siegeHit(S, t.dir).destroyed.includes(t.id), `${t.kind} ${t.id}`);
  }
  assert.ok(sawShield && guard < 40);
  st = siegeStatus(S, 0);
  assert.deepEqual([st.batteries[0], st.shields[0], st.bases[0], st.landingOpen], [0, 0, 0, true]);
  // kapitol stoi także po trafieniu wprost (zgłoszone)
  const capitol = cap.find((t) => t.kind === 'kapitol');
  const r = siegeHit(S, capitol.dir);
  assert.ok(r.capitol && capitol.alive && !r.destroyed.includes(capitol.id));
  // inne miasta nietknięte
  assert.equal(siegeStatus(S, 1).landingOpen, false);
  // pamiętanych najwyżej HIT_MAX trafień (najnowsze zostają)
  for (let k = 0; k < HIT_MAX + 5; k++) siegeHit(S, offset(CITIES[0].dir, 40 + k, -35));
  assert.equal(S.hits.length, HIT_MAX);
  assert.ok(surfaceKm(S.hits[HIT_MAX - 1].dir, offset(CITIES[0].dir, 40 + HIT_MAX + 4, -35), R_KM) < 0.01);
});

test('rekordy uniformów: puste miejsca zerowe i skończone, stan celu, stożek obejmuje trafienia', () => {
  const S = createSiege(CITIES, R_KM);
  let P = packSiege(S);
  assert.equal(P.tg.length, TARGET_MAX);
  assert.equal(P.hits.length, HIT_MAX);
  assert.deepEqual(P.bound, [0, 0, 0, 0]);
  assert.ok(P.hits.every((h) => h.every((v) => v === 0)));
  P.tg.forEach((r, j) => {
    const t = S.targets[j];
    assert.ok(r.every(Number.isFinite) && P.tgb[j].every(Number.isFinite));
    if (!t) { assert.deepEqual([...r, ...P.tgb[j]], [0, 0, 0, 0, 0, 0, 0, 0]); return; }
    assert.deepEqual(r, [t.local[0], t.local[1], t.radiusKm, t.city]);
    assert.deepEqual(P.tgb[j], [TARGET_KINDS.indexOf(t.kind) + 1, 1, t.rot, t.shieldKm]);
  });
  const bat = S.targets.find((t) => t.kind === 'bateria' && !shieldOver(S, t.dir));
  siegeHit(S, bat.dir);
  siegeHit(S, offset(CITIES[0].dir, 60, 10));
  P = packSiege(S);
  assert.equal(P.tgb[bat.id][1], 0, 'zniszczony cel ma stan 0');
  assert.ok(P.hits[0][3] > 0 && P.hits[1][3] > 0 && P.hits[2][3] === 0);
  assert.ok(Math.abs(Math.hypot(P.bound[0], P.bound[1], P.bound[2]) - 1) < 1e-9 && P.bound[3] >= 0.004);
  for (const h of S.hits) assert.ok(Math.acos(Math.min(1, h.dir[0] * P.bound[0] + h.dir[1] * P.bound[1] + h.dir[2] * P.bound[2])) + 6.5 * h.radiusKm / R_KM <= P.bound[3]);
  assert.deepEqual(packSiege(null).bound, [0, 0, 0, 0]);
});
