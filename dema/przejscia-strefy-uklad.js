// ============================================================
// Przejścia strefy — SCENA ZASTĘPCZA „układ / bitwa” (dema/przejscia-strefy.html). Udaje widok gry z góry
// tylko po to, żeby było widać STYK efektów przejść z istniejącym skokiem gracza „jak w Gwiezdnych Wojnach”
// (reguła `warp-efekty`): gwiazdy tła rozciągane w smugi wzdłuż kursu, kadr obrócony kursem w górę, smuga
// światła przy kopie, wyjście z warpa ze smugą zatrzaskującą się w kadłub, przylot wrogów. To NIE jest kod
// do gry — w grze te rzeczy rysuje gra (WarpNurt, warpSW, kadłuby).
//
// Wszystko w px CSS ekranu (y w dół); wierzchołki liczą pozycję obcinania same (bez kamery).
//   • tło: trzy warstwy gwiazd w kolumnach wzdłuż kursu (świat stoi, kadr obraca `roll`, kamera jedzie `cam`),
//     blask gwiazdy układu, słaba mgiełka w barwie tła strefy (bitwa);
//   • kwady: sprite'y (Atlas, okręty piratów) i światła addytywne (dysze, smugi, błyski) — instancje z atrybutów.
// ============================================================
import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, clamp, cos, dot, exp, float, floor, int, length, max, mix, positionGeometry, screenCoordinate, sin,
  smoothstep, step, texture, uint, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { acesGryInv } from '../src/3d/skybake/skyGameColor.js';

const url = (p) => new URL(p, import.meta.url).href;
const SPRITE_CAP = 12;
const LIGHT_CAP = 32;
/** Warstwy gwiazd: kolumna [px], okres wzdłuż kursu [px], paralaksa, promień [px], jasność. */
const STAR_LAYERS = [
  { w: 13, period: 520, par: 0.35, r: 0.8, gain: 0.5, salt: 3 },
  { w: 21, period: 700, par: 0.6, r: 1.05, gain: 0.8, salt: 17 },
  { w: 37, period: 980, par: 1.0, r: 1.5, gain: 1.4, salt: 29 }
];

const mix32 = (x) => {
  const h = x.toVar();
  h.assign(h.bitXor(h.shiftRight(uint(16))));
  h.assign(h.mul(uint(0x7feb352d)));
  h.assign(h.bitXor(h.shiftRight(uint(15))));
  h.assign(h.mul(uint(0x846ca68b)));
  h.assign(h.bitXor(h.shiftRight(uint(16))));
  return h;
};
const hash1 = (i, salt) => float(mix32(uint(i).mul(uint(0x9e3779b1)).bitXor(uint(salt >>> 0)))).mul(1.0 / 4294967296.0);
const hash2 = (i, j, salt) => float(mix32(uint(i).mul(uint(0x8da6b343)).bitXor(uint(j).mul(uint(0xd8163841))).bitXor(uint(salt >>> 0)))).mul(1.0 / 4294967296.0);

function instancedQuad(cap, attrs) {
  const base = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(base.index);
  geo.setAttribute('position', base.getAttribute('position'));
  const out = {};
  for (const [name, size] of attrs) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size);
    geo.setAttribute(name, a);
    out[name] = a;
  }
  geo.instanceCount = 0;
  return { geo, attrs: out };
}

