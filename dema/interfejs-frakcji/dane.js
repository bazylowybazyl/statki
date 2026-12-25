// DANE PROPOZYCJI INTERFEJSU — jedne dla trzech stylów. Bronie, zasięgi, gniazda, miejsca planet i okręty pochodzą z gry (`docs` nagłówki
// tablic niżej mówią skąd); zmyślone są tylko stany potrzebne do pokazu (ile sztuk w rezerwie, kto właśnie leci).
import { GNIAZDA } from './gniazda.js';
import { KADRY } from './kadry.js';
import { naMape } from './mapa3d.js';

export { GNIAZDA, KADRY };
/** Liczby po polsku: 10 452, 1,7 — spacja nierozdzielająca co trzy cyfry. */
export const naTekst = (v, m = 0) => { const [a, b] = Math.abs(v).toFixed(m).split('.'); return `${v < 0 ? '−' : ''}${a.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}${b ? `,${b}` : ''}`; };
const ZASOBY = import.meta.url.replace(/[^/]*$/, 'zasoby/');
export const obraz = (plik) => `${ZASOBY}${plik}.webp`;

/** Okręty: `gora` — rzut z góry (dziób w prawo), `skos` — widok 3/4 (jest dla okrętów z modelem 3D). `m` — długość [m]. */
export const OKRETY = Object.freeze({
  aquila: { nazwa: 'Aquila', klasa: 'superkapitał', m: 1755, plik: 'supercapital-tn', skos: true },
  bellator: { nazwa: 'Bellator', klasa: 'pancernik', m: 620, plik: 'pancernik-tn', skos: true },
  hasta: { nazwa: 'Hasta', klasa: 'niszczyciel', m: 256, plik: 'niszczyciel-tn', skos: true },
  custos: { nazwa: 'Custos', klasa: 'fregata', m: 160, plik: 'fregata-tn', skos: true },
  mars: { nazwa: 'Mars', klasa: 'superkapitał', m: 1550, plik: 'supercapital-mars', skos: true },
  m31: { nazwa: 'Pancernik Marsa', klasa: 'pancernik', m: 740, plik: 'pancernik-mars', skos: true },
  m07: { nazwa: 'M-07', klasa: 'niszczyciel', m: 320, plik: 'niszczyciel-mars', skos: true },
  m14: { nazwa: 'M-14', klasa: 'fregata', m: 160, plik: 'fregata-mars', skos: true },
  skull: { nazwa: 'Iron Skull', klasa: 'pancernik', m: 680, plik: 'iron-skull', skos: true },
  kruk: { nazwa: 'Kruk', klasa: 'złomiarz', m: 410, plik: 'zlomiarz' },
  lewiatan: { nazwa: 'Lewiatan', klasa: 'paszcza', m: 460, plik: 'paszcza' },
  mielcz: { nazwa: 'Mielcz', klasa: 'młyn', m: 430, plik: 'mlyn' },
  tragarz: { nazwa: 'Tragarz', klasa: 'rampowiec', m: 520, plik: 'rampowiec' },
  atlant: { nazwa: 'Atlant', klasa: 'dźwig', m: 380, plik: 'dzwig' },
  frachtowiec: { nazwa: 'Frachtowiec', klasa: 'frachtowiec', m: 516, plik: 'frachtowiec-tn', skos: true }
});

/**
 * Gniazda klawiszy 1–8 okrętu gracza. tryb: 'auto' | 'reka' (przełącza klawisz), 'salwa', 'punkt' (w miejsce kursora), 'celownik' (wybór i strzał).
 * `zasieg` [km] po mnożnikach gry (`walka.grupy()`), `cykl` [s] przeładowania. `null` — okręt nie ma tej broni i pole się nie rysuje.
 */
const B = (k, nazwa, krotko, tryb, zywe, wszystkie, zasieg, cykl, grupa = null) => ({ k, nazwa, krotko, tryb, zywe, wszystkie, zasieg, cykl, grupa });
const BOMBY = [B('5', 'Bomba atomowa', 'Atom', 'punkt', 1, 1, 12, 20), B('6', 'Bomba plazmowa', 'Plazma', 'punkt', 1, 1, 12, 16), B('7', 'Supernova', 'Supernova', 'punkt', 1, 1, 20, 45)];

