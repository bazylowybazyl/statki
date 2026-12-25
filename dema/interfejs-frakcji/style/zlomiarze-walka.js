// ZŁOMIARZE — LOT I WALKA: broń na płytach z cudzych okrętów, radar w oprawie z trzech łuków, reszta wprost na obrazie.
import { SYSTEMY, obraz, naTekst } from '../dane.js';
import { B, FARBA, POCHODZENIE, blacha, kanwa, klawisz, luk, maluj, malujNa, nit, pasy, pisz, spaw, szerNapisu, szklo, tasma, wczytaj, wytnij } from './zlomiarze-blacha.js';
import { MONO, chwyt, grot, km, mysliwiec, pelny, szerTabliczki, tabliczka, znak } from './zlomiarze-znaki.js';

/** Z czyjego okrętu jest płyta pod klawiszem 1–8 (zawsze ta sama, więc ręka uczy się miejsca). */
const PLYTA = { 1: 'biala', 2: 'mars', 3: 'morski', 4: 'rdza', 5: 'dzwig', 6: 'stal', 7: 'biala', 8: 'mars' };
/** Górna krawędź płyty [u]: po niej idzie ścieg ładowania. */
const GORA = { biala: (w) => [[0, 19], [17, 5], [w - 48, 5], [w - 36, 14], [w, 14]], mars: (w) => [[0, 13], [28, 13], [40, 4], [w - 15, 4], [w, 19]], dzwig: (w) => [[0, 5], [w - 62, 5], [w - 56, 13], [w - 38, 13], [w - 32, 5], [w, 5]], stal: (w) => [[0, 12], [w * .3, 4], [w * .56, 10], [w * .82, 3], [w, 14]], morski: (w) => [[0, 5], [w * .5, 5], [w * .5 + 9, 13], [w, 13]], rdza: (w) => [[0, 15], [w * .42, 6], [w, 9]] };
const WYS = 126, BELKA = 32;

export const cssWalka = `
.swiat{position:absolute;left:0;top:0}
.sadza{position:absolute;left:0;right:0;bottom:0;height:calc(300*var(--u));background:linear-gradient(#0a060400,#0a060459 45%,#0a0604b8);pointer-events:none}
.bron{position:absolute;transition:transform .18s ease-out,filter .18s;will-change:transform}
.bron canvas{position:absolute;pointer-events:none}
.bron.auto,.bron.czeka{filter:brightness(.84) saturate(.9)}
.bron.reka{transform:translateY(calc(-17*var(--u)))}
.bron:hover{filter:brightness(1.12)}
.bron .kl{position:absolute;left:calc(10*var(--u));top:calc(23*var(--u));width:calc(56*var(--u));height:calc(55*var(--u));display:grid;place-items:center;background:#12100d;color:${B.farba};clip-path:polygon(4% 3%,97% 0,100% 95%,60% 98%,1% 100%);font-size:calc(40*var(--u));transition:background .18s,color .18s}
.bron.waska .kl{width:calc(42*var(--u));font-size:calc(34*var(--u));left:calc(7*var(--u))}
.bron.reka .kl{background:${B.farba};color:#12100d}
.bron .nz{position:absolute;left:calc(76*var(--u));top:calc(23*var(--u));color:var(--tusz);white-space:nowrap;line-height:0}
.bron.waska .nz{left:calc(55*var(--u))}
.bron .nz svg{display:block}
.bron .ts{position:absolute;left:calc(74*var(--u));top:calc(62*var(--u))}
.bron.waska .ts{left:calc(53*var(--u));font-size:calc(12.5*var(--u))}
.ts{font:700 calc(15*var(--u))/1.25 "Ink Free","Segoe Print",cursive;color:#1c1712;background:linear-gradient(90deg,#d9c590,#e6d6a8 30%,#dccb98);padding:0 calc(9*var(--u)) 0 calc(8*var(--u));clip-path:polygon(0 8%,3% 30%,0 52%,3% 76%,1% 100%,98% 97%,100% 74%,97% 50%,100% 26%,98% 3%);transform:rotate(-1.4deg);white-space:nowrap}
.bron .ek{position:absolute;left:calc(8*var(--u));right:calc(8*var(--u));top:calc(83*var(--u));height:calc(31*var(--u));display:flex;align-items:center;justify-content:space-between;gap:calc(6*var(--u));padding:0 calc(9*var(--u));border-radius:calc(4*var(--u));box-shadow:0 0 0 calc(2.5*var(--u)) #090604;color:${B.bursztyn};background:repeating-linear-gradient(#0000 0 calc(1.8*var(--u)),#0004 calc(1.8*var(--u)) calc(3*var(--u))),radial-gradient(ellipse at 40% 50%,#3a2306,#170e04 75%);font:calc(18*var(--u))/1 ${MONO};transition:color .18s,background .18s}
.bron.reka .ek{color:#1a0f02;background:repeating-linear-gradient(#0000 0 calc(1.8*var(--u)),#7a3c0026 calc(1.8*var(--u)) calc(3*var(--u))),radial-gradient(ellipse at 40% 50%,#ffc65a,#ffab22 80%)}
.bron .ek em{font-style:normal;font-weight:700;letter-spacing:-.02em}
.bron .lf{display:flex;align-items:center;gap:calc(3*var(--u));font-size:calc(14*var(--u))}
.bron .lf i{width:calc(4*var(--u));height:calc(15*var(--u));background:currentColor}
.bron .lf i.nie{background:none;box-shadow:inset 0 0 0 calc(1*var(--u)) currentColor;opacity:.55}
.bron.waska .lf i{display:none}
.bron .lf span{margin-left:calc(4*var(--u))}
.belka{position:absolute;bottom:0}
.sys{position:absolute;bottom:0;height:calc(${BELKA}*var(--u));display:flex;align-items:center;gap:calc(19*var(--u));white-space:nowrap}
.sys button{position:relative;display:flex;align-items:center;gap:calc(7*var(--u));height:100%;color:#cdbfa8;font-size:calc(11*var(--u));transition:color .15s}
.sys button b{color:#d8a11c;font-size:calc(16*var(--u));line-height:0}
.sys button span{line-height:0}
.sys button:hover{color:#fff4df}.sys button:hover b{color:#ffd04a}
.sys button.jest{color:${B.bursztyn}}
.sys button u{position:absolute;left:0;right:0;bottom:calc(2.5*var(--u));height:calc(3*var(--u));background:${B.zar};transform-origin:0 50%;transform:scaleX(var(--p,0));transition:transform .18s}
.sys .ts{font-size:calc(13*var(--u))}
.radar{position:absolute;bottom:0;cursor:pointer}
.wolny{position:absolute;pointer-events:none}
.wpisy{position:absolute;font:calc(13.5*var(--u))/1.3 ${MONO};color:${B.krem};-webkit-text-stroke:calc(3.6*var(--u)) ${B.sadza};paint-order:stroke;pointer-events:none;white-space:nowrap}
.wpisy li{display:flex;gap:calc(9*var(--u));transition:opacity .2s}
.wpisy li:nth-child(2){opacity:.86}.wpisy li:nth-child(3){opacity:.68}
.wpisy li{align-items:center}.wpisy .dobre{color:#8ee79d}
.wpisy .zle{font:700 calc(16.5*var(--u))/1.3 "Ink Free","Segoe Print",cursive;color:#7e1206;background:linear-gradient(90deg,#d9c590,#e6d6a8 30%,#dccb98);padding:0 calc(11*var(--u)) 0 calc(9*var(--u));clip-path:polygon(0 8%,2% 30%,0 52%,2% 76%,.6% 100%,99% 97%,100% 74%,98% 50%,100% 26%,99% 3%);transform:rotate(-.7deg);margin:calc(1*var(--u)) 0 calc(4*var(--u));-webkit-text-stroke:0}
.wpisy li>:first-child{color:#c6a87a}
@keyframes wjazd{from{opacity:0;transform:translateY(calc(8*var(--u)))}}
.wpisy li.nowy{animation:wjazd .2s ease-out}
`;

