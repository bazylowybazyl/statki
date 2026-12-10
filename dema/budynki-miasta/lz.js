// Budynki miasta — tryb `lz`: BUDOWLE ŁĄCZONE z kupionego generatora (kwartały z podwórkiem, landmark, megabudynki,
// centrum), wypieczone w Blenderze. Umowa `ccg-2`, katalog `dema/budynki-miasta/lz/` (tylko do odczytu). Moduł czysty
// (bez three) — spis i jego sprawdzenie; geometria, tekstury i materiał jak w próbie `ccg` (`ccg.js`: `wczytajCcg`,
// `materialCcg`; katalog z prefiksu nazwy — `katalogModelu`), podmiana w układzie — `uklad.js` (`opcje.lz`).
//
// Spis `lz/spis.json`: { umowa: 'ccg-2', modele: [{ nazwa, rodzaj, oczka: [nu, nv], rzut: [dl, gl], wysokosc,
// trojkaty }] }. Na model: `<nazwa>.glb` (geometria, węzeł `bryla__korpus`; X modelu = oś u siatki, Y = oś v; początek
// = środek rzutu płyty na gruncie), `-albedo.jpg`, `-emisja.jpg`, `-orm.jpg`, `<nazwa>.json` (`emisjaSkala` i reszta).

/** Katalogi plików (adres strony). */
export const KATALOG_LZ = '/dema/budynki-miasta/lz';
export const KATALOG_CCG = '/dema/budynki-miasta/ccg';
/** Zestaw Terra Novy z własnego generatora budynków (`tn-pz-…`, strona budowy miasta; katalog poza gitem jak `lz/`). */
export const KATALOG_TN = '/dema/budynki-miasta/tn';
/** Katalog modelu z prefiksu nazwy: `lz-…` → `lz/`, `tn-…` → `tn/`, reszta (`ccg-…`) → `ccg/`. */
export const katalogModelu = (nazwa) => {
  const n = String(nazwa);
  return n.startsWith('lz-') ? KATALOG_LZ : n.startsWith('tn-') ? KATALOG_TN : KATALOG_CCG;
};
/**
 * Rodzaje i rozmiary (oczka [u, v]) dozwolone w umowie `ccg-2`. `pierzeja` — element PIERZEI GIĘTEJ (zabudowa łukami,
 * `src/game/cityPlan/zabudowaLukow.js`): poza siatką oczek ([0, 0]), wpis ma `luk` { yF, xMin, xMax } i `klasa` n / w / h.
 */
export const RODZAJE_LZ = Object.freeze({ kwartal: ['1,1'], landmark: ['1,1'], megabudynek: ['2,1', '2,2'], centrum: ['2,2'], pierzeja: ['0,0'] });
/** Klasy wysokości elementów pierzei: n — kamienice niskie, w — wysokie (z trzonem z ekranami), h — wieże, m — megaramiona (poziom MEGA). */
export const KLASY_PIERZEI = Object.freeze(['n', 'w', 'h', 'm']);

/**
 * Sprawdza spis: { modele: [wpisy poprawne], bledy: [teksty] }. Wpis poprawny: nazwa `lz-…` (litery, cyfry, „-”),
 * rodzaj z `RODZAJE_LZ` w dozwolonym rozmiarze, rzut dodatni mieszczący się w oczkach (oczko 250 × 180 m).
 */
export function sprawdzSpisLz(spis) {
  const bledy = [];
  const modele = [];
  if (!spis || typeof spis !== 'object') return { modele, bledy: ['spis: to nie obiekt'] };
  if (spis.umowa !== 'ccg-2') bledy.push(`spis: umowa „${spis.umowa}” (oczekiwana ccg-2)`);
  if (!Array.isArray(spis.modele)) return { modele, bledy: [...bledy, 'spis: brak tablicy modele'] };
  const nazwy = new Set();
  for (const m of spis.modele) {
    const n = m?.nazwa;
    if (typeof n !== 'string' || !/^lz-[A-Za-z0-9-]+$/.test(n)) { bledy.push(`spis: zła nazwa ${JSON.stringify(n)}`); continue; }
    if (nazwy.has(n)) { bledy.push(`${n}: powtórzony`); continue; }
    const oczka = Array.isArray(m.oczka) && m.oczka.length === 2 ? m.oczka.map(Number) : null;
    const rzut = Array.isArray(m.rzut) && m.rzut.length === 2 ? m.rzut.map(Number) : null;
    if (!RODZAJE_LZ[m.rodzaj]) { bledy.push(`${n}: rodzaj „${m.rodzaj}” spoza umowy`); continue; }
    if (!oczka || !RODZAJE_LZ[m.rodzaj].includes(oczka.join(','))) { bledy.push(`${n}: oczka ${JSON.stringify(m.oczka)} nie dla rodzaju ${m.rodzaj}`); continue; }
    if (!rzut || !(rzut[0] > 0 && rzut[1] > 0)) { bledy.push(`${n}: zły rzut ${JSON.stringify(m.rzut)}`); continue; }
    if (m.rodzaj === 'pierzeja') {
      const l = m.luk;
      if (!l || !(Number(l.xMax) > Number(l.xMin)) || !Number.isFinite(Number(l.yF)) || !KLASY_PIERZEI.includes(m.klasa)) { bledy.push(`${n}: element pierzei bez poprawnego \`luk\` / \`klasa\``); continue; }
      nazwy.add(n);
      modele.push({ nazwa: n, rodzaj: m.rodzaj, oczka, rzut, wysokosc: Number(m.wysokosc) || 0, trojkaty: Number(m.trojkaty) || 0, klasa: m.klasa, luk: { yF: Number(l.yF), xMin: Number(l.xMin), xMax: Number(l.xMax) } });
      continue;
    }
    if (rzut[0] > oczka[0] * 250 || rzut[1] > oczka[1] * 180) { bledy.push(`${n}: rzut ${rzut.join(' × ')} większy niż ${oczka[0]} × ${oczka[1]} oczek`); continue; }
    nazwy.add(n);
    modele.push({ nazwa: n, rodzaj: m.rodzaj, oczka, rzut, wysokosc: Number(m.wysokosc) || 0, trojkaty: Number(m.trojkaty) || 0 });
  }
  return { modele, bledy };
}

/** Wczytuje i sprawdza `lz/spis.json` (przeglądarka). Rzuca, gdy pliku nie ma albo nie jest JSON-em. */
export async function wczytajSpisLz() {
  const odp = await fetch(`${KATALOG_LZ}/spis.json`);
  if (!odp.ok) throw new Error(`brak spisu ${KATALOG_LZ}/spis.json (HTTP ${odp.status})`);
  return sprawdzSpisLz(await odp.json());
}
