// dema/warp-kilwater-obraz/kilwaterTSL.js — materiały efektu „kilwater” (TSL). Bez Core3D: WGSL buduje się też w Node
// (test: tests/warpKilwaterObraz.test.mjs). Opis efektu i krok Core3D.fx: kilwater.js; liczby kształtu: KILWATER (uklad.js).
//
// Siatki (wszystkie w układzie statku — kwad klina od łuku dziobowego do za kadr, prostokąt z uniformu `rect`):
//  • światło klina i łuku (addytywnie, test głębi — kadłub zasłania),
//  • szkło klina (mieszanie mnożące — nad planetą tafla, nad czernią nic),
//  • refrakcja (warstwa DIST: przesunięcie w px bufora, osie sceny),
//  • strugi (instancje jednej siatki, trzy wysokości).
// Bez gałęzi z pochodnymi (maski step / smoothstep, fwidth na początku), bez pow, uniformy startują od zer (pułapka 46);
// szum okresowy co 256 komórek w osi przepływu — zawinięcie fazy na CPU bez skoku wzoru.

import * as THREE from 'three/webgpu';
import {
  Fn, abs, atan, attribute, clamp, dot, exp, float, floor, fract, fwidth, length, max, min, mix, sin, smoothstep, step, uniform,
  uv, varying, vec2, vec3, vec4
} from 'three/tsl';
import { blendAddytywnePremul } from '../../src/3d/tsl/mieszanie.js';
import { fxRandom } from '../../src/3d/fx/fxRandom.js';
import { KILWATER as K, VEIN_CELL } from './uklad.js';

// ---------------------------------------------------------------------------
// Uniformy (jeden egzemplarz efektu; wartości co klatkę z rekordu klatki). Wszystkie od zer.
// ---------------------------------------------------------------------------
export const U = {
  rect: uniform(new THREE.Vector4(0, 0, 0, 0)),      // prostokąt kwadu w układzie statku: x0, y0, x1, y1 [j.]
  hull: uniform(new THREE.Vector4(0, 0, 0, 0)),      // rufa X, dziób X, L, szerokość
  tan: uniform(0),                                   // tg połowy kąta klina
  len: uniform(0),                                   // długość klina za rufą [j.]
  detach: uniform(0),                                // klin odpięty od rufy (zdarzenie wyjścia) [j.]
  flow: uniform(0),                                  // faza przepływu żyłek [j.]
  time: uniform(0),                                  // wolna zmiana wzoru [s]
  wake: uniform(0),                                  // siła klina 0…1
  charge: uniform(0),                                // drżenie przy rufie w ładowaniu 0…1
  bow: uniform(new THREE.Vector4(0, 0, 0, 0)),       // światło łuku, refrakcja łuku, wypchnięcie 0…1, błysk
  speedFrac: uniform(0),
  ppu: uniform(0),                                   // px bufora na j. (Core3D.viewZoom)
  cosT: uniform(0),                                  // cos pochylenia kamery (pion ekranu = y płaszczyzny × cos)
  rot: uniform(new THREE.Vector4(0, 0, 0, 0)),       // przód (x, y) i lewo (x, y) statku w osiach sceny
  on: uniform(new THREE.Vector4(0, 0, 0, 0)),        // ramiona, wnętrze, łuk, (zapas)
  distGain: uniform(0)
};
// Strugi
export const S = {
  ext: uniform(new THREE.Vector2(0, 0)),             // pół okresu wzdłuż, pół szerokości pola [j.]
  phase: uniform(new THREE.Vector3(0, 0, 0)),        // ułamek okresu warstw 0…1
  len: uniform(0),                                   // długość strugi [j.]
  vis: uniform(0),                                   // widoczność 0…1
  ppu: U.ppu,
  up: uniform(new THREE.Vector2(0, 0)),              // przesunięcie obrazu punktu o wysokość z (układ statku) / z
  hull: uniform(new THREE.Vector4(0, 0, 0, 0))       // środek X elipsy kadłuba, półosie, (zapas)
};

