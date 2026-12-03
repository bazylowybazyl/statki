// HUTA — BATERIA TRZECH PIECÓW, etap 7a: MAGAZYN TRZECH METALI I KOSZ ZŁOMU — MODEL (kompleks/magazyn.js z opcjami
// `layout`, `metale`, `kosz`; układ — kompleks/ukladBaterii.js `MAGAZYN_BATERII`, `KOSZ_ZLOMU`, `STREFY_B`, `PASY_STREF`,
// `PLYTY_KOSZA`; ruch — kompleks/ruchMasy.js `planBrake`). Testy w Node, bez czasu ściany (liczby kroków):
//   • domyślny magazyn (`createWarehouse()` bez nowych opcji) bit w bit jak przed etapem — hasze stanu policzone PRZED
//     zmianami (`.tmp/huta/bateria/etap7a/hasz-przed.txt`);
//   • układ: D-10 (K-W na kolumnie 2), strefy = miejsca, miejsca poza otworami posadzki, pasy stref, kosz i płyty pod nim;
//   • tor kasety: ciągłość planów, granice v / a / zryw, postój w węzłach, przepustowość (kaseta co 15,5 s, krąg co 15,4 s,
//     q 1,4 — kaseta co 11 s, seria kaset co 6 s);
//   • trzy metale: strefy, „najstarszy pierwszy” na metal, przelew bez zatrzymania dopływu, niepełne i nietypowe kasety,
//     zamówienia na towar powtarzalne z ziarna i niezależne między towarami;
//   • kosz złomu: bilans, wywóz, trzymanie w polu przy wymianie, brak przepełnienia w rytmie baterii;
//   • strumień o rytmie modelu baterii przez ≥ 2 obroty (820 s): księga 0 po każdym kroku (magazyn, metale, kosz), pęd,
//     zapas stref rośnie i maleje, nic nie czeka bez końca; stygnięcie trzech metali; krok bez alokacji.
// Strumień wyrobów to SYNTETYCZNE DZIELENIE (rytm z `createBattery` q 1,0: `.tmp/huta/bateria/etap7a/rytm-baterii.json`) —
// kopia `.tmp/huta/bateria/etap7a/strumien.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IS, IS_N, KB, KB_CAP, KB_N, KO, KO_ST, KZ, KZ_CAP, KZ_N, KZ_ST, LM, LM_N, LS, LS_N, MG, MG_CAP, MG_F, MG_N, MG_ST, ML, SH_N, SW, SW_CAP, SW_N,
  TRACK_SEG, coolCoilRec, coolSheetsRec, createWarehouse
} from '../dema/ring-dzielnice/huta/kompleks/magazyn.js';
import { evalBrake, planBrake } from '../dema/ring-dzielnice/huta/kompleks/ruchMasy.js';
import {
  HALA_B, KOSZ_ZLOMU, MAGAZYN_BATERII, MAG_K, MAG_R, PASY_STREF, PLYTY_KOSZA, POKLAD_B, STREFY_B, TOR_KASETY, TOWARY_METALI, TUNELE_B
} from '../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js';
import { bayOpenings, issueShaft } from '../dema/ring-dzielnice/huta/kompleks/magazynBryly.js';
import { METAL_FIZ, PASMO } from '../dema/ring-dzielnice/huta/formowanie/linia.js';
import { ARK, ARK_CAP, ARK_N, ARK_ST, LICZ, LICZ_N, MV_N } from '../dema/ring-dzielnice/huta/dzielenie/model.js';
import { KAS, KAS_CAP, KAS_N, KAS_ST } from '../dema/ring-dzielnice/huta/dzielenie/stojak.js';
import { KR, KR_CAP, KR_N, KR_ST } from '../dema/ring-dzielnice/huta/dzielenie/zwijanie.js';
import { COIL_LEN, ZWIJ, coilAngle } from '../dema/ring-dzielnice/huta/dzielenie/zwijanieGeom.js';
import { CHWYT, KASETA, PASS_Y, slotZ } from '../dema/ring-dzielnice/huta/dzielenie/geometria.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { RESOURCES } from '../src/data/resources.js';

const DT = 1 / 60;

// --- syntetyczne dzielenie (kopia `.tmp/huta/bateria/etap7a/strumien.mjs`) ---
const UT = 1536;
/** Zdarzenia: { t, kind: 'kas' | 'kr' | 'piece' | 'fines', metal, units, n (arkusze kasety), line (krąg), T, cu, al, len, vx }. */
function createSyntheticDivider(events) {
  const ev = events.slice().sort((a, b) => a.t - b.t);
  const KS = new Float64Array(KAS_CAP * KAS_N);
  const B = new Float64Array(ARK_CAP * ARK_N);
  const MV = new Float64Array(ARK_CAP * MV_N);
  const BA = new Float64Array(ARK_CAP);
  const L = new Float64Array(LICZ_N);
  const KRS = new Float64Array(KR_CAP * KR_N);
  const KA = new Float64Array(KR_CAP);
  let k = 0; let cK = 0; let cR = 0; let bi = 0; let seq = 1;
  const live = [];
  const landing = [];
  function advance(t) {
    // wyroby i ciała z poprzedniego kroku: za bramą / w koszu
    for (const f of live) f();
    live.length = 0;
    for (const p of landing) { B[p * ARK_N + ARK.st] = ARK_ST.WOLNY; L[LICZ.przetop] += B[p * ARK_N + ARK.units]; }
    landing.length = 0;
    while (k < ev.length && ev[k].t <= t + 1e-9) {
      const e = ev[k++];
      if (e.kind === 'kas') {
        const c = cK; cK = (cK + 1) % KAS_CAP;
        const o = c * KAS_N;
        KS[o + KAS.st] = KAS_ST.WYJAZD; KS[o + KAS.units] = e.units; KS[o + KAS.dx] = KASETA.exit.dx; KS[o + KAS.dz] = KASETA.out.dz;
        const bodies = [];
        for (let j = 0; j < e.n; j++) {
          const i = bi; bi = (bi + 1) % ARK_CAP;
          const q = i * ARK_N;
          for (let f = 0; f < ARK_N; f++) B[q + f] = 0;
          B[q + ARK.st] = ARK_ST.WYJAZD; B[q + ARK.kas] = c; B[q + ARK.slot] = j; B[q + ARK.units] = e.units / e.n;
          B[q + ARK.len] = 640; B[q + ARK.wB] = 200; B[q + ARK.wF] = 200; B[q + ARK.tB] = 9; B[q + ARK.tF] = 9; B[q + ARK.cu] = e.cu;
          B[q + ARK.dens] = (e.units / e.n) / 640; B[q + ARK.th] = Math.PI / 2; B[q + ARK.tcB] = -1; B[q + ARK.tcF] = -1;
          for (let n = 0; n < 4; n++) B[q + ARK.T0 + n] = e.T - 6 * n;
          B[q + ARK.x] = CHWYT.xStop + KASETA.exit.dx;
          B[q + ARK.z] = slotZ(j) + KASETA.out.dz;
          B[q + ARK.y] = PASS_Y + CHWYT.rise.h;
          B[q + ARK.seq] = seq++;
          MV[i * MV_N + 27] = 100;
          BA[i] = e.al;
          bodies.push(i);
        }
        live.push(() => { KS[o + KAS.st] = KAS_ST.WOLNA; for (const i of bodies) B[i * ARK_N + ARK.st] = ARK_ST.WOLNY; });
      } else if (e.kind === 'kr') {
        const c = cR; cR = (cR + 1) % KR_CAP;
        const o = c * KR_N;
        for (let f = 0; f < KR_N; f++) KRS[o + f] = 0;
        const Lc = COIL_LEN * e.units / Math.round(40.1 * UT);
        KRS[o + KR.st] = KR_ST.WYJAZD; KRS[o + KR.zw] = e.line; KRS[o + KR.units] = e.units; KRS[o + KR.L] = Lc; KRS[o + KR.Th] = coilAngle(Lc);
        KRS[o + KR.cu] = e.cu; KRS[o + KR.dens] = e.units / Lc; KRS[o + KR.tHead] = -1;
        for (let b = 0; b < ZWIJ.coil.bins; b++) KRS[o + KR.T0 + b] = e.T - 4 * b;
        KRS[o + KR.Tavg] = e.T;
        KA[c] = e.al;
        live.push(() => { KRS[o + KR.st] = KR_ST.WOLNY; });
      } else if (e.kind === 'piece') {
        const i = bi; bi = (bi + 1) % ARK_CAP;
        const q = i * ARK_N;
        for (let f = 0; f < ARK_N; f++) B[q + f] = 0;
        B[q + ARK.st] = ARK_ST.PRZETOP; B[q + ARK.units] = e.units; B[q + ARK.len] = e.len; B[q + ARK.wB] = 200; B[q + ARK.wF] = 200;
        B[q + ARK.tB] = 9; B[q + ARK.tF] = 9; B[q + ARK.cu] = e.cu; B[q + ARK.vx] = e.vx; B[q + ARK.seq] = seq++; B[q + ARK.kind] = e.rodzaj || 0;
        for (let n = 0; n < 4; n++) B[q + ARK.T0 + n] = e.T;
        BA[i] = e.al;
        L[LICZ.przetopLot] += e.units;
        landing.push(i);
        live.push(() => { L[LICZ.przetopLot] -= e.units; });
      } else if (e.kind === 'fines') {
        L[LICZ.przetop] += e.units;
      }
    }
  }
  return { view: { kas: KS, bodies: B, mov: MV, bodiesAl: BA, licz: L }, coiler: { view: { kr: KRS, krAl: KA } }, advance, events: ev };
}

