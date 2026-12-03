// Suchy dok floty — RZĄD DYŻURNY (fleetDuty.js) jako dane instancji zestawu budowli portowych (PortRecorder, bez
// three): pas belki przy drodze z wnękami skośnymi (fregaty i niszczyciele dziobem ku wjazdowi K-7). Bryły pasa =
// te same wielokąty co kolizje (`layout.basin.duty.pieces`); w każdej wnęce dno, znaczniki stanowiska, odbój rufy,
// listwy na ścianach, krawężniki korony i DWA RZĘDY ŚWIATEŁ STARTOWYCH (bieg ku wylotowi tylko w alarmie — kanał
// alarmu budowli basenu, jak szyny wysuwu stelaży w sceneRacks.js). Od strony hali pas gładki z listwą świetlną.
// Wysokości jak w K-7 (`H` — YARD_H z scene.js: dno 18, kadłub 48…116, wierzch 250).
import { PB_FX, PB_MAT, pbLabel, pbPlate } from '../../src/3d/portBuildings/portBuildingScene.js';
import { yardPoint, yardToArc } from './layout.js';

const M = PB_MAT;

const rotOf = (dx, dz) => Math.atan2(-dz, dx);
const add = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const unit = (a, b) => { const dx = b[0] - a[0]; const dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const centroid = (pts) => pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0]);

/** Wielokąt wypukły odsunięty krawędziami do środka o d (wierzch korpusu z odsadzką); null — za wąski. */
function insetPoly(pts, d) {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1];
  const sg = area > 0 ? 1 : -1;
  const lines = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const u = unit(a, pts[(i + 1) % n]);
    lines.push({ p: add(a, [-u[1] * sg, u[0] * sg], d), u });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const A = lines[(i + n - 1) % n];
    const B = lines[i];
    const den = A.u[0] * B.u[1] - A.u[1] * B.u[0];
    if (Math.abs(den) < 1e-9) { out.push(B.p); continue; }
    const t = ((B.p[0] - A.p[0]) * B.u[1] - (B.p[1] - A.p[1]) * B.u[0]) / den;
    out.push([A.p[0] + A.u[0] * t, A.p[1] + A.u[1] * t]);
  }
  let a2 = 0;
  for (let i = 0; i < n; i++) a2 += out[i][0] * out[(i + 1) % n][1] - out[(i + 1) % n][0] * out[i][1];
  return Math.sign(a2) === sg && Math.abs(a2) > 400 ? out : null;
}

/**
 * Bryły rzędu dyżurnego do budowli basenu (`f` — PortRecorder sceny basenu, `plates`, `labels`, `H` — YARD_H).
 * `alarmCh` — kanał alarmu budowli (światła startowe biegną tylko w alarmie). Zwraca { pits, lamps } (liczby).
 */
