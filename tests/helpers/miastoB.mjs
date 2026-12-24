// Dane układu Palma Nova z plików repo dla testów i skryptów w Node.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const plik = (n) => readFileSync(new URL('../../assets/terra-nova/miasto-b/' + n, import.meta.url));
export const daneMiasta = (bastiony = false) => ({ dane: JSON.parse(plik('uklad.json')), mapy: new Uint8Array(gunzipSync(plik('uklad-mapy.bin'))), osiedla: JSON.parse(plik('osiedla.json')), bastiony });
/** Pole budowli do lotu (`bryly.bin`), rozpakowane bajty. */
export const bajtyBryl = () => new Uint8Array(gunzipSync(plik('bryly.bin')));
