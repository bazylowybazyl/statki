// Liczby Merkurego i Luny oraz Wenus gotowe na kartę: rozpakowanie plików i tablice policzone z tabel. Bez three i bez strony, więc robi to worker (`daneRegolitu.worker.js`),
// a gdy workera nie ma (test, awaria), ten sam kod na wątku strony. Rzeźba i nachylenia idą z tego samego pliku co teren.
import { DataUtils } from 'three/src/extras/DataUtils.js';
import { poleRegolitu } from '../../game/planeta21/regolit.js';
import { BIAS } from '../../game/planeta21/rzezbaPomiaru.js';

/** Pomiar cztery razy rzadszy, średnie z kwadratów 4 × 4: tyle wystarcza kuli z daleka. Pełny wchodzi na kartę razem z terenem. */
export const MALA = { w: 2048, h: 1024 };
function malaRzezba({ wys, w }) {
  const o = new Uint16Array(MALA.w * MALA.h), n = w / MALA.w;
  for (let y = 0, k = 0; y < MALA.h; y++) for (let x = 0; x < MALA.w; x++, k++) { let s = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) s += wys[(n * y + j) * w + n * x + i]; o[k] = DataUtils.toHalfFloat(s / (n * n) - BIAS); }
  return o;
}

export const PLIKI = { wenus: { lot: 'venus/venus_lot.bin' }, merkury: { lot: 'mercury/mercury_lot.bin', cechy: 'mercury/mercury_cechy.bin' }, luna: { lot: 'moons/luna_lot.bin', cechy: 'moons/luna_cechy.bin' } };

/** `adres` — katalog `assets/planety/solar/` (bezwzględny), `profil` — profil gruntu ciała. */
export async function daneRegolitu(nazwa, adres, profil) {
  const rozpakuj = async plik => {
    const p = await fetch(adres + plik);
    if (!p.ok) throw new Error(`Dane planety ${plik} · ${p.status}`);
    if ((p.headers.get('content-type') || '').includes('text/html')) throw new Error(`Dane planety ${plik}: serwer podał stronę zamiast pliku`);
    return new Response(p.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  };
  const P = PLIKI[nazwa], siec = nazwa === 'wenus' ? import('../wenusLot/daneWenus.js').then(m => m.polaWenus())
    : nazwa === 'merkury' ? import('./daneMerkurego.js').then(m => m.polaMerkurego()) : import('./daneLuny.js').then(m => m.polaLuny());
  const [lot, cechy, T] = await Promise.all([rozpakuj(P.lot), P.cechy && rozpakuj(P.cechy), siec]);
  const pole = poleRegolitu(lot, { R: 1, szczyt: 0 }, profil), zwykla = t => t.buffer instanceof ArrayBuffer ? t : t.slice();
  return { rzezba: malaRzezba(pole.rzezba), stoki: Uint8Array.from(pole.stoki), kostka: zwykla(pole.noise), ...(cechy && { cechy: new Uint8Array(cechy), krainy: T.krainy.dane, mlode: T.mlode.dane }),
    luki: T.luki.dane, obiekty: T.obiekty.dane, ktoTrasy: T.ktoTrasy, ktoObiekt: T.ktoObiekt };
}
