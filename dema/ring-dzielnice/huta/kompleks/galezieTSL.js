// HUTA — BATERIA TRZECH PIECÓW: GAŁĘZIE RUR JAKO PRZEWODY POLA — MATERIAŁ RUCHOMY (TSL; jeden graf, jeden rysunek).
//
// Jedna siatka w RAMCE LINII (układ komory linii: x, y komory, z) niesie wszystko, co w gałęziach zmienia się ze stanu modelu:
//   METAL    kolumna metalu prowadzona polem w każdej gałęzi: wierzchołek leży na osi drogi (`position`), kierunek promienia
//            w `aN`; promień = r_rury · √(wypełnienie przekroju w tym miejscu drogi) — wypełnienie z PROFILU gałęzi (`prof`:
//            `GAL_NBIN` przedziałów na gałąź od wargi dyszy kotła do wargi wylewki; CPU składa go ze stanu linii modelu
//            `line.branchFill` z ułamkiem kroku i kształtem ogona — `galezieObraz.js`). Żar: paleta metalu tej gałęzi
//            (`heatColorMix` — te same palety co struga i rękaw), temperatura i skład z modelu (uniformy gałęzi), nić cieńsza
//            chłodniejsza; wzór żaru płynie z prędkością metalu (faza z CPU) — z kamery widać, dokąd płynie metal;
//   EMITER   lico pierścienia pola (pierścień-rurka na czole obręczy od strony biegu metalu — z góry kreska w poprzek
//            przewodu, jak pierścienie pola przy wylewce): pracuje tylko tam, gdzie jest metal (wypełnienie w miejscu
//            pierścienia), poza tym czuwanie przygaszone;
//   KLAPA    klapy zaworu gałęzi (sześć, jak zawór wylewki): obrót wokół zawiasu (`aH`, oś `aT`) o kąt otwarcia zaworu gałęzi
//            (wzór Rodriguesa jak `otoczenieTSL.js`);
//   LAMPA    lampka stanu zaworu: czerwień — zamknięty, zieleń — otwarty;
//   KOLEKTOR żar metalu w kolektorze widziany przez okno pola (masa, temperatura, skład z `bat.kolektor`) i lica okna;
//   LISTWA   napełnienie zbiorników oparu separatora (konta separatora modelu).
// Graf raz na stronę (`createBranchMaterial` buforuje), metal i stan w uniformach (`createBranchUniforms`) — kod WGSL nie
// zależy od metalu ani od egzemplarza (test). HDR pod kontrolą: żar gałęzi `GALEZIE_GAIN` poniżej strugi i rękawa,
// obręcze przerywają kolumnę co krok pierścieni (kolejność jasności: kula → gałąź → struga → rękaw).
import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, If, abs, attribute, cameraProjectionMatrix, clamp, cos, cross, dot, float, floor, int, max, min, mix, modelViewMatrix,
  normalize, sign, sin, smoothstep, sqrt, uniform, uniformArray, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { cells3, heatPower, hash21, noise3, wytopNodes } from '../wytop/wspolneTSL.js';
import { heatColorMix } from '../formowanie/pasmoTSL.js';

/** Przedziały profilu wypełnienia na gałąź (od wargi dyszy do wargi wylewki). */
export const GAL_NBIN = 256;
/** Liczba gałęzi (kotłów). */
export const GAL_NB = 3;
/** Rodzaje wierzchołków (`aG.x`). */
export const GAL_KIND = Object.freeze({ metal: 0, emiter: 1, klapa: 2, lampa: 3, kolektor: 4, okno: 5, listwa: 6 });
/**
 * WYGLĄD: `gain` — moc żaru metalu w gałęzi (× heatPower; struga ok. 0,5–0,8 — gałąź niżej, żeby kolejność jasności
 * czytała się jak droga metalu), `kolGain` — żar kolektora przez okno, `rm` — promień pełnej kolumny (przekrój rury),
 * `cool` — o ile T̃ nici jest niższe od kolumny (cienka nić stygnie), `emit` — jasność lica pierścienia przy pracy,
 * `idle` — czuwanie, `open` — kąt pełnego otwarcia klap [rad] (jak zawór wylewki), `pat` — kontrast wzoru płynącego żaru.
 */
