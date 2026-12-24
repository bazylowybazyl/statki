// NAPRAWA OKRĘTU W DOKU (moduł czysty rdzenia: bez three, DOM i okna; liczy ją worker). Co trzeba zrobić, w jakiej kolejności i kiedy.
//
// Pracują BRYGADY po obu burtach, każda ma swój odcinek kadłuba podzielony na PASY w poprzek. W pasie najpierw szkielet (węzły wracają na
// miejsce, belki zrastają się po kolei), potem obiekty: brakujące płyty, wieże i silniki lecą z podajnika w ścianie doku na swoje miejsce, a
// pogięte płyty prostują się na kadłubie. Brygada nie czeka z następnym pasem na płyty poprzedniego. Obiekt siada dopiero, gdy stoi cały szkielet, który
// go trzyma, i jego podpora; do tego czasu czeka nad miejscem.
//
// Harmonogram jest ten sam na sucho i naprawdę: `czasNaprawy` przechodzi go bez okrętu, więc zapowiedź w panelu to prawdziwy czas pracy.
// Stan fizyki zmienia tylko `odbudowa.js`. Lot obiektu to rekord lotu płyty z prędkością, więc obraz jest gładki przy każdej liczbie klatek.
import { MAX_MOC, kwatNaMacierz, macierzNaKwat } from '../plyty/mocowania.js';
import { PowietrzeOkretu } from '../wnetrznosci/przedzialy.js';
import { K as KLASA } from '../fizyka/szkielet.js';
import { doMontazu, ozywWezel, poZmianach, prostujPlyte, prostujWezel, prowadzObiekt, przeszczep, spawajBelke, ukrytaNaStale, zakoncz, zamontuj } from './odbudowa.js';

export const NAPRAWA = Object.freeze({
  pasow: 6,             // pasów na brygadę (długi kadłub ma więcej brygad, więc pas ma 50–100 m)
  prostuje: 2.4,        // [s] prostowanie szkieletu w pasie
  belekNaS: 16,         // belek na sekundę i brygadę
  lot: 6.2,             // [s] obiekt z podajnika na miejsce
  odstep: .55,          // [s] najmniej między startami jednej brygady
  naraz: 6,             // obiektów w drodze na brygadę
  blacha: 1.5,          // [s] prostowanie płyty na kadłubie
  blachNaraz: 4,
  czeka: .82,           // w tym miejscu drogi obiekt czeka, aż szkielet pod nim stanie
  najdluzej: 100,       // [s] większe uszkodzenia dostają więcej rąk, nie więcej czasu
  rdzen: 14,            // [s] reaktor od zera do pełna
  krzywy: .03           // [m] węzeł bliżej spoczynku uchodzi za prosty
});
export const ZAKRESY_NAPRAWY = Object.freeze(['wszystko', 'uklady']);
/** Zdarzenie kroku dla obrazu (rama okrętu): rodzaj, brygada, numer obiektu albo belki, punkt (3), kierunek na zewnątrz (3), rozmiar [m]. */
export const ZD_DOKU = 10;
export const RODZAJ_ZD = Object.freeze({ BELKA: 1, SIADA: 2, BLACHA: 3, START: 4 });

/** Ile brygad ma okręt tej długości, zawsze parzyście: po tyle samo na każdej burcie. */
export const ileBrygad = (dl) => 2 * (dl < 300 ? 1 : dl < 900 ? 2 : 3);

const glad = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u));
const obrys = (ok) => ok.d.obrys;

/** Podział kadłuba: brygada i pas dla punktu ramy okrętu. */
function podzial(ok) {
  const ob = obrys(ok), dl = ob.x1 - ob.x0, n = ileBrygad(dl), wz = n / 2, P = NAPRAWA.pasow;
  return { n, pasow: n * P, dl,
    pas(x, y) {
      const u = Math.max(0, Math.min(.99999, (x - ob.x0) / dl)) * wz, i = Math.floor(u);
      return ((y >= 0 ? 0 : wz) + i) * P + Math.floor((u - i) * P);
    },
    srodek(b) { const i = b % wz; return ob.x0 + dl * (i + .5) / wz; }
  };
}

