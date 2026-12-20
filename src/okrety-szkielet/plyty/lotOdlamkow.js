// Demo „okręt na szkielecie z płytami” — ZDERZENIA ODŁAMKÓW z bryłami OKRĘTÓW (moduł czysty: bez three i DOM).
//
// 12-09, użytkownik: „odłamki fizyczne… żeby nie przelatywały przeze mnie, tylko się odbijały / niszczyły”. Płyta lub
// część w locie (środek obiektu) zderza się z bryłą KAŻDEGO okrętu sceny: bryła = mapa wysokości okrętu (kolumny wierzch /
// dno w ramie M, ta sama co styk okrętów) i odgięte płyty. Test na ODCINKU RUCHU WZGLĘDNEGO w kroku: początek w ramie
// okrętu z poprzedniego kroku, koniec w ramie z tego kroku (bez tunelowania przy 500 j/s i obrocie okrętu); zderzenie
// = WEJŚCIE (punkt na zewnątrz → punkt w bryle), więc odłam, który startuje w bryle (płyta zerwana z kadłuba, odłam
// w strefie zgniotu), leci, dopóki z niej nie wyjdzie. Wstępnie pudło okrętu w świecie (suma pudeł z obu ram + zapas).
// Odłamki nie zadają okrętom pędu ani szkód (iskry na stronie).
import { kolumna } from '../fizyka/pole.js';
import { promienWObiekty } from './bron.js';

/** Nastawy lotu i zderzeń odłamków. drobny — rozmiar obiektu (przekątna pudła) [j.], poniżej którego odłamek się rozbija:
 *  przy prędkości normalnej ponad vRozbicia [j/s] albo przy odbiciu numer `odbiciaDoRozbicia`. */
export const STROJ_LOTU = Object.freeze({ sprezystosc: 0.25, tarcie: 0.25, obrotZostaje: 0.6, drobny: 15, vRozbicia: 120, odbiciaDoRozbicia: 3,
  // odbicie liczone do rozbicia tylko przy prędkości normalnej ponad ten próg [j/s] — odłam dociśnięty do kadłuba
  // (ślizg, spoczynek na burcie pchającego okrętu) wchodzi w bryłę co krok przy prawie zerowej prędkości
  vOdbiciaLiczonego: 15,
  wypchniecie: 0.5, krokProbki: 2, maksProbek: 64 });

const _c = { top: 0, bot: 0 }, _a = [0, 0, 0], _b = [0, 0, 0], _p = [0, 0, 0];
const _traf = { o: 0, t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };

