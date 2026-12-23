// ============================================================
// PIERŚCIENIE PLANETY W FIZYCE (moduł czysty): zderzenia okrętów z bryłami lodu, pociski w bryłach, lista rozbitych.
//
// Strona wysyła raz listę pierścieni w układzie fizyki (rozkaz `pierscienie`); bez niego `sc.pierscienie` = null i nic się
// nie liczy. Bryła to nieruchoma kula z ziarna (`src/game/pierscienie/bryly.js`), więc między stroną a workerem idą tylko
// rozbite. To samo `Pierscienie` stoi w workerze (liczy) i w lustrze (`zbite`, `wersja`, `zdarzenia`).
//
//  - DUŻA bryła (klasy 0–1, r > 45 m): styk węzłów szkieletu z kulą (`_collideTerrain` — impuls, zgniot, pękanie). Praca
//    uderzenia zabiera jej wytrzymałość.
//  - MAŁA (klasy 2–3): trafienie jak pociskiem w miejscu, gdzie kula w ruchu względnym dotyka kadłuba; zawsze się rozbija.
//    Węzły szkieletu stoją do 42 m od siebie, więc styk węzłów by jej nie zauważył. Tarcza okrętu ją zatrzymuje.
//  - POCISKI i wiązki: pierwsza bryła na odcinku zabiera pocisk i traci wytrzymałość o jego obrażenia.
// ============================================================
import { KLASY, KLASY_ZDERZEN, kluczBryly } from '../../game/pierscienie/bryly.js';
import { profilPlanety } from '../../game/pierscienie/uklad.js';
import { klebySzumu } from '../../game/pierscienie/szum.js';
import { DT } from '../stale.js';
import { SiatkaTrafien, promienOdcinka } from '../walka/trafienia.js';
import { wejscieOdcinkaT } from '../tarcze/ksztalt.js';
import { KLASA_TARCZY } from '../tarcze/tarcza.js';
import { Komorki } from './komorki.js';

/** Strojenie zderzeń z bryłami. */
export const BRYLA = Object.freeze({
  /** klasy brył 0 … tyle − 1 są duże (styk węzłów) */
  duze: 2,
  /** wytrzymałość bryły = tyle × promień² [obrażenia broni]: r 40 to kilka pocisków ciężkiego działa, r 200 długi ogień */
  hp: 1,
  /**
   * praca uderzenia okrętu [masa · (m/s)²], która kruszy bryłę, na jednostkę r³. Rośnie z objętością: Atlas
   * przebija r 80 przy 300 m/s i r 120 przy 800, a r 180 zatrzymuje go nawet przy 1500 (wtedy ginie)
   */
  praca: 3e4,
  /** mała bryła: obrażenia = wspolczynnik · r³ · prędkość, najwyżej `sufit`. To ułamek pędu bryły: lód się kruszy. */
  wspolczynnik: 2.6e-4, sufit: 3000,
  /** [m/s] wolniejsze zetknięcie kruszy małą bryłę bez szkody dla kadłuba, a z dużą nie daje zdarzenia */
  cicho: 12,
  /** pełnych trafień małymi bryłami na okręt w kroku; dalsze kruszą się bez obrażeń */
  trafien: 2,
  /** [m] małe bryły zderzają się z okrętami najdalej tyle od gracza */
  okrety: 30000,
  tarcie: 0.25,
  /** odłam okrętu mniejszy niż tyle węzłów nie zderza się z bryłami */
  odlam: 6,
  /** pamięć rozbitych brył: najstarsze wracają dopiero po tylu następnych */
  pamiec: 20000,
  /** granica wysokości lotu nie działa bliżej planety niż tyle promieni dysku */
  zasieg: 1.3
});

const RMAX = KLASY[0].a1, PUSTE = Object.freeze([]);
const _q0 = new Float64Array(3), _q1 = new Float64Array(3), _w = [0, 0, 0], _seg = new Float64Array(7), _mapa = new Float64Array(4);

