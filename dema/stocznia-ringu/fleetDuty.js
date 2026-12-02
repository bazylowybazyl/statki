// Suchy dok floty — RZĄD DYŻURNY (fregaty i niszczyciele) w belce przy drodze i ich WYLOT przy alarmie przez wjazd K-7.
// Decyzje użytkownika (2026-11-23): „musisz przebudować parking, żeby pomieścić fregaty … obecnie są zaparkowane
// z tyłu na ścianie, źle to wygląda i jest ich za mało”; wariant „1” — dyżurne startują od razu na sygnał alarmu,
// drogą ringu do wjazdu K-7 i jego pasem wyjazdu w przestrzeń.
// Czysty moduł (bez three i DOM): geometria wnęk (`buildDutyRow` — woła ją layout.js), plan wylotu (`planDutyLaunch`
// — woła go przebieg doku `createFleetDock` w fleetRacks.js) i sprawdzenie (`verifyDutyLaunch` — test i podgląd).
//
// WNĘKI: wycięte od strony DROGI (lico v = layout.v.outer0) w pasie belki przy drodze i w czołach ścian bocznych
// (v 3 600…4 300), oś wnęki SKOŚNIE do lica (`angle`), dziób okrętu ku wjazdowi K-7 (ku −s) i ku drodze — na alarm
// okręt wysuwa się prosto na drogę, przy zwykłym parkowaniu wchodzi tyłem. Od strony hali belka gładka. Bryły:
// pasy między równoległymi bokami wnęk (zęby), bloki za ścianami tylnymi wnęk i końce pasa — wszystkie wypukłe.
// WYLOT: kolejno od najbliższych wjazdu; lewa część rzędu (między wjazdem a wylotem doku) idzie szeregiem bliższym
// rzędu zewnętrznego, prawa — dalszym; skręt w pas wyjazdu K-7 (dwa tory obok siebie), za progiem odbicie od
// pancerników lewej jodełki i prosto w przestrzeń. Czasy startów liczy kolejka z góry (każdy okręt rusza
// w najwcześniejszej chwili, w której przez cały lot nie spotka żadnego zaplanowanego wcześniej — z zapasem).
//
// AGENT: cykl importów (layout.js ↔ fleetRacks.js ↔ fleetDuty.js) — wartości z layout.js i fleetRacks.js czytaj
// dopiero W FUNKCJACH, nigdy na poziomie modułu (funkcje-deklaracje są gotowe od razu, stałe — nie).
import { YARD_R0, YARD_RING, yardPoint, yardToArc } from './layout.js';
import { FLEET_CLASSES, pointRectDist, rectCorners, rectPolyOverlap } from './fleetRacks.js';
import { createTrackLeg, rectsOverlap, wrapPi } from './yardSleds.js';

const DEG = Math.PI / 180;
const HALF_PI = Math.PI / 2;

