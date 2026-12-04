// Stanowiska rudy w BATERII trzech pieców (etap 5a; dema/ring-dzielnice/huta/ruda + kompleks/ukladBaterii.js): statek
// z masą na PASIE DOKOWYM (wjazd pasem, obrót o 90° w miejscu, dojście dziobem do nabrzeża, cofanie, obrót, odjazd pasem),
// styk pasa dla sterownika baterii (zgłoszenie, rezerwacja, zgoda) z prostym arbitrem trzech stanowisk, DŁUGIE TAŚMY
// z `tail.via` na pierścieniu 1 536 komórek, ruda na stanowisko, trzy stanowiska w jednym procesie (niezależne
// i powtarzalne), worker z pełnym opisem egzemplarza. Bez czasu ściany: liczby kroków.
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { BELT_CELLS, DOLOT_EKRANY, DOLOT_X, DOLOT_ZAPAS, NABRZEZE, PAS, RUDA_STANOWISK, STANOWISKA, TASMY, kadrLewaX, shipPathB, stationInitB } from '../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js';
import { PANEL_PX } from '../dema/ring-dzielnice/huta/kompleks/widoki.js';
import { ORES, oreOf, tonsToGrains } from '../dema/ring-dzielnice/huta/ruda/rudy.js';
import { createStationGeometry } from '../dema/ring-dzielnice/huta/ruda/geometria.js';
import {
  LANE, MOVING_STRIDE, RES_W, SEG, SHIP_LEG, SHIP_POSE, SHIP_TUNE, TUNE, buildShipManeuver, createOreStation,
  evalShipManeuver, laneReservation
} from '../dema/ring-dzielnice/huta/ruda/stanowisko.js';
import { RUN_CMD, RUN_CN, createRudaHost, snapLayout, snapViews, stationOptionsFrom } from '../dema/ring-dzielnice/huta/ruda/ruda.worker.js';

const DT = 1 / 60;
const H = 1 / 120;
const SHIP_L = 1800;
const SHIP_W = 720;
const SHIP_G = tonsToGrains(TUNE.shipLoad);

/** Narożniki obrysu statku (powiększonego o `g`) w pozie (x, z, kurs) → tablica 8 liczb. */
function shipCorners(x, z, h, g = 0, out = new Float64Array(8)) {
  const c = Math.cos(h); const s = Math.sin(h);
  const hl = SHIP_L / 2 + g; const hw = SHIP_W / 2 + g;
  const U = [hl, -hl, -hl, hl]; const V = [hw, hw, -hw, -hw];
  for (let k = 0; k < 4; k++) { out[k * 2] = x + c * U[k] - s * V[k]; out[k * 2 + 1] = z + s * U[k] + c * V[k]; }
  return out;
}
/** Odstęp dwóch wypukłych wielokątów (SAT: największa przerwa rzutów; ≤ 0 — nachodzą). */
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
const rectPoly = (r) => [r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]];
/** Wszystkie przeszkody strony rudy w układzie kompleksu: pirsy i platformy trzech stanowisk. */
const OBSTACLES = STANOWISKA.flatMap((s) => [{ id: `pirs ${s.id}`, p: rectPoly(s.pier) }, { id: `platforma ${s.id}`, p: rectPoly(s.platform) }]);

function maneuverOf(st, kind, dolot = true) {
  const path = shipPathB(st.i, { dolot });
  const m = buildShipManeuver(kind, st.geo, path, SHIP_TUNE, kind === LANE.in ? TUNE.shipLoad : 0);
  const P5 = [];
  for (let k = 0; k < m.n; k++) P5.push(m.seg.subarray(k * SEG.W + SEG.P, k * SEG.W + SEG.P + 5));
  return { m, P5, path };
}

