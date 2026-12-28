// PALMA NOVA: SPADAJĄCA WODA. Welon z dachu miasta albo z własnego źródła (nad dużą Ziemią, `welon.json`), Kurtyna i jej kaskada na dno Zapadliska, progi między liśćmi palmy, przelewy przez
// lico, Wodne Schody, potoki ze wzgórz i mgła u dołu. Jeden materiał, jeden rysunek; tory wody są prosto z projektu (`tory_wody.py`).
//
// JAK SPADA. Wierzchołek niesie czas `τ`, jaki woda leciała od krawędzi: przyspiesza swobodnie, aż wyhamuje ją powietrze. Wzór przesuwa się
// w czasie τ, a nie w metrach, więc strugi same się wydłużają, rzedną i rwą. Struga ma jasne czoło u dołu i warkocz, który rozwiewa się w górę.
// Krycie bierze się z gęstości: na krawędzi tafla, niżej liny, na końcu pył, przez który widać. Mgła to miękkie kłęby zwrócone do oka.
// U stóp każdego progu i przelewu piana rozchodzi się po lustrze, a z niej strzelają bryzgi: to te same kłęby, tylko lecą po paraboli.
// Ruch jest w całości w shaderze: procesor niczego nie zapisuje co klatkę.
import * as THREE from 'three/webgpu';
import { Fn, If, abs, attribute, clamp, cos, cross, dFdx, dFdy, dot, float, floor, fract, length, max, min, mix, normalize, pow, renderGroup, select, sin, step, texture, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { cienMiasta } from './cienMiastaB.js';
import { doSceny, wzgledemOka, zagnij } from './ramaB.js';
import { SWIATLO, dzienZ, gladko, los1, natezenie, trzy, widocznosc, z1, z2, z3 } from './morzeSwiatlo.js';

/** Rodzaj wody: decyduje o wielkości strug, kryciu i nocnym świetle. */
export const RODZAJ_WODY = Object.freeze({ prog: 0, lisc: 1, kurtyna: 2, welon: 3, potok: 4, mgla: 5, welonMgla: 6, piana: 7 });
const R_ = RODZAJ_WODY, G = 9.81;
/** Najszybszy spadek [m/s]: krople wielkiego wodospadu rozpylają się i dalej już nie przyspieszają. */
const KONCOWA = [40, 36, 78, 118, 26];
/** Szerokość głównych strug [m] i czas między kolejnymi czołami w jednej kolumnie [s]. */
const STRUGI = [[11, 1.5], [6, 1.1], [23, 2.6], [46, 7.5], [9, 1.7]];

/** Czas lotu od krawędzi do każdego punktu toru: v² = v0² + 2 g · spadek, z prędkością końcową; na płaskim woda płynie dalej z tym, co ma. */
export function czasSpadania(tor, vk, v0 = 3) {
  const t = [0]; let v = v0; for (let i = 1; i < tor.length; i++) { const a = tor[i - 1], b = tor[i], d = Math.hypot(...a.map((q, k) => q - b[k])), h = a[a.length - 1] - b[b.length - 1], ile = Math.max(1, Math.ceil(d / 4)); let s = 0; for (let k = 0; k < ile; k++) { const v1 = v, spad = G * (h / Math.max(d, .01)) * (1 - (v / vk) ** 2); v = Math.max(3, Math.sqrt(Math.max(9, v * v + 2 * spad * d / ile)) * (h < d * .12 ? .995 : 1)); s += 2 * d / ile / (v + v1); } t.push(t[i - 1] + s); } return t;
}

/** Droga Welonu w projekcie [m]: krótszy, ze źródła, dostaje tę samą miarę od krawędzi do stopy, więc strugi, pył i mgła u dołu zostają bez zmian. */
const DROGA_WELONU = 5780.8;
/** Słup wody w ramieniu źródła: jak szybko pchają go pompy [m/s] i jaką miarę spadku dostaje — zbita tafla z płynącymi strugami. */
const W_GORE = 58, ZBITA = 70;

/** `welon` — źródło nad dużą Ziemią albo null. Siatka wody: A = (x − X0, g, h, u), B = (droga, τ, brzeg −1…1, rodzaj + ziarno / 64), N = (normalna w ramie, moc). Bez indeksu nie ma zapasu: jest indeks. */
export function siatkaWody(D, uklad, welon = null) {
  const w = D.opis.wodospady, X0 = uklad.X0, A = [], B = [], N = [], kawalki = [];
  const plat = (kol, wier, punkt, klucz) => { const o = A.length / 4, ix = []; for (let j = 0; j < wier; j++) for (let i = 0; i < kol; i++) { const q = punkt(i, j); A.push(q.x - X0, q.g, q.h, q.u); B.push(q.s, q.t, q.e, q.r); N.push(...q.n, q.m ?? 1); } for (let j = 0; j < wier - 1; j++) for (let i = 0; i < kol - 1; i++) { const a = o + j * kol + i; ix.push(a, a + 1, a + kol + 1, a, a + kol + 1, a + kol); } kawalki.push({ g: klucz, ix }); };
  const gest = (tor, naj) => { const wy = [tor[0]]; for (let i = 1; i < tor.length; i++) { const a = tor[i - 1], b = tor[i], n = Math.max(1, Math.ceil(Math.hypot(...a.map((q, k) => q - b[k])) / naj)); for (let k = 1; k <= n; k++) wy.push(a.map((q, z) => q + (b[z] - q) * k / n)); } return wy; };
  // ── Progi, przelewy przez lico i Wodne Schody: kurtyna wzdłuż krawędzi, ten sam profil w każdym jej punkcie ──
  w.kurtyny.forEach((k, nr) => {
    const r = k.r === 'prog' ? R_.prog : R_.lisc, tor = k.t, t = czasSpadania(tor, KONCOWA[r]), s = [0]; for (let i = 1; i < tor.length; i++) s.push(s[i - 1] + Math.hypot(tor[i][0] - tor[i - 1][0], tor[i][1] - tor[i - 1][1])); const dl = k.d.at(-1), z = (nr * 7) % 61;
    plat(k.s.length, tor.length, (i, j) => { const [x, g] = k.s[i], [nx, ng] = k.n[i], [o, h] = tor[j], p = tor[Math.max(0, j - 1)], q = tor[Math.min(tor.length - 1, j + 1)], dz = p[1] - q[1], dn = q[0] - p[0], l = Math.hypot(dz, dn) || 1; return { x: x + nx * o, g: g + ng * o, h, u: k.d[i], s: s[j], t: t[j], e: r === R_.prog ? Math.max(0, 1 - k.d[i] / 6) + Math.max(0, 1 - (dl - k.d[i]) / 6) : 2 * k.d[i] / dl - 1, r: r + z / 64, n: [nx * dz / l, -ng * dz / l, dn / l] }; }, k.s[0][1]);
  });
  // ── Smugi: wstęgi wzdłuż toru w przestrzeni. Potok zamiast normalnej niesie kierunek w poprzek, bo z daleka się poszerza ──
  const wstega = (P0_, szer0, r, z, { kol = 5, bok = null, wyp = 0, odsun = [0, 0], naj = 60, moc = 1, v0 = 3, miara = 0 } = {}) => {
    const rozne = P0_.map((p, i) => i === 0 || Math.hypot(p[0] - P0_[i - 1][0], p[1] - P0_[i - 1][1], p[2] - P0_[i - 1][2]) > .5), P = P0_.filter((_, i) => rozne[i]), szer = szer0.filter((_, i) => rozne[i]);      // powtórzony punkt nie ma kierunku
    const T = gest(P.map((p, i) => [...p, szer[i]].map((q, k) => (k === 2 ? szer[i] : k === 3 ? p[2] : q))), naj), xyz = T.map((q) => [q[0], q[1], q[3]]), t = czasSpadania(xyz, KONCOWA[r] ?? 60, v0); let s = 0; const S = xyz.map((q, i) => (i ? (s += Math.hypot(q[0] - xyz[i - 1][0], q[1] - xyz[i - 1][1], q[2] - xyz[i - 1][2])) : 0));
    if (miara) { const k = miara / S[S.length - 1]; for (let i = 0; i < S.length; i++) S[i] *= k; }
    const kier = bok ?? (() => { const a = P[0], b = P.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; })();
    plat(kol, T.length, (i, j) => { const u = 2 * i / (kol - 1) - 1, b = kier, sz = T[j][2], a = xyz[Math.max(0, j - 1)], c = xyz[Math.min(T.length - 1, j + 1)], st = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n0 = [b[1] * st[2], -b[0] * st[2], b[0] * st[1] - b[1] * st[0]], l = Math.hypot(...n0) || 1, zn = n0[2] < 0 ? -1 : 1, n = n0.map((q) => q / l * zn), w_ = wyp * (1 - u * u), nn = [n[0] + b[0] * u * .55, n[1] + b[1] * u * .55, n[2]], m = Math.hypot(...nn) || 1; return { x: xyz[j][0] + b[0] * u * sz + n[0] * w_ + odsun[0], g: xyz[j][1] + b[1] * u * sz + n[1] * w_ + odsun[1], h: xyz[j][2] + n[2] * w_, u: u * sz, s: S[j], t: t[j], e: u, r: r + z / 64, n: r === R_.potok ? [b[0], -b[1], 0] : [nn[0] / m, -nn[1] / m, nn[2] / m], m: typeof moc === 'function' ? moc(S[j], (a[2] - c[2]) / Math.max(1, Math.hypot(c[0] - a[0], c[1] - a[1]))) : moc }; }, xyz[0][1]);
  };
  // Słup wody w ramieniu źródła: przednie dwie trzecie walca, od strony otwarcia kanału. Czas rośnie ku górze, więc strugi wędrują w stronę misy.
  const slup = ({ p, r }, wglab, z) => {
    const n = p.length, KOL = 11, kier = (i, k) => p[Math.min(n - 1, i + 1)][k] - p[Math.max(0, i - 1)][k], S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(...p[i].map((q, k) => q - p[i - 1][k])));
    plat(KOL, n, (i, j) => {
      const t = [0, 1, 2].map((k) => kier(j, k)), lt = Math.hypot(...t), T = t.map((q) => q / lt), F0 = [-wglab[0], -wglab[1], 0], c = F0[0] * T[0] + F0[1] * T[1], f = F0.map((q, k) => q - c * T[k]), lf = Math.hypot(...f), F = f.map((q) => q / lf), B_ = [F[1] * T[2] - F[2] * T[1], F[2] * T[0] - F[0] * T[2], F[0] * T[1] - F[1] * T[0]];
      const u = 2 * i / (KOL - 1) - 1, a = u * 2.1, e = F.map((q, k) => q * Math.cos(a) + B_[k] * Math.sin(a)); return { x: p[j][0] + e[0] * r[j], g: p[j][1] + e[1] * r[j], h: p[j][2] + e[2] * r[j], u: a * r[j], s: ZBITA, t: S[j] / W_GORE, e: u * .8, r: R_.kurtyna + z / 64, n: [e[0], -e[1], e[2]], m: 1 };
    }, p[n >> 1][1]);
  };
  const grupa = (r) => w.smugi.filter((q) => q.r === r);
  // Welon: w projekcie trzynaście pasów obok siebie. W grze trzy tafle jedna za drugą i szeroka zasłona pyłu, więc ma grubość i z boku.
  const W = grupa('welon'), sr = W[Math.floor(W.length / 2)], Zr = welon?.spadek, pol = Zr ? Zr.pol : Math.max(...W.map((q) => Math.abs(q.p[0][0] - sr.p[0][0]))) + sr.w[0], P0 = (Zr ?? sr).p.map((p) => p), [gx, gg] = Zr ? Zr.wglab : [0, 1], szW = (m, k) => P0.map((p, i) => pol * m + k * (Zr ? Math.max(0, P0[0][2] - p[2]) / (P0[0][2] - P0.at(-1)[2]) : i / (P0.length - 1)));
  [[1.10, 210, 0, R_.welonMgla, 40, 1], [.96, 60, 22, R_.welon, 3, .86], [.84, 46, 4, R_.welon, 21, .62], [.62, 40, -14, R_.welon, 37, .55], [1.0, 150, -34, R_.welonMgla, 52, .8]].forEach(([m, k, og, r, z, moc]) => wstega(P0, szW(m, k), r, z, { kol: 13, bok: Zr ? Zr.bok : [1, 0], wyp: -26, odsun: [gx * og, gg * og], naj: 150, v0: 6, moc, miara: Zr ? DROGA_WELONU : 0 }));
  if (welon) welon.slupy.forEach((q, nr) => slup(q, welon.spadek.wglab, 7 + nr * 24));
  // Kurtyna: dziewięć pasów projektu to jedna tafla, za nią druga, głębsza; na półkach trzy liny kaskady
  const Kt = grupa('kurtyna'), ks = Kt[4], ka = Kt[0].p[0], kb = Kt[8].p[0], kd = Math.hypot(kb[0] - ka[0], kb[1] - ka[1]), bokK = [(kb[0] - ka[0]) / kd, (kb[1] - ka[1]) / kd], szK = ks.p.map(() => kd / 2 + 34), wGlab = [ks.p.at(-1)[0] - ks.p[0][0], ks.p.at(-1)[1] - ks.p[0][1]], lG = Math.hypot(...wGlab);
  wstega(ks.p, szK, R_.kurtyna, 9, { kol: 25, bok: bokK, naj: 26, v0: 5 }); wstega(ks.p, szK.map((q) => q * .97), R_.kurtyna, 29, { kol: 25, bok: bokK, naj: 30, v0: 5, odsun: [wGlab[0] / lG * 7, wGlab[1] / lG * 7], moc: .75 });
  grupa('kaskada').forEach((q, i) => { wstega(q.p, q.w, R_.kurtyna, 13 + i * 11, { kol: 7, bok: bokK, naj: 44, v0: 6 }); });
  const potoki = [];
  // Potok nie jest białą drogą przez las: na łagodnym stoku ginie pod koronami, widać kaskady na stromych odcinkach i polany między nimi.
  const falka = (x, z) => { const i = Math.floor(x), f = x - i, l = (k) => { const v = Math.sin((k + z * 37) * 12.9898) * 43758.5453; return v - Math.floor(v); }, u = f * f * (3 - 2 * f); return l(i) * (1 - u) + l(i + 1) * u; }, gl = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // Szerokość idzie za spadkiem: na progu potok rozlewa się wachlarzem, na łagodnym stoku zwęża się w nitkę.
  grupa('potok').forEach((q, i) => {
    const spadek = (k) => { const a = q.p[Math.max(0, k - 2)], b = q.p[Math.min(q.p.length - 1, k + 2)]; return (a[2] - b[2]) / Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1])); }, sz = q.p.map((_, k) => q.w[0] * (.16 + .18 * Math.min(1, k / 24) + .42 * gl(.24, .60, spadek(k)))), moc = (s, spad) => Math.min(.84, (.06 + .85 * gl(.24, .50, spad)) * (.10 + .90 * gl(.36, .62, falka(s / 118, i))));
    wstega(q.p, sz, R_.potok, 5 + i * 5, { kol: 4, naj: 40, v0: 4, moc }); potoki.push([q.p, spadek]);
  });
  // ── Mgła: kłęby zwrócone do oka; `A.w`, `B.z` — róg, N = (promień, faza, moc, —) ──
  const los = (i) => { const q = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return q - Math.floor(q); }; let nk = 0;
  const klab = (x, g, h, r, moc, rzut = 0) => { const o = A.length / 4; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { A.push(x - X0, g, h, a); B.push(0, 0, b, R_.mgla + (nk % 61) / 64); N.push(r, los(nk) * 6.28, moc, rzut); } kawalki.push({ g: g - r, ix: [o, o + 1, o + 2, o, o + 2, o + 3] }); nk++; };
  for (const [k, x, g, h, r] of w.mgla) klab(x, g, h + r * .15, r * (k === 'welon' ? .85 : 1.05), k === 'kurtyna' ? .42 : k === 'lej' ? .34 : k === 'welon' ? .3 : .5);
  const dol = P0.at(-1); for (let i = 0; i < 38; i++) { const f = los(i + 100) * 6.28, q = los(i + 200), r = 120 + 150 * los(i + 300); klab(dol[0] + Math.cos(f) * q * 470, dol[1] - 60 + Math.sin(f) * q * 320, dol[2] + r * .40 + 360 * los(i + 400) ** 2.2, r, .24 * (1 - q * .5)); }
  w.kurtyny.forEach((k) => { if (k.r === 'prog') for (let d = 26; d < k.d.at(-1) - 14; d += 58) { let i = 0; while (i < k.d.length - 2 && k.d[i + 1] < d) i++; const [o, h] = k.t[k.t.length - 3]; if (los(d + k.s[0][0]) < .72) klab(k.s[i][0] + k.n[i][0] * (o + 9), k.s[i][1] + k.n[i][1] * (o + 9), h + 9, 24 + 14 * los(d), .34); } });
  // Stopa przelewu: część torów płynie za nią jeszcze 30 m po lustrze, a mgła, piana i bryzgi mają być tam, gdzie woda uderza.
  const stopa = (k) => (k.r === 'prog' ? k.t[k.t.length - 3] : k.t.at(-2)[1] - k.t.at(-1)[1] < 4 ? k.t.at(-2) : k.t.at(-1));
  // mgła pod każdym przelewem przez lico liścia
  w.kurtyny.forEach((k) => { if (k.r === 'prog') return; const [o, h] = stopa(k), i = k.s.length >> 1, sz = k.d.at(-1); for (let j = 0; j < 2; j++) { const u = (j ? .27 : -.27) * sz, a = k.n[i]; klab(k.s[i][0] + a[0] * (o - 11) - a[1] * u, k.s[i][1] + a[1] * (o - 11) + a[0] * u, h + 7, Math.min(22, 9 + sz * .22) * (1 + .3 * los(nk + 70)), .40); } });
  const kd2 = ks.p.at(-1); for (let i = 0; i < 16; i++) { const a = (i / 15 - .5) * 2 * szK[0]; klab(kd2[0] + bokK[0] * a + wGlab[0] / lG * 40, kd2[1] + bokK[1] * a + wGlab[1] / lG * 40, kd2[2] + 34 + 40 * los(i + 50), 74 + 44 * los(i + 60), .46); }
  // kaskada z półki na półkę: kłąb tam, gdzie lina uderza w koryto niżej
  grupa('kaskada').forEach((q) => { for (let k = 1; k < q.p.length - 1; k++) if (q.p[k][2] < q.p[k - 1][2] - 60 && q.p[k + 1][2] > q.p[k][2] - 4) for (const u of [-24, 26]) klab(q.p[k][0] + bokK[0] * u, q.p[k][1] + bokK[1] * u, q.p[k][2] + 24 + 14 * los(nk + 2), 46 + 26 * los(nk + 3), .42); });
  for (const [p, spadek] of potoki) for (let k = 6, od = 0; k < p.length; k++) if (spadek(k) > .52 && spadek(Math.min(p.length - 1, k + 3)) < .46 && k - od > 7) { od = k; klab(p[k][0], p[k][1], p[k][2] + 10, 26 + 12 * los(nk + 9), .30); }      // pod kaskadą potoku wisi mgiełka
  // ── Piana na lustrze i bryzgi u stóp progów i przelewów ──
  const LUSTRO = (h) => { const k = Math.round((h - 14) / 80), w_ = 14 + 80 * k; return k >= 0 && Math.abs(h - w_) < 2.4 ? w_ : null; };
  w.kurtyny.forEach((k, nr) => {
    const prog = k.r === 'prog', st = stopa(k), lustro = LUSTRO(k.t.at(-1)[1]), dl = k.d.at(-1), spad = k.t[1][1] - st[1], n = k.s.length, co = Math.max(1, Math.round(16 / Math.max(4, dl / (n - 1)))), nry = k.s.map((_, i) => i).filter((i) => i % (co * 2) === 0 || i === n - 1);
    if (lustro !== null && nry.length > 1) { const szer = prog ? 40 : 22, rz = [-3, 5, 16, szer]; plat(nry.length, rz.length, (i, j) => { const q = nry[i], [x, g] = k.s[q], [nx, ng] = k.n[q], o = st[0] + rz[j]; return { x: x + nx * o, g: g + ng * o, h: lustro + .3, u: k.d[q], s: rz[j] / szer, t: 0, e: prog ? 0 : 2 * k.d[q] / dl - 1, r: R_.piana + ((nr * 7) % 61) / 64, n: [0, 0, 1], m: prog ? 1 : .9 }; }, k.s[0][1]); }
    // rzut bryzgu rośnie z wysokością progu; sam sprite jest mały i żyje półtorej sekundy
    for (let d = 4; d < dl - 3; d += prog ? 12 : 8) { let i = 0; while (i < n - 2 && k.d[i + 1] < d) i++; const f = (d - k.d[i]) / Math.max(1, k.d[i + 1] - k.d[i]), x = k.s[i][0] + (k.s[i + 1][0] - k.s[i][0]) * f, g = k.s[i][1] + (k.s[i + 1][1] - k.s[i][1]) * f, o = st[0] + 2 + 7 * los(nk + 3); klab(x + k.n[i][0] * o, g + k.n[i][1] * o, st[1] + .5, 5.5 + 4 * los(nk + 5), .62, Math.min(17, 5 + spad * .10) * (.6 + .7 * los(nk + 6))); }
  });
  grupa('kaskada').forEach((q, i) => { const [x, g] = q.p.at(-1), r = 120, z = 15; plat(z, 3, (a, j) => { const f = 2 * Math.PI * a / (z - 1), R = [8, 62, r][j]; return { x: x + Math.cos(f) * R, g: g + Math.sin(f) * R, h: -2150.6, u: f * 60, s: j / 2, t: 0, e: 0, r: R_.piana + (i * 9 % 61) / 64, n: [0, 0, 1], m: .85 }; }, g); });
  if (welon) for (const { p } of welon.slupy) { const [x, g, h] = p[p.length - 1], [a, b] = welon.spadek.wglab; klab(x, g, h + 16, 62, .34); klab(x + a * 40, g + b * 40, h + 10, 48, .30); }      // kipiel, gdzie słup wpada do misy
  // z kanału patrzy się ku planecie, więc dalsze (większe g) idą pierwsze
  kawalki.sort((a, b) => b.g - a.g); return { A: Float32Array.from(A), B: Float32Array.from(B), N: Float32Array.from(N), ix: Uint32Array.from(kawalki.flatMap((q) => q.ix)), kolnierz: w.kolnierz };
}

