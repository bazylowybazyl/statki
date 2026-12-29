// City builder — PODWÓRKA OSIEDLA: duże domy (`tn-os`, `tn-kw`, `tn-pg`) mają na działce kilkaset metrów własnego betonu, a na zboczu cała działka
// stoi na tarasie nad garażem. Tutaj ten beton dostaje trawniki z krawężnikiem, a zostają z niego tylko obrzeże, chodniki pod ścianami, dojścia i dojazd.
// Do tego drzewa w kępach, krzewy, rabaty, ławki, plac zabaw albo boisko. Czysty JS, bez three i DOM.
//
// SKĄD WIADOMO, GDZIE JEST MIEJSCE: `podworkaModeli.js` (narzędzie `scripts/budowa-podworka-modeli.mjs`) mówi, gdzie na działce modelu stoją bryły,
// meble i drzwi. Układ liczy się w metrach domu (front w stronę −Y), wszystko z ziarna domu: dwa sąsiednie podwórka nie są takie same.
// WYSOKOŚĆ: beton modelu leży `BETON` nad podłogą domu, trawnik kilka centymetrów wyżej. Kawałki gruntu mają gotową wysokość (`bezwzgledne`).
// Domy z małą działką dostają tylko pas zieleni przy murze oporowym (`pasPrzyMurze`). Propy mają pole `dom`: strona pokazuje je, gdy ten dom stoi.
import { R } from '../cityPlan/grunt/przekroje.js';
import { trojkatyPierscieni } from '../cityPlan/ksztalty.js';
import { wygnijDoSwiata } from '../cityPlan/giecieBudynkow.js';
import { WYPELNIENIA, propyBoiska, propyKacika, propyOgrodu, propyPlacu, propyPlacuZabaw } from '../cityPlan/wypelnienia.js';
import { LASY, drzewoGatunku, gatunekObszaru } from '../cityPlan/lasy.js';
import { h01, naScianie } from './osiedleGeometria.js';
import { PODWORKA_MODELI } from './podworkaModeli.js';

/** Beton działki modelu nad podłogą domu [m]. */
export const BETON = 0.14;
/** Nastawy [m]: opaska pod ścianą i chodnik wzdłuż ściany z wejściem, obrzeże przy krawędzi działki, trawnik i krawężnik nad betonem, grubość krawężnika i ciemniejszy brzeg trawy przy nim, nawierzchnie na betonie, promień narożników. */
export const PODWORKA = Object.freeze({
  przySciana: 0.75, przyWejsciu: 2, obrzeze: 1.05, trawnik: 0.05, kraweznik: 0.075, grubosc: 0.14, brzeg: 0.25, nawierzchnia: 0.02, naroznik: 1.1,
  /** Od tylu m² wolnego betonu działka jest podwórkiem, trawnik nie bywa mniejszy [m²] ani węższy [m]. */
  najmniej: 240, trawnikOd: 7, waski: 1.3,
  dojscie: 2.2, dojazd: 3.6, przejscie: 1.9,
  /** Trawnik dłuższy niż tyle dzieli dojście w poprzek. */
  bezPrzejscia: 34,
  /** Drzewa: jedna kępa i jedno drzewo na tyle m² trawy, rabata na tyle; pień od ściany, od krawężnika, od placu zabaw i boiska, od drugiego pnia, największa korona. */
  kepa: 160, drzewo: 56, rabata: 130, odSciany: 2.7, odBrzegu: 1, odMiejsca: 2.2, odPnia: 2.9, korona: 4.3,
  /** Balustrada tam, gdzie podwórko kończy się nad niższym gruntem: od jakiej różnicy, długość modelu `barierka`, od krawędzi działki. */
  balustrada: Object.freeze({ od: 0.7, modul: 2.02, odKrawedzi: 0.22 }),
  /** Pas zieleni przy murze oporowym małej działki: szerokość, od krawędzi działki, od ściany domu, od jakiej wysokości muru, krzew co tyle. */
  pas: Object.freeze({ szer: 1.4, najmniej: 0.75, odKrawedzi: 0.34, odSciany: 0.7, odMuru: 0.35, krzew: 2.7 })
});
const P = PODWORKA;

// ------------------------------------------------------------------------------------------------ prostokąty

const odProstokata = (r, x, y) => { const dx = Math.max(r[0] - x, 0, x - r[2]), dy = Math.max(r[1] - y, 0, y - r[3]); return Math.sqrt(dx * dx + dy * dy); };
const odNajblizszego = (L, x, y) => { let d = Infinity; for (const r of L) { const q = odProstokata(r, x, y); if (q < d) d = q; } return d; };
const powieksz = (r, d) => [r[0] - d, r[1] - d, r[2] + d, r[3] + d];

