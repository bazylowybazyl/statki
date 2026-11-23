// DZIELNICE RINGU — KOLEJ RINGU: SIEĆ TORÓW (czysta geometria, bez three i DOM; test: tests/ringKolej.test.mjs).
//
// Prośba użytkownika (2026-11-22): „stworzenie systemu transportowego pociągowego … zauważ, że jeździ tam [pociąg
// dworca], jednak nie wjeżdża na ring — wykorzystaj pylony, żeby transportować pociąg z dzielnic na ring; musisz
// obrócić go w płaszczyźnie — niech wjedzie w pylon i wyjedzie od boku pylonu na płaszczyźnie ringu. Niech zbiera
// ludzi (workforce) na ringu i zawozi do dworca itp. Dorób również pociągi towarowe jeżdżące po autostradzie ringa.”
//
// SIEĆ (wszystkie tory jednokierunkowe — nic się nie krzyżuje w poziomie):
//   • MAGISTRALA na kratownicy pod drogą (autostrada ringu): tor E (oś drogi +100, ku +s, strona przestrzeni) i tor W
//     (−100, ku −s) — ruch prawostronny jak na drodze; na końcach łuku PĘTLE NAWROTNE (E → W i W → E), więc tory
//     tworzą zamknięty obieg. Przy każdym przystanku z deklaracji dzielnicy (`railStop`) BOCZNICA na peronie (oś ±330):
//     pociąg staje poza torem głównym, więc postój nie blokuje jadących za nim (wniosek z huty: postój na pasie zatykał
//     regały). Peron po stronie +1 obsługuje tor E, po stronie −1 — tor W.
//   • OBEJŚCIE STOCZNI: w porcie kratownicą jeżdżą wózki z kadłubami (płozy na pasach górnych, obrót na obrotnicy
//     skrzyżowania zamiata koło ~900 j. na wysokości płóz) — tam oba tory odsuwają się od osi (±400) i schodzą pod
//     poziom płóz (główka szyny h −770), więc pociągi mijają wózki i obrotnicę dołem.
//   • KOLEJ HABITATU (pasażerska): z toru W odgałęzienie skręca ku ringowi, przechodzi pod rzędem przy ringu i wjeżdża
//     w korzeń PYLONU (pylon zjazdowy); w pylonie skład OBRACA SIĘ o 90° wokół osi jazdy (przechył β 0 → 90°), bo
//     podłoga habitatu jest prostopadła do płaszczyzny gry, a przy stopie łukiem w płaszczyźnie gry wychodzi BOKIEM
//     STOPY na tor habitatu (koła ku podłodze, dach ku +v). Tor biegnie ESTAKADĄ 200 j. nad podłogą ku +s pasem
//     przemysłowym (z świata −100, przez stopy innych pylonów jak przez bramy) do pylonu wjazdowego, którym skład wraca
//     obrotem na magistralę (tor W) — przed przystankami dworca. Jedna pętla: W → pylon → habitat → pylon → W → dworzec.
//     Estakada, nie tor na samej podłodze: kamera gry patrzy wzdłuż podłogi (−h), a zabudowa habitatu bliżej kamery
//     (do 125 j. nad podłogą) zasłaniała skład stojący na podłodze.
//
// Geometria w układzie łuku: s — długość wzdłuż ringu na promieniu R0, v — odległość promieniowa od krawędzi ścian
// ringu, h — wysokość (z świata, + ku kamerze), β — przechył wokół osi jazdy (0 — dach ku kamerze, +90° na podłodze —
// dach ku +v). Ścieżka to gęsta łamana (s, v, h, β) przeliczona na układ wspólny (x, h, z); `edgeSample` daje punkt
// i przechył w dowolnej odległości. Łuki liczone w (s, v) — w świecie lekko rozciągnięte (×ringScale), styczność na
// złączach zostaje (pochodne ∂s, ∂v przechodzą na kierunek styczny i promieniowy).
import { RING_V, yardPoint } from './uklad.js';

