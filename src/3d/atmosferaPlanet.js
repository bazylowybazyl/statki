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
//   • Jedna kamera gry — perspektywa Core3D (`free3d`, poza zablokowana i wolna). Kamera wewnątrz powłoki albo bliżej jej
//     niż 2 × near (near = 10% odległości oka od celu — przód powłoki byłby przecięty: dziura w atmosferze) — druga siatka
//     od środka (BackSide). Jej tył leży za kulą planety, więc nad gruntem mgiełkę daje wtedy sam graf powierzchni w pełnej
//     barwie (`mgielka`: ×0,6 przy powłoce z zewnątrz, ×1 od środka). Promień i słońce w układzie siatki liczone na CPU
//     w double (pozycje świata 5–10 mln j. nie idą do shadera): kamera w haku passa gry (`addPassHook`), słońce —
//     `ustawSlonce` z `DirectPlanet.update`. Kamera ortho (inne strony) — powłoki schowane.
//   • Rozgrzewka: obie siatki, kamera perspektywy.
import * as THREE from 'three/webgpu';
import { Core3D } from './core3d.js';
import { createAtmosferaPlanetyMaterial, atmosferaPlanetyUniformy, ATM_PROMIEN } from './atmosferaPlanet.tsl.js';

/** Strojenie w biegu (A/B): `wlaczona` — false chowa powłoki. */
export const ATMOSFERA_TUNE = { wlaczona: true, sunInt: 1.1 };

const _zywe = new Set();
const _inv = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
let _hak = null;
let _rozgrzewka = false;
/** Zapas bliskiej płaszczyzny: kamera bliżej powłoki niż ZAPAS_NEAR × near → siatka od środka. */
export const ZAPAS_NEAR = 2;

// Hak passa gry: kamera TEGO passa → promień w układzie każdej widocznej powłoki (eksport — testy).
export function ustawKameryAtmosfer(camera) {
  if (_zywe.size === 0) return;
  camera.updateMatrixWorld();
  for (const atm of _zywe) atm._kamera(camera);
}

export class AtmosferaPlanety {
  /**
   * `dane` — wpis `ATMOSFERY_PLANET`. Siatki: `przod`, `wnetrze` — dodaj do grupy planety (skala R, bez obrotu).
   * `mgielka` — { u: uniform `uHazeColor` grafu powierzchni (obiekt { value: Vector3 }), mnoznik } albo null: przy powłoce
   * z zewnątrz barwa mgiełki × mnoznik (część rozpraszania liczy powłoka), od środka — pełna.
   */
  constructor(dane, mgielka = null) {
    this.dane = dane;
    this.mgielka = mgielka && mgielka.u ? { u: mgielka.u, baza: mgielka.u.value.clone(), mnoznik: mgielka.mnoznik ?? 0.6, stan: -1 } : null;
    this._mgielka(0);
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
      // Rozmycie ruchu liczy się z gotowej tarczy: powłoka dołożona po nim rozjaśniała planetę także pod smugami bliskich rzeczy.
      m.userData.rozmycieZeSwiatem = true;
    }
    this.wnetrze.visible = false;
    _zywe.add(this);
    if (!_hak) _hak = Core3D.addPassHook('ortho', ustawKameryAtmosfer);
    if (!_rozgrzewka && Core3D.warmup) {
      _rozgrzewka = true;
      const siatki = () => [..._zywe].flatMap((a) => [a.przod, a.wnetrze]);
      Core3D.warmup.add({ name: 'atmosfery planet (jeden świat)', objects: siatki, layer: 0, ortho: false, phase: 'loading' });
    }
  }
  /** Siatki do dodania do grupy planety (po ustawieniu warstw grupy — siatki zostają na warstwie 0). */
  get siatki() { return [this.przod, this.wnetrze]; }
  /** Kierunek ku Słońcu w świecie (grupa planety bez obrotu — to też układ siatki), jasność słońca. */
  ustawSlonce(x, y, z, sunInt = ATMOSFERA_TUNE.sunInt) {
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    this.uniforms.uShSun.value.set(x / l, y / l, z / l, sunInt);
  }
  // barwa mgiełki grafu powierzchni: 0 — powłoka z zewnątrz (× mnoznik), 1 — od środka (pełna)
  _mgielka(stan) {
    const g = this.mgielka;
    if (!g || g.stan === stan) return;
    g.stan = stan;
    g.u.value.copy(g.baza);
    if (stan === 0) g.u.value.multiplyScalar(g.mnoznik);
  }
  _kamera(camera) {
    const m = this.przod;
    const grupa = m.parent;
    const widoczna = ATMOSFERA_TUNE.wlaczona !== false && !!grupa && grupa.visible !== false && camera.isPerspectiveCamera === true;
    if (!widoczna) { m.visible = false; this.wnetrze.visible = false; this._mgielka(1); return; }
    _inv.copy(m.matrixWorld).invert();
    _p.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_inv);
    // kamera w powłoce albo bliżej niż ZAPAS_NEAR × near (bliska płaszczyzna przecięłaby przód powłoki) — siatka od środka
    const skala = _s.setFromMatrixScale(m.matrixWorld).x || 1;
    const wnetrze = (_p.length() - this.promien) * skala < ZAPAS_NEAR * camera.near;
    this.uniforms.uShCam.value.set(_p.x, _p.y, _p.z, wnetrze ? ATM_PROMIEN.wnetrze : ATM_PROMIEN.zewnatrz);
    m.visible = !wnetrze; this.wnetrze.visible = wnetrze;
    this._mgielka(wnetrze ? 1 : 0);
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
