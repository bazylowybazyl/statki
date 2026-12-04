// Testy DŁUGIE — symulacje minut i godzin pracy krok po kroku (huta: wytop, formowanie, bateria, kompleks, ruda),
// po kilka do kilkudziesięciu sekund każdy. W zwykłym zestawie pominięte (widać je jako „skipped” z powodem): same
// zajmowały ok. 3/4 czasu pełnego zestawu, a pełny zestaw puszcza każda sesja. Uruchamia je sesja, która pracuje nad
// obszarem tych testów:
//   HULLFALL_TESTY_DLUGIE=1 node --test tests/hutaWytop.test.mjs
//   node scripts/pelne-testy.mjs --dlugie          (pełny zestaw razem z długimi)
// Nowy test, który sam liczy dłużej niż ok. 5 s, dostaje tę opcję: test(nazwa, DLUGI, fn). Testy dzielące jeden
// przebieg (np. `run1()` w hutaBateriaModel) dostają ją wszystkie, inaczej koszt przechodzi na pierwszy niepominięty.
export const TESTY_DLUGIE = process.env.HULLFALL_TESTY_DLUGIE === '1';
export const DLUGI = Object.freeze({
  skip: TESTY_DLUGIE ? false : 'test długi — tylko z HULLFALL_TESTY_DLUGIE=1 (tests/helpers/dlugie.mjs)'
});
