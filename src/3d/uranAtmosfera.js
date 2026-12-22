// Żywa atmosfera Urana na wspólnym silniku pasów (gasGiantAtmosphere.js), model i zegar. Dane: src/data/uranAtmosfera.js, wspólne
// z generatorem mapy (scripts/planety/uran.py). Wpięcie: planet3d.assets.js (DirectPlanet, rodzaj grafu 'uranus').
//
// CO SIĘ RUSZA: pasy z prędkością wiatru strefowego (na równiku pod obrót, od 20° zgodnie z nim, do 260 m/s przy 56° N), czapa płn.
// od 63° N obraca się cała jak ciało sztywne (tak zmierzono ją w latach 2012–2014), płd. płynie po okręgach wokół bieguna, trzy wiry.
// Detal drobniejszy niż mapa: detalPasow.tsl.js. Tempo maleje z wysokością kamery: tempoPasow.js.
import { Vector4 } from 'three/webgpu';
import { GasGiantModel, profileMinima, tableWind } from './gasGiantAtmosphere.js';
import { AtmosferaZTempem } from './tempoPasow.js';
import { URAN_ATMOSFERA as UA } from '../data/uranAtmosfera.js';

export const URAN_VORTEX_CAP = 4;
export const URAN_BAND_CAP = 40;
export const URAN_MAX_SPREAD = 32;

/** Wiatr strefowy Urana [m/s, + zgodnie z obrotem] na szerokości planetocentrycznej [°]. */
export const uranZonalWind = (latDeg) => tableWind(UA.wind, UA.windStepDeg, latDeg);

export const URAN_POLES = Object.freeze({
  north: Object.freeze({ cap: UA.poles.north.cap, core: UA.poles.north.core, blend: 2.0 }),
  south: Object.freeze({ cap: UA.poles.south.cap, core: UA.poles.south.core, blend: 1.8 })
});

// Strojenie (window.UranAtmTune), czytane co klatkę. `vortexSpeed` i `poleSpeed` = 1: czapa jedzie tak samo szybko jak pas obok niej.
// detal / detalB — `uPasDetal`, `uPasDetalB` (detalPasow.tsl.js).
export const URAN_ATM_TUNE = {
  on: 1,
  timeScale: 2000,
  period: 12,
  desync: 0.7,
  contrast: 0.5,
  eddy: 16,
  eddyFloor: 0.2,
  eddyScaleU: 14,
  eddyScaleV: 12,
  vortexSpeed: 1,
  poleSpeed: 1,
  refPxPerTexel: 1.5,
  zoomFollow: 1,
  vortexZoomFollow: 1,
  zoomLag: 0.4,
  detal: [0.085, 6, 0.10, 0.72],
  detalB: [0.80, 1.05, 0.12, 0.05]
};
if (typeof window !== 'undefined') window.UranAtmTune = URAN_ATM_TUNE;

export const URAN_MODEL = new GasGiantModel({
  id: 'uranAtmosfera',
  radius: UA.radiusEqKm * 1000,
  windAt: uranZonalWind,
  cuts: [-90, ...profileMinima(uranZonalWind), 90],
  maxSpread: URAN_MAX_SPREAD,
  vortices: UA.vortices,
  bands: { blendDeg: 0.8, minDeg: 2.0, vortexReach: 1.3, vortexPad: 0.3 },
  bandCap: URAN_BAND_CAP,
  vortexCap: URAN_VORTEX_CAP,
  windTexels: 720,
  turbFade: [58, 10],
  texSize: [8192, 4096],
  names: { bands: 'uranPasy', vortices: 'uranWiry', wind: 'uranWiatr' },
  keys: { clock: 'uUraZegar', flow: 'uUraPrzeplyw', turb: 'uUraTurb', pole: 'uUraCzapy' },
  tune: URAN_ATM_TUNE,
  poles: URAN_POLES
});

/** Zegar i strojenie atmosfery Urana (DirectPlanet._spin → step()). */
export class UranAtmosfera extends AtmosferaZTempem {
  constructor(planet, dayTexture) {
    super(URAN_MODEL, planet, dayTexture);
    for (const k of ['uPasDetal', 'uPasDetalB']) this.uniforms[k] ??= { value: new Vector4(0, 0, 0, 0) };
    this._detal();
  }

  step() { super.step(); this._detal(); }

  _detal() {
    this.uniforms.uPasDetal.value.fromArray(URAN_ATM_TUNE.detal);
    this.uniforms.uPasDetalB.value.fromArray(URAN_ATM_TUNE.detalB);
  }
}
