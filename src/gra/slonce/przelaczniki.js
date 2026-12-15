// ============================================================
// NOWA GRA — PRZEŁĄCZNIKI SŁOŃCA (moduł czysty). Wpisy rejestru przełączników w grze (`src/gra/przelaczniki.js`, panel F2;
// decyzja użytkownika 2026-12-14: wariant do oceny = przełącznik w grze, nie parametr adresu): „Słońce”, „Blask Słońca”,
// „Barwa Słońca” — wszystkie na żywo. Rejestruje je moduł `src/gra/slonce/modul.js`; stan i domyślne (nowe, średni,
// cieplejsza) — `src/3d/slonce/slonceWybory.js`.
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
    id: 'slonceBarwa', nazwa: 'Barwa Słońca', krotko: 'Barwa',
    opis: 'Barwa tarczy, korony i blasku nowego Słońca: dzisiejsza (prawie biała), cieplejsza albo pomarańczowa. Światło na okrętach i planetach się nie zmienia.',
    opcje: [{ wartosc: 'dzisiejsza', etykieta: 'dzisiejsza' }, { wartosc: 'cieplejsza', etykieta: 'cieplejsza' }, { wartosc: 'pomaranczowa', etykieta: 'pomarańczowa' }],
    domyslna: SLONCE_DOMYSLNE.barwa, tryb: 'naZywo',
    przyZmianie: (v) => ustawSlonce({ barwa: v })
  }),
  Object.freeze({
    id: 'slonceSmugi', nazwa: 'Smugi Słońca', krotko: 'Smugi',
    opis: 'Smugi światła od nowego Słońca („god rays”): okręt, ring albo planeta w blasku Słońca rzuca cień w lekkiej mgiełce światła wokół niego — za kadłubem ciemne kliny, między nadbudówkami i masztami jasne pasy. Mgiełka jest stała, rusza się tylko cień. Subtelne — słabsza mgiełka, mocne — wyraźniejsza. Widać je w kamerze wolnej (Alt).',
    opcje: [{ wartosc: 'wylaczone', etykieta: 'wyłączone' }, { wartosc: 'subtelne', etykieta: 'subtelne' }, { wartosc: 'mocne', etykieta: 'mocne' }],
    domyslna: SLONCE_DOMYSLNE.smugi, tryb: 'naZywo',
    przyZmianie: (v) => ustawSlonce({ smugi: v })
  })
]);
