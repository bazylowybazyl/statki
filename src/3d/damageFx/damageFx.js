// src/3d/damageFx/damageFx.js
//
// EFEKTY ZNISZCZEŃ KADŁUBA — fasada (obraz; rozgrywka nic tu nie liczy). Trzy zdarzenia z dawnego dema zniszczeń
// (dema/damage-fx-demo.html), robione od nowa pod WebGPU — po kolei, element po elemencie:
//   • ROZSZCZELNIENIE — wyrwa w poszyciu z upustem powietrza (`breach`) — zrobione;
//   • SILNIK — utrata kontencji dyszy MAIN (`engine`): lanca plazmy dyszą, wyciek, dopalanie — zrobione;
//   • HARDPOINT — urwane stanowisko broni (`hardpoint`): wybuch, odpalająca się amunicja (naboje ze smugowcami i
//     pochodnią z magazynu, ogniwa z łukami, rakiety zrywające się z wyrzutni), tlenie — zrobione.
// Emitery są przypięte do kadłuba (punkt i normalna w układzie encji, jak płonąca wyrwa `WeaponFx._burn`): co klatkę
// efektów biorą bieżącą pozę encji, ustawiają nośnik (prędkość punktu kadłuba — porcje gazu dziedziczą ją i lecą
// dalej same, więc za skręcającym okrętem struga zagina się jak gaz, nie jak narysowana linia) i wołają recepturę.
//
// Krok `Core3D.fx` „zniszczenia”: spawn — emitery i wysyłka paczek puli gazu, update — siatka puli; iskry, odłamki,
// błysk i refrakcja idą do pul efektów broni (`WeaponFx.gpu` — jej krok wysyła je sam).
// Wejście dziś: wywołania wprost (demo). AGENT: przy wpięciu w grę zdarzenie = nowy typ rekordu strumienia rozkazów
// (HC, tor kadłubów) z punktem i normalną w układzie encji + slot encji; emiter ma gasnąć z komórką kadłuba pod sobą
// (createHullMountSet / bindHullMount) i z maskowaniem; wpis rozgrzewki już jest (Core3D.warmup).

import { Core3D } from '../core3d.js';
import { RenderWorld } from '../../render/renderWorld.js';
import { fxNoise } from '../fx/noise.js';
import { swiatlaZdarzenia } from '../fx/fxLights.js';
import { fxRandom } from '../fx/fxRandom.js';
import { WeaponFx } from '../weapons/weaponFx.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { ActiveCarrier, createCarrier, writeCarrier } from '../../game/carrierVelocity.js';
import { MAIN_EXHAUST_PALETTES, mainExhaustPaletteIndex, paletteColor } from '../../data/engineFx.js';
import { GasJet } from './gasJet.js';
import { createVentProfile, setupVentProfile, ventDone } from './ventModel.js';
import {
  BREACH_REF_RADIUS, breachBlast, ventStep, engineBlast, engineStep,
  HP_KIND, HP_POP_CAP, HP_ROCKET_CAP, HP_REF_RADIUS, FIRE_HOT, FIRE_COOL, CELL_HOT, CELL_COOL,
  hardpointBlast, hardpointStep, rocketStep, rocketPop, KIERUNEK_PIONU
} from './recipes.js';
import {
  PULSE_COLLAPSE, breachPulse, ventPulseStep, enginePulseStart, enginePulseStep,
  hardpointPulse, hardpointPulseStep, rocketPulseStep, rocketPulsePop
} from './recipesImpuls.js';

export { HP_KIND };
/**
 * Style obrazu (dwa języki tych samych zdarzeń): GAZ — długie strugi mgły, ognia i plazmy (recipes.js); IMPULS —
 * krótkie zdarzenie ze światła, poświaty, refrakcji, iskier i łuków, potem żar na kadłubie (recipesImpuls.js).
 */
export const DAMAGE_STYLE = Object.freeze({ GAZ: 'gaz', IMPULS: 'impuls' });
/** Najwięcej płonących stanowisk naraz. */
export const HARDPOINT_CAP = 24;

/** Najwięcej upustów naraz (kolejny zastępuje najbliższy końca). */
export const VENT_CAP = 32;
/** Najwięcej rozerwanych silników naraz. */
export const ENGINE_CAP = 16;
/** Promień dyszy, dla którego receptura silnika ma skalę 1 [j.]. */
export const ENGINE_REF_RADIUS = 45;
/** Tyle upustów w kadrze emituje pełnym tempem; ponad to dzielą wspólny budżet porcji (bitwa: wiele wyrw naraz). */
export const VENT_FULL_RATE = 6;
const VIEW_PAD = 1200;

