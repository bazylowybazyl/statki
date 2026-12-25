// ZŁOMIARZE — MAPA: stół traserski. Ciemna blacha, orbity zarysowane kredą, Słońce jak otwarty piec, w jego świetle kule planet. Trasa to spaw.
import { CIALA, FLOTY, MIEJSCE_GRACZA, PAS, PUNKTY, cialo } from '../dane.js';
import { B, FARBA, blacha, kanwa, los, maluj, malujNa, pasy, pisz, spaw, szerNapisu, wytnij } from './zlomiarze-blacha.js';
import { MONO, RING_SVG, pelny, znakRingu } from './zlomiarze-znaki.js';
import { glowny, maly, sciana } from './zlomiarze-panele.js';

export const cssMapa = `
.mapa{position:absolute;left:0;top:0;cursor:grab}.mapa.chwyt{cursor:grabbing}
.lista{position:absolute;left:calc(17*var(--u));top:calc(64*var(--u));width:calc(306*var(--u))}
.lista button{position:relative;display:flex;align-items:center;gap:calc(10*var(--u));width:100%;height:calc(43*var(--u));padding:0 calc(11*var(--u));color:${B.bursztyn};font:calc(16*var(--u))/1 ${MONO};transition:background .15s,color .15s}
.lista button i{width:calc(15*var(--u));height:calc(15*var(--u));border-radius:50%;flex:none;box-shadow:inset calc(-4*var(--u)) calc(-3*var(--u)) calc(5*var(--u)) #000a}
.lista button i.port{border-radius:0;background:none!important;box-shadow:none;width:calc(24*var(--u));height:calc(20*var(--u));margin:0 calc(-5*var(--u)) 0 calc(-4*var(--u))}.lista button i.port svg{display:block;width:100%;height:100%}
.lista button i.pas{border-radius:calc(3*var(--u));background:#97826a;transform:rotate(24deg) scale(.82)}
.lista button span{margin-left:auto;font-size:calc(14*var(--u));color:#d3922c}
.lista button:hover{background:#ffb52e24}
.lista button.jest{background:${B.bursztyn};color:#1a0f02}.lista button.jest span{color:#3c2404}
.opis{position:absolute;left:calc(24*var(--u));top:calc(92*var(--u));font-size:calc(17*var(--u))!important}
.dane{position:absolute;left:calc(22*var(--u));top:calc(136*var(--u));right:calc(22*var(--u));height:calc(224*var(--u));padding:calc(13*var(--u)) calc(17*var(--u));display:flex;flex-direction:column;gap:calc(8*var(--u));animation:wejscie .2s ease-out}
.dane div{display:flex;justify-content:space-between;gap:calc(12*var(--u))}
.dane div.dl{display:block;line-height:1.45}
.dane big{font-size:calc(26*var(--u));line-height:1.1}
.dane .kr2{border-top:calc(1*var(--u)) solid #ffb52e33;padding-top:calc(8*var(--u));margin-top:calc(1*var(--u))}
.dane .zost{align-items:baseline}.dane .zost big{font-size:calc(56*var(--u));font-weight:700;line-height:1}
.dane canvas.pasek{display:block;margin:calc(2*var(--u)) 0 calc(6*var(--u))}
.rada{position:absolute;bottom:calc(20*var(--u));left:0;right:0;display:flex;justify-content:center;gap:calc(26*var(--u));font:calc(13.5*var(--u))/1 ${MONO};color:#cdbfa8;-webkit-text-stroke:calc(3*var(--u)) ${B.sadza};paint-order:stroke;pointer-events:none}
.rada span{display:flex;align-items:center;gap:calc(8*var(--u))}
`;
const WYSOKI = 64 + 11 * 43 + 58;
/** Tyle trwa podróż w scenie pokazu (`S.krok`: t rośnie o 1/24 na sekundę); w grze liczbę poda pilot automatyczny. */
const CZAS_LOTU = 24;

