// ŹRÓDŁO TARCZY (czyste). Klamry są pałąkami tarczy: obok każdej stopy klamry stoi na rurze wirnika generator, ramię mocy oddaje prąd do pasa, dalej przewód
// biegnie po wewnętrznej stronie łuku do głowic, które trzymają błonę. Złota szyna na grzbiecie dolnej ściany trzyma jej brzeg, stoją na niej małe głowice.
// Projekt i rendery: `scripts/blender/ring_tn/maszyneria.py` (generator) i `emitery.py`. Układ generatora: x = 0, bok = 0 w jego osi, z jak w świecie [km]; pas klamry stoi po stronie −x.
import { Bufor, PI, dodaj, gesta, il, norm, rowno, szereg } from './konstrukcjaBufor.js';
import { OS_WIRNIKA, SPOD, WIERZCH, belka, lampka, obrecz, walec, przewod } from './konstrukcjaMaszyny.js';
import { petlaKlamry } from './konstrukcjaPetla.js';
import { T, wyb } from './konstrukcjaTworzywa.js';

const { PORC, GRAFIT, ZLOTO, RURA, MIEDZ, WIRNIK, METAL, CICHA, ISKRA, DROBNA } = T, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], C = [0, 0, 0];
/** Generator stoi w najwyższym świetle arkady obok klamry, żeby jej pas go nie zasłaniał: x od osi kolumny i bok [km]; promień stojanów i wirników. */
export const GENERATOR = Object.freeze({ filar: 3, b: -2.62, R: 2.9, r: 2.58, obrot: .16, z: Object.freeze([[-150.02, 1], [-150.72, 0], [-151.4, 1], [-152.1, 0], [-152.78, 1]]) });
const K = (a) => [Math.cos(a), Math.sin(a), 0], na = (d, r, z) => [d[0] * r, d[1] * r, z];
const krag = (B, r, z, pol, mat, n) => { const A = szereg(0, 2 * PI, n + 1); B.linia(A.map((a) => na(K(a), r, z)), A.map(K), pol, mat); };

