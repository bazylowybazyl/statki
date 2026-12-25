// ============================================================
// NOWA GRA — WEZWANIA NA POLU WALKI: zapowiedzi przylotów (hologram, miejsce, kurs, odliczanie), rysowana linia szyku i te same miejsca na radarze.
//
// Kanwa 2D na całym oknie, POD pasem walki; pokazuje się tylko, gdy ma co rysować, więc przyloty widać też po zamknięciu wezwań. Polem jest płaszczyzna na
// wysokości okrętu gracza: punkt pod kursorem = promień kamery ∩ ta płaszczyzna. Miejsca przy graczu (`szyk`, w ramie jego kursu) liczą się z pozy OBRAZU
// gracza, inaczej drgałyby względem kadłuba. Układ miejsc — fizyka (`uklad.js`).
// ============================================================
import { ksztaltOkretu } from '../../okrety-szkielet/wezwania/szyk.js';
import { ESKORTA } from '../../okrety-szkielet/wezwania/eskorta.js';
import { rzutuj, ustawRzut } from '../../ui/radar3d/rzut.js';
import { SZYBA, zRadaru } from '../../ui/radar3d/wejscie.js';
import { B, OBW, STRONA } from '../interfejs/barwy.js';
import { granice, kroj, plotno, tekst } from '../interfejs/rysik.js';
import { promienEkranu, rzutNaEkran } from '../kamera.js';
import { fizykaNaGre } from '../uklad.js';
import { rysujHologram } from './sylwetki.js';

const TAU = Math.PI * 2;
const CSS = `#wezwania-pole{position:fixed;left:0;top:0;z-index:26;pointer-events:none}
#wezwania-pole[hidden],body.bez-hud #wezwania-pole,body.w-doku #wezwania-pole,body[data-ekran] #wezwania-pole{display:none}`;

const _r = { o: [0, 0, 0], d: [0, 0, 0] }, _p = { x: 0, y: 0, glebia: 0, przed: false }, _e = { x: 0, y: 0, s: 0 }, _m = { x: 0, y: 0, z: 0, kurs: 0 }, _g = [0, 0], _q = { X: 0, Y: 0, Z: 0 }, _t = { x: 0, y: 0, s: 0 }, _rz = {};
const _ok = { model: { ramaM: null }, d: null };

