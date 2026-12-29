// KWARTAŁ NA TARASACH: domy i ulice city buildera na stopniach i dachu kwartału miasta wojskowego (czysty, z ziarna). Bryła miasta zostaje, zmienia się to, co na niej stoi.
// Osie jak w `uklad.js`: x i y w metrach od `SRODEK_T`, z w górę od podstawy kwartału. Każdy poziom to osobne płaskie miasteczko buildera na swojej wysokości.
import { polSzerokosci } from '../cityBuilder/katalogBudowy.js';
import { zabudujStrefeBudowy } from '../cityBuilder/zabudowaBudowy.js';
import { kolo, naWielokaty, odsuniecie, pas, roznica, suma, wielokat } from '../cityPlan/ksztalty.js';
import { stopnieKwartalu } from '../ringSzeroki/miastoKwartal.js';
import { mniejRodzajow } from './uklad.js';

/** Kwartał po drugiej stronie alei, naprzeciw próbnej dzielnicy: pięć stopni i wieża na dachu. */
export const KWARTAL_T = 1097, SRODEK_T = Object.freeze([-2500, -63500]);
/**
 * PRZEKRÓJ TARASU [m od krawędzi]: balustrada i ścieżka do `promenada`, dalej ogrody i dom, oś ulicy na `ulica`, za nią drugi rząd domów i podwórka, a przed ścianą następnego stopnia pas `sciana`
 * na zieleń i dojazd. Taras ma 132 m.
 */
export const TARAS = Object.freeze({ promenada: 3, ulica: 57, sciana: 6, plac: 64, punkt: 30, zakret: 45 });
/** Dół: domy przed ścianą pierwszego stopnia [odstęp, głębokość] i oś ulicy przed nimi [m na zewnątrz od ściany]. */
export const DOL = Object.freeze({ odstep: 3, dom: 27, ulica: 46, brama: 70 });
const pol = polSzerokosci('ulica'), polA = polSzerokosci('aleja');

const powieksz = (P, d) => { let naj = null; for (const r of naWielokaty(odsuniecie(wielokat(P), -d), { tol: .15 })) if (!naj || pole(r.p) > pole(naj)) naj = r.p; return naj; };
/** Obrys odsunięty o `d` metrów do środka (ujemne: na zewnątrz), z narożami o promieniu co najmniej `R`. Obieg przeciwny do zegara. */
export function odsun(P, d, R = 0) { const w = R ? powieksz(powieksz(P, -d - R), R) : powieksz(P, -d); return poleZnak(w) < 0 ? w.slice().reverse() : w; }
/** Przecięcie prostej (punkt, kierunek) z obrysem najbliżej punktu `od`: { p, s }. */
function przetnij(P, o, k, od) { let naj = null; P.forEach((a, i) => { const b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], D = k[0] * ey - k[1] * ex; if (Math.abs(D) < 1e-9) return; const t = ((a[0] - o[0]) * ey - (a[1] - o[1]) * ex) / D, u = ((a[0] - o[0]) * k[1] - (a[1] - o[1]) * k[0]) / D; if (u < 0 || u > 1) return; const p = [o[0] + k[0] * t, o[1] + k[1] * t], d = Math.hypot(p[0] - od[0], p[1] - od[1]); if (!naj || d < naj.d) naj = { p, d, i }; }); return naj; }

/** Stopnie w osiach kwartału: [{ p, h0, h1 }]. */
export function stopnieTarasow(k) { return (k.stopnie ?? stopnieKwartalu(k)).map((s) => ({ h0: s.h0, h1: s.h1, p: s.p.map(([x, y]) => [x - SRODEK_T[0], y - SRODEK_T[1]]) })); }

/**
 * PIONY: miejsca, w których ludzie i auta zmieniają poziom. Każdy to prosta prostopadła do boku kwartału: na niej na każdym tarasie stoi winda przy ścianie, obok wjazd do tunelu,
 * a po drugiej stronie ulicy górna stacja windy z dołu. `bok` — punkt na krawędzi pierwszego stopnia, `ku` — kierunek w głąb kwartału.
 */
