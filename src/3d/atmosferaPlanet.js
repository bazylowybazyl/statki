// src/3d/atmosferaPlanet.js
//
// ATMOSFERA PLANET W TRYBIE JEDNEGO ŚWIATA (`Core3D.jedenSwiat` — tylko nowa gra `gra.html`). Zastępuje tam dawną
// poświatę ze starej gry 2D (pre-pass halo + quad `planetHaloPass`, płaska tarcza limbu `createRingAtmosphere`):
// prawdziwa BRYŁA w scenie — powłoka-kula z rozpraszaniem pojedynczym (model dema `dema/planeta-zblizenie.html`, graf
// `atmosferaPlanet.tsl.js`), dane planet `src/data/atmosferyPlanet.js`.
//   • Warstwa 0 (pass gry): przezroczysta, addytywna, test głębi bez zapisu — rysuje się PO nieprzezroczystych passa gry,
//     na wspólnej głębi passów świata. Okręt przed planetą zasłania powłokę za sobą (nie dostaje poświaty), okręt za limbem
//     dostaje mgiełkę tylko tam, gdzie promień widzenia idzie przez powietrze; ring przed kulą zasłania powłokę, ring za
//     limbem jest pod mgiełką. Znane uproszczenie: całka idzie przez CAŁĄ cięciwę powłoki, także za okrętem stojącym
//     w powietrzu (okręt przy limbie dostaje mgiełkę grubszą niż ta przed nim).
//   • Obie kamery jednym grafem: 40° (rzut równoległy ze ścięciem — kierunek promienia z macierzy rzutu) i wolna
//     (perspektywa; kamera wewnątrz powłoki — druga siatka od środka, BackSide). Promień i słońce w układzie siatki
//     liczone na CPU w double (pozycje świata 5–10 mln j. nie idą do shadera): kamera w haku passa gry (`addPassHook`),
//     słońce — `ustawSlonce` z `DirectPlanet.update`.
//   • Rozgrzewka: obie siatki × obie kamery (typ kamery w kluczu pipeline'u).
import * as THREE from 'three/webgpu';
import { Core3D } from './core3d.js';
import { createAtmosferaPlanetyMaterial, atmosferaPlanetyUniformy, ATM_PROMIEN } from './atmosferaPlanet.tsl.js';

/** Strojenie w biegu (A/B): `wlaczona` — false chowa powłoki. */
export const ATMOSFERA_TUNE = { wlaczona: true, sunInt: 1.1 };

const _zywe = new Set();
const _inv = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
let _hak = null;
let _rozgrzewka = false;

// Kierunek promienia kamery w świecie (od kamery w scenę) z macierzy rzutu: ścięcie kamery pochylonej to nie oś kamery.
export function kierunekKamery(camera, out) {
  _a.set(0, 0, -1).applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld);
  _b.set(0, 0, 1).applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld);
  return out.subVectors(_b, _a).normalize();
}
const _dir = new THREE.Vector3();

// Hak passa gry: kamera TEGO passa (40° albo wolna) → promień w układzie każdej widocznej powłoki (eksport — testy).
export function ustawKameryAtmosfer(camera) {
  if (_zywe.size === 0) return;
  camera.updateMatrixWorld();
  const ortho = camera.isOrthographicCamera === true;
  if (ortho) kierunekKamery(camera, _dir);
  for (const atm of _zywe) atm._kamera(camera, ortho);
}

export class AtmosferaPlanety {
  /** `dane` — wpis `ATMOSFERY_PLANET`. Siatki: `przod`, `wnetrze` — dodaj do grupy planety (skala R, bez obrotu). */
  constructor(dane) {
    this.dane = dane;
    this.promien = 1 + dane.grubosc;
    this.uniforms = atmosferaPlanetyUniformy(dane, ATMOSFERA_TUNE.sunInt);
    const geo = new THREE.SphereGeometry(1, 160, 80);
    this.przod = new THREE.Mesh(geo, createAtmosferaPlanetyMaterial(this.uniforms, 'przod'));
    this.wnetrze = new THREE.Mesh(geo, createAtmosferaPlanetyMaterial(this.uniforms, 'wnetrze'));
    for (const m of [this.przod, this.wnetrze]) {
      m.name = m === this.przod ? 'AtmosferaPlanety' : 'AtmosferaPlanetyWnetrze';
      m.frustumCulled = false;
      m.renderOrder = 40;
      m.layers.set(0);
    }
    this.wnetrze.visible = false;
    _zywe.add(this);
    if (!_hak) _hak = Core3D.addPassHook('ortho', ustawKameryAtmosfer);
    if (!_rozgrzewka && Core3D.warmup) {
      _rozgrzewka = true;
      const siatki = () => [..._zywe].flatMap((a) => [a.przod, a.wnetrze]);
      Core3D.warmup.add({ name: 'atmosfery planet (jeden świat): kamera 40°', objects: siatki, layer: 0, ortho: true, phase: 'loading' });
      Core3D.warmup.add({ name: 'atmosfery planet (jeden świat): wolna kamera', objects: siatki, layer: 0, ortho: false, phase: 'loading' });
    }
  }
  /** Siatki do dodania do grupy planety (po ustawieniu warstw grupy — siatki zostają na warstwie 0). */
  get siatki() { return [this.przod, this.wnetrze]; }
  /** Kierunek ku Słońcu w świecie (grupa planety bez obrotu — to też układ siatki), jasność słońca. */
  ustawSlonce(x, y, z, sunInt = ATMOSFERA_TUNE.sunInt) {
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    this.uniforms.uShSun.value.set(x / l, y / l, z / l, sunInt);
  }
  _kamera(camera, ortho) {
    const m = this.przod;
    const grupa = m.parent;
    const widoczna = ATMOSFERA_TUNE.wlaczona !== false && !!grupa && grupa.visible !== false;
    if (!widoczna) { m.visible = false; this.wnetrze.visible = false; return; }
    _inv.copy(m.matrixWorld).invert();
    const u = this.uniforms;
    if (ortho) {
      _p.copy(_dir).transformDirection(_inv);
      u.uShDir.value.copy(_p);
      u.uShCam.value.set(0, 0, 0, ATM_PROMIEN.rownolegly);
      m.visible = true; this.wnetrze.visible = false;
      return;
    }
    _p.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_inv);
    // kamera w powłoce (z zapasem na bliską płaszczyznę) — siatka od środka
    const wnetrze = _p.length() < this.promien * 1.002;
    u.uShCam.value.set(_p.x, _p.y, _p.z, wnetrze ? ATM_PROMIEN.wnetrze : ATM_PROMIEN.perspektywa);
    m.visible = !wnetrze; this.wnetrze.visible = wnetrze;
  }
  dispose() {
    _zywe.delete(this);
    this.przod.removeFromParent(); this.wnetrze.removeFromParent();
    this.przod.geometry.dispose(); this.przod.material.dispose(); this.wnetrze.material.dispose();
  }
}

/** Liczba żywych powłok (narzędzia, testy). */
export function atmosferyPlanetStats() {
  let widoczne = 0;
  for (const a of _zywe) if (a.przod.visible || a.wnetrze.visible) widoczne++;
  return { powloki: _zywe.size, widoczne };
}
