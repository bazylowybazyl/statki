// BOCZNY SILNIK OLIMPU — bryła. Skrócony silnik-skrzydło (`brylySkrzydla.js`, wymiary `SB`) postawiony pionowo: oś X ku rufie, Y na zewnątrz
// burty, Z w pionie; metry modelu × 0,8. Komora, głęboki wylot, lamele i klapy to te same przepisy co w środkowym (`warsztat`), tutaj są tylko
// krótkie czoło, skrzydło i obudowa. Bryła jest symetryczna względem Z, więc druga burta to obrót o 180° dookoła osi, bez odbicia.
import { MAT as M, Kreator } from './kreator.js';
import { STREFY_L as Z } from '../../../okrety-szkielet/gondola/lamele.js';
import { SB, obrysWylotu, warsztat } from './brylySkrzydla.js';

const XR = 9.8;      // kołnierz staje na ramie wnęki
/** Obrysy obudowy (połowa z ≥ 0) [z, y] od krawędzi skrzydła przez bok do środka spodu: przy wylocie, w połowie, przy ramie wnęki. */
const P1 = [[52.2, 35.4], [60.5, 28], [60.7, 0], [60.5, -26], [53, -36.4], [0, -39.4]], P2 = [[53.5, 56], [62, 44], [62.6, 4], [62, -32], [56, -50], [0, -53]], P3 = [[54, 60], [63, 45], [64, 6], [63.4, -38], [58, -62], [0, -66.5]];
/** Trzon we wnęce, między ścianą a kołnierzem. */
const TRZON = [[0, 82], [23, 81.5], [45, 61], [59, 44], [62, 6], [61.5, -38], [56.5, -60.5], [0, -65]];

