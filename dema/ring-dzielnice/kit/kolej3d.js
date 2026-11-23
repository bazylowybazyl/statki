// DZIELNICE RINGU — KOLEJ RINGU: obraz i klej gospodarza (three przez Tworzywo3D; sieć i ruch — moduły czyste).
//
// `createRingRail(…)` buduje sieć (kolejSiec.js) i ruch (kolejRuch.js), stawia dwie budowle zestawu portowego
// (kolejObraz.js — magistrala; habitat i pylony) przez `mk` gospodarza i co klatkę zapisuje do własnego rejestratora
// tworzywa (kit/tworzywo.js, ramka wspólna złożenia) wszystko, co jeździ albo się zmienia: wagony (osobowe — okna
// świecą tym mocniej, im więcej ludzi; lokomotywy; wagony towarowe z ładunkiem w barwie towaru z ekonomii), ludzi
// czekających na przystankach habitatu i na peronach dworca, palety przy przeładunku (z windy peronu na wagon
// i z powrotem), zapas wyrobu na peronach towarowych i semafory przy zbiegach torów (czerwony — węzeł zajęty).
// Wagon w pylonie obraca się razem z torem (oś T z cięciwy wózków, dach z przechyłu β), więc na podłodze habitatu
// stoi kołami na podłodze — z kamery gry widać jego bok.
import { RESOURCES } from '../../../src/data/resources.js';
import { TworzywoRecorder } from './tworzywo.js';
import { Tworzywo3D } from './tworzywo3d.js';
import { KOLEJ, buildRailNetwork, edgeSample, frameFrom, quatFromFrame, sledBypass } from './kolejSiec.js';
import { POCIAG, createRailTraffic } from './kolejRuch.js';
import { buildRailHabitatScene, buildRailMainScene, habitatStationOutline } from './kolejObraz.js';
import { RING_V, ringScale, yardPoint } from './uklad.js';

const K = KOLEJ;
const lin = (hex) => {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const c = (v) => Math.pow(((n >> v) & 255) / 255, 2.2);
  return [c(16), c(8), c(0)];
};
const COL = Object.freeze({
  coach: [0.78, 0.81, 0.84], coachLow: [0.10, 0.17, 0.19], roof: [0.36, 0.39, 0.42], dark: [0.05, 0.055, 0.06],
  window: [1.0, 0.72, 0.40], head: [1.0, 0.95, 0.85], tail: [1.0, 0.08, 0.04], loco: [0.86, 0.40, 0.10], locoDark: [0.42, 0.20, 0.06],
  cab: [0.35, 0.85, 1.0], deck: [0.30, 0.29, 0.27], hopper: [0.20, 0.25, 0.22], tank: [0.76, 0.78, 0.78], steelCoil: [0.72, 0.75, 0.80],
  plate: [0.58, 0.60, 0.62], yellow: [0.95, 0.72, 0.10], red: [1.0, 0.06, 0.03], green: [0.15, 1.0, 0.35], empty: [0.06, 0.06, 0.06]
});
const PEOPLE = [[0.85, 0.30, 0.22], [0.22, 0.45, 0.80], [0.90, 0.80, 0.55], [0.30, 0.62, 0.40], [0.85, 0.85, 0.88], [0.55, 0.32, 0.65], [0.95, 0.60, 0.20]];
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Przystanek habitatu: nazwa z dzielnicy nad nim (albo „za dworcem”). */
function stationNames(net, parts) {
  const out = [];
  const hab = net.habitat;
  if (!hab) return out;
  const floor = net.edges[hab.edges.floor];
  floor.stops.forEach((st, i) => {
    const p = parts.find((q) => st.s >= q.sMin && st.s <= q.sMax);
    const under = p ? String(p.name || p.id).toUpperCase() : 'ZA OSTATNIĄ DZIELNICĄ';
    out.push({ name: `HABITAT H${i + 1}`, sub: `PRZYSTANEK KOLEI · POD: ${under}` });
  });
  return out;
}

