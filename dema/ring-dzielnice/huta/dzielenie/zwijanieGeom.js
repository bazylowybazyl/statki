// HUTA — element 4 (dzielenie), runda 9, etap „Zwijarka”: GEOMETRIA DROGI TAŚMY DO ZWIJAREK I KRĘGU (czyste liczby, bez three
// i DOM; tablice liczone raz przy imporcie).
//
// Projekt: `.tmp/huta/formowanie/PROJEKT-chwyt-zwijanie.md` § 4 (oś kręgu PIONOWA — z kamery gry widać spiralę zwojów).
// Program KRĘGI: taśma za nożem nie jest cięta; od x `ZWIJ.x0` SKRĘTARKA POLOWA prowadzi ją po stałej drodze (s — droga
// linii: s = x dla taśmy płaskiej, dalej długość łuku osi taśmy):
//   OPUSZCZENIE  oś taśmy w dół o 110 j. (x 3610…4100, S5; taśma na sztorc y −1270…−1070 — pod listwą wyrzutu)
//   SKRĘT        o 90° wokół osi taśmy (x 3610…4380, S5): krawędź +z idzie W DÓŁ, −z do góry (nigdy nad y −1060)
//   PRZESUW      w +z o 110 j. (x 3880…4380, S5) — taśma stoi na sztorc poza pasem odpadu i pod strefą arkuszy
//   ŁUK          w planie R 240 (środek x 4380, z 350) — gięcie łatwe (taśma na sztorc), ten sam zwrot co zwijanie
//   BIEG +z      wzdłuż x 4620 do zwijarek Z1 (styczna z 640) i Z2 (styczna z 960)
// RAMA PRZEKROJU w punkcie s (`frameAt`): środek osi, styczna t, oś SZEROKOŚCI w (od krawędzi −z do +z taśmy płaskiej;
// na sztorc — w dół), normalna LICA n (lico górne taśmy płaskiej; na sztorc — ku środkowi łuku, przy zwijarce — ku −x).
// KRĄG: spirala osi taśmy ρ(Θ) = rc0 + p·Θ / 2π (p — skok zwoju: 9 j. taśmy + 1 j. przerwy pola), długość osi od czoła
// λ(Θ) = rc0·Θ + p·Θ² / 4π, więc promień osi przy stycznej po nawinięciu L: rc(L) = √(rc0² + L·p / π).
import { HALA } from '../formowanie/geometria.js';
import { DZIEL, PASS_Y, S5, S5d, XB } from './geometria.js';

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;

/**
 * ZWIJ — liczby zwijarki [j.], [s], [t]:
 *   x0            początek skrętarki (taśma jeszcze płaska — szew obrazu pasma i wstęgi)
 *   drop / twist / shift   odcinki S5 opuszczenia, skrętu i przesuwu (x0…x1)
 *   arc           łuk w planie (środek cx, cz, promień R), run — x biegu +z, zEnd — koniec biegu (krawędź pokładu)
 *   coil          krąg: r0 — promień trzpienia, t — grubość taśmy, p — skok zwoju (taśma + przerwa pola), periods — okresów
 *                 noża na krąg (długość kręgu = periods · P), y0 / y1 — spód / wierzch taśmy na sztorc, mandrel — masa
 *                 trzpienia z płaszczem [t], bins — przedziały temperatury (zwoje)
 *   Z             zwijarki: styczna z, stojak odbioru (x środka kręgu), sanie (x0…x1), szyny wózka (x0…x1)
 *   T             czasy [s]: odskok ogona (Δv, t), hamowanie, podniesienie trzpienia, zjazd i powrót wózka, opuszczenie talerza,
 *                 kaptur pola, postój w odbiorze, sanie (wyjazd i powrót), dosuw trzpienia
 *   head          głowica: podniesienie trzpienia [j.], odsunięcie od biegu po ostatnim zwoju [j.]
 *   tension       naciąg taśmy [t·j./s²] (pole trzyma przerwę między zwojami — naciąg prostuje tylko wolny odcinek)
 */
