// Demo „okręt na szkielecie z płytami” — STYK OKRĘT ↔ OKRĘT (oba na szkielecie, oba się gniotą).
//
// Symetrycznie: punkt styku okrętu P (próbka powierzchni albo węzeł) kontra BRYŁA okrętu Q. Punkt P w ramie Q przechodzi
// do kształtu SPOCZYNKOWEGO Q przez odjęcie lokalnego przemieszczenia węzłów Q wokół punktu (wgnieciona burta Q cofa
// się razem z bryłą), potem test w kolumnach mapy wysokości Q (`objetosc` — mapa + pole odległości do brzegu rzutu):
// głębokość i normalna = najbliższe wyjście (góra, dół albo brzeg w poziomie). Głębokie wniknięcie nie gubi styku
// (próba z „najbliższą próbką powierzchni” przepuszczała taran na wylot). Oba kierunki (A w B i B w A) dają kontakty
// w jednej grupie z normalną „od B do A”; przeciwną stronę kontaktu niosą węzły Q wokół punktu (te same wagi).
// PRAWO KONTAKTU v2 gry z DWOMA sztywnymi ciałami (jak `styk.js`, ale bez bryły): impuls sprężysty ±n·j do granicy
// plastyczności frontu (crushStrength · pancerz · massPerArea · szerokość frontu · dt — ten sam pancerz po obu stronach),
// nadmiar → zgniot PLASTYCZNY: punkt wypychany z drugiego okrętu, węzły drugiego okrętu wokół punktu cofane —
// przemieszczenia na węzły obu stron z wagami i odwrotnościami mas (λ = d / (W_p + W_q)) BEZ prędkości węzłów, a pęd
// zgniotu (λ/dt, jak pęd nadany zgniatanym węzłom w prawie gry) idzie wprost w ciała sztywne obu okrętów w punkcie styku
// (±, zachowany z konstrukcji). Wersja z prędkością węzłów (jak `styk.js`) gubiła 9% pędu — silnik wygasza ruch względny
// węzłów; wersja bez tego pędu przepuszczała taran na wylot. Bez zgniotu: rozdzielenie położeń ciał rozłożone na kroki (jak gałąź sprężysta
// `styk.js`). W styku biorą udział ciała GŁÓWNE obu okrętów (odłamy — nie; znane uproszczenie).

import { SLAD, zapiszSlad } from '../obraz/iskryFizyka.js';
import { ODCZ } from './zdarzeniaStyku.js';
import { SiatkaWezlow } from './siatkaWezlow.js';

/** Rozsuwanie zanurzenia bez zgniotu: luz [j.], udział głębokości na krok, sufit prędkości rozsuwania [j/s].
 *  zgniotKrok / zgniotDroga — sufit przesunięcia węzła zgniotem w jednym kroku: stała [j.] + udział drogi zbliżania
 *  ciał w kroku (reszta wniknięcia schodzi w następnych krokach). */
export const STROJ_OKRETOW = { luz: 1, beta: 0.1, vRozsuw: 8, zapasWstepny: 6, zgniotKrok: 2, zgniotDroga: 1.5 };
export const R_WEZ = 18;        // promień szukania węzłów Q wokół punktu [j.] (przemieszczenie lokalne, druga strona styku), × oczko okrętu Q
const KQ = 4;
/** Część (ciało ≠ 0) poniżej tylu węzłów w styku z obcym okrętem dostaje sam impuls, bez zgniotu (12-10). */
export const CZESC_BEZ_ZGNIOTU = 8;
const LIMIT_GLOWNYCH = 2048;   // kontakty ciał głównych na krok (dawna pojemność tablic); części — do pełnej pojemności
/** Bryła ciała głównego po rozpadzie: zostają komórki rzutu w tej odległości [j.] od spoczynkowych pozycji jego węzłów
 *  (= największy promień szukania węzłów Q w `_zbierz`: R_WEZ × 4) — bez „ducha” części, które odeszły (12-10). */
export const PROMIEN_BRYLY = 72;
const PROG_BRYLY = 0.03;       // przebudowa bryły, gdy ciało główne straci ≥ 3% węzłów od poprzedniej
/** Okno filtra kandydatów [kolumny mapy, pół boku]: komórka indeksu punktów P odrzucana w całości, gdy żaden jej punkt nie
 *  przejdzie filtra wstępnego (`_zbierz`). Okno musi objąć każdą kolumnę, w którą może trafić punkt komórki. */
export const OKNO_FILTRA = 8;

/**
 * Bryła okrętu z mapy wysokości (rama P0): dla każdej komórki rzutu — odległość w poziomie do najbliższej pustej komórki
 * i ta komórka (kierunek wyjścia). Dwuprzebiegowa transformata odległości ze śledzeniem źródła (8SSEDT): skończona,
 * liniowa, prawie dokładna (odległość euklidesowa do źródła sąsiada).
 */
export function objetoscZMapy(mapa) {
  const { W, H, top } = mapa, n = W * H;
  const zrodlo = new Int32Array(n).fill(-1), dist = new Float32Array(n).fill(Infinity);
  for (let p = 0; p < n; p++) if (!Number.isFinite(top[p])) { zrodlo[p] = p; dist[p] = 0; }
  const sprawdz = (p, ix, iy, jx, jy) => {
    if (jx < 0 || jy < 0 || jx >= W || jy >= H) return;
    const src = zrodlo[jy * W + jx];
    if (src < 0) return;
    const sx = src % W, sy = (src - sx) / W;
    const dd = Math.sqrt((ix - sx) * (ix - sx) + (iy - sy) * (iy - sy));
    if (dd < dist[p]) { dist[p] = dd; zrodlo[p] = src; }
  };
  for (let iy = 0; iy < H; iy++) {
    for (let ix = 0; ix < W; ix++) { const p = iy * W + ix; sprawdz(p, ix, iy, ix - 1, iy); sprawdz(p, ix, iy, ix - 1, iy - 1); sprawdz(p, ix, iy, ix, iy - 1); sprawdz(p, ix, iy, ix + 1, iy - 1); }
    for (let ix = W - 1; ix >= 0; ix--) sprawdz(iy * W + ix, ix, iy, ix + 1, iy);
  }
  for (let iy = H - 1; iy >= 0; iy--) {
    for (let ix = W - 1; ix >= 0; ix--) { const p = iy * W + ix; sprawdz(p, ix, iy, ix + 1, iy); sprawdz(p, ix, iy, ix + 1, iy + 1); sprawdz(p, ix, iy, ix, iy + 1); sprawdz(p, ix, iy, ix - 1, iy + 1); }
    for (let ix = 0; ix < W; ix++) sprawdz(iy * W + ix, ix, iy, ix - 1, iy);
  }
  // dla pustych komórek: odległość do najbliższej zajętej (wstępne odrzucanie punktów obok bryły)
  const distWew = new Float32Array(n).fill(Infinity), zrW = new Int32Array(n).fill(-1);
  for (let p = 0; p < n; p++) if (Number.isFinite(top[p])) { zrW[p] = p; distWew[p] = 0; }
  const spr2 = (p, ix, iy, jx, jy) => {
    if (jx < 0 || jy < 0 || jx >= W || jy >= H) return;
    const src = zrW[jy * W + jx];
    if (src < 0) return;
    const sx = src % W, sy = (src - sx) / W;
    const dd = Math.sqrt((ix - sx) * (ix - sx) + (iy - sy) * (iy - sy));
    if (dd < distWew[p]) { distWew[p] = dd; zrW[p] = src; }
  };
  for (let iy = 0; iy < H; iy++) {
    for (let ix = 0; ix < W; ix++) { const p = iy * W + ix; spr2(p, ix, iy, ix - 1, iy); spr2(p, ix, iy, ix - 1, iy - 1); spr2(p, ix, iy, ix, iy - 1); spr2(p, ix, iy, ix + 1, iy - 1); }
    for (let ix = W - 1; ix >= 0; ix--) spr2(iy * W + ix, ix, iy, ix + 1, iy);
  }
  for (let iy = H - 1; iy >= 0; iy--) {
    for (let ix = W - 1; ix >= 0; ix--) { const p = iy * W + ix; spr2(p, ix, iy, ix + 1, iy); spr2(p, ix, iy, ix + 1, iy + 1); spr2(p, ix, iy, ix, iy + 1); spr2(p, ix, iy, ix - 1, iy + 1); }
    for (let ix = 0; ix < W; ix++) spr2(iy * W + ix, ix, iy, ix - 1, iy);
  }
  // OKNA filtra kandydatów (12-09, optymalizacja zgniotu trzech okrętów): w oknie (2·OKNO_FILTRA + 1)² kolumn wokół
  // kolumny — najwyższy wierzch i najniższe dno kolumn zajętych (±∞, gdy brak) oraz najmniejsza odległość pustej kolumny
  // od bryły (∞, gdy brak). Filtr rozdzielny: najpierw wiersze, potem kolumny.
  const r = OKNO_FILTRA;
  const topO = new Float32Array(n), botO = new Float32Array(n), pustyO = new Float32Array(n);
  {
    const tT = new Float32Array(n), tB = new Float32Array(n), tP = new Float32Array(n);
    for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) {
      let mt = -Infinity, mb = Infinity, mp = Infinity;
      for (let jx = Math.max(0, ix - r), j1 = Math.min(W - 1, ix + r); jx <= j1; jx++) {
        const c = iy * W + jx, t = top[c];
        if (Number.isFinite(t)) { if (t > mt) mt = t; if (mapa.bot[c] < mb) mb = mapa.bot[c]; } else if (distWew[c] < mp) mp = distWew[c];
      }
      const c = iy * W + ix; tT[c] = mt; tB[c] = mb; tP[c] = mp;
    }
    for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) {
      let mt = -Infinity, mb = Infinity, mp = Infinity;
      for (let jy = Math.max(0, iy - r), j1 = Math.min(H - 1, iy + r); jy <= j1; jy++) {
        const c = jy * W + ix;
        if (tT[c] > mt) mt = tT[c]; if (tB[c] < mb) mb = tB[c]; if (tP[c] < mp) mp = tP[c];
      }
      const c = iy * W + ix; topO[c] = mt; botO[c] = mb; pustyO[c] = mp;
    }
  }
  return { mapa, dist, zrodlo, distWew, topO, botO, pustyO };
}

