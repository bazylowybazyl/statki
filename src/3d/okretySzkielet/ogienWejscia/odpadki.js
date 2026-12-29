// OGIEŃ SPADAJĄCYCH CZĘŚCI OKRĘTU — sterowanie. Raz na klatkę zamienia `spadki` z migawki (rdzeń: `okrety-szkielet/spadanie.js`) na
// dane jednego rysunku (`odpadkiTSL.js`). Strona nie decyduje, co się pali: ŻAR daje gorącą głowę, POŻAR język ognia i sadzę, a obie
// liczby liczy rdzeń, więc przy ziemi nie ma żaru, a po upadku ogień gaśnie sam.
//
// Część rozpoznaje okręt i numer ciała. Gdy kadłub pęka, dawna część zostaje na chwilę jako gasnący ślad, a kawałki przejmują jej
// ogień, więc nic nie przeskakuje. Bez alokacji w klatce: miejsca są stałe, a bufory okrętu powstają raz, przy pierwszym spadaniu.
import { Vector3 } from 'three/webgpu';
import { WARIANT_INSTANCJI } from '../../rozgrzewka.js';
import { CZESC_SPADKU } from '../../../okrety-szkielet/spadanie.js';
import { KAFEL, Skladowe, kafelCzesci, odstepWezlow, zasiegCzesci } from './ksztaltCzesci.js';
import { ISKIER, KROKI, MIEJSC, SKOS, WEKTOROW, WZORZEC, W_WIERSZU, ogienOdpadkow } from './odpadkiTSL.js';
import { szumNiebieski } from './szumNiebieski.js';

/**
 * zywych — ile części pali się naraz (reszta miejsc to gasnące ślady po pęknięciach); kafli — ile kształtów liczy jedna klatka;
 * narasta, slad — czasy pojawienia się ognia i zaniku śladu [s]; stygnie — jak szybko obraz idzie w dół za rdzeniem [1/s];
 * osmala — jak szybko pożar czerni poszycie [1/s];
 * unosi — ruch gorącego gazu w górę [m/s], widać go dopiero, gdy część prawie stoi; zPx — od ilu pikseli promienia część się pali;
 * budzet — ile milionów pikseli ognia liczy się z pełną gęstością kroków, dalej kroki rzedną do `najrzadziej`; moc — światło na kadłuby obok.
 */
export const OGIEN_ODPADKOW = { zywych: 18, kafli: 2, narasta: 0.35, slad: 0.55, stygnie: 0.7, unosi: 34, osmala: 0.3, zPx: 1.2, kroki: [18, 0.075, 36], budzet: 1.4, najrzadziej: 0.38, swiatel: 5, moc: 2 };
const BARWA = new Vector3(1.5, 0.62, 0.20);
const sat = x => x < 0 ? 0 : x > 1 ? 1 : x, ulamek = x => x - Math.floor(x);

const nowaCzesc = i => ({ i, ok: null, cialo: -1, zyje: false, gasnie: false, chce: true, nr: 0, wiek: 0, sila: 0, maKafel: false, odKafla: 0, ocena: 0, px: 0, daleko: 0,
  pM: new Float64Array(3), poz: new Float64Array(3), v: new Float64Array(3), R: 0, vs: 0, ped: 0, zar: 0, pozar: 0, zarC: 0, pozarC: 0, droga: 0, ziarno: 0, pusta: false,
  E: new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), B: new Float64Array(6), f: 1, T: new Float32Array(KAFEL * KAFEL * 4) });

export class OgienOdpadkow {
  constructor(core, rodzic) {
    this.gpu = ogienOdpadkow(szumNiebieski());
    this.czesci = Array.from({ length: MIEJSC }, (_, i) => nowaCzesc(i));
    this.okrety = new WeakMap();
    this.ukryty = false; this.czas = 0; this.klatek = 0; this.krokMigawki = null; this.nrKroku = 0; this.n = 0; this.nowych = 0; this.zapaleni = [];
    this._kol = new Int16Array(MIEJSC); this._S = new Float64Array(8 * 3); this._Rc = new Float64Array(8); this._Z = new Float64Array(7); this._EM = new Float64Array(9); this._w = { x: 0, y: 0, z: 0 };
    const { gaz, iskry } = this.gpu;
    rodzic.add(gaz, iskry);
    core.warmup.add({ name: gaz.name, objects: () => [gaz], layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI });
    core.warmup.add({ name: iskry.name, objects: () => [iskry], layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI });
    core.addFxStep?.({ name: 'ogień odpadków', order: 11, update() {}, lights: ctx => this._swiatla(ctx, rodzic) });
  }