export const FLEET_DUTY = Object.freeze({
  // --- wnęki
  angle: 60 * DEG,      // oś wnęki od lica drogi (60° — 24–26 miejsc; przy 45° mieści się 18, przy 90° — wnęki proste)
  sideGap: 32,          // luz burty w wnęce (pole stanowiska + 30 j. poza bryłami)
  tooth: 42,            // ząb między wnękami — grubość prostopadła do osi
  noseIn: 40,           // najbliższy drodze narożnik kadłuba tyle w głąb od lica
  stern: 40,            // rufa od ściany tylnej wnęki
  rearWall: 110,        // najgłębszy narożnik wnęki co najmniej tyle przed licem belki od strony hali
  endWall: 80,          // wnęka od czoła pasa (wylot doku, sąsiedni blok)
  keepPad: 40,          // wnęka od słupów nadproży (wjazd K-7, wylot doku)
  // od lewej do prawej: fregaty bliżej wjazdu, niszczyciele przy wylocie doku (po obu stronach)
  rowL: Object.freeze(['frigate', 'frigate', 'frigate', 'frigate', 'frigate', 'frigate', 'frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'destroyer', 'destroyer']),
  rowP: Object.freeze(['destroyer', 'destroyer', 'destroyer', 'destroyer', 'frigate', 'frigate', 'frigate', 'frigate', 'frigate', 'frigate', 'frigate', 'frigate', 'frigate']),
  // --- wylot
  rankOff: 300,         // szeregi na drodze: oś drogi ± tyle (+ — bliższy rzędu zewnętrznego: lewa część rzędu)
  trackOff: 300,        // tory w pasie wyjazdu K-7: oś pasa ± tyle na licu drogi [j.]
  turnRank: 950,        // promień skrętu z wnęki w szereg
  turnGate: 1000,       // promień skrętu w pas wyjazdu (tor wewnętrzny; zewnętrzny o 2 · rankOff więcej)
  veerV: 7300,          // za progiem: odbicie ku −s (z dala od pancerników lewej jodełki, które lecą pod 45° ku −s)
  veer: 20 * DEG,       //   o tyle
  veerR: 3200,          //   promieniem
  pitV: 200,            // wyjazd z wnęki: najwyżej [j./s], póki rufa nie minie lica
  pitA: 0.8,            //   przyspieszenie: część ciągu
  rankV: 560,           // szereg na drodze i skręt w pas: najwyżej [j./s] (wszyscy w szeregu tak samo)
  lat: 1.5,             // przyspieszenie boczne w zakręcie: tyle × ciąg (dysze manewrowe i ciąg główny)
  brake: 0.6,           // hamowanie przed zakrętem: tyle × ciąg
  idle: 0.12,           // ciąg jałowy w ruchu (płomień bez długiej strugi)
  react: 0.4,           // pierwszy okręt rusza tyle po sygnale [s]
  step: 0.1,            // kolejka: krok czasu startu i próbkowania [s]
  pad: 70,              // kolejka: zapas między kadłubami (po pół z każdej strony) — sprawdzenie używa 30
  plume: 0.7,           // płomień za rufą: długość = plume × długość kadłuba (jak w wyrzucie stelaży)
  fadeFrom: 7500,       // zanik: od tylu j. za licem zewnętrznym pasa pola siłowego w plecach doku …
  fadeTo: 9000,         //   … do tylu (jak okręty stelaży)
  sample: 18            // gęstość łamanej toru [j.]
});

// ---------------------------------------------------------------------------
// Geometria płaska (układ lokalny kompleksu: x, z)

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];

/** Przecięcie prostej (p, u) z okręgiem (środek o, promień r): parametr t najbliższy t0. */
function lineCircleT(p, u, o, r, t0 = 0) {
  const q = sub(p, o);
  const b = dot(q, u);
  const c = dot(q, q) - r * r;
  const disc = b * b - c;
  if (disc < 0) return NaN;
  const s = Math.sqrt(disc);
  const t1 = -b - s;
  const t2 = -b + s;
  return Math.abs(t1 - t0) < Math.abs(t2 - t0) ? t1 : t2;
}
/** Przecięcie dwóch prostych (p, u) i (q, w): punkt. */
function lineLine(p, u, q, w) {
  const den = cross(u, w);
  const t = cross(sub(q, p), w) / den;
  return [p[0] + u[0] * t, p[1] + u[1] * t];
}
/** Odległość punktu od odcinka. */
function segDist(p, a, b) {
  const ab = sub(b, a);
  const L2 = dot(ab, ab) || 1;
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / L2));
  return Math.hypot(p[0] - a[0] - ab[0] * t, p[1] - a[1] - ab[1] * t);
}
/** Odległość dwóch rozłącznych wielokątów wypukłych (0 — stykają się albo nachodzą). */
export function polyDist(A, B) {
  if (polysOverlap(A, B)) return 0;
  let d = Infinity;
  for (const p of A) for (let i = 0; i < B.length; i++) d = Math.min(d, segDist(p, B[i], B[(i + 1) % B.length]));
  for (const p of B) for (let i = 0; i < A.length; i++) d = Math.min(d, segDist(p, A[i], A[(i + 1) % A.length]));
  return d;
}
/** Wielokąty wypukłe nachodzą na siebie (osie rozdzielające). */
export function polysOverlap(A, B) {
  for (const P of [A, B]) {
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      const b = P[(i + 1) % P.length];
      const ax = -(b[1] - a[1]);
      const ay = b[0] - a[0];
      let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity;
      for (const [x, y] of A) { const d = x * ax + y * ay; if (d < a0) a0 = d; if (d > a1) a1 = d; }
      for (const [x, y] of B) { const d = x * ax + y * ay; if (d < b0) b0 = d; if (d > b1) b1 = d; }
      if (a1 < b0 || b1 < a0) return false;
    }
  }
  return true;
}
/** Pole wielokąta ze znakiem (obieg). */
function areaOf(P) {
  let a = 0;
  for (let i = 0; i < P.length; i++) a += cross(P[i], P[(i + 1) % P.length]);
  return a / 2;
}

// ---------------------------------------------------------------------------
// Wnęki rzędu dyżurnego

/**
 * Rząd dyżurny w pasie s ∈ [a, b] (lico drogi `vF`, lico od strony hali `vB`): wnęki skośne od lewej do prawej
 * (`row` — klasy okrętów), dziób ku −s i ku drodze. `keepOut` — wielokąty (x, z), których wnęki nie mogą dotknąć
 * (słupy nadproży). Zwraca { slots, pieces, ok, problems } — `pieces`: bryły wypukłe pasa (zęby, bloki za wnękami,
 * końce), `slots`: wnęki ze stanowiskami.
 */
