// Próba ringu Terra Novy. Z zewnątrz działa zwykła kula ringZew. Jeśli okręt leci spod obręczy
// (albo właśnie tam ma dotrzeć), sprawdzamy każdy odcinek podróży względem bryły lądu.
import { BOK_KOSMOS, BOK_LADU, kierunekRingu } from '../../game/ringSzeroki/wymiary.js';
import { wejscieWDysk } from './dysk.js';

const XY = { n: [0, 0, 1], e1: [1, 0, 0], e2: [0, 1, 0] };

/** Czy odcinek wchodzi w obwiednię lądu z zapasem. Wierzch walca w środku ma niższe wzgórza niż
 * oba górskie brzegi, więc dolot 6 km nad lądem nie ląduje w obwiedni. */
export function przecinaLadRingu(a, b, k) {
  const P = k.probaRingu, r = P.r, s = P.szerokosc;
  const x = a.x - k.x, y = a.y - k.y, z = (a.z || 0) - (k.z || 0);
  const dx = b.x - a.x, dy = b.y - a.y, dz = (b.z || 0) - (a.z || 0);
  if (P.ksztalt === 'plaski') {
    return wejscieWDysk(XY, x, y, z, dx, dy, dz, 10000, r + BOK_KOSMOS - s - 1800, r + BOK_LADU + 1600, 1) < Infinity;
  }
  const pol = s / 2 + 1800, pas = (pol - s / 6) / 2;
  const naZewnatrz = kierunekRingu(P) > 0;
  const rMin = r - (naZewnatrz ? 8000 : 4500), rMax = r + (naZewnatrz ? 4500 : 8000);
  const gory = naZewnatrz ? r : r - 10000;
  return wejscieWDysk(XY, x, y, z, dx, dy, dz, pol, rMin, rMax, 1) < Infinity
    || wejscieWDysk(XY, x, y, z - pol + pas, dx, dy, dz, pas, gory, gory + 10000, 1) < Infinity
    || wejscieWDysk(XY, x, y, z + pol - pas, dx, dy, dz, pas, gory, gory + 10000, 1) < Infinity;
}

// Droga od wewnętrznego końca trasy za krawędź ringu. Najpierw po tej samej stronie lądu ponad jego brzeg,
// następnie na zewnątrz. Zapas uwzględnia ślizg wyjścia i ponowne planowanie od faktycznego miejsca zatrzymania.
function wyjscie(p, k) {
  const x = p.x - k.x, y = p.y - k.y, z = (p.z || 0) - (k.z || 0);
  const d = Math.sqrt(x*x + y*y), P = k.probaRingu, r = P.r;
  if (d*d + z*z > k.ringZew ** 2) return [];
  const c = d ? x/d : 1, s = d ? y/d : 0, znak = z < 0 ? -1 : 1;
  const punkt = (b, h) => ({ x: k.x + c*b, y: k.y + s*b, z: (k.z || 0) + znak*h });
  const pion = kierunekRingu(P), nad = (pion ? P.szerokosc / 2 : 10000) + 60000;
  const trasa = [];
  const koniec = punkt(r + 90000, Math.max(Math.abs(z), nad));
  if (Math.abs(z) < nad - 3000 && d < r) {
    // Po wewnętrznej stronie walca najpierw odchodzimy ku Ziemi. Płaski prowadzi wprost w górę lub w dół.
    const skraj = punkt(pion ? Math.min(d, r - 80000) : d, nad);
    // Tuż u podnóża gór nawet taki skos jest za płytki. Najpierw nabieramy wysokości w miejscu.
    if (pion && przecinaLadRingu(p, skraj, k)) trasa.push(punkt(r - 30000, Math.abs(z)));
    trasa.push(skraj);
  } else if (pion > 0 && przecinaLadRingu(p, koniec, k)) {
    trasa.push(punkt(r + 30000, Math.abs(z)));
  }
  trasa.push(koniec);
  return trasa;
}

export function ominLadRingu(a, b, k, planuj) {
  const trasa = planuj(a, b);
  let p = a;
  for (const q of trasa) {
    if (przecinaLadRingu(p, q, k)) {
      const out = [];
      let od = a;
      // Środkowa część omija całą obręcz (ringZew). Każdy odcinek nadal omija inne ciała i okręty.
      for (const doPunktu of wyjscie(a, k).concat(wyjscie(b, k).reverse(), b)) {
        out.push(...planuj(od, doPunktu));
        od = doPunktu;
      }
      return out;
    }
    p = q;
  }
  return trasa;
}