/** Trawniki: ramka `K` bez prostokątów `B`. Zwraca [{ pole, x0, y0, x1, y1, pierscienie: [[[x, y], …]] }], obrys przeciwnie do zegara, otwory zgodnie. */
export function trawnikiPodworka(K, B) {
  const os = (a, b, i) => { const S = [a, b]; for (const r of B) for (const v of [r[i], r[i + 2]]) if (v > a + 0.05 && v < b - 0.05) S.push(v); S.sort((p, q) => p - q); return S.filter((v, k) => !k || v - S[k - 1] > 0.02); };
  const X = os(K[0], K[2], 0), Y = os(K[1], K[3], 1), W = X.length - 1, H = Y.length - 1, M = new Uint8Array(W * H).fill(1);
  for (const r of B) { let i0 = 0, j0 = 0; while (i0 < W && (X[i0] + X[i0 + 1]) / 2 <= r[0]) i0++; while (j0 < H && (Y[j0] + Y[j0 + 1]) / 2 <= r[1]) j0++; for (let j = j0; j < H && (Y[j] + Y[j + 1]) / 2 < r[3]; j++) for (let i = i0; i < W && (X[i] + X[i + 1]) / 2 < r[2]; i++) M[j * W + i] = 0; }
  // za wąskie paski nie są trawnikiem
  for (let raz = 0; raz < 2; raz++) {
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (!M[j * W + i] || (i && M[j * W + i - 1])) continue; let k = i; while (k < W && M[j * W + k]) k++; if (X[k] - X[i] < P.waski) for (let q = i; q < k; q++) M[j * W + q] = 0; }
    for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) { if (!M[j * W + i] || (j && M[(j - 1) * W + i])) continue; let k = j; while (k < H && M[k * W + i]) k++; if (Y[k] - Y[j] < P.waski) for (let q = j; q < k; q++) M[q * W + i] = 0; }
  }
  const nr = new Int16Array(W * H), out = [];
  for (let s = 0; s < W * H; s++) {
    if (!M[s] || nr[s]) continue;
    const n = out.length + 1, w = [s], o = { pole: 0, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, pierscienie: [] }; nr[s] = n;
    for (let q = 0; q < w.length; q++) {
      const i = w[q] % W, j = (w[q] - i) / W; o.pole += (X[i + 1] - X[i]) * (Y[j + 1] - Y[j]); o.x0 = Math.min(o.x0, X[i]); o.x1 = Math.max(o.x1, X[i + 1]); o.y0 = Math.min(o.y0, Y[j]); o.y1 = Math.max(o.y1, Y[j + 1]);
      if (i && M[w[q] - 1] && !nr[w[q] - 1]) { nr[w[q] - 1] = n; w.push(w[q] - 1); } if (i < W - 1 && M[w[q] + 1] && !nr[w[q] + 1]) { nr[w[q] + 1] = n; w.push(w[q] + 1); }
      if (j && M[w[q] - W] && !nr[w[q] - W]) { nr[w[q] - W] = n; w.push(w[q] - W); } if (j < H - 1 && M[w[q] + W] && !nr[w[q] + W]) { nr[w[q] + W] = n; w.push(w[q] + W); }
    }
    out.push(o);
    // krawędzie z trawą po lewej: w prawo dołem, w górę prawym bokiem, w lewo górą, w dół lewym
    const jest = (i, j) => i >= 0 && j >= 0 && i < W && j < H && nr[j * W + i] === n, E = new Map(), kr = (a, b, c, d) => { const k = b * (W + 1) + a, l = E.get(k); if (l) l.push([a, b, c, d]); else E.set(k, [[a, b, c, d]]); };
    for (const k of w) { const i = k % W, j = (k - i) / W; if (!jest(i, j - 1)) kr(i, j, i + 1, j); if (!jest(i + 1, j)) kr(i + 1, j, i + 1, j + 1); if (!jest(i, j + 1)) kr(i + 1, j + 1, i, j + 1); if (!jest(i - 1, j)) kr(i, j + 1, i, j); }
    for (const [, l] of E) while (l.length) {
      let e = l.pop(); const start = e, C = [];
      do { C.push(e); const N = E.get(e[3] * (W + 1) + e[2]); if (!N?.length) break;
        // na styku dwóch narożników skręca w lewo, więc pierścień nie przecina sam siebie
        const lewo = N.findIndex((q) => (e[2] - e[0]) * (q[3] - q[1]) - (e[3] - e[1]) * (q[2] - q[0]) > 0); e = N.splice(lewo < 0 ? 0 : lewo, 1)[0]; } while (e && (e[0] !== start[0] || e[1] !== start[1]));
      if (e && e !== start) l.push(e);
      const p = []; for (let q = 0; q < C.length; q++) { const a = C[(q + C.length - 1) % C.length], b = C[q]; if ((a[2] - a[0] !== 0) !== (b[2] - b[0] !== 0)) p.push([X[b[0]], Y[b[1]]]); }
      if (p.length >= 4) o.pierscienie.push(p);
    }
  }
  return out.filter((o) => o.pole >= P.trawnikOd);
}
/** Narożniki pierścienia ścięte łukiem o promieniu do `r`. */
function zaokraglij(p, r) {
  const out = [], n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], la = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]), lb = Math.abs(c[0] - b[0]) + Math.abs(c[1] - b[1]), t = Math.min(r, 0.45 * la, 0.45 * lb);
    if (t < 0.12) { out.push(b); continue; }
    const ux = (a[0] - b[0]) / la, uy = (a[1] - b[1]) / la, vx = (c[0] - b[0]) / lb, vy = (c[1] - b[1]) / lb;
    for (const k of [0, 1, 2]) { const f = (k * Math.PI) / 4, s = 1 - Math.sin(f), q = 1 - Math.cos(f); out.push([b[0] + (ux * s + vx * q) * t, b[1] + (uy * s + vy * q) * t]); }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ układ podwórka

/** Domy, które mają podwórko: numer modelu → tabela brył albo null. */
export const rzutDzialki = (model) => PODWORKA_MODELI[model] || null;

