// HUTA — BATERIA TRZECH PIECÓW, etap 2+3: MODEL CAŁOŚCI (dema/ring-dzielnice/huta/kompleks/bateria.js; gałęzie rur —
// formowanie/linia.js `branches`; zmiana metalu w dzieleniu — dzielenie/model.js `metale`; kominy — kompleks/komin.js;
// księga — kompleks/ksiega.js `batteryAudit`). Testy w Node, bez czasu ściany (liczby kroków):
//   • ≥ 2 pełne obroty baterii (stal → miedź → glin → …) z prostym źródłem rudy: księga 0 po KAŻDYM kroku, kolejność,
//     linia bez głodu i postoju, trzymanie kuli ≤ 45 s, błona przy wejściu nowego metalu ok. 8 t, zgoda → warga z pomiaru,
//     żadna kaseta ani krąg z dwoma metalami, złom mieszany na zmianę ≤ ok. 10 t, partie ≥ 95 %, kominy dymią tylko za swoim
//     kotłem, gałąź poprzedniego kotła pusta przed następnym zrzutem, wypływ w ogonie nierosnący, stan po rozbiegu;
//   • przepływ 1,4 (miedź 1,3, glin 1,5);
//   • `stepPart` w dowolnej kolejności = `step`, powtarzalność z ziarna (proste źródło i prawdziwe stanowiska);
//   • stanowisko na wątku = gospodarz workera (`ruda.worker.js` tryb `run`); tryb 'external' za interfejsem stanowisk
//     strony (`rudaBaterii.js` `ctl`, `createBatteryOreController`) = tryb 'host';
//   • (DŁUGI, 2–4 min) prawdziwe stanowiska rudy: ≥ 2 obroty, księga 0, statki bez kolizji na pasie dokowym, czekanie na
//     pas ograniczone, wsad niepełny tylko z braku zapasu dostępnego, linia bez postoju.
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { createBattery, createBatteryOreController } from '../dema/ring-dzielnice/huta/kompleks/bateria.js';
import { createOreStations, localOreTransport } from '../dema/ring-dzielnice/huta/kompleks/rudaBaterii.js';
import { DOLOT_X, GALEZIE, JAZDA_ZIARNA, KOLEJNOSC, KOTLY, PAS, STANOWISKA, stationInitB } from '../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js';
import { GAL, GAL_N, LIN_STAN, TRYB, WND, metalShare } from '../dema/ring-dzielnice/huta/formowanie/linia.js';
import { LICZNIK, PHASE, STAN } from '../dema/ring-dzielnice/huta/wytop/komora.js';
import { ARK, ARK_N, MZ, ZR } from '../dema/ring-dzielnice/huta/dzielenie/model.js';
import { KAS, KAS_CAP, KAS_LIST, KAS_N, KAS_ST } from '../dema/ring-dzielnice/huta/dzielenie/stojak.js';
import { KR, KR_N, ZW, ZW_N } from '../dema/ring-dzielnice/huta/dzielenie/zwijanie.js';
import { KOM } from '../dema/ring-dzielnice/huta/kompleks/komin.js';
import { PRZ } from '../dema/ring-dzielnice/huta/kompleks/przesyp.js';
import { SHIP_POSE, SHIP_TUNE } from '../dema/ring-dzielnice/huta/ruda/stanowisko.js';
import { RUN_CN, createRudaHost } from '../dema/ring-dzielnice/huta/ruda/ruda.worker.js';
import { KO, MG, MG_CAP, MG_F, MG_N, MG_ST, ML } from '../dema/ring-dzielnice/huta/kompleks/magazyn.js';
import { MAGAZYN_BATERII } from '../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js';

const DT = 1 / 60;
const UT = 1536;
const SHIP_L = 1800;
const SHIP_W = 720;

