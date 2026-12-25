// POLE BRYŁ KANAŁU I PORTÓW RINGU TERRA NOVY (czyste: bez three, DOM i okna; liczy je worker fizyki). Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md.
//
//   const K = utworzKanal21({ orbita, bryly: odczytajDrzewa(bajty) })    // bajty: rozpakowany assets/terra-nova/bryly21/kanal21.bin
//   K.odstep(luk, bok, z, out)     // metry do najbliższej ściany, + na zewnątrz, − w bryle; out = { n: [wzdłuż, w poprzek, w górę], rodzaj }
//   K.zbierz(Q)                    // to samo bez śmieci: Q = [luk, bok, z, najbliżej, nWzdłuż, nWPoprzek, nWGórę, rodzaj]
//
// CO TU JEST: kadłub ringu (`kadlub21.js`), ściany kanału z krawędzią i wnękami, pasaż, kil, doki na lewym pokładzie, bramy G, porty R01 / H02 / M03 / P04
// i hala C, a na lewym brzegu miasta przy starcie mur i wieże (`mur21.js`). Co stoi w którym przęśle, rozstrzyga `coStoi21.js`, ten sam co w obrazie.
// Miasto, tor i dworce: sąsiednie moduły.
//
// JAK. Łuk daje numer przęsła, przęsło daje listę pól, punkt przechodzi do osi modelu i czyta wypiek (`drzewo21.js`). Pole przęsła zawiera też to, co
// w nim zawsze jest obok (kadłub, żebro pod budowlą, dalszy ciąg ściany), więc zwykle wystarcza jeden odczyt. Poza pudłem pola odległość liczy się
// od jego brzegu. Bliska ściana skreśla pola, których pudła są dalej.
import { CO21, SCIANY_R01, coStoi21 } from '../coStoi21.js';
import { POD_HALA21, montazOrbity21 } from '../orbita21.js';
import { DNO_KANALU_21, otworyDna21, studniaNawy } from '../krawedziePrzerwy21.js';
import { dworce21, zastepowane21 } from '../../dworzec21/miejsca21.js';
import { dno21 } from '../../dworzec21/dno21.js';
import { sektorWPrzerwie21 } from '../../tor21/przerwa21.js';
import { PEWNE21 } from './drzewo21.js';
import { Kadlub21 } from './kadlub21.js';
import { Wieze21, elementyMuru21 } from './mur21.js';
import { W_PELNY, brzegOrbity21 } from '../brzeg21.js';

/** `rodzaj` w odpowiedzi pola: co jest najbliżej. */
export const RODZAJ_KANALU = Object.freeze({ kadlub: 1, dno: 2, zebro: 3, krawedz: 4, wneka: 5, pasaz: 6, nabrzeze: 7, kil: 8, brama: 9, port: 10, hala: 11, mur: 12, wiezaObrony: 13 });
const R = RODZAJ_KANALU;
/** Poza tym przekrojem ringu nic z tej części nie stoi [m]. */
export const PAS_KANALU = Object.freeze({ bokOd: -22100, bokDo: 15200, zOd: -5540, zDo: 5700 });
/** Ściana kanału w połówce przęsła: brak, sama płyta dna, żebro, żebro nad otworem toru, od `MUR` ściany R01 (trzy odmiany brzegu kosmosu, trzy miasta). */
const DNO = 1, ZEBRO = 2, RAMPA = 3, MUR = 4;
/** Pasaż za bastionem Zapadliska: model zaczyna się dopiero tyle metrów od środka przęsła (`src/3d/miastoB/pasazPrzyB.js`), przed nim jest otwarte ujście. */
const PASAZ_BASTION = 3, CIECIE_BASTIONU = -300;
/** Pasaż w przęśle przed halą przeładunku M03 i za nią (odbicie): bez żeber, których tam nie ma. */
const PASAZ_M03 = 4, PASAZ_M03_ZA = 5;
const D = DNO_KANALU_21;
/** Suwnice portu w spoczynku: pole `r01-suwnica` przesunięte w poprzek [m] i odbite (`r01-suwnice.py`: A nad D01, B nad D02). */
const SUWNICE_R01 = [[2060 - 2830, 1], [2060, -1]];
/** Odczyt zaniża odległość tym bardziej, im dalej od ściany: wypiek dopuszcza tam większą pomyłkę (`ring21-bryly/pole.mjs: DALEJ`), a zawyżać nie wolno. */
const OD = 2, SKALA = .78;

