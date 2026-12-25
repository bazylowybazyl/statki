// Demo „okręt na szkielecie z płytami” — STYK TARANU z okrętem na szkielecie: PRAWO KONTAKTU v2 GRY na powierzchni
// (wariant c+ próby, `.tmp/szkielet-fizyka/lib/styk.mjs` kontaktyGranica), z indeksem przestrzennym punktów.
//
// Impuls sprężysty na SZTYWNE ciało celu do granicy plastyczności frontu, nadmiar → zgniot węzłów w punktach styku
// (węzeł jedzie z frontem, pęd z taranu). Granica jak w silniku (`_contactV2`): siła graniczna na jednostkę szerokości
// frontu = crushStrength · pancerz · massPerArea; front = kosze 15 j. w poprzek normalnej (poziomo).
// Różnice wobec próby: taran to bryła z kilku pudeł z kursem i obrotem (impuls z ramieniem), kandydaci z indeksu
// (`IndeksStyku`) zamiast pełnego przeglądu, punkty odłamów (ciała ≠ główne) — przegląd pełny tylko ich.
import { IndeksStyku } from './indeksStyku.js';
import { SiatkaWezlow } from './siatkaWezlow.js';
import { SLAD, zapiszSlad } from '../obraz/iskryFizyka.js';

const _p = [0, 0, 0], _o = [0, 0, 0], _vt = [0, 0, 0], _iv = { x: 0, y: 0, z: 0 };
const _w = { d: 0, nx: 0, ny: 0, nz: 0 };

/** Przemieszczenie węzłów [j.], po którym indeks punktów buduje się od nowa z bieżących pozycji. */
export const PRZEBUDOWA_J = 8;
/** Punkty w nadmiarze indeksu (przegląd liniowy w zapytaniu), po których indeks buduje się od nowa (najmniej). */
export const STROJ_INDEKSU = { nadmiarMaks: 1500, udzialMaks: 0.08 };
/** Gałąź sprężysta: udział wniknięcia korygowany w kroku i sufit korekty [j.]. */
export const STROJ_STYKU = { korektaUdzial: 0.35, korektaMaks: 2 };

export const PRAWO_BELLATORA = Object.freeze({ crushStrength: 300000, armor: 3, massPerArea: 1.19, restitution: 0.05, kosz: 15 });

export class StykSzkieletu {
  /** @param model ModelSilnik, @param pk punkty styku (`punktyStyku`), @param oczko ile razy rzadsze siatki (`oczkoModelu`) */
  constructor(model, pk, oczko = 1) {
    this.model = model; this.pk = pk; this.oczko = oczko;
    this.plyty = null;
    this.indeks = new IndeksStyku(pk.rest, pk.n, 16 * oczko);
    this.kand = new Int32Array(1024); this.nKand = 0;
    this.obce = new Int32Array(0); this._werObcych = -1;
    this._brylaGlowna = null;   // bryła ciała głównego po rozpadzie (`StykOkretow._odswiezBryle`, wspólna dla par okrętu)
    // grupy po ciałach (najwyżej kilka ciał w styku na krok)
    this.grupy = [];
    this.kosze = new Set();
    this.stat = { kandydaci: 0, wPudle: 0, zgniecione: 0, impuls: 0, czasMs: 0, krokiZgniotu: 0, kroki: 0, czasMaxMs: 0 };
    // ślady zgniotu do iskier (format `SLAD` z obraz/iskryFizyka.js: punkt, normalna na zewnątrz celu, prędkość punktu
    // celu, prędkość taranu względem celu), najwyżej 96 na krok
    this.slady = new Float64Array(SLAD * 96); this.nSladow = 0;
    // AGENT: pola leniwe od razu (kształt obiektu stały — bez deoptymalizacji gorących funkcji przy pierwszej przebudowie)
    this._Xref = null; this.przebudowy = 0; this._wezNad = null; this._wezPkt = null; this._wezPktL = null; this._posM = null;
    this._przKrok = -1; this._przX = null; this._przWyn = 0;
    // siatka węzłów ciała głównego na bieżących pozycjach (styk okręt ↔ okręt), raz na krok
    this.siatka = new SiatkaWezlow(model.n, pk.n, 18 * oczko);
    this._sKrok = -1; this._sX = null;
  }

