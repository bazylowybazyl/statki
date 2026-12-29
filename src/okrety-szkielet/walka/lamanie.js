// ŁAMANIE OKRĘTÓW BRONIĄ (użytkownik 2026-12-27: „w starej grze 2D miałem bardzo dobry feel łamania statków w pół”; superlaser
// przez środek ma rozciąć okręt, salwa ciężkich dział rozwalić). Moduł czysty: bez three i DOM. Wariant sceny
// `ScenaSzkieletu.lamanie`: 'jak2d' (gra, przełącznik F2) | 'dawne' (domyślnie w Node: testy, dema).
//
// KRATER: ciężki pocisk robi dziurę na miarę rany. W stożku od punktu trafienia giną WSZYSTKIE belki i odlatują wszystkie
// płyty, jak `killRadius` starej gry (Yamato 72 j. przy 850 obrażeniach — w starej grze 60, tu kadłub ma grubość — szyna 27 j. przy 500). Bez tego pocisk
// przegryzał belki po kolei i stawał na pierwszej głównej. Lekka broń i rakiety działają po dawnemu.
// PRZEKRÓJ: kadłub 3D ma kilka pokładów, więc po kraterach zostaje parę belek po drugiej burcie i trzyma całość. Wzdłuż osi okrętu
// liczymy nośność żywych belek w kolejnych przekrojach; ten, który stracił ponad połowę, pęka do końca.
// CIĘCIE: wiązka superbroni zapamiętuje płaszczyznę, którą idzie przez kadłub, i gdy skończy, okręt rozchodzi się właśnie po niej: wzdłuż,
// w poprzek albo na skos. Osłabienie od cięcia nie liczy się do pękania w poprzek (inaczej okręt przecięty wzdłuż łamał się na przód i tył).
// ROZJAZD: część, która odpadła po broni, dostaje pęd i obrót (kadłub przeciwny pęd). Bez tego połówki stały w miejscu i cięcia nie było
// widać. Wrak złamany bronią dryfuje bez wygaszania ruchu (`Przekroje.polamany`).
// ŚMIERĆ: okręt zniszczony w walce łamie się w najsłabszych miejscach, a reaktor przecięty już po śmierci i tak wybucha.
// RZAZ: gorąca wiązka zostawia gładką szczelinę (Gungnir) albo tunel (Hexlance, superlaser) ze stopionym brzegiem: `rzaz.js`.
// NADCIĘCIE: impulsy Orbisów w jedno miejsce sumują się w ranę, która w końcu przecina okręt (`nadciecie.js`).
// DZIURA: płyta na brzegu krateru zostaje z wyciętym kawałkiem (`plyty/dziury.js`), odlatują tylko te całe w środku.
import { POZA_FLOAT } from '../plyty/plyty.js';
import { PRZYCZYNA } from '../plyty/mocowania.js';
import { DziuryPlyt } from '../plyty/dziury.js';
import { rozwin } from '../plyty/luk.js';
import { hpBelki } from '../plyty/bronBelki.js';
import { odcinekOdcinek } from '../wnetrznosci/wnetrznosci.js';
import { RODZAJ } from './bronie.js';
import { RZAZOW_NA_OKRET, RzazyPlyt, TYP_RZAZU, chwilaRzazu, czescPlyty, plaskaRana, pozaCzesci, pudloRzazu, rzazDoP0, stronaCzesci } from './rzaz.js';
import { nacina, natnij, wypalNadciecia } from './nadciecie.js';

export const LAMANIE = Object.freeze({
  /** Najmniejsze obrażenia pocisku z kraterem i najkrótsze przeładowanie (seria drobnych pocisków nie kopie kraterów). */
  obrazenia: 150, przeladowanie: 1,
  /** Kategoria → [promień j., obrażenia wzorcowe, głębokość w promieniach (karta z `structuralPenetration` podaje własną)]. */
  krater: Object.freeze({ plasma: Object.freeze([72, 850, 2]), rail: Object.freeze([27, 500, 7]), armata: Object.freeze([25, 150, 2]) }),
  /** Impuls ciągłej wiązki (Orbis): promień przy 2310 obrażeniach całej serii, głębokość — ten udział głębokości z karty. */
  wiazka: Object.freeze([20, 2310, 0.25]),
  /** Dno stożka: udział promienia wejścia. */
  dno: 0.5,
  /** Kratery liczone w jednym kroku całej sceny; reszta salwy czeka w kolejce (64 trafienia naraz to ~20 ms). */
  naKrok: 4, kolejka: 256,
  /** Cięcie: [s] ciszy, po której wiązka skończyła; nośność, przy której reszta płaszczyzny puszcza (wrak łatwiej); [s] pamięci dla śmierci i rozjazdu. */
  cisza: 0.12, progWraku: 0.85, pamiecCiecia: 3.5,
  /** Pół szerokości szczeliny Gungnira [j.]. Karta ma 55 (pas dawnych kadłubów 2D): taki pas zabierał Bellatorowi połowę płyt. */
  szczelina: 14,
  /** Kawałki po tej samej stronie cięcia trzymają się razem: rozjazd tylko [j./s]. */
  taSamaStrona: 8,
  /** Nadgryziona płyta: tyle wytrzymałości najwyżej jej zostaje (dok ją naprawia, pasek kadłuba liczy). */
  hpNadgryzionej: 0.45,
  /** Płyty płycej niż ten udział promienia tnie jedna kula, żeby brzeg dziury nie skakał na szwach. */
  powierzchnia: 0.7,
  /** Odlot płyt z krateru [j./s]: najmniej, rozrzut. */
  odlot: Object.freeze([50, 110]),
  /** Przekroje co [j.], próg nośności, przy którym przekrój pęka; twarde okręty (twardość ≥ 2) wytrzymują więcej. */
  przekroj: 20, prog: 0.5, progTwardych: 0.4,
  /** Najmniejszy udział węzłów okrętu po każdej stronie pęknięcia i odstęp pęknięć w przekrojach. */
  czesc: 0.06, odstepPekniec: 3,
  /** Rozjazd części [j./s] i obrót [rad/s] dla okrętu długości `dlugosc` j.; większy odjeżdża szybciej, a obraca się wolniej. */
  rozjazd: 60, obrot: Object.freeze([0.16, 0.32]), dlugosc: 624, skalaMaks: 2.5,
  /** Śmierć: pierwsze pęknięcie po [s], następne co [s]; ile pęknięć — jedno na tyle długości okrętu [j.], najwyżej 3. */
  smierc: Object.freeze([0.35, 0.8]), naPekniecie: 1200
});

