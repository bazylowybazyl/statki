// MUR I WIEŻE LEWEJ STRONY JAKO POLE ODLEGŁOŚCI (czyste: bez three, DOM i okna). Miejsca biorą się stąd co obraz: `../brzeg21.js` (elementy muru)
// i `../wieze21.js` (baszty i kule). Baszta to bryła obrotowa z zarysu, a kula zajmuje 1,25 swojego promienia, bo tyle miejsca bierze klin w każdym
// położeniu: obie liczą się wzorem, więc ruch kul niczego w polu nie zmienia. Elementy muru mają wypiek (`kanal21.bin`), czyta je `kanal21.js`.
import { brzegOrbity21 } from '../brzeg21.js';
import { KLIN_KULI, RODZAJE_WIEZ, wiezeOrbity21 } from '../wieze21.js';
import { PEWNE21 } from './drzewo21.js';

/** Element muru → ile ma pól w wypieku. Gzyms to niska burta (62 m) na krawędzi, tak jak dawny skraj bez własnego pola. Konsole trzymają wieże, które stoją daleko od ściany (porty, C03). */
export const POLA_MURU = Object.freeze({ 'pas-szeroki': 2, 'pas-waski': 2, rama: 1, slup: 1, 'spod-szeroki': 1, 'spod-waski': 1, 'spod-skos-a': 1, 'spod-skos-b': 1, 'konsola-port': 1, 'konsola-c03': 1 });
/** Długości modeli [m], na które wypieczone są pola. */
export const DL_MURU = Object.freeze({ 'pas-szeroki': 946, 'pas-waski': 946, rama: 1350, slup: 300, 'spod-szeroki': 946, 'spod-waski': 946, 'spod-skos-a': 946, 'spod-skos-b': 1892, 'konsola-port': 436, 'konsola-c03': 632 });
/** Nazwa pola elementu: odmiany modelu mają własne. */
export const poleMuru = (id, odmiana) => (POLA_MURU[id] > 1 ? `${id}~${odmiana}` : id);

/** Rzeczy na połówkach przęseł: `od[h] … od[h + 1]` w `lista`. Trafia tu wszystko, co przy tej połówce może być bliżej niż `PEWNE21`. */
class Spis {
  constructor(rzeczy, polowek, pol, zapas = PEWNE21) {
    const w = Array.from({ length: polowek }, () => null), n = polowek;
    rzeczy.forEach(([s0, s1], i) => { const a = Math.floor((s0 - zapas) / pol), b = Math.floor((s1 + zapas) / pol); for (let h = a; h <= b; h++) { const j = h - n * Math.floor(h / n); (w[j] ??= []).push(i); } });
    this.od = new Int32Array(n + 1); let ile = 0; for (let h = 0; h < n; h++) { this.od[h] = ile; ile += w[h]?.length ?? 0; } this.od[n] = ile; this.lista = Int32Array.from(w.flatMap((q) => q ?? []));
  }
}

/** Elementy muru tej orbity: { n, spis, S, BOK, C, D (cosinus i sinus obrotu), ROZ (rozciągnięcie), ZX (−1 odbity), POLE (numer w `nazwy`), nazwy } albo null, gdy muru nie ma. */
export function elementyMuru21(o) {
  const B = brzegOrbity21(o), w = [], nazwy = []; for (const m of B.miasta) for (let k = m.od; k <= m.do; k++) B.burta(k, (id, s, bok, kat, dl, odmiana, zwrot) => { if (!POLA_MURU[id]) return; const nazwa = poleMuru(id, odmiana); let nr = nazwy.indexOf(nazwa); if (nr < 0) nr = nazwy.push(nazwa) - 1; w.push({ s, bok, kat, roz: dl / DL_MURU[id], zwrot, nr, pol: dl / 2 }); });
  if (w.length === 0) return null; for (const q of wiezeOrbity21(o).wieze) { const id = 'konsola-' + q.konsola; if (!POLA_MURU[id]) continue; let nr = nazwy.indexOf(id); if (nr < 0) nr = nazwy.push(id) - 1; w.push({ s: q.s, bok: q.bok, kat: -q.kurs, roz: 1, zwrot: 1, nr, pol: DL_MURU[id] / 2 }); }
  const T = (f) => Float64Array.from(w, f);
  return { n: w.length, nazwy, S: T((e) => e.s), BOK: T((e) => e.bok), C: T((e) => Math.cos(e.kat)), D: T((e) => Math.sin(e.kat)), ROZ: T((e) => e.roz), ZX: Int8Array.from(w, (e) => e.zwrot), POLE: Uint8Array.from(w, (e) => e.nr), spis: new Spis(w.map((e) => [e.s - e.pol, e.s + e.pol]), 2 * o.liczba, o.krok / 2) };
}

