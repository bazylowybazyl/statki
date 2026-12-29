// Generator statków 3D (demo `dema/statki-3d.html`) — STOPNIE ZNISZCZENIA KOMÓRKI (`fizyka/rany.js`, `cialo.js` z
// `rany: true`, bufor `s3dRany` w `obraz/materialy.js`, iskry zmian stopnia). Profil krateru broni (środek głębiej niż
// obrzeże, sumowanie, progi stopni trzech broni), komórki w stopniu 1–2 żyją w fizyce, bez ran stan ciał co do bitu jak
// dotychczasowe trafienie, WGSL materiału z buforem ran w Node. Testy nie mierzą czasu ściany.
// node --test tests/statki3dRany.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three/webgpu';

import { MATERIALY, WARSTWY } from '../dema/statki-3d/gen/kontrakt.js';
import { PROFILE_RAN, PROGI, glebokoscTrafienia, profilRany, stopienZGlebokosci, tablicaRan, zapiszRany, CZAS_BEZ_RANY } from '../dema/statki-3d/fizyka/rany.js';
import { BRONIE, WGNIECENIE_RANY, utworzCialoOkretu } from '../dema/statki-3d/fizyka/cialo.js';
import { HullBodies, HULL_BODY_CONFIG } from '../src/game/hullBodies.js';
import { zapiszKomorki } from '../dema/statki-3d/fizyka/zgniot.js';
import { indeksNajblizszych } from '../dema/statki-3d/fizyka/siatka.js';
import { przypnijCzesc } from '../dema/statki-3d/fizyka/przypiecie.js';
import { utworzMaterialy, KOMOREK_MAX, NASTAWY_ZYWE } from '../dema/statki-3d/obraz/materialy.js';
import { OkretObraz } from '../dema/statki-3d/obraz/okret.js';
import { PulaIskier, iskryZRan, NASTAWY_ISKIER, ISKRA_FLOAT } from '../dema/statki-3d/obraz/iskry.js';
import { craterOptsFor } from '../src/game/hullCraters.js';
import { MASTER_WEAPONS } from '../src/data/weapons.js';

const R_BRONI = { yamato: 60, armata: 24.7, torpeda: 18.9 };

/** Stopień pojedynczego trafienia w odległości x · R (komórka 15 j.). */
const stopienX = (bron, x, n = 1) => stopienZGlebokosci(n * glebokoscTrafienia(profilRany(bron), x * R_BRONI[bron], R_BRONI[bron], 15));

test('profil krateru: środek głębiej niż obrzeże, monotonicznie; poza zasięgiem 0; głębokość z sumy trafień', () => {
  for (const bron of ['yamato', 'armata', 'torpeda']) {
    const p = profilRany(bron), R = R_BRONI[bron];
    assert.equal(p, PROFILE_RAN[bron]);
    assert.deepEqual(profilRany(BRONIE[bron]), p, `${bron}: profil także po id broni`);
    let poprz = Infinity;
    for (let i = 0; i <= 20; i++) {
      const g = glebokoscTrafienia(p, (i / 20) * R, R, 15);
      assert.ok(g <= poprz + 1e-12, `${bron}: głębokość nie rośnie od środka`);
      poprz = g;
    }
    assert.ok(glebokoscTrafienia(p, 0, R) > glebokoscTrafienia(p, R, R), `${bron}: środek głębiej niż obrzeże`);
    assert.ok(glebokoscTrafienia(p, R, R) >= PROGI[0], `${bron}: na promieniu krateru jeszcze stopień 1`);
    assert.equal(glebokoscTrafienia(p, R + p.pas * 15 + 1e-6, R, 15), 0, `${bron}: poza pasem 0`);
  }
  assert.equal(stopienZGlebokosci(0.99), 0); assert.equal(stopienZGlebokosci(1), 1);
  assert.equal(stopienZGlebokosci(2), 2); assert.equal(stopienZGlebokosci(3), 3); assert.equal(stopienZGlebokosci(9), 3);
});

