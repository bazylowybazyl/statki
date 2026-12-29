import { uniform } from 'three/tsl';
import { Ocean } from '../../src/3d/ocean/ocean.js';
import { grawitacja } from '../../src/game/planeta21/uklad.js';
import { scenaPlanety } from '../planeta-seamless/planeta.js';

/** Między jakimi wysokościami Słońca [sinus kąta: 0,5° i 5°] zapalają się smugi. `dzien` pisze strona: 0, gdy świeci już księżyc. */
export const SMUGI_NISKO = { od: 0.009, kres: 0.087, dzien: 1 };

// Morze FFT, bystrza i brzegi rzek jak w grze (`src/gra/planeta21/obraz.js`). Haki wchodzą do `ladowisko`
// przed budową sceny. Krok symulacji trafia do `krokiPlanety`, bo to demo samo woła kroki w klatce.
export function wodyLadowania(ladowisko) {
  let krok;
  const g = grawitacja({ id: 'planeta21' });
  const ocean = new Ocean({ addFxStep: k => { krok = k; } });
  Object.assign(ladowisko, { ocean: ocean.kod, rzeka: { wl: uniform(1), brzegi: uniform(1), g } });
  return { ocean, krok, klatka: (teren, wys, czas) => ocean.klatka(teren, wys, czas, g) };
}

// Ta sama scena, siew i niebo co w locie nad Planetą 21 w grze (`gra` = true). Mapa, lot, postój i miasto idą przez cel
// HDR Core3D i jeden post. `efekty.glebia` (`Core3D.glebiaPlanety`) włącza chmury liczone w połowie rozdzielczości jak w grze:
// bez niej ukośny widok z góry kosztuje przy 5120 × 1440 pięć razy więcej. `teren` — haki miasta
// (`budowa-miasta/terenMiasta.tsl.js`), `noc` — światło księżyca (`nocPlanety.js`): wchodzą od razu, a działają dopiero od „Buduj miasto”,
// więc przejście do budowy nie przebudowuje materiałów planety.
export function planetaLadowania(p, kamera, efekty, buki, las, cel, przelot = true, teren = null, noc = null) {
  const wody = wodyLadowania(efekty.ladowisko);
  teren?.haki(efekty.ladowisko);
  noc?.haki(efekty.ladowisko);
  const planeta = scenaPlanety(p, null, false, efekty.chmury, buki, kamera, efekty.ladowisko,
    przelot, true, efekty.glebia ?? null, null, null, { nowaTrawa: true, gestyLas: buki && las, cel, lasStaly: true, gwiazdyNoca: noc?.U.noc, smugiNisko: SMUGI_NISKO });
  noc?.wepnij(planeta);
  // Niebo zostaje na liście nieprzezroczystych (mieszanie alfą i tak działa): szkło, para i plazma rysują się po nim, a nie pod nim.
  planeta.scena.children[1].material.transparent = false;
  planeta.trawaNowa.wlaczona.value = 1;
  if (planeta.lasNowy) planeta.lasNowy.wlaczona.value = 1;
  planeta.iloscKlebow(true);
  // Fazy fal liczą się z tego samego położenia oka co reszta planety.
  function ustaw(lon, lat, wys, s, sun, czas, chmury, typ, czasChmur) {
    planeta.ustaw(lon, lat, wys, s, sun, czas, chmury, typ, czasChmur);
    wody.klatka(s, wys, czas);
  }
  return { ...planeta, ustaw, wody, rozsun: efekty.chmury.rozsun };
}

// Kolejność obliczeń i rozgrzewki jest wspólna dla dema i kontroli WGSL.
export function krokiPlanety({ wody, promienie, chmuryLotu, trawaNowa, lasNowy }) {
  return [wody.krok, ...[promienie, chmuryLotu, trawaNowa, lasNowy].filter(Boolean).map(q => q.krok)];
}