/**
 * `orbita` z `planOrbity21` po `ustawPrzerwe21` i `ustawMiastoB`. `montaz` — gdy podany, czyta jego odłączone miejsca, inaczej powstaje własny,
 * a `dworce: true` odłącza przęsła dworców jak `src/gra/dworzec/modul.js`.
 */
export function utworzKanal21({ orbita, bryly, montaz = null, dworce = false }) { return new Kanal21(orbita, bryly, montaz, dworce); }

export class Kanal21 {
  constructor(orbita, bryly, montaz, dworce) {
    const o = this.o = orbita, F = bryly; this.pas = PAS_KANALU; this.blad = 9;
    this.montaz = montaz ?? montazOrbity21(o); const pola = this.montaz.pola; this.D = dworce ? dworce21(o).filter((d) => d.rodzaj === 'sciana') : [];
    if (dworce && !montaz) for (const d of this.D) for (const { sektor, pole } of zastepowane21(d, pola)) this.montaz.ustaw(this.montaz.adres(sektor, pole), false);
    this.kadlub = new Kadlub21(o); this.obwod = o.obwod; this.krok = o.krok; this.pol = o.krok / 2; this.n = o.liczba;
    this.ZEBRA = [null, null, F.zebro, F['zebro-rampa'], ...['k', 'm'].flatMap((b) => [0, 1, 2].map((i) => F[`mur-${b}-${i}`]))];
    this.KRAWEDZ = [null, ...Array.from({ length: 4 }, (_, i) => F['taras-' + i])];
    this.WNEKI = [null, F['wneka-0'], F['wneka-1'], F['wneka-2']]; this.PASAZE = [null, F.pasaz, F['pasaz-brzeg'], F['pasaz-bastion'], F['pasaz-m03'], F['pasaz-m03']];
    this.ZAKLADY = [null, F.warsztat, F.pochylnia]; this.kil = F.kil; this.brama = F.brama;
    this.odprawa = F.odprawa;
    /** Pokład schodzi pod halę C pochyło, na długości jednego wiersza siatki kadłuba, a wypiek hali ma go od razu na dole: na tych końcach liczy się też sam kadłub. */
    this.podHala = POD_HALA21 - this.kadlub.wiersz - 10;
    // Zespoły dużych brył na stałym miejscu ringu: { od, do } na łuku i [{ pole, luk, bok, zx: −1 odbicie, rodzaj }]. Bramy G mają własną tabelę.
    const zespol = (...c) => ({ od: Math.min(...c.map((q) => q.luk + Math.min(q.zx * q.P.x0, q.zx * q.P.x1, q.P.lustro === 1 ? -q.P.x1 : Infinity))), do: Math.max(...c.map((q) => q.luk + Math.max(q.zx * q.P.x0, q.zx * q.P.x1, q.P.lustro === 1 ? q.P.x1 : -Infinity))), c });
    const b = (P, luk, rodzaj = R.port, bok = 0, zx = 1) => { if (!P) throw new Error('kanal21.bin: brak pola'); return { P, luk, bok, zx, rodzaj, kres: [-Infinity, Infinity] }; }, { porty: Q } = o;
    this.DUZE = [zespol(b(F.r01, Q.R01), b(F['r01-tunel'], Q.R01), b(F['r01-miasto'], Q.R01), b(F['r01-reszta'], Q.R01), ...SUWNICE_R01.map(([bok, zx]) => b(F['r01-suwnica'], Q.R01, R.port, bok, zx))),
      zespol(b(F.port, Q.H02), b(F.h02, Q.H02)), zespol(b(F.port, Q.M03), b(F.m03, Q.M03)), zespol(b(F.port, Q.P04), b(F.p04, Q.P04)), zespol(b(F.zatoka, o.przeladunek), b(F['m03-fracht'], o.przeladunek)),
      zespol(b(F.hala, o.hala, R.hala), b(F['hala-reszta'], o.hala, R.hala), b(F['portal-c'], o.hala, R.hala), b(F['portal-c'], o.hala, R.hala, 0, -1))];
    for (const P of [...this.ZEBRA, ...this.KRAWEDZ, ...this.WNEKI, ...this.PASAZE, ...this.ZAKLADY, this.kil, this.brama, this.odprawa]) if (P === undefined) throw new Error('kanal21.bin: brak pola');
    // Wypiek przyciętego pasażu sięga dalej niż on sam i zna żebra, których w ujściu nie ma: czyta się go od płaszczyzny cięcia.
    for (const P of Object.values(F)) P.odX = P.x0; this.PASAZE[PASAZ_BASTION].odX = CIECIE_BASTIONU;
    // połówki przęseł: [brzeg kosmosu, brzeg miasta] po dwie na przęsło
    const n = this.n; this.zebra = new Uint8Array(4 * n); this.krawedzie = new Uint8Array(4 * n); this.wneki = new Uint8Array(4 * n);
    this.pasaze = new Uint8Array(n); this.zaklady = new Uint8Array(n); this.kile = new Uint8Array(n); this.bramy = new Uint8Array(n); this.duze = new Uint8Array(2 * n);
    this.odswiez();
    /** Mur i wieże na lewym brzegu; `kresy` — gdzie brzeg za dużą bryłą zaczyna się zwężać: dalej jej wypiek ma w sobie kadłub, którego już tam nie ma. */
    const brzeg = o.przerwa ? brzegOrbity21(o) : null; this.mur = null; this.wieze = null; this.X = new Float64Array(2); this.X[0] = -Infinity; this.X[1] = Infinity;
    if (brzeg !== null && brzeg.miasta.length > 0) {
      this.wieze = new Wieze21(o, R.wiezaObrony); this.mur = elementyMuru21(o); this.POLA_MURU = this.mur.nazwy.map((k) => { if (!F[k]) throw new Error('kanal21.bin: brak pola ' + k); return F[k]; });
      for (const Z of this.DUZE) for (const d of Z.c) if (d.P.pelne) for (const m of brzeg.miasta) for (let h = 1; h + 1 < m.W.length; h++) if (m.W[h] === W_PELNY) { const s = (m.od + h / 2) * o.krok - d.luk; if (m.W[h + 1] < W_PELNY && s >= 0 && s < d.kres[1]) d.kres[1] = s; if (m.W[h - 1] < W_PELNY && s <= 0 && s > d.kres[0]) d.kres[0] = s; }
    }
    /** Pytanie i najlepsza odpowiedź, miejsce w osiach modelu, metry od początku przęsła i od środka połówki. Tablice, bo ułamek w argumencie zostawia śmieci. */
    this.Q = new Float64Array(8); this.A = new Float64Array(7); this.L = new Float64Array(3); this.M = new Float64Array(2); this.q = null;
  }

