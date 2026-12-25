// MARS — wspólne kreślenie: jeden skos (K) dla całego interfejsu, barwy, pismo i ZNAKI STRON. Te same znaki rysują świat, radar, mapa i wykaz.
import { sciezkiNapisu } from '../kroj.js';
import { C } from './barwy.js';

/** Skos: przesunięcie w poziomie na jednostkę wysokości. Taśma, wieżyczka, ładowanie, karty i guziki tną się tym samym kątem. */
export const K = .3;
/** Czerwień Marsa jest ciemna i siedzi w bryłach. Jedyna jasna, czysta czerwień na ekranie to `wrog`. */
export const B = Object.freeze({
  get czern() { return C('#0a0305'); }, get masa() { return C('#1b070c'); }, get ciemny() { return C('#3b0812'); }, get karmazyn() { return C('#741023'); }, get rant() { return C('#a02239'); }, get zar() { return C('#ff7d1f'); }, get plomien() { return C('#ffb55e'); }, get magenta() { return C('#ff47a3'); },
  get kosc() { return C('#fff0e6'); }, get popiol() { return C('#c9aea4'); }, get cien() { return C('#8d6a63'); }, wrog: '#ff1414', swoj: '#35e67c', neutralny: '#4aa8ff', wrak: '#a9a09b'
});
export const BARWA = Object.freeze({ wrog: B.wrog, swoj: B.swoj, neutralny: B.neutralny, wrak: B.wrak, get gracz() { return B.kosc; } });
const OBW = 'rgba(8,2,4,.9)', TAU = Math.PI * 2;
/** Jednostka układu ekranu: jak `P.u`, ale mniejsza, gdy okno jest węższe niż 16:9 (układ ma 1900 jednostek szerokości). */
export const skalaUI = (P) => P.u * Math.min(1, (P.x1 - P.x0) / P.u / 1900);
export const granice = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wygladz = (t) => { const x = granice(t, 0, 1); return x * x * (3 - 2 * x); };

/** Równoległobok: dolna krawędź od (x, y + h) do (x + w, y + h), góra przesunięta o k · h w prawo. */
export function skos(g, x, y, w, h, k = K) { g.beginPath(); g.moveTo(x + k * h, y); g.lineTo(x + w + k * h, y); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.closePath(); }
export function wielokat(g, p) { g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[0], p[1]); g.closePath(); }
/** Tekst Bahnschrift Condensed; `obw` — grubość ciemnej obwódki, `cien` — miękki cień pod nią (drobne pismo nad jasnym ringiem). → szerokość */
export function tekst(g, s, x, y, px, { barwa = B.kosc, waga = 400, os = 'left', obw = 0, odstep = 0, cien = 0 } = {}) {
  g.font = `condensed ${waga} ${px}px Bahnschrift, "Arial Narrow", sans-serif`; g.textAlign = os; g.textBaseline = 'alphabetic'; g.letterSpacing = `${odstep}px`;
  if (obw) { g.lineJoin = 'round'; g.lineWidth = obw * 2; g.strokeStyle = OBW; if (cien) { g.shadowColor = 'rgba(8,2,4,.95)'; g.shadowBlur = cien * g.getTransform().a; } g.strokeText(s, x, y); g.shadowBlur = 0; g.shadowColor = 'transparent'; }
  g.fillStyle = barwa; g.fillText(s, x, y); const w = g.measureText(s).width; g.letterSpacing = '0px'; return w;
}
/** Pismo gry na kanwie: (x, y) — lewy brzeg (albo `os`) i linia bazowa, `h` — wysokość wersalika. → szerokość */
export function kroj(g, s, x, y, h, { barwa = B.kosc, odmiana = 'ostry', os = 'left', obw = 0, swiatlo = 0 } = {}) {
  const q = sciezkiNapisu(s, odmiana, swiatlo), w = q.szer * h; if (!q.p) q.p = [new Path2D(q.d), new Path2D(q.znaki)];
  g.save(); g.translate(x - (os === 'center' ? w / 2 : os === 'right' ? w : 0), y - h); g.scale(h, h);
  if (obw) { const o = obw / h; g.save(); g.beginPath(); g.rect(-9, -o, 9999, 1 + 2 * o); g.clip(); g.lineWidth = 2 * o; g.lineJoin = 'miter'; g.strokeStyle = OBW; g.stroke(q.p[0]); g.restore(); g.lineWidth = 2 * o; g.strokeStyle = OBW; g.stroke(q.p[1]); }
  g.fillStyle = barwa; g.save(); g.beginPath(); g.rect(-9, 0, 9999, 1); g.clip(); g.fill(q.p[0]); g.restore(); g.fill(q.p[1]); g.restore(); return w;
}
export const szerKroju = (s, h, odmiana = 'ostry') => sciezkiNapisu(s, odmiana, 0).szer * h;