export function buildDutyRow({ a, b, vF, vB, row, side, keepOut = [], cfg = FLEET_DUTY, idPrefix = 'B-D' }) {
  const R0 = YARD_R0;
  const O = [0, -R0];
  const RF = R0 + vF;
  const RB = R0 + vB;
  const sa = Math.sin(cfg.angle);
  const ca = Math.cos(cfg.angle);
  const problems = [];
  const P = (s, v) => yardPoint(s, v, [0, 0]);
  // kierunki w punkcie lica s: t — styczna (+s), n — na zewnątrz (+v); oś wnęki w głąb d = cos·t + sin·n,
  // prostopadła p = sin·t − cos·n (ku +s i ku drodze); dziób okrętu = −d
  const frameAt = (s) => {
    const ph = s / R0;
    const t = [Math.cos(ph), -Math.sin(ph)];
    const n = [Math.sin(ph), Math.cos(ph)];
    const d = [ca * t[0] + sa * n[0], ca * t[1] + sa * n[1]];
    const p = [sa * t[0] - ca * n[0], sa * t[1] - ca * n[1]];
    return { t, n, d, p };
  };
  /** Wnęka dla okrętu klasy C z osią przecinającą lico w s. */
  const makeSlot = (C, s) => {
    const { d, p } = frameAt(s);
    const F = P(s, vF);
    const W = C.beam + 2 * cfg.sideGap;
    const lam = (cfg.noseIn + (C.len / 2) * sa + (C.beam / 2) * ca) / sa;
    const C0 = [F[0] + d[0] * lam, F[1] + d[1] * lam];
    const back = lam + C.len / 2 + cfg.stern;
    const Lp = [F[0] - p[0] * W / 2, F[1] - p[1] * W / 2];
    const Rp = [F[0] + p[0] * W / 2, F[1] + p[1] * W / 2];
    const Bp = [F[0] + d[0] * back, F[1] + d[1] * back];
    const LF = [Lp[0] + d[0] * lineCircleT(Lp, d, O, RF, 0), Lp[1] + d[1] * lineCircleT(Lp, d, O, RF, 0)];
    const RFp = [Rp[0] + d[0] * lineCircleT(Rp, d, O, RF, 0), Rp[1] + d[1] * lineCircleT(Rp, d, O, RF, 0)];
    const LB = lineLine(Lp, d, Bp, p);
    const RBp = lineLine(Rp, d, Bp, p);
    const LBk = [Lp[0] + d[0] * lineCircleT(Lp, d, O, RB, back), Lp[1] + d[1] * lineCircleT(Lp, d, O, RB, back)];
    const RBk = [Rp[0] + d[0] * lineCircleT(Rp, d, O, RB, back), Rp[1] + d[1] * lineCircleT(Rp, d, O, RB, back)];
    const heading = Math.atan2(-d[1], -d[0]);
    return { C, s, d, p, W, lam, back, center: C0, heading, Lp, Rp, LF, RF: RFp, LB, RB: RBp, LBk, RBk, poly: [LF, RFp, RBp, LB] };
  };
  const arcAt = (q) => yardToArc(q[0], q[1], {});
  // lewa granica (czoło pasa w s = a albo poprzednia wnęka), prawa — czoło w s = b
  const endA = [P(a, vF), P(a, vB)];
  const endB = [P(b, vF), P(b, vB)];
  const fits = (sl, prev) => {
    // głębokość: najgłębszy narożnik (LB) przed licem od strony hali
    if (arcAt(sl.LB).v > vB - cfg.rearWall || arcAt(sl.RB).v > vB - cfg.rearWall) return 'deep';
    if (prev) {
      if (polyDist(prev.poly, sl.poly) < cfg.tooth - 0.5) return 'tooth';
    } else if (segDist(sl.LF, endA[0], endA[1]) < cfg.endWall || arcAt(sl.LF).s < a) return 'endA';
    for (const k of keepOut) if (polyDist(k, sl.poly) < cfg.keepPad) return 'keep';
    return null;
  };
  const slots = [];
  let s = a;
  for (const cls of row) {
    const C = FLEET_CLASSES[cls];
    let sl = null;
    for (let it = 0; it < 4000; it++, s += 2) {
      const cand = makeSlot(C, s);
      if (!fits(cand, slots[slots.length - 1])) { sl = cand; break; }
    }
    if (!sl) { problems.push(`rząd dyżurny ${side}: brak miejsca na ${cls}`); break; }
    slots.push(sl);
  }
  // prawa granica: wnęka (z murem) przed czołem s = b
  const last = slots[slots.length - 1];
  const rightOf = (q) => arcAt(q).s;
  if (last) {
    const lim = b - cfg.endWall / ((R0 + vF) / R0);
    for (const q of last.poly) if (rightOf(q) > lim + 1e-6) { problems.push(`rząd dyżurny ${side}: ostatnia wnęka wychodzi za czoło pasa (s ${Math.round(rightOf(q))} > ${Math.round(lim)})`); break; }
  }
  // bryły: koniec lewy | (wnęka: blok za ścianą tylną) | ząb | … | koniec prawy
  const pieces = [];
  const piece = (kind, pts, extra = {}) => {
    const poly = areaOf(pts) < 0 ? pts.slice().reverse() : pts;
    pieces.push({ kind, poly, ...extra });
  };
  const clipB = (A, Bp) => {
    // prosta czoła s = b (promień) — punkt przecięcia z odcinkiem A → Bp
    const u = sub(Bp, A);
    return lineLine(A, u, endB[0], sub(endB[1], endB[0]));
  };
  if (slots.length) {
    const f = slots[0];
    piece('end', [endA[0], f.LF, f.LBk, endA[1]], { face: [endA[0], f.LF], rear: [f.LBk, endA[1]] });
    slots.forEach((sl, i) => {
      // blok za ścianą tylną wnęki (do lica od strony hali, przycięty czołem s = b)
      if (rightOf(sl.RBk) <= b) piece('back', [sl.LB, sl.RB, sl.RBk, sl.LBk], { slot: i, rear: [sl.RBk, sl.LBk] });
      else {
        const cut = clipB(sl.RB, sl.RBk);
        piece('back', [sl.LB, sl.RB, cut, endB[1], sl.LBk], { slot: i, rear: [endB[1], sl.LBk] });
      }
      const nx = slots[i + 1];
      if (nx) piece('tooth', [sl.RF, nx.LF, nx.LBk, sl.RBk], { face: [sl.RF, nx.LF], rear: [nx.LBk, sl.RBk], walls: [[sl.RF, sl.RB], [nx.LF, nx.LB]] });
    });
    const l = slots[slots.length - 1];
    if (rightOf(l.RBk) <= b) piece('end', [l.RF, endB[0], endB[1], l.RBk], { face: [l.RF, endB[0]], rear: [endB[1], l.RBk] });
    else piece('end', [l.RF, endB[0], clipB(l.RF, l.RBk)], { face: [l.RF, endB[0]] });
  }
  // stanowiska
  const out = slots.map((sl, i) => {
    const q = arcAt(sl.center);
    return {
      index: i, side, cls: sl.C.id, C: sl.C, hullId: sl.C.hullId, len: sl.C.len, beam: sl.C.beam, W: sl.W,
      x: sl.center[0], z: sl.center[1], s: q.s, v: q.v, heading: sl.heading, d: sl.d, p: sl.p, poly: sl.poly,
      face: [sl.LF, sl.RF], back: [sl.LB, sl.RB], sFace: sl.s, idPrefix
    };
  });
  return { slots: out, pieces, problems };
}

