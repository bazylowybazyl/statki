// MENU BUDOWLI paska: która budowla leży w której kategorii i grupie. Układ podał użytkownik 2026-12-28: „1. drogi 2. strefy 3. Uslugi ->
// Prąd,woda i scieki,zdrowie,policja,straz pozarna (z ikonkami klikasz w uwslugi i masz kolejne menu uslug do wyboru […]) 4. Przemysl 5. Rozrywka”.
// Edukacja, Urzędy i Transport doszły, bo inaczej ich budowle nie miałyby miejsca. Czyste dane, bez DOM.
//
// Nowa budowla w katalogu = wpis tutaj (pilnuje `tests/menuBudowli.test.mjs`). Budowla z `czeka` sama się nie pokazuje, pusta grupa znika,
// a kolejność w rzędzie to koszt od najtańszej.
import { BUDOWLE, RODZAJE_BUDOWLI } from '../../../src/game/cityBuilder/budowleBudowy.js';

const z = Object.freeze;
/** `polaczenie` — linia albo rury z `POLACZENIA`: pierwsza karta grupy, z ceną od metra. */
const grupa = (klucz, nazwa, ikona, budowle, polaczenie = null) => z({ klucz, nazwa, ikona, budowle: z(budowle), polaczenie });
/** Kategorie paska po Drogach i Strefach. Kategoria ma `grupy` (dwa stopnie menu) albo od razu `budowle`. */
export const KATEGORIE = z([
  z({ klucz: 'uslugi', nazwa: 'Usługi', ikona: 'services', pytanie: 'Wybierz usługę.', grupy: z([
    grupa('prad', 'Prąd', 'power', ['turbina', 'farma-sloneczna', 'magazyn-energii', 'mala-elektrownia', 'elektrownia'], 'linia'),
    grupa('woda', 'Woda i ścieki', 'water', ['stacja-mediow', 'ujecie-wody', 'oczyszczalnia'], 'rury'),
    grupa('zdrowie', 'Zdrowie', 'health', ['przychodnia', 'szpital']),
    grupa('policja', 'Policja', 'police', ['posterunek', 'komisariat']),
    grupa('straz', 'Straż pożarna', 'fire', ['straz-pozarna']),
    grupa('edukacja', 'Edukacja', 'school', ['szkola', 'uczelnia']),
    grupa('urzedy', 'Urzędy', 'hall', ['ratusz', 'bank']),
    grupa('transport', 'Transport', 'transport', ['port-kolonistow', 'stacja-aut'])
  ]) }),
  z({ klucz: 'przemysl', nazwa: 'Przemysł', ikona: 'factory', pytanie: 'Wybierz budowlę przemysłową.', budowle: z(['magazyn', 'baza-robotow']) }),
  z({ klucz: 'rozrywka', nazwa: 'Rozrywka', ikona: 'fun', pytanie: 'Wybierz rodzaj rozrywki.', grupy: z([
    grupa('parki', 'Parki', 'park', ['park-maly', 'park-sredni', 'park-duzy']),
    grupa('miasteczko', 'Wesołe miasteczko', 'coaster', ['wesole-miasteczko']),
    grupa('stadiony', 'Stadiony', 'stadium', ['stadion-maly', 'stadion-duzy', 'stadion-galaktyczny']),
    grupa('kasyna', 'Kasyna', 'casino', ['kasyno-male', 'kasyno-lodzik', 'kasyno-miejskie', 'kasyno-luksusowe']),
    grupa('hotele', 'Hotele', 'hotel', ['hotel-tani', 'hotel-miejski', 'hotel-luksusowy'])
  ]) })
]);

/** Karty grupy po kolei: połączenie, potem budowle. */
export const kartyGrupy = (g) => (g.polaczenie ? [g.polaczenie, ...g.budowle] : g.budowle);
/** Menu z budowli, które da się dziś postawić: jak `KATEGORIE`, bez pustych grup i kategorii, budowle od najtańszej. */
export function menuBudowli(dostepne = RODZAJE_BUDOWLI) {
  const lista = (r) => r.filter((k) => dostepne.includes(k)).sort((a, b) => BUDOWLE[a].koszt - BUDOWLE[b].koszt);
  return KATEGORIE.map((k) => (k.grupy ? { ...k, grupy: k.grupy.map((g) => ({ ...g, budowle: lista(g.budowle) })).filter((g) => g.budowle.length || g.polaczenie) } : { ...k, budowle: lista(k.budowle) }))
    .filter((k) => (k.grupy || k.budowle).length);
}
/** Gdzie w `menu` leży budowla (albo połączenie): { kategoria, grupa } (klucze; `grupa` null, gdy nie ma drugiego stopnia) albo null. */
export function miejsceBudowli(menu, rodzaj) {
  for (const k of menu) {
    if (!k.grupy) { if (k.budowle.includes(rodzaj)) return { kategoria: k.klucz, grupa: null }; continue; }
    const g = k.grupy.find((q) => kartyGrupy(q).includes(rodzaj));
    // grupa z jedną budowlą nie ma własnej strony: klik w grupę od razu ją wybiera
    if (g) return { kategoria: k.klucz, grupa: kartyGrupy(g).length > 1 ? g.klucz : null };
  }
  return null;
}