  /** Spisuje od nowa, co gdzie stoi. Wołać po zmianie montażu (`montaz.rewizja`). */
  odswiez() {
    const o = this.o, n = this.n, { pola } = this.montaz, przeslo = coStoi21(o, this.montaz), otwory = o.przerwa ? otworyDna21(o) : [], cw = o.krok / 4, mod = (k) => k - n * Math.floor(k / n);
    for (const t of [this.zebra, this.krawedzie, this.wneki, this.pasaze, this.zaklady, this.kile, this.bramy, this.duze]) t.fill(0);
    const nadOtworem = (t) => otwory.some((q) => t > q.od - cw && t < q.do + cw);
    let k = 0;
    const stawiaj = (co, adres, luk, kosmos, odmiana) => {
      const polowka = 2 * k + (luk - Math.floor(luk / o.krok) * o.krok > o.krok / 2 ? 1 : 0), i = 2 * polowka + (kosmos ? 0 : 1);
      switch (co) {
        case CO21.dno: this.zebra[i] = DNO; break;
        case CO21.zebro: this.zebra[i] = ZEBRO; break;
        case CO21.zebroNadRampa: this.zebra[i] = nadOtworem(luk) ? RAMPA : ZEBRO; break;      // nad studnią nawy obraz ma dno widoczne z kanału
        case CO21.krawedz: this.krawedzie[i] = 1 + odmiana; break;
        case CO21.wneka: this.wneki[i] = 1 + odmiana; break;
        case CO21.pasaz: { const d = (k + .5) * o.krok - o.przeladunek, e = d - o.obwod * Math.round(d / o.obwod); this.pasaze[k] = odmiana === 0 && Math.abs(e) < .75 * o.krok ? (e < 0 ? PASAZ_M03 : PASAZ_M03_ZA) : 1 + odmiana; break; }
        case CO21.brama: for (let j = -2; j <= 2; j++) this.bramy[mod(k + j)] = 3 + j; break;
        case CO21.kil: this.kile[k] = 1; break;
        case CO21.warsztat: this.zaklady[k] = 1; break;
        case CO21.pochylnia: this.zaklady[k] = 2; break;
        default: break;      // odprawa i przelot są w polu bramy
      }
    };
    for (k = 0; k < n; k++) przeslo(k, stawiaj);
    // Odcinek R01: 29 połówek ściany, wzór powtarza się co trzy.
    for (let h = Math.round(SCIANY_R01[0] / this.pol), i = 0; h < Math.round(SCIANY_R01[1] / this.pol); h++, i++) { const p = 2 * (h - 2 * n * Math.floor(h / (2 * n))); this.zebra[p] = MUR + i % 3; this.zebra[p + 1] = MUR + 3 + i % 3; }
    // Dno pod dworcami i nad studniami nawy zostaje, choć żebra tam nie ma.
    const dno = (s, t, kosmos) => { const i = 2 * (2 * mod(s) + (t - Math.floor(t / o.krok) * o.krok > o.krok / 2 ? 1 : 0)) + (kosmos ? 0 : 1); if (!this.zebra[i]) this.zebra[i] = DNO; };
    for (const d of this.D) for (const m of dno21(d, o, pola)) dno(m.sektor, m.t, m.obrot !== 0);
    if (o.przerwa) for (let s = 0; s < n; s++) if (studniaNawy(s)) for (const t of [s + .25, s + .75]) for (const b of [true, false]) dno(s, t * o.krok, b);
    this.DUZE.forEach((Z, nr) => {
      if (nr === 4 && !this.montaz.obecny(this.montaz.adres(Math.floor(o.przeladunek / o.krok), pola.zatoka))) return;
      for (let s = Math.floor((Z.od - PEWNE21) / o.krok); s <= Math.floor((Z.do + PEWNE21) / o.krok); s++) { const i = 2 * mod(s); if (sektorWPrzerwie21(o, s)) continue; this.duze[this.duze[i] ? i + 1 : i] = nr + 1; }
    });
    this.rewizja = this.montaz.rewizja;
  }

