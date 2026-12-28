// City builder — OSIEDLA, GEOMETRIA: linie równoległe do ulicy (stała głębokość strefy), miejsce wzdłuż linii, kolizje. Czysty JS, bez
// three, DOM i Math.random. Z tego korzystają: szkielet dróg i układ budynków (`osiedleUklad.js`), sieć dróg (`drogiOsiedli.js`), grunt.
//
// GŁĘBOKOŚĆ punktu strefy to odległość od krawędzi chodnika najbliższej ulicy strefy. Strefa niesie ulice w polu `front` (pasy wokół osi,
// poszerzone o `ZAPAS`), więc głębokość liczy się wprost z osi i jest dokładna także na łukach i w narożach.
import { naWielokaty, suma } from '../cityPlan/ksztalty.js';
import { wygnijDoSwiata, lancuchRzutu, KAPPA_ZERO } from '../cityPlan/giecieBudynkow.js';

/** O tyle metrów pasy frontu strefy są szersze niż droga (`STREFY_LICZ.frontZapas` w `strefyBudowy.js`). */
const ZAPAS = 15;
/** Głębokość, na której zaczyna się droga główna osiedla [m]: za pierwszym rzędem komórek, a w przemyśle za działkami przy ulicy. */
export const BRZEG = Object.freeze({ osiedle: 26, przemysl: 54.9 });
const sq = Math.sqrt;

/** Hasz 0…1 (bez Math.random). */
export function h01(a, b = 0, c = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h ^ (b | 0), 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h ^ (c | 0), 0x27d4eb2f);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
export const r2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------------------------------------ łamana

/** Łamana z długością: `punkt(s)`, `kier(s)` (kierunek jednostkowy), `rzut(x, y)` (najbliższe miejsce), `wytnij(s0, s1)`. */
export class Linia {
  constructor(P, zamknieta = false) {
    this.P = P; this.zamknieta = zamknieta;
    this.cum = new Float64Array(P.length);
    for (let i = 1; i < P.length; i++) this.cum[i] = this.cum[i - 1] + sq((P[i][0] - P[i - 1][0]) ** 2 + (P[i][1] - P[i - 1][1]) ** 2);
    this.L = this.cum[P.length - 1];
  }
  odcinek(s) { const c = this.cum; let a = 1, b = c.length - 1; while (a < b) { const m = (a + b) >> 1; if (c[m] < s) a = m + 1; else b = m; } return a; }
  norm(s) { return this.zamknieta ? ((s % this.L) + this.L) % this.L : s; }
  punkt(s) {
    s = this.norm(s);
    const { P, cum } = this, i = s <= 0 ? 1 : s >= this.L ? P.length - 1 : this.odcinek(s), l = cum[i] - cum[i - 1], t = l > 0 ? (s - cum[i - 1]) / l : 0;
    return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t];
  }
  kier(s) {
    s = this.norm(s);
    const { P, cum } = this, i = s <= 0 ? 1 : s >= this.L ? P.length - 1 : this.odcinek(s), l = cum[i] - cum[i - 1] || 1;
    return [(P[i][0] - P[i - 1][0]) / l, (P[i][1] - P[i - 1][1]) / l];
  }
  /** Punkt w bok od linii: `d` m w lewo (w głąb strefy). */
  obok(s, d) { const p = this.punkt(s), k = this.kier(s); return [p[0] - k[1] * d, p[1] + k[0] * d]; }
  rzut(x, y) {
    const { P, cum } = this;
    let naj = Infinity, s = 0;
    for (let i = 1; i < P.length; i++) {
      const ax = P[i - 1][0], ay = P[i - 1][1], dx = P[i][0] - ax, dy = P[i][1] - ay, L2 = dx * dx + dy * dy || 1e-12, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
      const ex = ax + dx * t - x, ey = ay + dy * t - y, d = ex * ex + ey * ey;
      if (d < naj) { naj = d; s = cum[i - 1] + t * (cum[i] - cum[i - 1]); }
    }
    return { s, d: sq(naj) };
  }
  wytnij(s0, s1) {
    const out = [this.punkt(s0)], n = this.P.length, dodaj = (a, b, o) => { for (let i = 0; i < n; i++) { const c = this.cum[i] + o; if (c > a + 0.01 && c < b - 0.01 && !(this.zamknieta && i === n - 1)) out.push(this.P[i]); } };
    dodaj(s0, s1, 0);
    if (this.zamknieta && s1 > this.L) dodaj(s0, s1, this.L);
    out.push(this.punkt(s1));
    return out;
  }
  odwrocona() { return new Linia(this.P.slice().reverse(), this.zamknieta); }
  /** Skręt linii na odcinku [s0, s1] (suma kątów ze znakiem, w lewo dodatni) podzielony przez długość. */
  krzywizna(s0, s1) {
    const a = this.kier(s0 + 1e-3), b = this.kier(s1 - 1e-3);
    return Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) / Math.max(1, s1 - s0);
  }
}

/**
 * Łamana bez zbędnych punktów: odchyłka do `tol` m, punkty nie bliżej niż `min` m, końce zostają. Odsunięty łuk o małym promieniu ma ich
 * kilkadziesiąt w jednym miejscu, a kierunek między nimi jest szumem.
 */
