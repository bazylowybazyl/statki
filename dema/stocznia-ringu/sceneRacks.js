// Suchy dok floty ze STELAŻAMI (propozycja 2026-11-22, druga wersja) — BRYŁY jako dane instancji zestawu budowli
// portowych (PortRecorder, bez three): stelaże, wózki i połowy zasłony POLA SIŁOWEGO w plecach doku jako GRUPY
// RUCHOME budowli basenu oraz stałe części doku (szyny wyrzutu w dnie, kołyski głowic w hali przyjęć, emitery pola
// i próg z węzłami, koguty alarmu).
// Układ i ruch: `fleetRacks.js` (`buildFleetRacks` — ten sam obiekt co `layout.basin.racks`, `createFleetDock`).
//
// Każda bryła ruchoma jest nagrana W MIEJSCU — pole stoi, stelaż i wózek na stanowisku, poprzecznice złożone — więc
// macierz jednostkowa grupy to stan spoczynku, a macierz w ruchu = obrót wokół punktu spoczynku i przesunięcie
// (poprzecznice i zasłona pola: skala wzdłuż własnej osi): `fleetDockMatrices` liczy je co klatkę z przebiegu doku.
// Stelaże są przypięte do doku (decyzja użytkownika 2026-11-23): wysuwają się po szynach za wrota i wracają.
// Wysokości jak w K-7 (dno doku 18, kadłub 48…116): rama stelaża i wózek leżą pod stępką okrętu — z kadłubami nie
// kolidują; pole siłowe (zasłona od dna doku do korony ścian) jest przegrodą, póki stoi (`solids` układu — 'door').
import { PB_FX, PB_MAT, pbHash1, pbLabel } from '../../src/3d/portBuildings/portBuildingScene.js';

const M = PB_MAT;
const HALF_PI = Math.PI / 2;

/** Wysokości (K-7) stelaży, wózków i poprzecznic. */
export const RACK_H = Object.freeze({
  bed: 18,       // spód ramy stelaża = dno doku
  frame: 32,     // wierzch ramy
  sled: 46,      // wierzch wózka (stępka okrętu 48)
  tele: 37       // środek wysuwanych poprzecznic pod wózkiem dolnego nosiciela
});

/** Narzędzia w układzie doku (x w poprzek, y w przestrzeń; kurs h — kierunek (cos h, sin h)). */
export function dockTools(f, R) {
  const F = R.frame;
  const phi = F.phi;
  const P = (x, y) => F.at(x, y, [0, 0]);
  const T = {
    P,
    /** Prostopadłościan: środek (x, y), wysokość K-7 `hy` (środek) i `hh`, `len` wzdłuż kursu h, `wid` w poprzek. */
    box(x, y, hy, len, hh, wid, mat, h = HALF_PI) {
      const [cx, cz] = P(x, y);
      f.box(cx, hy, cz, len, hh, wid, mat, phi - h);
    },
    seg(x0, y0, x1, y1, hy, hh, wid, mat) {
      const len = Math.hypot(x1 - x0, y1 - y0);
      if (len < 0.5) return;
      T.box((x0 + x1) / 2, (y0 + y1) / 2, hy, len, hh, wid, mat, Math.atan2(y1 - y0, x1 - x0));
    },
    cyl(x, y, hy, r, hh, mat) {
      const [cx, cz] = P(x, y);
      f.cyl(cx, hy, cz, r, hh, mat);
    },
    lamp(x, y, hy, size, mat, gain = 1.2, mode = PB_FX.steady, phase = 0, param = 0) {
      f.fx(gain, mode, phase, param);
      T.box(x, y, hy, size, size * 0.5, size, mat);
      f.nofx();
    },
    /** Pasy ostrzegawcze wzdłuż odcinka (szerokość `wid` w poprzek odcinka). */
    hazard(x0, y0, x1, y1, hy, wid, step = 120) {
      const len = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(2, Math.round(len / step));
      const h = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        T.box(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, hy, (len / n) * 0.52, 1.6, wid, i % 2 ? M.black : M.yellow, h);
      }
    },
    label(labels, text, x, y, width, depth, color, small = '', hy = 26, rot = 0) {
      const [cx, cz] = P(x, y);
      pbLabel(labels, text, cx, cz, width, depth, color, small, phi + rot, hy, 'bg');
    }
  };
  return T;
}

