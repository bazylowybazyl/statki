// KWARTAŁ NA TARASACH: domy i ulice city buildera na stopniach i dachu kwartału miasta wojskowego (czysty, z ziarna). Bryła miasta zostaje, zmienia się to, co na niej stoi.
// Osie jak w `uklad.js`: x i y w metrach od `SRODEK_T`, z w górę od podstawy kwartału. Każdy poziom to osobne płaskie miasteczko buildera na swojej wysokości.
import { planGruntu, scalKawalki, utworzMiasto, wykonaj } from '../cityBuilder/miastoBudowy.js';
import { ZABUDOWA_DOMYSLNA, polSzerokosci } from '../cityBuilder/katalogBudowy.js';
import { dodatkiDrog } from '../cityBuilder/dodatkiDrog.js';
import { latarnieUlic } from '../cityBuilder/latarnieUlic.js';
import { zabudujStrefeBudowy } from '../cityBuilder/zabudowaBudowy.js';
import { gruntMiasta } from '../cityPlan/grunt/gruntMiasta.js';
import { R as RODZ } from '../cityPlan/grunt/przekroje.js';
import { czesc, kolo, naTrojkaty, naWielokaty, odsuniecie, pas, roznica, suma, wielokat } from '../cityPlan/ksztalty.js';
import { katalogDrzew } from '../cityPlan/lasy.js';
import { katalogPropow } from '../cityPlan/wypelnienia.js';
import { stopnieKwartalu } from '../ringSzeroki/miastoKwartal.js';
import { nadGruntem } from '../cityBuilder/podlogaBudynku.js';
import { KWARTAL_T, SRODEK_T } from './miejsce.js';
import { drzewaZ, mniejRodzajow, modelDomu, obsadzStrefe, pasyDrog, przytnij, wypelnij } from './uklad.js';

/** Kwartał po drugiej stronie alei, naprzeciw próbnej dzielnicy: pięć stopni i wieża na dachu. */
export { KWARTAL_T, SRODEK_T };
/**
 * PRZEKRÓJ TARASU [m od krawędzi]: balustrada, ścieżka i szpaler drzew z lampami do `promenada`, dalej ogrody i dom, oś ulicy na `ulica`, za nią drugi rząd domów i podwórka, a przed ścianą następnego stopnia pas `sciana`
 * na zieleń i dojazd. Taras ma 132 m.
 */
export const TARAS = Object.freeze({ promenada: 10, ulica: 57, sciana: 6, plac: 64, punkt: 30, zakret: 45, coIle: 430 });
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
    // Od zachodu naroża są tak zaokrąglone, że ulica biegnie tylko przy placu: dalej wchodziłaby w sam zakręt.
    D.push(['ulica', s < 0 ? [[wx - g, wy - g], [wx - g, wy + g]] : [tnij([wx + g, wy], [0, 1], [wx + g, wy - 3000]), tnij([wx + g, wy], [0, 1], [wx + g, wy + 3000])]], ['ulica', [tnij([wx, wy + s * g], [1, 0], [wx - 3000, wy + s * g]), tnij([wx, wy + s * g], [1, 0], [wx + 3000, wy + s * g])]]);
  }
  return { D, R };
}

