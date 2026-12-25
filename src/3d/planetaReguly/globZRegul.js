// Kula planety bez map: materiał globu gry (światło, mgiełka, zachód, połysk — `buildSurfaceGraph`) z hakiem powierzchni, który barwę, wodę,
// pochylenie i światła nocy liczy z reguł w pikselu. Każda planeta daje własny zestaw reguł, reszta jest wspólna.
import { dFdx, dFdy, dot, float, length, max, min, normalize, transformNormalToView, vec3 } from 'three/tsl';
import { PlanetBodyNodeMaterial, registerPlanetFlowKind } from '../planet3d.assets.tsl.js';
import { zestawZiemi } from '../ziemiaLot/zestawZiemi.js';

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
    const dir = normalize(local).toVar(), dx = length(dFdx(dir)).mul(zestaw.dane.R).toVar(), dy = length(dFdy(dir)).mul(zestaw.dane.R).toVar();
    // Przy krawędzi tarczy piksel jest wydłużony. Pełna większa strona rozmywa widnokrąg, a sama mniejsza migocze w ruchu.
    const piksel = max(max(min(dx, dy), max(dx, dy).mul(0.45)), 1).toVar(), g = zestaw.grunt(dir, piksel);
    const { E, N } = g.m, normalna = dir.sub(E.mul(g.nachylenie.x)).sub(N.mul(g.nachylenie.y));
    return { normal: normalize(transformNormalToView(normalna)), day: g.barwa, water: g.woda, night: zestaw.noc?.(g, piksel) ?? vec3(0) };
  } });
  return new PlanetBodyNodeMaterial(rodzaj, uniforms);
}
