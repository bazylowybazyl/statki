// PRZEBIEG GŁĘBI STOCZNI R01. `R01`, `R01-Arc` i `R01-Tunel` to po jednej siatce rysowanej w kolejności modelu, a ściany doku
// stoją w 10–14 warstwach: drogi shader stoczni liczył ten sam piksel kilka razy. Najpierw idzie więc sama głębia (te same
// wierzchołki, bez barwy), a potem zwykły rysunek, w którym karta odrzuca zasłonięte piksele przed shaderem. Obraz ten sam,
// pass gry w doku D01 2,1 → 0,9 ms (`docs/nowa-gra/nanite-rozpoznanie/pomiar.md`). Wzór: `okretySzkielet/glebiaKadluba.js`.
//
// AGENT: przebieg musi rysować DOKŁADNIE to, co materiał: tę samą geometrię, stronę ściany i `visible`. Głębia czegoś, czego
// potem nie ma, to czarna dziura. Materiał stoczni nie ma `Discard`, więc (inaczej niż kadłuby) zostaje z zapisem głębi.
import * as THREE from 'three/webgpu';
import { niezmiennaPozycja } from '../okretySzkielet/glebiaKadluba.js';
import { MONTAZ_TN } from './montazTN.js';

/** Po głębi okrętów (−1000), przed wszystkim innym w passie gry. */
const KOLEJNOSC = -900;

/** Pudła części montażu w układzie siatki: kula całego łuku (29 km) jest w kadrze prawie zawsze, a części często nie. */
export function pudlaCzesci(geo) {
  const { array: ix } = geo.index, { array: p } = geo.attributes.position, w = new THREE.Vector3();
  return Object.values(MONTAZ_TN[geo.userData.montazTN]).map(({ start, ile }) => {
    const b = new THREE.Box3();
    for (let i = start; i < start + ile; i++) b.expandByPoint(w.fromArray(p, 3 * ix[i]));
    return b;
  });
}

const rzut = new THREE.Matrix4(), bryla = new THREE.Frustum();
/** Czy choć jedna część siatki może być w kadrze. Macierze składa procesor w double, do liczb lokalnych siatki. */
function wKadrze(pudla, siatka, kamera) {
  rzut.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse).multiply(siatka.matrixWorld);
  bryla.setFromProjectionMatrix(rzut, kamera.coordinateSystem);
  for (let i = 0; i < pudla.length; i++) if (bryla.intersectsBox(pudla[i])) return true;
  return false;
}

export class GlebiaStoczni {
  /** `siatki` — siatki portów (`siatkiPortowC`), brane są te z materiałem stoczni. Wołać przed rozgrzewką materiałów. */
  constructor(grupa, siatki) {
    this.wlaczona = true;     // przełącznik F2
    this.gotowa = false;      // po rozgrzewce własnego pipeline'u
    this.material = null;
    this.pary = [];
    for (const m of siatki) {
      if (!/^RingStocznia:R01(:|$)/.test(m.name)) continue;
      if (!this.material) {
        niezmiennaPozycja(m.material);
        const g = this.material = niezmiennaPozycja(new THREE.MeshBasicNodeMaterial());
        g.name = 'ringStocznia/Terra Nova: sama głębia';
        g.colorWrite = false;
        g.side = m.material.side;
        g.positionNode = m.material.positionNode;
      }
      const s = new THREE.Mesh(m.geometry, this.material);
      s.name = m.name + ':głębia';
      s.renderOrder = KOLEJNOSC;
      s.visible = false;
      s.matrixAutoUpdate = false;
      s.matrix = m.matrix; s.matrixWorld = m.matrixWorld;   // wspólne obiekty: położenie nigdy się nie rozejdzie
      grupa.add(s);
      this.pary.push({ m, s, pudla: pudlaCzesci(m.geometry) });
    }
  }

  get siatki() { return this.pary.map((q) => q.s); }

  /** Co klatkę, po ustawieniu kamery i `visible` siatek (tunel bywa chowany), przed passami. */
  krok(kamera) {
    const wolno = this.wlaczona && this.gotowa;
    for (const { m, s, pudla } of this.pary) s.visible = wolno && m.visible && wKadrze(pudla, m, kamera);
  }

  zwolnij() {
    for (const { s } of this.pary) s.parent?.remove(s);
    this.material?.dispose();
    this.pary = [];
  }
}
