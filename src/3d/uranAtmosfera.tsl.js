// Barwa dnia Urana z przepływu (TSL): rodzaj 'uranus' w planet3d.assets.tsl.js. Silnik pasów wspólny z Jowiszem i Saturnem, detal
// drobniejszy niż mapa z detalPasow.tsl.js. Model i zegar: uranAtmosfera.js.
import { URAN_MODEL } from './uranAtmosfera.js';
import { barwaZDetalem, KLUCZE_DETALU } from './detalPasow.tsl.js';

export const URAN_UNIFORM_KEYS = Object.freeze({ ...URAN_MODEL.uniformKeys, ...KLUCZE_DETALU });
export const uranFlowDayColor = barwaZDetalem(URAN_MODEL);
