// src/3d/damageFx/gasJet.js
//
// PULA „GAZ W PRÓŻNI” — strugi z uszkodzonego kadłuba (WebGPU, TSL, compute przy narodzinach).
//
// Zamiast kilkudziesięciu kłębów-billboardów (stare demo zniszczeń, bank Fx3D): tysiące drobnych porcji gazu, które
// w próżni lecą BALISTYCZNIE (nic ich nie hamuje — tor analityczny w shaderze, bez kernela ruchu), rozchodzą się
// stożkiem i rzedną. Jedna pula, jeden rysunek, mieszanie „nad” (premultiplied):
//   MIST — mgła kondensacji (upust powietrza): porcja rośnie liniowo z drogą, a jej krycie spada z kwadratem
//          rozmiaru (stała „masa” porcji), więc struga sama z siebie jest gęsta u otworu i rzednie jak 1 / r;
//          przy mieszaniu „nad” krycie nasyca się (1 − e^−τ) — rdzeń nie przepala się do bieli jak w addytywnym;
//   ICE  — kryształki lodu: punkty o najmniejszym rozmiarze w px, migoczą obracając się w słońcu (HDR — bloom);
//   PLASMA — plazma z rozerwanego silnika: te same włókna, ale świecą same (barwa z żaru: gorąca → chłodna, pola
//          color / color1; spin = tempo stygnięcia [1/s]); mieszanie „nad” z kryciem < 1, więc gęsta struga nasyca
//          się do barwy porcji zamiast sumować do białej plamy.
// Struktura strugi powstaje przy NARODZINACH: jasność porcji zależy od kąta w wachlarzu i chwili emisji (szum),
// więc pasma płyną z gazem na zewnątrz (linie prądu), a nie stoją jak narysowane promienie.
// Światło: słońce (strona słoneczna wachlarza jaśniejsza, gaśnie w cieniu — maska Core3D), światło wnętrza kadłuba
// przy otworze (ciepła łuna gasnąca z drogą od wyrwy), otoczenie.
//
// Paczki, pierścień i budowniczy — klasa `Pool` silnika efektów broni (src/3d/weapons/gpuFx.js): ten sam układ
// paczki, nośnik z ActiveCarrier, początek przy kamerze (FxPoolOrigin) i kernel przesunięcia. Znaczenie pól paczki
// dla tej puli:
//   at / z — otwór, dir — normalna wyrwy, cone(półkąt, spłaszczenie), speed, life, s0 (średnica przy narodzinach),
//   s1 (średnica na końcu życia), color — albedo, color1 — światło wnętrza (barwa × moc), alpha — krycie przy
//   narodzinach, jitter(pół szczeliny wzdłuż poszycia, z), offset — start wzdłuż kierunku, mix — wydłużenie porcji
//   przy narodzinach, grow — wykładnik wzrostu, fade(fadeIn, fadeOut), preAge(dt klatki — narodziny rozłożone w
//   czasie klatki), vel — prędkość dodana, x01(siła pasm 0–1, ziarno emitera), x23(zasięg światła wnętrza [j.] —
//   dla PLASMA żar narodzin 0–1, skupienie stożka: 1 = równo, > 1 = gęściej przy osi), spin — tempo migotania lodu
//   [rad/s], dla PLASMA tempo stygnięcia [1/s].

import * as THREE from 'three/webgpu';
import {
  Fn, float, uint, vec2, vec3, vec4, uniform, instanceIndex, If, Loop, Return, select, mix, clamp, smoothstep,
  exp, pow, sin, cos, sqrt, max, min, abs, length, normalize, dot, cross, hash, positionGeometry, uv, varyingProperty,
  texture
} from 'three/tsl';
import { Pool, BSTRIDE } from '../weapons/gpuFx.js';
import { markRange } from '../weapons/liveRange.js';
import { fxCarrierOffset } from '../fx/carrier.js';
import { createShiftKernel } from '../fx/gpuPoolOrigin.js';
import { billboardOffset, streakAcross } from '../tsl/billboard3D.js';
import { sunVisibility, sunFill } from '../sunShadowMask.js';
import { oddajKopieCpu } from '../tsl/kopiaCpu.js';

