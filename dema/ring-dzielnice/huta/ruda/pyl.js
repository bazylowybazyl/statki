// HUTA — fizyczna ruda: PYŁ (kłęby w barwie rudy przy uderzeniach, u wylotu, pod dzwonem, nad zasuwami i u galerii).
//
// Efekt bez masy: zdarzenia pyłu z symulacji (x, y, z, siła, rodzaj) zamieniane na kłęby — miękkie krążki zwrócone do
// kamery, które rosną, zwalniają i gasną. Cała animacja jest funkcją (chwila narodzin, czas symulacji) liczoną
// w shaderze: CPU pisze rekord tylko przy narodzinach (bufor-pierścień, wysyłka zakresu), w pauzie pył stoi.
// Dwie partie: BG (zasiek, wylot, taśma) i FG (ładownia pod dzwonem — nad statkiem). Jasność pod progiem bloomu,
// mieszanie zwykłe (alfa), bez zapisu głębi. Losowość z haszu numeru kłębu (bez Math.random).
// EGZEMPLARZE (bateria, etap 5b — jak `obraz.js`): węzły i materiał RAZ na moduł (`pylNodes`, `pylMaterial`), wartości
// stanowiska w `userData.rudaPyl` grupy (`RudaPyl.U` — uchwyty `{ value }`); PARTIA (`RudaPylPartia`): kłęby trzech
// stanowisk w jednym rysunku na zestaw (BG, FG) — pierścień stanowiska w zakresie [slot · cap, (slot + 1) · cap), barwa,
// czas i przesunięcie stanowiska w tablicy `rudaPylSlots` (osobny wariant grafu, budowany raz).
import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, If, attribute, cameraProjectionMatrix, clamp, dot, float, instanceIndex, int, length, max, min, mix, modelViewMatrix, sin,
  smoothstep, sqrt, step, uniform, uniformArray, varyingProperty, vec3, vec4
} from 'three/tsl';
import { zbierzZakresy } from '../../../../src/3d/zakresyWysylki.js';
import { PORT_SPACE_LIGHT } from '../../../../src/3d/portBuildings/portBuildings3D.js';
import { EVENT } from './stanowisko.js';

const STRIDE = 12;        // x, y, z, narodziny | vx, vy, vz, życie | rozmiar 0, rozmiar 1, ziarno, krycie
const k7 = (y) => { const d = y.sub(116.0); return max(d, 0.0).mul(0.42).add(min(d, 0.0)); };

const PYL_KEYS = Object.freeze([['time', 4], ['color', 3], ['sunColor', 3], ['ambient', 3], ['sunScreen', 4]]);
/** Zestaw wartości pyłu stanowiska (uchwyty `{ value }` jak dawne `uniform(…)`). */
export function createPylValues() {
  return {
    time: { value: new THREE.Vector4(0, 4, 0, 0) },               // czas symulacji, unoszenie [j./s²]
    color: { value: new THREE.Vector3(0.5, 0.3, 0.2) },
    sunColor: { value: new THREE.Vector3(...PORT_SPACE_LIGHT.sunColor) },
    ambient: { value: new THREE.Vector3(0.16, 0.17, 0.19) },
    sunScreen: { value: new THREE.Vector4(-0.7, 0.7, 0, 0) }      // kierunek ku słońcu na ekranie (x, y)
  };
}
const PYL_DEFAULT = createPylValues();
/** Zestaw wartości dla obiektu: `userData.rudaPyl` obiektu albo przodka; brak — domyślne. */
export function pylStateOf(object) {
  for (let o = object; o; o = o.parent) {
    const s = o.userData && o.userData.rudaPyl;
    if (s) return s;
  }
  return PYL_DEFAULT;
}
let _nodes = null;
/** Węzły uniformów pyłu — raz na moduł. */
export function pylNodes() {
  if (_nodes) return _nodes;
  const N = {};
  for (const [k, n] of PYL_KEYS) N[k] = uniform(n === 3 ? new THREE.Vector3(0, 0, 0) : new THREE.Vector4(0, 0, 0, 0)).onObjectUpdate((f) => pylStateOf(f.object)[k].value);
  _nodes = N;
  return N;
}
/** Partia: najwięcej stanowisk, wpisy vec4 na stanowisko (0 — barwa + czas, 1 — przesunięcie x, z). */
export const PYL_SLOTS = 3;
const PYL_SLOT_W = 2;
let _slotNodes = null;
export function pylSlotNodes() {
  if (_slotNodes) return _slotNodes;
  const values = [];
  for (let i = 0; i < PYL_SLOTS * PYL_SLOT_W; i++) values.push(new THREE.Vector4(0, 0, 0, 0));
  const arr = uniformArray(values, 'vec4').setName('rudaPylSlots');
  const bounds = uniform(new THREE.Vector4(0, 0, 0, 0)).onObjectUpdate((f) => f.object.userData.rudaPylB);
  _slotNodes = { arr, values, bounds };
  return _slotNodes;
}

