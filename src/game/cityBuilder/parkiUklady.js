// City builder — PROJEKTY PARKÓW (same dane, czysty JS). Rysuje je i zaludnia `parkiBudowy.js`.
//
// Układ działki: metry, środek działki w (0, 0), front (wjazd od drogi) po stronie −y, x w prawo. Każdy park ma wejście pośrodku
// każdego boku, więc projekt można obracać i odbijać: tak park ustawia się do stoku (staw w dole, wzgórze u góry) i tak dwa parki
// obok siebie nie są kopią.
//
// Pola projektu:
//   sciezki  [{ p: [[x, y]…], szer, petla?, linia?, lampy? }]  gładka krzywa przez punkty; `linia` — cienkie światło przy krawędziach
//   place    [{ x, y, r, rodzaj: 'plac_kamien' | 'plac_zabaw' | 'sciezka', propy? }]
//   boiska   [{ x, y, L, W, kat }]
//   czesci   [{ m, x, y, kat, taras }]   model `tn-bo-park-<m>`; `taras` — grunt pod nim jest równy, `przy` — na poziomie innej części.
//            Ścieżka albo plac ma dochodzić do każdej części, boiska i placu zabaw (pilnuje test „do wszystkiego jest dojście”)
//   kwiaty   [{ x, y, r0, r1, a0, a1, motyw }] wycinki pierścienia i koła (r0 = 0) kwiatów
//   pasy     [{ a: [x, y], b: [x, y], szer, motyw }]  prosta rabata od a do b
//   zywoploty [{ p, petla? }]            rząd donic z żywopłotem
//   szpalery [{ p, co, gatunek }]        drzewa w równym rzędzie
//   gaje     [{ x, y, rx, ry, gatunki, gesto }]  zagajniki; poza główną pętlą drzewa rosną same
//   drzewa   [[x, y, gatunek, wariant?]] pojedyncze, wybrane miejsca
//   propy    [{ r, w, x, y, kat }]       rzeczy z zestawu propów
//   wzgorze  { x, y, h }                 część stojąca w tym miejscu dostaje taras o `h` m wyżej (tylko na planecie)
//   dziko, tlum                         jak gęsto rosną drzewa poza alejkami (z `dziko` pas 15 m przy granicy zostaje gęsty) i ile jest ludzi (zwykle 1)
//   nisko, wysoko [x, y]                 co ma trafić w dół i w górę stoku
//   gatunki  gatunki drzew od najczęstszego; `strzyzony` — wewnątrz głównej pętli rosną tylko drzewa z projektu; `osiowy` — układ na długiej osi, tylko na łagodny stok
const T = Math.PI * 2;

/** Punkty łuku: środek, promień (albo półosie), kąty [rad]. */
const luk = (x, y, r, a0, a1, n = 9, ry = r) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * i / (n - 1); return [x + r * Math.cos(a), y + ry * Math.sin(a)]; });
const kolo = (x, y, r, n = 14, a0 = 0) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(a0 + T * i / n), y + r * Math.sin(a0 + T * i / n)]);
/** Donice, ławki albo lampy na okręgu, przodem do środka (`na` = 0) albo na zewnątrz (π). */
const wokol = (r, x, y, ro, ile, a0 = 0, na = Math.PI, w = 0) => Array.from({ length: ile }, (_, i) => { const a = a0 + T * i / ile; return { r, w, x: x + ro * Math.cos(a), y: y + ro * Math.sin(a), kat: a + na }; });

/** To samo dla modeli: drzewka w donicach stoją jako części, nie propy. */
const czesciWokol = (...a) => wokol(...a).map(({ r, x, y, kat }) => ({ m: r, x, y, kat }));

// ------------------------------------------------------------------------------------------------ średni park, 78 × 78 m

/** STAW: woda pośrodku, mostek nad przewężeniem, altana, kawiarnia nad brzegiem, plac zabaw i ogród pod pergolą. */
const staw = {
  nazwa: 'Staw', gatunki: ['buk', 'dab', 'brzoza'], nisko: [-5, 3], wysoko: [20, 22],
  sciezki: [
    { p: [[0, -28], [16, -27], [29, -17], [32, 0], [28.5, 17], [16, 29], [-3, 31], [-20, 28.5], [-31, 16], [-32.5, -1], [-29, -16], [-16, -27]], szer: 3.2, petla: true, linia: true, lampy: 13 },
    { p: [[0, -39], [0, -28]], szer: 5 }, { p: [[39, 0], [32, 0]], szer: 3.2 }, { p: [[0, 39], [-1, 31]], szer: 3.2 }, { p: [[-39, 0], [-32.4, 0]], szer: 3.2 },
    { p: [[-10, -28], [-6.8, -17], [-5, -6.6]], szer: 2.6, lampy: 11 }, { p: [[-5, 11.3], [-3.6, 21], [-1.6, 31]], szer: 2.6, lampy: 10 },
    { p: [[0, -23], [8, -16], [15.5, -10.5]], szer: 2.2 }, { p: [[-31.5, 12], [-27, 15], [-24, 17]], szer: 2.2 }, { p: [[-30.5, -12], [-26, -12.5], [-23.5, -12.8]], szer: 2.2 }, { p: [[19, 27], [17.5, 23.5], [17, 21]], szer: 2.4 }
  ],
  place: [
    { x: 0, y: -28, r: 6.4, rodzaj: 'plac_kamien' }, { x: 21.5, y: -6.5, r: 8.2, rodzaj: 'plac_zabaw' }, { x: 16.5, y: 16.5, r: 6.6, rodzaj: 'plac_kamien' },
    { x: -22, y: 18.5, r: 5, rodzaj: 'plac_kamien' }, { x: -20.5, y: -13.2, r: 4.6, rodzaj: 'plac_kamien' }
  ],
  czesci: [
    { m: 'staw', x: -5, y: 3, kat: 0, taras: true }, { m: 'mostek', x: -5, y: 2.35, kat: Math.PI / 2 },
    { m: 'altana', x: -22, y: 18.5, kat: -0.7, taras: true }, { m: 'kawiarnia', x: 18.8, y: 18.8, kat: -Math.PI / 4 - Math.PI / 2 + Math.PI, taras: true }, { m: 'zabawa', x: 21.5, y: -6.5, kat: 0.5, taras: true }, { m: 'pergola', x: -20.5, y: -13.2, kat: Math.PI * 0.95, taras: true }
  ],
  kwiaty: [
    { x: 0, y: -28, r0: 7.2, r1: 9.4, a0: 0.35, a1: 1.25, motyw: 0 }, { x: 0, y: -28, r0: 7.2, r1: 9.4, a0: Math.PI - 1.25, a1: Math.PI - 0.35, motyw: 0 },
    { x: -20.5, y: -13.2, r0: 0, r1: 1.7, a0: 0, a1: T, motyw: 3 }, { x: -20.5, y: -13.2, r0: 8.4, r1: 10, a0: 1.9, a1: 3.5, motyw: 1 }, { x: -22, y: 18.5, r0: 6, r1: 7.6, a0: -0.2, a1: 1.5, motyw: 2 },
    { x: 25, y: 9, r0: 0, r1: 1.7, a0: 0, a1: T, motyw: 0 }, { x: 27.8, y: 6.2, r0: 0, r1: 1.2, a0: 0, a1: T, motyw: 1 }, { x: -15, y: 24, r0: 0, r1: 1.5, a0: 0, a1: T, motyw: 1 }, { x: 5, y: 24.5, r0: 0, r1: 1.8, a0: 0, a1: T, motyw: 3 }, { x: 8, y: 27, r0: 0, r1: 1.1, a0: 0, a1: T, motyw: 2 },
    { x: -24.5, y: -3.5, r0: 0, r1: 1.4, a0: 0, a1: T, motyw: 0 }, { x: 10, y: -23, r0: 0, r1: 1.4, a0: 0, a1: T, motyw: 1 }
  ],
  zywoploty: [],
  szpalery: [], gaje: [{ x: 8, y: -21, rx: 4, ry: 3, gatunki: ['brzoza'], gesto: 0.8 }, { x: -16, y: 10.5, rx: 3, ry: 3, gatunki: ['brzoza'], gesto: 0.5 }],
  drzewa: [[12.5, 5, 'brzoza', 2], [-19.5, 7, 'brzoza', 1], [8, 13.6, 'krzew', 3], [-13, -8.6, 'krzew', 2], [13.2, -2.2, 'krzew', 1], [3, -11.5, 'brzoza', 3], [-26.5, 5.5, 'buk', 4], [25.5, 11, 'dab', 2]],
  propy: [{ r: 'rzezba', x: -20.5, y: -13.2, kat: 0 }, { r: 'kiosk', x: 7.5, y: -32.5, kat: 2.3 }, ...wokol('lawka', 0, -28, 5.3, 6, 0.52), { r: 'tablica', x: 3.6, y: -34, kat: -1.6 }, { r: 'hustawka', x: 27.6, y: -3.6, kat: 3.5 }, { r: 'bujak', x: 16.6, y: -1.2, kat: 0.6 }, { r: 'bujak', x: 18.6, y: 0, kat: 1.2 }, { r: 'piaskownica', x: 26, y: -12, kat: 0.4 }],
  laki: [{ x: 2, y: -16, r: 6 }, { x: 24, y: 5, r: 4 }]
};