// ---------------------------------------------------------------------------
// Wylot przy alarmie: tor z łuków i prostych, profil prędkości, kolejka startów

/** Łamana łuku okręgu (środek c, promień r) od kąta a0 o kąt da, krok ≤ `step` j. (bez punktu początkowego). */
function arcPts(c, r, a0, da, step) {
  const n = Math.max(2, Math.ceil((Math.abs(da) * r) / step));
  const out = [];
  for (let i = 1; i <= n; i++) {
    const a = a0 + (da * i) / n;
    out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
  }
  return out;
}

/**
 * Tor okrętu dyżurnego (układ lokalny kompleksu): wyjazd prosto z wnęki → łuk w szereg (styczny do okręgu v = vRank)
 * → szereg wzdłuż drogi → łuk w tor pasa wyjazdu (promień przez sTrack) → prosto przez wjazd → odbicie ku −s → prosto
 * w przestrzeń. Łuki skręcają w jedną stronę (kurs maleje), odbicie — w drugą. Zwraca { pts, marks } (marks: długość
 * toru na końcu wyjazdu z wnęki, na początku i końcu skrętu w pas) albo null, gdy szereg byłby ujemny.
 */
export function dutyPath(berth, { vRank, sTrack, rTurn, rGate, cfg = FLEET_DUTY }) {
  const R0 = YARD_R0;
  const O = [0, -R0];
  const Rr = R0 + vRank;
  const step = cfg.sample;
  const H = berth.heading;
  const u = [Math.cos(H), Math.sin(H)];
  const nC = [Math.sin(H), -Math.cos(H)];          // środek skrętu (kurs maleje) po tej stronie
  const P0 = [berth.x, berth.z];
  // 1) styczny łuk z prostej wyjazdu do okręgu szeregu (zewnętrznie styczny: środek dalej od środka ringu)
  const Q = [P0[0] + rTurn * nC[0] - O[0], P0[1] + rTurn * nC[1] - O[1]];
  const qb = dot(Q, u);
  const disc = qb * qb - dot(Q, Q) + (Rr + rTurn) * (Rr + rTurn);
  if (disc < 0) return null;
  const t1 = -qb - Math.sqrt(disc);
  const T1 = [P0[0] + u[0] * t1, P0[1] + u[1] * t1];
  const c1 = [T1[0] + rTurn * nC[0], T1[1] + rTurn * nC[1]];
  const k1 = Rr / (Rr + rTurn);
  const T2 = [O[0] + (c1[0] - O[0]) * k1, O[1] + (c1[1] - O[1]) * k1];
  // 2) łuk z szeregu w tor pasa: środek w odległości rGate od promienia sTrack (po stronie +s), zewnętrznie styczny
  const phT = sTrack / R0;
  const e = [Math.sin(phT), Math.cos(phT)];
  const nt = [Math.cos(phT), -Math.sin(phT)];
  const lam = Math.sqrt((Rr + rGate) * (Rr + rGate) - rGate * rGate);
  const cg = [O[0] + e[0] * lam + nt[0] * rGate, O[1] + e[1] * lam + nt[1] * rGate];
  const kg = Rr / (Rr + rGate);
  const G1 = [O[0] + (cg[0] - O[0]) * kg, O[1] + (cg[1] - O[1]) * kg];
  const G2 = [O[0] + e[0] * lam, O[1] + e[1] * lam];
  const phiOf = (q) => Math.atan2(q[0] - O[0], q[1] - O[1]);
  const phR0 = phiOf(T2);
  const phR1 = phiOf(G1);
  if (phR0 < phR1) return null;                      // ujemny odcinek szeregu
  // łamana
  const pts = [P0];
  const marks = {};
  const lineTo = (q) => {
    const p = pts[pts.length - 1];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.max(1, Math.ceil(L / step));
    for (let i = 1; i <= n; i++) pts.push([p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]);
  };
  lineTo(T1);
  const a1 = Math.atan2(T1[1] - c1[1], T1[0] - c1[0]);
  const b1 = Math.atan2(T2[1] - c1[1], T2[0] - c1[0]);
  pts.push(...arcPts(c1, rTurn, a1, wrapPi(b1 - a1), step));
  // szereg: okrąg v = vRank od T2 do G1 (kurs ku −s)
  {
    const n = Math.max(1, Math.ceil(((phR0 - phR1) * Rr) / step));
    for (let i = 1; i <= n; i++) {
      const ph = phR0 + ((phR1 - phR0) * i) / n;
      pts.push([O[0] + Rr * Math.sin(ph), O[1] + Rr * Math.cos(ph)]);
    }
  }
  marks.gate0 = pts.length - 1;
  const a2 = Math.atan2(G1[1] - cg[1], G1[0] - cg[0]);
  const b2 = Math.atan2(G2[1] - cg[1], G2[0] - cg[0]);
  pts.push(...arcPts(cg, rGate, a2, wrapPi(b2 - a2), step));
  marks.gate1 = pts.length - 1;
  // 3) prosto wzdłuż promienia toru do odbicia, łuk odbicia (kurs rośnie), prosto w przestrzeń
  const V1 = [O[0] + e[0] * (R0 + cfg.veerV), O[1] + e[1] * (R0 + cfg.veerV)];
  lineTo(V1);
  const hT = Math.atan2(e[1], e[0]);
  const cv = [V1[0] - nt[0] * cfg.veerR, V1[1] - nt[1] * cfg.veerR];
  const av = Math.atan2(V1[1] - cv[1], V1[0] - cv[0]);
  pts.push(...arcPts(cv, cfg.veerR, av, cfg.veer, step));
  const hEnd = hT + cfg.veer;
  const E = pts[pts.length - 1];
  const far = 16000;
  lineTo([E[0] + Math.cos(hEnd) * far, E[1] + Math.sin(hEnd) * far]);
  return { pts, marks, T1, T2, G1, G2 };
}

