// City builder — PODRÓŻE PO ROZRYWKĘ: jedyne miejsce, w którym rozstrzyga się KTO, SKĄD, DOKĄD, KIEDY i PO CO jedzie albo idzie.
// Czysty JS, bez three, DOM i Math.random.
//
//  - `wizyty(G, f)` — strumienie: ilu ludzi na miesiąc z domu (albo hotelu) do miejsca, ile minut, po co. Z nich krok rozrywki liczy
//    tłok, wpływy i zaspokojenie potrzeb.
//  - `podroze(G, od, do, out)` — te same strumienie jako pojedyncze wyjazdy w czasie gry. Nic nie zapamiętuje i nic nie zmienia:
//    ta sama chwila daje zawsze te same wyjazdy.
//  - `wyjazdyWidzow` — pełna lista widzów imprezy przy otwarciu bram, `moznaWracac` — czy już po niej.
//  - `rozlozRuch(...)` — obciążenie łączy, gdy tłum jedzie na stadion.
//
// AGENT (projekt ruchu ulicznego): pojazdy i piesi mają brać wyjazdy z `podroze`, nie losować własnych. Wynik dalej liczy strumień,
// a agent jest jego obrazem. Zwrotnie działa tylko czas: zator to większy `T` łącza w `G.siec`; po zmianie `T` podbij
// `G.rozrywka.wersjaCzasow`, wtedy dłuższy dojazd sam zmniejszy liczbę wizyt i popsuje ocenę imprezy.
import { ROZRYWKA } from './rozrywkaLiczby.js';
import { rytm, godzinaO } from './rozrywkaDoba.js';
import { DOJAZDY, czasyOdZrodel, czasOdZrodel, zatloczenie } from './gospodarkaDojazdy.js';

const C = ROZRYWKA;
/** Po co ktoś jedzie. */
export const CELE = Object.freeze({ PARK: 'park', MIASTECZKO: 'miasteczko', KASYNO: 'kasyno', IMPREZA: 'impreza' });

/** Ochota na dojazd trwający `t` minut (1 — pełna, 0 — za daleko). */
export const ochotaDojazdu = (t, Z = C.dojazd) => (t <= Z.dobry ? 1 : t >= Z.koniec ? 0 : 1 - (t - Z.dobry) / (Z.koniec - Z.dobry));
/** Ochota budynku `i` na miejsce `m` (0 — nieczynne albo za daleko): dojazd, cena, w kasynie luksusowym — poziom domu. */
export const ochotaMiejsca = (m, i, poziom) => (m.dziala ? ochotaDojazdu(minutyDo(m, i), m.d.dojazd) * m.ochotaCeny * (m.d.luksus && poziom < 3 ? C.kasyno.luksus.domy : 1) : 0);
/** Ochota przy cenie `cena`, gdy zwykła to `zwykla`. */
export function ochotaCeny(cena, zwykla) {
  const p = cena / zwykla, Q = C.cena;
  return p <= 1 ? Q.darmo - (Q.darmo - 1) * p : Math.max(Q.dno, 1 - (p - 1) * Q.wyzej);
}
/** Minuty pieszo z domu `b` do parku `m` albo Infinity poza zasięgiem (tani odsiew przed pierwiastkiem). */
export function spacer(b, m) {
  const dx = b.x - m.b.x, dy = b.y - m.b.y, d2 = dx * dx + dy * dy, r = b.r + m.b.r, z = m.d.min * C.pieszo.mNaMin + r;
  return d2 > z * z ? Infinity : Math.max(0, Math.sqrt(d2) - r) / C.pieszo.mNaMin;
}
/** Ile z siły parku zostaje po `min` minutach spaceru (0 — poza zasięgiem). */
export const bliskoscParku = (min, zasieg) => (min > zasieg ? 0 : min <= zasieg / 2 ? 1 : 1 - (1 - C.pieszo.brzeg) * (min / zasieg * 2 - 1));

