// BRYŁY KONSTRUKCJI RINGU (czyste): każdy moduł w czterech szczegółowościach, liczony z przekrojów. Układ modułu: x wzdłuż ringu [km] od jego osi, y = bok od
// osi kanału, z jak w świecie; gięcie do obręczy robi obraz. Barwy i kody powierzchni: `TWORZYWA`. `det`: 0 z bliska, 1 średnio, 2 z daleka, 3 na horyzont.
import { ARTERIE, GRODZ_Z, WIERZCH_GRODZI, KOLUMNA, LUK_NAD_KOLEJA, ODNOGA, PASY, PRETY_BRAMY, ROGI, ROGI_PODPORY, WARGA, brzegSciany } from './konstrukcja.js';
import { generator, generatorDal, generatorWirnik, glowica, glowiczka, GENERATOR } from './konstrukcjaGenerator.js';
import { petlaKlamry } from './konstrukcjaPetla.js';
import { SPOD, TYL, WIERZCH, FILAROW } from './konstrukcjaMaszyny.js';
import { T, TWORZYWA, wyb } from './konstrukcjaTworzywa.js';
import { Bufor, PI, dodaj, dot, gesta, gladko, il, norm, rowno, rzadko, styczne, szereg, zaokr } from './konstrukcjaBufor.js';

const { PORC, PORC_G, PORC_C, GRANAT, GRAFIT, ZLOTO, RURA, CHLODNICA, BATERIA, GALERIA, POKLAD, STAL, LAMPA, CIEPLA, CICHA, TECH, MIEDZ, ROBOCZA } = T;
export { T, TWORZYWA, petlaKlamry, generator, generatorDal, generatorWirnik, glowica };

// ── KLAMRA ──
/** Kawałków jednego pasa klamry: każdy ma własną szczegółowość. */
export const KAWALKOW_KLAMRY = 14;
const PRZEKROJ = [[[-1, .34], PORC_G, .05, 1], [[-.84, .74], PORC_G, .22, 3], [[-.4, .985], PORC_G, .22, 3], [[.4, .985], PORC_G, .22, 3], [[.84, .74], PORC_G, .22, 3], [[1, .4], ZLOTO, .03, 0], [[1, .28], PORC_C, .02, 0], [[.9, .1], PORC, .06, 1], [[.66, 0], PORC, .06, 1], [[.5, 0], ZLOTO, 0, 0], [[.46, .03], GRAFIT, 0, 0], [[.4, .3], GRAFIT, 0, 0], [[-.4, .3], GRAFIT, 0, 0], [[-.46, .03], ZLOTO, 0, 0], [[-.5, 0], PORC, 0, 0], [[-.66, 0], PORC, .06, 1], [[-.9, .1], PORC, .06, 1], [[-.985, .25], ZLOTO, .01, 0]];
const PRZEKROJ_DALI = [[[-1, .34], PORC_G], [[-.7, .86], PORC_G], [[0, 1], PORC_G], [[.7, .86], PORC_G], [[1, .34], PORC], [[.7, .03], PORC_C], [[-.7, .03], PORC]];
/** Pas klamry po stronie x > 0 (drugi to jego odbicie), kawałek `nr` z `KAWALKOW_KLAMRY`. */
export function klamra(nr, det) {
  const B = new Bufor(), G = petlaKlamry(), blad = wyb(det, .014, .055, .22, .8), punkty = rzadko(G.map((q, i) => [...q.p, i]), blad, 3), granice = szereg(0, G.length - 1, KAWALKOW_KLAMRY + 1).map(Math.round);
  // granice kawałków są wspólne dla wszystkich szczegółowości, więc sąsiednie kawałki zawsze się stykają
  const nry = [...new Set([granice[nr], ...punkty.map((q) => q[3]).filter((i) => i > granice[nr] + 3 && i < granice[nr + 1] - 3), granice[nr + 1]])]; if (nry.length < 3) nry.splice(1, 0, (nry[0] + nry[1]) >> 1);
  const Q = nry.map((i) => G[i]), C = Q.map((q) => q.p), U = Q.map((q) => { const u = norm(il(q.t, q.n)); return u[0] > 0 ? u.map((v) => -v) : u; }), V = Q.map((q, i) => { const v = norm(il(U[i], q.t)); return dot(v, q.n) < 0 ? v.map((x) => -x) : v; });
  const S = det < 2 ? zaokr(PRZEKROJ.map((q) => q[0]), PRZEKROJ.map((q) => q[2]), PRZEKROJ.map((q) => (det ? Math.min(1, q[3]) : q[3]))) : PRZEKROJ_DALI.map((q, i) => ({ p: q[0], bok: i })), tw = det < 2 ? PRZEKROJ : PRZEKROJ_DALI; let u0 = 0; for (let i = 1; i <= granice[nr]; i++) u0 += Math.hypot(...dodaj(G[i].p, G[i - 1].p, -1));
  B.ksztalt(C, U, V, Q.map((q) => S.map(({ p }) => [p[0] * q.w / 2, p[1] * q.h])), S.map((s) => tw[s.bok][1]), [null, null], u0);
  // przewody z generatora do głowic tarczy: w rowku po wewnętrznej stronie łuku
  if (det < 2) { const I = Q.map((_, i) => i).filter((i) => Q[i].p[1] < -7); if (I.length > 1) for (const u of [-.27, .27]) B.rura(I.map((i) => dodaj(dodaj(C[i], U[i], u * Q[i].w / 2), V[i], .05)), .085, MIEDZ, wyb(det, 6, 4)); }
  const na = (f) => Q.map((q, i) => dodaj(dodaj(C[i], U[i], f[0] * q.w / 2), V[i], f[1] * q.h)); B.linia(na([0, .285]), U, .055, CIEPLA); B.linia(na([-.985, .17]), V.map((v, i) => norm(dodaj(v, U[i], -.4))), .045, CIEPLA); return B;
}
/** Rozpory między pasami klamry: [{ p — koniec po stronie x > 0, n — normalna pętli, luk — wygięcie, gl, gr — pół głębokości i grubości }] km. Wspólne dla obrazu i brył zderzeń. */
export function rozporyKlamry() {
  const G = petlaKlamry(), w = []; let d = 0, ost = -7;
  for (let i = 1; i < G.length - 1; i++) {
    d += Math.hypot(...dodaj(G[i].p, G[i - 1].p, -1)); const q = G[i], szcz = 2 * q.p[0] - q.w; if (szcz < 2.2 || d - ost < 11 * (szcz > 6 ? 1 : 1.25)) continue; ost = d;
    const u = norm(il(q.t, q.n)), U = u[0] > 0 ? u.map((v) => -v) : u; w.push({ p: dodaj(dodaj(q.p, q.n, q.h * .36), U, q.w * .47), n: q.n, luk: (q.p[1] < 3 || q.p[2] > -10) ? .055 * szcz : -.02, gr: .085 + .01 * szcz, gl: .26 + .03 * szcz });
  }
  return w;
}
/** Rozpory i rynna z przewodami między pasami na plecach: raz na klamrę. */
export function klamraSrodek(det) {
  const B = new Bufor(), m = wyb(det, 9, 5, 3), kat = wyb(det, 12, 8, 4);
  if (det < 3) for (const { p, n, luk, gr, gl } of rozporyKlamry()) {
    const o = [-p[0], p[1], p[2]], t = szereg(0, 1, m), C = t.map((s) => dodaj([o[0] + (p[0] - o[0]) * s, p[1], p[2]], n, 4 * s * (1 - s) * luk)), Tn = norm(il([1, 0, 0], n)); B.ksztalt(C, C.map(() => Tn), C.map(() => n), t.map((s) => { const r = .75 + .9 * (2 * s - 1) ** 2; return Array.from({ length: kat }, (_, k) => { const a = 2 * PI * k / kat; return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .8 * gl * r, Math.sin(a) * gr * r]; }); }), PORC);
  }
  const z0 = -139, z1 = -23.5; B.siec([[[-3.6, 4.14, z0], [-3.6, 4.14, z1]], [[3.6, 4.14, z0], [3.6, 4.14, z1]]], GRAFIT, (i, j) => [i ? 7.2 : 0, j ? z1 - z0 : 0], true); if (det < 3) for (const [x, r] of [[-1.7, .42], [0, .62], [1.7, .42]]) B.rura([[x, 4.14 + r * .9, z0], [x, 4.14 + r * .9, z1]], r, RURA, wyb(det, 14, 8, 5), [1, 0, 0]);
  for (const x of [-3, 3]) B.linia([[x, 4.2, z0], [x, 4.2, z1]], [[1, 0, 0], [1, 0, 0]], .06, CICHA); return B;
}

