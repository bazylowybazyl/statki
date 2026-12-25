// PALMA NOVA: NAPISY I IKONY hologramów, neonów i ekranów w jednej teksturze pól odległości R8 (moduł czysty: bez three i DOM).
// Litery daje krój propagandy ringu (`src/3d/propaganda/kroj.js`), więc całe miasto pisze jednym pismem. Każdy napis zajmuje jedno okno z marginesem:
// hologram marszczy i pogłębia litery przesunięciem próbki, a w marginesie nie ma sąsiada. Wartość 0,5 = krawędź, `ZASIEG` w wysokościach wersalika.
import { STYLE_KROJU, odlegloscOdZnaku, przygotujZnak, ulozNapis } from '../propaganda/kroj.js';

export const ZASIEG = .20;
/** Pismo miasta: krój Terra Novy grubszą kreską, bo hologram czyta się z pięciu kilometrów (litera ma wtedy 25 pikseli). */
const STYL = Object.freeze({ ...STYLE_KROJU.dumny, gr: .195, odstep: .215 });
/** Marginesy okna w wysokościach wersalika: boki, dół (ogonki), góra (kreski). */
export const MARGINES = Object.freeze({ bok: .30, dol: .36, gora: .52 });
const W0 = 2048, TAU = Math.PI * 2;

