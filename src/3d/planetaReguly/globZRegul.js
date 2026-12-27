// Kula planety bez map: materiał globu gry (światło, mgiełka, zachód, połysk — `buildSurfaceGraph`) z hakiem powierzchni, który barwę, wodę,
// pochylenie i światła nocy liczy z reguł w pikselu. Każda planeta daje własny zestaw reguł, reszta jest wspólna.
import * as TSL from 'three/tsl';
import { PlanetBodyNodeMaterial, registerPlanetFlowKind } from '../planet3d.assets.tsl.js';
import { zestawRegolitu } from '../regolitLot/zestawRegolitu.js';
import { zestawMarsa } from '../marsLot/zestawMarsa.js';
import { zestawZiemi } from '../ziemiaLot/zestawZiemi.js';
import { kafleKuli } from './kafleTSL.js';
import { gruntPiksela } from './zDaleka.js';

const { cross, dFdx, dFdy, dot, length, max, min, normalize, smoothstep, sqrt, transformNormalToView, vec3 } = TSL;

/** Planety z reguł: id → funkcja, która oddaje { grunt(dir, piksel), noc?(wynik), dane } na działaniach TSL. */
const ZESTAWY = { ziemia: zestawZiemi, mars: zestawMarsa, wenus: () => zestawRegolitu('wenus'), merkury: () => zestawRegolitu('merkury'), luna: () => zestawRegolitu('luna') };
const gotowe = new Map();
/** Zestaw planety, jeden na stronę. */
export function zestawPlanety(id) {
  if (!gotowe.has(id)) gotowe.set(id, ZESTAWY[id]());
  return gotowe.get(id);
}
/** Pamięć kafli gruntu tej planety (`kafleTSL.js`). Kto rysuje kulę, ten co klatkę podaje jej kamerę i krok (`ziemiaLot.js`). */
export function kaflePlanety(id) {
  const zestaw = zestawPlanety(id);
  return zestaw.kafle ??= kafleKuli(id, zestaw, zestaw.dane.R);
}

/** `wPikselu` — reguły liczone w każdym pikselu zamiast z kafli: ten sam obraz kilka razy drożej, do porównań. */
export function materialZRegul(id, uniforms, { wPikselu = false } = {}) {
  const zestaw = zestawPlanety(id), rodzaj = 'reguly-' + id + (wPikselu ? '-w-pikselu' : ''), kafle = wPikselu ? null : kaflePlanety(id);
  registerPlanetFlowKind(rodzaj, { keys: {}, name: 'PlanetaZRegul_' + id, surface({ local }) {
    const R = zestaw.dane.R, naKuli = normalize(local).toVar(), daleko = max(length(dFdx(naKuli)), length(dFdy(naKuli))).mul(R).toVar(), oko = zestaw.dane.oko;
    // Kula ma promień poziomu zera, a dawne lądy leżą 5 km wyżej. Rysunek przesuwa się po promieniu widzenia na wysokość gruntu pod kamerą,
    // inaczej w przejściu kuli w teren (245–145 km) oba obrazy mijają się o kilometry.
    const wzrok = normalize(naKuli.sub(oko)).toVar(), r = zestaw.dane.gruntPodOkiem.mul(smoothstep(1300, 2600, daleko).oneMinus()).add(1).toVar(), b = dot(oko, wzrok).toVar();
    const przesuniety = normalize(oko.add(wzrok.mul(b.negate().sub(sqrt(max(b.mul(b).sub(dot(oko, oko)).add(r.mul(r)), 0))))));
    // Z daleka przesunięcia nie ma, a przecięcie z kulą w float32 zaczyna drżeć.
    const dir = daleko.lessThan(2600).select(przesuniety, naKuli).toVar(), vx = dFdx(dir).toVar(), vy = dFdy(dir).toVar(), dx = length(vx).mul(R).toVar(), dy = length(vy).mul(R).toVar();
    // Przy krawędzi tarczy piksel jest wydłużony. Pełna większa strona rozmywa widnokrąg, a sama mniejsza migocze w ruchu.
    const piksel = max(max(min(dx, dy), max(dx, dy).mul(0.45)), 1).toVar(), chmury = zestaw.chmury ?? null, g = kafle ? kafle.czytaj(dir, vx, vy, piksel, chmury?.przez) : gruntPiksela(TSL, zestaw, dir, vx, vy, piksel, chmury?.przez);
    const E = vec3(dir.z, 0, dir.x.negate()).div(max(length(dir.xz), 0.004)).toVar(), N = cross(dir, E), normalna = dir.sub(E.mul(g.nachylenie.x)).sub(N.mul(g.nachylenie.y));
    return { bezGryzu: id === 'wenus' || id === 'mars', normal: normalize(transformNormalToView(normalna)), day: g.barwa, water: g.woda, night: g.noc };
  } });
  return new PlanetBodyNodeMaterial(rodzaj, uniforms);
}
