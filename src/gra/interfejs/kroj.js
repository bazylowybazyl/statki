// ============================================================
// NOWA GRA — NAPISY KROJEM GRY (moduł czysty: ścieżki SVG i kanwy). Te same litery co na ekranach ringu
// (`src/3d/propaganda/kroj.js`), więc interfejs i świat mówią jednym pismem. Znaki: wersaliki, cyfry i . , : ! - – / + % ·
// oraz spacja. Pismo zwykłe interfejsu to Bahnschrift (`rysik.js`, `tekst`).
// ============================================================
import { STYLE_KROJU, ZNAKI_KROJU, odcinkiZnaku, ulozNapis } from '../../3d/propaganda/kroj.js';

/** Odmiany: `ostry` — nagłówki i nazwy, `waski` — liczby, `dumny` / `lekki` — ekrany ringu. */
export const ODMIANY = Object.freeze({ ...STYLE_KROJU, waski: Object.freeze({ gr: 0.16, szer: 0.66, r: 0.05, odstep: 0.17 }) });
const pam = new Map(), z = (v) => +v.toFixed(4);
const ZAMIENNIKI = Object.freeze({ '−': '–', '—': '–', '×': 'X', '’': '', '„': '', '”': '' });
/** Tekst tylko ze znaków kroju: twarda spacja z liczb („4 414”) → zwykła, znak spoza kroju znika. Nietypowa nazwa okrętu nie może zatrzymać rysowania pasa. */
function doKroju(tekst) {
  let t = '';
  for (const c of String(tekst).toLocaleUpperCase('pl')) { const q = /\s/.test(c) ? ' ' : ZAMIENNIKI[c] ?? c; if (q === '' || ZNAKI_KROJU[q]) t += q; }
  return t;
}

/** Ścieżki napisu: { d — wersaliki (ucinane do wysokości), znaki — kreski nad i pod literą, szer }. Pamiętane po treści. */
export function sciezkiNapisu(tekst, odmiana = 'ostry') {
  const styl = ODMIANY[odmiana], klucz = `${odmiana}|${tekst}`;
  let w = pam.get(klucz);
  if (w) return w;
  const u = ulozNapis(doKroju(tekst), styl, 0), t = styl.gr / 2, D = ['', ''];
  for (const { z: c, x } of u.znaki) for (const [ax, ay, bx, by, ea, eb, f] of odcinkiZnaku(c, styl)) {
    const l = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) || 1, ux = l > 1e-5 ? (bx - ax) / l : 1, uy = l > 1e-5 ? (by - ay) / l : 0;
    const x0 = x + ax - ux * ea, y0 = ay - uy * ea, x1 = x + bx + ux * eb, y1 = by + uy * eb, nx = -uy * t, ny = ux * t;
    D[f & 1 ? 0 : 1] += `M${z(x0 + nx)} ${z(1 - y0 - ny)}L${z(x1 + nx)} ${z(1 - y1 - ny)}L${z(x1 - nx)} ${z(1 - y1 + ny)}L${z(x0 - nx)} ${z(1 - y0 + ny)}Z`;
  }
  w = { d: D[0], znaki: D[1], szer: u.szer, p: null };
  if (pam.size > 600) pam.clear();      // liczby prędkości i odległości: zestaw jest mały, ale nie nieskończony
  pam.set(klucz, w);
  return w;
}
let nr = 0;
/** Napis jako <svg> do wstawienia w HTML. Barwa = `currentColor`, wysokość wersalika = 1em (`font-size` elementu). */
export function napis(tekst, odmiana = 'ostry') {
  const s = sciezkiNapisu(tekst, odmiana), id = `kr${++nr}`, W = s.szer + 0.06, opis = String(tekst).replace(/[<>&"]/g, '');
  return `<svg class="kroj" role="img" aria-label="${opis}" viewBox="-.03 -.4 ${z(W)} 1.66" style="height:1.66em;width:${z(W)}em;margin:-.4em 0 -.26em;overflow:visible;display:inline-block;vertical-align:baseline" fill="currentColor"><clipPath id="${id}"><path d="M-9 0H999V1H-9Z"/></clipPath><path clip-path="url(#${id})" d="${s.d}"/>${s.znaki ? `<path d="${s.znaki}"/>` : ''}</svg>`;
}