test('bateria/ruda: droga statku — ciągła, w granicach z masy, obrót w okręgu przed autostradą, dobicie z prędkością 0, czasy', () => {
  const pose = new Float64Array(SHIP_POSE.size);
  const prev = new Float64Array(SHIP_POSE.size);
  const ev = new Float64Array(4);
  const C = new Float64Array(8);
  const times = {};
  const timesD = {};
  // (K1) obie drogi: od granicy dzielnicy (`dolot: false`, czasy jak w etapie 5a) i z DOLOTEM / ODLOTEM spoza kadru (domyślna)
  for (const dolot of [false, true]) for (const st of STANOWISKA) {
    for (const kind of [LANE.in, LANE.out]) {
      const { m, P5, path } = maneuverOf(st, kind, dolot);
      const [aF, aR, al] = m.limits;
      const aMax = Math.max(aF, aR);
      const tag = `${st.id} ${kind === LANE.in ? 'podejście' : 'odjazd'}${dolot ? ' z dolotem' : ''}`;
      (dolot ? timesD : times)[tag.replace(' z dolotem', '')] = m.total;
      // masa: z ładunkiem (600 t) wolniej niż pusty (240 t)
      if (kind === LANE.in) assert.ok(aF < 150 && al < 0.17, `${tag}: granice z ładunkiem ${aF}, ${al}`);
      else assert.ok(aF > 150 && al > 0.2, `${tag}: granice pustego ${aF}, ${al}`);
      let n = 0;
      let rotMaxR = 0;
      let zMax = -Infinity;
      let gapObst = Infinity;
      for (let t = 0; t <= m.total + 1e-9; t += H, n++) {
        evalShipManeuver(m.seg, m.n, P5, t, ev, pose);
        const v = Math.hypot(pose[SHIP_POSE.vx], pose[SHIP_POSE.vz]);
        const a = Math.hypot(pose[SHIP_POSE.ax], pose[SHIP_POSE.az]);
        assert.ok(v <= SHIP_TUNE.vLane + 1e-6 && Math.abs(pose[SHIP_POSE.omega]) <= SHIP_TUNE.omega + 1e-9, `${tag}: prędkość ${v}`);
        assert.ok(a <= aMax + 1e-6 && Math.abs(pose[SHIP_POSE.alpha]) <= al + 1e-9, `${tag}: przyspieszenie ${a}`);
        if (n > 0) {
          // ciągłość między krokami i między etapami: przyrosty w granicach planu (bez skoków położenia, prędkości, kursu)
          const dp = Math.hypot(pose[0] - prev[0], pose[1] - prev[1]);
          assert.ok(dp <= SHIP_TUNE.vLane * H + 1e-6, `${tag} t ${t.toFixed(3)}: skok położenia ${dp}`);
          assert.ok(Math.abs(pose[SHIP_POSE.heading] - prev[SHIP_POSE.heading]) <= SHIP_TUNE.omega * H + 1e-9, `${tag}: skok kursu`);
          const dv = Math.hypot(pose[SHIP_POSE.vx] - prev[SHIP_POSE.vx], pose[SHIP_POSE.vz] - prev[SHIP_POSE.vz]);
          assert.ok(dv <= aMax * H * 1.0001 + 1e-9, `${tag} t ${t.toFixed(3)}: |Δv| ${dv} > a·h`);
          assert.ok(Math.abs(pose[SHIP_POSE.omega] - prev[SHIP_POSE.omega]) <= al * H * 1.0001 + 1e-12, `${tag}: |Δω|`);
          const da = Math.hypot(pose[SHIP_POSE.ax] - prev[SHIP_POSE.ax], pose[SHIP_POSE.az] - prev[SHIP_POSE.az]);
          assert.ok(da <= SHIP_TUNE.jerk * H * 1.01 + 1e-9, `${tag} t ${t.toFixed(3)}: |Δa| ${da} > zryw·h`);
          assert.ok(Math.abs(pose[SHIP_POSE.alpha] - prev[SHIP_POSE.alpha]) <= SHIP_TUNE.angJerk * H * 1.01 + 1e-12, `${tag}: |Δα|`);
        }
        // obrys w układzie kompleksu: przed autostradą, z dala od pirsów i platform (wszystkich stanowisk)
        shipCorners(pose[0] + st.dx, pose[1], pose[SHIP_POSE.heading], 0, C);
        for (let k = 0; k < 4; k++) zMax = Math.max(zMax, C[k * 2 + 1]);
        for (const O of OBSTACLES) gapObst = Math.min(gapObst, polyGap(C, O.p));
        if (pose[SHIP_POSE.leg] === SHIP_LEG.turnIn || pose[SHIP_POSE.leg] === SHIP_LEG.turnOut) {
          assert.ok(pose[0] === 0 && pose[1] === PAS.v, `${tag}: obrót w miejscu nad osią pirsu`);
          for (let k = 0; k < 4; k++) rotMaxR = Math.max(rotMaxR, Math.hypot(C[k * 2] - st.dx, C[k * 2 + 1] - PAS.v));
        }
        prev.set(pose);
      }
      assert.ok(rotMaxR > 960 && rotMaxR < 970, `${tag}: okrąg obrotu r ${rotMaxR.toFixed(1)}`);
      assert.ok(zMax < PAS.autostrada, `${tag}: obrys do v ${zMax.toFixed(1)} (autostrada ${PAS.autostrada})`);
      assert.ok(gapObst > 30, `${tag}: odstęp od pirsów i platform ${gapObst.toFixed(1)} j.`);
      // końce: podejście wjeżdża z prędkością pasa spoza dzielnicy i staje przy nabrzeżu dokładnie na stoisku z v = 0
      evalShipManeuver(m.seg, m.n, P5, 0, ev, pose);
      if (kind === LANE.in) {
        assert.ok(Math.abs(Math.hypot(pose[3], pose[4]) - SHIP_TUNE.vLane) < 1e-6 && pose[SHIP_POSE.heading] === 0, `${tag}: wjazd z prędkością pasa`);
        assert.ok(pose[0] + SHIP_L / 2 <= path.entryX - SHIP_TUNE.clearOut + 1e-6, `${tag}: start za granicą dzielnicy`);
      } else assert.ok(pose[1] === st.geo.berthZ && Math.hypot(pose[3], pose[4]) === 0, `${tag}: odjazd od stoiska ze spoczynku`);
      const done = evalShipManeuver(m.seg, m.n, P5, m.total, ev, pose);
      assert.ok(done);
      if (kind === LANE.in) {
        assert.ok(Math.abs(pose[0]) < 1e-9 && Math.abs(pose[1] - st.geo.berthZ) < 1e-6 && pose[SHIP_POSE.heading] === -Math.PI / 2, `${tag}: stoisko`);
        assert.ok(Math.hypot(pose[3], pose[4], pose[6], pose[7]) < 1e-9, `${tag}: dobicie z prędkością i przyspieszeniem 0`);
        evalShipManeuver(m.seg, m.n, P5, m.total - 0.25, ev, pose);
        assert.ok(Math.hypot(pose[3], pose[4]) < 2, `${tag}: 0,25 s przed dobiciem ${Math.hypot(pose[3], pose[4]).toFixed(2)} j./s`);
        assert.ok(st.geo.berthZ - SHIP_L / 2 > NABRZEZE, 'dziób przed nabrzeżem');
      } else {
        assert.ok(pose[0] - SHIP_L / 2 >= path.exitX + SHIP_TUNE.clearOut - 1 || pose[0] + SHIP_L / 2 <= path.exitX - SHIP_TUNE.clearOut + 1, `${tag}: koniec za granicą`);
        assert.ok(Math.hypot(pose[3], pose[4]) > 100, `${tag}: odjeżdża w ruchu (${Math.hypot(pose[3], pose[4]).toFixed(0)} j./s)`);
      }
      // rezerwacja pasa: bloki po kolei, odcinki skończone; podejście zajmuje pas od chwili zgody, odjazd — dopiero gdy
      // cofający statek sięgnie pasa (przy pirsie stoi poza nim)
      const res = laneReservation(m, st.geo, path, SHIP_TUNE);
      assert.ok(res.length >= RES_W * 10 && res.length % RES_W === 0);
      if (kind === LANE.in) assert.equal(res[0], 0); else assert.ok(res[0] >= 2, `${tag}: pas od ${res[0]} s`);
      for (let i = 0; i < res.length; i += RES_W) assert.ok(res[i + 1] > res[i] && res[i + 3] > res[i + 2] && Number.isFinite(res[i + 2]));
    }
  }
  // czasy (rachunek raportu): podejście 25–40 s, odjazd 20–35 s, dalsze stanowisko dłużej
  for (const [k, v] of Object.entries(times)) assert.ok(k.includes('podejście') ? v > 25 && v < 40 : v > 20 && v < 35, `${k}: ${v.toFixed(1)} s`);
  assert.ok(times['S-A podejście'] < times['S-B podejście'] && times['S-B podejście'] < times['S-C podejście']);
  // (K1) dolot i odlot dokładają lot pasem ze stałą prędkością pasa — o tyle dłużej (10–13 s w każdą stronę)
  for (const [k, v] of Object.entries(timesD)) { const d = v - times[k]; assert.ok(d > 10 && d < 13, `${k}: dolot / odlot +${d.toFixed(2)} s`); }
});

