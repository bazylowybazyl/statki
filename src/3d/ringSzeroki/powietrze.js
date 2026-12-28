// CIENKIE POWIETRZE NAD LĄDEM (próba, wyłączone, dopóki użytkownik nie wybierze). Rozprasza tylko to światło, które naprawdę dochodzi: Słońce, gdy stoi
// nad lądem i nie zasłania go Ziemia, oraz blask Ziemi. Dal błękitnieje, horyzont od strony Słońca jaśnieje i złoci się, a w nocy zostaje czerń.
import { BoxGeometry, CustomBlending, Mesh, MeshBasicNodeMaterial, OneFactor, Sphere, Vector3, ZeroFactor } from 'three/webgpu';
import { Fn, attribute, cameraFar, clamp, dot, exp, float, max, min, normalize, smoothstep, varyingProperty, vec3, vec4 } from 'three/tsl';
import { cienCialUniforms } from '../slonce/cienCial.js';
import { swiatloPlanety } from '../slonce/swiatloPlanety.js';
import { GORA, DOL } from '../../game/ringSzeroki/wymiary.js';
import { lf } from './terenTSL.js';

/** Wysokość jednorodna [m] i rozpraszanie na metr przy gruncie: niecała połowa ziemskiego. */
export const H_POWIETRZA = 7000;
const GESTOSC = .42, RAYLEIGH = vec3(5.8e-6, 13.5e-6, 33.1e-6).mul(GESTOSC), PYL = 4e-6 * GESTOSC;

/** Ile światła Słońca zostaje po drodze przez powietrze; `sp` — sinus wysokości Słońca. Nisko nad ziemią złoci się i słabnie. */
export const przezPowietrze = (sp) => exp(RAYLEIGH.add(PYL).mul(-H_POWIETRZA).div(max(sp, 0).add(.035)));

/**
 * Rozproszenie na odcinku o masie `slup` [m powietrza przy gruncie]. R — kierunek patrzenia, `dzien` — widoczność Słońca, `sp` — sinus jego wysokości,
 * `ziemia` — światło Ziemi na poziomym gruncie. Zwraca { swiatlo, zostaje }: co dochodzi z powietrza i ile zostaje z obrazu za nim.
 */
export function rozproszenie({ slup, R, slonce, dzien, sp, ziemia }) {
  const ext = RAYLEIGH.add(PYL * 1.1), zostaje = exp(ext.mul(slup.negate())).toVar(), c = lf(dot(R, slonce)), g = .76;
  // Miara jak na gruncie: jasność to światło razy udział, bez dzielenia przez π.
  const czyste = lf(c.mul(c).add(1).mul(3 / 16)), smuga = lf(float((1 - g * g) / 4).div(max(float(1 + g * g).sub(c.mul(2 * g)), .01).pow(1.5)));
  const zeSlonca = RAYLEIGH.mul(czyste).add(smuga.mul(PYL)).mul(przezPowietrze(sp)).mul(vec3(1, .96, .88)).mul(dzien.mul(1.48));
  return { swiatlo: zeSlonca.add(RAYLEIGH.add(PYL).mul(ziemia).mul(.25)).div(ext).mul(zostaje.oneMinus()), zostaje };
}

/** Powietrze przy samym oku, na promieniu R aż do wyjścia nad warstwę albo za krawędź obręczy: to, co widać jako niebo. */
export function powietrzeOka(U, R, jednostka) {
  const K = cienCialUniforms, pion = vec3(U.baza.x.negate(), U.baza.y.negate(), 0).toVar(), W = GORA - DOL, d = lf(float(U.oko.y).add(U.reszta.y).mul(jednostka));
  const e = lf(dot(R, pion)), bok = lf(R.z), L = lf(clamp(bok.greaterThan(0).select(float(W).sub(d), d).max(0).div(max(bok.abs(), 1e-3)), 0, 900000)), x = lf(e.mul(L).div(H_POWIETRZA));
  const slup = lf(exp(U.wys.max(0).div(-H_POWIETRZA)).mul(min(L, x.abs().lessThan(.01).select(L, float(1).sub(exp(clamp(x.negate(), -40, 3))).mul(H_POWIETRZA).div(e.abs().lessThan(1e-5).select(float(1e-5), e))))));
  const slonce = normalize(K.slonce.xyz).toVar(), sp = lf(dot(slonce, pion)), c = K.poswiata.xyz.div(K.poswiata.w.max(1)), b = lf(dot(slonce, c)), h = lf(max(dot(c, c).sub(b.mul(b)), 0).sqrt());
  const dzien = lf(smoothstep(-.012, .012, sp).mul(max(smoothstep(.994, 1.004, h), smoothstep(.02, 0, b))));
  // Szczyt drogi promienia nad lądem: nad warstwą dalszy łuk obręczy stoi już za próżnią i liczy się osobno.
  const szczyt = lf(U.wys.add(e.max(0).mul(e.max(0)).mul(3.36e6)));
  return { ...rozproszenie({ slup, R, slonce, dzien, sp, ziemia: swiatloPlanety(vec3(0), pion) }), ponad: lf(smoothstep(1.4 * H_POWIETRZA, 4 * H_POWIETRZA, szczyt)), wSrodku: lf(smoothstep(-2000, 500, d).mul(smoothstep(W + 2000, W - 500, d)).mul(U.wys.lessThan(60000).select(float(1), float(0)))) };
}

/** Niebo: ta sama masa powietrza na promieniach, które nie trafiają w ląd. Pudełko dookoła oka, dokłada światło do czerni i do tarczy Ziemi. */
export function nieboLadu(C, U, jednostka) {
  const m = new MeshBasicNodeMaterial({ fog: false, toneMapped: false, transparent: true, depthWrite: false, forceSinglePass: true,
    // Czyste dodawanie barwy, alfa zostaje: niesie znacznik pustego nieba dla blasku Słońca (reguła `slonce-gry`).
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }), v = varyingProperty('vec3', 'vNiebo');
  m.name = 'Terra Nova: powietrze';
  m.positionNode = Fn(() => { const p = attribute('position', 'vec3').mul(vec3(-1, 1, 1)).toVar(); v.assign(p);      // odbicie odwraca ściany do środka
     return p.mul(cameraFar.mul(.55)); })();
  m.fragmentNode = Fn(() => { const p = powietrzeOka(U, normalize(v).toVar(), jednostka); return vec4(p.swiatlo.mul(p.wSrodku).mul(U.powietrze), 0); })();
  const g = new BoxGeometry(2, 2, 2, 8, 8, 8); g.boundingSphere = new Sphere(new Vector3(), 1e9);
  const mesh = new Mesh(g, m); mesh.name = m.name; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = 40;
  C.scene.add(mesh); C.warmup.add({ name: 'Powietrze nad lądem ringu', objects: () => [mesh], phase: 'loading', ortho: false });      // włączona w grze nie może kompilować się w klatce
  return mesh;
}
