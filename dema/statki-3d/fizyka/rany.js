// Generator statków 3D — fizyka okrętu: STOPNIE ZNISZCZENIA KOMÓRKI (moduł czysty: bez three, bez DOM, bez silnika).
//
// Komórka fizyki to słup 15 × 15 j. przez całą wysokość kadłuba: zabita znika od pokładu do dna. Żeby trafienie nie było
// zawsze dziurą na wylot o pełnym promieniu krateru, komórka ma GŁĘBOKOŚĆ RANY (liczba narastająca z trafieniami) i
// wynikający z niej STOPIEŃ:
//   0 — cała;
//   1 — ZERWANY PANCERZ: obraz chowa warstwy pancerza, detalu i emisji nad wysokością podziału komórki (pokład i górne
//       burty), widać kratownicę i systemy; płyty odlatują jako kawałki (kopia odłamków), brzeg żarzy się i jest osmalony;
//   2 — WYPALONE WNĘTRZE: znikają też systemy (i rdzeń), zostaje kratownica, osmalona;
//   3 — DZIURA NA WYLOT: komórka ginie w fizyce jak dotąd (złom, bryły, iskry, żar).
// Fizyka: komórki w stopniu 1–2 ŻYJĄ (zderzenia i konstrukcja bez zmian) — giną tylko te, które doszły do stopnia 3
// (`fizyka/cialo.js`, `traf` z `rany: true`: krater rdzenia `HullBodies.impact` z mniejszym promieniem i pojedyncze
// komórki tym samym API).
//
// PROFIL KRATERU broni: głębokość dodana komórce w odległości r od punktu trafienia, przy promieniu krateru R z silnika
// (`craterOptsFor` — ten sam, który robił dziurę na wylot):
//   x = r / R;  x ≤ 1:  g = brzeg + (srodek − brzeg) · (1 − x²)   (środek głęboko, obrzeże płytko)
//               1 < x ≤ 1 + w (w = `pas` · cs / R):  g = brzeg · (1 − (x − 1) / w)   (obrzeże wygasa w pasie)
// Głębokość się SUMUJE: kolejne trafienia w to samo miejsce pogłębiają ranę aż do dziury. Stopień = liczba progów
// (`PROGI`: 1, 2, 3), które głębokość przekroczyła.

/** Progi głębokości stopni 1, 2, 3. */
export const PROGI = Object.freeze([1, 2, 3]);

/**
 * Profile broni (klucz jak `BRONIE` w cialo.js albo id z MASTER_WEAPONS; brak — `domyslny`): `srodek` — głębokość w
 * punkcie trafienia, `brzeg` — na promieniu krateru R, `pas` — szerokość wygasania za R [× bok komórki].
 * Strojenie (stopnie pojedynczego trafienia; x = r / R):
 *   yamato   — x < 0,40 na wylot, < 0,79 stopień 2, do R stopień 1;
 *   armata   — x < 0,50 stopień 2, reszta 1; drugie trafienie: x < 0,82 na wylot;
 *   torpeda  — x < 0,41 stopień 2, reszta 1 (szeroko i płytko); druga: x < 0,77 na wylot;
 *   supernova — x < 0,51 na wylot, < 0,83 stopień 2.
 */
export const PROFILE_RAN = Object.freeze({
  yamato: Object.freeze({ srodek: 3.35, brzeg: 1.2, pas: 0.35 }),
  special_yamato_cannon: Object.freeze({ srodek: 3.35, brzeg: 1.2, pas: 0.35 }),
  armata: Object.freeze({ srodek: 2.3, brzeg: 1.1, pas: 0.35 }),
  armata_mk1: Object.freeze({ srodek: 2.3, brzeg: 1.1, pas: 0.35 }),
  torpeda: Object.freeze({ srodek: 2.2, brzeg: 1.05, pas: 0.5 }),
  aerial_torpedo: Object.freeze({ srodek: 2.2, brzeg: 1.05, pas: 0.5 }),
  supernova: Object.freeze({ srodek: 3.6, brzeg: 1.3, pas: 0.5 }),
  supernova_missile: Object.freeze({ srodek: 3.6, brzeg: 1.3, pas: 0.5 }),
  domyslny: Object.freeze({ srodek: 2.5, brzeg: 1.1, pas: 0.35 }),
});

/** Profil broni `bron` (klucz dema albo id broni). */
export function profilRany(bron) {
  return PROFILE_RAN[bron] || PROFILE_RAN.domyslny;
}

