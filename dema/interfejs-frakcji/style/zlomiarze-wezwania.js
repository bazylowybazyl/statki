// ZŁOMIARZE — WEZWANIA: tablica przywołań przy prawej krawędzi, każdy okręt na własnej blasze. Po lewej to, co już leci albo jest. Środek ekranu wolny:
// w kadrze widać miejsca, w których wezwane okręty wyjdą ze skoku.
import { OKRETY, obraz } from '../dane.js';
import { B, FARBA, POCHODZENIE, blacha, luk, maluj, pasy, pisz, spaw, wytnij } from './zlomiarze-blacha.js';
import { MONO } from './zlomiarze-znaki.js';
import { glowny, maly, sciana } from './zlomiarze-panele.js';
import { oznakuj, podMysza } from './zlomiarze-walka.js';

// Blacha mówi, z czego zrobiono kartę, nigdy co gracz wybrał: wszystkie płyty są przygaszone i żadna nie jest żółta. „Wybrane” to zawsze to samo:
// żółty ścieg spawu dookoła karty i żółte pole liczby. Drugie pole: tusz napisów na tej płycie.
const BLACHA = [['czarna', 0, '#f3e8d2'], ['mars', .42, '#f7eedc'], ['stal', .06, '#100c08'], ['morski', .4, '#f7eedc'], ['biala', .14, '#100c08']], PUNKTY = [['przy-mnie', 'Przy mnie'], ['skrzydlo', 'Skrzydło'], ['pod-kursorem', 'Pod kursor']], ROZKAZY = ['eskorta', 'atak', 'powrót'];
const RZAD = 114, KW = 428, KH = RZAD - 10, SZER = 452, LEWY = 344;
export const cssWezwania = `

.panel .got{left:calc(236*var(--u));width:calc(84*var(--u));top:calc(18*var(--u));font:calc(14*var(--u))/calc(34*var(--u)) ${MONO};color:${B.bursztyn};text-align:center}
.kart{position:absolute;left:calc(12*var(--u));width:calc(${KW}*var(--u));height:calc(${KH}*var(--u));color:var(--t)}
.kart>canvas{position:absolute;pointer-events:none;transition:filter .16s}
.kart:hover>canvas.pl{filter:brightness(1.16)}
.kart.brak>canvas.pl{filter:grayscale(.6) brightness(.42)}.kart.brak .ts{filter:grayscale(.6) brightness(.6)}.kart.brak img{filter:grayscale(.9) brightness(.7)}.kart.brak{--t:#a89a86!important}
.kart .bierz{position:absolute;inset:0}
.kart img{position:absolute;left:calc(9*var(--u));top:calc(9*var(--u));width:calc(134*var(--u));height:calc(86*var(--u));object-fit:contain;filter:brightness(1.35) drop-shadow(0 0 calc(2*var(--u)) #0009) drop-shadow(calc(4*var(--u)) calc(5*var(--u)) calc(2*var(--u)) #0008);transition:filter .16s}
.kart .im{position:absolute;left:calc(154*var(--u));top:calc(16*var(--u));font-size:calc(19*var(--u));line-height:0}
.kart .kla{position:absolute;left:calc(154*var(--u));top:calc(43*var(--u));font:calc(13*var(--u))/1 ${MONO};white-space:nowrap}
.kart .ts{position:absolute;left:calc(150*var(--u));top:calc(59*var(--u));font-size:calc(14*var(--u))}
.krok{position:absolute;right:calc(11*var(--u));top:calc(12*var(--u));display:flex;align-items:center}
.krok button{width:calc(34*var(--u));height:calc(38*var(--u));background:#12100d;color:${B.farba};display:grid;place-items:center;transition:background .15s,color .15s}
.krok button:first-child{clip-path:polygon(6% 4%,100% 0,100% 100%,0 96%)}.krok button:last-child{clip-path:polygon(0 0,97% 5%,100% 100%,0 96%)}
.krok button:hover{background:${B.farba};color:#12100d}
.krok button.nie{color:#5d5245;background:#1a1714;cursor:default}
.krok button svg{width:calc(16*var(--u));height:calc(16*var(--u))}
.krok output{width:calc(44*var(--u));height:calc(42*var(--u));display:grid;place-items:center;background:repeating-linear-gradient(#0000 0 calc(1.8*var(--u)),#0004 calc(1.8*var(--u)) calc(3*var(--u))),radial-gradient(ellipse,#3a2306,#170e04 80%);box-shadow:0 0 0 calc(2*var(--u)) #090604;color:${B.bursztynCichy};font:700 calc(26*var(--u))/1 ${MONO};border-radius:calc(3*var(--u));z-index:1;transition:background .16s,color .16s}
.kart.jest .krok output{color:#1a0f02;background:radial-gradient(ellipse at 50% 40%,#ffc65a,#ffab22 85%)}
.kart .ile{position:absolute;left:calc(154*var(--u));right:calc(14*var(--u));top:calc(83*var(--u));display:flex;justify-content:space-between;font:calc(13.5*var(--u))/1 ${MONO};pointer-events:none}
.punkty{position:absolute;left:calc(14*var(--u));display:flex;gap:calc(8*var(--u))}
.punkty button{width:calc(136*var(--u));height:calc(88*var(--u));color:${B.bursztyn};background:repeating-linear-gradient(#0000 0 calc(1.8*var(--u)),#0004 calc(1.8*var(--u)) calc(3*var(--u))),radial-gradient(ellipse,#2c1a05,#130b03 80%);box-shadow:0 0 0 calc(2.5*var(--u)) #090604;border-radius:calc(5*var(--u));position:relative;transition:background .16s,color .16s}
.punkty button:hover{color:#ffd27a}
.punkty button.jest{color:#1a0f02;background:radial-gradient(ellipse at 50% 40%,#ffc65a,#ffab22 85%)}
.punkty svg.rys{position:absolute;left:50%;top:calc(6*var(--u));height:calc(52*var(--u));transform:translateX(-50%);overflow:visible}
.punkty .t{left:0;right:0;text-align:center;top:calc(65*var(--u));font-size:calc(12*var(--u))}
.wiersze{position:absolute;left:calc(14*var(--u));width:calc(${LEWY - 28}*var(--u))}
.leciok,.skr{position:absolute;left:0;right:0;font:calc(14*var(--u))/1 ${MONO};color:${B.bursztyn}}
.leciok{height:calc(40*var(--u));padding:calc(6*var(--u)) calc(12*var(--u)) 0}.leciok div{display:flex;justify-content:space-between;margin-bottom:calc(5*var(--u))}
.skr{height:calc(72*var(--u))}
.skr img{position:absolute;left:calc(9*var(--u));top:calc(10*var(--u));width:calc(88*var(--u));height:calc(52*var(--u));object-fit:contain;filter:brightness(1.5)}
.skr b{position:absolute;left:calc(108*var(--u));top:calc(12*var(--u));font-weight:400;font-size:calc(15*var(--u))}
.skr .scieg{position:absolute;left:calc(196*var(--u));right:calc(12*var(--u))}
.skr .roz{position:absolute;left:calc(104*var(--u));top:calc(41*var(--u));display:flex;gap:calc(2*var(--u))}
.skr .roz button{padding:calc(5*var(--u)) calc(6*var(--u));font-size:calc(13*var(--u));color:#c98a2c;border-radius:calc(2*var(--u));transition:background .15s,color .15s}
.skr .roz button:hover{color:#ffd27a}.skr .roz button.jest{background:${B.bursztyn};color:#1a0f02}
.odw{position:absolute;right:calc(18*var(--u));font-size:calc(11*var(--u));line-height:0;color:${B.farba}}.odw:hover{color:#ffe08a}
`;
const zn = (k) => `<svg viewBox="0 0 18 18" fill="currentColor"><rect x="1" y="7" width="16" height="4"/>${k > 0 ? '<path d="M7 1h4v6H7zM7 11h4v6H7z"/>' : ''}</svg>`;
const ja = (x, y) => `<path d="M${x} ${y - 9}l6.5 15-6.5-3.6-6.5 3.6z" fill="currentColor"/>`, on = (x, y) => `<g fill="none" stroke="currentColor" stroke-width="2.8"><path d="M${x + 2} ${y - 6.4}a6.6 6.6 0 0 1 0 12.8M${x - 2} ${y - 6.4}a6.6 6.6 0 0 0 0 12.8"/></g>`;
const GORA = 71;
const RYS = { 'przy-mnie': `${on(28, 16)}${ja(60, 30)}${on(92, 16)}${on(60, 52)}`, skrzydlo: `${ja(60, 14)}${on(38, 28)}${on(82, 28)}${on(16, 46)}${on(104, 46)}`, 'pod-kursorem': `${ja(22, 42)}<path d="M34 34 70 20" stroke="currentColor" stroke-width="2.4" stroke-dasharray="6 5"/>${on(92, 14)}<path d="M92 0v7M92 21v7M78 14h7M99 14h7" stroke="currentColor" stroke-width="2.6"/>` };