/**
 * Dno doku w wielokątach wypukłych (x, z kompleksu): od lica belki przy drodze (łuk v = front1) do lica zewnętrznego
 * pasa pola siłowego — plastry wzdłuż łuku, rozcięte w osi (tam schodzą się połowy zasłony), co najwyżej `step` j. łuku.
 */
export function dockFloorPolys(R, step = 900) {
  const F = R.frame;
  const closed = R.doors.leaves.map((lf) => R.doors.pose(lf, 0));
  const front = (s) => {
    const p = F.arcLocal(s, R.v.front1);
    return [p.x, p.y];
  };
  // promień przez s przecięty z licem zewnętrznym pasa pola (lewa połowa dla s < osi, prawa dla s ≥ osi)
  const door = (s) => {
    const a = F.arcLocal(s, R.v.front1);
    const b = F.arcLocal(s, R.v.out + 400);
    const L = closed[s >= F.mouthC ? 1 : 0];
    const [p0x, p0y] = L.poly[0];
    const [p1x, p1y] = L.poly[1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const ex = p1x - p0x;
    const ey = p1y - p0y;
    const t = ((p0x - a.x) * ey - (p0y - a.y) * ex) / (dx * ey - dy * ex);
    return [a.x + dx * t, a.y + dy * t];
  };
  const marks = [];
  const n0 = Math.max(1, Math.ceil((F.mouthC - F.in0) / step));
  for (let i = 0; i <= n0; i++) marks.push(F.in0 + ((F.mouthC - F.in0) * i) / n0);
  const n1 = Math.max(1, Math.ceil((F.in1 - F.mouthC) / step));
  for (let i = 1; i <= n1; i++) marks.push(F.mouthC + ((F.in1 - F.mouthC) * i) / n1);
  const out = [];
  for (let i = 0; i + 1 < marks.length; i++) {
    const sa = marks[i];
    const sb = marks[i + 1];
    const side = (sa + sb) / 2 >= F.mouthC ? 1 : 0;
    const dA = side ? door(Math.max(sa, F.mouthC)) : door(sa);
    const dB = side ? door(sb) : door(Math.min(sb, F.mouthC - 1e-6));
    out.push([front(sa), front(sb), dB, dA].map(([x, y]) => F.at(x, y, [0, 0])));
  }
  return out;
}

/** Kołyski głowic w hali przyjęć: jedna na jodełkę (oś kręgosłupa), jedna na kolumnę. */
export function rackHeads(R) {
  const heads = [];
  for (const r of R.racks) {
    if (r.type === 'chevron') {
      const C = r.lines.reduce((a, ln) => (ln.C.len > a.len ? ln.C : a), r.lines[0].C);
      heads.push({ rack: r, col: null, x: r.x, y: R.headY(C), C });
    } else {
      for (const col of r.cols) heads.push({ rack: r, col, x: col.x, y: R.headY(col.slots[0].C), C: col.slots[0].C });
    }
  }
  return heads;
}

const gaugeOf = (C) => Math.min(C.beam * 0.21, 130);
/** Szerokość złożonej poprzecznicy (= szerokość łoża wózka z burtami). */
const teleWidth = (s) => Math.min(s.beam * 0.42, 240) + 40;

/** Stelaż (w miejscu): rama z poprzeczkami, pędniki manewrowe w narożnikach; jodełka — kręgosłup z obrotnicami i ramiona, kolumny — tory. */
function rackBody(T, r, alarmCh) {
  const { x: x0, halfW: hw, yTop: y0, yBot: y1, yc, len } = r;
  const hy = (RACK_H.bed + RACK_H.frame) / 2;
  const hh = RACK_H.frame - RACK_H.bed;
  // obrys ramy i ruszt
  for (const sx of [-1, 1]) T.box(x0 + sx * (hw - 35), yc, hy, len, hh, 70, M.steel, HALF_PI);
  for (const yy of [y0 + 35, y1 - 35]) T.box(x0, yy, hy, 2 * hw, hh, 70, M.steel, 0);
  const n = Math.max(2, Math.round(len / 560));
  for (let k = 1; k < n; k++) T.box(x0, y0 + (len * k) / n, hy - 2, 2 * hw - 140, hh - 4, 44, M.dark, 0);
  for (const u of [-0.55, 0.55]) T.box(x0 + u * hw, yc, hy - 3, len - 140, hh - 6, 36, M.dark, HALF_PI);
  // czoło od strony pleców doku: pasy ostrzegawcze, zderzaki
  T.hazard(x0 - hw + 90, y1 - 18, x0 + hw - 90, y1 - 18, RACK_H.frame + 1, 34);
  for (const sx of [-0.7, 0, 0.7]) T.box(x0 + sx * hw, y1 - 10, RACK_H.frame + 6, 90, 16, 26, M.yellow, 0);
  // pędniki manewrowe z kogutem na alarm
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const cx = x0 + sx * (hw - 95);
      const cy = (sy < 0 ? y0 : y1) - sy * 95;
      T.box(cx, cy, RACK_H.frame + 6, 150, 14, 150, M.steel);
      T.box(cx + sx * 88, cy, RACK_H.frame + 6, 30, 12, 70, M.dark, 0);
      T.box(cx, cy + sy * 88, RACK_H.frame + 6, 30, 12, 70, M.dark, HALF_PI);
      T.lamp(cx, cy, RACK_H.frame + 15, 24, M.red, 1.7, PB_FX.alarm, pbHash1(x0 * 0.01 + sx * 3.1 + sy * 1.7), alarmCh);
    }
  }
  if (r.type === 'chevron') {
    // kręgosłup (czerwona linia szkicu) z torem wózka: od czoła ramy do ostatniego węzła
    const sy0 = y0 + 20;
    const sy1 = r.spine.y1;
    T.box(x0, (sy0 + sy1) / 2, RACK_H.frame - 3, sy1 - sy0, 8, 170, M.orange, HALF_PI);
    for (const o of [-52, 52]) T.box(x0 + o, (sy0 + sy1) / 2, RACK_H.frame + 3, sy1 - sy0, 6, 18, M.rail, HALF_PI);
    for (const ln of r.lines) {
      const C = ln.C;
      const g = gaugeOf(C);
      // ramiona (czarne kreski szkicu): łoże i szyny od węzła do końca, zderzak na końcu
      for (const arm of ln.arms) {
        const [ax, ay] = arm.node;
        const [bx, by] = arm.end;
        const h = Math.atan2(by - ay, bx - ax);
        const nx = -Math.sin(h);
        const ny = Math.cos(h);
        T.seg(ax, ay, bx, by, RACK_H.frame - 3, 8, 2 * g + 70, M.black);
        for (const o of [-g, g]) T.seg(ax + nx * o, ay + ny * o, bx + nx * o, by + ny * o, RACK_H.frame + 3, 6, 18, M.rail);
        T.box(bx, by, RACK_H.frame + 8, 40, 20, 2 * g + 110, M.yellow, h);
      }
      // obrotnica w węźle: tarcza, obręcz, piasta
      const rr = 0.36 * (C.len + 120);
      T.cyl(x0, ln.y0, RACK_H.frame - 1, rr, 8, M.steel);
      T.cyl(x0, ln.y0, RACK_H.frame + 2, rr - 36, 4, M.dark);
      T.cyl(x0, ln.y0, RACK_H.frame + 4, 70, 8, M.orange);
      for (const o of [-52, 52]) T.box(x0 + o, ln.y0, RACK_H.frame + 5, 2 * rr - 90, 6, 18, M.rail, HALF_PI);
    }
  } else {
    for (const col of r.cols) {
      const g = gaugeOf(col.slots[0].C);
      const cy0 = y0 + 40;
      const cy1 = y1 - 70;
      T.box(col.x, (cy0 + cy1) / 2, RACK_H.frame - 3, cy1 - cy0, 8, 2 * g + 70, M.black, HALF_PI);
      for (const o of [-g, g]) T.box(col.x + o, (cy0 + cy1) / 2, RACK_H.frame + 3, cy1 - cy0, 6, 18, M.rail, HALF_PI);
      T.box(col.x, cy1 + 22, RACK_H.frame + 8, 2 * g + 110, 20, 40, M.yellow, 0);
    }
  }
}

