// KRAINY szerokiego ringu (czyste dane): układ B wybrany przez użytkownika 2026-12-28. Góry w poprzek dzielą obręcz na siedem krain, dwa oceany
// sięgają od krawędzi do krawędzi. Czyta to wypiek terenu (`scripts/ring-teren/uklad.mjs`), rysunek układu i karta (barwy pokrycia).
/** Pasma w poprzek: [km środka, połowa szerokości, wysokość 0…1]. Biegną skośnie, tor przechodzi je tunelem. */
export const PASMA_W_POPRZEK = [[6900, 150, .92], [13300, 170, 1], [16900, 190, 1], [19900, 130, .88], [26300, 160, .92], [30000, 150, 1], [38500, 170, .95]];
/** Pasma wzdłuż krawędzi: [od, do, środek w poprzek, połowa szerokości, wysokość]. */
export const PASMA_WZDLUZ = [[27000, 29400, 14, 34, .95], [27000, 29400, 132, 24, .72], [2700, 4300, 8, 20, .62]];
/** Woda od–do, w poprzek od–do [km]. `caly` — ocean od krawędzi do krawędzi. */
export const MORZA = [{ od: 7600, do: 12400, a: -20, b: 170, caly: true }, { od: 20400, do: 22600, a: -20, b: 118 }, { od: 30800, do: 37500, a: -20, b: 170, caly: true }];
export const ARCHIPELAGI = [[8800, 9700], [10900, 11800], [32000, 33600], [35200, 36900]];
export const POJEZIERZA = [[17600, 19300], [23300, 24600], [39400, 41150]];
export const WYZYNA = [14000, 16100];
/**
 * Pogoda krain: [od, do, wilgoć, las, bór iglasty, pola, ciepło]. Liczby dodają się do szumu pokrycia: dodatnia wilgoć daje soczystą łąkę,
 * ujemna płową, `ciepło` przesuwa barwę traw i ziemi ku złotu.
 */
export const KRAINY = [
  { od: 38500, do: 49129, wilgoc: .05, las: .02, bor: 0, pola: .16, cieplo: .05 },      // nizina domowa, przez port do pierwszych gór
  { od: 6900, do: 13300, wilgoc: .34, las: .16, bor: .15, pola: -.3, cieplo: -.1 },      // zachodni ocean
  { od: 13300, do: 16900, wilgoc: -.46, las: -.22, bor: .25, pola: -.18, cieplo: .55 },      // wyżyna, suche trawy
  { od: 16900, do: 19900, wilgoc: .22, las: .26, bor: .75, pola: -.22, cieplo: -.35 },      // pojezierze, ciemny bór
  { od: 19900, do: 26300, wilgoc: -.20, las: -.10, bor: -.2, pola: .26, cieplo: .42 },      // słoneczne wybrzeże i pola
  { od: 26300, do: 30000, wilgoc: .20, las: .14, bor: .45, pola: -.05, cieplo: -.15 },      // dolina między górami
  { od: 30000, do: 38500, wilgoc: .42, las: .24, bor: -.6, pola: -.3, cieplo: .12 }      // wielki ocean z archipelagami
];