/** Nastawy sieci (j. świata; h — z świata). */
export const KOLEJ = Object.freeze({
  gauge: 64,
  hTruss: -424,        // główka szyny na kratownicy (spód wagonu −416 — jak skład dworca na pasach górnych)
  hRow: -360,          // pod rzędem przy ringu (wierzch wagonu −296 < stępka rzędu −286)
  hLow: -770,          // obejście portu: pod płozami wózków stoczni (h −411…−357) i pod pasem dolnym kratownicy
  hFloor: -100,        // tor habitatu: oś w poprzek wstęgi (z świata; pas przemysłowy ±500)
  // główka szyny na ESTAKADZIE habitatu, 200 j. nad podłogą (−1 500): zabudowa przy pasie przemysłowym ma do 125 j.
  // (HALO_CITY.maxHeight przemysł i ogrody), więc skład jedzie nad dachami — z kamery gry (wzdłuż −h) dachy bliżej
  // kamery nie zasłaniają go jak toru na samej podłodze; koła nadal ku podłodze, dach ku +v
  vFloor: -1300,
  trackOff: 100,       // tory magistrali od osi drogi
  sidingOff: 330,      // bocznica przy peronie (peron od ±215)
  sidingRamp: 700,     // rozjazd bocznicy: przesunięcie 230 j. na 700 j.
  bypassOff: 400,      // obejście stoczni: tory od osi kratownicy
  bypassRamp: 1600,
  junctionR: 800,      // łuk odgałęzienia magistrala ↔ pylon
  footR: 400,          // łuk przy stopie pylonu (zjazd na podłogę bokiem stopy)
  hairpinR: 700,       // pętla nawrotna
  hairpinShift: 600,
  hairpinRamp: 1600,
  hairpinMargin: 600,  // od końca kratownicy
  pylonStep: 4500,     // rozstaw pylonów (kit/pylonyRingu.js — PYLON.step)
  pylonFootHalf: 525,  // pół szerokości stopy pylonu przy podłodze
  floorStationLen: 700,
  margin: 300
});
const K = KOLEJ;

const smooth = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Ścieżka-żółw w (s, v): odcinki, łuki i przesunięcia boczne; h i β przechodzą płynnie (smoothstep). */
class Turtle {
  constructor(s, v, dir, h, beta) {
    this.pts = [[s, v, h, beta]];
    this.s = s;
    this.v = v;
    this.dx = dir[0];
    this.dy = dir[1];
    this.h = h;
    this.beta = beta;
  }
  line(len, { h = this.h, beta = this.beta, step = 20 } = {}) {
    const n = Math.max(1, Math.ceil(len / step));
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const e = smooth(u);
      this.pts.push([this.s + this.dx * len * u, this.v + this.dy * len * u, this.h + (h - this.h) * e, this.beta + (beta - this.beta) * e]);
    }
    this.s += this.dx * len;
    this.v += this.dy * len;
    this.h = h;
    this.beta = beta;
    return this;
  }
  /** Łuk promienia R o kąt `turn` (+ przeciwnie do wskazówek w (s, v), środek po lewej normalnej). */
  arc(R, turn, { h = this.h, beta = this.beta, step = 10 } = {}) {
    const sg = Math.sign(turn);
    const nx = -this.dy * sg;
    const ny = this.dx * sg;
    const cx = this.s + nx * R;
    const cy = this.v + ny * R;
    const a0 = Math.atan2(this.v - cy, this.s - cx);
    const n = Math.max(2, Math.ceil((Math.abs(turn) * R) / step));
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const a = a0 + turn * u;
      const e = smooth(u);
      this.pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a), this.h + (h - this.h) * e, this.beta + (beta - this.beta) * e]);
    }
    const c = Math.cos(turn);
    const sn = Math.sin(turn);
    const dx = this.dx * c - this.dy * sn;
    const dy = this.dx * sn + this.dy * c;
    this.s = cx + R * Math.cos(a0 + turn);
    this.v = cy + R * Math.sin(a0 + turn);
    this.dx = Math.round(dx * 1e9) / 1e9;
    this.dy = Math.round(dy * 1e9) / 1e9;
    this.h = h;
    this.beta = beta;
    return this;
  }
  /** Przesunięcie boczne (krzywa S): `len` wzdłuż kierunku, `lateral` po lewej normalnej. */
  shift(len, lateral, { h = this.h, beta = this.beta, step = 16 } = {}) {
    const n = Math.max(2, Math.ceil(len / step));
    const nx = -this.dy;
    const ny = this.dx;
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const e = smooth(u);
      this.pts.push([this.s + this.dx * len * u + nx * lateral * e, this.v + this.dy * len * u + ny * lateral * e, this.h + (h - this.h) * e, this.beta + (beta - this.beta) * e]);
    }
    this.s += this.dx * len + nx * lateral;
    this.v += this.dy * len + ny * lateral;
    this.h = h;
    this.beta = beta;
    return this;
  }
}

/** Próbki toru wzdłuż s (od s0 do s1 w kierunku jazdy) z funkcją (s) → [v, h]; `cuts` — s, w których musi być próbka. */
function alongS(s0, s1, fn, cuts = [], step = 24) {
  const dir = Math.sign(s1 - s0) || 1;
  const marks = [s0, s1, ...cuts.filter((c) => (c - s0) * dir > 0 && (s1 - c) * dir > 0)].sort((a, b) => (a - b) * dir);
  const pts = [];
  for (let k = 0; k + 1 < marks.length; k++) {
    const a = marks[k];
    const b = marks[k + 1];
    const n = Math.max(1, Math.ceil(Math.abs(b - a) / step));
    for (let i = k === 0 ? 0 : 1; i <= n; i++) {
      const s = a + ((b - a) * i) / n;
      const [v, h] = fn(s);
      pts.push([s, v, h, 0]);
    }
  }
  return pts;
}

