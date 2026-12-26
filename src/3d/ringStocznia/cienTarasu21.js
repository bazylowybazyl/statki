// CIEŃ DACHU TARASU NA MIEŚCIE: w zamkniętych dzielnicach ringu dach wisi 3 km nad ulicami i Słońce tam nie dochodzi, a wysoka ściana
// zasłania je także od strony planety. Dach ma jeden przekrój na całym obwodzie (`krawedzTarasu21`), więc zamiast mapy wystarcza wzór:
// promień ku Słońcu na wysokości dachu wychodzi przed jego krawędź albo nie. Ten sam wynik przy oku i na drugim końcu ringu.
//
// Materiały miasta wołają `widocznoscMiasta(rel)` tam, gdzie wołałyby `widocznoscSlonca3D(rel)`: dach działa jak planeta, więc pod nim gasną Słońce
// i jego odbicia, a zapalają się latarnie i okna. Przy F2 „Światło tylko ze źródeł: dawne” zostaje sama planeta.
// Port, bramy i przęsła biorą ten cień z kaskad (`cienPortu21.js`), bo skorupa miasta rzuca go w nich trójkątami.
import { Vector3 } from 'three/webgpu';
import { If, float, max, normalize, renderGroup, smoothstep, step, uniform, vec2, vec3 } from 'three/tsl';
import { PLAN_TN as P } from '../../game/ringStocznia/dzielnice21.js';
import { widocznoscSlonca3D } from '../slonce/cienCial.js';
import { ZRODLA } from '../swiatloZrodel.js';
import { PLAN_OKA, koniecSciany, wPrzekroju, zgiecie } from './miejscePlanu.js';

const zm = (w, v = float(0).toVar()) => { v.assign(w); return v; };
/** Kierunek ku Słońcu w scenie; x = y = z = 0 — jeszcze nieznany, dach nie rzuca cienia. */
export const SLONCE_TARASU = uniform(new Vector3(0, 0, 0)).setName('ring21SlonceTarasu').setGroup(renderGroup);
const POLCIEN = Math.tan(1.2 * Math.PI / 180);      // promień tarczy Słońca w półcieniu, jak w kaskadach portu
const SPOD = 440;                                    // [m] spód dachu nad końcem ściany, przy pełnym zgięciu (dach stoi 844 m nad nim)

/** Krawędź dachu w miejscu `ds` od oka: y od osi kanału i wysokość spodu nad ulicą. */
function krawedz(ds) {
  const f = zm(zgiecie(ds).f), E = koniecSciany(f), okap = zm(max(0, f.sub(.43).div(.57)));
  return { sciana: E.y, y: zm(E.y.sub(190).add(okap.mul(okap).mul(3030 * .95))), w: zm(E.z.add(E.wys.mul(SPOD))) };
}
/** 1 — z punktu `rel` (względem oka, osie sceny) widać Słońce zza dachu i ściany tarasu, 0 — zasłaniają je. Bez tekstur i pochodnych. */
export function slonceTarasu(rel) {
  const s = zm(float(1)), L = SLONCE_TARASU;
  If(ZRODLA.nowe.greaterThan(.5).and(L.z.greaterThan(.03)).and(PLAN_OKA.zespol.w.greaterThan(0)), () => {
    const q = wPrzekroju(rel), O = PLAN_OKA.oko, os = zm(normalize(O.xy.mul(O.z).add(rel.xy)), vec2(0).toVar());
    const naZewnatrz = zm(L.x.mul(os.x).add(L.y.mul(os.y)).div(L.z)), wzdluz = zm(L.x.mul(os.y).sub(L.y.mul(os.x)).div(L.z));
    // Dach nad innym miejscem ringu niż punkt: krawędź czyta się tam, gdzie promień dochodzi do jej wysokości (drugi krok wystarcza).
    const A = krawedz(q.ds), t0 = zm(max(0, A.w.sub(q.w))), B = krawedz(q.ds.add(t0.mul(wzdluz)));
    const t = zm(B.w.sub(q.w));
    If(t.greaterThan(0), () => {
      const przed = q.y.add(t.mul(naZewnatrz)).sub(B.y), pol = zm(t.mul(POLCIEN).add(10));
      s.assign(smoothstep(pol.negate(), pol, przed));
      // Zewnętrzna strona ściany, od planety: Słońce stojące po tej stronie świeci na nią wprost.
      s.assign(max(s, step(q.y, A.sciana.sub(200)).mul(step(naZewnatrz, 0))));
    });
  });
  return s;
}
/** Widoczność Słońca (vec3) dla materiałów miasta: zza planet i zza dachu tarasu. */
export function widocznoscMiasta(rel) {
  const r = zm(rel, vec3(0).toVar());
  return vec3(widocznoscSlonca3D(r)).mul(slonceTarasu(r));
}

/** Ten sam wzór na procesorze (test, narzędzia): `y` od osi kanału, `w` nad ulicą [m], `f` — zgięcie, L w osiach { r: na zewnątrz, z }. */
export function slonceTarasuCpu(y, w, f, L) {
  const k = Math.max(1e-9, f * Math.PI / 2 / P.dlugoscLuku), fi = k * P.dlugoscLuku, c = Math.cos(fi), d = Math.sin(fi), prosta = P.W - P.zalom - P.dlugoscLuku;
  const ye = P.brzeg - P.zalom - d / k - c * prosta, ze = (1 - c) / k + d * prosta, wys = f * .86 + .14, okap = Math.max(0, (f - .43) / .57), krawedzY = ye - 190 + okap * okap * 3030 * .95;
  const t = ze + wys * SPOD - w; if (!(t > 0) || !(L.z > .03)) return 1;
  const pol = t * POLCIEN + 10, x = Math.max(0, Math.min(1, (y + t * L.r / L.z - krawedzY + pol) / (2 * pol))), s = x * x * (3 - 2 * x);
  return y <= ye - 200 && L.r <= 0 ? 1 : s;
}
