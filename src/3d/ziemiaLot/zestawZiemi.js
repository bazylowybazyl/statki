// Reguły Ziemi na karcie: te same wzory co w podglądzie na procesorze, z liczbami z plików `earth_rzezba.bin`, `earth_splyw.bin`
// i `earth_lot.bin` oraz z tabel położeń (`przemysl.js`).
import * as TSL from 'three/tsl';
import { DataTexture, FloatType, HalfFloatType, RedFormat } from 'three/webgpu';
import { daneRegul, dwuliniowo, polePlanety, teksel } from '../planetaReguly/daneRegul.js';
import { SIATKA_SPLYWU } from '../planetaReguly/formy.js';
import { GORY } from '../../game/planeta21/goryPomiaru.js';
import { KTO, LINIE, LUNA, OBIEKTY } from './przemysl.js';
import { daneZiemi } from './daneZiemi.js';
import { regulyZiemi } from './regulyZiemi.js';

const { atan, float, floor, fract, int, ivec2, length, texture, textureLoad, vec2 } = TSL, R = 6371000, KATALOG = 'assets/planety/solar/earth/';

export function zestawZiemi() {
  const zwykla = { filtr: false }, dane = daneRegul(R), cechy = polePlanety('Ziemia — cechy gruntu', 2048, 1024, zwykla), prowincje = polePlanety('Ziemia — prowincje', 512, 256, zwykla);
  const splyw = polePlanety('Ziemia — spływ i panwie', SIATKA_SPLYWU.w, SIATKA_SPLYWU.h, zwykla), linie = polePlanety('Ziemia — drogi i rurociągi', LINIE.w, LINIE.h, { filtr: false, typ: HalfFloatType });
  const kto = polePlanety('Ziemia — miasta i kopalnie w pobliżu', KTO.w, KTO.h, zwykla), obiekty = polePlanety('Ziemia — dane miast i kopalń', OBIEKTY.w, OBIEKTY.h, { filtr: false, typ: FloatType });
  // Góry co 2 km: indeks kafli i atlas po bajcie na komórkę. Rozmiar atlasu zna dopiero plik, a shader pyta tylko o liczbę kafli w rzędzie.
  const kafleGor = polePlanety('Ziemia — indeks gór', GORY.tw, GORY.th, zwykla), gory = new DataTexture(null, 1, 1, RedFormat);
  gory.name = 'Ziemia — góry z pomiaru';
  const mapaLuny = polePlanety('Ziemia — łuna miast', LUNA.w, LUNA.h);
  dane.tekstury.push(cechy, prowincje, splyw, linie, kto, obiekty, kafleGor, gory, mapaLuny);
  const calkowite = v => floor(v.mul(255).add(0.5)), zKto = teksel(kto, KTO.w, KTO.h), zSplywu = teksel(splyw, SIATKA_SPLYWU.w, SIATKA_SPLYWU.h);
  dane.cechy = dwuliniowo(cechy, 2048, 1024);
  dane.prowincje = dwuliniowo(prowincje, 512, 256);
  dane.splyw = (x, y) => calkowite(zSplywu(x, y));
  dane.linie = teksel(linie, LINIE.w, LINIE.h);
  dane.kto = uv => calkowite(zKto(floor(uv.x.mul(KTO.w)), floor(uv.y.mul(KTO.h))));
  const zKafla = teksel(kafleGor, GORY.tw, GORY.th);
  dane.kafliGor = Math.floor(8192 / GORY.bok); dane.kafelGor = (x, y) => calkowite(zKafla(x, y)); dane.gora = (x, y) => textureLoad(gory, ivec2(int(x), int(y))).r.mul(255);
  dane.obiekt = (wiersz, nr) => textureLoad(obiekty, ivec2(int(nr), wiersz));
  const { grunt, noc } = regulyZiemi(TSL, dane);
  let wczytane = null;
  /** Blask miast 0…1 nad punktem kuli: podświetla od spodu nocne chmury. */
  const luna = d => texture(mapaLuny, vec2(fract(atan(d.z, d.x.negate().add(1e-12)).div(2 * Math.PI)), atan(d.y, length(d.xz)).div(Math.PI).add(0.5)), float(0)).r;
  return { dane, grunt, noc, luna, tekstury: dane.tekstury, gory: { indeks: kafleGor, atlas: gory, wRzedzie: dane.kafliGor },
    /** Liczby → karta, raz na stronę. Rozpakowanie i tabele liczy worker, bo na wątku strony to ponad sekunda. `baza` — adres strony. */
    wczytaj: baza => wczytane ??= policz(new URL(KATALOG, baza).href).then(d => {
      dane.wczytaj(d.rzezba);
      for (const [t, tablica] of [[cechy, d.cechy], [prowincje, d.prowincje], [splyw, d.splyw], [linie, d.linie], [kto, d.kto], [obiekty, d.obiekty], [kafleGor, d.kafleGor], [mapaLuny, d.luna]]) { t.image.data = tablica; t.needsUpdate = true; }
      if (d.gory.length % (dane.kafliGor * GORY.bok)) throw new Error('Góry Ziemi: inny układ atlasu');
      Object.assign(gory.image, { data: d.gory, width: dane.kafliGor * GORY.bok, height: d.gory.length / dane.kafliGor / GORY.bok }); gory.needsUpdate = true;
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
