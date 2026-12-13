// NOWA GRA — AKCJE WALKI (krok 3 planu: wieże, pociski, grupy broni). Lista czysta (bez three i DOM);
// kształt wpisu jak w `src/gra/akcje.js`: { id, nazwa, rodzaj: 'hold' | 'edge' | 'tap', klawisze: [KeyboardEvent.code] }.
// Grupy broni 1 / 2 / 3 i LPM przejmuje moduł z akcji powłoki (`bron.lekka` / `bron.ciezka` / `bron.rakieta`) — w trybie
// wież to działa / bateria główna / rakiety, w trybie broni testowej (F7) — jak dotąd lekka / ciężka / rakieta z kamery.
export const AKCJE_WALKI = Object.freeze([
  { id: 'walka.dodaj', nazwa: 'Dodaj kukłę przed dziobem (deweloperskie)', rodzaj: 'edge', klawisze: ['F6'] },
  { id: 'walka.tryb', nazwa: 'Broń testowa (promień z kamery) ↔ wieże', rodzaj: 'edge', klawisze: ['F7'] },
  { id: 'walka.usun', nazwa: 'Usuń ostatnio dodany okręt (deweloperskie)', rodzaj: 'edge', klawisze: ['F10'] }
]);