/** OGRÓD: oś z wodą, oranżeria na końcu, cztery kwatery kwiatów w żywopłotach, pierścień pergoli wokół fontanny. */
const ogrod = {
  nazwa: 'Ogród', strzyzony: true, osiowy: true, gatunki: ['topola', 'buk', 'brzoza'], nisko: [0, -24], wysoko: [0, 28],
  sciezki: [
    { p: [[-24, -31], [24, -31], [31, -24], [31, 24], [24, 31], [-24, 31], [-31, 24], [-31, -24]], szer: 3, petla: true, linia: true, lampy: 13, ostro: 7 },
    { p: [[0, -39], [0, -31]], szer: 6 }, { p: [[39, 0], [8, 0]], szer: 3.2, lampy: 12 }, { p: [[-39, 0], [-8, 0]], szer: 3.2, lampy: 12 }, { p: [[0, 39], [0, 31]], szer: 3.2 },
    { p: [[-5.4, -31], [-5.4, -7]], szer: 2.6, lampy: 10 }, { p: [[5.4, -31], [5.4, -7]], szer: 2.6, lampy: 10 }, { p: [[0, 8], [0, 17]], szer: 5 },
    { p: [[-18.2, -31], [-18.2, 31]], szer: 1.8 }, { p: [[18.2, -31], [18.2, 31]], szer: 1.8 }
  ],
  place: [{ x: 0, y: 0, r: 9.6, rodzaj: 'plac_kamien' }, { x: 0, y: -31, r: 5, rodzaj: 'plac_kamien' }],
  czesci: [
    { m: 'kanal', x: 0, y: -18.5, kat: 0, taras: true }, { m: 'pergola', x: 0, y: 0, kat: 0, taras: true }, { m: 'pergola', x: 0, y: 0, kat: Math.PI },
    { m: 'oranzeria', x: 0, y: 23.4, kat: 0, taras: true }, { m: 'drzewko-1', x: -3.6, y: -34.6, kat: 0 }, { m: 'drzewko-1', x: 3.6, y: -34.6, kat: 1 }
  ],
  kwiaty: [
    ...[[-24.6, -15], [24.6, -15], [-24.6, 15], [24.6, 15], [-12, -15], [12, -15]].flatMap(([x, y], i) => [{ x, y, r0: 0, r1: 1.5, a0: 0, a1: T, motyw: i % 4 }, { x, y, r0: 2.6, r1: 4, a0: 0.25, a1: T / 4 - 0.25, motyw: (i + 1) % 4 }, { x, y, r0: 2.6, r1: 4, a0: T / 4 + 0.25, a1: T / 2 - 0.25, motyw: (i + 1) % 4 }, { x, y, r0: 2.6, r1: 4, a0: T / 2 + 0.25, a1: 3 * T / 4 - 0.25, motyw: (i + 1) % 4 }, { x, y, r0: 2.6, r1: 4, a0: 3 * T / 4 + 0.25, a1: T - 0.25, motyw: (i + 1) % 4 }])
  ],
  zywoploty: [...[[-24.6, -15], [24.6, -15], [-24.6, 15], [24.6, 15]].flatMap(([x, y]) => [{ p: [[x - 4.9, y - 8], [x - 4.9, y + 8]] }, { p: [[x + 4.9, y - 8], [x + 4.9, y + 8]] }])],
  szpalery: [{ p: [[-8.6, -27], [-8.6, -10]], co: 5.6, gatunek: 'topola' }, { p: [[8.6, -27], [8.6, -10]], co: 5.6, gatunek: 'topola' }, { p: [[-14, 4], [-14, 28]], co: 7, gatunek: 'brzoza' }, { p: [[14, 4], [14, 28]], co: 7, gatunek: 'brzoza' }],
  gaje: [], drzewa: [],
  propy: [{ r: 'fontanna', x: 0, y: 0, kat: 0 }, ...wokol('lawka', 0, 0, 8.2, 8, T / 16), { r: 'rzezba', x: -24.6, y: 26.5, kat: 0 }, { r: 'rzezba', x: 24.6, y: 26.5, kat: 1 }],
  laki: [{ x: -11.5, y: -5, r: 2 }]
};

