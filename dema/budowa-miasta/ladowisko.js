import { MAX_LAT_LADOWISKA } from '../ladowanie-cytadeli/skaner.js';

// Przenosimy tylko położenie. Po przeładowaniu to samo pole planety
// odtwarza wysokość, zasoby i pokrycie terenu w układzie miasta.
export function adresBudowy({ lon, lat }) {
  return './budowa-miasta.html#ladowisko=' + lon + ',' + lat;
}

export function odczytajLadowisko(hash) {
  const para = /^#ladowisko=([^,]+),([^,]+)$/.exec(hash);
  if (!para || !para[1].trim() || !para[2].trim()) return null;
  const lon = Number(para[1]), lat = Number(para[2]);
  return Math.abs(lon) <= Math.PI && Math.abs(lat) <= MAX_LAT_LADOWISKA ? { lon, lat } : null;
}
