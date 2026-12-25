// EKRANY TORU SZYBKIEGO RUCHU — obraz: arkusze ze ścian Akweduktu, tunelu i nawy z tym samym materiałem i tą samą taśmą co ciągi kanału
// (`Ciagi3D` trzyma je w polu `toru` i podaje materiał). Miejsca i fazy: src/game/propaganda/ukladToru.js, klej: src/gra/propaganda/modul.js.
import * as THREE from 'three/webgpu';
import { TASMA } from './tasma.js';

/** Arkusz w metrach: `lico` = (metry w stronę czytania, 0…1 w górę, wysokość, krycie liter — gaśnie przy brzegu, za którym nie ma dalszego ciągu). */
export function geometriaArkusza({ u: [a, b], y, z, wys, pelne }) {
  const zanik = 1.15 * wys, kol = [[a, pelne[0] ? 1 : 0], ...(pelne[0] ? [] : [[a + zanik, 1]]), ...(pelne[1] ? [] : [[b - zanik, 1]]), [b, pelne[1] ? 1 : 0]], p = [], n = [], l = [], ix = [], g = new THREE.InstancedBufferGeometry();
  const ny = (z[1] - z[0]) / wys, nz = -(y[1] - y[0]) / wys;
  for (const [u, k] of kol) for (const v of [0, 1]) { p.push(-u, y[v], z[v]); n.push(0, ny, nz); l.push(u, v, wys, k); }
  for (let i = 0; i + 1 < kol.length; i++) { const q = 2 * i; ix.push(q, q + 2, q + 3, q, q + 3, q + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('lico', new THREE.Float32BufferAttribute(l, 4)); g.setIndex(ix); return g;
}

/** Liczb na egzemplarz: `osadzenie` i `tresc`, jak w ciagi3D.js. */
const REKORD = 8;

export class EkranyToru {
  constructor({ uklad, srodek }) { Object.assign(this, { uklad, srodek }); this.siatki = []; this.widac = false; this.stan = { rysunki: 0, moduly: 0, przebudowy: 0 }; }
  /** Siatki na materiale ciągów; woła `Ciagi3D.wczytaj`. */
  zbuduj(material) {
    const g = this.grupa = new THREE.Group(); g.name = 'Propaganda:Tor'; g.visible = false;
    for (const r of this.uklad.rodzaje) {
      const geo = geometriaArkusza(r), b = new THREE.InstancedInterleavedBuffer(r.dane, REKORD, 1); geo.setAttribute('osadzenie', new THREE.InterleavedBufferAttribute(b, 4, 0)); geo.setAttribute('tresc', new THREE.InterleavedBufferAttribute(b, 4, 4)); geo.instanceCount = 0;
      const s = new THREE.Mesh(geo, material); s.name = `Propaganda:Tor:${r.nazwa}`; s.frustumCulled = false; s.visible = false; s.userData.bufor = b; this.siatki.push(s); g.add(s);
    }
    return this;
  }
  ustawHasla(hasla) { this.uklad.ustawHasla(hasla, TASMA.W / TASMA.rzad); this.uklad.sektor = NaN; }
  /** Klatka: `oko` — stan oka z rozkładu toru, `widok` — { odkryty, tunel, zasieg, tunelA } dla układu; null chowa całość. */
  klatka(sOka, widok) {
    const { uklad: U, grupa: g, stan } = this; this.widac = g.visible = widok !== null; if (!widok || !U.ustaw(sOka, widok.odkryty, widok.tunel, widok.zasieg, widok.tunelA)) return;
    g.position.set(this.srodek.x + U.x0, this.srodek.y + U.y0, 0); g.updateMatrixWorld(true); stan.rysunki = stan.moduly = 0; stan.przebudowy++;
    for (let i = 0; i < this.siatki.length; i++) { const n = U.rodzaje[i].n, s = this.siatki[i]; s.geometry.instanceCount = n; s.visible = n > 0; if (n) { s.userData.bufor.needsUpdate = true; stan.rysunki++; stan.moduly += n; } }
  }
  /** Fazy pasów do wspólnych tablic materiału; po pętli treści w `Ciagi3D.krok`, która liczy je dla stojących ekranów miasta. `rzad` — taśma reakcji albo null. */
  fazy(C, rzad = null) { const U = this.uklad; if (rzad !== U.rzad) U.ustawRzad(rzad); U._fazy(); C.ped.value = U.ped; for (let i = 0; i < U.pasma.length; i++) { const p = U.pasma[i], B = C.w.bieg[p.tresc]; B.x = B.y = p.faza; B.z = 1 / p.P; } }
  dodajDo(rodzic) { rodzic.add(this.grupa); }
  dispose() { this.grupa?.removeFromParent(); for (const s of this.siatki) s.geometry.dispose(); }
}