/** POLANA: łąka do leżenia, boisko, duży plac zabaw, górka z altaną i kawiarnia przy wejściu. */
const polana = {
  nazwa: 'Polana', gatunki: ['dab', 'sosna', 'buk'], nisko: [-14, -12], wysoko: [19, 19],
  sciezki: [
    { p: [[2, -27], [18, -29], [30, -21], [32, -4], [31, 14], [23, 28], [7, 31.5], [-12, 30], [-27, 26], [-32, 12], [-32, -8], [-27, -23], [-13, -28]], szer: 3.4, petla: true, linia: true, lampy: 13 },
    { p: [[0, -39], [0, -28]], szer: 5 }, { p: [[39, 0], [32, -1]], szer: 3.2 }, { p: [[0, 39], [0, 31.6]], szer: 3.2 }, { p: [[-39, 0], [-32.6, 0]], szer: 3.2 },
    { p: [[-32, 1], [-20, 2.5], [-6, 0], [6, -4], [14, -10]], szer: 2.4, lampy: 12 }, { p: [[6, -4], [5, 8], [8, 16], [13, 20], [18, 19]], szer: 2.2, lampy: 12 }, { p: [[31, 14], [25, 16], [19, 19]], szer: 2.2 }
  ],
  place: [{ x: 0, y: -28, r: 6, rodzaj: 'plac_kamien' }, { x: 19, y: -12.5, r: 9.6, rodzaj: 'plac_zabaw' }, { x: 19, y: 19, r: 5, rodzaj: 'plac_kamien' }],
  boiska: [{ x: -14, y: 14.5, L: 26, W: 14, kat: 0.06 }],
  czesci: [
    { m: 'kawiarnia', x: -13.5, y: -21, kat: 0.25, taras: true }, { m: 'altana', x: 19, y: 19, kat: 0.3, taras: true }, { m: 'zabawa', x: 19, y: -12.5, kat: 2.2, taras: true }
  ],
  kwiaty: [
    { x: 0, y: -28, r0: 6.9, r1: 8.6, a0: 0.4, a1: 1.3, motyw: 2 }, { x: 0, y: -28, r0: 6.9, r1: 8.6, a0: Math.PI - 1.3, a1: Math.PI - 0.4, motyw: 2 }, { x: 19, y: 19, r0: 6.2, r1: 7.8, a0: 3.3, a1: 4.6, motyw: 1 },
    { x: 9.5, y: 1.5, r0: 0, r1: 1.6, a0: 0, a1: T, motyw: 3 }, { x: 12, y: 4, r0: 0, r1: 1.1, a0: 0, a1: T, motyw: 0 }, { x: -25, y: -14, r0: 0, r1: 1.7, a0: 0, a1: T, motyw: 1 }, { x: -22.5, y: -16.6, r0: 0, r1: 1.1, a0: 0, a1: T, motyw: 2 }, { x: 27, y: 4, r0: 0, r1: 1.6, a0: 0, a1: T, motyw: 0 }
  ],
  zywoploty: [],
  szpalery: [], gaje: [{ x: 23, y: 4, rx: 5, ry: 4, gatunki: ['sosna', 'dab'], gesto: 0.6 }, { x: -2, y: 24, rx: 4, ry: 3, gatunki: ['sosna'], gesto: 0.7 }],
  drzewa: [[-22, -6.5, 'dab', 1], [-4, -12, 'buk', 3], [13, 9, 'buk', 4]],
  propy: [...wokol('lawka', 0, -28, 5, 6, 0.52), { r: 'tablica', x: 3.6, y: -34, kat: -1.6 }, { r: 'hustawka', x: 26.4, y: -14.5, kat: 2.8 }, { r: 'hustawka', x: 20, y: -20.4, kat: 1.4 }, { r: 'bujak', x: 12.4, y: -8.4, kat: 0.5 }, { r: 'bujak', x: 13.8, y: -6.4, kat: 0.9 }, { r: 'piaskownica', x: 12.8, y: -16.8, kat: 0.4 }, { r: 'automat', x: -5.6, y: -24.4, kat: -0.6 }],
  laki: [{ x: -12, y: -10, r: 8 }],
  wzgorze: { x: 19, y: 19, h: 2 }
};

// ------------------------------------------------------------------------------------------------ mały park (skwer), 26 × 26 m