export function oczyszczona(P, tol = 0.03, min = 0.4) {
  const n = P.length, zost = new Uint8Array(n), stos = [0, n - 1];
  if (n < 3) return P;
  zost[0] = zost[n - 1] = 1;
  while (stos.length) {
    const b = stos.pop(), a = stos.pop(), [ax, ay] = P[a], dx = P[b][0] - ax, dy = P[b][1] - ay, L2 = dx * dx + dy * dy;
    let naj = tol * tol, i = -1;
    for (let k = a + 1; k < b; k++) { const px = P[k][0] - ax, py = P[k][1] - ay, t = L2 > 1e-9 ? Math.max(0, Math.min(1, (px * dx + py * dy) / L2)) : 0, d = (px - dx * t) ** 2 + (py - dy * t) ** 2; if (d > naj) { naj = d; i = k; } }
    if (i > 0) { zost[i] = 1; stos.push(a, i, i, b); }
  }
  const out = [P[0]], K = P[n - 1];
  for (let i = 1; i < n - 1; i++) { if (!zost[i]) continue; const o = out[out.length - 1]; if ((P[i][0] - o[0]) ** 2 + (P[i][1] - o[1]) ** 2 > min * min && (P[i][0] - K[0]) ** 2 + (P[i][1] - K[1]) ** 2 > min * min) out.push(P[i]); }
  out.push(K);
  return out;
}

/** Zaokrągla załamania łamanej łukiem o promieniu do `r` (najwyżej 45% sąsiednich odcinków). */
export function zaokraglona(L, r) {
  const Q = L.zamknieta ? L.P.slice(0, -1) : L.P, n = Q.length, out = [];
  if (n < 3) return L;
  for (let i = 0; i < n; i++) {
    if (!L.zamknieta && (i === 0 || i === n - 1)) { out.push(Q[i]); continue; }
    const A = Q[(i + n - 1) % n], B = Q[i], C = Q[(i + 1) % n], la = sq((B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2), lb = sq((C[0] - B[0]) ** 2 + (C[1] - B[1]) ** 2);
    const ux = (B[0] - A[0]) / la, uy = (B[1] - A[1]) / la, vx = (C[0] - B[0]) / lb, vy = (C[1] - B[1]) / lb, th = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    if (Math.abs(th) < 0.14) { out.push(B); continue; }
    const tg = Math.tan(Math.abs(th) / 2), t = Math.min(r * tg, 0.45 * la, 0.45 * lb), R = t / tg, zn = Math.sign(th), sx = B[0] - ux * t - uy * R * zn, sy = B[1] - uy * t + ux * R * zn;
    const a0 = Math.atan2(B[1] - uy * t - sy, B[0] - ux * t - sx), k = Math.max(2, Math.ceil(Math.abs(th) / 0.2));
    for (let j = 0; j <= k; j++) out.push([sx + R * Math.cos(a0 + (th * j) / k), sy + R * Math.sin(a0 + (th * j) / k)]);
  }
  if (L.zamknieta) out.push(out[0]);
  return new Linia(out, L.zamknieta);
}

// ------------------------------------------------------------------------------------------------ czworokąty

export function prostokat4(x, y, obrot, dl, gl) {
  const c = Math.cos(obrot), s = Math.sin(obrot), hx = dl / 2, hy = gl / 2;
  return [[x - c * hx + s * hy, y - s * hx - c * hy], [x + c * hx + s * hy, y + s * hx - c * hy], [x + c * hx - s * hy, y + s * hx + c * hy], [x - c * hx - s * hy, y - s * hx + c * hy]];
}
/** Prostokąt korytarza wzdłuż promienia: od głębokości `t0` do `t1`, gdy punkt `p` leży na głębokości `d`; `n` — kierunek w głąb. */
export function korytarz(p, n, d, t0, t1, pol) {
  const a = t0 - d, b = t1 - d, kx = n[1], ky = -n[0];
  return [[p[0] + n[0] * a + kx * pol, p[1] + n[1] * a + ky * pol], [p[0] + n[0] * b + kx * pol, p[1] + n[1] * b + ky * pol], [p[0] + n[0] * b - kx * pol, p[1] + n[1] * b - ky * pol], [p[0] + n[0] * a - kx * pol, p[1] + n[1] * a - ky * pol]];
}
/** Czy punkt leży w którymś z kół [x, y, r] (`lista` może nie być). */
export const blisko = (lista, x, y) => !!lista && lista.some((q) => (q[0] - x) ** 2 + (q[1] - y) ** 2 < q[2] * q[2]);
/** Rzut budynku (rekord zabudowy) jako czworokąty wypukłe. */
export const rzutBudynku = (b, krok = 8) => (b.luk ? lancuchRzutu({ ...b, ...b.luk, gl: b.gl }, krok) : [prostokat4(b.x, b.y, b.obrot, b.dl, b.gl)]);

/** Punkt na ścianie budynku: strona 0 — front, 1 — tył, 2 i 3 — boki; `u` −1…1 wzdłuż ściany. Zwraca [x, y, nx, ny] (normalna na zewnątrz). */
export function naScianie(b, strona, u) {
  const L = b.luk, xMin = L ? L.xMin : -b.dl / 2, xMax = L ? L.xMax : b.dl / 2, y0 = L ? L.yF : -b.gl / 2, y1 = y0 + b.gl, g = { x: b.x, y: b.y, obrot: b.obrot, kappa: L ? L.kappa || 0 : 0, yF: y0 };
  const x = strona < 2 ? ((xMin + xMax) + u * (xMax - xMin)) / 2 : strona === 2 ? xMin : xMax, y = strona === 0 ? y0 : strona === 1 ? y1 : ((y0 + y1) + u * (y1 - y0)) / 2, p = wygnijDoSwiata(x, y, g);
  const a = b.obrot + g.kappa * x + (strona === 0 ? -Math.PI / 2 : strona === 1 ? Math.PI / 2 : strona === 2 ? Math.PI : 0);
  return [p[0], p[1], Math.cos(a), Math.sin(a)];
}
/**
 * PRÓG budynku: punkt przed środkiem frontu [x, y], na którego wysokości stoi podłoga. Front jest zwrócony do ulicy albo drogi osiedla, więc na
 * zboczu wejście wypada równo z chodnikiem, bez schodów i pochylni; różnicę z tyłu domu przejmuje cokół albo stok.
 */
export function punktProgu(b) { const p = naScianie(b, 0, 0); return [p[0] + p[2] * 0.6, p[1] + p[3] * 0.6]; }

export const ramka4 = (q) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of q) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
};
/** Dwa wielokąty wypukłe są rozdzielone odstępem ≥ `zapas`. */
export function rozdzielone(A, B, zapas) {
  for (const W of [A, B]) for (let i = 0, j = W.length - 1; i < W.length; j = i++) {
    const ex = W[i][0] - W[j][0], ey = W[i][1] - W[j][1], l = sq(ex * ex + ey * ey);
    if (l < 1e-9) continue;
    const ax = -ey / l, ay = ex / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of A) { const v = x * ax + y * ay; if (v < a0) a0 = v; if (v > a1) a1 = v; }
    for (const [x, y] of B) { const v = x * ax + y * ay; if (v < b0) b0 = v; if (v > b1) b1 = v; }
    if (a0 - b1 >= zapas || b0 - a1 >= zapas) return true;
  }
  return false;
}

