import { szerokoscTarasu } from '../wyspy21.js';
// KADŁUB RINGU JAKO POLE ODLEGŁOŚCI (czyste, wzorem, bez wypieku): zamknięty profil `profilKadluba21` ciągnięty po łuku, z tym, co wycinają z niego
// hala C (obniżony pokład), przerwa na tor szybkiego ruchu (ściany miast, tunel, szyby, otwory w dnie) i ujście Zapadliska w mieście rozrywki.
// Gdzie brzeg od strony kosmosu jest węższy, burtę liczy `burta21.js`.
// Te same liczby rysuje obraz: `korpusOrbity21`, `kadlubPrzerwy21.js`, `src/3d/miastoB/kadlubUjscia.js`.
//
// Liczby wchodzą i wychodzą tablicą (`Q`), bo wywołanie z ułamkami w argumentach zostawia śmieci na stercie.
import { BRZEG_PROFILU, POD_HALA21, profilKadluba21, wierszeKorpusu21, zPodHala21 } from '../orbita21.js';
import { brzegOrbity21 } from '../brzeg21.js';
import { Burta21, OD_BOKU } from './burta21.js';
import { DNO_KANALU_21, opisPrzerwy21 } from '../krawedziePrzerwy21.js';
import { PRZESLA_UJSCIA } from '../../miastoB/uklad.js';
import { PEWNE21 } from './drzewo21.js';

/** Dno kanału między ścianami: połowa szerokości otworu na rampę [m]. */
const POL_DNA = 1180, KOMORKA = 256, ZAPAS = 420, STOPNI = 8;

/** Zamknięty wielokąt [y, z] z odległością ze znakiem. Krawędzie, które mogą być najbliższe, czekają w kratkach 256 m. */
export class Wielokat21 {
  constructor(punkty) {
    const n = punkty.length, E = this.E = new Float64Array(n * 8); this.n = n;
    let pole = 0; for (let i = 0; i < n; i++) { const [a, b] = punkty[i], [c, d] = punkty[(i + 1) % n]; pole += a * d - c * b; }
    const p = pole > 0 ? punkty : [...punkty].reverse();
    // krawędź: początek, kierunek, 1 / długość², normalna na zewnątrz; obieg w lewo, więc na zewnątrz jest prawa strona
    for (let i = 0; i < n; i++) { const [a, b] = p[i], [c, d] = p[(i + 1) % n], x = c - a, y = d - b, l = Math.sqrt(x * x + y * y); E.set([a, b, x, y, 1 / (l * l), y / l, -x / l, 0], 8 * i); }
    // normalna wierzchołka początkowego: suma normalnych sąsiednich krawędzi
    this.W = new Float64Array(n * 2); for (let i = 0; i < n; i++) { const j = 8 * ((i + n - 1) % n), k = 8 * i, a = E[j + 5] + E[k + 5], b = E[j + 6] + E[k + 6], l = Math.sqrt(a * a + b * b) || 1; this.W[2 * i] = a / l; this.W[2 * i + 1] = b / l; }
    let y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [y, z] of p) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    this.y0 = y0 - ZAPAS; this.z0 = z0 - ZAPAS; this.ny = Math.ceil((y1 - y0 + 2 * ZAPAS) / KOMORKA); this.nz = Math.ceil((z1 - z0 + 2 * ZAPAS) / KOMORKA);
    const od = new Int32Array(this.ny * this.nz + 1), lista = [], znak = new Int8Array(this.ny * this.nz), r = KOMORKA / Math.SQRT2;
    for (let k = 0; k < this.nz; k++) for (let j = 0; j < this.ny; j++) {
      const c = j + this.ny * k, y = this.y0 + (j + .5) * KOMORKA, z = this.z0 + (k + .5) * KOMORKA; let naj = Infinity; const D = [];
      for (let i = 0; i < n; i++) { const e = 8 * i, t = Math.max(0, Math.min(1, ((y - E[e]) * E[e + 2] + (z - E[e + 1]) * E[e + 3]) * E[e + 4])), a = y - E[e] - t * E[e + 2], b = z - E[e + 1] - t * E[e + 3]; D.push(Math.sqrt(a * a + b * b)); naj = Math.min(naj, D[i]); }
      for (let i = 0; i < n; i++) if (D[i] <= naj + 2 * r && D[i] - r < PEWNE21) lista.push(i);
      od[c + 1] = lista.length; if (od[c + 1] === od[c]) znak[c] = this._wewnatrz(p, y, z) ? -1 : 1;
    }
    this.od = od; this.lista = Int16Array.from(lista); this.znak = znak;
    /** [y, z] pytania, potem [metry, normalna y, normalna z] odpowiedzi. */
    this.Q = new Float64Array(5);
  }
  _wewnatrz(p, y, z) { let s = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if ((b > z) !== (d > z) && y < (c - a) * (z - b) / (d - b) + a) s = !s; } return s; }
  /** Metry ze znakiem, obcięte do ± PEWNE21. */
  czytaj() {
    const Q = this.Q, y = Q[0], z = Q[1], j = Math.floor((y - this.y0) / KOMORKA), k = Math.floor((z - this.z0) / KOMORKA); Q[3] = Q[4] = 0;
    if (j < 0 || k < 0 || j >= this.ny || k >= this.nz) { Q[2] = PEWNE21; return; }
    const c = j + this.ny * k, od = this.od[c], koniec = this.od[c + 1]; if (od === koniec) { Q[2] = this.znak[c] * PEWNE21; return; }
    const E = this.E, L = this.lista; let naj = Infinity, nr = 0, na = 0, nb = 0, nt = 0;
    for (let q = od; q < koniec; q++) {
      const e = 8 * L[q], u = y - E[e], v = z - E[e + 1]; let t = (u * E[e + 2] + v * E[e + 3]) * E[e + 4]; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const a = u - t * E[e + 2], b = v - t * E[e + 3], d = a * a + b * b; if (d < naj) { naj = d; nr = L[q]; na = a; nb = b; nt = t; }
    }
    const e = 8 * nr, d = Math.sqrt(naj); let ny = E[e + 5], nz = E[e + 6], s = na * ny + nb * nz;
    if (nt === 0 || nt === 1) { const w = 2 * (nt === 0 ? nr : (nr + 1) % this.n); s = na * this.W[w] + nb * this.W[w + 1]; if (d > 1e-6) { const m = (s < 0 ? -1 : 1) / d; ny = na * m; nz = nb * m; } }
    Q[2] = s < 0 ? -Math.min(PEWNE21, d) : Math.min(PEWNE21, d); Q[3] = ny; Q[4] = nz;
  }
}