const skwerFontanna = {
  nazwa: 'Fontanna', gatunki: ['buk', 'brzoza'], nisko: [0, 0], wysoko: [0, 0],
  sciezki: [{ p: [[0, -13], [0, 13]], szer: 3, lampy: 0 }, { p: [[-13, 0], [13, 0]], szer: 3 }],
  place: [{ x: 0, y: 0, r: 7.2, rodzaj: 'plac_kamien' }],
  czesci: [], kwiaty: [0, 1, 2, 3].map((i) => ({ x: 0, y: 0, r0: 7.9, r1: 9.6, a0: i * T / 4 + 0.32, a1: (i + 1) * T / 4 - 0.32, motyw: i % 2 ? 0 : 2 })),
  zywoploty: [{ p: [[3, -12.2], [12.2, -12.2]] }, { p: [[-3, -12.2], [-12.2, -12.2]] }], szpalery: [], gaje: [],
  drzewa: [[9.6, 9.6, 'buk', 4], [-9.6, 9.6, 'buk', 4], [9.8, -8.6, 'brzoza', 1], [-9.8, -8.6, 'brzoza', 1]],
  propy: [{ r: 'fontanna', x: 0, y: 0, kat: 0 }, ...wokol('lawka', 0, 0, 6.2, 8, T / 16), ...wokol('latarnia_halo', 0, 0, 6.6, 4, T / 8)], laki: []
};
const skwerZabawa = {
  nazwa: 'Zabawa', gatunki: ['dab', 'brzoza'], nisko: [0, 0], wysoko: [0, 0],
  sciezki: [{ p: [[0, -13], [0, -6]], szer: 3 }, { p: [[-13, 2], [-7, 2]], szer: 2.2 }, { p: [[13, 2], [7, 2]], szer: 2.2 }, { p: [[0, 13], [0, 8]], szer: 2.2 }],
  place: [{ x: 0, y: 1, r: 8.4, rodzaj: 'plac_zabaw' }],
  czesci: [{ m: 'zabawa', x: 0, y: 1.4, kat: 0.4, taras: true }], kwiaty: [{ x: 9, y: -8.6, r0: 0, r1: 1.6, a0: 0, a1: T, motyw: 2 }, { x: -9, y: -8.6, r0: 0, r1: 1.6, a0: 0, a1: T, motyw: 3 }],
  zywoploty: [{ p: [[3, -12.2], [12.2, -12.2]] }, { p: [[-3, -12.2], [-12.2, -12.2]] }], szpalery: [], gaje: [],
  drzewa: [[10, 10, 'dab', 2], [-10, 10, 'buk', 4], [10.4, -5.4, 'krzew', 3], [-10.4, -5.4, 'krzew', 3]],
  propy: [{ r: 'hustawka', x: -5.8, y: -2.8, kat: 0.7 }, { r: 'bujak', x: 5.6, y: -2.6, kat: 2 }, { r: 'bujak', x: 6.4, y: -0.6, kat: 2.4 }, { r: 'lawka', x: 6.8, y: 7.4, kat: -2.3 }, { r: 'lawka', x: -6.8, y: 7.4, kat: -0.85 }, { r: 'latarnia_halo', x: 8.4, y: 5.4, kat: 3.4 }, { r: 'latarnia_halo', x: -8.4, y: -2.6, kat: 0.2 }, { r: 'kosz', x: 3.2, y: -7.6, kat: 1.5 }], laki: []
};
const skwerAltana = {
  nazwa: 'Altana', gatunki: ['brzoza', 'buk'], nisko: [0, 0], wysoko: [0, 0],
  sciezki: [{ p: [[0, -13], [2.4, -7], [0, 0]], szer: 2.4, linia: true }, { p: [[-13, 0], [-7, 1.8], [0, 0]], szer: 2.2 }, { p: [[0, 13], [-1.8, 7], [0, 0]], szer: 2.2 }, { p: [[13, 0], [7, -1.8], [0, 0]], szer: 2.2 }],
  place: [{ x: 0, y: 0, r: 6, rodzaj: 'plac_kamien' }],
  czesci: [{ m: 'altana', x: 0, y: 0, kat: 0.5, taras: true }],
  kwiaty: [0, 1, 2, 3].map((i) => ({ x: 0, y: 0, r0: 6.7, r1: 8.2, a0: i * T / 4 + 0.42, a1: (i + 1) * T / 4 - 0.28, motyw: i })),
  zywoploty: [{ p: [[3.4, -12.2], [12.2, -12.2]] }, { p: [[-3, -12.2], [-12.2, -12.2]] }], szpalery: [], gaje: [],
  drzewa: [[9.8, 9.8, 'brzoza', 3], [-9.8, 9.6, 'buk', 4], [-9.6, -8.4, 'brzoza', 2], [10, -8.6, 'krzew', 1], [11, 4.6, 'krzew', 3]],
  propy: [{ r: 'stol', x: 0, y: 0, kat: 0.3 }, { r: 'latarnia_halo', x: 4.4, y: -9.4, kat: 2.4 }, { r: 'latarnia_halo', x: -4.6, y: 9.4, kat: -0.6 }, { r: 'kosz', x: -1.6, y: -8.6, kat: 0 }], laki: []
};

// ------------------------------------------------------------------------------------------------ duży park, 156 × 156 m

/** WZGÓRZE: duży staw z wyspą, kopiec z wieżą widokową, amfiteatr, palmiarnia, plac zabaw i boiska. */
const wzgorze = {
  nazwa: 'Wzgórze', gatunki: ['buk', 'dab', 'brzoza', 'sosna'], nisko: [-22, -6], wysoko: [37, 34],
  sciezki: [
    { p: [[0, -61], [32, -61], [57, -46], [67, -20], [68, 10], [66, 38], [50, 61], [22, 67], [-10, 66], [-42, 63], [-62, 42], [-68, 12], [-67, -18], [-56, -45], [-30, -60]], szer: 4, petla: true, linia: true, lampy: 15 },
    { p: [[0, -78], [0, -61]], szer: 7 }, { p: [[78, 0], [68, 0]], szer: 4 }, { p: [[0, 78], [0, 66]], szer: 4 }, { p: [[-78, 0], [-68, 0]], szer: 4 },
    { p: [[0, -52], [10, -36], [15, -18], [13, 2], [5, 22], [-2, 40], [0, 66]], szer: 3.2, linia: true, lampy: 13 },
    { p: [[13, 2], [30, -2], [50, -3], [68, 0]], szer: 3, lampy: 13 }, { p: [[-68, 0], [-64, -3.5], [-59.6, -5.4]], szer: 3 }, { p: [[-33, -60], [-33.6, -51], [-38, -43]], szer: 3 }, { p: [[-55, -38], [-61.4, -34]], szer: 2.6 }, { p: [[-28.8, 31.4], [-17, 30], [-7, 32.4], [1.6, 31]], szer: 3, lampy: 13 }, { p: [[-65, 33], [-55, 30.6], [-43.2, 31.4]], szer: 3, lampy: 11 }, { p: [[27, -61], [27, -54]], szer: 2.8 },
    { p: [[66, 38], [62, 47], [50, 56], [34, 58], [20, 50], [14, 36], [18, 21], [32, 13], [46, 15], [55, 26], [55, 40], [45, 50], [33, 48], [27, 37], [31, 28], [37, 28]], szer: 2.4, lampy: 12 }
  ],
  place: [{ x: 0, y: -61, r: 10.5, rodzaj: 'plac_kamien' }, { x: -45, y: -36, r: 11, rodzaj: 'plac_zabaw' }, { x: 45, y: -13, r: 8.6, rodzaj: 'plac_kamien' }, { x: 37, y: 34, r: 6, rodzaj: 'plac_kamien' }, { x: 16, y: -6, r: 7, rodzaj: 'plac_kamien' }, { x: 27.4, y: -5.8, r: 4.4, rodzaj: 'plac_kamien' }, { x: -36, y: 38, r: 8, rodzaj: 'plac_kamien' }],
  boiska: [{ x: 27, y: -49.5, L: 20, W: 11, kat: 0 }],
  czesci: [
    { m: 'staw-duzy', x: -24, y: -6, kat: 0, taras: true }, { m: 'mostek', x: -51.2, y: -5.4, kat: 0, taras: true, przy: 'staw-duzy' }, { m: 'altana', x: -36, y: -5, kat: 0.4 },
    { m: 'palmiarnia', x: 45, y: -30, kat: Math.PI, taras: true }, { m: 'amfiteatr', x: -36, y: 40, kat: 0, taras: true }, { m: 'belweder', x: 37, y: 34, kat: 0, taras: true }, { m: 'kawiarnia', x: 20, y: -6, kat: Math.PI / 2, taras: true, przy: 'staw-duzy' }, { m: 'zabawa', x: -45, y: -36, kat: 0.7, taras: true }
  ],
  kwiaty: [
    { x: 0, y: -61, r0: 11.4, r1: 14, a0: 0.25, a1: 1.1, motyw: 0 }, { x: 0, y: -61, r0: 11.4, r1: 14, a0: Math.PI - 1.1, a1: Math.PI - 0.25, motyw: 0 }, { x: 45, y: -13, r0: 9.4, r1: 11.2, a0: -0.25, a1: 0.5, motyw: 2 }, { x: 45, y: -13, r0: 9.4, r1: 11.2, a0: Math.PI - 0.5, a1: Math.PI + 0.25, motyw: 2 },
    ...[[6, -44, 0], [9, -41, 1], [18, -26, 3], [20, -23, 2], [8, 30, 1], [5, 33, 0], [-58, 26, 2], [-60, 23, 3], [60, 14, 0], [58, 17, 1], [-14, 52, 3], [-11, 54, 0], [-22, -50, 1], [-19, -52, 2]].map(([x, y, motyw], i) => ({ x, y, r0: 0, r1: i % 2 ? 1.3 : 2.1, a0: 0, a1: T, motyw }))
  ],
  zywoploty: [],
  szpalery: [{ p: [[-6.6, -74], [-6.6, -70]], co: 4, gatunek: 'topola' }, { p: [[6.6, -74], [6.6, -70]], co: 4, gatunek: 'topola' }],
  gaje: [{ x: 26, y: -34, rx: 6, ry: 8, gatunki: ['brzoza'], gesto: 0.7 }, { x: -12, y: 48, rx: 9, ry: 9, gatunki: ['buk', 'dab'], gesto: 0.8 }, { x: 56, y: 6, rx: 7, ry: 4, gatunki: ['sosna'], gesto: 0.8 }, { x: -58, y: 12, rx: 5, ry: 10, gatunki: ['brzoza', 'buk'], gesto: 0.8 }, { x: -12, y: -40, rx: 9, ry: 8, gatunki: ['dab', 'buk'], gesto: 0.7 }, { x: 40, y: 34, rx: 20, ry: 20, gatunki: ['buk', 'brzoza'], gesto: 0.35 }],
  drzewa: [[-26, -11, 'brzoza', 2]],
  propy: [{ r: 'fontanna', x: 0, y: -61, kat: 0 }, ...wokol('lawka', 0, -61, 8.6, 8, T / 16), { r: 'kiosk', x: 11, y: -68, kat: 2.4 }, { r: 'tablica', x: 5, y: -72, kat: -1.6 }],
  laki: [{ x: 26, y: 8, r: 9 }, { x: 0, y: -40, r: 7 }], wzgorze: { x: 37, y: 34, h: 5 }
};