/**
 * STRUMIEŃ BATERII (rytm z modelu baterii, q 1,0 — `rytm-baterii.json`): partie stal → miedź → glin; stal na zmianę kręgi /
 * kasety (od kręgów), miedź kręgi (czasem na początku mała kaseta 1 arkusza miedzi — zwijarka niegotowa), glin kasety;
 * partia: 5 pełnych wyrobów co 15,4 s + niepełny (15–30 t); między partiami 15–25 s; przy każdej zmianie metalu 2–3
 * arkusze złomu mieszanego (5 t, 400 j./s) ok. 12 s przed ostatnim wyrobem partii; drobne szczeliny cięcia 17 jedn. co 2 s.
 */
function batteryStream({ t0 = 10, tEnd = 820, seed = 7, krFirst = true } = {}) {
  let s = (seed >>> 0) || 1;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const ev = [];
  const KAS_T = [890, 787, 609];
  const KR_T = [957, 887, 640];
  const COMP = [[0.01, 0.01], [0.977, 0], [0.012, 0.977]];
  let t = t0;
  let line = 0;
  let steelKr = krFirst;
  const seq = [0, 1, 2];
  let p = 0;
  let prevLast = -1;
  while (t < tEnd) {
    const m = seq[p % 3];
    const kr = m === 1 || (m === 0 && steelKr);
    if (m === 0) steelKr = !steelKr;
    // złom mieszany przy zmianie metalu (przed wejściem nowego): 2–3 arkusze
    if (prevLast > 0) {
      const n = rnd() < 0.3 ? 3 : 2;
      for (let k = 0; k < n; k++) ev.push({ t: prevLast - 12 + 1.9 * k, kind: 'piece', units: Math.round(5.01 * UT), len: 640, vx: 398 + 12 * rnd(), T: 640 + 320 * rnd(), cu: 0.5 * rnd(), al: 0.5 * rnd(), rodzaj: 3 });
    }
    let tt = t;
    if (m === 1 && rnd() < 0.5) { tt += 3; ev.push({ t: tt, kind: 'kas', metal: 1, units: Math.round(5.005 * UT), n: 1, T: KAS_T[1], cu: 0.9645, al: 0 }); }
    for (let k = 0; k < 6; k++) {
      const full = k < 5;
      const tons = full ? (kr ? 40.13 : 40.04) : 15 + 15 * rnd();
      tt += full ? 15.4 : 15.4 * tons / 40;
      const [cu, al] = COMP[m];
      if (kr) { ev.push({ t: tt, kind: 'kr', metal: m, units: Math.round(tons * UT), line, T: KR_T[m] - 6 * (line), cu, al }); line ^= 1; }
      else { const n = Math.max(1, Math.round(tons / 5.005)); ev.push({ t: tt, kind: 'kas', metal: m, units: Math.round(n * 5.005 * UT), n, T: KAS_T[m] - 3 * rnd(), cu, al }); }
    }
    prevLast = tt;
    // pierwszy wyrób następnej partii 15–25 s po ostatnim tej
    t = tt - 0.4 + 10 * rnd();
    p++;
  }
  for (let tf = t0; tf < tEnd; tf += 2) ev.push({ t: tf + 0.37, kind: 'fines', units: 17 });
  return ev.filter((e) => e.t < tEnd);
}

/** Prosty strumień jednego kotła (stal): kaseta co `pk` s, krąg co `pr` s (Z1 / Z2 na zmianę), od `t0` do `t1`. */
function steelStream({ t0 = 5, t1 = 600, pk = 15.5, pr = 15.4 } = {}) {
  const ev = [];
  for (let t = t0; t < t1; t += pk) ev.push({ t, kind: 'kas', metal: 0, units: Math.round(8 * 5.01 * UT), n: 8, T: 905, cu: 0, al: 0 });
  let line = 0;
  for (let t = t0 + 7; t < t1; t += pr) { ev.push({ t, kind: 'kr', metal: 0, units: Math.round(40.1 * UT), line, T: 965, cu: 0, al: 0 }); line ^= 1; }
  return ev;
}