export class PoleWezwan {
  constructor() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const c = this.kanwa = document.createElement('canvas'); c.id = 'wezwania-pole'; c.hidden = true; document.body.appendChild(c);
    this.cam = null; this.u = null; this.sc = 1; this.az = 0; this.t = 0; this.gracz = { x: 0, y: 0, z: 0, kurs: 0, m: 0, szer: 0 };
    this.lista = []; this.pula = []; this.liczby = [];
  }

  /** Kamera i poza obrazu gracza z tej klatki. */
  ustaw(ctx) {
    const c = this.cam = ctx.kam.cam, g = ctx.fiz.gracz; this.u = ctx.u;
    this.sc = Math.max(0.03, -c.przod[2]); this.az = Math.atan2(c.prawo[1], c.prawo[0]);
    if (!g) return; _ok.model.ramaM = ctx.okr3d.obrazGracza()?.rama || g.model.ramaM; _ok.d = g.d; ksztaltOkretu(_ok, this.gracz); this.gracz.z -= g.d.com[2];
  }
  /** Punkt okna → miejsce na płaszczyźnie pola { x, y } albo null (niebo, za daleko). */
  naSwiat(px, py, out) {
    promienEkranu(this.cam, px, py, _r); const t = (this.gracz.z - _r.o[2]) / _r.d[2]; if (!(t > 0)) return null;
    out.x = _r.o[0] + _r.d[0] * t - this.u.X; out.y = _r.o[1] + _r.d[1] * t - this.u.Y;
    return (out.x - this.gracz.x) ** 2 + (out.y - this.gracz.y) ** 2 < (0.9 * ESKORTA.daleko) ** 2 ? out : null;
  }
  /** Miejsce na polu → { x, y [px], s — px na j., 0: za kamerą }. */
  naEkran(x, y, out, z = this.gracz.z) {
    const c = this.cam; rzutNaEkran(c, this.u.X + x, this.u.Y + y, z, _p);
    out.x = _p.x; out.y = _p.y; out.s = _p.przed ? c.viewH / (2 * _p.glebia * Math.tan(c.fov * Math.PI / 360)) : 0; return out;
  }
  /** Miejsce okrętu w chwili obrazu: przy graczu z jego pozy, wezwany w punkt — stałe w świecie. */
  _miejsce(q, przy) {
    if (!przy || !q.szyk) { _m.x = q.x; _m.y = q.y; _m.z = q.z ?? this.gracz.z; _m.kurs = q.kurs; return _m; }
    const G = this.gracz, c = Math.cos(G.kurs), s = Math.sin(G.kurs); _m.x = G.x + c * q.szyk.x - s * q.szyk.y; _m.y = G.y + s * q.szyk.x + c * q.szyk.y; _m.z = G.z; _m.kurs = G.kurs + q.szyk.kurs; return _m;
  }

  _dodaj(q, m, przy, alfa, ile, licznik, pierwszy = false) {
    const M = this._miejsce(q, przy), p = this.naEkran(M.x, M.y, _e, M.z); if (!p.s) return;
    const o = this.pula[this.lista.length] ||= {}; o.klucz = q.klucz; o.x = p.x; o.y = p.y; o.s = p.s; o.kurs = M.kurs - this.az; o.m = m; o.alfa = alfa; o.ile = ile; o.licznik = licznik; o.blad = !!q.blad; o.pierwszy = pierwszy; this.lista.push(o);
  }
  /**
   * Klatka: E — ekran (`rysik.js`), okrety — `Wezwania.okrety`, P — { lista (miejsca pod kursorem), przy, linia [{ x, y }], kursor { x, y }, napisy [wiersze] } albo null.
   */
  klatka(E, okrety, P, dt) {
    this.t += dt; const L = this.lista, u = E.u; L.length = 0;
    for (const q of okrety) {
      if (q.stan === 'leci') this._dodaj(q, q.typ.m, q.tryb === 'przy', 0.4 + 0.12 * Math.sin(this.t * 4 + q.nr), 1 - q.za / q.razem, Math.max(1, Math.ceil(q.za)));
      else if (q.stan === 'wychodzi') this._dodaj(q, q.typ.m, false, 0.45 * Math.min(1, q.za / q.plan.T), 1 - q.za / q.razem, q.za > 0.2 ? Math.ceil(q.za) : 0);
    }
    if (P?.lista) for (let i = 0; i < P.lista.length; i++) { const q = P.lista[i]; this._dodaj(q, q.m, P.przy, q.blad ? 0 : 0.82, 0, 0, i === 0); }
    const c = this.kanwa, linia = P?.linia, jest = L.length > 0 || linia?.length > 0; if (c.hidden === jest) { c.hidden = !jest; if (!jest) c.width = c.height = 1; } if (!jest) return;      // schowana kanwa oddaje pamięć
    const g = plotno(c, E.W, E.H, E.dpr); L.sort((a, b) => a.y - b.y); this.liczby.length = 0;
    for (const o of L) { const r = o.m * o.s + 60 * u; if (o.x < -r || o.x > E.W + r || o.y < -r || o.y > E.H + r) continue; if (o.alfa > 0.01) rysujHologram(g, o.klucz, o.kurs, o.x, o.y, o.s, this.sc, o.alfa); this._znak(g, o, u); }
    if (linia?.length) this._linia(g, linia, u);
    if (P?.kursor && P.napisy) {
      const o = L.find((q) => q.pierwszy), x = granice(P.kursor.x + Math.max(40 * u, o ? o.m * 0.62 * o.s + 14 * u : 0), 0, E.W - 300 * u); P.napisy.forEach((s, i) => { if (s) tekst(g, s, x, P.kursor.y + (46 + 21 * i) * u, (i ? 16 : 19) * u, i ? B.plomien : '#fff', 600, 'left', 3 * u); });
    }
  }
  /** Miejsce na płaszczyźnie pola: elipsa, łuk odliczania, grot kursu i sekundy. */
  _znak(g, o, u) {
    const r = Math.max(26 * u, o.m * 0.62 * o.s), sc = this.sc, c = Math.cos(o.kurs), n = Math.sin(o.kurs), barwa = o.blad ? STRONA.wrog : STRONA.swoj;
    const el = (a, b, w, k) => { g.beginPath(); g.ellipse(o.x, o.y, r, r * sc, 0, a, b); g.lineWidth = w + 3 * u; g.strokeStyle = OBW; g.stroke(); g.lineWidth = w; g.strokeStyle = k; g.stroke(); };
    g.save(); g.lineCap = 'butt'; g.globalAlpha = 0.95; el(0, TAU, 1.3 * u, o.blad ? barwa : 'rgba(79,220,140,.45)'); if (o.ile > 0.001) el(-Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, o.ile), 2.8 * u, barwa);
    const z = 9 * u; g.save(); g.translate(o.x + c * r * 1.28, o.y - n * r * 1.28 * sc); g.rotate(Math.atan2(-n * sc, c)); g.beginPath(); g.moveTo(z, 0); g.lineTo(-z * 0.7, -z * 0.75); g.lineTo(-z * 0.2, 0); g.lineTo(-z * 0.7, z * 0.75); g.closePath();
    g.lineWidth = 3.4 * u; g.lineJoin = 'round'; g.strokeStyle = OBW; g.stroke(); g.fillStyle = barwa; g.fill(); g.restore();
    if (o.licznik) {
      const x = o.x - 5 * u, y = o.y - r * sc - 12 * u, N = this.liczby; let wolne = true;      // z daleka miejsca stoją gęsto: liczby się nie nakładają
      for (let i = 0; i < N.length; i += 2) if (Math.abs(N[i] - x) < 46 * u && Math.abs(N[i + 1] - y) < 24 * u) { wolne = false; break; }
      if (wolne) { N.push(x, y); const w = kroj(g, String(o.licznik), x, y, 17 * u, '#fff', 'waski', 'center', 2.6 * u); tekst(g, 's', o.x + w / 2, y, 16 * u, B.kosc, 600, 'left', 2.6 * u); }
    }
    g.restore();
  }
  _linia(g, L, u) {
    g.save(); g.lineJoin = g.lineCap = 'round';
    for (const [w, k, d] of [[7, OBW, 0], [3, B.zar, 1]]) {
      g.lineWidth = w * u; g.strokeStyle = k; g.setLineDash(d ? [14 * u, 9 * u] : []); g.lineDashOffset = -this.t * 40 * u; g.beginPath(); let rys = false;
      for (const q of L) { const p = this.naEkran(q.x, q.y, _e); if (!p.s) { rys = false; continue; } if (rys) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); rys = true; }
      g.stroke();
    }
    g.restore();
  }

  /** Te same miejsca na radarze: `g` w jednostkach pasa (środek dołu ekranu = 0, 0), `we` — wejście obrazu radaru. */
  radar(g, we, okrety, P) {
    if (!(we?.kadr.W > 0)) return; ustawRzut(we.kadr, _rz); const c = Math.cos(we.theta), s = Math.sin(we.theta);
    const punkt = (x, y) => {
      fizykaNaGre(this.u, x, y, _g); zRadaru(_g[0] - we.okret.x, _g[1] - we.okret.y, 0, c, s, _q); let X = _q.X / we.zasieg, Y = _q.Y / we.zasieg; const r = Math.sqrt(X * X + Y * Y); if (r > 0.97) { X *= 0.97 / r; Y *= 0.97 / r; }
      rzutuj(_rz, X, Y, 0, _t); _t.x = (_t.x / we.kadr.W - 0.5) * SZYBA.szer; _t.y = (_t.y / we.kadr.H - 1) * SZYBA.wys; return _t;
    };
    const znak = (q, przy, a) => { const M = this._miejsce(q, przy), p = punkt(M.x, M.y); g.globalAlpha = a; g.strokeStyle = q.blad ? STRONA.wrog : STRONA.swoj; g.beginPath(); g.arc(p.x, p.y, 6.5, 0, TAU); g.stroke(); };
    g.save(); g.lineWidth = 2; g.setLineDash([3, 2]);
    for (const q of okrety) if (q.stan === 'leci') znak(q, q.tryb === 'przy', 0.55 + 0.35 * Math.sin(this.t * 5));
    if (P?.lista) for (const q of P.lista) znak(q, P.przy, 1);
    if (P?.linia?.length > 1) { g.globalAlpha = 1; g.strokeStyle = B.zar; g.setLineDash([5, 3]); g.beginPath(); P.linia.forEach((q, i) => { const p = punkt(q.x, q.y); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }); g.stroke(); }
    g.restore();
  }
}
