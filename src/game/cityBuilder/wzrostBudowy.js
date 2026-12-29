// City builder — STOPNIOWY WZROST ZABUDOWY (P1 2026-12-09: druk nowych stref; P2 2026-12-09: ulepszanie poziomów;
// decyzja użytkownika: „no tak drukarki z cytadeli. one beda drukowac”). Nowa strefa zaczyna od placów budowy i zabudowuje
// się do POZIOMU 1 działka po działce; klasa drogi to SUFIT. Gotowa strefa DOJRZEWA (`dojrzewanie`) i przechodzi na poziom
// wyżej: układ poziomu + 1 (`opcje.uklad` kroku) dzieli się na GRUPY PRZEJŚCIA — nowy budynek i stare, na które zachodzi
// (kilka małych ustępuje razem pod jeden duży, np. małe fabryki pod hutę); grupa ulepszenia owija się RUSZTOWANIEM
// (`rusztowanie`, decyzja użytkownika 2026-12-11: „zasłania się je placem budowy i rośnie inaczej”): osłona wznosi się
// nad stare, zakryte znikają w środku, drukarki drukują nowe pod osłoną (osłona rośnie z linią druku), gotowe — osłona
// opada; `W.oslona === false` (przycisk „Ulepszenie: rozbiórka (dawne)”) — drukarki ROZBIERAJĄ stare (linia druku w dół,
// szybciej niż druk), potem na pustej działce plac i DRUK nowego. Najwyżej `rownolegle` grup strefy naraz (przejście
// rozłożone w czasie), drukarki biorą najpierw działki nowych stref i przebudów, potem ulepszenia. Budynek, który na
// wyższym poziomie stoi w tym samym miejscu (ten sam klocek i obrót), zostaje. PRZEBUDOWA DROGI (nowy klucz strefy —
// zmiana klasy, kształtu): nowa strefa przejmuje stojące budynki poprzedniej tego samego typu (`poprzedniaStrefa` —
// strona liczy poziom min(poprzedni, sufit) i układ, przy tym samym poziomie — z ziarnem poprzedniego klucza) i dochodzi
// do swojego układu tym samym przejściem (obniżony sufit — nadmiarowe budynki rozbierają drukarki, decyzja 2026-12-09).
//
// DRUKARKI z doków wieży cytadeli: lot łukiem (profil trapezowy), nad działką SUWNICA — drukarka rozsuwa wysięgniki do
// szerokości budowli (krótszy bok rzutu, `suwnica.rozpMax` na jedną; szersza budowla — dwie obok siebie, długa duża — dwie
// jedna za drugą) i jeździ belką wzdłuż długości tam i z powrotem, `zawis` m nad linią druku; przed drukiem rozkłada się
// (`rozklad` s), po druku składa (`sklad` s) i odlatuje (decyzja użytkownika 2026-12-09: „zeby rozsuwala sie do szerokosci
// drukowanego bloku”). Duża budowla bierze od razu dwie drukarki.
//
// Czysty JS (przeglądarka i Node), bez three, DOM i Math.random. Zegar symulacji (`W.czas` [s]) płynie tylko przez `krok`,
// logika w STAŁYCH krokach `WZROST.krok` (przewinięcie o 60 s jednym wywołaniem = 600 kroków po 0,1 s). Lot, suwnica
// i druk to funkcje czasu — obraz liczy je z tych samych danych (`pozycjaDrukarki`, `suwnicaDrukarki`, `drukBudynku`).
//
// Stan (`W`, JSON — w zapisie miasta `stan.wzrost`): { wersja, czas, tick, nr, ziarno, cytadela, strefy: { klucz → strefa },
// drukarki, pamiec, oslona }. Strefa: { klucz, nr, typ, poziom, sufit, e: [wpis], kol: [indeksy wpisów w kolejności], druk: { i →
// zadanie }, przejscie: null | { cel, typ: 'ulepszenie' | 'przebudowa', t, grupy: [{ stare, nowe, st, os? }], kol }, dojrzewa }.
// Rusztowanie grupy `os`: { tR (start), hc (wysokość zakrycia), tZ (zakryte), zakryte, tL (opada od; null) }.
// Wpis: { b (budynek strony: id, klocek, x, y, obrot, …), g: [x, y, obrot, dl, gl, h] (środek rzutu, rzut, wysokość), p
// (poziom układu), st, stary? }; st: 0 czeka (plac) · 1 druk · 2 stoi · 3 planowany (grupa jeszcze nie wolna) · 4 do
// rozbiórki · 5 rozbiórka · 6 rozebrany. Zadanie: { kier: +1 druk | −1 rozbiórka, p0, tp, tempo, dr: [drukarki], n, plan }.
//
// SPÓJNE BUDOWANIE (2026-12-27, ocena użytkownika: „budynki zle sie łączą”): dom gięty po łuku drogi buduje się PO ŁUKU —
// plac, tor suwnicy, kurtyna i rusztowanie mają gięcie budynku (`lukWpisu`, wzór `giecieBudynkow.js`), kończą się równo
// z jego ścianami (bez zapasu na sąsiada i chodnik) i stoją na jego wysokości (`b.z` [m], brak — 0). `W.styl === 'dawny'`
// — dawna animacja: proste prostokąty z zapasem 1,5 m. Plac rozwija się od chodnika w głąb od chwili `tP` wpisu.
import { odlKsztaltu } from '../cityPlan/ksztalty.js';
import { strefaMiasta } from './miastoBudowy.js';
import { zabudujStrefeBudowy } from './zabudowaBudowy.js';
import { wersjaDrog } from './drogiOsiedli.js';
import { drukLinia, miejsceGlowicy, opisGlowicy, planDruku, warstwaOd } from './glowicaDruku.js';
import { podlogaBudynku } from './podlogaBudynku.js';

/**
 * Stałe wzrostu (czas SYMULACJI, 1× = czas ściany). Czas druku [s] = baza + naMetr × wysokość + naM2 × pole rzutu (dom 14 m /
 * 300 m² ≈ 7 s, blok 36 m / 1050 m² ≈ 13 s, kombinat 156² ≈ 70 s jedną drukarką; dwie × `dwie`); rozbiórka × `rozbiorka`.
 */
export const WZROST = Object.freeze({
  wersja: 2, krok: 0.1, drukarki: 8,
  lot: Object.freeze({ vmax: 150, a: 45, luk: 0.12, przelot: 120, zapas: 25, min: 1.2 }),
  druk: Object.freeze({ baza: 3, naMetr: 0.2, naM2: 0.0025, duzaPow: 4000, duzaWys: 70, dwie: 0.55, pomocPo: 8 }),
  rozbiorka: 0.4,
  // suwnica: największa rozpiętość jednej drukarki [m] (krótszy bok bloku do ~80 m; huta, kombinat, kwartały — dwie obok
  // siebie), zapas belki za ścianą, prędkość jazdy wzdłuż [m/s], margines końców jazdy, rozłożenie i złożenie [s]
  suwnica: Object.freeze({ rozpMax: 82, zapas: 1.5, predkosc: 9, margines: 2, rozklad: 1.2, sklad: 1.0 }),
  zawis: 9,
  // plac budowy: na terenie najpierw rośnie mur cokołu (`mur` s, `cokoly3D.js`), potem plac rozwija się od chodnika w głąb `rozwin` s, z opóźnieniem do `rozrzut` s z ziarna działki
  plac: Object.freeze({ rozwin: 1.6, rozrzut: 0.9, mur: 1.1 }),
  // dojrzewanie gotowej strefy przed przejściem na poziom wyżej [s] (± rozrzut z ziarna) i grupy przejścia strefy naraz
  dojrzewanie: Object.freeze({ s: 40, rozrzut: 0.3 }),
  rownolegle: 2,
  // najwięcej nowych budynków w grupie przejścia: zachodzenie łączy w łańcuch pół strefy (do 60 domów pod jedną osłoną),
  // więc długi łańcuch dzieli się wzdłuż ulicy; 2 grupy × 4 domy = 8 drukarek, tempo jak dotąd
  grupaMaks: 4,
  // RUSZTOWANIE ulepszenia (decyzja użytkownika 2026-12-11: „w klasycznych grach zasłania się je placem budowy i rośnie
  // inaczej”): grupa przejścia owija się rusztowaniem — rzut budynku + `zapas` m z boków, wznosi się `wznos` m/s (co
  // najmniej `minWznos` s) do najwyższego starego + `nad`; zakryte stare znikają w środku, nowe drukują się pod osłoną,
  // a osłona nowego trzyma się `nad` m nad linią druku; gotowe — rusztowanie opada w `opadanie` s
  // `odkrycie` s po podmianie ściany zjeżdżają w `zjazd` s do płotu `plot` m: osłona chowa samą podmianę, a druk widać ze wszystkich stron
  // `dach` s — płachta zasuwa się nad starymi tuż przed podmianą, po niej rozsuwa: od góry widać druk nowych
  rusztowanie: Object.freeze({ zapas: 1.2, bok: 0.05, przod: 0.7, nad: 1.5, wznos: 6, minWznos: 2.5, opadanie: 3, dach: 1.2, odkrycie: 1.4, zjazd: 1.8, plot: 3 }),
  // doki drukarek: platformy przy pierścieniu wieży cytadeli (profil `cytadela3D.js`: pierścień 144–150 m nad gruntem,
  // promień 60 m) — postój na promieniu `r`, wysokość `z`
  dok: Object.freeze({ r: 70, z: 147 }),
  pamiec: 60
});

const r3 = (v) => Math.round(v * 1000) / 1000;
const r3e = (v) => Math.round(v * 1e7) / 1e7;
/** Hasz 0…1 z liczb całkowitych i napisu (FNV + mieszanie). */
function h01(ziarno, s, i) {
  let h = 2166136261 ^ (ziarno | 0);
  for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); }
  h ^= i + 0x9e3779b9; h = Math.imul(h, 16777619);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}
const bazaKlucza = (k) => String(k).split('#')[0];
const kopia = (o) => JSON.parse(JSON.stringify(o));
/** Wpis fizycznie stoi (gotowy, czeka na rozbiórkę albo w rozbiórce). */
const stoi = (s) => s === 2 || s === 4 || s === 5;