test('progi stopni trzech broni (pierwsze trafienie i seria w to samo miejsce)', () => {
  // yamato: środek do ~0,4 R na wylot, dalej stopień 2, obrzeże do R — stopień 1
  assert.equal(stopienX('yamato', 0), 3); assert.equal(stopienX('yamato', 0.38), 3);
  assert.equal(stopienX('yamato', 0.45), 2); assert.equal(stopienX('yamato', 0.75), 2);
  assert.equal(stopienX('yamato', 0.85), 1); assert.equal(stopienX('yamato', 1), 1);
  // armata: pierwsze trafienie — środek 2, obrzeże 1; drugie w to samo miejsce — środek na wylot
  assert.equal(stopienX('armata', 0), 2); assert.equal(stopienX('armata', 0.6), 1); assert.equal(stopienX('armata', 1), 1);
  assert.equal(stopienX('armata', 0, 2), 3); assert.equal(stopienX('armata', 0.6, 2), 3);
  // torpeda: szeroko i płytko — głównie 1, środek 2; nic na wylot za pierwszym razem
  assert.equal(stopienX('torpeda', 0), 2); assert.equal(stopienX('torpeda', 0.5), 1); assert.equal(stopienX('torpeda', 1), 1);
  for (let i = 0; i <= 10; i++) assert.ok(stopienX('torpeda', i / 10) < 3, 'torpeda: pierwsze trafienie bez dziury');
  assert.equal(stopienX('torpeda', 0, 2), 3);
  // promienie kraterów z silnika (te same, które robiły dziurę na wylot)
  for (const bron of ['yamato', 'armata', 'torpeda']) {
    const w = MASTER_WEAPONS[BRONIE[bron]];
    assert.ok(Math.abs(craterOptsFor(w, 'impact', w.baseDamage).craterRadius - R_BRONI[bron]) < 0.1, `${bron}: R krateru`);
  }
});

/** Strzał „z góry” w punkt układu okrętu (jak klik dema: krótka sonda, kierunek +X). */
function strzal(c, x, y, bron) {
  const p = c.naSwiat(0, x, y, [0, 0]);
  return c.traf(p[0], p[1], bron, { sonda: 10, kierunek: [1, 0] });
}
/** Deterministyczny Math.random na czas funkcji (rozpad silnika). */
function zZiarnem(fn) {
  const orig = Math.random;
  let a = 12345;
  Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}
const zywych = (st) => { let n = 0; for (let k = 0; k < st.cialo.length; k++) if (st.cialo[k] >= 0) n++; return n; };

