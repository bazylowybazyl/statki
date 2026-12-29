// ŚCIANY STOPNI KWARTAŁU NA TARASACH (czyste): 140 m konstrukcji między dwoma poziomami. Rytm robią szerokie filary co ok. 90 m, a między nimi na zmianę gładki mur z żebrami, głęboka nisza
// z rurami i pomostami maszynowni albo półki z ogrodami. Z krawędzi spływa zieleń. Przy placykach pionów stoją wjazdy do tuneli z numerem poziomu i świecące od środka windy: widać, którędy
// auto i człowiek dostają się wyżej. Bez okien: za ścianą jest konstrukcja, a nie mieszkania.
// Powierzchnie to role `materialTn.js` (city builder). Podświetlenie muru od dołu, takie jak w sąsiednich kwartałach, dokłada materiał ścian (`material.js`). Jeden model na stopień, z od podstawy ściany.
import { wzdluz } from './tarasy.js';

const OKLADZINA = 0, GRAFIT = 2, ZLOTO = 3, NAWIERZCHNIA = 7, URZADZENIA = 8, SWIATLO = 11, ZIELEN = 15;
const BIEL = [.80, .78, .73], KAMIEN = [.66, .63, .58], CIEN = [.36, .35, .33], STAL = [.12, .125, .13], CIEPLE = [1, .74, .42], RURA = [[.42, .40, .37], [.52, .36, .22], [.30, .33, .36]], SZYBA = [.05, .085, .095];
/** Wymiary [m]: przęsło między filarami, moduł między żebrami, cofnięcie płyt, filar [szerokość, głębokość], głębokość niszy, cokół, gzyms, balustrada, odstęp bram towarowych. */
export const SCIANA = Object.freeze({ przeslo: 90, modul: 24, cofniecie: 1.6, zebroSz: 2.2, filar: [12, 4.2], nisza: 13, cokol: 6, gzyms: 5, balustrada: 1.15, towarowaCo: 430 });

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
    const P = punkt(R);
    this.cz(P(t0, n1, z0), P(t1, n1, z0), P(t1, n1, z1), P(t0, n1, z1), rola, barwa, par); this.cz(P(t1, n1, z0), P(t1, n0, z0), P(t1, n0, z1), P(t1, n1, z1), rola, barwa, par); this.cz(P(t0, n0, z0), P(t0, n1, z0), P(t0, n1, z1), P(t0, n0, z1), rola, barwa, par);
    if (gora) this.cz(P(t0, n1, z1), P(t1, n1, z1), P(t1, n0, z1), P(t0, n0, z1), rola, barwa, par); if (spod) this.cz(P(t0, n0, z0), P(t1, n0, z0), P(t1, n1, z0), P(t0, n1, z0), rola, barwa, par, [.6, .6]); if (tyl) this.cz(P(t1, n0, z0), P(t0, n0, z0), P(t0, n0, z1), P(t1, n0, z1), rola, barwa, par);
  }
  /** Pionowa rura: ośmiokąt o promieniu `r`. */
  rura(R, t, n, r, z0, z1, barwa) { const P = punkt(R), q = (i) => [t + r * Math.cos(i * Math.PI / 4), n + r * Math.sin(i * Math.PI / 4)]; for (let i = 0; i < 8; i++) { const a = q(i), b = q(i + 1); this.cz(P(b[0], b[1], z0), P(a[0], a[1], z0), P(a[0], a[1], z1), P(b[0], b[1], z1), URZADZENIA, barwa); } }
  /** Geometria w kształcie, który bierze `scalModele`. */
  geo() { const f32 = Float32Array.from(this.f); return { attributes: { position: { array: Float32Array.from(this.p), count: this.p.length / 3 }, normal: { array: Float32Array.from(this.n) }, _rola: { data: { array: f32 } }, color: { array: Uint8Array.from(this.k) }, uv1: { array: Uint16Array.from(this.u) } }, index: { array: Uint32Array.from(this.i), count: this.i.length }, userData: {} }; }
}
const punkt = (R) => (t, n, z) => [R.o[0] + R.t[0] * t + R.n[0] * n, R.o[1] + R.t[1] * t + R.n[1] * n, z];
const los = (a, b) => { let h = Math.imul(a + 77, 0x85ebca77) ^ Math.imul(b + 13, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 15), 0x27d4eb2f); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** Brama tunelu: portal wysunięty przed ścianę, dwie rury z jezdnią, ciepłymi bokami i pasem lamp. `R` — osie w środku bramy, `sz` — szerokość, `wys` — wysokość wjazdu. */
function brama(B, R, sz, wys, gl) {
  const s = sz / 2, f = 2.4, rura = (sz - 3 * f) / 2, z1 = wys + 3.4, c = -SCIANA.cofniecie, P = punkt(R); for (const [a, b] of [[-s, -s + f], [-f / 2, f / 2], [s - f, s]]) B.kloc(R, a, b, c, gl, 0, wys, OKLADZINA, BIEL, undefined, { gora: false, spod: false });
  B.kloc(R, -s - .8, s + .8, c, gl + 1.2, wys, z1, OKLADZINA, BIEL); B.kloc(R, -s - .8, s + .8, gl + 1.2, gl + 1.32, wys + .5, wys + .9, ZLOTO, CIEPLE);
  for (const m of [-s + f + rura / 2, s - f - rura / 2]) {
    // W głębi rura jest ciemniejsza: boki świecą schodkami, więc wjazd wygląda na głęboki, a nie na płaską dziurę.
    const a = m - rura / 2 + .05, b = m + rura / 2 - .05, K = 4; B.cz(P(a, c + .2, 0), P(b, c + .2, 0), P(b, c + .2, wys), P(a, c + .2, wys), SWIATLO, CIEPLE, [.05, 1, 1]); B.cz(P(a, gl, .1), P(b, gl, .1), P(b, c, .1), P(a, c, .1), NAWIERZCHNIA, [.24, .23, .22]);
    for (let k = 0; k < K; k++) { const n0 = c + (gl - c) * k / K, n1 = c + (gl - c) * (k + 1) / K, moc = .05 + .045 * k; B.cz(P(a, n1, .1), P(a, n0, .1), P(a, n0, wys), P(a, n1, wys), SWIATLO, CIEPLE, [moc, 1, 1]); B.cz(P(b, n0, .1), P(b, n1, .1), P(b, n1, wys), P(b, n0, wys), SWIATLO, CIEPLE, [moc, 1, 1]); }
    B.kloc(R, m - .6, m + .6, c + .3, gl - .4, wys - .5, wys - .25, SWIATLO, [1, .86, .62], [.8, 1, 1]);
  }
}
/** Odcinki cyfry na wyświetlaczu: góra, prawa góra, prawy dół, dół, lewy dół, lewa góra, środek. */
const CYFRY = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011'];
/** Numer poziomu nad wjazdem: świecąca cyfra wysoka na 22 m, czytelna z lotu. */
function numer(B, R, n, z) {
  const w = 6.6, h = 11, g = 2.1, n0 = .25, n1 = .6, O = [[-w, w, z + 2 * h - g, z + 2 * h], [w - g, w, z + h, z + 2 * h], [w - g, w, z, z + h], [-w, w, z, z + g], [-w, -w + g, z, z + h], [-w, -w + g, z + h, z + 2 * h], [-w, w, z + h - g / 2, z + h + g / 2]];
  [...CYFRY[n]].forEach((on, i) => { if (on === '1') { const [a, b, z0, z1] = O[i]; B.kloc(R, a, b, n0, n1, z0, z1, SWIATLO, [1, .88, .68], [.42, 1, 1]); } });
}
/** Winda: szyb na stalowej ramie świecący od środka, od placyku do następnego tarasu, z dachem przystanku na górze i na dole. Z alei to pionowa linia światła. */
function winda(B, R, h) {
  const s = 4.6, g = 7.4, c = -SCIANA.cofniecie, P = punkt(R), RAMA = [.60, .60, .58]; for (const [a, n0] of [[-s, 0], [s - .7, 0], [-s, g - .7], [s - .7, g - .7]]) B.kloc(R, a, a + .7, n0, n0 + .7, 0, h + 6, OKLADZINA, RAMA, undefined, { tyl: true });
  for (let z = 1; z < h + 4; z += 14) { const z1 = Math.min(z + 13, h + 5), u = [.92, .94, .90]; B.cz(P(-s + .7, g - .5, z), P(s - .7, g - .5, z), P(s - .7, g - .5, z1), P(-s + .7, g - .5, z1), SWIATLO, u, [.115, 1, 1]); B.cz(P(s - .5, g - .7, z), P(s - .5, .7, z), P(s - .5, .7, z1), P(s - .5, g - .7, z1), SWIATLO, u, [.075, 1, 1]); B.cz(P(-s + .5, .7, z), P(-s + .5, g - .7, z), P(-s + .5, g - .7, z1), P(-s + .5, .7, z1), SWIATLO, u, [.075, 1, 1]); B.kloc(R, -s - .1, s + .1, 0, g + .1, z - 1, z, OKLADZINA, RAMA); }
  for (const z of [h * .22, h * .61]) B.kloc(R, -s + .9, s - .9, g - .45, g - .1, z, z + 3.6, SWIATLO, [1, .84, .62], [.34, 1, 1]);
  B.kloc(R, -8, 8, c, g + 6, 5, 5.7, OKLADZINA, BIEL); B.kloc(R, -7.6, 7.6, g + 5.4, g + 5.6, 4.75, 5, SWIATLO, CIEPLE, [.5, 1, 1]);
  B.kloc(R, -8, 8, -14, g + 1, h + 6, h + 6.8, OKLADZINA, BIEL, undefined, { tyl: true }); for (const a of [-7.4, 6.9]) B.kloc(R, a, a + .5, -13.4, -12.9, h, h + 6, GRAFIT, STAL, undefined, { tyl: true }); B.kloc(R, -7.6, 7.6, -13.8, -13.6, h + 5.75, h + 6, SWIATLO, CIEPLE, [.5, 1, 1], { tyl: true });
}
/** Nisza z maszynownią między `a` i `b`: tył cofnięty o `SCIANA.nisza`, pionowe rury, pomosty co 15 m i lampy robocze pod nimi. */
function nisza(B, R, a, b, z0, z1, los1) {
  const P = punkt(R), c = -SCIANA.cofniecie, g = c - SCIANA.nisza; B.cz(P(a, g, z0), P(b, g, z0), P(b, g, z1), P(a, g, z1), OKLADZINA, CIEN, undefined, [.6, .8]); B.cz(P(a, c, z0), P(a, g, z0), P(a, g, z1), P(a, c, z1), OKLADZINA, KAMIEN); B.cz(P(b, g, z0), P(b, c, z0), P(b, c, z1), P(b, g, z1), OKLADZINA, KAMIEN); B.cz(P(a, c, z0), P(b, c, z0), P(b, g, z0), P(a, g, z0), NAWIERZCHNIA, CIEN);
  const n = Math.floor((b - a) / 11); for (let i = 0; i < n; i++) { const r = 1.1 + 2.1 * los1(i), t = a + (b - a) * (i + .5 + .5 * (los1(i + 20) - .5)) / n; B.rura(R, t, g + r + 1 + 4 * los1(i + 40), r, z0, z1, RURA[Math.floor(los1(i + 60) * 3)]); }
  for (let z = z0 + 14; z < z1 - 6; z += 15.5) { B.kloc(R, a, b, c - 4.4, c - .4, z, z + .7, OKLADZINA, BIEL); B.kloc(R, a, b, c - .55, c - .4, z + .7, z + 1.8, GRAFIT, STAL, undefined, { spod: false, tyl: true }); for (let t = a + 6; t < b - 4; t += 15) B.kloc(R, t, t + 3.4, c - 5.2, c - 4.9, z - .5, z - .2, SWIATLO, CIEPLE, [.75, 1, 1], { gora: false, tyl: true }); }
}

