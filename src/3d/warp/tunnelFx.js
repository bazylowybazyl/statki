// src/3d/warp/tunnelFx.js
//
// TUNEL WARPA — OBRAZ (demo „Tunel”, 2026-12-04 — dema/warp-tunel.html; NIEWPIĘTY w grę). Czyste funkcje: tunnelPath.js.
//
// Rura wokół kursu jako prawdziwa bryła w scenie (pochylona kamera daje bryłę). Patrzymy z góry, więc w praktyce to
// KORYTO: dno i ściany pod statkiem pełne (wnętrze — strona przednia siatki), nad statkiem rzadkie łuki (strona tylna:
// zewnętrze górnej połowy), ściana między kamerą a statkiem (przy pochyleniu bliższa krawędź widziana z zewnątrz) prawie
// przezroczysta; dalszą ścianę widać od środka. Pod rurą głębokie tło tej samej barwy (w kadrze 32:9 przy kursie w poprzek
// zakrętu rura bywa węższa niż kadr) — w stanie pełnym nie widać nic ze świata.
//
//   ŚCIANA  — niebiesko-czarny marmur z jasnymi żyłami płynącymi wzdłuż tunelu ku rufie; parametr dookoła rury idzie
//             po długości łuku przekroju (tunnelProfileTable), więc w kadrze wzór zagęszcza się na stromych ścianach
//             (widać krzywiznę), a na dnie jest równy. Wzór, zakręty i przepływ w jednostce `u` (pół mniejszego wymiaru
//             kadru — ten sam obraz w 16:9 i 32:9). Faza wzoru całkowana na CPU w okresach wzoru
//             (tunnelPath.stepTunnelPhases) — bez gotowania się, szum okresowy (zawinięcie fazy i szew dookoła bez skoku).
//   ZAKRĘTY — oś wije się (dwie harmoniczne w bok, jedna w pionie); wierzchołki liczą oś tą samą formułą co lustro CPU
//             (tunnelAxisAt), więc obraz statku (tryb „płynie zakrętami”) jedzie dokładnie po osi rury.
//   OKNA    — przy ciałach baza marmuru i tło gasną, zostają rzadkie smugi żył; świat prawdziwy (bez soczewki).
//   FAZY    — wlot przed dziobem w ładowaniu, domknięcie kadru od dziobu ku rufie w kopie, pęknięcie od dziobu w wyjściu
//             z błyskiem i jedną falą refrakcji w tej samej chwili.
//
// Technika: tylko TSL, rysuje Core3D (warstwa 0 — pass ortho, pod statkiem: głębia z wysokości), krok `Core3D.addFxStep`
// (siatki przestawiane w kroku same wołają `updateMatrixWorld()`), duży offset w `mesh.position` (statek), dane względem
// niego, czas z `Core3D.frameNowMs()`, materiały w rozgrzewce. Obraz statku (przesunięcie, odchylenie, przechył,
// pochylenie) — `TunnelFx.shipImageOut(fr, out)` dla haka sceny `opts.shipImage`.

import * as THREE from 'three/webgpu';
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, uniform, attribute, positionGeometry, varyingProperty,
  abs, max, min, exp, sin, cos, pow, sqrt, fract, floor, mod, mix, smoothstep, clamp, dot
} from 'three/tsl';
import { Core3D } from '../core3d.js';
import {
  TUNNEL_TUNE, tunnelSize, tunnelEnvelope, createTunnelPhases, stepTunnelPhases, tunnelShipImage, tunnelWallAlpha,
  tunnelWindScale, smoothScale, tunnelProfileTable, tunnelAroundCells
} from './tunnelPath.js';

const TAU = Math.PI * 2;
const SEG_ALONG = 220;
const SEG_AROUND = 144;
const PAT_WRAP = 64;            // okres szumu wzdłuż (zawinięcie fazy wzoru)
// przekrój po długości łuku (stały — wykładnik i proporcja z TUNNEL_TUNE przy budowie siatki)
const PROFILE = tunnelProfileTable(SEG_AROUND, TUNNEL_TUNE.profileP, TUNNEL_TUNE.heightK);

/** Wygląd (konsola dema: TunnelFx.look). Barwy liniowe; żyły HDR (> 1 świecą w bloomie). */
export const TUNNEL_LOOK = {
  baseDark: [0.0012, 0.0026, 0.008],
  baseLight: [0.008, 0.021, 0.06],
  baseGlow: [0.02, 0.055, 0.15],
  vein: [0.32, 0.6, 1.55],
  veinWidth: 0.035,          // grubość żyły [okres linii]
  patLen: 0.62,              // długość wzoru [u]
  rim: [0.45, 0.75, 1.7],
  backDark: [0.0008, 0.0016, 0.005],
  arcEvery: 1.15,            // odstęp łuków nad statkiem [u]
  arcAlpha: 0.14,
  lipAlpha: 0.12,            // bliższa ściana widziana z zewnątrz
  flash: [1.0, 1.3, 2.0],
  flashR: 0.95               // błysk przylotu [× długość kadłuba]
};

