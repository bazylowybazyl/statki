// Lawa na suchym gruncie (`profil.regolit.lawa`): jęzory z progami na czole, kopuły i fałdy tesser. Czego nie ma pomiar,
// to dokładają te same oktawy szumu co fale regolitu. Odpowiednik na karcie: `dema/planeta-seamless/lawaTSL.js`,
// więc zmiana tutaj to zmiana tam.
//   wagi     [oktawa, waga] z ilu oktaw składa się pole jęzorów (muszą mieścić się w `regolit.fale`)
//   progi    wartości pola, na których kończy się kolejny jęzor     wysokosc   grubość jęzorów [m]
//   czolo    szerokość czoła w jednostkach pola
//   faldy    [oktawa, udział] ile grani zamiast fal mają na wyżynie (tessery to równoległe grzbiety, nie pagórki)
//   kopuly   [oktawa, równina, wyżyna, odmiana] udział komórek z kopułą albo małym wulkanem (jak `regolit.kratery`)
import { ZASIEG_KRATERU } from './kratery.js';

export const GRAN_FALDY = 0.06, SZCZYT_FALDY = 0.24;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Fala oktawy zamieniona w grzbiet w udziale `f`. */
export const faldaLawy = (n, f) => n + (2 * (SZCZYT_FALDY - Math.sqrt(n * n + GRAN_FALDY * GRAN_FALDY)) - n) * f;

/** Wysokość jęzorów [m] dla pola `n`, środek skali w zerze. */
export function jezoryLawy({ progi, wysokosc, czolo }, n) {
  let z = 0;
  for (let i = 0; i < progi.length; i++) z += wysokosc[i] * (smooth(progi[i] - czolo, progi[i] + czolo, n) - 0.5);
  return z;
}

// Dwa kształty w promieniach kopuły: łagodna tarcza z kraterem na szczycie i płaski „naleśnik” o stromym brzegu.
export const TARCZA = 0.2, KALDERA = 0.05, NALESNIK = 0.1;
export function profilKopuly(t, los) {
  const s = Math.max(0, 1 - t / ZASIEG_KRATERU), w = smooth(0.55, 0.62, los);
  return (TARCZA * s * s - KALDERA * (1 - smooth(0.05, 0.17, t))) * (1 - w) + NALESNIK * (1 - smooth(0.78, 1.12, t)) * w;
}
