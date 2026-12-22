// POLE OŚRODKA — obraz gruntu i wody, które ustąpiły przed kadłubem (użytkownik 2026-12-22: „żeby grunt, woda, teren reagował na
// statek, żeby statek mógł się wbić w teren, wlecieć w wodę”). Kształt liczy rdzeń (`src/okrety-szkielet/osrodek/`) i przysyła
// zmienione prostokąty; tutaj trafiają na kartę (`danePola.js`) i wchodzą do materiału terenu planety przez haki `ladowisko`
// (`poleTSL.js`). Zakotwiczenie jest w ramie PLANETY i w podwójnej precyzji, co klatkę przechodzi do osi terenu pod okiem.
// Moduł nie zna stanu gry: pakiety podaje klej strony (`src/gra/planeta21/obraz.js`).
import { Matrix4, Vector3 } from 'three/webgpu';
import { DanePola, N } from './danePola.js';
import { kafelZiemi } from './kafel.js';
import { poleTSL, probekCienia } from './poleTSL.js';

/** Liczb w zdarzeniu wyrzutu: x y z, nx ny nz, tx ty tz, v, r, obj, rodzaj, ziarno. */
export const ZD_F = 14;
/** Zapas wokół ruszonych próbek [oczka]: jądro wygładzania sięga dwóch, pomniejszenia kilku. */
const ZAPAS = 5;
/** Barwy świeżej ziemi: próchnica pod darnią, glina, skała w głębi; `miejscowa` — ile barwy bierze z gruntu miejsca. */
const ZIEMIA = { prochnica: [0.060, 0.037, 0.020], ziemia: [0.172, 0.108, 0.063], skala: [0.128, 0.114, 0.101], zMiejsca: 0.72, miejscowa: 0, wilgoc: 0.42 };
/** Regolit: świeży pył spod wierzchu jest trochę jaśniejszy od powierzchni i wszędzie suchy. */
const REGOLIT = { ...ZIEMIA, zMiejsca: 1.18, miejscowa: 1, wilgoc: 0.16 };

export function barwyZiemi(profil) {
  if (profil?.regolit) return { ...REGOLIT, ...profil.wykop };
  return { ...ZIEMIA, ...(profil?.slady?.ziemia ? { ziemia: profil.slady.ziemia } : null), ...(profil?.lad?.gleba ? { prochnica: profil.lad.gleba[1] } : null), ...(profil?.lad?.kamien ? { skala: profil.lad.kamien[0] } : null), ...profil?.wykop };
}

/** Siła żaru w chwili `t` po uderzeniu: skorupa stygnie szybko, szczeliny gasną w kilkanaście sekund. */
export const zarPo = t => t < 0 ? 0 : Math.min(1, 1.15 * Math.exp(-t / 4.6)) * Math.max(0, 1 - t / 19);

const _granica = (i, zapas, oczko) => Math.max(2 - N / 2, Math.min(N / 2 - 2, i - N / 2 + zapas)) * oczko;

export class PoleOsrodka3D {
  /**
   * `core` — Core3D; `planeta` — { x, y (gra), R }; `profil` — profil planety; `dane` — tekstura wspólna dla kilku planet jednej
   * gry (czynna jest zawsze najwyżej jedna).
   */
  constructor(core, planeta, profil = null, dane = new DanePola(core.renderer)) {
    this.k = planeta;
    this.dane = dane;
    const { U, kod } = poleTSL(dane, kafelZiemi(), barwyZiemi(profil));
    this.U = U; this.kod = kod;
    core.renderer?.initTexture?.(kafelZiemi());
    this.nr = null; this.baza = new Float64Array(9); this.oczko = 16;
    this.widoczny = true;            // pomiar kosztu gasi obraz, dane zostają
    this.czynne = false; this.maWode = false;   // jest pole; rdzeń ruszył też wodę
    this.doTeren = new Matrix4();
    this._v = new Vector3(); this._poslizg = [0, 0, 0]; this._zar = { od: -1, moc: 0, r: 1, a: [0, 0], b: [0, 0] };
    this._czas = 0;
  }