/** Skala kadru gry: ile kilometrów ma piksel kadru w poziomie (z odległości kontaktów, jak radar). */
export function kmNaPiksel(S) { let px = 0, m = 0; for (const k of S.kontakty) { const d = Math.hypot(k.x - 2560, (720 - k.y) / .643); if (k.km && d) { px += d; m += k.km; } } return px ? m / px : 1 / 400; }

export function walka({ korzen, S, P }) {
  const el = korzen.ownerDocument.createElement('div'); el.className = 'ekran'; korzen.append(el);
  const bronie = S.bronie.filter(Boolean);
  el.innerHTML = `<canvas class="swiat"></canvas><div class="sadza"></div><div class="hud"><canvas class="wolny kad"></canvas><canvas class="wolny lot"></canvas><canvas class="belka"></canvas>
    ${bronie.map((b) => `<button class="bron" data-a="bron" data-s="${b.k}" aria-label="${b.k}: ${b.nazwa}"><canvas class="pl"></canvas><canvas class="sp"></canvas><b class="kl">${klawisz(b.k, 40)}</b><span class="nz"></span><i class="ts">${b.tryb === 'punkt' ? 'w kursor' : b.krotko}</i><span class="ek"><em></em><span class="lf">${'<i></i>'.repeat(b.wszystkie > 1 ? b.wszystkie : 0)}<span></span></span></span></button>`).join('')}
    <div class="sys lewe"></div><div class="sys prawe"></div><canvas class="radar"></canvas><ul class="wpisy"></ul></div>`;
  const $ = (s) => el.querySelector(s), swiat = $('.swiat'), radar = $('.radar'), kad = $('.kad'), lot = $('.lot'), wpisy = $('.wpisy');
  const plyty = [...el.querySelectorAll('.bron')].map((e, i) => ({ e, b: bronie[i], sp: e.querySelector('.sp'), pl: e.querySelector('.pl'), em: e.querySelector('em'), lf: e.querySelector('.lf'), klasa: '', stan: '' }));
  const guzik = ([k, n, id]) => `<button data-a="system" data-s="${id}"><b>${klawisz(k, 16)}</b><span>${maluj(n, { h: 11 })}</span>${id === 'mysliwce' ? '<i class="ts"></i>' : ''}<u></u></button>`;
  $('.lewe').innerHTML = SYSTEMY.slice(0, 3).map(guzik).join(''); $('.prawe').innerHTML = SYSTEMY.slice(3).map(guzik).join('');
  const sys = Object.fromEntries([...el.querySelectorAll('.sys button')].map((b) => [b.dataset.s, b]));
  const okret = wczytaj(obraz(`${S.gracz.plik}-gora`)); let G = null, uklad = '', kadKlucz = '', tKad = 0, szyba = null, oprawa = null, powloka = null, wpisKlucz = '', chwytN = 0, chwytCel = null; const slady = new Map();
  const mkm = kmNaPiksel(S); if (!P.radar.przyblizony) { P.radar.przyblizony = true; P.radar.kolko(-1); }      // bitwa mieści się w 5 km: na 10 km okręty zlewają się przy środku

  function uloz() {
    const u = P.u, W = P.W, H = P.H, cx = W / 2, ur = 1.6 * u, rr = 118 * ur + 5 * u, m = 14 * u; G = { u, cx, ur, rr };
    const lewo = Math.max(P.x0, cx - 960 * u) + 18 * u, prawo = Math.min(P.x1, cx + 960 * u) - 18 * u;
    // radar
    G.rw = 2 * rr + 2 * m; G.rh = 130 * ur + m; G.rx = cx - G.rw / 2; G.ry = H - G.rh; radar.style.left = `${G.rx}px`;
    P.radar.kadr(236 * ur * .965, G.rw / 2); G.ro = m + 80 * ur - 79 * ur * .965;
    zbudujRadar(m);
    // broń: 1–4 po lewej, 5–8 po prawej stronie radaru, zawsze w tej kolejności
    const L = plyty.filter((p) => +p.b.k < 5), R = plyty.filter((p) => +p.b.k > 4), naj = Math.max(L.length, R.length, 1), sz = Math.max(118 * u, Math.min(188 * u, (cx - rr - lewo - 262 * u) / naj)), prz = 5 * u;
    const y = H - (WYS + BELKA) * u + 4 * u; let x = cx - rr - 8 * u - L.length * (sz + prz); G.lx = x;
    for (const p of L) { postaw(p, x, y, sz); x += sz + prz; } x = cx + rr + 8 * u + prz; for (const p of R) { postaw(p, x, y, sz); x += sz + prz; } G.px = x;
    // belka z pozostałymi klawiszami
    const sl = $('.lewe'), sp = $('.prawe'); sl.style.right = `${W - (cx - rr) + 12 * u}px`; sp.style.left = `${cx + rr + 14 * u}px`; const ox = el.getBoundingClientRect().left, sk = P.sk || 1; const slx = (sl.getBoundingClientRect().left - ox) / sk; let konL = Math.min(G.lx, slx) - 14 * u, konP = Math.max(G.px, (sp.getBoundingClientRect().right - ox) / sk) + 14 * u;
    const be = $('.belka'), bw = konP - konL, bh = BELKA * u + 8 * u, g = P.plotno(be, bw, bh); be.style.left = `${konL}px`;
    const ks = wytnij([[2 * u, 9 * u, 1], [bw - 14 * u, 9 * u], [bw - 3 * u, 20 * u, 1], [bw - 8 * u, bh + 3 * u], [9 * u, bh + 3 * u, 1]], u, 5); blacha(g, ks, 0, 6 * u, bw, bh, { rodzaj: 'czarna', ziarno: 9, u, nity: [14 * u], zuzycie: .6, ozdoba: (q) => pasy(q, 0, 0, Math.max(0, Math.min(G.lx - konL + 34 * u, slx - konL - 9 * u)), bh, u, { krok: 12, a: '#a87c16' }) });
    // przyrządy wprost na obrazie
    G.kw = Math.min(330 * u, G.lx - lewo - 8 * u); G.ku = Math.min(1, G.kw / (304 * u)) * u; G.kh = 176 * G.ku; kad.style.left = `${lewo}px`; kad.style.bottom = `${10 * u}px`; kadKlucz = ''; powloka = null;
    G.lu = Math.min(1, (prawo - G.px - 10 * u) / (334 * u)) * u; G.lw = 334 * G.lu; G.lh = 158 * G.lu; lot.style.left = `${prawo - G.lw}px`; lot.style.bottom = `${(konP > prawo - G.lw ? BELKA + 6 : 14) * u}px`;
    wpisy.style.left = `${G.lx}px`; wpisy.style.bottom = `${(WYS + BELKA + 19) * u}px`;
  }
  function postaw(p, x, y, w) {
    const u = G.u, h = WYS * u, rodzaj = PLYTA[p.b.k], waska = w < 160 * u, m = 8 * u; p.w = w; p.gora = GORA[rodzaj](w / u).map(([a, b]) => [a * u, b * u]); p.m = m;
    Object.assign(p.e.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); p.e.classList.toggle('waska', waska); p.e.style.setProperty('--tusz', ['mars', 'rdza', 'morski'].includes(rodzaj) ? '#efe6d6' : '#17120d');
    const g = P.plotno(p.pl, w + 2 * m, h + 2 * m); p.pl.style.left = p.pl.style.top = `${-m}px`; g.translate(m, m);
    const ks = wytnij([...p.gora.map(([a, b]) => [a, b, rodzaj === 'stal' ? 1 : 0]), [w, h], [0, h]], u, +p.b.k * 7);
    blacha(g, ks, 0, 0, w, h, { rodzaj, ziarno: +p.b.k * 13, u, ozdoba: (q) => (rodzaj === 'biala' ? (() => { q.fillStyle = B.granat; q.fillRect(w - 20 * u, 0, 12 * u, h); q.fillStyle = '#b98a35'; q.fillRect(w - 5 * u, 0, 2.2 * u, h); })() : rodzaj === 'dzwig' ? pasy(q, 0, 0, w, 19 * u, u, { krok: 14 }) : rodzaj === 'mars' ? POCHODZENIE.mars(q, 0, 0, w, 60 * u, u) : POCHODZENIE[rodzaj](q, 0, 0, w, h, u)), nity: [h - 6 * u] });
    // nazwa farbą, dopasowana do płyty
    const slowa = p.b.nazwa.split(' '), miejsce = (w / u - (waska ? 55 : 76) - (rodzaj === 'biala' ? 24 : 9)), dl = Math.max(...slowa.map((s) => s.length)), hh = Math.min(slowa.length > 1 ? 14.5 : 21, miejsce / (dl * .84)); p.e.querySelector('.nz').innerHTML = slowa.map((s) => `<span style="display:block;font-size:calc(${hh.toFixed(2)}*var(--u));margin-bottom:.32em">${maluj(s, { h: hh })}</span>`).join('');
  }
  /** Oprawa radaru z trzech niepasujących łuków i szkło kineskopu: raz na rozmiar. */
  function zbudujRadar(m) {
    const u = G.u, ur = G.ur, d = P.plotno(radar, G.rw, G.rh).getTransform().a, cx = G.rw / 2, cy = m + 118 * ur, R = 111 * ur; G.rcy = cy; G.R = R;
    szyba = kanwa(G.rw, G.rh, d); const g = szyba.g; g.beginPath(); g.arc(cx, cy, R + 2 * u, 0, 7); g.fillStyle = '#120a03'; g.fill(); const q = g.createRadialGradient(cx, m + 74 * ur, 0, cx, m + 80 * ur, R * 1.05); q.addColorStop(0, '#5e3a0c'); q.addColorStop(.5, '#331e07'); q.addColorStop(1, '#110a03'); g.fillStyle = q; g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 0; y < G.rh; y += 3 * u) g.fillRect(0, y, G.rw, 1.1 * u); g.restore();
    oprawa = kanwa(G.rw, G.rh, d); const o = oprawa.g, pierscien = (a0, a1, r0, r1) => { const p = new Path2D(); p.arc(cx, cy, r1, a0, a1); p.arc(cx, cy, r0, a1, a0, true); p.closePath(); return p; };
    const kon = Math.asin(Math.min(1, (G.rh - cy) / R)) + .06, A = -Math.PI - kon, C = kon, k1 = -2.2, k2 = -.98;
    const l1 = pierscien(A, k1, R, G.rr + 3 * u), l2 = pierscien(k1, k2, R + 1 * u, G.rr - 1 * u), l3 = pierscien(k2, C, R, G.rr + 7 * u);
    blacha(o, l1, 0, 0, G.rw, G.rh, { rodzaj: 'biala', ziarno: 3, u, nity: false, skala: .8, ozdoba: (z) => { z.strokeStyle = B.granat; z.lineWidth = 2.2 * u; for (const r of [G.rr - 1.5 * u, G.rr - 5.5 * u]) { z.beginPath(); z.arc(cx, cy, r, A, k1); z.stroke(); } } });
    blacha(o, l3, 0, 0, G.rw, G.rh, { rodzaj: 'mars', ziarno: 4, u, nity: false, skala: .7, ozdoba: (z) => { z.strokeStyle = B.cegla; z.lineWidth = 3.4 * u; z.beginPath(); z.arc(cx, cy, G.rr + 1.5 * u, k2, C); z.stroke(); } });
    blacha(o, l2, 0, 0, G.rw, G.rh, { rodzaj: 'dzwig', ziarno: 6, u, nity: false, ozdoba: (z) => { z.fillStyle = '#15110d'; const n = 13; for (let i = 0; i < n; i++) if (i % 2) { const a = k1 + (k2 - k1) * i / n, b = k1 + (k2 - k1) * (i + 1) / n; z.beginPath(); z.arc(cx, cy, G.rr + 9 * u, a + .035, b + .035); z.arc(cx, cy, R - 4 * u, b - .035, a - .035, true); z.fill(); } } });
    for (const [r, a0, a1] of [[(R + G.rr) / 2 - 1.5 * u, A + .08, k1 - .1], [(R + G.rr) / 2 - 1 * u, k2 + .1, C - .06]]) for (let i = 0; i <= 7; i++) { const a = a0 + (a1 - a0) * i / 7; nit(o, cx + Math.cos(a) * r, cy + Math.sin(a) * r, u); }
    for (const a of [k1, k2]) spaw(o, [[cx + Math.cos(a) * (R - 2 * u), cy + Math.sin(a) * (R - 2 * u)], [cx + Math.cos(a) * (G.rr + 8 * u), cy + Math.sin(a) * (G.rr + 8 * u)]], { u, gr: 7, barwa: '#8a7866' });
    szklo(o, cx - 33 * u, m - 11 * u, 66 * u, 25 * u, u, { r: 4, zar: .3 });
  }

  function odswiez() {
    const kl = `${P.W}|${P.H}|${P.u}`; if (kl !== uklad) { uklad = kl; uloz(); }
    for (const p of plyty) {
      const b = p.b, klasa = b.tryb === 'reka' || b.wybrana ? 'reka' : b.tryb === 'auto' ? 'auto' : b.laduje > 0 ? 'czeka' : 'gotowa'; if (klasa !== p.klasa) { if (p.klasa) p.e.classList.remove(p.klasa); p.e.classList.add(klasa); p.klasa = klasa; }
      const s = `${b.zywe}/${b.wszystkie}`; if (p.stan !== s) { p.stan = s; p.lf.querySelectorAll('i').forEach((i, n) => i.classList.toggle('nie', n >= b.zywe)); p.lf.querySelector('span').textContent = b.wszystkie > 1 ? s : ''; }
    }
    const s = S.systemy; for (const [id, jest] of [['tarcze', s.tarcze], ['hiper', s.hiper], ['warp', s.warp > 0], ['skan', s.skan > 0], ['mysliwce', s.mysliwce !== 'w hangarach']]) sys[id].classList.toggle('jest', !!jest);
    const z = sys.mysliwce.querySelector('.ts'), t = s.mysliwce === 'w hangarach' ? '' : s.mysliwce; if (z.textContent !== t) z.textContent = t; z.style.display = t ? '' : 'none';
    const w = S.komunikaty.slice(0, 3), wk = w.map((q) => q.join('|')).join('~'); if (wk !== wpisKlucz) { const nowy = wpisKlucz && !wk.startsWith(wpisKlucz.split('~')[0]); wpisKlucz = wk; wpisy.innerHTML = w.map(([c, q, ton], i) => `<li class="${i === 0 && nowy ? 'nowy' : ''}"><span>${c.slice(3)}</span><span class="${ton}">${q}</span></li>`).join(''); }
  }

  // ---- co klatkę
  function rysujSciegi() {
    const u = G.u; for (const p of plyty) { const m = p.m, g = P.plotno(p.sp, p.w + 2 * m, 34 * u); if (!p.poz) { p.sp.style.left = p.sp.style.top = `${-m}px`; p.poz = 1; } g.translate(m, m); const v = S.gotowosc(p.b); spaw(g, p.gora, { u, postep: v, gr: 7.5, zar: p.klasa === 'reka' || p.klasa === 'gotowa', cichy: p.klasa === 'auto' }); const t = S.napisBroni(p.b); if (p.em.textContent !== t) p.em.textContent = t; }
    const s = S.systemy; sys.skan.style.setProperty('--p', s.skan / 1.8); sys.warp.style.setProperty('--p', s.warp); sys.tarcze.style.setProperty('--p', s.tarcze ? 1 : 0); sys.hiper.style.setProperty('--p', s.hiper ? 1 : 0);
  }
  function rysujRadar() {
    const u = G.u, r = P.radar, g = P.plotno(radar, G.rw, G.rh); g.drawImage(szyba.c, 0, 0, G.rw, G.rh);
    g.save(); g.beginPath(); g.arc(G.rw / 2, G.rcy, G.R, 0, 7); g.clip(); g.translate(0, G.ro); const cx = G.rw / 2;
    // powidok: linia skanu i jej gasnący ogon
    const t = r.t * .85; for (let i = 0; i < 30; i++) { const a = t - i * .05, p = r.rzut(Math.cos(a), Math.sin(a)), q = r.rzut(Math.cos(a - .055), Math.sin(a - .055)), o = r.rzut(0, 0); g.fillStyle = `rgba(255,168,48,${.34 * (1 - i / 30) ** 1.7})`; g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(p.x, p.y); g.lineTo(q.x, q.y); g.fill(); }
    for (const e of r.okregi()) { g.beginPath(); g.ellipse(cx, e.y, e.a, e.b, 0, 0, 7); g.strokeStyle = e.skraj ? 'rgba(255,176,60,.85)' : 'rgba(255,172,60,.62)'; g.lineWidth = (e.skraj ? 1.8 : 1.1) * u; g.setLineDash(e.skraj ? [] : [5 * u, 4 * u]); g.stroke(); g.setLineDash([]); }
    g.strokeStyle = 'rgba(255,165,50,.26)'; g.lineWidth = u; g.beginPath(); for (const [x, y] of [[1, 0], [0, 1]]) { const a = r.rzut(-x, -y), b = r.rzut(x, y); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); } g.stroke();
    const K = r.punkty(), dno = G.rh - G.ro - 9 * u; for (const k of K) if (k.py > dno) k.py = dno;
    // ślady tego, co się rusza
    for (const k of r.lista) if (k.vx) { let s = slady.get(k); if (!s) slady.set(k, (s = { t: -1, p: [] })); if (r.t - s.t > .16) { s.t = r.t; s.p.push([k._x ?? k.x, k._y ?? k.y]); if (s.p.length > 9) s.p.shift(); } s.p.forEach(([x, y], i) => { const d = Math.hypot(x, y) / r.zasieg; if (d > .97) return; const q = r.rzut(x / r.zasieg, y / r.zasieg, 0); g.fillStyle = `rgba(255,170,60,${.05 + i * .035})`; g.beginPath(); g.arc(q.x, q.y, 1.5 * u, 0, 7); g.fill(); }); }
    // im dalej sięga radar, tym mniejsze znaki; to, co i tak zlałoby się w jedną plamę, jest jednym znakiem z liczbą
    const mal = Math.min(1, Math.pow(10 / r.zasieg, .28)), blisko = (10 + 3 * Math.log2(r.zasieg / 5)) * u, grupy = []; for (const k of K) { const maly = k.rodzaj === 'mysliwiec'; if (k.rodzaj === 'okret' || (maly && r.zasieg > 12)) { const q = !k.cel && grupy.find((o) => o.strona === k.strona && !o.cel && o.rodzaj === k.rodzaj && Math.hypot(o.px - k.px, o.py - k.py) < blisko); if (q) { if (maly) continue; q.ile++; q.px += (k.px - q.px) / q.ile; q.py += (k.py - q.py) / q.ile; q.sx += (k.sx - q.sx) / q.ile; q.sy += (k.sy - q.sy) / q.ile; if (k.s > q.s) q.s = k.s; continue; } } k.ile = 1; grupy.push(k); }
    for (const k of grupy) if (Math.abs(k.py - k.sy) > 3 * u && k.rodzaj !== 'rakieta') { g.strokeStyle = k.strona === 'wrak' ? 'rgba(201,178,140,.5)' : `${B[k.strona]}aa`; g.lineWidth = 1.3 * u; g.setLineDash(k.pod ? [2.5 * u, 2.5 * u] : []); g.beginPath(); g.moveTo(k.sx, k.sy); g.lineTo(k.px, k.py); g.stroke(); g.setLineDash([]); g.beginPath(); g.ellipse(k.sx, k.sy, 3 * u, 1.3 * u, 0, 0, 7); g.stroke(); }
    // podpisy okręgów schodzą po promieniu w prawo, każdy przy swoim; skraj z „km” stoi poza dyskiem
    const f = `${12.5 * u}px ${MONO}`, okr = r.okregi(), kr = okr.length > 4 ? 2 : 1; okr.forEach((e, i) => { if (e.skraj) { const q = r.rzut(.7, -.714); pisz(g, `${naTekst(Math.round(e.km))} km`, q.x + 5 * u, q.y + 13 * u, f, B.bursztyn, { obrys: 2 * u, ciemna: '#1a0f04' }); } else if (i % kr === kr - 1 || kr === 1) { const q = r.rzut(.985 * e.km / r.zasieg, -.17 * e.km / r.zasieg); pisz(g, naTekst(Math.round(e.km)), q.x, q.y + 4.5 * u, f, '#e2a045', { obrys: 2.4 * u, os: 'center', ciemna: '#1a0f04' }); } });
    for (const k of grupy) {
      const kat = ((t - Math.atan2(k.y, k.x)) % 6.283 + 6.283) % 6.283, s = (k.klasa === 'superkapitał' ? 6.4 : k.klasa === 'pancernik' ? 6 : k.klasa === 'niszczyciel' ? 5.2 : 4.6) * u * k.s * mal; g.globalAlpha = (k.poza ? .6 : .78) + .22 * Math.exp(-kat * .9);
      if (k.rodzaj === 'mysliwiec') mysliwiec(g, k.strona, k.px, k.py, 3.2 * u * mal, k.kat); else if (k.rodzaj === 'rakieta') { g.fillStyle = '#fff0c8'; g.beginPath(); g.arc(k.px, k.py, 1.9 * u, 0, 7); g.fill(); g.strokeStyle = B.wrog; g.lineWidth = 1.4 * u; g.beginPath(); g.moveTo(k.px, k.py); g.lineTo(k.px + 9 * u, k.py - u); g.stroke(); }
      else if (k.rodzaj === 'stacja') { znak(g, 'neutralny', k.px, k.py, 7 * u, { u: u * .7, gr: 2.4 * u, srodek: true }); } else pelny(g, k.strona, k.px, k.py, k.ile > 1 ? 5.6 * u : s);
      if (k.ile > 1) { const w = k.px > cx; g.globalAlpha = 1; pisz(g, String(k.ile), k.px + (w ? 9 : -9) * u, k.py + 4.6 * u, `700 ${13 * u}px ${MONO}`, B[k.strona], { obrys: 2.4 * u, os: w ? 'left' : 'right', ciemna: '#1a0f04' }); }
      if (k.cel) { const w = 11 * u; g.globalAlpha = 1; chwytRadaru(g, k, w, u); }
    }
    // własny okręt na wierzchu: żółty grot w kursie z ciemną obwódką
    g.globalAlpha = 1; { const o = r.rzut(0, 0), a = S.kurs * Math.PI / 180, n = [[0, 13], [7, -8], [0, -3.4], [-7, -8]].map(([x, y]) => { const X = x * Math.cos(a) + y * Math.sin(a), Y = -x * Math.sin(a) + y * Math.cos(a); return [o.x + X * u, o.y - Y * .62 * u]; }); g.beginPath(); n.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = B.sadza; g.lineWidth = 5.4 * u; g.stroke(); g.fillStyle = B.farba; g.fill(); }
    const ile = [['wrog', 0], ['swoj', 1], ['neutralny', 2]].map(([s, i]) => [s, K.filter((k) => k.strona === s && k.rodzaj === 'okret').length, i]); for (const [s, n, i] of ile) { const x = cx + (i - 1) * 50 * u, y = 48 * u - G.ro; pelny(g, s, x - 9 * u, y, 4.6 * u); pisz(g, String(n), x + 2 * u, y + 5.6 * u, `${16 * u}px ${MONO}`, B[s], { obrys: 2 * u, ciemna: '#1a0f04' }); }
    g.restore(); g.drawImage(oprawa.c, 0, 0, G.rw, G.rh); pisz(g, `${String(Math.round(S.kurs) % 360).padStart(3, '0')}°`, cx + 2 * u, 14 * u + 7.5 * u, `${16 * u}px ${MONO}`, B.bursztyn, { os: 'center' });
  }
  function chwytRadaru(g, k, w, u) { const b = B[k.strona]; g.lineWidth = 2 * u; for (const [c, l] of [[B.sadza, 4.4 * u], [b, 2 * u]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const X = k.px + x * w, Y = k.py + y * w; g.moveTo(X - (x ? x * 4 * u : 4.5 * u), Y - (y ? y * 4 * u : 4.5 * u)); g.lineTo(X, Y); g.lineTo(X - (x ? x * 4 * u : -4.5 * u), Y + (y ? -y * 4 * u : 4.5 * u)); } g.stroke(); } }

  /** Własny okręt w powłoce tarczy. Obrys powłoki powstaje raz z przezroczystości rendera, co procent zmienia się tylko długość jasnego łuku. */
  function rysujKadlub() {
    const u = G.ku, kl = `${Math.round(S.tarcza * 100)}|${Math.round(S.kadlub * 100)}|${okret.complete}`; if (kl === kadKlucz) return; kadKlucz = kl;
    const g = P.plotno(kad, G.kw, G.kh), d = g.getTransform().a, sz = Math.min(244 * u, G.kw - 34 * u), wy = sz * 680 / 1600, ox = (G.kw - sz) / 2, oy = 16 * u;
    if (okret.complete && okret.naturalWidth) {
      if (!powloka) {
        const zrob = (barwa) => { const k = kanwa(G.kw, 140 * u, d), q = k.g; for (const [r, tryb] of [[13 * u, 'source-over'], [9.4 * u, 'destination-out']]) { q.globalCompositeOperation = tryb; for (let i = 0; i < 110; i++) { const a = i / 110 * 6.283; q.drawImage(okret, ox + Math.cos(a) * r, oy + Math.sin(a) * r, sz, wy); } q.drawImage(okret, ox, oy, sz, wy); } q.globalCompositeOperation = 'source-in'; q.fillStyle = barwa; q.fillRect(0, 0, G.kw, 140 * u); return k.c; };
        const cien = kanwa(G.kw, 140 * u, d); cien.g.filter = `blur(${3 * u * d}px) brightness(0)`; for (let i = 0; i < 3; i++) cien.g.drawImage(okret, ox - 8 * u, oy - 8 * u, sz + 16 * u, wy + 16 * u);
        const st = kanwa(G.kw, 140 * u, d); st.g.filter = 'brightness(2.15) contrast(.95) saturate(.9)'; st.g.drawImage(okret, ox, oy, sz, wy); powloka = { pelna: zrob(B.tarcza), pusta: zrob('rgba(150,165,190,.55)'), obwodka: zrob(B.sadza), cien: cien.c, statek: st.c };
      }
      const cx = G.kw / 2, cy = oy + wy / 2, kladz = (c) => g.drawImage(c, 0, 0, G.kw, 140 * u); g.globalAlpha = .8; kladz(powloka.cien); g.globalAlpha = 1; for (const [x, y] of [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) g.drawImage(powloka.obwodka, x * u, y * u, G.kw, 140 * u); kladz(powloka.statek); kladz(powloka.pusta);
      g.save(); g.beginPath(); const a0 = Math.PI / 2, n = 7; for (let i = 0; i < n; i++) { const f0 = i / n + .008, f1 = Math.min(S.tarcza, (i + 1) / n - .008); if (f1 <= f0) continue; for (const s of [1]) { g.moveTo(cx, cy); g.arc(cx, cy, G.kw, a0 + s * f0 * 6.283, a0 + s * f1 * 6.283); g.closePath(); } } g.clip(); kladz(powloka.pelna); g.restore();
    }
    const y = G.kh - 18 * u, x1 = Math.max(4 * u, (G.kw - 292 * u) / 2), x2 = x1 + 156 * u, kol = (x, n, v, b) => { const w = malujNa(g, `${Math.round(v * 100)}%`, x, y, 23 * u, { styl: FARBA, barwa: b, obrys: 3 * u, u }); malujNa(g, n, x + w + 9 * u, y, 11 * u, { barwa: B.krem, obrys: 2.4 * u, u }); spaw(g, [[x, y + 9.5 * u], [x + 136 * u, y + 9.5 * u]], { u, postep: v, gr: 5, barwa: b, obwodka: 2 }); };
    kol(x1, 'Kadłub', S.kadlub, S.kadlub < .4 ? B.wrog : B.krem); kol(x2, 'Tarcza', S.tarcza, B.tarcza);
  }
  /** Prędkość na zegarze z cudzego mostka, wysokość na łacie mierniczej. */
  function rysujLot() {
    const u = G.lu, g = P.plotno(lot, G.lw, G.lh), cx = 110 * u, cy = 112 * u, R = 90 * u, a0 = Math.PI * .97, a1 = Math.PI * 2.03, v = Math.max(0, Math.min(1, S.v / S.vMax)), a = a0 + (a1 - a0) * v;
    const lk = (r, x0, x1, b, w) => { g.beginPath(); g.arc(cx, cy, r, x0, x1); g.strokeStyle = b; g.lineWidth = w; g.stroke(); };
    lk(R, a0, a1, B.sadza, 11 * u); lk(R, a0, a1, 'rgba(120,96,66,.9)', 5 * u); spaw(g, luk(cx, cy, R, a0, a), { u, postep: 1, gr: 6, obwodka: 0, cichy: true });
    for (let i = 0; i <= 14; i++) { const k = a0 + (a1 - a0) * i / 14, d = i % 2 ? 7 : 12, c = Math.cos(k), s = Math.sin(k); g.beginPath(); g.moveTo(cx + c * (R - 7 * u), cy + s * (R - 7 * u)); g.lineTo(cx + c * (R - (7 + d) * u), cy + s * (R - (7 + d) * u)); g.strokeStyle = B.sadza; g.lineWidth = 5 * u; g.stroke(); g.strokeStyle = i >= 12 ? '#ff6a4a' : B.krem; g.lineWidth = 2 * u; g.stroke(); }
    const c = Math.cos(a), s = Math.sin(a); g.lineCap = 'round'; for (const [b, w] of [[B.sadza, 8 * u], [B.zar, 4 * u]]) { g.beginPath(); g.moveTo(cx + c * 63 * u, cy + s * 63 * u); g.lineTo(cx + c * (R + 3 * u), cy + s * (R + 3 * u)); g.strokeStyle = b; g.lineWidth = w; g.stroke(); } g.lineCap = 'butt';
    malujNa(g, String(Math.round(S.v)), cx, cy + 6 * u, 33 * u, { styl: FARBA, os: 'center', barwa: B.krem, obrys: 3.4 * u, u }); malujNa(g, S.podroz ? 'w podróży' : S.systemy.hiper ? 'hipercruise' : S.tryb, cx, cy + 38 * u, 13 * u, { os: 'center', barwa: B.farba, obrys: 2.6 * u, u }); pisz(g, `kurs ${String(Math.round(S.kurs) % 360).padStart(3, '0')}°`, cx, cy - 36 * u, `${13 * u}px ${MONO}`, B.krem, { os: 'center', obrys: 2.4 * u }); pisz(g, 'm/s', cx, cy + 21 * u, `${13 * u}px ${MONO}`, B.krem, { os: 'center', obrys: 2.4 * u });
    // łata: 0 w środku, wysokość ±200 m
    tasma(g, 'wysokość', 224 * u, 13 * u, u, { h: 15, os: 'left' }); const x = 232 * u, y0 = 34 * u, y1 = 148 * u, ym = (y0 + y1) / 2, na = (w) => ym - Math.max(-1, Math.min(1, w / 200)) * (y1 - y0) / 2; g.fillStyle = B.sadza; g.fillRect(x - 3 * u, y0 - 3 * u, 15 * u, y1 - y0 + 6 * u);
    for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#d9cfbd' : B.cegla; g.fillRect(x, y0 + (y1 - y0) * i / 10, 9 * u, (y1 - y0) / 10 + .5); } g.fillStyle = B.sadza; g.fillRect(x - 6 * u, ym - 2.4 * u, 21 * u, 4.8 * u); g.fillStyle = B.krem; g.fillRect(x - 4.5 * u, ym - 1 * u, 18 * u, 2 * u);
    const y = na(S.wys); g.beginPath(); g.moveTo(x + 11 * u, y); g.lineTo(x + 23 * u, y - 8 * u); g.lineTo(x + 23 * u, y + 8 * u); g.closePath(); g.strokeStyle = B.sadza; g.lineWidth = 5 * u; g.lineJoin = 'round'; g.stroke(); g.fillStyle = B.zar; g.fill();
    const yt = Math.max(y0 + 14 * u, Math.min(y1 - 18 * u, y)); { const w = malujNa(g, naTekst(S.wys).replace('−', '-'), x + 28 * u, yt + 6 * u, 17 * u, { styl: FARBA, barwa: B.krem, obrys: 3 * u, u }); pisz(g, 'm', x + 34 * u + w, yt + 6 * u, `${13 * u}px ${MONO}`, B.krem, { obrys: 2.4 * u }); } pisz(g, S.pion ? `${S.pion > 0 ? '▲' : '▼'} ${Math.abs(S.pion)} m/s` : 'równo', x + 28 * u, yt + 24 * u, `${13 * u}px ${MONO}`, B.krem, { obrys: 2.4 * u });
  }

  function rysujSwiat(dt) {
    const u = G.u, g = P.plotno(swiat, P.W, P.H), d = P.mysz.nad && !stan.nadHud ? dopisek(g, u) : null; oznakuj(g, S, P, { u, dt, pas: 250 * u, zakryte: 150 * u, stan, omijaj: d?.pole });
    if (d) celownik(g, u, d);
  }
  /** Dopisek celownika: zawsze w prawym dolnym rogu (przy brzegu ekranu w lewym), zawsze broń i odległość; nazwa okrętu nad nimi nie przesuwa reszty. */
  function dopisek(g, u) {
    const { x, y } = P.mysz, W = S.broniWRece, d = Math.hypot(x - P.W / 2, (y - P.H / 2) / .643) / P.k * mkm, nad = stan.pod && S.kontakty.find((k) => k.nr === stan.pod), odl = nad ? nad.km : d, daleko = W.length > 0 && odl > S.zasieg, lewo = x > P.W - 250 * u, L = [];
    if (nad && nad.nr !== S.cel) L.push({ t: nad.okret.nazwa, b: B[nad.strona], h: 14, y: 5 }); let yy = 27; for (const b of W.slice(0, 2)) { L.push({ t: `${b.k} ${b.krotko}`, b: daleko ? '#ff9a80' : B.farba, h: 13, y: yy, r: b.laduje > 0 ? `${naTekst(b.laduje, 1)} s` : '' }); yy += 20; }
    L.push({ z: km(odl), b: daleko ? '#ff9a80' : B.krem, y: yy + 2 }); if (daleko) L.push({ z: `zasięg ${km(S.zasieg)}`, b: '#ff9a80', y: yy + 21 });
    let sz = 0; for (const l of L) sz = Math.max(sz, l.t ? szerNapisu(l.t, l.h * u) + (l.r ? 62 * u : 0) : l.z.length * 8.6 * u); const tx = lewo ? x - 50 * u : x + 50 * u;
    return { x, y, W, daleko, lewo, tx, L, pole: [(lewo ? tx - sz : x - 44 * u) - 8 * u, y - 44 * u, (lewo ? x + 44 * u : tx + sz) + 8 * u, y + (yy + (daleko ? 30 : 10)) * u] };
  }
  function celownik(g, u, { x, y, W, daleko, lewo, tx, L }) {
    // środek: cztery kreski z szablonu
    for (const [b, w] of [[B.sadza, 6.6 * u], [daleko ? '#ff8a70' : B.farba, 3 * u]]) { g.strokeStyle = b; g.lineWidth = w; g.beginPath(); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + i * 7 * u, y + j * 7 * u); g.lineTo(x + i * 17 * u, y + j * 17 * u); } g.stroke(); }
    g.fillStyle = B.sadza; g.beginPath(); g.arc(x, y, 2.6 * u, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 1.4 * u, 0, 7); g.fill();
    // stan okrętu przy kursorze: tarcza po lewej, kadłub po prawej
    const R = 36 * u, bok = (a0, a1, v, b) => { g.beginPath(); g.arc(x, y, R, Math.min(a0, a1), Math.max(a0, a1)); g.strokeStyle = B.sadza; g.lineWidth = 8 * u; g.stroke(); g.strokeStyle = 'rgba(190,170,140,.4)'; g.lineWidth = 3.4 * u; g.stroke(); const e = a0 + (a1 - a0) * v; g.beginPath(); g.arc(x, y, R, Math.min(a0, e), Math.max(a0, e)); g.strokeStyle = b; g.lineWidth = 4 * u; g.stroke(); };
    bok(Math.PI * .80, Math.PI * 1.36, S.tarcza, B.tarcza); bok(Math.PI * .20, -Math.PI * .36, S.kadlub, B.krem);
    // ładowanie broni w ręce: ścieg na dole
    W.slice(0, 3).forEach((b, i) => spaw(g, luk(x, y, R + i * 11 * u, Math.PI * .75, Math.PI * .25, undefined, 24), { u, postep: S.gotowosc(b), gr: 6, zar: true }));
    const os = lewo ? 'right' : 'left'; for (const l of L) { if (l.z) { pisz(g, l.z, tx, y + l.y * u, `${14.5 * u}px ${MONO}`, l.b, { obrys: 2.6 * u, os }); continue; } const w = malujNa(g, l.t, tx, y + l.y * u, l.h * u, { barwa: l.b, obrys: 2.6 * u, os, u }); if (l.r) pisz(g, l.r, tx + (lewo ? -1 : 1) * (w + 9 * u), y + l.y * u, `${13.5 * u}px ${MONO}`, B.krem, { obrys: 2.4 * u, os }); }
  }
  const stan = { nadHud: false, pod: null, cel: null, n: 0 };
  return {
    el, odswiez, stan,
    klatka(dt) { rysujSwiat(dt); rysujSciegi(); rysujRadar(); rysujKadlub(); rysujLot(); },
    ruch(e) { stan.nadHud = !!e.target.closest('.hud'); el.style.cursor = stan.nadHud ? '' : 'none'; const p = P.punkt(e); stan.pod = stan.nadHud ? null : podMysza(S, P, p, G.u); if (stan.pod !== S.najechany) S.akcja('najedz', stan.pod); },
    klik(e) { const p = P.punkt(e); if (e.target === radar) { const k = P.radar.trafienie(p.x - G.rx, p.y - G.ry - G.ro, 18 * G.u); if (k) S.akcja('cel', k.nr); return; } if (e.target.closest('.hud')) return; const nr = podMysza(S, P, p, G.u); if (nr) S.akcja('cel', nr); else S.akcja('strzal'); },
    kolko(e) { if (e.target === radar) P.radar.kolko(e.deltaY); }
  };
}
export function podMysza(S, P, p, u) { let n = null, d = Infinity; for (const k of S.kontakty) { const q = P.pole(k); if (!q || !q.wKadrze) continue; const m = 12 * u; if (p.x > q.x0 - m && p.x < q.x1 + m && p.y > q.y0 - m && p.y < q.y1 + m) { const o = Math.hypot(p.x - q.cx, p.y - q.cy); if (o < d) { d = o; n = k.nr; } } } return n; }