/** OŚ: pałacowe założenie. Od bramy dwa lustra wody, rondo z fontanną pod pergolą i palmiarnia na końcu; po bokach ogród różany, staw i sport. */
const os = {
  nazwa: 'Oś', osiowy: true, gatunki: ['topola', 'buk', 'dab', 'brzoza'], nisko: [0, -40], wysoko: [0, 46],
  sciezki: [
    { p: [[-52, -64], [52, -64], [67, -50], [67, 52], [52, 67], [-52, 67], [-67, 52], [-67, -50]], szer: 4, petla: true, linia: true, lampy: 15, ostro: 15 },
    { p: [[0, -78], [0, -64]], szer: 8 }, { p: [[78, 0], [67, 0]], szer: 4 }, { p: [[0, 78], [0, 67]], szer: 4 }, { p: [[-78, 0], [-67, 0]], szer: 4 },
    { p: [[-7.4, -62], [-7.4, -8]], szer: 3.6, linia: true, lampy: 12 }, { p: [[7.4, -62], [7.4, -8]], szer: 3.6, linia: true, lampy: 12 }, { p: [[0, 6], [0, 26]], szer: 8, lampy: 11 },
    { p: [[-67, 0], [-40, 0], [-13, -2]], szer: 3.4, linia: true, lampy: 13 }, { p: [[67, 0], [40, 0], [13, -2]], szer: 3.4, linia: true, lampy: 13 },
    { p: [[-37, -64], [-37, -38.2]], szer: 2.6 }, { p: [[-37, -25.8], [-37, 0]], szer: 2.6 }, { p: [[-67, -32], [-43.2, -32]], szer: 2.4 }, { p: [[-30.8, -32], [-9.2, -32]], szer: 2.4 }, { p: [[-67, 22], [-60.6, 22]], szer: 2.4 }, { p: [[67, -36.2], [24.8, -36.2]], szer: 2.4 }, { p: [[37, 0], [38, 12], [44, 22]], szer: 2.8, lampy: 11 }, { p: [[44, 44], [42, 56], [36, 67]], szer: 2.8, lampy: 11 },
    { p: [[-36, 0], [-38, 10], [-39, 22.4]], szer: 2.6, lampy: 11 }, { p: [[-39, 40.3], [-37.4, 52], [-34, 67]], szer: 2.6, lampy: 11 }, { p: [[37, -64], [37, -51.6]], szer: 2.8 }, { p: [[37, -24], [38, -10], [38, 0]], szer: 2.8, lampy: 11 }
  ],
  place: [{ x: 0, y: -64, r: 9.5, rodzaj: 'plac_kamien' }, { x: 0, y: -4, r: 13.5, rodzaj: 'plac_kamien' }, { x: 0, y: 27, r: 10, rodzaj: 'plac_kamien' }, { x: -37, y: -32, r: 6.4, rodzaj: 'plac_kamien' }, { x: 44, y: 33, r: 12, rodzaj: 'plac_zabaw' }, { x: -56, y: 22, r: 5, rodzaj: 'plac_kamien' }, { x: 24, y: 5.4, r: 5.6, rodzaj: 'plac_kamien' }],
  boiska: [{ x: 37, y: -45, L: 26, W: 14, kat: 0 }, { x: 37, y: -29, L: 20, W: 11, kat: 0 }],
  czesci: [
    { m: 'kanal', x: 0, y: -44, kat: 0, taras: true }, { m: 'kanal', x: 0, y: -24.5, kat: 0, taras: true }, { m: 'pergola', x: 0, y: -4, kat: 0, taras: true }, { m: 'pergola', x: 0, y: -4, kat: Math.PI }, { m: 'palmiarnia', x: 0, y: 49, kat: 0, taras: true },
    { m: 'pergola', x: -37, y: -32, kat: Math.PI / 2, taras: true }, { m: 'pergola', x: -37, y: -32, kat: -Math.PI / 2 }, { m: 'staw', x: -39, y: 32, kat: 0, taras: true }, { m: 'mostek', x: -39, y: 31.35, kat: Math.PI / 2 }, { m: 'altana', x: -56, y: 22, kat: 0.4, taras: true, przy: 'staw' },
    { m: 'zabawa', x: 44, y: 33, kat: 0.6, taras: true }, { m: 'kawiarnia', x: 24, y: 10.5, kat: 0, taras: true }, ...czesciWokol('drzewko-0', 0, 27, 7.4, 4, T / 8)
  ],
  kwiaty: [
    ...[[-52, -46], [-52, -18], [-22, -46], [-22, -18]].flatMap(([x, y], i) => [{ x, y, r0: 0, r1: 1.6, a0: 0, a1: T, motyw: (i + 2) % 4 }, ...[0, 1, 2, 3].map((k) => ({ x, y, r0: 3, r1: 4.8, a0: k * T / 4 + 0.22, a1: (k + 1) * T / 4 - 0.22, motyw: i }))]),
    { x: 0, y: -64, r0: 10.4, r1: 12.6, a0: 0.9, a1: 1.28, motyw: 0 }, { x: 0, y: -64, r0: 10.4, r1: 12.6, a0: Math.PI - 1.28, a1: Math.PI - 0.9, motyw: 0 }, { x: 0, y: 27, r0: 10.8, r1: 12.4, a0: 3.5, a1: 4.3, motyw: 1 }, { x: 0, y: 27, r0: 10.8, r1: 12.4, a0: 5.1, a1: 5.9, motyw: 1 }, { x: -37, y: -32, r0: 0, r1: 1.7, a0: 0, a1: T, motyw: 3 }
  ],
  zywoploty: [[-44.6, -46], [-44.6, -18], [-29.4, -46], [-29.4, -18]].map(([x, y]) => ({ p: [[x, y - 6], [x, y + 6]] })),
  szpalery: [{ p: [[-11.6, -56], [-11.6, -16]], co: 6.6, gatunek: 'topola' }, { p: [[11.6, -56], [11.6, -16]], co: 6.6, gatunek: 'topola' }, { p: [[-60, -4], [-20, -4]], co: 8, gatunek: 'brzoza' }, { p: [[20, -4], [60, -4]], co: 8, gatunek: 'brzoza' }],
  gaje: [{ x: 22, y: -20, rx: 6, ry: 9, gatunki: ['buk'], gesto: 0.5 }, { x: 22, y: 30, rx: 7, ry: 9, gatunki: ['buk', 'dab'], gesto: 0.7 }, { x: -20, y: 12, rx: 6, ry: 6, gatunki: ['buk'], gesto: 0.6 }, { x: 57, y: 14, rx: 6, ry: 8, gatunki: ['dab'], gesto: 0.8 }],
  drzewa: [], propy: [{ r: 'fontanna', x: 0, y: -4, kat: 0 }, ...wokol('lawka', 0, -4, 11.6, 10, 0.3), ...wokol('lawka', 0, -64, 7.8, 6, 0.52), { r: 'rzezba', x: 0, y: 27, kat: 0 }, { r: 'tablica', x: 6, y: -73, kat: -1.6 }, { r: 'kiosk', x: 53.5, y: -32.6, kat: -1.57 }, { r: 'hustawka', x: 52.5, y: 30, kat: 3.1 }, { r: 'piaskownica', x: 39, y: 41, kat: 0.4 }],
  laki: [{ x: 26, y: 52, r: 7 }, { x: -22, y: 26, r: 5 }]
};