test('bateria/ruda: stanowisko z pasem dokowym — cykl statku, poza w migawce i w stanie, ładunek jedzie w spoczynku, bilans 0 w manewrze', DLUGI, () => {
  const st = createOreStation(stationOptionsFrom(stationInitB(1, { laneGrant: 'auto', outlet: false, autoFurnace: true, start: 'away' })));
  assert.equal(st.ore.id, 'zelazo');
  const snap = st.createSnapshot();
  const p = new Float64Array(SHIP_POSE.size);
  const q = new Float64Array(SHIP_POSE.size);
  const seen = new Set();
  let docks = 0;
  let last = st.shipState;
  let approachHold = -1;
  for (let k = 0; k < 200 * 60; k++) {
    st.step(DT);
    assert.equal(st.balance(), 0, `bilans po kroku ${k}`);
    st.shipPose(p);
    seen.add(`${st.shipState}:${p[SHIP_POSE.leg]}`);
    if (st.shipState === 'approach') {
      // ładunek w manewrze: cały w kracie ładowni, nic nie leci (ssawa pracuje tylko przy pirsie)
      assert.equal(st.counters().hold, SHIP_G);
      assert.equal(st.counters().suction, 0);
      approachHold = st.counters().hold;
      assert.equal(p[SHIP_POSE.visible], 1);
      // poza ciągła między krokami (prędkość ≤ pas)
      if (q[SHIP_POSE.visible] === 1) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) <= SHIP_TUNE.vLane * DT + 1e-6);
    }
    if (st.shipState === 'depart') assert.equal(st.counters().hold + st.counters().suction, 0, 'statek odjeżdża pusty');
    if (st.shipState === 'dock' && last !== 'dock') { docks++; assert.ok(Math.abs(p[1] - st.geo.berthZ) < 1e-6 && p[0] === 0); }
    last = st.shipState;
    q.set(p);
  }
  assert.equal(approachHold, SHIP_G);
  assert.ok(docks >= 2, `dobić ${docks}`);
  for (const s of ['approach:1', 'approach:2', 'approach:3', 'dock:0', 'depart:4', 'depart:5', 'depart:6', 'away:6']) assert.ok(seen.has(s), `etap ${s}`);
  // migawka niesie pozę
  st.snapshot(snap);
  st.shipPose(p);
  assert.deepEqual(Array.from(snap.ship), Array.from(p));
  assert.equal(snap.ship[SHIP_POSE.mode], 1);
  // plan pasa dostępny bez symulacji (sterownik baterii liczy go sam tak samo)
  const pl = st.lanePlan(LANE.in);
  const m = buildShipManeuver(LANE.in, st.geo, shipPathB(1), SHIP_TUNE, TUNE.shipLoad);
  assert.deepEqual(Array.from(pl.rows), Array.from(laneReservation(m, st.geo, shipPathB(1), SHIP_TUNE)));
  assert.equal(pl.total, m.total);
  // stanowisko bez pasa: dawna poza (oś toru, przesunięcie po z), brak zgłoszeń, brak planu
  const old = createOreStation({ ore: 0, seed: 7, fast: true });
  for (let k = 0; k < 120; k++) old.step(DT);
  assert.equal(old.wantsLane, 0);
  assert.equal(old.lanePlan(LANE.in), null);
  const os = old.createSnapshot();
  old.snapshot(os);
  assert.equal(os.ship[SHIP_POSE.mode], 0);
  assert.equal(os.ship[SHIP_POSE.z], old.geo.berthZ + old.state().ship.off);
});

