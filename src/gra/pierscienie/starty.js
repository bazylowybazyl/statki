// Starty w przestrzeni przy planecie bez gruntu (przełącznik F2 „Lot planetarny”). Osobno od `PLANETY_LOTU`, bo tamta tabela
// obiecuje teren, dane wysokości i wymianę pamięci. Moduł czysty.
//
// cialo — id planety; promien — odległość od środka [promienie planety], nad — wysokość nad dyskiem po stronie Słońca [m],
// kat — wolna kamera na starcie, odchylenie od pionu [°], pole — ile metrów mieści się w pionie kadru przy okręcie.
export const STARTY_PRZESTRZENI = Object.freeze({
  saturnPierscienie: Object.freeze({
    cialo: 'saturn', promien: 1.9507, nad: 6500, kat: 80, pole: 3400,
    opcja: Object.freeze({ wartosc: 'saturnPierscienie', etykieta: 'Saturn · start nad pierścieniami' })
  })
});

/**
 * Miejsce startu w SCENIE: { x, y, z, yaw (dziób ku planecie), az (kamera ku planecie, °) }. P — pierścienie w świecie.
 * Na linii węzłów, po stronie dziennej: planeta jest w fazie. Promień to pusta szczelina Huygensa, 12 km za brzegiem
 * pierścienia B: pod okrętem jest pustka, a przed dziobem wyrasta krawędź roju.
 */
export function miejsceNadPierscieniami(P, s) {
  const strona = P.L[0] * P.e2[0] + P.L[1] * P.e2[1] >= 0 ? 1 : -1, r = s.promien * P.R * strona, h = s.nad * (P.mu0 >= 0 ? 1 : -1);
  const x = P.x + r * P.e2[0] + h * P.n[0], y = P.y + r * P.e2[1] + h * P.n[1], z = h * P.n[2];
  const dx = P.x - x, dy = P.y - y;
  return { x, y, z, yaw: Math.atan2(dy, dx), az: Math.atan2(-dx, dy) * 180 / Math.PI };
}
