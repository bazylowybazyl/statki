// PRZEBIEG GŁĘBI KADŁUBA. Płyty leżą warstwami (pancerz, detal, wnętrze, spody) i idą jednym rysunkiem w kolejności modelu,
// więc drogi shader kadłuba liczył ten sam piksel wiele razy. Dlatego najpierw rysuje się sama głębia (te same
// wierzchołki, bez barwy), a potem kadłub BEZ zapisu głębi: karta odrzuca zasłonięte piksele przed shaderem. Obraz ten
// sam, pass gry 3–5 razy krótszy (`docs/nowa-gra/PLYNNOSC-kadlubow-2026-12-22.md`).
//
// AGENT: „bez zapisu” jest konieczne. `Discard` w kadłubie (okręt za górą, w chmurze) razem z zapisem głębi wyłącza karcie
// wczesny test i zostaje ledwie połowa zysku. Kadłub bez zapisu wolno rysować TYLKO z włączonym przebiegiem, dlatego oba
// przełącza ta klasa, dopiero gdy pipeline'y są gotowe (`ZasobyPlyt.glebiaGotowa`, rozgrzewka w `obrazOkretow.js`).
// Złom, cień i materiały do kopiowania dostają zwykły materiał z zapisem (`PartiePlyt.mNowy` / `mDawny`).
import * as THREE from 'three/webgpu';
import { klonZHakami } from './swiatloKadluba.js';

/** Od jakiej długości okrętu na ekranie [px CSS]. Drugi rysunek to ~0,015 ms wątku strony na okręt, a karta zyskuje 0,06–0,12 ms
 *  nawet przy 60–160 px (drobne trójkąty); poniżej kadłub ma już najprostszy model (LOD 2). */
export const GLEBIA_OD_PX = 60;
const POWROT = 0.88;          // wyłączenie dopiero przy mniejszym rozmiarze, żeby nie migać na progu
const KOLEJNOSC = -1000;      // głębia wszystkich okrętów przed resztą passa gry (również przed innymi okrętami)

/**
 * Pozycja wierzchołka liczona co do bitu tak samo w każdym programie z tym samym grafem (`@invariant` WGSL). Bez tego
 * kompilator karty może ułożyć działania inaczej w przebiegu głębi i w kadłubie, a test „nie dalej niż” zjadałby piksele.
 */
export function niezmiennaPozycja(m) {
  const setup = m.setup;
  m.setup = function setupNiezmiennejPozycji(builder) {
    if (!Object.hasOwn(builder, 'getBuiltins')) {
      const wbudowane = builder.getBuiltins;
      builder.getBuiltins = function (etap) {
        return wbudowane.call(this, etap).replace('@builtin( position ) builtinClipSpace', '@invariant @builtin( position ) builtinClipSpace');
      };
    }
    return setup.call(this, builder);
  };
  return m;
}

/** Materiał bazowy przebiegu: wierzchołek kadłuba, bez barwy; `wytnij` — wariant z dziurami w płytach (odrzuca piksele jak kadłub). Okręt dostaje lekką kopię ze swoimi wartościami. */
export function materialGlebi(positionNode, wytnij = null) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = wytnij ? 'statkiSzkielet/głębia płyt (z dziurami)' : 'statkiSzkielet/głębia płyt';
  if (wytnij) m.colorNode = wytnij;
  m.side = THREE.DoubleSide;
  m.colorWrite = false;
  m.positionNode = positionNode;
  m.uniforms = {};
  return niezmiennaPozycja(m);
}

/**
 * AGENT: three r183 wkłada zapis głębi do klucza BUDOWY grafu, choć kod shadera od niego nie zależy: kopia bez zapisu kosztowałaby
 * drugą budowę kadłuba (setki ms przy ładowaniu). Pole poza listą kluczy materiału omija ten klucz, a pipeline czyta je wprost.
 */
const zapisGlebi = (m, v) => Object.defineProperty(m, 'depthWrite', { value: v, writable: true, configurable: true, enumerable: false });

/** Przebieg głębi jednego okrętu: siatka na geometrii kadłuba i kopie jego materiałów bez zapisu głębi. */
export class GlebiaKadluba {
  constructor(P, zasoby) {
    const k = this.kadlub = P.siatki[0];
    this.P = P; this.zasoby = zasoby;
    this.material = klonZHakami(zasoby.materialGlebi);
    this.material.uniforms = P.u;
    // odrzucanie pikseli odbiera karcie wczesny test głębi, więc ten wariant dostaje dopiero okręt z dziurą w poszyciu
    this.zDziurami = klonZHakami(zasoby.materialGlebiDziur);
    this.zDziurami.uniforms = P.u;
    const s = this.siatka = new THREE.Mesh(k.geometry, this.material);
    s.name = 'płyty (sama głębia)';
    s.renderOrder = KOLEJNOSC;
    s.userData.bezOdlamkow = k.userData.bezOdlamkow;    // te same wierzchołki: płyty w locie zwinięte jak w kadłubie
    s.boundingSphere = k.boundingSphere;                // ta sama kula (jeden obiekt)
    s.visible = false;
    this.pary = new Map();                              // materiał z zapisem → kopia bez zapisu
    for (const m of [...P.materialy]) {
      const bez = klonZHakami(m);
      bez.uniforms = P.u;
      zapisGlebi(m, true); zapisGlebi(bez, false);
      this.pary.set(m, bez);
      P.materialy.push(bez);                            // obrót mapy otoczenia i zwolnienie razem z resztą
    }
    P.G.siatki?.add(s);                                 // podmiana geometrii modelu (faza krawędzi z workera)
    P.grupa.add(s);
  }

  /** Co klatkę po wyborze poziomu szczegółów: `px` — długość okrętu na ekranie. */
  ustaw(px) {
    const s = this.siatka;
    if (s.geometry !== this.kadlub.geometry) s.geometry = this.kadlub.geometry;
    const m = this.P.slady?.dziury ? this.zDziurami : this.material;
    if (s.material !== m) s.material = m;
    const wlacz = this.zasoby.glebiaGotowa && px >= GLEBIA_OD_PX * (s.visible ? POWROT : 1);
    if (wlacz === s.visible) return;
    s.visible = wlacz;
    this.ustawMaterial(this.P.wyglad);
  }

  /** Materiał kadłuba dla wyglądu `m`: przy włączonym przebiegu kopia bez zapisu głębi. */
  ustawMaterial(m) { this.kadlub.material = this.siatka.visible ? this.pary.get(m) : m; }

  zwolnij() { this.P.G.siatki?.delete(this.siatka); this.material.dispose(); this.zDziurami.dispose(); }
}