test('bateria/K1 — dolot i odlot statku rudy: wlatuje spoza kadru i wylatuje poza kadr (32:9 i 16:9, z panelem i bez), widoczny całą drogą, poza ciągła, znika dopiero poza kadrem', DLUGI, () => {
  // lewa krawędź widzianego obszaru kadrów 1 i 2 (kamera gry z góry) na płaszczyźnie gry — najdalsza z ekranów
  let left = Infinity;
  for (const k of ['1', '2']) for (const [W, H] of DOLOT_EKRANY) for (const pn of [0, PANEL_PX]) left = Math.min(left, kadrLewaX(k, W, H, pn));
  assert.ok(DOLOT_X + SHIP_L / 2 <= left - DOLOT_ZAPAS + 1, `DOLOT_X ${DOLOT_X}: rufa ${DOLOT_X + SHIP_L / 2} przy lewej krawędzi ${left.toFixed(0)}`);
  assert.ok(left < PAS.x0 - 5000, 'przy 32:9 kadr sięga daleko za granicę dzielnicy (stąd statek pojawiał się w kadrze)');
  const pose = new Float64Array(SHIP_POSE.size);
  const ev = new Float64Array(4);
  for (const st of STANOWISKA) {
    for (const kind of [LANE.in, LANE.out]) {
      const { m, P5 } = maneuverOf(st, kind);
      evalShipManeuver(m.seg, m.n, P5, kind === LANE.in ? 0 : m.total, ev, pose);
      const x = pose[0] + st.dx;
      assert.ok(x + SHIP_L / 2 <= left - DOLOT_ZAPAS + 1, `${st.id} ${kind}: ${kind === LANE.in ? 'start' : 'koniec'} manewru x ${x.toFixed(0)} poza kadrem`);
      assert.ok(Math.abs(Math.hypot(pose[3], pose[4]) - SHIP_TUNE.vLane) < 1e-6, `${st.id}: na końcach drogi prędkość pasa`);
      assert.equal(pose[1], PAS.v);
    }
  }
  // stanowisko S-A na żywo (zgoda od razu): widoczność zmienia się tylko poza kadrem, poza ciągła na całej widocznej drodze
  const S = createOreStation(stationOptionsFrom(stationInitB(0, { laneGrant: 'auto', outlet: false, autoFurnace: true, start: 'away', shipDelay: 0 })));
  const p = new Float64Array(SHIP_POSE.size);
  const q = new Float64Array(SHIP_POSE.size);
  let flips = 0;
  let visSteps = 0;
  let farSteps = 0;
  let done = 0;
  let last = S.shipState;
  for (let k = 0; k < 260 * 60; k++) {
    S.step(DT);
    S.shipPose(p);
    if (p[SHIP_POSE.visible] !== q[SHIP_POSE.visible] && k > 0) {
      flips++;
      const x = (p[SHIP_POSE.visible] ? p : q)[0] + STANOWISKA[0].dx;
      assert.ok(x + SHIP_L / 2 <= left, `statek ${p[SHIP_POSE.visible] ? 'pojawia się' : 'znika'} w x ${x.toFixed(0)} (kadr od ${left.toFixed(0)})`);
    }
    if (p[SHIP_POSE.visible] === 1) {
      visSteps++;
      if (p[0] + STANOWISKA[0].dx < PAS.x0) farSteps++;
      if (q[SHIP_POSE.visible] === 1) {
        assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) <= SHIP_TUNE.vLane * DT + 1e-6, `skok pozy w kroku ${k}`);
        assert.ok(Math.abs(p[SHIP_POSE.heading] - q[SHIP_POSE.heading]) <= SHIP_TUNE.omega * DT + 1e-9, `skok kursu w kroku ${k}`);
      }
    }
    if (last === 'depart' && S.shipState === 'away') done++;
    last = S.shipState;
    q.set(p);
    assert.equal(S.balance(), 0);
  }
  assert.ok(done >= 1 && flips >= 2, `rejsów zakończonych ${done}, zmian widoczności ${flips}`);
  assert.ok(farSteps > 600, `statek widoczny poza dzielnicą (dolot i odlot) ${farSteps} kroków z ${visSteps}`);
});

