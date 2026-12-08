// src/3d/warp/kilwater/kilwaterJednostek.js — KILWATER JEDNOSTEK (przyloty i odloty NPC i flot) w grze — etap B wdrożenia
// dema `dema/warp-kilwater-gemini` (scena 2 „Przyloty i odloty obok”: przyloty.js — UnitTraffic._gemini / _settle /
// _overtake / _placePlane / _commitBatch; docs/WARP-KILWATER-wdrozenie.md § 3.4, 3.6, 6, 7.3). Wzory, stałe i barwy bez
// zmian; nastawy jak w demie oglądanym przez użytkownika (szerokość 0,5, narastanie od źródła z końcem w ośrodku,
// zakończenie „Osiadanie”, piraci na czerwono, ładowanie 1 + 2 + 4 i kop „refrakcja do wewnątrz” — wspólne z graczem).
//
// DANE TYLKO Z GRY: oś przylotu i odlotu z rejestru ruchu warpa gry (`warpTraffic` — rekordy WARP_* strumienia rozkazów,
// w workerze lustro bloku `warp`: tAppear / tBrake / tStop / brake / coast / v0 / vExit / rushDist / ex / ey / slide /
// pirate; odlot t0 / charge / tDive / tGone / cx / cy / vEnd), poza okrętu z WarpNurt (entityPose — gracz: poza renderu,
// NPC: x / y encji, w workerze poza renderu z migawki), widoczność `dress.swVis` (mgła wojny, maskowanie — ta sama co
// reszta wyglądu przylotu: ukryta — bez tafli, częściowo — × widoczność). Oś czytana z ŻYWEGO rekordu do WARP_END (gra
// zmienia ją po WARP_BEGIN: warp-in piratów dostaje hamowanie w chwili wyjścia — setArrivalMovingBrake, wymiary kadłuba
// przy attach), po nim — kopia ostatnich pól (lustro w workerze używa slotu ponownie); jednostka żyje po WARP_END do końca
// osiadania / zaniku klina. Rekord skończony przed hamowaniem przylotu / przed nurkowaniem odlotu (okręt zniknął z gry,
// warpClear) — jednostka znika od razu.
// Środek okrętu wzoru: środek kadłuba − 0,4625 k wzdłuż kursu (dziób kadłuba na +L / 2 — w demie z wymiarów modelu),
// k = długość kadłuba / 5,035.
// RYSUNEK: partia (kilwaterTSL.js: createUnitWakeBatch — jeden rysunek, slot na jednostkę) w passie Core3D `kilwater`
// (kopia tła), LOD z długości kadłuba na ekranie (UNIT_LOD dema: ≥ 40 px — gradient z trzech próbek na treści, mniej —
// z pochodnych ekranu, < 4 px — bez tafli) i najwyżej `fullMax` slotów z pełnym gradientem (największe na ekranie; preset
// grafiki — ciężki przypadek z notatki: kilkanaście dużych klinów w zbliżeniu), tafla poza kadrem — bez slotu.
// REFRAKCJA: przesunięcie UV × refrK = k · zoom · 48 / szerokość bufora — w kadrze sceny 2 dema (48 j. wzoru Atlasa na
// szerokość) dokładnie demo (k / kAtlasa), przy innym zoomie proporcjonalnie do obrazu klina na ekranie.

import { KILWATER_PLANE_LAYER } from '../../core3d.js';
import { createUnitWakeBatch, packUnitSlot, newUnitWakeParams, UNIT_STRIDE, UNIT_BATCH_CAP } from './kilwaterTSL.js';
import {
  KSZTALT, IMPLOZJA, growEndOf, growSoftOf, overFrontOf, overSoftOf, overSpreadOf, surgeNarrowOf, chargeFxWeights,
  kickFxWeights, LAGODNA, ending, settleState, gentleFade
} from './ksztalt.js';
import { sampleWarpRush } from '../../../game/warpDrive.js';
import { WARP_SW } from '../warpSW.js';

/** Strojenie kilwatera jednostki (przyloty.js dema: SCENE2 — ścieśnienie, rozchylenie, ogon, czoło, zanik po zniknięciu). */
export const UNIT_WAKE = Object.freeze({
  squeeze: 10,
  openTime: WARP_SW.kickTime,
  overOpen: 0.4,
  tail: 40,
  front: 32,
  fadeAfterGone: 0.6,
  refFrame: 48           // kadr sceny 2 dema [j. wzoru Atlasa na szerokość] — odniesienie refrakcji
});
/** LOD tafli jednostki [px bufora długości kadłuba] (przyloty.js dema: UNIT_LOD). */
export const UNIT_LOD = Object.freeze({ full: 40, min: 4 });

