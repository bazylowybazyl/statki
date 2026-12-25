// ============================================================
// NOWA GRA — CIAŁA NIEBIESKIE W ŚWIECIE (kanwa 2D, co klatkę): nazwy planet, ładowanie namiaru pod kursorem i oznaczony cel
// podróży. Rzuty i zasady (czas ładowania, chwyt, groty) — `namiarCial.js`; tu sam rysunek.
//
// Mała planeta: kropka z nazwą. Pod kursorem pierścień ładuje się dookoła (duża tarcza — cztery łuki i pasek pod nazwą),
// oznaczona ma łuki z ząbkami i podpis z odległością; „prawy przycisk — leć” dopiero nad nią. Poza kadrem — grot przy krawędzi.
// ============================================================
import { tekstOdleglosci } from '../naped/kule.js';
import { B, OBW } from './barwy.js';
import { szerTekstu, tekst } from './rysik.js';
import { NAMIAR_CIAL } from './namiarCial.js';

export function utworzCiala() {
  const _pamGrot = { k: 0 };
  const C = {
    /** Oznaczony cel podróży ostatniej klatki (narzędzia): { id, x, y, r, krawedz } albo null. */
    cialo: null, malych: 0, _c: { id: '', x: 0, y: 0, r: 0, krawedz: false },
    /** c — { rzuty, nc, wybrany, kandydat, lot, podroz }, m — kursor { x, y }, hud — wysokość pasa [px]. */
    rysuj(g, E, uklad, c, m, hud) {
      const u = E.u, T = NAMIAR_CIAL, nc = c.nc; C.cialo = null; C.malych = 0;
      for (let i = 0; i < c.rzuty.length; i++) {
        const r = c.rzuty[i], wybrany = r.id === c.wybrany, pod = r.id === c.kandydat, gas = r.id === nc.zanik && nc.zanikLadunek > 0;
        if (!r.wKadrze) { if (r.naKrawedzi && !wybrany) grotMaly(g, E, uklad, r, pod || gas ? 1 : 0.55, pod ? nc.ladunek : gas ? nc.zanikLadunek : 0, pod || gas); continue; }
        const tarcza = r.rpDluga >= 32 || r.bezObrysu;
        if (!tarcza && r.rp < T.malePx && !wybrany && !pod) {
          C.malych++;
          const dx = m.x - r.x, dy = m.y - r.y, blisko = Math.sqrt(dx * dx + dy * dy) < T.blizejPx;
          g.fillStyle = OBW; g.beginPath(); g.arc(r.x, r.y, 4 * u, 0, 7); g.fill(); g.globalAlpha = blisko ? 1 : 0.7; g.fillStyle = B.plomien; g.beginPath(); g.arc(r.x, r.y, 2.4 * u, 0, 7); g.fill(); g.globalAlpha = 1;
          if (T.etykiety === 'stale' || blisko) napis(g, uklad, r.nazwa, r.x + 9 * u, r.y, 14 * u, blisko ? B.kosc : B.drugi, 'left', 1, 0, null, u);
        }
        if (!wybrany && !pod && !gas) continue;
        const ladunek = wybrany ? 1 : pod ? nc.ladunek : nc.zanikLadunek, odstep = Math.max(8, Math.min(20, r.rp * 0.04)) * u, pr = r.bezObrysu ? 0 : Math.max(r.rpDluga + odstep, 18 * u);
        g.globalAlpha = wybrany || pod ? 1 : Math.min(1, ladunek * 1.5);
        if (wybrany) zapisz(r.id, r.x, r.y, pr, false);
        if (tarcza) { if (!r.bezObrysu) luki(g, r, odstep, wybrany, ladunek, u); g.globalAlpha = 1; if (wybrany || pod) podpisTarczy(g, E, uklad, r, c, wybrany, pod, ladunek, hud); continue; }
        pierscien(g, r.x, r.y, pr, ladunek, wybrany, u); g.globalAlpha = 1;
        const t = opis(r, r.id === c.lot, wybrany && pod && !c.podroz);
        napis(g, uklad, wybrany ? t : r.nazwa, r.x, r.y - pr - 15 * u, 16 * u, wybrany ? B.plomien : B.kosc, 'center', -1, 3, r._pam || (r._pam = { k: 0 }), u);
      }
      for (let i = 0; i < c.rzuty.length; i++) {
        const r = c.rzuty[i], _g = r.kraw; if (r.id !== c.wybrany || r.wKadrze || !r.naKrawedzi) continue;      // ten sam punkt, w który trafia kursor
        if (uklad.wCichej(_g.x - 12, _g.y - 12, _g.x + 12, _g.y + 12)) continue;
        grot(g, _g.x, _g.y, _g.a, 11 * u, B.plomien, u); zapisz(r.id, _g.x, _g.y, 0, true);
        przyGrocie(g, E, uklad, opis(r, r.id === c.lot, r.id === c.kandydat && !c.podroz), _g, 16 * u, B.plomien, 3, _pamGrot, u);
      }
    }
  };
  function zapisz(id, x, y, r, krawedz) { const o = C._c; o.id = id; o.x = x; o.y = y; o.r = r; o.krawedz = krawedz; C.cialo = o; }

  /** „Mars, 77,4 mln km” — napis odświeża się razem z odległością napędu (~10 razy na sekundę). */
  function opis(r, lot, lec) {
    const d = r.cel ? r.cel.odleglosc : NaN;
    if (!Object.is(r._d, d) || r._lot !== lot) { r._d = d; r._lot = lot; r._txt = `${r.nazwa}, ${tekstOdleglosci(d, r.id)}${lot ? ', w drodze' : ''}`; r._lec = `${r._txt}, prawy przycisk — leć`; }
    return lec ? r._lec : r._txt;
  }
  function napis(g, uklad, txt, x, y, px, barwa, wyr, kier, krokow, pam, u) {
    const w = szerTekstu(g, txt, px) + 4, q = uklad.umiesc(w, px * 1.15, x, y, wyr, kier, krokow, pam, txt); if (!q) return null;
    tekst(g, txt, q.x + 2, q.y + px * 0.34, px, barwa, 600, 'left', 2.6 * u); return q;
  }
  function przyGrocie(g, E, uklad, txt, q, px, barwa, krokow, pam, u) {
    const c = Math.cos(q.a), wyr = c > 0.3 ? 'right' : c < -0.3 ? 'left' : 'center', y = q.y - Math.sin(q.a) * 22 * u;
    return napis(g, uklad, txt, q.x - c * 20 * u, y, px, barwa, wyr, y < E.H / 2 ? 1 : -1, krokow, pam, u);
  }
  function grotMaly(g, E, uklad, r, alfa, ladunek, pod) {
    const u = E.u, k = r.kraw; if (uklad.wCichej(k.x - 12, k.y - 12, k.x + 12, k.y + 12)) return;
    grot(g, k.x, k.y, k.a, 7.5 * u, B.plomien, u, alfa); if (pod) pierscien(g, k.x, k.y, 17 * u, ladunek, false, u);
    przyGrocie(g, E, uklad, r.nazwa, k, 14 * u, pod ? B.kosc : B.drugi, pod ? 3 : 0, null, u);
  }
  function podpisTarczy(g, E, uklad, r, c, wybrany, pod, ladunek, hud) {
    const u = E.u, txt = opis(r, r.id === c.lot, wybrany && pod && !c.podroz), px = 17 * u, w = szerTekstu(g, txt, px) + 4, pol = w / 2;
    const cx = Math.max(pol + 16, Math.min(E.W - pol - 16, r.x)), bok = r.x < 0 || r.x > E.W, spod = E.H - hud - 28 * u;
    const gora = bok ? Math.max(28 * u, Math.min(spod, r.y)) : r.bezObrysu ? 28 * u : Math.max(28 * u, r.y - r.polWys - 26 * u), dol = r.bezObrysu ? spod : Math.min(spod, r.y + r.polWys + 26 * u);
    const pod2 = !uklad.wolne(cx - pol, gora - 9 * u, cx + pol, gora + 14 * u) && uklad.wolne(cx - pol, dol - 9 * u, cx + pol, dol + 14 * u);
    const q = napis(g, uklad, txt, cx, pod2 ? dol : gora, px, wybrany ? B.plomien : B.kosc, 'center', pod2 ? 1 : -1, 3, r._pam || (r._pam = { k: 0 }), u);
    if (!q || wybrany) return;
    const y = q.y + 16 * u; if (!uklad.wolne(q.x, y - 3, q.x + w, y + 3)) return; uklad.zajmij(q.x, y - 3, q.x + w, y + 3, '▭ ładowanie');
    g.beginPath(); g.moveTo(q.x, y); g.lineTo(q.x + w, y); kreska(g, B.cien, 2 * u, u); g.beginPath(); g.moveTo(q.x, y); g.lineTo(q.x + w * ladunek, y); g.lineWidth = 2.6 * u; g.strokeStyle = B.zar; g.stroke();
  }
  return C;
}

