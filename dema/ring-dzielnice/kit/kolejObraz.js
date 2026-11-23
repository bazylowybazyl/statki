// DZIELNICE RINGU — KOLEJ RINGU: BRYŁY STAŁE (dane PortRecorder, bez three; rysuje je gospodarz jak budowle).
//
// Dwie budowle:
//   • „Kolej — magistrala” (zawsze): szyny z podtorzem na kratownicy, bocznice na peronach, pętle nawrotne na
//     estakadach z halami zdawczymi (styk z resztą ringu), obejście stoczni pod płozami wózków (wysięgniki z pasa
//     dolnego kratownicy), łuki odgałęzień kolei habitatu po stronie drogi.
//   • „Kolej — habitat i pylony” (z ringiem z gry): dwa PYLONY KOLEJOWE (obrys zwykłego pylonu, ale dźwigar otwarty od
//     góry — z kamery gry widać, jak skład obraca się o 90° — i portal w boku stopy, którym wyjeżdża na podłogę), tor
//     na podłodze habitatu z podsypką i podkładami, bramy w stopach pylonów, przez które tor przechodzi, przystanki
//     habitatu (peron, wiata, tablica), wiadukt pylonu spoza złożenia.
// Układ wspólny złożenia (x, z), wysokość: tor ma h (z świata), budowle zestawu — wysokości K-7 (`k7ZToHeight`).
import { k7ZToHeight } from '../../../src/3d/haloRing/haloPortK7Layout.js';
import { PB_FX, PB_MAT, YARD_H, newScene, pbLabel, pbPlate, sceneOf } from './sceny.js';
import { PYLON, pylonOutline } from './pylonyRingu.js';
import { YARD_R0, ringScale, yardPoint } from './uklad.js';
import { KOLEJ, edgeSample, frameFrom, quatFromFrame } from './kolejSiec.js';

const M = PB_MAT;
const H = YARD_H;
const K = KOLEJ;
const R0 = YARD_R0;
const yK = (h) => k7ZToHeight(h);
const VR = K.vFloor;            // główka szyny estakady habitatu (v)
const V_FLOOR = PYLON.vFloor;   // podłoga habitatu (v)

const _q = [0, 0, 0, 1];
const _fr = {};
const _p0 = {};
const _p1 = {};

/** Prostopadłościan wzdłuż ramy toru `fr`: środek (x, h, z), długość wzdłuż T, wysokość wzdłuż U, szerokość wzdłuż N. */
function obox(f, fr, x, h, z, len, hgt, wid, mat) {
  quatFromFrame(fr, _q);
  f._push('box', x, h, z, 1, len, hgt, wid, mat, _q);
}

/** Rodzaj podłoża toru w próbce: kratownica / peron (podtorze), estakada (pomost), podłoga habitatu (podsypka), pylon, pod rzędem. */
function bedKind(e, net, s, v, h, beta) {
  if (e.kind === 'floor') return 'floor';
  if (e.kind === 'siding') return 'girder';
  const hab = net.habitat;
  if (hab && e.kind === 'branch') {
    const sp = Math.abs(s - hab.down) < 700 ? hab.down : hab.up;
    if (Math.abs(s - sp) < 700 && v < 80) return 'pylon';
    const extra = hab.extra.includes(sp);
    if (!extra && v < 1000) return 'girder';           // pod rzędem przy ringu (zakryte)
    return 'deck';
  }
  if (e.kind === 'hairpin') return 'deck';
  if (Math.abs(v - net.road) <= 200 && Math.abs(h - K.hTruss) < 12) return 'girder';
  return 'deck';
}