const _pamiec = new Map();
/** Krater broni [promień, głębokość] albo null. Twardość okrętu zmniejsza go osobno (`Lamanie.trafienie`). */
export function kraterBroni(B) {
  if (!B || !B.id) return null;
  let k = _pamiec.get(B.id);
  if (k !== undefined) return k;
  k = null;
  const T = LAMANIE, w = T.krater[B.kategoria];
  if (B.rodzaj === RODZAJ.WIAZKA && B.salwa > 1 && B.glebokoscPrzebicia > 0) {
    k = [T.wiazka[0] * Math.sqrt(B.obrazenia * B.salwa / T.wiazka[1]), B.glebokoscPrzebicia * T.wiazka[2]];
  } else if (w && B.rodzaj === RODZAJ.POCISK && !B.pd && B.obrazenia >= T.obrazenia && B.przeladowanie > T.przeladowanie) {
    const r = w[0] * Math.sqrt(B.obrazenia / w[1]);
    k = [r, B.glebokoscPrzebicia || r * w[2]];
  }
  _pamiec.set(B.id, k);
  return k;
}

const _T = new Float64Array(12), _w = new Float64Array(2);
const D = new Float64Array(2), WPIS = 8, _s = new Float64Array(3), _u = new Float64Array(3);
/** Rekord nowej dziury w migawce: okręt, płyta, numer kuli, środek w P0 (3), promień. */
export const ZD_DZIURY = 7;

/** Część wspólna dla modelu (belki, przekroje, pełna nośność). Liczy się kilka ms, więc powstaje przed walką (`Lamanie.krok`), po modelu na krok. */
const STALE = new WeakMap();
function staleModelu(ok) {
  const sz = ok.sz;
  let W = STALE.get(sz);
  if (W) return W;
  const P0 = ok.model.P0, ob = ok.d.obrys, n = Math.max(4, Math.min(400, Math.floor((ob.x1 - ob.x0) / LAMANIE.przekroj))), dx = (ob.x1 - ob.x0) / n;
  W = { n, x0: ob.x0, dx, S0: new Float64Array(n + 1), hp: new Float32Array(sz.a.length), od: new Int16Array(sz.a.length), do: new Int16Array(sz.a.length), wezel: new Int16Array(sz.n) };
  for (let k = 0; k < sz.n; k++) W.wezel[k] = Math.max(0, Math.min(n, Math.ceil((P0[k * 3] - ob.x0) / dx)));
  for (let e = 0; e < sz.a.length; e++) {
    const a = W.wezel[sz.a[e]], b = W.wezel[sz.b[e]];
    W.od[e] = Math.min(a, b); W.do[e] = Math.max(a, b);                       // przecina przekroje od … do − 1
    if (sz.niewid && sz.niewid[e]) continue;
    W.hp[e] = hpBelki(sz, e, ok.d.twardosc || 1);
    for (let k = W.od[e]; k < W.do[e]; k++) W.S0[k] += W.hp[e];
  }
  STALE.set(sz, W);
  return W;
}

