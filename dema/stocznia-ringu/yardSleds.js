// Wózki na kratownicy stoczni Ziemi (yardTri.js) — ruch jak wagonik kolejki na szynach. Uwagi użytkownika
// (2026-11-22): „skręcanie — teraz robi dziwne łuki. Musi dojechać, obrócić się o 90 stopni i dopiero polecieć”,
// „platformy mają się poruszać jak kolejka górska po szynach — płynnie”.
//   • TOR (`slip.track` z yardTri.js): odcinki gładkie (proste i łuki kratownicy jako gęsta łamana) rozdzielone
//     OBROTNICAMI — przy osi ulicy za pochylnią, na skrzyżowaniu obwodnicy z odcinkiem od hali, na drodze ringu.
//   • RUCH: na odcinku wózek rusza i hamuje bez szarpnięć (prędkość narasta i maleje po kosinusie — przyspieszenie
//     ciągłe, zero na początku i końcu rozbiegu), staje DOKŁADNIE na obrotnicy, obraca się w miejscu o kąt skrętu
//     (obrót też rusza i staje łagodnie) i dopiero rusza dalej. Kurs wózka to cięciwa między dwoma wózkami jezdnymi
//     (jak wagon na łuku): wejście w łuk narasta łagodnie, bez skoków kursu na załamaniach łamanej.
//   • ROZKŁAD: cały przejazd jest znany z góry (czas → poza), więc wyjazd zapada tylko w WOLNE OKNO — próbki rozkładu
//     kandydata przeciw przejazdom w toku i zarezerwowanym (ramy wózków z zapasem nie nachodzą na siebie przez cały
//     wspólny czas). Okna rozdaje KOLEJKA w kolejności gotowości: pierwszy gotowy rezerwuje najwcześniejsze wolne okno,
//     następni szukają okien zgodnych z rezerwacjami (mogą wyjechać wcześniej, jeśli się zmieszczą) — pochylnie bliżej
//     skrzyżowania nie czekają w nieskończoność na przerwę w ruchu z dalszych pochylni. W biegu nikt nie hamuje przed
//     innym wózkiem. Szukanie okna idzie porcjami (`searchBudget` prób na krok) — bez skoków czasu klatki.
// Czysty moduł (bez three i DOM): demo portu (`dema/stocznia-ringu.js`) i wtyczka portu dema ringu.

const TAU = Math.PI * 2;
const MOVE = 0;
const TURN = 1;

export const SLED_MOTION = Object.freeze({
  vmax: 200,           // prędkość przelotowa [j./s]
  accel: 75,           // największe przyspieszenie rozbiegu i hamowania [j./s²]: 0 → 200 w ~4,2 s na ~420 j.
  turnBase: 2.8,       // obrót o 90°: turnBase + turnPerLen · długość ramy [s] — kadłub capital (rama ~1 940 j.) ~6,7 s,
  turnPerLen: 0.002,   //   fregata (~330 j.) ~3,5 s
  dwell: 0.4,          // postój na obrotnicy przed obrotem i po nim [s]
  bogie: 0.35,         // wózki jezdne w ±bogie · długość ramy od środka (kurs = cięciwa między nimi)
  fade: 1500,          // zanik kadłuba na końcu trasy [j.]
  margin: 120,         // zapas między ramami wózków w rozkładzie [j.]
  sample: 0.25,        // krok próbek rozkładu [s]
  searchStep: 0.5,     // krok szukania wolnego okna [s]
  searchBudget: 16     // prób okna na jedno `update` (krok symulacji)
});

/** Czas obrotu o 90° na obrotnicy dla ramy długości `len`. */
export const sledTurn90 = (len, motion = SLED_MOTION) => motion.turnBase + motion.turnPerLen * len;

/** Rama wózka wokół kadłuba: długość + SLED_PAD.len, szerokość + SLED_PAD.beam (jak bryła wózka w sceneTri.js). */
export const SLED_PAD = Object.freeze({ len: 140, beam: 110 });

/** Kąt w [−π, π). */
export const wrapPi = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);

/**
 * Odcinek toru z gęstej łamanej [[x, z]…] (układ kompleksu, bez ostrych załamań): `at(d, out)` → out.x, out.z w
 * odległości d od początku; poza końcami — przedłużenie po stycznej końca (tam stoi drugi wózek jezdny na obrotnicy).
 */