/** Nowy stan wzrostu: drukarki w dokach cytadeli, bez stref. */
export function utworzWzrost({ cytadela = { x: 0, y: 0 }, ziarno = 0, drukarki = WZROST.drukarki, doki = null } = {}) {
  const W = { wersja: WZROST.wersja, czas: 0, tick: 0, nr: 0, ziarno: ziarno | 0, cytadela: { x: cytadela.x || 0, y: cytadela.y || 0 }, strefy: {}, drukarki: [], pamiec: {}, oslona: true };
  // doki z modelu cytadeli (wyloty hangarów względem środka cytadeli [m]; strona budowy, model Iglica) — bez nich
  // dawne platformy przy pierścieniu wieży (`WZROST.dok`); dawne zapisy nie mają tego pola
  if (Array.isArray(doki) && doki.length) W.doki = doki.map((p) => [+p[0], +p[1], +p[2]]);
  for (let i = 0; i < drukarki; i++) W.drukarki.push({ id: i, stan: 'dok', cel: null, seg: null, poz: dokDrukarki(W, i, drukarki), tPoz: 0, slot: 0, tOrb: 0, skladDo: 0 });
  return W;
}

/** Miejsce drukarki `i` w doku (platforma przy pierścieniu wieży cytadeli). */
export function dokDrukarki(W, i, n = W.drukarki.length || WZROST.drukarki) {
  if (W.doki && W.doki.length) { const p = W.doki[i % W.doki.length]; return [W.cytadela.x + p[0], W.cytadela.y + p[1], p[2]]; }
  const a = (i / n) * 2 * Math.PI + Math.PI / n;
  return [W.cytadela.x + WZROST.dok.r * Math.cos(a), W.cytadela.y + WZROST.dok.r * Math.sin(a), WZROST.dok.z];
}

/** Czas druku budowli [s] jedną drukarką. */
export function czasDruku(dl, gl, h) {
  const D = WZROST.druk;
  return D.baza + D.naMetr * Math.max(0, h) + D.naM2 * Math.max(0, dl * gl);
}
const duza = (g) => g[3] * g[4] >= WZROST.druk.duzaPow || g[5] >= WZROST.druk.duzaWys;
/** Tempo zadania (część budowli na sekundę) przy `n` drukarkach. */
const tempoZadania = (g, n, kier) => 1 / (czasDruku(g[3], g[4], g[5]) * (kier < 0 ? WZROST.rozbiorka : 1) * (n >= 2 ? WZROST.druk.dwie : 1));

// ------------------------------------------------------------------------------------------------ lot

function czasLotu(L) {
  const { vmax, a, min } = WZROST.lot;
  if (L <= 0) return min;
  return Math.max(min, L >= (vmax * vmax) / a ? L / vmax + vmax / a : 2 * Math.sqrt(L / a));
}
function czescDrogi(tau, T, L) {
  if (tau <= 0) return 0;
  if (tau >= T) return 1;
  if (L <= 0) { const s = tau / T; return s * s * (3 - 2 * s); }
  const { vmax, a } = WZROST.lot;
  let ta = L >= (vmax * vmax) / a ? vmax / a : Math.sqrt(L / a);
  ta = Math.min(ta * (T / czasLotu(L)), T / 2);
  const vp = L / (T - ta), aa = vp / ta;
  let d;
  if (tau < ta) d = 0.5 * aa * tau * tau;
  else if (tau < T - ta) d = 0.5 * aa * ta * ta + vp * (tau - ta);
  else { const r = T - tau; d = L - 0.5 * aa * r * r; }
  return Math.min(1, Math.max(0, d / L));
}
/** Odcinek lotu z P0 do P1 od chwili t0 (strona łuku ±1). */
function odcinek(P0, P1, t0, strona) {
  const dx = P1[0] - P0[0], dy = P1[1] - P0[1], D = Math.sqrt(dx * dx + dy * dy);
  const L = Math.max(D, Math.abs(P1[2] - P0[2]) * 1.2);
  const A = Math.min(WZROST.lot.przelot, WZROST.lot.zapas + 0.2 * D);
  return { x0: r3(P0[0]), y0: r3(P0[1]), z0: r3(P0[2]), x1: r3(P1[0]), y1: r3(P1[1]), z1: r3(P1[2]), t0: r3(t0), T: r3(czasLotu(L)), L: r3(L), A: r3(A), s: strona };
}
function naOdcinku(g, t, out) {
  const s = czescDrogi(t - g.t0, g.T, g.L);
  const dx = g.x1 - g.x0, dy = g.y1 - g.y0, D = Math.sqrt(dx * dx + dy * dy);
  const bok = D > 1e-6 ? g.s * WZROST.lot.luk * D * Math.sin(Math.PI * s) : 0;
  const nx = D > 1e-6 ? -dy / D : 0, ny = D > 1e-6 ? dx / D : 0;
  out[0] = g.x0 + dx * s + nx * bok;
  out[1] = g.y0 + dy * s + ny * bok;
  out[2] = g.z0 + (g.z1 - g.z0) * s + g.A * Math.pow(Math.max(0, 4 * s * (1 - s)), 0.7);
  return out;
}

// ------------------------------------------------------------------------------------------------ suwnica i druk

/** Postęp zadania 0…1 w chwili t (druk rośnie, rozbiórka maleje; przed startem — p0). */
function postep(j, t) {
  if (!j || j.tp === null) return j && j.kier < 0 ? 1 : 0;
  return Math.min(1, Math.max(0, j.p0 + j.kier * Math.max(0, t - j.tp) * j.tempo));
}
/** Wysokość miasta pod wzrostem (`wysokosc(x, y)` [m]) — funkcja strony, nie trafia do zapisu. */
export function ustawWysokoscWzrostu(W, wysokosc) { if (W && W.wysokosc !== wysokosc) Object.defineProperty(W, 'wysokosc', { value: wysokosc, enumerable: false, configurable: true, writable: true }); return W; }
/** Wysokość podstawy budynku wpisu [m]: `podlogaBudynku` (jak partie budynków), bez terenu — pole `b.z` albo 0. */
export function zWpisu(W, q) {
  const b = q.b;
  if (b && Number.isFinite(b.z)) return b.z;
  if (!W.wysokosc) return 0;
  return Number.isFinite(b?.x) && Number.isFinite(b?.y) ? podlogaBudynku(b, W.wysokosc) : W.wysokosc(q.g[0], q.g[1]);
}
const _l = { k: 0, fx: 0, fy: 0, x0: 0, d0: 0, obrot: 0 };
/**
 * Gięcie budynku wpisu `q`: { k (krzywizna), fx, fy (środek frontu w świecie), x0, d0 (środek rzutu: wzdłuż frontu i w głąb
 * od niego), obrot } albo null (prosty, dawny styl).
 */
export function lukWpisu(W, q, out = _l) {
  const b = q.b, L = b && b.luk;
  if (W.styl === 'dawny' || !L || Math.abs(L.kappa || 0) < 1e-5 || !Number.isFinite(b.x)) return null;
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot), dx = q.g[0] - b.x, dy = q.g[1] - b.y;
  out.k = L.kappa; out.obrot = b.obrot;
  out.fx = b.x - s * L.yF; out.fy = b.y + c * L.yF;
  out.x0 = dx * c + dy * s; out.d0 = -dx * s + dy * c - L.yF;
  return out;
}
/** Punkt budynku giętego: `x` wzdłuż frontu, `d` w głąb → out [x, y, kurs frontu]. */
export function punktLuku(L, x, d, out = [0, 0, 0]) {
  const a = L.k * x, sa = Math.sin(a), ca = Math.cos(a), h = Math.sin(a / 2), c = Math.cos(L.obrot), s = Math.sin(L.obrot);
  const px = sa / L.k - sa * d, py = (2 * h * h) / L.k + ca * d;
  out[0] = L.fx + px * c - py * s; out[1] = L.fy + px * s + py * c; out[2] = L.obrot + a;
  return out;
}

/**
 * Układ suwnicy drukarki nad budowlą `g` (plan 1 albo 2 drukarki, miejsce `slot`): oś jazdy wzdłuż dłuższego boku rzutu,
 * belka w poprzek; dwie drukarki — obok siebie (budowla szersza niż jedna rozpiętość) albo jedna za drugą. Zwraca
 * { kurs, pol (połowa rozpiętości belki), cx, cy (środek jazdy), ax, ay (oś jazdy), half (połowa drogi jazdy) }; `Lk` —
 * gięcie budynku (`lukWpisu`): tor idzie po łuku (`luk`, `lx`, `ld`), belka zawsze w poprzek domu.
 */