/** Minuty dojazdu z budynku `i` do miejsca `m` (budynek świeższy niż ostatnie liczenie czasów — Infinity). */
export const minutyDo = (m, i) => (m.t && i < m.t.length ? m.t[i] : Infinity);
/** Czasy dojazdu z całego miasta do miejsca `m` (numer budynku → minuty). */
export function czasyDoMiejsca(G, m) {
  const zr = [G.kot[m.nr]], n = G.B.length;
  if (!m.t || m.t.length < n) m.t = new Float32Array(Math.ceil(n * 1.25) + 8);
  m.t.fill(Infinity);
  if (!zr[0]) return;
  m.T = czasyOdZrodel(G.siec, zr);
  for (let i = 0; i < n; i++) if (G.B[i] && G.kot[i]) m.t[i] = czasOdZrodel(G.siec, m.T, zr, G.kot[i]);
}

/**
 * Wszystkie strumienie wizyt: `f(skad, miejsce, osob, minuty, poCo, gosc)` — `skad` numer budynku w `G.B` (dom albo hotel, dla śpiących
 * na statku 0, czyli cytadela), `miejsce` wpis z `R.miejsca`, `osob` na miesiąc, `gosc` — partia gości albo null (mieszkańcy).
 */
export function wizyty(G, f) {
  const R = G.rozrywka, { B } = G, { parki, miasteczka, kasyna } = R.wg;
  const chceR = R.potrzebaMiasta > 0 ? Math.min(1, 0.3 + R.potrzebaMiasta) : 0.3;
  for (let i = 1; i < B.length; i++) {
    const b = B[i];
    if (!b || !(b.mieszka > 0) || b.plac) continue;
    const bogaci = b.grupa === 'patrycjusze';
    // park: idzie się do tych w zasięgu spaceru, chętniej do większego i bliższego
    if (parki.length) {
      let s = 0;
      for (const m of parki) { const t = m.dziala ? spacer(b, m) : Infinity; m.w = t < Infinity ? bliskoscParku(t, m.d.min) * m.d.sila : 0; m.min = t; s += m.w; }
      if (s > 0) for (const m of parki) if (m.w > 0) f(i, m, (b.mieszka * C.wizyty.park * m.w) / s, m.min, CELE.PARK, null);
    }
    if (bogaci) {                                                               // patrycjusze: tylko luksusowe kasyna, po równo
      let s = 0;
      for (const m of kasyna) { m.w = m.d.luksus ? ochotaMiejsca(m, i, 4) : 0; s += m.w; }
      if (s > 0) for (const m of kasyna) if (m.w > 0) f(i, m, (b.mieszka * C.patrycjusze.wizyty * Math.min(1, s) * m.w) / s, m.t[i], CELE.KASYNO, null);
      continue;
    }
    if (miasteczka.length) wybor(i, b, miasteczka, C.wizyty.miasteczko * chceR, CELE.MIASTECZKO, f);
    if (kasyna.length) wybor(i, b, kasyna, C.wizyty.kasyno, CELE.KASYNO, f);
  }
  // goście: z hotelu albo ze statku do kasyna (na miesiąc, choć zostają krócej); bogaci z luksusowego hotelu wolą luksusowe,
  // a gość dowolnego hotelu — kasyno z `zHotelu`
  for (const p of R.goscie) {
    let s = 0;
    const L = C.kasyno.luksus, zLuksusu = p.gdzie && B[p.gdzie] && B[p.gdzie].kl === 'hotel-luksusowy';
    for (const m of kasyna) { m.w = m.dziala ? m.d.goscie * ochotaDojazdu(minutyDo(m, p.gdzie)) * (m.d.luksus ? m.luksus * (zLuksusu ? L.zHotelu : 1) : p.gdzie && m.d.zHotelu ? m.d.zHotelu : 1) : 0; s += m.w; }
    if (!(s > 0)) continue;
    const na = (p.osob * C.miesiac * Math.min(1, s / 0.3)) / Math.max(1, p.do - p.od) / s;
    for (const m of kasyna) if (m.w > 0) f(p.gdzie, m, na * m.w, minutyDo(m, p.gdzie), CELE.KASYNO, p);
  }
}
/** Dojazd do jednego z miejsc na całe miasto: razem według najlepszego (kasyna: każde następne kusi bardziej), podział według ochoty. */
function wybor(i, b, miejsca, naOsobe, poCo, f) {
  let s = 0, naj = 0, nie = 1;
  for (const m of miejsca) {
    let w = ochotaMiejsca(m, i, b.poziom);
    if (w > naj) naj = w;
    if (m.d.pokusa) { w *= m.d.pokusa; nie *= 1 - w; }
    m.w = w; s += w;
  }
  if (!(s > 0)) return;
  const razem = b.mieszka * naOsobe * (poCo === CELE.KASYNO ? 1 - nie : naj);
  for (const m of miejsca) if (m.w > 0) f(i, m, (razem * m.w) / s, m.t[i], poCo, null);
}

