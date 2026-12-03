// HUTA — KOCIOŁ: BRYŁA ZEWNĘTRZNA (wzorzec wyglądu strefy huty; czysty JS — bez three i DOM).
//
// Jedna siatka stała na kocioł, jedna geometria na wszystkie kotły baterii (egzemplarz różni się tylko uniformami
// obiektu — `obraz.js`). Układ komory (`wytop/geometria.js`): początek w osi naczynia, y w górę, x i z w planie.
// Stałe punkty (testy układu i kolizji) zostają: wierzch kołnierza y 400, kołnierz r 640, płaszcz r 575, pierścień podpór
// y −360 (płaszczyzna gry) r 650, gardziel, nogi (`legAt`), zatoka taśmy, pomost wytopu. Wszystko mieści się w obrysie
// kolizji „kocioł z pomostem” (`kompleks/kolizje.js`).
//
// CZĘŚCI: KORONA (kołnierz od góry: ciemna warga przy żarze, pas ostrzegawczy, 16 płyt pancernych, czerwona krawędź),
// PŁASZCZ z pasem sygnałowym, PRZYPORY co 20° (nad nogami i między nimi), rura obwodowa odciągu pod koroną, radiatory
// i piony w polach między przyporami, PIERŚCIEŃ PODPÓR (zderzak w płaszczyźnie gry — pasy ostrzegawcze), STOŻEK z żebrami
// w linii przypór, gardziel, NOGI skrzynkowe ze stopami i zastrzałami, SKRZYNIA ZATOKI z portalem wlotu taśmy rudy,
// POMOST WYTOPU (płyty, barierki, kabina, szafy cewek, transformatory, radiatory z kolektorami, maszty lamp, napisy).
//
// ATRYBUTY wierzchołka (materiał `materialTSL.js`): pozycja, normalna, barwa farby, (rodzaj, parametr), (u, v płyt,
// zacienienie + 2 · „bryła obrotowa”), (u, v atlasu napisów, farba napisu, wariant egzemplarza). Współrzędne płyt są
// w jednostkach świata: szwy mają stałą szerokość, a siatka płyt nie zależy od podziału siatki.
import { KOMORA } from '../wytop/geometria.js';
import { HALA, NACZYNIE, POMOST, legAt } from '../formowanie/geometria.js';
import { BAY_INLET, profileChains, shellRadiusAt } from '../formowanie/otoczenie.js';
import { deckPieces } from '../wytop/scena.js';
import { cellUV } from './napisy.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

/** Rodzaje powierzchni (atrybut `aK.x`). */
export const RODZ = Object.freeze({
  farba: 0,      // farba na stali (parametr: kod płyt su · 1000 + sv, ujemny — bez przesunięcia rzędów; 0 — bez szwów)
  stal: 1,       // stal konstrukcyjna (parametr jak wyżej)
  stozek: 2,     // stal przebarwiona żarem (stożek, żebra) — żarzy się od metalu w leju
  pasy: 3,       // pasy ostrzegawcze: barwa wierzchołka na czerni (parametr: okres pasów [j.])
  lampa: 4,      // klosz lampy (parametr: moc; `aD` = kanał stanu, efekt, faza)
  szklo: 5,      // szyba kabiny (parametr: światło wnętrza)
  zebra: 6,      // żebra radiatora (parametr: podziałka [j.])
  rura: 7,       // rura w izolacji z opaskami (parametr: odstęp opasek [j.])
  dysza: 8,      // wnętrze wargi dyszy (żar gardzieli)
  czern: 9       // czerń (wnęka za kratą szczeliny odciągu)
});
/** Farby napisów (atrybut `aD.z`). */
export const TUSZ = Object.freeze({ brak: 0, bialy: 1, czarny: 2, czerwony: 3, zolty: 4 });
/** Warianty egzemplarza (atrybut `aD.w`): komórka atlasu przesuwa się o numer kotła albo o metal. */
export const WARIANT = Object.freeze({ staly: 0, cyfra: 1, metal: 2 });
/** Kanały stanu lamp (`aD.x` lampy): 0 — świeci zawsze. */
export const KANAL = Object.freeze({ zawsze: 0, tasma: 1, grzanie: 2, grawitacja: 3, zeroG: 4 });
/** Efekty lamp (`aD.y`). */
export const EFEKT = Object.freeze({ staly: 0, blysk: 1, bieg: 2 });

/** Obwód w jednostkach u (dzieli się bez reszty na 16, 18 i 36 płyt). */
export const U_OBW = 3600;
const UREF = U_OBW / TAU;

// barwy liniowe (albedo)
const KOSC = [0.43, 0.41, 0.365];        // farba pancerza — kość
const KOSC_C = [0.3, 0.292, 0.27];       // ciemniejsza płyta korony
const POKLAD = [0.185, 0.186, 0.19];     // pokład pomostu
const STAL = [0.115, 0.118, 0.128];      // konstrukcja
const STAL_C = [0.05, 0.052, 0.058];     // ciemna stal (opaski, śruby, żebra)
const ZAR_STAL = [0.085, 0.078, 0.076];  // stal przy żarze (stożek, żebra)
const WARGA = [0.04, 0.036, 0.035];      // okopcona warga studni
const KORYTO = [0.15, 0.15, 0.152];      // podkład korony w przerwach nakładek
const CZERWIEN = [0.42, 0.036, 0.022];   // czerwień sygnałowa strefy huty
const ZOLC = [0.62, 0.38, 0.03];         // żółć ostrzegawcza (maszyny, barierki)
const IZOLACJA = [0.36, 0.355, 0.34];    // płaszcz izolacji rur
const MIEDZ = [0.3, 0.14, 0.05];
const CYJAN = [0.2, 0.9, 1.0];
const CIEPLE = [1.0, 0.8, 0.52];
const CZERWONE = [1.0, 0.1, 0.04];
const BURSZTYN = [1.0, 0.55, 0.1];
const ZIELONE = [0.2, 1.0, 0.35];

/** Kod płyt: szerokość × wysokość [j.]; `brick` — co drugi rząd przesunięty o pół płyty. */
const plyty = (su, sv, brick = false) => (su * 1000 + sv) * (brick ? 1 : -1);

/**
 * PRZYPORY: azymuty [°] co 20° od 10° (nad nogami 50 / 130 / 230 / 310 i między nimi), bez pola zatoki taśmy.
 * `profile` — krawędź zewnętrzna [r, y] od pierścienia podpór do spodu korony; `t` — połowa grubości.
 */
export const PRZYPORY = Object.freeze({
  step: 20, off: 10, n: 18, skip: Object.freeze([150, 170]), t: 12, rIn: 573,
  profile: Object.freeze([[650, -320], [648, -262], [608, 40], [608, 290], [634, 344], [634, 354]].map((p) => Object.freeze(p)))
});
export const przyporyAz = () => {
  const out = [];
  for (let k = 0; k < PRZYPORY.n; k++) { const a = PRZYPORY.off + k * PRZYPORY.step; if (!PRZYPORY.skip.includes(a)) out.push(a); }
  return out;
};
/** Promień krawędzi przypory na wysokości y (0 poza przyporą). */
export function przyporaR(y) {
  const P = PRZYPORY.profile;
  if (y < P[0][1] || y > P[P.length - 1][1]) return 0;
  for (let i = 0; i + 1 < P.length; i++) if (y <= P[i + 1][1]) return P[i][0] + (P[i + 1][0] - P[i][0]) * ((y - P[i][1]) / Math.max(1e-6, P[i + 1][1] - P[i][1]));
  return P[P.length - 1][0];
}

/** Pas sygnałowy na płaszczu (czerwień strefy) i poziomy opasek. */
export const PLASZCZ = Object.freeze({ red: Object.freeze([-150, -78]), crown: Object.freeze([318, 354]), base: Object.freeze([-320, -268]), ringMain: Object.freeze({ y: 262, R: 625, r: 12 }) });

/** Korona od góry: promienie stref. */
export const KORONA = Object.freeze({
  lip: 544, lipY: 404, haz: 556, plate: 628, plates: 16, lampR: 549,
  // nakładki pancerne: promienie, wysokość (= bieg skosu), połowa kąta [°], azymuty bez nakładki (zatoka taśmy)
  // (nakładka zajmuje 20° = 200 j. u — jedna płyta siatki: szew na obrysie, nity w narożach; przy zatoce oś 181,5°)
  cap0: 561, cap1: 623, capH: 5, capHalf: 10, capSkip: Object.freeze([135, 157.5]), capShift: Object.freeze({ 180: 181.5 })
});
/** Oś nakładki o numerze azymutu `az` [°] i przesunięcie u, przy którym nakładka zajmuje u 0…200. */
export const capAxis = (az) => KORONA.capShift[az] || az;
const capU = (axis) => 100 - axis * (U_OBW / 360);
/** Oprawy pod pierścieniem podpór (światło na stożek, żebra i nogi liczy materiał): azymuty [°], promień, wysokość. */
export const PODSWIETLENIE = Object.freeze({ az: Object.freeze([0, 50, 90, 130, 180, 230, 270, 310]), r: 612, y: -404 });

/** Maszty lamp pomostu [x, z] i wysokość oprawy nad pomostem (światło liczy materiał). */
export const MASZTY = Object.freeze({ at: Object.freeze([[-1462, -862], [-1462, 862], [-468, -862], [-468, 862]].map((p) => Object.freeze(p))), h: 96 });

