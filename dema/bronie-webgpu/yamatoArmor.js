// Fragmenty poszycia w lokalnym układzie celu. Wspólna siatka rysuje cień,
// blachę i grubość rozdarcia. UV lica pochodzą z miejsca sprzed odgięcia.
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, attributeArray, instanceIndex, uint, float, vec2, vec3, vec4,
  positionGeometry, modelWorldMatrix, varyingProperty, texture, frontFacing, select, mix, smoothstep,
  min, max, abs, sin, cos, dot, clamp, fract, pow, normalize, length
} from 'three/tsl';
import { fxRandom } from '../../src/3d/fx/fxRandom.js';
import { zbierzZakres } from '../../src/3d/zakresyWysylki.js';

const CAP = 40;
const OPEN_DELAY = 0.045;
const MATCH_RADIUS = 52;
const STRIDE = 16;

function armorGeometry() {
  // Wiersze od zawiasu do rozdartego brzegu. Ostatni ma wyłamany narożnik.
  const rows = [
    [[0, -0.38], [0, -0.21], [0, -0.08], [0, 0.14], [0, 0.22], [0, 0.38]],
    [[0.42, -0.49], [0.42, -0.24], [0.42, -0.10], [0.42, 0.12], [0.42, 0.20], [0.42, 0.49]],
    [[0.74, -0.45], [0.74, -0.22], [0.74, -0.08], [0.74, 0.13], [0.74, 0.22], [0.74, 0.41]],
    [[0.95, -0.50], [0.91, -0.26], [1.06, -0.12], [0.80, 0.09], [0.92, 0.22], [0.87, 0.33]]
  ];
  const xyz = [], kinds = [];
  function vertex(p, z, kind) { xyz.push(p[0], p[1], z); kinds.push(kind); }
  function quad(a, b, c, d, kind) {
    for (const v of [a, b, c, a, c, d]) vertex(v[0], v[1], kind);
  }
  for (const kind of [0, 1]) {
    for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < rows[r].length - 1; j++) {
      quad([rows[r][j], 1], [rows[r + 1][j], 1],
        [rows[r + 1][j + 1], 1], [rows[r][j + 1], 1], kind);
    }
  }
  const outline = [...rows.map(row => row[0]), ...rows.at(-1).slice(1),
    rows[2].at(-1), rows[1].at(-1), ...rows[0].slice().reverse()];
  for (let j = 1; j < outline.length; j++) {
    const a = outline[j - 1], b = outline[j];
    quad([a, 1], [b, 1], [b, -1], [a, -1], 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('plateKind', new THREE.Float32BufferAttribute(kinds, 1));
  return geo;
}

function armorMaterial(hull, state, sunDir, sunPower, lightsOn) {
  const panel = varyingProperty('vec4', 'vYamPanel'); // u, v, rodzaj, normalna.z
  const texUV = varyingProperty('vec4', 'vYamTex');  // UV oryginalnej blachy i rzutu cienia
  const light = varyingProperty('vec4', 'vYamLight'); // żar, błysk, widoczność, światło kierunkowe
  const highlight = varyingProperty('float', 'vYamSpec');
  const size = vec2(hull.w, hull.h);
  const mat = new THREE.NodeMaterial();
  mat.side = THREE.DoubleSide;
  mat.forceSinglePass = true;
  mat.transparent = true;
  mat.positionNode = Fn(() => {
    const i = instanceIndex.mul(uint(4));
    const hinge = state.element(i).toVar();
    const shape = state.element(i.add(uint(1))).toVar(); // długość, szerokość, skos, ziarno
    const move = state.element(i.add(uint(2))).toVar(); // zgięcie, przesunięcia, obrót w płaszczyźnie
    const energy = state.element(i.add(uint(3))).toVar();
    const sun = vec3(dot(modelWorldMatrix.element(0).xyz, sunDir),
      dot(modelWorldMatrix.element(1).xyz, sunDir), sunDir.z).toVar();
    const g = positionGeometry;
    const kind = attribute('plateKind', 'float');
    const n = hinge.zw;
    const t = vec2(n.y.negate(), n.x);
    const cross = g.y.mul(shape.y).add(g.x.mul(shape.z)).add(sin(g.x.mul(5).add(shape.w)).mul(g.x).mul(2));
    const u = g.x.add(g.x.mul(g.x).mul(sin(g.y.mul(13).add(shape.w))).mul(0.12));
    const original = hinge.xy.add(n.mul(u.mul(shape.x))).add(t.mul(cross));
    // Dwa załamania. Czubek zawija się mocniej i odsłania żebrowany spód.
    const inner = min(u, 0.42).mul(shape.x);
    const outer = max(u.sub(0.42), 0).mul(shape.x);
    const a = move.x.mul(0.63);
    const b = move.x.mul(1.13).add(move.x.mul(g.y).mul(0.25));
    const tilt = select(g.x.lessThan(0.42), a, b);
    const depth = g.z.mul(1.35);
    const span = inner.mul(cos(a)).add(outer.mul(cos(b))).sub(depth.mul(sin(tilt)));
    const z = max(0.2, inner.mul(sin(a)).add(outer.mul(sin(b))).add(depth.mul(cos(tilt))).add(2.5).add(energy.w));
    const axis = n.mul(cos(move.w)).add(t.mul(sin(move.w)));
    const side = vec2(axis.y.negate(), axis.x);
    const xy = hinge.xy.add(n.mul(move.y)).add(t.mul(move.z)).add(axis.mul(span)).add(side.mul(cross));
    const shadow = xy.sub(sun.xy.mul(z).div(max(0.25, sun.z)));
    panel.assign(vec4(g.xy, kind, cos(tilt)));
    texUV.assign(vec4(original.div(size).add(0.5), shadow.div(size).add(0.5)));
    light.assign(vec4(energy.x, energy.y.mul(lightsOn), energy.z,
      cos(tilt).mul(sun.z).sub(sin(tilt).mul(dot(axis, sun.xy)))));
    const half = normalize(sun.add(vec3(0, 0, 1)));
    highlight.assign(abs(cos(tilt).mul(half.z).sub(sin(tilt).mul(dot(axis, half.xy)))));
    return select(kind.lessThan(0.5), vec3(shadow, 0.35), vec3(xy, z));
  })();
  mat.fragmentNode = Fn(() => {
    const u = panel.x, v = panel.y;
    const face = texture(hull.material.map, texUV.xy);
    const out = vec4(0).toVar();
    If(panel.z.lessThan(0.5), () => {
      const skin = texture(hull.material.map, texUV.zw).a;
      const hole = hull.material._sampleDamage(texUV.zw).z;
      const alpha = smoothstep(0.4, 0.7, skin).mul(float(1).sub(smoothstep(0.36, 0.6, hole)));
      out.assign(vec4(0.008, 0.009, 0.016, alpha.mul(light.z).mul(min(sunPower, 1)).mul(0.63)));
    }).Else(() => {
      const grainUV = texUV.xy.mul(size);
      const patina = texture(hull.material.noiseTex, grainUV.mul(0.032)).r;
      const scuff = texture(hull.material.noiseTex, grainUV.mul(vec2(0.12, 0.027))).g;
      const ribDist = abs(fract(v.mul(2.45).add(u.mul(0.13)).add(0.42)).sub(0.5));
      const ribs = float(1).sub(smoothstep(0.024, 0.075, ribDist));
      const rivet = length(vec2(u.sub(0.31), abs(v).sub(0.27)));
      const rivetLip = smoothstep(0.019, 0.035, rivet).mul(float(1).sub(smoothstep(0.037, 0.055, rivet)));
      const grain = dot(face.rgb, vec3(0.28, 0.56, 0.16));
      const back = mix(vec3(0.027, 0.035, 0.048), vec3(0.13, 0.096, 0.077), patina)
        .mul(grain.mul(1.8).add(scuff.mul(0.75)).add(0.26))
        .add(ribs.mul(scuff.mul(0.085).add(0.018))).add(rivetLip.mul(0.12))
        .mul(smoothstep(0.012, 0.03, rivet).mul(0.70).add(0.30));
      const top = mix(vec3(0.16, 0.13, 0.10), face.rgb, face.a).mul(0.78);
      const side = panel.z.greaterThan(1.5);
      const base = select(side, vec3(0.22, 0.17, 0.13), select(frontFacing, top, back));
      const lambert = max(0.0, select(frontFacing, light.w, light.w.negate()));
      const corner = clamp(u.mul(0.82).add(v.mul(0.45)), 0, 1);
      const hot = light.x.mul(corner.mul(0.8).add(0.3));
      const filament = hot.mul(hot).mul(vec3(1.65, 0.30, 0.035)).add(vec3(0.18, 0.013, 0.002).mul(hot))
        .mul(patina.mul(0.9).add(0.25));
      const glint = select(side, float(1.15), select(frontFacing, float(0.18), ribs.mul(0.5).add(0.6)));
      const color = base.mul(lambert.mul(sunPower).mul(0.9).add(0.43))
        .add(vec3(0.63, 0.71, 0.76).mul(pow(clamp(highlight, 0, 1), 16)).mul(scuff)
          .mul(sunPower).mul(select(side, float(0.8), ribs.mul(0.33).add(rivetLip).add(0.15))))
        .add(filament.mul(select(side, float(1.0), ribs.mul(0.15))))
        .add(vec3(0.32, 0.80, 1.2).mul(light.y).mul(glint));
      out.assign(vec4(color, light.z));
    });
    out.a.lessThan(0.015).discard();
    return out;
  })();
  return mat;
}

export class YamatoArmor {
  constructor(hull, sunDir, sunPower, lightsOn, sound) {
    this.hull = hull;
    this.sound = sound;
    this.slots = Array.from({ length: CAP }, () => ({ active: false }));
    this.local = { x: 0, y: 0 };
    this.world = { x: 0, y: 0 };
    this.state = attributeArray(CAP * 4, 'vec4').setName('yamatoArmor');
    this.mesh = new THREE.Mesh(armorGeometry(), armorMaterial(hull, this.state, sunDir, sunPower, lightsOn));
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = hull.mesh.renderOrder + 1;
    this.mesh.name = 'Yamato — płyty pancerza';
    hull.mesh.add(this.mesh);
  }

  reset() {
    for (const s of this.slots) s.active = false;
    this.mesh.count = 0;
  }

  hit(hit, projectile) {
    const h = this.hull;
    const p = h.toLocal(hit.x, hit.y, this.local);
    let nearest = null, best = MATCH_RADIUS * MATCH_RADIUS;
    let free = null, oldest = this.slots[0], inBreach = false;
    for (const s of this.slots) {
      if (!s.active) { free ??= s; continue; }
      if (s.age > oldest.age || !oldest.active) oldest = s;
      const dx = p.x - s.x, dy = p.y - s.y;
      const d2 = dx * dx + dy * dy;
      if (s.flight >= 0 && d2 < 32 * 32) inBreach = true;
      if (d2 < 10000 && s.flight < 0) s.flash = Math.max(s.flash, 1.35 * (1 - d2 / 10000));
      if (d2 < best && s.flight < 0) { nearest = s; best = d2; }
    }
    if (nearest) {
      nearest.hits++;
      nearest.heat = Math.max(nearest.heat, 0.9);
      if (nearest.hits === 3) {
        nearest.flight = 0;
        // Po wyrwaniu łączymy stare nacięcie z rzeczywistym miejscem trzeciego trafienia.
        const mid = h.toWorld((nearest.x + p.x) / 2, (nearest.y + p.y) / 2, this.world);
        const first = h.toWorld(nearest.x, nearest.y, this.local);
        h.stamp(mid.x, mid.y, 23, 0.85, 0.9, 0.98, 0,
          hit.x - first.x, hit.y - first.y, 1 + Math.sqrt(best) / 52);
        this.sound.play('tear');
      }
      return;
    }
    if (inBreach) return;
    const s = free || oldest;
    const c = Math.cos(h.angle), a = Math.sin(h.angle);
    const nx = hit.nx * c + hit.ny * a, ny = hit.nx * a - hit.ny * c;
    const speed = Math.sqrt(projectile.vx ** 2 + projectile.vy ** 2) || 1;
    const slide = (projectile.vy * hit.nx - projectile.vx * hit.ny) / speed;
    Object.assign(s, { active: true, x: p.x, y: p.y, nx, ny, age: 0, hits: 1,
      length: 38 + fxRandom.next() * 13, width: 40 + fxRandom.next() * 16,
      skew: slide * 15 + (fxRandom.next() - 0.5) * 8, seed: fxRandom.next() * 6.28,
      flight: -1, heat: 0, flash: 0.25, angle: 0, opened: false });
  }

  update(dt) {
    const h = this.hull, data = this.state.value.array;
    let count = 0;
    for (const s of this.slots) {
      if (!s.active) continue;
      s.age += dt;
      if (s.flight >= 0) s.flight += dt;
      if (s.flight >= 1.6) continue; // Wyrwana płyta pozostaje wyrwą aż do naprawy.
      const t = Math.max(0, s.age - OPEN_DELAY);
      if (!s.opened && t > 0) {
        s.opened = true;
        s.heat = 1.25;
        const p = h.toWorld(s.x - s.nx * 14, s.y - s.ny * 14, this.world);
        if (this.mesh.visible) {
          h.stamp(p.x, p.y, 25, 0.92, 0.85, 0.94, 0);
          this.sound.play('fold');
        }
      }
      s.heat *= Math.exp(-dt * 1.55);
      const f = Math.max(0, s.flight);
      const lift = 1 - Math.exp(-t * 18);
      s.angle = lift * (s.hits === 1 ? 1.62 : 2.04) + 0.17 * Math.sin(t * 42) * Math.exp(-t * 11);
      const k = count++ * STRIDE;
      data[k] = s.x - s.nx * s.length * 0.86; data[k + 1] = s.y - s.ny * s.length * 0.86;
      data[k + 2] = s.nx; data[k + 3] = s.ny;
      data[k + 4] = s.length; data[k + 5] = s.width; data[k + 6] = s.skew; data[k + 7] = s.seed;
      data[k + 8] = s.angle + f * 5.2;
      data[k + 9] = f * 195; data[k + 10] = f * (s.skew * 3 + 22);
      data[k + 11] = f * (s.seed < 3.14 ? 1.8 : -1.8);
      data[k + 12] = s.heat; data[k + 13] = s.flash;
      data[k + 14] = Math.min(1, (1.6 - f) * 4);
      data[k + 15] = f * 78;
      s.flash *= Math.exp(-dt * 32);
    }
    this.mesh.count = count;
    if (count) zbierzZakres(this.state.value, 0, count * STRIDE);
  }
}
