// Budowa miasta — PARKI na stronie: zamienia budowlę z `obraz: 'park'` na to, co strona już umie rysować. Kawałki gruntu idą do `grunt`,
// ławki, ludzie i drzewa do propów stref, a architektura do partii budynków jako kilka rekordów zamiast jednego. Układ liczy
// `src/game/cityBuilder/parkiBudowy.js`. Nie powstaje tu żadna siatka, materiał ani rysunek.
//
// STAN (`krok`): bez prądu, wody albo drogi miasteczko gaśnie od razu, a urządzenia wytracają prędkość i stają. Po przywróceniu ruszają dokładnie
// stamtąd, gdzie stanęły. Ludzi jest tylu, ilu przyszło gości (w budowie nikogo), a przychodzą i odchodzą po kilku. Zegar budowli to jedna liczba w rekordzie partii
// (`zegarBudowli` w `ruchTn.js`), więc poza samym hamowaniem i rozpędzaniem nic nie liczy się co klatkę.
import { BUDOWLE } from '../../src/game/cityBuilder/budowleBudowy.js';
import { ulozPark } from '../../src/game/cityBuilder/parkiBudowy.js';

export const jestParkiem = (b) => BUDOWLE[b?.rodzaj]?.obraz === 'park';

/** Co ile sekund strony pytać o stan, ile trwa pełne zatrzymanie [s czasu miasta], jaka część ludzi jest zawsze i ilu najwyżej zmienia się naraz. */
const STAN = Object.freeze({ co: 0.5, hamowanie: 7, zawsze: 0.3, naraz: 0.06 }), NIEWIDOCZNY = 1e-6;
/** Ilu ludzi z `n` widać przy frekwencji `pelne` 0…1: pusty park też ma spacerowiczów, a pierwsi goście zmieniają go najbardziej. */
export const widacLudzi = (n, pelne) => Math.round(n * (STAN.zawsze + (1 - STAN.zawsze) * Math.sqrt(Math.min(1, Math.max(0, pelne)))));
const ulamek = (v) => v - Math.floor(v);

/** `grunt` — `utworzGrunt`, `las` — stan lasu i propów strony (`L`) albo null. */
export function utworzParki({ grunt, las = null }) {
  const stoja = new Map();                        // id budowli → układ
  const klucz = (id) => `park|${id}`;
  let doPytania = 0, zywe = false;                // `zywe` — strona woła `krok`; bez tego park stoi z kompletem ludzi
  /** Ludzie o numerach od `a` do `b` pojawiają się albo znikają; `U.goscie` ma stałą kolejność, więc te same osoby stoją w tych samych miejscach. */
  function ustawLudzi(U, ile) {
    const { goscie, S } = U, a = Math.min(S.ile, ile), b = Math.max(S.ile, ile);
    for (let i = a; i < b; i++) goscie[i].skala = ile > S.ile ? goscie[i].skala0 : NIEWIDOCZNY;
    S.ile = ile;
    return goscie.slice(a, b);
  }
  return {
    /**
     * Klatka: `dt` [s strony], `predkosc` czasu miasta (0 to pauza). `stan(id)` → { dziala, pelne 0…1 } albo null (bez gospodarki park działa i jest
     * pełny), `wBudowie(id rekordu)` — trwa druk, `ustawZegary(id rekordów, liczba)` — zegar części w partiach (`zegarBudowli`), `faza()` — wspólna
     * faza ruchu, `baza` — jej okres [s].
     */
    krok(dt, predkosc, { stan, wBudowie = () => false, ustawZegary, faza, baza }) {
      zywe = true; const czas = dt * predkosc; if (!(czas > 0)) return;
      const pytaj = (doPytania -= dt) <= 0; if (pytaj) doPytania = STAN.co;
      for (const [id, U] of stoja) {
        const S = U.S, dzialal = S.dziala;
        if (pytaj) {
          const budowa = wBudowie(U.drukowane[0]?.id), w = budowa ? null : stan(id), n = U.goscie.length; S.dziala = w ? w.dziala : true;
          const cel = budowa ? 0 : w ? widacLudzi(n, w.dziala ? w.pelne : 0) : n, najwyzej = Math.max(1, Math.round(n * STAN.naraz));
          if (cel !== S.ile) las?.propy?.odswiezSkale?.(ustawLudzi(U, S.ile + Math.max(-najwyzej, Math.min(najwyzej, cel - S.ile))));
        }
        if (S.dziala !== dzialal) grunt.swiatlaStrefy?.(klucz(id), S.dziala);             // światła alejek i placów
        const cel = S.dziala ? 1 : 0;
        if ((S.v === cel && S.dziala === dzialal) || !U.zegarowe.length) continue;
        if (S.v === 0 && cel) S.spoznienie = ulamek(faza() - S.stoiW);                    // rusza dokładnie stamtąd, gdzie stanęło
        const v0 = S.v; S.v = U.ruchome ? (cel ? Math.min(1, v0 + czas / STAN.hamowanie) : Math.max(0, v0 - czas / STAN.hamowanie)) : cel;
        S.spoznienie = ulamek(S.spoznienie + (1 - (v0 + S.v) / 2) * czas / baza);
        S.stoiW = ulamek(faza() - S.spoznienie);
        ustawZegary(U.zegarowe, S.dziala ? 1 + S.spoznienie : -1 - S.stoiW);              // poniżej zera światła są zgaszone
      }
    },
    /** Układ stojącego parku albo null: `wejscia`, `odwiedzajacy`, `liczby`. */
    uklad: (id) => stoja.get(id) || null,
    /** Rekordy, które przy budowie się drukują (pusta lista poza parkiem). Zieleń przyjeżdża gotowa: krzew pod linią druku świecił jak lampa. */
    czesci: (id) => stoja.get(id)?.drukowane || [],
    /** Stawia park. `teren` — `TerenPlanety` albo null. Zwraca { rekordy, brudne }: co dołożyć do partii i które kawałki gruntu przebudować. */
    dodaj(b, teren) {
      const U = ulozPark(b, { teren, ...(las ? { gatunki: las.gatunki } : {}) });
      for (const r of U.czesci) r.bezCokolu = true;   // stoją na własnych tarasach, stopy modeli sięgają pod grunt
      U.goscie = U.propy.filter((q) => q.rodzina === 'czlowiek').sort((q, r) => ulamek(q.ziarno * 7.13) - ulamek(r.ziarno * 7.13));
      U.S = { dziala: true, v: 1, spoznienie: 0, stoiW: 0, ile: zywe ? 0 : U.goscie.length };
      U.goscie.forEach((q, i) => { q.skala0 = q.skala || 1; if (i >= U.S.ile) q.skala = NIEWIDOCZNY; });
      U.drukowane = U.czesci.filter((r) => !/krzewy|kwiaty|zywoplot|drzewko|lezaki|staw|kanal/.test(r.model));
      U.zegarowe = U.czesci.filter((r) => !/krzewy|kwiaty|zywoplot/.test(r.model)).map((r) => r.id); U.ruchome = U.czesci.some((r) => /lunapark/.test(r.model));
      stoja.set(b.id, U);
      las?.propyStref.set(klucz(b.id), U.propy);
      return { rekordy: U.czesci, brudne: grunt.ustawStrefe(klucz(b.id), U.kawalki) };
    },
    usun(b) {
      const U = stoja.get(b.id);
      if (!U) return { rekordy: [], brudne: [] };
      stoja.delete(b.id); las?.propyStref.delete(klucz(b.id));
      return { rekordy: U.czesci, brudne: grunt.ustawStrefe(klucz(b.id), null) };
    }
  };
}