/** Ramka przesunięcia (0 → 1 → 0) z rampami smoothstep na [a, a+r] i [b−r, b]. */
function plateau(s, a, b, r) {
  if (s <= a || s >= b) return 0;
  if (s < a + r) return smooth((s - a) / r);
  if (s > b - r) return smooth((b - s) / r);
  return 1;
}

// ---------------------------------------------------------------------------
// Krawędzie i węzły

/**
 * Krawędź sieci z próbek (s, v, h, β): układ wspólny x, z (yardPoint), h, β, odległość narastająca `cum`, ograniczenie
 * prędkości z krzywizny i tempa obrotu (`vlim`), strefy wolnej jazdy (`slow`).
 */
function makeEdge(id, kind, name, pts) {
  // bez powtórzonych punktów (złącza prymitywów)
  const clean = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const q = clean[clean.length - 1];
    if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-6) { q[3] = p[3]; continue; }
    clean.push(p);
  }
  const n = clean.length;
  const e = {
    id, kind, name, n,
    s: new Float64Array(n), v: new Float64Array(n),
    x: new Float64Array(n), h: new Float64Array(n), z: new Float64Array(n), beta: new Float64Array(n),
    cum: new Float64Array(n), vlim: new Float32Array(n),
    len: 0, from: -1, to: -1, stops: [], slow: []
  };
  const w = [0, 0];
  for (let i = 0; i < n; i++) {
    const [s, v, h, b] = clean[i];
    yardPoint(s, v, w);
    e.s[i] = s;
    e.v[i] = v;
    e.x[i] = w[0];
    e.z[i] = w[1];
    e.h[i] = h;
    e.beta[i] = b;
    if (i) e.cum[i] = e.cum[i - 1] + Math.hypot(e.x[i] - e.x[i - 1], e.h[i] - e.h[i - 1], e.z[i] - e.z[i - 1]);
  }
  e.len = e.cum[n - 1];
  computeLimits(e);
  return e;
}

/** Ograniczenia prędkości: przyspieszenie poprzeczne (krzywizna w 3D) i tempo obrotu składu wokół osi. */
const A_LAT = 110;          // j./s²
const ROLL_RATE = 0.55;     // rad/s
const V_FREE = 900;
function computeLimits(e) {
  const n = e.n;
  const raw = new Float32Array(n).fill(V_FREE);
  for (let i = 1; i + 1 < n; i++) {
    // krzywizna z punktów oddalonych o ~60 j. (gęste próbki dają szum)
    let a = i;
    let b = i;
    while (a > 0 && e.cum[i] - e.cum[a] < 60) a--;
    while (b < n - 1 && e.cum[b] - e.cum[i] < 60) b++;
    const ax = e.x[i] - e.x[a]; const ah = e.h[i] - e.h[a]; const az = e.z[i] - e.z[a];
    const bx = e.x[b] - e.x[i]; const bh = e.h[b] - e.h[i]; const bz = e.z[b] - e.z[i];
    const la = Math.hypot(ax, ah, az);
    const lb = Math.hypot(bx, bh, bz);
    if (la < 1e-6 || lb < 1e-6) continue;
    const cos = clamp((ax * bx + ah * bh + az * bz) / (la * lb), -1, 1);
    const ang = Math.acos(cos);
    const k = ang / ((la + lb) / 2);
    let lim = k > 1e-7 ? Math.sqrt(A_LAT / k) : V_FREE;
    const dB = Math.abs(e.beta[b] - e.beta[a]) / Math.max(1e-6, e.cum[b] - e.cum[a]);
    if (dB > 1e-7) lim = Math.min(lim, ROLL_RATE / dB);
    raw[i] = Math.min(V_FREE, lim);
  }
  if (n > 2) { raw[0] = raw[1]; raw[n - 1] = raw[n - 2]; }
  // minimum w oknie ±50 j. (skład nie przyspiesza w środku łuku z szumu próbek)
  for (let i = 0; i < n; i++) {
    let m = raw[i];
    for (let j = i - 1; j >= 0 && e.cum[i] - e.cum[j] < 50; j--) if (raw[j] < m) m = raw[j];
    for (let j = i + 1; j < n && e.cum[j] - e.cum[i] < 50; j++) if (raw[j] < m) m = raw[j];
    e.vlim[i] = m;
  }
  // strefy wolnej jazdy (do przeglądu z wyprzedzeniem): ciągi próbek poniżej V_FREE
  e.slow = [];
  let cur = null;
  for (let i = 0; i < n; i++) {
    const lim = e.vlim[i];
    if (lim < 600) {
      if (!cur) cur = { d0: e.cum[i], d1: e.cum[i], v: lim };
      cur.d1 = e.cum[i];
      if (lim < cur.v) cur.v = lim;
      if (cur.d1 - cur.d0 > 160) { e.slow.push(cur); cur = null; }
    } else if (cur) { e.slow.push(cur); cur = null; }
  }
  if (cur) e.slow.push(cur);
}

