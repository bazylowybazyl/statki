// LUDZIE NA POKŁADACH — stan pasażerów jednego okrętu (moduł czysty: bez three i DOM; reguła `jacht-tn`, „Ludzie”).
//
// Wyniku gry nie zmieniają: pokazują to, co rdzeń zrobił ze statkiem. Każdy stoi na konkretnej części okrętu i w konkretnym
// pomieszczeniu z powietrzem, więc:
//  - stłuczona szyba albo wyrwana blacha porywa tych, którzy są blisko otworu: najbliżsi pierwsi, każdy przez inne miejsce
//    otworu, a potem lecą już sami, z pędem okrętu, koziołkując;
//  - gdy odpada część, na której ktoś stoi, zostaje w próżni razem z nią;
//  - w pomieszczeniu bez powietrza reszta osuwa się na podłogę.
// Dzieci nigdy nie wylatują: znikają w mgle przy otworze (decyzja przy projektowaniu, zostaje).
// Lot jest wzorem od czasu (żadnego całkowania), więc pauza i liczba klatek niczego nie zmieniają.

/** Pozy z pliku postaci, w kolejności `pozy`. */
export const POZA = Object.freeze({ STOI: 0, IDZIE: 1, SIEDZI: 2, LEZY: 3, PROZNI: 4 });
/** Liczby na osobę w puli karty: [miejsce, część] [obrót] [postać, klatka, ile klatek, wzrost] [droga, ziarno, barwy] [upadek, kierunek, poza, —]. */
export const OSOBA = 20;
/** Liczby na lecącego: [miejsce w ramie okrętu, szron] [obrót]. */
export const LECACY = 8;
export const MAKS_LOTOW = 640;

export const STAN = Object.freeze({ POKLAD: 0, LOT: 1, OSUNAL: 2, NIEMA: 3 });

/** Strojenie (hak narzędzi `ludzie.strojenie`). */
export const LUDZIE = {
  zasieg: 7, naPole: 2.2, zasiegMaks: 32,    // [j.] skąd otwór porywa: zasięg + naPole · √pole · ciśnienie
  opoznienie: 0.9,                           // [s] o tyle później rusza ten na skraju zasięgu
  przyspieszenie: 30,                        // [j/s²] ku otworowi
  predkosc: [7, 22],                         // [j/s] po wylocie
  obrot: [0.5, 3.6],                         // [rad/s]
  zyje: 75, daleko: 900,                     // [s], [j.] potem lecący znika (z tej odległości ma ułamek piksela)
  dusno: 0.35,                               // poniżej tego ciśnienia ludzie się osuwają
  px: [26, 9, 1.6]                           // wysokość człowieka na ekranie: od tylu pełna postać, średnia, figurka
};

const WZROST = 1.8;

export class LudzieOkretu {
  /**
   * dane — `pasazerowie.json`, klatki — tabela póz z pliku postaci ({ nazwa: [pierwsza, odmian, klatek] }), com — środek masy,
   * los — funkcja losowa 0…1 (obraz: `fxRandom`).
   */
  constructor(dane, klatki, com, los) {
    const L = dane.pasazerowie, n = this.n = L.length, dzieci = new Set(dane.dzieci);
    this.klatki = klatki; this.los = los; this.barwy = dane.barwy;
    this.P = new Float32Array(n * 3);
    this.obiekt = new Int32Array(n); this.przedzial = new Int16Array(n);
    this.stan = new Uint8Array(n); this.dziecko = new Uint8Array(n);
    this.rek = new Float32Array(n * OSOBA);
    const wg = new Map();
    for (let i = 0; i < n; i++) {
      const w = L[i], o = i * OSOBA, R = this.rek;
      this.obiekt[i] = w[0]; this.przedzial[i] = w[1]; this.dziecko[i] = dzieci.has(w[9]) ? 1 : 0;
      for (let q = 0; q < 3; q++) this.P[i * 3 + q] = R[o + q] = w[2 + q] - com[q];
      R[o + 3] = w[0];
      for (let q = 0; q < 4; q++) R[o + 4 + q] = w[5 + q];
      const [od, odmian, ile] = klatki[dane.pozy[w[10]]];
      R[o + 8] = w[9]; R[o + 9] = od + (w[11] % odmian) * ile; R[o + 10] = ile; R[o + 11] = w[12];
      R[o + 12] = w[13]; R[o + 13] = w[14]; R[o + 14] = (i * 0.6180339887) % 1;
      let b = 0;
      for (let q = 0; q < 6; q++) b += (w[15 + q] & 15) * 2 ** (4 * q);
      R[o + 15] = b;                                       // 24 bity mieszczą się w float32 bez straty
      R[o + 18] = w[10];
      if (!wg.has(w[1])) wg.set(w[1], []);
      wg.get(w[1]).push(i);
    }
    this.wPrzedziale = wg;
    this._wzor = this.rek.slice();
    this.duszno = new Set();
    this.brudOd = 0; this.brudDo = n;                      // rekordy do wysłania na kartę [od, do)
    this.progi = [...LUDZIE.px];
    // lecący
    const m = MAKS_LOTOW;
    this.lot = {
      osoba: new Int32Array(m).fill(-1), wolny: new Uint8Array(m), t0: new Float64Array(m), T: new Float64Array(m), t1: new Float64Array(m),
      S: new Float64Array(m * 3), H: new Float64Array(m * 3), v: new Float64Array(m * 3), q0: new Float64Array(m * 4), os: new Float64Array(m * 3), obr: new Float64Array(m),
      p1: new Float64Array(m * 3), v1: new Float64Array(m * 3), q1: new Float64Array(m * 4), os1: new Float64Array(m * 3)
    };
    this.nLotow = 0;                                       // najwyższe użyte miejsce + 1
    this.dane = new Float32Array(m * LECACY);
    this.wylecialo = 0; this.osunelo = 0; this.zniknelo = 0;
    this._poprz = null;
  }