// ------------------------------------------------------------------------------------------------ wyjazdy dla agentów

/** Liczba 0…1 z trzech liczb całkowitych (bez pamięci i bez Math.random). */
export function los01(a, b, c) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const POBYT = Object.freeze({ park: 12, miasteczko: 18, kasyno: 15 });
/**
 * WYJAZDY w przedziale czasu gry (`od`, `do`] [s], całe sekundy: dopisuje do `out` { skad, dokad (id budynków), kiedy, powrot [s],
 * osob, poCo, pieszo, min, gosc }. `gosc` — rodzaj gościa albo null. `grupa` — ile osób w jednym wyjeździe: większa daje mniej agentów
 * przy tej samej liczbie ludzi. Powrót jest tą samą drogą w chwili `powrot`.
 * Wizyty mają już rytm doby (`rozrywkaDoba.js`), agent nie nakłada własnego.
 * Widzowie imprez mają dodatkowo `impreza` (numer) i `naKiedy` (kiedy chcą być na miejscu); ich `osob` to prawdziwa liczba osób w pojeździe,
 * `grupa` ich nie dotyczy. Przed powrotem agent pyta `moznaWracac`.
 */
export function podroze(G, od, doo, out = [], grupa = 2) {
  const { B } = G, R = G.rozrywka, s0 = Math.floor(od) + 1, s1 = Math.floor(doo);
  if (s1 < s0) return out;
  // rytm doby: raz na sekundę i cel, średnia doby 1; miasto bez zegara — po równo
  const zegar = Number.isFinite(G.godzina), wagi = {};
  for (const c of Object.values(CELE)) wagi[c] = Array.from({ length: s1 - s0 + 1 }, (_, k) => (zegar ? rytm(c, godzinaO(G, s0 + k)) : 1));
  wizyty(G, (i, m, osob, min, poCo, gosc) => {
    if (!(min < Infinity)) return;
    const naSek = osob / C.miesiac / grupa, w = wagi[poCo];
    for (let s = s0; s <= s1; s++) {
      const n = Math.floor(naSek * w[s - s0] + los01(i * 31 + (gosc ? gosc.nr * 7 + 3 : 0), m.nr, s));
      for (let k = 0; k < n; k++) out.push({ skad: B[i].id, dokad: m.b.id, kiedy: s, powrot: s + POBYT[poCo], osob: grupa, poCo, pieszo: poCo === CELE.PARK, min, gosc: gosc ? gosc.rodzaj : null });
    }
  });
  // widzowie: gotowa lista imprezy, prawdziwa liczba osób w pojeździe
  for (const e of R.imprezy) {
    if (!e.wyjazdy) continue;
    for (const [i, ile, kiedy, naKiedy, pieszo, min, po] of e.wyjazdy) if (kiedy >= s0 && kiedy <= s1 && B[i]) out.push({ skad: B[i].id, dokad: e.stadion, kiedy, powrot: Math.round(e.koniec) + po, osob: ile, poCo: CELE.IMPREZA, pieszo: !!pieszo, min, gosc: null, impreza: e.nr, naKiedy });
  }
  return out;
}

/**
 * WYJAZDY WIDZÓW imprezy `e` na stadion `m`, liczone raz przy otwarciu bram: [[numer domu, osób, kiedy, naKiedy, pieszo 0/1, minut drogi,
 * ile s po końcu wraca], …] według chwili wyjazdu. Suma osób to dokładnie `e.widzow`. Sąsiedzi jadą razem, bo auto na każdą czwórkę
 * zatkałoby każdą ulicę. Przybycia układają się w tę samą krzywą co zapełnianie trybun; dalsi przyjeżdżają i ruszają odpowiednio.
 */
