// Generator statków 3D — KATALOG OKRĘTÓW DEMA i PARA Z ADRESU (moduł czysty: bez three, bez DOM; działa w Node).
//
// Strona dema (`dema/statki-3d.js`) w trybie PARY stawia dwa okręty z modeli Blendera i liczy ich zderzenia na silniku
// belek gry. Parę wybiera się PRZYCISKAMI panelu („Okręt 1”, „Okręt 2”, „Wczytaj”); wybór zapisuje się w adresie jako
// ?o1=<id>&o2=<id> i strona przeładowuje się z nową parą (budowa geometrii, wypiek AO i przypięcie do komórek to praca
// startu strony). Sam adres z `o1` / `o2` włącza fizykę — parametry `fizyka`, `scena`, `glb`, `frachtowiec` nie są
// wtedy potrzebne ani czytane.
//
// Wpis katalogu:
//   nazwa    napis na przycisku
//   opis     podpowiedź przycisku (klasa, nazwa własna modelu, wymiary w j.)
//   glb      eksport z Blendera (`.tmp/blender/<okręt>/eksport/` — poza gitem, jak dotychczasowe modele dema)
//   skala    (opcjonalnie) skala modelu, gdy eksport jest w innej skali niż kadłub w grze (`wczytajModelGlb`, `o.skala`)
//   profil   pancerz zderzeń gry (`src/data/hullArmor.js`, `HullBodies.createHull` → `hullProfileId`)
//   masaGry  masa encji gry (`src/data/ships.js`); zderzenia liczy masa z powierzchni maski — jedna gęstość, jak w grze.
//            null — statek ruchu bez wpisu w tabeli okrętów (ciało bierze masę domyślną dema)
//   lot      wpis `SHIP_FLIGHT_SPECS` gry: ster okrętu 1 (W / S / A / D) i pilot NPC (hamowanie dryfu po zderzeniu).
//            Frachtowiec nie ma w grze osiągów bojowych (statek ruchu) — zostaje przy liczbach pancernika, z którymi
//            scena `?scena=frachtowiec` liczyła go od początku
//            Okręty wojenne — własny wpis (flagowiec lata jak superkapitał NPC, nie jak okręt gracza)
//   maska    z czego powstaje maska fizyki: 'masy' — rzut brył generatora i beczek silników (`maskaPancernikaWOknie`,
//            pancernik ma te same komórki co we wszystkich wcześniejszych scenach), 'rzut' — rzut z góry wszystkich
//            trójkątów modelu (`maskaModelu`)
//
// POZA KATALOGIEM (modele z Blendera, których dziś nie da się postawić): megafrachtowiec (2144 j. długości — wspólne
// okno z pancernikiem, Citadellą albo flagowcem przekracza limit komórek jednego okrętu, `KOMOREK_MAX` w
// `obraz/materialy.js`), Colossus (model odrzucony, okno 115 × 48 komórek ponad limit), prom i małe maszyny (eksport w
// innej skali niż kadłub w grze; przy komórce 15 j. to kilka komórek).
import { SHIP_FLIGHT_SPECS } from '../../src/data/shipFlightSpecs.js';

const B = '/.tmp/blender';
const wpis = (o) => Object.freeze(o);

export const OKRETY_DEMA = Object.freeze({
  flagowiec: wpis({
    nazwa: 'Flagowiec', opis: 'flagowiec Terra Novy (okręt startowy gracza, superkapitał), 1550 × 478 j.',
    glb: `${B}/flagowiec-tn/eksport/flagowiec-tn.glb`,
    profil: 'terran_flagship', masaGry: 200000, lot: 'terran_flagship', maska: 'rzut',
  }),
  citadella: wpis({
    nazwa: 'Citadella', opis: 'lotniskowiec Terra Novy (Citadella), 1078 × 375 j.',
    glb: `${B}/citadella-tn/eksport/citadella-tn.glb`,
    profil: 'terran_carrier', masaGry: 100000, lot: 'terran_carrier', maska: 'rzut',
  }),
  pancernik: wpis({
    nazwa: 'Bellator', opis: 'pancernik Terra Novy (Bellator), 620 × 385 j.',
    glb: `${B}/pancernik-tn/eksport/pancernik-tn.glb`,
    profil: 'terran_battleship', masaGry: 50000, lot: 'terran_battleship', maska: 'masy',
  }),
  niszczyciel: wpis({
    nazwa: 'Niszczyciel', opis: 'niszczyciel Terra Novy (Hasta), 249 × 139 j.',
    glb: `${B}/niszczyciel-tn/eksport/niszczyciel-tn.glb`,
    profil: 'terran_destroyer', masaGry: 25000, lot: 'terran_destroyer', maska: 'rzut',
  }),
  fregata: wpis({
    nazwa: 'Fregata', opis: 'fregata Terra Novy (Custos), 154 × 67 j.',
    glb: `${B}/fregata-tn/eksport/fregata-tn.glb`,
    profil: 'terran_frigate', masaGry: 10000, lot: 'terran_frigate', maska: 'rzut',
  }),
  'niszczyciel-piraci': wpis({
    // eksport 648 × 178 j.; w grze skala 0,5287 (`uklad` w `scripts/statki-glb-gry.mjs`)
    nazwa: 'Niszczyciel piratów', opis: 'niszczyciel piratów (Reaver), 343 × 94 j.',
    glb: `${B}/niszczyciel-piraci/eksport/niszczyciel-piraci.glb`, skala: 0.5287,
    profil: 'pirate_destroyer', masaGry: 25000, lot: 'pirate_destroyer', maska: 'rzut',
  }),
  'frachtowiec-s': wpis({
    nazwa: 'Frachtowiec S', opis: 'frachtowiec Terra Novy, klasa S (krótki), 634 × 104 j.',
    glb: `${B}/frachtowiec-tn/eksport/s/frachtowiec-tn-s.glb`,
    profil: 'long_haul_freighter', masaGry: null, lot: 'terran_battleship', maska: 'rzut',
  }),
  'frachtowiec-m': wpis({
    nazwa: 'Frachtowiec M', opis: 'frachtowiec Terra Novy, klasa M (długi, wąski), 914 × 104 j.',
    glb: `${B}/frachtowiec-tn/eksport/frachtowiec-tn.glb`,
    profil: 'long_haul_freighter', masaGry: null, lot: 'terran_battleship', maska: 'rzut',
  }),
  'frachtowiec-l': wpis({
    nazwa: 'Frachtowiec L', opis: 'frachtowiec Terra Novy, klasa L (długi, szeroki), 914 × 176 j.',
    glb: `${B}/frachtowiec-tn/eksport/l/frachtowiec-tn-l.glb`,
    profil: 'long_haul_freighter', masaGry: null, lot: 'terran_battleship', maska: 'rzut',
  }),
});