/** Kula (`K` = [x, y, z, r], rama M) dotyka bryły kadłuba z mapy wysokości; `_w` — przesunięcie próbki, która dotknęła. */
function wKadlubie(mapa, K) {
  const { x0, y0, cell, W, H, top, bot } = mapa, r = K[3], z = K[2];
  for (let q = 0; q < 9; q++) {
    const kat = (q - 1) * Math.PI / 4, dx = q ? Math.cos(kat) * 0.7 * r : 0, dy = q ? Math.sin(kat) * 0.7 * r : 0, rz = q ? 0.7 * r : r;
    const ix = Math.round((K[0] + dx - x0) / cell), iy = Math.round((K[1] + dy - y0) / cell);
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
    const p = iy * W + ix;
    if (z + rz < bot[p] || z - rz > top[p]) continue;      // pusta kolumna: bot = ∞, top = −∞
    _w[0] = dx; _w[1] = dy;
    return true;
  }
  return false;
}

export class Pierscienie {
  /** lista — obiekty `pierscienieSwiata` z (x, y) w układzie fizyki. */
  constructor(lista) {
    this.lista = lista;
    this.zbite = new Set();
    /** Rośnie przy każdej zmianie zbioru `zbite`. */
    this.wersja = 0;
    /** Zdarzenia ostatniego kroku: { nr, ip, k, i, j, m, x, y, z (miejsce uderzenia), cx, cy, cz (środek), r, nx, ny, nz, predkosc, rodzaj }. */
    this.zdarzenia = PUSTE;
    this._nr = 0;                                    // numer ostatniego zdarzenia (worker) albo ostatniego odebranego (lustro)
    this._ranne = [];                                // bryły naruszone: { ip, k, i, j, m, hp }
    this._zbiteI = null; this._zbiteN = 0;           // adresy rozbitych dla komórek (bufor pierścieniowy)
    this._kom = null;
    this.seg = new Float64Array(6);                  // odcinek pocisku (świat) dla `odcinek`
    this._b = { ip: 0, k: 0, i: 0, j: 0, m: 0, r: 0, cx: 0, cy: 0, cz: 0 };   // bryła, której dotyczy bieżące zderzenie
    this._styk = { impulse: 0, approach: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
    this._T = { cx: 0, cy: 0, cz: 0, rMax: 0, radius: () => this._T.rMax, friction: BRYLA.tarcie, restAngDamp: 0, armorMul: 1,
      onContact: (b, s) => { const q = this._styk; q.impulse = s.impulse; q.approach = s.approach; q.x = s.x; q.y = s.y; q.z = s.z; q.nx = s.nx; q.ny = s.ny; q.nz = s.nz; } };
    this.licz = { styki: 0, trafienia: 0, rozbite: 0, tarcza: 0 };
  }

  /** Punkt przy planecie z pierścieniami: lot na dowolnej wysokości (granica ± `LOT_3D.granicaZ` nie działa). */
  wPoblizu(p) {
    for (const P of this.lista) { const x = p.x - P.x, y = p.y - P.y, z = p.z, R = BRYLA.zasieg * P.dokad; if (x * x + y * y + z * z < R * R) return true; }
    return false;
  }

  /** Reset sceny: wszystkie bryły całe. Numeracja zdarzeń biegnie dalej. */
  wyczysc() {
    if (this.zbite.size) this.wersja++;
    this.zbite.clear(); this._ranne.length = 0; this._zbiteN = 0; this.zdarzenia = PUSTE;
    this._kom?.wyczysc();
  }

  _dopisz(klucz) {
    if (this.zbite.has(klucz)) return false;
    this.zbite.add(klucz); this.wersja++;
    if (this.zbite.size > BRYLA.pamiec) this.zbite.delete(this.zbite.values().next().value);
    return true;
  }

  // ------------------------------------------------------------------------------------------------- migawka

  poczatekKroku() { if (this.zdarzenia.length) this.zdarzenia = PUSTE; }
  migawka() { return this.zdarzenia.length ? this.zdarzenia : null; }
  /** Lustro: zdarzenia pakietu; numerowane, więc powtórka w wyniku rozkazu przepada. */
  zastosuj(zd) {
    this.zdarzenia = PUSTE;
    if (!zd) return;
    const nowe = zd.filter((z) => z.nr > this._nr);
    if (!nowe.length) return;
    this._nr = nowe[nowe.length - 1].nr;
    for (const z of nowe) if (z.rodzaj === 'rozbicie') this._dopisz(`${z.ip}:${kluczBryly(z.k, z.i, z.j, z.m)}`);
    this.zdarzenia = nowe;
  }

  _zdarzenie(rodzaj, x, y, z, nx, ny, nz, predkosc) {
    const b = this._b;
    if (this.zdarzenia === PUSTE) this.zdarzenia = [];
    this.zdarzenia.push({ nr: ++this._nr, ip: b.ip, k: b.k, i: b.i, j: b.j, m: b.m, x, y, z, cx: b.cx, cy: b.cy, cz: b.cz, r: b.r, nx, ny, nz, predkosc, rodzaj });
  }

  // ------------------------------------------------------------------------------------------------- bryły

  _komorki() {
    if (!this._kom) {
      this._zbiteI = new Int32Array(BRYLA.pamiec * 5);
      this._kom = new Komorki(this.lista, (c) => {
        const Z = this._zbiteI, n = Math.min(this._zbiteN, BRYLA.pamiec);
        for (let q = 0; q < n; q++) {
          const o = q * 5;
          if (Z[o + 2] !== c.i || Z[o + 3] !== c.j || Z[o + 1] !== c.k || Z[o] !== c.ip) continue;
          for (let g = 0; g < c.n; g++) if (c.m[g] === Z[o + 4]) c.d[g * 4 + 3] = 0;
        }
      });
    }
    return this._kom;
  }

  /** Bryła `q` z ostatniego `zbierz` → bieżąca bryła `_b` (środek w świecie). */
  _wez(ip, k, q) {
    const C = this._kom, P = this.lista[ip], b = this._b, u = C.u[q], v = C.v[q], h = C.h[q];
    b.ip = ip; b.k = k; b.i = C.i[q]; b.j = C.j[q]; b.m = C.m[q]; b.r = C.r[q];
    b.cx = P.x + u * P.e1[0] + v * P.e2[0] + h * P.n[0]; b.cy = P.y + u * P.e1[1] + v * P.e2[1] + h * P.n[1]; b.cz = u * P.e1[2] + v * P.e2[2] + h * P.n[2];
    return b;
  }

  /** Bieżąca bryła traci `dmg` wytrzymałości → true, gdy to ją rozbiło. */
  _ran(dmg) {
    const b = this._b, L = this._ranne;
    let q = 0;
    while (q < L.length && !(L[q].m === b.m && L[q].i === b.i && L[q].j === b.j && L[q].k === b.k && L[q].ip === b.ip)) q++;
    if (q === L.length) {
      if (dmg >= BRYLA.hp * b.r * b.r) return true;
      if (q >= 256) L.shift();
      L.push({ ip: b.ip, k: b.k, i: b.i, j: b.j, m: b.m, hp: BRYLA.hp * b.r * b.r });
      q = L.length - 1;
    }
    L[q].hp -= dmg;
    if (L[q].hp > 0) return false;
    L.splice(q, 1);
    return true;
  }

  /** Bieżąca bryła znika ze świata. */
  _rozbij() {
    const b = this._b, o = (this._zbiteN % BRYLA.pamiec) * 5, Z = this._zbiteI;
    if (!this._dopisz(`${b.ip}:${kluczBryly(b.k, b.i, b.j, b.m)}`)) return;
    this._zbiteN++; this.licz.rozbite++;
    Z[o] = b.ip; Z[o + 1] = b.k; Z[o + 2] = b.i; Z[o + 3] = b.j; Z[o + 4] = b.m;
    this._kom.zgas(b.ip, b.k, b.i, b.j, b.m);
  }

  // ------------------------------------------------------------------------------------------------- okręty

  /** Zderzenia okrętów z bryłami (raz na krok, po stykach okręt ↔ okręt; `duch` — okręt w skoku, przechodzi przez wszystko). */
  krok(sc, duch) {
    const L = sc.okrety, g = sc.gracz ? sc.gracz.model.bodies[0].pos : null;
    for (let ip = 0; ip < this.lista.length; ip++) for (let s = 0; s < L.length; s++) {
      const ok = L[s];
      if (ok === duch) continue;
      const P = this.lista[ip], ciala = ok.model.bodies, p = ciala[0].pos, x = p.x - P.x, y = p.y - P.y, z = p.z, R = P.dokad + 5000;
      if (x * x + y * y + z * z > R * R) continue;
      if (!ciala[0].dead) {
        const bliski = !g || ok === sc.gracz || (p.x - g.x) ** 2 + (p.y - g.y) ** 2 + (p.z - g.z) ** 2 < BRYLA.okrety * BRYLA.okrety;
        this._kadlub(sc, ok, ip, bliski ? KLASY_ZDERZEN : BRYLA.duze);
      }
      for (let q = 1; q < ciala.length; q++) if (!ciala[q].dead && ciala[q].activeNodes >= BRYLA.odlam) this._odlam(sc, ok, ip, ciala[q]);
    }
  }

  /** Pudło pytania wokół środka (u, v, h) o półwymiarach (a, b, c); false — całe poza warstwą brył. */
  _pudlo(P, u, v, h, a, b, c) {
    const B = this._komorki().pudlo, r = Math.sqrt(u * u + v * v), z = Math.sqrt(a * a + b * b) + RMAX;
    B[0] = u - a; B[1] = u + a; B[2] = v - b; B[3] = v + b; B[4] = h - c; B[5] = h + c;
    return B[4] < P.pol + RMAX && B[5] > -P.pol - RMAX && r + z > P.od && r - z < P.dokad;
  }

  _kadlub(sc, ok, ip, klas) {
    const P = this.lista[ip], ob = ok.d.obrys, m = ok.model, M = m.ramaM, R = M.R, b0 = m.bodies[0], v = b0.vel;
    const sx = 0.5 * (ob.x0 + ob.x1), sy = 0.5 * (ob.y0 + ob.y1), sz = 0.5 * (ob.z0 + ob.z1), T = ok.tarcza;
    let hx = 0.5 * (ob.x1 - ob.x0), hy = 0.5 * (ob.y1 - ob.y0), hz = 0.5 * (ob.z1 - ob.z0);
    // pole tarczy wystaje daleko poza kadłub, a bryła, której nie zobaczono przed nim, byłaby już w środku
    if (T && T.blokuje()) { const K = T.K; hx = Math.max(hx, Math.abs(K.c[0] - sx) + K.e[0] * K.maxR); hy = Math.max(hy, Math.abs(K.c[1] - sy) + K.e[1] * K.maxR); hz = Math.max(hz, Math.abs(K.c[2] - sz) + K.e[2] * K.maxR); }
    // środek obrysu w świecie (względem planety) i pudło okrętu w osiach dysku, powiększone o ruch w kroku
    const lx = sx + M.sh[0], ly = sy + M.sh[1], lz = sz + M.sh[2];
    const X = M.pos[0] - P.x + R[0] * lx + R[1] * ly + R[2] * lz, Y = M.pos[1] - P.y + R[3] * lx + R[4] * ly + R[5] * lz, Z = M.pos[2] + R[6] * lx + R[7] * ly + R[8] * lz;
    const os = (e) => Math.abs(e[0] * R[0] + e[1] * R[3] + e[2] * R[6]) * hx + Math.abs(e[0] * R[1] + e[1] * R[4] + e[2] * R[7]) * hy
      + Math.abs(e[0] * R[2] + e[1] * R[5] + e[2] * R[8]) * hz + Math.abs(e[0] * v.x + e[1] * v.y + e[2] * v.z) * DT + 10;
    const na = (e) => X * e[0] + Y * e[1] + Z * e[2];
    if (!this._pudlo(P, na(P.e1), na(P.e2), na(P.n), os(P.e1), os(P.e2), os(P.n))) return;
    const C = this._kom, zapas = 15 + Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) * DT;
    let pelnych = 0;
    for (let k = 0; k < klas; k++) for (let q = 0, n = C.zbierz(ip, k); q < n; q++) {
      const b = this._wez(ip, k, q);
      _q1[0] = b.cx; _q1[1] = b.cy; _q1[2] = b.cz;
      m.doRamyT(_q1, 0, _q1);
      const ox = Math.max(0, Math.abs(_q1[0] - sx) - hx), oy = Math.max(0, Math.abs(_q1[1] - sy) - hy), oz = Math.max(0, Math.abs(_q1[2] - sz) - hz), r = b.r + zapas;
      if (ox * ox + oy * oy + oz * oz > r * r) continue;
      if (k < BRYLA.duze) this._duza(sc, ok, b0); else pelnych += this._mala(sc, ok, pelnych >= BRYLA.trafien);
    }
  }