// ── Ikony: pole odległości w kwadracie −0,5…0,5, ujemne w środku ──
const kolo = (x, y, r) => Math.sqrt(x * x + y * y) - r, pas = (d, w) => Math.abs(d) - w, i_ = Math.max, u_ = Math.min;
const odc = (x, y, ax, ay, bx, by, r) => { const dx = bx - ax, dy = by - ay, t = i_(0, u_(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - ax - dx * t, y - ay - dy * t) - r; };
const pudlo = (x, y, w, h, r = 0) => { const a = Math.abs(x) - w + r, b = Math.abs(y) - h + r; return Math.hypot(i_(a, 0), i_(b, 0)) + u_(i_(a, b), 0) - r; };
const lamana = (x, y, P, r) => { let d = 9; for (let i = 1; i < P.length; i++) d = u_(d, odc(x, y, ...P[i - 1], ...P[i], r)); return d; };
const krzywa = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
/** Serce: czubek w (0, 0), wysokość ok. 1,1 · s. */
const serce = (x, y, s) => { const a = Math.abs(x) / s, b = y / s, q = i_(a + b, 0) / 2; return s * (a + b > 1 ? Math.hypot(a - .25, b - .75) - .35355 : u_(Math.hypot(a, b - 1), Math.hypot(a - q, b - q)) * (a > b ? 1 : -1)); };
const PIEN = krzywa(8, (t) => [-.10 + .16 * t * t, -.44 + .62 * t]);
const LISCIE = [[-.40, .02], [-.30, .30], [.02, .44], [.34, .34], [.46, .08]].map(([x, y]) => krzywa(7, (t) => { const a = .06, b = .18, mx = (a + x) / 2, my = i_(b, y) + .13; return [a * (1 - t) ** 2 + 2 * mx * t * (1 - t) + x * t * t, b * (1 - t) ** 2 + 2 * my * t * (1 - t) + y * t * t]; }));
const PETLA = krzywa(40, (t) => { const a = t * TAU * 1.5 - TAU * .5; return t < .1 ? [-.48 + t * 3.2, -.34] : t > .9 ? [.16 + (t - .9) * 3.2, -.34] : [.24 * Math.sin((t - .1) / .8 * TAU) + (t - .5) * .42, -.02 - .32 * Math.cos((t - .1) / .8 * TAU)]; });
const FALA = (y0, f) => krzywa(24, (t) => [-.46 + .92 * t, y0 + .075 * Math.sin(t * TAU * 2 + f)]);
const F1 = [FALA(.22, 0), FALA(0, 1.2), FALA(-.22, 2.4)];
export const IKONY = Object.freeze({
  palma: (x, y) => { let d = lamana(x, y, PIEN, .042 - .01 * y); for (const l of LISCIE) for (let i = 1; i < l.length; i++) { const t = i / (l.length - 1); d = u_(d, odc(x, y, ...l[i - 1], ...l[i], .052 * Math.sin(Math.PI * (.18 + .72 * t)))); } return u_(d, kolo(x - .07, y - .13, .045)); },
  slonce: (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x) / TAU * 12, k = Math.abs(a - Math.round(a)) * TAU / 12 * r; return u_(r - .20, i_(k - .026, .27 - r, r - .44)); },
  kolo: (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x) / TAU * 8, k = Math.abs(a - Math.round(a)) * TAU / 8 * r; let d = u_(pas(r - .34, .035), i_(k - .016, r - .34), r - .07); for (let i = 0; i < 8; i++) { const q = i * TAU / 8; d = u_(d, pudlo(x - .42 * Math.cos(q), y - .42 * Math.sin(q) + .02, .055, .045, .03)); } return d; },
  petla: (x, y) => { const d = lamana(x, y, PETLA, .034); return u_(d, pudlo(x - .02, y - .31, .11, .045, .04)); },
  kapelusz: (x, y) => { const X = x * .97 + y * .24, Y = y * .97 - x * .24; const rondo = (Math.hypot(X / .47, (Y + .12) / .105) - 1) * .105, denko = i_(pudlo(X, Y - .06, .22 - .10 * (Y - .06), .20, .12), .035 - Math.abs(Y + .02) + .0); return u_(rondo, denko); },
  ryba: (x, y) => { const X = x * .95 + y * .30, Y = y * .95 - x * .30, cialo = (Math.hypot((X - .06) / .34, Y / .115) - 1) * .115, ogon = u_(lamana(X, Y, [[-.24, 0], [-.44, .17]], .035), lamana(X, Y, [[-.24, 0], [-.42, -.13]], .032)), pl = i_(odc(X, Y, .10, .04, -.16, .40, .075), -(Y - .06)), p2 = i_(odc(X, Y, .10, -.04, -.10, -.26, .05), Y + .06); return i_(u_(cialo, ogon, pl, p2), .030 - Math.hypot(X - .28, Y - .025)); },
  zeton: (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x) / TAU * 8, k = Math.abs(a - Math.round(a)) * TAU / 8 * r; let d = i_(r - .45, .33 - r); d = i_(d, .055 - k); const s = Math.atan2(y, x) - r * 9, q = s / TAU * 3; const w = Math.abs(q - Math.round(q)) * TAU / 3 * r; return u_(d, i_(w - .05 - r * .12, r - .27), pas(r - .305, .012)); },
  meduza: (x, y) => { const dz = i_(kolo(x, (y - .06) * .92, .33), .06 - y), b = Math.abs(y - .05) - .028; let d = u_(i_(dz, -.02 - 1), i_(b, Math.abs(x) - .335)); for (let i = -2; i <= 2; i++) { const cx = i * .125 + .035 * Math.sin(y * 17 + i * 1.7); d = u_(d, i_(Math.abs(x - cx) - .024 * (1 + (y + .1) * .8), y - .04, -.43 + Math.abs(i) * .05 - y)); } return d; },
  karty: (x, y) => { let d = 9; for (let i = -1; i <= 1; i++) { const a = -i * .42, c = Math.cos(a), s = Math.sin(a), Y = y + .46, px = x * c - Y * s, py = x * s + Y * c - .56, k = pudlo(px, py, .17, .25, .04); d = u_(i_(d, .026 - k), i === 1 ? i_(k, -serce(px, py + .11, .19)) : k); } return d; },
  nuta: (x, y) => { const gl = (a, b) => { const X = (x - a) * .93 + (y - b) * .37, Y = (y - b) * .93 - (x - a) * .37; return (Math.hypot(X / .125, Y / .092) - 1) * .092; }; return u_(gl(-.22, -.30), gl(.20, -.20), odc(x, y, -.115, -.27, -.115, .28, .024), odc(x, y, .305, -.17, .305, .38, .024), i_(Math.abs(x - .095) - .234, Math.abs(y - .285 - (x - .095) * .238) - .062)); },
  parasol: (x, y) => { const X = x * .96 + (y + .1) * .27, Y = (y + .1) * .96 - x * .27, cz = i_(kolo(X, Y - .02, .40), .02 - Y), f = Math.abs(((X / .20 + 10.5) % 1) - .5) * .20; return u_(i_(cz, .012 - f * (Y > .03 ? 1 : 9)), odc(X, Y, 0, .02, 0, -.42, .022), pudlo(x, y + .45, .36, .020, .02)); },
  statek: (X, y) => { const x = X * 1.12, kad = i_(Math.abs(y + .15) - .115, x * .86 + y * .5 - .42, -x * .95 + y * .3 - .42), p1 = pudlo(x + .05, y - .015, .29, .035, .02), p2 = pudlo(x + .07, y - .105, .22, .035, .02), k1 = pudlo(x + .16 - (y - .2) * -.22, y - .23, .042, .072, .01), k2 = pudlo(x - .03 - (y - .2) * -.22, y - .23, .042, .072, .01); return u_(kad, p1, p2, k1, k2, lamana(x, y, krzywa(20, (t) => [-.47 + .94 * t, -.36 + .03 * Math.sin(t * TAU * 3)]), .022)); },
  muszla: (x, y) => { const Y = y + .30, r = Math.hypot(x, Y), a = Math.atan2(x, Y), brzeg = .64 + .035 * Math.abs(Math.cos(a * 6.4)), q = a / .245, k = Math.abs(q - Math.round(q)) * .245 * r, d = i_(r - brzeg, (Math.abs(a) - 1.02) * r, .15 - r, r > .2 ? .012 - k : -9); return u_(d, pudlo(x, y + .27, .12, .055, .04)); },
  fala: (x, y) => u_(...F1.map((P) => lamana(x, y, P, .042)))
});