  /** Ilu jest jeszcze na pokładzie. */
  get naPokladzie() { return this.n - this.wylecialo - this.zniknelo; }

  reset() {
    this.stan.fill(0); this.rek.set(this._wzor); this.duszno.clear();
    this.lot.osoba.fill(-1); this.nLotow = 0; this.wylecialo = this.osunelo = this.zniknelo = 0; this._poprz = null;
    this.brudOd = 0; this.brudDo = this.n;
  }

  _brud(i) { if (i < this.brudOd) this.brudOd = i; if (i + 1 > this.brudDo) this.brudDo = i + 1; }
  wyslane() { this.brudOd = this.n; this.brudDo = 0; }

  _miejsceLotu() {
    const L = this.lot;
    for (let k = 0; k < MAKS_LOTOW; k++) if (L.osoba[k] < 0) { if (k >= this.nLotow) this.nLotow = k + 1; return k; }
    return -1;
  }

  /** Rekord osoby na czas lotu: bezwładna, jedna z odmian. */
  _bezwladny(i) {
    const [od, odmian, ile] = this.klatki.prozni, o = i * OSOBA, R = this.rek;
    R[o + 9] = od + Math.min(odmian - 1, Math.floor(this.los() * odmian)) * ile; R[o + 10] = ile; R[o + 16] = 0; R[o + 18] = POZA.PROZNI;
    this._brud(i);
  }

  /**
   * Otwór w pomieszczeniu: p — środek (rama okrętu), n — na zewnątrz, pole [j²], cisnienie 0…1, t — czas.
   * punkt(out) — losowe miejsce otworu (każdy wylatuje gdzie indziej). Zwraca liczbę porwanych.
   */
  otwor(przedzial, p, n, pole, cisnienie, t, punkt = null) {
    const L = this.wPrzedziale.get(przedzial);
    if (!L || cisnienie < 0.25) return 0;
    const K = LUDZIE, R = Math.min(K.zasiegMaks, K.zasieg + K.naPole * Math.sqrt(pole) * cisnienie), los = this.los, Q = [0, 0, 0];
    let ile = 0;
    for (const i of L) {
      if (this.stan[i] !== STAN.POKLAD || this._zapisany?.has(i)) continue;
      const dx = p[0] - this.P[i * 3], dy = p[1] - this.P[i * 3 + 1], dz = p[2] - this.P[i * 3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > R) continue;
      if (this.dziecko[i]) { this.stan[i] = STAN.NIEMA; this.zniknelo++; continue; }
      if (los() < 0.12 + 0.35 * (d / R)) continue;         // ten zdążył się czegoś złapać
      Q[0] = p[0]; Q[1] = p[1]; Q[2] = p[2];
      if (punkt) punkt(Q);
      if (this._porwij(i, Q, n, t + 0.04 + (d / R) * K.opoznienie + los() * 0.3, cisnienie)) ile++;
    }
    return ile;
  }