/** Strojenie wyglądu (konsola / panel dema: DamageFx.look). */
export const DAMAGE_LOOK = {
  intensity: 1,      // siła błysku i iskier rozszczelnienia
  density: 1,        // tempo emisji gazu (liczba porcji)
  opacity: 1,        // krycie mgły
  bands: 0.9,        // siła pasm w strudze (0 = gładka)
  ice: 1,            // kryształki lodu
  glow: 1,           // łuna wnętrza kadłuba
  debris: 1,         // szczątki
  sparks: 1,
  refraction: 1,
  ventTime: 6.5      // domyślny czas upustu [s] dla wyrwy o promieniu wzorcowym
};

const _carrier = createCarrier();

function createVent() {
  return {
    active: false, entity: null,
    lx: 0, ly: 0, lnx: 1, lny: 0, lz: 0, dz: 0, zWys: false,
    x: 0, y: 0, nx: 1, ny: 0,
    age: 0, radius: BREACH_REF_RADIUS, scale: 1, seed: 0, fire: 0, distAcc: 0, pressure: 0, style: DAMAGE_STYLE.GAZ,
    prof: createVentProfile()
  };
}

function createEngine() {
  return {
    active: false, entity: null,
    lx: 0, ly: 0, lnx: 1, lny: 0, lz: 0, dz: 0, zWys: false,
    x: 0, y: 0, nx: 1, ny: 0,
    age: 0, radius: ENGINE_REF_RADIUS, scale: 1, seed: 0, power: 0,
    leak: 4, dur: 12,
    sideA: new Float32Array(2), sidePh: new Float32Array(2),
    distAcc: 0, stampAcc: 0, arcT: 0, flareT: 0,
    style: DAMAGE_STYLE.GAZ, phase: 0, reach: 1400, width: 300, lat: 0,
    prof: createVentProfile(),
    pal: { hot: new Float32Array(3), cool: new Float32Array(3), spark: new Float32Array(3), light: new Float32Array(3) }
  };
}

function createRocket() {
  return { active: false, x: 0, y: 0, vx: 0, vy: 0, ang: 0, spin: 0, spinT: 0, age: 0, life: 1, pop: false };
}

function createHardpoint() {
  const rockets = [];
  for (let i = 0; i < HP_ROCKET_CAP; i++) rockets.push(createRocket());
  return {
    active: false, entity: null,
    lx: 0, ly: 0, lnx: 1, lny: 0, lz: 0, dz: 0, zWys: false,
    x: 0, y: 0, nx: 1, ny: 0, cvx: 0, cvy: 0, cz: 0,
    age: 0, radius: HP_REF_RADIUS, scale: 1, seed: 0, kind: HP_KIND.KINETIC, power: 0,
    cook: 3, dur: 10,
    pops: new Float32Array(HP_POP_CAP), popPow: new Float32Array(HP_POP_CAP), popN: 0, popI: 0,
    rocketT: new Float32Array(HP_ROCKET_CAP), rocketN: 0, rocketI: 0, launch: 0, rockets, flying: 0,
    kick: 0, distAcc: 0, stampAcc: 0, arcT: 0, style: DAMAGE_STYLE.GAZ,
    pal: { hot: new Float32Array(3), cool: new Float32Array(3) }
  };
}

/**
 * GRA 3D (nowa gra, 2026-12-14): wysokość i pion emitera. opts.lz — wysokość punktu względem z encji [j.] (dodawana do
 * nośnika: paczki rodzą się na z encji + lz + warstwa receptury), opts.dz — pionowa składowa normalnej / wydechu
 * (kierunek paczek). Bez opcji 0 — płaszczyzna gry, dema bit w bit.
 */
function pion(slot, opts) {
  slot.zWys = Number.isFinite(opts?.lz);     // zdarzenie z wysokością (gra 3D) — rakiety stanowiska lecą na niej
  slot.lz = slot.zWys ? opts.lz : 0;
  slot.dz = Number.isFinite(opts?.dz) ? opts.dz : 0;
}
function nosnik(c, slot) { c.z += slot.lz; return c; }

function hardpointKind(kind) {
  if (kind === HP_KIND.ENERGY || kind === 'energy') return HP_KIND.ENERGY;
  if (kind === HP_KIND.ROCKET || kind === 'rocket') return HP_KIND.ROCKET;
  return HP_KIND.KINETIC;
}