/** Nośność przekrojów okrętu: S0 — cały kadłub, S — żywe belki ciała głównego, nW — węzły ciała głównego przed przekrojem. */
class Przekroje {
  constructor(ok) {
    const W = staleModelu(ok), n = W.n, ob = ok.d.obrys;
    this.n = n; this.x0 = W.x0; this.dx = W.dx; this.S0 = W.S0; this.hp = W.hp; this.od = W.od; this.do = W.do; this.wezel = W.wezel;
    this.S = new Float64Array(n + 1); this.nW = new Int32Array(n + 1); this.pekl = new Uint8Array(n + 1);
    // cięcie w toku: płaszczyzna w ramie M (normalna, punkt), chwila ostatniego nacięcia, nowa pełna nośność po rozcięciu za tyle kroków
    this.klucz = -1; this.rzazy = []; this.strony = 0; this.rozciety = false; this.nadciecia = [];      // cięcie w toku: numer strzału, zapisy części; za tyle kroków płyty dostają stronę
    this.nacinany = false; this.ciecieT = -1e9; this.N = new Float64Array(3); this.C = new Float64Array(3); this.nowaBaza = 0;
    this.brudne = false; this.najslabszy = 1;
    this.ciala = ok.model.bodies.length; this.polamany = false; this.pekniec = 0; this.nastepne = 0;
    this.skala = Math.max(1, Math.min(LAMANIE.skalaMaks, Math.sqrt((ob.x1 - ob.x0) / LAMANIE.dlugosc)));
  }

  /** Najsłabszy przekrój ciała głównego, który dzieli je na dwie znaczące części, albo −1; jego nośność w `najslabszy`. */
  znajdz(ok) {
    const { S, S0, nW, hp, n } = this, sz = ok.sz, m = ok.model, hpTab = ok.hpBelek;
    S.fill(0); nW.fill(0);
    for (let e = 0; e < hp.length; e++) {
      if (!hp[e] || ok.zerw[e] || m.indeksCiala(sz.a[e]) !== 0) continue;
      const h = hpTab && hpTab[e] === hpTab[e] ? hpTab[e] : hp[e];
      for (let k = this.od[e]; k < this.do[e]; k++) S[k] += h;
    }
    let wsz = 0;
    for (let k = 0; k < sz.n; k++) if (m.indeksCiala(k) === 0) { nW[this.wezel[k]]++; wsz++; }
    const min = Math.max(4, LAMANIE.czesc * sz.n);
    let naj = -1, q = 2;
    for (let k = 0, przed = 0; k < n; k++) {
      przed += nW[k];                                                         // węzły z tej strony przekroju k
      if (this.pekl[k] || !(S0[k] > 0) || przed < min || wsz - przed < min) continue;
      const w = S[k] / S0[k];
      if (w < q) { q = w; naj = k; }
    }
    this.najslabszy = naj < 0 ? 1 : q;
    return naj;
  }
}

export class Lamanie {
  constructor(sc) {
    this.sc = sc;
    this.q = new Float64Array(LAMANIE.kolejka * WPIS); this.qOk = new Array(LAMANIE.kolejka).fill(null);
    this.od = 0; this.n = 0;
    this.lista = new Int32Array(0); this.listaT = new Float64Array(0); this.rozgrzane = 60;
    this.dziury = []; this.rzazy = []; this.czesc = new Int16Array(0);
    this.licz = { dziury: 0, kratery: 0, belki: 0, plyty: 0, pekniecia: 0 };
  }

  reset() { this.qOk.fill(null); this.od = this.n = 0; }

  migawka() {
    if (!this.dziury.length) return null;
    const d = Float64Array.from(this.dziury);
    this.dziury.length = 0;
    return d;
  }

  /** Nowe cięcia wiązką (rekordy `ZD_RZAZU`) albo null. */
  migawkaRzazow() {
    if (!this.rzazy.length) return null;
    const d = Float64Array.from(this.rzazy);
    this.rzazy.length = 0;
    return d;
  }

  /**
   * Gorąca wiązka zaczyna ciąć okręt: z = { typ, N, P, C, S, s0, r } w ramie M (`rzaz.js`), klucz — numer strzału (kolejne wywołania nic nie robią).
   * Każda część na drodze dostaje własny zapis w P0. Nadcięte płyty zostają na okręcie, a te całe w szczelinie znikają, gdy wiązka do nich dojdzie.
   */
  rzaz(ok, klucz, z) {
    const p = this.przekroje(ok), m = ok.model;
    if (p.klucz === klucz) return;
    p.klucz = klucz; p.rzazy.length = 0;
    const cz = this.czesciWezlow(ok);
    for (let b = 0; b < m.bodies.length; b++) {
      if (m.bodies[b].dead || pozaCzesci(m.P0, ok.X, cz, b, _T) < 8) continue;
      const w = rzazDoP0(z, _T);
      if (this.wpisz(ok, w, b, cz)) { p.rzazy.push(w); this.wyslij(ok, w); }
    }
  }

  przekroje(ok) { return ok.przekroje || (ok.przekroje = new Przekroje(ok)); }

  prog(ok) { return ok.zniszczony ? LAMANIE.progWraku : (ok.d.twardosc || 1) >= 2 ? LAMANIE.progTwardych : LAMANIE.prog; }

  /** Numer części każdego węzła → wspólna tablica. */
  czesciWezlow(ok) {
    if (this.czesc.length !== ok.sz.n) this.czesc = new Int16Array(ok.sz.n);
    for (let k = 0; k < this.czesc.length; k++) this.czesc[k] = ok.model.indeksCiala(k);
    return this.czesc;
  }

