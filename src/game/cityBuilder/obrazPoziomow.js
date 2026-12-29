// City builder — OBRAZ POZIOMÓW DRÓG (kawałki jak `gruntMiasta`, ten sam materiał gruntu na stronie — bez nowych
// pipeline'ów): mosty, pochylnie, wykopy zjazdów i tunele (`poziomyDrog.js`). Czysty JS (przeglądarka i Node), bez
// three, DOM i Math.random — wynik zależy tylko od stanu.
//
// Składowa (spójne drogi poza gruntem, `skladowePoziomow`) rysuje się w całości, gdy zmieni się jej PODPIS (drogi
// składowej z wysokościami, drogi w gruncie i cokół pod nią — filary je omijają):
//  - NAWIERZCHNIA: `gruntMiasta` z planu samych dróg składowej (te same przekroje, kreski, chodniki, łaty skrzyżowań —
//    także T na poziomie mostu; styk z drogą w gruncie — płaskie ucięcie), każdy wierzchołek podniesiony o wysokość
//    osi najbliższej krawędzi składowej (pochylnie liniowo, płyta na poziomie);
//  - LICO płyty i NASYP: obrys sumy pasów dróg składowej; nad gruntem ściana od chodnika w dół — do gruntu, gdy
//    nawierzchnia jest niżej niż `POZIOMY.nasyp` (nasyp w murach), wyżej — lico płyty grubości `plyta`; na licu
//    BARIERA; SPÓD płyty (rzuca cień na grunt — pass cienia rysuje tylne ściany);
//  - FILARY co `rozstawFilarow` (tarcza w poprzek drogi), bez filara na jezdni pod spodem; PRZYCZÓŁEK w miejscu,
//    gdzie nasyp przechodzi w płytę; filar pod wolnym końcem w górze;
//  - WYKOP zjazdu do tunelu: mury oporowe z obrysu od nawierzchni do gruntu (z attyką), PORTAL (ściana nad wlotem)
//    tam, gdzie nawierzchnia schodzi `przeswit` pod grunt, w otworze ciemna zasłona (ciemny wlot bez względu na słońce);
//    dziura w terenie nad wykopem (`wykopyStanu`, `wytnijWykopy`).
// Część tunelu pod ziemią rysuje się też (nawierzchnia), ale zasłania ją teren.
//
// PRAWDZIWY TEREN (`teren` — `TerenPlanety`): kawałki mają wysokość bezwzględną. Jezdnia idzie prosto między węzłami
// (wysokość miasta w węźle + `w.z`), a wszystko, co sięga gruntu, liczy się od terenu pod mostem (`gruntPod`).
import { gruntMiasta, KAWALEK } from '../cityPlan/grunt/gruntMiasta.js';
import { Bufor } from '../cityPlan/grunt/bufor.js';
import { WYS, R as RODZ } from '../cityPlan/grunt/przekroje.js';
import { pas, wielokat, suma, roznica, naWielokaty, naTrojkaty } from '../cityPlan/ksztalty.js';
import { planGruntu, scalKawalki } from './miastoBudowy.js';
import { dodatkiDrog } from './dodatkiDrog.js';
import { przejsciaStanu } from './przejsciaDrog.js';
import { POZIOMY, zW, rodzajeKrawedzi, widokPoziomow, maPoziomy } from './poziomyDrog.js';
import { polSzerokosci } from './katalogBudowy.js';
import { skrot } from './indeksBudowy.js';
import { odlCokolu } from './grafBudowy.js';

const cm = (v) => Math.round(v * 100);

// ------------------------------------------------------------------------------------------------ składowe

/**
 * SKŁADOWE POZIOMÓW stanu: spójne grupy krawędzi poza gruntem (rodzaj 1 i 2) — [{ krawedzie: [id], ramka, podpis }].
 * Podpis: krawędzie składowej (współrzędne, wysokości, klasa) + drogi w gruncie i cokół w ramce (filary).
 */
export function skladowePoziomow(stan) {
  if (!maPoziomy(stan)) return [];
  const W = stan.wezly, K = stan.krawedzie, R = rodzajeKrawedzi(stan);
  const rodzic = W.map((_, i) => i);
  const zn = (i) => { while (rodzic[i] !== i) { rodzic[i] = rodzic[rodzic[i]]; i = rodzic[i]; } return i; };
  K.forEach((k, i) => { if (R[i]) { const a = zn(k.a), b = zn(k.b); if (a !== b) rodzic[Math.max(a, b)] = Math.min(a, b); } });
  const grupy = new Map();
  K.forEach((k, i) => { if (!R[i]) return; const g = zn(k.a); if (!grupy.has(g)) grupy.set(g, []); grupy.get(g).push(i); });
  const opisKr = (k) => {
    const A = W[k.a], B = W[k.b];
    const a = `${cm(A.x)},${cm(A.y)},${cm(zW(A))}`, b = `${cm(B.x)},${cm(B.y)},${cm(zW(B))}`;
    return `${a < b ? a : b}|${a < b ? b : a}|${k.klasa}${A.brama || B.brama ? '|b' : ''}`;
  };
  const out = [];
  for (const ids of grupy.values()) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const i of ids) for (const w of [W[K[i].a], W[K[i].b]]) { x0 = Math.min(x0, w.x); y0 = Math.min(y0, w.y); x1 = Math.max(x1, w.x); y1 = Math.max(y1, w.y); }
    const ramka = { x0, y0, x1, y1 };
    const Z = 60;
    const obok = [];
    K.forEach((k, i) => {
      if (R[i] === 2 || ids.includes(i)) return;
      const A = W[k.a], B = W[k.b];
      if (Math.max(A.x, B.x) < x0 - Z || Math.min(A.x, B.x) > x1 + Z || Math.max(A.y, B.y) < y0 - Z || Math.min(A.y, B.y) > y1 + Z) return;
      obok.push(opisKr(k));
    });
    const c = stan.cytadela;
    // styk z drogą w gruncie (płaskie ucięcie) zależy od liczby ramion węzła w gruncie — w podpisie przez `obok`
    const opis = [ids.map((i) => opisKr(K[i])).sort().join(';'), obok.sort().join(';'), c ? `${cm(c.x)},${cm(c.y)},${c.bok}` : ''].join('#');
    out.push({ krawedzie: ids.sort((a, b) => a - b), ramka, podpis: skrot(opis) });
  }
  return out.sort((a, b) => (a.podpis < b.podpis ? -1 : 1));
}

