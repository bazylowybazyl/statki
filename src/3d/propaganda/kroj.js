// KRÓJ LITER PROPAGANDY — litery jako dane (moduł czysty: bez three, DOM i pliku czcionki). Geometryczne wersaliki o stałej
// grubości kreski, w tym samym duchu co stalowe litery na bramach ringu (`napis` w scripts/blender/r01-terra-nova.py), z pełnymi
// polskimi znakami. Frakcja dostaje własny charakter przez liczby `STYLE_KROJU` (grubość, szerokość, promień narożnika),
// a nie przez osobną czcionkę. Z kresek powstaje pole odległości (SDF): litera zostaje ostra w każdym powiększeniu.
//
// Znak = { w: szerokość pola, k: [kreski] }, wysokość wersalika 1, linia bazowa y = 0. Kreska = łamana [x, y] w osi pióra,
// punkt z trzecią liczbą — narożnik zaokrąglany tym ułamkiem promienia stylu; `z: 1` — zamknięta.

export const STYLE_KROJU = Object.freeze({
  dumny: Object.freeze({ gr: .150, szer: 1, r: .26, odstep: .20 }),     // Terra Nova: szeroki, spokojny, miękkie narożniki
  lekki: Object.freeze({ gr: .092, szer: 1, r: .26, odstep: .30 }),     // Terra Nova: podpisy
  ostry: Object.freeze({ gr: .205, szer: .80, r: .05, odstep: .19 })    // Mars: ciasny, ciężki, kanciasty
});

