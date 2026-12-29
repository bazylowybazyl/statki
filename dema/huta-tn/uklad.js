// HUTA TERRA NOVY — stanowisko rudy przy frachtowcu M03: UKŁAD (czyste liczby, bez three i DOM).
//
// Ramka nabrzeża [m]: x — wzdłuż statku (dziób ku +x), początek w ŚRODKU ŁADOWNI M03; y — w poprzek (lewa burta ku +y);
// z — w górę, 0 na osi statku. Rozstaw przęseł ładowni jest symetryczny względem tego początku, więc stanowisko prawej
// burty (P) i lewej (L) to TEN SAM układ obrócony o 180° wokół osi z. Stanowisko liczy się raz, w ramce P.
//
// Ramka stanowiska [m]: x, v (w poprzek, od osi statku na zewnątrz, zawsze dodatnie), z. Burta P: y = −v; burta L: (x, y) → (−x, v).
//
// JEDNOSTKI RUDY: fizyka ziaren (`dema/ring-dzielnice/huta/ruda/`: krata, ciala) liczy w swoich jednostkach — ziarno ma
// średnicę 6 j.r. SKALA 0,3 (decyzja użytkownika 2026-12-22): 1 j.r. = 0,3 m, ziarno 1,8 m. Oś „y” fizyki to wysokość:
// (x, y, z) fizyki = (x, z, v) stanowiska / 0,3.
import gniazda from '../../assets/terra-nova/frachtowiec-m03/gniazda.json' with { type: 'json' };

/** Metry na jednostkę rudy. */
export const SKALA = 0.3;
/** Metry na jednostkę modelu TN M. */
export const M03 = gniazda.skala;
/** Środek ładowni w jednostkach modelu: średnia przęseł (gniazda leżą symetrycznie wokół niej). */
export const SRODEK_LADOWNI = (() => {
  const x = gniazda.ladownia.gniazda.map((g) => g.xyz[0]);
  return (Math.min(...x) + Math.max(...x)) / 2;
})();
const jr = (m) => m / SKALA;

/** Kontener rudowy K03-R: obrys i zaczepy kontenera K03, bez dachu [m]. */
export const KONTENER = Object.freeze({
  dl: 54 * M03, sz: 33 * M03, wys: 28 * M03,
  sciana: 0.5, dno: 0.75,
  /** ładunek: 1/128 t na ziarno — 11,25 t w kontenerze, 360 t w 32 kontenerach (ładunek dawnego statku rudy) */
  ziaren: 1440
});
/** Wnętrze skrzyni w jednostkach rudy: połowa długości i szerokości, wysokość ściany nad dnem. */
export const SKRZYNIA = Object.freeze({
  hx: jr(KONTENER.dl / 2 - KONTENER.sciana), hb: jr(KONTENER.sz / 2 - KONTENER.sciana), H: jr(KONTENER.wys - KONTENER.dno)
});

const vGniazda = 31 * M03;                                       // 17,26 — oś kontenera w gnieździe
const zGora = 22 * M03, zDol = -15.75 * M03;                     // środki kontenerów górnego i dolnego poziomu
/** Wysokość spodu kontenera na poziomie 0 (góra) i 1 (dół). */
export const POZIOM = Object.freeze([zGora - KONTENER.wys / 2, zDol - KONTENER.wys / 2]);

/** Cztery wywrotnice stanowiska: jedna na przęsło, bierze parę kontenerów (między nimi jest 1,5 m). Od dziobu ku rufie (P). */
export const PRZESLA = Object.freeze([210, 70, -70, -210].map((u) => u * M03));
/** Połowa odstępu osi kontenerów w przęśle. */
export const PARA = (gniazda.ladownia.gniazda[0].xyz[0] - gniazda.ladownia.gniazda[4].xyz[0]) / 2 * M03;

/** Nabrzeże i wywrotnica [m]. */
export const NABRZEZE = Object.freeze({
  burta: 29.6,                   // burta statku z panelami
  krawedz: 33.4,                 // lico nabrzeża
  poklad: -24,                   // pokład nabrzeża
  taca: 45,                      // oś tacy (kontener na wywrotnicy)
  skok: 45 - vGniazda,           // wysuw ramion: gniazdo → taca
  os: 56,                        // oś obrotu tacy: zewnętrzna dolna krawędź
  osPod: 1.0,                    // oś obrotu tyle pod spodem kontenera
  wysyp: -7,                     // spód kontenera w chwili wysypu
  kat: 135 * Math.PI / 180,      // pełny przechył
  vGniazda
});