/** Rejestrator siatki. */
export class Rej {
  constructor(cap = 420000) {
    this.cap = cap;
    this.n = 0;
    this.over = 0;
    this.pos = new Float32Array(cap * 3);
    this.nor = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.kk = new Float32Array(cap * 2);
    this.uv = new Float32Array(cap * 3);
    this.dec = new Float32Array(cap * 4);
    this._c = STAL; this._k = 0; this._p = 0; this._ao = 1; this._rev = 0;
    this._d = [0, 0, 0, 0];
    this._fc = 1; this._fs = 0; this._ox = 0; this._oy = 0; this._oz = 0;
    /** pudła rzucające cień na pomost: [x0, z0, x1, z1, yTop] w układzie komory */
    this.shadowBoxes = [];
    /** (K2-W) barierki pomostu: { edge: 'z0' | 'z1' | 'x0' | 'x1', a, b, start, end } (przedziały wierzchołków) */
    this.rails = [];
  }
  paint(c, kind = RODZ.farba, par = 0) { this._c = c; this._k = kind; this._p = par; return this; }
  ao(v) { this._ao = v; return this; }
  rev(on) { this._rev = on ? 1 : 0; return this; }
  /** Dane lampy: kanał stanu, efekt, faza. */
  lamp(chan = 0, fx = 0, phase = 0) { this._d = [chan, fx, phase, 0]; return this; }
  nodec() { this._d = [0, 0, 0, 0]; return this; }
  /** Układ lokalny: oś x po promieniu azymutu `az` [°], początek na promieniu r i wysokości y; bez argumentów — układ komory. */
  frame(az = null, r = 0, y = 0) {
    if (az === null) { this._fc = 1; this._fs = 0; this._ox = 0; this._oy = 0; this._oz = 0; return this; }
    const a = az * DEG;
    this._fc = Math.cos(a); this._fs = Math.sin(a);
    this._ox = this._fc * r; this._oy = y; this._oz = this._fs * r;
    return this;
  }
  /** Układ lokalny przesunięty i obrócony wokół y o `rot` [°] (pudła na pomoście). */
  frameAt(x, y, z, rot = 0) {
    const a = rot * DEG;
    this._fc = Math.cos(a); this._fs = Math.sin(a);
    this._ox = x; this._oy = y; this._oz = z;
    return this;
  }
  /** Punkt lokalny → układ komory. */
  W(p) { return [this._ox + p[0] * this._fc - p[2] * this._fs, this._oy + p[1], this._oz + p[0] * this._fs + p[2] * this._fc]; }
  D(d) { return [d[0] * this._fc - d[2] * this._fs, d[1], d[0] * this._fs + d[2] * this._fc]; }
  /** Wierzchołek w układzie komory. */
  raw(x, y, z, nx, ny, nz, u, v, du = this._d[0], dv = this._d[1], ao = this._ao) {
    if (this.n >= this.cap) { this.over++; return; }
    const i = this.n++;
    const a = i * 3;
    this.pos[a] = x; this.pos[a + 1] = y; this.pos[a + 2] = z;
    this.nor[a] = nx; this.nor[a + 1] = ny; this.nor[a + 2] = nz;
    this.col[a] = this._c[0]; this.col[a + 1] = this._c[1]; this.col[a + 2] = this._c[2];
    this.kk[i * 2] = this._k; this.kk[i * 2 + 1] = this._p;
    this.uv[a] = u; this.uv[a + 1] = v; this.uv[a + 2] = ao + 2 * this._rev;
    const d = i * 4;
    this.dec[d] = du; this.dec[d + 1] = dv; this.dec[d + 2] = this._d[2]; this.dec[d + 3] = this._d[3];
  }
  /** Współrzędne płyt z położenia i normalnej (ta sama reguła co w materiale). */
  _uvOf(p, n) {
    if (Math.abs(n[1]) > 0.7) return [p[0], p[2]];
    const l = Math.hypot(n[0], n[2]) || 1;
    return [(p[0] * n[2] - p[2] * n[0]) / l, p[1]];
  }
  /**
   * Czworokąt płaski a-b-c-d (punkty lokalne); `out` — lokalny kierunek „na zewnątrz” (zwrot normalnej), `dq` — uv atlasu
   * narożników (napis), `aos` — zacienienie narożników.
   */
  face(a, b, c, d, out = null, dq = null, aos = null) {
    const A = this.W(a); const Bq = this.W(b); const C = this.W(c); const Dq = this.W(d);
    let nx = (Bq[1] - A[1]) * (C[2] - A[2]) - (Bq[2] - A[2]) * (C[1] - A[1]);
    let ny = (Bq[2] - A[2]) * (C[0] - A[0]) - (Bq[0] - A[0]) * (C[2] - A[2]);
    let nz = (Bq[0] - A[0]) * (C[1] - A[1]) - (Bq[1] - A[1]) * (C[0] - A[0]);
    let l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-9) {
      // trójkąt zdegenerowany w a-b-c: normalna z a-c-d
      nx = (C[1] - A[1]) * (Dq[2] - A[2]) - (C[2] - A[2]) * (Dq[1] - A[1]);
      ny = (C[2] - A[2]) * (Dq[0] - A[0]) - (C[0] - A[0]) * (Dq[2] - A[2]);
      nz = (C[0] - A[0]) * (Dq[1] - A[1]) - (C[1] - A[1]) * (Dq[0] - A[0]);
      l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    }
    nx /= l; ny /= l; nz /= l;
    if (out) {
      const o = this.D(out);
      if (nx * o[0] + ny * o[1] + nz * o[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
    }
    const n = [nx, ny, nz];
    const P = [A, Bq, C, Dq];
    const put = (i) => {
      const uv = this._uvOf(P[i], n);
      this.raw(P[i][0], P[i][1], P[i][2], nx, ny, nz, uv[0], uv[1], dq ? dq[i][0] : this._d[0], dq ? dq[i][1] : this._d[1], aos ? aos[i] : this._ao);
    };
    put(0); put(1); put(2); put(0); put(2); put(3);
  }
  /** Pudło osiowe w układzie lokalnym: środek i połówki; `bev` — faza górnych krawędzi; `cast` — rzuca cień na pomost. */
  box(cx, cy, cz, hx, hy, hz, bev = 0, cast = false) {
    const x0 = cx - hx; const x1 = cx + hx; const y0 = cy - hy; const y1 = cy + hy; const z0 = cz - hz; const z1 = cz + hz;
    const ys = y1 - bev;
    this.face([x1, y0, z0], [x1, y0, z1], [x1, ys, z1], [x1, ys, z0], [1, 0, 0]);
    this.face([x0, y0, z0], [x0, y0, z1], [x0, ys, z1], [x0, ys, z0], [-1, 0, 0]);
    this.face([x0, y0, z1], [x1, y0, z1], [x1, ys, z1], [x0, ys, z1], [0, 0, 1]);
    this.face([x0, y0, z0], [x1, y0, z0], [x1, ys, z0], [x0, ys, z0], [0, 0, -1]);
    this.face([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    if (bev > 0) {
      const a0 = x0 + bev; const a1 = x1 - bev; const b0 = z0 + bev; const b1 = z1 - bev;
      this.face([x1, ys, z0], [x1, ys, z1], [a1, y1, b1], [a1, y1, b0], [1, 1, 0]);
      this.face([x0, ys, z0], [x0, ys, z1], [a0, y1, b1], [a0, y1, b0], [-1, 1, 0]);
      this.face([x0, ys, z1], [x1, ys, z1], [a1, y1, b1], [a0, y1, b1], [0, 1, 1]);
      this.face([x0, ys, z0], [x1, ys, z0], [a1, y1, b0], [a0, y1, b0], [0, 1, -1]);
      this.face([a0, y1, b0], [a1, y1, b0], [a1, y1, b1], [a0, y1, b1], [0, 1, 0]);
    } else this.face([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]);
    if (cast) {
      const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => this.W([x, 0, z]));
      const xs = c.map((p) => p[0]); const zs = c.map((p) => p[2]);
      this.shadowBoxes.push([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), this._oy + y1]);
    }
  }
  /** Belka prostokątna między punktami lokalnymi (w — w poziomie, h — w pionie przekroju). */
  beam(a, b, w, h) {
    let dx = b[0] - a[0]; let dy = b[1] - a[1]; let dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-3) return;
    dx /= len; dy /= len; dz /= len;
    let ux = 0; let uy = 1; let uz = 0;
    if (Math.abs(dy) > 0.95) { ux = 1; uy = 0; }
    let sx = dy * uz - dz * uy; let sy = dz * ux - dx * uz; let sz = dx * uy - dy * ux;
    const sl = Math.hypot(sx, sy, sz) || 1;
    sx /= sl; sy /= sl; sz /= sl;
    const tx = sy * dz - sz * dy; const ty = sz * dx - sx * dz; const tz = sx * dy - sy * dx;
    const C = (p, i, j) => [p[0] + sx * i * w / 2 + tx * j * h / 2, p[1] + sy * i * w / 2 + ty * j * h / 2, p[2] + sz * i * w / 2 + tz * j * h / 2];
    const sides = [[[1, -1], [1, 1], [sx, sy, sz]], [[-1, -1], [-1, 1], [-sx, -sy, -sz]], [[-1, 1], [1, 1], [tx, ty, tz]], [[-1, -1], [1, -1], [-tx, -ty, -tz]]];
    for (const [p, q, o] of sides) this.face(C(a, p[0], p[1]), C(a, q[0], q[1]), C(b, q[0], q[1]), C(b, p[0], p[1]), o);
    this.face(C(a, -1, -1), C(a, 1, -1), C(a, 1, 1), C(a, -1, 1), [-dx, -dy, -dz]);
    this.face(C(b, -1, -1), C(b, 1, -1), C(b, 1, 1), C(b, -1, 1), [dx, dy, dz]);
  }
  /** Rura (stożek ścięty) między punktami lokalnymi; normalne gładkie; uv = (kąt · r, długość). */
  tube(a, b, r0, r1 = r0, sides = 12, caps = false) {
    const A = this.W(a); const Bq = this.W(b);
    let dx = Bq[0] - A[0]; let dy = Bq[1] - A[1]; let dz = Bq[2] - A[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-3) return;
    dx /= len; dy /= len; dz /= len;
    let ux = 0; let uy = 1; let uz = 0;
    if (Math.abs(dy) > 0.95) { ux = 1; uy = 0; }
    let sx = dy * uz - dz * uy; let sy = dz * ux - dx * uz; let sz = dx * uy - dy * ux;
    const sl = Math.hypot(sx, sy, sz) || 1;
    sx /= sl; sy /= sl; sz /= sl;
    const tx = sy * dz - sz * dy; const ty = sz * dx - sx * dz; const tz = sx * dy - sy * dx;
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * TAU; const a1 = ((k + 1) / sides) * TAU;
      const n0 = [sx * Math.cos(a0) + tx * Math.sin(a0), sy * Math.cos(a0) + ty * Math.sin(a0), sz * Math.cos(a0) + tz * Math.sin(a0)];
      const n1 = [sx * Math.cos(a1) + tx * Math.sin(a1), sy * Math.cos(a1) + ty * Math.sin(a1), sz * Math.cos(a1) + tz * Math.sin(a1)];
      const V = (P, n, r, ang, s) => this.raw(P[0] + n[0] * r, P[1] + n[1] * r, P[2] + n[2] * r, n[0], n[1], n[2], ang * r, s);
      V(A, n0, r0, a0, 0); V(A, n1, r0, a1, 0); V(Bq, n1, r1, a1, len);
      V(A, n0, r0, a0, 0); V(Bq, n1, r1, a1, len); V(Bq, n0, r1, a0, len);
      if (caps) {
        this.raw(A[0], A[1], A[2], -dx, -dy, -dz, 0, 0); this.raw(A[0] + n1[0] * r0, A[1] + n1[1] * r0, A[2] + n1[2] * r0, -dx, -dy, -dz, 0, 0); this.raw(A[0] + n0[0] * r0, A[1] + n0[1] * r0, A[2] + n0[2] * r0, -dx, -dy, -dz, 0, 0);
        this.raw(Bq[0], Bq[1], Bq[2], dx, dy, dz, 0, 0); this.raw(Bq[0] + n0[0] * r1, Bq[1] + n0[1] * r1, Bq[2] + n0[2] * r1, dx, dy, dz, 0, 0); this.raw(Bq[0] + n1[0] * r1, Bq[1] + n1[1] * r1, Bq[2] + n1[2] * r1, dx, dy, dz, 0, 0);
      }
    }
  }
  /**
   * Pas bryły obrotowej między próbkami a i b profilu ({ r, y, nr, ny, v }) na azymutach `th` [rad]; u = θ · UREF, v z próbki;
   * `skip(θ, y)` — pomija ścianki (okno zatoki). Układ komory, znacznik „bryła obrotowa”.
   */
  lathe(a, b, th, skip = null) {
    const keep = this._rev;
    this._rev = 1;
    for (let k = 0; k + 1 < th.length; k++) {
      const t0 = th[k]; const t1 = th[k + 1];
      if (t1 - t0 < 1e-9) continue;
      if (skip && skip((t0 + t1) / 2, (a.y + b.y) / 2)) continue;
      const c0 = Math.cos(t0); const s0 = Math.sin(t0); const c1 = Math.cos(t1); const s1 = Math.sin(t1);
      const V = (p, c, s, t) => this.raw(p.r * c, p.y, p.r * s, p.nr * c, p.ny, p.nr * s, t * UREF, p.v, this._d[0], this._d[1], p.ao === undefined ? this._ao : p.ao);
      V(a, c0, s0, t0); V(a, c1, s1, t1); V(b, c1, s1, t1);
      V(a, c0, s0, t0); V(b, c1, s1, t1); V(b, c0, s0, t0);
    }
    this._rev = keep;
  }
  /** Pierścień-rurka (r wokół osi y na promieniu R, wysokość y) na łuku th0…th1. */
  hoop(R, y, r, th0 = 0, th1 = TAU, segs = 144, sides = 10) {
    const n = Math.max(4, Math.ceil(segs * (th1 - th0) / TAU));
    const th = [];
    for (let k = 0; k <= n; k++) th.push(th0 + (th1 - th0) * k / n);
    for (let j = 0; j < sides; j++) {
      const v0 = (j / sides) * TAU; const v1 = ((j + 1) / sides) * TAU;
      this.lathe({ r: R + Math.cos(v0) * r, y: y + Math.sin(v0) * r, nr: Math.cos(v0), ny: Math.sin(v0), v: v0 * r },
        { r: R + Math.cos(v1) * r, y: y + Math.sin(v1) * r, nr: Math.cos(v1), ny: Math.sin(v1), v: v1 * r }, th);
    }
  }
  /** Wielokąt płaski [x, z] na wysokości y (wachlarz), normalna ±y; z `rev` — uv biegunowe (θ · UREF, ρ − v0). */
  flat(poly, y, up = true, v0 = 0, thRef = null) {
    const ny = up ? 1 : -1;
    const P = (p) => {
      if (this._rev) {
        let t = Math.atan2(p[1], p[0]);
        if (t < 0) t += TAU;
        if (thRef !== null) { while (t - thRef > Math.PI) t -= TAU; while (t - thRef < -Math.PI) t += TAU; }
        this.raw(p[0], p.length > 2 ? p[2] : y, p[1], 0, ny, 0, t * UREF, Math.hypot(p[0], p[1]) - v0);
      } else this.raw(p[0], p.length > 2 ? p[2] : y, p[1], 0, ny, 0, p[0], p[1]);
    };
    for (let i = 1; i + 1 < poly.length; i++) { P(poly[0]); P(poly[i]); P(poly[i + 1]); }
  }
  /**
   * NAPIS: czworokąt z komórką atlasu. Narożniki lokalne: a — lewy dolny (czytając napis), b — prawy dolny, c — prawy
   * górny, d — lewy górny. Rodzaj i barwa bieżące (podkład taki sam jak powierzchnia pod spodem).
   */
  decal(a, b, c, d, id, ink = TUSZ.bialy, variant = WARIANT.staly, out = [0, 1, 0]) {
    const [u0, v0, u1, v1] = cellUV(id);
    const keep = this._d;
    this._d = [0, 0, ink, variant];
    this.face(a, b, c, d, out, [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]);
    this._d = keep;
  }
}