export function piony(st, wieza) {
  const P = st[0].p, w = []; const dodaj = (nazwa, o, ku) => { const q = przetnij(P, o, ku, [o[0] - ku[0] * 5000, o[1] - ku[1] * 5000]); if (q) w.push({ nazwa, bok: q.p, ku }); };
  dodaj('aleja', wieza, [-1, 0]); dodaj('północ', [wieza[0] + 60, wieza[1]], [0, -1]); dodaj('obwodnica', [wieza[0] - 40, wieza[1]], [.2, .98]); dodaj('zachód', [wieza[0], wieza[1] + 260], [1, 0]); dodaj('zachód 2', [wieza[0], wieza[1] - 620], [1, 0]); return w;
}

/** Siatka ulic na dachu: ulica dookoła, plac wokół wieży, dwie aleje z pasem zieleni na osi wieży i poprzeczne ulice. */
function uliceDachu(E, wieza, r) {
  const L = odsun(E, TARAS.ulica, TARAS.zakret), R = r + 48, D = [], [wx, wy] = wieza, tnij = (o, k, od) => przetnij(L, o, k, od).p, g = 235;
  for (const s of [-1, 1]) {
    D.push(['aleja', [[wx + s * g, wy], tnij([wx, wy], [1, 0], [wx + s * 3000, wy])]], ['aleja', [[wx, wy + s * g], tnij([wx, wy], [0, 1], [wx, wy + s * 3000])]]);
    D.push(['ulica', [tnij([wx + s * g, wy], [0, 1], [wx + s * g, wy - 3000]), tnij([wx + s * g, wy], [0, 1], [wx + s * g, wy + 3000])]], ['ulica', [tnij([wx, wy + s * g], [1, 0], [wx - 3000, wy + s * g]), tnij([wx, wy + s * g], [1, 0], [wx + 3000, wy + s * g])]]);
  }
  return { D, R };
}

/**
 * Cały układ: { poziomy: [{ nr, h, krawedz, sciana (obrys następnego stopnia albo null), ulice: [{ klasa, p }], strefy, domy, place }], dol, piony, stopnie, uwagi }.
 * `k` — kwartał z `miastoWojsko` z policzoną wieżą, `wieza` — { x, y, r } w osiach miasta.
 */
export function ukladTarasow({ k, wieza, ziarno = 1229 }) {
  const st = stopnieTarasow(k), W = [wieza.x - SRODEK_T[0], wieza.y - SRODEK_T[1]], V = piony(st, W), uwagi = [], poziomy = [];
  const ulica = (P) => ({ klasa: 'ulica', p: [...P, P[0]] });
  for (let i = 0; i < st.length; i++) {
    const E = st[i].p, nast = st[i + 1]?.p ?? null, O = odsun(E, TARAS.ulica, TARAS.zakret), ulice = [ulica(O)], place = []; let wolne = roznica(wielokat(odsun(E, TARAS.promenada)), pas(ulice[0].p, pol));
    if (nast) {
      wolne = roznica(wolne, wielokat(odsun(nast, -TARAS.sciana)));
      for (const v of V) { const n = [-v.ku[1], v.ku[0]], e = przetnij(E, v.bok, v.ku, v.bok).p, s = przetnij(nast, v.bok, v.ku, v.bok).p, o = przetnij(O, v.bok, v.ku, v.bok).p; place.push({ pion: v.nazwa, krawedz: e, sciana: s, os: o, ku: v.ku, bok: n }); wolne = roznica(wolne, pas([o, s], TARAS.plac / 2), pas([e, o], TARAS.punkt / 2)); }
    } else {
      const { D, R } = uliceDachu(E, W, wieza.r); for (const [klasa, p] of D) { ulice.push({ klasa, p }); wolne = roznica(wolne, pas(p, klasa === 'aleja' ? polA : pol)); } wolne = roznica(wolne, kolo(W[0], W[1], R));
      for (const v of V) { const e = przetnij(E, v.bok, v.ku, v.bok).p, o = przetnij(O, v.bok, v.ku, v.bok).p; place.push({ pion: v.nazwa, krawedz: e, sciana: null, os: o, ku: v.ku, bok: [-v.ku[1], v.ku[0]] }); wolne = roznica(wolne, pas([e, o], TARAS.punkt / 2)); }
    }
    const strefy = [], domy = []; naWielokaty(wolne, { tol: .4 }).filter((r) => pole(r.p) > 900).forEach((r, j) => {
      const s = srodek(r.p), zewn = r.p.some((q) => odKrawedzi(E, q) < TARAS.promenada + 2), d = Math.hypot(s[0] - W[0], s[1] - W[1]), [typ, poziom] = nast ? (zewn ? ['mieszkaniowa', 1] : ['mieszkaniowa', 3]) : zewn ? ['mieszkaniowa', 2] : d < 330 ? ['biurowa', 4] : ['biurowa', 3];
      const S = { klucz: `t${i}.${j}#terranova-nowe#drogi1`, typ, poziom, ksztalt: wielokat(r.p), front: suma(...ulice.map((u) => pas(u.p, (u.klasa === 'aleja' ? polA : pol) + 15))), os: [1, 0], pole: pole(r.p), skrzyzowania: [], zewn };
      let B = []; try { B = zabudujStrefeBudowy(S, { ziarno, styl: typ === 'biurowa' ? 'terranova-biura' : 'terranova-nowe', osiedla: true }).flatMap(mniejRodzajow).map((b, q) => ({ ...b, id: `${S.klucz}/${q}`, klucz: S.klucz })); } catch (e) { uwagi.push(`poziom ${i}, strefa ${j}: ${e.message}`); }
      strefy.push(S); for (const b of B) domy.push(b);
    });
    poziomy.push({ nr: i, h: st[i].h1, krawedz: E, sciana: nast, ulice, strefy, domy, place });
  }
  return { poziomy, dol: dolKwartalu(st[0].p, V, W, ziarno, uwagi), piony: V, stopnie: st, wieza: { p: W, r: wieza.r, h: wieza.h }, uwagi };
}

