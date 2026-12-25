// ZŁOMIARZE — PANELE (mapa, wezwania, uzbrojenie): kilka blach zespawanych w jedną ścianę, w niej okna bursztynowego szkła. Jedna ściana = jedna kanwa.
import { B, FARBA, POCHODZENIE, blacha, klawisz, maluj, pasy, spaw, szklo, wytnij } from './zlomiarze-blacha.js';
import { MONO } from './zlomiarze-znaki.js';

export const cssPanele = `
.panel{position:absolute}
.panel>canvas.sciana{position:absolute;pointer-events:none}
.panel .t{position:absolute;line-height:0;white-space:nowrap}
.kl2{display:inline-grid;place-items:center;background:#12100d;color:${B.farba};clip-path:polygon(4% 3%,97% 0,100% 95%,60% 98%,1% 100%);line-height:0}
.glowny{position:absolute;display:flex;align-items:center;justify-content:center;gap:calc(16*var(--u));color:#15110c;transition:filter .15s,transform .15s}
.glowny canvas{position:absolute;pointer-events:none}
.glowny>*{position:relative}.glowny>canvas{position:absolute}
.glowny .kl2{height:calc(38*var(--u));padding:0 calc(13*var(--u));font-size:calc(14*var(--u))}
.glowny .nap{line-height:0;font-size:calc(27*var(--u))}
.glowny:hover{filter:brightness(1.12)}
.glowny:active{transform:translateY(calc(2*var(--u)))}
.glowny.nie{color:#15110c;cursor:default}.glowny.nie:hover{filter:none}.glowny.nie:active{transform:none}.glowny.nie .kl2{background:none;color:#15110c;box-shadow:inset 0 0 0 calc(2*var(--u)) #15110c;clip-path:none}
.szk{position:absolute;color:${B.bursztyn};font:calc(15*var(--u))/1.35 ${MONO}}
/* ścieg w DOM: ta sama ściegowa kreska co na kanwie, długość z --v (0…1) */
.scieg{display:block;position:relative;height:calc(9*var(--u));background:radial-gradient(ellipse,#96785c57 0 28%,#0000 30%) 0 50%/calc(4.3*var(--u)) calc(9*var(--u)),${B.sadza};border-radius:calc(2*var(--u))}
.scieg i{position:absolute;left:calc(1*var(--u));top:calc(2*var(--u));bottom:calc(2*var(--u));width:calc(var(--v)*(100% - 2*var(--u)));background:linear-gradient(90deg,#0000 0 78%,#3c1a0480 78%) 0 0/calc(4*var(--u)) 100%,var(--b,#f3e8d2);transition:width .2s}
.scieg.goracy i{background:linear-gradient(90deg,#0000 0 78%,#3c1a0480 78%) 0 0/calc(4*var(--u)) 100%,linear-gradient(90deg,#c98532,#e8701c calc(100% - 46*var(--u)),#ffb23c calc(100% - 14*var(--u)),#fff3d0);box-shadow:calc(3*var(--u)) 0 calc(9*var(--u)) calc(-2*var(--u)) #ff9a3c}
.malo{font-size:calc(13*var(--u))}
.cicho{color:${B.bursztynCichy}}
.przycisk{color:${B.krem};transition:color .15s}.przycisk:hover{color:#fff}
.maly{display:flex;align-items:center;gap:calc(8*var(--u));font-size:calc(12*var(--u))}
.maly .kl2{width:calc(27*var(--u));height:calc(27*var(--u));font-size:calc(16*var(--u));transition:background .15s,color .15s}
.maly:hover .kl2{background:${B.farba};color:#12100d}
.glowny.praca .kl2{display:none}
`;

/**
 * Ściana z blach. `kawalki`: [{ rodzaj, P: [[x, y, cięta]…] w u, ziarno, ozdoba(g, u), nity, skala, przygas }], `spawy`: [[x0, y0, x1, y1]…] w u, `okna`: [[x, y, w, h]…] w u.
 */