/** Pasek ukośny z odcinków: `n` klocków, pełne do `v` (0…1), ostatni cięty tym samym skosem. */
export function klocki(g, x, y, w, h, v, n, barwa, { puste = C('rgba(20,5,9,.85)'), k = K, obw = 0, przerwa = 2 } = {}) {
  const s = (w + przerwa) / n;
  if (obw) { g.fillStyle = OBW; skos(g, x - obw - k * obw, y - obw, w + 2 * obw, h + 2 * obw, k); g.fill(); }
  for (let i = 0; i < n; i++) { const p = granice(v * n - i, 0, 1), a = x + i * s, b = s - przerwa; if (p < 1) { g.fillStyle = puste; skos(g, a, y, b, h, k); g.fill(); } if (p > 0) { g.fillStyle = barwa; skos(g, a, y, b * p, h, k); g.fill(); } }
}

// ---- ZNAKI STRON: wróg = romb z białym rdzeniem (pełny, najjaśniejszy), swój = dwa łuki i kropka, neutralny = kwadrat, wrak = szary, złamany krzyż
function ksztalt(g, strona, r, rodzaj) {
  if (rodzaj === 'mysliwiec') {
    if (strona === 'wrog') { wielokat(g, [r * 1.5, 0, -r * .7, -r * .72, -r * .7, r * .72]); obrys(g, r); g.fillStyle = B.wrog; g.fill(); wielokat(g, [r * .7, 0, -r * .42, -r * .28, -r * .42, r * .28]); g.fillStyle = '#fff'; g.fill(); } else if (strona === 'swoj') { g.beginPath(); g.arc(0, 0, r * .74, 0, TAU); g.lineWidth = r * .5 + 2 * wOb(r); g.strokeStyle = OBW; g.stroke(); g.fillStyle = OBW; g.fill(); g.lineWidth = r * .5; g.strokeStyle = B.swoj; g.stroke(); } else { g.beginPath(); g.rect(-r * .72, -r * .72, r * 1.44, r * 1.44); obrys(g, r); g.fillStyle = BARWA[strona]; g.fill(); }
    return;
  }
  if (strona === 'wrog') {
    wielokat(g, [0, -r * 1.38, r * .96, 0, 0, r * 1.38, -r * .96, 0]); obrys(g, r); g.fillStyle = B.wrog; g.fill();
    wielokat(g, [0, -r * .62, r * .43, 0, 0, r * .62, -r * .43, 0]); g.fillStyle = '#fff'; g.fill();
  } else if (strona === 'swoj') {
    const l = (w, c) => { g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'butt'; for (const a of [Math.PI * 1.5, Math.PI * .5]) { g.beginPath(); g.arc(0, 0, r * .98, a - 1.22, a + 1.22); g.stroke(); } };
    l(r * .36 + 2 * wOb(r), OBW); g.beginPath(); g.arc(0, 0, r * .34, 0, TAU); obrys(g, r); g.fillStyle = B.swoj; g.fill(); l(r * .36, B.swoj);
  } else if (strona === 'neutralny') {
    const a = r * .86; g.lineJoin = 'miter'; g.beginPath(); g.rect(-a, -a, 2 * a, 2 * a); g.lineWidth = r * .32 + 2 * wOb(r); g.strokeStyle = OBW; g.stroke(); g.lineWidth = r * .32; g.strokeStyle = B.neutralny; g.stroke();
    const b = rodzaj === 'stacja' ? r * .42 : r * .24; g.beginPath(); g.rect(-b, -b, 2 * b, 2 * b); g.fillStyle = B.neutralny; g.fill();
  } else { const L = (w, c) => { g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'butt'; g.beginPath(); g.moveTo(-r * .9, -r * .9); g.lineTo(r * .9, r * .9); g.moveTo(r * .9, -r * .9); g.lineTo(r * .28, -r * .28); g.moveTo(-r * .28, r * .28); g.lineTo(-r * .9, r * .9); g.stroke(); }; L(r * .34 + 2 * wOb(r), OBW); L(r * .34, B.wrak); }
}
const wOb = (r) => granice(r * .3, 1.2, 3.4);
function obrys(g, r) { g.lineJoin = 'miter'; g.miterLimit = 6; g.lineWidth = 2 * wOb(r); g.strokeStyle = OBW; g.stroke(); }
/** Znak strony w (x, y), `r` — połowa wielkości. o: { rodzaj, kat, uszk — mocno uszkodzony: znak przecięty skosem i rozsunięty }. */
export function znak(g, strona, x, y, r, o = {}) {
  g.save(); g.translate(x, y); if (o.kat) g.rotate(o.kat);
  if (o.uszk && r > 6) for (const z of [-1, 1]) {
    const D = r * 3, p = r * .2; g.save(); g.translate(z * p * .9, z * p * .55);
    // połowa po jednej stronie cięcia: linia od prawej góry do lewego dołu
    wielokat(g, [D, -D * .72 + z * p * .4, -D, D * .72 + z * p * .4, -D, z * D * 2, D, z * D * 2]); g.clip(); ksztalt(g, strona, r, o.rodzaj); g.restore();
  } else ksztalt(g, strona, r, o.rodzaj);
  g.restore();
}
/** Skrzydło myśliwców: trzy małe znaki strony w kluczu; swoje spina cienki krąg, żeby trzech kółek nikt nie wziął za iskry. */
export function klucz(g, strona, x, y, r, kat = 0) { g.save(); g.translate(x, y); g.rotate(kat); if (strona === 'swoj') for (const [w, c] of [[r * .3 + 2 * wOb(r) * .8, OBW], [r * .3, B.swoj]]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(-r * .385, 0, r * 1.89, 0, TAU); g.stroke(); } for (const [a, b] of [[1.5, 0], [-1.2, -1.7], [-1.2, 1.7]]) { g.save(); g.translate(a * r, b * r); ksztalt(g, strona, r, 'mysliwiec'); g.restore(); } g.restore(); }

