// ODCINKI ZBIORCZE KOLEI W MIEŚCIE A (czyste: bez three, DOM i okna): szyna wsiadania na lewym pokładzie, zjazd pod pokład, przejście w bok pod dnem
// kanału i włączenie w tor główny. PORT i M1…M5 to ten sam kształt z innymi liczbami. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkty 5 i 7.2.
//
// Położenia, profile i węzły drogi w bok daje `ringStocznia/lewa21.js` (tabela odcinków), nikt nie wpisuje ich tu drugi raz. `u` odcinka to zwykła droga na ringu
// [m od R01], więc przejście na tor główny nie zmienia niczego poza numerem. Metr szyny jest dłuższy od metra `u`: przelicza to `skala`.
import { PROFILE_ZJAZDU, nachylenieZjazdu, zZjazdu } from '../ringStocznia/lewa21.js';
import { lagodnie, lagodnie1 } from './obwod21.js';

/**
 * Ruch platformy z pokładu [m/s, m/s²]: na szynie wsiadania, na szczycie według profilu, w zjeździe, w tunelu bocznym PORTU i na torze głównym. `koncowka` [m] — tyle przed
 * stopą zjazdu zaczyna się rozpęd tunelowy: łuk stopy jest tam już łagodny.
 */
export const RUCH_POKLADU = Object.freeze({ poklad: 3000, szczyt: Object.freeze({ stromy: 750, dlugi: 2200 }), aPokladu: 300, zjazd: 2800, aZjazdu: 600, boczny: 14000, tunel: 30000, rozped: 7200, koncowka: 1500 });
/** Prześwit nad osią dla oka kamery [m]: w zjeździe pod licem portalu, w rurze, komorze i tunelu, na odkrytym torze i na rampie. Na pokładzie stropu nie ma (Infinity). */
export const STROP_KOLEI = Object.freeze({ zjazd: 490, rura: 575, odkryty: 650, rampa: 548, przejscie: 1500 });
/** Pół rozstawu płaszczek pod platformą [m]: na tej cięciwie liczy się pochylenie i kurs, tak samo jak na całym torze (`POL_PLATFORMY`). */
const POL = 800, PASMO = 1e8;

/**
 * Liczby kroku jazdy idą przez tablicę, żeby silnik nie pakował ich do pudełek między funkcjami: B[0] — droga, z której liczą trzy funkcje niżej, B[1] bok osi, B[2] jego zmiana na metr
 * drogi, B[3] największa prędkość, B[4] ile metrów drogi przypada na metr szyny.
 */
const B = new Float64Array(5);
/** Bok osi z węzłów `odcinek.bokDrogi`. */
function bokOsi(w) {
  const s = B[0], n = w.length - 1; let i = 0; while (i <= n && s > w[i][0]) i++;
  if (i === 0 || i > n) { B[1] = w[i === 0 ? 0 : n][1]; B[2] = 0; return; }
  const a = w[i - 1], b = w[i], dl = b[0] - a[0], t = (s - a[0]) / dl; B[1] = a[1] + (b[1] - a[1]) * lagodnie(t); B[2] = (b[1] - a[1]) * lagodnie1(t) / dl;
}

/**
 * Odcinek drogi z wiersza `q` tabeli `utworzLewa21(o).odcinki`. `glowny` — numer toru głównego, na który przechodzi, `kres` — droga, w której kończy się jazda (Korona miasta B),
 * `etapy` — progi napędu odkrytego toru (zapowiedź kopa), `blokuje` — stacje, których kolejka stoi, gdy gracz tędy jedzie.
 */