  /** Zapis cięcia `w` (P0) na płytach części b. → czy cokolwiek tnie i miał miejsce */
  wpisz(ok, w, b, cz) {
    const st = ok.stan, M = st.M, A = ok.d.glb.trafienia.aabb, L = st.rzazy || (st.rzazy = new RzazyPlyt(st.n));
    if (L.lista.length >= RZAZOW_NA_OKRET) return false;
    const bit = 1 << L.lista.length, plaski = plaskaRana(w), r = w.r;
    let ile = 0;
    w.srodek = [];
    for (let o = 0; o < st.n; o++) {
      if (st.stan[o] !== 0) continue;
      pudloRzazu(w, A, o * 6, _w);
      if (_w[0] > r || (plaski && _w[1] < -r) || czescPlyty(M, o, ok.X, cz) !== b) continue;
      L.plyta[o] |= bit; ile++;
      const zapas = M.typ[o] === 0 ? 1 : 1.25;                                // osprzęt wtopiony w brzeg nie zostaje jako strzęp
      if (_w[1] < r * zapas && (!plaski || _w[0] > -r * zapas)) w.srodek.push(o);
      else if (w.typ !== TYP_RZAZU.NADCIECIE) st.hp[o] = Math.min(st.hp[o], LAMANIE.hpNadgryzionej * st.hpMax[o]);
    }
    if (!ile) return false;
    w.nr = L.lista.length; w.koniec = Infinity; w.czesc = b;
    w.wezly = Uint8Array.from(cz, (c) => (c === b ? 1 : 0));
    L.lista.push(w);
    return true;
  }

  /** Zapis cięcia do migawki: nowy albo (nadcięcie) dłuższy. */
  wyslij(ok, w) { this.rzazy.push(ok.id, w.nr, w.typ, w.czesc ? (w.czesc - 1) % 255 + 1 : 0, ...w.N, ...w.C, ...w.S, w.s0, w.r, this.sc.czas); }

  /** Nadcięcie przechodzi przez resztę przekroju: za `s` sekund okręt rozejdzie się po nim jak po wiązce superbroni. */
  dotnij(ok, w, s) {
    const m = ok.model, p = this.przekroje(ok);
    if (pozaCzesci(m.P0, ok.X, this.czesciWezlow(ok), w.czesc, _T) < 3) return;
    const N = w.N, C = w.C, x = (v, r) => _T[r * 3] * v[0] + _T[r * 3 + 1] * v[1] + _T[r * 3 + 2] * v[2];
    this.naciety(ok, x(N, 0), x(N, 1), x(N, 2), x(C, 0) + _T[9], x(C, 1) + _T[10], x(C, 2) + _T[11]);
    p.ciecieT = this.sc.czas + s;
    p.rzazy.length = 0; p.rzazy.push(w);
  }

  /** Koniec cięcia: dalej wiązka nie doszła. Po rozpadzie każda nadcięta płyta zostaje po jednej stronie szczeliny (`_strony`). */
  _koniecRzazu(ok, p) {
    for (const w of p.rzazy) {
      w.koniec = this.sc.czas;
      this.rzazy.push(ok.id, w.nr, TYP_RZAZU.KONIEC, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, this.sc.czas, w.r, this.sc.czas);
    }
    if (p.rzazy.length) p.strony = 4;
  }

  _strony(ok) {
    const L = ok.stan.rzazy, m = ok.model, cz = this.czesciWezlow(ok);
    for (let o = 0; o < L.plyta.length; o++) {
      if (!L.plyta[o]) continue;
      const c = czescPlyty(ok.stan.M, o, ok.X, cz);
      for (let k = 0; k < L.lista.length; k++) if (c >= 0 && L.plyta[o] & (1 << k) && L.lista[k].koniec !== Infinity && plaskaRana(L.lista[k])) L.strona[o] = stronaCzesci(L.lista[k], m.P0, ok.X, cz, c);
    }
  }

  /**
   * Kula (x, y, z), r w ramie M wobec płyty o: 0 — nie sięga, 1 — brzeg, 2 — cała w środku, −1 — osprzęt w zasięgu (odpada w całości, gdy ma
   * środek w kraterze). Same liczby, bez skutków: tę pętlę rozgrzewa `_rozgrzej`.
   */
  _zasieg(P, A, typ, o, x, y, z, r) {
    const b = o * POZA_FLOAT, i = o * 6, dx = x - P[b + 3], dy = y - P[b + 7], dz = z - P[b + 11];
    let blisko = 0, daleko = 0;
    for (let q = 0; q < 3; q++) {
      const v = P[b + q] * dx + P[b + 4 + q] * dy + P[b + 8 + q] * dz, a = A[i + q] - v, c = v - A[i + 3 + q], n = a > c ? (a > 0 ? a : 0) : (c > 0 ? c : 0), f = Math.max(Math.abs(a), Math.abs(c));
      blisko += n * n; daleko += f * f;
    }
    if (blisko >= r * r) return 0;
    if (typ !== 0) return -1;
    return daleko <= r * r ? 2 : 1;
  }