// ── DOLNA ŚCIANA ── moduł od osi jednej kolumny (x = 0) do osi następnej (x = krok)
export function sciana(krok, det, brama = false, generatorTarczy = false) {
  const B = new Bufor(), pol = krok / 2, nx = wyb(det, 49, 21, 9, 3), X = szereg(0, krok, nx), W = X.map((x) => { const wx = x <= pol ? x : x - krok, q = brzegSciany(wx, pol, brama, { e: 0, c: 0 }); return { e: q.e, c: q.c, k: Math.exp(-((wx / 1.9) ** 2)) * .42 }; }), g = wyb(det, 14, 7, 4, 3);
  const pas = (f, mat, n = 0) => { const P = X.map((x, i) => { const q = f(W[i].e, W[i].c, W[i].k); return (n ? rowno(gesta(q, false, 12), n) : q).map(([b, z]) => [x, b, z]); }), i0 = nx >> 2, dl = [0]; for (let j = 1; j < P[0].length; j++) dl.push(dl[j - 1] + Math.hypot(P[i0][j][1] - P[i0][j - 1][1], P[i0][j][2] - P[i0][j - 1][2])); B.siec(P, mat, (i, j) => [X[i], dl[j]], false); };
  if (det === 3) {
    pas((e, c) => [[4.05, -141], [4.9, -145], [2.4, -151.6], [WARGA, -152.2]], PORC); pas((e) => [[WARGA, -152.2], [WARGA, -150.95], [WIERZCH, -150.65], [WIERZCH, TYL], [SPOD, TYL], [SPOD, -150.6], [e, -150.95], [e, -152.2]], [PORC_C, GRAFIT, TECH, TECH, TECH, GRAFIT, PORC_C]); pas((e, c) => [[e, -152.2], [e + .5 * (c - e), -152.6], [c, -149.7], [-6.6, -146.6]], [PORC, PORC, PORC_C]);
  } else {
    pas(() => [[4, -140.9], [4.7, -141.5]], STAL); pas((e, c, k) => [[4.7, -141.5], [5.15, -144.4], [4.95, -147.4], [4, -149.9 - k * .4], [2.6, -151.5 - k], [1.35, -152.25 - k], [.75, -152.3 - k]], PORC, g);
    pas((e, c, k) => [[.75, -152.3 - k], [.52, -152.2 - k], [WARGA, -151.9], [WARGA, -150.95], [WIERZCH, -150.65]], [ZLOTO, PORC_C, PORC_C, GRAFIT]);
    // komora maszynowni o głębokości pięciu kilometrów (wyposażenie: `konstrukcjaMaszyny.js`)
    pas(() => [[WIERZCH, -150.65], [WIERZCH, TYL], [SPOD, TYL], [SPOD, -150.6]], TECH); pas((e, c, k) => [[SPOD, -150.6], [e, -150.95], [e, -151.35], [e + .1, -151.75], [e + .02, -152.15 - k], [e - .2, -152.32 - k]], [GRAFIT, PORC_C, PORC_C, PORC_C, ZLOTO]);
    pas((e, c, k) => [[e - .2, -152.32 - k], [e + .24 * (c - e), -152.62 - k], [e + .5 * (c - e), -152.42 - k], [e + .74 * (c - e), -151.75 - k * .7], [e + .885 * (c - e), -151 - k * .4]], PORC, g);
    const a = (e, c, k) => [e + .885 * (c - e), -151 - k * .4]; pas((e, c, k) => { const [b, z] = a(e, c, k); return [[b, z], [b - .02, z + .14], [b - .11, z + .17]]; }, GRAFIT); pas((e, c, k) => { const [b, z] = a(e, c, k); return [[b - .11, z + .17], [c + .22, -150.25], [c + .02, -149.75], [c - .02, -149.35], [c + .22, -149]]; }, PORC, wyb(det, 7, 4, 3));
    pas((e, c) => [[c + .22, -149], [c + .34, -148.95]], ZLOTO); pas((e, c) => [[c + .34, -148.95], [c + 1.6, -148.6], [-7.35, -147.9], [-6.55, -146.6], [-6.35, -144.6]], PORC_C, g);
    const L = X.map((x, i) => { const [b, z] = a(W[i].e, W[i].c, W[i].k); return [x, b - .065, z + .13]; }); B.linia(L, L.map(() => norm([0, -.55, .8])), .05, CIEPLA);
  }
  if (det === 3) { const L = X.map((x, i) => [x, W[i].e + .885 * (W[i].c - W[i].e) - .1, -151.05]); B.linia(L, L.map(() => [0, -.7, .7]), .05, CIEPLA); return B; }
  // Rzadkie, płytkie filary: za nimi widać maszynownię. Lampy patrzą w głąb spod mosiężnych osłon na obu wargach, z zewnątrz widać tylko to, co oświetlają.
  const kr = krok / FILAROW, E = (x) => brzegSciany(x <= pol ? x : x - krok, pol, brama, { e: 0, c: 0 }).e;
  for (let i = 0; i < FILAROW; i++) {
    if (generatorTarczy && Math.abs((i + .5) - GENERATOR.filar) < .75) continue;      // filary ustępują generatorowi
    const x = (i + .5) * kr, e1 = E(x), m = wyb(det, 17, 9, 5), z0 = -150.3, z1 = -151.3, P = szereg(-1, 1, m).map((q0) => { const q = Math.abs(q0) ** .42, b = WARGA + (e1 - WARGA) * (Math.sign(q0) * q + 1) / 2, gr = .17 + (kr * .34 - .17) * q ** 9; return [[-1, 0], [-1, .8], [-.55, 1], [.55, 1], [1, .8], [1, 0]].map(([u, v]) => [x + u * gr, b, z0 + v * (z1 - z0)]); });
    B.siec(P, [PORC, PORC, PORC_G, PORC, PORC], (a, j) => [i * 3.1 + P[a][0][1] - SPOD, j * .28], true); if (det < 2) B.siec(P.map((q) => [q[5], q[0]]), PORC_C, null, true);
  }
  if (det < 2) for (let i = 0; i < 9; i++) { const x = krok * (i + .5) / 9; glowiczka(B, x, brzegSciany(x <= pol ? x : x - krok, pol, brama, { e: 0, c: 0 }).c, det); }
  if (det < 3) for (let i = 0; i < 14; i++) {
    const x0 = (i + .16) * krok / 14, x1 = (i + .84) * krok / 14; if (x0 < 1.25 || x1 > krok - 1.25) continue; const e1 = Math.max(E(x0), E(x1));
    for (const [b0, b1] of [[e1 + .06, e1 + .27], [WARGA - .22, WARGA - .02]]) { if (det < 2) B.pudlo([x0, b0, -151.72], [x1, b1, -151.66], ZLOTO); const n = wyb(det, 3, 2), xs = szereg(x0, x1, n), sb = (b0 + b1) / 2; B.linia(xs.map((x) => [x, sb, -151.61]), xs.map(() => [0, 1, 0]), .07, ROBOCZA); }
  }
  return B;
}
/** Grodź: płaska krawędź obręczy tam, gdzie ściana ma przerwę. Stoją przy niej doki, więc nie wystaje ponad dno ich basenów. `brzeg` [km] — na tylu kilometrach od kolumny basenu jeszcze nie ma i grodź sięga nad taras lądu. */
export function grodz(krok, det, brzeg = 0) {
  const B = new Bufor(), g = GRODZ_Z / 1000, wys = WIERZCH_GRODZI.przyKolumnie / 1000, nis = WIERZCH_GRODZI.podDokami / 1000, belki = WIERZCH_GRODZI.belki / 1000, X = brzeg ? [0, brzeg / 2, brzeg, brzeg + .25, (brzeg + krok) / 2, krok] : szereg(0, krok, det > 1 ? 2 : 8); B.siec(X.map((x) => { const w = x <= brzeg && brzeg ? wys : nis; return [[x, 4, -140.9], [x, 4, g + .25], [x, 3.75, g], [x, w + .28, g], [x, w, g + .28], [x, w, -144.4]]; }), [GRANAT, PORC, GRAFIT, PORC, PORC_C]);
  if (det < 3) for (const [b, x0, x1] of [[3.9, 0, krok], [belki - .15, brzeg, krok], ...(brzeg ? [[wys + .13, 0, brzeg]] : [])]) B.linia([[x0, b, g - .01], [x1, b, g - .01]], [[0, 1, 0], [0, 1, 0]], .05, CICHA); if (det > 1) return B;
  for (let i = 0; i < 7; i++) B.pudlo([(i + .5) * krok / 7 - .35, (i + .5) * krok / 7 + .4 < brzeg ? -6.1 : belki, g - .55], [(i + .5) * krok / 7 + .35, 3.5, g], STAL); return B;
}
/** Zakończenie ściany: przekrój przy kolumnie zwęża się jak dziób i siada na grodzi. x rośnie w stronę przerwy. */
export function koniecSciany(det) {
  const B = new Bufor(), g = GRODZ_Z / 1000, n = wyb(det, 14, 8, 5, 3), { e, c } = brzegSciany(0, 1, false, { e: 0, c: 0 }), P = [[4.02, g + .3], [4.9, -147.5], [4, -150.2], [2.6, -151.9], [.8, -152.7], [.4, -152.5], [e, -152.5], [e - .2, -152.72], [(e + c) / 2, -152.8], [c + .9, -151.3], [c, -149.75], [c + 1.2, -148.4], [-6.72, g + .3]], mat = [PORC, PORC, PORC, PORC, ZLOTO, GRAFIT, ZLOTO, PORC, PORC, PORC, PORC_C, PORC_C];
  B.siec(szereg(0, 1, n).map((t) => { const f = t * PI / 2, k = Math.max(.02, Math.cos(f)) ** .75, s = .62 + .38 * k; return P.map(([b, z]) => [6.2 * Math.sin(f), -1.35 + (b + 1.35) * s, g + .3 + (z - g - .3) * k]); }), mat, null, true); return B;
}
/** Żłobkowany trzon kolumny między koronami wieży z portu. Na horyzoncie (det 3) razem z prostymi koronami i kulami, bliżej stoją modele wież. */
export function trzon(det) {
  const B = new Bufor(), { r, z, korona, stopa, skala } = KOLUMNA, dl = det < 3 ? 1.761 * skala : 0, h0 = korona + dl, h1 = stopa - dl, m = wyb(det, 84, 28, 12, 6), H = [[h0, 1, PORC_G]];
  if (det < 2) for (const t of [.1, .5, .9]) { const h = h0 + t * (h1 - h0); H.push([h - .32, 1, ZLOTO], [h - .3, 1.055, PORC], [h + .3, 1.055, ZLOTO], [h + .32, 1, PORC_G]); } H.push([h1, 1, PORC_G]);
  B.siec(szereg(0, 2 * PI, m + 1).map((a, i) => H.map(([h, k]) => { const R = r * k * (k === 1 && det === 0 ? 1 - .045 * (i % 3 === 1 ? 1 : 0) : 1); return [Math.cos(a) * R, h, z + Math.sin(a) * R]; })), H.slice(0, -1).map((q) => q[2]), (i, j) => [2 * PI * r * i / m, H[j][0] - h0], true);
  if (det >= 3) for (const [y, k] of [[korona, -1], [stopa, 1]]) { B.toczenie([0, y, z], [0, k, 0], [[r, -2.2], [r * 1.12, -1.7], [r * 1.12, .02], [.72, .03]], PORC_G, m); B.toczenie([0, y + k * .43, z], [0, k, 0], [[.55, -.43], [.7, 0], [.5, .5], [0, .7]], PORC, m); }
  for (const t of [.1, .9]) { const y = h0 + t * (h1 - h0), k = szereg(0, 2 * PI, wyb(det, 29, 13, 7, 5)); B.linia(k.map((a) => [Math.cos(a) * r * 1.07, y, z + Math.sin(a) * r * 1.07]), k.map(() => [0, 1, 0]), .055, CIEPLA); } return B;
}
/** Pręty bramy odnogi: x = 0 w płaszczyźnie toru. */
export function prety(det) {
  const B = new Bufor(), O = [0, ODNOGA.lad + ODNOGA.promien, ODNOGA.z], KR = 17 * PI / 180, RS = 8.3, RK = ODNOGA.promien - 1.02, m = wyb(det, 22, 11, 6), q = szereg(0, 1, m), kier = (f) => [0, -Math.cos(f), -Math.sin(f)], S = det < 2 ? [[-1, -.09], [-1, .09], [-.62, .7], [0, 1], [.62, .7], [1, .09], [1, -.09], [.62, -.7], [0, -1], [-.62, -.7]] : [[-1, 0], [0, 1], [1, 0], [0, -1]], tw = det < 2 ? [ZLOTO, PORC_G, PORC_G, PORC_G, PORC_G, ZLOTO, PORC_G, PORC_G, PORC_G, PORC_G] : PORC_G;
  const pret = (C, w, g) => { const St = styczne(C), X = C.map(() => [1, 0, 0]); B.ksztalt(C, St.map((t) => norm(il([1, 0, 0], t))), X, C.map((_, i) => S.map(([u, v]) => [u * w(q[i]), v * g(q[i])])), tw, [PORC_G, PORC_G]); };
  for (const [kat, [b, z], [nb, nz]] of PRETY_BRAMY) {
    const f = kat * PI / 180, d = kier(f), P0 = [0, b - nb * .5, z - nz * .5], P1 = [0, b + nb * 3.4, z + nz * 3.4], P3 = dodaj(O, d, RS), P2 = dodaj(P3, d, -3.4), C = q.map((t) => [0, 1, 2].map((k) => (1 - t) ** 3 * P0[k] + 3 * t * (1 - t) ** 2 * P1[k] + 3 * t * t * (1 - t) * P2[k] + t ** 3 * P3[k]));
    pret(C, (t) => .21 + .1 * Math.sin(PI * t) + .8 * (1 - t) ** 6, (t) => .3 + .12 * Math.sin(PI * t) + 1.15 * (1 - t) ** 6); if (det < 2) B.toczenie(dodaj(P3, d, -.25), d, [[.28, -.2], [.41, -.11], [.41, .11], [.28, .2]], ZLOTO, wyb(det, 16, 8), { ref: [1, 0, 0] });
    for (const zn of [-1, 1]) pret(q.map((t) => { const th = t * PI / 2; return dodaj(O, kier(f + zn * KR / 2 * (1 - Math.cos(th))), RS - .25 + (RK - RS + .25) * Math.sin(th)); }), (t) => .2 - .07 * t, (t) => .3 - .1 * t);
  }
  return B;
}

