// Wspólna pula płyt i belek. Wpis = [środek XYZ, promień] [czas, czas żaru, sadza, temperatura].
// Znak minus przy temperaturze oznacza żar modułu, który stygnie w swoim tempie też po oderwaniu.
// Płyty mają po trzy wpisy w P0. Na końcu zakresu okrętu są ostatnie rany szkieletu w ramie M.
import { POZA_FLOAT, LOT_FLOAT, obrotZOmega } from '../../okrety-szkielet/plyty/plyty.js';
import { LUK, PRZYCZYNA, kwatNaMacierz } from '../../okrety-szkielet/plyty/mocowania.js';
import { rozwin } from '../../okrety-szkielet/plyty/luk.js';
import { BLOK, ukladDziur } from '../../okrety-szkielet/plyty/dziury.js';
import { RZAZOW_NA_OKRET, TYP_RZAZU } from '../../okrety-szkielet/walka/rzaz.js';
import { BITY_OBIEKTU, MASKA_OBIEKTU, PROG_SADZY, ZASIEG_SADZY, promienWyrwy, sasiedziWyrw } from './sasiedziWyrw.js';

export const NA_PLYTE = 3, SLAD = 8, NA_OBIEKT = NA_PLYTE * SLAD + 4;
const PLYTA = NA_PLYTE * SLAD;
/** Indeks płyty = blok dziur + tyle × cyfry cięć. Cyfra (system czwórkowy, po jednej na cięcie): 0 nie dotyczy, 1 obie strony, 2 tylko +, 3 tylko −. */
export const NA_CYFRY = 2048;
/** Brzeg dziury leży na tej części promienia żaru: poza nim świeci i stygnie wąska, najgorętsza obręcz. */
export const DZIURA_W_ZARZE = 0.55;
// Blacha zerwana bez trafienia (pęknięty szkielet, zderzenie) rozgrzewa brzeg, ale go nie osmala. Osmalanie wszystkich sąsiadów robiło
// z odłamanej części czarną bryłę.
const SADZA_ROZDARCIA = 0.3, PROMIEN_ROZDARCIA = 0.75;
const ROZROST = 2.35, ZASIEG_SADZY2 = ZASIEG_SADZY * ZASIEG_SADZY;

// Pozostała część czasu żaru (tak samo w materiale). Zimna sadza zostaje do naprawy.
export function cieplo(A, i, t) {
  return Math.max(0, 1 - Math.max(0, t - A[i + 4]) / A[i + 5]);
}

// Na blasze liczy się pole osmalenia, które rzeczywiście sięga jej pudła.
// Drobny błysk ani sam brzeg dużej kuli nie wypierają utrwalonych plam.
function zapisz(A, od, plama, pola, baza) {
  const { x, y, z, t, czas, zar, d2 } = plama;
  let { r, sadza } = plama;
  let slot = 0, min = 1e30;
  for (let k = 0; k < NA_PLYTE; k++) {
    const i = od + k * SLAD, R = A[i + 3];
    if (!R) { slot = k; min = 0; break; }
    const dx = x - A[i], dy = y - A[i + 1], dz = z - A[i + 2];
    if (Math.abs(czas - A[i + 5]) < 0.01 && dx * dx + dy * dy + dz * dz < 0.16 * r * r) {
      slot = k;
      min = 0;
      sadza = Math.max(sadza, A[i + 6]);
      r = Math.max(R, r);
      break;
    }
    const waga = pola[baza + k];
    if (waga < min) { min = waga; slot = k; }
  }
  const r2 = r * r;
  const obwodka = sadza >= PROG_SADZY ? 0.15 * (r2 * ZASIEG_SADZY2 - d2) : 0;
  const pole = Math.max(0, r2 - d2, obwodka) * sadza;
  if (pole < min) return false;
  pola[baza + slot] = pole;
  wpis(A, od + slot * SLAD, x, y, z, r, t, czas, sadza, zar);
  return true;
}

function wpis(A, i, x, y, z, r, t, czas, sadza, zar) {
  A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = r;
  A[i + 4] = t; A[i + 5] = czas; A[i + 6] = sadza; A[i + 7] = zar;
}

function odlegloscPudla2(A, i, x, y, z) {
  const dx = Math.max(0, A[i] - x, x - A[i + 3]);
  const dy = Math.max(0, A[i + 1] - y, y - A[i + 4]);
  const dz = Math.max(0, A[i + 2] - z, z - A[i + 5]);
  return dx * dx + dy * dy + dz * dz;
}