/** Raster zajętości z sumami: czy prostokąt jest wolny, odpowiada od razu (miejsca szuka się po całej działce). */
class Wolne {
  constructor(K, B) { this.h = 0.5; this.x0 = K[0]; this.y0 = K[1]; this.W = Math.ceil((K[2] - K[0]) / this.h); this.H = Math.ceil((K[3] - K[1]) / this.h); this.m = new Uint8Array(this.W * this.H); this.s = new Int32Array((this.W + 1) * (this.H + 1)); for (const r of B) this.zajmij(r, false); this.sumuj(); }
  zakres(r) { const { h, x0, y0, W, H } = this, c = (v, n) => Math.max(0, Math.min(n, v)); return [c(Math.floor((r[0] - x0) / h + 0.01), W), c(Math.floor((r[1] - y0) / h + 0.01), H), c(Math.ceil((r[2] - x0) / h - 0.01), W), c(Math.ceil((r[3] - y0) / h - 0.01), H)]; }
  zajmij(r, licz = true) { const [a, b, c, d] = this.zakres(r); for (let j = b; j < d; j++) this.m.fill(1, j * this.W + a, j * this.W + c); if (licz) this.sumuj(); }
  sumuj() { const { W, H, m, s } = this, w = W + 1; for (let j = 0; j < H; j++) { let a = 0; for (let i = 0; i < W; i++) { a += m[j * W + i]; s[(j + 1) * w + i + 1] = s[j * w + i + 1] + a; } } }
  wolny(x0, y0, x1, y1) { const [a, b, c, d] = this.zakres([x0, y0, x1, y1]), w = this.W + 1, { s } = this; return s[d * w + c] - s[b * w + c] - s[d * w + a] + s[b * w + a] === 0; }
}
/** Ile metrów można iść z punktu w kierunku osi, zanim zacznie się któryś prostokąt; bez nich — do krawędzi ramki `K`. */
function ileWolnego(x, y, dx, dy, B, K) {
  let t = dx > 0 ? K[2] - x : dx < 0 ? x - K[0] : dy > 0 ? K[3] - y : y - K[1];
  for (const r of B) { if (dx ? y <= r[1] || y >= r[3] : x <= r[0] || x >= r[2]) continue; const q = dx > 0 ? r[0] - x : dx < 0 ? x - r[2] : dy > 0 ? r[1] - y : y - r[3]; if (q > -0.01 && q < t) t = q; }
  return Math.max(0, t);
}
/** Dojście szerokie na `szer` od punktu na `t` metrów w kierunku osi. */
const pasek = (x, y, dx, dy, t, szer) => (dx ? [Math.min(x, x + dx * t), y - szer / 2, Math.max(x, x + dx * t), y + szer / 2] : [x - szer / 2, Math.min(y, y + dy * t), x + szer / 2, Math.max(y, y + dy * t)]);

/**
 * UKŁAD podwórka w metrach domu, w kilku krokach (`yield`), wynik przez `return`. `M` — `rzutDzialki`, `wejscia` — [{ x, y, nx, ny, auto }] na krawędzi działki (normalna na zewnątrz), `ziarno` — liczba
 * całkowita. Zwraca { trawniki, dojscia, miejsca: [{ rodzaj, x, y, r | L, W, kat, r4 }], drzewa, krzewy, rabaty, ławki i lampy w `meble` } albo null, gdy
 * wolnego betonu jest za mało.
 */