const _p = [0, 0, 0], _q = [0, 0, 0], _m = [0, 0, 0], _iv = { x: 0, y: 0, z: 0 }, _box = new Float64Array(6);

// ZBIÓRKA przesunięć zgniotu jednego okrętu w kroku (12-09, „szkielet wystrzela na zewnątrz”): lekki węzeł przy
// strefie styku dostawał przesunięcie od KAŻDEGO kontaktu wokół (kilkadziesiąt na krok), każde liczone tak, jakby był
// sam — suma sięgała setek j. (Atlas: węzeł 3418, 789 j. w 3 krokach). Teraz suma na węzeł, przycięta do największego
// pojedynczego wniknięcia i do sufitu kroku, nakładana raz.
function zbiorka(n) { return { acc: new Float64Array(3 * n), maks: new Float64Array(n), lista: new Int32Array(n), n: 0, znak: new Uint8Array(n), lok: new Int32Array(n) }; }
function zbierz(z, k, dx, dy, dz) {
  if (!z.znak[k]) { z.znak[k] = 1; z.lista[z.n++] = k; z.acc[k * 3] = 0; z.acc[k * 3 + 1] = 0; z.acc[k * 3 + 2] = 0; z.maks[k] = 0; }
  z.acc[k * 3] += dx; z.acc[k * 3 + 1] += dy; z.acc[k * 3 + 2] += dz;
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (l > z.maks[k]) z.maks[k] = l;
}
/** Nakłada zbiórkę na węzły modelu (sufit kroku), belki przeciążone przy tych węzłach pękają TERAZ (jak prawo gry). */
function naloz(z, model, sufit, ci = 0) {
  if (!z.n) return 0;
  let nl = 0;
  for (let q = 0; q < z.n; q++) {
    const k = z.lista[q];
    z.znak[k] = 0;
    let dx = z.acc[k * 3], dy = z.acc[k * 3 + 1], dz = z.acc[k * 3 + 2];
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz), lim = Math.min(z.maks[k], sufit);
    if (l > lim && l > 0) { const f = lim / l; dx *= f; dy *= f; dz *= f; }
    if (model.indeksCiala(k) !== ci) continue;
    model.przesunWezel(k, dx, dy, dz);
    z.lok[nl++] = model._gdzieI[k];
  }
  z.n = 0;
  return nl ? model.D._breakOverloaded(model.bodies[ci], z.lok, nl) : 0;
}

/**
 * Filtr wstępny punktu (rama M okrętu Q) przed zapytaniem o węzły Q: false — punkt poza mapą Q z zapasem, ponad wierzchem /
 * pod dnem kolumny albo nad pustą kolumną dalej od bryły niż zapas. Zapas stały (nie największe przemieszczenie węzła Q —
 * jeden odłamany, wiszący węzeł robił z niego setki jednostek i test przepuszczał wszystkich): wgnieciona bryła Q jest
 * mniejsza od spoczynkowej, wybałuszenie ponad zapas nie pcha.
 */
export function przedfiltr(V, x, y, z) {
  const mapa = V.mapa, cell = mapa.cell, zap = STROJ_OKRETOW.zapasWstepny;
  if (x < mapa.x0 - zap || y < mapa.y0 - zap || x > mapa.x0 + mapa.W * cell + zap || y > mapa.y0 + mapa.H * cell + zap) return false;
  const jx = Math.round((x - mapa.x0) / cell), jy = Math.round((y - mapa.y0) / cell);
  if (jx >= 0 && jy >= 0 && jx < mapa.W && jy < mapa.H) {
    const c0 = jy * mapa.W + jx, t0c = mapa.top[c0];
    if (Number.isFinite(t0c)) { if (z > t0c + zap || z < mapa.bot[c0] - zap) return false; }
    else if (V.distWew[c0] * cell > zap) return false;
  }
  return true;
}

