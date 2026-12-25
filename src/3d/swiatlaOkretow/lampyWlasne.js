// ============================================================
// ŚWIATŁA WŁASNE MODELU w postaci, której potrzebuje dobór podświetlenia: gdzie `swiatlaWlasne.js` i tak zapala światło w cieniu
// planety, tam nowa lampa nie jest potrzebna. Te same lampy, ten sam zasięg i moc co w kroku „światła własne okrętów”.
// ============================================================
import { lampyModelu } from '../okretySzkielet/partia.js';
import { SWIATLA_WLASNE } from '../okretySzkielet/swiatlaWlasne.js';
import { ukryteCzesci } from './oprawyModelu.js';

/** [{ x, y, z, r, moc }] w ramie P0. */
export function lampyWlasneModelu(d) {
  const T = SWIATLA_WLASNE, dl = d.obrys.x1 - d.obrys.x0, najdalej = Math.max(T.minZasieg, T.maxCzescKadluba * dl);
  return lampyModelu(d.glb.partie, ukryteCzesci(d), d.M.nazwa, d.obrys).slice(0, T.lampNaOkret).map((l) => {
    const r = Math.min(najdalej, Math.max(T.minZasieg, T.mnoznikZasiegu * l.rozm)), q = T.odsuniecie * r;
    return { x: l.x + l.nx * q, y: l.y + l.ny * q, z: l.z + l.nz * q, r, moc: T.moc };
  });
}
