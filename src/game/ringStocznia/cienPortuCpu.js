// CIEŃ RINGU DLA PROCESORA (moduł czysty): czy punkt sceny (środek okrętu) stoi w Słońcu, czy pod dachem bramy, w tunelu portu albo w hali C.
// Przybliżenie prostokątami: dachy i ściany bram G, sklepienie tunelu R01, bryły dachu hali. Do włączania lamp i świateł własnych; obraz liczy
// cień z trójkątów (`src/3d/ringStocznia/cienPortu21.js`). Bez alokacji.
import { lukBramy21, najblizszaBrama21, sektorBramy21 } from './bramy21.js';

const gladko = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Brama G w osiach przęsła: dwie hale z otwartym patio między nimi [od osi kanału w stronę kosmosu, m]. */
export const DACH_BRAMY = Object.freeze({ hale: Object.freeze([[1500, 5550], [7650, 12650]]), dach: 1750, polowa: 2250, sciana: 2080 });
/** Tunel portu R01: łuk nad osią kanału [m od portu], połowa szerokości i wysokość sklepienia. */
export const TUNEL_R01 = Object.freeze({ od: 9100, do: 14800, polowa: 1750, dach: 1650 });
const BRZEG = 160;                                  // [m] półcień: okręt nie zapala lamp skokiem

/** `L` — kierunek ku Słońcu w scenie { x, y, z } (jednostkowy, wspólny obiekt aktualizowany z zewnątrz). → (x, y, z) sceny → 0…1. */
export function cienPortuCpu(uklad, L) {
  const c = uklad.srodekRingu, o = uklad.droga?.orbita ?? null, montaz = uklad.droga?.montaz ?? null, port = uklad.punkty?.porty?.find((p) => p.id === 'R01') ?? null;
  const dachy = (uklad.bryly ?? []).filter((b) => b.dach && Math.min(b.sx, b.sy) > 200).map((b) => ({ x: b.x, y: b.y, z: b.z, c: Math.cos(b.yaw), s: Math.sin(b.yaw), sx: b.sx, sy: b.sy }));
  // Światło, które zostaje za prostokątem: `m` — ile metrów w głąb jego brzegu przechodzi promień.
  const zaBrzegiem = (m) => 1 - gladko(-BRZEG, BRZEG, m);
  return function cien(x, y, z) {
    if (!(L.z > .02)) return 1;
    let s = 1;
    const dx = x - c.x, dy = y - c.y, r = Math.sqrt(dx * dx + dy * dy);
    if (o && Math.abs(r - o.r) < 30000 && Math.abs(z) < 12000) {
      const rx = dx / r, ry = dy / r, luk = (o.kat - Math.atan2(dy, dx)) * o.r, bok = r - o.r, lw = L.x * ry - L.y * rx, lr = L.x * rx + L.y * ry;      // wzdłuż rosnącego łuku i na zewnątrz
      const i = najblizszaBrama21(o, luk), srodek = lukBramy21(o, i), a = luk - srodek;
      const D = DACH_BRAMY;
      if (Math.abs(a) < 6000 && z < D.dach && (!montaz || montaz.obecny(montaz.adres(sektorBramy21(o, i), montaz.pola.zaklad)))) {
        const t = (D.dach - z) / L.z, ax = a + lw * t, by = bok + lr * t;
        for (let h = 0; h < 2; h++) {
          const [od, do_] = D.hale[h];
          s = Math.min(s, zaBrzegiem(Math.min(D.polowa - Math.abs(ax), by - od, do_ - by)));
          // Obie ściany hali, także dla okrętu, który stoi obok bramy na zewnątrz: liczy się każda, którą promień jeszcze minie.
          if (Math.abs(lw) > .02) for (let w = -1; w <= 1; w += 2) {
            const q = (w * D.sciana - a) / lw;
            if (!(q > 0)) continue;
            const zq = z + L.z * q, bq = bok + lr * q;
            s = Math.min(s, zaBrzegiem(Math.min(D.dach - zq, zq + 700, bq - od, do_ - bq)));
          }
        }
      }
      const T = TUNEL_R01;
      if (port && z < T.dach) {
        const t = (T.dach - z) / L.z, l = luk + lw * t;
        s = Math.min(s, zaBrzegiem(Math.min(T.polowa - Math.abs(bok + lr * t), l - T.od, T.do - l)));
      }
    }
    for (let k = 0; k < dachy.length; k++) {
      const b = dachy[k];
      if (z >= b.z) continue;
      const t = (b.z - z) / L.z, px = x + L.x * t - b.x, py = y + L.y * t - b.y;
      s = Math.min(s, zaBrzegiem(Math.min(b.sx - Math.abs(px * b.c + py * b.s), b.sy - Math.abs(py * b.c - px * b.s))));
      if (s <= 0) return 0;
    }
    return s;
  };
}