/* ============================================================================================================== */
/* uniformy (wspólne dla obu stron rury i tła)                                                                     */
const U = {
  dir: uniform(new THREE.Vector4(0, -1, 1, 2)),     // ux, uy, ref [j.], span [ref]
  unit: uniform(1),                                 // u [j.] — pół mniejszego wymiaru kadru (wzór, zakręty)
  size: uniform(new THREE.Vector4(1, 1, 1, 2.6)),   // W, H [j.], otwarcie, wykładnik profilu
  axK: uniform(new THREE.Vector4(1, 1, 1, 0.55)),   // k1, k2, kz [1/u], długość przypięcia [u]
  axP: uniform(new THREE.Vector4(0, 0, 0, 0)),      // fazy [rad], przypięcie 0 / 1
  axA: uniform(new THREE.Vector4(0, 0, 0, 0)),      // amplitudy [u] (× udział zakrętów × tunnelWindScale)
  cut: uniform(new THREE.Vector4(-2, 2, 0.05, 0)),  // sStart (prawdziwe s), sEnd (s rzutowane na kadr) [ref], miękkość [ref], jasność krawędzi
  cut2: uniform(new THREE.Vector4(0, 0, 0, 0)),     // przesunięcie s w kadrze na j. wysokości [ref / j.] (−tg pochylenia · uy / ref), udział tła, —, —
  wall: uniform(new THREE.Vector4(1, 1, 0, 0.62)),  // krycie bazy, krycie żył, błysk, długość wzoru [u]
  pat: uniform(new THREE.Vector4(0, 0, 0, 0)),      // faza wzoru [okresy], tg pochylenia, obraz statku w bok [j.], promień kadłuba [j.]
  cDark: uniform(new THREE.Vector3()), cLight: uniform(new THREE.Vector3()), cGlow: uniform(new THREE.Vector3()),
  cVein: uniform(new THREE.Vector3()), cRim: uniform(new THREE.Vector3()), cBack: uniform(new THREE.Vector3()),
  look: uniform(new THREE.Vector4(0.05, 0.48, 0.38, 0.1)), // grubość żył, odstęp łuków, krycie łuków, krycie bliższej ściany
  cells: uniform(24),                               // komórki wzoru dookoła rury (tunnelAroundCells — wielokrotność 4)
  back: uniform(new THREE.Vector4(1, 1, 0, 0)),     // pół wymiaru tła [j.] (wzdłuż, w poprzek), z tła [j.], —
  flash: uniform(new THREE.Vector4(0, 1, 0, 0)),    // jasność, promień [j.], —
  cFlash: uniform(new THREE.Vector3())
};

/* ============================================================================================================== */
/* szum okresowy (bez setLayout — funkcje wklejane; pułapki 1 i 35)                                               */
const hash21 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
function vnoise(p, per) {
  const i = floor(p);
  const f = fract(p);
  const u = f.mul(f).mul(float(3).sub(f.mul(2)));
  const i00 = mod(i, per);
  const i10 = mod(i.add(vec2(1, 0)), per);
  const i01 = mod(i.add(vec2(0, 1)), per);
  const i11 = mod(i.add(vec2(1, 1)), per);
  const a = mix(hash21(i00), hash21(i10), u.x);
  const b = mix(hash21(i01), hash21(i11), u.x);
  return mix(a, b, u.y);
}
// fbm: oktawy × 2 — okres w komórkach też × 2 (zawinięcie fazy o PAT_WRAP pasuje do każdej oktawy)
function fbm(p, per) {
  const n1 = vnoise(p, per);
  const n2 = vnoise(p.mul(2).add(vec2(17.3, 5.1)), per.mul(2));
  const n3 = vnoise(p.mul(4).add(vec2(3.7, 29.9)), per.mul(4));
  return n1.mul(0.55).add(n2.mul(0.3)).add(n3.mul(0.15));
}