test('fizyka: komórki w stopniu 1–2 ŻYJĄ; giną tylko te w stopniu 3; seria trafień pogłębia ranę', () => {
  zZiarnem(() => {
    // yamato: rdzeń na wylot, pierścień żywy w stopniach 1–2; dziura wyraźnie mniejsza niż dawny krater
    const a = utworzCialoOkretu({ rany: true });
    const w = strzal(a, 40, 30, 'yamato');
    assert.ok(Array.isArray(w.stopnie) && w.stopnie.length === 3, 'wynik ze stopniami');
    const [n1, n2, n3] = w.stopnie;
    assert.ok(n1 > 0 && n2 > 0 && n3 > 0, `yamato: wszystkie stopnie (${w.stopnie})`);
    assert.equal(w.zabite, n3, 'zabite = komórki w stopniu 3');
    assert.ok(Math.abs(w.promien - 60) < 0.1);
    for (let i = 0; i < 5; i++) a.krok();
    const st = a.stan();
    let s1 = 0, s2 = 0;
    for (let k = 0; k < st.cialo.length; k++) {
      if (st.stopien[k] === 0) continue;
      if (st.cialo[k] < 0) continue;
      if (st.stopien[k] === 1) s1++; else s2++;
      assert.ok(st.rana[k] >= PROGI[0] && st.rana[k] < PROGI[2], 'żywa komórka ze stopniem: głębokość 1…3');
      assert.ok(st.tStopnia[k] > CZAS_BEZ_RANY && st.zerwanie[k * 4] > CZAS_BEZ_RANY, 'czas zmiany i zerwania pancerza');
    }
    assert.ok(s1 > 0 && s2 > 0, 'po krokach komórki w stopniach 1–2 dalej żyją');
    const b = utworzCialoOkretu();
    const wb = strzal(b, 40, 30, 'yamato');
    assert.ok(wb.zabite > 2 * w.zabite, `dawny krater (${wb.zabite}) ≫ rdzeń (${w.zabite})`);
    a.zwolnij(); b.zwolnij();
    // armata: pierwsze trafienie nic nie zabija (środek stopień 2), drugie w to samo miejsce — dziura
    const c = utworzCialoOkretu({ rany: true });
    const w1 = strzal(c, 40, 30, 'armata');
    assert.equal(w1.zabite, 0, 'armata #1: bez dziury');
    assert.ok(w1.stopnie[1] >= 1 && w1.stopnie[0] >= 1, `armata #1: stopnie 2 i 1 (${w1.stopnie})`);
    c.krok();
    assert.ok(c.stan().liczbaNowychRan > 0, 'zmiany stopni w pierwszym stan() po trafieniu');
    assert.equal(c.stan().liczbaNowychRan, 0, 'w następnym — już nie');
    const w2 = strzal(c, 40, 30, 'armata');
    assert.ok(w2.zabite > 0, 'armata #2: środek na wylot');
    c.zwolnij();
    // torpeda: szeroko i płytko — pierwsze bez dziury, druga pogłębia
    const t = utworzCialoOkretu({ rany: true });
    const t1 = strzal(t, 40, 30, 'torpeda');
    assert.equal(t1.zabite, 0, 'torpeda #1: bez dziury');
    assert.ok(t1.stopnie[0] > 0, 'torpeda #1: stopień 1');
    t.zwolnij();
  });
});

test('fizyka: zmiany stopni idą do stan() (lista iskier), a iskry zmian stopnia mają liczbę z przekroczonych stopni', () => {
  zZiarnem(() => {
    const c = utworzCialoOkretu({ rany: true });
    strzal(c, 40, 30, 'yamato');
    const st = c.stan();
    assert.ok(st.liczbaNowychRan > 0);
    let oczek = 0;
    for (let j = 0; j < st.liczbaNowychRan; j++) {
      const k = st.noweRany[j];
      assert.ok(st.stopien[k] > st.ranyStare[j], 'stopień wzrósł');
      oczek += Math.max(1, Math.round((st.stopien[k] - st.ranyStare[j]) * NASTAWY_ISKIER.ranyNa));
    }
    const pula = new PulaIskier(4096, 7);
    const n = iskryZRan(pula, st, null, null);
    assert.equal(n, Math.min(oczek, NASTAWY_ISKIER.naKrok));
    for (let i = 0; i < n; i++) {
      const o = i * ISKRA_FLOAT;
      for (let q = 0; q < ISKRA_FLOAT; q++) assert.ok(Number.isFinite(pula.dane[o + q]), 'iskra bez NaN');
      assert.ok(pula.dane[o + 6] > 0, 'snop z rany w górę');
    }
    assert.equal(c.stan().liczbaNowychRan, 0, 'następny stan() — pusta lista');
    c.zwolnij();
  });
});