test('bateria/ruda: pas wspólny — arbiter z rezerwacjami: trzy statki bez nachodzenia obrysów, nikt nie czeka bez końca', DLUGI, () => {
  // Arbiter testowy (sterownik baterii będzie później): zgłoszenia w kolejności, zgoda, gdy rezerwacja (bloki [t0, t1,
  // x0, x1] od chwili zgody, przesunięte o dx stanowiska) nie nachodzi na żadną przyznaną. Rytm baterii 1,4 nominału:
  // wsad 90 t co 51 s (360 t na ok. 205 s); trzy stanowiska zaczynają naraz bez statku — od razu konflikt na pasie.
  const N = 3;
  const tune = { furnacePeriod: 51, furnaceFirst: 4, shipGap: 2 };
  const S = [0, 1, 2].map((i) => createOreStation(stationOptionsFrom(stationInitB(i, { outlet: false, autoFurnace: true, start: 'away', tune, shipDelay: 0 }))));
  const granted = [];                 // { i, t0, rows }
  const queue = [];                   // kolejka zgłoszeń: [i, rodzaj, chwila]
  const waits = [];
  let maxWait = 0;
  let minGap = Infinity;
  let trips = [0, 0, 0];
  const C = [new Float64Array(8), new Float64Array(8), new Float64Array(8)];
  const p = new Float64Array(SHIP_POSE.size);
  // (K1) dolot / odlot poza dzielnicą: najmniejszy odstęp dwóch statków, gdy oba są za granicą dzielnicy (x < PAS.x0)
  const xs = new Float64Array(3);
  let minGapOut = Infinity;
  let outPairs = 0;
  const conflict = (i, rows, t0) => {
    for (const g of granted) {
      if (g.i === i) continue;
      for (let a = 0; a < rows.length; a += RES_W) {
        const ta0 = t0 + rows[a]; const ta1 = t0 + rows[a + 1];
        const xa0 = rows[a + 2] + STANOWISKA[i].dx; const xa1 = rows[a + 3] + STANOWISKA[i].dx;
        for (let b = 0; b < g.rows.length; b += RES_W) {
          const tb0 = g.t0 + g.rows[b]; const tb1 = g.t0 + g.rows[b + 1];
          if (tb1 <= ta0 || tb0 >= ta1) continue;
          const xb0 = g.rows[b + 2] + STANOWISKA[g.i].dx; const xb1 = g.rows[b + 3] + STANOWISKA[g.i].dx;
          if (xb1 > xa0 && xb0 < xa1) return true;
        }
      }
    }
    return false;
  };
  const T_END = 600;
  for (let k = 0; k < T_END * 60; k++) {
    const t = S[0].time;
    // zgłoszenia do kolejki (raz)
    for (let i = 0; i < N; i++) {
      const w = S[i].wantsLane;
      if (w !== LANE.none && !queue.some((e) => e[0] === i) && !S[i].laneGranted) queue.push([i, w, t]);
    }
    // stare rezerwacje
    for (let g = granted.length - 1; g >= 0; g--) if (granted[g].t0 + granted[g].rows[granted[g].rows.length - 3] < t) granted.splice(g, 1);
    // zgoda w kolejności zgłoszeń (pierwsze w kolejce nie jest wyprzedzane przez kolidujące)
    for (let e = 0; e < queue.length; e++) {
      const [i, w, tq] = queue[e];
      const plan = S[i].lanePlan(w);
      if (conflict(i, plan.rows, t)) continue;
      // nie wyprzedzaj wcześniejszego zgłoszenia, któremu ten ruch by przeszkodził
      if (e > 0 && queue.slice(0, e).some(([j]) => j !== i)) {
        const earlier = queue.slice(0, e);
        let blocks = false;
        for (const [j, wj] of earlier) {
          const pj = S[j].lanePlan(wj);
          granted.push({ i, t0: t, rows: plan.rows });
          if (conflict(j, pj.rows, t)) blocks = true;
          granted.pop();
        }
        if (blocks) continue;
      }
      assert.ok(S[i].grantLane());
      granted.push({ i, t0: t, rows: plan.rows });
      waits.push(t - tq);
      maxWait = Math.max(maxWait, t - tq);
      queue.splice(e, 1);
      e--;
    }
    for (let i = 0; i < N; i++) S[i].step(DT);
    // co krok: obrysy statków w ruchu i przy pirsach nie nachodzą (z luzem), przed autostradą, poza pirsami
    for (let i = 0; i < N; i++) {
      S[i].shipPose(p);
      if (p[SHIP_POSE.visible] === 0) { C[i][0] = NaN; continue; }
      shipCorners(p[0] + STANOWISKA[i].dx, p[1], p[SHIP_POSE.heading], 0, C[i]);
      xs[i] = p[0] + STANOWISKA[i].dx;
      for (let q = 0; q < 4; q++) assert.ok(C[i][q * 2 + 1] < PAS.autostrada, 'statek przed autostradą');
    }
    for (let i = 0; i < N; i++) {
      if (Number.isNaN(C[i][0])) continue;
      for (let j = i + 1; j < N; j++) {
        if (Number.isNaN(C[j][0])) continue;
        const g = polyGap(C[i], C[j]);
        if (g < minGap) minGap = g;
        if (xs[i] < PAS.x0 && xs[j] < PAS.x0) { outPairs++; if (g < minGapOut) minGapOut = g; }
        assert.ok(g > SHIP_TUNE.luz, `t ${t.toFixed(2)}: statki ${STANOWISKA[i].id} i ${STANOWISKA[j].id} — odstęp ${g.toFixed(1)} j.`);
      }
    }
    if (k % 600 === 0) for (let i = 0; i < N; i++) assert.equal(S[i].balance(), 0);
  }
  trips = S.map((s) => s.state().ship.trips);
  for (let i = 0; i < N; i++) assert.ok(trips[i] >= 3, `${STANOWISKA[i].id}: rejsów ${trips[i]}`);
  // nikt nie czeka bez końca: najdłuższe czekanie poniżej dwóch manewrów, kolejka na końcu bez starych zgłoszeń
  assert.ok(maxWait < 75, `najdłuższe czekanie ${maxWait.toFixed(1)} s`);
  for (const [i, , tq] of queue) assert.ok(S[0].time - tq < 75, `${STANOWISKA[i].id} czeka ${(S[0].time - tq).toFixed(1)} s`);
  assert.ok(waits.some((w) => w > 1), 'arbiter rzeczywiście kazał czekać');
  assert.ok(Number.isFinite(minGap));
  // (K1) dolot / odlot (poza dzielnicą): obrysy wszystkich WIDOCZNYCH statków — także tam — sprawdzone wyżej w każdym kroku;
  // rezerwacja obejmuje widoczną drogę za granicą (ta sama logika arbitra), więc czołowe spotkanie na dolocie jest wykluczone,
  // a dwa statki naraz za granicą jadą z odstępem większym niż luz
  if (outPairs > 0) assert.ok(minGapOut > SHIP_TUNE.luz, `odstęp na dolocie / odlocie ${minGapOut.toFixed(1)} j. (${outPairs} próbek)`);
});

