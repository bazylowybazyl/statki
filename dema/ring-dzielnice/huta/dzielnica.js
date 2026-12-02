// HUTA — DZIELNICA RINGU ZIEMI Z KOMPLEKSEM (runda 3, etap 2 „Huta na ringu”; czysta matematyka, bez three i DOM).
//
// Zastępuje układ zakładu-makiety „widoczny proces” (`uklad.js` — zostaje dla dawnych modułów `proces.js` / `sceny.js`):
// rzędy przy drodze i dwie BRAMY ciężarówek przez rząd zewnętrzny zostają według standardu dzielnic (kontrakt
// `dema/ring-dzielnice/README.md`), a za rzędem zewnętrznym stoi KOMPLEKS HUTY z dema `dema/huta.html` — bez zmian
// wnętrza i bez obrotu: x dzielnicy = x kompleksu + DX, z dzielnicy = z kompleksu (= v na osi dzielnicy; kompleks liczono
// w układzie dawnej dzielnicy huty). DX środkuje obrys kompleksu (`OBRYS`) na osi dzielnicy.
//
// Bryły kolizji kompleksu: `kompleks/kolizje.js` (kocioł z pomostem, estakada, stanowisko z pirsem, komin, magazyny K i R).
// Ruda przychodzi OD STRONY KOSMOSU: statek rudy staje przy pirsie dziobem ku ringowi; korytarz przylotu i odlotu biegnie
// prostopadle do drogi (`oreLane`) i nie dotyka dróg ani brył dzielnicy.
//
// TRANSPORT (tylko deklaracje — ciężarówki buduje inna sesja). Styk produkcji z transportem to „wyrób na dole stołu
// wydawania pod klapami” (`kompleks/magazyn.js` view.is): spód wyrobu na K-7 `yDown` = 26 − 420 = −394 pod posadzką
// składu (spód płyty −12). Ciężarówka staje POD POSADZKĄ na pasie wzdłuż wiersza stanowisk (`TRUCK.lane`), stół schodzi
// o `TRUCK.extraDrop` dalej i kładzie wyrób na naczepie. Zatoki: K-E (kaseta), K-W (kaseta — dojazd zablokowany, niżej),
// R (dwa kręgi naraz — stanowiska R leżą obok siebie). Dojazd: brama WJAZD → ulica za rzędem (K-7 18) → WINDA CIĘŻARÓWEK
// przy wschodnim końcu składu K (zjazd o `TRUCK.drop` j.; rampa przy 8 % miałaby ≥ 5,8 km — nie mieści się między
// pasem a bramą WYJAZD) → pas pod posadzką od wschodu (tyłem, kabina od wejścia). Liczby: `truckAccess()`.
import { RING_V, createDistrict, ringScale, yardPoint, yardToArc } from '../kit/uklad.js';
import { KOMINY_HUTA_BATERIA } from '../kit/dym.js';
import { complexSolids } from './kompleks/kolizje.js';
import { HALA_K, KOMPLEKS, MAGAZYN, OBRYS, ODBIOR, PRZETOP_K } from './kompleks/uklad.js';
import {
  DZIELNICA_B, HALA_B, KOMINY_B, KOSZ_ZLOMU, MAG_K, MAG_R, NABRZEZE, OBRYS_B, OBRYS_PAS, PAS, STANOWISKA, STATEK, batterySolids
} from './kompleks/ukladBaterii.js';

const R0 = 43752;
const V = RING_V;

/** Przesunięcie kompleksu w dzielnicy: x dzielnicy = x kompleksu + DX (obrys kompleksu na osi dzielnicy). */
const DX = -(OBRYS[0] + OBRYS[2]) / 2;

export const HUTA_DZIELNICA = Object.freeze({
  sHalf: 8200,
  DX,
  /**
   * Bramy ciężarówek przez rząd zewnętrzny: oś ulicy na v 6 300 ma x = `x` (układ dzielnicy). WJAZD (ruch prawostronny po
   * stronie przestrzeni jedzie ku +s) przed zachodnim końcem składu K, WYJAZD za windą ciężarówek — dojazd do zatok jak
   * najkrótszy (bramy symetryczne ±4 250 dawnego zakładu dawały 13 km do zatoki K-E).
   */
  gates: Object.freeze([Object.freeze({ x: 1700, dir: 'in', label: 'WJAZD' }), Object.freeze({ x: 7100, dir: 'out', label: 'WYJAZD' })]),
  gateW: 340,
  /** Ulica za rzędem zewnętrznym (z kompleksu, K-7 18): między licem tylnym rzędu (≤ 6 300) a pokładem hali (7 750). */
  streetZ: 7000,
  /** Statek rudy (`ruda/geometria.js` ship): środek x, z w układzie kompleksu, długość, szerokość; zasięg podejścia. */
  ship: Object.freeze({ x: 0, z: 12530, length: 1800, width: 720, reach: 5200, heading: -Math.PI / 2 })
});

/**
 * CIĘŻARÓWKA (propozycja wymiarów dla sesji transportu — nie standard): szerokość, kabina, naczepa na kasetę i na dwa
 * kręgi, wysokość pokładu naczepy nad jezdnią, wysokość z kabiną. `lane` — jezdnia pod posadzką (K-7), `extraDrop` — o tyle
 * stół wydawania schodzi poniżej dzisiejszego dołu (`MAGAZYN.stol.drop` 420), żeby oddać wyrób na naczepę, `drop` — różnica
 * poziomów ulicy (K-7 18) i jezdni pod posadzką; `liftLen` / `liftW` — platforma windy ciężarówek.
 */
