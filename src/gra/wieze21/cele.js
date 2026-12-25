// CELE WIEŻ (czyste, bez three i DOM): wrogie okręty z lustra fizyki w osiach ringu, w kształcie, który czyta `src/game/wieze21/stan.js`.
// Wróg to okręt, który interfejs pokazuje jako wrogi (`stronaInterfejsu`). Okrętu gracza i sojuszników nie ma na tej liście nigdy, więc żadna wieża na nie nie spojrzy.
import { LICZB_CELU, jestCelem21 } from '../../game/wieze21/stan.js';
import { stronaInterfejsu } from '../interfejs/encje.js';

export const MAX_CELOW = 64;
export const buforCelow = () => new Float64Array(MAX_CELOW * LICZB_CELU);
/** Z tylu metrów od środka kanału liczą się okręty: największy zasięg kuli z zapasem na namierzanie z wyprzedzeniem. */
const DALEKO = 60000;

/**
 * `okrety` — lustro fizyki, `gracz` — okręt gracza, `o` — orbita, `S` — środek ringu w scenie, `u` — początek fizyki w scenie { X, Y } → ile celów w `wy`.
 * Prędkość wzdłuż ringu jest liczona na jego osi (droga `s`). Waga skraca drogę do celu: przy podobnej odległości kula woli większy okręt.
 */
export function zbierzCele(okrety, gracz, o, S, u, wy) {
  let n = 0;
  for (let i = 0; i < okrety.length && n < MAX_CELOW; i++) {
    const ok = okrety[i]; if (ok === gracz || !jestCelem21(stronaInterfejsu(ok.strona, ok.d.klucz), ok.dzialajacy !== false && ok.zniszczony !== true)) continue;
    const b = ok.model.bodies[0], x = u.X + b.pos.x - S.x, y = u.Y + b.pos.y - S.y, z = b.pos.z, R = Math.sqrt(x * x + y * y), bok = R - o.r; if (bok > DALEKO || bok < -DALEKO || z > DALEKO || z < -DALEKO) continue;
    const c = x / R, d = y / R; let s = (o.kat - Math.atan2(y, x)) * o.r; s -= o.obwod * Math.floor(s / o.obwod + .5);
    const j = n++ * LICZB_CELU; wy[j] = ok.id; wy[j + 1] = s; wy[j + 2] = bok; wy[j + 3] = z; wy[j + 4] = (b.vel.x * d - b.vel.y * c) * o.r / R; wy[j + 5] = b.vel.x * c + b.vel.y * d; wy[j + 6] = b.vel.z; wy[j + 7] = Math.min(2, .6 + .0004 * (ok.d.promien || 500));
  }
  return n;
}
/** Droga oka po ringu [m, −pół…pół obwodu]. */
export function drogaOka(o, S, x, y) { const s = (o.kat - Math.atan2(y - S.y, x - S.x)) * o.r; return s - o.obwod * Math.floor(s / o.obwod + .5); }
