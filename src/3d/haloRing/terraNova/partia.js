// Każda instancja ma stały numer w planie i ruchome miejsce w gęstej
// części bufora danej siatki. Zmiana kolejności komórek w kadrze nic
// nie kosztuje na GPU. Dziury po wycofanej serii uzupełniamy z końca.
import { BufferAttribute, InstancedBufferGeometry, Mesh } from 'three/webgpu';
import { zbierzZakresy } from '../../zakresyWysylki.js';

export class Partia {
  constructor(nazwa, ksztalt, material, krok, limit, bufor, od, sloty) {
    this.krok = krok;
    this.limit = limit;
    this.bufor = bufor;
    this.od = od;
    this.dane = bufor.array.subarray(od, od + krok * limit);
    this.sloty = sloty;
    this.numery = new Uint32Array(limit);
    const geo = new InstancedBufferGeometry();
    geo.index = ksztalt.index;
    for (const k in ksztalt.attributes) geo.setAttribute(k, ksztalt.attributes[k]);
    // Adres w vec4 stały dla geometrii. Ten sam graf obsługuje wszystkie LOD.
    const start = new Uint32Array(ksztalt.attributes.position.count).fill(od / 4);
    geo.setAttribute('iTnBaza', new BufferAttribute(start, 1));
    this.mesh = new Mesh(geo, material);
    this.mesh.name = 'TerraNova_' + nazwa;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.n = 0;
    this.serie = new Array(limit);
    this.nowe = new Array(limit);
    this.ile = 0;
    this.zacznij();
    geo.instanceCount = 2; // wariant rozgrzewki
  }

  zacznij() {
    this.wybrane = this.przybylo = this.pominiete = 0;
  }

  dopisz(seria) {
    const koniec = this.wybrane + seria.length / this.krok;
    if (koniec > this.limit) return false;
    this.wybrane = koniec;
    if (seria.partia === this) seria.zostaje = true;
    else this.nowe[this.przybylo++] = seria;
    return true;
  }

  // Wszystkie partie zwalniają miejsca przed pierwszym zapisem. Seria
  // przechodząca do innego LOD ma wspólną tablicę slotów po obu stronach.
  zwolnij() {
    const krok = this.krok, sloty = this.sloty, numery = this.numery;
    let zostalo = 0;
    for (let i = 0; i < this.ile; i++) {
      const seria = this.serie[i];
      if (seria.zostaje) {
        seria.zostaje = false;
        this.serie[zostalo++] = seria;
        continue;
      }
      seria.partia = null;
      const koniec = seria.numer + seria.length / krok;
      for (let j = seria.numer; j < koniec; j++) {
        const doSlotu = sloty[j], z = --this.n;
        if (doSlotu === z) continue;
        const cel = doSlotu * krok;
        this.dane.copyWithin(cel, z * krok, (z + 1) * krok);
        sloty[numery[z]] = doSlotu;
        numery[doSlotu] = numery[z];
        zbierzZakresy(this.bufor, this.od + cel, krok, true);
      }
    }
    this.ile = zostalo;
  }

  zakoncz() {
    const od = this.n, krok = this.krok;
    for (let i = 0; i < this.przybylo; i++) {
      const seria = this.nowe[i];
      seria.partia = this;
      this.serie[this.ile++] = seria;
      this.dane.set(seria, this.n * krok);
      const koniec = seria.numer + seria.length / krok;
      for (let j = seria.numer; j < koniec; j++) {
        this.sloty[j] = this.n;
        this.numery[this.n++] = j;
      }
    }
    if (this.n > od) zbierzZakresy(this.bufor, this.od + od * krok, (this.n - od) * krok, true);
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    return this.n;
  }
}