export const ZWIJ = Object.freeze({
  x0: 3610,
  drop: Object.freeze({ x0: 3610, x1: 4100, dy: -110 }),
  twist: Object.freeze({ x0: 3610, x1: 4380 }),
  shift: Object.freeze({ x0: 3880, x1: 4380, dz: 110 }),
  arc: Object.freeze({ cx: 4380, cz: 350, R: 240 }),
  run: 4620,
  zEnd: HALA.deck.z1,
  coil: Object.freeze({ r0: 60, t: 9, p: 10, periods: 8, y0: -1270, y1: -1070, mandrel: 6, bins: 12 }),
  Z: Object.freeze([
    Object.freeze({ zT: 640, xStand: 3845, sled: Object.freeze([3700, 3990]), rail: Object.freeze([3700, 4600]) }),
    Object.freeze({ zT: 960, xStand: 4195, sled: Object.freeze([4050, 4340]), rail: Object.freeze([4050, 4600]) })
  ]),
  // (decyzje wykonawcy: odskok ogona +80 j./s w 0,5 s zamiast +100 w 0,3 — szczyt momentu napędu ok. 2,7 × zwijania, nie 6 ×;
  // odsunięcie trzpienia o 20 j. w 1,0 s — krąg 40 t przyspiesza ≤ 120 j./s²)
  T: Object.freeze({ kickDv: 80, kick: 0.5, brake: 2.0, lift: 1.5, cartBack: 0.5, plate: 0.5, hood: 0.8, pick: 3, sled: 5, sledBack: 4, slide: 1.0, retract: 1.0 }),
  head: Object.freeze({ lift: 220, retract: 20 }),
  // masa wózka kręgu z talerzem i sań odbioru [t]
  cartMass: 10, sledMass: 8,
  tension: 3500,
  // kanał skrętarki: ramy C co `frameDx` od x0 (emitery poza pasem i strefą arkuszy), na łuku i biegu co `frameDs`
  frameDx: 60, frameDs: 60
});

/** Długość kręgu w drodze taśmy [j.] (8 okresów noża — 40,1 t). */
export const COIL_LEN = ZWIJ.coil.periods * DZIEL.P;
/** Promień osi taśmy pierwszego zwoju (trzpień + półgrubość). */
export const RC0 = ZWIJ.coil.r0 + ZWIJ.coil.t / 2;
/** Środek taśmy na sztorc (y). */
export const Y_EDGE = (ZWIJ.coil.y0 + ZWIJ.coil.y1) / 2;

/** Promień osi taśmy przy stycznej po nawinięciu L [j.] (spirala Archimedesa, skok p). */
export function coilRadius(L) { return Math.sqrt(RC0 * RC0 + Math.max(0, L) * ZWIJ.coil.p / Math.PI); }
/** Kąt nawinięcia Θ [rad] po nawinięciu L (od czoła, na trzpieniu). */
export function coilAngle(L) { return (coilRadius(L) - RC0) * TAU / ZWIJ.coil.p; }
/** Długość osi taśmy od czoła do kąta Θ. */
export function coilLenAt(Th) { return RC0 * Th + ZWIJ.coil.p * Th * Th / (2 * TAU); }

