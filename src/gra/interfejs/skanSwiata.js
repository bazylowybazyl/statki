// ============================================================
// NOWA GRA — SKAN X W ŚWIECIE (kanwa 2D, co klatkę): fala jako okrąg na wysokości impulsu i podpisy okrętów, do których
// dotarła. Kontakt dostaje podpis przy swoim znaku (nazwa, odległość) na `CZAS_PODPISU` sekund; tłum neutralnych — tylko
// najbliżsi. Promień fali liczy ten sam wzór, co radar i odkrywanie kontaktów (`scanPulseRadius`). Czas — czas gry (stoi w pauzie).
// ============================================================
import { scanPulseRadius } from '../../ui/radar/radarConfig.js';
import { B, OBW } from './barwy.js';

const CZAS_PODPISU = 9, NAJWIECEJ = 14, ODC = 72;
const COS = Float64Array.from({ length: ODC + 1 }, (_, i) => Math.cos(i / ODC * Math.PI * 2)), SIN = Float64Array.from({ length: ODC + 1 }, (_, i) => Math.sin(i / ODC * Math.PI * 2));

export function utworzSkanSwiata() {
  const p = { x: 0, y: 0, depth: 1 }, F = { jest: false, x: 0, y: 0, z: 0, v: 0, max: 0, t0: 0 };
  /** Odkryte kontakty: { e, t }. */
  const L = [];
  return {
    /** Ile podpisów stoi (narzędzia). */
    get count() { return L.length; },
    ping(x, y, z, v, max, czas) { F.jest = true; F.x = x; F.y = y; F.z = z; F.v = v; F.max = max; F.t0 = czas; L.length = 0; },
    /** Kontakt, do którego dotarła fala. */
    odkryj(e, czas) { const i = L.findIndex((q) => q.e === e); if (i >= 0) L[i].t = czas; else if (L.length < NAJWIECEJ || e.strona === 'wrog') { if (L.length >= NAJWIECEJ) { const n = L.findIndex((q) => q.e.strona === 'neutralny'); L.splice(n < 0 ? 0 : n, 1); } L.push({ e, t: czas }); } },
    /** Czy kontakt ma teraz podpis. */
    podpisany(e) { for (let i = 0; i < L.length; i++) if (L[i].e === e) return true; return false; },
    /** Postęp fali 0…1 (−1 — nie ma jej). */
    postep(czas) { if (!F.jest) return -1; return Math.min(1, scanPulseRadius(czas - F.t0, F.v) / F.max); },
    czysc() { F.jest = false; L.length = 0; },
    krok(czas) {
      for (let i = L.length - 1; i >= 0; i--) if (L[i].e.dead || czas - L[i].t > CZAS_PODPISU || czas < L[i].t) L.splice(i, 1);
      if (F.jest && (czas < F.t0 || scanPulseRadius(czas - F.t0, F.v) > F.max * 1.02)) F.jest = false;
    },
    rysuj(g, E, v, czas) {
      if (!F.jest) return;
      const r = scanPulseRadius(czas - F.t0, F.v), k = r / F.max, u = E.u; if (!(r > 0) || k >= 1) return;
      g.save(); g.globalAlpha = Math.min(1, (1 - k) * 2.2);
      g.beginPath(); let trwa = false;
      for (let i = 0; i <= ODC; i++) {
        v.project(F.x + COS[i] * r, F.y + SIN[i] * r, p, F.z);
        const ok = p.depth > 0 && p.x > -4000 && p.x < E.W + 4000 && p.y > -4000 && p.y < E.H + 4000;
        if (!ok) { trwa = false; continue; }
        if (trwa) g.lineTo(p.x, p.y); else { g.moveTo(p.x, p.y); trwa = true; }
      }
      g.lineJoin = 'round'; g.lineWidth = 6 * u; g.strokeStyle = OBW; g.globalAlpha *= 0.55; g.stroke(); g.globalAlpha /= 0.55; g.lineWidth = 2.4 * u; g.strokeStyle = B.plomien; g.stroke(); g.restore();
    }
  };
}