function ukladSuwnicy(g, plan, slot, out = {}, Lk = null) {
  const S = WZROST.suwnica;
  const wzdluzX = g[3] >= g[4];
  const kurs = g[2] + (wzdluzX ? 0 : Math.PI / 2);
  const L = wzdluzX ? g[3] : g[4], Wd = wzdluzX ? g[4] : g[3];
  const ax = Math.cos(kurs), ay = Math.sin(kurs), px = -ay, py = ax;
  let lat = 0, wzd = 0, pol = Wd / 2 + S.zapas, half = L / 2 - S.margines;
  if (plan >= 2 && Wd + 2 * S.zapas > S.rozpMax) { lat = (slot ? 1 : -1) * Wd / 4; pol = Wd / 4 + S.zapas; }
  else if (plan >= 2) { wzd = (slot ? 1 : -1) * L / 4; half = L / 4 - S.margines / 2; }
  out.kurs = kurs; out.pol = Math.min(pol, S.rozpMax / 2);
  out.cx = g[0] + px * lat + ax * wzd; out.cy = g[1] + py * lat + ay * wzd;
  out.ax = ax; out.ay = ay; out.half = Math.max(0.5, half);
  out.luk = false;
  if (Lk && wzdluzX) {
    const l = out.l || (out.l = {});
    l.k = Lk.k; l.fx = Lk.fx; l.fy = Lk.fy; l.obrot = Lk.obrot;
    out.luk = true; out.lx = Lk.x0 + wzd; out.ld = Lk.d0 + lat;
  } else if (Lk) {
    // budynek głębszy niż szeroki: jazda w głąb po normalnej łuku
    punktLuku(Lk, Lk.x0 + lat, Lk.d0, _t);
    out.kurs = _t[2] + Math.PI / 2; out.ax = Math.cos(out.kurs); out.ay = Math.sin(out.kurs);
    out.cx = _t[0] + out.ax * wzd; out.cy = _t[1] + out.ay * wzd;
  }
  return out;
}
const _t = [0, 0, 0];
/** Punkt toru suwnicy `u` m od środka jazdy → _t [x, y, kurs]. */
function naTorze(U, u) {
  if (U.luk) return punktLuku(U.l, U.lx + u, U.ld, _t);
  _t[0] = U.cx + U.ax * u; _t[1] = U.cy + U.ay * u; _t[2] = U.kurs;
  return _t;
}
const _u = {};
/** Położenie belki wzdłuż jazdy: −1 … 1 (tam i z powrotem, start na −1) po czasie jazdy `tt`. */
function jazda(half, tt) {
  const s = (Math.max(0, tt) * WZROST.suwnica.predkosc) % (4 * half);
  return s < 2 * half ? -1 + s / half : 3 - s / half;
}
/**
 * OBRYSY BUDYNKÓW do druku: `f(b)` → obrys modelu (`czytajObrys`) albo null; jak wysokość terenu — funkcja strony, nie idzie do zapisu.
 */
export function ustawObrysyDruku(W, f) { if (W && W.obrysDruku !== f) Object.defineProperty(W, 'obrysDruku', { value: f, enumerable: false, configurable: true, writable: true }); return W; }
/** Tabela przejazdów zadania: raz na zadanie, a te same modele z tym samym czasem dzielą ją między sobą. */
const planyZadan = new WeakMap(), planyObrysow = new WeakMap();
function planZadania(W, q, j) {
  let P = planyZadan.get(j);
  if (P) return P;
  const g = q.g, S = WZROST.suwnica, os = g[3] >= g[4] ? 0 : 1, obrys = W.obrysDruku ? W.obrysDruku(q.b) || null : null;
  // środek rzutu w układzie modelu (przed gięciem)
  const b = q.b, x = Number.isFinite(b?.x) ? b.x : g[0], y = Number.isFinite(b?.y) ? b.y : g[1], c = Math.cos(g[2]), s = Math.sin(g[2]), dx = g[0] - x, dy = g[1] - y;
  const o = { obrys, os, L: Math.max(g[3], g[4]), W: Math.min(g[3], g[4]), H: g[5], T: 1 / tempoZadania(g, 1, j.kier), Tmin: 1 / tempoZadania(g, j.plan, j.kier), plan: j.plan, rozp: S.rozpMax - 2 * S.zapas, cx: dx * c + dy * s, cy: -dx * s + dy * c };
  if (obrys) {
    let m = planyObrysow.get(obrys);
    if (!m) planyObrysow.set(obrys, m = new Map());
    const k = [os, o.L, o.W, o.H, o.T, o.plan, o.cx, o.cy].map((v) => v.toFixed(2)).join();
    P = m.get(k);
    if (!P) { if (m.size > 24) m.clear(); m.set(k, P = planDruku(o)); }
  } else P = planDruku(o);
  planyZadan.set(j, P);
  return P;
}
/**
 * OPIS DRUKU wpisu `i` strefy `k` dla `glowicaDruku.js` (tabela przejazdów, początek i tempo, oś i środek rzutu w układzie modelu);
 * null — nic się nie drukuje. Dawny styl: pozioma linia.
 */
export function opisDruku(W, k, i, out = {}) {
  const z = W.strefy[k], j = z && z.druk[i];
  return j ? opisZadania(W, z.e[i], j, out) : null;
}
/** Opis druku, który się już skończył (ciąg budowy po wczytaniu zapisu): dom wpisu `i` drukowany od `t0` przez `T` sekund. */
export function opisSkonczonego(W, k, i, t0, T, out = {}) {
  const q = W.strefy[k]?.e[i];
  return q ? opisZadania(W, q, { kier: 1, plan: duza(q.g) ? 2 : 1, p0: 0, tp: t0, tempo: 1 / T }, out) : null;
}
/** Zadanie, do którego drukarka dopiero leci: { t0 (chwila, w której zacznie drukować), T (czas druku jedną drukarką) } albo null. */
export function przyszlyDruk(W, k, i) {
  const z = W.strefy[k], q = z?.e[i], j = z?.druk[i];
  if (!q || !j || j.tp !== null || j.kier < 0) return null;
  let t = Infinity;
  for (const d of W.drukarki) if (d.stan === 'lot' && d.seg && d.cel && d.cel.k === k && d.cel.i === +i) t = Math.min(t, d.seg.t0 + d.seg.T);
  // logika sprawdza przyloty co krok
  return t < Infinity ? { t0: r3(r3(Math.ceil((t - 1e-9) / WZROST.krok) * WZROST.krok) + WZROST.suwnica.rozklad), T: 1 / tempoZadania(q.g, 1, 1) } : null;
}
/**
 * Dom `id` jest jeszcze w ciągu budowy (`W.ciag`): wydrukowany, ale bez okien i prądu, więc nikt się nie wprowadza. `gotowy` — koniec próby prądu,
 * wpisuje go strona razem z planem; bez planu dom otwiera się najpóźniej 2 minuty po druku.
 */
export const niewykonczony = (W, id) => !!W.ciag && W.ciag.id === id && W.czas < (W.ciag.gotowy ?? W.ciag.t0 + W.ciag.T + 120);
/** Gotowy dom wraca na plac i drukuje się jeszcze raz (przycisk „Jeszcze raz” ciągu budowy). Zwraca true, gdy się udało. */
export function odbudujWpis(W, k, i) {
  const z = W.strefy[k], q = z?.e[i];
  if (!q || q.st !== 2 || q.stary || z.druk[i] || z.przejscie) return false;
  q.st = 0; q.tP = W.czas;
  z.kol = [i, ...z.kol.filter((n) => n !== i)];
  return true;
}
function opisZadania(W, q, j, D) {
  if (W.styl === 'dawny') drukLinia(q.g[5], D); else opisGlowicy(planZadania(W, q, j), D);
  D.od2 = j.od2 ?? Infinity;
  const v = j.kier * j.tempo;
  // przed startem druku głowica stoi na początku drogi
  if (j.tp === null) { D.t0 = Infinity; D.tempo = j.kier; } else { D.t0 = j.tp - j.p0 / v; D.tempo = v; }
  return D;
}
const _D = {}, _g = {};
/** Dosunięcie drukarki z miejsca przylotu na jej tor [s]. */
const DOSUNIECIE = 0.8;
/** Od której warstwy pracuje druga drukarka, gdy dołącza w chwili `T`; rozbiórka: tylko od samego początku (null — czeka w górze). */
function dolaczenie(D, j, T) {
  if (j.kier < 0) return postep(j, T) > 1 - 1e-6 ? 0 : null;
  return warstwaOd(D, postep(j, T + DOSUNIECIE));
}
const _p = [0, 0, 0];
/** Położenie drukarki `d` w chwili t → out [x, y, z]: dok, lot (odcinek), suwnica nad budowlą, wolna (ostatnie położenie). */
export function pozycjaDrukarki(W, d, t, out = [0, 0, 0]) {
  if (d.stan === 'lot' && d.seg) return naOdcinku(d.seg, t, out);
  if (d.stan === 'druk' && d.cel) {
    const z = W.strefy[d.cel.k], j = z && z.druk[d.cel.i];
    if (j) {
      const q = z.e[d.cel.i], g = q.g;
      if (W.styl !== 'dawny') {
        const D = opisZadania(W, q, j, _D), h = miejsceGlowicy(D, postep(j, t), d.slot, _g), P = nadDomem(W, q, h.a, h.l);
        // z miejsca przylotu łagodnie na tor: druga drukarka dolatuje, gdy pierwsza jest już w innym miejscu przejazdu
        const u = Math.min(1, Math.max(0, (t - d.tOrb) / DOSUNIECIE)), w = u * u * (3 - 2 * u), z0 = zWpisu(W, q) + h.z + WZROST.zawis;
        out[0] = d.poz[0] + (P[0] - d.poz[0]) * w; out[1] = d.poz[1] + (P[1] - d.poz[1]) * w; out[2] = d.poz[2] + (z0 - d.poz[2]) * w;
        return out;
      }
      const U = ukladSuwnicy(g, j.plan, d.slot, _u, lukWpisu(W, q));
      const P = naTorze(U, jazda(U.half, t - d.tOrb - WZROST.suwnica.rozklad) * U.half);
      out[0] = P[0]; out[1] = P[1]; out[2] = zWpisu(W, q) + postep(j, t) * g[5] + WZROST.zawis;
      return out;
    }
  }
  out[0] = d.poz[0]; out[1] = d.poz[1]; out[2] = d.poz[2];
  return out;
}
/** Rozłożenie suwnicy 0…1 po czasie `tt` od przylotu (gładko, `rozklad` s). */
const rozlozenie = (tt) => { const u = Math.min(1, Math.max(0, tt / WZROST.suwnica.rozklad)); return u * u * (3 - 2 * u); };
/**
 * Suwnica do obrazu w chwili t: { kurs, pol — połowa rozpiętości belki teraz [m] } — rozkłada się po przylocie, składa przed
 * odlotem (`sklad` s, w miejscu); null — złożona (lot, dok).
 */
