// ŚCIANY STOPNI KWARTAŁU NA TARASACH (czyste): 140 m konstrukcji między dwoma poziomami. Żebra, dwa pasy i gzyms niosą taras, na pasach rosną wiszące ogrody, a przy placykach pionów stoją
// wjazdy do tuneli i szklane windy: widać, którędy auto i człowiek dostają się wyżej. Bez okien: za ścianą jest konstrukcja, a nie mieszkania.
// Powierzchnie to role `materialTn.js` (city builder), więc ściana ma to samo światło i ten sam kamień co domy. Jeden model na stopień, z od podstawy ściany.
import { wzdluz } from './tarasy.js';

const OKLADZINA = 0, GRAFIT = 2, ZLOTO = 3, NAWIERZCHNIA = 7, URZADZENIA = 8, SWIATLO = 11, SZKLO = 12;
const BIEL = [.74, .73, .70], KAMIEN = [.50, .49, .47], CIEN = [.30, .30, .30], STAL = [.10, .105, .11], CIEPLE = [1, .74, .42], CZERN = [.012, .012, .014], SZYBA = [.05, .085, .095];
/** Wymiary [m]: moduł między żebrami, cofnięcie płyt, żebro, pasy, gzyms, balustrada. */
export const SCIANA = Object.freeze({ modul: 24, cofniecie: 1.6, zebroSz: 2.2, cokol: 6, gzyms: 5, balustrada: 1.15, brama: 34, towarowaCo: 430 });