/** Wieże, silniki i płyty pod dyszami razem z tym, na czym stoją: „tylko układy”. */
function obiektyUkladow(ok, sc) {
  const st = ok.stan, M = st.M, jest = new Uint8Array(M.n), pod = podpory(M), dodaj = (o) => { while (o >= 0 && !jest[o]) { jest[o] = 1; o = pod[o]; } };
  for (const w of ok.walka?.def ?? []) dodaj(w.o);
  const S = ok.wn?.W.silniki;
  if (S) for (let i = 0; i < S.n; i++) dodaj(S.o[i]);
  const D = sc?.momentDysz;
  if (D?.ok === ok) for (let i = 0; i < D.n; i++) dodaj(D.plyta[i]);
  return jest;
}
/** Podpora obiektu (−1 — trzyma go sam szkielet). */
function podpory(M) {
  const p = new Int32Array(M.n).fill(-1);
  for (let o = 0; o < M.n; o++) { const L = M.osprzet?.[o]; if (L) for (const q of L) p[q] = o; }
  return p;
}
/** Obiekt siedzi na odciętej sekcji: z okrętu już go nie ma, choć jeszcze nie odpadł. */
function naOdlamie(M, o, zywy) { for (let j = 0; j < M.nRozne[o]; j++) if (zywy(M.rozne[o * MAX_MOC + j])) return false; return M.nRozne[o] > 0; }
const zuzyta = (st, o) => st.hp[o] < st.hpMax[o] - 1e-3 || st.odgiecia.lok[o] >= 0 || (st.szklo !== null && st.szklo.rysa[o] > 0);

/**
 * Co jest do zrobienia: numery węzłów (martwe, krzywe), belek i obiektów (brakujące, pogięte na miejscu) oraz liczby dla panelu. Tylko czyta.
 */
export function przeglad(ok, sc, zakres = 'wszystko') {
  const m = ok.model, sz = ok.sz, P0 = m.P0, X = ok.X, st = ok.stan, M = st.M, E = NAPRAWA.krzywy ** 2, H = ok.hpBelek;
  const R = { zakres, martwe: [], krzywe: [], belki: [], obiekty: [], blachy: [], plyty: 0, wieze: 0, silniki: 0, dysze: 0, rdzen: 0 };
  const zywy = (k) => m.indeksCiala(k) === 0;
  const s0 = m.bodies[0].nodeStore, slaby = (k) => { const i = m._gdzieI[k]; return s0.hp[i] < s0.maxHp[i] * .999; };
  const zly = (k) => !zywy(k) || slaby(k) || (X[k * 3] - P0[k * 3]) ** 2 + (X[k * 3 + 1] - P0[k * 3 + 1]) ** 2 + (X[k * 3 + 2] - P0[k * 3 + 2]) ** 2 > E;
  const zla = (e) => ok.zerw[e] || ok.plast[e] > 1e-5 || (H && H[e] === H[e]);
  let wezly = null, uk = null;
  if (zakres === 'uklady') {
    uk = obiektyUkladow(ok, sc); wezly = new Uint8Array(sz.n);
    for (let o = 0; o < M.n; o++) if (uk[o]) for (let j = 0; j < M.nRozne[o]; j++) wezly[M.rozne[o * MAX_MOC + j]] = 1;
    for (const e of ok.wn?.W.komora ?? []) wezly[sz.a[e]] = wezly[sz.b[e]] = 1;
    drogiDoKadluba(sz, zywy, wezly);
  }
  for (let k = 0; k < sz.n; k++) if ((!wezly || wezly[k]) && zly(k)) (zywy(k) ? R.krzywe : R.martwe).push(k);
  for (let e = 0; e < sz.a.length; e++) {
    if (!zla(e)) continue;
    const a = sz.a[e], b = sz.b[e];
    if (!wezly || (wezly[a] && wezly[b]) || ((wezly[a] || wezly[b]) && (wezly[a] || zywy(a)) && (wezly[b] || zywy(b)))) R.belki.push(e);
  }
  for (let o = 0; o < M.n; o++) {
    if (uk && !uk[o] || ukrytaNaStale(M, o)) continue;
    if (st.stan[o] !== 0 || naOdlamie(M, o, zywy)) R.obiekty.push(o); else if (zuzyta(st, o)) R.blachy.push(o);
  }
  const brak = new Set(R.obiekty);
  for (const w of ok.walka?.def ?? []) if (brak.has(w.o)) R.wieze++;
  const S = ok.wn?.W.silniki, D = sc?.momentDysz;
  if (S) for (let i = 0; i < S.n; i++) if (brak.has(S.o[i])) R.silniki++;
  if (D?.ok === ok) for (let i = 0; i < D.n; i++) if (brak.has(D.plyta[i])) R.dysze++;
  if (ok.wn) R.rdzen = 1 - Math.max(0, ok.wn.hp / ok.wn.hpMax);
  R.plyty = R.obiekty.length - R.wieze - R.silniki + R.blachy.length;
  R.belekWidocznych = R.belki.filter((e) => ok.zerw[e] && !(sz.niewid && sz.niewid[e])).length;
  R.koszt = koszt(ok, R);
  R.pusto = !R.martwe.length && !R.krzywe.length && !R.belki.length && !R.obiekty.length && !R.blachy.length && R.rdzen < 1e-3;
  return R;
}