/** Wózek pod kadłubem (w miejscu stanowiska): łoże, burty, czoła, klamry sięgające burt okrętu, lampy. */
function sledBody(T, s) {
  const L = s.len + 120;
  const B = Math.min(s.beam * 0.42, 240);
  const c = Math.cos(s.h);
  const sn = Math.sin(s.h);
  const at = (a, b) => [s.x + c * a - sn * b, s.y + sn * a + c * b];
  const hy = (RACK_H.frame + RACK_H.sled) / 2;
  const hh = RACK_H.sled - RACK_H.frame;
  T.box(s.x, s.y, hy - 2, L, hh - 4, B, M.dark, s.h);
  for (const side of [-1, 1]) {
    const [x, y] = at(0, (side * B) / 2);
    T.box(x, y, hy, L, hh, 22, M.yellow, s.h);
  }
  for (const a of [-0.5, 0.5]) {
    const [x, y] = at(a * L, 0);
    T.box(x, y, hy + 1, 34, hh + 2, B + 40, M.yellow, s.h);
  }
  for (const a of [-0.3, 0.3]) {
    for (const side of [-1, 1]) {
      const [x0, y0] = at(a * s.len, (side * B) / 2);
      const [x1, y1] = at(a * s.len, side * (s.beam / 2 + 26));
      T.seg(x0, y0, x1, y1, RACK_H.sled - 3, 8, 34, M.yellow);
      T.box(x1, y1, RACK_H.sled - 1, 30, 10, 30, M.steel, s.h);
    }
  }
  for (const a of [-0.5, 0.5]) {
    for (const side of [-1, 1]) {
      const [x, y] = at(a * L, (side * B) / 2);
      T.lamp(x, y, RACK_H.sled + 2, 16, M.warm, 1.25);
    }
  }
}

