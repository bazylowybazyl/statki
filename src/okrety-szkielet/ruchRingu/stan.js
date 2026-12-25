// ============================================================
// RUCH W RINGU W FIZYCE (moduł czysty): statki kanału, bram G, moli i pochylni ustępują okrętom, a gdy się nie da — zderzają się z nimi.
// Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md, część „Ruch”. Bez rozkazu strony `sc.ruchRingu` = null i nic się nie liczy.
//
// Miejsca statków liczy `src/game/ringStocznia/ruchRingu21.js` z czasu gry, te same co obraz. Decyzje (`ustepowanie21.js`) zapadają tutaj,
// w każdym kroku; do obrazu idą migawką same poprawki i zdarzenia.
//
//  - MAŁY statek (prom, kurier): trafienie w miejscu dotyku, jak mała bryła lodu (`pierscienie/stan.js`), i wybuch. Tarcza go zatrzymuje.
//  - DUŻY (kontenerowiec, frachtowiec, liniowiec, jacht): rząd kul wzdłuż osi, styk węzłów szkieletu (`_collideTerrain`) w ruchu względnym.
//    Wolne otarcie odsuwa statek ze szlaku. Zderzenie szybsze niż ok. `rozpad` m/s rozbija go, a okręt dostaje resztę pędu i ranę.
//  - OLBRZYM na pochylni stoi w doku: zderza się jak ściana i się nie rozpada.
//  - PLATFORMA kolejki toru (`naped/kolejkaToru.js`, miejsca z rdzenia) jedzie po szynie: okręt się od niej odbija, a ona jedzie dalej.
//
// To samo `RuchRinguSceny` stoi w lustrze strony: nie liczy kroku, tylko trzyma ostatnią migawkę (`poprawki`, `zdarzenia`).
// ============================================================
import { DT } from '../stale.js';
import { SiatkaTrafien, promienOdcinka } from '../walka/trafienia.js';
import { wejscieOdcinkaT } from '../tarcze/ksztalt.js';
import { KLASA_TARCZY } from '../tarcze/tarcza.js';
import { liczbyOrbity21, montazOrbity21 } from '../../game/ringStocznia/orbita21.js';
import { LINIA_RUCHU, STATKI_RUCHU, TYP_RUCHU, utworzRuchRingu21 } from '../../game/ringStocznia/ruchRingu21.js';
import { MAKS_PRZESZKOD, POLA_PRZESZKODY, USTEPUJE, utworzUstepowanie21 } from '../../game/ringStocznia/ustepowanie21.js';
import { dworce21 } from '../../game/dworzec21/miejsca21.js';
import { cumy21 } from '../../game/dworzec21/bryly21.js';

export const RUCH_RINGU = Object.freeze({
  /** [m] dalej od osi kanału i wyżej niż tyle gracz jest poza ringiem: ruch jedzie według wzoru, poprawki znikają */
  odKanalu: 45000, nadKanalem: 40000,
  /** [m/s] okręt szybszy (platforma toru, skok) nie jest przeszkodą: nikt nie zdąży mu ustąpić */
  zaSzybki: 3000,
  /** [m] okręty dalej od gracza niż tyle nie liczą się dla ruchu (bliżej — każdy, ile by ich nie było) */
  okrety: 14000,
  /** masa statku na m³ kadłuba: frachtowiec szlaku waży tyle, co ten sam frachtowiec jako okręt (`modele.js: MASY_GRY`, 50 tys.) */
  gestosc: 1 / 30,
  /** [m/s] przy takim zbliżaniu duży statek rozpada się od jednego uderzenia; wolniejsze uderzenia się sumują */
  rozpad: 110,
  /** mały statek: obrażenia = wspolczynnik · promień³ · prędkość, najwyżej `sufit` (lód ma 2,6e-4, statek jest cięższy i niesie paliwo) */
  wspolczynnik: 1.2e-3, sufit: 3000,
  /** duży statek po rozpadzie: rana = tyle · masa · prędkość², najwyżej `sufitDuzy`, i ułamek jego pędu */
  rana: 5e-7, sufitDuzy: 3500, ped: 0.6,
  /** [m/s] wolniejsze zetknięcie nie robi szkody małemu statkowi ani zdarzenia */
  cicho: 12,
  /** pełnych trafień małymi statkami na okręt w kroku */
  trafien: 2,
  tarcie: 0.25,
  /** odłam okrętu mniejszy niż tyle węzłów nie zderza się ze statkami */
  odlam: 6,
  /** [s] najczęściej co tyle zdarzenie „styk” z jednym statkiem */
  coStyk: 0.25,
  /** platforma toru ze statkiem: promień i środek nad platformą [m]; szybsza niż `znika` m/s jest już pociskiem za Bramą i nie liczy styku */
  platforma: Object.freeze({ r: 105, nad: 70, znika: 1200, pusta: Object.freeze({ r: 45, nad: -35 }) }),
  /** co stoi w ringu na stałe (olbrzym na pochylni, platforma na szynie), zatrzymuje okręt tak jak ściana: do `bez` m/s w jednym kroku, szybciej ze stałą czasową [s] rosnącą do `tauV` m/s */
  stoi: Object.freeze({ bez: 25, tau: Object.freeze([0.05, 0.36]), tauV: 260 }),
  /** kto ma pierwszeństwo na liście tych, którym ruch ustępuje: okręt na samych szlakach kanału, potem w kanale i nad nim, potem reszta [m od osi, wysokość od, do] */
  przySzlakach: Object.freeze([Object.freeze([1300, -1600, -350]), Object.freeze([2800, -2100, 900])])
});