// ---------------------------------------------------------------------------------------------------------------------
// DROGA: tablica co 1 j. drogi (s) od `S_TAB0` (nóż) do końca biegu — środek osi, kąt skrętu ψ, kierunek w planie χ.
const S_TAB0 = Math.floor(XB) - 4;
const sDrop = (x) => S5((x - ZWIJ.drop.x0) / (ZWIJ.drop.x1 - ZWIJ.drop.x0));
const sShift = (x) => S5((x - ZWIJ.shift.x0) / (ZWIJ.shift.x1 - ZWIJ.shift.x0));
const sTwist = (x) => S5((x - ZWIJ.twist.x0) / (ZWIJ.twist.x1 - ZWIJ.twist.x0));
const dDrop = (x) => S5d((x - ZWIJ.drop.x0) / (ZWIJ.drop.x1 - ZWIJ.drop.x0)) / (ZWIJ.drop.x1 - ZWIJ.drop.x0);
const dShift = (x) => S5d((x - ZWIJ.shift.x0) / (ZWIJ.shift.x1 - ZWIJ.shift.x0)) / (ZWIJ.shift.x1 - ZWIJ.shift.x0);
/** Oś skrętarki w funkcji x: [y, z, ψ, dy/dx, dz/dx]. */
function twisterAt(x, out) {
  out[0] = PASS_Y + ZWIJ.drop.dy * sDrop(x);
  out[1] = ZWIJ.shift.dz * sShift(x);
  out[2] = HALF_PI * sTwist(x);
  out[3] = ZWIJ.drop.dy * dDrop(x);
  out[4] = ZWIJ.shift.dz * dShift(x);
  return out;
}
// długość łuku skrętarki: całka √(1 + y'² + z'²) dx (krok 0,05 j.)
const TW = new Float64Array(5);
const X_TW = [];
const S_TW = [];
{
  let s = ZWIJ.x0;
  const dx = 0.05;
  X_TW.push(ZWIJ.x0); S_TW.push(s);
  for (let x = ZWIJ.x0; x < ZWIJ.twist.x1 - 1e-9; x += dx) {
    twisterAt(x + dx / 2, TW);
    s += dx * Math.sqrt(1 + TW[3] * TW[3] + TW[4] * TW[4]);
    X_TW.push(x + dx); S_TW.push(s);
  }
}
/** s końca skrętarki (początek łuku), końca łuku, stycznych zwijarek, końca biegu. */
export const S_ARC0 = S_TW[S_TW.length - 1];
export const S_ARC1 = S_ARC0 + ZWIJ.arc.R * HALF_PI;
export const S_TAN = Object.freeze(ZWIJ.Z.map((z) => S_ARC1 + (z.zT - (ZWIJ.arc.cz))));
export const S_END = S_ARC1 + (ZWIJ.zEnd - ZWIJ.arc.cz);
const S_TAB_N = Math.ceil(S_END + 4) - S_TAB0 + 1;
/** Tablica drogi: [x, y, z, ψ, χ] co 1 j. drogi od `S_TAB0`. */
const PATH_TAB = new Float64Array(S_TAB_N * 5);
{
  let j = 0;
  for (let k = 0; k < S_TAB_N; k++) {
    const s = S_TAB0 + k;
    const o = k * 5;
    if (s <= ZWIJ.x0) { PATH_TAB[o] = s; PATH_TAB[o + 1] = PASS_Y; PATH_TAB[o + 2] = 0; PATH_TAB[o + 3] = 0; PATH_TAB[o + 4] = 0; continue; }
    if (s <= S_ARC0) {
      while (j < S_TW.length - 2 && S_TW[j + 1] < s) j++;
      const f = (s - S_TW[j]) / Math.max(1e-12, S_TW[j + 1] - S_TW[j]);
      const x = X_TW[j] + (X_TW[j + 1] - X_TW[j]) * f;
      twisterAt(x, TW);
      PATH_TAB[o] = x; PATH_TAB[o + 1] = TW[0]; PATH_TAB[o + 2] = TW[1]; PATH_TAB[o + 3] = TW[2]; PATH_TAB[o + 4] = Math.atan(TW[4]);
      continue;
    }
    if (s <= S_ARC1) {
      const a = -HALF_PI + (s - S_ARC0) / ZWIJ.arc.R;
      PATH_TAB[o] = ZWIJ.arc.cx + ZWIJ.arc.R * Math.cos(a);
      PATH_TAB[o + 1] = Y_EDGE;
      PATH_TAB[o + 2] = ZWIJ.arc.cz + ZWIJ.arc.R * Math.sin(a);
      PATH_TAB[o + 3] = HALF_PI;
      PATH_TAB[o + 4] = a + HALF_PI;
      continue;
    }
    PATH_TAB[o] = ZWIJ.run;
    PATH_TAB[o + 1] = Y_EDGE;
    PATH_TAB[o + 2] = ZWIJ.arc.cz + (s - S_ARC1);
    PATH_TAB[o + 3] = HALF_PI;
    PATH_TAB[o + 4] = HALF_PI;
  }
}
export const PATH_S0 = S_TAB0;
export const PATH_N = S_TAB_N;
export { PATH_TAB };

/**
 * Rama przekroju taśmy w punkcie drogi s → `out` (Float64Array ≥ 13): [0–2] środek osi, [3–5] styczna t, [6–8] oś szerokości
 * w (od krawędzi −z ku +z taśmy płaskiej), [9–11] normalna lica n (górne lico taśmy płaskiej), [12] ψ. Interpolacja tablicy.
 */