  /** `_zasieg` z wycięciem dziury. 1 — wycięty kawałek, 2 — cała w środku albo mała bez miejsca na kolejną dziurę. */
  _wytnij(ok, o, x, y, z, r) {
    const st = ok.stan, P = st.poza, b = o * POZA_FLOAT, jak = this._zasieg(P, ok.d.glb.trafienia.aabb, st.M.typ[o], o, x, y, z, r);
    if (jak !== 1) return jak;
    const dx = x - P[b + 3], dy = y - P[b + 7], dz = z - P[b + 11];
    for (let q = 0; q < 3; q++) _s[q] = P[b + q] * dx + P[b + 4 + q] * dy + P[b + 8 + q] * dz;
    rozwin(P, b, _s[0], _s[1], _s[2], _u);
    const k = (st.dziury || (st.dziury = new DziuryPlyt(st.n))).dodaj(o, _u[0], _u[1], _u[2], r);
    if (k === -2) return st.M.rozmiar[o] < 3 * r ? 2 : 1;      // duża płyta z kompletem dziur zostaje, mała już się nie trzyma
    if (k >= 0) {
      st.hp[o] = Math.min(st.hp[o], LAMANIE.hpNadgryzionej * st.hpMax[o]);
      this.dziury.push(ok.id, o, k, _u[0], _u[1], _u[2], r); this.licz.dziury++;
    }
    return 1;
  }

  /** Płyty, do których wiązka właśnie doszła i które leżą całe w szczelinie, wyparowują. → ile zniknęło */
  wiazka(ok) {
    const p = ok.przekroje;
    let np = 0;
    if (p !== null) for (const w of p.rzazy) np += this.wypal(ok, w);
    return np;
  }

  /** Płyty z listy `w.srodek`, do których wiązka doszła. → ile zniknęło */
  wypal(ok, w) {
    const st = ok.stan, C = st.M.srodek, t = this.sc.czas;
    let n = 0, np = 0;
    for (const o of w.srodek) {
      if (st.stan[o] !== 0) continue;
      if (chwilaRzazu(w, C[o * 3], C[o * 3 + 1], C[o * 3 + 2]) > t) { w.srodek[n++] = o; continue; }
      st.hp[o] = 0; st.ukryj(o); np++;
    }
    w.srodek.length = n;
    if (np) { ok.wymusBelki = ok.liniaBrudna = ok.brylyBrudne = true; if (ok.wn) ok.wn.kadlubBrudny = true; }
    return np;
  }

  /** Trafienie w kadłub (rama M okrętu): krater do kolejki. */
  trafienie(ok, traf, bron, d) {
    if (nacina(bron) && natnij(this, ok, traf, bron, d)) return;               // Orbis: rana rośnie w tym samym miejscu
    const k = kraterBroni(bron);
    if (!k || this.n === LAMANIE.kolejka) return;
    const i = (this.od + this.n++) % LAMANIE.kolejka, j = i * WPIS, q = this.q, tw = Math.cbrt(Math.max(1, ok.d.twardosc || 1));
    this.qOk[i] = ok;
    q[j] = traf.x; q[j + 1] = traf.y; q[j + 2] = traf.z; q[j + 3] = d[0]; q[j + 4] = d[1]; q[j + 5] = d[2];
    q[j + 6] = k[0] / tw; q[j + 7] = k[1] / tw;
  }

  krok() {
    for (let k = 0; k < LAMANIE.naKrok && this.n; k++) {
      const i = this.od, ok = this.qOk[i];
      this.qOk[i] = null; this.od = (i + 1) % LAMANIE.kolejka; this.n--;
      if (this.sc.okrety.includes(ok)) this._krater(ok, i * WPIS);
    }
    for (const ok of this.sc.okrety) if (!STALE.has(ok.sz)) { staleModelu(ok); break; }
    if (this.rozgrzane > 0 && !this.n && this.sc.okrety.length) this._rozgrzej();
    for (const ok of this.sc.okrety) {
      const p = ok.przekroje;
      if (p === null) continue;
      if (p.nadciecia.length) wypalNadciecia(this, ok, p);
      if (p.nacinany && this.sc.czas - p.ciecieT > LAMANIE.cisza) this._rozetnij(ok, p);
      if (p.strony > 0 && --p.strony === 0) this._strony(ok);
      if (p.nowaBaza > 0 && --p.nowaBaza === 0) { p.znajdz(ok); p.S0 = Float64Array.from(p.S); p.brudne = false; }
      if (ok.model.bodies.length !== p.ciala) this._rozsun(ok, p);
      if (p.pekniec > 0 && this.sc.czas >= p.nastepne) {
        const k = p.znajdz(ok);
        p.pekniec--; p.nastepne = this.sc.czas + LAMANIE.smierc[1];
        if (k >= 0) this._peknij(ok, k);
      } else if (p.brudne) this._sprawdz(ok);
    }
  }

  /** Okręt zginął w walce: łamie się w najsłabszych miejscach. Już przełamany ma o jedno pęknięcie mniej. */
  smierc(ok) {
    if (this.swiezeCiecie(ok)) return;                     // rozejdzie się po linii cięcia
    this.oslabiony(ok);
    const p = ok.przekroje, L = p.n * p.dx;
    p.pekniec = Math.max(1, Math.min(3, Math.round(L / LAMANIE.naPekniecie))) - (p.polamany ? 1 : 0);
    p.nastepne = this.sc.czas + LAMANIE.smierc[0];
  }

