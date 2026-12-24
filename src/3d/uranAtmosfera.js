// Żywa atmosfera Urana na wspólnym grafie lodowych olbrzymów (lodowyOlbrzym.js, .tsl.js), rodzaj 'lodowy'. Dane:
// src/data/uranAtmosfera.js, wspólne z generatorem mapy (scripts/planety/uran.py). Wpięcie: planet3d.assets.js (DirectPlanet).
//
// CO SIĘ RUSZA: pasy z prędkością wiatru strefowego (na równiku pod obrót, od 20° zgodnie z nim, do 260 m/s przy 56° N), czapa płn.
// od 63° N obraca się cała jak ciało sztywne (tak zmierzono ją w latach 2012–2014), płd. płynie po okręgach wokół bieguna, trzy wiry.
// Detal drobniejszy niż mapa i rzeźba chmur od Słońca: detalPasow.tsl.js.
import { RepeatWrapping } from 'three/webgpu';
import { AtmosferaLodowa, utworzLodowegoOlbrzyma } from './lodowyOlbrzym.js';
import { URAN_ATMOSFERA as UA } from '../data/uranAtmosfera.js';

// Strojenie (window.UranAtmTune), czytane co klatkę. `vortexSpeed` i `poleSpeed` = 1: czapa jedzie tak samo szybko jak pas obok niej.
export const URAN = utworzLodowegoOlbrzyma('uran', { ...UA, wiry: UA.vortices, czapaPln: UA.poles.north.cap }, {
  timeScale: 1300, period: 12, contrast: 0.5, eddy: 16, eddyFloor: 0.2, eddyScaleU: 14, eddyScaleV: 12, vortexSpeed: 1, poleSpeed: 1,
  detal: 0, erozja: 0, pietro: 1, nasycenie: 1,
  detal3D: { detal: [0.11, 5, 0.22, 0.8], detalB: [0.80, 1.05, 0.22, 0.07] }
});
if (typeof window !== 'undefined') window.UranAtmTune = URAN.nastawy;

/** Wiatr strefowy Urana [m/s, + zgodnie z obrotem] na szerokości planetocentrycznej [°]. */
export const uranZonalWind = URAN.model.windAt;

export class UranAtmosfera extends AtmosferaLodowa {
  /** `chmury` — krycie białych chmur tylko dla lotu (okno `olbrzymy/okno.js`). Kula ma je na mapie dnia, więc jej warstwa zostaje wyłączona. */
  constructor(planet, dzien, chmury = null) {
    super(URAN, planet, dzien);
    if (chmury) { chmury.wrapS = RepeatWrapping; planet.uniforms.specularTexture.value = chmury; }
  }
}
