// ============================================================
// NOWA GRA — RYSIK INTERFEJSU: kształty i pismo wspólne dla pasa, znaków w świecie, radaru, mapy i ekranów. Kanwa 2D,
// bez stanu gry. Jeden skos (`K`) tnie wszystko: taśmę broni, wieżyczkę radaru, karty i guziki.
//
// CZYTELNOŚĆ NA JASNYM TLE: napis i kreska nad obrazem gry zawsze z ciemną obwódką (`obw`) — tarcza Słońca, jasna strona
// planety i droga ringu są tak samo jasne jak pismo.
// ============================================================
import { B, C, OBW, STRONA, TARCZA_ZNAKU } from './barwy.js';
import { sciezkiNapisu } from './kroj.js';
import { naTekst } from './liczby.js';

export { naTekst };

/** Skos: przesunięcie w poziomie na jednostkę wysokości. */
export const K = 0.3;
const TAU = Math.PI * 2;

export const granice = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wygladz = (t) => { const x = t < 0 ? 0 : t > 1 ? 1 : t; return x * x * (3 - 2 * x); };

/**
 * EKRAN — rozmiar okna i skala interfejsu (obiekt trwały). `u` — px na jednostkę projektu (projekt ma 1080 jednostek
 * wysokości), `x0`…`x1` — środkowe 16:9 na szerokim ekranie, `s` — skala pasa i paneli (układ ma 1900 jednostek szerokości).
 */
export function ustawEkran(E, W, H, dpr = 1) {
  E.W = W; E.H = H; E.dpr = Math.max(1, Math.min(2, dpr || 1));
  E.u = Math.min(H / 1080, W / 1500);
  const szer = Math.min(W, H * 16 / 9);
  E.x0 = (W - szer) / 2; E.x1 = W - E.x0;
  E.s = E.u * Math.min(1, szer / E.u / 1900);
  return E;
}
export const utworzEkran = () => ({ W: 0, H: 0, dpr: 1, u: 1, x0: 0, x1: 0, s: 1 });

/** Kanwa w × h px CSS, ostra przy gęstości `dpr` → kontekst w px CSS, wyczyszczony. */
export function plotno(c, w, h, dpr) {
  const bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
  if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
  // osobno od bufora: przy zmianie powiększenia strony piksele bufora bywają te same, a wymiar CSS już nie
  if (c._w !== w || c._h !== h) { c._w = w; c._h = h; c.style.width = `${w}px`; c.style.height = `${h}px`; }
  const g = c.getContext('2d'); g._skala = 0;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, bw, bh); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

// ---- kształty
/** Równoległobok: dolna krawędź od (x, y + h) do (x + w, y + h), góra przesunięta o k · h w prawo. */
export function skos(g, x, y, w, h, k = K) {
  g.beginPath(); g.moveTo(x + k * h, y); g.lineTo(x + w + k * h, y); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.closePath();
}
/** Wielokąt z płaskiej listy [x, y, x, y, …]. */
export function wielokat(g, p) { g.beginPath(); for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(p[i], p[i + 1]); else g.moveTo(p[0], p[1]); g.closePath(); }
/** Ukośna szrafura w bieżącym przycięciu: pasy co `co`, szerokie na `gr`, przesunięte o `t` (0…1 okresu). */
export function szrafura(g, x, y, w, h, co, gr, barwa, t = 0, k = K) {
  g.fillStyle = barwa; const p = Math.abs(k) * h;
  for (let a = x - p - co + (t % 1) * co; a < x + w + p; a += co) { skos(g, a, y, gr, h, k); g.fill(); }
}
/** Pasek ukośny z odcinków: `n` klocków, pełne do `v` (0…1), ostatni cięty tym samym skosem. */
export function klocki(g, x, y, w, h, v, n, barwa, k = K, obw = 0, przerwa = 2) {
  const s = (w + przerwa) / n;
  if (obw) { g.fillStyle = OBW; skos(g, x - obw - k * obw, y - obw, w + 2 * obw, h + 2 * obw, k); g.fill(); }
  for (let i = 0; i < n; i++) {
    const p = granice(v * n - i, 0, 1), a = x + i * s, b = s - przerwa;
    if (p < 1) { g.fillStyle = C('rgba(20,5,9,.85)'); skos(g, a, y, b, h, k); g.fill(); }
    if (p > 0) { g.fillStyle = barwa; skos(g, a, y, b * p, h, k); g.fill(); }
  }
}