  /** Oderwana część okrętu: tylko duże bryły, kula ciała zamiast obrysu. */
  _odlam(sc, ok, ip, c) {
    const P = this.lista[ip], p = c.pos, X = p.x - P.x, Y = p.y - P.y, Z = p.z, r = c.radius + 20;
    if (!this._pudlo(P, X * P.e1[0] + Y * P.e1[1] + Z * P.e1[2], X * P.e2[0] + Y * P.e2[1] + Z * P.e2[2], X * P.n[0] + Y * P.n[1] + Z * P.n[2], r, r, r)) return;
    for (let k = 0; k < BRYLA.duze; k++) for (let q = 0, n = this._kom.zbierz(ip, k); q < n; q++) { this._wez(ip, k, q); this._duza(sc, ok, c); }
  }

  /** Bieżąca bryła jako nieruchoma kula dla węzłów ciała `c`. */
  _duza(sc, ok, c) {
    const b = this._b, T = this._T, S = this._styk;
    T.cx = b.cx; T.cy = b.cy; T.cz = b.cz; T.rMax = b.r;
    if (!ok.model.D._collideTerrain(c, T, DT, true)) return;
    this.licz.styki++;
    ok.ostatniStyk = sc.czas;
    if (this._ran(S.impulse * S.approach * BRYLA.hp / (BRYLA.praca * b.r))) { this._rozbij(); this._zdarzenie('rozbicie', S.x, S.y, S.z, S.nx, S.ny, S.nz, S.approach); }
    else if (S.approach > BRYLA.cicho) this._zdarzenie('styk', S.x, S.y, S.z, S.nx, S.ny, S.nz, S.approach);
  }