/** Zajęte miejsce: czworokąty w kratce. Każdy wpis ma `kto` (np. droga albo budynek), zapytanie może część pominąć. */
export class Zajete {
  constructor(kom = 48) { this.kom = kom; this.m = new Map(); this.nr = 0; }
  dodaj(q, kto = null) {
    const r = ramka4(q), K = this.kom, w = { q, r, kto, nr: 0 };
    for (let a = Math.floor(r[0] / K); a <= Math.floor(r[2] / K); a++) for (let b = Math.floor(r[1] / K); b <= Math.floor(r[3] / K); b++) {
      const k = (a + 32768) * 65536 + b + 32768, l = this.m.get(k);
      if (l) l.push(w); else this.m.set(k, [w]);
    }
    return w;
  }
  /** Pierwszy wpis bliżej niż `zapas` od czworokąta `q` albo null; `pomin(kto)` — wpisy bez znaczenia. */
  trafia(q, zapas = 0, pomin = null) {
    const r = ramka4(q), K = this.kom, nr = ++this.nr;
    for (let a = Math.floor((r[0] - zapas) / K); a <= Math.floor((r[2] + zapas) / K); a++) for (let b = Math.floor((r[1] - zapas) / K); b <= Math.floor((r[3] + zapas) / K); b++) {
      const l = this.m.get((a + 32768) * 65536 + b + 32768);
      if (l) for (const w of l) {
        if (w.nr === nr) continue;
        w.nr = nr;
        if (w.r[0] > r[2] + zapas || w.r[2] < r[0] - zapas || w.r[1] > r[3] + zapas || w.r[3] < r[1] - zapas || (pomin && pomin(w.kto))) continue;
        if (!rozdzielone(q, w.q, zapas)) return w;
      }
    }
    return null;
  }
}

// ------------------------------------------------------------------------------------------------ strefa

const pasyFrontu = (f) => (f.t === 'suma' ? f.a.flatMap(pasyFrontu) : [f]);

/**
 * Geometria strefy { ksztalt, front, typ, odsun? }: obrys, głębokość, linie stałej głębokości.
 *
 * STREFA ZA INNĄ STREFĄ (mieszkania za rzędem sklepów): tam, gdzie przy ulicy stoi coś innego, głębokość liczy się tak, żeby droga główna szła
 * tuż za tylną krawędzią tamtej strefy. Oś ulicy dzieli się wtedy na odcinki, każdy z własnym `h`; `ulica` mówi, na jakiej głębokości leży
 * prawdziwy chodnik. `odsun` (z `odsunFrontu`) — o ile metrów pas frontu jest szerszy, bo strefa nigdzie po tej stronie nie dochodzi do ulicy.
 */