/** Jezdnie miasta w osiach kwartału: krawędź alei (x) i koło obwodnicy centrum (promień krawędzi jezdni wokół placu). */
const ALEJA_X = -1168 - SRODEK_T[0], PLAC = [-SRODEK_T[0], -75000 - SRODEK_T[1]], OBWODNICA_R = 10481;
/** Domy, które stoją przed ścianą pierwszego stopnia: wysokie, o głębokości 26 m. */
const PIERZEJA = [['tn-ba-78x26-h', 77.7], ['tn-br-52x26-h', 51.7], ['tn-bg-26-h', 25.7]];
/**
 * DÓŁ od strony alei i obwodnicy: ulica pod ścianą, przy niej pierzeja biurowców zamiast gołego muru, trzy ulice do jezdni alei i dwie do obwodnicy. W osi pionów pierzeja ma przerwy na bramy tuneli.
 */
function dolKwartalu(E, V, W, ziarno, uwagi) {
  const O = odsun(E, -DOL.ulica, 60), n = O.length, wsch = najblizszy(O, [E.reduce((m, q) => Math.max(m, q[0]), -1e9), 1e9]), pn = O.reduce((b, q, i) => (q[1] > O[b][1] - 1 && q[0] > O[b][0] ? i : b), 0), zach = O.reduce((b, q, i) => (q[0] + q[1] < O[b][0] + O[b][1] ? i : b), 0); void wsch;
  // Od północnego naroża przy alei, na południe wzdłuż alei i dalej wzdłuż obwodnicy do naroża zachodniego.
  const P = []; for (let i = pn; ; i = (i + n - 1) % n) { P.push(O[i]); if (i === zach) break; if (P.length > n) { uwagi.push('dół: ulica nie doszła do naroża'); break; } }
  const ulice = [{ klasa: 'ulica', p: P }], na = (o, k) => przetnijLamana(P, o, k), brama = V.filter((v) => v.nazwa === 'aleja' || v.nazwa === 'obwodnica').map((v) => ({ pion: v.nazwa, sciana: v.bok, os: na(v.bok, [-v.ku[0], -v.ku[1]]), ku: v.ku, bok: [-v.ku[1], v.ku[0]] }));
  for (const [y, klasa] of [[W[1] + 640, 'ulica'], [W[1], 'aleja'], [W[1] - 560, 'ulica']]) { const a = na([0, y], [1, 0]); if (a) ulice.push({ klasa, p: [a, [ALEJA_X, y]] }); }
  for (const t of [-.2 + Math.atan2(brama[1].os[1] - PLAC[1], brama[1].os[0] - PLAC[0]), Math.atan2(brama[1].os[1] - PLAC[1], brama[1].os[0] - PLAC[0])].map((a, i) => (i ? a : a + .2 - .055))) { const k = [Math.cos(t), Math.sin(t)], a = na(PLAC, k); if (a) ulice.push({ klasa: 'ulica', p: [a, [PLAC[0] + k[0] * OBWODNICA_R, PLAC[1] + k[1] * OBWODNICA_R]] }); }
  // Pierzeja: domy jeden przy drugim, plecami do ściany. Na łuku dom wygina się razem z nim.
  const L = odsun(E, -DOL.odstep, 0), linia = []; const i0 = najblizszy(L, P[0]), i1 = najblizszy(L, P[P.length - 1]); for (let i = i0; ; i = (i + L.length - 1) % L.length) { linia.push(L[i]); if (i === i1 || linia.length > L.length) break; }
  const cum = [0]; for (let i = 1; i < linia.length; i++) cum.push(cum[i - 1] + Math.hypot(linia[i][0] - linia[i - 1][0], linia[i][1] - linia[i - 1][1])); const pkt = (s) => { let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const t = Math.max(0, Math.min(1, (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1))); return [linia[i - 1][0] + (linia[i][0] - linia[i - 1][0]) * t, linia[i - 1][1] + (linia[i][1] - linia[i - 1][1]) * t]; };
  const domy = [], GL = 25.7, los = (i) => { const h = Math.imul((i + 1) ^ ziarno, 0x9e3779b1); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }; let s = 14, nr = 0, wRzedzie = 0;
  while (s < cum[cum.length - 1] - 30) {
    const kolej = Math.floor(los(nr * 3) * PIERZEJA.length), [klocek, dl] = PIERZEJA[kolej], a = pkt(s), b = pkt(s + dl), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], w = [u[1], -u[0]], ku = w[0] * (m[0] - W[0]) + w[1] * (m[1] - W[1]) > 0 ? w : [-w[0], -w[1]], c = pkt(s + dl / 2), wyg = (c[0] - m[0]) * ku[0] + (c[1] - m[1]) * ku[1];
    const g = brama.find((q) => { const t = (c[0] - q.sciana[0]) * q.bok[0] + (c[1] - q.sciana[1]) * q.bok[1], h = (c[0] - q.sciana[0]) * q.ku[0] + (c[1] - q.sciana[1]) * q.ku[1]; return Math.abs(h) < 90 && Math.abs(t) < DOL.brama / 2 + dl / 2; });
    if (g || l < dl * .97) { s += 4; nr++; wRzedzie = 0; continue; }
    // front domu (dolny bok rzutu, y ujemne) patrzy na zewnątrz, czyli na ulicę pod ścianą
    const obrot = Math.atan2(ku[1], ku[0]) + Math.PI / 2, sr = [m[0] + ku[0] * (GL / 2 + Math.max(0, wyg)), m[1] + ku[1] * (GL / 2 + Math.max(0, wyg))];
    domy.push({ klocek, x: +sr[0].toFixed(2), y: +sr[1].toFixed(2), obrot: +obrot.toFixed(5), dl, gl: GL, rola: 'pierzeja', rzad: 0, podloga: 'ulica', rodzaj: 'inny', id: `t-dol/${domy.length}`, klucz: 't-dol' }); s += dl + (++wRzedzie % 4 ? .6 : 9); nr++;
  }
  return { ulice, domy, bramy: brama, typ: 'biurowa' };
}
const najblizszy = (P, o) => P.reduce((b, q, i) => (Math.hypot(q[0] - o[0], q[1] - o[1]) < Math.hypot(P[b][0] - o[0], P[b][1] - o[1]) ? i : b), 0);
/** Pierwsze przecięcie półprostej z łamaną. */
function przetnijLamana(P, o, k) { let naj = null; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], ex = b[0] - a[0], ey = b[1] - a[1], D = k[0] * ey - k[1] * ex; if (Math.abs(D) < 1e-9) continue; const t = ((a[0] - o[0]) * ey - (a[1] - o[1]) * ex) / D, u = ((a[0] - o[0]) * k[1] - (a[1] - o[1]) * k[0]) / D; if (u >= 0 && u <= 1 && t > 0 && (!naj || t < naj.t)) naj = { t, p: [o[0] + k[0] * t, o[1] + k[1] * t] }; } return naj?.p ?? null; }
const poleZnak = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };
export const pole = (p) => Math.abs(poleZnak(p));
const srodek = (p) => { let x = 0, y = 0; for (const q of p) { x += q[0]; y += q[1]; } return [x / p.length, y / p.length]; };
/** Odległość punktu od obrysu [m]. */
export function odKrawedzi(P, [x, y]) { let d = Infinity; P.forEach((a, i) => { const b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1))); d = Math.min(d, Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y)); }); return d; }
