// CZĘŚCI WIEŻ (czyste, bez three): z listy wież i kul układu (`src/game/ringStocznia/wieze21.js`) powstaje lista brył do narysowania.
//
// Wieża to baszta z obiema koronami, czasem wspornik do kadłuba, kula na każdej koronie (każda w obrotowym jarzmie), kula w ścianie i cztery działka.
// Każda część ma w buforze własne miejsce (`POLA_CZESCI` liczb), które zapisuje się raz: w biegu zmieniają się tylko kąty kul w osobnym buforze.
//
// SKŁADANIE (umowa, punkt 5.1), osie modelu: +X z lotem, +Y ku kosmosowi, +Z w górę.
//   górna kula i kula w ścianie  Rz(−α) · Rx(ε)          jarzmo to samo bez podniesienia
//   dolna kula                   Ry(π) · Rz(α) · Rx(−ε)  ten sam model do góry nogami, więc trójkąty zostają licem na zewnątrz
//   baszta i wspornik            Rz(−kurs)               dolna połowa jest już w modelu
import { RODZAJE_WIEZ } from '../../game/ringStocznia/wieze21.js';

/** Rodzaj części, jak go widzi shader. */
export const CZESC = Object.freeze({ baszta: 0, konsola: 1, jarzmo: 2, kula: 3, dzialko: 4 });
export const TYPY_WIEZ = Object.freeze(['rog', 'mur', 'molo']);
/** Liczb na część (4 × vec4): [x, y, z, obrót ringu], [skala, strona (1 góra i ściana, −1 dół), numer kuli, promień kuli], [kurs, oś od krawędzi, typ, rodzaj], [droga i bok od osi baszty, krotność progów, numer budowli]. */
export const POLA_CZESCI = 16;
/** Promień kuli, na który zrobiono model [m]. Działko ma jeden model na dwie wielkości wież. */
export const PROMIEN_MODELU = Object.freeze({ 'kula-wielka': 450, 'kula-srednia': 250, 'kula-mala': 130, 'jarzmo-wielkie': 450, 'jarzmo-srednie': 250, dzialko: 90 });
const KULA = Object.freeze({ wielka: 'kula-wielka', srednia: 'kula-srednia', mala: 'kula-mala', dzialko: 'dzialko' }), JARZMO = Object.freeze({ wielka: 'jarzmo-wielkie', srednia: 'jarzmo-srednie' });
/** Mniejsza część przechodzi w prostszy model bliżej oka: jej błąd na ekranie jest wtedy taki sam jak przy wielkiej. */
export const KROTNOSC = Object.freeze({ 'baszta-rog': 1, 'baszta-mur': .85, 'baszta-molo': .6, 'konsola-mur': .7, 'konsola-port': .7, 'konsola-c03': .8, 'jarzmo-wielkie': 1, 'jarzmo-srednie': .8, 'kula-wielka': 1, 'kula-srednia': .8, 'kula-mala': .6, dzialko: .45 });
/** Wszystkie modele zestawu. */
export const MODELE_WIEZ = Object.freeze(Object.keys(KROTNOSC));
/** Najmniejsze odległości osi kul od osi baszty, z których shader liczy cienie: tabela na typ wieży (4 × vec4 na typ). */
export function tabelaTypow() {
  const w = [];
  for (const typ of TYPY_WIEZ) {
    const T = RODZAJE_WIEZ[typ], z = T.podloga + T.kula.nad, kosz = T.zarys.reduce((q, [r, h]) => (r === T.rk ? Math.min(q, h) : q), T.podloga);
    w.push([T.r, T.rk, T.podloga, kosz], [z, T.kula.R, T.zs, typ === 'molo' ? 0 : 1], T.sciana ? [T.sciana.od, T.sciana.R, T.zs, 1] : [0, 1, T.zs, 0], T.dzialka ? [T.dzialka.od, T.dzialka.katy[1], T.podloga + T.dzialka.nad, T.dzialka.R] : [0, 0, 0, 0]);
  }
  return w;
}

/**
 * Lista części: { model, wieza (numer), typ, rodzaj, s, bok, z, skala, strona, kula (numer albo −1), R, kurs, od, ds, db, f }. Uporządkowana wieżami, `zakresy[i]` = [od, do) części wieży i.
 * Część bez modelu w zestawie (`jest(model)`) wypada z listy.
 */