/** Zasiek: dno-lej pod czterema wysypami, koryto taśmy w osi. */
export const ZASIEK = (() => {
  const cell = 6;
  const nx = 174, nz = 30;
  const x0 = -nx * cell / 2;
  const z0 = 194;                                                // 58,2 m — 2,2 m za osią obrotu
  const gateZ = z0 + 15 * cell;                                  // 284 — oś zasuw
  const korona = jr(NABRZEZE.poklad + 1.2);
  const brzeg = -140, dol = -182;                                // −42 m przy ścianach, −54,6 m przy zasuwach
  const half = 3 * cell;
  const spadek = (brzeg - dol) / (nz * cell / 2 - half);
  const floor = (x, z) => {
    const d = Math.abs(z - gateZ) - half;
    const y = dol + spadek * (d > 0 ? d : 0);
    return y < brzeg ? y : brzeg;
  };
  // zasuwa pod osią każdego kontenera (8), dosunięta do siatki komórek
  const xs = [];
  for (const p of PRZESLA) for (const s of [1, -1]) xs.push(Math.round(jr(p + s * PARA) / cell) * cell);
  return Object.freeze({ cell, layer: 5.1, nx, nz, x0, z0, x1: x0 + nx * cell, z1: z0 + nz * cell, gateZ, korona, brzeg, dol, half, floor, gates: Object.freeze(xs) });
})();

/** Taśma: pod zasuwami wzdłuż zasieku ku +x, wykopem w pokładzie w górę, mostkiem do wlotu pieca [j.r.]. */
export const TASMA = (() => {
  const y0 = ZASIEK.dol - 16;                                    // −198: powierzchnia pod zasuwami
  const x0 = Math.min(...ZASIEK.gates) - 34;
  const zalom = ZASIEK.x1 + 44;
  const yk = jr(-13.5);                                          // koniec 10,5 m nad pokładem
  const xk = zalom + (yk - y0) / Math.tan(14.6 * Math.PI / 180);
  return Object.freeze({ szer: 60, komorka: 6, miejsc: 30, pts: Object.freeze([[x0, y0, ZASIEK.gateZ], [zalom, y0, ZASIEK.gateZ], [xk, yk, ZASIEK.gateZ]]), koniec: Object.freeze([xk, yk, ZASIEK.gateZ]) });
})();

/** Statek na torze podejścia [m, s] i klatki klipu `Cykl_M03` (24 kl./s). */
export const STATEK = Object.freeze({
  dlugosc: 508.65, przylot: 1500, vPrzylot: 215, odlot: 1500, vOdlot: 230, aOdlot: 34, jOdlot: 20, przerwa: 2.5,
  tempoSprzegu: 1.7,
  klip: Object.freeze({ zamkniety: 1, sprzezony: 96, burtaOd: 400, burtaDo: 440, zamykanieOd: 640, zamykanieDo: 680, rozprzegOd: 684, rozprzegDo: 768, fps: 24 }),
  /** kołnierz sworznia nabrzeża (styk chwytaka dziobu) */
  sworzen: Object.freeze([(492 - SRODEK_LADOWNI) * M03, 0, -13.75 * M03])
});

/** Numer kontenera: stanowisko (0 P, 1 L), wywrotnica 0…3, strona pary (0 ku dziobowi ramki, 1), poziom (0 góra, 1 dół). */
export const numerKontenera = (st, m, para, poziom) => st * 16 + m * 4 + poziom * 2 + para;
/** Oś kontenera wzdłuż nabrzeża w ramce stanowiska [m]. */
export const xKontenera = (m, para) => PRZESLA[m] + (para ? -PARA : PARA);

/**
 * Położenie punktu skrzyni w ramce stanowiska [j.r.]: (b, h) — poprzecznie od osi kontenera (na zewnątrz) i nad dnem
 * wnętrza, `spod` — wysokość spodu kontenera [j.r.] przy φ = 0, `kat` — przechył. Oś obrotu: (rb, rh) = (b − OS.b, h − OS.h).
 */
export const OS = Object.freeze({ b: jr(NABRZEZE.os - NABRZEZE.taca), h: -jr(KONTENER.dno + NABRZEZE.osPod) });

/** Ramka stanowiska → ramka nabrzeża [m]: burta P (0) y = −v, burta L (1) obrót o 180°. */
export function naNabrzeze(st, x, v, z, out = [0, 0, 0], o = 0) {
  if (st === 0) { out[o] = x; out[o + 1] = -v; } else { out[o] = -x; out[o + 1] = v; }
  out[o + 2] = z;
  return out;
}
