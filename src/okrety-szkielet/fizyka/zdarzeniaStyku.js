// ============================================================
// ZDARZENIA STYKU OKRĘT ↔ OKRĘT (moduł czysty): co obraz ma zagrać i jak mocno szarpnąć kadrem, gdy dwa okręty się zderzą albo o siebie trą.
//
// Para (`stykOkretow.js`) zapisuje w `odcz` swój najmocniejszy styk kroku: zbliżanie, poślizg, miejsce i masy obu ciał. Tu z par powstaje najwyżej
// jeden rekord na parę co `co` sekund, wcześniej tylko przy wyraźnie mocniejszym uderzeniu. Jeden rekord na PARĘ, nie na okręt, więc dźwięk się nie
// dubluje. Ten sam rytm co zdarzenia ścian ringu (`ring/stan.js`). Wyniku symulacji nic tu nie zmienia.
// ============================================================

/** Rekord: numer, okręt A, okręt B, miejsce (3), zbliżanie, poślizg [m/s], masa ciała A i B. */
export const ZD_STYKU = 10;
export const STYK_ODCZUCIA = Object.freeze({ co: 0.1, mocniej: 1.4, cicho: 4, poslizg: 15, maks: 32 });
/** Pola `odcz` pary: zbliżanie (< 0 — bez styku), poślizg, miejsce (3), masa ciała A i B. */
export const ODCZ = 7;

let NR = 0;      // rośnie przez całą pracę workera, także po resecie świata
const _b = new Float64Array(STYK_ODCZUCIA.maks * ZD_STYKU);

/** Worker, raz na krok po stykach par → liczba rekordów (`sc.nZdStyku`). Para okrętu prowadzonego (`duch`) milczy. */
export function zbierzStykiOkretow(sc, duch) {
  const S = STYK_ODCZUCIA, L = sc.pary, t = sc.czas; let n = 0;
  for (let i = 0; i < L.length && n < S.maks; i++) {
    const p = L[i], s = p.styk, o = s.odcz; if (o === undefined || !(o[0] >= 0) || p.A === duch || p.B === duch) continue;
    const v = o[0], minelo = t - s.zdT >= S.co || t < s.zdT;
    if (!(v > S.cicho && (minelo || v > S.mocniej * s.zdV)) && !(o[1] > S.poslizg && minelo)) continue;
    s.zdT = t; s.zdV = v; const q = n++ * ZD_STYKU;
    _b[q] = ++NR; _b[q + 1] = p.A.id; _b[q + 2] = p.B.id; _b[q + 3] = o[2]; _b[q + 4] = o[3]; _b[q + 5] = o[4]; _b[q + 6] = v; _b[q + 7] = o[1]; _b[q + 8] = o[5]; _b[q + 9] = o[6];
  }
  return (sc.nZdStyku = n);
}
/** Worker: rekordy kroku albo null. */
export const migawkaStykow = (sc) => (sc.nZdStyku ? _b.slice(0, sc.nZdStyku * ZD_STYKU) : null);
/** Lustro strony: `sc.zdarzeniaStyku` = rekordy tego kroku albo null. Są numerowane, więc powtórka w wyniku rozkazu przepada. */
export function zastosujStyki(sc, zd) {
  const nr = sc._nrStyku || 0; sc.zdarzeniaStyku = null;
  if (!zd || !(zd[zd.length - ZD_STYKU] > nr)) return;
  let od = 0; while (zd[od] <= nr) od += ZD_STYKU;
  sc._nrStyku = zd[zd.length - ZD_STYKU]; sc.zdarzeniaStyku = od ? zd.slice(od) : zd;
}
