// Mapa lądu Terra Novy dla testów: ten sam plik co w grze. Import wystarcza, każdy test w tym procesie ma już ląd.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { rozpakujMape, ustawMapeLadu } from '../../src/game/ringSzeroki/mapa.js';

const plik = gunzipSync(readFileSync(new URL('../../assets/terra-nova/lad-21.bin', import.meta.url)));
export const MAPA_LADU = rozpakujMape(plik.buffer.slice(plik.byteOffset, plik.byteOffset + plik.byteLength));
ustawMapeLadu(MAPA_LADU);
