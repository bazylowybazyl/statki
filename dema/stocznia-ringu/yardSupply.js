// Statki dostaw stoczni Ziemi (bez taśm — surowce przywożą statki, tor `tri.supply` z yardTri.js) CZEKAJĄ PRZED ZAJĘTĄ
// OBROTNICĄ wózków (decyzja użytkownika 2026-11-22: „tak, niech czekają”). Duży kadłub obracający się na obrotnicy
// (capital — koło do ~1 100 j.) zamiata pasy dostaw (±820 j. od osi ulicy), a wózek dojeżdżający do obrotnicy wystaje
// dziobem za jej środek. Statek ma stan (droga po torze, prędkość): przed STREFĄ obrotnicy (koło: zamiatanie największej
// ramy, która się tam obraca + promień statku + zapas) przewiduje swój przelot z rozkładów wózków (czas → poza,
// `yardSleds.js`, także przejazdy zarezerwowane) i gdy w strefie spotkałby ramę wózka — hamuje do zera na brzegu
// strefy i czeka, aż przelot będzie wolny. Za statkiem, który czeka, następny trzyma odstęp i nie wjeżdża do strefy,
// za którą nie ma dla niego miejsca. Czysty moduł (bez three i DOM): demo portu i wtyczka portu dema ringu.
import { rectsOverlap, sledSample } from './yardSleds.js';

export const SUPPLY_MOTION = Object.freeze({
  accel: 60,       // rozbieg [j./s²]
  brake: 70,       // hamowanie przed strefą i za poprzednikiem [j./s²]
  brakeMax: 160,   // największe hamowanie [j./s²]
  gap: 250,        // odstęp między statkami w kolejce [j.]
  margin: 60,      // zapas między ramą wózka a statkiem [j.]
  look: 3500,      // od jakiej odległości przed strefą statek sprawdza przelot [j.]
  check: 0.2,      // co ile sekund statek ponawia sprawdzenie przelotu [s]
  sample: 0.25,    // krok przewidywania przelotu [s]
  zoneGap: 1000,   // strefy bliżej siebie niż tyle są jedną strefą (między strefami mieści się czekający statek)
  step: 0.1,       // najdłuższy krok całkowania [s] (tempo ×12 daje krok klatki do ~1 s)
  fade: 1500       // pojawianie się i znikanie na końcach toru [j.]
});

/**
 * Strefy obrotnic na torze dostaw `path` (próbnik `at(d, out)`, `len`): odcinki [d0, d1] drogi, na których środek
 * statku leży bliżej obrotnicy niż zamiatanie największej ramy, która się na niej obraca (`frameOf(hullId)` →
 * { len, beam } ramy wózka), + `shipR` (promień największego statku dostaw) + zapas. Strefy bliżej siebie niż
 * `zoneGap` — scalone (statek nie staje w wąskiej szczelinie między nimi).
 */
export function supplyZones(tri, path, frameOf, shipR, motion = SUPPLY_MOTION) {
  const sweep = new Map();
  for (const s of tri.slips) {
    let R = 0;
    for (const h of s.def.hulls) {
      const f = frameOf(h);
      R = Math.max(R, 0.5 * Math.hypot(f.len, f.beam));
    }
    for (const n of s.track.nodes) sweep.set(n, Math.max(sweep.get(n) || 0, R));
  }
  const raw = [];
  const o = {};
  const step = 20;
  for (const [node, R] of sweep) {
    const Rz = R + shipR + motion.margin;
    let d0 = -1;
    for (let d = 0; d <= path.len + step; d += step) {
      const dd = Math.min(d, path.len);
      path.at(dd, o);
      const inside = d <= path.len && Math.hypot(o.x - node.x, o.z - node.z) < Rz;
      if (inside && d0 < 0) d0 = Math.max(0, dd - step);
      else if (!inside && d0 >= 0) {
        raw.push({ d0, d1: dd, nodes: [node] });
        d0 = -1;
      }
    }
  }
  raw.sort((a, b) => a.d0 - b.d0);
  const zones = [];
  for (const z of raw) {
    const last = zones[zones.length - 1];
    if (last && z.d0 <= last.d1 + motion.zoneGap) {
      last.d1 = Math.max(last.d1, z.d1);
      for (const n of z.nodes) if (!last.nodes.includes(n)) last.nodes.push(n);
    } else {
      zones.push({ d0: z.d0, d1: z.d1, nodes: z.nodes.slice() });
    }
  }
  return zones;
}

/**
 * Statki dostaw na torze `path` (`at(d, out)` → x, z, h; `len`) z okresem `span` (za `len` statek leci poza kadrem
 * i wraca na początek toru), prędkość przelotowa `speed`. `ships`: [{ id, hullId, len, beam, d }] (d — miejsce startu),
 * `zones` z `supplyZones`, `sleds` — przejazdy wózków (`createSledTraffic`). `step(T, dt)` — krok kończący się w chwili
 * T (zegar rozkładów wózków); `pose(ship, out)` → out.x, out.z, out.h, out.fade, out.vx, out.vz, out.throttle albo
 * null (statek poza torem).
 */
