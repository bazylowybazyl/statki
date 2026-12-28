// BUDŻET BUDOWY MIASTA (city builder, etap 2 paska budowy — decyzja użytkownika 2026-12-10: „drogi mają kosztować
// pieniądze”). Czysty moduł (bez three i DOM): stan konta, koszt drogi za metr według klasy (+ dopłata za poziom nad / pod
// gruntem i za rondo), pobranie przy budowie, pełny zwrot przy „cofnij”, odmowa przy braku środków, bilans miesięczny
// z czasu gry (przychody − utrzymanie dróg i budowli), zapis jako pole OPCJONALNE (brak pola = konto startowe).
// PRZYCHODY to podatki od mieszkańców i obsadzonych etatów (`podatkiMiasta.js`, decyzja użytkownika 2026-12-27). Budżet ich nie
// liczy: dostaje gotowe wiersze w podstawie bilansu. Strona woła `krokBudzetu` i `bilansMiasta` z `podatkiBudzetu.js`.
// DŁUG: konto poniżej zera przez `dlug.miesiecy` rozliczeń z rzędu = bankructwo: pierwsze ratuje Terra Nova (konto `pomoc`,
// zdarzenie 'pomoc'), drugie kończy kolonię (`przegrana`, zdarzenie 'bankructwo').
// Wszystkie liczby do strojenia w jednej tabeli `BUDZET`.
// AGENT: wpięty w `dema/budowa-miasta.js` (`polecenie()`: koszt = przyrost `wartoscDrog`, odmowa = cofnięcie polecenia,
// zwrot przy `cofnij`; `krokCzasu` w pętli × prędkość czasu; pole `budzet` w `hak.zapisz` / `hak.wczytaj`; `hak.budzet()`
// dla paska). Księga ma tyle wpisów co historia miasta (każde polecenie poza `cofnij` — wpis, choćby za 0).

import { utrzymaniePolaczen, wartoscPolaczen } from './polaczeniaBudowy.js';
import { wartoscBudowli, utrzymanieBudowli, BUDOWLE } from './budowleBudowy.js';
import { GOSPODARKA } from './gospodarkaLiczby.js';

export const BUDZET = Object.freeze({
  /** Konto na starcie miasta (i dla zapisu bez pola budżetu) [kr]. */
  kontoStart: 2_000_000,
  /** Koszt drogi za metr osi według klasy [kr/m]. */
  zaMetr: Object.freeze({ dojazd: 60, ulica: 110, aleja: 240, arteria: 300 }),
  /** Dopłata za poziom (krok 6 m): most +50% za każdy poziom w górę, tunel +100% za każdy w dół. */
  doplataMost: 0.5,
  doplataTunel: 1.0,
  /** Rondo — stała kwota za pierścień [kr]. */
  rondo: 120_000,
  /** Miesiąc gry [s czasu gry] (przełącznik czasu strony: pauza / 1× / 3×). */
  miesiacS: 120,
  /** Bankructwo: tyle rozliczeń z rzędu pod kreską; konto po pomocy Terra Novy [kr]; ile razy pomaga. */
  dlug: Object.freeze({ miesiecy: 3, pomoc: 150_000, razy: 1 }),
  /** Utrzymanie dróg na miesiąc za km według klasy [kr/km]. */
  utrzymanieKm: Object.freeze({ dojazd: 600, ulica: 1100, aleja: 2400, arteria: 3000 })
});

const zaokr = (v) => Math.round(v);

/** Nowy budżet (konto startowe, pusta księga wydatków). */
export function utworzBudzet(konto = BUDZET.kontoStart) {
  return { konto: zaokr(konto), ksiega: [], czasMiesiaca: 0, miesiace: 0, ostatniBilans: null, podKreska: 0, pomoce: 0, przegrana: false };
}

/**
 * Koszt drogi: długość [m] × stawka klasy × (1 + dopłata poziomu); rondo — stała kwota.
 * @param {{ klasa: string, dlugosc?: number, poziom?: number, rondo?: boolean }} p
 */
export function kosztDrogi({ klasa, dlugosc = 0, poziom = 0, rondo = false }) {
  if (rondo) return BUDZET.rondo;
  const stawka = BUDZET.zaMetr[klasa];
  if (!Number.isFinite(stawka)) throw new Error(`budżet: nieznana klasa drogi „${klasa}”`);
  const dop = poziom > 0 ? BUDZET.doplataMost * poziom : poziom < 0 ? BUDZET.doplataTunel * -poziom : 0;
  return zaokr(Math.max(0, dlugosc) * stawka * (1 + dop));
}

/** Czy stać na wydatek. */
export const stac = (b, koszt) => b.konto >= koszt;

/**
 * Pobranie przy budowie. Brak środków → `{ ok: false, powod }` i konto bez zmian (droga nie powstaje).
 * `id` — klucz wpisu do zwrotu przy cofnięciu (np. numer polecenia w historii miasta).
 */
