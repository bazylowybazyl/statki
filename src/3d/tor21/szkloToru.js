// TOR SZYBKIEGO RUCHU: przezroczyste szyby (dachy ogrodów Grzbietu, pasaż Akweduktu, okna studni i pas ekranów w tunelu). Ten sam
// przepis co reszta szkła gry (`src/3d/szklo/`); rodzaj szyby siedzi w kodzie barwy: 0,471 szyba, 0,472 b, 0,473 c, 0,474 galeria.
import { Fn, attribute, cos, dot, exp, float, floor, int, length, log, mix, normalize, positionGeometry, sin, smoothstep, sqrt, varyingProperty, vec3, vec4 } from 'three/tsl';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { RODZAJE_SZKLA } from '../szklo/rodzaje.js';
import { szkloTSL, ustawMieszanieSzkla } from '../szklo/szkloTSL.js';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { ustawienie } from './materialToru.js';

const RODZAJE = [RODZAJE_SZKLA.szyba, RODZAJE_SZKLA.szyba_b, RODZAJE_SZKLA.szyba_c, RODZAJE_SZKLA.galeria];
export function materialSzybToru({ U, slonce }) {
  const mat = ustawMieszanieSzkla(new MeshBasicNodeMaterial()); mat.name = 'Tor TN / szyby';
  const vN = varyingProperty('vec3', 'vSzybaN'), vI = varyingProperty('vec4', 'vSzybaI'), vM = varyingProperty('vec3', 'vSzybaM');
  mat.positionNode = Fn(() => {
    const t0 = attribute('tor0', 'vec4'), t1 = attribute('tor1', 'vec4'), t3 = attribute('tor3', 'vec4'), W = ustawienie(U, positionGeometry, attribute('norm4', 'vec4').xyz, { t0, t1, t3 });
    // sąsiednie tafle pochylone o ułamek stopnia: każda odbija inny skrawek nieba, po tym oko poznaje szkło
    const nr = floor(positionGeometry.x.div(59)).add(floor(positionGeometry.y.div(47)).mul(7)), kat = sin(nr.mul(12.99)).mul(.010);
    vN.assign(W.N.add(vec3(kat, kat.negate(), cos(nr.mul(7.7)).mul(.010)))); vM.assign(positionGeometry);
    vI.assign(vec4(attribute('kolor', 'vec4').w.sub(.471).mul(1000), floor(t3.w.add(.5).div(8)).mod(16), t1.w, 0));
    return W.poz;
  })();
  mat.fragmentNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(), N = normalize(vN).toVar(), nr = floor(vI.x.add(.5)).toVar(), tunel = smoothstep(.4, .6, vI.y).toVar();
    const z = (pole) => { const v = RODZAJE.map((r) => Array.isArray(r[pole]) ? vec3(...r[pole]) : float(r[pole])); return nr.lessThan(.5).select(v[0], nr.lessThan(1.5).select(v[1], nr.lessThan(2.5).select(v[2], v[3]))); };
    const odcien = z('odcien').toVar(), przyd = z('przydymienie').toVar(), sila = z('sila').toVar(), sufit = z('sufit').toVar();
    const na = szkloTSL({ N, P, L: vec3(slonce), odcien, przydymienie: przyd, sila, sufit, chropowatosc: z('chropowatosc') }).toVar();
    // w tunelu nie ma nieba, planety ani Słońca: szyba odbija ściany i wstęgi
    const nv = dot(N, P.div(odl)).abs().toVar(), m = nv.oneMinus(), f1 = m.mul(m).mul(m).mul(m).mul(m).mul(.977).add(.023), F = f1.mul(2).div(f1.add(1)).mul(sila).min(sufit).toVar();
    const T = odcien.mul(przyd.oneMinus()), jasno = dot(exp(log(T.max(.02)).div(sqrt(float(1).sub(nv.mul(nv).oneMinus().div(1.85))))), vec3(.2126, .7152, .0722)), tlo = U.linie.tlo.element(int(vI.y.sub(.5).max(0))).rgb;
    const wTunelu = vec4(tlo.mul(2.2).add(vec3(.05, .055, .06)).mul(F), float(1).sub(jasno.mul(F.oneMinus())));
    return mix(na, wTunelu, tunel).mul(smoothstep(vI.z, vI.z.mul(.75), odl));       // na końcu zasięgu szyba rozpływa się, zamiast zniknąć
  })();
  return mat;
}