export function czesciWiez({ wieze, kule }, jest = () => true) {
  const czesci = [], zakresy = [];
  wieze.forEach((w, nr) => {
    const T = RODZAJE_WIEZ[w.rodzaj], typ = TYPY_WIEZ.indexOf(w.rodzaj), od0 = czesci.length, gora = w.kule.find((k) => kule[k].strona === 'gora' && kule[k].model !== 'dzialko') ?? -1;
    // Dolna kula stoi na liście zaraz za górną: z numeru górnej shader zna obie i kładzie cień właściwego klina.
    if (gora >= 0 && (kule[gora + 1]?.wieza !== w.id || kule[gora + 1].strona !== 'dol')) throw new Error(`Wieża ${w.id}: kula dolna nie stoi za górną`);
    const daj = (model, q) => { if (jest(model)) czesci.push({ model, wieza: nr, typ, s: w.s, bok: w.bok, z: 0, skala: 1, strona: 1, kula: -1, gora, R: T.kula.R, kurs: w.kurs, od: odKrawedzi(w, T), ds: 0, db: 0, f: KROTNOSC[model], ...q }); };
    daj('baszta-' + w.rodzaj, { rodzaj: CZESC.baszta }); if (w.konsola) daj('konsola-' + w.konsola, { rodzaj: CZESC.konsola });
    for (const k of w.kule) {
      const q = kule[k], m = KULA[q.model], wspolne = { s: q.s, bok: q.bok, z: q.z, strona: q.strona === 'dol' ? -1 : 1, kula: k, R: q.R, ds: q.s - w.s, db: q.bok - w.bok };
      daj(m, { ...wspolne, rodzaj: q.model === 'dzialko' ? CZESC.dzialko : CZESC.kula, skala: q.R / PROMIEN_MODELU[m] });
      const j = q.strona !== 'sciana' && JARZMO[q.model]; if (j) daj(j, { ...wspolne, rodzaj: CZESC.jarzmo, skala: q.R / PROMIEN_MODELU[j] });
    }
    zakresy.push([od0, czesci.length]);
  });
  return { czesci, zakresy };
}
/** Ile metrów przed krawędzią pokładu stoi oś wieży: krawędź i mur zasłaniają jej Słońce od strony ringu. */
const odKrawedzi = (w, T) => (w.konsola === 'port' ? 2200 : w.konsola === 'c03' ? 2750 : w.konsola === 'mur' ? T.odKrawedzi : T.naWaskim || 1e6);

/** Miejsce części `q` w buforze `d` od liczby `i`; (x0, y0) — początek siatek względem środka ringu. */
export function zapiszCzesc(d, i, q, o, x0, y0) {
  const a = o.kat - q.s / o.r, R = o.r + q.bok, obrocona = q.kula >= 0;
  d[i] = R * Math.cos(a) - x0; d[i + 1] = R * Math.sin(a) - y0; d[i + 2] = q.z; d[i + 3] = a - Math.PI / 2;
  d[i + 4] = q.skala; d[i + 5] = q.strona; d[i + 6] = obrocona ? q.kula : -2 - q.gora; d[i + 7] = q.R;
  d[i + 8] = q.kurs; d[i + 9] = q.od; d[i + 10] = q.typ; d[i + 11] = q.rodzaj;
  d[i + 12] = q.ds; d[i + 13] = q.db; d[i + 14] = q.f; d[i + 15] = q.wieza;
}

/** Punkt modelu części po złożeniu, w osiach ringu względem miejsca części: ten sam wzór co w shaderze (testy, narzędzia). α, ε [rad]. */
export function zlozPunkt(q, kat, pochyl, x, y, z) {
  const zn = q.strona, a = q.kula >= 0 ? kat : q.kurs, e = q.kula >= 0 && q.rodzaj !== CZESC.jarzmo ? zn * pochyl : 0, k = q.skala; x *= k; y *= k; z *= k;
  const y1 = y * Math.cos(e) - z * Math.sin(e), z1 = y * Math.sin(e) + z * Math.cos(e), c = Math.cos(zn * a), s = Math.sin(zn * a);
  return [zn * (x * c + y1 * s), y1 * c - x * s, zn * z1];
}
