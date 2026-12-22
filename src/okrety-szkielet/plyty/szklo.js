// SZKŁO OKRĘTU W RDZENIU (moduł czysty: bez three i DOM; reguła `szklo`, „Szyby się tłuką”).
//
// Tafla to zwykły obiekt płyt klasy `szyba`: jedzie na mocowaniach i trafia się ją jak blachę. Różni się tym, co dzieje się
// potem. Blacha się gnie i odpada w całości, a szkło pęka: rama wykrzywiona trafieniem albo zderzeniem, wstrząs od trafienia
// obok i pocisk w samą taflę robią w niej pajęczynę (`rysa` 0…1), a powyżej progu tafla rozpryskuje się w miejscu
// (stan 3 od razu, zdarzenie `szklo` w `rozbicia` — `StanPlyt._stlucz`). Pęknięta tafla, za którą jest powietrze, pęka dalej
// sama, aż puści.
//
// Obraz dostaje pajęczynę w wolnych polach pozy (składowe w reszt 2–5): siła i punkt, z którego idą pęknięcia, w układzie
// tafli (P0). Okręt bez klasy `szyba` nie ma tego obiektu (`StanPlyt.szklo` = null) i liczy się jak dawniej.
import { MAX_MOC, POZA_FLOAT, PRZYCZYNA } from './mocowania.js';

export const KLASA_SZKLA = 'szyba';

export const STROJ_SZKLA = Object.freeze({
  wygiecie: 0.055,        // wykrzywienie ramy ponad ten udział rozmiaru tafli — tłucze się
  rozciagniecie: 0.035,   // rozjechanie się mocowań (Δl / l)
  rysaOd: 0.3,            // od tego udziału progu widać pęknięcia
  oslabienie: 0.5,        // pęknięta tafla ma próg mniejszy o tyle × rysa
  wstrzas: 0.06,          // trafienie obok: część obrażeń broni, zanik (1 − d / R)²
  zasiegWstrzasu: 1.8,    // R = tyle × promień broni
  pelzanieOd: 0.55,       // od tej siły pajęczyny tafla pod ciśnieniem pęka dalej sama
  pelzanie: 0.14          // [1/s]
});

/** Pola pozy z pajęczyną: siła, x, y, z (składowe w reszt 2–5). */
export const POLA_RYSY = Object.freeze([19, 23, 27, 31]);

export class SzkloPlyt {
  /** Szkło modelu albo null, gdy okręt go nie ma. M — mocowania, obiekty — wpisy `plyty.json` w tej samej kolejności. */
  static dla(M, obiekty) {
    for (let o = 0; o < M.n; o++) if (M.klasa[o] === KLASA_SZKLA) return new SzkloPlyt(M, obiekty);
    return null;
  }

  constructor(M, obiekty) {
    const n = M.n, lista = [];
    this.jest = new Uint8Array(n);
    this.rysa = new Float32Array(n);
    this.punkt = new Float32Array(n * 3);
    this.normalna = new Float32Array(n * 3);      // na zewnątrz okrętu, układ tafli
    this.cisnienie = new Float32Array(n);         // powietrze za taflą w chwili stłuczenia (rekord lotu — siła wyrzutu)
    for (let o = 0; o < n; o++) {
      if (M.klasa[o] !== KLASA_SZKLA) continue;
      this.jest[o] = 1; lista.push(o);
      const v = obiekty?.[o]?.normalna;
      for (let q = 0; q < 3; q++) { this.punkt[o * 3 + q] = M.srodek[o * 3 + q]; this.normalna[o * 3 + q] = v ? v[q] : q === 2 ? 1 : 0; }
    }
    this.lista = Int32Array.from(lista);
    this.zarysowane = 0;                          // ile całych tafli ma pajęczynę
    this.stluczone = 0;
  }

  /** Pajęczyna do pozy obiektu (woła `_zapiszPoze`, które zeruje te pola). */
  wpisz(P, o) {
    const b = o * POZA_FLOAT, F = POLA_RYSY;
    P[b + F[0]] = this.rysa[o];
    for (let q = 0; q < 3; q++) P[b + F[1 + q]] = this.punkt[o * 3 + q];
  }

  /** Pęknięcia o sile `sila` z punktu (x, y, z) w układzie tafli. Drugi punkt nie przestawia pierwszego. */
  zarysuj(st, o, sila, x, y, z) {
    if (!(sila > this.rysa[o])) return;
    if (this.rysa[o] === 0) {
      this.zarysowane++;
      this.punkt[o * 3] = x; this.punkt[o * 3 + 1] = y; this.punkt[o * 3 + 2] = z;
    }
    this.rysa[o] = sila < 1 ? sila : 1;
    this.wpisz(st.poza, o);
    st._brud(o);
  }

  /** Punkt ramy M → układ tafli (odwrotność pozy). */
  _doTafli(st, o, x, y, z, out) {
    const P = st.poza, b = o * POZA_FLOAT, dx = x - P[b + 3], dy = y - P[b + 7], dz = z - P[b + 11];
    out[0] = P[b] * dx + P[b + 4] * dy + P[b + 8] * dz;
    out[1] = P[b + 1] * dx + P[b + 5] * dy + P[b + 9] * dz;
    out[2] = P[b + 2] * dx + P[b + 6] * dy + P[b + 10] * dz;
    return out;
  }

