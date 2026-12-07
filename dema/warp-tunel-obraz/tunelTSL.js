// dema/warp-tunel-obraz/tunelTSL.js
//
// OBRAZ TUNELU (TSL, graf raz na demo; bez Core3D — buduje się też w Node w teście): bryła koryta pod statkiem, zasłona
// świata (czerń poza tunelem), rzadkie łuki światła nad statkiem i błysk przylotu. Wszystkie siatki leżą w passie gry
// (warstwa 0, kamera ortho z pochyleniem Core3D) z pozycją = poza RENDERU statku (duży offset w mesh.position, dane
// względem niego). Kształt liczy wierzchołek z uniformów (oś — te same wzory co tunelOs.js), wzór materii — fragment.
//
// UKŁAD: lokalnie wokół statku, osie SCENY (x, −y gry, z w górę). Kurs `dir` (scena), lewo = (−dir.y, dir.x).
// Współrzędne tunelu: U — wzdłuż kursu od statku [j.], s — od osi w bok [j.], side = ±1 (lewa / prawa połowa — szew na osi,
// żeby rozdarcie przy wyjściu mogło rozsunąć połowy), acr — współrzędna wzoru w poprzek (≈ długość łuku przekroju: na
// stromej ścianie wzór gęstnieje — „ściska się, gdzie ściany idą w górę”, jak na wzorze `tunel-lot.png`).

import * as THREE from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, uniform, uniformArray, positionGeometry, varyingProperty, mx_noise_float, sin, cos, abs,
  clamp, smoothstep, mix, exp, fract, floor, fwidth, max, min, normalize, cross, dot, length, step, sign, int, If, Discard, PI
} from 'three/tsl';
import { blendAddytywnePremul } from '../../src/3d/tsl/mieszanie.js';
import { billboardOffset } from '../../src/3d/tsl/billboard3D.js';
import { TUNEL_OS } from './tunelOs.js';

const TAU = Math.PI * 2;
export const ARC_CAP = 12;            // łuków naraz (pierścień slotów na CPU)
export const ARC_SEGMENTS = 56;
export const TROUGH_NU = 360;          // segmentów wzdłuż
export const TROUGH_NV = 44;           // segmentów w poprzek (na połowę)

/** Kształt przekroju (j. świata): dno, ściana, grzbiet brzegu, zewnętrzny stok. */
export const PRZEKROJ = Object.freeze({
  floorHalf: 1500,   // pół szerokości dna (wzór: kanał ~1,6 długości kadłuba)
  crestLat: 2550,    // grzbiet brzegu od osi
  crestZ: 1150,      // wysokość grzbietu (statek: z 0, stępka −117) — niżej niż 1,19 · odległość: brzeg nie zasłania statku
  floorZ: -380,      // dno pod statkiem
  outerZ: -2600,     // zewnętrzny stok opada w ciemność
  bowl: 160          // dno lekko wklęsłe
});

/** Uniformy obrazu (jeden zestaw — domyślna grupa, jeden bufor). Wektory zerowane w biegu startują od zer (pułapka 46). */
export function createTunelUniforms() {
  return {
    dir: uniform(new THREE.Vector2(1, 0)),                      // kurs (scena)
    len: uniform(30000),                                        // pół długości siatki wzdłuż kursu [j.]
    outer: uniform(14000),                                      // zasięg zewnętrznego stoku od osi [j.]
    prof: uniform(new THREE.Vector4(PRZEKROJ.floorHalf, PRZEKROJ.crestLat, PRZEKROJ.crestZ, PRZEKROJ.floorZ)),
    prof2: uniform(new THREE.Vector4(PRZEKROJ.outerZ, PRZEKROJ.bowl, 0, 0)),
    bend: uniform(new THREE.Vector4(0, 0, 0, 0)),               // amp [j.], faza Φ [j.], g(Φ), przesunięcie w bok [j.]
    mode: uniform(new THREE.Vector2(1, 0)),                     // wagi trybów zakrętów: (PLYNIE, PROSTO)
    straight: uniform(new THREE.Vector2(TUNEL_OS.straightNear, TUNEL_OS.straightFar)), // strefa prosta PROSTO [j.]
    flow: uniform(0),                                           // faza wzoru materii [j.] (CPU: ∫ prędkość widoczna dt)
    time: uniform(0),                                           // [s] zegar klatki (migotanie)
    win: uniform(new THREE.Vector4(0, 0, 1000, 1000)),          // okno: otwarcie, środek U, pół długości, miękkość [j.]
    pres: uniform(new THREE.Vector4(-1e7, 1500, 1, 1)),         // brzeg tunelu U, miękkość, alfa ściany, alfa zasłony
    rim: uniform(new THREE.Vector4(-1e7, 900, 0, 0)),           // świecący front: U, szerokość, siła, —
    tear: uniform(new THREE.Vector4(1e7, 0, 0, 30000)),         // rozdarcie: front U, wiek [s], włączone, prędkość frontu [j/s]
    view: uniform(new THREE.Vector4(Math.cos(0.698), Math.sin(0.698), 7, 850)), // cos, sin pochylenia, j. / px, pół kadłuba
    arcGain: uniform(1),
    flash: uniform(new THREE.Vector4(0, 0, 0, 0))               // błysk: siła, promień [j.], u dziobu [j.], z [j.]
  };
}