/** Szyny i podłoże wzdłuż krawędzi (kawałki: 150 j. na prostych, 26 j. na łukach, rampach i obrocie). */
function drawEdgeTrack(f, e, net, lamps) {
  const cuts = [0];
  let last = 0;
  for (let i = 1; i < e.n; i++) {
    const curvy = e.vlim[i] < 650 || Math.abs(e.beta[i] - e.beta[i - 1]) > 1e-4 || Math.abs(e.h[i] - e.h[i - 1]) > 0.4;
    if (e.cum[i] - last >= (curvy ? 26 : 150)) { cuts.push(e.cum[i]); last = e.cum[i]; }
  }
  if (e.len - last > 1) cuts.push(e.len);
  let lampAt = 140;
  let sleeper = 0;
  for (let k = 0; k + 1 < cuts.length; k++) {
    const d0 = cuts[k];
    const d1 = cuts[k + 1];
    edgeSample(e, d0, _p0);
    edgeSample(e, d1, _p1);
    const beta = (_p0.beta + _p1.beta) / 2;
    frameFrom(_p1.x - _p0.x, _p1.h - _p0.h, _p1.z - _p0.z, beta, _fr);
    const len = Math.hypot(_p1.x - _p0.x, _p1.h - _p0.h, _p1.z - _p0.z) + 0.8;
    const cx = (_p0.x + _p1.x) / 2;
    const ch = (_p0.h + _p1.h) / 2;
    const cz = (_p0.z + _p1.z) / 2;
    const at = (u, n) => [cx + _fr.ux * u + _fr.nx * n, ch + _fr.uh * u + _fr.nh * n, cz + _fr.uz * u + _fr.nz * n];
    const kind = bedKind(e, net, (_p0.s + _p1.s) / 2, (_p0.v + _p1.v) / 2, ch, beta);
    // szyny
    for (const side of [-1, 1]) { const [x, h, z] = at(-3.5, side * K.gauge / 2); obox(f, _fr, x, h, z, len, 7, 6, M.pale); }
    if (kind === 'floor') {
      // estakada habitatu: dźwigar pod szynami, burty, podpory do podłogi co ~300 j.
      { const [x, h, z] = at(-7 - 8, 0); obox(f, _fr, x, h, z, len, 16, 120, M.dark); }
      for (const side of [-1, 1]) { const [x, h, z] = at(-14, side * 64); obox(f, _fr, x, h, z, len, 28, 8, M.steel); }
      for (; sleeper < d1; sleeper += 300) {
        if (sleeper < d0) continue;
        edgeSample(e, sleeper, _p0);
        const down = VR - V_FLOOR - 30;           // od spodu dźwigara do podłogi
        const u = -30 - down / 2;
        obox(f, _fr, _p0.x + _fr.ux * u, _p0.h + _fr.uh * u, _p0.z + _fr.uz * u, 26, down, 54, M.steel);
        const ub = -(VR - V_FLOOR) + 6;
        obox(f, _fr, _p0.x + _fr.ux * ub, _p0.h + _fr.uh * ub, _p0.z + _fr.uz * ub, 60, 12, 110, M.dark);
      }
    } else if (kind === 'deck') {
      { const [x, h, z] = at(-7 - 7, 0); obox(f, _fr, x, h, z, len, 14, 96, M.dark); }
      { const [x, h, z] = at(-14 - 14, 0); obox(f, _fr, x, h, z, len, 16, 210, M.steel); }
      for (const side of [-1, 1]) { const [x, h, z] = at(-14 - 4, side * 112); obox(f, _fr, x, h, z, len, 30, 10, M.rail); }
      if (e.cum.length && (d0 + d1) / 2 >= lampAt) {
        lampAt += 320;
        f.fx(1.1, PB_FX.steady);
        for (const side of [-1, 1]) { const [x, h, z] = at(4, side * 112); obox(f, _fr, x, h, z, 10, 6, 10, side > 0 ? M.cyan : M.warm); }
        f.nofx();
      }
    } else {
      const [x, h, z] = at(-7 - 7, 0);
      obox(f, _fr, x, h, z, len, 14, 96, M.dark);
    }
  }
  void lamps;
}