/** Łańcuchy krawędzi składowej (przez węzły o dwóch ramionach tej samej klasy): [{ klasa, w, p: [[x, y, z]], krawedzie }]. */
function lancuchySkladowej(stan, ids) {
  const W = stan.wezly, K = stan.krawedzie;
  const adj = new Map();
  for (const i of ids) for (const n of [K[i].a, K[i].b]) { if (!adj.has(n)) adj.set(n, []); adj.get(n).push(i); }
  const uzyta = new Set(), out = [];
  const ciagnie = (n, e) => { const l = adj.get(n); return l.length === 2 && K[l[0]].klasa === K[l[1]].klasa && (l[0] === e ? l[1] : l[0]) !== e; };
  for (const i0 of ids) {
    if (uzyta.has(i0)) continue;
    // cofnij się do początku łańcucha
    let n = K[i0].a, e = i0;
    for (let g = 0; g < ids.length && ciagnie(n, e); g++) {
      const l = adj.get(n), nast = l[0] === e ? l[1] : l[0];
      if (nast === i0) break;
      n = K[nast].a === n ? K[nast].b : K[nast].a; e = nast;
    }
    const wezly = [n], kr = [];
    let biez = n, ee = e;
    while (!uzyta.has(ee)) {
      uzyta.add(ee); kr.push(ee);
      biez = K[ee].a === biez ? K[ee].b : K[ee].a;
      wezly.push(biez);
      if (!ciagnie(biez, ee)) break;
      const l = adj.get(biez);
      ee = l[0] === ee ? l[1] : l[0];
    }
    const klasa = K[kr[0]].klasa;
    out.push({ klasa, w: polSzerokosci(klasa), krawedzie: kr, p: wezly.map((q) => [W[q].x, W[q].y, zW(W[q])]), stopnie: [adj.get(wezly[0]).length, adj.get(wezly[wezly.length - 1]).length] });
  }
  return out;
}

/** Grunt pod mostem [m]: teren, a w wodzie dno, którego filary sięgają zawsze (lustro − 6 m). */
function gruntPod(teren) {
  if (!teren) return () => 0;
  return (x, y) => { const q = teren.punkt(x, y); return q.z - 6 * Math.max(0, Math.min(1, (6 - q.woda) / 12)); };
}
/** Tyle ściany i filary wchodzą w prawdziwy grunt [m] — między próbkami terenu nie widać szpary. */
const W_GRUNT = 2.5;

/** Na tylu metrach od styku z drogą jezdnia mostu przechodzi z gruntu po robotach w swoją prostą. */
const STYK = 14;
/**
 * Wysokość osi: najbliższa krawędź składowej (kratka 100 m), `baza(x, y)` — wysokość miasta w węźle, `grunt(x, y)` — wysokość, na
 * której leży droga po drugiej stronie styku (bez niej na styku zostaje próg paru centymetrów). Zwraca f(x, y) → { z, d, w }.
 */
function polewysokosci(stan, ids, baza = null, grunt = null) {
  const W = stan.wezly, K = stan.krawedzie, bok = 100, kr = new Map();
  const zB = (w) => zW(w) + (baza ? baza(w.x, w.y) : 0);
  const seg = ids.map((i) => { const k = K[i], A = W[k.a], B = W[k.b]; return { ax: A.x, ay: A.y, az: zB(A), bx: B.x, by: B.y, bz: zB(B), w: polSzerokosci(k.klasa), L: Math.hypot(B.x - A.x, B.y - A.y), naA: !!grunt && !zW(A), naB: !!grunt && !zW(B) }; });
  seg.forEach((s, j) => {
    const Z = s.w + 4;
    for (let cx = Math.floor((Math.min(s.ax, s.bx) - Z) / bok); cx <= Math.floor((Math.max(s.ax, s.bx) + Z) / bok); cx++) for (let cy = Math.floor((Math.min(s.ay, s.by) - Z) / bok); cy <= Math.floor((Math.max(s.ay, s.by) + Z) / bok); cy++) {
      const kl = `${cx},${cy}`; let l = kr.get(kl); if (!l) { l = []; kr.set(kl, l); } l.push(j);
    }
  });
  const wynik = { z: 0, d: Infinity, w: 0 };
  return (x, y) => {
    wynik.z = 0; wynik.d = Infinity; wynik.w = 0;
    const l = kr.get(`${Math.floor(x / bok)},${Math.floor(y / bok)}`);
    let odA = STYK, odB = STYK;
    if (!l) return wynik;
    for (const j of l) {
      const s = seg[j], dx = s.bx - s.ax, dy = s.by - s.ay, L2 = dx * dx + dy * dy;
      let t = L2 > 0 ? ((x - s.ax) * dx + (y - s.ay) * dy) / L2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = s.ax + dx * t - x, qy = s.ay + dy * t - y, d = Math.sqrt(qx * qx + qy * qy);
      // przy równych odległościach (skrzyżowanie, wspólny węzeł) — wyższa krawędź
      const z = s.az + (s.bz - s.az) * t;
      if (d < wynik.d - 1e-6 || (d < wynik.d + 1e-6 && z > wynik.z)) { wynik.d = d; wynik.z = z; wynik.w = s.w; if (grunt) { odA = s.naA ? t * s.L : STYK; odB = s.naB ? (1 - t) * s.L : STYK; } }
    }
    const od = Math.min(odA, odB) / STYK;
    if (od < 1) wynik.z += (grunt(x, y) - wynik.z) * (1 - od * od * (3 - 2 * od));
    return wynik;
  };
}