// ── PLECY ── x = 0 na osi żebra (żebra, rogi) albo w połowie przęsła (pola, koryta)
const B0 = 4;
const PRZEKROJ_ZEBRA = [[[-1, 0], PORC, 0], [[-.74, .13], PORC, .1], [[-.46, .66], PORC, .14], [[-.33, .95], PORC, .08], [[-.13, 1], ZLOTO, 0], [[-.1, .97], GRAFIT, 0], [[.1, .97], ZLOTO, 0], [[.13, 1], PORC, 0], [[.33, .95], PORC, .08], [[.46, .66], PORC, .14], [[.74, .13], PORC, .1], [[1, 0], -1, 0]];
function pasmo(B, C, N, w, h, det, linia = true) {
  const S = det < 2 ? zaokr(PRZEKROJ_ZEBRA.map((q) => q[0]), PRZEKROJ_ZEBRA.map((q) => q[2]), det ? 1 : 3) : [[-1, 0], [-.42, .8], [-.2, 1], [.2, 1], [.42, .8], [1, 0]].map((p, i) => ({ p, bok: i })), tw = det < 2 ? S.map((s) => PRZEKROJ_ZEBRA[s.bok][1]) : [PORC, PORC, PORC, PORC, PORC, -1], St = styczne(C), U = St.map((t, i) => norm(il(N[i], t))), V = St.map((t, i) => { const v = norm(il(t, U[i])); return dot(v, N[i]) < 0 ? v.map((x) => -x) : v; });
  B.ksztalt(C, U, V, C.map((_, i) => S.map(({ p }) => [p[0] * w[i] / 2, p[1] * h[i]])), tw); if (linia) B.linia(C.map((c, i) => dodaj(c, V[i], h[i] * .985)), U, .05, CICHA);
}
const zatoka = (t) => { const f = t * PI / 2; return [-21 + 15.9 * Math.sin(f), B0 + 6.3 * (1 - Math.cos(f))]; };
/** Żebro od zatoki pod portem po wargę dolnej ściany. `czesc`: 0 górna połowa z pięcioma palcami, 1 dolna, 2 dolna urwana przed krawędzią (tam, gdzie ściany nie ma), 3 górna bez palców, do gzymsu otwartego toru. */
export function zebro(det, czesc) {
  const B = new Bufor(), n = wyb(det, 9, 5, 2, 2);
  if (!czesc) {
    const z = szereg(-20.5, -78, n); pasmo(B, z.map((q) => [0, B0, q]), z.map(() => [0, 1, 0]), z.map(() => 3.7), z.map(() => 1.7), det); const t = szereg(0, 1, wyb(det, 15, 8, 4, 2)), Z = t.map(zatoka), N = t.map((q) => [0, Math.cos(q * PI / 2), -Math.sin(q * PI / 2)]);
    for (const [x1, w0, w1, h0, h1] of [[0, 3.4, 1.5, 1.6, .7], [-5.6, 1.7, 1, 1.1, .55], [5.6, 1.7, 1, 1.1, .55], [-11.6, 1.5, .9, .9, .5], [11.6, 1.5, .9, .9, .5]]) { if (det > 2 && x1) continue; pasmo(B, t.map((q, i) => [Math.sign(x1) * .7 * Math.min(Math.abs(x1), 1) + x1 * q ** 1.25, Z[i][1], Z[i][0]]), N, t.map((q) => w0 + (w1 - w0) * q), t.map((q) => h0 + (h1 - h0) * q), det, !x1); }
  } else if (czesc === 3) {
    const z = [-9.3, -10.6, -14, ...szereg(-20.5, -78, n)]; pasmo(B, z.map((q) => [0, B0, q]), z.map(() => [0, 1, 0]), z.map((q) => 3.7 + 2.2 * gladko(-15, -9.3, q)), z.map((q) => 1.7 - 1.3 * gladko(-14, -9.3, q)), det);
  } else if (czesc === 2) {
    const z = [...szereg(-78, -138, n), -141, -143.2]; pasmo(B, z.map((q) => [0, B0, q]), z.map(() => [0, 1, 0]), z.map((q) => 3.7 - .8 * gladko(-138, -143.2, q)), z.map((q) => 1.7 - 1.66 * gladko(-138, -143.2, q) ** 1.6), det);
  } else {
    const z = [...szereg(-78, -140.8, n), -143.5, -146.5, -149.2, -150.8], b = z.map((q, i) => (i < n ? B0 : [4.85, 4.85, 4.05, 3][i - n])), N = z.map((q, i) => (i < n + 1 ? [0, 1, 0] : norm([[0, 1, -.25], [0, 1, -.6], [0, 1, -1]][i - n - 1]))); pasmo(B, z.map((q, i) => [0, b[i], q]), N, z.map((q) => 3.7 - .9 * gladko(-143, -150, q)), z.map((q) => 1.7 - .9 * gladko(-142, -150, q)), det);
  }
  return B;
}
const PRZEKROJ_ROGU = [[[-1, .1], PORC_G], [[-.8, .62], PORC_G], [[-.35, .96], PORC_G], [[.35, .96], PORC_G], [[.8, .62], PORC_G], [[1, .1], ZLOTO], [[1, -.05], PORC_C], [[.72, -.16], PORC_C], [[-.72, -.16], PORC_C], [[-1, -.05], ZLOTO]];
function widly(B, det, os, zs, siodlo) {
  const g = gesta(os.map(([a, b, w, h]) => [a, b, w * 3, h * 3]), false, 24), Q = rzadko(g, wyb(det, .012, .05, .2), 2).map(([a, b, w, h]) => [a, b, w / 3, h / 3]), S = det < 2 ? PRZEKROJ_ROGU : PRZEKROJ_ROGU.filter((_, i) => [0, 2, 3, 5, 7].includes(i));
  for (const zn of [-1, 1]) {
    const C = Q.map((q) => [0, q[1], zs + zn * q[0]]), St = styczne(C), k0 = Math.floor(C.length * .6), znak = il([1, 0, 0], St[k0])[2] * zn < 0 ? -1 : 1, N = St.map((t) => norm(il([1, 0, 0], t)).map((x) => x * znak)), X = C.map(() => [1, 0, 0]); B.ksztalt(C, X, N, Q.map((q) => S.map(([[u, v]]) => [u * q[2] / 2, v * q[3]])), S.map((s) => s[1]), [null, PORC]); B.linia(C.map((c, i) => dodaj(c, N[i], -.2 * Q[i][3])), X, .05, CIEPLA);
  }
  if (!siodlo) return; const t = szereg(-1, 1, wyb(det, 13, 7, 3)), sz = 2.72, C = t.map((q) => [0, 15.15 + q * q, zs + sz * q]), St = styczne(C); B.ksztalt(C, C.map(() => [1, 0, 0]), St.map((s) => { const n = norm(il(s, [1, 0, 0])); return n[1] < 0 ? n.map((x) => -x) : n; }), t.map((q) => [[-1, -.4], [-.8, .5], [.8, .5], [1, -.4], [.6, -.9], [-.6, -.9]].map(([u, v]) => [u * (.55 + .3 * q * q), v * (.42 + .1 * q * q)])), [PORC, PORC_C, PORC, ZLOTO, PORC, ZLOTO]);
}
export const rogi = (det) => { const B = new Bufor(); widly(B, det, ROGI, ODNOGA.tor, true); return B; };
export const wrota = (det) => { const B = new Bufor(); widly(B, det, ROGI, ODNOGA.tor, true); widly(B, det, LUK_NAD_KOLEJA, ODNOGA.tor, false); return B; };
/** Podpora pod torem idącym w poprzek pleców; oś z w zerze, obraz obraca ją o ćwierć obrotu. */
export const podpora = (det) => { const B = new Bufor(); widly(B, det, ROGI_PODPORY, 0, true); return B; };