/** Wysokość zasłony pola siłowego (od dna doku do korony ścian i trochę wyżej — jak pola bram hali K-7). */
export const FIELD_H = Object.freeze({ top: 300, shimmer: 380 });

/**
 * Połowa POLA SIŁOWEGO w plecach doku (zasłona w pozie zamkniętej, od emitera do osi doku): jasny rdzeń zasłony,
 * fale biegnące wzdłuż (bieg świateł co ~380 j. — jak falowanie pól bram hali K-7), poświata na progu. Grupa ruchoma:
 * macierz skaluje ją wzdłuż osi zasłony ku emiterowi (`fleetDockMatrices` — zasłona chowa się i wraca).
 */
function fieldBody(f, T, R, leaf, H) {
  const P = R.doors.pose(leaf, 0);
  const { h } = P;
  const [px, py] = P.poly[0];
  const ux = Math.cos(h);
  const uy = Math.sin(h);
  const nx = (P.poly[3][0] - px) / leaf.T;
  const ny = (P.poly[3][1] - py) / leaf.T;
  const along = (a, off) => [px + ux * a + nx * off, py + uy * a + ny * off];
  const mid = leaf.T * 0.5;
  const [cx, cy] = along(leaf.len / 2, mid);
  const hy = (H.floor + FIELD_H.top) / 2;
  const hh = FIELD_H.top - H.floor;
  // rdzeń zasłony (wąski) i krawędź górna — bez szerokiej płyty: barwa cyjanu świeci w kadrze jak lita ściana, a
  // pole bram hali K-7 ma tylko słabą poświatę (tu daje ją rozmycie jasnego rdzenia)
  f.fx(1.35, PB_FX.steady);
  T.box(cx, cy, hy, leaf.len, hh, 8, M.cyan, h);
  f.nofx();
  f.fx(1.1, PB_FX.steady);
  T.box(cx, cy, FIELD_H.top + 2, leaf.len, 4, 12, M.cyan, h);
  f.nofx();
  // fale biegnące wzdłuż zasłony (od emitera ku osi doku)
  const n = Math.max(3, Math.round(leaf.len / FIELD_H.shimmer));
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) * leaf.len) / n;
    const [x, y] = along(a, mid);
    f.fx(1.6, PB_FX.chase, k / n, 0.45);
    T.box(x, y, hy, (leaf.len / n) * 0.8, hh - 40, 18, M.cyan, h);
    f.nofx();
  }
}

