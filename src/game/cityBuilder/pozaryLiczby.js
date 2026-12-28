// City builder — POŻARY, LICZBY: jak często się pali, jak szybko rośnie ogień, co umieją wozy, ile kosztuje odbudowa. Wszystko do
// strojenia w jednym miejscu; logika — `pozaryMiasta.js`. Czysty JS, bez three, DOM i Math.random. Czasy w sekundach czasu gry.
const z = Object.freeze;

export const POZARY = z({
  /**
   * ZASADY DLA GRACZA, domyślne, dopóki użytkownik ich nie oceni po teście: `wlaczone` — nowe miasto ma pożary (gracz może je wyłączyć), `ostrzezenie` — tyle
   * sekund przed pierwszym pożarem (doba); przychodzi przy tylu mieszkańcach, przy ilu dom zaczyna pytać o straż. Nikt nie ginie: ruina zachowuje się
   * jak `plac`, ludzie czekają i wracają (`oznacz` w `pozaryMiasta.js`).
   */
  wlaczone: true, ostrzezenie: 1800,

  /**
   * SZANSA: `naDobe` × waga rodzaju × wielkość × (1000 / mieszkańcy)^`wzrost` na budynek i dobę. Ujemna potęga trzyma duże miasto w ryzach:
   * cztery razy większe miasto ma ok. dwa razy więcej pożarów, a nie cztery razy. `co` — budynek losuje co tyle sekund, `odstep` — najkrótsza
   * przerwa między dwoma nowymi ogniskami, `naraz` — jedno ognisko i następne na każde `naOgnisko` mieszkańców, najwyżej `maks`.
   */
  szansa: z({ naDobe: 0.012, wzrost: 0.45, co: 10, odstep: 90, naOgnisko: 5000, maks: 4 }),
  /** Waga rodzaju: najpierw klocek budowli, potem typ strefy. Czego tu nie ma (parki, straż, cytadela), to się nie pali. */
  waga: z({
    elektrownia: 8, 'mala-elektrownia': 8, 'magazyn-energii': 4, magazyn: 4, 'kasyno-male': 4, 'kasyno-lodzik': 3, 'kasyno-miejskie': 4, 'kasyno-luksusowe': 3,
    'hotel-tani': 2, 'hotel-miejski': 1.2, 'hotel-luksusowy': 1, oczyszczalnia: 1, 'port-kolonistow': 1.5, 'stacja-aut': 1.5, 'baza-robotow': 2,
    szkola: 0.7, uczelnia: 0.7, szpital: 0.5, przychodnia: 0.5, ratusz: 0.5, bank: 0.5, komisariat: 0.5, posterunek: 0.5, 'stadion-maly': 1, 'stadion-duzy': 1, 'stadion-galaktyczny': 1,
    przemyslowa: 5, handlowa: 1.3, mieszkaniowa: 1, biurowa: 0.35
  }),
  /** Mnożniki szansy. `stare` — pełny dom starszy niż `wiek` s, który nie urósł ponad poziom 1; `zaloga` — mniej niż połowa obsady. */
  mnoznik: z({ stare: 2, wiek: 3600, pelny: 0.9, bezWody: 2, zaloga: 1.5, straz: 0.65 }),

  /**
   * OGIEŃ: `sila` rośnie do 1 przez `rozwoj` s (duży budynek wolniej, do `duzy` razy; elektrownia i magazyn mają własne gaśnice — `gasnica` razy). Pierwsze
   * `zgloszenie` s nikt go nie widzi. Fazy zaczynają się od siły `maly` i `caly`. `spalone` rośnie o sila² / `wypala` na sekundę.
   * Od siły `zamyka` budynek nie działa.
   */
  ogien: z({ rozwoj: 270, duzy: 1.7, gasnica: 1.8, zgloszenie: 12, maly: 0.12, caly: 0.55, wypala: 220, zamyka: 0.3, dopala: 90 }),
  /**
   * GASZENIE: jeden wóz zbija `woz` siły na sekundę; budynek bez wody w sieci — część `bezWody`. Wozów trzeba: jeden, od siły `drugi` dwa, a gdy
   * budynek jest szerszy niż `duzy` m (pół boku) — od małego ognia o jeden więcej (do iskry jedzie jeden, żeby remiza nie została pusta). `wylaczone` s — tak gaśnie ogień, gdy gracz wyłączy pożary.
   */
  gaszenie: z({ woz: 0.009, bezWody: 0.6, drugi: 0.45, duzy: 45, wylaczone: 15 }),
  /**
   * ŹRÓDŁA prądu i wody nigdy nie spłoną do końca, bo jedna ruina zatrzymałaby całe miasto. Od siły `od` stają, własna instalacja gasi pełny ogień w `gasi` s,
   * a po `naprawa` s znów działają: razem krócej niż 45 s. Po 60 s bez prądu zakłady zwalniają ludzi, a po 90 s miasto zaczyna pustoszeć. Kto nie ma straży, płaci za spaloną część `strata`.
   */
  zrodla: z({ od: 0.35, gasi: 60, naprawa: 15, strata: 0.3 }),
  /** Wozy bez ruchu ulicznego (testy, miasto bez agentów): wyjazd + minuty po pustej drodze × `naMinute` s. Wóz w drodze dłużej niż `zgubiony` s nie liczy się. */
  wozy: z({ wyjazd: 15, naMinute: 25, zgubiony: 900 }),

  /**
   * PRZESKOK na sąsiada: od siły `od`, co `co` s z szansą `szansa` (przy wozie na miejscu × `przyWozie`), gdy ściany dzieli najwyżej `m` metrów.
   * Jedno ognisko obejmie razem najwyżej `razem` budynków, żeby nigdy nie spłonęło całe miasto.
   */
  przeskok: z({ od: 0.7, co: 10, szansa: 0.1, przyWozie: 0.15, m: 14, razem: 4 }),

  /**
   * NAPRAWA budynku, który ocalał: `naprawa` s + `naprawaSpalone` × część spalona. RUINA: `sprzatanie` s, potem drukarki budują `odbudowa` s + `naOsobe` s
   * za każde mieszkanie albo etat, najwyżej `najdluzej` s. KOSZT całego budynku: mieszkanie i etat [kr], budowla osobna — część `budowla` jej ceny, nigdy mniej niż `najmniej`.
   */
  po: z({ naprawa: 25, naprawaSpalone: 160, sprzatanie: 60, odbudowa: 60, naOsobe: 0.4, najdluzej: 240 }),
  koszt: z({ mieszkanie: 400, etat: 350, budowla: 0.35, najmniej: 6000 }),
  /** Ile zakończonych pożarów pamięta panel. */
  historia: 24
});
export const FAZY_POZARU = z(['iskra', 'maly', 'caly', 'dogaszanie', 'slad', 'odbudowa']);
