// TERRA NOVA — rysik: barwy, pismo z obwódką, wielki łuk i znaki stron. Wspólne dla wszystkich ekranów stylu.
import { sciezkiNapisu } from '../kroj.js';

export const B = Object.freeze({
  kosc: '#fff6e6', papier: '#f6efe1', papier2: '#ebe0ca', cienPapieru: '#c9b896', tusz: '#0d2236', tusz2: '#44566a', noc: '#12304c', glebia: '#06101d', obw: 'rgba(5,14,26,.86)',
  zloto: '#ffb84a', zloto2: '#d98f1f', zlotoTusz: '#875508', tarcza: '#d9f0f6', alarm: '#ff8b6b'
});
/** Barwy stron: na obrazie gry i na porcelanie (tam ciemniejsze, żeby trzymały kontrast na bieli). */
export const STRONA = Object.freeze({ wrog: '#ff5145', swoj: '#4fdc8c', neutralny: '#62b2ff', wrak: '#c9c3b5' });
export const STRONA_P = Object.freeze({ wrog: '#c3281b', swoj: '#0f7f49', neutralny: '#1d63b5', wrak: '#7a7366' });
export const STRONA_N = Object.freeze({ wrog: 'Wróg', swoj: 'Swój', neutralny: 'Neutralny', wrak: 'Wrak' });

/** Tekst z liczbami po polsku → znaki, które ma krój gry. */
export const doKroju = (t) => String(t).toLocaleUpperCase('pl').replace(/[\u00a0\u202f]/g, ' ').replace(/−/g, '–');
const sciezki = (t, o, s) => { const w = sciezkiNapisu(t, o, s); if (!w.p) w.p = [new Path2D(w.d), new Path2D(w.znaki)]; return w; };
export const szerLiter = (t, h, odmiana = 'lekki', swiatlo = 0) => sciezki(doKroju(t), odmiana, swiatlo).szer * h;

/**
 * Napis krojem gry na kanwie: (x, y) = brzeg wg `os` i linia bazowa, `h` = wysokość wersalika. `obw` — obwódka [px]. `napel` 0…1 — litera
 * wypełniona od dołu (ładowanie), reszta w barwie `pod`. → szerokość [px]
 */
export function litery(g, tekst, x, y, h, { odmiana = 'lekki', swiatlo = 0, os = 'left', barwa = B.kosc, obw = 0, napel = 1, pod = 'rgba(255,246,230,.34)' } = {}) {
  const s = sciezki(doKroju(tekst), odmiana, swiatlo), w = s.szer * h;
  g.save(); g.translate(x - (os === 'center' ? w / 2 : os === 'right' ? w : 0), y - h); g.scale(h, h);
  if (obw) { const e = obw / h; g.lineJoin = 'round'; g.lineWidth = 2 * e; g.strokeStyle = B.obw; g.save(); g.beginPath(); g.rect(-e, -e, s.szer + 2 * e, 1 + 2 * e); g.clip(); g.stroke(s.p[0]); g.restore(); if (s.znaki) g.stroke(s.p[1]); }
  const maluj = (a, b) => { g.save(); g.beginPath(); g.rect(-9, a, 999, b - a); g.clip(); g.fill(s.p[0]); g.restore(); };
  if (napel < 1) { g.fillStyle = pod; maluj(0, 1 - napel); }
  g.fillStyle = barwa; if (napel > 0) maluj(1 - napel, 1); if (s.znaki) g.fill(s.p[1]);
  g.restore();
  return w;
}
export const font = (px, waga = 500) => `${waga} ${px.toFixed(2)}px "Segoe UI Variable Text","Segoe UI",sans-serif`;
/** Zwykły tekst na kanwie; `obw` — ciemna obwódka (na obrazie gry zawsze). → szerokość */
export function pisz(g, t, x, y, px, { waga = 550, os = 'left', barwa = B.kosc, obw = true } = {}) {
  g.font = font(px, waga); g.textAlign = os; g.textBaseline = 'alphabetic';
  if (obw) { g.lineJoin = 'round'; g.lineWidth = Math.max(2.6, px * .27); g.strokeStyle = B.obw; g.strokeText(t, x, y); }
  g.fillStyle = barwa; g.fillText(t, x, y);
  return g.measureText(t).width;
}
export const szerTekstu = (g, t, px, waga = 550) => { g.font = font(px, waga); return g.measureText(t).width; };

