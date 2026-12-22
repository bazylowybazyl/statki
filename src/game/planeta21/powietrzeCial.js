// Powietrze ciał Sol dla lotu: temperatura, gęstość, ciśnienie i prędkość dźwięku na danej wysokości. Czysty moduł, SI.
// Ciało bez wpisu ma powietrze Planety 21 (`powietrze` w atmosfera.js) razy mnożnik z `CIALA_LOTU`, co do bitu jak
// przed tym modułem. Nowe ciało z własnym powietrzem to wiersz tabeli, nic więcej.
//
// gaz        stała gazu [J/(kg·K)]
// kappa      cp/cv do prędkości dźwięku
// kappaFali  opcjonalnie cp/cv za mocną falą uderzeniową. Drgania i rozpad cząsteczek zabierają energię, więc jest
//            mniejsza od `kappa` i to ona decyduje, jak gorący robi się gaz przed kadłubem.
// rozpad     opcjonalnie [K]: do tylu najwyżej nagrzewa fala, bo resztę energii pochłania rozpad cząsteczek (CO₂ ok. 6500)
// warstwy    [[z, T, p], …] rosnąco po z. Wysokość [m] od powierzchni odniesienia ciała (`poziom` w `CIALA_LOTU`),
//            może być ujemna. T w kelwinach, p w paskalach.
// kres       [m] od tej samej powierzchni: gęstość gaśnie do zera na ostatnich 20 km
//
// Między wierszami T jest liniowa, a p wynika z równowagi słupa o stałym spadku temperatury, więc p i ρ są ciągłe
// i trafiają w tabelę. Poza tabelą: pod nią ten sam spadek, nad nią stała temperatura.
import { GAZ, fala, powietrze } from './atmosfera.js';
import { CIALA_LOTU, gestoscPowietrza } from './uklad.js';

export const POWIETRZE_CIAL = {
  // Model VIRA, niskie szerokości (Seiff i in. 1985, Adv. Space Res. 5(11), 3–58). Wiersze co 5 i 10 km sprawdzone
  // z tabelą w en.wikipedia.org/wiki/Atmosphere_of_Venus, ciśnienie przy gruncie z ECSS-E-ST-10-04C G.7.2 (92,1 bar).
  // Średnia masa cząsteczkowa 43,45 (NASA Venus Fact Sheet). Przy gruncie wychodzi 65,4 kg/m³, w VIRA 64,8.
  venus: {
    gaz: 191.4, kappa: 1.2, kappaFali: 1.13, rozpad: 6500, kres: 135000,
    warstwy: [
      [0, 735.3, 9210000], [5000, 696.8, 6665000], [10000, 658.2, 4739000], [15000, 620.8, 3304000],
      [20000, 580.7, 2252000], [25000, 539.2, 1493000], [30000, 496.9, 985100], [35000, 455.5, 591700],
      [40000, 417.6, 350100], [45000, 385.4, 197900], [50000, 350.5, 106600], [55000, 302.3, 53140],
      [60000, 262.8, 23570], [65000, 243.2, 9765], [70000, 229.8, 3690], [80000, 197.1, 476],
      [90000, 169.4, 37.36], [100000, 175.4, 2.66]
    ]
  }
};

// ln p jest liniowe w ln T (albo w z, gdy temperatura się nie zmienia). Wykładniki liczymy raz na wiersz.
const PRZYGOTOWANE = new Map();
function przygotuj(w) {
  const t = w.warstwy, n = t.length;
  const g = { spadek: new Float64Array(n), wykladnik: new Float64Array(n), skala: new Float64Array(n) };
  for (let i = 0; i + 1 < n; i++) {
    const [z0, T0, p0] = t[i], [z1, T1, p1] = t[i + 1], ln = Math.log(p1 / p0);
    g.spadek[i] = (T1 - T0) / (z1 - z0);
    if (Math.abs(T1 - T0) > 1e-3) g.wykladnik[i] = ln / Math.log(T1 / T0);
    else g.skala[i] = ln / (z1 - z0);
  }
  g.skala[n - 1] = Math.log(t[n - 1][2] / t[n - 2][2]) / (t[n - 1][0] - t[n - 2][0]);
  PRZYGOTOWANE.set(w, g);
  return g;
}