/** Pylon kolejowy: obrys zwykłego pylonu, dźwigar otwarty od góry (dno, burty z kratownicą, żebra), portal w boku stopy. */
function railPylon(T, f, plates, labels, style, s, exit, role, extra) {
  const O = pylonOutline();
  const keel = H.keel;
  const top = H.deck;
  const sx = (x, v) => s + (x * R0) / (R0 + v);
  const P = (x, v) => yardPoint(sx(x, v), v);
  const hf = O.hf;
  const hw = O.hw;
  // stopa (pełna wieża przy podłodze) i korzeń (pełny, w licu rzędu) — jak w zwykłym pylonie
  pbPlate(plates, [P(-hf, O.v0), P(hf, O.v0), P(hf, O.footEnd), P(-hf, O.footEnd)], keel - 140, top - keel + 220, M.dark);
  pbPlate(plates, [P(-hf, O.rootStart), P(hf, O.rootStart), P(hf, O.v1), P(-hf, O.v1)], keel - 20, top - keel + 30, M.dark);
  // otwarta część: dno, burty, pasy górne i żebra — obrys: zwężenie stopy, dźwigar, zwężenie korzenia
  const yDeck0 = yK(-500);
  const yDeck1 = yK(-470);
  const yTop = yK(30);
  const outline = (side) => [[side * hf, O.footEnd], [side * hw, O.a], [side * hw, O.b], [side * hf, O.rootStart]];
  pbPlate(plates, [P(-hf, O.footEnd), P(hf, O.footEnd), P(hw, O.a), P(-hw, O.a)], yDeck0, yDeck1 - yDeck0, M.dark);
  pbPlate(plates, [P(-hw, O.a), P(hw, O.a), P(hw, O.b), P(-hw, O.b)], yDeck0, yDeck1 - yDeck0, M.dark);
  pbPlate(plates, [P(-hw, O.b), P(hw, O.b), P(hf, O.rootStart), P(-hf, O.rootStart)], yDeck0, yDeck1 - yDeck0, M.dark);
  for (const side of [-1, 1]) {
    const path = outline(side);
    for (let k = 0; k + 1 < path.length; k++) {
      const [xa, va] = path[k];
      const [xb, vb] = path[k + 1];
      // burta (niska ściana) i pas górny
      T.seg(sx(xa, va), va, sx(xb, vb), vb, (yDeck1 + yK(-260)) / 2, yK(-260) - yDeck1, 22, M.steel);
      T.seg(sx(xa, va), va, sx(xb, vb), vb, yTop, 26, 30, M.rail);
      // kratownica Warrena między burtą a pasem górnym
      const n = Math.max(2, Math.round(Math.hypot(xb - xa, vb - va) / 130));
      for (let i = 0; i < n; i++) {
        const u0 = i / n;
        const u1 = (i + 1) / n;
        const xa0 = xa + (xb - xa) * u0; const va0 = va + (vb - va) * u0;
        const xa1 = xa + (xb - xa) * u1; const va1 = va + (vb - va) * u1;
        const up = (i & 1) === 0;
        T.beam([sx(xa0, va0), va0, up ? yK(-262) : yTop], [sx(xa1, va1), va1, up ? yTop : yK(-262)], 14, M.rail);
        T.beam([sx(xa0, va0), va0, yK(-262)], [sx(xa0, va0), va0, yTop], 16, M.steel);
      }
    }
  }
  // żebra w poprzek (z góry cienkie — między nimi widać skład)
  for (let v = O.footEnd + 70; v < O.rootStart - 40; v += 150) {
    const half = v < O.a ? hw + ((hf - hw) * (O.a - v)) / (O.a - O.footEnd) : v > O.b ? hw + ((hf - hw) * (v - O.b)) / (O.rootStart - O.b) : hw;
    T.seg(sx(-half, v), v, sx(half, v), v, yTop, 12, 14, M.steel);
  }
  // światła biegnące wzdłuż osi dna (kierunek jazdy) i listwy na pasach górnych
  for (let k = 0; k < 7; k++) {
    const v = O.footEnd + 60 + ((O.rootStart - O.footEnd - 120) * k) / 6;
    T.lamp(s, v, yDeck1 + 4, 16, M.white, 1.2, PB_FX.chase, role === 'down' ? 1 - k / 7 : k / 7, 0.9);
  }
  f.fx(1.0, PB_FX.steady);
  for (const side of [-1, 1]) T.seg(sx(side * (hw - 20), O.a + 30), O.a + 30, sx(side * (hw - 20), O.b - 30), O.b - 30, yTop + 16, 6, 8, M.cyan);
  f.nofx();
  // portal w boku stopy: ciemny wylot toru na podłogę habitatu, rama ostrzegawcza, zielone światła
  const portalS = sx(exit * (hf + 6), VR + 40);
  const hMid = K.hFloor;
  T.box(portalS, VR + 40, yK(hMid), 14, 150, 110, M.black);
  T.box(portalS, VR + 104, yK(hMid), 18, 150, 14, M.yellow);
  for (const dh of [-80, 80]) T.box(portalS, VR + 40, yK(hMid + dh), 18, 14, 140, M.yellow);
  for (const dh of [-90, 90]) T.lamp(portalS, VR + 110, yK(hMid + dh), 14, M.green, 1.6, PB_FX.blink, dh > 0 ? 0 : 0.5, 0.6);
  // portal korzenia (wjazd od strony dzielnic): rama wokół toru
  const rootV = O.v1 + 4;
  T.box(s, rootV, yK(K.hRow + 30), 150, 120, 14, M.black);
  T.box(s, rootV + 6, yK(K.hRow + 100), 170, 14, 16, M.yellow);
  for (const dx of [-80, 80]) T.box(sx(dx, rootV), rootV + 6, yK(K.hRow + 30), 14, 140, 16, M.yellow);
  // stopa: pasy ostrzegawcze przy krawędzi wyjazdu, światła przeszkodowe, napis
  T.hazardRun(sx(-hf + 30, O.footEnd - 40), sx(hf - 30, O.footEnd - 40), O.footEnd - 40, top + 82, 22);
  for (const side of [-1, 1]) {
    T.lamp(sx(side * (hf - 30), O.footEnd - 50), O.footEnd - 50, top + 104, 22, M.red, 1.7, PB_FX.blink, 0.3 + 0.2 * side, 0.6);
    T.lamp(sx(side * (hf - 30), O.rootStart + 40), O.rootStart + 40, top + 34, 18, M.red, 1.5, PB_FX.blink, 0.55 + 0.2 * side, 0.6);
  }
  // płyta kotwy na podłodze habitatu (jak w zwykłym pylonie)
  T.box(s, PYLON.vFloor - 20, (keel + top) / 2, hf * 2.6, top - keel + 420, 60, M.steel);
  T.label(role === 'down' ? 'ZJAZD NA RING' : 'WJAZD Z RINGU', s, (O.v0 + O.footEnd) / 2, 860, 150, style.labels.gate, 'PYLON KOLEJOWY · KOLEJ HABITATU', top + 82);
  void extra;
  void labels;
}