/* ============================================================================================================== */
/* wierzchołki rury: (ŝ, a) → oś + profil, lustro tunnelAxisAt / tunnelProfile                                     */
function tubeVertex(vS, vA, vP, vLZ) {
  return Fn(() => {
    const sh = positionGeometry.x;                 // −1 … 1
    const a = positionGeometry.y;                  // 0 … 1 dookoła (ułamek obwodu)
    const prof = attribute('aProf', 'vec2');       // punkt przekroju po długości łuku [× W, × H] (tunnelProfileTable)
    const s = sh.mul(U.dir.w).toVar();             // [ref]
    const su = s.mul(U.dir.z).div(U.unit);         // [u]
    // oś
    const p1 = su.mul(U.axK.x).add(U.axP.x);
    const p2 = su.mul(U.axK.y).add(U.axP.y);
    const pz = su.mul(U.axK.z).add(U.axP.z);
    const q = su.div(U.axK.w);
    const g = float(1).sub(U.axP.w.mul(exp(q.mul(q).negate())));
    const axL = U.axA.x.mul(sin(p1)).add(U.axA.y.mul(sin(p2))).mul(g);
    const axZ = U.axA.z.mul(sin(pz)).mul(g);
    const px = prof.x;
    const pzz = prof.y;
    const W = U.size.x, H = U.size.y, open = U.size.z;
    // oś [u], przekrój [W, H]
    const lat = axL.mul(U.unit).add(px.mul(open).mul(W));
    const z = axZ.mul(U.unit).add(pzz.mul(H).mul(open));
    const along = s.mul(U.dir.z);
    const ux = U.dir.x, uy = U.dir.y;
    // osie gry: wzdłuż (ux, uy), w bok n = (−uy, ux); scena: (x, −y, z)
    const gx = along.mul(ux).sub(lat.mul(uy));
    const gy = along.mul(uy).add(lat.mul(ux));
    vS.assign(s);
    vA.assign(a);
    vP.assign(vec2(px, pzz));
    vLZ.assign(vec2(lat, z));
    return vec3(gx, gy.negate(), z);
  })();
}

/**
 * Żyły ściany (wklejane): długie smugi biegnące WZDŁUŻ rury — linie stałego kąta dookoła (komórki `ap`) z łagodnym
 * falowaniem (`warp`), każda linia z własną jasnością i rytmem odcinków wzdłuż (hasz numeru linii), odcinki płyną z fazą
 * wzoru ku rufie. Druga, gęstsza i słabsza rodzina — drobne smugi. Zwraca jasność (0..~1,3).
 */
function veinField(sp, ap, warp, vw, cells) {
  const v = ap.add(warp);
  const li = floor(v);
  const fv = fract(v).sub(0.5);
  const lh = hash21(vec2(mod(li, cells), 3.7));
  const core = exp(fv.mul(fv).div(vw.mul(vw)).negate());
  const halo = exp(fv.mul(fv).div(vw.mul(vw).mul(16.0)).negate()).mul(0.18);
  // odcinki: szum wzdłuż w rzędzie linii (okres wzdłuż = PAT_WRAP · 0,75 — całkowity, zawinięcie fazy bez szwu)
  const dash = smoothstep(0.4, 0.78, vnoise(vec2(sp.mul(0.75).add(lh.mul(37.0)), li), vec2(float(PAT_WRAP * 0.75), cells)));
  const main = core.add(halo).mul(dash).mul(lh.mul(0.75).add(0.25));
  const v2 = ap.add(warp).mul(2.0).add(0.5);
  const l2 = floor(v2);
  const f2 = fract(v2).sub(0.5);
  const dash2 = smoothstep(0.55, 0.85, vnoise(vec2(sp.mul(1.5), l2), vec2(float(PAT_WRAP * 1.5), cells.mul(2.0))));
  const fine = exp(f2.mul(f2).div(vw.mul(vw).mul(0.45)).negate()).mul(dash2).mul(0.32);
  return main.add(fine);
}

