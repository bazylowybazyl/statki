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
import { complexSolids } from './kompleks/kolizje.js';
import { HALA_K, KOMPLEKS, MAGAZYN, OBRYS, ODBIOR, PRZETOP_K } from './kompleks/uklad.js';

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

/** Układ dzielnicy huty z kompleksem (wynik `createDistrict(...).finish(...)`). */
export function buildHutaDistrictLayout() {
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

export { freeSpots, yardPoint };