// --- oś (te same wzory co tunelOs.js: osG, osG1, osOffset) — wklejane wyrażenia, bez setLayout (pułapki 1, 35) ---
const P = TUNEL_OS;
const K1 = TAU / P.bendLen;
const K2 = TAU / P.bendLen2;
const M2 = P.bendMix2;
function gNode(s) {
  return sin(s.mul(K1)).mul(1 - M2).add(sin(s.mul(K2).add(P.bendPhase2)).mul(M2));
}
function g1Node(s) {
  return cos(s.mul(K1)).mul((1 - M2) * K1).add(cos(s.mul(K2).add(P.bendPhase2)).mul(M2 * K2));
}
/** Wychylenie osi a(U) i nachylenie da/dU (tryby jako maski 0/1 — bez gałęzi, pułapka 39). */
function axisNodes(U, u) {
  const s = U.add(u.bend.y);
  const g = gNode(s);
  const g1 = g1Node(s);
  const span = max(u.straight.y.sub(u.straight.x), 1.0);
  const x = clamp(abs(U).sub(u.straight.x).div(span), 0.0, 1.0);
  const w = x.mul(x).mul(x).mul(x.mul(x.mul(6.0).sub(15.0)).add(10.0));
  const w1 = x.mul(x).mul(x.sub(1.0)).mul(x.sub(1.0)).mul(30.0).div(span).mul(sign(U));
  const a = u.bend.x.mul(u.mode.x.mul(g.sub(u.bend.z)).add(u.mode.y.mul(w).mul(g)));
  const da = u.bend.x.mul(u.mode.x.mul(g1).add(u.mode.y.mul(w1.mul(g).add(w.mul(g1)))));
  return { a, da };
}

/** Okno w punkcie U (tunelOs.windowSpan × otwarcie). */
function windowNode(U, u) {
  const d = abs(U.sub(u.win.y)).sub(u.win.z).div(max(u.win.w, 1.0));
  const t = clamp(d, 0.0, 1.0);
  return u.win.x.mul(float(1.0).sub(t.mul(t).mul(t).mul(t.mul(t.mul(6.0).sub(15.0)).add(10.0))));
}
/** Obecność tunelu w U (wlot w ładowaniu, front zamknięcia po kopie). */
function presenceNode(U, u) {
  return smoothstep(u.pres.x, u.pres.x.add(u.pres.y), U);
}
/**
 * Rozdarcie: torn — 1 przed frontem (front biegnie od dziobu wstecz), ageAt — wiek miejsca od chwili, gdy front je minął [s]:
 * min(wiek zdarzenia, (U − front) / prędkość frontu) (przed dziobem = wiek zdarzenia, za frontem < 0).
 */
function tearNodes(U, u, sAbs = null) {
  // klin: miejsce w odległości s od osi rwie się, gdy front minie U − 0,7·s (wierzchołek przy dziobie, ściany później)
  const Ue = sAbs ? U.sub(sAbs.mul(0.7)) : U;
  const torn = smoothstep(u.tear.x.sub(120.0), u.tear.x.add(520.0), Ue).mul(u.tear.z);
  const ageAt = min(u.tear.y, Ue.sub(u.tear.x).div(max(u.tear.w, 1.0)));
  return { torn, ageAt };
}

// hasz z float (id linii, małe liczby): bez sin dużych argumentów
function hash11(p) {
  const q = fract(p.mul(0.1031));
  const r = q.mul(q.add(33.33));
  return fract(r.mul(r.add(q)).mul(2.0).add(q.mul(17.0)));
}

// ---------------------------------------------------------------------------
// Koryto
// ---------------------------------------------------------------------------