/**
 * Stałe części pola siłowego: EMITER w narożu ściany bocznej (bęben z głowicą, listwy pola świecą, póki pole stoi —
 * kanał `fieldCh`: 1 — zasłona w pełni, 0 — schowana; kogut alarmu), PRÓG pod zasłoną (pasy ostrzegawcze od doku,
 * węzły pola w progu — gasną razem z polem).
 */
function fieldFrame(f, T, R, leaf, H, alarmCh, fieldCh) {
  const P = R.doors.pose(leaf, 0);
  const { h } = P;
  const [px, py] = P.poly[0];
  const ux = Math.cos(h);
  const uy = Math.sin(h);
  const nx = (P.poly[3][0] - px) / leaf.T;
  const ny = (P.poly[3][1] - py) / leaf.T;
  const along = (a, off) => [px + ux * a + nx * off, py + uy * a + ny * off];
  // emiter: bęben na końcu ściany bocznej, głowica z listwami pola od strony zasłony, kogut
  T.cyl(px, py, (H.keel + H.deck + 90) / 2, 230, H.deck + 90 - H.keel, M.steel);
  T.cyl(px, py, H.deck + 96, 250, 12, M.yellow);
  const [ex, ey] = along(120, leaf.T * 0.5);
  T.box(ex, ey, H.deck + 130, 150, 60, 200, M.dark, h);
  f.fx(1.7, PB_FX.fill, 0.02, fieldCh);
  T.box(ex + ux * 78, ey + uy * 78, (H.floor + FIELD_H.top) / 2, 8, FIELD_H.top - H.floor, 70, M.cyan, h);
  T.box(ex + ux * 78, ey + uy * 78, H.deck + 130, 8, 50, 150, M.cyan, h);
  f.nofx();
  T.lamp(px, py, H.deck + 112, 28, M.red, 1.8, PB_FX.alarm, pbHash1(leaf.sg * 2.3), alarmCh);
  // próg: pasy ostrzegawcze od strony doku, węzły pola (świecą, póki pole stoi)
  const [i0x, i0y] = along(260, leaf.T - 26);
  const [i1x, i1y] = along(leaf.len - 40, leaf.T - 26);
  T.hazard(i0x, i0y, i1x, i1y, H.floor + 3, 40);
  // węzeł świeci, póki zasłona go przykrywa (kanał = część zasłony od emitera, faza = miejsce węzła)
  const n = Math.max(4, Math.round(leaf.len / 450));
  for (let k = 1; k <= n; k++) {
    const fr = k / (n + 0.5);
    const [x, y] = along(fr * leaf.len, leaf.T * 0.5);
    T.box(x, y, H.floor + 6, 70, 12, 70, M.dark, h);
    f.fx(1.5, PB_FX.fill, fr, fieldCh);
    T.box(x, y, H.floor + 13, 40, 4, 40, M.cyan, h);
    f.nofx();
  }
}

/**
 * Stelaże, wózki i pole siłowe do budowli basenu (`f` — PortRecorder sceny basenu, `labels` — napisy, `H` — wysokości
 * części portu YARD_H, `style` — barwy napisów). Grupy od `group0` w kolejności: połowy zasłony pola (2), stelaże,
 * wózki, poprzecznice. Kanały: `alarmCh` — alarm (koguty, bieg świateł), `fieldCh` — część zasłony od emitera (1 — pole
 * stoi, 0 — schowane; węzły progu i listwy emiterów). Zwraca rig { alarmCh, fieldCh, doors: [{ group, leaf }],
 * racks: [{ group, rack }], sleds: [{ group, slot }], teles, groups }.
 */