  /** `kam` — { x, y, z (oko w układzie fizyki), px (piksele na radian), skala (piksele bufora na piksel CSS) }, `slonce` — kierunek do Słońca, `gora` — pion planety, `obrazy` — ramy obrazu okrętów. */
  klatka(fiz, obrazy, dt, kam, slonce, gora) {
    const L = fiz.spadki ?? null;
    if (!L && !this._sa()) { this._ukryj(); if (this.zapaleni.length) this._poszycia(fiz, obrazy, dt); return; }
    this.czas += dt; this.klatek = (this.klatek + 1) % 4096;
    if (L !== this.krokMigawki) { this.krokMigawki = L; this.nrKroku++; this._migawka(L, fiz); }
    for (const c of this.czesci) if (c.zyje) this._ruch(c, fiz, obrazy, dt, kam, gora);
    this._wybierz();
    this._ksztalty(dt);
    this._zapisz(kam, slonce, gora);
    this._poszycia(fiz, obrazy, dt);
  }

  _ukryj() { this.gpu.gaz.visible = this.gpu.iskry.visible = false; this.n = 0; }
  _sa() { for (const c of this.czesci) if (c.zyje) return true; return false; }
  _wolna() { for (const c of this.czesci) if (!c.zyje) return c; let naj = null; for (const c of this.czesci) if (c.gasnie && (!naj || c.sila < naj.sila)) naj = c; return naj; }

  // Nowy krok rdzenia: cele każdej części i zmiany w ich zbiorze.
  _migawka(L, fiz) {
    if (L) for (const s of L) {
      let ok = null;
      for (const o of fiz.okrety) if (o.id === s.id) ok = o;
      if (!ok) continue;
      const r = ok.model.ramaM, R = r.R, n = s.c.length / CZESC_SPADKU;
      let matka = null;
      for (const c of this.czesci) if (c.zyje && c.ok === ok && !c.gasnie && (!matka || c.R > matka.R)) matka = c;
      const mZar = matka?.zar ?? 0, mPozar = matka?.pozar ?? 0;
      for (let q = 0; q < n; q++) {
        const o = q * CZESC_SPADKU, nr = s.c[o + 10], Rc = s.c[o + 6], dx = s.c[o] - r.o[0], dy = s.c[o + 1] - r.o[1], dz = s.c[o + 2] - r.o[2];
        const x = R[0] * dx + R[3] * dy + R[6] * dz, y = R[1] * dx + R[4] * dy + R[7] * dz, z = R[2] * dx + R[5] * dy + R[8] * dz;
        let c = null;
        for (const k of this.czesci) if (k.zyje && !k.gasnie && k.ok === ok && k.cialo === nr) { c = k; break; }
        if (c && (Math.abs(Rc - c.R) > 0.1 * c.R || (x - c.pM[0]) ** 2 + (y - c.pM[1]) ** 2 + (z - c.pM[2]) ** 2 > (0.14 * c.R) ** 2 && nr === 0)) {
          // Kadłub pękł: dawny kształt gaśnie obok, a ta część zaczyna od nowego.
          this._slad(c);
          c.maKafel = false; c.sila *= 0.3;
        }
        if (!c) {
          if (Math.max(s.c[o + 7], s.c[o + 8], mZar, mPozar) < 0.01) continue;
          c = this._wolna();
          if (!c) continue;
          c.ok = ok; c.cialo = nr; c.zyje = true; c.gasnie = false; c.maKafel = c.pusta = false; c.wiek = 0; c.sila = 0; c.chce = true; c.droga = 0; c.ziarno = ulamek(++this.nowych * 0.61803398875 + 0.17);
          c.zar = mZar; c.pozar = mPozar; c.odKafla = 9; c.vs = 0; c.px = 0;
          c.v[0] = s.c[o + 3]; c.v[1] = s.c[o + 4]; c.v[2] = s.c[o + 5];
          this._osie(c, 1);
        }
        c.nr = this.nrKroku; c.R = Rc; c.pM[0] = x; c.pM[1] = y; c.pM[2] = z;
        c.v[0] = s.c[o + 3]; c.v[1] = s.c[o + 4]; c.v[2] = s.c[o + 5]; c.zarC = s.c[o + 7]; c.pozarC = s.c[o + 8];
      }
    }
    for (const c of this.czesci) if (c.zyje && !c.gasnie && c.nr !== this.nrKroku) c.gasnie = true;
  }

