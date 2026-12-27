// Jeden zestaw kafli dla globu, terenu i mapy układu. Dwa pomiary MOLA dzielą kod odczytu z Wenus, Merkurym i Luną.
import { PROFIL_MARSA } from '../../game/planeta21/profilMarsa.js';
import { zestawRegolitu } from '../regolitLot/zestawRegolitu.js';
import { czytajCechyMarsa, R_MARSA } from './daneMarsa.js';
import { regulyMarsa } from './regulyMarsa.js';

export function zestawMarsa() {
  const zestaw = zestawRegolitu('mars', {
    R: R_MARSA, nazwa: 'Mars', reguly: regulyMarsa, profil: PROFIL_MARSA, indeksKafli: true,
    kostka: false, luki: 0, obiekty: 1, czytajCechy: czytajCechyMarsa
  });
  // Jednocześnie ciepłe LED i chłodne kopuły. Oba kolory muszą się zmieścić w dwóch kanałach kafla.
  zestaw.chlodneLampy = true;
  // Rzędy upraw co 430 m zajmują na tym poziomie 14 tekseli. Drobniejszy detal daje teren.
  zestaw.maxPoziom = 10;
  return zestaw;
}