/**
 * Profil prędkości po torze (próbki łamanej): w wnęce wolno (`pitV`, część ciągu), na drodze i w skręcie w pas
 * najwyżej `rankV`, w łukach przyspieszenie boczne ≤ lat × ciąg, za skrętem w pas pełny ciąg do `vcap` klasy;
 * hamowanie przed zakrętem ≤ brake × ciąg. Zwraca tablice próbek: droga, czas, prędkość, kurs, ciąg (0…1).
 */
export function dutyProfile(path, C, dClear, cfg = FLEET_DUTY) {
  const pts = path.pts;
  const n = pts.length;
  const d = new Float64Array(n);
  for (let i = 1; i < n; i++) d[i] = d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  // kurs i krzywizna z sąsiednich próbek
  const hs = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    hs[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  hs[0] = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]);
  const cap = new Float64Array(n);
  const acc = new Float64Array(n);
  const gate1 = d[path.marks.gate1];
  for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, i - 2);
    const i1 = Math.min(n - 1, i + 2);
    const ds = d[i1] - d[i0];
    const kap = ds > 0 ? Math.abs(wrapPi(hs[i1] - hs[i0])) / ds : 0;
    let v = d[i] < gate1 ? cfg.rankV : C.vcap;
    if (kap > 1e-7) v = Math.min(v, Math.sqrt((cfg.lat * C.engine) / kap));
    if (d[i] < dClear) v = Math.min(v, cfg.pitV);
    cap[i] = v;
    acc[i] = d[i] < dClear ? cfg.pitA * C.engine : C.engine;
  }
  const vs = new Float64Array(n);
  vs[0] = 0;
  for (let i = 1; i < n; i++) vs[i] = Math.min(cap[i], Math.sqrt(vs[i - 1] * vs[i - 1] + 2 * acc[i - 1] * (d[i] - d[i - 1])));
  const br = cfg.brake * C.engine;
  for (let i = n - 2; i >= 1; i--) vs[i] = Math.min(vs[i], Math.sqrt(vs[i + 1] * vs[i + 1] + 2 * br * (d[i + 1] - d[i])));
  const ts = new Float64Array(n);
  const th = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    const vm = Math.max(1e-3, (vs[i] + vs[i - 1]) / 2);
    ts[i] = ts[i - 1] + (d[i] - d[i - 1]) / vm;
  }
  for (let i = 0; i < n; i++) {
    const j = Math.min(n - 1, i + 1);
    const k = Math.max(0, j - 1);
    const dd = d[j] - d[k];
    const a = dd > 0 ? (vs[j] * vs[j] - vs[k] * vs[k]) / (2 * dd) : 0;
    th[i] = vs[i] < 1 && i > 0 ? 0 : Math.max(cfg.idle, Math.min(1, a / C.engine));
  }
  return { d, ts, vs, hs, th, T: ts[n - 1] };
}

/** Poza w chwili τ od startu (układ, w którym leżą próbki): out.x, out.z, out.h, out.v, out.throttle; false — po torze. */
export function dutyAt(pr, pts, tau, out) {
  const ts = pr.ts;
  const n = ts.length;
  if (tau <= 0) {
    out.x = pts[0][0]; out.z = pts[0][1]; out.h = pr.hs[0]; out.v = 0; out.throttle = 0;
    return true;
  }
  if (tau >= ts[n - 1]) return false;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (ts[m] <= tau) lo = m; else hi = m;
  }
  const f = (tau - ts[lo]) / Math.max(1e-9, ts[hi] - ts[lo]);
  out.x = pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f;
  out.z = pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f;
  out.h = pr.hs[lo] + wrapPi(pr.hs[hi] - pr.hs[lo]) * f;
  out.v = pr.vs[lo] + (pr.vs[hi] - pr.vs[lo]) * f;
  out.throttle = pr.th[lo];
  return true;
}