export class StykOkretow {
  /**
   * @param A, @param B — `StykSzkieletu` obu okrętów (model, pk, indeks); objA, objB — bryły (`objetoscZMapy`) obu
   * okrętów. AGENT: 12-09 — konstruktor brał JEDNĄ objętość (czwarty argument przepadał), więc oba kierunki testowały
   * punkty względem bryły A — także „punkty A w bryle B”. Teraz punkty P zawsze względem bryły Q (`_objQ`).
   */
  constructor(A, B, objA, objB = objA) {
    this.A = A; this.B = B; this.objetosc = [objA, objB];
    this._obj0 = [objA, objB];                      // bryły pierwotne (wspólne dla okrętów tego typu — nie zmieniać)
    this._kwez = new Int32Array(KQ); this._kwag = new Float64Array(KQ);
    const cap = 4096;
    // kontakty kroku: punkt (okręt P: 0 = A, 1 = B, indeks s), próbka drugiego (q), głębokość, normalna świata od B do A
    this.kP = new Uint8Array(cap); this.kS = new Int32Array(cap);
    this.kD = new Float64Array(cap); this.kN = new Float64Array(cap * 3); this.kX = new Float64Array(cap * 3);
    this.kQw = new Int32Array(cap * KQ); this.kQg = new Float64Array(cap * KQ);
    this.n = 0; this._limit = LIMIT_GLOWNYCH;
    this.kosze = new Set();
    // AGENT: wszystkie pola od razu w konstruktorze (12-09): pole dopisane w biegu zmienia kształt obiektu i V8 wyrzuca
    // skompilowany kod gorących funkcji styku („wrong map”) — pojedyncze kroki po 45–65 ms przy rozpadach
    this.stat = { kontakty: 0, kandydaci: 0, zgniecione: 0, krokiZgniotu: 0, impuls: 0, czasMs: 0, ostatniMs: 0, kroki: 0, czasMaxMs: 0,
      zapytania: 0, wezlyQ: 0, udzialA: 0, pekniete: 0, komorkiOdrzucone: 0, komorkiPrzejrzane: 0, kontaktyCzesci: 0, czesci: 0, ciszaQ: 0 };
    // CZĘŚCI (12-10): punkty odciętych ciał okrętu (ciało ≠ 0) wobec bryły ciała głównego drugiego okrętu — listy punktów
    // per ciało, przeliczane przy zmianie ciał modelu (`wersjaCial`)
    this._czesci = [{ wer: -1, ciala: [], listy: [] }, { wer: -1, ciala: [], listy: [] }];
    this.slady = new Float64Array(SLAD * 96); this.nSladow = 0;   // ślady zgniotu do iskier (format `SLAD`)
    this.odcz = new Float64Array(ODCZ).fill(-1); this.zdT = -1e9; this.zdV = 0;   // najmocniejszy styk kroku dla dźwięku i wstrząsu (`zdarzeniaStyku.js`)
    this._zb = [zbiorka(A.model.n), zbiorka(B.model.n)];
    this._udzial = [0.5, 0.5];
    this._lamy = new Float64Array(256);
    this._kand = new Int32Array(1024);              // kandydaci P (filtr komórkami)
    this._krokId = -1;
    this._box = new Float64Array(6);
    // sprężystość (ScenaSzkieletu.ustawSprezystosc): ujście impulsów (strona 0 — A, 1 — B; punkt i impuls w świecie)
    // do postaci drgań kadłubów i restytucja zależna od prędkości zbliżania; null — dawne prawo
    this.ujscie = null; this.restytucja = null;
    this.wgryzanie = null;         // prawo „wgryzanie” { tau, mnoznikGranicy } (scena: `PRAWO_WGRYZANIA`); null — pchanie
    // twardość WZGLĘDNA pary (scena: `ZDERZENIA_KRUCHE.twardoscPary`; 0 — dawne prawo): pancerz obu stron dzielony przez
    // max(1, słabsza twardość pary / tyle) — dwa superokręty gniotą się jak dwa zwykłe pancerniki
    this.twardoscPary = 0;
    this._MPQ = new Float64Array(12);               // rama M okrętu P → rama M okrętu Q (filtr komórek)
  }

  // pozycja punktu s okrętu S w RAMIE M tego okrętu z pozycji węzłów (X) — test wstępny; NaN — brak
  _wRamie(S, X, s, out) {
    const pk = S.pk, K = pk.K;
    let x = 0, y = 0, z = 0, sw = 0;
    for (let k = 0; k < K; k++) {
      const i = pk.wez[s * K + k]; if (i < 0) continue;
      const w = pk.wag[s * K + k], xi = X[i * 3];
      if (w === 0 || !(xi === xi)) continue;
      x += w * xi; y += w * X[i * 3 + 1]; z += w * X[i * 3 + 2]; sw += w;
    }
    if (sw < 0.5) { out[0] = NaN; return out; }
    out[0] = x / sw + pk.off[s * 3]; out[1] = y / sw + pk.off[s * 3 + 1]; out[2] = z / sw + pk.off[s * 3 + 2];
    return out;
  }