export function createTrackLeg(points) {
  const n = points.length;
  if (n < 2) throw new Error('odcinek toru: co najmniej dwa punkty');
  const xs = new Float64Array(n);
  const zs = new Float64Array(n);
  const cum = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    xs[i] = points[i][0];
    zs[i] = points[i][1];
    if (i > 0) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
  }
  const len = cum[n - 1];
  const h0 = Math.atan2(zs[1] - zs[0], xs[1] - xs[0]);
  const h1 = Math.atan2(zs[n - 1] - zs[n - 2], xs[n - 1] - xs[n - 2]);
  const c0 = Math.cos(h0);
  const s0 = Math.sin(h0);
  const c1 = Math.cos(h1);
  const s1 = Math.sin(h1);
  return {
    len, h0, h1, x0: xs[0], z0: zs[0], x1: xs[n - 1], z1: zs[n - 1], count: n,
    at(d, out) {
      if (d <= 0) {
        out.x = xs[0] + c0 * d;
        out.z = zs[0] + s0 * d;
        return out;
      }
      if (d >= len) {
        const e = d - len;
        out.x = xs[n - 1] + c1 * e;
        out.z = zs[n - 1] + s1 * e;
        return out;
      }
      let lo = 0;
      let hi = n - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] <= d) lo = mid; else hi = mid;
      }
      const seg = cum[hi] - cum[lo];
      const t = seg > 0 ? (d - cum[lo]) / seg : 0;
      out.x = xs[lo] + (xs[hi] - xs[lo]) * t;
      out.z = zs[lo] + (zs[hi] - zs[lo]) * t;
      return out;
    }
  };
}

const _r = { x: 0, z: 0 };
const _f = { x: 0, z: 0 };
/** Środek wózka w odległości d, kurs — cięciwa między wózkami jezdnymi w d ± b. */
function legPose(leg, d, b, out) {
  leg.at(d, out);
  leg.at(d - b, _r);
  leg.at(d + b, _f);
  out.h = Math.atan2(_f.z - _r.z, _f.x - _r.x);
  return out;
}

/**
 * Profil prędkości odcinka długości L: rozbieg v(t) = vp · (1 − cos(π t / Ta)) / 2 (przyspieszenie ciągłe, najwyżej
 * `accel`), przelot vp, hamowanie lustrzane do zera na końcu (`stop`); krótki odcinek — niższy szczyt przy tym samym
 * przyspieszeniu. Bez `stop` (ostatni odcinek) wózek jedzie przelotem do końca.
 */
export function speedProfile(L, vmax, accel, stop) {
  const ramps = stop ? 2 : 1;
  let vp = vmax;
  // największe przyspieszenie rozbiegu vp · π / (2 Ta) = accel → Ta = π vp / (2 accel); droga rozbiegu Da = vp · Ta / 2
  let Ta = (Math.PI * vp) / (2 * accel);
  let Da = (vp * Ta) / 2;
  if (ramps * Da > L) {
    vp = Math.sqrt((4 * accel * L) / (ramps * Math.PI));
    Ta = (Math.PI * vp) / (2 * accel);
    Da = (vp * Ta) / 2;
  }
  const Tc = Math.max(0, L - ramps * Da) / Math.max(1e-6, vp);
  return { L, vp, Ta, Da, Tc, T: ramps * Ta + Tc, stop };
}

/** Droga i prędkość w chwili τ od początku odcinka: out.d, out.v. */
export function speedAt(p, tau, out) {
  if (tau <= 0) {
    out.d = 0;
    out.v = 0;
    return out;
  }
  if (tau < p.Ta) {
    const w = (Math.PI * tau) / p.Ta;
    out.d = (p.vp / 2) * (tau - (p.Ta / Math.PI) * Math.sin(w));
    out.v = (p.vp * (1 - Math.cos(w))) / 2;
    return out;
  }
  const t2 = tau - p.Ta;
  if (!p.stop || t2 < p.Tc) {
    out.d = Math.min(p.L, p.Da + p.vp * t2);
    out.v = out.d < p.L ? p.vp : 0;
    return out;
  }
  const t3 = Math.min(p.Ta, t2 - p.Tc);
  const w = (Math.PI * t3) / p.Ta;
  out.d = Math.min(p.L, p.Da + p.vp * p.Tc + (p.vp / 2) * (t3 + (p.Ta / Math.PI) * Math.sin(w)));
  out.v = (p.vp * (1 + Math.cos(w))) / 2;
  return out;
}

const _p = { x: 0, z: 0, h: 0 };
const _s = { d: 0, v: 0 };

/**
 * Rozkład przejazdu wózka z ramą `len` × `beam` po torze `track` ({ legs: [odcinek…], nodes: [{ x, z, kind }…] },
 * `nodes[i]` — obrotnica między odcinkami i oraz i + 1). Fazy: JAZDA (rozbieg, przelot, hamowanie do zera na
 * obrotnicy; ostatni odcinek bez hamowania — zanik) i OBRÓT (postój, obrót o kąt skrętu, postój). Czasy od wyjazdu
 * (τ = 0 — wózek stoi na początku toru); próbki pozy co `motion.sample` s — do szukania wolnych okien.
 */
