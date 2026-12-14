// Demo „okręt na szkielecie z płytami” — CIAŁO SILNIKA GRY ze szkieletu (wariant c próby `.tmp/szkielet-fizyka/`):
// sztywne ciało 6DoF + odkształcenie tylko w obszarze aktywnym (solver lokalny `DestructorBeams3D`), rozpady
// `processSplits`. Kod gry tylko importowany (bez zmian): `packBeamStructure` → `createBody(…, { planar: false })`.
//
// W polu `ix` węzła silnika siedzi indeks węzła szkieletu — tożsamość węzła przez rozpady (silnik nie używa kratownicy
// w solverze ani w rozpadach). Dwie łaty TYLKO dla ciał szkieletu (`body.szkielet`), jak w próbie: okno trafienia
// `_impactNodes` (siatka ix/iy/iz kratownicy) → pełny przegląd (ta sama ścieżka co „okno większe niż kadłub”), indeks
// kratownicy `_latticeIndex` → pusty. Ciała z siatki (gdyby były) liczą się jak dotąd.
//
// RAMA M: układ spoczynkowy szkieletu (P0 = węzły względem środka masy) przypięty do ciała GŁÓWNEGO (`bodies[0]`).
// Świat = pos₀ + R₀ · (p + sh₀), gdzie sh₀ — przesunięcie magazynu ciała głównego po rozpadach (`_shiftStore`
// przesuwa ox / x razem; sh = ox − P0 dla dowolnego węzła ciała). Obraz płyt i szkieletu żyje w ramie M — w spoczynku
// i przy ruchu sztywnym okrętu nic się nie wysyła na GPU.
import { createBeamConfig, DestructorBeams3D as D } from '../../game/destructorBeams3D.js';
import { packBeamStructure } from '../../game/beamStore3D.js';
import { computeStoreInertia } from '../../game/beamBody3D.js';
import { beamConnectivityScratch, findBeamBridgesStore } from '../../game/beamConnectivity3D.js';
import { activateNode, activeRegion } from '../../game/beamActiveRegion3D.js';
import { PRAWA, RODZAJ } from './szkielet.js';

export const CS = 15;   // komórka gry [j.] — progi silnika w j/s (próg aktywności 0,4·cs) jak w grze