export function* krokiUkladu(M, { dl, gl, wejscia = [], ziarno = 1, gatunki = null }) {
  const los = (a, b = 0) => h01(ziarno, a, b), hx = dl / 2, hy = gl / 2, dzialka = [-hx, -hy, hx, hy], K = powieksz(dzialka, -P.obrzeze);
  // beton bliżej niż opaska od ściany nie liczy się do podwórka
  { let wolne = 0; for (const o of trawnikiPodworka(K, [...M.b, ...M.p].map((r) => powieksz(r, P.przyWejsciu)))) wolne += o.pole; if (wolne < P.najmniej) return null; }
  // — CHODNIKI: od furtki i bramy do domu, od każdych drzwi prosto przed siebie; ściana, do której dochodzą, dostaje chodnik wzdłuż całej długości
  const boki = M.b.map(() => [0, 0, 0, 0]), dojscia = [], bok = (dx, dy) => (dx > 0 ? 0 : dx < 0 ? 2 : dy > 0 ? 1 : 3);
  /** Bok bryły, przy którym leży punkt (`dx`, `dy` — kierunek ku ścianie): dostaje chodnik. */
  const przyScianie = (x, y, dx, dy) => { const s = bok(dx, dy); M.b.forEach((r, i) => { const wzdluz = dx ? y > r[1] - 0.6 && y < r[3] + 0.6 : x > r[0] - 0.6 && x < r[2] + 0.6; if (wzdluz && Math.abs((dx ? x : y) - r[s]) < 1.1) boki[i][s] = 1; }); };
  const dodaj = (r, odstep) => {
    if (Math.max(r[2] - r[0], r[3] - r[1]) < 1.2) return false;
    const pion = r[3] - r[1] > r[2] - r[0], s = pion ? (r[0] + r[2]) / 2 : (r[1] + r[3]) / 2;
    if (odstep && dojscia.some((q) => (q[3] - q[1] > q[2] - q[0]) === pion && Math.abs((pion ? (q[0] + q[2]) / 2 : (q[1] + q[3]) / 2) - s) < odstep && (pion ? q[1] < r[3] && q[3] > r[1] : q[0] < r[2] && q[2] > r[0]))) return false;
    dojscia.push(r); return true;
  };
  const idz = (x, y, dx, dy, szer, odstep) => { const t = ileWolnego(x, y, dx, dy, M.b, dzialka); if (!dodaj(pasek(x, y, dx, dy, t, szer), odstep)) return false; przyScianie(x + dx * t, y + dy * t, dx, dy); return true; };
  for (const w of wejscia) { const dx = -Math.round(w.nx), dy = -Math.round(w.ny); if (Math.abs(dx) + Math.abs(dy) === 1) idz(w.x, w.y, dx, dy, w.auto ? P.dojazd : P.dojscie, 0); }
  for (const [x, y, nx, ny] of M.d) { przyScianie(x, y, -nx, -ny); if (dojscia.length < 10) idz(x + nx, y + ny, nx, ny, P.dojscie, 8); }
  const przeszkody = () => [...M.b.map((r, i) => r.map((v, s) => v + (s < 2 ? -1 : 1) * (boki[i][s] ? P.przyWejsciu : P.przySciana))), ...M.p.map((r) => powieksz(r, 2.6)), ...M.m.filter((r) => r[1] > -hy + 1.5 && r[3] < hy - 1.5).map((r) => powieksz(r, 0.6))];
  // długie trawniki i zamknięte dziedzińce dzieli najkrótsze przejście w poprzek, w okolicy środka
  for (let raz = 0; raz < 3; raz++) {
    let doszlo = false; const B = [...przeszkody(), ...dojscia];
    for (const [i, o] of trawnikiPodworka(K, B).entries()) {
      const w = o.x1 - o.x0, h = o.y1 - o.y0; if (Math.max(w, h) < P.bezPrzejscia || o.pole < 260) continue;
      const pion = w >= h, u0 = 0.5 + 0.24 * (los(11 + raz, i) - 0.5); let naj = null, wynik = 26;
      for (let k = 0; k < 15; k++) { const u = u0 + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 0.05, f = 0.12 + 0.76 * los(12 + raz, 32 * i + k), x = o.x0 + w * (pion ? u : f), y = o.y0 + h * (pion ? f : u); if (odNajblizszego(B, x, y) < 1.3) continue; const [ax, ay] = pion ? [0, 1] : [1, 0], t = ileWolnego(x, y, ax, ay, M.b, dzialka) + ileWolnego(x, y, -ax, -ay, M.b, dzialka), s = t + 30 * Math.abs(u - u0); if (s < wynik) { wynik = s; naj = [x, y, ax, ay]; } }
      if (!naj) continue;
      const [x, y, ax, ay] = naj, a = ileWolnego(x, y, ax, ay, M.b, dzialka), b = ileWolnego(x, y, -ax, -ay, M.b, dzialka);
      if (dodaj(pasek(x - ax * b, y - ay * b, ax, ay, a + b, P.przejscie), 9)) { przyScianie(x + ax * a, y + ay * a, ax, ay); przyScianie(x - ax * b, y - ay * b, -ax, -ay); doszlo = true; }
    }
    if (!doszlo) break;
  }
  yield;
  // — MIEJSCA: boisko, plac zabaw, ogród, plac z rzeźbą; potem kąciki
  const S = przeszkody(), zajete = [...S, ...dojscia], G = new Wolne(K, zajete), miejsca = [];
  let pole = 0; for (const o of trawnikiPodworka(K, zajete)) pole += o.pole;
  const wstaw = (rodzaj, w, h, dane, nr) => {
    let naj = null, wynik = Infinity; const a = w / 2 + 0.55, b = h / 2 + 0.55;
    for (let x = K[0] + a; x <= K[2] - a + 1e-6; x += 1.5) for (let y = K[1] + b; y <= K[3] - b + 1e-6; y += 1.5) {
      if (!G.wolny(x - a, y - b, x + a, y + b)) continue;
      // blisko dojścia, dalej od innych miejsc i nie zawsze w tym samym rogu
      let d = 0; for (const e of [1, 2.5, 4.5, 7]) { if (!G.wolny(x - a - e, y - b - e, x + a + e, y + b + e)) break; d = e; }
      let s = d + 5 * h01(ziarno + nr, Math.round(x * 2), Math.round(y * 2)); for (const m of miejsca) s += 20 / (3 + Math.abs(m.x - x) + Math.abs(m.y - y));
      if (s < wynik) { wynik = s; naj = [x, y]; }
    }
    if (!naj) return false;
    const [x, y] = naj, r = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
    // najkrótsze dojście do chodnika; do samej ściany tylko, gdy inaczej się nie da
    let kier = null, t = Infinity, kara = Infinity; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const sx = x + dx * w / 2, sy = y + dy * h / 2, q = ileWolnego(sx, sy, dx, dy, zajete, dzialka), s = q + (ileWolnego(sx, sy, dx, dy, dojscia, dzialka) > q + 0.01 && ileWolnego(sx, sy, dx, dy, M.b, dzialka) < q + 1 ? 12 : 0); if (s < kara) { kara = s; t = q; kier = [dx, dy]; } }
    zajete.push(r); G.zajmij(r, false); if (t > 0.05) { const L = pasek(x + kier[0] * (w / 2 - 0.3), y + kier[1] * (h / 2 - 0.3), kier[0], kier[1], t + 0.5, P.przejscie); zajete.push(L); dojscia.push(L); G.zajmij(L, false); }
    G.sumuj(); miejsca.push({ rodzaj, x, y, ...dane, r4: r, wejscie: Math.atan2(kier[1], kier[0]) });
    return true;
  };
  const ile = pole < 450 ? 1 : pole < 1300 ? 2 : pole < 2700 ? 3 : 4, kolejnosc = pole > 1500 && los(21) < 0.62 ? ['boisko', 'zabawa', 'ogrod', 'plac'] : los(22) < 0.6 ? ['zabawa', 'ogrod', 'plac', 'boisko'] : ['zabawa', 'plac', 'ogrod', 'boisko'];
  let nr = 100;
  for (const rodzaj of kolejnosc) {
    if (miejsca.length >= ile) break;
    nr += 37;
    if (rodzaj === 'boisko') { let ok = false; for (const [L, W] of [[20, 11], [16, 9]]) for (const kat of los(23) < 0.5 ? [0, 1] : [1, 0]) if (!ok) ok = wstaw('boisko', (kat ? W : L) + 3, (kat ? L : W) + 3, { L, W, kat: kat ? Math.PI / 2 : 0 }, nr); continue; }
    for (const r of rodzaj === 'zabawa' ? [7.2, 6, 4.2] : rodzaj === 'ogrod' ? [6, 5.2] : [7, 5.5]) if (wstaw(r < 4.5 ? 'zabawa_mala' : rodzaj, 2 * r + 1.2, 2 * r + 1.2, { r }, nr)) break;
  }
  const KAC = [['skwer', 2.8], ['stolik', 2.7], ['ogrodek', 3.1], ['pomnik', 3.2], ['skwer', 2.8], ['stolik', 2.7]], od = Math.floor(los(31) * KAC.length);
  for (let k = 0; k < Math.min(4, Math.round(pole / 560)); k++) { const [rodzaj, r] = KAC[(od + k) % KAC.length]; wstaw(rodzaj, 2 * r, 2 * r, { r }, 400 + 41 * k); }

  yield;
  // — ZIELEŃ
  const trawniki = trawnikiPodworka(K, zajete), drzewa = [], krzewy = [], rabaty = [], meble = [], duze = miejsca.filter((m) => m.rodzaj === 'boisko' || m.rodzaj === 'zabawa').map((m) => m.r4), dom = [...M.b, ...M.p, ...M.w];
  /** Punkt na trawniku: za wąskie skrawki między chodnikami zostają betonem i nic na nich nie rośnie. */
  const naTrawie = (x, y) => { for (const o of trawniki) { if (x < o.x0 || x > o.x1 || y < o.y0 || y > o.y1) continue; let w = false; for (const p of o.pierscienie) for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < p[i][0] + ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1])) w = !w; if (w) return true; } return false; };
  /** Odległość do brzegu trawnika; poza trawą 0. */
  const wolna = (x, y) => { if (x < K[0] || x > K[2] || y < K[1] || y > K[3]) return 0; const d = Math.min(x - K[0], K[2] - x, y - K[1], K[3] - y, odNajblizszego(zajete, x, y)); return d > 0.25 && naTrawie(x, y) ? d : 0; }, odDomu = (x, y) => odNajblizszego(dom, x, y), daleko = (L, x, y, r) => { for (const q of L) if ((q.x - x) ** 2 + (q.y - y) ** 2 < r * r) return false; return true; };
  let trawy = 0; for (const o of trawniki) trawy += o.pole;
  const pien = (x, y, i, odstep = P.odPnia) => {
    if (wolna(x, y) < P.odBrzegu || !daleko(drzewa, x, y, odstep) || odNajblizszego(duze, x, y) < P.odMiejsca) return false;
    const d = odDomu(x, y); if (d < P.odSciany) return false;
    drzewa.push({ x, y, i, korona: Math.min(P.korona, d - 0.2) }); return true;
  };
  // aleja: przy najdłuższym dojściu drzewa stoją równo po obu stronach
  const dlugosc = (r) => Math.max(r[2] - r[0], r[3] - r[1]), aleja = los(42) < 0.6 ? dojscia.reduce((a, r) => (!a || dlugosc(r) > dlugosc(a) ? r : a), null) : null;
  if (aleja && dlugosc(aleja) > 15) { const pion = aleja[3] - aleja[1] > aleja[2] - aleja[0], w = (pion ? aleja[2] - aleja[0] : aleja[3] - aleja[1]) / 2 + 1.4, sr = pion ? (aleja[0] + aleja[2]) / 2 : (aleja[1] + aleja[3]) / 2; for (let s = 3.5; s < dlugosc(aleja) - 3; s += 6) for (const zn of [-1, 1]) pien(pion ? sr + zn * w : aleja[0] + s, pion ? aleja[1] + s : sr + zn * w, 900 + drzewa.length); }
  const punkt = (a, q) => [K[0] + (K[2] - K[0]) * los(a, q), K[1] + (K[3] - K[1]) * los(a + 1, q)], kepy = [], chce = Math.max(2, Math.round(trawy / P.kepa));
  for (let q = 0; q < 220 && kepy.length < chce; q++) {
    const [x, y] = punkt(51, q); if (wolna(x, y) < 1.4 || odDomu(x, y) < P.odSciany || kepy.some((k) => (k[0] - x) ** 2 + (k[1] - y) ** 2 < 81)) continue;
    kepy.push([x, y]); const n = 3 + Math.floor(los(53, q) * 3), a0 = los(54, q) * 6.283; let stoi = 0;
    for (let k = 0; k < n + 5 && stoi < n; k++) { const r = k ? 1.5 + 1.35 * Math.sqrt(k) + los(55, 16 * q + k) : 0, a = a0 + 2.4 * k; if (pien(x + r * Math.cos(a), y + r * Math.sin(a), 16 * q + k)) stoi++; }
    for (let k = 0; k < 8; k++) { const r = 2.6 + 2.6 * los(56, 16 * q + k), a = a0 + 1.1 + 0.9 * k, px = x + r * Math.cos(a), py = y + r * Math.sin(a); if (wolna(px, py) > 0.95 && odDomu(px, py) > 1.4 && daleko(drzewa, px, py, 1.3) && daleko(krzewy, px, py, 1.2)) krzewy.push({ x: px, y: py, i: 16 * q + k, maly: los(57, 16 * q + k) < 0.4 }); }
  }
  // drzewa pojedyncze tam, gdzie dalej jest goła trawa
  for (let q = 0; q < 260 && drzewa.length < trawy / P.drzewo; q++) { const [x, y] = punkt(58, q); pien(x, y, 2000 + q, 6.2); }
  for (let q = 0; q < 260 && rabaty.length < trawy / P.rabata; q++) {
    const [x, y] = punkt(61, q), r = 1 + 0.6 * los(63, q), d = wolna(x, y);
    if (d > r + 0.2 && d < r + 1.9 && daleko(rabaty, x, y, 6) && daleko(drzewa, x, y, r + 0.7) && daleko(krzewy, x, y, r + 0.9)) rabaty.push({ x, y, r, i: q });
  }
  // — ŁAWKI, LAMPY i KOSZE wzdłuż dojść, na trawniku tuż za krawężnikiem
  const stoi = (x, y, r) => wolna(x, y) > 0.3 && daleko(drzewa, x, y, r + 0.5) && daleko(krzewy, x, y, r + 0.9) && daleko(rabaty, x, y, r + 1.6) && daleko(meble, x, y, r + 1);
  for (const [i, r] of dojscia.entries()) {
    const pion = r[3] - r[1] > r[2] - r[0], L = dlugosc(r), w = (pion ? r[2] - r[0] : r[3] - r[1]) / 2, sr = pion ? (r[0] + r[2]) / 2 : (r[1] + r[3]) / 2; if (L < 6) continue;
    const n = Math.max(1, Math.round(L / 7));
    for (let k = 0; k < n; k++) {
      const co = (k + Math.floor(los(71, i) * 2)) & 1 ? 'lampa_niska' : 'lawka';
      // zajęte miejsce: spróbuj po drugiej stronie dojścia
      for (const zn of (k + i) & 1 ? [1, -1] : [-1, 1]) {
        const s = (k + 0.5) * L / n, b = w + (co === 'lawka' ? 0.65 : 0.4), x = pion ? sr + zn * b : r[0] + s, y = pion ? r[1] + s : sr + zn * b, kat = pion ? (zn > 0 ? Math.PI : 0) : -zn * Math.PI / 2;
        if (!stoi(x, y, co === 'lawka' ? 1 : 0.2)) continue;
        meble.push({ rodzina: co, x, y, kat, i: 32 * i + k }); if (co === 'lawka' && !(k % 3)) { const kx = pion ? x : x + 1.6, ky = pion ? y + 1.6 : y; if (stoi(kx, ky, 0.05)) meble.push({ rodzina: 'kosz', x: kx, y: ky, kat, i: 32 * i + k + 900 }); }
        break;
      }
    }
  }
  return { pole, trawy, trawniki, dojscia, miejsca, drzewa, krzewy, rabaty, meble, gatunek: gatunki && gatunekObszaru(gatunki, los(41)) };
}
/** Układ podwórka od razu (`krokiUkladu`). */
export function ukladPodworka(M, o) { const g = krokiUkladu(M, o); let r = g.next(); while (!r.done) r = g.next(); return r.value; }