/** Pudełka [luk0, bok0, z0, luk1, bok1, z1] w tablicy × 6. */
const pudelka = (lista) => Float64Array.from(lista.flat());

// Załamania wysp po odłożeniu otworów, ścian i skosów po drugiej stronie kanału.
// Poza wyspami lico jest stałe. Dwa końce tabeli domykają obwód naprzeciw R01.
class Taras21 {
  constructor(o) {
    const pol = o.obwod / 2;
    const w = wierszeKorpusu21(o).map(s => s > pol ? s - o.obwod : s).sort((a, b) => a - b);
    w.unshift(-pol);
    if (w[w.length - 1] < pol) w.push(pol);
    this.S = Float64Array.from(w);
    this.B = Float64Array.from(w, s => -szerokoscTarasu(o, s));
    this.nx = 0; this.ny = 0;
  }
  przed(s) {
    const S = this.S;
    let a = 0, b = S.length - 1;
    while (b - a > 1) {
      const m = (a + b) >>> 1;
      if (s < S[m]) b = m; else a = m;
    }
    return a;
  }
  // Odległość od łamanej. Tuż przed zakrętem kolejne zbocze bywa bliżej od bieżącego.
  odstep(s, bok) {
    const S = this.S, B = this.B, j = this.przed(s);
    const bokLica = B[j] + (B[j + 1] - B[j]) * (s - S[j]) / (S[j + 1] - S[j]);
    const znak = bok > bokLica ? -1 : 1;
    let i = j, naj = PEWNE21 * PEWNE21;
    while (i > 0 && s - S[i] < PEWNE21) i--;
    for (; i + 1 < S.length && S[i] < s + PEWNE21; i++) {
      const dx = S[i + 1] - S[i], dy = B[i + 1] - B[i], x = s - S[i], y = bok - B[i];
      const l2 = dx * dx + dy * dy, t = Math.max(0, Math.min(1, (x * dx + y * dy) / l2));
      const a = x - dx * t, b = y - dy * t, d2 = a * a + b * b;
      if (d2 >= naj) continue;
      naj = d2;
      if (d2 < 1e-12) {
        const l = Math.sqrt(l2);
        this.nx = dy / l; this.ny = -dx / l;
      } else {
        const k = znak / Math.sqrt(d2);
        this.nx = k * a; this.ny = k * b;
      }
    }
    if (naj === PEWNE21 * PEWNE21) this.nx = this.ny = 0;
    return znak * Math.sqrt(naj);
  }
}

