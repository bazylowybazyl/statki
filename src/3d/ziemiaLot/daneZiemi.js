// Liczby Ziemi z reguł gotowe na kartę: rozpakowanie plików i pola policzone z tabel. Bez three i bez strony, więc robi to worker (`daneZiemi.worker.js`),
// a gdy workera nie ma (test, awaria), ten sam kod na wątku strony.
import { DataUtils } from 'three/src/extras/DataUtils.js';
import { rzezbaKarty } from '../../../dema/planeta-seamless/daneKarty.js';
import { rozpakujRzezbe } from '../../game/planeta21/rzezbaPomiaru.js';
import { rozpakujGory } from '../../game/planeta21/goryPomiaru.js';
import { cechyZiemi, warstwyZiemi } from '../../game/planeta21/ziemiaDane.js';
import { przeplywWOknie } from '../planetaReguly/formy.js';
import { polaPrzemyslu, poleLuny } from './przemysl.js';
import { poleProwincji } from './regulyZiemi.js';

/** Osobne płaszczyzny bajtów → RGBA. */
function zPlaszczyzn(...plaszczyzny) {
  const n = plaszczyzny[0].length, w = new Uint8Array(4 * n);
  plaszczyzny.forEach((b, k) => { for (let i = 0, j = k; i < n; i++, j += 4) w[j] = b[i]; });
  return w;
}

/** `adres` — katalog danych Ziemi (bezwzględny). Zwraca tablice typowane w kolejności tekstur zestawu. */
export async function daneZiemi(adres) {
  const rozpakuj = async plik => {
    const p = await fetch(adres + plik);
    if (!p.ok) throw new Error(`Dane Ziemi ${plik} · ${p.status}`);
    // Serwer, który nie zna pliku, oddaje stronę zamiast błędu.
    if ((p.headers.get('content-type') || '').includes('text/html')) throw new Error(`Dane Ziemi ${plik}: serwer podał stronę zamiast pliku`);
    return new Response(p.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  };
  const [rzezba, splyw, lot, gory] = await Promise.all(['earth_rzezba.bin', 'earth_splyw.bin', 'earth_lot.bin', 'earth_gory.bin'].map(rozpakuj)), p = polaPrzemyslu(), G = rozpakujGory(gory);
  const S = k => new Uint8Array(splyw, k * splyw.byteLength / 3, splyw.byteLength / 3);
  return { rzezba: rzezbaKarty(rozpakujRzezbe(rzezba).rzezba), splyw: zPlaszczyzn(S(0), S(1), S(2), przeplywWOknie(S(0))), cechy: cechyZiemi(warstwyZiemi(lot)).dane, prowincje: poleProwincji().dane,
    linie: Uint16Array.from(p.linie, DataUtils.toHalfFloat), kto: p.kto, obiekty: p.obiekty, kafleGor: G.indeks, gory: G.atlas, luna: poleLuny(p) };
}
