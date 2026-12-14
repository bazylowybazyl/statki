// src/3d/dust/pylSwiata3D.js
//
// PYŁ ŚWIATA — obraz pyłu NOWEJ GRY 3D (TSL). Logika, strojenie i opis „po co”: pylSwiata.js.
//
// Jedna siatka instancji w passie gry (warstwa 0, kamera perspektywy, wspólna głębia — okręty i kule ciał zasłaniają
// pył za sobą, pył przed okrętem rysuje się na nim), addytywna, bez zapisu głębi. Graf wierzchołków i fragmentu
// wspólny z pyłem kamer 3D starej gry (spaceDust3D.js: `createSpaceDust3DVertex` z przycięciem głębi, wspólny
// fragment) — ta sama tablica uniformów pod własną nazwą `pylSwiata`.
// Siatka stoi w (0, 0, 0): shader dostaje położenie drobiny WZGLĘDEM kamery (fract na CPU w double), więc okręt
// miliony j. od startu nie wnosi dużych liczb do float32.
//
// Klatka: strona (moduł gry `src/gra/pyl/modul.js`) woła `klatka(stan)` po kamerze i przed `Core3D.render()`; krok
// efektów `Core3D.addFxStep` (raz na klatkę, przed passami) pisze uniformy i odsłania siatkę. Moduł nie czyta stanu gry
// ani okna — wszystko dostaje w `klatka`. Rozgrzewka: wpis `Core3D.warmup` kamerą perspektywy; siatka nie rysuje się,
// póki wpis nie skończy (zero pipeline'ów w klatce).

import * as THREE from 'three/webgpu';
import { uniformArray } from 'three/tsl';
import { Core3D } from '../core3d.js';
import { buildDust3DInstances, dust3DUniformCount } from './spaceDust.js';
import {
  DUST_MESH, createDustGeometry, createDustMaterial, createSpaceDust3DVertex, createSpaceDustFragment, dustVaryings
} from './spaceDust3D.js';
import { PYL_SWIATA_TUNE, drobinyWKadrze, odlegloscOdniesienia, zapiszUniformyPylu } from './pylSwiata.js';

const _widok = {
  camX: 0, camY: 0, camZ: 0, odleglosc: 1, halfW: 1, halfH: 1, velX: 0, velY: 0, velZ: 0,
  gridX: 0, gridY: 0, gridZ: 0, time: 0, vis: 0, gestosc: 1
};

function kopiujDoTablicy(node, data) {
  const arr = node.array;
  for (let i = 0; i < arr.length; i++) arr[i].set(data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]);
}

