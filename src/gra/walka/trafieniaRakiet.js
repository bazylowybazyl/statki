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

/** Światło wybuchu rakiety: `blysk` i `zar` gasną wykładniczo ze stałymi w sekundach, `zasieg` [m] przy skali 150 rośnie z jej pierwiastkiem. */
export const SWIATLO_TRAFIENIA = Object.freeze({
  barwa: Object.freeze([1, 0.72, 0.45]), blysk: 6, tBlysku: 0.06, zar: 1.2, tZaru: 0.4, narasta: 0.05, zycie: 0.65,
  zasieg: 1700, odsun: 0.6, najwiecej: 24, razem: 0.05, mocRazem: 3
});
/** Moc światła `t` sekund po wybuchu (przed barwą): od zera, przez błysk, do zera na końcu życia. */
export function mocTrafienia(t, S = SWIATLO_TRAFIENIA) {
  if (!(t > 0) || t >= S.zycie) return 0;
  const n = Math.min(1, t / S.narasta), po = Math.max(0, t - S.narasta), u = t / S.zycie;
  return n * n * (3 - 2 * n) * (S.blysk * Math.exp(-po / S.tBlysku) + S.zar * Math.exp(-po / S.tZaru)) * (1 - u * u);
}

export class TrafieniaRakiet {
  constructor() {
    this.pula = Array.from({ length: 128 }, () => ({
      x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, vx: 0, vy: 0, vz: 0, t: 0, skala: 0, start: 0, wLocie: false, moc: 0
    }));
    this.n = this.nast = 0;
  }

  dodaj(e, T, o, czas, wLocie) {
    if (this.n === this.pula.length) return;
    const w = this.pula[this.n++];
    w.start = this.nast = (this.nast + 29) & 127;
    w.wLocie = wLocie;
    w.t = czas;
    w.x = T[o]; w.y = T[o + 1]; w.z = T[o + 2];
    w.nx = wLocie ? 0 : T[o + 3]; w.ny = wLocie ? 0 : T[o + 4]; w.nz = wLocie ? 0 : T[o + 5];
    w.vx = T[o + 6]; w.vy = T[o + 7]; w.vz = T[o + 8];
    w.skala = (wLocie ? 23 : 48) * (0.8 + 0.2 * iskry[w.start].r);
    w.moc = this._zSasiadem(w) ? 0 : 1;
    for (let j = 0; j < (wLocie ? 3 : 6); j++) {
      const d = iskry[(w.start + j) & 127], r = w.skala * d.r;
      const v = r * 2.4, goracy = j < 3;
      e.kleb(w.x, w.y, w.z, w.vx + (d.x + w.nx) * v, w.vy + (d.y + w.ny) * v, w.vz + (d.z + w.nz) * v,
        r * 0.19, r * (goracy ? 0.96 : 1.32), (goracy ? 0.33 : 0.78) * d.r, goracy ? 0.66 : 0.21,
        0.075, 0.045, 0.04, goracy ? 2.8 : 0.21, 1, 0.11 + j * 0.02, 0.009, 2.2, j * 0.008, 1);
    }
  }

  /** Świeże światło tuż obok przejmuje moc nowego wybuchu: 57 rakiet salwy to kilkanaście świateł, a nie 57 na każdym pikselu burty. */
  _zSasiadem(w) {
    const S = SWIATLO_TRAFIENIA, r = 0.2 * S.zasieg * Math.sqrt(w.skala / 150), r2 = r * r;
    for (let i = this.n - 2; i >= 0; i--) {
      const q = this.pula[i], dx = q.x - w.x, dy = q.y - w.y, dz = q.z - w.z;
      if (!(q.moc > 0) || w.t - q.t > S.razem || w.t < q.t || dx * dx + dy * dy + dz * dz > r2) continue;
      q.moc = Math.min(S.mocRazem, Math.sqrt(q.moc * q.moc + 1));
      return true;
    }
    return false;
  }

  /** `swiatlo(x, y, z, r, g, b, moc, zasięg)` — światło na tę klatkę w układzie fizyki; bez niego sam obraz wybuchu. Zwraca false, gdy światła nie
   *  przyjęto (poza kadrem): takie nie zajmuje miejsca w limicie, bo wypychałoby trafienia przy burcie gracza. */
  rysuj(e, czas, swiatlo = null) {
    let swiatel = 0;
    for (let i = this.n - 1; i >= 0; i--) {
      const w = this.pula[i], t = czas - w.t;
      if (t < 0) continue;
      if (t >= 0.65) {
        this.pula[i] = this.pula[--this.n];
        this.pula[this.n] = w;
        continue;
      }
      const R = w.skala, dryf = w.wLocie ? (1 - Math.exp(-t * 10)) * 0.1 : t;
      const x = w.x + w.vx * dryf, y = w.y + w.vy * dryf, z = w.z + w.vz * dryf;
      if (swiatlo && w.moc > 0 && swiatel < SWIATLO_TRAFIENIA.najwiecej) {
        const S = SWIATLO_TRAFIENIA, m = w.moc * mocTrafienia(t), o = S.odsun * R;     // środek kuli ognia, nie punkt na blasze
        if (m > 0.01 && swiatlo(x + w.nx * o, y + w.ny * o, z + w.nz * o, S.barwa[0], S.barwa[1], S.barwa[2], m, S.zasieg * Math.sqrt(R / 150)) !== false) swiatel++;
      }
      if (t < 0.24) {
        const k = 1 - t / 0.24;
        e.swiatlo(x, y, z, x, y, z, R * (0.42 + 0.49 * k), 1, 0.89, 0.63, 7 * k ** 6, 3);
        e.swiatlo(x, y, z, x, y, z, R * (2.8 - k), 1, 0.16, 0.012, 1.9 * k * k, 3);
      }
      for (let j = 0; j < (w.wLocie ? 9 : 15); j++) {
        const d = iskry[(w.start + j) & 127], u = t / d.czas;
        if (u >= 1) continue;
        const dx = d.x + w.nx * 0.68, dy = d.y + w.ny * 0.68, dz = d.z + w.nz * 0.68;
        const a = R * (0.25 + d.droga * u * (1.6 - 0.6 * u)), b = a - R * (0.44 - 0.4 * u);
        e.swiatlo(x + dx * a, y + dy * a, z + dz * a, x + dx * b, y + dy * b, z + dz * b,
          R * 0.058 * d.r, 1, 0.55 - 0.46 * u, 0.04, 5.5 * (1 - u), 0);
      }
    }
  }
}