// ---------------------------------------------------------------------------------------------------------------------
/** FNV-1a po bajtach tablic (bit w bit). */
function hashArrays(list) {
  let h = 0x811c9dc5 >>> 0;
  for (const a of list) {
    const u8 = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (let i = 0; i < u8.length; i++) { h ^= u8[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  }
  return h >>> 0;
}
const viewArrays = (M) => { const V = M.view; return [V.p, V.sh, V.cr, V.sw, V.lf, V.is, V.l, V.pd, V.poc, V.ioc, V.ord, V.lat, V.xs]; };
const OPT_B = { layout: MAGAZYN_BATERII, metale: true, kosz: KOSZ_ZLOMU };
/** Przebieg magazynu na zdarzeniach do `tEnd` [s]; `each(M, k)` po każdym kroku. */
function run(M, ev, tEnd, each = null) {
  const D = createSyntheticDivider(ev);
  for (let k = 0; k < Math.round(tEnd / DT); k++) { D.advance(M.time + DT); M.step(D, DT); if (each) each(M, k, D); }
  return D;
}
const kas = (t, metal, n = 8) => ({ t, kind: 'kas', metal, units: Math.round(n * 5.005 * UT), n, T: [890, 787, 609][metal], cu: metal === 1 ? 0.97 : 0.01, al: metal === 2 ? 0.977 : 0.01 });
const kr = (t, metal, line) => ({ t, kind: 'kr', metal, units: Math.round(40.13 * UT), line, T: [957, 887, 640][metal], cu: metal === 1 ? 0.977 : 0.01, al: metal === 2 ? 0.977 : 0 });
const zoneOfP = (P, o) => {
  const S = (P[o + MG.typ] === 0 ? MAGAZYN_BATERII.K : MAGAZYN_BATERII.R).strefy;
  return S.findIndex((Z) => Z.metal === P[o + MG.metal]);
};

test('magazyn baterii: domyślny magazyn bit w bit jak przed etapem 7a (hasze stanu sprzed zmian)', () => {
  // pusty strumień (zapas startowy, zamówienia, suwnice) — 70 s
  {
    const M = createWarehouse({ metal: 0 });
    run(M, [], 70);
    assert.equal(hashArrays(viewArrays(M)), 947672347, 'pusty');
  }
  // strumień stali (kaseta co 15,5 s, krąg co 15,4 s) — 620 s
  {
    const M = createWarehouse({ metal: 0, seed: 23 });
    run(M, steelStream({ t1: 600 }), 620);
    assert.equal(hashArrays(viewArrays(M)), 1662503064, 'stal');
    assert.equal(M.metale, false); assert.equal(M.track, false); assert.equal(M.kosz, false);
    assert.equal(M.view.ord.length, 6, 'dwa strumienie zamówień jak przed etapem');
  }
  // miedź, bez zamówień (pełny magazyn — wydanie z marszu) — 420 s
  {
    const M = createWarehouse({ metal: 1, seed: 5, zamowienia: false });
    run(M, steelStream({ t1: 400, pk: 13, pr: 14 }), 420);
    assert.equal(hashArrays(viewArrays(M)), 3720989543, 'miedź, pełny');
  }
});

test('magazyn baterii — układ: K-W na kolumnie 2 (D-10), strefy = miejsca połów, miejsca poza otworami, pasy stref, kosz i jego płyty', () => {
  assert.deepEqual(MAG_K.issue.map((q) => [...q]), [[2, 0], [4, 0]]);
  assert.equal(MAG_K.place.flat().length, 12);
  assert.equal(MAG_R.place.flat().length, 14);
  const key = (q) => `${q[0]},${q[1]}`;
  for (const [id, B] of [['K', MAG_K], ['R', MAG_R]]) {
    // strefy: te same miejsca co pierścienie połów (każde w jednej strefie, w swojej połowie)
    for (let h = 0; h < 2; h++) {
      const zs = STREFY_B[id].flatMap((Z) => Z.place[h].map(key)).sort();
      assert.deepEqual(zs, B.place[h].map(key).sort(), `${id}: strefy połowy ${h} = miejsca połowy`);
      for (const [c] of B.place[h]) assert.ok((h === 0 ? B.W : B.E).includes(c), `${id}: miejsce w kolumnie innej połowy`);
    }
    for (const Z of STREFY_B[id]) {
      assert.ok(Z.place[0].length > 0 && Z.place[1].length > 0, `${id} ${Z.nazwa}: strefa w obu połowach`);
      assert.equal(Z.towar, TOWARY_METALI[Z.metal]);
      assert.ok(RESOURCES[Z.towar], `towar ${Z.towar}`);
    }
    // miejsca: nie na otworach posadzki (szyby podnośników, szyby wydawania, szczelina toru), nie na podnośnikach i wydawaniu
    const holes = bayOpenings(B);
    const used = new Set([...B.lifts.map(key), ...B.issue.map(key)]);
    for (const q of B.place.flat()) {
      assert.ok(!used.has(key(q)), `${id}: miejsce ${key(q)} na podnośniku albo wydawaniu`);
      const r = [B.cols[q[0]] - B.hx - 12, B.rows[q[1]] - B.hz - 12, B.cols[q[0]] + B.hx + 12, B.rows[q[1]] + B.hz + 12];
      for (const o of holes) assert.ok(r[2] <= o[0] || r[0] >= o[2] || r[3] <= o[1] || r[1] >= o[3], `${id}: miejsce ${key(q)} nad otworem ${o.map((v) => v.toFixed(0))}`);
    }
  }
  // pojemność stref ≥ partia (5 pełnych + niepełny ≈ 6) w K; R — po 3 kręgi na połowę
  assert.deepEqual(STREFY_B.K.map((Z) => Z.place.flat().length), [6, 6]);
  assert.deepEqual(STREFY_B.R.map((Z) => Z.place.flat().length), [6, 8]);
  for (const Z of STREFY_B.R) for (const h of [0, 1]) assert.ok(Z.place[h].length >= 3);
  // pasy stref: pod swoimi miejscami, bez nachodzenia
  for (let i = 0; i < PASY_STREF.length; i++) for (let j = i + 1; j < PASY_STREF.length; j++) {
    const a = PASY_STREF[i].r; const b = PASY_STREF[j].r;
    if (PASY_STREF[i].bay !== PASY_STREF[j].bay) continue;
    assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `pasy ${i} i ${j} nachodzą`);
  }
  for (const [id, B] of [['K', MAG_K], ['R', MAG_R]]) STREFY_B[id].forEach((Z, z) => {
    for (const q of Z.place.flat()) {
      const x = B.cols[q[0]]; const zz = B.rows[q[1]];
      assert.ok(PASY_STREF.some((p) => p.bay === id && p.strefa === z && p.r[0] < x - B.hx && p.r[2] > x + B.hx && p.r[1] < zz - B.hz && p.r[3] > zz + B.hz), `${id}: miejsce ${key(q)} bez pasa strefy`);
    }
  });
  // KOSZ: w osi tunelu przetopu za wylotem, wierzch pod dnem tunelu, arkusz 640 j. z luzem mieści się w środku
  const K = KOSZ_ZLOMU;
  const tun = TUNELE_B.find((t) => t[0] === 'przetop')[1];
  assert.ok(K.x0 >= tun.x1 && K.z0 <= tun.z0 && K.z1 >= tun.z1);
  assert.ok(K.y0 + K.h < tun.bottom);
  assert.ok(K.x1 - K.x0 - 2 * K.wall - 2 * K.pole.luz >= 640, 'arkusz w koszu');
  assert.ok(K.wylotX <= K.x0 && K.wylotX >= tun.x0, 'koniec lotu w tunelu przed koszem');
  // droga kosza na odbiór (+z, potem −x) i z powrotem omija słupki tunelu przetopu (jak `seamTunnelPosts`)
  const posts = [];
  { const xa = HALA_B.x1 + 80; const xb = tun.x1 - 40; const n = Math.max(1, Math.round((xb - xa) / 300)); for (let k = 0; k <= n; k++) for (const z of [tun.z0 + 8, tun.z1 - 8]) posts.push([xa + (xb - xa) * k / n, z]); }
  const sweep = [[K.x0, K.z0, K.x1, K.odbior.z1], [K.odbior.x0, K.odbior.z0, K.x1, K.odbior.z1]];
  for (const r of sweep) for (const [px, pz] of posts) assert.ok(px + 8 <= r[0] || px - 8 >= r[2] || pz + 8 <= r[1] || pz - 8 >= r[3], `kosz zahacza słupek tunelu (${px.toFixed(0)}, ${pz})`);
  // płyty pod koszem: bez nakładania z `POKLAD_B` i ze sobą; kosz na łapaniu i na odbiorze stoi na płytach (z płytą tuneli)
  const all = [...POKLAD_B, ...PLYTY_KOSZA];
  for (const p of PLYTY_KOSZA) for (const q of all) {
    if (p === q) continue;
    const a = p.r; const b = q.r;
    assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `płyta ${p.id} nachodzi na ${q.id}`);
  }
  const onPlates = (x, z) => all.some((p) => x >= p.r[0] - 1e-6 && x <= p.r[2] + 1e-6 && z >= p.r[1] - 1e-6 && z <= p.r[3] + 1e-6);
  for (const r of [[K.x0, K.z0, K.x1, K.z1], [K.odbior.x0, K.odbior.z0, K.odbior.x1, K.odbior.z1], ...sweep]) {
    for (let x = r[0]; x <= r[2] + 1e-6; x += (r[2] - r[0]) / 12) for (let z = r[1]; z <= r[3] + 1e-6; z += (r[3] - r[1]) / 6) assert.ok(onPlates(x, z), `kosz (${x.toFixed(0)}, ${z.toFixed(0)}) bez płyty`);
  }
});

