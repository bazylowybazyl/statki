// ============================================================
// NOWA GRA — PRZEŁĄCZNIKI SŁOŃCA (moduł czysty). Wpisy w formacie rejestru przełączników w grze (`src/gra/przelaczniki.js`,
// panel F2 — gałąź `nowa-gra-przelaczniki`; decyzja użytkownika 2026-12-14: wariant do oceny = przełącznik w grze, nie
// parametr adresu). Przy scalaniu: `for (const w of WPISY_PRZELACZNIKOW_SLONCA) ctx.przelaczniki.dodaj(w)` w starcie
// powłoki albo modułu (wartość z zapisu działa od razu — `przyZmianie` woła też start, gdy wartość ≠ domyślnej).
// Do tego czasu wybory żyją w `src/3d/slonce/slonceWybory.js` (domyślne: nowe, blask średni), a narzędzie zrzutów
// przełącza je przez `ustawSlonce`.
// ============================================================
import { SLONCE_DOMYSLNE, ustawSlonce } from '../../3d/slonce/slonceWybory.js';

export const WPISY_PRZELACZNIKOW_SLONCA = Object.freeze([
  Object.freeze({
    id: 'slonce', nazwa: 'Słońce', krotko: 'Słońce',
    opis: 'Dawne — kula z pierścieniem korony z gry 2D. Nowe — tarcza z granulacją i plamami, korona ze strugami, protuberancje i blask, który zalewa kadr, gdy patrzysz w Słońce.',
    opcje: [{ wartosc: 'dawne', etykieta: 'dawne' }, { wartosc: 'nowe', etykieta: 'nowe' }],
    domyslna: SLONCE_DOMYSLNE.wariant, tryb: 'naZywo',
    przyZmianie: (v) => ustawSlonce({ wariant: v })
  }),
  Object.freeze({
    id: 'slonceBlask', nazwa: 'Blask Słońca', krotko: 'Blask',
    opis: 'Siła blasku nowego Słońca (poświata, promienie, odbicia soczewki, welon z bliska). Gaśnie, gdy Słońce zasłoni planeta, ring albo kadłub.',
    opcje: [{ wartosc: 'slaby', etykieta: 'słaby' }, { wartosc: 'sredni', etykieta: 'średni' }, { wartosc: 'mocny', etykieta: 'mocny' }],
    domyslna: SLONCE_DOMYSLNE.blask, tryb: 'naZywo',
    przyZmianie: (v) => ustawSlonce({ blask: v })
  }),
  Object.freeze({
    id: 'slonceSmugi', nazwa: 'Smugi Słońca', krotko: 'Smugi',
    opis: 'Smugi światła od nowego Słońca („god rays”): okręt, ring albo planeta przed tarczą rzuca ciemne kliny w blasku, a przez szczeliny między nadbudówkami przechodzą jasne snopy.',
    opcje: [{ wartosc: 'wylaczone', etykieta: 'wyłączone' }, { wartosc: 'subtelne', etykieta: 'subtelne' }, { wartosc: 'mocne', etykieta: 'mocne' }],
    domyslna: SLONCE_DOMYSLNE.smugi, tryb: 'naZywo',
    przyZmianie: (v) => ustawSlonce({ smugi: v })
  })
]);
