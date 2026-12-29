// LEWA STRONA RINGU TERRA NOVY (moduł czysty: bez three, DOM i okna). JEDYNE miejsce, które wie, co stoi po stronie kosmosu: doki, szyny szybkiej
// kolei, stacja PORT, przystanki, parkingi, zajezdnia i wolny pokład. Czytają stąd obraz, kolizje, rdzeń kolei i panel. Nowa budowla albo wyjątek
// dopisuje się do reguły w tym pliku, nikt nie wpisuje kilometrów u siebie. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md.
//
//   const L = utworzLewa21(orbita);      // po `planOrbity21` i `ustawPrzerwe21`; bez przerwy na tor nie ma szyn, stacji ani zjazdów
//   L.przeslo(k, wy)                     // co stoi w przęśle k (dowolne okrążenie), bez alokacji
//   L.moduly(k, stawiaj)                 // modele na pokładzie i w jego otworach; L.podPokladem(k, stawiaj) — rury, komory i szyny pod spodem
//   L.loze('PORT', 12, wy)               // miejsce na parkingu, bez alokacji
//   L.wezwanie(s, pol, wy)               // gdzie stanie platforma wezwana z drogi s
//
// Układ: s [m] po osi kanału od R01 w stronę lotu, `bok` [m] od osi kanału, dodatni ku kosmosowi, z [m] od płaszczyzny gry. Przęsło n zajmuje
// [n, n + 1) · krok. `zwrot` −1 to LUSTRZANE odbicie modelu wzdłuż ringu (x → −x); bok i wysokość zostają.
import { dworce21 } from '../dworzec21/miejsca21.js';
import { sektorWPrzerwie21 } from '../tor21/przerwa21.js';
import { poleBramy21 } from './bramy21.js';
import { W_PELNY, brzegOrbity21 } from './brzeg21.js';
import { jednostkaWDoku21, zakladOrbity21 } from './orbita21.js';
import { oknoNalotu21, wiezeOrbity21 } from './wieze21.js';
import { STOCZNIA_W, przesloStoczni } from '../ringSzeroki/stocznia.js';

export const CO_LEWA = Object.freeze({ nic: 0, poklad: 1, szyna: 2, zjazd: 3, przystanek: 4, parking: 5, stacja: 6, dok: 7, zajezdnia: 8, dworzec: 9 });
/** Co zajmuje przęsło i przerywa wolny ciąg pokładu (`wy.przeszkoda`). */
export const PRZESZKODA_LEWA = Object.freeze({ brak: 0, tor: 1, brama: 2, R01: 3, H02: 4, M03: 5, P04: 6, halaC: 7, zajezdnia: 8, dworzec: 9, stocznia: 10 });
/** Bity `wy.rzedy`: L łoża 480 × 220 m, M 260 × 140, S 110 × 60. */
export const RZAD_LEWA = Object.freeze({ L: 1, M: 2, S: 4 });

/** Przekrój lewej strony [m]: powierzchnia pokładu i łóż parkingu (nad płytą dworca, która leży na −840), osie szyn, droga małych statków z kosmosu. */
export const POKLAD_LEWY = Object.freeze({ z: -842, loze: -838, od: 1950, do: 10600, szyna: 2900, zSzyny: 0, kolejka: 4700, zKolejki: -410, lawa: 46, aleja: Object.freeze([5200, 5400]), droga: Object.freeze([8500, 10200]) });

const G = (t) => (t <= 0 ? 0 : t >= 1 ? t - .5 : t * t * t - t * t * t * t / 2), dG = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Miękkie przejście 0…1, to samo co w `obwod21.js`. */
export const lagodnie = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10));
const Z_TORU_GLOWNEGO = -3600;
const profil = (z0, m, L1, L2, wykop) => { const b = (z0 - Z_TORU_GLOWNEGO) / m + (L1 - L2) / 2; return Object.freeze({ z0, m, L1, L2, b, dl: b + L2, wykop: Object.freeze(wykop) }); };
/**
 * Zjazdy z pokładu do toru głównego: `m` nachylenie, `L1` łuk szczytu, `L2` łuk stopy, `dl` długość po ringu, `wykop` [od, do] — otwór w pokładzie
 * liczony od szczytu (od miejsca, w którym spód szyny schodzi pod pokład, do lica portalu; z warunku pilnuje tego test).
 */
export const PROFILE_ZJAZDU = Object.freeze({ stromy: profil(0, .64, 2600, 8640, [420, 3635]), dlugi: profil(0, .4, 4800, 8400, [745, 6235]), kolejki: profil(-410, .85, 1700, 7650, [245, 1610]) });
/** Oś szyny `x` metrów za szczytem i jej nachylenie dz/dx. */
export const zZjazdu = (p, x) => p.z0 - p.m * (p.L1 * G(x / p.L1) - p.L2 * G((x - p.b) / p.L2));
export const nachylenieZjazdu = (p, x) => -p.m * (dG(x / p.L1) - dG((x - p.b) / p.L2));
/** Bok osi drogi gracza w miejscu `s`: węzły `odcinek.bokDrogi` połączone miękko. */
export function bokZjazdu(odcinek, s) {
  const w = odcinek.bokDrogi; if (s <= w[0][0]) return w[0][1];
  for (let i = 1; i < w.length; i++) if (s <= w[i][0]) return w[i - 1][1] + (w[i][1] - w[i - 1][1]) * lagodnie((s - w[i - 1][0]) / (w[i][0] - w[i - 1][0]));
  return w[w.length - 1][1];
}

/**
 * Miasta, których tunel działa. `kolej` — przęsła, na których leżą szyny; `stacja` i `parking` — wyjątki od reguły ciągów; `windy` — gdzie platforma gracza
 * ma wyjeżdżać [m], zanim układ dosunie windę do podziału szyny; `baza` — numer pierwszego odcinka drogi. `brzeg` — miasto ma wąski mur, rogi i wieże (`brzeg21.js`, `wieze21.js`):
 * pierwsza brama G liczona od R01, ostatnie przęsło i wieże na murze poza regułą [styk przęseł]. Bez tego pola brzeg zostaje pełny. Następne miasto to następny wiersz.
 */