// ------------------------------------------------------------------------------------------------ pakowanie

/** Zbiór kawałków budowany trójkąt po trójkącie (warstwa, kawałek wg pierwszego wierzchołka). */
class Pakiet {
  constructor() { this.m = new Map(); }
  kawalek(warstwa, ix, iy) {
    const key = `${warstwa}|${ix},${iy}`;
    let k = this.m.get(key);
    if (!k) { k = { warstwa, ix, iy, ox: ix * KAWALEK, oy: iy * KAWALEK, pos: [], nor: [], pow: [], noc: [], idx: [] }; this.m.set(key, k); }
    return k;
  }
  wynik() {
    const out = [];
    for (const key of [...this.m.keys()].sort()) {
      const k = this.m.get(key);
      if (!k.idx.length) continue;
      const nv = k.pos.length / 3;
      out.push({
        warstwa: k.warstwa, ix: k.ix, iy: k.iy, ox: k.ox, oy: k.oy,
        pozycje: Float32Array.from(k.pos), normalne: Float32Array.from(k.nor), pow: Float32Array.from(k.pow), noc: Float32Array.from(k.noc),
        indeksy: nv > 65535 ? Uint32Array.from(k.idx) : Uint16Array.from(k.idx)
      });
    }
    return out;
  }
}

/**
 * Nawierzchnia z `gruntMiasta` podniesiona: każdy wierzchołek + wysokość osi pod nim; trójkąty dalej od osi niż pół
 * pasa + 1,5 m odpadają (plac cytadeli i inne dodatki planu); trójkąt wyżej niż 0,3 m — warstwa „estakady”.
 */
function podnies(kawalki, wys, P, dno = null) {
  for (const k of kawalki) {
    const n = k.pozycje.length / 3;
    const hz = new Float32Array(n), dd = new Float32Array(n), ww = new Float32Array(n);
    for (let i = 0; i < n; i++) { const r = wys(k.pozycje[3 * i] + k.ox, k.pozycje[3 * i + 1] + k.oy); hz[i] = r.z; dd[i] = r.d; ww[i] = r.w; }
    const mapy = { grunt: new Int32Array(n).fill(-1), estakady: new Int32Array(n).fill(-1) };
    for (let t = 0; t < k.indeksy.length; t += 3) {
      const a = k.indeksy[t], b = k.indeksy[t + 1], c = k.indeksy[t + 2];
      const cx = (k.pozycje[3 * a] + k.pozycje[3 * b] + k.pozycje[3 * c]) / 3 + k.ox, cy = (k.pozycje[3 * a + 1] + k.pozycje[3 * b + 1] + k.pozycje[3 * c + 1]) / 3 + k.oy;
      const r = wys(cx, cy);
      if (r.d > r.w + 1.5) continue;
      const warstwa = dno || Math.max(hz[a], hz[b], hz[c]) > 0.3 ? 'estakady' : 'grunt';
      const D = P.kawalek(warstwa, k.ix, k.iy), mapa = mapy[warstwa];
      for (const v of [a, b, c]) {
        if (mapa[v] < 0) {
          mapa[v] = D.pos.length / 3;
          D.pos.push(k.pozycje[3 * v], k.pozycje[3 * v + 1], k.pozycje[3 * v + 2] + hz[v]);
          D.nor.push(k.normalne[3 * v], k.normalne[3 * v + 1], k.normalne[3 * v + 2]);
          D.pow.push(k.pow[4 * v], k.pow[4 * v + 1], k.pow[4 * v + 2], k.pow[4 * v + 3]);
          D.noc.push(k.noc[4 * v], k.noc[4 * v + 1], k.noc[4 * v + 2], k.noc[4 * v + 3]);
        }
        D.idx.push(mapa[v]);
      }
    }
  }
}

// ------------------------------------------------------------------------------------------------ obraz składowej

/** Punkt łamanej `p` ([x, y, z]) w odległości `s` od początku: [x, y, z, ux, uy]. */
function punktL(p, s) {
  let acc = 0;
  for (let i = 1; i < p.length; i++) {
    const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (acc + L >= s - 1e-9 || i === p.length - 1) {
      const u = L > 1e-9 ? Math.max(0, Math.min(1, (s - acc) / L)) : 0;
      const ux = L > 1e-9 ? (p[i][0] - p[i - 1][0]) / L : 1, uy = L > 1e-9 ? (p[i][1] - p[i - 1][1]) / L : 0;
      return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u, p[i - 1][2] + (p[i][2] - p[i - 1][2]) * u, ux, uy];
    }
    acc += L;
  }
  return [p[0][0], p[0][1], p[0][2], 1, 0];
}
/** Łamana [x, y, …] z punktami co najwyżej `co` m. */
function zageszczony(p, co) {
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const A = p[i - 1], B = p[i], n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / co));
    for (let k = 1; k <= n; k++) out.push([A[0] + (B[0] - A[0]) * k / n, A[1] + (B[1] - A[1]) * k / n]);
  }
  return out;
}
const dlL = (p) => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; };
/** Parametry łamanej, w których wysokość przecina `z` (rosnąco): [{ s, w górę }]. */
function przejsciaWysokosci(p, z) {
  const out = [];
  let acc = 0;
  for (let i = 1; i < p.length; i++) {
    const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    const a = p[i - 1][2] - z, b = p[i][2] - z;
    if ((a < 0) !== (b < 0) && Math.abs(a - b) > 1e-9) out.push({ s: acc + (L * a) / (a - b), wGore: b > a });
    acc += L;
  }
  return out;
}