/** Indeks próbki przed odległością d (wyszukiwanie binarne). */
export function edgeIndex(e, d) {
  if (d <= 0) return 0;
  if (d >= e.len) return e.n - 2;
  let lo = 0;
  let hi = e.n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (e.cum[mid] <= d) lo = mid; else hi = mid;
  }
  return lo;
}

/** Punkt krawędzi w odległości d: out = { x, h, z, beta, s, v } (interpolacja liniowa). */
export function edgeSample(e, d, out) {
  const i = edgeIndex(e, d);
  const j = Math.min(e.n - 1, i + 1);
  const span = e.cum[j] - e.cum[i];
  const u = span > 1e-9 ? clamp((d - e.cum[i]) / span, 0, 1) : 0;
  out.x = e.x[i] + (e.x[j] - e.x[i]) * u;
  out.h = e.h[i] + (e.h[j] - e.h[i]) * u;
  out.z = e.z[i] + (e.z[j] - e.z[i]) * u;
  out.beta = e.beta[i] + (e.beta[j] - e.beta[i]) * u;
  out.s = e.s[i] + (e.s[j] - e.s[i]) * u;
  out.v = e.v[i] + (e.v[j] - e.v[i]) * u;
  return out;
}

/**
 * Rama toru w odległości d: punkt (główka szyny), T — wzdłuż jazdy, U — „w górę” toru (z przechyłu β: 0 — ku +h,
 * 90° — w płaszczyźnie gry), N = T × U (w bok). `span` — połowa odcinka do kierunku T. out = { x, h, z, tx…, ux…, nx…, beta }.
 */
const _f0 = {};
const _f1 = {};
export function edgeFrame(e, d, out, span = 12) {
  edgeSample(e, Math.max(0, d - span), _f0);
  edgeSample(e, Math.min(e.len, d + span), _f1);
  edgeSample(e, d, out);
  frameFrom(_f1.x - _f0.x, _f1.h - _f0.h, _f1.z - _f0.z, out.beta, out);
  return out;
}
/** Osie T, U, N z kierunku (dx, dh, dz) i przechyłu β (U0 = +h prostopadle do T, obrót wokół T o β). */
export function frameFrom(dx, dh, dz, beta, out) {
  const tl = Math.hypot(dx, dh, dz) || 1;
  const tx = dx / tl;
  const th = dh / tl;
  const tz = dz / tl;
  let ux = -th * tx;
  let uh = 1 - th * th;
  let uz = -th * tz;
  const ul = Math.hypot(ux, uh, uz) || 1;
  ux /= ul; uh /= ul; uz /= ul;
  const sx = th * uz - tz * uh;
  const sh = tz * ux - tx * uz;
  const sz = tx * uh - th * ux;
  const cb = Math.cos(beta);
  const sb = Math.sin(beta);
  out.tx = tx; out.th = th; out.tz = tz;
  out.ux = cb * ux + sb * sx;
  out.uh = cb * uh + sb * sh;
  out.uz = cb * uz + sb * sz;
  out.nx = th * out.uz - tz * out.uh;
  out.nh = tz * out.ux - tx * out.uz;
  out.nz = tx * out.uh - th * out.ux;
  return out;
}
/** Kwaternion [x, y, z, w] obrotu, który kładzie oś x bryły na T, y na U, z na N (układ wspólny: x, h, z). */
export function quatFromFrame(f, out = [0, 0, 0, 1]) {
  // macierz kolumnowa [T U N] w kolejności osi (x, h, z)
  const m00 = f.tx; const m01 = f.ux; const m02 = f.nx;
  const m10 = f.th; const m11 = f.uh; const m12 = f.nh;
  const m20 = f.tz; const m21 = f.uz; const m22 = f.nz;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    out[3] = 0.25 * s; out[0] = (m21 - m12) / s; out[1] = (m02 - m20) / s; out[2] = (m10 - m01) / s;
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    out[3] = (m21 - m12) / s; out[0] = 0.25 * s; out[1] = (m01 + m10) / s; out[2] = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    out[3] = (m02 - m20) / s; out[0] = (m01 + m10) / s; out[1] = 0.25 * s; out[2] = (m12 + m21) / s;
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    out[3] = (m10 - m01) / s; out[0] = (m02 + m20) / s; out[1] = (m12 + m21) / s; out[2] = 0.25 * s;
  }
  return out;
}

