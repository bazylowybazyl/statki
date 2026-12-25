// ZŁOMIARZE — UZBROJENIE: okręt na podłodze warsztatu pod lampami, na nim gniazda rysowane jak wieże z góry. Grupa ma tę samą płytę i ten sam klawisz co
// w walce. Wymiana to obwarzanek spawu: ścieg obiega gniazdo i stygnie, gdy nowa broń siedzi.
import { obraz, naTekst } from '../dane.js';
import { B, FARBA, POCHODZENIE, blacha, kanwa, klawisz, luk, maluj, malujNa, pasy, pisz, spaw, szerNapisu, tasma, wczytaj, wytnij } from './zlomiarze-blacha.js';
import { MONO } from './zlomiarze-znaki.js';
import { glowny, maly, sciana } from './zlomiarze-panele.js';

const PLYTA = { 1: 'biala', 2: 'mars', 3: 'morski', 4: 'rdza' }, PR = 460, OKNO = 436, GLOWA = 22, LISTA = 482, BIL = 166;
export const cssUzbrojenie = `
.dok{position:absolute;left:0;top:0}
.grp{position:absolute;height:calc(68*var(--u));color:var(--t)}
.grp>canvas{position:absolute;pointer-events:none;transition:filter .16s}
.grp>canvas.pl{filter:brightness(.62) saturate(.8)}.grp:hover>canvas.pl{filter:brightness(.85)}.grp.jest>canvas.pl{filter:none}
.grp:not(.jest){color:#d8ccb6}
.grp .kl2{position:absolute;left:calc(9*var(--u));top:calc(12*var(--u));width:calc(46*var(--u));height:calc(46*var(--u));font-size:calc(31*var(--u));transition:background .16s,color .16s}
.grp.jest .kl2{background:${B.farba};color:#12100d}
.grp .kl2.sam{font-size:calc(11*var(--u))}
.grp .n{position:absolute;left:calc(65*var(--u));top:calc(20*var(--u));line-height:0;white-space:nowrap}
.grp .ts{position:absolute;left:calc(62*var(--u));top:calc(39*var(--u));font-size:calc(14*var(--u))}
.kolumny{position:absolute;left:calc(12*var(--u));width:calc(${OKNO}*var(--u));height:calc(${GLOWA}*var(--u));font:calc(12.5*var(--u))/calc(${GLOWA + 4}*var(--u)) ${MONO};color:${B.bursztynCichy}}
.kolumny span{position:absolute}
.spis{position:absolute;left:calc(17*var(--u));width:calc(${PR - 34}*var(--u))}
.spis button{position:relative;display:block;width:100%;height:calc(var(--rz)*var(--u));color:${B.bursztyn};transition:background .15s,color .15s;--zle:#ff8f63;--slabo:#c98a2c}
.spis button:hover{background:#ffb52e1f}
.spis button.jest{background:radial-gradient(ellipse at 50% 40%,#ffc65a,#ffab22 85%);color:#1a0f02;--zle:#8d2100;--slabo:#5a3706}
.spis b{position:absolute;left:calc(12*var(--u));top:calc(var(--rz)*.13*var(--u));font:700 calc(18*var(--u))/1 ${MONO};white-space:nowrap}
.spis .cena{position:absolute;right:calc(12*var(--u));top:calc((var(--rz)*.13 + 2)*var(--u));font:calc(15*var(--u))/1 ${MONO}}
.spis .ts{position:absolute;right:calc(82*var(--u));top:calc((var(--rz)*.13 - 2)*var(--u));font-size:calc(14*var(--u))}
.spis .m{position:absolute;top:calc(var(--rz)*.52*var(--u));width:calc(124*var(--u));font:calc(15*var(--u))/1 ${MONO};white-space:nowrap}
.spis .m em{font-style:normal;margin-left:calc(6*var(--u));font-size:calc(13.5*var(--u))}.spis .m em.zle{color:var(--zle)}
.spis .m .scieg{margin-top:calc(6*var(--u));height:calc(7*var(--u))}
.spis button::before{content:"";position:absolute;left:calc(10*var(--u));right:calc(10*var(--u));top:0;height:calc(1*var(--u));background:#ffb52e33}
.spis button.jest .scieg{background:#5a370638}
.bile{position:absolute;left:calc(12*var(--u));width:calc(${OKNO}*var(--u));color:${B.bursztyn};font:calc(14*var(--u))/1 ${MONO};white-space:nowrap}
.bile .w{position:absolute;left:calc(16*var(--u));right:calc(16*var(--u))}
.bile .w>div{display:flex;align-items:baseline;justify-content:space-between;height:calc(22*var(--u))}
.bile small{font-size:calc(13*var(--u));color:${B.bursztynCichy}}
.bile big{font-size:calc(20*var(--u));font-weight:700}.bile .st{color:#d3922c;margin-right:calc(7*var(--u))}
.bile .scieg{height:calc(7*var(--u))}
.bile .dwa{display:grid!important;grid-template-columns:1fr 1fr;gap:calc(20*var(--u));border-top:calc(1*var(--u)) solid #ffb52e33;padding-top:calc(9*var(--u))}
.bile .dwa span{display:flex;justify-content:space-between;align-items:baseline}
.dymek{position:absolute;pointer-events:none;transform:translate(-50%,0) rotate(-1.4deg)!important;font-size:calc(16*var(--u))!important}
.co{position:absolute;left:calc(16*var(--u));font-size:calc(15.5*var(--u))!important}
`;
const jedn = (v, m = 0) => naTekst(v, v % 1 ? 1 : m);

