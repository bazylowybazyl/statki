// HUTA — KOMPLEKS: KSIĘGA MASY całości (D-14 … D-16; czysty JS, bez three i DOM).
//
// Jednostki: 1/1 536 t (`UNITS_PER_TON` komory), liczby całkowite; ziarno rudy = 12 jednostek (konta rudy = ziarna × 12).
// WEJŚCIE = ładunki statków i zapas startowy kopca (stanowisko: `loaded`) + zapas startowy linii (`prefill`).
// Konta wewnętrzne: ruda (ładownia, ssanie, rura, lot, zasiek, taśma, koniec taśmy), PRZESYP (kolejka styku, lej),
// komora (taśma, lot, kupa, kula, żużel, krople, lej, gaz − zaliczka), linia (rura, struga, błona, pasmo), dzielenie
// (lot, grzebień, kasety, odbiór, wyjazd, szczelina, rynna, przetop w locie, zwój, kręgi, kieszeń).
// Wyjścia: żużel do doku (`slagOut`), zgorzelina (`scale`), kasety i kręgi ODEBRANE Z PLACU (etap 7, `odbior.js`: wyrób
// wydany przez dzielenie stoi na placu — konto `plac` — do odbioru), przetop, EMISJA KOMINA. (runda 2, etap 2) MAGAZYN
// WYROBÓW (`magazyn.js`) zastępuje plac tym samym stykiem: konta toru, podnośnika i magazynu (`held`), wyjście —
// wydane ze stanowisk wydawania, zapas startowy magazynu w WEJŚCIU; jego bilans i zgodność kont z pulą — w `elements`
// i `mismatch`.
// Dok żużla to obraz (D-15). (etap 5, uwaga użytkownika „kominy, z których leci dym, ten, który się zbiera od kuli”):
// gaz zebrany przez odciąg, który komora oddała separatorowi (jej konta `gasTank` + `gasOut`), jest w księdze kompleksu
// na kontach KOMINA (`komin.js`: kanał, skrzynia wentylatora, trzon) i na wyjściu EMISJI; zbiorniki tlenu komory
// zostają obrazem elementu (zasada G). Czwarty STYK: gasTank + gasOut komory = weszło do kanału komina.
// (runda 2, etap 4 — SPEC § 9) SEPARATOR w kompleksie dzieli ten gaz: dym na konta komina, opar na konto ZBIORNIKÓW
// separatora (`komin.js`) i z pełnych — na wyjście „tlen do sieci ringu” (`tony.tlen`); obraz zbiorników pokazuje te konta.
//
// STYKI (równości sprawdzane co krok): (1) koniec taśmy rudy (`taken`) = kolejka styku + lej + podane do komory
// (`fed`); (2) metal oddany gardzielą komory (`delivered`) = dopływ linii (`inflow`); (3) wyjście linii (`exited`) =
// wejście dzielenia; (4) gaz oddany separatorowi = weszło do kanału komina; (5) wydane przez dzielenie (kasety + kręgi)
// = plac + odebrane z placu. BILANS = WEJŚCIE − (konta + wyjścia) = 0; do tego bilanse elementów z ICH pul (`audit()` komory,
// linii i dzielenia, `balance()` stanowiska) i zgodność liczników z pulami (`mismatch`).
import { GRAIN_UNITS, LICZNIK } from '../wytop/komora.js';
import { GAL, GAL_N, LIN_LICZNIK } from '../formowanie/linia.js';
import { LICZ } from '../dzielenie/model.js';
import { RUN_CN } from '../ruda/ruda.worker.js';
import { PRZ } from './przesyp.js';
import { KO, LM, LM_N } from './magazyn.js';

const G = GRAIN_UNITS;
const KO_BASE = KO.base;
const PRZ_FED = PRZ.fed;
const LM_WYD = LM.wyd;

/**
 * Bilans całości w jednostkach. `cn` — liczniki stanowiska (układ `RUN_CN`, z odpowiedzi workera albo z gospodarza
 * na wątku), `pools` — przesyp (`transfer.pools()`), `fed` — podane do komory, `chamber`, `line`, `divider` (linia
 * i dzielenie mogą jeszcze nie istnieć — rozbieg). Zwraca obiekt z bilansem, stykami i kontami [t].
 */
