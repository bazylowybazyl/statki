// OŚRODEK PLANETY — grunt i woda, które ustępują przed kadłubem. Każdy węzeł szkieletu wchodzący w ziemię albo wodę dostaje
// opór z prawa przebijania (nośność + gęstość · v²). Gdy opór przekracza wytrzymałość kadłuba, nadmiar prędkości idzie w zgniot
// węzła, a grunt ustępuje tylko tak szybko, jak go kadłub zdoła przebić (rozdział jak w modelu Tate'a). Dlatego wolny okręt
// ryje ziemię cały, a szybki wbija się i gniecie jednocześnie; skała gniecie bardziej niż piasek. Bez żadnego progu „katastrofy”.
//
// Zasłanianie wychodzi z samego pola: przednie węzły zgarniają grunt, więc te za nimi trafiają już w gotowy wykop.
// Pętle węzłów czytają i piszą tablice i rejestry (`G.r`, `op.p`), nie argumenty: niewklejone funkcje z liczbami zmiennoprzecinkowymi
// zostawiały na stercie setki kB na krok.
import { KRES_POLA, N, OCZKO, PODLOZE, PoleGruntu, RODZAJ_GRUNTU } from './poleGruntu.js';
import { Opor6 } from './opor6.js';
import { Stepka } from './stepka.js';
import { PoleWody } from './poleWody.js';

/**
 * TONA — ile ton waży jednostka masy okrętu; KADLUB — średnia gęstość kadłuba [t/m³]; z obu wychodzi powierzchnia czoła węzła.
 * opor — współczynnik członu ρ·v² gruntu; unoszenie — ile oporu czołowego wypycha dziób w górę; wal — udział wykopanej ziemi, który
 * zostaje wałem (reszta to wyrzut i ubicie); uderzenieWody — współczynnik uderzenia o lustro; czoloWody — opór czoła, przed którym stoi
 * woda; oporWody — opór ciała zanurzonego; tempo — mnożnik ciążenia wraku: kilometrowy kadłub spadający w prawdziwym tempie wygląda
 * jak na zwolnionym filmie (ten sam powód co `TEMPO` pluska). Żywego okrętu nie dotyczy.
 */
export const OSRODEK = { tona: 22, kadlub: 0.36, opor: 1.2, unoszenie: 0.06, zGlebokosci: 70, wal: 0.6, walPredkosc: 420,
  uderzenieWody: 1.35, czoloWody: 0.8, oporWody: [0.11, 0.0022], kolysanie: 0.45, zalewanie: 46, zgniot: 40, wytrzymalosc: 1, tempo: 2.1 };
export const ZD_F = 14;
const MAKS_ZD = 64, SEKTORY = 32, GRUPY = 12, GF = 12;
const EPS = 0.12;                    // [m/s] poniżej tej prędkości opór maleje do zera: okręt leży, zamiast drżeć
const KAFEL = 32;                    // [oczka] okno pola przesuwa się o wielokrotność kafla fal
const SPIRALA = spirala(60);

export class OsrodekPlanety {
  constructor(k, pole, g) {
    this.k = k; this.g = g; this.ciazenie = g;      // ciazenie — to, które w tym kroku działa na ciało (wrak: × `tempo`)
    this.grunt = new PoleGruntu(k, pole);
    this.woda = new PoleWody({ N, oczko: OCZKO, g });
    this.opor = new Opor6(); this.stepka = new Stepka();
    this.jest = false;               // pole zakotwiczone
    this.wstrzas = false;            // świeży krater: osiadłe wraki sprawdzają podparcie od nowa
    this.luz = 7.5;                  // odstęp poszycia od węzłów (`poszycie`)
    this.oparty = false;             // żywy, zaryty okręt leży na ośrodku (`krokWbity`)
    this.mokro = false;              // przy miejscu zderzenia jest woda
    this.czas = 0; this.wyslany = 0; this._u = 0; this._v = 0;
    this.n = 0; this._miejsce(512);
    this.min = new Float32Array(N * N); this.minT = new Int32Array(N * N); this.tyk = 0;
    this.sektor = new Float64Array(SEKTORY);
    this.grupy = new Float64Array(GRUPY * GF);
    this.zd = new Float32Array(MAKS_ZD * ZD_F); this.nZd = 0;
    this.lista = new Int32Array(1024); this._nl = 0;      // zgniecione węzły kroku
    this.ln = { x: 0, y: 0, z: 0 }; this.ld = { x: 0, y: 0, z: 0 };
    this.siew = kolejnoscBlokow(); this.odkryte = 0;
    this.zapowiedzU = Infinity; this.zapowiedzV = 0; this.zapowiedzK = 0;
    this.akta = new WeakMap();       // na ciało: pęknięcie, przekroje, spoczynek, zalanie
    // odczyt dla stanu lotu i wnętrzności: styk w ostatnim kroku ciała
    this.styk = { ziemia: 0, woda: 0, zanurzenie: 0, wykop: 0, zgniot: 0, predkosc: 0, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0 };
    this.q = new Float64Array(12);   // stałe kroku ciała dla pętli węzłów
  }

  _miejsce(n) {
    const f = () => new Float64Array(n);
    this.ile = n;
    this.idx = new Int32Array(n); this.kom = new Int32Array(n); this.mat = new Uint8Array(n); this.czolo = new Uint8Array(n);
    this.u = f(); this.v = f(); this.dno = f(); this.gl = f(); this.twarz = f(); this.wg = f(); this.twarzW = f();
    // tłumiki węzła: nośność, czoło w ziemi, uderzenie o lustro, czoło w wodzie, opór zanurzonego, kołysanie; wypór [kN]
    this.cn = f(); this.cr = f(); this.cw = f(); this.cz = f(); this.co = f(); this.ck = f(); this.wy = f(); this.ct = f();
    this.nx = f(); this.ny = f(); this.nz = f(); this.tx = f(); this.ty = f(); this.tz = f(); this.rx = f(); this.ry = f(); this.rz = f();
    this.ax = f(); this.ay = f(); this.az = f(); this.ex = f(); this.ey = f(); this.ez = f();
  }

  /** Zapis ciała: nowe odłamy zaczynają od zera poza zalaniem, które dziedziczą. */
  akt(b) {
    let a = this.akta.get(b);
    if (!a) { a = { pek: null, przekroje: null, zalane: this.zalane || 0, ryl: this.czas, stoi: false, ile: 0, t: 0, x: b.pos.x, y: b.pos.y, z: b.pos.z, qx: 0, qy: 0, qz: 0, qw: 0 }; this.akta.set(b, a); }
    return a;
  }