const Y_DOWN = MAGAZYN.floorY + MAGAZYN.stand - MAGAZYN.stol.drop;     // −394: spód wyrobu na stole w dole
export const TRUCK = Object.freeze({
  width: 200, cab: 160, trailerK: 740, trailerR: 720, bed: 30, height: 110,
  extraDrop: 20,
  lane: Y_DOWN - 20 - 30,                 // −444
  road: MAGAZYN.floorY,                   // 18: ulica i droga
  drop: MAGAZYN.floorY - (Y_DOWN - 20 - 30),
  rampGrade: 0.08,
  liftLen: 1100, liftW: 320
});

const rectPts = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Wolne odcinki lica rzędu (między wylotami doków) — środki miejsc na zatokę długości `len`. */
function freeSpots(pits, face, a, b, len, margin = 110) {
  const cuts = pits.filter((p) => p.orient === 'arc' && Math.abs((p.open > 0 ? p.v1 : p.v0) - face) < 1 && p.s1 > a && p.s0 < b).map((p) => [p.s0, p.s1]).sort((p, q) => p[0] - q[0]);
  const need = (len + 2 * margin) / ringScale(face);
  const out = [];
  let cur = a;
  for (const [c0, c1] of cuts.concat([[b, b]])) {
    if (c0 - cur >= need) out.push((cur + c0) / 2);
    cur = Math.max(cur, c1);
  }
  return out;
}

/**
 * DOJAZD CIĘŻARÓWEK do stanowisk wydawania (układ KOMPLEKSU, K-7). Dla każdego stanowiska: pas pod posadzką wzdłuż
 * jego wiersza (szerokość `TRUCK.width`), przeszkody na pasie (podnośniki składu w tym wierszu z prowadnicami ±(h + 18)
 * i słupkiem 16 j.), wejście od wschodu (koniec posadzki `x1`) albo zachodu (`x0`: przy składzie K ściana czołowa hali
 * i tunel kaset — szczelina węższa od ciężarówki). `ok` — da się wjechać tyłem z winde ciężarówek i stanąć naczepą pod
 * szybem; `blockedBy` — co zamyka pas; `route` — łamana od bramy WJAZD (wyjście ulicy z rzędu) do miejsca postoju.
 */
export function truckAccess() {
  const T = TRUCK;
  const half = T.width / 2;
  // winda ciężarówek: przy wschodnim końcu składu K, między ulicą a pasem pod posadzką (poza obrysem kompleksu w x)
  const K = MAGAZYN.K;
  const liftX = Math.max(OBRYS[2], K.x1) + 260;
  const lift = { x: liftX, z: HUTA_DZIELNICA.streetZ + 300, len: T.liftLen, w: T.liftW, drop: T.drop };
  const out = [];
  const lanes = [
    { id: 'K-W', B: K, h: [0], trailer: T.trailerK, goods: 'steel', label: 'WYDAWANIE K · W', product: 'kaseta 8 arkuszy' },
    // propozycja dla dojazdu K-W (nie zbudowana): stanowisko wydawania połowy W na kolumnie 2 (za podnośnikiem W od wschodu)
    { id: 'K-W*', B: { ...K, issue: [[2, 0], K.issue[1]] }, h: [0], trailer: T.trailerK, goods: 'steel', label: 'WYDAWANIE K · W (propozycja)', product: 'kaseta 8 arkuszy', proposal: true },
    { id: 'K-E', B: K, h: [1], trailer: T.trailerK, goods: 'steel', label: 'WYDAWANIE K · E', product: 'kaseta 8 arkuszy' },
    { id: 'R', B: MAGAZYN.R, h: [0, 1], trailer: T.trailerR, goods: 'steel', label: 'WYDAWANIE R', product: 'dwa kręgi' }
  ];
  for (const L of lanes) {
    const B = L.B;
    const row = B.issue[L.h[0]][1];
    const zl = B.rows[row];
    const xs = L.h.map((h) => B.cols[B.issue[h][0]]);
    const xc = (Math.min(...xs) + Math.max(...xs)) / 2;
    const floor = [B.x0, B.rails[0] - 17, B.x1, B.rails[1] + 17];
    // przeszkody na pasie: podnośniki w tym wierszu (prowadnice ±(h + 18) i słupek 16 j.)
    const blocks = [];
    for (const [c, r] of B.lifts) {
      if (Math.abs(B.rows[r] - zl) > B.hz + 18 + 8 + half) continue;
      blocks.push({ what: `podnośnik ${B.id}${c}`, x0: B.cols[c] - B.hx - 18 - 8, x1: B.cols[c] + B.hx + 18 + 8 });
    }
    // postój tyłem od wschodu: naczepa pod szybem (szyby), kabina na wschód od niej
    const xTail = xc - L.trailer / 2;
    const xHead = xc + L.trailer / 2 + T.cab;
    const eastBlocked = blocks.filter((b) => b.x1 > xTail && b.x0 < floor[2]);
    // wejście od zachodu: przy K — ściana czołowa hali (x HALA_K.x1) i tunel kaset; przy R — komin i hala (z ≤ 10 150)
    const westGap = B === K ? floor[0] - HALA_K.x1 : Infinity;
    const westBlocked = blocks.filter((b) => b.x0 < xHead && b.x1 > floor[0]);
    const fromEast = eastBlocked.length === 0;
    const fromWest = westGap > T.width + 2 * 60 && westBlocked.length === 0;
    const ok = fromEast || fromWest;
    // trasa: brama WJAZD (koniec ulicy w rzędzie) → ulica → winda → w dół → pas pod posadzką (od wschodu)
    const gate = [HUTA_DZIELNICA.gates[0].x - DX, V.outer1];
    const route = [
      gate, [gate[0], HUTA_DZIELNICA.streetZ], [lift.x, HUTA_DZIELNICA.streetZ], [lift.x, lift.z + lift.len / 2],
      [lift.x, zl], [floor[2], zl], [xHead, zl]
    ];
    let len = 0;
    for (let i = 1; i < route.length; i++) len += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
    out.push({
      id: L.id, bay: B.id, label: L.label, goods: L.goods, product: L.product, proposal: !!L.proposal,
      x: xc, z: zl, level: T.lane, bed: T.lane + T.bed, heading: Math.PI,
      lane: [floor[0], zl - half, floor[2], zl + half], trailer: L.trailer,
      shafts: L.h.map((h) => { const [c, r] = B.issue[h]; return [B.cols[c] - B.hx - 25, B.rows[r] - B.hz - 25, B.cols[c] + B.hx + 25, B.rows[r] + B.hz + 25]; }),
      ok, from: fromEast ? 'wschód' : fromWest ? 'zachód' : null,
      blockedBy: ok ? null : [...new Set([...eastBlocked, ...westBlocked].map((b) => b.what)), ...(westGap <= T.width + 120 ? [`szczelina zachodnia ${Math.round(westGap)} j.`] : [])],
      route: ok ? route : null, routeLen: ok ? Math.round(len) : null,
      headroom: MAGAZYN.floorY - 30 - (T.lane + T.bed + B.h)
    });
  }
  const rampLen = Math.ceil(T.drop / T.rampGrade);
  return { lanes: out, lift, rampLen, tunnels: [ODBIOR.PK.tunnel, PRZETOP_K.tunnel] };
}