// ------------------------------------------------------------------------------------------------ na mieście

/** Dom → świat: { pt(x, y) → [x, y], kat(x) → obrót wokół pionu, krok — najdłuższa część krawędzi [m] }. */
function naSwiat(b) {
  const kappa = b.luk ? b.luk.kappa || 0 : 0, g = { x: b.x, y: b.y, obrot: b.obrot, kappa, yF: b.luk ? b.luk.yF : -b.gl / 2 };
  return { pt: (x, y) => wygnijDoSwiata(x, y, g, [0, 0]), kat: (x) => b.obrot + kappa * x, krok: Math.abs(kappa) > 1e-4 ? 4 : Infinity };
}
/** Pierścień z punktami co najwyżej `krok` m wzdłuż frontu (łuk domu giętego). */
function gesty(p, krok) {
  if (krok === Infinity) return p;
  const out = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / krok)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  return out;
}
/** Kierunki od wierzchołków pierścienia w głąb trawnika (trawa po lewej od obrysu), w narożnikach wydłużone tak, żeby odsunięty bok był równoległy. */
const doSrodka = (p) => { const n = p.length; return p.map((a, i) => { const b = p[(i + 1) % n], c = p[(i + n - 1) % n], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(a[0] - c[0], a[1] - c[1]) || 1, nx = -(b[1] - a[1]) / l1 - (a[1] - c[1]) / l2, ny = (b[0] - a[0]) / l1 + (a[0] - c[0]) / l2, l = nx * nx + ny * ny || 1; return [2 * nx / l, 2 * ny / l]; }); };
/** Trawnik z krawężnikiem na betonie leżącym na wysokości `z`; `luk` — promień narożników. */
function polozTrawnik(B, S, pierscienie, z, luk = P.naroznik) {
  const r = pierscienie.map((p) => gesty(luk ? zaokraglij(p, luk) : p, S.krok)), w = r.map((p) => p.map(([x, y]) => S.pt(x, y))), T = trojkatyPierscieni(w), lok = r.flat(), zt = z + P.trawnik, zk = z + P.kraweznik;
  B.zacznij('grunt', w[0][0][0], w[0][0][1]).pedzel(R.trawnik, null, 1);
  const v = []; for (let i = 0; i < lok.length; i++) v.push(B.v(T.pozycje[2 * i], T.pozycje[2 * i + 1], zt, 0, 0, 1, lok[i][0], lok[i][1]));
  for (let i = 0; i < T.indeksy.length; i += 3) B.t(v[T.indeksy[i]], v[T.indeksy[i + 1]], v[T.indeksy[i + 2]]);
  // pas przy krawężniku: ten sam trawnik, tylko `t` mówi, jak daleko do krawężnika, i stąd bierze się ciemniejszy brzeg (`src/3d/miasto/trawnik.tsl.js`)
  B.zacznij('grunt', w[0][0][0], w[0][0][1]).pedzel(R.trawnik, null, 2);
  for (const p of r) {
    const N = doSrodka(p), G = [P.grubosc - 0.01, P.grubosc + P.brzeg].map((d, k) => p.map(([x, y], i) => { const u = x + N[i][0] * d, q = S.pt(u, y + N[i][1] * d); return B.v(q[0], q[1], zt + 0.006, 0, 0, 1, u, k * P.brzeg); }));
    for (let i = 0; i < p.length; i++) { const k = (i + 1) % p.length; B.t(G[0][i], G[0][k], G[1][k]); B.t(G[0][i], G[1][k], G[1][i]); }
  }
  // krawężnik: lico od betonu i wierzch, trawa po lewej od kierunku obrysu
  B.zacznij('grunt', w[0][0][0], w[0][0][1]).pedzel(R.kraweznik);
  for (const p of w) {
    const n = p.length, N = doSrodka(p);
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n, a = p[i], b = p[k], g = P.grubosc; B.sciana(a[0], a[1], b[0], b[1], z - 0.03, zk, z - 0.03, zk, -1);
      B.quadPoziomy([a, b, [b[0] + N[k][0] * g, b[1] + N[k][1] * g], [a[0] + N[i][0] * g, a[1] + N[i][1] * g]], zk);
    }
  }
  return T.indeksy.length / 3;
}
const kolko = (B, S, x, y, r, rodzaj, z, noc, n = 40) => {
  const s = S.pt(x, y), O = [], UV = []; for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n, u = r * Math.cos(a), v = r * Math.sin(a); O.push(S.pt(x + u, y + v)); UV.push([u, v]); }
  B.zacznij('grunt', s[0], s[1]).pedzel(rodzaj, noc ? [noc[0], noc[1], noc[2], -r / 0.75] : null, r).wachlarz(s[0], s[1], z, O, true, [0, 0], UV);
};