  // Kopia części, która zostaje na chwilę w miejscu pęknięcia i gaśnie.
  _slad(c) {
    if (!c.maKafel || c.sila < 0.05) return;
    let g = null;
    for (const k of this.czesci) if (!k.zyje) { g = k; break; }
    if (!g) return;
    g.ok = c.ok; g.cialo = -1; g.zyje = g.gasnie = g.maKafel = g.chce = true; g.wiek = c.wiek; g.sila = c.sila; g.R = c.R; g.vs = c.vs; g.ped = c.ped; g.zar = g.zarC = c.zar; g.pozar = g.pozarC = c.pozar; g.droga = c.droga; g.ziarno = c.ziarno; g.f = c.f; g.px = c.px;
    g.poz.set(c.poz); g.v.set(c.v); g.E.set(c.E); g.B.set(c.B); g.T.set(c.T);
    this._doAtlasu(g);
  }

  // Osie strumienia: e1 z wiatrem. Gorący gaz idzie też w górę, więc przy stojącej części płomień się prostuje.
  _osie(c, ile, gora = null) {
    const E = c.E, u = OGIEN_ODPADKOW.unosi;
    let x = -c.v[0], y = -c.v[1], z = -c.v[2];
    if (gora) { x += u * gora.x; y += u * gora.y; z += u * gora.z; }
    const l = Math.sqrt(x * x + y * y + z * z);
    if (l < 1) return;
    x = E[0] + (x / l - E[0]) * ile; y = E[1] + (y / l - E[1]) * ile; z = E[2] + (z / l - E[2]) * ile;
    let m = Math.sqrt(x * x + y * y + z * z);
    if (m < 1e-3) return;
    x /= m; y /= m; z /= m;
    // e2 obraca się razem z e1 i nigdy nie przeskakuje
    let d = E[3] * x + E[4] * y + E[5] * z, a = E[3] - d * x, b = E[4] - d * y, k = E[5] - d * z;
    m = Math.sqrt(a * a + b * b + k * k);
    if (m < 0.05) { if (Math.abs(x) < 0.8) { a = 1 - x * x; b = -x * y; k = -x * z; } else { a = -x * y; b = 1 - y * y; k = -y * z; } m = Math.sqrt(a * a + b * b + k * k); }
    a /= m; b /= m; k /= m;
    E[0] = x; E[1] = y; E[2] = z; E[3] = a; E[4] = b; E[5] = k;
    E[6] = y * k - z * b; E[7] = z * a - x * k; E[8] = x * b - y * a;
  }