/** Kolejność przycisków w panelu. */
export const KOLEJNOSC_OKRETOW = Object.freeze([
  'flagowiec', 'citadella', 'pancernik', 'niszczyciel', 'fregata', 'niszczyciel-piraci', 'frachtowiec-s', 'frachtowiec-m', 'frachtowiec-l',
]);
/** Para, którą przyciski proponują na stronie otwartej bez `o1` / `o2`. */
export const PARA_DOMYSLNA = Object.freeze({ o1: 'pancernik', o2: 'frachtowiec-m' });
/** Parametry adresu dawnych scen — w trybie pary nieczytane; przyciski zdejmują je z adresu. */
export const PARAMETRY_SCEN = Object.freeze(['fizyka', 'scena', 'glb', 'frachtowiec', 'frachtowiecGlb', 'okrety', 'wariant', 'wieza', 'zawies']);

const znany = (id) => typeof id === 'string' && Object.hasOwn(OKRETY_DEMA, id);
const DEG = Math.PI / 180;

/**
 * Para okrętów z adresu strony: { o1, o2 } (id katalogu) albo null, gdy adres nie ma `o1` ani `o2` (strona działa jak
 * dotąd: generator albo dawna scena). Brakująca albo nieznana połowa pary — z `PARA_DOMYSLNA`.
 * @param {{ get(n: string): string | null, has(n: string): boolean }} params
 */
export function paraZAdresu(params) {
  if (!params || (!params.has('o1') && !params.has('o2'))) return null;
  const a = params.get('o1'), b = params.get('o2');
  return { o1: znany(a) ? a : PARA_DOMYSLNA.o1, o2: znany(b) ? b : PARA_DOMYSLNA.o2 };
}

/**
 * Wybór zaznaczony w panelu przy starcie strony: wczytana para (`wczytana: true`) albo — na stronie bez pary —
 * propozycja: para domyślna, a w dawnej scenie `?scena=frachtowiec` okręt 2 = frachtowiec tej samej klasy.
 */
export function wyborPoczatkowy(params) {
  const p = paraZAdresu(params);
  if (p) return { o1: p.o1, o2: p.o2, wczytana: true };
  const klasa = params && params.get('scena') === 'frachtowiec' ? `frachtowiec-${params.get('frachtowiec') || 'm'}` : '';
  return { o1: PARA_DOMYSLNA.o1, o2: znany(klasa) ? klasa : PARA_DOMYSLNA.o2, wczytana: false };
}

/**
 * Adres strony z parą: `o1`, `o2` na początku, parametry dawnych scen (`PARAMETRY_SCEN`) zdjęte, reszta (nastawy
 * obrazu i fizyki: `styk`, `zlom`, `fizykaZiarno`, `panel`…) bez zmian. Zwraca napis zapytania z „?”.
 */
export function adresPary(search, o1, o2) {
  const stare = new URLSearchParams(search || '');
  const nowe = new URLSearchParams();
  nowe.set('o1', znany(o1) ? o1 : PARA_DOMYSLNA.o1);
  nowe.set('o2', znany(o2) ? o2 : PARA_DOMYSLNA.o2);
  for (const [k, v] of stare) {
    if (k === 'o1' || k === 'o2' || PARAMETRY_SCEN.includes(k)) continue;
    nowe.append(k, v);
  }
  return `?${nowe.toString()}`;
}

/**
 * Osiągi lotu okrętu katalogu z tabeli gry: { maxSpeed, accel, decel [j/s, j/s²], turnRate, turnAccel [rad/s, rad/s²] }.
 */
export function lotOkretu(id) {
  const w = OKRETY_DEMA[znany(id) ? id : PARA_DOMYSLNA.o1];
  const L = SHIP_FLIGHT_SPECS[w.lot];
  return Object.freeze({ maxSpeed: L.maxSpeed, accel: L.accel, decel: L.decel, turnRate: L.turnRate * DEG, turnAccel: L.turnAccel * DEG });
}
