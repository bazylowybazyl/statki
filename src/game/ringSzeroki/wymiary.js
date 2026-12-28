// Odległości w metrach od zera portu i od osi kanału (bok dodatni na zewnątrz).
export const SZEROKOSC = 150000, GORA = -4330, DOL = -SZEROKOSC;
export const LICO = -6000, PLECY = 4000;
export const S_RONDA = 2040000, Z_RONDA = -95000;
// Oba przewroty odnogi wypadają w połowie przęsła dolnej ściany, z dala od wież (`konstrukcja.js`).
export const PRZELECZ = 2060000, POWROT = 2470600;
/** Taras przy dolnej krawędzi [m]: ląd schodzi do niego od `do` do `od` metrów od krawędzi, żeby stanęła przy nim dolna ściana. Te same liczby ma `BURTA_KONSTRUKCJI`. */
export const TARAS = Object.freeze({ h: 650, od: 3200, do: 11500 });