  _porwij(i, H, n, t0, sila) {
    const k = this._miejsceLotu();
    if (k < 0) return false;
    const L = this.lot, los = this.los, K = LUDZIE, a = k * 3, o = i * OSOBA;
    L.osoba[k] = i; L.wolny[k] = 0; L.t0[k] = t0;
    let d2 = 0;
    for (let q = 0; q < 3; q++) { L.S[a + q] = this.P[i * 3 + q] + (q === 2 ? 0.95 : 0); L.H[a + q] = H[q]; const e = H[q] - L.S[a + q]; d2 += e * e; }
    const d = Math.max(0.5, Math.sqrt(d2)), T = L.T[k] = Math.sqrt(2 * d / (K.przyspieszenie * (0.6 + 0.4 * sila))), v = Math.min(K.predkosc[1], K.predkosc[0] + 1.1 * d / T * sila) * (0.65 + 0.55 * los());
    for (let q = 0; q < 3; q++) L.v[a + q] = (n[q] * 0.85 + (H[q] - L.S[a + q]) / d * 0.35 + (los() - 0.5) * 0.5) * v;
    this._obrot(k, i);
    (this._zapisany ||= new Set()).add(i);
    return true;
  }

  _obrot(k, i) {
    const L = this.lot, los = this.los, a = k * 3, o = i * OSOBA;
    let x = los() - 0.5, y = los() - 0.5, z = los() - 0.5;
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    L.os[a] = x / l; L.os[a + 1] = y / l; L.os[a + 2] = z / l;
    L.obr[k] = LUDZIE.obrot[0] + (LUDZIE.obrot[1] - LUDZIE.obrot[0]) * los() ** 1.6;
    for (let q = 0; q < 4; q++) L.q0[k * 4 + q] = this.rek[o + 4 + q];
  }

  /** Część `o`, na której ktoś stał, oderwała się albo rozbiła: zostaje w próżni. */
  _bezPodlogi(i, t) {
    if (this.dziecko[i]) { this.stan[i] = STAN.NIEMA; this.zniknelo++; return; }
    const k = this._miejsceLotu();
    if (k < 0) { this.stan[i] = STAN.NIEMA; this.wylecialo++; return; }
    const L = this.lot, los = this.los, a = k * 3, P = this.P;
    const r = Math.sqrt(P[i * 3 + 1] ** 2 + P[i * 3 + 2] ** 2) + 1, v = 2.5 + 11 * los();
    L.osoba[k] = i; L.wolny[k] = 0; L.t0[k] = t; L.T[k] = 0.02;
    for (let q = 0; q < 3; q++) L.S[a + q] = L.H[a + q] = P[i * 3 + q] + (q === 2 ? 0.95 : 0);
    L.v[a] = (los() - 0.5) * v * 1.2; L.v[a + 1] = P[i * 3 + 1] / r * v * 0.7 + (los() - 0.5) * v; L.v[a + 2] = (0.35 + P[i * 3 + 2] / r * 0.5) * v + (los() - 0.5) * v * 0.6;
    this._obrot(k, i);
    (this._zapisany ||= new Set()).add(i);
  }

  /** Pomieszczenia bez powietrza (lustro rdzenia): kto w nich został, osuwa się na podłogę. */
  powietrze(cisnienia, t) {
    if (!cisnienia) return;
    for (const [p, L] of this.wPrzedziale) {
      if (this.duszno.has(p) || !(cisnienia[p] < LUDZIE.dusno)) continue;
      this.duszno.add(p);
      for (const i of L) {
        if (this.stan[i] !== STAN.POKLAD || this._zapisany?.has(i)) continue;
        if (this.dziecko[i]) { this.stan[i] = STAN.NIEMA; this.zniknelo++; continue; }
        const o = i * OSOBA;
        this.stan[i] = STAN.OSUNAL; this.osunelo++;
        this.rek[o + 16] = t + 0.2 + 2.6 * this.los(); this.rek[o + 17] = this.los() * 6.283;
        this._brud(i);
      }
    }
  }

  /** Sprawdza podłogi: `stanPlyt[o]` ≠ 0 — części nie ma na miejscu. */
  podlogi(stanPlyt, t) {
    for (let i = 0; i < this.n; i++) {
      if (stanPlyt[this.obiekt[i]] === 0 || this.stan[i] === STAN.LOT || this.stan[i] === STAN.NIEMA || this._zapisany?.has(i)) continue;
      this._bezPodlogi(i, t);
    }
  }

