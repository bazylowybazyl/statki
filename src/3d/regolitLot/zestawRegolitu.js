// Reguły Merkurego i Luny na karcie: te same wzory co w podglądzie na procesorze (`scripts/planety/reguly/daneRegolitu.mjs`), z liczbami z plików i tabel.
// Materiał i kernel powstają z pustych tekstur, a liczby wchodzą przez `wczytaj`.
import * as TSL from 'three/tsl';
import { Data3DTexture, FloatType, RGBAFormat } from 'three/webgpu';
import { daneRegul, dwuliniowo, polePlanety, teksel } from '../planetaReguly/daneRegul.js';
import { SIATKA_OBIEKTOW, SIATKA_TRAS, TABLICA, WIERSZE_LUKOW } from '../planetaReguly/siecObiektow.js';
import { NACHYLENIE } from '../../game/planeta21/regolit.js';
import { PROFIL_LUNY, PROFIL_MERKUREGO } from '../../game/planeta21/profileRegolitu.js';
import { MLODE as MLODE_LUNY, R_LUNY } from './daneLuny.js';
import { MLODE as MLODE_MERKUREGO, R_MERKUREGO } from './daneMerkurego.js';
import { regulyLuny } from './regulyLuny.js';
import { regulyMerkurego } from './regulyMerkurego.js';

const { float, floor, int, ivec2, ivec3, mix, select, texture3D, textureLoad, vec2, vec4 } = TSL;
// Rzędy tablic zależą od liczby tras i obiektów. Są stałą shadera, więc stoją tutaj, a `wczytaj` sprawdza je z danymi.
const CIALA = {
  merkury: { R: R_MERKUREGO, nazwa: 'Merkury', reguly: regulyMerkurego, profil: PROFIL_MERKUREGO, mlodych: MLODE_MERKUREGO.length, luki: 4, obiekty: 1 },
  luna: { R: R_LUNY, nazwa: 'Luna', reguly: regulyLuny, profil: PROFIL_LUNY, mlodych: MLODE_LUNY.length, luki: 1, obiekty: 1 }
};