export function complexAudit({ cn, pools, fed, chamber, line = null, divider = null, stack = null, yard = null }) {
  const C = chamber.counters;
  const split = chamber.split;
  // --- ruda (ziarna)
  const ore = cn[RUN_CN.hold] + cn[RUN_CN.suction] + cn[RUN_CN.pipe] + cn[RUN_CN.air] + cn[RUN_CN.bunker] + cn[RUN_CN.belt] + cn[RUN_CN.furnace];
  // bilans stanowiska z jego pul — i zgodność liczników odpowiedzi z nim (weszło = jest + wydane)
  const oreBal = Math.abs(cn[RUN_CN.bal]) + Math.abs(cn[RUN_CN.loaded] - ore - cn[RUN_CN.taken]);
  // --- komora (jednostki, z liczników; zgodność liczników z pulami — `audit().mismatch`)
  const slagPorcje = C[LICZNIK.slagFloes] + C[LICZNIK.slagThread] + C[LICZNIK.slagCatcher];
  const chamberIn = C[LICZNIK.metal] + split[1] * slagPorcje + C[LICZNIK.funnel] + C[LICZNIK.drops]
    + G * (C[LICZNIK.belt] + C[LICZNIK.flight] + C[LICZNIK.heap])
    + C[LICZNIK.gasBath] + C[LICZNIK.gasAir] + C[LICZNIK.gasDuct] - C[LICZNIK.gasAdvance]
    + (stack ? 0 : C[LICZNIK.gasTank]);
  const ca = chamber.audit();
  // --- linia
  let lineIn = 0; let lineBal = 0; let lineMis = 0; let prefill = 0; let inflow = 0; let exited = 0; let scale = 0;
  if (line) {
    const L = line.counters;
    lineIn = L[LIN_LICZNIK.pipe] + L[LIN_LICZNIK.jet] + L[LIN_LICZNIK.reservoir] + L[LIN_LICZNIK.strip];
    prefill = L[LIN_LICZNIK.prefill]; inflow = L[LIN_LICZNIK.inflow]; exited = L[LIN_LICZNIK.exited]; scale = L[LIN_LICZNIK.scale];
    const la = line.audit();
    lineBal = la.balance; lineMis = la.mismatch;
  }
  // --- dzielenie
  let plac = 0;
  let zapas = 0;
  let divIn = 0; let divOut = 0; let divBal = 0; let divMis = 0; let divLine = 0; let odebrane = 0; let kregi = 0; let przetop = 0; let wejscie = 0;
  if (divider) {
    const D = divider.view.licz;
    divIn = D[LICZ.lot] + D[LICZ.grzebien] + D[LICZ.kasety] + D[LICZ.odbior] + D[LICZ.wyjazd] + D[LICZ.szczelina] + D[LICZ.rynna]
      + D[LICZ.przetopLot] + D[LICZ.zwoj] + D[LICZ.kregi] + D[LICZ.kieszen];
    odebrane = D[LICZ.odebrane]; kregi = D[LICZ.odebraneKregi]; przetop = D[LICZ.przetop];
    divOut = odebrane + kregi + przetop;
    // (etap 7) place odbioru: wyrób wydany za bramę stoi na placu (konto `held`), wyjście dopiero przy odbiorze;
    // (runda 2, etap 2) magazyn wyrobów: konta toru, podnośnika i magazynu (`held`), wyjście `wydane`, zapas startowy
    if (yard) { divOut = yard.pickedK + yard.pickedR + przetop; plac = yard.held; zapas = yard.prefill || 0; }
    wejscie = D[LICZ.wejscie];
    const da = divider.audit();
    divBal = da.balance; divMis = da.mismatch; divLine = da.line;
  }
  // --- wyjścia komory
  const slagOut = split[1] * C[LICZNIK.slagOut];
  // gaz za separatorem: bez komina — zbiorniki i sieć komory (dawna księga), z kominem — konta komina i emisja
  const gasOut = stack ? 0 : C[LICZNIK.gasOut];
  const flue = stack ? stack.flue : 0;
  const emis = stack ? stack.emitted : 0;
  // (runda 2, etap 4) separator: opar w zbiornikach (konto) i oddany do sieci ringu (wyjście)
  const sepTanks = stack && stack.tanks ? stack.tanks : 0;
  const oxy = stack && stack.oxygenOut ? stack.oxygenOut : 0;
  // --- całość. WEJŚCIE rudy = weszło do stanowiska − wydane w jego rozbiegu (krater startowy kopca poszedł do dawnej
  // galerii pieca, zanim kompleks ruszył — tych ziaren w kompleksie nie ma)
  const IN = G * (cn[RUN_CN.loaded] - cn[RUN_CN.taken0]) + prefill + zapas;
  const INSIDE = G * (ore + pools.queue + pools.hopper) + chamberIn + lineIn + divIn + flue + sepTanks + plac;
  const OUT = slagOut + gasOut + oxy + emis + scale + divOut;
  const balance = IN - INSIDE - OUT;
  const styk = [
    cn[RUN_CN.taken] - cn[RUN_CN.taken0] - (pools.queue + pools.hopper + fed),
    line ? C[LICZNIK.delivered] - inflow : C[LICZNIK.delivered],
    divider ? exited - wejscie : 0,
    stack ? C[LICZNIK.gasTank] + C[LICZNIK.gasOut] - stack.inflow : 0,
    yard ? odebrane + kregi + zapas - yard.held - yard.pickedK - yard.pickedR : 0
  ];
  // (runda 2, etap 2) magazyn: bilans własny i zgodność kont z pulą wyrobów
  const ya = yard && yard.audit ? yard.audit() : null;
  const elements = [oreBal, ca.balance, lineBal, divBal, divLine, stack ? stack.balance() : 0, ya ? ya.balance : 0];
  const mismatch = ca.mismatch + lineMis + divMis + (fed !== C[LICZNIK.fed] ? 1 : 0) + (ya ? ya.mismatch : 0);
  const t = (u) => u / 1536;
  return {
    balance, styk, elements, mismatch,
    ok: balance === 0 && styk.every((v) => v === 0) && elements.every((v) => v === 0) && mismatch === 0,
    tony: {
      wejscie: t(IN), ruda: t(G * ore), przesyp: t(G * (pools.queue + pools.hopper)), komora: t(chamberIn), linia: t(lineIn), dzielenie: t(divIn),
      zuzel: t(slagOut), tlen: t(gasOut + oxy), zbiorniki: t(sepTanks), kanal: t(flue), komin: t(emis), zgorzelina: t(scale), przetop: t(przetop),
      // kasety i kręgi: odebrane z placu (wyjście); bez placu — wydane przez dzielenie; plac — wyroby na stołach odbioru
      kasety: t(yard ? yard.pickedK : odebrane), kregi: t(yard ? yard.pickedR : kregi), plac: t(plac),
      // (runda 2, etap 2) magazyn wyrobów: wyroby w nim (tor, podnośnik, magazyn) i zapas startowy (WEJŚCIE)
      magazyn: t(plac), zapas: t(zapas)
    }
  };
}

