// Wybuch salwy w układzie fizyki. Smugi, rozbłyski, odpryski i kłęby trafiają do tych samych partii.
// Każda detonacja dostaje inny wycinek wspólnego rozrzutu. Pauza zatrzymuje również iskry i żar.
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
  albedo: [0.075, 0.045, 0.04], zar: [2.8, 0.21], gest: [0.66, 0.21], gaz: [1, 0.11, 0.009]
});
const PLAZMA = Object.freeze({
  rdzen: [0.6, 0.86, 1, 8], luna: [0.012, 0.24, 1, 2.6], iskra: [0.16, 0.72, 0.6, 1],
  albedo: [0.02, 0.035, 0.07], zar: [2.6, 0.7], gest: [0.42, 0.1], gaz: [0.03, 0.34, 1]
});

export class TrafieniaRakiet {
  constructor() {
    this.pula = Array.from({ length: 128 }, () => ({
      x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, vx: 0, vy: 0, vz: 0, t: 0, skala: 0, start: 0, wLocie: false, B: GLOWICA
    }));
    this.n = this.nast = 0;
  }

  /** `sila` 1 to głowica rakiety; ciężki grot jest większy. */
  dodaj(e, T, o, czas, wLocie, plazma = false, sila = 1) {
    if (this.n === this.pula.length) return;
    const w = this.pula[this.n++];
    w.start = this.nast = (this.nast + 29) & 127;
    w.wLocie = wLocie;
    const B = w.B = plazma ? PLAZMA : GLOWICA;
    w.t = czas;
    w.x = T[o]; w.y = T[o + 1]; w.z = T[o + 2];
    w.nx = wLocie ? 0 : T[o + 3]; w.ny = wLocie ? 0 : T[o + 4]; w.nz = wLocie ? 0 : T[o + 5];
    w.vx = T[o + 6]; w.vy = T[o + 7]; w.vz = T[o + 8];
    w.skala = (wLocie ? 23 : 48) * sila * (0.8 + 0.2 * iskry[w.start].r);
    for (let j = 0; j < (wLocie ? 3 : 6); j++) {
      const d = iskry[(w.start + j) & 127], r = w.skala * d.r;
      const v = r * 2.4, goracy = j < 3;
      e.kleb(w.x, w.y, w.z, w.vx + (d.x + w.nx) * v, w.vy + (d.y + w.ny) * v, w.vz + (d.z + w.nz) * v,
        r * 0.19, r * (goracy ? 0.96 : 1.32), (goracy ? 0.33 : 0.78) * d.r, B.gest[goracy ? 0 : 1],
        B.albedo[0], B.albedo[1], B.albedo[2], B.zar[goracy ? 0 : 1], B.gaz[0], B.gaz[1] + j * 0.02, B.gaz[2], 2.2, j * 0.008, 1);
    }
  }

  rysuj(e, czas) {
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
      if (t < 0.24) {
        const k = 1 - t / 0.24, m = B === PLAZMA ? tlum : 1;
        e.swiatlo(x, y, z, x, y, z, R * (0.42 + 0.49 * k), B.rdzen[0], B.rdzen[1], B.rdzen[2], B.rdzen[3] * m * k ** 6, 3);
        e.swiatlo(x, y, z, x, y, z, R * (2.8 - k), B.luna[0], B.luna[1], B.luna[2], B.luna[3] * m * k * k, 3);
      }
      for (let j = 0; j < (w.wLocie ? 9 : 15); j++) {
        const d = iskry[(w.start + j) & 127], u = t / d.czas;
        if (u >= 1) continue;
        const dx = d.x + w.nx * 0.68, dy = d.y + w.ny * 0.68, dz = d.z + w.nz * 0.68;
        const a = R * (0.25 + d.droga * u * (1.6 - 0.6 * u)), b = a - R * (0.44 - 0.4 * u);
        e.swiatlo(x + dx * a, y + dy * a, z + dz * a, x + dx * b, y + dy * b, z + dz * b,
          R * 0.058 * d.r, B.iskra[0], B.iskra[1] - B.iskra[2] * u, B.iskra[3], 5.5 * (1 - u), 0);
      }
    }
  }
}