/**
 * PODWÓRKO domu na mieście: nawierzchnie idą do bufora `B` (wysokość gotowa), a zwracane propy mają `z` nad betonem działki i pole `dom`. `z` — wysokość
 * betonu, `katalog` i `gatunki` — jak w `wypelnieniaMiasta`, `rabaty` — promień modelu rabaty (0: wzór gruntu).
 */
export function polozPodworko(B, b, U, { z, ziarno = 1, katalog = null, gatunki = null, rabaty = 0 }) {
  const S = naSwiat(b), propy = [], zp = z + P.nawierzchnia, r2 = (v) => Math.round(v * 100) / 100;
  /** `nad` — wysokość nad betonem. */
  const prop = (p, nad) => { const [x, y] = S.pt(p.x, p.y); propy.push({ ...p, x: r2(x), y: r2(y), z: nad, kat: (p.kat || 0) + S.kat(p.x), skala: p.skala ?? 1, ziarno: p.ziarno ?? 0.5, dom: b.id }); };
  for (const o of U.trawniki) if (o.pierscienie.length) polozTrawnik(B, S, o.pierscienie, z);
  const trawa = WYPELNIENIA.z.trawnik, noc = WYPELNIENIA.noc;
  for (const [i, m] of U.miejsca.entries()) {
    const zs = ziarno + 131 * i; let lista;
    if (m.rodzaj === 'boisko') {
      const c = Math.cos(m.kat), s = Math.sin(m.kat), rog = [[-m.L / 2, -m.W / 2], [m.L / 2, -m.W / 2], [m.L / 2, m.W / 2], [-m.L / 2, m.W / 2]], q = S.pt(m.x, m.y);
      B.zacznij('grunt', q[0], q[1]).pedzel(R.boisko, [...noc.boisko, -Math.sqrt(m.L * m.L + m.W * m.W) / 1.5], Math.round(m.L) + m.W / 100).quadPoziomy(rog.map(([u, v]) => S.pt(m.x + u * c - v * s, m.y + u * s + v * c)), zp, rog.map((k) => k[0]), rog.map((k) => k[1]));
      lista = propyBoiska(m.x, m.y, m.L, m.W, m.kat, zs, katalog, P.nawierzchnia);
    } else if (m.rodzaj === 'zabawa') { kolko(B, S, m.x, m.y, m.r, R.plac_zabaw, zp, noc.zabawa); lista = propyPlacuZabaw(m.x, m.y, m.r, zs, katalog, P.nawierzchnia); }
    else if (m.rodzaj === 'ogrod') { kolko(B, S, m.x, m.y, m.r, R.plac_kamien, zp, noc.ogrod); lista = propyOgrodu(m.x, m.y, m.r, zs, katalog, P.nawierzchnia); }
    else if (m.rodzaj === 'plac') { kolko(B, S, m.x, m.y, m.r, R.plac_kamien, zp, noc.plac); lista = propyPlacu(m.x, m.y, m.r, zs, katalog, P.nawierzchnia); }
    else { if (m.rodzaj === 'zabawa_mala') kolko(B, S, m.x, m.y, m.r, R.plac_zabaw, zp, noc.zabawa, 24); else if (m.rodzaj === 'pomnik') kolko(B, S, m.x, m.y, m.r, R.plac_kamien, zp, noc.kacik, 24); lista = propyKacika(m.rodzaj, m.x, m.y, m.r, m.wejscie, zs, katalog, P.nawierzchnia); }
    // to, co zestaw stawia „na trawie” za obręczą, stoi tu na betonie placyku
    for (const p of lista) prop(p, p.z === trawa ? 0 : p.z);
  }
  const G = gatunki, dodajDrzewo = (t, gat, a, korona) => { const d = drzewoGatunku(G, gat, h01(ziarno, a, t.i), h01(ziarno, a + 1, t.i), LASY, korona); prop({ rodzina: 'las', gatunek: d.gatunek, wariant: d.wariant, x: t.x, y: t.y, kat: 6.283 * h01(ziarno, a + 2, t.i), skala: d.skala, ziarno: h01(ziarno, a + 3, t.i) }, P.trawnik - 0.02); };
  if (G) {
    for (const t of U.drzewa) dodajDrzewo(t, h01(ziarno, 81, t.i) < LASY.miasto.domieszka ? gatunekObszaru(G, h01(ziarno, 82, t.i)) : U.gatunek, 83, t.korona);
    for (const t of U.krzewy) dodajDrzewo(t, t.maly ? 'podszyt' : 'krzew', 88, 1.5);
  } else for (const t of U.drzewa) prop({ rodzina: 'drzewo', wariant: 1 + (t.i % 3), x: t.x, y: t.y, kat: t.i, skala: 0.9 }, P.trawnik);
  for (const q of U.rabaty) {
    const motyw = Math.floor(h01(ziarno, 91, q.i) * 4);
    if (rabaty) prop({ rodzina: 'rabata', wariant: motyw + 1, x: q.x, y: q.y, kat: 6.283 * h01(ziarno, 92, q.i), skala: q.r / rabaty, ziarno: h01(ziarno, 93, q.i) }, P.trawnik); else kolko(B, S, q.x, q.y, q.r, R.rabata, z + P.trawnik + 0.008, null, 16);
  }
  for (const q of U.meble) prop({ rodzina: q.rodzina, wariant: 0, x: q.x, y: q.y, kat: q.kat, ziarno: h01(ziarno, 95, q.i) }, P.trawnik);
  return propy;
}