  /** Czy w pobliżu może coś stać: szybkie NIE dla większości świata. */
  wPoblizu(luk, bok, z) {
    const P = this.pas; if (!(bok > P.bokOd - PEWNE21 && bok < P.bokDo + PEWNE21 && z > P.zOd - PEWNE21 && z < P.zDo + PEWNE21)) return false;
    const G = this.o.przerwa; if (!G) return true;
    const x = luk - G.od * this.krok, w = x - this.obwod * Math.floor(x / this.obwod); return !(w > PEWNE21 && w < (G.do - G.od) * this.krok - PEWNE21);
  }

  odstep(luk, bok, z, out) {
    const Q = this.Q; Q[0] = luk; Q[1] = bok; Q[2] = z; Q[3] = PEWNE21; Q[4] = Q[5] = 0; Q[6] = 1; Q[7] = 0; this.zbierz(Q);
    if (out) { out.n[0] = Q[4]; out.n[1] = Q[5]; out.n[2] = Q[6]; out.rodzaj = Q[7]; }
    return Q[3] < -PEWNE21 ? -PEWNE21 : Q[3];
  }

  /** Najbliższa ściana tej części, jeśli jest bliżej niż `Q[3]`. */
  zbierz(Q) {
    const bok = Q[1], z = Q[2], P = this.pas, dal = Q[3] > 0 ? Q[3] : 0;
    if (!(bok > P.bokOd - dal && bok < P.bokDo + dal && z > P.zOd - dal && z < P.zDo + dal)) return;
    this.q = Q; const n = this.n, a = Q[0] / this.krok, s = Math.floor(a), k = s - n * Math.floor(s / n), x = (a - s) * this.krok, M = this.M; M[0] = x;
    // czy któreś przeczytane pole ma już w sobie kadłub
    let zKadlubem = false;
    if (bok < 2048 + dal && bok > -2304 - dal && z > -2816 - dal && z < dal) zKadlubem = this._kanal(k);
    const L = this.L;
    for (let i = 2 * k; i < 2 * k + 2; i++) {
      if (this.duze[i] === 0) continue; const C = this.DUZE[this.duze[i] - 1].c;
      for (let j = 0; j < C.length; j++) { const d = C[j], u = Q[0] - d.luk; L[0] = u - this.obwod * Math.round(u / this.obwod); L[1] = bok - d.bok; L[2] = z; this.X[0] = d.kres[0]; this.X[1] = d.kres[1]; if (this._pole(d.P, d.rodzaj, d.zx, 1) && (d.rodzaj !== R.hala || Math.abs(L[0]) < this.podHala)) zKadlubem = true; }
      this.X[0] = -Infinity; this.X[1] = Infinity;
    }
    if (bok > 1280 - dal) {
      const g = this.bramy[k]; if (g) { L[0] = x - this.pol + (g - 3) * this.krok; L[1] = bok; L[2] = z; if (this._pole(this.brama, R.brama, 1, 1)) zKadlubem = true; this._pole(this.odprawa, R.brama, 1, 1); }
      if (this._nabrzeze(k)) zKadlubem = true;
    }
    if (!zKadlubem) this._kadlub();
    if (this.wieze !== null && bok > 4600 - dal) { if (z < -768 + dal) this._mur(k); this.wieze.zbierz(Q); }
  }

