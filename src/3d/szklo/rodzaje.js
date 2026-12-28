// Rodzaje szkła — czyste dane (bez three): ten sam przepis TSL (`szkloTSL.js`) bierze z nich liczby dla okrętów i budynków.
//
// Szyba w modelu z Blendera (okręty): materiał z własnością `szklo` (extras GLB: nazwa rodzaju albo obiekt liczb) albo
// materiał, którego nazwa po przedrostku „… • ” zaczyna się od `szyba`. AGENT: samo słowo „szklo” w nazwie ani
// `alphaMode: BLEND` NIE robią szyby — „Mars • szklo” to malowane, nieprzezroczyste okna, a naklejki frachtowca mają BLEND.

/**
 * odcien — ile światła przechodzi na kanał (barwa szkła); przydymienie — ile dodatkowo zatrzymuje (0 — czyste, 1 — czerń);
 * sila — mnożnik odbicia; sufit — największe odbicie pod ostrym kątem; chropowatosc — szerokość odblasku;
 * tafla — o ile radianów różnią się nachyleniem sąsiednie szyby (każda odbija trochę inny kawałek nieba).
 */
export const RODZAJE_SZKLA = Object.freeze({
  // jacht „Stella Nova”: szklany dach (TN • szyba), burty (szyba_b), przydymione pasy okien (szyba_c)
  szyba: Object.freeze({ odcien: [0.90, 0.955, 0.970], przydymienie: 0.05, sila: 1.15, sufit: 0.38, chropowatosc: 0.05, tafla: 0.012 }),
  szyba_b: Object.freeze({ odcien: [0.79, 0.82, 0.87], przydymienie: 0.10, sila: 1.0, sufit: 0.42, chropowatosc: 0.05, tafla: 0.010 }),
  szyba_c: Object.freeze({ odcien: [0.62, 0.73, 0.78], przydymienie: 0.30, sila: 1.0, sufit: 0.48, chropowatosc: 0.06, tafla: 0.008 }),
  // oranżerie i hale peronów ringu: jasne tafle w stalowych ramach
  galeria: Object.freeze({ odcien: [0.88, 0.95, 0.94], przydymienie: 0.05, sila: 1.7, sufit: 0.46, chropowatosc: 0.045, tafla: 0.010 }),
  // miasto na planecie (sklepienia galerii, palmiarnia, hole): `galeria` w pełnym dniu — bardziej błękitna i z mocniejszym
  // odbiciem, bo jasne tło za szybą gasi słabe; błękitną warstwę i ramy dokłada `dema/budowa-miasta/szkloMiasta.js`
  miasto: Object.freeze({ odcien: [0.80, 0.94, 0.97], przydymienie: 0.05, sila: 2.6, sufit: 0.62, chropowatosc: 0.05, tafla: 0.014 })
});

const liczba = (v, d, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** Liczby rodzaju z brakującymi polami z `wzor` i granicami, w których przepis nie daje NaN ani mlecznej płyty. */
export function parametrySzkla(p = {}, wzor = RODZAJE_SZKLA.szyba) {
  const o = Array.isArray(p.odcien) && p.odcien.length >= 3 ? p.odcien : wzor.odcien;
  return {
    odcien: [0, 1, 2].map(i => liczba(Number(o[i]), wzor.odcien[i], 0.02, 1)),
    przydymienie: liczba(p.przydymienie, wzor.przydymienie, 0, 0.95),
    sila: liczba(p.sila, wzor.sila, 0, 4),
    sufit: liczba(p.sufit, wzor.sufit, 0.02, 1),
    chropowatosc: liczba(p.chropowatosc, wzor.chropowatosc, 0.02, 0.6),
    tafla: liczba(p.tafla, wzor.tafla, 0, 0.1)
  };
}

const poPrzedrostku = nazwa => String(nazwa ?? '').split('•').pop().trim().toLowerCase();

/** Materiał GLB (JSON: `name`, `extras`) → parametry szkła albo null, gdy to nie szyba. */
export function rodzajSzkla(material) {
  if (!material) return null;
  const x = material.extras?.szklo;
  if (x === false || x === 0) return null;
  if (typeof x === 'string' && x) return parametrySzkla(RODZAJE_SZKLA[x] ?? RODZAJE_SZKLA.szyba);
  if (x && typeof x === 'object') return parametrySzkla(x, RODZAJE_SZKLA[x.rodzaj] ?? RODZAJE_SZKLA.szyba);
  const n = poPrzedrostku(material.name);
  if (x === true || x === 1 || n.startsWith('szyba')) {
    const klucz = Object.keys(RODZAJE_SZKLA).filter(k => n.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    return parametrySzkla(RODZAJE_SZKLA[klucz] ?? RODZAJE_SZKLA.szyba);
  }
  return null;
}
