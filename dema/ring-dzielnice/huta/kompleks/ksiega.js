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
import { LIN_LICZNIK } from '../formowanie/linia.js';
import { LICZ } from '../dzielenie/model.js';
import { RUN_CN } from '../ruda/ruda.worker.js';

const G = GRAIN_UNITS;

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
