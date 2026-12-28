// ============================================================
// NOWA GRA — CELOWNIK (kanwa 2D, co klatkę): prosty krzyżyk i pierścień przeładowania jak w starej grze, nic więcej.
// Decyzja użytkownika 2026-12-27: „za dużo, tekst tam niepotrzebny oraz wszystko jest pochylone, wolałem coś w stylu starego
// kursora, który pokazywał CD broni”. Przy myszce nie ma więc żadnych napisów ani skosów: nazwy, liczby i komunikaty stoją na pasie.
//
// Jedna wieża broni w ręce = jeden odcinek (`wiezeWRece.js`): czerwony napełnia się z przeładowaniem, zielony strzeli od razu, przygaszony
// zielony jeszcze się obraca, cienki szary nie sięga kursora, błękitny ładuje strzał, żółty czeka na energię, ciemny jest pusty albo zniszczony.
// Cel poza zasięgiem: cały pierścień cienki. Broń zablokowana (ładowanie skoku, skok, hipercruise): sam cienki krąg, na nim ładowanie napędu.
// Druga grupa w ręce ma drugi, węższy pierścień na zewnątrz.
// ============================================================
import { WIEZA } from './wiezeWRece.js';

const TAU = Math.PI * 2, GORA = -Math.PI / 2;
/** Promienie i grubości [jednostki przy wysokości 1080]. */
export const KURSOR = Object.freeze({ r: 27, gr: 4.6, r2: 35.5, gr2: 3.4, cienki: 0.36, klamry: 13 });
/** Skala celownika nad hologramem namierzonego celu: pełny zakrywałby kilka części naraz. */
export const CELOWNIK_NAD_HOLOGRAMEM = 0.6;
/** Barwy znaczą to samo na każdym okręcie, więc nie przechodzą przez barwy frakcji. */
export const BARWA_KOLA = Object.freeze({ laduje: '#ff4d5e', gotowa: '#52ff9a', obrot: 'rgba(82,255,154,.42)', szara: '#93a7b2', ladunek: '#7fd8ff', moc: '#ffc24a', warp: '#c4abff', krzyz: '#fff' });
const TOR = 'rgba(255,255,255,.17)', TLO = 'rgba(6,8,12,.62)', PUSTY = 'rgba(16,14,18,.9)';

export function utworzCelownik() {
  let zwezenie = 0;
  const O = {
    /** Prostokąt celownika [px]: { x0, y0, x1, y1 } — pole, na które nie wchodzą napisy. */
    pole: { x0: 0, y0: 0, x1: 0, y1: 0 },
    /** o: { x, y (px), poza, zimny, wieze (`wiezeWRece.js`), naped (0…1 ładowanie skoku, −1 — nie ładuje), namierzanie, dt } */
    uloz(E, o) {
      const r = ((o.wieze?.ile > 1 && !o.zimny ? KURSOR.r2 + KURSOR.gr2 / 2 : KURSOR.r + KURSOR.gr / 2) + (o.namierzanie ? KURSOR.klamry : 4)) * E.u, P = O.pole;
      P.x0 = o.x - r; P.x1 = o.x + r; P.y0 = o.y - r; P.y1 = o.y + r;
      return P;
    },
    rysuj(g, E, o) {
      const u = E.u, V = o.wieze, ile = o.zimny ? 0 : V?.ile || 0;
      zwezenie += ((o.poza ? 1 : 0) - zwezenie) * (1 - Math.exp(-o.dt * 14));
      g.save(); g.translate(o.x, o.y); g.lineCap = 'butt';
      if (!ile) {
        krag(g, KURSOR.r * u, 3.6 * u, TLO); krag(g, KURSOR.r * u, 1.4 * u, o.zimny ? BARWA_KOLA.szara : 'rgba(255,255,255,.42)');
        if (o.naped >= 0) { krag(g, KURSOR.r * u, (KURSOR.gr + 3) * u, TLO); luk(g, KURSOR.r * u, GORA, GORA + TAU * Math.max(0.01, o.naped), KURSOR.gr * u, BARWA_KOLA.warp); }
      } else for (let i = 0; i < ile; i++) grupa(g, V.pier[i], (i ? KURSOR.r2 : KURSOR.r) * u, (i ? KURSOR.gr2 : KURSOR.gr) * u * (1 - (1 - KURSOR.cienki) * zwezenie), u, o.poza);
      krzyz(g, u, o.zimny || o.poza ? BARWA_KOLA.szara : BARWA_KOLA.krzyz);
      if (o.namierzanie) klamry(g, (ile > 1 ? KURSOR.r2 : KURSOR.r) * u + 9 * u, u);
      g.restore();
    }
  };
  return O;
}