export function rozpietoscDrukarki(W, d, t) {
  if (d.stan === 'druk') { const s = suwnicaDrukarki(W, d, t); if (s) s.pol *= rozlozenie(t - d.tOrb); return s; }
  if (d.skl && d.seg && t < d.seg.t0) { const u = Math.min(1, Math.max(0, (d.seg.t0 - t) / WZROST.suwnica.sklad)); return { kurs: d.skl.kurs, pol: d.skl.pol * u * u * (3 - 2 * u) }; }
  return null;
}
/** Suwnica drukarki przy budowli w chwili `t`: { kurs, pol — połowa rozpiętości belki [m] } albo null (nie drukuje). */
export function suwnicaDrukarki(W, d, t = W.czas) {
  if (d.stan !== 'druk' || !d.cel) return null;
  const z = W.strefy[d.cel.k], j = z && z.druk[d.cel.i];
  if (!j) return null;
  const q = z.e[d.cel.i], U = ukladSuwnicy(q.g, j.plan, d.slot, _u, lukWpisu(W, q));
  if (W.styl !== 'dawny') {
    const D = opisZadania(W, q, j, _D), h = miejsceGlowicy(D, postep(j, t), d.slot, _g);
    return { kurs: nadDomem(W, q, h.a, h.l)[2], pol: Math.min(h.pol + WZROST.suwnica.zapas, WZROST.suwnica.rozpMax / 2), dol: h.dol, pracuje: h.pracuje && j.tp !== null && t >= j.tp, m0: h.m0, m1: h.m1, od: h.od, do: h.do };
  }
  const P = naTorze(U, jazda(U.half, t - d.tOrb - WZROST.suwnica.rozklad) * U.half);
  return { kurs: P[2], pol: U.pol };
}
/** Punkt nad domem wpisu `q`: `a` m wzdłuż jazdy od środka rzutu, `l` m w poprzek → _t [x, y, kurs jazdy]; dom gięty — po łuku. */
function nadDomem(W, q, a, l) {
  const g = q.g, wzdluzX = g[3] >= g[4], Lk = lukWpisu(W, q);
  if (Lk) {
    if (wzdluzX) return punktLuku(Lk, Lk.x0 + a, Lk.d0 + l, _t);
    punktLuku(Lk, Lk.x0 - l, Lk.d0 + a, _t); _t[2] += Math.PI / 2;
    return _t;
  }
  const kurs = g[2] + (wzdluzX ? 0 : Math.PI / 2), c = Math.cos(kurs), s = Math.sin(kurs);
  _t[0] = g[0] + c * a - s * l; _t[1] = g[1] + s * a + c * l; _t[2] = kurs;
  return _t;
}

// ------------------------------------------------------------------------------------------------ strefy

/** Wpis strefy z budynku wejścia ({ x, y, obrot, dl, gl, h, rzad, klocek, b? } — x, y: środek rzutu). */
function wpis(q, klucz, i, p, st) {
  const b = q.b ? kopia(q.b) : { id: `${klucz}/${i}`, klocek: q.klocek ?? null };
  b.strefa = klucz;
  return { b, g: [r3(q.x), r3(q.y), r3e(q.obrot || 0), r3(q.dl), r3(q.gl), r3(q.h ?? 20)], p, st, rz: Number.isFinite(q.rzad) ? q.rzad : 1 };
}
const tenSam = (a, b) => (a.b.klocek ?? null) === (b.b.klocek ?? null) && Math.abs(a.g[0] - b.g[0]) < 0.5 && Math.abs(a.g[1] - b.g[1]) < 0.5 && Math.abs(Math.sin(a.g[2] - b.g[2])) < 1e-3 && Math.cos(a.g[2] - b.g[2]) > 0;
/** Ramka [x0, y0, x1, y1] rzutów wpisów (stojących albo wszystkich). */
function ramkaWpisow(e, f = () => true) {
  const r = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of e) {
    if (!f(q)) continue;
    const R = Math.sqrt(q.g[3] * q.g[3] + q.g[4] * q.g[4]) / 2;
    r[0] = Math.min(r[0], q.g[0] - R); r[1] = Math.min(r[1], q.g[1] - R); r[2] = Math.max(r[2], q.g[0] + R); r[3] = Math.max(r[3], q.g[1] + R);
  }
  return r;
}
/**
 * PRZEBUDOWA DROGI: strefa tego samego typu spośród `usuniete`, której stojące budynki najbardziej zachodzą na ramkę
 * nowej strefy `ramka` ({ x0, y0, x1, y1 } albo [x0, y0, x1, y1]) — { klucz, poziom } albo null. Strona liczy z niej
 * poziom nowej strefy (min(poziom, sufit)) i układ (przy tym samym poziomie — z ziarnem tego klucza).
 */
export function poprzedniaStrefa(W, usuniete, typ, ramka) {
  const R = Array.isArray(ramka) ? ramka : [ramka.x0, ramka.y0, ramka.x1, ramka.y1];
  let best = null, bp = 0;
  for (const k of usuniete) {
    const z = W.strefy[k];
    if (!z || z.typ !== typ) continue;
    const r = ramkaWpisow(z.e, (q) => stoi(q.st));
    if (!(r[2] > r[0])) continue;
    const w = Math.max(0, Math.min(r[2], R[2]) - Math.max(r[0], R[0])), h = Math.max(0, Math.min(r[3], R[3]) - Math.max(r[1], R[1]));
    const pole = w * h / Math.max(1, Math.min((r[2] - r[0]) * (r[3] - r[1]), (R[2] - R[0]) * (R[3] - R[1])));
    if (pole > 0.2 && pole > bp) { bp = pole; best = { klucz: k, poziom: z.poziom }; }
  }
  return best;
}

/**
 * Zmiany stref po poleceniu miasta. `usuniete` — klucze (budowa odwołana, drukarki wolne w miejscu; strefa do pamięci —
 * cofnięcie ją przywraca). `dodane` — [{ klucz, typ, budynki: [{ x, y, obrot, dl, gl, h, rzad, klocek, b }] (układ poziomu
 * `poziom`, x, y — środek rzutu; b — budynek strony), sufit, poziom = 1, gotowa, z }]: strefa z pamięci klucza (cofnięcie)
 * — jak była (bez zadań w toku); `gotowa` (zapis sprzed wzrostu, przełącznik) — wszystko stoi; `z` — klucz poprzedniej
 * strefy (przebudowa drogi, `poprzedniaStrefa`): budynek w tym samym miejscu stoi dalej, stojące budynki poprzedniej, na
 * które zachodzi nowy układ, idą do rozbiórki w grupach przejścia, reszta znika z drogą; bez `z` — budynek, który stał
 * w usuniętej strefie w tym samym miejscu, stoi dalej, zmiana stylu gotowej strefy — gotowa. Zwraca { dodane, usuniete }.
 */
export function zastosujZmiany(W, { usuniete = [], dodane = [] } = {}) {
  const out = { dodane: [], usuniete: [] };
  const stare = new Map(), gotoweBazy = new Set(), stojace = [];
  for (const k of usuniete) {
    const z = W.strefy[k];
    if (!z) continue;
    stare.set(k, z);
    for (const q of z.e) if (stoi(q.st)) stojace.push(q);
    if (z.e.every((q) => q.st === 2 || q.st === 6) && !z.przejscie) gotoweBazy.add(bazaKlucza(k));
    for (const d of W.drukarki) if (d.cel && d.cel.k === k) zwolnij(W, d, W.czas);
    W.pamiec[k] = pamiecStrefy(z);
    const kl = Object.keys(W.pamiec);
    if (kl.length > WZROST.pamiec) delete W.pamiec[kl[0]];
    delete W.strefy[k];
    out.usuniete.push(k);
  }
  for (const d of dodane) {
    const k = d.klucz;
    if (W.strefy[k]) continue;
    const pam = W.pamiec[k];
    let z;
    if (pam) { z = kopia(pam); z.nr = W.nr++; z.druk = {}; }
    else {
      const poziom = d.poziom ?? 1;
      z = { klucz: k, nr: W.nr++, typ: d.typ ?? null, poziom, sufit: d.sufit ?? poziom, e: [], kol: [], druk: {}, przejscie: null, dojrzewa: null };
      const cele = d.budynki.map((q, i) => wpis(q, k, i, poziom, 0));
      const pop = d.z && stare.get(d.z);
      if (d.gotowa || (!pop && gotoweBazy.has(bazaKlucza(k)))) { for (const q of cele) q.st = 2; z.e = cele; }
      else if (pop && bazaKlucza(k) === bazaKlucza(d.z) && (wersjaDrog(k) || wersjaDrog(d.z))) naUklad(W, z, pop.e.filter((q) => stoi(q.st)), d.budynki);
      else if (pop) {
        // przebudowa drogi: przejęcie stojących budynków poprzedniej strefy (przejście „przebudowa”)
        const przej = pop.e.filter((q) => stoi(q.st)).map((q) => { const c = kopia(q); c.b.strefa = k; c.st = 2; return c; });
        z.e = cele;
        rozpocznijPrzejscie(W, z, null, poziom, 'przebudowa', W.czas, przej);
      } else {
        for (const q of cele) if (stojace.some((s) => tenSam(s, q))) q.st = 2;
        z.e = cele;
      }
      z.kol = kolejnosc(W, k, z.e.map((_, i) => i), z.e);
    }
    for (const q of z.e) if (q.st === 0) q.tP = r3(W.czas);
    delete W.pamiec[k];
    W.strefy[k] = z;
    out.dodane.push(k);
  }
  return out;
}
/**
 * ZMIANA UKŁADU na tym samym poziomie (drogi osiedli włączone albo wyłączone, nowy przejazd do strefy z tyłu): `stojace` stoją dalej i
 * ustępują grupami pod rusztowaniem jak przy ulepszeniu. Dom, na który nic nowego nie wchodzi, bo biegnie tam droga, jest osobną grupą.
 */
function naUklad(W, z, stojace, cele) {
  z.e = stojace.map((q) => { const c = kopia(q); c.b.strefa = z.klucz; c.st = 2; c.p = z.poziom; delete c.stary; return c; });
  rozpocznijPrzejscie(W, z, cele, z.poziom, 'ulepszenie', W.czas);
}
/** Strefa do pamięci (cofnięcie): zadania w toku wracają do kolejki (druk → plac, rozbiórka → do rozbiórki). */
function pamiecStrefy(z) {
  const c = kopia(z);
  c.druk = {};
  for (const q of c.e) { if (q.st === 1) q.st = 0; else if (q.st === 5) q.st = 4; }
  return c;
}