/**
 * (bateria, etap 2+3) KSIĘGA BATERII — jedna księga w tych samych jednostkach (1/1 536 t) dla trzech kotłów i jednej linii.
 * WEJŚCIE = ruda trzech stanowisk (weszło − wydane w ich rozbiegu) + zapas startowy linii + zapas startowy magazynu.
 * KONTA (na kocioł i): ruda stanowiska (ładownia … koniec taśmy), PRZESYP (kolejka styku + lej), KOMORA (jak w
 * kompleksie), STYK gardziel → gałąź (metal oddany gardzielą w kroku, który linia bierze w następnym — bufor kroku baterii),
 * GAŁĄŹ (metal w rurze gałęzi przed kolektorem), RURA GAZU kotła i jego KOMIN (rura zbiorcza, kanał, skrzynia, trzon);
 * wspólne: KOLEKTOR (metal gałęzi za wejściem do kolektora, do wargi), linia (struga, błona, pasmo), dzielenie, magazyn,
 * opar w drodze do zbiorników (bufor kroku), ZBIORNIKI separatora. WYJŚCIA: żużel trzech doków, emisja trzech kominów,
 * tlen do sieci ringu (+ upust), zgorzelina, przetop (złom mieszany, czoła, ogony, szczeliny), wydane z magazynu.
 * STYKI (co krok): (1) koniec taśmy rudy = kolejka + lej + podane do komory (na stanowisko); (2) metal oddany gardzielą
 * komory = podany linii + w buforze kroku (na kocioł); (3) dopływ gałęzi = podany linii (na gałąź); (4) wyjście linii =
 * wejście dzielenia; (5) gaz oddany separatorowi komory = weszło do jej komina; (6) opar oddany przez kominy = przyjęty
 * przez zbiorniki + w buforze kroku; (7) wydane przez dzielenie = magazyn + wydane. Do tego bilanse elementów z ICH pul
 * i zgodność liczników z pulami (`mismatch`). Zwraca bilans, styki, elementy i KONTA [t] (rozbicie dla panelu).
 * (etap 7b) MAGAZYN TRZECH METALI Z KOSZEM ZŁOMU (`createWarehouse({ metale, kosz })`): złom z przetopu od pierwszego kroku
 * kosza (`KO.base`) to konta POLE KOSZA i KOSZ, wyjście — WYWIEZIONY ZŁOM (towar `scrap`); przetop sprzed magazynu zostaje
 * wyjściem dzielenia. Elementy: bilans każdego metalu magazynu i bilans kosza; styk (8): przyrost konta PRZETOP dzielenia od
 * pierwszego kroku kosza = wejście kosza. Tony: `koszZlomu`, `polKosza`, `wywiezionyZlom`, `magazyn` (same wyroby),
 * `wydaneTowary` (steel, copper_wire, aluminum).
 */
