// Wymiary w ramie P0. Wspólne dla kolizji, poszycia i wirów na końcówkach.
export const SKRZYDLO = Object.freeze({
  zawias: -374, wysuw: 365, nasada: 248, poziom: -9,
  koniec: 362, kat: 1.06, gruboscKlapy: 8
});

export function polozenieSkrzydla(k) {
  return SKRZYDLO.nasada - SKRZYDLO.wysuw*(1-k);
}

export const dlugoscKlapy = i => 166 - 29*i;
export const poczatekKlapy = i => 9 + 121*i;
