// Wybuch salwy w układzie fizyki. Smugi, rozbłyski, odpryski i kłęby trafiają do tych samych partii.
// Każda detonacja dostaje inny wycinek wspólnego rozrzutu. Pauza zatrzymuje również iskry i żar.
import { los } from '../../3d/bomby/efektyBomb3D.js';

const losuj = los(0x35fe);
const iskry = Array.from({ length: 128 }, () => {
  const a = losuj() * 2 * Math.PI, z = 2 * losuj() - 1, h = Math.sqrt(1 - z * z);
  return { x: h * Math.cos(a), y: h * Math.sin(a), z, droga: 1.1 + 3.2 * losuj(), czas: 0.19 + 0.45 * losuj(), r: 0.6 + losuj() };
});

export class TrafieniaRakiet {
  constructor() {
    this.pula = Array.from({ length: 128 }, () => ({
      x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, vx: 0, vy: 0, vz: 0, t: 0, skala: 0, start: 0, wLocie: false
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
    for (let j = 0; j < (wLocie ? 3 : 6); j++) {
      const d = iskry[(w.start + j) & 127], r = w.skala * d.r;
      const v = r * 2.4, goracy = j < 3;
      e.kleb(w.x, w.y, w.z, w.vx + (d.x + w.nx) * v, w.vy + (d.y + w.ny) * v, w.vz + (d.z + w.nz) * v,
        r * 0.19, r * (goracy ? 0.96 : 1.32), (goracy ? 0.33 : 0.78) * d.r, goracy ? 0.66 : 0.21,
        0.075, 0.045, 0.04, goracy ? 2.8 : 0.21, 1, 0.11 + j * 0.02, 0.009, 2.2, j * 0.008, 1);
    }
  }

  rysuj(e, czas) {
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