export class SladyOkretu {
  constructor(pula, baza, n, wyrwy = null) {
    this.wyrwy = wyrwy;
    this.wplyw = new Uint8Array(n);
    this.pola = new Float32Array(n * NA_PLYTE);
    this.serie = new Float32Array(64 * 4);
    this.profileSerii = new Array(this.serie.length / 4).fill(null);
    this.pula = pula;
    this.od = baza * NA_OBIEKT;
    this.n = n;
    this.belki = this.od + n * PLYTA;
    const D = this.ukladD = ukladDziur(n);
    this.limit = D.ran / SLAD;
    this.indeksD = this.belki + D.ran; this.rzazyD = this.indeksD + D.indeks; this.blokiD = this.rzazyD + D.rzazy;
    this.blokP = new Uint16Array(n); this.cyfry = new Uint16Array(n);
    this.punkt = new Float64Array(3);
    this.q = new Float64Array(4);
    this.R = new Float64Array(9);
    this.rozwiniety = new Float64Array(3);
    this.plama = { x: 0, y: 0, z: 0, r: 0, t: 0, czas: 0, sadza: 0, zar: 0, d2: 0 };
    this.reset();
  }

  reset() {
    this.swiatlo?.reset();
    this.krokWyrw = -1;
    this.progBelek = 0;
    this.serie.fill(0);
    this.nastepna = 0;
    this.ileBelek = 0;
    this.aktywny = 0;
    this.blokP.fill(0); this.cyfry.fill(0);
    this.dziury = 0;       // adres indeksu dziur i cięć w puli (0 — okręt bez nich: bez odczytów i zwykły przebieg głębi)
    this.wyczysc(this.od, this.n * NA_OBIEKT);
  }

  wyczysc(i, n) {
    this.pula.dane.fill(0, i, i + n);
    this.pula.zmiana(i, n);
  }

  napraw(o) {
    if (o >= 0 && o < this.n) {
      this.swiatlo?.napraw(o);
      this.wyczysc(this.od + o * PLYTA, PLYTA);
      this.blokP[o] = this.cyfry[o] = 0;
      if (this.dziury) this.wyczysc(this.indeksD + o, 1);
      this.serie.fill(0);
    }
  }

  // Punkt świata → M → układ blachy. Lot odłamka liczymy z tego samego rekordu co partia.
  trafienie(ok, o, wx, wy, wz, t, profil) {
    const st = ok.stan, L = st.lot, j = o * LOT_FLOAT;
    const m = ok.model.doRamy(wx, wy, wz, this.punkt);
    this.swiatlo?.moduly?.trafienie(o, m, t);
    // Profil wiązki podaje promień po całej serii, lekkiej broni po pierwszym trafieniu.
    const r = profil.wiazka ? profil.r / ROZROST : profil.r;
    const leci = o >= 0 && L[j + 7] === 1;
    if (leci) {
      const dt = t - st.tBazy - L[j + 3], k = st.kotwica, R = this.R;
      obrotZOmega(L, j + 8, L[j + 12], L[j + 13], L[j + 14], dt, this.q, 0);
      kwatNaMacierz(this.q, 0, R);
      const x = wx - k[0] - L[j] - L[j + 4] * dt;
      const y = wy - k[1] - L[j + 1] - L[j + 5] * dt;
      const z = wz - k[2] - L[j + 2] - L[j + 6] * dt;
      this.plyta(st.poza, o, L[j + 16] + R[0]*x + R[3]*y + R[6]*z,
        L[j + 17] + R[1]*x + R[4]*y + R[7]*z, L[j + 18] + R[2]*x + R[5]*y + R[8]*z,
        t, r, profil.czas, profil.sadza, profil.zar);
      return;
    }
    if (profil.czas >= 3.8) this.swiatlo?.trafienie(m, t, profil);
    if (profil.seria) {
      const i = this.seria(m, r, profil), S = this.serie;
      this.kula(ok, o, S[i], S[i + 1], S[i + 2], t, S[i + 3], profil.czas,
        S[i + 3] > r * 1.01 ? 1 : profil.sadza, profil.zar);
    } else this.kula(ok, o, m[0], m[1], m[2], t, profil.r, profil.czas, profil.sadza, profil.zar);
  }

  /** Dziura w płycie z rdzenia (`plyty/dziury.js`): kula `nr` w P0. Brzeg dostaje żar i sadzę, jeśli nie ma ich z samego trafienia. */
  dziura(o, nr, x, y, z, r, t) {
    const A = this.pula.dane, i = this.blokiD + nr * 4, blok = Math.floor(nr * 4 / BLOK);
    if (blok >= this.ukladD.ile) return;
    A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = r; this.pula.zmiana(i, 4);
    this.blokP[o] = blok + 1; this._indeks(o);
    for (let k = 0, j = this.od + o * PLYTA; k < NA_PLYTE; k++, j += SLAD) {
      const R = A[j + 3];
      if (R > 1.25 * r && (x - A[j]) ** 2 + (y - A[j + 1]) ** 2 + (z - A[j + 2]) ** 2 < 0.1 * R * R) return;
    }
    const p = this.plama;
    p.x = x; p.y = y; p.z = z; p.r = r / DZIURA_W_ZARZE; p.t = t; p.czas = 6.6; p.sadza = 1; p.zar = 3.4; p.d2 = 0;
    this.zapiszPlame(o);
  }

