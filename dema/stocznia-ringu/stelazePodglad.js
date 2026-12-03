// Podgląd 2D propozycji stelaży suchego doku floty (`fleetRacks.js`, druga wersja): rzut z góry w układzie doku —
// droga u góry, przestrzeń na dole (tak jak w demach portu i ringu), okręty w skali ze sprite'ów gry. Pokazuje: kilka
// stelaży obok siebie (jodełki pancerników ze szkicu użytkownika, kolumny nosicieli, kołyska Atlasa), parkowanie
// (wlot z drogi → hala przyjęć → kołyska głowicy → wózek po stelażu) i „wodowanie” — alarm: wrota w plecach doku się
// otwierają, stelaże wylatują salwą, rozsuwają się, obracają na sektory i dopiero wtedy zwalniają okręty.
// Canvas 2D, bez three — to plansza układu do oceny, nie wygląd docelowy.
import { TRAFFIC_HULLS } from '../../src/data/trafficHulls.js';
import { YARD_R0, YARD_RING, buildYardRingLayout } from './layout.js';
import { FLEET_CLASSES, arrivalPose, arrivalSledPose, createFleetDock } from './fleetRacks.js';

const R0 = YARD_R0;
const Y = YARD_RING;
const LY = buildYardRingLayout({ yard: 'earth' });
// stelaże i rząd dyżurny z układu portu (ten sam obiekt co w demach 3D)
const R = LY.basin.racks;
const F = R.frame;
const params = new URLSearchParams(location.search);
if (params.get('shot') === '1') document.body.classList.add('shot');
const HALF_PI = Math.PI / 2;

const COLOR = { battleship: '#7cc9ff', destroyer: '#8fe39a', frigate: '#f2d36b', carrier: '#f09a6a', atlas: '#eef6ff' };
const NAME_PL = { battleship: 'pancerniki', destroyer: 'niszczyciele', frigate: 'fregaty', carrier: 'nosiciele', atlas: 'Atlas' };

// ---------------------------------------------------------------------------
// Sprite'y kadłubów (+x obrazu = dziób)

const sprites = {};
const spriteUrl = (hullId) => (hullId === 'atlas'
  ? new URL('../../assets/capital_ship_rect_v1.png', import.meta.url).href
  : TRAFFIC_HULLS[hullId]?.sprite);
for (const id of ['terran_frigate', 'terran_destroyer', 'terran_battleship', 'terran_carrier', 'atlas']) {
  const img = new Image();
  img.src = spriteUrl(id);
  sprites[id] = img;
}

// ---------------------------------------------------------------------------
// Geometria otoczenia w układzie doku (x w prawo, y w dół)

const arcPoly = (s0, s1, v0, v1, step = 300) => {
  const out = [];
  const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / step));
  for (let i = 0; i <= n; i++) { const p = F.arcLocal(s0 + ((s1 - s0) * i) / n, v0); out.push([p.x, p.y]); }
  for (let i = n; i >= 0; i--) { const p = F.arcLocal(s0 + ((s1 - s0) * i) / n, v1); out.push([p.x, p.y]); }
  return out;
};
const arcLine = (s0, s1, v, step = 300) => {
  const out = [];
  const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / step));
  for (let i = 0; i <= n; i++) { const p = F.arcLocal(s0 + ((s1 - s0) * i) / n, v); out.push([p.x, p.y]); }
  return out;
};
const VIEW_S0 = -6500;
const VIEW_S1 = 21500;
const vRoad0 = Y.innerT;
const vRoad1 = Y.innerT + Y.roadW;
const vRoadC = (vRoad0 + vRoad1) / 2;
const Bz = Y.basin;
const DOCK_OUT = R.v.out;
const geo = {
  ring: arcPoly(VIEW_S0, VIEW_S1, -1500, 0),
  road: arcPoly(VIEW_S0, VIEW_S1, vRoad0, vRoad1),
  roadCenter: arcLine(VIEW_S0, VIEW_S1, vRoadC, 200),
  laneIn: arcLine(VIEW_S0, VIEW_S1, vRoadC - 650, 200),
  laneOut: arcLine(VIEW_S0, VIEW_S1, vRoadC + 650, 200),
  // bryły kompleksu poza ścianami bocznymi i polem siłowym suchego doku (te rysuje podgląd sam)
  solids: LY.solids
    .filter((s) => s.id !== 'B side' && s.tag !== 'door')
    .map((s) => s.points.map(([x, z]) => { const q = F.toLocal(x, z); return [q.x, q.y]; })),
  pitFloors: LY.pits
    .filter((p) => !(p.zone === 'B' && (p.bar === 'side' || p.bar === 'back')))
    .map((p) => (p.orient === 'skew' ? p.poly.map(([x, z]) => { const q = F.toLocal(x, z); return [q.x, q.y]; }) : arcPoly(p.s0, p.s1, p.v0, p.v1, 200))),
  dockFloor: arcPoly(R.frame.in0, R.frame.in1, R.v.front1, DOCK_OUT, 300),
  mouthFloor: arcPoly(F.mouthC - Bz.mouthHalf, F.mouthC + Bz.mouthHalf, R.v.road, R.v.front1, 200),
  // ściany boczne od lica belki przy drodze (czoła przy drodze należą do pasa rzędu dyżurnego — bryły z układu)
  walls: [arcPoly(Bz.s0, R.frame.in0, R.v.front1, DOCK_OUT, 300), arcPoly(R.frame.in1, Bz.s1, R.v.front1, DOCK_OUT, 300)],
  gate: (() => { const p = F.arcLocal(0, Y.innerT + Y.roadW + Y.outerT / 2); return [p.x, p.y]; })()
};

// ---------------------------------------------------------------------------
// Stan

