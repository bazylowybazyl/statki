// BUDŻET BUDOWY MIASTA (city builder, etap 2 paska budowy — decyzja użytkownika 2026-12-10: „drogi mają kosztować
// pieniądze”). Czysty moduł (bez three i DOM): stan konta, koszt drogi za metr według klasy (+ dopłata za poziom nad / pod
// gruntem i za rondo), pobranie przy budowie, pełny zwrot przy „cofnij”, odmowa przy braku środków, bilans miesięczny
// z czasu gry (podatki od zabudowy − utrzymanie dróg), zapis jako pole OPCJONALNE (brak pola = konto startowe).
// Wszystkie liczby do strojenia w jednej tabeli `BUDZET`.
// AGENT: wpięty w `dema/budowa-miasta.js` (`polecenie()`: koszt = przyrost `wartoscDrog`, odmowa = cofnięcie polecenia,
// zwrot przy `cofnij`; `krokCzasu` w pętli × prędkość czasu; pole `budzet` w `hak.zapisz` / `hak.wczytaj`; `hak.budzet()`
// dla paska). Księga ma tyle wpisów co historia miasta (każde polecenie poza `cofnij` — wpis, choćby za 0).

import { wartoscBudowli, utrzymanieBudowli } from './budowleBudowy.js';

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
  /** Podatki od gotowego budynku na miesiąc według poziomu zabudowy 1–4 [kr]. */
  podatekBudynku: Object.freeze({ 1: 120, 2: 300, 3: 700, 4: 1500 }),
  /** Utrzymanie dróg na miesiąc za km według klasy [kr/km]. */
  utrzymanieKm: Object.freeze({ dojazd: 600, ulica: 1100, aleja: 2400, arteria: 3000 })
});

const zaokr = (v) => Math.round(v);

