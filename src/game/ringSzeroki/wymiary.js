// Od osi kanału do zewnętrznej krawędzi doków [m]. Szerokość z F2 obejmuje także ten pas.
export const BOK_KOSMOS = 11800;
export const BOK_LADU = -2160;
export const POZIOM_LADU = -435;

// Znak pionu względem promienia walca. Zero oznacza zwykły pokład w płaszczyźnie gry.
export function kierunekRingu(proba) {
  return proba?.ksztalt === 'kosmos' ? 1 : proba?.ksztalt === 'ziemia' ? -1 : 0;
}