function dustMaterial(U0, slots = false) {
  const vUv = varyingProperty('vec2', 'vPyUv');
  const vA = varyingProperty('vec4', 'vPyA');       // krycie, wiek 0…1, ziarno, strefa ładowni (kłąb przy płaskim dnie)
  const vC = slots ? varyingProperty('vec3', 'vPyC') : null;
  const vertex = Fn(() => {
    let U = U0;
    let off = null;
    if (slots) {
      // stanowisko z indeksu instancji (granice w uniformie obiektu), barwa i czas stanowiska, przesunięcie stanowiska
      const S = pylSlotNodes();
      const fi = float(0.0).toVar();
      fi.assign(float(instanceIndex));
      const slot = float(0.0).toVar();
      slot.assign(step(S.bounds.x, fi).add(step(S.bounds.y, fi)));
      const e0 = vec4(0.0).toVar();
      e0.assign(S.arr.element(int(slot.mul(PYL_SLOT_W))));
      off = vec4(0.0).toVar();
      off.assign(S.arr.element(int(slot.mul(PYL_SLOT_W).add(1.0))));
      vC.assign(e0.xyz);
      U = { ...U0, time: vec4(e0.w, U0.time.y, U0.time.z, U0.time.w) };
    }
    const p = attribute('position', 'vec3');
    const iA = attribute('iA', 'vec4');
    const iB = attribute('iB', 'vec4');
    const iC = attribute('iC', 'vec4');
    const age = float(0.0).toVar();
    age.assign(U.time.x.sub(iA.w));
    const u = float(0.0).toVar();
    u.assign(age.div(max(iB.w, 1e-3)));
    // ruch: rozpęd gaśnie (opór), potem powolne unoszenie
    const k = float(0.0).toVar();
    k.assign(float(1.0).sub(clamp(u, 0.0, 1.0).mul(0.5)));
    const c = vec3(0.0).toVar();
    c.assign(iA.xyz.add(iB.xyz.mul(age.mul(k))).add(vec3(0.0, age.mul(age).mul(U.time.y), 0.0)));
    const size = float(0.0).toVar();
    size.assign(mix(iC.x, iC.y, sqrt(clamp(u, 0.0, 1.0))));
    // ziarno kłębu + 2 = strefa ładowni (wysokość 1:1 nad pokładem, jak ziarna ładowni w `obraz.js`)
    const zone = float(0.0).toVar();
    zone.assign(step(1.5, iC.z));
    const mvC = vec4(0.0).toVar();
    mvC.assign(modelViewMatrix.mul(off ? vec4(c.x.add(off.x), mix(k7(c.y), c.y.sub(116.0), zone), c.z.add(off.y), 1.0) : vec4(c.x, mix(k7(c.y), c.y.sub(116.0), zone), c.z, 1.0)));
    const mv = vec4(0.0).toVar();
    mv.assign(vec4(mvC.xy.add(p.xy.mul(size)), mvC.z, 1.0));
    vUv.assign(p.xy);
    const fade = float(0.0).toVar();
    fade.assign(smoothstep(0.0, 0.12, u).mul(float(1.0).sub(u)).mul(float(1.0).sub(u.mul(0.4))));
    vA.assign(vec4(iC.w.mul(fade), u, iC.z.sub(zone.mul(2.0)), zone));
    const clip = vec4(0.0).toVar();
    clip.assign(cameraProjectionMatrix.mul(mv));
    If(u.lessThan(0.0).or(u.greaterThan(1.0)).or(iB.w.lessThan(1e-3)), () => { clip.assign(vec4(2.0, 2.0, 2.0, 1.0)); });
    return clip;
  })();
  const fragment = Fn(() => {
    const r = float(0.0).toVar();
    r.assign(length(vUv));
    // kłąb: krążek z postrzępionym brzegiem (trzy fale kąta z ziarna kłębu), gęstszy w środku
    const s = vA.z.mul(37.0);
    const wob = sin(vUv.x.mul(5.1).add(s)).mul(sin(vUv.y.mul(4.3).add(s.mul(1.7)))).mul(0.16).add(sin(vUv.x.mul(9.7).sub(vUv.y.mul(8.3)).add(s.mul(0.6))).mul(0.07));
    const d = float(0.0).toVar();
    d.assign(float(1.0).sub(smoothstep(0.25, 1.0, r.add(wob))));
    const a = float(0.0).toVar();
    // kłąb nad płaskim dnem ładowni: dolna połowa krążka gaśnie — dno nie przecina go twardą poziomą krawędzią
    a.assign(d.mul(d).mul(vA.x).mul(mix(float(1.0), smoothstep(-0.7, 0.2, vUv.y), vA.w)));
    // światło: słońce z boku rozjaśnia jedną stronę kłębu, środek ciemniejszy
    const side = float(0.0).toVar();
    side.assign(dot(vUv, U0.sunScreen.xy).mul(0.22).add(0.86));
    const col = vec3(0.0).toVar();
    col.assign((slots ? vC : U0.color).mul(U0.sunColor.mul(0.6).add(U0.ambient)).mul(side).mul(mix(float(0.8), float(1.0), r)));
    col.assign(min(col, vec3(0.8)));
    return vec4(col, clamp(a, 0.0, 1.0));
  })();
  const m = new NodeMaterial();
  m.name = slots ? 'RudaPylPartia' : 'RudaPyl';
  m.vertexNode = vertex;
  m.fragmentNode = fragment;
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.fog = false;
  m.lights = false;
  m.toneMapped = false;
  return m;
}

