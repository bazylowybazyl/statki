// ============================================================
// NOWA GRA — CELOWNIK (kanwa 2D, co klatkę). Kursor jest centrum informacji (decyzja użytkownika 2026-11-11), bez ramek:
// dwa ukośne magazynki broni w ręce (pełne = można strzelać; przy dwóch broniach lewy należy do pierwszej, prawy do drugiej),
// obok jej klawisz i nazwa z taśmy, odległość punktu celowania, pod nią tarcza i kadłub własnego okrętu.
// Poza zasięgiem magazynki rozchodzą się i szarzeją. ZIMNY — broń zablokowana (ładowanie skoku, skok, hipercruise).
// ============================================================
import { B, C } from './barwy.js';
import { K, klocki, kroj, naTekst, skos, szerTekstu, tekst } from './rysik.js';
import { kmTekst } from './znakiSwiata.js';

const NAJWIECEJ = 4;

export function utworzCelownik() {
  let rozwarcie = 0, podpis = '', _p = { n: -1, poza: false, zas: -1, zimny: false, k: '' };
  const czas = Array.from({ length: NAJWIECEJ }, () => ({ s: -1, txt: 'gotowa' }));
  const O = {
    /** Opis broni stoi po lewej stronie celownika (przy prawej krawędzi ekranu). */
    lewo: false,
    /** Odległość i stan okrętu pod opisem broni zamiast po drugiej stronie (tam jest już brzeg ekranu); napisy zsunięte od górnej krawędzi o tyle [px]. */
    dol: false, zsun: 0,
    /** Prostokąt celownika [px]: { x0, y0, x1, y1 } — pole, na które nie wchodzą napisy. */
    pole: { x0: 0, y0: 0, x1: 0, y1: 0 },
    /** o: { x, y (px), odl (j.), poza, zimny, auto (żadnej broni w ręce, bo strzela automat), bronie (lista), n, zasieg, tarcza, kadlub (0…1), dt } */
    uloz(g, E, o, panel = null) {
      const u = E.u, n = Math.min(NAJWIECEJ, o.n), r = (25 + 12 * rozwarcie) * u, X = r + 19 * u;
      if (_p.n !== n || _p.poza !== o.poza || _p.zas !== o.zasieg || _p.zimny !== o.zimny || _p.k !== (n ? o.bronie[0].krotko : '')) {
        _p.n = n; _p.poza = o.poza; _p.zas = o.zasieg; _p.zimny = o.zimny; _p.k = n ? o.bronie[0].krotko : '';
        podpis = o.zimny ? 'broń zablokowana w skoku' : !n ? (o.auto ? 'strzela automat' : 'brak broni w ręce') : o.poza ? 'poza zasięgiem' : `${n === 1 && _p.k ? `${_p.k}, ` : ''}zasięg ${naTekst(o.zasieg / 1000, o.zasieg % 1000 >= 50 && o.zasieg < 99500 ? 1 : 0)} km`;
      }
      let szer = szerTekstu(g, podpis, 15 * u);
      for (let i = 0; i < n; i++) szer = Math.max(szer, (19 + K * 22 + 16) * u + szerTekstu(g, o.bronie[i].nazwa, 17 * u) + szerTekstu(g, 'brak mocy', 16 * u));
      const P = O.pole, bok = X + 60 * u, wys = (27 * n + 30) / 2 * u, gora = Math.max(26 * u, wys);
      // Na lewo od półkul brzegiem dla opisu broni jest panel. Sam celownik nadal może przejść po mapie.
      const brzeg = panel && o.x < panel.x0 && o.y + gora >= panel.y0 && o.y - gora <= panel.y1 ? panel.x0 : E.W;
      O.lewo = o.x + X + szer > brzeg - 10 * u;
      O.dol = O.lewo ? o.x + bok > brzeg - 4 * u : o.x - bok < 4 * u; O.zsun = Math.max(0, gora + 4 * u - o.y);
      const przy = O.dol ? r + 8 * u : bok;
      P.x0 = o.x - (O.lewo ? X + szer : przy); P.x1 = o.x + (O.lewo ? przy : X + szer); P.y0 = o.y - gora; P.y1 = o.y + Math.max(30 * u, wys + 4 * u) + O.zsun + (O.dol ? 46 * u : 0);
      return P;
    },
    rysuj(g, E, o) {
      const u = E.u, n = Math.min(NAJWIECEJ, o.n), poza = o.poza || o.zimny || !n, lewo = O.lewo;
      rozwarcie += ((poza ? 1 : 0) - rozwarcie) * (1 - Math.exp(-o.dt * 14));
      const r = (25 + 12 * rozwarcie) * u, h = 46 * u;
      g.save(); g.translate(o.x, o.y); g.lineCap = 'butt';
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1, b = n ? o.bronie[Math.min(i, n - 1)] : null, w = 8 * u, X = s * r - w / 2 - K * h / 2;
        g.fillStyle = 'rgba(8,2,4,.8)'; skos(g, X - 2.5 * u, -h / 2 - 2 * u, w + 5 * u, h + 4 * u); g.fill();
        if (!b) continue;
        const p = b.gotowosc, hp = h * p;
        g.fillStyle = poza ? B.cien : p >= 1 ? B.zar : B.plomien; skos(g, X, h / 2 - hp, w, hp); g.fill();
        if (p < 1) { g.fillStyle = '#fff'; skos(g, X + K * hp, h / 2 - hp - 1.5 * u, w, 2.5 * u); g.fill(); }
      }
      krzyz(g, u, 5 * u, 'rgba(8,2,4,.85)'); krzyz(g, u, 2 * u, '#fff');
      const X = r + 19 * u, kr = 27 * u, y0 = (n ? -(n * kr + 17 * u) / 2 : 0) + O.zsun, ob = 2.6 * u, ci = 5 * u;
      for (let i = 0; i < n; i++) {
        const q = o.bronie[i], yy = y0 + i * kr, hb = 22 * u, wb = 19 * u, p = q.gotowosc, wn = szerTekstu(g, q.nazwa, 17 * u), st = q.brak === 'moc' ? 'brak mocy' : q.brak ? 'puste' : stan(i, q.laduje), ws = szerTekstu(g, st, 16 * u);
        const a = lewo ? -X - ((19 + K * 22 + 16) * u + wn + ws) : X;
        g.fillStyle = 'rgba(8,2,4,.9)'; skos(g, a - 2.4 * u, yy - 2 * u, wb + 4.8 * u, hb + 4 * u); g.fill();
        g.fillStyle = C('#2a0810'); skos(g, a, yy, wb, hb); g.fill(); g.fillStyle = poza ? B.cien : B.zar; skos(g, a, yy, wb * p, hb); g.fill();
        kroj(g, q.k, a + wb / 2 + K * hb / 2, yy + hb - 4.5 * u, 13 * u, p > 0.5 ? B.naZarze : '#fff', 'ostry', 'center');
        const xt = a + wb + K * hb + 8 * u; tekst(g, q.nazwa, xt, yy + 16.5 * u, 17 * u, B.kosc, 600, 'left', ob, ci);
        tekst(g, st, xt + wn + 8 * u, yy + 16.5 * u, 16 * u, q.laduje > 0 && !q.brak ? '#fff' : B.plomien, 600, 'left', ob, ci);
      }
      const yp = n ? y0 + n * kr + 14 * u : 5 * u + O.zsun; tekst(g, podpis, lewo ? -X : X, yp, 15 * u, poza && n ? B.plomien : C('#f0dcd2'), 600, lewo ? 'right' : 'left', ob, ci);
      const zPrawej = lewo === O.dol, yo = O.dol ? yp + 23 * u : O.zsun, xk = zPrawej ? -X - 56 * u : X;
      tekst(g, kmTekst(o.odl), zPrawej ? -X : X, yo, 17 * u, B.kosc, 600, zPrawej ? 'right' : 'left', ob, ci);
      if (o.tarcza >= 0) klocki(g, xk, yo + 9 * u, 56 * u, 6 * u, o.tarcza, 5, B.tarcza, K, 1.6 * u);
      klocki(g, xk, yo + (o.tarcza >= 0 ? 18 : 9) * u, 56 * u, 6 * u, o.kadlub, 5, B.kosc, K, 1.6 * u);
      g.restore();
    },
    podpis: () => podpis
  };
  /** Stan ładowania broni słowem; napis powstaje tylko przy zmianie dziesiątej części sekundy. */
  function stan(i, s) {
    const c = czas[i], q = s > 0 ? Math.ceil(s * 10) : 0;
    if (c.s !== q) { c.s = q; c.txt = q ? `${naTekst(q / 10, 1)} s` : 'gotowa'; }
    return c.txt;
  }
  return O;
}

function krzyz(g, u, w, barwa) {
  const a = 4 * u, e = 11 * u;
  g.lineWidth = w; g.strokeStyle = barwa; g.beginPath();
  g.moveTo(-e, 0); g.lineTo(-a, 0); g.moveTo(a, 0); g.lineTo(e, 0); g.moveTo(K * a, -a); g.lineTo(K * e, -e); g.moveTo(-K * a, a); g.lineTo(-K * e, e); g.stroke();
}