/** Powietrze ciała `k` na wysokości `h` [m] nad promieniem R → out.temp [K], out.rho [kg/m³], out.cis [Pa], out.dzwiek [m/s]. */
export function powietrzeCiala(k, h, out) {
  const w = POWIETRZE_CIAL[k.id];
  if (!w) {
    powietrze(Math.max(0, h), out);
    out.rho *= gestoscPowietrza(k);
    out.cis = out.rho * GAZ * out.temp;
    out.dzwiek = Math.sqrt(1.4 * GAZ * out.temp);
    return out;
  }
  const g = PRZYGOTOWANE.get(w) ?? przygotuj(w), t = w.warstwy, z = h - (CIALA_LOTU[k.id]?.poziom ?? 0);
  let i = t.length - 1;
  while (i > 0 && z < t[i][0]) --i;
  const dz = z - t[i][0], temp = t[i][1] + g.spadek[i] * dz;
  const s = Math.max(0, Math.min(1, (z - w.kres + 20000) / 20000));
  out.cis = t[i][2] * (g.wykladnik[i] ? Math.pow(temp / t[i][1], g.wykladnik[i]) : Math.exp(g.skala[i] * dz)) * (1 - s*s*(3 - 2*s));
  out.temp = temp;
  out.rho = out.cis / (w.gaz * temp);
  out.dzwiek = Math.sqrt(w.kappa * w.gaz * temp);
  return out;
}

// Od gęstości ziemskiej w górę kadłub czuje coraz mniejszą część powietrza. Prawdziwe 65 kg/m³ przy gruncie Wenus
// hamowałyby okręt do 100 m/s i zejście trwałoby pięć minut, więc sterowanie odpowiada tam gęstości ok. 5 kg/m³.
// Powietrze Planety 21, Ziemi i Marsa leży poniżej progu, czyli bez zmian.
const PROG = 1.4, SPLASZCZENIE = 0.35;
/** Gęstość, od której liczą się nośność, opór i napór na kadłub [kg/m³]. */
export const gestoscOdczuwalna = rho => rho <= PROG ? rho : PROG * Math.pow(rho / PROG, SPLASZCZENIE);

/** Opór powietrza przy gruncie w ziemskich, dla wraku i odłamów: 0 w próżni, 1 na Planecie 21, Ziemi i Marsie. */
export function oporPrzyGruncie(k) {
  if (!POWIETRZE_CIAL[k.id]) return gestoscPowietrza(k);
  return gestoscOdczuwalna(powietrzeCiala(k, CIALA_LOTU[k.id]?.poziom ?? 0, {}).rho) / 1.225;
}

/**
 * Gaz za falą uderzeniową przed kadłubem o promieniu krzywizny `promien`. `s` ma już powietrze z `powietrzeCiala`.
 * Bez wpisu: pełny model azotu i tlenu (`fala`). Z wpisem: gaz doskonały z `kappaFali` i progiem `rozpad`, bez elektronów.
 */
export function falaCiala(k, s, v, promien) {
  const w = POWIETRZE_CIAL[k.id];
  if (!w) { fala(s, s.temp, s.rho, v, promien); return; }
  const m = s.rho > 0 ? v / s.dzwiek : 0, m2 = m * m, f = w.kappaFali ?? w.kappa;
  let eps = 1, temp = s.temp;
  if (m2 > 1) {
    // Od κ dźwięku tuż za falą słabą do κ drgań i rozpadu za falą mocną, bez skoku przy przekroczeniu bariery.
    const kap = w.kappa + (f - w.kappa) * Math.min(1, (m2 - 1) / 15);
    eps = ((kap - 1) * m2 + 2) / ((kap + 1) * m2);
    const przyrost = temp * ((2 * kap * m2 - kap + 1) / (kap + 1) * eps - 1), u = w.rozpad ? przyrost / w.rozpad : 0;
    temp += przyrost / Math.sqrt(1 + u * u);
  }
  s.tempFali = temp;
  s.predkoscZaFala = v * eps;
  s.sprezenie = 1 / eps;
  s.cisnienieFali = s.cis + s.rho * v * v * (1 - eps);
  s.odstepFali = 0.78 * promien * eps * Math.min(1, Math.max(0, (m2 - 1) / 8));
  s.azotAtomowy = s.tlenAtomowy = s.elektrony = s.jonizacja = s.atomy = 0;
}