/** Kolor i krycie ściany (premultiplied). inner — wnętrze (strona przednia), inaczej zewnątrz (łuki, bliższa ściana). */
function wallFragment(inner, vS, vA, vP, vLZ) {
  return Fn(() => {
    const s = vS;
    const a = vA;
    // wzór: wzdłuż w okresach (faza z CPU), dookoła w komórkach (U.cells); skale × PAT_WRAP i × komórki całkowite — okres
    // szumu zgodny z zawinięciem fazy i ze szwem dookoła (dno rury, a = 0 / 1)
    const su = s.mul(U.dir.z).div(U.unit);           // [u]
    const sp = su.div(U.wall.w).add(U.pat.x);
    const cells = U.cells;
    const ap = a.mul(cells);
    const vw = U.look.x;
    // falowanie żył i marmuru: wolny szum rozciągnięty wzdłuż
    // ten sam szum w obu stronach rury (żyły stropu leżą na żyłach dna)
    const w1 = fbm(vec2(sp.mul(0.25), ap.mul(0.5)), vec2(float(PAT_WRAP * 0.25), cells.mul(0.5)));
    const warp = w1.sub(0.5).mul(0.7);
    const veins = veinField(sp, ap, warp, vw, cells).toVar();
    // ściany jaśniejsze (blask z głębi rury), dno ciemniejsze
    const wallK = pow(abs(vP.x), 4.0);
    const shade = float(0.55).add(wallK.mul(0.85));
    // cięcia: wlot — pierścień przekroju (prawdziwe s), pęknięcie — prosty front w kadrze (s + przesunięcie pochylenia
    // z wysokości: dno rury leży w kadrze o tg · głębokość dalej niż jego s), z rozpadem z szumu; jasny brzeg
    const ew = U.cut.z;
    const inStart = smoothstep(U.cut.x, U.cut.x.add(ew), s);
    const crack = vnoise(vec2(sp.mul(3.0), ap.mul(2.0)), vec2(float(PAT_WRAP * 3), cells.mul(2.0)));
    const sScreen = s.add(vLZ.y.mul(U.cut2.x));
    const dEnd = U.cut.y.sub(sScreen).sub(crack.mul(ew).mul(3.0));   // > 0 — ściana jeszcze stoi
    const inEnd = smoothstep(0.0, ew.mul(2.0), dEnd);
    const keep = inStart.mul(inEnd).toVar();
    const rimS = exp(abs(s.sub(U.cut.x)).div(ew.mul(1.2)).negate());
    const rimE = exp(abs(dEnd).div(ew.mul(0.7)).negate());
    const rim = rimS.add(rimE).mul(U.cut.w);
    const flash = U.wall.z;
    if (inner) {
      // marmur: ciemny granat, chmury rozciągnięte wzdłuż (przesunięcie domeny dookoła)
      const m = fbm(vec2(sp.mul(0.5), ap.add(w1.mul(3.0))), vec2(float(PAT_WRAP * 0.5), cells));
      const base = mix(U.cDark, U.cLight, smoothstep(0.32, 0.82, m)).add(U.cGlow.mul(smoothstep(0.7, 0.92, m).mul(veins.mul(0.5).add(0.15))));
      const aBase = U.wall.x.mul(keep);
      const aVein = U.wall.y.mul(keep);
      const rgb = base.mul(shade).mul(aBase)
        .add(U.cVein.mul(veins).mul(aVein).mul(shade).mul(float(1).add(flash.mul(2.5))))
        .add(U.cRim.mul(rim).mul(keep.add(0.2)));
      const alpha = clamp(aBase, 0.0, 1.0);
      return vec4(rgb, alpha);
    }
    // zewnątrz: nad płaszczyzną — rzadkie, cienkie łuki dookoła rury (gasną ku stropowi); pod nią — bliższa ściana
    // widziana z zewnątrz, prawie przezroczysta
    const above = smoothstep(0.0, 0.15, vP.y);
    const arcPh = su.div(U.look.y).add(U.pat.x.mul(U.wall.w).div(U.look.y));
    const ad = abs(fract(arcPh).sub(0.5));
    const arc = exp(ad.mul(ad).mul(-2600.0)).mul(float(1).sub(vP.y.mul(0.65)));
    // maska statku: łuki i żyły stropu gasną nad kadłubem W KADRZE — punkt na wysokości z leży w kadrze jak punkt
    // płaszczyzny przesunięty o tg · z ku górze ekranu (osie gry: y − tg · z), pion ekranu × cos; obraz statku
    // przesunięty w bok o U.pat.z
    const sW = s.mul(U.dir.z);
    const lW = vLZ.x.sub(U.pat.z);
    const gx = sW.mul(U.dir.x).sub(lW.mul(U.dir.y));
    const gy = sW.mul(U.dir.y).add(lW.mul(U.dir.x)).sub(vLZ.y.mul(U.pat.y));
    const ct = float(1).div(sqrt(float(1).add(U.pat.y.mul(U.pat.y))));
    const dist = vec2(gx, gy.mul(ct)).length();
    const ship = smoothstep(U.pat.w.mul(0.8), U.pat.w.mul(1.6), dist);
    const arcA = arc.mul(U.look.z).mul(above).mul(ship).mul(max(U.wall.y, 0.3));
    const lipA = U.look.w.mul(float(1).sub(above)).mul(U.wall.x);
    const veinTop = veins.mul(above).mul(0.12).mul(U.wall.y).mul(ship);
    const alpha = clamp(arcA.mul(0.35).add(lipA), 0.0, 1.0).mul(keep);
    const lipRgb = mix(U.cDark, U.cLight, w1).mul(lipA);
    const rgb = U.cVein.mul(arcA.add(veinTop)).add(lipRgb).add(U.cRim.mul(rim).mul(above).mul(0.4)).mul(keep);
    return vec4(rgb, alpha);
  })();
}