  _indeks(o) {
    const i = this.indeksD + o, w = this.blokP[o] + NA_CYFRY * this.cyfry[o];
    if (this.pula.dane[i] === w) return;
    this.pula.dane[i] = w; this.pula.zmiana(i, 1);
    this.dziury = this.indeksD;
  }

  /** Zapis cięcia `z` (P0, `walka/rzaz.js`) do puli; promień ze znakiem minus oznacza tunel. → czy jest na nie miejsce */
  rzaz(z) {
    if (z.nr >= RZAZOW_NA_OKRET || !this.ukladD.rzazy) return false;
    const A = this.pula.dane, i = this.rzazyD + z.nr * 16;
    A.set(z.N, i); A[i + 3] = z.typ === TYP_RZAZU.TUNEL ? -z.r : z.r;
    A.set(z.C, i + 4); A[i + 7] = Math.min(z.koniec, 1e9);
    A.set(z.S, i + 8); A[i + 11] = z.s0; A[i + 12] = z.typ === TYP_RZAZU.NADCIECIE ? 1 : 0;
    this.pula.zmiana(i, 16);
    return true;
  }

  /** Cyfra cięcia `nr` dla płyty o (`NA_CYFRY`). */
  cyfra(o, nr, c) {
    const w = 4 ** nr, stara = Math.floor(this.cyfry[o] / w) % 4;
    if (stara === c) return;
    this.cyfry[o] += (c - stara) * w; this._indeks(o);
  }

  // Seria ma jeden środek w ramie okrętu. Powiększamy plamę PRZED wyborem płyt,
  // więc przechodzi przez szwy i rośnie też przy ostrzale odsłoniętych belek.
  seria(p, r, profil) {
    const S = this.serie;
    let slot = -1, min = r * r * 0.64;
    for (let i = 0; i < S.length; i += 4) {
      if (!S[i + 3] || this.profileSerii[i / 4] !== profil) continue;
      const dx = p[0] - S[i], dy = p[1] - S[i + 1], dz = p[2] - S[i + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < min) { min = d2; slot = i; }
    }
    if (slot < 0) {
      slot = this.nastepna;
      this.profileSerii[slot / 4] = profil;
      this.nastepna = (slot + 4) % S.length;
      S[slot] = p[0]; S[slot + 1] = p[1]; S[slot + 2] = p[2]; S[slot + 3] = r;
    } else {
      const R = S[slot + 3];
      S[slot + 3] = Math.max(R, Math.min(ROZROST * r, Math.sqrt(R * R + r * r)));
    }
    return slot;
  }

  oderwanie(ok, z, t) {
    const st = ok.stan, M = st.M, o = z.o;
    if (M.typ[o] !== 0) return;
    const p = ok.model.doRamy(z.x, z.y, z.z, this.punkt);
    const x = p[0], y = p[1], h = p[2], bron = z.przyczyna === undefined || z.przyczyna === PRZYCZYNA.BRON;
    const r = promienWyrwy(M.rozmiar[o]) * (bron ? 1 : PROMIEN_ROZDARCIA), sadza = bron ? 0.96 : SADZA_ROZDARCIA;
    if (!ok.zniszczony) this.swiatlo?.oderwanie(o, x, y, h, t);
    // Gra ma już indeks z geometrii. Samodzielna próba bez obrazu buduje go raz.
    if (!this.wyrwy) this.wyrwy = sasiedziWyrw(M, ok.d.glb.trafienia.aabb);
    const { start, lista } = this.wyrwy, w = this.wplyw;
    if (this.krokWyrw !== t) {
      this.krokWyrw = t;
      this.progBelek = 0;
      w.fill(0);
      // Rekordy lotu przychodzą dopiero po całej paczce kroków. Odpadające
      // razem płyty nie są już brzegiem wyrwy, nawet gdy lustro ma jeszcze lot = 0.
      const Z = st.zdarzenia;
      for (let j = 0; j < Z.length; j++) w[Z[j].o] = 255;
    }
    w[o] = 255;
    for (let j = start[o]; j < start[o + 1]; j++) {
      const i = lista[j] & MASKA_OBIEKTU, sila = lista[j] >>> BITY_OBIEKTU;
      // Przy wielu oderwaniach naraz pomijamy słabsze nakładające się wyrwy.
      if (sila <= w[i] || st.lot[i * LOT_FLOAT + 7]) continue;
      if (this.sasiad(ok, i, false, x, y, h, t, r, 5.4, sadza, 1.5)) w[i] = sila;
    }
    if (r > this.progBelek && this.limit) this.szkielet(x, y, h, r, t, 5.4, sadza, 1.5);
  }