const S = {
  speed: 2,
  paused: false,
  paths: true,
  labels: true,
  time: 0
};
const PARK_QUEUE = {
  battleship: ['PP-3P'],
  carrier: ['NL1-1', 'NL2-1'],
  atlas: ['A']
};
// Przebieg doku — ten sam co w demach 3D (fleetRacks.js — `createFleetDock`): obsada, alarm z falami, przylot, rząd
// dyżurny (wylot drogą przez wjazd K-7). Na starcie brak pancernika i dwóch nosicieli (do pokazu parkowania); Atlas
// jest w domu — przycisk „Atlas wraca do domu” najpierw go wypuszcza, a potem pokazuje przylot.
const D = createFleetDock(R, { empty: [...PARK_QUEUE.battleship, ...PARK_QUEUE.carrier], duty: LY.basin.duty });
// tory wylotu dyżurnych (nakładka „trasy”): z wnęki przez wjazd K-7 do ~6 tys. j. za skrętem w pas
const dutyLanes = D.duty.map((s) => {
  const d = s.pr.d;
  const lim = d[s.path.marks.gate1] + 6000;
  const out = [];
  for (let i = 0; i < d.length && d[i] <= lim; i += 3) out.push(s.path.pts[i]);
  return { s, pts: out };
});
const reset = () => D.reset();

function startParking(kind) {
  if (D.S.alarm || D.S.parking) return;
  if (kind === 'atlas') D.S.occ.delete('A');
  const id = PARK_QUEUE[kind].find((sid) => D.canPark(D.slotById.get(sid)));
  if (id) D.park(id);
}
function startAlarm() {
  D.alarm();
}
const ALARM_OPEN0 = D.T.open0;                     // pole siłowe gaśnie po sygnale
const ALARM_LAUNCH0 = D.T.launch0;                 // pierwsza fala stelaży po pełnym otwarciu
const LAUNCH_SPAN = D.T.span;
const ALARM_END = D.T.end;

// nakładka „trasy wyrzutu”: obrys wysuniętego stelaża i początek toru każdego okrętu (pierwsze 2 600 j. lotu)
const rackTracks = R.racks.map((r) => ({ r, out: R.rackPose(r, r.launch.t0 + r.launch.Te + 0.01, {}) }));
const shipLanes = R.slots.map((s) => {
  const F = s.flight;
  const pts = [];
  let d = 0;
  for (let k = 0; k < F.xs.length && d < 2600; k += 4) {
    if (pts.length) d += Math.hypot(F.xs[k] - pts[pts.length - 1][0], F.ys[k] - pts[pts.length - 1][1]);
    pts.push([F.xs[k], F.ys[k]]);
  }
  return { s, pts };
});
// obsada, alarm i przylot czyta się z przebiegu doku
Object.defineProperties(S, {
  occ: { get: () => D.S.occ },
  alarm: { get: () => D.S.alarm },
  parking: { get: () => D.S.parking }
});
const parkingPose = arrivalPose;