export class Teren {
  constructor(strefa) {
    this.strefa = strefa;
    this.pier = naWielokaty(strefa.ksztalt, { tol: 0.05 }).map((r) => r.p);
    const K = [];
    for (const p of this.pier) for (let i = 0, j = p.length - 1; i < p.length; j = i++) K.push(p[j][0], p[j][1], p[i][0], p[i][1]);
    this.kraw = Float64Array.from(K);
    this.ramka = ramka4(this.pier.flat());
    this.kratka();
    const pasy = pasyFrontu(strefa.front).filter((q) => q.t === 'pas' && q.p.length > 1).map((q, i) => ({ t: 'pas', p: q.p, pol: q.pol - (strefa.odsun?.[i] || 0) })), przem = strefa.typ === 'przemyslowa';
    /** Pasy przy samych ulicach (tam stoi pierwszy rząd). */
    this.front = !strefa.odsun ? strefa.front : pasy.length === 1 ? pasy[0] : suma(...pasy);
    this.ulice = pasy.map((q) => ({ p: q.p, h: q.pol - ZAPAS, L: new Linia(q.p) }));
    const kaw = pasy.map((q) => this.poczatki(new Linia(q.p), q.pol - ZAPAS));
    // rzędy komórek bywają rozciągnięte do 29 m: droga główna całego osiedla cofa się wtedy za najgłębszą krawędź pierwszego rzędu
    this.przesun = przem ? 0 : Math.max(0, ...kaw.flat().map((k) => (k.od > BRZEG.osiedle + 0.1 && k.od < 29.8 ? k.od - BRZEG.osiedle : 0)));
    const bz = przem ? BRZEG.przemysl : BRZEG.osiedle + this.przesun;
    this.osie = pasy.flatMap((q, i) => odcinkiOsi(new Linia(q.p), q.pol - ZAPAS, kaw[i].map((k) => ({ a: k.a, b: k.b, wiecej: k.od < 2 || (!przem && k.od < 29.8) ? 0 : k.od - bz }))));
  }
  /** Od jakiej głębokości strefa zaczyna się wzdłuż osi ulicy `L` o połowie szerokości `h`: [{ a, b, od }] (0 — dochodzi do ulicy albo jej tu nie ma). */
  poczatki(L, h) {
    const n = Math.max(1, Math.ceil(L.L / 4)), out = [];
    for (let i = 0; i < n; i++) {
      const s = (L.L * (i + 0.5)) / n, p = L.punkt(s), k = L.kier(s), w = (zn, x) => this.w(p[0] - k[1] * zn * (h + x), p[1] + k[0] * zn * (h + x));
      let od = 0;
      if (!w(1, 0.8) && !w(-1, 0.8)) for (let x = 4; x < 150 && !od; x += 4) for (const zn of [1, -1]) if (!od && w(zn, x)) { let a = x - 4, b = x; for (let q = 0; q < 6; q++) { const m = (a + b) / 2; if (w(zn, m)) b = m; else a = m; } od = b; }
      if (od < 2) od = 0;
      const o = out[out.length - 1];
      if (o && Math.abs(o.od - od) < 3 && (o.od > 0) === (od > 0)) { o.b = (L.L * (i + 1)) / n; o.od = Math.max(o.od, od); } else out.push({ a: (L.L * i) / n, b: (L.L * (i + 1)) / n, od });
    }
    return out;
  }
  /** Kratka obrysu: w komórce bez krawędzi od razu wiadomo, czy to środek strefy; w pozostałych lista krawędzi. */
  kratka() {
    const B = this.bok = 20, r = this.ramka, K = this.kraw, nx = this.nx = Math.floor((r[2] - r[0]) / B) + 1, ny = this.ny = Math.floor((r[3] - r[1]) / B) + 1;
    this.kom = new Array(nx * ny).fill(null);
    for (let i = 0; i < K.length; i += 4) {
      // komórki pod odcinkiem: kolumnami, w każdej tylko wysokości, przez które przechodzi
      const ax = K[i] - r[0], ay = K[i + 1] - r[1], dx = K[i + 2] - K[i], dy = K[i + 3] - K[i + 1], x0 = Math.min(ax, ax + dx) - 0.1, x1 = Math.max(ax, ax + dx) + 0.1;
      for (let cx = Math.max(0, Math.floor(x0 / B)); cx <= Math.min(nx - 1, Math.floor(x1 / B)); cx++) {
        let t0 = 0, t1 = 1;
        if (Math.abs(dx) > 1e-9) { const a = (cx * B - 0.1 - ax) / dx, b = ((cx + 1) * B + 0.1 - ax) / dx; t0 = Math.max(0, Math.min(a, b)); t1 = Math.min(1, Math.max(a, b)); }
        const y0 = Math.min(ay + dy * t0, ay + dy * t1) - 0.1, y1 = Math.max(ay + dy * t0, ay + dy * t1) + 0.1;
        for (let cy = Math.max(0, Math.floor(y0 / B)); cy <= Math.min(ny - 1, Math.floor(y1 / B)); cy++) { const k = cy * nx + cx; if (this.kom[k]) this.kom[k].push(i); else this.kom[k] = [i]; }
      }
    }
    for (let cy = 0; cy < ny; cy++) for (let cx = 0; cx < nx; cx++) if (!this.kom[cy * nx + cx]) this.kom[cy * nx + cx] = this.wDokladnie(r[0] + (cx + 0.5) * B, r[1] + (cy + 0.5) * B);
  }
  wDokladnie(x, y) {
    const K = this.kraw;
    let w = false;
    for (let i = 0; i < K.length; i += 4) { const ay = K[i + 1], by = K[i + 3]; if ((ay > y) !== (by > y) && x < ((K[i + 2] - K[i]) * (y - ay)) / (by - ay) + K[i]) w = !w; }
    return w;
  }
  /** Punkt w strefie. */
  w(x, y) {
    const r = this.ramka;
    if (x < r[0] || x > r[2] || y < r[1] || y > r[3]) return false;
    const k = this.kom[Math.floor((y - r[1]) / this.bok) * this.nx + Math.floor((x - r[0]) / this.bok)];
    return typeof k === 'boolean' ? k : this.wDokladnie(x, y);
  }
  /** Czworokąt wypukły w całości w strefie (z tolerancją 2 cm: styk z krawędzią to jeszcze środek). */
  zawiera(q) {
    const K = this.kraw, r = ramka4(q), R = this.ramka, B = this.bok, n = q.length;
    if (r[0] < R[0] - 0.03 || r[2] > R[2] + 0.03 || r[1] < R[1] - 0.03 || r[3] > R[3] + 0.03) return false;
    const cx0 = Math.max(0, Math.floor((r[0] - R[0]) / B)), cx1 = Math.min(this.nx - 1, Math.floor((r[2] - R[0]) / B)), cy0 = Math.max(0, Math.floor((r[1] - R[1]) / B)), cy1 = Math.min(this.ny - 1, Math.floor((r[3] - R[1]) / B));
    let pelne = true;
    for (let cy = cy0; cy <= cy1 && pelne; cy++) for (let cx = cx0; cx <= cx1; cx++) if (this.kom[cy * this.nx + cx] !== true) { pelne = false; break; }
    if (pelne) return true;
    let sx = 0, sy = 0;
    for (const p of q) { sx += p[0] / n; sy += p[1] / n; }
    for (const p of q) { const dx = sx - p[0], dy = sy - p[1], l = sq(dx * dx + dy * dy) || 1; if (!this.w(p[0] + (dx / l) * 0.03, p[1] + (dy / l) * 0.03)) return false; }
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const kr = this.kom[cy * this.nx + cx];
      if (typeof kr === 'boolean') continue;
      for (const i of kr) {
        const ax = K[i], ay = K[i + 1], bx = K[i + 2], by = K[i + 3];
        if (Math.max(ax, bx) < r[0] || Math.min(ax, bx) > r[2] || Math.max(ay, by) < r[1] || Math.min(ay, by) > r[3]) continue;
        // odcinek obrysu obcięty bokami czworokąta (przesuniętymi o 2 cm do środka); zostaje coś — krawędź wchodzi w czworokąt
        let t0 = 0, t1 = 1;
        for (let k = 0, m = n - 1; k < n && t0 < t1; m = k++) {
          const ex = q[k][0] - q[m][0], ey = q[k][1] - q[m][1], l = sq(ex * ex + ey * ey) || 1, zn = (ex * (sy - q[m][1]) - ey * (sx - q[m][0])) >= 0 ? 1 : -1, nx = (-ey / l) * zn, ny = (ex / l) * zn;
          const fa = (ax - q[m][0]) * nx + (ay - q[m][1]) * ny - 0.02, fb = (bx - q[m][0]) * nx + (by - q[m][1]) * ny - 0.02;
          if (fa <= 0 && fb <= 0) { t0 = 1; t1 = 0; } else if (fa < 0) t0 = Math.max(t0, fa / (fa - fb)); else if (fb < 0) t1 = Math.min(t1, fa / (fa - fb));
        }
        if (t1 - t0 > 1e-6) return false;
      }
    }
    return true;
  }
  /** Głębokość punktu [m] od krawędzi chodnika najbliższej ulicy strefy (za inną strefą — od miejsca, od którego liczy się tam układ). */
  gleb(x, y) { return odOsi(this.osie, x, y, false); }
  /** Prawdziwa odległość od krawędzi chodnika najbliższej ulicy strefy. */
  odChodnika(x, y) { return odOsi(this.ulice, x, y, false); }
  /** Czy ulica najbliższa punktowi jest w tym miejscu prawie prosta (promień od 120 m na odcinku 36 m). */
  prostaUlica(x, y) { const L = odOsi(this.ulice, x, y, true).L, s = L.rzut(x, y).s; return Math.abs(L.krzywizna(Math.max(0, s - 18), Math.min(L.L, s + 18))) < 1 / 120; }
  /** Odcinek osi ulicy, od którego liczy się głębokość punktu. */
  strona(x, y) { return odOsi(this.osie, x, y, true); }
  /**
   * LINIE STAŁEJ GŁĘBOKOŚCI `d`: łamane równoległe do ulic, w głąb strefy po lewej. `pol` = [w stronę ulicy, w głąb] — pas wokół linii,
   * który cały ma leżeć w strefie. Kawałki krótsze niż `min` odpadają.
   */
  linie(d, pol = [0, 0], min = 6) {
    const kawalki = [];
    for (const o of this.osie) for (const zn of [1, -1]) {
      const r = o.h + d, P = surowa(o.p, r * zn, o.konA, o.konB), wz = (x, y, nx, ny) => {
        if (!this.w(x, y) || this.gleb(x, y) < d - 0.02) return false;
        return (!pol[0] || this.w(x - nx * pol[0], y - ny * pol[0])) && (!pol[1] || this.w(x + nx * pol[1], y + ny * pol[1]));
      };
      // ważne części każdego odcinka: próbki co ~3 m, granice przez połowienie
      let biez = null;
      const zamknij = () => { if (biez && biez.length > 1) kawalki.push(zn > 0 ? biez : biez.reverse()); biez = null; };
      const dopisz = (q) => { const e = biez && biez[biez.length - 1]; if (!e) biez = [q]; else if ((e[0] - q[0]) ** 2 + (e[1] - q[1]) ** 2 > 0.0004) biez.push(q); };
      for (let i = 1; i < P.length; i++) {
        const A = P[i - 1], B = P[i], dx = B[0] - A[0], dy = B[1] - A[1], l = sq(dx * dx + dy * dy);
        if (l < 1e-6) continue;
        const nx = (-dy / l) * zn, ny = (dx / l) * zn, ok = (t) => wz(A[0] + dx * t, A[1] + dy * t, nx, ny), n = Math.max(1, Math.ceil(l / 3));
        const granica = (a, b, va) => { for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (ok(m) === va) a = m; else b = m; } return va ? a : b; };
        const e = Math.min(0.02, 0.2) / Math.max(l, 0.1);
        let pt = Math.min(e, 0.5), pv = ok(pt);
        if (pv) { const q = [A[0], A[1]]; if (biez && (biez[biez.length - 1][0] - q[0]) ** 2 + (biez[biez.length - 1][1] - q[1]) ** 2 > 0.04) zamknij(); dopisz(q); } else zamknij();
        for (let k = 1; k <= n; k++) {
          const t = k === n ? Math.max(1 - e, 0.5) : k / n, v = ok(t);
          if (v !== pv) { const g = granica(pt, t, pv), q = [A[0] + dx * g, A[1] + dy * g]; if (pv) { dopisz(q); zamknij(); } else { zamknij(); dopisz(q); } }
          pt = t; pv = v;
        }
        if (pv) dopisz([B[0], B[1]]);
      }
      zamknij();
    }
    return sklej(kawalki).filter((l) => l.L >= min);
  }
}

