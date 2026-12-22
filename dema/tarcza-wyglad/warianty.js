// dema/tarcza-wyglad/warianty.js — spis wariantów. Każdy moduł ładuje się osobno: błąd jednego nie kładzie strony.
export const WARIANTY = Object.freeze([
  Object.freeze({ id: 'heksy', nazwa: '1 · Heksy (dziś)', opis: 'Obecna tarcza gry, do porównania.' }),
  Object.freeze({ id: 'wlokna', nazwa: '2 · Włókna magnetyczne', opis: 'Świetlne włókna wzdłuż kadłuba: wyginają się, prowadzą energię ku dziobowi i rufie, rozrywają się.',
    wczytaj: () => import('./wlokna/wariant.js') }),
  Object.freeze({ id: 'membrana', nazwa: '3 · Drgająca membrana', opis: 'Trafienia wzbudzają wzory drgań pola; im słabsze pole, tym drobniejszy i bardziej nerwowy wzór.',
    wczytaj: () => import('./membrana/wariant.js') }),
  Object.freeze({ id: 'szklo', nazwa: '4 · Płynne szkło', opis: 'Gęsta ciecz wokół okrętu: wgniecenia, korony rozbryzgu, załamanie obrazu.',
    wczytaj: () => import('./szklo/wariant.js') })
]);