/** Bufor czworokątów w układzie wierzchołka city buildera: położenie, normalna, [uv, rola, lokal, par], barwa z AO, uv modułu. */
class Bryla {
  constructor() { this.p = []; this.n = []; this.f = []; this.k = []; this.u = []; this.i = []; }
  /** Rogi przeciwnie do zegara patrząc z zewnątrz. `par` — trzy liczby roli, `ao` — [dół, góra]. */
  cz(a, b, c, d, rola, barwa, par = [0, 0, 0], ao = [1, 1]) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...n) || 1, W = Math.hypot(...e), H = Math.hypot(...g), v = this.p.length / 3;
    [[a, 0, 0, 0], [b, W, 0, 0], [c, W, H, 1], [d, 0, H, 1]].forEach(([q, x, y, t], i) => { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.f.push(x, y, rola, 0, ...par); this.k.push(...barwa.map((w) => Math.max(0, Math.min(255, Math.round(w * 127.5)))), Math.round(255 * ao[t])); this.u.push(i === 1 || i === 2 ? 65535 : 0, i > 1 ? 65535 : 0); }); this.i.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  /** Prostopadłościan w osiach `R` = { o, t, n }: t wzdłuż ściany, n na zewnątrz. Bez tylnej ściany, a `spod` dokłada dół. */
  kloc(R, t0, t1, n0, n1, z0, z1, rola, barwa, par, { spod = true, gora = true, tyl = false } = {}) {
    const P = (t, n, z) => [R.o[0] + R.t[0] * t + R.n[0] * n, R.o[1] + R.t[1] * t + R.n[1] * n, z];
    this.cz(P(t0, n1, z0), P(t1, n1, z0), P(t1, n1, z1), P(t0, n1, z1), rola, barwa, par); this.cz(P(t1, n1, z0), P(t1, n0, z0), P(t1, n0, z1), P(t1, n1, z1), rola, barwa, par); this.cz(P(t0, n0, z0), P(t0, n1, z0), P(t0, n1, z1), P(t0, n0, z1), rola, barwa, par);
    if (gora) this.cz(P(t0, n1, z1), P(t1, n1, z1), P(t1, n0, z1), P(t0, n0, z1), rola, barwa, par); if (spod) this.cz(P(t0, n0, z0), P(t1, n0, z0), P(t1, n1, z0), P(t0, n1, z0), rola, barwa, par, [.6, .6]); if (tyl) this.cz(P(t1, n0, z0), P(t0, n0, z0), P(t0, n0, z1), P(t1, n0, z1), rola, barwa, par);
  }
  /** Geometria w kształcie, który bierze `scalModele`. */
  geo() { const f32 = Float32Array.from(this.f); return { attributes: { position: { array: Float32Array.from(this.p), count: this.p.length / 3 }, normal: { array: Float32Array.from(this.n) }, _rola: { data: { array: f32 } }, color: { array: Uint8Array.from(this.k) }, uv1: { array: Uint16Array.from(this.u) } }, index: { array: Uint32Array.from(this.i), count: this.i.length }, userData: {} }; }
}
const los = (a, b) => { let h = Math.imul(a + 77, 0x85ebca77) ^ Math.imul(b + 13, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 15), 0x27d4eb2f); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** Brama tunelu: portal wysunięty przed ścianę, dwie rury z jezdnią i pasem lamp. `R` — osie w środku bramy, `sz` — szerokość, `wys` — wysokość wjazdu. */
function brama(B, R, sz, wys, gl) {
  const s = sz / 2, f = 2.4, rura = (sz - 3 * f) / 2, z1 = wys + 3.4, c = -SCIANA.cofniecie; for (const [a, b] of [[-s, -s + f], [-f / 2, f / 2], [s - f, s]]) B.kloc(R, a, b, c, gl, 0, wys, OKLADZINA, BIEL, undefined, { gora: false, spod: false });
  B.kloc(R, -s - .8, s + .8, c, gl + 1.2, wys, z1, OKLADZINA, BIEL); B.kloc(R, -s - .8, s + .8, gl + 1.2, gl + 1.32, wys + .5, wys + .8, ZLOTO, CIEPLE);
  for (const m of [-s + f + rura / 2, s - f - rura / 2]) {
    const a = m - rura / 2, b = m + rura / 2, P = (t, n, z) => [R.o[0] + R.t[0] * t + R.n[0] * n, R.o[1] + R.t[1] * t + R.n[1] * n, z]; B.cz(P(a, c + .2, 0), P(b, c + .2, 0), P(b, c + .2, wys), P(a, c + .2, wys), GRAFIT, CZERN); B.cz(P(a, gl, .1), P(b, gl, .1), P(b, c, .1), P(a, c, .1), NAWIERZCHNIA, [.16, .16, .17]);
    for (const x of [a + .5, b - .9]) B.kloc(R, x, x + .4, c + .3, gl - .6, wys - .5, wys - .25, SWIATLO, CIEPLE, [.55, 1, 1]);
  }
}
/** Winda: szklany szyb na stalowej ramie od placyku do następnego tarasu, z dachem przystanku na górze i na dole. */
function winda(B, R, h) {
  const s = 4.6, g = 7.4, c = -SCIANA.cofniecie; for (const [a, n0] of [[-s, 0], [s - .7, 0], [-s, g - .7], [s - .7, g - .7]]) B.kloc(R, a, a + .7, n0, n0 + .7, 0, h + 6, GRAFIT, STAL, undefined, { tyl: true });
  B.kloc(R, -s + .3, s - .3, c, g - .3, 0, h + 5.4, SZKLO, SZYBA, undefined, { spod: false }); for (let z = 14; z < h - 6; z += 14) B.kloc(R, -s - .1, s + .1, 0, g + .1, z, z + .5, GRAFIT, STAL); for (const z of [h * .22, h * .61]) B.kloc(R, -s + .9, s - .9, g - .28, g - .2, z, z + 3.2, SWIATLO, [1, .84, .62], [.3, 1, 1]);
  for (const t of [-s - .06, s]) B.kloc(R, t, t + .06, g - .6, g - .3, 4, h + 5, ZLOTO, CIEPLE); B.kloc(R, -8, 8, c, g + 6, 5, 5.7, OKLADZINA, BIEL); B.kloc(R, -7.6, 7.6, g + 5.4, g + 5.6, 4.75, 5, SWIATLO, CIEPLE, [.5, 1, 1]);
  B.kloc(R, -8, 8, -14, g + 1, h + 6, h + 6.8, OKLADZINA, BIEL, undefined, { tyl: true }); for (const [a, n] of [[-7.4, -13.4], [6.9, -13.4]]) B.kloc(R, a, a + .5, n, n + .5, h, h + 6, GRAFIT, STAL, undefined, { tyl: true }); B.kloc(R, -7.6, 7.6, -13.8, -13.6, h + 5.75, h + 6, SWIATLO, CIEPLE, [.5, 1, 1], { tyl: true });
}

/**
 * Ściany wszystkich stopni. `uklad` z `ukladTarasow`. → { modele: [{ nazwa, geo, z — podstawa, nr }], rosliny: [{ x, y, z, wys, gatunek, poziom }], bramy: [{ p, n, sz, nr }] }.
 */