/** Ziarnisty los 0…1 z dwóch liczb. */
const los = (a, b = 0) => { let h = Math.imul((a | 0) + 0x9e3779b1, 0x85ebca77) ^ Math.imul((b | 0) + 0x27d4eb2f, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 15), 0x27d4eb2f); h ^= h >>> 13; return ((Math.imul(h, 0x9e3779b1) ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Punkty co `krok` metrów wzdłuż zamkniętego obrysu: [{ p, t — kierunek biegu, s }]. */
export function wzdluz(P, krok, od = 0) {
  const w = []; let s = 0, cel = od; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; while (cel <= s + l) { const u = cel - s; w.push({ p: [a[0] + t[0] * u, a[1] + t[1] * u], t, s: cel }); cel += typeof krok === 'function' ? krok(w.length) : krok; } s += l; } return w;
}
/**
 * SKWERY I PLACYKI: co kilkaset metrów rząd domów się urywa, żeby taras nie wyglądał jak dwa ogrodzenia. Od krawędzi to placyk widokowy albo ogród sięgający balustrady, pod ścianą skwer z drzewami albo plac.
 * → [{ zewn, rodzaj: 'kamien' | 'zielen', os — punkt na ulicy, do — koniec, pol — połowa szerokości, ku — kierunek od ulicy }]
 */
function skwery(O, E, nast, V, nr, ziarno) {
  const w = [], blisko = (p) => V.some((v) => { const n = [-v.ku[1], v.ku[0]], l = Math.hypot(...n); return Math.abs((p[0] - v.bok[0]) * n[0] + (p[1] - v.bok[1]) * n[1]) / l < 105 && (p[0] - v.bok[0]) * v.ku[0] + (p[1] - v.bok[1]) * v.ku[1] < 900; });
  for (const zewn of [true, false]) {
    if (!zewn && !nast) continue; const S = wzdluz(O, (k) => TARAS.coIle * (.72 + .56 * los(ziarno + nr * 31 + zewn, k)), zewn ? 120 : 330); for (const [i, q] of S.entries()) {
      // obrót kierunku biegu o 90° w lewo prowadzi w głąb kwartału (obieg przeciwny do zegara)
      const ku = zewn ? [q.t[1], -q.t[0]] : [-q.t[1], q.t[0]], cel = przetnij(zewn ? E : nast, q.p, ku, [q.p[0] + ku[0] * 60, q.p[1] + ku[1] * 60]); if (!cel || cel.d > 90 || blisko(q.p)) continue; const l = los(ziarno + nr * 97 + zewn * 7, i);
      w.push({ zewn, rodzaj: l < (zewn ? .55 : .35) ? 'kamien' : 'zielen', os: q.p, do: cel.p, pol: (zewn ? 10 : 14) + (zewn ? 8 : 13) * los(ziarno + nr * 53 + zewn, i + 40), ku });
    }
  } return w;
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
    const SK = skwery(O, E, nast, V, i, ziarno); for (const q of SK) wolne = roznica(wolne, pas([q.os, [q.do[0] + q.ku[0] * 20, q.do[1] + q.ku[1] * 20]], q.pol));
    const strefy = [], domy = []; naWielokaty(wolne, { tol: .4 }).filter((r) => pole(r.p) > 900).forEach((r, j) => {
      const s = srodek(r.p), zewn = r.p.some((q) => odKrawedzi(E, q) < TARAS.promenada + 2), d = Math.hypot(s[0] - W[0], s[1] - W[1]), l = los(ziarno + i * 131, j), [typ, poziom] = nast ? (zewn ? ['mieszkaniowa', l < .7 ? 1 : 2] : ['mieszkaniowa', l < .62 ? 3 : 2]) : zewn ? ['mieszkaniowa', 2] : d < 330 ? ['biurowa', 4] : ['biurowa', 3];
      const S = { klucz: `t${i}.${j}.${Math.round(s[0])}.${Math.round(s[1])}#${typ === 'biurowa' ? 'terranova-biura' : 'terranova-nowe'}#drogi1`, typ, poziom, ksztalt: wielokat(r.p), front: suma(...ulice.map((u) => pas(u.p, (u.klasa === 'aleja' ? polA : pol) + 15))), os: [1, 0], pole: pole(r.p), skrzyzowania: [], zewn };
      let B = []; try { B = zabudujStrefeBudowy(S, { ziarno, styl: typ === 'biurowa' ? 'terranova-biura' : 'terranova-nowe', osiedla: true }).flatMap(mniejRodzajow).map((b, q) => ({ ...b, id: `${S.klucz}/${q}`, klucz: S.klucz })); } catch (e) { uwagi.push(`poziom ${i}, strefa ${j}: ${e.message}`); }
      strefy.push(S); for (const b of B) domy.push(b);
    });
    poziomy.push({ nr: i, h: st[i].h1, krawedz: E, sciana: nast, ulice, strefy, domy, place, skwery: SK, plac: nast ? null : { x: W[0], y: W[1], r: wieza.r + 48 } });
  }
  return { poziomy, dol: dolKwartalu(st[0].p, V, W, ziarno, uwagi), piony: V, stopnie: st, wieza: { p: W, r: wieza.r, h: wieza.h }, uwagi };
}