/** Krzyżyk z jednym pełnym pierścieniem w tym samym stylu (superbronie). `postep` 0…1 — wypełnienie zgodnie z zegarem, `cienki` — nie doleci. */
export function kursorPelny(g, x, y, u, barwa, postep = 1, cienki = false) {
  const r = KURSOR.r * u, gr = KURSOR.gr * u * (cienki ? KURSOR.cienki : 1);
  g.save(); g.translate(x, y); g.lineCap = 'butt'; g.globalAlpha = 1;
  krag(g, r, gr + 3 * u, TLO); krag(g, r, gr, TOR); if (postep > 0) luk(g, r, GORA, GORA + TAU * Math.min(1, postep), gr, barwa);
  krzyz(g, u, cienki ? BARWA_KOLA.szara : BARWA_KOLA.krzyz); g.restore();
}

function luk(g, r, a0, a1, gr, barwa) { g.beginPath(); g.arc(0, 0, r, a0, a1); g.lineWidth = gr; g.strokeStyle = barwa; g.stroke(); }
const krag = (g, r, gr, barwa) => luk(g, r, 0, TAU, gr, barwa);

/** Pierścień jednej grupy broni. */
function grupa(g, P, r, gr, u, poza) {
  const n = P.n; if (!n) return;
  krag(g, r, gr + 3 * u, TLO);
  const krok = TAU / n, przerwa = Math.min(krok * 0.3, 3.2 * u / r);
  for (let i = 0; i < n; i++) {
    const a0 = GORA + i * krok + przerwa / 2, a1 = a0 + krok - przerwa, s = P.stan[i], p = P.postep[i];
    if (s === WIEZA.ZNISZCZONA || s === WIEZA.PUSTA) { luk(g, r, a0, a1, gr, PUSTY); continue; }
    if (s === WIEZA.POZA_LUKIEM) { luk(g, r, a0, a1, Math.min(gr, 1.5 * u), BARWA_KOLA.szara); continue; }
    // broń, która ładuje się ułamek sekundy, tylko przygasa: napełnianie by migotało
    if (s === WIEZA.GOTOWA || s === WIEZA.OBROT || (s === WIEZA.PRZELADOWANIE && P.szybka)) { luk(g, r, a0, a1, gr, poza ? BARWA_KOLA.szara : s === WIEZA.GOTOWA ? BARWA_KOLA.gotowa : BARWA_KOLA.obrot); continue; }
    luk(g, r, a0, a1, gr, TOR);
    if (p > 0.002) luk(g, r, a0, a0 + (a1 - a0) * p, gr, s === WIEZA.LADUNEK ? BARWA_KOLA.ladunek : s === WIEZA.BRAK_MOCY ? BARWA_KOLA.moc : BARWA_KOLA.laduje);
  }
}

function krzyz(g, u, barwa) {
  const a = 4 * u, e = 11 * u;
  g.beginPath(); g.moveTo(-e, 0); g.lineTo(-a, 0); g.moveTo(a, 0); g.lineTo(e, 0); g.moveTo(0, -e); g.lineTo(0, -a); g.moveTo(0, a); g.lineTo(0, e);
  g.lineWidth = 4.4 * u; g.strokeStyle = 'rgba(6,8,12,.8)'; g.stroke(); g.lineWidth = 1.7 * u; g.strokeStyle = barwa; g.stroke();
}
/** Wskazywanie celów: cztery proste narożniki wokół pierścienia. */
function klamry(g, r, u) {
  const e = 9 * u; g.beginPath();
  for (let i = 0; i < 4; i++) { const x = i & 1 ? r : -r, y = i & 2 ? r : -r, a = i & 1 ? -e : e, b = i & 2 ? -e : e; g.moveTo(x + a, y); g.lineTo(x, y); g.lineTo(x, y + b); }
  g.lineJoin = 'miter'; g.lineWidth = 5 * u; g.strokeStyle = 'rgba(6,8,12,.8)'; g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = BARWA_KOLA.krzyz; g.stroke();
}