/**
 * (bateria K1, wady W5 / W11 krytyka: księga na żywo alokowała co krok ok. 5 KB) PRACA KSIĘGI BATERII — bufory raz na baterię:
 * `r` — skalary (`AUD_R`), `styk` / `el` — styki i bilanse elementów (liczby w `r[AUD_R.nStyk]` / `r[AUD_R.nEl]`), `kot` —
 * konta kotłów (`AUD_K` × NK), `t` — konta całości (`AUD_T`), `sub` — wyniki pomocnicze modułów. `batteryAuditInto` wypełnia
 * je bez alokacji (co krok: bilans 0 po KAŻDYM kroku na żywo); `batteryAudit` — ten sam rachunek + obiekt jak dotąd (panel,
 * harness, testy — na żądanie).
 */
export const AUD_R = Object.freeze({ balance: 0, IN: 1, INSIDE: 2, OUT: 3, mismatch: 4, ok: 5, nStyk: 6, nEl: 7, stykAbs: 8, elAbs: 9, kosz: 10, metale: 11, yard: 12, size: 16 });
export const AUD_K = Object.freeze({ ruda: 0, przesyp: 1, komora: 2, styk: 3, galaz: 4, kolektor: 5, rura_gazu_i_komin: 6, zuzel: 7, komin: 8, opar: 9, wejscie: 10, n: 11 });
export const AUD_T = Object.freeze({
  wejscie: 0, linia: 1, galezie: 2, kolektor: 3, dzielenie: 4, magazyn: 5, zapasMagazynu: 6, zapasLinii: 7, oparWDrodze: 8, zbiorniki: 9,
  tlen: 10, zgorzelina: 11, przetop: 12, wydaneKasety: 13, wydaneKregi: 14, zuzel: 15, komin: 16, magazynWyroby: 17, koszZlomu: 18,
  polKosza: 19, wywiezionyZlom: 20, steel: 21, copper_wire: 22, aluminum: 23, size: 24
});
// indeksy jako stałe modułu (odczyt pól zamrożonych tabel w gorącej funkcji — pułapka 1 baterii)
const R_BAL = 0; const R_IN = 1; const R_INSIDE = 2; const R_OUT = 3; const R_MIS = 4; const R_OK = 5; const R_NS = 6; const R_NE = 7;
const R_SA = 8; const R_EA = 9; const R_KOSZ = 10; const R_MET = 11; const R_YARD = 12;
const KN = 11;
export function createBatteryAuditWork(NK = 3) {
  return { r: new Float64Array(AUD_R.size), styk: new Float64Array(32), el: new Float64Array(48), kot: new Float64Array(NK * KN), t: new Float64Array(AUD_T.size), sub: new Float64Array(16) };
}