/** Liczba krojem gry, a jednostka zwykłym pismem (znak % w kroju gry czyta się jak ukośnik). → szerokość */
export function liczba(g, t, jedn, x, y, h, { os = 'left', barwa = B.kosc, obw = 2.2, odmiana = 'dumny', px = h * (jedn === '%' ? 1.18 : .8) } = {}) {
  const a = szerLiter(t, h, odmiana), od = jedn ? h * (jedn === '%' ? .14 : .3) : 0, w = a + od + (jedn ? szerTekstu(g, jedn, px, 600) : 0), x0 = x - (os === 'center' ? w / 2 : os === 'right' ? w : 0);
  litery(g, t, x0, y, h, { odmiana, barwa, obw }); if (jedn) pisz(g, jedn, x0 + a + od, y, px, { waga: 600, barwa });
  return w;
}
let smuga = null;
/** Miękki cień pod pismem (bez krawędzi, żadnej ramki): plama o półosiach a × b px. */
export function plama(g, x, y, a, b, alfa = .5) {
  if (!smuga) { smuga = document.createElement('canvas'); smuga.width = smuga.height = 96; const q = smuga.getContext('2d'), w = q.createRadialGradient(48, 48, 0, 48, 48, 48); for (const [k, v] of [[0, 1], [.35, .86], [.6, .5], [.82, .14], [1, 0]]) w.addColorStop(k, `rgba(3,7,13,${v})`); q.fillStyle = w; q.fillRect(0, 0, 96, 96); }
  g.save(); g.globalAlpha *= alfa; g.drawImage(smuga, x - a, y - b, 2 * a, 2 * b); g.restore();
}

const PORCELANA = [[0, '#b7a787'], [.16, '#e4d8c0'], [.5, '#fbf6ea'], [.9, '#ffffff'], [1, '#e9dfcb']];
/**
 * WIELKI ŁUK: jeden okrąg o stałym promieniu na wszystkich ekranach. Przez dół ekranu zmienia tylko wysokość `kr` (od dołu do szczytu, px),
 * a w doku ten sam okrąg staje pionowo i jest krawędzią kolumny przy prawej stronie (`k`).
 */