function makeWallMaterial(inner) {
  const tag = inner ? 'In' : 'Out';
  const vS = varyingProperty('float', `vTun${tag}S`);
  const vA = varyingProperty('float', `vTun${tag}A`);
  const vP = varyingProperty('vec2', `vTun${tag}P`);
  const vLZ = varyingProperty('vec2', `vTun${tag}LZ`);
  const m = new NodeMaterial();
  m.name = inner ? 'WarpTunnelWnetrze' : 'WarpTunnelZewnatrz';
  m.positionNode = tubeVertex(vS, vA, vP, vLZ);
  m.fragmentNode = wallFragment(inner, vS, vA, vP, vLZ);
  m.transparent = true;
  m.depthTest = true;
  m.depthWrite = inner;          // wnętrze pisze głębię (dalsza ściana zasłania tło), zewnątrz nie
  m.side = inner ? THREE.FrontSide : THREE.BackSide;
  m.fog = false;
  m.lights = false;
  // premultiplied: rgb już × krycie, czynniki (ONE, 1 − SRC_ALPHA)
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.premultipliedAlpha = false;
  return m;
}

/* tło pod rurą: prostokąt w płaszczyźnie z = back.z, ciemny marmur (okno — gaśnie) */
function makeBackMaterial() {
  const vQ = varyingProperty('vec2', 'vTunBackQ');
  const m = new NodeMaterial();
  m.name = 'WarpTunnelTlo';
  m.positionNode = Fn(() => {
    const q = positionGeometry.xy.mul(2.0);
    const u = q.x.mul(U.back.x);
    const v = q.y.mul(U.back.y);
    vQ.assign(vec2(u, v));
    const ux = U.dir.x, uy = U.dir.y;
    const gx = u.mul(ux).sub(v.mul(uy));
    const gy = u.mul(uy).add(v.mul(ux));
    return vec3(gx, gy.negate(), U.back.z);
  })();
  m.fragmentNode = Fn(() => {
    // głęboka warstwa: ten sam ciemny granat, wolniejsze (½ fazy) i rzadkie smugi wzdłuż kursu — za ścianą nie ma
    // „dziury”, tylko głębia tunelu. Cięcia jak ściana: wlot (prawdziwe s) i pęknięcie (s w kadrze)
    const sTrue = vQ.x.div(U.dir.z);
    const ew = U.cut.z;
    const keepS = smoothstep(U.cut.x, U.cut.x.add(ew.mul(3.0)), sTrue);
    const keepE = smoothstep(0.0, ew.mul(3.0), U.cut.y.sub(sTrue.add(U.back.z.mul(U.cut2.x))));
    const sp = vQ.x.div(U.unit).div(U.wall.w).add(U.pat.x.mul(0.5));
    const q = vQ.y.div(U.unit).mul(3.0);
    const n = fbm(vec2(sp.mul(0.5), q), vec2(PAT_WRAP * 0.5, 4096));
    const f = fract(q.add(n.mul(1.5))).sub(0.5);
    const streak = exp(f.mul(f).mul(-900.0)).mul(smoothstep(0.5, 0.85, vnoise(vec2(sp.mul(1.5), floor(q.add(n.mul(1.5)))), vec2(PAT_WRAP * 1.5, 4096))));
    const rgb = mix(U.cBack, U.cDark, smoothstep(0.3, 0.9, n)).add(U.cVein.mul(streak.mul(0.06)));
    const a = U.wall.x.mul(U.cut2.y).mul(keepS).mul(keepE);
    return vec4(rgb.mul(a), a);
  })();
  m.transparent = true;
  m.depthTest = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.fog = false;
  m.lights = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.premultipliedAlpha = false;
  return m;
}

/* błysk przylotu: płaski kwad nad statkiem, addytywny */
function makeFlashMaterial() {
  const vQ = varyingProperty('vec2', 'vTunFlashQ');
  const m = new NodeMaterial();
  m.name = 'WarpTunnelBlysk';
  m.positionNode = Fn(() => {
    const q = positionGeometry.xy.mul(2.0);
    vQ.assign(q);
    return vec3(q.x.mul(U.flash.y), q.y.mul(U.flash.y), 40.0);
  })();
  m.fragmentNode = Fn(() => {
    const r2 = dot(vQ, vQ);
    const k = exp(r2.mul(-7.0)).mul(0.35).add(exp(r2.mul(-55.0)).mul(1.1)).mul(U.flash.x);
    return vec4(U.cFlash.mul(k), 1.0);
  })();
  m.transparent = true;
  m.depthTest = false;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.fog = false;
  m.lights = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneFactor;
  m.premultipliedAlpha = false;
  return m;
}

