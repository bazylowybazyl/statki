// PLATFORMA GRACZA (czyste): która płaszczka zestawu wiezie okręt i jak na niej leży. Wybór bierze się z wymiarów kadłuba i z opisu
// zestawu (`tor21.json`: statki wzorcowe leżące na swoich platformach), nie z nazw okrętów. Kadłub, który nie mieści się na żadnej
// małej płaszczce, jedzie na platformie Atlasa z początkiem modelu na osi toru.
//
// Małe płaszczki są z pasów bocznych, a te mają wierzch szyny 200 m wyżej niż pas główny: na osi platforma zjeżdża o tę różnicę
// (`pod`), żeby płynęła nad cewkami tak samo nisko jak duża.
const DUZA = 'atlas', LUZ = 1.08;      // zapas na obrys okrętu zaokrąglony w górę do komórki mapy (8 m)

/** Kadłub w osiach modelu z danych okrętu: { dl, pol, dno } — długość, połowa szerokości, najniższy punkt [m]. */
export function kadlubOkretu(d) {
  const o = d?.obrys, c = d?.com;
  return o && c ? { dl: o.x1 - o.x0, pol: Math.max(Math.abs(o.y0 + c[1]), Math.abs(o.y1 + c[1])), dno: o.z0 + c[2] } : null;
}

/**
 * → { id, dl, pudlo, statek, polowa, pod, nad }: `pod` — wysokość platformy względem osi toru, `nad` — okrętu (ujemne: niżej) [m],
 * `pudlo` — platforma w swoich osiach, `statek` — { lo, hi } kadłuba leżącego na niej w tych samych osiach.
 */
export function wybierzPlatforme(opis, kadlub = null) {
  const plyta = (n) => opis.czesci['platforma-' + n], pudlo = (n) => plyta(n).poziomy[0].prostokat, duza = opis.statki[DUZA];
  let naj = null;
  if (kadlub) for (const n of Object.keys(opis.statki)) {
    const w = opis.statki[n], dl = w.hi[0] - w.lo[0];
    if (n === DUZA || !plyta(n) || kadlub.dl > dl * LUZ || kadlub.pol > Math.max(w.hi[1], -w.lo[1]) * LUZ) continue;
    if (!naj || dl < naj.dl) naj = { n, w, dl };
  }
  const n = naj?.n ?? DUZA, pod = naj ? pudlo(DUZA)[2] - pudlo(n)[2] : 0;
  return { id: 'platforma-' + n, dl: kadlub?.dl ?? duza.hi[0] - duza.lo[0], pudlo: pudlo(n), statek: opis.statki[n], polowa: plyta(n).polowa, pod, nad: naj ? pod + naj.w.lo[2] - kadlub.dno : 0 };
}