/**
 * Kolej ringu w demie dzielnic.
 * @param {object} o
 * @param {object} o.ring       złożenie (composeRing): merged, parts
 * @param {object[]} o.passages przejścia do tranzytów (PASSAGES gospodarza)
 * @param {number[]} o.pylons   pylony złożenia (s) — z ringiem z gry
 * @param {Function} o.mk       mk(scene, name) gospodarza → PortBuilding3D
 * @param {object} o.frame      ramka wspólna (portModuleFrame) dla tworzywa
 * @param {object} o.host       grupa gospodarza
 * @param {object} o.sunDir     THREE.Vector3 kierunku słońca budowli
 * @param {object} o.style      styl budowli portowych
 * @param {number|null} [o.sledJunction] s skrzyżowania ulicy stoczni z drogą ringu (obejście wózków)
 * @param {Function} [o.addCollision] (id, points) — bryła kolizji ringu (przystanki habitatu)
 */
export function createRingRail({ ring, passages = [], pylons = [], mk, frame, host, sunDir, style, sledJunction = null, addCollision = null, freight = 6, passenger = 4 }) {
  const merged = ring.merged;
  const net = buildRailNetwork({ merged, railStops: merged.railStops, pylons, passages, bypass: Number.isFinite(sledJunction) ? sledBypass(sledJunction) : null });
  const traffic = createRailTraffic(net, { freight, passenger });
  const names = stationNames(net, ring.parts);
  const mainB = mk(buildRailMainScene(net, style), 'Kolej — magistrala');
  const habB = net.habitat ? mk(buildRailHabitatScene(net, style, { pylons, names }), 'Kolej — habitat i pylony') : null;
  for (const b of [mainB, habB]) if (b) for (const list of Object.values(b.meshes)) for (const m of list) m.frustumCulled = false;
  if (net.habitat && addCollision) {
    for (const st of net.edges[net.habitat.edges.floor].stops) addCollision('PRZYSTANEK HABITATU', habitatStationOutline(st));
    // pas toru na podłodze (skład stoi kołami na podłodze — statek nie wlatuje w tor)
    const [a, b] = net.habitat.floor;
    for (let s = a; s < b; s += 420) addCollision('TOR HABITATU', [yardPoint(s, -1500), yardPoint(Math.min(b, s + 430), -1500), yardPoint(Math.min(b, s + 430), K.vFloor + 84), yardPoint(s, K.vFloor + 84)]);
  }
  const rec = new TworzywoRecorder(6000);
  const view = new Tworzywo3D({ recorder: rec, frame, host, sunDir });
  const state = { visible: true, ringShown: true, warm: false, follow: -1, leaving: traffic.habitat.map(() => 0) };

  // ---------------------------------------------------------------- zapis brył ruchomych
  const _pose = {};
  const _fr = {};
  const _q = [0, 0, 0, 1];
  const _qc = [0, 0, 0, 1];
  const _p = {};
  let set = 'bg';
  /** Pudło w ramie wagonu (dx wzdłuż T, du wzdłuż U, dn wzdłuż N). */
  function part(pose, q, dx, du, dn, len, hgt, wid, col, heat = 0, mode = 0) {
    const x = pose.x + pose.tx * dx + pose.ux * du + pose.nx * dn;
    const h = pose.h + pose.th * dx + pose.uh * du + pose.nh * dn;
    const z = pose.z + pose.tz * dx + pose.uz * du + pose.nz * dn;
    rec._put(`${set}_box`, x, h, z, 1, len, hgt, wid, q[0], q[1], q[2], q[3], col, heat, mode);
  }
  /** Walec w ramie wagonu: oś wzdłuż N (`across`) albo T. */
  function cylAlong(pose, axis, dx, du, dn, r, len, col, heat = 0, mode = 1) {
    // baza walca: lokalne y = oś; x i z dobrane prawoskrętnie
    if (axis === 'T') {
      _fr.tx = pose.nx; _fr.th = pose.nh; _fr.tz = pose.nz;
      _fr.ux = pose.tx; _fr.uh = pose.th; _fr.uz = pose.tz;
      _fr.nx = pose.ux; _fr.nh = pose.uh; _fr.nz = pose.uz;
    } else {
      _fr.tx = pose.tx; _fr.th = pose.th; _fr.tz = pose.tz;
      _fr.ux = pose.nx; _fr.uh = pose.nh; _fr.uz = pose.nz;
      _fr.nx = -pose.ux; _fr.nh = -pose.uh; _fr.nz = -pose.uz;
    }
    quatFromFrame(_fr, _qc);
    const x = pose.x + pose.tx * dx + pose.ux * du + pose.nx * dn;
    const h = pose.h + pose.th * dx + pose.uh * du + pose.nh * dn;
    const z = pose.z + pose.tz * dx + pose.uz * du + pose.nz * dn;
    rec._put(`${set}_cyl`, x, h, z, 1, r, len, r, _qc[0], _qc[1], _qc[2], _qc[3], col, heat, mode);
  }
  /** Pudło w osiach świata (ludzie, palety, zapas): środek (x, h, z), kurs w płaszczyźnie, „góra” wzdłuż +h albo +v. */
  function worldBox(x, h, z, len, hgt, wid, heading, upRadial, col, heat = 0, mode = 0) {
    // upRadial: wysokość wzdłuż kierunku promieniowego w płaszczyźnie (podłoga habitatu); inaczej wzdłuż +h
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    if (upRadial) frameFrom(c, 0, s, Math.PI / 2, _fr); else frameFrom(c, 0, s, 0, _fr);
    quatFromFrame(_fr, _q);
    rec._put(`${set}_box`, x, h, z, 1, len, hgt, wid, _q[0], _q[1], _q[2], _q[3], col, heat, mode);
  }

  const goodsCol = new Map();
  const colOf = (g) => { if (!goodsCol.has(g)) goodsCol.set(g, lin(RESOURCES[g]?.color || '#9ca3af')); return goodsCol.get(g); };

  function drawCar(tr, ci, pose, q) {
    const car = tr.cars[ci];
    const L = car.len;
    const W = car.wid;
    const Hh = car.h;
    const fwd = ci === 0;
    const last = ci === tr.cars.length - 1;
    if (car.kind === 'coach') {
      const load = tr.pax ? (tr.pax.out + tr.pax.home.reduce((a, b) => a + b, 0)) / (POCIAG.passenger.cars * POCIAG.coach.seats) : 0;
      part(pose, q, 0, -Hh / 2 + 5, 0, L - 12, 10, W - 14, COL.coachLow, 0, 1);
      part(pose, q, 0, 2, 0, L, Hh - 12, W, COL.coach, 0, 1);
      // okna: jaśniej, im więcej ludzi (pusty skład — przygaszone); żar lampy ≤ 0,42 (× 3,2 w shaderze — pas lamp gry, bez zalewania kadru)
      part(pose, q, 0, 7, 0, L - 26, 13, W + 3, COL.window, 0.1 + 0.32 * Math.min(1, load), 2);
      part(pose, q, 0, Hh / 2 - 3, 0, L - 16, 6, W * 0.6, COL.roof, 0, 1);
      for (const b of [-0.35, 0.35]) part(pose, q, b * L, -Hh / 2 - 3, 0, 30, 8, W - 30, COL.dark);
      if (!last) part(pose, q, L / 2 + POCIAG.coach.gap / 2, 0, 0, POCIAG.coach.gap + 6, Hh * 0.75, W * 0.66, COL.dark);
      if (fwd) { part(pose, q, L / 2 + 2, -8, 0, 4, 10, 56, COL.head, 1.6, 2); part(pose, q, L / 2 - 4, 10, 0, 6, 12, W - 22, COL.cab, 0.35, 2); }
      if (last) part(pose, q, -L / 2 - 2, -8, 0, 4, 10, 56, COL.tail, 1.0, 2);
    } else if (car.kind === 'loco') {
      part(pose, q, 0, -Hh / 2 + 6, 0, L - 10, 12, W - 8, COL.dark);
      part(pose, q, -12, 4, 0, L - 34, Hh - 14, W, COL.loco, 0, 1);
      part(pose, q, L / 2 - 20, 6, 0, 38, Hh - 8, W, COL.locoDark, 0, 1);
      part(pose, q, L / 2 - 6, 14, 0, 6, 14, W - 20, COL.cab, 0.45, 2);
      part(pose, q, -20, Hh / 2 - 2, 0, L - 60, 6, W * 0.5, COL.roof, 0, 1);
      part(pose, q, L / 2 + 1, -14, 0, 4, 8, W - 10, COL.yellow, 0, 0);
      part(pose, q, L / 2 + 3, -4, 0, 4, 10, 60, COL.head, 1.8, 2);
      for (const b of [-0.32, 0.32]) part(pose, q, b * L, -Hh / 2 - 3, 0, 34, 8, W - 26, COL.dark);
    } else {
      part(pose, q, 0, -Hh / 2 + 6, 0, L - 8, 12, W - 6, COL.dark);
      for (const b of [-0.35, 0.35]) part(pose, q, b * L, -Hh / 2 - 3, 0, 28, 8, W - 30, COL.dark);
      const g = car.load ? car.load.goods : null;
      const baseU = -Hh / 2 + 14;
      if (car.type === 'flat') {
        part(pose, q, 0, baseU, 0, L - 10, 4, W, COL.deck, 0, 1);
        for (const side of [-1, 1]) for (const k of [-0.36, 0, 0.36]) part(pose, q, k * L, baseU + 10, side * (W / 2 - 4), 6, 20, 6, COL.yellow);
        if (g === 'steel') { for (const k of [-0.24, 0.24]) cylAlong(pose, 'N', k * L, baseU + 26, 0, 24, W - 30, COL.steelCoil, 0, 1); }
        else if (g === 'hull_plate') { for (let k = 0; k < 3; k++) part(pose, q, 0, baseU + 6 + k * 7, 0, L - 24, 6, W - 16, COL.plate, 0, 1); }
        else if (g) { const c = colOf(g); for (const kx of [-0.27, 0, 0.27]) for (const kn of [-0.22, 0.22]) part(pose, q, kx * L, baseU + 10, kn * W, 32, 14, 30, c, 0, 1); }
      } else if (car.type === 'hopper') {
        part(pose, q, 0, 2, 0, L - 10, Hh - 16, W, COL.hopper, 0, 1);
        part(pose, q, 0, Hh / 2 - 5, 0, L - 22, 4, W - 16, g ? colOf(g) : COL.empty, 0, 0);
        part(pose, q, 0, -Hh / 2 + 8, 0, L * 0.5, 8, W * 0.5, COL.dark);
      } else if (car.type === 'tank') {
        cylAlong(pose, 'T', 0, 3, 0, 34, L - 18, COL.tank, 0, 1);
        cylAlong(pose, 'T', 0, 3, 0, 35, 16, g ? colOf(g) : COL.roof, 0, 1);
        part(pose, q, 0, 3 + 34, 0, 26, 6, 26, COL.dark);
      } else {
        if (g) {
          part(pose, q, 0, 4, 0, L - 14, Hh - 10, W - 8, colOf(g), 0, 1);
          part(pose, q, 0, Hh / 2 - 4, 0, L - 18, 2, W - 12, [0.9, 0.9, 0.9].map((v, i) => v * 0.4 + colOf(g)[i] * 0.6), 0, 1);
        } else for (const kx of [-1, 1]) for (const kn of [-1, 1]) part(pose, q, kx * (L / 2 - 10), baseU + 6, kn * (W / 2 - 8), 8, 12, 8, COL.yellow);
      }
      if (last) part(pose, q, -L / 2 - 2, -6, 0, 4, 8, 40, COL.tail, 0.9, 2);
    }
  }

  // ludzie na przystankach habitatu (peron estakady przed torem: h −42…+78, wierzch na v = szyna + 4) i na peronach dworca
  function drawHabitatCrowds() {
    const floor = net.habitat ? net.edges[net.habitat.edges.floor] : null;
    if (!floor) return;
    traffic.habitat.forEach((hs, i) => {
      const st = floor.stops[i];
      // skład na postoju: wsiadający znikają w miarę postępu, wysiadający pojawiają się
      let board = 0;
      let alight = 0;
      let p = 1;
      for (const tr of traffic.trains) {
        if (tr.dwell && tr.dwell.st === st) {
          board = tr.dwell.board;
          alight = tr.dwell.alight;
          p = Math.max(0, Math.min(1, (tr.dwell.t - 1.5) / Math.max(1, tr.dwell.dur - 3)));
        }
      }
      const waiting = hs.waiting + board * (1 - p);
      const leaving = state.leaving[i] + alight * p;
      const nWait = Math.min(140, Math.ceil(waiting / 5));
      const nLeave = Math.min(60, Math.ceil(leaving / 5));
      const half = (st.len / 2 - 40) / ringScale(K.vFloor);
      for (let k = 0; k < nWait + nLeave; k++) {
        const leave = k >= nWait;
        const r1 = hash(i * 97 + k * 1.37);
        const r2 = hash(i * 31 + k * 2.71 + 5);
        const s = st.s + (r1 * 2 - 1) * half;
        // czekający bliżej krawędzi peronu, wysiadający dalej (odchodzą ku osadom)
        const h = leave ? K.hFloor + 120 + r2 * 60 : K.hFloor + 66 + r2 * 60;
        const v = K.vFloor + 4 + 6;
        const [x, z] = yardPoint(s, v);
        worldBox(x, h, z, 5, 12, 5, -s / 43752 + 0, true, PEOPLE[Math.floor(hash(k * 7.7 + i) * PEOPLE.length)], 0, 0);
      }
    });
  }
  function drawDworzecCrowds() {
    const crew = traffic.crewStops;
    if (!crew.length) return;
    const road = net.road;
    crew.forEach((st, i) => {
      const q = st.stop;
      const side = q.side;
      const sw = ringScale(road + side * 700);
      const half = (q.len / 2 - 40) / sw;
      // wracający z kontraktów czekają przy krawędzi peronu (połowa puli na każdym peronie)
      const share = traffic.dworzec.returning / crew.length;
      let board = 0;
      let alight = 0;
      let p = 1;
      for (const tr of traffic.trains) if (tr.dwell && tr.dwell.st === st) { board = tr.dwell.board; alight = tr.dwell.alight; p = Math.max(0, Math.min(1, (tr.dwell.t - 1.5) / Math.max(1, tr.dwell.dur - 3))); }
      const nWait = Math.min(110, Math.ceil((share + board * (1 - p)) / 6));
      for (let k = 0; k < nWait; k++) {
        const s = q.s + (hash(i * 53 + k * 1.91) * 2 - 1) * half;
        const v = road + side * (K.sidingOff + 95 + hash(i * 11 + k * 3.3) * 120);
        const [x, z] = yardPoint(s, v);
        worldBox(x, -436 + 6, z, 6, 12, 6, -s / 43752, false, PEOPLE[Math.floor(hash(k * 3.1 + i) * PEOPLE.length)], 0, 0);
      }
      // wysiadający idą z wagonów do wind (przy licu rzędu)
      const nWalk = Math.min(70, Math.ceil((alight * (1 - Math.abs(p - 0.5) * 2) + alight * 0.15) / 8));
      for (let k = 0; k < nWalk; k++) {
        const r = hash(i * 7 + k * 5.13);
        const u = (p + r * 0.6) % 1;
        const vA = road + side * (K.sidingOff + 70);
        const vB = road + side * (RING_V.roadW / 2 - 90);
        const lift = (k & 1) ? 0.2 : 0.8;
        const s = q.s + ((lift - 0.5) * q.len * 0.6 + (r - 0.5) * 120) / sw;
        const [x, z] = yardPoint(s, vA + (vB - vA) * u);
        worldBox(x, -436 + 6, z, 6, 12, 6, -s / 43752, false, PEOPLE[Math.floor(hash(k * 9.3) * PEOPLE.length)], 0, 0);
      }
    });
  }
  // zapas wyrobu na peronach towarowych i palety w ruchu (winda ↔ wagon)
  function drawFreightPlatforms() {
    const road = net.road;
    for (const f of traffic.freightStops) {
      const side = f.side;
      const sw = ringScale(road + side * 700);
      const v = road + side * (RING_V.roadW / 2 - 150);
      const n = Math.min(8, Math.round(f.stock));
      const c = colOf(f.goods);
      for (let k = 0; k < n; k++) {
        const s = f.s + ((k - 3.5) * 58) / sw;
        const [x, z] = yardPoint(s, v);
        worldBox(x, -440 + 14, z, 46, 26, 40, -s / 43752, false, c, 0, 1);
      }
    }
    for (const tr of traffic.trains) {
      const dw = tr.dwell;
      if (!dw || dw.kind !== 'freight') continue;
      const f = traffic.freightOf(dw.st);
      const side = f.side;
      const sw = ringScale(road + side * 700);
      for (const m of dw.moves) {
        if (m.done || dw.t < m.t0) continue;
        const u = Math.min(1, (dw.t - m.t0) / POCIAG.wagonMove);
        const ci = tr.cars.indexOf(m.car);
        traffic.carPose(tr, ci, _pose);
        const eS = f.s + ((_pose.s - f.s) > 0 ? 0.3 : -0.3) * f.len / sw;
        const [ex, ez] = yardPoint(eS, road + side * (RING_V.roadW / 2 - 80));
        const a = m.dir > 0 ? [ex, -430, ez] : [_pose.x, _pose.h + 10, _pose.z];
        const b = m.dir > 0 ? [_pose.x, _pose.h + 10, _pose.z] : [ex, -430, ez];
        const e = u * u * (3 - 2 * u);
        const x = a[0] + (b[0] - a[0]) * e;
        const z = a[2] + (b[2] - a[2]) * e;
        const h = a[1] + (b[1] - a[1]) * e + 46 * Math.sin(Math.PI * e);
        worldBox(x, h, z, 52, 26, 44, Math.atan2(_pose.tz, _pose.tx), false, colOf(m.goods), 0, 1);
        // wózek-robot pod paletą
        worldBox(x, h - 18, z, 40, 8, 40, Math.atan2(_pose.tz, _pose.tx), false, COL.yellow, 0, 0);
      }
    }
  }
  // semafory przy zbiegach: światło obok toru w miejscu oczekiwania (czerwone, gdy węzeł zajmuje skład z innego toru)
  function drawSignals() {
    for (const nd of net.nodes) {
      if (!nd.merge) continue;
      const hid = traffic.lockHolder(nd.id);
      const holder = hid >= 0 ? traffic.trains[hid] : null;
      for (const id of nd.in) {
        const e = net.edges[id];
        const d = Math.max(0, e.len - nd.merge.foul[id]);
        edgeSample(e, d, _p);
        const from = holder ? holder.path.includes(id) || holder.edge === id : true;
        const free = !holder || from;
        const habitatEdge = e.kind === 'branch' || e.kind === 'floor';
        if (habitatEdge && !state.ringShown) continue;
        // bok toru: w płaszczyźnie gry, w stronę od drugiego toru
        edgeSample(e, Math.max(0, d - 20), _pose);
        const tx = _p.x - _pose.x;
        const tz = _p.z - _pose.z;
        const tl = Math.hypot(tx, tz) || 1;
        const off = 70;
        worldBox(_p.x - (tz / tl) * off, _p.h + 34, _p.z + (tx / tl) * off, 10, 10, 10, 0, false, free ? COL.green : COL.red, 1.6, 2);
      }
    }
  }

  function record() {
    rec.begin();
    if (!state.visible) return;
    set = 'bg';
    for (const tr of traffic.trains) {
      for (let ci = 0; ci < tr.cars.length; ci++) {
        traffic.carPose(tr, ci, _pose);
        const ek = net.edges[_pose.edge].kind;
        if (!state.ringShown && (ek === 'branch' || ek === 'floor')) continue;
        quatFromFrame(_pose, _q);
        drawCar(tr, ci, _pose, _q);
      }
    }
    if (state.ringShown) drawHabitatCrowds();
    drawDworzecCrowds();
    drawFreightPlatforms();
    drawSignals();
    if (state.warm) {
      // rozgrzewka: każda siatka tworzywa z co najmniej jedną instancją
      for (const s of ['bg', 'fg']) {
        set = s;
        const [x, z] = yardPoint(merged.sMin, 3000);
        worldBox(x, -2000, z, 1, 1, 1, 0, false, COL.dark);
        rec._put(`${s}_cyl`, x, -2000, z, 1, 1, 1, 1, 0, 0, 0, 1, COL.dark, 0, 0);
        rec._put(`${s}_cone`, x, -2000, z, 1, 1, 1, 1, 0, 0, 0, 1, COL.dark, 0, 0);
      }
      set = 'bg';
    }
  }

  // ---------------------------------------------------------------- API dla gospodarza
  let lastStation = traffic.habitat.map(() => 0);
  return {
    net, traffic, names, buildings: [mainB, habB].filter(Boolean), view,
    /** Pylony narysowane przez kolej (gospodarz nie rysuje ich w budowli pylonów; kolizje — zwykły obrys pylonu). */
    railPylons: net.habitat ? [net.habitat.down, net.habitat.up] : [],
    extraPylons: net.habitat ? net.habitat.extra.slice() : [],
    get active() { return state.visible; },
    step(dt, opts) {
      traffic.step(dt, opts);
      // wysiadający na przystankach habitatu odchodzą (pula maleje)
      traffic.habitat.forEach((h, i) => {
        const add = h.arrivedHome - lastStation[i];
        lastStation[i] = h.arrivedHome;
        state.leaving[i] = state.leaving[i] * Math.exp(-dt / 7) + Math.max(0, add);
      });
    },
    frame({ ringShown = true } = {}) {
      state.ringShown = ringShown;
      if (habB) habB.root.visible = ringShown;
      record();
      view.commit();
    },
    setLayers(bg, fg) { view.setLayers(bg, fg); },
    setVisible(v) { state.visible = !!v; },
    get visible() { return state.visible; },
    warm(on) { state.warm = !!on; },
    /** Czoło składu (układ wspólny x, z) — kamera za pociągiem. */
    headXZ(id) {
      const tr = traffic.trains[id];
      if (!tr) return null;
      traffic.trainPoint(tr, Math.min(tr.length / 2, 400), _p);
      return [_p.x, _p.z];
    },
    trainsOf(kind) { return traffic.trains.filter((t) => t.kind === kind).map((t) => t.id); },
    stats() {
      const st = traffic.stats();
      return {
        ...st, audit: traffic.audit(),
        habitat: net.habitat ? { down: net.habitat.down, up: net.habitat.up, extra: net.habitat.extra, stations: traffic.habitat.map((h) => ({ id: h.id, s: Math.round(h.s), waiting: Math.round(h.waiting), boarded: h.boardedTotal, home: h.arrivedHome })) } : null,
        edges: net.edges.length, sidings: net.sidings.length, dropped: net.dropped,
        trainsAt: traffic.trains.map((t) => ({ name: t.name, edge: net.edges[t.edge].name, d: Math.round(t.d), v: Math.round(t.v), dwell: t.dwell ? t.dwell.st.id : null })),
        instances: rec.total(), dropped2: rec.dropped
      };
    },
    hud() {
      const st = traffic.stats();
      return `<b>kolej</b> towarowe ${st.freight} · osobowe ${st.passenger} · w pylonach ${st.inPylon} · na podłodze ${st.onHabitat} · jedzie ${st.riding} os. · czeka w habitacie ${st.habitatWaiting} · odleciało promami ${st.shipped} · wróciło do domów ${st.home} · ładunki dowiezione ${st.cargo.delivered}`;
    }
  };
}