/** Baszty z kulami: `zbierz(Q)` jak w `kanal21.js`. `zapas` — z ilu metrów wieża ma być widoczna wzdłuż ringu (kamera pyta dalej niż ściany). */
export class Wieze21 {
  constructor(o, rodzaj, zapas = PEWNE21) {
    const W = wiezeOrbity21(o), w = W.wieze, typy = Object.keys(RODZAJE_WIEZ); this.obwod = o.obwod; this.pol = o.krok / 2; this.polowek = 2 * o.liczba; this.n = w.length; this.rodzaj = rodzaj;
    // zarys górnej połowy: od osi po podłodze korony, w dół trzonem do płaszczyzny odbicia; odcinek: początek, wektor, 1 / długość², normalna na zewnątrz
    this.zarysy = typy.map((t) => { const R = RODZAJE_WIEZ[t], p = [[0, R.podloga], ...R.zarys], e = []; for (let i = 1; i < p.length; i++) { const [a, b] = p[i - 1], [c, d] = p[i], x = c - a, y = d - b, l = Math.sqrt(x * x + y * y); e.push(a, b, x, y, 1 / (l * l), -y / l, x / l); } return Float64Array.from(e); });
    this.ZS = Float64Array.from(typy, (t) => RODZAJE_WIEZ[t].zs); this.TYP = Uint8Array.from(w, (q) => typy.indexOf(q.rodzaj)); this.S = Float64Array.from(w, (q) => q.s); this.BOK = Float64Array.from(w, (q) => q.bok);
    /** Kula obejmująca całą wieżę w rzucie: od osi do najdalszej kuli w ruchu. */
    this.ZASIEG = Float64Array.from(w, (q) => Math.max(RODZAJE_WIEZ[q.rodzaj].rk, ...q.kule.map((nr) => { const k = W.kule[nr]; return Math.sqrt((k.s - q.s) ** 2 + (k.bok - q.bok) ** 2) + k.R * KLIN_KULI; })));
    this.OD = Int32Array.from([0, ...w.map((q) => q.kule.length)]); for (let i = 1; i < this.OD.length; i++) this.OD[i] += this.OD[i - 1];
    this.KULE = Float64Array.from(w.flatMap((q) => q.kule.flatMap((nr) => { const k = W.kule[nr]; return [k.s, k.bok, k.z, k.R * KLIN_KULI]; })));
    this.spis = new Spis(w.map((q, i) => [q.s - this.ZASIEG[i], q.s + this.ZASIEG[i]]), this.polowek, this.pol, zapas);
  }
  zbierz(Q) {
    const x = Q[0] / this.pol, a = Math.floor(x), h = a - this.polowek * Math.floor(a / this.polowek), od = this.spis.od[h], kon = this.spis.od[h + 1], L = this.spis.lista; if (od === kon) return;
    for (let q = od; q < kon; q++) {
      const i = L[q]; let ds = Q[0] - this.S[i]; ds -= this.obwod * Math.round(ds / this.obwod); const db = Q[1] - this.BOK[i], r = Math.sqrt(ds * ds + db * db); if (r - this.ZASIEG[i] >= (Q[3] > 0 ? Q[3] : 0)) continue;
      // baszta w płaszczyźnie (promień, wysokość); dolna połowa jest odbiciem górnej
      const E = this.zarysy[this.TYP[i]], zs = this.ZS[this.TYP[i]], dol = Q[2] < zs, z = dol ? 2 * zs - Q[2] : Q[2]; let naj = Infinity, nr = 0, na = 0, nb = 0, w = z < E[1];
      for (let e = 0; e < E.length; e += 7) {
        const u = r - E[e], v = z - E[e + 1]; let t = (u * E[e + 2] + v * E[e + 3]) * E[e + 4]; t = t < 0 ? 0 : t > 1 ? 1 : t; const p = u - t * E[e + 2], g = v - t * E[e + 3], d = p * p + g * g; if (d < naj) { naj = d; nr = e; na = p; nb = g; }
        if (e > 0 && (E[e + 1] > z) !== (E[e + 1] + E[e + 3] > z) && u > E[e + 2] * v / E[e + 3]) w = false;
      }
      naj = Math.sqrt(naj); const d = w ? -naj : naj;
      if (d < Q[3]) { Q[3] = d; let pr = E[nr + 5], pz = E[nr + 6]; if (naj > 1e-3) { pr = na / d; pz = nb / d; } const c = r > 1e-6 ? pr / r : 0; Q[4] = ds * c; Q[5] = db * c; Q[6] = dol ? -pz : pz; Q[7] = this.rodzaj; }
      for (let k = this.OD[i]; k < this.OD[i + 1]; k++) {
        const K = this.KULE, p = 4 * k; let u = Q[0] - K[p]; u -= this.obwod * Math.round(u / this.obwod); const v = Q[1] - K[p + 1], g = Q[2] - K[p + 2], R = K[p + 3], m = Q[3] + R; if (m <= 0) continue; const l2 = u * u + v * v + g * g; if (l2 >= m * m) continue;
        const l = Math.sqrt(l2); Q[3] = l - R; if (l > 1e-6) { Q[4] = u / l; Q[5] = v / l; Q[6] = g / l; } else { Q[4] = Q[5] = 0; Q[6] = 1; } Q[7] = this.rodzaj;
      }
    }
  }
}
