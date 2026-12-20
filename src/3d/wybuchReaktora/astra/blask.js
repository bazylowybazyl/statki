// Krzywe światła w jednostkach długości okrętu. Wartości liniowe HDR przed bloomem i ACES.
// Trzy pasy jednej tekstury. Poziomo odległość od osi optycznej źródła, pionowo czas.
// Pierścień jest osobny, dzięki czemu nie rozmywa się w trakcie interpolacji.
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three/webgpu';

const N = 384;
export const ZASIEG = 6.4;
const CZAS = [0, .016, .11, .18, .26, .36, .51, .65, 3.4, 3.7, 4.7, 5.7, 6.7, 7.7, 8.7, 9.7, 10.7, 11.7, 12];
const WIERSZE = CZAS.length * 3;

// Dwie składowe rozproszenia. Wąska warstwa ma gorętszy profil i zanika przed szeroką.
// [promień połówkowy rdzenia, R,G,B, promień półświatła łuny, R,G,B]
const ZAR = [
  [.045, .6,.36,.065, .10,.14,.08,.008],
  [.079, 3.2,2,.21, .22,.27,.12,.012],
  [.14, 4.8,2.38,.26, .40,.89,.23,.008],
  [.18, 5.3,3.8,.22, .55,1.64,.32,.008],
  [.225, 4.4,3.4,.15, .76,1.65,.55,.013],
  [.35, 4.3,4,.255, 1.24,2.6,.82,.02],
  [.40, 4,3.9,.95, 1.49,2.6,1.35,.17],
  [.87, 3.5,3.6,3.3, 1.39,4.1,4.78,1.64],
  [.87, 3.5,3.6,3.3, 1.39,4.1,4.78,1.64],
  [.66, 3.2,3.1,2.1, 1.5,3,2.7,.53],
  [.49, 3.3,3,.75, 1.51,2.28,1.54,.19],
  [.42, 3.82,3.15,.42, 1.55,1.73,1.05,.076],
  [.48, 3.4,2.76,.39, 1.4,1.32,.61,.038],
  [.48, 3.2,1.84,.216, 1.3,.91,.32,.012],
  [.48, 2.52,1.18,.073, 1.01,.57,.204,.009],
  [.43, 1.46,.33,.017, .85,.35,.121,.009],
  [.37, .39,.12,.011, .69,.153,.045,.006],
  [.26,.083,.027,.006, .46,.036,.012,.003],
  [.2,0,0,0, .3,0,0,0]
];

const MIETA = [
  [.045,.35,.68,.1, .1,.07,.17,.012],
  [.085,2.6,3.1,.69, .2,.17,.36,.016],
  [.18,3.8,4.3,1.1, .39,.44,.69,.038],
  [.22,3.9,4.2,1.2, .5,.64,1,.05],
  [.26,3.9,4.5,1.4, .58,.82,1.11,.056],
  [.32,3.6,4.4,1.6, .76,.72,1.3,.07],
  [.40,3.2,4.2,2.8, 1.17,.54,1.36,.26],
  [.39,2.18,5.4,3.55, 1.37,.35,1.8,.182],
  [.39,2.18,5.4,3.55, 1.37,.35,1.8,.182],
  [.39,2.1,3.9,2.66, 1.31,.32,1.23,.14],
  [.50,2.5,3.4,1.7, 1.48,.37,.93,.12],
  [.46,2.15,3.25,.84, 1.38,.36,.65,.065],
  [.43,1.95,2.7,.37, 1.28,.27,.39,.031],
  [.39,1.46,1.96,.14, 1.04,.14,.20,.014],
  [.36,.98,1.25,.06, .83,.08,.116,.008],
  [.32,.45,.58,.026, .69,.04,.05,.004],
  [.26,.13,.16,.011, .56,.02,.025,.002],
  [.24,.035,.038,.003, .42,.005,.006,.001],
  [.2,0,0,0, .3,0,0,0]
];

export function gladko(a, b, x) {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

function profil(x) {
  // Gładko w osi i z dłuższym ogonem niż Gauss.
  return 1 / (1 + x * x * (.34 + .66 * x * x));
}

export function pieczBlask() {
  const dane = new Uint16Array(4 * N * WIERSZE);
  for (let p = 0; p < 3; p++) {
    for (let j = 0; j < CZAS.length; j++) {
      const w = (p === 0 ? ZAR : MIETA)[j];
      for (let i = 0; i < N; i++) {
        const r = i * ZASIEG / (N - 1);
        const a = profil(r / w[0]), b = profil(r / w[4]);
        const k = (1 - gladko(3.2, ZASIEG, r)) * (1 - gladko(.42, 1.05, a * w[2] + b * w[6]) * .39);
        const R = k * (a * w[1] + b * w[5]);
        const G = k * (a * w[2] + b * w[6]);
        const B = k * (a * w[3] + b * w[7]);
        const off = ((p * CZAS.length + j) * N + i) * 4;
        dane[off] = DataUtils.toHalfFloat(p === 2 ? B * .90 : R);
        dane[off + 1] = DataUtils.toHalfFloat(p === 2 ? (R + G) * .48 : G);
        dane[off + 2] = DataUtils.toHalfFloat(p === 2 ? G * 1.25 : B);
      }
    }
  }
  const tex = new DataTexture(dane, N, WIERSZE, RGBAFormat, HalfFloatType);
  tex.magFilter = tex.minFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Współrzędne środków tekseli. Te same dwa wiersze po obu końcach plateau.
export function wiersz(t, p) {
  let i = 1;
  while (i < CZAS.length - 1 && t > CZAS[i]) i++;
  const f = (t - CZAS[i - 1]) / (CZAS[i] - CZAS[i - 1]);
  return (p * CZAS.length + i - .5 + f) / WIERSZE;
}

export function fala(t, out) {
  // Krótki przyspieszony start, potem niemal stała prędkość 6 L/s.
  const r = 6 * t + .195 * (1 - Math.exp(-t * 35));
  const w = .061 + .16 * t + .20 * gladko(.155, .39, t);
  const pik = gladko(.026, .144, t) * (1 - gladko(.16, .426, t));
  out.set(r, 1 / w, pik * (.445 + .49 * Math.exp(-((t - .165) ** 2) * 510)), gladko(.068, .135, t));
}
