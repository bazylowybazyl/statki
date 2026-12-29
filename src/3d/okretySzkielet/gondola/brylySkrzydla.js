// SILNIK-SKRZYDŁO MARSA — bryła wersji D (obraz Codexa `.tmp/gondola/codex/silnik-D-1.png`, wybór użytkownika 2026-12-28: „Buduj D”,
// „skrzydło, głęboki wylot, okno na plazmę”). Metry modelu Olimpu (×3 w grze): oś +X ku rufie, Y góra, Z szerokość; x = 0 to przód dawnych
// szczelin, ściana rufy x = 10, y = 0 to środek wylotu. Od góry: szczelina ciągu wstecznego na krawędzi pokładu → strome czoło z oknem na
// poprzeczną komorę plazmy w pierścieniach → skrzydło z wlotami i pasem → głęboki wylot z ram schodzących w głąb → broda z drugą szczeliną.
// Linie góry i brody zaczynają się dokładnie na obrysie rufy (`WREGA`), końce skrzydła leżą na gondolach nad małymi dyszami.
import { MAT as M, Kreator } from './kreator.js';
import { STREFY_L as Z } from '../../../okrety-szkielet/gondola/lamele.js';

/** Części ruchome (indeksy w `U.ruch`): dwa zestawy pierścieni obracają się przeciwnie, lamele i wargi idą falą od środka. */
export const CZESC_S = Object.freeze({ STALA: 0, PIERSCIEN: 1, LAMELA: 2, WARGA: 3, PIERSCIEN_B: 4 });
const PRZESUW = 7.83;                   // y = z okrętu / 3 + 7,83
/** Obrys rufy kadłuba [z, y]: góra i dół (odczyt z płyt przy x okrętu −2084). */
export const WREGA = Object.freeze({ gora: Object.freeze([[0, 84], [33, 87.6], [53, 90.6], [87, 94.6], [107, 86.8], [133, 71.4], [147, 64.4]]), dol: Object.freeze([[0, -68.4], [67, -61.4], [100, -55], [133, -41], [147, -33]]) });
export const SK = Object.freeze({
  rufa: 80, szer: 145.4,
  okno: Object.freeze({ x: 26.5, y: 60, r: 7.8, R: 11.2, pol: 117 }),                       // oś komory plazmy
  czolo: Object.freeze({ x: 27, y: 84, nach: 0.57 }),                                       // strome czoło z oknem: x = 27 + (84 − y) · 0,57
  ramy: Object.freeze([[77.6, 1.4], [71.5, 6], [47.5, 12.4], [38.8, 16], [31.4, 19]]),      // [x, odsunięcie od obrysu wylotu]
  gardziel: Object.freeze({ x: 22, hy: 5.4, hz: 98 }),
  // lamele: dwa rzędy po 28, leżą w suficie i podłodze wylotu, przy hamowaniu opadają i podnoszą się do środka
  lamel: 28, krok: 8.6, os: 67.6, wciecie: 8.9, spoczynek: 14.8 * Math.PI / 180, zasiegFali: 118,
  // górna szczelina ma zamknięty środek (`srodek`), a jej gaz idzie skosem na boki: tangens kąta = skos[0] + skos[1] · z
  warga: Object.freeze({ szer: 28, kat: 0.5 }), szczelina: Object.freeze({ gora: [10.5, 20.5], dol: [60, 73], srodek: 28, brzeg: 112, skos: [0.6, 0.00357] }),
  wys: -PRZESUW - 14 / 3, odsuniecie: 0,
  wylot: Object.freeze([[0, 28], [123, 28], [135.5, 18.5], [113.5, -19.5], [103, -27.5], [0, -27.5]]),      // obrys wylotu (połowa z ≥ 0) [z, y]
  gora: WREGA.gora,
  pierscienie: Object.freeze([-83, -65, -47, -21, 21, 47, 65, 83]), stozek: 88.6, przewody: Object.freeze([-98, -69, -46, -23, 0, 23, 46, 69, 98]), nisza: [4, 31], pletwy: [7, 13.2], wtryski: 12,
  gaz: Object.freeze({ hz: 112, komora: 87, czolo: 96, listwa: [96, 113], pudlo: 142 })
});
/**
 * BOCZNY SILNIK OLIMPU: ten sam przekrój, krótszy i postawiony pionowo (oś Y na zewnątrz burty, Z w pionie). Słowa użytkownika 2026-12-28:
 * „boczne silniki teraz nie pasują (…) takie same wbudowane mniejsze (może pionowe?) musisz mieć na bokach”. Blok pancerza wypełnia wnękę
 * po dawnej gondoli od ściany (x = 0) i nachodzi kołnierzem na jej ramę (x ≥ 9,5). Gaz wsteczny wychodzi tylko na zewnątrz burty,
 * bo po stronie środka stoją małe dysze.
 */