/**
 * Obraz składowej `sk` (`skladowePoziomow`): { kawalki, liczby }. `R` — zasięg planu (jak strona), `wysokosc(x, y)` — grunt
 * miasta po robotach (tylko z `teren`): jezdnia mostu styka się na niej z drogą.
 */
export function obrazSkladowej(stan, sk, { R = 8000, teren = null, wysokosc = null } = {}) {
  const grupy = grupyRysunku(stan, sk.krawedzie);
  const kawalki = [], liczby = { filary: 0, przyczolki: 0, portale: 0, mury: 0, bariery: 0, trojkaty: 0, grupy: grupy.length };
  for (const ids of grupy) {
    const o = obrazGrupy(stan, ids, sk.krawedzie, { R, teren, wysokosc });
    kawalki.push(...o.kawalki);
    for (const k of Object.keys(o.liczby)) liczby[k] += o.liczby[k];
  }
  return { kawalki: grupy.length > 1 ? scalKawalki(kawalki) : kawalki, liczby };
}

/**
 * GRUPY RYSUNKU składowej: krawędzie, które się przecinają bez wspólnego węzła (most nad mostem połączony gdzie indziej,
 * droga nad samą sobą), trafiają do różnych grup — każda grupa ma własny plan nawierzchni i własne pole wysokości
 * (w miejscu przecięcia wysokość z najbliższej krawędzi byłaby niejednoznaczna). Węzły skrzyżowań (≥ 3 ramiona) łączą
 * zawsze (łata skrzyżowania w jednym planie), węzły o dwóch ramionach — gdy grupy się nie przecinają; inaczej węzeł
 * jest stykiem grup (płaskie ucięcie po obu stronach). Bez przecięć — jedna grupa.
 */
export function grupyRysunku(stan, ids) {
  const W = stan.wezly, K = stan.krawedzie;
  // przecięcia bez wspólnego węzła (kratka 100 m)
  const bok = 100, kr = new Map(), kolizje = new Map(ids.map((i) => [i, new Set()]));
  for (const i of ids) {
    const A = W[K[i].a], B = W[K[i].b];
    for (let cx = Math.floor(Math.min(A.x, B.x) / bok); cx <= Math.floor(Math.max(A.x, B.x) / bok); cx++) for (let cy = Math.floor(Math.min(A.y, B.y) / bok); cy <= Math.floor(Math.max(A.y, B.y) / bok); cy++) {
      const kl = `${cx},${cy}`; let l = kr.get(kl); if (!l) { l = []; kr.set(kl, l); } l.push(i);
    }
  }
  let sa = false;
  for (const l of kr.values()) for (let p = 0; p < l.length; p++) for (let q = p + 1; q < l.length; q++) {
    const e = K[l[p]], f = K[l[q]];
    if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
    const A = W[e.a], B = W[e.b], C = W[f.a], D = W[f.b];
    const r = (B.x - A.x) * (D.y - C.y) - (B.y - A.y) * (D.x - C.x);
    if (Math.abs(r) < 1e-12) continue;
    const s1 = ((C.x - A.x) * (D.y - C.y) - (C.y - A.y) * (D.x - C.x)) / r, s2 = ((C.x - A.x) * (B.y - A.y) - (C.y - A.y) * (B.x - A.x)) / r;
    if (s1 < 0 || s1 > 1 || s2 < 0 || s2 > 1) continue;
    kolizje.get(l[p]).add(l[q]); kolizje.get(l[q]).add(l[p]); sa = true;
  }
  if (!sa) return [ids];
  const rodzic = new Map(ids.map((i) => [i, i])), czlonkowie = new Map(ids.map((i) => [i, [i]]));
  const zn = (i) => { while (rodzic.get(i) !== i) i = rodzic.get(i); return i; };
  const kolizja = (a, b) => czlonkowie.get(a).some((e) => czlonkowie.get(b).some((f) => kolizje.get(e).has(f)));
  const polacz = (a, b, zawsze) => {
    a = zn(a); b = zn(b);
    if (a === b || (!zawsze && kolizja(a, b))) return;
    const [m, n] = a < b ? [a, b] : [b, a];
    rodzic.set(n, m); czlonkowie.set(m, [...czlonkowie.get(m), ...czlonkowie.get(n)]); czlonkowie.delete(n);
  };
  const adj = new Map();
  for (const i of ids) for (const n of [K[i].a, K[i].b]) { if (!adj.has(n)) adj.set(n, []); adj.get(n).push(i); }
  const wezly = [...adj.keys()].sort((a, b) => a - b);
  for (const n of wezly) { const l = adj.get(n); if (l.length >= 3) for (let k = 1; k < l.length; k++) polacz(l[0], l[k], true); }
  for (const n of wezly) { const l = adj.get(n); if (l.length === 2) polacz(l[0], l[1], false); }
  const grupy = new Map();
  for (const i of ids) { const r0 = zn(i); if (!grupy.has(r0)) grupy.set(r0, []); grupy.get(r0).push(i); }
  return [...grupy.values()].map((g) => g.sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]);
}