export function materialWodospadow({ W, T, X0, kolnierz, piksel }) {
  const mat = new THREE.MeshBasicNodeMaterial(), wspolne = swiatloRingu(), cienB = cienMiasta(W), vA = varyingProperty('vec4', 'vSpadA'), vB = varyingProperty('vec4', 'vSpadB'), vN = varyingProperty('vec4', 'vSpadN'), vR = varyingProperty('vec4', 'vSpadR'), vS = varyingProperty('vec3', 'vSpadS');
  Object.assign(mat, { name: 'Palma Nova / spadająca woda', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  mat.positionNode = Fn(() => {
    const a = attribute('spadA', 'vec4'), b = attribute('spadB', 'vec4'), n = attribute('spadN', 'vec4'), rodz = z1(floor(b.w)), ziarno = z1(fract(b.w).mul(64)), plan = z3(a.xyz), N = z3(n.xyz), wyn = vec3(0).toVar(), slabnie = float(1).toVar();
    const welon = z1(step(2.5, rodz).mul(step(rodz, 3.5)).add(step(5.5, rodz).mul(step(rodz, 6.5)))), klab = z1(step(4.5, rodz).mul(step(rodz, 5.5)));
    // długi Welon kołysze się na wietrze tym mocniej, im niżej
    const k = b.x.div(5800), kol = sin(W.czas.mul(.11).add(k.mul(3.1)).add(ziarno.mul(.05))).mul(58).add(sin(W.czas.mul(.23).sub(k.mul(5.7)).add(ziarno)).mul(22)); plan.x.addAssign(kol.mul(k).mul(k.mul(.5).add(.5)).mul(welon));
    wyn.assign(zagnij(W, vec3(plan.x, plan.y.negate().sub(2160), plan.z.sub(419))));
    If(klab.greaterThan(.5), () => {
      const f = n.y, t = W.czas.mul(.09).add(f), dr = vec3(sin(t).mul(.22), cos(t.mul(.8)).mul(.16), sin(t.mul(1.3).add(f)).mul(.12)).mul(n.x), c = z3(wyn.add(dr)), ku = z3(W.oko.sub(c)), d = z1(max(length(ku), 1)), e = z3(ku.div(d)), prawo = z3(normalize(vec3(e.y.negate(), e.x, 0).add(vec3(1e-4, 0, 0)))), gora = cross(e, prawo), r = z1(n.x.mul(sin(t.mul(1.7).add(f.mul(3))).mul(.10).add(1)));
      // bryzg: wylatuje, rozprasza się i opada; dalej niż trzy kilometry zostaje po nim sama mgła
      const bryzg = z1(step(.01, n.w)), zycie = z1(fract(W.czas.mul(f.mul(.05).add(.52)).add(f.mul(3.7)))); c.addAssign(vec3(sin(f.mul(9)).mul(2.5), cos(f.mul(7)).mul(2.5), 4).mul(zycie).mul(vec3(1, 1, zycie.oneMinus())).mul(vec3(1, 1, n.w)).mul(bryzg)); r.mulAssign(mix(float(1), zycie.mul(1.1).add(.35), bryzg)); slabnie.assign(mix(float(1), gladko(0, .10, zycie).mul(gladko(1, .45, zycie)).mul(gladko(3200, 1800, d)), bryzg)); r.mulAssign(step(.004, slabnie));
      wyn.assign(c.add(prawo.mul(a.w).add(gora.mul(b.z)).mul(r)).add(e.mul(min(r.mul(.55), d.mul(.4))))); N.assign(e);      // kłąb wysuwa się ku oku, żeby zbocze nie cięło go ostrą linią
    }).Else(() => {
      const ku = z3(W.oko.sub(wyn)), d = z1(max(length(ku), 1)), potok = z1(step(3.5, rodz).mul(step(rodz, 4.5)));
      // potok cieńszy od piksela rysuje się na szerokość piksela, za to słabiej: z drugiego końca laguny jest spokojną nitką, nie kropkami
      const szer = z1(max(abs(a.w).div(max(abs(b.z), .01)), 1)), razy = z1(max(d.mul(piksel).mul(.9).div(szer), 1)); wyn.addAssign(N.mul(a.w.mul(razy.sub(1))).mul(potok).mul(step(.01, abs(b.z)))); slabnie.assign(mix(float(1), razy.reciprocal(), potok)); N.assign(mix(N, vec3(0, 0, 1), potok));
      wyn.addAssign(ku.div(d).mul(min(d.mul(.0016).add(.4), d.mul(.2))));
    });
    vA.assign(vec4(a.w, plan)); vB.assign(vec4(b.xyz, b.w)); vN.assign(vec4(N, n.w.mul(slabnie))); vR.assign(vec4(wyn.sub(W.oko), n.z.mul(slabnie))); vS.assign(widocznosc(wzgledemOka(W, wyn))); return wyn;
  })();
  mat.colorNode = Fn(() => {
    const u = z1(vA.x), s = z1(vB.x), tau = z1(vB.y), e = z1(vB.z), rodz = z1(floor(vB.w.add(1e-4))), ziarno = z1(floor(fract(vB.w.add(1e-4)).mul(64).add(.5))), us = z2(vec2(u, tau)), ux = vec2(0).toVar(), uy = vec2(0).toVar(), m = z2(vec2(u, s)), mx = vec2(0).toVar(), my = vec2(0).toVar(); ux.assign(dFdx(us)); uy.assign(dFdy(us)); mx.assign(dFdx(m)); my.assign(dFdy(m));
    const rel = z3(vR.xyz), odl = z1(max(length(rel), 1)), V = z3(rel.div(odl).negate()), relS = z3(doSceny(W, rel)), wid = z3(clamp(vS, 0, 1)), dzien = z1(dzienZ(wid)), noc = z1(max(dzien.oneMinus(), W.noc)), N = z3(normalize(vN.xyz)), P = rel.add(W.oko), cien = z1(cienB(P, vec3(0, 0, 1))), sz = texture(T.szum, vec2(0)), wynik = vec4(0).toVar();
    const nl = z1(max(dot(N, W.slonce).mul(.62).add(.38), 0)), E = z3(natezenie({ W, N, NS: doSceny(W, N), relS, wid, dzien, cien, ao: float(.9), nl })), pod = z1(max(dot(V, W.slonce).negate(), 0)); E.addAssign(wid.mul(cien).mul(trzy(SWIATLO.barwa)).mul(pod.mul(pod).mul(.35))); E.addAssign(wspolne.walka(doSceny(W, N), relS));
    // Kurtyna wisi w cieniu korony, przed świecącym szkłem: dostaje jego turkus, inaczej z białej wody robi się szara zasłona
    const kurt = z1(step(1.5, rodz).mul(step(rodz, 2.5))); E.addAssign(mix(vec3(.05, .11, .13), vec3(.40, .50, .54), dzien).mul(kurt));
    const zPalmy = z1(step(rodz, 1.5)), blisko = gladko(6, 60, odl);
    If(rodz.greaterThan(4.5).and(rodz.lessThan(5.5)), () => {      // kłąb pyłu: miękka kula z szumem, który pełznie w górę
      const q = z2(vec2(u, e)), r = z1(length(q)), p = q.mul(.21).add(vec2(ziarno.mul(.137), ziarno.mul(.311).sub(W.czas.mul(.012)))), a = z1(sz.sample(p).grad(ux.mul(.21), uy.mul(.21)).x.sub(.5).mul(5.5).add(.55)), gest = z1(gladko(1, .15, r.add(a.sub(.5).mul(.35)))); wynik.assign(vec4(vec3(.86, .92, .95).mul(E.mul(1.06).add(vec3(.045, .06, .068))).add(vec3(.30, .52, .58).mul(noc.mul(.35))), clamp(gest.mul(gest).mul(a.mul(.7).add(.45)).mul(vR.w).mul(gladko(20, 260, odl)), 0, .8)));
    }).ElseIf(rodz.greaterThan(6.5), () => {      // piana na lustrze: przy samej wodzie zwarta, dalej koronka, która odpływa
      const q = z2(vec2(u, s.mul(40))), qx = z2(vec2(mx.x, mx.y.mul(40))), qy = z2(vec2(my.x, my.y.mul(40))), pr = (o, v, k) => sz.sample(vec2(q.x.div(o).add(ziarno.mul(.17)), q.y.sub(W.czas.mul(v)).div(o))).grad(qx.div(o), qy.div(o))[k].sub(.5).div(.074), koronka = z1(pr(46, 3.4, 'x').mul(.6).add(pr(17, 2.4, 'z').mul(.55)).add(pr(120, 1.6, 'y').mul(.5)));
      const zwarta = gladko(.0, .10, s).mul(gladko(.40, .12, s)).mul(.92), dalsza = clamp(koronka.mul(.30).add(.46).sub(s.mul(.62)), 0, 1).mul(gladko(1, .55, s)), a = z1(max(zwarta.mul(koronka.mul(.10).add(.92)), dalsza.mul(.9)).mul(gladko(1, .55, abs(e))).mul(vN.w).mul(blisko));
      wynik.assign(vec4(vec3(.86, .92, .93).mul(E.add(vec3(.06, .08, .085))).add(vec3(.34, .66, .72).mul(noc.mul(.62))), clamp(a, 0, .94)));
    }).Else(() => {
      const wybor = (t) => select(rodz.lessThan(.5), t[0], select(rodz.lessThan(1.5), t[1], select(rodz.lessThan(2.5), t[2], select(rodz.lessThan(3.5), t[3], select(rodz.lessThan(4.5), t[4], t[3]))))), L = z1(wybor(STRUGI.map((q) => float(q[0])))), okres = z1(wybor(STRUGI.map((q) => float(q[1])))), t = W.czas, mgla = z1(step(5.5, rodz)), wys = z1(clamp(s.div(wybor([90, 60, 580, 5800, 900].map((v) => float(v)))), 0, 1));
      const probka = (sx, st, pred, kan, dod) => sz.sample(vec2(u.div(sx).add(ziarno.mul(.173 + dod)), tau.sub(t.mul(pred)).div(st).add(ziarno.mul(.37)))).grad(vec2(ux.x.div(sx), ux.y.div(st)), vec2(uy.x.div(sx), uy.y.div(st)))[kan].sub(.5).div(.074);
      // strugi w czasie lotu: grube liny, cienkie nici i drobne krople; wartości w odchyleniach standardowych
      const liny = z1(probka(L.mul(9), okres.mul(11), 1, 'x', 0)), nici = z1(probka(L.mul(2.4), okres.mul(5), 1, 'y', .4)), krople = z1(probka(L.mul(.7), okres.mul(.9), 1, 'z', .7));
      // czoło jest łukiem z postrzępionym brzegiem: proste dawało na krawędzi progu prostokątne płaty
      // czoła: w każdej kolumnie co pewien czas spada zbita porcja wody z warkoczem nad sobą
      const kolumna = (sz_, ok, pr) => { const wij = liny.mul(.22).add(nici.mul(.10)), q = u.div(sz_).add(wij).add(ziarno.mul(.61)), k = z1(floor(q)), r = z1(los1(k.mul(12.99).add(ziarno))), x = z1(fract(q).sub(.5).mul(2)), f = z1(fract(t.sub(tau).div(ok.mul(r.mul(.6).add(.7))).add(r.mul(17)).sub(x.mul(x).mul(.17)).add(nici.mul(.028)))), px = z1(length(vec2(ux.x, uy.x)).div(sz_)), py = z1(length(vec2(ux.y, uy.y)).div(ok)), czolo = gladko(0, .15, f).mul(pow(f.oneMinus(), 1.6)).mul(1.1), szer = gladko(1, 0, abs(x).add(f.mul(-.30)).add(nici.mul(.05)).add(.18)); return mix(czolo.mul(szer).mul(pr), float(.16).mul(pr), gladko(.25, .8, max(px, py))); };
      const czola = z1(kolumna(L, okres, 1).add(kolumna(L.mul(.43), okres.mul(.62), .7)));
      const gestosc = z1(wybor([1.16, 1.0, .92, .90, .50].map((v) => float(v))).sub(wys.mul(wybor([.16, .25, .34, .46, .05].map((v) => float(v)))))), rwie = z1(gladko(.0, .22, wys)), krycie = z1(gestosc.add(liny.mul(.13)).add(nici.mul(.13).mul(rwie.mul(.7).add(.3))).add(krople.mul(mix(float(.05), .02, step(3.5, rodz)))).add(czola.sub(.25).mul(rwie).mul(.85)));
      // brzeg strugi strzępi się: nici wybiegają poza taflę, a pojedyncze giną
      const kraw = z1(gladko(1.0, wybor([.985, .55, .72, .46, .2].map((v) => float(v))), abs(e).add(liny.mul(.07)).add(nici.mul(.06))));
      const a = z1(clamp(krycie, 0, 1).mul(kraw).mul(vN.w));
      const jasne = z1(clamp(nici.mul(mix(float(.19), .08, step(3.5, rodz).mul(step(rodz, 4.5)))).add(liny.mul(.17)).add(czola.mul(mix(float(.42), .85, gladko(.04, .30, wys)))).add(wybor([.36, .36, .27, .24, .34].map((v) => float(v)))).add(wys.mul(.12)), 0, 1)), glab = mix(vec3(.27, .47, .56), vec3(.13, .50, .58), zPalmy), kolor = z3(mix(glab, vec3(.84, .90, .925), gladko(.08, .92, jasne)));
      // zasłona pyłu dookoła Welonu: prawie przezroczysta, gęstnieje ku dołowi
      const pyl = z1(clamp(gladko(.06, .9, wys).mul(.34).add(.03).add(liny.mul(.045)), 0, .5).mul(gladko(1, .15, abs(e).add(liny.mul(.05))))); a.assign(mix(a, pyl.mul(vN.w), mgla)); kolor.assign(mix(kolor, vec3(.86, .92, .95), mgla));
      // Kurtynę rozcina kołnierz tunelu kolejki: woda opływa go i schodzi się dopiero sto kilkadziesiąt metrów niżej
      const c = vec3(kolnierz[0] - X0, kolnierz[1], kolnierz[2]), dk = vA.yzw.sub(c), wb = length(dk.xy), nk = dk.z.negate(), pas = gladko(8, 0, wb.sub(float(kolnierz[3] + 3).mul(select(nk.greaterThan(0), clamp(float(1).sub(nk.div(210)), 0, 1).sqrt(), clamp(float(1).sub(nk.div(kolnierz[3]).pow2()), 0, 1).sqrt())))).mul(step(-kolnierz[3], nk)); a.mulAssign(pas.mul(step(1.5, rodz)).mul(step(rodz, 2.5)).oneMinus());
      a.mulAssign(mix(float(1), gladko(5790, 5480, s), step(2.5, rodz).mul(step(rodz, 3.5)).add(mgla)));      // Welon nie kończy się równą krawędzią: w dole przechodzi w mgłę
      // u dołu woda nie leży na lustrze płaskim językiem: rozlewa się i ginie w pianie
      a.mulAssign(gladko(.80, .97, N.z).mul(wys.greaterThan(.35).select(float(.80), float(.25))).mul(step(.5, rodz)).mul(step(rodz, 2.5)).oneMinus());
      a.mulAssign(gladko(108, 124, s).mul(step(rodz, .5)).oneMinus());      // próg: za stopą zostaje sama piana na lustrze
      const E2 = E.mul(mix(float(.78), 1.02, jasne));
      wynik.assign(vec4(kolor.mul(E2.add(vec3(.10, .115, .12))).add(kolor.mul(vec3(.62, .84, .92)).mul(noc).mul(mix(float(.20), .78, zPalmy))), a.mul(blisko)));
    });
    return vec4(max(wynik.rgb, vec3(0)), clamp(wynik.a, 0, 1));
  })();
  mat.map = mat.alphaMap = null; return mat;
}

export function utworzWodospady({ D, uklad, W, T, welon = null }) {
  const q = siatkaWody(D, uklad, welon), g = new THREE.BufferGeometry(), n = q.A.length / 4, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = q.A[i * 4]; p[i * 3 + 1] = q.A[i * 4 + 1]; p[i * 3 + 2] = q.A[i * 4 + 2]; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('spadA', new THREE.BufferAttribute(q.A, 4)); g.setAttribute('spadB', new THREE.BufferAttribute(q.B, 4)); g.setAttribute('spadN', new THREE.BufferAttribute(q.N, 4)); g.setIndex(new THREE.BufferAttribute(q.ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const piksel = uniform(.001).setName('mbSpadPiksel').setGroup(renderGroup), m = new THREE.Mesh(g, materialWodospadow({ W, T, X0: uklad.X0, kolnierz: q.kolnierz, piksel })); m.name = 'RingStocznia:B:morze:spadająca woda'; m.renderOrder = 2; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; const stan = { trojkaty: q.ix.length / 3, rysunki: 0 };
  return { siatki: [m], stan, klatka(oko, widok) { piksel.value = 2 * Math.tan(widok.fov * Math.PI / 360) / Math.max(400, widok.wiersze); m.visible = true; stan.rysunki = 1; }, ukryj() { m.visible = false; stan.rysunki = 0; }, dispose() { g.dispose(); m.material.dispose(); } };
}
