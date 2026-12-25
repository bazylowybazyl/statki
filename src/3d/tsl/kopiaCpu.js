// src/3d/tsl/kopiaCpu.js
//
// Kopie CPU buforów storage liczonych WYŁĄCZNIE na GPU (port WebGPU, zadanie 23).
//
// `instancedArray(n, typ)` trzyma tablicę CPU tej samej wielkości co bufor GPU — three wysyła ją raz, przy
// utworzeniu bufora (mappedAtCreation), i nigdy więcej nie czyta (odczyt `getArrayBufferAsync` bierze rozmiar
// z bufora GPU, wiązania — z węzła). Bufory, które pisze tylko kernel, a czyta materiał (dym i mgławica rakiet,
// ośrodek warpa, pule efektów broni, iskry pasa), trzymały tak ~140 MB martwych tablic w pamięci strony. Tu
// tablica wraca do atrapy (ten sam typ, jeden element), gdy bufor GPU już istnieje — wzór:
// HullDamageMap._dropCpuCopy (zadanie 18-C).
//
// Warunek: CPU nie pisze do takiego bufora (żadnego `needsUpdate`) — wysyłka atrapy nadpisałaby początek
// bufora GPU. `attr.count` (liczba elementów z konstrukcji) zostaje, więc węzły storage budowane później
// (nowy wariant materiału) dostają ten sam rozmiar tablicy w WGSL.

/**
 * Oddaje kopie CPU buforów z listy (węzły `instancedArray` / storage albo same atrybuty), których bufor GPU
 * już istnieje. Zwraca liczbę buforów, które NADAL trzymają kopię (bufor GPU jeszcze nie powstał — wołaj
 * ponownie po pierwszym dispatchu / rysunku); bajty oddane w sumie — `stanKopiiCpu.oddaneBajty`.
 */
export function oddajKopieCpu(renderer, lista) {
  const backend = renderer?.backend;
  if (!backend || typeof backend.get !== 'function') return lista.length;
  let zostalo = 0;
  for (const el of lista) {
    const attr = el?.isBufferAttribute || el?.isInterleavedBuffer ? el : el?.value;
    if (!attr || !attr.array || attr.__kopiaCpuOddana === true) continue;
    let buffer = null;
    try { buffer = backend.get(attr)?.buffer || null; } catch { buffer = null; }
    if (!buffer) { zostalo++; continue; }
    const arr = attr.array;
    stanKopiiCpu.oddaneBajty += arr.byteLength;
    stanKopiiCpu.bufory++;
    attr.array = new arr.constructor(Math.max(1, attr.itemSize | 0));
    attr.__kopiaCpuOddana = true;
  }
  return zostalo;
}

/** Licznik (narzędzia pamięci, zadanie 23): ile bajtów kopii CPU oddano od startu strony. */
export const stanKopiiCpu = { oddaneBajty: 0, bufory: 0 };

// GEOMETRIE I TEKSTURY (2026-12-24). three trzyma na stronie każdą tablicę wierzchołków i każdy obraz, choć po wysłaniu na kartę
// czyta z nich tylko typ i liczbę elementów. V8 liczy je do swojego pułapu, a za nim odśmieca bez przerwy, więc nieruchome dane
// odchodzą zaraz po wysłaniu. Warunki: dane są na karcie, nikt ich później nie zmienia ani nie czyta, a geometrii nikt nie woła
// `dispose()`, żeby użyć jej znowu (three wysłałoby pustą tablicę). Po utracie karty three r183 przestaje rysować (`_isDeviceLost`) i niczego
// nie odtwarza z kopii: grę wznawia tylko przeładowanie strony, tak samo jak z kopiami.