// ---------------------------------------------------------------------------
// Rysowanie

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
let Wd = 0;
let Hd = 0;
let DPR = 1;
const view = { cx: 0, cy: 7000, k: 0.05 };
const PANEL_W = 370;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  Wd = window.innerWidth;
  Hd = window.innerHeight;
  cv.width = Math.round(Wd * DPR);
  cv.height = Math.round(Hd * DPR);
  cv.style.width = `${Wd}px`;
  cv.style.height = `${Hd}px`;
}
/** Kadr: 'all' — dok i cały wachlarz wyrzutu, 'dock' — sam dok z halą. */
function fitView(mode = 'all') {
  const box = mode === 'dock' ? [-6200, 6200, 3000, 9900] : [-12500, 10500, 1200, 20500];
  const shot = document.body.classList.contains('shot');
  const usable = Wd - (shot ? 0 : PANEL_W) - 20;
  view.k = Math.min(usable / (box[1] - box[0]), (Hd - 20) / (box[3] - box[2]));
  view.cx = (box[0] + box[1]) / 2 + (shot ? 0 : PANEL_W / 2 / view.k);
  view.cy = (box[2] + box[3]) / 2;
}
const sx = (x) => (x - view.cx) * view.k + Wd / 2;
const sy = (y) => (y - view.cy) * view.k + Hd / 2;
function pathPoly(pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
  ctx.closePath();
}
function pathLine(pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
}
function fillPoly(pts, fill, stroke = null, lw = 1) {
  pathPoly(pts);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function segBand(x0, y0, x1, y1, w, fill) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * (w / 2);
  const ny = (dx / l) * (w / 2);
  fillPoly([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], fill);
}
function segLine(x0, y0, x1, y1, color, lwPx, dash = null) {
  ctx.beginPath();
  ctx.moveTo(sx(x0), sy(y0));
  ctx.lineTo(sx(x1), sy(y1));
  ctx.strokeStyle = color;
  ctx.lineWidth = lwPx;
  ctx.setLineDash(dash || []);
  ctx.stroke();
  ctx.setLineDash([]);
}
function rectPath(x, y, h, len, beam) {
  const c = Math.cos(h);
  const s = Math.sin(h);
  const hl = len / 2;
  const hw = beam / 2;
  const pts = [[hl, hw], [-hl, hw], [-hl, -hw], [hl, -hw]].map(([a, b]) => [x + c * a - s * b, y + s * a + c * b]);
  pathPoly(pts);
}
function label(text, x, y, { size = 11, color = '#9fb3c0', align = 'center', bold = false, bg = null } = {}) {
  ctx.font = `${bold ? '600 ' : ''}${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const X = sx(x);
  const Yy = sy(y);
  if (bg) {
    const w = ctx.measureText(text).width;
    const x0 = align === 'center' ? X - w / 2 : align === 'right' ? X - w : X;
    ctx.fillStyle = bg;
    ctx.fillRect(x0 - 5, Yy - size * 0.75, w + 10, size * 1.5);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, X, Yy);
}

// gwiazdy tła (w pikselach ekranu, stałe)
const stars = Array.from({ length: 260 }, (_, i) => {
  const h = (n) => { const v = Math.sin(n * 127.1 + i * 311.7) * 43758.5453; return v - Math.floor(v); };
  return [h(1), h(2), 0.3 + 0.7 * h(3)];
});

function drawShip(hullId, x, y, h, len, beam, alpha = 1, throttle = 0, strafe = 0) {
  if (alpha <= 0.01) return;
  const img = sprites[hullId];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(sx(x), sy(y));
  ctx.rotate(h);
  const L = len * view.k;
  const B = beam * view.k;
  if (throttle > 0.02) {
    // płomień silników za rufą
    const fl = L * (0.18 + 0.5 * throttle);
    const g = ctx.createLinearGradient(-L / 2, 0, -L / 2 - fl, 0);
    g.addColorStop(0, `rgba(200,235,255,${0.85 * throttle + 0.1})`);
    g.addColorStop(0.35, `rgba(110,180,255,${0.55 * throttle})`);
    g.addColorStop(1, 'rgba(60,120,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-L / 2 + L * 0.04, -B * 0.32);
    ctx.lineTo(-L / 2 - fl, 0);
    ctx.lineTo(-L / 2 + L * 0.04, B * 0.32);
    ctx.closePath();
    ctx.fill();
  }
  if (strafe) {
    // dysze boczne (jazda bokiem w hali): wylot po stronie przeciwnej do ruchu (strafe — znak ruchu w x świata;
    // oś poprzeczna kadłuba w świecie to (−sin h, cos h), więc wylot leży po stronie sin h · strafe)
    const side = Math.sign(Math.sin(h) * strafe) || 1;
    ctx.fillStyle = 'rgba(170,215,255,0.55)';
    for (const a of [-0.3, 0.3]) {
      ctx.beginPath();
      ctx.moveTo(L * a, side * B * 0.45);
      ctx.lineTo(L * a - L * 0.03, side * (B * 0.45 + B * 0.5));
      ctx.lineTo(L * a + L * 0.03, side * (B * 0.45 + B * 0.5));
      ctx.closePath();
      ctx.fill();
    }
  }
  if (img && img.complete && img.naturalWidth) ctx.drawImage(img, -L / 2, -B / 2, L, B);
  else { ctx.fillStyle = '#c8d2dc'; ctx.fillRect(-L / 2, -B / 2, L, B); }
  ctx.restore();
}

/**
 * Wózek-kołyska pod stępką: wąski wózek (dłuższy od kadłuba o 120 j. — wystaje z dziobu i rufy) i cztery klamry do
 * burt. Pusty (bez kadłuba): obrys stanowiska kreską w barwie klasy i zielona lampa „wolne”.
 */
function drawSled(x, y, h, len, beam, alpha = 1, empty = false, cls = null) {
  if (alpha <= 0.01) return;
  const c = Math.cos(h);
  const s = Math.sin(h);
  ctx.save();
  ctx.globalAlpha = alpha;
  if (empty) {
    rectPath(x, y, h, len + 40, beam + 40);
    ctx.strokeStyle = cls ? COLOR[cls] : '#7cc9ff';
    ctx.globalAlpha = alpha * 0.55;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = alpha;
  }
  const L = len + 120;
  const B = Math.min(beam * 0.42, 240);
  rectPath(x, y, h, L, B);
  ctx.fillStyle = '#39434d';
  ctx.fill();
  ctx.strokeStyle = '#8f7d3a';
  ctx.lineWidth = Math.max(1, 12 * view.k);
  ctx.stroke();
  // klamry do burt
  ctx.strokeStyle = '#e2b437';
  ctx.lineWidth = Math.max(1.2, 30 * view.k);
  for (const a of [-0.3, 0.3]) {
    for (const side of [-1, 1]) {
      const x0 = x + c * a * len - s * side * (B / 2);
      const y0 = y + s * a * len + c * side * (B / 2);
      const x1 = x + c * a * len - s * side * (beam / 2 + 26);
      const y1 = y + s * a * len + c * side * (beam / 2 + 26);
      ctx.beginPath();
      ctx.moveTo(sx(x0), sy(y0));
      ctx.lineTo(sx(x1), sy(y1));
      ctx.stroke();
    }
  }
  if (empty) {
    const px = x - c * (L / 2 - 40);
    const py = y - s * (L / 2 - 40);
    ctx.fillStyle = '#58e07a';
    ctx.beginPath();
    ctx.arc(sx(px), sy(py), Math.max(2, 38 * view.k), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function hazardAlong(x0, y0, x1, y1, w, step = 160) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l = Math.hypot(dx, dy);
  const n = Math.max(2, Math.round(l / step));
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 0.55) / n;
    segBand(x0 + dx * a, y0 + dy * a, x0 + dx * b, y0 + dy * b, w, i % 2 ? '#161616' : '#d9a92a');
  }
}

/** Tor: podsypka, dwie szyny i oś (przerywana w barwie `axis`). */
function track(x0, y0, x1, y1, gauge, axis, axisW = 12, dash = [6, 6]) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  segBand(x0, y0, x1, y1, gauge + 90, '#0a1016');
  for (const o of [-gauge / 2, gauge / 2]) segLine(x0 + nx * o, y0 + ny * o, x1 + nx * o, y1 + ny * o, '#56656f', Math.max(1, 14 * view.k));
  segLine(x0, y0, x1, y1, axis, Math.max(1, axisW * view.k), dash);
}

/** Przekształcenie stelaża: punkt z miejsca w doku → punkt w pozie `p` (środek, kurs ramy); `k` — skala (zjazd w dół). */
function rackMap(r, p, k = 1) {
  const c = Math.cos(p.h);
  const s = Math.sin(p.h);
  return (x, y) => {
    const fwd = (y - r.yc) * k;
    const right = (x - r.x) * k;
    return [p.x + c * fwd + s * right, p.y + s * fwd - c * right];
  };
}

/** Szyny wyrzutu w dnie doku (pod każdym stelażem do wrót) i kołyski głowic w hali — stałe części doku. */
function drawDockRails() {
  for (const r of R.racks) {
    const yEnd = R.doorInnerY(r.x) - 60;
    for (const o of [-0.42, 0.42]) {
      const x = r.x + o * r.halfW;
      segBand(x, r.yTop + 80, x, yEnd, 70, '#0a1117');
      segLine(x, r.yTop + 80, x, yEnd, '#3c4a56', Math.max(1, 18 * view.k));
    }
    hazardAlong(r.x - r.halfW * 0.6, yEnd, r.x + r.halfW * 0.6, yEnd, 50, 120);
  }
  // kołyski głowic (tu okręt siada po wlocie do hali) i krótki tor do stelaża
  const heads = [];
  for (const r of R.racks) {
    if (r.type === 'chevron') {
      const C = r.lines.reduce((a, ln) => (ln.C.len > a.len ? ln.C : a), r.lines[0].C);
      heads.push({ x: r.x, C });
    } else for (const col of r.cols) heads.push({ x: col.x, C: col.slots[0].C });
  }
  for (const hd of heads) {
    const cy = R.v.front1 + R.cfg.headPad + hd.C.len / 2;
    segLine(hd.x, cy, hd.x, R.hall.y1 + 40, 'rgba(226,72,60,0.55)', Math.max(1, 22 * view.k));
    rectPath(hd.x, cy, HALF_PI, hd.C.len + 60, hd.C.beam + 60);
    ctx.strokeStyle = 'rgba(124,201,255,0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Stelaż w pozie `p`: płyta ramy, tory wewnątrz (kręgosłup z obrotnicami i ramiona albo kolumny). */
function drawRack(r, p, alpha = 1, k = 1) {
  const M = rackMap(r, p, k);
  ctx.save();
  ctx.globalAlpha = alpha;
  // płyta ramy
  rectPath(p.x, p.y, p.h, r.len * k, 2 * r.halfW * k);
  ctx.fillStyle = 'rgba(16,24,32,0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,170,185,0.55)';
  ctx.lineWidth = Math.max(1, 14 * view.k);
  ctx.stroke();
  if (r.type === 'chevron') {
    // ramiona (czarne linie szkicu) i kręgosłup (czerwona linia szkicu)
    for (const ln of r.lines) {
      for (const arm of ln.arms) {
        const a = M(arm.node[0], arm.node[1]);
        const b = M(arm.end[0], arm.end[1]);
        track(a[0], a[1], b[0], b[1], 120, 'rgba(207,230,255,0.4)');
      }
    }
    const s0 = M(r.x, r.yTop);
    const s1 = M(r.x, r.spine.y1);
    track(s0[0], s0[1], s1[0], s1[1], 150, '#e2483c', 30, null);
    for (const ln of r.lines) {
      const n = M(r.x, ln.y0);
      ctx.beginPath();
      ctx.arc(sx(n[0]), sy(n[1]), Math.max(3, (ln.C.len / 2 + 50) * k * view.k), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(18,27,35,0.75)';
      ctx.fill();
      ctx.strokeStyle = '#7f93a3';
      ctx.lineWidth = Math.max(1, 12 * view.k);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx(n[0]), sy(n[1]), Math.max(2, 60 * view.k), 0, Math.PI * 2);
      ctx.fillStyle = '#e2483c';
      ctx.fill();
    }
  } else {
    for (const col of r.cols) {
      const a = M(col.x, r.yTop + 40);
      const b = M(col.x, r.yBot - 40);
      track(a[0], a[1], b[0], b[1], 170, 'rgba(242,211,107,0.5)', 12, [8, 6]);
    }
  }
  ctx.restore();
}

function drawPaths() {
  // tory dyżurnych: z wnęki szeregiem drogą, skręt w pas wyjazdu K-7, odbicie ku −s za wjazdem
  for (const { s, pts } of dutyLanes) {
    if (pts.length < 2) continue;
    ctx.save();
    pathLine(pts);
    ctx.strokeStyle = s.cls === 'frigate' ? 'rgba(242,211,107,0.32)' : 'rgba(143,227,154,0.32)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 5]);
    ctx.stroke();
    ctx.restore();
  }
  // obrys wysuniętego stelaża (przerywany) i początek toru każdego okrętu: fala 1 — pomarańczowo, fala 2 — niebiesko
  for (const { r, out } of rackTracks) {
    ctx.save();
    rectPath(out.x, out.y, HALF_PI, r.len, 2 * r.halfW);
    ctx.strokeStyle = r.type === 'chevron' ? 'rgba(124,201,255,0.35)' : r.home ? 'rgba(238,246,255,0.35)' : 'rgba(240,154,106,0.35)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  for (const { s, pts } of shipLanes) {
    if (pts.length < 2) continue;
    ctx.save();
    pathLine(pts);
    ctx.strokeStyle = s.rack.launch.wave === 0 ? 'rgba(240,154,106,0.45)' : 'rgba(124,201,255,0.45)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    const [x0, y0] = pts[pts.length - 2];
    const [x1, y1] = pts[pts.length - 1];
    const h = Math.atan2(y1 - y0, x1 - x0);
    const c = Math.cos(h);
    const sn = Math.sin(h);
    ctx.beginPath();
    ctx.moveTo(sx(x1 - c * 160 - sn * 110), sy(y1 - sn * 160 + c * 110));
    ctx.lineTo(sx(x1), sy(y1));
    ctx.lineTo(sx(x1 - c * 160 + sn * 110), sy(y1 - sn * 160 - c * 110));
    ctx.stroke();
    ctx.restore();
  }
}

function drawDoors(u, alarmT) {
  // pole siłowe w plecach doku: próg (pas ostrzegawczy od doku), zasłona — poświata pasa i jasny rdzeń z falami
  // biegnącymi od emiterów; na alarm połowy chowają się do emiterów
  const tNow = performance.now() / 1000;
  for (const lf of R.doors.leaves) {
    const C = R.doors.pose(lf, 0);
    const [a0, , c0, d0] = C.poly;
    hazardAlong(d0[0] + (a0[0] - d0[0]) * 0.12, d0[1] + (a0[1] - d0[1]) * 0.12, c0[0] + (C.poly[1][0] - c0[0]) * 0.12, c0[1] + (C.poly[1][1] - c0[1]) * 0.12, 40, 180);
    const P = R.doors.pose(lf, u);
    if (P.k < 0.002) continue;
    const [a, b, c2, d] = P.poly;
    fillPoly(P.poly, 'rgba(110,225,255,0.16)');
    const m0 = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
    const m1 = [(b[0] + c2[0]) / 2, (b[1] + c2[1]) / 2];
    segLine(m0[0], m0[1], m1[0], m1[1], 'rgba(150,240,255,0.9)', Math.max(1.5, 22 * view.k));
    const n = Math.max(3, Math.round(lf.len / 380));
    for (let k = 0; k < n; k++) {
      const f0 = (k + 0.15) / n;
      if (f0 > P.k) break;
      const f1 = Math.min(P.k, (k + 0.85) / n);
      const ph = (((tNow * 0.45 - k / n) % 1) + 1) % 1;
      const w = Math.exp(-ph * 7);
      const p0 = [a[0] + (b[0] - a[0]) * (f0 / P.k), a[1] + (b[1] - a[1]) * (f0 / P.k)];
      const p1 = [a[0] + (b[0] - a[0]) * (f1 / P.k), a[1] + (b[1] - a[1]) * (f1 / P.k)];
      const q0 = [p0[0] + (d[0] - a[0]) / 2, p0[1] + (d[1] - a[1]) / 2];
      const q1 = [p1[0] + (d[0] - a[0]) / 2, p1[1] + (d[1] - a[1]) / 2];
      segLine(q0[0], q0[1], q1[0], q1[1], `rgba(200,250,255,${0.15 + 0.75 * w})`, Math.max(1.5, 44 * view.k));
    }
  }
  for (const lf of R.doors.leaves) {
    const [px, py] = lf.pin;
    const r = Math.max(4, 260 * view.k);
    ctx.beginPath();
    ctx.arc(sx(px), sy(py), r, 0, Math.PI * 2);
    ctx.fillStyle = '#33414d';
    ctx.fill();
    ctx.strokeStyle = u < 0.999 ? '#7fe6ff' : '#5d6f7d';
    ctx.lineWidth = Math.max(1, 26 * view.k);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx(px), sy(py), r * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = '#1b232b';
    ctx.fill();
    if (alarmT != null) {
      const a = alarmT * 4;
      ctx.beginPath();
      ctx.moveTo(sx(px), sy(py));
      ctx.arc(sx(px), sy(py), r * 1.9, a, a + 0.7);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,70,50,0.35)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx(px), sy(py), r * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = (alarmT * 2) % 1 < 0.5 ? '#ff5a4a' : '#8a1f18';
      ctx.fill();
    }
  }
}

const _rp = {};
const _sp = {};
const _pp = {};
const _lp = {};
function frame() {
  const W = Wd;
  const H = Hd;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#030406';
  ctx.fillRect(0, 0, W, H);
  for (const [a, b, c] of stars) {
    ctx.fillStyle = `rgba(200,215,235,${0.15 + 0.45 * c})`;
    ctx.fillRect(a * W, b * H, c * 1.6, c * 1.6);
  }
  // ring i droga
  fillPoly(geo.ring, '#1b2229', '#2c3640', 1);
  fillPoly(geo.road, '#0b1117');
  ctx.save();
  pathLine(geo.roadCenter);
  ctx.strokeStyle = 'rgba(230,236,240,0.35)';
  ctx.lineWidth = Math.max(1, 16 * view.k);
  ctx.setLineDash([Math.max(3, 260 * view.k), Math.max(3, 220 * view.k)]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  for (const [pts, dir] of [[geo.laneIn, -1], [geo.laneOut, 1]]) {
    for (let i = 4; i < pts.length - 4; i += 9) {
      const [x, y] = pts[i];
      const [x2, y2] = pts[i + dir];
      const h = Math.atan2(y2 - y, x2 - x);
      const c = Math.cos(h);
      const s = Math.sin(h);
      const k = 110;
      ctx.beginPath();
      ctx.moveTo(sx(x - c * k - s * k), sy(y - s * k + c * k));
      ctx.lineTo(sx(x), sy(y));
      ctx.lineTo(sx(x - c * k + s * k), sy(y - s * k - c * k));
      ctx.strokeStyle = dir > 0 ? 'rgba(240,176,96,0.5)' : 'rgba(140,220,160,0.4)';
      ctx.lineWidth = Math.max(1, 18 * view.k);
      ctx.stroke();
    }
  }
  // dna doków kompleksu, dno suchego doku i wylotu
  for (const p of geo.pitFloors) fillPoly(p, '#0d141a');
  fillPoly(geo.dockFloor, '#0d151c');
  fillPoly(geo.mouthFloor, '#0d151c');
  ctx.save();
  pathPoly(geo.dockFloor);
  ctx.clip();
  for (let x = -6000; x <= 6000; x += 500) segLine(x, R.v.front1, x, DOCK_OUT, 'rgba(160,190,210,0.05)', 1);
  for (let y = 4500; y <= DOCK_OUT; y += 500) segLine(-6000, y, 6000, y, 'rgba(160,190,210,0.05)', 1);
  ctx.fillStyle = 'rgba(124,201,255,0.035)';
  ctx.fillRect(sx(-6000), sy(R.hall.y0), 12000 * view.k, (R.hall.y1 - R.hall.y0) * view.k);
  segLine(-6000, R.hall.y1, 6000, R.hall.y1, 'rgba(124,201,255,0.25)', 1, [5, 6]);
  ctx.restore();
  for (const p of geo.solids) fillPoly(p, '#26303a', '#36434f', 1);
  for (const p of geo.walls) fillPoly(p, '#2b3641', '#4a5a68', 1);

  // stan alarmu i pola siłowego (przebieg doku — `createFleetDock`)
  const at = S.alarm ? S.alarm.t : null;
  const doorU = D.doorU();
  const tau = D.tau;

  drawDockRails();
  if (S.paths) drawPaths();
  drawDoors(doorU, at);
  // rząd dyżurny: w wnękach (dziobem ku wjazdowi K-7) albo w drodze przez wyjazd K-7
  for (const s of D.duty) {
    if (!D.dutyPose(s, _sp)) continue;
    drawShip(s.hullId, _sp.x, _sp.y, _sp.h, s.len, s.beam, _sp.fade, _sp.throttle);
  }

  // stelaże (z wózkami pod stępkami; dolne nosiciele na wysuwanych poprzecznicach), potem okręty
  const parkSlot = S.parking ? S.parking.slot : null;
  for (const r of R.racks) {
    D.rackPose(r, _rp);
    drawRack(r, _rp, 1, 1);
    for (const slot of r.slots) {
      if (slot === parkSlot) continue;
      D.sledPose(slot, _lp);
      if (slot.shift && Math.abs(_lp.x - slot.x) > 1) {
        segBand(slot.x, _lp.y, _lp.x, _lp.y, 150, '#0a1117');
        segLine(slot.x, _lp.y, _lp.x, _lp.y, '#e2b437', Math.max(1, 26 * view.k));
      }
      // po zwolnieniu wózek zostaje na stelażu pusty
      drawSled(_lp.x, _lp.y, _lp.h, slot.len, slot.beam, 1, !_lp.loaded, slot.cls);
    }
  }
  for (const slot of R.slots) {
    if (slot === parkSlot || !D.shipPose(slot, _sp)) continue;
    drawShip(slot.hullId, _sp.x, _sp.y, _sp.h, slot.len, slot.beam, _sp.fade, _sp.throttle);
  }
  if (S.parking) {
    const P = S.parking;
    const slot = P.slot;
    parkingPose(P.plan, P.t, _pp);
    rectPath(slot.x, slot.y, slot.h, slot.len + 40, slot.beam + 40);
    ctx.save();
    ctx.strokeStyle = COLOR[slot.cls];
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.restore();
    if (_pp.phase === 'clamp' || _pp.phase === 'ride') drawSled(_pp.x, _pp.y, _pp.h, slot.len, slot.beam, _pp.sled);
    else {
      // pusty wózek wyjeżdża ze stanowiska na kołyskę głowicy tak, żeby stał tam, zanim okręt usiądzie
      arrivalSledPose(P.plan, P.t, _lp);
      drawSled(_lp.x, _lp.y, _lp.h, slot.len, slot.beam, 1, true, slot.cls);
    }
    drawShip(slot.hullId, _pp.x, _pp.y, _pp.h, slot.len, slot.beam, 1, _pp.throttle, _pp.strafe || 0);
    if (_pp.phase === 'clamp') {
      ctx.save();
      ctx.globalAlpha = 0.6 * (1 - Math.abs(_pp.clamp * 2 - 1));
      rectPath(_pp.x, _pp.y, _pp.h, slot.len + 200, slot.beam + 170);
      ctx.strokeStyle = '#e2b437';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    if (_pp.phase === 'ride' && _pp.turning) {
      ctx.beginPath();
      ctx.arc(sx(_pp.x), sy(_pp.y), Math.max(4, (0.5 * Math.hypot(slot.len, slot.beam) + 70) * view.k), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(226,72,60,0.6)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  if (S.labels) drawLabels(at, tau);
  if (at != null && tau < 0) {
    const a = 0.12 + 0.1 * Math.sin(at * 6);
    ctx.strokeStyle = `rgba(255,70,50,${a})`;
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, W - 14, H - 14);
  }
}

function drawLabels(at, tau) {
  const f1 = R.v.front1;
  label('DROGA RINGU  →', -5600, vRoadC + 650, { size: 11, color: '#c9a36b' });
  label('←  DROGA RINGU', -5600, vRoadC - 650, { size: 11, color: '#8cc6a0' });
  label('WJAZD K-7', geo.gate[0], geo.gate[1], { size: 12, color: '#9fb3c0', bold: true });
  label('RING', 0, -700, { size: 12, color: '#6b7b88', bold: true });
  label('WYLOT NA DROGĘ', 0, (R.v.road + f1) / 2, { size: 10, color: '#7cc9ff' });
  label('HALA PRZYJĘĆ — okręt siada na kołysce swojego stelaża', -2300, R.hall.y0 + 260, { size: 10, color: '#7cc9ff', bg: 'rgba(5,10,15,0.6)' });
  label('rząd dyżurny — na alarm drogą przez wyjazd K-7', -3300, R.v.road - 380, { size: 10, color: '#8193a0', bg: 'rgba(5,10,15,0.5)' });
  label('rząd dyżurny', 3200, R.v.road - 380, { size: 10, color: '#8193a0', bg: 'rgba(5,10,15,0.5)' });
  label('WYJAZD K-7', F.arcLocal(LY.gate.laneOut.s, R.v.road + 1350).x, R.v.road + 1350 + 260, { size: 10, color: '#f0b060' });
  if (tau < 0) {
    for (const r of R.racks) {
      const n = r.slots.length;
      const cls = r.slots[0].cls;
      const text = r.home ? 'ATLAS — dom' : `${NAME_PL[cls].toUpperCase()} ×${n}`;
      label(text, r.x, r.yBot + 260, { size: 11, color: COLOR[cls], bold: true, bg: 'rgba(5,10,15,0.6)' });
    }
  }
  const open = at != null && at >= ALARM_OPEN0;
  label(open ? 'POLE SIŁOWE ZGASZONE — PLECY DOKU' : 'POLE SIŁOWE — PLECY DOKU', 0, DOCK_OUT + 380, { size: 12, color: at != null ? '#ff8a7a' : '#7fe6ff', bold: true, bg: 'rgba(5,10,15,0.6)' });
  if (S.paths && tau < 0) label('fala 1 (Atlas, nosiciele): wysuw, rozsuw dolnej pary, start prosto · fala 2 (jodełki): pancerniki wzdłuż ramion', 0, 15200, { size: 10, color: '#8ea7b8', bg: 'rgba(5,10,15,0.6)' });
}

// ---------------------------------------------------------------------------
// Panel i HUD

const hud = document.getElementById('hud');
const acts = document.getElementById('acts');
const btn = (html, cls, on) => {
  const b = document.createElement('button');
  b.innerHTML = html;
  if (cls) b.className = cls;
  b.onclick = on;
  acts.appendChild(b);
  return b;
};
const bPark1 = btn('1 · Pancernik na stelaż<small>z drogi do hali, bokiem nad kołyskę, kręgosłup, obrotnica 45°, ramię</small>', '', () => startParking('battleship'));
const bPark2 = btn('2 · Nosiciel na stelaż<small>z hali bokiem na głowicę kolumny, wózek w dół</small>', '', () => startParking('carrier'));
const bPark3 = btn('3 · Atlas wraca do domu<small>prosto z wylotu na kołyskę w osi doku</small>', '', () => startParking('atlas'));
const bAlarm = btn(`A · Alarm: zgaś pole w plecach i wypuść flotę<small>pole gaśnie w ${R.doors.time} s; dyżurne drogą przez wyjazd K-7; fala 1 — Atlas i nosiciele, fala 2 — jodełki; stelaże wysuwają się za plecy doku i wracają</small>`, 'alarm', startAlarm);
btn('R · Stan początkowy', '', reset);
btn('F · Kadr: cały wyrzut / G · sam dok', '', () => fitView('all'));

const toggles = document.getElementById('toggles');
for (const [key, text] of [['paths', 'trasy wyrzutu stelaży'], ['labels', 'opisy']]) {
  const l = document.createElement('label');
  const c = document.createElement('input');
  c.type = 'checkbox';
  c.checked = S[key];
  c.onchange = () => { S[key] = c.checked; };
  l.append(c, document.createTextNode(text));
  toggles.appendChild(l);
}
const speedBox = document.getElementById('speed');
const speedBtns = [1, 2, 4, 8].map((v) => {
  const b = document.createElement('button');
  b.textContent = `×${v}`;
  b.onclick = () => { S.speed = v; };
  speedBox.appendChild(b);
  return b;
});
const info = document.getElementById('info');
{
  const counts = {};
  for (const s of R.slots) counts[s.cls] = (counts[s.cls] || 0) + 1;
  const alert = D.duty.reduce((m, a) => ((m[a.cls] = (m[a.cls] || 0) + 1), m), {});
  const rows = ['battleship', 'carrier', 'atlas', 'destroyer', 'frigate'].map((cls) => {
    const C = FLEET_CLASSES[cls];
    return `<tr><td><span class="sw" style="background:${COLOR[cls]}"></span>${C.label} ${Math.round(C.len)} × ${Math.round(C.beam)}</td><td>${counts[cls] || ''}</td><td>${alert[cls] || ''}</td></tr>`;
  });
  info.innerHTML = `<tr><th>klasa (długość × szerokość)</th><th>stelaże</th><th>dyżurne</th></tr>${rows.join('')}`;
  const types = R.racks.map((r) => (r.type === 'chevron' ? 'jodełka' : r.home ? 'Atlas' : 'kolumny')).join(' · ');
  document.getElementById('note').innerHTML =
    `${R.racks.length} stelaży obok siebie (${types}), przypiętych do doku: przy alarmie pole siłowe w plecach doku gaśnie (zasłona chowa się do emiterów w narożach ścian bocznych), a stelaże wysuwają się po szynach o ${Math.round(R.racks[0].launch.E)} j. za plecy doku (tył zostaje w doku), wypuszczają okręty i wracają. ` +
    `Fala 1 — Atlas i nosiciele naraz: dolne nosiciele rozjeżdżają się na boki, górne startują prosto środkiem. Fala 2 — jodełki, gdy fala 1 wraca: pancerniki lecą wzdłuż ramion pod 45° (najpierw zewnętrzne, potem wewnętrzne lewej i prawej jodełki). ` +
    `Pole wraca ${Math.round(D.T.closeEnd)} s po sygnale. Dok bez zmiany wymiarów: ściana tylna z dokami i pas MEGA za dokiem znikają, w ich miejscu pole siłowe. ` +
    `Rząd dyżurny (${D.duty.length} wnęk skośnych od strony drogi, dziobem ku wjazdowi K-7): na sygnał okręty wysuwają się na drogę i kolejno od wjazdu, dwoma szeregami, wylatują pasem wyjazdu K-7 — pierwszy w przestrzeni po ${D.T.duty.firstOut.toFixed(0)} s, ostatni rusza po ${D.T.duty.lastStart.toFixed(0)} s.`;
}

function hudText() {
  const at = S.alarm ? S.alarm.t : null;
  let phase = 'POSTÓJ';
  let extra = '';
  if (at != null) {
    const [w1, w2] = D.T.waves;
    const a = (t) => `<span class="alarm">${t}</span>`;
    if (at < D.T.open0) phase = a('ALARM');
    else if (D.tau < 0) phase = a('ALARM — POLE SIŁOWE GAŚNIE');
    else if (at < w1.release) phase = a('FALA 1 — WYSUW: ATLAS I NOSICIELE');
    else if (at < w2.t0) phase = a('FALA 1 — START');
    else if (at < w2.release) phase = a(at < w1.back0 ? 'FALA 1 ODCHODZI, JODEŁKI SIĘ WYSUWAJĄ' : 'FALA 1 WRACA, JODEŁKI SIĘ WYSUWAJĄ');
    else if (at < w2.releaseLast + 1) phase = a('FALA 2 — PANCERNIKI WZDŁUŻ RAMION');
    else if (at < D.T.closeStart) phase = 'STELAŻE WRACAJĄ';
    else if (at < D.T.closeEnd) phase = 'POLE SIŁOWE WRACA';
    else phase = 'FLOTA WYSZŁA — POLE STOI';
    const o = {};
    let onRack = 0;
    let free = 0;
    for (const s of R.slots) {
      if (!S.occ.has(s.id)) continue;
      if (!D.shipPose(s, o)) continue;
      if (o.attached) onRack++;
      else free++;
    }
    const dc = D.dutyCounts();
    extra = `\nczas alarmu ${at.toFixed(1)} s\nna stelażach ${onRack} · w locie ${free}\ndyżurne: ${dc.moving} w drodze przez wyjazd K-7${dc.park ? ` · ${dc.park} w wnękach` : ''}`;
  } else if (S.parking) {
    const P = S.parking;
    const o = parkingPose(P.plan, P.t, {});
    const names = { fly: 'przylot (lot własny)', strafe: 'jazda bokiem nad kołyskę stelaża', clamp: 'klamry kołyski', ride: o.turning ? 'wózek: obrotnica' : 'wózek po stelażu' };
    phase = `PARKOWANIE — ${P.slot.C.label}`;
    extra = `\n${names[o.phase] || ''} · ${P.t.toFixed(1)} / ${P.plan.T.toFixed(1)} s`;
  }
  const occ = R.slots.filter((s) => S.occ.has(s.id)).length;
  return `<span class="phase">${phase}</span>${extra}\nna stelażach w doku ${occ} / ${R.slots.length} · tempo ×${S.speed}${S.paused ? ' · PAUZA' : ''}`;
}

// ---------------------------------------------------------------------------
// Pętla, mysz, klawisze

let last = performance.now();
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!S.paused) advance(dt * S.speed);
  frame();
  hud.innerHTML = hudText();
  bPark1.disabled = !!(S.alarm || S.parking) || PARK_QUEUE.battleship.every((id) => S.occ.has(id));
  bPark2.disabled = !!(S.alarm || S.parking) || PARK_QUEUE.carrier.every((id) => S.occ.has(id));
  bPark3.disabled = !!(S.alarm || S.parking);
  bAlarm.disabled = !!S.alarm;
  speedBtns.forEach((b, i) => b.classList.toggle('on', [1, 2, 4, 8][i] === S.speed));
  requestAnimationFrame(tick);
}
function advance(d) {
  S.time += d;
  D.step(d);
}

let drag = null;
cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy }; cv.classList.add('drag'); cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => {
  if (!drag) return;
  view.cx = drag.cx - (e.clientX - drag.x) / view.k;
  view.cy = drag.cy - (e.clientY - drag.y) / view.k;
});
cv.addEventListener('pointerup', () => { drag = null; cv.classList.remove('drag'); });
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const wx = (e.clientX - Wd / 2) / view.k + view.cx;
  const wy = (e.clientY - Hd / 2) / view.k + view.cy;
  view.k = Math.min(0.6, Math.max(0.01, view.k * Math.exp(-e.deltaY * 0.0012)));
  view.cx = wx - (e.clientX - Wd / 2) / view.k;
  view.cy = wy - (e.clientY - Hd / 2) / view.k;
}, { passive: false });
window.addEventListener('keydown', (e) => {
  if (e.key === '1') startParking('battleship');
  else if (e.key === '2') startParking('carrier');
  else if (e.key === '3') startParking('atlas');
  else if (e.key === 'a' || e.key === 'A') startAlarm();
  else if (e.key === 'r' || e.key === 'R') reset();
  else if (e.key === 'l' || e.key === 'L') { S.paths = !S.paths; toggles.querySelector('input').checked = S.paths; }
  else if (e.key === 'f' || e.key === 'F') fitView('all');
  else if (e.key === 'g' || e.key === 'G') fitView('dock');
  else if (e.key === ' ') { S.paused = !S.paused; e.preventDefault(); }
});
window.addEventListener('resize', () => { resize(); fitView('all'); });

// API do zrzutów i sprawdzania
window.__stelaze = {
  racks: R,
  state: S,
  reset,
  park: startParking,
  alarm: startAlarm,
  /** Stan alarmu w chwili t [s] od sygnału (pole gaśnie po `open0` s, fala 1 stelaży po zgaszeniu pola). */
  seekAlarm(t) { D.S.parking = null; D.S.alarm = { t: Math.min(t, ALARM_END) }; },
  /** Parkowanie kadłuba `kind` w chwili t [s] od pojawienia się na drodze. */
  seekPark(kind, t) { D.S.alarm = null; D.S.parking = null; startParking(kind); if (D.S.parking) D.S.parking.t = t; },
  dock: D,
  view,
  fit: fitView,
  times: { open0: ALARM_OPEN0, launch0: ALARM_LAUNCH0, span: LAUNCH_SPAN, end: ALARM_END, waves: D.T.waves, closeStart: D.T.closeStart, closeEnd: D.T.closeEnd, duty: D.T.duty }
};

try {
  reset();
  resize();
  fitView(params.get('kadr') === 'dok' ? 'dock' : 'all');
  const seek = params.get('alarm');
  if (seek != null) window.__stelaze.seekAlarm(Number(seek));
  if (params.get('pauza') === '1') S.paused = true;
  requestAnimationFrame(tick);
} catch (err) {
  const box = document.getElementById('errors');
  box.style.display = 'block';
  box.textContent = String(err && err.stack || err);
  throw err;
}