  /** Nowe części: przeciwne impulsy w środkach masy do prędkości rozjazdu i obrót w losowej osi w poprzek (pęd całości bez zmian). */
  _rozsun(ok, p) {
    const m = ok.model, B = m.bodies, a = B[0], od = p.ciala, los = ok.stan, R = m.ramaM.R, N = p.N;
    const ciete = this.sc.czas - p.ciecieT < LAMANIE.pamiecCiecia;
    // strona płaszczyzny cięcia, po której leży środek części
    const strona = (b) => { m.doRamy(b.pos.x, b.pos.y, b.pos.z, _s); return (_s[0] - p.C[0]) * N[0] + (_s[1] - p.C[1]) * N[1] + (_s[2] - p.C[2]) * N[2] >= 0 ? 1 : -1; };
    p.ciala = B.length;
    if (a.dead || !(a.mass > 0)) return;
    for (let i = Math.max(1, od); i < B.length; i++) {
      const b = B[i];
      if (b.dead || !(b.mass > 0) || b.activeNodes < 2) continue;
      const duza = b.activeNodes >= LAMANIE.czesc * m.n;
      p.polamany = p.polamany || duza || ok.zniszczony;
      let x = b.pos.x - a.pos.x, y = b.pos.y - a.pos.y, z = b.pos.z - a.pos.z;
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      x /= l; y /= l; z /= l;
      const sb = ciete ? strona(b) : 0, razem = ciete && sb === strona(a);
      if (ciete && !razem) { x = sb * (R[0] * N[0] + R[1] * N[1] + R[2] * N[2]); y = sb * (R[3] * N[0] + R[4] * N[1] + R[5] * N[2]); z = sb * (R[6] * N[0] + R[7] * N[1] + R[8] * N[2]); }
      const v = (b.vel.x - a.vel.x) * x + (b.vel.y - a.vel.y) * y + (b.vel.z - a.vel.z) * z;
      const cel = razem && duza ? LAMANIE.taSamaStrona : LAMANIE.rozjazd * p.skala * (duza ? 1 : 1 + 0.8 * los.los());
      if (v < cel) {
        const j = (cel - v) / (1 / a.mass + 1 / b.mass), ja = j / a.mass, jb = j / b.mass;
        a.vel.x -= x * ja; a.vel.y -= y * ja; a.vel.z -= z * ja;
        b.vel.x += x * jb; b.vel.y += y * jb; b.vel.z += z * jb;
      }
      // oś obrotu w poprzek kierunku rozjazdu
      let u = los.los() - 0.5, w = los.los() - 0.5, q = los.los() - 0.5;
      const s = u * x + w * y + q * z; u -= s * x; w -= s * y; q -= s * z;
      const [o0, o1] = LAMANIE.obrot, k = (o0 + (o1 - o0) * los.los()) * (duza ? 1 : 3) / p.skala / (Math.sqrt(u * u + w * w + q * q) || 1);
      const ka = k * Math.min(1, b.mass / a.mass);
      b.angVel.x += u * k; b.angVel.y += w * k; b.angVel.z += q * k;
      a.angVel.x -= u * ka; a.angVel.y -= w * ka; a.angVel.z -= q * ka;
      m.D.wake(a, m.D.config.wakeHoldFrames); m.D.wake(b, m.D.config.wakeHoldFrames);
    }
  }

  /** Uszkodzenie bronią (krater, wiązka superbroni): przekroje do sprawdzenia w tym kroku. */
  oslabiony(ok) { this.przekroje(ok).brudne = true; }

  /** Superbroń tnie kadłub: normalna (nx, ny, nz) i punkt (x, y, z) płaszczyzny cięcia w ramie M. */
  naciety(ok, nx, ny, nz, x, y, z) {
    const p = this.przekroje(ok), l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    p.nacinany = true; p.ciecieT = this.sc.czas;
    if (l > 1e-6) { p.N[0] = nx / l; p.N[1] = ny / l; p.N[2] = nz / l; } else { p.N[0] = 1; p.N[1] = p.N[2] = 0; }
    p.C[0] = x; p.C[1] = y; p.C[2] = z;
  }

  /** Wiązka prosta: okręt rozchodzi się po pionowej płaszczyźnie, w której leży wiązka (z góry — w poprzek kadłuba). */
  nacietyWiazka(ok, x, y, z, B) { this.naciety(ok, B[1] - y, x - B[0], 0, x, y, z); }

  /** Czy okręt niedawno przecięto: śmierć nie łamie go wtedy w poprzek, a reaktor i wybuch śmierci czekają. */
  swiezeCiecie(ok) { const p = ok.przekroje; return p !== null && (p.nacinany || this.sc.czas - p.ciecieT < LAMANIE.pamiecCiecia); }