const O = [[.5, 0, 1], [.06, 0, 1], [.06, 1, 1], [.94, 1, 1], [.94, 0, 1]];
const L = (w, ...k) => ({ w, k });
const Z = {
  A: L(.98, [[.02, 0], [.41, 1], [.57, 1], [.96, 0]], [[.13, .28], [.85, .28]]),
  B: L(.88, { z: 1, p: [[.06, 0], [.06, 1], [.76, 1, .8], [.76, .53, .8], [.06, .53]] }, [[.5, .53], [.84, .53, .9], [.84, 0, .9], [.06, 0]]),
  C: L(.9, [[.88, .74], [.88, 1, 1], [.06, 1, 1], [.06, 0, 1], [.88, 0, 1], [.88, .26]]),
  D: L(.94, { z: 1, p: [[.06, 0], [.06, 1], [.9, 1, 1.35], [.9, 0, 1.35]] }),
  E: L(.8, [[.78, 1], [.06, 1], [.06, 0], [.78, 0]], [[.06, .52], [.68, .52]]),
  F: L(.76, [[.76, 1], [.06, 1], [.06, 0]], [[.06, .5], [.66, .5]]),
  G: L(.94, [[.9, .76], [.9, 1, 1], [.06, 1, 1], [.06, 0, 1], [.9, 0, 1], [.9, .48], [.52, .48]]),
  H: L(.94, [[.06, 0], [.06, 1]], [[.88, 0], [.88, 1]], [[.06, .51], [.88, .51]]),
  I: L(.2, [[.1, 0], [.1, 1]]),
  J: L(.7, [[.64, 1], [.64, 0, 1], [.02, 0, 1], [.02, .3]]),
  K: L(.9, [[.06, 0], [.06, 1]], [[.86, 1], [.09, .37]], [[.40, .62], [.88, 0]]),
  L: L(.74, [[.06, 1], [.06, 0], [.74, 0]]),
  M: L(1.12, [[.06, 0], [.06, 1], [.19, 1], [.51, .3], [.61, .3], [.93, 1], [1.06, 1], [1.06, 0]]),
  N: L(.96, [[.06, 0], [.06, 1], [.2, 1], [.76, 0], [.9, 0], [.9, 1]]),
  O: L(1, { z: 1, p: O }),
  P: L(.84, [[.06, 0], [.06, 1], [.82, 1, .95], [.82, .42, .95], [.06, .42]]),
  Q: L(1, { z: 1, p: O }, [[.62, .3], [1, -.06]]),
  R: L(.88, [[.06, 0], [.06, 1], [.82, 1, .95], [.82, .44, .95], [.06, .44]], [[.48, .44], [.86, 0]]),
  S: L(.86, [[.82, .76], [.82, 1, 1], [.05, 1, .95], [.05, .52, .95], [.82, .52, .95], [.82, 0, .95], [.04, 0, 1], [.04, .24]]),
  T: L(.86, [[0, 1], [.86, 1]], [[.43, 1], [.43, 0]]),
  U: L(.94, [[.06, 1], [.06, 0, 1], [.88, 0, 1], [.88, 1]]),
  V: L(.96, [[.02, 1], [.41, 0], [.55, 0], [.94, 1]]),
  W: L(1.36, [[.02, 1], [.3, 0], [.42, 0], [.63, .84], [.73, .84], [.94, 0], [1.06, 0], [1.34, 1]]),
  X: L(.92, [[.04, 0], [.88, 1]], [[.04, 1], [.88, 0]]),
  Y: L(.92, [[.02, 1], [.46, .46]], [[.9, 1], [.46, .46]], [[.46, .50], [.46, 0]]),
  Z: { w: .88, x: [.03, .85], k: [[[.03, 1], [.85, 1]], [[.03, 0], [.85, 0]], [[.77, 1], [.11, 0]]] },
  0: L(.88, { z: 1, p: [[.44, 0, 1], [.05, 0, 1], [.05, 1, 1], [.83, 1, 1], [.83, 0, 1]] }),
  1: L(.46, [[.02, .82], [.18, 1], [.32, 1], [.32, 0]]),
  2: L(.84, [[.05, .74], [.05, 1, 1], [.8, 1, 1], [.8, .5, 1], [.05, .5, 1], [.05, 0], [.82, 0]]),
  3: L(.84, [[.05, .78], [.05, 1, 1], [.78, 1, .9], [.78, .53, .9], [.3, .53]], [[.46, .53], [.82, .53, .9], [.82, 0, 1], [.04, 0, 1], [.04, .22]]),
  4: L(.88, [[.66, 0], [.66, 1], [.52, 1], [.05, .42], [.05, .25], [.88, .25]]),
  5: L(.84, [[.78, 1], [.07, 1], [.07, .57], [.8, .57, 1], [.8, 0, 1], [.04, 0, 1], [.04, .2]]),
  6: L(.86, [[.78, 1], [.05, 1, 1.2], [.05, 0, 1], [.8, 0, 1], [.8, .57, 1], [.05, .57]]),
  7: L(.8, [[.02, 1], [.76, 1], [.76, .84], [.32, 0]]),
  8: L(.86, { z: 1, p: [[.43, .53], [.09, .53, .9], [.09, 1, .9], [.77, 1, .9], [.77, .53, .9]] }, { z: 1, p: [[.43, .53], [.05, .53, .9], [.05, 0, 1], [.81, 0, 1], [.81, .53, .9]] }),
  9: L(.86, [[.08, 0], [.8, 0, 1.2], [.8, 1, 1], [.05, 1, 1], [.05, .43, 1], [.8, .43]]),
  '.': L(.2, { kropka: [.1, 0] }), ',': { w: .24, k: [[[.14, .10], [.05, -.16]]], znak: 0 }, ':': L(.2, { kropka: [.1, .14] }, { kropka: [.1, .7] }),
  '!': L(.2, [[.1, 1], [.1, .3]], { kropka: [.1, 0] }), '-': L(.5, [[.05, .5], [.45, .5]]), '–': L(.8, [[.04, .5], [.76, .5]]),
  '/': L(.6, [[.02, -.06], [.58, 1.06]]), '+': L(.7, [[.05, .5], [.65, .5]], [[.35, .2], [.35, .8]]), '%': L(1.1, [[.2, 0], [.9, 1]], { kropka: [.16, .86] }, { kropka: [.94, 0] }),
  '·': L(.3, { kropka: [.15, .43] }), ' ': L(.38),
  '›': L(.5, [[.06, .94], [.44, .5], [.06, .06]]), '‹': L(.5, [[.44, .94], [.06, .5], [.44, .06]])
};
// Polskie znaki: litera bazowa i kreska dodatkowa.
const KR = (x) => [[x - .07, 1.16], [x + .12, 1.36]], OG = (x) => [[x, .04], [x - .12, -.21, .5], [x + .09, -.21]];
const PL = { Ą: ['A', OG(.95)], Ę: ['E', OG(.74)], Ć: ['C', KR(.45)], Ń: ['N', KR(.46)], Ó: ['O', KR(.48)], Ś: ['S', KR(.42)], Ź: ['Z', KR(.42)],
  Ż: ['Z', { kropka: [.43, 1.2] }], Ł: ['L', [[-.1, .4], [.38, .68]]] };
for (const [z, [baza, znak]] of Object.entries(PL)) Z[z] = { w: Z[baza].w, x: Z[baza].x, k: [...Z[baza].k, znak], znak: Z[baza].k.length };
export const ZNAKI_KROJU = Object.freeze(Z);

