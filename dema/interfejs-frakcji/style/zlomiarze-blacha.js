// ZŁOMIARZE — WARSZTAT: blachy z odzysku, spawy, litery z szablonu i bursztynowe szkło. Wszystko rysuje się RAZ na kanwie (rozmiar, rodzaj, ziarno),
// a co klatkę idą tylko ściegi spawu. Farba i blacha są płaskie: bez wypukłości i cieni pod klawiszem.
import { sciezkiNapisu } from '../kroj.js';
import { ulozNapis } from '/src/3d/propaganda/kroj.js';

export const B = Object.freeze({
  farba: '#f4b81c', bursztyn: '#ffb52e', bursztynCichy: '#b67a1f', krem: '#f3e8d2', sadza: '#0c0806', tusz: '#17120d', tarcza: '#c4dcff', zar: '#ff7a1c',
  wrog: '#ff4b33', swoj: '#4fd968', neutralny: '#4aa8ff', wrak: '#c9b28c', gracz: '#f4b81c',
  // farba z cudzych okrętów: przygaszona, żeby nasycona czerwień i błękit zostały dla stron
  cegla: '#86463a', granat: '#2b3446'
});
/** Losowość z ziarna: ta sama blacha przy każdym odświeżeniu. */
export function los(z) { let s = (z * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- LITERY Z SZABLONU ------------------------------------------------------------------------------------------------------------------
export const FARBA = Object.freeze({ gr: .205, szer: .84, r: .1, odstep: .205 }), PODPIS = Object.freeze({ gr: .165, szer: .74, r: .06, odstep: .2 });
/**
 * Mostki szablonu: [miejsce w szerokości znaku, od, do] w wysokościach od góry. Każde „oczko” dostaje JEDEN mostek, w kresce poziomej, nigdy przez cały
 * znak: 6 i 8 przecięte na wylot czytały się jak G i zero, a R z przerwą w nodze jak F.
 */
const GORNY = [0, .34], DOLNY = [.66, 1];
const MOST = { A: [[.49, .5, .92]], Ą: [[.49, .5, .92]], B: [[.42, ...GORNY], [.42, ...DOLNY]], D: [[.3, ...DOLNY]], O: [[.5, ...GORNY], [.5, ...DOLNY]], Ó: [[.5, ...GORNY], [.5, ...DOLNY]], P: [[.4, ...GORNY]], Q: [[.44, ...GORNY]], R: [[.38, ...GORNY]],
  0: [[.44, ...GORNY], [.44, ...DOLNY]], 4: [[.34, .5, 1]], 6: [[.43, ...DOLNY]], 8: [[.43, ...GORNY], [.43, ...DOLNY]], 9: [[.43, ...GORNY]] };
const pam = new Map(); let nr = 0;
function litery(tekst, styl, most) {
  const k = `${styl.gr}|${styl.szer}|${styl.r}|${most}|${tekst}`; let w = pam.get(k); if (w) return w;
  const s = sciezkiNapisu(tekst, styl), m = []; let zera = '';
  if (most) for (const { z, x } of ulozNapis(tekst, styl).znaki) {
    for (const [f, y0, y1] of MOST[z] || []) m.push([x + f * styl.szer - most / 2, y0, y1]);
    if (z === '0') { const c = x + .44 * styl.szer, e = .1 * styl.szer, q = .058; zera += `M${c - e - q} .69L${c - e + q} .69L${c + e + q} .31L${c + e - q} .31Z`; }      // zero przekreślone: nie pomyli się z literą O
  }
  w = { ...s, d: s.d + zera, p: null, okno: `M-9 0H999V1H-9Z${m.map(([x, y0, y1]) => `M${x.toFixed(3)} ${y0}V${y1}H${(x + most).toFixed(3)}V${y0}Z`).join('')}` };
  if (pam.size > 900) pam.clear(); pam.set(k, w); return w;
}
const grubyMost = (h) => (h >= 30 ? .075 : h >= 17 ? .085 : 0);
const svg = (s, opis, klasa) => { const id = `zl${++nr}`, W = (s.szer + .06).toFixed(3); return `<svg class="kr ${klasa}" role="img" aria-label="${String(opis).replace(/[<>&"]/g, '')}" viewBox="-.03 -.4 ${W} 1.66" style="height:1.66em;width:${W}em;margin:-.4em 0 -.26em" fill="currentColor"><clipPath id="${id}"><path clip-rule="evenodd" d="${s.okno}"/></clipPath><path clip-path="url(#${id})" d="${s.d}"/>${s.znaki ? `<path d="${s.znaki}"/>` : ''}</svg>`; };
/** Napis farbą jako <svg>: wysokość wersalika = 1em. `h` [u] decyduje, czy litery mają mostki (w drobnych zlewałyby się). */
export const maluj = (tekst, { styl = PODPIS, h = 16, klasa = '', most = grubyMost(h) } = {}) => svg(litery(tekst, styl, most), tekst, klasa);
/** Klawisz: jeden znak, którego nie wolno pomylić. „I” ma szeryfy, „O” jest okrągłe i zawsze z mostkami, więc nie jest ani kreską, ani zerem. */
export function klawisz(k, h = 16) {
  if (k === 'I') return svg({ d: 'M0 0H.66V.2H.44V.8H.66V1H0V.8H.22V.2H0Z', znaki: '', szer: .66, okno: 'M-9 0H999V1H-9Z' }, k, '');
  if (k === 'O') return maluj(k, { styl: { ...FARBA, szer: .9, r: .42 }, h, most: h < 30 ? .12 : .09 });
  return maluj(k, { styl: FARBA, h });
}
/** To samo na kanwie: (x, y) — brzeg i linia bazowa, `h` — wysokość wersalika [px], `obrys` [px] — ciemna obwódka. → szerokość [px]. */
export function malujNa(g, tekst, x, y, h, { styl = PODPIS, os = 'left', barwa = B.krem, obrys = 0, ciemna = B.sadza, u = 1 } = {}) {
  const s = litery(tekst, styl, grubyMost(h / u)), w = s.szer * h;
  if (!s.p) s.p = [new Path2D(s.d), new Path2D(s.znaki), new Path2D(s.okno)];
  g.save(); g.translate(x - (os === 'center' ? w / 2 : os === 'right' ? w : 0), y - h); g.scale(h, h);
  if (obrys) { const o = obrys / h; g.save(); g.beginPath(); g.rect(-9, -o, 9999, 1 + 2 * o); g.clip(); g.strokeStyle = ciemna; g.lineWidth = 2 * o; g.lineJoin = 'round'; g.stroke(s.p[0]); g.restore(); g.strokeStyle = ciemna; g.lineWidth = 2 * o; g.stroke(s.p[1]); }
  g.fillStyle = barwa; g.save(); g.clip(s.p[2], 'evenodd'); g.fill(s.p[0]); g.restore(); g.fill(s.p[1]); g.restore();
  return w;
}
export const szerNapisu = (tekst, h, styl = PODPIS) => litery(tekst, styl, 0).szer * h;
/** Zwykły tekst na kanwie z ciemną obwódką. */
export function pisz(g, t, x, y, font, barwa, { obrys = 0, os = 'left', ciemna = B.sadza } = {}) { g.font = font; g.textAlign = os; g.textBaseline = 'alphabetic'; if (obrys) { g.strokeStyle = ciemna; g.lineWidth = obrys * 2; g.lineJoin = 'round'; g.strokeText(t, x, y); } g.fillStyle = barwa; g.fillText(t, x, y); return g.measureText(t).width; }

// ---- KRAWĘDŹ CIĘTA PALNIKIEM --------------------------------------------------------------------------------------------------------------
/** Obrys płyty: punkty [x, y, 1 = krawędź do następnego punktu cięta palnikiem]. → Path2D */
export function wytnij(P, u, ziarno) {
  const r = los(ziarno), p = new Path2D(), n = P.length; let start = true;
  const daj = (x, y) => { if (start) { p.moveTo(x, y); start = false; } else p.lineTo(x, y); };
  for (let i = 0; i < n; i++) {
    const [ax, ay, tnij] = P[i], [bx, by] = P[(i + 1) % n]; daj(ax, ay);
    if (!tnij) continue;
    const l = Math.hypot(bx - ax, by - ay), nx = (by - ay) / l, ny = -(bx - ax) / l, k = Math.max(2, Math.round(l / (4.2 * u))); let f = 0;
    for (let j = 1; j < k; j++) { f = f * .55 + (r() - .5) * 1.5; const w = (r() < .05 ? -2.6 : 0) + f, t = (j + (r() - .5) * .4) / k; daj(ax + (bx - ax) * t + nx * w * u, ay + (by - ay) * t + ny * w * u); }
  }
  p.closePath(); return p;
}

// ---- BLACHY -----------------------------------------------------------------------------------------------------------------------------
let ziarnistosc = null;
function ziarna() { if (ziarnistosc) return ziarnistosc; const c = new OffscreenCanvas(192, 192), g = c.getContext('2d'), d = g.createImageData(192, 192), r = los(77); for (let i = 0; i < d.data.length; i += 4) { const v = r() < .5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = r() * 20; } g.putImageData(d, 0, 0); return (ziarnistosc = c); }
const RODZAJE = {
  biala: { tlo: '#cfcabd', kafle: ['#e4dfd3', '#d8d3c6', '#c4bfb2', '#b5b0a4', '#dcd8cc'], fuga: '#8a8477', krok: [34, 26], nit: '#6f6a5f' },
  mars: { tlo: '#555a60', kafle: ['#5f656b', '#4d5258', '#666c73', '#484d53', '#585e64'], fuga: '#2c3034', krok: [42, 30], nit: '#23262a' },
  dzwig: { tlo: '#d89d16', kafle: ['#dba21a', '#cf9412', '#e0aa26', '#c98f13'], fuga: '#8d640c', krok: [70, 54], nit: '#6a4a08' },
  stal: { tlo: '#868b8e', kafle: ['#8d9295', '#7f8487', '#969b9e'], fuga: '#565a5d', krok: [90, 60], nit: '#45494c' },
  rdza: { tlo: '#3d291d', kafle: ['#493123', '#38261b', '#54392a', '#2f211a', '#432d20', '#5d3f2c', '#2a2320'], fuga: '#1c130e', krok: [40, 34], nit: '#18100b' },
  kontener: { tlo: '#7b2d28', kafle: ['#7f302a', '#742a25'], fuga: '#4a1a17', krok: [200, 200], nit: '#35110f', fala: true },
  morski: { tlo: '#2f5f59', kafle: ['#33665f', '#2b5852'], fuga: '#1a3a36', krok: [200, 200], nit: '#132a27', fala: true },
  czarna: { tlo: '#211d1a', kafle: ['#25201c', '#1d1917', '#2a2420', '#1a1614'], fuga: '#0f0c0a', krok: [64, 40], nit: '#0b0908' }
};
/** Pasy ostrzegawcze: żółte i czarne, ukośne, w prostokącie. */
export function pasy(g, x, y, w, h, u, { krok = 15, a = '#e2a81d', b = '#15110d', kat = 1 } = {}) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = a; g.fillRect(x, y, w, h); g.fillStyle = b; const k = krok * u; for (let i = -Math.ceil(h / k) - 1; i * k < w + h; i += 1) if (i % 2 === 0) { const q = x + i * k; g.beginPath(); g.moveTo(q, y + (kat > 0 ? h : 0)); g.lineTo(q + k, y + (kat > 0 ? h : 0)); g.lineTo(q + k + h, y + (kat > 0 ? 0 : h)); g.lineTo(q + h, y + (kat > 0 ? 0 : h)); g.fill(); } g.restore(); }
/**
 * Płyta z odzysku w obrysie `p` i prostokącie (x, y, w, h) [px].
 * o: { rodzaj, ziarno, u, ozdoba(g) — malowanie właściwe dla kawałka, nity: [góra, dół] | null, zuzycie 0…1, obrys [u], skala kafli }
 */
export function blacha(g, p, x, y, w, h, { rodzaj, ziarno = 1, u, ozdoba = null, nity = true, zuzycie = 1, obrys = 2.4, skala = 1, przygas = 0 }) {
  const R = RODZAJE[rodzaj], r = los(ziarno * 31 + 7);
  g.save(); g.clip(p); g.fillStyle = R.tlo; g.fillRect(x, y, w, h);
  // sekcje poszycia: nierówne kafle w rzędach
  for (let yy = y - r() * 14 * u; yy < y + h;) { const hh = R.krok[1] * skala * u * (.7 + r() * .7); for (let xx = x - r() * 30 * u; xx < x + w;) { const ww = R.krok[0] * skala * u * (.55 + r() * .95); g.fillStyle = R.kafle[(r() * R.kafle.length) | 0]; g.fillRect(xx, yy, ww, hh); g.strokeStyle = R.fuga; g.globalAlpha = .55; g.lineWidth = Math.max(.7, .9 * u); g.strokeRect(xx, yy, ww, hh); g.globalAlpha = 1; xx += ww; } yy += hh; }
  if (R.fala) for (let xx = x; xx < x + w; xx += 11 * u) { g.fillStyle = '#0000002e'; g.fillRect(xx, y, 3.2 * u, h); g.fillStyle = '#ffffff12'; g.fillRect(xx + 6 * u, y, 2.4 * u, h); }
  if (rodzaj === 'stal') { for (let i = 0; i < h / u * 1.6; i++) { g.fillStyle = r() < .5 ? '#ffffff' : '#000000'; g.globalAlpha = .03 + r() * .05; g.fillRect(x + (r() - .3) * w, y + r() * h, w * (.2 + r() * .7), .8 * u); } g.globalAlpha = 1; }
  ozdoba?.(g, r);
  // zacieki i zadrapania
  for (let i = 0, n = w * h / (u * u) / 900 * zuzycie; i < n; i++) { const xx = x + r() * w, l = (10 + r() * 34) * u, yy = y + r() * h * .6, q = g.createLinearGradient(0, yy, 0, yy + l); q.addColorStop(0, `rgba(58,34,18,${.10 + r() * .16})`); q.addColorStop(1, 'rgba(58,34,18,0)'); g.fillStyle = q; g.fillRect(xx, yy, (1 + r() * 2.6) * u, l); }
  for (let i = 0, n = w * h / (u * u) / 1500 * zuzycie; i < n; i++) { const a = r() * 6.3, l = (4 + r() * 20) * u, xx = x + r() * w, yy = y + r() * h; g.strokeStyle = r() < .6 ? 'rgba(255,240,215,.20)' : 'rgba(20,12,6,.3)'; g.lineWidth = (.5 + r() * .5) * u; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + Math.cos(a) * l, yy + Math.sin(a) * l * .5); g.stroke(); }
  g.globalAlpha = .75; g.fillStyle = g.createPattern(ziarna(), 'repeat'); g.fillRect(x, y, w, h); g.globalAlpha = 1;
  // farba obita przy krawędziach: spod niej widać surówkę
  g.strokeStyle = 'rgba(30,18,10,.55)'; g.lineWidth = 5 * u; g.setLineDash([3 * u, 9 * u, 11 * u, 15 * u, 5 * u, 6 * u, 1.5 * u, 19 * u]); g.lineDashOffset = r() * 60 * u; g.stroke(p);
  g.strokeStyle = rodzaj === 'biala' ? 'rgba(120,84,52,.8)' : 'rgba(200,170,130,.35)'; g.lineWidth = 2.6 * u; g.setLineDash([2 * u, 17 * u, 6 * u, 12 * u, 1 * u, 21 * u]); g.lineDashOffset = r() * 60 * u; g.stroke(p); g.setLineDash([]);
  if (nity) { const krok = 24 * u, m = 7.5 * u, n = Math.max(2, Math.round((w - 2 * m) / krok)); for (const yy of Array.isArray(nity) ? nity : [y + h - m]) for (let i = 0; i <= n; i++) nit(g, x + m + (w - 2 * m) * i / n, yy, u, R.nit); }
  if (przygas) { g.fillStyle = `rgba(8,5,3,${przygas})`; g.fillRect(x, y, w, h); }
  g.restore();
  if (obrys) { g.strokeStyle = B.sadza; g.lineWidth = obrys * u; g.lineJoin = 'round'; g.stroke(p); }
}
export function nit(g, x, y, u, barwa = '#1a130e') { g.fillStyle = barwa; g.beginPath(); g.arc(x, y, 2.3 * u, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,240,215,.28)'; g.lineWidth = .8 * u; g.beginPath(); g.arc(x, y, 1.5 * u, 3.4, 5.6); g.stroke(); }
/** Ozdoby, po których poznać, z czyjego okrętu jest kawałek: (g, x, y, w, h, u). Leżą przy prawym brzegu, poza napisami. */
export const POCHODZENIE = {
  biala: (g, x, y, w, h, u) => { g.fillStyle = B.granat; g.beginPath(); g.moveTo(x + w - 30 * u, y); g.lineTo(x + w - 11 * u, y); g.lineTo(x + w - 25 * u, y + h); g.lineTo(x + w - 44 * u, y + h); g.fill(); g.strokeStyle = '#b98a35'; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(x + w - 6 * u, y); g.lineTo(x + w - 20 * u, y + h); g.stroke(); },
  mars: (g, x, y, w, h, u) => { g.fillStyle = B.cegla; g.fillRect(x, y + h * .13, w, 9 * u); g.fillStyle = '#d6d2ca'; g.fillRect(x, y + h * .13 + 11 * u, w, 1.8 * u); },
  dzwig: (g, x, y, w, h, u) => pasy(g, x + w - 24 * u, y, 24 * u, h, u, { krok: 13 }),
  stal: (g, x, y, w, h, u) => { const q = g.createLinearGradient(0, y, 0, y + 46 * u); q.addColorStop(0, '#c89a4acc'); q.addColorStop(.22, '#9a5a4aaa'); q.addColorStop(.42, '#5d4a86aa'); q.addColorStop(.7, '#3f6f9a77'); q.addColorStop(1, '#3f6f9a00'); g.fillStyle = q; g.fillRect(x, y, w, 46 * u); },
  kontener: () => {}, morski: () => {}, rdza: () => {}, czarna: () => {}
};

// ---- SZKŁO --------------------------------------------------------------------------------------------------------------------------------
/** Stary bursztynowy ekran: ciemne szkło w gumowej uszczelce, linie kineskopu. */
export function szklo(g, x, y, w, h, u, { r = 5, jasne = false, zar = .12 } = {}) {
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, r * u); g.fillStyle = '#080503'; g.fill(); g.beginPath(); g.roundRect(x + 2.4 * u, y + 2.4 * u, w - 4.8 * u, h - 4.8 * u, Math.max(1, r - 2) * u); g.clip();
  g.fillStyle = jasne ? '#ffb02a' : '#170e04'; g.fillRect(x, y, w, h);
  if (!jasne) { const q = g.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, Math.max(w, h) * .62); q.addColorStop(0, `rgba(255,150,30,${zar})`); q.addColorStop(1, 'rgba(255,120,10,0)'); g.fillStyle = q; g.fillRect(x, y, w, h); }
  g.fillStyle = jasne ? 'rgba(120,60,0,.12)' : 'rgba(0,0,0,.26)'; for (let yy = y; yy < y + h; yy += 3 * u) g.fillRect(x, yy, w, 1.1 * u); g.restore();
}