test('pęd i wgniecenie: trafienie ze stopniami pcha okręt wzdłuż toru i wgniata go także bez zabitej komórki (uderzenie bez krateru)', () => {
  zZiarnem(() => {
    const D = HullBodies.engine;
    for (const bron of ['armata', 'torpeda', 'yamato']) {
      const c = utworzCialoOkretu({ rany: true });
      const b = c.okret.beamHull.body;
      let zerw0 = 0; for (let i = 0; i < b.beamStore.count; i++) zerw0 += b.beamStore.broken[i];
      const w = strzal(c, 40, 30, bron);
      const dmg = MASTER_WEAPONS[BRONIE[bron]].baseDamage;
      // pęd raz na trafienie: obrażenia × noCraterPushPerDamage / masa zderzeń (kierunek +X świata dema = +x gry)
      const dv = dmg * HULL_BODY_CONFIG.noCraterPushPerDamage * b.invMass;
      assert.ok(c.okret.vx > 0.8 * dv && c.okret.vx < 1.2 * dv, `${bron}: v ${c.okret.vx.toFixed(3)} ≈ ${dv.toFixed(3)} j/s`);
      assert.ok(Math.abs(c.okret.vy) < 0.1 * dv, `${bron}: bez bocznej`);
      if (bron !== 'yamato') assert.equal(w.zabite, 0, `${bron} #1: bez dziury`);
      // wgniecenie: środek do WGNIECENIA_RANY komórki, trwałe po 2 s, nic nie ginie po krokach
      let wg = 0;
      { const st = c.stan(); for (let k = 0; k < st.cialo.length; k++) if (st.cialo[k] === 0) wg = Math.max(wg, Math.hypot(st.przesun[k * 2], st.przesun[k * 2 + 1])); }
      const pelne = D.config.impactPush * Math.min(3, dmg / 200);
      assert.ok(wg > 0.5 * Math.min(pelne, WGNIECENIE_RANY) * 15 && wg < 1.6 * WGNIECENIE_RANY * 15, `${bron}: wgniecenie tuż po ${wg.toFixed(2)} j.`);
      const zywe0 = zywych(c.stan());
      for (let i = 0; i < 120; i++) c.krok();
      const st = c.stan();
      assert.equal(zywych(st), zywe0, `${bron}: po 2 s nic nie ginie`);
      let wg2 = 0; for (let k = 0; k < st.cialo.length; k++) if (st.cialo[k] === 0) wg2 = Math.max(wg2, Math.hypot(st.przesun[k * 2], st.przesun[k * 2 + 1]));
      assert.ok(wg2 > 1, `${bron}: trwałe wgniecenie po 2 s ${wg2.toFixed(2)} j.`);
      let zerw = 0; for (let i = 0; i < b.beamStore.count; i++) zerw += b.beamStore.broken[i];
      if (bron !== 'yamato') assert.ok(zerw - zerw0 <= 12, `${bron}: płytkie wgniecenie zrywa mało belek (${zerw - zerw0})`);
      c.zwolnij();
    }
    // bez ran — dawne trafienie kadłubowi pędu nie daje
    const s = utworzCialoOkretu();
    strzal(s, 40, 30, 'armata');
    assert.equal(s.okret.vx, 0); assert.equal(s.okret.vy, 0); assert.equal(s.okret.angVel, 0);
    s.zwolnij();
  });
});

/**
 * Przebieg „bez ran” w OSOBNYM procesie (stan silnika w procesie zależy od historii: ta sama scena trafień torpedą liczy
 * się inaczej jako pierwsza i jako kolejna w procesie — także przy samym kodzie sprzed zmian), wynik — skrót stanu ciał.
 * `tryb` 'dawne' — dawne `traf` odtworzone wprost na HullBodies (sweep → impact z kraterem / `rocketCraterHit`),
 * 'nowe' — `traf` ciała z `rany: false`, 'domyslne' — ciało bez opcji.
 */