// ---------------------------------------------------------------------------
// Pomocnicze

function thetas(segs, extra = []) {
  const out = [];
  for (let k = 0; k <= segs; k++) out.push((k / segs) * TAU);
  for (const e of extra) out.push(e);
  return out.sort((a, b) => a - b);
}
/** Odcięcie wielokąta półpłaszczyzną (zostaje f ≥ 0); punkty [x, z, y?] — y interpolowane. */
function clip(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const fa = f(a); const fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push(a.map((v, j) => v + (b[j] - v) * t)); }
  }
  return out;
}
const BAY = KOMORA.bay;
const BOX = NACZYNIE.bayBox;
const R_SH = NACZYNIE.profile[2][0];
const TOP = NACZYNIE.flange.y1;
const FL0 = NACZYNIE.flange.y0;
const R_FL = NACZYNIE.flange.rOut;
/** Okno zatoki taśmy w płaszczu (jak w `formowanie/otoczenie.js`). */
const WIN = Object.freeze({
  a0: Math.PI - Math.asin((BAY.z1 + BOX.thick) / R_SH), a1: Math.PI - Math.asin((BAY.z0 - BOX.thick) / R_SH),
  y0: BOX.floorY - BOX.thick, y1: FL0
});
/** Sektor pomostu: tam krawędź kołnierza styka się z płytami pomostu (azymuty [rad]). */
const POM = (() => {
  const a = Math.acos(KOMORA.deck.x1 / R_FL);
  return Object.freeze({ a0: a, a1: TAU - a });
})();
const inPlatformSector = (t) => t > POM.a0 && t < POM.a1;
const inBaySector = (t0, t1) => t0 > 0.6 * Math.PI - 1e-9 && t1 < 1.1 * Math.PI + 1e-9;

// ---------------------------------------------------------------------------
// Płaszcz, stożek, gardziel

function buildShell(B) {
  const N = NACZYNIE;
  // (podziały odcinka profilu w kolejności biegu profilu — z góry na dół; inaczej pasy nakładają się i migoczą)
  const chains = profileChains(N.profile, 0.09, [WIN.y0, PLASZCZ.red[0], PLASZCZ.red[1]].sort((p, q) => q - p));
  const thUni = thetas(N.segs);
  const thWin = thetas(N.segs, [WIN.a0, WIN.a1]);
  const inWin = (t, y) => t > WIN.a0 + 1e-7 && t < WIN.a1 - 1e-7 && y > WIN.y0 && y < WIN.y1;
  let slant = 0;
  for (let ci = 0; ci < chains.length; ci++) {
    const ch = chains[ci];
    for (let i = 0; i + 1 < ch.length; i++) {
      const a = ch[i];
      const b = ch[i + 1];
      const ym = (a.y + b.y) / 2;
      const onCyl = Math.abs(a.r - R_SH) < 1e-6 && Math.abs(b.r - R_SH) < 1e-6 && a.y <= FL0 + 1e-6;
      const outer = a.r > R_FL - 1e-6 && b.r > R_FL - 1e-6;
      const under = Math.abs(a.y - FL0) < 1e-6 && Math.abs(b.y - FL0) < 1e-6 && !onCyl;
      if (outer) continue;                         // lico korony — `buildCrownTop`
      if (a.nr < -0.5) {
        B.paint([0.06, 0.03, 0.02], RODZ.dysza, 0).ao(1);
        B.lathe({ ...a, v: 0 }, { ...b, v: 20 }, thUni);
        continue;
      }
      if (under) {
        B.paint(STAL_C, RODZ.stal, 0).ao(0.45);
        B.lathe({ ...a, v: 0 }, { ...b, v: 65 }, thUni);
        continue;
      }
      if (onCyl) {
        // płaszcz: płyty 100 × 119 (36 po obwodzie — szwy w osi pól i pod przyporami), pas sygnałowy w czerwieni strefy
        const red = ym > PLASZCZ.red[0] && ym < PLASZCZ.red[1];
        B.paint(red ? CZERWIEN : KOSC, RODZ.farba, plyty(100, 119)).ao(1);
        B.lathe({ ...a, v: FL0 - a.y, ao: a.y > 300 ? 0.55 : 1 }, { ...b, v: FL0 - b.y, ao: b.y > 300 ? 0.55 : 1 }, thWin, inWin);
        continue;
      }
      // zaokrąglenie, stożek, dysza: stal przebarwiona żarem (płyty-kliny 100 × 110 po tworzącej)
      const dl = Math.hypot(b.r - a.r, b.y - a.y);
      const nozzle = ym < -712;
      B.paint(nozzle ? STAL_C : ZAR_STAL, nozzle ? RODZ.stal : RODZ.stozek, nozzle ? 0 : plyty(200, 110)).ao(nozzle ? 0.8 : 1);
      B.lathe({ ...a, v: slant }, { ...b, v: slant + dl }, thUni);
      slant += dl;
    }
  }
  // opaski płaszcza: pod koroną (ciemna, z nitami) i nad pierścieniem podpór
  const band = (y0, y1, r, col, kind = RODZ.stal) => {
    B.paint(col, kind, plyty(50, 60)).ao(0.9);
    const P = (rr, y, nr, ny, v) => ({ r: rr, y, nr, ny, v });
    const sk = y1 > WIN.y0 ? inWin : null;
    const th = sk ? thWin : thUni;
    B.lathe(P(r, y0, 1, 0, 0), P(r, y1, 1, 0, y1 - y0), th, sk);
    const h = Math.SQRT1_2;
    B.lathe(P(R_SH, y0 - (r - R_SH), h, -h, 0), P(r, y0, h, -h, 12), th, sk);
    if (y1 < FL0 - 1) B.lathe(P(r, y1, h, h, 0), P(R_SH, y1 + (r - R_SH), h, h, 12), th, sk);
  };
  band(PLASZCZ.crown[0], PLASZCZ.crown[1], R_SH + 11, STAL_C);
  band(PLASZCZ.base[0], PLASZCZ.base[1], R_SH + 13, STAL);
  // kołnierz gardzieli: pierścień śrub
  B.paint(STAL_C, RODZ.stal, 0).ao(0.8).frame();
  for (let k = 0; k < 24; k++) { B.frame(k * 15, 118, -760); B.box(0, 0, 0, 3.2, 4, 3.2); }
  B.frame();
}

// ---------------------------------------------------------------------------
// Korona (kołnierz od góry) z wyposażeniem

/**
 * Płyta-nakładka na koronie: wycinek pierścienia (oś `az` [°], połowa kąta `half` [°], promienie r0…r1) od y0 do y1 ze
 * skosami na całą wysokość (bieg `bev`). Współrzędne płyt biegunowe z przesunięciem `uOff` (nakładka = jedna płyta siatki).
 */
function polarSlab(B, az, half, r0, r1, y0, y1, bev, uOff, v0, n = 6) {
  const a0 = (az - half) * DEG; const a1 = (az + half) * DEG;
  const db = bev / ((r0 + r1) / 2);
  const dy = y1 - y0;
  const nl = Math.hypot(dy, bev);
  const P = (r, t, y, nx, ny, nz) => B.raw(Math.cos(t) * r, y, Math.sin(t) * r, nx, ny, nz, t * UREF + uOff, r - v0);
  const quad = (pa, pb, pc, pd, nrm) => {
    const q = [pa, pb, pc, pa, pc, pd];
    for (const [r, t, y] of q) { const m = nrm(t); P(r, t, y, m[0], m[1], m[2]); }
  };
  const up = () => [0, 1, 0];
  const radial = (sg) => (t) => [Math.cos(t) * sg * dy / nl, bev / nl, Math.sin(t) * sg * dy / nl];
  const tang = (sg) => (t) => [-Math.sin(t) * sg * dy / nl, bev / nl, Math.cos(t) * sg * dy / nl];
  const keep = B._rev;
  B._rev = 1;
  for (let i = 0; i < n; i++) {
    const ta = a0 + db + (a1 - a0 - 2 * db) * (i / n); const tb = a0 + db + (a1 - a0 - 2 * db) * ((i + 1) / n);
    const oa = a0 + (a1 - a0) * (i / n); const ob = a0 + (a1 - a0) * ((i + 1) / n);
    quad([r0 + bev, ta, y1], [r1 - bev, ta, y1], [r1 - bev, tb, y1], [r0 + bev, tb, y1], up);
    quad([r0, oa, y0], [r0 + bev, ta, y1], [r0 + bev, tb, y1], [r0, ob, y0], radial(-1));
    quad([r1 - bev, ta, y1], [r1, oa, y0], [r1, ob, y0], [r1 - bev, tb, y1], radial(1));
  }
  quad([r0, a0, y0], [r1, a0, y0], [r1 - bev, a0 + db, y1], [r0 + bev, a0 + db, y1], tang(-1));
  quad([r0, a1, y0], [r1, a1, y0], [r1 - bev, a1 - db, y1], [r0 + bev, a1 - db, y1], tang(1));
  B._rev = keep;
}