export function sciana(P, c, w, h, kawalki, { spawy = [], okna = [], lampa = null } = {}) {
  const u = P.u, m = 10 * u, g = P.plotno(c, w * u + 2 * m, h * u + 2 * m); c.style.left = c.style.top = `${-m}px`; g.translate(m, m);
  for (const k of kawalki) { const q = k.P.map(([x, y, t]) => [x * u, y * u, t]), xs = q.map((a) => a[0]), ys = q.map((a) => a[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys); blacha(g, wytnij(q, u, k.ziarno), x0 - 3 * u, y0 - 3 * u, x1 - x0 + 6 * u, y1 - y0 + 6 * u, { u, rodzaj: k.rodzaj, ziarno: k.ziarno, nity: (k.nity || []).map((y) => y * u), skala: k.skala || 1, zuzycie: k.zuzycie ?? 1, przygas: k.przygas || 0, ozdoba: k.ozdoba ? (z) => k.ozdoba(z, u) : null }); }
  if (lampa) { const [x, y, r, a] = lampa, q = g.createRadialGradient(x * u, y * u, 0, x * u, y * u, r * u); q.addColorStop(0, `rgba(255,196,120,${a})`); q.addColorStop(1, 'rgba(255,170,80,0)'); g.save(); g.globalCompositeOperation = 'soft-light'; g.fillStyle = q; g.fillRect(0, 0, w * u, h * u); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .22; g.fillRect(0, 0, w * u, h * u); g.restore(); }
  for (const [a, b, d, e] of spawy) spaw(g, [[a * u, b * u], [d * u, e * u]], { u, gr: 6.5, barwa: '#7d6c5b', obwodka: 1.6 });
  for (const [a, b, d, e] of okna) szklo(g, a * u, b * u, d * u, e * u, u, { r: 6 });
  return g;
}
/** Cichy przycisk na blasze: klawisz w czarnej łacie i nazwa farbą. */
export const maly = (kl, napis, atr, styl) => `<button class="t przycisk maly" ${atr} style="${styl}"><span class="kl2">${klawisz(kl, 16)}</span>${maluj(napis, { h: 12 })}</button>`;
/** Główny przycisk ekranu: jedna żółta blacha z dźwigu, na niej czarna farba. `napis` i klawisz zmieniasz przez `ustaw`. */
export function glowny(P, el, { klawisz: kl = 'Enter', akcja, rodzaj = 'dzwig' }) {
  const b = el.ownerDocument.createElement('button'); b.className = 'glowny'; b.dataset.a = akcja; b.innerHTML = `<canvas></canvas><canvas></canvas><span class="nap"></span>${kl ? `<span class="kl2">${maluj(kl, { h: 14 })}</span>` : ''}`; el.append(b);
  const [tlo, sc] = b.querySelectorAll('canvas'), nap = b.querySelector('.nap'); let byl = '', W = 0, H = 0, U = 1, martwy = false;
  /** Bez działania zostaje naga, przygaszona stal: żółta farba znaczy „można”. */
  const plyta = () => { const u = U, m = 8 * u, R = martwy ? 'stal' : rodzaj, g = P.plotno(tlo, W + 2 * m, H + 2 * m); g.translate(m, m); blacha(g, wytnij([[0, 5 * u, 1], [W * .7, 0, 1], [W, 7 * u], [W, H], [0, H]], u, 41), 0, 0, W, H, { rodzaj: R, ziarno: 17, u, nity: [H - 7 * u], przygas: martwy ? .42 : 0, ozdoba: (q) => { if (R !== 'dzwig') { if (!martwy) POCHODZENIE[R](q, 0, 0, W, H, u); return; } pasy(q, 0, 0, 20 * u, H, u, { krok: 13 }); pasy(q, W - 20 * u, 0, 20 * u, H, u, { krok: 13 }); } }); };
  return {
    el: b,
    /** Miejsce w panelu [u]. */
    postaw(x, y, w, h) { const u = U = P.u, m = 8 * u; W = w * u; H = h * u; Object.assign(b.style, { left: `${x * u}px`, top: `${y * u}px`, width: `${W}px`, height: `${H}px` }); tlo.style.left = tlo.style.top = sc.style.left = sc.style.top = `${-m}px`; plyta(); },
    ustaw(t, { h = 27, nie = false } = {}) { const k = `${t}|${h}`; if (k !== byl) { byl = k; nap.style.fontSize = `calc(${h}*var(--u))`; nap.innerHTML = maluj(t, { styl: FARBA, h }); b.setAttribute('aria-label', t); } if (nie !== martwy) { martwy = nie; b.classList.toggle('nie', nie); b.setAttribute('aria-disabled', nie); if (W) plyta(); } },
    /** Ścieg postępu na górnej krawędzi (0…1) albo spoczynkowy. */
    sciegi(v, zar) { const u = U, m = 8 * u, g = P.plotno(sc, W + 2 * m, 30 * u); g.translate(m, m); if (martwy) spaw(g, [[0, 5 * u], [W * .7, 0], [W, 7 * u]], { u, gr: 7, barwa: '#5b534b', obwodka: 1.8 }); else spaw(g, [[0, 5 * u], [W * .7, 0], [W, 7 * u]], { u, postep: v, gr: 8, zar }); }
  };
}
export { MONO };