  /** `przemieszczenieOdPrzebudowy` raz na krok (krokId ≥ 0 — ten sam krok i te same X: wynik z pierwszego wywołania). */
  przemieszczenieKroku(X, krokId = -1) {
    if (krokId >= 0 && this._przKrok === krokId && this._przX === X) return this._przWyn;
    this._przKrok = krokId; this._przX = X;
    return (this._przWyn = this.przemieszczenieOdPrzebudowy(X));
  }
  /** Siatka węzłów z pozycji X (po `przemieszczenieKroku` tego kroku — kolejność z indeksu punktów), raz na krok. */
  siatkaKroku(X, krokId = -1) {
    if (krokId >= 0 && this._sKrok === krokId && this._sX === X) return this.siatka;
    this._sKrok = krokId; this._sX = X;
    return this.siatka.zbuduj(X, this.model, this.indeks, this.pk.nProbek);
  }

  _obce() {
    const m = this.model;
    if (this._werObcych === m.wersjaCial) return;
    this._werObcych = m.wersjaCial;
    const pk = this.pk, K = pk.K, l = [];
    for (let s = 0; s < pk.n; s++) { const bi = this.cialoPunktu(s); if (bi > 0) l.push(s); }
    this.obce = Int32Array.from(l);
  }

  /** Ciało punktu = ciało pierwszego żywego węzła z wagą (−1 — żaden nie żyje). */
  cialoPunktu(s) {
    const pk = this.pk, K = pk.K, m = this.model;
    for (let k = 0; k < K; k++) {
      const i = pk.wez[s * K + k];
      if (i < 0 || pk.wag[s * K + k] === 0) continue;
      const bi = m.indeksCiala(i);
      if (bi >= 0) return bi;
    }
    return -1;
  }

  /** Pozycja punktu w świecie: Σ w·X_k + R·off (R — obrót ciała pierwszego węzła). */
  pozycja(s, out) {
    const pk = this.pk, K = pk.K, m = this.model;
    let x = 0, y = 0, z = 0, sw = 0, k0 = -1;
    for (let k = 0; k < K; k++) {
      const i = pk.wez[s * K + k];
      if (i < 0) continue;
      const w = pk.wag[s * K + k];
      if (w === 0) continue;
      m.swiat(i, _o);
      if (!(_o[0] === _o[0])) continue;
      x += w * _o[0]; y += w * _o[1]; z += w * _o[2]; sw += w;
      if (k0 < 0) k0 = i;
    }
    if (sw < 0.5) { out[0] = NaN; return out; }
    x /= sw; y /= sw; z /= sw;
    const ox = pk.off[s * 3], oy = pk.off[s * 3 + 1], oz = pk.off[s * 3 + 2];
    if (ox !== 0 || oy !== 0 || oz !== 0) {
      const R = m.rot(k0);
      x += R[0] * ox + R[1] * oy + R[2] * oz; y += R[3] * ox + R[4] * oy + R[5] * oz; z += R[6] * ox + R[7] * oy + R[8] * oz;
    }
    out[0] = x; out[1] = y; out[2] = z;
    return out;
  }