/** Rodzaje porcji. */
export const JET = Object.freeze({ MIST: 0, ICE: 1, PLASMA: 2 });

/** Pojemność puli (potęga dwójki): pełny upust to ~6 tys. żywych porcji (połowa — kryształki lodu, żyją najdłużej);
 *  ponad kilka upustów naraz tempo dzieli wspólny budżet (damageFx.js). ~17 MB na GPU. */
export const JET_CAP = 1 << 17;
/** vec4 na porcję: p0+narodziny, v+życie, rozmiary+krycie+ziarno, albedo+rodzaj, światło wnętrza+zasięg,
 *  opór/wzrost/zaniki, wydłużenie/strona słońca/faza emitera/migotanie, nośnik. */
export const JET_STRIDE = 8;
const CARRIER_AT = 7;
const BSEARCH_STEPS = 12;    // log2(BURST_CAP) + 1 (gpuFx.js)
/** Kolejność rysunku: nad dymem i odłamkami puli broni (40, 42), pod addytywnymi (60+). */
export const JET_ORDER = 46;

const sq = (x) => x.mul(x);

function dragPath(drag, t) {
  return select(drag.greaterThan(1e-4), float(1.0).sub(exp(drag.negate().mul(t))).div(max(drag, 1e-4)), t);
}

export class GasJet {
  /**
   * @param {object} o
   * @param {import('../fx/gpuPoolOrigin.js').FxPoolOrigin} o.origin  wspólny początek pul (Core3D.fx.origin)
   * @param {THREE.Texture} o.noise  szum tile2D (fxNoise.tile2D())
   */
  constructor({ origin, noise }) {
    this.origin = origin;
    this.noise = noise;
    this.time = 0;
    this.frameSeed = 0x2F6E2B1;
    this.U = {
      zoom: uniform(1).setName('dfxZoom'),
      spawnTime: uniform(0).setName('dfxSpawnTime'),
      // kierunek DO słońca w scenie (x, −y świata), barwa słońca na mgle, otoczenie
      sunDir: uniform(new THREE.Vector3(-0.8, 0.5, 0.33).normalize()).setName('dfxSunDir'),
      sunCol: uniform(new THREE.Vector3(0.95, 0.93, 0.90)).setName('dfxSunCol'),
      ambient: uniform(new THREE.Vector3(0.045, 0.055, 0.075)).setName('dfxAmbient'),
      minPx: uniform(2.0).setName('dfxMinPx')
    };
    this.pool = new Pool(this, 'jet', JET_CAP, JET_STRIDE, CARRIER_AT);
    this.pool.uSpawn = {
      seedBase: uniform(0, 'uint').setName('dfxSeed'),
      spawnTotal: uniform(0, 'uint').setName('dfxSpawnTotal'),
      burstCount: uniform(0, 'uint').setName('dfxBurstCount')
    };
    this.mesh = null;
    this.stats = { spawned: 0, dropped: 0 };
    this._built = false;
    this._kopieCpu = -1;
  }

  build(scene) {
    if (this._built) return this;
    this._built = true;
    this._buildSpawn();
    this._buildRender(scene);
    const pool = this.pool;
    pool.shiftNode = createShiftKernel(this.origin, {
      buffer: pool.buf, capacity: pool.cap, stride: pool.stride, name: 'dfxShift_jet',
      pos: [[0, 'xy']], fxTime: [[0, 'w']], simTime: [[CARRIER_AT, 'z']]
    });
    pool.originEntry = this.origin.register({ shiftNode: pool.shiftNode, isLive: () => pool.isLive() });
    return this;
  }

  // -------------------------------------------------------------------------
  // SPAWN — paczka → porcje (kierunek w stożku ze skupieniem, pasma z szumu, strona słońca)