/** Chwile (rosnąco) i siły „strzałów” płonącego stanowiska oraz chwile zerwania rakiet. */
function planHardpoint(v) {
  const cook = v.cook;
  let n = 0;
  if (v.kind === HP_KIND.KINETIC) {
    // naboje: gęsta seria w trakcie odpalania i 1–2 spóźnione strzały w tleniu
    n = 8 + fxRandom.int(5);
    for (let k = 0; k < n; k++) { v.pops[k] = cook * (0.05 + 0.92 * Math.pow(fxRandom.next(), 0.8)); v.popPow[k] = fxRandom.range(0.5, 1.2); }
    const late = 1 + fxRandom.int(2);
    for (let k = 0; k < late && n < HP_POP_CAP; k++, n++) { v.pops[n] = cook + fxRandom.range(0.5, 3.4); v.popPow[n] = fxRandom.range(0.4, 0.7); }
  } else if (v.kind === HP_KIND.ENERGY) {
    n = 3 + fxRandom.int(3);
    for (let k = 0; k < n; k++) { v.pops[k] = fxRandom.range(0.15, cook * 0.9); v.popPow[k] = fxRandom.range(0.8, 1.4); }
  } else {
    n = 2 + fxRandom.int(3);
    for (let k = 0; k < n; k++) { v.pops[k] = fxRandom.range(0.25, cook * 0.85); v.popPow[k] = fxRandom.range(1.4, 2.2); }
  }
  // sortowanie par (chwila, siła) przez wstawianie — kilkanaście elementów
  for (let i = 1; i < n; i++) {
    const t = v.pops[i]; const p = v.popPow[i];
    let j = i - 1;
    while (j >= 0 && v.pops[j] > t) { v.pops[j + 1] = v.pops[j]; v.popPow[j + 1] = v.popPow[j]; j--; }
    v.pops[j + 1] = t; v.popPow[j + 1] = p;
  }
  v.popN = n;
  v.popI = 0;
  v.rocketN = v.kind === HP_KIND.ROCKET ? 3 + fxRandom.int(HP_ROCKET_CAP - 2) : 0;
  for (let k = 0; k < v.rocketN; k++) v.rocketT[k] = fxRandom.range(0.12, cook);
  v.rocketT.subarray(0, v.rocketN).sort();
  v.rocketI = 0;
}

const _rgb = [0, 0, 0];

/** Barwy plazmy z palety strugi MAIN okrętu (src/data/engineFx.js): gorący rdzeń, chłodny brzeg, iskry, światło. */
function writeEnginePalette(out, id) {
  const k = mainExhaustPaletteIndex(id);
  const pal = MAIN_EXHAUST_PALETTES[k < 0 ? Math.max(0, mainExhaustPaletteIndex('plazma')) : k];
  paletteColor(pal, 1, 0, _rgb);
  // rdzeń ×0,7: jądro ma bloomować, ale wąsko — pełna jasność palety dawała u dyszy dużą białą plamę
  out.hot[0] = _rgb[0] * 0.7; out.hot[1] = _rgb[1] * 0.7; out.hot[2] = _rgb[2] * 0.7;
  paletteColor(pal, 0.33, 0.25, _rgb);
  out.cool[0] = _rgb[0] * 0.75; out.cool[1] = _rgb[1] * 0.75; out.cool[2] = _rgb[2] * 0.75;
  const sp = pal.spark || [1.3, 2.1, 2.9];
  const li = pal.light || [0.3, 0.55, 1.0];
  for (let c = 0; c < 3; c++) { out.spark[c] = sp[c]; out.light[c] = li[c]; }
  return out;
}

