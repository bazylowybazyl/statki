// Wiersz Ziemi do `PLANETY_LOTU` (`planetyLotu.js` — tam opis pól). „Zajechana” Ziemia w prawdziwej skali: wysokości
// ETOPO, gryz 0,16 R z lotem do środka, zabudowa Terra Novy i ruiny (reguła `ziemia-proba`). Zastępuje małą Ziemię z ringiem
// tylko po wybraniu w F2, zwykły start gry zostaje bez zmian.
import { rozpakuj } from './plikPlanety.js';

export const ZIEMIA_LOTU = {
  nazwa: 'Ziemia',
  tryby: { ziemia: 'orbita', ziemiaSol: 'sol' },
  opcje: [{ wartosc: 'ziemia', etykieta: 'Ziemia · start nad krawędzią gryzu' },
    { wartosc: 'ziemiaSol', etykieta: 'Ziemia · start 400 km nad gruntem' }],
  // Dawne Kongo, 80 km od południowo-wschodniego brzegu dziury (środek gryzu 10° N 15° E, promień otworu 9,2°). Dziób
  // i kamera startują wzdłuż osi Y sceny: po lewej ląd w niskim słońcu, po prawej otwór z elektrownią. Dalej na
  // wschód otwór jest na wprost, ale grunt leży już w nocy.
  start: [21.7, 3.3],
  globus: [145000, 245000],
  // Wielkość gryzu wybrał użytkownik 2026-12-22 („Średni”). Mały 0,10 i duży 0,22 są w demie.
  cialo: { mapy: 'earthLot', gryz: 0.16 },
  async pole() {
    const [{ poleZiemi }, dane] = await Promise.all([import('../../game/planeta21/ziemia.js'),
      rozpakuj('assets/planety/solar/earth/earth_lot.bin', 'Dane wysokości Ziemi')]);
    return poleZiemi(dane, { gryz: ZIEMIA_LOTU.cialo.gryz });
  },
  opis: async () => (await import('../../game/planeta21/ziemia.js')).opisZiemi(ZIEMIA_LOTU.cialo.gryz),
  async dodatek(...a) { return (await import('../../3d/ziemiaLot/ziemiaLot.js')).utworzZiemieLotu(...a); }
};
