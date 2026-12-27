// Reguły planet skalistych na karcie: te same wzory co w podglądzie na procesorze (`scripts/planety/reguly/daneRegolitu.mjs`), z liczbami z plików i tabel.
// Materiał i kernel powstają z pustych tekstur, a liczby wchodzą przez `wczytaj`.
import * as TSL from 'three/tsl';
import { Data3DTexture, DataTexture, FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RGFormat, RedFormat, RepeatWrapping, Vector3 } from 'three/webgpu';
import { mapaRzezby } from '../../../dema/planeta-seamless/rzezbaTSL.js';
import { dwuliniowo, losowe, polePlanety, teksel } from '../planetaReguly/daneRegul.js';
import { SIATKI, TABLICA, WIERSZE_LUKOW } from '../planetaReguly/siecObiektow.js';
import { NACHYLENIE } from '../../game/planeta21/regolit.js';
import { PROFIL_LUNY, PROFIL_MERKUREGO } from '../../game/planeta21/profileRegolitu.js';
import { MLODE as MLODE_LUNY, R_LUNY } from './daneLuny.js';
import { MLODE as MLODE_MERKUREGO, R_MERKUREGO } from './daneMerkurego.js';
import { PROFIL_WENUS } from '../../game/planeta21/profilWenus.js';
import { R_WENUS } from '../wenusLot/daneWenus.js';
import { regulyWenus } from '../wenusLot/regulyWenus.js';
import { regulyLuny } from './regulyLuny.js';
import { regulyMerkurego } from './regulyMerkurego.js';

const { clamp, float, floor, fract, int, ivec2, ivec3, max, mix, select, texture, texture3D, textureLoad, uniform, vec2, vec4 } = TSL, W = 8192, H = 4096, MALA = { w: 2048, h: 1024 };
// Rzędy tablic zależą od liczby tras i obiektów. Są stałą shadera, więc stoją tutaj, a `wczytaj` sprawdza je z danymi.
const CIALA = {
  wenus: { R: R_WENUS, nazwa: 'Wenus', reguly: regulyWenus, profil: PROFIL_WENUS, luki: 4, obiekty: 1, indeksKafli: true },
  merkury: { R: R_MERKUREGO, nazwa: 'Merkury', reguly: regulyMerkurego, profil: PROFIL_MERKUREGO, mlodych: MLODE_MERKUREGO.length, luki: 4, obiekty: 1 },
  luna: { R: R_LUNY, nazwa: 'Luna', reguly: regulyLuny, profil: PROFIL_LUNY, mlodych: MLODE_LUNY.length, luki: 1, obiekty: 1 }
};