// ---- SPAW: jeden język postępu --------------------------------------------------------------------------------------------------------------
const TEMP = (() => { const w = [], k = [[0, [201, 133, 50]], [.35, [232, 112, 28]], [.7, [255, 178, 60]], [1, [255, 246, 214]]]; for (let i = 0; i <= 32; i++) { const t = i / 32, j = k.findIndex((q) => q[0] >= t) || 1, a = k[Math.max(0, j - 1)], b = k[j], f = (t - a[0]) / (b[0] - a[0] || 1); w.push(`rgb(${a[1].map((v, n) => Math.round(v + (b[1][n] - v) * f)).join()})`); } return w; })();
/**
 * Ścieg spawu wzdłuż łamanej `P` [[x, y]…]: do `postep` położony, na czole żar, dalej sucha szczelina. Tym samym ściegiem idzie ładowanie broni,
 * podróż, przylot i wymiana. o: { u, postep, gr [u], barwa — stała zamiast żaru, zar — cały ścieg rozgrzany (broń w ręce, gotowa), obwodka }
 */
export function spaw(g, P, { u, postep = 1, gr = 7, barwa = null, zar = false, cichy = false, obwodka = 2.2 }) {
  let L = 0; const D = [0]; for (let i = 1; i < P.length; i++) { L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); D.push(L); }
  g.lineCap = 'butt'; g.lineJoin = 'round'; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = B.sadza; g.lineWidth = (gr + obwodka * 2) * u; g.stroke();
  const krok = gr * .62 * u, n = Math.max(1, Math.floor(L / krok)), czolo = postep * L; let j = 1, fx = 0, fy = 0, jest = false;
  for (let i = 0; i <= n; i++) {
    const s = i / n * L; while (j < P.length - 1 && D[j] < s) j++; const a = P[j - 1], b = P[j], f = (s - D[j - 1]) / (D[j] - D[j - 1] || 1), x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, k = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const lezy = s <= czolo + .01; if (lezy) { fx = x; fy = y; jest = true; }
    if (!lezy) { g.fillStyle = 'rgba(150,120,92,.34)'; g.beginPath(); g.ellipse(x, y, .8 * u, gr * .26 * u, k, 0, 7); g.fill(); continue; }
    const t = postep >= 1 ? (zar ? .74 : cichy ? 0 : .3) : Math.max(cichy ? 0 : .12, 1 - (czolo - s) / (58 * u));
    g.fillStyle = barwa || TEMP[Math.round(t * 32)]; g.beginPath(); g.ellipse(x, y, krok * .72, gr * .5 * u, k, 0, 7); g.fill();
    g.strokeStyle = 'rgba(40,16,2,.5)'; g.lineWidth = .8 * u; g.beginPath(); g.ellipse(x, y, krok * .72, gr * .46 * u, k, 2.2, 4.1); g.stroke();
  }
  if (jest && !barwa && postep < 1 && postep > 0) { const q = g.createRadialGradient(fx, fy, 0, fx, fy, gr * 2.4 * u); q.addColorStop(0, 'rgba(255,244,205,.95)'); q.addColorStop(.25, 'rgba(255,176,60,.6)'); q.addColorStop(1, 'rgba(255,100,10,0)'); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.beginPath(); g.arc(fx, fy, gr * 2.4 * u, 0, 7); g.fill(); g.restore(); }
}
/** Taśma z dopiskiem markerem na kanwie: (x, y) — środek. */
export function tasma(g, t, x, y, u, { h = 15, os = 'center' } = {}) {
  g.save(); g.font = `700 ${h * u}px "Ink Free","Segoe Print",cursive`; const w = g.measureText(t).width + 16 * u, k = h * 1.28 * u; g.translate(os === 'left' ? x + w / 2 : os === 'right' ? x - w / 2 : x, y); g.rotate(-.022); const r = los(t.length * 7 + t.charCodeAt(0)), p = new Path2D(); p.moveTo(-w / 2, -k / 2); p.lineTo(w / 2 - r() * 3 * u, -k / 2); for (let i = 1; i < 5; i++) p.lineTo(w / 2 - (i % 2 ? 3.4 : 0) * u, -k / 2 + k * i / 5); p.lineTo(w / 2 - 2 * u, k / 2); p.lineTo(-w / 2 + 1 * u, k / 2); for (let i = 4; i > 0; i--) p.lineTo(-w / 2 + (i % 2 ? 3.4 : 0) * u, -k / 2 + k * i / 5); p.closePath();
  g.strokeStyle = 'rgba(12,8,6,.8)'; g.lineWidth = 2.4 * u; g.lineJoin = 'round'; g.stroke(p); g.fillStyle = '#e0d09e'; g.fill(p); g.fillStyle = 'rgba(255,250,225,.25)'; g.fillRect(-w / 2 + 4 * u, -k / 2 + 1.5 * u, w - 8 * u, k * .3); g.fillStyle = '#1c1712'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 1 * u); g.restore(); return w;
}
/** Punkty łuku do ściegu. */
export const luk = (cx, cy, rx, a0, a1, ry = rx, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });

/** Obraz wczytany raz na stronę: ekran otwarty drugi raz ma okręt od pierwszej klatki. */
const obrazy = new Map();
export function wczytaj(src) { let i = obrazy.get(src); if (!i) { i = new Image(); i.src = src; obrazy.set(src, i); } return i; }
/** Kanwa w pamięci z kontekstem w px planszy. */
export function kanwa(w, h, d) { const c = new OffscreenCanvas(Math.max(1, Math.round(w * d)), Math.max(1, Math.round(h * d))), g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return { c, g, w, h }; }