function buildCrownTop(B) {
  const N = NACZYNIE;
  const K = KORONA;
  const segs = N.segs;
  const n = KOMORA.sides;
  const per = segs / n;
  const R0 = KOMORA.pitR;
  const UOFF = U_OBW / K.plates / 2;                 // szwy płyt w osiach przerw między nakładkami
  const onEdge = (side, t) => {
    const pa = (side / n) * TAU; const pb = ((side + 1) / n) * TAU;
    const A = [Math.cos(pa) * R0, Math.sin(pa) * R0];
    const E = [Math.cos(pb) * R0 - A[0], Math.sin(pb) * R0 - A[1]];
    const dx = Math.cos(t); const dz = Math.sin(t);
    const s = (A[0] * E[1] - A[1] * E[0]) / (dx * E[1] - dz * E[0]);
    return [dx * s, dz * s];
  };
  const C = (r, t) => [Math.cos(t) * r, Math.sin(t) * r];
  /** pas korony: promień wewnętrzny (liczba albo krawędź studni), zewnętrzny, wysokości; `v0` — początek v płyt */
  const zone = (rIn, rOut, yIn, yOut, v0, opts = {}) => {
    for (let k = 0; k < segs; k++) {
      const t0 = (k / segs) * TAU; const t1 = ((k + 1) / segs) * TAU;
      const tm = (t0 + t1) / 2;
      const side = Math.floor(k / per);
      const i0 = rIn === null ? onEdge(side, t0) : C(rIn, t0);
      const i1 = rIn === null ? onEdge(side, t1) : C(rIn, t1);
      const yo = opts.flatIn && opts.flatIn(tm) ? yIn : yOut;
      let polys = [[[i0[0], i0[1], yIn], [...C(rOut, t0), yo], [...C(rOut, t1), yo], [i1[0], i1[1], yIn]]];
      if (KOMORA.bay.sides.includes(side) || inBaySector(t0, t1)) {
        const p = polys[0];
        polys = [clip(p, (q) => BAY.z0 - q[1]), clip(p, (q) => q[1] - BAY.z1)].filter((q) => q.length >= 3);
      }
      // normalna: pas płaski — w górę; faza — odchylona po promieniu (połysk krawędzi z kamery z góry)
      const dy = yIn - yo;
      const dr = rIn === null ? 1 : rOut - rIn;
      const nl = Math.hypot(dy, dr) || 1;
      const put = (q) => {
        let t = Math.atan2(q[1], q[0]);
        while (t - tm > Math.PI) t -= TAU;
        while (t - tm < -Math.PI) t += TAU;
        const rho = Math.hypot(q[0], q[1]);
        B.raw(q[0], q[2], q[1], (q[0] / rho) * dy / nl, dr / nl, (q[1] / rho) * dy / nl, t * UREF + (opts.uOff || 0), rho - v0);
      };
      for (const p of polys) for (let i = 1; i + 1 < p.length; i++) { put(p[0]); put(p[i + 1]); put(p[i]); }
    }
  };
  B.frame().rev(true);
  // 1. WARGA przy żarze: ciemna, okopcona stal (4 j. nad koroną), faza do pasa ostrzegawczego
  B.paint(WARGA, RODZ.stal, 0).ao(0.85);
  zone(null, K.lip - 4, K.lipY, K.lipY, 0);
  zone(K.lip - 4, K.lip, K.lipY, TOP, 0);
  // 2. PAS OSTRZEGAWCZY wokół studni
  B.paint(ZOLC, RODZ.pasy, 15).ao(1);
  zone(K.lip, K.haz, TOP, TOP, 0);
  // 3. PODKŁAD korony (ciemna farba; widać go w przerwach między nakładkami): szwy w osiach przerw
  B.paint(KORYTO, RODZ.farba, plyty(U_OBW / K.plates, K.plate - K.haz)).ao(0.8);
  zone(K.haz, K.plate, TOP, TOP, K.haz, { uOff: UOFF });
  // 4. KRAWĘDŹ w czerwieni sygnałowej: faza w dół (przy pomoście płasko — ciągła posadzka)
  B.paint(CZERWIEN, RODZ.farba, 0).ao(1);
  zone(K.plate, R_FL, TOP, TOP - 6, 0, { flatIn: inPlatformSector });
  // lico korony pod fazą (r 640): czerwień, poza sektorem pomostu
  B.rev(false);
  {
    const th = thetas(segs).filter((t) => !inPlatformSector(t) || Math.abs(t - POM.a0) < 1e-9 || Math.abs(t - POM.a1) < 1e-9);
    for (let k = 0; k + 1 < th.length; k++) {
      if (th[k + 1] - th[k] > 0.1) continue;
      B.paint(CZERWIEN, RODZ.farba, 0).ao(1);
      B.lathe({ r: R_FL, y: TOP - 6, nr: 1, ny: 0, v: 0 }, { r: R_FL, y: FL0, nr: 1, ny: 0, v: 40 }, [th[k], th[k + 1]]);
    }
  }
  // czerń za kratą szczeliny pierścienia odciągu (jak w makiecie — wnęka za licem studni)
  {
    const G = KOMORA.gaz.ring;
    const rb = KOMORA.pitR + 1;
    const thB = thetas(segs).filter((t) => !(t > 135 * DEG - 1e-6 && t < 168.75 * DEG + 1e-6));
    B.paint([0, 0, 0], RODZ.czern, 0);
    for (let k = 0; k + 1 < thB.length; k++) {
      if (thB[k + 1] - thB[k] > 0.1) continue;
      B.lathe({ r: rb, y: G.y0 - G.lipH, nr: -1, ny: 0, v: 0 }, { r: rb, y: TOP - 1, nr: -1, ny: 0, v: 40 }, [thB[k], thB[k + 1]]);
    }
  }
  // 5. NAKŁADKI PANCERNE: 16 płyt w kości (co 22,5°, bez zatoki taśmy) ze skosami — rytm korony z kamery gry
  const YC = TOP + K.capH;
  for (let k = 0; k < K.plates; k++) {
    const az = k * (360 / K.plates);
    if (K.capSkip.includes(az)) continue;
    B.frame().nodec().paint(KOSC, RODZ.farba, plyty(200, K.cap1 - K.cap0)).ao(1);
    polarSlab(B, capAxis(az), K.capHalf, K.cap0, K.cap1, TOP, YC, K.capH, capU(capAxis(az)), K.cap0);
  }
  // 6. GENERATORY POLA 0 g na nakładkach: obudowa z fazą, ciemna pokrywa z żebrami, szczelina emitera od strony studni
  for (const azd of N.flange.gens) {
    B.frame(azd, 592, YC).nodec();
    B.paint(STAL, RODZ.farba, 0).ao(1);
    B.box(0, 8, 0, 25, 8, 34, 3);
    B.paint(STAL_C, RODZ.zebra, 5).ao(1);
    B.box(5, 16.5, 0, 14, 0.7, 26);
    B.paint(CYJAN, RODZ.lampa, 1.1).lamp(KANAL.zeroG, EFEKT.staly, 0);
    B.box(-17, 16.5, 0, 2.2, 0.7, 26);
    B.nodec().paint(STAL_C, RODZ.stal, 0);
    B.box(27, 3, 0, 4, 3, 6);                          // przepust kablowy do kanału obwodowego
  }
  // LAMPY OBRZEŻA (32 na wierzchołkach studni — te same odbija kula): niska oprawa, klosz cyjan
  for (let k = 0; k < n; k++) {
    if (BAY.sides.includes(k) && BAY.sides.includes(k - 1)) continue;
    B.frame((k / n) * 360, K.lampR, TOP).nodec();
    B.paint(STAL_C, RODZ.stal, 0).ao(1);
    B.box(0, 2.5, 0, 6, 2.5, 7.5, 1.5);
    B.paint(CYJAN, RODZ.lampa, 1.3).lamp(KANAL.zawsze, EFEKT.staly, 0);
    B.box(0, 5.4, 0, 3.4, 0.5, 5);
  }
  B.nodec();
  // KANAŁ KABLOWY po obwodzie korony (przerwany zatoką) i światła przeszkodowe na słupkach w przerwach nakładek
  B.frame().paint(STAL_C, RODZ.stal, 0).ao(0.9);
  B.hoop(K.plate - 3, TOP + 2.2, 2.4, WIN.a1 + 0.02, WIN.a0 + TAU - 0.02, 144, 6);
  for (const azd of [33.75, 101.25, 191.25, 258.75, 326.25]) {
    B.frame(azd, K.plate - 12, TOP).nodec();
    B.paint(STAL, RODZ.stal, 0).ao(1);
    B.box(0, 9, 0, 2, 9, 2);
    B.paint(CZERWONE, RODZ.lampa, 2.6).lamp(KANAL.zawsze, EFEKT.blysk, azd / 360);
    B.box(0, 19.5, 0, 2.6, 1.5, 2.6);
  }
  B.nodec();
  // ZĘBY KORONY: głowice przypór wychodzą poza kołnierz (bez sektora pomostu i wyjścia rury odciągu) — korona czyta się
  // z góry jak wieniec pancerza; czerwona płytka na wierzchu
  for (const az of przyporyAz()) {
    if (inPlatformSector(az * DEG) || Math.abs(az - 130) < 1 || Math.abs(az - 230) < 1 || az === 290) continue;
    B.frame(az, 646, 0).nodec().paint(KOSC, RODZ.farba, 0).ao(1);
    B.box(0, 362, 0, 16, 38, 17, 4);
    B.paint(CZERWIEN, RODZ.farba, 0);
    B.box(-1, TOP + 0.6, 0, 9, 0.6, 17);
  }
  // NAPISY na nakładkach (po łuku): numer pieca i metal — w górnej połowie ekranu czytane od zewnątrz, w dolnej od środka
  const arc = (id, azd, w, r0, r1, ink, variant, flip, n2 = 8, axis = azd) => {
    const [u0, v0, u1, v1] = cellUV(id);
    const span = w / ((r0 + r1) / 2);
    for (let i = 0; i < n2; i++) {
      const f0 = i / n2; const f1 = (i + 1) / n2;
      const ta = azd * DEG + span * (f0 - 0.5); const tb = azd * DEG + span * (f1 - 0.5);
      const ua = flip ? u1 + (u0 - u1) * f0 : u0 + (u1 - u0) * f0;
      const ub = flip ? u1 + (u0 - u1) * f1 : u0 + (u1 - u0) * f1;
      const vi = flip ? v0 : v1; const vo = flip ? v1 : v0;
      const keep = B._d;
      B._d = [0, 0, ink, variant];
      const y = YC + 0.5;
      const P = (r, t, u, v) => { B.raw(Math.cos(t) * r, y, Math.sin(t) * r, 0, 1, 0, t * UREF + capU(axis), r - K.cap0, u, v); };
      P(r0, ta, ua, vi); P(r1, ta, ua, vo); P(r1, tb, ub, vo);
      P(r0, ta, ua, vi); P(r1, tb, ub, vo); P(r0, tb, ub, vi);
      B._d = keep;
    }
  };
  B.frame().rev(true).paint(KOSC, RODZ.farba, plyty(200, K.cap1 - K.cap0)).ao(1);
  const numer = (azd, flip) => {
    const s = flip ? -1 : 1;
    arc('d0', azd - s * 1.45, 25, 569, 615, TUSZ.czarny, WARIANT.staly, flip, 4, azd);
    arc('d0', azd + s * 1.45, 25, 569, 615, TUSZ.czarny, WARIANT.cyfra, flip, 4, azd);
  };
  numer(247.5, false); numer(67.5, true);
  arc('metal0', 337.5, 152, 573, 611, TUSZ.czarny, WARIANT.metal, false);
  arc('metal0', 112.5, 152, 573, 611, TUSZ.czarny, WARIANT.metal, true);
  arc('zerog', 22.5, 128, 576, 608, TUSZ.czarny, WARIANT.staly, true);
  arc('uwaga', 202.5, 128, 576, 608, TUSZ.czerwony, WARIANT.staly, false);
  arc('kreski', 181.5, 150, 583, 601, TUSZ.czarny, WARIANT.staly, false);
  B.rev(false);
  // STACJA ZAWORU ODCIĄGU przy wyjściu rury zbiorczej z korony (azymut rury): kołnierz, obudowa napędu, koło ręczne
  {
    const P = KOMORA.gaz.pipe;
    B.frame(P.az, P.r0, YC).nodec();
    B.paint(STAL_C, RODZ.stal, 0).ao(1);
    B.tube([0, 0, 0], [0, 4, 0], P.r + 7, P.r + 7, 20, true);
    B.paint(STAL, RODZ.farba, 0);
    B.box(-6, 9, 32, 13, 9, 11, 2.5);
    B.paint(ZOLC, RODZ.farba, 0);
    B.box(-6, 20, 32, 1.6, 2, 1.6);
    B.box(-6, 22.6, 32, 9, 0.9, 1.4);
    B.box(-6, 22.6, 32, 1.4, 0.9, 9);
  }
  B.frame();
}

