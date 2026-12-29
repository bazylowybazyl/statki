// CIĄG BUDOWY JEDNEGO DOMU (użytkownik 2026-12-28: „Cały ciąg na jednym domu: druk, kontener, drony, próba prądu, światła”).
// Czysty moduł, bez three i DOM. `ulozCiag` raz układa cały plan: kontener, kolejność montażu, loty dronów, instalacje, próbę prądu.
// Dalej wszystko jest FUNKCJĄ CZASU budowy: `kontenerCiagu(C, t)`, `dronCiagu(C, j, t)`, `elementCiagu(C, i, t)`… Nic nie ma własnego
// zegara, więc pauza, 3×, zapis w środku i cofnięcie działają same, a do zapisu wystarczą wejścia planu.
//
// UKŁAD: model domu (x wzdłuż ulicy, front przy −y, z od gruntu przy domu), sekundy od początku druku.
//
// Element ma jedno życie: leży złożony w kontenerze (na płasko, najpotrzebniejsze na wierzchu) → dron podnosi go, a prefabrykat się
// rozkłada → leci torem, który nie przechodzi przez ściany → wsuwa się w swoje miejsce od zewnątrz. Front drony obsługują wprost, tył,
// boki i dach — górą, nad własnym dachem, bo sąsiednie domy stoją obok.