  /**
   * Lecący w chwili t. rama — { pos, R (wierszami), sh } okrętu na ekranie; predkosc(p, out) — prędkość kadłuba w punkcie ramy M.
   * Wpisuje rekordy karty (`dane`) i zwraca liczbę zajętych miejsc.
   */
  lec(t, rama, predkosc) {
    const L = this.lot, R = rama.R, s = rama.sh, pos = rama.pos, D = this.dane;
    // początek fizyki przeskoczył (podróż): dawnych pozycji nie ma do czego odnieść
    if (this._poprz && Math.abs(pos[0] - this._poprz[0]) + Math.abs(pos[1] - this._poprz[1]) + Math.abs(pos[2] - this._poprz[2]) > 4000) {
      for (let k = 0; k < this.nLotow; k++) if (L.osoba[k] >= 0 && L.wolny[k]) this._koniec(k);
    }
    (this._poprz ||= [0, 0, 0])[0] = pos[0]; this._poprz[1] = pos[1]; this._poprz[2] = pos[2];
    if (!this.nLotow) return 0;
    kwatZMacierzy(R, _qr);
    let ost = 0;
    for (let k = 0; k < this.nLotow; k++) {
      const i = L.osoba[k];
      if (i < 0) continue;
      const a = k * 3, b = k * 4, d = k * LECACY, tau = t - L.t0[k];
      ost = k + 1;
      if (tau < 0) continue;
      if (this.stan[i] !== STAN.LOT) { this.stan[i] = STAN.LOT; this.wylecialo++; this._bezwladny(i); }
      if (!L.wolny[k] && tau >= L.T[k]) {
        // przekroczył otwór: dalej liczy się w świecie, z pędem okrętu z tej chwili
        const T = L.T[k], x = L.H[a] + s[0], y = L.H[a + 1] + s[1], z = L.H[a + 2] + s[2], vx = L.v[a], vy = L.v[a + 1], vz = L.v[a + 2];
        L.wolny[k] = 1; L.t1[k] = L.t0[k] + T;
        predkosc(L.H[a], L.H[a + 1], L.H[a + 2], _v);
        for (let q = 0; q < 3; q++) {
          L.v1[a + q] = _v[q] + R[q * 3] * vx + R[q * 3 + 1] * vy + R[q * 3 + 2] * vz;
          L.p1[a + q] = pos[q] + R[q * 3] * x + R[q * 3 + 1] * y + R[q * 3 + 2] * z - _v[q] * (t - L.t1[k]);
          L.os1[a + q] = R[q * 3] * L.os[a] + R[q * 3 + 1] * L.os[a + 1] + R[q * 3 + 2] * L.os[a + 2];
        }
        osKat(L.os[a], L.os[a + 1], L.os[a + 2], L.obr[k] * T * 0.5, _qa);
        for (let q = 0; q < 4; q++) _qb[q] = L.q0[b + q];
        kwatRazy(_qa, _qb, _qc); kwatRazy(_qr, _qc, _qa);
        for (let q = 0; q < 4; q++) L.q1[b + q] = _qa[q];
      }
      if (!L.wolny[k]) {
        const u = tau / L.T[k], w = u * u;
        for (let q = 0; q < 3; q++) D[d + q] = L.S[a + q] + (L.H[a + q] - L.S[a + q]) * w;
        osKat(L.os[a], L.os[a + 1], L.os[a + 2], L.obr[k] * tau * u * 0.5, _qa);
        for (let q = 0; q < 4; q++) _qb[q] = L.q0[b + q];
        kwatRazy(_qa, _qb, _qc);
        D[d + 3] = 0;
      } else {
        const e = t - L.t1[k];
        const x = L.p1[a] + L.v1[a] * e - pos[0], y = L.p1[a + 1] + L.v1[a + 1] * e - pos[1], z = L.p1[a + 2] + L.v1[a + 2] * e - pos[2];
        if (e > LUDZIE.zyje || x * x + y * y + z * z > LUDZIE.daleko * LUDZIE.daleko) { this._koniec(k); continue; }
        D[d] = R[0] * x + R[3] * y + R[6] * z - s[0]; D[d + 1] = R[1] * x + R[4] * y + R[7] * z - s[1]; D[d + 2] = R[2] * x + R[5] * y + R[8] * z - s[2];
        osKat(L.os1[a], L.os1[a + 1], L.os1[a + 2], L.obr[k] * e, _qa);
        for (let q = 0; q < 4; q++) _qb[q] = L.q1[b + q];
        kwatRazy(_qa, _qb, _qd);
        _qb[0] = -_qr[0]; _qb[1] = -_qr[1]; _qb[2] = -_qr[2]; _qb[3] = _qr[3];
        kwatRazy(_qb, _qd, _qc);
        D[d + 3] = Math.min(1, e / 9);
      }
      for (let q = 0; q < 4; q++) D[d + 4 + q] = _qc[q];
    }
    this.nLotow = ost;
    return ost;
  }