  /** Bieżąca mała bryła w ruchu względem kadłuba (`_q1` — środek na końcu kroku, rama M) → 1, gdy zraniła okręt. */
  _mala(sc, ok, bezRan) {
    const b = this._b, W = sc.walka.wiezeOkretu(ok), K = _mapa, r = b.r;
    if (W.poprz.ok) W.doPoprzedniejRamy(b.cx, b.cy, b.cz, _q0); else _q0.set(_q1);
    let dx = _q1[0] - _q0[0], dy = _q1[1] - _q0[1], dz = _q1[2] - _q0[2];
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz), v = L / DT, cicho = v < BRYLA.cicho;
    if (L > 1e-6) { dx /= L; dy /= L; dz /= L; }
    const obr = cicho ? 0 : Math.min(BRYLA.sufit, BRYLA.wspolczynnik * r * r * r * v), T = ok.tarcza, D = ok.model.ramaM.R;
    const nx = -(D[0] * dx + D[1] * dy + D[2] * dz), ny = -(D[3] * dx + D[4] * dy + D[5] * dz), nz = -(D[6] * dx + D[7] * dy + D[8] * dz);
    if (T && T.blokuje()) {
      _seg[0] = _q0[0]; _seg[1] = _q0[1]; _seg[2] = _q0[2]; _seg[3] = _q1[0] + dx * r; _seg[4] = _q1[1] + dy * r; _seg[5] = _q1[2] + dz * r;
      if (wejscieOdcinkaT(T.K, _seg)) {
        const u = _seg[6], x = _q0[0] + (_seg[3] - _q0[0]) * u, y = _q0[1] + (_seg[4] - _q0[1]) * u, z = _q0[2] + (_seg[5] - _q0[2]) * u;
        if (!T.dziuraW(x, y, z)) {
          const p = ok.model.zRamy(x, y, z, _w), wx = p[0], wy = p[1], wz = p[2];
          if (obr > 0) sc.walka.trafTarcze(ok, x, y, z, obr, klasaTarczy(b.k), 0, -1, wx, wy, wz, -1);
          this.licz.tarcza++;
          this._rozbij(); this._zdarzenie('rozbicie', wx, wy, wz, nx, ny, nz, v);
          return 0;
        }
      }
    }
    // kula na torze kroku w bryle kadłuba (mapa wysokości całego okrętu), potem prawdziwe płyty i belki w tym miejscu
    const n = Math.max(1, Math.ceil(L / Math.max(8, r)));
    let jest = false;
    K[3] = r;
    for (let q = 1; q <= n && !jest; q++) { const f = (1 - q / n) * L; K[0] = _q1[0] - dx * f; K[1] = _q1[1] - dy * f; K[2] = _q1[2] - dz * f; jest = wKadlubie(ok.d.mapa, K); }
    if (!jest) return 0;
    if (cicho || bezRan) { this._rozbij(); this._zdarzenie('rozbicie', b.cx, b.cy, b.cz, nx, ny, nz, v); return 0; }
    if (!W.siatka) W.siatka = new SiatkaTrafien(ok);
    const cofka = L + 2 * r, zas = cofka + 2 * r, px = _w[0], py = _w[1];
    const x0 = K[0] - dx * cofka, y0 = K[1] - dy * cofka, z0 = K[2] - dz * cofka, krok = sc.walka.krokId;
    const traf = promienOdcinka(ok, W.siatka, krok, x0, y0, z0, dx, dy, dz, zas)
      || ((px || py) ? promienOdcinka(ok, W.siatka, krok, x0 + px, y0 + py, z0, dx, dy, dz, zas) : null);
    // dziura albo pusta ładownia na torze: lód kruszy się w środku bez rany, inaczej ta sama bryła byłaby liczona co krok
    if (!traf) { this._rozbij(); this._zdarzenie('rozbicie', b.cx, b.cy, b.cz, nx, ny, nz, v); return 0; }
    this.licz.trafienia++;
    // lód miażdży z wierzchu: kanał nie głębszy niż średnica bryły
    const w = sc._trafienie(ok, traf, { obrazenia: obr, promien: Math.max(9, r), wybuch: rozprysk(b.k, r), promienPrzebicia: 0.6 * r, glebokoscPrzebicia: 2 * r }, traf.rd, 0, 0);
    this._rozbij(); this._zdarzenie('rozbicie', w.swiat[0], w.swiat[1], w.swiat[2], w.nSw[0], w.nSw[1], w.nSw[2], v);
    return 1;
  }

  // ------------------------------------------------------------------------------------------------- pociski

  /**
   * Pocisk `i` walki na odcinku `seg` (świat): pierwsza bryła bliżej niż `uMax` zabiera go → true (zdarzenie trafienia
   * walki, punkt końca wiązki, wytrzymałość bryły).
   */
  odcinek(walka, i, uMax, bron) {
    const S = this.seg;
    for (let ip = 0; ip < this.lista.length; ip++) {
      const P = this.lista[ip], n = P.n, e1 = P.e1, e2 = P.e2, x = S[0] - P.x, y = S[1] - P.y, z = S[2], dx = S[3] - S[0], dy = S[4] - S[1], dz = S[5] - S[2];
      const h = x * n[0] + y * n[1] + z * n[2], dh = dx * n[0] + dy * n[1] + dz * n[2], H = P.pol + RMAX;
      if ((h > H && h + dh > H) || (h < -H && h + dh < -H)) continue;
      const u = x * e1[0] + y * e1[1] + z * e1[2], v = x * e2[0] + y * e2[1] + z * e2[2], du = dx * e1[0] + dy * e1[1] + dz * e1[2], dv = dx * e2[0] + dy * e2[1] + dz * e2[2];
      const L = Math.sqrt(dx * dx + dy * dy + dz * dz), r = Math.sqrt(u * u + v * v);
      if (r - L > P.dokad || r + L < P.od || L < 1e-6) continue;
      const C = this._komorki(), B = C.pudlo;
      let best = Math.min(1, uMax), traf = false;
      for (let k = 0; k < KLASY_ZDERZEN; k++) {
        // wiązka na dziesiątki km: warstwa przycina odcinek, a mała klasa sięga tak daleko, jak ją widać
        const G = P.pol + KLASY[k].a1;
        let t0 = 0, t1 = Math.min(best, KLASY[k].zasieg / L);
        if (Math.abs(dh) > 1e-9) { const a = (-G - h) / dh, b = (G - h) / dh; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
        const skok = 0.5 * KLASY[k].bok / L;
        for (let a = t0; a < t1 && a < best; a += skok) {
          const b = Math.min(a + skok, t1), ua = u + du * a, ub = u + du * b, va = v + dv * a, vb = v + dv * b, ha = h + dh * a, hb = h + dh * b;
          B[0] = Math.min(ua, ub); B[1] = Math.max(ua, ub); B[2] = Math.min(va, vb); B[3] = Math.max(va, vb); B[4] = Math.min(ha, hb); B[5] = Math.max(ha, hb);
          for (let q = 0, ile = C.zbierz(ip, k); q < ile; q++) {
            // wejście prostej w kulę (początek w środku: od razu)
            const qu = u - C.u[q], qv = v - C.v[q], qh = h - C.h[q], cc = qu * qu + qv * qv + qh * qh - C.r[q] * C.r[q], bb = (qu * du + qv * dv + qh * dh) / L;
            const w = bb * bb - cc;
            if (cc > 0 && (w < 0 || bb > 0)) continue;
            const t = cc <= 0 ? 0 : (-bb - Math.sqrt(w)) / L;
            if (t < best) { best = t; traf = true; this._wez(ip, k, q); }
          }
        }
      }
      if (!traf) continue;
      const b = this._b, X = S[0] + dx * best, Y = S[1] + dy * best, Z = S[2] + dz * best;
      const nx = (X - b.cx) / b.r, ny = (Y - b.cy) / b.r, nz = (Z - b.cz) / b.r, vx = walka.vx[i], vy = walka.vy[i], vz = walka.vz[i];
      walka._pkt[0] = X; walka._pkt[1] = Y; walka._pkt[2] = Z;
      walka._zdTraf(X, Y, Z, nx, ny, nz, 0, 0, 0, walka.bron[i], -1, 0, walka.rodzaj[i], walka.strzelec[i]);
      const zbita = this._ran(bron ? bron.obrazenia : 10);
      if (zbita) this._rozbij();
      this._zdarzenie(zbita ? 'rozbicie' : 'trafienie', X, Y, Z, nx, ny, nz, Math.sqrt(vx * vx + vy * vy + vz * vz));
      return true;
    }
    return false;
  }
}

const klasaTarczy = (k) => (k === 2 ? KLASA_TARCZY.main : KLASA_TARCZY.pd);
const rozprysk = (k, r) => (k === 2 ? r : 0);

/** Rozkaz i lustro: lista pierścieni (układ fizyki) → stan sceny; pusta — bez pierścieni. */
export function ustawPierscienie(sc, lista) {
  // profil i szum skupisk powstają przy rozkazie, na ekranie ładowania, a nie w pierwszym kroku przy dysku
  if (Array.isArray(lista) && lista.length) { klebySzumu(); for (const P of lista) profilPlanety(P.id); }
  return (sc.pierscienie = Array.isArray(lista) && lista.length ? new Pierscienie(lista) : null) !== null;
}