// ---- pismo
const FONTY = new Map();
/** Font Bahnschrift Condensed (napis pamiętany po wadze i rozmiarze w ćwiartkach px). */
export function font(px, waga = 400) {
  const q = Math.round(px * 4), k = waga * 10000 + q;
  let f = FONTY.get(k);
  if (!f) FONTY.set(k, f = `condensed ${waga} ${q / 4}px Bahnschrift, "Arial Narrow", sans-serif`);
  return f;
}
const SZEROKOSCI = new Map(); let ileSzer = 0;
/** Szerokość napisu [px]. Pamiętana po foncie i treści: pomiar kanwy tworzy obiekt przy każdym wywołaniu. */
export function szerTekstu(g, s, px, waga = 600) {
  const f = font(px, waga); let M = SZEROKOSCI.get(f), w = M?.get(s);
  if (w === undefined) {
    if (++ileSzer > 3000) { SZEROKOSCI.clear(); ileSzer = 0; M = undefined; }
    if (!M) SZEROKOSCI.set(f, M = new Map());
    g.font = f; w = g.measureText(s).width; M.set(s, w);
  }
  return w;
}
/** Tekst zwykłym pismem: (x, y) — brzeg wg `os` i linia bazowa; `obw` — grubość obwódki, `cien` — miękki cień pod nią (drobne pismo nad jasnym ringiem). → szerokość.
 *  Rozmycie cienia nie podlega przekształceniu kanwy: kanwy rysowane w każdej klatce zapisują swoją skalę w `g._skala` (inaczej pytamy o macierz). */
export function tekst(g, s, x, y, px, barwa = B.kosc, waga = 600, os = 'left', obw = 0, cien = 0) {
  g.font = font(px, waga); g.textAlign = os; g.textBaseline = 'alphabetic';
  if (obw) {
    g.lineJoin = 'round'; g.lineWidth = obw * 2; g.strokeStyle = OBW;
    if (cien) { g.shadowColor = 'rgba(8,2,4,.95)'; g.shadowBlur = cien * (g._skala || g.getTransform().a); }
    g.strokeText(s, x, y);
    if (cien) { g.shadowBlur = 0; g.shadowColor = 'transparent'; }
  }
  g.fillStyle = barwa; g.fillText(s, x, y);
  return szerTekstu(g, s, px, waga);
}
const sciezki = (s, odmiana) => { const q = sciezkiNapisu(s, odmiana); if (!q.p) q.p = [new Path2D(q.d), new Path2D(q.znaki)]; return q; };
/** Pismo gry na kanwie: (x, y) — brzeg wg `os` i linia bazowa, `h` — wysokość wersalika. → szerokość */
export function kroj(g, s, x, y, h, barwa = B.kosc, odmiana = 'ostry', os = 'left', obw = 0) {
  const q = sciezki(s, odmiana), w = q.szer * h;
  g.save(); g.translate(x - (os === 'center' ? w / 2 : os === 'right' ? w : 0), y - h); g.scale(h, h);
  if (obw) {
    const o = obw / h; g.save(); g.beginPath(); g.rect(-9, -o, 9999, 1 + 2 * o); g.clip(); g.lineWidth = 2 * o; g.lineJoin = 'miter'; g.strokeStyle = OBW; g.stroke(q.p[0]); g.restore();
    g.lineWidth = 2 * o; g.strokeStyle = OBW; g.stroke(q.p[1]);
  }
  g.fillStyle = barwa; g.save(); g.beginPath(); g.rect(-9, 0, 9999, 1); g.clip(); g.fill(q.p[0]); g.restore(); g.fill(q.p[1]); g.restore();
  return w;
}
export const szerKroju = (s, h, odmiana = 'ostry') => sciezkiNapisu(s, odmiana).szer * h;

// ---- linie z ciemną obwódką
/** Odcinek; `gr` i `obw` w jednostkach `u`. */
export function odcinek(g, x0, y0, x1, y1, u, barwa, gr = 1.5, obw = 1.7) {
  g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
  if (obw) { g.lineWidth = (gr + 2 * obw) * u; g.strokeStyle = OBW; g.stroke(); }
  g.lineWidth = gr * u; g.strokeStyle = barwa; g.stroke();
}
/** Łuk elipsy. */
export function luk(g, x, y, a, b, k0, k1, u, barwa, gr = 1.7, obw = 1.7) {
  g.lineCap = 'round'; g.beginPath(); g.ellipse(x, y, a, b, 0, k0, k1);
  if (obw) { g.lineWidth = (gr + 2 * obw) * u; g.strokeStyle = OBW; g.stroke(); }
  g.lineWidth = gr * u; g.strokeStyle = barwa; g.stroke();
}