  /** `paczka.osrodek` rdzenia, każda raz. Zwraca true, gdy pole jest czynne. */
  przyjmij(pakiet, czas = this._czas) {
    if (!pakiet) return this.czynne;
    if (pakiet.N !== N) { if (!this._zlyRozmiar) { this._zlyRozmiar = true; console.error(`Pole ośrodka: rozmiar ${pakiet.N}, obraz zna ${N}`); } return this.czynne; }
    if (pakiet.nr !== this.nr) this._zakotwicz(pakiet);
    if (pakiet.grunt) this.dane.wpisz(pakiet.grunt, false);
    if (pakiet.woda) { this.dane.wpisz(pakiet.woda, true); this.maWode = true; }
    for (let i = 0; i < (pakiet.nZd || 0); i++) this._zdarzenie(pakiet.zd, i * ZD_F, czas);
    // Po resecie rdzeń przysyła pusty pakiet z nowym numerem: pole znika i wraca dawny ślad wraku (wariant sztywnego gruntu).
    if (pakiet.grunt || pakiet.woda || pakiet.nZd) this.czynne = true;
    return this.czynne;
  }

  /**
   * Nowe zakotwiczenie: pole od zera. Rdzeń przesuwa okno za okrętem, który sunie dalej — to wciąż ten sam wykop, więc żar, kierunek
   * smug i wzór brył zostają na swoim miejscu w terenie.
   */
  _zakotwicz(pakiet) {
    const A = this.baza, B = pakiet.baza, R = this.k.R, zar = this._zar, f = this.U.faza.value, w = A[6] * B[6] + A[7] * B[7] + A[8] * B[8];
    const u = R * (A[0] * B[6] + A[1] * B[7] + A[2] * B[8]) / w, v = R * (A[3] * B[6] + A[4] * B[7] + A[5] * B[8]) / w;
    const dalej = this.czynne && w > 0.9 && u * u + v * v < 6000 * 6000 && !!(pakiet.grunt || pakiet.woda), { od, moc, r } = zar, [pu, pv, pm] = this._poslizg, woda = this.maWode;
    this.czysc();
    if (dalej) {
      f.x += u; f.y += v;
      zar.a[0] -= u; zar.a[1] -= v; zar.b[0] -= u; zar.b[1] -= v; zar.od = od; zar.moc = moc; zar.r = r;
      this._poslizg[0] = pu; this._poslizg[1] = pv; this._poslizg[2] = pm; this.maWode = woda;
    } else f.set(0, 0);
    this.nr = pakiet.nr; A.set(B); this.oczko = this.U.oczko.value = pakiet.oczko;
  }

  /** Ze zdarzeń wyrzutu: kierunek smug po kadłubie i miejsce żaru po szybkim uderzeniu w grunt. */
  _zdarzenie(Z, o, czas) {
    if (Z[o + 12] >= 3.5) return;                                    // woda
    const B = this.baza, p = this._poslizg, m = Math.max(1, Z[o + 11]);
    const tu = B[0] * Z[o + 6] + B[1] * Z[o + 7] + B[2] * Z[o + 8], tv = B[3] * Z[o + 6] + B[4] * Z[o + 7] + B[5] * Z[o + 8];
    p[0] += tu * m; p[1] += tv * m; p[2] += m;
    const v = Z[o + 9], sila = Math.min(1, Math.max(0, (v - 160) / 620)), zar = this._zar;
    if (sila <= 0.03) return;
    const w = (B[6] * Z[o] + B[7] * Z[o + 1] + B[8] * Z[o + 2]) / this.k.R;
    const x = (B[0] * Z[o] + B[1] * Z[o + 1] + B[2] * Z[o + 2]) / w, y = (B[3] * Z[o] + B[4] * Z[o + 1] + B[5] * Z[o + 2]) / w;
    if (zar.od < 0) { zar.a[0] = zar.b[0] = x; zar.a[1] = zar.b[1] = y; zar.r = Z[o + 10]; zar.moc = 0; }
    // Nowe gorące miejsce przesuwa koniec odcinka; stygnięcie liczy się od ostatniego mocnego uderzenia.
    if (sila > 0.55 * zar.moc) { zar.b[0] = x; zar.b[1] = y; zar.od = czas; zar.r = Math.max(zar.r, 0.9 * Z[o + 10]); zar.moc = Math.max(zar.moc * 0.98, sila); }
  }

  /** Środek ruszonego gruntu (bez niego wody) w ramie planety — kadr narzędzi; null, gdy pole jest puste. */
  srodek() {
    const Z = this.dane.ziemia, r = Z.i1 > Z.i0 ? Z : this.dane.woda, B = this.baza;
    if (!this.czynne || r.i1 <= r.i0) return null;
    const u = ((r.i0 + r.i1 - 1 - N) / 2) * this.oczko, v = ((r.j0 + r.j1 - 1 - N) / 2) * this.oczko;
    return [0, 1, 2].map(q => B[q] * u + B[3 + q] * v + B[6 + q] * this.k.R);
  }