// ---------------------------------------------------------------------------
// Plan wylotu całego rzędu

/** Rozmiar ramki kadłuba do sprawdzania (pół-długość, pół-szerokość) i promień koła opisanego. */
const shipBox = (s, pad) => ({ hl: s.len / 2 + pad, hw: s.beam / 2 + pad, r: Math.hypot(s.len / 2 + pad, s.beam / 2 + pad) });

/**
 * Plan wylotu rzędu dyżurnego (układ doku `R.frame`: x w poprzek, y w przestrzeń; czas od SYGNAŁU alarmu):
 * tor i profil każdego okrętu, start z kolejki (najwcześniejsza chwila bez spotkania z okrętami zaplanowanymi
 * wcześniej — kolejność: lewa część rzędu od wjazdu, potem prawa), czasy (`first` — pierwszy start, `firstOut` —
 * pierwszy okręt za licem zewnętrznym rzędu, `end` — ostatni zniknął).
 */
export function planDutyLaunch(R, duty, cfg = FLEET_DUTY) {
  const Y = YARD_RING;
  const R0 = YARD_R0;
  const F = R.frame;
  const vF = Y.innerT + Y.roadW;
  const vRoad = Y.innerT + Y.roadW / 2;
  const laneS = -(Y.island.half + Y.gateHalf) / 2;
  const tOff = cfg.trackOff / ((R0 + vF) / R0);
  const sa = Math.sin(cfg.angle);
  const ca = Math.cos(cfg.angle);
  const vOut = R.v.out;
  const problems = [];
  const ships = [];
  for (const b of duty.berths) {
    const near = b.side === 'L';
    const vRank = vRoad + (near ? 1 : -1) * cfg.rankOff;
    const sTrack = laneS + (near ? 1 : -1) * tOff;
    const rGate = cfg.turnGate + (near ? 0 : 2 * cfg.rankOff);
    const path = dutyPath(b, { vRank, sTrack, rTurn: cfg.turnRank, rGate, cfg });
    if (!path) { problems.push(`${b.id}: brak toru (szereg ujemny)`); continue; }
    const dClear = (b.v - vF + (b.len / 2) * sa + (b.beam / 2) * ca + 30) / sa;
    const fc = b.fleetCls || b.cls;
    const C = FLEET_CLASSES[fc];
    const pr = dutyProfile(path, C, dClear, cfg);
    // próbki w układzie doku; koniec toru = zanik (fadeTo za licem zewnętrznym pasa pola)
    const pts = path.pts.map(([x, z]) => { const q = F.toLocal(x, z, {}); return [q.x, q.y]; });
    const hs = pr.hs.map((h) => h + F.phi);
    let gone = pr.T;
    for (let i = 0; i < pts.length; i++) {
      if (Math.hypot(pts[i][0], pts[i][1] + R0) - (R0 + vOut) > cfg.fadeTo) { gone = pr.ts[i]; break; }
    }
    // pierwsza chwila za licem zewnętrznym rzędu (przestrzeń)
    let out = Infinity;
    for (let i = 0; i < path.pts.length; i++) {
      if (yardToArc(path.pts[i][0], path.pts[i][1], {}).v > Y.innerT + Y.roadW + Y.outerT) { out = pr.ts[i]; break; }
    }
    ships.push({
      id: b.id, berth: b, side: b.side, index: b.index, cls: fc, C, hullId: b.hullId, len: b.len, beam: b.beam,
      x: pts[0][0], y: pts[0][1], h: hs[0], path: { pts, marks: path.marks }, pr: { ...pr, hs: Float64Array.from(hs) },
      gone, out, start: 0, dClear
    });
  }
  // kolejka startów: lewa część rzędu od wjazdu, potem prawa; każdy w najwcześniejszej wolnej chwili
  const dt = cfg.step;
  const box = (s) => shipBox(s, cfg.pad / 2);
  const _o = {};
  const sampleOf = (s) => {
    const n = Math.ceil(s.gone / dt) + 1;
    const X = new Float64Array(n);
    const Yy = new Float64Array(n);
    const H = new Float64Array(n);
    const Th = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      dutyAt(s.pr, s.path.pts, Math.min(k * dt, s.gone - 1e-6), _o);
      X[k] = _o.x; Yy[k] = _o.z; H[k] = _o.h; Th[k] = _o.throttle;
    }
    return { n, X, Y: Yy, H, Th };
  };
  const order = [...ships.filter((s) => s.side === 'L').sort((p, q) => p.index - q.index), ...ships.filter((s) => s.side !== 'L').sort((p, q) => p.index - q.index)];
  const done = [];
  const flameHits = (a, ka, b, kb) => {
    // płomień a (za rufą) na kadłubie b
    if (a.smp.Th[ka] <= 0.2) return false;
    const h = a.smp.H[ka];
    const pl = a.len * cfg.plume;
    const c = Math.cos(h);
    const sn = Math.sin(h);
    const px = a.smp.X[ka] - c * (a.len / 2 + pl / 2);
    const py = a.smp.Y[ka] - sn * (a.len / 2 + pl / 2);
    const bb = box(b);
    return rectsOverlap(px, py, h, pl / 2, (a.beam * 0.7) / 2, b.smp.X[kb], b.smp.Y[kb], b.smp.H[kb], bb.hl, bb.hw);
  };
  const clash = (s, t0) => {
    const ba = box(s);
    for (const q of done) {
      const bq = box(q);
      const off = Math.round((t0 - q.start) / dt);   // indeks q w chwili startu s
      for (let k = 0; k < s.smp.n; k++) {
        const kq = k + off;
        if (kq < 0) continue;
        if (kq >= q.smp.n) break;
        const dx = s.smp.X[k] - q.smp.X[kq];
        const dy = s.smp.Y[k] - q.smp.Y[kq];
        const lim = ba.r + bq.r + Math.max(s.len, q.len) * cfg.plume;
        if (dx * dx + dy * dy > lim * lim) continue;
        if (rectsOverlap(s.smp.X[k], s.smp.Y[k], s.smp.H[k], ba.hl, ba.hw, q.smp.X[kq], q.smp.Y[kq], q.smp.H[kq], bq.hl, bq.hw)) return true;
        if (flameHits(s, k, q, kq) || flameHits(q, kq, s, k)) return true;
      }
    }
    return false;
  };
  let prevSide = null;
  let prevT = cfg.react;
  for (const s of order) {
    s.smp = sampleOf(s);
    let t0 = s.side === prevSide ? prevT : cfg.react;
    t0 = Math.round(t0 / dt) * dt;
    let guard = 0;
    while (clash(s, t0) && guard++ < 2000) t0 += dt;
    if (guard >= 2000) problems.push(`${s.id}: kolejka nie znalazła okna`);
    s.start = t0;
    done.push(s);
    prevSide = s.side;
    prevT = t0;
  }
  const first = Math.min(...ships.map((s) => s.start));
  const firstOut = Math.min(...ships.map((s) => s.start + s.out));
  const end = Math.max(...ships.map((s) => s.start + s.gone));
  return { cfg, ships, byId: new Map(ships.map((s) => [s.id, s])), problems, times: { first, firstOut, lastStart: Math.max(...ships.map((s) => s.start)), end }, vOut };
}