/** Jezdnie miasta w osiach kwartału: krawędź alei (x) i koło obwodnicy centrum (promień krawędzi jezdni wokół placu). */
const ALEJA_X = -1168 - SRODEK_T[0], PLAC = [-SRODEK_T[0], -75000 - SRODEK_T[1]], OBWODNICA_R = 10481, ZA = 46;      // `ZA` — o tyle wyjazd jest rysowany dalej, a potem ucięty równo z krawędzią jezdni
/** Ile metrów zostało do jezdni miasta (ujemne: już na niej). */
const wGranicach = (x, y) => Math.min(ALEJA_X - x, Math.hypot(x - PLAC[0], y - PLAC[1]) - OBWODNICA_R);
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
  for (const [y, klasa] of [[W[1] + 640, 'ulica'], [W[1], 'aleja'], [W[1] - 560, 'ulica']]) { const a = na([0, y], [1, 0]); if (a) ulice.push({ klasa, p: [a, [ALEJA_X + ZA, y]] }); }
  for (const t of [-.2 + Math.atan2(brama[1].os[1] - PLAC[1], brama[1].os[0] - PLAC[0]), Math.atan2(brama[1].os[1] - PLAC[1], brama[1].os[0] - PLAC[0])].map((a, i) => (i ? a : a + .2 - .055))) { const k = [Math.cos(t), Math.sin(t)], a = na(PLAC, k); if (a) ulice.push({ klasa: 'ulica', p: [a, [PLAC[0] + k[0] * (OBWODNICA_R - ZA), PLAC[1] + k[1] * (OBWODNICA_R - ZA)]] }); }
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
/** Miasteczko buildera z samymi ulicami jednego poziomu. */
function drogiPoziomu(ulice, ziarno, uwagi, nazwa) {
  const m = utworzMiasto({ ziarno, x: -5600, y: -5600, zabudowa: { ...ZABUDOWA_DOMYSLNA, biurowa: 'terranova-biura' }, osiedla: true });
  for (const u of ulice) { const P = rzadziej(u.p, 14); for (let i = 1; i < P.length; i++) { const r = wykonaj(m, { typ: 'droga', klasa: u.klasa, ksztalt: 'prosta', punkty: [P[i - 1], P[i]], dokladnie: true }); if (r.blad) uwagi.push(`${nazwa}: ${r.blad}`); } } return m;
}
/** Łamana bez odcinków krótszych niż `min` metrów: ulica buildera nie zna krótszych. Końce zostają. */
export function rzadziej(P, min) { const w = [P[0]]; for (let i = 1; i < P.length - 1; i++) { const o = w[w.length - 1]; if (Math.hypot(P[i][0] - o[0], P[i][1] - o[1]) >= min) w.push(P[i]); } const k = P[P.length - 1]; while (w.length > 1 && Math.hypot(k[0] - w[w.length - 1][0], k[1] - w[w.length - 1][1]) < min) w.pop(); w.push(k); return w; }