/** Najbliższa z osi [{ p, h }] licząc od jej brzegu: odległość od brzegu albo sama oś (`ktora`). */
function odOsi(osie, x, y, ktora) {
  let naj = Infinity, os = null;
  for (const o of osie) {
    let d2 = Infinity;
    for (let i = 1; i < o.p.length; i++) {
      const ax = o.p[i - 1][0], ay = o.p[i - 1][1], dx = o.p[i][0] - ax, dy = o.p[i][1] - ay, L2 = dx * dx + dy * dy || 1e-12, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), ex = ax + dx * t - x, ey = ay + dy * t - y, d = ex * ex + ey * ey;
      if (d < d2) d2 = d;
    }
    const g = sq(d2) - o.h;
    if (g < naj) { naj = g; os = o; }
  }
  return ktora ? os : naj;
}

/** Oś ulicy pocięta tam, gdzie zmienia się `wiecej` (dodatek do połowy szerokości); kawałki krótsze niż 45 m dołączają do sąsiada. */
function odcinkiOsi(L, h, K) {
  const R = [];
  for (const k of K) { const o = R[R.length - 1]; if (o && Math.abs(o.wiecej - k.wiecej) < 3) { o.b = k.b; if (Math.abs(k.wiecej) > Math.abs(o.wiecej)) o.wiecej = k.wiecej; } else R.push({ ...k }); }
  while (R.length > 1) {
    let i = 0;
    R.forEach((r, k) => { if (r.b - r.a < R[i].b - R[i].a) i = k; });
    if (R[i].b - R[i].a >= 45) break;
    const w = i === 0 ? 1 : i === R.length - 1 ? i - 1 : R[i + 1].b - R[i + 1].a > R[i - 1].b - R[i - 1].a ? i + 1 : i - 1;
    R[w].a = Math.min(R[w].a, R[i].a); R[w].b = Math.max(R[w].b, R[i].b);
    R.splice(i, 1);
    for (let k = 1; k < R.length; k++) if (Math.abs(R[k].wiecej - R[k - 1].wiecej) < 3) { R[k - 1].b = R[k].b; R.splice(k--, 1); }
  }
  return R.map((r, i) => ({ p: R.length === 1 ? L.P : L.wytnij(r.a, r.b), h: h + r.wiecej, ulica: -r.wiecej, konA: i > 0, konB: i < R.length - 1 }));
}