  _ruch(c, fiz, obrazy, dt, kam, gora) {
    const C = OGIEN_ODPADKOW, p = c.poz;
    c.wiek += dt; c.odKafla += dt;
    if (fiz.okrety.indexOf(c.ok) < 0) { c.zyje = false; c.ok = null; return; }
    if (c.gasnie) { p[0] += c.v[0] * dt; p[1] += c.v[1] * dt; p[2] += c.v[2] * dt; }
    else {
      const ob = obrazy?.(c.ok), r = ob?.rama ?? c.ok.model.ramaM, o = ob?.rama ? r.pos : r.o, R = r.R, q = c.pM;
      for (let i = 0; i < 3; i++) p[i] = o[i] + R[i * 3] * q[0] + R[i * 3 + 1] * q[1] + R[i * 3 + 2] * q[2];
    }
    const V = Math.sqrt(c.v[0] * c.v[0] + c.v[1] * c.v[1] + c.v[2] * c.v[2]), a = 1 - Math.exp(-dt * 3);
    c.vs = c.vs ? c.vs + (V - c.vs) * a : V; c.ped = sat((c.vs - 700) / 2200);
    this._osie(c, 1 - Math.exp(-dt * 7), gora);
    // Kawałek pękniętego kadłuba palił się już przedtem: jego ogień schodzi do wartości z rdzenia, a nie zaczyna od zera.
    const wGore = 1 - Math.exp(-dt * 5), wDol = 1 - Math.exp(-dt * C.stygnie);
    c.zar += (c.zarC - c.zar) * (c.zarC > c.zar ? wGore : wDol); c.pozar += (c.pozarC - c.pozar) * (c.pozarC > c.pozar ? wGore : wDol);
    const dx = p[0] - kam.x, dy = p[1] - kam.y, dz = p[2] - kam.z;
    c.daleko = Math.max(1, Math.sqrt(dx * dx + dy * dy + dz * dz)); c.px = c.R / c.daleko * kam.px;
    const cel = c.gasnie || !c.chce || c.px < C.zPx ? 0 : c.maKafel ? 1 : c.sila;
    if (cel > c.sila) c.sila = Math.min(cel, c.sila + dt / C.narasta); else c.sila = Math.max(cel, c.sila - dt / C.slad);
    if (c.gasnie && c.sila <= 0) { c.zyje = false; c.ok = null; return; }
    c.droga = (c.droga + dt * Math.min(2400, Math.max(150, 0.48 * c.vs)) / Math.sqrt(Math.max(0.05, c.f))) % 1e7;
    c.ocena = c.px * Math.max(c.zar, c.pozar, 0.02);
  }

  // Gdy części jest więcej niż miejsc, palą się największe na ekranie. Reszta gaśnie płynnie.
  _wybierz() {
    let n = 0;
    for (const c of this.czesci) if (c.zyje && !c.gasnie) n++;
    const kresy = OGIEN_ODPADKOW.zywych;
    for (const c of this.czesci) {
      if (!c.zyje || c.gasnie) continue;
      if (n <= kresy) { c.chce = true; continue; }
      let przed = 0;
      for (const k of this.czesci) if (k.zyje && !k.gasnie && (k.ocena > c.ocena || k.ocena === c.ocena && k.i < c.i)) przed++;
      c.chce = przed < kresy - (c.chce ? 0 : 1);
    }
  }

  // Które węzły należą do której części: od nowa tylko po zerwaniu belek albo gdy doszła część, i nie częściej niż co kilka kroków.
  _wezlyCzesci(c) {
    const ok = c.ok;
    let s = this.okrety.get(ok);
    if (!s) { const n = ok.X.length / 3; this.okrety.set(ok, s = { S: new Skladowe(n), odstep: odstepWezlow(ok.sz), zerwane: -1, krok: -99, ile: 0, ciala: new Int32Array(8), kto: new Int32Array(8) }); }
    let mam = -1;
    for (let i = 0; i < s.ile; i++) if (s.ciala[i] === c.cialo) mam = i;
    const stare = this.nrKroku - s.krok, zerwane = ok.zerwLicz + 65536 * (ok.stan?.licz.oderwane ?? 0);
    if (stare > 0 && (mam < 0 || !c.maKafel || s.zerwane !== zerwane && stare >= 6)) {
      if (s.zerwane !== zerwane) { s.zerwane = zerwane; s.S.licz(ok.sz, ok.zerw, ok.stan); }
      s.krok = this.nrKroku; s.ile = 0; mam = -1;
      for (let q = 0; q < 8; q++) {
        let naj = null;
        for (const k of this.czesci) {
          if (!k.zyje || k.gasnie || k.ok !== ok || naj && k.R <= naj.R) continue;
          let byl = false; for (let i = 0; i < s.ile; i++) if (s.ciala[i] === k.cialo) byl = true;
          if (!byl) naj = k;
        }
        if (!naj) break;
        if (naj === c) mam = s.ile;
        s.ciala[s.ile] = naj.cialo; this._S.set(naj.pM, s.ile * 3); this._Rc[s.ile++] = naj.R;
      }
      s.S.dopasuj(ok.X, s.ile, this._S, this._Rc, s.kto);
    }
    return mam < 0 ? -1 : s.kto[mam];
  }