/** Namierzony: cztery końce wielkiego kształtu strony dookoła okrętu (romb / łuki / naroża), środek i boki zostają wolne. `z` 0…1 domknięcie. */
export function namiar(g, strona, q, u, z = 1, bez = {}) {
  const m = (12 + 46 * (1 - wygladz(z))) * u, x0 = q.x0 - m, x1 = q.x1 + m, y0 = q.y0 - m, y1 = q.y1 + m, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = (x1 - x0) / 2, h = (y1 - y0) / 2;
  const a = granice(Math.min(w, h) * .48, 15 * u, 40 * u); g.save(); g.globalAlpha *= wygladz(z * 1.5); g.lineCap = 'butt'; g.lineJoin = 'miter'; g.miterLimit = 9;
  const sciezka = () => {
    g.beginPath();
    if (strona === 'wrog') { const l = Math.hypot(w, h), ex = w / l * a, ey = h / l * a, X = ex * 1.25, Y = Math.max(ey, a * .5); for (const [px, py, sx, sy] of [[cx, y0, 0, 1], [cx, y1, 0, -1], [x0, cy, 1, 0], [x1, cy, -1, 0]]) if ((sx > 0 && bez.l) || (sx < 0 && bez.p)) continue; else if (sy) { g.moveTo(px - X, py + sy * Y); g.lineTo(px, py); g.lineTo(px + X, py + sy * Y); } else { g.moveTo(px + sx * X, py - Y); g.lineTo(px, py); g.lineTo(px + sx * X, py + Y); } } else if (strona === 'swoj') { const c = a / Math.max(w, h) * 1.1; for (let i = 0; i < 4; i++) { const f = i * Math.PI / 2; g.moveTo(cx + w * Math.cos(f - c), cy + h * Math.sin(f - c)); g.ellipse(cx, cy, w, h, 0, f - c, f + c); } } else for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(cx + sx * (w - a), cy + sy * h); g.lineTo(cx + sx * w, cy + sy * h); g.lineTo(cx + sx * w, cy + sy * (h - a)); }
  };
  sciezka(); g.lineWidth = 13 * u; g.strokeStyle = OBW; g.stroke(); g.lineWidth = 8.4 * u; g.strokeStyle = BARWA[strona]; g.stroke();
  if (strona === 'wrog') { g.lineWidth = 3 * u; g.strokeStyle = B.kosc; g.stroke(); } g.restore();
}
/** Grot poza kadrem: ostrze ku celowi, za nim znak strony. */
export function grot(g, strona, x, y, kat, u, o = {}) {
  g.save(); g.translate(x, y); g.rotate(kat); const c = BARWA[strona];
  if (strona === 'wrog') wielokat(g, [22 * u, 0, 6 * u, -11 * u, 11 * u, 0, 6 * u, 11 * u]); else if (strona === 'swoj') { g.beginPath(); g.arc(0, 0, 21 * u, -.52, .52); g.arc(0, 0, 14 * u, .52, -.52, true); g.closePath(); } else wielokat(g, [13 * u, -11 * u, 20 * u, -11 * u, 20 * u, 11 * u, 13 * u, 11 * u]);
  g.lineJoin = 'miter'; g.lineWidth = 5 * u; g.strokeStyle = OBW; g.stroke(); g.fillStyle = c; g.fill(); g.restore();
  znak(g, strona, x - Math.cos(kat) * 5 * u, y - Math.sin(kat) * 5 * u, 8 * u, o);
}
/** Własny okręt: klin w barwie kości z karmazynowym cięciem. */
export function klin(g, x, y, r, kat) { g.save(); g.translate(x, y); g.rotate(kat); wielokat(g, [r * 1.5, 0, -r, -r * .85, -r * .5, 0, -r, r * .85]); g.lineJoin = 'miter'; g.lineWidth = r * .5; g.strokeStyle = OBW; g.stroke(); g.fillStyle = B.kosc; g.fill(); g.restore(); }

/** Broń, którą gracz naprawdę ma w ręce. `S.broniWRece` dolicza też broń z `wybrana`, której klawisz już kazał strzelać samej. */
export const wRece = (S) => S.bronie.filter((b) => b && (b.tryb === 'reka' || (b.tryb === 'celownik' && b.wybrana)));
export const zasiegReki = (S) => Math.max(0, ...wRece(S).map((b) => b.zasieg));
/** Ukośna szrafura w bieżącym kształcie (wywołaj po `clip`): pasy co `co`, szerokie na `gr`, przesunięte o `t` (0…1 okresu). */
export function szrafura(g, x, y, w, h, co, gr, barwa, t = 0, k = K) { g.fillStyle = barwa; const p = Math.abs(k) * h; for (let a = x - p - co + (t % 1) * co; a < x + w + p; a += co) { skos(g, a, y, gr, h, k); g.fill(); } }

/** Podmiana HTML tylko wtedy, gdy się zmienił: element pod kursorem nie ginie w trakcie kliknięcia. */
export function wstaw(el, html) { if (el._h !== html) { el._h = html; el.innerHTML = html; } }
export const wczytaj = (src) => { const i = new Image(); i.src = src; return i; };
