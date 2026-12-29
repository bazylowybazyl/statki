// City builder — PODŁOGA BUDYNKU: jedyne miejsce, które mówi, na jakiej wysokości stoi dom na prawdziwym terenie. Biorą ją partie budynków,
// druk, place budowy, cokoły i granica kamery, więc nic nie rozjeżdża się na zboczu. Czysty JS, bez three i DOM.
import { odegnijZeSwiata, wygnijPunkt } from '../cityPlan/giecieBudynkow.js';
import { naScianie, punktProgu, rzutBudynku } from './osiedleGeometria.js';

/**
 * Dom osiedla z drogami stoi o tyle [m] nad gruntem. Każdy model ma pod sobą własną działkę: chodnik 0,14 m nad podłogą, rezydencja trawnik 0,12 m. Bez tego zapasu
 * zakrywał ją grunt strefy (plac 0,17, opaska do 0,168, podłoga tarasu 0,15), a tak wychodzi centymetr albo dwa nad chodnik osiedla (0,18).
 */
export const NAD_GRUNTEM = 0.06;
/** W dawnym układzie bez dróg opaska strefy leży do 0,22 m, więc biura, galerie i rezydencje stoją tam jeszcze wyżej. */
const NAD_OPASKA = 0.13, WLASNY_GRUNT = /^tn-(?:b[a-z]|hg|r[wp])-\d/;
const zDrogami = (b) => { const p = b.przedRez?.podloga ?? b.podloga; return p === 'ulica' || p === 'osiedle'; };
/** O ile [m] podłoga domu leży nad gruntem, na którym stoi. */
export const nadGruntem = (b) => (zDrogami(b) ? NAD_GRUNTEM : WLASNY_GRUNT.test(b.model || b.klocek) ? NAD_OPASKA : 0);
/**
 * Wysokość podłogi [m]. `b.podloga` mówi, z którego gruntu:
 *  'ulica' — przed drzwiami, przy chodniku ulicy; 'osiedle' — przed drzwiami, przy chodniku osiedla;
 *  'gora' — najwyższy grunt pod rzutem (taras na zboczu, bez wkopywania); bez pola albo 'srodek' — grunt pod środkiem (dawny układ i budowle).
 * `b.z` (liczba) wygrywa ze wszystkim. `wysokosc(x, y)` — grunt miasta. Dom na tarasie (`wysokosc.podlogi`: id → poziom gruntu, `tarasyOsiedla.js`)
 * stoi na jego poziomie: bywa on wyżej niż próg, gdy droga za domem leży wyżej albo mur z tyłu byłby za wysoki. Rezydencja (`przedRez` — jej dom sprzed
 * zamiany) przejmuje taras swojego domu.
 */
export function podlogaBudynku(b, wysokosc) {
  if (Number.isFinite(b.z)) return b.z;
  const L = wysokosc.podlogi?.get(b.id);
  if (L !== undefined) return L + nadGruntem(b);
  if (b.podloga === 'ulica' || b.podloga === 'osiedle') { const [x, y] = punktProgu(b); return wysokosc(x, y) + nadGruntem(b); }
  if (b.podloga === 'gora') {
    let z = wysokosc(b.x, b.y);
    for (const q of rzutBudynku(b, 12)) for (const [x, y] of q) z = Math.max(z, wysokosc(x, y));
    for (let strona = 0; strona < 4; strona++) { const p = naScianie(b, strona, 0); z = Math.max(z, wysokosc(p[0], p[1])); }
    return z + nadGruntem(b);
  }
  return wysokosc(b.x, b.y) + nadGruntem(b);
}

/** Schody do domu, który stoi wyżej niż chodnik [m]: od i do jakiej różnicy są, stopień (wysokość, głębokość), połowa podestu, szerokość biegu; na końcu chodnik na działce nad podłogą i chodnik nad gruntem. */
export const SCHODY = Object.freeze({ od: 0.25, do: 2.4, stopien: Object.freeze([0.17, 0.29]), podest: 1.15, bieg: 1.05, dzialka: 0.14, chodnik: 0.17 });
/**
 * Schody przy drzwiach w miejscu `xD` frontu: { k — w którą stronę schodzą (±1), H0 — różnica przy drzwiach, H — na końcu biegu, dl — długość od drzwi } albo null.
 * Idą w stronę, w którą chodnik się wznosi. `przed(x)` — o ile chodnik działki leży wyżej niż grunt przed frontem.
 */
export function schodyPrzyDrzwiach(xD, przed) {
  const H0 = przed(xD);
  if (!(H0 >= SCHODY.od && H0 < SCHODY.do)) return null;
  const [h, g] = SCHODY.stopien, k = przed(xD + 3) <= przed(xD - 3) ? 1 : -1, dl = (H) => SCHODY.podest + Math.ceil(H / h) * g;
  let H = H0;
  for (let i = 0; i < 3; i++) H = Math.max(h, Math.min(SCHODY.do, przed(xD + k * dl(H))));
  return { k, H0, H, dl: dl(H) };
}
/** Miejsca zajęte przez schody domów: czworokąty w świecie. `wejscia` — id → { drzwi } z sieci osiedla, `wysokosc` — grunt miasta. Rysuje je `cokoly3D.js`. */
export function schodyDomow(budynki, wejscia, wysokosc) {
  const out = [];
  for (const b of budynki) {
    const p = wejscia.get(b.id)?.drzwi;
    if (!p) continue;
    const c = Math.cos(b.obrot), s = Math.sin(b.obrot), kappa = b.luk?.kappa || 0, yF = b.luk?.yF || 0, [x, y] = odegnijZeSwiata(p.x, p.y, { x: b.x, y: b.y, obrot: b.obrot, kappa, yF });
    if (y > 0) continue;
    const front = -b.gl / 2, xD = Math.max(1.4 - b.dl / 2, Math.min(b.dl / 2 - 1.4, x)), z = podlogaBudynku(b, wysokosc) + SCHODY.dzialka - SCHODY.chodnik;
    const swiat = (u, v) => { const [bx, by] = kappa ? wygnijPunkt(u, v, kappa, yF) : [u, v]; return [b.x + bx * c - by * s, b.y + bx * s + by * c]; };
    const q = schodyPrzyDrzwiach(xD, (u) => z - wysokosc(...swiat(u, front - 1)));
    if (!q) continue;
    const u0 = q.k > 0 ? xD - SCHODY.podest : xD - q.dl, u1 = q.k > 0 ? xD + q.dl : xD + SCHODY.podest;
    out.push([swiat(u0, front - SCHODY.bieg), swiat(u1, front - SCHODY.bieg), swiat(u1, front), swiat(u0, front)]);
  }
  return out;
}
