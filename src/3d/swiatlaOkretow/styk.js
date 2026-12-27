// ============================================================
// ŚWIATŁA OKRĘTÓW — STYK DWÓCH CZĘŚCI (moduł czysty: bez three i DOM).
//
// Jedna lampa = jeden rekord. OPRAWY (miejsca na modelach, poza 3D, moc, zachowanie) piszą rekordy raz na klatkę, OBRAZ (plama na
// powierzchniach, snop, cień, soczewka, bryła lampy) tylko je czyta. Kąt, barwa i migotanie zgadzają się więc wszędzie same.
//
// Położenia i płaszczyzna są w SCENIE (X = x gry, Y = −y gry, Z w górę) w double. Do shadera idą dopiero różnice względem początku
// siatki świateł albo oka, policzone na CPU. Zero w mocy wyłącza daną drogę: I — plama, J — snop, S — soczewka, BRYLA — obudowa.
// ============================================================

/** Rodzaj lampy: wybiera kolejność przydziału map cienia i kształt obudowy. */
export const RODZAJ = Object.freeze({ REFLEKTOR: 0, SZUKACZ: 1, PODSWIETLENIE: 2, NAWIGACYJNA: 3, OPRAWA: 4 });
/** Cień rzucany przez okręty w świetle lampy: bez mapy, mała (256), duża (512). */
export const CIEN = Object.freeze({ BRAK: 0, MALY: 1, DUZY: 2 });

/** Miejsca pól w rekordzie. */
export const POLE = Object.freeze({
  X: 0, Y: 1, Z: 2,            // środek szkła [j.]
  AX: 3, AY: 4, AZ: 5,         // oś świecenia, jednostkowa
  GX: 6, GY: 7, GZ: 8,         // „góra” lampy: jednostkowa, prostopadła do osi (obudowa i spłaszczona wiązka)
  TB: 9, TG: 10,               // tangens połowy kąta wiązki w bok i w stronę góry; okrągła wiązka: TB = TG
  SZKLO: 11,                   // promień szkła [j.]
  R: 12,                       // zasięg od szkła [j.]
  CR: 13, CG: 14, CB: 15,      // barwa liniowa, największa składowa 1
  I: 16,                       // moc plamy (jednostki siatki świateł); 0 — nie oświetla powierzchni
  J: 17,                       // jasność snopu tuż przy szkle, widzianego z boku w próżni; 0 — bez snopu
  S: 18,                       // jasność szkła (1 = pełna moc reflektora); 0 — bez soczewki
  RODZAJ: 19, CIEN: 20,
  OKRET: 21,                   // numer w `swiat.obrazy`; −1 — oprawa nieruchoma. Kadłub tego okrętu nie rzuca cienia w świetle
                               // własnych reflektorów (stoją na dziobie z pustym polem przed sobą), a w świetle SZUKACZA rzuca.
  SIGMA: 22, RDZEN: 23,        // gorący środek: szerokość w ułamkach brzegu wiązki i jego udział w mocy
  NX: 24, NY: 25, NZ: 26, ND: 27,   // ściana, za którą światło nie przechodzi: widać punkty N·X + ND ≥ 0; domyślnie 0, 0, 0, 1
  OSIOWO: 28, BOKIEM: 29,      // soczewka: jasność na wprost i z boku (mnożniki S)
  BRYLA: 30,                   // 1 — rysuj obudowę lampy
  ZAR: 31,                     // 0…1 rozgrzanie szkła: narasta przy zapalaniu, stygnie po zgaszeniu
  PX: 32,                      // długość okrętu na ekranie [px CSS] — pierwszeństwo do map cienia
  ID: 33,                      // stały numer lampy: ta sama lampa trzyma swój kafel cienia między klatkami
  WYS: 34,                     // jak wysoko szkło stoi nad blachą, wzdłuż „góry” [j.] — długość nogi obudowy
  SNOP: 35,                    // jaką część zasięgu widać jako snop (rośnie od lampy przy zapalaniu); 0 — całą
  SUFIT: 36                    // miękki limit jasności na powierzchni, 0 — domyślny dla rodzaju lampy
});
export const KROK_REKORDU = 37;
export const MAX_REKORDOW = 640;

/** Lista lamp klatki. `zacznij()` → `nowy()` i pola przez `POLE` … Bez alokacji po utworzeniu. */
export class RekordySwiatel {
  constructor(max = MAX_REKORDOW) {
    this.max = max;
    this.dane = new Float64Array(max * KROK_REKORDU);
    this.n = 0;
    this.pominiete = 0;
  }

  zacznij() { this.n = 0; this.pominiete = 0; }

  /** Nowy rekord z zerami (bez ściany, bez okrętu) → początek w `dane` albo −1, gdy lista jest pełna. */
  nowy() {
    if (this.n >= this.max) { this.pominiete++; return -1; }
    const o = this.n++ * KROK_REKORDU, D = this.dane;
    for (let i = 0; i < KROK_REKORDU; i++) D[o + i] = 0;
    D[o + POLE.ND] = 1; D[o + POLE.OKRET] = -1;
    return o;
  }
}

/** Najwięcej ścian (`wej.sciany`), kłębów dymu (`wej.osrodek.kule`) i pudeł rzucających cień (`wej.pudla`). */
export const MAX_SCIAN = 16, MAX_KUL = 8, MAX_PUDEL = 32;

/** Wejście modułu, wspólne dla gry i strony podglądu. Pola przepisuje się co klatkę przed `Core3D.render()`. */
export function utworzWejscie() {
  return {
    /** Światła włączone. Powrót na `true` daje od razu pełną moc, także przy stojącym zegarze. */
    wl: true,
    /** 0…1: gracz i reszta okrętów (skok, dok). */
    moc: 1, mocInnych: 1,
    /** Reflektor za myszą: punkt SCENY, na który ma świecić. */
    szukacz: { wl: false, x: 0, y: 0, z: 0 },
    /** Gęstość tego, w czym widać światło, 0 (próżnia) … 1 (gęste powietrze, dym). Obiekt wolno podmienić. */
    osrodek: { tlo: 0, powietrze: null, kule: [], n: 0 },
    /** Duże ściany, za które światło nie przechodzi: po 12 liczb (środek, normalna, pół boku U, pół boku V), SCENA. */
    sciany: { n: 0, dane: new Float64Array(MAX_SCIAN * 12) },
    /** Nieruchome bryły (skrzynie, bloki doku), które rzucają cień w świetle lamp: po 12 liczb (środek, trzy półosie), SCENA. */
    pudla: { n: 0, dane: new Float64Array(MAX_PUDEL * 12) },
    /** Siła snopów w próżni (przełącznik w grze): 1 — delikatne. */
    snopy: 1,
    /** Atlas i Aquila — oprawy dobrane do uskoków pancerza. */
    kierunkowe: false,
    /** 0 niska, 1 średnia, 2 wysoka, 3 ultra. */
    jakosc: 2,
    /**
     * 0…1: gracz leci w gęstym pyle pasa asteroid, gdzie świeci za niego para reflektorów pasa (snop liczony przez pył, cień skał).
     * Nasza para ustępuje jej o tyle; reszta lamp świeci dalej.
     */
    pas: 0
  };
}