/**
 * Kolejność zadań (z ziarna, deterministyczna): rząd frontowy (`rz` 0) i bliżej cytadeli najpierw, szum z haszu rozbija remisy.
 */
function kolejnosc(W, klucz, idx, e) {
  const cx = W.cytadela.x, cy = W.cytadela.y;
  const w = idx.map((i) => { const g = e[i].g; return [i, e[i].rz * 1.5 + Math.sqrt((g[0] - cx) ** 2 + (g[1] - cy) ** 2) / 300 + h01(W.ziarno, String(klucz), i) * 0.8]; });
  w.sort((a, c) => a[1] - c[1] || a[0] - c[0]);
  return w.map((x) => x[0]);
}

/** Prostokąty (środek, obrót, półboki) zachodzą na siebie głębiej niż `m` m (test osi rozdzielających). */
function zachodza(a, b, m = 0.6) {
  const osie = [a[2], a[2] + Math.PI / 2, b[2], b[2] + Math.PI / 2];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const k of osie) {
    const c = Math.cos(k), s = Math.sin(k);
    const rz = (g) => { const ca = Math.cos(g[2]), sa = Math.sin(g[2]); return Math.abs((ca * c + sa * s) * g[3] / 2) + Math.abs((-sa * c + ca * s) * g[4] / 2); };
    if (Math.abs(dx * c + dy * s) > rz(a) + rz(b) - m) return false;
  }
  return true;
}
/**
 * PRZEJŚCIE strefy `z` na poziom `cel`: `cele` — budynki nowego układu (wejście jak `zastosujZmiany`; null — wpisy strefy
 * już są celami), `stareWpisy` — stojące budynki do zastąpienia (null — stojące wpisy strefy). Budynek w tym samym miejscu
 * zostaje; grupa = nowe budynki i stare, które na nie zachodzą (łączone przez wspólne stare); stary bez nowego na sobie —
 * osobna grupa rozbiórki. Nowe bez starych — plac od razu.
 */
export function rozpocznijPrzejscie(W, z, cele, cel, typ, T, stareWpisy = null) {
  let nowe, stareE;
  if (cele) {
    stareE = z.e.filter((q) => stoi(q.st));
    nowe = cele.map((q, i) => wpis(q, z.klucz, `p${cel}/${i}`, cel, 3));
    z.e = z.e.filter((q) => stoi(q.st));          // rozebrane z poprzednich przejść wypadają
  } else {
    stareE = stareWpisy || [];
    nowe = z.e.map((q) => { q.st = 3; return q; });
    z.e = [];
  }
  // budynek nowego układu w miejscu starego — zostaje (wpis starego przechodzi na poziom celu)
  const zostaje = new Set();
  const noweOst = [];
  for (const q of nowe) {
    const s = stareE.find((o) => !zostaje.has(o) && tenSam(o, q));
    if (s) { zostaje.add(s); s.p = cel; s.stary = false; } else noweOst.push(q);
  }
  const stareOst = stareE.filter((o) => !zostaje.has(o));
  // przebudowa drogi: stary budynek, na który nic nie wchodzi, znika z drogą (stał tam, gdzie teraz jej nie ma albo poza strefą)
  const doRozb = typ === 'przebudowa' ? stareOst.filter((o) => noweOst.some((q) => zachodza(o.g, q.g))) : stareOst;
  const baza = z.e.length;
  if (cele) {
    for (const o of stareOst) o.stary = true;
    z.e.push(...noweOst);
  } else {
    z.e = [...zostaje, ...doRozb, ...noweOst];
    for (const o of doRozb) o.stary = true;
  }
  const ind = (q) => z.e.indexOf(q);
  // grupy: unia przez zachodzenie (nowy ↔ stary)
  const N = noweOst.map(ind), S = doRozb.map(ind);
  const rodzic = new Map([...N, ...S].map((i) => [i, i]));
  const kor = (i) => { while (rodzic.get(i) !== i) i = rodzic.get(i); return i; };
  for (const i of N) for (const j of S) if (zachodza(z.e[i].g, z.e[j].g)) rodzic.set(kor(i), kor(j));
  const mapa = new Map();
  for (const i of [...N, ...S]) { const r = kor(i); if (!mapa.has(r)) mapa.set(r, { stare: [], nowe: [], st: 0 }); (z.e[i].stary ? mapa.get(r).stare : mapa.get(r).nowe).push(i); }
  const grupy = [...mapa.values()];
  // nowe bez starych — plac od razu (poza grupami); grupy w kolejności z ziarna (pierwszy wpis grupy)
  const gr = [];
  for (const G of grupy) { if (!G.stare.length) { for (const i of G.nowe) { z.e[i].st = 0; z.e[i].tP = r3(T); } } else gr.push(G); }
  const kolE = kolejnosc(W, z.klucz, z.e.map((_, i) => i), z.e), poz = new Map(kolE.map((i, n) => [i, n]));
  dzielGrupy(z.e, gr, poz);
  gr.sort((a, b) => Math.min(...[...a.nowe, ...a.stare].map((i) => poz.get(i))) - Math.min(...[...b.nowe, ...b.stare].map((i) => poz.get(i))));
  // zależności na numery grup po posortowaniu (stan idzie do zapisu)
  for (const G of gr) if (G.po) G.po = G.po.map((q) => gr.indexOf(q));
  z.kol = kolE;
  z.przejscie = { cel, typ, t: r3(T), grupy: gr };
  z.dojrzewa = null;
  return baza;
}

/**
 * DŁUGIE ŁAŃCUCHY grup przejścia → grupy po ≤ `grupaMaks` sąsiednich nowych budynków. Stary budynek, na który zachodzą dwie
 * grupy, należy do pierwszej; druga czeka (`po`), aż tamta go usunie. Zależność prowadzi zawsze do grupy wydzielonej wcześniej.
 */
function dzielGrupy(e, gr, poz) {
  for (let n = gr.length - 1; n >= 0; n--) {
    const G = gr[n];
    if (G.nowe.length <= WZROST.grupaMaks) continue;
    const zostalo = new Set(G.nowe), wlasciciel = new Map(), czesci = [];
    while (zostalo.size) {
      let i = Math.min(...[...zostalo].map((q) => poz.get(q)));
      i = [...zostalo].find((q) => poz.get(q) === i);
      const nowe = [];
      while (nowe.length < WZROST.grupaMaks && i !== undefined) {
        nowe.push(i); zostalo.delete(i);
        const g0 = e[nowe[0]].g;
        let naj = Infinity; i = undefined;
        for (const q of zostalo) { const d = (e[q].g[0] - g0[0]) ** 2 + (e[q].g[1] - g0[1]) ** 2; if (d < naj) { naj = d; i = q; } }
      }
      const C = { stare: [], nowe, st: 0 }, po = new Set();
      for (const s of G.stare) {
        if (!nowe.some((q) => zachodza(e[q].g, e[s].g))) continue;
        if (wlasciciel.has(s)) po.add(wlasciciel.get(s)); else { wlasciciel.set(s, C); C.stare.push(s); }
      }
      if (po.size) C.po = [...po];
      czesci.push(C);
    }
    gr.splice(n, 1, ...czesci);
  }
}

/** Drukarka wolna w miejscu, w którym jest w chwili t (z suwnicy — po złożeniu, `sklad` s; kurs i rozpiętość do obrazu). */
function zwolnij(W, d, t) {
  pozycjaDrukarki(W, d, t, _p);
  if (d.stan === 'druk') {
    const s = suwnicaDrukarki(W, d, t);
    d.skladDo = r3(t + WZROST.suwnica.sklad);
    d.skl = s ? { pol: r3(s.pol * rozlozenie(t - d.tOrb)), kurs: r3(s.kurs) } : null;
  }
  d.poz = [r3(_p[0]), r3(_p[1]), r3(_p[2])]; d.tPoz = r3(t);
  d.stan = 'wolna'; d.cel = null; d.seg = null;
}

// ------------------------------------------------------------------------------------------------ krok

/**
 * Krok symulacji o `dt` [s]: kroki logiki co `WZROST.krok`. `opcje.uklad(klucz, poziom)` → budynki układu poziomu (wejście
 * jak `zastosujZmiany`) — bez niej strefy nie dojrzewają. Zwraca zdarzenia dla obrazu: { typ, k, i }: 'start' (druk albo
 * rozbiórka ruszyła), 'tempo' (druga drukarka), 'koniec' (budynek stoi), 'rozebrany', 'plac' (nowe działki grupy wolne),
 * 'przejscie' (strefa zaczyna poziom wyżej — nowe wpisy), 'poziom' (przejście skończone), 'strefa' (pierwsza zabudowa gotowa),
 * 'oslona' / 'odslona' / 'rusztowanie' (rusztowanie grupy wznosi się / opada / zeszło).
 */
export function krok(W, dt, zdarzenia = [], opcje = {}) {
  if (!(dt > 0)) return zdarzenia;
  W.czas += dt;
  const K = WZROST.krok;
  while ((W.tick + 1) * K <= W.czas + 1e-9) {
    W.tick++;
    tickLogiki(W, r3(W.tick * K), zdarzenia, opcje);
  }
  return zdarzenia;
}
export function przewin(W, s, zdarzenia = [], opcje = {}) { return krok(W, s, zdarzenia, opcje); }