/** Obraz grupy rysunku `ids` składowej `wszystkie` (styk z inną grupą składowej — płaskie ucięcie). */
function obrazGrupy(stan, ids, wszystkie, { R, teren = null, wysokosc = null }) {
  const V = widokPoziomow(stan);
  let wezlyG = V.wezly;
  if (ids.length !== wszystkie.length) {
    const w = new Map(), inne = new Map();
    const tu = new Set(ids);
    for (const i of wszystkie) for (const n of [stan.krawedzie[i].a, stan.krawedzie[i].b]) { const m = tu.has(i) ? w : inne; m.set(n, (m.get(n) || 0) + 1); }
    wezlyG = V.wezly.map((q, n) => (w.get(n) === 1 && inne.get(n) > 0 && !q.brama ? { ...q, typ: 'brama', brama: 'poziom' } : q));
  }
  const sub = { ...V, wezly: wezlyG, krawedzie: ids.map((i) => stan.krawedzie[i]), ronda: [] };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const i of ids) for (const q of [stan.wezly[stan.krawedzie[i].a], stan.wezly[stan.krawedzie[i].b]]) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  const okno = { x0: x0 - 120, y0: y0 - 120, x1: x1 + 120, y1: y1 + 120 };
  const przejscia = przejsciaStanu(sub);
  const plan = planGruntu(null, { R, okno, przejscia, ronda: [], stan: sub });
  const g = gruntMiasta(plan, { okno, bezTerenu: true });
  const d = dodatkiDrog(sub, { okno, przejscia, ronda: [] });
  const wys = polewysokosci(stan, ids, teren?.baza, teren ? wysokosc : null), dno = gruntPod(teren), wGrunt = teren ? W_GRUNT : 0;
  const P = new Pakiet();
  podnies([...g.kawalki, ...d.kawalki], wys, P, teren);
  const B = new Bufor(KAWALEK);
  const liczby = { filary: 0, przyczolki: 0, portale: 0, mury: 0, bariery: 0 };
  const lanc = lancuchySkladowej(stan, ids);
  // na terenie łańcuch ma punkty co 6 m, a jego wysokość liczy się od gruntu pod nim
  if (teren) for (const l of lanc) l.p = zageszczony(l.p, 6).map(([x, y]) => [x, y, wys(x, y).z - dno(x, y)]);
  const { nasyp, plyta, skrajnia, przeswit, rozstawFilarow } = POZIOMY;

  // — obrys sumy pasów: lico, nasyp, bariera, mury wykopu
  let ksztalt = null, pier = [];
  try {
    ksztalt = lanc.length === 1 ? pas(lanc[0].p.map((q) => [q[0], q[1]]), lanc[0].w) : suma(...lanc.map((l) => pas(l.p.map((q) => [q[0], q[1]]), l.w)));
    pier = naWielokaty(ksztalt, { tol: 0.1 });
  } catch { pier = []; }
  const zPkt = (x, y) => wys(x, y).z, hPkt = teren ? (x, y) => zPkt(x, y) - dno(x, y) : zPkt;
  for (const ring of pier) {
    const p = ring.p;
    for (let i = 0; i < p.length; i++) {
      const A = p[i], C = p[(i + 1) % p.length];
      const L = Math.hypot(C[0] - A[0], C[1] - A[1]);
      // podział tylko tam, gdzie wysokość nie jest liniowa (styk pochylni z płytą, łuk) — prosta płyta i pochylnia jednym kawałkiem
      const stos = [[A[0], A[1], hPkt(A[0], A[1]), C[0], C[1], hPkt(C[0], C[1]), 0]];
      while (stos.length) {
        const [ax, ay, ha, bx, by, hb, g] = stos.pop();
        const mx = (ax + bx) / 2, my = (ay + by) / 2, hm = hPkt(mx, my);
        if (g < 10 && Math.hypot(bx - ax, by - ay) > (teren ? 5 : 2) && Math.abs(hm - (ha + hb) / 2) > (teren ? 0.4 : 0.04)) {
          stos.push([mx, my, hm, bx, by, hb, g + 1], [ax, ay, ha, mx, my, hm, g + 1]);
          continue;
        }
        sciankaObrysu(B, ax, ay, ha, bx, by, hb, liczby, teren ? zPkt(ax, ay) - ha : 0, teren ? zPkt(bx, by) - hb : 0, wGrunt);
      }
    }
  }
  // — spód płyty (cień na grunt): trójkąty obrysu nad nasypem
  if (ksztalt) {
    try {
      const tr = naTrojkaty(ksztalt, { tol: 0.25 });
      for (let t = 0; t < tr.indeksy.length; t += 3) {
        const v = [tr.indeksy[t], tr.indeksy[t + 1], tr.indeksy[t + 2]].map((j) => [tr.pozycje[2 * j], tr.pozycje[2 * j + 1]]);
        // duże trójkąty — podział na mniejsze (wysokość osi zmienia się wzdłuż drogi)
        for (const [T, h0] of podzielTrojkat(v, hPkt, nasyp, teren ? 12 : 3)) {
          if (Math.min(...h0) < nasyp) continue;
          const h = teren ? T.map((q) => zPkt(q[0], q[1])) : h0;
          B.zacznij('estakady', T[0][0], T[0][1]).pedzel(RODZ.beton);
          const i = T.map((q, k) => B.v(q[0], q[1], h[k] - plyta, 0, 0, -1));
          B.t(i[0], i[1], i[2]);
        }
      }
    } catch { /* obrys niepoliczalny — bez spodu */ }
  }

  // — filary, przyczółki, filar pod wolnym końcem; portale wykopów, strop i zasłona wylotu
  const W = stan.wezly, K = stan.krawedzie, Rk = rodzajeKrawedzi(stan);
  const naJezdni = (x, y, zG, zapas) => {
    for (let i = 0; i < K.length; i++) {
      if (Rk[i] === 2) continue;
      const k = K[i], A = W[k.a], Bw = W[k.b];
      const dx = Bw.x - A.x, dy = Bw.y - A.y, L2 = dx * dx + dy * dy;
      let t = L2 > 0 ? ((x - A.x) * dx + (y - A.y) * dy) / L2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = A.x + dx * t, py = A.y + dy * t;
      const z = !teren ? zW(A) + (zW(Bw) - zW(A)) * t : Rk[i] ? teren.baza(A.x, A.y) + zW(A) + (teren.baza(Bw.x, Bw.y) + zW(Bw) - teren.baza(A.x, A.y) - zW(A)) * t : teren.baza(px, py);
      if (z > zG - 0.5 || (!teren && z < -przeswit)) continue;          // tylko drogi niżej (grunt, niższy most, wykop)
      if (Math.hypot(A.x + dx * t - x, A.y + dy * t - y) < polSzerokosci(k.klasa) + zapas) return true;
    }
    return false;
  };
  const c = stan.cytadela;
  for (const l of lanc) {
    const L = dlL(l.p);
    const nk = Math.max(1, Math.round(L / rozstawFilarow));
    for (let k = 0; k < nk; k++) {
      const [x, y, z, ux, uy] = punktL(l.p, ((k + 0.5) * L) / nk);
      const g = teren ? dno(x, y) : 0;
      if (z - plyta < 1.2 || (c && odlCokolu(c, x, y) < 8) || naJezdni(x, y, z + g, 2.5)) continue;
      // podpora: rygiel pod płytą w poprzek i słupy (1 — dojazd, 2 — przy licach, 3 — z pasem środkowym); słupy przy
      // licach widać spod płyty przy kamerze pochylonej (czytelność wysokości z daleka)
      const zP = z + g - plyta + 0.05, nx = -uy, ny = ux, odL = l.w - 2.4;
      B.zacznij('estakady', x, y).pedzel(RODZ.sciana);
      B.pudlo(x, y, zP - 1.0, zP, ux, uy, 1.2, l.w - 0.6);
      const slupy = l.w < 9 ? [0] : l.w < 20 ? [-odL, odL] : [-odL, 0, odL];
      for (const o of slupy) B.pudlo(x + nx * o, y + ny * o, g - wGrunt, zP - 1.0 + 0.02, ux, uy, 1.1, 1.1);
      liczby.filary++;
    }
    for (const pr of przejsciaWysokosci(l.p, nasyp)) {
      const [x, y, , ux, uy] = punktL(l.p, pr.s);
      B.zacznij('estakady', x, y).pedzel(RODZ.sciana);
      const g = teren ? dno(x, y) : 0;
      B.pudlo(x, y, g - wGrunt, g + nasyp - plyta + 0.05, ux, uy, 1.0, l.w - 0.05);
      liczby.przyczolki++;
    }
    // wolny koniec w górze
    for (const [j, st] of [[0, l.stopnie[0]], [l.p.length - 1, l.stopnie[1]]]) {
      const q = l.p[j];
      if (st !== 1 || q[2] - plyta < 1.2) continue;
      const o = l.p[j === 0 ? 1 : j - 1], Lq = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
      B.zacznij('estakady', q[0], q[1]).pedzel(RODZ.sciana);
      const g = teren ? dno(q[0], q[1]) : 0;
      B.pudlo(q[0], q[1], g - wGrunt, g + q[2] - plyta + 0.05, (q[0] - o[0]) / Lq, (q[1] - o[1]) / Lq, 1.6, l.w);
      liczby.filary++;
    }
    // portale: nawierzchnia schodzi `przeswit` pod grunt
    for (const pr of przejsciaWysokosci(l.p, -przeswit)) {
      const wGlab = !pr.wGore;                          // za portalem w kierunku łańcucha — tunel
      const [x, y, z, ux0, uy0] = punktL(l.p, pr.s);
      const ux = wGlab ? ux0 : -ux0, uy = wGlab ? uy0 : -uy0;   // kierunek w głąb tunelu
      const nx = -uy, ny = ux, w = l.w;
      B.zacznij('estakady', x, y).pedzel(RODZ.beton);
      // ściana czołowa nad wlotem (od stropu do attyki) i jej wierzch, grubość 1,2 m w głąb
      const zS = z + skrajnia, zA = 0.6;
      B.pudlo(x + ux * 0.6, y + uy * 0.6, zS, zA, ux, uy, 0.6, w + 0.6);
      // ciemny wlot: zasłona w otworze tuż za licem portalu (od nawierzchni do stropu) — wnętrze tunelu bez względu na
      // słońce (słońce nisko zagląda w wylot); dalej tunel zasłania teren
      const [ex, ey, ez, eux, euy] = punktL(l.p, Math.max(0, Math.min(L, pr.s + (wGlab ? 1 : -1) * 0.8)));
      const en = [-euy, eux], kier = wGlab ? 1 : -1;
      B.zacznij('estakady', ex, ey).pedzel(RODZ.jezdnia);
      B.sciana(ex + en[0] * (w + 0.5), ey + en[1] * (w + 0.5), ex - en[0] * (w + 0.5), ey - en[1] * (w + 0.5), ez - 0.3, zS + 0.05, ez - 0.3, zS + 0.05, kier > 0 ? -1 : 1);
      liczby.portale++;
    }
  }
  const kawalki = scalKawalki([...P.wynik(), ...B.wynik()]);
  let tr = 0;
  for (const k of kawalki) tr += k.indeksy.length / 3;
  liczby.trojkaty = tr;
  return { kawalki, liczby };
}

