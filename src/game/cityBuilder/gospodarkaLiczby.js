// City builder — GOSPODARKA MIASTA, LICZBY: ile osób mieści dom, ile daje pracy fabryka i sklep, ile budynek bierze prądu
// i wody, co daje cytadela i budowle osobne, progi zadowolenia, renomy i statków z kolonistami. Wszystko do strojenia
// w jednym miejscu; logika — `gospodarkaBudowy.js` (opis całości w jego nagłówku). Czysty JS, bez three, DOM i Math.random.
//
// Wielkość budynku liczy się z KATALOGU (klocek → rodzaj zabudowy i liczba pięter), nie z wysokości modelu — wygląd nie zmienia
// wyniku gry.
import { GLEBOKIE_TN, GLEBOKIE_HANDLU_TN, GLEBOKIE_BIUR_TN } from './katalogBudowy.js';
import { GOSPODARKA_ROZRYWKI } from './rozrywkaLiczby.js';

const z = Object.freeze;

export const GOSPODARKA = z({
  /** Wersja zapisu i krok logiki [s czasu gry]. */
  wersja: 1, krok: 1,

  /**
   * CYTADELA: pionierzy na pokładzie, etaty portu, moc i woda dla miasta, `handel` — etaty jej własnych sklepów (pierwszym osadnikom
   * wystarczają), `nocleg` — ilu ludzi bez domu może w niej zostać bez końca.
   */
  cytadela: z({ pionierzy: 500, praca: 300, prad: 5000, woda: 1000, handel: 80, nocleg: 500 }),

  /** Powierzchnia brutto domu na osobę [m²]; `pracuje` z każdych `z` osób pracuje (reszta — dzieci i starsi). */
  naOsobe: 80,
  pracujacy: z({ pracuje: 3, z: 5 }),
  /** Etat w sklepie i w biurze [m² brutto]. */
  naEtat: z({ handlowa: 75, biurowa: 35 }),

  /** Zużycie: prąd [kW] i woda ze ściekami [m³ na dobę] na mieszkańca i na obsadzony etat; `puste` — część zużycia pustego budynku. */
  zuzycie: z({
    osoba: z({ prad: 1, woda: 0.25 }), patrycjusz: z({ prad: 4, woda: 1 }),
    handlowa: z({ prad: 3, woda: 0.3 }), biurowa: z({ prad: 1.5, woda: 0.1 }), przemyslowa: z({ prad: 8, woda: 1 }),
    puste: 0.03
  }),
  /**
   * BUDOWLE OSOBNE (`BUDOWLE` w `budowleBudowy.js`): `daje` / `bierze` prąd [kW] i wodę [m³ na dobę], `praca` — etaty, `usluga` —
   * którą usługę dowozi, `pilne` — część załogi obsadzana przed innymi miejscami pracy, `zasieg` — minuty dojazdu, gdy inny niż zwykły (`zadowolenie.usluga.minuty`), `roboty` — miejsca w bazie robotów, `ciezkie` — pracują tu ciężkie roboty na kołach, `odzysk` — wszystkie razem oddają najwyżej tyle zużycia miasta, `wiatr` i `brzeg` — moc zależy od miejsca (`gospodarkaWiatr.js`). Woda stacji płynie tylko, gdy stacja ma prąd.
   */
  budowle: z({
    'stacja-mediow': z({ daje: z({ prad: 0, woda: 2000 }), bierze: z({ prad: 250, woda: 0 }), praca: 12, usluga: null }),
    elektrownia: z({ daje: z({ prad: 60000, woda: 0 }), bierze: z({ prad: 0, woda: 200 }), praca: 60, usluga: null }),
    turbina: z({ daje: z({ prad: 3000, woda: 0 }), bierze: z({ prad: 0, woda: 0 }), praca: 0, usluga: null, wiatr: true }),
    'mala-elektrownia': z({ daje: z({ prad: 15000, woda: 0 }), bierze: z({ prad: 0, woda: 60 }), praca: 20, usluga: null }),
    // `slonce`: 4,5 MW to średnia z doby, w południe 10,2 MW, w nocy nic (`gospodarkaEnergia.js`)
    'farma-sloneczna': z({ daje: z({ prad: 4500, woda: 0 }), bierze: z({ prad: 0, woda: 0 }), praca: 4, usluga: null, slonce: true }),
    // `magazyn`: pojemność [kWh] i moc ładowania / oddawania [kW]; jeden magazyn przeprowadza przez noc jedną farmę
    'magazyn-energii': z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 0, woda: 0 }), praca: 2, usluga: null, magazyn: z({ pojemnosc: 45000, moc: 6000 }) }),
    'ujecie-wody': z({ daje: z({ prad: 0, woda: 9000 }), bierze: z({ prad: 900, woda: 0 }), praca: 24, usluga: null, brzeg: true }),
    oczyszczalnia: z({ daje: z({ prad: 0, woda: 5000 }), bierze: z({ prad: 700, woda: 0 }), praca: 30, usluga: null, odzysk: 0.5 }),
    magazyn: z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 120, woda: 5 }), praca: 40, usluga: null, ciezkie: true }),
    komisariat: z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 80, woda: 10 }), praca: 30, usluga: 'policja' }),
    'straz-pozarna': z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 80, woda: 20 }), praca: 30, usluga: 'straz' }),
    szpital: z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 400, woda: 100 }), praca: 140, usluga: 'szpital' }),
    przychodnia: z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 90, woda: 25 }), praca: 30, usluga: 'szpital', zasieg: 4 }),
    posterunek: z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 30, woda: 5 }), praca: 10, usluga: 'policja', zasieg: 4 }),
    // pożyczki — `bankMiasta.js`
    bank: z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 100, woda: 10 }), praca: 40, usluga: null, pilne: 0.5 }),
    // `statek` — tyle miejsc więcej na statku z osadnikami (`miejscaTeraz`)
    'port-kolonistow': z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 600, woda: 120 }), praca: 60, usluga: null, statek: 150 }),
    szkola: z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 120, woda: 40 }), praca: 45, usluga: 'szkola' }),
    // szkoła o dwa razy większym zasięgu
    uczelnia: z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 700, woda: 220 }), praca: 160, usluga: 'szkola', zasieg: 16 }),
    'stacja-aut': z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 300, woda: 30 }), praca: 18, usluga: null, pilne: 0.5, loty: true }),
    // `ratusz` — czynny (prąd, woda, połowa załogi) dodaje `zadowolenie.ratusz` każdemu domowi
    ratusz: z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 900, woda: 200 }), praca: 150, usluga: null, pilne: 0.5, ratusz: true }),
    'baza-robotow': z({ daje: z({ prad: 0, woda: 0 }), bierze: z({ prad: 50, woda: 5 }), praca: 10, usluga: null, roboty: 200 }),
    ...GOSPODARKA_ROZRYWKI
  }),

  /** SKLEPY: tyle etatów handlu potrzebuje jeden mieszkaniec; sklepy zatrudniają najwyżej `zapas` × potrzeba (klienci). */
  handel: z({ naMieszkanca: 0.16, zapas: 1.25 }),

  /**
   * ZADOWOLENIE domu (0–100): `baza` + punkty. `praca` — wszyscy zatrudnieni / nikt; `dojazd` — `plus` do `dobry` minut, potem `naMin`
   * za minutę do `minus`; `sklep` — w zasięgu / poza (minuty); `usluga` — w zasięgu / poza, od liczby mieszkańców `od`; `wolno` — wóz jedzie średnio
   * dłużej niż `od` minut: `naMin` punktu mniej za minutę, do `minus` (liczy się od `wyjazdow` wyjazdów);
   * `fabryka` — najgorzej tuż obok, zero od `m` metrów. `tau` — jak szybko dom się przyzwyczaja [s].
   */
  zadowolenie: z({
    baza: 50, tau: 30, prad: -40, woda: -40,
    praca: z({ plus: 12, minus: -35 }),
    dojazd: z({ plus: 10, dobry: 5, naMin: 2, minus: -20 }),
    sklep: z({ plus: 10, minus: -10, minuty: 8 }),
    usluga: z({ plus: 5, minus: -10, minuty: 8, od: z({ straz: 1000, policja: 1500, szpital: 2500, szkola: 3500 }), wolno: z({ od: 5, naMin: 2, minus: -3, wyjazdow: 3 }) }),
    fabryka: z({ minus: -15, m: 130 }),
    ratusz: 4,
    /** Widok z domu (część punktów wody i wzgórza) i baza robotów obok — zwykli mieszkańcy. */
    widok: 0.25, roboty: z({ minus: -6, m: 340 }),
    /**
     * PATRYCJUSZE liczą inaczej: `miejsce` — punkty za każdy punkt wartości ponad (poniżej) `od`, w granicach; `fabryka` × , `roboty` obok,
     * `sluzba` — nikt / wszyscy, `luksus` — sklepy poziomu 2+ w `minuty` albo nie; `prog` odejścia.
     */
    patrycjusz: z({ miejsce: z({ od: 70, za: 1.2, minus: -40, plus: 10 }), fabryka: 2, roboty: -25, sluzba: z({ minus: -30, plus: 5 }), luksus: z({ minus: -10, plus: 5, minuty: 10 }), prog: 45 })
  }),
  /** Odejście: zadowolenie poniżej `prog` przez `po` s → co `co` s odlatuje `czesc` domu; do takiego domu nikt się nie wprowadza. */
  odejscie: z({ prog: 30, po: 60, co: 10, czesc: 0.08 }),
  /** Zakład bez prądu albo wody zwalnia ludzi po tylu sekundach. */
  zwolnienia: 60,
  /** Ktoś bez domu ponad nocleg cytadeli odlatuje po tylu sekundach. */
  bezDomu: 240,
  /** Najwięcej na krok logiki: przeprowadzki z cytadeli [osób], porównania dom–zakład przy szukaniu pracy i budynek–budynek w otoczeniu,
   * po zmianie korków: dojazdy ludzi i nowe szukania tras. */
  naKrok: z({ przeprowadzki: 20, praca: 8000, otoczenie: 12000, dojazdy: 2500, trasy: 12 }),

  /** RENOMA kolonii (0–100): start, opóźnienie za średnim zadowoleniem [s], `odlot` — ile punktów zabrałby odlot całego miasta. */
  renoma: z({ start: 50, tau: 120, odlot: 200 }),
  /**
   * STATKI z kolonistami: co `co` s (pierwszy po tylu od pierwszego domu); `klasy` — miejsca od liczby mieszkańców. Chętni = miejsca ×
   * renoma (zero przy `zero`, komplet przy `komplet`) × praca (`bezPracy` — część, która przyleci mimo braku etatów). `porty` — ile portów kolonistów naraz powiększa statek.
   */
  statek: z({ co: 45, klasy: z([z({ od: 0, miejsca: 120 }), z({ od: 1000, miejsca: 200 }), z({ od: 3000, miejsca: 320 })]), zero: 20, komplet: 80, bezPracy: 0.2, porty: 2 }),

  /**
   * POZIOMY zabudowy: część zajętych mieszkań / obsadzonych etatów, której strefa potrzebuje, żeby urosnąć, część zatrudnionych
   * mieszkańców (od poziomu 2) i renoma poziomu 4.
   */
  poziomy: z({ zajete: 0.7, zatrudnieni: 0.85, renoma4: 70 }),
  /** Próbka historii co tyle sekund i ile próbek. */
  historia: z({ co: 10, ile: 360 })
});