/**
 * Łamana odsunięta o `r` (w lewo dodatnio): odcinki równoległe, po zewnętrznej stronie załamań łuk; nakładki odcina wołający. `konA`, `konB` —
 * ćwierć koła na początku i końcu (oś przecięta w środku ulicy: linia obchodzi koniec szerszego kawałka).
 */
function surowa(p, r, konA = false, konB = false) {
  const out = [], n = p.length, cwierc = (q, k, od) => { const m = Math.max(4, Math.ceil(Math.PI / 2 / Math.min(0.09, sq(0.1 / Math.abs(r))))); for (let j = od ? 0 : 1; j < m + (od ? 0 : 1); j++) { const a = k + Math.PI / 2 + (od ? 1 : -1) * Math.sign(r) * (Math.PI / 2) * (od ? 1 - j / m : j / m); out.push([q[0] + r * Math.cos(a), q[1] + r * Math.sin(a)]); } };
  let pk = null;
  if (konA) cwierc(p[0], Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]), true);
  for (let i = 1; i < n; i++) {
    const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], l = sq(dx * dx + dy * dy);
    if (l < 1e-6) continue;
    const kat = Math.atan2(dy, dx), nx = -dy / l, ny = dx / l;
    if (pk !== null) {
      let th = kat - pk; while (th > Math.PI) th -= 2 * Math.PI; while (th < -Math.PI) th += 2 * Math.PI;
      if (th * r < 0) {
        const k = Math.max(1, Math.ceil(Math.abs(th) / Math.min(0.09, sq(0.1 / Math.abs(r)))));   // cięciwa do 1 cm od łuku
        for (let j = 1; j < k; j++) { const a = pk + (th * j) / k + Math.PI / 2; out.push([p[i - 1][0] + r * Math.cos(a), p[i - 1][1] + r * Math.sin(a)]); }
      } else if (Math.abs(th) < 0.5) {
        // wewnętrzna strona łagodnego zakrętu: od razu punkt przecięcia, inaczej linia cofa się o kilkadziesiąt cm w każdym załamaniu
        const a = pk + th / 2 + Math.PI / 2, R = r / Math.cos(th / 2);
        out[out.length - 1] = [p[i - 1][0] + R * Math.cos(a), p[i - 1][1] + R * Math.sin(a)];
        out.push([p[i][0] + nx * r, p[i][1] + ny * r]);
        pk = kat;
        continue;
      }
    }
    out.push([p[i - 1][0] + nx * r, p[i - 1][1] + ny * r], [p[i][0] + nx * r, p[i][1] + ny * r]);
    pk = kat;
  }
  if (konB) cwierc(p[n - 1], Math.atan2(p[n - 1][1] - p[n - 2][1], p[n - 1][0] - p[n - 2][0]), false);
  return out;
}