/** Martwe węzły układów potrzebują drogi szkieletem do żywego kadłuba, inaczej wisiałyby w powietrzu. Dopisuje brakujące ogniwa. */
function drogiDoKadluba(sz, zywy, wezly) {
  const n = sz.n, skad = new Int32Array(n).fill(-2), kol = new Int32Array(n), od = new Int32Array(n + 1), kto = new Int32Array(sz.a.length * 2);
  for (let e = 0; e < sz.a.length; e++) { od[sz.a[e] + 1]++; od[sz.b[e] + 1]++; }
  for (let k = 0; k < n; k++) od[k + 1] += od[k];
  const w = od.slice(0, n);
  for (let e = 0; e < sz.a.length; e++) { kto[w[sz.a[e]]++] = sz.b[e]; kto[w[sz.b[e]]++] = sz.a[e]; }
  let i = 0, j = 0;
  for (let k = 0; k < n; k++) if (zywy(k)) { skad[k] = -1; kol[j++] = k; }
  while (i < j) { const k = kol[i++]; for (let q = od[k]; q < od[k + 1]; q++) if (skad[kto[q]] === -2) { skad[kto[q]] = k; kol[j++] = kto[q]; } }
  for (let k = 0; k < n; k++) if (wezly[k] && !zywy(k)) for (let p = skad[k]; p >= 0 && !zywy(p) && !wezly[p]; p = skad[p]) wezly[p] = 1;
}

/** Cena w kredytach: robocizna i materiał, bez ukrytych opłat. */
function koszt(ok, R) {
  const st = ok.stan, tw = ok.d.twardosc || 1;
  let k = R.belekWidocznych * 22 + (R.martwe.length + R.krzywe.length) * 3 + R.rdzen * 9000 * Math.sqrt(tw);
  for (const o of R.obiekty) k += 12 + st.hpMax[o] / tw * .42;
  for (const o of R.blachy) k += (st.hpMax[o] - Math.max(0, st.hp[o])) / tw * .2;
  return Math.round((k + R.wieze * 900 + R.silniki * 2400) / 100) * 100;
}

/** Prace rozłożone na brygady i pasy. Pas przy żywym kadłubie idzie pierwszy, więc szkielet zawsze przyrasta do tego, co stoi. */
function rozklad(ok, R) {
  const D = podzial(ok), P0 = ok.model.P0, sz = ok.sz, M = ok.stan.M, pod = podpory(M);
  const pasy = Array.from({ length: D.pasow }, (_, i) => ({ nr: i, martwe: [], krzywe: [], belki: [], obiekty: [], blachy: [], zywe: 0 }));
  const pasWezla = (k) => D.pas(P0[k * 3], P0[k * 3 + 1]), pasObiektu = (o) => D.pas(M.srodek[o * 3], M.srodek[o * 3 + 1]);
  for (let k = 0; k < sz.n; k++) if (ok.model.indeksCiala(k) === 0) pasy[pasWezla(k)].zywe++;
  for (const k of R.martwe) pasy[pasWezla(k)].martwe.push(k);
  for (const k of R.krzywe) pasy[pasWezla(k)].krzywe.push(k);
  for (const e of R.belki) { const a = sz.a[e] * 3, b = sz.b[e] * 3; pasy[D.pas((P0[a] + P0[b]) / 2, (P0[a + 1] + P0[b + 1]) / 2)].belki.push(e); }
  for (const o of R.obiekty) pasy[pasObiektu(o)].obiekty.push(o);
  for (const o of R.blachy) pasy[pasObiektu(o)].blachy.push(o);
  // Belka z końcem w cudzym pasie czeka na niego: zrasta się z tym pasem, który skończy później.
  const zKlasa = (e) => (sz.niewid && sz.niewid[e] ? 1e6 : sz.klasa[e] === KLASA.glowna ? 0 : 1e5) + P0[sz.a[e] * 3 + 2];
  for (const p of pasy) {
    p.belki.sort((a, b) => zKlasa(a) - zKlasa(b));
    const kolej = (o) => (pod[o] >= 0 ? 2 : M.typ[o] === 0 ? 1 : 0);
    p.obiekty.sort((a, b) => kolej(a) - kolej(b) || M.srodek[a * 3] - M.srodek[b * 3]);
    p.pusty = !p.martwe.length && !p.krzywe.length && !p.belki.length;
  }
  const brygady = Array.from({ length: D.n }, (_, b) => {
    const L = pasy.slice(b * NAPRAWA.pasow, (b + 1) * NAPRAWA.pasow), najb = Math.max(...L.map((p) => p.zywe)), i0 = L.findIndex((p) => p.zywe === najb);
    return { nr: b, pasy: L.map((p, i) => [Math.abs(i - i0), p]).sort((x, y) => x[0] - y[0]).map((x) => x[1]) };
  });
  const trzyma = (o) => { const s = new Set(); for (let j = 0; j < M.nRozne[o]; j++) s.add(pasWezla(M.rozne[o * MAX_MOC + j])); return [...s]; };
  const nosne = new Map([...R.obiekty].map((o) => [o, trzyma(o)]));
  return { D, pasy, brygady, nosne, pod };
}