/** Tarcze, które się obracają (wokół osi z w zerze). */
export function generatorWirnik(det) {
  const B = new Bufor(), m = wyb(det, 48, 24), n = wyb(det, 24, 12); for (const [z0, stoi] of GENERATOR.z) {
    if (stoi) continue; const z1 = z0 - .4, R = GENERATOR.r, r = 1.12; B.toczenie(C, Z, [[r, z1], [R - .06, z1], [R, z1 + .06], [R, z0 - .06], [R - .06, z0], [r, z0], [r, z1]], [GRAFIT, ZLOTO, WIRNIK, ZLOTO, GRAFIT, GRAFIT], m);
    for (let k = 0; k < n; k++) { const d = K(2 * PI * (k + .5) / n); belka(B, na(d, R - .22, (z0 + z1) / 2), na(d, R + .05, (z0 + z1) / 2), .22, .3, k % 5 ? METAL : ZLOTO, Z, .22, .3, true); }
  } return B;
}
export function generator(det) {
  const B = new Bufor(), m = wyb(det, 56, 28), { R } = GENERATOR, db = OS_WIRNIKA[0] - GENERATOR.b;
  for (const q of [-1.15, 1.15]) B.dolacz(obrecz(det, { R: 1.5, w: .78, jarzma: 12 }), ([x, y, z]) => [x + q, y - GENERATOR.b, z]);      // odbiór mocy z wirnika
  B.toczenie(C, Z, [[0, -153.92], [.72, -153.86], [1.1, -153.62], [1.16, -153.36], [.86, -153.3], [.86, -152], [.86, -151], [.86, -150], [1.05, -150], [1.35, -149.85], [1.35, -149.45], [.95, -149.3]], [METAL, PORC, PORC, ZLOTO, MIEDZ, MIEDZ, MIEDZ, GRAFIT, METAL, ZLOTO, GRAFIT], wyb(det, 28, 14));
  for (const [z0, stoi] of GENERATOR.z) {
    if (!stoi) continue; const z1 = z0 - .46, r = 1.12, il_ = 24; B.toczenie(C, Z, [[r, z1], [R - .1, z1], [R, z1 + .08], [R, z0 - .08], [R - .1, z0], [r, z0], [r, z1]], [METAL, ZLOTO, PORC, ZLOTO, METAL, GRAFIT], m); krag(B, R - .32, z1 - .015, .022, CICHA, wyb(det, 48, 24)); krag(B, 1.36, z1 - .015, .016, ISKRA, wyb(det, 36, 18));
    if (z0 < -152 || !det) for (let k = 0; k < il_; k++) { const d = K(2 * PI * k / il_), s = il(Z, d), p = na(d, 2.1, z1); belka(B, dodaj(p, d, -.46), dodaj(p, d, .3), .3, .2, k % 4 ? MIEDZ : METAL, s, .3, .2, !!det); if (det) continue; belka(B, dodaj(p, d, -.52), dodaj(p, d, -.4), .38, .28, ZLOTO, s, .38, .28, true); belka(B, dodaj(p, d, .28), dodaj(p, d, .38), .38, .28, METAL, s, .38, .28, true); }
    for (let k = 0; k < 40; k++) { const d = K(2 * PI * (k + .5) / 40); lampka(B, na(d, R + .03, z0 - .3), .011, .011, il(Z, d), Z); } if (!det) B.toczenie(C, Z, [[R + .02, z0 - .215], [R + .16, z0 - .215], [R + .16, z0 - .2], [R + .02, z0 - .2]], GRAFIT, 48);
  }
  for (const a of [.62, PI - .62, PI + .62, -.62]) {      // wsporniki stojanów do ścian komory, na nich wysięgniki z reflektorami
    const d = K(a), gora = d[1] > 0; belka(B, na(d, 3.04, -149.6), na(d, 3.04, -153.3), .34, .3, PORC, d, .34, .3, !!det); belka(B, na(d, 3.04, -149.7), [d[0] * 4.1, (gora ? WIERZCH - .1 : SPOD + .1) - GENERATOR.b, -148.6], .42, .36, METAL, Z, .42, .36, true); for (const z of [-150.25, -151.63, -153.01]) belka(B, na(d, 2.76, z), na(d, 3.18, z), .44, .3, ZLOTO, Z, .44, .3, true);
    belka(B, na(d, 3.04, -153.2), na(d, 3.04, -154.7), .16, .16, GRAFIT, d, .16, .16, true); belka(B, na(d, 3.04, -154.66), na(d, 2.55, -154.86), .5, .08, ZLOTO, il(Z, d), .5, .08, true); const s = il(Z, d); B.linia([dodaj(na(d, 2.7, -154.70), s, -.24), dodaj(na(d, 2.7, -154.70), s, .24)], [d, d], .19, T.ROBOCZA);
  }
  // Ramię mocy: od słupa prądowego łukiem do kołnierza na boku pasa klamry.
  const xk = 9.62 - GENERATOR.filar * 29.3259 / 7, kon = [xk, -.25, -155.15], G = rowno(gesta([[0, 0, -153.55], [-.15, 0, -154.35], [-1.15, -.1, -155], kon], false, 12), wyb(det, 18, 9)); B.rura(G, .6, PORC, wyb(det, 20, 10)); for (const t of [.18, .42, .66, .9]) { const i = Math.floor(t * (G.length - 1)); walec(B, G[i], dodaj(G[i], norm(dodaj(G[i + 1], G[i - 1], -1)), .16), .7, ZLOTO, wyb(det, 20, 10)); }
  B.toczenie(kon, [-1, 0, 0], [[.6, -.34], [.98, -.26], [1.06, -.12], [1.06, .1], [.6, .1]], [ZLOTO, METAL, ZLOTO, METAL], wyb(det, 24, 12)); for (const b of [-.86, .86]) przewod(B, [[0, b * .9, -153.35], [-.25, b, -154.3], [-1.2, b, -154.95], [xk + .1, b - .25, -155.15]], .17, MIEDZ, wyb(det, 8, 5), wyb(det, 14, 7));
  for (const zx of [-1, 1]) {      // szyny z obręczy na stojany, kondensatory, chłodzenie
    for (const b of [1.32, .77, .22, -.33]) { przewod(B, [[zx * 1.55, db + (b - .5) * .6, -149.65], [zx * 2.6, b, -149.85], [zx * 3.2, b, -150.6], [zx * 3.2, b, -152.2], [zx * 2.86, b, -152.98]], .13, MIEDZ, wyb(det, 8, 5), wyb(det, 16, 8)); if (!det) for (const z of [-150.7, -151.3, -151.9]) walec(B, [zx * 3.2, b, z - .05], [zx * 3.2, b, z + .05], .19, PORC, 8); }
    for (let k = 0; k < 4; k++) for (const s of [1, -1]) { const p = [zx * (3.85 + k * .56), s > 0 ? 3.57 : -2.33, -150.15]; B.toczenie(p, [0, -s, 0], det ? [[.23, -.55], [.23, .66], [.1, .8], [.06, .95]] : [[.23, -.55], [.23, .1], [.23, .62], [.17, .7], [.09, .72], [.13, .78], [.08, .82], [.12, .87], [.06, .92], [0, .95]], det ? [METAL, PORC, ZLOTO] : [METAL, METAL, ZLOTO, GRAFIT, PORC, PORC, PORC, PORC, ZLOTO], wyb(det, 12, 7)); if (!det) przewod(B, [dodaj(p, Y, -s * .93), dodaj(dodaj(p, Y, -s * 1.12), X, -zx * .28), dodaj(dodaj(p, Y, -s * .93), X, -zx * .56)], .035, MIEDZ, 4, 5); }
    for (const b of [3.92, -2.53]) B.rura(szereg(3.1, 6, 4).map((x) => [zx * x, b, -149.4]), .22, RURA, wyb(det, 10, 6));
  }
  return B;
}
/** Generator z daleka: ten sam stos tarcz i ramię. `dx`, `db` — przesunięcie do układu arkady. */
export function generatorDal(B, dx, det) {
  const o = [dx, GENERATOR.b, 0], m = wyb(det, 0, 0, 18, 10); for (const [z0, stoi] of GENERATOR.z) { const R = stoi ? GENERATOR.R : GENERATOR.r; B.toczenie(o, Z, [[1, z0 - .46], [R, z0 - .46], [R, z0], [1, z0]], [stoi ? MIEDZ : METAL, stoi ? PORC : WIRNIK, GRAFIT], m); }
  const xk = dx + 9.62 - GENERATOR.filar * 29.3259 / 7; B.rura([[dx, GENERATOR.b, -153.3], [dx - .6, GENERATOR.b - .1, -154.8], [xk, GENERATOR.b - .25, -155.15]], .62, PORC, wyb(det, 0, 0, 7, 5)); if (det < 3) { const A = szereg(0, 2 * PI, 13); B.linia(A.map((a) => dodaj(o, na(K(a), 2.58, -153.26))), A.map(K), .02, ISKRA); }
}