/** Bronie doku na grupę [id, nazwa, zasięg km, obrażenia/s, MW, cena] — tabela wymiany z doku R01 i karty broni gry. */
const DOK = {
  2: [['yamato', 'Yamato', 14, 510, 75, 50600], ['valkyrie', 'Valkyrie Railgun', 18, 167, 40, 52900], ['gatling', 'Plasma Gatling', 6.4, 640, 22, 50600], ['goliath', 'Goliath', 9, 141, 18, 46000]],
  1: [['tempest2', 'Tempest Mk II', 9, 25, 8, 7400], ['lanca', 'Lanca', 16, 20, 10, 7400], ['helios', 'Helios', 8.4, 22, 7, 7000], ['autocannon', 'Heavy Autocannon', 5.6, 56, 5, 6400], ['vulcan', 'Vulcan', 4.4, 57, 5, 6400]],
  3: [['cruise', 'Cruise Rack', 18, 1200, 2, 5100], ['fast', 'Fast Rack', 9, 467, 2, 1400], ['grad', 'Grad', 9, 480, 2, 14000]],
  4: [['ciws', 'CIWS Mk I', 3, 200, 2, 1800], ['laserpd', 'Helios PD', 2, 89, 3, 1800]]
};
const zMarsa = { 2: [['mvalkyrie', 'Valkyrie', 18, 333, 40, 0], ...DOK[2]], 1: [['phobos', 'Phobos', 7, 127, 8, 0], ...DOK[1]], 3: [['hydra', 'Hydra', 13.5, 137, 2, 0], ...DOK[3]], 4: [['mpd', 'Laser PD', 2, 89, 3, 0], ...DOK[4]] };
const zZlomu = { 2: [['rozpruwacz', 'Rozpruwacz', 10.8, 475, 60, 0], ...DOK[2]], 1: [['kiel', 'Kieł', 7, 43, 6, 0], ...DOK[1]] };
const NAZWY_GRUP = { 1: 'Działa', 2: 'Bateria główna', 3: 'Rakiety', 4: 'Obrona punktowa' };
const dok = (z) => Object.entries(z).map(([g, L]) => ({ id: +g, nazwa: NAZWY_GRUP[g], bronie: L.map(([id, nazwa, zasieg, sila, moc, cena]) => ({ id, nazwa, zasieg, sila, moc, cena })) }));

/** Rezerwa: gotowe / wszystkie, `przylot` [s], `stan` 'gotowy' | 'naprawa' (z `za` [s]). */
const R = (okret, gotowe, wszystkie, przylot, rola, za = 0) => ({ okret, gotowe, wszystkie, przylot, rola, za });

/** Trzy zestawy: ten sam interfejs za sterami trzech stron. `wrog` i `swoj` — kto stoi w kadrze tła. */
export const ZESTAWY = Object.freeze({
  'terra-nova': {
    nazwa: 'Terra Nova', gracz: 'aquila', model: 'supercapital-tn', kadr: 'tn', miejsce: 'Orbita Ziemi', wDomu: 'Ring Terra Novy',
    bronie: [B('1', 'Działa', 'Tempest', 'auto', 10, 10, 9, .8, 1), B('2', 'Bateria główna', 'Yamato', 'reka', 2, 2, 14, 5, 2), B('3', 'Rakiety', 'Cruise', 'salwa', 7, 8, 18, 7.5, 3), null, ...BOMBY, null],
    pd: [10, 10], dok: dok(DOK), rezerwa: [R('bellator', 2, 3, 14, 'Walczy w linii'), R('hasta', 4, 4, 11, 'Osłania skrzydła'), R('custos', 6, 8, 8, 'Zbija rakiety'), R('aquila', 0, 1, 22, 'Okręt flagowy', 260)],
    zGracza: [['bellator', 'eskorta', .92, .8], ['hasta', 'atak', .71, .35], ['custos', 'eskorta', 1, 1], ['custos', 'eskorta', .44, 0]]
  },
  mars: {
    nazwa: 'Mars', gracz: 'mars', model: 'supercapital-mars', kadr: 'mars', miejsce: 'Orbita Marsa', wDomu: 'Mars',
    bronie: [B('1', 'Działa', 'Phobos', 'auto', 5, 5, 7, .3, 1), B('2', 'Bateria główna', 'Valkyrie', 'reka', 3, 3, 18, 3, 2), B('3', 'Rakiety', 'Hydra', 'salwa', 4, 4, 13.5, 7, 3), B('4', 'Superlaser', 'Deimos', 'celownik', 1, 1, 36, 30), ...BOMBY, null],
    pd: [6, 7], dok: dok(zMarsa), rezerwa: [R('m31', 1, 2, 15, 'Walczy w linii'), R('m07', 3, 3, 11, 'Strzela z daleka'), R('m14', 5, 6, 8, 'Torpedy z bliska'), R('mars', 0, 1, 22, 'Okręt flagowy', 410)],
    zGracza: [['m31', 'eskorta', .92, .8], ['m07', 'atak', .71, .35], ['m14', 'eskorta', 1, 1], ['m14', 'eskorta', .44, 0]]
  },
  zlomiarze: {
    nazwa: 'Złomiarze', gracz: 'skull', model: 'iron-skull', kadr: 'zlom', miejsce: 'Pas asteroid', wDomu: 'Pas asteroid',
    bronie: [B('1', 'Działa', 'Kieł', 'auto', 7, 8, 7, .42, 1), B('2', 'Bateria główna', 'Rozpruwacz', 'reka', 4, 4, 10.8, 3.6, 2), null, null, ...BOMBY.slice(0, 2), null, null],
    pd: [0, 0], dok: dok(zZlomu), rezerwa: [R('kruk', 3, 4, 10, 'Tnie wraki, cztery wysięgniki'), R('lewiatan', 1, 1, 19, 'Połyka wrak w całości'), R('mielcz', 1, 2, 17, 'Mieli na złom'), R('tragarz', 2, 2, 16, 'Ładownia z rampą'), R('atlant', 1, 1, 18, 'Podnosi sekcje')],
    zGracza: [['kruk', 'eskorta', .92, .8], ['tragarz', 'eskorta', .71, .35], ['custos', 'atak', 1, 1], ['kruk', 'eskorta', .44, 0]]
  }
});

