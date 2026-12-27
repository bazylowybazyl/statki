// Wiersz Ziemi do `PLANETY_LOTU` (`planetyLotu.js` — tam opis pól). „Zajechana” Ziemia w prawdziwej skali: wysokości
// ETOPO, gryz 0,16 R z lotem do środka, zabudowa Terra Novy i ruiny (reguła `ziemia-proba`). Zastępuje małą Ziemię z ringiem
// tylko po wybraniu w F2, zwykły start gry zostaje bez zmian.
import { rozpakuj } from './plikPlanety.js';

export const ZIEMIA_LOTU = {
  nazwa: 'Ziemia',
  tryby: { ziemia: 'orbita', ziemiaMiasto: 'orbita', ziemiaOblot: 'orbita', ziemiaSol: 'sol' },
  opcje: [{ wartosc: 'ziemia', etykieta: 'Ziemia · start nad krawędzią gryzu' },
    { wartosc: 'ziemiaMiasto', etykieta: 'Ziemia · start nad metropolią (Żniwiarze)' },
    { wartosc: 'ziemiaOblot', etykieta: 'Ziemia · oblot POI (200 km)' },
    { wartosc: 'ziemiaSol', etykieta: 'Ziemia · start 400 km nad gruntem' }],
  // Dawne Kongo, 80 km od południowo-wschodniego brzegu dziury (środek gryzu 10° N 15° E, promień otworu 9,2°). Dziób
  // i kamera startują wzdłuż osi Y sceny: po lewej ląd w niskim słońcu, po prawej otwór z elektrownią. Dalej na
  // wschód otwór jest na wprost, ale grunt leży już w nocy.
  start: [21.7, 3.3],
  // Buenos Aires: Słońce 42° nad horyzontem. Kamera patrzy z ukosa, więc okręt zasłania grunt 1,5 km przed sobą: Żniwiarze stoją
  // w kadrze na prawo od niego.
  miejsca: {
    ziemiaMiasto: { start: [-58.417, -34.76], wys: 7000, zGory: { kat: 44, az: 0, pole: 4600 } },
    // Próba ręcznego hipercruise. Wielkie koło 1600 km przed kapsułą 17, dalej Buenos Aires.
    ziemiaOblot: { start: [-29.883413, 24.693169], wys: 200000, kurs: 106.588794 * Math.PI / 180 }
  },
  globus: [145000, 245000],
  cialo: { mapy: 'earthReguly', zrodlo: 'generator', zBliska: 'orbita', wyglad: 'nowe', gryz: 0.16 },
  async pole() {
    const [{ poleZiemi }, dane, drobny, gory] = await Promise.all([import('../../game/planeta21/ziemia.js'),
      rozpakuj('assets/planety/solar/earth/earth_lot.bin', 'Dane wysokości Ziemi'),
      rozpakuj('assets/planety/solar/earth/earth_rzezba.bin', 'Drobna rzeźba Ziemi'),
      rozpakuj('assets/planety/solar/earth/earth_gory.bin', 'Góry Ziemi')]);
    return poleZiemi(dane, { gryz: ZIEMIA_LOTU.cialo.gryz, drobny, gory });
  },
  opis: async () => (await import('../../game/planeta21/ziemia.js')).opisZiemi(ZIEMIA_LOTU.cialo.gryz, true, true),
  async dodatek(core, k, pole, globus, orientacja, transformacja, opcje) {
    const { gotowaMapa, utworzZiemieLotu, wczytajPowierzchnie, wczytajReguly } = await import('../../3d/ziemiaLot/ziemiaLot.js');
    await wczytajReguly(core, document.baseURI);
    const [powierzchnia] = await Promise.all([wczytajPowierzchnie(), gotowaMapa(globus.chmury)]);
    return utworzZiemieLotu(core, k, pole, globus, orientacja, transformacja, { ...opcje, powierzchnia, maski: null });
  }
};