/**
 * Harmonogram pracy. `F` — co robić z okrętem w tych samych chwilach (na sucho: nic): prostuj(pas, u), belki(pas, od, do), pas(pas), start(L), lot(L, u),
 * siada(L), blacha(o, u, brygada).
 */
class Harmonogram {
  constructor(Z, tempo, rdzen) {
    this.Z = Z; this.t = 0; this.konczy = false; this.rdzen = rdzen * NAPRAWA.rdzen;
    const N = NAPRAWA, k = Math.sqrt(tempo);
    this.belekNaS = N.belekNaS * tempo; this.naraz = Math.round(N.naraz * tempo); this.odstep = N.odstep / tempo; this.blachNaraz = Math.round(N.blachNaraz * tempo);
    this.lot = N.lot / Math.min(1.35, k); this.prostuje = N.prostuje / Math.min(1.8, k);
    this.gotowyPas = Uint8Array.from(Z.pasy, (p) => (p.pusty ? 1 : 0)); this.brak = new Set(Z.nosne.keys()); this.wDrodze = new Set(); this.stracone = new Set();
    this.B = Z.brygady.map((b) => ({ nr: b.nr, pasy: b.pasy, i: 0, faza: 0, t: 0, zrobione: 0, j: 0, k: 0, start: -1, lista: [], loty: [], blachy: [], w: [], q: 0 }));
  }
  /** Szkielet pasa: prostowanie, potem belki po kolei. Zwraca true, gdy brygada skończyła wszystkie swoje pasy. */
  szkielet(b, dt, F) {
    for (; b.i < b.pasy.length; b.i++) {
      const p = b.pasy[b.i];
      if (!p.pusty) {
        if (this.konczy && b.faza === 0 && b.t === 0) return true;
        if (b.faza === 0) {
          const T = p.krzywe.length || p.martwe.length ? this.prostuje : 0;
          b.t += dt;
          if (T) F?.prostuj(p, Math.min(1, b.t / T), b.nr);
          if (b.t < T) return false;
          b.faza = 1; b.zrobione = 0; b.t = 0;
        }
        const od = Math.floor(b.zrobione);
        b.zrobione = Math.min(p.belki.length, b.zrobione + this.belekNaS * dt);
        F?.belki(p, od, Math.floor(b.zrobione), b.nr);
        if (b.zrobione < p.belki.length) return false;
        b.faza = 0; b.t = 0; b.zrobione = 0;
      }
      this.gotowyPas[p.nr] = 1; F?.pas(p);
      for (const o of p.obiekty) b.w.push(o);
      for (const o of p.blachy) b.lista.push(o);
      if (!p.pusty) { b.i++; return b.i >= b.pasy.length; }
    }
    return true;
  }
  /** Podpora przepadła w czasie pracy (trafienie w doku): część nie ma dokąd lecieć, zajmie się nią następna naprawa. */
  bezPodpory(o) { return this.stracone.has(this.Z.pod[o]); }
  /** Następna część brygady. Część na podporze czekającej jeszcze w podajniku nie rusza przed nią, inaczej obie stałyby bez końca. */
  nastepna(b) {
    for (let i = b.q; i < b.w.length; i++) {
      const o = b.w[i], p = this.Z.pod[o];
      if (this.bezPodpory(o)) { this.stracone.add(o); this.brak.delete(o); b.w[i] = b.w[b.q]; b.q++; continue; }
      if (p >= 0 && this.brak.has(p) && !this.wDrodze.has(p)) continue;
      b.w[i] = b.w[b.q]; b.q++; return o;
    }
    return -1;
  }
  stoi(o) { const p = this.Z.pod[o]; if (p >= 0 && this.brak.has(p)) return false; for (const q of this.Z.nosne.get(o)) if (!this.gotowyPas[q]) return false; return true; }
  krok(dt, F = null) {
    this.t += dt;
    let koniec = true;
    if (this.rdzen > 0) { this.rdzen = Math.max(0, this.rdzen - dt); F?.rdzen(this.rdzen); if (!this.konczy) koniec = false; }
    for (const b of this.B) {
      if (!this.szkielet(b, dt, F)) koniec = false;
      // obiekty w drodze
      for (let i = b.loty.length - 1; i >= 0; i--) {
        const L = b.loty[i], u = (L.t + dt) / this.lot;
        if (!L.wraca && this.bezPodpory(L.o)) { this.stracone.add(L.o); L.wraca = true; }
        if (u >= 1 && !L.wraca && F?.mozna && !F.mozna(L.o)) { this.stracone.add(L.o); L.wraca = true; }
        if (u > NAPRAWA.czeka && !L.wraca && !L.wolno && !(L.wolno = this.stoi(L.o))) { if (this.konczy) L.wraca = true; else { F?.lot(L, NAPRAWA.czeka); L.t = NAPRAWA.czeka * this.lot; continue; } }
        if (L.wraca) { L.t -= dt; if (L.t <= 0) { F?.wraca(L); this.wDrodze.delete(L.o); this.brak.delete(L.o); b.loty.splice(i, 1); } else F?.lot(L, L.t / this.lot); continue; }
        L.t += dt;
        if (u >= 1) { F?.siada(L); this.brak.delete(L.o); this.wDrodze.delete(L.o); b.loty.splice(i, 1); } else F?.lot(L, u);
      }
      if (!this.konczy && b.q < b.w.length && b.loty.length < this.naraz && this.t - b.start >= this.odstep) {
        const o = this.nastepna(b);
        if (o >= 0) { const L = { o, brygada: b.nr, t: 0, wolno: false, wraca: false }; b.start = this.t; b.loty.push(L); this.wDrodze.add(o); F?.start(L); }
      }
      // blachy prostowane na miejscu
      for (let i = b.blachy.length - 1; i >= 0; i--) {
        const L = b.blachy[i]; L.t += dt;
        const u = Math.min(1, L.t / NAPRAWA.blacha); F?.blacha(L, u);
        if (u >= 1) b.blachy.splice(i, 1);
      }
      while (!this.konczy && b.k < b.lista.length && b.blachy.length < this.blachNaraz) { const L = { o: b.lista[b.k++], brygada: b.nr, t: 0, p: null }; b.blachy.push(L); }
      if (b.loty.length || b.blachy.length || (!this.konczy && (b.q < b.w.length || b.k < b.lista.length))) koniec = false;
    }
    return koniec;
  }
}
/** Ten sam harmonogram na sucho [s]. */
function naSucho(Z, tempo, rdzen) {
  const H = new Harmonogram(Z, tempo, rdzen), dt = .05;
  while (!H.krok(dt) && H.t < 3600);
  return H.t;
}
const tempoDla = (Z, rdzen) => Math.max(1, Math.min(8, naSucho(Z, 1, rdzen) / NAPRAWA.najdluzej));