function tickLogiki(W, T, ev, opcje) {
  const S = WZROST.suwnica;
  // 1. przyloty: suwnica się rozkłada (pierwsza drukarka zaczyna po `rozklad` s), druga — dołącza od razu
  for (const d of W.drukarki) {
    if (d.stan !== 'lot' || !d.seg || d.seg.t0 + d.seg.T > T + 1e-9) continue;
    const g = d.seg;
    d.poz = [g.x1, g.y1, g.z1]; d.tPoz = T; d.seg = null;
    if (!d.cel) { d.stan = 'dok'; continue; }
    const z = W.strefy[d.cel.k], j = z && z.druk[d.cel.i];
    if (!j) { zwolnij(W, d, T); continue; }
    d.stan = 'druk'; d.tOrb = T;
    const q = z.e[d.cel.i];
    if (j.tp === null) {
      if (d.slot) for (const e of W.drukarki) if (e.cel && e.cel.k === d.cel.k && e.cel.i === d.cel.i) e.slot = e === d ? 0 : 1;
      // w ciągu budowy druk czeka na dostawę kontenera (`W.ciag.t0`)
      j.p0 = j.kier > 0 ? 0 : 1; j.tp = r3(Math.max(T + S.rozklad, W.ciag && W.ciag.id === q.b?.id && j.kier > 0 ? W.ciag.t0 : 0)); j.n = 1; j.tempo = r3e(tempoZadania(q.g, 1, j.kier));
      ev.push({ typ: 'start', k: d.cel.k, i: d.cel.i });
    } else {
      j.p0 = r3e(postep(j, T)); j.tp = Math.max(T, j.tp); j.n++; j.tempo = r3e(tempoZadania(q.g, j.n, j.kier));
      if (W.styl !== 'dawny') { const od2 = dolaczenie(opisZadania(W, q, j, _D), j, T); if (od2 !== null) j.od2 = od2; }
      ev.push({ typ: 'tempo', k: d.cel.k, i: d.cel.i });
    }
  }
  // 2. końce zadań
  for (const k of Object.keys(W.strefy)) {
    const z = W.strefy[k];
    for (const i of Object.keys(z.druk)) {
      const j = z.druk[i];
      if (j.tp === null || T < j.tp - 1e-9) continue;
      const p = j.p0 + j.kier * (T - j.tp) * j.tempo;
      if (j.kier > 0 ? p < 1 - 1e-9 : p > 1e-9) continue;
      for (const d of W.drukarki) if (d.cel && d.cel.k === k && d.cel.i === +i) zwolnij(W, d, T);
      delete z.druk[i];
      z.e[i].st = j.kier > 0 ? 2 : 6;
      ev.push({ typ: j.kier > 0 ? 'koniec' : 'rozebrany', k, i: +i });
    }
  }
  // 3. strefy: grupy przejść, koniec przejścia, pierwsza zabudowa, dojrzewanie
  for (const z of Object.values(W.strefy).sort((a, b) => a.nr - b.nr)) {
    const P = z.przejscie;
    if (P) {
      let aktywne = 0;
      for (const G of P.grupy) {
        if (G.st === 1 && G.os) {
          // rusztowanie: zakryte — stare znikają w środku, nowe działki wolne; nowe gotowe — opada; opadło — grupa gotowa
          const O = G.os;
          if (!O.zakryte && T >= O.tZ - 1e-9) {
            O.zakryte = true;
            for (const i of G.stare) if (z.e[i].st !== 6) { z.e[i].st = 6; ev.push({ typ: 'rozebrany', k: z.klucz, i }); }
            if (G.nowe.some((i) => z.e[i].st === 3)) { for (const i of G.nowe) if (z.e[i].st === 3) { z.e[i].st = 0; z.e[i].tP = T; } ev.push({ typ: 'plac', k: z.klucz, i: -1 }); }
          }
          if (O.zakryte && O.tL === null && G.nowe.every((i) => z.e[i].st === 2)) { O.tL = T; ev.push({ typ: 'odslona', k: z.klucz, i: -1 }); }
          if (O.tL !== null && T >= O.tL + WZROST.rusztowanie.opadanie - 1e-9) { G.st = 2; ev.push({ typ: 'rusztowanie', k: z.klucz, i: -1 }); }
        } else if (G.st === 1) {
          if (G.nowe.some((i) => z.e[i].st === 3) && G.stare.every((i) => z.e[i].st === 6)) { for (const i of G.nowe) { z.e[i].st = 0; z.e[i].tP = T; } ev.push({ typ: 'plac', k: z.klucz, i: -1 }); }
          if (G.stare.every((i) => z.e[i].st === 6) && G.nowe.every((i) => z.e[i].st === 2)) G.st = 2;
        }
        if (G.st === 1) aktywne++;
      }
      for (const G of P.grupy) {
        if (aktywne >= WZROST.rownolegle) break;
        if (G.st !== 0) continue;
        if (G.po && G.po.some((q) => P.grupy[q].stare.some((i) => z.e[i].st !== 6))) continue;      // wspólny stary budynek jeszcze stoi
        G.st = 1; aktywne++;
        if (P.typ === 'ulepszenie' && W.oslona !== false) {
          // ulepszenie pod rusztowaniem: stare stoją, aż osłona je zakryje (bez drukarek)
          const R = WZROST.rusztowanie;
          const hc = Math.max(0, ...G.stare.map((i) => z.e[i].g[5])) + R.nad;
          G.os = { tR: T, hc: r3(hc), tZ: r3(T + Math.max(R.minWznos, hc / R.wznos) + (W.styl === 'dawny' ? 0 : R.dach)), zakryte: false, tL: null };
          ev.push({ typ: 'oslona', k: z.klucz, i: -1 });
        } else for (const i of G.stare) if (z.e[i].st === 2) z.e[i].st = 4;
      }
      if (P.grupy.every((G) => G.st === 2) && z.e.every((q) => q.st === 2 || q.st === 6)) {
        z.poziom = P.cel; z.przejscie = null;
        ev.push({ typ: 'poziom', k: z.klucz, i: -1 });
      }
      continue;
    }
    if (!z.e.every((q) => q.st === 2 || q.st === 6)) continue;
    if (z.dojrzewa === null || z.dojrzewa === undefined) {
      ev.push({ typ: 'strefa', k: z.klucz, i: -1 });
      const D = WZROST.dojrzewanie;
      z.dojrzewa = r3(T + D.s * (1 + D.rozrzut * (2 * h01(W.ziarno, z.klucz, z.poziom) - 1)));
      continue;
    }
    if (z.poziom >= z.sufit || T < z.dojrzewa || typeof opcje.uklad !== 'function') continue;
    const cele = opcje.uklad(z.klucz, z.poziom + 1);
    if (!cele) continue;
    rozpocznijPrzejscie(W, z, cele, z.poziom + 1, 'ulepszenie', T);
    ev.push({ typ: 'przejscie', k: z.klucz, i: -1 });
  }
  // 4. przydział: najpierw strefy bez ulepszeń (nowe, przebudowy), potem ulepszenia (od najstarszego); w strefie wpisy
  //    w kolejności: rozbiórka (st 4) albo druk (st 0), pomoc przy dużej budowli w toku; najbliższa wolna drukarka
  const wolne = W.drukarki.filter((d) => (d.stan === 'wolna' || d.stan === 'dok' || (d.stan === 'lot' && !d.cel)));
  if (wolne.length) {
    const klasa = (z) => (z.przejscie && z.przejscie.typ === 'ulepszenie' ? 1 : 0);
    const strefy = Object.values(W.strefy).sort((a, b) => klasa(a) - klasa(b) || (klasa(a) ? a.przejscie.t - b.przejscie.t : 0) || a.nr - b.nr);
    for (const z of strefy) {
      if (!wolne.length) break;
      for (const i of z.kol) {
        if (!wolne.length) break;
        const q = z.e[i], s = q.st;
        let j = z.druk[i];
        if (s === 1 || s === 5) {
          if (!j || j.dr.length !== 1 || j.plan < 2) continue;
          const reszta = j.tp === null ? 1 / tempoZadania(q.g, 1, j.kier) : (j.kier > 0 ? 1 - postep(j, T) : postep(j, T)) / j.tempo;
          if (reszta < WZROST.druk.pomocPo) continue;
        } else if (s !== 0 && s !== 4) continue;
        const ile = j ? 1 : duza(q.g) ? 2 : 1;
        for (let n = 0; n < ile && wolne.length; n++) {
          const d = najblizsza(W, wolne, q.g, T);
          wolne.splice(wolne.indexOf(d), 1);
          if (!j) { j = z.druk[i] = { kier: s === 4 ? -1 : 1, p0: s === 4 ? 1 : 0, tp: null, tempo: 0, dr: [], n: 0, plan: duza(q.g) ? 2 : 1 }; q.st = s === 4 ? 5 : 1; }
          d.slot = j.dr.length;
          j.dr.push(d.id);
          wyslij(W, d, z, i, j, T);
        }
      }
    }
  }
  // 5. bez zadania — powrót do doku (po złożeniu suwnicy)
  for (const d of W.drukarki) {
    if (d.stan !== 'wolna') continue;
    pozycjaDrukarki(W, d, T, _p);
    d.stan = 'lot'; d.cel = null;
    d.seg = odcinek([_p[0], _p[1], _p[2]], dokDrukarki(W, d.id), Math.max(T, d.skladDo || 0), d.id % 2 ? 1 : -1);
  }
}

function najblizsza(W, wolne, g, T) {
  let best = null, bd = Infinity;
  for (const d of wolne) {
    pozycjaDrukarki(W, d, T, _p);
    const dd = (_p[0] - g[0]) ** 2 + (_p[1] - g[1]) ** 2;
    if (dd < bd - 1e-6 || (Math.abs(dd - bd) <= 1e-6 && d.id < best.id)) { bd = dd; best = d; }
  }
  return best;
}

/** Lot drukarki `d` z miejsca w chwili T nad początek jazdy suwnicy działki `i` (po złożeniu poprzedniej suwnicy). */
function wyslij(W, d, z, i, j, T) {
  const q = z.e[i];
  pozycjaDrukarki(W, d, T, _p);
  const P0 = [_p[0], _p[1], _p[2]];
  const t0 = Math.max(T, d.skladDo || 0);
  if (W.styl !== 'dawny') {
    // miejsce głowicy w chwili przylotu (czas lotu zależy od celu, więc dwa przybliżenia)
    const D = opisZadania(W, q, j, _D), cel = [q.g[0], q.g[1], 0];
    for (let i = 0; i < 2; i++) {
      const tp = t0 + czasLotu(Math.sqrt((cel[0] - P0[0]) ** 2 + (cel[1] - P0[1]) ** 2));
      if (d.slot) D.od2 = dolaczenie(D, j, tp) ?? Infinity;
      const h = miejsceGlowicy(D, postep(j, tp), d.slot, _g), P = nadDomem(W, q, h.a, h.l);
      cel[0] = P[0]; cel[1] = P[1]; cel[2] = zWpisu(W, q) + h.z + WZROST.zawis;
    }
    d.stan = 'lot'; d.cel = { k: z.klucz, i };
    d.seg = odcinek(P0, cel, t0, d.id % 2 ? 1 : -1);
    return;
  }
  const U = ukladSuwnicy(q.g, j.plan, d.slot, _u, lukWpisu(W, q));
  const Pt = naTorze(U, -U.half), cel = [Pt[0], Pt[1], 0];
  let zc = WZROST.zawis + (j.kier < 0 ? q.g[5] : 0);
  if (j.tp !== null) zc = WZROST.zawis + postep(j, t0 + czasLotu(Math.sqrt((cel[0] - P0[0]) ** 2 + (cel[1] - P0[1]) ** 2))) * q.g[5];
  cel[2] = zWpisu(W, q) + zc;
  d.stan = 'lot'; d.cel = { k: z.klucz, i };
  d.seg = odcinek(P0, cel, t0, d.id % 2 ? 1 : -1);
}

