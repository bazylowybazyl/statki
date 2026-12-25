// TERRA NOVA — „porcelana i cienka linia”. Jeden wielki łuk niesie wszystkie ekrany: w walce jest cienką wstęgą nad obrazem gry,
// w mapie i wezwaniach podnosi się i wypełnia jasną porcelaną, a w doku staje pionowo i jest krawędzią kolumny z bronią. Złota nitka jest tylko tam, gdzie gracz ma coś w ręce.
import { Luk, B } from './terra-nova-rysik.js';
import { walka, SZCZYT, GR } from './terra-nova-walka.js';
import { mapa, SZCZYT_MAPY } from './terra-nova-mapa.js';
import { wezwania, uzbrojenie, cssArkuszy, SZCZYT_WEZWAN } from './terra-nova-arkusze.js';

const px = (n) => `calc(${n}*var(--u))`, f = (n) => `max(10.5px,calc(${n}*var(--u)))`;
const css = `
.korzen{color:${B.tusz};font:500 ${f(14)}/1.35 "Segoe UI Variable Text","Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
canvas{position:absolute;left:0;top:0;pointer-events:none}
.kroj{pointer-events:none}
.cien{position:absolute;left:0;right:0;bottom:0;opacity:0;pointer-events:none;height:${px(470)};background:linear-gradient(to top,rgba(5,14,26,.8),rgba(5,14,26,.68) 66%,transparent)}
.e-walka{cursor:none}
.e-mapa{cursor:grab}
.niebo{opacity:0}
button{cursor:pointer;outline:none}
i{font-style:normal}
em{font-style:normal}
.pulpit{position:absolute;inset:0;visibility:hidden}.e-walka .pulpit{visibility:visible}
.miejsce,.cichy{position:absolute;left:0;top:0;transform-origin:0 0}
.radar{position:absolute;cursor:crosshair}

/* arkusz porcelany: wspólne części */
.ark{position:absolute;inset:0;opacity:0;visibility:hidden;pointer-events:none}
.ark button,.ark .zywe{pointer-events:auto}
.wroc{position:absolute;right:calc(var(--x0) + ${px(30)});bottom:${px(20)};font-size:${f(13.5)};color:${B.tusz2};transition:color .15s}
.wroc:hover{color:${B.tusz}}
.ark i{display:inline-block;font-weight:700;font-size:${f(12.5)};line-height:1;padding:${px(4.5)} ${px(8)};border:max(1px,${px(1.3)}) solid currentColor;border-radius:${px(20)};color:${B.tusz};margin-right:${px(8)}}
.glowny{position:relative;display:flex;align-items:center;justify-content:center;gap:${px(16)};height:${px(58)};padding:0 ${px(20)} 0 ${px(34)};border-radius:${px(40)};background:linear-gradient(#ffc566,#f5a936);color:${B.tusz};overflow:hidden;box-shadow:0 ${px(1)} 0 #fff inset,0 ${px(3)} ${px(14)} rgba(160,100,10,.28);transition:filter .16s,scale .16s,background .2s}
.glowny:hover{filter:brightness(1.05);scale:1.015}.glowny:active{scale:.985}
.glowny .nap{font-size:${px(19)};line-height:1;position:relative;display:flex}
.ark .glowny i{margin:0;position:relative;border-color:rgba(13,34,54,.5)}
.glowny s{position:absolute;inset:0;transform-origin:0 0;transform:scaleX(0);background:${B.zloto}}
.glowny[disabled],.glowny.nic{background:#ddd0b5;box-shadow:none;color:${B.tusz2};cursor:default}
.glowny.trwa{background:#e6d9bd;box-shadow:0 0 0 max(1px,${px(1.6)}) ${B.zloto2} inset}

/* mapa: cele na podziałce łuku, karta wybranego pod szczytem */
.cel{position:absolute;left:0;top:0;transform-origin:0 0;text-align:center;padding:${px(6)} 0 ${px(8)};line-height:1.25;color:${B.tusz};white-space:nowrap}
.cel b{display:block;font-weight:600;font-size:${f(14)}}
.cel span{display:block;font-size:${f(12.5)};color:${B.tusz2};font-variant-numeric:tabular-nums}
.cel b{transition:color .15s}.cel:hover b{color:${B.zlotoTusz}}
.cel[aria-pressed=true] b{font-weight:750;color:${B.zlotoTusz}}
.karta{position:absolute;left:50%;bottom:${px(24)};width:${px(760)};margin-left:${px(-380)};display:flex;flex-direction:column;align-items:center;pointer-events:none}
.tyt{display:flex;align-items:center;justify-content:center;width:100%}
.tyt h2{margin:0;font-size:${px(35)};line-height:1;min-width:${px(380)};text-align:center;font-weight:400;padding:${px(9)} ${px(24)} ${px(4)}}
.krok{padding:${px(8)};display:flex;align-items:center;gap:${px(9)}}.krok u{text-decoration:none;font-size:${f(26)};line-height:.7;margin-top:${px(-4)};color:${B.tusz2}}.krok i{margin:0!important;transition:background .15s,color .15s}.krok:hover i{background:${B.tusz};color:${B.papier}}
.opis{margin:${px(6)} 0 ${px(13)};font-size:${f(14.5)};color:${B.tusz};white-space:nowrap}
.opis strong{font-weight:700;font-variant-numeric:tabular-nums}
.leg{position:absolute;left:calc(var(--x0) + ${px(34)});bottom:${px(22)};display:flex;align-items:center;gap:${px(16)};font-size:${f(13)};color:${B.tusz}}.leg b{font-weight:650}.leg span{display:flex;align-items:center;gap:${px(5)}}.leg svg{width:${px(17)};height:${px(17)}}
.opis em::before{content:'';display:inline-block;width:${px(4)};height:${px(4)};border-radius:9px;background:${B.zloto2};margin:0 ${px(12)};vertical-align:middle}
.mapa .glowny{min-width:${px(330)}}
${cssArkuszy(px, f)}`;
const SZCZYTY = { walka: SZCZYT, mapa: SZCZYT_MAPY, wezwania: SZCZYT_WEZWAN, uzbrojenie: -60, oznaczenia: -40 };

