// DZIELNICE RINGU — KOLEJ RINGU: RUCH (czysta symulacja, bez three i DOM; test: tests/ringKolej.test.mjs).
//
// Pociągi jadą po sieci z `kolejSiec.js` (krawędzie jednokierunkowe). Każdy skład ma czoło na krawędzi (odległość d),
// prędkość i historię krawędzi pod sobą; wagony leżą za czołem w stałych odstępach. Co krok:
//   • PRZEGLĄD Z WYPRZEDZENIEM: tor przed czołem (wybór gałęzi na rozjazdach), ogony innych składów, zaplanowany
//     przystanek, strefy wolnej jazdy (łuki, obrót w pylonie) i WĘZŁY ZBIEGU: przed zbiegiem dwóch torów skład
//     rezerwuje węzeł (blokada — jeden skład naraz); bez rezerwacji staje przed miejscem, w którym tory się zbliżają
//     (`merge.foul`). Prędkość docelowa z krzywej hamowania do najbliższej przeszkody.
//   • RUCH: przyspieszanie / hamowanie do prędkości docelowej, przejazd przez węzły, zwolnienie blokad, gdy ogon minie
//     węzeł.
//   • POSTÓJ: na bocznicy przy peronie, na przystanku habitatu, w hali zdawczej pętli — wymiana ludzi albo ładunku,
//     czas z liczby osób / wagonów.
// LUDZIE (workforce, decyzja użytkownika: „niech zbiera ludzi na ringu i zawozi do dworca”): przystanki habitatu na
// podłodze ringu mają czekających (ludzie wyjeżdżający na kontrakty), skład zabiera ich na dworzec (K2, K1 — postój
// promów zabiera ich odlotami), a z dworca wiezie wracających z kontraktów (przyloty promów) do domów w habitacie.
// ŁADUNEK: przystanki towarowe z deklaracji dzielnic (`goods`, `dir`) — wyrób czeka na peronie, wagon dostaje zlecenie
// do odbiorcy (peron „in” tego towaru) albo na eksport; hale zdawcze na pętlach to styk z resztą ringu (eksport,
// import wsadu, którego ring nie wytwarza). Bilans ludzi i ładunku: `audit()` — weszło − (jest + wyszło) = 0.
import { RESOURCES } from '../../../src/data/resources.js';
import { edgeSample, frameFrom } from './kolejSiec.js';

/** Składy i dynamika (j., j./s, j./s²). */
export const POCIAG = Object.freeze({
  coach: Object.freeze({ len: 150, wid: 104, h: 56, gap: 14, seats: 120 }),
  loco: Object.freeze({ len: 170, wid: 100, h: 62, gap: 12 }),
  wagon: Object.freeze({ len: 140, wid: 100, h: 44, gap: 12 }),
  wheel: 8,
  passenger: Object.freeze({ cars: 5, vmax: 420, accel: 55, decel: 70 }),
  freight: Object.freeze({ wagons: 5, vmax: 480, accel: 38, decel: 55 }),
  safe: 90,              // odstęp od ogona poprzednika
  look: 3600,            // przegląd z wyprzedzeniem
  lockReq: 2600,         // rezerwacja węzła zbiegu
  lockClear: 60,
  board: 45,             // osób na sekundę (wszystkie drzwi składu)
  dwellBase: 9,
  wagonMove: 3.2,        // s na jeden wagon (paleta z windy na wagon)
  shedDwell: 14
});
const P = POCIAG;

/** Rodzaj wagonu dla towaru: cysterna (gaz, ciecz), samowyładowczy (ruda), platforma (metal, płyty), kontenerowy. */
export function wagonTypeFor(goods) {
  const r = RESOURCES[goods];
  if (!r) return 'box';
  if (r.form === 'gas' || r.form === 'liquid') return 'tank';
  if (r.tier === 0) return 'hopper';
  if (goods === 'hull_plate' || r.unit === 't') return 'flat';
  return 'box';
}

const WAGON_SETS = [
  ['flat', 'flat', 'box', 'hopper', 'box'],
  ['box', 'flat', 'tank', 'box', 'hopper'],
  ['hopper', 'box', 'flat', 'tank', 'flat'],
  ['flat', 'tank', 'box', 'flat', 'box'],
  ['box', 'hopper', 'flat', 'box', 'tank'],
  ['tank', 'flat', 'hopper', 'box', 'flat']
];