/** Pozostałe klawisze lotu w kokpicie: [klawisz, nazwa, id]. */
export const SYSTEMY = Object.freeze([['X', 'Skan', 'skan'], ['Z', 'Myśliwce', 'mysliwce'], ['V', 'Tarcze', 'tarcze'], ['O', 'Hipercruise', 'hiper'], ['9', 'Warp', 'warp'], ['M', 'Mapa', 'mapa'], ['G', 'Wezwania', 'wezwania']]);

const c = (id, nazwa, x, y, R, o = {}) => ({ id, nazwa, p: naMape(x, y), xy: [x, y], R, rodzaj: 'planeta', ...o });
/** Ciała z układu gry (`zbudujDuzyUklad`, ziarno 20261213), odległości z listy celów przy starcie nad ringiem. `lad` — da się lądować. */
export const CIALA = Object.freeze([
  { id: 'sun', nazwa: 'Słońce', p: [0, 0, 0], R: 7000, rodzaj: 'gwiazda', barwa: '#ffd38a' },
  c('mercury', 'Merkury', -200914183, 27716177, 2434, { barwa: '#9c8f86', d: '701 tys. km', lad: true, opis: 'Bez powietrza, kratery' }),
  c('venus', 'Wenus', -94880046, 368255266, 6048, { barwa: '#e2c48e', d: '381 tys. km', lad: true, opis: 'Gęste chmury, lawa' }),
  c('earth', 'Ziemia', 219502728, 594579316, 6371, { barwa: '#5f9fd8', d: '368 km', lad: true, opis: 'Ruiny i przemysł', ring: true }),
  c('luna', 'Luna', 333034779, 652426786, 1728, { barwa: '#b9b9b6', d: '125 tys. km', lad: true, opis: 'Bez powietrza', przy: 'earth' }),
  c('mars', 'Mars', 448835444, 706030663, 3390, { barwa: '#d0683c', d: '251 tys. km', lad: true, opis: 'Rozrzedzone powietrze, jeziora' }),
  c('jupiter', 'Jowisz', -30933921, -1272300058, 14158, { barwa: '#d8b48c', d: '1,86 mln km', opis: 'Lot w głąb chmur', ksiezyce: ['Io', 'Europa', 'Ganimedes', 'Kallisto'] }),
  c('saturn', 'Saturn', 628314354, 1943849826, 13321, { barwa: '#e6cf9c', d: '1,40 mln km', opis: 'Pierścienie z bryłami lodu', pierscien: [1.35, 2.27], ksiezyce: ['Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea', 'Tytan', 'Japet'] }),
  c('uranus', 'Uran', -1216414764, 2230104524, 10097, { barwa: '#9fd6dc', d: '2,17 mln km', opis: 'Leży na boku', pierscien: [1.6, 2.0], pion: true, ksiezyce: ['Miranda', 'Ariel', 'Umbriel', 'Titania', 'Oberon'] }),
  c('neptune', 'Neptun', -2955531657, 721206705, 9998, { barwa: '#5a7fe0', d: '3,17 mln km', opis: 'Burze i ciemne plamy', ksiezyce: ['Proteus', 'Tryton', 'Nereida'] })
]);
const wPoblizu = (id, dx, dy, dz) => { const q = CIALA.find((k) => k.id === id).p; return [q[0] + dx, q[1] + dy, q[2] + dz]; };
/** Pozostałe cele podróży i rzeczy na mapie. Pas: pierścień [od, do] w promieniach mapy. */
export const PAS = Object.freeze({ id: 'pas', nazwa: 'Pas asteroid', od: Math.hypot(...naMape(9.1e8, 0)), do: Math.hypot(...naMape(11.9e8, 0)), d: '270 tys. km', opis: 'Skały, wydobycie, wraki' });
export const PUNKTY = Object.freeze([
  { id: 'start', nazwa: 'Ring Terra Novy', p: wPoblizu('earth', .012, .016, .008), rodzaj: 'port', xy: [223103341, 588882851], d: '22 km', opis: 'Dok, naprawa, uzbrojenie, paliwo' },
  { id: 'pas', nazwa: PAS.nazwa, p: naMape(5.6e8, 8.9e8), rodzaj: 'pas', d: PAS.d, opis: PAS.opis }
]);
/** Floty na mapie: strona 'swoj' | 'neutralny' | 'wrog', `ile` okrętów. */
export const FLOTY = Object.freeze([
  { id: 'f1', nazwa: 'Straż orbity', strona: 'swoj', ile: 6, p: wPoblizu('earth', -.03, .02, .015) }, { id: 'f2', nazwa: 'Konwój', strona: 'neutralny', ile: 4, p: naMape(3.4e8, 6.6e8) },
  { id: 'f3', nazwa: 'Patrol', strona: 'wrog', ile: 3, p: naMape(4.0e8, 8.6e8) }, { id: 'f4', nazwa: 'Kupcy', strona: 'neutralny', ile: 2, p: naMape(-1.5e8, -8.0e8) }, { id: 'f5', nazwa: 'Rajd', strona: 'wrog', ile: 5, p: naMape(6.2e8, 11.0e8) }
]);
/** Gdzie stoi gracz (mapa): Terra Nova przy Ziemi, Mars przy Marsie, złomiarze w pasie. */
export const MIEJSCE_GRACZA = Object.freeze({ 'terra-nova': wPoblizu('earth', .022, -.008, .01), mars: wPoblizu('mars', -.02, -.012, .01), zlomiarze: naMape(5.3e8, 8.8e8) });
export const CELE = Object.freeze([...CIALA.filter((k) => k.id !== 'sun').map((k) => k.id).slice(0, 3), 'start', 'luna', 'mars', 'pas', 'jupiter', 'saturn', 'uranus', 'neptune']);
export const cialo = (id) => PUNKTY.find((q) => q.id === id) || CIALA.find((q) => q.id === id) || null;

/** Gdzie stoi gracz w układzie gry [m]: przed bramą ringu, na orbicie Marsa, w polu pasa. Środek i połowa szerokości pasa z `BELT_DEFINITIONS`. */
const GRACZ_XY = { 'terra-nova': [223103341, 588860851], mars: [448835444 - 4039500, 706030663], zlomiarze: [530000000, 880000000] }, PAS_XY = [1045774648, 145774648];
const km = (m) => (m < 1e6 ? `${naTekst(m / 1000)} km` : m < 1e9 ? `${naTekst(m / 1e6)} tys. km` : `${naTekst(m / 1e9, 2)} mln km`);
/** Odległość celu od gracza danej strony, tekstem jak w grze. */
export function odlegloscOd(styl, id) {
  const g = GRACZ_XY[styl], c = cialo(id);
  if (id === 'pas') { const m = Math.abs(Math.hypot(...g) - PAS_XY[0]) - PAS_XY[1]; return m > 0 ? km(m) : 'na miejscu'; }
  if (styl === 'terra-nova') return c.d;
  return km(Math.max(0, Math.hypot(c.xy[0] - g[0], c.xy[1] - g[1]) - (c.R || 0) * 1000));
}