/**
 * WARIANT DOMYŚLNY dzielnicy huty: `true` — BATERIA TRZECH PIECÓW (`buildBatteryDistrictLayout`; od etapu 4b-b, D-1),
 * `false` — kompleks z jednym kotłem (porównanie: wtyczka i strony pod `?bateria=0`). Przełączenie całej dzielnicy
 * (bryły, bramy, zatoki, korytarze statków rudy, kominy w dymie ringu — `layout.kominy`) to zmiana tej jednej stałej
 * albo opcja `{ bateria }` przy budowie układu.
 */
export const HUTA_BATERIA_DOMYSLNIE = true;

/**
 * Układ dzielnicy huty (wynik `createDistrict(...).finish(...)`): `bateria` — wariant z baterią trzech pieców
 * (domyślnie `HUTA_BATERIA_DOMYSLNIE`); bez baterii — kompleks z jednym kotłem, wynik bit w bit jak przed wariantem.
 */
export function buildHutaDistrictLayout({ bateria = HUTA_BATERIA_DOMYSLNIE } = {}) {
  return bateria ? buildBatteryDistrictLayout() : buildSingleDistrictLayout();
}

/** Układ dzielnicy huty z kompleksem z jednym kotłem. */
function buildSingleDistrictLayout() {
  const HD = HUTA_DZIELNICA;
  const S = HD.sHalf;
  const D = createDistrict({ id: 'huta', sHalf: S });

  // --- bramy ciężarówek: ulica promieniowa przez rząd zewnętrzny (ruch prawostronny: wjazd od −s, wyjazd ku +s)
  const gateHalf = HD.gateW / 2 / ringScale(V.outer0);
  const gates = HD.gates.map((g) => ({ ...g, s: R0 * Math.asin(g.x / (R0 + V.outer1)), half: gateHalf, side: g.dir === 'in' ? -1 : 1 }));
  for (const g of gates) D.opening(g.s - gateHalf, g.s + gateHalf, g.dir === 'in' ? 'brama wjazdowa' : 'brama wyjazdowa');
  const [gIn, gOut] = gates;

  // --- rząd przy ringu i rząd zewnętrzny (doki od strony drogi), przecięty bramami — jak w dzielnicach standardu
  D.arcBar({ zone: 'HI', bar: 'inner', a: -S, b: S, v0: V.inner0, v1: V.inner1, open: 1,
    row: ['m', 's', 's', 'l', 'm', 's', 'm', 'l', 's', 's', 'm', 'l', 'm', 's'] });
  D.arcBar({ zone: 'HL', bar: 'outer', a: -S, b: gIn.s - gateHalf, v0: V.outer0, v1: V.outer1, open: -1, row: ['l', 'm', 'l', 'drydock', 'l', 'm', 'l'], tags: { role: 'wyroby' } });
  D.arcBar({ zone: 'HS', bar: 'outer', a: gIn.s + gateHalf, b: gOut.s - gateHalf, v0: V.outer0, v1: V.outer1, open: -1, row: ['l', 'm', 'l', 'm'], tags: { role: 'wyroby' } });
  D.arcBar({ zone: 'HR', bar: 'outer', a: gOut.s + gateHalf, b: S, v0: V.outer0, v1: V.outer1, open: -1, row: ['m', 'm'], tags: { role: 'wyroby' } });

  // --- KOMPLEKS: bryły kolizji w płaszczyźnie lotu (kolizje.js), w układzie dzielnicy
  for (const q of complexSolids(DX, 0)) D.addSolid(q.id, q.tag, 'HK', q.points);

  // --- stanowisko statku rudy (od strony kosmosu): dziób ku ringowi, przy pirsie; obraz statku rysuje kompleks
  const SH = HD.ship;
  const berth = { navy: false, yard: false, role: 'ruda', id: 'HK-R1', cls: 'capital', kind: 'ore', zone: 'HK', x: SH.x + DX, z: SH.z, s: 0, v: 0, heading: SH.heading, length: SH.length, width: SH.width };
  { const a = yardToArc(berth.x, berth.z, {}); berth.s = a.s; berth.v = a.v; }
  D.berths.push(berth);
  // korytarz przylotu i odlotu statku rudy: od rufy przy pirsie w przestrzeń (prostopadle do drogi), do zasięgu podejścia
  const oreLane = {
    x: berth.x, half: SH.width / 2, z0: SH.z - SH.length / 2, z1: SH.z + SH.reach + SH.length / 2,
    points: rectPts(berth.x - SH.width / 2, SH.z - SH.length / 2, berth.x + SH.width / 2, SH.z + SH.reach + SH.length / 2)
  };

  // --- TRANSPORT: zatoki ciężarówek przy stanowiskach wydawania (pod posadzką składów), przystanek kolei
  const acc = truckAccess();
  for (const L of acc.lanes) {
    if (!L.ok || L.proposal) continue;          // zatoka tylko tam, dokąd ciężarówka dojedzie (K-W — propozycja w raporcie)
    const x = L.x + DX;
    const a = yardToArc(x, L.z, {});
    D.truckBay({ s: a.s, side: 1, len: L.trailer + TRUCK.cab, goods: L.goods, dir: 'out', label: L.label, inner: true, v: a.v, x, z: L.z, heading: L.heading, level: L.level, access: { ok: L.ok, from: L.from, blockedBy: L.blockedBy, routeLen: L.routeLen } });
  }
  D.railStop({ s: R0 * Math.asin((MAGAZYN.K.cols[2] + DX) / (R0 + V.road)), side: 1, len: 1100, goods: 'steel', dir: 'out', label: 'STAL · WYROBY HUTY' });

  const box = [OBRYS[0] + DX, OBRYS[1], OBRYS[2] + DX, OBRYS[3]];
  return D.finish({
    huta: {
      DX, gates, gateHalf, complexBox: box, titleS: [-4600, -1200], shippingS: -6800, oreLane, street: { z: HD.streetZ, y: TRUCK.road }, truck: acc,
      complexOrigin: [DX, 0], planeY: KOMPLEKS.planeY
    },
    placeLabels: { district: 'HUTA', zaklad: 'HUTA · KOMPLEKS', ulica: 'HUTA · ULICA CIĘŻARÓWEK', ruda: 'HUTA · STATEK RUDY' },
    /** Opis miejsca: kompleks (obrys), ulica za rzędem, podejście statku rudy. */
    locate(x, z, arc, out) {
      if (x >= box[0] - 200 && x <= box[2] + 200 && z >= box[1] - 100 && z <= box[3] + 100) {
        out.place = Math.abs(x - oreLane.x) < oreLane.half + 200 && z > SH.z - SH.length / 2 - 200 ? 'ruda' : 'zaklad';
        out.inside = 0.4;
        return true;
      }
      if (arc.v > V.outer1 && z < box[1] && x > box[0] - 400 && x < box[2] + 400) { out.place = 'ulica'; out.inside = 0.3; return true; }
      return false;
    }
  });
}

