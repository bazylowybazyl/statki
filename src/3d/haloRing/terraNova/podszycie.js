// Kontakt pni z ziemią poniżej rozdzielczości mapy cieni (6,5 m).
// Indeks bliskich drzew odsyła do tych samych rekordów co wierzchołki.
// Wybieramy największy pień na pole ~9 m. Przy kolizji adresu dalekie
// drzewo odrzuca odległość w metrach, także przez szew ringu.
import { StorageBufferAttribute } from 'three/webgpu';
import { If, abs, float, floor, int, length, max, smoothstep, storage, uint, vec2 } from 'three/tsl';
import { zbierzCaly } from '../../zakresyWysylki.js';
import { GRUNT } from './kwartaly.js';

const BOK = 128;
export class Podszycie {
  constructor(obwod, instancje) {
    this.skala = Math.round(obwod / (9 * BOK)) * BOK / obwod;
    this.a = new StorageBufferAttribute(BOK * BOK, 1, Uint32Array);
    this.indeks = storage(this.a, 'uint', this.a.count).toReadOnly().setName('tnPnie');
    this.instancje = instancje;
  }

  aktualizuj(partia, poprzednio) {
    if (!partia.przybylo && poprzednio === partia.n) return;
    const a = this.a.array, d = partia.dane, baza = partia.od / 4;
    a.fill(0);
    for (let i = 0; i < partia.n * GRUNT; i += GRUNT) {
      const x = Math.floor(d[i] * this.skala) & (BOK - 1);
      const y = Math.floor(d[i + 1] * this.skala) & (BOK - 1);
      const j = x + y * BOK;
      if (!a[j] || d[i + 4] > d[(a[j] - baza) * 4 + 4]) a[j] = baza + i / 4;
    }
    zbierzCaly(this.a);
  }

  // Zależnie od położenia fragmentu wystarczą cztery sąsiednie pola.
  // Promień zacienienia nie przekracza połowy boku pola.
  styk(uv, wys, wymiary, dystans) {
    const oc = float(0).toVar();
    If(dystans.lessThan(760), () => {
      const p = uv.mul(wymiary).toVar();
      const f = floor(p.mul(this.skala).sub(0.5)).toVar();
      for (let i = 0; i < 4; i++) {
        const q = f.add(vec2(i & 1, i >> 1)).add(BOK * 2);
        const j = int(q.x).mod(BOK).add(int(q.y).mod(BOK).mul(BOK));
        const adres = this.indeks.element(j).toVar();
        If(adres.greaterThan(uint(0)), () => {
          const drzewo = this.instancje.element(adres).toVar();
          const od = abs(drzewo.xy.sub(p)).toVar();
          const ds = od.x.sub(floor(od.x.div(wymiary.x).add(0.5)).mul(wymiary.x));
          const d = length(vec2(ds, od.y));
          const styk = smoothstep(0.25, 1.53, d).oneMinus().mul(0.44);
          const pod = smoothstep(0.5, 4.3, d).oneMinus().mul(0.38);
          const blisko = smoothstep(1.3, 3.2, abs(drzewo.z.sub(wys))).oneMinus();
          oc.assign(max(oc, styk.add(pod).mul(blisko)));
        });
      }
    });
    return oc.mul(smoothstep(410, 760, dystans).oneMinus());
  }
}
