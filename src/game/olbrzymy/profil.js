// PROFIL GAZOWEGO OLBRZYMA (moduł czysty: bez three, DOM i okna). Jeden plik na planetę w `profile/`, same liczby.
// Scena chmur (`src/3d/olbrzymy/`) ma jeden graf dla wszystkich olbrzymów, więc każda różnica między nimi jest polem tutaj.
// Długości w kilometrach, wysokości od poziomu 1 bara (R planety), w górę dodatnie. Barwy liniowe.
//
//   przeplyw   klucz w `src/3d/olbrzymy/przeplywy.js`: skąd scena bierze barwę mapy razem z ruchem pasów i wirów
//   pokrywa    najwyższe chmury, te widoczne z orbity. Barwę i miejsce plam mają z mapy, wysokość z jej jasności
//     jasnosc    [ciemna, jasna] luminancja mapy, między którymi pokrywa podnosi się od niskiej do wysokiej
//     wierzch    [niska, wysoka] wysokość wierzchu
//     grubosc    [niska, wysoka]
//     gestosc    ile światła ginie na kilometr
//     krycie     [luminancja bez chmur, luminancja pełnej pokrywy, falowanie progu]: prześwity w najciemniejszych miejscach
//     kleby      [duże, małe] wysokość kłębów, `spokoj` ich udział tam, gdzie wiatr jest równy
//     rzednie    0–1: o ile rzadsza jest pokrywa tam, gdzie ma mniej niż 4,5 km. Przy 0 brzeg prześwitu jest ostry
//     skale      [duże, małe] okres wzoru kłębów
//     warp       [duży, mały] o ile wiry i włókna przesuwają brzegi pasów na mapie
//   pietra     dwa niższe piętra (mniej: drugie z `krycie: 0`): wierzch, spod, faluje, krycie 0–1, gestosc, barwa,
//              zMapy 0–1 ile barwy bierze z mapy, skala okres skupisk
//   wysokie    osobne, wysokie chmury z mapy krycia planety (wiersz z `chmury: true` w `przeplywy.js`): wierzch, spod, krycie 0–1
//              (mnożnik mapy, 0 wyłącza piętro), gestosc, barwa, klebiaste 0 włóknista płyta (Neptun) albo 1 kłęby (Uran)
//   wiry       wypukłość wirów przepływu: kopula (środek wyżej), kolnierz (pierścień niżej), otwarcie 0–1 ile pokrywy znika w ciemnym
//              wirze (ciemna plama), prog luminancja mapy, poniżej której się rozstępuje
//   wieze      wieże burz z najniższego piętra: wierzch, udzial 0–1, promien
//   gaz        skala wysokość skali, rozpraszanie i pochlanianie [r, g, b] na km przy 1 barze, barwa światła w gazie,
//              mgla { od, do, gestosc, barwa } warstwa mgły nad chmurami
//   swiatlo    slonce mnożnik, niebo światło w cieniu, wglab [r, g, b] km, na których światło słabnie e razy pod pokrywą,
//              podPokrywa ile go przechodzi przez pełną pokrywę, zachod siła barwienia nisko stojącym Słońcem
//   okrety     zGory, zDolu: światło nieba na kadłubie w chmurach
//   pioruny    na500km ile błysków na sekundę w promieniu 500 km, barwa, moc
//   glebokosc  { ostrzezenie, szkody, zgniecenie } w barach
//
// Powietrze (temperatura, ciśnienie) planety jest w `POWIETRZE_CIAL`, promień i ciążenie w `CIALA_LOTU`.

/** Górna granica marszu i dno, pod którym obraz jest jednolitą ciemnością [km]. */
export const STROP = 120, DNO = -420;