/** Zapowiedź dla panelu: przegląd i prawdziwy czas pracy. */
export function planNaprawy(ok, sc, zakres) {
  const R = przeglad(ok, sc, zakres);
  if (R.pusto) return { zakres, czas: 0, koszt: 0, R };
  const Z = rozklad(ok, R);
  return { zakres, czas: naSucho(Z, tempoDla(Z, R.rdzen), R.rdzen), koszt: R.koszt, R };
}

const _p = [0, 0, 0], _q = new Float64Array(4), _v = [0, 0, 0], _w = [0, 0, 0], _a = [0, 0, 0], _R = new Float64Array(9), _S = new Float64Array(9), _T = new Float64Array(9);
/**
 * Kierunek na zewnątrz kadłuba w punkcie ramy okrętu: burta w bok, pokład w górę, dno w dół. Pokład i dno bierze z mapy wysokości w tym miejscu, a nie ze
 * środka całego okrętu, bo nadbudowa podnosi środek i pokład uchodziłby za spód.
 */
export function naZewnatrz(ok, x, y, z, wy) {
  const M = ok.d.mapa, i = Math.max(0, Math.min(M.W - 1, Math.round((x - M.x0) / M.cell - .5))), j = Math.max(0, Math.min(M.H - 1, Math.round((y - M.y0) / M.cell - .5)));
  let j0 = 0, j1 = M.H - 1; while (j0 < j1 && !(M.top[j0 * M.W + i] > M.bot[j0 * M.W + i])) j0++; while (j1 > j0 && !(M.top[j1 * M.W + i] > M.bot[j1 * M.W + i])) j1--;
  const c = Math.max(j0, Math.min(j1, j)) * M.W + i, t = M.top[c], b = M.bot[c], a = ogr((j - (j0 + j1) / 2) / Math.max(1, (j1 - j0) / 2)), h = t > b ? ogr((z - (t + b) / 2) / Math.max(1, (t - b) / 2)) : z >= 0 ? 1 : -1;
  // przy samej krawędzi wygrywa burta, dalej od niej pokład albo dno
  const p = a * a * a * a * Math.sign(a) * .9, d = (h >= 0 ? 1 : -1) * (.25 + .75 * Math.abs(h)), l = Math.sqrt(p * p + d * d);
  wy[0] = 0; wy[1] = p / l; wy[2] = d / l;
  return wy;
}
const ogr = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);