const hash01 = (n) => {
  let t = (n + 0x6D2B79F5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const QUAD = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]);
let _mat = null;
let _slotMat = null;
/** Materiał pyłu (jeden graf na moduł); `slots` — wariant partii stanowisk. */
export function pylMaterial(slots = false) {
  if (slots) return _slotMat || (_slotMat = dustMaterial(pylNodes(), true));
  return _mat || (_mat = dustMaterial(pylNodes()));
}
/** Partia kłębów pyłu: rysunek na zestaw (BG, FG) dla `slots` stanowisk, rekordy w buforze z rysunkiem. */
function dustMesh(cap, key, material) {
  const data = new Float32Array(cap * STRIDE);
  const buf = new THREE.InstancedInterleavedBuffer(data, STRIDE);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(QUAD, 3));
  g.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, 0));
  g.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, 4));
  g.setAttribute('iC', new THREE.InterleavedBufferAttribute(buf, 4, 8));
  g.instanceCount = cap;
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 30;
  return { data, buf, mesh };
}

export class RudaPyl {
  /**
   * @param {object} o  bgGroup, fgGroup — grupy w układzie „hub”; cap — kłębów na partię; (bateria) `partia` + `slot` —
   *                    kłęby w pierścieniu stanowiska w partii (`RudaPylPartia`), bez własnych siatek
   */
  constructor({ bgGroup, fgGroup, cap = 384, partia = null, slot = 0 }) {
    this.partia = partia;
    this.slot = slot;
    this.cap = partia ? partia.cap : cap;
    // zestaw wartości stanowiska (węzły i materiał wspólne — `pylNodes`, `pylMaterial`)
    this.U = createPylValues();
    this.material = pylMaterial();
    this.sets = {};
    for (const [key, group] of [['bg', bgGroup], ['fg', fgGroup]]) {
      if (partia) {
        const P = partia.sets[key];
        this.sets[key] = { data: P.data, buf: P.buf, mesh: null, head: 0, base: slot * this.cap };
        continue;
      }
      const d = dustMesh(this.cap, key, this.material);
      d.mesh.name = `Ruda_pyl_${key}`;
      d.mesh.userData.rudaPyl = this.U;
      group.add(d.mesh);
      this.sets[key] = { data: d.data, buf: d.buf, mesh: d.mesh, head: 0, base: 0 };
    }
    this.serial = 1;
    this.amount = 0.6;
    this.spawned = 0;
    this.budget = 0;
    this.setLayers(1, 2);
    if (partia) partia.attach(slot, this);
  }

