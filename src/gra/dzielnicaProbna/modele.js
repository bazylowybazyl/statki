// MODELE CITY BUILDERA W JEDNEJ SIATCE: domy i meble z paczek `tn2` scalone w jedne bufory na poziom szczegółu, a każdy model to jeden rozkaz rysowania pośredniego.
// Cała dzielnica kosztuje przez to kilka rysunków zamiast stu kilkudziesięciu. Atrybuty i rekord egzemplarza są te same co w partiach buildera (`utworzPartieTn`),
// więc materiał `materialTn.js` nie wie o różnicy. `firstInstance` ≠ 0 wymaga cechy karty `indirect-first-instance`.
import * as THREE from 'three/webgpu';
import { normalne8 } from './pakowanie.js';

const REKORD = 12;

/** `lista` — [{ nazwa, geo }] z `wczytajBudowleTn` albo `wczytajMebleUlicy`. → { geo (atrybuty wspólne), modele: Map(nazwa → { od, ile, baza, szyby: { od, ile } }), bajty }. */
export function scalModele(lista) {
  let nv = 0, ni = 0; for (const { geo } of lista) { nv += geo.attributes.position.count; ni += geo.index.count; }
  const p = new Float32Array(3 * nv), n = new Int8Array(4 * nv), fl = new Float32Array(7 * nv), kol = new Uint8Array(4 * nv), u1 = new Uint16Array(2 * nv), idx = new Uint32Array(ni), modele = new Map(); let v = 0, i = 0;
  for (const { nazwa, geo } of lista) {
    const A = geo.attributes, ile = A.position.count, sz = geo.userData.szyby; p.set(A.position.array, 3 * v); n.set(normalne8(A.normal.array, ile), 4 * v); fl.set(A._rola.data.array, 7 * v); kol.set(A.color.array, 4 * v); u1.set(A.uv1.array, 2 * v); idx.set(geo.index.array, i);
    modele.set(nazwa, { od: i, ile: sz ? sz.od : geo.index.count, baza: v, szyby: sz ? { od: i + sz.od, ile: sz.ile } : null }); v += ile; i += geo.index.count;
  }
  const ib = new THREE.InterleavedBuffer(fl, 7), a = { position: new THREE.BufferAttribute(p, 3), normal: new THREE.BufferAttribute(n, 4, true), uv: new THREE.InterleavedBufferAttribute(ib, 2, 0), _rola: new THREE.InterleavedBufferAttribute(ib, 2, 2), _par: new THREE.InterleavedBufferAttribute(ib, 3, 4), color: new THREE.BufferAttribute(kol, 4, true), uv1: new THREE.BufferAttribute(u1, 2, true) };
  return { atrybuty: a, indeks: new THREE.BufferAttribute(idx, 1), modele, bajty: p.byteLength + n.byteLength + fl.byteLength + kol.byteLength + u1.byteLength + idx.byteLength };
}

/**
 * Rysunek wielu modeli na wspólnych buforach `S` z `scalModele`. `ile` — pojemność w egzemplarzach. Klatka: `zacznij()`, liczby na model w `licznik`, `rozloz()`,
 * `miejsce(m)` dla każdego egzemplarza, `koniec()`. Siatka szyb (druga połowa indeksu modeli z prawdziwym szkłem) ma te same rekordy.
 */
export function utworzRysunek(S, ile, material, materialSzyb, nazwa) {
  const nazwy = [...S.modele.keys()], M = nazwy.map((k) => S.modele.get(k)), dane = new Float32Array(REKORD * ile), bufor = new THREE.InstancedInterleavedBuffer(dane, REKORD, 1), nr = new Map(nazwy.map((k, i) => [k, i])), licznik = new Uint32Array(M.length), od = new Uint32Array(M.length), kula = new THREE.Sphere(new THREE.Vector3(), 1e9);
  function siatka(mat, zakres, dopisek) {
    const ktore = M.map((m, i) => i).filter((i) => zakres(M[i])), rozkazy = new THREE.IndirectStorageBufferAttribute(new Uint32Array(5 * ktore.length), 5), g = new THREE.InstancedBufferGeometry(); for (const [k, a] of Object.entries(S.atrybuty)) g.setAttribute(k, a); g.setIndex(S.indeks);
    ['iBmA', 'iBmB', 'iBmC'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(bufor, 4, 4 * i))); g.boundingSphere = kula; g.instanceCount = 1; g.setIndirect(rozkazy, [0]);
    ktore.forEach((i, q) => { const z = zakres(M[i]); rozkazy.array.set([z.ile, 0, z.od, M[i].baza, 0], 5 * q); }); const s = new THREE.Mesh(g, mat); s.name = nazwa + dopisek; s.frustumCulled = false; s.matrixAutoUpdate = false; return { s, g, rozkazy, ktore, adresy: Array.from({ length: ktore.length + 1 }, () => []) };
  }
  const L = [siatka(material, (m) => m, '')]; if (materialSzyb && M.some((m) => m.szyby)) L.push(siatka(materialSzyb, (m) => m.szyby, ': szyby')); const lista = []; let razem = 0;
  return {
    siatki: L.map((q) => q.s), nr, licznik, dane, pojemnosc: ile, bajty: dane.byteLength, get trojkaty() { let t = 0; for (let i = 0; i < M.length; i++) t += licznik[i] * M[i].ile / 3; return t; }, get egzemplarze() { return razem; },
    zacznij() { licznik.fill(0); },
    /** Z liczb na model liczy ich miejsca w buforze. → false, gdy się nie mieszczą. */
    rozloz() { razem = 0; for (let i = 0; i < M.length; i++) { od[i] = razem; razem += licznik[i]; licznik[i] = 0; } return razem <= ile; },
    miejsce(m) { return REKORD * (od[m] + licznik[m]++); },
    koniec(widac) {
      for (const q of L) { lista.length = 0; const R = q.rozkazy.array; for (let k = 0; k < q.ktore.length; k++) { const m = q.ktore[k]; R[5 * k + 1] = licznik[m]; R[5 * k + 4] = od[m]; if (licznik[m]) lista.push(20 * k); } q.rozkazy.needsUpdate = true; q.s.visible = widac && lista.length > 0; q.g.indirectOffset = q.adresy[lista.length]; for (let k = 0; k < lista.length; k++) q.adresy[lista.length][k] = lista[k]; }
      if (razem) { bufor.clearUpdateRanges(); bufor.addUpdateRange(0, REKORD * razem); bufor.needsUpdate = true; }
    }
  };
}
export const DLUGOSC_REKORDU = REKORD;