// ---------------------------------------------------------------------------
// Szum gradientowy 2D, okresowy co 256 komórek w x (lustro CPU: gnoiseCpu w uklad.js)
// ---------------------------------------------------------------------------
function hash22(p) {
  const p3 = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.1030, 0.0973))).toVar();
  p3.addAssign(dot(p3, p3.yzx.add(33.33)));
  return fract(vec2(p3.x.add(p3.y).mul(p3.z), p3.x.add(p3.z).mul(p3.y)));
}
function wrap256(x) {
  return x.sub(floor(x.mul(1 / 256)).mul(256));
}
function gnoise(p) {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const u = f.mul(f).mul(f.mul(-2).add(3)).toVar();
  const x0 = wrap256(i.x).toVar();
  const x1 = wrap256(i.x.add(1)).toVar();
  const y1 = i.y.add(1);
  const g = (gx, gy, ox, oy) => dot(hash22(vec2(gx, gy)).mul(2).sub(1), f.sub(vec2(ox, oy)));
  const a = g(x0, i.y, 0, 0);
  const b = g(x1, i.y, 1, 0);
  const c = g(x0, y1, 0, 1);
  const d = g(x1, y1, 1, 1);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
const lineAA = (v, fw, k) => float(1).sub(smoothstep(0.0, fw.mul(k).add(1e-5), abs(v)));

// ---------------------------------------------------------------------------
// Pola klina — wspólne dla światła i refrakcji (budowane w każdym grafie osobno)
// ---------------------------------------------------------------------------
function wakeFields() {
  const r = U.rect;
  const X = mix(r.x, r.z, uv().x).toVar();             // wzdłuż kursu, od środka statku (+ ku dziobowi)
  const Y = mix(r.y, r.w, uv().y).toVar();             // w lewo od kursu
  const L = U.hull.z;
  const uu = U.hull.x.sub(X).sub(U.detach).toVar();    // za początkiem klina
  const up = max(uu, 0.0).toVar();
  const av = abs(Y).toVar();
  const side = step(0.0, Y).mul(2.0).sub(1.0).toVar();
  const w = L.mul(K.w0).add(up.mul(K.kw)).toVar();
  const dArm = av.sub(up.mul(U.tan)).toVar();
  const q = dArm.div(w).toVar();
  // żyłki: pęk linii φ = q · N + wygięcie szumem (wzdłuż ramienia płynie z fazą przepływu) — lustro: veinPhaseCpu
  const xw = uu.sub(U.flow).div(VEIN_CELL * 0.5).toVar();
  const wq = gnoise(vec2(xw, q.mul(0.9).add(side.mul(31.0)).add(U.time.mul(0.05))))
    .add(gnoise(vec2(xw.mul(2.0).add(7.3), q.mul(1.7).add(side.mul(11.0)))).mul(0.6));
  // przy rufie pęk uporządkowany, dalej coraz bardziej skłębiony (wzór „lot”)
  const far = smoothstep(0.0, L.mul(6.0), uu);
  const phi = q.mul(K.veinN).add(wq.mul(K.veinWarp).mul(far.mul(0.75).add(0.55))).add(side.mul(0.37)).toVar();
  const len = U.len;
  const inWake = step(0.0, uu).mul(float(1.0).sub(smoothstep(len.mul(0.82), len.add(1.0), uu))).toVar();
  const aStart = smoothstep(0.0, L.mul(0.12), uu).toVar();
  const env = exp(q.mul(q).mul(-1.3)).toVar();
  const h = max(up.mul(U.tan), 1.0);
  const kap = min(av.div(h), 1.0).toVar();
  return { X, Y, L, uu, up, av, side, w, dArm, q, xw, phi, inWake, aStart, env, kap };
}

function bowFields(X, Y, L) {
  const push = U.bow.z;
  const sf = clamp(U.speedFrac, 0.0, 1.0);
  const R = L.mul(float(K.bowR).add(float(K.bowRSlow).mul(float(1.0).sub(sf)))).mul(push.mul(K.bowWiden).add(1.0)).toVar();
  const apex = U.hull.y.add(L.mul(K.bowGap)).add(push.mul(L.mul(K.bowPushL))).toVar();
  const dx = X.sub(apex.sub(R)).toVar();
  const rho = max(length(vec2(dx, Y)), 1e-3).toVar();
  const phi = atan(abs(Y), dx);
  const angM = float(1.0).sub(smoothstep(0.9, 1.45, phi)).toVar();
  const dr = rho.sub(R).toVar();
  return { push, R, apex, dx, rho, angM, dr };
}

// ---------------------------------------------------------------------------
// Światło klina i łuku (warstwa 0 — pass gry, addytywnie, test głębi: kadłub zasłania)
// ---------------------------------------------------------------------------
export function buildWakeLight() {
  const m = new THREE.NodeMaterial();
  m.name = 'kilwater: światło';
  m.transparent = true;
  m.depthWrite = false;
  m.depthTest = true;
  m.forceSinglePass = true;
  m.lights = false;
  m.fog = false;
  blendAddytywnePremul(m);
  m.positionNode = vec3(mix(U.rect.x, U.rect.z, uv().x), mix(U.rect.y, U.rect.w, uv().y), 0.0);
  m.fragmentNode = Fn(() => {
    const F = wakeFields();
    const { X, Y, L, uu, up, av, side, w, dArm, xw, phi, inWake, aStart, env, kap } = F;
    // smugi wnętrza: linie wzdłuż kursu (φi = Y / odstęp + lekkie wygięcie), rzadko jasne
    const xi = uu.sub(U.flow).div(VEIN_CELL * 2.0);
    const phiI = Y.div(K.interiorLat).add(gnoise(vec2(xi, Y.div(K.interiorLat * 7.0))).mul(0.7)).toVar();
    const B = bowFields(X, Y, L);
    const dr2 = B.rho.sub(B.R.mul(1.17)).toVar();
    // pochodne ekranu na początku (bez gałęzi)
    const fw = fwidth(phi).toVar();
    const fwd = fwidth(dArm).toVar();
    const fwi = fwidth(phiI).toVar();
    const fwr = fwidth(B.dr).toVar();
    const fwr2 = fwidth(dr2).toVar();

    // --- ramiona: pęk cienkich żyłek (jasność na linię: kilka jasnych, większość ciemnych, przerywane wzdłuż) ---
    const k = floor(phi.add(0.5)).toVar();
    const dk = abs(phi.sub(k));
    const fine = float(1.0).sub(smoothstep(0.18, 0.45, fw));          // linie gęstsze niż ~2 px gasną
    const hb = hash22(vec2(k, side.mul(7.0).add(3.0))).toVar();
    const lineB = hb.x.mul(hb.x).mul(hb.x).mul(hb.x).mul(1.0).add(0.06);
    const brk = smoothstep(-0.05, 0.4, gnoise(vec2(xw.mul(0.5).add(hb.y.mul(40.0)), k.mul(0.71))));
    const core = float(1.0).sub(smoothstep(0.0, fw.mul(1.15).add(1e-5), dk)).mul(fine);
    // poświata wokół żyłki (~4 px) — włókna świecą miękko jak na wzorze „lot”
    const mist = exp(dk.div(fw.mul(4.0).add(0.03)).negate()).mul(0.42);
    const along = exp(up.div(L.mul(-2.4))).mul(0.75).add(0.25);
    const hot = exp(up.div(L.mul(-0.6)));
    const armK = inWake.mul(aStart).mul(along).mul(U.wake).mul(U.on.x).toVar();
    const veins = core.add(mist).mul(lineB).mul(brk.mul(0.8).add(0.2)).mul(env).mul(hot.mul(1.2).add(0.55)).mul(armK);
    const haze = exp(F.q.mul(F.q).mul(-0.6)).mul(0.035).mul(armK);   // mgiełka na grzbiecie
    const edge = lineAA(dArm, fwd, 1.1).mul(exp(up.div(L.mul(-4.0))).mul(0.35).add(0.1)).mul(armK);
    // --- wnętrze klina: cienkie smugi ku rufie, wiązka za dyszami ---
    const ki = floor(phiI.add(0.5)).toVar();
    const hi = hash22(vec2(ki, 91.0)).toVar();
    const fineI = float(1.0).sub(smoothstep(0.18, 0.45, fwi));
    const lineI = float(1.0).sub(smoothstep(0.0, fwi.mul(1.1).add(1e-5), abs(phiI.sub(ki)))).mul(fineI).toVar();
    const sparse = hi.x.mul(hi.x).mul(hi.x).mul(hi.x).mul(hi.x).mul(hi.x);   // większość linii prawie ciemna
    const Wi = float(1.0).sub(smoothstep(0.72, 1.0, kap)).mul(step(0.0, uu));
    const bundle = float(1.0).sub(smoothstep(0.0, 1.0, av.div(L.mul(0.16).add(up.mul(0.045))))).mul(exp(up.div(L.mul(-1.1))));
    const start = smoothstep(0.0, L.mul(0.06), uu);
    const interior = lineI.mul(sparse.mul(0.12).add(bundle.mul(hi.y.mul(hi.y).mul(0.4).add(0.02)))).mul(Wi).mul(inWake).mul(start)
      .mul(along).mul(U.wake).mul(U.on.y);
    // ładowanie: drżenie świateł za dyszami (krótki pęk linii)
    const chargeL = lineI.mul(hi.y.mul(0.8).add(0.2)).mul(exp(up.div(L.mul(-0.3)))).mul(float(1.0).sub(smoothstep(0.0, L.mul(0.2), av)))
      .mul(start).mul(U.charge).mul(0.7).mul(U.on.y);
    // --- łuk dziobowy ---
    const arc1 = lineAA(B.dr, fwr, 1.6).mul(2.0);
    const arc2 = lineAA(dr2, fwr2, 1.3).mul(0.7);
    const glowIn = exp(max(B.R.sub(B.rho), 0.0).div(B.R.mul(0.22)).negate()).mul(step(B.rho, B.R)).mul(0.1);
    const bowL = arc1.add(arc2).add(glowIn).mul(B.angM).mul(U.bow.x).mul(U.on.z);
    const gd = vec2(X.sub(U.hull.y.add(L.mul(0.012))), Y);
    const g2 = dot(gd, gd);
    const glint = exp(g2.div(L.mul(L).mul(0.014 * 0.014)).negate()).mul(U.bow.x.mul(1.6))
      .add(exp(g2.div(L.mul(L).mul(0.03 * 0.03)).negate()).mul(U.bow.w.mul(4.0))).mul(U.on.z);

    const colVein = mix(vec3(0.42, 0.7, 1.0), vec3(0.82, 0.93, 1.0), hot.mul(lineB).mul(core));
    const rgb = colVein.mul(veins.mul(1.6).add(edge)).add(vec3(0.3, 0.58, 1.0).mul(haze))
      .add(vec3(0.48, 0.68, 1.0).mul(interior.add(chargeL)))
      .add(vec3(0.62, 0.82, 1.0).mul(bowL))
      .add(vec3(0.85, 0.93, 1.0).mul(glint));
    return vec4(rgb, 0.0);
  })();
  return m;
}

// ---------------------------------------------------------------------------
// Szkło klina (warstwa 0, mieszanie MNOŻĄCE: wynik = tło × barwa): wnętrze klina lekko chłodniejsze i jaśniejsze, pas
// ramion jaśniejszy — nad planetą klin czyta się jak szklana tafla (wzór „planeta”), nad czernią nie zmienia nic.
// Rysowane przed światłem klina (renderOrder), więc mnoży tylko obraz pod klinem.
// ---------------------------------------------------------------------------
export function buildWakeGlass() {
  const m = new THREE.NodeMaterial();
  m.name = 'kilwater: szkło';
  m.transparent = true;
  m.depthWrite = false;
  m.depthTest = true;
  m.forceSinglePass = true;
  m.lights = false;
  m.fog = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.DstColorFactor;
  m.blendDst = THREE.ZeroFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  m.positionNode = vec3(mix(U.rect.x, U.rect.z, uv().x), mix(U.rect.y, U.rect.w, uv().y), 0.0);
  m.fragmentNode = Fn(() => {
    const F = wakeFields();
    const pane = float(1.0).sub(F.kap.mul(F.kap)).mul(F.inWake).mul(F.aStart).toVar();
    const band = exp(F.q.mul(F.q).mul(-1.6)).mul(F.inWake).mul(F.aStart);
    const k = U.wake.mul(U.on.x).mul(U.distGain);
    const tint = vec3(1.0).add(vec3(0.03, 0.07, 0.14).mul(pane).add(vec3(0.12, 0.17, 0.26).mul(band)).mul(k));
    return vec4(tint, 1.0);
  })();
  return m;
}

// ---------------------------------------------------------------------------
// Refrakcja (warstwa DIST: przesunięcie w px bufora w osiach sceny, próbka z p − o)
// ---------------------------------------------------------------------------
export function buildWakeDist() {
  const m = new THREE.NodeMaterial();
  m.name = 'kilwater: refrakcja';
  m.transparent = true;
  m.depthWrite = false;
  m.depthTest = false;
  m.forceSinglePass = true;
  m.lights = false;
  m.fog = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneFactor;
  m.positionNode = vec3(mix(U.rect.x, U.rect.z, uv().x), mix(U.rect.y, U.rect.w, uv().y), 0.0);
  m.fragmentNode = Fn(() => {
    const F = wakeFields();
    const { X, Y, L, uu, up, side, w, q, phi, inWake, aStart, env, kap } = F;
    const armK = inWake.mul(aStart).mul(U.wake).mul(U.on.x);
    const G = q.mul(exp(q.mul(q).negate()));
    const sv = sin(phi.mul(2.0 * Math.PI));
    const oy = side.mul(w.mul(K.armRefr).mul(G).add(w.div(K.veinN).mul(K.veinRefr).mul(sv).mul(env))).mul(armK).toVar();
    const par = float(1.0).sub(kap.mul(kap)).mul(inWake).mul(U.wake).toVar();
    oy.addAssign(Y.mul(-K.lens).mul(par));
    const nc = gnoise(vec2(uu.sub(U.flow).div(VEIN_CELL * K.combAlong), Y.div(K.combLat)));
    // czesanie: amplituda ≤ 0,1 półszerokości klina (przy wierzchołku zanik w poprzek jest stromy — bez tego fałda)
    const combA = min(float(K.comb), max(up.mul(U.tan), 1.0).mul(0.1));
    const ox = up.mul(-K.stretch).add(nc.mul(combA)).mul(par).toVar();
    // łuk dziobowy (w zdarzeniu wyjścia wypchnięty w przód i szerszy — fala jako sama refrakcja)
    const B = bowFields(X, Y, L);
    const wb = L.mul(K.bowW).mul(B.push.mul(2.0).add(1.0));
    const z = B.dr.div(wb);
    const gb = wb.mul(K.bowRefr).mul(z).mul(exp(z.mul(z).negate())).mul(B.angM).mul(U.bow.y).mul(U.on.z);
    ox.addAssign(gb.mul(B.dx).div(B.rho));
    oy.addAssign(gb.mul(Y).div(B.rho));
    // kadłub bez refrakcji (elipsa z marginesem — także nadbudówki widziane pod kątem)
    const cx = U.hull.x.add(U.hull.y).mul(0.5);
    const e = length(vec2(X.sub(cx).div(L.mul(0.5).add(K.hullPad)), Y.div(U.hull.w.mul(0.5).add(K.hullPad))));
    const hm = smoothstep(1.0, 1.25, e).mul(U.distGain);
    // układ statku → osie sceny → px bufora (pion × cos pochylenia)
    const o = vec2(U.rot.x.mul(ox).add(U.rot.z.mul(oy)), U.rot.y.mul(ox).add(U.rot.w.mul(oy))).mul(hm);
    return vec4(o.x.mul(U.ppu), o.y.mul(U.ppu).mul(U.cosT), 0.0, 0.0);
  })();
  return m;
}

// ---------------------------------------------------------------------------
// Strugi światła wzdłuż kursu (instancje)
// ---------------------------------------------------------------------------
export const STRUGI = Object.freeze({
  count: [520, 300, 80],           // pod płaszczyzną, w płaszczyźnie, nad statkiem
  z: [-1800, 0, 1100], zJit: [700, 60, 420],
  bright: [0.26, 0.7, 2.2],
  lenMul: [0.8, 1.15, 1.6],
  width: [1.0, 1.2, 1.5]           // [px]
});
export function buildStreaks() {
  const n = STRUGI.count[0] + STRUGI.count[1] + STRUGI.count[2];
  const base = new THREE.PlaneGeometry(1, 1, 1, 1);
  base.translate(0.5, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.getAttribute('position'));
  g.setAttribute('uv', base.getAttribute('uv'));
  g.setAttribute('normal', base.getAttribute('normal'));
  const a = new Float32Array(n * 4);
  const b = new Float32Array(n * 4);
  let k = 0;
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < STRUGI.count[layer]; i++, k++) {
      a[k * 4] = fxRandom.range(-1, 1);              // bok
      a[k * 4 + 1] = fxRandom.next();                // miejsce w okresie
      a[k * 4 + 2] = layer;
      a[k * 4 + 3] = 0.2 + 0.8 * Math.pow(fxRandom.next(), 2.2);    // jasność: większość ciemna, kilka jasnych
      b[k * 4] = STRUGI.lenMul[layer] * (0.35 + 1.5 * Math.pow(fxRandom.next(), 1.5));
      b[k * 4 + 1] = STRUGI.width[layer] * (0.8 + 0.5 * fxRandom.next());
      b[k * 4 + 2] = STRUGI.z[layer] + STRUGI.zJit[layer] * fxRandom.range(-1, 1);
      b[k * 4 + 3] = STRUGI.bright[layer];
    }
  }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);

  const m = new THREE.NodeMaterial();
  m.name = 'kilwater: strugi';
  m.transparent = true;
  m.depthWrite = false;
  m.depthTest = true;
  m.forceSinglePass = true;
  m.lights = false;
  m.fog = false;
  blendAddytywnePremul(m);
  // Wierzchołek jako zwykłe wyrażenia (bez Fn i bez przypisań): położenie i varyingi z tych samych węzłów atrybutów —
  // varyingProperty przypisywany w positionNode zostawał zerem (strugi nie rysowały się wcale, bez błędu).
  const iA = attribute('iA', 'vec4');
  const iB = attribute('iB', 'vec4');
  const isMid = step(0.5, iA.z);
  const isTop = step(1.5, iA.z);
  const ph = mix(mix(S.phase.x, S.phase.y, isMid), S.phase.z, isTop);
  const head = fract(iA.y.sub(ph)).mul(S.ext.x.mul(2.0)).sub(S.ext.x);
  const len = S.len.mul(iB.x);
  // uv.x = 1 przy głowie: x rośnie z uv.x jak w kwadzie płaszczyzny (odwrotna kolejność wierzchołków = trójkąty tyłem)
  const px = mix(head.sub(len), head, uv().x);
  const wWorld = max(iB.y, 1.0).div(max(S.ppu, 1e-6));
  const py = iA.x.mul(S.ext.y).add(uv().y.sub(0.5).mul(wWorld));
  const pos = vec3(px, py, iB.z);
  m.positionNode = pos;
  const ends = smoothstep(S.ext.x.negate(), S.ext.x.mul(-0.8), head.sub(len)).mul(float(1.0).sub(smoothstep(S.ext.x.mul(0.8), S.ext.x, head)));
  const vLoc = varying(pos, 'vStrugaLoc');
  const vInfo = varying(vec4(iA.w.mul(iB.w), ends, isTop, isMid), 'vStrugaInfo');
  m.fragmentNode = Fn(() => {
    const t = float(1.0).sub(uv().x);                // 0 — głowa, 1 — ogon
    const yy = uv().y.mul(2.0).sub(1.0);
    const across = float(1.0).sub(yy.mul(yy));
    const tail = float(1.0).sub(t).toVar();
    const head = smoothstep(0.0, 0.03, t);
    // nad statkiem: obraz punktu na wysokości z leży przesunięty o z · up — nad kadłubem gaśnie (kadłub czysty)
    const p = vLoc.xy.add(S.up.mul(vLoc.z));
    const e = length(vec2(p.x.sub(S.hull.x).div(S.hull.y), p.y.div(S.hull.z)));
    const hullClear = mix(float(1.0), smoothstep(1.0, 1.6, e), vInfo.z);
    const I = vInfo.x.mul(vInfo.y).mul(tail.mul(tail)).mul(head).mul(across).mul(hullClear).mul(S.vis);
    const col = mix(mix(vec3(0.30, 0.44, 0.85), vec3(0.55, 0.74, 1.0), vInfo.w), vec3(0.82, 0.9, 1.0), vInfo.z);
    return vec4(col.mul(I), 0.0);
  })();
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'kilwater: strugi';
  mesh.frustumCulled = false;
  return mesh;
}