export const MIASTA_LEWEJ = Object.freeze([Object.freeze({
  id: 'TN', kolej: [-8, 159], baza: 10, parking: [152, 155], brzeg: Object.freeze({ odBramy: -1, do: 159, wieze: Object.freeze([20]) }),
  stacja: { id: 'PORT', nazwa: 'Stacja PORT', przesla: [-8, -6], slot: -14110, szczyt: -13350, front: -11550, winda2: -14750, hala: -14350, modulyHali: 3, pawilon: -13000, znak: -11000, komora: [23, 29],
    bokDrogi: [[-13350, 2900], [-9000, 2900], [15000, 4200], [37000, 4200], [71000, 0]] },
  windy: { M1: [82900], M2: [106000, 122000], M3: [153000, 164000], M4: [195000], M5: [227000, 243000] },
  // rura tunelu bocznego: pod portem R01 z przewodami i kładkami obsługi, przy rampie powrotu z oknami na jej nawę
  rury: [[-9460, 9460, 'rura-port'], [28000, 43000, 'rura-arkada']],
  // windy zajezdni stoją dalej od kanału niż winda kolejki, bo łuki portu R01 sięgają tam do boku 4721
  zajezdnia: { windy: [11300, 17000], bokWind: 4950, przeglad: 7 }
})]);

/** Wymiary, które rozstrzygają o układzie [m]. */
export const UKLAD_LEWA = Object.freeze({
  polNajwiekszej: 945,                    // połowa platformy Aquili; mniejsza staje bliżej początku odcinka
  przodOdcinka: 1045, przedSzczytem: 760, // pierwsze i ostatnie miejsce wsiadania od początku odcinka i od szczytu
  doki: Object.freeze({ stromy: 4400, dlugi: 7100, kolejka: 1900 }),      // szczyt i czoło kolejki przed pierwszym dokiem
  bok: Object.freeze({ stromy: 9300, dlugi: 12000, dl: 14000 }),          // przejście z boku 2900 na oś: od szczytu, długość
  winda: Object.freeze([-1010, 930]), windaStatkow: 330,                  // otwór windy względem miejsca platformy: Aquila ma −985…+905
  windaKolejki: 1500, windaBezHali: 1644, // winda statków kolejki od początku odcinka: w hali przystanku i na krótkim odcinku bez niej
  portal: 240, wysokaSzyna: 2400, zasieg: 6000,
  // tyle za licem portalu kończy się jeszcze otwór w pokładzie: dalej strop gardzieli leży pod płytą, a z góry otwór zakrywa podest portalu (test `tor21Lewa`)
  otworZaLicem: Object.freeze({ stromy: 205, dlugi: 225 })
});

/**
 * MODELE: `dl` wzdłuż ringu, `bok` i `z` — obrys w umowie [m], `zestaw`: 'poklad' (`lewa21.json`), 'tor' (`tor21.json`), 'ring' (`orbita-21.glb`).
 * X = 0 jest zawsze w środku długości, a bok na ringu to Y modelu + `bok` ze `stawiaj`. Bez `os` Y i Z modelu są bezwzględne. `os: 'bok'` — Y = 0 na osi szyny, Z bezwzględne.
 * `os: 'szyna'` — zero na osi szyny, model gnie się razem z nią.
 */
export const MODULY_LEWA = Object.freeze({
  // keja na boku 1326…1660 nie schodzi niżej niż −691 (pod nią są wnęki kanału), dalej przykrywa skos kadłuba; ściana doku stoi na jej brzegu od boku 1841
  'keja-gladka': { dl: 946, bok: [1326, 1950], z: [-842, -560], zestaw: 'poklad' }, 'keja-rozdzielnia': { dl: 946, bok: [1326, 1950], z: [-842, -560], zestaw: 'poklad' },
  'keja-wezwanie': { dl: 946, bok: [1326, 1950], z: [-842, -560], zestaw: 'poklad' },
  maszt: { dl: 20, bok: [3550, 3570], z: [-842, -420], zestaw: 'poklad' },
  hala: { dl: 946, bok: [4200, 5200], z: [-842, -220], zestaw: 'poklad' }, 'hala-czolo': { dl: 120, bok: [4050, 5350], z: [-842, -100], zestaw: 'poklad' },
  'znak-stacji': { dl: 160, bok: [1700, 2300], z: [-842, 250], zestaw: 'poklad' },
  'pawilon-a': { dl: 420, bok: [3500, 4150], z: [-842, -700], zestaw: 'poklad' }, 'pawilon-b': { dl: 420, bok: [3500, 4150], z: [-842, -700], zestaw: 'poklad' },
  'parking-l': { dl: 946, bok: [5400, 6100], z: [-842, -700], zestaw: 'poklad' }, 'parking-m': { dl: 946, bok: [6100, 7350], z: [-842, -700], zestaw: 'poklad' },
  'parking-s': { dl: 946, bok: [7350, 8450], z: [-842, -700], zestaw: 'poklad' }, 'parking-koniec': { dl: 160, bok: [5400, 8450], z: [-842, -700], zestaw: 'poklad' },
  'parking-dworzec': { dl: 946, bok: [7900, 8500], z: [-842, -700], zestaw: 'poklad' }, 'wieza-nadzoru': { dl: 90, bok: [8255, 8345], z: [-842, -580], zestaw: 'poklad' }, skraj: { dl: 946, bok: [10200, 10600], z: [-842, -780], zestaw: 'poklad' },
  'winda-gracza': { dl: 1940, bok: [2380, 3420], z: [-2150, -465], zestaw: 'tor' }, 'winda-statkow': { dl: 660, bok: [4520, 4880], z: [-2150, -660], zestaw: 'tor' },
  'wykop-stromy': { dl: 3215, bok: [2350, 3450], z: [-2700, -665], zestaw: 'tor', os: 'bok' }, 'wykop-dlugi': { dl: 5490, bok: [2350, 3450], z: [-2700, -665], zestaw: 'tor', os: 'bok' },
  'wykop-kolejki': { dl: 1365, bok: [4440, 4960], z: [-1700, -662], zestaw: 'tor', os: 'bok' }, 'portal-zjazdu': { dl: 240, bok: [2150, 3650], z: [-2700, -158], zestaw: 'tor', os: 'bok' },
  'szyny-zejscie': { dl: 1892, bok: [2448, 3427], zestaw: 'tor', os: 'szyna' }, 'szyny-poklad': { dl: 473, bok: [2448, 3427], zestaw: 'tor', os: 'szyna' },
  'szyny-rampa-wysoka': { dl: 473, bok: [2448, 3427], zestaw: 'tor', os: 'szyna' }, 'szyny-rampa': { dl: 473, bok: [2410, 3411], zestaw: 'tor', os: 'szyna' },
  'lacznica-szyna': { dl: 1892, bok: [4582, 4822], zestaw: 'tor', os: 'szyna' }, 'szyna-kolejki': { dl: 473, bok: [4582, 4822], zestaw: 'tor', os: 'szyna' },
  'rura-a': { dl: 946, zestaw: 'tor', os: 'szyna' }, 'rura-b': { dl: 946, zestaw: 'tor', os: 'szyna' }, 'rura-port': { dl: 946, zestaw: 'tor', os: 'szyna' }, 'rura-arkada': { dl: 946, zestaw: 'tor', os: 'szyna' },
  'rura-kolejki': { dl: 946, zestaw: 'tor', os: 'szyna' },
  'komora-niska-a': { dl: 1892, bok: [-2800, 5450], z: [-4290, -2792], zestaw: 'tor' }, 'komora-niska-b': { dl: 1892, bok: [-2800, 5450], z: [-4290, -2792], zestaw: 'tor' },
  'komora-wysoka-a': { dl: 1892, bok: [-2800, 5450], z: [-4290, -1010], zestaw: 'tor' }, 'komora-wysoka-b': { dl: 1892, bok: [-2800, 5450], z: [-4290, -1010], zestaw: 'tor' },
  'komora-czolo-niskie': { dl: 40, bok: [-2800, 5450], z: [-4290, -2792], zestaw: 'tor' }, 'komora-czolo-wysokie': { dl: 40, bok: [-2800, 5450], z: [-4290, -1010], zestaw: 'tor' },
  'komora-wylot': { dl: 40, bok: [-2800, 5450], z: [-4290, -1010], zestaw: 'tor' },
  Pochylnia: { dl: 1868, bok: [1841, 8198], z: [-861, 799], zestaw: 'ring' }, Warsztat: { dl: 1890, bok: [4764, 8026], z: [-861, 334], zestaw: 'ring' }
});