/** Usługi, które widzi zadowolenie (kolejność pól w rekordzie domu); poziom 3 zabudowy wymaga pierwszych `USLUG_POZIOMU`. */
export const USLUGI = z(['straz', 'policja', 'szpital', 'szkola']);
export const USLUG_POZIOMU = 3;
export const NAZWY_USLUG = z({ straz: 'straż pożarna', policja: 'policja', szpital: 'szpital', szkola: 'szkoła' });

/** Piętra i część rzutu pod dachem według klasy elementu pierzei i typu elementu głębokiego. */
const PIETRA = z({ d: 3, n: 6, w: 11, h: 28, m: 110, gn: 7, gw: 12 });
const POKRYCIE = z({ pz: 0.75, sz: 0.55, pg: 0.6, kw: 0.5, wp: 0.35, dw: 0.4, os: 0.3 });
/** Fabryki: etaty na działkę (zakład, warsztat, huta, kombinat). */
const FABRYKI = z({ 'tn-f-52x54': 40, 'tn-fz-78x54': 60, 'tn-fh-104': 200, 'tn-fk-156': 600 });

const pamiecKlockow = new Map();
/** Powierzchnia brutto budynku [m²] z klocka katalogu i rzutu działki. */
export function powierzchniaBudynku(klocek, dl, gl) {
  let w = pamiecKlockow.get(klocek);
  if (w === undefined) { w = wspolczynnik(String(klocek || '')); pamiecKlockow.set(klocek, w); }
  return dl * gl * w;
}
/** Piętra × pokrycie rzutu dla klocka. */
function wspolczynnik(k) {
  const g = GLEBOKIE_TN[k];
  if (g) return PIETRA[g.klasa] * (POKRYCIE[g.typ] ?? 0.5);
  const h = GLEBOKIE_HANDLU_TN[k];
  if (h) return (h.klasa === 'd' ? 1.5 : h.klasa === 'n' ? 3 : 5) * 0.6;       // sklepy: pawilon, galeria, centrum
  const b = GLEBOKIE_BIUR_TN[k];
  if (b) return b.kond;                                                         // biura Terra Novy: powierzchnia pięter ÷ działka, zmierzona z modelu
  let m = /^lz-pz-\d+-([nwhm])$/.exec(k);
  if (m) return PIETRA[m[1]] * POKRYCIE.pz;
  m = /^tn-pg-\d+-([nw])$/.exec(k);
  if (m) return PIETRA[`g${m[1]}`] * POKRYCIE.pg;
  if (k.startsWith('tn-sz-')) return PIETRA.d * POKRYCIE.sz;
  if (k.startsWith('tn-hs-')) return 2 * POKRYCIE.pz;
  if (k.startsWith('ccg-wieza')) return 40 * POKRYCIE.pz;
  if (k.startsWith('kwartal-')) return 4 * 0.5;
  return 3 * 0.5;
}

/** Mieszkania i etaty budynku strefy: { m, p }. */
export function pojemnoscBudynku(typ, klocek, dl, gl) {
  if (typ === 'przemyslowa') return { m: 0, p: FABRYKI[klocek] ?? Math.max(5, Math.round((dl * gl) / 80)) };
  const pow = powierzchniaBudynku(klocek, dl, gl);
  if (typ === 'mieszkaniowa') return { m: Math.max(2, Math.round(pow / GOSPODARKA.naOsobe)), p: 0 };
  return { m: 0, p: Math.max(4, Math.round(pow / (GOSPODARKA.naEtat[typ] ?? 50))) };
}

/** Miejsca na statku przy liczbie mieszkańców `ludnosc`. */
export function miejscaStatku(ludnosc) {
  let m = 0;
  for (const k of GOSPODARKA.statek.klasy) if (ludnosc >= k.od) m = k.miejsca;
  return m;
}