export class SystemStage {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    this.camera.position.set(0, 0, 5);
    this.U = {
      res: uniform(new THREE.Vector2(1920, 1080)),
      px: uniform(1),
      /** Środek kadru [px bufora], obrót kadru [rad], kamera w polu gwiazd [px CSS]. */
      center: uniform(new THREE.Vector2(960, 540)),
      roll: uniform(0),
      cam: uniform(new THREE.Vector2(0, 0)),
      /** Kurs skoku w świecie (jednostkowy) — wzdłuż niego rozciągają się gwiazdy. */
      course: uniform(new THREE.Vector2(0, -1)),
      /** Smugi gwiazd: długość [px CSS], jasność. */
      stretch: uniform(new THREE.Vector2(0, 1)),
      /** Gwiazda układu: xy [px bufora], promień [px bufora], siła. */
      sun: uniform(new THREE.Vector4(0, 0, 60, 0)),
      sunTint: uniform(new THREE.Vector3(1, 0.9, 0.7)),
      /** Mgiełka tła: barwa i siła (bitwa w strefie — tło strefy). */
      haze: uniform(new THREE.Vector4(0.2, 0.1, 0.3, 0))
    };
    this._buildBackground();
    this._buildSprites();
    this._buildLights();
  }

  _clip(posPx) {
    const U = this.U;
    return vec4(posPx.x.div(U.res.x).mul(2.0).sub(1.0), float(1.0).sub(posPx.y.div(U.res.y).mul(2.0)), 0.0, 1.0);
  }

  _buildBackground() {
    const U = this.U;
    const mat = new THREE.NodeMaterial();
    mat.name = 'PrzejsciaUklad:tlo';
    mat.depthTest = false;
    mat.depthWrite = false;
    mat.vertexNode = vec4(positionGeometry.xy, 0.0, 1.0);
    mat.fragmentNode = Fn(() => {
      const P = screenCoordinate.xy.toVar();
      const rel = P.sub(U.center).div(U.px).toVar();
      const c = cos(U.roll);
      const s = sin(U.roll);
      // ekran → świat: obrót o +roll
      const wr = vec2(rel.x.mul(c).sub(rel.y.mul(s)), rel.x.mul(s).add(rel.y.mul(c))).toVar();
      const perp = vec2(U.course.y.negate(), U.course.x);
      const col = vec3(0.0).toVar();
      for (const L of STAR_LAYERS) {
        const w = wr.add(U.cam.mul(L.par)).toVar();
        const a = dot(w, U.course);
        const v = dot(w, perp);
        const g = v.div(L.w).toVar();
        const ci = floor(g).toVar();
        const ii = int(ci);
        const h1 = hash1(ii, L.salt + 1);
        const h3 = hash1(ii, L.salt + 3);
        const per = hash1(ii, L.salt + 4).mul(0.8).add(0.6).mul(L.period);
        const row0 = a.div(per).add(h3).toVar();
        const row = floor(row0).toVar();
        const ri = int(row);
        const h2 = hash2(ii, ri, L.salt + 2);
        const h0 = hash2(ii, ri, L.salt);
        const da0 = row0.sub(row).sub(0.5).mul(per);
        const dv = g.sub(ci).sub(h1.mul(0.6).add(0.2)).mul(L.w);
        const half = U.stretch.x.mul(L.par).mul(h2.mul(0.8).add(0.6)).mul(0.5);
        const da = max(abs(da0).sub(half), 0.0);
        const r = h2.mul(0.7).add(0.65).mul(L.r);
        const d2 = da.mul(da).add(dv.mul(dv)).div(r.mul(r));
        // Smuga niesie mniej światła na piksel niż punkt (długie linie nie zalewają kadru).
        const b = exp(d2.negate()).mul(h0.mul(h0).mul(h0).mul(0.85).add(0.15)).mul(L.gain).mul(r.div(r.add(half.mul(0.012))));
        col.addAssign(mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.86, 0.68), h2).mul(b));
      }
      col.mulAssign(U.stretch.y);
      // Mgiełka tła (duże plamy, przypięte do świata).
      const hz = wr.add(U.cam.mul(0.2)).div(520.0).toVar();
      const hi = floor(hz).toVar();
      const hf = hz.sub(hi).toVar();
      const hu = hf.mul(hf).mul(vec2(3.0).sub(hf.mul(2.0)));
      const ix = int(hi.x);
      const iy = int(hi.y);
      const n = mix(mix(hash2(ix, iy, 77), hash2(ix.add(1), iy, 77), hu.x), mix(hash2(ix, iy.add(1), 77), hash2(ix.add(1), iy.add(1), 77), hu.x), hu.y);
      col.addAssign(U.haze.rgb.mul(n.mul(n)).mul(U.haze.w));
      // Gwiazda układu.
      const rs = length(P.sub(U.sun.xy)).div(max(U.sun.z, 1.0));
      const core = exp(rs.mul(rs).mul(-3.0)).mul(2.8);
      const halo = exp(rs.mul(-1.6)).mul(0.3);
      col.addAssign(U.sunTint.mul(core.add(halo)).add(vec3(core.mul(0.5))).mul(U.sun.w));
      return vec4(col, 1.0);
    })();
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1000;
    this.scene.add(mesh);
  }

  /** Wierzchołek kwadu: środek (x, y) [px CSS], kąt ekranu, pół-długość i pół-szerokość [px CSS]. */
  _quadPos(center, angle, halfL, halfW, q) {
    const c = cos(angle);
    const s = sin(angle);
    const lx = q.x.mul(halfL);
    const ly = q.y.negate().mul(halfW);
    return center.add(vec2(lx.mul(c).sub(ly.mul(s)), lx.mul(s).add(ly.mul(c)))).mul(this.U.px);
  }

  _buildSprites() {
    const load = (p) => {
      const t = new THREE.TextureLoader().load(url(p));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };
    this.spriteSets = [
      { tex: load('../assets/capital_ship_rect_v1.png'), aspect: 1677 / 3747 },
      { tex: load('../src/assets/ships/piratedestroyer.png'), aspect: 854 / 1840 }
    ].map((set, k) => {
      const { geo, attrs } = instancedQuad(SPRITE_CAP, [['sA', 4], ['sB', 4]]);
      const vUv = varyingProperty('vec2', `vPuUv${k}`);
      const vB = varyingProperty('vec4', `vPuB${k}`);
      const mat = new THREE.NodeMaterial();
      mat.name = `PrzejsciaUklad:sprite${k}`;
      mat.transparent = true;
      mat.depthTest = false;
      mat.depthWrite = false;
      mat.forceSinglePass = true;
      mat.side = THREE.DoubleSide;
      mat.vertexNode = Fn(() => {
        const a = attribute('sA', 'vec4');
        const b = attribute('sB', 'vec4');
        const q = positionGeometry.xy;
        vUv.assign(vec2(q.x.mul(0.5).add(0.5), q.y.mul(0.5).add(0.5)));
        vB.assign(b);
        return this._clip(this._quadPos(a.xy, a.z, a.w.mul(0.5), a.w.mul(0.5 * set.aspect), q));
      })();
      mat.fragmentNode = Fn(() => {
        const t = texture(set.tex, vUv);
        // b: krycie, „kadłub ze światła” 0…1, barwa światła w .zw pomijana (biel-błękit / czerwień z b.z)
        const lit = acesGryInv(clamp(t.rgb.mul(0.95), vec3(0.0), vec3(0.8)));
        const light = mix(vec3(1.2, 1.5, 2.2), vec3(2.2, 0.5, 0.3), vB.z).mul(vB.y);
        return vec4(mix(lit, light, clamp(vB.y, 0.0, 1.0)), t.a.mul(vB.x));
      })();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 10;
      this.scene.add(mesh);
      return { ...set, geo, attrs, mesh, n: 0 };
    });
  }

  _buildLights() {
    const { geo, attrs } = instancedQuad(LIGHT_CAP, [['lA', 4], ['lB', 4], ['lC', 4]]);
    this.lights = { geo, attrs, n: 0 };
    const vQ = varyingProperty('vec2', 'vPuLq');
    const vC = varyingProperty('vec4', 'vPuLc');
    const vR = varyingProperty('float', 'vPuLr');
    const mat = new THREE.NodeMaterial();
    mat.name = 'PrzejsciaUklad:swiatla';
    mat.transparent = true;
    mat.depthTest = false;
    mat.depthWrite = false;
    mat.forceSinglePass = true;
    mat.side = THREE.DoubleSide;
    mat.blending = THREE.AdditiveBlending;
    mat.vertexNode = Fn(() => {
      const a = attribute('lA', 'vec4');
      const b = attribute('lB', 'vec4');
      const q = positionGeometry.xy;
      vQ.assign(q);
      vC.assign(vec4(attribute('lC', 'vec4').rgb, a.w));
      vR.assign(b.z);
      return this._clip(this._quadPos(a.xy, a.z, b.x, b.y, q));
    })();
    mat.fragmentNode = Fn(() => {
      // Kapsuła: gauss w poprzek, wzdłuż miękkie końce; rdzeń biały (HDR).
      const ax = abs(vQ.x);
      const along = float(1.0).sub(smoothstep(0.55, 1.0, ax));
      const across = exp(vQ.y.mul(vQ.y).mul(-5.5));
      const hot = exp(vQ.y.mul(vQ.y).mul(-30.0)).mul(along);
      const k = across.mul(along).mul(step(abs(vQ.y), 1.0));
      // Błysk okrągły (flaga instancji): gauss po promieniu.
      const r2 = dot(vQ, vQ);
      const round = exp(r2.mul(-4.5)).mul(float(1.0).sub(smoothstep(0.6, 1.0, r2)));
      const cap = vC.rgb.mul(k).add(vec3(hot.mul(0.7)));
      const disc = vC.rgb.mul(round).add(vec3(exp(r2.mul(-18.0)).mul(0.6)));
      return vec4(mix(cap, disc, vR).mul(vC.w), 1.0);
    })();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    this.scene.add(mesh);
    this.lightMesh = mesh;
  }

  /** Początek klatki: kadr i tło. */
  begin(o) {
    const U = this.U;
    const k = o.pxScale || 1;
    U.res.value.set(o.width * k, o.height * k);
    U.px.value = k;
    U.center.value.set(o.width * 0.5 * k, o.height * 0.5 * k);
    U.roll.value = o.roll || 0;
    U.cam.value.set(o.camX || 0, o.camY || 0);
    U.course.value.set(Math.cos(o.course || 0), Math.sin(o.course || 0));
    U.stretch.value.set(o.stretch || 0, o.starGain ?? 1);
    const sun = o.sun;
    if (sun) {
      U.sun.value.set(sun.x * k, sun.y * k, sun.r * k, sun.i);
      U.sunTint.value.set(sun.tint[0], sun.tint[1], sun.tint[2]);
    } else U.sun.value.w = 0;
    const hz = o.haze;
    if (hz) U.haze.value.set(hz[0], hz[1], hz[2], hz[3]);
    else U.haze.value.w = 0;
    for (const s of this.spriteSets) s.n = 0;
    this.lights.n = 0;
  }

  /** Sprite: zestaw (0 — Atlas, 1 — pirat), środek [px CSS], kąt ekranu, długość [px], krycie, światło 0…1, czerwień 0 / 1. */
  sprite(set, x, y, angle, len, alpha = 1, light = 0, red = 0) {
    const s = this.spriteSets[set];
    if (s.n >= SPRITE_CAP) return;
    s.attrs.sA.array.set([x, y, angle, len], s.n * 4);
    s.attrs.sB.array.set([alpha, light, red, 0], s.n * 4);
    s.n++;
  }

  /** Światło addytywne: środek [px CSS], kąt, pół-długość i pół-szerokość [px], siła (HDR > 1), barwa, okrągłe. */
  light(x, y, angle, halfL, halfW, intensity, r = 0.6, g = 0.8, b = 1.0, round = false) {
    const L = this.lights;
    if (L.n >= LIGHT_CAP || !(intensity > 0)) return;
    L.attrs.lA.array.set([x, y, angle, intensity], L.n * 4);
    L.attrs.lB.array.set([halfL, halfW, round ? 1 : 0, 0], L.n * 4);
    L.attrs.lC.array.set([r, g, b, 0], L.n * 4);
    L.n++;
  }

  /** Koniec klatki: liczniki instancji i wysyłka atrybutów. */
  end() {
    for (const s of this.spriteSets) {
      s.geo.instanceCount = s.n;
      s.mesh.visible = s.n > 0;
      s.attrs.sA.needsUpdate = true;
      s.attrs.sB.needsUpdate = true;
    }
    const L = this.lights;
    L.geo.instanceCount = L.n;
    this.lightMesh.visible = L.n > 0;
    L.attrs.lA.needsUpdate = true;
    L.attrs.lB.needsUpdate = true;
    L.attrs.lC.needsUpdate = true;
  }
}
