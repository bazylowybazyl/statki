// Dane planety z pliku i praca na nich poza wątkiem strony.
import { sharedMemoryAvailable, sharedTypedArray } from '../../game/sharedTyped.js';

/** Plik spod adresu względem strony gry (worker ma własny adres, więc dostaje bazę w `self.BAZA_STRONY`), po gzipie. */
export async function rozpakuj(adres, opis) {
  const plik = await fetch(new URL(adres, globalThis.BAZA_STRONY ?? document.baseURI));
  if (!plik.ok) throw new Error(opis + ' · ' + plik.status);
  return new Response(plik.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Tablice pola w pamięci dzielonej: obraz i fizyka czytają te same dane bez kopii (Mars to ok. 200 MB). */
export function udostepnij(p) {
  if (!sharedMemoryAvailable()) return p;
  const wspolna = (a) => {
    if (!ArrayBuffer.isView(a) || a.buffer instanceof SharedArrayBuffer) return a;
    const b = sharedTypedArray(a.constructor, a.length);
    b.set(a);
    return b;
  };
  for (const k in p) p[k] = wspolna(p[k]);
  if (p.rzezba) p.rzezba = { ...p.rzezba, wys: wspolna(p.rzezba.wys) };
  if (p.gory) p.gory = { ...p.gory, indeks: wspolna(p.gory.indeks), atlas: wspolna(p.gory.atlas) };
  return p;
}

/** Bufory do oddania bez kopii (te spoza pamięci dzielonej). */
export function buforyDoOddania(...obiekty) {
  const w = new Set();
  const zbierz = (o) => { for (const v of Object.values(o ?? {})) {
    if (ArrayBuffer.isView(v)) { if (v.buffer instanceof ArrayBuffer) w.add(v.buffer); } else if (v && Object.getPrototypeOf(v) === Object.prototype) zbierz(v);
  } };
  obiekty.forEach(zbierz);
  return [...w];
}
