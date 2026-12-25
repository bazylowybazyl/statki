// NOWA GRA — AKCJE INTERFEJSU (radar, skan, namierzanie, zamykanie ekranów). Lista czysta (bez three i DOM); kształt wpisu jak
// w `src/gra/akcje.js`: { id, nazwa, rodzaj: 'hold' | 'edge' | 'tap', klawisze: [KeyboardEvent.code] }.
// Klawisze jak w starej grze: X — skan, T — cel, Tab — następny cel. Esc zamyka to, co leży na wierzchu (panel bitew testowych,
// wezwania, mapę, uzbrojenie) — jedna akcja, bo klawisz ma jedną; obsługuje ją pierwszy moduł, który ma coś otwartego.
export const AKCJE_INTERFEJSU = Object.freeze([
  { id: 'interfejs.skan', nazwa: 'Skan', rodzaj: 'edge', klawisze: ['KeyX'] },
  { id: 'interfejs.namierz', nazwa: 'Namierz cel pod kursorem albo najbliższego wroga; ponownie — zwolnij', rodzaj: 'edge', klawisze: ['KeyT'] },
  { id: 'interfejs.nastepny', nazwa: 'Następny cel', rodzaj: 'edge', klawisze: ['Tab'] },
  { id: 'interfejs.zamknij', nazwa: 'Zamknij otwarty ekran', rodzaj: 'edge', klawisze: ['Escape'] }
]);