// ===========================================================================
// BATERIA TRZECH PIECÓW — WARIANT DZIELNICY (etap 4b-a; czysta matematyka). Zakład: `kompleks/ukladBaterii.js` (układ
// zaakceptowany przez użytkownika 2026-11-23 — tu żadna liczba układu się nie zmienia), stoi za rzędem zewnętrznym bez
// obrotu: x dzielnicy = x kompleksu + `DZIELNICA_B.dx` (−5 260), z = z kompleksu. Bryły kolizji: `batterySolids`.
//
// TRANSPORT (deklaracje — ciężarówek, ulic i wind nie budujemy). Styk jak w jednym kotle: „wyrób na dole stołu wydawania
// pod klapami” — ciężarówka staje POD posadzką składu (jezdnia K-7 `TRUCK.lane`), naczepą pod szybem stanowiska. Między
// rzędem a zakładem NIE MA miejsca na ulicę (pomost K-N 50 j., skład K 42–390 j. od lica rzędu), więc ulice idą WOLNYM
// PASEM NA WSCHÓD OD ZAKŁADU (projekt baterii): brama WJAZD → ulica wjazdowa (poziom gry, K-7 18) wzdłuż v → skręt na
// wschód na wysokości pasa → WINDA (platforma wzdłuż x, na wschód od ulicy wjazdowej) → w dół → TYŁEM na zachód pod
// posadzkę do stanowiska (kabina na wschód) → po załadunku przodem na windę, w górę, na wschód do ulicy wyjazdowej →
// brama WYJAZD. Trzy windy: K (pas pod posadzką składu K, wiersz 0 — od strony rzędu), R (wiersz 2 składu R — krawędź
// od przestrzeni, wejście od wschodu), Z (KOSZ ZŁOMU przy wylocie tunelu przetopu — winda do pokładu, ciężarówka
// z hakiem bierze kosz).
// STATKI RUDY: trzy stanowiska przy pirsach (dziobem do ringu), PAS DOKOWY v 12 990 ± 360 (prosta w układzie dzielnicy)
// od węzła autostrady na zachodniej granicy dzielnicy (D-5, D-8: jeden węzeł, wjazd i odjazd na zachód) do S-C, okręgi
// obrotu nad osiami pirsów, dojście dziobem od pasa do nabrzeża.
// KOMINY: trzy (po jednym na kocioł) — katalog `KOMINY_HUTA_BATERIA` w `kit/dym.js`, podany w układzie (`layout.kominy`),
// więc wybór wariantu dzielnicy wybiera też kominy w dymie ringu.
const DXB = DZIELNICA_B.dx;
const R0B = 43752;
const HIGHWAY_V = 14000;
const arcOf = (x, z) => { const o = {}; yardToArc(x, z, o); return { s: o.s, v: o.v }; };

/**
 * Kosz złomu mieszanego przy wylocie tunelu przetopu (pokład; odpad leci z tunelu wprost do kosza): układ dzielnicy.
 * (etap 7a — uzgodnienie z układem `KOSZ_ZLOMU`) kosz łapie arkusz 640 j. w osi za wylotem (720 j. zamiast 380), a na wymianę
 * jedzie na ODBIÓR przy windzie Z (+400 j. w z, −340 j. w x; lico windy jak w 4b-a); winda Z stoi na osi odbioru.
 * `cap` — pojemność [t] (z rachunku złomu baterii), `odbior` — obrys kosza na stanowisku odbioru.
 */