export function buildFleetRackBodies(f, labels, R, H, style, { group0 = 1, alarmCh = 0, fieldCh = 1 } = {}) {
  const T = dockTools(f, R);
  let g = group0;
  const rig = { alarmCh, fieldCh, doors: [], racks: [], sleds: [], groups: 0 };
  const set0 = f.set;
  f.set = 'bg';

  // --- stałe: szyny wyrzutu w dnie (katapulty) — pod każdym stelażem do pasa pola, bieg świateł tylko w alarmie
  for (const r of R.racks) {
    for (const o of [-0.42, 0.42]) {
      const x = r.x + o * r.halfW;
      const ya = r.yTop + 80;
      const yb = R.doorInnerY(x) - 70;
      T.box(x, (ya + yb) / 2, H.floor - 1, yb - ya, 4, 96, M.dark, HALF_PI);
      T.box(x, (ya + yb) / 2, H.floor + 3, yb - ya, 6, 26, M.rail, HALF_PI);
      const n = Math.max(4, Math.round((yb - ya) / 260));
      for (let i = 0; i <= n; i++) {
        T.lamp(x + (o < 0 ? -64 : 64), ya + ((yb - ya) * i) / n, H.floor + 5, 18, M.warm, 1.5, PB_FX.launch, (i / (n + 1)) % 1, alarmCh);
      }
    }
    const yEnd = R.doorInnerY(r.x) - 70;
    T.hazard(r.x - r.halfW * 0.62, yEnd, r.x + r.halfW * 0.62, yEnd, H.floor + 3, 60);
  }

  // --- stałe: kołyski głowic w hali przyjęć i krótkie tory do stelaży; napisy stelaży
  for (const hd of rackHeads(R)) {
    const { x, y, C, rack } = hd;
    const L = C.len + 60;
    const B = C.beam + 60;
    for (const sx of [-1, 1]) T.box(x + (sx * B) / 2, y, H.mark, L, 2, 14, M.yellow, HALF_PI);
    for (const sy of [-1, 1]) T.box(x, y + (sy * L) / 2, H.mark, B, 2, 14, M.yellow, 0);
    // klamry kołyski (niskie — nad nimi przesuwają się bokiem okręty jadące do dalszych stelaży)
    for (const sx of [-1, 1]) for (const sy of [-0.3, 0.3]) T.box(x + sx * (B / 2 + 30), y + sy * C.len, 31, 50, 26, 50, M.yellow, 0);
    const ya = y - C.len / 2;
    const yb = rack.yTop + 20;
    if (rack.type === 'chevron') {
      T.box(x, (ya + yb) / 2, RACK_H.frame - 3, yb - ya, 8, 170, M.orange, HALF_PI);
      for (const o of [-52, 52]) T.box(x + o, (ya + yb) / 2, RACK_H.frame + 3, yb - ya, 6, 18, M.rail, HALF_PI);
    } else {
      const gg = gaugeOf(C);
      T.box(x, (ya + yb) / 2, RACK_H.frame - 3, yb - ya, 8, 2 * gg + 70, M.black, HALF_PI);
      for (const o of [-gg, gg]) T.box(x + o, (ya + yb) / 2, RACK_H.frame + 3, yb - ya, 6, 18, M.rail, HALF_PI);
    }
    if (!hd.col || hd.col.j === 0) {
      const lx = rack.type === 'chevron' ? x : rack.x;
      const sub = rack.home ? 'STANOWISKO DOMOWE' : rack.type === 'chevron' ? 'PANCERNIKI · JODEŁKA' : 'NOSICIELE';
      T.label(labels, rack.home ? 'ATLAS' : `STELAŻ ${rack.id}`, lx, R.hall.y0 + 150, rack.home ? 420 : 520, 120, rack.home ? style.labels.berthLead : style.labels.capital, sub, H.mark + 2);
    }
  }
  // granica hali przyjęć (przerywana) i strzałki wlotu w osi
  for (let x = -R.wallX(R.hall.y1) + 200; x < R.wallX(R.hall.y1) - 200; x += 420) T.box(x + 110, R.hall.y1 + 30, H.mark, 220, 2, 14, M.paintCold, 0);

  // --- pole siłowe w plecach doku: emitery w narożach ścian bocznych, próg z węzłami pola; koguty alarmu na koronie
  // ścian bocznych przy plecach doku
  for (const leaf of R.doors.leaves) {
    fieldFrame(f, T, R, leaf, H, alarmCh, fieldCh);
    const [, py] = leaf.pin;
    for (const dy of [-900, -1900, -2900]) {
      const wx = leaf.sg * (R.wallX(py + dy) + 300);
      T.lamp(wx, py + dy, H.deck + 24, 26, M.red, 1.8, PB_FX.alarm, pbHash1(leaf.sg * 5.7 + dy), alarmCh);
    }
  }

  // --- grupy ruchome: połowy zasłony pola (skalowane ku emiterom)
  for (const leaf of R.doors.leaves) {
    f.group = g;
    fieldBody(f, T, R, leaf, H);
    rig.doors.push({ group: g, leaf });
    g++;
  }
  // --- stelaże
  for (const r of R.racks) {
    f.group = g;
    rackBody(T, r, alarmCh);
    rig.racks.push({ group: g, rack: r });
    g++;
  }
  // --- wózki (po jednym na stanowisko)
  for (const s of R.slots) {
    f.group = g;
    sledBody(T, s);
    rig.sleds.push({ group: g, slot: s });
    g++;
  }
  // --- wysuwane poprzecznice pod dolnymi nosicielami (rozsuw na boki): dwie belki od kotwicy w stelażu do wózka;
  // nagrane złożone (długość = szerokość wózka), w ruchu rozciągane wzdłuż własnej osi
  rig.teles = [];
  for (const s of R.slots) {
    if (!s.shift) continue;
    f.group = g;
    const B = teleWidth(s);
    const ax = s.x - s.side * (B / 2);
    const cx = s.x;
    for (const o of [-0.3, 0.3]) {
      T.box(cx, s.y + o * s.len, RACK_H.tele, B, 8, 46, M.yellow, 0);
      T.box(cx, s.y + o * s.len, RACK_H.tele + 5, B, 3, 18, M.rail, 0);
    }
    rig.teles.push({ group: g, slot: s, anchor: [ax, s.y], B });
    g++;
  }
  f.group = 0;
  f.set = set0;
  rig.groups = g - group0;
  return rig;
}

