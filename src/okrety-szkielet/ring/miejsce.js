// WOLNE MIEJSCE PRZY RINGU (moduł czysty): okręt przywołany w biegu nie staje w ścianie ani w mieście. Pyta pole ringu o rząd kul wzdłuż kadłuba,
// jeszcze zanim okręt powstanie. Woła to worker przy dodawaniu okrętu i przy rozstawianiu flot; lustro dostaje gotowe miejsce z migawki.
const _p = { x: 0, y: 0, z: 0 };
/** Przesunięcia wzdłuż ringu [m], którymi szuka się miejsca, i najmniejszy luz kadłuba. */
const KROKI = Object.freeze([0, 600, -600, 1200, -1200, 1900, -1900, 2700, -2700, 3600, -3600, 4700, -4700, 6000, -6000, 8000, -8000]), LUZ = 40;

/** Czy kadłub modelu `d` w pozie (x, y, z — początek modelu, kurs) mieści się między ścianami z luzem `luz`. Z dala od ringu — tak. */
export function wolnePrzyRingu(ring, d, x, y, z, kurs, luz = LUZ) {
  _p.x = x; _p.y = y; _p.z = z; if (!ring._wPasie(_p, d.promien + 400)) return true;
  const ob = d.obrys, C = d.com, c = Math.cos(kurs), s = Math.sin(kurs), hy = (ob.y1 - ob.y0) / 2, hz = (ob.z1 - ob.z0) / 2, cy = (ob.y0 + ob.y1) / 2 + C[1], zs = z + (ob.z0 + ob.z1) / 2 + C[2];
  // trzy rzędy kul przykrywają pudło kadłuba; pole mówi najwyżej o 400 m, więc kule nie mogą być większe
  const r = Math.min(340, Math.sqrt(hy * hy / 9 + hz * hz)), n = Math.max(2, Math.ceil((ob.x1 - ob.x0) / (1.2 * r)));
  for (let i = 0; i < n; i++) for (let j = -1; j <= 1; j++) {
    const a = ob.x0 + C[0] + Math.min(r, (ob.x1 - ob.x0) / 2) * .6 + (ob.x1 - ob.x0 - Math.min(r, (ob.x1 - ob.x0) / 2) * 1.2) * i / (n - 1), b = cy + j * hy * 2 / 3;
    if (ring.odstepSwiat(x + c * a - s * b, y + s * a + c * b, zs) < r + luz) return false;
  }
  return true;
}

/**
 * Miejsce `m` { x, y, z, kurs } albo najbliższe wolne: najpierw wzdłuż ringu w tej samej odległości od osi kanału, potem na osi kanału. `zajete` — inne okręty
 * [{ x, y, z, r }], na które nowy nie może wejść. Gdy nic nie pasuje, zostaje miejsce z rozkazu: okręt wyjdzie ze ściany sam (`stan.js`, przepustki).
 */
export function miejscePrzyRingu(ring, d, m, zajete = []) {
  const kurs = +m.kurs || 0, x0 = +m.x || 0, y0 = +m.y || 0, z = +m.z || 0;
  if (wolnePrzyRingu(ring, d, x0, y0, z, kurs)) return m;
  const dx = x0 - ring.x, dy = y0 - ring.y, R = Math.sqrt(dx * dx + dy * dy), a0 = Math.atan2(dy, dx);
  for (const promien of [R, ring.r]) for (const s of KROKI) {
    const a = a0 - s / ring.r, x = ring.x + promien * Math.cos(a), y = ring.y + promien * Math.sin(a);
    if (zajete.some((q) => (x - q.x) ** 2 + (y - q.y) ** 2 + (z - q.z) ** 2 < (d.promien + q.r + 100) ** 2)) continue;
    // na osi kanału okręt długi staje wzdłuż niego, w tę stronę, w którą był zwrócony
    let k = kurs; if (promien === ring.r) { const os = a - Math.PI / 2; k = Math.cos(kurs - os) >= 0 ? os : os + Math.PI; }
    if (wolnePrzyRingu(ring, d, x, y, z, k)) return { ...m, x, y, z, kurs: k };
  }
  return m;
}
