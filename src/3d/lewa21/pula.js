// PULA LEWEJ STRONY (czysta, bez three): wszystkie modele pokładu i małych statków w trzech wspólnych buforach, a w kadrze lista kawałków.
//
// Model to zakres trójkątów. Egzemplarz rysunku to KAWALEK trójkątów modelu, więc jeden rozkaz rysuje naraz keję, hale, parkingi i statki w różnych
// poziomach: na kartę idzie para (pierwszy trójkąt i ile ich jest, numer miejsca). Zamiast ok. 60 rysunków jest ich kilka, a lista po zmianie
// kadru to kilkanaście tysięcy liczb.
//
//   const B = zbudujBiblioteke([{ klucz: 'hala:0', g }]);  → { a, b, idx, zakres: Map(klucz → [pierwszy trójkąt, ile]) }
//   const L = new ListaKawalkow(20000, B); L.model('hala:0', nrMiejsca);
import { spakujNormalna } from '../tor21/geometria21.js';

/** Trójkątów w jednym egzemplarzu rysunku. */
export const KAWALEK = 64;
/** Liczb na miejsce (4 × vec4): [x, y, z, kąt] względem początku siatki, [próg blisko, daleko, skala wzdłuż (ujemna — lustro), rodzaj], [droga, bok, wysokość, kurs] w osiach ringu, [lakier, moc świateł, numer, —]. */
export const POLA_MIEJSCA = 16;
export const RODZAJ = Object.freeze({ budowla: 0, statek: 1 });

/** `lista`: [{ klucz, g }], g = { pos: Float32 × 3, nor: Int16 × 4 (znorm., w — łuna lamp / 4 albo pół szerokości linii / 8 m), kol: Uint16 × 4 (RGB liniowe + kod), idx }. */
export function zbudujBiblioteke(lista) {
  let nv = 0, ni = 0; const juz = new Map();
  for (const { g } of lista) if (!juz.has(g)) { juz.set(g, 0); nv += g.pos.length / 3; ni += g.idx.length; }
  const a = new Float32Array(4 * Math.max(1, nv)), b = new Uint32Array(2 * Math.max(1, nv)), idx = new Uint32Array(Math.max(3, ni)), zakres = new Map(); let v = 0, k = 0; juz.clear();
  for (const { klucz, g } of lista) {
    const gotowy = juz.get(g); if (gotowy) { zakres.set(klucz, gotowy); continue; }
    const n = g.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const o = v + i; a[4 * o] = g.pos[3 * i]; a[4 * o + 1] = g.pos[3 * i + 1]; a[4 * o + 2] = g.pos[3 * i + 2]; a[4 * o + 3] = spakujNormalna(g.nor[4 * i], g.nor[4 * i + 1], g.nor[4 * i + 2]);
      b[2 * o] = (g.kol[4 * i] | g.kol[4 * i + 1] << 16) >>> 0; b[2 * o + 1] = (g.kol[4 * i + 2] | Math.round(g.kol[4 * i + 3] / 257) << 16 | Math.round(Math.max(0, g.nor[4 * i + 3]) / 32767 * 255) << 24) >>> 0;
    }
    for (let i = 0; i < g.idx.length; i++) idx[k + i] = v + g.idx[i];
    const z = [k / 3, g.idx.length / 3]; juz.set(g, z); zakres.set(klucz, z); v += n; k += g.idx.length;
  }
  return { a, b, idx, zakres, wierzcholkow: nv, trojkatow: ni / 3, bajty: a.byteLength + b.byteLength + idx.byteLength };
}

/** Lista kawałków jednego rysunku: `d` — pary Uint32 na kartę. */
export class ListaKawalkow {
  constructor(max) { this.d = new Uint32Array(2 * max); this.max = max; this.ile = 0; this.brak = 0; this.trojkaty = 0; }
  wyzeruj() { this.ile = this.brak = this.trojkaty = 0; }
  /** Cały model `z` = [pierwszy trójkąt, ile] na miejscu `nr`. */
  model(z, nr) {
    const n = z[1], czesci = Math.ceil(n / KAWALEK); if (this.ile + czesci > this.max) { this.brak += czesci; return; }
    const d = this.d; let o = 2 * this.ile;
    for (let c = 0; c < czesci; c++) { d[o++] = ((Math.min(KAWALEK, n - c * KAWALEK) - 1) << 24 | (z[0] + c * KAWALEK)) >>> 0; d[o++] = nr; }
    this.ile += czesci; this.trojkaty += n;
  }
}

/** Miejsca egzemplarzy: wspólny bufor kilku list, każda ma swój wycinek [od, od + max). */
export class Miejsca {
  constructor(dane, od, max) { this.d = dane; this.od = od; this.max = max; this.ile = 0; this.brak = 0; }
  wyzeruj() { this.ile = this.brak = 0; }
  /** → numer miejsca w buforze albo −1. */
  dodaj(x, y, z, kat, blisko, daleko, skala, rodzaj, s, bok, wys, kurs, lakier, moc, nr) {
    if (this.ile >= this.max) { this.brak++; return -1; } const n = this.od + this.ile++, d = this.d; let i = n * POLA_MIEJSCA;
    d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = kat; d[i++] = blisko; d[i++] = daleko; d[i++] = skala; d[i++] = rodzaj; d[i++] = s; d[i++] = bok; d[i++] = wys; d[i++] = kurs; d[i++] = lakier; d[i++] = moc; d[i] = nr;
    return n;
  }
}
