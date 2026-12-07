// Grunt miasta — PRZEKROJE dróg, wysokości warstw, rodzaje powierzchni i nocna hierarchia świateł.
// Czysty JS (bez three, DOM i Math.random). Wymiary wynikają z klas planu (`KLASY_DROG`: ulica 26 m, aleja 60 m,
// arteria 70 m, autostrada 90 m pasa, dojazd 14 m) — przekrój dzieli tę szerokość na pas środkowy, jezdnię i chodnik.
//
// Przekrój jest symetryczny względem osi drogi; wszystkie wymiary to odległości od osi [m]:
//   m   — połowa pasa środkowego (zieleń, podwójna linia albo bariera),
//   mi  — odstęp pierwszego pasa ruchu od pasa środkowego, n × w — pasy ruchu w jedną stronę, mo — pobocze,
//   we  = m + mi + n·w + mo — krawędź jezdni (krawężnik albo bariera), wz = we + chodnik — krawędź pasa drogi.

/** Wysokości warstw [m] (z w górę). Grunt 0, płyty bloków i chodniki na wysokości krawężnika. */
export const WYS = Object.freeze({
  teren: 0,
  jezdnia: 0.02,
  farba: 0.04,
  swiatlo: 0.05,
  chodnik: 0.15,
  plyta: 0.15,
  pole: 0.17,
  nabrzeze: 0.15,
  woda: -2.2,
  dno: -4.5,
  estakada: 12,          // jezdnia estakady autostrady
  plytaEstakady: 1.8,    // grubość płyty pomostu
  bariera: 1.1,          // wysokość barier betonowych
  kolej: 24,             // wierzch belki toru (plan: `KOLEJ_H`)
  belkaKolei: 2.4,       // wysokość belki toru
  most: 1.6              // grubość płyty mostu nad kanałem
});

/** Prześwit pod estakadą nad drogą w poziomie gruntu [m] — test i szyk filarów. */
export const PRZESWIT_MIN = 5.0;

/** Przekroje wg klasy drogi (dla klasy z planu; `lacznica` — łącznica węzła, jednokierunkowa). */
export const PRZEKROJE = Object.freeze({
  ulica: Object.freeze({ m: 0, mi: 0.25, n: 2, w: 3.5, mo: 0.25, chodnik: 5.5, brzeg: 'kraweznik', srodek: 'podwojna', R: 9, latarnie: 30 }),
  dojazd: Object.freeze({ m: 0, mi: 0.25, n: 1, w: 3.25, mo: 0, chodnik: 3.5, brzeg: 'kraweznik', srodek: 'przerywana', R: 6, latarnie: 26 }),
  aleja: Object.freeze({ m: 5, mi: 0.5, n: 3, w: 3.5, mo: 0.5, chodnik: 13.5, brzeg: 'kraweznik', srodek: 'zielen', R: 14, latarnie: 32 }),
  arteria: Object.freeze({ m: 4, mi: 0.5, n: 4, w: 3.5, mo: 0.5, chodnik: 16, brzeg: 'kraweznik', srodek: 'zielen', R: 16, latarnie: 36 }),
  autostrada: Object.freeze({ m: 1.5, mi: 0.75, n: 4, w: 3.75, mo: 3, chodnik: 0, brzeg: 'bariera', srodek: 'bariera', R: 0, latarnie: 48 })
});
/** Łącznica węzła: jeden pas 4 m, pobocza, bariery. */
export const LACZNICA = Object.freeze({ pas: 4.0, pobocze: 1.5, polowa: 3.5, bariera: 0.5 });

/** Krawędź jezdni i pasa drogi od osi [m]. */
export const krawedzJezdni = (p) => p.m + p.mi + p.n * p.w + p.mo;
export const krawedzPasa = (p) => krawedzJezdni(p) + (p.brzeg === 'bariera' ? 0.5 : p.chodnik);
/** Oś pasa ruchu k (0 — przy pasie środkowym) od osi drogi [m]. */
export const osPasa = (p, k) => p.m + p.mi + p.w * (k + 0.5);

/**
 * Rodzaje powierzchni (atrybut `pow.x` wierzchołka) — materiał gruntu wybiera wygląd po kodzie. Kolejność stała
 * (kod = indeks); dopisuj na końcu.
 */
export const RODZAJE = Object.freeze([
  'teren', 'plyta', 'jezdnia', 'chodnik', 'kraweznik', 'farba', 'kreska', 'zebra', 'beton', 'bariera',
  'woda', 'nabrzeze', 'plac', 'zielen', 'swiatlo', 'tor', 'peron', 'pole', 'dzialka', 'sciana', 'dach', 'pole_rdzen',
  'bruk', 'park',
  // wypełnienia między budynkami (`wypelnienia.js`): trawnik dziedzińca, płyty chodnika / ścieżki, plac zabaw, plac
  'trawnik', 'sciezka', 'plac_zabaw', 'plac_kamien', 'boisko', 'rabata'
]);
export const R = Object.freeze(Object.fromEntries(RODZAJE.map((n, k) => [n, k])));

/**
 * Nocna hierarchia świateł (barwa liniowa × moc): arterie jasne, osiedla ciepłe, przemysł pomarańczowy, autostrada
 * chłodna. Barwa idzie do plam latarń na jezdni i chodniku (`noc.rgb` wierzchołka, odstęp latarń w `noc.w`).
 */
export const SWIATLA = Object.freeze({
  autostrada: Object.freeze([0.62, 0.78, 1.0, 2.2]),
  arteria: Object.freeze([1.0, 0.9, 0.74, 1.35]),
  aleja: Object.freeze([1.0, 0.78, 0.52, 0.95]),
  ulica: Object.freeze([1.0, 0.66, 0.38, 0.6]),
  dojazd: Object.freeze([1.0, 0.66, 0.38, 0.45]),
  centrum: Object.freeze([1.0, 0.82, 0.6, 1.15]),
  przemysl: Object.freeze([1.0, 0.5, 0.16, 0.85]),
  obrzeza: Object.freeze([1.0, 0.64, 0.36, 0.42])
});
/** Linie świetlne w jezdni (emiter, HDR > 1 — bloom): barwa × moc. */
export const LINIE_SWIETLNE = Object.freeze({
  autostrada: Object.freeze([0.55, 0.85, 1.0, 3.2]),
  arteria: Object.freeze([0.85, 0.92, 1.0, 2.4]),
  aleja: Object.freeze([1.0, 0.8, 0.55, 1.5]),
  kolej: Object.freeze([0.45, 0.8, 1.0, 2.2]),
  peron: Object.freeze([1.0, 0.82, 0.6, 2.6]),
  plac: Object.freeze([1.0, 0.78, 0.5, 2.0])
});

/** Barwa świateł drogi wg klasy i strefy (`strefa` — nazwa ze `STREFY` planu). */
export function swiatloDrogi(klasa, strefa) {
  if (klasa === 'autostrada') return SWIATLA.autostrada;
  if (klasa === 'arteria') return SWIATLA.arteria;
  if (strefa === 'przemysl' || strefa === 'port' || strefa === 'energetyka') return SWIATLA.przemysl;
  if (strefa === 'centrum') return SWIATLA.centrum;
  if (klasa === 'aleja') return SWIATLA.aleja;
  if (strefa === 'obrzeza' || strefa === 'kosmodrom' || strefa === 'poza') return SWIATLA.obrzeza;
  return klasa === 'dojazd' ? SWIATLA.dojazd : SWIATLA.ulica;
}
