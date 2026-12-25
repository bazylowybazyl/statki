// MIEJSCA NAPISÓW TORU NA EKRANIE: napis przejazdu u góry, tablica rozjazdu pod nim i znacznik stacji (`znacznik.js` sam wpisuje swój prostokąt, bo jedzie po ekranie). Moduł interfejsu dokłada `ctx.tor.strefy` do swoich
// stref, więc nakładka nic tam nie rysuje. `cicha`: podpis ciała, który by tam wypadł, znika zamiast się przesuwać (`wCichej` w `nakladka.js`).

/** Zapas wokół napisu [px CSS]. */
export const ZAPAS_STREFY = 6;
/** [0] napis przejazdu, [1] tablica rozjazdu, [2] znacznik stacji w świecie, [3] podpis celu „Stacja kolei”. Obiekty trwałe, zera = nie ma nic do ominięcia. */
export const utworzStrefyToru = () => [0, 1, 2, 3].map(() => ({ x0: 0, y0: 0, x1: 0, y1: 0, cicha: true }));

/** Prostokąt elementu → strefa. Schowany i pusty element nie zajmuje miejsca. */
export function zapiszStrefeToru(o, el) {
  const r = el.getBoundingClientRect(), jest = r.width > 0 && r.height > 0, z = ZAPAS_STREFY;
  o.x0 = jest ? r.left - z : 0; o.y0 = jest ? r.top - z : 0; o.x1 = jest ? r.right + z : 0; o.y1 = jest ? r.bottom + z : 0;
  return o;
}
/** Strefa idzie za elementem przy zmianie jego rozmiaru i okna. Obserwator dostaje rozmiar po układzie strony, więc nic nie wymusza go w klatce. */
export function pilnujStrefy(o, el) {
  if (typeof ResizeObserver !== 'function') return;
  const licz = () => zapiszStrefeToru(o, el);
  new ResizeObserver(licz).observe(el);
  addEventListener('resize', licz);
}
