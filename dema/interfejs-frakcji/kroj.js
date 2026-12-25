// NAPISY KROJEM GRY jako SVG: te same litery co na ekranach ringu (src/3d/propaganda/kroj.js), więc interfejs i świat mówią jednym pismem.
import { STYLE_KROJU, odcinkiZnaku, ulozNapis } from '/src/3d/propaganda/kroj.js';

/** Odmiany: `dumny`, `lekki` (Terra Nova), `ostry` (Mars), `szablon` (złomiarze: litery z przerwami jak malowane przez szablon). */
export const ODMIANY = Object.freeze({ ...STYLE_KROJU, cienki: Object.freeze({ gr: .062, szer: 1.04, r: .3, odstep: .34 }), waski: Object.freeze({ gr: .16, szer: .66, r: .05, odstep: .17 }), szablon: Object.freeze({ gr: .19, szer: .84, r: .04, odstep: .2 }) });
const pam = new Map(), z = (v) => +v.toFixed(4);

/** Ścieżki napisu: { d — wersaliki (ucinane do wysokości), znaki — kreski nad i pod literą, szer }. */
export function sciezkiNapisu(tekst, odmiana = 'dumny', swiatlo = 0) {
  const styl = typeof odmiana === 'string' ? ODMIANY[odmiana] : odmiana, klucz = `${typeof odmiana === 'string' ? odmiana : JSON.stringify(odmiana)}|${swiatlo}|${tekst}`;
  if (pam.has(klucz)) return pam.get(klucz);
  const u = ulozNapis(tekst, styl, swiatlo), t = styl.gr / 2, D = ['', ''];
  for (const { z: c, x } of u.znaki) for (const [ax, ay, bx, by, ea, eb, f] of odcinkiZnaku(c, styl)) {
    const l = Math.hypot(bx - ax, by - ay) || 1, ux = l > 1e-5 ? (bx - ax) / l : 1, uy = l > 1e-5 ? (by - ay) / l : 0;
    const x0 = x + ax - ux * ea, y0 = ay - uy * ea, x1 = x + bx + ux * eb, y1 = by + uy * eb, nx = -uy * t, ny = ux * t;
    D[f & 1 ? 0 : 1] += `M${z(x0 + nx)} ${z(1 - y0 - ny)}L${z(x1 + nx)} ${z(1 - y1 - ny)}L${z(x1 - nx)} ${z(1 - y1 + ny)}L${z(x0 - nx)} ${z(1 - y0 + ny)}Z`;
  }
  const w = { d: D[0], znaki: D[1], szer: u.szer };
  pam.set(klucz, w);
  return w;
}
let nr = 0;
/**
 * Napis jako tekst <svg> do wstawienia w HTML. Barwa = `currentColor`, wysokość wersalika = 1em z CSS (`font-size` elementu).
 * o: { odmiana, swiatlo (dodatkowy odstęp liter, w wysokościach), klasa }. Znaki: wersaliki, cyfry i . , : ! - – / + % · oraz spacja.
 */
export function napis(tekst, { odmiana = 'dumny', swiatlo = 0, klasa = '' } = {}) {
  const s = sciezkiNapisu(tekst, odmiana, swiatlo), id = `kr${++nr}`, W = s.szer + .06, opis = String(tekst).replace(/[<>&"]/g, '');
  return `<svg class="kroj ${klasa}" role="img" aria-label="${opis}" viewBox="-.03 -.4 ${z(W)} 1.66" style="height:1.66em;width:${z(W)}em;margin:-.4em 0 -.26em;overflow:visible;display:inline-block;vertical-align:baseline" fill="currentColor"><clipPath id="${id}"><path d="M-9 0H999V1H-9Z"/></clipPath><path clip-path="url(#${id})" d="${s.d}"/>${s.znaki ? `<path d="${s.znaki}"/>` : ''}</svg>`;
}
/** Ten sam napis na kanwie: (x, y) = lewy brzeg i linia bazowa, `h` = wysokość wersalika [px]. → szerokość [px]. */
export function napisNaKanwie(g, tekst, x, y, h, { odmiana = 'dumny', swiatlo = 0, os = 'left' } = {}) {
  const s = sciezkiNapisu(tekst, odmiana, swiatlo), w = s.szer * h;
  if (!s.p) s.p = [new Path2D(s.d), new Path2D(s.znaki)];
  g.save(); g.translate(x - (os === 'center' ? w / 2 : os === 'right' ? w : 0), y - h); g.scale(h, h);
  g.save(); g.beginPath(); g.rect(-9, 0, 9999, 1); g.clip(); g.fill(s.p[0]); g.restore(); g.fill(s.p[1]); g.restore();
  return w;
}
