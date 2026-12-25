// ============================================================
// NOWA GRA — KADRY MAPY UKŁADU (moduł czysty: bez three, DOM i okna): skąd pokazać cel, własny okręt i cały układ oraz lot kamery z okrętem.
// Poza kadru: { cel [km], odl, az, el }, osie i jednostki jak w `kamera.js`.
// ============================================================
import { przyCiele } from './dane.js';
import { TANGENS, miejscePrzebiegu, nowyRzut, oddaleniePrzebiegu, przebieg, zawin } from './kamera.js';

const PI = Math.PI, NAJDALEJ = 1.15e7;
/** Oddalenie kadru w promieniach ciała: pierścienie potrzebują więcej miejsca. */
const KADR = Object.freeze({ saturn: 8.8, uranus: 7.6 }), oddal = (c) => c.R * (KADR[c.id] || 5.4);
const gladko = (x) => { const e = x < 0 ? 0 : x > 1 ? 1 : x; return e * e * (3 - 2 * e); }, kat = (x, y) => Math.atan2(y, x), poza = (cel, odl, az, el) => ({ cel: [cel[0], cel[1], cel[2]], odl, az, el });

/** Cel podróży `c` (`CeleMapy`): planeta oświetlona z boku, ring wzdłuż obręczy, pierścienie z planetą w głębi, pas ze środka skał. `blisko` — część zwykłej odległości. */
export function widokCelu(M, K, c, blisko = 1) {
  const J = M.skala.ciala, b = M.poId[c.id];
  if (!b) {
    const D = c.dom;
    if (!D) return poza(c.p, 2900 * J, kat(c.p[0], c.p[1]) + 2.3, 0.16);
    const a = kat(c.p[0] - D.p[0], c.p[1] - D.p[1]);
    if (D.pierscienie) return poza([0, 1, 2].map((i) => c.p[i] + (D.p[i] - c.p[i]) * 0.35), 3.1 * D.R, a + PI - 0.5, 0.2);
    return poza(c.p, 5200 * J, a + PI / 2 + 0.62, 0.2);
  }
  const sl = kat(b.slonce[0], b.slonce[1]) + PI, x = sl + 1.08, y = sl - 1.08;
  return poza(b.p, oddal(b) * blisko, Math.abs(zawin(x - K.az)) < Math.abs(zawin(y - K.az)) ? x : y, b.id === 'saturn' ? 0.13 : 0.16);
}

/**
 * Własny okręt `ja` przy swojej planecie `b`: z tylu stron, z których go widać, ta, gdzie w kadrze jest też cel podróży `c`, a planeta ma ładny
 * cień. W pustce sam okręt.
 */
export function widokMoj(M, K, ja, c) {
  const b = przyCiele(M, ja); if (!b) return poza(ja, 9e4 * M.skala.ciala, K.az, 0.22);
  const odl = oddal(b) * 0.78, sl = kat(b.slonce[0], b.slonce[1]), a = kat(ja[0] - b.p[0], ja[1] - b.p[1]), tu = !c || c.id === b.id || c.dom === b, cc = tu ? 0 : kat(c.p[0] - b.p[0], c.p[1] - b.p[1]);
  const pol = Math.atan(TANGENS * K.W / K.H) * 0.86, kula = Math.asin(b.R / odl) + 0.035; let naj = sl + 1.2, nk = -1e9;
  for (let i = 0; i < 180; i++) {
    const k = i / 90 * PI, wj = Math.abs(zawin(k - a)), wc = Math.abs(zawin(k + PI - cc)), f = Math.abs(zawin(k - sl));
    const w = (wj < 1.72 ? 3 : -6 * (wj - 1.72)) + (tu ? 0 : wc > kula && wc < pol ? 2.6 : -Math.min(1.5, Math.abs(wc - (kula + pol) / 2))) - 1.5 * Math.abs(f - 1.15) - (f > 2.1 ? 2 : 0);
    if (w > nk) { nk = w; naj = k; }
  }
  return poza(b.p, odl, naj + PI, 0.17);
}

/**
 * Cały układ: obrót, przy którym planety i ich podpisy stoją najdalej od siebie, a żadna nie wpada pod kartę celu ani za skraj.
 * s — px na jednostkę projektu, mx — margines boczny [px].
 */