/** Głowica na łuku klamry: płaski talerz zwrócony w stronę tarczy, cewka do połowy schowana w pasie. Zero w licu pasa, oś z ku tarczy, x wzdłuż pasa; skala 1 = 1 km. */
export function glowica(det) {
  const B = new Bufor(), m = wyb(det, 32, 18, 10, 6); if (det > 1) { B.toczenie(C, Z, [[.5, 0], [.5, .3], [1.05, .42], [1.05, .52], [0, .54]], [MIEDZ, METAL, ZLOTO, GRAFIT], m); return B; }
  if (det) B.toczenie(C, Z, [[.62, -.05], [.6, .26], [.4, .36], [.4, .42], [1.06, .48], [1.06, .56], [.5, .57], [0, .54]], [MIEDZ, METAL, GRAFIT, METAL, ZLOTO, METAL, GRAFIT], 12); else {
  B.toczenie(C, Z, [[.62, -.05], [.62, .04], [.56, .06], [.6, .1], [.56, .14], [.6, .18], [.56, .22], [.6, .26], [.5, .3], [.4, .34], [.4, .42], [.98, .46], [1.06, .5], [1.06, .56], [1, .58], [.8, .58], [.78, .55], [.5, .55], [.48, .58], [.2, .58], [.16, .54], [0, .54]], [ZLOTO, METAL, MIEDZ, MIEDZ, MIEDZ, MIEDZ, MIEDZ, MIEDZ, METAL, GRAFIT, METAL, METAL, METAL, ZLOTO, METAL, METAL, GRAFIT, GRAFIT, METAL, METAL, METAL], m);
  }
  B.toczenie(C, Z, [[.05, .5], [.05, .98], [.15, 1.0], [.13, 1.06], [0, 1.08]], [METAL, METAL, ZLOTO, METAL], wyb(det, 10, 6)); B.linia([[-.09, 0, .985], [.09, 0, .985]], [Y, Y], .045, DROBNA);
  krag(B, .64, .585, .018, ISKRA, wyb(det, 28, 12)); for (let k = 0; k < 3; k++) { const d = K(PI / 2 + k * 2 * PI / 3); belka(B, na(d, .78, -.05), na(d, .97, .46), .14, .1, PORC, il(Z, d), .09, .07, true); } for (const s of [-1, 1]) lampka(B, [s * .72, 0, .08], .012, .012); return B;
}
/** Głowice jednego pasa klamry nad lądem: [{ p, os, ku, skala }] km, co ok. `odstep` km po łuku (pas po stronie x > 0). */
export function miejscaGlowic(odstep = 7) {
  const G = petlaKlamry(), d = [0]; for (let i = 1; i < G.length; i++) d.push(d[i - 1] + Math.hypot(...dodaj(G[i].p, G[i - 1].p, -1))); const nad = G.map((q, i) => i).filter((i) => G[i].p[1] < -9), a = d[nad[0]], b = d[nad[nad.length - 1]], n = Math.round((b - a) / odstep), w = [];
  for (let k = 0, i = nad[0]; k < n; k++) { const cel = a + (k + .5) * (b - a) / n; while (d[i] < cel) i++; const q = G[i]; w.push({ p: dodaj(q.p, q.n, .3 * q.h), os: q.n.map((v) => -v), ku: q.t, skala: .34 + .30 * q.w }); } return w;
}
/** Małe głowice przy złotej szynie na grzbiecie ściany; `c` — bok grzbietu w x. */
export function glowiczka(B, x, c, det) {
  const o = [x, c + .5, -148.98], d = norm([0, -.8, .6]); B.toczenie(o, d, det ? [[.2, -.05], [.2, .2], [.3, .3], [0, .36]] : [[.24, -.05], [.24, .07], [.15, .1], [.17, .16], [.13, .22], [.3, .29], [.31, .34], [.27, .35], [0, .34]], det ? [METAL, ZLOTO, GRAFIT] : [ZLOTO, METAL, MIEDZ, MIEDZ, METAL, ZLOTO, METAL, GRAFIT], wyb(det, 10, 6)); const p = dodaj(o, d, .37); B.linia([dodaj(p, X, -.06), dodaj(p, X, .06)], [Z, Z], .03, ISKRA);
}
