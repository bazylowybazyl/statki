// PALMA NOVA — KAMERA W ZAPADLISKU (czyste). Poniżej pokładu zwykły kadr ringu gaśnie i kamera wraca do widoku z góry, a tu dach byłby
// między nią a okrętem. Kamera idzie więc za rufą także przy zawracaniu nad wodą, a ramię skraca się do muru za plecami: mury mają tylko
// lico od środka, więc oko za nimi widziałoby miasto od spodu. Woła `rozpoznajRing` (`stocznia/kadrRingu.js`).
const _p = { x: 0, g: 0, h: 0 }, _q = { x: 0, y: 0, z: 0, kurs: 0 }, gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Najdłuższe i najkrótsze ramię [m], krok szukania muru, odstęp oka od muru; ściana kanału po stronie kosmosu (g). */
const RAMIE = Object.freeze({ dal: 3400, blisko: 1000, krok: 100, odstep: 160, kosmos: -3600 });

/** Ile metrów za rufą (kierunek w planie `dx`, `dg`) jest wolne na wysokości `h`: do pierwszej półki wyższej niż oko albo do ściany kanału. */
export function wolneZaRufa(uklad, x, g, h, dx, dg) {
  const P = uklad.dane.zapadlisko.pietra;
  let mur = 1;
  for (let k = P.length - 1; k > 0; k--) if (P[k - 1][1] > h) { mur = P[k][0]; break; }
  for (let d = RAMIE.krok; d <= RAMIE.dal; d += RAMIE.krok) {
    const gg = g - dg * d;
    if (gg < RAMIE.kosmos || (gg > -620 && h < uklad.dane.bulwar && uklad.promienZapadu(x - dx * d, gg) > mur)) return Math.max(RAMIE.blisko, d - RAMIE.krok - RAMIE.odstep);
  }
  return RAMIE.dal;
}

/** Ustawia pola kadru ringu `r` dla okrętu względem środka ringu (dx, dy, z); false — okręt nie jest w Zapadlisku. */
export function kadrZapadliska(r, uklad, dx, dy, z, kurs) {
  const p = uklad.naPlan(dx, dy, z, _p);
  if (p.x < 6000 || p.x > 13800 || p.g < -1500 || p.g > 3600) return false;
  const q = uklad.promienZapadu(p.x, p.g), glebiej = gladko((-150 - p.h) / 700), wOtworze = gladko((p.g + 1500) / 700) * gladko((1.06 - q) / .12), w = glebiej * wOtworze;
  if (w < .001) return false;
  if (w < .5 && z > -2250) return false;      // do połowy przejścia prowadzi kadr kanału
  // kurs sceny → plan: 0 w kierunku lotu, dodatnio ku planecie
  const wPlanie = uklad.naRing(p.x, p.g, p.h, _q).kurs - kurs, wolne = wolneZaRufa(uklad, p.x, p.g, p.h + 420, Math.cos(wPlanie), Math.sin(wPlanie));
  r.sila = 1; r.ciasno = 1; r.kierunek = kurs - Math.PI / 2; r.strop = 1100 - (z + 419);
  // Ograniczenie ramienia przy ścianie z rigu ringu (`stepCameraRigRing`): normalna prosto za rufą, miejsce równe wolnej drodze.
  if (wolne < RAMIE.dal) { r.sciana = 1; r.normalna = kurs; r.bok = 0; r.polowa = wolne + 180; }
  return true;
}