function tubeGeometry() {
  const nA = SEG_ALONG + 1, nR = SEG_AROUND + 1;
  const pos = new Float32Array(nA * nR * 3);
  let o = 0;
  for (let i = 0; i < nA; i++) {
    const sh = -1 + 2 * i / SEG_ALONG;
    for (let k = 0; k < nR; k++) {
      pos[o++] = sh;
      pos[o++] = k / SEG_AROUND;
      pos[o++] = 0;
    }
  }
  const idx = new Uint32Array(SEG_ALONG * SEG_AROUND * 6);
  o = 0;
  for (let i = 0; i < SEG_ALONG; i++) {
    for (let k = 0; k < SEG_AROUND; k++) {
      const a = i * nR + k, b = a + 1, c = a + nR, d = c + 1;
      // nawinięcie: wnętrze rury = strona przednia patrząc od osi
      idx[o++] = a; idx[o++] = b; idx[o++] = c;
      idx[o++] = b; idx[o++] = d; idx[o++] = c;
    }
  }
  const prof = new Float32Array(nA * nR * 2);
  o = 0;
  for (let i = 0; i < nA; i++) for (let k = 0; k < nR; k++) { prof[o++] = PROFILE.x[k]; prof[o++] = PROFILE.z[k]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aProf', new THREE.BufferAttribute(prof, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

/* ============================================================================================================== */
/* moduł                                                                                                            */
const _size = {};
const _env = {};
const _wall = {};
const _img = { dl: 0, dz: 0, yaw: 0, bank: 0, pitch: 0 };
/** Kurs skoku z rekordu sceny (`course` — kierunek skoku; bez niego kąt statku). */
const courseOf = (fr) => (Number.isFinite(fr.course) && fr.jump && fr.jump.mode !== 'idle' ? fr.course : fr.angle);

export const TunnelFx = {
  tune: TUNNEL_TUNE,
  look: TUNNEL_LOOK,
  /** Przyciski dema: ściana ('okna' | 'pelna' | 'pol'), zakręty ('prosty' | 'przypiety' | 'plynie'). */
  opts: { wall: 'okna', wind: 'plynie' },
  layers: {},
  stats: { show: false, window: 0, wind: 0, ref: 0, W: 0, phase: 'idle', flash: 0, sStart: 0, sEnd: 0 },
  /** Obraz statku tej klatki (tryb „płynie zakrętami”): dl / dz [j.], yaw / bank / pitch [rad]; zera w pozostałych trybach. */
  shipImage: _img,
  _built: false,
  _frame: null,
  _ph: createTunnelPhases(0),
  _lastT: -1,
  _ref: 0,
  _wave: { on: false, x: 0, y: 0 },

  init() {
    if (this._built) return true;
    if (!Core3D.isInitialized || !Core3D.scene) return false;
    const geo = tubeGeometry();
    this.inner = new THREE.Mesh(geo, makeWallMaterial(true));
    this.inner.name = 'WarpTunnel wnętrze';
    this.inner.renderOrder = 2;          // pierwsze: pisze głębię — tło pod nim odpada testem głębi
    this.outer = new THREE.Mesh(geo, makeWallMaterial(false));
    this.outer.name = 'WarpTunnel zewnątrz';
    this.outer.renderOrder = 4;
    this.backMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), makeBackMaterial());
    this.backMesh.name = 'WarpTunnel tło';
    this.backMesh.renderOrder = 3;       // po wnętrzu: widać je tylko poza ścianami rury
    this.flashMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), makeFlashMaterial());
    this.flashMesh.name = 'WarpTunnel błysk';
    this.flashMesh.renderOrder = 60;
    this._meshes = [this.inner, this.backMesh, this.outer, this.flashMesh];
    for (const m of this._meshes) {
      m.frustumCulled = false;
      m.visible = false;
      m.layers.set(0);
      Core3D.scene.add(m);
    }
    Core3D.warmup?.add({ name: 'warp tunel: ściana, tło, błysk', objects: () => this._meshes, layer: 0, phase: 'loading' });
    this._step = Core3D.addFxStep({ name: 'warp: tunel', update: (ctx) => this._commit(ctx) });
    this._built = true;
    return true;
  },

  /**
   * Klatka (scena, przed Core3D.render). fr — rekord sceny (dema/warp-iso/scena.js `makeFrame`: x, y, angle — poza
   * renderu statku, course — kurs skoku, hullLen, jump, camX, camY, zoom [px CSS / j.], tilt, viewW, viewH [px CSS]) + pole
   * strony dema: window (0..1 — otwarcie okna z tunnelWindowOpen). null — nic.
   */
  setFrame(fr) {
    this._frame = fr;
    // obraz statku liczony od razu (scena rysuje model po setFrame, przed Core3D.render) — ten sam stan co krok
    this._prepare(fr);
  },

  /**
   * Obraz statku dla sceny (`opts.shipImage(fr, out)` — dema/warp-iso/scena.js): przesunięcie SAMEGO OBRAZU modelu
   * w osiach gry (out.dx, out.dy [j.]), odchylenie (out.yaw), przechył (out.bank — prawa burta w dół w zakręcie w prawo)
   * i pochylenie (out.pitch — dziób w dół) [rad]. Fizyka bez zmian. Tryby „prosty” i „statek prosto” — zera.
   */
  shipImageOut(fr, out) {
    const im = _img;
    const a = courseOf(fr);
    const ux = Math.cos(a), uy = Math.sin(a);
    out.dx = -uy * im.dl;
    out.dy = ux * im.dl;
    out.dz = im.dz;          // oś rury w pionie (scena: w górę [j.])
    out.yaw = im.yaw;
    out.bank = im.bank;
    out.pitch = im.pitch;
    return out;
  },

  _prepare(fr) {
    const T = this.tune;
    const st = this.stats;
    if (!fr || !fr.jump) { _img.dl = _img.dz = _img.yaw = _img.bank = _img.pitch = 0; st.show = false; this._envOk = false; return; }
    const nowS = Core3D.frameNowMs() * 0.001;
    const dt = this._lastT >= 0 ? Math.max(0, Math.min(0.1, nowS - this._lastT)) : 0;
    this._lastT = nowS;
    const zoom = Math.max(1e-9, Number(fr.zoom) || 1);
    const cosT = Math.cos(fr.tilt || 0);
    const hw = (fr.viewW || 1920) * 0.5 / zoom;
    const hh = (fr.viewH || 1080) * 0.5 / zoom / Math.max(0.2, cosT);
    const course = courseOf(fr);
    const ux = Math.cos(course), uy = Math.sin(course);
    tunnelSize(hw, hh, ux, uy, T, _size, (fr.camX - fr.x), (fr.camY - fr.y));
    // skala wygładzona (kop zmienia zoom — tunel rozciąga się wokół statku, nie skacze); cięcie kamery (zoom ×1,6 w
    // klatce: restart trasy, zmiana kierunku) — od razu
    const ratio = this._ref > 0 ? _size.ref / this._ref : 1;
    this._ref = ratio > 1.6 || ratio < 1 / 1.6 ? _size.ref : smoothScale(this._ref, _size.ref, dt, T.scaleTau);
    const s = this._ref / _size.ref;
    _size.ref *= s; _size.perp *= s; _size.u *= s; _size.W *= s; _size.H *= s; _size.span *= s;
    const spanRef = _size.span / _size.ref;
    const j = fr.jump;
    // pochylenie przesuwa w kadrze punkt na wysokości z o tg · z w pionie ekranu: pierścień przekroju (dno −H, strop +H)
    // rozciąga się wzdłuż kursu o tg · H · |uy| w każdą stronę — wlot stoi o tyle dalej przed dziobem
    const tanT = Math.tan(fr.tilt || 0);
    this._zShift = -tanT * uy / _size.ref;
    const mouthShift = tanT * _size.H * Math.abs(uy) / _size.ref;
    tunnelEnvelope(j, spanRef, T, _env, mouthShift, Math.max(0.02, fr.hullLen * 0.5 / _size.ref));
    const win = this.opts.wall === 'okna' ? Math.max(0, Math.min(1, Number(fr.window) || 0)) : 0;
    tunnelWallAlpha(this.opts.wall, win, T, _wall);
    // fazy: widoczna droga (prędkość obrazu ∝ prędkość skoku / przelotowa — w oknie zwalnia razem ze skokiem)
    const look = this.look;
    stepTunnelPhases(this._ph, dt, Number(j.speedFrac) || 0, look.patLen, T, PAT_WRAP);
    const windMode = this.opts.wind;
    const amp = windMode === 'prosty' ? 0 : _env.wind * (1 - win);
    this._amp = amp;
    this._pin = windMode === 'przypiety' ? 1 : 0;
    if (windMode === 'plynie' && _env.show) tunnelShipImage(this._ph, amp, _size, T, _img);
    else { _img.dl = _img.dz = _img.yaw = _img.bank = _img.pitch = 0; }
    this._envOk = true;
    this._win = win;
    st.show = !!_env.show; st.window = win; st.wind = amp; st.ref = _size.ref; st.W = _size.W; st.phase = j.mode;
    st.flash = _env.flash; st.sStart = _env.sStart; st.sEnd = _env.sEnd;
  },

  _hide() { for (const m of this._meshes) if (m.visible) m.visible = false; },

  _commit(ctx) {
    if (!this._built) return;
    const fr = this._frame;
    this._frame = null;
    if (!fr || !this._envOk) { this._hide(); return; }
    const T = this.tune;
    const L = this.look;
    const show = !!_env.show;
    const flashOn = _env.flash > 0.01;
    // fala przylotu: jedna, od statku, w chwili pęknięcia (ta sama co błysk)
    if (_env.wave01 >= 0 && _env.wave01 < 1) {
      const a = _env.wave01;
      const hl = Math.max(200, fr.hullLen * 0.5);
      Core3D.fxDistortion()?.shock(fr.x, fr.y, hl * (0.4 + 9 * (1 - (1 - a) * (1 - a))), hl * 1.2, 14 * (1 - a) * (1 - a), 0.3);
    }
    if (!show && !flashOn) { this._hide(); return; }
    const course = courseOf(fr);
    const ux = Math.cos(course), uy = Math.sin(course);
    const ref = _size.ref;
    U.dir.value.set(ux, uy, ref, _size.span / ref);
    U.unit.value = _size.u;
    U.size.value.set(_size.W, _size.H, Math.max(0.03, _env.open), T.profileP);
    U.axK.value.set(TAU / T.windLam, TAU / T.windLam2, TAU / T.windLamZ, T.pinLen);
    U.axP.value.set(TAU * this._ph.ph1, TAU * this._ph.ph2, TAU * this._ph.phZ, this._pin);
    const amp = this._amp * tunnelWindScale(_size, T);
    U.axA.value.set(T.windAmp * amp, T.windAmp2 * amp, T.windAmpZ * amp, 0);
    // miękkość krawędzi cięć: 0,06 u (w jednostkach ref — ten sam front w kadrze przy każdym kierunku i proporcji)
    U.cut.value.set(_env.sStart, _env.sEnd, 0.06 * _size.u / ref, _env.rim);
    U.cut2.value.set(this._zShift || 0, _env.back, 0, 0);
    U.wall.value.set(_wall.base, _wall.veins, _env.flash, L.patLen);
    U.pat.value.set(this._ph.phPat, Math.tan(fr.tilt || 0), _img.dl, Math.max(200, fr.hullLen * 0.62));
    U.cDark.value.fromArray(L.baseDark); U.cLight.value.fromArray(L.baseLight); U.cGlow.value.fromArray(L.baseGlow);
    U.cVein.value.fromArray(L.vein); U.cRim.value.fromArray(L.rim); U.cBack.value.fromArray(L.backDark);
    U.look.value.set(L.veinWidth, L.arcEvery, L.arcAlpha, L.lipAlpha);
    U.cells.value = tunnelAroundCells(_size, PROFILE.perim, T);
    // tło: pod dnem rury, pokrywa kadr z zapasem na ścięcie pochylenia
    const backZ = -_size.H * 1.08;
    const tilt = fr.tilt || 0;
    const shear = Math.abs(backZ) * Math.tan(tilt);
    U.back.value.set(_size.span, _size.W * 1.6 + shear, backZ, 0);
    U.flash.value.set(_env.flash, Math.max(300, fr.hullLen * L.flashR), 0, 0);
    U.cFlash.value.fromArray(L.flash);
    const px = fr.x, py = -fr.y;
    for (const m of this._meshes) m.position.set(px, py, 0);
    // tło: narasta w kopie (w ładowaniu świat wokół wlotu widać), cięte jak ściana (wlot, pęknięcie)
    this.backMesh.visible = show && _env.back > 0.002 && _wall.base > 0.002;
    this.inner.visible = show;
    this.outer.visible = show;
    this.flashMesh.visible = flashOn;
    // Core3D liczy macierze sceny PRZED krokami efektów — siatki przestawione w kroku odświeżają je same
    for (const m of this._meshes) m.updateMatrixWorld();
  }
};

// Dla testów: graf materiałów (WGSL w Node).
export const TunnelFxInternals = Object.freeze({ makeWallMaterial, makeBackMaterial, makeFlashMaterial, tubeGeometry });