export function wyjazdyWidzow(G, m, e) {
  const Q = C.imprezy, P = Q.pojazdy, { B, kot } = G, S = m.b, out = [], jada = [];
  const dodaj = (i, ile, pieszo, min) => out.push([i, ile, 0, 0, pieszo, Math.round(min * 100) / 100, 0]);
  for (const [i, n] of e.zDomow) {
    const b = B[i], dx = b.x - S.x, dy = b.y - S.y, droga = Math.sqrt(dx * dx + dy * dy) * 1.3;
    if (droga > P.pieszo) { jada.push([i, n]); continue; }
    for (let z = n; z > 0; z -= P.grupa) dodaj(i, Math.min(z, P.grupa), 1, droga / C.pieszo.mNaMin);
  }
  const klucz = (i) => { const k = kot[i]; return k ? (k.l >= 0 ? k.l : -1 - k.w) : -1e9; };
  jada.sort((a, b) => klucz(a[0]) - klucz(b[0]) || (kot[a[0]]?.u || 0) - (kot[b[0]]?.u || 0) || a[0] - b[0]);
  // sąsiedzi z jednego odcinka: pełne autobusy, reszta (poniżej progu autobusu) autami z własnego domu
  const obok = (a, b) => { const dx = B[a].x - B[b].x, dy = B[a].y - B[b].y; return klucz(a) === klucz(b) && dx * dx + dy * dy <= P.razem * P.razem; };
  for (let a = 0; a < jada.length;) {
    let z = a, suma = 0;
    while (z < jada.length && obok(jada[a][0], jada[z][0])) suma += jada[z++][1];
    let wAucie = 0, od = jada[a][0];
    for (let q = a; q < z; q++) {
      let n = jada[q][1];
      while (n > 0) {
        const razem = wAucie + suma >= P.odAutobusu;                              // w autobusie i jeszcze na przystankach
        if (!razem) { const ile = Math.min(n, P.auto); dodaj(jada[q][0], ile, 0, minutyDo(m, jada[q][0])); n -= ile; suma -= ile; continue; }
        if (!wAucie) od = jada[q][0];
        const ile = Math.min(n, P.autobus - wAucie); wAucie += ile; n -= ile; suma -= ile;
        if (wAucie === P.autobus || suma === 0) { dodaj(od, wAucie, 0, minutyDo(m, od)); wAucie = 0; }
      }
    }
    a = z;
  }
  const wDrodze = (q) => (q[4] ? q[5] * 60 : q[5] < Infinity ? P.wyjazd + Math.max(0, q[5] - DOJAZDY.start) * 60 * P.tempo : 0);
  const kolej = out.map((q, k) => [wDrodze(q) + los01(q[0], e.nr, k) * 90, k]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), otwarcie = Math.ceil(e.otwarcie), start = Math.round(e.start);
  let siedzi = 0;
  for (const [, k] of kolej) {
    const q = out[k], u = (siedzi + q[1] / 2) / Math.max(1, e.widzow), jazda = wDrodze(q) * P.zapas;
    siedzi += q[1];
    const naKiedy = start - Q.przyjazd + (Q.przyjazd - Q.przed) * (0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, u)) / 3));                 // odwrócone „płynnie”
    q[2] = Math.round(Math.max(otwarcie + 2 + los01(q[0], k, e.nr) * P.rusza, naKiedy - jazda)); q[3] = Math.round(Math.max(naKiedy, q[2] + jazda / P.zapas));
    q[6] = Math.round(los01(k, e.nr, q[0]) * Q.wyjscie);
  }
  return out.sort((a, b) => a[2] - b[2] || a[0] - b[0]);
}
/**
 * Czy widz imprezy `nr` może już wracać w chwili `s`. `powrot` — plan z `podroze`. Przerwa bez prądu przesuwa koniec, a przerwana
 * impreza kończy się wcześniej, dlatego agent pyta tuż przed ruszeniem.
 */
export function moznaWracac(G, nr, powrot, s) {
  const e = G.rozrywka.imprezy.find((q) => q.nr === nr);
  if (!e) return true;                                                          // dawno po wszystkim albo stadion zburzono
  return e.stan === 'rozjazd' && s >= e.koniec + Math.max(0, Math.min(C.imprezy.wyjscie, powrot - Math.round(e.plan ?? e.koniec)));
}

// ------------------------------------------------------------------------------------------------ tłum na drogach