export function scianyTarasow(uklad) {
  const modele = [], rosliny = [], bramy = [], { poziomy: P, piony: V, dol } = uklad;
  P.forEach((poz, nr) => {
    const B = new Bryla(), h0 = nr ? P[nr - 1].h : 0, H = poz.h - h0, E = poz.krawedz, C = -SCIANA.cofniecie, g0 = H - SCIANA.gzyms, pasy = H > 100 ? [46, 92] : [36], wolne = [];
    const os = (p, t) => ({ o: p, t, n: [t[1], -t[0]] }), wstaw = (q, dt) => ({ ...q, o: [q.o[0] + q.t[0] * dt, q.o[1] + q.t[1] * dt] });
    // Piony: brama tunelu i winda po dwóch stronach osi placyku.
    const naScianie = (p) => { let naj = null; E.forEach((a, i) => { const b = E[(i + 1) % E.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], u = Math.max(0, Math.min(l, (p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1])), q = [a[0] + t[0] * u, a[1] + t[1] * u], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (!naj || d < naj.d) naj = { d, R: os(q, t) }; }); return naj.R; };
    const miejsca = nr ? P[nr - 1].place.map((q) => q.sciana) : V.map((v) => v.bok); for (const p of miejsca) { const R = naScianie(p), T = wstaw(R, 15), L = wstaw(R, -17); brama(B, T, 29, 9, 9); winda(B, L, H); bramy.push({ p: T.o, n: R.n, sz: 29, nr }); wolne.push({ R: T, pol: 17 }, { R: L, pol: 9 }, { R, pol: 30, jasno: true }); for (let k = -9; k <= 9; k += 4.5) rosliny.push({ x: T.o[0] + R.t[0] * k + R.n[0] * 3, y: T.o[1] + R.t[1] * k + R.n[1] * 3, z: h0 + 12.4, wys: 3.2 + 2 * los(nr, k + 40), gatunek: 'brzoza', poziom: nr - 1 }); }
    // Dolna ściana od wąskich ulic nie ma przed sobą domów: co kilkaset metrów stoi w niej brama towarowa.
    if (!nr) { const Q = dol.ulice[0].p; for (const q of wzdluz(E, SCIANA.towarowaCo, 160)) { const R = os(q.p, q.t); if (Q.some((a) => Math.hypot(a[0] - q.p[0], a[1] - q.p[1]) < 150) || blisko(Q, q.p, 90) || wolne.some((w) => Math.hypot(w.R.o[0] - q.p[0], w.R.o[1] - q.p[1]) < 90)) continue; brama(B, R, 44, 13, 12); bramy.push({ p: q.p, n: R.n, sz: 44, nr, towarowa: true }); wolne.push({ R, pol: 26 }); } }
    let m = 0; E.forEach((a, i) => {
      const b = E[(i + 1) % E.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) return; const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], ile = Math.max(1, Math.round(l / SCIANA.modul)), d = l / ile;
      for (let q = 0; q < ile; q++, m++) {
        const R = os([a[0] + t[0] * d * q, a[1] + t[1] * d * q], t), r = los(nr * 131, m), przy = (w) => { const x = R.o[0] + t[0] * d / 2 - w.R.o[0], y = R.o[1] + t[1] * d / 2 - w.R.o[1]; return Math.abs(x * w.R.n[0] + y * w.R.n[1]) < 20 && Math.abs(x * w.R.t[0] + y * w.R.t[1]) < w.pol + d / 2; }, zajete = wolne.some(przy), jasno = wolne.some((w) => w.jasno && przy(w)), X = (tt, n, z) => [R.o[0] + t[0] * tt + R.n[0] * n, R.o[1] + t[1] * tt + R.n[1] * n, z], plyta = (z0, z1, rola, k, ao) => B.cz(X(0, C, z0), X(d, C, z0), X(d, C, z1), X(0, C, z1), rola, k, undefined, ao);
        plyta(0, SCIANA.cokol, GRAFIT, CIEN, [.55, .85]); let z = SCIANA.cokol; for (const p of [...pasy, g0]) { plyta(z, p, OKLADZINA, jasno && p === pasy[0] ? BIEL : KAMIEN, [.9, .7]); z = p + 2.2; }
        if (jasno) B.kloc(R, 0, d, .7, 1.2, pasy[0] - .5, pasy[0] + .1, SWIATLO, CIEPLE, [.45, 1, 1], { gora: false });      // jasna wnęka z lampami: pion ma być widać z lotu
        // Żebro, pasy i gzyms: jaśniejsze od płyt, więc z daleka ściana ma czytelny, spokojny rysunek.
        if (d > 9) B.kloc(R, -SCIANA.zebroSz / 2, SCIANA.zebroSz / 2, C, .2, 0, g0, OKLADZINA, BIEL, undefined, { spod: false, gora: false }); for (const p of pasy) B.kloc(R, 0, d, C, .7, p, p + 2.2, OKLADZINA, BIEL);
        B.kloc(R, 0, d, C - 1, 1.3, g0, H - .02, OKLADZINA, BIEL); B.kloc(R, 0, d, 1.3, 1.38, g0 + .4, g0 + .62, ZLOTO, CIEPLE, undefined, { spod: false, gora: false });
        // Balustrada: słupki, szyba i ciepła linia światła na poręczy. To krawędź, którą widać z okrętu jako pierwszą.
        const n = Math.max(1, Math.round(d / 6)); for (let k = 0; k < n; k++) B.kloc(R, d * k / n - .07, d * k / n + .07, .55, .70, H, H + SCIANA.balustrada, GRAFIT, STAL, undefined, { spod: false, gora: false }); B.kloc(R, 0, d, .6, .63, H + .12, H + SCIANA.balustrada - .06, SZKLO, SZYBA, undefined, { spod: false, tyl: true }); B.kloc(R, 0, d, .52, .72, H + SCIANA.balustrada - .05, H + SCIANA.balustrada + .06, ZLOTO, CIEPLE, undefined, { tyl: true });
        if (zajete || d < 14) continue;
        if (r < .30) { // wiszący ogród na pasie: płyta, murek i kilka brzóz
          const p = pasy[r < .15 ? 0 : pasy.length - 1], W = 5.4; B.kloc(R, 1.6, d - 1.6, .7, W, p + .6, p + 2.2, OKLADZINA, BIEL); B.kloc(R, 1.6, d - 1.6, W - .4, W, p + 2.2, p + 3.1, OKLADZINA, BIEL, undefined, { tyl: true, spod: false }); B.kloc(R, 1.6, d - 1.6, W, W + .06, p + .8, p + 1, ZLOTO, CIEPLE, undefined, { gora: false, spod: false }); B.cz(X(1.6, W - .4, p + 2.5), X(d - 1.6, W - .4, p + 2.5), X(d - 1.6, C, p + 2.5), X(1.6, C, p + 2.5), 15, [.10, .17, .06]);
          for (let k = 0; k < 5; k++) { const u = 3.4 + (d - 6.8) * (k + .2 + .6 * los(m, k)) / 5, v = 1 + 2.6 * los(m * 3, k), o = X(u, v, 0); rosliny.push({ x: o[0], y: o[1], z: h0 + p + 2.5, wys: 4.5 + 5 * los(m * 5, k), gatunek: k % 3 ? 'brzoza' : 'dab', poziom: nr - 1 }); }
        } else if (r < .52) for (const [z0, z1] of [[SCIANA.cokol, pasy[0]], ...(pasy[1] ? [[pasy[1] + 2.2, g0]] : [])]) for (const s of [0, 1]) { // skratowanie: dwa ukośne zastrzały w polu między pasami
            const w = .75, x0 = s ? d - 1.3 : 1.3, x1 = s ? 1.3 : d - 1.3, k = Math.hypot(x1 - x0, z1 - z0), dx = w * (z1 - z0) / k * (s ? -1 : 1); const A = [X(x0 + dx, -.5, z0), X(x1 + dx, -.5, z1), X(x1 - dx, -.5, z1), X(x0 - dx, -.5, z0)]; B.cz(...(s ? [A[0], A[1], A[2], A[3]].reverse().map((q) => q) : A), GRAFIT, [.17, .175, .18]);
          } else if (r < .60) { const z0 = (pasy[0] + 2.2) + 9; B.cz(X(5, C + .15, z0), X(d - 5, C + .15, z0), X(d - 5, C + .15, z0 + 16), X(5, C + .15, z0 + 16), URZADZENIA, [.26, .265, .27], [2, 0, 0]); B.kloc(R, 4.4, d - 4.4, C, C + .9, z0 - .8, z0, OKLADZINA, BIEL); B.kloc(R, 4.4, d - 4.4, C, C + .9, z0 + 16, z0 + 16.8, OKLADZINA, BIEL); }
      }
    });
    modele.push({ nazwa: `sciana-${nr}`, geo: B.geo(), z: h0, nr });
  });
  return { modele, rosliny, bramy };
}
function blisko(L, p, d) { for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey || 1))); if (Math.hypot(a[0] + ex * t - p[0], a[1] + ey * t - p[1]) < d) return true; } return false; }