/** Łamana z zaokrągleniami: narożniki z trzecią liczbą zamienione na łuki (kilka odcinków). */
function wygladz(p, z, r, sx) {
  const n = p.length, w = [];
  for (let i = 0; i < n; i++) {
    const [x, y, k = 0] = p[i], P = [x * sx, y];
    if (!k || !r || (!z && (i === 0 || i === n - 1))) { w.push(P); continue; }
    const a = p[(i + n - 1) % n], b = p[(i + 1) % n];
    const ax = a[0] * sx - P[0], ay = a[1] - P[1], bx = b[0] * sx - P[0], by = b[1] - P[1], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    const d = Math.min(r * k, la * (a[2] ? .5 : 1), lb * (b[2] ? .5 : 1));
    for (let j = 0; j <= 7; j++) {                    // krzywa trzeciego stopnia bliska ćwiartce okręgu
      const t = j / 7, u = 1 - t, wa = u * u * u + 3 * u * u * t * .448, wb = t * t * t + 3 * t * t * u * .448;
      w.push([P[0] + ax / la * d * wa + bx / lb * d * wb, P[1] + ay / la * d * wa + by / lb * d * wb]);
    }
  }
  return w.filter((q, i) => { const o = w[(i + w.length - 1) % w.length]; return (i === 0 && !z) || Math.abs(q[0] - o[0]) + Math.abs(q[1] - o[1]) > 1e-4; });
}

/** Kreski znaku jako odcinki [ax, ay, bx, by, przedłużenieA, przedłużenieB, znaczniki: 1 — obcinać do wersalika, 2 i 4 — koniec A i B przechodzi w łuk]. */
export function odcinkiZnaku(znak, styl) {
  const g = Z[znak], t = styl.gr, wys = 1 - t, sx = styl.szer, out = [];
  if (!g) throw new Error(`krój propagandy nie ma znaku „${znak}”`);
  const os = (y) => (y >= 0 && y <= 1 ? t / 2 + y * wys : y > 1 ? y : y);
  g.k.forEach((k, nr) => {
    const dodatek = g.znak !== undefined && nr >= g.znak ? 0 : 1;
    if (k.kropka) { const [x, y] = k.kropka, yy = os(y); out.push([x * sx - t * .5, yy, x * sx + t * .5, yy, 0, 0, dodatek]); return; }
    const zam = !!k.z, p = wygladz((k.p || k).map(([x, y, r]) => [x, os(y), r]), zam, styl.r, sx), n = p.length;
    for (let i = 0; i < n - (zam ? 0 : 1); i++) {
      const a = p[i], b = p[(i + 1) % n], c = p[(i + n - 1) % n], d = p[(i + 2) % n];
      const zagiecie = (u, v, w) => { const x1 = v[0] - u[0], y1 = v[1] - u[1], x2 = w[0] - v[0], y2 = w[1] - v[1]; const s = Math.abs(x1 * y2 - y1 * x2), q = x1 * x2 + y1 * y2; return Math.atan2(s, q); };
      const wydl = (kat) => (kat > 1.62 ? t * .5 : kat < .3 ? .004 + t * .5 * Math.tan(kat / 2) : t * .5 * Math.tan(kat / 2));   // dokładnie do zbiegu zewnętrznych krawędzi: bez szpar i bez zgrubień
      // Wolny koniec na górze albo na dole wersalika idzie dalej i ucina go pozioma linia — ukośne kreski mają równe stopy.
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), uy = Math.abs(b[1] - a[1]) / l, ux = Math.abs(b[0] - a[0]) / l;
      const stopa = (q) => (dodatek && uy > .35 && (Math.abs(q[1] - t / 2) < 1e-3 || Math.abs(q[1] - 1 + t / 2) < 1e-3) ? (t / 2 + t / 2 * ux) / uy : 0);
      const ka = zam || i > 0 ? zagiecie(c, a, b) : 9, kb = zam || i < n - 2 ? zagiecie(a, b, d) : 9, ea = ka < 9 ? wydl(ka) : stopa(a), eb = kb < 9 ? wydl(kb) : stopa(b);
      out.push([a[0], a[1], b[0], b[1], ea, eb, dodatek + (ka < .3 ? 2 : 0) + (kb < .3 ? 4 : 0)]);
    }
  });
  return out;
}