/** Skleja kawałki stykające się końcami (naroże dwóch ulic, załamanie drogi) w linie; zamknięte zostają pierścieniami. */
function sklej(kawalki) {
  const K = kawalki.slice(), out = [], blisko = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 < 0.25;
  while (K.length) {
    let P = K.shift();
    for (let zm = true; zm;) {
      zm = false;
      for (let i = 0; i < K.length; i++) {
        const Q = K[i];
        if (blisko(P[P.length - 1], Q[0])) P = P.concat(Q.slice(1)); else if (blisko(Q[Q.length - 1], P[0])) P = Q.concat(P.slice(1)); else continue;
        K.splice(i, 1); zm = true; break;
      }
    }
    const zam = P.length > 3 && blisko(P[0], P[P.length - 1]);
    if (zam) P = P.slice(0, -1).concat([P[0]]);
    out.push(new Linia(bezProstych(P), zam));
  }
  return out.sort((a, b) => b.L - a.L || a.P[0][0] - b.P[0][0] || a.P[0][1] - b.P[0][1]);
}
/** Bez punktów leżących na prostej między sąsiadami. */
function bezProstych(P) {
  const out = [P[0]];
  for (let i = 1; i < P.length - 1; i++) {
    const A = out[out.length - 1], B = P[i], C = P[i + 1], ax = B[0] - A[0], ay = B[1] - A[1], bx = C[0] - B[0], by = C[1] - B[1], la = sq(ax * ax + ay * ay), lb = sq(bx * bx + by * by);
    if (la < 0.02) continue;
    if (Math.abs(ax * by - ay * bx) > 0.003 * la * lb || ax * bx + ay * by < 0) out.push(B);
  }
  out.push(P[P.length - 1]);
  return out;
}

/** Dzieli linię w narożach (skręt ostrzejszy niż `kat` w jednym punkcie): [[s0, s1], …] od najdłuższego. Pierścień bez naroży — jeden bieg. */
export function biegiLinii(L, kat = 0.38) {
  const ciecia = [], n = L.P.length;
  for (let i = 0; i < n - 1; i++) {
    if (i === 0 && !L.zamknieta) continue;
    const A = L.P[i === 0 ? n - 2 : i - 1], B = L.P[i], C = L.P[i + 1], ux = B[0] - A[0], uy = B[1] - A[1], vx = C[0] - B[0], vy = C[1] - B[1];
    if (Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) > kat) ciecia.push(L.cum[i]);
  }
  const out = [];
  if (L.zamknieta) { if (!ciecia.length) out.push([0, L.L]); else ciecia.forEach((s, i) => out.push([s, i + 1 < ciecia.length ? ciecia[i + 1] : ciecia[0] + L.L])); } else [0, ...ciecia, L.L].forEach((s, i, T) => { if (i) out.push([T[i - 1], s]); });
  return out.filter(([a, b]) => b - a > 1).sort((p, q) => q[1] - q[0] - (p[1] - p[0]) || p[0] - q[0]);
}