export function createSupplyTraffic({ path, span, speed, ships, zones, sleds, motion = SUPPLY_MOTION }) {
  const list = ships.map((s) => ({
    id: s.id, hullId: s.hullId, d: s.d, v: speed, a: 0, hl: s.len / 2, hw: s.beam / 2, R: 0.5 * Math.hypot(s.len, s.beam),
    lead: null, leadGap: Infinity, zone: null, stopZone: Infinity, nextCheck: -Infinity, waiting: false, waited: 0, laps: 0
  }));
  const o = {};
  const p = {};
  const m = motion.margin;
  const stats = { waiting: 0, waited: 0, checks: 0 };

  const zoneAt = (d) => {
    for (const z of zones) if (z.d1 > d) return z;
    return null;
  };

  /** Czy przelot przez strefę z obecnego stanu (rozbieg do pełnej prędkości) nie spotka ramy żadnego wózka. */
  function passClear(sh, z, t) {
    stats.checks++;
    let d = sh.d;
    let v = sh.v;
    let tau = 0;
    const h = motion.sample;
    while (d < z.d1 && tau < 120) {
      if (d >= z.d0) {
        path.at(d, o);
        for (const tr of sleds.active) {
          const tt = t + tau - tr.t0;
          if (tt < 0 || tt > tr.plan.T) continue;
          sledSample(tr.plan, tt, p);
          const dx = p.x - o.x;
          const dz = p.z - o.z;
          const reach = tr.plan.R + sh.R + m;
          if (dx * dx + dz * dz > reach * reach) continue;
          if (rectsOverlap(o.x, o.z, o.h, sh.hl + m / 2, sh.hw + m / 2, p.x, p.z, p.h, tr.plan.hl + m / 2, tr.plan.hw + m / 2)) return false;
        }
      }
      const vn = Math.min(speed, v + motion.accel * h);
      d += ((v + vn) / 2) * h;
      v = vn;
      tau += h;
    }
    return true;
  }

  function stepOnce(t, h) {
    // poprzednik każdego statku: najbliższy przed nim po torze (cyklicznie)
    for (const sh of list) {
      sh.lead = null;
      sh.leadGap = Infinity;
      for (const q of list) {
        if (q === sh) continue;
        let gap = q.d - sh.d;
        if (gap <= 0) gap += span;
        if (gap < sh.leadGap) {
          sh.leadGap = gap;
          sh.lead = q;
        }
      }
    }
    for (const sh of list) {
      let stop = Infinity;
      if (sh.d < path.len) {
        const z = zoneAt(sh.d);
        if (z && sh.d < z.d0 && z.d0 - sh.d < motion.look) {
          // przed strefą: przelot wolny → jedzie, inaczej staje na brzegu strefy; nie wjeżdża, gdy za strefą stoi
          // poprzednik i nie ma miejsca
          if (t >= sh.nextCheck || sh.zone !== z) {
            sh.zone = z;
            sh.nextCheck = t + motion.check;
            const L = sh.lead;
            const roomAfter = !L || L.v > 0.3 * speed || sh.d + sh.leadGap - (L.hl + sh.hl + motion.gap) >= z.d1;
            sh.stopZone = roomAfter && passClear(sh, z, t) ? Infinity : z.d0 - 1;
          }
          stop = sh.stopZone;
        } else {
          // w strefie (przelot sprawdzony — jedzie dalej) albo daleko od strefy
          sh.zone = null;
          sh.stopZone = Infinity;
        }
      }
      if (sh.lead) stop = Math.min(stop, sh.d + sh.leadGap - (sh.lead.hl + sh.hl + motion.gap));
      const room = stop - sh.d;
      const vDes = room === Infinity ? speed : Math.min(speed, Math.sqrt(2 * motion.brake * Math.max(0, room)));
      const v0 = sh.v;
      sh.v = v0 < vDes ? Math.min(vDes, v0 + motion.accel * h) : Math.max(vDes, v0 - motion.brakeMax * h);
      const d0 = sh.d;
      sh.d += ((v0 + sh.v) / 2) * h;
      if (sh.d > stop) {
        sh.d = Math.max(d0, stop);
        sh.v = 0;
      }
      sh.a = (sh.v - v0) / h;
      sh.waiting = sh.v < 1 && room < 600;
      if (sh.waiting) sh.waited += h;
      if (sh.d >= span) {
        sh.d -= span;
        sh.laps++;
      }
    }
  }

  return {
    ships: list,
    zones,
    stats,
    step(T, dt) {
      if (!(dt > 0)) return;
      const n = Math.max(1, Math.ceil(dt / motion.step));
      const h = dt / n;
      for (let i = 1; i <= n; i++) stepOnce(T - dt + i * h, h);
      let w = 0;
      let total = 0;
      for (const sh of list) {
        if (sh.waiting) w++;
        total += sh.waited;
      }
      stats.waiting = w;
      stats.waited = total;
    },
    pose(sh, out) {
      if (sh.d >= path.len) return null;
      path.at(sh.d, out);
      out.fade = Math.max(0, Math.min(1, sh.d / motion.fade, (path.len - sh.d) / motion.fade));
      out.vx = Math.cos(out.h) * sh.v;
      out.vz = Math.sin(out.h) * sh.v;
      out.throttle = sh.a > 5 ? 0.85 : sh.a < -5 || sh.v < 1 ? 0.12 : 0.5;
      return out;
    }
  };
}