/**
 * Głębokość dodana komórce w odległości `r` od punktu trafienia przy promieniu krateru `R` (komórka `cs` j.). 0 poza
 * krateru z pasem.
 */
export function glebokoscTrafienia(profil, r, R, cs = 15) {
  if (!(R > 0) || !(r >= 0)) return 0;
  const x = r / R;
  if (x <= 1) return profil.brzeg + (profil.srodek - profil.brzeg) * (1 - x * x);
  const w = (profil.pas * cs) / R;
  if (!(w > 0) || x >= 1 + w) return 0;
  return profil.brzeg * (1 - (x - 1) / w);
}

/** Zasięg profilu [j.] (R + pas). */
export function zasiegRany(profil, R, cs = 15) {
  return R + profil.pas * cs;
}

/** Stopień z głębokości: 0…3. */
export function stopienZGlebokosci(d) {
  return d >= PROGI[2] ? 3 : d >= PROGI[1] ? 2 : d >= PROGI[0] ? 1 : 0;
}

/** Czas „nigdy” (jak `CZAS_NIGDY` cialo.js). */
export const CZAS_BEZ_RANY = -1e4;

/**
 * Tablice stanu ran jednego ciała (N komórek) — pola `StanCiala` (cialo.js) przy `rany: true`:
 *   rana       Float32Array(N)    głębokość rany
 *   stopien    Uint8Array(N)      stopień 0–2 komórki żywej; martwa trzyma stopień SPRZED śmierci (3 wynika z śmierci)
 *   tStopnia   Float32Array(N)    czas ostatniej zmiany stopnia [s] (zegar śmierci komórek — żar i iskry)
 *   zerwanie   Float32Array(N·4)  (czas zerwania pancerza, vx, vy, vz świata dema) — płyty odlatują jako kawałki
 *   zerwaniePoza Float32Array(N·4) poza właściciela w chwili zerwania (c, s, tx, ty — punkt okrętu → świat)
 *   ranaPoza   Float32Array(N·4)  poza właściciela przy OSTATNIEJ zmianie stopnia (iskry)
 *   ranaV      Float32Array(N·3)  prędkość świata komórki przy ostatniej zmianie (iskry)
 *   noweRany, ranyStare, liczbaNowychRan   komórki, którym stopień wzrósł od poprzedniego `stan()` (i stopień przed)
 *   wersjaRan  rośnie przy każdej zmianie (obraz pisze bufor ran tylko wtedy)
 */
export function tablicaRan(N) {
  const r = {
    rana: new Float32Array(N), stopien: new Uint8Array(N), tStopnia: new Float32Array(N).fill(CZAS_BEZ_RANY),
    zerwanie: new Float32Array(N * 4), zerwaniePoza: new Float32Array(N * 4),
    ranaPoza: new Float32Array(N * 4), ranaV: new Float32Array(N * 3),
    noweRany: new Int32Array(N), ranyStare: new Uint8Array(N), liczbaNowychRan: 0, wersjaRan: 0,
  };
  for (let k = 0; k < N; k++) { r.zerwanie[k * 4] = CZAS_BEZ_RANY; r.zerwaniePoza[k * 4] = 1; r.ranaPoza[k * 4] = 1; }
  return r;
}

/** Wierszy vec4 bufora ran na komórkę (`obraz/materialy.js`, `s3dRany`). */
export const WIERSZE_RAN = 1;

/**
 * Bufor ran shadera: jeden vec4 na komórkę od komórki `baza` — (stopień, czas zmiany stopnia, głębokość, 0). Stan bez
 * ran (`st.stopien` brak) — zera (shader liczy wtedy dokładnie to, co bez ran). Bez alokacji.
 */
export function zapiszRany(st, out, baza) {
  const N = st.nx * st.ny;
  const o0 = baza * 4;
  if (!st.stopien) {
    for (let k = 0; k < N; k++) { const o = o0 + k * 4; out[o] = 0; out[o + 1] = CZAS_BEZ_RANY; out[o + 2] = 0; out[o + 3] = 0; }
    return;
  }
  const S = st.stopien, T = st.tStopnia, D = st.rana;
  for (let k = 0; k < N; k++) {
    const o = o0 + k * 4;
    out[o] = S[k]; out[o + 1] = T[k]; out[o + 2] = D[k]; out[o + 3] = 0;
  }
}