export const PylSwiata3D = {
  tune: PYL_SWIATA_TUNE,
  mesh: null,
  uniforms: null,
  nodes: null,
  _data: null,
  _inst: null,
  _step: null,
  _rozgrzany: false,
  _czas: 0,
  // stan klatki od strony (`klatka`): kamera i prędkość okrętu w SCENIE, odległość kamery od celu, widoczność, gęstość
  _stan: { jest: false, camX: 0, camY: 0, camZ: 0, odleglosc: 8000, velX: 0, velY: 0, velZ: 0, widocznosc: 0, gestosc: 0.5 },
  stats: { rysuje: false, vis: 0, predkosc: 0, odniesienie: 0, gestosc: 0, instancje: 0, rozgrzany: false },

  /** Siatka w scenie Core3D, krok efektów, rozgrzewka. Po `Core3D.init` (scena i siatka świateł); drugi raz — nic. */
  init() {
    if (this.mesh) return true;
    if (!Core3D.isInitialized || !Core3D.scene) return false;
    const grid = Core3D.fx?.grid || null;
    const n = dust3DUniformCount();
    // wektory od zer (pułapka 46: `new Vector4()` ma w = 1)
    this.uniforms = uniformArray(Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4').setName('pylSwiata');
    this._data = new Float32Array(n * 4);
    const V = dustVaryings();
    const fragmentNode = createSpaceDustFragment(V);
    const vertexNode = createSpaceDust3DVertex(this.uniforms, V, grid, this.tune, { clampDepth: true });
    this.nodes = { vertexNode, fragmentNode, varyings: V };
    const inst = buildDust3DInstances(this.tune);
    this._inst = inst;
    const cfg = DUST_MESH.free;
    const mesh = new THREE.Mesh(createDustGeometry(inst), createDustMaterial(vertexNode, fragmentNode, cfg, 'pylSwiata'));
    mesh.name = 'PylSwiata';
    mesh.position.set(0, 0, 0);
    mesh.frustumCulled = false;
    mesh.renderOrder = cfg.renderOrder;
    mesh.layers.set(cfg.layer);
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.updateMatrixWorld(true);
    Core3D.scene.add(mesh);
    this.mesh = mesh;
    this.stats.instancje = inst.count;
    this._step = { name: 'pylSwiata', update: () => this._krok() };
    Core3D.addFxStep(this._step);
    // Rozgrzewka kamerą perspektywy (pass gry w nowej grze). Siatka czeka na koniec wpisu — pierwszy rysunek bierze
    // gotowy pipeline; gdyby rejestr nie oddał obietnicy, rysuje od razu (licznik pipeline'ów w klatce to pokaże).
    const wpis = Core3D.warmup?.add?.({ name: 'pył świata (nowa gra)', objects: () => this.mesh, ortho: false });
    const gotowe = () => { this._rozgrzany = true; this.stats.rozgrzany = true; };
    if (wpis && wpis.promise && typeof wpis.promise.then === 'function') wpis.promise.then(gotowe, gotowe);
    else gotowe();
    return true;
  },

  /** Przebudowa drobin po zmianie `tune.free3d` (liczba, rozmiary, jasności) — strojenie na żywo. */
  przebuduj() {
    if (!this.mesh) return;
    const inst = buildDust3DInstances(this.tune);
    const old = this.mesh.geometry;
    this.mesh.geometry = createDustGeometry(inst);
    old.dispose();
    this._inst = inst;
    this.stats.instancje = inst.count;
  },

  /**
   * Stan klatki od strony (po kamerze, przed `Core3D.render()`):
   * { camX, camY, camZ — oko kamery w SCENIE (double), odleglosc — oko ↔ cel [j.], velX, velY, velZ — prędkość OKRĘTU
   *   w scenie [j/s] (smugi), widocznosc — 0..1 (przełącznik, skok warp — liczy strona), gestosc — ułamek drobin 0..1,
   *   dt — czas gry klatki [s] (0 w pauzie: migotanie stoi) }
   */
  klatka(stan) {
    const s = this._stan;
    s.jest = true;
    s.camX = Number(stan.camX); s.camY = Number(stan.camY); s.camZ = Number(stan.camZ);
    s.odleglosc = Number(stan.odleglosc) || 8000;
    s.velX = Number(stan.velX) || 0; s.velY = Number(stan.velY) || 0; s.velZ = Number(stan.velZ) || 0;
    s.widocznosc = Number(stan.widocznosc) || 0;
    s.gestosc = Number.isFinite(stan.gestosc) ? stan.gestosc : 0.5;
    const dt = Number(stan.dt);
    if (dt > 0) this._czas += Math.min(dt, 0.25);
  },

  // Krok efektów (Core3D.fx, raz na klatkę przed passami): uniformy z kamery tej klatki, widoczność siatki.
  _krok() {
    const mesh = this.mesh;
    if (!mesh) return;
    const s = this._stan, st = this.stats;
    mesh.visible = false;
    st.rysuje = false;
    st.vis = this.tune.enabled === false ? 0 : s.widocznosc;
    const target = Core3D.composerTarget;
    if (!s.jest || !target || !this._rozgrzany || !(st.vis > 0.002) || !(s.gestosc > 0)) return;
    if (!Number.isFinite(s.camX) || !Number.isFinite(s.camY) || !Number.isFinite(s.camZ)) return;
    const grid = Core3D.fx?.grid;
    _widok.camX = s.camX; _widok.camY = s.camY; _widok.camZ = s.camZ;
    _widok.odleglosc = s.odleglosc;
    _widok.halfW = target.width * 0.5; _widok.halfH = target.height * 0.5;
    _widok.velX = s.velX; _widok.velY = s.velY; _widok.velZ = s.velZ;
    _widok.gridX = grid ? s.camX - grid.originX : 0;
    _widok.gridY = grid ? s.camY - grid.originY : 0;
    _widok.gridZ = s.camZ;
    _widok.time = this._czas;
    _widok.vis = st.vis;
    _widok.gestosc = s.gestosc;
    kopiujDoTablicy(this.uniforms, zapiszUniformyPylu(this.tune, _widok, this._data));
    mesh.visible = true;
    st.rysuje = true;
    st.predkosc = Math.sqrt(s.velX * s.velX + s.velY * s.velY + s.velZ * s.velZ);
    st.odniesienie = odlegloscOdniesienia(this.tune, s.odleglosc, st.predkosc);
    st.gestosc = s.gestosc;
  },

  /** Drobiny w kadrze ostatniej klatki (lustro CPU — narzędzia): kam = { prawo, gora, przod, fov, aspect } kamery gry. */
  wKadrze(kam) {
    if (!this._inst || !this.stats.rysuje) return { liczba: 0, suma: 0, smugaSrednia: 0, smugaMax: 0 };
    return drobinyWKadrze(this._data, this._inst.data, this._inst.count, kam, this.tune);
  },

  dispose() {
    if (this._step) Core3D.fx?.removeStep?.(this._step);
    this._step = null;
    if (this.mesh) {
      this.mesh.parent?.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
      this.mesh = null;
    }
    this._rozgrzany = false;
    this._stan.jest = false;
  }
};