/** Droga po torze w chwili τ od startu. */
function dutyDist(s, tau) {
  const ts = s.pr.ts;
  let lo = 0;
  let hi = ts.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (ts[m] <= tau) lo = m; else hi = m;
  }
  return s.pr.d[lo];
}

/**
 * Poza okrętu dyżurnego w chwili alarmu t [s od sygnału] (układ doku): out.x, out.y, out.h, out.vx, out.vy,
 * out.throttle, out.fade, out.phase ('park' | 'out' — wyjazd z wnęki | 'road' | 'gate' — skręt w pas | 'space' |
 * 'gone'). Zwraca false, gdy okręt odleciał.
 */
export function dutyPose(plan, s, t, out) {
  const tau = t - s.start;
  out.fade = 1;
  if (tau <= 0) {
    out.x = s.x; out.y = s.y; out.h = s.h; out.vx = 0; out.vy = 0; out.throttle = 0; out.phase = 'park';
    return true;
  }
  if (tau >= s.gone || !dutyAt(s.pr, s.path.pts, tau, out)) { out.phase = 'gone'; out.fade = 0; return false; }
  out.y = out.z;
  out.vx = Math.cos(out.h) * out.v;
  out.vy = Math.sin(out.h) * out.v;
  const R0 = YARD_R0;
  const beyond = Math.hypot(out.x, out.y + R0) - (R0 + plan.vOut);
  const cfg = plan.cfg;
  if (beyond > cfg.fadeFrom) out.fade = Math.max(0, (cfg.fadeTo - beyond) / (cfg.fadeTo - cfg.fadeFrom));
  const m = s.path.marks;
  const d = dutyDist(s, tau);
  out.phase = d < s.dClear ? 'out' : d < s.pr.d[m.gate0] ? 'road' : d < s.pr.d[m.gate1] ? 'gate' : 'space';
  return true;
}

/**
 * Sprawdzenie wylotu (test i podgląd): okręty dyżurne bez spotkań między sobą, z okrętami stelaży i ich płomieniami,
 * z bryłami kompleksu (`solids` — wielokąty x, z układu; pole siłowe w plecach doku — z pozy zasłony w czasie, nie
 * z brył) i bez emiterów pola; płomień nie liże cudzych kadłubów. `dock` — przebieg doku z planem dyżurnych.
 */