  _czysto() { this.grupy.fill(0); this.nZd = 0; this.stepka.reset(); this.zalane = 0; this.zapowiedzU = Infinity; }

  /** Pole przy miejscu zderzenia (rama planety). Zostaje dawne, jeśli obejmuje też nowe miejsce; dalej okno jedzie za okrętem (`prowadz`). */
  zakotwicz(x, y, z, vx, vy, vz) {
    const G = this.grunt, r = Math.sqrt(x * x + y * y + z * z), vn = (vx * x + vy * y + vz * z) / r;
    const vt = Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - vn * vn));
    if (this.jest) { this._rzut(x, y, z); if (G.wPolu(this._u, this._v, 900)) { this.stepka.reset(); this.zalane = 0; return; } }
    G.zakotwicz(x, y, z, vx, vy, vz, Math.min(2300, vt * 9));
    this._czysto(); this.czas = 0; this.jest = true;
    this.woda.zakotwicz();
    this._rzut(x, y, z);
    this.mokro = false; this.odkryte = 0;
    this._dnoPrzy(this._u, this._v);
  }

  /** Rzut na pole; strona planety za horyzontem nie ma pola (inaczej krater miałby ducha na antypodach). */
  _rzut(x, y, z) {
    const b = this.grunt.baza, w = b[6] * x + b[7] * y + b[8] * z;
    if (!(w > 0)) { this._u = this._v = Infinity; return; }
    const f = this.k.R / w;
    this._u = (b[0] * x + b[1] * y + b[2] * z) * f; this._v = (b[3] * x + b[4] * y + b[5] * z) * f;
  }
  wPolu(x, y, z, zapas) { this._rzut(x, y, z); return this.grunt.wPolu(this._u, this._v, zapas); }

  /** Okno pola idzie za kadłubem: przesuwa się, zanim okręt dojdzie do brzegu. Bez ruszonej ziemi albo daleko — od nowa. */
  prowadz(x, y, z, vx, vy, vz, promien) {
    const G = this.grunt, b = G.baza;
    this._rzut(x, y, z);
    const zapas = Math.min(1800, promien + 200), u = this._u, v = this._v;
    const tu = b[0] * vx + b[1] * vy + b[2] * vz, tv = b[3] * vx + b[4] * vy + b[5] * vz;
    if (G.wPolu(u, v, zapas) && G.wPolu(u + tu * 1.2, v + tv * 1.2, zapas)) return;
    const s = Math.sqrt(tu * tu + tv * tv), k = s > 1 ? Math.min(1900, s * 5) / s : 0;
    const di = Math.round((u + tu * k) / OCZKO / KAFEL) * KAFEL, dj = Math.round((v + tv * k) / OCZKO / KAFEL) * KAFEL;
    if (di === 0 && dj === 0) return;
    if (!(Math.abs(di) < N - 96 && Math.abs(dj) < N - 96) || G.pusty && !this.woda.czynne) { this.jest = false; this.zakotwicz(x, y, z, vx, vy, vz); return; }
    G.przesun(di, dj);
    this.grupy.fill(0); this.zapowiedzU = Infinity;
    if (this.mokro) this.woda.przesun(di, dj);
    this._rzut(x, y, z); this.odkryte = 0; this._dnoPrzy(this._u, this._v);
  }

  // Głębokość wody dla fal: najbliższe 1,5 km od razu, żeby pierwsza fala miała brzeg, reszta po trochu od środka pola.
  _dnoPrzy(u, v) {
    const M = N / 16, a = Math.floor((u / OCZKO + N / 2) / 16), b = Math.floor((v / OCZKO + N / 2) / 16);
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (a + i >= 0 && b + j >= 0 && a + i < M && b + j < M) this._blok(a + i, b + j);
  }
  _wodaW(i, j) { const G = this.grunt, c = Math.min(N - 1, i) + N * Math.min(N - 1, j); G.wys(Math.min(N - 1, i), Math.min(N - 1, j)); return G.lustro[c] > -1e8 ? G.lustro[c] - G.h0[c] : 0; }
  _blok(bi, bj) {
    const B = 16, W = this.woda, i0 = bi * B, j0 = bj * B, a = this._wodaW(i0, j0), b = this._wodaW(i0 + B, j0), c = this._wodaW(i0, j0 + B), d = this._wodaW(i0 + B, j0 + B), e = this._wodaW(i0 + B / 2, j0 + B / 2);
    if (a > 0 || b > 0 || c > 0 || d > 0 || e > 0) this.mokro = true; else return;
    const brzeg = !(a > 0 && b > 0 && c > 0 && d > 0 && e > 0), K = brzeg ? 2 : B;
    for (let j = 0; j < B; j += K) for (let i = 0; i < B; i += K) {
      const g0 = brzeg ? this._wodaW(i0 + i + 1, j0 + j + 1) : 0;
      for (let y = j; y < j + K; y++) for (let x = i; x < i + K; x++) {
        const s = x / B, t = y / B;
        W.ustawGlebokosc(i0 + x + N * (j0 + y), brzeg ? g0 : (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t);
      }
    }
  }

  /**
   * Zderzenie za parę sekund: pole staje w przewidzianym miejscu, a teren pod nim liczy się po trochu w locie. Bez tego cały koszt
   * spadał na krok uderzenia.
   */
  zapowiedz(x, y, z, vx, vy, vz) {
    if (!this.jest || !this.wPolu(x, y, z, 900)) this.zakotwicz(x, y, z, vx, vy, vz);
    const G = this.grunt;
    if (!(Math.abs(this._u - this.zapowiedzU) < 260 && Math.abs(this._v - this.zapowiedzV) < 260)) { this.zapowiedzU = this._u; this.zapowiedzV = this._v; this.zapowiedzK = 0; }
    const i0 = Math.round(this.zapowiedzU / OCZKO) + N / 2, j0 = Math.round(this.zapowiedzV / OCZKO) + N / 2;
    for (let ile = 0; ile < 130 && this.zapowiedzK < SPIRALA.length; this.zapowiedzK += 2) {
      const i = i0 + SPIRALA[this.zapowiedzK], j = j0 + SPIRALA[this.zapowiedzK + 1];
      if (i < 0 || j < 0 || i >= N || j >= N || G.h0[i + N * j] === G.h0[i + N * j]) continue;
      G._teren(i, j, i + N * j); ile++;
    }
  }

  /** Raz na krok świata, także gdy okręt już odleciał: fale, osypywanie, kolejne fragmenty dna, zdarzenia dla obrazu. */
  krok(dt) {
    if (!this.jest) return;
    this.czas += dt;
    this._zamknij();
    for (let i = 0; i < 6 && this.odkryte < this.siew.length; i++) { const q = this.siew[this.odkryte++]; this._blok(q % (N / 16), Math.floor(q / (N / 16))); }
    if (this.mokro) this.woda.krok(dt);
    if (this.grunt.czynne) this.grunt.osyp();
  }

  /** Odkształcenie gruntu w miejscu ramy planety [m]; bez pola 0. */
  zmiana(x, y, z) { if (!this.jest || this.grunt.pusty) return 0; this._rzut(x, y, z); return this.grunt.zmiana(this._u, this._v); }

  /** Kształt okrętu: o ile poszycie sięga niżej niż najniższe węzły szkieletu [m]. */
  poszycie(d, model) {
    let z = Infinity;
    for (let i = 2; i < model.P0.length; i += 3) if (model.P0[i] < z) z = model.P0[i];
    this.luz = Math.max(7.5, Math.min(26, z - d.obrys.z0));
  }

  /**
   * Czy ciało stoi: przez dwie sekundy nie drgnęło o więcej niż ćwierć metra, licząc koniec kadłuba. Sama mała prędkość nie
   * wystarcza, bo od niej zaczyna się każde przewracanie. Zatrzymane ciało nie liczy się, dopóki coś go nie szarpnie.
   */
  stoi(b, dt) {
    // Odłamy, które się przenikają, trącałyby się bez końca: im dłużej nic nie ryje ziemi, tym większy ruch uchodzi za spoczynek.
    const a = this.akt(b), v = b.vel, w = b.angVel, pozno = Math.max(0, Math.min(30, this.czas - a.ryl - 15));
    if (a.stoi) {
      if (!this.wstrzas && v.x * v.x + v.y * v.y + v.z * v.z < 1.5 + pozno) { v.x = v.y = v.z = w.x = w.y = w.z = 0; return true; }
      a.stoi = false; a.ile = 0; a.t = 0;
    }
    a.t += dt;
    if (a.t < 0.5) return false;
    a.t = 0;
    const p = b.pos, q = b.quat, dx = p.x - a.x, dy = p.y - a.y, dz = p.z - a.z, c = Math.min(1, Math.abs(q.x * a.qx + q.y * a.qy + q.z * a.qz + q.w * a.qw));
    a.ile = Math.sqrt(dx * dx + dy * dy + dz * dz) + 2 * Math.sqrt(1 - c * c) * b.radius < 0.25 + 0.15 * pozno ? a.ile + 1 : 0;
    a.x = p.x; a.y = p.y; a.z = p.z; a.qx = q.x; a.qy = q.y; a.qz = q.z; a.qw = q.w;
    if (a.ile >= 4) a.stoi = true;
    return a.stoi;
  }

  /**
   * Ciało okrętu w ośrodku: opór, zgniot i wykop. `szczelny` — kadłub żywego okrętu; rozbity nabiera wody, odkąd jej dotknie.
   * Zwraca true, gdy coś dotyka ziemi albo wody.
   */
  cialo(D, b, dt, szczelny) {
    const S = this.styk, s = b.nodeStore, O = OSRODEK, Q = this.q, m = D._refreshRot(b), cs = b.cellSize;
    S.ziemia = S.woda = S.zanurzenie = S.wykop = S.zgniot = S.predkosc = 0; S.x0 = S.y0 = S.z0 = Infinity; S.x1 = S.y1 = S.z1 = -Infinity;
    if (this.ile < s.count) this._miejsce(s.count * 2);
    const mw = b.mass / Math.max(1, b.activeNodes) * O.tona, bok = Math.cbrt(mw / O.kadlub), pole = bok * bok, akt = this.akt(b);
    const Ph = O.wytrzymalosc * D.config.crushStrength * b.collisionArmor / cs * mw / pole;      // [kPa] wytrzymałość kadłuba na zgniot
    Q[0] = b.pos.x - this.k.x; Q[1] = b.pos.y - this.k.y; Q[2] = b.pos.z; Q[3] = bok; Q[4] = pole; Q[5] = Ph; Q[6] = mw; Q[7] = Math.max(1.35 * OCZKO, 0.76 * bok); Q[8] = dt;
    if (!this._sufit(b)) return false;
    this._zbierz(b, m);
    const n = this.n;
    if (n === 0) return false;
    const zal = szczelny ? 0 : Math.min(1, akt.zalane / O.zalewanie);
    Q[10] = (1 / O.kadlub) * (1 - zal * zal * (3 - 2 * zal) * 0.78) * this.ciazenie * mw;        // wypór zanurzonego węzła [kN]
    this.stepka.zacznij(b);
    this._opory(b, S);
    this.opor.rozwiaz(D, b, m, dt, O.tona);
    this._sily(b, false);
    if (this._tarcie(b)) { this.opor.rozwiaz(D, b, m, dt, O.tona); this._sily(b, true); }
    if (S.woda > 0 && !szczelny) { akt.zalane += dt; this.zalane = Math.max(this.zalane, akt.zalane); }
    this.stepka.krok(D, b, m, dt, O.tona, akt);
    this._ustap(D, b, m, S, akt);
    return true;
  }

  // Najwyższy grunt albo lustro pod ciałem z rzadkiej, stałej kratki: węzły ponad nim nie pytają o teren, a ciało wysoko nad
  // ziemią kończy od razu.
  _sufit(b) {
    const Q = this.q, G = this.grunt, zasieg = b.radius + (b._maxDisp || 0) + b.cellSize;
    this._rzut(Q[0], Q[1], Q[2]);
    if (!G.wPolu(this._u, this._v, -zasieg * 0.5)) return false;
    const krok = zasieg > 500 ? 16 : zasieg > 200 ? 8 : 4, ile = Math.ceil(zasieg / OCZKO / krok);
    const u0 = Math.round((this._u / OCZKO + N / 2) / krok), v0 = Math.round((this._v / OCZKO + N / 2) / krok);
    let sufit = -Infinity;
    for (let j = -ile; j <= ile; j++) for (let i = -ile; i <= ile; i++) {
      const a = Math.max(8, Math.min(N - 9, (u0 + i) * krok)), c = a + N * Math.max(8, Math.min(N - 9, (v0 + j) * krok));
      if (G.h0[c] !== G.h0[c]) G._teren(a, (c - a) / N, c);
      const h = G.h0[c] + G.dz[c];
      if (h > sufit) sufit = h; if (G.lustro[c] > sufit) sufit = G.lustro[c];
    }
    Q[9] = sufit + 0.45 * krok * OCZKO + 60;
    return Math.sqrt(Q[0] * Q[0] + Q[1] * Q[1] + Q[2] * Q[2]) - this.k.R - zasieg <= Q[9];
  }

  // Wychylenie lustra w miejscu rejestrów `r[0]`, `r[1]` → `r[2]`.
  _lustro(r) {
    const W = this.woda;
    if (!this.mokro || !W.czynne) { r[2] = 0; return; }
    const x = r[0] / OCZKO + N / 2, y = r[1] / OCZKO + N / 2, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, c = i + N * j, e = W.eta;
    r[2] = (e[c] * (1 - a) + e[c + 1] * a) * (1 - b) + (e[c + N] * (1 - a) + e[c + N + 1] * a) * b;
  }

  // Węzły, które dotykają ziemi, wody albo mają je przed sobą na drodze ruchu.
  _zbierz(b, m) {
    const Q = this.q, G = this.grunt, B = G.baza, r = G.r, R = this.k.R, s = b.nodeStore, v = b.vel, w = b.angVel, pol = this.luz, bok = Q[3], tyk = ++this.tyk;
    const wx = w.x, wy = w.y, wz = w.z, przed = 0.55 * bok + Q[7] * 0.6;
    let n = 0;
    for (let i = 0; i < s.count; i++) {
      if (!s.active[i]) continue;
      const x = s.x[i], y = s.y[i], z = s.z[i];
      const rx = m[0] * x + m[1] * y + m[2] * z, ry = m[3] * x + m[4] * y + m[5] * z, rz = m[6] * x + m[7] * y + m[8] * z;
      const X = Q[0] + rx, Y = Q[1] + ry, Z = Q[2] + rz, d = Math.sqrt(X * X + Y * Y + Z * Z), dno = d - R - pol;
      if (dno > Q[9]) continue;
      const f = R / (B[6] * X + B[7] * Y + B[8] * Z), uu = (B[0] * X + B[1] * Y + B[2] * Z) * f, vv = (B[3] * X + B[4] * Y + B[5] * Z) * f;
      if (!(uu > -KRES_POLA && uu < KRES_POLA && vv > -KRES_POLA && vv < KRES_POLA)) continue;
      r[0] = uu; r[1] = vv; G.probka();
      const H = r[2], su = r[3], sv = r[4], c = G.c, lustro = G.lustro[c];
      let wg = -1;
      if (lustro > -1e8) { this._lustro(r); wg = lustro + r[2] - dno; }
      const nisko = dno <= G.h0[c] + 90;
      if (!nisko && wg <= 0) continue;
      const ax = X / d, ay = Y / d, az = Z / d;
      let nx = ax, ny = ay, nz = az;
      if (nisko) { const up = 1 / Math.sqrt(1 + su * su + sv * sv); nx = (nx - su * B[0] - sv * B[3]) * up; ny = (ny - su * B[1] - sv * B[4]) * up; nz = (nz - su * B[2] - sv * B[5]) * up; }
      const vx = v.x + wy * rz - wz * ry, vy = v.y + wz * rx - wx * rz, vz = v.z + wx * ry - wy * rx, vn = vx * nx + vy * ny + vz * nz;
      let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz;
      const vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (vt > 1e-6) { tx /= vt; ty /= vt; tz /= vt; }
      // Czoło: ile ziemi albo wody stoi przed węzłem na drodze ruchu.
      let twarz = 0, twarzW = 0;
      if (vt > 0.5) {
        const ua = uu + (B[0] * tx + B[1] * ty + B[2] * tz) * przed, va = vv + (B[3] * tx + B[4] * ty + B[5] * tz) * przed;
        if (ua > -KRES_POLA && ua < KRES_POLA && va > -KRES_POLA && va < KRES_POLA) {
          r[0] = ua; r[1] = va; G.probka();
          twarz = Math.max(0, Math.min(1, (r[2] - dno - 0.12 * bok) / bok));
          const lu = G.lustro[G.c];
          if (lu > -1e8 && wg > 0) { this._lustro(r); twarzW = Math.max(0, Math.min(1 - twarz, (lu + r[2] - dno) / bok)); }
        }
      }
      const gl = H - dno;
      if (gl <= 0 && twarz <= 0 && wg <= 0) continue;
      this.idx[n] = i; this.kom[n] = c; this.mat[n] = G.rodzaj[c]; this.u[n] = uu; this.v[n] = vv; this.dno[n] = dno; this.gl[n] = gl; this.twarz[n] = twarz; this.wg[n] = wg; this.twarzW[n] = twarzW;
      this.nx[n] = nx; this.ny[n] = ny; this.nz[n] = nz; this.tx[n] = tx; this.ty[n] = ty; this.tz[n] = tz; this.rx[n] = rx; this.ry[n] = ry; this.rz[n] = rz;
      this.ax[n] = ax; this.ay[n] = ay; this.az[n] = az;
      n++;
      if (gl > 0) {
        // Najniższy węzeł w kolumnie niesie ciężar, wyższe stoją na nim.
        for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const e = c + p + N * q; if (this.minT[e] !== tyk || this.min[e] > dno) { this.minT[e] = tyk; this.min[e] = dno; } }
      }
    }
    this.n = n;
  }

  _sigma(q) { return PODLOZE[this.mat[q]].sigma * (1 + Math.max(0, this.grunt.h0[this.kom[q]] - this.dno[q]) / OSRODEK.zGlebokosci); }

  _opory(b, S) {
    const O = OSRODEK, Q = this.q, op = this.opor, p = op.p, v = b.vel, w = b.angVel, s = b.nodeStore, bok = Q[3], pole = Q[4], Ph = Q[5], mw = Q[6];
    const e = O.unoszenie, l = 1 / Math.sqrt(1 + e * e);
    op.zeruj();
    for (let q = 0; q < this.n; q++) {
      const rx = this.rx[q], ry = this.ry[q], rz = this.rz[q], nx = this.nx[q], ny = this.ny[q], nz = this.nz[q], tx = this.tx[q], ty = this.ty[q], tz = this.tz[q];
      const vx = v.x + w.y * rz - w.z * ry, vy = v.y + w.z * rx - w.x * rz, vz = v.z + w.x * ry - w.y * rx;
      const un = -(vx * nx + vy * ny + vz * nz), vt = vx * tx + vy * ty + vz * tz;
      this.cn[q] = this.cr[q] = this.cw[q] = this.cz[q] = this.co[q] = this.ck[q] = this.wy[q] = this.ct[q] = 0; this.czolo[q] = 0;
      p[4] = rx; p[5] = ry; p[6] = rz;
      if (this.gl[q] > 0 || this.twarz[q] > 0) {
        const M = PODLOZE[this.mat[q]], sig = M.sigma * (1 + Math.max(0, this.grunt.h0[this.kom[q]] - this.dno[q]) / O.zGlebokosci), ro = O.opor * M.gestosc;
        if (this.gl[q] > 0 && this.dno[q] <= this.min[this.kom[q]] + 0.45 * bok) {
          this.czolo[q] = 1;
          if (un > 0) { p[0] = this.cn[q] = Math.min(Ph, sig + ro * un * un) * pole / Math.max(un, EPS); p[1] = nx; p[2] = ny; p[3] = nz; op.tlumik(); }
        }
        if (this.twarz[q] > 0 && vt > 0) {
          p[0] = this.cr[q] = Math.min(Ph, 0.8 * sig + ro * vt * vt) * pole * this.twarz[q] / Math.max(vt, EPS);
          p[1] = (tx - e * nx) * l; p[2] = (ty - e * ny) * l; p[3] = (tz - e * nz) * l; op.tlumik();
        }
      }
      const wg = this.wg[q];
      if (wg <= 0) continue;
      // Woda: wypór, opór ciała zanurzonego i uderzenie czoła o lustro. Wejście z dużą prędkością otwiera jamę w polu fal, więc
      // dalsze węzły lecą w powietrzu, dopóki woda się nad nimi nie zamknie.
      const ax = this.ax[q], ay = this.ay[q], az = this.az[q], udzial = Math.min(1, wg / bok), v2 = Math.sqrt(vx * vx + vy * vy + vz * vz), wdol = -(vx * ax + vy * ay + vz * az), i = this.idx[q];
      S.woda++; if (wg > S.zanurzenie) S.zanurzenie = wg;
      if (wg < bok) {
        if (s.x[i] < S.x0) S.x0 = s.x[i]; if (s.x[i] > S.x1) S.x1 = s.x[i];
        if (s.y[i] < S.y0) S.y0 = s.y[i]; if (s.y[i] > S.y1) S.y1 = s.y[i];
        if (s.z[i] < S.z0) S.z0 = s.z[i]; if (s.z[i] > S.z1) S.z1 = s.z[i];
      }
      p[0] = this.wy[q] = Q[10] * udzial; p[1] = ax; p[2] = ay; p[3] = az; op.sila();
      // Kołysanie w pionie oddaje energię falom: bez tego kadłub buja się kilka minut.
      p[0] = this.ck[q] = O.kolysanie * mw * udzial; op.tlumik();
      if (wg < 1.6 * bok && wdol > 0) { p[0] = this.cw[q] = Math.min(Ph, O.uderzenieWody * wdol * wdol) * pole / Math.max(wdol, EPS); op.tlumik(); }
      if (this.twarzW[q] > 0 && vt > 1) {
        p[0] = this.cz[q] = Math.min(Ph, O.czoloWody * vt * vt) * pole * this.twarzW[q] / vt;
        p[1] = (tx - e * ax) * l; p[2] = (ty - e * ay) * l; p[3] = (tz - e * az) * l; op.tlumik();
      }
      if (v2 > 0.05) { p[0] = this.co[q] = (O.oporWody[0] + O.oporWody[1] * v2) * mw * udzial; p[1] = this.ex[q] = vx / v2; p[2] = this.ey[q] = vy / v2; p[3] = this.ez[q] = vz / v2; op.tlumik(); }
    }
  }

  // Tarcie z prawdziwego nacisku, po rozwiązaniu siły nośnej.
  _tarcie(b) {
    const op = this.opor, p = op.p, v = b.vel, w = b.angVel;
    op.zeruj();
    for (let q = 0; q < this.n; q++) {
      if (this.cn[q] === 0) continue;
      const rx = this.rx[q], ry = this.ry[q], rz = this.rz[q];
      const vx = v.x + w.y * rz - w.z * ry, vy = v.y + w.z * rx - w.x * rz, vz = v.z + w.x * ry - w.y * rx;
      const un = -(vx * this.nx[q] + vy * this.ny[q] + vz * this.nz[q]), vt = vx * this.tx[q] + vy * this.ty[q] + vz * this.tz[q];
      if (un <= 0) continue;
      p[0] = this.ct[q] = PODLOZE[this.mat[q]].tarcie * this.cn[q] * un / Math.max(Math.abs(vt), EPS);
      p[1] = this.tx[q]; p[2] = this.ty[q]; p[3] = this.tz[q]; p[4] = rx; p[5] = ry; p[6] = rz; op.tlumik();
    }
    return op.jest;
  }

  // Siły ośrodka na węzłach po rozwiązaniu ruchu, dla łamania stępki. Muszą być WSZYSTKIE: przekrój dostaje różnicę między nimi
  // a masą razy przyspieszenie, więc każda pominięta siła łamałaby kadłub sama z siebie.
  _sily(b, tarcie) {
    const v = b.vel, w = b.angVel, e = OSRODEK.unoszenie, l = 1 / Math.sqrt(1 + e * e), F = this.stepka.F;
    for (let q = 0; q < this.n; q++) {
      const rx = this.rx[q], ry = this.ry[q], rz = this.rz[q], tx = this.tx[q], ty = this.ty[q], tz = this.tz[q], i = 3 * this.idx[q];
      const vx = v.x + w.y * rz - w.z * ry, vy = v.y + w.z * rx - w.x * rz, vz = v.z + w.x * ry - w.y * rx;
      if (tarcie) { const c = -this.ct[q] * (vx * tx + vy * ty + vz * tz); F[i] += c * tx; F[i + 1] += c * ty; F[i + 2] += c * tz; continue; }
      const nx = this.nx[q], ny = this.ny[q], nz = this.nz[q], ax = this.ax[q], ay = this.ay[q], az = this.az[q];
      const g = -this.cn[q] * (vx * nx + vy * ny + vz * nz);
      const dx = (tx - e * nx) * l, dy = (ty - e * ny) * l, dz = (tz - e * nz) * l, h = -this.cr[q] * (vx * dx + vy * dy + vz * dz);
      let fx = g * nx + h * dx, fy = g * ny + h * dy, fz = g * nz + h * dz;
      if (this.wg[q] > 0) {
        const a = this.wy[q] - (this.cw[q] + this.ck[q]) * (vx * ax + vy * ay + vz * az);
        const gx = (tx - e * ax) * l, gy = (ty - e * ay) * l, gz = (tz - e * az) * l, c = -this.cz[q] * (vx * gx + vy * gy + vz * gz);
        const o = this.co[q] === 0 ? 0 : -this.co[q] * (vx * this.ex[q] + vy * this.ey[q] + vz * this.ez[q]);
        fx += a * ax + c * gx + (o === 0 ? 0 : o * this.ex[q]); fy += a * ay + c * gy + (o === 0 ? 0 : o * this.ey[q]); fz += a * az + c * gz + (o === 0 ? 0 : o * this.ez[q]);
      }
      F[i] += fx; F[i + 1] += fy; F[i + 2] += fz;
    }
  }

  // Druga połowa kroku: ile prędkości zostało węzłowi, tyle bierze grunt (wykop), a nadmiar ponad granicę przebijania — kadłub.
  _ustap(D, b, m, S, akt) {
    const O = OSRODEK, Q = this.q, G = this.grunt, W = this.woda, v = b.vel, w = b.angVel, B = G.baza, n = this.n, bok = Q[3], pole = Q[4], Ph = Q[5], r = Q[7], dt = Q[8], ZGN = O.zgniot;
    if (this.lista.length < n) this.lista = new Int32Array(n * 2);
    this._nl = 0;
    let cu = 0, cv = 0, waga = 0, zgn = 0, stempel = 0, unos = 0;
    for (let q = 0; q < n; q++) if (this.gl[q] > 0 || this.twarz[q] > 0) { cu += this.u[q]; cv += this.v[q]; waga++; }
    if (waga) { cu /= waga; cv /= waga; }
    this.sektor.fill(0);
    for (let q = 0; q < n; q++) if (this.gl[q] > 0 || this.twarz[q] > 0) {
      const du = this.u[q] - cu, dv = this.v[q] - cv, a = sektor(du, dv), l = Math.sqrt(du * du + dv * dv);
      if (l > this.sektor[a]) this.sektor[a] = l;
    }
    for (let q = 0; q < n; q++) {
      const rx = this.rx[q], ry = this.ry[q], rz = this.rz[q], nx = this.nx[q], ny = this.ny[q], nz = this.nz[q];
      const vx = v.x + w.y * rz - w.z * ry, vy = v.y + w.z * rx - w.x * rz, vz = v.z + w.x * ry - w.y * rx;
      const vt = Math.max(0, vx * this.tx[q] + vy * this.ty[q] + vz * this.tz[q]);
      if (this.czolo[q] || this.twarz[q] > 0) {
        const un = this.czolo[q] ? Math.max(0, -(vx * nx + vy * ny + vz * nz)) : 0, ut = this.twarz[q] > 0.05 ? vt : 0, wchodzi = Math.sqrt(un * un + ut * ut);
        S.ziemia++; if (wchodzi > S.predkosc) S.predkosc = wchodzi;
        const granica = Math.sqrt(Math.max(0, Ph - this._sigma(q)) / (O.opor * PODLOZE[this.mat[q]].gestosc)), nadmiar = wchodzi - granica;
        if (nadmiar > 4 && wchodzi > ZGN) {
          if (!stempel) stempel = D._nextContactStamp();
          this._zgniec(D, b, m, q, (nx * un - this.tx[q] * ut) / wchodzi, (ny * un - this.ty[q] * ut) / wchodzi, (nz * un - this.tz[q] * ut) / wchodzi, nadmiar, dt, stempel); zgn++;
        }
        // Oparty kadłub nie kopie. Grunt dopasowuje się do niego jeszcze chwilę po ryciu, potem trzyma: odłamy, które leżą jeden na
        // drugim, wypychają się w dół i wierciłyby się w ziemię bez końca.
        if (un < 1.5 && vt < 3) {
          if (this.czolo[q] && this.gl[q] > 1) { if (this.czas - akt.ryl < 1.5) G.wygniec(this.u[q], this.v[q], r, this.dno[q]); else if (this.gl[q] - 1 > unos) unos = this.gl[q] - 1; }
        } else if (this.czas - akt.ryl > 1.5 && wchodzi < 9) { if (this.czolo[q] && this.gl[q] > unos) unos = this.gl[q]; }
        else {
          if (wchodzi > 9) akt.ryl = this.czas;
          const obj = G.wygniec(this.u[q], this.v[q], r, this.dno[q]);
          if (obj > 1) { S.wykop += obj; this._odloz(q, obj - G.luzne, G.luzne, cu, cv, r, wchodzi, vt); }
        }
      }
      if (this.cw[q] > 0 || this.cz[q] > 0) {
        const X = this.ax[q], Y = this.ay[q], Z = this.az[q], wdol = -(vx * X + vy * Y + vz * Z), granica = Math.sqrt(Ph / O.uderzenieWody);
        const wd = this.cw[q] > 0 ? Math.max(0, wdol) : 0, wp = vt * this.twarzW[q], wv = Math.sqrt(wd * wd + wp * wp);
        if (wv > granica && wv > ZGN) {
          if (!stempel) stempel = D._nextContactStamp();
          this._zgniec(D, b, m, q, (X * wd - this.tx[q] * wp) / wv, (Y * wd - this.ty[q] * wp) / wv, (Z * wd - this.tz[q] * wp) / wv, wv - granica, dt, stempel); zgn++;
        }
        if (wdol > S.predkosc) S.predkosc = wdol;
        // Szybkie wejście trzyma jamę otwartą: ciśnienie dynamiczne przeciw ciśnieniu wody. Głębiej zatopiony kadłub lustra nie rusza.
        const jama = wv * wv / (2.2 * this.g) + 6;
        if (this.wg[q] > Math.max(1.6 * bok, jama)) continue;
        const poz = Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - wdol * wdol));
        if (wdol > 3 || poz > 12) {
          W.wcisnij(this.u[q], this.v[q], r * 1.15, Math.max(this.dno[q] - G.lustro[this.kom[q]], -jama), Math.max(wdol, 0.8 * poz) + 5);
          this._grupa(4, q, pole * (Math.max(0, wdol) + 0.25 * poz) * dt * 0.35, wdol, r, vx, vy, vz, poz);
        }
        if (poz > 4) { const a = Math.min(60, 0.03 * poz * poz / bok + 0.2 * poz); W.pchnij(this.u[q], this.v[q], r * 1.2, a * (B[0] * vx + B[1] * vy + B[2] * vz) / poz, a * (B[3] * vx + B[4] * vy + B[5] * vz) / poz, dt); }
      }
    }
    S.zgniot = zgn;
    if (unos > 0) {
      const k = Math.min(0.3, 0.12 * unos) / Math.sqrt(Q[0] * Q[0] + Q[1] * Q[1] + Q[2] * Q[2]);
      b.pos.x += Q[0] * k; b.pos.y += Q[1] * k; b.pos.z += Q[2] * k; b._hashTick = -1;
    }
    if (zgn) { D._breakOverloaded(b, this.lista, this._nl); b.meshDirty = true; b._hashTick = -1; }
    if (S.wykop > 0 || zgn || v.x * v.x + v.y * v.y + v.z * v.z > 0.6) D.wake(b, D.config.wakeHoldFrames);
  }

  _zgniec(D, b, m, q, ex, ey, ez, predkosc, dt, stempel) {
    const ln = this.ln, ld = this.ld, i = this.idx[q], los = this.grunt.losuj() - 0.5, los2 = this.grunt.losuj() - 0.5;
    ln.x = m[0] * ex + m[3] * ey + m[6] * ez; ln.y = m[1] * ex + m[4] * ey + m[7] * ez; ln.z = m[2] * ex + m[5] * ey + m[8] * ez;
    // Wyboczenie w bok, za każdym razem inne — inaczej kadłub składa się jak harmonijka.
    ld.x = ln.y * los - ln.z * los2; ld.y = ln.z * 0.3 - ln.x * los; ld.z = ln.x * los2 - ln.y * 0.3;
    if (D._crushNodeV2(b, i, ln, ld, 0.7, Math.min(1.5 * b.cellSize, predkosc * dt), predkosc, stempel, predkosc * dt)) this.lista[this._nl++] = i;
  }

  // Wykopana ziemia: część zostaje wałem na brzegu śladu, reszta idzie w wyrzut i ubicie. Luźna, już usypana, jest tylko pchana dalej.
  _odloz(q, obj, luzne, cu, cv, r, predkosc, vt) {
    const O = OSRODEK, G = this.grunt, du = this.u[q] - cu, dv = this.v[q] - cv, l = Math.sqrt(du * du + dv * dv);
    const wyrzut = Math.min(0.55, predkosc / O.walPredkosc * 0.5), a = l > 1 ? Math.atan2(dv, du) : 2 * Math.PI * G.losuj();
    const kat = a + (G.losuj() - 0.5) * 0.7, brzeg = Math.max(this.sektor[sektor(Math.cos(kat), Math.sin(kat))], 0.6 * r);
    // Wał stoi odsunięty od krawędzi, inaczej cały osypuje się z powrotem do wykopu.
    const d = brzeg + r * (0.9 + 1.3 * G.losuj() ** 2) + 0.16 * brzeg * G.losuj();
    G.usyp(cu + Math.cos(kat) * d, cv + Math.sin(kat) * d, r * (0.8 + 0.7 * G.losuj()), obj * O.wal * (1 - wyrzut) + luzne * 0.94);
    // Część wyrzutu spada dalej cienkim, nierównym kocem.
    if (wyrzut > 0.08 && G.losuj() < 0.3) {
      const b2 = a + (G.losuj() - 0.5) * 1.6, d2 = brzeg * (1.25 + 0.9 * G.losuj()) + r * 4;
      G.usyp(cu + Math.cos(b2) * d2, cv + Math.sin(b2) * d2, r * (2.2 + 2.4 * G.losuj()), obj * wyrzut * 1.3);
    }
    if (this.mat[q] < RODZAJ_GRUNTU.MUL) this._grupa(this.mat[q], q, obj * (0.12 + wyrzut) + luzne * 0.06, predkosc, r, this.tx[q], this.ty[q], this.tz[q], vt);
  }

  // Zdarzenia wyrzutu: bliskie węzły łączą się w jedno miejsce. [rodzaj, obj, u, v, vmax, r, tx, ty, tz, czas]
  _grupa(rodzaj, q, obj, predkosc, r, tx, ty, tz, vt) {
    const A = this.grupy, u = this.u[q], v = this.v[q];
    if (!(obj > 0)) return;
    let g = -1, wolna = -1, najm = Infinity, slaba = 0;
    for (let i = 0; i < GRUPY; i++) {
      const o = i * GF;
      if (A[o + 1] === 0) { if (wolna < 0) wolna = i; continue; }
      if (A[o + 1] < najm) { najm = A[o + 1]; slaba = i; }
      if (A[o] === rodzaj && (A[o + 2] - u) ** 2 + (A[o + 3] - v) ** 2 < 120 * 120) { g = i; break; }
    }
    if (g < 0) {
      if (wolna < 0) { if (obj < najm) return; wolna = slaba; }
      g = wolna; const o = g * GF; A.fill(0, o, o + GF); A[o] = rodzaj; A[o + 2] = u; A[o + 3] = v; A[o + 9] = this.czas;
    }
    const o = g * GF, l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1, s = Math.max(1, Math.sqrt(vt * vt + predkosc * predkosc)), k = obj / (A[o + 1] + obj);
    A[o + 1] += obj; A[o + 2] += (u - A[o + 2]) * k; A[o + 3] += (v - A[o + 3]) * k;
    if (predkosc > A[o + 4]) A[o + 4] = predkosc;
    A[o + 5] = Math.max(A[o + 5], r + Math.sqrt((A[o + 2] - u) ** 2 + (A[o + 3] - v) ** 2));
    const t = Math.min(1, vt / s); A[o + 6] += (tx / l * t - A[o + 6]) * k; A[o + 7] += (ty / l * t - A[o + 7]) * k; A[o + 8] += (tz / l * t - A[o + 8]) * k;
  }

  /**
   * Spadający wrak uderza w ziemię (punkt i prędkość w ramie planety, `r` — promień ciała, `v` — prędkość wyrzutu): jedno wielkie zdarzenie
   * od razu przy styku. Węzły połamanego, rzadkiego szkieletu same sypią tylko kępki, a z daleka uderzenie ginęło. Obraz, bez wpływu na ciało.
   */
  rozbryzg(x, y, z, r, v, vx, vy, vz) {
    if (!this.jest) return false;
    this._rzut(x, y, z);
    const G = this.grunt, u = this._u, w = this._v, A = this.grupy;
    if (!G.wPolu(u, w)) return false;
    G.probkaW(u, w);
    if (G.lustro[G.c] > -1e8) return false;                                    // wodę rzuca plusk
    let g = 0;
    for (let i = 0; i < GRUPY; i++) { if (A[i * GF + 1] === 0) { g = i; break; } if (A[i * GF + 1] < A[g * GF + 1]) g = i; }
    // Poślizg najwyżej do 0,45: powyżej obraz robi z wyrzutu dwa odkosy bruzdy zamiast wieńca.
    const o = g * GF, d = Math.sqrt(x * x + y * y + z * z), n = (vx * x + vy * y + vz * z) / (d * d), tx = vx - n * x, ty = vy - n * y, tz = vz - n * z, s = 0.45 / Math.max(1, Math.sqrt(vx * vx + vy * vy + vz * vz));
    A[o] = G.rodzaj[G.c]; A[o + 1] = 0.02 * r * r * r; A[o + 2] = u; A[o + 3] = w; A[o + 4] = v; A[o + 5] = r; A[o + 6] = tx * s; A[o + 7] = ty * s; A[o + 8] = tz * s; A[o + 9] = this.czas - 1;
    return true;
  }

  // Dojrzałe grupy stają się zdarzeniami dla obrazu.
  _zamknij() {
    const A = this.grupy, G = this.grunt, B = G.baza, R = this.k.R, Z = this.zd;
    for (let i = 0; i < GRUPY; i++) {
      const o = i * GF, woda = A[o] === 4;
      if (A[o + 1] === 0 || this.czas - A[o + 9] < (woda ? 0.2 : 0.09)) continue;
      const u = A[o + 2], v = A[o + 3], obj = A[o + 1];
      A[o + 1] = 0;
      if (!(obj > (woda ? 3000 : 400) && A[o + 4] > (woda ? 14 : 4)) || this.nZd >= MAKS_ZD || !G.wPolu(u, v)) continue;
      const H = G.probkaW(u, v), c = G.c, su = woda ? 0 : G.r[3], sv = woda ? 0 : G.r[4], h = woda && G.lustro[c] > -1e8 ? G.lustro[c] : Math.max(H, G.h0[c]);
      const x = B[0] * u + B[3] * v + B[6] * R, y = B[1] * u + B[4] * v + B[7] * R, z = B[2] * u + B[5] * v + B[8] * R, d = Math.sqrt(x * x + y * y + z * z), f = (R + h) / d, up = 1 / Math.sqrt(1 + su * su + sv * sv), e = this.nZd++ * ZD_F;
      Z[e] = x * f; Z[e + 1] = y * f; Z[e + 2] = z * f;
      Z[e + 3] = (x / d - su * B[0] - sv * B[3]) * up; Z[e + 4] = (y / d - su * B[1] - sv * B[4]) * up; Z[e + 5] = (z / d - su * B[2] - sv * B[5]) * up;
      Z[e + 6] = A[o + 6]; Z[e + 7] = A[o + 7]; Z[e + 8] = A[o + 8];
      Z[e + 9] = A[o + 4]; Z[e + 10] = Math.min(350, A[o + 5]); Z[e + 11] = obj; Z[e + 12] = A[o]; Z[e + 13] = G.losuj();
    }
  }

  /** Wybuch przy gruncie (rama planety, promień kadłubowy r): krater, gdy sięga ziemi. */
  wybuch(x, y, z, r) {
    if (!this.jest) return;
    this._rzut(x, y, z);
    const G = this.grunt, u = this._u, v = this._v;
    if (!G.wPolu(u, v, r)) return;
    const H = G.probkaW(u, v), h = Math.sqrt(x * x + y * y + z * z) - this.k.R - H, sila = Math.max(0, 1 - Math.max(0, h) / (1.4 * r));
    if (sila <= 0.05) return;
    this.wstrzas = true;
    if (G.lustro[G.c] > -1e8) { this.woda.wcisnij(u, v, r, -r * 0.8 * sila, 400); return; }
    G.krater(u, v, r * (0.55 + 0.45 * sila), r * 0.32 * sila / Math.sqrt(PODLOZE[G.rodzaj[G.c]].sigma / 3000));
  }

  /** Nowy lot (F9, odlot z planety): teren wraca do stanu sprzed zderzenia, strona dostaje pusty pakiet z nowym numerem. */
  wyczysc() { if (this.jest) { this.jest = this.mokro = this.oparty = false; this._czysto(); this.czas = 0; this.grunt.nowyNumer(); } }

  /** Pakiet dla strony (kształt w `.claude/rules/grunt-i-woda.md`) albo null. */
  pakuj() {
    const G = this.grunt, nowe = this.wyslany !== G.nr;
    if (!this.jest && !nowe) return null;
    const grunt = this.jest ? G.pakuj() : null, woda = this.jest && this.mokro ? this.woda.pakuj() : null, nZd = this.nZd;
    if (!grunt && !woda && !nZd && !nowe) return null;
    this.nZd = 0; this.wyslany = G.nr;
    return { nr: G.nr, baza: Float64Array.from(G.baza), R: this.k.R, N, oczko: OCZKO, grunt, woda, zd: this.zd.slice(0, nZd * ZD_F), nZd };
  }
}

/** Bufory pakietu do przekazania bez kopii. */
export function buforyOsrodka(p, transfer) {
  if (!p) return;
  if (p.grunt) transfer.push(p.grunt.dz.buffer, p.grunt.slad.buffer);
  if (p.woda) transfer.push(p.woda.eta.buffer, p.woda.piana.buffer);
  transfer.push(p.zd.buffer);
}

function kolejnoscBlokow() {
  const M = N / 16, od = i => (i % M - M / 2) ** 2 + (Math.floor(i / M) - M / 2) ** 2;
  return Int16Array.from(Array.from({ length: M * M }, (_, i) => i).sort((a, b) => od(a) - od(b)));
}
/** Przesunięcia próbek od środka, od najbliższych, do promienia r oczek: di, dj, di, dj… */
function spirala(r) {
  const L = [];
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) L.push([i, j]);
  L.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]);
  return Int16Array.from(L.flat());
}
function sektor(du, dv) { return Math.min(SEKTORY - 1, Math.floor((Math.atan2(dv, du) / (2 * Math.PI) + 0.5) * SEKTORY)); }