export function planSled(track, len, beam, motion = SLED_MOTION) {
  const b = motion.bogie * len;
  const T90 = sledTurn90(len, motion);
  const legs = track.legs;
  const phases = [];
  let t = 0;
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const last = i === legs.length - 1;
    const prof = speedProfile(leg.len, motion.vmax, motion.accel, !last);
    phases.push({ kind: MOVE, t0: t, T: prof.T, leg, prof, last });
    t += prof.T;
    if (last) break;
    legPose(leg, leg.len, b, _p);
    const h0 = _p.h;
    legPose(legs[i + 1], 0, b, _p);
    const dh = wrapPi(_p.h - h0);
    if (Math.abs(dh) < 1e-4) continue;
    const Tr = (T90 * Math.abs(dh)) / (Math.PI / 2);
    const T = 2 * motion.dwell + Tr;
    phases.push({ kind: TURN, t0: t, T, x: leg.x1, z: leg.z1, h0, dh, Tr, dwell: motion.dwell, node: track.nodes ? track.nodes[i] : null });
    t += T;
  }
  const plan = {
    track, len, beam, b, phases, T: t, vmax: motion.vmax, fade: motion.fade, dt: motion.sample,
    hl: len / 2, hw: beam / 2, R: 0.5 * Math.hypot(len, beam), xs: null, zs: null, hs: null
  };
  const n = Math.floor(t / plan.dt) + 2;
  plan.xs = new Float64Array(n);
  plan.zs = new Float64Array(n);
  plan.hs = new Float64Array(n);
  const o = {};
  let hp = 0;
  for (let k = 0; k < n; k++) {
    sledPose(plan, Math.min(t, k * plan.dt), o);
    const h = k > 0 ? hp + wrapPi(o.h - hp) : o.h;
    plan.xs[k] = o.x;
    plan.zs[k] = o.z;
    plan.hs[k] = h;
    hp = h;
  }
  return plan;
}

/**
 * Poza wózka w chwili τ od wyjazdu: out.x, out.z, out.h (kurs), out.v (prędkość po torze), out.spin (obrót na
 * obrotnicy: prędkość kątowa / największa, ze znakiem skrętu; 0 w jeździe), out.fade (1 — widoczny, zanik na końcu
 * trasy), out.phase (indeks fazy), out.turning (stoi na obrotnicy).
 */
export function sledPose(plan, tau, out) {
  const ph = plan.phases;
  let i = 0;
  while (i + 1 < ph.length && tau >= ph[i + 1].t0) i++;
  const p = ph[i];
  out.phase = i;
  out.fade = 1;
  out.spin = 0;
  if (p.kind === TURN) {
    out.x = p.x;
    out.z = p.z;
    out.v = 0;
    out.turning = true;
    const u = tau - p.t0 - p.dwell;
    if (u <= 0) out.h = p.h0;
    else if (u >= p.Tr) out.h = p.h0 + p.dh;
    else {
      const w = (Math.PI * u) / p.Tr;
      out.h = p.h0 + (p.dh * (1 - Math.cos(w))) / 2;
      out.spin = Math.sign(p.dh) * Math.sin(w);
    }
    return out;
  }
  out.turning = false;
  speedAt(p.prof, tau - p.t0, _s);
  legPose(p.leg, _s.d, plan.b, out);
  out.v = _s.v;
  if (p.last) out.fade = Math.max(0, Math.min(1, (p.leg.len - _s.d) / plan.fade));
  return out;
}

/** Poza z próbek rozkładu (szybciej niż `sledPose`, do sprawdzania okien): out.x, out.z, out.h. */
export function sledSample(plan, tau, out) {
  return sampleAt(plan, tau, out);
}

function sampleAt(plan, tau, out) {
  const n = plan.xs.length;
  const f = Math.max(0, tau / plan.dt);
  const k = Math.min(n - 2, Math.floor(f));
  const t = Math.min(1, f - k);
  out.x = plan.xs[k] + (plan.xs[k + 1] - plan.xs[k]) * t;
  out.z = plan.zs[k] + (plan.zs[k + 1] - plan.zs[k]) * t;
  out.h = plan.hs[k] + (plan.hs[k + 1] - plan.hs[k]) * t;
  return out;
}