/** DOLINA: staw na dole przy wejściu, na zboczu za nim łąki, altany przy ścieżce i kopiec z wieżą widokową na końcu drogi. */
const dolina = {
  nazwa: 'Dolina', gatunki: ['dab', 'sosna', 'buk', 'brzoza'], nisko: [16, -30], wysoko: [-34, 40],
  sciezki: [
    { p: [[0, -65], [30, -64], [57, -52], [68, -26], [66, 6], [68, 34], [54, 58], [26, 66], [0, 64], [-28, 68], [-56, 58], [-68, 32], [-65, 4], [-68, -28], [-55, -52], [-28, -64]], szer: 4, petla: true, linia: true, lampy: 15 },
    { p: [[0, -78], [0, -65]], szer: 7 }, { p: [[78, 0], [66, 2]], szer: 4 }, { p: [[0, 78], [0, 64]], szer: 4 }, { p: [[-78, 0], [-65.4, 0]], szer: 4 },
    { p: [[-10, -64], [-22, -46], [-27, -24], [-18, -2], [4, 5], [28, 6], [48, 0], [66, 6]], szer: 3.4, linia: true, lampy: 13 }, { p: [[-65, 4], [-46, 0], [-23.4, -12.2]], szer: 2.8, lampy: 12 }, { p: [[-66, -34], [-56, -33]], szer: 2.6 }, { p: [[-34, -30], [-26.6, -28]], szer: 2.6 }, { p: [[61.4, -9], [67, -11]], szer: 2.6 }, { p: [[22.4, 60.6], [23, 66]], szer: 2.6 }, { p: [[45.4, 14.8], [44, 1.4]], szer: 2.4 },
    { p: [[4, 5], [10, 22], [6, 40], [0, 64]], szer: 3, lampy: 12 }, { p: [[-18, -2], [-26, 8], [-14, 18], [-10, 34], [-16, 52], [-34, 61], [-52, 52], [-57, 36], [-49, 20], [-34, 16], [-21, 26], [-21, 42], [-33, 51], [-45, 44], [-45, 32], [-38, 27.6], [-34.6, 32.6]], szer: 2.4, lampy: 12 },
    { p: [[10, 22], [26, 24], [34, 30]], szer: 2.8, lampy: 11 }, { p: [[47, 47], [54, 58]], szer: 2.8 }, { p: [[-14, -29.4], [-13.2, -25.6]], szer: 2.6 }, { p: [[-25.4, -31.6], [-20, -30.8], [-14.4, -29.4]], szer: 2.6 }
  ],
  place: [{ x: 0, y: -65, r: 9.5, rodzaj: 'plac_kamien' }, { x: -45, y: -32, r: 11.5, rodzaj: 'plac_zabaw' }, { x: -34, y: 38, r: 6, rodzaj: 'plac_kamien' }, { x: -12, y: -20, r: 7, rodzaj: 'plac_kamien' }, { x: 57, y: -8, r: 5, rodzaj: 'plac_kamien' }, { x: 22, y: 56, r: 5, rodzaj: 'plac_kamien' }],
  boiska: [{ x: 40, y: 38, L: 26, W: 14, kat: 0.35 }, { x: 47, y: 19, L: 16, W: 9, kat: 0.35 }],
  czesci: [
    { m: 'staw-duzy', x: 22, y: -30, kat: 0, taras: true }, { m: 'belweder', x: -34, y: 38, kat: 0, taras: true }, { m: 'zabawa', x: -45, y: -32, kat: 2.4, taras: true }, { m: 'kawiarnia', x: -14.5, y: -20, kat: Math.PI / 2, taras: true, przy: 'staw-duzy' },
    { m: 'altana', x: 10, y: -29, kat: 0.4 }, { m: 'mostek', x: -5.2, y: -29.4, kat: 0, taras: true, przy: 'staw-duzy' }, { m: 'altana', x: 57, y: -8, kat: 1, taras: true }, { m: 'altana', x: 22, y: 56, kat: 0, taras: true }
  ],
  kwiaty: [
    { x: 0, y: -65, r0: 10.4, r1: 12.8, a0: 0.35, a1: 1.15, motyw: 1 }, { x: 0, y: -65, r0: 10.4, r1: 12.8, a0: 1.75, a1: 2.1, motyw: 1 }, { x: 57, y: -8, r0: 5.8, r1: 7.4, a0: 1.8, a1: 3.4, motyw: 0 }, { x: 22, y: 56, r0: 5.8, r1: 7.4, a0: 3.6, a1: 5.4, motyw: 2 },
    ...[[-30, -34, 0], [-32.6, -31, 1], [-8, 12, 3], [-5, 14.4, 2], [16, 13, 0], [19, 15.4, 3], [-56, 14, 1], [-54, 17, 0], [34, 12, 2], [36.8, 13.6, 1], [-8, 52, 3], [-36, -52, 2], [-33, -50, 0], [58, 28, 1]].map(([x, y, motyw], i) => ({ x, y, r0: 0, r1: i % 2 ? 1.3 : 2.1, a0: 0, a1: T, motyw }))
  ],
  zywoploty: [], szpalery: [],
  gaje: [{ x: -34, y: 38, rx: 20, ry: 19, gatunki: ['sosna', 'brzoza'], gesto: 0.4 }, { x: 8, y: 52, rx: 8, ry: 8, gatunki: ['dab'], gesto: 0.7 }, { x: -42, y: -10, rx: 10, ry: 5, gatunki: ['sosna'], gesto: 0.8 }, { x: 24, y: 40, rx: 5, ry: 7, gatunki: ['dab', 'buk'], gesto: 0.6 }, { x: 50, y: -52, rx: 8, ry: 5, gatunki: ['brzoza'], gesto: 0.8 }],
  drzewa: [], propy: [{ r: 'fontanna', x: 0, y: -65, kat: 0 }, ...wokol('lawka', 0, -65, 7.8, 6, 0.52), { r: 'tablica', x: 5, y: -73, kat: -1.6 }, { r: 'hustawka', x: -53.5, y: -30, kat: 0 }, { r: 'piaskownica', x: -40, y: -40.5, kat: 0.4 }],
  laki: [{ x: 20, y: 16, r: 6 }, { x: -2, y: 28, r: 7 }], wzgorze: { x: -34, y: 38, h: 5 }
};