/**
 * Trójkąt spodu płyty podzielony (połowienie najdłuższego boku) tylko tam, gdzie wysokość osi `h(x, y)` nie jest
 * liniowa na trójkącie (styk pochylni z płytą, skrzyżowanie) albo przecina próg `prog` (nasyp / płyta). Zwraca
 * [[trójkąt, wysokości wierzchołków]].
 */
function podzielTrojkat(v, hf, prog, najkrotszy = 3) {
  const out = [], stos = [[v, v.map((q) => hf(q[0], q[1])), 0]];
  while (stos.length) {
    const [T, h, g] = stos.pop();
    const d = [0, 1, 2].map((k) => Math.hypot(T[(k + 1) % 3][0] - T[k][0], T[(k + 1) % 3][1] - T[k][1]));
    const k = d.indexOf(Math.max(...d));
    const a = T[k], b = T[(k + 1) % 3], c = T[(k + 2) % 3], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const ha = h[k], hb = h[(k + 1) % 3], hc = h[(k + 2) % 3], hm = hf(m[0], m[1]);
    const sr = hf((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3);
    const nieliniowy = Math.abs(hm - (ha + hb) / 2) > 0.05 || Math.abs(sr - (ha + hb + hc) / 3) > 0.05;
    const prog2 = Math.min(ha, hb, hc) < prog && Math.max(ha, hb, hc) >= prog;
    if (g >= 14 || d[k] < najkrotszy || !(nieliniowy || prog2) || out.length > 20000) { out.push([T, h]); continue; }
    stos.push([[a, m, c], [ha, hm, hc], g + 1], [[m, b, c], [hm, hb, hc], g + 1]);
  }
  return out;
}

/**
 * Ścianka obrysu (A → B, wnętrze drogi po lewej) przy wysokościach nawierzchni hA, hB: nad gruntem — lico płyty albo
 * nasypu z barierą, pod gruntem do portalu — mur oporowy wykopu z attyką; odcinek przecinający 0 dzielony. `gA`, `gB` —
 * wysokość gruntu na końcach (wysokości nawierzchni są nad nim), `wGrunt` — ile ściana wchodzi w grunt.
 */
function sciankaObrysu(B, ax, ay, hA, bx, by, hB, liczby, gA = 0, gB = 0, wGrunt = 0) {
  // na prawdziwym terenie wykop przy przyczółku robi grunt planety (`nasypyMostu` w `terenBudowy.js`), muru nie ma
  if (wGrunt && hA < 0.05 && hB < 0.05) return;
  const { nasyp, plyta, przeswit, bariera, dzwigar } = POZIOMY;
  // podział przy gruncie (lico / mur, pas ± 5 cm bez ścian), na progu bariery (0,3 m), nasypu (płyta na filarach)
  // i portalu (mur / tunel pod ziemią) — każdy kawałek ma jeden rodzaj ściany
  for (const zc of [0.05, 0.3, nasyp, -0.05, -przeswit]) {
    if ((hA > zc) !== (hB > zc) && Math.abs(hA - hB) > 1e-6) {
      const u = (hA - zc) / (hA - hB), mx = ax + (bx - ax) * u, my = ay + (by - ay) * u, gM = gA + (gB - gA) * u;
      if (u > 0.01 && u < 0.99) { sciankaObrysu(B, ax, ay, hA, mx, my, zc, liczby, gA, gM, wGrunt); sciankaObrysu(B, mx, my, zc, bx, by, hB, liczby, gM, gB, wGrunt); return; }
    }
  }
  const L = Math.hypot(bx - ax, by - ay);
  if (L < 0.05) return;
  const nx = -(by - ay) / L, ny = (bx - ax) / L;      // w głąb drogi (lewo)
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  if (hA >= 0.05 && hB >= 0.05) {
    const tA = gA + hA + WYS.chodnik, tB = gB + hB + WYS.chodnik;
    const naFilarach = Math.min(hA, hB) >= nasyp - 1e-6;      // kawałek nad progiem nasypu (podział wyżej)
    // lico ciemne (albedo asfaltu — materiał gruntu nie ma ciemniejszego betonu) z dźwigarem krawędziowym `dzwigar` m pod płytą — z daleka ciemny pas pod jasną barierą czyta
    // się jako wysokość; nasyp w murach — jaśniejszy beton do gruntu
    const dA = naFilarach ? gA + hA - plyta - dzwigar : gA - wGrunt, dB = naFilarach ? gB + hB - plyta - dzwigar : gB - wGrunt;
    B.zacznij('estakady', mx, my).pedzel(naFilarach ? RODZ.jezdnia : RODZ.beton);
    B.sciana(ax, ay, bx, by, dA, tA, dB, tB, -1);
    // bariera: lico zewnętrzne, wewnętrzne (0,35 m w głąb) i wierzch
    if (Math.min(hA, hB) > 0.3 - 1e-6) {
      const g = 0.35, a2 = [ax + nx * g, ay + ny * g], b2 = [bx + nx * g, by + ny * g];
      B.pedzel(RODZ.bariera);
      B.sciana(ax, ay, bx, by, tA, tA + bariera, tB, tB + bariera, -1);
      B.sciana(a2[0], a2[1], b2[0], b2[1], tA, tA + bariera, tB, tB + bariera, 1);
      // wierzch bariery jasny (farba) — z daleka ostra linia krawędzi mostu nad ciemnym licem
      B.pedzel(RODZ.farba);
      const i = [B.v(ax, ay, tA + bariera, 0, 0, 1), B.v(bx, by, tB + bariera, 0, 0, 1), B.v(b2[0], b2[1], tB + bariera, 0, 0, 1), B.v(a2[0], a2[1], tA + bariera, 0, 0, 1)];
      B.q(i[0], i[1], i[2], i[3]);
      liczby.bariery++;
    }
    return;
  }
  if (hA <= -0.05 && hB <= -0.05) {
    if (Math.max(hA, hB) < -przeswit + 0.01) return;    // pod ziemią za portalem — zasłania teren
    const at = 0.6, g = 0.6;
    const a2 = [ax - nx * g, ay - ny * g], b2 = [bx - nx * g, by - ny * g];
    B.zacznij('estakady', mx, my).pedzel(RODZ.beton);
    B.sciana(ax, ay, bx, by, hA, at, hB, at, 1);                          // lico muru ku jezdni
    B.sciana(a2[0], a2[1], b2[0], b2[1], 0, at, 0, at, -1);               // attyka od strony terenu
    const i = [B.v(ax, ay, at, 0, 0, 1), B.v(bx, by, at, 0, 0, 1), B.v(b2[0], b2[1], at, 0, 0, 1), B.v(a2[0], a2[1], at, 0, 0, 1)];
    B.q(i[0], i[1], i[2], i[3]);
    liczby.mury++;
  }
}

// ------------------------------------------------------------------------------------------------ wykopy w terenie

/**
 * WYKOPY stanu: wielokąty dziur w terenie nad otwartymi zjazdami do tuneli — oś łańcucha, na której nawierzchnia jest
 * pod gruntem i płycej niż `przeswit` (do portalu), odsunięta o pół pasa + mur (0,6 m), końce płaskie.
 */
export function wykopyStanu(stan) {
  const out = [];
  for (const sk of skladowePoziomow(stan)) {
    for (const l of lancuchySkladowej(stan, sk.krawedzie)) {
      if (Math.min(...l.p.map((q) => q[2])) >= -0.01) continue;
      const L = dlL(l.p);
      // przedziały parametru z −przeswit < z < 0
      const ciecia = [0, ...przejsciaWysokosci(l.p, 0).map((q) => q.s), ...przejsciaWysokosci(l.p, -POZIOMY.przeswit).map((q) => q.s), L].sort((a, b) => a - b);
      for (let i = 1; i < ciecia.length; i++) {
        const s0 = ciecia[i - 1], s1 = ciecia[i];
        if (s1 - s0 < 0.5) continue;
        const zm = punktL(l.p, (s0 + s1) / 2)[2];
        if (!(zm < 0 && zm > -POZIOMY.przeswit)) continue;
        const os = [];
        const n = Math.max(1, Math.ceil((s1 - s0) / 4));
        for (let k = 0; k <= n; k++) os.push(punktL(l.p, s0 + ((s1 - s0) * k) / n));
        const w = l.w + 0.6;
        const lewa = os.map((q) => [q[0] - q[4] * w, q[1] + q[3] * w]), prawa = os.map((q) => [q[0] + q[4] * w, q[1] - q[3] * w]);
        out.push([...lewa, ...prawa.reverse()].map((q) => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]));
      }
    }
  }
  return out;
}