export const CIAG = Object.freeze({
  wersja: 1,
  dronow: 28,
  kontener: Object.freeze({ dl: 6.06, sz: 2.44, wy: 2.59, podloga: 0.17, stosy: 2, dlaDronow: 0.55, x: 5.5 }),
  // chwile względem początku druku [s]; montaż zaczyna się po rozłożeniu kontenera i nie wcześniej niż po druku
  postoj: -9.7, wyprzedzenie: 23.7,                          // auto stoi pod dźwigowym; tyle przed drukiem zaczyna się dostawa (druk na nią czeka)
  rozlozenie: 1.8, montaz: 33,                           // montaż: tyle trwa praca dronów
  proba: 5, przedProba: 0.8, skladanie: 1.6, wyjazd: 10,
  odKraweznika: 2.1,       // oś auta, kontenera i dźwigowego na chodniku, gdy nikt nie poda miejsca [m]
  auto: Object.freeze({ cofa: 27, jedzie: 6, przed: 90 }),          // po pusty zatrzymuje się tyle metrów za kontenerem i cofa; tyle sekund i metrów jedzie tam ulicą
  dzwig: Object.freeze({ wys: 6.1, unosi: 1.25, przejscie: 4.5, nogi: 4, czeka: Object.freeze([10.5, 9.5, 8.5, 11.5, 7.6]), polDl: 3.9 }),      // `czeka` — jak daleko od kontenera stoi w czasie montażu
  nosny: Object.freeze({ leci: 5, opuszcza: 2, x: 70, y: 45, z: 40 }),   // dron, który przynosi i zabiera dźwigowego
  lot: Object.freeze({ v: 17, podjecie: 0.55, montaz: 0.6, odstep: 0.16, najszybciej: 2.2 }),
  pas: 0.55,               // drony lecą na różnych wysokościach co tyle [m]
  zwojow: 4,               // zwoje instalacji na piętro
  instalacja: 2.6          // tyle rozwija się jeden zwój [s]
});
/** Grubość złożonego elementu w stosie [m]. */
const ZLOZONY = Object.freeze({ okno: 0.04, drzwi: 0.10, balustrada: 0.04, meble: 0.10, urzadzenie: 0.45, panel: 0.08, lampa: 0.05, zwoj: 0.08 });
const klamra = (x, a, b) => (x < a ? a : x > b ? b : x);
export const gladko = (x) => { const t = klamra(x, 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function los(a, b) { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// ------------------------------------------------------------------------------------------------ tory

/** Łamana → równo próbkowana droga z zaokrąglonymi narożami: { p: Float64Array xyz, L }. */
export function tor(punkty, r = 3) {
  const q = [punkty[0]];
  for (let i = 1; i < punkty.length - 1; i++) {
    const a = punkty[i - 1], b = punkty[i], c = punkty[i + 1], la = odl(a, b), lc = odl(b, c), k = Math.min(r, la / 2, lc / 2);
    if (k < 0.05) { q.push(b); continue; }
    const s = [0, 1, 2].map((j) => b[j] + (a[j] - b[j]) * k / la), e = [0, 1, 2].map((j) => b[j] + (c[j] - b[j]) * k / lc);
    for (let n = 0; n <= 6; n++) { const u = n / 6; q.push([0, 1, 2].map((j) => (1 - u) * (1 - u) * s[j] + 2 * u * (1 - u) * b[j] + u * u * e[j])); }
  }
  q.push(punkty[punkty.length - 1]);
  const d = [0];
  for (let i = 1; i < q.length; i++) d.push(d[i - 1] + odl(q[i - 1], q[i]));
  const L = d[d.length - 1], n = Math.max(2, Math.min(64, Math.ceil(L / 1.2) + 1)), p = new Float64Array(n * 3);
  for (let i = 0, k = 0; i < n; i++) {
    const s = L * i / (n - 1);
    while (k < q.length - 2 && d[k + 1] < s) k++;
    const u = d[k + 1] > d[k] ? (s - d[k]) / (d[k + 1] - d[k]) : 0;
    for (let j = 0; j < 3; j++) p[3 * i + j] = q[k][j] + (q[k + 1][j] - q[k][j]) * u;
  }
  return { p, L };
}
const odl = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
/** Punkt toru po ułamku drogi `u` → out [x, y, z]. */
export function naTorze(T, u, out) {
  const n = T.p.length / 3 - 1, f = klamra(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i;
  for (let j = 0; j < 3; j++) out[j] = mix(T.p[3 * i + j], T.p[3 * i + 3 + j], k);
  return out;
}

// ------------------------------------------------------------------------------------------------ układanie planu

/**
 * Postój auta na prostej ulicy, gdy nikt nie poda prawdziwego: ulica prawostronna, dom po prawej ręce kierowcy (jazda ku −x). Pola:
 * { x, y — środek kontenera na ziemi i na stojącym aucie, kier — ±1 kierunek jazdy, naWozie — środek kontenera względem punktu auta, slupy — [x latarni…],
 *   dojazdCzas, dojazd(t ≤ 0, o), odjazd(t ≥ 0, o) → o = [x, y, kurs], fałsz — auta nie widać }.
 */
export function prostyPostoj(x, y, { kier = -1, slupy = [] } = {}) {
  const dx = -1.0, stoi = x - kier * dx, jezdnia = 4.4, v = 11;
  // `s` — metry do postoju wzdłuż jazdy; z chodnika na jezdnię auto schodzi łukiem między 4 a 20 m od miejsca
  const poza = (s, o) => { const u = klamra((Math.abs(s) - 4) / 16, 0, 1), b = -jezdnia * gladko(u), db = -jezdnia * 6 * u * (1 - u) / 16 * Math.sign(s); o[0] = stoi + kier * s; o[1] = y + b; o[2] = (kier > 0 ? 0 : Math.PI) + kier * Math.atan(db); return true; };
  return {
    x, y, kier, naWozie: dx, slupy, dojazdCzas: 13,
    dojazd: (t, o) => (t >= -13 ? poza(-(t > -v / 1.7 ? 0.85 * t * t : 0.85 * (v / 1.7) ** 2 + v * (-t - v / 1.7)), o) : false),
    odjazd: (t, o) => { const s = t < 6 ? 0.6 * t * t : 21.6 + 7.2 * (t - 6); return s < 110 ? poza(s, o) : false; }
  };
}
/**
 * Plan ciągu. `podzial` — z `podzielDom` (elementy, obrys), `druk` — czas druku [s], `h0`, `hp`, `kondygnacje`, `ziarno`, `krawedz` — y krawężnika,
 * `postoj` — miejsce auta (`prostyPostoj`), `dz` — o ile chodnik przy kontenerze leży wyżej niż podłoga domu, `spadek(x)` — o ile chodnik w x leży
 * wyżej niż tam (ulica na stoku). Zwraca zamrożony układ czytany przez funkcje poniżej.
 */
export function ulozCiag({ podzial, druk, h0, hp, kondygnacje, ziarno = 1, krawedz = null, postoj = null, dz = 0, spadek = null, dronow = CIAG.dronow }) {
  const E = podzial.obrys, K = CIAG.kontener, zD = E.z, D = CIAG.dzwig;
  const kr = krawedz ?? E.y0 - 5.5, P = postoj ?? prostyPostoj(-K.x, kr + CIAG.odKraweznika), yK = P.y, C = {
    druk, dronow, ziarno, dz, spadek, h0, hp, kondygnacje, obrys: E, kontener: { x: P.x, y: yK, dl: K.dl, sz: K.sz, wy: K.wy }, krawedz: kr, postoj: P
  };
  const t = C.t = { postoj: CIAG.postoj, wjazd: CIAG.postoj - P.dojazdCzas };
  // chwyt i odstawienie trwają po ok. 4 s: szybciej kontener przestaje być ciężki (pomiar sesji modeli)
  t.chwyt = t.postoj + 1.2; t.odjazd = t.chwyt + 3;
  t.opuszcza = t.odjazd + 3.9; t.postawiony = t.opuszcza + 3;
  t.odchodzi = t.postawiony + 1.5 + D.nogi; t.otwiera = t.odchodzi + 2.3; t.otwarty = t.otwiera + CIAG.rozlozenie;
  t.start = Math.max(t.otwarty + 0.3, druk + 0.6);
  // dźwigowy stoi już rozstawiony, gdy auto pod niego wjeżdża
  t.naMiejscu = t.postoj - 3; t.przylatuje = t.naMiejscu - CIAG.nosny.opuszcza - CIAG.nosny.leci;
  // w czasie montażu czeka obok: tam, gdzie nie ma latarni, najchętniej z dala od drzwi i dla auta z tyłu
  const drzwi = podzial.elementy.find((e) => e.rodzaj === 'drzwi') || { s: [0, E.y0, 1.5] }, odDrzwi = P.x >= drzwi.s[0] ? 1 : -1;
  let naj = -Infinity;
  for (const d of D.czeka) for (const s of [odDrzwi, -odDrzwi]) {
    const a = Math.min(P.x, P.x + s * d) - D.polDl, b = Math.max(P.x, P.x + s * d) + D.polDl, w = -10 * P.slupy.filter((x) => x > a && x < b).length - (s === odDrzwi ? 0 : 2) - Math.abs(d - 10.5) * 0.3;
    if (w > naj) { naj = w; C.czeka = P.x + s * d; }
  }
  cofanie(C);
  // 1. zadania: zwoje instalacji (wchodzą przez otwory okien), potem elementy piętrami; na końcu dach i lampy przy wejściu
  const zad = [], el = podzial.elementy.map((e, i) => ({ ...e, i, yaw: YAW[e.strona] }));
  const otwory = (f, str) => el.filter((e) => e.rodzaj === 'okno' && e.pietro === f && e.strona === str).sort((a, b) => a.s[0] - b.s[0]);
  C.zwoje = []; C.rury = [];
  for (let f = 0; f < kondygnacje; f++) for (const str of ['przod', 'tyl']) {
    const o = otwory(f, str), ile = Math.min(CIAG.zwojow / 2, o.length);
    for (let k = 0; k < ile; k++) {
      const e = o[Math.floor((k + 0.5) * o.length / ile)], z = { nr: C.zwoje.length, pietro: f, n: e.n, s: [e.s[0] - e.n[0] * 1.3, e.s[1] - e.n[1] * 1.3, e.s[2] + Math.min(0.6, e.b[2] * 0.25)], otwor: e.s };
      C.zwoje.push(z); zad.push({ zwoj: z.nr, etap: 0, pietro: f, s: z.s, n: e.n, strona: str, b: [0.6, 0.3, 0.6], rodzaj: 'zwoj' });
    }
  }
  const ETAP = { okno: 1, drzwi: 1, meble: 2, balustrada: 3, urzadzenie: 4, panel: 4, lampa: 5 };
  for (const e of el) { const dach = e.strona === 'dach'; zad.push({ el: e.i, etap: dach ? 4 : ETAP[e.rodzaj], pietro: e.pietro, s: e.s, n: e.n, strona: e.strona, b: e.b, rodzaj: e.rodzaj }); }
  // kolejność: okna idą piętrami tuż za instalacją, za nimi meble loggii i balustrady tego piętra, dach i lampy na końcu
  const waga = (z) => (z.etap === 0 ? z.pietro * 1.0 : z.etap >= 4 ? 100 + z.etap : z.pietro * 1.6 + 1.2 + z.etap * 0.9) + 0.25 * los(ziarno * 31 + (z.el ?? -1 - z.zwoj), 7);
  zad.sort((a, b) => waga(a) - waga(b));
  // 2. stosy w kontenerze: najpierw zdejmowane leży na wierzchu
  const kopiec = new Array(K.stosy).fill(0), kolejka = zad.map((z, i) => ({ z, i, stos: i % K.stosy }));
  // cały dom ma się zmieścić pod dachem kontenera, więc przy większym elementy składają się cieniej
  const wysoko = [0, 0, 0, 0]; for (const q of kolejka) wysoko[q.stos] += ZLOZONY[q.z.rodzaj];
  const cienko = Math.min(1, (K.wy - K.podloga - 0.3) / Math.max(...wysoko));
  for (const q of [...kolejka].reverse()) {
    const z = q.z, gr = ZLOZONY[z.rodzaj] * cienko, bok = K.dl / K.stosy - 0.2, [w, h] = z.rodzaj === 'zwoj' ? [0.6, 0.6] : plaskie(z);
    z.gr = gr; z.ciasno = Math.min(1, bok / w, (K.sz - 0.2 - K.dlaDronow) / h);
    z.lezy = [P.x + (q.stos - (K.stosy - 1) / 2) * (K.dl / K.stosy), yK - K.dlaDronow / 2, dz + K.podloga + kopiec[q.stos] + gr / 2];
    kopiec[q.stos] += gr;
  }
  C.kopiec = kopiec;
  // 3. loty: następne zadanie bierze dron, który najwcześniej wróci; z kontenera podnosi się po kolei
  const wolny = Array.from({ length: dronow }, (_, j) => ({ j, t: 0 })), pr = CIAG.lot, loty = Array.from({ length: dronow }, () => []);
  const gotowePietro = new Float64Array(kondygnacje + 1);            // instalacja piętra, zanim ktoś zamknie otwór
  let slot = 0, koniec = 0;
  const odl2 = (z, j) => { const a = drogaDo(C, z, j); return { T: tor(a, 2.6), L: 0 }; };
  for (const z of zad) {
    wolny.sort((a, b) => a.t - b.t || a.j - b.j);
    const d = wolny[0], { T } = odl2(z, d.j), dt = Math.max(1.1, T.L / pr.v);
    let t0 = Math.max(d.t, slot);
    if (z.etap === 1) t0 = Math.max(t0, (gotowePietro[z.pietro] || 0) - pr.podjecie - dt + 0.4);
    slot = t0 + pr.odstep;
    const t1 = t0 + pr.podjecie, t2 = t1 + dt, t3 = t2 + pr.montaz, t4 = t3 + Math.max(1.6, T.L / pr.v);
    Object.assign(z, { dron: d.j, H: kolejkaNad(z, d.j), T, t0, t1, t2, t3, t4 });
    if (z.etap === 0) gotowePietro[z.pietro] = Math.max(gotowePietro[z.pietro], t3 + CIAG.instalacja * 0.6);
    loty[d.j].push(z); d.t = t4; koniec = Math.max(koniec, t3);
  }
  // 4. całość w zadanym czasie: gdy planowo wyszło dłużej, wszyscy lecą szybciej, ale w granicach
  const skala = klamra(koniec / CIAG.montaz, 0.75, pr.najszybciej);
  for (const z of zad) for (const k of ['t0', 't1', 't2', 't3', 't4']) z[k] = t.start + z[k] / skala;
  zad.forEach((z, i) => { z.nr = i; });
  C.skala = skala; C.zadania = zad; C.loty = loty;
  C.elementy = el.map((e) => { const z = zad.find((q) => q.el === e.i); return { ...e, zad: z }; });
  for (const z of zad) if (z.zwoj !== undefined) C.zwoje[z.zwoj].zad = z;
  t.zmontowane = t.start + koniec / skala;
  // 5. instalacje: zwój rozwija się od otworu pod stropem w obie strony
  for (const z of C.zwoje) rury(C, z);
  // 6. przewód od szafki przy ulicy do wejścia, dwa roboty
  const szafka = [drzwi.s[0] - 9 * odDrzwi, C.krawedz + 0.8, 0];
  C.przewod = { szafka, T: tor([[szafka[0], szafka[1], 0], [drzwi.s[0] - 5 * odDrzwi, C.krawedz + 1.6, 0], [drzwi.s[0] - 1.2 * odDrzwi, E.y0 - 3.2, 0], [drzwi.s[0] - 1.2 * odDrzwi, E.y0 + 0.4, 0]], 2), t0: Math.max(4, druk * 0.5), t1: t.start + 5 };
  // 7. próba prądu, składanie, odjazd
  t.proba = t.zmontowane + CIAG.przedProba; t.poProbie = t.proba + CIAG.proba;
  t.wroc = Math.max(...zad.map((z) => z.t4));
  t.sklada = t.wroc + 0.3; t.zlozony = t.sklada + CIAG.skladanie;
  t.wrocil = t.sklada + 4.1; t.chwyt2 = t.wrocil + CIAG.dzwig.nogi + 2; t.podniesiony = t.chwyt2 + 2.7;
  t.wraca = t.podniesiony - 2.6; t.jedziePo = t.wraca - 0.4 - CIAG.auto.jedzie; t.podjechal = t.podniesiony + 2.9;
  t.zabrany = t.podjechal + 2.2; t.rusza = t.zabrany + 0.4; t.koniec = t.rusza + CIAG.wyjazd;
  return C;
}
/** Droga cofania: `odjazd` od końca, równo co kawałek drogi → C.cofa = [x, y, kurs]×(N + 1), od miejsca postoju. */
function cofanie(C) {
  const P = C.postoj, N = 48, q = [], o = [0, 0, 0]; let L = 0;
  for (let t = 0; t < 40 && L < CIAG.auto.cofa && P.odjazd(t, o); t += 0.05) { const k = q[q.length - 1]; if (k) L += Math.sqrt((o[0] - k[0]) ** 2 + (o[1] - k[1]) ** 2); q.push([o[0], o[1], o[2], L]); }
  C.cofa = new Float64Array((N + 1) * 3);
  for (let i = 0, k = 0; i <= N; i++) { const s = L * i / N; while (k < q.length - 2 && q[k + 1][3] < s) k++; const a = q[k], b = q[k + 1], u = b[3] > a[3] ? klamra((s - a[3]) / (b[3] - a[3]), 0, 1) : 0; for (let j = 0; j < 3; j++) C.cofa[3 * i + j] = mix(a[j], b[j], u); }
}
const YAW = Object.freeze({ przod: 0, tyl: Math.PI, lewo: -Math.PI / 2, prawo: Math.PI / 2, dach: 0, plac: 0 });
/** Boki leżącego elementu: dłuższy wzdłuż kontenera. */
function plaskie(z) {
  const naScianie = z.n[2] === 0, w = naScianie ? (z.n[0] ? z.b[1] : z.b[0]) : z.rodzaj === 'lampa' ? z.b[2] : z.b[0], h = naScianie ? z.b[2] : z.b[1];
  return [Math.max(w, 0.2), Math.max(h, 0.2)];
}
/** Gdzie jest dron, gdy element jest na miejscu: od zewnątrz ściany albo z góry. */
function chwyt(z, o = 0) {
  const n = z.n;
  return n[2] ? [z.s[0], z.s[1], z.s[2] + z.b[2] / 2 + 0.4 + o] : [z.s[0] + n[0] * (Math.min(z.b[0], z.b[1]) / 2 + 0.55 + o), z.s[1] + n[1] * (Math.min(z.b[0], z.b[1]) / 2 + 0.55 + o), z.s[2]];
}
/** Gdzie dron `j` czeka na swoją kolej nad stosem: rzędami na różnych wysokościach. */
const kolejkaNad = (z, j) => [z.lezy[0] + ((j % 5) - 2) * 0.35, z.lezy[1] - 1.2 - (j % 4) * 1.25, 4.6 + Math.floor(j / 4) * 1.15];
/** Łamana drona od stosu do miejsca montażu (dla `chwyt`), nie przechodząca przez dom. */
function drogaDo(C, z, j) {
  const E = C.obrys, S = [z.lezy[0], z.lezy[1], z.lezy[2] + 0.6], g = CIAG.pas * (j % 8), K = chwyt(z), n = z.n, yO = C.kontener.y - 0.5 - (j % 3) * 0.7;
  const zG = E.z + 6.2 + g, nadS = [S[0], S[1], Math.max(S[2] + 2.2, 5)];
  // wejście prostopadle do ściany z odległości, przy której mieści się cały element
  const przed = 3.2 + Math.max(z.b[0], z.b[1]) * 0.15;
  if (z.strona === 'plac') return z.s[1] < E.y0 - 0.3 ? [S, nadS, [z.s[0], Math.min(z.s[1], E.y0 - 2), Math.max(6, K[2] + 2)], K] : [S, nadS, [S[0], yO, zG], [z.s[0], z.s[1], zG], K];
  if (z.strona === 'dach') return [S, nadS, [S[0], yO, zG], [z.s[0], z.s[1], zG], K];
  // tam, gdzie czeka dźwigowy, dron schodzi z oknem tuż przy ścianie, a nie przez niego
  if (z.strona === 'przod' && K[2] < 7.4 && Math.abs(K[0] - C.czeka) < CIAG.dzwig.polDl + 1.4) return [S, nadS, [mix(S[0], K[0], 0.35), Math.min(yO, E.y0 - przed), 8.4 + 0.3 * g], [K[0], E.y0 - 2.4, 8.2 + 0.2 * g], [K[0], Math.min(K[1], E.y0 - 0.9), K[2] + 0.4], K];
  if (z.strona === 'przod') return [S, nadS, [mix(S[0], K[0], 0.35), Math.min(yO, E.y0 - przed), Math.max(5, K[2] + 0.3 * g)], [K[0], E.y0 - przed, K[2]], K];
  const w = z.strona === 'tyl' ? [K[0], E.y1 + przed] : [n[0] < 0 ? E.x0 - przed * 0.75 : E.x1 + przed * 0.75, K[1]];
  return [S, nadS, [S[0], yO, zG], [w[0], w[1], zG], [w[0], w[1], K[2]], K];
}
/** Rury i przewody jednego zwoju: ciąg pod stropem wzdłuż ściany i odgałęzienia do wnętrza. */
function rury(C, z) {
  const E = C.obrys, dol = z.pietro ? C.h0 + (z.pietro - 1) * C.hp : 0, gora = dol + (z.pietro ? C.hp : C.h0) - 0.42, y = z.n[1] < 0 ? E.y0 + 2.9 : E.y1 - 2.9, x = z.s[0], t0 = z.zad.t3, T = CIAG.instalacja / Math.sqrt(C.skala);
  const pol = (E.x1 - E.x0) / CIAG.zwojow - 0.4, x0 = Math.max(E.x0 + 1.2, x - pol), x1 = Math.min(E.x1 - 1.2, x + pol), wg = z.n[1] < 0 ? 1 : -1;
  const dodaj = (a, b, gr, rodzaj, od, dokad) => C.rury.push({ a, b, gr, rodzaj, t0: t0 + T * od, t1: t0 + T * dokad });
  for (const [dy, dz, gr, rodzaj] of [[0, 0, 0.14, 'rura'], [0.28, 0.02, 0.09, 'rura2'], [0.5, 0.06, 0.06, 'przewod']]) {
    for (const k of [x0, x1]) dodaj([x, y + wg * dy, gora - dz], [k, y + wg * dy, gora - dz], gr, rodzaj, 0, 0.7);
    for (let k = 0; k < 3; k++) { const xx = mix(x0, x1, (k + 0.5) / 3), u = Math.abs(xx - x) / Math.max(1, Math.max(x1 - x, x - x0)); dodaj([xx, y + wg * dy, gora - dz], [xx, y + wg * 5.2, gora - dz], gr * 0.8, rodzaj, 0.7 * u, 0.7 * u + 0.3); }
  }
  // z góry strop zasłania sufit, dlatego instalację widać przez otwory także na podłodze i w pionach przy oknach
  const yP = z.n[1] < 0 ? E.y0 + 1.7 : E.y1 - 1.7;
  for (const [dy, gr, rodzaj] of [[0, 0.16, 'rura'], [0.32, 0.13, 'rura2'], [0.6, 0.08, 'przewod']]) for (const k of [x0, x1]) dodaj([x, yP + wg * dy, dol + 0.34], [k, yP + wg * dy, dol + 0.34], gr, rodzaj, 0.1, 0.75);
  for (const [dx, gr, rodzaj] of [[-0.5, 0.14, 'rura'], [-0.22, 0.12, 'rura2'], [0.1, 0.08, 'przewod']]) for (const k of [0.12, 0.5, 0.88]) { const xx = mix(x0, x1, k) + dx; dodaj([xx, yP + wg * 1.0, dol + 0.3], [xx, yP + wg * 1.0, gora], gr, rodzaj, 0.35, 0.95); }
}

// ------------------------------------------------------------------------------------------------ odczyt w chwili t

/** Kontener: { x, y, z, kurs, otwarcie 0…1 (do połowy dach, potem ściana od ulicy), widac, wDzwigu }. */
export function kontenerCiagu(C, t, out = {}) {
  const T = C.t, K = C.kontener, A = autoCiagu(C, t, _a), zP = PLATFORMA.z, zG = CIAG.dzwig.unosi, dx = C.postoj.naWozie;
  out.otwarcie = t < T.otwiera ? 0 : t < T.sklada ? klamra((t - T.otwiera) / CIAG.rozlozenie, 0, 1) : 1 - klamra((t - T.sklada) / CIAG.skladanie, 0, 1);
  out.x = K.x; out.y = K.y; out.z = C.dz; out.kurs = 0; out.widac = true; out.wDzwigu = false;
  if (t < T.chwyt || t >= T.zabrany) { out.x = A.x + Math.cos(A.kurs) * dx; out.y = A.y + Math.sin(A.kurs) * dx; out.z = A.z + zP; out.kurs = A.kurs; out.widac = A.widac; } else if (t < T.postawiony) {
    // w górę z ramy, auto odjeżdża, w dół na chodnik
    out.wDzwigu = true; out.z = C.dz + mix(mix(zP, zG, gladko((t - T.chwyt) / (T.odjazd - T.chwyt - 0.3))), 0, gladko((t - T.opuszcza) / (T.postawiony - T.opuszcza)));
  } else if (t >= T.chwyt2) { out.wDzwigu = true; out.z = C.dz + mix(mix(0, zG, gladko((t - T.chwyt2) / (T.podniesiony - T.chwyt2))), zP, gladko((t - T.podjechal) / (T.zabrany - T.podjechal))); }
  return out;
}
/** Rama ciężarówki: wysokość, długość i szerokość auta. */
export const PLATFORMA = Object.freeze({ z: 0.85, dl: 10.24, sz: 2.8 });
const _a = {}, _k = {}, _s = [0, 0, 0], _o = [0, 0, 0];
/**
 * Ciężarówka: { x, y, z (jezdnia albo chodnik pod nią), kurs, widac }. Wjeżdża pod dźwigowego i odjeżdża spod kontenera do przodu. Po pusty przejeżdża ulicą
 * obok, staje i cofa na chodnik. AGENT: musi cofać, bo szoferka nie przejdzie pod kontenerem, który wisi najwyżej 1,25 m nad ziemią.
 */
export function autoCiagu(C, t, out = {}) {
  const T = C.t, P = C.postoj, o = _o, Q = C.cofa, N = Q.length / 3 - 1;
  P.odjazd(0, o); out.widac = true;
  if (t < T.postoj) out.widac = P.dojazd(t - T.postoj, o);
  else if (t < T.odjazd) out.widac = true;
  else if (t < T.jedziePo) out.widac = P.odjazd(t - T.odjazd, o);
  else if (t < T.wraca) { const u = 1 - klamra((t - T.jedziePo) / CIAG.auto.jedzie, 0, 1), k = Q[3 * N + 2], d = CIAG.auto.przed * u * u; o[0] = Q[3 * N] - Math.cos(k) * d; o[1] = Q[3 * N + 1] - Math.sin(k) * d; o[2] = k; } else if (t < T.rusza) {
    const f = (1 - gladko((t - T.wraca) / (T.podjechal - T.wraca))) * N, i = Math.min(N - 1, Math.floor(f)); for (let j = 0; j < 3; j++) o[j] = mix(Q[3 * i + j], Q[3 * i + 3 + j], f - i);
  } else out.widac = P.odjazd(t - T.rusza, o);
  out.x = o[0]; out.y = o[1]; out.kurs = o[2]; out.z = C.dz + (C.spadek && out.widac ? C.spadek(out.x) : 0);
  return out;
}
/** Dron nośny: { x, y, z (spód, tam wisi dźwigowy), kurs, widac, trzyma }: przynosi dźwigowego przed autem i zabiera go po odjeździe pustego kontenera. */
export function nosnyCiagu(C, t, out = {}) {
  const T = C.t, N = CIAG.nosny, X = C.kontener.x, wys = CIAG.dzwig.wys, koniec = T.rusza + 5.6, lad = T.naMiejscu;
  const luz = 14;                                          // na tej wysokości nadlatuje nad miejsce [m]
  let u, z;                                                // u: 0 — nad miejscem, 1 — daleko
  if (t < C.t.start) { const p = t < lad ? klamra((lad - N.opuszcza - t) / N.leci, 0, 1) : klamra((t - lad - 1.2) / 4.5, 0, 1); u = p * p; z = t < lad ? luz * gladko((lad - t) / N.opuszcza) : luz * gladko((t - lad - 0.4) / 1.6); } else {
    // po dźwigowego: nadlatuje, siada mu na grzbiecie, unosi i odlatuje
    const p = t < koniec ? klamra((koniec - 2.2 - t) / 4, 0, 1) : klamra((t - koniec - 1) / 3.4, 0, 1); u = p * p; z = t < koniec ? luz * gladko((koniec - 0.4 - t) / 1.6) : luz * gladko((t - koniec) / 1.8);
  }
  out.x = X + C.postoj.kier * -N.x * u; out.y = C.kontener.y - N.y * u; out.z = C.dz + wys + z + N.z * u;
  out.kurs = 0; out.trzyma = t < lad + 0.2 || t >= koniec; out.widac = t >= T.przylatuje && u < 1 && (t < T.start || t > T.rusza - 1);
  return out;
}
const _n = {};
/** Dźwigowy: { x, y, z (co pod nim), zHak (gdzie są chwytaki), hak (0 — luźno, 1 — trzyma), droga (przebyte metry, dla kroku), nogi (0 — złożone, 1 — rozstawione), widac }. */
export function dzwigCiagu(C, t, out = {}) {
  const T = C.t, q = kontenerCiagu(C, t, _k), D = CIAG.dzwig, X = C.kontener.x, wy = C.kontener.wy, N = nosnyCiagu(C, t, _n);
  const odszedl = gladko((t - T.odchodzi) / D.przejscie) * (1 - gladko((t - (T.wrocil - D.przejscie)) / D.przejscie));
  out.droga = (C.czeka - X) * odszedl; out.x = X + out.droga; out.y = C.kontener.y; out.z = C.dz + (C.spadek ? C.spadek(out.x) : 0);
  if (N.trzyma) { out.x = N.x; out.y = N.y; out.z = N.z - D.wys; }
  out.nogi = t < T.odchodzi ? gladko((t - T.naMiejscu + D.nogi) / D.nogi) * (1 - gladko((t - T.odchodzi + D.nogi) / D.nogi)) : gladko((t - T.wrocil) / D.nogi) * (N.trzyma ? 1 - gladko((t - T.rusza - 5.6) / D.nogi) : 1);
  out.hak = q.wDzwigu ? 1 : 0;
  const srodek = (T.postawiony + T.sklada) / 2, praca = t < srodek ? gladko((t - T.chwyt + 1.2) / 1.2) * (1 - gladko((t - T.postawiony) / 0.8)) : gladko((t - T.chwyt2 + 1.2) / 1.2) * (1 - gladko((t - T.zabrany) / 0.8));
  const luz = t < srodek ? (t < T.chwyt ? C.dz + PLATFORMA.z : C.dz) : t < T.zabrany ? C.dz : C.dz + PLATFORMA.z;
  out.zHak = q.wDzwigu ? q.z + wy : mix(out.z + D.wys - 0.9, luz + wy, praca);
  out.widac = t >= T.przylatuje && (t < T.rusza || !N.trzyma || N.widac);
  return out;
}

/** Kąt ściany od ulicy (0 — stoi, π/2 — leży) i dachu (0 — zamknięty, 3π/2 — złożony na zewnętrzną stronę ściany). Od domu dach staje pionowo (π/2), bo dalej wszedłby w ścianę domu. */
export const katSciany = (o) => gladko((o - 0.5) / 0.5) * Math.PI / 2;
export const katDachu = (o, odDomu = false) => gladko(o / 0.55) * Math.PI * (odDomu ? 0.5 : 1.5);
/** Miejsce drona `j` w kontenerze: w dwóch rzędach na wewnętrznej stronie dłuższych ścian → out [x, y, z]. */
function gniazdo(C, j, k, out) {
  const K = C.kontener, s = j % 2 ? 1 : -1, i = Math.floor(j / 2), wRzedzie = Math.ceil(C.dronow / 4), n = i % wRzedzie, a = s < 0 ? katSciany(k.otwarcie) : 0, h = i < wRzedzie ? 0.62 : 1.85;
  // ściana od ulicy kładzie się wokół dolnej krawędzi, ta od domu stoi
  out[0] = k.x + ((n + 0.5) / wRzedzie - 0.5) * (K.dl - 0.3);
  out[1] = k.y + s * (K.sz / 2 + h * Math.sin(a) - 0.28 * Math.cos(a));
  out[2] = k.z + CIAG.kontener.podloga + h * Math.cos(a) + 0.28 * Math.sin(a);
  return out;
}
const _p = [0, 0, 0], _q = [0, 0, 0];
/** Dron `j`: { p [x, y, z], kurs, nosi (nr zadania albo −1), leci 0…1, widac }. */
export function dronCiagu(C, j, t, out = { p: [0, 0, 0] }) {
  const T = C.t, L = C.loty[j], k = kontenerCiagu(C, t, _k);
  out.nosi = -1; out.leci = 1; out.widac = k.otwarcie > 0.02;
  gniazdo(C, j, k, _q);
  const zryw = 1.3;                                     // pierwszy lot: z gniazda na swoje miejsce w kolejce [s]
  if (!L.length || t <= L[0].t0 - zryw) { out.p[0] = _q[0]; out.p[1] = _q[1]; out.p[2] = _q[2]; out.leci = L.length ? gladko((t - L[0].t0 + zryw + 0.5) / 0.5) : 0; out.kurs = 0; return out; }
  let i = L.length - 1;
  while (i > 0 && t < L[i].t0) i--;
  const z = L[i];
  if (t < z.t0) {                                     // pierwszy start: z gniazda nad stos
    const u = gladko((t - z.t0 + zryw) / zryw);
    for (let a = 0; a < 3; a++) out.p[a] = mix(_q[a], z.H[a], a === 2 ? gladko((t - z.t0 + zryw) / (0.6 * zryw)) : u); out.kurs = 0;      // najpierw w górę, ponad stosy
    return out;
  }
  if (t < z.t1) { const u = gladko((t - z.t0) / (z.t1 - z.t0)); for (let a = 0; a < 3; a++) out.p[a] = mix(z.H[a], z.T.p[a], u); } else if (t < z.t2) { naTorze(z.T, gladko((t - z.t1) / (z.t2 - z.t1)), out.p); out.nosi = z.nr; } else if (t < z.t3) { naTorze(z.T, 1, out.p); out.nosi = z.nr; } else {
    // powrót tą samą drogą i w bok, nad stos następnego zadania albo do gniazda
    const u = gladko((t - z.t3) / (z.t4 - z.t3)), nast = L[i + 1];
    naTorze(z.T, 1 - u, out.p);
    const w = gladko((u - 0.4) / 0.6);
    if (nast) for (let a = 0; a < 3; a++) out.p[a] += (nast.H[a] - z.T.p[a]) * w; else if (t > z.t4) for (let a = 0; a < 3; a++) out.p[a] = mix(z.T.p[a], _q[a], gladko((t - z.t4) / 1.0)); 
    // wracający ma osobny pas: wyżej i dalej od domu niż ci, którzy niosą
    const pas = Math.sin(Math.PI * u) * (1 - w * (nast ? 1 : 0)); out.p[1] -= (z.n[1] > 0 ? -1.7 : 1.7) * pas; out.p[2] += 1.3 * pas;
  }
  if (t >= z.t3 && t > z.t4 + 1.0 && !L[i + 1]) out.leci = 1 - gladko((t - z.t4 - 1.0) / 0.6);
  out.kurs = 0;
  return out;
}
/**
 * Element `i`: { stan 0 — w kontenerze, 1 — niesiony, 2 — na miejscu, p (środek), plasko 1 … 0 (leży / stoi), rozlozenie 0 … 1, yaw, widac }.
 * Obrót: najpierw `plasko` × 90° wokół poziomej osi ściany, potem `yaw` wokół pionu; `yaw` = 0 — tak, jak stoi w domu.
 */
export function elementCiagu(C, i, t, out = { p: [0, 0, 0] }) {
  const e = C.elementy[i], z = e.zad;
  out.yaw = 0; out.plasko = 0; out.rozlozenie = 1; out.widac = true;
  if (t >= z.t3) { out.stan = 2; out.p[0] = e.s[0]; out.p[1] = e.s[1]; out.p[2] = e.s[2]; return out; }
  const k = kontenerCiagu(C, t, _k);
  if (t < z.t0) {
    out.stan = 0; out.plasko = 1; out.rozlozenie = 0; out.yaw = -e.yaw; out.widac = k.otwarcie > 0.05;
    out.p[0] = z.lezy[0] + k.x - C.kontener.x; out.p[1] = z.lezy[1] + k.y - C.kontener.y; out.p[2] = z.lezy[2] + k.z - C.dz;
    return out;
  }
  out.stan = 1;
  const u = t < z.t1 ? 0 : gladko((t - z.t1) / (z.t2 - z.t1)), w = gladko(u / 0.22);
  naTorze(z.T, u, _p);
  // przy stosie dron jest nad elementem, przy ścianie obok niego od zewnątrz
  const n = e.n, d = n[2] ? 0 : Math.min(e.b[0], e.b[1]) / 2 + 0.55, g = n[2] ? e.b[2] / 2 + 0.4 : 0;
  out.p[0] = mix(z.lezy[0], _p[0] - n[0] * d * w, u > 0 ? 1 : 0); out.p[1] = mix(z.lezy[1], _p[1] - n[1] * d * w, u > 0 ? 1 : 0);
  out.p[2] = u > 0 ? _p[2] - mix(0.6, g, w) : z.lezy[2];
  // yaw liczy się najkrótszą drogą: w stosie każdy element leży wzdłuż kontenera
  out.plasko = 1 - w; out.rozlozenie = w; out.yaw = -e.yaw * (1 - w);
  if (t >= z.t2) { const m = gladko((t - z.t2) / (z.t3 - z.t2)); for (let a = 0; a < 3; a++) out.p[a] = mix(out.p[a], e.s[a], m); }
  return out;
}
const _e = { p: [0, 0, 0] };
/**
 * Poza elementu `i` jako macierz: punkt modelu x → R · (x − s) + p. out: 12 liczb (R wierszami, potem p); zwraca stan (−1 — nie widać).
 * Leżący element ma normalną ściany do góry i jest złożony na grubość stosu; po podjęciu wstaje i się rozkłada.
 */
export function pozaElementu(C, i, t, out) {
  const e = C.elementy[i], q = elementCiagu(C, i, t, _e), z = e.zad, n = e.n, f = q.plasko * Math.PI / 2, c = Math.cos(f), s = Math.sin(f), ry = Math.cos(q.yaw), rs = Math.sin(q.yaw);
  const w = mix(z.ciasno, 1, q.rozlozenie), scienna = n[2] === 0, lampa = !scienna && e.rodzaj === 'lampa', gr = scienna ? (n[0] ? e.b[0] : e.b[1]) : e.b[2], k = lampa ? 1 : mix(Math.min(1, z.gr / Math.max(gr, 0.02)), 1, q.rozlozenie);
  for (let a = 0; a < 3; a++) {
    // oś a modelu: składowe wzdłuż normalnej (N), stycznej poziomej (S) i pionu (Z)
    const N = n[a], S = scienna ? (a === 0 ? -n[1] : a === 1 ? n[0] : 0) : a === 0 ? 1 : 0, Zp = scienna ? (a === 2 ? 1 : 0) : 0, Y = !scienna && a === 1 ? 1 : 0;
    let x, y, zz;
    if (scienna) {          // obrót wokół stycznej: normalna → w górę, pion → w głąb
      const nn = N * k, vz = Zp * w, vs = S * w, h = nn * c - vz * s;
      x = n[0] * h - n[1] * vs; y = n[1] * h + n[0] * vs; zz = nn * s + vz * c;
    } else if (lampa) { const v = N * w, u = S * w; x = u * c + v * s; y = Y * w; zz = v * c - u * s; } else { x = S * w; y = Y * w; zz = N * k; }
    out[a] = x * ry - y * rs; out[3 + a] = x * rs + y * ry; out[6 + a] = zz;
  }
  out[9] = q.p[0]; out[10] = q.p[1]; out[11] = q.p[2];
  return q.widac ? q.stan : -1;
}
/** Zwój instalacji `i`: { p, widac }. Niesie go dron, potem rozwija się w rury. */
export function zwojCiagu(C, i, t, out = { p: [0, 0, 0] }) {
  const z = C.zwoje[i].zad, k = kontenerCiagu(C, t, _k);
  out.widac = t < z.t3 + CIAG.instalacja * 0.5 && k.otwarcie > 0.05; out.rozwiniety = gladko((t - z.t3) / (CIAG.instalacja * 0.5));
  if (t < z.t1) { out.p[0] = z.lezy[0]; out.p[1] = z.lezy[1]; out.p[2] = z.lezy[2] + k.z - C.dz; return out; }
  naTorze(z.T, gladko((t - z.t1) / (z.t2 - z.t1)), out.p); out.p[2] -= 0.55 * (1 - gladko((t - z.t2 + 0.4) / 0.4));
  if (t > z.t2) { const m = gladko((t - z.t2) / (z.t3 - z.t2)); for (let a = 0; a < 3; a++) out.p[a] = mix(out.p[a], z.s[a], m); }
  return out;
}
/** Ile rury `r` już jest (0 … 1 jej długości). */
export const ileRury = (r, t) => gladko((t - r.t0) / (r.t1 - r.t0));
/** Próba prądu 0 … 1; NaN — nie trwa. */
export const probaCiagu = (C, t) => (t >= C.t.proba && t <= C.t.poProbie ? (t - C.t.proba) / (C.t.poProbie - C.t.proba) : NaN);
/** Robot z przewodem `i` (0 — niesie początek, 1 — podtrzymuje środek): { p, kurs, widac }; przewód leży od szafki do pierwszego robota. */
export function robotCiagu(C, i, t, out = { p: [0, 0, 0] }) {
  const P = C.przewod, u = gladko((t - P.t0) / (P.t1 - P.t0)), powrot = gladko((t - P.t1 - 1) / 6), s = Math.max(0, u * (1 - powrot) - i * 0.28);
  naTorze(P.T, s, out.p); naTorze(P.T, Math.min(1, s + 0.02), _p);
  out.kurs = Math.atan2(_p[1] - out.p[1], _p[0] - out.p[0]) + (powrot > 0 && powrot < 1 ? Math.PI : 0); out.widac = t > P.t0 - 1 && t < P.t1 + 8; out.przewod = u;
  out.droga = P.T.L * (u + powrot);                        // przebyta droga, dla kroku
  return out;
}
/** Etap słowami, dla panelu i testów. */
export function etapCiagu(C, t) {
  const T = C.t;
  return t < 0 ? 'dojazd' : t < C.druk ? 'druk' : t < T.start ? 'kontener' : t < T.zmontowane ? 'montaż' : t < T.poProbie ? 'próba prądu' : t < T.koniec ? 'odjazd' : 'gotowe';
}