/**
 * Atlas: { dane, W, H, napisy: Map tekst → okno, ikony: { nazwa → okno } }. Okno: u0, u1, v0, v1 (v rośnie w dół tekstury), szer — długość napisu,
 * oknoSzer i oknoWys w wysokościach wersalika, lewy — gdzie w oknie zaczyna się napis; dla ikony wersalik = bok kwadratu ikony.
 */
export function zlozAtlasMiasta(wiersze, ikony = Object.keys(IKONY), bokIkony = 120) {
  const M = MARGINES, lista = wiersze.map(({ t, px }) => { const u = ulozNapis(t, STYL, .02); return { t, px, u, w: Math.ceil((u.szer + 2 * M.bok) * px), h: Math.ceil((1 + M.dol + M.gora) * px) }; }).concat(ikony.map((n) => ({ ikona: n, px: bokIkony, w: Math.ceil(bokIkony * 1.24), h: Math.ceil(bokIkony * 1.24) })));
  lista.sort((a, b) => b.h - a.h || b.w - a.w); const pol = [];      // półki od najwyższej; napis wchodzi na pierwszą, na której się mieści
  for (const l of lista) { let p = pol.find((q) => q.h >= l.h && q.h <= l.h * 1.35 && q.x + l.w + 2 <= W0); if (!p) { const y = pol.length ? pol.at(-1).y + pol.at(-1).h + 2 : 1; pol.push(p = { x: 1, y, h: l.h }); } l.x = p.x; l.y = p.y; p.x += l.w + 2; }
  const H = Math.ceil((pol.at(-1).y + pol.at(-1).h + 1) / 4) * 4, dane = new Uint8Array(W0 * H), napisy = new Map(), wy = {}, litery = new Map();
  const zapis = (o, d) => { const v = Math.max(0, Math.min(255, Math.round((.5 - d / (2 * ZASIEG)) * 255))); if (v > dane[o]) dane[o] = v; };
  // litera liczy się raz na wielkość, napis ją tylko przepisuje
  const litera = (z, px) => { const k = z + px; let q = litery.get(k); if (!q) { const Z = przygotujZnak(z, STYL), w = Math.ceil((ulozNapis(z, STYL).szer + 2 * ZASIEG) * px), h = Math.ceil((1 + M.dol + M.gora) * px), b = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) b[j * w + i] = odlegloscOdZnaku(Z, (i + .5) / px - ZASIEG, (h - j - .5) / px - M.dol); litery.set(k, q = { b, w, h }); } return q; };
  for (const l of lista) {
    const okno = { u0: l.x / W0, u1: (l.x + l.w) / W0, v0: l.y / H, v1: (l.y + l.h) / H, px: l.px, oknoSzer: l.w / l.px, oknoWys: l.h / l.px };
    if (l.ikona) { const f = IKONY[l.ikona], n = l.w; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) zapis((l.y + j) * W0 + l.x + i, f((i + .5 - n / 2) / l.px, (n / 2 - j - .5) / l.px)); wy[l.ikona] = okno; continue; }
    for (const { z, x } of l.u.znaki) { const q = litera(z, l.px), x0 = l.x + Math.round((M.bok + x - ZASIEG) * l.px); for (let j = 0; j < q.h; j++) for (let i = 0; i < q.w; i++) if (x0 + i > l.x && x0 + i < l.x + l.w) zapis((l.y + j) * W0 + x0 + i, q.b[j * q.w + i]); }
    napisy.set(l.t, Object.assign(okno, { szer: l.u.szer, lewy: M.bok, znaki: l.u.znaki }));
  }
  return { dane, W: W0, H, napisy, ikony: wy };
}