/** Odległość wzdłuż krawędzi do próbki najbliższej punktowi łuku (s, v) — przystanki, peron. */
export function edgeDistAt(e, s, v = null) {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < e.n; i++) {
    const ds = e.s[i] - s;
    const dv = v === null ? 0 : e.v[i] - v;
    const d2 = ds * ds + dv * dv;
    if (d2 < bd) { bd = d2; best = i; }
  }
  // dociągnięcie między sąsiednimi próbkami (tor wzdłuż s)
  const j = best + 1 < e.n ? best + 1 : best - 1;
  const a = e.s[best];
  const b = e.s[j];
  if (Math.abs(b - a) > 1e-9 && v === null) {
    const u = clamp((s - a) / (b - a), -1, 1);
    return clamp(e.cum[best] + (e.cum[j] - e.cum[best]) * u, 0, e.len);
  }
  return e.cum[best];
}

// ---------------------------------------------------------------------------
// Plan sieci

/**
 * Pylony kolei habitatu i odcinek podłogi dla pętli dworca — z siatki pylonów, przystanków dworca i przejść do
 * tranzytów (bez ringu z gry: tylko liczby). Pylon zjazdowy (D) leży na zachód od przystanków dworca, wjazdowy (U)
 * na wschód; łuki odgałęzień nie wchodzą na bocznice peronów po stronie ringu; tor na podłodze nie przecina tranzytu.
 * Pylon spoza złożenia (za ostatnią dzielnicą) jest `extra` — rysuje go kolej (w siatce pylonów go nie ma).
 * @returns {null | { down: number, up: number, extra: number[], floor: [number, number], stations: number[] }}
 */
export function planHabitatLine({ merged, railStops, pylons, passages = [] }) {
  const crew = railStops.filter((q) => q.goods === 'workforce' && q.side < 0).sort((a, b) => a.s - b.s);
  if (!crew.length || !pylons || pylons.length === 0) return null;
  const step = K.pylonStep;
  const base = pylons[0];
  const span = (q) => [q.s - q.len / 2 - K.sidingRamp, q.s + q.len / 2 + K.sidingRamp];
  const ringSide = railStops.filter((q) => q.side < 0).map(span);
  const clearOf = (a, b) => ringSide.every(([p, q]) => b < p - K.margin || a > q + K.margin);
  const sMinK = span(crew[0])[0] - K.margin;
  const sMaxK = span(crew[crew.length - 1])[1] + K.margin;
  const inPlan = new Set(pylons.map((s) => Math.round(s)));
  const lastRoad = merged.roadMax - (K.hairpinRamp + K.hairpinR + K.hairpinMargin) - K.margin;
  const firstRoad = merged.roadMin + (K.hairpinRamp + K.hairpinR + K.hairpinMargin) + K.margin;
  // pylon zjazdowy: odgałęzienie od toru W zajmuje [s, s + R], wyżej (ku +s) — bocznice dworca
  let down = null;
  for (let k = Math.floor((sMinK - K.junctionR - base) / step); k > -200; k--) {
    const s = base + k * step;
    if (s < firstRoad) break;
    if (s + K.junctionR > sMinK) continue;
    if (!inPlan.has(Math.round(s)) && s >= merged.sMin && s <= merged.sMax) continue;     // w złożeniu tylko pylony z planu
    if (!clearOf(s - 150, s + K.junctionR + 150)) continue;
    down = s;
    break;
  }
  if (down === null) return null;
  let up = null;
  for (let k = Math.ceil((sMaxK + K.junctionR - base) / step); k < 200; k++) {
    const s = base + k * step;
    if (s - K.junctionR < sMaxK) continue;
    if (s > lastRoad) break;
    if (!inPlan.has(Math.round(s)) && s >= merged.sMin && s <= merged.sMax) continue;
    if (!clearOf(s - K.junctionR - 150, s + 150)) continue;
    up = s;
    break;
  }
  if (up === null) return null;
  // tor na podłodze nie przecina tranzytu (przelot w płycie ±630, portale ±910)
  if (passages.some((pl) => pl.sT > down - 1200 && pl.sT < up + 1200)) return null;
  const extra = [down, up].filter((s) => !inPlan.has(Math.round(s)));
  // przystanki habitatu: między stopami pylonów (środek przęsła), poza łukami przy stopach pylonów kolei
  const stations = [];
  for (let s = down; s + step <= up + 1; s += step) {
    const c = s + step / 2;
    if (c - K.floorStationLen / 2 < down + K.footR + 120 || c + K.floorStationLen / 2 > up - K.footR - 120) continue;
    stations.push(c);
  }
  return { down, up, extra, floor: [down + K.footR, up - K.footR], stations };
}

