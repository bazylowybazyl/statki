// Dane z scripts/terra-nova-modele.mjs. Jeden atrybut storage vec4 na wierzchołek,
// ten sam atlas z albedo, AO i maską okien na trzech poziomach szczegółu.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three/webgpu';
import { abs, floor, fract, sign, step, vec2, vec3 } from 'three/tsl';
import { maybeGunzip } from '../../planetGen/planetGenFiles.js';
import { oddajDanePoWyslaniu } from '../../tsl/kopiaCpu.js';
import katalog from './katalog.json' with { type: 'json' };

export const TROJKATY = Object.freeze([32, 120, 1728]); // od dalekiego, na egzemplarz
export const POCZATKI = Object.freeze(TROJKATY.map((_, i) =>
  TROJKATY.slice(0, i).reduce((s, t) => s + t * 3 * katalog.length, 0)));
export const BOK_ATLASU = 2048;
export const WIERZCHOLKI = POCZATKI.at(-1) + TROJKATY.at(-1) * 3 * katalog.length;

/** TSL, w wierzchołku. Znak = zwrot normalnej. Oś (2 bity) i dwa adresy teksela
 * (2 × 11 bitów) mieszczą się bez straty w mantysie f32. Zero to dopełnienie. */
export function odpakujTN(w) {
  const q = abs(w).sub(1).toVar();
  const p = q.div(BOK_ATLASU * BOK_ATLASU).toVar();
  const os = floor(p);
  const normalna = step(abs(vec3(0, 1, 2).sub(os)), 0.5).mul(sign(w));
  const uv = fract(vec2(q.div(BOK_ATLASU), floor(q.div(BOK_ATLASU)).div(BOK_ATLASU))).add(0.5 / BOK_ATLASU);
  return { normalna, uv };
}

let wspolne = null;
/** Jeden wypiek na stronę: miasto ringu i osady na lądzie biorą te same modele i ten sam atlas. */
export const wczytajModele = () => wspolne ??= wczytaj();
async function wczytaj() {
  const odp = await fetch(new URL('../../../../assets/terra-nova/tn2.bin', import.meta.url));
  if (!odp.ok) throw new Error(`Terra Nova: brak wypieku TN2 (HTTP ${odp.status})`);
  const plik = await maybeGunzip(new Uint8Array(await odp.arrayBuffer()));
  const rozmiar = WIERZCHOLKI * 16;
  if (plik.byteLength !== rozmiar + BOK_ATLASU ** 2 * 4) throw new Error('Terra Nova: niezgodny wypiek TN2');
  // kopia: widok trzymałby cały plik razem z pikselami atlasu, które odchodzą po wysłaniu na kartę
  const dane = new Float32Array(plik.buffer, plik.byteOffset, WIERZCHOLKI * 4).slice();
  const atlas = new DataTexture(plik.subarray(rozmiar), BOK_ATLASU, BOK_ATLASU);
  atlas.name = 'Terra Nova · dachy i fasady TN2';
  atlas.colorSpace = SRGBColorSpace;
  atlas.magFilter = LinearFilter;
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  oddajDanePoWyslaniu(atlas);
  return { dane, atlas };
}