/**
 * Znaki okrętów w kadrze i przy krawędziach. o: { u, dt, stan, pas — jak wysoko nad dołem staje grot [px], zakryte — pas przyrządów na dole, panele — prostokąty
 * [x0, y0, x1, y1] zasłonięte przez interfejs; okręt pod przyrządem albo panelem dostaje grot jak ten spoza kadru, bezTabliczki, omijaj — prostokąt dopisku
 * celownika, któremu tabliczka celu schodzi z drogi, luz — dodatkowy odstęp grotów [px] }. Odległość stoi obok grotu, od środka ekranu, więc stos grotów
 * rozsuwa się tylko o wysokość wiersza.
 */
export function oznakuj(g, S, P, { u, dt, pas, stan, panele = [], zakryte = 0, bezTabliczki = false, omijaj = null, luz = 0 }) {
  if (stan.cel !== S.cel) { stan.cel = S.cel; stan.n = 0; stan.karta = null; } stan.n = Math.min(1, stan.n + dt / .2);
  const n = 1 - (1 - stan.n) ** 3, miejsca = [], groty = [], cx = P.W / 2, cy = P.H / 2, mx = 40 * u, gora = 34 * u, dol = P.H - pas - 22 * u;
  for (const k of S.kontakty) {
    const q = P.pole(k); if (!q) continue; const cel = k.nr === S.cel, pek = k.kadlub < .6, pod = panele.some((r) => q.cx > r[0] && q.cx < r[2] && q.cy > r[1] && q.cy < r[3]);
    if (!q.wKadrze || pod || q.cy > P.H - zakryte) {
      let l = 0, p = 0; for (const r of panele) { if (r[2] < cx && (pod || r[0] < 60 * u)) l = Math.max(l, r[2]); if (r[0] > cx && (pod || r[2] > P.W - 60 * u)) p = Math.max(p, P.W - r[0]); }
      const dx = q.cx - cx, dy = q.cy - cy, X = dx < 0 ? cx - l - mx : cx - p - mx, t = Math.min(X / Math.abs(dx || 1e-6), (dy < 0 ? cy - gora : dol - cy) / Math.abs(dy || 1e-6)), x = cx + dx * t, bok = Math.abs(Math.abs(x - cx) - X) < 1;
      groty.push({ k, q, cel, pek, x, y: cy + dy * t, bok: bok ? (dx < 0 ? 'l' : 'p') : dy < 0 ? 'g' : 'd', skraj: Math.round(bok ? x : dy), wys: (cel ? 44 : 34) * u + luz, szer: 96 * u + luz }); continue;
    }
    const sz = q.x1 - q.x0, wy = q.y1 - q.y0, daleki = Math.max(sz, wy) < 54 * u, r = daleki ? Math.max(16 * u, Math.max(sz, wy) * .5 + 7 * u) : 12 * u, x = q.cx, y = daleki ? q.cy : Math.max(20 * u, q.y0 - r - 2 * u);
    if (cel) {
      chwyt(g, k.strona, { x0: Math.max(24 * u, q.x0), y0: Math.max(24 * u, q.y0), x1: Math.min(P.W - 24 * u, q.x1), y1: Math.min(P.H - 24 * u, q.y1) }, { u, n });
      if (!bezTabliczki) kartaCelu(g, S, P, k, q, { u, dt, n, stan, omijaj, dol: P.H - pas });
    } else {
      // blisko: znak siedzi na górnej krawędzi okrętu, krótka kreska prowadzi do kadłuba, więc wiadomo, czyj jest
      if (!daleki) { const y0 = y + r + 1 * u, y1 = Math.max(y0 + 5 * u, q.y0 + Math.min(26 * u, wy * .3)); for (const [b, w] of [[B.sadza, 6.4 * u], [B[k.strona], 2.8 * u]]) { g.strokeStyle = b; g.lineWidth = w; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1 + (b === B.sadza ? 1.6 * u : 0)); g.stroke(); } }
      znak(g, k.strona, x, y, r, { u, gr: 4 * u, pekniety: pek });
      const t = stan.pod === k.nr && !omijaj ? `${k.okret.nazwa} ${km(k.km)}` : k.strona === 'wrog' ? km(k.km) : '', lewo = x + r + (24 + t.length * 8.6) * u > P.W; if (t) pisz(g, t, x + (r + 10 * u) * (lewo ? -1 : 1), y + 5 * u, `${14 * u}px ${MONO}`, B.krem, { obrys: 2.6 * u, os: lewo ? 'right' : 'left' });
      if (pek) spaw(g, [[x - 19 * u, y - r - 10 * u], [x + 19 * u, y - r - 10 * u]], { u, postep: k.kadlub, gr: 4.8, barwa: B[k.strona], obwodka: 2 });
    }
    miejsca.push({ k, q, x, y, r, cel, daleki });
  }
  rozsun(groty, 'y', 'wys', gora, dol, (e) => e.bok === 'l' || e.bok === 'p'); rozsun(groty, 'x', 'szer', mx + 40 * u, P.W - mx - 40 * u, (e) => e.bok === 'g' || e.bok === 'd');
  for (const e of groty) {
    const { k, x, y, bok, cel } = e, r = 12 * u; grot(g, k.strona, x, y, Math.atan2(e.q.cy - y, e.q.cx - x), r, { u, cel, pekniety: e.pek }); const f = `${14 * u}px ${MONO}`, o = { obrys: 2.6 * u };
    if (bok === 'l' || bok === 'p') { const s = bok === 'l' ? 1 : -1, tx = x + s * (r + 12 * u), os = bok === 'l' ? 'left' : 'right'; if (cel) malujNa(g, k.okret.nazwa, tx, y - 2 * u, 12 * u, { barwa: B[k.strona], obrys: 2.4 * u, os, u }); pisz(g, km(k.km), tx, y + (cel ? 16 : 5) * u, f, B.krem, { ...o, os }); }
    else { const s = bok === 'g' ? 1 : -1; if (cel) malujNa(g, k.okret.nazwa, x, y + s * 30 * u + (s < 0 ? -10 : 8) * u, 12 * u, { barwa: B[k.strona], obrys: 2.4 * u, os: 'center', u }); pisz(g, km(k.km), x, y + s * (cel ? 45 : 30) * u + (s < 0 ? (cel ? -14 : 8) : 6) * u, f, B.krem, { ...o, os: 'center' }); }
    miejsca.push({ k, x, y, r, poza: true, bok });
  }
  return miejsca;
}
/** Groty jednej krawędzi: kolejność zostaje, sąsiedzi odsuwają się na pełną wysokość wiersza, całość mieści się między `od` i `do`. */
function rozsun(L, os, miara, od, kres, czyj) {
  const w = L.filter(czyj).sort((a, b) => a.skraj - b.skraj || a[os] - b[os]);
  for (let i = 0; i < w.length;) { let j = i; while (j < w.length && w[j].skraj === w[i].skraj) j++; const G = w.slice(i, j); i = j;
    for (let k = 0; k < 12; k++) for (let a = 1; a < G.length; a++) { const brak = (G[a - 1][miara] + G[a][miara]) / 2 - (G[a][os] - G[a - 1][os]); if (brak > .01) { G[a - 1][os] -= brak / 2; G[a][os] += brak / 2; } }
    let d = Math.max(0, od - G[0][os]); for (const e of G) e[os] += d; d = Math.max(0, G[G.length - 1][os] - kres); for (const e of G) e[os] -= d; }
}
/** Tabliczka celu: po prawej okrętu; gdy stanąłby na niej dopisek celownika, schodzi płynnie na inną stronę i zostaje tam, póki ma wolne. */
function kartaCelu(g, S, P, k, q, { u, dt, n, stan, omijaj, dol }) {
  const w = szerTabliczki(k, u) + 12 * u, h = 72 * u, yy = Math.max(16 * u, Math.min(dol - h - 12 * u, q.cy - 34 * u)), miejsca = [[q.x1 + 30 * u, yy], [q.x0 - 24 * u - w, yy], [q.cx - w / 2, q.y0 - h - 40 * u], [q.cx - w / 2, q.y1 + 40 * u]];
  const wolne = ([x, y]) => x > 8 * u && x + w < P.W && y > 8 * u && y + h < dol && !(omijaj && x < omijaj[2] && x + w > omijaj[0] && y < omijaj[3] && y + h > omijaj[1]);
  let c = stan.karta; if (!c) c = stan.karta = { i: Math.max(0, miejsca.findIndex(wolne)), dx: null, dy: 0 }; if (!wolne(miejsca[c.i])) { const j = miejsca.findIndex(wolne); if (j >= 0) c.i = j; }
  const [x, y] = miejsca[c.i], X = Math.max(8 * u, Math.min(P.W - w, x)) - q.cx, Y = y - q.cy, e = c.dx === null ? 1 : 1 - Math.exp(-dt * 16); c.dx = (c.dx ?? X) + (X - (c.dx ?? X)) * e; c.dy += (Y - c.dy) * e;
  g.save(); g.globalAlpha = n; tabliczka(g, k, q.cx + c.dx, q.cy + c.dy, u); g.restore();
}