const GEMINI_BOW = 2.98, GEMINI_LEN = 2.98 + 2.055;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth01 = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

const ARR_KEYS = ['tAppear', 'tBrake', 'tStop', 'tEnd', 'brake', 'coast', 'v0', 'vExit', 'rushDist', 'hullLength', 'hullWidth', 'angle', 'x', 'y'];
const DEP_KEYS = ['t0', 'charge', 'tDive', 'tGone', 'tEnd', 'cx', 'cy', 'vEnd', 'hullLength', 'hullWidth', 'angle', 'x', 'y'];

export class KilwaterJednostek {
  constructor() {
    this.units = new Map();          // id rekordu → jednostka
    this.list = [];                  // żywe jednostki (pętle klatki bez iteratorów Map — bez alokacji)
    this._free = [];
    this.batch = null;
    this.visible = false;
    this.fullMax = 8;                // slotów z pełnym gradientem (preset grafiki — KilwaterGracza.setLod)
    this.lodStats = { full: 0, cheap: 0, skip: 0, cull: 0, hidden: 0 };
    this._items = [];
    this._order = [];
    this._pose = { x: 0, y: 0 };
    this.lastT = NaN;
  }

  attach(scene, backdrop) {
    if (this.batch || !scene || !backdrop) return this;
    this.batch = createUnitWakeBatch(backdrop);
    this.batch.mesh.layers.set(KILWATER_PLANE_LAYER);
    scene.add(this.batch.mesh);
    return this;
  }

  /** Siatki do rozgrzewki (partia z ≥ 2 instancjami — jak w biegu). */
  warmupMeshes() {
    if (!this.batch) return [];
    this.batch.geo.instanceCount = 2;
    return [this.batch.mesh];
  }

  /** WARP_BEGIN: nowa jednostka (oś — żywy rekord gry / lustra do WARP_END). */
  begin(id, kind, fx) {
    if (!fx || id == null) return;
    const dep = kind === 'departure';
    const old = this.units.get(id);
    if (old) this._drop(old);
    const u = this._free.pop() || { fx: {}, g: {}, gk: newUnitWakeParams(), st: {} };
    u.id = id;
    u.kind = dep ? 'departure' : 'arrival';
    u.src = fx;
    this._sync(u);
    u.ended = false;
    u.done = false;
    u.gone = false;
    u.hasPose = false;
    u.x = 0; u.y = 0; u.angle = Number(fx.angle) || 0;
    u.vis = 1;
    u.speed = 0;
    u.wakeOn = false;
    const g = u.g;
    g.overOff = -1.5; g.wakePhase = 0; g.time = 0; g.kickX = NaN; g.kickY = NaN; g.goneX = NaN; g.goneY = NaN; g.goneT = NaN;
    g.ancX = NaN; g.ancY = NaN; g.D = KSZTALT.far; g.settle = null; g.settleShift = 0; g.lastT = NaN;
    u.st.active = false;
    this.units.set(id, u);
    this.list.push(u);
  }

  _drop(u) {
    const L = this.list;
    const i = L.indexOf(u);
    if (i >= 0) { L[i] = L[L.length - 1]; L.pop(); }
    if (this.units.get(u.id) === u) this.units.delete(u.id);
    u.src = null;
    u.wakeOn = false;
    this._free.push(u);
  }

  /** WARP_END: rekord gry skończony — jednostka dokańcza osiadanie / zanik klina sama (na kopii osi). */
  end(id) {
    const u = this.units.get(id);
    if (!u) return;
    if (u.src) this._sync(u);
    u.src = null;
    u.ended = true;
  }

  // Kopia pól osi z żywego rekordu (gra albo lustro migawki — te same pola: warpBlock.js FIELDS).
  _sync(u) {
    const src = u.src;
    if (!src) return;
    const f = u.fx;
    for (const k of u.kind === 'departure' ? DEP_KEYS : ARR_KEYS) f[k] = Number(src[k]);
    f.pirate = src.pirate === true;
    u.L = Math.max(40, Number(src.hullLength) || 400);
    u.k = u.L / GEMINI_LEN;
  }

  clear() {
    const L = this.list;
    for (let i = 0; i < L.length; i++) { L[i].src = null; L[i].wakeOn = false; this._free.push(L[i]); }
    L.length = 0;
    this.units.clear();
  }