function przebiegWProcesie(tryb, bron) {
  const url = (p) => pathToFileURL(fileURLToPath(new URL(p, import.meta.url))).href;
  const kod = `
    import { BRONIE, utworzCialoOkretu } from '${url('../dema/statki-3d/fizyka/cialo.js')}';
    import { HullBodies } from '${url('../src/game/hullBodies.js')}';
    import { craterOptsFor, rocketCraterHit } from '${url('../src/game/hullCraters.js')}';
    import { MASTER_WEAPONS } from '${url('../src/data/weapons.js')}';
    let a = 12345;
    Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const tryb = ${JSON.stringify(tryb)}, bron = ${JSON.stringify(bron)};
    const c = utworzCialoOkretu(tryb === 'nowe' ? { rany: false } : {});
    function trafDawne(X, Y) {
      const w = MASTER_WEAPONS[BRONIE[bron]];
      const gx = X, gy = -Y, gdx = 1, gdy = -0;
      let best = null, bt = Infinity, sx = 0, sy = 0;
      for (const e of c.zywe) {
        const r = HullBodies.sweep(e, gx - gdx * 10, gy - gdy * 10, gx + gdx * 80, gy + gdy * 80, 0);
        if (r && r.t < bt) { bt = r.t; best = e; sx = r.worldX; sy = r.worldY; }
      }
      if (!best) return;
      const v = w.baseSpeed, vel = { x: gdx * v, y: gdy * v };
      if (w.category === 'rocket' || w.category === 'torpedo') rocketCraterHit(HullBodies, best, sx - gdx * v / 60, sy - gdy * v / 60, sx, sy, w.baseDamage, w, vel);
      else HullBodies.impact(best, sx, sy, w.baseDamage, vel, craterOptsFor(w, 'impact', w.baseDamage));
    }
    for (const [x, y] of [[40, 30], [40, 30], [-120, -60]]) {
      const p = c.naSwiat(0, x, y, [0, 0]);
      if (tryb === 'dawne') trafDawne(p[0], p[1]); else c.traf(p[0], p[1], bron, { sonda: 10, kierunek: [1, 0] });
      for (let i = 0; i < 4; i++) c.krok();
    }
    const st = c.stan();
    let h = 2166136261 >>> 0;
    const mieszaj = (u8) => { for (let i = 0; i < u8.length; i++) h = Math.imul(h ^ u8[i], 16777619) >>> 0; };
    mieszaj(new Uint8Array(st.cialo.buffer, st.cialo.byteOffset, st.cialo.byteLength));
    mieszaj(new Uint8Array(st.przesun.buffer, st.przesun.byteOffset, st.przesun.byteLength));
    const ciala = new Float64Array(st.liczbaCial * 5);
    for (let n = 0; n < st.liczbaCial; n++) { const r = st.ciala[n]; ciala.set([r.zywe, r.c, r.s, r.tx, r.ty], n * 5); }
    mieszaj(new Uint8Array(ciala.buffer));
    let zywe = 0; for (const v of st.cialo) if (v >= 0) zywe++;
    process.stdout.write(JSON.stringify({ h, zywe, liczbaCial: st.liczbaCial, polaRan: st.stopien !== undefined }));
    process.exit(0);
  `;
  const out = execFileSync(process.execPath, ['--input-type=module', '--no-warnings', '-e', kod], { encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)) });
  const wiersze = out.trim().split(/\r?\n/);
  return JSON.parse(wiersze[wiersze.length - 1]);
}

test('bez ran (?rany=0): stan ciał co do bitu jak dotychczasowe trafienie (krater na wylot) dla tego samego ziarna', () => {
  for (const bron of ['yamato', 'armata', 'torpeda']) {
    const a = przebiegWProcesie('dawne', bron), b = przebiegWProcesie('nowe', bron), d = przebiegWProcesie('domyslne', bron);
    assert.equal(b.polaRan, false, 'bez ran: stan bez pól ran');
    assert.ok(a.zywe < 876, `${bron}: trafienia coś zabiły`);
    assert.deepEqual(b, a, `${bron}: rany: false = dawne trafienie`);
    assert.deepEqual(d, a, `${bron}: ciało bez opcji = dawne trafienie`);
  }
});

