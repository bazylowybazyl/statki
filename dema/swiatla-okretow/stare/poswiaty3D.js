// PODGLĄD ŚWIATEŁ OKRĘTÓW: zamrożona kopia dawnych świateł nowej gry (commit 4e9c945b) do porównania „nowe / stare” w
// dema/swiatla-okretow.html. Gra tego nie ładuje. Nie poprawiać; znika razem z wyborem „stare” po decyzji użytkownika.
// ============================================================
// POŚWIATY LAMP — świecące punkty z miękką obwódką w miejscach lamp okrętu: soczewki reflektorów i błyski świateł nawigacyjnych
// nowej gry. Jeden rysunek na wszystkie okręty (kwadraty do kamery, instancje), dane z CPU raz na klatkę w buforze storage.
//
// Pass gry, warstwa 0, addytywnie z testem głębi: lampa za kadłubem jest zasłonięta. Kwadrat jest przysunięty do oka
// o własny promień, inaczej połowa obwódki ginęłaby w płycie, na której lampa siedzi. Pozycje względem początku klatki (double na CPU,
// `mesh.position`), rozmiar w świecie, najmniej `minPx` na ekranie, żeby daleka lampa nie migotała między pikselami.
// Jasny środek ma luminancję > 1 (bloom), obwódka jest pod progiem.
//
// Użycie w kroku `lights` albo `update` klatki `Core3D.fx`: `poczatek(x, y, z)` → `dodaj(…)` … → `koniec(pxNaJednostke)`.
// ============================================================
import * as THREE from 'three/webgpu';
import { Fn, float, max, min, length, smoothstep, vec2, vec3, vec4, uniform, attributeArray, instanceIndex, positionGeometry, varyingProperty, modelViewMatrix, cameraProjectionMatrix } from 'three/tsl';
import { Core3D } from '../../../src/3d/core3d.js';
import { blendAddytywnePremul } from '../../../src/3d/tsl/mieszanie.js';
import { WARIANT_INSTANCJI } from '../../../src/3d/rozgrzewka.js';

export const POSWIATY_MAX = 512;
/** Liczb na lampę: xyz + promień, barwa × moc + ułamek jasnego środka. */
export const POSWIATA_FLOAT = 8;
export const POSWIATY = { minPx: 1.2, obwodka: 0.22 };

class PoswiatySystem {
  constructor() {
    this.gotowe = false;
    this.mesh = null;
    this.n = 0;
    this.ox = 0; this.oy = 0; this.oz = 0;
    this.stat = { lampy: 0, pominiete: 0 };
  }

  /** Siatka, materiał i wpis rozgrzewki — raz. */
  ensure() {
    if (this.gotowe) return true;
    if (!Core3D.isInitialized || !Core3D.scene) return false;
    this.wezel = attributeArray(POSWIATY_MAX * 2, 'vec4').setName('poswiatyLamp').toReadOnly();
    const atr = this.wezel.value;
    this.dane = atr.array;
    this._zakres = { start: 0, count: this.dane.length };
    atr.updateRanges.length = 0;
    atr.updateRanges.push(this._zakres);
    atr.clearUpdateRanges = () => {};
    this.U = { piksel: uniform(0.001), obwodka: uniform(POSWIATY.obwodka) };
    this.mesh = this._zbuduj();
    Core3D.scene.add(this.mesh);
    Core3D.warmup?.add?.({ name: 'poświaty lamp', objects: () => [this.mesh], phase: 'loading', variant: WARIANT_INSTANCJI });
    this.gotowe = true;
    return true;
  }

  _zbuduj() {
    const U = this.U, D = this.wezel;
    const vRog = varyingProperty('vec2', 'vPoswiataRog'), vBarwa = varyingProperty('vec4', 'vPoswiataBarwa');
    const mat = new THREE.NodeMaterial();
    mat.name = 'PoswiatyLamp';
    mat.transparent = true; mat.depthWrite = false; mat.depthTest = true;
    mat.side = THREE.FrontSide; mat.lights = false; mat.fog = false;
    blendAddytywnePremul(mat);
    mat.vertexNode = Fn(() => {
      const a = D.element(instanceIndex.mul(2)).toVar(), b = D.element(instanceIndex.mul(2).add(1)).toVar();
      const s = modelViewMatrix.mul(vec4(a.xyz, 1.0)).xyz.toVar();
      const odl = max(length(s), 1e-3).toVar();
      const r = max(a.w, max(s.z.negate(), 0.0).mul(U.piksel)).toVar();
      const rog = positionGeometry.xy;
      const p = s.mul(float(1.0).sub(min(r.div(odl), 0.5))).toVar();
      p.addAssign(vec3(rog.mul(r), 0.0));
      vRog.assign(rog); vBarwa.assign(b);
      return cameraProjectionMatrix.mul(vec4(p, 1.0));
    })();
    mat.fragmentNode = Fn(() => {
      const d = length(vec2(vRog)).toVar();
      const brzeg = max(float(1.0).sub(d), 0.0).toVar();
      const srodek = float(1.0).sub(smoothstep(vBarwa.w.mul(0.45), max(vBarwa.w, 0.02), d));
      return vec4(vBarwa.xyz.mul(srodek.add(brzeg.mul(brzeg).mul(brzeg).mul(U.obwodka))), 0.0);
    })();
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = 'PoswiatyLamp';
    mesh.frustumCulled = false;
    mesh.renderOrder = 31;     // po snopach
    mesh.layers.set(0);
    mesh.visible = false;
    return mesh;
  }

  /** Nowa klatka: początek pozycji w scenie (przy okręcie gracza). */
  poczatek(x, y, z) { this.n = 0; this.ox = x; this.oy = y; this.oz = z; this.stat.pominiete = 0; }

  /**
   * Lampa w scenie, `l` = [x, y, z, promień obwódki [j.], r, g, b (barwa × moc), ułamek promienia zajęty przez jasny punkt].
   * Tablica zamiast ośmiu liczb: V8 pakuje każdą liczbę podaną funkcji, której nie wkleił, a lamp jest kilkaset na klatkę.
   */
  dodaj(l) {
    if (!this.gotowe || !(l[4] + l[5] + l[6] > 1e-3) || !(l[3] > 0)) return false;
    if (this.n >= POSWIATY_MAX) { this.stat.pominiete++; return false; }
    const D = this.dane, o = this.n++ * POSWIATA_FLOAT;
    D[o] = l[0] - this.ox; D[o + 1] = l[1] - this.oy; D[o + 2] = l[2] - this.oz;
    for (let k = 3; k < 8; k++) D[o + k] = l[k];
    return true;
  }

  /** Koniec klatki. `pxNaJednostke` — piksele CSS na jednostkę świata w odległości 1 (skala rzutu × pół wysokości okna). */
  koniec(pxNaJednostke) {
    this.stat.lampy = this.n;
    if (!this.gotowe) return;
    const m = this.mesh, n = this.n;
    m.geometry.instanceCount = n;
    m.visible = n > 0;
    if (!n) return;
    this.U.piksel.value = POSWIATY.minPx / Math.max(1, pxNaJednostke);
    this.U.obwodka.value = POSWIATY.obwodka;
    this._zakres.count = n * POSWIATA_FLOAT;
    this.wezel.value.needsUpdate = true;
    m.position.set(this.ox, this.oy, this.oz);
    m.updateMatrixWorld();     // Core3D liczy macierze przed krokami efektów
  }
}

export const Poswiaty3D = new PoswiatySystem();
