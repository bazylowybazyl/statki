// src/3d/lodowyOlbrzym.js
//
// Lodowe olbrzymy (Neptun, Uran) na wspólnym silniku żywej atmosfery `gasGiantAtmosphere.js`: JEDEN graf powierzchni
// 'lodowy' (`lodowyOlbrzym.tsl.js`), dane planety per obiekt (tablice pasów i wirów, tekstura wiatru, mapy). Silnik pasów
// bez zmian. Ponad Jowisza i Saturna graf ma:
//   • drugą mapę: krycie wysokich chmur (`chmury`), nad głównym piętrem na prawdziwej wysokości: paralaksa, cień na
//     piętrze niżej, własny ruch włókien;
//   • detal drobniejszy niż teksel mapy (8192 px na obwodzie 60 tys. km to 7,7 km, a z wysokości strefy lotu piksel ma 0,5 km);
//   • tempo zależne od odległości oka: z bliska chmury nie pędzą przez kadr (`tempoZOdleglosci`);
//   • cień pierścieni na kuli (`pierscienie/dysk.tsl.js`), siła 0 u planety bez pierścieni.
// DWA STYLE DETALU w tym samym grafie: Neptun ma włókna z szumu 2D i osobne wysokie chmury, Uran szum 3D z rzeźbą od Słońca
// (`detalPasow.tsl.js`), włączany nastawą `detal3D`.
// Planeta: `utworzLodowegoOlbrzyma(dane, opcje)` raz na moduł, potem `new AtmosferaLodowa(olbrzym, planet, dzien, chmury)`.
import * as THREE from 'three/webgpu';
import { RenderWorld } from '../render/renderWorld.js';
import { GasGiantAtmosphere, GasGiantModel, bandRecords, buildWindTexels, createWindTexture, tableWind, vortexRecords } from './gasGiantAtmosphere.js';

export const LODOWY_PROMIEN = 25e6;      // [m] promień modelu wspólny dla grafu (Neptun 24,8, Uran 25,6 tys. km)
export const LODOWY_PASY = 48;
export const LODOWY_WIRY = 8;
export const LODOWY_WIATR = 720;
export const LODOWY_MAPA = Object.freeze([8192, 4096]);
// Plateau wirów szersze niż u Saturna: chmury przy ciemnej plamie jadą razem z nią, a sięgają 1,6 półosi od środka.
export const LODOWY_SEGMENTY = Object.freeze({ blendDeg: 0.6, minDeg: 1.8, vortexReach: 1.55, vortexPad: 0.3 });
// Czapy są stałymi grafu, wspólnymi dla obu planet; prędkość ich jąder to dane planety (`uLodCzapy`). Płn. jest duża i sztywna, bo
// czapa Urana od 63° N obraca się jak ciało sztywne (silnik trzyma sztywność do 0,6 jądra: 46° obejmuje całe 27° czapy).
export const LODOWY_CZAPY = Object.freeze({
  north: Object.freeze({ cap: 63, core: 46, blend: 2 }),
  south: Object.freeze({ cap: 74, core: 3, blend: 2.5 })
});
export const LODOWY_UNIFORMY = Object.freeze({ uLodClock: 'vec4', uLodFlow: 'vec4', uLodTurb: 'vec4', uLodPole: 'vec4',
  uLodChmury: 'vec4', uLodDetal: 'vec4', uLodCzapy: 'vec4', uPasDetal: 'vec4', uPasDetalB: 'vec4', uPierscien: 'vec4' });
export const LODOWY_DANE = Object.freeze({ pasy: 'lodowyPasy', wiry: 'lodowyWiry', wiatr: 'lodowyWiatr' });

/** Nastawy ruchu i obrazu (kopia na planetę, czytana co klatkę). */
export const LODOWY_NASTAWY = Object.freeze({
  on: 1, timeScale: 1500, period: 10, desync: 0.7, contrast: 0.45, eddy: 16, eddyFloor: 0.3, eddyScaleU: 14, eddyScaleV: 11,
  vortexSpeed: 3, poleSpeed: 1.5, refPxPerTexel: 1.5, zoomFollow: 0.75, vortexZoomFollow: 1, zoomLag: 0.4,
  cien: 0.85, relief: 1.0, detal: 0.38, erozja: 1,
  // jasność i nasycenie głównego piętra: ACES bieli barwę mapy, więc w grze piętro musi być ciemniejsze niż cel
  pietro: 0.72, nasycenie: 1.12,
  // detal 3D (`uPasDetal`, `uPasDetalB` w detalPasow.tsl.js) albo null: włókna 2D
  detal3D: null
});

export const LODOWY_MODEL_WSPOLNY = {
  radius: LODOWY_PROMIEN, bands: LODOWY_SEGMENTY, bandCap: LODOWY_PASY, vortexCap: LODOWY_WIRY, windTexels: LODOWY_WIATR,
  turbFade: [60, 10], texSize: LODOWY_MAPA, mapaZPliku: true, maxSpread: 36, poles: LODOWY_CZAPY,
  names: { bands: 'lodowyPasy', vortices: 'lodowyWiry', wind: 'lodowyWiatr' },
  keys: { clock: 'uLodClock', flow: 'uLodFlow', turb: 'uLodTurb', pole: 'uLodPole' }
};