export const SB = Object.freeze({
  ...SK, szer: 64, skala: 0.8,
  okno: Object.freeze({ x: 26.5, y: 60, r: 7.8, R: 11.2, pol: 43 }),
  gardziel: Object.freeze({ x: 22, hy: 5.4, hz: 27 }),
  lamel: 10, krok: 8.2, zasiegFali: 41,
  warga: Object.freeze({ szer: 25, kat: 0.5 }), szczelina: Object.freeze({ gora: [10.5, 20.5], dol: null, srodek: 0, brzeg: 49, skos: [0, 0], burta: 0.42 }),
  wylot: Object.freeze([[0, 28], [48, 28], [54.5, 20.5], [54.5, -20], [47.5, -27.5], [0, -27.5]]),
  gora: Object.freeze([[0, 90], [25, 90], [49, 67.5], [54, 60], [63, 45]]),
  pierscienie: Object.freeze([-28, -9.5, 9.5, 28]), stozek: 33.4, przewody: Object.freeze([-19, 0, 19]), nisza: [2, 27], pletwy: [2, 13.2], wtryski: 3,
  gaz: Object.freeze({ hz: 45, komora: 32, czolo: 38, listwa: [34, 46], pudlo: 62 })
});
/** Obrót lameli od położenia przy ścianie do pionu. */
export const KAT_LAMELI = -(Math.PI / 2 - SK.spoczynek);
const lin = (P, z) => { z = Math.abs(z); for (let i = 1; i < P.length; i++) if (z <= P[i][0]) { const a = P[i - 1], b = P[i]; return a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0]); } return P.at(-1)[1]; };
export const goraRufy = (z) => lin(WREGA.gora, z), dolRufy = (z) => lin(WREGA.dol, z);
/** Obrys wylotu zsunięty do środka o `d`: pełna pętla [z, y] w kolejności od górnego środka przez prawą stronę. */
export function obrysWylotu(d, C = SK) {
  const P = [...C.wylot.slice(1, 5), ...C.wylot.slice(1, 5).reverse().map(([z, y]) => [-z, y])], n = P.length, L = P.map((a, i) => { const b = P[(i + 1) % n], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dz * dz + dy * dy), nz = dy / l, ny = -dz / l; return { nz, ny, c: nz * a[0] + ny * a[1] + d }; });
  // środek obrysu leży po stronie +normalnej, więc przesunięcie o +d idzie do środka
  return P.map((_, i) => { const a = L[(i + n - 1) % n], b = L[i], w = a.nz * b.ny - b.nz * a.ny; return [(a.c * b.ny - b.c * a.ny) / w, (a.nz * b.c - b.nz * a.c) / w]; });
}
/** Zakres wysokości obrysu zsuniętego o `d` w miejscu `z`: [dół, góra]. */
function zakresWylotu(d, z, C) {
  const P = obrysWylotu(d, C); let a = 1e9, b = -1e9;
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((p[0] - z) * (q[0] - z) > 0 || p[0] === q[0]) continue; const y = p[1] + (q[1] - p[1]) * (z - p[0]) / (q[0] - p[0]); a = Math.min(a, y); b = Math.max(b, y); }
  return [a, b];
}
const prog = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mieszaj = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), odejm = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dlug = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1;
const krzyz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Warsztat obu silników: cegiełki i części, które mają ten sam przepis przy każdej długości (`C` — `SK` albo `SB`). */
export function warsztat(k, C, detal) {
  const obie = (fn) => { fn(1); fn(-1); }, SK = C, goraRufy = (z) => lin(C.gora, z), obrys = (d) => obrysWylotu(d, C);
  const xCzola = (y) => SK.czolo.x + (SK.czolo.y - y) * SK.czolo.nach;

  // ------------------------------------------------------------------------------------------ cegiełki
  /** Płyta z obrysu 3D (wypukłego): `g` ponad obrysem wzdłuż normalnej `na`, z fazą. Ściany boczne schodzą pod obrys o `pod`. */
  const plyta = (P, na, g, faza = 0.5, pod = 1.2) => {
    if (detal === 2) faza = 0;
    let n = [0, 0, 0]; for (let i = 1; i < P.length - 1; i++) { const c = krzyz(odejm(P[i], P[0]), odejm(P[i + 1], P[0])); n = [n[0] + c[0], n[1] + c[1], n[2] + c[2]]; }
    const l = dlug(n); n = n.map((v) => v / l); if (n[0] * na[0] + n[1] * na[1] + n[2] * na[2] < 0) n = n.map((v) => -v);
    const m = P.length, sr = P.reduce((s, p) => [s[0] + p[0] / m, s[1] + p[1] / m, s[2] + p[2] / m], [0, 0, 0]), nad = (p, h) => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
    // zsunięcie do środka o `faza` na bok (przybliżenie przez dwusieczne w płaszczyźnie)
    const zwez = (d) => P.map((p, i) => { const a = odejm(P[(i + m - 1) % m], p), b = odejm(P[(i + 1) % m], p), la = dlug(a), lb = dlug(b), u = a.map((v) => v / la), w = b.map((v) => v / lb), s = [u[0] + w[0], u[1] + w[1], u[2] + w[2]], ls = dlug(s), cs = u[0] * w[0] + u[1] * w[1] + u[2] * w[2], pol = Math.sqrt(Math.max(0.03, (1 - cs) / 2)); return [p[0] + s[0] / ls * d / pol, p[1] + s[1] / ls * d / pol, p[2] + s[2] / ls * d / pol]; });
    const A = P.map((p) => nad(p, -pod)), B = P.map((p) => nad(p, g - faza)), C = faza ? zwez(faza).map((p) => nad(p, g)) : P.map((p) => nad(p, g));
    for (let i = 0; i < m; i++) { const j = (i + 1) % m, bok = odejm(mieszaj(P[i], P[j], 0.5), sr); k.sciana([A[i], A[j], B[j], B[i]], bok); if (faza) k.sciana([B[i], B[j], C[j], C[i]], [bok[0] / dlug(bok) + n[0], bok[1] / dlug(bok) + n[1], bok[2] / dlug(bok) + n[2]]); }
    k.sciana(C, n);
  };
  /** Pas powierzchni między dwiema łamanymi o tej samej liczbie punktów; `na(p)` — zwrot. */
  const pasmo = (A, B, na, zamknij = false) => { const n = A.length; for (let i = 0; i < (zamknij ? n : n - 1); i++) { const j = (i + 1) % n, S = [A[i], A[j], B[j], B[i]]; k.sciana(S, na(S.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4, s[2] + p[2] / 4], [0, 0, 0]))); } };
  /** Poszycie: każde pole między pętlami to osobna płyta z fugą. */
  const poszycie = (petle, na, g = 1.3, fuga = 0.35) => { for (let i = 0; i + 1 < petle.length; i++) for (let j = 0; j + 1 < petle[i].length; j++) { const S = [petle[i][j], petle[i][j + 1], petle[i + 1][j + 1], petle[i + 1][j]]; if (S.some((p, q) => dlug(odejm(p, S[(q + 1) % 4])) < 1.5)) continue; const sr = S.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4, s[2] + p[2] / 4], [0, 0, 0]); plyta(S.map((p) => { const v = odejm(sr, p), l = dlug(v); return [p[0] + v[0] / l * fuga * 1.4, p[1] + v[1] / l * fuga * 1.4, p[2] + v[2] / l * fuga * 1.4]; }), na(sr), g); } };
  /** Pręt wzdłuż pętli punktów (przekrój prostokątny a × b): ramki i neonowe krawędzie. `x0…x1` wzdłuż osi, `d0…d1` do środka obrysu. */
  const ramka = (x0, x1, d0, d1) => { const A = obrys(d0), B = obrys(d1), T = (P, x) => P.map(([z, y]) => [x, y, z]), wSr = (p) => [0, -(p[1] - 0.2), -p[2] * 0.25];
    pasmo(T(A, x1), T(B, x1), () => [1, 0, 0], true); pasmo(T(A, x0), T(B, x0), () => [-1, 0, 0], true); pasmo(T(B, x0), T(B, x1), wSr, true); pasmo(T(A, x0), T(A, x1), (p) => wSr(p).map((v) => -v), true); };

  const naCzole = (z, y, w = 0) => { const l = Math.sqrt(1 + SK.czolo.nach ** 2); return [xCzola(y) + w / l, y + w * SK.czolo.nach / l, z]; }, nCzola = [1, SK.czolo.nach, 0];
  /** Strome czoło z oknem: `CZ` i `OK` — obrys czoła i okna w tych samych kątach (połowa z ≥ 0), `rog` — pole złożone z trójkąta, `gorne` — ile punktów ma górna krawędź okna. */
  const czolo = (CZ, OK, rog, gorne, sciete) => obie((s) => {
    const T = (P, w = 0) => P.map(([z, y]) => naCzole(z * s, y, w));
    k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => { const A = T(CZ), B = T(OK); for (let i = 0; i + 1 < A.length; i++) { if (i === rog) { plyta([A[i], A[i + 1], B[i + 1], B[i]], nCzola, 1.4, 0.45); continue; } plyta([A[i], A[i + 1], B[i + 1], B[i]].map((p, q, S) => { const sr = mieszaj(mieszaj(S[0], S[1], 0.5), mieszaj(S[2], S[3], 0.5), 0.5); return mieszaj(p, sr, 0.008); }), nCzola, 1.4, 0.45); } });
    k.z({ mat: M.GRAFIT }, () => { pasmo(T(CZ, -0.6), T(OK, -0.6), () => nCzola); });
    // ościeże okna i cienka listwa światła pod górną krawędzią
    k.z({ mat: M.STAL }, () => { pasmo(T(OK, 1), T(OK, -5), (p) => [-0.3, 68 - p[1], -s * 0.2 * Math.max(0, Math.abs(p[2]) - sciete)]); });
    k.z({ mat: M.POLER }, () => { const L = OK.slice(0, gorne).map(([z, y]) => [z * 0.985, y - 1.3]); pasmo(T(L, -1.2), T(L.map(([z, y]) => [z, y - 0.5]), -1.2), () => nCzola); });
  });
  const komora = () => {
  // nisza komory: gładkie dno za pierścieniami
  k.z({ mat: M.GRAFIT, strefa: Z.KOMORA, zar: 0.1 }, () => { const N = [[25, 80], [19, 78], [13.5, 72], [12.6, 58], [17, 48.5], [30, 47], [41, 55.6]];      // cała za czołem: wystająca ścianka rzucałaby cień na okno
    for (let i = 0; i + 1 < N.length; i++) for (let j = -C.nisza[0]; j < C.nisza[0]; j++) { const z0 = j * C.nisza[1], z1 = z0 + C.nisza[1], g = (z, y) => Math.min(y, goraRufy(z) - 3.2); k.sciana([[N[i][0], g(z0, N[i][1]), z0], [N[i][0], g(z1, N[i][1]), z1], [N[i + 1][0], g(z1, N[i + 1][1]), z1], [N[i + 1][0], g(z0, N[i + 1][1]), z0]], [28 - (N[i][0] + N[i + 1][0]) / 2, 62 - (N[i][1] + N[i + 1][1]) / 2, 0]); } });

  // --- komora: poprzeczna rura plazmy w pierścieniach
  const O = SK.okno, naOsi = (z, f, r) => [O.x + r * Math.cos(f), O.y + r * Math.sin(f), z];
  const torus = (z, w, r0, r1, o = {}) => { const seg = o.seg || (detal ? 18 : 36), od = o.od || 0, doo = o.do || 2 * Math.PI, P = [[z - w, r0], [z + w, r0], [z + w, r1 - 0.5], [z + w - 0.5, r1], [z - w + 0.5, r1], [z - w, r1 - 0.5]];
    for (let j = 0; j < seg; j++) { const a = od + (doo - od) * j / seg, b = od + (doo - od) * (j + 1) / seg, m = (a + b) / 2; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], dz = q[0] - p[0], dr = q[1] - p[1]; k.sciana([naOsi(p[0], a, p[1]), naOsi(p[0], b, p[1]), naOsi(q[0], b, q[1]), naOsi(q[0], a, q[1])], [-dz * Math.cos(m), -dz * Math.sin(m), dr]); } }
    if (o.do) for (const f of [od, doo]) k.sciana(P.map((p) => naOsi(p[0], f, p[1])), [f === od ? Math.sin(f) : -Math.sin(f), f === od ? -Math.cos(f) : Math.cos(f), 0]); };
  const kon = C.stozek - 88.6;
  for (const [i, z] of C.pierscienie.entries()) k.z({ czesc: i % 2 ? CZESC_S.PIERSCIEN : CZESC_S.PIERSCIEN_B, px: O.x, pr: O.y }, () => {
    k.z({ mat: M.PANCERZ }, () => torus(z, 2.3, 8.9, O.R - 0.6));
    k.z({ mat: M.ZARO, strefa: Z.PIERSCIENIE, zar: 0.5 }, () => torus(z, 1.7, 8.2, 9));
    k.z({ mat: M.POLER }, () => { for (const q of [-1, 1]) torus(z + q * 2.0, 0.7, 9.4, O.R); });
    // jarzma: po nich widać obrót
    for (let j = 0; j < 6; j++) k.z({ mat: M.GRAFIT }, () => torus(z, 1.5, O.R - 1, O.R + 0.35, { od: j * Math.PI / 3, do: j * Math.PI / 3 + 0.5, seg: 4 }));
  });
  obie((s) => {
    // stożki końcowe z cewkami, ściągi między pierścieniami
    k.z({ mat: M.STAL }, () => { for (const [z, r] of [[92, 10.2], [97.6, 9.2], [103, 7.8], [107.6, 6.2]]) if (z + kon < C.okno.pol) torus(s * (z + kon), 1.4, 3, r, { seg: 28 }); });
    k.z({ mat: M.STAL, strefa: Z.PIERSCIENIE, zar: 0.1 }, () => { for (const [z, r] of [[94.8, 8.6], [100.3, 7.4], [105.3, 6]]) if (z + kon < C.okno.pol) torus(s * (z + kon), 1.4, 2, r, { seg: 24 }); });
    k.z({ mat: M.ZARO, strefa: Z.KOMORA, zar: 0.2 }, () => torus(s * C.stozek, 1.2, 1, 7.9, { seg: 28 }));
  });
  k.z({ mat: M.POLER }, () => { for (const f of [2.2, 3.5, 4.9]) k.walec([O.x + 10.4 * Math.cos(f), -C.stozek - 1.4, O.y + 10.4 * Math.sin(f)], [O.x + 10.4 * Math.cos(f), C.stozek + 1.4, O.y + 10.4 * Math.sin(f)], 0.7, 0.7, { seg: 8 }); });
  k.z({ mat: M.MIEDZ }, () => { for (const z of C.przewody) k.rura([k.P(16, z, 50), k.P(14.5, z, 57), k.P(17, z, 63), k.P(20.5, z, 60)], 1, { odcinki: 4, seg: 7 }); });
  };
  const glebia = () => {
  // ------------------------------------------------------------------------------------------ głębia wylotu
  for (const [i, [x, d]] of SK.ramy.entries()) {
    k.z({ mat: M.GRAFIT, strefa: Z.WARGI, zar: 0.12 + 0.08 * i }, () => ramka(x - 3.4, x, d, d + 2.5));
    // rozgrzana krawędź: świeci pełną linią
    k.z({ mat: M.LAMPA }, () => ramka(x - 0.4, x + 0.3, d + 2.3, d + 2.75));
    k.z({ mat: M.ZARO, strefa: Z.WARGI, zar: 0.9 }, () => ramka(x - 3.2, x - 0.6, d + 2.4, d + 2.8));
    // ściany między ramami: ciemne lustra z cewkami i płetwami prowadzącymi
    const nast = SK.ramy[i + 1] || [SK.gardziel.x + 6, d + 2.7], A = obrys(d + 1.2).map(([z, y]) => [x - 3.2, y, z]), B = obrys(nast[1] + 0.6).map(([z, y]) => [nast[0] - 0.4, y, z]);
    k.z({ mat: M.CERAMIKA, strefa: Z.KANAL, zar: 0.18 + 0.12 * i }, () => pasmo(A, B, (p) => [0.3, -(p[1] - 0.2), -p[2] * 0.2], true));
    const ile = i === 1 || detal === 2 ? 0 : Math.round((x - 3.4 - nast[0]) / 2.6);
    k.z({ mat: M.MIEDZ, strefa: Z.KANAL, zar: 0.35 }, () => { for (let j = 1; j < ile; j++) { const t = j / ile, xx = x - 3.2 + (nast[0] - x + 2.8) * t, dd = d + 1.2 + (nast[1] - d - 0.6) * t; ramka(xx - 0.7, xx + 0.7, dd - 0.2, dd + 0.8); } });
    if (i === 1 || detal === 2) continue;      // tu na ścianach leżą lamele
    k.z({ mat: M.STAL, strefa: Z.GARDZIEL, zar: 0.2 + 0.1 * i }, () => { for (let j = -C.pletwy[0]; j <= C.pletwy[0]; j++) { const z = j * C.pletwy[1]; for (const q of [0, 1]) { const a = zakresWylotu(d + 1.2, z, C)[q], b = zakresWylotu(nast[1] + 0.6, z, C)[q], h = q ? -2.6 : 2.6; if (Math.abs(a) > 1e6 || Math.abs(b) > 1e6) continue; const S = [[x - 3.4, a, z], [nast[0], b, z], [nast[0], b + h, z], [x - 3.4, a + h, z]]; for (const w of [-1, 1]) k.sciana(S.map((p) => [p[0], p[1], p[2] + w * 0.45]), [0, 0, w]); k.sciana([[x - 3.4, a + h, z - 0.45], [x - 3.4, a + h, z + 0.45], [nast[0], b + h, z + 0.45], [nast[0], b + h, z - 0.45]], [0, h, 0]); } } });
  }
  // gardziel z rzędem wtryskiwaczy
  { const g = SK.gardziel, dl = SK.ramy.at(-1), hy = g.hy, A = obrys(dl[1] + 3.3).map(([z, y]) => [g.x + 6, y, z]);
    k.z({ mat: M.ZARO, strefa: Z.GARDZIEL, zar: 0.58 }, () => { pasmo(A, A.map(([, y, z]) => [g.x, y * 0.9, z * 0.99]), (p) => [0, -p[1], -p[2] * 0.2], true); k.klocek(g.x - 2, g.x, -g.hz - 6, g.hz + 6, -hy - 3, hy + 3); });
    k.z({ mat: M.ZARO, strefa: Z.KOMORA, zar: 0.8 }, () => { for (let i = -C.wtryski; i <= C.wtryski; i++) k.walec([g.x, i * 7.8, 0], [g.x + 3, i * 7.8, 0], 2.6, 1.7, { seg: 10 }); }); }

  // --- lamele: górny rząd leży w suficie wylotu, dolny w podłodze; przy hamowaniu obracają się o zawias i spotykają w środku
  for (const f of [0, Math.PI]) k.kat(f, () => { for (let i = -SK.lamel / 2; i < SK.lamel / 2; i++) {
    const t = (i + 0.5) * SK.krok, x = SK.os, rz = (f ? 27.5 : 28) - SK.wciecie, dl = rz - (f ? -0.2 : 0.3), c = Math.cos(SK.spoczynek), n = Math.sin(SK.spoczynek), sz = SK.krok / 2 - 0.16;
    const P = (u, w, q) => k.P(x - c * u + n * w, t + q, rz - n * u - c * w);      // u — wzdłuż lameli od zawiasu, w — ku środkowi wylotu
    const naS = [k.P(n, 0, -c)[0], k.P(n, 0, -c)[1], 0];
    k.z({ czesc: CZESC_S.LAMELA, px: x, pr: rz }, () => {
      k.z({ mat: M.CERAMIKA, strefa: Z.LAMELE, zar: (q) => 0.14 + 0.24 * prog(x - 14, x, q) }, () => plyta([P(0.2, 0, -sz), P(0.2, 0, sz), P(dl, 0, sz), P(dl, 0, -sz)], naS, 0.5, 0.15, 0.6));
      k.z({ mat: M.GRAFIT }, () => { plyta([P(1.2, 0.4, -sz + 0.85), P(1.2, 0.4, sz - 0.85), P(dl - 0.5, 0.4, sz - 0.85), P(dl - 0.5, 0.4, -sz + 0.85)], naS, 0.75, 0.3, 0); });
      k.z({ mat: M.LAMPA }, () => { const g = f ? -1 : 1; k.sciana([P(1, 0.56, g * (sz - 0.7)), P(1, 0.56, g * (sz - 0.36)), P(dl - 0.4, 0.56, g * (sz - 0.36)), P(dl - 0.4, 0.56, g * (sz - 0.7))], naS); });
      k.z({ mat: M.STAL }, () => k.walec([x, t - sz, rz], [x, t + sz, rz], 1.05, 1.05, { seg: 10 }));
    });
  } });
  };
  /**
   * Klapa szczeliny wstecznej w układzie obróconym o `f` (r — wysokość pokładu pod nią, na końcach a i b). `ruchoma` — unosi się przodem i pokazuje
   * rozżarzone kierownice ustawione w stronę, w którą idzie gaz (`skos` — tangens na zewnątrz); inaczej stały pancerz.
   */
  const klapa = (f, t0, t1, a, b, ruchoma, skos = 0) => k.kat(f, () => {
    const [xa, xb] = C.szczelina.gora, h = 2.5, py = (a + b) / 2 + h, L = (x, t, w) => k.P(x, t, a + (b - a) * (t - t0) / (t1 - t0) + w), G = [0, Math.cos(f), Math.sin(f)];
    if (!ruchoma) { k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => plyta([L(xa, t0, h - 0.9), L(xa, t1, h - 0.9), L(xb - 0.3, t1, h), L(xb - 0.3, t0, h)], G, 1.3, 0.5, h + 1)); return; }
    k.z({ mat: M.STAL }, () => plyta([L(xa + 1, t0, 0), L(xa + 1, t1, 0), L(xb + 2.6, t1, 0), L(xb + 2.6, t0, 0)], G, 0.7, 0.2, 4));
    k.z({ mat: M.ZARO, strefa: Z.LOPATKI, zar: 0.85 }, () => {
      plyta([L(xb - 0.6, t0 + 0.6, 0.6), L(xb - 0.6, t1 - 0.6, 0.6), L(xb - 1.8, t1 - 0.6, h - 0.4), L(xb - 1.8, t0 + 0.6, h - 0.4)], [-1, 0, 0], 0.4, 0.1, 0);
      const n = Math.max(2, Math.round((t1 - t0) / 5.6)), dl = xb - xa - 3.4, p = dl * skos / 2;
      for (let i = 0; i < n; i++) { const t = t0 + (t1 - t0) * (i + 0.5) / n, ta = Math.min(t1 - 0.4, Math.max(t0 + 0.4, t + p)), tb = Math.min(t1 - 0.4, Math.max(t0 + 0.4, t - p)); for (const q of [1, -1]) plyta([L(xa + 1.4, ta, 0.6), L(xb - 2, tb, 0.6), L(xb - 2, tb, h - 0.3), L(xa + 1.4, ta, h - 0.5)], k.P(skos * q, q, 0), 0.22, 0.06, 0); }
    });
    k.z({ czesc: CZESC_S.WARGA, px: xb, pr: py }, () => k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => plyta([L(xa, t0, h - 0.9), L(xa, t1, h - 0.9), L(xb - 0.3, t1, h), L(xb - 0.3, t0, h)], G, 1.3, 0.5, 0.5)));
  });
  /** Próg za klapami: spływa z ich wysokości na czoło. `ostatni` — zamknięty bokiem. */
  const prog1 = (za, zb, s, ostatni) => { const xb = C.szczelina.gora[1], h = 2.5, T = (x, w) => [[x, goraRufy(za) + w, za * s], [x, goraRufy(zb) + w, zb * s]], [a, b] = T(xb, h + 0.9), [c, e] = T(xb + 6.4, -0.6), [m, n] = T(xb, -3), g = ostatni ? 0.2 : 1;
    k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => { const f = [T(xb + 1, h + 1.4), T(xb + 3.2, (h + 1.2) * 0.9)]; b[1] -= h * (1 - g); k.sciana([a, b, f[0][1], f[0][0]], [-0.4, 1, 0]); k.sciana([f[0][0], f[0][1], f[1][1], f[1][0]], [0.2, 1, 0]); k.sciana([f[1][0], f[1][1], e, c], [1, 1, 0]); k.sciana([a, b, n, m], [-1, 0, 0]); if (ostatni) k.sciana([b, f[0][1], f[1][1], e, n], [0, 0, s]); }); };
  return { obie, xCzola, plyta, pasmo, poszycie, ramka, naCzole, nCzola, czolo, komora, glebia, klapa, prog1 };
}