// ---- znaki stron: jeden kształt w świecie, na radarze, na mapie i na ekranach
/** Obrys znaku strony: wróg — romb, swój — koło, neutralny — kwadrat, wrak — krzyżyk. */
export function obrysStrony(g, strona, x, y, r) {
  g.beginPath();
  if (strona === 'wrog') { g.moveTo(x, y - 1.32 * r); g.lineTo(x + 1.08 * r, y); g.lineTo(x, y + 1.32 * r); g.lineTo(x - 1.08 * r, y); g.closePath(); } else if (strona === 'neutralny') g.rect(x - 0.9 * r, y - 0.9 * r, 1.8 * r, 1.8 * r);
  else if (strona === 'wrak') { const q = 0.85 * r; g.moveTo(x - q, y - q); g.lineTo(x + q, y + q); g.moveTo(x + q, y - q); g.lineTo(x - q, y + q); } else g.arc(x, y, r, 0, TAU);
}
/** GODŁO — znak strony; `pelne` 0…1: poziom wypełnienia = kadłub. `obw` i `linia` w jednostkach `u`. */
export function godlo(g, strona, x, y, r, u = 1, pelne = 1, obw = 2.2, linia = 1.9) {
  const barwa = STRONA[strona];
  g.lineJoin = 'miter'; g.lineCap = 'round'; obrysStrony(g, strona, x, y, r);
  if (obw) { g.lineWidth = (linia + 2 * obw) * u; g.strokeStyle = OBW; g.stroke(); }
  if (strona !== 'wrak') {
    g.fillStyle = 'rgba(8,2,4,.7)'; g.fill();
    if (pelne >= 0.995) { g.fillStyle = barwa; g.fill(); } else if (pelne > 0.005) {
      const h = strona === 'wrog' ? 1.32 * r : strona === 'neutralny' ? 0.9 * r : r;
      g.save(); g.clip(); g.fillStyle = barwa; g.fillRect(x - 2 * r, y + h - 2 * h * pelne, 4 * r, 2 * h * pelne + 1); g.restore();
      obrysStrony(g, strona, x, y, r);
    }
  }
  g.lineWidth = linia * u; g.strokeStyle = barwa; g.stroke();
}

// Obwód przy r = 1, według wierzchołków z obrysStrony.
const OBWOD_ROMBU = 4 * Math.sqrt(1.08 * 1.08 + 1.32 * 1.32);
const odcinekTarczy = [0, 0];

/** Obwódka rośnie od dołu w obie strony. Przy połowie HP świecą dwa dolne boki rombu. */
export function obwodkaTarczy(g, strona, x, y, r, u, hp) {
  if (!(hp > 0) || strona === 'wrak') return;
  const romb = strona === 'wrog', kwadrat = strona === 'neutralny';
  const a = r + (romb ? 4.1 : kwadrat ? 3.8 : 3.4) * u;
  g.save();
  obrysStrony(g, strona, x, y, a);
  g.lineJoin = 'round'; g.lineWidth = 4.6 * u; g.strokeStyle = OBW; g.stroke();
  if (hp < 1) {
    // Położenie dołu na ścieżce zależy od jej początku (góra rombu, lewy górny róg kwadratu, prawa strona koła).
    const obwod = a * (romb ? OBWOD_ROMBU : kwadrat ? 7.2 : TAU);
    const dol = romb ? 0.5 : kwadrat ? 0.625 : 0.25;
    odcinekTarczy[0] = hp * obwod; odcinekTarczy[1] = obwod - odcinekTarczy[0];
    g.setLineDash(odcinekTarczy); g.lineDashOffset = (hp / 2 - dol) * obwod;
  }
  g.lineCap = 'butt'; g.lineJoin = 'miter'; g.lineWidth = 2.3 * u; g.strokeStyle = TARCZA_ZNAKU; g.stroke();
  g.restore();
}

/** Własny okręt: klin dziobem w stronę `kat`. */
const KLIN = [1.5, 0, -1, -0.85, -0.5, 0, -1, 0.85], _klin = new Float64Array(8);
export function klin(g, x, y, r, kat) {
  const c = Math.cos(kat), s = Math.sin(kat);
  for (let i = 0; i < 8; i += 2) { _klin[i] = x + r * (KLIN[i] * c - KLIN[i + 1] * s); _klin[i + 1] = y + r * (KLIN[i] * s + KLIN[i + 1] * c); }
  wielokat(g, _klin); g.lineJoin = 'miter'; g.lineWidth = r * 0.5; g.strokeStyle = OBW; g.stroke(); g.fillStyle = B.kosc; g.fill();
}

/** Odległość w polu walki [km]: 0,4 km, 12 km. */
export const kmBitwy = (m) => `${naTekst(m / 1000, m < 99500 ? 1 : 0)} km`;
/** Podmiana HTML tylko wtedy, gdy się zmienił: element pod kursorem nie ginie w trakcie kliknięcia. */
export function wstaw(el, html) { if (el._h !== html) { el._h = html; el.innerHTML = html; } }