let WERSJA = 0;
// Pojedynczy odcinek zwykle mieści się w kilku jednostkach. Wpisujemy pudła z marginesem,
// więc wystarcza kubełek początku odcinka. Kolizja skrótów dodaje tylko nadmiarowe testy.
const KOMORKA = 512, MARGINES = 256, KUBELKI = 1024, LIMIT = 64;
const kubel = (x, y) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & (KUBELKI - 1);
export class BrylyOkretow {
  // LUZ PŁYT (bez zmiany wyniku): `ruch` — suma największych przesunięć pudeł okrętów (na oś), `luz` — dolna granica odstępu odcinka od
  // najbliższego pudła z ostatniego `zderzenie`. Płyta nie może dojść do okrętu, póki jej droga + przyrost `ruch` < luz
  // (`StanPlyt._lot`). `wersja` — nowy zestaw okrętów unieważnia zapamiętane odstępy.
  /** @param okrety [{ model (ModelSilnik), mapa (mapa wysokości, rama M), V (objetoscZMapy), obrys }] */
  constructor(okrety) {
    this.o = okrety.map((k) => ({ ...k, poprz: { pos: [0, 0, 0], R: new Float64Array(9), sh: [0, 0, 0] }, pudlo: new Float64Array(6) }));
    this.licz = { testyPudel: 0, odcinki: 0, probki: 0, zderzenia: 0 };
    this.ruch = 0; this.luz = 0; this.wersja = ++WERSJA; this._stare = new Float64Array(6);
    this._siatka = false;
    this._ile = new Uint8Array(KUBELKI);
    this._wpisy = new Uint8Array(KUBELKI * LIMIT);
    this.poczatekKroku();
  }
  /** Okręt dodany w biegu (nowa gra, `swiat/swiatOkretow.js`): { model, mapa, V, obrys }. */
  dodaj(k) {
    const s = { ...k, poprz: { pos: [0, 0, 0], R: new Float64Array(9), sh: [0, 0, 0] }, pudlo: new Float64Array(6) };
    const r = s.model.ramaM, p = s.poprz;
    for (let q = 0; q < 3; q++) { p.pos[q] = r.pos[q]; p.sh[q] = r.sh[q]; }
    for (let q = 0; q < 9; q++) p.R[q] = r.R[q];
    this.o.push(s); this.wersja = ++WERSJA; this._siatka = false;
  }
  /** Okręt usunięty w biegu (po modelu silnika). */
  usun(model) {
    const i = this.o.findIndex((s) => s.model === model);
    if (i >= 0) { this.o.splice(i, 1); this._siatka = false; this.wersja = ++WERSJA; }
  }
  /** Rama każdego okrętu z końca poprzedniego kroku (początek odcinka ruchu względnego). */
  poczatekKroku() {
    for (const s of this.o) {
      const r = s.model.ramaM, p = s.poprz;
      for (let q = 0; q < 3; q++) { p.pos[q] = r.pos[q]; p.sh[q] = r.sh[q]; }
      for (let q = 0; q < 9; q++) p.R[q] = r.R[q];
    }
  }
  /** Po kroku silnika (ramy policzone): pudła okrętów w świecie — suma obrysu w ramie poprzedniej i bieżącej + zapas. */
  poKrokuSilnika() {
    let maks = 0;
    const S = this._stare;
    for (const s of this.o) {
      const B = s.pudlo, ob = s.obrys, m = s.model;
      for (let q = 0; q < 6; q++) S[q] = B[q];
      B[0] = B[1] = B[2] = Infinity; B[3] = B[4] = B[5] = -Infinity;
      for (let k = 0; k < 2; k++) {
        const r = k === 0 ? s.poprz : m.ramaM;
        for (let c = 0; c < 8; c++) {
          const x = (c & 1 ? ob.x1 : ob.x0) + r.sh[0], y = (c & 2 ? ob.y1 : ob.y0) + r.sh[1], z = (c & 4 ? ob.z1 : ob.z0) + r.sh[2], R = r.R;
          const wx = r.pos[0] + R[0] * x + R[1] * y + R[2] * z, wy = r.pos[1] + R[3] * x + R[4] * y + R[5] * z, wz = r.pos[2] + R[6] * x + R[7] * y + R[8] * z;
          if (wx < B[0]) B[0] = wx; if (wy < B[1]) B[1] = wy; if (wz < B[2]) B[2] = wz;
          if (wx > B[3]) B[3] = wx; if (wy > B[4]) B[4] = wy; if (wz > B[5]) B[5] = wz;
        }
      }
      const zap = s.mapa.cell * 2 + (s.stan?.odgiecia.zapas || 0);
      B[0] -= zap; B[1] -= zap; B[2] -= zap; B[3] += zap; B[4] += zap; B[5] += zap;
      for (let q = 0; q < 6; q++) { const d = Math.abs(B[q] - S[q]); if (!(d <= maks)) maks = d; }
    }
    this.ruch += maks;
    this._siatka = this._zbudujSiatke();
  }