/** Wspólny pomiar, sieć obiektów i szum. Planeta z własnym polem cech podaje jego odczyt zamiast nachyleń regolitu. */
export function zestawRegolitu(nazwa, C = CIALA[nazwa]) {
  const { profil } = C, zwykla = { filtr: false }, liczby = { filtr: false, typ: FloatType }, pole = (co, w, h, o = zwykla) => polePlanety(`${C.nazwa} — ${co}`, w, h, o);
  const { trasy: ST, obiekty: SO } = SIATKI[nazwa];
  const cechy = C.czytajCechy ? pole('cechy gruntu', MALA.w, MALA.h) : C.mlodych && pole('poziom lawy', 1024, 512);
  const krainy = C.mlodych && pole('krainy', 512, 256), mlode = C.mlodych && pole('młode kratery', C.mlodych, 3, liczby);
  const luki = C.luki && pole('łuki tras', TABLICA.w, WIERSZE_LUKOW * C.luki, liczby), obiekty = pole('obiekty', TABLICA.w, 3 * C.obiekty, liczby);
  const ktoTrasy = C.luki && pole('trasy w pobliżu', ST.w * ST.ile / 2, ST.h), ktoObiekt = pole('obiekty w pobliżu', SO.w * SO.ile / 2, SO.h);
  const kostka = C.kostka !== false && new Data3DTexture(null, 64, 64, 64);
  if (kostka) { kostka.name = C.nazwa + ' — kostka szumu gruntu'; kostka.format = RGBAFormat; }
  const stoki = !C.czytajCechy && new DataTexture(null, MALA.w, MALA.h, RGFormat);
  if (stoki) { stoki.name = C.nazwa + ' — nachylenia'; stoki.wrapS = RepeatWrapping; }
  // PEŁNY pomiar (89 MB z mipmapami) jest wspólny z terenem i ma go tylko ciało, przy którym jest gracz (`pelny`). Bez niego w shaderze stoi pusty teksel, a kula czyta mały.
  const pelna = mapaRzezby({ w: W, h: H }, null), mala = mapaRzezby(MALA, null), pusta = new DataTexture(new Uint16Array(1), 1, 1, RedFormat, HalfFloatType); pelna.name = C.nazwa + ' — pomiar'; mala.name = C.nazwa + ' — pomiar z daleka';
  // Sposób odczytu three wybiera przy budowie z tekstury, która akurat stoi w węźle. Bez filtra tutaj pełny pomiar czytałby się skokami, a cienie gór miałyby schodki.
  pusta.magFilter = LinearFilter; pusta.minFilter = LinearMipmapLinearFilter; pusta.needsUpdate = true;
  const zPelnej = texture(pusta), maPelna = uniform(0);
  const dane = { R: C.R, indeksKafli: !!C.indeksKafli, oko: uniform(new Vector3(0, 0, 3)), gruntPodOkiem: uniform(0), slonce: profil.oslona ? null : uniform(new Vector3(0, 1, 0)), ileCienia: uniform(1), losowe, maPelna,
    wezel: (x, y) => textureLoad(zPelnej, ivec2(int(x).bitAnd(int(W - 1)), clamp(int(y), 0, H - 1))).r,
    poziom: (uv, lod) => { const L = float(lod).toVar(), q = vec2(fract(uv.x), uv.y).toVar(); return select(maPelna.greaterThan(0.5).and(L.lessThan(2)), texture(zPelnej, q, L).r, texture(mala, q, max(L.sub(2), 0)).r); },
    tekstury: [mala, stoki, cechy, krainy, mlode, luki, obiekty, ktoTrasy, ktoObiekt, kostka].filter(Boolean) };

  const bajty = v => floor(v.mul(255).add(0.5));
  /** Dwuliniowo z wartości policzonej w tekselu: kwadrat nachylenia i liczba z dwóch bajtów nie mogą się mieszać przed rozkodowaniem. */
  const zTeksela = (t, w, h, f) => { const wez = teksel(t, w, h); return uv => { const q = vec2(uv).mul(vec2(w, h)).sub(0.5).toVar(), a = floor(q).toVar(), k = q.sub(a).toVar(), z = (x, y) => f(wez(a.x.add(x), a.y.add(y)).toVar()); return mix(mix(z(0, 0), z(1, 0), k.x), mix(z(0, 1), z(1, 1), k.x), k.y); }; };
  const kto = (t, { w, h, ile }) => { const wez = teksel(t, w * ile / 2, h); return (x, y, nr) => {
    // Komórkę zawijamy przed przeliczeniem na teksel, bo na jedną przypada ich kilka.
    const kx = x.sub(floor(x.div(w)).mul(w)), pol = floor(float(nr).mul(0.5).add(0.01)).toVar(), v = bajty(wez(kx.mul(ile / 2).add(pol), y)).toVar(), para = select(float(nr).sub(pol.mul(2)).lessThan(0.5), v.xy, v.zw).toVar(); return para.x.add(para.y.mul(256)); }; };
  const tablica = (t, rzedow) => (wiersz, nr) => { const n = int(float(nr).add(0.5)).toVar(); return textureLoad(t, ivec2(n.mod(int(TABLICA.w)), n.div(int(TABLICA.w)).add(int(wiersz * rzedow)))); };
  Object.assign(dane, { profil, siatki: SIATKI[nazwa], ileMlodych: C.mlodych,
    kostka: kostka && (p => texture3D(kostka, ivec3(p).bitAnd(ivec3(63))).setSampler(false)),
    ...(C.czytajCechy ? { cechy: C.czytajCechy(TSL, teksel(cechy, MALA.w, MALA.h)) }
      : { stoki: zTeksela(stoki, MALA.w, MALA.h, v => v.xy.mul(v.xy).mul(NACHYLENIE)) }),
    ...(mlode && { cechy: zTeksela(cechy, 1024, 512, v => vec4(v.x.mul(255).add(v.y.mul(255 * 256)), v.z, v.w, 0)),
    krainy: dwuliniowo(krainy, 512, 256), mlody: (wiersz, nr) => textureLoad(mlode, ivec2(int(nr), wiersz)) }),
    ...(luki && { luk: tablica(luki, C.luki), ktoTrasy: kto(ktoTrasy, ST) }),
    obiekt: tablica(obiekty, C.obiekty), ktoObiekt: kto(ktoObiekt, SO) });
  const { grunt, noc } = C.reguly(TSL, dane);
  let wczytane = null;
  return { dane, grunt, noc, tekstury: dane.tekstury, pelna,
    // Żar żużlu (niebieski 0,005), piece (0,02), sód (0,1) i biel (0,7) z palety NOC leżą na jednej krzywej.
    zielenNocy: c => c.mul(6.3).div(c.mul(5.3).add(1)),
    /** Pełny pomiar jest na karcie (true) albo właśnie z niej schodzi (false). Kafle trzeba potem policzyć od nowa. */
    pelny(jest) { zPelnej.value = jest ? pelna : pusta; maPelna.value = Number(jest); },
    /** Liczby → karta, raz na stronę. `baza` — adres strony. */
    wczytaj: baza => wczytane ??= policz(nazwa, new URL('assets/planety/solar/', baza).href, profil).then(d => {
      if ((d.luki?.length ?? 0) !== 4 * TABLICA.w * WIERSZE_LUKOW * C.luki || d.obiekty.length !== 4 * TABLICA.w * 3 * C.obiekty) throw new Error(`${C.nazwa}: inna liczba rzędów tablic tras albo obiektów`);
      for (const [t, tab] of [[mala, d.rzezba], [stoki, d.stoki], [cechy, d.cechy], [krainy, d.krainy], [mlode, d.mlode], [luki, d.luki], [obiekty, d.obiekty], [ktoTrasy, d.ktoTrasy], [ktoObiekt, d.ktoObiekt], [kostka, d.kostka]]) if (t) { t.image.data = tab; t.needsUpdate = true; }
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