export const GALEZIE_LOOK = Object.freeze({ gain: 0.34, kolGain: 0.5, rm: 66, cool: 0.28, emit: 0.95, idle: 0.07, open: 1.62, pat: 0.06, patLen: 90, cellLen: 24, vein: 0.1 });
const CYAN = [0.2, 0.9, 1.0];
const LAMP_RED = [1.0, 0.1, 0.04];
const LAMP_GREEN = [0.2, 1.0, 0.35];
const FLAP_ALB = [0.07, 0.072, 0.08];

const F1 = (e) => { const v = float(0.0).toVar(); v.assign(e); return v; };
const V3 = (e) => { const v = vec3(0.0).toVar(); v.assign(e); return v; };
const V4 = (e) => { const v = vec4(0.0).toVar(); v.assign(e); return v; };
const step01 = (x) => clamp(x.mul(1e6), 0.0, 1.0);
const isK = (kind, k) => float(1.0).sub(min(abs(kind.sub(k)), 1.0));
/** Składowa `c` (0…3) wektora `v` (wybór mnożeniem przez maski — bez gałęzi). */
const comp = (v, c) => mix(mix(v.x, v.y, step01(c.sub(0.5))), mix(v.z, v.w, step01(c.sub(2.5))), step01(c.sub(1.5)));

/**
 * Uniformy obrazu gałęzi (wartości — `{ value }` / `array`; węzły z nich budowane raz w materiale):
 *   prof   GAL_NB · GAL_NBIN / 4 × vec4 — wypełnienie przekroju (0…1) w przedziałach drogi każdej gałęzi
 *   gal    GAL_NB × 2 vec4 — gałąź b: [2b] T̃, udział miedzi, udział glinu, faza wzoru [j.]; [2b + 1] długość drogi L [j.],
 *          otwarcie zaworu 0…1, metal w gałęzi 0…1, 0
 *   kol    kolektor: T̃, miedź, glin, jasność 0…1
 *   tank   napełnienie zbiorników oparu 0…1 (trzy), napełniany; tank2 — opróżniany (−1 — żaden), dopływ 0…1, 0, 0
 */