// ---------------------------------------------------------------------------
// Przypory, wyposażenie pól płaszcza, rura obwodowa

function buildButtresses(B) {
  const Q = PRZYPORY;
  const t = Q.t;
  for (const az of przyporyAz()) {
    B.frame(az, 0, 0).nodec();
    for (let i = 0; i + 1 < Q.profile.length; i++) {
      const [r0, y0] = Q.profile[i];
      const [r1, y1] = Q.profile[i + 1];
      // boki (ciemniej przy płaszczu — wnęka)
      B.paint(KOSC, RODZ.farba, plyty(60, 180));
      for (const s of [-1, 1]) B.face([Q.rIn, y0, s * t], [r0, y0, s * t], [r1, y1, s * t], [Q.rIn, y1, s * t], [0, 0, s], null, [0.5, 1, 1, 0.5]);
      // półka zewnętrzna (ciemna stal, szersza od środnika)
      const dl = Math.hypot(r1 - r0, y1 - y0) || 1;
      const nx = (y1 - y0) / dl; const ny = -(r1 - r0) / dl;
      B.paint(STAL, RODZ.stal, 0).ao(1);
      B.face([r0 + nx * 3, y0 + ny * 3, -t - 4], [r0 + nx * 3, y0 + ny * 3, t + 4], [r1 + nx * 3, y1 + ny * 3, t + 4], [r1 + nx * 3, y1 + ny * 3, -t - 4], [nx, ny, 0]);
      for (const s of [-1, 1]) B.face([r0, y0, s * (t + 4)], [r0 + nx * 3, y0 + ny * 3, s * (t + 4)], [r1 + nx * 3, y1 + ny * 3, s * (t + 4)], [r1, y1, s * (t + 4)], [0, 0, s]);
    }
    // stopa przypory na pierścieniu podpór
    B.paint(STAL_C, RODZ.stal, 0).ao(0.9);
    B.box(618, -316, 0, 36, 4, t + 9);
  }
  B.frame();
}

function buildShellFittings(B) {
  const M = PLASZCZ.ringMain;
  // RURA OBWODOWA odciągu pod koroną (przerwa na zatokę taśmy), kołnierze w osiach pól, obejmy na przyporach
  B.frame().nodec().paint(IZOLACJA, RODZ.rura, 46).ao(0.8);
  B.hoop(M.R, M.y, M.r, WIN.a1 + 0.06, WIN.a0 + TAU - 0.06, 180, 12);
  for (let az = 0; az < 360; az += 20) {
    if (az > 130 && az < 190) continue;
    B.frame(az, M.R, M.y).paint(STAL_C, RODZ.stal, 0).ao(0.9);
    B.tube([0, 0, -4], [0, 0, 4], M.r + 3.5, M.r + 3.5, 14, true);
  }
  for (const az of przyporyAz()) {
    B.frame(az, przyporaR(M.y), M.y).paint(STAL_C, RODZ.stal, 0).ao(0.9);
    B.box(15, -M.r - 3, 0, 15, 3, PRZYPORY.t + 6);
  }
  // pola między przyporami (oś pola = wielokrotność 20°): radiatory, piony, oprawy pod koroną, skrzynki
  const radiat = [60, 80, 200, 240, 260, 320, 340];
  const piony = [0, 100, 220, 280];
  for (let az = 0; az < 360; az += 20) {
    if (az > 130 && az < 190) continue;
    B.frame(az, R_SH, 0).nodec();
    // oprawa pod koroną (światło na płaszcz liczy materiał)
    B.paint(STAL_C, RODZ.stal, 0).ao(0.8);
    B.box(8, 311, 0, 7, 3, 16);
    B.paint(CIEPLE, RODZ.lampa, 1.4).lamp(KANAL.zawsze, EFEKT.staly, 0);
    B.box(8, 307.4, 0, 5, 0.6, 13);
    B.nodec();
    if (radiat.includes(az)) {
      // radiator: rama w kości, żebra poziome
      B.paint(STAL_C, RODZ.zebra, 9).ao(0.9);
      B.box(8, 95, 0, 8, 112, 62);
      B.paint(KOSC, RODZ.farba, 0).ao(1);
      B.box(9, 211, 0, 10, 4, 68);
      B.box(9, -21, 0, 10, 4, 68);
      for (const s of [-1, 1]) B.box(9, 95, s * 66, 10, 120, 3);
      B.paint(MIEDZ, RODZ.rura, 0).ao(0.9);
      for (const s of [-1, 1]) B.tube([12, 215, s * 40], [12, M.y - M.r, s * 40], 5, 5, 8);
    }
    if (piony.includes(az)) {
      B.paint(IZOLACJA, RODZ.rura, 60).ao(0.85);
      for (const s of [-1, 1]) {
        B.tube([13, -258, s * 34], [13, M.y - 4, s * 34], 9, 9, 10);
        B.tube([13, M.y - 4, s * 34], [M.R - R_SH, M.y - 4, s * 34], 9, 9, 10);
      }
      B.paint(STAL_C, RODZ.stal, 0);
      for (const y of [-200, -40, 120]) B.box(13, y, 0, 6, 5, 50);
    }
    // skrzynka przyłączowa z kontrolkami nad pasem sygnałowym
    if (az % 40 === 0) {
      B.paint(STAL, RODZ.stal, 0).ao(1);
      B.box(6, -40, 58, 6, 16, 11, 1.5);
      B.paint(ZIELONE, RODZ.lampa, 1.2).lamp(KANAL.zawsze, EFEKT.staly, 0);
      B.box(12.3, -32, 55, 0.5, 2, 2);
      B.paint(BURSZTYN, RODZ.lampa, 1.4).lamp(KANAL.grzanie, EFEKT.staly, 0);
      B.box(12.3, -32, 61, 0.5, 2, 2);
      B.nodec();
    }
  }
  // NAPISY NA PŁASZCZU: numer pieca i metal na czterech polach (po jednym na ćwiartkę)
  for (const az of [20, 40, 120, 300]) wallNumber(B, az);
  B.frame().nodec();
}
/**
 * Napis na płaszczu (po walcu): pole o osi `az` [°], `sA…sB` — odległość po obwodzie od osi pola [j.] (dodatnia ku rosnącemu
 * azymutowi; patrząc z zewnątrz napis biegnie ku malejącemu azymutowi, więc sA > sB), wysokości y0…y1.
 */
function wallDecal(B, az, sA, sB, y0, y1, id, ink, variant, n = 6) {
  const [u0, v0, u1, v1] = cellUV(id);
  const r = R_SH + 0.5;
  const keep = B._d;
  B._d = [0, 0, ink, variant];
  B.frame().rev(true).paint(KOSC, RODZ.farba, plyty(100, 119)).ao(1);
  const P = (sq, y, u, v) => {
    const t = az * DEG + sq / R_SH;
    B.raw(Math.cos(t) * r, y, Math.sin(t) * r, Math.cos(t), 0, Math.sin(t), t * UREF, FL0 - y, u, v);
  };
  for (let i = 0; i < n; i++) {
    const f0 = i / n; const f1 = (i + 1) / n;
    const sa = sA + (sB - sA) * f0; const sb = sA + (sB - sA) * f1;
    const ua = u0 + (u1 - u0) * f0; const ub = u0 + (u1 - u0) * f1;
    P(sa, y0, ua, v1); P(sb, y0, ub, v1); P(sb, y1, ub, v0);
    P(sa, y0, ua, v1); P(sb, y1, ub, v0); P(sa, y1, ua, v0);
  }
  B._d = keep;
  B.rev(false);
}
function wallNumber(B, az) {
  wallDecal(B, az, 72, 0, 40, 190, 'd0', TUSZ.czarny, WARIANT.staly, 4);
  wallDecal(B, az, 0, -72, 40, 190, 'd0', TUSZ.czarny, WARIANT.cyfra, 4);
  wallDecal(B, az, 72, -72, -14, 22, 'metal0', TUSZ.czarny, WARIANT.metal, 8);
}

// ---------------------------------------------------------------------------
// Pierścień podpór, żebra stożka, nogi, zastrzały