const jestSzkielet = (b) => !!b.szkielet || !!(b.dims && b.dims.x === 1 && b.dims.y === 1 && b.dims.z === 1);
if (!D.__szkieletLata) {
  D.__szkieletLata = true;
  const _impactNodes0 = D._impactNodes;
  D._impactNodes = function (body, l, reach) { return jestSzkielet(body) ? -1 : _impactNodes0.call(this, body, l, reach); };
  const _latticeIndex0 = D._latticeIndex;
  D._latticeIndex = function (body) {
    if (!jestSzkielet(body)) return _latticeIndex0.call(this, body);
    const idx = body._lattice;
    if (idx && idx.store === body.nodeStore && idx.beamStore === body.beamStore) return idx;
    const e = body.beamStore, frames = [];
    for (let bi = 0; bi < e.count; bi++) if (e.type[bi] === 2) frames.push(bi);
    return (body._lattice = { store: body.nodeStore, beamStore: e, cells: new Int32Array(1).fill(-1), frames });
  };
  // AGENT: kadłub gry kasuje węzeł, któremu zostało ≤ 22% belek (dziura w poszyciu z siatki). W szkielecie węzeł
  // to koniec belki konstrukcji — zostaje jako wiszący koniec (polecenie: „węzły nie giną”, nic nie znika); odpada
  // dopiero z rozpadem (`processSplits`: ciało z ≥ splitMinNodes węzłów).
  // AGENT: wyrównanie środka (`_recentre`) przesuwa wszystkie węzły w układzie ciała i `body.pos` o ten sam wektor —
  // świat bez zmian, ale rama liczona z `body.pos` skakała (kamera dema drżała, wszystkie płyty przeliczały się
  // naraz). Ciało szkieletu sumuje przesunięcia w `body._rec` (układ ciała); rama M je odejmuje (`liczRame`).
  const _rec0 = D._recentre;
  D._recentre = function (body) {
    if (!jestSzkielet(body)) return _rec0.call(this, body);
    const s = body.nodeStore;
    let i = 0;
    while (i < s.count && !s.active[i]) i++;
    if (i >= s.count) return _rec0.call(this, body);
    const x0 = s.x[i], y0 = s.y[i], z0 = s.z[i];
    const r = _rec0.call(this, body);
    const rec = body._rec || (body._rec = new Float64Array(3));
    rec[0] += x0 - s.x[i]; rec[1] += y0 - s.y[i]; rec[2] += z0 - s.z[i];
    return r;
  };
  // AGENT: odłam z rozpadu (`_spawnWreck`) dostaje pola dema OD RAZU, w tej samej kolejności co ciało startowe
  // (`ModelSilnik`: szkielet, _mapaBelek, _rec) — inaczej każdy odłam miał inny kształt obiektu zależnie od tego, która
  // łata pierwsza dopisała pole, a V8 przy każdym nowym kształcie wyrzucał skompilowany kod gorących funkcji dema
  // (krok pierwszego rozpadu Iron Skulla: ~30 ms deoptymalizacji, 12-09). Zachowanie bez zmian (pola puste).
  const _onWreck0 = D.onWreck;
  D.onWreck = function (parent, wreck) {
    if (jestSzkielet(wreck)) {
      if (wreck.szkielet === undefined) wreck.szkielet = true;
      if (wreck._mapaBelek === undefined) wreck._mapaBelek = null;
      if (wreck._rec === undefined) wreck._rec = new Float64Array(3);
    }
    if (_onWreck0) _onWreck0.call(this, parent, wreck);
  };
  const _around0 = D._refreshIntegrityAround, _whole0 = D._refreshNodeIntegrity;
  D._refreshIntegrityAround = function (body, list) { if (jestSzkielet(body)) return; return _around0.call(this, body, list); };
  D._refreshNodeIntegrity = function (body) {
    if (!jestSzkielet(body)) return _whole0.call(this, body);
    const e = body.beamStore; let live = 0;
    for (let bi = 0; bi < e.count; bi++) if (!e.broken[bi]) live++;
    body.liveBeams = live;
  };
}

/** Konfiguracja silnika jak w grze (HullBodies.init), bez płaskości: węzły szkieletu żyją w 3D. */
export function konfiguracjaGry() {
  const cfg = createBeamConfig(CS);
  Object.assign(cfg, {
    planar: false, localSolver: true, activeMotionThreshold: 0.4 * CS, activeSettleFrames: 4,
    crushStrength: 300000, contactV2: true, pinYieldMul: 28, crushTravelMul: 1, friction: 0.35, pinBreakCells: 1,
    crushRestSpeed3D: 40, globalBreakMul: 0.6, maxContacts: 384, maxWrecks: 400, splitMaxFragments: 20,
    heatGain: 0, splitMinNodes: 2,
    // AGENT: próba 5 — odskok odłamu silnika (0,5 · komórka) łamie zachowanie pędu; części rozjeżdżają się z pędu fizyki
    wreckOutwardKick: 0
  });
  return cfg;
}

const _o = [0, 0, 0];