/** Brama w stopie zwykłego pylonu, przez którą przechodzi tor habitatu (portale na obu bokach stopy). */
function footGate(T, s) {
  const hf = pylonOutline().hf;
  for (const side of [-1, 1]) {
    const ps = s + (side * (hf + 6) * R0) / (R0 + VR + 40);
    T.box(ps, VR + 40, yK(K.hFloor), 14, 140, 100, M.black);
    T.box(ps, VR + 100, yK(K.hFloor), 16, 140, 12, M.yellow);
    for (const dh of [-72, 72]) T.box(ps, VR + 40, yK(K.hFloor + dh), 16, 12, 130, M.yellow);
    T.lamp(ps, VR + 108, yK(K.hFloor + 80), 12, M.warm, 1.4, PB_FX.steady);
  }
}

/** Przystanek habitatu na podłodze: peron przed torem (ku kamerze), wiata na słupach, światła, tablica. */
function habitatStation(T, f, labels, style, st, name, sub) {
  const s = st.s;
  const half = st.len / 2;
  const sw = ringScale(VR);
  const a = s - half / sw;
  const b = s + half / sw;
  const hP0 = K.hFloor + 58;          // krawędź peronu przy torze (wagon do h −48)
  const hP1 = K.hFloor + 178;
  const hM = (hP0 + hP1) / 2;
  // peron na poziomie estakady (wierzch VR + 4), krawędź żółta
  T.run(a, b, VR - 9, yK(hM), hP1 - hP0, 26, M.steel, 240, 1.0);
  T.run(a, b, VR + 5, yK(hP0 + 6), 12, 4, M.yellow, 240, 1.0);
  // wiata: słupy i dach (nad ludźmi w v, nie przed nimi — kamera patrzy wzdłuż −h)
  for (let k = 0; k <= 5; k++) {
    const ps = a + ((b - a) * k) / 5;
    T.box(ps, VR + 67, yK(hP1 - 14), 10, 10, 126, M.rail);
  }
  T.run(a - 20 / sw, b + 20 / sw, VR + 136, yK(hM), hP1 - hP0 + 30, 12, M.steel, 240, 1.0);
  f.fx(1.25, PB_FX.steady);
  T.run(a, b, VR + 126, yK(hM), 16, 6, M.warm, 240, 1.0);
  f.nofx();
  for (let k = 0; k < 6; k++) T.lamp(a + ((b - a) * (k + 0.5)) / 6, VR + 6, yK(hP0 + 10), 10, M.cyan, 1.1, PB_FX.chase, k / 6, 0.8);
  // windy i schody z podłogi habitatu na peron (oba końce), podpory peronu
  for (const end of [a + 30 / sw, b - 30 / sw]) {
    T.box(end, (V_FLOOR + VR - 22) / 2, yK(hP1 - 30), 56, 50, VR - 22 - V_FLOOR, M.glass);
    T.box(end, (V_FLOOR + VR - 22) / 2, yK(hP1 - 2), 60, 6, VR - 22 - V_FLOOR, M.yellow);
    T.lamp(end, VR - 30, yK(hP1 + 2), 12, M.green, 1.2, PB_FX.blink, end > s ? 0.5 : 0, 0.7);
  }
  for (let k = 1; k < 4; k++) T.box(a + ((b - a) * k) / 4, (V_FLOOR + VR - 22) / 2, yK(hM), 24, 40, VR - 22 - V_FLOOR, M.dark);
  // tablica nad wiatą (z góry czytelna)
  T.box(s, VR + 200, yK(hM), 380, 40, 80, M.dark);
  T.label(name, s, VR + 200, 360, 64, style.labels.terminal, sub, yK(hM) + 22);
  void labels;
}

