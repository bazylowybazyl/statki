// Reguły Ziemi na karcie: te same wzory co w podglądzie na procesorze, z liczbami z plików `earth_rzezba.bin`, `earth_splyw.bin`
// i `earth_lot.bin` oraz z tabel położeń (`przemysl.js`).
import * as TSL from 'three/tsl';
import { FloatType, HalfFloatType } from 'three/webgpu';
import { DataUtils } from 'three/src/extras/DataUtils.js';
import { daneRegul, polePlanety, teksel } from '../planetaReguly/daneRegul.js';
import { SIATKA_SPLYWU } from '../planetaReguly/formy.js';
import { KTO, LINIE, OBIEKTY, polaPrzemyslu } from './przemysl.js';
import { poleProwincji, regulyZiemi } from './regulyZiemi.js';
import { cechyZiemi, warstwyZiemi } from '../../game/planeta21/ziemiaDane.js';
import { rozpakujRzezbe } from '../../game/planeta21/rzezbaPomiaru.js';
import { rzezbaKarty } from '../../../dema/planeta-seamless/daneKarty.js';

const { texture, float, floor, int, ivec2, textureLoad } = TSL, R = 6371000, KATALOG = 'assets/planety/solar/earth/';

async function rozpakuj(plik) {
  const p = await fetch(KATALOG + plik);
  if (!p.ok) throw new Error(`Dane Ziemi ${plik} · ${p.status}`);
  return new Response(p.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Osobne płaszczyzny bajtów → RGBA. */
function zPlaszczyzn(b, ile) {
  const n = b.length / ile, w = new Uint8Array(4 * n);
  for (let k = 0; k < ile; k++) for (let i = 0, j = k; i < n; i++, j += 4) w[j] = b[k * n + i];
  return w;
}

export function zestawZiemi() {
  const dane = daneRegul(R), cechy = polePlanety('Ziemia — cechy gruntu', 2048, 1024), prowincje = polePlanety('Ziemia — prowincje', 512, 256);
  const zwykla = { filtr: false }, splyw = polePlanety('Ziemia — spływ i panwie', SIATKA_SPLYWU.w, SIATKA_SPLYWU.h, zwykla), linie = polePlanety('Ziemia — drogi i rurociągi', LINIE.w, LINIE.h, { filtr: false, typ: HalfFloatType });
  const kto = polePlanety('Ziemia — miasta i kopalnie w pobliżu', KTO.w, KTO.h, zwykla), obiekty = polePlanety('Ziemia — dane miast i kopalń', OBIEKTY.w, OBIEKTY.h, { filtr: false, typ: FloatType });
  dane.tekstury.push(cechy, prowincje, splyw, linie, kto, obiekty);
  const calkowite = v => floor(v.mul(255).add(0.5)), zKto = teksel(kto, KTO.w, KTO.h), zSplywu = teksel(splyw, SIATKA_SPLYWU.w, SIATKA_SPLYWU.h);
  dane.cechy = uv => texture(cechy, uv, float(0));
  dane.prowincje = uv => texture(prowincje, uv, float(0));
  dane.splyw = (x, y) => calkowite(zSplywu(x, y));
  dane.linie = teksel(linie, LINIE.w, LINIE.h);
  dane.kto = uv => calkowite(zKto(floor(uv.x.mul(KTO.w)), floor(uv.y.mul(KTO.h))));
  dane.obiekt = (wiersz, nr) => textureLoad(obiekty, ivec2(int(nr), wiersz));
  const { grunt, noc } = regulyZiemi(TSL, dane);
  let wczytane = null;
  return { dane, grunt, noc, tekstury: dane.tekstury,
    /** Pliki → karta, raz na stronę. */
    wczytaj: () => wczytane ??= Promise.all([rozpakuj('earth_rzezba.bin'), rozpakuj('earth_lot.bin'), rozpakuj('earth_splyw.bin')]).then(([a, b, c]) => {
      const wloz = (t, d) => { t.image.data = d; t.needsUpdate = true; };
      dane.wczytaj(rzezbaKarty(rozpakujRzezbe(a).rzezba));
      wloz(cechy, cechyZiemi(warstwyZiemi(b)).dane); wloz(prowincje, poleProwincji().dane); wloz(splyw, zPlaszczyzn(new Uint8Array(c), 3));
      const p = polaPrzemyslu(); wloz(linie, Uint16Array.from(p.linie, DataUtils.toHalfFloat)); wloz(kto, p.kto); wloz(obiekty, p.obiekty);
      return dane.tekstury;
    }) };
}