test('magazyn baterii — tor kasety: plany ciągłe od spoczynku do spoczynku w każdym węźle, granice v / a / zryw, przepustowość', (t) => {
  const M = createWarehouse(OPT_B);
  const V = M.view;
  const lim = MAGAZYN_BATERII.przesuw.lim;
  // węzły: koniec toru WYJAZD, zakręty, węzły pośrednie (odcinki ≤ TRACK_SEG), węzły podnośników E i W
  const NX = V.ndx; const NZ = V.ndz;
  assert.equal(NX[0], TOR_KASETY.pts[0][0]); assert.equal(NZ[0], TOR_KASETY.pts[0][1]);
  for (let k = 1; k < NX.length; k++) assert.ok(Math.hypot(NX[k] - NX[k - 1], NZ[k] - NZ[k - 1]) <= TRACK_SEG + 1e-6, `odcinek ${k}`);
  assert.ok(V.jn[0] > V.jn[1], 'węzeł podnośnika W za węzłem E');
  assert.equal(NX[V.jn[0]], MAG_K.cols[MAG_K.lifts[0][0]]); assert.equal(NX[V.jn[1]], MAG_K.cols[MAG_K.lifts[1][0]]);
  // kaseta co 15,5 s przez 400 s (glin i stal na zmianę po 3) + kręgi co 15,4 s
  const ev = [];
  for (let t = 5, k = 0; t < 400; t += 15.5, k++) ev.push(kas(t, Math.floor(k / 3) % 2 ? 0 : 2));
  for (let t = 9, l = 0; t < 400; t += 15.4, l ^= 1) ev.push(kr(t, 1, l));
  const prev = new Map();
  const S = { vMax: 0, aMax: 0, jMax: 0, jump: 0, stops: 0, onNode: 0, bad: 0, toLift: [] };
  const seen = new Map();
  run(M, ev, 460, (Mw) => {
    const P = V.p;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      const st = P[o + MG.st];
      if (st === MG_ST.WOLNY || P[o + MG.typ] !== 0 || P[o + MG.born] < 0) continue;
      const id = P[o + MG.id];
      if (!seen.has(id)) seen.set(id, { born: P[o + MG.born], lift: null });
      if (st === MG_ST.PODNOSNIK && seen.get(id).lift === null) seen.get(id).lift = Mw.time;
      const onTrack = st === MG_ST.TOR || st === MG_ST.PRZESUW || st === MG_ST.BUFOR;
      if (!onTrack) { prev.delete(id); continue; }
      const v = Math.hypot(P[o + MG.vx], P[o + MG.vz]);
      const a = Math.hypot(P[o + MG.ax], P[o + MG.az]);
      S.vMax = Math.max(S.vMax, v); S.aMax = Math.max(S.aMax, a);
      if (st === MG_ST.BUFOR) {
        S.stops++;
        const k = P[o + MG.loc];
        if (Math.abs(P[o + MG.x] - NX[k]) > 1e-6 || Math.abs(P[o + MG.z] - NZ[k]) > 1e-6 || v !== 0) S.onNode++;
      }
      const q = prev.get(id);
      if (q) {
        // ciągłość: przyrost drogi zgodny z prędkością (średnią z dwóch chwil), przyspieszenie bez skoków (zryw ≤ granica)
        const ds = Math.hypot(P[o + MG.x] - q.x, P[o + MG.z] - q.z);
        const vm = 0.5 * (v + q.v);
        if (Math.abs(ds - vm * DT) > 0.05) S.jump = Math.max(S.jump, Math.abs(ds - vm * DT));
        S.jMax = Math.max(S.jMax, Math.hypot(P[o + MG.ax] - q.ax, P[o + MG.az] - q.az) / DT);
      }
      prev.set(id, { x: P[o + MG.x], z: P[o + MG.z], v, ax: P[o + MG.ax], az: P[o + MG.az] });
    }
    const a = Mw.audit();
    if (a.balance !== 0 || a.mismatch !== 0) S.bad++;
  });
  assert.ok(S.vMax <= lim[0] + 1e-9 && S.aMax <= lim[1] + 1e-6, `granice v ${S.vMax.toFixed(1)}, a ${S.aMax.toFixed(1)}`);
  // zryw ≤ granica (różnica przyspieszeń z kroku: ≤ j · (1 + błąd próbkowania))
  assert.ok(S.jMax <= lim[2] * 1.05, `zryw ${S.jMax.toFixed(0)} j./s³ (granica ${lim[2]})`);
  assert.equal(S.jump, 0, `skok położenia ${S.jump}`);
  assert.ok(S.stops > 0 && S.onNode === 0, 'postój w węźle: w punkcie węzła, w spoczynku');
  assert.equal(S.bad, 0);
  assert.equal(V.l[ML.awaria], 0, 'koniec toru zajęty drugi raz');
  const toLift = [...seen.values()].filter((r) => r.lift !== null).map((r) => r.lift - r.born);
  t.diagnostic(`tor: v ≤ ${S.vMax.toFixed(1)}, a ≤ ${S.aMax.toFixed(1)}, zryw ≤ ${S.jMax.toFixed(0)}, postojów w węzłach ${S.stops} kroków, koniec toru → podnośnik ${Math.min(...toLift).toFixed(1)}…${Math.max(...toLift).toFixed(1)} s`);
  assert.ok(toLift.length >= 20 && Math.max(...toLift) < 60, `koniec toru → podnośnik ${Math.min(...toLift).toFixed(1)}…${Math.max(...toLift).toFixed(1)} s`);
  // przepustowość: q 1,4 (kaseta co 11 s przez 600 s), seria 6 kaset co 7 s; kręgi co 15,4 s jak dziś (bez toru kasety)
  for (const [name, evs, tEnd] of [
    ['co 11 s', Array.from({ length: 54 }, (_, k) => kas(5 + 11 * k, Math.floor(k / 6) % 2 ? 0 : 2)), 660],
    ['seria 6 co 7 s', Array.from({ length: 36 }, (_, k) => kas(5 + Math.floor(k / 6) * 93 + (k % 6) * 7, (k % 6) % 2 ? 0 : 2, k % 6 === 5 ? 3 : 8)), 600]
  ]) {
    const M2 = createWarehouse({ ...OPT_B, zamowienia: true });
    run(M2, evs, tEnd);
    assert.equal(M2.view.l[ML.awaria], 0, `${name}: koniec toru zajęty drugi raz`);
    assert.equal(M2.view.l[ML.przyjete], evs.reduce((s, e) => s + e.units, 0), `${name}: wszystkie kasety przyjęte`);
  }
});

test('magazyn baterii — trzy metale: strefy, najstarszy pierwszy na metal, przelew bez zatrzymania dopływu, niepełne i nietypowe kasety', (t) => {
  const M = createWarehouse(OPT_B);
  const V = M.view;
  // strumień baterii + mała kaseta miedzi (zwijarka niegotowa) na początku partii miedzi i niepełne kasety przy zmianach
  const ev = batteryStream({ tEnd: 780, seed: 11 });
  ev.push(kas(130, 1, 1));
  assert.ok(ev.some((e) => e.kind === 'kas' && e.n < 8 && e.metal !== 1), 'niepełne kasety w strumieniu');
  const S = { wrongZone: 0, fifoMax: 0, nietyp: [], partial: [], massBad: 0, issueStarts: 0 };
  const prevSt = new Float64Array(MG_CAP);
  const placed = new Map();
  run(M, ev, 820, () => {
    const P = V.p;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      const st = P[o + MG.st];
      if (st !== MG_ST.WOLNY && P[o + MG.typ] === 0 && Math.abs(P[o + MG.mass] - (KASETA.mass + P[o + MG.units] / UT)) > 1e-9) S.massBad++;
      if (st === MG_ST.MIEJSCE) {
        // miejsce w strefie metalu wyrobu
        if (V.pls[P[o + MG.loc]] !== zoneOfP(P, o)) S.wrongZone++;
        if (P[o + MG.born] >= 0 && P[o + MG.typ] === 0 && P[o + MG.units] < 7 * 5 * UT) S.partial.push(P[o + MG.id]);
        placed.set(P[o + MG.id], true);
      }
      // początek wydania z miejsca: ilu starszych tej strefy jeszcze stoi (dwie suwnice — do 3)
      if (st === MG_ST.SUWNICA && prevSt[i] === MG_ST.MIEJSCE && !(P[o + MG.flag] & MG_F.PRZELEW)) {
        S.issueStarts++;
        let older = 0;
        for (let j = 0; j < MG_CAP; j++) {
          const q = j * MG_N;
          if (P[q + MG.st] === MG_ST.MIEJSCE && P[q + MG.typ] === P[o + MG.typ] && zoneOfP(P, q) === zoneOfP(P, o) && P[q + MG.born] < P[o + MG.born] && !(P[q + MG.flag] & 4)) older++;
        }
        S.fifoMax = Math.max(S.fifoMax, older);
      }
      if (st === MG_ST.WYDANIE && (P[o + MG.flag] & MG_F.NIETYP) && !S.nietyp.includes(P[o + MG.id])) S.nietyp.push(P[o + MG.id]);
      prevSt[i] = st;
    }
  });
  t.diagnostic(`wydań z miejsc ${S.issueStarts}, najwięcej starszych tej strefy ${S.fifoMax}, niepełnych kaset na miejscach ${new Set(S.partial).size}, nietypowych ${S.nietyp.length}, przelew ${V.l[ML.przelew]}; strefy: ${M.streams.map((q, s) => `${q.towar}@${q.bay} ${V.ls[s * LS_N + LS.min]}…${V.ls[s * LS_N + LS.max]}/${V.ls[s * LS_N + LS.cap]}`).join(', ')}`);
  assert.equal(S.wrongZone, 0, 'wyrób poza strefą swojego metalu');
  assert.equal(S.massBad, 0, 'masa kasety (rama + arkusze) — także niepełnej');
  assert.ok(S.partial.length >= 2, 'niepełne kasety stoją w strefie jak pełne');
  assert.ok(S.issueStarts >= 20 && S.fifoMax <= 3, `najstarszy pierwszy na metal: ${S.issueStarts} wydań, najwyżej ${S.fifoMax} starszych tej strefy`);
  // mała kaseta miedzi w składzie K (bez strefy miedzi): prosto na wydawanie jako `copper_wire`, nigdy na miejsce
  assert.ok(S.nietyp.length >= 1, 'kaseta miedzi wydana jako nietypowa');
  assert.ok(V.lm[1 * LM_N + LM.nietyp] >= 1);
  // przelew nie zatrzymuje dopływu, nic nie czeka bez końca
  assert.equal(V.l[ML.awaria], 0);
  for (let s = 0; s < M.streams.length; s++) {
    const q = s * LS_N;
    assert.ok(V.ls[q + LS.max] > V.ls[q + LS.min], `strefa ${M.streams[s].towar} (${M.streams[s].bay}): zapas stoi w miejscu`);
    assert.ok(V.ls[q + LS.zam] >= 3 && V.ls[q + LS.wyd] >= 3, `strefa ${M.streams[s].towar}: zamówienia ${V.ls[q + LS.zam]}, wydane ${V.ls[q + LS.wyd]}`);
    assert.ok(V.ls[q + LS.czeka] <= 6, `strefa ${M.streams[s].towar}: zamówień czeka ${V.ls[q + LS.czeka]}`);
  }
  // towary wydawania: z każdego metalu (konto metalu = towar)
  for (let m = 0; m < 3; m++) assert.ok(V.lm[m * LM_N + LM.nWyd] >= 3, `wydane ${TOWARY_METALI[m]}`);
});