/** Hala zdawcza na pętli nawrotnej: dach nad półokręgiem, ściany z bramami, napis. */
function shed(T, f, labels, style, e, road, title) {
  const { s0, s1 } = e.shed;
  const v0 = road - K.hairpinR - 160;
  const v1 = road + K.hairpinR + 160;
  const yb = yK(K.hTruss - 70);
  const yr = yK(-250);
  T.sec(s0, s1, v0, v1, yr, 16, M.steel);
  // ściany: pełna od strony końca kratownicy i wzdłuż boków; od strony torów — bramy na oba tory pętli
  const east = e.name.includes('wsch');
  const far = east ? s1 : s0;
  const near = east ? s0 : s1;
  const wy = (yb + yr) / 2;
  T.seg(far, v0, far, v1, wy, yr - yb, 24, M.dark);
  for (const v of [v0, v1]) T.seg(s0, v, s1, v, wy, yr - yb, 24, M.dark);
  const g1 = road - K.hairpinR;
  const g2 = road + K.hairpinR;
  for (const [a, b] of [[v0, g1 - 95], [g1 + 95, g2 - 95], [g2 + 95, v1]]) if (b - a > 5) T.seg(near, a, near, b, wy, yr - yb, 24, M.dark);
  for (const g of [g1, g2]) for (const dv of [-95, 95]) T.lamp(near, g + dv, yr - 20, 16, M.green, 1.5, PB_FX.steady);
  f.fx(1.0, PB_FX.steady);
  for (const v of [v0 + 60, v1 - 60]) T.run(Math.min(s0, s1) + 60, Math.max(s0, s1) - 60, v, yr + 18, 4, 10, M.warm, 300, 1.0);
  f.nofx();
  T.hazardRun(Math.min(s0, s1) + 40, Math.max(s0, s1) - 40, road - 420, yr + 18, 30);
  T.label('HALA ZDAWCZA', (s0 + s1) / 2, road + 260, 760, 150, style.labels.logistics, title, yr + 20);
  void labels;
}

/** Wysięgniki obejścia stoczni: z pasa dolnego kratownicy do torów odsuniętych pod płozami wózków. */
function bypassArms(T, net) {
  if (!net.bypassCore) return;
  const [a, b] = net.bypassCore;
  for (let s = a; s <= b; s += 460) {
    for (const side of [-1, 1]) {
      const v1 = net.road + side * K.bypassOff;
      T.beam([s, net.road + side * 110, H.spineBottom], [s, v1, yK(K.hLow - 40)], 16, M.dark);
      T.beam([s, net.road + side * 190, H.spineTop], [s, v1, yK(K.hLow - 40)], 12, M.rail);
    }
  }
}