/** Dno koryt, dwie arterie i linie toru serwisowego. */
export function koryto(krok, det) {
  const B = new Bufor(), p = krok / 2, Zs = [-20.5, -23.4, -43.1, -49.9, -69.6, -80.4, -100.1, -106.9, -141.2]; for (let i = 0; i < 8; i++) B.siec([[[-p, B0, Zs[i + 1]], [-p, B0, Zs[i]]], [[p, B0, Zs[i + 1]], [p, B0, Zs[i]]]], i & 1 ? GRANAT : GRAFIT, (a, b) => [a ? p : -p, Zs[b ? i : i + 1]], true);
  if (det > 2) return B; const k = wyb(det, 14, 8, 5);
  for (const zc of ARTERIE) for (const [o, r] of [[-2, .62], [0, .95], [2, .62]]) { B.rura([[-p, B0 + .3 + r, zc + o], [p, B0 + .3 + r, zc + o]], r, RURA, k, [0, 0, 1]); if (det > 1) continue; for (let i = 0; i < 6; i++) B.toczenie([-p + krok * (i + .5) / 6, B0 + .3 + r, zc + o], [1, 0, 0], det ? [[r * 1.1, -.2], [r * 1.1, .2]] : [[r, -.22], [r * 1.13, -.16], [r * 1.13, .16], [r, .22]], det ? ZLOTO : [ZLOTO, STAL, ZLOTO], k, { ref: [0, 1, 0] }); }
  if (!det) for (const zc of ARTERIE) for (let i = 0; i < 6; i++) { const x = -p + krok * (i + .5) / 6; B.pudlo([x - .2, B0, zc - 3], [x + .2, B0 + .5, zc + 3], PORC_C); }
  for (const z of [-72.2, -77.8]) B.linia([[-p, B0 + .05, z], [p, B0 + .05, z]], [[0, 0, 1], [0, 0, 1]], .06, CICHA); return B;
}
/** Zatoka między żebrami: muszla od pleców do portu i linia światła pod jego krawędzią. */
export function sklepienie(krok, det) {
  const B = new Bufor(), p = krok / 2, Z = szereg(0, 1, wyb(det, 13, 7, 4, 3)).map(zatoka); B.siec([-p, p].map((x) => Z.map(([z, b]) => [x, b, z])), GRANAT, null, true);
  if (det < 3) B.siec([-p, p].map((x) => [[x, 10.3, -5.1], [x, 10.62, -5.1], [x, 10.7, -4.9], [x, 10.4, -3.9]]), PORC, null, true); B.linia([[-p, 10.27, -5.17], [p, 10.27, -5.17]], [[0, 1, 0], [0, 1, 0]], .05, CIEPLA); return B;
}
/** Gzyms: górna krawędź pleców tam, gdzie nie ma nad nimi kadłuba portu. Zamyka wierzch lądu pod otwartym torem. */
export function gzyms(krok, det) {
  const B = new Bufor(), p = krok / 2, X = szereg(-p, p, det > 1 ? 2 : 6); B.siec(X.map((x) => [[x, 4, -20.6], [x, 4, -9.6], [x, 4.45, -9.2], [x, 4.5, -8.2], [x, 4.1, -7.5], [x, 3.3, -7.15], [x, -6, -7.15], [x, -6.5, -7.45], [x, -6.65, -8.3]]), [GRANAT, PORC, PORC, PORC, PORC, GRAFIT, PORC, PORC], null, true);
  B.linia([[-p, 4.52, -8.75], [p, 4.52, -8.75]], [[0, 0, 1], [0, 0, 1]], .05, CIEPLA); if (det < 2) for (let i = 0; i < 6; i++) { const x = -p + krok * (i + .5) / 6; B.pudlo([x - .3, -5.6, -7.2], [x + .3, 3, -6.95], STAL); } return B;
}
const PZ = PASY[0][1] - PASY[0][0], POL_Z = Math.abs(PZ) / 2;      // moduł pola leży w pasie A wyśrodkowanym na z = 0; obraz przesuwa go i rozciąga
function plyta(B, x0, x1, r, h, mat, brzegMat, det, dziura = false) {
  const n = wyb(det, 6, 3, 1), kont = (d) => zaokr([[x0 + d, -POL_Z + d], [x1 - d, -POL_Z + d], [x1 - d, POL_Z - d], [x0 + d, POL_Z - d]], r - d * .5, n).map((q) => q.p), zam = (P, y) => [...P, P[0]].map(([x, z]) => [x, y, z]), rz = [zam(kont(0), B0 - .05), zam(kont(0), B0 + h * .55), zam(kont(.12), B0 + h * .9), zam(kont(.35), B0 + h)];
  B.siec(rz, brzegMat, null, true); if (dziura) return kont(.35);
  // środek w paskach, żeby UV zostały w kilometrach ringu
  const K = kont(.35), xs = [...new Set(K.map((q) => Math.round(q[0] * 1e5) / 1e5))].sort((a, b) => a - b), brzeg = (x) => { let g = 0; for (let i = 0; i < K.length; i++) { const a = K[i], b = K[(i + 1) % K.length], lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]); if (x < lo - 1e-4 || x > hi + 1e-4) continue; const z = hi - lo < 1e-6 ? Math.max(Math.abs(a[1]), Math.abs(b[1])) : Math.abs(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); if (z > g) g = z; } return g; };
  B.siec(xs.map((x) => { const g = brzeg(x); return [[x, B0 + h, -g], [x, B0 + h, g]]; }), mat, (i, j) => [xs[i], j ? 1 : -1].map((v, k) => (k ? v * brzeg(xs[i]) : v)), true); return K;
}
/** Pole między żebrami. `przy`: 'L' albo 'P', gdy z tej strony stoi klamra. */
export function pole(krok, rodzaj, det, przy = '') {
  const B = new Bufor(), p = krok / 2, x0 = -p + (przy === 'L' ? 8 : 2.6), x1 = p - (przy === 'P' ? 8 : 2.6);
  if (rodzaj === '.') {
    plyta(B, x0, x1, 3, .42, GRANAT, GRANAT, det); if (det < 2) for (const [x, z, r] of [[x1 - 4.4, -POL_Z + 4.4, 1.15], [x0 + 3.6, POL_Z - 3.6, .55]]) { B.toczenie([x, B0 + .42, z], [0, 1, 0], [[r * 1.32, -.02], [r * 1.26, .16], [r * 1.02, .18]], PORC, wyb(det, 28, 14)); B.toczenie([x, B0 + .42, z], [0, 1, 0], [[r * 1.02, .18], [r, .08], [r * .94, .1], [0, .2]], [ZLOTO, GRAFIT, STAL], wyb(det, 28, 14)); }
  } else if (rodzaj === 'c') {
    plyta(B, x0, x1, 3, .3, GRAFIT, GRAFIT, det); const ile = wyb(det, 8, 8, 4), n = wyb(det, 17, 9, 5);
    for (const z of szereg(-POL_Z + 2.4, POL_Z - 2.4, ile)) { const t = szereg(-1, 1, n), C = t.map((q) => [q * (x1 - x0 - 4) / 2 + (x0 + x1) / 2, B0 + .28, z]), g = .11; B.ksztalt(C, C.map(() => [0, 0, 1]), C.map(() => [0, 1, 0]), t.map((q) => { const h = .25 + 1.75 * (1 - Math.abs(q) ** 2.6); return [[-g, 0], [-g * .8, h * .94], [0, h], [g * .8, h * .94], [g, 0]]; }), [CHLODNICA, ZLOTO, ZLOTO, CHLODNICA, -1]); }
  } else if (rodzaj === 'b') {
    plyta(B, x0, x1, 3, .3, GRANAT, GRANAT, det); const kol = 3, rz = wyb(det, 2, 2, 2), sx = (x1 - x0 - 3) / kol, sz = (2 * POL_Z - 3) / rz;
    for (let i = 0; i < kol; i++) for (let j = 0; j < rz; j++) {
      const cx = x0 + 1.5 + (i + .5) * sx, cz = -POL_Z + 1.5 + (j + .5) * sz, a = sx * .455, b = sz * .44, k = .2, K = zaokr([[-a, -b], [a, -b], [a, b], [-a, b]], 1.1, wyb(det, 4, 2, 0)).map((q) => q.p), zam = (f) => { const w = K.map(f); w.push(w[0]); return w; }, Y = (x) => B0 + 1.18 - x * k;
      B.siec([zam(([x, z]) => [cx + x, Y(x) - .16, cz + z]), zam(([x, z]) => [cx + x, Y(x), cz + z]), zam(([x, z]) => [cx + x * .965, Y(x * .965) + .02, cz + z * .955])], ZLOTO); const xs = [...new Set(K.map((q) => Math.round(q[0] * .965 * 1e5) / 1e5))].sort((u, v) => u - v), gora = (x) => { let g = 0; for (const q of K) if (Math.abs(q[0] * .965 - x) < 1e-4) g = Math.max(g, Math.abs(q[1]) * .955); return g; };
      B.siec(xs.map((x) => [[cx + x, Y(x) + .02, cz - gora(x)], [cx + x, Y(x) + .02, cz + gora(x)]]), BATERIA, (u, v) => [cx + xs[u], cz + (v ? 1 : -1) * gora(xs[u])], true); if (det < 1) for (const s of [-.55, .55]) B.rura([[cx, B0 + .2, cz + s * b], [cx, B0 + 1.1, cz + s * b]], .22, STAL, 6, [1, 0, 0]);
    }
  } else {
    // dok: soczewka wcięta w poszycie, porcelanowy brzeg, oświetlony basen z pirsami i rurami na ścianach
    const n = wyb(det, 40, 24, 12), a = 9.2, b = 5.6, el = (k, y) => szereg(0, 2 * PI, n + 1).map((f) => [a * k * Math.cos(f), y, (b + (k - 1) * a) * Math.sin(f)]), kr = (y) => szereg(0, 2 * PI, n + 1).map((f) => { const u = [Math.cos(f) * a, Math.sin(f) * b], k = Math.min(x1 / Math.max(Math.abs(u[0]), 1e-6), POL_Z / Math.max(Math.abs(u[1]), 1e-6)); return [u[0] * k, y, u[1] * k]; }), rz = [kr(B0 - .05), kr(B0 + .42), el(1.16, B0 + .42)];
    B.siec(rz, GRANAT, (i, j) => [rz[i][j][0], rz[i][j][2]]); B.siec([el(1.16, B0 + .42), el(1.13, B0 + 1), el(1.05, B0 + 1.25), el(.99, B0 + 1.15), el(.965, B0 + .8)], PORC); B.siec([el(.965, B0 + .8), el(.955, B0 - 1.9)], TECH);      // ściana basenu to maszynownia, nie elewacja: rury zamiast okien
    if (det < 2) for (let i = 0; i < 36; i++) { const f = 2 * PI * (i + .5) / 36, x = a * .938 * Math.cos(f), z = (b - .062 * a) * Math.sin(f); B.rura([[x, B0 - 2.1, z], [x, B0 + .5, z]], i % 3 ? .10 : .17, i % 3 ? MIEDZ : RURA, det ? 4 : 7, [1, 0, 0]); }
     B.siec([el(.955, B0 - 1.9), el(.95, B0 - 2.2)], LAMPA); const dno = el(.95, B0 - 2.2), sr = dno.map(() => [0, B0 - 2.2, 0]); B.siec([dno, sr], POKLAD, (i, j) => (i ? [0, 0] : [dno[j][0], dno[j][2]]));
    if (det < 2) for (const x of [-4.4, 0, 4.4]) { const h = b * .72; B.pudlo([x - .32, B0 - 2.2, -h], [x + .32, B0 - .9, h], PORC_C, 'd'); B.linia([[x, B0 - .88, -h * .97], [x, B0 - .88, h * .97]], [[1, 0, 0], [1, 0, 0]], .06, CICHA); } const o = el(.962, B0 + .72); B.linia(o, o.map(() => [0, 1, 0]), .07, CIEPLA);
  }
  return B;
}