export const DamageFx = {
  look: DAMAGE_LOOK,
  /** Styl nowych zdarzeń (DAMAGE_STYLE); `opts.style` zdarzenia ma pierwszeństwo. Trwające efekty zostają w swoim. */
  style: DAMAGE_STYLE.GAZ,
  jet: null,
  step: null,
  ctx: null,
  _ready: false,
  _vents: [],
  _engines: [],
  _hardpoints: [],
  _emitting: 0,
  stats: { vents: 0, engines: 0, hardpoints: 0, rockets: 0, spawned: 0, dropped: 0 },

  get available() { return this._ready; },

  /** Tworzy pulę gazu i rejestruje krok efektów (raz). Bez Core3D (testy w Node) — nic. */
  ensure() {
    if (this._ready) return true;
    if (!Core3D.isInitialized || !Core3D.scene || !Core3D.fx) return false;
    if (!WeaponFx.ensure()) return false;
    const fx = Core3D.fx;
    this.jet = new GasJet({ origin: fx.origin, noise: fxNoise.tile2D() }).build(Core3D.scene);
    for (let i = 0; i < VENT_CAP; i++) this._vents.push(createVent());
    for (let i = 0; i < ENGINE_CAP; i++) this._engines.push(createEngine());
    for (let i = 0; i < HARDPOINT_CAP; i++) this._hardpoints.push(createHardpoint());
    this.ctx = {
      jet: this.jet.pool, gpu: WeaponFx.gpu, lights: swiatlaZdarzenia(fx.lights), look: this.look, budget: 1,
      /** Żar na mapie ran kadłuba (jak receptury broni: WeaponFx.ctx.stamp → HullDamageMap.stampRecipe). */
      stamp(hull, x, y, r, heat, scorch) { WeaponFx.ctx?.stamp(hull, x, y, r, heat, scorch, 0, 0); },
      /** Źródła zniekształceń tej klatki (implozja, gorące powietrze z kierunkiem — Core3D.fxDistortion()). */
      distort() { return Core3D.fxDistortion ? Core3D.fxDistortion() : null; }
    };
    const self = this;
    this.step = Core3D.addFxStep({
      name: 'zniszczenia',
      spawn(c) { self._stepSpawn(c); },
      update(c) { self._stepUpdate(c); },
      warm(c) { self.jet.warm(c.renderer, c.core); }
    });
    Core3D.warmup?.add?.({
      name: 'zniszczenia: gaz', objects: () => [self.jet.mesh], phase: 'loading', variant: WARIANT_INSTANCJI, ortho: false
    });
    this._ready = true;
    return true;
  },

  /**
   * ROZSZCZELNIENIE: wyrwa w poszyciu encji `entity` w punkcie (x, y) świata gry, normalna (nx, ny) na zewnątrz.
   * opts: radius — pół szerokości otworu [j.] (40), duration — czas upustu [s] (z wielkości), fire — pożar za
   * poszyciem 0–1 (ciepła łuna i krótki ogień w tlenie; domyślnie losowo), seed — liczba całkowita (przebieg i pasma).
   * Zwraca slot emitera albo null.
   */
  breach(entity, x, y, nx, ny, opts = null) {
    if (!this.ensure() || !entity) return null;
    const cx = Number(entity.pos?.x ?? entity.x);
    const cy = Number(entity.pos?.y ?? entity.y);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
    const nl = Math.sqrt(nx * nx + ny * ny);
    if (!(nl > 1e-9)) return null;
    nx /= nl; ny /= nl;
    const V = this._vents;
    let slot = null;
    let oldest = null;
    for (let i = 0; i < V.length; i++) {
      const v = V[i];
      if (!v.active) { slot = v; break; }
      if (!oldest || v.age / v.prof.dur > oldest.age / oldest.prof.dur) oldest = v;
    }
    if (!slot) slot = oldest;
    const a = Number(entity.angle) || 0;
    const c = Math.cos(a); const s = Math.sin(a);
    const dx = x - cx; const dy = y - cy;
    const radius = Math.max(8, Number(opts?.radius) || BREACH_REF_RADIUS);
    const scale = radius / BREACH_REF_RADIUS;
    const seedInt = Number.isFinite(opts?.seed) ? (opts.seed >>> 0) : fxRandom.uint32();
    slot.active = true;
    slot.entity = entity;
    slot.lx = dx * c + dy * s; slot.ly = -dx * s + dy * c;
    slot.lnx = nx * c + ny * s; slot.lny = -nx * s + ny * c;
    slot.x = x; slot.y = y; slot.nx = nx; slot.ny = ny;
    pion(slot, opts);
    slot.age = 0;
    slot.radius = radius;
    slot.scale = scale;
    slot.seed = (seedInt % 9973) / 9973;
    slot.fire = Number.isFinite(opts?.fire) ? Math.min(1, Math.max(0, opts.fire)) : (fxRandom.next() < 0.6 ? fxRandom.range(0.35, 1) : 0);
    slot.distAcc = 0;
    slot.pressure = 1;
    const duration = Number(opts?.duration) > 0 ? Number(opts.duration) : this.look.ventTime * (0.75 + 0.25 * scale) * fxRandom.range(0.8, 1.25);
    setupVentProfile(slot.prof, seedInt, duration, scale);
    ActiveCarrier.set(nosnik(writeCarrier(entity, x, y, false, _carrier), slot)); KIERUNEK_PIONU.z = slot.dz;
    slot.style = this._styleOf(opts);
    try {
      if (slot.style === DAMAGE_STYLE.IMPULS) breachPulse(this.ctx, slot); else breachBlast(this.ctx, slot);
    } finally { ActiveCarrier.clear(); KIERUNEK_PIONU.z = 0; }
    return slot;
  },

  /**
   * SILNIK: utrata kontencji dyszy MAIN encji `entity`. (x, y) — wylot dyszy w świecie gry, (dx, dy) — kierunek
   * wydechu. opts: radius — promień dyszy [j.] (45), palette — id palety strugi MAIN okrętu (`engineFx.mainPalette`;
   * domyślnie „plazma”), leak — czas wycieku [s], duration — całość z dopalaniem [s], seed — liczba całkowita.
   * Zwraca slot emitera albo null. Sam obraz: strugę dyszy gasi gra (flaga `thruster.__destroyed`).
   */
  engine(entity, x, y, dx, dy, opts = null) {
    if (!this.ensure() || !entity) return null;
    const cx = Number(entity.pos?.x ?? entity.x);
    const cy = Number(entity.pos?.y ?? entity.y);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
    const dl = Math.sqrt(dx * dx + dy * dy);
    if (!(dl > 1e-9)) return null;
    dx /= dl; dy /= dl;
    const L = this._engines;
    let slot = null;
    let oldest = null;
    for (let i = 0; i < L.length; i++) {
      const e = L[i];
      if (!e.active) { slot = e; break; }
      if (!oldest || e.age / e.dur > oldest.age / oldest.dur) oldest = e;
    }
    if (!slot) slot = oldest;
    const a = Number(entity.angle) || 0;
    const c = Math.cos(a); const s = Math.sin(a);
    const ox = x - cx; const oy = y - cy;
    const radius = Math.max(8, Number(opts?.radius) || ENGINE_REF_RADIUS);
    const seedInt = Number.isFinite(opts?.seed) ? (opts.seed >>> 0) : fxRandom.uint32();
    slot.active = true;
    slot.entity = entity;
    slot.lx = ox * c + oy * s; slot.ly = -ox * s + oy * c;
    slot.lnx = dx * c + dy * s; slot.lny = -dx * s + dy * c;
    slot.x = x; slot.y = y; slot.nx = dx; slot.ny = dy;
    pion(slot, opts);
    slot.age = 0;
    slot.radius = radius;
    slot.scale = radius / ENGINE_REF_RADIUS;
    slot.seed = (seedInt % 9973) / 9973;
    slot.power = 1;
    slot.style = this._styleOf(opts);
    slot.leak = Number(opts?.leak) > 0 ? Number(opts.leak) : fxRandom.range(3.4, 4.8);
    slot.dur = Number(opts?.duration) > slot.leak ? Number(opts.duration) : slot.leak + fxRandom.range(6, 9);
    // IMPULS: zapaść → błysk → przepięcie po kadłubie (reach — jak daleko od dyszy, width — pas w poprzek) → cisza
    if (slot.style === DAMAGE_STYLE.IMPULS) slot.dur = Number(opts?.duration) > 1 ? Number(opts.duration) : PULSE_COLLAPSE + fxRandom.range(7, 9);
    slot.phase = 0;
    slot.reach = Number(opts?.reach) > 0 ? Number(opts.reach) : 30 * radius;
    slot.width = Number(opts?.width) > 0 ? Number(opts.width) : 8 * radius;
    // odsunięcie dyszy od osi kadłuba (wzdłuż prostopadłej (−dy, dx)) — pas przepięcia leży na osi kadłuba, nie dyszy
    slot.lat = ox * -dy + oy * dx;
    // dwa pęknięcia osłony po przeciwnych stronach osi wydechu
    slot.sideA[0] = fxRandom.range(0.95, 1.75);
    slot.sideA[1] = -fxRandom.range(0.95, 1.75);
    slot.sidePh[0] = fxRandom.range(0, 6.283);
    slot.sidePh[1] = fxRandom.range(0, 6.283);
    slot.distAcc = 0; slot.stampAcc = 0;
    slot.arcT = slot.style === DAMAGE_STYLE.IMPULS ? 0 : fxRandom.range(0.2, 0.6);
    slot.flareT = fxRandom.range(0.3, 0.9);
    setupVentProfile(slot.prof, seedInt, slot.leak, 1.2);
    writeEnginePalette(slot.pal, opts?.palette);
    ActiveCarrier.set(nosnik(writeCarrier(entity, x, y, false, _carrier), slot)); KIERUNEK_PIONU.z = slot.dz;
    try {
      if (slot.style === DAMAGE_STYLE.IMPULS) enginePulseStart(this.ctx, slot); else engineBlast(this.ctx, slot);
    } finally { ActiveCarrier.clear(); KIERUNEK_PIONU.z = 0; }
    return slot;
  },

  _stepEngines(dt) {
    const L = this._engines;
    let live = 0;
    for (let i = 0; i < L.length; i++) {
      const v = L[i];
      if (!v.active) continue;
      v.age += dt;
      const e = v.entity;
      const cx = Number(e?.pos?.x ?? e?.x);
      const cy = Number(e?.pos?.y ?? e?.y);
      if (v.age >= v.dur || !e || e.removed || e.dead || !Number.isFinite(cx) || !Number.isFinite(cy)) {
        v.active = false; v.entity = null; v.power = 0;
        continue;
      }
      live++;
      const a = Number(e.angle) || 0;
      const c = Math.cos(a); const s = Math.sin(a);
      v.x = cx + v.lx * c - v.ly * s;
      v.y = cy + v.lx * s + v.ly * c;
      v.nx = v.lnx * c - v.lny * s;
      v.ny = v.lnx * s + v.lny * c;
      if (!(dt > 0) || !this._inView(v.x, v.y)) continue;
      const cl = e.__cloakLook;
      if (cl && cl.active && cl.vis < 0.5) continue;
      ActiveCarrier.set(nosnik(writeCarrier(e, v.x, v.y, false, _carrier), v)); KIERUNEK_PIONU.z = v.dz;
      try {
        v.power = v.style === DAMAGE_STYLE.IMPULS ? enginePulseStep(this.ctx, v, dt) : engineStep(this.ctx, v, dt);
      } finally { ActiveCarrier.clear(); KIERUNEK_PIONU.z = 0; }
    }
    this.stats.engines = live;
  },

  /**
   * HARDPOINT: stanowisko broni encji `entity` wyrwane z gniazda. (x, y) — gniazdo w świecie gry, (nx, ny) — kierunek
   * „na zewnątrz” (w tę stronę bije pochodnia i lecą duże szczątki). opts: kind — co odpala: 'kinetic' (naboje:
   * smugowce i pochodnia z magazynu), 'energy' (ogniwa: wyładowania i łuki), 'rocket' (głowice i zerwane rakiety);
   * radius — promień stanowiska [j.] (32), cook — czas odpalania [s], duration — całość z tleniem [s], seed.
   * Zwraca slot emitera albo null. Sam obraz: wieżę zdejmuje gra.
   */
  hardpoint(entity, x, y, nx, ny, opts = null) {
    if (!this.ensure() || !entity) return null;
    const cx = Number(entity.pos?.x ?? entity.x);
    const cy = Number(entity.pos?.y ?? entity.y);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
    const nl = Math.sqrt(nx * nx + ny * ny);
    if (nl > 1e-9) { nx /= nl; ny /= nl; } else { nx = 1; ny = 0; }
    const L = this._hardpoints;
    let slot = null;
    let oldest = null;
    for (let i = 0; i < L.length; i++) {
      const h = L[i];
      if (!h.active && h.flying === 0) { slot = h; break; }
      if (!oldest || h.age / h.dur > oldest.age / oldest.dur) oldest = h;
    }
    if (!slot) slot = oldest;
    const a = Number(entity.angle) || 0;
    const c = Math.cos(a); const s = Math.sin(a);
    const ox = x - cx; const oy = y - cy;
    const radius = Math.max(8, Number(opts?.radius) || HP_REF_RADIUS);
    const seedInt = Number.isFinite(opts?.seed) ? (opts.seed >>> 0) : fxRandom.uint32();
    slot.active = true;
    slot.entity = entity;
    slot.lx = ox * c + oy * s; slot.ly = -ox * s + oy * c;
    slot.lnx = nx * c + ny * s; slot.lny = -nx * s + ny * c;
    slot.x = x; slot.y = y; slot.nx = nx; slot.ny = ny;
    pion(slot, opts);
    slot.age = 0;
    slot.radius = radius;
    slot.scale = radius / HP_REF_RADIUS;
    slot.seed = (seedInt % 9973) / 9973;
    slot.kind = hardpointKind(opts?.kind);
    slot.power = 1;
    const kin = slot.kind === HP_KIND.KINETIC;
    slot.style = this._styleOf(opts);
    const impuls = slot.style === DAMAGE_STYLE.IMPULS;
    // IMPULS: seria krótka jak petardy; GAZ: odpalanie z pochodnią trwa kilka sekund
    const cookDef = impuls
      ? (kin ? fxRandom.range(1.3, 1.9) : (slot.kind === HP_KIND.ENERGY ? fxRandom.range(0.9, 1.4) : fxRandom.range(1.4, 2.0)))
      : (kin ? fxRandom.range(2.8, 4.2) : (slot.kind === HP_KIND.ENERGY ? fxRandom.range(1.8, 2.6) : fxRandom.range(2.4, 3.4)));
    slot.cook = Number(opts?.cook) > 0 ? Number(opts.cook) : cookDef;
    slot.dur = Number(opts?.duration) > slot.cook ? Number(opts.duration) : slot.cook + fxRandom.range(5, 8);
    slot.kick = 0; slot.distAcc = 0; slot.stampAcc = 0; slot.launch = 0;
    slot.arcT = fxRandom.range(0.05, 0.2);
    for (const r of slot.rockets) r.active = false;
    slot.flying = 0;
    const hot = slot.kind === HP_KIND.ENERGY ? CELL_HOT : FIRE_HOT;
    const cool = slot.kind === HP_KIND.ENERGY ? CELL_COOL : FIRE_COOL;
    for (let k = 0; k < 3; k++) { slot.pal.hot[k] = hot[k]; slot.pal.cool[k] = cool[k]; }
    planHardpoint(slot);
    ActiveCarrier.set(nosnik(writeCarrier(entity, x, y, false, _carrier), slot)); KIERUNEK_PIONU.z = slot.dz;
    try {
      if (impuls) hardpointPulse(this.ctx, slot); else hardpointBlast(this.ctx, slot);
    } finally { ActiveCarrier.clear(); KIERUNEK_PIONU.z = 0; }
    return slot;
  },

  /** Rakieta zrywa się z płonącej wyrzutni: start z prędkością punktu kadłuba, kurs na zewnątrz z dużym rozrzutem. */
  _launchRocket(h) {
    let r = null;
    for (const q of h.rockets) if (!q.active) { r = q; break; }
    if (!r) return;
    const a = Math.atan2(h.ny, h.nx) + fxRandom.range(-1.5, 1.5);
    const v0 = fxRandom.range(240, 460);
    r.active = true;
    r.x = h.x; r.y = h.y;
    r.ang = a;
    r.vx = h.cvx + Math.cos(a) * v0;
    r.vy = h.cvy + Math.sin(a) * v0;
    r.spin = fxRandom.range(-5, 5);
    r.spinT = fxRandom.range(0.12, 0.35);
    r.age = 0;
    r.life = fxRandom.range(0.9, 1.7);
    r.pop = fxRandom.next() < 0.6;
    h.flying++;
  },

  /** Zerwane rakiety lecą w świecie (bez nośnika kadłuba): silnik pcha wzdłuż kursu, kurs szarpie — nikt ich nie prowadzi. */
  _stepRockets(h, dt) {
    let flying = 0;
    for (let i = 0; i < h.rockets.length; i++) {
      const r = h.rockets[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
        if (r.pop && this._inView(r.x, r.y)) {
          ActiveCarrier.z = h.zWys ? h.cz : 0;
          try { if (h.style === DAMAGE_STYLE.IMPULS) rocketPulsePop(this.ctx, r, h.scale); else rocketPop(this.ctx, r, h.scale); } finally { ActiveCarrier.z = 0; }
        }
        continue;
      }
      r.spinT -= dt;
      if (r.spinT <= 0) { r.spinT = fxRandom.range(0.12, 0.4); r.spin = fxRandom.range(-6.5, 6.5); }
      r.ang += r.spin * dt;
      const acc = 1500 * dt;
      r.vx += Math.cos(r.ang) * acc;
      r.vy += Math.sin(r.ang) * acc;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      flying++;
      if (dt > 0 && this._inView(r.x, r.y)) {
        ActiveCarrier.z = h.zWys ? h.cz : 0;    // gra 3D: rakieta leci na wysokości stanowiska (demo — płaszczyzna, jak dawniej)
        try { if (h.style === DAMAGE_STYLE.IMPULS) rocketPulseStep(this.ctx, r, h.scale, dt); else rocketStep(this.ctx, r, h.scale, dt); } finally { ActiveCarrier.z = 0; }
      }
    }
    h.flying = flying;
    return flying;
  },

  _stepHardpoints(dt) {
    const L = this._hardpoints;
    let live = 0;
    let rockets = 0;
    for (let i = 0; i < L.length; i++) {
      const v = L[i];
      if (v.flying > 0) rockets += this._stepRockets(v, dt);
      if (!v.active) continue;
      v.age += dt;
      const e = v.entity;
      const cx = Number(e?.pos?.x ?? e?.x);
      const cy = Number(e?.pos?.y ?? e?.y);
      if (v.age >= v.dur || !e || e.removed || e.dead || !Number.isFinite(cx) || !Number.isFinite(cy)) {
        v.active = false; v.entity = null; v.power = 0;
        continue;
      }
      live++;
      const a = Number(e.angle) || 0;
      const c = Math.cos(a); const s = Math.sin(a);
      v.x = cx + v.lx * c - v.ly * s;
      v.y = cy + v.lx * s + v.ly * c;
      v.nx = v.lnx * c - v.lny * s;
      v.ny = v.lnx * s + v.lny * c;
      if (!(dt > 0)) continue;
      const cl = e.__cloakLook;
      const hidden = !this._inView(v.x, v.y) || (cl && cl.active && cl.vis < 0.5);
      nosnik(writeCarrier(e, v.x, v.y, false, _carrier), v);
      v.cvx = _carrier.vx; v.cvy = _carrier.vy; v.cz = _carrier.z;
      if (hidden) {
        // poza kadrem: plan biegnie dalej (bez obrazu), rakiety się nie zrywają
        while (v.popI < v.popN && v.age >= v.pops[v.popI]) v.popI++;
        while (v.rocketI < v.rocketN && v.age >= v.rocketT[v.rocketI]) v.rocketI++;
        continue;
      }
      ActiveCarrier.set(_carrier); KIERUNEK_PIONU.z = v.dz;
      try {
        v.power = v.style === DAMAGE_STYLE.IMPULS ? hardpointPulseStep(this.ctx, v, dt) : hardpointStep(this.ctx, v, dt);
      } finally { ActiveCarrier.clear(); KIERUNEK_PIONU.z = 0; }
      for (let k = 0; k < v.launch; k++) this._launchRocket(v);
    }
    this.stats.hardpoints = live;
    this.stats.rockets = rockets;
  },

  _styleOf(opts) {
    const st = opts?.style ?? this.style;
    return st === DAMAGE_STYLE.IMPULS ? DAMAGE_STYLE.IMPULS : DAMAGE_STYLE.GAZ;
  },

  _inView(x, y) {
    const v = Core3D.fx?.view;
    if (!v || !(v.x1 > v.x0)) return true;
    return x >= v.x0 - VIEW_PAD && x <= v.x1 + VIEW_PAD && y >= v.y0 - VIEW_PAD && y <= v.y1 + VIEW_PAD;
  },

  _stepVents(dt) {
    const V = this._vents;
    let live = 0;
    let emitting = 0;
    // budżet z liczby upustów emitujących w poprzedniej klatce
    this.ctx.budget = Math.min(1, VENT_FULL_RATE / Math.max(1, this._emitting));
    for (let i = 0; i < V.length; i++) {
      const v = V[i];
      if (!v.active) continue;
      v.age += dt;
      const e = v.entity;
      const cx = Number(e?.pos?.x ?? e?.x);
      const cy = Number(e?.pos?.y ?? e?.y);
      if (ventDone(v.prof, v.age) || !e || e.removed || e.dead || !Number.isFinite(cx) || !Number.isFinite(cy)) {
        v.active = false; v.entity = null; v.pressure = 0;
        continue;
      }
      live++;
      const a = Number(e.angle) || 0;
      const c = Math.cos(a); const s = Math.sin(a);
      v.x = cx + v.lx * c - v.ly * s;
      v.y = cy + v.lx * s + v.ly * c;
      v.nx = v.lnx * c - v.lny * s;
      v.ny = v.lnx * s + v.lny * c;
      if (!(dt > 0) || !this._inView(v.x, v.y)) continue;
      // Maskowanie: ukryty kadłub nie zdradza się strugą (jak płonąca wyrwa WeaponFx).
      const cl = e.__cloakLook;
      if (cl && cl.active && cl.vis < 0.5) continue;
      emitting++;
      ActiveCarrier.set(nosnik(writeCarrier(e, v.x, v.y, false, _carrier), v)); KIERUNEK_PIONU.z = v.dz;
      try {
        v.pressure = v.style === DAMAGE_STYLE.IMPULS ? ventPulseStep(this.ctx, v, dt) : ventStep(this.ctx, v, dt);
      } finally { ActiveCarrier.clear(); KIERUNEK_PIONU.z = 0; }
    }
    this._emitting = emitting;
    this.stats.vents = live;
  },

  _stepSpawn(c) {
    // kierunek do słońca w scenie (x, −y świata) z punktu kadru; słońce lekko nad płaszczyzną gry
    const sun = RenderWorld.sun;
    const v = c.view;
    if (sun && v) {
      const mx = (v.x0 + v.x1) * 0.5; const my = (v.y0 + v.y1) * 0.5;
      const dx = Number(sun.x) - mx; const dy = Number(sun.y) - my;
      const l = Math.sqrt(dx * dx + dy * dy);
      if (l > 1) this.jet.setSun(dx / l, -dy / l, 0.32);
    }
    this._stepVents(c.dt);
    this._stepEngines(c.dt);
    this._stepHardpoints(c.dt);
    this.jet.spawn(c.renderer, c.time);
    this.stats.spawned = this.jet.stats.spawned;
    this.stats.dropped = this.jet.stats.dropped;
  },

  _stepUpdate(c) {
    const z = Number(Core3D.activeCam1?.zoom ?? RenderWorld.camera?.zoom);
    this.jet.update(c.renderer, z > 0 ? z : 1);
  },

  /** Liczba czynnych upustów. */
  get ventCount() { return this.stats.vents; },

  /** Nowa gra / sprzątanie sceny: emitery i pula od zera. */
  reset() {
    for (const v of this._vents) { v.active = false; v.entity = null; v.pressure = 0; }
    for (const v of this._engines) { v.active = false; v.entity = null; v.power = 0; }
    for (const v of this._hardpoints) {
      v.active = false; v.entity = null; v.power = 0; v.flying = 0;
      for (const r of v.rockets) r.active = false;
    }
    this.stats.hardpoints = 0;
    this.stats.rockets = 0;
    this.jet?.reset();
    this._emitting = 0;
    this.stats.vents = 0;
    this.stats.engines = 0;
  }
};