  /** Elementy muru przy punkcie: każdy ma własny obrót i rozciągnięcie wzdłuż muru. */
  _mur(k) {
    const Q = this.q, L = this.L, E = this.mur, h = 2 * k + (this.M[0] >= this.pol ? 1 : 0), O = E.spis.od;
    for (let q = O[h]; q < O[h + 1]; q++) {
      const i = E.spis.lista[q], c = E.C[i], s = E.D[i], b = Q[1] - E.BOK[i]; let u = Q[0] - E.S[i]; u -= this.obwod * Math.round(u / this.obwod);
      L[0] = (u * c + b * s) / E.ROZ[i]; L[1] = b * c - u * s; L[2] = Q[2]; const przed = Q[3]; this._pole(this.POLA_MURU[E.POLE[i]], R.mur, E.ZX[i], 1);
      if (Q[3] !== przed) { const x = Q[4], y = Q[5]; Q[4] = x * c - y * s; Q[5] = x * s + y * c; }
    }
  }

  /** Ściana kanału i pasaż przy punkcie. Zwraca true, gdy odczyt zawierał już kadłub. */
  _kanal(k) {
    const Q = this.q, M = this.M, x = M[0], bok = Q[1], z = Q[2], pol = this.pol, dr = x >= pol ? 1 : 0, brzeg = bok >= 0 ? 0 : 1, zn = brzeg ? 1 : -1, L = this.L, i = 4 * k + 2 * dr + brzeg, u = x - (dr + .5) * pol, rodz = this.zebra[i]; let ma = false;
    // sąsiednie połówki po obu stronach (przez szew obwodu)
    const N = 4 * this.n, lewa = i >= 2 ? i - 2 : i - 2 + N, prawa = i + 2 < N ? i + 2 : i + 2 - N, doLewej = u + pol / 2, doPrawej = pol / 2 - u;
    if (rodz >= ZEBRO) {
      const zm = rodz >= MUR ? 1 : zn; L[0] = u; L[1] = bok; L[2] = z; ma = this._pole(this.ZEBRA[rodz], R.zebro, zm, zm);
      if (ma && Q[3] < 0) {      // koniec ciągu żeber: ściana ma czoło, a za nim zostaje sam kadłub
        const e1 = this.zebra[lewa] >= ZEBRO ? Infinity : doLewej, e2 = this.zebra[prawa] >= ZEBRO ? Infinity : doPrawej, e = e1 < e2 ? e1 : e2;
        if (-e > Q[3]) { Q[3] = -e; Q[4] = e1 < e2 ? -1 : 1; Q[5] = Q[6] = 0; ma = false; }
      }
      if (rodz === RAMPA) ma = false;
    } else if (rodz === DNO) { M[1] = u; this._dno(brzeg); }
    if (this.zebra[lewa] !== rodz && doLewej < Q[3]) { M[1] = u + pol; this._sasiad(lewa, brzeg, zn); }
    if (this.zebra[prawa] !== rodz && doPrawej < Q[3]) { M[1] = u - pol; this._sasiad(prawa, brzeg, zn); }
    const g = zn * bok;      // −y modelu: w głąb ściany
    if (g < -1152 + Q[3]) {
      if (z > -768 - Q[3]) {
        if (this.krawedzie[i]) { L[0] = u; L[1] = bok; L[2] = z; if (this._pole(this.KRAWEDZ[this.krawedzie[i]], R.krawedz, zn, zn)) ma = true; }
        if (doLewej < Q[3] && this.krawedzie[lewa]) { L[0] = u + pol; L[1] = bok; L[2] = z; this._pole(this.KRAWEDZ[this.krawedzie[lewa]], R.krawedz, zn, zn); }
        if (doPrawej < Q[3] && this.krawedzie[prawa]) { L[0] = u - pol; L[1] = bok; L[2] = z; this._pole(this.KRAWEDZ[this.krawedzie[prawa]], R.krawedz, zn, zn); }
      }
      if (z < -768 + Q[3]) {
        if (this.wneki[i]) { L[0] = u; L[1] = bok; L[2] = z; if (this._pole(this.WNEKI[this.wneki[i]], R.wneka, zn, zn)) ma = true; }
        if (doLewej < Q[3] && this.wneki[lewa]) { L[0] = u + pol; L[1] = bok; L[2] = z; this._pole(this.WNEKI[this.wneki[lewa]], R.wneka, zn, zn); }
        if (doPrawej < Q[3] && this.wneki[prawa]) { L[0] = u - pol; L[1] = bok; L[2] = z; this._pole(this.WNEKI[this.wneki[prawa]], R.wneka, zn, zn); }
      }
      if (brzeg && z > -896 - Q[3] && bok < -1536 + Q[3]) {
        const p = this.pasaze[k], w = x - pol, l = k ? k - 1 : this.n - 1, r = k + 1 < this.n ? k + 1 : 0;
        if (p) { L[0] = w; L[1] = bok; L[2] = z; if (this._pole(this.PASAZE[p], R.pasaz, p === PASAZ_M03_ZA ? -1 : 1, 1)) ma = true; const x0 = p === PASAZ_BASTION ? pol + CIECIE_BASTIONU : 0; if (Q[3] < 0 && ((this.pasaze[l] === 0 && x0 - x > Q[3]) || (this.pasaze[r] === 0 && x - this.krok > Q[3]))) { const e = this.pasaze[l] === 0 ? x - x0 : this.krok - x; Q[3] = -e; Q[4] = this.pasaze[l] === 0 ? -1 : 1; Q[5] = Q[6] = 0; ma = false; } }
        if (x < Q[3] && this.pasaze[l] && this.pasaze[l] !== p) { L[0] = w + this.krok; L[1] = bok; L[2] = z; this._pole(this.PASAZE[this.pasaze[l]], R.pasaz, this.pasaze[l] === PASAZ_M03_ZA ? -1 : 1, 1); }
        if (this.krok - x < Q[3] && this.pasaze[r] && this.pasaze[r] !== p) { L[0] = w - this.krok; L[1] = bok; L[2] = z; this._pole(this.PASAZE[this.pasaze[r]], R.pasaz, this.pasaze[r] === PASAZ_M03_ZA ? -1 : 1, 1); }
      }
    }
    return ma;
  }
  _sasiad(i, brzeg, zn) {
    const Q = this.q, L = this.L, r = this.zebra[i], zm = r >= MUR ? 1 : zn; if (r === DNO) { this._dno(brzeg); return; } if (r < ZEBRO) return;
    L[0] = this.M[1]; L[1] = Q[1]; L[2] = Q[2]; this._pole(this.ZEBRA[r], R.zebro, zm, zm);
  }
  /** Sama płyta dna połówki, której środek jest o `M[1]` metrów od punktu: pudełko od osi kanału do ściany. */
  _dno(brzeg) {
    const Q = this.q, L = this.L; L[0] = this.M[1]; L[1] = Q[1] - (brzeg ? -D.pol / 2 : D.pol / 2); L[2] = Q[2] - (D.spod + D.wierzch) / 2;
    const a = Math.abs(L[0]) - this.pol / 2, b = Math.abs(L[1]) - D.pol / 2, c = Math.abs(L[2]) - (D.wierzch - D.spod) / 2; if (a >= Q[3] || b >= Q[3] || c >= Q[3]) return;
    const A = a > 0 ? a : 0, B = b > 0 ? b : 0, C = c > 0 ? c : 0, r2 = A * A + B * B + C * C;
    // w płycie zawsze ku górze: od spodu i z boków zamyka ją kadłub
    if (r2 === 0) { if (c < Q[3]) { Q[3] = c; Q[4] = Q[5] = 0; Q[6] = 1; Q[7] = R.dno; } return; }
    const r = Math.sqrt(r2); if (r >= Q[3]) return; Q[3] = r; Q[4] = Math.sign(L[0]) * A / r; Q[5] = Math.sign(L[1]) * B / r; Q[6] = Math.sign(L[2]) * C / r; Q[7] = R.dno;
  }