export class Kadlub21 {
  /** `orbita` z `planOrbity21`, po `ustawPrzerwe21` i `ustawMiastoB`. */
  constructor(orbita) {
    const o = this.o = orbita, profil = profilKadluba21(), D = DNO_KANALU_21; this.obwod = o.obwod;
    // profile od zwykłego do obniżonego pod halą C: między wierszami siatki pokład schodzi po prostej
    this.profile = Array.from({ length: STOPNI + 1 }, (_, i) => new Wielokat21(profil.map(([y, z]) => [y, z + (zPodHala21(y, z) - z) * i / STOPNI]))); this.wiersz = o.obwod / 3072 / 14;
    const brzeg = o.przerwa ? brzegOrbity21(o) : null; this.burta = brzeg !== null && brzeg.miasta.length > 0 ? new Burta21(brzeg, o.krok, o.obwod, Wielokat21, profil, BRZEG_PROFILU) : null;
    this.taras = o.ladRingu ? new Taras21(o) : null;
    this.przerwa = null; const puste = [], pelne = [];
    if (o.przerwa) {
      const P = opisPrzerwy21(o), a = P.krawedzie[0].s, b = o.przerwa.do * o.krok, [[t0, t1, d0, d1]] = P.krawedzie[1].otwory;
      // `od`: początek miasta B, `sciana`: tyle dalej stoi jego ściana (przed nią jest sama blacha poszycia), `dl`: do krawędzi miasta A
      this.przerwa = { od: b, sciana: P.krawedzie[1].s - b, dl: o.obwod - (b - a) };
      puste.push([P.krawedzie[1].s - 2000, t0, d0, P.wnetrze, t1, d1]);                                   // tunel szybkiego toru pod miastem B
      for (const q of P.szyby) puste.push([q.s - q.dl, q.y0, q.z0, q.s + 2000, q.y1, q.z1]);          // ślepe szyby pasów bocznych miasta A
      if (P.wnetrzeA) puste.push([P.wnetrzeA.nawa, t0, d0, a + 2000, t1, d1]);                          // tor główny pod miastem A: od nawy rampy portu do otwartego portalu Bramy
      const K = P.klapa; puste.push([K.od, -K.pol, K.dno, K.do, K.pol, D.spod - 1]);
      for (const q of P.rampy) { puste.push([q.od, -POL_DNA, q === K.otwor ? -3700 : d1 - 900, q.do, POL_DNA, -1600]);      // z zakładką w głąb szybu i w kanał: styk dwóch pustych pudełek nie jest ścianą
        for (const [s0, s1] of q.plyty) if (s1 > s0) pelne.push([s0, -D.pol, D.spod, s1, D.pol, D.wierzch]); }
    }
    this.elipsa = null;
    if (o.miastoB) {
      const U = o.miastoB.uklad, Z = U.dane.zapadlisko, H = U.dane;
      this.elipsa = { luk: U.s0 + Z.x, g: Z.g, a: Z.a, b: Z.b, przod: -974, dno: -2690 };
      const s = U.s0, tyl = H.grobla.g + 62, xa = Z.x - Z.a, xb = Z.x + Z.a, bastion = U.miejsce((PRZESLA_UJSCIA[0] - 1) * o.krok), blok = (x0, x1, g0, g1, h) => pelne.push([s + x0, -2160 - g1, -842, s + x1, -2160 - g0, h - 419]);
      // nabrzeże w miejscu dawnego pasażu: za jego przodem przy lagunie, za bastionem zachodnim i przy ujściu
      blok(U.pas[0], bastion, H.grobla.g + 2, tyl, 19); blok(bastion, H.grobla.x[1], -510, tyl, 8); blok(H.grobla.x[1], xa, -510, 4, 19);
      pelne.push([s + xa - 40, -2160 + 968, -2710, s + xb + 40, -2160 + 985, H.lustroDna + 3 - 419]);     // próg między kanałem a czarną wodą portu
    }
    this.puste = pudelka(puste); this.pelne = pudelka(pelne);
    /** [luk, bok, z, metry, nWzdłuż, nWPoprzek, nWGórę]. */
    this.Q = new Float64Array(7);
  }