export function pobierz(b, koszt, { id = null, opis = '' } = {}) {
  koszt = zaokr(koszt);
  if (!stac(b, koszt)) return { ok: false, brakuje: koszt - b.konto, powod: `Brak środków: potrzeba ${koszt} kr, na koncie ${b.konto} kr.` };
  b.konto -= koszt;
  b.ksiega.push({ id, koszt, opis });
  return { ok: true, koszt };
}

/** Pełny zwrot ostatniego wpisu (albo wpisu o danym `id`) — „cofnij”. */
export function zwrot(b, id = undefined) {
  let i = b.ksiega.length - 1;
  if (id !== undefined) i = b.ksiega.findLastIndex((w) => w.id === id);
  if (i < 0) return 0;
  const [w] = b.ksiega.splice(i, 1);
  b.konto += w.koszt;
  return w.koszt;
}

/**
 * Bilans miesięczny: przychody (gotowe wiersze [nazwa, kr] z podatków) minus utrzymanie dróg i budowli.
 * Budowle osobne (`budowleBudowy.js`): `budowle` — ich utrzymanie na miesiąc [kr] (wiersz kosztów tylko, gdy są).
 * `roboty` — bazy robotów z naprawami [kr], osobno od budowli, żeby gracz widział, czy mu się opłacają (wiersz tylko, gdy są).
 * `dwor` — co miasto wydaje na patrycjuszy [kr] (wiersz tylko, gdy są).
 * `raty` — miejsce na pożyczki z banku: spłata na miesiąc [kr] (wiersz tylko, gdy są).
 * @param {{ przychody?: [string, number][], drogiKmWgKlasy?: Record<string, number>, budowle?: number, roboty?: number, dwor?: number, raty?: number }} miasto
 */
export function bilansMiesieczny({ przychody = [], drogiKmWgKlasy = {}, budowle = 0, polaczenia = 0, roboty = 0, dwor = 0, raty = 0 } = {}) {
  let drogi = 0;
  for (const [kl, km] of Object.entries(drogiKmWgKlasy)) drogi += (BUDZET.utrzymanieKm[kl] || 0) * km;
  const przychod = przychody.map(([n, v]) => [n, zaokr(v)]), koszty = [['Utrzymanie dróg', zaokr(drogi)]];
  if (budowle > 0) koszty.push(['Utrzymanie budowli', zaokr(budowle)]);
  if (polaczenia > 0) koszty.push(['Utrzymanie linii i rur', zaokr(polaczenia)]);
  if (roboty > 0) koszty.push(['Roboty: bazy i naprawy', zaokr(roboty)]);
  if (dwor > 0) koszty.push(['Utrzymanie dworu', zaokr(dwor)]);
  if (raty > 0) koszty.push(['Raty pożyczek', zaokr(raty)]);
  const suma = (l) => l.reduce((s, [, v]) => s + v, 0);
  return { przychod, koszty, roznica: suma(przychod) - suma(koszty) };
}

/** Krok poziomu drogi [m] (jak `POZIOMY.krok` w `poziomyDrog.js`) — dopłata mostu / tunelu z wysokości końców. */
const KROK_POZIOMU = 6;

/**
 * Wartość sieci dróg stanu miasta [kr]: każda krawędź — długość × stawka klasy × (1 + dopłata poziomu ze średniej wysokości
 * końców), każde rondo — stała kwota, każda budowla osobna — jej koszt z katalogu (`BUDOWLE`). Koszt polecenia strony =
 * max(0, wartość po − wartość przed): droga i budowla — ich cena, ulepszenie klasy — różnica stawek, buldożer i obniżenie
 * klasy — 0 (bez zwrotu). Linie energetyczne i rury — cena trasy. Migawka „przed” strony musi nieść też `budowle` i `polaczenia`.
 */
export function wartoscDrog(stan) {
  let v = 0;
  for (const k of stan.krawedzie) {
    const A = stan.wezly[k.a], B = stan.wezly[k.b];
    if (!A || !B || !Number.isFinite(BUDZET.zaMetr[k.klasa])) continue;
    const dl = Math.sqrt((B.x - A.x) ** 2 + (B.y - A.y) ** 2);
    v += kosztDrogi({ klasa: k.klasa, dlugosc: dl, poziom: Math.max(-2, Math.min(3, ((A.z || 0) + (B.z || 0)) / 2 / KROK_POZIOMU)) });
  }
  return v + (stan.ronda ? stan.ronda.length : 0) * BUDZET.rondo + wartoscBudowli(stan) + wartoscPolaczen(stan);
}