/** Narożniki obrysu statku w pozie (x, z, kurs). */
function shipCorners(x, z, h, out) {
  const c = Math.cos(h); const s = Math.sin(h);
  const U = [SHIP_L / 2, -SHIP_L / 2, -SHIP_L / 2, SHIP_L / 2]; const V = [SHIP_W / 2, SHIP_W / 2, -SHIP_W / 2, -SHIP_W / 2];
  for (let k = 0; k < 4; k++) { out[k * 2] = x + c * U[k] - s * V[k]; out[k * 2 + 1] = z + s * U[k] + c * V[k]; }
  return out;
}
/** Odstęp dwóch wypukłych wielokątów (SAT; ≤ 0 — nachodzą). */
function polyGap(A, B) {
  let best = -Infinity;
  for (const P of [A, B]) {
    const n = P.length / 2;
    for (let k = 0; k < n; k++) {
      const ex = P[((k + 1) % n) * 2] - P[k * 2]; const ez = P[((k + 1) % n) * 2 + 1] - P[k * 2 + 1];
      const l = Math.hypot(ex, ez); const nx = -ez / l; const nz = ex / l;
      let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity;
      for (let q = 0; q < A.length; q += 2) { const d = A[q] * nx + A[q + 1] * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
      for (let q = 0; q < B.length; q += 2) { const d = B[q] * nx + B[q + 1] * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      best = Math.max(best, b0 - a1, a0 - b1);
    }
  }
  return best;
}

/**
 * Przebieg baterii z kontrolami po każdym kroku: księga, kasety (metale arkuszy w chwili odjazdu z załadunku), kręgi
 * (metal każdego nawiniętego kawałka), gałęzie (pusta gałąź poprzedniego kotła przy dopływie następnego, wypływ w ogonie
 * nierosnący), kominy (emisja tylko za gazem swojego kotła), statki (odstęp obrysów). Koniec po `pours` zrzutach po rozbiegu.
 */
function runBattery({ q = 1, ore = 'simple', pours = 7, maxT = 1000, full = false, ships = false } = {}) {
  const B = createBattery({ q, ore, full });
  B.begin();
  const r = {
    B, auditBad: 0, firstBad: null, cassettes: [], coils: new Map(), branchOverlap: 0, tailRise: 0, stackBad: 0, stackMax: [0, 0, 0],
    shipGapMin: Infinity, shipHit: 0, shipFar: 0, shipFarMinX: Infinity, runUpState: null, vAtNew: [], scrapPerChange: [], purityMin: 1, composition: [],
    // (etap 7b) magazyn trzech metali: przyjęte wyroby (metal, udział, arkusze, nietypowy), miejsce poza strefą metalu,
    // nietypowy na miejscu, najdłuższa kolejka kaset na torze, wydane (T per rodzaj i metal), przelew, kosz
    yard: { arrivals: [], wrongZone: 0, nietypPlaced: 0, trackMax: 0, issued: [], lastT: new Float64Array(MG_CAP), prevSt: new Int8Array(MG_CAP), prevId: new Float64Array(MG_CAP).fill(-1) }
  };
  const sh = new Float64Array(2);
  const prevKas = new Float64Array(KAS_CAP);
  const lastGas = [-1e9, -1e9, -1e9];
  const prevColl = [0, 0, 0];
  const prevLipQ = [0, 0, 0];
  const C = [new Float64Array(8), new Float64Array(8), new Float64Array(8)];
  const pose = new Float64Array(SHIP_POSE.size);
  let wrapped = false;
  let lastZle = 0;
  let lastPour = -1;
  let afterRunUp = 0;
  while (B.time < maxT) {
    B.step();
    const a = B.audit();
    if (!a.ok) { r.auditBad++; if (!r.firstBad) r.firstBad = { t: B.time, balance: a.balance, styk: a.styk, elements: a.elements, mismatch: a.mismatch }; }
    const L = B.line;
    if (L && !wrapped) {
      // kręgi: metal każdego kawałka nawiniętego na krąg (numer kręgu na trzpieniu zwijarki celu)
      const D = B.divider;
      const w0 = L.windAt;
      L.windAt = (sT, out) => {
        w0(sT, out);
        if (out[WND.units] > 0) {
          const k = D.view.zr[ZR.target];
          const c = k >= 0 ? D.coiler.view.zw[k * ZW_N + ZW.coil] : -1;
          const id = c >= 0 ? D.coiler.view.kr[c * KR_N + KR.id] : -1;
          metalShare(out[WND.cu], out[WND.al], sh);
          if (!r.coils.has(id)) r.coils.set(id, { metals: new Set(), min: 1, units: 0 });
          const e = r.coils.get(id);
          e.metals.add(sh[0]); e.min = Math.min(e.min, sh[1]); e.units += out[WND.units];
        }
        return out;
      };
      wrapped = true;
    }
    if (L) {
      const D = B.divider;
      const KS = D.view.kas; const KL = D.view.kasList; const Bd = D.view.bodies; const BA = D.view.bodiesAl;
      for (let c = 0; c < KAS_CAP; c++) {
        const s1 = KS[c * KAS_N + KAS.st];
        if (prevKas[c] === KAS_ST.ZALADUNEK && s1 === KAS_ST.ODJAZD) {
          const ms = new Set(); let n = 0; let u = 0; let pmin = 1;
          for (let j = 0; j < 8; j++) { const b = KL[c * KAS_LIST + j]; if (b < 0) continue; metalShare(Bd[b * ARK_N + ARK.cu], BA[b], sh); ms.add(sh[0]); n++; u += Bd[b * ARK_N + ARK.units]; pmin = Math.min(pmin, sh[1]); }
          r.cassettes.push({ t: B.time, metals: [...ms], n, units: u, kasU: KS[c * KAS_N + KAS.units] });
          r.purityMin = Math.min(r.purityMin, pmin);
        }
        prevKas[c] = s1;
      }
      // gałęzie: dopływ do gałęzi kotła, gdy inna gałąź ma metal — błąd; wypływ na wardze w ogonie (bez dopływu) nie rośnie
      const BS = L.view.branches;
      for (let b = 0; b < 3; b++) {
        const g = b * GAL_N;
        if (BS[g + GAL.jetOn] > 0) for (let o = 0; o < 3; o++) if (o !== b && BS[o * GAL_N + GAL.mass] > 0) r.branchOverlap++;
        const qn = BS[g + GAL.lipQ];
        if (BS[g + GAL.jetOn] === 0 && BS[g + GAL.pipeOn] > 0 && qn > prevLipQ[b] + 1e-9 && prevLipQ[b] > 0) r.tailRise++;
        prevLipQ[b] = qn;
      }
      // skład wyjścia błony (czystość partii)
      if (B.steps % 30 === 0) { const LS = L.view.stan; metalShare(LS[LIN_STAN.resX], LS[LIN_STAN.resAl], sh); r.composition.push([B.time, sh[0], sh[1]]); }
      const zle = D.view.metale[MZ.zleU];
      if (zle !== lastZle) { lastZle = zle; }
    }
    // kominy: emisja tylko w oknie po gazie zebranym w SWOIM kotle (droga rury zbiorczej, kanału, skrzyni, trzonu)
    for (let i = 0; i < 3; i++) {
      const Cn = B.chambers[i].counters;
      const coll = Cn[LICZNIK.gasTank] + Cn[LICZNIK.gasOut];
      if (coll > prevColl[i]) lastGas[i] = B.time;
      prevColl[i] = coll;
      const st = B.stacks[i].view.st;
      const dl = B.stacks[i].delays;
      if (st[KOM.flow] > 0.02 && B.time - lastGas[i] > dl.pre + dl.duct + dl.stack + 6 * dl.fanTau + 2) r.stackBad++;
      r.stackMax[i] = Math.max(r.stackMax[i], st[KOM.flow]);
    }
    // statki na pasie: obrysy nie nachodzą (luz rezerwacji)
    if (ships) {
      for (let i = 0; i < 3; i++) {
        B.shipPose(i, pose);
        if (pose[SHIP_POSE.visible] === 0) { C[i][0] = NaN; continue; }
        shipCorners(pose[0], pose[1], pose[SHIP_POSE.heading], C[i]);
        // (K1) statek widoczny na dolocie / odlocie (za granicą dzielnicy, poza kadrem przy 32:9)
        if (pose[0] < PAS.x0) { r.shipFar++; if (pose[0] < r.shipFarMinX) r.shipFarMinX = pose[0]; }
      }
      for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
        if (Number.isNaN(C[i][0]) || Number.isNaN(C[j][0])) continue;
        const g = polyGap(C[i], C[j]);
        if (g < r.shipGapMin) r.shipGapMin = g;
        if (g < SHIP_TUNE.luz) r.shipHit++;
      }
    }
    if (B.yard) yardChecks(B, r.yard);
    if (!B.runUp && !r.runUpState) {
      const LS = L.view.stan;
      r.runUpState = {
        t: B.time, steps: B.steps, phases: B.chambers.map((c) => c.view.stan[STAN.phase]), waiting: B.chambers.map((c) => c.view.stan[STAN.waiting]),
        strip: L.view.ring[1], mode: LS[LIN_STAN.mode], stock: B.cn.map((c) => c[RUN_CN.bunker] + c[RUN_CN.air]), yard: B.yard.held, ball: B.chambers.map((c) => c.counters[LICZNIK.metal])
      };
    }
    const np = B.stats.pours.length;
    if (np !== lastPour) { lastPour = np; if (!B.runUp) afterRunUp = B.stats.pours.filter((p) => !p.runUp).length; }
    if (afterRunUp >= pours && B.stats.lips.length >= B.stats.pours.length) break;
  }
  return r;
}

/** (etap 7b) Kontrole magazynu po kroku: nowe wyroby, strefa przy odłożeniu, kolejka toru kasety, wydania. */
function yardChecks(B, Y) {
  const Yd = B.yard;
  const V = Yd.view; const P = V.p;
  let onTrack = 0;
  for (let i = 0; i < MG_CAP; i++) {
    const o = i * MG_N;
    const st = P[o + MG.st]; const id = P[o + MG.id];
    if (st !== MG_ST.WOLNY && id !== Y.prevId[i]) {
      Y.prevId[i] = id;
      if (!(P[o + MG.flag] & MG_F.ZAPAS)) Y.arrivals.push({ t: B.time, typ: P[o + MG.typ], metal: P[o + MG.metal], udzial: P[o + MG.udzial], n: P[o + MG.n], nietyp: !!(P[o + MG.flag] & MG_F.NIETYP) });
    }
    if ((st === MG_ST.TOR || st === MG_ST.PRZESUW || st === MG_ST.BUFOR) && P[o + MG.typ] === 0) onTrack++;
    if (st === MG_ST.MIEJSCE && Y.prevSt[i] !== MG_ST.MIEJSCE) {
      const q = P[o + MG.loc];
      const S = (V.plb[q] === 0 ? MAGAZYN_BATERII.K : MAGAZYN_BATERII.R).strefy[V.pls[q]];
      if (S.metal !== P[o + MG.metal]) Y.wrongZone++;
      if (P[o + MG.flag] & MG_F.NIETYP) Y.nietypPlaced++;
    }
    if (Y.prevSt[i] === MG_ST.WYDANIE && st === MG_ST.WOLNY) Y.issued.push({ typ: P[o + MG.typ], metal: P[o + MG.metal], T: Y.lastT[i] });
    Y.prevSt[i] = st; Y.lastT[i] = P[o + MG.Tavg];
  }
  if (onTrack > Y.trackMax) Y.trackMax = onTrack;
}

let RUN1 = null;
const run1 = () => (RUN1 ||= runBattery({ q: 1, ore: 'simple', pours: 7 }));

test('bateria/model — ≥ 2 obroty (q 1,0, proste źródło rudy): księga 0 po każdym kroku, kolejność, linia bez głodu i postoju, trzymanie ≤ 45 s, błona przy nowym metalu ok. 8 t, zgoda → warga z pomiaru, gałąź pusta przed następnym zrzutem, ogon nierosnący', DLUGI, () => {
  const r = run1();
  const B = r.B;
  assert.equal(r.auditBad, 0, `księga baterii ≠ 0: ${JSON.stringify(r.firstBad)}`);
  const P = B.stats.pours;
  assert.ok(P.length >= 7, `zrzutów ${P.length}`);
  // kolejność: stal → miedź → glin → stal …
  P.forEach((p, k) => assert.equal(p.i, KOLEJNOSC[k % 3], `zrzut ${k}: kocioł ${p.i}`));
  assert.deepEqual(P.slice(0, 3).map((p) => p.metal), ['STAL', 'MIEDŹ', 'GLIN']);
  // linia bez głodu i postoju: cały czas w PRACY, pasmo ruszało raz
  assert.equal(B.stats.modeBadT, 0, 'linia poza PRACĄ');
  assert.equal(B.stats.starveT, 0, 'błona < 1 t w PRACY');
  assert.equal(B.line.view.stan[LIN_STAN.starts], 1, 'pasmo od nowa');
  assert.equal(B.line.view.stan[LIN_STAN.overrun], 0);
  // trzymanie kuli ≤ 45 s (po rozbiegu), rytm „na czas” — średnio ok. 30 s
  const holds = P.filter((p) => !p.runUp).map((p) => p.hold);
  assert.ok(Math.max(...holds) <= 45, `trzymanie ${holds.map((h) => h.toFixed(1))}`);
  const hm = holds.reduce((s, v) => s + v, 0) / holds.length;
  assert.ok(hm > 20 && hm < 40, `trzymanie średnio ${hm.toFixed(1)} s`);
  // błona przy wejściu nowego metalu (pierwszy metal na wardze) ok. 8 t; zgoda → warga = tabela gałęzi (pomiar)
  for (const l of B.stats.lips) {
    assert.ok(l.blona > 5.5 && l.blona < 11, `błona przy nowym metalu ${l.blona.toFixed(1)} t`);
    assert.ok(Math.abs(l.D - GALEZIE[l.i].zgodaWarga) < 0.3, `${KOTLY[l.i].id}: zgoda → warga ${l.D.toFixed(2)} s (tabela ${GALEZIE[l.i].zgodaWarga})`);
  }
  // gałęzie: przy dopływie kotła pozostałe gałęzie puste; wypływ w ogonie spływu nie rośnie
  assert.equal(r.branchOverlap, 0, 'dopływ do gałęzi, gdy inna gałąź ma metal');
  assert.equal(r.tailRise, 0, 'wypływ na wardze w ogonie rośnie');
  // (K1, W8) droga awaryjna gałęzi (kolejka pakietów pełna → masa od razu do błony) ani razu
  assert.equal(B.line.view.stan[LIN_STAN.brFull], 0, `droga awaryjna gałęzi: ${B.line.view.stan[LIN_STAN.brFull]} razy`);
  assert.equal(B.line.audit().awaryjna, 0);
  // kocioł gotowy przed swoją kolejką (żaden zrzut nie czeka na kocioł): proces od zamówienia ok. P z taśmy
  for (let i = 0; i < 3; i++) for (const p of B.stats.proc[i]) assert.ok(p > 95 && p < 125, `${KOTLY[i].id}: zamówienie → gotowość ${p.toFixed(1)} s`);
});

test('bateria/model — wyroby przy zmianie metalu (D-13): kaseta i krąg jednego metalu, kasety niepełne przy zmianie, pasmo przejściowe do przetopu, złom ≤ ok. 10 t na zmianę, partie ≥ 95 %; programy: stal na zmianę, miedź kręgi, glin kasety', DLUGI, () => {
  const r = run1();
  const D = r.B.divider;
  assert.ok(r.cassettes.length >= 6, `kaset ${r.cassettes.length}`);
  for (const c of r.cassettes) {
    assert.equal(c.metals.length, 1, `kaseta ${c.t.toFixed(1)} s: metale ${c.metals}`);
    assert.equal(c.units, c.kasU, 'masa kasety = suma arkuszy');
  }
  assert.ok(r.cassettes.some((c) => c.n < 8), 'kaseta niepełna przy zmianie metalu');
  const cm = new Set(r.cassettes.map((c) => c.metals[0]));
  assert.ok(cm.has(2) && cm.has(0), `metale kaset ${[...cm]} (glin, stal)`);
  // arkusze miedzi (program KRĘGI) tylko awaryjnie — zwijarka nie zdążyła na granicy cięcia (licznik `fallback`)
  const cuSheets = r.cassettes.filter((c) => c.metals[0] === 1).reduce((s, c) => s + c.n, 0);
  assert.ok(cuSheets <= D.view.metale[MZ.fallback] && D.view.metale[MZ.fallback] <= 4, `arkusze miedzi w kasetach ${cuSheets}, awaryjnych arkuszy metali kręgów ${D.view.metale[MZ.fallback]}`);
  assert.ok(r.coils.size >= 6, `kręgów ${r.coils.size}`);
  for (const [id, e] of r.coils) {
    assert.equal(e.metals.size, 1, `krąg ${id}: metale ${[...e.metals]}`);
    assert.ok(e.min >= 0.95, `krąg ${id}: udział ${(100 * e.min).toFixed(2)} %`);
  }
  const km = new Set([...r.coils.values()].map((e) => [...e.metals][0]));
  assert.ok(km.has(1) && km.has(0) && !km.has(2), `metale kręgów ${[...km]} (miedź, stal; glin — kasety)`);
  const mz = D.view.metale;
  assert.equal(mz[MZ.late], 0, 'krąg odcięty za późno (granica minęła nóż)');
  // złom mieszany na zmianę metalu (D-12: ok. 10 t — dwa arkusze)
  const changes = r.B.stats.pours.length - 1;
  assert.ok(mz[MZ.zleU] / UT / changes <= 12.5, `złom mieszany ${(mz[MZ.zleU] / UT / changes).toFixed(1)} t na zmianę`);
  assert.ok(r.purityMin >= 0.95, `czystość arkuszy w kasetach ${(100 * r.purityMin).toFixed(2)} %`);
  // partia: wyjście błony przez większość czasu ≥ 95 % metalu głównego
  const good = r.composition.filter((c) => c[2] >= 0.95).length / r.composition.length;
  assert.ok(good > 0.9, `wyjście błony ≥ 95 %: ${(100 * good).toFixed(1)} % czasu`);
});

test('bateria/model — kominy dymią tylko za gazem swojego kotła, wspólne zbiorniki napełniają się, stan po rozbiegu (każdy kocioł w innym stanie, pasmo, kopce, składy)', DLUGI, () => {
  const r = run1();
  const B = r.B;
  assert.equal(r.stackBad, 0, 'komin dymi bez gazu swojego kotła');
  for (let i = 0; i < 3; i++) assert.ok(r.stackMax[i] > 0.2, `komin ${KOTLY[i].id}: emisja ${r.stackMax[i].toFixed(2)} t/s`);
  assert.ok(B.sepTanks.received > 30 * UT, `opar w zbiornikach ${(B.sepTanks.received / UT).toFixed(1)} t`);
  const s = r.runUpState;
  assert.ok(s && s.t > 60 && s.t < 160, `koniec rozbiegu ${s && s.t.toFixed(1)} s`);
  // każdy kocioł w innym stanie: stal leje (zrzut), miedź w procesie, glin pusty
  const ph = s.phases;
  assert.equal(new Set(ph).size, 3, `fazy po rozbiegu ${ph}`);
  assert.equal(ph[1], PHASE.DROP, 'stal leje');
  assert.ok(ph[2] >= PHASE.GATHER && ph[2] <= PHASE.REFINE, 'miedź w procesie');
  assert.equal(ph[0], PHASE.EMPTY, 'glin pusty');
  assert.ok(s.strip > 50 && s.mode === TRYB.PRACA, 'linia ma pasmo i pracuje');
  assert.ok(s.yard > 0, 'w składach stoi zapas');
});

test('bateria/model — przepływ 1,4 (miedź 1,3, glin 1,5): księga 0, kolejność, bez głodu i postoju, trzymanie ≤ 50 s', DLUGI, () => {
  const r = runBattery({ q: 1.4, ore: 'simple', pours: 4 });
  const B = r.B;
  assert.equal(r.auditBad, 0, `księga baterii ≠ 0: ${JSON.stringify(r.firstBad)}`);
  B.stats.pours.forEach((p, k) => assert.equal(p.i, KOLEJNOSC[k % 3]));
  assert.equal(B.stats.modeBadT, 0);
  assert.equal(B.stats.starveT, 0);
  const holds = B.stats.pours.filter((p) => !p.runUp).map((p) => p.hold);
  assert.ok(Math.max(...holds) <= 50, `trzymanie ${holds.map((h) => h.toFixed(1))}`);
  // przepływ przy metalu: stal 1,4, miedź 1,3 (granica metalu), glin 1,4
  const Qs = B.stats.pours.filter((p) => !p.runUp).map((p) => p.Q / (240 / 91.9));
  assert.ok(Qs.every((k) => k > 1.25 && k < 1.45), `przepływ przy zrzutach ${Qs.map((k) => k.toFixed(2))}`);
  for (const [id, e] of r.coils) assert.equal(e.metals.size, 1, `krąg ${id}`);
  for (const c of r.cassettes) assert.equal(c.metals.length, 1);
});

test('bateria/model — stepPart w dowolnej kolejności = step, powtarzalność z ziarna (proste źródło i prawdziwe stanowiska)', DLUGI, () => {
  for (const [ore, sec] of [['simple', 125], ['host', 25]]) {
    const A = createBattery({ q: 1, ore });
    const Bt = createBattery({ q: 1, ore });
    const Cc = createBattery({ q: 1, ore });
    A.begin(); Bt.begin(); Cc.begin();
    const orders = [[3, 0, 1, 2], [2, 3, 1, 0], [1, 2, 0, 3]];
    for (let n = 0; n < sec * 60; n++) {
      A.step();
      const o = orders[n % 3];
      for (const k of o) Bt.stepPart(k);
      Cc.step();
      if (n % 600 === 599) { const h = A.hash(); assert.equal(Bt.hash(), h, `${ore}: stepPart ≠ step w kroku ${n + 1}`); assert.equal(Cc.hash(), h, `${ore}: dwa przebiegi z ziarna różne w kroku ${n + 1}`); }
    }
    assert.equal(Bt.hash(), A.hash());
    assert.ok(A.audit().ok && Bt.audit().ok);
    if (ore === 'simple') assert.ok(A.line && A.stats.pours.length >= 1, 'porównanie obejmuje linię i zrzut');
    assert.throws(() => { const X = createBattery({ q: 1, ore: 'simple' }); X.begin(); X.stepPart(1); X.stepPart(1); }, /już policzona/);
  }
});

test('bateria/model — stanowisko na wątku = gospodarz workera (te same przyjścia, cechy i liczniki)', DLUGI, () => {
  const B = createBattery({ q: 1, ore: 'host' });
  const drv = B.drivers[2];
  const msgs = [];
  const host = createRudaHost((m) => { if (m.type === 'snap') host.handle({ type: 'recycle', buf: m.buf }); else msgs.push(m); });
  host.handle({ type: 'init', gen: 1, ore: 0, seed: 1, sun: [0.3, 0.7, 0.2], run: true, station: stationInitB(2, { fast: true }) });
  const cn = new Float64Array(RUN_CN.size);
  const cmds = new Float64Array([30, 0, 120, 60, 0, 240, 400, 1, 1, 420, 1, 0]);
  const traitsA = []; const traitsB = [];
  let to = 0;
  let grains = 0;
  // 32 × 50 kroków = 26,7 s: dłużej niż jazda ziarna od zasuw do końca taśmy S-C (ok. 22 s)
  for (let r = 0; r < 32; r++) {
    to += 50;
    const k = drv.run(to, cmds, 4, cn);
    for (let j = 0; j < k; j++) traitsA.push(drv.counts[j]);
    let at = 0; for (let j = 0; j < k; j++) at += drv.counts[j];
    grains += at;
    for (let j = 0; j < at; j++) traitsA.push(drv.traits[j]);
    host.handle({ type: 'run', gen: 1, to, cmds: Array.from(cmds), snap: 0 });
    const m = msgs.filter((x) => x.type === 'arrived').at(-1);
    for (const c of m.counts) traitsB.push(c);
    for (const t of m.traits) traitsB.push(t);
    assert.deepEqual(Array.from(cn), Array.from(m.cn), `liczniki po kroku ${to}`);
  }
  assert.deepEqual(traitsA, traitsB, 'przyjścia i cechy');
  assert.ok(grains > 200, `ruda dojechała do końca taśmy (ziaren ${grains})`);
  // czas jazdy ziarna (zamówienie → pierwsze ziarno na końcu taśmy) jak w układzie
  assert.ok(JAZDA_ZIARNA[2] > 21 && JAZDA_ZIARNA[2] < 24);
});

test('bateria/model — tryb external za stanowiskami strony (`rudaBaterii.js`, interfejs `ctl`) = tryb host: te same zamówienia, zgody pasa, kotły i przesypy, księga 0', DLUGI, async () => {
  const N = 80 * 60;               // pierwsze zgody pasa ok. 60–70 s
  const H = createBattery({ q: 1, ore: 'host' });
  H.begin();
  const E = createBattery({ q: 1, ore: 'external' });
  const S = createOreStations({ transport: localOreTransport(), initOf: (i) => stationInitB(i, { fast: true }), controller: createBatteryOreController(E) });
  S.init();
  await S.ready;
  S.begin();
  for (let n = 1; n <= N; n++) {
    H.step();
    assert.ok(S.canStep(), `przyjścia stanowisk na krok ${n}`);
    S.step(0);
    assert.equal(E.steps, n);
    if (n % 600 === 0) {
      assert.ok(H.audit().ok && E.audit().ok, `księga w kroku ${n}`);
      for (let i = 0; i < 3; i++) {
        assert.equal(E.chambers[i].hash(), H.chambers[i].hash(), `kocioł ${i} w kroku ${n}`);
        // przesyp: zdjęte do leja i podane komorze (kolejka trybu host sięga L kroków dalej — bez porównania)
        assert.equal(E.transfers[i].counters[PRZ.pulled], H.transfers[i].counters[PRZ.pulled], `przesyp ${i} w kroku ${n}`);
        assert.equal(E.transfers[i].counters[PRZ.fed], H.transfers[i].counters[PRZ.fed], `przesyp ${i} w kroku ${n}`);
      }
    }
  }
  assert.deepEqual(E.stats.orders, H.stats.orders);
  assert.ok(E.stats.orders.length >= 2, 'zamówienia dwóch kotłów');
  assert.equal(E.stats.lane.grants, H.stats.lane.grants);
  assert.ok(E.stats.lane.grants >= 1, `zgód na pas ${E.stats.lane.grants}`);
  assert.ok(E.transfers[1].counters[PRZ.fed] > 0, 'ruda ze stanowiska S-B doszła do komory stali');
  // stan dla obrazu: odwołania do widoków modułów (ten sam obiekt przy każdym wywołaniu)
  const im = E.image();
  assert.equal(im, E.image());
  assert.equal(im.kotly[1], E.chambers[1].view);
  assert.equal(im.kominy[2], E.stacks[2].view);
  assert.equal(im.linia, E.line ? E.line.view : null);
  assert.throws(() => createBatteryOreController(createBattery({ q: 1, ore: 'external', L: 3 })).step(1, S.ctl), /L stanowisk/);
});

test('bateria/model z prawdziwymi stanowiskami rudy (DŁUGI, ok. 2–4 min): ≥ 2 obroty, księga 0 po każdym kroku, statki bez kolizji na pasie, czekanie na pas ograniczone, linia bez postoju, wsad niepełny tylko z braku zapasu dostępnego', DLUGI, () => {
  const r = runBattery({ q: 1, ore: 'host', pours: 6, ships: true });
  const B = r.B;
  assert.equal(r.auditBad, 0, `księga baterii ≠ 0: ${JSON.stringify(r.firstBad)}`);
  B.stats.pours.forEach((p, k) => assert.equal(p.i, KOLEJNOSC[k % 3]));
  assert.ok(B.stats.pours.length >= 7);
  assert.equal(B.stats.modeBadT, 0, 'linia poza PRACĄ');
  assert.equal(B.line.view.stan[LIN_STAN.starts], 1);
  assert.ok(B.stats.starveT < 0.5, `głód ${B.stats.starveT.toFixed(2)} s`);
  // statki: obrysy dalej niż luz rezerwacji, każdy rejs przez pas za zgodą, czekanie ograniczone
  assert.equal(r.shipHit, 0, `statki bliżej niż ${SHIP_TUNE.luz} j. (najmniej ${r.shipGapMin.toFixed(1)})`);
  assert.ok(B.stats.lane.grants >= 9, `zgód na pas ${B.stats.lane.grants}`);
  assert.ok(B.stats.lane.waitMax < 75, `najdłuższe czekanie na pas ${B.stats.lane.waitMax.toFixed(1)} s`);
  for (let i = 0; i < 3; i++) assert.ok(B.cn[i][RUN_CN.trips] >= 3, `${STANOWISKA[i].id}: rejsów ${B.cn[i][RUN_CN.trips]}`);
  // wsad niepełny: reszta przycięta do zapasu dostępnego (stanowisko miało mniej nad martwym stożkiem)
  for (const s of B.stats.short) assert.ok(s.avail < s.want, 'przycięcie tylko przy braku zapasu');
  // wyroby jednego metalu także tutaj
  for (const c of r.cassettes) assert.equal(c.metals.length, 1);
  for (const [, e] of r.coils) assert.equal(e.metals.size, 1);
  assert.equal(r.stackBad, 0);
  // (K1, W8) droga awaryjna gałęzi ani razu
  assert.equal(B.line.view.stan[LIN_STAN.brFull], 0, `droga awaryjna gałęzi: ${B.line.view.stan[LIN_STAN.brFull]} razy`);
  // (K1, W1) statki wlatują spoza kadru i wylatują poza kadr: widoczne na dolocie aż do punktu dolotu, bez kolizji także tam
  assert.ok(r.shipFar > 60 * 60, `statki widoczne za granicą dzielnicy ${r.shipFar} próbek`);
  assert.ok(r.shipFarMinX < DOLOT_X + 50, `najdalej widoczny statek x ${r.shipFarMinX.toFixed(0)} (dolot od ${DOLOT_X})`);
});

test('bateria/model — magazyn trzech metali i kosz złomu na prawdziwym dzieleniu (≥ 2 obroty, etap 7b): księga z kontami kosza i metali 0 po każdym kroku, wyrób jednego metalu w strefie swojego metalu, niepełne i nietypowe kasety, tor nadąża, linia nie staje, kosz bez przepełnienia', DLUGI, () => {
  const r = run1();
  const B = r.B;
  const Y = r.yard;
  const V = B.yard.view;
  assert.equal(r.auditBad, 0, `księga baterii ≠ 0: ${JSON.stringify(r.firstBad)}`);
  // księga ma konta kosza i metali (elementy, styk przetop → kosz, tony)
  const a = B.audit();
  assert.ok(a.tony.koszZlomu !== undefined && a.tony.wywiezionyZlom !== undefined && a.tony.wydaneTowary.aluminum > 0, JSON.stringify(a.tony));
  assert.equal(a.styk.length, 3 * 4 + 4, 'styki: 4 na kocioł + linia/dzielenie, opar, magazyn, przetop → kosz');
  // wyroby: każdy jednego metalu (≥ 95 %), kasety i kręgi wszystkich programów
  assert.ok(Y.arrivals.length >= 30, `przyjętych ${Y.arrivals.length}`);
  for (const w of Y.arrivals) assert.ok(w.udzial >= 0.95, `wyrób ${JSON.stringify(w)} — dwa metale`);
  const has = (typ, m) => Y.arrivals.some((w) => w.typ === typ && w.metal === m);
  assert.ok(has(0, 0) && has(0, 2) && has(1, 0) && has(1, 1), 'kasety stali i glinu, kręgi stali i miedzi');
  // odłożony wyrób zawsze w strefie swojego metalu; nietypowy (mała kaseta miedzi) nigdy na miejscu — prosto na wydawanie
  assert.equal(Y.wrongZone, 0);
  assert.equal(Y.nietypPlaced, 0);
  assert.ok(Y.arrivals.some((w) => w.typ === 0 && w.n < 8 && !w.nietyp), 'niepełna kaseta przy zmianie metalu w swojej strefie');
  // tor kasety nadąża: koniec toru nigdy zajęty drugi raz, kolejka ≤ 5 kaset; linia nie staje przez magazyn
  assert.equal(V.l[ML.awaria], 0);
  assert.ok(Y.trackMax <= 5, `kaset na torze ${Y.trackMax}`);
  assert.equal(B.stats.modeBadT, 0);
  // wydawanie: każdy metal wydany; glin prawie zimny (< 650 K), stal i miedź stygną w składzie
  for (const [typ, m] of [[0, 0], [0, 2], [1, 0], [1, 1]]) assert.ok(Y.issued.some((w) => w.typ === typ && w.metal === m), `wydany ${typ}/${m}`);
  for (const w of Y.issued) if (w.metal === 2) assert.ok(w.T < 650, `kaseta glinu wydana przy ${w.T.toFixed(0)} K`);
  // przelew (wydanie z marszu) rzadki: ≤ 1/4 przyjętych
  assert.ok(V.l[ML.przelew] <= Y.arrivals.length / 4, `przelew ${V.l[ML.przelew]} z ${Y.arrivals.length}`);
  // kosz: kawałki przyjęte, co najmniej jedna wymiana, bez przepełnienia i ujemnych drobnych
  const K = V.ko;
  assert.ok(K[KO.nIn] >= 6 && K[KO.nWym] >= 1, `kosz: kawałków ${K[KO.nIn]}, wymian ${K[KO.nWym]}`);
  assert.equal(K[KO.overflow], 0);
  assert.equal(K[KO.negFines], 0);
  assert.ok(K[KO.aBrake] <= 600, `hamowanie pola ${K[KO.aBrake]}`);
});