  czysc() {
    this.dane.czysc();
    this.nr = null; this.czynne = this.maWode = false;
    this._poslizg.fill(0); this._zar.od = -1; this._zar.moc = 0;
    this.U.czynne.value = 0;
  }

  /**
   * Klatka: `czas` — zegar obrazu lotu, `teren` — grupa planety (pozycja i obrót osi pod okiem), `oko` — kamera, `slonce` —
   * kierunek do Słońca w scenie.
   */
  klatka(czas, teren, oko, slonce) {
    this._czas = czas;
    const U = this.U, d = this.dane;
    d.wyslij(czas);
    U.droga.value.set(d.droga(0, czas), d.droga(1, czas));
    const Z = d.ziemia, W = d.woda, grunt = Z.i1 > Z.i0, woda = W.i1 > W.i0;
    if (!this.czynne || !this.widoczny || !grunt && !woda) { U.czynne.value = 0; return; }
    const k = this.k, B = this.baza, D = this.doTeren, p = teren.position, v = this._v, o = this.oczko;
    D.makeRotationFromQuaternion(teren.quaternion).setPosition(p.x - k.x, p.y + k.y, p.z).invert();
    v.set(B[6] * k.R, B[7] * k.R, B[8] * k.R).applyMatrix4(D);
    // Dalej niż kilkaset kilometrów cały krater mieści się w pikselu.
    U.czynne.value = v.lengthSq() < 6e5 * 6e5 ? 1 : 0;
    U.srodek.value.copy(v);
    U.osU.value.set(B[0], B[1], B[2]).transformDirection(D);
    U.osV.value.set(B[3], B[4], B[5]).transformDirection(D);
    U.pion.value.set(B[6], B[7], B[8]).transformDirection(D);
    U.promien.value = k.R; U.czas.value = czas % 4096;
    const i0 = Math.min(grunt ? Z.i0 : N, woda ? W.i0 : N), j0 = Math.min(grunt ? Z.j0 : N, woda ? W.j0 : N), i1 = Math.max(Z.i1, W.i1), j1 = Math.max(Z.j1, W.j1);
    U.zakres.value.set(_granica(i0, -ZAPAS, o), _granica(j0, -ZAPAS, o), _granica(i1 - 1, ZAPAS, o), _granica(j1 - 1, ZAPAS, o));
    const sx = B[0] * slonce.x + B[1] * slonce.y + B[2] * slonce.z, sy = B[3] * slonce.x + B[4] * slonce.y + B[5] * slonce.z, sz = B[6] * slonce.x + B[7] * slonce.y + B[8] * slonce.z;
    const l = Math.max(1e-4, Math.sqrt(sx * sx + sy * sy)), tg = Math.max(0.02, sz / l);
    U.slonce.value.set(sx / l, sy / l, tg, sz > -0.02 ? 1 : 0);
    // Cień wału pada w stronę od Słońca; przy wysokim Słońcu zapas znika.
    const zc = Math.min(600, d.rozpietosc() / tg);
    U.probek.value = grunt && sz > -0.02 ? probekCienia(zc) : 0;
    if (grunt) U.cienie.value.set(_granica(Z.i0, -ZAPAS, o) - zc * Math.max(0, sx / l), _granica(Z.j0, -ZAPAS, o) - zc * Math.max(0, sy / l), _granica(Z.i1 - 1, ZAPAS, o) + zc * Math.max(0, -sx / l), _granica(Z.j1 - 1, ZAPAS, o) + zc * Math.max(0, -sy / l));
    else U.cienie.value.set(0, 0, 0, 0);
    const P = this._poslizg, pl = Math.sqrt(P[0] * P[0] + P[1] * P[1]);
    if (pl > 1e-6) U.slizg.value.set(P[0] / pl, P[1] / pl, Math.min(1, 1.25 * pl / P[2]), 0); else U.slizg.value.set(1, 0, 0, 0);
    const z = this._zar;
    U.zar.value.set(z.a[0], z.a[1], z.b[0], z.b[1]);
    U.zarMoc.value.set(Math.max(20, z.r), z.od < 0 ? 0 : z.moc * zarPo(czas - z.od));
  }
}