  _ksztalty(dt) {
    for (let q = 0; q < OGIEN_ODPADKOW.kafli; q++) {
      let naj = null, w = 0;
      for (const c of this.czesci) {
        if (!c.zyje || c.gasnie || !c.chce && c.maKafel || c.px < OGIEN_ODPADKOW.zPx) continue;
        const pilne = c.maKafel || c.pusta ? c.odKafla * (6 + Math.min(200, c.px)) * (c.odKafla > 0.09 ? 1 : 0) : 1e6 + c.px;
        if (pilne > w) { w = pilne; naj = c; }
      }
      if (!naj) return;
      this._ksztalt(naj);
      naj.odKafla = 0;
    }
  }

  _ksztalt(c) {
    const kto = this._wezlyCzesci(c), ok = c.ok, R = ok.model.ramaM.R, E = c.E, M = this._EM, Z = this._Z, B = c.B, s = this.okrety.get(ok);
    c.pusta = true;                                      // bez widocznych belek i płyt nie ma na czym się palić
    if (kto < 0) return;
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) M[i * 3 + k] = E[i * 3] * R[k] + E[i * 3 + 1] * R[3 + k] + E[i * 3 + 2] * R[6 + k];
    zasiegCzesci(s.S, ok.X, kto, M, c.pM[0], c.pM[1], c.pM[2], Z);
    if (Z[6] < 4) return;
    const zapas = 0.55 * s.odstep + 0.10 * c.R, y = (Z[2] + Z[3]) / 2, z = (Z[4] + Z[5]) / 2, hy = (Z[3] - Z[2]) / 2 + zapas, hz = (Z[5] - Z[4]) / 2 + zapas, f = 2 * Math.max((Z[1] - Z[0]) / 2, hy - zapas, hz - zapas, 12) / WZORZEC;
    // Pudło kafla zmienia się płynnie, żeby kołysząca się część nie szarpała ogniem.
    const a = c.maKafel ? 1 - Math.exp(-c.odKafla * 6) : 1;
    B[0] += (Z[0] - B[0]) * a; B[1] += (Z[1] - B[1]) * a; B[2] += (y - B[2]) * a; B[3] += (z - B[3]) * a; B[4] += (hy - B[4]) * a; B[5] += (hz - B[5]) * a; c.f += (f - c.f) * a;
    kafelCzesci(s.S, ok.X, kto, M, c.pM[0], c.pM[1], c.pM[2], B, s.odstep, c.T, c.maKafel ? 1 - Math.exp(-c.odKafla * 9) : 1);
    c.maKafel = true; c.pusta = false;
    this._doAtlasu(c);
  }

  _doAtlasu(c) {
    const A = this.gpu.atlas, d = A.image.data, W = A.image.width, x0 = (c.i % W_WIERSZU) * KAFEL, y0 = Math.floor(c.i / W_WIERSZU) * KAFEL, T = c.T;
    for (let y = 0, o = 0; y < KAFEL; y++) for (let k = ((y0 + y) * W + x0) * 4, x = 0; x < KAFEL * 4; x++, k++, o++) { const v = T[o] * 255 + 0.5; d[k] = v < 0 ? 0 : v > 255 ? 255 : v; }
    A.needsUpdate = true;
  }

  _zapisz(kam, slonce, gora) {
    const { gaz, iskry, dane, u } = this.gpu, D = dane.array, kol = this._kol, C = OGIEN_ODPADKOW;
    let n = 0;
    for (const c of this.czesci) if (c.zyje && c.maKafel && c.sila > 0.004 && Math.max(c.zar, c.pozar) > 0.004) kol[n++] = c.i;
    this.n = n;
    gaz.visible = iskry.visible = n > 0 && !this.ukryty;       // `ukryty` tylko do pomiaru kosztu
    if (!n) return;
    // od najdalszej: warstwy mieszają się w dobrej kolejności
    for (let i = 1; i < n; i++) { const k = kol[i], d = this.czesci[k].daleko; let j = i - 1; while (j >= 0 && this.czesci[kol[j]].daleko < d) { kol[j + 1] = kol[j]; j--; } kol[j + 1] = k; }
    const O = this.czesci[kol[n - 1]].poz;                // początek w najbliższej części: w buforze zostają małe liczby
    gaz.position.set(O[0], O[1], O[2]); iskry.position.copy(gaz.position);
    gaz.updateMatrixWorld(); iskry.updateMatrixWorld();
    // Gdy ogień wypełnia ekran, marsz ma rzadsze kroki: koszt karty nie rośnie bez końca, a z bliska płomień i tak jest gładki.
    const wys = 0.9326 * kam.px, szer = 1.78 * wys;
    let ekranow = 0;
    for (let i = 0; i < n; i++) { const px = this.czesci[kol[i]].px; ekranow += Math.min(1, 2.4 * px / szer) * Math.min(1, 8 * px / wys); }
    const rzadziej = Math.max(C.najrzadziej, Math.min(1, C.budzet / Math.max(1e-6, ekranow * szer * wys * (kam.skala ?? 1) ** 2 * 1e-6)));
    const wysoko = slonce.x * gora.x + slonce.y * gora.y + slonce.z * gora.z, dzien = 0.04 + 0.96 * sat((wysoko + 0.1) * 2.8);
    for (let i = 0; i < n; i++) {
      const c = this.czesci[kol[i]], o = i * WEKTOROW * 4, E = c.E, f = c.f, B = c.B, d = c.droga, bieg = sat(c.vs / 260), ogien = Math.max(c.zar, c.pozar);
      D[o] = c.poz[0] - O[0]; D[o + 1] = c.poz[1] - O[1]; D[o + 2] = c.poz[2] - O[2]; D[o + 3] = f;
      D[o + 4] = E[0]; D[o + 5] = E[1]; D[o + 6] = E[2]; D[o + 7] = WZORZEC * (1.2 + (0.30 + 0.70 * bieg) * (2.4 * ogien + 7.0 * c.pozar));
      D[o + 8] = E[3]; D[o + 9] = E[4]; D[o + 10] = E[5]; D[o + 11] = c.sila;
      D[o + 12] = B[0] / f; D[o + 13] = B[1] / f; D[o + 14] = B[4] / f; D[o + 15] = B[5] / f;
      D[o + 16] = B[2] / f; D[o + 17] = B[3] / f; D[o + 18] = c.zar; D[o + 19] = c.pozar;
      D[o + 20] = ulamek(0.5 * d / 1500); D[o + 21] = ulamek(d / 840); D[o + 22] = ulamek(1.45 * d / 380); D[o + 23] = c.ziarno;
      D[o + 24] = E[0] * slonce.x + E[1] * slonce.y + E[2] * slonce.z; D[o + 25] = E[3] * slonce.x + E[4] * slonce.y + E[5] * slonce.z; D[o + 26] = E[6] * slonce.x + E[7] * slonce.y + E[8] * slonce.z; D[o + 27] = dzien;
      D[o + 28] = c.i; D[o + 29] = Math.min(KROKI, Math.min(C.kroki[2], C.kroki[0] + c.px * C.kroki[1]) * rzadziej); D[o + 30] = ogien * (0.35 + 0.65 * bieg); D[o + 31] = ulamek(0.8 * d / 820);
      D[o + 32] = c.ped;
      const fM = 0.5 * d / 1500, f1 = d / 840, f2 = 1.45 * d / 380, f3 = 0.8 * d / 820;
      D[o + 36] = ulamek(SKOS[0] * fM); D[o + 37] = ulamek(SKOS[1] * fM); D[o + 38] = ulamek(SKOS[2] * f1); D[o + 39] = ulamek(SKOS[3] * f1);
      D[o + 40] = ulamek(SKOS[4] * f2); D[o + 41] = ulamek(SKOS[5] * f2); D[o + 42] = ulamek(SKOS[6] * f3); D[o + 43] = ulamek(SKOS[7] * f3);
    }
    dane.needsUpdate = true;
    gaz.geometry.instanceCount = 2 * n; iskry.geometry.instanceCount = ISKIER * n;
    u.klatka.value = ulamek(0.61803398875 * this.klatek); u.czas.value = this.czas % 3600;
  }

  // Blacha wraku żarzy się jak poszycie okrętu przy wejściu, pożar ją oświetla i osmala. Człon jest w materiale płyt (`zarPoszycia.js`).
  // Sadza zostaje na wraku także po zgaśnięciu ognia, do końca życia okrętu.
  _poszycia(fiz, obrazy, dt) {
    const Z = this.zapaleni;
    for (let i = Z.length - 1; i >= 0; i--) {
      const w = Z[i];
      if (fiz.okrety.indexOf(w.ok) >= 0 && obrazy(w.ok)?.partie === w.P) { w.plonie = false; continue; }
      w.P.ustawZar(null); w.P.ustawOsmalenie(0); Z.splice(i, 1);
    }
    for (const c of this.czesci) {
      if (!c.zyje || c.gasnie || c.cialo !== 0) continue;
      const P = obrazy(c.ok)?.partie, R = c.ok.model.ramaM.R, E = c.E, o = c.ok.d.obrys;
      if (!P?.ustawOsmalenie) continue;
      let w = null;
      for (const q of Z) if (q.P === P) w = q;
      if (!w) Z.push(w = { P, ok: c.ok, osmalenie: 0, plonie: true, palil: true });
      w.plonie = w.palil = true;
      w.osmalenie = Math.min(1, w.osmalenie + dt * OGIEN_ODPADKOW.osmala * Math.max(c.pozar, 0.7 * c.zar));
      P.ustawOsmalenie(w.osmalenie);
      const k = this._w, hx = (o.x1 - o.x0) / 2, hy = (o.y1 - o.y0) / 2, hz = (o.z1 - o.z0) / 2;
      k.x = R[0] * E[0] + R[3] * E[1] + R[6] * E[2]; k.y = R[1] * E[0] + R[4] * E[1] + R[7] * E[2]; k.z = R[2] * E[0] + R[5] * E[1] + R[8] * E[2];
      const przod = (o.x0 + o.x1) / 2 * k.x + (o.y0 + o.y1) / 2 * k.y + (o.z0 + o.z1) / 2 * k.z - Math.abs(k.x) * hx - Math.abs(k.y) * hy - Math.abs(k.z) * hz;
      P.ustawZar(k, 0.62 * c.zar, 0.5 * Math.max(0.6 * c.zar, c.pozar), przod, 2 * hx / WZORZEC, 0.86 + 0.14 * Math.sin(this.czas * 11 + c.ziarno * 9) * Math.sin(this.czas * 5.3), BARWA);
    }
    for (const w of Z) if (!w.plonie && w.palil) { w.P.ustawZar(null); w.palil = false; }
  }

  // Światło ognia dla kadłubów obok (siatka świateł gry działa na nie w cieniu i nocą).
  _swiatla(ctx, rodzic) {
    const G = ctx.grid, m = rodzic.matrixWorld.elements;
    if (!G || !this.n || !this.gpu.gaz.visible) return;
    for (let i = this.n - 1, ile = 0; i >= 0 && ile < OGIEN_ODPADKOW.swiatel; i--, ile++) {
      const c = this.czesci[this._kol[i]], moc = OGIEN_ODPADKOW.moc * c.sila * Math.max(c.zar, c.pozar) * (0.86 + 0.14 * Math.sin(this.czas * 13 + c.ziarno * 20));
      const x = c.poz[0] + c.E[0] * c.R * 0.7 + m[12], y = c.poz[1] + c.E[1] * c.R * 0.7 + m[13], z = c.poz[2] + c.E[2] * c.R * 0.7 + m[14];
      if (moc > 0.05) G.add(x - G.originX, y - G.originY, z, 2.2 * c.R, BARWA.x * moc, BARWA.y * moc, BARWA.z * moc, 0.5);
    }
  }

  stan() { return { n: this.n, czesci: this.czesci.filter(c => c.zyje).map(c => ({ id: c.ok?.id, cialo: c.cialo, sila: +c.sila.toFixed(2), zar: +c.zar.toFixed(2), pozar: +c.pozar.toFixed(2), px: Math.round(c.px), gasnie: c.gasnie, kafel: c.maKafel })) }; }
}