const PUSTE = Object.freeze([]), _q0 = new Float64Array(3), _q1 = new Float64Array(3), _d = new Float64Array(3), _seg = new Float64Array(7), _w = [0, 0, 0];
/** Kule statku: promień z szerokości i wysokości kadłuba, środek w połowie wysokości, masa z objętości. */
const KULE = STATKI_RUCHU.map((t) => {
  const h = (t.z1 - t.z0) / 2, r = Math.sqrt(t.szer * h), L = Math.max(0, t.pol - r);
  return Object.freeze({ r, L, ile: Math.max(1, Math.ceil(2 * L / (1.4 * r)) + 1), z: (t.z0 + t.z1) / 2, masa: RUCH_RINGU.gestosc * 4 / 3 * Math.PI * t.promien ** 3 });
});
/** Masa statku ruchu; olbrzym na pochylni i platforma toru (−1) stoją jak ściana. */
export const masaStatku = (typ) => (typ < 0 || typ === TYP_RUCHU.OLBRZYM ? Infinity : KULE[typ].masa);
const PLATFORMA = -1;

/** Czy kula (rama M) dotyka kadłuba na mapie wysokości okrętu. */
function kulaWKadlubie(mapa, x, y, z, r) {
  const { x0, y0, cell, W, H, top, bot } = mapa;
  for (let q = 0; q < 9; q++) {
    const kat = (q - 1) * Math.PI / 4, m = q ? 0.7 * r : 0, rz = q ? 0.7 * r : r, ix = Math.round((x + m * Math.cos(kat) - x0) / cell), iy = Math.round((y + m * Math.sin(kat) - y0) / cell);
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
    const p = iy * W + ix; if (z + rz >= bot[p] && z - rz <= top[p]) return true;      // pusta kolumna: bot = ∞, top = −∞
  }
  return false;
}