function buildSupport(B, { bezNog = false } = {}) {
  const N = NACZYNIE;
  const G = N.ring;
  const y0 = G.y - G.h / 2;
  const y1 = G.y + G.h / 2;
  const th = thetas(N.segs);
  const rIn = Math.min(shellRadiusAt(y0), shellRadiusAt(y1)) - 1;
  const P = (r, y, nr, ny, v) => ({ r, y, nr, ny, v });
  B.frame().nodec();
  // półka górna i dolna (stal z nitami), lico — zderzak w płaszczyźnie gry: pasy ostrzegawcze
  B.paint(ZOLC, RODZ.pasy, 44).ao(0.9);
  B.lathe(P(rIn, y1, 0, 1, 0), P(G.r1 + 4, y1, 0, 1, G.r1 + 4 - rIn), th);
  B.paint(STAL, RODZ.stal, plyty(100, 40)).ao(0.9);
  B.lathe(P(G.r1 + 4, y1, 1, 0, 0), P(G.r1 + 4, y1 - 9, 1, 0, 9), th);
  B.lathe(P(G.r1 + 4, y0 + 9, 1, 0, 0), P(G.r1 + 4, y0, 1, 0, 9), th);
  B.lathe(P(G.r1 + 4, y0, 0, -1, 0), P(rIn, y0, 0, -1, G.r1 + 4 - rIn), th);
  B.paint(ZOLC, RODZ.pasy, 44).ao(1);
  B.lathe(P(G.r1, y1 - 9, 1, 0, 0), P(G.r1, y0 + 9, 1, 0, G.h - 18), th);
  B.paint(STAL_C, RODZ.stal, 0).ao(0.8);
  B.lathe(P(G.r1 + 4, y1 - 9, 0, -1, 0), P(G.r1, y1 - 9, 0, -1, 4), th);
  B.lathe(P(G.r1, y0 + 9, 0, 1, 0), P(G.r1 + 4, y0 + 9, 0, 1, 4), th);
  // oprawy pod pierścieniem (światło na stożek, żebra i nogi — materiał)
  for (const az of PODSWIETLENIE.az) {
    B.frame(az, PODSWIETLENIE.r, y0).nodec().paint(STAL_C, RODZ.stal, 0).ao(0.9);
    B.box(0, -3, 0, 9, 3, 14);
    B.paint(CIEPLE, RODZ.lampa, 1.7).lamp(KANAL.zawsze, EFEKT.staly, 0);
    B.box(0, -6.5, 0, 7, 0.5, 11);
  }
  B.frame().nodec();
  // ŻEBRA STOŻKA w linii przypór (bez azymutów nóg): od pierścienia do gardzieli — stożek czyta się od krawędzi pierścienia
  const legs = new Set(N.legs.az);
  const ys = [y0, -440, -500, -560, -620, -680, -716];
  const rOut = (y) => 650 + (y - y0) * ((150 - 650) / (-716 - y0));
  for (const az of przyporyAz().concat(PRZYPORY.skip)) {
    if (legs.has(az)) continue;
    B.frame(az, 0, 0);
    const t = 8;
    for (let i = 0; i + 1 < ys.length; i++) {
      const ya = ys[i]; const yb = ys[i + 1];
      const ia = shellRadiusAt(ya) - 2; const ib = shellRadiusAt(yb) - 2;
      const oa = rOut(ya); const ob = rOut(yb);
      B.paint(ZAR_STAL, RODZ.stozek, 0);
      for (const s of [-1, 1]) B.face([ia, ya, s * t], [oa, ya, s * t], [ob, yb, s * t], [ib, yb, s * t], [0, 0, s], null, [0.45, 1, 1, 0.45]);
      B.paint(STAL_C, RODZ.stal, 0).ao(1);
      B.face([oa, ya, -t - 2], [oa, ya, t + 2], [ob, yb, t + 2], [ob, yb, -t - 2], [0.6, -0.8, 0]);
    }
  }
  // (O1) obudowa niesie naczynie: bez nóg, stóp i zastrzałów (`bezNog`) — reszta geometrii bez zmian
  if (bezNog) return;
  // NOGI: słupy skrzynkowe zbieżne (głowica pod pierścieniem → stopa na pokładzie hali), kołnierze, pasy przy stopie
  const L = N.legs;
  for (let k = 0; k < L.az.length; k++) {
    const a = L.az[k] * DEG;
    const c = Math.cos(a); const s = Math.sin(a);
    B.frame().nodec();
    const yF = HALA.deckY + 12;
    const seg = (ya, yb, col, kind, par, grow = 0) => {
      const pa = legAt(k, ya); const pb = legAt(k, yb);
      const wa = L.w0 + (L.w1 - L.w0) * ((y0 - ya) / (y0 - yF)) + grow;
      const wb = L.w0 + (L.w1 - L.w0) * ((y0 - yb) / (y0 - yF)) + grow;
      B.paint(col, kind, par).ao(1);
      const Cn = (p, y, w, i, j) => [p[0] + (c * i - s * j) * w / 2, y, p[1] + (s * i + c * j) * w / 2];
      const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      for (let q = 0; q < 4; q++) {
        const [i0, j0] = ring[q]; const [i1, j1] = ring[(q + 1) % 4];
        const o = [(c * (i0 + i1) - s * (j0 + j1)) / 2, 0, (s * (i0 + i1) + c * (j0 + j1)) / 2];
        B.face(Cn(pa, ya, wa, i0, j0), Cn(pa, ya, wa, i1, j1), Cn(pb, yb, wb, i1, j1), Cn(pb, yb, wb, i0, j0), o);
      }
    };
    seg(y0, -1150, STAL, RODZ.stal, plyty(60, 150, true));
    seg(-1150, yF, ZOLC, RODZ.pasy, 36);
    for (const yc of [-470, -700, -930, -1150]) seg(yc + 9, yc - 9, STAL_C, RODZ.stal, 0, 12);
    // głowica pod pierścieniem i stopa
    const head = legAt(k, y0);
    const foot = legAt(k, yF);
    B.frameAt(head[0], y0, head[1], L.az[k]).paint(STAL_C, RODZ.stal, 0);
    B.box(0, -5, 0, L.w0 / 2 + 12, 5, L.w0 / 2 + 12);
    B.frameAt(foot[0], HALA.deckY, foot[1], L.az[k]);
    B.paint(STAL, RODZ.stal, 0);
    B.box(0, 7, 0, L.foot / 2, 7, L.foot / 2, 3);
    B.paint([0.2, 0.197, 0.19], RODZ.farba, 0);
    B.box(0, 1.2, 0, L.foot / 2 + 18, 1.2, L.foot / 2 + 18);
    B.paint(STAL_C, RODZ.stal, 0);
    for (const i of [-1, 1]) for (const j of [-1, 1]) B.box(i * (L.foot / 2 - 14), 16, j * (L.foot / 2 - 14), 4, 2, 4);
    // żebra stopy (cztery trójkątne blachy)
    B.paint(STAL, RODZ.stal, 0);
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const w = L.w1 / 2 + 2;
      const e = L.foot / 2 - 6;
      const A = [i * w, 14, j * w]; const Bq = [i * e, 14, j * e]; const C = [i * w, 96, j * w];
      B.face(A, Bq, C, C, [j, 0, i]);
      B.face(A, Bq, C, C, [-j, 0, -i]);
    }
  }
  // ZASTRZAŁY (X) z rur między nogami 130–230° i 230–310°, blacha węzłowa w krzyżu
  B.frame().nodec();
  const yT = -560;
  const yB = HALA.deckY + 90;
  for (const [a0, a1] of L.braces) {
    const i0 = L.az.indexOf(a0); const i1 = L.az.indexOf(a1);
    const pA = (y) => { const q = legAt(i0, y); return [q[0], y, q[1]]; };
    const pB = (y) => { const q = legAt(i1, y); return [q[0], y, q[1]]; };
    B.paint(STAL, RODZ.stal, 0).ao(1);
    B.tube(pA(yT), pB(yB), 13, 13, 12);
    B.tube(pA(yB), pB(yT), 13, 13, 12);
    B.tube(pA(yB), pB(yB), 15, 15, 12);
    const m = [(pA(yT)[0] + pB(yB)[0]) / 2, (yT + yB) / 2, (pA(yT)[2] + pB(yB)[2]) / 2];
    B.paint(STAL_C, RODZ.stal, 0);
    const d = [pB(yB)[0] - pA(yB)[0], 0, pB(yB)[2] - pA(yB)[2]];
    const dl = Math.hypot(d[0], d[2]);
    B.frameAt(m[0], m[1], m[2], Math.atan2(d[2], d[0]) / DEG);
    B.box(0, 0, 0, 46, 46, 3);
    B.frame();
    void dl;
  }
}

// ---------------------------------------------------------------------------
// Skrzynia zatoki taśmy z portalem wlotu

function buildBayBox(B, { bayInlet = false } = {}) {
  const t = BOX.thick;
  const yb = BOX.floorY - t;
  const yt = FL0;
  const x0 = BAY.x0;
  const z0 = BAY.z0 - t;
  const z1 = BAY.z1 + t;
  const xe = (z) => -Math.sqrt(R_SH * R_SH - z * z);
  B.frame().nodec().paint(KOSC, RODZ.farba, plyty(180, 138)).ao(1);
  B.face([x0, yb, z0], [xe(z0), yb, z0], [xe(z0), yt, z0], [x0, yt, z0], [0, 0, -1]);
  B.face([xe(z1), yb, z1], [x0, yb, z1], [x0, yt, z1], [xe(z1), yt, z1], [0, 0, 1]);
  const wall = (ya, yc, za, zc) => B.face([x0, ya, zc], [x0, ya, za], [x0, yc, za], [x0, yc, zc], [-1, 0, 0]);
  if (!bayInlet) wall(yb, yt, z0, z1);
  else {
    const I = BAY_INLET;
    wall(yb, I.y0, z0, z1); wall(I.y1, yt, z0, z1); wall(I.y0, I.y1, z0, I.z0); wall(I.y0, I.y1, I.z1, z1);
    // portal wlotu taśmy rudy: rama w żółci, pasy ostrzegawcze na nadprożu
    B.paint(ZOLC, RODZ.farba, 0);
    const r = I.rim;
    B.box(x0 - 4, I.y0 - r / 2, (I.z0 + I.z1) / 2, 5, r / 2, (I.z1 - I.z0) / 2 + r);
    B.box(x0 - 4, (I.y0 + I.y1) / 2, I.z0 - r / 2, 5, (I.y1 - I.y0) / 2, r / 2);
    B.box(x0 - 4, (I.y0 + I.y1) / 2, I.z1 + r / 2, 5, (I.y1 - I.y0) / 2, r / 2);
    B.paint(ZOLC, RODZ.pasy, 20);
    B.box(x0 - 4, I.y1 + r, (I.z0 + I.z1) / 2, 5, r, (I.z1 - I.z0) / 2 + r);
  }
  // dno od spodu (do łuku płaszcza)
  const poly = [[x0, z0], [x0, z1]];
  const th = thetas(NACZYNIE.segs, [WIN.a0, WIN.a1]).filter((a) => a >= WIN.a0 - 1e-9 && a <= WIN.a1 + 1e-9);
  for (const a of th) poly.push([Math.cos(a) * R_SH, Math.sin(a) * R_SH]);
  B.paint(STAL, RODZ.stal, 0).ao(0.6);
  B.flat(poly, yb, false);
  // żebra ramowe skrzyni co 180 j. (dno i boki) i pas sygnałowy wzdłuż górnej krawędzi
  B.paint(STAL, RODZ.stal, 0).ao(0.9);
  for (let x = x0 + 90; x < xe(z1) - 30; x += 180) {
    B.box(x, yb - 6, (z0 + z1) / 2, 7, 6, (z1 - z0) / 2 + 8);
    B.box(x, (yb + yt) / 2, z0 - 4, 7, (yt - yb) / 2, 4);
    if (x < xe(z1) - 40) B.box(x, (yb + yt) / 2, z1 + 4, 7, (yt - yb) / 2, 4);
  }
  B.paint(CZERWIEN, RODZ.farba, 0).ao(1);
  B.box((x0 + xe(z0)) / 2 - 20, yt - 22, z0 - 1.2, (xe(z0) - x0) / 2 - 22, 14, 1.2);
  B.box((x0 + xe(z1)) / 2 - 20, yt - 22, z1 + 1.2, (xe(z1) - x0) / 2 - 22, 14, 1.2);
}

