// CHARAKTER LOTU okrętów gracza (dane; czyta je rdzeń — `src/okrety-szkielet/lotZPedem.js` — i kamera za rufą).
//
// Prośba użytkownika 2026-12-29: „strasznie drętwy jest model lotu. czuję to we wszystkich statkach”. Tabela lotu (`shipFlightSpecs.js`) mówi, ILE
// okręt może: prędkość, ciąg, tempo obrotu — wspólnie dla gracza i AI. Tu stoi, JAK do tego dochodzi: jak szybko narasta ciąg i ster, jak mocno okręt kładzie się
// w zakręt, ile bocznego poślizgu zbiera silnikami. Audyt i pomiary: `docs/nowa-gra/AUDYT-model-lotu-2026-12-29.md`, miara: `scripts/lot-miara.mjs`.
//
// Kąty w stopniach, czasy w sekundach, prędkości w m/s.
//   ciagWl, ciagWyl  narastanie i gaśnięcie ciągu; dopWl — dopalacza; hamWl — hamulca; bokWl — dysz bocznych i pionowych
//   rozped, hamuj    ciąg i hamulec w udziale tabeli (fregata z tabeli ma pełną prędkość po 0,9 s, zanim cokolwiek poczuć)
//   ster             od puszczonego do pełnego wychylenia steru; sterGladko — zaokrąglenie początku i końca
//   wBiegu           tempo obrotu przy pełnej prędkości na ciągu (puszczony gaz oddaje pełne tempo: ciaśniejszy zwrot)
//   chwyt            [m/s²] jak mocno komputer lotu ściąga prędkość do dzioba na ciągu; tauChwyt — jak łagodnie kończy
//   przechyl, przechylBok, tauPrzechyl   przechył w pełnym zakręcie, przy Q / E i czas dojścia
//   kiw              dziób w dół przy hamowaniu (i o połowę mniej w górę przy ruszaniu)
//   dziob, beczka, drazek, sztywnosc     strzałki: tempo dzioba i beczki, czas wychylenia, jak mocno okręt trzyma ustawienie [1/s]
//   pion, pionA, pionTrzymaj, bok        R / F: prędkość, przyspieszenie, hamowanie; Q / E: prędkość
//   wychylenie       o tyle silniki główne pomagają skręcać; kamera — tauKam, rolKam: opóźnienie i przechył kamery za rufą
const FREGATA = Object.freeze({
  ciagWl: 0.16, ciagWyl: 0.3, dopWl: 0.3, hamWl: 0.12, bokWl: 0.12, rozped: 0.62, hamuj: 0.62,
  ster: 0.36, sterGladko: 0.07, wBiegu: 0.62, chwyt: 1350, tauChwyt: 0.3,
  przechyl: 40, przechylBok: 14, tauPrzechyl: 0.16, kiw: 3.5,
  dziob: 55, beczka: 150, drazek: 0.18, sztywnosc: 5,
  pion: 620, pionA: 640, pionTrzymaj: 760, bok: 520, wychylenie: 10, tauKam: 0.22, rolKam: 6
});
const NISZCZYCIEL = Object.freeze({
  ciagWl: 0.24, ciagWyl: 0.4, dopWl: 0.4, hamWl: 0.18, bokWl: 0.18, rozped: 0.8, hamuj: 0.75,
  ster: 0.55, sterGladko: 0.1, wBiegu: 0.66, chwyt: 620, tauChwyt: 0.45,
  przechyl: 28, przechylBok: 9, tauPrzechyl: 0.26, kiw: 2.4,
  dziob: 38, beczka: 110, drazek: 0.26, sztywnosc: 3.8,
  pion: 460, pionA: 340, pionTrzymaj: 420, bok: 330, wychylenie: 10, tauKam: 0.28, rolKam: 4.5
});
const PANCERNIK = Object.freeze({
  ciagWl: 0.45, ciagWyl: 0.6, dopWl: 0.65, hamWl: 0.3, bokWl: 0.3, rozped: 1, hamuj: 0.9,
  ster: 0.8, sterGladko: 0.16, wBiegu: 0.72, chwyt: 215, tauChwyt: 0.8,
  przechyl: 16, przechylBok: 5, tauPrzechyl: 0.45, kiw: 1.3,
  dziob: 26, beczka: 75, drazek: 0.4, sztywnosc: 2.6,
  pion: 330, pionA: 190, pionTrzymaj: 260, bok: 200, wychylenie: 10, tauKam: 0.38, rolKam: 3
});
const KAPITAL = Object.freeze({
  ciagWl: 0.7, ciagWyl: 0.9, dopWl: 0.9, hamWl: 0.45, bokWl: 0.45, rozped: 1, hamuj: 1,
  ster: 1.25, sterGladko: 0.22, wBiegu: 0.8, chwyt: 125, tauChwyt: 1.1,
  przechyl: 9, przechylBok: 2.5, tauPrzechyl: 0.8, kiw: 0,
  dziob: 20, beczka: 55, drazek: 0.6, sztywnosc: 2,
  pion: 280, pionA: 140, pionTrzymaj: 200, bok: 140, wychylenie: 10, tauKam: 0.52, rolKam: 2
});
const SUPERKAPITAL = Object.freeze({
  ciagWl: 1.1, ciagWyl: 1.2, dopWl: 1.3, hamWl: 0.7, bokWl: 0.7, rozped: 1.1, hamuj: 1,
  ster: 1.9, sterGladko: 0.3, wBiegu: 0.9, chwyt: 58, tauChwyt: 1.8,
  przechyl: 5, przechylBok: 1.2, tauPrzechyl: 1.3, kiw: 0,
  dziob: 9, beczka: 24, drazek: 0.9, sztywnosc: 1.5,
  pion: 260, pionA: 100, pionTrzymaj: 130, bok: 90, wychylenie: 20, tauKam: 0.85, rolKam: 1.2
});

/** Klucz — wiersz tabeli lotu (`SHIP_FLIGHT_SPECS`). */
export const CHARAKTER_LOTU = Object.freeze({
  terran_frigate: FREGATA, terran_destroyer: NISZCZYCIEL, terran_battleship: PANCERNIK, atlas: KAPITAL, augusta: SUPERKAPITAL, olimp: SUPERKAPITAL
});
const Z_KLASY = Object.freeze({ frigate: FREGATA, destroyer: NISZCZYCIEL, battleship: PANCERNIK, carrier: KAPITAL, supercapital: KAPITAL });

/** Charakter dla wiersza tabeli lotu (`naped.flightSpec`); nieznany wiersz bierze klasę. */
export function charakterLotu(spec) { return CHARAKTER_LOTU[spec?.id] || Z_KLASY[spec?.flightClass] || KAPITAL; }
