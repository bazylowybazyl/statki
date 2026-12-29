// DOK OKRĘTU — RUCH SPRZĘTU (moduł czysty: bez three i DOM). Z migawki doku (`dokStan`) i danych okrętu liczy macierze wszystkich części obu doków R01:
// wózków na szynach, wysięgników, uchwytów, ramion spawalniczych i paliwowych, dronów i barki. Rdzeń mówi, CO się dzieje, tu powstaje JAK to wygląda;
// nic stąd nie wraca do gry.
//
// Osie portu R01 (grupa obrazu stoi w środku portu, obrócona o jego kurs): x — wzdłuż kanału (oś doku D01 = +3110), y — `d` doku, w kosmos, z — w górę.
// Rama okrętu w doku jest stała: początek modelu na (os, postój), dziób ku planecie (`strona` 1) albo w kosmos (−1).
import { DOK_R01, GNIAZDO_W, WNEKI, obsluga } from '../../okrety-szkielet/dok/stanowiska.js';
import { BARKA, WYMIANA, drogaBroni, miejsceLoza, nosnik, promienLoza, wygladBroni } from '../../okrety-szkielet/dok/uzbrojenie.js';
import { RODZAJ_ZD, ZD_DOKU, naZewnatrz } from '../../okrety-szkielet/dok/naprawa.js';
import { dojedz } from '../../okrety-szkielet/naped/kolejkaToru.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { ZESPOLY } from './zespoly.js';

export const SPRZET = Object.freeze({
  K: .55, dluga: .86, robocza: .7, // skala wózków; wysięgniki wzdłuż (dłuższe, żeby sięgnąć jachtu na środku doku); szczęki i ramiona
  sciana: 1156,                    // [m] oś szyny od osi doku
  dolna: -36, gorna: 118,          // [m] szyna uchwytów i paliwa (szczelina między galeriami), szyna ramion (na żebrach nad nią)
  szyna: 3950, odcinek: 585,       // [m] początek szyny wzdłuż doku, długość odcinka w Blenderze
  R1: 250, R2: 230, koncowka: 126, // [m] człony ramienia i nadgarstek z palnikiem, przed skalą
  wezel: [62, 62],                 // [m] bark: przegub nad końcem wysięgnika
  odstep: 370,                     // [m] najmniejsza odległość wózków, przed skalą
  tempo: 330,                      // [m/s] najszybszy czubek ramienia
  przegub: [1.3, 1.2, 1.7],        // [rad/s] bark w poziomie, bark w pionie, łokieć
  drony: 60,
  cisza: 14                        // [s] po odlocie: tyle maszyny składają się na swoje miejsca
});
const S = SPRZET, PARK_U = [-520, 0, 520], PARK_R = [-560, 0, 560];
/**
 * Układ sprzętu: `osie` stanowisk [m], `postoj` okrętu, `szyna` [od, do], `wneki` z podajnikami, `skala` — ile metrów gry ma metr układu. Dok R01 ma skalę 1. Mniejsze stanowisko ma te same
 * maszyny pomniejszone razem z całym układem (grupa obrazu niesie skalę), a okręt przelicza się na jego miarę: w gnieździe stoczni 160-metrowa fregata zajmuje tyle, co w R01 Atlas.
 */
export const UKLAD_R01 = Object.freeze({ osie: Object.freeze([DOK_R01.os, -DOK_R01.os]), postoj: DOK_R01.postoj, szyna: Object.freeze([S.szyna, S.szyna + 13 * S.odcinek * S.K]), wneki: WNEKI, skala: 1 });
const F_GNIAZDA = (GNIAZDO_W.polowa + 22) / S.sciana, POSTOJ_G = 6000, wUkladzie = (d) => POSTOJ_G + (d - GNIAZDO_W.postoj) / F_GNIAZDA;
/** Gniazdo stoczni wojskowej w tym samym układzie: szyny w ścianach stoją 150 m od osi, podajniki tam, gdzie zna je rdzeń. */
export const UKLAD_GNIAZDA = Object.freeze({ osie: Object.freeze([0]), postoj: POSTOJ_G, szyna: Object.freeze([wUkladzie(34), wUkladzie(GNIAZDO_W.wlot - 14)]), skala: F_GNIAZDA,
  wneki: Object.freeze({ od: wUkladzie(GNIAZDO_W.wneki.od), krok: GNIAZDO_W.wneki.krok / F_GNIAZDA, bok: 0, z: GNIAZDO_W.wneki.z / F_GNIAZDA, u: GNIAZDO_W.wneki.u / F_GNIAZDA, ile: GNIAZDO_W.wneki.ile }) });
const glad = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u)), ogr = (x, a, b) => (x < a ? a : x > b ? b : x);
const hak = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Sprężyna krytycznie tłumiona (dokładna, więc stabilna przy każdej klatce): q[i] — położenie, q[i + 1] — prędkość. */
function goni(q, i, cel, w, dt) { const x = q[i] - cel, e = Math.exp(-w * dt), t = (q[i + 1] + w * x) * dt; q[i] = cel + (x + t) * e; q[i + 1] = (q[i + 1] - w * t) * e; }

/**
 * Brzeg burty przy `x` (rama okrętu) z mapy wysokości kadłuba: { x, y, lo, hi } w pasie `gl` m od krawędzi i ± `pol` m wzdłuż. `zakres` — o tyle można
 * przesunąć miejsce, żeby szczęki objęły lity brzeg, a nie szczelinę.
 */
export function brzegBurty(M, x, strona, { gl = 84, pol = 36, zakres = 90 } = {}) {
  const gn = Math.round(gl / M.cell), pn = Math.round(pol / M.cell), i0 = Math.round((x - M.x0) / M.cell); let naj = null;
  for (let di = -Math.round(zakres / M.cell); di <= zakres / M.cell; di += 3) {
    const i = i0 + di; if (i < pn || i >= M.W - pn) continue;
    let kraj = -1;
    for (let k = i - pn; k <= i + pn; k++) for (let q = 0; q < M.H / 2; q++) { const j = strona > 0 ? M.H - 1 - q : q; if (M.top[j * M.W + k] > M.bot[j * M.W + k]) { if (kraj < 0 || q < kraj) kraj = q; break; } }
    if (kraj < 0) continue;
    let lo = Infinity, hi = -Infinity, pelne = 0, ile = 0;
    for (let k = i - pn; k <= i + pn; k++) for (let g = 0; g <= gn; g++) { const q = kraj + g, j = strona > 0 ? M.H - 1 - q : q, c = j * M.W + k; ile++; if (j < 0 || j >= M.H || !(M.top[c] > M.bot[c])) continue; pelne++; lo = Math.min(lo, M.bot[c]); hi = Math.max(hi, M.top[c]); }
    const ocena = (1 - pelne / ile) * 220 + (hi - lo) + Math.abs(di * M.cell) * .25;
    if (!naj || ocena < naj.ocena) { const j = strona > 0 ? M.H - 1 - kraj : kraj; naj = { x: M.x0 + (i + .5) * M.cell, y: M.y0 + (j + (strona > 0 ? 1 : 0)) * M.cell, lo, hi, ocena, pelne: pelne / ile }; }
  }
  return naj;
}

const _X = [0, 0, 0], _Y = [0, 0, 0], _Z = [0, 0, 1], _A = [0, 0, 0], _B = [0, 0, 0], _C = [0, 0, 0], _p = [0, 0, 0], _q = [0, 0, 0], _w = [0, 0, 0], _m = [0, 0], GORA = [0, 0, 1];
const krzyz = (a, b, w) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; w[0] = x; w[1] = y; w[2] = z; return w; };
const norm = (a) => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; };