// ---------------------------------------------------------------------------
// Macierze grup co klatkę (gospodarz dema: `building.uniforms.uGroup.value`, Matrix4 three — tylko `elements`)

/**
 * Bryła nagrana w spoczynku (x0, y0, kurs h0 — układ doku) przeniesiona do pozy (x1, y1, h1) i opuszczona o `dz`
 * (jednostki sceny): elementy macierzy 4×4 (kolumnami, jak three) w układzie budowli (x, wysokość, z kompleksu).
 */
export function rigidElements(e, R, x0, y0, h0, x1, y1, h1, dz = 0) {
  const F = R.frame;
  const c0x = F.O[0] + F.rx * y0 + F.tx * x0;
  const c0z = F.O[1] + F.rz * y0 + F.tz * x0;
  const c1x = F.O[0] + F.rx * y1 + F.tx * x1;
  const c1z = F.O[1] + F.rz * y1 + F.tz * x1;
  const d = h1 - h0;
  const c = Math.cos(d);
  const s = Math.sin(d);
  // obrót w płaszczyźnie (x, z) kompleksu o d (kurs rośnie od +x ku +z) = makeRotationY(−d)
  e[0] = c; e[1] = 0; e[2] = s; e[3] = 0;
  e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0;
  e[8] = -s; e[9] = 0; e[10] = c; e[11] = 0;
  e[12] = c1x - (c * c0x - s * c0z);
  e[13] = -dz;
  e[14] = c1z - (s * c0x + c * c0z);
  e[15] = 1;
  return e;
}

/**
 * Rozciągnięcie wzdłuż kierunku ±x układu doku (`sgn`) o czynnik k wokół punktu (x0, y0) — kotwicy poprzecznicy — i
 * przesunięcie o dy wzdłuż osi doku (wysuw stelaża): elementy macierzy 4×4 w układzie budowli.
 */