  /** Koniec cięcia: jeśli w płaszczyźnie zostało mało nośności, puszcza cała reszta. */
  _rozetnij(ok, p) {
    p.nacinany = false;
    if (Math.abs(p.N[0]) > 0.8) p.brudne = true;           // w poprzek kadłuba: dodatkowo zwykłe pękanie przekroju
    const sz = ok.sz, P0 = ok.model.P0, maska = ok.maskaCiecia, prog = this.prog(ok);
    let nb = 0;
    this._koniecRzazu(ok, p);
    for (let i = 0; i < Math.max(1, p.rzazy.length); i++) {
      const w = p.rzazy[i], N = w ? w.P : p.N, C = w ? w.C : p.C, W = w ? w.wezly : null, d = (k) => (P0[k * 3] - C[0]) * N[0] + (P0[k * 3 + 1] - C[1]) * N[1] + (P0[k * 3 + 2] - C[2]) * N[2];
      const linia = (e) => (W === null || W[sz.a[e]] || W[sz.b[e]]) && !(d(sz.a[e]) * d(sz.b[e]) > 0);
      let S = 0, S0 = 0;
      for (let e = 0; e < maska.length; e++) if (linia(e)) { S0 += p.hp[e]; if (!ok.zerw[e]) S += p.hp[e]; }
      if (!(S0 > 0) || S > prog * S0) continue;
      for (let e = 0; e < maska.length; e++) if (!ok.zerw[e] && !maska[e] && linia(e)) { maska[e] = 1; nb++; }
      p.rozciety = true;
    }
    p.rzazy.length = 0;
    if (!p.rozciety) return;
    p.rozciety = false;
    this.licz.pekniecia++;
    this._zerwij(ok, nb);
    if (!p.brudne) p.nowaBaza = 4;                         // po rozpadzie: dalsze pękanie liczy się od tego, co zostało
    ok.wymusBelki = ok.liniaBrudna = ok.brylyBrudne = true;
    if (ok.wn) ok.wn.kadlubBrudny = true;
  }

  _sprawdz(ok) {
    const p = ok.przekroje, k = p.znajdz(ok);
    p.brudne = false;
    if (k >= 0 && p.najslabszy < ((ok.d.twardosc || 1) >= 2 ? LAMANIE.progTwardych : LAMANIE.prog)) this._peknij(ok, k);
  }

  /** Dorywa wszystkie belki przekroju k, także niewidoczne stężenia płyt. Belki mają różne długości, więc brzeg jest poszarpany. */
  _peknij(ok, k) {
    const p = ok.przekroje, maska = ok.maskaCiecia, m = ok.model, o = LAMANIE.odstepPekniec;
    for (let i = Math.max(0, k - o); i <= Math.min(p.n, k + o); i++) p.pekl[i] = 1;
    let nb = 0;
    for (let e = 0; e < maska.length; e++) if (!ok.zerw[e] && p.od[e] <= k && k < p.do[e] && m.indeksCiala(ok.sz.a[e]) === 0) { maska[e] = 1; nb++; }
    this.licz.pekniecia++;
    this._zerwij(ok, nb);
    ok.wymusBelki = ok.liniaBrudna = ok.brylyBrudne = true;
    if (ok.wn) ok.wn.kadlubBrudny = true;
  }

  /** Zrywa belki z maski okrętu i ją czyści. */
  _zerwij(ok, nb) {
    if (!nb) return;
    const maska = ok.maskaCiecia;
    ok.model.zerwijBelkiMaska(maska);
    for (let e = 0; e < maska.length; e++) if (maska[e]) { maska[e] = 0; ok.zerw[e] = 1; }
  }

  /** Belki w stożku (x, y, z) → (bx, by, bz) → `lista`. */
  _belkiKrateru(X, A, B, zerw, niewid, x, y, z, bx, by, bz, r) {
    const L = this.lista, zw = 1 - LAMANIE.dno;
    let n = 0;
    for (let e = 0; e < A.length; e++) {
      if (zerw[e] || (niewid && niewid[e])) continue;              // stężenia płyt pękają z płytą
      const a = 3 * A[e], b = 3 * B[e];
      odcinekOdcinek(X[a], X[a + 1], X[a + 2], X[b], X[b + 1], X[b + 2], x, y, z, bx, by, bz, D);
      const w = r * (1 - zw * D[1]);
      if (D[0] <= w * w) L[n++] = e;
    }
    return n;
  }

  /** Płyty w zasięgu stożka → `lista` i miejsce na osi w `listaT` (0…1). */
  _plytyKrateru(stan, P, C, A, typ, x, y, z, dx, dy, dz, L, r) {
    const wy = this.lista, T = this.listaT, zw = 1 - LAMANIE.dno, plytko = LAMANIE.powierzchnia * r;
    let n = 0;
    for (let o = 0; o < stan.length; o++) {
      if (stan[o] !== 0) continue;
      const b = o * POZA_FLOAT, u = C[o * 3], v = C[o * 3 + 1], w = C[o * 3 + 2];
      const px = P[b] * u + P[b + 1] * v + P[b + 2] * w + P[b + 3] - x;
      const py = P[b + 4] * u + P[b + 5] * v + P[b + 6] * w + P[b + 7] - y;
      const pz = P[b + 8] * u + P[b + 9] * v + P[b + 10] * w + P[b + 11] - z;
      const s = px * dx + py * dy + pz * dz, t = s < plytko ? 0 : s > L ? 1 : s / L, rr = r * (1 - zw * t);
      const jak = this._zasieg(P, A, typ[o], o, x + dx * L * t, y + dy * L * t, z + dz * L * t, rr);
      if (jak === 0) continue;
      if (jak === -1) { const ex = px - dx * L * t, ey = py - dy * L * t, ez = pz - dz * L * t; if (ex * ex + ey * ey + ez * ez > rr * rr) continue; }
      wy[n] = o; T[n++] = t;
    }
    return n;
  }

