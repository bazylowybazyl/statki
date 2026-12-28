// Mapa otoczenia miasta na planecie. Powstaje pod ekranem startowym lądowania, bo generator PMREM tworzy cztery pipeline'y
// synchronicznie: zrobiony przy wczytywaniu miasta w tle zatrzymałby klatkę mapy albo lotu.
import { utworzScene } from '../statki-3d/obraz/scena.js';

/** Światło miasta na planecie. Strona budowy (`budowa-miasta.js`) podaje scenie te same liczby. */
export const SWIATLO_MIASTA = Object.freeze({
  slonceBarwa: [1, 0.87, 0.71], slonceMoc: 3.18,
  wypelnienieBarwa: [0.66, 0.78, 1], wypelnienieMoc: 0.095,
  nieboZenit: [0.29, 0.395, 0.56], nieboSpod: [0.033, 0.038, 0.042]
});

/** Tekstura PMREM nieba z `nastawy` albo null, gdy karta jej nie zrobi. */
export function otoczenieMiasta(renderer, nastawy = SWIATLO_MIASTA) {
  const scena = utworzScene({ nastawy, mapaCienia: 256 });
  return scena.zbudujOtoczenie(renderer) ? scena.stan.otoczenie.texture : null;
}