  /** Klatka jednostki (WarpNurt._updateArrivals): poza okrętu (null — znikł) i widoczność, czas osi rejestru t. */
  frame(id, t, pose, vis) {
    const u = this.units.get(id);
    if (!u) return;
    if (u.src) this._sync(u);
    if (pose) {
      u.x = pose.x; u.y = pose.y; u.angle = pose.angle; u.hasPose = true;
      const vx = Number(pose.vx) || 0, vy = Number(pose.vy) || 0;
      u.speed = Math.sqrt(vx * vx + vy * vy);
    }
    u.vis = vis;
  }

  // Środek okrętu wzoru w świecie gry (przyloty.js dema: _originWorld — dziób kadłuba na +L / 2).
  _origin(u, out) {
    if (u.gone && Number.isFinite(u.g.goneX)) { out.x = u.g.goneX; out.y = u.g.goneY; return out; }
    const c = Math.cos(u.angle), s = Math.sin(u.angle);
    const off = u.L * 0.5 - GEMINI_BOW * u.k;
    out.x = u.x + c * off;
    out.y = u.y + s * off;
    return out;
  }

  /**
   * Automat wszystkich jednostek w chwili t (czas osi rejestru) — po klatkach jednostek; opts — nastawy kilwatera (szerokość,
   * narastanie, ładowanie, zakończenie). on — kilwater jednostek rysowany (tryb nowego warpa, kamera z góry jednego gracza).
   */
  step(t, opts, on) {
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const u = L[i];
      const dt = Number.isFinite(u.g.lastT) ? Math.max(0, Math.min(0.1, t - u.g.lastT)) : 0;
      u.g.lastT = t;
      // rekord skończony przed hamowaniem przylotu / nurkowaniem odlotu: okręt zniknął z gry — bez śladu
      const early = u.ended && (u.kind === 'arrival' ? !(t >= u.fx.tBrake) : !(t >= u.fx.tDive));
      if (u.hasPose && !early) this._gemini(u, t, dt, opts, on);
      if (u.done || early || (u.ended && !u.hasPose)) {
        L[i] = L[L.length - 1];
        L.pop();
        i--;
        if (this.units.get(u.id) === u) this.units.delete(u.id);
        u.src = null;
        u.wakeOn = false;
        this._free.push(u);
      }
    }
  }

  // Stan kilwatera jednostki z osi gry (przyloty.js dema: _gemini — fazy Gemini, parametry tafli).
  _gemini(u, t, dt, kw, on) {
    const gk = u.gk;
    const g = u.g;
    const M = UNIT_WAKE.squeeze;
    const fx = u.fx;
    let wake = 0, squeeze = 1, over = 0, overSqueeze = 1, charge = 0, chargeP = 0, flash = 0, shockA = 0, shockR = 0, sf = 0;
    let kickT = 1e3;
    let vortexS = 1e5;
    let visible = false;
    const konc = ending(kw.konc);
    if (u.kind === 'arrival') {
      const r = sampleWarpRush(fx, t, fx.rushSample || (fx.rushSample = {}));
      sf = clamp01((r.speed || 0) / Math.max(1, fx.v0));
      if (t >= fx.tAppear && t < fx.tBrake) {
        if (!Number.isFinite(g.ancX)) { this._origin(u, this._pose); g.ancX = this._pose.x; g.ancY = this._pose.y; }
        wake = smooth01((t - fx.tAppear) / 0.15);
        squeeze = 1 + (M - 1) * smooth01((t - fx.tAppear) / Math.max(0.05, fx.tBrake - fx.tAppear));
        visible = true;
      } else if (t >= fx.tBrake) {
        const tb = t - fx.tBrake;
        const p = tb / 2.75;
        if (konc === 'osiadanie') {
          visible = tb < 3 && this._settle(u, tb, M);
          wake = u.st.strength;
          squeeze = u.st.squeeze;
        } else {
          const snap = Math.max(0.03, Math.min(WARP_SW.brakeSnapMax, fx.brake > 0 ? fx.brake : WARP_SW.brakeSnapMax));
          wake = Math.pow(Math.max(0, 1 - p * 2.8), 2) * (1 - smooth01(tb / snap));
          squeeze = M;
          if (p < 1) {
            over = this._overtake(u, p, dt, konc);
            overSqueeze = 1 + (M - 1) * (1 - smooth01(tb / UNIT_WAKE.overOpen));
          }
          visible = p < 1;
        }
        if (!visible) u.done = true;
      }
    } else {
      if (t >= fx.t0 && t < fx.tDive) {
        const p = (t - fx.t0) / Math.max(0.01, fx.charge);
        charge = Math.pow(Math.sin(clamp01(p) * Math.PI * 0.5), 1.25);
        chargeP = clamp01(p);
        kickT = t - fx.tDive;
        if (Number.isFinite(fx.cx)) {
          const o = this._origin(u, this._pose);
          vortexS = ((fx.cx - o.x) * Math.cos(u.angle) + (fx.cy - o.y) * Math.sin(u.angle)) / u.k;
        }
        visible = true;
      } else if (t >= fx.tDive) {
        const kb = t - fx.tDive;
        const pb = Math.min(1, kb / 0.85);
        charge = Math.max(0, 1 - pb * 4.5);
        chargeP = 1;
        wake = 1 - Math.pow(1 - pb, 2.4);
        squeeze = 1 + (M - 1) * (1 - smooth01(kb / UNIT_WAKE.openTime));
        flash = Math.max(0, 1 - kb * 2.8);
        shockR = 1.2 + 58 * kb;
        shockA = Math.max(0, 1 - 0.72 * kb);
        sf = clamp01(u.speed / Math.max(1, fx.vEnd));
        if (!Number.isFinite(g.kickX)) { this._origin(u, this._pose); g.kickX = this._pose.x; g.kickY = this._pose.y; }
        if (!Number.isFinite(g.ancX)) { g.ancX = g.kickX; g.ancY = g.kickY; }
        if (t >= fx.tGone) {
          if (!u.gone) { this._origin(u, this._pose); g.goneX = this._pose.x; g.goneY = this._pose.y; g.goneT = t; u.gone = true; }
          wake *= Math.exp(-(t - g.goneT) / (UNIT_WAKE.fadeAfterGone * 0.35));
        }
        visible = wake > 0.004 || shockA > 0.004 || flash > 0.004;
        if (u.gone && !visible) u.done = true;
      }
    }
    g.time += dt;
    g.wakePhase += (2.2 + sf * 11.5) * dt;
    gk.time = g.time;
    gk.wakePhase = g.wakePhase;
    const vis = on ? clamp01(u.vis) : 0;
    gk.wake = wake * vis;
    gk.squeeze = squeeze;
    gk.over = over * vis;
    gk.overOff = g.overOff;
    gk.overSqueeze = overSqueeze;
    gk.wideK = 1 / kw.width;
    gk.overSpread = overSpreadOf(kw.width);
    gk.surgeK = surgeNarrowOf(kw.width);
    gk.chargeSize = kw.chargeSize || KSZTALT.chargeSize;
    gk.chargeWave = Math.sqrt(gk.chargeSize);
    if (kw.charge) { chargeFxWeights(kw.charge, gk.fxA, gk.fxB); kickFxWeights(kw.charge, gk.kickFx); }
    gk.chargeP = chargeP;
    gk.kickT = vis > 0 ? kickT : 1e3;
    gk.vortexS = vortexS;
    const settling = konc === 'osiadanie' && !!g.settle && u.kind === 'arrival' && t >= fx.tBrake && u.st.active;
    if (kw.grow) {
      let D = KSZTALT.far;
      if (Number.isFinite(g.ancX)) {
        const o = this._origin(u, this._pose);
        D = Math.max(0, ((o.x - g.ancX) * Math.cos(u.angle) + (o.y - g.ancY) * Math.sin(u.angle)) / u.k);
      }
      g.D = D;
      gk.growEnd = growEndOf(D);
      gk.growSoft = growSoftOf(D);
      gk.overFront = u.kind === 'arrival' && Number.isFinite(fx.tBrake) && t >= fx.tBrake ? overFrontOf(t - fx.tBrake) : KSZTALT.far;
      gk.overSoft = overSoftOf(gk.overFront);
      gk.overSqueeze = 1;
    } else {
      g.D = KSZTALT.far;
      gk.growEnd = -KSZTALT.far;
      gk.growSoft = 1;
      gk.overFront = KSZTALT.far;
      gk.overSoft = 1;
    }
    if (settling) {
      gk.growEnd = u.st.growEnd;
      gk.growSoft = u.st.growSoft;
      gk.wakeShift = g.settleShift;
      gk.wakeDetail = u.st.detail;
      gk.settle.set(u.st.bumpS, u.st.bumpA * vis);
    } else {
      gk.wakeShift = 0;
      gk.wakeDetail = 1;
      gk.settle.set(0, 0);
    }
    gk.charge = charge * vis;
    gk.flash = flash * vis;
    gk.shockA = shockA * vis;
    gk.shockR = shockR;
    gk.pirate = fx.pirate ? 1 : 0;
    gk.tail = UNIT_WAKE.tail;
    gk.front = UNIT_WAKE.front;
    u.wakeOn = on && visible && vis > 0.001;
  }

  // Osiadanie jednostki (przyloty.js dema: _settle): kotwica klina w ośrodku w pierwszej klatce hamowania, przesunięcie =
  // droga okrętu od niej wzdłuż kursu [j. wzoru].
  _settle(u, tb, M) {
    const g = u.g;
    const o = this._origin(u, this._pose);
    if (!g.settle) g.settle = { ox: o.x, oy: o.y, L0: Math.min(Number.isFinite(g.D) ? g.D : UNIT_WAKE.tail, UNIT_WAKE.tail) };
    g.settleShift = Math.max(0, ((o.x - g.settle.ox) * Math.cos(u.angle) + (o.y - g.settle.oy) * Math.sin(u.angle)) / u.k);
    settleState(tb, M, g.settle.L0, u.st);
    return u.st.active;
  }

  // Fala doganiająca (przyloty.js dema: _overtake — zakończenia „Łagodna fala” i „Fala Gemini”).
  _overtake(u, p, dt, konc) {
    const g = u.g;
    const soft = konc === 'lagodna';
    g.overOff = Math.min(soft ? LAGODNA.cap : Infinity, g.overOff + lerp(34, 11, p) * dt * (soft ? LAGODNA.speedK : 1));
    const over = Math.sin(Math.min(1, p * 4.5) * Math.PI * 0.5) * Math.pow(1 - p, 1.35) * 1.28;
    return soft ? over * gentleFade(g.overOff) : over;
  }

  // Prostokąt rysunku jednostki [j. wzoru] (przyloty.js dema: _placePlane) — false, gdy nic do rysowania.
  _rect(u) {
    const gk = u.gk;
    const a = u.angle;
    gk.rot.set(Math.cos(a), Math.sin(a));
    let s0 = 1e9, s1 = -1e9, u0 = 1e9, u1 = -1e9;
    const add = (a0, a1, b0, b1) => { if (a0 < s0) s0 = a0; if (a1 > s1) s1 = a1; if (b0 < u0) u0 = b0; if (b1 > u1) u1 = b1; };
    const T = Math.min(UNIT_WAKE.tail, -gk.growEnd + gk.growSoft);
    const Wd = 1 / gk.wideK;
    if (gk.wake > 0.001) { const hw = (1.6 + 0.268 * T) * Wd / gk.squeeze + 3; add(-T - 2 - gk.wakeShift, 8, -hw, hw); }
    if (gk.settle.y > 0.001) { const hu = Math.max(4, 7 * Wd); add(-5.5, 9, -hu, hu); }
    if (gk.over > 0.001) {
      const off = Math.min(UNIT_WAKE.front, Math.max(0, gk.overOff));
      const hw = (1.6 + 0.268 * (T + off)) * (1 + 0.014 * gk.overSpread * off) * Wd / gk.overSqueeze + 4;
      const back = Math.max(-T - 2, 2.4 + gk.overOff - (gk.overFront + gk.overSoft) - 2);
      add(back, Math.min(UNIT_WAKE.front, gk.overOff + 10), -hw, hw);
    }
    if (gk.charge > 0.001) {
      const cs = gk.chargeSize;
      if (gk.fxB.z > 0.5) add(-46 * cs - 2, 46 * cs + 2, -24 * cs - 2, 24 * cs + 2);
      if (gk.fxA.x > 0.5) add(-13, 13, -7, 7);
      if (gk.fxA.y > 0.5) add(-8, 8, -6, 6);
      if (gk.fxA.z > 0.5) add(-10, 6, -8, 8);
      if (gk.fxA.w > 0.5) add(-2, gk.vortexS < 1e4 ? Math.min(44, gk.vortexS + 2) : 44, -3, 3);
      if (gk.fxB.x > 0.5) add(-19, 19, -12, 12);
      if (gk.fxB.y > 0.5) add(-15, 15, -9, 9);
    }
    if (gk.flash > 0.001) { const r = Math.min(150, Math.log(Math.max(1.0001, 168 * gk.flash)) / 0.045); add(-r, r, -r, r); }
    if (gk.kickFx.y > 0.5 && gk.kickT > -IMPLOZJA.time && gk.kickT < 0) { const R = IMPLOZJA.reach; add(-R, R, -R, R); }
    if (gk.shockA > 0.001 && gk.kickFx.x > 0.5) {
      const o = this._origin(u, this._pose);
      const dx = (u.g.kickX - o.x) / u.k, dy = (u.g.kickY - o.y) / u.k;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ls = dx * ca + dy * sa, lu = -dx * sa + dy * ca;
      gk.shockOrigin.set(ls, lu);
      const R = gk.shockR + 3 * (1.35 + gk.shockR * 0.035) + 3;
      add(ls - R, ls + R, lu - R, lu + R);
    }
    if (!(s1 > s0)) return false;
    const LIM = 160;
    gk.rect.set(Math.max(-LIM, s0), Math.min(LIM, s1), Math.max(-LIM, u0), Math.min(LIM, u1));
    return true;
  }

  /**
   * Partia (przyloty.js dema: _commitBatch) — sloty jednostek tej klatki z LOD i cullingiem; kamera (camX, camY), zoom
   * [px bufora / j.], pół kadru w płaszczyźnie hw / hh [j.], szerokość bufora bufW [px]. Zwraca liczbę slotów.
   */
  commit(camX, camY, zoom, hw, hh, bufW) {
    const B = this.batch;
    const S = this.lodStats;
    S.full = 0; S.cheap = 0; S.skip = 0; S.cull = 0; S.hidden = 0;
    if (!B) { this.visible = false; return 0; }
    const items = this._items;
    const list = this.list;
    let m = 0;
    for (let i = 0; i < list.length; i++) {
      const u = list[i];
      if (!u.wakeOn) { if (u.vis <= 0.001 && u.hasPose) S.hidden++; continue; }
      const Lpx = u.L * zoom;
      if (Lpx < UNIT_LOD.min) { S.skip++; continue; }
      if (!this._rect(u)) continue;
      const o = this._origin(u, this._pose);
      const gk = u.gk;
      const r = gk.rect;
      const sc = (r.x + r.y) * 0.5 * u.k, uc = (r.z + r.w) * 0.5 * u.k;
      const ca = gk.rot.x, sa = gk.rot.y;
      const cx = o.x + sc * ca - uc * sa, cy = o.y + sc * sa + uc * ca;
      const rad = 0.5 * u.k * Math.sqrt((r.y - r.x) * (r.y - r.x) + (r.w - r.z) * (r.w - r.z));
      if (Math.abs(cx - camX) > hw + rad || Math.abs(cy - camY) > hh + rad) { S.cull++; continue; }
      gk.refrK = u.k * zoom * UNIT_WAKE.refFrame / Math.max(1, bufW);
      const it = items[m] || (items[m] = { u: null, ox: 0, oy: 0, Lpx: 0 });
      it.u = u; it.ox = o.x; it.oy = o.y; it.Lpx = Lpx;
      m++;
      if (m >= B.cap - 1) break;
    }
    // pełny gradient najwyżej fullMax slotom (największe na ekranie, ≥ UNIT_LOD.full px), reszta z pochodnych ekranu
    const order = this._order;
    order.length = m;
    for (let i = 0; i < m; i++) order[i] = i;
    // sortowanie przez wstawianie (m ≤ 143; bez domknięcia — bez alokacji w klatce)
    for (let i = 1; i < m; i++) {
      const oi = order[i], Li = items[oi].Lpx;
      let j = i - 1;
      while (j >= 0 && items[order[j]].Lpx < Li) { order[j + 1] = order[j]; j--; }
      order[j + 1] = oi;
    }
    let fullLeft = this.fullMax;
    const A = B.slots.array;
    for (let j = 0; j < m; j++) {
      const it = items[order[j]];
      let lod = 1;
      if (it.Lpx >= UNIT_LOD.full && fullLeft > 0) { lod = 0.5; fullLeft--; }
      if (lod < 0.75) S.full++; else S.cheap++;
      packUnitSlot(A, j, it.u.gk, it.ox - camX, -(it.oy - camY), it.u.k, lod);
    }
    if (m === 1) { const o = UNIT_STRIDE; for (let k = 0; k < UNIT_STRIDE; k++) A[o + k].set(0, 0, 0, 0); }
    B.geo.instanceCount = Math.max(2, m);
    B.mesh.visible = m > 0;
    this.visible = m > 0;
    if (m > 0) {
      B.mesh.position.set(camX, -camY, 0);
      B.mesh.updateMatrixWorld(true);
    }
    return m;
  }
}

export { UNIT_BATCH_CAP };