  _buildSpawn() {
    const U = this.U;
    const pool = this.pool;
    const noise = this.noise;
    const bursts = pool.burstNode;
    const wr = (slot, k, value) => pool.buf.element(slot.mul(uint(JET_STRIDE)).add(uint(k))).assign(value);
    this.spawnNode = Fn(() => {
      If(instanceIndex.greaterThanEqual(pool.uSpawn.spawnTotal), () => { Return(); });
      const t = instanceIndex.toVar();
      const tf = t.toFloat().toVar();
      // wyszukiwanie binarne: ostatnia paczka z firstIndex ≤ t
      const lo = uint(0).toVar();
      const hi = pool.uSpawn.burstCount.toVar();
      Loop({ start: 0, end: BSEARCH_STEPS, type: 'int', condition: '<', name: 'dfxSearch' }, () => {
        If(hi.sub(lo).greaterThan(uint(1)), () => {
          const mid = lo.add(hi).shiftRight(uint(1)).toVar();
          If(bursts.element(mid.mul(uint(BSTRIDE))).x.lessThanEqual(tf), () => { lo.assign(mid); })
            .Else(() => { hi.assign(mid); });
        });
      });
      const base = lo.mul(uint(BSTRIDE)).toVar();
      const B = (k) => bursts.element(base.add(uint(k)));
      const h = B(0).toVar();
      const slot = uint(h.z.add(tf.sub(h.x))).bitAnd(uint(pool.cap - 1)).toVar();
      const seed = t.add(pool.uSpawn.seedBase).toVar();
      const R = (k) => hash(seed.mul(uint(23)).add(uint(k)));
      const b1 = B(1).toVar(); const b2 = B(2).toVar(); const b3 = B(3).toVar();
      const b4 = B(4).toVar(); const b5 = B(5).toVar(); const b6 = B(6).toVar();
      const b7 = B(7).toVar(); const b8 = B(8).toVar(); const b9 = B(9).toVar();
      const b10 = B(10).toVar(); const b11 = B(11).toVar(); const carrier = B(12).toVar();

      // oś i baza: bx — wzdłuż poszycia (w płaszczyźnie gry), by — z płaszczyzny
      const d = normalize(b2.xyz).toVar();
      const up = select(abs(d.z).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 0, 1));
      const bx = normalize(cross(up, d)).toVar();
      const by = cross(d, bx).toVar();
      // kierunek: półkąt · r^skupienie (skupienie > 1 — gęsty rdzeń przy osi i rzadka spódnica)
      const spread = max(b2.w, 1e-3).toVar();
      const focus = max(b11.w, 0.3);
      const th = spread.mul(pow(max(R(3), 1e-5), focus)).toVar();
      const phi = R(4).mul(6.2831853).toVar();
      const st = sin(th);
      const dev = d.mul(cos(th).sub(1.0)).add(bx.mul(st.mul(cos(phi)))).add(by.mul(st.mul(sin(phi)).mul(b8.y)));
      const dir = normalize(d.add(dev)).toVar();
      // miejsce w wachlarzu −1…1 (w płaszczyźnie gry)
      const psi = th.mul(cos(phi)).div(spread).toVar();

      // pasma: szum po kącie i chwili emisji — szerokie płaty (wolne) × cienkie włókna (szybsze)
      const pre = R(9).mul(b1.w).toVar();
      const tEmit = U.spawnTime.sub(pre).toVar();
      const fSeed = b11.y.toVar();
      const n1 = texture(noise, vec2(psi.mul(0.42).add(fSeed.mul(0.731)), tEmit.mul(0.21).add(fSeed.mul(0.37)))).level(0).r.toVar();
      const n2 = texture(noise, vec2(psi.mul(0.85).add(fSeed.mul(1.913)), tEmit.mul(0.062).sub(fSeed.mul(0.59)))).level(0).b.toVar();
      const band = n1.mul(n1).mul(2.3).add(0.12).mul(n2.mul(0.95).add(0.5));
      const fil = mix(float(1.0), band, clamp(b11.x, 0.0, 1.0)).toVar();

      // prędkość: wolniej na brzegu wachlarza, gęstsze pasma trochę szybsze (postrzępione czoło)
      const speed = mix(b3.x, b3.y, R(2)).mul(float(1.0).sub(sq(psi).mul(0.42))).mul(n1.mul(0.34).add(0.83)).toVar();
      const life = mix(b3.z, b3.w, R(1)).toVar();
      // otwór to szczelina wzdłuż poszycia
      const p = b1.xyz.add(dir.mul(mix(b8.z, b8.w, R(5))))
        .add(bx.mul(R(6).sub(0.5).mul(2.0).mul(b9.x)))
        .add(vec3(0.0, 0.0, R(8).sub(0.5).mul(2.0).mul(b9.y))).toVar();
      const v = dir.mul(speed).add(b10.xyz).toVar();
      const drag = mix(b7.x, max(b10.w, b7.x), R(20));
      // strona słońca: +1 — brzeg wachlarza od słońca, −1 — w cieniu własnej strugi
      const sunSide = clamp(psi.mul(dot(bx.xy, U.sunDir.xy)).mul(1.4), -1.0, 1.0);
      // PLASMA: w tym polu żar narodzin — rdzeń przy osi gorętszy od brzegu stożka
      const side = select(h.w.greaterThan(1.5), float(1.0).sub(abs(psi).mul(0.65)).mul(clamp(b11.z, 0.05, 1.0)), sunSide);

      wr(slot, 0, vec4(p, tEmit));
      wr(slot, 1, vec4(v, life));
      wr(slot, 2, vec4(mix(b4.x, b4.y, R(10)), mix(b4.z, b4.w, R(11)), mix(b5.w, b6.w, R(12)).mul(fil), R(15)));
      wr(slot, 3, vec4(b5.xyz, h.w));
      wr(slot, 4, vec4(b6.xyz, max(b11.z, 1.0)));
      wr(slot, 5, vec4(drag, b7.y, b7.z, b7.w));
      wr(slot, 6, vec4(max(b8.x, 1.0), side, fSeed, b9.z));
      wr(slot, CARRIER_AT, carrier);
    })().compute(JET_CAP).setName('dfxSpawnJet');
  }

  // -------------------------------------------------------------------------
  // RENDER — jeden materiał, mieszanie „nad” (premultiplied)

  _buildRender(scene) {
    const U = this.U;
    const buf = this.pool.buf;
    const noise = this.noise;
    const o = this.origin;
    const T = o.timeFx;
    const vSun = varyingProperty('vec4', 'vDfxSun');     // barwa w słońcu, krycie
    const vGlow = varyingProperty('vec4', 'vDfxGlow');   // barwa w świetle wnętrza, rodzaj
    const vAmb = varyingProperty('vec4', 'vDfxAmb');     // barwa w otoczeniu, ziarno

    const mat = new THREE.NodeMaterial();
    mat.name = 'dfxGasJet';
    mat.transparent = true;
    mat.depthWrite = false;
    mat.depthTest = false;
    mat.lights = false;
    mat.fog = false;
    mat.side = THREE.DoubleSide;
    mat.forceSinglePass = true;
    mat.premultipliedAlpha = false;
    mat.blending = THREE.CustomBlending;
    mat.blendEquation = THREE.AddEquation;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.blendEquationAlpha = THREE.AddEquation;
    mat.blendSrcAlpha = THREE.OneFactor;
    mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;

    mat.positionNode = Fn(() => {
      const i = instanceIndex.mul(uint(JET_STRIDE)).toVar();
      const P0 = buf.element(i).toVar();
      const P1 = buf.element(i.add(uint(1))).toVar();
      const age = T.sub(P0.w).toVar();
      const out = vec3(0.0, 0.0, -50.0).toVar();
      vSun.assign(vec4(0.0));
      vGlow.assign(vec4(0.0));
      vAmb.assign(vec4(0.0));
      If(age.greaterThanEqual(0.0).and(age.lessThan(P1.w)), () => {
        const P2 = buf.element(i.add(uint(2))).toVar();
        const P3 = buf.element(i.add(uint(3))).toVar();
        const P4 = buf.element(i.add(uint(4))).toVar();
        const P5 = buf.element(i.add(uint(5))).toVar();
        const P6 = buf.element(i.add(uint(6))).toVar();
        const C = buf.element(i.add(uint(CARRIER_AT))).toVar();
        const u = clamp(age.div(max(P1.w, 1e-4)), 0.0, 1.0).toVar();
        const kind = P3.w.toVar();
        // tor balistyczny (ruch własny) + nośnik
        const own = P1.xyz.mul(dragPath(P5.x, age)).toVar();
        const center = P0.xyz.add(own).add(vec3(fxCarrierOffset(C, o.timeSim, o.timeRender), 0.0)).toVar();
        const dist = length(own).toVar();
        const sp = length(P1.xyz).toVar();
        const dir = select(sp.greaterThan(1e-3), P1.xyz.div(max(sp, 1e-3)), vec3(1.0, 0.0, 0.0)).toVar();
        const dl2 = length(dir.xy);
        const perp2 = select(dl2.greaterThan(1e-4), vec2(dir.y.negate(), dir.x).div(max(dl2, 1e-4)), vec2(0.0, 1.0));
        const g = positionGeometry.xy;
        const size = mix(P2.x, P2.y, pow(max(u, 1e-5), max(P5.y, 0.05))).toVar();
        const fade = smoothstep(0.0, max(P5.z, 1e-3), u).mul(pow(float(1.0).sub(u), max(P5.w, 0.05))).toVar();
        // światło: słońce po stronie słonecznej wachlarza, łuna wnętrza gaśnie z drogą od otworu (migocze)
        const flick = sin(T.mul(17.0).add(P6.z.mul(40.0))).mul(sin(T.mul(7.3).add(P6.z.mul(13.0)))).mul(0.25).add(0.75);
        // spadek stromy (1 / (1 + x²)²): łuna zostaje przy otworze i nie barwi całej strugi
        const glowK = flick.div(sq(sq(dist.div(P4.w)).add(1.0)));
        const sunK = P6.y.mul(0.36).add(0.64);
        const corner = vec3(0.0).toVar();
        const cover = float(0.0).toVar();
        const sunC = vec3(0.0).toVar();
        const glowC = vec3(0.0).toVar();
        const ambC = vec3(0.0).toVar();
        // porcja wydłużona wzdłuż lotu (włókno, nie kłąb) — w próżni gaz leci prosto, więc smuga zostaje smugą
        const stretch = mix(P6.x, max(P6.x.mul(0.62), 1.0), smoothstep(0.0, 0.6, u)).toVar();
        const acr = streakAcross(dir, perp2).toVar();
        const fibre = dir.mul(g.x.mul(size).mul(stretch)).add(acr.mul(g.y.mul(size))).toVar();
        // krycie ~ 1 / pole (stała masa porcji)
        const thin = sq(P2.x.div(max(size, 1e-3))).mul(P6.x.div(stretch)).toVar();
        If(kind.lessThan(0.5), () => {
          // MIST: mgła oświetlona słońcem, łuną wnętrza i otoczeniem
          corner.assign(fibre);
          cover.assign(P2.z.mul(thin).mul(fade));
          sunC.assign(P3.xyz.mul(U.sunCol).mul(sunK));
          glowC.assign(P3.xyz.mul(P4.xyz).mul(glowK));
          ambC.assign(P3.xyz.mul(U.ambient));
        }).ElseIf(kind.lessThan(1.5), () => {
          // ICE: punkt nie mniejszy niż minPx, błysk ścianki kryształu co obrót
          const wid = max(size, U.minPx.div(U.zoom)).toVar();
          corner.assign(billboardOffset(g.x.mul(wid), g.y.mul(wid)));
          const tw = pow(sin(T.mul(P6.w).add(P2.w.mul(47.0))).mul(0.5).add(0.5), 10.0);
          // subpikselowy kryształ: jasność ~ pokrycie
          const sub = clamp(sq(size.div(wid)), 0.08, 1.0);
          const gain = P2.z.mul(fade).mul(tw.mul(2.6).add(0.16)).mul(sub).toVar();
          sunC.assign(P3.xyz.mul(U.sunCol).mul(sunK).mul(gain));
          glowC.assign(P3.xyz.mul(P4.xyz).mul(glowK).mul(gain));
          ambC.assign(P3.xyz.mul(U.ambient).mul(gain));
        }).Else(() => {
          // PLASMA: świeci sama. Żar = żar narodzin (rdzeń przy osi gorętszy od brzegu) · stygnięcie; barwa: gorąca
          // (P3) → pośrednia → chłodna (P4). Krycie spada szybciej niż mgły (emisja ~ gęstość²) — krótka, jasna struga.
          corner.assign(fibre);
          const h = P6.y.mul(exp(age.negate().mul(P6.w))).toVar();
          const mid = P4.xyz.mul(0.7).add(P3.xyz.mul(0.2));
          const c = mix(mix(P4.xyz, mid, smoothstep(0.15, 0.5, h)), P3.xyz, smoothstep(0.66, 0.95, h));
          cover.assign(P2.z.mul(pow(max(thin, 1e-6), 0.8)).mul(fade));
          glowC.assign(c);
        });
        vSun.assign(vec4(max(sunC, vec3(0.0)), clamp(cover, 0.0, 1.0)));
        vGlow.assign(vec4(max(glowC, vec3(0.0)), kind));
        vAmb.assign(vec4(max(ambC, vec3(0.0)), P2.w));
        out.assign(center.add(corner));
      });
      return out;
    })();

    mat.fragmentNode = Fn(() => {
      const q = uv().sub(0.5).mul(2.0).toVar();
      const r2 = dot(q, q).toVar();
      const r = sqrt(r2).toVar();
      const seed = vAmb.w;
      const sunVis = sunVisibility().toVar();
      // cień kadłuba na gazie: mgła w cieniu dostaje światło rozproszone z oświetlonej części strugi (miękki cień),
      // kryształki w cieniu prawie gasną (nie mają czym błysnąć)
      const lift = select(vGlow.w.lessThan(0.5), float(0.6), float(0.15));
      const light = vSun.rgb.mul(mix(lift, float(1.0), sunVis)).add(vGlow.rgb).add(vAmb.rgb.mul(sunFill(sunVis))).toVar();
      const edge = float(1.0).sub(smoothstep(0.72, 1.0, r)).toVar();
      const res = vec4(0.0).toVar();
      If(vGlow.w.lessThan(0.5), () => {
        // MIST: porcja z włóknami wzdłuż lotu (szum gęsty w poprzek q.y, prawie stały wzdłuż q.x) — smużki, nie wata
        const n = texture(noise, vec2(q.x.mul(0.035).add(seed.mul(7.31)), q.y.mul(0.5).add(seed.mul(3.17)))).level(0).r;
        const dens = exp(r2.mul(-2.6)).mul(edge).mul(smoothstep(0.2, 0.8, n).mul(1.75).add(0.1));
        const a = clamp(dens.mul(vSun.w), 0.0, 1.0);
        // mgła zostaje pod progiem bloomu (0,9): gęsty rdzeń jest biały i ma fakturę, nie przepaloną plamę
        res.assign(vec4(min(light, vec3(0.88)).mul(a), a));
      }).ElseIf(vGlow.w.lessThan(1.5), () => {
        // ICE: ostry punkt z miękką otoczką (bez promieni — to nie flara)
        const core = exp(r2.mul(-9.0)).add(exp(r2.mul(-2.2)).mul(0.12)).mul(edge);
        const c = light.mul(core);
        res.assign(vec4(c, min(max(c.x, max(c.y, c.z)), 1.0).mul(0.5)));
      }).Else(() => {
        // PLASMA: świecące włókna, ostrzejsze niż mgła. Mieszanie „nad” z kryciem < 1: gęsta struga nasyca się do
        // BARWY porcji (biel tylko tam, gdzie porcje są gorące), a nie sumuje do białej plamy jak addytywna
        const n = texture(noise, vec2(q.x.mul(0.03).add(seed.mul(5.77)), q.y.mul(0.62).add(seed.mul(2.91)))).level(0).r;
        const dens = exp(r2.mul(-2.9)).mul(edge).mul(smoothstep(0.26, 0.78, n).mul(2.0).add(0.06));
        const a = clamp(dens.mul(vSun.w), 0.0, 1.0);
        res.assign(vec4(vGlow.rgb.mul(a), a.mul(0.86)));
      });
      return res;
    })();

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = JET_ORDER;
    mesh.name = 'dfxGasJet';
    mesh.count = 2;
    mesh.visible = false;
    mesh.matrixAutoUpdate = true;
    mesh.layers.set(0);
    if (scene) scene.add(mesh);
    this.mesh = mesh;
    this.material = mat;
  }

  // -------------------------------------------------------------------------
  // Klatka (krok efektów Core3D.fx)

  /** Krok 1 (stara rama początku): wysyłka paczek i dispatch kernela narodzin. */
  spawn(renderer, fxTime) {
    this.time = fxTime;
    const pool = this.pool;
    this.U.spawnTime.value = fxTime - this.origin.fxEpoch;
    this.stats.dropped = pool.dropped;
    if (!pool.burstCount) { this.stats.spawned = 0; return 0; }
    markRange(pool.burstNode.value, 0, pool.burstCount * BSTRIDE * 4);
    const u = pool.uSpawn;
    u.burstCount.value = pool.burstCount;
    u.spawnTotal.value = pool.total;
    u.seedBase.value = (this.frameSeed = (this.frameSeed + 0x9E3779B1) >>> 0);
    this.spawnNode.count = pool.total;
    renderer.compute(this.spawnNode);
    this.stats.spawned = pool.total;
    pool.burstCount = 0;
    pool.total = 0;
    return 1;
  }

  /** Krok 5 (po początku i przesunięciu): siatka puli na początku, liczba instancji, uniformy klatki. */
  update(renderer, zoom) {
    if (this._kopieCpu !== 0) this._kopieCpu = oddajKopieCpu(renderer, this._gpuOnly || (this._gpuOnly = [this.pool.buf]));
    this.U.zoom.value = Math.max(1e-4, zoom);
    const pool = this.pool;
    const mesh = this.mesh;
    pool._recycleIfDead();
    const live = pool.isLive();
    mesh.visible = live;
    if (!live) return;
    mesh.count = pool.used;
    mesh.position.set(this.origin.x, this.origin.y, 0);
    mesh.updateMatrixWorld(true);
  }

  /** Kierunek do słońca w scenie (znormalizowany tutaj) i barwy światła. */
  setSun(dx, dy, dz) {
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l > 1e-9) this.U.sunDir.value.set(dx / l, dy / l, dz / l);
  }

  /** Rozgrzewka: pusty dispatch narodzin (licznik 0) i pipeline siatki w passie gry. */
  warm(renderer, core) {
    this.pool.uSpawn.burstCount.value = 0;
    this.pool.uSpawn.spawnTotal.value = 0;
    renderer.compute(this.spawnNode, 1);
    this._kopieCpu = oddajKopieCpu(renderer, this._gpuOnly || (this._gpuOnly = [this.pool.buf]));
    if (core?.prewarmPass) {
      const prev = this.mesh.visible;
      this.mesh.visible = true;
      core.prewarmPass(this.mesh, 0);
      this.mesh.visible = prev;
    }
  }

  reset() {
    const pool = this.pool;
    pool.burstCount = 0;
    pool.total = 0;
    pool.liveUntil = -1;
    pool.head = 0;
    pool.wrapped = false;
    if (this.mesh) this.mesh.visible = false;
  }
}