/** Przepustowość łączy sieci [osób na godzinę] — najwęższy odcinek; raz na sieć. */
function przepustowosc(S, R) {
  if (R.drogi && R.drogi.S === S) return R.drogi.P;
  const P = new Float64Array(S.lacza.length).fill(Infinity), Q = C.imprezy.przepustowosc;
  S.stan.krawedzie.forEach((k, e) => { const l = S.lacze[e]; P[l] = Math.min(P[l], Q[k.klasa] ?? Q.ulica); });
  R.drogi = { S, P };
  return P;
}
/**
 * Tłum `ludzie` ([numer domu, osób] …) jedzie do miejsca `m` w ciągu godziny najkrótszą drogą. Zwraca { tlok: Float64Array (łącze →
 * obciążenie ÷ przepustowość), dom(i) — najgorsze miejsce po drodze z domu i, naj — najgorsze w mieście }.
 * Gdy po ulicach jeżdżą agenci (`G.agenciCzynni`), tłum już jest w ruchu, więc `tlok` to prawdziwy korek: `T / T0` łącza minus `LUZ`.
 */
const LUZ = 0.3;
export function rozlozRuch(G, m, ludzie) {
  const S = G.siec, P = przepustowosc(S, G.rozrywka), T = m.T, cel = G.kot[m.nr], N = S.op.length, tlok = new Float64Array(S.lacza.length);
  if (!T || !cel) return { tlok, dom: () => Infinity, naj: 0 };
  // rodzic węzła — łącze, którym jedzie się dalej do celu (−1 — wprost na łącze celu)
  const rodzic = new Int32Array(N).fill(-1), wez = new Float64Array(N), kol = [];
  for (let v = 0; v < N; v++) {
    if (T[v] === Infinity) continue;
    kol.push(v);
    let best = Infinity;
    if (cel.l >= 0) { const L = S.lacza[cel.l]; if (v === L.a) best = cel.u + S.op[v]; if (v === L.b) best = Math.min(best, L.T - cel.u + S.op[v]); } else if (v === cel.w) best = -1;
    for (const l of S.sas[v]) { const L = S.lacza[l], u = L.a === v ? L.b : L.a, t = T[u] + L.T + S.op[v]; if (u !== v && T[u] < T[v] && t < best - 1e-4) { best = t; rodzic[v] = l; } }
  }
  const koniec = (k) => { const L = S.lacza[k.l]; return T[L.a] + k.u <= T[L.b] + L.T - k.u ? L.a : L.b; };
  const wlasne = (k) => k.l >= 0 && k.l === cel.l;
  for (const [i, osob] of ludzie) {
    const k = G.kot[i];
    if (!k || k.c !== cel.c) continue;
    if (k.l >= 0) tlok[k.l] += osob;
    if (!wlasne(k)) wez[k.l < 0 ? k.w : koniec(k)] += osob;
  }
  kol.sort((a, b) => T[b] - T[a] || a - b);
  for (const v of kol) {
    const l = rodzic[v];
    if (l < 0) { if (cel.l >= 0) tlok[cel.l] += wez[v]; continue; }
    tlok[l] += wez[v];
    wez[S.lacza[l].a === v ? S.lacza[l].b : S.lacza[l].a] += wez[v];
  }
  let naj = 0;
  for (let l = 0; l < tlok.length; l++) { tlok[l] = G.agenciCzynni ? zatloczenie(S, l) - LUZ : P[l] === Infinity ? 0 : tlok[l] / P[l]; if (tlok[l] > naj) naj = tlok[l]; }
  const max = new Float64Array(N), wCelu = cel.l >= 0 ? tlok[cel.l] : 0;
  for (let q = kol.length - 1; q >= 0; q--) {
    const v = kol[q], l = rodzic[v];
    max[v] = l < 0 ? wCelu : Math.max(tlok[l], max[S.lacza[l].a === v ? S.lacza[l].b : S.lacza[l].a]);
  }
  const dom = (i) => { const k = G.kot[i]; return !k || k.c !== cel.c ? Infinity : wlasne(k) ? tlok[k.l] : Math.max(k.l >= 0 ? tlok[k.l] : 0, max[k.l < 0 ? k.w : koniec(k)]); };
  return { tlok, dom, naj };
}
