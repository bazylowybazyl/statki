// Budowa miasta — JEDEN JĘZYK BUDOWANIA dróg i domów (2026-12-27, zlecenie użytkownika: „nowe spojne animacje budowania”).
// Drony drogowe i drukarki to jedna ekipa z cytadeli, więc każda budowa idzie tymi samymi etapami i świeci tak samo:
//   duch → PLAC (rozwija się: droga od osi do brzegów, dom od chodnika w głąb; obrzeże w pasy bursztyn / grafit) →
//   maszyna przylatuje i ROZSUWA BELKĘ do szerokości roboty → KURTYNA od dyszy do LINII PRACY → świeży materiał STYGNIE →
//   (droga: malowanie pasów) → maszyna składa belkę i odlatuje. Pod linią wzbija się pył.
// Stałe wspólne dla `budowaDrogi3D.js`, `drukarki3D.js`, `pylBudowy3D.js` i druku domów (`materialTn.js`, `DRUK_TN`).
export const JEZYK_BUDOWY = Object.freeze({
  /** Linia pracy: barwa, moc (> 1 — bloom), szerokość [m]. */
  linia: [1.0, 0.74, 0.42], mocLinii: 3.2, szerLinii: 0.35,
  /** Żar świeżej warstwy i czas stygnięcia do zwykłej barwy [s]. */
  zar: [1.0, 0.46, 0.16], mocZaru: 0.2, czasZaru: 0.9, stygniecie: 2.5,
  /** Plac: bursztyn i grafit pasów, beton / podbudowa, szerokość pasa [m], bok paska [m]. */
  bursztyn: [0.50, 0.32, 0.03], grafit: [0.03, 0.03, 0.032], podbudowa: [0.17, 0.155, 0.135], obrzeze: 1.1, pasek: 2.2,
  /** Pył: barwa w dzień, życie kłębu [s], kłębów na sekundę z metra linii pracy, najwięcej na maszynę. */
  pyl: [0.50, 0.46, 0.40], zyciePylu: 2.8, pylNaMetr: 0.9, pylMaks: 16
});