/** Praca w toku. `podajnik(brygada, wy)` — miejsce w ramie okrętu, z którego brygada bierze części. */
export class NaprawaOkretu {
  constructor(sc, ok, zakres, podajnik) {
    this.sc = sc; this.ok = ok; this.zakres = zakres; this.podajnik = podajnik;
    przeszczep(ok);
    const R = przeglad(ok, sc, zakres), Z = rozklad(ok, R), tempo = tempoDla(Z, R.rdzen);
    this.R = R; this.Z = Z; this.razem = Math.max(.1, naSucho(Z, tempo, R.rdzen)); this.koszt = R.koszt;
    this.H = new Harmonogram(Z, tempo, R.rdzen);
    this.rdzen0 = ok.wn ? { hp: ok.wn.hp, ile: this.H.rdzen, zostalo: this.H.rdzen } : null;
    // dla panelu: ile jeszcze zostało, maleje z każdą zrobioną rzeczą
    const M = ok.stan.M, wieze = new Set((ok.walka?.def ?? []).map((w) => w.o)), S = ok.wn?.W.silniki, silniki = new Set(S ? Array.from(S.o).slice(0, S.n) : []);
    this.zostaje = { plyty: R.plyty, belki: R.belekWidocznych, wieze: R.wieze, silniki: R.silniki, dysze: R.dysze, rdzen: R.rdzen };
    const D = sc?.momentDysz, dysze = new Set(D?.ok === ok ? Array.from(D.plyta).slice(0, D.n) : []);
    this.rodzaj = (o) => { const q = this.zostaje, k = wieze.has(o) ? 'wieze' : silniki.has(o) ? 'silniki' : 'plyty'; q[k] = Math.max(0, q[k] - 1); if (dysze.has(o)) q.dysze = Math.max(0, q.dysze - 1); };
    this.zd = []; this.ozyly = this.zmiany = false; this.gotowa = false; this.przerwana = false;
    this.praca = Z.brygady.map(() => ({ x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, t: -1e9, rodzaj: 0 }));
    this.loty = new Map();
    this.X0 = Float64Array.from(ok.X); for (let i = 0; i < this.X0.length; i++) if (this.X0[i] !== this.X0[i]) this.X0[i] = ok.model.P0[i];
    ok.stan.wNaprawie = true;
    // Trafienie w czasie pracy nie może rozciąć ciała: rozpad zagęszcza magazyny, a naprawa trafiałaby w cudze węzły. Kadłub i tak trzymają uchwyty, a co jest odcięte, silnik sprawdzi w `koniec`.
    ok.model.bodies[0].noSplit = true;
  }
  get postep() { return this.gotowa ? 1 : Math.min(.999, this.H.t / this.razem); }
  get zostalo() { return this.gotowa ? 0 : Math.max(0, this.razem - this.H.t); }
  /** Obiekty w drodze kończą lot, otwarty pas dochodzi do końca, nowych nikt nie zaczyna. */
  przerwij() { if (!this.gotowa) { this.H.konczy = this.przerwana = true; } }

  /** Okręt zniknął z doku w połowie pracy: części w drodze zostają zwykłymi płytami w locie. */
  porzuc() {
    const st = this.ok.stan; for (const o of this.loty.keys()) st.montaz[o] = 0; this.loty.clear(); this.przerwana = true;
    if (this.sc.okrety.includes(this.ok)) { this.koniec(); return; }
    st.wNaprawie = false; this.ok.model.bodies[0].noSplit = false; this.gotowa = true;      // okręt sprzed resetu: silnika już nie dotyczy
  }

  krok(dt) {
    this.zd.length = 0; this.ozyly = this.zmiany = false; this.dt = dt;
    if (this.gotowa) return true;
    const koniec = this.H.krok(dt, this);
    if (this.zmiany || this.ozyly) poZmianach(this.ok, this.ozyly);
    if (koniec) this.koniec();
    return this.gotowa;
  }
  koniec() {
    const { ok, sc } = this, st = ok.stan, w = ok.wn;
    st.wNaprawie = false;
    const pelna = this.zakres === 'wszystko' && !this.przerwana && !this.H.stracone.size;
    zakoncz(ok);
    const b = ok.model.bodies[0]; b.noSplit = false;
    // Naprawa samych układów albo przerwana może zostawić kawałek bez połączenia z kadłubem: silnik sprawdzi to jak po każdym zerwaniu.
    if (b.liveBeams < b.beamStore.count && !ok.model.D.splitQueue.includes(b)) ok.model.D.splitQueue.push(b);
    else if (pelna && b.liveBeams === b.beamStore.count) ok.hpBelek?.fill(NaN);
    if (w) {
      // powietrze wraca dopiero do szczelnego kadłuba: po naprawie samych układów i po przerwanej dziury zostają dziurami
      let szczelny = true; for (let o = 0; o < st.n && szczelny; o++) szczelny = st.stan[o] === 0 || ukrytaNaStale(st.M, o);
      if (szczelny) { if (w.przedzialy) { w.przedzialy = new PowietrzeOkretu(w.przedzialy.D); w.przedzialy.zmiana = true; } w.powietrze = 1; w.wyrwyDo.fill(0); }
      w.kadlubBrudny = true;
    }
    if (sc?.momentDysz?.ok === ok) sc.momentDysz.ok = null;      // budżet dysz od nowa, z masą i tensorem po naprawie
    this.gotowa = true;
  }
  zdarzenie(rodzaj, brygada, nr, x, y, z, rozmiar) {
    naZewnatrz(this.ok, x, y, z, _a);
    this.zd.push(rodzaj, brygada, nr, x, y, z, _a[0], _a[1], _a[2], rozmiar);
    const q = this.praca[brygada];
    q.x = x; q.y = y; q.z = z; q.nx = _a[0]; q.ny = _a[1]; q.nz = _a[2]; q.t = this.H.t; q.rodzaj = rodzaj;
  }