  /** Kil, doki i hala przeglądów od strony kosmosu. */
  _nabrzeze(k) {
    const Q = this.q, x = this.M[0], bok = Q[1], z = Q[2], L = this.L, w = x - this.pol, l = k ? k - 1 : this.n - 1, r = k + 1 < this.n ? k + 1 : 0, doP = this.krok - x; let ma = false;
    if (bok < 8448 + Q[3] && z > -1024 - Q[3] && z < 1024 + Q[3]) {
      const T = this.ZAKLADY, a = this.zaklady[k]; if (a) { L[0] = w; L[1] = bok; L[2] = z; if (this._pole(T[a], R.nabrzeze, 1, 1)) ma = true; }
      if (x < Q[3] && this.zaklady[l]) { L[0] = w + this.krok; L[1] = bok; L[2] = z; this._pole(T[this.zaklady[l]], R.nabrzeze, 1, 1); }
      if (doP < Q[3] && this.zaklady[r]) { L[0] = w - this.krok; L[1] = bok; L[2] = z; this._pole(T[this.zaklady[r]], R.nabrzeze, 1, 1); }
    }
    if (bok > 9728 - Q[3] && z < Q[3] && this._ciag(this.kile, this.kil, k, l, r)) ma = true;
    return ma;
  }
  /** Ciąg jednakowych modułów na całe przęsło: własny odczyt, a sąsiad tylko tam, gdzie ciąg się zaczyna. */
  _ciag(T, P, k, l, r) {
    const Q = this.q, L = this.L, x = this.M[0], w = x - this.pol;
    if (T[k]) {
      L[0] = w; L[1] = Q[1]; L[2] = Q[2]; const ma = this._pole(P, R.kil, 1, 1);
      if (ma && Q[3] < 0 && !(T[l] && T[r])) { const e1 = T[l] ? Infinity : x, e2 = T[r] ? Infinity : this.krok - x, e = e1 < e2 ? e1 : e2; if (-e > Q[3]) { Q[3] = -e; Q[4] = e1 < e2 ? -1 : 1; Q[5] = Q[6] = 0; return false; } }
      return ma;
    }
    if (T[l] && x < Q[3]) { L[0] = w + this.krok; L[1] = Q[1]; L[2] = Q[2]; this._pole(P, R.kil, 1, 1); }
    if (T[r] && this.krok - x < Q[3]) { L[0] = w - this.krok; L[1] = Q[1]; L[2] = Q[2]; this._pole(P, R.kil, 1, 1); }
    return false;
  }

