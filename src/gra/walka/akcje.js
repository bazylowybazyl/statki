// NOWA GRA — AKCJE WALKI (krok 3 planu: wieże, pociski, grupy broni). Lista czysta (bez three i DOM);
// kształt wpisu jak w `src/gra/akcje.js`: { id, nazwa, rodzaj: 'hold' | 'edge' | 'tap', klawisze: [KeyboardEvent.code] }.
// Grupy broni 1 / 2 / 3 i LPM przejmuje moduł z akcji powłoki (`bron.lekka` / `bron.ciezka` / `bron.rakieta`) — w trybie
// wież: 1 / 2 — działa / bateria główna AUTO ↔ RĘKA, 3 — salwa rakiet w cele, LPM — spust grup w RĘCE; w trybie broni
// testowej (F7) — jak dotąd lekka / ciężka / rakieta z kamery. Tryb namierzania (trzymany lewy Ctrl albo C — w przeglądarce
// bezpieczniej C: Ctrl + W zamyka kartę): LPM na okręcie wskazuje / zdejmuje cel.
export const AKCJE_WALKI = Object.freeze([
  { id: 'walka.hexlance', nazwa: 'Hexlance / Deimos — wybierz lub anuluj', rodzaj: 'edge', klawisze: ['Digit4', 'Numpad4'] },
  { id: 'walka.gungnir', nazwa: 'Superlaser Gungnir — wybierz lub anuluj', rodzaj: 'edge', klawisze: ['Digit8', 'Numpad8'] },
  { id: 'walka.dodaj', nazwa: 'Dodaj kukłę przed dziobem (deweloperskie)', rodzaj: 'edge', klawisze: ['F6'] },
  { id: 'walka.tryb', nazwa: 'Broń testowa (promień z kamery) ↔ wieże', rodzaj: 'edge', klawisze: ['F7'] },
  { id: 'walka.usun', nazwa: 'Usuń ostatnio dodany okręt (deweloperskie)', rodzaj: 'edge', klawisze: ['F10'] },
  { id: 'walka.namierzanie', nazwa: 'Tryb namierzania celów (trzymaj; LPM — wskaż / zdejmij cel)', rodzaj: 'hold', klawisze: ['ControlLeft', 'KeyC'] }
]);