  setLayers(bg, fg) {
    if (this.sets.bg.mesh) this.sets.bg.mesh.layers.set(bg);
    if (this.sets.fg.mesh) this.sets.fg.mesh.layers.set(fg);
  }

  warmupMeshes() { return this.sets.bg.mesh ? [this.sets.bg.mesh, this.sets.fg.mesh] : []; }

  /** Barwa i ilość pyłu rudy. */
  setOre(ore) {
    this.U.color.value.set(...ore.dustColor);
    this.amount = ore.dust;
    if (this.partia) this.partia.sync(this.slot, this);
  }

  reset() {
    for (const s of Object.values(this.sets)) {
      const o = s.base * STRIDE;
      s.data.fill(0, o, o + this.cap * STRIDE);
      s.head = 0;
      zbierzZakresy(s.buf, o, this.cap * STRIDE);
    }
  }

  _put(key, x, y, z, t, vx, vy, vz, life, s0, s1, alpha) {
    const S = this.sets[key];
    const o = (S.base + S.head) * STRIDE;
    const d = S.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t;
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life;
    d[o + 8] = s0; d[o + 9] = s1; d[o + 10] = hash01(this.serial * 31 + 7) * 0.999 + (key === 'fg' ? 2 : 0); d[o + 11] = alpha;
    zbierzZakresy(S.buf, o, STRIDE);
    S.head = (S.head + 1) % this.cap;
    this.spawned++;
  }

  /**
   * Zdarzenia pyłu z migawki (`n` rekordów 5 × f32) w chwili `t` symulacji; `jet` — oś strugi u wylotu (x, y, z),
   * `stepSim` — długość kroku symulacji [s] (budżet kłębów rośnie z czasem, nie z liczbą migawek).
   */
  spawn(events, n, t, jet, stepSim) {
    const A = this.amount;
    // uderzenia: z setek zdarzeń na krok wybierane najsilniejsze w ramach budżetu ~70 kłębów na sekundę
    this.budget = Math.min(6, this.budget + stepSim * 70 * (0.35 + 0.65 * A));
    for (let i = 0; i < n; i++) {
      const o = i * 5;
      const x = events[o];
      const y = events[o + 1];
      const z = events[o + 2];
      const f = events[o + 3];
      const kind = events[o + 4];
      const id = this.serial++;
      const h1 = hash01(id * 3 + 1);
      const h2 = hash01(id * 3 + 2);
      const h3 = hash01(id * 3 + 3);
      const ang = h1 * 6.2831853;
      if (kind === EVENT.IMPACT || kind === EVENT.HOLD) {
        if (this.budget < 1 || h2 > f * 2.2 + 0.08) continue;
        this.budget -= 1;
        const sp = 14 + 46 * f;
        this._put(kind === EVENT.HOLD ? 'fg' : 'bg', x, y + 3, z, t, Math.cos(ang) * sp, 10 + 34 * f + 14 * h3, Math.sin(ang) * sp,
          1.0 + 1.1 * h3, 6 + 8 * f, 20 + 34 * f + 14 * h1, (0.1 + 0.2 * f) * (0.45 + 0.55 * A));
      } else if (kind === EVENT.SPOUT) {
        // u wylotu: smuga niesiona strugą
        const jx = jet ? jet[0] : 0;
        const jy = jet ? jet[1] : 0;
        const jz = jet ? jet[2] : -1;
        // kłąb rodzi się u UJŚCIA strugi (koniec dyszy z klapą, ok. 64 j. od osi wylotu wzdłuż strugi), nie nad bębnem
        const sp = 110 + 60 * h2;
        this._put('bg', x + jx * 64, y + jy * 64 - 6, z + jz * 64, t, jx * sp + Math.cos(ang) * 10, jy * sp + 2, jz * sp + Math.sin(ang) * 10,
          0.8 + 0.5 * h3, 10, 30 + 14 * h1, 0.11 * (0.4 + 0.6 * A));
      } else if (kind === EVENT.BELL) {
        // przy krawędzi dzwonu: pierścień pyłu wzbijanego prądem przy powierzchni — kłąb rodzi się tuż poza obręczą,
        // wiruje wokół osi i jest wciągany pod krawędź (strefa ładowni — wysokość 1:1 względem pokładu)
        const br = 36 + 16 * h2;
        this._put('fg', x + Math.cos(ang) * br, y - 4, z + Math.sin(ang) * br, t, -Math.cos(ang) * 30 - Math.sin(ang) * 26, 5 + 9 * h3, -Math.sin(ang) * 30 + Math.cos(ang) * 26,
          0.7 + 0.5 * h3, 11, 30 + 14 * h1, 0.3 * (0.45 + 0.55 * A));
      } else if (kind === EVENT.GATE) {
        this._put('bg', x + (h1 - 0.5) * 40, y + 6, z + (h2 - 0.5) * 40, t, (h1 - 0.5) * 20, 16 + 12 * h3, (h2 - 0.5) * 20,
          1.6 + 0.8 * h3, 14, 60 + 30 * h1, 0.13 * (0.4 + 0.6 * A));
      } else if (kind === EVENT.FURNACE) {
        // przesyp do kosza pieca: kłąb wypływa spod okapu od strony taśmy — nisko (okap ma spód 40 j. nad taśmą),
        // krótko i prawie poziomo, żeby nie wychodził ponad dach okapu
        if (h2 > 0.35) continue;
        this._put('bg', x + (h1 - 0.5) * 30, y - 6, z + 46, t, (h1 - 0.5) * 14, 1 + 3 * h3, 26 + 22 * h2,
          0.8 + 0.4 * h3, 10, 24 + 10 * h1, 0.14 * (0.4 + 0.6 * A));
      }
    }
  }