  // Pełna sadza na kasecie razem z pociskami. Żar na ścianach liczymy
  // z miejsca mocowania, także gdy sam moduł już odleciał.
  wypalModul(ok, m) {
    const st = ok.stan, klasa = st.M.klasa, od = this.swiatlo.moduly.grodzieOd;
    const t = m.wypalenie, r = Math.sqrt(m.rx*m.rx + m.ry*m.ry + m.rz*m.rz);
    // Środek modułu jest już w P0, bez odwracania deformacji poszycia.
    const p = this.plama;
    p.x = m.x0; p.y = m.y0; p.z = m.z0; p.r = 1.95*r; p.t = t;
    p.czas = 5.2; p.sadza = 1; p.zar = -3.4; p.d2 = 0;
    this.zapiszPlame(m.o);
    if (od < 0) return;
    for (let i = od; i < this.n; i++) {
      if (klasa[i] !== 'grodz' || st.stan[i] || st.lot[i * LOT_FLOAT + 7]) continue;
      this.sasiad(ok, i, false, m.x, m.y, m.z, t, r + 12, 5.2, 1, 3.4);
    }
  }

  kula(ok, o, x, y, z, t, r, czas, sadza, zar) {
    for (let i = 0; i < this.n; i++) {
      if (i !== o && ok.stan.lot[i * LOT_FLOAT + 7]) continue;
      this.sasiad(ok, i, i === o, x, y, z, t, r, czas, sadza, zar);
    }
    if (this.limit && (o < 0 || r >= 40)) this.szkielet(x, y, z, r, t, czas, sadza, zar);
  }

  sasiad(ok, i, trafiony, x, y, z, t, r, czas, sadza, zar) {
    const P = ok.stan.poza, b = i * POZA_FLOAT, dx = x - P[b + 3], dy = y - P[b + 7], dz = z - P[b + 11];
    const px = P[b] * dx + P[b + 4] * dy + P[b + 8] * dz;
    const py = P[b + 1] * dx + P[b + 5] * dy + P[b + 9] * dz;
    const pz = P[b + 2] * dx + P[b + 6] * dy + P[b + 10] * dz;
    const d2 = odlegloscPudla2(ok.d.glb.trafienia.aabb, i * 6, px, py, pz);
    if (!trafiony && d2 > r * r * (sadza >= PROG_SADZY ? ZASIEG_SADZY2 : 1.13)) return false;
    this.plyta(P, i, px, py, pz, t, r, czas, sadza, zar, d2);
    return true;
  }

  szkielet(x, y, z, r, t, czas, sadza, zar) {
    // Po zapełnieniu listy mniejsze wyrwy z tej samej eksplozji nie wypierają
    // większych. W kolejnym kroku o pierwszeństwie znów decyduje też czas żaru.
    const A = this.pula.dane;
    let slot = this.ileBelek, min = 1e30;
    for (let k = 0; k < this.ileBelek; k++) {
      const i = this.belki + k * SLAD, R = A[i + 3];
      const dx = x - A[i], dy = y - A[i + 1], dz = z - A[i + 2];
      if (dx * dx + dy * dy + dz * dz < 0.16 * r * r && Math.abs(czas - A[i + 5]) < 0.01) {
        slot = k; min = 0; r = Math.max(r, R); sadza = Math.max(sadza, A[i + 6]); break;
      }
      if (this.ileBelek < this.limit) continue;
      const waga = R * cieplo(A, i, t);
      if (waga < min) { min = waga; slot = k; }
    }
    if (this.ileBelek === this.limit && r <= min) {
      this.progBelek = min;
      return;
    }
    if (slot === this.ileBelek) this.ileBelek++;
    wpis(A, this.belki + slot * SLAD, x, y, z, r, t, czas, sadza, zar);
    this.pula.zmiana(this.belki, this.ileBelek * SLAD);
  }

  plyta(P, i, x, y, z, t, r, czas, sadza, zar, d2 = 0) {
    const b = i * POZA_FLOAT;
    if (P[b + LUK + 3] > 0) {
      const u = this.rozwiniety;
      rozwin(P, b, x, y, z, u);
      x = u[0]; y = u[1]; z = u[2];
    }
    const p = this.plama;
    p.x = x; p.y = y; p.z = z; p.r = r; p.t = t;
    p.czas = czas; p.sadza = sadza; p.zar = zar; p.d2 = d2;
    this.zapiszPlame(i);
  }

  zapiszPlame(i) {
    const od = this.od + i * PLYTA;
    if (!zapisz(this.pula.dane, od, this.plama, this.pola, i * NA_PLYTE)) return;
    this.pula.zmiana(od, PLYTA);
    this.aktywny = 1;
  }
}
