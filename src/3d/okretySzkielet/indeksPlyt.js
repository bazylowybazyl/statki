import * as THREE from 'three/webgpu';
import { LUK, POZA_FLOAT } from '../../okrety-szkielet/plyty/mocowania.js';
import { zbierzZakres } from '../zakresyWysylki.js';

// Wspólna geometria wszystkich okrętów modelu. Najpierw niezmienne trójkąty
// (osprzęt, drobne płyty), potem wymienne płyty w kolejności numerów.
// Tylko pierwsze uszkodzenie i zniknięcie ostatniej kopii zmieniają indeks.
// Zwykłe drgania, kolejne trafienia i lot są obsługiwane samą pozą.
export class IndeksPlyt {
  constructor(dane, n, objMat) {
    this.dokladne = dane.zagiete;
    this.objMat = objMat;
    this.licz = new Int32Array(n);
    this.podzielone = new Uint8Array(n);
    const a = dane.triStart, b = dane.zagiete.triStart;
    for (let o = 0; o < n; o++) this.podzielone[o] = b[o + 1] - b[o] > a[o + 1] - a[o] ? 1 : 0;
  }

  // Naprawa trójkątów i faza krawędzi dopisują wierzchołki. Numery
  // oryginałów i środków krawędzi w GLB są identyczne po obu operacjach.
  ustawGeometrie(geo) {
    const obj = geo.getAttribute('obj').array, idx = geo.index.array;
    const start = this.start = new Int32Array(this.licz.length + 1);
    let staly = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const o = obj[idx[t]] % this.objMat;
      if (this.podzielone[o]) start[o + 1] += 3;
      else staly += 3;
    }
    const b = this.dokladne.triStart;
    let n = staly;
    for (let o = 0; o < this.licz.length; o++) {
      if (start[o + 1]) n += Math.max(start[o + 1], b[o + 1] - b[o]);
      start[o + 1] += start[o];
    }
    const dst = new Uint32Array(n), wsk = start.slice();
    const proste = this.proste = new Uint32Array(idx.length - staly);
    let i = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const o = obj[idx[t]] % this.objMat;
      if (this.podzielone[o]) {
        const j = wsk[o]; wsk[o] += 3;
        proste[j] = idx[t]; proste[j + 1] = idx[t + 1]; proste[j + 2] = idx[t + 2];
      } else {
        dst[i++] = idx[t]; dst[i++] = idx[t + 1]; dst[i++] = idx[t + 2];
      }
    }
    this.geo = geo;
    this.staly = staly;
    geo.setIndex(new THREE.BufferAttribute(dst, 1));
    this.zapisz(false);
  }

  zmien(aktywne, poza, lo, hi) {
    let zmiana = false;
    for (let o = lo; o < hi; o++) {
      if (!this.podzielone[o]) continue;
      const stan = poza && poza[o * POZA_FLOAT + LUK + 3] > 0 ? 1 : 0;
      if (aktywne[o] === stan) continue;
      const ile = this.licz[o] += stan - aktywne[o];
      aktywne[o] = stan;
      if (ile === stan) zmiana = true;
    }
    if (zmiana) this.zapisz(true);
  }

  zapisz(wyslij) {
    const S = this.dokladne, I = this.geo.index, dst = I.array;
    let j = this.staly;
    for (let o = 0; o < this.licz.length; o++) {
      if (this.start[o] === this.start[o + 1]) continue;
      const start = this.licz[o] ? S.triStart : this.start;
      const src = this.licz[o] ? S.tri : this.proste;
      for (let i = start[o]; i < start[o + 1]; i++) dst[j++] = src[i];
    }
    this.geo.setDrawRange(0, j);
    if (wyslij) zbierzZakres(I, this.staly, j - this.staly);
  }
}
