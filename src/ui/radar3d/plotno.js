// ============================================================
// RADAR 3D KOKPITU — PŁÓTNO W SZYBIE WIEŻYCZKI (DOM): element na środku dołu ekranu, rozmiar 1:1 z pikselami, mysz.
//
// Płótno leży dokładnie na szybie (`SZYBA`, `wejscie.js`); ścięte rogi przycina `clip-path`, który obowiązuje też mysz — obok
// szyby kliknięcie należy do gry (strzał, namiar). OSTROŚĆ: tyle pikseli, ile zajmuje na ekranie, i brzeg na całym pikselu.
// MYSZ: klik = wybór kontaktu (namiar), kółko = zasięg. Rączka znaczy „klik namierzy” (`we.doNamierzenia`), więc nad samą
// maszyną albo częścią okrętu zostaje zwykły kursor.
// ============================================================
import { SZYBA, zPunktu } from './wejscie.js';
import { pismo } from './dysk.js';

/** Promień wskazywania myszą [jednostki pasa]. */
const PROMIEN_WSKAZANIA = 11;
const proc = (v) => `${(v * 100).toFixed(3)}%`;
const x = (v) => proc(0.5 + v / SZYBA.szer), y = (v) => proc(v / SZYBA.wys);
const CIECIE = `polygon(${x(-SZYBA.gora)} 0,${x(SZYBA.gora)} 0,${x(SZYBA.zlam)} ${y(SZYBA.yZlamu)},${x(SZYBA.dol)} 100%,${x(-SZYBA.dol)} 100%,${x(-SZYBA.zlam)} ${y(SZYBA.yZlamu)})`;

/** rodzic — element interfejsu, widok — `RadarKokpitu`, haki — { wybierz(slad), zasieg(kierunek) }. */
export function utworzPlotnoRadaru(rodzic, widok, haki) {
  const el = document.createElement('canvas');
  el.id = 'radar3d';
  el.setAttribute('aria-label', 'Radar');
  Object.assign(el.style, { position: 'absolute', clipPath: CIECIE, pointerEvents: 'auto', touchAction: 'none', cursor: 'default' });
  rodzic.appendChild(el);
  const ctx = el.getContext('2d'), miary = new Map(), punkt = { x: 0, y: 0 };
  let nad = false, font = '', s0 = 0, d0 = 0, x0 = 0, y0 = 0;
  /** Szerokość napisu [px], pamiętana — zapas miejsca na napisy liczy się w każdej klatce. */
  widok.we.kadr.mierz = (tekst) => {
    let w = miary.get(tekst);
    if (w === undefined) { if (miary.size > 600) miary.clear(); const f = ctx.font; ctx.font = font; w = ctx.measureText(tekst).width; ctx.font = f; miary.set(tekst, w); }
    return w;
  };

  /** Miejsce: środek dolnej krawędzi szyby (sx, sy) [px CSS], skala wieżyczki i gęstość ekranu (porównanie liczb — tanie w klatce). */
  function rozmiar(sx, sy, s, d) {
    if (s === s0 && d === d0 && sx === x0 && sy === y0) return;
    const inny = s !== s0 || d !== d0; s0 = s; d0 = d; x0 = sx; y0 = sy;
    el.style.left = `${Math.round((sx - SZYBA.szer / 2 * s) * d) / d}px`; el.style.top = `${Math.round((sy - SZYBA.wys * s) * d) / d}px`;
    if (!inny) return;
    const bw = Math.max(8, Math.round(SZYBA.szer * s * d)), bh = Math.max(8, Math.round(SZYBA.wys * s * d));
    if (el.width !== bw || el.height !== bh) { el.width = bw; el.height = bh; }
    el.style.width = `${bw / d}px`; el.style.height = `${bh / d}px`;
    widok.ustawKadr(bw, bh, d);
    font = pismo(widok.we.kadr.czcionka); miary.clear();
  }

  /** Piksel płótna pod punktem okna. */
  function pod(cx, cy) {
    const r = el.getBoundingClientRect();
    punkt.x = (cx - r.left) * el.width / Math.max(1, r.width); punkt.y = (cy - r.top) * el.height / Math.max(1, r.height);
    return punkt;
  }
  const promien = () => PROMIEN_WSKAZANIA * widok.we.kadr.u / SZYBA.u;
  function kursor(slad) { const v = !!slad && widok.we.doNamierzenia(slad); if (v !== nad) { nad = v; el.style.cursor = v ? 'pointer' : 'default'; } }

  el.addEventListener('click', (e) => { const p = pod(e.clientX, e.clientY); haki.wybierz(widok.pick(p.x, p.y, promien())); });
  el.addEventListener('wheel', (e) => { e.preventDefault(); haki.zasieg(e.deltaY > 0 ? 1 : -1); }, { passive: false });
  el.addEventListener('pointermove', (e) => { const p = pod(e.clientX, e.clientY); widok.setHover(p.x, p.y); kursor(widok.pick(p.x, p.y, promien())); }, { passive: true });
  el.addEventListener('pointerleave', () => { widok.setHover(null, null); kursor(null); }, { passive: true });

  return {
    el, ctx, rozmiar,
    /** Punkt okna → miejsce w świecie gry ({ x, y }) albo null poza dyskiem (upuszczenie okrętu na radar). */
    naSwiat(cx, cy, out = { x: 0, y: 0 }) { const p = pod(cx, cy); return zPunktu(widok.we, p.x, p.y, out); }
  };
}