test('bateria/ruda: długie taśmy S-A / S-B / S-C na pierścieniu 1 536 — ziarno całą drogą bez skoków i bez znikania na łukach, czas jazdy', DLUGI, () => {
  const OUT = new Float32Array(MOVING_STRIDE * 12000);
  const CO = new Float64Array(4 * 12000);
  const OFF = 4096;
  const IDS = (OFF + 2048) * 32;
  for (const st of STANOWISKA) {
    const geo = st.geo;
    const tr = geo.belt.track;
    const L = tr.length;
    assert.ok(Math.abs(L - TASMY[st.i].dlugosc) < 1e-9);
    const s = createOreStation({ ore: RUDA_STANOWISK[st.i], seed: 7, auto: false, start: 'away', geometry: geo, beltCells: BELT_CELLS, fast: true });
    // ostatnie ziarno: droga po taśmie, numer odcinka łuku (ile zakrętów przejechało), położenie
    const lastS = new Float64Array(IDS).fill(-1);
    const lastP = new Float64Array(IDS * 3);
    const turns = new Uint8Array(IDS);
    const corners = tr.corners.map((c) => c.s0);
    const vStep = TUNE.beltSpeed * DT;
    s.order(45);
    let seen = 0;
    let firstEnd = -1;
    let jumpMax = 0;
    for (let k = 0; k < 60 * 60; k++) {
      s.step(DT);
      assert.equal(s.balance(), 0);
      const n = s.writeBelt(OUT, 0, CO);
      assert.equal(n, s.counters().belt, 'każde ziarno taśmy w rysunku (nic nie znika)');
      for (let g = 0; g < n; g++) {
        const id = CO[g * 4] + OFF * 32;
        const sd = CO[g * 4 + 1];
        const o = g * MOVING_STRIDE;
        if (lastS[id] < 0) { seen++; assert.ok(sd < geo.belt.gateS[geo.belt.gateS.length - 1] + 2 * vStep + 6, 'ziarno pojawia się pod zasuwami'); }
        else {
          const jump = Math.hypot(OUT[o] - lastP[id * 3], OUT[o + 1] - lastP[id * 3 + 1], OUT[o + 2] - lastP[id * 3 + 2]);
          if (jump > jumpMax) jumpMax = jump;
          assert.ok(jump <= vStep * 1.2 + 0.05, `${st.id}: skok ziarna ${jump.toFixed(2)} j. przy s ${sd.toFixed(0)}`);
          assert.ok(sd >= lastS[id] - 1e-9 && sd - lastS[id] <= vStep + 1e-6);
          for (let c = 0; c < corners.length; c++) if (lastS[id] < corners[c] && sd >= corners[c]) turns[id]++;
        }
        lastS[id] = sd;
        lastP[id * 3] = OUT[o]; lastP[id * 3 + 1] = OUT[o + 1]; lastP[id * 3 + 2] = OUT[o + 2];
      }
      if (firstEnd < 0 && s.counters().furnace > 0) firstEnd = s.time;
      if (s.want === 0 && s.counters().belt === 0 && k > 60) break;
    }
    assert.equal(seen, 5760, `${st.id}: każde ziarno wsadu widziane na taśmie`);
    assert.equal(s.counters().furnace, 5760, `${st.id}: wszystko dojechało do końca`);
    // każde ziarno przejechało wszystkie łuki toru jako to samo ziarno
    let allTurns = 0;
    for (let id = 0; id < IDS; id++) if (lastS[id] >= 0 && turns[id] === corners.length) allTurns++;
    assert.equal(allTurns, 5760, `${st.id}: łuków ${corners.length}, ziaren po wszystkich ${allTurns}`);
    // czas od zamówienia (otwarcie zasuw) do pierwszego ziarna na końcu ≈ otwarcie zasuw + droga od najdalszej zasuwy / prędkość
    const expect = (L - Math.max(...geo.belt.gateS)) / TUNE.beltSpeed;
    assert.ok(firstEnd > expect && firstEnd < expect + 1, `${st.id}: pierwsze ziarno po ${firstEnd.toFixed(2)} s (droga ${expect.toFixed(2)} s)`);
    assert.ok(firstEnd > 21 && firstEnd < 29, `${st.id}: czas jazdy ${firstEnd.toFixed(1)} s`);
  }
  // pierścień: S-A mieści się w 1 536 (1 525 + 4 ≤ 1 536), w 1 024 nie
  assert.throws(() => createOreStation({ geometry: STANOWISKA[0].geo, beltCells: 1024, prewarm: false }), /dłuższa niż pierścień/);
});