/** Generator deterministyczny (ten sam ruch przy każdym otwarciu i w teście). */
function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * Ruch kolei na sieci `net` (buildRailNetwork).
 * @param {object} net
 * @param {object} [o]
 * @param {number} [o.freight=6] liczba pociągów towarowych
 * @param {number} [o.passenger=4] liczba składów kolei habitatu (0 — bez sieci habitatu nie ma ich wcale)
 * @param {number} [o.seed]
 * @param {object} [o.rates] strojenie: { spawn: os./s na przystanek habitatu, produce: s na wagon, consume: s na wagon }
 */
export function createRailTraffic(net, { freight = 6, passenger = 4, seed = 20261122, rates = {} } = {}) {
  const rnd = lcg(seed);
  const E = net.edges;
  const N = net.nodes;
  const R = { spawn: 3.2, spawnCap: 900, produce: 70, consume: 85, stockCap: 8, ferryOut: 220, ferryIn: 180, ...rates };
  const sim = { time: 0, steps: 0 };

  // ---------------------------------------------------------------- przystanki
  const stopsById = new Map();
  // stan przystanków trzyma ruch (mapy po obiekcie przystanku sieci) — sieć zostaje wspólna i niezmieniona
  const fOf = new Map();
  const hOf = new Map();
  for (const e of E) for (const st of e.stops) stopsById.set(st.id, st);
  const freightStops = [];
  for (const st of stopsById.values()) {
    if (st.kind !== 'freight') continue;
    const q = st.stop;
    const f = { id: st.id, label: q.label || q.id, goods: q.goods, dir: q.dir, part: q.part, s: q.s, side: q.side, len: q.len, type: wagonTypeFor(q.goods), stock: q.dir === 'in' ? 4 : 3, acc: 0, inbound: 0 };
    fOf.set(st, f);
    freightStops.push(f);
  }
  const fStop = new Map(freightStops.map((f) => [f.id, f]));
  const producers = new Set(freightStops.filter((f) => f.dir === 'out').map((f) => f.goods));
  const habitatStops = net.habitat ? E[net.habitat.edges.floor].stops.slice() : [];
  const habitat = habitatStops.map((st, i) => ({ id: st.id, index: i, s: st.s, waiting: Math.round(180 + rnd() * 220), acc: 0, alighting: 0, boardedTotal: 0, arrivedHome: 0 }));
  for (let i = 0; i < habitatStops.length; i++) hOf.set(habitatStops[i], habitat[i]);
  const crewStops = [...stopsById.values()].filter((st) => st.kind === 'crew').sort((a, b) => b.stop.s - a.stop.s);
  const dworzec = { lounge: 240, returning: 360, shipped: 0, ferryDep: null, ferryArr: null, alightTotal: 0, boardTotal: 0 };
  const book = {
    people: { spawned: habitat.reduce((a, h) => a + h.waiting, 0) + dworzec.lounge + dworzec.returning, returnedByFerry: 0, shipped: 0, home: 0 },
    cargo: { produced: 0, imported: 0, consumed: 0, exported: 0, delivered: 0, seeded: freightStops.reduce((a, f) => a + f.stock, 0) }
  };

  // ---------------------------------------------------------------- składy
  const trains = [];
  const mkTrain = (kind, i) => {
    const cars = [];
    let off = 0;
    if (kind === 'passenger') {
      for (let c = 0; c < P.passenger.cars; c++) {
        cars.push({ kind: 'coach', len: P.coach.len, wid: P.coach.wid, h: P.coach.h, off: off + P.coach.len / 2, cab: c === 0 ? 1 : c === P.passenger.cars - 1 ? -1 : 0 });
        off += P.coach.len + P.coach.gap;
      }
    } else {
      cars.push({ kind: 'loco', len: P.loco.len, wid: P.loco.wid, h: P.loco.h, off: off + P.loco.len / 2 });
      off += P.loco.len + P.loco.gap;
      const set = WAGON_SETS[i % WAGON_SETS.length];
      for (let c = 0; c < P.freight.wagons; c++) {
        cars.push({ kind: 'wagon', type: set[c % set.length], len: P.wagon.len, wid: P.wagon.wid, h: P.wagon.h, off: off + P.wagon.len / 2, load: null });
        off += P.wagon.len + P.wagon.gap;
      }
    }
    const spec = kind === 'passenger' ? P.passenger : P.freight;
    return {
      id: trains.length, kind, name: kind === 'passenger' ? `H${i + 1}` : `T${i + 1}`, cars, length: off - (kind === 'passenger' ? P.coach.gap : P.wagon.gap),
      vmax: spec.vmax, accel: spec.accel, decel: spec.decel,
      edge: -1, d: 0, v: 0, odo: 0, path: [], choice: new Map(), plan: null, dwell: null, locks: [], waitT: 0, stopped: 0,
      pax: kind === 'passenger' ? { out: 0, home: habitat.map(() => 0) } : null,
      delivered: 0, moved: 0
    };
  };

  /** Ustaw czoło składu na krawędzi `edge` w odległości d (ciało musi się zmieścić na krawędziach za nim). */
  function place(tr, edge, d) {
    tr.edge = edge;
    tr.d = d;
    tr.path = [edge];
    let need = tr.length + 40 - d;
    let cur = edge;
    while (need > 0) {
      const prev = N[E[cur].from].in;
      if (!prev.length) break;
      // gałąź główna przed węzłem (magistrala, nie bocznica)
      const pick = prev.find((id) => E[id].kind === 'main' || E[id].kind === 'floor' || E[id].kind === 'hairpin') ?? prev[0];
      tr.path.unshift(pick);
      need -= E[pick].len;
      cur = pick;
    }
  }

  // pociągi towarowe: równo po obiegu (tor E, pętla, tor W, pętla)
  const circuit = [];
  {
    let start = net.edges.find((e) => e.name === 'E:0');
    if (start) {
      let cur = start.id;
      for (let guard = 0; guard < 400; guard++) {
        circuit.push(cur);
        const nd = N[E[cur].to];
        const nxt = nd.out.find((id) => E[id].kind === 'main' || E[id].kind === 'hairpin');
        if (nxt === undefined || nxt === start.id) break;
        cur = nxt;
      }
    }
  }
  const circLen = circuit.reduce((a, id) => a + E[id].len, 0);
  const atCircuit = (dist) => {
    let rem = ((dist % circLen) + circLen) % circLen;
    for (const id of circuit) {
      if (rem <= E[id].len) return [id, rem];
      rem -= E[id].len;
    }
    return [circuit[0], 0];
  };
  if (circuit.length && circLen > 0) {
    for (let i = 0; i < freight; i++) {
      const tr = mkTrain('freight', i);
      // czoło nie na pętli i nie na krótkiej krawędzi: szukaj miejsca z ciałem na tej samej krawędzi
      let dist = (circLen * (i + 0.3)) / freight;
      for (let tries = 0; tries < 60; tries++) {
        const [id, d] = atCircuit(dist);
        if (E[id].kind === 'main' && d > tr.length + 60 && d < E[id].len - 50) { place(tr, id, d); break; }
        dist += 400;
      }
      if (tr.edge < 0) { const [id, d] = atCircuit(dist); place(tr, id, Math.max(d, 1)); }
      // część wagonów jedzie już z ładunkiem z importu
      for (const car of tr.cars) if (car.kind === 'wagon' && rnd() < 0.4) assignImport(car);
      trains.push(tr);
    }
  }
  // kolej habitatu: pętla W (od zjazdu z pylonu wjazdowego) → pylon zjazdowy → podłoga → pylon wjazdowy
  const habLoop = [];
  if (net.habitat && passenger > 0) {
    const H = net.habitat.edges;
    let cur = E[H.up].id;
    for (let guard = 0; guard < 80; guard++) {
      const nd = N[E[cur].to];
      const nxt = nd.out.find((id) => id === H.down) ?? nd.out.find((id) => E[id].kind === 'main') ?? nd.out[0];
      if (nxt === undefined) break;
      cur = nxt;
      if (cur === H.up) break;
      habLoop.push(cur);
    }
    habLoop.push(H.up);
    const loopLen = habLoop.reduce((a, id) => a + E[id].len, 0);
    for (let i = 0; i < passenger; i++) {
      const tr = mkTrain('passenger', i);
      let rem = (loopLen * (i + 0.15)) / passenger;
      let placed = false;
      for (let tries = 0; tries < 80 && !placed; tries++) {
        let r = ((rem % loopLen) + loopLen) % loopLen;
        for (const id of habLoop) {
          if (r <= E[id].len) {
            if ((E[id].kind === 'main' || E[id].kind === 'floor') && r > tr.length + 60 && r < E[id].len - 60) { place(tr, id, r); placed = true; }
            break;
          }
          r -= E[id].len;
        }
        rem += 500;
      }
      if (!placed) continue;
      trains.push(tr);
    }
  }

  // ---------------------------------------------------------------- ładunek: zlecenia
  function needOf(f) { return Math.max(0, R.stockCap * 0.75 - f.stock - f.inbound); }
  /** Odbiorca dla towaru: peron „in” z największą potrzebą; null — nikt nie czeka. */
  function destFor(goods, type) {
    let best = null;
    let bn = 0.5;
    for (const f of freightStops) {
      if (f.dir !== 'in' || f.goods !== goods || f.type !== type) continue;
      const n = needOf(f);
      if (n > bn) { bn = n; best = f; }
    }
    return best;
  }
  function assignImport(car) {
    // wsad, na który czeka peron „in” — najpierw ten, którego ring nie wytwarza
    let best = null;
    let bn = 0.5;
    for (const f of freightStops) {
      if (f.dir !== 'in' || f.type !== car.type) continue;
      const n = needOf(f) + (producers.has(f.goods) ? 0 : 1.5);
      if (n > bn) { bn = n; best = f; }
    }
    if (!best) return false;
    car.load = { goods: best.goods, dest: best.id, from: 'import' };
    best.inbound++;
    book.cargo.imported++;
    return true;
  }
  function wantsFreightStop(tr, st) {
    const f = fOf.get(st);
    if (!f) return false;
    for (const car of tr.cars) {
      if (car.kind !== 'wagon') continue;
      if (car.load && car.load.dest === f.id) return true;
      if (!car.load && f.dir === 'out' && car.type === f.type && f.stock >= 1 && (destFor(f.goods, f.type) || f.stock >= R.stockCap - 1)) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- wybór gałęzi i plan przystanków
  function choose(tr, nd) {
    if (nd.out.length === 0) return -1;
    if (nd.out.length === 1) return nd.out[0];
    if (tr.choice.has(nd.id)) return tr.choice.get(nd.id);
    let pick = nd.out.find((id) => E[id].kind === 'main') ?? nd.out[0];
    for (const id of nd.out) {
      const e = E[id];
      if (e.kind === 'branch' && tr.kind === 'passenger') pick = id;
      if (e.kind === 'siding') {
        if (tr.kind === 'passenger' && e.stops.some((st) => st.kind === 'crew')) pick = id;
        if (tr.kind === 'freight' && e.stops.some((st) => wantsFreightStop(tr, st))) pick = id;
      }
    }
    tr.choice.set(nd.id, pick);
    return pick;
  }
  function wantsStop(tr, st) {
    if (st.kind === 'habitat' || st.kind === 'crew') return tr.kind === 'passenger';
    if (st.kind === 'freight') return tr.kind === 'freight' && wantsFreightStop(tr, st);
    if (st.kind === 'shed') return tr.kind === 'freight';
    return false;
  }
  /** Przystanki składu na krawędzi (przy wjeździe): kolejka odległości czoła. */
  function planStops(tr, e) {
    const list = [];
    for (const st of e.stops) {
      if (!wantsStop(tr, st)) continue;
      const head = Math.min(e.len - 2, st.center + tr.length / 2);
      list.push({ st, head });
    }
    list.sort((a, b) => a.head - b.head);
    tr.plan = list.length ? { edge: e.id, list } : null;
  }
  /** Pierwszy przystanek składu na krawędzi, na którą jeszcze nie wjechał (przegląd z wyprzedzeniem). */
  function peekStop(tr, e) {
    let best = Infinity;
    for (const st of e.stops) {
      if (!wantsStop(tr, st)) continue;
      const head = Math.min(e.len - 2, st.center + tr.length / 2);
      if (head < best) best = head;
    }
    return best;
  }

  // ---------------------------------------------------------------- zajętość krawędzi i blokady węzłów zbiegu
  const occ = E.map(() => []);
  // skład, który zarezerwował węzeł zbiegu (−1 — wolny); stan ruchu, nie sieci — dwa ruchy na tej samej sieci są niezależne
  const lockHolder = N.map(() => -1);
  function bodyIntervals(tr, fn) {
    let remain = tr.length;
    let k = tr.path.length - 1;
    let hi = tr.d;
    while (remain > 0 && k >= 0) {
      const id = tr.path[k];
      const lo = Math.max(0, hi - remain);
      fn(id, lo, hi);
      remain -= hi - lo;
      k--;
      if (k >= 0) hi = E[tr.path[k]].len;
    }
  }
  function rebuildOcc() {
    for (const list of occ) list.length = 0;
    for (const tr of trains) bodyIntervals(tr, (id, lo, hi) => occ[id].push(lo, hi, tr.id));
    // historia ścieżki: tylko tyle krawędzi, ile trzeba na długość składu
    for (const tr of trains) {
      let remain = tr.length + 10 - tr.d;
      let keep = 1;
      for (let k = tr.path.length - 2; k >= 0 && remain > 0; k--) { remain -= E[tr.path[k]].len; keep++; }
      if (tr.path.length > keep) tr.path.splice(0, tr.path.length - keep);
    }
  }

  /** Prędkość dozwolona teraz (strefy wolnej jazdy pod całym składem). */
  function limitNow(tr) {
    let lim = tr.vmax;
    bodyIntervals(tr, (id, lo, hi) => {
      for (const z of E[id].slow) if (z.d1 >= lo && z.d0 <= hi && z.v < lim) lim = z.v;
    });
    return lim;
  }

  /** Przegląd z wyprzedzeniem: { gap — do przeszkody, stopGap — do przystanku (albo ∞), vcap — z krzywizny }. */
  const scan = { gap: Infinity, stopGap: Infinity, vcap: Infinity, waitLock: -1 };
  function lookAhead(tr) {
    scan.gap = Infinity;
    scan.stopGap = Infinity;
    scan.vcap = tr.vmax;
    scan.waitLock = -1;
    let e = E[tr.edge];
    let from = tr.d;
    let dist = 0;
    for (let hop = 0; hop < 24; hop++) {
      const list = occ[e.id];
      for (let k = 0; k < list.length; k += 3) {
        if (list[k + 2] === tr.id) continue;
        const lo = list[k];
        if (lo >= from - 1e-6) { const g = dist + lo - from - P.safe; if (g < scan.gap) scan.gap = g; }
      }
      if (hop === 0) {
        if (tr.plan && tr.plan.edge === e.id) {
          for (const p of tr.plan.list) if (p.head >= from - 0.5) { const g = dist + p.head - from; if (g < scan.stopGap) scan.stopGap = g; break; }
        }
      } else if (e.stops.length) {
        const head = peekStop(tr, e);
        if (head < Infinity) { const g = dist + head; if (g < scan.stopGap) scan.stopGap = g; }
      }
      for (const z of e.slow) {
        if (z.d1 < from) continue;
        const g = Math.max(0, dist + z.d0 - from);
        const cap = Math.sqrt(z.v * z.v + 2 * tr.decel * g);
        if (cap < scan.vcap) scan.vcap = cap;
      }
      dist += e.len - from;
      // przeszkoda przed końcem tej krawędzi — dalej (węzły, blokady) nie patrzymy
      if (dist > P.look || Math.min(scan.gap, scan.stopGap) <= dist) break;
      const nd = N[e.to];
      if (nd.merge) {
        const holder = lockHolder[nd.id];
        if (holder !== tr.id) {
          const foul = nd.merge.foul[e.id] ?? 200;
          if (holder < 0 && dist < P.lockReq) {
            lockHolder[nd.id] = tr.id;
            tr.locks.push({ node: nd.id, release: tr.odo + dist + tr.length + P.lockClear });
          } else {
            const g = dist - foul;
            if (g < scan.gap) { scan.gap = g; scan.waitLock = nd.id; }
            break;
          }
        }
      }
      const nxt = choose(tr, nd);
      if (nxt < 0) { if (dist < scan.gap) scan.gap = dist; break; }
      e = E[nxt];
      from = 0;
    }
  }

  // ---------------------------------------------------------------- postój: wymiana ludzi i ładunku
  function beginDwell(tr, st) {
    const dw = { st, t: 0, dur: P.dwellBase, board: 0, alight: 0, moves: [], kind: st.kind };
    if (st.kind === 'habitat' && tr.pax) {
      const h = hOf.get(st);
      const alight = tr.pax.home[h.index];
      tr.pax.home[h.index] = 0;
      h.alighting += alight;
      h.arrivedHome += alight;
      book.people.home += alight;
      const load = tr.pax.out + tr.pax.home.reduce((a, b) => a + b, 0);
      const free = P.passenger.cars * P.coach.seats - load;
      const board = Math.max(0, Math.min(free, Math.floor(h.waiting)));
      h.waiting -= board;
      h.boardedTotal += board;
      tr.pax.out += board;
      dw.board = board;
      dw.alight = alight;
      dw.dur = P.dwellBase + (board + alight) / P.board;
    } else if (st.kind === 'crew' && tr.pax) {
      // dworzec: pierwszy przystanek (K2) bierze połowę wyjeżdżających, drugi resztę
      const first = crewStops.length > 1 && st === crewStops[0];
      const alight = first ? Math.ceil(tr.pax.out / 2) : tr.pax.out;
      tr.pax.out -= alight;
      dworzec.lounge += alight;
      dworzec.alightTotal += alight;
      const load = tr.pax.out + tr.pax.home.reduce((a, b) => a + b, 0);
      const free = P.passenger.cars * P.coach.seats - load;
      const board = Math.max(0, Math.min(free, Math.floor(first ? dworzec.returning / 2 : dworzec.returning)));
      dworzec.returning -= board;
      dworzec.boardTotal += board;
      // każdy wracający jedzie do domu przy jednym z przystanków habitatu (po równo, reszta od pierwszego)
      if (habitat.length) {
        const per = Math.floor(board / habitat.length);
        for (let i = 0; i < habitat.length; i++) tr.pax.home[i] += per + (i < board - per * habitat.length ? 1 : 0);
      }
      dw.board = board;
      dw.alight = alight;
      dw.dur = P.dwellBase + (board + alight) / P.board;
    } else if (st.kind === 'freight') {
      const f = fOf.get(st);
      let k = 0;
      for (const car of tr.cars) {
        if (car.kind !== 'wagon') continue;
        if (car.load && car.load.dest === f.id) {
          dw.moves.push({ car, dir: -1, goods: car.load.goods, t0: 1.5 + k * P.wagonMove, done: false });
          k++;
        } else if (!car.load && f.dir === 'out' && car.type === f.type && f.stock - dw.moves.filter((m) => m.dir > 0).length >= 1) {
          const dest = destFor(f.goods, f.type);
          const destId = dest ? dest.id : f.stock >= R.stockCap - 1 ? 'export' : null;
          if (!destId) continue;
          // rezerwacja od razu (zapas zdejmowany, gdy paleta wjedzie na wagon)
          dw.moves.push({ car, dir: 1, goods: f.goods, dest: destId, t0: 1.5 + k * P.wagonMove, done: false });
          if (dest) dest.inbound++;
          f.reserved = (f.reserved || 0) + 1;
          k++;
        }
      }
      dw.dur = Math.max(P.dwellBase, 3 + k * P.wagonMove + 1.5);
    } else if (st.kind === 'shed') {
      for (const car of tr.cars) {
        if (car.kind !== 'wagon') continue;
        if (car.load && car.load.dest === 'export') { car.load = null; book.cargo.exported++; }
      }
      for (const car of tr.cars) if (car.kind === 'wagon' && !car.load) assignImport(car);
      dw.dur = P.shedDwell;
    }
    tr.dwell = dw;
    tr.v = 0;
  }
  function stepDwell(tr, dt) {
    const dw = tr.dwell;
    dw.t += dt;
    if (dw.kind === 'freight') {
      const f = fOf.get(dw.st);
      for (const m of dw.moves) {
        if (m.done) continue;
        // rozładunek: ładunek schodzi z wagonu na początku ruchu palety; załadunek: wchodzi na wagon na końcu
        if (m.dir < 0 && dw.t >= m.t0 && m.car.load) {
          m.car.load = null;
          m.carried = true;
        }
        if (dw.t >= m.t0 + P.wagonMove) {
          m.done = true;
          if (m.dir < 0) { f.stock += 1; f.inbound = Math.max(0, f.inbound - 1); book.cargo.delivered++; tr.delivered++; }
          else { f.stock -= 1; f.reserved -= 1; m.car.load = { goods: m.goods, dest: m.dest, from: f.id }; tr.moved++; }
        }
      }
    }
    if (dw.t >= dw.dur && dw.moves.every((m) => m.done)) {
      if (dw.kind === 'habitat') { const h = hOf.get(dw.st); h.alighting = Math.max(0, h.alighting - dw.alight); }
      tr.dwell = null;
      if (tr.plan) {
        tr.plan.list.shift();
        if (!tr.plan.list.length) tr.plan = null;
      }
    }
  }

  // ---------------------------------------------------------------- krok
  function stepTrain(tr, dt) {
    if (tr.dwell) { stepDwell(tr, dt); return; }
    lookAhead(tr);
    const lim = Math.min(limitNow(tr), scan.vcap);
    const obst = Math.min(scan.gap, scan.stopGap);
    const vObst = obst <= 0 ? 0 : Math.sqrt(2 * tr.decel * obst);
    const vt = Math.max(0, Math.min(lim, vObst));
    if (tr.v < vt) tr.v = Math.min(vt, tr.v + tr.accel * dt);
    else tr.v = Math.max(vt, tr.v - tr.decel * 2.2 * dt);
    let move = tr.v * dt;
    // dojazd do przystanku dokładnie (bez przejechania)
    if (scan.stopGap < Infinity && scan.stopGap <= scan.gap && move >= scan.stopGap - 0.05) {
      move = Math.max(0, scan.stopGap);
      tr.v = 0;
    } else if (scan.stopGap < 1.2 && tr.v < 4) { move = Math.max(0, scan.stopGap); tr.v = 0; }
    if (scan.gap < Infinity && move > Math.max(0, scan.gap)) { move = Math.max(0, scan.gap); tr.v = Math.min(tr.v, move / Math.max(dt, 1e-6)); }
    if (move > 0) advance(tr, move);
    if (tr.v < 1) { tr.waitT += dt; tr.stopped += dt; } else tr.waitT = 0;
    // przystanek osiągnięty
    if (tr.plan && tr.plan.edge === tr.edge) {
      const p = tr.plan.list[0];
      if (p && Math.abs(tr.d - p.head) < 0.6 && tr.v < 1) beginDwell(tr, p.st);
    }
    // zwolnienie węzłów zbiegu za ogonem
    for (let i = tr.locks.length - 1; i >= 0; i--) {
      const L = tr.locks[i];
      if (tr.odo >= L.release) {
        if (lockHolder[L.node] === tr.id) lockHolder[L.node] = -1;
        tr.locks.splice(i, 1);
      }
    }
  }
  function advance(tr, move) {
    tr.odo += move;
    tr.d += move;
    let guard = 0;
    while (tr.d > E[tr.edge].len && guard++ < 30) {
      const over = tr.d - E[tr.edge].len;
      const nd = N[E[tr.edge].to];
      const nxt = choose(tr, nd);
      if (nxt < 0) { tr.d = E[tr.edge].len; tr.v = 0; return; }
      tr.choice.delete(nd.id);
      tr.edge = nxt;
      tr.d = over;
      tr.path.push(nxt);
      planStops(tr, E[nxt]);
    }
  }

  // ---------------------------------------------------------------- produkcja, zużycie, ludzie, promy
  function stepWorld(dt) {
    for (const f of freightStops) {
      if (f.dir === 'out') {
        if (f.stock < R.stockCap) {
          f.acc += dt / R.produce;
          while (f.acc >= 1 && f.stock < R.stockCap) { f.acc -= 1; f.stock += 1; book.cargo.produced++; }
        } else f.acc = 0;
      } else if (f.stock >= 1) {
        f.acc += dt / R.consume;
        while (f.acc >= 1 && f.stock >= 1) { f.acc -= 1; f.stock -= 1; book.cargo.consumed++; }
      } else f.acc = 0;
    }
    for (const h of habitat) {
      if (h.waiting < R.spawnCap) {
        h.acc += dt * R.spawn;
        while (h.acc >= 1 && h.waiting < R.spawnCap) { h.acc -= 1; h.waiting += 1; book.people.spawned++; }
      } else h.acc = 0;
    }
  }
  /** Promy dworca (liczniki odlotów i przylotów z wtyczki dworca): odlot zabiera ludzi z poczekalni, przylot przywozi wracających. */
  function ferries(departures, arrivals) {
    if (dworzec.ferryDep === null) { dworzec.ferryDep = departures; dworzec.ferryArr = arrivals; return; }
    const dDep = Math.max(0, departures - dworzec.ferryDep);
    const dArr = Math.max(0, arrivals - dworzec.ferryArr);
    dworzec.ferryDep = departures;
    dworzec.ferryArr = arrivals;
    for (let i = 0; i < dDep; i++) {
      const n = Math.min(dworzec.lounge, R.ferryOut);
      dworzec.lounge -= n;
      dworzec.shipped += n;
      book.people.shipped += n;
    }
    for (let i = 0; i < dArr; i++) {
      dworzec.returning += R.ferryIn;
      book.people.returnedByFerry += R.ferryIn;
    }
  }
  /** Bez wtyczki dworca: promy w stałym rytmie (odlot co 20 s, przylot co 24 s). */
  const autoFerry = { dep: 0, arr: 0, nDep: 0, nArr: 0 };
  function autoFerries(dt) {
    autoFerry.dep += dt;
    autoFerry.arr += dt;
    while (autoFerry.dep >= 20) { autoFerry.dep -= 20; autoFerry.nDep++; }
    while (autoFerry.arr >= 24) { autoFerry.arr -= 24; autoFerry.nArr++; }
    ferries(autoFerry.nDep, autoFerry.nArr);
  }

  function step(dt, { ferryCounts = null } = {}) {
    if (!(dt > 0)) return;
    const n = Math.max(1, Math.ceil(dt / (1 / 30)));
    const h = dt / n;
    for (let k = 0; k < n; k++) {
      sim.time += h;
      sim.steps++;
      stepWorld(h);
      if (ferryCounts) ferries(ferryCounts.departures, ferryCounts.arrivals); else autoFerries(h);
      for (const tr of trains) stepTrain(tr, h);
      rebuildOcc();
    }
  }

  // ---------------------------------------------------------------- pozy wagonów (obraz)
  const _a = {};
  const _b = {};
  /** Punkt toru `behind` j. za czołem składu: { x, h, z, beta, s, v, edge }. */
  function trainPoint(tr, behind, out) {
    let k = tr.path.length - 1;
    let pos = tr.d;
    let b = behind;
    while (b > pos && k > 0) { b -= pos; k--; pos = E[tr.path[k]].len; }
    const id = tr.path[k];
    edgeSample(E[id], Math.max(0, pos - b), out);
    out.edge = id;
    return out;
  }
  /**
   * Poza wagonu: środek bryły (x, h, z), osie T (wzdłuż jazdy), U (dach), N = T × U, przechył, krawędź pod środkiem.
   * Kurs z cięciwy między wózkami (±0,35 długości), dach z przechyłu toru w środku wagonu.
   */
  function carPose(tr, ci, out) {
    const car = tr.cars[ci];
    const b0 = car.off - car.len * 0.35;
    const b1 = car.off + car.len * 0.35;
    trainPoint(tr, b0, _a);
    trainPoint(tr, b1, _b);
    const beta = (_a.beta + _b.beta) / 2;
    frameFrom(_a.x - _b.x, _a.h - _b.h, _a.z - _b.z, beta, out);
    const lift = P.wheel + car.h / 2;
    out.x = (_a.x + _b.x) / 2 + out.ux * lift;
    out.h = (_a.h + _b.h) / 2 + out.uh * lift;
    out.z = (_a.z + _b.z) / 2 + out.uz * lift;
    out.beta = beta;
    out.edge = _a.edge;
    out.s = (_a.s + _b.s) / 2;
    out.v = (_a.v + _b.v) / 2;
    return out;
  }

  // ---------------------------------------------------------------- stan, bilans
  function stats() {
    const c = { freight: 0, passenger: 0, moving: 0, dwelling: 0, waiting: 0, onHabitat: 0, inPylon: 0 };
    let riding = 0;
    for (const tr of trains) {
      c[tr.kind]++;
      if (tr.dwell) c.dwelling++; else if (tr.v > 1) c.moving++; else c.waiting++;
      const k = E[tr.edge].kind;
      if (k === 'floor') c.onHabitat++;
      if (k === 'branch') c.inPylon++;
      if (tr.pax) riding += tr.pax.out + tr.pax.home.reduce((a, b) => a + b, 0);
    }
    return {
      time: sim.time, trains: trains.length, ...c, riding,
      habitatWaiting: Math.round(habitat.reduce((a, h) => a + h.waiting, 0)),
      lounge: Math.round(dworzec.lounge), returning: Math.round(dworzec.returning), shipped: Math.round(dworzec.shipped),
      home: book.people.home, boarded: habitat.reduce((a, h) => a + h.boardedTotal, 0),
      cargo: { ...book.cargo, onWagons: trains.reduce((a, tr) => a + tr.cars.filter((q) => q.load).length, 0), stock: freightStops.reduce((a, f) => a + f.stock, 0) },
      locks: lockHolder.filter((h) => h >= 0).length
    };
  }
  /** Bilans: ludzie i ładunek — weszło − (jest + wyszło); oba mają być 0. */
  function audit() {
    let riding = 0;
    for (const tr of trains) if (tr.pax) riding += tr.pax.out + tr.pax.home.reduce((a, b) => a + b, 0);
    const people = book.people.spawned + book.people.returnedByFerry
      - (habitat.reduce((a, h) => a + h.waiting, 0) + dworzec.lounge + dworzec.returning + riding + book.people.shipped + book.people.home);
    let onWagons = 0;
    let inFlight = 0;
    for (const tr of trains) {
      for (const car of tr.cars) if (car.load) onWagons++;
      if (tr.dwell) for (const m of tr.dwell.moves) if (!m.done && m.dir < 0 && m.carried) inFlight++;
    }
    const stock = freightStops.reduce((a, f) => a + f.stock, 0);
    const cargo = book.cargo.seeded + book.cargo.produced + book.cargo.imported - (stock + onWagons + inFlight + book.cargo.consumed + book.cargo.exported);
    return { people: Math.round(people * 1000) / 1000, cargo };
  }

  return {
    net, trains, habitat, dworzec, freightStops, crewStops, book, sim, circuit, habLoop,
    step, carPose, trainPoint, stats, audit,
    /** Stan przystanku towarowego (zapas, towar, strona) dla przystanku sieci. */
    freightOf: (st) => fOf.get(st) || null,
    /** Skład trzymający węzeł zbiegu (indeks w `trains`) albo −1. */
    lockHolder: (nodeId) => lockHolder[nodeId] ?? -1,
    get time() { return sim.time; },
    edgeKind: (id) => E[id].kind
  };
}