class ModelPlanety extends GasGiantModel {
  bandArray() {
    return this._bandArray ||= { array: bandRecords(this.segments, this.bandCap, this.id).map((r) => new THREE.Vector4(...r)) };
  }
  vortexArray() {
    return this._vortexArray ||= { array: vortexRecords(this.vortices, this.vortexCap, this.segments).map((r) => new THREE.Vector4(...r)) };
  }
  windTexture() {
    const [od, ile] = LODOWY_MODEL_WSPOLNY.turbFade;
    return this._windTex ||= createWindTexture(buildWindTexels(this.windAt, LODOWY_WIATR, od, ile), LODOWY_WIATR, 'lodowyWiatr:' + this.id);
  }
}

/**
 * Model planety z danych (`src/data/neptunAtmosfera.js`): `wind` co `windStepDeg`, `wiry`, `wysokoscChmurKm`.
 * `nastawy` nadpisuje `LODOWY_NASTAWY`. `czapaPln`: szerokość, od której pasy stoją, bo wyżej obraca czapa; planeta z wysokimi
 * chmurami trzyma ją wyżej niż graf, bo jej chmury jadą z pasami. Wynik: `{ model, nastawy, wysokosc [m] }`.
 */
export function utworzLodowegoOlbrzyma(id, dane, nastawy = {}) {
  const tune = { ...LODOWY_NASTAWY, ...nastawy }, windAt = (lat) => tableWind(dane.wind, dane.windStepDeg, lat);
  const poles = { ...LODOWY_CZAPY, north: { ...LODOWY_CZAPY.north, cap: dane.czapaPln ?? 74 } };
  const model = new ModelPlanety({ id, windAt, cuts: [-90, 90], vortices: dane.wiry, ...LODOWY_MODEL_WSPOLNY, poles, tune });
  return { model, nastawy: tune, wysokosc: (dane.wysokoscChmurKm || 0) * 1000 };
}

/** Tempo 1 od wysokości 1,2 promienia, niżej maleje z odległością: chmury mijają kadr mniej więcej równie szybko. */
export const tempoZOdleglosci = (odleglosc, R) => Math.min(1, Math.max(0.004, (odleglosc / R - 1) / 1.2));

/** Zegar atmosfery lodowego olbrzyma. `chmury` to mapa krycia wysokich chmur, idzie przez `specularTexture` planety. */
export class AtmosferaLodowa extends GasGiantAtmosphere {
  constructor(olbrzym, planet, dzien, chmury = null) {
    // `isRingAnchored: true` włącza w silniku tempo z kamery (`paceFor`), tu liczone z odległości oka
    super(olbrzym.model, { uniforms: planet.uniforms, group: planet.group, isRingAnchored: true }, dzien);
    this.nastawy = olbrzym.nastawy;
    this.wysokosc = olbrzym.wysokosc;
    const u = this.uniforms;
    u.uLodChmury ||= { value: new THREE.Vector4(0, 0, 0, 0) };
    for (const k of ['uLodDetal', 'uLodCzapy', 'uPasDetal', 'uPasDetalB']) u[k] ||= { value: new THREE.Vector4(0, 0, 0, 0) };
    // bez pierścieni: siła 0, zakres poza zerem, żeby shader nie dzielił przez zero
    u.uPierscien ||= { value: new THREE.Vector4(1, 2, 0.01, 0) };
    u.pierscienTexture ||= { value: null };
    u[LODOWY_DANE.pasy] = { value: this.bands.array };
    u[LODOWY_DANE.wiry] = { value: this.vortices.array };
    u[LODOWY_DANE.wiatr] = { value: olbrzym.model.windTexture() };
    if (chmury) {
      chmury.wrapS = THREE.RepeatWrapping;
      if (chmury.image) chmury.needsUpdate = true;
      u.specularTexture.value = chmury;
    }
    this.maChmury = !!chmury;
    this.sync(0, 0);
  }

  paceFor(_zoom, R) {
    const oko = RenderWorld.camera?.position, p = this.planet.group?.position;
    if (!oko || !p) return 1;
    const dx = oko.x - p.x, dy = oko.y - p.y, dz = oko.z - p.z;
    return tempoZOdleglosci(Math.sqrt(dx * dx + dy * dy + dz * dz), R);
  }

  sync(dt, wallDt = 0) {
    super.sync(dt, wallDt);
    const N = this.nastawy, u = this.uniforms;
    if (!N) return;                      // wywołanie z konstruktora silnika
    const R = this.planet.group?.scale?.x > 1000 ? this.planet.group.scale.x : 1e7;
    u.uLodChmury.value.set(this.wysokosc / R, N.cien, N.relief, this.maChmury ? 1 : 0);
    u.uLodDetal.value.set(N.detal, N.erozja, N.pietro, N.nasycenie);
    u.uLodCzapy.value.set(this.poleOmega[0], this.poleOmega[1], N.detal3D ? 1 : 0, 0);
    if (N.detal3D) { u.uPasDetal.value.fromArray(N.detal3D.detal); u.uPasDetalB.value.fromArray(N.detal3D.detalB); }
  }
}