export class RuchRinguSceny {
  /** Orbita jest własną kopią, bo układ lewej strony odkłada na niej funkcje, a `dane` wracają na stronę z odpowiedzią na rozkaz. `dane` — z `daneRuchuRingu`: { orbita, srodek: { x, y } w układzie fizyki, wyjete: [adresy montażu], dworce: bool }. */
  constructor(dane) {
    const o = this.orbita = { ...dane.orbita }, montaz = montazOrbity21(o);
    for (const id of dane.wyjete ?? PUSTE) montaz.ustaw(id, false);
    this.srodek = dane.srodek;
    this.R = utworzRuchRingu21({ orbita: o, montaz, dworce: dane.dworce ? dworce21(o).map((d) => ({ cumy: cumy21(d) })) : null });
    this.U = utworzUstepowanie21(this.R);
    this.s = NaN;                                  // droga gracza po ringu, bez skoku o okrążenie
    this._okrety = [];                             // okręt przeszkody `k`
    this._kol = []; this._klucz = new Float64Array(64);      // okręty w zasięgu od najbliższego szlakom i ich odległości
    /** Zdarzenia ostatniego kroku: { nr, rodzaj: 'rozbicie' | 'styk', typ (−1 platforma toru), linia, klucz, x, y, z (styk), nx, ny, nz (ku okrętowi),
     * r, dl, kurs, vx, vy, vz, cx, cy, cz (statek), predkosc (zbliżania), okret (id) } — układ fizyki. */
    this.zdarzenia = PUSTE; this._nr = 0; this._styk0 = 0; this._stykK = 0;
    /** Lustro: poprawki z ostatniej migawki (tablica `ruchRingu21: zapisz`) albo null; `wersja` rośnie z każdą migawką. */
    this.poprawki = null; this.wersja = 0;
    this._c = { impulse: 0, approach: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
    this._T = { cx: 0, cy: 0, cz: 0, rMax: 0, radius: () => this._T.rMax, friction: RUCH_RINGU.tarcie, restAngDamp: 0, armorMul: 1,
      onContact: (b, q) => { const c = this._c; c.impulse = q.impulse; c.approach = q.approach; c.x = q.x; c.y = q.y; c.z = q.z; c.nx = q.nx; c.ny = q.ny; c.nz = q.nz; } };
    // statek, który właśnie się zderza: środek kul w świecie, kierunek osi, prędkość
    this._p = { r: RUCH_RINGU.platforma.r, L: 0, ile: 1, z: 0, masa: Infinity }; this._wy = { z: 0, kat: 0 };      // platforma toru, której dotyczy styk
    this._s = { i: 0, x: 0, y: 0, z: 0, dx: 1, dy: 0, vx: 0, vy: 0, vz: 0, kurs: 0 };
    this.licz = { styki: 0, trafienia: 0, tarcza: 0, rozbite: 0 };
  }

  poczatekKroku() { if (this.zdarzenia.length) this.zdarzenia = PUSTE; }
  /** Reset sceny: ruch znów jedzie według wzoru. Numeracja zdarzeń biegnie dalej. */
  wyczysc() { this.U.wyczysc(); this.s = NaN; this.zdarzenia = PUSTE; this.poprawki = null; this.wersja++; }

  // ------------------------------------------------------------------------------------------------- migawka

  /** null — ruch jedzie według wzoru i nic się nie stało. */
  migawka() { const p = this.R.zapisz(); return p === null && !this.zdarzenia.length ? null : { p, zd: this.zdarzenia.length ? this.zdarzenia : null }; }
  /** Lustro: poprawki i zdarzenia pakietu; numerowane, więc powtórka w wyniku rozkazu przepada. */
  zastosuj(m) {
    this.poprawki = m?.p ?? null; this.wersja++; this.zdarzenia = PUSTE;
    const nowe = m?.zd ? m.zd.filter((z) => z.nr > this._nr) : PUSTE;
    if (nowe.length) { this._nr = nowe[nowe.length - 1].nr; this.zdarzenia = nowe; }
  }

  _zdarzenie(rodzaj, x, y, z, nx, ny, nz, predkosc, okret) {
    const R = this.R, S = this._s, i = S.i, p = i === PLATFORMA, t = p ? null : STATKI_RUCHU[R.TYP[i]];
    if (this.zdarzenia === PUSTE) this.zdarzenia = [];
    this.zdarzenia.push({ nr: ++this._nr, rodzaj, typ: p ? -1 : R.TYP[i], linia: p ? -1 : R.LINIA[i], klucz: p ? -1 : R.KLUCZ[i], x, y, z, nx, ny, nz, r: p ? this._p.r : t.promien, dl: 2 * (p ? this._p.L + this._p.r : t.pol), kurs: S.kurs, vx: S.vx, vy: S.vy, vz: S.vz, cx: S.x, cy: S.y, cz: S.z, predkosc, okret });
  }

  // ------------------------------------------------------------------------------------------------- krok

  /** Okręt jako przeszkoda `k`: pudło obrysu w osiach ringu. Zwraca liczbę przeszkód. */
  _przeszkoda(ok, k) {
    const b = ok.model.bodies[0]; if (b.dead || k >= MAKS_PRZESZKOD) return k;
    const v = b.vel; if (v.x * v.x + v.y * v.y + v.z * v.z > RUCH_RINGU.zaSzybki ** 2) return k;
    const o = this.orbita, S = this.srodek, ob = ok.d.obrys, M = ok.model.ramaM, R = M.R, lx = (ob.x0 + ob.x1) / 2 + M.sh[0], ly = (ob.y0 + ob.y1) / 2 + M.sh[1], lz = (ob.z0 + ob.z1) / 2 + M.sh[2], hx = (ob.x1 - ob.x0) / 2, hy = (ob.y1 - ob.y0) / 2, hz = (ob.z1 - ob.z0) / 2;
    const x = M.pos[0] + R[0] * lx + R[1] * ly + R[2] * lz - S.x, y = M.pos[1] + R[3] * lx + R[4] * ly + R[5] * lz - S.y, z = M.pos[2] + R[6] * lx + R[7] * ly + R[8] * lz, a = Math.atan2(y, x), c = Math.cos(a), s = Math.sin(a);
    const l = Math.sqrt(R[0] * R[0] + R[3] * R[3]), kx = l > 1e-3 ? R[0] / l : 1, ky = l > 1e-3 ? R[3] / l : 0;      // dziób w płaszczyźnie ringu
    let luk = (o.kat - a) * o.r; luk += o.obwod * Math.round((this.s - luk) / o.obwod);
    this.U.przeszkoda(k, luk, Math.sqrt(x * x + y * y) - o.r, z, Math.atan2(kx * c + ky * s, kx * s - ky * c),
      Math.abs(kx * R[0] + ky * R[3]) * hx + Math.abs(kx * R[1] + ky * R[4]) * hy + Math.abs(kx * R[2] + ky * R[5]) * hz,
      Math.abs(kx * R[3] - ky * R[0]) * hx + Math.abs(kx * R[4] - ky * R[1]) * hy + Math.abs(kx * R[5] - ky * R[2]) * hz,
      Math.abs(R[6]) * hx + Math.abs(R[7]) * hy + Math.abs(R[8]) * hz, v.x * s - v.y * c, v.x * c + v.y * s, v.z);
    this._okrety[k] = ok;
    return k + 1;
  }

  /** Raz na krok, po stykach okrętów, przed ich ramami. `duch` — okręt w skoku, na platformie toru albo w doku: ruch go omija, ale nic w niego nie uderza. */
  krok(sc, duch) {
    const g = sc.gracz; if (!g) return;
    const o = this.orbita, S = this.srodek, p = g.model.bodies[0].pos, x = p.x - S.x, y = p.y - S.y, bok = Math.sqrt(x * x + y * y) - o.r, U = this.U, W = this.R.WE;
    if (!(Math.abs(bok) < RUCH_RINGU.odKanalu && Math.abs(p.z) < RUCH_RINGU.nadKanalem)) { if (this.R.zapisy.licz.zapisow) U.wyczysc(); this.R.stan.n = 0; return; }
    let s = (o.kat - Math.atan2(y, x)) * o.r; if (this.s === this.s) s += o.obwod * Math.round((this.s - s) / o.obwod); this.s = s;
    // gracz jest pierwszy, dalej okręty przy szlakach, potem reszta, w każdej grupie od najbliższego: pierwszym kilku statki ustępują, ale zderzają się z każdym
    const L = sc.okrety, kol = this._kol, KL = this._klucz, Q = RUCH_RINGU.przySzlakach; let ile = 0;
    for (let j = 0; j < L.length; j++) {
      const ok = L[j], q = ok.model.bodies[0].pos, d2 = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2; if (ok === g || !(d2 < RUCH_RINGU.okrety ** 2)) continue;
      const qx = q.x - S.x, qy = q.y - S.y, b = Math.abs(Math.sqrt(qx * qx + qy * qy) - o.r), u = d2 + (b < Q[0][0] && q.z > Q[0][1] && q.z < Q[0][2] ? 0 : b < Q[1][0] && q.z > Q[1][1] && q.z < Q[1][2] ? 1e12 : 2e12); let m = ile;
      if (ile === KL.length) { if (u >= KL[ile - 1]) continue; m = ile - 1; } else ile++;
      while (m > 0 && KL[m - 1] > u) { KL[m] = KL[m - 1]; kol[m] = kol[m - 1]; m--; } KL[m] = u; kol[m] = ok;
    }
    let k = this._przeszkoda(g, 0); for (let j = 0; j < ile; j++) k = this._przeszkoda(kol[j], k);
    U.stan.ile = Math.min(k, USTEPUJE); U.stan.wszystkie = k; this._okrety.length = k; W[0] = sc.czas + DT; W[1] = s; W[2] = bok; W[3] = p.z;
    const n = U.krok(DT), tor = sc.tor?.st?.kol.czynna ? sc.tor.st : null;
    // okręt, który wychodzi z bryły ringu (`ring/stan.js`), nie zderza się z niczym
    for (let j = 0; j < k; j++) { const ok = this._okrety[j]; if (ok === duch || (sc.ring && ok.ring?.wychodzi)) continue; if (n) this._zderzenia(sc, ok, j, n); if (tor) this._platformy(sc, ok, j, tor); }
  }

  /** Statek `i` jako bieżący: środek kul, kierunek osi i prędkość w układzie fizyki. */
  _wez(i) {
    const R = this.R, o = this.orbita, S = this._s, a = o.kat - R.S[i] / o.r, d = o.r + R.BOK[i], szlak = a - Math.PI / 2 + R.KAT[i], c = Math.cos(szlak), s = Math.sin(szlak), v = R.V[i], w = R.VB[i];
    S.i = i; S.x = this.srodek.x + d * Math.cos(a); S.y = this.srodek.y + d * Math.sin(a); S.z = R.Z[i] + KULE[R.TYP[i]].z; S.kurs = a - Math.PI / 2 + R.KURS[i]; S.dx = Math.cos(S.kurs); S.dy = Math.sin(S.kurs);
    S.vx = v * c - w * s; S.vy = v * s + w * c; S.vz = R.VZ[i];
    return S;
  }

  _zderzenia(sc, ok, k, n) {
    const R = this.R, P = this.U.P, q = k * POLA_PRZESZKODY, c = P[q + 3], s = P[q + 4], hx = P[q + 5], hy = P[q + 6], hz = P[q + 7], ciala = ok.model.bodies; let pelnych = 0;
    for (let i = 0; i < n; i++) {
      const t = STATKI_RUCHU[R.TYP[i]], dz = R.Z[i] - P[q + 2]; if (Math.abs(dz) > hz + 260) continue;
      const dx = R.S[i] - P[q], dy = R.BOK[i] - P[q + 1], r = t.pol + 40; if (Math.abs(dx * c + dy * s) > hx + r || Math.abs(dy * c - dx * s) > hy + r) continue;
      const rk = R.REK[i]; if (rk >= 0 && R.zapisy.STAN[rk] !== 1) continue;      // rozbity przed chwilą o drugi okręt
      this._wez(i);
      if (!ciala[0].dead) { if (t.maly) pelnych += this._maly(sc, ok, i, pelnych >= RUCH_RINGU.trafien); else this._duzy(sc, ok, ciala[0], i, KULE[R.TYP[i]], true); }
    }
    // oderwane części okrętu: tylko duże statki, kula ciała zamiast obrysu
    for (let j = 1; j < ciala.length; j++) {
      const b = ciala[j]; if (b.dead || b.activeNodes < RUCH_RINGU.odlam) continue;
      for (let i = 0; i < n; i++) { const t = STATKI_RUCHU[R.TYP[i]]; if (t.maly) continue; const rk = R.REK[i]; if (rk >= 0 && R.zapisy.STAN[rk] !== 1) continue; const A = this._wez(i), r = t.pol + b.radius + 30; if ((A.x - b.pos.x) ** 2 + (A.y - b.pos.y) ** 2 + (A.z - b.pos.z) ** 2 < r * r) this._duzy(sc, ok, b, i, KULE[R.TYP[i]], false); }
    }
  }

  /** Platformy kolejki przy stacji toru `st` (`naped/stacjeToru.js`): statek na siodle jako walec, prędkość i miejsce z rdzenia toru, w drodze jazdy z tej stacji. */
  _platformy(sc, ok, k, st) {
    const P = this.U.P, q = k * POLA_PRZESZKODY, o = this.orbita, S = this._s, H = RUCH_RINGU.platforma, b = ok.model.bodies[0], kol = st.kol, zw = st.zwrot; if (b.dead) return;
    for (let i = 0; i < kol.lista.length; i++) {
      const e = kol.lista[i]; if (e.gracza || Math.abs(e.v) > H.znika) continue;
      const luk = st.naRing(e.s); let ds = luk - P[q]; ds -= o.obwod * Math.round(ds / o.obwod); const zas = P[q + 5] + P[q + 6]; if (Math.abs(ds) > zas + e.pol + 60 || Math.abs(e.y - P[q + 1]) > zas + 200) continue;
      const B = e.rodzaj ? H : H.pusta, w = kol.poza(e, this._wy), z = w.z + B.nad; if (Math.abs(z - P[q + 2]) > P[q + 7] + B.r + 60) continue;
      const a = o.kat - luk / o.r, d = o.r + e.y, c = Math.cos(a), s = Math.sin(a); S.i = PLATFORMA; S.x = this.srodek.x + d * c; S.y = this.srodek.y + d * s; S.z = z; S.kurs = a - zw * Math.PI / 2; S.dx = zw * s; S.dy = -zw * c;
      S.vx = zw * e.v * s + e.vy * c; S.vy = -zw * e.v * c + e.vy * s; S.vz = e.v * Math.tan(w.kat);
      const p = this._p; p.r = B.r; p.L = Math.max(0, e.pol - p.r); p.ile = Math.max(1, Math.ceil(2 * p.L / (1.4 * p.r)) + 1);
      this._duzy(sc, ok, b, PLATFORMA, p, true);
    }
  }

  // ------------------------------------------------------------------------------------------------- duży statek

  /** Kule `K` wzdłuż osi bieżącego statku (`_s`) w styku z węzłami ciała `b`. */
  _duzy(sc, ok, b, i, K, glowne) {
    const R = this.R, A = this._s, T = this._T, C = this._c, D = ok.model.D, stoi = i === PLATFORMA || R.TYP[i] === TYP_RUCHU.OLBRZYM, m = K.masa;
    let u0 = -K.L, u1 = K.L; const zas = K.r + 20;
    if (glowne) {
      // odcinek osi, który mieści się w pudle okrętu (rama M) powiększonym o kulę
      const M = ok.model.ramaM.R, ob = ok.d.obrys; _q1[0] = A.x; _q1[1] = A.y; _q1[2] = A.z; ok.model.doRamyT(_q1, 0, _q1);
      _d[0] = M[0] * A.dx + M[3] * A.dy; _d[1] = M[1] * A.dx + M[4] * A.dy; _d[2] = M[2] * A.dx + M[5] * A.dy;
      for (let q = 0; q < 3; q++) {
        const lo = (q === 0 ? ob.x0 : q === 1 ? ob.y0 : ob.z0) - zas, hi = (q === 0 ? ob.x1 : q === 1 ? ob.y1 : ob.z1) + zas, x = _q1[q], d = _d[q];
        if (Math.abs(d) < 1e-6) { if (x < lo || x > hi) return; continue; }
        const a = (lo - x) / d, c = (hi - x) / d; u0 = Math.max(u0, Math.min(a, c)); u1 = Math.min(u1, Math.max(a, c)); if (u0 > u1) return;
      }
    }
    const krok = K.ile > 1 ? 2 * K.L / (K.ile - 1) : 1, j0 = Math.max(0, Math.floor((u0 + K.L) / krok)), j1 = Math.min(K.ile - 1, Math.ceil((u1 + K.L) / krok));
    for (let j = j0; j <= j1; j++) {
      const u = -K.L + j * krok, x = A.x + A.dx * u, y = A.y + A.dy * u;
      if (glowne) { if (!kulaWKadlubie(ok.d.mapa, _q1[0] + _d[0] * u, _q1[1] + _d[1] * u, _q1[2] + _d[2] * u, zas)) continue; }
      else if ((x - b.pos.x) ** 2 + (y - b.pos.y) ** 2 + (A.z - b.pos.z) ** 2 > (K.r + b.radius + 20) ** 2) continue;
      T.cx = x; T.cy = y; T.cz = A.z; T.rMax = K.r; C.impulse = 0; C.approach = 0;
      // styk liczy się w układzie statku: silnik zna tylko nieruchomy teren
      const v = b.vel, w = b.angVel; v.x -= A.vx; v.y -= A.vy; v.z -= A.vz;
      const v0x = v.x, v0y = v.y, v0z = v.z, w0x = w.x, w0y = w.y, w0z = w.z, jest = D._collideTerrain(b, T, DT, true);
      let imp = C.impulse; const zbl = C.approach;
      if (jest && !stoi && imp > 0) {
        // teren jest nieskończenie ciężki, a statek nie: okręt dostaje najwyżej tyle pędu, ile wynika z masy ich obu
        const najw = 1.1 * m * b.mass / (m + b.mass) * zbl;
        if (imp > najw) { const f = najw / imp; v.x = v0x + (v.x - v0x) * f; v.y = v0y + (v.y - v0y) * f; v.z = v0z + (v.z - v0z) * f; w.x = w0x + (w.x - w0x) * f; w.y = w0y + (w.y - w0y) * f; w.z = w0z + (w.z - w0z) * f; imp = najw; }
      }
      v.x += A.vx; v.y += A.vy; v.z += A.vz;
      if (!jest) continue;
      this.licz.styki++; ok.ostatniStyk = sc.czas;
      if (stoi) { this._zatrzymaj(b, zbl); this._ostrzez(sc, ok, i); continue; }
      if (!(imp > 0)) continue;
      const Z = R.zapisy, l = R.LINIA[i], jedzie = l < LINIA_RUCHU.ODPRAWA; let r = R.REK[i];
      if (jedzie) {
        const e = imp / m, c = Math.cos(this.orbita.kat - R.S[i] / this.orbita.r - Math.PI / 2 + R.KAT[i]), s = Math.sin(this.orbita.kat - R.S[i] / this.orbita.r - Math.PI / 2 + R.KAT[i]);
        this.U.pchnij(i, -e * (C.nx * c + C.ny * s), -e * (C.ny * c - C.nx * s), -e * C.nz); r = R.REK[i];
      } else if (r < 0) { Z.KL[0] = R.KLUCZ[i]; r = Z.zapis(); R.REK[i] = r; }
      const rany = (r >= 0 ? Z.RANY[r] : 0) + imp * zbl / (m * RUCH_RINGU.rozpad * RUCH_RINGU.rozpad); if (r >= 0) Z.RANY[r] = rany;
      if (rany >= 1) { this._rozbijDuzy(sc, ok, b, i, imp, glowne); return; }
      this._ostrzez(sc, ok, i);
    }
  }
  /** To, co stoi w ringu, się nie cofa: zbliżanie gaśnie jak przy ścianie (`ring/kontakt.js`), choćby szkielet okrętu zdążył ustąpić. Styk opisuje `_c`. */
  _zatrzymaj(b, zbl) {
    const C = this._c, A = this._s, Q = RUCH_RINGU.stoi, v = b.vel; if (!(zbl > 0)) return;
    const t = Math.min(1, Math.max(0, zbl - Q.bez) / (Q.tauV - Q.bez)), zostaje = zbl > Q.bez ? zbl * Math.exp(-DT / (Q.tau[0] + (Q.tau[1] - Q.tau[0]) * t)) : 0, vn = -((v.x - A.vx) * C.nx + (v.y - A.vy) * C.ny + (v.z - A.vz) * C.nz);
    if (vn > zostaje) { const d = vn - zostaje; v.x += C.nx * d; v.y += C.ny * d; v.z += C.nz * d; }
  }
  /** Zdarzenie „styk” (iskry, dźwięk): nie częściej niż co `coStyk` na statek i tylko szybsze otarcia. */
  _ostrzez(sc, ok, i) {
    const C = this._c, k = i === PLATFORMA ? -1 : this.R.KLUCZ[i]; if (C.approach < RUCH_RINGU.cicho || (this._stykK === k && sc.czas - this._styk0 < RUCH_RINGU.coStyk && sc.czas >= this._styk0)) return;
    this._stykK = k; this._styk0 = sc.czas; this._zdarzenie('styk', C.x, C.y, C.z, C.nx, C.ny, C.nz, C.approach, ok.id);
  }
  /** Duży statek się rozpada: okręt dostaje resztę jego pędu i ranę od wybuchu w miejscu styku. */
  _rozbijDuzy(sc, ok, b, i, imp, glowne) {
    const C = this._c, t = STATKI_RUCHU[this.R.TYP[i]], m = KULE[this.R.TYP[i]].masa, reszta = RUCH_RINGU.ped * m * C.approach - imp;
    if (reszta > 0) ok.model.D._applyImpulse(b, C.x - b.pos.x, C.y - b.pos.y, C.z - b.pos.z, C.nx * reszta, C.ny * reszta, C.nz * reszta, 1 / Math.max(1, b.mass));
    if (glowne) this._rana(sc, ok, C.x, C.y, C.z, -C.nx, -C.ny, -C.nz, Math.min(RUCH_RINGU.sufitDuzy, RUCH_RINGU.rana * m * C.approach * C.approach), 0.7 * t.promien, t.promien);
    this._rozbij(i); this._zdarzenie('rozbicie', C.x, C.y, C.z, C.nx, C.ny, C.nz, C.approach, ok.id);
  }
  _rozbij(i) { this.U.wybij(i); this.licz.rozbite++; }

  /** Trafienie w poszycie przy punkcie świata (x, y, z) w kierunku (dx, dy, dz). */
  _rana(sc, ok, x, y, z, dx, dy, dz, obrazenia, promien, wybuch) {
    if (obrazenia < 1) return null;
    const W = sc.walka.wiezeOkretu(ok), M = ok.model.ramaM.R; if (!W.siatka) W.siatka = new SiatkaTrafien(ok);
    _q0[0] = x; _q0[1] = y; _q0[2] = z; ok.model.doRamyT(_q0, 0, _q0);
    const ux = M[0] * dx + M[3] * dy + M[6] * dz, uy = M[1] * dx + M[4] * dy + M[7] * dz, uz = M[2] * dx + M[5] * dy + M[8] * dz, L = 90;
    const traf = promienOdcinka(ok, W.siatka, sc.walka.krokId, _q0[0] - ux * L, _q0[1] - uy * L, _q0[2] - uz * L, ux, uy, uz, 2.5 * L); if (!traf) return null;
    this.licz.trafienia++;
    return sc._trafienie(ok, traf, { obrazenia, promien: Math.max(9, promien), wybuch, promienPrzebicia: 0.6 * promien, glebokoscPrzebicia: 2 * promien }, traf.rd, 0, 0);
  }

  // ------------------------------------------------------------------------------------------------- mały statek

  /** Trzy kule wzdłuż kadłuba na odcinku ruchu względnego w tym kroku → 1, gdy statek zranił okręt. */
  _maly(sc, ok, i, bezRan) {
    const A = this._s, t = STATKI_RUCHU[this.R.TYP[i]], r = t.szer, W = sc.walka.wiezeOkretu(ok), T = ok.tarcza, D = ok.model.ramaM.R, m = ok.model;
    for (let j = 0; j < 3; j++) {
      const u = (1 - j) * (t.pol - r), x = A.x + A.dx * u, y = A.y + A.dy * u;
      _q1[0] = x; _q1[1] = y; _q1[2] = A.z; m.doRamyT(_q1, 0, _q1);
      if (W.poprz.ok) W.doPoprzedniejRamy(x - A.vx * DT, y - A.vy * DT, A.z - A.vz * DT, _q0); else _q0.set(_q1);
      let dx = _q1[0] - _q0[0], dy = _q1[1] - _q0[1], dz = _q1[2] - _q0[2]; const L = Math.sqrt(dx * dx + dy * dy + dz * dz), v = L / DT, obr = v < RUCH_RINGU.cicho ? 0 : Math.min(RUCH_RINGU.sufit, RUCH_RINGU.wspolczynnik * t.promien ** 3 * v);
      if (L > 1e-6) { dx /= L; dy /= L; dz /= L; } else { dx = 1; dy = dz = 0; }
      const nx = -(D[0] * dx + D[1] * dy + D[2] * dz), ny = -(D[3] * dx + D[4] * dy + D[5] * dz), nz = -(D[6] * dx + D[7] * dy + D[8] * dz);
      if (T && T.blokuje()) {
        _seg[0] = _q0[0]; _seg[1] = _q0[1]; _seg[2] = _q0[2]; _seg[3] = _q1[0] + dx * r; _seg[4] = _q1[1] + dy * r; _seg[5] = _q1[2] + dz * r;
        if (wejscieOdcinkaT(T.K, _seg)) {
          const f = _seg[6], px = _q0[0] + (_seg[3] - _q0[0]) * f, py = _q0[1] + (_seg[4] - _q0[1]) * f, pz = _q0[2] + (_seg[5] - _q0[2]) * f;
          if (!T.dziuraW(px, py, pz)) {
            const p = m.zRamy(px, py, pz, _w), wx = p[0], wy = p[1], wz = p[2]; if (obr > 0) sc.walka.trafTarcze(ok, px, py, pz, obr, KLASA_TARCZY.main, 0, -1, wx, wy, wz, -1);
            this.licz.tarcza++; this._rozbij(i); this._zdarzenie('rozbicie', wx, wy, wz, nx, ny, nz, v, ok.id); return 0;
          }
        }
      }
      const n = Math.max(1, Math.ceil(L / r)); let jest = false;
      for (let q = 1; q <= n && !jest; q++) { const f = (1 - q / n) * L; jest = kulaWKadlubie(ok.d.mapa, _q1[0] - dx * f, _q1[1] - dy * f, _q1[2] - dz * f, r); }
      if (!jest) continue;
      ok.ostatniStyk = sc.czas;
      const w = obr > 0 && !bezRan ? this._rana(sc, ok, x, y, A.z, -nx, -ny, -nz, obr, r, t.promien) : null;
      this._rozbij(i); if (w) this._zdarzenie('rozbicie', w.swiat[0], w.swiat[1], w.swiat[2], w.nSw[0], w.nSw[1], w.nSw[2], v, ok.id); else this._zdarzenie('rozbicie', x, y, A.z, nx, ny, nz, v, ok.id);
      return w ? 1 : 0;
    }
    return 0;
  }
}

/**
 * Strona → rdzeń: dane rozkazu `ruchRingu`, same liczby (przechodzą przez `postMessage`). `droga` — `uklad.droga` ringu (`orbita`, `montaz`),
 * `srodek` — środek ringu w scenie, `u` — początek układu fizyki, `dworce` — czy dworce stoją. Wołać, gdy dworce wyjęły już swoje
 * przęsła z montażu.
 */
export function daneRuchuRingu({ orbita: o, montaz }, srodek, u, dworce = false) {
  return { orbita: liczbyOrbity21(o), srodek: { x: srodek.x - u.X, y: srodek.y - u.Y }, wyjete: montaz.brakujace().filter((id) => id < o.liczba * 16), dworce: !!dworce };
}

/** Rozkaz `ruchRingu` i lustro: dane → ruch w scenie; null — bez ruchu. */
export function ustawRuchRingu(sc, dane) { return (sc.ruchRingu = dane ? new RuchRinguSceny(dane) : null) !== null; }