export function verifyDutyLaunch(dock, solids, { dt = 0.05, margin = 30 } = {}) {
  const R = dock.R;
  const plan = dock.dutyPlan;
  const F = R.frame;
  const out = [...plan.problems];
  const m = margin / 2;
  const notes = new Set();
  const note = (key, text) => { if (!notes.has(key)) { notes.add(key); out.push(text); } };
  const polys = solids.filter((q) => q.tag !== 'door').map((q) => {
    const pts = q.points.map(([x, z]) => { const p = F.toLocal(x, z, {}); return [p.x, p.y]; });
    let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { id: q.id, pts, x0, x1, y0, y1 };
  });
  const T = dock.T;
  const ships = plan.ships;
  const dp = ships.map(() => ({}));
  const rp = R.slots.map(() => ({}));
  const lp = R.doors.leaves.map(() => ({}));
  const doorU = (t) => (t < T.open0 ? 0 : t < T.launch0 ? Math.min(1, (t - T.open0) / R.doors.time) : R.doorU(t - T.launch0));
  const flameRect = (p, len, beam) => {
    const pl = len * plan.cfg.plume;
    const c = Math.cos(p.h);
    const sn = Math.sin(p.h);
    return { x: p.x - c * (len / 2 + pl / 2), y: p.y - sn * (len / 2 + pl / 2), hl: pl / 2, hw: (beam * 0.7) / 2 };
  };
  for (let t = 0; t <= T.end + 1e-9; t += dt) {
    const u = doorU(t);
    R.doors.leaves.forEach((lf, i) => R.doors.pose(lf, u, lp[i]));
    const tau = t - T.launch0;
    R.slots.forEach((sl, i) => { rp[i].on = tau > 0 && R.shipPose(sl, tau, rp[i]).phase !== 'gone'; });
    ships.forEach((s, i) => { dp[i].on = dutyPose(plan, s, t, dp[i]) && dp[i].phase !== 'park'; });
    for (let i = 0; i < ships.length; i++) {
      const p = dp[i];
      if (!p.on) continue;
      const a = ships[i];
      const hl = a.len / 2 + m;
      const hw = a.beam / 2 + m;
      const r = Math.hypot(hl, hw);
      for (const q of polys) {
        if (p.x + r < q.x0 || p.x - r > q.x1 || p.y + r < q.y0 || p.y - r > q.y1) continue;
        if (rectPolyOverlap(p.x, p.y, p.h, hl, hw, q.pts)) note(`${a.id}|${q.id}`, `dyżur: ${a.id} trafia w ${q.id} (t ${t.toFixed(1)} s)`);
      }
      for (const L of lp) {
        if (rectsOverlap(p.x, p.y, p.h, hl, hw, L.cx, L.cy, L.h, L.hl, L.hw)) note(`${a.id}|skrzydło`, `dyżur: ${a.id} trafia w pole siłowe (t ${t.toFixed(1)} s)`);
      }
      for (const lf of R.doors.leaves) {
        if (pointRectDist(lf.pin[0], lf.pin[1], p.x, p.y, p.h, a.len / 2, a.beam / 2) < R.cfg.hingeR) note(`${a.id}|zawias`, `dyżur: ${a.id} trafia w emiter pola (t ${t.toFixed(1)} s)`);
      }
      for (let j = i + 1; j < ships.length; j++) {
        const q = dp[j];
        if (!q.on) continue;
        const b = ships[j];
        if (rectsOverlap(p.x, p.y, p.h, hl, hw, q.x, q.y, q.h, b.len / 2 + m, b.beam / 2 + m)) note(`${a.id}|${b.id}`, `dyżur: ${a.id} spotyka ${b.id} (t ${t.toFixed(1)} s)`);
      }
      for (let j = 0; j < R.slots.length; j++) {
        const q = rp[j];
        if (!q.on) continue;
        const b = R.slots[j];
        if (rectsOverlap(p.x, p.y, p.h, hl, hw, q.x, q.y, q.h, b.len / 2 + m, b.beam / 2 + m)) note(`${a.id}|${b.id}`, `dyżur: ${a.id} spotyka ${b.id} ze stelaża (t ${t.toFixed(1)} s)`);
        if (q.throttle > 0.2) {
          const fr = flameRect(q, b.len, b.beam);
          if (rectsOverlap(fr.x, fr.y, q.h, fr.hl, fr.hw, p.x, p.y, p.h, a.len / 2, a.beam / 2)) note(`płomień ${b.id}|${a.id}`, `dyżur: płomień ${b.id} liże ${a.id} (t ${t.toFixed(1)} s)`);
        }
      }
      // płomień okrętu dyżurnego na cudzych kadłubach (dyżurnych — także stojących — i ze stelaży)
      if (p.throttle > 0.2) {
        const fr = flameRect(p, a.len, a.beam);
        for (let j = 0; j < ships.length; j++) {
          if (j === i) continue;
          const q = dp[j];
          if (!q.on && q.phase !== 'park') continue;
          const b = ships[j];
          if (rectsOverlap(fr.x, fr.y, p.h, fr.hl, fr.hw, q.x, q.y, q.h, b.len / 2, b.beam / 2)) note(`płomień ${a.id}|${b.id}`, `dyżur: płomień ${a.id} liże ${b.id} (t ${t.toFixed(1)} s)`);
        }
        for (let j = 0; j < R.slots.length; j++) {
          const q = rp[j];
          if (!q.on) continue;
          const b = R.slots[j];
          if (rectsOverlap(fr.x, fr.y, p.h, fr.hl, fr.hw, q.x, q.y, q.h, b.len / 2, b.beam / 2)) note(`płomień ${a.id}|${b.id}`, `dyżur: płomień ${a.id} liże ${b.id} (t ${t.toFixed(1)} s)`);
        }
      }
    }
  }
  return out;
}