  // ------------------------------------------------------------------------------------------- harmonogram → okręt
  prostuj(p, u) {
    const { ok } = this, v = glad(u);
    for (const k of p.krzywe) prostujWezel(ok, k, this.X0, v);
    if (u >= 1) for (const k of p.martwe) if (ozywWezel(ok, k)) this.ozyly = true;
    this.zmiany = true;
  }
  belki(p, od, ile, brygada) {
    const { ok } = this, sz = ok.sz, P0 = ok.model.P0;
    for (let i = od; i < ile; i++) {
      const e = p.belki[i];
      if (!spawajBelke(ok, e)) { this.czekajace ??= []; if (ok.model.bodies[0].beamStore.broken[e]) this.czekajace.push(e); continue; }
      if (sz.niewid && sz.niewid[e]) continue;
      this.zostaje.belki = Math.max(0, this.zostaje.belki - 1);
      const a = sz.a[e] * 3, b = sz.b[e] * 3;
      this.zdarzenie(RODZAJ_ZD.BELKA, brygada, e, (P0[a] + P0[b]) / 2, (P0[a + 1] + P0[b + 1]) / 2, (P0[a + 2] + P0[b + 2]) / 2, 6);
    }
    if (ile > od) this.zmiany = true;
  }
  /** Pas stoi: belki, które czekały na jego węzły, zrastają się teraz. */
  pas() {
    const C = this.czekajace;
    if (!C?.length) return;
    for (let i = C.length - 1; i >= 0; i--) if (spawajBelke(this.ok, C[i])) { C[i] = C[C.length - 1]; C.pop(); this.zmiany = true; }
  }
  /** Przyrostami, żeby trafienie w czasie pracy zostało trafieniem. */
  rdzen(zostalo) {
    const w = this.ok.wn, r = this.rdzen0; if (!w || !(r.ile > 0)) return;
    w.hp = Math.min(w.hpMax, w.hp + (w.hpMax - r.hp) * (r.zostalo - zostalo) / r.ile); r.zostalo = zostalo; if (w.hpMax - w.hp < 1e-6 * w.hpMax) w.hp = w.hpMax;
    this.zostaje.rdzen = 1 - Math.max(0, w.hp / w.hpMax); w.kadlubBrudny = true;
  }
  /** Czy część ma na czym usiąść: podpora stoi i żyje choć jeden węzeł, który ją trzyma. */
  mozna(o) {
    const st = this.ok.stan, M = st.M, p = this.Z.pod[o], m = this.ok.model;
    if (p >= 0 && st.stan[p] !== 0) return false;
    for (let j = 0; j < M.nRozne[o]; j++) if (m.indeksCiala(M.rozne[o * MAX_MOC + j]) === 0) return true;
    return M.nRozne[o] === 0;
  }
  start(L) {
    const { ok } = this, st = ok.stan, M = st.M, o = L.o, i = o * 3, S = this.podajnik(L.brygada, [0, 0, 0], o), E = [M.srodek[i], M.srodek[i + 1], M.srodek[i + 2]], n = naZewnatrz(ok, E[0], E[1], E[2], [0, 0, 0]);
    const d = Math.sqrt((S[0] - E[0]) ** 2 + (S[1] - E[1]) ** 2 + (S[2] - E[2]) ** 2), h = 40 + .22 * d;
    L.S = S; L.E = E; L.A = [S[0] + (E[0] - S[0]) * .12, S[1] + (E[1] - S[1]) * .34, S[2] + .1 * d * (n[2] >= 0 ? 1 : -1)]; L.C = [E[0], E[1] + n[1] * h, E[2] + n[2] * h];
    // w podajniku płyta leży inaczej niż na kadłubie: obrót z numeru, bez losowania
    const f = (o * .61803399) % 1, kat = .9 + .8 * f, ax = Math.cos(6.283 * f), ay = Math.sin(6.283 * f);
    L.q0 = [Math.cos(kat / 2), ax * Math.sin(kat / 2), ay * Math.sin(kat / 2), 0];
    doMontazu(st, o); this.loty.set(o, L);
    this.lot(L, 0);
    this.zdarzenie(RODZAJ_ZD.START, L.brygada, o, S[0], S[1], S[2], M.rozmiar[o]);
  }
  /** Miejsce obiektu w ramie okrętu dla drogi u. */
  naDrodze(L, u, p, q) {
    const s = glad(u), a = 1 - s, A = a * a * a, B = 3 * a * a * s, C = 3 * a * s * s, D = s * s * s;
    for (let i = 0; i < 3; i++) p[i] = A * L.S[i] + B * L.A[i] + C * L.C[i] + D * L.E[i];
    // najkrótszy obrót od `q0` do ustawienia na kadłubie, skończony tuż przed miejscem
    const w = Math.acos(Math.min(1, L.q0[0])) * (1 - glad(Math.min(1, u * 1.18))), z = Math.sqrt(Math.max(1e-12, 1 - L.q0[0] ** 2)), k = Math.sin(w) / z;
    q[0] = Math.cos(w); q[1] = L.q0[1] * k; q[2] = L.q0[2] * k; q[3] = L.q0[3] * k;
  }
  lot(L, u) {
    const { ok, dt = 1 / 60 } = this, m = ok.model, Rm = m.ramaM.R, T = this.H.lot, u2 = Math.min(1, u + (L.wraca ? -1 : L.wolno || u < NAPRAWA.czeka ? 1 : 0) * dt / T), t = this.sc.czas + dt;
    const p0 = [0, 0, 0], q0 = new Float64Array(4);
    this.naDrodze(L, u, p0, q0); this.naDrodze(L, Math.max(0, u2), _p, _q);
    const a = m.zRamy(p0[0], p0[1], p0[2], [0, 0, 0]), b = m.zRamy(_p[0], _p[1], _p[2], [0, 0, 0]);
    for (let i = 0; i < 3; i++) _v[i] = (b[i] - a[i]) / dt;
    // obrót w świecie: rama okrętu × obrót na drodze; prędkość kątowa z różnicy obu chwil
    kwatNaMacierz(q0, 0, _R); mnoz(Rm, _R, _S); macierzNaKwat(_S, q0, 0);
    kwatNaMacierz(_q, 0, _R); mnoz(Rm, _R, _T);
    let wx = 0, wy = 0, wz = 0;
    for (let c = 0; c < 3; c++) { const x = _S[c], y = _S[3 + c], z = _S[6 + c], X = _T[c], Y = _T[3 + c], Z = _T[6 + c]; wx += y * Z - z * Y; wy += z * X - x * Z; wz += x * Y - y * X; }
    _w[0] = wx / 2 / dt; _w[1] = wy / 2 / dt; _w[2] = wz / 2 / dt;
    prowadzObiekt(ok.stan, m, L.o, a, q0, _v, _w, t);
  }
  siada(L) {
    const { ok } = this, st = ok.stan, M = st.M, o = L.o, i = o * 3, W = ok.walka, w = ok.wn;
    zamontuj(ok, o); this.loty.delete(o); this.zmiany = true; this.rodzaj(o);
    if (W) for (let j = 0; j < W.n; j++) if (W.def[j].o === o) { W.zyje[j] = 1; W.przel[j] = W.salwa[j] = W.salwaT[j] = W.ladowanie[j] = 0; W.yaw[j] = W.def[j].yaw0; W.pitch[j] = W.bron[j].katWyrzutu; }
    if (w) for (let j = 0; j < w.W.silniki.n; j++) if (w.W.silniki.o[j] === o) w.silZyje[j] = 1;
    this.zdarzenie(RODZAJ_ZD.SIADA, L.brygada, o, M.srodek[i], M.srodek[i + 1], M.srodek[i + 2], M.rozmiar[o]);
  }
  /** Przerwana naprawa: część, dla której nie ma jeszcze szkieletu, wraca do podajnika i znika w ścianie. */
  wraca(L) {
    const st = this.ok.stan, o = L.o, i = st.wolne.indexOf(o);
    st.montaz[o] = 0; st.stan[o] = 3; st.licz.rozbite++; if (i >= 0) st.wolne.splice(i, 1);
    st.wersjaWolnych++; st.wersjaStanu++; st._zapiszLot(o); this.loty.delete(o);
  }
  blacha(L, u) {
    const st = this.ok.stan, o = L.o;
    L.p ??= { kat: st.odgiecia.kat[o], wgniot: st.odgiecia.wgniot[o], hp: Math.max(0, st.hp[o]), u: 0, rysa: st.szklo !== null ? st.szklo.rysa[o] : 0 };
    if (st.stan[o] !== 0) return;          // spadła w trakcie (trafienie w doku): wraca dopiero z następną naprawą
    prostujPlyte(st, o, L.p, glad(u));
    if (this.ok.wn) this.ok.wn.kadlubBrudny = true;
    if (u >= 1) { this.rodzaj(o); const M = st.M, i = o * 3; this.zdarzenie(RODZAJ_ZD.BLACHA, L.brygada, o, M.srodek[i], M.srodek[i + 1], M.srodek[i + 2], M.rozmiar[o]); }
  }
}
function mnoz(A, B, C) { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return C; }