test('bateria/ruda: pełny pierścień — taśma S-A załadowana na całej długości, zator i ponowny bieg, bilans 0', DLUGI, () => {
  // Zapas 800 t, zamówienie 300 t: zasuwy sypią ok. 21 ziaren na komórkę przez cały czas jazdy — po ok. 29 s taśma jest
  // zajęta od zasuw do końca (1 525 z 1 536 komórek pierścienia). ZATOR (`setHold`) na 10 s: taśma stoi z pełnym
  // ładunkiem (żadne ziarno się nie rusza ani nie znika), potem ponowny bieg i odbiór do końca.
  const geo = STANOWISKA[0].geo;
  const s = createOreStation({ ore: 'glin', seed: 3, auto: false, start: 'away', geometry: geo, beltCells: BELT_CELLS, outlet: true, fast: true, initialStock: 800 });
  const OUT = new Float32Array(MOVING_STRIDE * 47000);
  const CO = new Float64Array(4 * 47000);
  const drain = new Uint8Array(1 << 16);
  const cells = Math.ceil(geo.belt.length / geo.belt.cell);
  const occupied = () => {
    const n = s.writeBelt(OUT, 0, CO);
    assert.equal(n, s.counters().belt);
    const J = new Set();
    for (let g = 0; g < n; g++) J.add(Math.floor(CO[g * 4] / 32));
    return J.size;
  };
  s.order(300);
  let k = 0;
  for (; k < 31 * 60; k++) { s.step(DT); s.drainOutlet(drain); assert.equal(s.balance(), 0); }
  const occ = occupied();
  const onBelt = s.counters().belt;
  assert.ok(occ > cells - 40, `zajęte komórki ${occ} z ${cells} (pierścień ${BELT_CELLS})`);
  assert.ok(onBelt > cells * 18, `ładunek taśmy ${onBelt} ziaren`);
  // zator: taśma stoi, ładunek bez zmian (to samo ziarno w tym samym miejscu)
  s.setHold(true);
  s.step(DT);
  const before = Float32Array.from(OUT.subarray(0, s.writeBelt(OUT, 0) * MOVING_STRIDE));
  for (let q = 0; q < 600; q++) { s.step(DT); s.drainOutlet(drain); assert.equal(s.balance(), 0); }
  const n2 = s.writeBelt(OUT, 0);
  assert.equal(n2 * MOVING_STRIDE, before.length);
  let moved = 0;
  for (let g = 0; g < n2; g++) if (OUT[g * MOVING_STRIDE] !== before[g * MOVING_STRIDE] || OUT[g * MOVING_STRIDE + 2] !== before[g * MOVING_STRIDE + 2]) moved++;
  assert.equal(moved, 0, 'w zatorze nic nie jedzie');
  assert.equal(s.state().belt.run, false);
  s.setHold(false);
  for (let q = 0; q < 90 * 60 && (s.counters().belt > 0 || s.want > 0) && s.gatesDry < 2; q++) { s.step(DT); s.drainOutlet(drain); assert.equal(s.balance(), 0); }
  for (let q = 0; q < 40 * 60 && s.counters().belt > 0; q++) { s.step(DT); s.drainOutlet(drain); }
  assert.equal(s.counters().belt, 0, 'po ponownym biegu taśma pusta');
  assert.equal(s.balance(), 0);
  assert.ok(s.counters().taken > tonsToGrains(250), `wydane ${s.counters().taken}`);
});

test('bateria/ruda: ruda na stanowisko — glin, żelazo, miedź z tabeli; inny zsyp (kąt usypu, odbicie, pył)', () => {
  assert.deepEqual(RUDA_STANOWISK, ['glin', 'zelazo', 'miedz']);
  const FIELDS = ['angle', 'ruleAngle', 'fric', 'fricHit', 'rest', 'settleSpeed', 'nudge', 'spoutSpeed', 'spoutSpread', 'spoutSwing', 'grainScale', 'dust', 'knockSpeed', 'initialStock', 'sheen'];
  const ores = RUDA_STANOWISK.map((id) => oreOf(id));
  for (const o of ores) {
    for (const f of FIELDS) assert.ok(Number.isFinite(o[f]), `${o.id}.${f}`);
    assert.equal(o.shades.length, 3);
    assert.ok(o.vein.length === 3 && o.dustColor.length === 3);
    assert.ok(ORES.includes(o));
  }
  // metal kotła i ruda stanowiska się zgadzają (S-A → K-N glin, S-B → K-S stal, S-C → K-P miedź)
  assert.deepEqual(STANOWISKA.map((s) => s.metal), ['GLIN', 'STAL', 'MIEDŹ']);
  assert.deepEqual(ores.map((o) => o.res), ['aluminum_ore', 'iron_ore', 'copper_ore']);
  // fizyka różna parami: kąt reguły, sprężystość, pył (i barwa)
  for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
    for (const f of ['ruleAngle', 'rest', 'dust', 'spoutSpeed']) assert.notEqual(ores[a][f], ores[b][f], `${ores[a].id} / ${ores[b].id}: ${f}`);
    assert.notDeepEqual(ores[a].shades, ores[b].shades);
  }
  // opis egzemplarza → stanowisko z tą rudą (worker bierze rudę z opisu, nie z indeksu wiadomości)
  for (let i = 0; i < 3; i++) {
    const st = createOreStation({ ...stationOptionsFrom(stationInitB(i, { fast: true }), 0, 7), prewarm: false });
    assert.equal(st.ore.id, RUDA_STANOWISK[i]);
    assert.equal(st.geo.belt.length, STANOWISKA[i].geo.belt.length);
    assert.equal(st.geo.Z0, STANOWISKA[i].Z0);
  }
});