export function createBranchUniforms() {
  return {
    prof: uniformArray(Array.from({ length: (GAL_NB * GAL_NBIN) / 4 }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4').setName('HutaGalezieProfil'),
    gal: uniformArray(Array.from({ length: GAL_NB * 2 }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4').setName('HutaGalezieStan'),
    kol: uniform(new THREE.Vector4(0, 0, 0, 0)),
    tank: uniform(new THREE.Vector4(0, 0, 0, 0)),
    tank2: uniform(new THREE.Vector4(0, 0, 0, 0))
  };
}

/** Wypełnienie gałęzi `b` (float) w drodze `s` [j.]: liniowo między środkami przedziałów profilu. */
function fillAt(GU, b, s) {
  const bi = int(b).toVar();
  const Lb = F1(GU.gal.element(bi.mul(2).add(1)).x);
  const x = F1(clamp(s.div(max(Lb, 1.0)).mul(GAL_NBIN).sub(0.5), 0.0, GAL_NBIN - 1.001));
  const i0 = F1(floor(x));
  const fr = F1(x.sub(i0));
  const idx0 = int(bi.mul(GAL_NBIN).add(int(i0))).toVar();
  const idx1 = int(idx0.add(1)).toVar();
  const v0 = V4(GU.prof.element(idx0.div(4)));
  const v1 = V4(GU.prof.element(idx1.div(4)));
  const c0 = F1(float(idx0.sub(idx0.div(4).mul(4))));
  const c1 = F1(float(idx1.sub(idx1.div(4).mul(4))));
  return F1(mix(comp(v0, c0), comp(v1, c1), fr));
}

/**
 * Materiał gałęzi (graf raz na `GU`). `U` — węzły wytopu (kamera, słońce i niebo z zestawu LINII siatki — `userData.wytop`).
 */
export function createBranchMaterial(GU, U = wytopNodes()) {
  const L = GALEZIE_LOOK;
  const vP = varyingProperty('vec3', 'vGaP');
  const vN = varyingProperty('vec3', 'vGaN');
  const vG = varyingProperty('vec4', 'vGaG');
  const vF = varyingProperty('float', 'vGaF');
  const vertex = Fn(() => {
    const p0 = attribute('position', 'vec3');
    const n0 = attribute('aN', 'vec3');
    const g = attribute('aG', 'vec4');
    const hP = attribute('aH', 'vec3');
    const hT = attribute('aT', 'vec3');
    const kind = F1(floor(g.x.add(0.5)));
    const b = F1(clamp(floor(g.y.add(0.5)), 0.0, GAL_NB - 1));
    const isMetal = F1(isK(kind, GAL_KIND.metal));
    const isFlap = F1(isK(kind, GAL_KIND.klapa));
    const usesFill = F1(max(isMetal, isK(kind, GAL_KIND.emiter)));
    // wypełnienie w miejscu wierzchołka (metal: przekrój kolumny; lico pierścienia: praca pola)
    const f = F1(0.0);
    f.assign(fillAt(GU, b, g.z).mul(usesFill));
    const r = F1(sqrt(clamp(f, 0.0, 1.0)).mul(L.rm).mul(step01(f.sub(0.002))).mul(isMetal));
    // klapa: obrót wokół zawiasu o kąt otwarcia zaworu gałęzi (Rodrigues jak `flapRotate`)
    const valve = F1(GU.gal.element(int(b).mul(2).add(1)).y);
    const th = F1(valve.mul(L.open).mul(isFlap));
    const c = F1(cos(th));
    const sn = F1(sin(th));
    const d = V3(p0.sub(hP));
    const pf = V3(hP.add(d.mul(c)).add(cross(hT, d).mul(sn)).add(hT.mul(dot(hT, d)).mul(float(1.0).sub(c))));
    const nf = V3(n0.mul(c).add(cross(hT, n0).mul(sn)).add(hT.mul(dot(hT, n0)).mul(float(1.0).sub(c))));
    const p = V3(mix(p0.add(n0.mul(r)), pf, isFlap));
    vP.assign(p);
    vN.assign(mix(n0, nf, isFlap));
    vG.assign(vec4(kind, b, g.z, g.w));
    vF.assign(f);
    return cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(p, 1.0)));
  })();

  const fragment = Fn(() => {
    const P = V3(vP);
    const V = V3(normalize(U.cam.sub(P)));
    const N0 = V3(normalize(vN));
    const N = V3(N0.mul(sign(dot(N0, V).add(1e-5))));
    const kind = F1(floor(vG.x.add(0.5)));
    const bi = int(vG.y.add(0.5)).toVar();
    const isMetal = F1(isK(kind, GAL_KIND.metal));
    const isEmit = F1(isK(kind, GAL_KIND.emiter));
    const isFlap = F1(isK(kind, GAL_KIND.klapa));
    const isLamp = F1(isK(kind, GAL_KIND.lampa));
    const isKol = F1(isK(kind, GAL_KIND.kolektor));
    const isWin = F1(isK(kind, GAL_KIND.okno));
    const isBar = F1(isK(kind, GAL_KIND.listwa));
    const A = V4(GU.gal.element(bi.mul(2)));
    const Bv = V4(GU.gal.element(bi.mul(2).add(1)));
    const f = F1(clamp(vF, 0.0, 1.0));
    const thin = F1(sqrt(f));
    // --- METAL: żar z palety metalu gałęzi, nić cieńsza i chłodniejsza; KOMÓRKI KONWEKCJI z ciemniejszymi rynnami (jak
    // kula w kotle) w układzie MASY — płyną z prędkością metalu (faza [j.] z CPU), więc z kamery widać, dokąd płynie metal
    const cellT = F1(0.0);
    const vein = F1(0.0);
    If(isMetal.greaterThan(0.5), () => {
      const arc = F1(vG.w.mul(L.rm));
      const qc = V3(vec3(vG.z.sub(A.w).div(L.cellLen), arc.div(L.cellLen), vG.y.mul(7.31)));
      const c = V4(cells3(qc, U.ball.w.mul(0.35)));
      vein.assign(float(1.0).sub(smoothstep(0.02, 0.16, c.y.sub(c.x))));
      const q = V3(vec3(vG.z.sub(A.w).div(L.patLen), arc.div(L.patLen), vG.y.mul(7.0)));
      cellT.assign(c.z.sub(0.5).mul(0.05).add(float(0.45).sub(c.x).mul(0.08)).add(noise3(q).sub(0.5).mul(L.pat)));
    });
    const Tm = F1(A.x.sub(float(1.0).sub(thin).mul(L.cool)).add(cellT).sub(vein.mul(L.vein).mul(thin)));
    const mu = F1(clamp(dot(N, V), 0.0, 1.0));
    const limb = F1(mu.mul(0.45).add(0.55));
    const metalE = V3(heatColorMix(Tm, A.y, A.z).mul(heatPower(Tm).mul(L.gain).mul(limb)));
    // --- LICO PIERŚCIENIA POLA: praca tam, gdzie jest metal (wypełnienie w miejscu pierścienia), czuwanie przygaszone
    const work = F1(smoothstep(0.01, 0.12, f));
    const hum = F1(hash21(vec2(floor(vG.z.div(64.0)).add(floor(vG.y.add(0.5)).mul(31.0)), floor(U.ball.w.mul(20.0)))).mul(0.1).add(0.95));
    const emitE = V3(vec3(...CYAN).mul(float(L.idle).add(work.mul(L.emit)).mul(hum)));
    // --- KLAPA: stal w słońcu i niebie
    const ndl = F1(max(dot(N, U.sunDir), 0.0));
    const flapC = V3(vec3(...FLAP_ALB).mul(U.sunColor.mul(ndl).add(U.ambient.mul(N.y.mul(0.3).add(0.7)))));
    // --- LAMPA zaworu: zamknięty — czerwień, otwarty — zieleń
    const lampE = V3(mix(vec3(...LAMP_RED), vec3(...LAMP_GREEN), smoothstep(0.2, 0.9, Bv.y)).mul(1.5));
    // --- KOLEKTOR (żar przez okno pola) i lica okna
    const qk = V3(vec3(P.x.div(30.0), P.z.div(30.0), U.ball.w.mul(0.7)));
    const kolPat = F1(noise3(qk).mul(0.4).add(0.8));
    const kolE = V3(heatColorMix(GU.kol.x, GU.kol.y, GU.kol.z).mul(heatPower(GU.kol.x).mul(L.kolGain).mul(GU.kol.w).mul(kolPat)));
    const winE = V3(vec3(...CYAN).mul(float(L.idle).add(GU.kol.w.mul(L.emit))));
    // --- LISTWA ZBIORNIKA OPARU: zapełniona część świeci, napełniany jaśniej, opróżniany — pulsuje
    const tk = F1(vG.y);
    const fillK = F1(comp(GU.tank, tk));
    const on = F1(step01(fillK.sub(vG.w)));
    const filling = F1(float(1.0).sub(min(abs(tk.sub(GU.tank.w)), 1.0)).mul(GU.tank2.y));
    const draining = F1(float(1.0).sub(min(abs(tk.sub(GU.tank2.x)), 1.0)));
    const pulse = F1(sin(U.ball.w.mul(6.0)).mul(0.25).add(0.75));
    const barE = V3(vec3(...CYAN).mul(on.mul(float(0.5).add(filling.mul(0.35))).mul(mix(float(1.0), pulse, draining)).add(0.03)));
    const out = V3(metalE.mul(isMetal).add(emitE.mul(isEmit)).add(flapC.mul(isFlap)).add(lampE.mul(isLamp)).add(kolE.mul(isKol))
      .add(winE.mul(isWin)).add(barE.mul(isBar)));
    return vec4(max(out, vec3(0.0)), 1.0);
  })();

  const mat = new NodeMaterial();
  mat.name = 'HutaGalezie';
  mat.vertexNode = vertex;
  mat.fragmentNode = fragment;
  mat.side = THREE.DoubleSide;
  mat.fog = false;
  mat.lights = false;
  mat.toneMapped = false;
  return mat;
}