export function zestawRegolitu(nazwa) {
  const C = CIALA[nazwa], { profil } = C, zwykla = { filtr: false }, liczby = { filtr: false, typ: FloatType }, pole = (co, w, h, o = zwykla) => polePlanety(`${C.nazwa} — ${co}`, w, h, o);
  const dane = daneRegul(C.R), stoki = pole('nachylenia', 2048, 1024), cechy = pole('poziom lawy', 1024, 512), krainy = pole('krainy', 512, 256), mlode = pole('młode kratery', C.mlodych, 3, liczby);
  const luki = pole('łuki tras', TABLICA.w, WIERSZE_LUKOW * C.luki, liczby), obiekty = pole('obiekty', TABLICA.w, 3 * C.obiekty, liczby);
  const ktoTrasy = pole('trasy w pobliżu', SIATKA_TRAS.w * SIATKA_TRAS.ile / 2, SIATKA_TRAS.h), ktoObiekt = pole('obiekty w pobliżu', SIATKA_OBIEKTOW.w * SIATKA_OBIEKTOW.ile / 2, SIATKA_OBIEKTOW.h);
  const kostka = new Data3DTexture(null, 64, 64, 64); kostka.name = C.nazwa + ' — kostka szumu gruntu'; kostka.format = RGBAFormat;
  dane.tekstury.push(stoki, cechy, krainy, mlode, luki, obiekty, ktoTrasy, ktoObiekt, kostka);

  const bajty = v => floor(v.mul(255).add(0.5));
  /** Dwuliniowo z wartości policzonej w tekselu: kwadrat nachylenia i liczba z dwóch bajtów nie mogą się mieszać przed rozkodowaniem. */
  const zTeksela = (t, w, h, f) => { const wez = teksel(t, w, h); return uv => { const q = vec2(uv).mul(vec2(w, h)).sub(0.5).toVar(), a = floor(q).toVar(), k = q.sub(a).toVar(), z = (x, y) => f(wez(a.x.add(x), a.y.add(y)).toVar()); return mix(mix(z(0, 0), z(1, 0), k.x), mix(z(0, 1), z(1, 1), k.x), k.y); }; };
  const kto = (t, { w, h, ile }) => { const wez = teksel(t, w * ile / 2, h); return (x, y, nr) => {
    // Komórkę zawijamy przed przeliczeniem na teksel, bo na jedną przypada ich kilka.
    const kx = x.sub(floor(x.div(w)).mul(w)), pol = floor(float(nr).mul(0.5).add(0.01)).toVar(), v = bajty(wez(kx.mul(ile / 2).add(pol), y)).toVar(), para = select(float(nr).sub(pol.mul(2)).lessThan(0.5), v.xy, v.zw).toVar(); return para.x.add(para.y.mul(256)); }; };
  const tablica = (t, rzedow) => (wiersz, nr) => { const n = int(float(nr).add(0.5)).toVar(); return textureLoad(t, ivec2(n.mod(int(TABLICA.w)), n.div(int(TABLICA.w)).add(int(wiersz * rzedow)))); };
  Object.assign(dane, { profil, ileMlodych: C.mlodych,
    kostka: p => texture3D(kostka, ivec3(p).bitAnd(ivec3(63))).setSampler(false),
    stoki: zTeksela(stoki, 2048, 1024, v => v.xy.mul(v.xy).mul(NACHYLENIE)),
    cechy: zTeksela(cechy, 1024, 512, v => vec4(v.x.mul(255).add(v.y.mul(255 * 256)), v.z, v.w, 0)),
    krainy: dwuliniowo(krainy, 512, 256), mlody: (wiersz, nr) => textureLoad(mlode, ivec2(int(nr), wiersz)),
    luk: tablica(luki, C.luki), obiekt: tablica(obiekty, C.obiekty), ktoTrasy: kto(ktoTrasy, SIATKA_TRAS), ktoObiekt: kto(ktoObiekt, SIATKA_OBIEKTOW) });
  const { grunt, noc } = C.reguly(TSL, dane);
  let wczytane = null;
  return { dane, grunt, noc, tekstury: dane.tekstury,
    /** Liczby → karta, raz na stronę. `baza` — adres strony. */
    wczytaj: baza => wczytane ??= policz(nazwa, new URL('assets/planety/solar/', baza).href, profil).then(d => {
      if (d.luki.length !== 4 * TABLICA.w * WIERSZE_LUKOW * C.luki || d.obiekty.length !== 4 * TABLICA.w * 3 * C.obiekty) throw new Error(`${C.nazwa}: inna liczba rzędów tablic tras albo obiektów`);
      const zRG = new Uint8Array(2 * d.stoki.length); for (let i = 0, j = 0; i < d.stoki.length; i += 2, j += 4) { zRG[j] = d.stoki[i]; zRG[j + 1] = d.stoki[i + 1]; }
      dane.wczytaj(d.rzezba);
      for (const [t, tab] of [[stoki, zRG], [cechy, d.cechy], [krainy, d.krainy], [mlode, d.mlode], [luki, d.luki], [obiekty, d.obiekty], [ktoTrasy, d.ktoTrasy], [ktoObiekt, d.ktoObiekt], [kostka, d.kostka]]) { t.image.data = tab; t.needsUpdate = true; }
      return dane.tekstury;
    }) };
}

/** Worker, a gdy nie wstanie, ten sam rachunek tutaj. */
function policz(nazwa, adres, profil) {
  return new Promise((ok, zle) => {
    const w = new Worker(new URL('./daneRegolitu.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => { w.terminate(); data.d ? ok(data.d) : zle(new Error(data.blad)); };
    w.onerror = e => { w.terminate(); console.warn('Dane planety: worker nie wstał, liczy strona.', e.message); import('./daneRegolitu.js').then(m => m.daneRegolitu(nazwa, adres, profil)).then(ok, zle); };
    w.postMessage({ nazwa, adres, profil });
  });
}