export function wezwania({ korzen, S, P }) {
  const el = korzen.ownerDocument.createElement('div'); el.className = 'ekran'; korzen.append(el); const Z = S.Z.rezerwa, n = Z.length;
  el.innerHTML = `<canvas class="swiat"></canvas>
   <div class="panel hud tabl"><canvas class="sciana"></canvas><span class="t" style="left:calc(22*var(--u));top:calc(25*var(--u));font-size:calc(21*var(--u));color:#17120d">${maluj('Wezwania', { styl: FARBA, h: 21 })}</span><span class="t got" ></span>
     ${maly('G', 'Zamknij', 'data-a="ekran" data-s="walka"', 'right:calc(15*var(--u));top:calc(21*var(--u))')}
     ${Z.map((r, i) => { const o = OKRETY[r.okret]; return `<div class="kart" style="top:calc(${GORA + i * RZAD}*var(--u));--t:${BLACHA[i % 5][2]}"><canvas class="pl"></canvas><button class="bierz" data-i="${i}" aria-label="${o.nazwa}"><img src="${obraz(`${o.plik}-gora`)}" alt=""><span class="im">${maluj(o.nazwa, { styl: FARBA, h: 19 })}</span><span class="kla">${o.klasa}, ${o.m} m</span><i class="ts">${r.rola}</i></button><canvas class="obw"></canvas><div class="krok"><button data-a="ile" data-n="${i}" data-m="-1" aria-label="mniej">${zn(-1)}</button><output></output><button data-a="ile" data-n="${i}" data-m="1" aria-label="więcej">${zn(1)}</button></div><div class="ile"><span class="z"></span><span>przylot ${r.przylot} s</span></div></div>`; }).join('')}
     <div class="punkty" style="top:calc(${GORA + n * RZAD + 10}*var(--u))">${PUNKTY.map(([id, t]) => `<button data-a="punkt" data-s="${id}"><svg class="rys" viewBox="0 0 120 60">${RYS[id]}</svg><span class="t">${maluj(t, { h: 12 })}</span></button>`).join('')}</div></div>
   <div class="panel hud lewy"><canvas class="sciana"></canvas><div class="wiersze"></div></div>`;
  const $ = (s) => el.querySelector(s), swiat = $('.swiat'), tabl = $('.tabl'), lewy = $('.lewy'), wiersze = $('.wiersze'), karty = [...el.querySelectorAll('.kart')], wez = glowny(P, tabl, { akcja: 'wezwij' }), wsz = glowny(P, tabl, { akcja: 'wezwijWszystkie', klawisz: null, rodzaj: 'stal' }); const G = {}, obrysy = [], obwod = []; let uklad = '', klLewy = '', wysL = 0, postep = [];
  const stan = { nadHud: false, pod: null, cel: null, n: 1 };
  const DOL = GORA + n * RZAD + 10 + 88 + 20, WYS = DOL + 74 + 14 + 46 + 24;

  function uloz() {
    const u = P.u, lewo = P.x0 + 24 * u, prawo = P.W - lewo, y = Math.max(16, (P.H / u - WYS) / 2); Object.assign(G, { u, lewo, prawo, y });
    Object.assign(tabl.style, { left: `${prawo - SZER * u}px`, top: `${y * u}px`, width: `${SZER * u}px`, height: `${WYS * u}px` }); const d = GORA + n * RZAD;
    sciana(P, $('.tabl .sciana'), SZER, WYS, [
      { rodzaj: 'rdza', ziarno: 31, przygas: .2, P: [[4, 50, 0], [SZER - 4, 50, 0], [SZER, WYS - 30, 1], [SZER - 34, WYS, 1], [0, WYS - 6, 1]], nity: [WYS - 11] },
      { rodzaj: 'dzwig', ziarno: 14, P: [[0, 16, 0], [16, 0, 1], [220, 4, 0], [220, 62, 0], [0, 62, 0]], nity: [], ozdoba: (g, z) => pasy(g, 0, 0, 220 * z, 13 * z, z, { krok: 12 }) },
      { rodzaj: 'czarna', ziarno: 8, P: [[222, 8, 1], [SZER - 14, 4, 0], [SZER, 18, 0], [SZER, 62, 0], [222, 62, 0]], nity: [] }
    ], { spawy: [[221, 6, 221, 62], [0, 63, SZER, 63], [4, d + 1, SZER - 4, d + 1]], okna: [[236, 18, 84, 34]], lampa: [200, 0, 560, .6] });
    karty.forEach((k, i) => {
      const c = k.querySelector('.pl'), w = KW * u, h = KH * u, m = 6 * u, g = P.plotno(c, w + 2 * m, h + 2 * m), [R, przygas] = BLACHA[i % 5]; c.style.left = c.style.top = `${-m}px`; g.translate(m, m);
      const ob = [[[0, 9, 0], [10, 0, 0], [KW * .7, 0, 1], [KW, 6, 0], [KW, KH, 1], [0, KH, 0]], [[0, 0, 1], [KW - 16, 0, 0], [KW, 14, 0], [KW, KH, 0], [22, KH, 1], [0, KH - 9, 0]], [[0, 3, 1], [KW * .4, 0, 1], [KW, 5, 0], [KW, KH - 12, 0], [KW - 12, KH, 1], [0, KH, 0]], [[0, 0, 0], [KW, 0, 1], [KW, KH, 0], [KW * .5, KH, 1], [0, KH - 4, 0]], [[12, 0, 0], [KW, 0, 0], [KW, KH, 1], [0, KH, 0], [0, 12, 0]]][i % 5].map(([x, y, t]) => [x * u, y * u, t]); obrysy[i] = ob; obwod[i] = -1;
      blacha(g, wytnij(ob, u, 60 + i), 0, 0, w, h, { rodzaj: R, ziarno: 40 + i, u, przygas, nity: [h - 5 * u], ozdoba: (q) => (R === 'mars' ? POCHODZENIE.mars(q, 0, -8 * u, w, h, u) : R === 'morski' ? (() => { q.fillStyle = '#d9cfbd'; q.fillRect(0, 9 * u, w, 3 * u); })() : R === 'biala' ? (() => { q.fillStyle = B.granat; q.fillRect(0, 3 * u, w, 5 * u); q.fillStyle = '#b98a35'; q.fillRect(0, 10 * u, w, 1.8 * u); })() : R === 'stal' ? POCHODZENIE.stal(q, 0, 0, w, h * .6, u) : 0) });
    });
    wez.postaw(14, DOL, 424, 74); wsz.postaw(14, DOL + 88, 424, 46); klLewy = '';
  }
  /** Ścieg dookoła wybranej karty: rośnie i cofa się, nie wyskakuje. */
  function rysujObwody(dt) {
    const u = G.u; karty.forEach((k, i) => { const cel = S.zaznaczone[i] > 0 ? 1 : 0; let v = obwod[i]; if (v === cel) return; v = v < 0 || !dt ? cel : cel ? Math.min(1, v + dt / .26) : Math.max(0, v - dt / .16); obwod[i] = v; const c = k.querySelector('.obw'), m = 8 * u, g = P.plotno(c, KW * u + 2 * m, KH * u + 2 * m); c.style.left = c.style.top = `${-m}px`; if (v <= 0) return; g.translate(m, m); const o = obrysy[i].map(([x, y]) => [x, y]); spaw(g, [...o, o[0]], { u, postep: v, gr: 8, zar: true }); });
  }
  function odswiez() {
    const kl = `${P.W}|${P.H}|${P.u}`; if (kl !== uklad) { uklad = kl; uloz(); }
    karty.forEach((k, i) => { const m = S.zaznaczone[i], g = S.gotowe[i], o = k.querySelector('output'), [mn, wi] = k.querySelectorAll('.krok button'); k.classList.toggle('jest', m > 0); k.classList.toggle('brak', !g); mn.classList.toggle('nie', !m); wi.classList.toggle('nie', m >= g); if (o.textContent !== String(m)) o.textContent = m; k.querySelector('.z').textContent = g ? `gotowe ${g}` : 'brak gotowych'; });
    $('.got').textContent = `gotowe ${S.gotoweIle}`; for (const b of el.querySelectorAll('.punkty button')) b.classList.toggle('jest', b.dataset.s === S.punkt);
    const ile = S.wybraneIle; wez.ustaw(ile ? `Wezwij ${ile}` : 'Wezwij', { h: 27, nie: !ile }); wsz.ustaw(S.gotoweIle ? `Wszystkie ${S.gotoweIle}` : 'Brak gotowych', { h: 17, nie: !S.gotoweIle });
    // lewa ściana: co leci (po typie) i kto już jest
    const lot = []; for (const l of S.lot) { const q = lot.find((a) => a.typ === l.typ); if (q) { q.ile++; if (l.za > q.l.za) q.l = l; } else lot.push({ typ: l.typ, ile: 1, l }); }
    const k2 = `${lot.map((q) => q.typ + q.ile).join()}|${S.skrzydlo.map((s) => `${s.typ}${s.rozkaz}${s.kadlub}`).join()}`; if (k2 === klLewy) return; klLewy = k2; const u = G.u, sk = S.skrzydlo, hL = lot.length ? 58 + lot.length * 42 + 10 : 0, h = hL + 58 + sk.length * 74 + 26; wysL = h;
    Object.assign(lewy.style, { left: `${G.lewo}px`, top: `${G.y * u}px`, width: `${LEWY * u}px`, height: `${h * u}px` }); const kaw = [{ rodzaj: 'rdza', ziarno: 23, przygas: .15, P: [[4, 30, 0], [LEWY - 4, 30, 0], [LEWY, h - 6, 1], [26, h, 1], [0, h - 20, 0]], nity: [h - 12] }], spawy = [], okna = [];
    const czolo = (y, z, r) => { kaw.push({ rodzaj: r, ziarno: z, P: [[0, y + 6, 0], [LEWY - 12, y, 1], [LEWY, y + 12, 0], [LEWY, y + 48, 0], [0, y + 48, 0]], nity: [], ozdoba: (g, v) => { if (r === 'mars') { g.fillStyle = B.cegla; g.fillRect(0, (y + 38) * v, LEWY * v, 6 * v); } else { g.fillStyle = B.granat; g.fillRect((LEWY - 28) * v, y * v, 14 * v, 50 * v); } } }); spawy.push([0, y + 49, LEWY, y + 49]); };
    if (lot.length) { czolo(0, 4, 'mars'); okna.push([12, 55, LEWY - 24, lot.length * 42 + 8]); } czolo(hL, 9, 'biala'); if (sk.length) okna.push([12, hL + 55, LEWY - 24, sk.length * 74 + 4]); sciana(P, $('.lewy .sciana'), LEWY, h, kaw, { spawy, okna, lampa: [120, 0, 480, .7] });
    wiersze.innerHTML = `${lot.length ? `<span class="t" style="left:calc(6*var(--u));top:calc(15*var(--u));font-size:calc(17*var(--u));color:#f0e4cc">${maluj('W drodze', { h: 17 })}</span><button class="odw" data-a="odwolaj" style="top:calc(18*var(--u))">${maluj('Odwołaj', { h: 11 })}</button>` : ''}${lot.map((q, i) => `<div class="leciok" data-typ="${q.typ}" style="top:calc(${58 + i * 42}*var(--u))"><div><span>${OKRETY[q.typ].nazwa}${q.ile > 1 ? ` × ${q.ile}` : ''}</span><span class="za"></span></div><span class="scieg goracy"><i></i></span></div>`).join('')}
      <span class="t" style="left:calc(6*var(--u));top:calc(${hL + 17}*var(--u));font-size:calc(17*var(--u));color:#17120d">${maluj('Skrzydło', { h: 17 })}</span>${sk.map((s, i) => `<div class="skr" style="top:calc(${hL + 58 + i * 74}*var(--u))"><img src="${obraz(`${s.okret.plik}-gora`)}" alt=""><b>${s.okret.nazwa}</b><span class="scieg" style="top:calc(10*var(--u));--v:${s.kadlub};--b:${s.kadlub < .5 ? '#ff7a5c' : B.krem}"><i></i></span><span class="scieg" style="top:calc(21*var(--u));--v:${s.tarcza};--b:${B.tarcza}"><i></i></span><div class="roz">${ROZKAZY.map((r) => `<button data-a="rozkaz" data-n="${i}" data-t="${r}" class="${r === s.rozkaz ? 'jest' : ''}">${r}</button>`).join('')}</div></div>`).join('')}`;
    postep = [...wiersze.querySelectorAll('.leciok')].map((e) => ({ typ: e.dataset.typ, i: e.querySelector('i'), za: e.querySelector('.za') }));
  }
  /** Miejsca wyjścia ze skoku na płaszczyźnie gry (w kadrze pion skrócony 0,643). */
  function miejsca(ile) {
    const u = G.u, x = P.W / 2, y = P.H / 2, w = [], K = P.mysz.nad && !stan.nadHud ? P.mysz : (G.kursor || { x: x + 190 * u, y: y - 150 * u }); if (S.punkt === 'pod-kursorem') G.kursor = { x: K.x, y: K.y };
    for (let i = 0; i < ile; i++) { if (S.punkt === 'przy-mnie') { const a = -.5 + i * 2.399, r = (225 + (i % 3) * 34) * u; w.push([x + Math.cos(a) * r, y + Math.sin(a) * r * .643]); } else if (S.punkt === 'skrzydlo') { const s = i % 2 ? 1 : -1, k = 1 + (i >> 1); w.push([x + s * (92 + k * 80) * u, y + (22 + k * 46) * u]); } else { const a = i * 2.399, r = i ? (58 + 26 * Math.sqrt(i)) * u : 0; w.push([K.x + Math.cos(a) * r * 1.5, K.y + Math.sin(a) * r]); } }
    const x0 = G.lewo + (LEWY + 200) * u, x1 = G.prawo - (SZER + 208) * u, y0 = 60 * u, y1 = P.H - 70 * u; for (const [j, a, b] of [[0, x0, x1], [1, y0, y1]]) { let od = Infinity, kres = -Infinity; for (const q of w) { od = Math.min(od, q[j]); kres = Math.max(kres, q[j]); } const d = Math.max(0, a - od) - Math.max(0, kres - b); if (d) for (const q of w) q[j] += d; }      // cały szyk odsuwa się od paneli: przy ich krawędziach stoją groty, tam nikt nie wychodzi ze skoku
    for (let k = 0; k < 6; k++) for (let i = 0; i < w.length; i++) for (let j = 0; j < i; j++) { const dx = Math.abs(w[i][0] - w[j][0]), dy = w[i][1] - w[j][1]; if (dx < 112 * u && Math.abs(dy) < 50 * u) { const q = (50 * u - Math.abs(dy)) / 2 * (dy < 0 ? -1 : 1); w[i][1] += q; w[j][1] -= q; } }
    return w;
  }
  function klatka(dt) {
    const u = G.u, g = P.plotno(swiat, P.W, P.H); oznakuj(g, S, P, { u, dt, pas: 24 * u, panele: [[P.x0 ? G.lewo : 0, 0, G.lewo + LEWY * u, G.y * u + wysL * u], [G.prawo - SZER * u, 0, P.x0 ? G.prawo : P.W, P.H]], stan, bezTabliczki: true });
    const lot = S.lot, ile = lot.length + S.wybraneIle; if (ile) miejsca(ile).forEach(([x, y], i) => {
      const l = lot[i]; if (l) { spaw(g, luk(x, y, 21 * u, -Math.PI / 2, Math.PI * 1.5, 14 * u, 30), { u, postep: 1 - l.za / l.razem, gr: 5.6 }); pisz(g, `${l.okret.nazwa} ${Math.ceil(l.za)} s`, x, y + 33 * u, `${13 * u}px ${MONO}`, '#a5efb2', { os: 'center', obrys: 2.5 * u }); }
      else { g.setLineDash([7 * u, 5 * u]); for (const [b, w] of [[B.sadza, 6 * u], [B.swoj, 2.6 * u]]) { g.strokeStyle = b; g.lineWidth = w; g.beginPath(); g.ellipse(x, y, 19 * u, 12.5 * u, 0, 0, 7); g.stroke(); } g.setLineDash([]); g.fillStyle = B.swoj; g.beginPath(); g.arc(x, y, 2.6 * u, 0, 7); g.fill(); }
    });
    rysujObwody(dt); for (const p of postep) { let l = null; for (const q of S.lot) if (q.typ === p.typ && (!l || q.za > l.za)) l = q; if (l) { p.i.style.setProperty('--v', (1 - l.za / l.razem).toFixed(3)); const t = `${Math.ceil(l.za)} s`; if (p.za.textContent !== t) p.za.textContent = t; } }
    let v = 1; for (const l of S.lot) v = Math.min(v, 1 - l.za / l.razem); wez.sciegi(S.lot.length ? v : 1, S.wybraneIle > 0 && !S.lot.length); wsz.sciegi(1, false);
  }
  return {
    el, odswiez, klatka,
    klik(e) { const b = e.target.closest('.bierz'); if (b) { const i = +b.dataset.i; S.akcja('ile', i, S.zaznaczone[i] ? -S.zaznaczone[i] : 1); return; } if (e.target.closest('.hud')) return; const nr = podMysza(S, P, P.punkt(e), G.u); if (nr) S.akcja('cel', nr); },
    ruch(e) { stan.nadHud = !!e.target.closest('.hud'); stan.pod = stan.nadHud ? null : podMysza(S, P, P.punkt(e), G.u); }
  };
}