const KZB = KOSZ_ZLOMU;
const KOSZ = Object.freeze({
  x0: KZB.x0 + DXB, x1: KZB.x1 + DXB, z0: KZB.z0, z1: KZB.z1,
  y0: KZB.y0, h: KZB.h, cap: KZB.pojemnosc,
  odbior: Object.freeze({ x0: KZB.odbior.x0 + DXB, x1: KZB.odbior.x1 + DXB, z0: KZB.odbior.z0, z1: KZB.odbior.z1 })
});
const KOSZ_Z = (KOSZ.odbior.z0 + KOSZ.odbior.z1) / 2;

/**
 * Stałe dzielnicy z baterią (układ dzielnicy; x bram — oś ulicy na licu tylnym rzędu v 6 300, jak w jednym kotle).
 * `streets` — osie ulic na poziomie gry (K-7 `TRUCK.road`) w wolnym pasie na wschód od zakładu, `half` — półszerokość
 * jezdni; `lifts` — windy ciężarówek (platforma wzdłuż x: x0…x1, środek z, szerokość w; `level` — K-7 dołu); `kosz` —
 * kosz złomu mieszanego (na pokładzie przy wylocie tunelu przetopu, `cap` [t]; winda Z przy stanowisku odbioru kosza).
 */
export const HUTA_DZIELNICA_BATERIA = Object.freeze({
  sHalf: DZIELNICA_B.sHalf,
  DX: DXB,
  gates: Object.freeze([Object.freeze({ x: 6260, dir: 'in', label: 'WJAZD' }), Object.freeze({ x: 8400, dir: 'out', label: 'WYJAZD' })]),
  gateW: 340,
  streets: Object.freeze({ in: 6260, out: 8400, half: TRUCK.width / 2 + 60 }),
  lifts: Object.freeze({
    // K: na osi pasa wiersza 0 składu K (z 6 560) przesunięta o 40 j. ku rzędowi — kaseta na węźle toru (z ≥ 6 735)
    K: Object.freeze({ id: 'WINDA K', x0: 6560, x1: 7660, z: 6520, w: TRUCK.liftW, level: TRUCK.lane }),
    R: Object.freeze({ id: 'WINDA R', x0: 6560, x1: 7660, z: MAG_R.rows[2], w: TRUCK.liftW, level: TRUCK.lane }),
    Z: Object.freeze({ id: 'WINDA Z', x0: KOSZ.odbior.x1 + 20, x1: KOSZ.odbior.x1 + 20 + TRUCK.liftLen, z: KOSZ_Z, w: TRUCK.liftW, level: HALA_B.deckY })
  }),
  kosz: KOSZ,
  /** Statek rudy (obrys i kurs przy pirsie — dziobem do ringu). */
  ship: Object.freeze({ length: STATEK.length, width: STATEK.width, heading: STATEK.heading })
});

/**
 * DOJAZD CIĘŻARÓWEK — WARIANT BATERII (układ DZIELNICY). Dla każdego stanowiska wydawania (K-W, K-E — skład K, wiersz 0;
 * R-W, R-E — skład R, wiersz 2; (etap 7a, D-10) K-W — połowa W składu K na kolumnie 2, wiersz 0) i kosza złomu Z: pas pod
 * posadzką, przeszkody na nim (podnośniki składu w wierszu — prowadnice ±(h + 18) + 8 j.), szyby innych stanowisk, pod
 * którymi ciężarówka przejeżdża (stół musi stać w górze — szeregowanie), `ok`, trasa od bramy WJAZD (punkty przodu kabiny:
 * brama — ulica — winda — w dół — tyłem do postoju; `liftAt` — indeks punktu na windzie) i wyjazd do bramy WYJAZD,
 * długości (`routeLen` — w planie przodem, `reverse` — tyłem, `exitLen`), zjazd windą, zapas nad kabiną.
 */