/**
 * Budowla „Kolej — magistrala”: szyny na kratownicy, bocznice, pętle z halami zdawczymi, obejście stoczni, łuki
 * odgałęzień po stronie drogi.
 */
export function buildRailMainScene(net, style) {
  const { f, plates, labels, lamps, T } = newScene();
  for (const e of net.edges) {
    if (e.kind === 'floor') continue;
    if (e.kind === 'branch') continue;          // gałęzie kolei habitatu — w budowli habitatu (z pylonami)
    drawEdgeTrack(f, e, net, lamps);
  }
  for (const e of net.edges) if (e.kind === 'hairpin') shed(T, f, labels, style, e, net.road, e.name.includes('wsch') ? 'WSCHÓD · RESZTA RINGU' : 'ZACHÓD · RESZTA RINGU');
  bypassArms(T, net);
  return sceneOf(f, plates, labels, lamps);
}

/**
 * Budowla „Kolej — habitat i pylony”: pylony kolejowe, gałęzie (łuki, pod rzędem, w pylonie), tor na podłodze,
 * bramy w stopach pylonów, przystanki habitatu. `pylons` — wszystkie pylony złożenia (s), `names` — opis przystanków.
 */
export function buildRailHabitatScene(net, style, { pylons = [], names = [] } = {}) {
  const { f, plates, labels, lamps, T } = newScene();
  const hab = net.habitat;
  if (!hab) return sceneOf(f, plates, labels, lamps);
  for (const id of [hab.edges.down, hab.edges.floor, hab.edges.up]) drawEdgeTrack(f, net.edges[id], net, lamps);
  railPylon(T, f, plates, labels, style, hab.down, +1, 'down', hab.extra.includes(hab.down));
  railPylon(T, f, plates, labels, style, hab.up, -1, 'up', hab.extra.includes(hab.up));
  for (const s of pylons) if (s > hab.down + 100 && s < hab.up - 100) footGate(T, s);
  const floor = net.edges[hab.edges.floor];
  floor.stops.forEach((st, i) => habitatStation(T, f, labels, style, st, names[i]?.name || `PRZYSTANEK H${i + 1}`, names[i]?.sub || 'KOLEJ HABITATU'));
  // wiadukt pylonu spoza złożenia: przęsło kratowe od korzenia do łuku na magistralę (burty z krzyżulcami)
  for (const sp of hab.extra) {
    const e = net.edges[sp === hab.up ? hab.edges.up : hab.edges.down];
    for (let d = 0; d < e.len; d += 150) {
      edgeSample(e, d, _p0);
      if (_p0.v < 120 || Math.abs(_p0.s - sp) > 40) continue;
      for (const side of [-1, 1]) {
        const ps = _p0.s + (side * 118 * R0) / (R0 + _p0.v);
        T.beam([ps, _p0.v, yK(_p0.h - 30)], [ps, _p0.v + 150, yK(_p0.h + 70)], 12, M.rail);
        T.box(ps, _p0.v + 75, yK(_p0.h + 74), 12, 10, 150, M.steel);
      }
    }
  }
  pushLampSafe(lamps, hab.down, -900, 80, 2);
  pushLampSafe(lamps, hab.up, -900, 80, 2);
  return sceneOf(f, plates, labels, lamps);
}

function pushLampSafe(lamps, s, v, y, kind) {
  if (lamps.length >= 8) return;
  const [x, z] = yardPoint(s, v);
  lamps.push([x, y, z, kind]);
}

/** Obrys przystanku habitatu (kolizje Atlasa): od podłogi do tablicy nad wiatą, na długości peronu. */
export function habitatStationOutline(st) {
  const sw = ringScale(VR);
  const half = (st.len / 2 + 30) / sw;
  return [yardPoint(st.s - half, V_FLOOR), yardPoint(st.s + half, V_FLOOR), yardPoint(st.s + half, VR + 245), yardPoint(st.s - half, VR + 245)];
}
void PYLON;