test('bufory obrazu: bez ran — zera (shader liczy jak dotąd); z ranami — stopień, czas, głębokość; wiersze 1–2 żywej komórki z zerwaniem', () => {
  zZiarnem(() => {
    const c0 = utworzCialoOkretu();
    const st0 = c0.stan(), N = st0.nx * st0.ny;
    const out = new Float32Array(N * 4).fill(7);
    zapiszRany(st0, out, 0);
    for (let k = 0; k < N; k++) { assert.equal(out[k * 4], 0); assert.equal(out[k * 4 + 2], 0); }
    c0.zwolnij();
    const c = utworzCialoOkretu({ rany: true });
    strzal(c, 40, 30, 'yamato');
    const st = c.stan();
    zapiszRany(st, out, 0);
    const T = new Float32Array(N * 16), tmp = new Float32Array(2 * N);
    zapiszKomorki(st, T, 0, tmp);
    let zerw = 0;
    for (let k = 0; k < N; k++) {
      assert.equal(out[k * 4], st.stopien[k]);
      assert.equal(out[k * 4 + 2], Math.fround(st.rana[k]));
      if (st.cialo[k] >= 0 && st.zerwanie[k * 4] > CZAS_BEZ_RANY) {
        zerw++;
        assert.equal(T[k * 16 + 4], Math.fround(st.zerwanie[k * 4]), 'wiersz 1: chwila zerwania');
        assert.equal(T[k * 16 + 8], Math.fround(st.zerwaniePoza[k * 4]), 'wiersz 2: poza zerwania');
      } else if (st.cialo[k] >= 0) assert.equal(T[k * 16 + 4], -1e4, 'żywa bez zerwania: wiersz 1 jak dotąd');
    }
    assert.ok(zerw > 0);
    c.zwolnij();
  });
  // nastawy ran w uniformach materiału (strona: ?z_<nastawa>)
  for (const k of ['ranyPostrzep', 'ranyOsmal', 'ranyZar', 'ranySwiatlo']) assert.ok(Number.isFinite(NASTAWY_ZYWE[k]), k);
  const t = tablicaRan(4);
  assert.equal(t.tStopnia[0], CZAS_BEZ_RANY); assert.equal(t.zerwaniePoza[0], 1);
});

test('WGSL: materiał buduje się w Node z buforem ran (storage tylko do odczytu) w etapie fragmentu i w odłamkach', () => {
  const materialy = utworzMaterialy(MATERIALY);
  assert.ok(materialy.stanRan && materialy.stanRan.tablica.length === KOMOREK_MAX * 4, 'bufor ran: vec4 na komórkę');
  const c = utworzCialoOkretu({ rany: true });
  const ind = indeksNajblizszych(c.siatka, c.szablon);
  assert.equal(materialy.ustawSiatkeKomorek(c.siatka, ind), true);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  const pos = [], nor = [], dane = [], idx = [];
  for (let j = 0; j <= 10; j++) for (let i = 0; i <= 10; i++) { pos.push(-60 + i * 12, -40 + j * 8, 30); nor.push(0, 0, 1); dane.push(0, 0.8, 1, 0); }
  for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) { const a = j * 11 + i; idx.push(a, a + 1, a + 12, a, a + 12, a + 11); }
  const cz = { warstwa: 'pancerz', material: 'pancerz', pos: new Float32Array(pos), nor: new Float32Array(nor), dane: new Float32Array(dane), idx: new Uint32Array(idx) };
  okret.zbuduj({ bounds: { min: [-300, -200, -10], max: [320, 200, 40] }, czesci: [{ ...cz, ...przypnijCzesc(cz, c.siatka, ind), warstwa: 'pancerz', material: 'pancerz' }] });
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const zbuduj = (siatka) => {
    const b = renderer.backend.createNodeBuilder(siatka, renderer);
    b.material = siatka.material; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera();
    const sw = renderer.lighting.getNode(b.scene, b.camera);
    sw.setLights([new THREE.AmbientLight(0xffffff, 1)]);
    b.lightsNode = sw;
    b.context.material = siatka.material;
    b.build();
    return b;
  };
  const b = zbuduj(okret.siatki[0]);
  const f = b.fragmentShader;
  assert.ok(/s3dRany/.test(f), 'fragment czyta bufor ran');
  assert.ok(!/var<storage,\s*read_write>\s*s3dRany/.test(f), 'bufor ran tylko do odczytu');
  assert.ok(/discard/.test(f), 'odrzucenie');
  assert.ok(!/NaN|undefined|Infinity/.test(f) && !/NaN|undefined|Infinity/.test(b.vertexShader), 'bez NaN / undefined');
  // stan z ranami → bufor ran na GPU (zakres okrętu) bez wyjątku
  strzal(c, 0, 0, 'yamato');
  okret.ustawStan(c.stan());
  assert.ok(materialy.stanRan.tablica.some((v, i) => i % 4 === 0 && v > 0), 'bufor ran ma stopnie');
  c.zwolnij();
});