const bufor = (a) => (a?.isInterleavedBufferAttribute ? a.data : a);
/** Zostaje pusta tablica tego samego typu: three rozpoznaje po niej format bufora i indeksu. → ile bajtów oddano. */
export function zwolnijAtrybut(renderer, atrybut) {
  const b = bufor(atrybut);
  if (!b?.array?.length || !renderer?.backend?.get?.(b)?.buffer) return 0;
  const n = b.array.byteLength;
  b.array = new b.array.constructor(0);
  return n;
}
/** Geometria o stałym kształcie: atrybuty i indeks. `zostaw` — nazwy atrybutów (albo `'index'`), które ktoś jeszcze zapisuje. */
export function zwolnijGeometrie(renderer, g, zostaw = []) {
  if (!g) return 0;
  let n = zostaw.includes('index') ? 0 : zwolnijAtrybut(renderer, g.index);
  for (const k of Object.keys(g.attributes)) if (!zostaw.includes(k)) n += zwolnijAtrybut(renderer, g.attributes[k]);
  return n;
}
/** To samo dla siatki. */
export const zwolnijSiatke = (renderer, siatka, zostaw = []) => zwolnijGeometrie(renderer, siatka?.geometry, zostaw);
/** Tekstura z danymi, która jest na karcie: wymiary zostają, bajty wszystkich poziomów odchodzą. */
export function zwolnijTeksture(renderer, t) {
  if (!t?.isTexture || !renderer?.backend?.get?.(t)?.texture) return 0;
  return bezDanych(t);
}
function bezDanych(t) {
  let n = 0;
  const baza = t.image?.data;
  if (baza) { n += baza.byteLength; t.image.data = null; }
  for (const m of t.mipmaps ?? []) if (m?.data) { if (m.data !== baza) n += m.data.byteLength; m.data = null; }
  return n;
}
/**
 * Tekstura z danymi (`DataTexture`, KTX2), która oddaje je sama, zaraz po wysłaniu na kartę. Tylko dla danych, których nikt później nie
 * czyta. Kolejna wersja z nowymi danymi (`image.data = …`, `needsUpdate`) wysyła się i oddaje tak samo.
 */
export function oddajDanePoWyslaniu(t) {
  t.onUpdate = () => { stanKopiiCpu.oddaneBajty += bezDanych(t); };
  return t;
}
/**
 * Jedna tekstura na stronę dla kilku modułów (arkusz blachy, obrazki drzew): dane odchodzą po wysłaniu, a `dispose()` jednego z modułów
 * nie zabiera jej pozostałym. Po oddaniu danych nie ma z czego jej odtworzyć, więc żyje do końca strony.
 */
export function wspolnaTekstura(t) {
  t.dispose = () => {};
  return oddajDanePoWyslaniu(t);
}
const POLA_CZESCI = [['pos', 'position'], ['nor', 'norm4'], ['kol', 'kolor'], ['uv', 'uv'], ['idx', 'index']];
/**
 * Siatka z zestawu toru albo dworców: `{ pos, nor, kol, uv, idx, atrybuty }`, gdzie `atrybuty` trzymają te same tablice. Znika to, co jest na
 * karcie. Siatka bez atrybutów służyła tylko do budowy (pule, bryły z daleka), więc oddaje wszystko. `zostaw` — pola, które procesor
 * czyta w biegu. → bajty
 */
export function zwolnijCzesc(renderer, g, zostaw = [], wyslij = false) {
  if (!g || Object.isFrozen(g)) return 0;
  const A = g.atrybuty; let n = 0;
  if (A && wyslij) wyslijGeometrie(renderer, { attributes: Object.fromEntries(Object.entries(A).filter(([k]) => k !== 'index')), index: A.index });
  for (const [pole, nazwa] of POLA_CZESCI) {
    if (!g[pole] || zostaw.includes(pole)) continue;
    if (A?.[nazwa]) { const b = zwolnijAtrybut(renderer, A[nazwa]); if (!b) continue; n += b; } else n += g[pole].byteLength ?? 0;
    g[pole] = null;
  }
  return n;
}
/** Atrybuty i indeks geometrii na kartę teraz, bez rysunku (ekran ładowania): pierwsza klatka z nią nie wysyła już nic. */
export function wyslijGeometrie(renderer, g) {
  const A = renderer?._attributes;
  if (typeof A?.update !== 'function' || !g) return false;
  // 1 — wierzchołki, 2 — indeks (`AttributeType` three r183, bez eksportu)
  for (const k of Object.keys(g.attributes)) A.update(g.attributes[k], 1);
  if (g.index) A.update(g.index, 2);
  return true;
}