export function truckAccessB() {
  const T = TRUCK;
  const HB = HUTA_DZIELNICA_BATERIA;
  const half = T.width / 2;
  const V = RING_V;
  const gateAt = (x, v) => yardPoint(R0B * Math.asin(x / (R0B + V.outer1)), v, [0, 0]);
  const gIn = [gateAt(HB.streets.in, V.outer0), gateAt(HB.streets.in, V.outer1)];
  const gOut = [gateAt(HB.streets.out, V.outer1), gateAt(HB.streets.out, V.outer0)];
  const kasetaZ0 = MAG_K.rows[MAG_K.track] - MAG_K.hz;            // kaseta na węźle toru pod posadzką składu K
  const out = [];
  const plen = (r) => { let L = 0; for (let i = 1; i < r.length; i++) L += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); return L; };
  const shaftOf = (B, c, r) => [B.cols[c] + DXB - B.hx - 25, B.rows[r] - B.hz - 25, B.cols[c] + DXB + B.hx + 25, B.rows[r] + B.hz + 25];
  const stations = [
    { id: 'K-W', B: MAG_K, issue: MAG_K.issue[0], half: 'W', lift: HB.lifts.K, trailer: T.trailerK, product: 'kaseta 8 arkuszy', label: 'WYDAWANIE K · W' },
    { id: 'K-E', B: MAG_K, issue: MAG_K.issue[1], half: 'E', lift: HB.lifts.K, trailer: T.trailerK, product: 'kaseta 8 arkuszy', label: 'WYDAWANIE K · E' },
    { id: 'R-W', B: MAG_R, issue: MAG_R.issue[0], half: 'W', lift: HB.lifts.R, trailer: T.trailerR, product: 'krąg', label: 'WYDAWANIE R · W' },
    { id: 'R-E', B: MAG_R, issue: MAG_R.issue[1], half: 'E', lift: HB.lifts.R, trailer: T.trailerR, product: 'krąg', label: 'WYDAWANIE R · E' }
  ];
  for (const S of stations) {
    const B = S.B;
    const [c, r] = S.issue;
    const zl = B.rows[r];
    const xc = B.cols[c] + DXB;
    const L = S.lift;
    const floor = [B.x0 + DXB, B.rails[0] - 17, B.x1 + DXB, B.rails[1] + 17];
    // postój tyłem od wschodu: naczepa pod szybem, kabina na wschód
    const xTail = xc - S.trailer / 2;
    const xHead = xc + S.trailer / 2 + T.cab;
    const blocks = [];
    for (const [lc, lr] of B.lifts) {
      if (Math.abs(B.rows[lr] - zl) > B.hz + 18 + 8 + half) continue;
      blocks.push({ what: `podnośnik ${B.id}${lc}`, x0: B.cols[lc] + DXB - B.hx - 18 - 8, x1: B.cols[lc] + DXB + B.hx + 18 + 8 });
    }
    const blockedBy = blocks.filter((b) => b.x1 > xTail && b.x0 < L.x0).map((b) => b.what);
    // pas K pod kasetą na węźle toru? pas i winda muszą zostać przed nią (≥ 20 j.)
    if (B === MAG_K && zl + half > kasetaZ0 - 20) blockedBy.push(`kaseta na węźle toru (z ${kasetaZ0})`);
    if (Math.abs(L.z - zl) + half > L.w / 2) blockedBy.push(`${L.id}: pas poza platformą`);
    // szyby innych stanowisk na pasie między postojem a windą (stół w górze przy przejeździe)
    const under = stations.filter((o) => o !== S && !o.proposal && o.B === B && B.rows[o.issue[1]] === zl)
      .map((o) => ({ id: o.id, sh: shaftOf(B, o.issue[0], o.issue[1]) })).filter((o) => o.sh[2] > xTail && o.sh[0] < L.x0).map((o) => o.id);
    const ok = blockedBy.length === 0;
    const front = L.x1 - 100;                                       // przód kabiny na windzie
    const route = [gIn[0], gIn[1], [HB.streets.in, zl], [front, zl], [xHead, zl]];
    const exit = [[front, zl], [HB.streets.out, zl], gOut[0], gOut[1]];
    out.push({
      id: S.id, bay: B.id, half: S.half, label: S.label, product: S.product, proposal: !!S.proposal,
      x: xc, z: zl, level: L.level, bed: L.level + T.bed, heading: Math.PI, trailer: S.trailer,
      lane: [Math.min(floor[0], xTail), zl - half, L.x0, zl + half],
      shafts: [shaftOf(B, c, r)],
      ok, from: ok ? 'wschód' : null, blockedBy: ok ? null : blockedBy, passesUnder: under,
      lift: L.id, drop: T.road - L.level,
      route: ok ? route : null, liftAt: 3, routeLen: ok ? Math.round(plen(route.slice(0, 4))) : null,
      reverse: ok ? Math.round(front - xHead) : null, exit: ok ? exit : null, exitLen: ok ? Math.round(plen(exit)) : null,
      headroom: MAGAZYN.floorY - 30 - (L.level + T.bed + B.h)
    });
  }
  // KOSZ ZŁOMU: ciężarówka z hakiem przodem na windę Z, w dół do pokładu, tyłem do lica windy przy koszu na stanowisku
  // odbioru (etap 7a: kosz przyjeżdża tam z łapania), hak wciąga kosz
  {
    const L = HB.lifts.Z;
    const zl = L.z;
    const front = L.x1 - 100;
    const xHead = L.x0 + 10 + T.trailerK + T.cab;
    const route = [gIn[0], gIn[1], [HB.streets.in, zl], [front, zl], [xHead, zl]];
    const exit = [[front, zl], [HB.streets.out, zl], gOut[0], gOut[1]];
    out.push({
      id: 'Z', bay: 'Z', half: null, label: 'KOSZ ZŁOMU', product: `kosz złomu mieszanego (do ${KOSZ.cap} t)`, proposal: false,
      // (etap 7a) postój = środek naczepy na windzie Z (tam kosz ląduje na naczepie), nie środek kosza na odbiorze
      x: L.x0 + 10 + T.trailerK / 2, z: zl, level: L.level, bed: L.level + T.bed, heading: Math.PI, trailer: T.trailerK,
      lane: [KOSZ.odbior.x0, zl - half, L.x1, zl + half], shafts: [], kosz: KOSZ,
      ok: true, from: 'wschód', blockedBy: null, passesUnder: [], lift: L.id, drop: T.road - L.level,
      route, liftAt: 3, routeLen: Math.round(plen(route.slice(0, 4))), reverse: Math.round(front - xHead), exit, exitLen: Math.round(plen(exit)),
      headroom: null
    });
  }
  return { lanes: out, lifts: HB.lifts, kosz: KOSZ, streets: HB.streets, gates: { in: gIn, out: gOut }, rampLen: Math.ceil(T.drop / T.rampGrade) };
}

/**
 * STATKI RUDY — korytarze dzielnicy w wariancie baterii (układ dzielnicy). `lane` — PAS DOKOWY (prosta v 12 990 ± 360
 * w układzie zakładu) od WĘZŁA autostrady do osi S-C; `node` — punkt styku z autostradą (poza dzielnicą — D-5, D-8):
 * oś pasa na zachodniej granicy dzielnicy (s = −sHalf); `xStart` — początek pasa z układu (`PAS.x0`); `turns` — okręgi
 * obrotu w miejscu nad osiami pirsów (środek, promień, s / v, największe v okręgu i wystawanie za łuk autostrady v 14 000);
 * `approaches` — dojście dziobem od pasa do stanowiska (prostokąt szerokości statku od rufy przy pirsie do osi pasa);
 * `berths` — statek przy pirsie. Wysokości w kontrakcie dzielnic liczą się w v (łuk), a układ zakładu jest prosty — im
 * dalej od osi dzielnicy, tym bardziej prosta z = const odchodzi od łuku (o ok. x² / 2(R0 + z)).
 */