export function uzbrojenie({ korzen, S, P }) {
  const el = korzen.ownerDocument.createElement('div'); el.className = 'ekran'; korzen.append(el); const klawiszGrupy = (g) => S.bronie.find((b) => b?.grupa === g)?.k;
  el.innerHTML = `<canvas class="dok"></canvas><i class="ts dymek"></i>
    <div class="panel pr"><canvas class="sciana"></canvas><span class="t" style="left:calc(22*var(--u));top:calc(25*var(--u));font-size:calc(22*var(--u));color:#17120d">${maluj('Uzbrojenie', { styl: FARBA, h: 22 })}</span>${maly('I', 'Zamknij', 'data-a="ekran" data-s="walka"', 'right:calc(16*var(--u));top:calc(21*var(--u))')}
      ${S.grupy.map((g) => `<button class="grp" data-a="grupa" data-n="${g.id}" style="--t:${g.id === 1 ? '#17120d' : '#f0e4cc'}"><canvas class="pl"></canvas><b class="kl2 ${klawiszGrupy(g.id) ? '' : 'sam'}">${klawisz(klawiszGrupy(g.id) || 'sama', klawiszGrupy(g.id) ? 31 : 11)}</b><span class="n"></span><i class="ts"></i></button>`).join('')}
      <div class="kolumny"><span style="left:calc(17*var(--u))">zasięg</span><span style="left:calc(157*var(--u))">siła na sekundę</span><span style="left:calc(301*var(--u))">pobór mocy</span></div><div class="spis"></div><i class="ts co"></i><div class="bile"></div></div>`;
  const $ = (s) => el.querySelector(s), dok = $('.dok'), pr = $('.pr'), spis = $('.spis'), bile = $('.bile'), dymek = $('.dymek'), grupy = [...el.querySelectorAll('.grp')], zam = glowny(P, pr, { akcja: 'zamien' }), fab = glowny(P, pr, { akcja: 'fabryczne', klawisz: null, rodzaj: 'stal' }), G = {}, okret = wczytaj(obraz(`${S.gracz.plik}-gora`)); let uklad = '', tlo = null, klS = '', klB = '', nad = null, jestObraz = false;
  // kolumna: grupy, broń, bilans i przycisk jedno pod drugim; wysokości stałe, więc nic nie zmienia miejsca przy zmianie grupy
  const rzedy = Math.ceil(grupy.length / 2), yL = 70 + rzedy * 74 + 2, yC = yL + LISTA + 9, yB = yC + 27, yZ = yB + BIL + 20, WYS = yZ + 76 + 14 + 44 + 24;

  function uloz() {
    const u = P.u, W = P.W, H = P.H, lewo = P.x0 + 24 * u, prawo = W - lewo, yP = Math.max(16, (H / u - WYS) / 2), dw = prawo - lewo - (PR + 26) * u; Object.assign(G, { u, lewo, prawo, dw });
    // okręt: cała wolna część doku na lewo od kolumny
    const y0 = 70 * u, y1 = H - 104 * u, asp = (okret.naturalWidth || 1600) / (okret.naturalHeight || 680), sz = Math.min(dw - 128 * u, (y1 - y0) * asp), wy = sz / asp; G.st = { x: lewo + (dw - sz) / 2, y: (y0 + y1 - wy) / 2, w: sz, h: wy }; jestObraz = okret.complete && okret.naturalWidth > 0;
    const d = P.plotno(dok, W, H).getTransform().a, s = G.st, cx = s.x + s.w / 2, cy = s.y + s.h / 2; tlo = kanwa(W, H, Math.min(d, 2600 / W)); const g = tlo.g;
    blacha(g, wytnij([[-9, -9], [W + 9, -9], [W + 9, H + 9], [-9, H + 9]], u, 1), 0, 0, W, H, { rodzaj: 'czarna', ziarno: 33, u, skala: 3.6, nity: false, zuzycie: .8, obrys: 0 });
    // stanowisko: malowane na podłodze naroża i oś
    const m = 58 * u, r = [s.x - m, s.y - m, s.x + s.w + m, s.y + s.h + m], L = 120 * u, gr = 12 * u; g.save(); g.globalAlpha = .8; for (const [x, y, a, b] of [[r[0], r[1], 1, 1], [r[2], r[1], -1, 1], [r[2], r[3], -1, -1], [r[0], r[3], 1, -1]]) { pasy(g, a > 0 ? x : x - L, b > 0 ? y : y - gr, L, gr, u, { krok: 14, a: '#b58416' }); pasy(g, a > 0 ? x : x - gr, b > 0 ? y : y - L * .7, gr, L * .7, u, { krok: 14, a: '#b58416' }); } g.restore();
    // lampy: trzy kałuże ciepłego światła
    g.save(); g.globalCompositeOperation = 'lighter'; for (const [x, a] of [[.18, .24], [.52, .3], [.84, .22]]) { const X = s.x + s.w * x, q = g.createRadialGradient(X, cy, 0, X, cy, s.h * .95); q.addColorStop(0, `rgba(255,186,104,${a})`); q.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); } g.restore();
    const q = g.createRadialGradient(cx, cy, s.w * .35, cx, cy, Math.max(W, H) * .62); q.addColorStop(0, 'rgba(6,4,3,0)'); q.addColorStop(1, 'rgba(6,4,3,.9)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    if (jestObraz) { g.save(); g.filter = `brightness(0) blur(${14 * u}px)`; g.globalAlpha = .75; g.drawImage(okret, s.x + 12 * u, s.y + 18 * u, s.w, s.h); g.restore(); g.save(); g.filter = 'brightness(1.75) contrast(1.02)'; g.drawImage(okret, s.x, s.y, s.w, s.h); g.restore(); }
    // wymiar kredą: długość okrętu
    const yw = r[3] - 6 * u, t = `${S.gracz.m} m`; g.strokeStyle = 'rgba(243,232,210,.55)'; g.lineWidth = 1.6 * u; g.setLineDash([22 * u, 2 * u, 9 * u, 2 * u]); g.beginPath(); g.moveTo(s.x, yw); g.lineTo(cx - 106 * u, yw); g.moveTo(cx + 106 * u, yw); g.lineTo(s.x + s.w, yw); g.stroke(); g.setLineDash([]); g.beginPath(); for (const x of [s.x, s.x + s.w]) { g.moveTo(x, yw - 9 * u); g.lineTo(x, yw + 9 * u); } g.stroke(); const wn = szerNapisu(S.gracz.nazwa, 16 * u); malujNa(g, S.gracz.nazwa, cx - (wn + 66 * u) / 2, yw + 6 * u, 16 * u, { barwa: '#e8dcc4', obrys: 2 * u, u }); pisz(g, t, cx - (wn + 66 * u) / 2 + wn + 13 * u, yw + 6 * u, `${15 * u}px ${MONO}`, '#e8dcc4', { obrys: 2 * u });
    // kolumna
    Object.assign(pr.style, { width: `${PR * u}px`, height: `${WYS * u}px`, left: `${prawo - PR * u}px`, top: `${yP * u}px` });
    sciana(P, $('.pr .sciana'), PR, WYS, [
      { rodzaj: 'rdza', ziarno: 37, przygas: .15, P: [[4, 50, 0], [PR - 4, 50, 0], [PR, yZ - 10, 0], [0, yZ - 10, 0]], nity: [] },
      { rodzaj: 'czarna', ziarno: 57, P: [[0, yZ - 11, 0], [PR, yZ - 11, 0], [PR - 3, WYS - 22, 1], [PR - 28, WYS, 1], [2, WYS - 5, 1]], nity: [WYS - 11] },
      { rodzaj: 'dzwig', ziarno: 24, P: [[0, 0, 1], [262, 6, 0], [262, 62, 0], [0, 62, 0]], nity: [], ozdoba: (g, z) => pasy(g, 0, 0, 262 * z, 13 * z, z, { krok: 12 }) },
      { rodzaj: 'mars', ziarno: 28, przygas: .4, P: [[264, 8, 1], [PR - 16, 3, 0], [PR, 18, 0], [PR, 62, 0], [264, 62, 0]], nity: [] }
    ], { spawy: [[263, 4, 263, 62], [0, 63, PR, 63], [0, yZ - 10, PR, yZ - 10]], okna: [[12, yL, OKNO, LISTA], [12, yB, OKNO, BIL]], lampa: [200, 0, 620, .65] });
    const nz = (id, top) => { $(id).style.top = `${top * u}px`; }; nz('.kolumny', yL + 3); nz('.spis', yL + GLOWA + 6); nz('.co', yC); nz('.bile', yB); $('.bile').style.height = `${BIL * u}px`; zam.postaw(14, yZ, PR - 28, 76); fab.postaw(14, yZ + 90, PR - 28, 44);
    // płyty grup, te same co w walce
    const gw = grupy.length > 1 ? (OKNO - 8) / 2 : OKNO; grupy.forEach((b, i) => {
      const id = +b.dataset.n, w = gw * u, h = 68 * u, mm = 8 * u, c = b.querySelector('canvas'), z = P.plotno(c, w + 2 * mm, h + 2 * mm), R = PLYTA[id], n = b.querySelector('.n'), nazwa = S.grupaDoku(id).nazwa, hn = Math.min(15.5, (gw - 78) / (nazwa.length * .84)); Object.assign(b.style, { left: `${(12 + (i % 2) * (gw + 8)) * u}px`, top: `${(70 + (i >> 1) * 74) * u}px`, width: `${w}px` }); n.style.fontSize = `calc(${hn.toFixed(2)}*var(--u))`; n.innerHTML = maluj(nazwa, { h: hn }); c.style.left = c.style.top = `${-mm}px`; z.translate(mm, mm);
      blacha(z, wytnij(i % 2 ? [[0, 8 * u, 0], [18 * u, 0, 1], [w, 4 * u, 0], [w, h, 1], [0, h, 0]] : [[0, 0, 1], [w - 20 * u, 0, 0], [w, 14 * u, 0], [w, h, 1], [0, h - 6 * u, 0]], u, 70 + i), 0, 0, w, h, { rodzaj: R, ziarno: id * 13, u, nity: false, ozdoba: (k) => (R === 'mars' ? POCHODZENIE.mars(k, 0, -4 * u, w, 30 * u, u) : R === 'biala' ? (() => { k.fillStyle = B.granat; k.fillRect(w - 20 * u, 0, 9 * u, h); k.fillStyle = '#b98a35'; k.fillRect(w - 7 * u, 0, 2 * u, h); })() : 0) }); });
    klS = klB = '';
  }
  function odswiez() {
    const kl = `${P.W}|${P.H}|${P.u}`; if (kl !== uklad) { uklad = kl; uloz(); } const gr = S.grupaDoku();
    for (const b of grupy) { const id = +b.dataset.n; b.classList.toggle('jest', id === S.grupa); const L = S.gniazda.filter((q) => q.grupa === id), typy = [...new Set(L.map((q) => q.bron))], n = typy.length > 1 ? `${L.length} gniazd, ${typy.length} rodzaje` : `${L.length} × ${S.bron(typy[0]).nazwa}`, t = b.querySelector('.ts'); if (t.textContent !== n) t.textContent = n; }
    const teraz = S.bron((S.gniazdo !== null ? S.gniazda[S.gniazdo] : S.gniazda.find((q) => q.grupa === S.grupa)).bron), k1 = `${S.grupa}|${S.nowa}|${teraz.id}`;
    if (k1 !== klS) {
      const zmianaGrupy = klS.split('|')[0] !== String(S.grupa); klS = k1; const naj = { zasieg: Math.max(...gr.bronie.map((b) => b.zasieg)), sila: Math.max(...gr.bronie.map((b) => b.sila)), moc: Math.max(...gr.bronie.map((b) => b.moc)) }; spis.style.setProperty('--rz', Math.min(96, (LISTA - GLOWA - 11) / gr.bronie.length));
      const roz = (v, t, zle) => (Math.abs(v - t) < .05 ? '' : `<em class="${zle ? 'zle' : ''}">${v > t ? '▲' : '▼'}${jedn(Math.abs(v - t))}</em>`), m = (x, v, t, j, k, mniej) => `<div class="m" style="left:calc(${x}*var(--u))">${jedn(v)}${j}${roz(v, t, mniej ? v > t : v < t)}<span class="scieg" style="--v:${v / naj[k]};--b:currentColor"><i></i></span></div>`;
      const tresc = gr.bronie.map((b) => `<b>${b.nazwa}</b>${b.id === teraz.id ? '<i class="ts">założone</i>' : ''}<span class="cena">${b.cena ? naTekst(b.cena) : 'własne'}</span>${m(12, b.zasieg, teraz.zasieg, ' km', 'zasieg')}${m(152, b.sila, teraz.sila, '', 'sila')}${m(296, b.moc, teraz.moc, ' MW', 'moc', true)}`);
      if (spis.children.length !== gr.bronie.length || zmianaGrupy) spis.innerHTML = gr.bronie.map((b) => `<button data-a="nowa" data-s="${b.id}"></button>`).join(''); gr.bronie.forEach((b, i) => { const e = spis.children[i]; e.classList.toggle('jest', b.id === S.nowa); if (e._t !== tresc[i]) { e._t = tresc[i]; e.innerHTML = tresc[i]; } });
    }
    const a = S.bilans(), b = S.bilans(true), n = S.doZamiany.length, w = S.wymiana, k2 = `${JSON.stringify([a, b, n, S.cena])}|${S.nowa}|${!!w}|${w?.gotowe}`;
    if (k2 !== klB) {
      klB = k2; const kol = [['sila', 'siła na sekundę', '', 6000], ['moc', 'pobór mocy', ' MW', 700], ['zasieg', 'największy zasięg', ' km', 20]]; $('.co').textContent = w ? `Spawamy: ${S.bron(w.bron).nazwa}, ${w.gotowe} z ${w.lista.length}` : n ? `${n} × ${S.bron(S.nowa).nazwa} zamiast ${teraz.nazwa}` : `${S.bron(S.nowa).nazwa} już założone`;
      bile.innerHTML = kol.map(([id, t, j, max], i) => { const zm = Math.abs(a[id] - b[id]) > .05; return `<div class="w" style="top:calc(${10 + i * 37}*var(--u))"><div><small>${t}</small><span>${zm ? `<span class="st">${jedn(a[id])} ›</span>` : ''}<big>${jedn(b[id])}</big>${j}</span></div><span class="scieg" style="--v:${Math.min(1, b[id] / max)};--b:${B.bursztyn}"><i></i></span></div>`; }).join('') + `<div class="w" style="top:calc(123*var(--u))"><div class="dwa"><span><small>cena</small><big>${S.cena ? naTekst(S.cena) : '0'}</big></span><span><small>w doku</small><span><big>${Math.round(S.czasWymiany)}</big>\u00a0s</span></span></div></div>`;
    }
    zam.ustaw(w ? `Wymiana ${w.gotowe}/${w.lista.length}` : 'Zamień', { h: w ? 25 : 30, nie: !n && !w }); zam.el.classList.toggle('praca', !!w); fab.ustaw('Broń fabryczna', { h: 15, nie: S.gniazda.every((q, i) => q.bron === S.fabryczne[i]) });
  }

  /** Gniazdo jak wieża z góry: lufy w stronę dziobu. Działo — jedna lufa, bateria — dwie grube, rakiety — cztery komory, obrona — krótki krzyż. */
  function wieza(g, q, x, y, r, barwa, u) {
    g.lineJoin = 'round'; const kszt = () => { g.beginPath(); if (q.grupa === 3) g.rect(x - r, y - r * .7, r * 2, r * 1.4); else g.arc(x, y, r, 0, 7); }, lufy = q.grupa === 1 ? [0] : q.grupa === 2 ? [-.42, .42] : [];
    for (const [b, d] of [[B.sadza, 5 * u], [barwa, 0]]) { g.strokeStyle = b; for (const l of lufy) { g.lineWidth = (q.grupa === 2 ? 5 : 3.4) * u + d; g.beginPath(); g.moveTo(x + r * .8, y + l * r); g.lineTo(x + r * (q.grupa === 2 ? 2.3 : 2.1), y + l * r); g.stroke(); } if (!q.gora) g.setLineDash([5 * u, 4 * u]); kszt(); g.lineWidth = 3 * u + d; if (!d) { g.save(); g.fillStyle = 'rgba(12,8,6,.62)'; g.fill(); g.restore(); } g.stroke(); g.setLineDash([]); }
    if (q.grupa === 3) for (const i of [-.5, 0, .5]) { g.fillStyle = barwa; g.beginPath(); g.arc(x + i * r, y, 2.4 * u, 0, 7); g.fill(); }
  }
  /** Tabliczka z klawiszem broni: czarna łata, jak na płycie w walce. */
  const tabliczkaKlawisza = (g, nr, x, y, u, jest) => { g.fillStyle = B.sadza; g.beginPath(); g.moveTo(x - 13 * u, y - 13 * u); g.lineTo(x + 13 * u, y - 14 * u); g.lineTo(x + 12 * u, y + 14 * u); g.lineTo(x - 13.5 * u, y + 13 * u); g.fill(); g.strokeStyle = jest ? B.farba : '#8d806c'; g.lineWidth = 1.4 * u; g.stroke(); malujNa(g, nr, x, y + 8 * u, 16 * u, { styl: FARBA, os: 'center', barwa: jest ? B.farba : '#c9bca6', u }); };
  /** Małe działa jednej burty mają wspólną tabliczkę: szyna malowana na podłodze doku i kreska do każdego gniazda. */
  function szyny(g, u) {
    const s = G.st; for (const b of grupy) { const id = +b.dataset.n, nr = klawiszGrupy(id); if (!nr || id === 2) continue; const jest = id === S.grupa, L = G.m.filter((e) => e.q.grupa === id);
      for (const gora of [true, false]) { const K = L.filter((e) => (e.q.y < .5) === gora); if (!K.length) continue; const Y = gora ? s.y - 26 * u : s.y + s.h + 26 * u, x0 = Math.min(...K.map((e) => e.x)), x1 = Math.max(...K.map((e) => e.x)), X = x0 - 46 * u, v = gora ? -1 : 1;
        for (const [c, l] of [[B.sadza, 5 * u], [jest ? B.farba : '#8d806c', 1.8 * u]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(X, Y); g.lineTo(x1, Y); for (const e of K) { g.moveTo(e.x, Y); g.lineTo(e.x, e.y + v * 22 * u); } g.stroke(); } tabliczkaKlawisza(g, nr, X, Y, u, jest); } }
  }
  function klatka() {
    if (!jestObraz && okret.complete && okret.naturalWidth) { uloz(); odswiez(); }
    const u = G.u, g = P.plotno(dok, P.W, P.H), s = G.st, w = S.wymiana, zm = new Set(S.doZamiany.map((q) => q.i)), t = S.t; g.drawImage(tlo.c, 0, 0, P.W, P.H);
    zam.sciegi(w ? w.t / w.razem : 1, !w && S.doZamiany.length > 0); fab.sciegi(1, false); if (!jestObraz) { G.m = []; dymek.style.display = 'none'; return; }      // gniazda dopiero na okręcie, nie nad pustą podłogą
    G.m = S.gniazda.map((q) => ({ q, x: s.x + q.x * s.w, y: s.y + q.y * s.h })); szyny(g, u);
    const kto = w ? w.lista[w.gotowe] : -1, postep = w ? (w.t / w.razem * w.lista.length) % 1 : 0; for (const { q, x, y } of G.m) {
      const wybr = q.grupa === S.grupa, moj = S.gniazdo === q.i, r = (q.grupa === 2 ? 18 : q.grupa === 1 ? 12.5 : 11) * u * (nad === q.i ? 1.12 : 1), k = w ? w.lista.indexOf(q.i) : -1;
      wieza(g, q, x, y, r, wybr ? B.farba : '#b7a78d', u); const R = r + 10 * u;
      if (w) {
        if (k > w.gotowe) { g.setLineDash([3 * u, 7 * u]); g.strokeStyle = B.sadza; g.lineWidth = 4.6 * u; g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke(); g.strokeStyle = '#c9a25a'; g.lineWidth = 2 * u; g.stroke(); g.setLineDash([]); }
        else if (k >= 0) { const teraz = k === w.gotowe; spaw(g, luk(x, y, R + (teraz ? 2 * u : 0), -Math.PI / 2, Math.PI * 1.5, undefined, 30), { u, postep: teraz ? postep : 1, gr: teraz ? 9 : 6, cichy: true }); if (!teraz) fajka(g, x + R * .82, y - R * .82, u); }
      } else if (zm.has(q.i)) { g.globalAlpha = .72 + .28 * Math.sin(t * 2.4 + q.x * 5); g.setLineDash([8 * u, 5 * u]); for (const [b, l] of [[B.sadza, 5.6 * u], [B.zar, 2.8 * u]]) { g.strokeStyle = b; g.lineWidth = l; g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke(); } g.setLineDash([]); g.globalAlpha = 1; }
      if (moj) { g.strokeStyle = B.sadza; g.lineWidth = 6 * u; g.beginPath(); g.arc(x, y, R + 7 * u, 0, 7); g.stroke(); g.strokeStyle = B.krem; g.lineWidth = 2.6 * u; g.stroke(); }
      if (q.grupa === 2 && klawiszGrupy(2)) tabliczkaKlawisza(g, klawiszGrupy(2), x - R - 17 * u, y - R + 1 * u, u, wybr);
      if (kto === q.i) { const a = t * 9, v = postep * 6.283 - 1.57; for (let i = 0; i < 9; i++) { const f = a * .7 + i * 1.7, d = ((t * 70 + i * 13) % 32) * u; g.fillStyle = i % 3 ? '#ffdf9a' : '#ff9a3c'; g.fillRect(x + Math.cos(v) * R + Math.cos(f) * d, y + Math.sin(v) * R + Math.sin(f) * d, 2.4 * u, 2.4 * u); } }
    }
    if (kto >= 0) { const e = G.m[kto]; tasma(g, 'spawamy', e.x, e.y + (e.q.grupa === 2 ? 50 : 42) * u, u, { h: 16 }); }
    const n = nad ?? S.gniazdo, e = n !== null && n !== kto && G.m[n]; if (e) { const b = S.bron(e.q.bron), tx = `${b.nazwa}, ${jedn(b.zasieg)} km${e.q.gora ? '' : ', pod pokładem'}`; if (dymek.textContent !== tx) dymek.textContent = tx; dymek.style.display = ''; dymek.style.left = `${e.x}px`; dymek.style.top = `${e.y + 38 * u}px`; } else dymek.style.display = 'none';
  }
  /** Odhaczone markerem. */
  function fajka(g, x, y, u) { g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; for (const [c, l] of [[B.sadza, 8.4 * u], [B.krem, 4 * u]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(x - 7 * u, y); g.lineTo(x - 1 * u, y + 7 * u); g.lineTo(x + 10 * u, y - 9 * u); g.stroke(); } g.restore(); }
  const pod = (p) => { let k = null, d = 30 * G.u; for (const e of G.m || []) { const o = Math.hypot(e.x - p.x, e.y - p.y); if (o < d) { d = o; k = e.q.i; } } return k; };
  return { el, odswiez, klatka, klik(e) { if (e.target !== dok) return; const i = pod(P.punkt(e)); if (i !== null) S.akcja('gniazdo', i); else if (S.gniazdo !== null) S.akcja('gniazdo', S.gniazdo); }, ruch(e) { nad = e.target === dok ? pod(P.punkt(e)) : null; dok.style.cursor = nad !== null ? 'pointer' : ''; } };
}