// ------------------------------------------------------------------------------------------------ wesołe miasteczko, 208 × 208 m

/**
 * Oś od bramy: aleja z kioskami, karuzela, przejście pod stacją kolejki i plac z krzesełkami. Na wschodzie koło widokowe, na zachodzie
 * ogród w ślimaku toru, z tyłu staw pod pętlą. Działka jest równa, a projektu nie odbijamy: tor ma jedną stronę.
 */
const lunapark = {
  nazwa: 'Wesołe miasteczko', gatunki: ['buk', 'brzoza', 'dab', 'topola'], nisko: [0, 0], wysoko: [0, 0], dziko: 0.3, tlum: 2.4,
  sciezki: [
    { p: [[0, -104], [0, -56]], szer: 15, linia: true, lampy: 12 },
    { p: [[0, -22], [-4, -6], [-4, 14], [-4, 32]], szer: 12, linia: true, lampy: 13 },
    { p: [[18, -40], [32, -48], [46, -56]], szer: 7, linia: true, lampy: 12 }, { p: [[-18, -40], [-30, -46], [-42, -56], [-52, -60]], szer: 5, linia: true, lampy: 12 },
    { p: [[-4, 32], [14, 42], [24, 49]], szer: 7, linia: true, lampy: 12 }, { p: [[-4, 32], [-14, 34], [-32, 32], [-54, 34], [-62, 40]], szer: 5, linia: true, lampy: 12 },
    { p: [[-62, 40], [-60, 56], [-44, 67], [-22, 69], [0, 64], [12, 58], [22, 55]], szer: 4, linia: true, lampy: 12 }, { p: [[-42, 32.5], [-44, 27]], szer: 3.4 },
    { p: [[42, 48], [50, 43], [54, 38]], szer: 5, linia: true }, { p: [[63, 18], [62, 4], [56, -14], [57, -30]], szer: 5, linia: true, lampy: 13 }, { p: [[71, -60], [85, -46], [84, -14], [76, 6], [69, 18]], szer: 4, lampy: 13 },
    { p: [[-58, -52], [-70, -34], [-74, -10], [-72, 18], [-64, 34]], szer: 4, linia: true, lampy: 13 }, { p: [[-14, -26], [-28, -14], [-46, -6], [-73, -2]], szer: 4, lampy: 12 }, { p: [[-34, -10.5], [-33, -5]], szer: 2.6 }, { p: [[18.6, -33.4], [26, -34.2], [32.6, -33.6]], szer: 3.4 },
    { p: [[6, -84], [26, -84], [44, -80], [54, -70]], szer: 5, linia: true, lampy: 12 }, { p: [[-6, -84], [-30, -86], [-46, -76], [-52, -66]], szer: 4, lampy: 12 }
  ],
  place: [
    { x: 0, y: -38, r: 20, rodzaj: 'plac_kamien' }, { x: 58, y: -59, r: 14, rodzaj: 'plac_kamien' }, { x: 33, y: 52, r: 13, rodzaj: 'plac_kamien' }, { x: -56, y: -60, r: 7.5, rodzaj: 'plac_kamien' }, { x: 64, y: 30, r: 14, rodzaj: 'plac_kamien' },
    { x: -62, y: 46, r: 11.5, rodzaj: 'plac_zabaw' }, { x: 26, y: -84, r: 7.5, rodzaj: 'plac_kamien' }, { x: 32.8, y: -33.2, r: 5, rodzaj: 'plac_kamien' }, { x: -4, y: 33, r: 8.5, rodzaj: 'plac_kamien' }, { x: -45, y: 20.5, r: 7.6, rodzaj: 'plac_kamien' }, { x: -33, y: -0.5, r: 5.4, rodzaj: 'plac_kamien' }
  ],
  czesci: [
    { m: 'lunapark-tor', x: 0, y: 0, kat: 0 }, { m: 'lunapark-stacja', x: -4, y: 14, kat: 0 }, { m: 'lunapark-kolo', x: 58, y: -38, kat: 0 }, { m: 'lunapark-karuzela', x: 0, y: -38, kat: 0 }, { m: 'lunapark-lancuch', x: 33, y: 52, kat: 0 }, { m: 'lunapark-brama', x: 0, y: -98, kat: 0 },
    { m: 'lunapark-autodrom', x: 64, y: 30, kat: 0 }, { m: 'lunapark-wieza', x: -45, y: 20.5, kat: 0.5 },
    ...[[-12.5, -86], [12.5, -74], [-12.5, -70], [12.5, -90], [-22, -28], [22, -26], [-17.5, -56], [17.5, -58], [26, -89], [21, -79.5], [31.5, -80], [21, 61], [46.5, 58], [47, 30], [58, 47], [81, 34], [73, -66.5]].map(([x, y], i) => ({ m: `lunapark-stragan-${i % 2}`, x, y, kat: i * 0.7 })),
    ...[[-9.8, -93], [9.8, -81], [-17.4, -44], [17.2, -31], [47.4, -67], [23.6, 44.6], [-52, 52.5], [51.8, 23], [4.6, 39.4], [-51, 15.6]].map(([x, y], i) => ({ m: 'lunapark-balony', x, y, kat: i * 1.3 })),
    { m: 'staw', x: -26, y: 51, kat: 0.12 }, { m: 'zabawa', x: -62, y: 46, kat: 1.1 }, { m: 'kawiarnia', x: 34, y: -26, kat: -0.35 }, { m: 'altana', x: -33, y: -0.5, kat: 0.4 },
    ...[-83, -71, -59].map((y) => ({ m: 'drzewko-1', x: 0, y, kat: 0 })), ...czesciWokol('drzewko-0', 58, -59, 7.2, 5, 3.6), ...czesciWokol('drzewko-0', 33, 52, 9.4, 5, 0.9)
  ],
  kwiaty: [
    ...[0.42, 1.99, 3.56, 5.13].map((a, i) => ({ x: 0, y: -38, r0: 13.6, r1: 15.4, a0: a, a1: a + 0.74, motyw: i })), { x: -56, y: -60, r0: 0, r1: 2.2, a0: 0, a1: T, motyw: 0 }, { x: -56, y: -60, r0: 8.4, r1: 10.2, a0: 1.3, a1: 2.5, motyw: 1 }, { x: -56, y: -60, r0: 8.4, r1: 10.2, a0: 3.7, a1: 4.9, motyw: 2 },
    { x: 33, y: 52, r0: 13.8, r1: 15.4, a0: 0.1, a1: 1.4, motyw: 3 }, { x: 58, y: -59, r0: 14.8, r1: 16.4, a0: 3.7, a1: 4.6, motyw: 0 }, { x: 58, y: -59, r0: 14.8, r1: 16.4, a0: 4.85, a1: 5.8, motyw: 2 }, { x: 64, y: 30, r0: 14.6, r1: 16.2, a0: -0.7, a1: 0.05, motyw: 1 }
  ],
  pasy: [...[-89, -77, -65].map((y, i) => ({ a: [0, y - 3.4], b: [0, y + 3.4], szer: 2.2, motyw: [0, 2, 1][i] })), { a: [-9.6, -13], b: [-10.8, -3], szer: 1.8, motyw: 3 }, { a: [8, -14], b: [3.6, -3], szer: 1.8, motyw: 3 }],
  zywoploty: [{ p: [[24, -102.4], [98, -102.4]] }, { p: [[-24, -102.4], [-98, -102.4]] }],
  szpalery: [{ p: [[-28, -96], [-94, -96]], co: 7, gatunek: 'topola' }, { p: [[50, -96], [96, -96]], co: 7, gatunek: 'topola' }],
  gaje: [{ x: -66, y: -58, rx: 8, ry: 9, gatunki: ['brzoza'], gesto: 0.4 }, { x: 8, y: 78, rx: 26, ry: 6, gatunki: ['buk', 'brzoza'], gesto: 0.8 }, { x: 44, y: 78, rx: 26, ry: 9, gatunki: ['buk', 'dab'], gesto: 0.8 }, { x: 80, y: 58, rx: 9, ry: 14, gatunki: ['dab', 'buk'], gesto: 0.8 }, { x: -40, y: -24, rx: 14, ry: 9, gatunki: ['buk', 'brzoza'], gesto: 0.7 }, { x: 36, y: 6, rx: 14, ry: 9, gatunki: ['buk'], gesto: 0.7 }],
  drzewa: [],
  propy: [
    { r: 'tablica', x: 9.5, y: -96, kat: -1.6 }, { r: 'tablica', x: -9.5, y: -99, kat: -1.6 }, ...wokol('lawka', 0, -38, 17.6, 14, 0.22), ...wokol('lawka', 58, -59, 12.4, 7, 3.4), ...wokol('lawka', 33, 52, 11.6, 9, 0.3), ...wokol('stol', 26, -84, 4.4, 4, 0.5), ...wokol('lawka', -4, 33, 6.9, 4, T / 8), ...wokol('lawka', 64, 30, 12.6, 6, 0.4),
    ...[-92, -80, -68].flatMap((y) => [{ r: 'lawka', x: 5.4, y, kat: Math.PI }, { r: 'lawka', x: -5.4, y, kat: 0 }]),
    { r: 'automat', x: 68.5, y: -67, kat: 2.2 }, { r: 'automat', x: 69.8, y: -65.6, kat: 2.4 }, { r: 'rzezba', x: -56, y: -60, kat: 0 }, { r: 'fontanna', x: -4, y: 33, kat: 0 }
  ],
  laki: [{ x: -26, y: -66, r: 9 }]
};

export const PROJEKTY = Object.freeze({
  skwer: Object.freeze([skwerFontanna, skwerZabawa, skwerAltana]),
  sredni: Object.freeze([staw, ogrod, polana]),
  duzy: Object.freeze([wzgorze, os, dolina]),
  lunapark: Object.freeze([lunapark])
});