/** Drzewa i lampy na krawędzi tarasu, skwery i placyki: to widać z okrętu jako pierwsze, więc jest tu najgęściej. */
function zielenPoziomu(p, V, ziarno, propy) {
  const E = p.krawedz, nr = p.nr, D = (rodzina, x, y, kat, o = {}) => propy.push({ rodzina, wariant: 0, x: +x.toFixed(2), y: +y.toFixed(2), z: .15, kat, skala: 1, ziarno: los(Math.round(x * 7) + nr * 13, Math.round(y * 5)), ...o }), G = ['dab', 'brzoza', 'buk', 'topola'];
  const drzewo = (x, y, a) => D('las', x, y, a * 6.28, { gatunek: G[Math.floor(a * 3.2) % 4], wariant: 1 + Math.floor(a * 97) % 3, skala: .85 + .4 * ((a * 31) % 1) });
  // Szpaler przy balustradzie: drzewa co 9 m, niskie lampy co 7, wysokie co 28, ławki twarzą do widoku.
  for (const q of wzdluz(odsun(E, 7.4), 9)) drzewo(q.p[0], q.p[1], los(nr * 7 + Math.round(q.s), 3)); for (const q of wzdluz(odsun(E, 4.6), 7, 3)) D('lampa_niska', q.p[0], q.p[1], 0);
  for (const q of wzdluz(odsun(E, 5.2), 28, 9)) D('latarnia', q.p[0], q.p[1], Math.atan2(q.t[1], q.t[0]) - Math.PI / 2, { wariant: 1 }); for (const q of wzdluz(odsun(E, 4.4), 28, 22)) D('lawka', q.p[0], q.p[1], Math.atan2(q.t[1], q.t[0]) - Math.PI / 2);
  for (const [i, q] of p.skwery.entries()) {
    const l = Math.hypot(q.do[0] - q.os[0], q.do[1] - q.os[1]), n = [-q.ku[1], q.ku[0]], od = pol + 5, do_ = l - (q.zewn ? TARAS.promenada : TARAS.sciana + 2), P = (a, b) => [q.os[0] + q.ku[0] * a + n[0] * b, q.os[1] + q.ku[1] * a + n[1] * b]; let k = 0;
    for (let a = od; a < do_; a += q.rodzaj === 'kamien' ? 9 : 6.5) for (let b = -q.pol + 3.5; b <= q.pol - 3; b += q.rodzaj === 'kamien' ? 9 : 6.5) { if (Math.abs(b) < 3.4) continue; const r = los(i * 311 + nr * 17, k++); if (r > (q.rodzaj === 'kamien' ? .6 : .82)) continue; const [x, y] = P(a + (r - .4) * 3, b + (los(k, i) - .5) * 2.4); drzewo(x, y, los(k * 5 + i, nr)); }
    for (let a = od; a < do_; a += 8) for (const b of [-2.4, 2.4]) { const [x, y] = P(a, b); D('lampa_niska', x, y, 0); } for (let a = od + 4; a < do_ - 3; a += 14) for (const zn of [-1, 1]) { const [x, y] = P(a, zn * 3); D('lawka', x, y, Math.atan2(-zn * n[1], -zn * n[0]) + Math.PI / 2); }
  }
}

/**
 * Wszystko, czego potrzebuje gra, w osiach kwartału i z wysokością od ulicy na dole: { domy, kawalki, propy, drzewa, poziomy: [h], uklad, uwagi, czasy }.
 * `propy`, `drzewa`, `rabata` jak w `ukladDzielnicy`.
 */
