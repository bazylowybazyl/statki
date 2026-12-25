// ZŁOMIARZE — ZNAKI: jeden język w świecie, na radarze i na mapie. Wycięte palnikiem w blasze i odbite farbą, jak znaki na wrakach: gruba kreska
// o nierównym brzegu i JEDEN pionowy mostek szablonu przez środek. wróg = romb i ostrza, swój = koło i łuki, neutralny = kwadrat i proste,
// wrak = krzyżyk „do cięcia”. Pęknięty znak = okręt poniżej 60% kadłuba.
import { B, los, malujNa, pisz, spaw, szerNapisu, FARBA } from './zlomiarze-blacha.js';
import { naTekst } from '../dane.js';

export const NAZWA_STRONY = Object.freeze({ wrog: 'Wróg', swoj: 'Swój', neutralny: 'Neutralny', wrak: 'Wrak' });
export const MONO = '"Lucida Console", Consolas, monospace';

/** Wielokąt z brzegiem po palniku: wierzchołki zostają, po drodze krawędź lekko pływa (`amp`, co `krok`). Dokłada do ścieżki `p`. */
function nierowno(p, W, amp, krok, r) {
  const n = W.length; let pierwszy = true; const daj = (x, y) => { if (pierwszy) { p.moveTo(x, y); pierwszy = false; } else p.lineTo(x, y); };
  for (let i = 0; i < n; i++) { const [ax, ay] = W[i], [bx, by] = W[(i + 1) % n], l = Math.hypot(bx - ax, by - ay), k = Math.max(1, Math.round(l / krok)); daj(ax, ay); for (let j = 1; j < k; j++) { const t = (j + (r() - .5) * .5) / k, w = (r() - .5) * 2 * amp; daj(ax + (bx - ax) * t + (by - ay) / l * w, ay + (by - ay) * t - (bx - ax) / l * w); } }
  p.closePath();
}
/** Wstęga farby o grubości `w` wzdłuż łamanej (ostre naroża) → wielokąt. */
function wstega(P, w) {
  const L = [], R = [], n = P.length; for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[Math.min(n - 1, i + 1)], la = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, lc = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
    let ax = (b[1] - a[1]) / la, ay = -(b[0] - a[0]) / la, cx = (c[1] - b[1]) / lc, cy = -(c[0] - b[0]) / lc; if (i === 0) { ax = cx; ay = cy; } if (i === n - 1) { cx = ax; cy = ay; } const mx = ax + cx, my = ay + cy, k = w / Math.max(.4, mx * mx + my * my); L.push([b[0] + mx * k, b[1] + my * k]); R.push([b[0] - mx * k, b[1] - my * k]); }
  return [...L, ...R.reverse()];
}
/** Znak w kole o promieniu 1, kreska `t`, połowa mostka `h`: dwie połówki wycięte z blachy. Ścieżki powstają raz na kształt. */
const formy = new Map();
function forma(strona, t, h, amp) {
  const k = `${strona}|${t}|${h}|${amp}`; let p = formy.get(k); if (p) return p; p = new Path2D(); const r = los({ wrog: 5, swoj: 9, neutralny: 14, wrak: 21 }[strona]), daj = (W) => nierowno(p, W, amp, .24, r);
  if (strona === 'wrak') { const q = .8, d = t * .5, s = Math.SQRT1_2 * d; daj([[-q - s, -q + s], [-q + s, -q - s], [q + s, q - s], [q - s, q + s]]); const m = d + h * .9, z = m * Math.SQRT1_2; for (const v of [1, -1]) daj([[v * q + s, -v * q + s], [v * q - s, -v * q - s], [v * z - s, -v * z - s], [v * z + s, -v * z + s]]); }
  else for (const v of [-1, 1]) {
    if (strona === 'wrog') { const R = 1.2, q = R - t * Math.SQRT2; daj([[v * h, -(R - h)], [v * R, 0], [v * h, R - h], [v * h, q - h], [v * q, 0], [v * h, -(q - h)]]); }
    else if (strona === 'neutralny') { const R = .92, q = R - t; daj([[v * h, -R], [v * R, -R], [v * R, R], [v * h, R], [v * h, q], [v * q, q], [v * q, -q], [v * h, -q]]); }
    else { const R = 1.03, q = R - t, a = Math.acos(h / R), b = Math.acos(h / q), W = [], n = 12; for (let i = 0; i <= n; i++) { const f = -a + 2 * a * i / n; W.push([v * Math.cos(f) * R, Math.sin(f) * R]); } for (let i = n; i >= 0; i--) { const f = -b + 2 * b * i / n; W.push([v * Math.cos(f) * q, Math.sin(f) * q]); } daj(W); }
  }
  if (formy.size > 200) formy.clear(); formy.set(k, p); return p;
}
/** Znak strony wokół (x, y): `r` promień [px], `gr` grubość kreski [px]. */
export function znak(g, strona, x, y, r, { u, gr = 4 * u, pekniety = false, srodek = false, barwa = B[strona] } = {}) {
  const ru = r / u, p = forma(strona, +Math.min(.42, gr / r).toFixed(2), +Math.max(.11, 1.7 / ru).toFixed(2), +Math.min(.07, .85 / ru).toFixed(2));
  const raz = () => { g.save(); g.scale(r, r); g.lineJoin = 'round'; g.strokeStyle = B.sadza; g.lineWidth = 4 * u / r; g.stroke(p); g.fillStyle = barwa; g.fill(p); g.restore(); };
  g.save(); g.translate(x, y);
  if (!pekniety) raz();
  else { const d = r * 1.2 + 5 * u, linia = [[d * .95, -d * .25], [r * .3, -r * .02], [r * .42, r * .34], [-r * .1, r * .42], [-d * .35, d]]; for (const s of [0, 1]) { g.save(); g.beginPath(); if (s) { g.translate(3.2 * u, 3.6 * u); g.rotate(.09); } linia.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); if (s) g.lineTo(d * 1.6, d * 1.6); else { g.lineTo(-d * 1.6, d * 1.2); g.lineTo(-d * 1.6, -d * 1.6); g.lineTo(d * 1.6, -d * 1.6); g.lineTo(d * 1.6, -d * .4); } g.closePath(); g.clip(); raz(); g.restore(); } }
  if (srodek) pelny(g, strona, 0, 0, r * .34, barwa);
  g.restore();
}
/** Miejsce, nie okręt: ring z ukosa na swojej osi. Płaska obręcz z mostkiem i pionowy maszt: ani romb, ani koło, ani kwadrat. */
export function znakRingu(g, x, y, r, { u, barwa = B.krem }) {
  const kszt = () => { g.beginPath(); g.ellipse(x, y, r * 1.35, r * .62, 0, Math.PI / 2 + .34, Math.PI * 2.5 - .34); g.moveTo(x, y - r * 1.15); g.lineTo(x, y + r * 1.15); };
  g.save(); g.lineCap = 'butt'; kszt(); g.strokeStyle = B.sadza; g.lineWidth = 7 * u; g.stroke(); kszt(); g.strokeStyle = barwa; g.lineWidth = 3.4 * u; g.stroke(); g.restore();
}
/** Ten sam znak do list, barwą tekstu. */
export const RING_SVG = '<svg viewBox="-12 -10 24 20" fill="none" stroke="currentColor" stroke-width="2.9"><path d="M-3.2 4.4A10 4.7 0 1 1 3.2 4.4M0-9V9"/></svg>';
/** Mały pełny znak (radar, mapa). */
export function pelny(g, strona, x, y, r, barwa = B[strona]) {
  g.beginPath(); if (strona === 'wrog') { g.moveTo(x, y - r * 1.25); g.lineTo(x + r * 1.05, y); g.lineTo(x, y + r * 1.25); g.lineTo(x - r * 1.05, y); g.closePath(); } else if (strona === 'swoj') g.arc(x, y, r, 0, 7); else if (strona === 'neutralny') g.rect(x - r * .9, y - r * .9, r * 1.8, r * 1.8);
  else { const k = r * .95; g.moveTo(x - k, y - k); g.lineTo(x + k, y + k); g.moveTo(x + k, y - k); g.lineTo(x - k, y + k); g.strokeStyle = B.sadza; g.lineWidth = r * 1.5; g.stroke(); g.strokeStyle = barwa; g.lineWidth = r * .62; g.stroke(); return; }
  g.strokeStyle = B.sadza; g.lineWidth = Math.max(1.5, r * .55); g.stroke(); g.fillStyle = barwa; g.fill();
}
/** Myśliwiec: ten sam alfabet w ruchu — ostrze, kropla, klocek. */
export function mysliwiec(g, strona, x, y, r, kat, barwa = B[strona]) {
  g.save(); g.translate(x, y); g.rotate(kat); g.beginPath();
  if (strona === 'wrog') { g.moveTo(r * 1.5, 0); g.lineTo(-r, r * .85); g.lineTo(-r * .4, 0); g.lineTo(-r, -r * .85); } else if (strona === 'swoj') { g.moveTo(-r * 1.3, -r * .7); g.lineTo(0, -r); g.arc(0, 0, r, -1.57, 1.57); g.lineTo(-r * 1.3, r * .7); g.quadraticCurveTo(-r * .55, 0, -r * 1.3, -r * .7); } else g.rect(-r, -r * .6, r * 2, r * 1.2);
  g.closePath(); g.lineJoin = 'round'; g.strokeStyle = B.sadza; g.lineWidth = Math.max(1.5, r * .6); g.stroke(); g.fillStyle = barwa; g.fill(); g.restore();
}
/** Namierzony: cztery wielkie znaki szablonu przy brzegach okrętu (ostrza / łuki / kąty), nigdy pełna ramka. `n` 0…1 — narastanie. */
export function chwyt(g, strona, q, { u, n = 1, barwa = B[strona] }) {
  const m = (12 + 26 * (1 - n)) * u, x0 = q.x0 - m, y0 = q.y0 - m, x1 = q.x1 + m, y1 = q.y1 + m, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, L = Math.max(13 * u, Math.min(27 * u, (x1 - x0) * .16)), gr = 5.6 * u, p = new Path2D(), r = los(31);
  // każde ramię: kawałek z narożem, mostek, krótka końcówka
  const most = (A, V, C) => { const na = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; for (const W of [[na(V, A, .62), V, na(V, C, .62)], [na(V, A, .78), A], [na(V, C, .78), C]]) nierowno(p, wstega(W, gr), .7 * u, 5 * u, r); };
  if (strona === 'wrog') for (const [x, y, dx, dy] of [[cx, y0, 0, 1], [cx, y1, 0, -1], [x0, cy, 1, 0], [x1, cy, -1, 0]]) { const a = L * (dx ? .72 : 1.3), b = L * (dx ? 1.1 : .66); if (dx) most([x + dx * a, y - b], [x, y], [x + dx * a, y + b]); else most([x - a, y + dy * b], [x, y], [x + a, y + dy * b]); }
  else if (strona === 'swoj') { const rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, R = Math.max(rx, ry * 1.1), Ry = Math.max(ry, rx * .52), w = (a, b) => nierowno(p, wstega(Array.from({ length: 7 }, (_, i) => { const f = a + (b - a) * i / 6; return [cx + Math.cos(f) * R, cy + Math.sin(f) * Ry]; }), gr), .6 * u, 5 * u, r), e = Math.min(.05, 3 * u / R); for (const a of [.55, Math.PI - .55, Math.PI + .55, -.55]) { w(a - .3, a - .1 - e); w(a - .1 + e, a + .3); } }
  else for (const [x, y, a, b] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]]) most([x + a * L * 1.25, y], [x, y], [x, y + b * L]);
  g.save(); g.globalAlpha = n; g.lineJoin = 'round'; g.strokeStyle = B.sadza; g.lineWidth = 4.4 * u; g.stroke(p); g.fillStyle = barwa; g.fill(p); g.restore();
}
/** Poza kadrem: znak strony z ostrzem w stronę okrętu. */
export function grot(g, strona, x, y, kat, r, { u, cel = false, pekniety = false }) {
  const c = Math.cos(kat), s = Math.sin(kat); g.save(); g.translate(x + c * (r + 7 * u), y + s * (r + 7 * u)); g.rotate(kat); g.beginPath(); g.moveTo(13 * u, 0); g.lineTo(0, 8 * u); g.lineTo(0, -8 * u); g.closePath(); g.strokeStyle = B.sadza; g.lineWidth = 4 * u; g.lineJoin = 'round'; g.stroke(); g.fillStyle = B[strona]; g.fill(); g.restore();
  znak(g, strona, x, y, r, { u, gr: (cel ? 4.6 : 4) * u, srodek: cel, pekniety });
}
/** Odległość: 2,75 km. */
export const km = (v) => `${naTekst(v, v < 10 ? 2 : 1)} km`;
/** Szerokość tabliczki celu [px]. */
export const szerTabliczki = (k, u) => Math.max(166 * u, szerNapisu(k.okret.nazwa, 17 * u), (k.okret.klasa.length + 9) * 7.9 * u);
/** Tabliczka celu przy okręcie: nazwa farbą, klasa i odległość ze szkła, kadłub i tarcza ściegiem. (x, y) — lewy górny róg, w — szerokość. */
export function tabliczka(g, k, x, y, u, { os = 'left', km: odl = k.km } = {}) {
  const w = szerTabliczki(k, u), x0 = os === 'left' ? x : x - w;
  malujNa(g, k.okret.nazwa, x0, y + 17 * u, 17 * u, { barwa: B[k.strona], obrys: 2.6 * u, u });
  pisz(g, `${k.okret.klasa}, ${km(odl)}`, x0, y + 36 * u, `${13 * u}px ${MONO}`, B.krem, { obrys: 2.2 * u });
  const wiersz = (yy, v, barwa, t) => { spaw(g, [[x0 + 2 * u, yy], [x0 + 112 * u, yy]], { u, postep: v, gr: 5, barwa, obwodka: 2 }); pisz(g, t, x0 + 122 * u, yy + 4.6 * u, `${13 * u}px ${MONO}`, barwa, { obrys: 2.2 * u }); };
  wiersz(y + 49 * u, k.kadlub, B.krem, `${Math.round(k.kadlub * 100)}%`); wiersz(y + 64 * u, k.tarcza, B.tarcza, k.tarcza > 0 ? `${Math.round(k.tarcza * 100)}%` : 'brak');
}
export { FARBA };