  czytaj() {
    const Q = this.Q, o = this.o, luk = Q[0], bok = Q[1], z = Q[2], zaw = this.obwod;
    const F = this.burta; let d = 0, ny = 0, nz = 0, nx = 0, swoja = false;
    if (F !== null && bok > OD_BOKU) { const w = F.Q; w[0] = luk; w[1] = bok; w[2] = z; if (F.czytaj()) { swoja = true; d = w[3]; nx = w[4]; ny = w[5]; nz = w[6]; } }
    if (!swoja) {
      // hala C: ile z obniżenia pokładu przypada na to miejsce łuku
      const odHali = luk - o.hala - zaw * Math.round((luk - o.hala) / zaw), W = this.wiersz; let pod = 0;
      if (odHali > -POD_HALA21 - W && odHali < POD_HALA21 + W) {
        const T = this.taras, i = T ? T.przed(odHali + o.hala) : 0;
        const s = (T ? T.S[i] : Math.floor((odHali + o.hala) / W) * W) - o.hala;
        const dl = T ? T.S[i + 1] - T.S[i] : W;
        const a = Math.abs(s) <= POD_HALA21 ? 1 : 0, b = Math.abs(s + dl) <= POD_HALA21 ? 1 : 0;
        pod = (a + (b - a) * (odHali - s) / dl) * STOPNI;
      }
      const st = pod | 0, P = this.profile[st]; let q = P.Q; q[0] = bok; q[1] = z; P.czytaj(); d = q[2]; ny = q[3]; nz = q[4];
      if (pod > st) { const f = pod - st, H = this.profile[st + 1]; q = H.Q; q[0] = bok; q[1] = z; H.czytaj(); d += (q[2] - d) * f; ny += (q[3] - ny) * f; nz += (q[4] - nz) * f; const l = Math.sqrt(ny * ny + nz * nz); if (l > 1e-6) { ny /= l; nz /= l; } }
    }
    if (this.taras && bok < -6400 + PEWNE21 && d < PEWNE21) {
      const T = this.taras, e = T.odstep(luk - zaw * Math.round(luk / zaw), bok);
      if (e > d) { d = e; nx = T.nx; ny = T.ny; nz = 0; }
    }
    const G = this.przerwa;
    if (G !== null) {
      // miejsce od krawędzi miasta B: kadłub stoi na [sciana, dl], a na [0, sciana] sama blacha poszycia
      const x = luk - G.od - zaw * Math.floor((luk - G.od) / zaw), kuB = x > G.dl ? x - zaw : x; let e, znak;
      if (x > G.dl) { const a = x - G.dl, b = zaw - x + G.sciana; e = a < b ? a : b; znak = a < b ? 1 : -1; } else { const a = G.sciana - x, b = x - G.dl; e = a > b ? a : b; znak = a > b ? -1 : 1; }
      const d2 = d, m2 = ny, k2 = nz;
      if (e > 0) { if (d2 > 0) { d = Math.sqrt(e * e + d2 * d2); nx = znak * e / d; ny *= d2 / d; nz *= d2 / d; } else { d = e; nx = znak; ny = nz = 0; } } else if (e > d) { d = e; nx = znak; ny = nz = 0; }
      if (kuB < G.sciana + 8 && kuB > -PEWNE21) { const s = d2 < 0 ? -1 : 1, b = kuB < 0 ? -kuB : 0, w = Math.max(0, s * d2 - 8), r = b > 0 ? Math.sqrt(b * b + w * w) : s * d2 - 8; if (r < d) { d = r; if (b > 0) { nx = r > 0 ? -b / r : -1; ny = m2 * s * w / (r || 1); nz = k2 * s * w / (r || 1); } else { nx = 0; ny = m2 * s; nz = k2 * s; } } }
    }
    const V = this.puste, B = this.pelne;
    for (let i = 0; i < V.length; i += 6) {       // wnętrze pudełka jest puste: ściana patrzy do jego środka
      const s = (V[i] + V[i + 3]) / 2, u = luk - s - zaw * Math.round((luk - s) / zaw), a = Math.abs(u) - (V[i + 3] - V[i]) / 2; if (a >= -d) continue;
      const v = bok - (V[i + 1] + V[i + 4]) / 2, b = Math.abs(v) - (V[i + 4] - V[i + 1]) / 2, w = z - (V[i + 2] + V[i + 5]) / 2, c = Math.abs(w) - (V[i + 5] - V[i + 2]) / 2; if (b >= -d || c >= -d) continue;
      const A = a > 0 ? a : 0, E = b > 0 ? b : 0, C = c > 0 ? c : 0, r = A + E + C > 0 ? Math.sqrt(A * A + E * E + C * C) : Math.max(a, b, c); if (-r <= d) continue;
      d = -r; if (r > 0) { nx = -Math.sign(u) * A / r; ny = -Math.sign(v) * E / r; nz = -Math.sign(w) * C / r; } else { nx = ny = nz = 0; if (a >= b && a >= c) nx = -Math.sign(u); else if (b >= c) ny = -Math.sign(v); else nz = -Math.sign(w); }
    }
    const L = this.elipsa;
    if (L !== null) {                         // ujście Zapadliska: pół elipsy w planie, od kanału w głąb, nad dnem kanału
      const g = -2160 - bok, u = luk - L.luk - zaw * Math.round((luk - L.luk) / zaw), a = L.przod - g, c = L.dno - z;
      if (a < -d && c < -d && Math.abs(u) < L.a + PEWNE21) {
        const v = g > L.g ? g - L.g : 0, p = u / L.a, q1 = v / L.b, k = Math.sqrt(p * p + q1 * q1) + 1e-9, gx = p / (k * L.a), gg = q1 / (k * L.b), m = Math.sqrt(gx * gx + gg * gg) + 1e-12, b = (k - 1) / m;
        if (b < -d) {
          const A = a > 0 ? a : 0, E = b > 0 ? b : 0, C = c > 0 ? c : 0, r = A + E + C > 0 ? Math.sqrt(A * A + E * E + C * C) : Math.max(a, b, c);
          if (-r > d) { d = -r; const s = r > 0 ? 1 / r : 0; if (r > 0) { nx = -gx / m * E * s; ny = (gg / m * E - A) * s; nz = C * s; } else { nx = ny = nz = 0; if (b >= a && b >= c) { nx = -gx / m; ny = gg / m; } else if (a >= c) ny = -1; else nz = 1; } }
        }
      }
    }
    for (let i = 0; i < B.length; i += 6) {
      const s = (B[i] + B[i + 3]) / 2, u = luk - s - zaw * Math.round((luk - s) / zaw), a = Math.abs(u) - (B[i + 3] - B[i]) / 2; if (a >= d) continue;
      const v = bok - (B[i + 1] + B[i + 4]) / 2, b = Math.abs(v) - (B[i + 4] - B[i + 1]) / 2, w = z - (B[i + 2] + B[i + 5]) / 2, c = Math.abs(w) - (B[i + 5] - B[i + 2]) / 2; if (b >= d || c >= d) continue;
      const A = a > 0 ? a : 0, E = b > 0 ? b : 0, C = c > 0 ? c : 0, r = A + E + C > 0 ? Math.sqrt(A * A + E * E + C * C) : Math.max(a, b, c); if (r >= d) continue;
      d = r; if (r > 0) { nx = Math.sign(u) * A / r; ny = Math.sign(v) * E / r; nz = Math.sign(w) * C / r; } else { nx = ny = nz = 0; if (a >= b && a >= c) nx = Math.sign(u); else if (b >= c) ny = Math.sign(v); else nz = Math.sign(w); }
    }
    Q[3] = d; Q[4] = nx; Q[5] = ny; Q[6] = nz;
  }
}