export function stretchElements(e, R, x0, y0, sgn, k, dy) {
  const F = R.frame;
  const ex = F.O[0] + F.rx * y0 + F.tx * x0;
  const ez = F.O[1] + F.rz * y0 + F.tz * x0;
  const dx = F.tx * sgn;
  const dz = F.tz * sgn;
  const a = k - 1;
  e[0] = 1 + a * dx * dx; e[1] = 0; e[2] = a * dx * dz; e[3] = 0;
  e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0;
  e[8] = a * dx * dz; e[9] = 0; e[10] = 1 + a * dz * dz; e[11] = 0;
  e[12] = ex - (e[0] * ex + e[8] * ez) + F.rx * dy;
  e[13] = 0;
  e[14] = ez - (e[2] * ex + e[10] * ez) + F.rz * dy;
  e[15] = 1;
  return e;
}

/**
 * Skalowanie wzdłuż kierunku (ux, uy) układu doku o czynnik k wokół punktu (x0, y0) — zasłona pola siłowego chowa się
 * do emitera: elementy macierzy 4×4 w układzie budowli. k ≈ 0 — grupa ukryta (`elements[15] = 0`).
 */
export function scaleAlongElements(e, R, x0, y0, ux, uy, k) {
  const F = R.frame;
  const ex = F.O[0] + F.rx * y0 + F.tx * x0;
  const ez = F.O[1] + F.rz * y0 + F.tz * x0;
  const dx = F.tx * ux + F.rx * uy;
  const dz = F.tz * ux + F.rz * uy;
  const a = k - 1;
  e[0] = 1 + a * dx * dx; e[1] = 0; e[2] = a * dx * dz; e[3] = 0;
  e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0;
  e[8] = a * dx * dz; e[9] = 0; e[10] = 1 + a * dz * dz; e[11] = 0;
  e[12] = ex - (e[0] * ex + e[8] * ez);
  e[13] = 0;
  e[14] = ez - (e[2] * ex + e[10] * ez);
  e[15] = k > 0.002 ? 1 : 0;
  return e;
}

const _p = {};
/**
 * Macierze pola siłowego (połowy zasłony skalowane ku emiterom), stelaży, wózków i poprzecznic z przebiegu doku
 * (`createFleetDock`). `G` — tablica Matrix4 budowli. Kanał pola (`rig.fieldCh`) ustawia gospodarz: `fieldLevel(dock)`.
 */
export function fleetDockMatrices(G, rig, dock) {
  const R = dock.R;
  const u = dock.doorU();
  for (const d of rig.doors) {
    const P = R.doors.pose(d.leaf, u, _p);
    const [px, py] = d.leaf.pin;
    scaleAlongElements(G[d.group].elements, R, px, py, P.ux, P.uy, u <= 0 ? 1 : P.k);
  }
  for (const rr of rig.racks) {
    dock.rackPose(rr.rack, _p);
    rigidElements(G[rr.group].elements, R, rr.rack.x, rr.rack.yc, HALF_PI, _p.x, _p.y, _p.h, 0);
  }
  for (const sl of rig.sleds) {
    dock.sledPose(sl.slot, _p);
    rigidElements(G[sl.group].elements, R, sl.slot.x, sl.slot.y, sl.slot.h, _p.x, _p.y, _p.h, 0);
  }
  for (const tl of rig.teles || []) {
    const s = tl.slot;
    dock.sledPose(s, _p);
    // w czasie przylotu wózek tego stanowiska jeździ po stelażu — poprzecznica zostaje złożona na swoim miejscu
    const parked = dock.S.parking && dock.S.parking.slot === s;
    const dx = parked ? 0 : Math.abs(_p.x - s.x);
    const dy = parked ? 0 : _p.y - s.y;
    stretchElements(G[tl.group].elements, R, tl.anchor[0], tl.anchor[1], s.side, (tl.B + dx) / tl.B, dy);
  }
}

/** Kanał pola siłowego budowli basenu: część zasłony od emitera (1 — pole stoi, 0 — schowane). */
export function fieldLevel(dock) {
  const u = dock.doorU();
  return u <= 0 ? 1 : dock.R.doors.pose(dock.R.doors.leaves[0], u, _p).k * (u >= 1 ? 0 : 1);
}