const DOMYSLNE = {
  pokrywa: { jasnosc: [0.3, 0.6], wierzch: [-8, 20], grubosc: [8, 22], gestosc: 0.35, krycie: [0, 0.1, 0.1], kleby: [6, 2],
    spokoj: 0.35, rzednie: 0, skale: [150, 22], warp: [14, 5] },
  pietro: { wierzch: -200, spod: -210, faluje: 0, krycie: 0, gestosc: 0.3, barwa: [0.5, 0.5, 0.5], zMapy: 0, skala: 120 },
  wysokie: { wierzch: 70, spod: 64, krycie: 0, klebiaste: 0, gestosc: 0.2, barwa: [0.9, 0.93, 1] },
  wiry: { kopula: 0, kolnierz: 0, otwarcie: 0, prog: 0.05 },
  wieze: { wierzch: 0, udzial: 0, promien: 30 },
  gaz: { skala: 27, rozpraszanie: [0.001, 0.0015, 0.0025], pochlanianie: [0, 0, 0], barwa: [1, 1, 1],
    mgla: { od: 20, do: 60, gestosc: 0, barwa: [1, 1, 1] } },
  swiatlo: { slonce: 1, niebo: [0.1, 0.1, 0.1], wglab: [60, 50, 40], podPokrywa: 0.4, zachod: 1 },
  okrety: { zGory: [0.7, 0.7, 0.7], zDolu: [0.4, 0.4, 0.4] },
  pioruny: { na500km: 0, barwa: [0.8, 0.85, 1], moc: 0 },
  glebokosc: { ostrzezenie: 10, szkody: 14, zgniecenie: 24 }
};

const scal = (domyslne, dane, sciezka) => {
  const w = { ...domyslne };
  for (const [k, v] of Object.entries(dane ?? {})) {
    if (!(k in domyslne)) throw new Error(`Profil olbrzyma: nieznane pole ${sciezka}.${k}`);
    const d = domyslne[k];
    if (Array.isArray(d)) {
      if (!Array.isArray(v) || v.length !== d.length) throw new Error(`Profil olbrzyma: ${sciezka}.${k} ma mieć ${d.length} liczby`);
      w[k] = v;
    } else w[k] = d && typeof d === 'object' ? scal(d, v, `${sciezka}.${k}`) : v;
  }
  return w;
};

/** Profil z uzupełnionymi polami. Literówka w nazwie pola albo zła liczba składowych rzuca błąd. */
export function pelnyProfil(p) {
  const w = { id: p.id, przeplyw: p.przeplyw ?? p.id, pietra: [0, 1].map(i => scal(DOMYSLNE.pietro, p.pietra?.[i], `pietra[${i}]`)) };
  for (const k of Object.keys(p)) if (!(k in DOMYSLNE) && !['id', 'przeplyw', 'pietra', 'nazwa'].includes(k)) throw new Error('Profil olbrzyma: nieznane pole ' + k);
  for (const k of Object.keys(DOMYSLNE)) if (k !== 'pietro') w[k] = scal(DOMYSLNE[k], p[k], k);
  return w;
}

/**
 * Układ profilu w tablicy uniformów: nazwa → [wektor, składowa, liczba składowych]. Graf czyta nazwy, nie numery.
 */
export const POLA = {};
let _n = 0;
const wpisz = (...nazwy) => { let s = 0; for (const [nazwa, ile] of nazwy) { POLA[nazwa] = [_n, s, ile]; s += ile; } if (s > 4) throw new Error('Za dużo pól'); _n++; };
wpisz(['jasnosc', 2], ['wierzch', 2]);
wpisz(['grubosc', 2], ['kleby', 2]);
wpisz(['krycie', 3], ['gestosc', 1]);
wpisz(['skale', 2], ['warp', 2]);
wpisz(['spokoj', 1], ['kopula', 1], ['kolnierz', 1], ['podPokrywa', 1]);
for (const i of [2, 3]) {
  wpisz(['wierzch' + i, 1], ['spod' + i, 1], ['faluje' + i, 1], ['krycie' + i, 1]);
  wpisz(['barwa' + i, 3], ['zMapy' + i, 1]);
}
wpisz(['gestosc2', 1], ['gestosc3', 1], ['skala2', 1], ['skala3', 1]);
wpisz(['wiezeWierzch', 1], ['wiezeUdzial', 1], ['wiezePromien', 1], ['skalaGazu', 1]);
wpisz(['rozpraszanie', 3], ['slonce', 1]);
wpisz(['pochlanianie', 3], ['zachod', 1]);
wpisz(['barwaGazu', 3], ['mglaGestosc', 1]);
wpisz(['mglaBarwa', 3], ['mglaOd', 1]);
wpisz(['niebo', 3], ['mglaDo', 1]);
wpisz(['wglab', 3], ['piorunyMoc', 1]);
wpisz(['piorunyBarwa', 3], ['rzednie', 1]);
wpisz(['wierzch4', 1], ['spod4', 1], ['gestosc4', 1], ['krycie4', 1]);
wpisz(['barwa4', 3], ['progWiru', 1]);
wpisz(['otwarcieWiru', 1], ['klebiaste', 1]);
export const WEKTORY_PROFILU = _n;