  /**
   * Kontakty punktów okrętu P (P = 0 — A, 1 — B) z bryłą okrętu Q. XP, XQ — węzły w ramach M (koniec poprzedniego
   * kroku); dP, dQ — przemieszczenia węzłów od przebudowy indeksów.
   */
  /** Pudło indeksu punktów Q w ramie M okrętu P (8 rogów) → `this._box` [x0, y0, z0, x1, y1, z1]. */
  _pudlo(P, Q) {
    const mP = P.model, mQ = Q.model, iq = Q.indeks, B = this._box;
    const qx0 = iq.x0, qy0 = iq.y0, qz0 = iq.z0, qx1 = iq.x0 + iq.W * iq.cell, qy1 = iq.y0 + iq.H * iq.cell, qz1 = iq.z0 + iq.D * iq.cell;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let c = 0; c < 8; c++) {
      mQ.zRamy(c & 1 ? qx1 : qx0, c & 2 ? qy1 : qy0, c & 4 ? qz1 : qz0, _m);
      mP.doRamy(_m[0], _m[1], _m[2], _m);
      if (_m[0] < x0) x0 = _m[0]; if (_m[0] > x1) x1 = _m[0];
      if (_m[1] < y0) y0 = _m[1]; if (_m[1] > y1) y1 = _m[1];
      if (_m[2] < z0) z0 = _m[2]; if (_m[2] > z1) z1 = _m[2];
    }
    B[0] = x0; B[1] = y0; B[2] = z0; B[3] = x1; B[4] = y1; B[5] = z1;
    return B;
  }

  /** Bryła okrętu Q (strona przeciwna do punktów). */
  _objQ(Q) { return Q === this.A ? this.objetosc[0] : this.objetosc[1]; }

  _zbierz(P, XP, Q, XQ, ktoryP, dP, dQ, cialo = 0, lista = null, nLista = 0) {
    const mP = P.model, mQ = Q.model, V = this._objQ(Q), mapa = V.mapa;
    let nk = nLista, wP = lista;
    if (lista === null) {
      const B = this._pudlo(P, Q);
      nk = this._kandydaci(P, Q, B[0], B[1], B[2], B[3], B[4], B[5], dP + dQ + 20, dP);
      wP = this._kand;
    }
    this.stat.kandydaci += nk;
    const RQ = mQ.ramaM.R, P0Q = mQ.P0, cell = mapa.cell;
    let SW = null;
    // kierunek ruchu P względem Q (rama Q): wyjście z bryły wybierane NAPRZECIW ruchu — tamtędy punkt wszedł
    // (najbliższe wyjście dawało przy pokładzie normalną pionową, prostopadłą do taranu, i styk bez impulsu)
    const bP = mP.bodies[cialo], bQ = mQ.bodies[0];
    const rvx = bP.vel.x - bQ.vel.x, rvy = bP.vel.y - bQ.vel.y, rvz = bP.vel.z - bQ.vel.z;
    let vx = RQ[0] * rvx + RQ[3] * rvy + RQ[6] * rvz, vy = RQ[1] * rvx + RQ[4] * rvy + RQ[7] * rvz, vz = RQ[2] * rvx + RQ[5] * rvy + RQ[8] * rvz;
    const vl = Math.sqrt(vx * vx + vy * vy + vz * vz);
    const ruch = vl > 5;
    if (ruch) { vx /= vl; vy /= vl; vz /= vl; }
    const ocena = (d, nx, ny, nz) => ruch ? d / Math.max(0.15, -(nx * vx + ny * vy + nz * vz)) : d;
    const kwez = this._kwez, kwag = this._kwag, R0 = R_WEZ * Q.oczko;
    // Wystające brzegi mogą być poza indeksem próbek spoczynkowych. Jak inne punkty
    // kadłuba testujemy je o bryłę sąsiada, z ramieniem siły w miejscu kontaktu.
    const od = cialo === 0 ? P.plyty?.odgiecia : null;
    const ile = nk + (od ? od.n : 0);
    for (let a = 0; a < ile; a++) {
      let s;
      if (a < nk) {
        s = wP[a];
        if (P.cialoPunktu(s) !== cialo) continue;
        this._wRamie(P, XP, s, _p);
      } else {
        const o = od.lista[a - nk], w = P.plyty.M.wezel[od.zawias[o] / 3];
        if (od.kat[o] <= 0 || w < 0 || mP.indeksCiala(w) !== 0) continue;
        s = P.pk.nProbek + w;
        _p[0] = od.brzeg[o * 3]; _p[1] = od.brzeg[o * 3 + 1]; _p[2] = od.brzeg[o * 3 + 2];
      }
      if (!(_p[0] === _p[0])) continue;
      mP.zRamy(_p[0], _p[1], _p[2], _m);
      mQ.doRamy(_m[0], _m[1], _m[2], _m);          // punkt P w ramie M okrętu Q
      // szybkie odrzucenie: poza mapą Q (z zapasem na wgniecenie Q), potem kolumna mapy pod punktem: ponad pokładem /
      // pod dnem albo nad pustą komórką dalej od bryły niż zapas — bez zapytania o węzły Q (`przedfiltr`)
      if (!przedfiltr(V, _m[0], _m[1], _m[2])) continue;
      // węzły Q wokół punktu: lokalne przemieszczenie (u) i druga strona styku
      // promień rośnie (× 2, × 4), gdy wokół punktu nie ma węzła Q: szkielet Bellatora (1639 węzłów) i siatki rzadsze mają
      // węzły dalej niż 18 j. od powierzchni — bez węzłów Q cały zgniot spadał na P bez względu na podział klas (12-09)
      let ux = 0, uy = 0, uz = 0, sw = 0, nw = 0;
      if (SW === null) SW = Q.siatkaKroku(XQ, this._krokId);
      // węzły ciała głównego Q w kuli R — siatka węzłów na bieżących pozycjach (`siatkaWezlow.js`; ten sam zbiór
      // i ta sama kolejność co dawne zapytanie indeksu punktów, bez przeglądu próbek i nadmiaru)
      for (let proba = 0, R = R0; proba < 3 && nw === 0; proba++, R *= 2) {
      this.stat.zapytania++;
      const nq = SW.zapytaj(XQ, _m[0], _m[1], _m[2], R);
      this.stat.wezlyQ += nq;
      const wQ = SW.wynik;
      for (let b = 0; b < nq; b++) {
        const k = wQ[b];
        const xk = XQ[k * 3];
        const ex = xk - _m[0], ey = XQ[k * 3 + 1] - _m[1], ez = XQ[k * 3 + 2] - _m[2];
        const e2 = ex * ex + ey * ey + ez * ez;
        const w = 1 / (e2 + 16);
        ux += w * (xk - P0Q[k * 3]); uy += w * (XQ[k * 3 + 1] - P0Q[k * 3 + 1]); uz += w * (XQ[k * 3 + 2] - P0Q[k * 3 + 2]);
        sw += w;
        // KQ najbliższych (wstawianie po wadze)
        let pos = Math.min(nw, KQ - 1);
        if (nw < KQ || w > kwag[KQ - 1]) {
          if (nw < KQ) pos = nw;
          while (pos > 0 && kwag[pos - 1] < w) { kwez[pos] = kwez[pos - 1]; kwag[pos] = kwag[pos - 1]; pos--; }
          kwez[pos] = k; kwag[pos] = w;
          nw = Math.min(KQ, nw + 1);
        }
      }
      }
      let rx = _m[0], ry = _m[1], rz = _m[2];
      if (sw > 0) { rx -= ux / sw; ry -= uy / sw; rz -= uz / sw; }
      // bryła spoczynkowa Q: kolumna mapy pod punktem
      const ix = Math.round((rx - mapa.x0) / cell), iy = Math.round((ry - mapa.y0) / cell);
      if (ix < 0 || iy < 0 || ix >= mapa.W || iy >= mapa.H) continue;
      const c = iy * mapa.W + ix, top = mapa.top[c];
      if (!Number.isFinite(top)) continue;
      const bot = mapa.bot[c];
      if (rz >= top || rz <= bot) continue;
      // najbliższe wyjście: góra, dół, brzeg w poziomie
      let d = top - rz, nx = 0, ny = 0, nz = 1, sc = ocena(d, 0, 0, 1);
      { const dd = rz - bot, ss = ocena(dd, 0, 0, -1); if (ss < sc) { d = dd; nz = -1; sc = ss; } }
      {
        const dxy = V.dist[c] * cell;
        const src = V.zrodlo[c], sx = src % mapa.W, sy = (src - sx) / mapa.W;
        const hx = sx - ix, hy = sy - iy, hl = Math.sqrt(hx * hx + hy * hy) || 1;
        const ss = ocena(dxy, hx / hl, hy / hl, 0);
        if (ss < sc) { d = dxy; nx = hx / hl; ny = hy / hl; nz = 0; sc = ss; }
      }
      if (this.n >= this._limit) return;
      // normalna świata (rama Q → świat); konwencja „od B do A”: punkt A wypychany wzdłuż +n, punkt B wzdłuż −n
      const wx = RQ[0] * nx + RQ[1] * ny + RQ[2] * nz, wy = RQ[3] * nx + RQ[4] * ny + RQ[5] * nz, wz = RQ[6] * nx + RQ[7] * ny + RQ[8] * nz;
      if (nw === 0) this.stat.ciszaQ++;           // kontakt bez węzłów ciała głównego Q w promieniu (pomiar „ducha”)
      const sg = ktoryP === 0 ? 1 : -1;
      const i = this.n++;
      this.kP[i] = ktoryP; this.kS[i] = s; this.kD[i] = d;
      this.kN[i * 3] = wx * sg; this.kN[i * 3 + 1] = wy * sg; this.kN[i * 3 + 2] = wz * sg;
      for (let q = 0; q < KQ; q++) { this.kQw[i * KQ + q] = q < nw ? kwez[q] : -1; this.kQg[i * KQ + q] = q < nw ? kwag[q] : 0; }
      if (a < nk) P.pozycja(s, _p);
      else mP.zRamy(_p[0], _p[1], _p[2], _p);
      this.kX[i * 3] = _p[0]; this.kX[i * 3 + 1] = _p[1]; this.kX[i * 3 + 2] = _p[2];
    }
  }

  /**
   * Kandydaci P do styku z Q (rama M okrętu P) → `this._kand`, zwraca liczbę. Te same punkty i w tej samej kolejności,
   * co `IndeksStyku.zapytaj(pudło, zapas)`, BEZ komórek indeksu, których żaden punkt nie przejdzie filtra wstępnego
   * `_zbierz` (poza mapą Q z zapasem, nad wierzchem / pod dnem wszystkich kolumn zajętych w oknie, a kolumny puste okna
   * dalej od bryły niż zapas). Punkt komórki leży najwyżej pół przekątnej komórki + dP od jej środka (dP — największe
   * przemieszczenie węzła ciała głównego od przebudowy indeksu; węzły dalej są w nadmiarze, sprawdzanym punkt po punkcie).
   * Pomiar 12-09: 23–26 tys. kandydatów na krok zgniotu trzech okrętów, z czego filtr wstępny przepuszczał 4–7 tys.
   */
  _kandydaci(P, Q, minX, minY, minZ, maxX, maxY, maxZ, zapas, dP) {
    const ind = P.indeks, c = ind.cell, mP = P.model, mQ = Q.model, V = this._objQ(Q), mapa = V.mapa, cm = mapa.cell;
    const zap = STROJ_OKRETOW.zapasWstepny;
    const ix0 = Math.max(0, Math.floor((minX - zapas - ind.x0) / c)), ix1 = Math.min(ind.W - 1, Math.floor((maxX + zapas - ind.x0) / c));
    const iy0 = Math.max(0, Math.floor((minY - zapas - ind.y0) / c)), iy1 = Math.min(ind.H - 1, Math.floor((maxY + zapas - ind.y0) / c));
    const iz0 = Math.max(0, Math.floor((minZ - zapas - ind.z0) / c)), iz1 = Math.min(ind.D - 1, Math.floor((maxZ + zapas - ind.z0) / c));
    // promień komórki: pół przekątnej + przemieszczenie + 6 j. zapasu; okno kolumn musi objąć ±(r / komórka mapy + 1)
    const r = c * 0.8660254037844386 + dP + 6;
    const okno = r / cm + 1 <= OKNO_FILTRA;
    const mx0 = mapa.x0 - zap - r, my0 = mapa.y0 - zap - r, mx1 = mapa.x0 + mapa.W * cm + zap + r, my1 = mapa.y0 + mapa.H * cm + zap + r;
    const st = ind.start, li = ind.lista, wNad = ind.wNad, nNad = ind.nNad;
    // złożenie P → Q jednym przekształceniem (filtr ma zapas — różnica zaokrągleń bez znaczenia):
    // q = RQᵀ (posP + RP (p + shP) − posQ) − shQ = A p + t
    const T = this._MPQ, rP = mP.ramaM, rQ = mQ.ramaM, RP = rP.R, RQ = rQ.R;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) T[i * 4 + j] = RQ[i] * RP[j] + RQ[3 + i] * RP[3 + j] + RQ[6 + i] * RP[6 + j];
    {
      const wx = rP.pos[0] + RP[0] * rP.sh[0] + RP[1] * rP.sh[1] + RP[2] * rP.sh[2] - rQ.pos[0];
      const wy = rP.pos[1] + RP[3] * rP.sh[0] + RP[4] * rP.sh[1] + RP[5] * rP.sh[2] - rQ.pos[1];
      const wz = rP.pos[2] + RP[6] * rP.sh[0] + RP[7] * rP.sh[1] + RP[8] * rP.sh[2] - rQ.pos[2];
      for (let i = 0; i < 3; i++) T[i * 4 + 3] = RQ[i] * wx + RQ[3 + i] * wy + RQ[6 + i] * wz - rQ.sh[i];
    }
    let n = 0, odrz = 0, przejrz = 0;
    if (ix0 <= ix1 && iy0 <= iy1 && iz0 <= iz1) for (let iz = iz0; iz <= iz1; iz++) for (let iy = iy0; iy <= iy1; iy++) {
      const wiersz = (iz * ind.H + iy) * ind.W;
      for (let ix = ix0; ix <= ix1; ix++) {
        const a = st[wiersz + ix], b = st[wiersz + ix + 1];
        if (b <= a) continue;
        przejrz++;
        // środek komórki: rama M okrętu P → świat → rama M okrętu Q
        const px = ind.x0 + (ix + 0.5) * c, py = ind.y0 + (iy + 0.5) * c, pz = ind.z0 + (iz + 0.5) * c;
        const qx = T[0] * px + T[1] * py + T[2] * pz + T[3], qy = T[4] * px + T[5] * py + T[6] * pz + T[7], qz = T[8] * px + T[9] * py + T[10] * pz + T[11];
        let precz = qx < mx0 || qy < my0 || qx > mx1 || qy > my1;
        if (!precz && okno) {
          const jx = Math.round((qx - mapa.x0) / cm), jy = Math.round((qy - mapa.y0) / cm);
          if (jx - OKNO_FILTRA >= 0 && jy - OKNO_FILTRA >= 0 && jx + OKNO_FILTRA < mapa.W && jy + OKNO_FILTRA < mapa.H) {
            const k0 = jy * mapa.W + jx;
            precz = (qz - r > V.topO[k0] + zap || qz + r < V.botO[k0] - zap) && V.pustyO[k0] * cm > zap;
          }
        }
        if (precz) { odrz++; continue; }
        if (n + (b - a) > this._kand.length) { const nw = new Int32Array(Math.max(this._kand.length * 2, n + (b - a))); nw.set(this._kand.subarray(0, n)); this._kand = nw; }
        if (nNad) { for (let q = a; q < b; q++) { const i = li[q]; if (!wNad[i]) this._kand[n++] = i; } }
        else for (let q = a; q < b; q++) this._kand[n++] = li[q];
      }
    }
    if (nNad) {
      const Pn = ind.posNad, ax = minX - zapas, ay = minY - zapas, az = minZ - zapas, bx = maxX + zapas, by = maxY + zapas, bz = maxZ + zapas;
      if (n + nNad > this._kand.length) { const nw = new Int32Array(n + nNad + 256); nw.set(this._kand.subarray(0, n)); this._kand = nw; }
      for (let q = 0; q < nNad; q++) {
        const i = ind.nad[q], x = Pn[i * 3], y = Pn[i * 3 + 1], z = Pn[i * 3 + 2];
        if (x >= ax && x <= bx && y >= ay && y <= by && z >= az && z <= bz) this._kand[n++] = i;
      }
    }
    this.stat.komorkiOdrzucone += odrz; this.stat.komorkiPrzejrzane += przejrz;
    return n;
  }

  /** Krok styku po krokach silnika obu okrętów. XA, XB — węzły w ramach M z końca poprzedniego kroku. */
  krok(dt, prawo, XA, XB, krokId = -1) {
    const t0 = performance.now();
    const A = this.A, B = this.B, mA = A.model, mB = B.model, D = mA.D;
    this.n = 0; this.nSladow = 0; this.odcz[0] = -1; this.stat.kandydaci = 0; this.stat.zapytania = 0; this.stat.wezlyQ = 0;
    this.stat.komorkiOdrzucone = 0; this.stat.komorkiPrzejrzane = 0; this.stat.ciszaQ = 0;
    this._odswiezBryle(0); this._odswiezBryle(1);
    const bA = mA.bodies[0], bB = mB.bodies[0];
    // sfery ciał głównych
    const dx = bA.pos.x - bB.pos.x, dy = bA.pos.y - bB.pos.y, dz = bA.pos.z - bB.pos.z;
    const rs = bA.radius + bB.radius + 40 + (A.plyty?.odgiecia.zapas || 0) + (B.plyty?.odgiecia.zapas || 0);
    if (dx * dx + dy * dy + dz * dz > rs * rs) {
      this._krokId = krokId; this.stat.pekniete = 0;
      this._styczCzesci(dt, prawo, XA, XB);
      this._koniec(t0); return 0;
    }
    // przemieszczenie od przebudowy indeksu i siatka węzłów — raz na okręt na krok (`krokId` z ScenaSzkieletu; bez
    // niego liczone przy każdym wywołaniu, jak dawniej)
    const dA = A.przemieszczenieKroku(XA, krokId), dB = B.przemieszczenieKroku(XB, krokId);
    this._krokId = krokId;          // siatki węzłów budują się leniwie (`_zbierz`: pierwszy punkt po filtrze wstępnym)
    this._zbierz(A, XA, B, XB, 0, dA, dB);
    this._zbierz(B, XB, A, XA, 1, dB, dA);
    const n = this.n;
    this.stat.kontakty = n;
    this.stat.pekniete = 0;
    if (n > 0) this._rozwiaz(dt, prawo, bA, bB, 0, 0, 0, n, true, false);
    this._styczCzesci(dt, prawo, XA, XB);
    this._koniec(t0);
    return n;
  }

  /**
   * Rozwiązanie grupy kontaktów [n0, n1) między ciałem bA okrętu A (indeks ciała cA) i bB okrętu B (cB): prawo okręt ↔
   * okręt (impuls do granicy zgniotu pary, nadmiar — zgniot z podziałem wg masy i twardości, pęd zgniotu z wgryzaniem).
   * `glowne` — ciała główne (ujście do drgań kadłubów, statystyka udziału); `bezZgniotu` — drobna część: sam impuls.
   */
  _rozwiaz(dt, prawo, bA, bB, cA, cB, n0, n1, glowne, bezZgniotu) {
    const A = this.A, B = this.B, mA = A.model, mB = B.model, D = mA.D;
    const uj = glowne ? this.ujscie : null;
    const { crushStrength, armor, massPerArea, restitution, kosz } = prawo;
    // grupa: środek, normalna (Σ n·d), najgłębszy
    let cx = 0, cy = 0, cz = 0, nx = 0, ny = 0, nz = 0, dmax = 0;
    for (let i = n0; i < n1; i++) {
      cx += this.kX[i * 3]; cy += this.kX[i * 3 + 1]; cz += this.kX[i * 3 + 2];
      const d = this.kD[i];
      nx += this.kN[i * 3] * d; ny += this.kN[i * 3 + 1] * d; nz += this.kN[i * 3 + 2] * d;
      if (d > dmax) dmax = d;
    }
    const nn = n1 - n0;
    cx /= nn; cy /= nn; cz /= nn;
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (nl < 1e-9) return;
    nx /= nl; ny /= nl; nz /= nl;
    // prędkości obu ciał w środku styku; zbliżanie = −(vA − vB)·n
    const rax = cx - bA.pos.x, ray = cy - bA.pos.y, raz = cz - bA.pos.z, rbx = cx - bB.pos.x, rby = cy - bB.pos.y, rbz = cz - bB.pos.z;
    const wa = bA.angVel, wb = bB.angVel;
    const vax = bA.vel.x + wa.y * raz - wa.z * ray, vay = bA.vel.y + wa.z * rax - wa.x * raz, vaz = bA.vel.z + wa.x * ray - wa.y * rax;
    const vbx = bB.vel.x + wb.y * rbz - wb.z * rby, vby = bB.vel.y + wb.z * rbx - wb.x * rbz, vbz = bB.vel.z + wb.x * rby - wb.y * rbx;
    const approach = -((vax - vbx) * nx + (vay - vby) * ny + (vaz - vbz) * nz);
    if (!bezZgniotu) {      // drobne części nie brzmią
      const O = this.odcz, zbl = Math.max(0, approach);
      if (zbl > O[0]) {
        const ux = vax - vbx + approach * nx, uy = vay - vby + approach * ny, uz = vaz - vbz + approach * nz;
        O[0] = zbl; O[1] = Math.sqrt(ux * ux + uy * uy + uz * uz); O[2] = cx; O[3] = cy; O[4] = cz; O[5] = bA.mass; O[6] = bB.mass;
      }
    }
    const invA = 1 / bA.mass, invB = 1 / bB.mass;
    // front: kosze w poprzek normalnej (poziomo)
    let tx = -ny, ty = nx;
    const tl = Math.sqrt(tx * tx + ty * ty);
    if (tl < 0.3) { tx = 1; ty = 0; } else { tx /= tl; ty /= tl; }
    this.kosze.clear();
    for (let i = n0; i < n1; i++) this.kosze.add(Math.floor((this.kX[i * 3] * tx + this.kX[i * 3 + 1] * ty) / kosz));
    const front = this.kosze.size * kosz;
    // TWARDOŚĆ okrętów (rejestr `modele.js`): pancerz zderzeń = pancerz prawa × twardość; granica zgniotu z MNIEJSZEGO
    // pancerza pary (jak gra, `_contactV2`)
    // „kruche” (`twardoscPary` > 0): obie twardości przez max(1, słabsza / twardoscPary); podział zgniotu (stosunek
    // pancerzy) zostaje, spada granica sprężysta pary dwóch twardych okrętów. Dzielnik 1 — liczby jak dawniej.
    const tA = mA.twardosc || 1, tB = mB.twardosc || 1, tP = this.twardoscPary;
    const kP = tP > 0 ? Math.max(1, Math.min(tA, tB) / tP) : 1;
    const pA = armor * tA / kP, pB = armor * tB / kP;
    // WGRYZANIE (12-10, decyzja sesji prowadzącej): granica zgniotu PARY × mnożnik prawa (`PRAWO_WGRYZANIA`, scena)
    const wg = this.wgryzanie;
    const jYield = bezZgniotu ? Infinity : crushStrength * Math.min(pA, pB) * massPerArea * front * dt * (wg !== null ? wg.mnoznikGranicy : 1);
    let zgniot = false, j = 0, denom = invA + invB;
    if (approach > 0) {
      const katA = this._kat(D, bA, rax, ray, raz, nx, ny, nz), katB = this._kat(D, bB, rbx, rby, rbz, nx, ny, nz);
      denom = invA + katA + invB + katB;
      // sprężystość (przełącznik sceny): restytucja zależna od prędkości zbliżania — przy małej okręty się odbijają
      const e = this.restytucja !== null ? this.restytucja(approach) : restitution;
      const jReq = (1 + e) * approach / denom;
      if (jReq <= jYield) j = jReq; else { j = jYield; zgniot = true; }
      D._applyImpulse(bA, rax, ray, raz, nx * j, ny * j, nz * j, invA);
      D._applyImpulse(bB, rbx, rby, rbz, -nx * j, -ny * j, -nz * j, invB);
      if (uj !== null) { uj(0, cx, cy, cz, nx * j, ny * j, nz * j); uj(1, cx, cy, cz, -nx * j, -ny * j, -nz * j); }
      D.wake(bA, D.config.wakeHoldFrames); D.wake(bB, D.config.wakeHoldFrames);
      this.stat.impuls += j;
    }
    if (!zgniot) {
      // rozsuwanie zanurzenia IMPULSEM (prędkość rozsuwania z głębokości ponad luz, z sufitem; ± — pęd zachowany),
      // nie korektą położenia: teleport położeń pchał parę okrętów co krok na zmianę w jedną i drugą stronę (drżenie)
      const nad = dmax - STROJ_OKRETOW.luz;
      if (nad > 0 && approach > -STROJ_OKRETOW.vRozsuw) {
        const vb = Math.min(STROJ_OKRETOW.vRozsuw, STROJ_OKRETOW.beta * nad / dt) - Math.max(0, -approach);
        if (vb > 0) {
          const jb = vb / denom;
          D._applyImpulse(bA, rax, ray, raz, nx * jb, ny * jb, nz * jb, invA);
          D._applyImpulse(bB, rbx, rby, rbz, -nx * jb, -ny * jb, -nz * jb, invB);
          if (uj !== null) { uj(0, cx, cy, cz, nx * jb, ny * jb, nz * jb); uj(1, cx, cy, cz, -nx * jb, -ny * jb, -nz * jb); }
        }
      }
      return;
    }
    this.stat.krokiZgniotu++;
    // pęd zgniotu: suma λ/dt kontaktów zatrzymuje najwyżej zbliżanie, które zostało po impulsie granicznym (bez
    // przestrzału — niezależne kontakty sumowały pęd ponad potrzebę i para okrętów odskakiwała, drżąc)
    // PODZIAŁ ZGNIOTU jak w grze (`_contactV2`): waga strony ∝ (masa drugiej / suma)^0,65 / pancerz² — twardszy
    // i cięższy okręt prawie się nie gniecie (Atlas twardość 4 / 1,6 mln vs Bellator 0,6 / 0,22 mln: Atlas ~0,6% zgniotu)
    const bias = D.config.crushMassBias ?? 0.65, mSum = bA.mass + bB.mass;
    const wgA = Math.pow(bB.mass / mSum, bias) / (pA * pA), wgB = Math.pow(bA.mass / mSum, bias) / (pB * pB);
    const udz = this._udzial;
    udz[0] = wgA / (wgA + wgB); udz[1] = wgB / (wgA + wgB);
    if (glowne) this.stat.udzialA = udz[0];
    const lamy = this._lamy && this._lamy.length >= n1 ? this._lamy : (this._lamy = new Float64Array(Math.max(n1, 256)));
    let sumJ = 0;
    for (let i = n0; i < n1; i++) {
      const P = this.kP[i] === 0 ? A : B, Q = this.kP[i] === 0 ? B : A, mQ = Q.model;
      const sP = udz[this.kP[i]], sQ = udz[1 - this.kP[i]];
      let gs = 0, Wq = 0;
      for (let k = 0; k < KQ; k++) gs += this.kQg[i * KQ + k];
      if (gs > 0) for (let k = 0; k < KQ; k++) { const w = this.kQw[i * KQ + k]; if (w < 0) continue; const g = this.kQg[i * KQ + k] / gs; Wq += g * g * mQ.invMass(w); }
      const Wp = P.wagaEfektywna(this.kS[i]);
      // bez węzłów Q (punkt daleko od szkieletu Q) strona Q liczy się jak P — inaczej cały zgniot szedł w P
      const W = sP * Wp + sQ * (Wq > 0 ? Wq : Wp);
      lamy[i] = W > 0 ? this.kD[i] / W : 0;
      // pęd zgniotu: λ bez udziałów (ta sama miara co przed podziałem — droga · masa efektywna pary)
      sumJ += (Wp + Wq > 0 ? this.kD[i] / (Wp + Wq) : 0) / dt;
    }
    // WGRYZANIE: pęd zgniotu wyrównuje prędkości ze STAŁĄ CZASOWĄ τ (udział w kroku 1 − e^(−dt/τ)) — cel dogania dziób
    // wykładniczo jak w solverze 2D, niezależnie od kroku fizyki; pchanie (null) — całe zbliżanie w jednym kroku
    const jPotrzeba = Math.max(0, approach - j * denom) / denom * (wg !== null ? 1 - Math.exp(-dt / wg.tau) : 1);
    const skalaPedu = sumJ > jPotrzeba ? jPotrzeba / sumJ : 1;
    // zgniot: każdy kontakt — punkt P wypchnięty z Q, węzły Q wokół punktu cofnięte; przemieszczenia na węzły obu stron
    for (let i = n0; i < n1; i++) {
      const P = this.kP[i] === 0 ? A : B, Q = this.kP[i] === 0 ? B : A;
      const s = this.kS[i];
      const sg = this.kP[i] === 0 ? 1 : -1;
      const ux = this.kN[i * 3] * sg, uy = this.kN[i * 3 + 1] * sg, uz = this.kN[i * 3 + 2] * sg;   // kierunek wypchnięcia punktu P
      // druga strona: węzły Q wokół punktu (wagi znormalizowane)
      const mQ = Q.model;
      let gs = 0;
      for (let k = 0; k < KQ; k++) gs += this.kQg[i * KQ + k];
      const lamW = lamy[i];
      if (!(lamW > 0)) continue;
      const zP = this._zb[this.kP[i]], zQ = this._zb[1 - this.kP[i]];
      const sP = udz[this.kP[i]], sQ = udz[1 - this.kP[i]];
      let lam = sP * lamW;                          // strona P (przesunięcia węzłów P)
      { // punkt P na swoje węzły (wagi przypięcia × 1/m) — do zbiórki
        const pk = P.pk, K = pk.K, mP = P.model;
        for (let k = 0; k < K; k++) {
          const w = pk.wez[s * K + k]; if (w < 0) continue;
          const f = pk.wag[s * K + k] * mP.invMass(w) * lam;
          if (f !== 0) zbierz(zP, w, ux * f, uy * f, uz * f);
        }
      }
      // pęd zgniotu (λ/dt wzdłuż wypchnięcia, λ pary bez udziałów) wprost w ciała sztywne obu okrętów, w punkcie styku
      const Wpp = P.wagaEfektywna(s);
      let Wqq = 0; if (gs > 0) for (let k = 0; k < KQ; k++) { const w = this.kQw[i * KQ + k]; if (w < 0) continue; const g = this.kQg[i * KQ + k] / gs; Wqq += g * g * mQ.invMass(w); }
      const jp = (Wpp + Wqq > 0 ? this.kD[i] / (Wpp + Wqq) : 0) / dt * skalaPedu, px = this.kX[i * 3], py = this.kX[i * 3 + 1], pz = this.kX[i * 3 + 2];
      const bP = this.kP[i] === 0 ? bA : bB, bQ = this.kP[i] === 0 ? bB : bA;
      D._applyImpulse(bP, px - bP.pos.x, py - bP.pos.y, pz - bP.pos.z, ux * jp, uy * jp, uz * jp, 1 / bP.mass);
      D._applyImpulse(bQ, px - bQ.pos.x, py - bQ.pos.y, pz - bQ.pos.z, -ux * jp, -uy * jp, -uz * jp, 1 / bQ.mass);
      if (uj !== null) { const kp = this.kP[i]; uj(kp, px, py, pz, ux * jp, uy * jp, uz * jp); uj(1 - kp, px, py, pz, -ux * jp, -uy * jp, -uz * jp); }
      if (gs > 0) for (let k = 0; k < KQ; k++) {
        const w = this.kQw[i * KQ + k]; if (w < 0) continue;
        const f = (this.kQg[i * KQ + k] / gs) * mQ.invMass(w) * sQ * lamW;
        zbierz(zQ, w, -ux * f, -uy * f, -uz * f);
      }
      this.stat.zgniecione++;
      if (this.nSladow < 96 && (i & 3) === 0) {
        // iskry z UDERZONEGO kadłuba (ten, który bierze więcej zgniotu): na zewnątrz niego wzdłuż normalnej (n — od B
        // do A), baza — prędkość jego punktu, względna — drugi kadłub względem niego
        const o = this.nSladow * SLAD, kx = this.kX[i * 3], ky = this.kX[i * 3 + 1], kz = this.kX[i * 3 + 2];
        // względna — ruch ŚRODKÓW MAS (skąd przyszedł taranujący), nie punktu: po uderzeniu cel się obraca i punkt styku
        // ślizga się w bok, a snop ma iść tam, skąd przyjechał drugi okręt; baza — prędkość punktu (dziedziczenie)
        const rvx = bA.vel.x - bB.vel.x, rvy = bA.vel.y - bB.vel.y, rvz = bA.vel.z - bB.vel.z;
        if (udz[1] >= udz[0]) zapiszSlad(this.slady, o, kx, ky, kz, nx, ny, vbx, vby, vbz, rvx, rvy, rvz, nz);
        else zapiszSlad(this.slady, o, kx, ky, kz, -nx, -ny, vax, vay, vaz, -rvx, -rvy, -rvz, -nz);
        this.nSladow++;
      }
    }
    // zbiórki obu okrętów: sufit kroku = stała + udział drogi zbliżania w kroku
    const sufit = STROJ_OKRETOW.zgniotKrok + Math.max(0, approach) * dt * STROJ_OKRETOW.zgniotDroga;
    this.stat.pekniete += naloz(this._zb[0], mA, sufit, cA) + naloz(this._zb[1], mB, sufit, cB);
  }

  /**
   * CZĘŚCI ↔ OKRĘT (12-10, decyzja sesji prowadzącej): punkty powierzchni odciętych ciał okrętu X (ciało ≠ 0, np. połowa
   * celu po taranie) wobec bryły CIAŁA GŁÓWNEGO okrętu Y — każda część osobną grupą kontaktów, to samo prawo co okręt ↔
   * okręt (`_rozwiaz`: impuls i pęd zgniotu na część — jej masa i bezwładność — i na ciało główne Y, zgniot z podziałem wg
   * masy i twardości). Część poniżej `CZESC_BEZ_ZGNIOTU` węzłów — sam impuls. Idzie PO grupie ciał głównych.
   * Poza zakresem: część ↔ część różnych okrętów, punkty Y w bryle części (wersja dwustronna).
   */
  _styczCzesci(dt, prawo, XA, XB) {
    this.stat.kontaktyCzesci = 0; this.stat.czesci = 0;
    this._limit = this.kP.length;
    for (let strona = 0; strona < 2; strona++) {
      const P = strona === 0 ? this.A : this.B, Q = strona === 0 ? this.B : this.A, mP = P.model;
      if (mP.bodies.length < 2) continue;
      const c = this._listyCzesci(P, strona), bQ = Q.model.bodies[0];
      if (!bQ || bQ.dead) continue;
      for (let j = 0; j < c.ciala.length; j++) {
        const bi = c.ciala[j], b = mP.bodies[bi];
        if (!b || b.dead || b.activeNodes <= 0) continue;
        const dx = b.pos.x - bQ.pos.x, dy = b.pos.y - bQ.pos.y, dz = b.pos.z - bQ.pos.z, rs = b.radius + bQ.radius + 40;
        if (dx * dx + dy * dy + dz * dz > rs * rs) continue;
        const n0 = this.n, L = c.listy[j];
        this._zbierz(P, strona === 0 ? XA : XB, Q, strona === 0 ? XB : XA, strona, 0, 0, bi, L, L.length);
        const n1 = this.n;
        if (n1 === n0) continue;
        this.stat.czesci++; this.stat.kontaktyCzesci += n1 - n0;
        const bez = b.activeNodes < CZESC_BEZ_ZGNIOTU;
        if (strona === 0) this._rozwiaz(dt, prawo, b, bQ, bi, 0, n0, n1, false, bez);
        else this._rozwiaz(dt, prawo, bQ, b, 0, bi, n0, n1, false, bez);
      }
    }
    this._limit = LIMIT_GLOWNYCH;
  }

  /**
   * BRYŁA CIAŁA GŁÓWNEGO PO ROZPADZIE (12-10, „duch” odciętej połowy): mapa pierwotna obejmowała miejsce po częściach,
   * które odeszły — kontakty bez węzłów ciała głównego w promieniu (pomiar `stat.ciszaQ`: 1500 j/s 72% kontaktów po
   * podziale) pchały ciało główne przez pustkę. Gdy ciało główne straci ≥ 3% węzłów od ostatniej przebudowy: kopia mapy
   * z komórkami w `PROMIEN_BRYLY` od spoczynkowych pozycji węzłów ciała głównego, pole odległości od nowa. Do pierwszej
   * straty — mapa pierwotna (bez zmian w zachowaniu).
   */
  _odswiezBryle(strona) {
    // stan na OKRĘCIE (`StykSzkieletu`), wspólny dla wszystkich par z jego udziałem — bryła liczona raz na okręt
    const S = strona === 0 ? this.A : this.B, m = S.model, V0 = this._obj0[strona];
    const st = S._brylaGlowna || (S._brylaGlowna = { wer: -1, glowne: -1, V0, V: V0 });
    if (st.wer !== m.wersjaCial) { st.wer = m.wersjaCial; this._przebudujBryle(st, m, S.oczko); }
    this.objetosc[strona] = st.V;
  }

  _przebudujBryle(st, m, oczko) {
    const b0 = m.bodies[0], g = b0 && !b0.dead ? b0.activeNodes : 0;
    if (st.glowne < 0 && g >= m.n) { st.glowne = g; return; }
    if (st.glowne >= 0 && Math.abs(g - st.glowne) < PROG_BRYLY * m.n) return;
    st.glowne = g;
    const V0 = st.V0, M0 = V0.mapa, W = M0.W, H = M0.H, cell = M0.cell, P0 = m.P0;
    const zyje = new Uint8Array(W * H), r = PROMIEN_BRYLY * oczko / cell, r2 = r * r;
    for (let k = 0; k < m.n; k++) {
      if (m.indeksCiala(k) !== 0) continue;
      const fx = (P0[k * 3] - M0.x0) / cell, fy = (P0[k * 3 + 1] - M0.y0) / cell;
      const x0 = Math.max(0, Math.ceil(fx - r)), x1 = Math.min(W - 1, Math.floor(fx + r));
      const y0 = Math.max(0, Math.ceil(fy - r)), y1 = Math.min(H - 1, Math.floor(fy + r));
      for (let jy = y0; jy <= y1; jy++) for (let jx = x0; jx <= x1; jx++) if ((jx - fx) * (jx - fx) + (jy - fy) * (jy - fy) <= r2) zyje[jy * W + jx] = 1;
    }
    const top = M0.top.slice(), bot = M0.bot.slice();
    for (let c = 0; c < W * H; c++) if (!zyje[c]) { top[c] = NaN; bot[c] = NaN; }
    st.V = objetoscZMapy({ ...M0, top, bot });
  }

  /** Punkty styku okrętu P podzielone na ciała ≠ 0 (przeliczane, gdy model zmieni ciała — `wersjaCial`). */
  _listyCzesci(P, strona) {
    const c = this._czesci[strona], m = P.model;
    if (c.wer === m.wersjaCial) return c;
    c.wer = m.wersjaCial; c.ciala.length = 0; c.listy.length = 0;
    const N = P.pk.off.length / 3, kub = new Map();
    for (let s = 0; s < N; s++) {
      const bi = P.cialoPunktu(s);
      if (bi <= 0) continue;
      let l = kub.get(bi); if (!l) kub.set(bi, (l = []));
      l.push(s);
    }
    for (const [bi, l] of [...kub.entries()].sort((a, b) => a[0] - b[0])) { c.ciala.push(bi); c.listy.push(Int32Array.from(l)); }
    return c;
  }

  _kat(D, body, rx, ry, rz, nx, ny, nz) {
    const tqx = ry * nz - rz * ny, tqy = rz * nx - rx * nz, tqz = rx * ny - ry * nx;
    D._invInertiaWorld(body, D._refreshRot(body), tqx, tqy, tqz, _iv);
    return (_iv.y * rz - _iv.z * ry) * nx + (_iv.z * rx - _iv.x * rz) * ny + (_iv.x * ry - _iv.y * rx) * nz;
  }
  _koniec(t0) {
    const dt = performance.now() - t0;
    this.stat.czasMs += dt; this.stat.kroki++; this.stat.ostatniMs = dt;
    if (dt > this.stat.czasMaxMs) this.stat.czasMaxMs = dt;
  }
}