/** Środkowy silnik Olimpu (wersja D). */
export function brylaSkrzydla({ ao = true, detal = 0 } = {}) {
  const k = new Kreator(detal), { obie, plyta, pasmo, poszycie, czolo, komora, glebia, klapa, prog1 } = warsztat(k, SK, detal);

  // ------------------------------------------------------------------------------------------ czoło z oknem
  const prog0 = (z) => lin([[0, 57], [54, 57], [100, 56.4], [146, 53.6]], z);            // próg okna: linia czoło–skrzydło
  // [obrys czoła, obrys okna] w tych samych kątach, połowa z ≥ 0
  const CZ = [[0, 82.8], [44, 87.6], [86, 93.2], [105, 86.4], [130, 72], [145.4, 63.8], [145.4, 53.7], [118, 55.3], [82, 56.7], [42, 57], [0, 57]];
  const OK = [[0, 77.4], [44, 78.8], [80, 81.6], [95, 75.4], [108, 67.6], [117, 62], [116.2, 60.8], [100, 60.6], [80, 60.2], [42, 60.2], [0, 60.2]];
  czolo(CZ, OK, 5, 5, 90);
  komora();

  // ------------------------------------------------------------------------------------------ skrzydło
  const warga0 = (z) => lin([[0, 35], [54, 35], [100, 35.4], [146, 37]], z);        // tylna krawędź skrzydła, na końcach lekko w górę
  const X0 = 43, X1 = 79.4, skrz = (x, z, w = 0) => { const t = (x - X0) / (X1 - X0), y = prog0(z) + (warga0(z) - prog0(z)) * t; return [x, y + w, z]; }, wGore = [0.4, 1, 0];
  obie((s) => {
    const q = (x, z) => skrz(x, z * s, -1.3), P = (pts) => pts.map(([x, z]) => q(x, z));
    // spód z otworem na wlot
    k.z({ mat: M.GRAFIT }, () => { for (const [x0, x1, Zs] of [[X0 - 1, 47, [0, 54, 100, 145.4]], [59, X1, [0, 54, 100, 145.4]], [47, 59, [0, 59.5]], [47, 59, [139.5, 145.4]]]) pasmo(Zs.map((z) => q(x0, z)), Zs.map((z) => q(x1, z)), () => wGore); });
    k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => {
      const f = 0.25, a0 = X0 - 0.6;
      plyta(P([[a0, 54 + f], [a0, 85], [47.4, 85], [58.6, 60], [58.6, 54 + f]]), wGore, 1.5, 0.35);
      plyta(P([[a0, 85], [a0, 99.9], [48.2, 99.9], [47.4, 85]]), wGore, 1.5, 0.35);
      plyta(P([[a0, 100.1], [a0, 129], [49.6, 129], [48.2, 100.1]]), wGore, 1.5, 0.35);
      plyta(P([[a0, 129 + f], [a0, 145.2], [58.8, 145.2], [58.8, 139], [49.6, 129 + f]]), wGore, 1.5, 0.35);
      plyta(P([[58.6, 54 + f], [58.7, 99.9], [61 - f, 99.9], [61 - f, 54 + f]]), wGore, 1.5, 0.35); plyta(P([[58.7, 100.1], [58.8, 145.2], [61 - f, 145.2], [61 - f, 100.1]]), wGore, 1.5, 0.35);
      for (const [a, b] of [[54 + f, 100 - f], [100 + f, 123 - f], [123 + f, 145.2]]) plyta(P([[61 + f, a], [61 + f, b], [X1, b], [X1, a]]), wGore, 1.5, 0.35);
    });
    // wlot: ciemne zagłębienie z ukośnymi łopatkami
    k.z({ mat: M.GRAFIT }, () => { const D = (pts) => pts.map(([x, z]) => skrz(x, z * s, -7)); const W = [[58.8, 59.7], [47.2, 84.8], [49.4, 129.2], [59, 139.4]]; for (const T of [[W[0], W[1], W[2]], [W[0], W[2], W[3]]]) k.sciana(D(T), wGore); for (let i = 0; i < 4; i++) { const a = W[i], b = W[(i + 1) % 4]; k.sciana([skrz(a[0], a[1] * s, -1), skrz(b[0], b[1] * s, -1), skrz(b[0], b[1] * s, -7), skrz(a[0], a[1] * s, -7)], [54 - (a[0] + b[0]) / 2, 0.1, s * (100 - (a[1] + b[1]) / 2)]); } });
    k.z({ mat: M.STAL }, () => { for (let i = 0; i < 9; i++) { const z = 71 + i * 7.4, prz = z < 85 ? 58.6 - (z - 60) * 0.448 : z < 129 ? 47.4 + (z - 85) * 0.05 : 49.6 + (z - 129) * 0.92, pt = (x, dz, w) => skrz(x, (z + dz) * s, w); plyta([pt(prz + 0.3, 0, -0.6), pt(58.5, 0, -0.6), pt(58.5, -4.4, -6.6), pt(prz + 0.3, -4.4, -6.6)], [0, 0.6, -s], 0.55, 0.12, 0.1); } });
    // podwójny pas od końca skrzydła do środka
    k.z({ mat: M.GRANAT, zdejmij: 1 }, () => { for (const [x, w] of [[65.2, 2.9], [69.4, 1.5]]) { const r = (z) => x + Math.max(0, z - 54) * (75.5 - x) / 90, sz = (z) => w * (1 - 0.72 * prog(60, 144, z)); for (const [a, b] of [[0, 53.7], [54.3, 99.7], [100.3, 122.7], [123.3, 144]]) plyta([[r(a), a], [r(b), b], [r(b) + sz(b), b], [r(a) + sz(a), a]].map(([xx, z]) => skrz(xx, z * s, 0)), wGore, 0.85, 0.12, 1); } });
    // koniec skrzydła: krótki, mocny róg zachodzący na ramę gondoli
    k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => { const w = [[79.3, 43.5], [79.3, 33], [83.6, 30], [86, 33.5], [83, 40.5]].map(([x, y]) => [x, y, 142.5]), e = [[79.3, 47.4], [79.3, 43.2], [81.8, 42], [82.8, 43.6], [81.4, 46.4]].map(([x, y]) => [x, y, 167]);
      for (let i = 0; i < 5; i++) { const j = (i + 1) % 5, S = [w[i], w[j], e[j], e[i]].map((p) => [p[0], p[1], p[2] * s]), c = S.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]); k.sciana(S, [c[0] - 81.6, c[1] - 41, 0]); } k.sciana(e.map((p) => [p[0], p[1], p[2] * s]), [0, 0, s]); k.sciana(w.map((p) => [p[0], p[1], p[2] * s]), [0, 0, -s]); });
  });
  k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => { const P = (pts) => pts.map(([x, z]) => skrz(x, z, -1.3)); plyta(P([[X0 - 0.6, -53.7], [X0 - 0.6, 53.7], [60.75, 53.7], [60.75, -53.7]]), wGore, 1.5, 0.35); plyta(P([[61.25, -53.7], [61.25, 53.7], [X1, 53.7], [X1, -53.7]]), wGore, 1.5, 0.35); });

  // ------------------------------------------------------------------------------------------ obudowa wylotu: czoło ramy, boki, broda
  { const K0 = obrysWylotu(0), half = (s) => { const g = (i) => { const [z, y] = K0[i]; return [z, y]; }; return s > 0 ? [[0, 28], g(0), g(1), g(2), g(3), [0, -27.5]] : [[0, 28], g(7), g(6), g(5), g(4), [0, -27.5]]; };
    obie((s) => {
      const I = half(s), Oz = [[0, 35], [118, 36], [145.4, 37], [123.5, -23], [109, -36.4], [0, -39.4]].map(([z, y]) => [z * s, y]);
      k.z({ mat: M.PANCERZ }, () => { for (let i = 0; i < 5; i++) { const A = [Oz[i], Oz[i + 1], I[i + 1], I[i]].map(([z, y]) => [SK.rufa, y, z]), sr = A.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]); plyta(A.map((p) => mieszaj(p, sr, 0.006)), [1, 0, 0], 1.6, 0.7, 3); } });
      k.z({ mat: M.GRAFIT }, () => { pasmo(Oz.map(([z, y]) => [SK.rufa - 0.4, y, z]), I.map(([z, y]) => [SK.rufa - 0.4, y, z]), () => [1, 0, 0]); });
      // boki i broda: od ramy wylotu do obrysu rufy
      const P1 = [[145.4, 37], [139.2, 20], [123.5, -23], [109, -36.4], [58, -38], [0, -39.4]], P2 = [[144.2, 50.5], [144.2, 14], [137, -26], [121, -43.6], [62, -50], [0, -52.6]], P3 = [[144.6, 62], [144.6, 6], [144.6, -31], [132, -40.4], [84, -57], [0, -67]];
      const T = (L, x) => L.map(([z, y]) => [x, y, z * s]), zw = (p) => [0, p[1] < -20 ? -1 : 0, Math.abs(p[2]) > 100 ? s : 0];
      k.z({ mat: M.GRAFIT }, () => { pasmo(T(P1, 79.6), T(P2, 50), zw); pasmo(T(P2, 50), T(P3, 21), zw); });
      k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => poszycie([T(P1, 79.4), T(P2, 50), T(P3, 21)], zw));
    }); }

  glebia();

  // ------------------------------------------------------------------------------------------ szczeliny ciągu wstecznego
  // górna: środkowe klapy są stałe, bo przed nimi stoi mostek; reszta kieruje gaz skosem na boki („żeby nie leciał w mostek”, użytkownik 2026-12-28)
  for (let i = -4; i < 4; i++) {
    const W = SK.warga.szer, z0 = i * W + 0.35, z1 = (i + 1) * W - 0.35, zs = (z0 + z1) / 2, T = SK.szczelina.skos;
    klapa(0, z0, z1, goraRufy(z0), goraRufy(z1), Math.abs(zs) > SK.szczelina.srodek, Math.sign(zs) * (T[0] + T[1] * Math.abs(zs)));
  }
  obie((s) => { for (const [za, zb] of [[0, 53], [53, 87], [87, 107], [107, 116]]) prog1(za, zb, s, zb === 116); });
  k.kat(Math.PI, () => { const [xa, xb] = SK.szczelina.dol, W = SK.warga.szer, spod = (x, z) => { const t = (79.4 - x) / 29.4; return -(lin([[0, -39.4], [58, -38], [109, -36.4]], z) * (1 - t) + lin([[0, -52.6], [62, -50], [121, -43.6]], z) * t); };      // r = −y
    for (let i = -4; i < 4; i++) {
      const z0 = i * W + 0.35, z1 = (i + 1) * W - 0.35, h = 2.6, r = (x, z, w) => k.P(x, z, spod(x, z) + w), wd = [0, -1, 0], pr = spod(xb, (z0 + z1) / 2) + h;
      k.z({ mat: M.ZARO, strefa: Z.LOPATKI, zar: 0.85 }, () => { for (const x of [xa + 3.4, xa + 7.6, xa + 11.4]) plyta([r(x, z0 + 0.6, 0.8), r(x, z1 - 0.6, 0.8), r(x - 2, z1 - 0.6, h - 0.2), r(x - 2, z0 + 0.6, h - 0.2)], [-1, 0, 0], 0.5, 0.1, 0); });
      k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => plyta([r(xb, z0, 1), r(xb, z1, 1), r(xb + 4, z1, 1), r(xb + 4, z0, 1)], wd, h, 0.7, 1.5));
      k.z({ czesc: CZESC_S.WARGA, px: xb, pr }, () => {
        k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => plyta([r(xa, z0, h - 0.4), r(xa, z1, h - 0.4), r(xb - 0.3, z1, h), r(xb - 0.3, z0, h)], wd, 1.2, 0.45, 0.4));
        k.z({ mat: M.LAMPA }, () => k.sciana([r(xa + 1, z0 + 2, h + 0.9), r(xa + 1, z1 - 2, h + 0.9), r(xa + 1.7, z1 - 2, h + 0.9), r(xa + 1.7, z0 + 2, h + 0.9)], wd));
      });
    } });

  if (ao) k.policzAO({ b: 1.9, ile: 24, zasieg: 56 });
  return k.dane();
}