test('magazyn baterii — zamówienia na towar: powtarzalne z ziarna, osobne losowania (towar składu K nie zależy od kręgów)', () => {
  const evAll = batteryStream({ tEnd: 520, seed: 7 });
  const evK = evAll.filter((e) => e.kind !== 'kr');
  const snap = (M) => ({ ord: Array.from(M.view.ord), ls: Array.from(M.view.ls), h: hashArrays(viewArrays(M)) });
  const a = createWarehouse({ ...OPT_B, seed: 23 }); run(a, evAll, 540);
  const b = createWarehouse({ ...OPT_B, seed: 23 }); run(b, evAll, 540);
  const c = createWarehouse({ ...OPT_B, seed: 24 }); run(c, evAll, 540);
  const d = createWarehouse({ ...OPT_B, seed: 23 }); run(d, evK, 540);
  assert.deepEqual(snap(a), snap(b), 'powtarzalnie');
  assert.notDeepEqual(snap(a).ord, snap(c).ord, 'inne ziarno — inne zamówienia');
  // strumienie K (strefy 0, 1) — te same chwile i liczby zamówień bez kręgów w R
  const NSR = a.streams.length;
  for (let s = 0; s < NSR; s++) {
    if (a.streams[s].bay !== 0) continue;
    for (const off of [0, NSR, 2 * NSR]) assert.equal(a.view.ord[off + s], d.view.ord[off + s], `strumień ${a.streams[s].towar}`);
    assert.equal(a.view.ls[s * LS_N + LS.zam], d.view.ls[s * LS_N + LS.zam]);
  }
  assert.deepEqual(a.streams.map((s) => s.towar), ['aluminum', 'steel', 'steel', 'copper_wire']);
});

test('magazyn baterii — kosz złomu: kawałki z tunelu do kosza (pole hamuje), wywóz partią, trzymanie w polu przy wymianie, bilans', () => {
  // A: rytm baterii 820 s — wywóz, bez przepełnienia
  {
    const M = createWarehouse(OPT_B);
    const V = M.view;
    const ev = batteryStream({ tEnd: 780, seed: 7 });
    const pieces = ev.filter((e) => e.kind === 'piece');
    let bad = 0; let first = null; let posJump = 0;
    let px = V.ko[KO.x]; let pz = V.ko[KO.z];
    run(M, ev, 820, (Mw) => {
      const a = Mw.audit();
      if (Math.abs(a.kosz.balance) > 1e-6 || a.kosz.mismatch > 1e-6) { bad++; if (!first) first = { t: Mw.time, k: a.kosz }; }
      const d = Math.hypot(V.ko[KO.x] - px, V.ko[KO.z] - pz);
      if (d > KOSZ_ZLOMU.lim[0] * DT + 1e-6) posJump = Math.max(posJump, d);
      px = V.ko[KO.x]; pz = V.ko[KO.z];
    });
    assert.equal(bad, 0, `księga kosza: ${JSON.stringify(first)}`);
    assert.equal(posJump, 0, 'kosz skacze');
    assert.equal(V.ko[KO.nIn], pieces.length, 'każdy kawałek złapany');
    assert.equal(V.ko[KO.negFines], 0, 'drobne < 0 (kawałek bez masy w koncie PRZETOP)');
    assert.equal(V.ko[KO.overflow], 0, 'kosz przepełniony');
    assert.ok(V.ko[KO.nWym] >= 2, `wywozy: ${V.ko[KO.nWym]}`);
    assert.ok(V.ko[KO.maxU] <= KOSZ_ZLOMU.pojemnosc * UT && V.ko[KO.maxU] >= KOSZ_ZLOMU.prog * UT);
    assert.ok(V.ko[KO.aBrake] <= KOSZ_ZLOMU.pole.aMax, `hamowanie ${V.ko[KO.aBrake].toFixed(0)} j./s²`);
    const wej = V.ko[KO.inU];
    const sum = ev.filter((e) => e.kind === 'piece' || e.kind === 'fines').reduce((s, e) => s + e.units, 0);
    assert.equal(wej, sum, 'wejście kosza = złom z PRZETOPU');
  }
  // B: wymiana w toku, gdy przylatują kawałki — pole trzyma je w powietrzu, po powrocie pustego kosza opadają na stos
  {
    const M = createWarehouse(OPT_B);
    const V = M.view;
    const ev = [];
    for (let k = 0; k < 6; k++) ev.push({ t: 5 + 2 * k, kind: 'piece', units: Math.round(5.01 * UT), len: 640, vx: 400, T: 900, cu: 0.4, al: 0.1 });
    for (let k = 0; k < 3; k++) ev.push({ t: 32 + 2 * k, kind: 'piece', units: Math.round(5.01 * UT), len: 640, vx: 405, T: 880, cu: 0.1, al: 0.5 });
    ev.push({ t: 33, kind: 'fines', units: 40 });
    const S = { held: 0, states: new Set(), braking: [], yMin: Infinity };
    let bad = 0;
    run(M, ev, 120, (Mw) => {
      S.states.add(V.ko[KO.st]);
      for (let k = 0; k < KZ_CAP; k++) {
        const o = k * KZ_N;
        if (V.kz[o + KZ.st] === KZ_ST.TRZYMA) S.held = Math.max(S.held, 1);
        if (V.kz[o + KZ.st] !== KZ_ST.WOLNY) S.yMin = Math.min(S.yMin, V.kz[o + KZ.y]);
      }
      const a = Mw.audit();
      if (Math.abs(a.kosz.balance) > 1e-6 || a.kosz.mismatch > 1e-6) bad++;
    });
    assert.equal(bad, 0);
    assert.ok(S.states.has(KO_ST.DO_ODBIORU) && S.states.has(KO_ST.ODBIOR) && S.states.has(KO_ST.POWROT), 'wymiana: na odbiór, postój, powrót');
    assert.equal(V.ko[KO.nWym], 1);
    assert.ok(V.ko[KO.nHeldMax] >= 1, 'pole trzymało kawałki w czasie wymiany');
    assert.equal(V.ko[KO.st], KO_ST.STOI);
    assert.equal(V.ko[KO.n], 3, 'trzymane kawałki na stosie pustego kosza');
    assert.equal(V.ko[KO.wydN], 6);
    assert.ok(Math.abs(V.ko[KO.fines] - 40) < 1e-9, 'drobne trzymane w polu — na dno po powrocie');
    assert.ok(S.yMin >= KOSZ_ZLOMU.y0 + KOSZ_ZLOMU.floor - 1e-6, 'kawałek pod dnem kosza');
    // stos: arkusze jeden na drugim w obrysie wnętrza kosza
    let n = 0;
    for (let j = 0; j < KB_CAP; j++) {
      const b = j * KB_N;
      if (V.kb[b + KB.st] === 0) continue;
      n++;
      const x0 = V.ko[KO.x] + V.kb[b + KB.dx] - V.kb[b + KB.len] / 2;
      const x1 = V.ko[KO.x] + V.kb[b + KB.dx] + V.kb[b + KB.len] / 2;
      assert.ok(x0 >= KOSZ_ZLOMU.x0 + KOSZ_ZLOMU.wall - 1e-6 && x1 <= KOSZ_ZLOMU.x1 - KOSZ_ZLOMU.wall + 1e-6, `arkusz poza koszem ${x0.toFixed(0)}…${x1.toFixed(0)}`);
      assert.ok(V.kb[b + KB.y] + V.kb[b + KB.t] <= KOSZ_ZLOMU.h - KOSZ_ZLOMU.floor, 'stos ponad kosz');
    }
    assert.equal(n, 3);
  }
  // hamowanie pola: S5 od v0 do 0 na drodze D — prędkość względna 0 na końcu, a i zryw ciągłe
  const PB = new Float64Array(3); const R = new Float64Array(4);
  const T = planBrake(700, 410, PB);
  evalBrake(PB, 0, R); assert.ok(R[1] === 410 && R[2] === 0);
  evalBrake(PB, T, R); assert.ok(R[0] === 700 && R[1] === 0 && R[2] === 0);
  let am = 0;
  for (let k = 1; k < 400; k++) { evalBrake(PB, T * k / 400, R); am = Math.max(am, -R[2]); assert.ok(R[1] >= 0 && R[1] <= 410); }
  assert.ok(Math.abs(am - 1.875 * 410 / T) < 1, `a_max ${am.toFixed(1)}`);
});