export function frameAt(s, out) {
  let f = s - S_TAB0;
  f = f < 0 ? 0 : f > S_TAB_N - 1.0001 ? S_TAB_N - 1.0001 : f;
  const k = f | 0;
  const a = f - k;
  const o0 = k * 5;
  const o1 = o0 + 5;
  const x = PATH_TAB[o0] + (PATH_TAB[o1] - PATH_TAB[o0]) * a;
  const y = PATH_TAB[o0 + 1] + (PATH_TAB[o1 + 1] - PATH_TAB[o0 + 1]) * a;
  const z = PATH_TAB[o0 + 2] + (PATH_TAB[o1 + 2] - PATH_TAB[o0 + 2]) * a;
  const psi = PATH_TAB[o0 + 3] + (PATH_TAB[o1 + 3] - PATH_TAB[o0 + 3]) * a;
  const chi = PATH_TAB[o0 + 4] + (PATH_TAB[o1 + 4] - PATH_TAB[o0 + 4]) * a;
  // styczna z różnicy tablicy (droga ≈ długość łuku)
  let tx = PATH_TAB[o1] - PATH_TAB[o0];
  let ty = PATH_TAB[o1 + 1] - PATH_TAB[o0 + 1];
  let tz = PATH_TAB[o1 + 2] - PATH_TAB[o0 + 2];
  const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
  tx /= tl; ty /= tl; tz /= tl;
  // oś szerokości: w poziomie prostopadle do kierunku χ w planie (cos ψ), w pionie −sin ψ; potem prostopadła do t
  const c = Math.cos(psi);
  const sn = Math.sin(psi);
  let wx = -Math.sin(chi) * c;
  let wy = -sn;
  let wz = Math.cos(chi) * c;
  const d = wx * tx + wy * ty + wz * tz;
  wx -= d * tx; wy -= d * ty; wz -= d * tz;
  const wl = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1;
  wx /= wl; wy /= wl; wz /= wl;
  // n = w × t (lico górne płaskiej taśmy: w = +z, t = +x → n = +y)
  out[0] = x; out[1] = y; out[2] = z;
  out[3] = tx; out[4] = ty; out[5] = tz;
  out[6] = wx; out[7] = wy; out[8] = wz;
  out[9] = wy * tz - wz * ty; out[10] = wz * tx - wx * tz; out[11] = wx * ty - wy * tx;
  out[12] = psi;
  return out;
}

/** Szybkość skrętu dψ/ds [rad/j.] i krzywizna osi w planie [1/j.] w punkcie s (siła pola skrętarki). */
export function twistRate(s) {
  if (s <= ZWIJ.x0 || s >= S_ARC0) return 0;
  const k = Math.max(1, Math.min(S_TAB_N - 2, (s - S_TAB0) | 0));
  return (PATH_TAB[(k + 1) * 5 + 3] - PATH_TAB[(k - 1) * 5 + 3]) / 2;
}
export function bendRate(s) { return s > S_ARC0 && s < S_ARC1 ? 1 / ZWIJ.arc.R : 0; }

/**
 * Wydłużenie brzegu taśmy względem osi na odcinku skrętarki (całka po drodze): brzeg płynie po helisie wokół osi —
 * dl_b / ds = √(1 + (b·ψ')²) (b = 100 j. — półszerokość), plus różnica dróg krawędzi w łuku w planie (na sztorc — brzegi
 * na tej samej wysokości łuku: 0). Zwraca { srednie, szczyt } [ułamek].
 */
export function edgeElongation() {
  let L = 0; let Lb = 0; let peak = 0;
  for (let s = ZWIJ.x0; s < S_ARC0; s += 0.5) {
    const r = twistRate(s) * 100;
    const e = Math.sqrt(1 + r * r);
    L += 0.5; Lb += 0.5 * e;
    if (e - 1 > peak) peak = e - 1;
  }
  return { srednie: Lb / L - 1, szczyt: peak };
}

/** Ramy C skrętarki (x) i ramy prowadzące łuku i biegu (s) — kanały pola (`zwijanieObraz.js`, `bryly.js`). */
export const TWIST_FRAMES = Object.freeze(Array.from({ length: Math.floor((ZWIJ.twist.x1 - ZWIJ.x0) / ZWIJ.frameDx) }, (_, i) => ZWIJ.x0 + ZWIJ.frameDx * (i + 0.5)));
export const GUIDE_FRAMES = Object.freeze(Array.from({ length: Math.floor((S_TAN[1] + 60 - S_ARC0) / ZWIJ.frameDs) }, (_, i) => S_ARC0 + ZWIJ.frameDs * (i + 0.5)));

/** s drogi w x skrętarki (x ≤ x końca skrętu). */
export function sAtTwistX(x) {
  if (x <= ZWIJ.x0) return x;
  let lo = 0; let hi = X_TW.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (X_TW[m] <= x) lo = m; else hi = m; }
  const f = (x - X_TW[lo]) / Math.max(1e-12, X_TW[hi] - X_TW[lo]);
  return S_TW[lo] + (S_TW[hi] - S_TW[lo]) * f;
}

/** Środek trzpienia zwijarki k przy nawiniętym L (x; trzpień jedzie w −x z przyrostem promienia — styczna w biegu). */
export function mandrelX(k, L) { void k; return ZWIJ.run - coilRadius(L); }
/** Środek trzpienia w położeniu gotowości (pusty, styczny do biegu). */
export const MANDREL_READY_X = ZWIJ.run - RC0;