export function zbudujTarasy({ k, wieza, propy: mPropy = null, drzewa: mDrzewa = null, rabata = 0, ziarno = 1229 }) {
  const T0 = performance.now(), U = ukladTarasow({ k, wieza, ziarno }), czasy = { uklad: Math.round(performance.now() - T0) }, katalog = mPropy ? katalogPropow(mPropy) : null, gatunki = mDrzewa ? katalogDrzew(mDrzewa) : null, wy = { domy: [], kawalki: [], propy: [], drzewa: [] };
  const dodaj = (cel, h, poziom) => { for (const b of cel.domy) wy.domy.push({ ...b, z: b.z + h, poziom }); for (const q of cel.kawalki) wy.kawalki.push({ ...q, h, poziom }); for (const q of cel.propy) { const o = { ...q, z: (q.z || 0) + h, poziom }; if (q.rodzina !== 'las') wy.propy.push(o); } for (const q of drzewaZ(cel.propy, gatunki)) wy.drzewa.push({ ...q, z: q.z + h, poziom }); };
  for (const p of U.poziomy) {
    const m = drogiPoziomu(p.ulice, ziarno, U.uwagi, `poziom ${p.nr}`), st = m.stan, cel = { domy: [], kawalki: [...gruntMiasta(planGruntu(m, {}), { bezTerenu: true }).kawalki, ...dodatkiDrog(st, {}).kawalki], propy: [], wjazdy: [] };
    for (const strefa of p.strefy) obsadzStrefe({ strefa, budynki: p.domy.filter((b) => b.klucz === strefa.klucz), st, ziarno, katalog, gatunki, rabata }, cel);
    cel.propy.push(...latarnieUlic(st, { stanUjsc: st, ujscia: cel.wjazdy })); zielenPoziomu(p, U.piony, ziarno, cel.propy);
    // Reszta tarasu: ścieżka przy balustradzie, kamienne placyki i place pionów, a wszędzie indziej trawa.
    const drogi = pasyDrog(st), caly = p.sciana ? roznica(wielokat(p.krawedz), wielokat(p.sciana)) : roznica(wielokat(p.krawedz), kolo(p.plac.x, p.plac.y, p.plac.r - 48)), wolne = roznica(caly, drogi, suma(...p.strefy.map((s) => s.ksztalt)));
    const alejka = (q) => pas([q.os, q.do], q.rodzaj === 'kamien' ? q.pol : 2), kamien = suma(roznica(wielokat(odsun(p.krawedz, .9)), wielokat(odsun(p.krawedz, 4))), ...p.skwery.map(alejka), ...p.place.flatMap((q) => [pas([q.krawedz, q.os], TARAS.punkt / 2), ...(q.sciana ? [pas([q.os, q.sciana], TARAS.plac / 2)] : [])]), ...(p.plac ? [kolo(p.plac.x, p.plac.y, p.plac.r)] : []));
    cel.kawalki.push(...wypelnij(naTrojkaty(czesc(wolne, kamien), { tol: .1 }), RODZ.plac_kamien, .17), ...wypelnij(naTrojkaty(roznica(wolne, kamien), { tol: .1 }), RODZ.trawnik, .135)); dodaj(cel, p.h, p.nr);
  }
  { // dół: ulica pod ścianą z pierzeją i wyjazdy
    const d = U.dol, m = drogiPoziomu(d.ulice, ziarno, U.uwagi, 'dół'), st = m.stan, cel = { domy: [], kawalki: [...gruntMiasta(planGruntu(m, {}), { bezTerenu: true }).kawalki, ...dodatkiDrog(st, {}).kawalki], propy: latarnieUlic(st, { stanUjsc: st, ujscia: [] }).filter((q) => wGranicach(q.x, q.y) > 2), wjazdy: [] }, E = U.poziomy[0].krawedz, drogi = pasyDrog(st);
    for (const b of d.domy) cel.domy.push({ id: b.id, model: modelDomu(b, 'biurowa'), typ: 'biurowa', x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, z: nadGruntem(b), kappa: 0, yF: 0 });
    const podSciana = roznica(pas(d.ulice[0].p, DOL.ulica + 2), wielokat(E), drogi), przed = roznica(pas(d.ulice[0].p, 22), wielokat(E), drogi, pas(d.ulice[0].p, 13)); cel.kawalki.push(...wypelnij(naTrojkaty(roznica(podSciana, zaUlica(d.ulice[0].p, E)), { tol: .1 }), RODZ.plac_kamien, .17), ...wypelnij(naTrojkaty(roznica(przed, wielokat(odsun(E, -DOL.ulica))), { tol: .1 }), RODZ.trawnik, .135)); cel.kawalki = cel.kawalki.map((q) => przytnij(przytnij(q, (x) => ALEJA_X - x), (x, y) => Math.hypot(x - PLAC[0], y - PLAC[1]) - OBWODNICA_R)); dodaj(cel, 0, -1);
  }
  wy.kawalki = [...new Set(wy.kawalki.map((q) => q.poziom))].flatMap((nr) => { const L = wy.kawalki.filter((q) => q.poziom === nr), h = L[0].h; return scalKawalki(L).map((q) => ({ ...q, h, poziom: nr })); });
  czasy.razem = Math.round(performance.now() - T0); return { ...wy, poziomy: [0, ...U.poziomy.map((p) => p.h)], uklad: U, uwagi: U.uwagi, czasy };
}
/** Wszystko po zewnętrznej stronie osi ulicy pod ścianą. */
const zaUlica = (P, E) => roznica(pas(P, 200), wielokat(odsun(E, -DOL.ulica)));
const poleZnak = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };
export const pole = (p) => Math.abs(poleZnak(p));
const srodek = (p) => { let x = 0, y = 0; for (const q of p) { x += q[0]; y += q[1]; } return [x / p.length, y / p.length]; };
/** Odległość punktu od obrysu [m]. */
export function odKrawedzi(P, [x, y]) { let d = Infinity; P.forEach((a, i) => { const b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1))); d = Math.min(d, Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y)); }); return d; }