export function oreDockB() {
  const zc = PAS.v;
  const hw = PAS.half;
  const th = DZIELNICA_B.sHalf / R0B;
  const nodeX = -(R0B + zc) * Math.tan(th);
  const x1 = STANOWISKA[2].dx + DXB;
  const vMaxOf = (pts) => { let m = -Infinity; for (const [x, z] of pts) m = Math.max(m, arcOf(x, z).v); return m; };
  const edge = (xa, xb, n = 64) => { const p = []; for (let i = 0; i <= n; i++) { const x = xa + ((xb - xa) * i) / n; p.push([x, zc - hw], [x, zc + hw]); } return p; };
  const xStart = PAS.x0 + DXB;
  const lane = {
    z: zc, half: hw, x0: nodeX, x1, xStart,
    points: rectPts(nodeX, zc - hw, x1, zc + hw),
    vMax: vMaxOf(edge(xStart, x1)), vMaxApproach: vMaxOf(edge(nodeX, xStart))
  };
  const node = { x: nodeX, z: zc, ...arcOf(nodeX, zc), label: 'WĘZEŁ AUTOSTRADY (poza dzielnicą)' };
  const turns = STANOWISKA.map((st) => {
    const x = st.obrot.x + DXB;
    const r = st.obrot.r;
    const circ = [];
    for (let k = 0; k < 180; k++) circ.push([x + Math.cos((k * Math.PI) / 90) * r, zc + Math.sin((k * Math.PI) / 90) * r]);
    const arcs = circ.map(([a, b]) => arcOf(a, b));
    const vMax = Math.max(...arcs.map((q) => q.v));
    return {
      id: st.id, x, z: zc, r, ...arcOf(x, zc), vMax, sMin: Math.min(...arcs.map((q) => q.s)), sMax: Math.max(...arcs.map((q) => q.s)),
      overHighway: Math.max(0, vMax - HIGHWAY_V), pierEndGap: zc - r - NABRZEZE - 2000
    };
  });
  const approaches = STANOWISKA.map((st) => {
    const x = st.dx + DXB;
    const z0 = st.berth[1];
    return { id: st.id, x, z0, z1: zc, half: STATEK.width / 2, points: rectPts(x - STATEK.width / 2, z0, x + STATEK.width / 2, zc), length: zc - st.geo.berthZ };
  });
  const berths = STANOWISKA.map((st, i) => ({
    id: `HK-R${i + 1}`, stanowisko: st.id, kociol: st.kociol, metal: st.metal,
    x: st.dx + DXB, z: st.geo.berthZ, heading: STATEK.heading, length: STATEK.length, width: STATEK.width
  }));
  return { lane, node, turns, approaches, berths, highwayV: HIGHWAY_V };
}