// ------------------------------------------------------------------------------------------------ odczyt

/** Stan wpisu `i` strefy `k` (0 … 6, jak w nagłówku); null — brak. */
export function stanBudynku(W, k, i) { const z = W.strefy[k]; return z && z.e[i] ? z.e[i].st : null; }
/**
 * Druk albo rozbiórka wpisu: { t0, tempo, p } — linia na wysokości (t − t0) × tempo × wysokość budowli (tempo ujemne —
 * rozbiórka; t0 = chwila, w której linia jest na ziemi), p — postęp w chwili `W.czas`; null — nic się nie dzieje.
 */
export function drukBudynku(W, k, i) {
  const z = W.strefy[k], j = z && z.druk[i];
  if (!j || j.tp === null) return null;
  const v = j.kier * j.tempo;
  return { t0: j.tp - j.p0 / v, tempo: v, p: postep(j, W.czas) };
}
/** Strefa gotowa: bez przejścia, wszystko stoi albo rozebrane. */
export const strefaGotowa = (W, k) => { const z = W.strefy[k]; return !!z && !z.przejscie && z.e.every((q) => q.st === 2 || q.st === 6); };
/** Budynki strefy, które są na stronie albo będą (bez rozebranych) — lista budynków strony w kolejności wpisów. */
export const wpisyStrefy = (W, k) => (W.strefy[k] ? W.strefy[k].e : null);

/** Liczby: strefy, działki wg stanu, drukarki wg stanu, przejścia, czas. */
export function liczbyWzrostu(W) {
  const dz = { czeka: 0, druk: 0, gotowe: 0, planowane: 0, doRozbiorki: 0, rozbiorka: 0 }, dr = { dok: 0, lot: 0, druk: 0, wolna: 0 };
  const poziomy = {};
  let wDruku = 0, przejscia = 0;
  for (const z of Object.values(W.strefy)) {
    for (const q of z.e) { const s = q.st; if (s === 0) dz.czeka++; else if (s === 1) dz.druk++; else if (s === 2) dz.gotowe++; else if (s === 3) dz.planowane++; else if (s === 4) dz.doRozbiorki++; else if (s === 5) dz.rozbiorka++; }
    wDruku += Object.values(z.druk).filter((j) => j.tp !== null).length;
    if (z.przejscie) przejscia++;
    poziomy[z.poziom] = (poziomy[z.poziom] || 0) + 1;
  }
  for (const d of W.drukarki) dr[d.stan]++;
  return { czas: r3(W.czas), tick: W.tick, strefy: Object.keys(W.strefy).length, poziomy, przejscia, dzialki: dz, wDruku, drukarki: dr, rusztowania: rusztowaniaWzrostu(W).length };
}

/** Rzut wpisu do obrazu: { x, y, obrot, z, k, x0, d0 } — środek rzutu, a przy gięciu (k ≠ 0) środek frontu i miejsce rzutu. */
function rzutBudowy(W, q) {
  const g = q.g, L = lukWpisu(W, q);
  return L ? { x: L.fx, y: L.fy, obrot: L.obrot, z: zWpisu(W, q), k: L.k, x0: L.x0, d0: L.d0 } : { x: g[0], y: g[1], obrot: g[2], z: zWpisu(W, q), k: 0, x0: 0, d0: 0 };
}
const BEZ_SPADKU = Object.freeze({ gx: 0, gy: 0 });
/** Spadek terenu pod rzutem wpisu: gx — wzdłuż frontu, gy — w głąb [m / m] (bez terenu i w dawnym stylu — 0). */
function spadekRzutu(W, q) {
  if (!W.wysokosc || W.styl === 'dawny') return BEZ_SPADKU;
  const g = q.g, L = lukWpisu(W, q), hw = g[3] / 2, hl = g[4] / 2, c = Math.cos(g[2]), s = Math.sin(g[2]);
  const h = (x, y) => { if (L) { punktLuku(L, L.x0 + x, L.d0 + y, _t); return W.wysokosc(_t[0], _t[1]); } return W.wysokosc(g[0] + x * c - y * s, g[1] + x * s + y * c); };
  return { gx: r3e((h(hw, 0) - h(-hw, 0)) / (2 * hw)), gy: r3e((h(0, hl) - h(0, -hl)) / (2 * hl)) };
}
/**
 * PLACE BUDOWY (obraz): działki czekające i drukowane — { x, y, obrot, z, k, x0, d0 (`rzutBudowy`), hw, hl (półboki — równo ze
 * ścianami domu), druk, ziarno, t (chwila, od której plac się rozwija) }.
 */
export function placeWzrostu(W, out = []) {
  out.length = 0;
  const zapas = W.styl === 'dawny' ? 1.5 : 0;
  for (const z of Object.values(W.strefy)) {
    for (let i = 0; i < z.e.length; i++) {
      const q = z.e[i];
      if (q.st !== 0 && q.st !== 1) continue;
      const j = z.druk[i], ziarno = (i * 0.618034) % 1;
      out.push({ ...rzutBudowy(W, q), ...spadekRzutu(W, q), hw: q.g[3] / 2 + zapas, hl: q.g[4] / 2 + zapas, druk: !!j && j.tp !== null, ziarno, t: W.styl === 'dawny' || q.tP === undefined ? -1e4 : q.tP + ziarno * WZROST.plac.rozrzut + (W.wysokosc ? WZROST.plac.mur : 0) });
    }
  }
  return out;
}

/**
 * MURY COKOŁÓW pod placami (obraz, tylko na terenie): działki czekające i drukowane — [{ b (budynek), druk (druk ruszył: dom
 * widoczny w druku ma już swój mur, dom dawnego zestawu pojawi się dopiero gotowy i stoi na tym), t (start muru) }]. Mur stoi przed placem: plac rozwija się `plac.mur` s później.
 */
export function muryWzrostu(W, out = []) {
  out.length = 0;
  if (!W.wysokosc || W.styl === 'dawny') return out;
  for (const z of Object.values(W.strefy)) z.e.forEach((q, i) => {
    const j = z.druk[i];
    if (q.st !== 0 && q.st !== 1) return;
    out.push({ b: q.b, druk: q.st === 1 && !!j && j.tp !== null, t: q.tP === undefined ? -1e4 : q.tP + ((i * 0.618034) % 1) * WZROST.plac.rozrzut });
  });
  return out;
}

/**
 * RUSZTOWANIA (obraz): osłony aktywnych grup ulepszeń — po jednej na stary i nowy budynek grupy: { rzut (`rzutBudowy`), hw, hl
 * (półboki z zapasem), tR, hc, t0, v, hN, tL, tZ — podmiana, przy niej dach zamknięty; −1: zawsze }. Wysokość w chwili t (`wysokoscRusztowania`, materiał liczy to samo):
 * min(max(wznos, nadruk), opad) — wznos = clamp((t − tR) · `wznos`, 0, hc); nadruk (nowy) = clamp((t − t0) · v, 0, hN) +
 * `nad` (v — prędkość linii druku [m/s], 0 — druk nie ruszył); opad (od tL ≥ 0) = szczyt × (1 − (t − tL) / `opadanie`).
 */
export function rusztowaniaWzrostu(W, out = []) {
  out.length = 0;
  const R = WZROST.rusztowanie;
  for (const z of Object.values(W.strefy)) {
    const P = z.przejscie;
    if (!P) continue;
    for (const G of P.grupy) {
      if (G.st !== 1 || !G.os) continue;
      const O = G.os;
      for (const i of [...G.stare, ...G.nowe]) {
        const q = z.e[i], g = q.g;
        let t0 = 0, v = 0, hN = 0;
        // nowy styl: po podmianie zostaje niski płot, a dom drukuje się na widoku (pełna ściana do końca druku chowała pół ulicy)
        if (!q.stary && W.styl === 'dawny') {
          hN = g[5];
          if (q.st === 2) { t0 = -1e4; v = 1; } else { const d = drukBudynku(W, z.klucz, i); if (d && d.tempo > 0) { t0 = d.t0; v = d.tempo * g[5]; } }
        }
        const dawny = W.styl === 'dawny';
        // osłona ma wysokość tego, co zakrywa (nie najwyższego domu grupy); nowa 0,35 m wyżej od starych (ich wierzchy migotały); po zakryciu starych ich osłony opadają
        const hc = q.stary ? g[5] + R.nad : R.nad + 0.35 + Math.max(0, ...G.stare.filter((s) => zachodza(z.e[s].g, g)).map((s) => z.e[s].g[5]));
        const tL = q.stary && O.zakryte ? O.tZ : O.tL === null ? -1 : O.tL;
        out.push({ ...rzutBudowy(W, q), hw: g[3] / 2 + (dawny ? R.zapas : R.bok), hl: g[4] / 2 + (dawny ? R.zapas : R.przod), tR: O.tR, hc: dawny ? O.hc : hc, t0, v, hN, tL: dawny ? (O.tL === null ? -1 : O.tL) : tL, tZ: dawny ? -1 : O.tZ });
      }
    }
  }
  return out;
}
/** Wysokość rusztowania `r` (wpis `rusztowaniaWzrostu`) w chwili `t` [m]. */
export function wysokoscRusztowania(r, t) {
  const R = WZROST.rusztowanie, kl = (x, a, b) => Math.min(b, Math.max(a, x));
  const zj = r.tZ > 0 ? kl((t - r.tZ - R.odkrycie) / R.zjazd, 0, 1) : 0;
  const wz = kl((t - r.tR) * R.wznos, 0, r.hc + (Math.min(R.plot, r.hc) - r.hc) * zj * zj * (3 - 2 * zj));
  const nd = r.v > 0 ? kl((t - r.t0) * r.v, 0, r.hN) + R.nad : 0;
  const szczyt = Math.max(r.hc, r.hN > 0 ? r.hN + R.nad : 0);
  const op = r.tL >= 0 ? szczyt * kl(1 - (t - r.tL) / R.opadanie, 0, 1) : szczyt;
  return Math.min(Math.max(wz, nd), op);
}