test('magazyn baterii — strumień o rytmie baterii przez ≥ 2 obroty: księga 0 po każdym kroku (magazyn, metale, kosz), pęd, zapas stref rośnie i maleje', () => {
  const M = createWarehouse(OPT_B);
  const V = M.view;
  const ev = batteryStream({ tEnd: 800, seed: 19 });
  let bad = 0; let first = null; let ped = 0;
  const zoneSeries = M.streams.map(() => []);
  const waitLift = new Map();
  let waitMax = 0;
  run(M, ev, 840, (Mw, k) => {
    const a = Mw.audit();
    const ok = a.balance === 0 && a.mismatch === 0 && a.metale.every((x) => Math.abs(x) < 1e-6) && Math.abs(a.kosz.balance) < 1e-6 && a.kosz.mismatch < 1e-6;
    if (!ok) { bad++; if (!first) first = { t: Mw.time, a }; }
    ped = Math.max(ped, Math.abs(a.ped[0]), Math.abs(a.ped[1]), Math.abs(a.ped[2]));
    if (k % 60 === 0) for (let s = 0; s < M.streams.length; s++) zoneSeries[s].push(V.ls[s * LS_N + LS.n]);
    // wyrób na górze podnośnika czeka na suwnicę — ograniczenie
    const P = V.p;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      const id = P[o + MG.id];
      if (P[o + MG.st] === MG_ST.WEJSCIE) { if (!waitLift.has(id)) waitLift.set(id, Mw.time); waitMax = Math.max(waitMax, Mw.time - waitLift.get(id)); }
    }
  });
  assert.equal(bad, 0, `księga ≠ 0: ${JSON.stringify(first)}`);
  assert.ok(ped < 1e-6, `pęd: ${ped}`);
  assert.equal(V.l[ML.awaria], 0);
  assert.ok(waitMax < 40, `wyrób na podnośniku czekał ${waitMax.toFixed(1)} s`);
  // zapas każdej strefy rośnie i maleje (co najmniej 3 zmiany kierunku), strefa nie stoi pusta ani pełna cały czas
  for (let s = 0; s < M.streams.length; s++) {
    const z = zoneSeries[s];
    let turns = 0; let dir = 0;
    for (let i = 1; i < z.length; i++) { const d = Math.sign(z[i] - z[i - 1]); if (d && d !== dir) { if (dir) turns++; dir = d; } }
    const cap = V.ls[s * LS_N + LS.cap];
    assert.ok(turns >= 3, `${M.streams[s].towar} (${M.streams[s].bay}): zapas zmienia kierunek ${turns} razy`);
    assert.ok(z.filter((n) => n > 0 && n < cap).length > z.length / 4, `${M.streams[s].towar}: strefa prawie zawsze pusta albo pełna`);
  }
  // wejście i wyjście: przyjęte + zapas = w magazynie + wydane (konta metali)
  let wej = 0; let wyd = 0;
  for (let m = 0; m < 3; m++) { wej += V.lm[m * LM_N + LM.wej]; wyd += V.lm[m * LM_N + LM.wyd]; }
  assert.equal(wej, V.l[ML.przyjete] + V.l[ML.zapas]);
  assert.equal(wyd, V.l[ML.wydK] + V.l[ML.wydR]);
});

test('magazyn baterii — stygnięcie per metal: wzór elementu (emisyjność, pojemność cieplna glinu), T przy wydaniu', (t) => {
  // arkusz glinu: krok magazynu = wzór `metal()` + `coolBody` elementu dzielenia
  const MS = METAL_FIZ[0]; const MC = METAL_FIZ[1]; const MA = METAL_FIZ[2];
  const S = new Float64Array(SH_N);
  S[ARK.len] = 640; S[ARK.wB] = 200; S[ARK.wF] = 200; S[ARK.tB] = 9; S[ARK.tF] = 9; S[ARK.cu] = 0.02; S[ARK.slot] = 0;
  for (let q = 0; q < 4; q++) S[ARK.T0 + q] = 600;
  const A = Float64Array.of(0.96);
  const IO = Float64Array.of(1 / 60);
  coolSheetsRec(S, 0, 1, IO, A, 0);
  const es = MS.es + (MC.es - MS.es) * 0.02 + (MA.es - MS.es) * 0.96;
  const e = 2 * (640 + 200) / (640 * 200) + 2 / 9;
  const k = PASMO.Kr * es * e * (1 / 60) / (1 + (MA.cv - 1) * 0.96);
  const tr = 600 / PASMO.Tref;
  const want = 600 - k * (tr ** 4 - (PASMO.Tenv / PASMO.Tref) ** 4);
  assert.ok(Math.abs(S[ARK.T0] - want) < 1e-9, `glin: ${S[ARK.T0]} / ${want}`);
  // krąg: udział glinu w IO[1] (jak `coolCoil` zwijarki)
  const R = new Float64Array(KR_N); const R2 = new Float64Array(KR_N);
  R[KR.L] = COIL_LEN; R[KR.Th] = coilAngle(COIL_LEN); R[KR.cu] = 0;
  for (let b = 0; b < ZWIJ.coil.bins; b++) R[KR.T0 + b] = 900;
  R2.set(R);
  coolCoilRec(R, 0, Float64Array.of(1, 0));
  coolCoilRec(R2, 0, Float64Array.of(1, 0.97));
  assert.ok(900 - R2[KR.Tavg] < 900 - R[KR.Tavg], 'krąg glinu stygnie wolniej (emisyjność 0,25)');
  // w magazynie: T przy wydaniu — stal stygnie szybciej niż glin; wyrób przy wydaniu chłodniejszy niż przy wjeździe
  const M = createWarehouse(OPT_B);
  const V = M.view;
  const out = { kas: [[], [], []], kr: [[], [], []] };
  const ev = batteryStream({ tEnd: 780, seed: 7 });
  run(M, ev, 820, () => {
    const P = V.p;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      if (P[o + MG.st] !== MG_ST.WYDANIE || P[o + MG.born] < 0 || P[o + MG.tW] !== M.time) continue;
      (P[o + MG.typ] === 0 ? out.kas : out.kr)[P[o + MG.metal]].push([P[o + MG.Tin], P[o + MG.Tavg], P[o + MG.flag] & MG_F.PRZELEW]);
    }
  });
  const rng = (l) => (l.length ? `${Math.min(...l.map((q) => q[1])).toFixed(0)}…${Math.max(...l.map((q) => q[1])).toFixed(0)} K (wjazd ${Math.min(...l.map((q) => q[0])).toFixed(0)}…${Math.max(...l.map((q) => q[0])).toFixed(0)}, ${l.length} szt.)` : '—');
  t.diagnostic(`T przy wydaniu — kasety: stal ${rng(out.kas[0])}, miedź ${rng(out.kas[1])}, glin ${rng(out.kas[2])}; kręgi: stal ${rng(out.kr[0])}, miedź ${rng(out.kr[1])}`);
  for (const list of [...out.kas, ...out.kr]) for (const [Tin, T] of list) assert.ok(T < Tin, 'wyrób nie stygnie');
  assert.ok(out.kas[0].length >= 3 && out.kas[2].length >= 3 && out.kr[0].length >= 3 && out.kr[1].length >= 3);
  // spadek T na stali (kaseta ok. 890 K na wejściu) większy niż na glinie (ok. 609 K)
  const drop = (l) => l.filter((q) => !q[2]).reduce((s, q) => s + (q[0] - q[1]), 0) / Math.max(1, l.filter((q) => !q[2]).length);
  assert.ok(drop(out.kas[0]) > drop(out.kas[2]), `stal −${drop(out.kas[0]).toFixed(0)} K, glin −${drop(out.kas[2]).toFixed(0)} K`);
});

