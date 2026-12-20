// Przekroje kilwateru na stałych wysokościach n.p.m. Jednostki SI.
// Każdy przekrój dostaje impuls przy przejściu osłony. To uproszczony
// model pędu rozpychanego gazu, z domieszaniem otaczającego powietrza.
export const DZ = 50, POZIOMY = 257;
export const ZANIK = 180;
const TLUMIENIE = 14, PORWANIE = 3.5;
const gladko = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);

export function utworzSladChmur(dysze) {
  const czas = new Float64Array(POZIOMY), pokaz = new Float64Array(POZIOMY);
  const tor = new Float64Array(POZIOMY), predkosc = new Float64Array(POZIOMY);
  const oslona = new Float64Array(POZIOMY), ped = new Float64Array(POZIOMY);
  // Pozycja osi w płaszczyźnie lądowania, promień i siła czterech wirów klap.
  const pole = new Float32Array(POZIOMY * 4);
  const s = {};
  let wyloty = 0;
  for (const d of dysze.hamulce) wyloty += Math.PI * d.r * d.r * Math.max(0, -d.d[2]);
  // W dół uchodzi większość pędu strug. Na boki rozchodzą się
  // domieszane gazy z obrzeża wiązki, zależnie od przekroju dysz.
  const strugi = 0.22 * Math.min(1, Math.sqrt(wyloty / (Math.PI * dysze.oslona.r ** 2)) * 3);
  let dol, poczatek, koniec;

  function przygotuj(lot, grunt) {
    dol = Math.max(0, Math.ceil((grunt + 1) / DZ));
    pole.fill(0);
    // Odczyt trajektorii zamiast odkładania punktów co klatkę. Przy locie
    // po łuku każdy poziom przecinamy w innym miejscu i pod innym kątem.
    for (let i = dol; i < POZIOMY; i++) {
      let a = 0, b = lot.przyziemienie;
      for (let j = 0; j < 20; j++) {
        const t = (a + b) * 0.5;
        if (lot.stan(t, s).h + grunt > i * DZ) a = t;
        else b = t;
      }
      pokaz[i] = (a + b) * 0.5;
      lot.stan(pokaz[i], s);
      czas[i] = s.czasFizyki;
      tor[i] = -s.d;
      predkosc[i] = Math.max(1, -s.vh);
      oslona[i] = dysze.oslona.r + 54 * Math.sin(s.klapy * 56 * Math.PI / 180);
      // Siła / prędkość pionowa to impuls na metr wysokości. Rozdzielamy
      // składową radialną oporu i boczny udział strug hamujących.
      const sila = 0.84 * s.oporN + strugi * s.hamowanieN;
      ped[i] = sila / (Math.PI * s.rho * predkosc[i]);
    }
    poczatek = pokaz[POZIOMY - 1] - 1;
    koniec = lot.przyziemienie + ZANIK;
  }

  // dR/dt = J exp(-t/τ)/(π ρ R² f). Początkowo impuls niesie cienka
  // powłoka (1/4 masy kolumny), potem miesza się z resztą powietrza.
  // 1/f = 1 + 3 exp(-t/T). Całkujemy oba wykładniki wprost, także
  // przy pominięciu wielu kroków. Opór działa w czasie fizyki, dryf
  // i zarastanie w czasie pogody. Pauza i przewinięcie są odwracalne.
  function aktualizuj(t, czasFizyki, wiatrX, wiatrY) {
    if (!(t >= poczatek && t < koniec)) { pole.fill(0); return false; }
    let aktywny = false;
    for (let i = dol; i < POZIOMY; i++) {
      const j = i * 4, wiek = czasFizyki - czas[i], dt = Math.max(0, t - pokaz[i]);
      const r = oslona[i];
      const front = gladko(1 + wiek * predkosc[i] / r);
      const rozmycie = 1 - gladko((dt - 35) / (ZANIK - 35));
      const tau = TLUMIENIE * PORWANIE / (TLUMIENIE + PORWANIE);
      const impuls = -TLUMIENIE * Math.expm1(-Math.max(0, wiek) / TLUMIENIE)
        - 3 * tau * Math.expm1(-Math.max(0, wiek) / tau);
      const promien = Math.min(900, Math.cbrt(r ** 3 + 3 * ped[i] * impuls)) * front * rozmycie;
      pole[j] = tor[i] + wiatrX * dt;
      pole[j + 1] = wiatrY * dt;
      pole[j + 2] = promien;
      pole[j + 3] = (r - dysze.oslona.r) / 54 * Math.exp(-dt / 9);
      if (promien > 1) aktywny = true;
    }
    return aktywny;
  }
  return { przygotuj, aktualizuj, pole };
}