/** Księga baterii do buforów `W` (`createBatteryAuditWork`) — bez alokacji. Zwraca `W`. */
export function batteryAuditInto(src, W) {
  const cn = src.cn; const transfers = src.transfers; const chambers = src.chambers; const line = src.line; const divider = src.divider;
  const stacks = src.stacks; const sepTanks = src.sepTanks; const yard = src.yard; const lineFed = src.lineFed; const linePending = src.linePending;
  const oparPending = src.oparPending[0];
  const NK = chambers.length;
  const R = W.r; const ST = W.styk; const EL = W.el; const KT = W.kot; const T = W.t; const O = W.sub;
  let IN = 0; let INSIDE = 0; let OUT = 0;
  let ns = 0; let ne = 0;
  let mismatch = 0;
  const BS = line ? line.view.branches : null;
  let zuzelT = 0; let kominT = 0;
  for (let i = 0; i < NK; i++) {
    const c = cn[i];
    const ch = chambers[i];
    const C = ch.counters;
    const split = ch.split;
    transfers[i].poolsInto(O);
    const queue = O[0]; const hopper = O[1];
    const fed = transfers[i].counters[PRZ_FED];
    const ore = c[RUN_CN.hold] + c[RUN_CN.suction] + c[RUN_CN.pipe] + c[RUN_CN.air] + c[RUN_CN.bunker] + c[RUN_CN.belt] + c[RUN_CN.furnace];
    EL[ne++] = Math.abs(c[RUN_CN.bal]) + Math.abs(c[RUN_CN.loaded] - ore - c[RUN_CN.taken]);
    const slagPorcje = C[LICZNIK.slagFloes] + C[LICZNIK.slagThread] + C[LICZNIK.slagCatcher];
    // komora: gaz za separatorem jej odciągu (zbiorniki i sieć komory) — na kontach komina baterii
    const chamberIn = C[LICZNIK.metal] + split[1] * slagPorcje + C[LICZNIK.funnel] + C[LICZNIK.drops]
      + G * (C[LICZNIK.belt] + C[LICZNIK.flight] + C[LICZNIK.heap])
      + C[LICZNIK.gasBath] + C[LICZNIK.gasAir] + C[LICZNIK.gasDuct] - C[LICZNIK.gasAdvance];
    ch.auditInto(O);
    EL[ne++] = O[0];
    mismatch += O[1] + (fed !== C[LICZNIK.fed] ? 1 : 0);
    const styk2 = C[LICZNIK.delivered] - lineFed[i];
    const st = stacks[i];
    EL[ne++] = st.balance();
    const gal = BS ? BS[i * GAL_N + GAL.mass] - BS[i * GAL_N + GAL.kolU] : 0;
    const kol = BS ? BS[i * GAL_N + GAL.kolU] : 0;
    const inI = G * (c[RUN_CN.loaded] - c[RUN_CN.taken0]);
    const slagOut = split[1] * C[LICZNIK.slagOut];
    IN += inI;
    INSIDE += G * (ore + queue + hopper) + chamberIn + styk2 + st.flue;
    OUT += slagOut + st.emitted;
    ST[ns++] = c[RUN_CN.taken] - c[RUN_CN.taken0] - (queue + hopper + fed);
    ST[ns++] = styk2 - linePending[i];
    ST[ns++] = BS ? BS[i * GAL_N + GAL.inCum] - lineFed[i] : 0;
    ST[ns++] = C[LICZNIK.gasTank] + C[LICZNIK.gasOut] - st.inflow;
    const k = i * KN;
    KT[k] = G * ore / 1536; KT[k + 1] = G * (queue + hopper) / 1536; KT[k + 2] = chamberIn / 1536;
    KT[k + 3] = styk2 / 1536; KT[k + 4] = gal / 1536; KT[k + 5] = kol / 1536;
    KT[k + 6] = st.flue / 1536; KT[k + 7] = slagOut / 1536; KT[k + 8] = st.emitted / 1536;
    KT[k + 9] = st.sentToTanks / 1536; KT[k + 10] = inI / 1536;
    zuzelT += slagOut / 1536; kominT += st.emitted / 1536;
  }
  // --- linia (gałęzie i kolektor są w jej koncie `pipe`)
  let lineIn = 0; let prefill = 0; let exited = 0; let scale = 0; let kolTot = 0; let pipeTot = 0;
  if (line) {
    const L = line.counters;
    lineIn = L[LIN_LICZNIK.pipe] + L[LIN_LICZNIK.jet] + L[LIN_LICZNIK.reservoir] + L[LIN_LICZNIK.strip];
    prefill = L[LIN_LICZNIK.prefill]; exited = L[LIN_LICZNIK.exited]; scale = L[LIN_LICZNIK.scale];
    pipeTot = L[LIN_LICZNIK.pipe];
    for (let i = 0; i < NK; i++) kolTot += BS[i * GAL_N + GAL.kolU];
    line.auditInto(O);
    EL[ne++] = O[0];
    mismatch += O[1];
  }
  // --- dzielenie i magazyn
  let divIn = 0; let przetop = 0; let plac = 0; let zapas = 0; let divOut = 0; let wejscie = 0; let odebrane = 0; let kregi = 0;
  if (divider) {
    const D = divider.view.licz;
    divIn = D[LICZ.lot] + D[LICZ.grzebien] + D[LICZ.kasety] + D[LICZ.odbior] + D[LICZ.wyjazd] + D[LICZ.szczelina] + D[LICZ.rynna]
      + D[LICZ.przetopLot] + D[LICZ.zwoj] + D[LICZ.kregi] + D[LICZ.kieszen];
    odebrane = D[LICZ.odebrane]; kregi = D[LICZ.odebraneKregi]; przetop = D[LICZ.przetop]; wejscie = D[LICZ.wejscie];
    divOut = yard ? yard.pickedK + yard.pickedR + przetop : odebrane + kregi + przetop;
    if (yard) { plac = yard.held; zapas = yard.prefill || 0; }
    divider.auditInto(O);
    EL[ne++] = O[0]; EL[ne++] = O[2];
    mismatch += O[1];
  }
  // (etap 7b) magazyn trzech metali z KOSZEM ZŁOMU: złom z przetopu od pierwszego kroku kosza (`KO.base` — przetop sprzed
  // magazynu zostaje wyjściem dzielenia) jest w polu kosza i w koszu (konta), wyjście — wywieziony złom (towar `scrap`)
  const hasYard = !!(yard && yard.auditInto);
  if (hasYard) yard.auditInto(O);
  const yMis = O[0]; const yBal = O[1]; const ym0 = O[2]; const ym1 = O[3]; const ym2 = O[4];
  const kBal = O[5]; const kMis = O[6]; const kWej = O[7]; const kPole = O[8]; const kKosz = O[9]; const kWyw = O[10];
  const hasKosz = hasYard && !!yard.kosz;
  const hasMetale = hasYard && !!yard.metale;
  let koszBase = 0;
  if (hasKosz && divider) {
    koszBase = yard.view.ko[KO_BASE];
    if (koszBase < 0) koszBase = przetop;       // kosz jeszcze bez kroku: cały przetop zostaje wyjściem dzielenia
    divOut = yard.pickedK + yard.pickedR + koszBase + kWyw;
    plac = yard.held + kPole + kKosz;
  }
  // --- gaz: opar w buforze kroku (oddany przez kominy, jeszcze nie w zbiornikach), zbiorniki, tlen do sieci + upust
  let sent = 0;
  for (let i = 0; i < NK; i++) sent += stacks[i].sentToTanks;
  const oparWay = sent - sepTanks.received;
  EL[ne++] = sepTanks.balance();
  if (hasYard) {
    EL[ne++] = yBal; mismatch += yMis;
    // (etap 7b) bilans każdego metalu magazynu i bilans kosza
    if (hasMetale) { EL[ne++] = ym0; EL[ne++] = ym1; EL[ne++] = ym2; }
    if (hasKosz) { EL[ne++] = kBal; mismatch += kMis; }
  }
  IN += prefill + zapas;
  INSIDE += lineIn + divIn + plac + oparWay + sepTanks.tanks;
  OUT += sepTanks.oxygenOut + sepTanks.vented + scale + divOut;
  const balance = IN - INSIDE - OUT;
  ST[ns++] = divider ? exited - wejscie : 0;
  ST[ns++] = oparWay - oparPending;
  ST[ns++] = yard ? odebrane + kregi + zapas - yard.held - yard.pickedK - yard.pickedR : 0;
  // (etap 7b) styk przetop → kosz: przyrost konta PRZETOP dzielenia od pierwszego kroku kosza = wejście kosza
  if (hasKosz) ST[ns++] = divider ? przetop - koszBase - kWej : 0;
  let sa = 0; let ea = 0;
  for (let k = 0; k < ns; k++) sa += ST[k] < 0 ? -ST[k] : ST[k];
  for (let k = 0; k < ne; k++) ea += EL[k] < 0 ? -EL[k] : EL[k];
  R[R_BAL] = balance; R[R_IN] = IN; R[R_INSIDE] = INSIDE; R[R_OUT] = OUT; R[R_MIS] = mismatch;
  R[R_NS] = ns; R[R_NE] = ne; R[R_SA] = sa; R[R_EA] = ea;
  R[R_OK] = balance === 0 && sa === 0 && ea === 0 && mismatch === 0 ? 1 : 0;
  R[R_KOSZ] = hasKosz ? 1 : 0; R[R_MET] = hasMetale ? 1 : 0; R[R_YARD] = hasYard ? 1 : 0;
  T[0] = IN / 1536; T[1] = lineIn / 1536; T[2] = (pipeTot - kolTot) / 1536; T[3] = kolTot / 1536;
  T[4] = divIn / 1536; T[5] = plac / 1536; T[6] = zapas / 1536; T[7] = prefill / 1536;
  T[8] = oparWay / 1536; T[9] = sepTanks.tanks / 1536; T[10] = (sepTanks.oxygenOut + sepTanks.vented) / 1536;
  T[11] = scale / 1536; T[12] = przetop / 1536;
  T[13] = (yard ? yard.pickedK : odebrane) / 1536; T[14] = (yard ? yard.pickedR : kregi) / 1536;
  T[15] = zuzelT; T[16] = kominT;
  T[17] = hasKosz ? yard.held / 1536 : 0; T[18] = hasKosz ? kKosz / 1536 : 0;
  T[19] = hasKosz ? kPole / 1536 : 0; T[20] = hasKosz ? kWyw / 1536 : 0;
  const LMA = hasMetale ? yard.view.lm : null;
  T[21] = LMA ? LMA[LM_WYD] / 1536 : 0; T[22] = LMA ? LMA[LM_N + LM_WYD] / 1536 : 0; T[23] = LMA ? LMA[2 * LM_N + LM_WYD] / 1536 : 0;
  return W;
}

