// ============================================================
// PODGLĄD ŚWIATEŁ OKRĘTÓW — TAKT KLATEK: najwyżej `limit()` klatek na sekundę (0 = bez limitu, tylko na czas pomiaru karty).
// Na ekranie co N-ta klatka jak w grze (`FrameLimiter`). Chrome narzędzia woła rAF bez taktu ekranu, setki razy na klatkę: tam limit
// liczy czas, a przerwę odmierza budzik, żeby puste wywołania nie zajmowały procesora.
// Czysty moduł: rAF, budzik i zegar z zewnątrz (test na zegarze wirtualnym).
// ============================================================
import { FrameLimiter } from '../../src/render/frameLimiter.js';

/** Klatek na sekundę na stronie i w narzędziu. */
export const LIMIT_KLATEK = 60;
/** Odstęp rAF [ms] krótszy niż na jakimkolwiek ekranie: przeglądarka bez taktu. */
const BEZ_TAKTU_MS = 2;

/** `rysuj(t)` zwraca false, gdy pętla ma stanąć. */
export function petlaKlatek({ limit, rysuj, rAF, budzik, teraz }) {
  const L = new FrameLimiter({ fps: limit() }), klatka = () => rAF(petla);
  function petla(t) {
    L.setFps(limit());
    if (L.tick(t) && rysuj(t) === false) return;
    if (L.vsync && L.periodMs > 0 && L.periodMs < BEZ_TAKTU_MS) L.setVsync(false);
    const przerwa = L.waitMs(teraz());
    if (przerwa > 2) budzik(klatka, przerwa - 1); else klatka();
  }
  klatka();
  return L;
}
