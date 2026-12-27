// Próba szerokości Terra Novy. Ten sam punkt dla startu, podróży i kadru w grze.
import { lukBramy21 } from '../../game/ringStocznia/bramy21.js';
import { BOK_KOSMOS, kierunekRingu } from '../../game/ringSzeroki/wymiary.js';

/** Punkt panoramy w układzie SCENY. Przy pochyleniu 40° i polu 50° kadr na pokładzie rozciąga się od
 * z · tan(15°) do z · tan(65°). Zostawiamy dół na przyrządy, a za górskim brzegiem miejsce na Ziemię.
 * Cała droga stąd do punktu przed bramą G0001 leży po zewnętrznej stronie nabrzeży. */
export function panoramaRingu(srodek, o) {
  const P = o?.proba;
  if (P?.ksztalt !== 'plaski' || P.przylot === 'brama') return null;
  const a = o.kat - lukBramy21(o, 0) / o.r;
  const z = Math.round(P.szerokosc * 1.12), r = o.r + BOK_KOSMOS + 0.46 * z;
  return { x: srodek.x + r * Math.cos(a), y: srodek.y + r * Math.sin(a), z, kurs: a - Math.PI };
}

/** Współrzędne GRY (Y w dół), kurs w osiach lotu. W próbie pionowej okręt leci stycznie do obręczy,
 * równolegle do równika. Kierunek styczny nie zmienia się przy obrocie pionu w żadną stronę. */
export function przylotRingu(ringTN) {
  const { proba: P, port, plan: { srodek, slonce, orbita } } = ringTN;
  const pion = kierunekRingu(P);
  if (pion) {
    // Na zewnątrz w kadrze startu przy 150 km wypada osada nad wodą (domyślne ziarno).
    const dzien = pion > 0 ? 56.11 : 98;
    const a = Math.atan2(slonce.y - srodek.y, slonce.x - srodek.x) - (P.start === 'noc' ? Math.PI : dzien * Math.PI / 180);
    const r = orbita.r + pion * 6000;
    const kurs = a + (Math.cos(a) >= 0 ? Math.PI / 2 : -Math.PI / 2);
    return { x: srodek.x + r * Math.cos(a), y: -(srodek.y + r * Math.sin(a)), z: 0, kurs };
  }
  const p = panoramaRingu(srodek, orbita);
  return p ? { ...p, y: -p.y } : { ...port, z: 0 };
}