/** Czy prostokąty (środek, kurs, pół-długość, pół-szerokość) nachodzą na siebie — osie rozdzielające obu. */
export function rectsOverlap(ax, az, ah, ahl, ahw, bx, bz, bh, bhl, bhw) {
  const ac = Math.cos(ah);
  const as = Math.sin(ah);
  const bc = Math.cos(bh);
  const bs = Math.sin(bh);
  const dx = bx - ax;
  const dz = bz - az;
  // oś długości A, oś szerokości A, oś długości B, oś szerokości B
  const cAB = Math.abs(ac * bc + as * bs);       // |uA · uB| = |vA · vB|
  const sAB = Math.abs(ac * bs - as * bc);       // |uA · vB| = |vA · uB|
  if (Math.abs(dx * ac + dz * as) > ahl + bhl * cAB + bhw * sAB) return false;
  if (Math.abs(-dx * as + dz * ac) > ahw + bhl * sAB + bhw * cAB) return false;
  if (Math.abs(dx * bc + dz * bs) > bhl + ahl * cAB + ahw * sAB) return false;
  if (Math.abs(-dx * bs + dz * bc) > bhw + ahl * sAB + ahw * cAB) return false;
  return true;
}

const _a = { x: 0, z: 0, h: 0 };
const _b = { x: 0, z: 0, h: 0 };
/**
 * Czy przejazdy `a` (wyjazd w chwili ta0) i `b` (tb0) zbliżają się ramami na mniej niż `margin` w którejkolwiek
 * chwili wspólnego czasu. Próbki co krok rozkładu; daleko od siebie — przeskok o czas, w którym środki nie mogą się
 * zbliżyć na zasięg (obrót na obrotnicy nie rusza środka).
 */
export function sledsCollide(a, ta0, b, tb0, margin = SLED_MOTION.margin) {
  const t0 = Math.max(ta0, tb0);
  const t1 = Math.min(ta0 + a.T, tb0 + b.T);
  if (t1 < t0) return false;
  const dt = Math.min(a.dt, b.dt);
  const reach = a.R + b.R + margin;
  const close = (a.vmax + b.vmax) * dt;
  const m = margin / 2;
  let t = t0;
  for (;;) {
    sampleAt(a, t - ta0, _a);
    sampleAt(b, t - tb0, _b);
    const dx = _b.x - _a.x;
    const dz = _b.z - _a.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    let step = dt;
    if (d > reach) step = dt * Math.max(1, Math.floor((d - reach) / close));
    else if (rectsOverlap(_a.x, _a.z, _a.h, a.hl + m, a.hw + m, _b.x, _b.z, _b.h, b.hl + m, b.hw + m)) return true;
    if (t >= t1) return false;
    t = Math.min(t1, t + step);
  }
}

/**
 * Przejazdy (w toku i zarezerwowane — `t0` bywa w przyszłości) i kolejka próśb o wyjazd.
 *   `request(plan, t, data)` → prośba { departAt, tr } (departAt = Infinity, dopóki kolejka nie znajdzie okna);
 *   `update(t)` — szuka okien dla próśb po kolei (najwyżej `searchBudget` prób), znalezione okno = rezerwacja;
 *   `fits(plan, t)` — czy wyjazd w chwili t nie spotyka żadnego przejazdu; `depart(plan, t, data)` — wyjazd bez kolejki;
 *   `sweep(t, onDone)` — zdejmuje przejazdy zakończone; `pose(tr, t, out)` — poza w chwili t (przed wyjazdem: start).
 */
export function createSledTraffic(motion = SLED_MOTION) {
  const active = [];
  const queue = [];
  const fits = (plan, t) => {
    for (const tr of active) if (sledsCollide(plan, t, tr.plan, tr.t0, motion.margin)) return false;
    return true;
  };
  const depart = (plan, t, data = null) => {
    const tr = { plan, t0: t, data };
    active.push(tr);
    return tr;
  };
  return {
    active,
    queue,
    fits,
    depart,
    request(plan, t, data = null) {
      const req = { plan, data, cursor: t, departAt: Infinity, tr: null };
      queue.push(req);
      return req;
    },
    update(t, budget = motion.searchBudget) {
      while (queue.length && budget > 0) {
        const req = queue[0];
        if (req.cursor < t) req.cursor = t;
        budget--;
        if (fits(req.plan, req.cursor)) {
          req.departAt = req.cursor;
          req.tr = depart(req.plan, req.cursor, req.data);
          queue.shift();
        } else {
          req.cursor += motion.searchStep;
        }
      }
    },
    sweep(t, onDone) {
      for (let i = active.length - 1; i >= 0; i--) {
        const tr = active[i];
        if (t - tr.t0 < tr.plan.T) continue;
        active.splice(i, 1);
        if (onDone) onDone(tr);
      }
    },
    pose(tr, t, out) {
      return sledPose(tr.plan, t - tr.t0, out);
    }
  };
}