const _W = new Map();
/**
 * KSIĘGA BATERII jako obiekt (dawny wynik: bilans, styki, elementy, niezgodność, ok, konta kotłów, tony) — ten sam rachunek co
 * `batteryAuditInto`; alokuje (panel, harness, testy).
 */
export function batteryAudit(src) {
  const NK = src.chambers.length;
  let W = _W.get(NK);
  if (!W) { W = createBatteryAuditWork(NK); _W.set(NK, W); }
  return auditObject(batteryAuditInto(src, W), NK);
}
/** Obiekt księgi z buforów `W` (`batteryAuditInto`) — alokuje. */
export function auditObject(W, NK = 3) {
  const R = W.r; const T = W.t;
  const kotly = [];
  for (let i = 0; i < NK; i++) {
    const o = {};
    for (const [k, j] of Object.entries(AUD_K)) if (k !== 'n') o[k] = W.kot[i * KN + j];
    kotly.push(o);
  }
  const tony = {
    wejscie: T[AUD_T.wejscie], linia: T[AUD_T.linia], galezie: T[AUD_T.galezie], kolektor: T[AUD_T.kolektor], dzielenie: T[AUD_T.dzielenie],
    magazyn: T[AUD_T.magazyn], zapasMagazynu: T[AUD_T.zapasMagazynu], zapasLinii: T[AUD_T.zapasLinii], oparWDrodze: T[AUD_T.oparWDrodze],
    zbiorniki: T[AUD_T.zbiorniki], tlen: T[AUD_T.tlen], zgorzelina: T[AUD_T.zgorzelina], przetop: T[AUD_T.przetop],
    wydaneKasety: T[AUD_T.wydaneKasety], wydaneKregi: T[AUD_T.wydaneKregi], zuzel: T[AUD_T.zuzel], komin: T[AUD_T.komin],
    ...(R[AUD_R.kosz] ? { magazyn: T[AUD_T.magazynWyroby], koszZlomu: T[AUD_T.koszZlomu], polKosza: T[AUD_T.polKosza], wywiezionyZlom: T[AUD_T.wywiezionyZlom] } : {}),
    ...(R[AUD_R.metale] ? { wydaneTowary: { steel: T[AUD_T.steel], copper_wire: T[AUD_T.copper_wire], aluminum: T[AUD_T.aluminum] } } : {})
  };
  return {
    balance: R[AUD_R.balance], styk: Array.from(W.styk.subarray(0, R[AUD_R.nStyk])), elements: Array.from(W.el.subarray(0, R[AUD_R.nEl])),
    mismatch: R[AUD_R.mismatch], ok: R[AUD_R.ok] === 1, kotly, tony
  };
}
