// City builder — AGENCI, MIEJSCA PRACY MECHÓW na placach fabryk i magazynu. Same liczby, czysty JS.
//
// Fabryki Terra Novy i magazyn mają własny ogrodzony plac (część modelu), a na nim mech pracuje w pustym prostokącie: bierze ładunek z jednego końca i odstawia na drugim,
// więc z nikim się nie mija i nic nie pojawia się znikąd. Prostokąty wybrane na widoku z góry modelu: przed bramami hal, a u Przemysłowego przed otwartą halą huty. Omijają
// wszystko, co stoi na placu, i 14 m za otworem w płocie, którym wjeżdżają auta. Po zmianie modelu puść test: czyta bryły wprost z pliku i pokaże, który przestał pasować.
const z = Object.freeze;
const L = 'ladowacz', P = 'przemyslowy', m = (rodzaj, x0, y0, x1, y1, nad = 0.12) => z({ rodzaj, x0, y0, x1, y1, nad });

/** Model → miejsca w kolejności obsadzania: { rodzaj — `id` z `ROBOTY`, prostokąt w metrach od środka działki, x wzdłuż frontu, front (droga) od strony −y }. */
export const PLACE_MECHOW = z({
  // zakład
  'tn-fz-78x54-d-z1': z([m(L, -4.5, -20.5, 12.0, -12.1)]),
  'tn-fz-78x54-d-z2': z([m(L, -17.9, -17.3, 4.2, -9.8)]),
  'tn-fz-78x54-d-z3': z([m(L, 22.6, -26.0, 29.7, -8.4)]),
  'tn-fz-52x54-d-z1': z([m(L, 10.0, -26.0, 16.7, -8.7)]),
  // warsztaty
  'tn-fw-52x54-d-z1': z([m(L, -24.7, -13.0, 0.9, -4.7)]),
  'tn-fw-52x54-d-z2': z([m(L, -0.9, -13.0, 24.9, -4.7)]),
  // odlewnia
  'tn-fo-52x54-d-z1': z([m(P, 0.8, -13.3, 24.9, -4.9), m(L, -24.7, -18.6, -12.0, -11.9)]),
  'tn-fo-52x54-d-z2': z([m(P, -24.7, -12.8, -0.1, -4.4), m(L, 12.8, -18.9, 24.9, -12.2)]),
  // huta
  'tn-fh-104x104-n-z1': z([m(P, -39.9, -33.4, -26.3, -22.9, 0.14), m(L, 41.6, -28.1, 50.9, -6.8)]),
  'tn-fh-104x104-n-z2': z([m(P, 26.1, -32.9, 40.0, -22.5, 0.14), m(L, -8.4, -44.1, 10.5, -37.0, 0.14)]),
  'tn-fh-104x104-n-z3': z([m(P, -39.5, -31.4, -26.3, -22.8, 0.14), m(L, -28.8, -43.9, -10.0, -35.7)]),
  // kombinat
  'tn-fk-156x156-w-z1': z([m(P, -30.9, -65.6, -4.9, -54.8, 0.14), m(L, -7.9, -76.6, 13.7, -68.3)]),
  'tn-fk-156x156-w-z2': z([m(P, 6.4, -65.6, 30.0, -54.8, 0.14), m(L, -18.4, -76.6, 2.3, -68.4)]),
  'tn-fk-156x156-w-z3': z([m(P, -27.4, -48.6, -4.0, -37.8, 0.16), m(L, -30.4, -65.6, -4.0, -57.3, 0.14)]),
  // magazyn: poza suwnicą, trasami Dźwigowego (`AGENCI.plac.trasy`) i wjazdem ciężarówek na rogu od ulicy
  'tn-bo-magazyn': z([m(L, 31.4, -6.9, 49.6, 1.6, 0.1), m(L, -30.6, -49.2, -17.9, -40.9, 0.1)])
});
