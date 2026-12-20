// Pęd przekroju kilwateru, wspólny dla swobodnego lotu i lądowania Cytadeli.
// dR/dt = J exp(-t/τ)/(π ρ R² f). Cienka powłoka początkowo niesie
// 1/4 masy kolumny. Po domieszaniu powietrza 1/f = 1 + 3 exp(-t/T).
// Całka zależy od wieku porcji powietrza, także po pominięciu wielu kroków.
export const WIATR_MS = [21, 3, 14];
export const ZANIK = 180;
const TLUMIENIE = 14, PORWANIE = 3.5;
const TAU = TLUMIENIE * PORWANIE / (TLUMIENIE + PORWANIE);

export function calkaImpulsu(wiek) {
  const t = Math.max(0, wiek);
  return -TLUMIENIE * Math.expm1(-t / TLUMIENIE) - 3 * TAU * Math.expm1(-t / TAU);
}

export function rozmycieSladu(wiek) {
  const u = Math.max(0, Math.min(1, (wiek - 35) / (ZANIK - 35)));
  return 1 - u * u * (3 - 2 * u);
}
