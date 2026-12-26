// Wiersz Ziemi do `PLANETY_LOTU` (`planetyLotu.js` — tam opis pól). „Zajechana” Ziemia w prawdziwej skali: wysokości
// ETOPO, gryz 0,16 R z lotem do środka, zabudowa Terra Novy i ruiny (reguła `ziemia-proba`). Zastępuje małą Ziemię z ringiem
// tylko po wybraniu w F2, zwykły start gry zostaje bez zmian.
import { rozpakuj } from './plikPlanety.js';

export const ZIEMIA_LOTU = {
  nazwa: 'Ziemia',
  tryby: { ziemia: 'orbita', ziemiaMiasto: 'orbita', ziemiaSol: 'sol' },
  opcje: [{ wartosc: 'ziemia', etykieta: 'Ziemia · start nad krawędzią gryzu' },
    { wartosc: 'ziemiaMiasto', etykieta: 'Ziemia · start nad metropolią (Żniwiarze)' },
    { wartosc: 'ziemiaSol', etykieta: 'Ziemia · start 400 km nad gruntem' }],
  // Dawne Kongo, 80 km od południowo-wschodniego brzegu dziury (środek gryzu 10° N 15° E, promień otworu 9,2°). Dziób
  // i kamera startują wzdłuż osi Y sceny: po lewej ląd w niskim słońcu, po prawej otwór z elektrownią. Dalej na
  // wschód otwór jest na wprost, ale grunt leży już w nocy.
  start: [21.7, 3.3],
  // Buenos Aires: Słońce 42° nad horyzontem. Kamera patrzy z ukosa, więc okręt zasłania grunt 1,5 km przed sobą: Żniwiarze stoją
  // w kadrze na prawo od niego.
  miejsca: { ziemiaMiasto: { start: [-58.417, -34.76], wys: 7000, zGory: { kat: 44, az: 0, pole: 4600 } } },
  globus: [145000, 245000],
  // Tymczasowy: czeka na ocenę użytkownika. Po niej dawne ruiny (`ruiny3D.js`) znikają albo wracają.
  wyglad: { id: 'ruinyZiemi', nazwa: 'Ruiny i zakłady na Ziemi', krotko: 'ruiny Ziemi', tryb: 'przeladuj', domyslna: 'nowe',
    opis: 'Miasta w skali lotu. Nowe: szkielety budynków, ulice i Żniwiarze, którzy rozbierają ruiny pas po pasie. Dawne: rozrzucone bloki i małe zakłady.',
    opcje: [{ wartosc: 'nowe', etykieta: 'Metropolie i Żniwiarze (nowe)' }, { wartosc: 'dawne', etykieta: 'Dawne ruiny' }] },
  // Tymczasowy: czeka na ocenę użytkownika. Po niej dawne barwy (`zajechanaBarwa` w `ksztaltTSL.js`) znikają.
  zBliska: { id: 'ziemiaZBliska', nazwa: 'Ziemia z bliska', krotko: 'Ziemia z bliska', tryb: 'przeladuj', domyslna: 'orbita',
    opis: 'Barwy gruntu przy zejściu. Jak z orbity: ta sama planeta z każdej wysokości, przybywa tylko szczegółów. Dawna: od 200 km w dół pomarańczowa pustynia.',
    opcje: [{ wartosc: 'orbita', etykieta: 'Jak z orbity (nowa)' }, { wartosc: 'dawna', etykieta: 'Dawna' }] },
  // Tymczasowy: czeka na ocenę użytkownika. Po niej mapy `earth_lot_*.jpg` i `gruntZOrbity.js` znikają.
  zrodlo: { id: 'ziemiaObraz', nazwa: 'Ziemia', krotko: 'Ziemia', tryb: 'przeladuj', domyslna: 'generator', mapy: { generator: 'earthReguly' },
    opis: 'Skąd bierze się wygląd Ziemi. Z generatora: barwa, morza, góry i miasta liczone z reguł na każdej odległości. Z mapą: dawny obraz naciągnięty na kulę.',
    opcje: [{ wartosc: 'generator', etykieta: 'Z generatora' }, { wartosc: 'mapa', etykieta: 'Z mapą (dawna)' }] },
  // Wielkość gryzu wybrał użytkownik 2026-12-22 („Średni”). Mały 0,10 i duży 0,22 są w demie.
  cialo: { mapy: 'earthLot', gryz: 0.16 },
  async pole(k) {
    const zRegul = k?.zrodlo === 'generator', [{ poleZiemi }, dane, drobny, gory] = await Promise.all([import('../../game/planeta21/ziemia.js'),
      rozpakuj('assets/planety/solar/earth/earth_lot.bin', 'Dane wysokości Ziemi'),
      zRegul ? rozpakuj('assets/planety/solar/earth/earth_rzezba.bin', 'Drobna rzeźba Ziemi') : null,
      zRegul ? rozpakuj('assets/planety/solar/earth/earth_gory.bin', 'Góry Ziemi') : null]);
    return poleZiemi(dane, { gryz: ZIEMIA_LOTU.cialo.gryz, drobny, gory });
  },
  opis: async k => (await import('../../game/planeta21/ziemia.js')).opisZiemi(ZIEMIA_LOTU.cialo.gryz, k?.zBliska !== 'dawna', k?.zrodlo === 'generator'),
  async dodatek(core, k, pole, globus, orientacja, transformacja, opcje) {
    const { gotowaMapa, utworzZiemieLotu, wczytajMaski, wczytajPowierzchnie, wczytajReguly } = await import('../../3d/ziemiaLot/ziemiaLot.js');
    if (k.zrodlo === 'generator') await wczytajReguly(core, document.baseURI);
    const [powierzchnia, maski] = await Promise.all([k.wyglad === 'dawne' ? null : wczytajPowierzchnie(), k.zBliska === 'dawna' || k.zrodlo === 'generator' ? null : wczytajMaski(), gotowaMapa(globus.chmury)]);
    return utworzZiemieLotu(core, k, pole, globus, orientacja, transformacja, { ...opcje, powierzchnia, maski });
  }
};
