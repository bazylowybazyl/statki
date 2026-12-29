// Wybuch salwy w układzie fizyki. Smugi, rozbłyski, odpryski i kłęby trafiają do tych samych partii.
// Każda detonacja dostaje inny wycinek wspólnego rozrzutu. Pauza zatrzymuje również iskry i żar.
//
// ŚWIATŁO WYBUCHU (2026-12-25) idzie do siatki świateł gry, więc oświetla kadłuby, ring i grunt. Barwa i moc jak `BLAST_LIGHT`
// w `src/3d/rockets/effects.js`, zasięg krótszy (tam 2200): salwa ma zostawiać na burcie jasną plamę, a nie rozjaśniać cały okręt. Szybki błysk i dłuższy żar kuli ognia. Narasta przez `NARASTA`, bo światło, które wyskakuje w jednej
// klatce, czyta się jak usterka. Trafienia salwy w to samo miejsce w tej samej chwili dają jedno, mocniejsze światło.
import { los } from '../../3d/bomby/efektyBomb3D.js';

const losuj = los(0x35fe);
const iskry = Array.from({ length: 128 }, () => {
  const a = losuj() * 2 * Math.PI, z = 2 * losuj() - 1, h = Math.sqrt(1 - z * z);
  return { x: h * Math.cos(a), y: h * Math.sin(a), z, droga: 1.1 + 3.2 * losuj(), czas: 0.19 + 0.45 * losuj(), r: 0.6 + losuj() };
});

/**
 * Barwy trafienia: rdzeń i łuna błysku (r, g, b, moc), iskry (r, zieleń na starcie, jej spadek, b), kłęby (albedo, żar, gęstość, barwa żaru).
 * Głowica rakiety pali się pomarańczowo i dymi, grot plazmy Terra Novy rozbryzguje się na niebiesko i prawie nie zostawia dymu.
 */
const GLOWICA = Object.freeze({
  rdzen: [1, 0.89, 0.63, 7], luna: [1, 0.16, 0.012, 1.9], iskra: [1, 0.55, 0.46, 0.04],
  albedo: [0.075, 0.045, 0.04], zar: [2.8, 0.21], gest: [0.66, 0.21], gaz: [1, 0.11, 0.009],
  swiatlo: [1, 0.72, 0.45]
});
const PLAZMA = Object.freeze({
  rdzen: [0.6, 0.86, 1, 8], luna: [0.012, 0.24, 1, 2.6], iskra: [0.16, 0.72, 0.6, 1],
  albedo: [0.02, 0.035, 0.07], zar: [2.6, 0.7], gest: [0.42, 0.1], gaz: [0.03, 0.34, 1],
  swiatlo: [0.3, 0.62, 1]
});
/** Światło wybuchu rakiety: `blysk` i `zar` gasną wykładniczo ze stałymi w sekundach, `zasieg` [m] przy skali 150 rośnie z jej pierwiastkiem. */
export const SWIATLO_TRAFIENIA = Object.freeze({
  blysk: 6, tBlysku: 0.06, zar: 1.2, tZaru: 0.4, narasta: 0.05, zycie: 0.65,
  zasieg: 1700, odsun: 0.6, najwiecej: 24, razem: 0.05, mocRazem: 3
});
/** Moc światła `t` sekund po wybuchu (przed barwą głowicy): od zera, przez błysk, do zera na końcu życia. */
export function mocTrafienia(t, S = SWIATLO_TRAFIENIA) {
  if (!(t > 0) || t >= S.zycie) return 0;
  const n = Math.min(1, t / S.narasta), po = Math.max(0, t - S.narasta), u = t / S.zycie;
  return n * n * (3 - 2 * n) * (S.blysk * Math.exp(-po / S.tBlysku) + S.zar * Math.exp(-po / S.tZaru)) * (1 - u * u);
}

