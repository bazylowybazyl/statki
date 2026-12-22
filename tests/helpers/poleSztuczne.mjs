// Sztuczne pole ośrodka dla obrazu: krater i bruzda ulepione tym samym kodem co w grze (`PoleGruntu`, `PoleWody`), ale bez okrętu
// i bez terenu planety. Bierze je test obrazu i strona gry (`scripts/webgpu/grunt-gra.mjs`, import przez Vite).
import { N, OCZKO, PoleGruntu } from '../../src/okrety-szkielet/osrodek/poleGruntu.js';
import { PoleWody } from '../../src/okrety-szkielet/osrodek/poleWody.js';

export const ZD_F = 14;

class Plaski extends PoleGruntu {
  constructor(rodzaj) { super({ R: 1 }, null); this.jaki = rodzaj; }
  _teren(i, j, c) { this.lustro[c] = -1e9; this.rodzaj[c] = this.jaki; return (this.h0[c] = 0); }
}
const losowanie = ziarno => () => (ziarno = Math.imul(ziarno, 48271) >>> 0 || 1) / 4294967296;

/**
 * `ksztalt`: 'krater' (promień `r`, głębokość `g`), 'bruzda' (długość `dl`, szerokość `szer`, głębokość `g`), 'oba'. `rodzaj` 0–3 jak w
 * kontrakcie. Oś u bruzdy biegnie przez środek pola. Zwraca { grunt, dz, slad, zd, nZd } — `zd` z miejscami w metrach pola.
 */
export function ziemiaSztuczna({ ksztalt = 'krater', r = 130, g = 95, dl = 2500, szer = 230, rodzaj = 0, ziarno = 5, u0 = 0, v0 = 0 } = {}) {
  const P = new Plaski(rodzaj), los = losowanie(ziarno);
  P.h0.fill(NaN);
  if (ksztalt !== 'bruzda') P.krater(u0, v0, r, g, 0);
  if (ksztalt !== 'krater') {
    const od = u0 - dl / 2, krok = 26;
    for (let s = 0; s <= dl; s += krok) {
      const t = s / dl, gleb = g * 0.62 * Math.min(1, 2.6 * t + 0.12) * (1 - 0.35 * t) * (0.86 + 0.28 * los()), pol = szer / 2 * (0.75 + 0.25 * Math.min(1, 5 * t)), sr = v0 + 34 * Math.sin(t * 5.1) + 9 * (los() - 0.5);
      let obj = 0;
      // Dno okrętu nie jest równe: kil, burty i to, co zwisa.
      for (let k = 0; k < 5; k++) obj += P.wygniec(od + s + 12 * (los() - 0.5), sr + (k - 2) * 0.42 * pol, pol * (0.45 + 0.2 * los()), -gleb * (1 - 0.13 * Math.abs(k - 2)) * (0.85 + 0.3 * los()), 0);
      for (const strona of [-1, 1]) if (los() > 0.12) P.usyp(od + s + 40 * (los() - 0.5), sr + strona * pol * (1.18 + 0.4 * los()), 34 + 46 * los(), obj * 0.30 * (0.5 + los()), 0);
      if (s > dl - 90) P.usyp(od + dl + 60 + 50 * los(), sr + 110 * (los() - 0.5), 60, obj * 0.6, 0);
    }
  }
  P.sypieDo = 1e9;
  for (let i = 0; i < 160; i++) P.osyp(1e9);
  const grunt = P.pakuj(), bruzda = ksztalt !== 'krater';
  const zd = [[u0, v0, bruzda ? 1 : 0.15, 640, r, 2e6, rodzaj]];
  if (bruzda) for (let i = 0; i <= 6; i++) zd.push([u0 - dl / 2 + i * dl / 6, v0, 0.95, 620 - 95 * i, 90, 4e5, rodzaj]);
  return { grunt, zd, P };
}

/** Lej i fale po masie wody wypchniętej kadłubem, `t` sekund po uderzeniu. */
export function wodaSztuczna({ r = 170, g = 9.8, t = 2.4, glebokosc = 900, u0 = 0, v0 = 0 } = {}) {
  const W = new PoleWody({ N, oczko: OCZKO, g });
  W.zakotwicz();
  for (let k = 0; k < N * N; k++) W.ustawGlebokosc(k, glebokosc);
  for (let s = 0, dt = 1 / 60; s < t; s += dt) {
    if (s < 0.7) { W.wcisnij(u0 + 260 * s, v0, r, -220 * Math.min(1, s / 0.45), 420); W.pchnij(u0 + 260 * s, v0, r, 60, 0, dt); }
    W.krok(dt);
  }
  return { woda: W.pakuj(), W };
}

/** Pakiet jak z rdzenia: `baza` (9 liczb), `R`, części z funkcji wyżej. Zdarzenia przechodzą do ramy planety. */
export function pakietSztuczny({ baza, R, nr = 1, grunt = null, woda = null, zd = [] }) {
  const b = Float64Array.from(baza), Z = new Float32Array(zd.length * ZD_F);
  zd.forEach(([u, v, slizg, pred, r, obj, rodzaj], i) => {
    const p = [0, 1, 2].map(q => b[q] * u + b[3 + q] * v + b[6 + q] * R), l = Math.hypot(...p) / R;
    Z.set([...p.map(x => x / l), b[6], b[7], b[8], b[0] * slizg, b[1] * slizg, b[2] * slizg, pred, r, obj, rodzaj, (i * 0.37) % 1], i * ZD_F);
  });
  return { nr, baza: b, R, N, oczko: OCZKO, grunt, woda, zd: Z, nZd: zd.length };
}