test('bateria/ruda: trzy stanowiska w jednym procesie — niezależne i powtarzalne (skrót samotnie = w trójce)', DLUGI, () => {
  const mk = (i, fast) => createOreStation(stationOptionsFrom(stationInitB(i, { laneGrant: 'auto', outlet: false, autoFurnace: true, fast, start: i === 1 ? 'dock' : 'away' })));
  // (1) tryb szybki: 120 s (statki, pas, zasuwy, taśma) — samotnie i w trójce
  // (2) tryb pełny (ciała): 15 s — rozładunek S-B z ciałami w ładowni i w zasieku
  for (const [fast, secs] of [[true, 120], [false, 15]]) {
    const solo = [];
    for (let i = 0; i < 3; i++) {
      const s = mk(i, fast);
      const h = [];
      for (let k = 0; k < secs * 60; k++) { s.step(DT); if (k % 300 === 299) h.push(s.hash()); }
      solo.push({ h, final: s.hash(), cn: { ...s.counters() } });
    }
    const trio = [0, 1, 2].map((i) => mk(i, fast));
    const th = [[], [], []];
    for (let k = 0; k < secs * 60; k++) {
      for (let i = 0; i < 3; i++) trio[i].step(DT);
      if (k % 300 === 299) for (let i = 0; i < 3; i++) th[i].push(trio[i].hash());
    }
    for (let i = 0; i < 3; i++) {
      assert.deepEqual(th[i], solo[i].h, `${STANOWISKA[i].id} ${fast ? 'szybki' : 'pełny'}: skróty co 5 s`);
      assert.equal(trio[i].hash(), solo[i].final);
      assert.deepEqual({ ...trio[i].counters() }, solo[i].cn);
      assert.equal(trio[i].balance(), 0);
    }
    if (!fast) assert.ok(trio[1].moving() > 100, 'porównanie obejmuje ciała w ruchu');
    else assert.ok(trio.every((s) => s.state().ship.trips >= 1));
  }
});

test('bateria/ruda: worker — pełny opis egzemplarza, zgoda na pas rozkazem, poza statku w migawce; układ migawki bez zmian', () => {
  const msgs = [];
  let snapPose = null;
  let layout = null;
  const host = createRudaHost((m) => {
    if (m.type === 'ready') layout = m.layout;
    if (m.type === 'snap') { const v = snapViews(m.buf, layout); snapPose = Array.from(v.ship); host.handle({ type: 'recycle', buf: m.buf }); } else msgs.push(m);
  });
  host.handle({ type: 'init', gen: 1, ore: 0, seed: 1, sun: [0.3, 0.7, 0.2], run: true, station: stationInitB(2, { start: 'away', shipDelay: 0 }) });
  assert.ok(layout && layout.ship > layout.bunkerRec, 'poza statku na końcu bufora');
  // 2 s: statek zgłasza wjazd i czeka (zgoda zewnętrzna)
  host.handle({ type: 'run', gen: 1, to: 120, snap: 1 });
  let arr = msgs.filter((m) => m.type === 'arrived').at(-1);
  assert.equal(arr.cn[RUN_CN.lane], LANE.in);
  assert.equal(arr.cn[RUN_CN.laneActive], LANE.none);
  assert.equal(snapPose[SHIP_POSE.visible], 0);
  // zgoda rozkazem przed krokiem 121 → manewr podejścia
  host.handle({ type: 'run', gen: 1, to: 121 + 600, cmds: [121, RUN_CMD.LANE, 1], snap: 1 });
  arr = msgs.filter((m) => m.type === 'arrived').at(-1);
  assert.equal(arr.cn[RUN_CN.lane], LANE.none);
  assert.equal(arr.cn[RUN_CN.laneActive], LANE.in);
  assert.equal(snapPose[SHIP_POSE.visible], 1);
  assert.equal(snapPose[SHIP_POSE.mode], 1);
  assert.ok(snapPose[SHIP_POSE.x] < 0 && Math.hypot(snapPose[SHIP_POSE.vx], snapPose[SHIP_POSE.vz]) > 0, 'statek jedzie pasem');
  assert.ok(Math.abs(arr.cn[RUN_CN.laneWaitMax] - 2) < 0.05, `czekanie na zgodę ${arr.cn[RUN_CN.laneWaitMax]}`);
  assert.equal(arr.cn[RUN_CN.bal], 0);
  // opis bez pasa (kompleks z jednym kotłem) daje te same opcje co dotąd
  const so = { tail: { crest: 100, x: 1, y: 2, z: 3 }, outlet: true, autoFurnace: false, autoShips: true, fast: true, beltCells: 1024, beltTrueHeight: false };
  const o = stationOptionsFrom(so, 1, 7);
  assert.deepEqual(Object.keys(o).sort(), ['autoFurnace', 'autoShips', 'beltCells', 'beltTrueHeight', 'fast', 'geometry', 'ore', 'outlet', 'seed', 'tune'].sort());
  assert.equal(o.ore, 1);
  assert.deepEqual(stationOptionsFrom(null, 2, 9), { ore: 2, seed: 9 });
  // układ wcześniejszych sekcji migawki: sekcja `ship` tylko dopisana na końcu
  const probe = createOreStation({ ore: 0, seed: 7, fast: true, prewarm: false }).createSnapshot();
  const L = snapLayout(probe);
  assert.equal(L.bytes - L.ship, SHIP_POSE.size * 8);
  assert.equal(L.ship, L.bunkerRec + ((probe.bunker.rec.length * 4 + 7) & ~7));
  assert.ok(createStationGeometry().berthZ === 12530, 'geometria dema rudy bez zmian');
});