export function utworzZbiorczy(o, q, { glowny, kres, etapy, blokuje, nr = q.nr }) {
  const V = RUCH_POKLADU, R = o.r, K = o.krok, p = PROFILE_ZJAZDU[q.profil], w = q.bokDrogi, szczyt = q.szczyt, vSzczytu = V.szczyt[q.profil], s0 = nr * PASMO, S = STROP_KOLEI;
  // przejście na tor główny dopiero tam, gdzie i cięciwa jest już prosta: na styku nie zmienia się ani miejsce, ani kierunek
  const wOsi = w[w.length - 1][0], koniecOdcinka = Math.max(wOsi, q.stopa) + POL, rozped = szczyt + p.dl - V.koncowka, komora0 = q.komora[0] * K, komora1 = (q.komora[1] + 1) * K, vBoczny = q.stacja ? V.boczny : V.zjazd;
  const wys = (u) => zZjazdu(p, u - szczyt), bok = (u) => { B[0] = u; bokOsi(w); return B[1]; };

  function kierunek(u, wy) { wy.z = wys(u); wy.kat = Math.atan((wys(u + POL) - wys(u - POL)) / (2 * POL)); return wy; }
  /** `bokRzeczy` od osi szyny (kosmos +), `nad` nad nią, w ramie położonej razem z torem. */
  function poza(u, bokRzeczy, nad, wy) {
    kierunek(u, wy);
    const a = o.kat - u / R, r = R + bok(u), psi = Math.atan2(bok(u + POL) - bok(u - POL), 2 * POL * r / R), k = a - Math.PI / 2 + psi, c = Math.cos(k), t = Math.sin(k), sk = Math.sin(wy.kat);
    wy.x = r * Math.cos(a) - t * bokRzeczy - c * sk * nad; wy.y = r * Math.sin(a) + c * bokRzeczy - t * sk * nad; wy.z += Math.cos(wy.kat) * nad; wy.kurs = k; wy.przechyl = 0;
    return wy;
  }
  function pulap() {
    const u = B[0], x = u - szczyt;
    if (x < 0) B[3] = Math.min(V.poklad, Math.sqrt(vSzczytu * vSzczytu - 2 * V.aPokladu * x));      // hamuje przed szczytem tak samo mocno, jak rusza
    else B[3] = u < rozped ? V.zjazd : u < wOsi ? vBoczny : V.tunel;
  }
  /** Metr szyny jest dłuższy od metra `u`: jest pochyła, idzie w bok i leży dalej od środka ringu niż jego oś. */
  function pochyl() { bokOsi(w); const g = (R + B[1]) / R, b = B[2], h = nachylenieZjazdu(p, B[0] - szczyt); B[4] = 1 / Math.sqrt(g * g + b * b + h * h); }
  function krok(stan, dt) {
    const v0 = stan.v, u = stan.s - s0, a = u < szczyt + p.L1 ? V.aPokladu : u < rozped ? V.aZjazdu : V.rozped;
    B[0] = u + v0 * dt; pulap(); const v = Math.min(v0 + a * dt, B[3]), d = (v0 + v) / 2 * dt; B[0] = u + d / 2; pochyl(); const n = u + d * B[4];
    stan.v = v; stan.s = n + (n < koniecOdcinka ? s0 : glowny * PASMO); return false;
  }
  return Object.freeze({
    nr, id: q.id, zwrot: 1, s0, koniec: kres, dl: koniecOdcinka, odKanalu: true, stacja: q.id, blokuje, dane: q,
    os: kierunek, poza, pozaPustej: (u, nad, wy) => poza(u, 0, nad, wy), naRing: (u) => u, zRingu: (s) => s, bok,
    skala: (u) => { B[0] = u; pochyl(); return B[4]; }, limit: (u) => { B[0] = u; pulap(); return B[3]; }, etapy, krok,
    dalej: (bylo, u) => u + (u < koniecOdcinka ? nr : glowny) * PASMO, doKonca: (u) => kres - u, konczy: null, pusta: null, wKanale: () => false,
    strop: (u) => (u < q.wykop[0] ? Infinity : S.zjazd + (S.rura - S.zjazd) * Math.min(1, Math.max(0, (u - q.portal[1]) / S.przejscie))), wTunelu: (u) => u > q.portal[0],
    nazwa: (u) => (u < szczyt ? (q.stacja ? 'STACJA PORT' : 'POKŁAD') : u < q.portal[1] ? 'ZJAZD' : u < komora0 ? (q.stacja ? 'TUNEL BOCZNY' : 'ZJAZD') : u < komora1 ? 'KOMORA ROZRZĄDOWA' : 'TUNEL POD MIASTEM')
  });
}