test('magazyn baterii — krok bez alokacji (trzy metale, tor kasety, kosz; stan ustalony JIT)', async () => {
  const M = createWarehouse(OPT_B);
  const D = run(M, batteryStream({ tEnd: 240, seed: 7 }), 260);
  const h = DT;
  let overhead = Infinity;
  for (let k = 0; k < 6; k++) overhead = Math.min(overhead, allocatedBytes(() => {}, 600));
  const bytes = await untilSteady(() => allocatedBytes(() => M.step(D, h), 600) - overhead, (b) => b < 2048, { warm: () => { for (let k = 0; k < 120; k++) M.step(D, h); } });
  assert.ok(bytes < 2048, `magazyn baterii: ${bytes} B na 600 kroków (ponad narzut pomiaru ${overhead} B)`);
});

// ---------------------------------------------------------------------------------------------------------------------
// (etap 7b) OBRAZ MAGAZYNU BATERII: stan modelu → dane partii (bez GPU — atrapa materiałów obrazu dzielenia)
test('magazyn baterii — obraz: wyrób → rekord partii (metal: udział glinu i miedzi, T znormalizowane per metal), ramka linii, kosz (kawałki w polu z polem, stos i drobne ŚCINKAMI — K2-W), pole jaśnieje przy hamowaniu', async (t) => {
  const THREE = await import('three');
  const { MagazynObraz, MAG_SHEET_CAP } = await import('../dema/ring-dzielnice/huta/kompleks/magazynObraz.js');
  const { LINIA_B } = await import('../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js');
  const { ARK_STRIDE } = await import('../dema/ring-dzielnice/huta/dzielenie/arkuszTSL.js');
  const { KREG_STRIDE } = await import('../dema/ring-dzielnice/huta/dzielenie/kregTSL.js');
  const { POLE_STRIDE } = await import('../dema/ring-dzielnice/huta/dzielenie/poleTSL.js');
  const { ZLOM_STRIDE, ZLOM_NA_KAWALEK, ZLOM_RODZAJ, ZLOM } = await import('../dema/ring-dzielnice/huta/kompleks/zlomTSL.js');
  const { KOMPLEKS } = await import('../dema/ring-dzielnice/huta/kompleks/uklad.js');
  const mat = () => new THREE.MeshBasicMaterial();
  const dz = { U: null, xr: new Float32Array(ARK_CAP), grippers: { material: mat() }, mesh: { material: mat() }, zw: { coils: { material: mat() } }, field: { material: mat() } };
  const ob = new MagazynObraz({ root: new THREE.Group(), dz, layout: MAGAZYN_BATERII, origin: [LINIA_B.x, LINIA_B.z], kosz: KOSZ_ZLOMU });
  assert.equal(ob.meshes.length, 5, 'kosz dokłada partię pola (materiał pola dzielenia) i partię ścinków (K2-W — materiał `MagazynZlom`)');
  assert.equal(ob.F.mesh.material, dz.field.material);
  assert.equal(ob.Z.mesh.material.name, 'MagazynZlom');
  assert.equal(new MagazynObraz({ root: new THREE.Group(), dz, layout: MAGAZYN_BATERII, origin: [LINIA_B.x, LINIA_B.z], kosz: KOSZ_ZLOMU }).Z.mesh.material, ob.Z.mesh.material, 'materiał ścinków raz na moduł');
  const K = KOSZ_ZLOMU;
  const ex = 0.5 * (K.x1 - K.x0) - K.wall;
  const ez = 0.5 * (K.z1 - K.z0) - K.wall;
  const M = createWarehouse(OPT_B);
  const V = M.view;
  const MS = METAL_FIZ[0]; const MC = METAL_FIZ[1]; const MA = METAL_FIZ[2];
  const T0 = (cu, al) => MS.T0 + (MC.T0 - MS.T0) * cu + (MA.T0 - MS.T0) * al;
  const dT = (cu, al) => MS.T1 + (MC.T1 - MS.T1) * cu + (MA.T1 - MS.T1) * al - T0(cu, al);
  let checked = { kas: [0, 0, 0], kr: [0, 0, 0], pole: 0, stos: 0, drobne: 0, glowMax: 0, scinki: 0, osiadle: 0, objMax: 0 };
  run(M, batteryStream({ tEnd: 620, seed: 7 }), 640, (Mw, k) => {
    if (k % 20 !== 0) return;
    ob.frame(Mw, null, 0, 20 / 60);
    // wyroby w kolejności puli: kaseta — jej arkusze kolejno w partii arkuszy, krąg — kolejno w partii kręgów
    let ns = 0; let nc = 0;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      if (V.p[o + MG.st] === MG_ST.WOLNY) continue;
      const m = V.p[o + MG.metal];
      if (V.p[o + MG.typ] === 0) {
        for (let j = 0; j < V.p[o + MG.n]; j++, ns++) {
          const e = ns * ARK_STRIDE;
          const q = (i * 8 + j) * SH_N;
          const cu = V.sh[q + ARK.cu]; const al = V.sha[i * 8 + j];
          assert.ok(Math.abs(ob.sData[e + 26] - al) < 1e-6, 'udział glinu arkusza w rekordzie (iG.z)');
          assert.ok(Math.abs(ob.sData[e + 19] - cu) < 1e-6);
          assert.ok(Math.abs(ob.sData[e + 8] - (V.sh[q + ARK.T0] - T0(cu, al)) / dT(cu, al)) < 1e-4, 'T znormalizowane paletą metalu');
          // metal wyrobu = skład rekordu (glin — udział glinu ≥ 0,95, miedź — miedzi, stal — ani jednego)
          if (m === 2) assert.ok(al > 0.9); else if (m === 1) assert.ok(cu > 0.9); else assert.ok(cu < 0.1 && al < 0.1);
          assert.ok(Math.abs(ob.sData[e] - (V.p[o + MG.x] - LINIA_B.x + V.sh[q + ARK.x])) < 1e-3, 'ramka linii (x)');
          assert.ok(Math.abs(ob.sData[e + 1] - (V.p[o + MG.y] + KOMPLEKS.YK + V.sh[q + ARK.y])) < 1e-3, 'ramka linii (y)');
          checked.kas[m]++;
        }
      } else {
        const e = nc * KREG_STRIDE;
        assert.ok(Math.abs(ob.cData[e + 32] - V.cra[i]) < 1e-6, 'udział glinu kręgu (iI.x)');
        assert.ok(Math.abs(ob.cData[e + 2] - (V.p[o + MG.z] - LINIA_B.z)) < 1e-3, 'ramka linii (z)');
        if (m === 1) assert.ok(ob.cData[e + 10] > 0.9, 'krąg miedzi — udział miedzi');
        checked.kr[m]++;
        nc++;
      }
    }
    // kosz: rekordy po wyrobach — stos, drobne, kawałki w polu (każdy z pudłem pola)
    let nKb = 0; let nKz = 0;
    for (let j = 0; j < KB_CAP; j++) if (V.kb[j * KB_N + KB.st] !== 0) nKb++;
    for (let q = 0; q < KZ_CAP; q++) if (V.kz[q * KZ_N + KZ.st] !== KZ_ST.WOLNY) nKz++;
    const fines = V.ko[KO.fines] > 0 ? 1 : 0;
    // (K2-W) stos i drobne — partią ścinków; arkusze partii = wyroby + kawałki w polu
    assert.equal(ob.stats.arkusze, ns + nKz, 'arkusze partii = wyroby + kawałki w polu');
    assert.equal(ob.stats.pole, nKz, 'pudło pola przy każdym kawałku w polu');
    assert.equal(ob.stats.zlom, ob.stats.scinki + ob.stats.drobne);
    assert.ok(ob.stats.scinki >= nKb && ob.stats.scinki <= ZLOM_NA_KAWALEK * nKb, `ścinki ${ob.stats.scinki} na ${nKb} kawałków stosu`);
    assert.equal(ob.stats.drobne > 0, fines > 0, 'drobne tylko przy drobnych w modelu');
    // objętość ścinków = objętość kawałków stosu (podział bez strat); ścinki osiadłe w obrysie wnętrza kosza; T z kawałka
    let vKb = 0;
    const Tn = new Set();
    for (let j = 0; j < KB_CAP; j++) {
      const b = j * KB_N;
      if (V.kb[b + KB.st] === 0) continue;
      vKb += V.kb[b + KB.len] * V.kb[b + KB.w] * V.kb[b + KB.t];
      Tn.add(((V.kb[b + KB.T] - T0(V.kb[b + KB.cu], V.kb[b + KB.al])) / dT(V.kb[b + KB.cu], V.kb[b + KB.al])).toFixed(3));
    }
    let vZ = 0;
    const kx = V.ko[KO.x] - LINIA_B.x;
    const kz = V.ko[KO.z] - LINIA_B.z;
    const Z = ob.zData;
    for (let k = 0; k < ob.stats.zlom; k++) {
      const e = k * ZLOM_STRIDE;
      for (let q = 0; q < ZLOM_STRIDE; q++) assert.ok(Number.isFinite(Z[e + q]), 'rekord ścinka bez NaN');
      if (Z[e + 15] !== ZLOM_RODZAJ.SCINEK) continue;
      vZ += 8 * Z[e + 4] * Z[e + 5] * Z[e + 6];
      assert.ok(Tn.has(Z[e + 8].toFixed(3)), 'T ścinka = T kawałka stosu');
      const yaw = Z[e + 3];
      const rx = Z[e + 4] * Math.abs(Math.cos(yaw)) + Z[e + 6] * Math.abs(Math.sin(yaw));
      const rz = Z[e + 4] * Math.abs(Math.sin(yaw)) + Z[e + 6] * Math.abs(Math.cos(yaw));
      const settled = Math.abs(Z[e + 7]) > 1e-6 || Math.abs(yaw) > 1e-6;
      if (settled) {
        checked.osiadle++;
        assert.ok(Math.abs(Z[e] - kx) + rx <= ex + 20 && Math.abs(Z[e + 2] - kz) + rz <= ez + 20, `ścinek w koszu (${(Math.abs(Z[e] - kx) + rx).toFixed(1)} / ${ex}, ${(Math.abs(Z[e + 2] - kz) + rz).toFixed(1)} / ${ez})`);
      }
    }
    if (vKb > 0) { assert.ok(Math.abs(vZ - vKb) <= 1e-6 * vKb, `objętość ścinków ${vZ.toFixed(0)} = kawałków ${vKb.toFixed(0)}`); checked.objMax = Math.max(checked.objMax, vKb); }
    checked.scinki += ob.stats.scinki;
    checked.scinkiMax = Math.max(checked.scinkiMax || 0, ob.stats.scinki);
    checked.drobneMax = Math.max(checked.drobneMax || 0, ob.stats.drobne);
    checked.drobneT = Math.max(checked.drobneT || 0, V.ko[KO.fines] / 1536);
    checked.stosMax = Math.max(checked.stosMax || 0, nKb);
    for (let f = 0; f < ob.stats.pole; f++) checked.glowMax = Math.max(checked.glowMax, ob.fData[f * POLE_STRIDE + 7]);
    checked.pole += nKz; checked.stos += nKb; checked.drobne += fines;
    // kosz jedzie z modelem (ramka linii)
    const b = ob.bData;
    const kb0 = ob.stats.bryly - 9;
    assert.ok(Math.abs(b[kb0 * 12] - (V.ko[KO.x] - LINIA_B.x)) < 1e-3 && Math.abs(b[kb0 * 12 + 2] - (V.ko[KO.z] - LINIA_B.z)) < 1e-3, 'dno kosza w miejscu modelu');
  });
  assert.ok(checked.kas[0] > 0 && checked.kas[2] > 0, `arkusze kaset stali i glinu sprawdzone ${checked.kas}`);
  assert.ok(checked.kr[0] > 0 && checked.kr[1] > 0, `kręgi stali i miedzi sprawdzone ${checked.kr}`);
  t.diagnostic(`kosz: najwięcej kawałków stosu ${checked.stosMax}, ścinków ${checked.scinkiMax}, drobnych ${checked.drobneMax} (${(checked.drobneT || 0).toFixed(2)} t drobnych)`);
  assert.ok(checked.pole > 0 && checked.stos > 0 && checked.drobne > 0 && checked.scinki > checked.stos && checked.osiadle > 0, JSON.stringify(checked));
  assert.ok(checked.glowMax > 0.05 && checked.glowMax <= 1, `jasność pola kosza ${checked.glowMax}`);
  assert.ok(ob.sheetCap > MAG_SHEET_CAP);
});