/** Statki na parkingach: `model` z `loze` to numer w tej tablicy. `dl` długość, `szer` największa szerokość kadłuba w łożu [m]; kurier i jacht są gotowe w zestawie toru. */
export const STATKI_LEWA = Object.freeze([
  { id: 'jacht', rzad: 1, dl: 437, szer: 200, gotowy: true }, { id: 'statek-150', rzad: 2, dl: 150, szer: 120 }, { id: 'statek-220', rzad: 2, dl: 220, szer: 120 },
  { id: 'statek-38', rzad: 4, dl: 38, szer: 50 }, { id: 'statek-62', rzad: 4, dl: 62, szer: 50 }, { id: 'statek-96', rzad: 4, dl: 96, szer: 50 }, { id: 'kurier', rzad: 4, dl: 64, szer: 50, gotowy: true }
]);
/** Zestawów lakieru; sąsiednie łoża w rzędzie mają zawsze inny numer. */
export const LAKIERY_LEWA = 12;
/**
 * Szeregi łóż w module 946 m: `n` łóż co `co` metrów wokół `x0`, środki na boku `bok` i fali o wysokości `fala` (łuk jak w marinie, wierzchołkiem ku kosmosowi w środku
 * modułu, ciągły między modułami). Między grupami zostaje przerwa na dystrybutor, obsługę i zejście pod pokład; stawia je model parkingu. `ku` — dokąd patrzy dziób: +1 kosmos, −1 kanał. Przed dziobami jest zawsze wolna aleja.
 */
export const SZEREGI_LOZ = Object.freeze([
  { rzad: 1, n: 3, co: 300, x0: -6, bok: 5677, fala: 40, ku: 1, dl: 480, szer: 220 },
  { rzad: 2, n: 5, co: 176, x0: -20, bok: 6272, fala: 40, ku: 1, dl: 260, szer: 140 },
  { rzad: 2, n: 5, co: 176, x0: -20, bok: 6706, fala: 40, ku: -1, dl: 260, szer: 140 },
  { rzad: 4, n: 6, co: 71, x0: -236.5, bok: 7480, fala: 60, ku: 1, dl: 110, szer: 60 }, { rzad: 4, n: 6, co: 71, x0: 236.5, bok: 7480, fala: 60, ku: 1, dl: 110, szer: 60 },
  { rzad: 4, n: 6, co: 71, x0: -236.5, bok: 7810, fala: 60, ku: 1, dl: 110, szer: 60 }, { rzad: 4, n: 6, co: 71, x0: 236.5, bok: 7810, fala: 60, ku: 1, dl: 110, szer: 60 },
  { rzad: 4, n: 6, co: 71, x0: -236.5, bok: 8140, fala: 60, ku: 1, dl: 110, szer: 60 }, { rzad: 4, n: 6, co: 71, x0: 236.5, bok: 8140, fala: 60, ku: 1, dl: 110, szer: 60 }
].map(Object.freeze));
/** Przy dworcu wolny jest tylko pas za hangarami płyty promów (bok 7896), a przed drogą z kosmosu (8500): dwa szeregi małych łóż w module `parking-dworzec`. */
export const SZEREGI_DWORCA = Object.freeze([
  { rzad: 4, n: 6, co: 71, x0: -236.5, bok: 8025, fala: 60, ku: 1, dl: 110, szer: 60 }, { rzad: 4, n: 6, co: 71, x0: 236.5, bok: 8025, fala: 60, ku: 1, dl: 110, szer: 60 },
  { rzad: 4, n: 6, co: 71, x0: -236.5, bok: 8385, fala: 60, ku: 1, dl: 110, szer: 60 }, { rzad: 4, n: 6, co: 71, x0: 236.5, bok: 8385, fala: 60, ku: 1, dl: 110, szer: 60 }
].map(Object.freeze));

/** Zajezdnia: tory postojowe (`lacznica-szyna`) i pięć rzędów pustych platform, największe najbliżej kanału. `n` — sztuk po każdej stronie hali przeglądów. */
export const RZEDY_ZAJEZDNI = Object.freeze([{ rodzaj: 'liniowiec', bok: 5420, n: 2 }, { rodzaj: 'jacht', bok: 6070, n: 2 }, { rodzaj: 'niszczyciel', bok: 6720, n: 2 }, { rodzaj: 'fregata', bok: 7370, n: 3 }, { rodzaj: 'kurier', bok: 8020, n: 3 }].map(Object.freeze));
const ZAJEZDNIA = Object.freeze([5, 9]);
/** Wykonanie kolejnych par kawałków rury: ta sama gródź ani te same szafy nie stoją dwa razy z rzędu. */
const ODMIANY_RUR = Object.freeze([0, 1, 2, 0, 2, 1]);

/** Budowle, których nie wolno zastawić: tak samo jak w `przesla21.js` [m od środka przęsła do środka budowli]. */
const PORT_R01 = 9460, SCIANA_R01 = 17974, POL_PORTU = 8300, POL_HALI = 9100, HALA_ZEBRA = 8500, KONIEC_P04 = 7390;
const NAZWY = Object.freeze(['', 'odkryty tor', 'brama', 'stocznia R01', 'huta H02', 'magazyn M03', 'terminal P04', 'hala C', 'zajezdnia platform', 'dworzec', 'stocznia wojskowa']);