/** Przedziały ściany `strona` domu, w których `f(x, y, nx, ny)` jest prawdą: [[u0, u1]] w metrach od środka ściany (w układzie domu), próbki co `co` m. */
function przedzialy(b, strona, f, co = 1.5) {
  const L = strona < 2 ? b.dl : b.gl, n = Math.max(2, Math.round(L / co)), out = []; let od = null;
  for (let i = 0; i <= n; i++) { const jest = i < n && f(...naScianie(b, strona, (2 * (i + 0.5)) / n - 1)); if (jest && od === null) od = i; if (!jest && od !== null) { out.push([(od / n - 0.5) * L, (i / n - 0.5) * L]); od = null; } }
  return out;
}
/** Punkt na działce: `u` wzdłuż ściany `strona` od jej środka, `w` w głąb działki. */
const odSciany = (b, strona, u, w) => { const hx = b.dl / 2, hy = b.gl / 2; return strona === 0 ? [u, -hy + w] : strona === 1 ? [u, hy - w] : strona === 2 ? [-hx + w, u] : [hx - w, u]; };

/** Szklana balustrada na krawędzi podwórka wszędzie tam, gdzie grunt obok leży niżej. `obok(x, y)` — wysokość za krawędzią, `otwory` — wejścia w świecie. */
export function balustrada(b, { z, obok, otwory = [], ziarno = 1 }) {
  const S = naSwiat(b), Q = P.balustrada, propy = [];
  for (let strona = 0; strona < 4; strona++) for (const [a, c] of przedzialy(b, strona, (x, y, nx, ny) => z - obok(x + nx * 0.6, y + ny * 0.6) > Q.od && !otwory.some((o) => Math.abs((o.x - x) * nx + (o.y - y) * ny) < 0.6 && (o.x - x) ** 2 + (o.y - y) ** 2 < (o.pol + 0.6) ** 2))) {
    const n = Math.floor((c - a) / Q.modul + 0.35); for (let k = 0; k < n; k++) { const p = odSciany(b, strona, (a + c) / 2 + (k - (n - 1) / 2) * Q.modul, Q.odKrawedzi), [x, y] = S.pt(p[0], p[1]); propy.push({ rodzina: 'barierka', wariant: 1, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, z: 0, kat: S.kat(p[0]) + (strona < 2 ? Math.PI / 2 : 0), skala: 1, ziarno: h01(ziarno, strona, k), dom: b.id }); }
  }
  return propy;
}
/**
 * PAS ZIELENI przy murze oporowym małej działki: trawa z krawężnikiem i krzewy między domem a murem, tylko z tyłu i z boków. `gora(x, y)` — o ile grunt za
 * krawędzią działki leży wyżej niż taras. Zwraca propy jak `polozPodworko`.
 */
