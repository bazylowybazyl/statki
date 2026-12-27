import { scenaPlanety } from '../planeta-seamless/planeta.js';

// Ta sama scena i siew co w locie nad Planetą 21. Mapa rysuje się wprost
// na ekranie, lot i postój korzystają z MSAA celu sceny Core3D.
export function planetaLadowania(p, kamera, efekty, buki, las, cel, przelot = true) {
  const planeta = scenaPlanety(p, null, false, efekty.chmury, buki, kamera, efekty.ladowisko,
    przelot, false, null, null, null, { nowaTrawa: true, gestyLas: buki && las, cel });
  planeta.trawaNowa.wlaczona.value = 1;
  if (planeta.lasNowy) planeta.lasNowy.wlaczona.value = 1;
  planeta.iloscKlebow(true);
  return planeta;
}

// Kolejność obliczeń i rozgrzewki jest wspólna dla dema i kontroli WGSL.
export function krokiPlanety({ promienie, chmuryLotu, trawaNowa, lasNowy }) {
  return [promienie, chmuryLotu, trawaNowa, lasNowy].filter(Boolean).map(q => q.krok);
}
