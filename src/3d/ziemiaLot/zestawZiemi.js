// Reguły Ziemi na karcie: te same wzory co w podglądzie na procesorze, z liczbami z plików `earth_rzezba.bin`, `earth_splyw.bin`
// i `earth_lot.bin` oraz z tabel położeń (`przemysl.js`).
import * as TSL from 'three/tsl';
import { FloatType, HalfFloatType } from 'three/webgpu';
import { daneRegul, polePlanety, teksel } from '../planetaReguly/daneRegul.js';
import { SIATKA_SPLYWU } from '../planetaReguly/formy.js';
import { KTO, LINIE, OBIEKTY } from './przemysl.js';
import { daneZiemi } from './daneZiemi.js';
import { regulyZiemi } from './regulyZiemi.js';

const { texture, float, floor, int, ivec2, textureLoad } = TSL, R = 6371000, KATALOG = 'assets/planety/solar/earth/';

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
    /** Liczby → karta, raz na stronę. Rozpakowanie i tabele liczy worker, bo na wątku strony to ponad sekunda. `baza` — adres strony. */
    wczytaj: baza => wczytane ??= policz(new URL(KATALOG, baza).href).then(d => {
      dane.wczytaj(d.rzezba);
      for (const [t, tablica] of [[cechy, d.cechy], [prowincje, d.prowincje], [splyw, d.splyw], [linie, d.linie], [kto, d.kto], [obiekty, d.obiekty]]) { t.image.data = tablica; t.needsUpdate = true; }
      return dane.tekstury;
    }) };
}

/** Worker, a gdy nie wstanie, ten sam rachunek tutaj. */
function policz(adres) {
  return new Promise((ok, zle) => {
    const w = new Worker(new URL('./daneZiemi.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => { w.terminate(); data.d ? ok(data.d) : zle(new Error(data.blad)); };
    w.onerror = e => { w.terminate(); console.warn('Dane Ziemi: worker nie wstał, liczy strona.', e.message); daneZiemi(adres).then(ok, zle); };
    w.postMessage({ adres });
  });
}