/**
 * Podstawa kosztów bilansu ze stanu miasta: km dróg według klasy i utrzymanie budowli; `przychody` — wiersze podatków, `naprawy` — koszt
 * napraw robotów [kr na miesiąc] (dochodzi do utrzymania ich baz), `dwor` — utrzymanie dworu patrycjuszy.
 */
export function bazaBilansu(stan, przychody = null, naprawy = 0, dwor = 0) {
  const drogiKmWgKlasy = {};
  for (const k of stan.krawedzie) {
    const A = stan.wezly[k.a], B = stan.wezly[k.b];
    if (A && B) drogiKmWgKlasy[k.klasa] = (drogiKmWgKlasy[k.klasa] || 0) + Math.sqrt((B.x - A.x) ** 2 + (B.y - A.y) ** 2) / 1000;
  }
  let bazy = 0;
  for (const b of stan.budowle || []) if (GOSPODARKA.budowle[b.rodzaj]?.roboty) bazy += BUDOWLE[b.rodzaj].utrzymanie;
  const baza = { drogiKmWgKlasy }, budowle = utrzymanieBudowli(stan) - bazy;
  if (Array.isArray(przychody)) baza.przychody = przychody;
  if (budowle > 0) baza.budowle = budowle;
  if (bazy + naprawy > 0) baza.roboty = bazy + naprawy;
  if (dwor > 0) baza.dwor = dwor;
  const linie = utrzymaniePolaczen(stan);
  if (linie > 0) baza.polaczenia = linie;
  return baza;
}

/**
 * Krok czasu gry [s]: po każdym pełnym miesiącu dopisuje różnicę bilansu do konta. `miasto` — podstawa bilansu albo funkcja,
 * która ją zwraca (liczona tylko na koniec miesiąca, nie w każdej klatce). Zwraca liczbę rozliczonych miesięcy.
 * `poMiesiacu(bilans)` — po każdym rozliczeniu; zdarzenia długu do `zd`: { typ: 'dlug', miesiac, zostalo } · { typ: 'pomoc',
 * splacone, konto } · { typ: 'bankructwo' }.
 */
export function krokCzasu(b, dtS, miasto, poMiesiacu = null, zd = []) {
  if (!(dtS > 0)) return 0;
  b.czasMiesiaca += dtS;
  let n = 0;
  while (b.czasMiesiaca >= BUDZET.miesiacS) {
    b.czasMiesiaca -= BUDZET.miesiacS;
    const bil = bilansMiesieczny(typeof miasto === 'function' ? miasto() : miasto);
    b.konto += bil.roznica; b.miesiace++; b.ostatniBilans = bil; n++;
    if (poMiesiacu) poMiesiacu(bil);
    krokDlugu(b, zd);
  }
  return n;
}

/** Dług po rozliczeniu miesiąca: licznik miesięcy pod kreską, pomoc, koniec kolonii. */
function krokDlugu(b, zd) {
  const D = BUDZET.dlug;
  if (b.konto >= 0) { b.podKreska = 0; return; }
  if (b.przegrana) return;
  b.podKreska++;
  if (b.podKreska < D.miesiecy) { zd.push({ typ: 'dlug', miesiac: b.podKreska, zostalo: D.miesiecy - b.podKreska }); return; }
  if (b.pomoce < D.razy) {
    zd.push({ typ: 'pomoc', splacone: -b.konto, konto: D.pomoc });
    b.konto = D.pomoc; b.pomoce++; b.podKreska = 0;
  } else { b.przegrana = true; zd.push({ typ: 'bankructwo' }); }
}

/** Zapis: pole opcjonalne `budzet` stanu miasta. */
export const zapiszBudzet = (b) => ({ konto: b.konto, ksiega: b.ksiega.map((w) => ({ ...w })), czasMiesiaca: b.czasMiesiaca, miesiace: b.miesiace, podKreska: b.podKreska, pomoce: b.pomoce, przegrana: b.przegrana });

/** Wczytanie: brak pola (stary zapis) albo zepsute dane → konto startowe. */
export function wczytajBudzet(dane) {
  if (!dane || !Number.isFinite(dane.konto)) return utworzBudzet();
  const b = utworzBudzet(dane.konto);
  if (Array.isArray(dane.ksiega)) b.ksiega = dane.ksiega.filter((w) => w && Number.isFinite(w.koszt)).map((w) => ({ id: w.id ?? null, koszt: zaokr(w.koszt), opis: String(w.opis || '') }));
  if (Number.isFinite(dane.czasMiesiaca)) b.czasMiesiaca = Math.max(0, dane.czasMiesiaca);
  if (Number.isFinite(dane.miesiace)) b.miesiace = dane.miesiace;
  if (Number.isFinite(dane.podKreska)) b.podKreska = dane.podKreska;
  if (Number.isFinite(dane.pomoce)) b.pomoce = dane.pomoce;
  b.przegrana = dane.przegrana === true;
  return b;
}