/** Układ dzielnicy huty z BATERIĄ TRZECH PIECÓW (wynik `createDistrict(...).finish(...)`). */
function buildBatteryDistrictLayout() {
  const HB = HUTA_DZIELNICA_BATERIA;
  const S = HB.sHalf;
  const D = createDistrict({ id: 'huta', sHalf: S });

  // --- bramy przez rząd zewnętrzny (ruch prawostronny po stronie przestrzeni ku +s: WJAZD na zachód od WYJAZD)
  const gateHalf = HB.gateW / 2 / ringScale(V.outer0);
  const gates = HB.gates.map((g) => ({ ...g, s: R0 * Math.asin(g.x / (R0 + V.outer1)), half: gateHalf, side: g.dir === 'in' ? -1 : 1 }));
  for (const g of gates) D.opening(g.s - gateHalf, g.s + gateHalf, g.dir === 'in' ? 'brama wjazdowa' : 'brama wyjazdowa');
  const [gIn, gOut] = gates;

  // --- rząd przy ringu i rząd zewnętrzny (doki od strony drogi), przecięty bramami
  D.arcBar({ zone: 'HI', bar: 'inner', a: -S, b: S, v0: V.inner0, v1: V.inner1, open: 1,
    row: ['m', 's', 's', 'l', 'm', 's', 'm', 'l', 's', 's', 'm', 'l', 'm', 's'] });
  D.arcBar({ zone: 'HL', bar: 'outer', a: -S, b: gIn.s - gateHalf, v0: V.outer0, v1: V.outer1, open: -1, row: ['l', 'm', 'l', 'drydock', 'l', 'm', 'l', 'm', 'l', 'm'], tags: { role: 'wyroby' } });
  D.arcBar({ zone: 'HS', bar: 'outer', a: gIn.s + gateHalf, b: gOut.s - gateHalf, v0: V.outer0, v1: V.outer1, open: -1, row: ['m', 'm'], tags: { role: 'wyroby' } });
  D.arcBar({ zone: 'HR', bar: 'outer', a: gOut.s + gateHalf, b: S, v0: V.outer0, v1: V.outer1, open: -1, row: [], tags: { role: 'wyroby' } });

  // --- BATERIA: bryły kolizji w płaszczyźnie lotu (`batterySolids`), w układzie dzielnicy
  for (const q of batterySolids(DXB, 0)) D.addSolid(q.id, q.tag, 'HK', q.points);

  // --- statki rudy: trzy stanowiska przy pirsach (dziobem ku ringowi); obraz statków rysuje bateria
  const dock = oreDockB();
  for (const b of dock.berths) {
    const a = yardToArc(b.x, b.z, {});
    D.berths.push({ navy: false, yard: false, role: 'ruda', cls: 'capital', kind: 'ore', zone: 'HK', ...b, s: a.s, v: a.v });
  }

  // --- TRANSPORT: zatoka = pas pod posadzką (jeden na skład) i kosz złomu; przystanek kolei przy składzie K
  const acc = truckAccessB();
  const lane = (id) => acc.lanes.find((q) => q.id === id);
  const bays = [
    // skład K: jeden pas, dwa postoje (etap 7a, D-10: K-W na kolumnie 2 — głębiej, przejazd pod szybem K-E); kasety stali
    // i glinu. Miejsce zatoki K — postój K-E (`at`), nie najgłębszy: wspólny test dzielnic porównuje zatoki tylko po s, a K-W
    // (s ok. 3 770) leży nad zatoką R (R-W, s 3 684) o 5 000 j. dalej w v — fałszywe „nachodzenie” (raport 4b-a, pkt 4.3)
    { lanes: ['K-W', 'K-E'], at: 'K-E', goods: 'steel', towary: ['steel', 'aluminum'], label: 'WYDAWANIE K · KASETY' },
    // skład R: jeden pas, dwa postoje (R-W głębiej — przejazd pod szybem R-E); kręgi miedzi (wsad ciągarni) i stali
    { lanes: ['R-W', 'R-E'], goods: 'copper_wire', towary: ['copper_wire', 'steel'], label: 'WYDAWANIE R · KRĘGI' },
    { lanes: ['Z'], goods: 'scrap', towary: ['scrap'], label: 'KOSZ ZŁOMU' }
  ];
  for (const B of bays) {
    const stops = B.lanes.map(lane).filter((L) => L.ok);
    if (!stops.length) continue;
    // miejsce zatoki: najgłębszy postój pasa (pas jest ślepy — jedna ciężarówka wchodzi naraz albo kolejno od najgłębszego)
    const deep = B.at ? stops.find((q) => q.id === B.at) : stops.reduce((a, b) => (b.x < a.x ? b : a));
    const a = yardToArc(deep.x, deep.z, {});
    const lenPhys = deep.trailer + TRUCK.cab;
    D.truckBay({
      s: a.s, side: 1, len: lenPhys / ringScale(a.v), goods: B.goods, dir: 'out', label: B.label, inner: true, v: a.v, x: deep.x, z: deep.z,
      heading: deep.heading, level: deep.level, towary: B.towary, lenPhys,
      stops: stops.map((L) => ({ id: L.id, x: L.x, z: L.z, ...arcOf(L.x, L.z), level: L.level })),
      access: { ok: true, from: deep.from, lift: deep.lift, drop: deep.drop, routeLen: deep.routeLen, reverse: deep.reverse, exitLen: deep.exitLen, passesUnder: deep.passesUnder }
    });
  }
  D.railStop({ s: R0 * Math.asin((MAG_K.cols[2] + DXB) / (R0 + V.road)), side: 1, len: 1100, goods: 'steel', dir: 'out', label: 'STAL · WYROBY HUTY' });

  const box = [OBRYS_B[0] + DXB, OBRYS_B[1], OBRYS_B[2] + DXB, OBRYS_B[3]];
  const boxPas = [OBRYS_PAS[0] + DXB, OBRYS_PAS[1], OBRYS_PAS[2] + DXB, OBRYS_PAS[3]];
  const inRect = (r, x, z, m = 0) => x >= r[0] - m && x <= r[2] + m && z >= r[1] - m && z <= r[3] + m;
  const streetRects = [HB.streets.in, HB.streets.out].map((x) => [x - HB.streets.half, V.outer1 - 800, x + HB.streets.half, MAG_R.rows[2] + 200]);
  const ln = dock.lane;
  return D.finish({
    huta: {
      bateria: true,
      DX: DXB, gates, gateHalf, complexBox: box, complexBoxPas: boxPas, titleS: [-4600, -1200], shippingS: -6800,
      oreDock: dock, street: { in: HB.streets.in, out: HB.streets.out, half: HB.streets.half, y: TRUCK.road }, truck: acc, kosz: KOSZ,
      complexOrigin: [DXB, 0], planeY: KOMPLEKS.planeY,
      kominy: KOMINY_B.map((U, i) => ({ id: KOMINY_HUTA_BATERIA[i].id, solid: `HUTA komin ${U.id}`, x: U.stack.x + DXB, z: U.stack.z }))
    },
    /** Kominy huty w dymie ringu (`kit/dym.js` `composeChimneys`: `layout.kominy` przed katalogiem `KOMINY[id]`). */
    kominy: KOMINY_HUTA_BATERIA,
    placeLabels: { district: 'HUTA', zaklad: 'HUTA · BATERIA PIECÓW', ulica: 'HUTA · ULICA CIĘŻARÓWEK', ruda: 'HUTA · STATKI RUDY' },
    /** Opis miejsca: statki rudy (pas dokowy, okręgi obrotu, dojścia, stanowiska), ulice na wschód od zakładu, zakład. */
    locate(x, z, arc, out) {
      const onLane = x >= ln.x0 - 200 && x <= ln.x1 + 1000 && Math.abs(z - ln.z) <= ln.half + 200;
      if (onLane || dock.approaches.some((p) => Math.abs(x - p.x) <= p.half + 150 && z >= p.z0 - 100 && z <= p.z1)) {
        out.place = 'ruda';
        out.inside = 0.4;
        return true;
      }
      if (arc.v > V.outer1 && streetRects.some((r) => inRect(r, x, z))) { out.place = 'ulica'; out.inside = 0.3; return true; }
      if (inRect(box, x, z, 200)) { out.place = 'zaklad'; out.inside = 0.4; return true; }
      return false;
    }
  });
}

export { freeSpots, yardPoint };
