// ============================================================
// Wygląd gry: statki i bronie ZAWSZE 3D. Dawna opcja nowej gry „Statki 2D / 3D” (menu „Nowa gra”, 2026-09-30,
// localStorage `sc_ships3d`) usunięta 2026-12-02 (decyzja użytkownika: „przechodzimy tylko na 3D”) — klucz w pamięci
// przeglądarki jest ignorowany. Bronie są 3D od 2026-10-15 (B3D, docs/PLAN-render-worker.md § 7.1).
// Moduł zostaje dla czytelników (raporty harnessu, etykieta wariantu w komunikatach).
// ============================================================

export const VisualMode = {
  /** Zawsze prawda (2026-12-02). */
  ships3D: true,
  /** Zawsze prawda (B3D). */
  weapons3D: true,

  /** Bez skutku — wygląd nie ma już wyboru (zgodność dawnych wywołań). */
  load() { return this; },

  /** Bez skutku (zgodność dawnych skryptów narzędzi). */
  set() { return this; },

  /** Krótki opis wariantu (komunikat startu, raporty harnessu). */
  label() { return 'statki 3D, bronie 3D'; }
};
