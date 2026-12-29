// City builder — STANY BUDOWLI z gospodarki dla obrazu: prom nad portem kolonistów, paski naładowania magazynu energii, zegary
// ratusza. Czysty JS, bez three i DOM. Strona pyta co klatkę o każdą budowlę i oddaje wynik do `budynki.ustawStan`; resztę robi karta (`ruchTn.js`):
// `scena` — które części widać (`maska` w modelu), `dach` — położenie części `stan-przesuw` (0 — miejsce z modelu, 1 — koniec drogi).
//
// PROM liczy się z tego samego zegara, który przywozi ludzi (`G.statek` w `gospodarkaBudowy.js`): dotyka płyty dokładnie wtedy,
// gdy gospodarka dolicza kolonistów, stoi, gdy wysiadają, i odlatuje, gdy ostatni jest już w hali. Sceny: 0 pusto, 2 leci na silnikach (`dach` —
// wysokość), a na płycie (`dach` — postęp wysiadania) zależy od liczby przybyłych: 3 nikt, 4 / 5 / 6 / 1 jedna, dwie, trzy albo cztery grupy.

import { dziala, portyKolonistow } from './gospodarkaZadowolenie.js';

/**
 * PROM: `lot` i `postoj` — części odstępu między statkami (zejście trwa tyle co odlot), `idaOd` i `idaDo` — część postoju, w której ludzie idą,
 * `grupa` — ilu kolonistów pokazuje jedna grupa modelu (12 postaci, więc postać to sześć osób), `cien` — do jakiej wysokości prom rzuca cień.
 */
export const PROM = Object.freeze({ lot: 0.22, postoj: 0.5, idaOd: 0.06, idaDo: 0.96, grupa: 72, cien: 0.36 });
const WYSIADA = [3, 4, 5, 6, 1];                                                 // scena promu na płycie przy 0–4 grupach ludzi
const pole = (n) => Math.min(1, Math.max(0, n)), W = { scena: 0, dach: 0, cien: false };      // jeden wynik na wszystkie pytania: strona czyta go od razu
const wynik = (scena, dach, cien = false) => { W.scena = scena; W.dach = dach; W.cien = cien; return W; };
/** Karta wygładza drogę części (3x² − 2x³); to jest odwrotność, żeby ruch szedł równo. */
const rowno = (f) => (f <= 0 ? 0 : f >= 1 ? 1 : 0.5 - Math.sin(Math.asin(1 - 2 * f) / 3));

/** Prom w locie: `d` — 0 na płycie, 1 na górze. */
const leci = (d) => wynik(2, pole(d), d < PROM.cien);

/** Płynny zegar gospodarki [s]. `G.czas` skacze o cały krok w pierwszej z `czesci` części kroku; bez wyrównania prom leciałby skokami. */
export const plynnyCzas = (G, krok = 1, czesci = 6) => G.czas + ((G.faza || czesci) / czesci - 1) * krok + G.reszta;

/**
 * Stan promu: `statek` — { t: chwila następnego przylotu [s] albo null, nr: który to statek, przylecialo: ilu nim przybyło }, `czas` — zegar gospodarki [s]
 * (`plynnyCzas(G)`), `co` — odstęp między statkami [s], `B` — budynki gospodarki: przybyli rozkładają się na wszystkie czynne porty.
 * Pole `cien` wyniku: prom jest nisko, więc mapa cienia ma iść co klatkę.
 */
export function stanPromu({ t, nr, przylecialo = Infinity }, czas, co, B = []) {
  if (t === null || !(co > 0)) return wynik(0, 1);
  const lot = PROM.lot * co, postoj = PROM.postoj * co, przed = t - czas, od = co - przed;
  if (przed <= lot) return leci(przed / lot);
  if (!nr || od < 0) return wynik(0, 1);                      // pierwszy statek nie ma skąd odlatywać
  if (od <= postoj) return wynik(WYSIADA[Math.min(4, Math.ceil(przylecialo / Math.max(1, portyKolonistow(B)) / PROM.grupa))], rowno(pole((od / postoj - PROM.idaOd) / (PROM.idaDo - PROM.idaOd))));
  return od < postoj + lot ? leci((od - postoj) / lot) : wynik(0, 1);
}

/**
 * Czy port `id` przyjmuje statek `nr`. Gospodarka przywozi ludzi tylko przez port z prądem i wodą, więc do innego prom nie leci. Rozstrzyga się to
 * raz na statek, gdy ten pokazuje się na niebie: nagły brak prądu nie zdejmuje promu z płyty, a włączony port czeka na następny.
 */
const przyjecia = new Map();
function przyjmuje(id, nr, G) {
  let p = przyjecia.get(id);
  if (p?.nr !== nr) { const r = G.B?.[G.mapa?.get(id)]; przyjecia.set(id, p = { nr, tak: !r || dziala(r) }); }
  return p.tak;
}
function stanPortu(id, G, co) {
  const { t, nr } = G.statek, czas = plynnyCzas(G);
  return t === null || przyjmuje(id, t - czas <= PROM.lot * co ? nr + 1 : nr, G) ? stanPromu(G.statek, czas, co, G.B) : wynik(0, 1);
}

/**
 * Magazyn energii: `ile` 0…1 — naładowanie; z sześciu pól na bateriach świeci tyle, ile wypada z zaokrąglenia (scena 1 — żadne, 7 —
 * wszystkie). Prąd, który jeszcze jest, zawsze ma pole, a pełny pasek znaczy pełny magazyn. Scena 0 to podgląd bez gry.
 */
export const stanMagazynu = (ile) => wynik(1 + (ile > 0 ? Math.max(1, Math.min(ile < 0.995 ? 5 : 6, Math.round(ile * 6))) : 0), 0);

/**
 * Ratusz: wskazówki modelu stoją w spoczynku na `spoczynek` (10:10) i robią przez dobę dwa i dwadzieścia cztery obroty, przeskakując co
 * minutę miasta. Rada obraduje od `od` do `do` (scena 2), poza tym na sali jest tylko robot (1). Bez godziny — podgląd modelu (0).
 */
export const RATUSZ = Object.freeze({ spoczynek: 10 + 1 / 6, od: 8, do: 17 });
export function stanRatusza(godzina) {
  if (!Number.isFinite(godzina)) return wynik(0, 0);
  const h = Math.floor(godzina * 60 + 1e-6) / 60, f = ((h - RATUSZ.spoczynek) / 24 + 1) % 1;
  return wynik(h >= RATUSZ.od && h < RATUSZ.do ? 2 : 1, rowno(f));
}

/** Stan budowli `b` { id, rodzaj } albo null, gdy jej rodzaj go nie ma. `co` — odstęp statków [s], `energia(id)` — naładowanie 0…1. */
export function stanBudowli(b, G, co, energia, godzina) {
  switch (b.rodzaj) {
    case 'port-kolonistow': return stanPortu(b.id, G, co);
    case 'magazyn-energii': return stanMagazynu(energia(b.id));
    case 'ratusz': return stanRatusza(godzina);
    case 'stacja-aut': return wynik(1, 0);                    // płyty puste: taksówki na nich to agenci
    default: return null;
  }
}
