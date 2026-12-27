// Dane Marsa dla wspólnych kafli. Liczymy raz w workerze przy starcie, także gdy okręt jest daleko.
// Pomiary MOLA i poziomy 127 jezior są liczbami w metrach, brzeg wyznacza przecięcie lustra z rzeźbą.
import { MIASTA } from '../../data/marsOsady.js';
import { odlegloscOdWody, POZIOM_MORZA, R_MARSA } from '../../game/planeta21/marsDane.js';
import { smooth, szum3D } from '../../game/planeta21/pole.js';
import { DNO_POMIARU, SPADEK_JEZIOR } from '../../game/planeta21/rzezbaPomiaru.js';
import { kierunekMiejsca, polaSieci, SIATKI } from '../planetaReguly/siecObiektow.js';

export { R_MARSA };
const W = 2048, H = 1024, N = W * H, ZERO = 16384;
export const BAJTY_LOTU = 3 * N, BAJTY_LUSTER = 2 * N;

export function polaMarsa() {
  const obiekty = MIASTA.map(([lon, lat, r, wielkosc, obrot, okres]) => ({
    c: kierunekMiejsca(lon, lat), r: r * 1000, zasieg: 3.2, rodzaj: 0, obrot, dane: [wielkosc, okres * 1000, 0, 0]
  }));
  return polaSieci({ R: R_MARSA, siatki: SIATKI.mars, trasy: [], obiekty });
}

/** Z mars_lot bierzemy wyłącznie wysokości i szorstkość, z mars_rzezba tylko początkową tabelę luster.
 * Pełne współczynniki krzywej sklejanej wchodzą na kartę razem z terenem przy dolocie. */
export function pomiaryMarsa(lot, rzezba) {
  if (lot.byteLength < BAJTY_LOTU || rzezba.byteLength < BAJTY_LUSTER) throw new Error('Niepełny pomiar Marsa');
  const mola = new Int16Array(lot, 0, N), szorstkosc = new Uint8Array(lot, 2 * N, N), lustra = new Uint16Array(rzezba, 0, N);
  const wys = new Int16Array(N), woda = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const h = mola[i] - POZIOM_MORZA;
    wys[i] = Math.max(-DNO_POMIARU, h);
    if (h <= lustra[i]) woda[i] = 1;
  }
  const odWody = odlegloscOdWody(woda, W, H), cechy = new Uint8Array(4 * N);
  for (let y = 0; y < H; y++) {
    const cieplo = smooth(58, 18, Math.abs((y + 0.5) / H * 180 - 90));
    for (let i = y * W; i < (y + 1) * W; i++) {
      // Klimat gruntu jak w siatkaMarsa, z wilgocią także od jezior. Szczegóły roślinności powstają w regułach.
      const wilgoc = Math.exp(-odWody[i] / 650) * 0.75 + Math.exp(-odWody[i] / 120) * 0.35;
      const nisko = smooth(2500, -2500, mola[i]), rowno = smooth(420, 110, (szorstkosc[i] / 4) ** 2);
      const zielen = (wilgoc * 0.7 + cieplo * 0.35) * nisko * (0.55 + 0.45 * rowno) * cieplo;
      // Dwa ostatnie bajty mieszczą albo głębokość oceanu ze znakiem minus, albo wysokość lustra.
      const poziom = ZERO + (lustra[i] || Math.min(0, mola[i] - POZIOM_MORZA));
      cechy[4 * i] = szorstkosc[i];
      cechy[4 * i + 1] = Math.min(255, Math.round(zielen * 255));
      cechy[4 * i + 2] = poziom & 255;
      cechy[4 * i + 3] = poziom >> 8;
    }
  }
  return { rzezba: { wys, w: W, h: H }, cechy, noise: szum3D(21) };
}

/** Ten sam odczyt na karcie i w Node. Wynik: odchylenie wysokości [m], zieleń, głębokość oceanu [m], lustro [m].
 * Wysokość lustra z najwyższej z czterech próbek opada na brzegu dokładnie tak jak w probka() i planeta.js. */
export function czytajCechyMarsa(T, teksel) {
  const { floor, max, min, mix, smoothstep, vec2, vec4 } = T;
  return uv => {
    const q = uv.mul(vec2(W, H)).sub(0.5).toVar(), a = floor(q).toVar(), f = q.sub(a).toVar();
    const odczyt = (x, y) => {
      const v = floor(teksel(a.x.add(x), a.y.add(y)).mul(255).add(0.5)).toVar();
      const poziom = v.z.add(v.w.mul(256)).sub(ZERO).toVar();
      return vec4(v.x.mul(v.x).mul(1 / 16), v.y.mul(1 / 255), max(poziom.negate(), 0), max(poziom, 0)).toVar();
    };
    const A = odczyt(0, 0), B = odczyt(1, 0), C = odczyt(0, 1), D = odczyt(1, 1);
    const najwyzsze = max(max(A.w, B.w), max(C.w, D.w)).toVar();
    const liniowo = (a, b, c, d) => mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    const pokrycie = liniowo(min(A.w, 1), min(B.w, 1), min(C.w, 1), min(D.w, 1));
    const lustro = najwyzsze.sub(smoothstep(0, 0.25, pokrycie).oneMinus().mul(SPADEK_JEZIOR));
    return vec4(liniowo(A.xyz, B.xyz, C.xyz, D.xyz), max(lustro, 0));
  };
}
