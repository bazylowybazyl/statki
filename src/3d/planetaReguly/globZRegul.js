// Kula planety bez map: materiał globu gry (światło, mgiełka, zachód, połysk — `buildSurfaceGraph`) z hakiem powierzchni, który barwę, wodę,
// pochylenie i światła nocy liczy z reguł w pikselu. Każda planeta daje własny zestaw reguł, reszta jest wspólna.
import * as TSL from 'three/tsl';
import { PlanetBodyNodeMaterial, registerPlanetFlowKind } from '../planet3d.assets.tsl.js';
import { zestawZiemi } from '../ziemiaLot/zestawZiemi.js';
import { gruntPiksela } from './zDaleka.js';

const { cross, dFdx, dFdy, length, max, min, normalize, transformNormalToView, vec3 } = TSL;

/** Planety z reguł: id → funkcja, która oddaje { grunt(dir, piksel), noc?(wynik), dane } na działaniach TSL. */
const ZESTAWY = { ziemia: zestawZiemi };
const gotowe = new Map();
/** Zestaw planety, jeden na stronę. */
export function zestawPlanety(id) {
  if (!gotowe.has(id)) gotowe.set(id, ZESTAWY[id]());
  return gotowe.get(id);
}

export function materialZRegul(id, uniforms) {
  const zestaw = zestawPlanety(id), rodzaj = 'reguly-' + id;
  registerPlanetFlowKind(rodzaj, { keys: {}, name: 'PlanetaZRegul_' + id, surface({ local }) {
    const dir = normalize(local).toVar(), vx = dFdx(dir).toVar(), vy = dFdy(dir).toVar(), dx = length(vx).mul(zestaw.dane.R).toVar(), dy = length(vy).mul(zestaw.dane.R).toVar();
    // Przy krawędzi tarczy piksel jest wydłużony. Pełna większa strona rozmywa widnokrąg, a sama mniejsza migocze w ruchu.
    const piksel = max(max(min(dx, dy), max(dx, dy).mul(0.45)), 1).toVar(), g = gruntPiksela(TSL, zestaw, dir, vx, vy, piksel);
    const E = vec3(dir.z, 0, dir.x.negate()).div(max(length(dir.xz), 0.004)).toVar(), N = cross(dir, E), normalna = dir.sub(E.mul(g.nachylenie.x)).sub(N.mul(g.nachylenie.y));
    return { normal: normalize(transformNormalToView(normalna)), day: g.barwa, water: g.woda, night: g.noc };
  } });
  return new PlanetBodyNodeMaterial(rodzaj, uniforms);
}
