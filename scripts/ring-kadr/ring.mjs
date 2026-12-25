// UKŁAD RINGU DO MIARY KADRU, taki jak w grze: Ziemia w dużym układzie (świat domyślny) albo Planeta 21, z przerwą na tor, dworcami i Palma Novą.
// Bez karty i bez Chrome. Osie: `s` [m] po łuku od R01 w kierunku lotu, `bok` [m] od osi kanału (+ kosmos, − miasto), `z` [m] jak w grze.
import { zbudujDuzyUklad } from '../../src/gra/duzyUklad.js';
import { zbudujUklad } from '../../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../../src/gra/stocznia/stanStoczni.js';
import { ukladStoczni } from '../../src/game/ringStocznia/ukladStoczni.js';
import { rozwiniecie21 } from '../../src/game/ringStocznia/dzielnice21.js';
import { ustawPrzerwe21 } from '../../src/game/tor21/przerwa21.js';
import { utworzTrase21 } from '../../src/game/tor21/trasa21.js';
import { dworce21 } from '../../src/game/dworzec21/miejsca21.js';
import { utworzUkladB } from '../../src/game/miastoB/uklad.js';
import { ustawMiastoB } from '../../src/game/miastoB/wyciecia21.js';
import { LotMiasta, odczytajBryly } from '../../src/game/miastoB/lot.js';
import { bajtyBryl, daneMiasta } from '../../tests/helpers/miastoB.mjs';
import { stanowiskaR01 } from '../../src/okrety-szkielet/dok/stanowiska.js';

const PAMIEC = new Map();
/** `planeta`: 'ziemia' | '21'. Układ jest stały, więc drugi raz przychodzi z pamięci. */
export function ringMiary(planeta = 'ziemia') {
  if (PAMIEC.has(planeta)) return PAMIEC.get(planeta);
  let mapa; if (planeta === '21') { mapa = zbudujUklad(); dodajPlanete(mapa, 5675000, 'ring'); } else mapa = zbudujDuzyUklad();
  const we = wejscieStoczni(mapa, [], 'C'), D = daneMiasta(true); ustawPrzerwe21(we.orbita);
  const B = utworzUkladB({ orbita: we.orbita, ...D }); ustawMiastoB(we.orbita, B, { bastiony: true });
  const bryly = odczytajBryly(bajtyBryl()); B.bryly = bryly;      // tak samo wiesza je `stanMiasta.js`
  const uklad = ukladStoczni(we), o = uklad.droga.orbita, S = uklad.srodekRingu; B.wScenie(S, uklad.poczatek ?? { x: 0, y: 0 });
  const pole = Object.create(LotMiasta.prototype); pole.bryly = bryly;
  const R = {
    planeta, mapa, uklad, o, S, B, u21: rozwiniecie21(o), dworce: dworce21(o), trasa: utworzTrase21(o, { rozjazdy: true }), doki: stanowiskaR01(uklad.punkty.porty.find((p) => p.id === 'R01')),
    /** Początek fizyki, jak w grze blisko miejsca startu: kamera ma dostawać małe liczby i duże przesunięcie. */
    u: { X: S.x + o.r * .3, Y: S.y + o.r * .8 },
    /** [m] do najbliższej budowli Palma Nova w planie. */
    doBryly: (x, g, h) => pole.doBryly(x, g, h),
    /** Punkt sceny → wy { s, bok }. */
    naLuk(X, Y, wy) { const x = X - S.x, y = Y - S.y; let a = o.kat - Math.atan2(y, x); a -= 2 * Math.PI * Math.round(a / (2 * Math.PI)); wy.s = a * o.r; wy.bok = Math.sqrt(x * x + y * y) - o.r; return wy; },
    /** Łuk i bok → scena; `kurs` — kierunek lotu w tym miejscu. */
    naScene(s, bok, z, wy) { const a = o.kat - s / o.r, r = o.r + bok; wy.x = S.x + r * Math.cos(a); wy.y = S.y + r * Math.sin(a); wy.z = z; wy.kurs = a - Math.PI / 2; return wy; }
  };
  PAMIEC.set(planeta, R);
  return R;
}