export class TrafieniaRakiet {
  constructor() {
    this.pula = Array.from({ length: 128 }, () => ({
      x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, vx: 0, vy: 0, vz: 0, t: 0, skala: 0, start: 0, wLocie: false, kaseta: false, B: GLOWICA, moc: 0
    }));
    this.n = this.nast = 0;
    this.kleb = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r0: 0, r1: 0, zycie: 0, gest: 0,
      ar: GLOWICA.albedo[0], ag: GLOWICA.albedo[1], ab: GLOWICA.albedo[2], zar: 0, zr: 1, zg: 0, zb: 0,
      opor: 0, opoznienie: 0, rosnie: 0, czapa: false, pelnyKrok: true };
  }

  _wpis(T, o, czas, wLocie, B, kaseta) {
    if (this.n === this.pula.length) return null;
    const w = this.pula[this.n++];
    w.start = this.nast = (this.nast + 29) & 127;
    w.wLocie = wLocie;
    w.kaseta = kaseta;
    w.B = B;
    w.t = czas;
    w.x = T[o]; w.y = T[o + 1]; w.z = T[o + 2];
    w.nx = wLocie ? 0 : T[o + 3]; w.ny = wLocie ? 0 : T[o + 4]; w.nz = wLocie ? 0 : T[o + 5];
    w.vx = T[o + 6]; w.vy = T[o + 7]; w.vz = T[o + 8];
    return w;
  }

  /** `sila` 1 to głowica rakiety; ciężki grot jest większy. */
  dodaj(e, T, o, czas, wLocie, plazma = false, sila = 1) {
    const B = plazma ? PLAZMA : GLOWICA;
    const w = this._wpis(T, o, czas, wLocie, B, false);
    if (!w) return;
    w.skala = (wLocie ? 23 : 48) * sila * (0.8 + 0.2 * iskry[w.start].r);
    w.moc = this._zSasiadem(w) ? 0 : 1;
    for (let j = 0; j < (wLocie ? 3 : 6); j++) {
      const d = iskry[(w.start + j) & 127], r = w.skala * d.r;
      const v = r * 2.4, goracy = j < 3;
      e.kleb(w.x, w.y, w.z, w.vx + (d.x + w.nx) * v, w.vy + (d.y + w.ny) * v, w.vz + (d.z + w.nz) * v,
        r * 0.19, r * (goracy ? 0.96 : 1.32), (goracy ? 0.33 : 0.78) * d.r, B.gest[goracy ? 0 : 1],
        B.albedo[0], B.albedo[1], B.albedo[2], B.zar[goracy ? 0 : 1], B.gaz[0], B.gaz[1] + j * 0.02, B.gaz[2], 2.2, j * 0.008, 1);
    }
  }

  // W zamkniętej kasecie kula rośnie wokół głowicy. Cztery języki ognia
  // rozrywają brzeg, potem z otworu wydostaje się już tylko ciemny dym.
  zKasety(e, T) {
    const w = this._wpis(T, 0, T[9], false, GLOWICA, true);
    if (!w) return;
    const q = this.kleb;
    w.skala = 27;
    w.moc = 1;
    q.x = w.x; q.y = w.y; q.z = w.z;
    q.vx = w.vx; q.vy = w.vy; q.vz = w.vz;
    q.r0 = 6; q.r1 = w.skala; q.zycie = 0.36; q.gest = 1.5;
    q.zar = 6.4; q.zg = 0.28; q.zb = 0.022; q.rosnie = 1;
    e.klebZRekordu(q);
    q.r0 = 3; q.zb = GLOWICA.gaz[2];
    for (let j = 0; j < 8; j++) {
      const d = iskry[(w.start + j) & 127], ogien = j < 4;
      const v = ogien ? 61 : 39, n = ogien ? 19 : 54;
      q.vx = w.vx + d.x*v + w.nx*n; q.vy = w.vy + d.y*v + w.ny*n; q.vz = w.vz + d.z*v + w.nz*n;
      q.r1 = (ogien ? 10 : 16) + 5*d.r; q.zycie = ogien ? 0.31 : 0.59; q.gest = ogien ? 1.08 : 0.46;
      q.zar = ogien ? 4.7 : 0.16; q.zg = GLOWICA.gaz[1] + j * 0.025; q.rosnie = ogien ? 1 : 0;
      e.klebZRekordu(q);
    }
  }

  /** Świeże światło tuż obok przejmuje moc nowego wybuchu: 57 rakiet salwy to kilkanaście świateł, a nie 57 na każdym pikselu burty. */
  _zSasiadem(w) {
    const S = SWIATLO_TRAFIENIA, r = 0.2 * S.zasieg * Math.sqrt(w.skala / 150), r2 = r * r;
    for (let i = this.n - 2; i >= 0; i--) {
      const q = this.pula[i], dx = q.x - w.x, dy = q.y - w.y, dz = q.z - w.z;
      if (q.kaseta || !(q.moc > 0) || w.t - q.t > S.razem || w.t < q.t || dx * dx + dy * dy + dz * dz > r2) continue;
      q.moc = Math.min(S.mocRazem, Math.sqrt(q.moc * q.moc + 1));
      return true;
    }
    return false;
  }

  /** `swiatlo(x, y, z, r, g, b, moc, zasięg)` — światło na tę klatkę w układzie fizyki; bez niego sam obraz wybuchu. Zwraca false, gdy światła nie
   *  przyjęto (poza kadrem): takie nie zajmuje miejsca w limicie, bo wypychałoby trafienia przy burcie gracza. */
  rysuj(e, czas, swiatlo = null) {
    let swiatel = 0;
    // Sto grotów w jednej salwie sumowało błyski w białą plamę na cały okręt, więc im więcej świeżych trafień, tym słabszy każdy z nich.
    let swieze = 0;
    for (let i = 0; i < this.n; i++) if (this.pula[i].B === PLAZMA && czas - this.pula[i].t < 0.24) swieze++;
    const tlum = swieze > 8 ? (8 / swieze) ** 0.7 : 1;
    for (let i = this.n - 1; i >= 0; i--) {
      const w = this.pula[i], t = czas - w.t;
      if (t < 0) continue;
      if (t >= 0.65) {
        this.pula[i] = this.pula[--this.n];
        this.pula[this.n] = w;
        continue;
      }
      const R = w.skala, B = w.B, dryf = w.wLocie ? (1 - Math.exp(-t * 10)) * 0.1 : t;
      const x = w.x + w.vx * dryf, y = w.y + w.vy * dryf, z = w.z + w.vz * dryf;
      if (swiatlo && w.moc > 0 && swiatel < SWIATLO_TRAFIENIA.najwiecej) {
        const S = SWIATLO_TRAFIENIA, m = w.moc * mocTrafienia(t), o = w.kaseta ? 0 : S.odsun * R;
        const zasieg = w.kaseta ? R * 4 : S.zasieg * Math.sqrt(R / 150);
        if (m > 0.01 && swiatlo(x + w.nx * o, y + w.ny * o, z + w.nz * o, B.swiatlo[0], B.swiatlo[1], B.swiatlo[2], m, zasieg) !== false) swiatel++;
      }
      if (t < 0.24) {
        const k = 1 - t / 0.24, m = B === PLAZMA ? tlum : 1;
        for (let j = 0; j < 2; j++) {
          const c = j ? B.luna : B.rdzen, r = R * (j ? 2.8 - k : 0.42 + 0.49 * k);
          e.swiatlo(x, y, z, x, y, z, r, c[0], c[1], c[2], c[3] * m * (j ? k*k : k**6), 3);
        }
      }
      const kierunek = w.kaseta ? 1.08 : 0.68;
      for (let j = 0; j < (w.wLocie ? 9 : 15); j++) {
        const d = iskry[(w.start + j) & 127], u = t / d.czas;
        if (u >= 1) continue;
        const dx = d.x + w.nx * kierunek, dy = d.y + w.ny * kierunek, dz = d.z + w.nz * kierunek;
        const a = R * (0.25 + d.droga * u * (1.6 - 0.6 * u)), b = a - R * (0.44 - 0.4 * u);
        e.swiatlo(x + dx * a, y + dy * a, z + dz * a, x + dx * b, y + dy * b, z + dz * b,
          R * 0.058 * d.r, B.iskra[0], B.iskra[1] - B.iskra[2] * u, B.iskra[3], 5.5 * (1 - u), 0);
      }
    }
  }
}
