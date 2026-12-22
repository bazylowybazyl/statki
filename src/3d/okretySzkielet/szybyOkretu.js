// Szyby okrętu na szkielecie: przezroczyste trójkąty modelu w osobnym rysunku na TYCH SAMYCH pulach co płyty
// (`partia.js` — pozy, lot, parametry materiałów). Szyba jest zwykłym obiektem płyt: gnie się z kadłubem, odpada
// i leci z niego jak każda blacha, a jej ruch liczy ten sam `_pozycja`. Tu jest tylko drugi indeks i drugi materiał.
//
// Szyba, która pękła, rozpada się na kawałki — `odlamkiSzyb.js`.
// Model bez szyb (`szklaModelu` → null) nie dostaje nic: ani siatki, ani materiału, ani zmiany indeksu płyt.
// Przepis szkła i rozpoznanie szyby w GLB: `src/3d/szklo/` (reguła `szklo`).
import * as THREE from 'three/webgpu';
import { rodzajSzkla } from '../szklo/rodzaje.js';
import { klonZHakami } from './swiatloKadluba.js';
import { IndeksPlyt } from './indeksPlyt.js';
import { indeksyZlomu, ZlomOkretu } from './zlom.js';
import { KawalkiOkretu } from './odlamkiSzyb.js';

/** Parametry szkła na materiał GLB modelu (null — nie szyba) albo null, gdy model nie ma żadnej szyby. */
export function szklaModelu(partie) {
  const s = partie.map(P => rodzajSzkla(P.material));
  return s.some(Boolean) ? s : null;
}

/**
 * Trójkąty szyb we własnych, zwartych tablicach. `mapa` — numer wierzchołka modelu (kolejność partii GLB, jak w danych
 * trafień) → numer w tablicach szyb, −1 dla reszty; z niej dzielimy dane zagięć (`danePodzialu`).
 */
export function wydzielSzyby(partie, szkla, ukryte, objMat) {
  let nW = 0, nS = 0, nI = 0;
  partie.forEach((P, m) => {
    nW += P.pos.length / 3;
    if (szkla[m]) { nS += P.pos.length / 3; nI += (P.idxP0 || P.idx).length; }
  });
  const mapa = new Int32Array(nW).fill(-1);
  const G = { pos: new Float32Array(nS * 3), nor: new Float32Array(nS * 3), col: new Uint8Array(nS * 4),
    skA: new Uint8Array(nS * 4), skB: new Uint8Array(nS * 4), obj: new Float32Array(nS) };
  const idx = new Uint32Array(nI);
  let w0 = 0, s0 = 0, i0 = 0;
  partie.forEach((P, m) => {
    const n = P.pos.length / 3;
    if (szkla[m]) {
      G.pos.set(P.pos, s0 * 3); G.nor.set(P.nor, s0 * 3); G.col.set(P.col, s0 * 4); G.skA.set(P.skinA, s0 * 4); G.skB.set(P.skinB, s0 * 4);
      for (let k = 0; k < n; k++) { G.obj[s0 + k] = P.obj[k] + m * objMat; mapa[w0 + k] = s0 + k; }
      const I = P.idxP0 || P.idx;
      for (let t = 0; t < I.length; t += 3) {
        if (ukryte && ukryte.has(P.obj[I[t]])) continue;
        for (let q = 0; q < 3; q++) idx[i0++] = I[t + q] + s0;
      }
      s0 += n;
    }
    w0 += n;
  });
  G.idx = idx.slice(0, i0);
  return { G, mapa };
}

/** Dane zagięć modelu (`d.glb.trafienia`) tylko dla szyb albo tylko dla reszty — wejście `IndeksPlyt`. */
export function danePodzialu(T, mapa, szyby) {
  const czesc = (tri, triStart) => {
    const start = new Int32Array(triStart.length), out = new Uint32Array(tri.length);
    let n = 0;
    for (let o = 0; o + 1 < triStart.length; o++) {
      for (let i = triStart[o]; i < triStart[o + 1]; i += 3) {
        if ((mapa[tri[i]] >= 0) !== szyby) continue;
        for (let q = 0; q < 3; q++) out[n++] = szyby ? mapa[tri[i + q]] : tri[i + q];
      }
      start[o + 1] = n;
    }
    return { tri: out.slice(0, n), triStart: start };
  };
  const proste = czesc(T.tri, T.triStart);
  return { tri: proste.tri, triStart: proste.triStart, zagiete: czesc(T.zagiete.tri, T.zagiete.triStart) };
}