export class Luk {
  ustaw(P) {
    const u = this.u = P.u; this.W = P.W; this.H = P.H; this.cx = P.W / 2; this.R = 3657 * u; this.polowa = (P.x1 - P.x0) / 2; this.m = Math.min(1, this.polowa / (960 * u));
    const wolna = P.x0 > 60 * u, prawa = wolna ? P.x1 + 40 * u : P.W; this.k = { wolna, prawa, lewa: prawa - (wolna ? 492 : 460) * u };      // na szerokim ekranie kolumna stoi w środkowym 16:9 i ma obie krawędzie
    return this;
  }
  /** Miejsce na łuku podane w jednostkach projektu od środka (na węższym ekranie ścieśnia się) → px planszy. */
  x(xu) { return this.cx + xu * this.m * this.u; }
  y(x, kr) { const d = Math.min(this.R, Math.abs(x - this.cx)); return this.H - kr + this.R - Math.sqrt(this.R * this.R - d * d); }
  kat(x) { return Math.asin(Math.max(-1, Math.min(1, (x - this.cx) / this.R))); }
  /** Lewa krawędź kolumny na wysokości y. */
  kx(y) { const d = y - this.H / 2; return this.k.lewa + this.R - Math.sqrt(this.R * this.R - d * d); }
  /** Ścieżka kawałka łuku [x0, x1] px, `w` px pod górną krawędzią. */
  odcinek(g, x0, x1, kr, w = 0) { g.beginPath(); g.arc(this.cx, this.H - kr + this.R, this.R - w, -Math.PI / 2 + this.kat(x0), -Math.PI / 2 + this.kat(x1)); }
  /** Rysunek w układzie miejsca na łuku: x wzdłuż, y do środka łuku (w dół). */
  na(g, x, kr, f) { g.save(); g.translate(x, this.y(x, kr)); g.rotate(this.kat(x)); f(g); g.restore(); }
  /** Porcelanowa wstęga na łuku, grubość `gr` px; `arkusz` — wszystko pod nią zalane porcelaną. Na szerokim ekranie sama wstęga zwęża się za przyrządami do zera. */
  wstega(g, kr, gr, arkusz = 0) {
    const { cx, H, R, u, W } = this, cy = H - kr + R, a = Math.asin(Math.min(1, (W / 2 + 40) / R)), p0 = -Math.PI / 2 - a, p1 = -Math.PI / 2 + a, kon = this.polowa + 10 * u, dl = 220 * u, was = W / 2 > kon + 4 && arkusz < .999, kr1 = Math.min(a, Math.asin((kon + dl) / R));
    const grub = (x) => gr * (1 - (1 - arkusz) * wygladz((Math.abs(x) - kon) / dl)), brzeg = (zn, od, dd) => { for (let i = 0; i <= 150; i++) { const q = od + (dd - od) * i / 150, s = Math.sin(q), r = R - gr / 2 + zn * grub(R * s) / 2; g.lineTo(cx + r * s, cy - r * Math.cos(q)); } };
    const ksztalt = () => { g.beginPath(); if (was) { const q = arkusz > .001 ? a : kr1; brzeg(1, -q, q); brzeg(-1, q, -q); } else { g.arc(cx, cy, R, p0, p1); g.arc(cx, cy, R - gr, p1, p0, true); } g.closePath(); };
    g.save(); g.shadowColor = `rgba(3,9,17,${.6 + .1 * arkusz})`; g.shadowBlur = (16 + 22 * arkusz) * u; g.shadowOffsetY = 0; ksztalt(); g.fillStyle = B.papier; g.fill(); g.restore();
    if (arkusz > .001) { g.save(); g.globalAlpha = Math.min(1, arkusz); g.beginPath(); g.arc(cx, cy, R - gr + 1, p0, p1); g.lineTo(cx + R, H + 9); g.lineTo(cx - R, H + 9); g.closePath(); const q = g.createLinearGradient(0, H - kr, 0, H); q.addColorStop(0, '#fbf7ee'); q.addColorStop(1, '#efe5d1'); g.fillStyle = q; g.fill(); g.restore(); }
    const q = g.createRadialGradient(cx, cy, R - gr, cx, cy, R); for (const [k, c] of PORCELANA) q.addColorStop(k, c);
    ksztalt(); g.fillStyle = q; g.fill();
    g.lineWidth = 1.1 * u; g.strokeStyle = 'rgba(5,14,26,.62)'; g.beginPath(); if (was) { const q = arkusz > .001 ? a : kr1; brzeg(1, -q, q); } else g.arc(cx, cy, R + .5 * u, p0, p1); g.stroke();
  }
  /** Cień pod łukiem w walce: obraz gry ciemnieje tylko pod przyrządami, a krawędź cienia chowa się pod wstęgą. */
  cien(g, kr, alfa = 1) {
    const { cx, H, R, W } = this, cy = H - kr + R, a = Math.asin(Math.min(1, (W / 2 + 40) / R)), q = g.createLinearGradient(0, H - kr, 0, H); q.addColorStop(0, 'rgba(3,6,11,.36)'); q.addColorStop(.4, 'rgba(3,6,11,.54)'); q.addColorStop(1, 'rgba(3,6,11,.72)');
    g.save(); g.globalAlpha = alfa; g.beginPath(); g.arc(cx, cy, R - 5 * this.u, -Math.PI / 2 - a, -Math.PI / 2 + a); g.lineTo(cx + R, H + 9); g.lineTo(cx - R, H + 9); g.closePath(); g.fillStyle = q; g.fill(); g.restore();
  }
  /** Kolumna doku: porcelana na prawo od pionowego łuku (na szerokim ekranie soczewka o dwóch krawędziach). */
  kolumna(g, gr) {
    const { H, R, u, k } = this, a = Math.asin((H / 2 + 40 * u) / R), xl = k.lewa + R, xp = k.prawa - R, y = H / 2, PI = Math.PI;
    const lewy = (r, wstecz) => g.arc(xl, y, r, wstecz ? PI - a : PI + a, wstecz ? PI + a : PI - a, !wstecz), prawy = (r, wstecz) => g.arc(xp, y, r, wstecz ? -a : a, wstecz ? a : -a, !wstecz);
    const calosc = () => { g.beginPath(); lewy(R, false); if (k.wolna) prawy(R, false); else { g.lineTo(k.prawa + 60 * u, H + 40 * u); g.lineTo(k.prawa + 60 * u, -40 * u); } g.closePath(); };
    g.save(); g.shadowColor = 'rgba(3,9,17,.7)'; g.shadowBlur = 38 * u; calosc(); let q = g.createLinearGradient(k.lewa, 0, k.prawa, 0); q.addColorStop(0, '#fbf7ee'); q.addColorStop(1, '#efe5d1'); g.fillStyle = q; g.fill(); g.restore();
    const wst = (x, f) => { q = g.createRadialGradient(x, y, R - gr, x, y, R); for (const [s, c] of PORCELANA) q.addColorStop(s, c); g.beginPath(); f(R, false); f(R - gr, true); g.closePath(); g.fillStyle = q; g.fill(); g.lineWidth = 1.1 * u; g.strokeStyle = 'rgba(5,14,26,.62)'; g.beginPath(); f(R + .5 * u, false); g.stroke(); };
    wst(xl, lewy); if (k.wolna) wst(xp, prawy);
  }
  /** Rowek na wstędze: granatowa oprawa, jasne dno i `ile` 0…1 wypełnienia. Ubytek widać jako biel w oprawie. */
  rowek(g, gr, ile, barwa, sciezka) {
    g.save(); g.lineCap = 'round';
    for (const [w, c, k] of [[gr + 3.2 * this.u, B.tusz, 1], [gr, '#fffdf6', ile < .996 ? 1 : 0], [gr + .9, barwa, ile]]) { if (!(k > .004)) continue; g.lineWidth = w; g.strokeStyle = c; sciezka(Math.min(1, k)); g.stroke(); }
    g.restore();
  }
  /** Rowek wzdłuż łuku na odcinku [x0, x1] px. */
  wpust(g, x0, x1, kr, w, gr, ile, barwa = B.tusz) { this.rowek(g, gr, ile, barwa, (k) => this.odcinek(g, x0, x0 + (x1 - x0) * k, kr, w)); }
  /** To samo na pionowej krawędzi kolumny, [y0, y1] px. */
  wpustPion(g, y0, y1, w, gr, ile, barwa = B.tusz) { const f = (y) => Math.PI - Math.asin((y - this.H / 2) / this.R); this.rowek(g, gr, ile, barwa, (k) => { g.beginPath(); g.arc(this.k.lewa + this.R, this.H / 2, this.R - w, f(y0), f(y0 + (y1 - y0) * k), true); }); }
}