  /** Czas symulacji klatki i kierunek ku słońcu na ekranie (jednostkowy, x w prawo, y w górę). */
  frame(time, sunX = -0.7, sunY = 0.7) {
    this.U.time.value.x = time;
    this.U.sunScreen.value.set(sunX, sunY, 0, 0);
    if (this.partia) this.partia.sync(this.slot, this);
  }
}

/**
 * PARTIA PYŁU stanowisk (bateria): dwa rysunki (BG, FG) na wszystkie stanowiska. Pierścień stanowiska `slot` leży
 * w zakresie [slot · cap, (slot + 1) · cap) bufora; barwa pyłu, czas symulacji i przesunięcie stanowiska — `rudaPylSlots`.
 * Słońce na ekranie, barwa słońca i otoczenia — zestaw wartości partii (`userData.rudaPyl` siatek: zestaw stanowiska 0).
 */
export class RudaPylPartia {
  constructor({ bgGroup, fgGroup, cap = 384, slots = PYL_SLOTS }) {
    if (slots > PYL_SLOTS) throw new Error(`partia pyłu: najwyżej ${PYL_SLOTS} stanowiska`);
    this.cap = cap;
    this.slots = slots;
    this.S = pylSlotNodes();
    this.material = pylMaterial(true);
    this.U = null;
    this.sets = {};
    this.dx = new Float64Array(PYL_SLOTS);
    for (const [key, group] of [['bg', bgGroup], ['fg', fgGroup]]) {
      const d = dustMesh(cap * slots, key, this.material);
      d.mesh.name = `Ruda_partia_pyl_${key}`;
      d.mesh.userData.rudaPylB = new THREE.Vector4(cap, 2 * cap, 0, 0);
      group.add(d.mesh);
      this.sets[key] = d;
    }
    this.setLayers(1, 2);
  }

  /** Stanowisko `slot`: przesunięcie w układzie partii; zestaw wartości stanowiska 0 = słońce i otoczenie partii. */
  attach(slot, pyl) {
    if (!this.U) {
      this.U = pyl.U;
      for (const s of Object.values(this.sets)) s.mesh.userData.rudaPyl = pyl.U;
    }
    this.sync(slot, pyl);
  }
  setOffset(slot, dx) {
    this.dx[slot] = dx;
    this.S.values[slot * PYL_SLOT_W + 1].set(dx, 0, 0, 0);
  }
  /** Barwa pyłu i czas symulacji stanowiska. */
  sync(slot, pyl) {
    const c = pyl.U.color.value;
    this.S.values[slot * PYL_SLOT_W].set(c.x, c.y, c.z, pyl.U.time.value.x);
  }

  setLayers(bg, fg) {
    this.sets.bg.mesh.layers.set(bg);
    this.sets.fg.mesh.layers.set(fg);
  }

  warmupMeshes() { return [this.sets.bg.mesh, this.sets.fg.mesh]; }
}