// ---------------------------------------------------------------------------
// Pomost wytopu

function buildPlatform(B) {
  const D = KOMORA.deck;
  const yS = FL0;
  const g = POMOST.girder;
  B.frame().nodec();
  // płyty pomostu 180 × 180 (od góry) i spód
  B.paint(POKLAD, RODZ.farba, plyty(180, 180)).ao(1);
  for (const p of deckPieces()) B.flat(p.slice().reverse(), TOP, true);
  B.paint(STAL, RODZ.stal, 0).ao(0.5);
  for (const p of deckPieces()) B.flat(p, yS - 1.2, false);
  // czoła płyt: pas w czerwieni sygnałowej na krawędziach pomostu
  B.paint(CZERWIEN, RODZ.farba, 0).ao(1);
  const zc = Math.sqrt(R_FL * R_FL - D.x1 * D.x1);
  const fascia = (ax, az, bx, bz, o) => B.face([ax, yS, az], [bx, yS, bz], [bx, TOP, bz], [ax, TOP, az], o);
  fascia(D.x0, D.z0, D.x1, D.z0, [0, 0, -1]);
  fascia(D.x0, D.z1, D.x1, D.z1, [0, 0, 1]);
  fascia(D.x0, D.z0, D.x0, BAY.z0, [-1, 0, 0]);
  fascia(D.x0, BAY.z1, D.x0, D.z1, [-1, 0, 0]);
  fascia(D.x1, D.z0, D.x1, -zc, [1, 0, 0]);
  fascia(D.x1, zc, D.x1, D.z1, [1, 0, 0]);
  // lica wykopu zatoki w grubości pomostu
  B.paint(STAL_C, RODZ.stal, 0).ao(0.7);
  fascia(D.x0, BAY.z0, BAY.xa, BAY.z0, [0, 0, 1]);
  fascia(D.x0, BAY.z1, BAY.xb, BAY.z1, [0, 0, -1]);
  // pasy ostrzegawcze wzdłuż wykopu zatoki
  B.paint(ZOLC, RODZ.pasy, 18).ao(1);
  B.flat([[D.x0, BAY.z0 - 16], [D.x0, BAY.z0], [BAY.xa - 24, BAY.z0], [BAY.xa - 24, BAY.z0 - 16]], TOP + 0.4, true);
  B.flat([[D.x0, BAY.z1], [D.x0, BAY.z1 + 16], [BAY.xb - 20, BAY.z1 + 16], [BAY.xb - 20, BAY.z1]], TOP + 0.4, true);
  // lampy biegu taśmy wzdłuż wykopu (światło biegnie ku naczyniu, gdy taśma jedzie)
  for (let x = BAY.x0 + 90; x < BAY.xa - 40; x += 180) {
    for (const z of [BAY.z0 - 26, BAY.z1 + 26]) {
      B.frameAt(x, TOP, z).nodec().paint(STAL_C, RODZ.stal, 0).ao(1);
      B.box(0, 2.5, 0, 8, 2.5, 5, 1.5);
      B.paint(CIEPLE, RODZ.lampa, 1.5).lamp(KANAL.tasma, EFEKT.bieg, (x - BAY.x0) / 1100);
      B.box(0, 5.4, 0, 5.5, 0.5, 3);
    }
  }
  B.frame().nodec();
  // KORYTA KABLOWE (żebrowane pokrywy w ramie): transformatory → szafy cewek → korona
  const tray = (x0, z0, x1, z1) => {
    const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2; const hx = Math.abs(x1 - x0) / 2; const hz = Math.abs(z1 - z0) / 2;
    B.paint(STAL_C, RODZ.zebra, 9).ao(0.9);
    B.box(cx, TOP + 1.6, cz, hx, 1.6, hz);
    B.paint(STAL, RODZ.stal, 0).ao(1);
    if (hx > hz) { B.box(cx, TOP + 2, cz - hz - 1.5, hx, 2, 1.5); B.box(cx, TOP + 2, cz + hz + 1.5, hx, 2, 1.5); }
    else { B.box(cx - hx - 1.5, TOP + 2, cz, 1.5, 2, hz); B.box(cx + hx + 1.5, TOP + 2, cz, 1.5, 2, hz); }
  };
  tray(-804, -492, -776, -394);
  tray(-950, -224, -586, -200);
  // kładki nad rurą zbiorczą radiatorów (stopnie i pomost z kraty, poręcze)
  for (const z of [-250, 560]) {
    B.frameAt(KOMORA.radHeaderX, TOP, z).nodec();
    B.paint(STAL_C, RODZ.zebra, 4).ao(1);
    B.box(0, 37, 0, 20, 1.5, 22);
    for (const sx of [-1, 1]) { B.box(sx * 27, 25, 0, 7, 1.2, 22); B.box(sx * 39, 13, 0, 6, 1.2, 22); }
    B.paint(ZOLC, RODZ.farba, 0);
    for (const sz of [-1, 1]) {
      B.beam([-44, 30, sz * 22], [-20, 56, sz * 22], 2, 2);
      B.beam([-20, 56, sz * 22], [20, 56, sz * 22], 2, 2);
      B.beam([20, 56, sz * 22], [44, 30, sz * 22], 2, 2);
      for (const sx of [-1, 1]) { B.box(sx * 20, 46, sz * 22, 1.2, 10, 1.2); B.box(sx * 44, 15, sz * 22, 1.2, 15, 1.2); }
    }
  }
  B.frame().nodec();
  // SŁUPY, DŹWIGARY, ZASTRZAŁY (pod pomostem)
  B.paint(STAL, RODZ.stal, plyty(64, 200, true)).ao(1);
  for (const [x, z] of POMOST.cols) B.box(x, (HALA.deckY + yS) / 2, z, POMOST.colW / 2, (yS - HALA.deckY) / 2, POMOST.colW / 2);
  B.paint(STAL_C, RODZ.stal, 0);
  for (const [x, z] of POMOST.cols) {
    B.box(x, yS - g - 8, z, POMOST.colW / 2 + 12, 8, POMOST.colW / 2 + 12);
    B.box(x, HALA.deckY + 7, z, POMOST.colW / 2 + 22, 7, POMOST.colW / 2 + 22, 3);
    for (const y of [-900, -500, -100]) B.box(x, y, z, POMOST.colW / 2 + 5, 7, POMOST.colW / 2 + 5);
  }
  B.paint(STAL, RODZ.stal, 0).ao(0.8);
  const gy = yS - g / 2;
  const bz0 = BAY.z0 - BOX.thick;
  const bz1 = BAY.z1 + BOX.thick;
  B.box((D.x0 + D.x1) / 2, gy, D.z0 + g / 2, (D.x1 - D.x0) / 2, g / 2, g / 2);
  B.box((D.x0 + D.x1) / 2, gy, D.z1 - g / 2, (D.x1 - D.x0) / 2, g / 2, g / 2);
  for (const x of [D.x0 + g / 2, POMOST.cols[2][0], POMOST.cols[0][0]]) {
    B.box(x, gy, (D.z0 + bz0) / 2, g / 2, g / 2, (bz0 - D.z0) / 2);
    B.box(x, gy, (bz1 + D.z1) / 2, g / 2, g / 2, (D.z1 - bz1) / 2);
  }
  for (const s of [-1, 1]) B.box(D.x1 - g / 2, gy, s * (zc + 4 + D.z1) / 2, g / 2, g / 2, (D.z1 - zc - 4) / 2);
  for (const [x, z] of POMOST.cols) B.beam([x, yS - 260, z], [x, yS - g, z - Math.sign(z) * 220], 18, 18);
  // kratownica między słupami w płaszczyznach z = ±800 (krzyż z rur)
  for (const z of [-800, 800]) {
    const xa = POMOST.cols[2][0]; const xb = POMOST.cols[0][0];
    B.tube([xa, -200, z], [xb, -1100, z], 11, 11, 10);
    B.tube([xa, -1100, z], [xb, -200, z], 11, 11, 10);
    B.tube([xa, -1100, z], [xb, -1100, z], 12, 12, 10);
  }
  // BARIERKI (żółć ostrzegawcza): słupki co ~90 j., poręcz, przeciąg, krawężnik. (K2-W) Każda barierka zapisuje swój
  // przedział wierzchołków w `B.rails` (krawędź pomostu, odcinek, [start, end)) — kocioł baterii, którego pomost styka się
  // z pomostem sąsiada, nie rysuje barierki na szwie (`kociol/obraz.js`, `seamGeometry`); geometria bez zmian
  const rail = (ax, az, bx, bz, edge) => {
    const start = B.n;
    railBody(ax, az, bx, bz);
    B.rails.push({ edge, a: [ax, az], b: [bx, bz], start, end: B.n });
  };
  const railBody = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 90));
    B.paint(ZOLC, RODZ.farba, 0).ao(1);
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      B.box(ax + (bx - ax) * f, TOP + 12, az + (bz - az) * f, 1.6, 12, 1.6);
    }
    B.beam([ax, TOP + 23, az], [bx, TOP + 23, bz], 2.6, 2.6);
    B.beam([ax, TOP + 12, az], [bx, TOP + 12, bz], 1.8, 1.8);
    B.paint(STAL_C, RODZ.stal, 0);
    B.beam([ax, TOP + 2.5, az], [bx, TOP + 2.5, bz], 2, 5);
  };
  const e = 5;
  rail(D.x0 + e, D.z0 + e, D.x1 - e, D.z0 + e, 'z0');
  rail(D.x0 + e, D.z1 - e, D.x1 - e, D.z1 - e, 'z1');
  rail(D.x0 + e, D.z0 + e, D.x0 + e, BAY.z0 - 60, 'x0');
  rail(D.x0 + e, BAY.z1 + 60, D.x0 + e, D.z1 - e, 'x0');
  rail(D.x1 - e, D.z0 + e, D.x1 - e, -zc - 14, 'x1');
  rail(D.x1 - e, zc + 14, D.x1 - e, D.z1 - e, 'x1');
  // RADIATORY: wanna pod żebrami (żebra — obraz komory), rama, kolektory do rury zbiorczej z izolacją
  const K = KOMORA;
  const hx = K.radHeaderX;
  let hz0 = Infinity; let hz1 = -Infinity;
  for (const [x0, z0, x1, z1] of K.radiators) {
    const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
    B.paint([0.03, 0.03, 0.033], RODZ.stal, 0).ao(0.7);
    B.box(cx, TOP + 1.2, cz, (x1 - x0) / 2, 1.2, (z1 - z0) / 2);
    B.paint(KOSC, RODZ.farba, 0).ao(1);
    B.box(cx, TOP + 3, z0 - 4, (x1 - x0) / 2 + 8, 3, 4, 1.5);
    B.box(cx, TOP + 3, z1 + 4, (x1 - x0) / 2 + 8, 3, 4, 1.5);
    B.box(x0 - 4, TOP + 3, cz, 4, 3, (z1 - z0) / 2, 1.5);
    B.box(x1 + 4, TOP + 3, cz, 4, 3, (z1 - z0) / 2, 1.5);
    B.paint(IZOLACJA, RODZ.rura, 40).ao(0.9);
    B.tube([x1 + 8, TOP + 16, cz], [hx, TOP + 16, cz], 10, 10, 12);
    B.paint(STAL, RODZ.stal, 0).ao(1);
    B.box(hx, TOP + 15, cz, 18, 15, 18, 3);
    hz0 = Math.min(hz0, cz); hz1 = Math.max(hz1, cz);
  }
  B.paint(IZOLACJA, RODZ.rura, 52).ao(0.9);
  B.tube([hx, TOP + 19, hz0], [hx, TOP + 19, hz1], 13, 13, 14);
  B.paint(STAL, RODZ.stal, 0).ao(1);
  for (const z of [BAY.z0 - 24, BAY.z1 + 24]) B.box(hx, TOP + 10, z, 15, 10, 15, 2);
  const fx = -Math.sqrt((K.pitR + 44) ** 2 - K.radHeaderZ ** 2);
  B.paint(IZOLACJA, RODZ.rura, 52).ao(0.9);
  B.tube([hx, TOP + 19, K.radHeaderZ], [fx, TOP + 19, K.radHeaderZ], 13, 13, 14);
  B.paint(KOSC, RODZ.farba, 0).ao(1);
  B.box(fx, TOP + 15, K.radHeaderZ, 20, 15, 20, 3);
  B.paint(ZOLC, RODZ.farba, 0);
  B.box(fx, TOP + 33, K.radHeaderZ, 8, 0.9, 1.3);
  B.box(fx, TOP + 33, K.radHeaderZ, 1.3, 0.9, 8);
  // KABINA WYTOPU: korpus w kości z fazą, ciemny dach z osprzętem, pas szyb ku naczyniu, lampy stanu
  const cb = K.cabin;
  B.frameAt(cb.x, TOP, cb.z).paint(KOSC, RODZ.farba, plyty(125, 80)).ao(1);
  B.box(0, 40, 0, cb.w / 2, 40, cb.d / 2, 0, true);
  B.paint(STAL, RODZ.stal, 0);
  B.box(0, 85, 0, cb.w / 2 + 7, 5, cb.d / 2 + 7, 4);
  B.paint(STAL_C, RODZ.zebra, 7);
  B.box(-60, 95, -20, 40, 5, 34, 2);
  B.paint(KOSC, RODZ.farba, 0);
  B.box(52, 96, 30, 30, 6, 22, 3);
  B.paint([0.02, 0.03, 0.04], RODZ.szklo, 0.5);
  B.box(cb.w / 2 + 1, 52, 0, 1.2, 17, cb.d / 2 - 22);
  B.box(0, 52, cb.d / 2 + 1, cb.w / 2 - 34, 14, 1.2);
  B.paint(CZERWIEN, RODZ.farba, 0);
  B.box(0, 12, cb.d / 2 + 1, cb.w / 2 - 2, 7, 1);
  B.box(cb.w / 2 + 1, 12, 0, 1, 7, cb.d / 2 - 2);
  B.paint(ZIELONE, RODZ.lampa, 1.6).lamp(KANAL.tasma, EFEKT.staly, 0);
  B.box(-86, 92, -cb.d / 2 - 2, 5, 3, 3);
  B.paint(BURSZTYN, RODZ.lampa, 1.8).lamp(KANAL.grzanie, EFEKT.staly, 0);
  B.box(-66, 92, -cb.d / 2 - 2, 5, 3, 3);
  B.paint(CZERWONE, RODZ.lampa, 2.2).lamp(KANAL.grawitacja, EFEKT.staly, 0);
  B.box(-46, 92, -cb.d / 2 - 2, 5, 3, 3);
  B.nodec();
  // SZAFY ZASILANIA CEWEK: cztery szafy z żebrowanym dachem i listwą kontrolek
  for (let k = 0; k < 4; k++) {
    B.frameAt(-640 - k * 96, TOP, -330).paint(k % 2 ? STAL : KOSC, RODZ.farba, 0).ao(1);
    B.box(0, 34, 0, 39, 34, 60, 3);
    B.paint(STAL_C, RODZ.zebra, 6);
    B.box(0, 69, -8, 30, 1.2, 40);
    B.paint(BURSZTYN, RODZ.lampa, 1.3).lamp(KANAL.grzanie, EFEKT.bieg, k / 4);
    B.box(0, 46, 61, 25, 3, 0.8);
    B.nodec();
  }
  B.shadowBoxes.push([-640 - 3 * 96 - 39, -390, -640 + 39, -270, TOP + 68]);
  B.frame().paint(MIEDZ, RODZ.rura, 30).ao(0.9);
  B.tube([-600, TOP + 20, -330], [-520, TOP + 20, -216], 12, 12, 12);
  // TRANSFORMATORY cewek (trzy kadzie z radiatorami i izolatorami) w polu z pasami
  for (let k = 0; k < 3; k++) {
    B.frameAt(-640 - k * 150, TOP, -560).paint(STAL, RODZ.farba, 0).ao(1);
    B.box(0, 30, 0, 44, 30, 34, 4, true);
    B.paint(STAL_C, RODZ.zebra, 6);
    B.box(0, 30, -40, 40, 26, 6);
    B.box(0, 30, 40, 40, 26, 6);
    B.paint([0.5, 0.47, 0.4], RODZ.farba, 0);
    for (const i of [-1, 0, 1]) B.tube([i * 24, 60, 0], [i * 24, 84, 0], 5, 3, 8, true);
    B.paint(MIEDZ, RODZ.rura, 0);
    B.tube([-24, 82, 0], [24, 82, 0], 1.6, 1.6, 6);
  }
  B.frame().paint(ZOLC, RODZ.pasy, 18).ao(1);
  const hz = (x0, z0, x1, z1) => B.flat([[x0, z0], [x0, z1], [x1, z1], [x1, z0]], TOP + 0.4, true);
  hz(-1024, -622, -566, -610); hz(-1024, -510, -566, -498); hz(-1024, -610, -1012, -510); hz(-578, -610, -566, -510);
  // MASZTY LAMP w narożach pomostu (światło na pokład liczy materiał)
  for (const [x, z] of MASZTY.at) {
    B.frameAt(x, TOP, z).nodec().paint(STAL, RODZ.stal, 0).ao(1);
    B.box(0, 3, 0, 9, 3, 9, 2);
    B.box(0, MASZTY.h / 2, 0, 2.6, MASZTY.h / 2, 2.6);
    const sx = -Math.sign(x + 965); const sz = -Math.sign(z);
    B.box(sx * 9, MASZTY.h + 2, sz * 9, 13, 3, 13, 1.5);
    B.paint(CIEPLE, RODZ.lampa, 2.4).lamp(KANAL.zawsze, EFEKT.staly, 0);
    B.box(sx * 9, MASZTY.h - 1.6, sz * 9, 10, 0.7, 10);
    B.paint(CZERWONE, RODZ.lampa, 2.6).lamp(KANAL.zawsze, EFEKT.blysk, (x + z) / 4000);
    B.box(0, MASZTY.h + 8, 0, 2.4, 1.6, 2.4);
  }
  B.frame().nodec();
  // OZNACZENIA NA POKŁADZIE: ciągi piesze (żółte linie), pole numeru
  B.paint(ZOLC, RODZ.farba, plyty(180, 180)).ao(1);
  const line = (x0, z0, x1, z1) => B.flat([[x0, z0], [x0, z1], [x1, z1], [x1, z0]], TOP + 0.4, true);
  line(-1140, 380, -436, 386); line(-1140, 884, -436, 890); line(-1140, 380, -1134, 890);
  line(-1090, -150, -470, -145); line(-1090, 60, -470, 65); line(-1090, -150, -1085, -40); line(-1090, -20, -1085, 65);
  // NAPISY NA POKŁADZIE (czytane z kamery gry: w prawo = +x, góra napisu = −z)
  B.paint(POKLAD, RODZ.farba, plyty(180, 180));
  const txt = (x0, z0, w, h, id, ink, variant) => B.decal([x0, TOP + 0.6, z0 + h], [x0 + w, TOP + 0.6, z0 + h], [x0 + w, TOP + 0.6, z0], [x0, TOP + 0.6, z0], id, ink, variant);
  txt(-1090, 420, 210, 105, 'piec', TUSZ.bialy, WARIANT.staly);
  txt(-1094, 546, 150, 300, 'd0', TUSZ.bialy, WARIANT.staly);
  txt(-944, 546, 150, 300, 'd0', TUSZ.bialy, WARIANT.cyfra);
  txt(-770, 766, 320, 80, 'metal0', TUSZ.bialy, WARIANT.metal);
  txt(-860, 432, 400, 50, 'sektor', TUSZ.zolty, WARIANT.staly);
  txt(-1040, -4, 200, 50, 'wsad', TUSZ.bialy, WARIANT.staly);
  txt(-830, -4, 56, 50, 'strzalka', TUSZ.bialy, WARIANT.staly);
  txt(-770, -4, 56, 50, 'strzalka', TUSZ.bialy, WARIANT.staly);
  txt(-1010, -252, 360, 45, 'cewki', TUSZ.zolty, WARIANT.staly);
  txt(-1076, -128, 200, 50, 'chlodz', TUSZ.bialy, WARIANT.staly);
  txt(-756, 676, 240, 60, 'nosnosc', TUSZ.bialy, WARIANT.staly);
  // ukośne pasy w czerwieni strefy przy numerze (znak strefy huty)
  B.paint(CZERWIEN, RODZ.farba, plyty(180, 180));
  for (let k = 0; k < 3; k++) {
    const x = -760 + k * 62;
    B.flat([[x, 660], [x + 38, 660], [x + 98, 520], [x + 60, 520]].reverse(), TOP + 0.5, true);
  }
  B.nodec();
}

// ---------------------------------------------------------------------------

/**
 * Cała bryła zewnętrzna kotła. `opts.bayInlet` — otwór taśmy rudy w czole skrzyni zatoki (kompleks huty).
 * Zwraca rejestrator (liczba wierzchołków `n`, pudła cienia `shadowBoxes`).
 */
export function buildVesselExterior(opts = {}) {
  const B = new Rej(opts.cap || 420000);
  buildShell(B);
  buildCrownTop(B);
  buildButtresses(B);
  buildShellFittings(B);
  buildSupport(B, opts);
  buildBayBox(B, opts);
  buildPlatform(B);
  B.frame().nodec();
  if (B.over) throw new Error(`kocioł: za mała pojemność siatki (brakuje ${B.over} wierzchołków)`);
  return B;
}
