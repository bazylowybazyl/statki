// ============================================================
// RADAR 3D · WARIANT B — MIEJSCE NA DRUGI POMYSŁ (kontrakt: `../kontrakt.js`).
//
// ZAŚLEPKA: płaskie punkty z góry, żeby przełącznik „Radar kokpitu” miał co pokazać. Zastępuje ją sesja wariantu B —
// cały katalog `src/ui/radar3d/b/` jest jej, wejście zostaje: `utworzRadarB() → obraz`.
// ============================================================
import { RADAR_RGB } from '../../radar/radarConfig.js';
import { radarAffRgb, radarColor } from '../../radar/radarSymbols.js';
import { zRadaru } from '../kontrakt.js';

const TAU = Math.PI * 2;

export function utworzRadarB() {
  const p = { X: 0, Y: 0, Z: 0 }, wsk = [], pula = [];
  return {
    nazwa: 'B · zaślepka',
    rysuj(ctx, we) {
      const K = we.kadr, c = Math.cos(we.theta), s = Math.sin(we.theta), R = K.kolo.r * 0.94, O = we.okret;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = radarColor(RADAR_RGB.bgCenter, 1);
      ctx.fillRect(0, 0, K.W, K.H);
      ctx.strokeStyle = radarColor(RADAR_RGB.grid, 0.4);
      ctx.lineWidth = K.u;
      ctx.beginPath();
      ctx.arc(K.kolo.x, K.kolo.y, R, 0, TAU);
      ctx.stroke();
      wsk.length = 0;
      for (let i = 0; i < we.slady.length; i++) {
        const t = we.slady[i];
        zRadaru((t.sx - O.x) / we.zasieg, (t.sy - O.y) / we.zasieg, 0, c, s, p);
        const x = K.kolo.x + p.X * R, y = K.kolo.y - p.Y * R, r = 3 * K.u;
        if (p.X * p.X + p.Y * p.Y > 1 || y > K.dol - r) continue;
        ctx.fillStyle = radarColor(t.locked ? RADAR_RGB.locked : radarAffRgb(t.aff, t.kind), 1);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
        const w = pula[wsk.length] || (pula[wsk.length] = { slad: null, x: 0, y: 0, r: 0 });
        w.slad = t; w.x = x; w.y = y; w.r = r;
        wsk.push(w);
      }
    },
    wskaz(x, y, promien) {
      let naj = null, d0 = Infinity;
      for (let i = 0; i < wsk.length; i++) {
        const w = wsk[i], dx = w.x - x, dy = w.y - y, d = dx * dx + dy * dy, r = Math.max(promien, w.r);
        if (d <= r * r && d < d0) { d0 = d; naj = w.slad; }
      }
      return naj;
    },
    wskazania: () => wsk
  };
}
