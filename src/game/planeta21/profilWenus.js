// Wenus: sucha planeta pod zwartą pokrywą chmur. Same liczby, więc przechodzą też do workera fizyki.
//   regolit    grunt z pomiaru, opis pól w `profileRegolitu.js`; `lawa` w `lawa.js`
//   swiatlo    jak w `profileRegolitu.js`, a do tego:
//              mapa (ile barwy mapy orbitalnej zostaje przy gruncie, reszta to szarość bazaltu), bazalt (jego barwa),
//              nalot { od, do: wysokość [m] nad powierzchnią odniesienia, barwa } — metaliczny osad na wyżynach,
//              kierunek (ile światła przychodzi jednak z jednej strony nieba), doliny (jak ciemne są zagłębienia),
//              zar (barwa świeżej lawy w szczelinach) i czynne [próg, próg] pola, od których grunt jest czynny
//   oslona     powietrze i pokrywa chmur dla `dema/planeta-seamless/oslonaTSL.js`. Wysokości w km od powierzchni odniesienia,
//              barwy liniowe przed krzywą tonów:
//              dol, gora (spód i średni wierzch pokrywy), gestosc [1/km], relief (wypiętrzenia wierzchu), luki [od, do]
//              jasności mapy chmur, przy której pokrywa się otwiera (bez pola: zwarta), barwaMapy (ile odcienia mapy na wierzchu), srednia (jej jasność, dla której
//              wierzch leży na `gora`),
//              beta (rozpraszanie w czystym gazie przy gruncie [1/km]) i jego wysokość skali, pyl [1/km, wysokość skali],
//              grunt, podstawa, wierzch (światło w południe: przy ziemi, pod pokrywą, na niej), noc, mgla [1/km]
//              (widoczność okrętu w pokrywie), niebo (ile razy cała półkula nieba oświetla grunt mocniej, niż świeci jej
//              kawałek), swiatlo okrętu (mnożnik nieba na kadłubie), obieg [s] (pokrywa wokół planety),
//              blyski [co ile sekund, moc]
const swiatlo = {
  moc: 1, szarosc: 0.2, rozmycie: 5200, polcien: 0.2, wypelnienie: [0, 0, 0], wstecz: 0, ziarno: 1.0, plamy: 0.42, swieze: 0, stoki: 0,
  mapa: 0.42, bazalt: [0.175, 0.150, 0.128], nalot: { od: 2600, do: 3700, barwa: [0.80, 0.755, 0.68] },
  kierunek: 0.55, doliny: 0.55, zar: [5.2, 1.05, 0.13], czynne: [0.70, 0.76]
};
const oslona = {
  dol: 47.5, gora: 66, gestosc: 0.85, relief: 3.4, barwaMapy: 0.8, srednia: 0.71,
  beta: [0.013, 0.027, 0.060], hRo: 14.5, pyl: [0.012, 3.2],
  grunt: [0.215, 0.105, 0.037], podstawa: [0.70, 0.375, 0.135], wierzch: [1.00, 0.93, 0.83],
  noc: [0.0105, 0.0066, 0.0036], niebo: 2.3, mgla: 0.20, okret: 0.85, obieg: 345600, blyski: [5.5, 1]
};

export const PROFIL_WENUS = {
  // Dal gaśnie we mgle osłony, nie we własnej mgle kamieni.
  przejrzystosc: 1e6,
  promien: [[0.5, 0.36, 0.2], [0.5, 0.36, 0.2]],
  regolit: {
    prog: [0.012, 0.062],
    fale: { od: 1, do: 11, rownina: 0.035, wyzyna: 0.30, drobne: 0.34 },
    // Gęste powietrze spala małe meteoryty: najmniejsze kratery mają ok. 1,5 km i są rzadkie. Większe od 7 km są w pomiarze.
    kratery: [[1, 0.035, 0.03, 1], [2, 0.016, 0.012, 1]],
    lawa: {
      wagi: [[2, 0.8], [3, 1], [4, 0.5], [5, 0.27], [6, 0.14]],
      progi: [-0.3, -0.04, 0.2, 0.46], wysokosc: [16, 11, 19, 24], czolo: 0.02,
      faldy: [[1, 0.6], [2, 0.9], [3, 1], [4, 0.7]],
      kopuly: [[1, 0.10, 0.05, 41], [2, 0.12, 0.05, 53], [3, 0.10, 0.03, 61]]
    }
  },
  swiatlo, oslona,
  kamienie: {
    otoczenie: [0.62, 0.62, 0.62], mgla: [0.44, 0.215, 0.066],
    bazalt: [[0.085, 0.073, 0.062], [0.235, 0.200, 0.168]], piaskowiec: [[0.085, 0.073, 0.062], [0.235, 0.200, 0.168]],
    glaz: [[0.090, 0.077, 0.066], [0.250, 0.212, 0.176]],
    zasieg: 300, skala: [0.18, 1.9], pulap: 30000, rownina: { glazy: 0.35, pustka: 0.25 }
  },
  slady: { pyl: [[0.300, 0.185, 0.092], [0.340, 0.215, 0.112]], ziemia: [0.135, 0.105, 0.080], popiol: [0.030, 0.026, 0.022],
    cien: [0.42, 0.42, 0.42], rozmycie: [0.0022, 0.42, 0.42, 0.95] }
};

// Druga wersja do wyboru w F2: pasma chmur z lukami, przez które z orbity widać grunt i światła fabryk.
export const PROFIL_WENUS_PRZERWY = { ...PROFIL_WENUS, oslona: { ...oslona, luki: [0.13, 0.34], srednia: 0.5 } };