/** Indeks modelu LOD rozdzielony po numerze materiału wierzchołka → { reszta, szyby }. */
export function rozdzielIndeks(idx, obj, szkla, objMat) {
  const a = [], b = [];
  for (let t = 0; t < idx.length; t += 3) {
    const cel = szkla[Math.floor(obj[idx[t]] / objMat)] ? b : a;
    cel.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  return { reszta: Uint32Array.from(a), szyby: Uint32Array.from(b) };
}

/** Zasób szyb modelu (raz na model): geometria, indeks złomu i podział zagięć. */
export function zasobSzyb(geo, dane, nOb, objMat) {
  const obiekty = new Uint8Array(nOb), obj = geo.attributes.obj.array, idx = geo.index.array;
  for (let i = 0; i < idx.length; i += 3) obiekty[obj[idx[i]] % objMat] = 1;
  const S = { geo, lod: {}, obiekty, trojkaty: idx.length / 3, zlom: indeksyZlomu(geo, nOb, objMat), podzial: null,
    kawalki: null, okrety: new Set() };        // podział na odłamki przychodzi z workera; `okrety` — kto na niego czeka
  if (dane) { S.podzial = new IndeksPlyt(dane, nOb, objMat); S.podzial.ustawGeometrie(geo); }
  return S;
}

/** Szyby jednego okrętu: rysunek na kadłubie i rysunek tych, które odpadły. */
export class SzybyOkretu {
  constructor(P, S, zasoby) {
    this.S = S; this.P = P; this.nOb = P.nOb; this.zasoby = zasoby;
    this.zagiete = new Uint8Array(P.nOb);
    this.material = klonZHakami(zasoby.materialSzyb);
    this.material.uniforms = P.u;
    const s = this.siatka = new THREE.Mesh(S.geo, this.material);
    s.name = 'szyby';
    s.userData.bezOdlamkow = true;                    // odpadłe rysuje indeks złomu, jak przy płytach
    s.boundingSphere = P.siatki[0].boundingSphere;    // ta sama kula co kadłub (jeden obiekt)
    // Ten sam wybór złomu co dla płyt, z indeksem i zagięciami szyb zamiast płyt.
    this.zlom = new ZlomOkretu(Object.create(P, { G: { value: S }, zagiete: { value: this.zagiete } }), this.material);
    this.zlom.siatka.name = 'szyby w locie';
    this.siatki = [s, this.zlom.siatka];
    for (const m of this.siatki) m.castShadow = m.receiveShadow = false;
    this._wolne = [];
    this._lot = new Int32Array(P.nOb);
    P.grupa.add(s, this.zlom.siatka);
    this.kawalki = null;
    this.poziom = 0;
    S.okrety.add(this);
    if (S.kawalki) this.podepnijKawalki();
  }

  /** Podział modelu gotowy: pajęczyna w szkle tego okrętu i rysunek kawałków. */
  podepnijKawalki() {
    const K = this.S.kawalki, u = this.P.u;
    if (this.kawalki) return;
    u.bazaSzkla.value = K.baza; u.naglowki.value = K.naglowkiOd; u.bazaKaw.value = K.kawalkiOd;
    const m = klonZHakami(this.zasoby.materialKawalkow);
    m.uniforms = u;
    this.kawalki = new KawalkiOkretu(this.P, K, m);
    this.kawalki.widac = this.poziom < 1;
    this.P.grupa.add(this.kawalki.siatka);
    this._kawalki(null, 0, true);
  }

  _kawalki(lista, n, wszystko) {
    if (!this.kawalki) return;
    if (wszystko) { this.kawalki.wyczysc(); for (let o = 0; o < this.nOb; o++) if (this.S.obiekty[o]) this.kawalki.zmien(o); return; }
    for (let i = 0; i < n; i++) this.kawalki.zmien(lista[i]);
  }

  /** LOD 0 i 0,5 — te same szyby; 1 — z siatki LOD; 2 — bez szyb (kadłub ma kilkadziesiąt pikseli). */
  ustawLod(l) {
    const g = l >= 1 ? this.S.lod[l] : this.S.geo;
    this.siatka.visible = !!g;
    if (g) this.siatka.geometry = g;
    this.poziom = l;
    if (this.kawalki) this.kawalki.widac = l < 1;
  }

  wyslij(poza, lo, hi) { this.S.podzial?.zmien(this.zagiete, poza, lo, hi); }

  zmienLot(lista, n, wszystko) {
    if (wszystko) { this.zlom.zmienLot(null, 0, true); this._kawalki(null, 0, true); return; }
    let k = 0;
    for (let i = 0; i < n; i++) if (this.S.obiekty[lista[i]]) this._lot[k++] = lista[i];
    if (k) { this.zlom.zmienLot(this._lot, k, false); this._kawalki(this._lot, k, false); }
  }

  aktualizuj(kadr, wolne, poczatek, kotwica) {
    const W = this._wolne, ma = this.S.obiekty;
    W.length = 0;
    for (let i = 0; i < wolne.length; i++) if (ma[wolne[i]]) W.push(wolne[i]);
    this.zlom.aktualizuj(kadr, W, poczatek, kotwica);
    this.zlom.siatka.castShadow = false;
    this.kawalki?.aktualizuj();
  }

  zwolnij() {
    this.S.podzial?.zmien(this.zagiete, null, 0, this.nOb);
    this.S.okrety.delete(this);
    this.kawalki?.zwolnij();
    this.zlom.zwolnij();
    this.material.dispose();
  }
}