export default {
  id: 'terra-nova', nazwa: 'Terra Nova', css,
  zbuduj({ korzen, S, P }) {
    korzen.innerHTML = '<div class="cien"></div><canvas class="scena"></canvas><canvas class="niebo"></canvas><div class="dok"></div><canvas class="luk"></canvas><canvas class="kolumna"></canvas>';
    const L = new Luk().ustaw(P), $ = (s) => korzen.querySelector(s), scena = $('.scena'), niebo = $('.niebo'), luk = $('.luk'), kol = $('canvas.kolumna'), K = { korzen, S, P, L }, W = walka(K), MP = mapa(K), WZ = wezwania(K), UZ = uzbrojenie(K); korzen.append(luk, kol); for (const d of [WZ.dom, UZ.dom, MP.dom]) korzen.append(d); P.radar.kolko(-1);
    let kr = SZCZYTY[S.ekran], ark = ['mapa', 'wezwania'].includes(S.ekran) ? 1 : 0, bok = S.ekran === 'uzbrojenie' ? 1 : 0, ekran = null; P.krLuku = kr * P.u;
    // przejścia liczy klatka, nie CSS: stoją razem z zegarem pokazu i nie zostają w połowie, gdy karta jest w tle. Stare gaśnie szybciej, niż wchodzi nowe.
    const warstwy = [[$('.cien'), ['oznaczenia']], [niebo, ['mapa']], [$('.dok'), ['uzbrojenie']], [MP.dom, ['mapa'], 26], [WZ.dom, ['wezwania'], 26], [UZ.dom, ['uzbrojenie'], 0]].map(([el, gdy, dol = 0]) => ({ el, gdy, dol, v: gdy.includes(S.ekran) ? 1 : 0, bylo: -1 }));
    const przejscia = (dt) => { for (const w of warstwy) { const c = w.gdy.includes(ekran) ? 1 : 0; w.v += (c - w.v) * (1 - Math.exp(-dt * (c ? 13 : 34))); if (Math.abs(c - w.v) < .004) w.v = c; if (w.v === w.bylo) continue; w.bylo = w.v; w.el.style.opacity = w.v.toFixed(3); w.el.style.visibility = w.v ? 'visible' : 'hidden'; if (w.dol) w.el.style.translate = w.v === 1 ? 'none' : `0 ${((1 - w.v) * w.dol * L.u).toFixed(2)}px`; } };
    korzen.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (b) { const [a, ...r] = b.dataset.a.split('|'); S.akcja(a, ...r.map((v) => (v !== '' && a !== 'bron' && !Number.isNaN(+v) ? +v : v))); return; }
      if (S.ekran === 'walka' && !e.target.closest('.radar')) { const p = P.punkt(e), k = W.trafiony(p.x, p.y); if (k) S.akcja('cel', k.nr); else S.akcja('strzal'); }
    });
    return {
      odswiez() {
        L.ustaw(P); if (ekran !== S.ekran) { ekran = S.ekran; korzen.className = `korzen e-${ekran}`; korzen.style.cursor = ''; if (ekran === 'mapa') MP.wejdz(); }
        W.ustaw(); if (ekran === 'mapa') MP.odswiez(); else if (ekran === 'wezwania') WZ.odswiez(); else if (ekran === 'uzbrojenie') UZ.odswiez();
      },
      klatka(dt) {
        // `resize` strony przychodzi dopiero z następną narysowaną klatką (karta w tle potrafi go nie dostać), więc plansza o starym rozmiarze sama się domierza
        if (!P.o.wirtualna && (Math.abs(P.el.clientWidth - P.W) > 1 || Math.abs(P.el.clientHeight - P.H) > 1)) P.zmianaRozmiaru();
        L.ustaw(P); const e = 1 - Math.exp(-dt * 13), jasny = ekran === 'mapa' || ekran === 'wezwania', wDoku = ekran === 'uzbrojenie'; kr += (SZCZYTY[ekran] - kr) * e; ark += ((jasny ? 1 : 0) - ark) * e; bok += ((wDoku ? 1 : 0) - bok) * e; P.krLuku = kr * L.u; przejscia(dt);
        if (ekran === 'mapa' || warstwy[1].v) { MP.krok(dt); MP.rysuj(P.plotno(niebo, P.W, P.H)); }
        const g = P.plotno(scena, P.W, P.H); if (ekran !== 'mapa' && !wDoku) { if (ekran === 'walka') L.cien(g, SZCZYT * L.u, 1 - ark); W.skan(g); W.znaki(g); if (ekran === 'walka') W.celownik(g); else if (ekran === 'wezwania') { WZ.krok(); WZ.zapowiedz(g); } else W.wzornik(g); }
        const h = Math.max(1, Math.ceil((kr + 100) * L.u)), q = P.plotno(luk, P.W, h); luk.style.top = `${P.H - h}px`; q.translate(0, h - P.H);
        if (ekran === 'walka') { if (ark > .01) L.wstega(q, kr * L.u, GR * L.u, ark); W.pulpit(q, dt); } else if (kr > -20) { L.wstega(q, kr * L.u, GR * L.u, ark); if (ekran === 'mapa') MP.podzialka(q, kr * L.u); }
        const wid = bok > .004, od = Math.floor(L.k.lewa - 60 * L.u); kol.style.display = wid ? '' : 'none'; if (wid) { const w = P.plotno(kol, Math.min(P.W, L.k.prawa + 60 * L.u) - od, P.H), dx = (1 - bok) * 70 * L.u; kol.style.left = `${od}px`; w.translate(dx - od, 0); w.globalAlpha = Math.min(1, bok + .004); L.kolumna(w, GR * L.u); if (wDoku) { UZ.krok(); UZ.podzialka(w); } UZ.wysun(dx); }
      }
    };
  }
};