  /** Pętle krateru na sucho (nic nie niszczą): pierwsze użycia liczy powolny, nieskompilowany kod, ~3 ms na krater w środku walki. */
  _rozgrzej() {
    const L = this.sc.okrety, ok = L[this.rozgrzane % L.length], st = ok.stan, sz = ok.sz, z = (this.rozgrzane-- % 5) * 30 - 60;
    this._miejsce(ok);
    this._belkiKrateru(ok.X, sz.a, sz.b, ok.zerw, sz.niewid, 0, 90, z, 0, -60, z, 72);
    this._plytyKrateru(st.stan, st.poza, st.M.srodek, ok.d.glb.trafienia.aabb, st.M.typ, 0, 90, z, 0, -1, 0, 150, 72);
    if (this.rozgrzane % 6) return;
    // rachunki cięcia wiązką (`rzaz`)
    const cz = ok.czescWezla, w = { typ: this.rozgrzane % 12 ? TYP_RZAZU.TUNEL : TYP_RZAZU.SZCZELINA, N: [0, 1, 0], C: [0, z, 0], S: [0, 0, 0.001], s0: 0, r: 14 };
    pozaCzesci(ok.model.P0, ok.X, cz, 0, _T);
    for (let o = 0; o < st.n; o++) { pudloRzazu(w, ok.d.glb.trafienia.aabb, o * 6, _w); czescPlyty(st.M, o, ok.X, cz); }
  }

  _miejsce(ok) {
    const n = Math.max(ok.sz.a.length, ok.stan.n);
    if (this.lista.length < n) { this.lista = new Int32Array(n); this.listaT = new Float64Array(n); }
  }

  _krater(ok, j) {
    const q = this.q, x = q[j], y = q[j + 1], z = q[j + 2], dx = q[j + 3], dy = q[j + 4], dz = q[j + 5], r = q[j + 6], L = q[j + 7];
    const m = ok.model, sz = ok.sz, st = ok.stan, M = st.M, P = st.poza, C = M.srodek, Rm = m.ramaM.R, zw = 1 - LAMANIE.dno;
    this._miejsce(ok);
    const nb = this._belkiKrateru(ok.X, sz.a, sz.b, ok.zerw, sz.niewid, x, y, z, x + dx * L, y + dy * L, z + dz * L, r);
    for (let i = 0; i < nb; i++) ok.maskaCiecia[this.lista[i]] = 1;
    this._zerwij(ok, nb);
    const [v0, dv] = LAMANIE.odlot, n = this._plytyKrateru(st.stan, P, C, ok.d.glb.trafienia.aabb, M.typ, x, y, z, dx, dy, dz, L, r);
    let np = 0;
    for (let i = 0; i < n; i++) {
      const o = this.lista[i], t = this.listaT[i], cx = x + dx * L * t, cy = y + dy * L * t, cz = z + dz * L * t;
      if (st.stan[o] !== 0 || this._wytnij(ok, o, cx, cy, cz, r * (1 - zw * t)) === 1) continue;
      const b = o * POZA_FLOAT, u = C[o * 3], v = C[o * 3 + 1], w = C[o * 3 + 2];
      const ex = P[b] * u + P[b + 1] * v + P[b + 2] * w + P[b + 3] - cx;
      const ey = P[b + 4] * u + P[b + 5] * v + P[b + 6] * w + P[b + 7] - cy;
      const ez = P[b + 8] * u + P[b + 9] * v + P[b + 10] * w + P[b + 11] - cz;
      // płyta leci od osi dziury i z powrotem ku strzelcowi: wzdłuż pocisku wpadałaby w głąb okrętu
      const l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1, k = v0 + dv * st.los(), kx = (ex / l - 0.7 * dx) * k, ky = (ey / l - 0.7 * dy) * k, kz = (ez / l - 0.7 * dz) * k;
      st.hp[o] = 0;
      if (st.oderwij(m, o, PRZYCZYNA.BRON, Rm[0] * kx + Rm[1] * ky + Rm[2] * kz, Rm[3] * kx + Rm[4] * ky + Rm[5] * kz, Rm[6] * kx + Rm[7] * ky + Rm[8] * kz, this.sc.czas)) np++;
    }
    this.licz.kratery++; this.licz.belki += nb; this.licz.plyty += np;
    if (!nb && !np) return;
    this.oslabiony(ok);
    ok.wymusBelki = ok.liniaBrudna = ok.brylyBrudne = true;
    if (ok.wn) ok.wn.kadlubBrudny = true;
  }
}
