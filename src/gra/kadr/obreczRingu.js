// SZEROKI RING TERRA NOVY DLA KAMERY (czyste: bez three, DOM i okna). Mówi, ile metrów jest z punktu do lądu, pleców, spodu i konstrukcji ringu
// oraz gdzie od strony Ziemi kończy się port. Te same dane co grunt pod kadłubem w rdzeniu (`src/okrety-szkielet/ring/gruntLadu.js`).
//
//   const P = utworzObrecz({ x, y, ladRingu }, orbita);   raz; x, y — środek ringu w scenie (Y na północ)
//   P.grunt(X, Y, z)      metry od powierzchni ringu, w bryle ujemne; bez wczytanej mapy lądu Infinity
//   P.konstrukcja(X, Y, z) metry od klamer, dolnej ściany i maszyn na plecach (30 km i więcej — daleko)
//   P.brzeg(X, Y)         tyle metrów od osi kanału ku Ziemi sięga tu port: kadłub 6,4 km, a na wyspach miasto
import { utworzLad } from '../../game/ringSzeroki/teren.js';
import { jestMapaLadu } from '../../game/ringSzeroki/mapa.js';
import { DOL, LICO, PLECY } from '../../game/ringSzeroki/wymiary.js';
import { GRODZ_Z } from '../../game/ringSzeroki/konstrukcja.js';
import { poleKonstrukcji } from '../../game/ringSzeroki/konstrukcjaZderzenia.js';
import { glebiaWyspy21 } from '../../game/ringStocznia/wyspy21.js';
import { PLAN_TN } from '../../game/ringStocznia/dzielnice21.js';

/** Kadłub portu między wyspami [m od osi kanału]. */
export const KADLUB_PORTU = 6400;

export function utworzObrecz(k, orbita = null) {
  const L = utworzLad(k), K = poleKonstrukcji(k.ladRingu), r = L.r, luk = new Float64Array(1), q = {}, Q = new Float64Array(4);
  const naLuk = (X, Y) => { const a = L.kat - Math.atan2(Y, X); return r * (a - 2 * Math.PI * Math.round(a / (2 * Math.PI))); };
  return {
    r, k,
    grunt(x, y, z) {
      if (!jestMapaLadu()) return Infinity;
      const X = x - k.x, Y = y - k.y, bok = Math.sqrt(X * X + Y * Y) - r; luk[0] = naLuk(X, Y);
      const p = L.przekrojT(luk), d = z - DOL; L.q[0] = Math.max(0, Math.min(d, p.do)); L.probkaT(p, q, 0);
      return Math.max(LICO - q.h - bok, bok - PLECY, GRODZ_Z - z, d - p.do);
    },
    konstrukcja(x, y, z) {
      const X = x - k.x, Y = y - k.y, bok = Math.sqrt(X * X + Y * Y) - r;
      if (bok < -54000 || bok > 32000 || z > 14000 || z < -168000) return Infinity;      // pudło klamer: tuż za nim pole oddaje odległość od pudła, a tam nic nie stoi
      Q[0] = naLuk(X, Y); Q[1] = bok; Q[2] = z; K.odstepT(Q); return Q[3];
    },
    brzeg(x, y) { return orbita ? Math.max(KADLUB_PORTU, glebiaWyspy21(orbita, naLuk(x - k.x, y - k.y)) - PLAN_TN.brzeg) : KADLUB_PORTU; }
  };
}