/**
 * Dziury wykopów w terenie kawałków gruntu (`gruntMiasta` z `terenJakoLaka`): trójkąty terenu, które zachodzą na
 * wykop, zastępuje ich część poza wykopami (te same atrybuty: rodzaj, s / t = x / y, ρ, noc). Zwraca nowe kawałki
 * (pozostałe bez zmian, te same obiekty).
 */
export function wytnijWykopy(kawalki, wykopy) {
  if (!wykopy.length) return kawalki;
  const ramki = wykopy.map((p) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1, w: wielokat(p) };
  });
  return kawalki.map((k) => {
    if (k.warstwa !== 'grunt') return k;
    const kx0 = k.ox, ky0 = k.oy, kx1 = k.ox + KAWALEK, ky1 = k.oy + KAWALEK;
    const tu = ramki.filter((r) => r.x1 > kx0 - 1 && r.x0 < kx1 + 1 && r.y1 > ky0 - 1 && r.y0 < ky1 + 1);
    if (!tu.length) return k;
    const P = k.pozycje, idx = [], nowe = { pos: [], nor: [], pow: [], noc: [] };
    let zmiana = false;
    for (let t = 0; t < k.indeksy.length; t += 3) {
      const a = k.indeksy[t], b = k.indeksy[t + 1], c = k.indeksy[t + 2];
      if (k.pow[4 * a] !== RODZ.teren || k.pow[4 * b] !== RODZ.teren || k.pow[4 * c] !== RODZ.teren) { idx.push(a, b, c); continue; }
      const v = [a, b, c].map((j) => [P[3 * j] + k.ox, P[3 * j + 1] + k.oy]);
      const x0 = Math.min(v[0][0], v[1][0], v[2][0]), x1 = Math.max(v[0][0], v[1][0], v[2][0]), y0 = Math.min(v[0][1], v[1][1], v[2][1]), y1 = Math.max(v[0][1], v[1][1], v[2][1]);
      const dziury = tu.filter((r) => r.x1 > x0 && r.x0 < x1 && r.y1 > y0 && r.y0 < y1);
      if (!dziury.length) { idx.push(a, b, c); continue; }
      let tr;
      try { tr = naTrojkaty(roznica(wielokat(v), ...dziury.map((r) => r.w)), { tol: 0.05 }); } catch { idx.push(a, b, c); continue; }
      zmiana = true;
      const z = P[3 * a + 2], p3 = k.pow[4 * a + 3], noc = [k.noc[4 * a], k.noc[4 * a + 1], k.noc[4 * a + 2], k.noc[4 * a + 3]];
      const baza = P.length / 3 + nowe.pos.length / 3;
      for (let q = 0; q < tr.pozycje.length; q += 2) {
        const x = tr.pozycje[q], y = tr.pozycje[q + 1];
        nowe.pos.push(x - k.ox, y - k.oy, z); nowe.nor.push(0, 0, 1); nowe.pow.push(RODZ.teren, x, y, p3); nowe.noc.push(...noc);
      }
      // kolejność: normalna w górę (przeciwnie do zegara w rzucie)
      for (let q = 0; q < tr.indeksy.length; q += 3) {
        const i0 = tr.indeksy[q], i1 = tr.indeksy[q + 1], i2 = tr.indeksy[q + 2];
        const ax = tr.pozycje[2 * i0], ay = tr.pozycje[2 * i0 + 1], bx = tr.pozycje[2 * i1], by = tr.pozycje[2 * i1 + 1], cx = tr.pozycje[2 * i2], cy = tr.pozycje[2 * i2 + 1];
        const cr = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.abs(cr) < 1e-6) continue;
        if (cr > 0) idx.push(baza + i0, baza + i1, baza + i2); else idx.push(baza + i0, baza + i2, baza + i1);
      }
    }
    if (!zmiana) return k;
    const cat = (A, l) => { const o = new Float32Array(A.length + l.length); o.set(A); o.set(l, A.length); return o; };
    const nv = P.length / 3 + nowe.pos.length / 3;
    return {
      ...k, pozycje: cat(k.pozycje, nowe.pos), normalne: cat(k.normalne, nowe.nor), pow: cat(k.pow, nowe.pow), noc: cat(k.noc, nowe.noc),
      indeksy: nv > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx)
    };
  });
}