  /**
   * Przemieszczenie węzłów ciała głównego od ostatniej przebudowy indeksu (rama M) — zapas zapytań. Węzeł, który
   * odjechał ponad PRZEBUDOWA_J, wyrzuca swoje punkty do NADMIARU indeksu (bieżące pozycje, przegląd liniowy); jego
   * przemieszczenie nie wchodzi do zapasu. Gdy nadmiar urośnie ponad NADMIAR_MAKS punktów — indeks od nowa z bieżących
   * pozycji (punkty odłamów poza siatką: przegląda je osobno `_obce`) i zwraca 0.
   */
  przemieszczenieOdPrzebudowy(X) {
    const m = this.model, pk = this.pk, K = pk.K, ind = this.indeks;
    if (!this._Xref) {
      this._Xref = Float64Array.from(X); this.przebudowy = 0;
      this._wezNad = new Uint8Array(m.n);
      // węzeł → punkty (CSR)
      const ile = new Int32Array(m.n + 1);
      for (let q = 0; q < pk.n * K; q++) { const i = pk.wez[q]; if (i >= 0 && pk.wag[q] !== 0) ile[i + 1]++; }
      for (let i = 0; i < m.n; i++) ile[i + 1] += ile[i];
      const lis = new Int32Array(ile[m.n]), w = ile.slice(0, m.n);
      for (let q = 0; q < pk.n * K; q++) { const i = pk.wez[q]; if (i >= 0 && pk.wag[q] !== 0) lis[w[i]++] = (q / K) | 0; }
      this._wezPkt = ile; this._wezPktL = lis;
    }
    const Xr = this._Xref, wezNad = this._wezNad, J2 = PRZEBUDOWA_J * PRZEBUDOWA_J;
    let d2 = 0, nowe = false;
    for (let k = 0; k < m.n; k++) {
      if (wezNad[k] || m.indeksCiala(k) !== 0) continue;
      const dx = X[k * 3] - Xr[k * 3], dy = X[k * 3 + 1] - Xr[k * 3 + 1], dz = X[k * 3 + 2] - Xr[k * 3 + 2];
      const q = dx * dx + dy * dy + dz * dz;
      if (q > J2) {
        wezNad[k] = 1; nowe = true;
        for (let a = this._wezPkt[k], b = this._wezPkt[k + 1]; a < b; a++) ind.dodajNadmiar(this._wezPktL[a]);
      } else if (q > d2) d2 = q;
    }
    if (ind.nNad > Math.max(STROJ_INDEKSU.nadmiarMaks, pk.n * STROJ_INDEKSU.udzialMaks)) {
      const pos = this._posM || (this._posM = new Float64Array(pk.n * 3));
      for (let s = 0; s < pk.n; s++) {
        if (this.cialoPunktu(s) !== 0) { pos[s * 3] = NaN; continue; }
        this._wRamie(X, s, pos, s * 3);
      }
      ind.przebuduj(pos);
      Xr.set(X); wezNad.fill(0);
      this.przebudowy++;
      return 0;
    }
    // bieżące pozycje punktów nadmiaru
    const nad = ind.nad, P = ind.posNad;
    for (let q = 0; q < ind.nNad; q++) this._wRamie(X, nad[q], P, nad[q] * 3);
    return Math.sqrt(d2);
  }
  /** Pozycja punktu s w ramie M z węzłów X: Σ w·X / Σ w + off → out[o..o+2] (NaN, gdy węzły nie żyją). */
  _wRamie(X, s, out, o) {
    const pk = this.pk, K = pk.K;
    let x = 0, y = 0, z = 0, sw = 0;
    for (let k = 0; k < K; k++) {
      const i = pk.wez[s * K + k]; if (i < 0) continue;
      const w = pk.wag[s * K + k]; const xi = X[i * 3];
      if (!(xi === xi) || w === 0) continue;
      x += w * xi; y += w * X[i * 3 + 1]; z += w * X[i * 3 + 2]; sw += w;
    }
    if (sw < 0.5) { out[o] = NaN; return; }
    out[o] = x / sw + pk.off[s * 3]; out[o + 1] = y / sw + pk.off[s * 3 + 1]; out[o + 2] = z / sw + pk.off[s * 3 + 2];
  }

  /** Σ w² · 1/m węzłów punktu s (odwrotność masy efektywnej punktu). */
  wagaEfektywna(s) {
    const pk = this.pk, K = pk.K, m = this.model;
    let W = 0;
    for (let k = 0; k < K; k++) { const i = pk.wez[s * K + k]; if (i < 0) continue; const w = pk.wag[s * K + k]; W += w * w * m.invMass(i); }
    return W;
  }
  /** Przesunięcie punktu s o λ·u (świat): na węzły z wagami przypięcia i odwrotnościami mas (węzeł rusza z tą prędkością). */
  przesun(s, ux, uy, uz, bezPredkosci = false) {
    const pk = this.pk, K = pk.K, m = this.model;
    for (let k = 0; k < K; k++) {
      const i = pk.wez[s * K + k]; if (i < 0) continue;
      const f = pk.wag[s * K + k] * m.invMass(i);
      if (f === 0) continue;
      if (bezPredkosci) m.przesunWezel(i, ux * f, uy * f, uz * f); else m.popraw(i, ux * f, uy * f, uz * f);
    }
  }