/** Bieżąca ścieżka: ciemna obwódka i jasna kreska. */
function kreska(g, barwa, gr, u) { g.lineCap = 'round'; g.lineWidth = gr + 3 * u; g.strokeStyle = OBW; g.stroke(); g.lineWidth = gr; g.strokeStyle = barwa; g.stroke(); }
function pierscien(g, x, y, r, ladunek, pelny, u) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); kreska(g, B.cien, 1.5 * u, u);
  if (ladunek > 0) { g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, ladunek)); kreska(g, pelny ? B.plomien : B.zar, (pelny ? 2 : 3) * u, u); }
  if (!pelny) return;
  g.beginPath(); for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a); g.moveTo(x + c * (r + 4 * u), y + s * (r + 4 * u)); g.lineTo(x + c * (r + 10 * u), y + s * (r + 10 * u)); }
  kreska(g, B.plomien, 2 * u, u);
}
/** Cztery krótkie łuki na skosach tarczy (w perspektywie tarcza jest elipsą); wybrana ma na nich ząbki. */
function luki(g, r, odstep, wybrany, ladunek, u) {
  const a = r.rpDluga + odstep, b = r.rp + odstep;
  g.save(); g.translate(r.x, r.y); g.rotate(r.kat); g.beginPath();
  for (let i = 0; i < 4; i++) {
    const kier = Math.PI / 4 + i * Math.PI / 2 - r.kat, kat = Math.atan2(a * Math.sin(kier), b * Math.cos(kier)), c = Math.cos(kat), s = Math.sin(kat), pol = Math.min(0.32, 32 * u / Math.sqrt(a * a * s * s + b * b * c * c));
    g.moveTo(a * Math.cos(kat - pol), b * Math.sin(kat - pol)); g.ellipse(0, 0, a, b, 0, kat - pol, kat + pol);
    if (wybrany) { g.moveTo((a + 3 * u) * c, (b + 3 * u) * s); g.lineTo((a + 9 * u) * c, (b + 9 * u) * s); }
  }
  kreska(g, wybrany ? B.plomien : B.drugi, (1.6 + 0.6 * ladunek) * u, u); g.restore();
}
function grot(g, x, y, a, r, barwa, u, alfa = 1) {
  const c = Math.cos(a), s = Math.sin(a), p = (dx, dy, l) => (l ? g.lineTo(x + dx * c - dy * s, y + dx * s + dy * c) : g.moveTo(x + dx * c - dy * s, y + dx * s + dy * c));
  g.beginPath(); p(r, 0); p(-0.6 * r, -0.75 * r, 1); p(-0.2 * r, 0, 1); p(-0.6 * r, 0.75 * r, 1); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 3.4 * u; g.strokeStyle = OBW; g.stroke(); g.globalAlpha = alfa; g.fillStyle = barwa; g.fill(); g.globalAlpha = 1;
}