/** Odcinki znaku w tablicy do szybkiego liczenia: [ax, ay, ux, uy, długość, przedł. A, przedł. B, ucięcie] na odcinek. */
export function przygotujZnak(znak, styl) {
  const o = odcinkiZnaku(znak, styl), d = new Float32Array(o.length * 8), x = Z[znak].x;
  o.forEach(([ax, ay, bx, by, ea, eb, tnij], i) => {
    const dx = bx - ax, dy = by - ay, l = Math.sqrt(dx * dx + dy * dy);
    d.set([ax, ay, l > 1e-5 ? dx / l : 1, l > 1e-5 ? dy / l : 0, l, ea, eb, tnij], i * 8);
  });
  return { d, n: o.length, t: styl.gr / 2, x0: x ? x[0] * styl.szer : -9, x1: x ? x[1] * styl.szer : 9 };
}
/** Odległość ze znakiem punktu od litery (ujemna w środku). Odcinek = prostokąt, więc końce kresek są ucięte prosto. */
export function odlegloscOdZnaku({ d, n, t, x0, x1 }, x, y) {
  let w = 9;
  for (let i = 0, k = 0; i < n; i++, k += 8) {
    const px = x - d[k], py = y - d[k + 1], ux = d[k + 2], uy = d[k + 3], s = px * ux + py * uy, m = py * ux - px * uy, f = d[k + 7];
    const a = (m < 0 ? -m : m) - t; let p = -s - d[k + 5], q = s - d[k + 4] - d[k + 6];
    // odcinki łuku zachodzą na siebie w głębi kreski; bez tego na każdym złączu zostaje nacięcie widoczne w wielkich literach
    if (a < 0) { const z = a > -.03 ? a : -.03; if (f & 2) p += z; if (f & 4) q += z; }
    const e = p > q ? p : q;
    if (a >= w || e >= w) continue;
    let r = a > 0 && e > 0 ? Math.sqrt(a * a + e * e) : a > e ? a : e;
    if (f & 1) { if (y - 1 > r) r = y - 1; if (-y > r) r = -y; if (x - x1 > r) r = x - x1; if (x0 - x > r) r = x0 - x; }
    if (r < w) w = r;
  }
  return w;
}

/** Układ napisu: miejsca znaków [{ z, x, w }] i cała szerokość (w wysokościach wersalika). */
const PARY = { AW: -.1, WA: -.1, AV: -.1, VA: -.1, AT: -.1, TA: -.1, LT: -.12, AY: -.12, YA: -.12, LY: -.12, RT: -.04, TO: -.04, OT: -.04, ŁA: -.02, RY: -.05, FA: -.09, PA: -.08 };
export function ulozNapis(tekst, styl, swiatlo = 0) {
  const t = String(tekst).toLocaleUpperCase('pl'), z = []; let x = 0, i = 0;
  for (const c of t) {
    const g = Z[c]; if (!g) throw new Error(`krój propagandy nie ma znaku „${c}” (napis „${t}”)`);
    const w = g.w * styl.szer;
    if (i) x += styl.odstep + swiatlo + (PARY[t[i - 1] + c] || 0) * styl.szer;
    if (c !== ' ') z.push({ z: c, x, w });
    x += w; i++;
  }
  return { znaki: z, szer: x };
}

/** Pola znaków w atlasie: wspólny margines, żeby zmieściły się ogonki, kreski i poświata. */
export const POLE_ZNAKU = Object.freeze({ px: 72, wys: 132, dol: .42, zasieg: .20 });
/**
 * Atlas pól odległości: { dane: Uint8Array (0…255, 128 = krawędź), W, H, miejsca: Map klucz „styl|znak” → { u, v, uw, vh, w } }.
 * `prosby` — [{ styl, znaki }]. Wartość = 0,5 − d / (2 · zasięg), odległość w wysokościach wersalika.
 */
export function atlasKroju(prosby, W = 2048) {
  const { px, wys, dol, zasieg } = POLE_ZNAKU, mar = .22, lista = [];
  for (const { styl, znaki } of prosby) for (const c of [...new Set(znaki)].filter((z) => z !== ' ')) lista.push({ styl, c, szer: Math.ceil((Z[c]?.w * STYLE_KROJU[styl].szer + 2 * mar) * px) });
  let x = 1, y = 1; const miejsca = new Map();
  for (const l of lista) { if (x + l.szer + 1 > W) { x = 1; y += wys + 2; } l.x = x; l.y = y; x += l.szer + 2; }
  const H = Math.ceil((y + wys + 1) / 4) * 4, dane = new Uint8Array(W * H);
  for (const l of lista) {
    const znak = przygotujZnak(l.c, STYLE_KROJU[l.styl]);
    for (let j = 0; j < wys; j++) for (let i = 0; i < l.szer; i++) {
      const d = odlegloscOdZnaku(znak, (i + .5) / px - mar, (wys - j - .5) / px - dol);
      dane[(l.y + j) * W + l.x + i] = Math.max(0, Math.min(255, Math.round((.5 - d / (2 * zasieg)) * 255)));
    }
    miejsca.set(`${l.styl}|${l.c}`, { u: l.x / W, v: l.y / H, uw: l.szer / W, vh: wys / H, w: l.szer / px, mar, dol, h: wys / px });
  }
  return { dane, W, H, miejsca };
}