/** Kula planety: raz namalowana faktura (pasy albo plamy) i światło od strony Słońca co klatkę. */
function faktury() {
  const w = {}; for (const k of CIALA) { if (k.id === 'sun') continue; const c = new OffscreenCanvas(128, 128), g = c.getContext('2d'), r = los(k.id.length * 91 + k.R); g.beginPath(); g.arc(64, 64, 64, 0, 7); g.clip(); g.fillStyle = k.barwa; g.fillRect(0, 0, 128, 128);
    if (k.R > 9000) for (let y = 0; y < 128;) { const h = 4 + r() * 13; g.fillStyle = r() < .5 ? 'rgba(60,30,10,.26)' : 'rgba(255,248,230,.24)'; g.globalAlpha = k.id === 'uranus' || k.id === 'neptune' ? .35 : 1; g.beginPath(); g.ellipse(64, y - 26, 90, h * .5 + 26, 0, 0, 3.15); g.fill(); y += h * 1.5; } else for (let i = 0; i < 26; i++) { g.fillStyle = k.id === 'earth' ? (r() < .55 ? 'rgba(92,110,66,.75)' : 'rgba(240,246,250,.55)') : r() < .5 ? 'rgba(40,22,12,.22)' : 'rgba(255,244,224,.2)'; g.beginPath(); g.ellipse(r() * 128, r() * 128, 4 + r() * 20, 3 + r() * 9, r() * .8 - .4, 0, 7); g.fill(); }
    if (k.id === 'jupiter') { g.globalAlpha = 1; g.fillStyle = '#b1573b'; g.beginPath(); g.ellipse(84, 82, 13, 7, 0, 0, 7); g.fill(); } if (k.id === 'mars') { g.fillStyle = '#f2ece4'; g.beginPath(); g.ellipse(64, 3, 22, 8, 0, 0, 7); g.fill(); } w[k.id] = c; } return w;
}

