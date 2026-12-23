// Pole planety, do której leci gracz: plik wysokości, spływ, tablice dla karty. Na wątku strony trwałoby 2–3 s.
import { PLANETY_LOTU } from './planetyLotu.js';
import { buforyDoOddania, udostepnij } from './plikPlanety.js';
import { daneKarty } from '../../../dema/planeta-seamless/daneKarty.js';

self.onmessage = async ({ data: { nr, id, ladowanie, baza } }) => {
  self.BAZA_STRONY = baza;
  try {
    const pole = udostepnij(await PLANETY_LOTU[id].pole(ladowanie)), karta = pole.gaz ? {} : daneKarty(pole);
    // `poziomy` bez jezior to ta sama tablica co w polu
    self.postMessage({ nr, pole, karta }, buforyDoOddania(pole, karta));
  } catch (e) { self.postMessage({ nr, blad: String(e?.stack || e) }); }
};
