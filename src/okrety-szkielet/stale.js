// Rdzeń okrętów na szkielecie — STAŁE WSPÓLNE rdzenia i obrazu (moduł czysty, bez importów): krok fizyki i PRNG.
// Obraz (`src/3d/okretySzkielet/`) i strona biorą je stąd, nie ze `scena.js` — inaczej graf obrazu wciągałby cały
// silnik belek (scena → fizyka → `src/game/destructorBeams3D.js`). `scena.js` re-eksportuje oba (dema, testy).

/** Krok fizyki [s] — 60 Hz. */
export const DT = 1 / 60;

/** PRNG mulberry32 (obraz i płyty — nie Math.random). */
export function prng(ziarno) { let s = ziarno >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
