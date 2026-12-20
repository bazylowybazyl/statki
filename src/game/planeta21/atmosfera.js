// Punkt na osi osłony. Lokalna fala normalna w mieszaninie N₂/O₂, SI.
// Równowaga dysocjacji, skończony czas jonizacji. Założenia i źródła
// współczynników w docs/BRIEF-planeta-seamless.md, „Gaz za falą Iglicy”.
export const GAZ = 287, PROMIEN_OSLONY = 104.5;
const KB = 1.380649e-23;
export const KN = 5.30e6 / 6.02214076e23, AKTYWACJA = 31900, BETA = 4e-13;
const N = 0.79, O = 0.21;

// h w J/kg. Po rozpadzie cząsteczki dwa atomy niosą 2 × (5/2)RT oraz
// energię wiązania. W nierozbitej części dochodzi energia drgań.
export function entalpia(T, aN, aO) {
  return GAZ * (N * ((1 - aN) * (3.5 * T + 3390 / Math.expm1(3390 / T)) + aN * (5 * T + 113200))
    + O * ((1 - aO) * (3.5 * T + 2270 / Math.expm1(2270 / T)) + aO * (5 * T + 59000)));
}

// α²/(1−α) = k. Postać stabilna także przy niemal pełnej dysocjacji.
const rozpad = k => 2 / (1 + Math.sqrt(1 + 4 / k));

export function fala(s, T, rho, u, promien = PROMIEN_OSLONY) {
  const u2 = u * u, rt = GAZ * T;
  const m2 = rho > 0 ? u2 / (1.4 * rt) : 0;
  let eps = 1, temp = T, aN = 0, aO = 0;
  if (m2 > 1) {
    // ε = ρ₁/ρ₂ = u₂/u₁. Zimne powietrze daje górne ograniczenie T₂.
    eps = (5 + m2) / (6 * m2);
    temp = eps * (rt + u2 * (1 - eps)) / GAZ;
    if (m2 > 4) {
      const h0 = entalpia(T, 0, 0) + u2 / 2;
      let dol = T, gora = temp, fd = -u2 / 2, fg = 0, strona = 0;
      for (let i = 0; i < 32; ++i) {
        const kN = 130000 / (rho * 0.767) * Math.exp(-113200 / temp);
        const kO = 150000 / (rho * 0.233) * Math.exp(-59000 / temp);
        // Równanie pędu z p₂ = ρ₂ R T₂ (1 + udział rozpadu).
        // Newton względem ε, start od mniejszego pierwiastka dla gazu zimnego.
        const b = rt + u2, c = GAZ * temp;
        eps = 2 * c / (b + Math.sqrt(Math.max(0, b * b - 4 * u2 * c)));
        for (let j = 0; j < 4; ++j) {
          aN = rozpad(eps * kN);
          aO = rozpad(eps * kO);
          const f = eps * (b - u2 * eps) - c * (1 + N * aN + O * aO);
          const da = N * aN * (1 - aN) / (2 - aN) + O * aO * (1 - aO) / (2 - aO);
          const df = b - 2 * u2 * eps - c * da / eps;
          if (df <= 0 || Math.abs(f) < c * 1e-11) break;
          eps = Math.min(0.5, eps - f / df);
        }
        // Metoda Illinois dla bilansu entalpii. Po powtórzeniu strony
        // zmniejszamy wagę drugiego końca, zachowując przedział z pierwiastkiem.
        const bilans = entalpia(temp, aN, aO) + u2 * eps * eps / 2 - h0;
        if (Math.abs(bilans) < h0 * 1e-8 || i === 31) break;
        if (bilans > 0) {
          gora = temp;
          fg = bilans;
          if (strona > 0) fd *= 0.5;
          strona = 1;
        } else {
          dol = temp;
          fd = bilans;
          if (strona < 0) fg *= 0.5;
          strona = -1;
        }
        temp = i < 10 && fg > 0 ? dol - fd * (gora - dol) / (fg - fd) : (dol + gora) / 2;
      }
    }
  }
  s.tempFali = temp;
  s.predkoscZaFala = u * eps;
  s.sprezenie = 1 / eps;
  s.cisnienieFali = rho * (rt + u2 * (1 - eps));
  s.azotAtomowy = aN;
  s.tlenAtomowy = aO;
  // Przybliżenie dla tępej osłony. Wygaszenie poza zakresem silnej fali.
  s.odstepFali = 0.78 * promien * eps * Math.min(1, Math.max(0, (m2 - 1) / 8));
  s.elektrony = s.jonizacja = s.atomy = 0;
  if (aN > 0 && aO > 0) {
    // N + O → NO⁺ + e⁻. Równanie dn/dt = P − βn² z n(0)=0
    // zintegrowane przez czas przejścia od czoła fali do osłony.
    const n = rho * GAZ / (eps * KB);
    const azot = 2 * n * N * aN, tlen = 2 * n * O * aO;
    s.atomy = Math.sqrt(azot * tlen);
    const P = KN * Math.exp(-AKTYWACJA / temp) * azot * tlen;
    const beta = BETA * Math.sqrt(300 / temp);
    const rownowaga = Math.sqrt(P / beta);
    const czas = s.odstepFali / s.predkoscZaFala;
    s.elektrony = Math.min(azot, tlen, rownowaga * Math.tanh(beta * rownowaga * czas));
    s.jonizacja = s.elektrony / (n * (1 + N * aN + O * aO));
  }
}

const G = 9.80665;
// Warstwy o liniowym przebiegu temperatury. Ciśnienie na granicy jest warunkiem
// początkowym następnej warstwy. Nad mezopauzą przybliżenie izotermiczne.
const H = [0, 11000, 20000, 32000, 47000, 51000, 71000, 85000];
const A = [-0.0065, 0, 0.001, 0.0028, 0, -0.0028, -0.002, 0];
const T = [288.15], P = [101325];
function cisnienie(i, dh, temp) {
  return P[i] * (A[i] === 0
    ? Math.exp(-G * dh / (GAZ * T[i]))
    : Math.pow(temp / T[i], -G / (GAZ * A[i])));
}
for (let i = 0; i + 1 < H.length; i++) {
  const dh = H[i + 1] - H[i];
  T.push(T[i] + A[i] * dh);
  P.push(cisnienie(i, dh, T[i + 1]));
}

function warstwa(z) {
  let i = H.length - 1;
  while (i > 0 && z < H[i]) --i;
  return i;
}

// Atmosfera Planety 21 od poziomu morza do umownego końca egzosfery gry.
// Próbka w SI. Gęstość gaśnie na ostatnich 20 km, bez skoku na granicy.
export function powietrze(z, out) {
  const i = warstwa(z), dh = z - H[i], temp = T[i] + dh * A[i];
  const w = Math.max(0, Math.min(1, (z - 115000) / 20000));
  out.temp = temp;
  out.rho = cisnienie(i, dh, temp) / (GAZ * temp) * (1 - w*w*(3 - 2*w));
  return out;
}