/**
 * UKŁAD STREFY NA POZIOMIE `poziom` (`zabudujStrefeBudowy`): poziom ≥ sufitu — dzisiejszy układ (`strefaMiasta(…).budynki`,
 * te same obiekty: „od razu” bez zmian); niższy — liczony raz (pamięć miasta `pamiecPoziomow`, poza zapisem). `kluczZiarna`
 * — inny klucz do ziarna układu (przebudowa drogi na tym samym poziomie: układ jak poprzedniej strefy). Id `klucz/p<poziom>/<nr>`.
 */
export function budynkiPoziomu(miasto, klucz, poziom, kluczZiarna = klucz) {
  const w = strefaMiasta(miasto, klucz);
  if (!w) return null;
  if (poziom >= w.strefa.poziom && kluczZiarna === klucz) return w.budynki;
  if (!miasto.pamiecPoziomow) miasto.pamiecPoziomow = new Map();
  const kp = `${klucz}|${poziom}|${kluczZiarna}`;
  let lista = miasto.pamiecPoziomow.get(kp);
  if (!lista) {
    const styl = miasto.stan.zabudowa?.[w.strefa.typ] || null;
    lista = zabudujStrefeBudowy({ ...w.strefa, poziom, klucz: kluczZiarna }, { ziarno: miasto.stan.ziarno, katalog: miasto.katalog, styl, osiedla: !!miasto.stan.osiedla })
      .map((b, i) => ({ id: `${klucz}/p${poziom}${kluczZiarna === klucz ? '' : 'z'}/${i}`, strefa: klucz, ...b, poziom, postep: 1, stan: 0 }));
    if (miasto.pamiecPoziomow.size > 400) miasto.pamiecPoziomow.delete(miasto.pamiecPoziomow.keys().next().value);
    miasto.pamiecPoziomow.set(kp, lista);
  }
  return lista;
}
/** Poziom, na który strefa wzrostu idzie: w trakcie ulepszenia już ten wyższy. */
export const poziomDocelowy = (z) => (z.przejscie?.typ === 'ulepszenie' ? z.przejscie.cel : z.poziom);
/**
 * Układ strefy `klucz` po postawieniu albo zburzeniu budowli w strefie, która już stoi (`pop` — jej klucz we wzroście): domy zostają na miejscach, ustępują tylko
 * te pod nową działką, a na zwolnionej ziemi powstają nowe. null — to inna przebudowa i układ liczy się jak zwykle (`budynkiPoziomu`).
 */
export function budynkiPoBudowli(miasto, W, klucz, poziom, pop) {
  const w = strefaMiasta(miasto, klucz), p = strefaMiasta(miasto, pop), z = W?.strefy[pop], rdzen = (s) => (s.pelna || s).klucz;
  if (!w || !p || !z || poziomDocelowy(z) !== poziom || !wersjaDrog(klucz) || rdzen(w.strefa) !== rdzen(p.strefa)) return null;
  const stoja = z.e.filter((q) => !q.stary && q.st !== 6).map((q) => q.b), kp = `${klucz}|${poziom}|${pop}|${stoja.length}`;
  if (!miasto.pamiecPoziomow) miasto.pamiecPoziomow = new Map();
  let lista = miasto.pamiecPoziomow.get(kp);
  if (!lista) {
    const teraz = (w.strefa.dzialki || []).map(String), zwolnione = (p.strefa.dzialki || []).filter((q) => !teraz.includes(String(q)));
    lista = zabudujStrefeBudowy({ ...w.strefa, poziom }, { ziarno: miasto.stan.ziarno, katalog: miasto.katalog, styl: miasto.stan.zabudowa?.[w.strefa.typ] || null, osiedla: true, stoja, zwolnione })
      .map((b, i) => ({ id: `${klucz}/p${poziom}b/${i}`, strefa: klucz, ...b, poziom, postep: 1, stan: 0 }));
    miasto.pamiecPoziomow.set(kp, lista);
  }
  return lista;
}
/** Poziom, na którym strefa stoi we wzroście (null — strefy nie ma). */
export const poziomWzrostu = (W, k) => (W && W.strefy[k] ? W.strefy[k].poziom : null);

/** Zapis (kopia JSON). */
export function zapiszWzrost(W) { return kopia(W); }
/** Wczytanie zapisu (kopia); zły albo starszy zapis — null (strona: wszystko zbudowane). */
export function wczytajWzrost(dane) {
  if (!dane || dane.wersja !== WZROST.wersja || !Array.isArray(dane.drukarki) || typeof dane.strefy !== 'object') return null;
  const W = kopia(dane);
  W.pamiec = W.pamiec || {};
  return W;
}

/** Budynek zapisu należy do strefy, gdy jego środek leży w jej kształcie albo najwyżej tyle metrów za brzegiem. */
const POZA_STREFA = 13;
/**
 * UZGODNIENIE po wczytaniu zapisu, gdy układ stref zmienił się w kodzie (np. handel dzielony według klasy drogi, nowe wymiary biur, drogi
 * osiedli): klucze stref miasta są wtedy inne niż w stanie wzrostu. Budynki, które stały, STOJĄ DALEJ, z tym samym id (mieszkańcy i praca
 * zostają), i przechodzą do nowej strefy swojego typu, w której leżą. Resztę strefy uzupełniają place układu jej poziomu tam, gdzie nic nie
 * stoi. Czego nie da się przypisać, wypada, żeby nie zostały budynki bez strefy. Zabudowa wyższa, niż pozwala droga, dostaje poziom o
 * jeden niższy od sufitu: strefa dojrzeje i przebuduje się zwykłym przejściem, z pracownikami przechodzącymi do nowych budynków.
 *
 * Wołać raz, po `wczytajWzrost`, przed obrazem. `wejscie(b)` — budynek układu → wejście wzrostu (jak w `zastosujZmiany`). Zgodny zapis
 * wraca bez zmian. Zwraca { stare, strefy, zostaje, nowe, wypadlo } (liczby stref i budynków).
 */
export function uzgodnijStrefy(W, miasto, wejscie) {
  const sa = new Map(miasto.stan.strefy.map((s) => [s.klucz, s])), out = { stare: 0, strefy: 0, zostaje: 0, nowe: 0, wypadlo: 0 };
  const osierocone = Object.keys(W.strefy).filter((k) => !sa.has(k));
  if (!osierocone.length) return out;
  const stojace = [];
  for (const k of osierocone) {
    const z = W.strefy[k];
    out.stare++;
    for (const q of z.e) if (stoi(q.st)) stojace.push({ q, typ: z.typ, poziom: z.poziom, drogi: wersjaDrog(k) });
    for (const d of W.drukarki) if (d.cel && d.cel.k === k) zwolnij(W, d, W.czas);
    delete W.strefy[k];
  }
  // każdy budynek do strefy swojego typu, w której leży jego środek (na styku — do bliższej)
  const doStrefy = new Map();
  for (const s of sa.values()) if (!W.strefy[s.klucz]) doStrefy.set(s.klucz, []);
  for (const o of stojace) {
    let cel = null, naj = POZA_STREFA;
    for (const k of doStrefy.keys()) { const s = sa.get(k); if (s.typ !== o.typ) continue; const d = odlKsztaltu(s.ksztalt, o.q.g[0], o.q.g[1]); if (d < naj) { naj = d; cel = k; } }
    if (cel) doStrefy.get(cel).push(o); else out.wypadlo++;
  }
  for (const [k, lista] of doStrefy) {
    const s = sa.get(k), sufit = s.poziom, byl = lista.reduce((m, o) => Math.max(m, o.poziom), 1);
    const poziom = byl > sufit ? Math.max(1, sufit - 1) : byl;
    if (wersjaDrog(k) && lista.some((o) => o.drogi !== wersjaDrog(k))) {
      // zapis sprzed dróg osiedli albo z inną wersją układu: domy stoją tam, gdzie teraz biegną drogi, więc strefa przechodzi pod rusztowaniem
      const z = W.strefy[k] = { klucz: k, nr: W.nr++, typ: s.typ, poziom, sufit, e: [], kol: [], druk: {}, przejscie: null, dojrzewa: null };
      naUklad(W, z, lista.map((o) => o.q), (budynkiPoziomu(miasto, k, poziom) || []).map(wejscie));
      out.zostaje += lista.length; out.nowe += z.e.filter((q) => !stoi(q.st)).length; out.strefy++;
      continue;
    }
    const e = lista.map(({ q }) => { const c = kopia(q); c.b.strefa = k; c.st = 2; c.p = poziom; delete c.stary; return c; });
    out.zostaje += e.length;
    (budynkiPoziomu(miasto, k, poziom) || []).forEach((b, i) => {
      const c = wpis(wejscie(b), k, i, poziom, 0);
      if (lista.some((o) => zachodza(o.q.g, c.g))) return;
      c.tP = r3(W.czas); e.push(c); out.nowe++;
    });
    W.strefy[k] = { klucz: k, nr: W.nr++, typ: s.typ, poziom, sufit, e, kol: kolejnosc(W, k, e.map((_, i) => i), e), druk: {}, przejscie: null, dojrzewa: null };
    out.strefy++;
  }
  return out;
}