export class RuchDoku {
  /** `kosci` — Float32Array na macierze (12 liczb na kość), `dane` — Map(zespół → Float32Array iDok, 4 liczby na egzemplarz). */
  constructor(kosci, uklad = UKLAD_R01) {
    /** Układ stanowisk, osie i mnożnik: metry okrętu → metry układu. */
    this.uklad = uklad; this.osie = uklad.osie; this.m = 1 / uklad.skala; this.wzdluz = uklad.postoj; this.a = kosci; this.lo = Infinity; this.hi = -1;
    this.od = {}; this.dane = {}; this.n = {}; let k = 0;
    for (const [n, z] of Object.entries(ZESPOLY)) { this.od[n] = k; this.dane[n] = new Float32Array(z.ile * 4); for (let i = 0; i < z.ile; i++) this.dane[n][i * 4] = k + i * z.czesci.length; k += z.ile * z.czesci.length; this.n[n] = 0; }
    this.uchwyty = []; this.ramiona = []; this.paliwa = []; this.drony = Array.from({ length: S.drony }, (_, i) => ({ i, stan: 0, klucz: '', k: 0, p: new Float64Array(6), kurs: hak(i) * 6.28, r: 0, dom: null }));
    for (let D = 0; D < this.osie.length; D++) for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) { this.uchwyty.push({ D, s, i, q: Float64Array.of(this.wzdluz + PARK_U[i], 0), dl: this.krotki, Kh: S.robocza }); this.ramiona.push(this._ramie(D, s, i, this.wzdluz + PARK_R[i], S.gorna)); }
      this.paliwa.push(this._ramie(D, s, 0, this.wzdluz - 260, S.dolna));
    }
    /** Swobodne wieże tej klatki (osie portu): { rodzina, skala, p, R, yaw }; suwnica: { D, d, b, hak } albo null; łuki: [{ p, n, moc }]. */
    this.wieze = []; this.suwnica = null; this.luki = []; this.weze = []; this.przewody = this.paliwa.map(() => ({ a: [0, 0, 0], b: [0, 0, 0], c: [0, 0, 0], d: [0, 0, 0], r: 0, plynie: 0 }));
    this.sw = { D: 0, q: new Float64Array(6), od: [0, 0, 0], trzyma: false, w: 0, zw: new Float64Array(4), wid: 0 };
    this.liny = [0, 1, 2, 3].map(() => ({ a: [0, 0, 0], b: [0, 0, 0], c: [0, 0, 0], d: [0, 0, 0], r: 0, plynie: 0, lina: 1 }));
    this.okret = null; this.brzegi = null; this.czas = 0; this.cisza = 0; this.stoi = false;
    this._stale();
  }
  _ramie(D, s, i, d, z) { const r = { D, s, i, z, q: Float64Array.of(d, 0), dl: Float64Array.of(this.krotki, 0), T: new Float64Array(6), N: new Float64Array(6), Ka: S.robocza, luk: 0, nowe: true, kolej: [], job: null, cel: [0, 0, 0, 0, 1], przeguby: [null, null, null], goniony: [0, 0, 0], dysza: [0, 0, 0] }; return r; }
  get krotki() { return 45 * S.K; }

  // ------------------------------------------------------------------------------------------- macierze
  _kosc(n, p, X, Y, Z, sx, sy, sz) {
    const a = this.a, o = n * 12;
    for (let i = 0; i < 3; i++) { a[o + i * 4] = X[i] * sx; a[o + i * 4 + 1] = Y[i] * sy; a[o + i * 4 + 2] = Z[i] * sz; a[o + i * 4 + 3] = p[i]; }
    if (n < this.lo) this.lo = n; if (n > this.hi) this.hi = n;
  }
  _zero(n) { this.a.fill(0, n * 12, n * 12 + 12); if (n < this.lo) this.lo = n; if (n > this.hi) this.hi = n; }
  /** Osie sprzętu na ścianie `s` (1 — od strony +x): X ku okrętowi, Y wzdłuż ściany. */
  _sciana(s) { _X[0] = -s; _X[1] = _X[2] = 0; _Y[0] = 0; _Y[1] = -s; _Y[2] = 0; _Z[0] = _Z[1] = 0; _Z[2] = 1; }
  /** Wózek i cztery człony wysięgnika o wysuwie `dl` na człon; `wzn` — o tyle koniec ma być wyżej niż wózek (pochyla się cały). Zwraca odległość końca od osi szyny. */
  _wysiegnik(k, D, s, d, z, dl, wzn = 0) {
    this._sciana(s); _p[0] = this.osie[D] + s * S.sciana; _p[1] = d; _p[2] = z;
    this._kosc(k, _p, _X, _Y, _Z, S.K, S.K, S.K);
    // zawias w kołnierzu wózka
    const x0 = 100 * S.K, L = 120 * S.K + 4 * dl - x0, sa = ogr(wzn / L, -.3, .3), ca = Math.sqrt(1 - sa * sa); _A[0] = -s * ca; _A[1] = 0; _A[2] = sa; _C[0] = s * sa; _C[1] = 0; _C[2] = ca;
    let x = 120 * S.K;
    for (let i = 0; i < 4; i++) { const r = x - 300 * S.dluga + dl - x0; _q[0] = _p[0] - s * x0 + _A[0] * r; _q[1] = d; _q[2] = z + _A[2] * r; this._kosc(k + 1 + i, _q, _A, _Y, _C, S.dluga, S.K, S.K); x += dl; }
    return x0 + L * ca;
  }
  _stale() {
    let n = 0, k = 0;
    const [od, doo] = this.uklad.szyna, L0 = S.odcinek * S.K, ile = Math.ceil((doo - od) / L0 - 1e-6), L = (doo - od) / ile, W = this.uklad.wneki;
    for (let D = 0; D < this.osie.length; D++) for (const s of [-1, 1]) {
      this._sciana(s);
      for (const z of [S.dolna, S.gorna]) for (let i = 0; i < ile; i++) { _p[0] = this.osie[D] + s * S.sciana; _p[1] = od + (i + .5) * L; _p[2] = z; this.dane.szyna[n * 4 + 2] = .1; this._kosc(this.od.szyna + n++, _p, _X, _Y, _Z, S.K, S.K, S.K); }
      for (let i = 0; i < W.ile; i++) { _p[0] = this.osie[D] + s * (W.u + 40); _p[1] = W.od + W.bok + W.krok * i; _p[2] = W.z - 40; this.dane.podajnik[k * 4 + 2] = .1; this._kosc(this.od.podajnik + k, _p, _X, _Y, _Z, .9, .9, .9);
        // na każdej tacy czeka jeden dron
        _p[0] -= s * 24; _p[1] += (hak(k * 5) - .5) * 70; _p[2] += 14; this.dane.dron[k * 4 + 2] = .1; this._kosc(this.od.dron + k++, _p, _X, _Y, _Z, .62, .62, .62); }
    }
    this.n.szyna = n; this.n.podajnik = this.n.dron = k; this.n.uchwyt = this.uchwyty.length; this.n.ramie = this.ramiona.length; this.n.paliwo = this.paliwa.length;
  }

  // ------------------------------------------------------------------------------------------- okręt w doku
  /** Rama okrętu [m gry] → osie portu. Okręt stoi równo, więc przeliczenie to zamiana osi i skala układu; `okret.com` jest już w jego metrach. */
  _wPorcie(x, y, z, wy) { const o = this.okret, c = o.com, k = o.strona, m = this.m; wy[0] = this.osie[o.D] + k * (y * m + c[1]); wy[1] = this.wzdluz - k * (x * m + c[0]); wy[2] = z * m + c[2]; return wy; }
  /** Miejsca uchwytów i przyłączy paliwa na burtach, raz na okręt i ustawienie. */
  _przymierz(d, D, strona) {
    if (this.okret?.d === d && this.okret.D === D && this.okret.strona === strona) return;
    const ob = d.obrys, m = this.m, dlG = ob.x1 - ob.x0, dl = dlG * m, O = obsluga(dlG), male = ogr(dl / 1150, .38, 1), glowa = Math.max(.5, male);
    this.okret = { d, D, strona, com: m === 1 ? d.com : d.com.map((v) => v * m), dl, dlG, O, male, glowa, wz: O.ramiona, wieze: null };
    this.brzegi = { uchwyt: new Map(), paliwo: new Map() };
    // mały okręt: przewód podchodzi od rufy, zza uchwytu, bo trzy wózki nie zmieszczą się wzdłuż burty
    const maly = dl < 600, ulamki = O.uchwyty === 3 ? [.2, .52, .82] : maly ? [.2, .8] : [.22, .78];
    for (const s of [-1, 1]) {
      const burta = s * strona, zapas = (x) => ({ x, y: burta > 0 ? ob.y1 : ob.y0, lo: ob.z0 * .3, hi: ob.z1 * .3, ocena: 0, pelne: 0 }), wUkl = (q) => { q.lo *= m; q.hi *= m; return q; }, W = ulamki.map((u) => brzegBurty(d.mapa, ob.x0 + dlG * u, burta, { gl: 120 * S.robocza * glowa / m, pol: 52 * S.robocza * glowa / m, zakres: Math.min(90, dl * .07) / m }) ?? zapas(ob.x0 + dlG * u));
      // wózki stoją w doku od strony planety, więc kolejność na szynie zależy od tego, dokąd patrzy dziób
      const M = W.map((q) => wUkl({ ...q, p: this._wPorcie(q.x, q.y, 0, [0, 0, 0]) })).sort((a, b) => a.p[1] - b.p[1]);
      this.brzegi.uchwyt.set(s, M.length === 3 ? M : [M[0], null, M[1]]);
      const x = ob.x0 + dlG * (O.uchwyty === 3 ? .36 : maly ? .1 : .5), f = brzegBurty(d.mapa, x, burta, { gl: 20 / m, pol: 14 / m, zakres: dlG * .05 }) ?? zapas(x);
      const pf = this._wPorcie(f.x, f.y, (f.lo + f.hi) / 2, [0, 0, 0]), rufowy = strona > 0 ? M[M.length - 1] : M[0];
      this.brzegi.paliwo.set(s, { ...wUkl(f), p: pf, d: maly ? rufowy.p[1] + strona * S.odstep * S.K : pf[1] });
    }
  }

  // ------------------------------------------------------------------------------------------- klatka
  /**
   * `st` — `dokStan` migawki (null — nikt nie dokuje), `D` — numer doku, `ok` — okręt lustra, `cofnij` — ile sekund obraz jest za ostatnim krokiem,
   * `poza(o, p, R)` — poza części w locie w osiach portu, `rozmiar(o)` — jej wielkość, `zd` — zdarzenia pracy od poprzedniej klatki (`ZD_DOKU` liczb na każde).
   */
  klatka(dt, st, D, ok, cofnij, poza, rozmiar, zd = null) {
    this.lo = Infinity; this.hi = -1; this.czas += dt; this.wieze.length = 0; this.luki.length = 0; this.weze.length = 0; this.jedzie = 0;
    const jest = !!st?.faza && !!ok;
    // pusty dok po kilkunastu sekundach stoi: nic się nie liczy i nic nie idzie na kartę
    this.cisza = jest ? 0 : this.cisza + dt; this.stoi = this.cisza > S.cisza; if (this.stoi) { this.suwnica = null; return; }
    const odRazu = jest && !this.okret && st.uchwyt === 1; if (jest) this._przymierz(ok.d, D, st.strona); else this.okret = null;
    // gra zaczęta w doku: uchwyty od pierwszej klatki trzymają burty, zamiast do nich dojeżdżać
    if (odRazu) for (const U of this.uchwyty) { const B = U.D === D ? this.brzegi.uchwyt.get(U.s)[U.i] : null; if (B) { U.q[0] = B.p[1]; U.q[1] = 0; U.Kh = S.robocza * this.okret.glowa; } }
    this._uchwyty(dt, st, jest); this._ramiona(dt, st, jest, zd, ok); this._paliwo(dt, st, jest);
    const W = jest ? st.wymiana : null;
    this._barka(W, ok, cofnij); this._suwnica(dt, W, ok); this._drony(dt, st, jest, W, ok, poza, rozmiar, zd);
  }
  /** Nikt nie patrzy i nikt nie dokuje (F9, przestawienie daleko): nic nie może zostać w powietrzu. */
  zgas() { this.suwnica = null; this.sw.w = 0; this.sw.trzyma = false; this.wieze.length = this.luki.length = this.weze.length = 0; this.jedzie = 0; this.okret = null; }
  /** Kogut i pasy pracy egzemplarza. */
  _swiatlo(zesp, i, jedzie, pasy, luk = 0) { this.jedzie += jedzie; const a = this.dane[zesp], o = i * 4; a[o + 1] = jedzie; a[o + 2] = pasy; a[o + 3] = luk; }

  _uchwyty(dt, st, jest) {
    const u = jest ? st.uchwyt : 0;
    for (let n = 0; n < this.uchwyty.length; n++) {
      const U = this.uchwyty[n], k = this.od.uchwyt + n * 8, B = jest && U.D === this.okret.D ? this.brzegi.uchwyt.get(U.s)[U.i] : null, Kh = U.Kh += (S.robocza * (B ? this.okret.glowa : 1) - U.Kh) * (1 - Math.exp(-dt * 1.2));
      dojedz(U.q, 0, 1, B ? B.p[1] : this.wzdluz + PARK_U[U.i], 150, 90, dt);
      // wysięgnik: do brzegu burty, z krawędzią wsuniętą w szczęki; bez okrętu złożony
      let cel = this.krotki, g = 128 * Kh, d = -128 * Kh, os = 0;
      if (B) {
        // głowica przesuwa się w pionie na końcu wysięgnika, żeby szczęki objęły brzeg z obu stron po równo
        os = ogr((B.hi + B.lo) / 2 + this.okret.com[2] - S.dolna, -100 * Kh, 100 * Kh) * glad(u / .5);
        const x = S.sciana - Math.abs(B.p[0] - this.osie[U.D]) - 143 * Kh, wys = ogr((x - 120 * S.K) / 4, this.krotki, 284 * S.dluga);
        cel += (wys - cel) * glad(u / .56);
        const v = glad((u - .52) / .34), sr = S.dolna + os - this.okret.com[2], hi = B.hi - sr + 14 * Kh, lo = B.lo - sr - 14 * Kh;
        g += (Math.min(hi, 146 * Kh) - g) * v; d += (Math.max(lo, -146 * Kh) - d) * v;
      }
      if (B) U.dl = cel; else { U.v ??= Float64Array.of(U.dl || cel, 0); }
      if (!B) { goni(U.v, 0, cel, 1.4, dt); U.dl = U.v[0]; } else if (U.v) { U.v[0] = U.dl; U.v[1] = 0; }
      const x = this._wysiegnik(k, U.D, U.s, U.q[0], S.dolna, U.dl, os), x0 = _p[0];
      _q[0] = x0 - U.s * x; _q[1] = U.q[0]; _q[2] = S.dolna + os; this._kosc(k + 5, _q, _X, _Y, _Z, Kh, Kh, Kh);
      _q[0] = x0 - U.s * (x + 100 * Kh); _q[2] = S.dolna + os + g; this._kosc(k + 6, _q, _X, _Y, _Z, Kh, Kh, Kh);
      _q[2] = S.dolna + os + d; _A[0] = -_Y[0]; _A[1] = -_Y[1]; _A[2] = 0; _B[0] = _B[1] = 0; _B[2] = -1; this._kosc(k + 7, _q, _X, _A, _B, Kh, Kh, Kh);
      this._swiatlo('uchwyt', n, Math.abs(U.q[1]) > 4 || (B && u > .01 && u < .9) ? 1 : 0, B ? .15 + .55 * u : .1);
    }
  }

  /** Ramię o czubku narzędzia w `T` i kierunku `N` (od powierzchni) na wózku `r`; składa pięć kości od barku. */
  _zegnij(k, r, xk, Ka, dt) {
    const s = r.s; this._sciana(s);
    const bx = this.osie[r.D] + s * S.sciana - s * xk, by = r.q[0], bz = r.z;
    _q[0] = bx; _q[1] = by; _q[2] = bz; this._kosc(k, _q, _X, _Y, _Z, Ka, Ka, Ka);
    const sx = bx - s * S.wezel[0] * Ka, sy = by, sz = bz + S.wezel[1] * Ka, L1 = S.R1 * Ka, L2 = S.R2 * Ka, kl = S.koncowka * Ka;
    _A[0] = r.N[0]; _A[1] = r.N[2]; _A[2] = r.N[4]; norm(_A);
    const wx = r.T[0] + _A[0] * kl - sx, wy = r.T[2] + _A[1] * kl - sy, wz = r.T[4] + _A[2] * kl - sz;
    // Każdy przegub ma własny sufit prędkości: cel tuż nad barkiem albo daleko z boku nie przerzuca ramienia w jednej klatce. Czubek dochodzi, gdy przeguby dojdą.
    const h = Math.sqrt(wx * wx + wy * wy), D0 = Math.sqrt(h * h + wz * wz), Dl = ogr(D0, Math.abs(L1 - L2) + 12 * Ka, L1 + L2 - 3 * Ka), e = Math.atan2(wz, h);
    const al = Math.acos(ogr((L1 * L1 + Dl * Dl - L2 * L2) / (2 * L1 * Dl), -1, 1)), c1 = Math.min(e + al, 1.62), kx = Dl * Math.cos(e) - L1 * Math.cos(c1), kz = Dl * Math.sin(e) - L1 * Math.sin(c1), P = r.przeguby, K = _k; K[0] = Math.atan2(wy, wx); K[1] = c1; K[2] = Math.atan2(kz, kx);
    for (let i = 0; i < 3; i++) P[i] = P[i] === null ? K[i] : P[i] + ogr(Math.atan2(Math.sin(K[i] - P[i]), Math.cos(K[i] - P[i])), -S.przegub[i] * dt, S.przegub[i] * dt);
    const hx = Math.cos(P[0]), hy = Math.sin(P[0]), cos1 = Math.cos(P[1]), s1 = Math.sin(P[1]), c2 = Math.cos(P[2]), s2 = Math.sin(P[2]), ex = L1 * cos1, ez = L1 * s1;
    // człon: X wzdłuż, Z od grzbietu, Y poziomo
    _B[0] = hx * cos1; _B[1] = hy * cos1; _B[2] = s1; _C[0] = -hx * s1; _C[1] = -hy * s1; _C[2] = cos1; krzyz(_C, _B, _w);
    _q[0] = sx; _q[1] = sy; _q[2] = sz; this._kosc(k + 1, _q, _B, _w, _C, Ka, Ka, Ka);
    _B[0] = hx * c2; _B[1] = hy * c2; _B[2] = s2; _C[0] = -hx * s2; _C[1] = -hy * s2; _C[2] = c2;
    _q[0] = sx + hx * ex; _q[1] = sy + hy * ex; _q[2] = sz + ez; this._kosc(k + 2, _q, _B, _w, _C, Ka, Ka, Ka);
    _q[0] += _B[0] * L2; _q[1] += _B[1] * L2; _q[2] += _B[2] * L2;
    // nadgarstek patrzy w powierzchnię, a jego „góra” trzyma się grzbietu członu
    _B[0] = -_A[0]; _B[1] = -_A[1]; _B[2] = -_A[2]; krzyz(_C, _B, _w); if (_w[0] * _w[0] + _w[1] * _w[1] + _w[2] * _w[2] < .01) krzyz(GORA, _B, _w); norm(_w); krzyz(_B, _w, _C);
    this._kosc(k + 3, _q, _B, _w, _C, Ka, Ka, Ka);
    _q[0] += _B[0] * 51 * Ka; _q[1] += _B[1] * 51 * Ka; _q[2] += _B[2] * 51 * Ka; this._kosc(k + 4, _q, _B, _w, _C, Ka, Ka, Ka);
    for (let i = 0; i < 3; i++) r.dysza[i] = _q[i] + _B[i] * 75 * Ka;
  }
  /** Ustawia wózek, wysuw i czubek ramienia sprężynami ku celowi `T`, `N`; `w` — szybkość [1/s]. */
  _prowadzRamie(k, r, d, dl, T, N, w, dt) {
    dojedz(r.q, 0, 1, d, 170, 110, dt); dojedz(r.dl, 0, 1, dl, 72, 64, dt);
    // czubek ma sufit prędkości: sprężyna goni punkt, który idzie do celu najwyżej `S.tempo`
    const g = r.goniony; const dx = T[0] - g[0], dy = T[1] - g[1], dz = T[2] - g[2]; const l = Math.sqrt(dx * dx + dy * dy + dz * dz), m = r.nowe ? 1 : Math.min(1, S.tempo * dt / (l || 1));
    g[0] += dx * m; g[1] += dy * m; g[2] += dz * m;
    for (let i = 0; i < 3; i++) { if (r.nowe) { r.T[i * 2] = T[i]; r.N[i * 2] = N[i]; } goni(r.T, i * 2, g[i], w, dt); goni(r.N, i * 2, N[i], Math.min(w * .8, 2.4), dt); }
    r.nowe = false;
    const x = this._wysiegnik(k, r.D, r.s, r.q[0], r.z, r.dl[0]); this._zegnij(k + 5, r, x, r.Ka, dt);
  }
  /** Ramię złożone przy ścianie: człony wzdłuż szyny. */
  _spoczynek(r, T, N) {
    const Ka = r.Ka, xk = 120 * S.K + 4 * r.dl[0], k = r.i === 0 ? 1 : -1;
    T[0] = this.osie[r.D] + r.s * (S.sciana - xk - (62 + 70) * Ka); T[1] = r.q[0] + k * 330 * Ka; T[2] = r.z - 40 * Ka; N[0] = 0; N[1] = 0; N[2] = 1;
  }
  /**
   * Robota ramienia brygady `b`. Każda osadzona płyta, zrośnięta belka i wyprostowana blacha to spoina do obejścia palnikiem: ramię bierze najbliższą, dojeżdża
   * i spawa ją parę sekund. Między spoinami jedzie zawczasu tam, gdzie zaraz siądzie płyta, i czeka obok jej toru. Zwraca cel w `r.cel` [x, y, z, nx, nz]
   * i czy palnik ma się palić; null — nie ma nic do zrobienia.
   */
  _robota(r, b, st, zd, ok) {
    const L = r.kolej, c = r.cel;
    if (zd) for (let i = 0; i < zd.length; i += ZD_DOKU) if (zd[i + 1] === b && zd[i] !== RODZAJ_ZD.START && zd[i + 8] >= -.15) {
      const p = this._wPorcie(zd[i + 3], zd[i + 4], zd[i + 5], _w), J = L.length < 5 ? { p: [0, 0, 0], nx: 0, nz: 1, T: 1, R: 4, od: -1, start: 0, kat: 0 } : L.shift();
      J.p[0] = p[0]; J.p[1] = p[1]; J.p[2] = p[2]; J.nx = this.okret.strona * zd[i + 7]; J.nz = zd[i + 8]; J.T = zd[i] === RODZAJ_ZD.SIADA ? 2.7 : zd[i] === RODZAJ_ZD.BLACHA ? 1.6 : 1.1; J.R = zd[i] === RODZAJ_ZD.BELKA ? 4 : Math.min(24, zd[i + 9] * this.m * .34); J.od = -1; J.kat = hak(zd[i + 2] + 3) * 6.28; L.push(J);
    }
    if (!st.naprawa?.trwa && L.length > 1) L.length = 1;      // po ostatniej płycie zostaje do dokończenia jedna spoina
    if (r.job && (r.job.od >= 0 ? this.czas - r.job.od > r.job.T : this.czas - r.job.start > 7)) r.job = null;
    if (!r.job && L.length) {
      let naj = 0, od = Infinity; for (let i = 0; i < L.length; i++) { const q = Math.hypot(L[i].p[0] - r.dysza[0], L[i].p[1] - r.dysza[1], L[i].p[2] - r.dysza[2]); if (q < od) { od = q; naj = i; } }
      r.job = L.splice(naj, 1)[0]; r.job.start = this.czas;
    }
    const J = r.job;
    if (J) {
      // palnik idzie po łuku wzdłuż krawędzi, w płaszczyźnie poszycia
      const k = J.kat + (J.od >= 0 ? (this.czas - J.od) / J.T * 2.3 : 0), u = Math.cos(k) * J.R, v = Math.sin(k) * J.R;
      c[0] = J.p[0] + J.nz * u; c[1] = J.p[1] + v; c[2] = J.p[2] - J.nx * u; c[3] = J.nx; c[4] = J.nz;
      return 1;
    }
    let naj = null; for (const q of st.praca?.loty ?? []) if (q[1] === b && q[2] < 1 && (!naj || q[2] > naj[2])) naj = q;
    if (!naj) return -1;
    const M = ok.stan.M, o = naj[0] * 3, n = naZewnatrz(ok, M.srodek[o], M.srodek[o + 1], M.srodek[o + 2], _w); if (n[2] < -.15) return -1;
    const nx = this.okret.strona * n[1], nz = n[2], z = (r.i % 2 ? -1 : 1) * (M.rozmiar[naj[0]] * this.m * .55 + 70 * r.Ka), p = this._wPorcie(M.srodek[o], M.srodek[o + 1], M.srodek[o + 2], _w);
    c[0] = p[0] + nx * 60 * r.Ka; c[1] = p[1] + z; c[2] = p[2] + nz * 60 * r.Ka; c[3] = nx; c[4] = nz;
    return 0;
  }
  _ramiona(dt, st, jest, zd, ok) {
    const wz = this.okret?.wz ?? 3;
    for (let n = 0; n < this.ramiona.length; n++) {
      const r = this.ramiona[n], k = this.od.ramie + n * 10, tu = jest && r.D === this.okret.D && st.faza !== 'odpina' && st.faza !== 'naprowadza';
      // które z trzech ramion ściany pracuje przy mniejszym okręcie i która brygada nim rusza
      const j = wz === 3 ? r.i : wz === 2 ? (r.i === 1 ? -1 : r.i / 2) : (r.i === 1 ? 0 : -1);
      let T = _p2, N = _n2, d = this.wzdluz + PARK_R[r.i], dl = this.krotki, w = 1.6, luk = 0, pasy = .1;
      const celKa = S.robocza * (tu && j >= 0 ? .38 + .62 * this.okret.male : 1); r.Ka += (celKa - r.Ka) * (1 - Math.exp(-dt * 1.2));
      this._spoczynek(r, T, N);
      // bez naprawy ramiona stoją złożone przy ścianie i nie zasłaniają okrętu
      if (tu && j >= 0 && st.faza === 'stoi' && (st.naprawa?.trwa || r.job)) {
        const O = this.okret, ob = O.d.obrys, i = O.strona > 0 ? wz - 1 - j : j, b = (r.s * O.strona > 0 ? 0 : wz) + i, sr = ob.x0 + O.dlG * (i + .5) / wz, pol = O.dl / wz / 2;
        pasy = 1; w = 1.5;
        const co = this._robota(r, b, st, zd, ok), C = r.cel;
        if (co >= 0) { T[0] = C[0]; T[1] = C[1]; T[2] = C[2]; N[0] = C[3]; N[1] = 0; N[2] = C[4]; w = co ? 5.5 : 2.4; luk = co; }
        // brygada pracuje pod spodem albo nie ma nic do zrobienia: ramię czeka nad burtą
        // (wyżej i dalej od krawędzi niż szczęki uchwytu, który stoi w tym samym miejscu burty)
        else { const q = this._burta(sr + (wz === 3 ? .08 * O.dlG : 0), r.s); T[0] = q[0] - r.s * 60 * r.Ka; T[1] = q[1]; T[2] = q[2] + 210 * r.Ka; N[0] = r.s * .45; N[1] = 0; N[2] = .9; }
        norm(N);
        const zas = (S.R1 + S.R2) * r.Ka, c = this._wPorcie(sr, 0, 0, _w)[1], odl = Math.abs(T[0] + N[0] * S.koncowka * r.Ka - this.osie[r.D]);
        dl = ogr((S.sciana - (120 + 62) * S.K - odl - .60 * zas) / 4, this.krotki, 284 * S.dluga);
        // wózek stoi trochę z boku pracy, żeby ramię się zginało, i nie wyjeżdża poza odcinek swojej brygady
        d = ogr(T[1] + (j % 2 ? -1 : 1) * 60 * r.Ka, c - pol + .5 * S.odstep * S.K * (wz > 1 ? 1 : 0), c + pol - .5 * S.odstep * S.K * (wz > 1 ? 1 : 0));
      } else { r.job = null; r.kolej.length = 0; }
      this._prowadzRamie(k, r, d, dl, T, N, w, dt);
      const blisko = Math.abs(r.dysza[0] - T[0]) + Math.abs(r.dysza[1] - T[1]) + Math.abs(r.dysza[2] - T[2]) < 26;
      if (luk && blisko && r.job.od < 0) r.job.od = this.czas;
      r.luk = luk && blisko ? .55 + .45 * hak(Math.floor(this.czas * 31) + n) : 0;
      if (r.luk) this.luki.push({ p: r.dysza, n: [_A[0], _A[1], _A[2]], moc: r.luk });
      this._swiatlo('ramie', n, Math.abs(r.q[1]) + Math.abs(r.dl[1]) > 5 ? 1 : 0, pasy, r.luk);
    }
  }
  /** Krawędź burty przy `x` od strony ściany `s`, w osiach portu. */
  _burta(x, s) {
    const O = this.okret, M = O.d.mapa, i = ogr(Math.round((x - M.x0) / M.cell), 0, M.W - 1), b = s * O.strona;
    for (let q = 0; q < M.H; q++) { const j = b > 0 ? M.H - 1 - q : q, c = j * M.W + i; if (M.top[c] > M.bot[c]) return this._wPorcie(x, M.y0 + (j + .5) * M.cell, M.top[c], _burta); }
    return this._wPorcie(x, 0, O.d.obrys.z1, _burta);
  }
  _paliwo(dt, st, jest) {
    for (let n = 0; n < this.paliwa.length; n++) {
      const r = this.paliwa[n], k = this.od.paliwo + n * 10, P = jest && r.D === this.okret.D && (st.faza === 'stoi' || st.faza === 'odpina') ? st.paliwo : null, u = P?.podpiete ?? 0;
      let T = _p2, N = _n2, d = this.wzdluz - 260, dl = this.krotki, w = 1.5;
      r.Ka += (S.robocza * (P ? .55 + .45 * this.okret.male : 1) - r.Ka) * (1 - Math.exp(-dt * 1.2));
      this._spoczynek(r, T, N);
      if (P && u > 0) {
        const B = this.brzegi.paliwo.get(r.s), daleko = (1 - glad((u - .45) / .5)) * 150 * r.Ka;
        T[0] = B.p[0] + r.s * daleko; T[1] = B.p[1]; T[2] = B.p[2]; N[0] = r.s; N[1] = 0; N[2] = 0; w = u < 1 ? 2.6 : 7;
        const odl = Math.abs(B.p[0] - this.osie[r.D]) + S.koncowka * r.Ka; dl = ogr((S.sciana - (120 + 62) * S.K - odl - .5 * (S.R1 + S.R2) * r.Ka) / 4, this.krotki, 284 * S.dluga); d = B.d;
      }
      this._prowadzRamie(k, r, d, dl, T, N, w, dt);
      const plynie = P?.trwa && u >= 1 ? 1 : 0;
      this._swiatlo('paliwo', n, Math.abs(r.q[1]) + Math.abs(r.dl[1]) > 5 ? 1 : 0, plynie ? 1 : P ? .1 + .5 * u : .1);
      // przewód: od wózka łukiem pod łokciem do złączki
      const xk = 120 * S.K + 4 * r.dl[0], kon = r.dysza, W = this.przewody[n];
      // rura złączki wychodzi w górę (`zlacze` w zestawie): przewód dochodzi do niej z góry i z boku ramienia, więc go nie przecina
      const kx = kon[0] - _B[0] * 52 * r.Ka + _C[0] * 58 * r.Ka, ky = kon[1] - _B[1] * 52 * r.Ka + _C[1] * 58 * r.Ka, kz = kon[2] - _B[2] * 52 * r.Ka + _C[2] * 58 * r.Ka;
      W.a[0] = this.osie[r.D] + r.s * (S.sciana - 96 * S.K); W.a[1] = r.q[0] + 78 * S.K; W.a[2] = r.z + 20;
      W.b[0] = this.osie[r.D] + r.s * (S.sciana - xk * .95); W.b[1] = r.q[0] + 190 * r.Ka; W.b[2] = r.z - 40 * r.Ka;
      W.c[0] = kx + _C[0] * 170 * r.Ka; W.c[1] = ky + _C[1] * 170 * r.Ka + 150 * r.Ka; W.c[2] = kz + _C[2] * 170 * r.Ka;
      W.d[0] = kx; W.d[1] = ky; W.d[2] = kz; W.r = 9 * r.Ka; W.plynie = plynie; this.weze.push(W);
    }
  }

  // ------------------------------------------------------------------------------------------- wymiana broni
  _barka(W, ok, cofnij) {
    this.n.barka = this.n.loze = this.n.kaseta = 0; this.wBarce = null;
    if (!W) return;
    const O = this.okret, F = this._gniazda(ok), K = W.barka, R = K.R, T = W.odplywa ? -WYMIANA.odplywa : WYMIANA.przyplywa, jest = ogr(K.jest - (K.jest < 1 || W.odplywa ? cofnij / T : 0), 0, 1), e = 1 - glad(jest), X = _A, Y = _B;
    const x = K.x - K.vx * cofnij - e * 420, y = K.y + K.strona * e * 260, z = K.z + e * 1500;
    X[0] = 0; X[1] = -O.strona; X[2] = 0; Y[0] = O.strona; Y[1] = 0; Y[2] = 0;
    this.wBarce = { ...K, x, y, z };
    const p = this._wPorcie(x, y, z - 1.4 * R.skala - .22 * R.r, _p);
    this._kosc(this.od.barka, p, X, Y, GORA, R.skala, R.skala, R.skala); this.n.barka = 1; this._swiatlo('barka', 0, jest < 1 || Math.abs(K.vx) > 3 ? 1 : 0, 1);
    for (let i = 0; i < R.n && i < ZESPOLY.loze.ile; i++) { miejsceLoza(R, i, _m); this._wPorcie(x + _m[0], y + _m[1], z - .22 * R.r, _p); this._kosc(this.od.loze + i, _p, X, Y, GORA, R.r, R.r, R.r); this.n.loze++; }
    for (const [m, g, id] of W.loza) { miejsceLoza(R, m, _m); this._bron(F[g], id, this._wPorcie(x + _m[0], y + _m[1], z, _p), 1, m % R.rzedy < R.rzedy / 2 ? -1 : 1); }
    for (const q of W.gniazda) {
      const [g, etap, u0, id, loze] = q; if (etap < 1 || etap > 4) continue;
      const w = F[g], T = WYMIANA[nosnik(w)][etap][1], u = Math.max(0, u0 - cofnij / T), ob = drogaBroni(w, etap, u, this.wBarce, loze, _w);
      this._bron(w, id, this._wPorcie(_w[0], _w[1], _w[2], _p), ob, loze % R.rzedy < R.rzedy / 2 ? -1 : 1);
    }
  }
  _gniazda(ok) { return this.okret.wieze ??= wiezeModelu(ok.d); }
  /** Broń poza gniazdem: `u` 0 — ułożenie jak na gnieździe, 1 — jak na barce, z lufami za burtę. */
  _bron(w, id, p, u, rzad) {
    const O = this.okret, q = wygladBroni(w, id), k = O.strona;
    if (!q.rodzina) { if (this.n.kaseta < ZESPOLY.kaseta.ile) { const s = 2 * BARKA.kaseta * .8; _q[0] = p[0]; _q[1] = p[1]; _q[2] = p[2] + s * 1.5 * u; _A[0] = 0; _A[1] = -k; _A[2] = 0; _B[0] = k; _B[1] = _B[2] = 0; this._kosc(this.od.kaseta + this.n.kaseta, _q, _A, _B, GORA, s, s, s * 1.5); this._swiatlo('kaseta', this.n.kaseta, 0, 1); this.n.kaseta++; } return; }
    const E = w.osie, z = E ? [E[2], E[5], E[8]] : [0, 0, w.gora], x = E ? [E[0], E[3], E[6]] : [1, 0, 0], kat = u * Math.acos(ogr(z[2], -1, 1));
    // oś wieży przechyla się do pionu najkrótszą drogą; dolna obraca się wokół osi okrętu
    const o = Math.abs(z[2]) > .999 ? [1, 0, 0] : norm([z[1], -z[0], 0]), c = Math.cos(kat), s = Math.sin(kat), obr = (v) => { const t = (o[0] * v[0] + o[1] * v[1] + o[2] * v[2]) * (1 - c), a = krzyz(o, v, [0, 0, 0]); return [v[0] * c + a[0] * s + o[0] * t, v[1] * c + a[1] * s + o[1] * t, v[2] * c + a[2] * s + o[2] * t]; };
    const Z = obr(z), X = obr(x), Y = krzyz(Z, X, [0, 0, 0]), m = (v) => [k * v[1], -k * v[0], v[2]], a = m(X), b = m(Y), g = m(Z);
    this.wieze.push({ rodzina: q.rodzina, skala: q.skala, o: w.o, p: [p[0], p[1], p[2]], R: [a[0], b[0], g[0], a[1], b[1], g[1], a[2], b[2], g[2]], yaw: w.yaw0 + (rzad * Math.PI / 2 - w.yaw0) * u, pitch: .1 * u });
  }
  /** Hak suwnicy: jedzie nad gniazdo, potem trzyma się broni; wszystko poza pracą stoi w swoim miejscu. */
  _suwnica(dt, W, ok) {
    const w = this.sw, q = W?.gniazda.find((k) => nosnik(this._gniazda(ok)[k[0]]) === 'suwnica'), czeka = W && !W.odplywa && !q && W.zostalo && this._gniazda(ok).some((g, i) => nosnik(g) === 'suwnica' && W.loza.some((l) => l[1] === i && l[2] === W.bron));
    if (!q && !czeka && !w.trzyma && w.w === 0) { this.suwnica = null; w.wid = 0; return; }
    const D = this.okret?.D ?? w.D, dom = D === 0 ? 3810 : 6640, bok = D === 0 ? 800 : -800;      // postój suwnicy w modelu portu: w D02 wózek stoi po drugiej stronie osi
    if (w.w === 0) { w.D = D; w.q.fill(0); w.q[0] = dom; w.q[2] = bok; w.q[4] = HAK; }
    let d = dom, b = bok, h = HAK, trzyma = false;
    if (q) {
      const g = this._gniazda(ok)[q[0]], wys = 1.5 * promienLoza(g, q[3]) + 10;
      drogaBroni(g, q[1], q[2], this.wBarce, q[4], _w); this._wPorcie(_w[0], _w[1], _w[2], _p);
      d = _p[1]; b = _p[0] - this.osie[D]; h = _p[2] + wys; trzyma = q[1] >= 1 && q[1] <= 4; if (!trzyma) h += 60;
    } else if (czeka) { const F = this._gniazda(ok), g = F[W.loza.find((l) => l[2] === W.bron && nosnik(F[l[1]]) === 'suwnica')[1]]; this._wPorcie(g.p[0], g.p[1], g.p[2], _p); d = _p[1]; b = _p[0] - this.osie[D]; h = _p[2] + 260; }
    // zawiesie: pierścień z zaciskami schodzi na linach pod wieżę, zanim suwnica ją podniesie, i wraca pod chwytak, gdy ją puści
    const g0 = q ? this._gniazda(ok)[q[0]] : null, wieza = g0 && (trzyma || (q[1] === 0 && q[2] > .5) || (q[1] === 5)), promien = g0 ? promienLoza(g0, q[3]) * 1.3 : w.zw[2] || 20, zWiezy = _p[2];
    const C = [d, b, h];
    if (trzyma) {
      // hak przejmuje broń bez szarpnięcia: odchyłka od niej znika w ułamku sekundy, potem jadą razem
      if (!w.trzyma) for (let i = 0; i < 3; i++) w.od[i] = w.q[i * 2] - C[i];
      else for (let i = 0; i < 3; i++) if (Math.abs(C[i] - w.cel[i]) > 25) w.od[i] += w.cel[i] - C[i];
      for (let i = 0; i < 3; i++) { w.od[i] *= Math.exp(-3.4 * dt); const v = C[i] + w.od[i]; w.q[i * 2 + 1] = dt > 0 ? (v - w.q[i * 2]) / dt : 0; w.q[i * 2] = v; }
    } else for (let i = 0; i < 3; i++) dojedz(w.q, i * 2, i * 2 + 1, C[i], i ? 300 : 420, i ? 170 : 210, dt);
    w.trzyma = trzyma; w.cel = C; w.w = !q && !czeka && Math.abs(w.q[0] - dom) < 1 && Math.abs(w.q[4] - HAK) < 1 ? 0 : 1;
    this._zawiesie(dt, D, wieza ? (trzyma ? zWiezy : g0.p[2] + this.okret.com[2]) - w.q[4] : 86, promien, wieza);
    this.suwnica = { D, d: w.q[0] - dom, b: w.q[2] - bok, hak: w.q[4] - HAK, jedzie: Math.abs(w.q[1]) + Math.abs(w.q[3]) > 6 };
  }

  /** `dz` — wysokość pierścienia względem spodu szczęk chwytaka, `r` — jego promień. Liny wychodzą z płyty nad szczękami. */
  _zawiesie(dt, D, dz, r, wieza) {
    const w = this.sw, Z = w.zw; if (w.wid === 0) { Z[0] = 86; Z[2] = r; } w.wid = Math.min(1, w.wid + dt * 2.5);
    goni(Z, 0, dz, wieza ? 7 : 3, dt); goni(Z, 2, r, 5, dt);
    const x = this.osie[D] + w.q[2], y = w.q[0], z = w.q[4] + Z[0], R = Z[2], n = this.n.loze; if (n >= ZESPOLY.loze.ile) return;
    _A[0] = 0; _A[1] = 1; _A[2] = 0; _B[0] = -1; _B[1] = _B[2] = 0; _q[0] = x; _q[1] = y; _q[2] = z; const s = R * w.wid; this._kosc(this.od.loze + n, _q, _A, _B, GORA, s, s, s); this._swiatlo('loze', n, 0, 1); this.n.loze++;
    for (let i = 0; i < 4; i++) {
      const L = this.liny[i], sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1, g = [x + sx * 58, y + sy * 44, w.q[4] + PLYTA], k = [x + sx * R * .74, y + sy * R * .74, z + R * .1];
      for (let a = 0; a < 3; a++) { L.a[a] = g[a]; L.b[a] = g[a] + (k[a] - g[a]) / 3; L.c[a] = g[a] + (k[a] - g[a]) * 2 / 3; L.d[a] = k[a]; } L.r = (1.1 + .035 * R) * w.wid; this.weze.push(L);
    }
  }

  // ------------------------------------------------------------------------------------------- drony
  _drony(dt, st, jest, W, ok, poza, rozmiar, zd) {
    const zadania = this._zadania ??= new Map(); zadania.clear();
    if (jest && st.faza === 'stoi') {
      // przy wielu płytach naraz każdą niesie mniej dronów: płyta bez nikogo wygląda gorzej niż z jednym
      const L = st.praca?.loty ?? [], najw = Math.max(1, Math.floor(.7 * this.drony.length / Math.max(1, L.length))), ile = this._ileDronow ??= new Map(); for (const kl of ile.keys()) if (!L.some((l) => l[0] === kl)) ile.delete(kl);
      for (const l of L) { const r = rozmiar(l[0]) * this.m; let n = ile.get(l[0]); if (n === undefined) ile.set(l[0], n = Math.min(najw, r < 26 ? 1 : r < 60 ? 2 : 4)); zadania.set('p' + l[0], { rodzaj: 1, o: l[0], n, r: Math.max(9, r * .34), skad: [l[3], l[4], l[5]] }); }
      const O = this.okret, wz = O.wz;
      // spód kadłuba, gdzie ramiona nie sięgają: para dronów bierze spoinę i zostaje przy niej, aż ją skończy
      const dol = this.dol ??= []; if (zd) for (let i = 0; i < zd.length; i += ZD_DOKU) if (zd[i] !== RODZAJ_ZD.START && zd[i + 8] < -.15) { const b = zd[i + 1], q = dol[b] ??= { p: [0, 0, 0], n: [0, 0, 0], t: -9 }; if (this.czas - q.t > 5) { q.t = this.czas; for (let a = 0; a < 3; a++) { q.p[a] = zd[i + 3 + a]; q.n[a] = zd[i + 6 + a]; } } }
      for (let b = 0; b < dol.length; b++) if (dol[b] && this.czas - dol[b].t < 5) zadania.set('s' + b, { rodzaj: 2, n: 2, B: dol[b], skad: [dol[b].p[0], (b < wz ? 1 : -1) * this.uklad.wneki.u / this.m, this.uklad.wneki.z / this.m] });
      if (W && this.wBarce) for (const q of W.gniazda) { const g = this._gniazda(ok)[q[0]]; const r = promienLoza(g, q[3]), n = r < 9 ? 1 : r < 15 ? 2 : 4;      // mała wieżyczka wisi pod jednym dronem, inaczej cztery nachodzą na siebie
        if (nosnik(g) === 'drony' && q[1] < 5) zadania.set('b' + q[0], { rodzaj: 3, n, q, g, r: n === 1 ? 0 : r + 13, skad: [this.wBarce.x, this.wBarce.y, this.wBarce.z] }); }
    }
    // kto stracił zadanie, wraca do wnęki; nowe zadania biorą wolne drony
    for (const D of this.drony) if (D.stan === 1 && !zadania.has(D.klucz)) { D.stan = 2; D.wiek = 0; }
    for (const [kl, z] of zadania) {
      let ma = 0; for (const D of this.drony) if (D.stan === 1 && D.klucz === kl) ma++;
      if (ma >= z.n) continue;
      this._wPorcie(z.skad[0], z.skad[1], z.skad[2], _p);
      for (let proba = 0; proba < 2 && ma < z.n; proba++) for (const D of this.drony) {
        if (ma >= z.n) break;
        // najpierw te, które właśnie wracają do tej wnęki: biorą następną część w locie; potem wolne ze ściany
        if (proba === 0 ? !(D.stan === 2 && D.wiek > .8 && Math.abs(D.p[0] - _p[0]) + Math.abs(D.p[2] - _p[1]) + Math.abs(D.p[4] - _p[2]) < 420) : D.stan !== 0) continue;
        if (D.stan === 0) { D.r = 0; for (let i = 0; i < 3; i++) { D.p[i * 2] = _p[i] + (i === 0 ? 0 : (hak(D.i * 7 + i) - .5) * (i === 1 ? 130 : 40)); D.p[i * 2 + 1] = 0; } }
        D.stan = 1; D.klucz = kl; D.k = ma++; D.wiek = 0; D.dom = [_p[0], _p[1] + (hak(D.i * 13) - .5) * 150, _p[2] + (hak(D.i * 17) - .5) * 60];
      }
    }
    const stale = this.n.podajnik; this.n.dron = stale;
    for (let n = 0; n < this.drony.length; n++) {
      const D = this.drony[n], k = this.od.dron + stale + n; if (D.stan !== 0) this.n.dron = stale + n + 1;
      if (D.stan === 0) { if (D.r !== -1) { this._zero(k); D.r = -1; } continue; }
      D.wiek += dt; let w = Math.min(9, 2.5 + 5 * D.wiek), luk = 0;      // dogania część płynnie, także gdy bierze ją w drodze powrotnej
      if (D.stan === 1) {
        const z = zadania.get(D.klucz), a = 2 * Math.PI * (D.k + .5) / z.n;
        if (z.rodzaj === 1) { poza(z.o, _p, null); _p[0] += Math.cos(a) * z.r; _p[1] += Math.sin(a) * z.r; _p[2] += 9 + .12 * z.r; }
        else if (z.rodzaj === 2) { const B = z.B; this._wPorcie(B.p[0], B.p[1], B.p[2], _p); const N = [this.okret.strona * B.n[1], 0, B.n[2]]; for (let i = 0; i < 3; i++) _p[i] += N[i] * 26; _p[1] += (D.k ? 1 : -1) * 17; w = 3.2; luk = D.k === 0 && Math.abs(D.p[0] - _p[0]) + Math.abs(D.p[2] - _p[1]) + Math.abs(D.p[4] - _p[2]) < 24 ? 1 : 0; }
        else { const e = drogaBroni(z.g, z.q[1], z.q[2], this.wBarce, z.q[4], _w), wst = z.q[1] === 0 ? 1 - glad(z.q[2]) : 0; if (wst > 0) for (let i = 0; i < 3; i++) _w[i] += (z.skad[i] + (i === 2 ? 60 : 0) - _w[i]) * wst; this._wPorcie(_w[0], _w[1], _w[2], _p); const g = z.g.gora < 0 ? -1 + 2 * e : 1; _p[0] += Math.cos(a) * z.r; _p[1] += Math.sin(a) * z.r; _p[2] += (z.n === 1 ? 17 : 8) * g; }
        D.r = Math.min(1, D.r + dt / .5);
      } else {
        // odlot: najpierw w górę od kadłuba, potem do wnęki
        const u = D.wiek; _p[0] = D.dom[0]; _p[1] = D.dom[1]; _p[2] = Math.max(D.dom[2], u < 1.2 ? D.p[4] + 80 : 0) + 14 * (D.i % 6); if (u < .8) { _p[0] = D.p[0]; _p[1] = D.p[2]; } w = 1.9;
        const o = Math.abs(D.p[0] - D.dom[0]) + Math.abs(D.p[2] - D.dom[1]); if (u > 1 && o < 50 || u > 9) D.r -= dt / .5; if (D.r <= 0 || !this.okret && u > 5) { D.stan = 0; D.r = 0; continue; }
      }
      for (let i = 0; i < 3; i++) goni(D.p, i * 2, _p[i], w, dt);
      const vx = D.p[1], vy = D.p[3], v = Math.sqrt(vx * vx + vy * vy);
      if (v > 6) { let q = Math.atan2(vy, vx) - D.kurs; q = Math.atan2(Math.sin(q), Math.cos(q)); D.kurs += q * (1 - Math.exp(-4 * dt)); }
      const c = Math.cos(D.kurs), s = Math.sin(D.kurs), g = ogr((vx * c + vy * s) * .003, -.4, .4), cg = Math.cos(g), sg = Math.sin(g), K = .62 * D.r;
      _A[0] = c * cg; _A[1] = s * cg; _A[2] = -sg; _B[0] = -s; _B[1] = c; _B[2] = 0; _C[0] = c * sg; _C[1] = s * sg; _C[2] = cg;
      _q[0] = D.p[0]; _q[1] = D.p[2]; _q[2] = D.p[4] + Math.sin(this.czas * 2.1 + n) * .8; this._kosc(k, _q, _A, _B, _C, K, K, K);
      if (luk) { const B = zadania.get(D.klucz).B, N = [this.okret.strona * B.n[1], 0, B.n[2]]; this.luki.push({ p: [_q[0] - N[0] * 24, _q[1] + 17, _q[2] - N[2] * 24], n: N, moc: .5 + .5 * hak(Math.floor(this.czas * 29) + n) }); }
      this._swiatlo('dron', stale + n, 0, 1);
    }
  }
}
/** Wysokość spodu chwytaka suwnicy w modelu portu [m]. */
const HAK = 1241;
/** Spód płyty chwytaka nad końcami szczęk [m]: tu wiszą liny zawiesia. */
const PLYTA = 146;
const _k = [0, 0, 0], _p2 = [0, 0, 0], _n2 = [0, 0, 1], _burta = [0, 0, 0];