/** Nowy budżet (konto startowe, pusta księga wydatków). */
export function utworzBudzet(konto = BUDZET.kontoStart) {
  return { konto: zaokr(konto), ksiega: [], czasMiesiaca: 0, miesiace: 0, ostatniBilans: null };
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
 * Bilans miesięczny: przychód z podatków od gotowej zabudowy, koszty utrzymania dróg.
 * Budowle osobne (`budowleBudowy.js`): `budowle` — ich utrzymanie na miesiąc [kr] (wiersz kosztów tylko, gdy są).
 * @param {{ budynkiWgPoziomu?: Record<number, number>, drogiKmWgKlasy?: Record<string, number>, budowle?: number }} miasto
 */
export function bilansMiesieczny({ budynkiWgPoziomu = {}, drogiKmWgKlasy = {}, budowle = 0 } = {}) {
  let podatki = 0;
  for (const [poz, n] of Object.entries(budynkiWgPoziomu)) podatki += (BUDZET.podatekBudynku[poz] || 0) * n;
  let drogi = 0;
  for (const [kl, km] of Object.entries(drogiKmWgKlasy)) drogi += (BUDZET.utrzymanieKm[kl] || 0) * km;
  const przychod = [['Podatki od zabudowy', zaokr(podatki)]], koszty = [['Utrzymanie dróg', zaokr(drogi)]];
  if (budowle > 0) koszty.push(['Utrzymanie budowli', zaokr(budowle)]);
  return { przychod, koszty, roznica: zaokr(podatki) - zaokr(drogi) - zaokr(budowle > 0 ? budowle : 0) };
}

/** Krok poziomu drogi [m] (jak `POZIOMY.krok` w `poziomyDrog.js`) — dopłata mostu / tunelu z wysokości końców. */
const KROK_POZIOMU = 6;

/**
 * Wartość sieci dróg stanu miasta [kr]: każda krawędź — długość × stawka klasy × (1 + dopłata poziomu ze średniej wysokości
 * końców), każde rondo — stała kwota, każda budowla osobna — jej koszt z katalogu (`BUDOWLE`). Koszt polecenia strony =
 * max(0, wartość po − wartość przed): droga i budowla — ich cena, ulepszenie klasy — różnica stawek, buldożer i obniżenie
 * klasy — 0 (bez zwrotu). Migawka „przed” strony musi nieść też `budowle`.
 */
export function wartoscDrog(stan) {
  let v = 0;
  for (const k of stan.krawedzie) {
    const A = stan.wezly[k.a], B = stan.wezly[k.b];
    if (!A || !B || !Number.isFinite(BUDZET.zaMetr[k.klasa])) continue;
    const dl = Math.sqrt((B.x - A.x) ** 2 + (B.y - A.y) ** 2);
    v += kosztDrogi({ klasa: k.klasa, dlugosc: dl, poziom: ((A.z || 0) + (B.z || 0)) / 2 / KROK_POZIOMU });
  }
  return v + (stan.ronda ? stan.ronda.length : 0) * BUDZET.rondo + wartoscBudowli(stan);
}

/**
 * Podstawa bilansu miesięcznego ze stanu miasta: km dróg według klasy i gotowe budynki według poziomu. Stopniowy wzrost
 * (`W` — stan wzrostu): działki gotowe (`st` = 2) każdej strefy z jej poziomem; bez wzrostu — wszystkie budynki stanu.
 */
export function bazaBilansu(stan, W = null) {
  const drogiKmWgKlasy = {}, budynkiWgPoziomu = {};
  for (const k of stan.krawedzie) {
    const A = stan.wezly[k.a], B = stan.wezly[k.b];
    if (A && B) drogiKmWgKlasy[k.klasa] = (drogiKmWgKlasy[k.klasa] || 0) + Math.sqrt((B.x - A.x) ** 2 + (B.y - A.y) ** 2) / 1000;
  }
  if (W && W.strefy) {
    for (const z of Object.values(W.strefy)) {
      let n = 0;
      for (const q of z.e || []) if (q.st === 2) n++;
      if (n) budynkiWgPoziomu[z.poziom] = (budynkiWgPoziomu[z.poziom] || 0) + n;
    }
  } else for (const b of stan.budynki || []) budynkiWgPoziomu[b.poziom] = (budynkiWgPoziomu[b.poziom] || 0) + 1;
  const budowle = utrzymanieBudowli(stan);
  return budowle > 0 ? { budynkiWgPoziomu, drogiKmWgKlasy, budowle } : { budynkiWgPoziomu, drogiKmWgKlasy };
}

/**
 * Krok czasu gry [s]: po każdym pełnym miesiącu dopisuje różnicę bilansu do konta. `miasto` — podstawa bilansu albo funkcja,
 * która ją zwraca (liczona tylko na koniec miesiąca, nie w każdej klatce). Zwraca liczbę rozliczonych miesięcy.
 */
export function krokCzasu(b, dtS, miasto) {
  if (!(dtS > 0)) return 0;
  b.czasMiesiaca += dtS;
  let n = 0;
  while (b.czasMiesiaca >= BUDZET.miesiacS) {
    b.czasMiesiaca -= BUDZET.miesiacS;
    const bil = bilansMiesieczny(typeof miasto === 'function' ? miasto() : miasto);
    b.konto += bil.roznica; b.miesiace++; b.ostatniBilans = bil; n++;
  }
  return n;
}

/** Zapis: pole opcjonalne `budzet` stanu miasta. */
export const zapiszBudzet = (b) => ({ konto: b.konto, ksiega: b.ksiega.map((w) => ({ ...w })), czasMiesiaca: b.czasMiesiaca, miesiace: b.miesiace });

/** Wczytanie: brak pola (stary zapis) albo zepsute dane → konto startowe. */
export function wczytajBudzet(dane) {
  if (!dane || !Number.isFinite(dane.konto)) return utworzBudzet();
  const b = utworzBudzet(dane.konto);
  if (Array.isArray(dane.ksiega)) b.ksiega = dane.ksiega.filter((w) => w && Number.isFinite(w.koszt)).map((w) => ({ id: w.id ?? null, koszt: zaokr(w.koszt), opis: String(w.opis || '') }));
  if (Number.isFinite(dane.czasMiesiaca)) b.czasMiesiaca = Math.max(0, dane.czasMiesiaca);
  if (Number.isFinite(dane.miesiace)) b.miesiace = dane.miesiace;
  return b;
}
