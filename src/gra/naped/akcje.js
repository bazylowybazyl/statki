// NOWA GRA — AKCJE NAPĘDU (krok 2 planu: przelot, hipercruise, warp, TRAVEL TO). Lista czysta (bez three i DOM);
// kształt wpisu jak w `src/gra/akcje.js`: { id, nazwa, rodzaj: 'hold' | 'edge' | 'tap', klawisze: [KeyboardEvent.code] }.
// Klawisze jak w starej grze tam, gdzie nie kolidują z nową (decyzje użytkownika 2026-10-05: warp na CapsLock / 9 —
// przełącznik, Shift = zawsze dopalacz; hipercruise na O). Wybór celu podróży (nowe, minimalne do kroku 4 — kokpit i mapa):
// N / B — następny / poprzedni cel z listy ciał, Enter — TRAVEL TO do wybranego celu (w podróży: przerwij).
export const AKCJE_NAPEDU = Object.freeze([
  { id: 'naped.zasilanie', nazwa: 'Zasilanie okrętu wł. / wył.', rodzaj: 'edge', klawisze: ['Minus', 'NumpadSubtract'] },
  { id: 'naped.silniki', nazwa: 'Silniki główne wł. / wył.', rodzaj: 'edge', klawisze: ['Digit0', 'Numpad0'] },
  { id: 'naped.warp', nazwa: 'Warp: skok kursem / wyjście', rodzaj: 'edge', klawisze: ['CapsLock', 'Digit9', 'Numpad9'] },
  { id: 'naped.hiper', nazwa: 'Hipercruise wł. / wył.', rodzaj: 'edge', klawisze: ['KeyO'] },
  { id: 'naped.celNastepny', nazwa: 'Cel podróży: następny', rodzaj: 'edge', klawisze: ['KeyN'] },
  { id: 'naped.celPoprzedni', nazwa: 'Cel podróży: poprzedni', rodzaj: 'edge', klawisze: ['KeyB'] },
  { id: 'naped.lec', nazwa: 'TRAVEL TO do celu / przerwij', rodzaj: 'edge', klawisze: ['Enter', 'NumpadEnter'] },
  // obrót kadłuba (decyzja użytkownika 2026-12-21: „klawisz l + kokpit”): stabilizacja wł. / wył.; powrót do płaszczyzny
  // gry (prośba tego samego dnia) — Home, nad strzałkami (prawa ręka na dziobie i beczce)
  { id: 'naped.stabilizacja', nazwa: 'Stabilizacja obrotu wł. / wył.', rodzaj: 'edge', klawisze: ['KeyL'] },
  { id: 'naped.plaszczyzna', nazwa: 'Powrót do płaszczyzny gry / przerwij', rodzaj: 'edge', klawisze: ['Home'] }
]);

/** Ściąga klawiszy napędu (HUD modułu). Najdłuższy wiersz panelu celów — wyznacza jego szerokość; L i Home pokazuje kokpit. */
export const SCIAGA_NAPEDU = 'N/B cel · Enter TRAVEL TO · O hipercruise · CapsLock/9 warp · − zasilanie · 0 silniki';