/** Obrys znaku strony: wróg — romb, swój — koło, neutralny — kwadrat, wrak — krzyżyk. */
export function obrysStrony(g, strona, x, y, r) {
  g.beginPath();
  if (strona === 'wrog') { g.moveTo(x, y - 1.32 * r); g.lineTo(x + 1.08 * r, y); g.lineTo(x, y + 1.32 * r); g.lineTo(x - 1.08 * r, y); g.closePath(); }
  else if (strona === 'neutralny') g.rect(x - .9 * r, y - .9 * r, 1.8 * r, 1.8 * r);
  else if (strona === 'wrak') { const q = .85 * r; g.moveTo(x - q, y - q); g.lineTo(x + q, y + q); g.moveTo(x + q, y - q); g.lineTo(x - q, y + q); }
  else g.arc(x, y, r, 0, 7);
}
/** GODŁO — jeden znak strony w świecie, na radarze i na mapie. `pelne` 0…1: poziom wypełnienia = kadłub. */
export function godlo(g, strona, x, y, r, { u = 1, pelne = 1, barwa = STRONA[strona], obw = 2.2, linia = 1.9, tlo = 'rgba(5,14,26,.7)' } = {}) {
  g.save(); g.lineJoin = 'miter'; g.lineCap = 'round';
  if (obw) { g.lineWidth = (linia + 2 * obw) * u; g.strokeStyle = B.obw; obrysStrony(g, strona, x, y, r); g.stroke(); }
  if (strona !== 'wrak') { g.fillStyle = tlo; g.fill(); const h = 1.32 * r; g.save(); obrysStrony(g, strona, x, y, r); g.clip(); g.fillStyle = barwa; const k = strona === 'wrog' ? h : strona === 'neutralny' ? .9 * r : r; g.fillRect(x - 2 * r, y + k - 2 * k * pelne, 4 * r, 2 * k * pelne + 1); g.restore(); }
  obrysStrony(g, strona, x, y, r); g.lineWidth = linia * u; g.strokeStyle = barwa; g.stroke(); g.restore();
}
/** Linia z ciemną obwódką. */
export function kreska(g, pkt, u, barwa, gr = 1.5, obw = 1.7) {
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [w, c] of [[gr + 2 * obw, B.obw], [gr, barwa]]) { if (!w) continue; g.lineWidth = w * u; g.strokeStyle = c; g.beginPath(); pkt.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  g.restore();
}
/** Łuk elipsy z obwódką. */
export function lukEl(g, x, y, a, b, k0, k1, u, barwa, gr = 1.7, obw = 1.7, obr = 0) {
  g.save(); g.lineCap = 'round';
  for (const [w, c] of [[gr + 2 * obw, B.obw], [gr, barwa]]) { if (w <= 0 || (c === B.obw && !obw)) continue; g.lineWidth = w * u; g.strokeStyle = c; g.beginPath(); g.ellipse(x, y, a, b, obr, k0, k1); g.stroke(); }
  g.restore();
}
export const wygladz = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/** Obraz zmniejszany połówkami i pamiętany: jeden skok 1600 → 130 px gubi krawędzie i robi zęby. → rys(g, x, y, szer, kąt, przezroczystość) */
export function miniatura(src) {
  const o = new Image(); o.src = src; let gotowy = false; const pam = new Map(); o.onload = () => { gotowy = true; };
  const daj = (cel) => { let c = pam.get(cel); if (c) return c; let z = o, W = o.naturalWidth, H = o.naturalHeight; while (W > cel) { const n = Math.max(cel, W >> 1), h = Math.max(1, Math.round(H * n / W)); c = document.createElement('canvas'); c.width = n; c.height = h; const q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(z, 0, 0, n, h); z = c; W = n; H = h; } if (pam.size > 6) pam.clear(); pam.set(cel, z); return z; };
  return { get gotowy() { return gotowy; }, get prop() { return gotowy ? o.naturalHeight / o.naturalWidth : .4; }, rys(g, x, y, w, kat = 0, alfa = 1, sk = 1) { if (!gotowy) return; const h = w * this.prop; g.save(); g.translate(x, y); g.rotate(kat); g.globalAlpha *= alfa; g.imageSmoothingQuality = 'high'; g.drawImage(daj(Math.max(8, Math.round(w * sk))), -w / 2, -h / 2, w, h); g.restore(); } };
}