  /**
   * Kandydaci punktów dla taranu: KAŻDE pudło bryły (poza przewidywana + droga w kroku) → rama M (8 rogów) → indeks
   * z zapasem = przemieszczenie węzłów ciała głównego od ostatniej przebudowy indeksu (+ droga w kroku).
   * Do tego wszystkie punkty odłamów (ciała ≠ główne — pełny przegląd, odłamy są małe).
   */
  kandydaci(T, dt, X) {
    const m = this.model, pk = this.pk, K = pk.K;
    const drel = this.przemieszczenieOdPrzebudowy(X);
    const vv = Math.sqrt(T.v[0] * T.v[0] + T.v[1] * T.v[1]);
    const zapas = drel + 4 + vv * dt * 1.5;
    this._obce();
    if (!this._znak || this._znak.length < pk.n) { this._znak = new Uint32Array(pk.n); this._znakNr = 0; }
    const znak = this._znak, nr = ++this._znakNr;
    let c = 0;
    const c0 = Math.cos(T.predYaw), s0 = Math.sin(T.predYaw);
    for (const p of T.pudla) {
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < 8; i++) {
        const lx = p.c[0] + (i & 1 ? p.h[0] : -p.h[0]), ly = p.c[1] + (i & 2 ? p.h[1] : -p.h[1]), lz = p.c[2] + (i & 4 ? p.h[2] : -p.h[2]);
        m.doRamy(T.pred[0] + c0 * lx - s0 * ly, T.pred[1] + s0 * lx + c0 * ly, T.pred[2] + lz, _p);
        if (_p[0] < x0) x0 = _p[0]; if (_p[0] > x1) x1 = _p[0];
        if (_p[1] < y0) y0 = _p[1]; if (_p[1] > y1) y1 = _p[1];
        if (_p[2] < z0) z0 = _p[2]; if (_p[2] > z1) z1 = _p[2];
      }
      const n = this.indeks.zapytaj(x0, y0, z0, x1, y1, z1, zapas);
      if (c + n > this.kand.length) { const nk = new Int32Array(Math.max(c + n + this.obce.length, this.kand.length * 2)); nk.set(this.kand.subarray(0, c)); this.kand = nk; }
      const w = this.indeks.wynik, kand = this.kand;
      for (let q = 0; q < n; q++) {
        const s = w[q];
        if (znak[s] === nr) continue;
        znak[s] = nr;
        if (this.cialoPunktu(s) === 0) kand[c++] = s;
      }
    }
    if (c + this.obce.length > this.kand.length) { const nk = new Int32Array(c + this.obce.length + 256); nk.set(this.kand.subarray(0, c)); this.kand = nk; }
    for (let q = 0; q < this.obce.length; q++) this.kand[c++] = this.obce[q];
    this.nKand = c;
    this.stat.kandydaci = c;
    return c;
  }

  /**
   * Jeden krok styku taranu T z okrętem (po kroku silnika, przed `T.zakoncz`). prawo — PRAWO_BELLATORA (pancerz
   * zderzeń z tabeli gry). Zwraca liczbę punktów w bryle.
   */
  /**
   * Wyszukiwanie punktów w bryle taranu (indeks + test wstępny w ramie M + test dokładny w świecie): wypełnia grupy
   * po ciałach. Zwraca liczbę punktów w bryle.
   */
  wyszukaj(T, dt, Xm) {
    const m = this.model, pk = this.pk, K = pk.K;
    this.kandydaci(T, dt, Xm);
    const vT = Math.sqrt(T.v[0] * T.v[0] + T.v[1] * T.v[1]);
    const zapasKroku = 3 + (vT + 300) * dt;   // droga taranu i węzłów (zgniot) w kroku
    // punkty w bryle, pogrupowane po ciele
    const grupy = this.grupy;
    for (const g of grupy) g.n = 0;
    let wPudle = 0;
    const X = this._X = Xm;
    for (let q = 0; q < this.nKand; q++) {
      const s = this.kand[q];
      // test wstępny z pozycji węzłów w ramie M z końca poprzedniego kroku (bez przeliczania węzłów do świata):
      // bryła powiększona o drogę węzłów w kroku
      if (this.cialoPunktu(s) === 0) {
        let x = 0, y = 0, z = 0, sw = 0;
        for (let k = 0; k < K; k++) {
          const i = pk.wez[s * K + k]; if (i < 0) continue;
          const w = pk.wag[s * K + k], xi = X[i * 3];
          if (w === 0 || !(xi === xi)) continue;
          x += w * xi; y += w * X[i * 3 + 1]; z += w * X[i * 3 + 2]; sw += w;
        }
        if (sw < 0.5) continue;
        m.zRamy(x / sw + pk.off[s * 3], y / sw + pk.off[s * 3 + 1], z / sw + pk.off[s * 3 + 2], _p);
        if (!T.blisko(_p[0], _p[1], _p[2], zapasKroku)) continue;
      }
      this.pozycja(s, _p);
      if (!(_p[0] === _p[0])) continue;
      if (!T.wnikniecie(_p[0], _p[1], _p[2], _w)) continue;
      const bi = this.cialoPunktu(s);
      if (bi < 0) continue;
      let g = null;
      for (const gg of grupy) if (gg.bi === bi && gg.n > 0) { g = gg; break; }
      if (!g) {
        g = grupy.find((gg) => gg.n === 0);
        if (!g) { g = { bi: 0, n: 0, s: new Int32Array(256), cx: 0, cy: 0, cz: 0, nx: 0, ny: 0, nz: 0, dmax: 0 }; grupy.push(g); }
        g.bi = bi; g.cx = g.cy = g.cz = 0; g.nx = g.ny = g.nz = 0; g.dmax = 0;
      }
      if (g.n >= g.s.length) { const ns = new Int32Array(g.s.length * 2); ns.set(g.s); g.s = ns; }
      g.s[g.n++] = s;
      g.cx += _p[0]; g.cy += _p[1]; g.cz += _p[2];
      // normalna z bryły NA ZEWNĄTRZ — punkt celu wypychany wzdłuż niej; suma ważona głębokością
      g.nx += _w.nx * _w.d; g.ny += _w.ny * _w.d; g.nz += _w.nz * _w.d;
      if (_w.d > g.dmax) g.dmax = _w.d;
      wPudle++;
    }
    this.stat.wPudle = wPudle;
    return wPudle;
  }

  krok(T, dt, prawo, Xm) {
    const t0 = performance.now();
    const m = this.model, D = m.D, pk = this.pk, K = pk.K;
    const { crushStrength, armor, massPerArea, restitution, kosz } = prawo;
    this.nSladow = 0;
    this.wyszukaj(T, dt, Xm);
    const grupy = this.grupy;

    const tSz = performance.now() - t0;
    this.stat.szukanieMs = tSz; this.stat.szukanieSum = (this.stat.szukanieSum || 0) + tSz;
    for (const g of grupy) {
      if (g.n === 0) continue;
      const body = m.bodies[g.bi];
      const cnt = g.n, cx = g.cx / cnt, cy = g.cy / cnt, cz = g.cz / cnt;
      const nl = Math.sqrt(g.nx * g.nx + g.ny * g.ny + g.nz * g.nz);
      if (nl < 1e-9) continue;
      const nx = g.nx / nl, ny = g.ny / nl, nz = g.nz / nl;
      const rx = cx - body.pos.x, ry = cy - body.pos.y, rz = cz - body.pos.z;
      const w = body.angVel;
      const vtx = body.vel.x + w.y * rz - w.z * ry, vty = body.vel.y + w.z * rx - w.x * rz, vtz = body.vel.z + w.x * ry - w.y * rx;
      T.predkoscPunktu(cx, cy, _vt);
      const approach = (_vt[0] - vtx) * nx + (_vt[1] - vty) * ny + (_vt[2] - vtz) * nz;
      const invMb = body.anchored || body.static ? 0 : 1 / body.mass;
      // ramię taranu: masa efektywna z obrotem wokół Z
      const trx = cx - T.pos[0], try_ = cy - T.pos[1];
      const rn = trx * ny - try_ * nx;
      const WT = T.W + rn * rn * T.WI;
      // front: kosze w poprzek normalnej (poziomo; normalna pionowa — wzdłuż x)
      let tx = -ny, ty = nx;
      const tl = Math.sqrt(tx * tx + ty * ty);
      if (tl < 0.3) { tx = 1; ty = 0; } else { tx /= tl; ty /= tl; }
      this.kosze.clear();
      for (let q = 0; q < cnt; q++) { this.pozycja(g.s[q], _p); this.kosze.add(Math.floor((_p[0] * tx + _p[1] * ty) / kosz)); }
      const front = this.kosze.size * kosz;
      const jYield = crushStrength * armor * (m.twardosc || 1) * massPerArea * front * dt;   // twardość celu (rejestr)
      let zgniot = false, j = 0;
      if (approach > 0) {
        const tqx = ry * nz - rz * ny, tqy = rz * nx - rx * nz, tqz = rx * ny - ry * nx;
        const R = D._refreshRot(body);
        D._invInertiaWorld(body, R, tqx, tqy, tqz, _iv);
        const ang = (_iv.y * rz - _iv.z * ry) * nx + (_iv.z * rx - _iv.x * rz) * ny + (_iv.x * ry - _iv.y * rx) * nz;
        const denom = WT + invMb + (invMb > 0 ? ang : 0);
        const jReq = (1 + restitution) * approach / denom;
        if (jReq <= jYield) j = jReq; else { j = jYield; zgniot = true; }
        if (invMb > 0) { D._applyImpulse(body, rx, ry, rz, nx * j, ny * j, nz * j, invMb); D.wake(body, D.config.wakeHoldFrames); }
        T.impuls(cx, cy, -nx * j, -ny * j, -nz * j);
        T.odnowPred(dt);
        this.stat.impuls += j;
      }
      if (!zgniot) {
        // sprężyście: rozdzielenie położeń sztywnego ciała i taranu (bez zgniotu węzłów, bez zmiany prędkości)
        const share = invMb + WT;
        if (share > 0) {
          // korekta położenia rozłożona na kroki (część wniknięcia, z sufitem) — pełne dmax w jednym kroku to teleport
          // obu ciał i drżenie przy stałym docisku (pilot z ciągiem)
          const d = Math.min(STROJ_STYKU.korektaMaks, g.dmax * STROJ_STYKU.korektaUdzial);
          body.pos.x += nx * d * invMb / share; body.pos.y += ny * d * invMb / share; body.pos.z += nz * d * invMb / share;
          const ex = nx * d * WT / share, ey = ny * d * WT / share;
          T.pred[0] -= ex; T.pred[1] -= ey; T.pos[0] -= ex; T.pos[1] -= ey;
        }
        continue;
      }
      this.stat.krokiZgniotu++;
      // zgniot nadmiaru: każdy punkt wypchnięty ze ściany bryły na swoje węzły (pęd z taranu)
      for (let q = 0; q < cnt; q++) {
        const s = g.s[q];
        this.pozycja(s, _p);
        if (!(_p[0] === _p[0])) continue;
        if (!T.wnikniecie(_p[0], _p[1], _p[2], _w)) continue;
        let Wp = 0;
        for (let k = 0; k < K; k++) { const i = pk.wez[s * K + k]; if (i < 0) continue; const ww = pk.wag[s * K + k]; Wp += ww * ww * m.invMass(i); }
        const lam = _w.d / (Wp + WT);
        for (let k = 0; k < K; k++) {
          const i = pk.wez[s * K + k]; if (i < 0) continue;
          const f = pk.wag[s * K + k] * m.invMass(i) * lam;
          if (f !== 0) m.popraw(i, _w.nx * f, _w.ny * f, _w.nz * f);
        }
        T.pred[0] -= _w.nx * lam * T.W; T.pred[1] -= _w.ny * lam * T.W;
        this.stat.zgniecione++;
        if (this.nSladow < 96 && (q & 3) === 0) {
          // n — od taranu w głąb celu: iskry na zewnątrz celu = −n; baza — punkt celu, względna — taran względem celu
          zapiszSlad(this.slady, this.nSladow * SLAD, _p[0], _p[1], _p[2], -nx, -ny, vtx, vty, vtz, _vt[0] - vtx, _vt[1] - vty, _vt[2] - vtz);
          this.nSladow++;
        }
      }
    }
    const dtMs = performance.now() - t0;
    this.stat.czasMs += dtMs; this.stat.kroki++;
    if (dtMs > this.stat.czasMaxMs) this.stat.czasMaxMs = dtMs;
    this.stat.ostatniMs = dtMs;
    return this.stat.wPudle;
  }
}