  _zbudujSiatke() {
    const n = this.o.length, ile = this._ile, wpisy = this._wpisy;
    if (n < 8 || n > LIMIT) return false;
    ile.fill(0);
    for (let i = 0; i < n; i++) {
      const B = this.o[i].pudlo;
      const x0 = Math.floor((B[0] - MARGINES) / KOMORKA), x1 = Math.floor((B[3] + MARGINES) / KOMORKA);
      const y0 = Math.floor((B[1] - MARGINES) / KOMORKA), y1 = Math.floor((B[4] + MARGINES) / KOMORKA);
      // Teleport albo bardzo rozległa bryła: w tym kroku bez indeksu.
      if (!((x1 - x0 + 1) * (y1 - y0 + 1) <= 128)) return false;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const h = kubel(x, y), k = h * LIMIT + ile[h];
        // Zachowaj kolejność okrętów i rozstrzyganie remisów przy tym samym czasie zderzenia.
        if (ile[h] && wpisy[k - 1] === i) continue;
        wpisy[k] = i;
        ile[h]++;
      }
    }
    return true;
  }

  /**
   * Odcinek ruchu środka odłamka w świecie a (koniec poprzedniego kroku) → b (koniec tego kroku): najwcześniejsze wejście
   * w bryłę któregoś okrętu. out ← { okret, s (0…1), x, y, z (świat — punkt na powierzchni wypchnięty o `wypchniecie`
   * po normalnej, rama bieżąca), nx, ny, nz (świat, na zewnątrz), hx, hy, hz (prędkość punktu kadłuba) }. Zwraca true.
   */
  zderzenie(ax, ay, az, bx, by, bz, out) {
    const lx0 = Math.min(ax, bx), ly0 = Math.min(ay, by), lz0 = Math.min(az, bz), lx1 = Math.max(ax, bx), ly1 = Math.max(ay, by), lz1 = Math.max(az, bz);
    const droga = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    const h = this._siatka && droga < MARGINES ? kubel(Math.floor(ax / KOMORKA), Math.floor(ay / KOMORKA)) : -1;
    const n = h < 0 ? this.o.length : this._ile[h];
    // Ominięte pudła są co najmniej o MARGINES od początku. Zaniżony luz najwyżej
    // przyspieszy następny test, zawyżony mógłby go pominąć.
    let best = Infinity, luz = h < 0 ? 1e30 : MARGINES - droga;
    for (let k = 0; k < n; k++) {
      const i = h < 0 ? k : this._wpisy[h * LIMIT + k];
      const s = this.o[i], B = s.pudlo;
      this.licz.testyPudel++;
      if (lx1 < B[0] || lx0 > B[3] || ly1 < B[1] || ly0 > B[4] || lz1 < B[2] || lz0 > B[5]) {
        const g = Math.max(B[0] - lx1, lx0 - B[3], B[1] - ly1, ly0 - B[4], B[2] - lz1, lz0 - B[5]);
        if (g < luz) luz = g;
        continue;
      }
      luz = 0;
      const t = this._odcinek(s, ax, ay, az, bx, by, bz, best, out);
      if (t < best) { best = t; out.okret = i; }
    }
    this.luz = luz;
    if (best === Infinity) return false;
    this.licz.zderzenia++;
    return true;
  }

  // odcinek w ramie okrętu s: najwcześniejsze wejście (< limit) → out (świat), zwraca parametr albo Infinity
  _odcinek(s, ax, ay, az, bx, by, bz, limit, out) {
    const m = s.model, mapa = s.mapa, p = s.poprz, R = p.R, ob = s.obrys;
    this.licz.odcinki++;
    // początek: rama poprzednia (Rᵀ (a − pos) − sh); koniec: rama bieżąca
    { const dx = ax - p.pos[0], dy = ay - p.pos[1], dz = az - p.pos[2];
      _a[0] = R[0] * dx + R[3] * dy + R[6] * dz - p.sh[0]; _a[1] = R[1] * dx + R[4] * dy + R[7] * dz - p.sh[1]; _a[2] = R[2] * dx + R[5] * dy + R[8] * dz - p.sh[2]; }
    m.doRamy(bx, by, bz, _b);
    const c = mapa.cell, od = s.stan?.odgiecia;
    const L = Math.sqrt((_b[0] - _a[0]) ** 2 + (_b[1] - _a[1]) ** 2 + (_b[2] - _a[2]) ** 2);
    let brzeg = null;
    const ile = od && od.n && L > 1e-5 ? od.kandydaci(_a[0], _a[1], _a[2], _b[0], _b[1], _b[2]) : 0;
    if (ile) {
      brzeg = promienWObiekty(s.stan, s.trafienia, _a[0], _a[1], _a[2],
        (_b[0] - _a[0]) / L, (_b[1] - _a[1]) / L, (_b[2] - _a[2]) / L,
        null, L * Math.min(limit, 1), od.kand, ile, _traf);
      if (brzeg) limit = brzeg.t / L;
    }
    const t = this._wejscie(s, limit, L, c, ob, out);
    if (!brzeg || t < limit) return t;
    return this._odbicie(m, limit, brzeg.x, brzeg.y, brzeg.z, brzeg.nx, brzeg.ny, brzeg.nz, out);
  }

  _wejscie(s, limit, L, c, ob, out) {
    const mapa = s.mapa;
    if (Math.max(_a[0], _b[0]) < ob.x0 - c || Math.min(_a[0], _b[0]) > ob.x1 + c || Math.max(_a[1], _b[1]) < ob.y0 - c || Math.min(_a[1], _b[1]) > ob.y1 + c ||
      Math.max(_a[2], _b[2]) < ob.z0 - c || Math.min(_a[2], _b[2]) > ob.z1 + c) return Infinity;
    const n = Math.min(STROJ_LOTU.maksProbek, Math.max(1, Math.ceil(L / STROJ_LOTU.krokProbki)));
    let poprzW = this._wBryle(mapa, _a[0], _a[1], _a[2]);
    let t0 = 0, t1 = -1;
    for (let k = 1; k <= n; k++) {
      const t = Math.min(k / n, limit);
      this.licz.probki++;
      const w = this._wBryle(mapa, _a[0] + (_b[0] - _a[0]) * t, _a[1] + (_b[1] - _a[1]) * t, _a[2] + (_b[2] - _a[2]) * t);
      if (w && !poprzW) { t0 = (k - 1) / n; t1 = t; break; }
      if (t >= limit) break;
      poprzW = w;
    }
    if (t1 < 0) return Infinity;
    // dokładniej: bisekcja wejścia (t0 na zewnątrz, t1 w bryle)
    for (let it = 0; it < 6; it++) {
      const tm = (t0 + t1) * 0.5;
      if (this._wBryle(mapa, _a[0] + (_b[0] - _a[0]) * tm, _a[1] + (_b[1] - _a[1]) * tm, _a[2] + (_b[2] - _a[2]) * tm)) t1 = tm; else t0 = tm;
    }
    const ox = _a[0] + (_b[0] - _a[0]) * t0, oy = _a[1] + (_b[1] - _a[1]) * t0, oz = _a[2] + (_b[2] - _a[2]) * t0;
    const ix = _a[0] + (_b[0] - _a[0]) * t1, iy = _a[1] + (_b[1] - _a[1]) * t1, iz = _a[2] + (_b[2] - _a[2]) * t1;
    // normalna (rama okrętu): skąd wszedł — z góry / z dołu kolumny albo z boku (kierunek do najbliższej pustej kolumny)
    let nx = 0, ny = 0, nz = 0;
    const kol = kolumna(mapa, ox, oy, _c);
    if (kol && oz >= _c.top) nz = 1;
    else if (kol && oz <= _c.bot) nz = -1;
    else {
      // z boku: ściana bryły, którą odcinek przekroczył (kolumna na zewnątrz → kolumna w bryle); kierunek do najbliższej
      // pustej kolumny tylko w zapasie — przy wąskim dziobie wskazywał w bok i odłam w czoło nie dostawał odbicia (12-09)
      const jx = Math.round((ix - mapa.x0) / c), jy = Math.round((iy - mapa.y0) / c);
      nx = Math.round((ox - mapa.x0) / c) - jx; ny = Math.round((oy - mapa.y0) / c) - jy;
      const V = s.V;
      if (nx === 0 && ny === 0 && V && jx >= 0 && jy >= 0 && jx < mapa.W && jy < mapa.H) {
        const src = V.zrodlo[jy * mapa.W + jx];
        if (src >= 0) { const sx = src % mapa.W, sy = (src - sx) / mapa.W; nx = sx - jx; ny = sy - jy; }
      }
      if (nx === 0 && ny === 0) { nx = ox - ix; ny = oy - iy; }
      const l = Math.sqrt(nx * nx + ny * ny) || 1; nx /= l; ny /= l;
      if (nx === 0 && ny === 0) nz = 1;
    }
    return this._odbicie(s.model, t0, ox, oy, oz, nx, ny, nz, out);
  }
  _odbicie(m, t0, ox, oy, oz, nx, ny, nz, out) {
    // punkt wyjścia na zewnątrz (rama bieżąca) → świat; normalna → świat
    const wy = STROJ_LOTU.wypchniecie;
    m.zRamy(ox + nx * wy, oy + ny * wy, oz + nz * wy, _p);
    const Rc = m.ramaM.R;
    out.x = _p[0]; out.y = _p[1]; out.z = _p[2];
    out.nx = Rc[0] * nx + Rc[1] * ny + Rc[2] * nz; out.ny = Rc[3] * nx + Rc[4] * ny + Rc[5] * nz; out.nz = Rc[6] * nx + Rc[7] * ny + Rc[8] * nz;
    // prędkość punktu kadłuba (sztywny ruch ciała głównego)
    const b0 = m.bodies[0], w = b0.angVel, rx = _p[0] - b0.pos.x, ry = _p[1] - b0.pos.y, rz = _p[2] - b0.pos.z;
    out.hx = b0.vel.x + w.y * rz - w.z * ry; out.hy = b0.vel.y + w.z * rx - w.x * rz; out.hz = b0.vel.z + w.x * ry - w.y * rx;
    out.s = t0;
    return t0;
  }
  _wBryle(mapa, x, y, z) {
    if (!kolumna(mapa, x, y, _c)) return false;
    return z > _c.bot && z < _c.top;
  }
}