/** Siatka koryta: dwie połowy (side = ±1) z szwem na osi; pozycja = (uN ∈ [−1, 1], vN ∈ [0, 1], side). */
export function createTroughGeometry(nu = TROUGH_NU, nv = TROUGH_NV) {
  const vertsPerHalf = (nu + 1) * (nv + 1);
  const pos = new Float32Array(vertsPerHalf * 2 * 3);
  const idx = [];
  let o = 0;
  for (let h = 0; h < 2; h++) {
    const side = h === 0 ? 1 : -1;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        pos[o++] = -1 + 2 * i / nu;
        pos[o++] = j / nv;
        pos[o++] = side;
      }
    }
    const base = h * vertsPerHalf;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i;
        const b = a + 1;
        const c = a + (nu + 1);
        const d = c + 1;
        // obie połowy przodem do góry (+z) — lewa (side +1) i prawa mają odwrotny obieg w (u, v)
        if (side > 0) idx.push(a, b, d, a, d, c);
        else idx.push(a, d, b, a, c, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

export function createTroughMaterial(u) {
  const vU = varyingProperty('float', 'vTunU');
  const vAcr = varyingProperty('float', 'vTunAcr');
  const vS = varyingProperty('float', 'vTunS');
  const vNrm = varyingProperty('vec3', 'vTunNrm');
  const vWin = varyingProperty('float', 'vTunWin');
  const vTorn = varyingProperty('vec2', 'vTunTorn');      // (rozdarte 0..1, wiek miejsca od rozdarcia [s])
  const vPres = varyingProperty('float', 'vTunPres');

  const mat = new THREE.MeshBasicNodeMaterial();
  mat.name = 'tunel (koryto)';
  mat.transparent = true;
  mat.depthWrite = true;
  mat.depthTest = true;
  mat.side = THREE.DoubleSide;
  mat.forceSinglePass = true;
  mat.lights = false;
  mat.fog = false;

  mat.positionNode = Fn(() => {
    const G = positionGeometry;
    const U = G.x.mul(u.len).toVar();
    const vN = G.y;
    const side = G.z;
    const fh = u.prof.x;
    const cl = u.prof.y;
    const cz = u.prof.z;
    const fz = u.prof.w;
    const oz = u.prof2.x;
    const ol = max(u.outer, cl.add(2000.0));
    const c2 = cl.add(650.0);
    // gęstsze próbkowanie ściany: dno 0–0,28, ściana z grzbietem 0,28–0,62, zewnętrzny stok 0,62–1
    const s = fh.mul(clamp(vN.div(0.28), 0.0, 1.0))
      .add(c2.sub(fh).mul(clamp(vN.sub(0.28).div(0.34), 0.0, 1.0)))
      .add(ol.sub(c2).mul(clamp(vN.sub(0.62).div(0.38), 0.0, 1.0))).toVar();
    const tr = clamp(s.sub(fh).div(cl.sub(fh)), 0.0, 1.0).toVar();
    const tf = clamp(s.sub(cl).div(ol.sub(cl)), 0.0, 1.0).toVar();
    // ściana: ćwierć rury (stroma u góry, łagodna u dna), grzbiet zaokrąglony; zewnętrzny stok — smoothstep w ciemność
    const rise = tr.mul(tr).mul(float(3.0).sub(tr.mul(2.0)));
    const fall = tf.mul(tf).mul(float(3.0).sub(tf.mul(2.0)));
    const tb = clamp(s.div(fh), 0.0, 1.0);
    const zFull = fz.add(cz.sub(fz).mul(rise)).sub(cz.sub(oz).mul(fall)).add(u.prof2.y.mul(tb).mul(tb)).toVar();
    // nachylenie przekroju dz/ds (normalna do cieniowania)
    const dRise = tr.mul(float(1.0).sub(tr)).mul(6.0).div(cl.sub(fh));
    const dFall = tf.mul(float(1.0).sub(tf)).mul(6.0).div(ol.sub(cl));
    const dzds = cz.sub(fz).mul(dRise).sub(cz.sub(oz).mul(dFall)).toVar();
    // współrzędna wzoru w poprzek ≈ długość łuku przekroju
    const acr = s.add(cz.sub(fz).mul(rise)).add(cz.sub(oz).mul(fall));
    // fazy: obecność (wlot / front zamknięcia), ściany rosną za frontem
    const pres = presenceNode(U, u).toVar();
    const grow = smoothstep(u.pres.x, u.pres.x.add(2800.0), U);
    // rozdarcie: połowy rozchodzą się klinem od frontu (V przed dziobem), materia rozciąga się w poprzek
    const T = tearNodes(U, u, s);
    const torn = T.torn.toVar();
    // klin bez załamania: gładkie max(U − front, 0) (softplus kwadratowy, promień 900 j.)
    const dT = U.sub(u.tear.x);
    const dTs = dT.add(dT.mul(dT).add(900.0 * 900.0).sqrt()).mul(0.5);
    // krawędź rozcięcia postrzępiona: drganie wzdłuż prądu (inne dla każdej połowy)
    const jagV = mx_noise_float(vec3(U.mul(1 / 820), side.mul(3.1), 2.0)).mul(380.0);
    const split = dTs.mul(0.36).add(T.ageAt.max(0.0).mul(2600.0)).add(jagV).mul(torn);
    // okno: ściany rozchodzą się łukiem wokół prześwitu (tunel „puchnie” przy planecie), dno zostaje pod statkiem
    const winV = windowNode(U, u).toVar();
    const sT = s.mul(torn.mul(0.2).add(1.0)).add(max(s.sub(fh.mul(0.6)), 0.0).mul(winV).mul(0.6)).add(split);
    const z = mix(fz, zFull, grow).add(split.mul(0.1));
    // oś (zakręty) + przesunięcie w bok: koryto leży w kadrze symetrycznie wokół statku (bend.w — z kamery)
    const ax = axisNodes(U, u);
    const lat = ax.a.add(side.mul(sT)).add(u.bend.w);
    const dir = u.dir;
    const left = vec2(dir.y.negate(), dir.x);
    const xy = dir.mul(U).add(left.mul(lat));
    const nH = left.mul(side.mul(dzds).negate());
    vU.assign(U);
    vAcr.assign(side.mul(acr));
    vS.assign(s);
    vNrm.assign(vec3(nH, 1.0));
    vWin.assign(winV);
    vTorn.assign(vec2(torn, T.ageAt));
    vPres.assign(pres);
    return vec3(xy, z);
  })();

  // linia zera szumu o stałej szerokości w pikselach (d — odległość od zera w px: |r| / fwidth(r))
  const lineAt = (r, fw, w0, w1) => float(1.0).sub(smoothstep(w0, w1, abs(r).div(fw)));

  mat.fragmentNode = Fn(() => {
    const U = vU.toVar();
    const fa = vAcr.toVar();
    const win = vWin.toVar();
    const torn = vTorn.x.toVar();
    const age = vTorn.y.toVar();
    const sN = vS.toVar();
    const fh = u.prof.x;
    const cl = u.prof.y;
    // strefy przekroju: dno, ściana, grzbiet brzegu, zewnętrzny stok (gaśnie w czerń)
    const floorW = float(1.0).sub(smoothstep(fh.mul(0.75), fh.add(400.0), sN)).toVar();
    const dc = sN.sub(cl).div(950.0);
    const crestW = exp(dc.mul(dc).negate()).toVar();
    const innerW = smoothstep(fh.mul(0.6), fh.add(600.0), sN).mul(float(1.0).sub(smoothstep(cl.sub(200.0), cl.add(700.0), sN))).toVar();
    const outerW = smoothstep(cl.add(200.0), cl.add(1600.0), sN).toVar();
    const outerFade = float(1.0).sub(smoothstep(cl.add(700.0), cl.add(3900.0), sN)).toVar();
    // w oknie włókna się prostują (pasma równoległe): mniejszy meander i turbulencja; w strzępach — więcej turbulencji
    const calmK = win.toVar();
    const calm = float(1.0).sub(calmK.mul(0.9)).toVar();
    const fu = U.add(u.flow).toVar();
    const fuS = fu;
    // meander i turbulencja (na ścianach i brzegach silniejsza — dno płynie gładko jak rzeka). Nachylenie przesunięcia
    // w poprzek < 1 — współrzędna faw rośnie z fa, więc jej poziomice (pasma) się nie zamykają.
    const turb = innerW.add(crestW).add(outerW.mul(0.7)).mul(0.9).add(0.45).add(torn.mul(1.6)).mul(calm).toVar();
    const m1 = mx_noise_float(vec3(fu.mul(1 / 17000), fa.mul(1 / 3600), 0.37));
    const m2 = mx_noise_float(vec3(fu.mul(1 / 6000), fa.mul(1 / 1400), 5.1)).toVar();
    const m3 = mx_noise_float(vec3(fu.mul(1 / 2600), fa.mul(1 / 900), 7.7));
    const faw = fa.add(m1.mul(700.0).add(m2.mul(230.0)).mul(calm)).add(m3.mul(150.0).mul(turb)).toVar();
    // pasma wzdłuż prądu = poziomice faw (szum 1D w poprzek, wzdłuż bardzo powoli — pasma łączą się i rozchodzą)
    const rF = mx_noise_float(vec3(faw.mul(1 / 36), fuS.mul(1 / 42000), 1.7)).toVar();
    const rM = mx_noise_float(vec3(faw.mul(1 / 140), fuS.mul(1 / 52000), 9.2)).toVar();
    const fawV = faw.add(m2.mul(160.0).mul(calm)).add(m3.mul(90.0).mul(turb));
    const rV = mx_noise_float(vec3(fawV.mul(1 / 360), fuS.mul(1 / 60000), 11.0)).toVar();
    // rozgałęzione włókna żył (linie zera szumu 2D — tylko na grzbietach i ścianach)
    const rB = mx_noise_float(vec3(fuS.mul(1 / 5200), faw.mul(1 / 210), 21.0)).toVar();
    // pochodne przed jakąkolwiek gałęzią (pułapki 15, 29)
    const pxA = max(fwidth(fa), 1e-3).toVar();
    const fF = max(fwidth(rF), 1e-6).toVar();
    const fM = max(fwidth(rM), 1e-6).toVar();
    const fV = max(fwidth(rV), 1e-6).toVar();
    const fB = max(fwidth(rB), 1e-6).toVar();
    // jasność wzdłuż pasm (odcinki włókien, nie jednolite kreski)
    const segF = smoothstep(0.32, 0.75, mx_noise_float(vec3(fu.mul(1 / 1500), faw.mul(1 / 60), 13.0)).mul(0.5).add(0.5));
    const segM = smoothstep(0.25, 0.7, mx_noise_float(vec3(fu.mul(1 / 3600), faw.mul(1 / 220), 17.0)).mul(0.5).add(0.5));
    const lineF = lineAt(rF, fF, 0.35, 1.15).mul(smoothstep(1.8, 4.0, float(36.0 * 0.6).div(pxA))).mul(segF).toVar();
    const lineM = lineAt(rM, fM, 0.5, 1.5).mul(smoothstep(2.0, 5.0, float(140.0 * 0.6).div(pxA))).mul(segM.mul(0.75).add(0.25)).toVar();
    // żyły grubsze na grzbietach (liny światła) i z miękką poświatą wokół
    const kV = crestW.mul(1.9).add(innerW.mul(0.6)).add(1.0).toVar();
    const dV = abs(rV).div(fV).toVar();
    const lineV = float(1.0).sub(smoothstep(kV.mul(0.65), kV.mul(2.0), dV)).toVar();
    const haloV = exp(dV.div(kV.mul(5.5)).mul(dV.div(kV.mul(5.5))).negate()).toVar();
    const lineB = lineAt(rB, fB, 0.45, 1.3).toVar();
    // rozkład jasności: wiązki, włosy, marmur / skała brzegów, iskry
    const bundle = smoothstep(0.4, 0.82, mx_noise_float(vec3(fu.mul(1 / 9500), fa.mul(1 / 1900), 41.0)).mul(0.5).add(0.5)).toVar();
    // duże ciemne pustki i jasne skupiska (kontrast jak na wzorze)
    const cloud = smoothstep(0.25, 0.75, mx_noise_float(vec3(fu.mul(1 / 14000), fa.mul(1 / 3600), 45.0)).mul(0.5).add(0.5)).toVar();
    const bundle2 = smoothstep(0.5, 0.85, mx_noise_float(vec3(fu.mul(1 / 3800), fa.mul(1 / 700), 43.0)).mul(0.5).add(0.5));
    const hair = mx_noise_float(vec3(fu.mul(1 / 2600), fa.mul(1 / 420), 31.0)).mul(0.5).add(0.5).toVar();
    const marble = mx_noise_float(vec3(fu.mul(1 / 7200), faw.mul(1 / 950), 51.0)).mul(0.5).add(0.5).toVar();
    const rock = mx_noise_float(vec3(fu.mul(1 / 1900), faw.mul(1 / 1250), 57.0)).mul(0.6)
      .add(mx_noise_float(vec3(fu.mul(1 / 760), faw.mul(1 / 520), 59.0)).mul(0.4)).mul(0.5).add(0.5).toVar();
    const glint = smoothstep(0.7, 0.92, mx_noise_float(vec3(fu.mul(1 / 700), fa.mul(1 / 200), 63.0)).mul(0.5).add(0.5));
    // impulsy prądu: jasne fale biegnące po żyłach szybciej niż materia (wzór „elektrycznych” żył)
    const pulse = smoothstep(0.62, 0.95, mx_noise_float(vec3(U.add(u.flow.mul(1.45)).mul(1 / 2400), faw.mul(1 / 520), 71.0)).mul(0.5).add(0.5)).toVar();
    // światło przekroju: ściana zwrócona do kamery jaśniejsza
    const nrm = normalize(vNrm);
    const toCam = vec3(0.0, u.view.y.negate(), u.view.x);
    const lit = clamp(dot(nrm, toCam), 0.0, 1.0).mul(0.8).add(0.3).toVar();
    // wagi stref: tło, pasma, żyły
    const wBase = floorW.mul(0.7).add(innerW.mul(1.0)).add(crestW.mul(1.1)).add(outerW.mul(0.5)).toVar();
    const cl2 = cloud.mul(0.85).add(0.15);
    const wLine = floorW.mul(0.42).add(innerW.mul(1.1)).add(crestW.mul(1.55)).add(outerW.mul(0.16)).mul(cl2).toVar();
    const wVein = floorW.mul(0.18).add(innerW.mul(0.85)).add(crestW.mul(1.9)).add(outerW.mul(0.12)).mul(cloud.mul(0.7).add(0.3)).toVar();
    const deep = mix(vec3(0.0016, 0.004, 0.014), vec3(0.007, 0.019, 0.062), marble);
    const rockC = mix(vec3(0.0004, 0.001, 0.0035), vec3(0.016, 0.036, 0.095), rock.mul(rock).mul(rock).mul(1.6));
    const base = mix(deep, rockC, outerW).mul(lit).mul(wBase);
    const cF = vec3(0.045, 0.13, 0.42).mul(lineF).mul(hair.mul(0.75).add(0.25)).mul(lit).mul(wLine);
    const cM = vec3(0.06, 0.19, 0.66).mul(lineM).mul(bundle.mul(0.7).add(0.3)).mul(lit).mul(wLine);
    const cV = vec3(0.3, 0.68, 2.6).mul(lineV.add(haloV.mul(0.22))).mul(bundle).mul(wVein).mul(pulse.mul(1.3).add(0.6));
    const cB = vec3(0.13, 0.32, 1.15).mul(lineB).mul(bundle2).mul(crestW.mul(1.1).add(innerW.mul(0.35)).add(0.04));
    const cG = vec3(1.5, 2.1, 3.6).mul(max(max(lineV, lineB.mul(0.7)), lineM.mul(0.55))).mul(glint).mul(bundle.mul(0.7).add(0.3)).mul(pulse.mul(0.8).add(0.5))
      .mul(crestW.mul(1.2).add(innerW.mul(0.45)).add(floorW.mul(0.12)));
    const colWall = base.add(cF).add(cM).add(cB).add(cV).add(cG).mul(outerFade).toVar();
    const edgeK = max(u.outer, cl.add(2100.0));
    // przy przylocie zewnętrzny stok znika razem z zasłoną (wokół wstęgi tunelu widać przestrzeń)
    const clearOut = u.tear.z.mul(smoothstep(0.0, 0.16, u.tear.y)).mul(smoothstep(cl.add(150.0), cl.add(1600.0), sN));
    // zewnętrzny stok przechodzi w przezroczystość daleko przed brzegiem siatki — wtapia się w zasłonę (kadr szerszy niż
    // siatka przy 5120 × 1440 nie pokazuje krawędzi)
    const aWall = float(1.0).sub(smoothstep(cl.add(2300.0), min(cl.add(4300.0), edgeK.mul(0.95)), sN)).mul(float(1.0).sub(clearOut));
    // OKNO: nad dnem prześwit, ściany i grzbiety rzedną w cienkie równoległe smugi, zewnętrzny stok znika
    const strands = lineM.mul(bundle.mul(0.8).add(0.2)).add(lineV.mul(bundle)).add(lineF.mul(hair).mul(0.2)).toVar();
    const zoneWin = innerW.add(crestW.mul(1.2)).add(floorW.mul(0.12)).mul(float(1.0).sub(outerW.mul(0.85))).toVar();
    const colWin = vec3(0.26, 0.6, 1.9).mul(strands).mul(zoneWin);
    const aWin = clamp(strands.mul(0.9).mul(zoneWin).add(zoneWin.mul(0.02)), 0.0, 1.0);
    // ROZDARCIE: zostają długie strzępy przy krawędziach rozcięcia (dno przy osi), gasną od chwili rozdarcia; reszta znika
    const fade = float(1.0).sub(smoothstep(0.08, 0.9, age)).toVar();
    const cut = smoothstep(-0.12, 0.22, mx_noise_float(vec3(fu.mul(1 / 6500), faw.mul(1 / 200), 77.0)).add(0.3).sub(age.mul(1.0)));
    // postrzępiona krawędź rozcięcia (szerokość pasa strzępów zmienna wzdłuż prądu)
    const jag = mx_noise_float(vec3(fu.mul(1 / 1400), sN.mul(1 / 500), 83.0)).mul(0.5).add(0.5);
    const se = sN.div(jag.mul(1100.0).add(500.0));
    const edgeShred = exp(se.mul(se).negate()).toVar();
    const shred = strands.add(lineF.mul(0.4)).mul(cut).mul(edgeShred).toVar();
    const dRim = U.sub(sN.mul(0.7)).sub(u.tear.x).div(700.0);
    const rimT = exp(dRim.mul(dRim).negate()).mul(u.tear.z).mul(edgeShred);
    const colTear = vec3(0.3, 0.64, 2.0).mul(shred).mul(rimT.mul(3.0).add(1.0)).mul(fade).add(vec3(0.6, 1.0, 2.6).mul(rimT).mul(0.6));
    const aTear = clamp(shred.mul(fade).mul(1.2).add(rimT.mul(0.35)), 0.0, 1.0);
    // składanie: ściana → okno → rozdarcie
    const col = mix(mix(colWall, colWin, win), colTear, torn).toVar();
    // zewnętrzny stok (ciemna skała) znika już przy częściowym otwarciu okna — bez ciemnego pasa na skraju prześwitu
    const outerGone = float(1.0).sub(outerW.mul(smoothstep(0.0, 0.45, win)));
    const alpha = mix(mix(aWall, aWin, win), aTear, torn).mul(outerGone).mul(vPres).mul(u.pres.z).toVar();
    // świecący front (wlot w ładowaniu, front zamknięcia po kopie)
    const dF = U.sub(u.rim.x).div(u.rim.y);
    const rimF = exp(dF.mul(dF).negate()).mul(u.rim.z).mul(outerFade);
    col.addAssign(vec3(0.35, 0.75, 2.2).mul(rimF).mul(lineM.add(lineF).mul(0.7).add(0.25)));
    alpha.assign(clamp(alpha.add(rimF.mul(0.45)), 0.0, 1.0));
    If(alpha.lessThan(0.004), () => { Discard(); });
    return vec4(col, alpha);
  })();
  return mat;
}

// ---------------------------------------------------------------------------
// Zasłona świata (czerń poza tunelem; okno i rozdarcie ją zdejmują)
// ---------------------------------------------------------------------------

export function createVeilGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

/** veilU: uniform (x — pół szerokości, y — pół wysokości [j. sceny], z — wysokość płaszczyzny, w — tan pochylenia). */
export function createVeilMaterial(u, veilU) {
  const vXY = varyingProperty('vec2', 'vVeilXY');
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.name = 'tunel (zasłona)';
  mat.transparent = true;
  mat.depthWrite = false;
  mat.depthTest = true;
  mat.lights = false;
  mat.fog = false;
  mat.positionNode = Fn(() => {
    const G = positionGeometry;
    const xy = vec2(G.x.mul(veilU.x), G.y.mul(veilU.y));
    // punkt dna (z ≈ dno tunelu) na tym samym promieniu widoku: y + (z − z_dna) · tg pochylenia — okna zasłony leżą
    // w kadrze tam, gdzie okna koryta
    vXY.assign(vec2(xy.x, xy.y.add(veilU.z.sub(u.prof.w).mul(veilU.w))));
    return vec3(xy, veilU.z);
  })();
  mat.fragmentNode = Fn(() => {
    const p = vXY.toVar();
    const U = dot(p, u.dir).toVar();
    const pres = presenceNode(U, u).mul(u.pres.w);
    const win = windowNode(U, u);
    // odległość od osi tunelu (wijącej się) — klin rozdarcia i odsłonięcie przestrzeni poza wstęgą
    const lat = dot(p, vec2(u.dir.y.negate(), u.dir.x)).toVar();
    const axV = axisNodes(U, u);
    const sV = abs(lat.sub(u.bend.w).sub(axV.a)).toVar();
    const T = tearNodes(U, u, sV);
    const clear = T.torn.mul(smoothstep(0.0, 0.32, T.ageAt));
    // przylot: poza wstęgą tunelu (dno, ściany, grzbiety) zasłona schodzi w tej samej chwili co rozdarcie
    const clearOut = u.tear.z.mul(smoothstep(0.0, 0.16, u.tear.y)).mul(smoothstep(u.prof.y.add(300.0), u.prof.y.add(2200.0), sV));
    const alpha = clamp(pres.mul(float(1.0).sub(win)).mul(float(1.0).sub(clear)).mul(float(1.0).sub(clearOut)), 0.0, 1.0).toVar();
    If(alpha.lessThan(0.003), () => { Discard(); });
    const fu = U.add(u.flow.mul(0.35));
    const haze = mx_noise_float(vec3(fu.mul(1 / 21000), lat.mul(1 / 9000), 0.5)).mul(0.5).add(0.5);
    const col = mix(vec3(0.0016, 0.0028, 0.0085), vec3(0.004, 0.009, 0.026), haze);
    return vec4(col, alpha);
  })();
  return mat;
}

// ---------------------------------------------------------------------------
// Łuki światła nad statkiem
// ---------------------------------------------------------------------------

/** Wstęgi łuków: pozycja = (t ∈ [0, 1] wzdłuż łuku, sd = ±1 w poprzek wstęgi, numer łuku). */
export function createArcGeometry(cap = ARC_CAP, seg = ARC_SEGMENTS) {
  const pos = new Float32Array(cap * (seg + 1) * 2 * 3);
  const idx = [];
  let o = 0;
  for (let k = 0; k < cap; k++) {
    for (let i = 0; i <= seg; i++) {
      for (const sd of [-1, 1]) { pos[o++] = i / seg; pos[o++] = sd; pos[o++] = k; }
    }
    const base = k * (seg + 1) * 2;
    for (let i = 0; i < seg; i++) {
      const a = base + i * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

/** Dane łuków: A = (U środka [j.], skala wysokości, pochylenie wstecz, jasność), B = (t0, t1, szerokość [px], ziarno). */
export function createArcData(cap = ARC_CAP) {
  return {
    A: uniformArray(Array.from({ length: cap }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4').setName('tunArcA'),
    B: uniformArray(Array.from({ length: cap }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4').setName('tunArcB')
  };
}

export function createArcMaterial(u, arcs) {
  const vT = varyingProperty('float', 'vArcT');
  const vSd = varyingProperty('float', 'vArcSd');
  const vK = varyingProperty('float', 'vArcK');
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.name = 'tunel (łuki)';
  mat.transparent = true;
  mat.depthWrite = false;
  mat.depthTest = true;
  mat.side = THREE.DoubleSide;
  mat.forceSinglePass = true;
  mat.lights = false;
  mat.fog = false;
  blendAddytywnePremul(mat);
  mat.positionNode = Fn(() => {
    const G = positionGeometry;
    const t = G.x;
    const sd = G.y;
    const k = int(G.z);
    const A = arcs.A.element(k).toVar();
    const B = arcs.B.element(k).toVar();
    const th = mix(B.x, B.y, t).mul(PI).toVar();
    const Rl = u.prof.y.mul(A.y.mul(0.15).add(1.35));
    const Ha = A.y.mul(2900.0);
    const Uc = A.x.sub(A.z.mul(sin(th)).mul(Ha)).toVar();
    const ax = axisNodes(Uc, u);
    const lat = ax.a.add(cos(th).mul(Rl)).add(u.bend.w);
    const z = u.prof.z.add(sin(th).mul(Ha));
    const dir = u.dir;
    const left = vec2(dir.y.negate(), dir.x);
    const xy = dir.mul(Uc).add(left.mul(lat));
    // styczna (bez nachylenia osi) i oś szerokości ⟂ styczna i kierunek patrzenia (kamera ortho pochylona)
    const dU = A.z.mul(Ha).mul(cos(th)).negate();
    const dLat = Rl.mul(sin(th)).negate();
    const dz = Ha.mul(cos(th));
    const Tn = vec3(dir.mul(dU).add(left.mul(dLat)), dz);
    const fwd = vec3(0.0, u.view.y, u.view.x.negate());
    const cr = cross(Tn, fwd);
    const W = cr.div(max(length(cr), 1e-4));
    const half = B.z.mul(u.view.z).mul(0.5);
    // gaśnie przy statku (kadłub czysty): odległość w kadrze od środka (kamera prowadzi statek)
    const scr = vec2(xy.x, xy.y.mul(u.view.x).add(z.mul(u.view.y)));
    const clean = smoothstep(u.view.w.mul(0.95), u.view.w.mul(1.5), length(scr));
    const fadeEnds = smoothstep(0.0, 0.14, t).mul(float(1.0).sub(smoothstep(0.86, 1.0, t)));
    const pres = presenceNode(Uc, u);
    const win = windowNode(Uc, u);
    const T = tearNodes(Uc, u);
    vT.assign(t);
    vSd.assign(sd);
    vK.assign(A.w.mul(fadeEnds).mul(clean).mul(pres).mul(float(1.0).sub(win)).mul(float(1.0).sub(T.torn)).mul(u.arcGain));
    return vec3(xy, z).add(W.mul(sd).mul(half));
  })();
  mat.fragmentNode = Fn(() => {
    const prof = exp(vSd.mul(vSd).mul(-2.8));
    const flick = sin(u.time.mul(23.0).add(vT.mul(40.0))).mul(0.12).add(0.88);
    const k = vK.mul(prof).mul(flick).toVar();
    If(k.lessThan(0.002), () => { Discard(); });
    return vec4(vec3(0.55, 0.9, 1.9).mul(k), k);
  })();
  return mat;
}

// ---------------------------------------------------------------------------
// Błysk przylotu przy dziobie (kwad do kamery)
// ---------------------------------------------------------------------------

export function createFlashGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

export function createFlashMaterial(u) {
  const vQ = varyingProperty('vec2', 'vFlashQ');
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.name = 'tunel (błysk)';
  mat.transparent = true;
  mat.depthWrite = false;
  mat.depthTest = false;
  mat.side = THREE.DoubleSide;
  mat.forceSinglePass = true;
  mat.lights = false;
  mat.fog = false;
  blendAddytywnePremul(mat);
  mat.positionNode = Fn(() => {
    const G = positionGeometry;
    const r = u.flash.y;
    const c = vec3(u.dir.mul(u.flash.z), u.flash.w);
    vQ.assign(G.xy);
    return c.add(billboardOffset(G.x.mul(r), G.y.mul(r)));
  })();
  mat.fragmentNode = Fn(() => {
    const q = vQ.toVar();
    const r2 = dot(q, q);
    const core = exp(r2.mul(-26.0));
    const halo = exp(r2.mul(-5.0)).mul(0.35);
    const k = core.add(halo).mul(u.flash.x).mul(float(1.0).sub(smoothstep(0.85, 1.0, r2))).toVar();
    If(k.lessThan(0.002), () => { Discard(); });
    return vec4(mix(vec3(0.5, 0.75, 1.6), vec3(2.2, 2.6, 3.2), core).mul(k), k);
  })();
  return mat;
}
