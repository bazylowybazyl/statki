// PRZEDZIAŁY Z POWIETRZEM (moduł czysty rdzenia: bez three, DOM i okna; reguła `zniszczenia-kadluba`, „Dekompresja”).
//
// Okręt z `przedzialy` w `plyty.json` (jacht „Stella Nova”) ma pomieszczenia z własnym powietrzem. Każda tafla, blacha i ściana
// wnętrza wie, które pomieszczenie zamyka (`przedzial` obiektu). Gdy zniknie (stłuczona szyba, oderwana płyta), powstaje otwór
// i ciśnienie w tym jednym pomieszczeniu spada wykładniczo: tempo = pole otworów · `wyplyw` / objętość. Resztę okrętu odcinają
// grodzie awaryjne, więc sąsiednie pomieszczenia trzymają powietrze, dopóki same nie dostaną dziury.
//
// Rdzeń liczy tylko ciśnienie i zgłasza otwarcia (`naOtwarcie`). Uciekające powietrze, drobiazgi i ludzie to obraz po stronie gry.
import { DT } from '../stale.js';

export const PRZEDZIALY = Object.freeze({
  wyplyw: 18,            // [j/s] skuteczna prędkość wypływu przez otwór
  najkrocej: 0.7,        // [s] najmniejsza stała czasu — kabina opróżnia się w mgnieniu oka, ale nie w jednej klatce
  blacha: 0.35,          // po oderwanej blasze otwór to tylko część jej pola (podkład, przewody, wręgi zostają)
  pusto: 0.01,           // poniżej — próżnia
  upustOd: 0.06          // przy mniejszym ciśnieniu otwarcie nie robi upustu
});

const _pam = new WeakMap();

/** Przedziały modelu (raz na plik płyt) albo null. `d` — dane modelu; współrzędne pudeł przeliczone do ramy P0. */
export function przedzialyModelu(d) {
  const pj = d.pj;
  if (!pj?.przedzialy?.length) return null;
  let D = _pam.get(pj);
  if (D) return D;
  const n = pj.przedzialy.length, ob = pj.obiekty, us = d.uklad?.s || 1, ud = [d.uklad?.dx || 0, d.uklad?.dy || 0, 0];
  const obiektow = new Int16Array(ob.length).fill(-1), pole = new Float32Array(ob.length), lista = [], szyby = [];
  for (let o = 0; o < ob.length; o++) {
    const e = ob[o];
    if (!(e.przedzial >= 0)) continue;
    const szyba = e.klasa === 'szyba';
    obiektow[o] = e.przedzial; lista.push(o);
    if (szyba) szyby.push(o);
    pole[o] = us * us * (szyba ? e.poleSiatki ?? 2 * e.pole : PRZEDZIALY.blacha * e.pole);
  }
  const V = new Float64Array(n), pudla = new Float32Array(n * 6);
  let suma = 0;
  pj.przedzialy.forEach((p, i) => {
    V[i] = p.objetosc * us * us * us; suma += V[i];
    for (let q = 0; q < 3; q++) { pudla[i * 6 + q] = us * p.min[q] + ud[q] - d.com[q]; pudla[i * 6 + 3 + q] = us * p.max[q] + ud[q] - d.com[q]; }
  });
  D = Object.freeze({ n, V, suma, pudla, obiektow, pole, lista: Int32Array.from(lista), szyby: Int32Array.from(szyby),
    nazwy: pj.przedzialy.map((p) => p.nazwa), rodzaje: pj.przedzialy.map((p) => p.rodzaj) });
  _pam.set(pj, D);
  return D;
}

/** Powietrze jednego okrętu. */
export class PowietrzeOkretu {
  constructor(D) {
    this.D = D;
    this.p = new Float64Array(D.n).fill(1);           // ciśnienie w przedziałach (1 — jak przed uszkodzeniem)
    this.otwarte = new Float64Array(D.n);             // pole otworów [j²]
    this._widziane = new Uint8Array(D.obiektow.length);
    this._wersja = 0;
    this._ucieka = 0;                                 // ile przedziałów traci teraz powietrze
    this.zmiana = false;                              // od ostatniej migawki
    this.zaObiektem = (o) => { const i = D.obiektow[o]; return i < 0 ? 0 : this.p[i]; };
  }

  /** Udział powietrza okrętu, które zostało (kokpit). */
  zostalo() {
    const { V, n, suma } = this.D;
    let s = 0;
    for (let i = 0; i < n; i++) s += V[i] * this.p[i];
    return s / suma;
  }

  /** Krok 60 Hz po trafieniach. st — `StanPlyt`; `naOtwarcie(o, przedzial, cisnienie)` dla każdego nowego otworu. */
  krok(st, naOtwarcie) {
    const D = this.D, w = st.licz.oderwane * 65536 + st.licz.rozbite;
    if (w !== this._wersja) {
      this._wersja = w;
      for (let k = 0; k < D.lista.length; k++) {
        const o = D.lista[k];
        if (st.stan[o] === 0 || this._widziane[o]) continue;
        this._widziane[o] = 1;
        const i = D.obiektow[o], p = this.p[i];
        if (this.otwarte[i] === 0 && p > 0) this._ucieka++;
        this.otwarte[i] += D.pole[o];
        naOtwarcie(o, i, p);
      }
    }
    if (!this._ucieka) return;
    const T = PRZEDZIALY;
    for (let i = 0; i < D.n; i++) {
      if (this.otwarte[i] === 0 || this.p[i] === 0) continue;
      const tau = Math.max(T.najkrocej, D.V[i] / (this.otwarte[i] * T.wyplyw));
      this.p[i] *= Math.exp(-DT / tau);
      if (this.p[i] < T.pusto) { this.p[i] = 0; this._ucieka--; }
      this.zmiana = true;
    }
  }
}