// ------------------------------------------------------------------------------------------------ budynki wzdłuż linii

/** Czworokąt przy linii: od `s0` do `s1`, w głąb od `g0` do `g1`. */
export const przyLinii = (L, s0, s1, g0, g1) => [L.obok(s0 + 1e-6, g0), L.obok(s1 - 1e-6, g0), L.obok(s1 - 1e-6, g1), L.obok(s0 + 1e-6, g1)];

/**
 * Prostokątny budynek `e` { dl, gl } frontem na linii od miejsca `s`: stoi na cięciwie, na łuku cofnięty o jego wybrzuszenie. Zwraca
 * { x, y, obrot, q } albo null (cięciwa za krótka). `off` — odsunięcie frontu od linii.
 */
export function naCieciwie(L, s, e, off = 0) {
  const A = L.punkt(s), B = L.punkt(s + e.dl), cx = B[0] - A[0], cy = B[1] - A[1], Lc = sq(cx * cx + cy * cy);
  if (Lc < 0.92 * e.dl) return null;
  const ux = cx / Lc, uy = cy / Lc, nx = -uy, ny = ux;
  let o = 0;
  for (let q = 1; q < 6; q++) { const P = L.punkt(s + (e.dl * q) / 6); o = Math.max(o, (P[0] - A[0]) * nx + (P[1] - A[1]) * ny); }
  o += off + e.gl / 2;
  const x = (A[0] + B[0]) / 2 + nx * o, y = (A[1] + B[1]) / 2 + ny * o, obrot = Math.atan2(uy, ux);
  return { x, y, obrot, q: prostokat4(x, y, obrot, e.dl, e.gl) };
}

/** Element pierzei `e` wygięty po linii od `s` (jak `zabudowaLukow.js`): { x, y, obrot, luk } albo null, gdy łuk nie pasuje. */
export function wygietyElement(L, s, e, P) {
  const sM = s - e.xMin, A = L.punkt(s), M = L.punkt(sM), E = L.punkt(s + e.dl), t = [0, 0];
  const ax = M[0] - A[0], ay = M[1] - A[1], bx = E[0] - M[0], by = E[1] - M[1], la = sq(ax * ax + ay * ay), lb = sq(bx * bx + by * by), lc = sq((E[0] - A[0]) ** 2 + (E[1] - A[1]) ** 2);
  if (la < 1e-6 || lb < 1e-6 || lc < 1e-6) return null;
  // dom nie wchodzi końcem na ciasny łuk narożnika: stałby skosem do ulicy
  for (let i = 0; i < 4; i++) if (Math.abs(L.krzywizna(s + (e.dl * i) / 4, s + (e.dl * (i + 1)) / 4)) * e.gl > 0.62) return null;
  let kappa = (2 * (ax * by - ay * bx)) / (la * lb * lc);
  if (Math.abs(kappa) < 4 * KAPPA_ZERO) kappa = 0;
  let tx = (E[0] - A[0]) / lc, ty = (E[1] - A[1]) / lc;
  if (kappa) {
    const d = 2 * (A[0] * (M[1] - E[1]) + M[0] * (E[1] - A[1]) + E[0] * (A[1] - M[1])), a2 = A[0] ** 2 + A[1] ** 2, m2 = M[0] ** 2 + M[1] ** 2, e2 = E[0] ** 2 + E[1] ** 2;
    const rx = M[0] - (a2 * (M[1] - E[1]) + m2 * (E[1] - A[1]) + e2 * (A[1] - M[1])) / d, ry = M[1] - (a2 * (E[0] - M[0]) + m2 * (A[0] - E[0]) + e2 * (M[0] - A[0])) / d, rl = sq(rx * rx + ry * ry) || 1, z = -ry * tx + rx * ty < 0 ? -1 : 1;
    tx = (-ry / rl) * z; ty = (rx / rl) * z;
    if (kappa > 0 ? 1 - kappa * e.gl < P.sciskTylu : 1 - kappa * e.gl > P.rozciagTylu) return null;
  }
  const b = { x: M[0] + ty * e.yF, y: M[1] - tx * e.yF, obrot: Math.atan2(ty, tx), kappa, yF: e.yF };
  if (kappa) for (let i = 0, n = Math.max(2, Math.ceil(e.dl / 6)); i <= n; i++) {
    const x = e.xMin + (e.dl * i) / n, q = L.punkt(sM + x);
    wygnijDoSwiata(x, e.yF, b, t);
    if ((t[0] - q[0]) ** 2 + (t[1] - q[1]) ** 2 > P.odchylka * P.odchylka) return null;
  }
  return { x: b.x, y: b.y, obrot: b.obrot, luk: { kappa: +kappa.toFixed(7), yF: e.yF, xMin: e.xMin, xMax: e.xMax } };
}