/**
 * Sieć kolei ringu dla złożenia dzielnic.
 * @param {object} o
 * @param {object} o.merged      ring.merged złożenia (sMin, sMax, roadMin, roadMax, v.road)
 * @param {object[]} o.railStops przystanki z deklaracji dzielnic (po wycięciach przejść): { id, s, side, len, goods, dir, label, part }
 * @param {number[]} [o.pylons]  pylony rzędu (s) — kandydaci na pylony kolei habitatu (bez ringu z gry: brak)
 * @param {object[]} [o.passages] przejścia do tranzytów ({ sT })
 * @param {number[]|null} [o.bypass] [s0, s1] — odcinek magistrali pod wózkami stoczni (null — bez obejścia)
 */
export function buildRailNetwork({ merged, railStops = [], pylons = [], passages = [], bypass = null }) {
  const road = merged.v?.road ?? RING_V.road;
  const edges = [];
  const nodes = [];
  const node = (s, v, tag = '') => { const n = { id: nodes.length, s, v, tag, in: [], out: [], merge: null }; nodes.push(n); return n; };
  const addEdge = (kind, name, pts, from, to) => {
    const e = makeEdge(edges.length, kind, name, pts);
    e.from = from.id;
    e.to = to.id;
    from.out.push(e.id);
    to.in.push(e.id);
    edges.push(e);
    return e;
  };

  const hpLen = K.hairpinRamp + K.hairpinR + K.hairpinMargin;
  const sEast = merged.roadMax - hpLen;       // koniec toru E (wjazd w pętlę wschodnią), początek W
  const sWest = merged.roadMin + hpLen;       // koniec toru W, początek E
  // obejście stoczni: rampy poza odcinkiem wózków
  const by = bypass ? [bypass[0] - K.bypassRamp, bypass[1] + K.bypassRamp] : null;
  const byK = (s) => (by ? plateau(s, by[0], by[1], K.bypassRamp) : 0);
  const mainAt = (sign) => (s) => {
    const k = byK(s);
    return [road + sign * (K.trackOff + (K.bypassOff - K.trackOff) * k), K.hTruss + (K.hLow - K.hTruss) * k];
  };

  // --- kolej habitatu (pylony z planu)
  const hab = planHabitatLine({ merged, railStops, pylons, passages });

  // --- bocznice: przystanki pogrupowane po torze; nakładające się rozpiętości → jedna bocznica z kilkoma przystankami
  const usable = railStops.filter((q) => {
    const a = q.s - q.len / 2 - K.sidingRamp;
    const b = q.s + q.len / 2 + K.sidingRamp;
    if (a < sWest + K.margin || b > sEast - K.margin) return false;
    if (by && b > by[0] - K.margin && a < by[1] + K.margin) return false;
    if (hab && q.side < 0) {
      // odgałęzienia kolei habitatu na torze W: [down, down + R] i [up − R, up]
      for (const [p, r] of [[hab.down, hab.down + K.junctionR], [hab.up - K.junctionR, hab.up]]) if (b > p - K.margin && a < r + K.margin) return false;
    }
    return true;
  });
  const dropped = railStops.filter((q) => !usable.includes(q)).map((q) => q.id);
  const groups = { E: [], W: [] };
  for (const side of [1, -1]) {
    const list = usable.filter((q) => (q.side > 0) === (side > 0)).sort((a, b) => a.s - b.s);
    const out = side > 0 ? groups.E : groups.W;
    for (const q of list) {
      const a = q.s - q.len / 2 - K.sidingRamp;
      const b = q.s + q.len / 2 + K.sidingRamp;
      const last = out[out.length - 1];
      if (last && a < last.b + K.margin) { last.b = Math.max(last.b, b); last.stops.push(q); } else out.push({ a, b, stops: [q] });
    }
  }

  // --- węzły magistrali (w kierunku jazdy)
  const eStart = node(sWest, road + K.trackOff, 'E start');
  const eEnd = node(sEast, road + K.trackOff, 'E koniec');
  const wStart = node(sEast, road - K.trackOff, 'W start');
  const wEnd = node(sWest, road - K.trackOff, 'W koniec');
  // punkty podziału toru E: bocznice (rozjazd a, zjazd b)
  const eCuts = [];
  for (const g of groups.E) {
    g.na = node(g.a, road + K.trackOff, 'bocznica E rozjazd');
    g.nb = node(g.b, road + K.trackOff, 'bocznica E zjazd');
    eCuts.push({ s: g.a, n: g.na }, { s: g.b, n: g.nb });
  }
  const wCuts = [];
  for (const g of groups.W) {
    g.na = node(g.b, road - K.trackOff, 'bocznica W rozjazd');
    g.nb = node(g.a, road - K.trackOff, 'bocznica W zjazd');
    wCuts.push({ s: g.b, n: g.na }, { s: g.a, n: g.nb });
  }
  let habNodes = null;
  if (hab) {
    habNodes = {
      merge: node(hab.up - K.junctionR, road - K.trackOff, 'pylon wjazdowy — zjazd na W'),
      diverge: node(hab.down + K.junctionR, road - K.trackOff, 'pylon zjazdowy — rozjazd z W')
    };
    wCuts.push({ s: hab.up - K.junctionR, n: habNodes.merge }, { s: hab.down + K.junctionR, n: habNodes.diverge });
  }

  // tor główny: próbki od początku do końca i podział na krawędzie w węzłach
  const mainTrack = (name, s0, s1, sign, n0, n1, cuts) => {
    const fn = mainAt(sign);
    const extraCuts = by ? [by[0], by[0] + K.bypassRamp, by[1] - K.bypassRamp, by[1]] : [];
    const pts = alongS(s0, s1, fn, [...cuts.map((c) => c.s), ...extraCuts]);
    const dir = Math.sign(s1 - s0);
    const sorted = cuts.slice().sort((a, b) => (a.s - b.s) * dir);
    let from = n0;
    let start = 0;
    let k = 0;
    for (const c of sorted) {
      let idx = start;
      while (idx < pts.length && (pts[idx][0] - c.s) * dir < -1e-6) idx++;
      addEdge('main', `${name}:${k++}`, pts.slice(start, idx + 1), from, c.n);
      from = c.n;
      start = idx;
    }
    addEdge('main', `${name}:${k}`, pts.slice(start), from, n1);
  };
  mainTrack('E', sWest, sEast, 1, eStart, eEnd, eCuts);
  mainTrack('W', sEast, sWest, -1, wStart, wEnd, wCuts);

  // --- bocznice przy peronach
  const sidings = [];
  for (const [track, list, sign] of [['E', groups.E, 1], ['W', groups.W, -1]]) {
    for (const g of list) {
      const s0 = sign > 0 ? g.a : g.b;
      const s1 = sign > 0 ? g.b : g.a;
      const vMain = road + sign * K.trackOff;
      const vSid = road + sign * K.sidingOff;
      const pts = alongS(s0, s1, (s) => [vMain + (vSid - vMain) * plateau(s, g.a, g.b, K.sidingRamp), K.hTruss], [g.a + K.sidingRamp, g.b - K.sidingRamp], 18);
      const e = addEdge('siding', `bocznica ${g.stops.map((q) => q.id).join('+')}`, pts, g.na, g.nb);
      e.track = track;
      for (const q of g.stops) e.stops.push({ id: q.id, kind: q.goods === 'workforce' ? 'crew' : 'freight', stop: q, center: edgeDistAt(e, q.s), len: q.len });
      e.stops.sort((p, q) => p.center - q.center);
      sidings.push({ edge: e.id, track, a: g.a, b: g.b, stops: g.stops.map((q) => q.id), v: vSid });
    }
  }

  // --- pętle nawrotne (E → W na wschodzie, W → E na zachodzie): z toru ±100 krzywą S na oś ± promień, półokrąg
  // wokół końca kratownicy, krzywa S na drugi tor
  {
    const t = new Turtle(sEast, road + K.trackOff, [1, 0], K.hTruss, 0);
    t.shift(K.hairpinRamp, K.hairpinR - K.trackOff);
    t.arc(K.hairpinR, -Math.PI);
    t.shift(K.hairpinRamp, -(K.hairpinR - K.trackOff));
    const e = addEdge('hairpin', 'pętla wschodnia', t.pts, eEnd, wStart);
    e.shed = { s0: sEast + K.hairpinRamp - 200, s1: sEast + K.hairpinRamp + K.hairpinR + 80 };
  }
  {
    const t = new Turtle(sWest, road - K.trackOff, [-1, 0], K.hTruss, 0);
    t.shift(K.hairpinRamp, K.hairpinR - K.trackOff);
    t.arc(K.hairpinR, -Math.PI);
    t.shift(K.hairpinRamp, -(K.hairpinR - K.trackOff));
    const e = addEdge('hairpin', 'pętla zachodnia', t.pts, wEnd, eStart);
    e.shed = { s0: sWest - K.hairpinRamp - K.hairpinR - 80, s1: sWest - K.hairpinRamp + 200 };
  }
  // hale zdawcze na pętlach: postój w środku łuku (wymiana ładunku z resztą ringu — import / eksport)
  for (const e of edges) if (e.kind === 'hairpin') e.stops.push({ id: e.name, kind: 'shed', center: e.len / 2, len: 900 });

  // --- kolej habitatu: odgałęzienie W → pylon zjazdowy → podłoga → pylon wjazdowy → W
  let habitat = null;
  if (hab) {
    const R = K.junctionR;
    const vW = road - K.trackOff;
    const twist = Math.PI / 2;
    // pylon zjazdowy: łuk z toru W ku ringowi, pod rzędem przy ringu, w pylon (obrót), łuk przy stopie na podłogę
    const vRoot = 60;                       // korzeń pylonu w licu rzędu
    const vTwist0 = -260;                   // obrót od końca korzenia …
    const vTwist1 = K.vFloor + K.footR + 60; // … do początku stopy
    const td = new Turtle(hab.down + R, vW, [-1, 0], K.hTruss, 0);
    td.arc(R, Math.PI / 2, { h: (K.hTruss + K.hRow) / 2 });
    td.line(vW - R - 1000, { h: K.hRow });                        // do lica rzędu (v 1 000)
    td.line(1000 - vRoot, { h: K.hRow });                         // pod rzędem
    td.line(vRoot - vTwist0, { h: K.hRow });                      // korzeń
    td.line(vTwist0 - vTwist1, { h: K.hFloor, beta: twist, step: 14 });   // obrót w pylonie
    td.line(vTwist1 - (K.vFloor + K.footR), {});
    td.arc(K.footR, Math.PI / 2, { step: 8 });                    // łuk przy stopie — wyjazd bokiem stopy na podłogę
    const floorStart = node(hab.floor[0], K.vFloor, 'podłoga habitatu — początek');
    const floorEnd = node(hab.floor[1], K.vFloor, 'podłoga habitatu — koniec');
    const eDown = addEdge('branch', `pylon zjazdowy ${Math.round(hab.down)}`, td.pts, habNodes.diverge, floorStart);
    // tor na podłodze (ku +s)
    const fp = [];
    const n = Math.max(2, Math.ceil((hab.floor[1] - hab.floor[0]) / 24));
    for (let i = 0; i <= n; i++) fp.push([hab.floor[0] + ((hab.floor[1] - hab.floor[0]) * i) / n, K.vFloor, K.hFloor, twist]);
    const eFloor = addEdge('floor', 'tor habitatu', fp, floorStart, floorEnd);
    for (let i = 0; i < hab.stations.length; i++) {
      eFloor.stops.push({ id: `H${i + 1}`, kind: 'habitat', s: hab.stations[i], center: edgeDistAt(eFloor, hab.stations[i]), len: K.floorStationLen });
    }
    // pylon wjazdowy: łuk przy stopie w górę, obrót z powrotem, (wiadukt) i łuk na tor W przed przystankami dworca
    const tu = new Turtle(hab.floor[1], K.vFloor, [1, 0], K.hFloor, twist);
    tu.arc(K.footR, Math.PI / 2, { step: 8 });
    tu.line(vTwist1 - (K.vFloor + K.footR), {});
    tu.line(vTwist0 - vTwist1, { h: K.hRow, beta: 0, step: 14 });
    tu.line(vRoot - vTwist0, {});
    tu.line(1000 - vRoot, {});
    tu.line(vW - R - 1000, { h: (K.hTruss + K.hRow) / 2 });
    tu.arc(R, Math.PI / 2, { h: K.hTruss });
    const eUp = addEdge('branch', `pylon wjazdowy ${Math.round(hab.up)}`, tu.pts, floorEnd, habNodes.merge);
    habitat = { ...hab, edges: { down: eDown.id, floor: eFloor.id, up: eUp.id }, twist: [vTwist0, vTwist1], root: vRoot };
  }

  // --- węzły zbiegu: odległość od węzła, poniżej której tory się „dotykają” (skład czekający stoi przed nią)
  for (const nd of nodes) {
    if (nd.in.length < 2) continue;
    nd.merge = { foul: {} };
    for (const id of nd.in) {
      const e = edges[id];
      let foul = 120;
      const others = nd.in.filter((o) => o !== id).map((o) => edges[o]);
      for (let i = e.n - 1; i >= 0; i--) {
        const back = e.len - e.cum[i];
        if (back > 1600) break;
        let near = false;
        for (const o of others) {
          for (let j = o.n - 1; j >= 0 && o.len - o.cum[j] < 1800; j--) {
            if (Math.hypot(o.x[j] - e.x[i], o.h[j] - e.h[i], o.z[j] - e.z[i]) < 150) { near = true; break; }
          }
          if (near) break;
        }
        if (near) foul = Math.max(foul, back + 40);
      }
      nd.merge.foul[id] = foul;
    }
  }

  return {
    edges, nodes, road, sEast, sWest, bypass: by, bypassCore: bypass, habitat, sidings, dropped,
    edgeByName: (name) => edges.find((e) => e.name === name) || null
  };
}

/**
 * Odcinek magistrali pod wózkami stoczni portu (obejście): z układu stoczni Ziemi w porcie (skrzyżowanie ulicy z drogą
 * ringu w s i długość drogi wózków po ringu ku portowi). `sJunction` — s skrzyżowania (złożenie), `roadLen` — droga
 * wózków (YARD_SLED_ROAD), `sweep` — promień zamiatania obracającego się wózka na obrotnicy.
 */
export function sledBypass(sJunction, roadLen = 9000, sweep = 1000) {
  return [sJunction - sweep - 200, sJunction + roadLen + 300];
}