/** Profil → tablica WEKTORY_PROFILU × 4 liczb dla uniformów sceny. */
export function naUniformy(profil, out = new Float32Array(WEKTORY_PROFILU * 4)) {
  const p = profil.pokrywa ? profil : pelnyProfil(profil), k = p.pokrywa, g = p.gaz, s = p.swiatlo, m = g.mgla, q = p.wysokie;
  const dane = { jasnosc: k.jasnosc, wierzch: k.wierzch, grubosc: k.grubosc, kleby: k.kleby, krycie: k.krycie, gestosc: k.gestosc, skale: k.skale,
    warp: k.warp, spokoj: k.spokoj, rzednie: k.rzednie, kopula: p.wiry.kopula, kolnierz: p.wiry.kolnierz, podPokrywa: s.podPokrywa,
    wiezeWierzch: p.wieze.wierzch, wiezeUdzial: p.wieze.udzial, wiezePromien: p.wieze.promien, skalaGazu: g.skala, rozpraszanie: g.rozpraszanie,
    slonce: s.slonce, pochlanianie: g.pochlanianie, zachod: s.zachod, barwaGazu: g.barwa, mglaGestosc: m.gestosc, mglaBarwa: m.barwa, mglaOd: m.od,
    niebo: s.niebo, mglaDo: m.do, wglab: s.wglab, piorunyMoc: p.pioruny.moc, piorunyBarwa: p.pioruny.barwa, otwarcieWiru: p.wiry.otwarcie,
    wierzch4: q.wierzch, spod4: q.spod, gestosc4: q.gestosc, krycie4: q.krycie, klebiaste: q.klebiaste, barwa4: q.barwa, progWiru: p.wiry.prog };
  for (const i of [2, 3]) {
    const w = p.pietra[i - 2];
    Object.assign(dane, { ['wierzch' + i]: w.wierzch, ['spod' + i]: w.spod, ['faluje' + i]: w.faluje, ['krycie' + i]: w.krycie, ['barwa' + i]: w.barwa,
      ['zMapy' + i]: w.zMapy, ['gestosc' + i]: w.gestosc, ['skala' + i]: w.skala });
  }
  for (const [nazwa, [wektor, od, ile]] of Object.entries(POLA)) {
    for (let i = 0; i < ile; i++) {
      const v = ile === 1 ? dane[nazwa] : dane[nazwa][i];
      if (!Number.isFinite(v)) throw new Error('Profil olbrzyma: brak liczby ' + nazwa);
      out[wektor * 4 + od + i] = v;
    }
  }
  return out;
}

/**
 * Ile światła dziennego zostaje na wysokości `h` [km] pod średnią pokrywą, na składową (lustro grafu dla kadłubów i panelu).
 */
export function swiatloWGlebi(profil, h, out = [1, 1, 1]) {
  const { pokrywa: k, swiatlo: s } = profil, gora = (k.wierzch[0] + k.wierzch[1]) / 2, dol = gora - (k.grubosc[0] + k.grubosc[1]) / 2;
  const t = Math.min(1, Math.max(0, (gora - h) / (gora - dol))), przez = 1 - (1 - s.podPokrywa) * t * t * (3 - 2 * t);
  for (let i = 0; i < 3; i++) out[i] = przez * Math.exp(-Math.max(0, dol - h) / s.wglab[i]);
  return out;
}