export function buildDutyRowBodies(f, plates, labels, layout, H, style, { alarmCh = 0 } = {}) {
  const D = layout.basin.duty;
  const B = layout.basin;
  const set0 = f.set;
  f.set = 'bg';
  const box = (p, y, len, h, wid, mat, d) => f.box(p[0], y, p[1], len, h, wid, mat, rotOf(d[0], d[1]));
  const seg = (a, b, y, h, wid, mat) => {
    const L = dist(a, b);
    if (L < 0.5) return;
    const m = mix(a, b, 0.5);
    f.box(m[0], y, m[1], L, h, wid, mat, rotOf(b[0] - a[0], b[1] - a[1]));
  };
  const lamp = (p, y, size, mat, gain = 1.2, mode = PB_FX.steady, phase = 0, param = 0) => {
    f.fx(gain, mode, phase, param);
    f.box(p[0], y, p[1], size, size * 0.5, size, mat, 0);
    f.nofx();
  };
  /** Normalna odcinka a → b skierowana od środka bryły c (na zewnątrz). */
  const outward = (a, b, c) => {
    const u = unit(a, b);
    const n = [-u[1], u[0]];
    const m = mix(a, b, 0.5);
    return (m[0] - c[0]) * n[0] + (m[1] - c[1]) * n[1] >= 0 ? n : [-n[0], -n[1]];
  };
  let lamps = 0;

  // --- korpusy pasa: zęby, bloki za wnękami, końce (te same wielokąty co kolizje); wierzch jednym materiałem z wąską
  // fugą — pas czyta się jako jedna budowla z wyciętymi wnękami (różne materiały kawałków dawały ukośną „zebrę”)
  for (const pc of D.pieces) {
    const c = centroid(pc.poly);
    pbPlate(plates, pc.poly, H.keel, H.deck - H.keel, M.dark);
    const top = insetPoly(pc.poly, 4);
    if (top) pbPlate(plates, top, H.deck, 6, M.steel);
    // lico drogi (czoło zęba albo końca): krawężnik na koronie, listwa na dłuższych, lampa biegnąca z ruchem
    // po tej stronie drogi (ku +s — jak dawny rząd świateł na licu)
    if (pc.face) {
      const [a, b] = pc.face;
      const nOut = outward(a, b, c);
      const L = dist(a, b);
      const mid = mix(a, b, 0.5);
      if (L > 30) seg(add(a, nOut, -9), add(b, nOut, -9), H.deck + 9, 16, 16, M.rail);
      if (L > 120) {
        f.fx(1.1, PB_FX.steady);
        seg(add(a, nOut, 3), add(b, nOut, 3), H.wallLight, 5, 6, M.white);
        f.nofx();
      }
      const s = yardToArc(mid[0], mid[1], {}).s;
      const t = (((s / 300) / 12) % 1 + 1) % 1;
      lamp(add(mid, nOut, -30), H.deck + 18, 13, M.warm, 1.15, PB_FX.chase, ((t * 12) % 1 + 1) % 1, 0.6);
      lamps++;
    }
    // lico od strony hali (gładkie): krawężnik, listwa świetlna na wysokości kadłuba, pas stali — tylko nad halą
    if (pc.rear) {
      const [a0, b0] = pc.rear;
      const sa = yardToArc(a0[0], a0[1], {}).s;
      const sb = yardToArc(b0[0], b0[1], {}).s;
      const lo = Math.max(Math.min(sa, sb), B.in0);
      const hi = Math.min(Math.max(sa, sb), B.in1);
      if (hi - lo > 20 && Math.abs(sb - sa) > 1e-6) {
        const a = mix(a0, b0, (lo - sa) / (sb - sa));
        const b = mix(a0, b0, (hi - sa) / (sb - sa));
        const nOut = outward(a, b, c);
        seg(add(a, nOut, -9), add(b, nOut, -9), H.deck + 9, 16, 16, M.rail);
        f.fx(1.1, PB_FX.steady);
        seg(add(a, nOut, 3), add(b, nOut, 3), H.wallLight, 5, 6, M.white);
        f.nofx();
        seg(add(a, nOut, 2), add(b, nOut, 2), 40, 30, 5, M.steel);
      }
    }
  }

  // --- wnęki
  for (const pit of D.pits) {
    const bth = pit.berth;
    const d = pit.d;                       // w głąb wnęki (od wylotu ku ścianie tylnej)
    const p = pit.p;                       // w poprzek (ku +s i ku drodze)
    const C = [bth.x, bth.z];
    const at = (al, ac) => [C[0] + d[0] * al + p[0] * ac, C[1] + d[1] * al + p[1] * ac];
    const L = bth.len;
    const [LF, RF, RB, LB] = pit.poly;
    // dno
    pbPlate(plates, pit.poly, H.keel, H.floor - H.keel, M.floor);
    // pasy ostrzegawcze w wylocie (wzdłuż lica, tuż za nim)
    {
      const u = unit(LF, RF);
      const Lm = dist(LF, RF);
      const n = Math.max(2, Math.round((Lm - 30) / 26));
      for (let i = 0; i < n; i++) {
        const q = add(mix(LF, RF, (15 + ((Lm - 30) * (i + 0.5)) / n) / Lm), d, 22);
        box(q, H.floor + 3, ((Lm - 30) / n) * 0.52, 1.6, 22, i % 2 ? M.black : M.yellow, u);
      }
    }
    // znaczniki stanowiska: burty, linia dziobu (żółta)
    for (const sd of [-1, 1]) box(at(0, (sd * bth.beam) / 2), H.mark, L * 0.94, 2, 9, M.paint, d);
    box(at(-L / 2 - 8, 0), H.mark, 14, 2, bth.beam + 26, M.yellow, d);
    // odbój rufy przy ścianie tylnej i belka podwozia
    const bm = mix(LB, RB, 0.5);
    const back = (bm[0] - C[0]) * d[0] + (bm[1] - C[1]) * d[1];
    box(at(back - 16, 0), 70, 30, 80, Math.min(bth.beam * 0.7, 200), M.steel, d);
    box(at(back - 16, 0), 112, 26, 4, Math.min(bth.beam * 0.66, 190), M.yellow, d);
    box(at((back + L / 2) / 2, 0), H.gear, Math.max(20, back - L / 2) + 20, 22, Math.min(90, bth.beam * 0.4), M.dark, d);
    // krawężniki na koronie wzdłuż boków i ściany tylnej (w zębach), listwy świetlne na ścianach bocznych
    seg(add(LF, p, -9), add(LB, p, -9), H.deck + 9, 16, 16, M.rail);
    seg(add(RF, p, 9), add(RB, p, 9), H.deck + 9, 16, 16, M.rail);
    seg(add(LB, d, 9), add(RB, d, 9), H.deck + 9, 16, 16, M.rail);
    f.fx(1.05, PB_FX.steady);
    seg(add(mix(LF, LB, 0.12), p, 4), add(mix(LF, LB, 0.92), p, 4), H.wallLight, 5, 6, M.white);
    seg(add(mix(RF, RB, 0.12), p, -4), add(mix(RF, RB, 0.92), p, -4), H.wallLight, 5, 6, M.white);
    f.nofx();
    lamp(add(bm, d, 30), H.deck + 20, 18, M.white, 1.2);
    // światła startowe: dwa rzędy przy burtach, od ściany tylnej ku wylotowi (bieg tylko w alarmie); pierwsza lampa
    // rzędu bliżej drogi zostaje ~20 j. w głąb od lica (wnęka skośna — dalej byłaby już nad drogą)
    const a0 = back - 30;
    const a1 = -L / 2 - 12;
    const n = Math.max(4, Math.round((a0 - a1) / 55));
    for (const sd of [-1, 1]) {
      for (let i = 0; i <= n; i++) {
        const al = a0 + ((a1 - a0) * i) / n;
        lamp(at(al, sd * (bth.beam / 2 + 14)), H.floor + 5, 14, M.warm, 1.5, PB_FX.launch, (i / (n + 1)) % 1, alarmCh);
        lamps++;
      }
    }
  }
  // napisy rzędów na koronie od strony hali
  for (const row of D.rows) {
    const list = D.pits.filter((q) => q.side === row.side);
    if (!list.length) continue;
    const sMid = (Math.max(row.a, B.in0) + Math.min(row.b, B.in1)) / 2;
    const q = yardPoint(sMid, row.v1 - 52);
    const cnt = { s: 0, m: 0 };
    for (const r of list) cnt[r.cls]++;
    const t = unit(yardPoint(sMid - 10, row.v1), yardPoint(sMid + 10, row.v1));
    pbLabel(labels, 'DYŻUR', q[0], q[1], 520, 74, style.labels.berthLead, `${cnt.s} FREGAT · ${cnt.m} NISZCZYCIELI`, rotOf(t[0], t[1]), H.deck + 9, 'bg');
  }
  f.set = set0;
  return { pits: D.pits.length, lamps };
}