export function pasPrzyMurze(B, b, M, { z, gora, otwory = [], ziarno = 1, gatunki = null }) {
  const S = naSwiat(b), Q = P.pas, propy = [];
  for (const strona of [1, 2, 3]) {
    const wzdluz = strona < 2 ? 0 : 1, hx = b.dl / 2, hy = b.gl / 2;
    // ile miejsca do ściany w tym miejscu krawędzi
    const luz = (u) => { let d = 99; for (const r of M.b) if (u > r[wzdluz] - 0.4 && u < r[wzdluz + 2] + 0.4) d = Math.min(d, strona === 1 ? hy - r[3] : strona === 2 ? r[0] + hx : hx - r[2]); return d; };
    for (const [a, c] of przedzialy(b, strona, (x, y, nx, ny) => gora(x + nx * 0.4, y + ny * 0.4) > Q.odMuru && !otwory.some((o) => (o.x - x) ** 2 + (o.y - y) ** 2 < (o.pol + 1.4) ** 2), 1.5)) {
      let od = a; const n = Math.max(1, Math.round((c - a) / 0.75)), szer = (i) => Math.min(Q.szer, luz(a + (i + 0.5) * (c - a) / n) - Q.odSciany - Q.odKrawedzi); let w = szer(0);
      for (let i = 1; i <= n; i++) {
        const s = i < n ? szer(i) : -1; if (i < n && Math.abs(s - w) < 0.25) { w = Math.min(w, s); continue; }
        const e = a + i * (c - a) / n;
        if (w >= Q.najmniej && e - od > 2) {
          const A = odSciany(b, strona, od + 0.15, Q.odKrawedzi), C = odSciany(b, strona, e - 0.15, Q.odKrawedzi + w), r = [Math.min(A[0], C[0]), Math.min(A[1], C[1]), Math.max(A[0], C[0]), Math.max(A[1], C[1])];
          polozTrawnik(B, S, [[[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]], z, 0);
          if (gatunki) for (let u = od + 1.1, k = 0; u < e - 0.9; u += Q.krzew * (0.75 + 0.5 * h01(ziarno, strona * 64 + k, Math.round(od * 4))), k++) { const g = h01(ziarno, strona, Math.round(u * 8)), p = odSciany(b, strona, u, Q.odKrawedzi + w * (0.4 + 0.2 * g)), d = drzewoGatunku(gatunki, g < 0.62 ? 'krzew' : 'podszyt', g * 7.3 % 1, g * 3.1 % 1, LASY, 0.95), [x, y] = S.pt(p[0], p[1]); propy.push({ rodzina: 'las', gatunek: d.gatunek, wariant: d.wariant, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, z: P.trawnik - 0.02, kat: g * 37, skala: d.skala, ziarno: g, dom: b.id }); }
        }
        od = e; w = s;
      }
    }
  }
  return propy;
}
