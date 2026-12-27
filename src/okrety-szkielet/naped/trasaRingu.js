// Trasa przez sąsiedztwo Terra Novy. Z daleka wystarczy kula ringZew.
// Bliżej badamy każdy odcinek względem portu, grzbietów i właściwej obręczy.
import { DOL, GORA, LICO, PLECY } from '../../game/ringSzeroki/wymiary.js';
import { wejscieWDysk } from './dysk.js';

const XY = { n: [0, 0, 1], e1: [1, 0, 0], e2: [0, 1, 0] };

// Obwiednie wspólne dla AI, wezwania, ręcznego hipercruise i planu podróży.
// W środku doliny zostaje przestrzeń na wylot znad samego lądu.
export const PASY_LADU = [
  { dol: DOL, gora: GORA, od: LICO - 3000 },
  { dol: DOL, gora: DOL + 44000, od: LICO - 8200 },
  { dol: GORA - 30000, gora: GORA, od: LICO - 8200 }
];

/** Pierwsze wejście w ląd na odcinku lub promieniu. Współrzędne liczone względem Ziemi. */
export function doLaduRingu(k, x, y, z, dx, dy, dz, luz, tMax, port = false) {
  const r = k.ladRingu.r, P = k.plyta;
  let t = Infinity;
  for (let i = 0; i < PASY_LADU.length; i++) {
    const p = PASY_LADU[i];
    t = Math.min(t, wejscieWDysk(XY, x, y, z - (p.gora + p.dol)/2, dx, dy, dz,
      (p.gora - p.dol)/2 + luz, r + p.od - luz, r + PLECY + luz, tMax));
  }
  if (port && P) t = Math.min(t, wejscieWDysk(XY, x, y, z - (P.gora + P.dol)/2, dx, dy, dz,
    (P.gora - P.dol)/2 + luz, P.od - luz, P.dokad + luz, tMax));
  return t;
}

export function przecinaLadRingu(a, b, k) {
  return doLaduRingu(k, a.x - k.x, a.y - k.y, (a.z || 0) - (k.z || 0),
    b.x - a.x, b.y - a.y, (b.z || 0) - (a.z || 0), 1400, 1, true) < Infinity;
}

// Droga od wewnętrznego końca trasy za bliższą krawędź. Zapas uwzględnia ślizg po skoku
// i ponowne planowanie od faktycznego miejsca zatrzymania.
function wyjscie(p, k) {
  const x = p.x - k.x, y = p.y - k.y, z = (p.z || 0) - (k.z || 0);
  const d = Math.sqrt(x*x + y*y), r = k.ladRingu.r;
  if (d*d + z*z > k.ringZew ** 2) return [];
  const c = d ? x/d : 1, s = d ? y/d : 0;
  const punkt = (b, h) => ({ x: k.x + c*b, y: k.y + s*b, z: (k.z || 0) + h });
  const trasa = [];
  if (z >= 15000 || z <= DOL - 5000) return [punkt(r + 90000, z)];
  // Najpierw wyjdź poza górską krawędź i wystające wyspy portu po własnej stronie ringu.
  const h = z < DOL / 2 ? DOL - 60000 : 70000;
  const strona = d < r + (LICO + PLECY) / 2 ? -1 : 1;
  const skraj = punkt(strona < 0 ? Math.min(d, r - 80000) : r + 90000, h);
  // Na skosach dolnego pancerza (profilKadluba21) okręt może być wyżej niż styk
  // z lądem, a nadal pod półką. Wycofujemy się wzdłuż spodu, zanim zaczniemy nabierać wysokości.
  const podBurta = (d > r + PLECY && z < -2540) || (d < r + LICO && z < -2050);
  if (!podBurta && z >= GORA && d >= k.plyta.od && d <= k.plyta.dokad) {
    // Okręt startujący wewnątrz portu mija go górą. Ściany sprawdza automat.
    trasa.push(punkt(d, h));
  } else {
    if (przecinaLadRingu(p, skraj, k)) trasa.push(punkt(r + strona*45000, z));
    trasa.push(skraj);
    if (strona > 0) return trasa;
  }
  trasa.push(punkt(r + 90000, h));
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