  _kadlub() {
    const Q = this.q, K = this.kadlub, W = K.Q; W[0] = Q[0]; W[1] = Q[1]; W[2] = Q[2]; K.czytaj();
    if (W[3] < Q[3]) { Q[3] = W[3]; Q[4] = W[4]; Q[5] = W[5]; Q[6] = W[4] === 0 && W[5] === 0 && W[6] === 0 ? 1 : W[6]; Q[7] = R.kadlub; }
  }

  /**
   * Pole `P` w miejscu `L` (metry od środka modelu wzdłuż ringu, w poprzek, w górę); `zx`, `zy` = −1, gdy oś modelu jest odwrócona. Zapisuje odpowiedź,
   * gdy jest bliższa. Zwraca true, gdy punkt leży w pudle pola, które ma w sobie kadłub. Poza pudłem liczy się droga do niego i odległość z jego brzegu.
   */
  _pole(P, rodzaj, zx, zy) {
    const L = this.L, A = this.A, Q = this.q, z = L[2], X = this.X; let x = zx * L[0], y = zy * L[1], za = 0;
    if (L[0] < X[0]) { za = L[0] - X[0]; x = zx * X[0]; } else if (L[0] > X[1]) { za = L[0] - X[1]; x = zx * X[1]; }      // za kresem brzegu liczy się droga do niego i odległość z tego miejsca
    if (P.lustro !== 0) { if (P.lustro === 1) { if (x < 0) { x = -x; zx = -zx; } } else if (y < 0) { y = -y; zy = -zy; } }
    const a = x < P.odX ? P.odX : x > P.x1 ? P.x1 : x, b = y < P.y0 ? P.y0 : y > P.y1 ? P.y1 : y, c = z < P.z0 ? P.z0 : z > P.z1 ? P.z1 : z, wx = x - a + zx * za, wy = y - b, wz = z - c, r2 = wx * wx + wy * wy + wz * wz;
    if (r2 > 1e-4) {
      const naj = Q[3]; if (naj <= 0 || r2 >= naj * naj) return false;
      A[0] = a; A[1] = b; A[2] = c; P.czytaj(A); let m = A[3]; m = m >= PEWNE21 ? m : m > OD ? OD + (m - OD) * SKALA : m > 0 ? m : 0;
      const d = Math.sqrt(r2 + m * m); if (d >= naj) return false;
      const u = wx + m * A[4], v = wy + m * A[5], w = wz + m * A[6], l = Math.sqrt(u * u + v * v + w * w) || 1;
      Q[3] = d; Q[4] = zx * u / l; Q[5] = zy * v / l; Q[6] = w / l; Q[7] = rodzaj; return false;
    }
    A[0] = a; A[1] = b; A[2] = c; P.czytaj(A); let d = A[3]; if (d > OD && d < PEWNE21) d = OD + (d - OD) * SKALA;
    if (d < Q[3]) { Q[3] = d; Q[4] = zx * A[4]; Q[5] = zy * A[5]; Q[6] = A[6]; if (A[4] === 0 && A[5] === 0 && A[6] === 0) Q[6] = 1; Q[7] = rodzaj; }
    return P.pelne;
  }

  /** Wersje zbiorcze z umowy: `T` = [luk, bok, z] × n → metry w `M`, normalne w `N`. */
  odstepy(T, n, M) { const Q = this.Q; for (let i = 0; i < n; i++) { Q[0] = T[3 * i]; Q[1] = T[3 * i + 1]; Q[2] = T[3 * i + 2]; Q[3] = PEWNE21; this.zbierz(Q); M[i] = Q[3]; } }
  odstepyN(T, n, M, N) { const Q = this.Q; for (let i = 0; i < n; i++) { Q[0] = T[3 * i]; Q[1] = T[3 * i + 1]; Q[2] = T[3 * i + 2]; Q[3] = PEWNE21; Q[4] = Q[5] = 0; Q[6] = 1; this.zbierz(Q); M[i] = Q[3]; N[3 * i] = Q[4]; N[3 * i + 1] = Q[5]; N[3 * i + 2] = Q[6]; } }
}
