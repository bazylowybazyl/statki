// ============================================================
// RADAR 3D · WARIANT A — „DYSK Z NÓŻKAMI” (Canvas 2D, kontrakt: `../kontrakt.js`).
// ============================================================
import { RADAR_RGB, formatRadarRing } from '../../radar/radarConfig.js';
import { radarRingStep } from '../../radar/radarDisplay.js';
import { drawRadarText, radarAffRgb, radarColor, radarSymbolSize, stampRadarSymbol, strokeRadarBrackets } from '../../radar/radarSymbols.js';
import { ustalony, zRadaru } from '../kontrakt.js';
import { elipsa, rzutuj, scisnijWysokosc, ustawRzut } from './rzut.js';

const TAU = Math.PI * 2;

export function utworzRadarA() {
  const r = {}, el = { y: 0, a: 0, b: 0 }, p = { X: 0, Y: 0, Z: 0 }, q = { x: 0, y: 0, s: 1 }, stopa = { x: 0, y: 0, s: 1 };
  const wsk = [], pula = [];
  const o = { kind: 'ship', aff: 'unknown', rgb: null, cls: '', capital: false, s: 4, alpha: 1, rotation: 0, lw: 1.2, fill: null, dashed: false, halo: 0, shape: null };
  return {
    nazwa: 'A · dysk z nóżkami',
    rysuj(ctx, we) {
      const K = we.kadr, u = K.u, c = Math.cos(we.theta), s = Math.sin(we.theta);
      ustawRzut(K, r);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = radarColor(RADAR_RGB.bgCenter, 1);
      ctx.fillRect(0, 0, K.W, K.H);
      elipsa(r, 1, el);
      ctx.beginPath();
      ctx.ellipse(r.cx, el.y, el.a, el.b, 0, 0, TAU);
      ctx.fillStyle = radarColor(RADAR_RGB.grid, 0.05);
      ctx.fill();
      ctx.strokeStyle = radarColor(RADAR_RGB.grid, 0.45);
      ctx.lineWidth = u;
      ctx.stroke();
      ctx.font = `${K.czcionka}px Consolas, monospace`;
      const krok = radarRingStep(we.zasieg);
      for (let d = krok; d < we.zasieg * 0.97; d += krok) {
        elipsa(r, d / we.zasieg, el);
        ctx.beginPath();
        ctx.ellipse(r.cx, el.y, el.a, el.b, 0, 0, TAU);
        ctx.strokeStyle = radarColor(RADAR_RGB.grid, 0.2);
        ctx.stroke();
        drawRadarText(ctx, formatRadarRing(d), r.cx + el.a, el.y, RADAR_RGB.label, 0.6, 'center', 'middle', 2.5 * u);
      }
      wsk.length = 0;
      const O = we.okret, k = 1 / we.zasieg;
      for (let i = 0; i < we.slady.length; i++) {
        const t = we.slady[i];
        zRadaru((t.sx - O.x) * k, (t.sy - O.y) * k, 0, c, s, p);
        if (p.X * p.X + p.Y * p.Y > 1) continue;
        rzutuj(r, p.X, p.Y, 0, stopa);
        rzutuj(r, p.X, p.Y, scisnijWysokosc(t.sz - O.z), q);
        if (q.y > K.dol - 5 * u) q.y = K.dol - 5 * u;   // bliski skraj, kontakt niżej: nóżka kończy się nad cięciwą kopuły
        const rgb = radarAffRgb(t.aff, t.kind);
        ctx.strokeStyle = radarColor(rgb, q.y <= stopa.y ? 0.6 : 0.3);
        ctx.beginPath();
        ctx.moveTo(stopa.x, stopa.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
        o.kind = t.kind; o.aff = t.aff; o.cls = t.classified ? t.cls : ''; o.capital = t.capital;
        o.shape = ustalony(t) || t.kind !== 'ship' ? null : 'acq';
        o.rotation = t.angle + we.theta;
        o.s = radarSymbolSize(t.kind, o.cls, t.capital) * 0.92 * u * q.s;
        stampRadarSymbol(ctx, q.x, q.y, o);
        if (t.locked) {
          ctx.strokeStyle = radarColor(RADAR_RGB.locked, 1);
          strokeRadarBrackets(ctx, q.x, q.y, o.s + 3 * u, 3 * u, 0);
        }
        const w = pula[wsk.length] || (pula[wsk.length] = { slad: null, x: 0, y: 0, r: 0 });
        w.slad = t; w.x = q.x; w.y = q.y; w.r = o.s;
        wsk.push(w);
      }
    },
    wskaz(x, y, promien) {
      let naj = null, d0 = Infinity;
      for (let i = 0; i < wsk.length; i++) {
        const w = wsk[i], dx = w.x - x, dy = w.y - y, d = dx * dx + dy * dy, R = Math.max(promien, w.r);
        if (d <= R * R && d < d0) { d0 = d; naj = w.slad; }
      }
      return naj;
    },
    wskazania: () => wsk
  };
}