  _koniec(k) { const i = this.lot.osoba[k]; this.lot.osoba[k] = -1; this.stan[i] = STAN.NIEMA; this._zapisany?.delete(i); }

  /**
   * Podział widocznych na poziomy szczegółów. K — kamera w ramie okrętu: { e, f, r, u: [3], skala (px na j. w odległości 1),
   * tx, ty (tangensy połowy kąta), blisko }. listy — trzy { t: Float32Array (osoba, lot + 1), n, max }.
   */
  wybierz(K, listy) {
    const P = this.P, S = this.stan, D = this.dane, [L0, L1, L2] = listy, e = K.e, f = K.f, r = K.r, u = K.u;
    // gdy pełnych postaci byłoby za dużo, próg rośnie z klatki na klatkę
    for (let q = 0; q < 2; q++) this.progi[q] = listy[q].n >= listy[q].max ? this.progi[q] * 1.15 : Math.max(LUDZIE.px[q], this.progi[q] * (listy[q].n < listy[q].max * 0.7 ? 0.97 : 1));
    L0.n = L1.n = L2.n = 0;
    const k0 = this.progi[0] / WZROST, k1 = this.progi[1] / WZROST, k2 = LUDZIE.px[2] / WZROST;
    const dopisz = (x, y, z, i, l) => {
      const dx = x - e[0], dy = y - e[1], dz = z - e[2], g = dx * f[0] + dy * f[1] + dz * f[2];
      if (g < K.blisko) return;
      const m = K.skala / g;                               // px na jednostkę
      if (m < k2) return;
      if (Math.abs(dx * r[0] + dy * r[1] + dz * r[2]) > g * K.tx + 2 || Math.abs(dx * u[0] + dy * u[1] + dz * u[2]) > g * K.ty + 2) return;
      const L = m >= k0 && L0.n < L0.max ? L0 : m >= k1 && L1.n < L1.max ? L1 : L2;
      if (L.n >= L.max) return;
      L.t[L.n * 2] = i; L.t[L.n * 2 + 1] = l; L.n++;
    };
    for (let i = 0; i < this.n; i++) if (S[i] === STAN.POKLAD || S[i] === STAN.OSUNAL) dopisz(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], i, 0);
    for (let k = 0; k < this.nLotow; k++) {
      const i = this.lot.osoba[k];
      if (i >= 0 && S[i] === STAN.LOT) dopisz(D[k * LECACY], D[k * LECACY + 1], D[k * LECACY + 2], i, k + 1);
    }
    return L0.n + L1.n + L2.n;
  }
}

const _qa = [0, 0, 0, 1], _qb = [0, 0, 0, 1], _qc = [0, 0, 0, 1], _qd = [0, 0, 0, 1], _qr = [0, 0, 0, 1], _v = [0, 0, 0];

/** a ⊗ b (x, y, z, w): najpierw obrót b, potem a. */
export function kwatRazy(a, b, w) {
  const x = a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], y = a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0];
  const z = a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], c = a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2];
  w[0] = x; w[1] = y; w[2] = z; w[3] = c;
  return w;
}

function osKat(x, y, z, kat, w) {
  const s = Math.sin(kat * 0.5);
  w[0] = x * s; w[1] = y * s; w[2] = z * s; w[3] = Math.cos(kat * 0.5);
  return w;
}

/** Macierz obrotu wierszami → kwaternion. */
export function kwatZMacierzy(R, w) {
  const sl = R[0] + R[4] + R[8];
  if (sl > 0) { const s = Math.sqrt(sl + 1) * 2; w[3] = s / 4; w[0] = (R[7] - R[5]) / s; w[1] = (R[2] - R[6]) / s; w[2] = (R[3] - R[1]) / s; }
  else if (R[0] > R[4] && R[0] > R[8]) { const s = Math.sqrt(1 + R[0] - R[4] - R[8]) * 2; w[3] = (R[7] - R[5]) / s; w[0] = s / 4; w[1] = (R[1] + R[3]) / s; w[2] = (R[2] + R[6]) / s; }
  else if (R[4] > R[8]) { const s = Math.sqrt(1 + R[4] - R[0] - R[8]) * 2; w[3] = (R[2] - R[6]) / s; w[0] = (R[1] + R[3]) / s; w[1] = s / 4; w[2] = (R[5] + R[7]) / s; }
  else { const s = Math.sqrt(1 + R[8] - R[0] - R[4]) * 2; w[3] = (R[3] - R[1]) / s; w[0] = (R[2] + R[6]) / s; w[1] = (R[5] + R[7]) / s; w[2] = s / 4; }
  return w;
}
