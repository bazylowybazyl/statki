// PLATFORMA GRACZA (czyste): która płaszczka zestawu wiezie okręt i jak na niej leży. Wybór bierze się z wymiarów kadłuba i z opisu
// zestawu (statki wzorcowe leżące na swoich platformach), nie z nazw okrętów. Opis z koleją w mieście A (`zSiecia21`) ma też platformy Aquili i pancernika.
// Kadłub, który nie mieści się na żadnej płaszczce, jedzie na platformie Atlasa z początkiem modelu na osi toru. Większego od okna w pokładzie (`NAJWIEKSZY`)
// kolej nie wiezie wcale: `zaDuzy`, a klej odmawia zamówienia i mówi dlaczego.
//
// Małe płaszczki są z pasów bocznych, a te mają wierzch szyny 200 m wyżej niż pas główny: na osi platforma zjeżdża o tę różnicę
// (`pod`), żeby płynęła nad cewkami tak samo nisko jak duża.
const DUZA = 'atlas';
// Obrys z mapaWysokosci zaokrągla w górę i dodaje komórkę. Na wąskich kadłubach (Velox) 8% to mniej niż te dwa oczka po 4 m.
const zLuzem = (wymiar) => wymiar + Math.max(8, wymiar * .08);
/** [m] Długość i połowa szerokości największego kadłuba na kolei: klapa windy gracza ma ok. 1940 × 1040 m, a platforma Aquili zostawia w niej po 25 m na końcach (umowa, punkt 8). */
export const NAJWIEKSZY = Object.freeze({ dl: 1900, pol: 400 });

/** Kadłub w osiach modelu z danych okrętu: { dl, pol, dno } — długość, połowa szerokości, najniższy punkt [m]. */
export function kadlubOkretu(d) {
  const o = d?.obrys, c = d?.com;
  return o && c ? { dl: o.x1 - o.x0, pol: Math.max(Math.abs(o.y0 + c[1]), Math.abs(o.y1 + c[1])), dno: o.z0 + c[2] } : null;
}

/**
 * → { id, dl, pudlo, statek, polowa, pod, nad, zaDuzy }: `pod` — wysokość platformy względem osi toru, `nad` — okrętu (ujemne: niżej) [m],
 * `pudlo` — platforma w swoich osiach, `statek` — { lo, hi } kadłuba leżącego na niej w tych samych osiach.
 */
export function wybierzPlatforme(opis, kadlub = null) {
  const plyta = (n) => opis.czesci['platforma-' + n], pudlo = (n) => plyta(n).poziomy[0].prostokat, duza = opis.statki[DUZA], zaDuzy = !!kadlub && (kadlub.dl > NAJWIEKSZY.dl || kadlub.pol > NAJWIEKSZY.pol);
  let naj = null;
  if (kadlub && !zaDuzy) for (const n of Object.keys(opis.statki)) {
    const w = opis.statki[n], dl = w.hi[0] - w.lo[0], pol = Math.max(w.hi[1], -w.lo[1]), miejsce = dl + 2 * pol;      // długi i wąski statek ma jechać na wąskiej płaszczce, nie na pancerniku podobnej długości
    if (!plyta(n) || kadlub.dl > zLuzem(dl) || kadlub.pol > zLuzem(pol)) continue;
    if (!naj || miejsce < naj.miejsce) naj = { n, w, miejsce };
  }
  // Atlas leży na swojej platformie początkiem modelu na osi, tak samo kadłub bez własnego siodła
  const n = naj?.n ?? DUZA, siodlo = n !== DUZA, pod = siodlo ? pudlo(DUZA)[2] - pudlo(n)[2] : 0;
  return { id: 'platforma-' + n, dl: kadlub && !zaDuzy ? kadlub.dl : duza.hi[0] - duza.lo[0], pudlo: pudlo(n), statek: opis.statki[n], polowa: plyta(n).polowa, pod, nad: siodlo ? pod + naj.w.lo[2] - kadlub.dno : 0, zaDuzy };
}