/**
 * Ściany wszystkich stopni. `uklad` z `ukladTarasow`. → { modele: [{ nazwa, geo, z — podstawa, nr }], rosliny: [{ x, y, z, wys, gatunek, poziom }], bramy: [{ p, n, sz, nr }] }.
 */
export function scianyTarasow(uklad) {
  const modele = [], rosliny = [], bramy = [], { poziomy: P, piony: V, dol } = uklad, C = -SCIANA.cofniecie;
  P.forEach((poz, nr) => {
    const B = new Bryla(), h0 = nr ? P[nr - 1].h : 0, H = poz.h - h0, E = poz.krawedz, g0 = H - SCIANA.gzyms, pasy = H > 100 ? [46, 92] : [36], wolne = [], roslina = (o, z, wys, gatunek) => rosliny.push({ x: o[0], y: o[1], z: h0 + z, wys, gatunek, poziom: nr - 1 });
    const os = (p, t) => ({ o: p, t, n: [t[1], -t[0]] }), wstaw = (q, dt) => ({ ...q, o: [q.o[0] + q.t[0] * dt, q.o[1] + q.t[1] * dt] });
    // Piony: brama tunelu i winda po dwóch stronach osi placyku.
    const naScianie = (p) => { let naj = null; E.forEach((a, i) => { const b = E[(i + 1) % E.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], u = Math.max(0, Math.min(l, (p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1])), q = [a[0] + t[0] * u, a[1] + t[1] * u], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (!naj || d < naj.d) naj = { d, R: os(q, t) }; }); return naj.R; };
    const miejsca = nr ? P[nr - 1].place.map((q) => q.sciana) : V.map((v) => v.bok); for (const p of miejsca) { const R = naScianie(p), T = wstaw(R, 15), L = wstaw(R, -17); brama(B, T, 29, 9, 9); numer(B, T, nr, 18); winda(B, L, H); bramy.push({ p: T.o, n: R.n, sz: 29, nr }); wolne.push({ R, pol: 34 }); for (let k = -9; k <= 9; k += 4.5) roslina(punkt(T)(k, 3, 0), 12.4, 3.2 + 2 * los(nr, k + 40), 'brzoza'); }
    // Dolna ściana od wąskich ulic nie ma przed sobą domów: co kilkaset metrów stoi w niej brama towarowa.
    if (!nr) { const Q = dol.ulice[0].p; for (const q of wzdluz(E, SCIANA.towarowaCo, 160)) { const R = os(q.p, q.t); if (Q.some((a) => Math.hypot(a[0] - q.p[0], a[1] - q.p[1]) < 150) || blisko(Q, q.p, 90) || wolne.some((w) => Math.hypot(w.R.o[0] - q.p[0], w.R.o[1] - q.p[1]) < 90)) continue; brama(B, R, 44, 13, 12); bramy.push({ p: q.p, n: R.n, sz: 44, nr, towarowa: true }); wolne.push({ R, pol: 27 }); } }
    const zajety = (R, a, b) => wolne.some((w) => { const o = punkt(R)((a + b) / 2, 0, 0), x = o[0] - w.R.o[0], y = o[1] - w.R.o[1]; return Math.abs(x * w.R.n[0] + y * w.R.n[1]) < 25 && Math.abs(x * w.R.t[0] + y * w.R.t[1]) < w.pol + (b - a) / 2; });
    let nrP = 0; E.forEach((a, i) => {
      const b = E[(i + 1) % E.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) return; const R = os(a, [(b[0] - a[0]) / l, (b[1] - a[1]) / l]), X = punkt(R), dlugi = l > 62, ile = dlugi ? Math.max(1, Math.round(l / SCIANA.przeslo)) : 1, d = l / ile;
      // Gzyms i balustrada idą bez przerwy: szyba i ciepła linia światła na poręczy to krawędź, którą widać z okrętu jako pierwszą.
      B.kloc(R, 0, l, C - 1, 1.3, g0, H - .02, OKLADZINA, BIEL); B.kloc(R, 0, l, 1.3, 1.4, g0 + .4, g0 + .75, ZLOTO, CIEPLE, undefined, { spod: false, gora: false }); B.kloc(R, 0, l, .6, .63, H + .12, H + SCIANA.balustrada - .06, 12, SZYBA, undefined, { spod: false, tyl: true }); B.kloc(R, 0, l, .52, .72, H + SCIANA.balustrada - .05, H + SCIANA.balustrada + .06, ZLOTO, CIEPLE, undefined, { tyl: true }); for (let t = 0; t < l; t += 6) B.kloc(R, t - .07, t + .07, .55, .70, H, H + SCIANA.balustrada, GRAFIT, STAL, undefined, { spod: false, gora: false });
      for (let q = 0; q < ile; q++, nrP++) {
        const t0 = d * q, t1 = t0 + d, [fs, fg] = SCIANA.filar, r = los(nr * 131, nrP), wolny = !zajety(R, t0, t1), typ = !dlugi || !wolny ? 'mur' : r < .36 ? 'nisza' : r < .66 ? 'ogrod' : 'mur', plyta = (x0, x1, z0, z1, k, ao) => B.cz(X(x0, C, z0), X(x1, C, z0), X(x1, C, z1), X(x0, C, z1), OKLADZINA, k, undefined, ao);
        // Filar na początku przęsła: szeroki, wystający, z ciemną bruzdą w środku.
        if (dlugi && !zajety(R, t0 - fs / 2, t0 + fs / 2)) { for (const [x0, x1] of [[t0 - fs / 2, t0 - 1.3], [t0 + 1.3, t0 + fs / 2]]) B.kloc(R, x0, x1, C, fg, 0, g0, OKLADZINA, BIEL, undefined, { spod: false, gora: false }); B.cz(X(t0 - 1.3, fg - 2.2, 0), X(t0 + 1.3, fg - 2.2, 0), X(t0 + 1.3, fg - 2.2, g0), X(t0 - 1.3, fg - 2.2, g0), GRAFIT, STAL); }
        const n0 = t0 + fs / 2 + 4, n1 = t1 - fs / 2 - 4;
        if (typ === 'nisza') { const zd = SCIANA.cokol + 4, zg = g0 - 9; plyta(t0, n0, 0, g0, KAMIEN); plyta(n1, t1, 0, g0, KAMIEN); plyta(n0, n1, 0, zd, KAMIEN, [.7, .9]); plyta(n0, n1, zg, g0, KAMIEN); nisza(B, R, n0, n1, zd, zg, (k) => los(nrP * 17 + nr, k)); B.kloc(R, n0 - 1.4, n1 + 1.4, C, .6, zg, zg + 1.6, OKLADZINA, BIEL); B.kloc(R, n0 - 1.4, n1 + 1.4, C, .6, zd - 1.6, zd, OKLADZINA, BIEL); }
        else {
          plyta(t0, t1, 0, g0, KAMIEN, [.8, 1]); for (const p of pasy) B.kloc(R, t0, t1, C, .7, p, p + 2.2, OKLADZINA, BIEL); const m = Math.max(1, Math.round(d / SCIANA.modul)); for (let k = dlugi ? 1 : 0; k < m; k++) { const x = t0 + d * k / m; if (!zajety(R, x - 1, x + 1)) B.kloc(R, x - SCIANA.zebroSz / 2, x + SCIANA.zebroSz / 2, C, .4, 0, g0, OKLADZINA, BIEL, undefined, { spod: false, gora: false }); }
          if (typ === 'ogrod') for (const [k, p] of (H > 100 ? [28, 60, 94] : [30]).entries()) { // półki z ogrodami: płyta, murek, brzozy i krzewy zwisające przez krawędź
            const W = 6.5, x0 = n0 + 9 * los(nrP, k), x1 = n1 - 9 * los(nrP, k + 9); B.kloc(R, x0, x1, C, W, p, p + 1.6, OKLADZINA, BIEL); B.kloc(R, x0, x1, W - .4, W, p + 1.6, p + 2.5, OKLADZINA, BIEL, undefined, { tyl: true, spod: false }); B.kloc(R, x0, x1, W, W + .08, p + .3, p + .6, ZLOTO, CIEPLE, undefined, { gora: false, spod: false }); B.cz(X(x0, W - .4, p + 2), X(x1, W - .4, p + 2), X(x1, C, p + 2), X(x0, C, p + 2), ZIELEN, [.10, .17, .06]);
            for (let x = x0 + 3, j = 0; x < x1 - 2; x += 4.2, j++) roslina(X(x + 2 * los(j, nrP), 1 + 3.6 * los(j + 50, nrP + k), 0), p + 2, 4.5 + 6 * los(j + 90, nrP + k), j % 3 ? 'brzoza' : 'dab'); splywa(B, R, x0, x1, W + .12, p + 2.4, 4, 12, nrP * 3 + k);
          }
        }
        // Zieleń z ogrodów na krawędzi spływa po gzymsie.
        if (wolny) for (let x = t0 + 14 * los(nrP, 31), j = 0; x < t1 - 8; j++) { const w = 7 + 17 * los(nrP + 5, j), x1 = Math.min(t1, x + w); if (los(nrP + 9, j) < .72) splywa(B, R, x, x1, 1.55, H - .1, 6, 24, nrP * 11 + j); x = x1 + 3 + 12 * los(nrP + 13, j); }
      }
    });
    modele.push({ nazwa: `sciana-${nr}`, geo: B.geo(), z: h0, nr });
  });
  return { modele, rosliny, bramy };
}
/** Kurtyna pnączy: pasma szerokości ok. 1,6 m, każde innej długości [od, do] i odcienia, przy ścianie w odległości `n`. */
function splywa(B, R, x0, x1, n, z, od, do_, ziarno) {
  const X = punkt(R), k = Math.max(2, Math.round((x1 - x0) / 1.6)), w = (x1 - x0) / k; for (let i = 0; i < k; i++) { const brzeg = Math.sin(Math.PI * (i + .5) / k), dl = (od + (do_ - od) * los(ziarno, i)) * (.35 + .65 * brzeg), j = .75 + .6 * los(ziarno + 3, i), a = x0 + w * i, d = n + .35 * los(ziarno + 7, i); B.cz(X(a - .15, d, z - dl), X(a + w + .15, d, z - dl), X(a + w + .15, d, z), X(a - .15, d, z), ZIELEN, [.105 * j, .185 * j, .065 * j], undefined, [.7, 1]); }
}
function blisko(L, p, d) { for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey || 1))); if (Math.hypot(a[0] + ex * t - p[0], a[1] + ey * t - p[1]) < d) return true; } return false; }