  /**
   * Po nowym dopasowaniu pozy: rama wykrzywiona (reszty R, układ tafli) albo rozciągnięta. Zwraca true, gdy tafla się stłukła.
   */
  sprawdzRame(st, model, o, rozciagniecie, R, czas) {
    const S = STROJ_SZKLA, M = st.M, luz = 1 - S.oslabienie * this.rysa[o];
    const w = Math.max(st.ugiecie[o] / (S.wygiecie * M.rozmiar[o] * luz), rozciagniecie / (S.rozciagniecie * luz));
    if (w < S.rysaOd) return false;
    let k0 = 0, mx = -1;
    for (let k = 0; k < M.nMoc[o]; k++) {
      const d = R[k * 3] * R[k * 3] + R[k * 3 + 1] * R[k * 3 + 1] + R[k * 3 + 2] * R[k * 3 + 2];
      if (d > mx) { mx = d; k0 = k; }
    }
    const p = (o * MAX_MOC + k0) * 3;
    this.zarysuj(st, o, w < 1 ? 0.15 + 0.75 * (w - S.rysaOd) / (1 - S.rysaOd) : 1, M.punkt[p], M.punkt[p + 1], M.punkt[p + 2]);
    return w >= 1 && st.oderwij(model, o, PRZYCZYNA.ROZCIAGNIECIE, 0, 0, 0, czas);
  }

  /** Trafienie w taflę albo fala wybuchu (obrażenia już odjęte od HP). traf — punkt w układzie tafli albo null, (x, y, z) — rama M. */
  trafienie(st, o, x, y, z, traf) {
    const sila = 0.25 + 0.75 * (1 - Math.max(0, st.hp[o]) / st.hpMax[o]);
    if (traf) this.zarysuj(st, o, sila, traf.x0, traf.y0, traf.z0);
    else { this._doTafli(st, o, x, y, z, _p); this.zarysuj(st, o, sila, _p[0], _p[1], _p[2]); }
  }

  /**
   * WSTRZĄS od trafienia bronią w punkcie `traf` (rama M): całe tafle w zasięgu dostają część obrażeń. Zwraca liczbę stłuczonych.
   * (dx, dy, dz) — kierunek pocisku w świecie.
   */
  wstrzas(st, model, traf, bron, dx, dy, dz, czas) {
    const S = STROJ_SZKLA, R = S.zasiegWstrzasu * bron.promien, P = st.poza, M = st.M;
    let n = 0;
    for (let i = 0; i < this.lista.length; i++) {
      const o = this.lista[i];
      if (o === traf.o || st.stan[o] !== 0) continue;
      const b = o * POZA_FLOAT, cx = M.srodek[o * 3], cy = M.srodek[o * 3 + 1], cz = M.srodek[o * 3 + 2];
      const ex = P[b] * cx + P[b + 1] * cy + P[b + 2] * cz + P[b + 3] - traf.x;
      const ey = P[b + 4] * cx + P[b + 5] * cy + P[b + 6] * cz + P[b + 7] - traf.y;
      const ez = P[b + 8] * cx + P[b + 9] * cy + P[b + 10] * cz + P[b + 11] - traf.z;
      const d = Math.sqrt(ex * ex + ey * ey + ez * ez) - 0.35 * M.rozmiar[o];
      if (d >= R) continue;
      const f = d > 0 ? 1 - d / R : 1, dmg = bron.obrazenia * S.wstrzas * f * f;
      if (dmg < 0.04 * st.hpMax[o]) continue;
      st.hp[o] -= dmg;
      this.trafienie(st, o, traf.x, traf.y, traf.z, null);
      if (st.hp[o] > 1e-6) continue;
      const v = Math.min(30, 4 + dmg * 0.2) * (0.6 + 0.8 * st.los());
      if (st.oderwij(model, o, PRZYCZYNA.BRON, dx * v, dy * v, dz * v, czas)) n++;
    }
    return n;
  }

  /** Pęknięte tafle z powietrzem za sobą pękają dalej. `cisnienie(o)` — 0…1 za taflą. */
  pelzaj(st, model, cisnienie, dt, czas) {
    if (!this.zarysowane) return;
    const S = STROJ_SZKLA;
    for (let i = 0; i < this.lista.length; i++) {
      const o = this.lista[i], r = this.rysa[o];
      if (r < S.pelzanieOd || st.stan[o] !== 0) continue;
      const p = cisnienie(o);
      if (p < 0.25) continue;
      this.rysa[o] = Math.min(1, r + S.pelzanie * p * dt);
      if (this.rysa[o] >= 1) { st.oderwij(model, o, PRZYCZYNA.ROZCIAGNIECIE, 0, 0, 0, czas); continue; }
      this.wpisz(st.poza, o);
      st._brud(o);
    }
  }
}

const _p = [0, 0, 0];