test('magazyn baterii — postój na zakręcie toru kasety (≥ TRACK_DWELL) i kosza między odcinkami (≥ KOSZ_DWELL), na prostej bez postoju (etap 7b)', async () => {
  const { TRACK_DWELL, KOSZ_DWELL } = await import('../dema/ring-dzielnice/huta/kompleks/magazyn.js');
  const M = createWarehouse({ ...OPT_B, zamowienia: false });
  const V = M.view;
  // jedna kaseta stali: przejazd od końca toru do podnośnika — postoje (v = 0) między ruchami i zmiana kierunku
  const stops = [];
  let id = -1; let stopT = -1; let lastDir = null; let curDir = null;
  run(M, [kas(1, 0)], 60, (Mw) => {
    const P = V.p;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      if (P[o + MG.st] === MG_ST.WOLNY || (id >= 0 && P[o + MG.id] !== id) || P[o + MG.flag] & MG_F.ZAPAS) continue;
      id = P[o + MG.id];
      if (P[o + MG.st] !== MG_ST.PRZESUW && P[o + MG.st] !== MG_ST.BUFOR) continue;
      const v = Math.hypot(P[o + MG.vx], P[o + MG.vz]);
      if (v > 1e-9) {
        curDir = [Math.round(P[o + MG.ex]), Math.round(P[o + MG.ez])];
        if (stopT >= 0) { stops.push({ d: Mw.time - stopT, turn: lastDir && (lastDir[0] !== curDir[0] || lastDir[1] !== curDir[1]) }); stopT = -1; }
        lastDir = curDir;
      } else if (stopT < 0 && lastDir) stopT = Mw.time - DT;
    }
  });
  const turns = stops.filter((s) => s.turn);
  const straight = stops.filter((s) => !s.turn);
  assert.ok(turns.length >= 2, `zakrętów ${turns.length} (${JSON.stringify(stops)})`);
  for (const s of turns) assert.ok(s.d >= TRACK_DWELL - 1e-6, `postój na zakręcie ${s.d.toFixed(3)} s`);
  for (const s of straight) assert.ok(s.d < 0.1, `postój na prostej ${s.d.toFixed(3)} s`);
  // kosz: wymiana wymuszona — postój między odcinkami w obie strony
  const K = createWarehouse({ ...OPT_B, zamowienia: false });
  const ev = [];
  for (let k = 0; k < 6; k++) ev.push({ t: 1 + 3 * k, kind: 'piece', units: Math.round(5.01 * UT), len: 640, vx: 400, T: 800, cu: 0.3, al: 0.3, rodzaj: 3 });
  const segStops = [];
  let s0 = -1;
  run(K, ev, 140, (Mw) => {
    const KO_ = Mw.view.ko;
    if (KO_[KO.seg] === 2 && s0 < 0) s0 = Mw.time;
    if (KO_[KO.seg] !== 2 && s0 >= 0) { segStops.push(Mw.time - s0); s0 = -1; }
  });
  assert.ok(segStops.length >= 2, `postojów kosza ${segStops.length}`);
  for (const d of segStops) assert.ok(d >= KOSZ_DWELL - 1e-6 && d < KOSZ_DWELL + 0.05, `postój kosza ${d.toFixed(3)} s`);
});