export class ModelSilnik {
  /**
   * @param sz     szkielet (`szkieletZJson`)
   * @param masy   masy węzłów (Float64Array n)
   */
  constructor(sz, masy, { cfg = konfiguracjaGry(), hpNaMase = 4.1, com = null, wytrz = 1 } = {}) {
    const n = sz.n;
    this.sz = sz; this.n = n;
    if (D.config !== cfg) D.init(cfg);
    this.D = D;
    let cx = 0, cy = 0, cz = 0, M = 0;
    for (let i = 0; i < n; i++) { const m = masy[i]; cx += sz.pos[i * 3] * m; cy += sz.pos[i * 3 + 1] * m; cz += sz.pos[i * 3 + 2] * m; M += m; }
    cx /= M; cy /= M; cz /= M;
    if (com) { cx = com[0]; cy = com[1]; cz = com[2]; }   // rama P0 wymuszona (wspólna z obrazem płyt)
    this.M = M;
    this.com = [cx, cy, cz];                    // środek masy w układzie modelu (P0 = model − com)
    this.masy = Float64Array.from(masy);
    this.P0 = new Float64Array(3 * n);
    for (let i = 0; i < n; i++) { this.P0[i * 3] = sz.pos[i * 3] - cx; this.P0[i * 3 + 1] = sz.pos[i * 3 + 1] - cy; this.P0[i * 3 + 2] = sz.pos[i * 3 + 2] - cz; }
    const nodes = [];
    for (let i = 0; i < n; i++) {
      const x = this.P0[i * 3], y = this.P0[i * 3 + 1], z = this.P0[i * 3 + 2];
      nodes.push({ x, y, z, ox: x, oy: y, oz: z, px: x, py: y, pz: z, vx: 0, vy: 0, vz: 0, mass: masy[i], invMass: 1 / masy[i],
        hp: hpNaMase * masy[i], maxHp: hpNaMase * masy[i], coverage: 1, r: 0.6, g: 0.6, b: 0.6, ix: i, iy: 0, iz: 0, depth: 0,
        beamCount: 0, localBeamCount: 0, platingCount: 0, active: true, surface: true });
    }
    const m = sz.a.length;
    const beams = [];
    for (let e = 0; e < m; e++) {
      const a = sz.a[e], b = sz.b[e], pr = PRAWA[sz.klasa[e]];
      const dx = this.P0[b * 3] - this.P0[a * 3], dy = this.P0[b * 3 + 1] - this.P0[a * 3 + 1], dz = this.P0[b * 3 + 2] - this.P0[a * 3 + 2];
      const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
      // wytrz — twardość okrętu (rejestr `modele.js`): granica plastyczności i zerwania belek
      beams.push({ a, b, rest: L, restBase: L, stiffness: pr.stiffness, deform: pr.deform * wytrz, break: pr.break * wytrz, strain: 0, fatigue: 0,
        type: RODZAJ[sz.klasa[e]], broken: false, restBridge: false });
      nodes[a].beamCount++; nodes[b].beamCount++;
    }
    const packed = packBeamStructure(nodes, beams);
    const br = findBeamBridgesStore(packed.nodeStore, packed.beamStore, beamConnectivityScratch(n, m));
    for (let e = 0; e < m; e++) packed.beamStore.restBridge[e] = br[e];
    const info = computeStoreInertia(packed.nodeStore, CS);
    let R = 0;
    for (let i = 0; i < n; i++) R = Math.max(R, Math.hypot(this.P0[i * 3], this.P0[i * 3 + 1], this.P0[i * 3 + 2]));
    const structure = { nodeStore: packed.nodeStore, beamStore: packed.beamStore, cellSize: CS, dims: { x: 1, y: 1, z: 1 },
      latticeMin: { x: 0, y: 0, z: 0 }, mass: info.mass, invInertia: info.invInertia, radius: R + CS, skin: null };
    this.body = D.createBody(structure, { planar: false, name: 'bellator-szkielet' });
    this.body.szkielet = true;
    this.body._mapaBelek = null;
    this.body._rec = new Float64Array(3);
    this.bodies = [this.body];
    // mapa belek magazynu → belki szkieletu od razu (świeże ciało: ta sama kolejność — sprawdzone); bez tego pierwszy
    // stan belek po pierwszym styku budował ją przez Map (Atlas: 15 tys. wpisów, 6–7 ms w jednym kroku)
    {
      const e = this.body.beamStore, s = this.body.nodeStore, idxs = new Int32Array(e.count);
      let zgodna = e.count === m;
      for (let q = 0; q < e.count && zgodna; q++) {
        const ka = s.ix[e.a[q]], kb = s.ix[e.b[q]];
        if (!((ka === sz.a[q] && kb === sz.b[q]) || (ka === sz.b[q] && kb === sz.a[q]))) zgodna = false;
        idxs[q] = q;
      }
      if (zgodna) this.body._mapaBelek = { e, s, n: e.count, idxs };
    }
    // klucz pary końców → indeks belki szkieletu (stan belek po rozpadach, gdy odłam ma własny magazyn belek)
    this._kluczBelki = new Map();
    for (let e = 0; e < m; e++) { const a = sz.a[e], b = sz.b[e]; this._kluczBelki.set(a < b ? a * 65536 + b : b * 65536 + a, e); }
    this._gdzieB = new Int32Array(n); this._gdzieI = new Int32Array(n);
    // AGENT: pola leniwe od razu (stały kształt obiektu — bez deoptymalizacji gorących funkcji)
    this._dt = 1 / 60; this._werMapy = 0; this.wersjaCial = 0;
    this._mapa();
    this.czasMs = 0; this.kroki = 0; this.czasOstMs = 0;
    // rama M: świat = pos + R (p + sh); o = pos + R sh — położenie początku ramy w świecie (ciągłe, bez skoków wyrównania)
    this.ramaM = { pos: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1], sh: [0, 0, 0], o: [0, 0, 0] };
    this.liczRame();
  }

  _wer() { let s = this.bodies.length * 1000003; for (const b of this.bodies) s += b.activeNodes + (b.nodeStore.count << 12) + (b.dead ? 7 : 0); return s; }
  _mapa() {
    this._gdzieB.fill(-1);
    for (let bi = 0; bi < this.bodies.length; bi++) {
      const b = this.bodies[bi];
      if (b.dead) continue;
      const s = b.nodeStore;
      for (let i = 0; i < s.count; i++) if (s.active[i]) { this._gdzieB[s.ix[i]] = bi; this._gdzieI[s.ix[i]] = i; }
    }
    this._werMapy = this._wer();
    this.wersjaCial = (this.wersjaCial || 0) + 1;
  }
  _odswiez() { if (this._wer() !== this._werMapy) this._mapa(); }

  /** Pozycja węzła szkieletu k w świecie (NaN — węzeł zniszczony). */
  swiat(k, o) {
    const bi = this._gdzieB[k];
    if (bi < 0) { o[0] = o[1] = o[2] = NaN; return o; }
    const b = this.bodies[bi], s = b.nodeStore, i = this._gdzieI[k], r = D._refreshRot(b);
    const x = s.x[i], y = s.y[i], z = s.z[i];
    o[0] = b.pos.x + r[0] * x + r[1] * y + r[2] * z;
    o[1] = b.pos.y + r[3] * x + r[4] * y + r[5] * z;
    o[2] = b.pos.z + r[6] * x + r[7] * y + r[8] * z;
    return o;
  }
  cialo(k) { const bi = this._gdzieB[k]; return bi < 0 ? null : this.bodies[bi]; }
  indeksCiala(k) { return this._gdzieB[k]; }
  invMass(k) { const bi = this._gdzieB[k]; if (bi < 0) return 0; return this.bodies[bi].nodeStore.invMass[this._gdzieI[k]]; }
  rot(k) { const bi = this._gdzieB[k]; return D._refreshRot(this.bodies[bi < 0 ? 0 : bi]); }

  /** Poprawka pozycji z kontaktu (świat) → układ ciała; węzeł rusza dalej z tą prędkością (jak zgniot silnika). */
  popraw(k, dx, dy, dz) {
    const bi = this._gdzieB[k]; if (bi < 0) return;
    const b = this.bodies[bi], s = b.nodeStore, i = this._gdzieI[k], r = D._refreshRot(b), dt = this._dt || 1 / 60;
    const lx = r[0] * dx + r[3] * dy + r[6] * dz, ly = r[1] * dx + r[4] * dy + r[7] * dz, lz = r[2] * dx + r[5] * dy + r[8] * dz;
    s.x[i] += lx; s.y[i] += ly; s.z[i] += lz;
    s.vx[i] += lx / dt; s.vy[i] += ly / dt; s.vz[i] += lz / dt;
    activateNode(b, i);
    b._hashTick = -1;
  }

  /** Przesunięcie węzła (świat) BEZ prędkości — zgniot plastyczny (styk okręt ↔ okręt: pęd niesie tylko impuls ciał). */
  przesunWezel(k, dx, dy, dz) {
    const bi = this._gdzieB[k]; if (bi < 0) return;
    const b = this.bodies[bi], s = b.nodeStore, i = this._gdzieI[k], r = D._refreshRot(b);
    s.x[i] += r[0] * dx + r[3] * dy + r[6] * dz; s.y[i] += r[1] * dx + r[4] * dy + r[7] * dz; s.z[i] += r[2] * dx + r[5] * dy + r[8] * dz;
    activateNode(b, i);
    b._hashTick = -1;
  }

  /** Pchnięcie prędkości węzła (świat, j/s) — broń: wgniecenie niesie solver belek w następnych krokach. */
  pchnij(k, vx, vy, vz) {
    const bi = this._gdzieB[k]; if (bi < 0) return;
    const b = this.bodies[bi], s = b.nodeStore, i = this._gdzieI[k], r = D._refreshRot(b);
    if (!(s.invMass[i] > 0)) return;
    s.vx[i] += r[0] * vx + r[3] * vy + r[6] * vz;
    s.vy[i] += r[1] * vx + r[4] * vy + r[7] * vz;
    s.vz[i] += r[2] * vx + r[5] * vy + r[8] * vz;
    activateNode(b, i);
    b._hashTick = -1;
  }

  /** Impuls sztywny na ciało węzła k w punkcie świata (zachowanie pędu: pęd pocisku → ciało). */
  impuls(k, wx, wy, wz, jx, jy, jz) {
    const bi = this._gdzieB[k]; if (bi < 0) return;
    const b = this.bodies[bi];
    if (b.static || b.anchored) return;
    D._applyImpulse(b, wx - b.pos.x, wy - b.pos.y, wz - b.pos.z, jx, jy, jz, 1 / b.mass);
    D.wake(b, D.config.wakeHoldFrames);
  }

  krok(dt, kontakty = null) {
    this._dt = dt;
    const t0 = performance.now();
    // kolejka rozpadów silnika jest wspólna dla wszystkich modeli — `processSplits(bodies)` dopisuje odłamy do listy,
    // z którą go wołamy: tu tylko własne ciała, cudze czekają na krok swojego modelu
    const q = D.splitQueue;
    let obce = null;
    if (q.length) {
      for (let i = q.length - 1; i >= 0; i--) if (!this.bodies.includes(q[i])) { (obce || (obce = [])).push(q[i]); q.splice(i, 1); }
    }
    D.integrate(dt, this.bodies);
    D.update(dt, this.bodies);
    // AGENT: ROZPAD W KAŻDYM MODELU (12-10): `D.update` przetwarza kolejkę rozpadów co `splitCheckInterval` tików WSPÓLNEGO
    // licznika `D._tick`, a każdy model woła `update` osobno — przy dwóch modelach (gracz + kukła) cel trafiał zawsze na
    // nieparzyste tiki i nie dzielił się nigdy (taran 1500 j/s: 76% belek zerwanych, a jedno ciało). Licznik własnych kroków.
    if (D.splitQueue.length && (this.kroki + 1) % Math.max(1, D.config.splitCheckInterval | 0) === 0) D.processSplits(this.bodies);
    if (obce) for (const b of obce) if (!D.splitQueue.includes(b)) D.splitQueue.push(b);
    this._odswiez();
    if (kontakty) kontakty(this, dt);
    this._odswiez();
    this.liczRame();
    this.czasOstMs = performance.now() - t0;
    this.czasMs += this.czasOstMs;
    this.kroki++;
  }

  /** Rama M: pozycja i obrót ciała głównego + przesunięcie magazynu (sh = ox − P0 pierwszego żywego węzła). */
  liczRame() {
    const b = this.bodies[0], R = D._refreshRot(b), r = this.ramaM;
    r.pos[0] = b.pos.x; r.pos[1] = b.pos.y; r.pos[2] = b.pos.z;
    for (let q = 0; q < 9; q++) r.R[q] = R[q];
    const s = b.nodeStore, rec = b._rec;
    for (let i = 0; i < s.count; i++) {
      if (!s.active[i]) continue;
      const k = s.ix[i];
      r.sh[0] = s.ox[i] - this.P0[k * 3]; r.sh[1] = s.oy[i] - this.P0[k * 3 + 1]; r.sh[2] = s.oz[i] - this.P0[k * 3 + 2];
      if (rec) { r.sh[0] -= rec[0]; r.sh[1] -= rec[1]; r.sh[2] -= rec[2]; }
      break;
    }
    const h = r.sh;
    r.o[0] = r.pos[0] + R[0] * h[0] + R[1] * h[1] + R[2] * h[2];
    r.o[1] = r.pos[1] + R[3] * h[0] + R[4] * h[1] + R[5] * h[2];
    r.o[2] = r.pos[2] + R[6] * h[0] + R[7] * h[1] + R[8] * h[2];
    return r;
  }

  /** Świat → rama M (punkt). */
  doRamy(x, y, z, o) {
    const r = this.ramaM, R = r.R;
    const dx = x - r.pos[0], dy = y - r.pos[1], dz = z - r.pos[2];
    o[0] = R[0] * dx + R[3] * dy + R[6] * dz - r.sh[0];
    o[1] = R[1] * dx + R[4] * dy + R[7] * dz - r.sh[1];
    o[2] = R[2] * dx + R[5] * dy + R[8] * dz - r.sh[2];
    return o;
  }
  /**
   * `doRamy` / `zRamy` z punktem w tablicy `a` od indeksu `i` — gorące pętle walki: wywołanie niewklejone przez kompilator
   * pakuje każdy argument-liczbę na stercie.
   */
  doRamyT(a, i, o) {
    const r = this.ramaM, R = r.R;
    const dx = a[i] - r.pos[0], dy = a[i + 1] - r.pos[1], dz = a[i + 2] - r.pos[2];
    o[0] = R[0] * dx + R[3] * dy + R[6] * dz - r.sh[0];
    o[1] = R[1] * dx + R[4] * dy + R[7] * dz - r.sh[1];
    o[2] = R[2] * dx + R[5] * dy + R[8] * dz - r.sh[2];
    return o;
  }
  zRamyT(a, i, o) {
    const r = this.ramaM, R = r.R;
    const lx = a[i] + r.sh[0], ly = a[i + 1] + r.sh[1], lz = a[i + 2] + r.sh[2];
    o[0] = r.pos[0] + R[0] * lx + R[1] * ly + R[2] * lz;
    o[1] = r.pos[1] + R[3] * lx + R[4] * ly + R[5] * lz;
    o[2] = r.pos[2] + R[6] * lx + R[7] * ly + R[8] * lz;
    return o;
  }
  /** Rama M → świat (punkt). */
  zRamy(x, y, z, o) {
    const r = this.ramaM, R = r.R;
    const lx = x + r.sh[0], ly = y + r.sh[1], lz = z + r.sh[2];
    o[0] = r.pos[0] + R[0] * lx + R[1] * ly + R[2] * lz;
    o[1] = r.pos[1] + R[3] * lx + R[4] * ly + R[5] * lz;
    o[2] = r.pos[2] + R[6] * lx + R[7] * ly + R[8] * lz;
    return o;
  }

  /**
   * Pozycje wszystkich węzłów w RAMIE M (Float64Array 3n; NaN — węzeł zniszczony). Węzły ciała głównego — prosto
   * z magazynu (x − sh), odłamów — przez świat. Zwraca największe przemieszczenie węzła ciała głównego od spoczynku.
   */
  pozycjeWRamie(out) {
    const r = this.ramaM, P0 = this.P0;
    let dmax = 0;
    for (let k = 0; k < this.n; k++) {
      const bi = this._gdzieB[k];
      if (bi < 0) { out[k * 3] = out[k * 3 + 1] = out[k * 3 + 2] = NaN; continue; }
      if (bi === 0) {
        const s = this.bodies[0].nodeStore, i = this._gdzieI[k];
        const x = s.x[i] - r.sh[0], y = s.y[i] - r.sh[1], z = s.z[i] - r.sh[2];
        out[k * 3] = x; out[k * 3 + 1] = y; out[k * 3 + 2] = z;
        const dx = x - P0[k * 3], dy = y - P0[k * 3 + 1], dz = z - P0[k * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > dmax) dmax = d2;
      } else {
        this.swiat(k, _o);
        this.doRamy(_o[0], _o[1], _o[2], _o);
        out[k * 3] = _o[0]; out[k * 3 + 1] = _o[1]; out[k * 3 + 2] = _o[2];
      }
    }
    return Math.sqrt(dmax);
  }

  /** Prędkość węzła w świecie (sztywny ruch ciała + własny ruch węzła). */
  predkosc(k, o) {
    const bi = this._gdzieB[k];
    if (bi < 0) { o[0] = o[1] = o[2] = 0; return o; }
    const b = this.bodies[bi], s = b.nodeStore, i = this._gdzieI[k], r = D._refreshRot(b);
    const lx = s.x[i], ly = s.y[i], lz = s.z[i];
    const rx = r[0] * lx + r[1] * ly + r[2] * lz, ry = r[3] * lx + r[4] * ly + r[5] * lz, rz = r[6] * lx + r[7] * ly + r[8] * lz;
    const w = b.angVel;
    o[0] = b.vel.x + w.y * rz - w.z * ry + r[0] * s.vx[i] + r[1] * s.vy[i] + r[2] * s.vz[i];
    o[1] = b.vel.y + w.z * rx - w.x * rz + r[3] * s.vx[i] + r[4] * s.vy[i] + r[5] * s.vz[i];
    o[2] = b.vel.z + w.x * ry - w.y * rx + r[6] * s.vx[i] + r[7] * s.vy[i] + r[8] * s.vz[i];
    return o;
  }

  ped() {
    let px = 0, py = 0, pz = 0;
    for (const b of this.bodies) {
      if (b.dead) continue;
      const s = b.nodeStore, r = D._refreshRot(b);
      let lx = 0, ly = 0, lz = 0;
      for (let i = 0; i < s.count; i++) if (s.active[i]) { lx += s.mass[i] * s.vx[i]; ly += s.mass[i] * s.vy[i]; lz += s.mass[i] * s.vz[i]; }
      px += b.mass * b.vel.x + r[0] * lx + r[1] * ly + r[2] * lz;
      py += b.mass * b.vel.y + r[3] * lx + r[4] * ly + r[5] * lz;
      pz += b.mass * b.vel.z + r[6] * lx + r[7] * ly + r[8] * lz;
    }
    return [px, py, pz];
  }

  /**
   * Stan belek po indeksie belki szkieletu: zerw (1 — zerwana albo koniec zniszczony), plast (|rest − restBase| /
   * restBase — trwałe odkształcenie). Wypełnia podane tablice (bez alokacji poza pierwszym wywołaniem).
   */
  stanBelek(zerw, plast) {
    zerw.fill(1); plast.fill(0);
    for (const b of this.bodies) {
      if (b.dead) continue;
      const s = b.nodeStore, e = b.beamStore;
      const idxs = this._mapaBelekCiala(b).idxs;
      for (let q = 0; q < e.count; q++) {
        if (e.broken[q]) continue;
        const ia = e.a[q], ib = e.b[q];
        if (!s.active[ia] || !s.active[ib]) continue;
        const idx = idxs[q];
        if (idx < 0) continue;
        zerw[idx] = 0;
        const rb = e.restBase[q];
        plast[idx] = rb > 0 ? Math.abs(e.rest[q] - rb) / rb : 0;
      }
    }
  }

  /** Mapa belka magazynu → belka szkieletu ciała b: raz na magazyn (końce belki nie zmieniają tożsamości węzłów). */
  _mapaBelekCiala(b) {
    const s = b.nodeStore, e = b.beamStore, klucz = this._kluczBelki;
    let mapa = b._mapaBelek;
    if (!mapa || mapa.e !== e || mapa.s !== s || mapa.n !== e.count) {
      const idxs = new Int32Array(e.count);
      for (let q = 0; q < e.count; q++) {
        const ka = s.ix[e.a[q]], kb = s.ix[e.b[q]];
        const v = klucz.get(ka < kb ? ka * 65536 + kb : kb * 65536 + ka);
        idxs[q] = v === undefined ? -1 : v;
      }
      mapa = b._mapaBelek = { e, s, n: e.count, idxs };
    }
    return mapa;
  }

  /**
   * Zerwanie belek szkieletu (indeksy szkieletu) — broń (12-09: „co widać, to trzyma”): belka magazynu zerwana, węzły
   * końców aktywne, ciało w kolejce rozpadów silnika (gdy przekrój zostaje bez belek — `processSplits` dzieli okręt).
   * Zwraca liczbę zerwanych.
   */
  zerwijBelki(lista) {
    if (!lista.length) return 0;
    const chce = new Set(lista);
    let razem = 0;
    for (const b of this.bodies) {
      if (b.dead) continue;
      const e = b.beamStore, idxs = this._mapaBelekCiala(b).idxs;
      let broke = 0;
      for (let q = 0; q < e.count; q++) {
        if (e.broken[q] || !chce.has(idxs[q])) continue;
        e.broken[q] = 1; broke++;
        activateNode(b, e.a[q]); activateNode(b, e.b[q]);
      }
      if (!broke) continue;
      b.liveBeams = Math.max(0, (b.liveBeams || 0) - broke);
      b.structureDirty = true; b.meshDirty = true; b._hashTick = -1;
      D.wake(b, D.config.wakeHoldFrames);
      if (!b.noSplit && !D.splitQueue.includes(b)) D.splitQueue.push(b);
      razem += broke;
    }
    return razem;
  }

  /**
   * Zerwanie belek z MASKI (`maska[e]` = 1 — belka szkieletu e do zerwania) — jak `zerwijBelki`, bez alokacji (impulsy
   * wnętrzności okrętu w kroku: urwane stanowisko, fala wybuchu reaktora). Zwraca liczbę zerwanych.
   */
  zerwijBelkiMaska(maska) {
    let razem = 0;
    const B = this.bodies;
    for (let i = 0; i < B.length; i++) {
      const b = B[i];
      if (b.dead) continue;
      const e = b.beamStore, idxs = this._mapaBelekCiala(b).idxs;
      let broke = 0;
      for (let q = 0; q < e.count; q++) {
        const k = idxs[q];
        if (e.broken[q] || k < 0 || !maska[k]) continue;
        e.broken[q] = 1; broke++;
        activateNode(b, e.a[q]); activateNode(b, e.b[q]);
      }
      if (!broke) continue;
      b.liveBeams = Math.max(0, (b.liveBeams || 0) - broke);
      b.structureDirty = true; b.meshDirty = true; b._hashTick = -1;
      D.wake(b, D.config.wakeHoldFrames);
      if (!b.noSplit && !D.splitQueue.includes(b)) D.splitQueue.push(b);
      razem += broke;
    }
    return razem;
  }

  czesci() { return this.bodies.filter((b) => !b.dead && b.activeNodes > 0); }
  /** Węzły w obszarze aktywnym wszystkich ciał (miara pracy solvera). */
  aktywne() { let s = 0; for (const b of this.bodies) if (!b.dead) s += activeRegion(b).list.length; return s; }
}