export function widokCalosci(M, K, s, mx) {
  const Z = M.zasieg, odl = Math.max(1.052 * Z / (TANGENS * Math.min(K.W / K.H, 2.6)), 1.413 * Z), cel = [0, -0.0394 * Z, 0], L = M.ciala.filter((c) => !c.matka), R = L.map(nowyRzut); let naj = K.az, nk = -1e12;
  for (let i = 0; i < 120; i++) {
    const az = i / 60 * PI; let w = -0.25 * Math.abs(zawin(az - K.az)); L.forEach((c, k) => K.rzutZ(c.p, cel, odl, az, 0.5, R[k]));
    R.forEach((a, k) => {
      if (a.x < mx + 50 * s || a.x > K.W - mx - 130 * s || a.y < 90 * s || a.y > K.H - 220 * s || (a.x > K.W - mx - 660 * s && a.y > K.H - 380 * s)) w -= 3;
      for (let j = 0; j < k; j++) w += Math.min(1, Math.max(Math.abs(a.x - R[j].x) / (130 * s), Math.abs(a.y - R[j].y) / (52 * s)));
    });
    if (w > nk) { nk = w; naj = az; }
  }
  return poza(cel, odl, naj, 0.5);
}

/** Najbliżej i najdalej kółkiem [km]: do okolicy okrętu albo portu, a gdy środkiem kadru jest ciało, prawie do jego powierzchni. */
export function graniceKolka(M, K) { const b = przyCiele(M, K.cel); return [b && Math.hypot(K.cel[0] - b.p[0], K.cel[1] - b.p[1], K.cel[2] - b.p[2]) < 0.5 * b.R ? 1.55 * b.R : 700 * M.skala.ciala, NAJDALEJ * M.skala.orbity]; }

/** Ile kilometrów od środka kadru sięga obraz w bok (klamra linijki); na bardzo szerokim ekranie nie więcej niż na 21:9. */
export const zasiegKadru = (K) => K.dal * TANGENS * Math.min(K.W / K.H, 2.4);

/**
 * PODRÓŻ: kamera leci razem z okrętem. Jaka część trasy jest za nim (0…1), takie jest miejsce na krzywej oddalenia, więc planeta startu maleje, a
 * cel rośnie bez względu na to, jak okręt przyspiesza i ile razy po drodze staje. `poza` jest jedna, przepisywana co klatkę.
 */
export class KadrPodrozy {
  constructor() { this.poza = poza([0, 0, 0], 1, 0, 0); this.kolko = 1; this.reka = false; }
  /** id — dokąd, od — okręt na starcie [km], cel — kadr celu (`widokCelu`), odl — oddalenie na starcie, az, el — skąd kamera patrzy teraz, koniec — ostatni punkt trasy [km]. */
  zacznij(id, od, cel, odl, az, el, koniec) {
    this.id = id; this.cel = cel; this.az = az; this.el = el; this.kolko = 1; this.reka = false; this.P = przebieg(Math.hypot(cel.cel[0] - od[0], cel.cel[1] - od[1], cel.cel[2] - od[2]), odl, cel.odl);
    this.stop = Math.hypot(koniec[0] - cel.cel[0], koniec[1] - cel.cel[1], koniec[2] - cel.cel[2]);
  }
  /** Poza dla okrętu w `ja`, za którym jest część `u` trasy. W drugiej połowie lotu środek kadru przechodzi z okrętu na planetę. */
  krok(u, ja) {
    const p = this.poza, C = this.cel, k = miejscePrzebiegu(this.P, u), x = C.cel[0] - ja[0], y = C.cel[1] - ja[1], z = C.cel[2] - ja[2], q = Math.min(1, this.stop * gladko(2 * k - 1) / (Math.sqrt(x * x + y * y + z * z) || 1));
    p.cel[0] = ja[0] + x * q; p.cel[1] = ja[1] + y * q; p.cel[2] = ja[2] + z * q; p.odl = oddaleniePrzebiegu(this.P, k) * this.kolko;
    if (!this.reka) { const e = gladko(k); p.az = this.az + zawin(C.az - this.az) * e; p.el = this.el + (C.el - this.el) * e; }
    return p;
  }
}
