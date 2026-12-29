// STOCZNIA WOJSKOWA TWARDA DLA OKRĘTÓW, POCISKÓW I AI (czyste, bez alokacji w pytaniu): kawałek pola ścian ringu, ta sama umowa co `dworce21.js`. Kształty niesie `stocznia21.bin`
// (`node scripts/stocznia-w-gry.mjs zderzenia`): gniazda pirsu drobno, reszta w kawałkach wzdłuż obwodu. Dno basenu i ściany są w tym samym polu, a pusty basen wycina z kadłuba ringu `wnetrza21.js`.
// Okręt startowy i uchwyty należą do doku (`src/okrety-szkielet/dok/`), więc nie ma ich tutaj. Miejsce w pytaniu: [luk od R01, bok od osi kanału, z].
import { PYT, pytajCegly } from '../ringStocznia/bryly21/cegly21.js';
import { PEWNE_MIASTA, RODZAJ_MIASTA21 } from '../ringStocznia/bryly21/miasto21.js';
import { STOCZNIA_W } from './stocznia.js';

const { round, sqrt } = Math;

/** `dane` — `odczytajCegly(bajty)`. Pole leży w układzie zgiętym po obręczy, tak jak siatka obrazu: X = (r + b) · sin, Y = (r + b) · cos − r. */
export function utworzStocznieWojskowa({ orbita: o, dane }) {
  const P = Object.values(dane.pola), G = new Float64Array(3), D = PEWNE_MIASTA, r = o.r, obwod = o.obwod, s0 = STOCZNIA_W.s, p0 = Math.min(...P.map((p) => p.x0)) - D, p1 = Math.max(...P.map((p) => p.x1)) + D, b0 = Math.min(...P.map((p) => p.y0)), b1 = Math.max(...P.map((p) => p.y1)), z0 = Math.min(...P.map((p) => p.z0)), z1 = Math.max(...P.map((p) => p.z1));
  const przelicz = (luk) => { const x = luk - s0; return x - round(x / obwod) * obwod; };
  return {
    pas: Object.freeze({ bokOd: b0, bokDo: b1, zOd: z0, zDo: z1 }),
    zbierz(Q) {
      const bok = Q[1], z = Q[2], x = przelicz(Q[0]); if (x < p0 || x > p1 || bok < b0 - D || bok > b1 + D || z < z0 - D || z > z1 + D) return;
      // przy ±13 km od środka szereg do trzeciej potęgi myli się o ułamki milimetra
      const k = x / r, si = k * (1 - k * k / 6), co = 1 - k * k / 2, X = (r + bok) * si, Y = bok - (r + bok) * k * k / 2;
      for (let i = 0; i < P.length; i++) {
        const p = P[i], naj = Q[3], ox = X < p.x0 ? p.x0 - X : X > p.x1 ? X - p.x1 : 0, oy = Y < p.y0 ? p.y0 - Y : Y > p.y1 ? Y - p.y1 : 0, oz = z < p.z0 ? p.z0 - z : z > p.z1 ? z - p.z1 : 0, o2 = ox * ox + oy * oy + oz * oz; if (o2 > 0 && (naj <= 0 || o2 >= naj * naj)) continue;
        PYT[0] = X; PYT[1] = Y; PYT[2] = z; pytajCegly(p, G); const d = PYT[3]; if (d >= Q[3]) continue; const gx = G[0] * co - G[1] * si, gy = G[0] * si + G[1] * co, l = sqrt(gx * gx + gy * gy + G[2] * G[2]), n = l > 1e-9 ? 1 / l : 0;
        Q[3] = d; Q[4] = gx * n; Q[5] = gy * n; Q[6] = G[2] * n; Q[7] = RODZAJ_MIASTA21.stocznia;
      }
    },
    wPoblizu(luk, bok, z) { const x = przelicz(luk); return x > p0 && x < p1 && bok > b0 - D && bok < b1 + D && z > z0 - D && z < z1 + D; }
  };
}