/** Liczba całkowita 0…2²⁴ − 1 z numeru: ta sama przy każdym powrocie. Bez `Math.random`, bo układ nie może ruszać sekwencji gry. */
function skrot(a, b) {
  let h = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) ^ Math.imul(b + 0x9e3779b9 | 0, 0x297a2d39); h = Math.imul(h ^ (h >>> 13), 0x7feb352d);
  return (h ^ (h >>> 16)) & 0xffffff;
}
const czesc = (u) => Math.round(u * 0x1000000), DO_ZAJETYCH = czesc(.75), DO_ZYWYCH = czesc(.81), CO60 = czesc(.6), CO30 = czesc(.3), CO85 = czesc(.85);

/** Układ lewej strony tej orbity, jeden na orbitę: ten sam obiekt biorą obraz, kolizje, trasa kolei, napisy i ekrany. */
export const lewaOrbity21 = (o) => (o.lewa21 ??= utworzLewa21(o));

/** Układ lewej strony orbity `o`. Liczy się raz: przerwa na tor musi być już ustawiona. */
export function utworzLewa21(o) {
  const N = o.liczba, K = o.krok, POL = K / 2, CW = K / 4, C = CO_LEWA, P = PRZESZKODA_LEWA, U = UKLAD_LEWA, dworce = dworce21(o).filter((d) => d.brzegi?.includes(1));
  const zawin = (k) => k - N * Math.floor(k / N), zeZnakiem = (k) => k - N * Math.floor(k / N + .5), sZnakiem = (s) => s - o.obwod * Math.floor(s / o.obwod + .5);
  const CO = new Uint8Array(N), DOK = new Uint8Array(N), RZEDY = new Uint8Array(N), KOLEJ = new Uint8Array(N), PRZESZKODA = new Uint8Array(N), NR_PARKINGU = new Int32Array(N);
  const odcinki = [], parkingi = [], otwory = [], zajezdnia = [], parkingPo = new Map(), naPokladzie = new Map(), podSpodem = new Map(), miasta = o.przerwa ? MIASTA_LEWEJ : [];

  // ── Reguła: co stoi w przęśle ──
  function przeszkoda(i) {
    const s = (i + .5) * K, w = o.porty;
    if (sektorWPrzerwie21(o, i)) return P.tor;
    if (poleBramy21(o, i)) return P.brama;
    if (przesloStoczni(o, s)) return P.stocznia;
    if (Math.abs(s) < PORT_R01) return P.R01;
    if (Math.abs(s - w.H02) < POL_PORTU) return P.H02;
    if (Math.abs(s - w.M03) < POL_PORTU) return P.M03;
    if (Math.abs(s - w.P04) < POL_PORTU) return P.P04;
    if (Math.abs(s - o.hala) < POL_HALI) return P.halaC;
    if (i >= ZAJEZDNIA[0] && i <= ZAJEZDNIA[1]) return P.zajezdnia;
    for (const d of dworce) if (s > d.od - 200 && s < d.do + 200) return P.dworzec;
    return P.brak;
  }
  for (let j = 0; j < N; j++) PRZESZKODA[j] = przeszkoda(zeZnakiem(j));
  const wyjatek = (i) => miasta.some((m) => i >= m.stacja.przesla[0] && i <= m.stacja.przesla[1] || i >= m.parking[0] && i <= m.parking[1]);
  const wolne = (i) => !PRZESZKODA[zawin(i)] && !wyjatek(zeZnakiem(i));
  const daj = (i, co, rzedy = 0, kolej = 0) => { const j = zawin(i); CO[j] = co; RZEDY[j] = rzedy; KOLEJ[j] = kolej; };
  const daDok = (i, ostatni) => { const j = zawin(i), n = zeZnakiem(i); CO[j] = C.dok; DOK[j] = ostatni ? 2 : zakladOrbity21(o, n) || jednostkaWDoku21(n); };

  /** Ciąg wolnych przęseł a…b między dwiema przeszkodami. */
  function ciag(a, b) {
    const dl = b - a + 1, miasto = miasta.find((m) => a >= m.kolej[0] && b <= m.kolej[1]), srodek = b - 7 - (a + 2) + 1, m0 = a + 2;      // parking zaraz za przystankiem: między nimi nie ma wtedy wcięcia brzegu
    for (let i = a; i <= b; i++) {
      const d = b - i + 1, e = i - a + 1;
      if (dl <= 2 || d <= 3) daDok(i, d === 1);
      else if (!miasto) {      // tunel tu jeszcze nie działa: dok, który dziś stoi, zostaje, a miejsce po elektrowniach ORC to parking przy bramie i wolny pokład
        if (zakladOrbity21(o, zeZnakiem(i))) daDok(i, false); else if (e <= 4) daj(i, C.parking, 6); else daj(i, C.poklad);
      } else if (dl < 7) daj(i, C.poklad);
      else if (d <= 7) daj(i, C.zjazd, 0, 1);
      else if (e <= 2 && dl >= 9) daj(i, C.przystanek, 6, 1);
      else if (srodek >= 12 && i >= m0 && i < m0 + 4) daj(i, C.parking, 7, 1);
      else daj(i, C.szyna, 0, 1);
    }
    if (miasto && dl >= 7) odcinki.push(nowyOdcinek(miasto, a, b));
  }

  // ── Odcinki szyn ──
  function nowyOdcinek(miasto, a, b) {
    const nr = miasto.baza + 1 + odcinki.filter((q) => q.miasto === miasto.id && !q.stacja).length, id = 'M' + (nr - miasto.baza), dok = b - 2, koniec = dok * K, profil = b - a + 1 < 12 ? 'stromy' : 'dlugi';
    // szyny zaczynają się za budynkiem portu P04, który wystaje poza swoje przęsła
    const od = PRZESZKODA[zawin(a - 1)] === P.P04 ? Math.max(a * K, o.porty.P04 + KONIEC_P04) : a * K, szczyt = koniec - U.doki[profil], przystanek = b - a + 1 >= 9, bok = szczyt + U.bok[profil], front = koniec - U.doki.kolejka;
    return odcinek({ id, nr, miasto: miasto.id, stacja: false, nazwa: 'Kolej', przesla: [a, b], od, szczyt, profil, slot0: a * K + U.przodOdcinka, slot1: szczyt - U.przedSzczytem, windy: dosun(miasto.windy[id], od), front,
      winda2: a * K + (przystanek ? U.windaKolejki : U.windaBezHali), bokDrogi: [[szczyt, POKLAD_LEWY.szyna], [bok, POKLAD_LEWY.szyna], [bok + U.bok.dl, 0]], komora: [dok, dok + 5],
      hala: przystanek ? [a * K + POL, 1] : null, pawilon: przystanek ? a * K + 1.5 * POL : null, znak: null });
  }
  /** Szyna między windami składa się z całych kawałków K / 4, więc każda winda dosuwa się do najbliższego podziału (najwyżej o 237 m). */
  function dosun(windy, od) {
    let koniec = od; const w = [];
    for (const s of windy) { const start = koniec + Math.max(1, Math.round((s + U.winda[0] - koniec) / CW)) * CW; w.push(start - U.winda[0]); koniec = start - U.winda[0] + U.winda[1]; }
    return w;
  }
  function odcinek(q) {
    const p = PROFILE_ZJAZDU[q.profil], k = PROFILE_ZJAZDU.kolejki, koniecDrogi = q.bokDrogi[q.bokDrogi.length - 1][0], szyny = [];
    q.wykop = [q.szczyt + p.wykop[0], q.szczyt + p.wykop[1]]; q.portal = [q.wykop[1], q.wykop[1] + U.portal]; q.stopa = q.szczyt + p.dl;
    q.wykopKolejki = [q.front + k.wykop[0], q.front + k.wykop[1]]; q.stopaKolejki = q.front + k.dl; q.szynaKolejki = [q.winda2 + U.windaStatkow, q.stopaKolejki];
    // na długim odcinku statki jadą do czoła dłużej, więc jest ich na pokładzie więcej: jeden na każde 7 km
    q.stale = 5 + Math.max(0, Math.ceil((q.front - q.winda2 - 5500) / 7000));
    let s = q.od; for (const w of q.windy) { if (w + U.winda[0] - s > CW - 1) szyny.push([s, w + U.winda[0]]); s = w + U.winda[1]; }
    szyny.push([s, koniecDrogi]); q.szyny = szyny;
    return q;
  }
  for (const m of miasta) {
    const S = m.stacja; for (let i = S.przesla[0]; i <= S.przesla[1]; i++) daj(i, C.stacja, 7, 1);
    for (let i = m.parking[0]; i <= m.parking[1]; i++) daj(i, C.parking, 7);
    odcinki.push(odcinek({ id: S.id, nr: m.baza, miasto: m.id, stacja: true, nazwa: S.nazwa, przesla: S.przesla.slice(), od: S.przesla[0] * K, szczyt: S.szczyt, profil: 'stromy', slot0: S.slot, slot1: S.slot, windy: [S.slot], front: S.front, winda2: S.winda2, bokDrogi: S.bokDrogi, komora: S.komora.slice(),
      hala: [S.hala, S.modulyHali], pawilon: S.pawilon, znak: S.znak }));
  }
  // ciągi od R01 dookoła: przęsło 0 jest zawsze zajęte, więc żaden ciąg nie przecina początku pętli
  for (let j = 0, a = -1; j <= N; j++) {
    const w = j < N && wolne(j); if (w && a < 0) a = j;
    if (!w && a >= 0) { const od = zeZnakiem(a); ciag(od, od + j - 1 - a); a = -1; }
    if (j < N && PRZESZKODA[j] === P.dworzec) CO[j] = C.dworzec;
    if (j < N && PRZESZKODA[j] === P.zajezdnia) CO[j] = miasta.length ? C.zajezdnia : C.poklad;
    if (j < N && PRZESZKODA[j] === P.stocznia) CO[j] = C.poklad;
  }
  odcinki.sort((p, q) => p.nr - q.nr);
  // basen stoczni wojskowej: w pokładzie jest otwór, a dno i ściany ma jej model (`src/3d/ringSzeroki/stocznia/`)
  if (o.ladRingu) { const s = sZnakiem(STOCZNIA_W.s), w = STOCZNIA_W.basen; otwory.push({ rodzaj: 'basen', od: s + w.od, do: s + w.do, b0: w.b0, b1: w.b1, lico: s + w.do }); }

  // ── Modele stojące w jednym miejscu ──
  const wpisz = (mapa, id, s, odmiana = 0, zwrot = 1, bok = 0, dl = MODULY_LEWA[id].dl, przeslo = Math.floor(s / K + 1e-9)) => { const j = zawin(przeslo); let l = mapa.get(j); if (!l) mapa.set(j, l = []); l.push({ id, s, odmiana, zwrot, bok, dl }); };
  /** `lico` — dokąd przez otwór świeci Słońce: w wykopie do lica portalu, bo dalej wisi nad nim łuk. */
  const otwor = (rodzaj, od, doS, b0, b1, lico = doS) => otwory.push({ rodzaj, od, do: doS, b0, b1, lico });
  function windaStatkow(s, bok = POKLAD_LEWY.kolejka) { const [b0, b1] = MODULY_LEWA['winda-statkow'].bok, w = bok - POKLAD_LEWY.kolejka; otwor('windaStatkow', s - U.windaStatkow, s + U.windaStatkow, b0 + w, b1 + w); wpisz(naPokladzie, 'winda-statkow', s, 0, 1, w); }

  /** Kawałki szyny gracza: całe 1892 m, dopóki jest płasko, dalej 473 m. Na pokładzie klinga ma spód 840 m pod osią, w wykopie i rurze 690 m. */
  function szynaGracza(q) {
    const p = PROFILE_ZJAZDU[q.profil], stop = q.portal[1];
    for (const [a, b] of q.szyny) for (let s = a; s < b - 1;) {
      const calosc = s + K <= Math.min(b, q.szczyt) + .01, dl = calosc ? K : CW, m = s + dl / 2, x = m - q.szczyt, mapa = m < stop ? naPokladzie : podSpodem;
      const id = calosc ? 'szyny-zejscie' : q.profil === 'stromy' && x > 0 && x < U.wysokaSzyna ? 'szyny-rampa-wysoka' : zZjazdu(p, x + dl / 2) - 690 > POKLAD_LEWY.z ? 'szyny-poklad' : 'szyny-rampa', bok = bokZjazdu(q, m);
      wpisz(mapa, id, m, bok < 1000 ? 1 : 0, 1, bok, dl); s += dl;
    }
  }
  function szynaKolejki(q) {
    const [a, b] = q.szynaKolejki;
    for (let s = a; s < b - 1;) { const calosc = s + K <= q.front + .01, dl = calosc ? K : CW, m = s + dl / 2; wpisz(m < q.wykopKolejki[1] ? naPokladzie : podSpodem, calosc ? 'lacznica-szyna' : 'szyna-kolejki', m, 0, 1, POKLAD_LEWY.kolejka, dl); s += dl; }
  }
  /** Rura od portalu do komory. Długa ma równy podział i zmienia odmianę co kawałek; krótka to jeden kawałek, który wystaje w głąb komory. `ODMIANY_RUR` co drugi kawałek wybiera wykonanie
   *  (gródź, szafy, przejście); model, który go nie ma, stoi w pierwszym. */
  function rury(q, miasto) {
    const a = q.portal[1], koniec = q.komora[0] * K, n = Math.max(1, Math.round((koniec - a) / POL)), co = n > 1 ? (koniec - a) / n : POL, zwykla = (i) => (i & 1 ? 'rura-b' : 'rura-a');
    for (let i = 0; i < n; i++) {
      const s = a + (i + .5) * co, w = n > 1 ? miasto.rury.find((r) => s > r[0] && s < r[1]) : null;
      wpisz(podSpodem, w && !(i & 1) ? w[2] : zwykla(n > 1 ? i : q.nr), s, ODMIANY_RUR[(i >> 1) % ODMIANY_RUR.length], i & 2 ? -1 : 1, bokZjazdu(q, s), co);
    }
    // rura kolejki kończy się wrotami (odmiana 1): przy PORCIE we własnej ścianie, przy M w komorze
    const b = q.wykopKolejki[1], m = koniec > q.stopaKolejki ? Math.max(1, Math.round((q.stopaKolejki - b) / POL)) : 1, dl = m > 1 ? (q.stopaKolejki - b) / m : POL;
    for (let i = 0; i < m; i++) wpisz(podSpodem, 'rura-kolejki', b + (i + .5) * dl, m > 1 && i === m - 1 ? 1 : 0, 1, POKLAD_LEWY.kolejka, dl);
  }
  function komora(q) {
    const [a, b] = q.komora, niska = q.stacja, rodzaj = niska ? 'komora-niska-' : 'komora-wysoka-';
    wpisz(podSpodem, niska ? 'komora-czolo-niskie' : 'komora-czolo-wysokie', a * K); wpisz(podSpodem, 'komora-wylot', (b + 1) * K, niska ? 0 : 1, 1, 0, 40, b);
    // szyb towarowy (odmiana b) tylko tam, gdzie nad komorą stoi dok albo hala C; między nimi i pod bramą odmiana a, na przemian w lustrze
    for (let i = a; i <= b; i++) { const j = i - a, szyb = !(j & 1) && (niska || j < 3); wpisz(podSpodem, rodzaj + (szyb ? 'b' : 'a'), (i + .5) * K, 0, j & (szyb ? 2 : 1) ? -1 : 1); }
  }
  for (const q of odcinki) {
    const miasto = miasta.find((m) => m.id === q.miasto), [w0, w1] = MODULY_LEWA['winda-gracza'].bok, stromy = q.profil === 'stromy' ? 0 : 1, srodek = (w) => (w[0] + w[1]) / 2;
    for (const s of q.windy) { otwor('winda', s + U.winda[0], s + U.winda[1], w0, w1); wpisz(naPokladzie, 'winda-gracza', s + (U.winda[0] + U.winda[1]) / 2); }
    windaStatkow(q.winda2);
    otwor('wykop', q.wykop[0], q.wykop[1] + U.otworZaLicem[q.profil], ...MODULY_LEWA['wykop-stromy'].bok, q.wykop[1]); wpisz(naPokladzie, 'wykop-' + q.profil, srodek(q.wykop), 0, 1, POKLAD_LEWY.szyna); wpisz(naPokladzie, 'portal-zjazdu', srodek(q.portal), stromy, 1, POKLAD_LEWY.szyna);
    otwor('wykopKolejki', q.wykopKolejki[0], q.wykopKolejki[1], ...MODULY_LEWA['wykop-kolejki'].bok); wpisz(naPokladzie, 'wykop-kolejki', srodek(q.wykopKolejki), 0, 1, POKLAD_LEWY.kolejka);
    if (q.hala) { const [s, n] = q.hala; for (let i = 0; i < n; i++) wpisz(naPokladzie, 'hala', s + (i + .5) * POL, i); wpisz(naPokladzie, 'hala-czolo', s, 0, -1); wpisz(naPokladzie, 'hala-czolo', s + n * POL, 1, 1); wpisz(naPokladzie, q.nr & 1 ? 'pawilon-b' : 'pawilon-a', q.pawilon); }
    if (q.znak !== null) wpisz(naPokladzie, 'znak-stacji', q.znak);
    // maszty wezwania: przy stacji do lica portalu, na odcinku do szczytu, za którym nikt już nie wsiada
    const kres = q.stacja ? q.wykop[1] : q.szczyt; for (let h = Math.ceil((q.od + 40) / POL - .8); (h + .8) * POL < kres; h++) wpisz(naPokladzie, 'maszt', (h + .8) * POL, h & 1);
    szynaGracza(q); szynaKolejki(q); rury(q, miasto); komora(q);
  }
  for (const m of miasta) {
    for (const s of m.zajezdnia.windy) windaStatkow(s, m.zajezdnia.bokWind);
    const [a, b] = ZAJEZDNIA, c = m.zajezdnia.przeglad, strony = [[a * K, c * K], [(c + 1) * K, o.porty.M03 - POL_PORTU]];
    RZEDY_ZAJEZDNI.forEach((r, j) => {
      for (let i = a; i <= b; i++) if (i !== c) wpisz(naPokladzie, 'lacznica-szyna', (i + .5) * K, 0, 1, r.bok, K);
      for (const [s0, s1] of strony) for (let i = 0; i < r.n; i++) zajezdnia.push({ rodzaj: r.rodzaj, s: s0 + (s1 - s0) * (i + .5) / r.n + (j & 1 ? 90 : -90), bok: r.bok });
    });
  }
  wpisz(naPokladzie, 'Warsztat', (MIASTA_LEWEJ[0].zajezdnia.przeglad + .5) * K);

  // ── Parkingi ──
  /** Parking na przęsłach a…a + n − 1. Zakończenie stoi za ostatnim modułem, na wolnym pokładzie obok; gdy obie strony są zastawione, ustępuje mu jeden moduł.
   * Obok drugiego parkingu (przystanek M2 i M5) szeregi idą dalej bez zakończenia. */
  function parking(id, a, n, rzedy, przed, za) {
    const pelny = rzedy !== RZAD_LEWA.S, szeregi = pelny ? SZEREGI_LOZ.filter((q) => q.rzad & rzedy) : SZEREGI_DWORCA, sasiad = (i) => { const c = CO[zawin(i)]; return c === C.parking || c === C.przystanek; }, ciasny = pelny && !przed && !za && !sasiad(a - 1) && !sasiad(a + n), KON = MODULY_LEWA['parking-koniec'].dl, ile = 2 * n - (ciasny ? 1 : 0), start = a * K + (ciasny ? 36 + KON : 0), kres = start + ile * POL;
    const k0 = pelny && (przed || ciasny), k1 = pelny && (za || ciasny), naModul = szeregi.reduce((w, q) => w + q.n, 0); let okno;
    if (k0) wpisz(naPokladzie, 'parking-koniec', start - KON / 2, 0, -1);
    if (k1) wpisz(naPokladzie, 'parking-koniec', kres + KON / 2, 0, 1);
    wpisz(naPokladzie, 'wieza-nadzoru', k0 && !k1 ? start - KON / 2 : kres + KON / 2);
    const q = { id, od: start - (k0 ? KON : 0), do: kres + (k1 ? KON : 0), rzedy, miejsca: ile * naModul, przesla: [a, a + n - 1], start, ile, naModul, szeregi, przyloty: pelny, oznaczone: -1, ziarno: zawin(a) + 1,
      /** Okno między wieżami, którym małe statki nadlatują z kosmosu i odlatują: { s, szer } albo null (tam brzeg nie ma wież i droga jest wolna). */
      get nalot() { if (okno === undefined) okno = pelny && brzegOrbity21(o).miasta.some((m) => a >= m.od && a + n - 1 <= m.do) ? oknoNalotu21(this, wiezeOrbity21(o).wieze, K) : null; return okno; } };
    parkingi.push(q); parkingPo.set(id, q);
  }
  const otwarty = (i) => { const co = CO[zawin(i)]; return co === C.poklad || co === C.szyna || co === C.zjazd; };
  for (let j = 0, n = 1; j < N; j += n, n = 1) if (RZEDY[j]) {
    const a = zeZnakiem(j); while (RZEDY[zawin(a + n)] === RZEDY[j] && CO[zawin(a + n)] === CO[j]) n++;
    const q = odcinki.find((w) => a >= w.przesla[0] && a <= w.przesla[1]);
    parking(q ? (CO[j] === C.parking ? q.id + '-P' : q.id) : miasta.some((m) => a === m.parking[0]) ? 'TN-B' : 'P' + a, a, n, RZEDY[j], otwarty(a - 1), otwarty(a + n));
  }
  // dworzec: małe statki za hangarami płyty promów, bez własnych przylotów, bo tym samym pasem odlatują promy i liniowce
  for (const d of dworce) for (let i = 0; i < 2; i++) { const a = d.przesla[0] + 1 + 4 * i; RZEDY[zawin(a)] = RZEDY[zawin(a + 1)] = RZAD_LEWA.S; parking(d.id + (i + 1), a, 2, RZAD_LEWA.S, false, false); }
  parkingi.sort((p, q) => p.start - q.start).forEach((q, nr) => { for (let i = q.przesla[0]; i <= q.przesla[1]; i++) NR_PARKINGU[zawin(i)] = nr + 1; });
  // jedno łoże M przy pawilonie PORTU jest zawsze wolne i oznaczone: miejsce na przyszły własny statek gracza
  for (const q of odcinki) if (q.stacja) {
    const p = parkingPo.get(q.id), w = {}; let naj = Infinity, nr = -1;
    for (let i = 0; i < p.miejsca; i++) { loze(q.id, i, w); const d = Math.abs(w.s - q.pawilon) + w.bok; if (w.rzad === RZAD_LEWA.M && d < naj) { naj = d; nr = i; } }
    p.oznaczone = nr;
  }
  otwory.sort((p, q) => p.od - q.od);

  /**
   * Miejsce `nr` na parkingu `id` → wy: { s, bok, z (spód statku), kurs [rad]: 0 z lotem, +π/2 ku kosmosowi, rzad (bit), zajete, ruch, model (`STATKI_LEWA`), lakier } albo null.
   * Numer liczy się modułami od początku, w module szeregami od kanału; z numeru wynika statek, lakier i zajętość. `ruch: 1` (6% łóż) — stąd odlatują i tu lądują statki,
   * więc stojącego nie rysuj; ich położenie liczy obraz z czasu gry. Obiekt `wy` ma mieć od razu wszystkie pola, wtedy odczyt nie tworzy śmieci.
   */
  function loze(id, nr, wy) {
    const p = parkingPo.get(id); if (!p || nr < 0 || nr >= p.miejsca) return null;
    const m = Math.floor(nr / p.naModul); let j = nr - m * p.naModul, r = 0;
    while (j >= p.szeregi[r].n) j -= p.szeregi[r++].n;
    const q = p.szeregi[r], x = q.x0 + (j - (q.n - 1) / 2) * q.co, f = 2 * Math.PI / POL, h = skrot(p.ziarno, nr), los = skrot(nr + 7919, p.ziarno), barwa = skrot(p.ziarno + 104729, nr) * (LAKIERY_LEWA / 2) >>> 24;
    wy.s = p.start + (m + .5) * POL + x; wy.bok = q.bok + q.fala * Math.cos(f * x); wy.z = POKLAD_LEWY.loze;
    wy.kurs = q.ku * Math.PI / 2 - Math.atan(q.fala * f * Math.sin(f * x)); wy.rzad = q.rzad;
    wy.zajete = nr !== p.oznaczone && h < DO_ZAJETYCH ? 1 : 0; wy.ruch = p.przyloty && nr !== p.oznaczone && h >= DO_ZAJETYCH && h < DO_ZYWYCH ? 1 : 0;
    wy.model = q.rzad === 1 ? 0 : q.rzad === 2 ? (los < CO60 ? 1 : 2) : los < CO30 ? 3 : los < CO60 ? 4 : los < CO85 ? 5 : 6;
    wy.lakier = 2 * barwa + ((m * q.n + j) & 1);      // sąsiad w rzędzie ma inną parzystość, więc nigdy tego samego lakieru
    return wy;
  }

  // ── Odczyt ──
  function przeslo(k, wy) { const j = zawin(k); wy.co = CO[j]; wy.dok = DOK[j]; wy.rzedy = RZEDY[j]; wy.kolej = KOLEJ[j]; wy.przeszkoda = PRZESZKODA[j]; return wy; }
  /** Czy na połówce przęsła ze środkiem w `t` jest krawędź kanału: tam, gdzie stoi żebro pod głowicą, bez bram, hali C, ścian R01 i dworców. */
  function krawedz(j, i, t) {
    if (PRZESZKODA[j] === P.tor || PRZESZKODA[j] === P.brama || PRZESZKODA[j] === P.halaC || Math.abs(t - o.hala) < HALA_ZEBRA || t > -PORT_R01 && t < SCIANA_R01) return false;
    for (const d of dworce) if (t > d.od - POL && t < d.do + POL) return false;
    return true;
  }
  const wsiada = (i) => { if (!KOLEJ[zawin(i)]) return false; for (const q of odcinki) if (q.slot1 >= i * K && q.slot0 < (i + 1) * K) return true; return false; };
  /**
   * Co stoi na pokładzie w przęśle `k` i w jego otworach, aż po portal zjazdu: stawiaj(id, s, odmiana, zwrot, bok, dl). `s` — środek modelu, `bok` — ile
   * dodać do Y modelu (oś szyny; 0, gdy jego Y jest bezwzględne), `dl` — długość miejsca wzdłuż ringu; gdy różni się od długości modelu, model się rozciąga.
   */
  function moduly(k, stawiaj) {
    const j = zawin(k), i = zeZnakiem(k), co = CO[j], lista = naPokladzie.get(j), tu = wsiada(i), brzeg = brzegOrbity21(o);
    for (let b = 0; b < 2; b++) {
      const t = (i + .25 + b * .5) * K;
      if (krawedz(j, i, t)) stawiaj(b ? (tu && i & 1 && wsiada(i + 1) ? 'keja-gladka' : 'keja-rozdzielnia') : tu ? 'keja-wezwanie' : 'keja-gladka', t, i & 1, 1, 0, POL);
      if (co && PRZESZKODA[j] !== P.stocznia && brzeg.najwezejWPolowce(2 * k + b) === W_PELNY) stawiaj('skraj', t, b, 1, 0, POL);      // gdzie brzeg jest węższy, krawędzią pokładu jest gzyms muru (`brzeg21.js`)
    }
    if (co === C.dok) stawiaj('Pochylnia', (i + .5) * K, DOK[j], 1, 0, MODULY_LEWA.Pochylnia.dl);
    const p = NR_PARKINGU[j] ? parkingi[NR_PARKINGU[j] - 1] : null;
    if (p) for (let m = 0; m < p.ile; m++) { const s = p.start + (m + .5) * POL; if (zawin(Math.floor(s / K)) !== j) continue; if (p.rzedy & 1) stawiaj('parking-l', s, m & 1, 1, 0, POL); if (p.rzedy & 2) stawiaj('parking-m', s, m & 1, 1, 0, POL); if (p.rzedy & 4) stawiaj(p.przyloty ? 'parking-s' : 'parking-dworzec', s, m & 1, 1, 0, POL); }
    if (lista) for (let n = 0; n < lista.length; n++) { const q = lista[n]; stawiaj(q.id, q.s, q.odmiana, q.zwrot, q.bok, q.dl); }
  }
  /** To samo pod pokładem, za portalem: rury, komory rozrządowe i dalszy ciąg szyn. Tor główny pod kanałem należy do `tunelA21.js`. */
  function podPokladem(k, stawiaj) { const l = podSpodem.get(zawin(k)); if (l) for (let n = 0; n < l.length; n++) { const q = l[n]; stawiaj(q.id, q.s, q.odmiana, q.zwrot, q.bok, q.dl); } }

  // ── Wezwanie platformy ──
  const nazwyBram = [], nazwyKm = new Map();
  for (let i = 1; i <= o.wloty.ile; i++) nazwyBram[i] = 'brama G' + String(i).padStart(4, '0');
  const kilometr = (s) => { const km = Math.round(s / 1000); let n = nazwyKm.get(km); if (!n) nazwyKm.set(km, n = 'Kolej, km ' + km); return n; };
  function coTuStoi(s) {
    const i = Math.floor(s / K), j = zawin(i), p = PRZESZKODA[j];
    return p === P.brama ? nazwyBram[Math.abs(poleBramy21(o, i))] : p ? NAZWY[p] : CO[j] === C.dok ? 'dok' : CO[j] === C.zjazd ? 'zjazd' : 'pokład bez szyn';
  }
  /**
   * Najbliższe miejsce wsiadania z drogi `s` (tu okręt wyhamuje) dla platformy o połowie długości `pol`. Czy okręt jest w kanale, sprawdza wołający.
   * wy.najblizej jest zawsze wypełnione (`odleglosc` dodatnia w stronę lotu); bez szyn na ringu `odleglosc` to Infinity.
   */
  function wezwanie(s, pol, wy) {
    const x = sZnakiem(s), N0 = wy.najblizej ??= { s: 0, odleglosc: 0, nazwa: '' }; let naj = null, slot = NaN, dl = Infinity;
    for (let i = 0; i < odcinki.length; i++) {
      const q = odcinki[i], a = q.slot0 === q.slot1 ? q.slot0 : q.slot0 - Math.max(0, U.polNajwiekszej - pol), c = x < a ? a : x > q.slot1 ? q.slot1 : x, d = sZnakiem(c - x);
      if (Math.abs(d) < Math.abs(dl)) { naj = q; slot = c; dl = d; }
    }
    N0.s = slot; N0.odleglosc = dl; N0.nazwa = naj ? (naj.slot0 === naj.slot1 ? naj.nazwa : kilometr(slot)) : '';
    wy.wolno = Math.abs(dl) <= U.zasieg; wy.slot = wy.wolno ? slot : NaN; wy.odcinek = wy.wolno ? naj.id : ''; wy.powod = wy.wolno ? '' : coTuStoi(x);
    return wy;
  }

  // Odcinek: { id, nr, stacja, przesla, od, szczyt, profil, slot0, slot1, windy, front, winda2, stale (statków w kolejce), wykop, portal, stopa, wykopKolejki, stopaKolejki, bokDrogi [[s, bok]…],
  // komora [przęsło od, do], hala [początek, modułów], pawilon, znak, szyny [[od, do]…] szyny gracza poza windami, szynaKolejki }, drogi w metrach na ringu.
  // Otwór: { rodzaj, od, do, b0, b1, lico (dokąd świeci przez niego Słońce) }. Parking: { id, od, do, rzedy, miejsca, przesla, start (pierwszy moduł), ile (modułów), oznaczone (wolne łoże gracza albo −1), nalot }.
  return { przeslo, odcinki, otwory, moduly, podPokladem, parkingi, loze, wezwanie, zajezdnia };
}