export function mapa({ korzen, S, P }) {
  const el = korzen.ownerDocument.createElement('div'); el.className = 'ekran'; korzen.append(el);
  el.innerHTML = `<canvas class="mapa"></canvas>
   <div class="panel cele"><canvas class="sciana"></canvas><span class="t" style="left:calc(22*var(--u));top:calc(24*var(--u));font-size:calc(21*var(--u));color:#17120d">${maluj('Cele podróży', { h: 21 })}</span><div class="lista">${S.cele.map((id) => { const c = cialo(id); return `<button data-a="miejsce" data-s="${id}"><i class="${c.rodzaj}" style="background-color:${c.barwa || ''}">${c.rodzaj === 'port' ? RING_SVG : ''}</i>${c.nazwa}<span>${S.odleglosc(c.id)}</span></button>`; }).join('')}</div>
     ${maly('B', 'Wyżej', 'data-a="nastepneMiejsce" data-n="-1"', 'left:calc(18*var(--u));bottom:calc(20*var(--u))')}${maly('N', 'Niżej', 'data-a="nastepneMiejsce" data-n="1"', 'left:calc(122*var(--u));bottom:calc(20*var(--u))')}${maly('M', 'Zamknij', 'data-a="ekran" data-s="walka"', 'left:calc(218*var(--u));bottom:calc(20*var(--u))')}</div>
   <div class="panel karta"><canvas class="sciana"></canvas><span class="t nazwa"></span><i class="ts opis"></i><div class="szk dane"></div></div>
   <div class="rada"><span>przeciągnij: obrót</span><span>kółko: zbliżenie</span><canvas class="leg"></canvas></div>`;
  const $ = (s) => el.querySelector(s), c = $('.mapa'), cele = $('.cele'), karta = $('.karta'), nazwa = $('.nazwa'), opis = $('.opis'), dane = $('.dane'), G = {}, leci = glowny(P, karta, { akcja: 'lec' }), kule = faktury();
  const pamiec = new Map(); let uklad = '', blat = null, byl = null, kl = '', pierwszy = true; const skaly = (() => { const r = los(5), w = []; for (let i = 0; i < 1100; i++) { const a = r() * 6.283, d = PAS.od + (PAS.do - PAS.od) * (r() + r()) / 2; w.push({ p: [Math.cos(a) * d, Math.sin(a) * d, (r() - .5) * .022], s: .5 + r() * r() * 2.6, k: r() * 6.3, j: r() }); } return w; })();
  const gracz = MIEJSCE_GRACZA[S.id], punkty = [...CIALA.filter((k) => k.id !== 'sun'), ...PUNKTY];

  function uloz() {
    const u = P.u, W = P.W, H = P.H, cx = W / 2; G.u = u; const lewo = Math.max(P.x0, 0) + 26 * u, prawo = W - lewo, Hu = H / u, ly = Math.max(20, (Hu - WYSOKI) / 2 - 20);
    Object.assign(cele.style, { left: `${lewo}px`, top: `${ly * u}px`, width: `${340 * u}px`, height: `${WYSOKI * u}px` });
    sciana(P, $('.cele .sciana'), 340, WYSOKI, [
      { rodzaj: 'rdza', ziarno: 3, P: [[4, 40, 0], [336, 40, 0], [336, WYSOKI - 14, 1], [310, WYSOKI, 1], [0, WYSOKI - 4, 1]], nity: [WYSOKI - 13] },
      { rodzaj: 'dzwig', ziarno: 11, P: [[0, 14, 0], [18, 0, 1], [250, 3, 0], [250, 56, 0], [0, 56, 0]], nity: [], ozdoba: (g, z) => pasy(g, 0, 0, 250 * z, 13 * z, z, { krok: 12 }) },
      { rodzaj: 'mars', ziarno: 8, P: [[252, 10, 1], [330, 6, 0], [340, 18, 0], [340, 56, 0], [252, 56, 0]], nity: [], ozdoba: (g, z) => { g.fillStyle = B.cegla; g.fillRect(250 * z, 26 * z, 100 * z, 9 * z); } }
    ], { spawy: [[251, 8, 251, 56], [0, 57, 340, 57]], okna: [[12, 62, 316, 11 * 43 + 4]], lampa: [150, 0, 420, .8] });
    Object.assign(karta.style, { left: `${prawo - 400 * u}px`, top: `${ly * u}px`, width: `${400 * u}px`, height: `${498 * u}px` });
    sciana(P, $('.karta .sciana'), 400, 498, [
      { rodzaj: 'mars', ziarno: 21, P: [[0, 122, 0], [400, 122, 0], [396, 494, 1], [30, 498, 1], [4, 478, 0]], nity: [489], ozdoba: (g, z) => { g.fillStyle = B.cegla; g.fillRect(0, 371 * z, 400 * z, 6 * z); } },
      { rodzaj: 'biala', ziarno: 5, P: [[0, 16, 0], [16, 0, 0], [330, 0, 1], [344, 12, 0], [400, 12, 0], [400, 124, 0], [0, 124, 0]], nity: [], ozdoba: (g, z) => { g.fillStyle = B.granat; g.fillRect(372 * z, 0, 14 * z, 124 * z); g.fillStyle = '#b98a35'; g.fillRect(391 * z, 0, 2.4 * z, 124 * z); } }
    ], { spawy: [[0, 125, 400, 125]], okna: [[18, 134, 364, 228]], lampa: [200, 0, 460, .45] });
    leci.postaw(18, 389, 364, 80);
    // blat: raz namalowana blacha z rysami, bez niczego, co udaje informację
    blat = kanwa(W, H, Math.min(1, 1600 / W)); const g = blat.g; blacha(g, wytnij([[-9, -9], [W + 9, -9], [W + 9, H + 9], [-9, H + 9]], u, 1), 0, 0, W, H, { rodzaj: 'czarna', ziarno: 12, u, skala: 5.4, nity: false, zuzycie: .5, obrys: 0, przygas: .42 });
    const q = g.createRadialGradient(cx, H / 2, H * .3, cx, H / 2, W * .62); q.addColorStop(0, 'rgba(6,4,3,0)'); q.addColorStop(1, 'rgba(6,4,3,.86)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    G.lewy = lewo + 340 * u; G.prawy = prawo - 400 * u; P.mapa.pole(W, H, (G.lewy + G.prawy) / 2, H / 2);      // środek mapy to środek wolnego blatu, nie ekranu
    const l = $('.leg'), lg = P.plotno(l, 330 * u, 20 * u); [['wrog', 'wróg'], ['swoj', 'swój'], ['neutralny', 'neutralny']].forEach(([s, n], i) => { const x = [8, 92, 176][i] * u; pelny(lg, s, x, 10 * u, 5 * u); pisz(lg, n, x + 14 * u, 14.5 * u, `${13.5 * u}px ${MONO}`, '#cdbfa8'); });
  }
  const zoomDla = (id) => ({ jupiter: 1.7, saturn: 1.5, uranus: 1.3, neptune: 1.2, luna: 4.6, start: 3.4, earth: 3.2 }[id] || 2.3);
  function odswiez() {
    const k = `${P.W}|${P.H}|${P.u}`; if (k !== uklad) { uklad = k; uloz(); kl = ''; }
    if (byl !== S.miejsce) { byl = S.miejsce; const c = cialo(byl), G2 = pierwszy ? [c.p.map((v, i) => (v + gracz[i]) / 2), 2.7] : [c.p, zoomDla(byl)]; P.mapa.lec(...G2); if (pierwszy) { P.mapa.zoom = 1.2; pierwszy = false; } for (const b of el.querySelectorAll('.lista button')) b.classList.toggle('jest', b.dataset.s === byl); }
    const c = cialo(S.podroz ? S.podroz.cel : S.miejsce), q = `${c.id}|${!!S.podroz}`; if (q === kl) return; kl = q; const h = Math.min(36, 330 / (c.nazwa.length * .98));
    nazwa.style.cssText = `left:calc(24*var(--u));top:calc(${80 - h}*var(--u));font-size:calc(${h}*var(--u));color:#17120d`; nazwa.innerHTML = maluj(c.nazwa, { styl: FARBA, h }); opis.textContent = c.opis;
    const w = (n, v) => `<div><span class="cicho">${n}</span><span>${v}</span></div>`, naped = /tys|mln/.test(S.odleglosc(c.id)) ? 'warp' : 'hipercruise', fl = bliskie(c);
    dane.innerHTML = S.podroz ? `<div class="zost"><span class="cicho">Zostało</span><big></big></div><canvas class="pasek"></canvas>${w('Napęd', naped)}${w('Cała droga', S.odleglosc(c.id))}`
      : `<div><span class="cicho">Odległość</span><big>${S.odleglosc(c.id)}</big></div>${w('Czas lotu', `${CZAS_LOTU} s`)}${w('Napęd', naped)}${c.rodzaj === 'planeta' ? w('Lądowanie', c.lad ? 'tak' : 'nie') : ''}${c.ksiezyce ? `<div class="dl malo"><span class="cicho">Księżyce </span>${c.ksiezyce.join(', ')}</div>` : ''}<div class="kr2">${fl ? '<span class="cicho">Floty przy celu</span>' : '<span class="cicho">Floty przy celu</span><span>brak</span>'}</div>${fl}`;
    dane.style.animation = 'none'; dane.offsetWidth; dane.style.animation = '';
    leci.ustaw(S.podroz ? 'Przerwij' : 'TRAVEL TO', { h: 27 });
  }

  /** Kto stoi przy celu: znak strony, nazwa i liczba okrętów. */
  const bliskie = (c) => FLOTY.filter((f) => Math.hypot(f.p[0] - c.p[0], f.p[1] - c.p[1]) < .085).map((f) => `<div style="color:${B[f.strona]}"><span>${{ wrog: '◆', swoj: '●', neutralny: '■' }[f.strona]} ${f.nazwa}</span><span>${f.ile} okr.</span></div>`).join('');
  function kula(g, k, e, r, sl, u) {
    const dx = sl.x - e.x, dy = sl.y - e.y, d = Math.hypot(dx, dy) || 1, lx = dx / d, ly = dy / d; g.save(); g.beginPath(); g.arc(e.x, e.y, r + 2 * u, 0, 7); g.fillStyle = '#070403'; g.fill();
    const pier = (przod) => { if (!k.pierscien) return; const sk = Math.sin(P.mapa.kat), n = 7; for (let i = 0; i <= n; i++) { const a = r * (k.pierscien[0] + (k.pierscien[1] - k.pierscien[0]) * i / n); g.beginPath(); if (k.pion) g.ellipse(e.x, e.y, a * .3, a, .25, przod ? -1.57 : 1.57, przod ? 1.57 : 4.71); else g.ellipse(e.x, e.y, a, a * sk, 0, przod ? 0 : Math.PI, przod ? Math.PI : Math.PI * 2); g.strokeStyle = i === 4 ? 'rgba(60,44,28,.5)' : k.barwa; g.globalAlpha = .75; g.lineWidth = r * (k.pierscien[1] - k.pierscien[0]) / n * .8; g.stroke(); } g.globalAlpha = 1; };
    pier(false); g.save(); g.beginPath(); g.arc(e.x, e.y, r, 0, 7); g.clip(); g.drawImage(kule[k.id], e.x - r, e.y - r, 2 * r, 2 * r);
    const c = g.createRadialGradient(e.x + lx * r * .75, e.y + ly * r * .75, r * .1, e.x + lx * r * .45, e.y + ly * r * .45, r * 1.62); c.addColorStop(0, 'rgba(255,236,196,.38)'); c.addColorStop(.32, 'rgba(20,10,4,0)'); c.addColorStop(.72, 'rgba(8,4,2,.72)'); c.addColorStop(1, 'rgba(5,3,2,.94)'); g.fillStyle = c; g.fillRect(e.x - r, e.y - r, 2 * r, 2 * r); g.restore(); pier(true); g.restore();
  }
  const promien = (k, e, u) => Math.min(120 * u, (4.5 + 13 * Math.sqrt(k.R / 14158)) * u * Math.pow(P.mapa.zoom, .62) * Math.pow(e.s, .7));
  function klatka(dt = 0) {
    const brak = .44 - P.mapa._kat; if (brak > 0) P.mapa.obroc(0, brak / .004);      // nie bardziej płasko niż 25°: niżej planety i podpisy schodzą się w jedną kreskę
    const u = G.u, W = P.W, H = P.H, M = P.mapa, g = P.plotno(c, W, H); g.drawImage(blat.c, 0, 0, W, H); if (!M._k) return;
    const sl = M.rzut([0, 0, 0]), z = Math.pow(M.zoom, .5);
    // żar pieca na blacie
    let q = g.createRadialGradient(sl.x, sl.y, 0, sl.x, sl.y, H * .72 * z); q.addColorStop(0, 'rgba(255,150,50,.42)'); q.addColorStop(.25, 'rgba(220,96,24,.16)'); q.addColorStop(1, 'rgba(160,60,10,0)'); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(0, 0, W, H); g.restore();
    // orbity kredą
    g.lineWidth = 1.3 * u; for (const k of CIALA) { if (k.id === 'sun' || k.przy) continue; const r = Math.hypot(k.p[0], k.p[1]), w = M.okrag(r), jest = k.id === S.miejsce; g.strokeStyle = jest ? 'rgba(255,205,110,.75)' : 'rgba(240,225,200,.27)'; g.setLineDash([26 * u, 2 * u, 9 * u, 3 * u, 41 * u, 2 * u]); g.beginPath(); let pr = false; for (const [x, y, gg] of w) { if (gg < .3) { pr = false; continue; } pr ? g.lineTo(x, y) : g.moveTo(x, y); pr = true; } g.stroke(); } g.setLineDash([]);
    // pas: pierścień skał, od strony Słońca jaśniejszych
    for (const s of skaly) { const e = M.rzut(s.p); if (!e.przed || e.x < -20 || e.x > W + 20 || e.y < -20 || e.y > H + 20) continue; const r = s.s * 1.5 * u * z * e.s, a = Math.atan2(sl.y - e.y, sl.x - e.x); g.fillStyle = s.j < .3 ? '#6d5a49' : s.j < .7 ? '#54453a' : '#7f6c58'; g.beginPath(); for (let i = 0; i < 6; i++) { const f = s.k + i * 1.047, R = r * (.75 + ((i * 7 + s.j * 10) % 3) * .2); i ? g.lineTo(e.x + Math.cos(f) * R, e.y + Math.sin(f) * R) : g.moveTo(e.x + Math.cos(f) * R, e.y + Math.sin(f) * R); } g.fill(); if (r > 1.6 * u) { g.fillStyle = 'rgba(255,200,130,.42)'; g.beginPath(); g.arc(e.x + Math.cos(a) * r * .4, e.y + Math.sin(a) * r * .4, r * .42, 0, 7); g.fill(); } }
    // Słońce: otwarte palenisko
    const rs = 20 * u * z; q = g.createRadialGradient(sl.x, sl.y, rs * .2, sl.x, sl.y, rs * 3.4); q.addColorStop(0, 'rgba(255,240,205,1)'); q.addColorStop(.26, 'rgba(255,205,110,1)'); q.addColorStop(.33, 'rgba(255,130,34,.6)'); q.addColorStop(1, 'rgba(255,90,10,0)'); g.fillStyle = q; g.beginPath(); g.arc(sl.x, sl.y, rs * 3.4, 0, 7); g.fill();
    // trasa: przed startem kreda, w podróży ścieg z żarem na czole
    const C = cialo(S.podroz ? S.podroz.cel : S.miejsce), tr = [], dl = Math.hypot(C.p[0] - gracz[0], C.p[1] - gracz[1]); for (let i = 0; i <= 48; i++) { const t = i / 48, w = [0, 1, 2].map((j) => gracz[j] + (C.p[j] - gracz[j]) * t); w[2] += Math.sin(t * Math.PI) * Math.min(.16, dl * .22); const e = M.rzut(w); if (e.przed) tr.push([e.x, e.y]); }
    if (tr.length > 2) { if (S.podroz) spaw(g, tr, { u, postep: S.podroz.t, gr: 7 }); else { g.setLineDash([9 * u, 7 * u]); for (const [b, w] of [[B.sadza, 6 * u], [B.farba, 2.6 * u]]) { g.strokeStyle = b; g.lineWidth = w; g.beginPath(); tr.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } g.setLineDash([]); } }
    // ciała od najdalszych
    G.ciala = []; const lista = CIALA.filter((k) => k.id !== 'sun').map((k) => ({ k, e: M.rzut(k.p) })).filter((o) => o.e.przed).sort((a, b) => b.e.g - a.e.g), podpisy = [], ksiez = [];
    for (const { k, e } of lista) {
      const r = promien(k, e, u), jest = k.id === C.id; if (k.przy && Math.hypot(e.x - M.rzut(cialo(k.przy).p).x, e.y - M.rzut(cialo(k.przy).p).y) < 26 * u) continue; kula(g, k, e, r, sl, u);
      if (k.ring) { const a = r * 1.75; for (const [b, w] of [[B.sadza, 5.4 * u], ['#e6dcc6', 2.4 * u]]) { g.strokeStyle = b; g.lineWidth = w; g.beginPath(); g.ellipse(e.x, e.y, a, a * Math.sin(M.kat) * .9, -.12, -.35, Math.PI + .35); g.stroke(); } }
      if (jest && k.ksiezyce) k.ksiezyce.forEach((n, i) => { const a = r * (k.pierscien && !k.pion ? 2.65 : 1.75) + i * 25 * u, f = i * 2.399 + .7, b = a * Math.sin(M.kat), x = e.x + Math.cos(f) * a, y = e.y + Math.sin(f) * b; g.strokeStyle = 'rgba(240,225,200,.24)'; g.lineWidth = u; g.beginPath(); g.ellipse(e.x, e.y, a, b, 0, 0, 7); g.stroke(); g.fillStyle = B.sadza; g.beginPath(); g.arc(x, y, 5.4 * u, 0, 7); g.fill(); g.fillStyle = '#c9bca6'; g.beginPath(); g.arc(x, y, 3.8 * u, 0, 7); g.fill(); podpisy.push({ t: n, x, y, r: 6 * u, w: 3 }); ksiez.push([x, y, 2 * u]); });
      podpisy.push({ t: k.nazwa, x: e.x, y: e.y, r: r * (k.pierscien && !k.pion ? Math.max(1, k.pierscien[1] * Math.sin(M.kat)) : k.ring ? 1.15 : 1) + 3 * u, rx: r * (k.pierscien && !k.pion ? k.pierscien[1] : k.ring ? 1.75 : 1) + 4 * u, w: jest ? 0 : 2 }); G.ciala.push({ id: k.id, x: e.x, y: e.y, r });
    }
    for (const k of PUNKTY) { const e = M.rzut(k.p); if (!e.przed) continue; const jest = k.id === C.id; if (k.rodzaj === 'port') { if (M.zoom < 1.9 && !jest) continue; const y = e.y - 34 * u * Math.min(1, M.zoom / 2.6); znakRingu(g, e.x, y, 9.5 * u, { u, barwa: jest ? B.farba : '#efe4cc' }); podpisy.push({ t: k.nazwa, x: e.x, y, r: 13 * u, w: jest ? 0 : 2, gora: true }); G.ciala.push({ id: k.id, x: e.x, y, r: 12 * u }); } else { podpisy.push({ t: k.nazwa, x: e.x, y: e.y, r: 9 * u, w: jest ? 0 : 2 }); G.ciala.push({ id: k.id, x: e.x, y: e.y, r: 30 * u }); } }
    // floty: te same znaki co w kadrze, liczba okrętów obok
    const stoja = [...G.ciala.filter((k) => k.r < 29 * u || k.id !== 'pas').map((k) => [k.x, k.y, k.r]), ...ksiez]; for (const f of FLOTY) {
      const e = M.rzut(f.p); if (!e.przed) continue; let { x, y } = e; for (let i = 0; i < 3; i++) for (const [a, b, r] of stoja) { const m = r + 11 * u, dx = x - a, dy = y - b, d = Math.hypot(dx, dy); if (d < m) { const q = d > 3 * u ? Math.atan2(dy, dx) : .7; x = a + Math.cos(q) * m; y = b + Math.sin(q) * m; } }      // flota nad planetą schodzi na jej brzeg
      stoja.push([x, y, 7 * u]); pelny(g, f.strona, x, y, 6.5 * u); podpisy.push({ t: `${f.nazwa} ${f.ile}`, x, y, r: 9 * u, w: 4, barwa: B[f.strona], bok: true });
    }
    const j = M.rzut(gracz); g.beginPath(); for (const [i, [x, y]] of [[0, -13], [9, 9], [0, 4], [-9, 9]].entries()) i ? g.lineTo(j.x + x * u, j.y + y * u) : g.moveTo(j.x + x * u, j.y + y * u); g.closePath(); g.strokeStyle = B.sadza; g.lineWidth = 5 * u; g.lineJoin = 'round'; g.stroke(); g.fillStyle = B.farba; g.fill();
    podpisy.push({ t: S.gracz.nazwa, x: j.x, y: j.y, r: 14 * u, w: 1, barwa: B.farba }); rozloz(g, podpisy, u, dt, tr);
    leci.sciegi(S.podroz ? S.podroz.t : 1, !S.podroz); const pk = S.podroz && dane.querySelector('.pasek'); if (pk) { const t = `${Math.ceil((1 - S.podroz.t) * CZAS_LOTU)} s`, z = dane.querySelector('big'), sz = 330 * u; if (z.textContent !== t) z.textContent = t; spaw(P.plotno(pk, sz, 30 * u), [[8 * u, 15 * u], [sz - 8 * u, 15 * u]], { u, postep: Math.max(.012, S.podroz.t), gr: 17, obwodka: 2.4 }); }
  }
  /**
   * Podpisy bez zachodzenia na siebie: ważniejszy wybiera miejsce pierwszy, coraz dalej od ciała, i dostaje cienką linię, gdy musiał odejść. Drobny (księżyc,
   * flota) bez miejsca blisko siebie znika. Wybór trzyma się poprzedniego miejsca, a napis dojeżdża płynnie, więc przy obrocie mapy nic nie skacze.
   */
  const KIER = [[0, 1], [0, -1], [1, 0], [-1, 0], [.72, .7], [-.72, .7], [.72, -.7], [-.72, -.7]], ODST = [5, 22, 42, 66], KOSZT = [0, 3, 5, 7, 8, 9, 10, 11];
  function rozloz(g, L, u, dt, trasa) {
    const zaj = [], H = P.H, W = P.W, mr = 6 * u, pan = [cele, karta].map((p) => { const x = parseFloat(p.style.left), y = parseFloat(p.style.top); return [x - 6 * u, y - 6 * u, x + parseFloat(p.style.width) + 6 * u, y + parseFloat(p.style.height) + 6 * u]; });
    L = L.filter((q) => q.x > -10 * u && q.x < W + 10 * u && q.y > -10 * u && q.y < H - 40 * u && !pan.some((p) => q.x + q.r > p[0] && q.x - q.r < p[2] && q.y > p[1] && q.y < p[3])).sort((a, b) => a.w - b.w); for (const q of L) zaj.push([q.x - (q.rx || q.r) * .85, q.y - q.r * .85, q.x + (q.rx || q.r) * .85, q.y + q.r * .85, q]); for (const p of pan) zaj.push([...p, null]);
    const zyje = new Set(), e = 1 - Math.exp(-dt * 11);
    for (const q of L) {
      const h = (q.w === 0 ? 17 : q.w < 3 ? 12 : 9.5) * u, w = q.w < 3 ? szerNapisu(q.t, h) : q.t.length * 7.8 * u, st = pamiec.get(q.t), dal = q.w < 3 ? 4 : 2; let naj = null, ile = Infinity;
      for (let o = 0; o < dal; o++) for (let i = 0; i < 8; i++) {
        const [cx, cy] = KIER[i], r = q.r + ODST[o] * u, dx = cx * ((q.rx || q.r) + ODST[o] * u) + cx * w / 2 - w / 2 + (Math.abs(cx) > .5 && Math.abs(cx) < .9 ? cx * w * .19 : 0), dy = cy * r + cy * h / 2 - h / 2, a = q.x + dx, b = q.y + dy;
        let s = (KOSZT[q.gora && i < 2 ? 1 - i : q.bok && i > 1 && i < 4 ? i - 2 : i] + o * 12 - (st && st.i === i && st.o === o ? 9 : 0)) * u, z = 0; if (s >= ile) continue; if (a < 6 * u || a + w > W - 6 * u || b < 6 * u || b + h > H - 56 * u) s += 4000 * u;
        for (const [x0, y0, x1, y1, wl] of zaj) if (wl !== q) { const n = Math.min(a + w + mr, x1) - Math.max(a - mr, x0), m = Math.min(b + h + mr, y1) - Math.max(b - mr, y0); if (n > 0 && m > 0) { s += 60 * u + n * m / u; z++; } }
        if (o) for (let t = .25; t < 1; t += .25) { const X = q.x + (a + w / 2 - q.x) * t, Y = q.y + (b + h / 2 - q.y) * t; for (const [x0, y0, x1, y1, wl] of zaj) if (wl === null && X > x0 && X < x1 && Y > y0 && Y < y1) s += 40 * u; }      // linia do ciała nie przecina cudzego napisu
        for (let t = 0; t < trasa.length; t += 2) if (trasa[t][0] > a - mr && trasa[t][0] < a + w + mr && trasa[t][1] > b - mr && trasa[t][1] < b + h + mr) s += 9 * u;
        if (s < ile) { ile = s; naj = { i, o, dx, dy, z }; }
      }
      if (!naj || (naj.z && q.w >= 2) || ile > 3000 * u) continue; zaj.push([q.x + naj.dx, q.y + naj.dy, q.x + naj.dx + w, q.y + naj.dy + h, null]); zyje.add(q.t);
      if (st) { st.x += (naj.dx - st.x) * e; st.y += (naj.dy - st.y) * e; st.i = naj.i; st.o = naj.o; st.n = Math.min(1, st.n + dt * 6); } else pamiec.set(q.t, { x: naj.dx, y: naj.dy, i: naj.i, o: naj.o, n: dt ? 0 : 1 });
      const m = pamiec.get(q.t), X = q.x + m.x, Y = q.y + m.y, b = q.barwa || (q.w === 0 ? B.farba : q.w < 3 ? B.krem : '#d8c9ae'); g.globalAlpha = m.n;
      if (naj.o) { const px = Math.max(X, Math.min(X + w, q.x)), py = q.y < Y ? Y - 3 * u : q.y > Y + h ? Y + h + 3 * u : Y + h / 2, d = Math.hypot(px - q.x, py - q.y) || 1; if (d > q.r + 4 * u) for (const [c, l] of [[B.sadza, 4 * u], [b, 1.4 * u]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(q.x + (px - q.x) / d * (q.r + 1 * u), q.y + (py - q.y) / d * (q.r + 1 * u)); g.lineTo(px, py); g.stroke(); } }
      if (q.w < 3) malujNa(g, q.t, X, Y + h, h, { barwa: b, obrys: 2.6 * u, u }); else pisz(g, q.t, X, Y + h, `${13 * u}px ${MONO}`, b, { obrys: 2.5 * u }); g.globalAlpha = 1;
    }
    for (const k of pamiec.keys()) if (!zyje.has(k)) pamiec.delete(k);
  }
  let reka = null, przesun = 0;
  return {
    el, odswiez, klatka,
    wdol(e) { if (e.target !== c) return; reka = P.punkt(e); przesun = 0; c.setPointerCapture?.(e.pointerId); c.classList.add('chwyt'); },
    ruch(e) { const p = P.punkt(e); if (reka) { przesun += Math.abs(p.x - reka.x) + Math.abs(p.y - reka.y); P.mapa.obroc(p.x - reka.x, p.y - reka.y); reka = p; } else c.style.cursor = e.target === c && trafione(p) ? 'pointer' : ''; },
    wgore() { reka = null; c.classList.remove('chwyt'); },
    klik(e) { if (e.target !== c || przesun > 6 * G.u) return; const id = trafione(P.punkt(e)); if (id) S.akcja('miejsce', id); },
    kolko(e) { if (e.target === c) P.mapa.kolko(e.deltaY); }
  };
  function trafione(p) { let n = null, d = Infinity; for (const k of G.ciala || []) { const o = Math.hypot(k.x - p.x, k.y - p.y) - k.r; if (o < 16 * G.u && o < d) { d = o; n = k.id; } } return n; }
}