export function brylaBoczna({ ao = true, detal = 0 } = {}) {
  const k = new Kreator(detal), { obie, xCzola, plyta, pasmo, poszycie, czolo, komora, glebia, klapa, prog1 } = warsztat(k, SB, detal);
  const T = (L, x, s) => L.map(([z, y]) => [x, y, z * s]), mies = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  czolo([[0, 88.8], [24.5, 88.3], [47.5, 66.6], [53.6, 58.8], [53.6, 56.8], [30, 57], [0, 57]], [[0, 80.5], [21, 80.3], [39, 63.6], [42.6, 61.4], [42.4, 60.5], [30, 60.2], [0, 60.2]], -1, 4, 38);
  komora();

  // ------------------------------------------------------------------------------------------ skrzydło: od progu okna do krawędzi wylotu
  const X0 = 43, X1 = 79.4, skrz = (x, z, w = 0) => [x, 57 + (35 - 57) * (x - X0) / (X1 - X0) + w, z], wGore = [0.4, 1, 0], WLOT = [[58.6, 13], [47.6, 19], [49.4, 42], [58.8, 48.4]];
  obie((s) => {
    const P = (pts) => pts.map(([x, z]) => skrz(x, z * s, -1.3)), a0 = X0 - 0.6, f = 0.22;
    k.z({ mat: M.GRAFIT }, () => { for (const [x0, x1, z0, z1] of [[X0 - 1, 47.4, 0, 54], [59, X1, 0, 52.6], [47.4, 59, 0, 12.8], [47.4, 59, 48.6, 53.6]]) pasmo([skrz(x0, z0 * s, -1.3), skrz(x0, z1 * s, -1.3)], [skrz(x1, z0 * s, -1.3), skrz(x1, z1 * s, -1.3)], () => wGore); });
    k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => {
      plyta(P([[a0, f], [a0, 19], [47.4, 19], [58.4, 13], [58.4, f]]), wGore, 1.5, 0.35);
      plyta(P([[a0, 19.3], [a0, 42], [49.2, 42], [47.6, 19.3]]), wGore, 1.5, 0.35);
      plyta(P([[a0, 42.3], [a0, 53.8], [58.6, 53.4], [58.6, 48.6], [49.4, 42.3]]), wGore, 1.5, 0.35);
      plyta(P([[58.8, f], [58.9, 53.4], [60.8, 53.3], [60.8, f]]), wGore, 1.5, 0.35);
      for (const [a, b] of [[f, 27.9], [28.2, 52.6]]) plyta(P([[61.2, a], [61.2, Math.min(b * 1.013, 53.3)], [X1, b], [X1, a]]), wGore, 1.5, 0.35);
    });
    // wlot z łopatkami
    k.z({ mat: M.GRAFIT }, () => { const D = (L) => L.map(([x, z]) => skrz(x, z * s, -7)); for (const q of [[0, 1, 2], [0, 2, 3]]) k.sciana(D(q.map((i) => WLOT[i])), wGore); for (let i = 0; i < 4; i++) { const a = WLOT[i], b = WLOT[(i + 1) % 4]; k.sciana([skrz(a[0], a[1] * s, -1), skrz(b[0], b[1] * s, -1), skrz(b[0], b[1] * s, -7), skrz(a[0], a[1] * s, -7)], [54 - (a[0] + b[0]) / 2, 0.1, s * (31 - (a[1] + b[1]) / 2)]); } });
    k.z({ mat: M.STAL }, () => { for (let i = 0; i < 4; i++) { const z = 20.5 + i * 7, prz = 47.7 + (z - 19) * 0.078, pt = (x, dz, w) => skrz(x, (z + dz) * s, w); plyta([pt(prz, 0, -0.6), pt(58.5, 0, -0.6), pt(58.5, -4.2, -6.6), pt(prz, -4.2, -6.6)], [0, 0.6, -s], 0.55, 0.12, 0.1); } });
    // podwójny pas przez skrzydło i dalej po boku obudowy
    k.z({ mat: M.GRANAT, zdejmij: 1 }, () => { for (const [x, w] of [[65.2, 2.9], [69.4, 1.5]]) {
      for (const [a, b] of [[0.3, 27.8], [28.4, 52.3]]) plyta([[x, a], [x, b], [x + w, b], [x + w, a]].map(([q, z]) => skrz(q, z * s, 0)), wGore, 0.85, 0.12, 1);
      const na = (q, j) => { const t = (79.4 - q) / 29.4 * 29.4 / 34.4, p = mies(P1[j], P2[j], t); return [q, p[1], p[0] * s]; };
      for (let j = 0; j < 3; j++) { const S = [na(x, j), na(x + w, j), na(x + w, j + 1), na(x, j + 1)], c = mies(mies(S[0], S[2], 0.5), mies(S[1], S[3], 0.5), 0.5), nor = j ? [0, 0, s] : [0, 0.7, s]; plyta(S.map((p) => [mies(p, c, 0.0)[0], mies(p, c, 0.015)[1], p[2]]), nor, 1.75, 0.12, 0); }
    } });
  });

  // ------------------------------------------------------------------------------------------ obudowa: czoło ramy, boki, spód, trzon we wnęce
  { const K0 = obrysWylotu(0, SB), pol = (s) => [[0, 28], ...(s > 0 ? [0, 1, 2, 3] : [7, 6, 5, 4]).map((i) => K0[i]), [0, -27.5]], OZ = [[0, 35], ...P1.slice(0, 2), ...P1.slice(3)];
    obie((s) => {
      const I = pol(s), O = OZ.map(([z, y]) => [z * s, y]);
      k.z({ mat: M.PANCERZ }, () => { for (let i = 0; i < 5; i++) { const A = [O[i], O[i + 1], I[i + 1], I[i]].map(([z, y]) => [SB.rufa, y, z]), sr = A.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]); plyta(A.map((p) => mies(p, sr, 0.008)), [1, 0, 0], 1.6, 0.7, 3); } });
      k.z({ mat: M.GRAFIT }, () => pasmo(O.map(([z, y]) => [SB.rufa - 0.4, y, z]), I.map(([z, y]) => [SB.rufa - 0.4, y, z]), () => [1, 0, 0]));
      const zw = (p) => [0, p[1] < -34 ? -1 : p[1] > 36 ? 0.7 : 0, Math.abs(p[2]) > 40 ? s : 0], petle = [T(P1, 79.4, s), T(P2, 45, s), T(P3, XR, s)];
      k.z({ mat: M.GRAFIT }, () => { pasmo(petle[0], petle[1], zw); pasmo(petle[1], petle[2], zw); });
      k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => poszycie(petle, zw));
      // skos od kołnierza do czoła: tu kończy się okno, a klapy zajmują tylko przód
      k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => { const G = [[25, 90], [49, 67.5], [54, 60]], N = [[24.5, 88.3], [47.5, 66.6], [53.6, 58.8]]; for (let i = 0; i < 2; i++) { const od = i ? XR + 0.4 : 22; plyta([[od, G[i][1], G[i][0]], [od, G[i + 1][1], G[i + 1][0]], [xCzola(N[i + 1][1]) - 0.4, N[i + 1][1], N[i + 1][0]], [xCzola(N[i][1]) - 0.4, N[i][1], N[i][0]]].map((p, q, A) => { const c = mies(mies(A[0], A[2], 0.5), mies(A[1], A[3], 0.5), 0.5), g = mies(p, c, 0.012); return [g[0], g[1] - 0.5, g[2] * s]; }), [0, 0.7, 0.7 * s], 1.2, 0.4, 3); } });
      // kratka chłodnicy na boku: na okręcie to wierzch i spód silnika, więc widać ją z góry
      const bok = (x, y, w) => { const t = (45 - x) / (45 - XR); return [x, y, (62.4 + 1.1 * t + w) * s]; };
      k.z({ mat: M.STAL, zdejmij: 1 }, () => { for (const [a, b, c, d] of [[17, 39, 27.5, 30], [17, 39, -23, -20.5], [17, 19.5, -20.5, 27.5], [36.5, 39, -20.5, 27.5]]) plyta([bok(a, c, 0.4), bok(b, c, 0.4), bok(b, d, 0.4), bok(a, d, 0.4)], [0, 0, s], 2, 0.4, 1.5); });
      k.z({ mat: M.GRAFIT, zdejmij: 1 }, () => { for (let i = 0; i < 8; i++) { const y = -18.4 + i * 6; plyta([bok(19.7, y, 1.2), bok(36.3, y, 1.2), bok(36.3, y + 3.6, 2.6), bok(19.7, y + 3.6, 2.6)], [0, -0.3, s], 0.5, 0.12, 0.6); } });
      const wew = T(TRZON, 0, s), wew2 = T(TRZON, XR, s), zew = T([[0, 90], [25, 90], [49, 67.5], ...P3.slice(0, 1), ...P3.slice(1)], XR, s), nor = (p) => [0, p[1] - 8, p[2]];
      k.z({ mat: M.GRAFIT }, () => { pasmo(wew, wew2, nor); });
      k.z({ mat: M.STAL }, () => { const w8 = [wew2[0], wew2[1], wew2[2], wew2[2], wew2[3], wew2[4], wew2[5], wew2[6], wew2[7]]; for (let i = 0; i + 1 < zew.length; i++) { const S = [zew[i], zew[i + 1], w8[i + 1], w8[i]]; k.sciana(i === 2 ? [S[0], S[1], S[2]] : S, [-1, 0, 0]); } });
    }); }

  glebia();

  // ------------------------------------------------------------------------------------------ szczelina wsteczna: prosta krawędź i dwa skosy
  const F = Math.atan2(22.5, 24), c = Math.cos(F), n = Math.sin(F), r = 90 * c + 25 * n;      // skos w układzie obróconym: stały promień, t wzdłuż krawędzi
  for (const [a, b] of [[-24.8, -0.2], [0.2, 24.8]]) klapa(0, a, b, 90, 90, true);
  obie((s) => {
    for (const [a, b] of [[-90 * n + 25 * c + 0.3, -25.1], [-24.9, -67.5 * n + 49 * c - 0.2]]) klapa(F * s, ...(s > 0 ? [a, b] : [-b, -a]), r, r, true);
    prog1(0, 25, s, false); prog1(25, 49, s, true);
  });

  if (ao) k.policzAO({ b: 1.9, ile: 24, zasieg: 56 });
  return k.dane();
}
