// MARS — mapa układu 3D z TRAVEL TO. Lista celów biegnie po skosie jak rząd pocisków, wybrany wysuwa się z rzędu; karta celu i jeden wielki guzik.
import { CIALA, FLOTY, MIEJSCE_GRACZA, PAS, PUNKTY, cialo } from '../dane.js';
import { napis } from '../kroj.js';
import { B, K, granice, klin, kroj, skalaUI, skos, tekst, wielokat, wstaw, znak } from './mars-rys.js';
import { Kule, hasz, naWidok } from './mars-kule.js';

const SLONCE = CIALA[0], TAU = Math.PI * 2;
const skaly = Array.from({ length: 1500 }, (_, i) => { const r = PAS.od + (PAS.do - PAS.od) * (.5 + .5 * (hasz(i, 1, 9) + hasz(i, 2, 9) - 1)), a = hasz(i, 3, 9) * TAU; return { a, r, z: (hasz(i, 4, 9) - .5) * .03, s: .5 + 2.6 * hasz(i, 5, 9) ** 4, o: hasz(i, 6, 9) * 3, j: .55 + .45 * hasz(i, 7, 9) }; });
const gwiazdy = Array.from({ length: 420 }, (_, i) => { const z = hasz(i, 1, 4) * 2 - 1, a = hasz(i, 2, 4) * TAU, r = Math.sqrt(1 - z * z); return [Math.cos(a) * r, Math.sin(a) * r, z, .4 + 1.1 * hasz(i, 3, 4) ** 3]; });

export const cssMapa = `
.mapa{background:#070204}.mapa .chwyt{position:absolute;inset:0;cursor:grab;touch-action:none}.mapa .chwyt.ciagnie{cursor:grabbing}
.mapa .tyt{position:absolute;left:calc(var(--x0) + 176*var(--u));top:calc(150*var(--u));font-size:calc(30*var(--u));line-height:1}
.mapa .cele{position:absolute;left:var(--x0);top:calc(214*var(--u));width:calc(560*var(--u))}
.mapa .cele button{--i:0;position:absolute;left:calc((40 + (10 - var(--i))*13.2)*var(--u));top:calc(var(--i)*44*var(--u));width:calc(352*var(--u));height:calc(40*var(--u));display:flex;align-items:center;gap:calc(12*var(--u));padding:0 calc(26*var(--u)) 0 calc(20*var(--u));font-size:calc(19*var(--u));font-weight:600;background:linear-gradient(#4a0b18,#33070f);clip-path:polygon(calc(12*var(--u)) 0,100% 0,calc(100% - 12*var(--u)) 100%,0 100%);transition:transform .16s,filter .16s}
.mapa .cele i{flex:none;width:calc(9*var(--u));height:calc(22*var(--u));clip-path:polygon(70% 0,100% 0,30% 100%,0 100%);transform:scaleX(1.7)}
.mapa .cele b{flex:1;font-weight:600;white-space:nowrap}.mapa .cele span{color:#d9b3a7;font-weight:400;font-size:calc(17*var(--u));white-space:nowrap}
.mapa .cele button:hover{filter:brightness(1.45)}.mapa .cele button[aria-pressed=true]{background:linear-gradient(#ff952f,#f0630f);color:#160408;transform:translateX(calc(26*var(--u)));filter:none}.mapa .cele button[aria-pressed=true] span{color:#3a0a08;font-weight:600}
.mapa .stopka{position:absolute;left:calc(var(--x0) + 40*var(--u));bottom:calc(36*var(--u));display:flex;gap:calc(26*var(--u));font-size:calc(16*var(--u));color:#c9aea4}
.kl{display:inline-block;min-width:calc(26*var(--u));height:calc(26*var(--u));line-height:calc(27*var(--u));text-align:center;padding:0 calc(9*var(--u));margin-right:calc(7*var(--u));background:#5a0d1c;color:#fff0e6;font-weight:600;clip-path:polygon(calc(7.8*var(--u)) 0,100% 0,calc(100% - 7.8*var(--u)) 100%,0 100%)}
.mapa .stopka{-webkit-text-stroke:calc(4*var(--u)) rgba(8,2,4,.88);paint-order:stroke fill}.mapa .stopka .kl{-webkit-text-stroke:0}.mapa .tyt{filter:drop-shadow(0 0 calc(3*var(--u)) #070204) drop-shadow(0 0 calc(2*var(--u)) #070204)}
.stopka button:hover{color:#fff}.stopka button:hover .kl{background:#a02239}
.mapa .karta{position:absolute;right:calc(var(--x0) + 36*var(--u));bottom:calc(36*var(--u));width:calc(560*var(--u))}
.mapa .karta::before{content:"";position:absolute;inset:0 0 calc(-36*var(--u)) calc(-10.8*var(--u));background:linear-gradient(#3a0913,#18060b 55%);border-top:calc(3*var(--u)) solid #a02239;transform-origin:0 100%;transform:skewX(-16.7deg)}
.mapa .opis{position:relative;padding:calc(26*var(--u)) 0 calc(20*var(--u)) calc(76*var(--u))}
.mapa .opis h2{margin:0 0 0 calc(42*var(--u));font-size:calc(58*var(--u));line-height:1;font-weight:400}.mapa .opis p{margin:calc(14*var(--u)) 0 calc(14*var(--u)) calc(24*var(--u));font-size:calc(20*var(--u));color:#f0cabc}
.mapa .opis dl{display:grid;grid-template-columns:auto 1fr;gap:calc(5*var(--u)) calc(18*var(--u));margin:0;font-size:calc(18*var(--u));line-height:1.18}.mapa dt{color:#e6cbc0}.mapa dd{margin:0;font-weight:600;padding-right:calc(60*var(--u))}
.mapa .dane{min-height:calc(98*var(--u))}.mapa .lot{display:grid;grid-template-columns:auto 1fr auto;align-items:end;gap:0 calc(16*var(--u));padding-right:calc(48*var(--u));font-size:calc(19*var(--u));color:#f0cabc;white-space:nowrap}.mapa .lot .pc{font-size:calc(44*var(--u));line-height:1;color:#ffb55e}.mapa .lot .za{display:flex;align-items:baseline;gap:calc(7*var(--u));color:#fff0e6;font-weight:600}.mapa .lot .za b{font-size:calc(32*var(--u));line-height:1;font-weight:400}
.mapa .lot .pr{grid-column:1/4;margin-top:calc(16*var(--u));margin-left:calc(-14*var(--u));height:calc(18*var(--u));background:#080203;transform:skewX(-16.7deg);overflow:hidden}.mapa .lot .pr i{display:block;height:100%;width:0;background:linear-gradient(90deg,#c24a0c,#ff7d1f);border-right:calc(3*var(--u)) solid #fff0e6}
.wielki{position:relative;display:block;height:calc(96*var(--u));width:100%;clip-path:polygon(calc(28.8*var(--u)) 0,100% 0,calc(100% - 28.8*var(--u)) 100%,0 100%);background:linear-gradient(#ff952f,#ee5c0c);color:#160408;transition:filter .16s}
.wielki:hover{filter:brightness(1.12)}.wielki:active{filter:brightness(.9)}
.wielki .w{position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:0 calc(52*var(--u)) 0 calc(56*var(--u))}
.wielki .n{font-size:calc(40*var(--u));line-height:1}.wielki .k{font-size:calc(18*var(--u));font-weight:600;background:#160408;color:#ffb55e;padding:calc(5*var(--u)) calc(18*var(--u));clip-path:polygon(calc(9.6*var(--u)) 0,100% 0,calc(100% - 9.6*var(--u)) 100%,0 100%)}
.mapa .wielki.trwa{background:#ff7d1f;color:#fff0e6}.mapa .wielki.trwa::before{content:"";position:absolute;inset:calc(3*var(--u)) calc(3.4*var(--u));background:linear-gradient(#3a0a15,#1c060b);clip-path:polygon(calc(27*var(--u)) 0,100% 0,calc(100% - 27*var(--u)) 100%,0 100%)}.mapa .wielki.trwa .k{background:#ff7d1f;color:#160408}
.wielki[disabled]{background:#2a0810;color:#8d6a63;cursor:default;filter:none}.wielki[disabled] .k{color:#8d6a63}
`;

export function mapa({ korzen, S, P }) {
  korzen.innerHTML = '<canvas></canvas><div class="chwyt"></div><div class="tyt"></div><div class="cele"></div><div class="stopka"></div><div class="karta"><div class="opis"></div><button class="wielki" data-a="lec"><span class="w"><span class="n"></span><span class="k">Enter</span></span></button></div>';
  const $ = (s) => korzen.querySelector(s), c = $('canvas'), chwyt = $('.chwyt'), guzik = $('.wielki'), kule = new Kule(korzen.ownerDocument), ja = MIEJSCE_GRACZA[S.id];
  const cele = S.cele.map((id) => { const q = cialo(id); return { id, p: q.p, q }; }); let bylo = null, naj = null, dolot = null, t = 0, wLocie = false;
  wstaw($('.tyt'), napis('CEL PODRÓŻY', { odmiana: 'ostry' }));
  $('.cele').innerHTML = cele.map(({ id, q }, i) => `<button data-a="miejsce" data-v="${id}" style="--i:${i}"><i style="background:${q.barwa || (id === 'pas' ? '#a48c80' : '#fff0e6')}"></i><b>${q.nazwa}</b><span>${S.odleglosc(id)}</span></button>`).join('');
  $('.stopka').innerHTML = '<button data-a="ekran" data-v="walka"><span class="kl">Esc</span>Wróć</button><button data-a="nastepneMiejsce" data-n="-1"><span class="kl">B</span>Poprzedni</button><button data-a="nastepneMiejsce" data-n="1"><span class="kl">N</span>Następny</button><button data-w="caly"><span class="kl">Cały układ</span></button>';
  const caly = () => { P.mapa.lec([0, 0, 0], 1.12); }, leci = (id) => { const q = cialo(id);
    // kamera staje od strony Słońca: wybrana planeta pokazuje oświetloną tarczę, a nie noc
    let d = Math.atan2(q.p[0], q.p[1]) - P.mapa._az; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) > .75) P.mapa.obroc(-(d - Math.sign(d) * .75) / .005, 0);
    P.mapa.lec(q.p, id === 'start' || id === 'luna' || id === 'earth' ? 5 : id === 'pas' ? 1.7 : 3.4); };
  korzen.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.w) { caly(); return; } if (b.dataset.a === 'miejsce' && S.miejsce === b.dataset.v) leci(S.miejsce); S.akcja(b.dataset.a, b.dataset.n ? +b.dataset.n : b.dataset.v); });
  let trzyma = null;
  chwyt.addEventListener('pointerdown', (e) => { const p = P.punkt(e); trzyma = { ...p, droga: 0 }; chwyt.setPointerCapture(e.pointerId); chwyt.classList.add('ciagnie'); });
  chwyt.addEventListener('pointermove', (e) => { const p = P.punkt(e); if (trzyma) { const dx = p.x - trzyma.x, dy = p.y - trzyma.y; trzyma.droga += Math.abs(dx) + Math.abs(dy); if (trzyma.droga > 5) P.mapa.obroc(dx / P.u, dy / P.u); trzyma.x = p.x; trzyma.y = p.y; } else { naj = P.mapa.trafienie(cele, p.x, p.y, 34 * P.u); chwyt.style.cursor = naj ? 'pointer' : ''; } });
  chwyt.addEventListener('pointerup', () => { chwyt.classList.remove('ciagnie'); if (trzyma && trzyma.droga <= 5) { const id = P.mapa.trafienie(cele, trzyma.x, trzyma.y, 34 * P.u); if (id) { if (id === S.miejsce) leci(id); S.akcja('miejsce', id); } } trzyma = null; });
  chwyt.addEventListener('wheel', (e) => { P.mapa.kolko(e.deltaY); e.preventDefault(); }, { passive: false });

  const prom = (R) => P.u * (4.6 + 17 * Math.sqrt(R / 14158)) * Math.pow(P.mapa.zoom, .95);
  function pierscien(g, q, x, y, r, L, k, przod) {
    const [od, dok] = q.pierscien, e1 = q.pion ? [.25, .97, 0] : [1, 0, 0], e2 = q.pion ? [0, 0, 1] : [0, 1, 0], n = 90, c0 = q.pion ? [170, 214, 218] : [232, 208, 164], pasma = q.pion ? [[0, 1, .36]] : [[0, .24, .42], [.26, .66, .95], [.72, .98, .68]];
    const V = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU, w = [0, 1, 2].map((j) => Math.cos(a) * e1[j] + Math.sin(a) * e2[j]); return naWidok(k, ...w); });
    for (let i = 0; i < n; i++) { const a = V[i], b = V[i + 1]; if ((a[2] + b[2] > 0) !== przod) continue; const wd = a[0] * L[0] + a[1] * L[1] + a[2] * L[2]; for (const [p0, p1, al] of pasma) { const r0 = r * (od + (dok - od) * p0), r1 = r * (od + (dok - od) * p1), rs = (od + (dok - od) * (p0 + p1) / 2), cien = wd < 0 && rs * Math.sqrt(1 - wd * wd) < 1; const e = al * (cien ? .14 : 1), n0 = b[0] + (b[0] - a[0]) * .2, n1 = b[1] + (b[1] - a[1]) * .2;   // barwa bez przezroczystości i z zakładką, żeby między odcinkami nie było szwów
      g.fillStyle = `rgb(${c0.map((v, j) => v * e + [14, 4, 8][j] * (1 - e) | 0).join()})`; g.beginPath(); g.moveTo(x + a[0] * r0, y - a[1] * r0); g.lineTo(x + a[0] * r1, y - a[1] * r1); g.lineTo(x + n0 * r1, y - n1 * r1); g.lineTo(x + n0 * r0, y - n1 * r0); g.fill(); } }
  }

  function rysuj(g) {
    const M = P.mapa, u = P.u, k = M._k, W = P.W, H = P.H; g.fillStyle = '#070204'; g.fillRect(0, 0, W, H);
    for (const [x, y, z, s] of gwiazdy) { const v = naWidok(k, x, y, z); if (v[2] > -.05) continue; const px = W / 2 + v[0] / -v[2] * H * 1.1, py = H / 2 - v[1] / -v[2] * H * 1.1; g.fillStyle = `rgba(255,226,212,${.2 + .4 * s / 1.5})`; g.fillRect(px, py, s * u, s * u); }
    const s0 = M.rzut(SLONCE.p), L0 = g.createRadialGradient(s0.x, s0.y, 0, s0.x, s0.y, H * .85 * Math.sqrt(M.zoom)); L0.addColorStop(0, 'rgba(150,34,28,.5)'); L0.addColorStop(.25, 'rgba(92,14,26,.3)'); L0.addColorStop(1, 'rgba(40,6,14,0)'); g.fillStyle = L0; g.fillRect(0, 0, W, H);
    // orbity: dalsza połowa ciemniejsza
    const orbita = (r, sr, barwa, gr) => { const p = M.okrag(r, sr, 180); for (const blisko of [0, 1]) { g.beginPath(); let b = false; for (let i = 0; i + 1 < p.length; i++) { if ((p[i][2] < k.o) === !!blisko) { if (!b) g.moveTo(p[i][0], p[i][1]); g.lineTo(p[i + 1][0], p[i + 1][1]); b = true; } else b = false; } g.globalAlpha = blisko ? 1 : .5; g.lineWidth = gr * u; g.strokeStyle = barwa; g.stroke(); } g.globalAlpha = 1; };
    for (const q of CIALA) if (q.id !== 'sun' && !q.przy) orbita(Math.hypot(q.p[0], q.p[1]), [0, 0, 0], q.id === S.miejsce ? B.zar : '#7a1c30', q.id === S.miejsce ? 1.8 : 1.2);
    // pas asteroid: skały oświetlone od środka układu
    const wybPas = S.miejsce === 'pas';
    for (const q of skaly) { const a = q.a + t * .0016 / q.r, p = M.rzut([Math.cos(a) * q.r, Math.sin(a) * q.r, q.z]); if (!p.przed || p.x < -9 || p.y < -9 || p.x > W + 9 || p.y > H + 9) continue; const r = q.s * u * .8 * p.s * Math.pow(M.zoom, .55), j = q.j * granice(p.s * .9, .45, 1.15) * (wybPas ? 1.25 : 1); g.fillStyle = `rgb(${176 * j | 0},${138 * j | 0},${120 * j | 0})`; if (r < 1.3) g.fillRect(p.x - r, p.y - r, 2 * r, 2 * r); else { const e = q.o; wielokat(g, [p.x + r * Math.cos(e), p.y + r * Math.sin(e), p.x + r * .8 * Math.cos(e + 1.4), p.y + r * .7 * Math.sin(e + 1.4), p.x + r * Math.cos(e + 2.7), p.y + r * .85 * Math.sin(e + 2.7), p.x + r * .75 * Math.cos(e + 4.4), p.y + r * Math.sin(e + 4.4)]); g.fill(); const d = Math.hypot(p.x - s0.x, p.y - s0.y) || 1; g.fillStyle = 'rgba(8,2,4,.55)'; g.beginPath(); g.arc(p.x + (p.x - s0.x) / d * r * .5, p.y + (p.y - s0.y) / d * r * .5, r * .72, 0, TAU); g.fill(); } }
    // Słońce
    const rs = prom(SLONCE.R) * 1.5 * s0.s, f = g.createRadialGradient(s0.x, s0.y, rs * .2, s0.x, s0.y, rs * 5); f.addColorStop(0, 'rgba(255,214,150,.95)'); f.addColorStop(.18, 'rgba(255,140,60,.55)'); f.addColorStop(.5, 'rgba(220,60,30,.16)'); f.addColorStop(1, 'rgba(160,20,30,0)');
    const slonce = () => { g.fillStyle = f; g.beginPath(); g.arc(s0.x, s0.y, rs * 5, 0, TAU); g.fill(); g.fillStyle = '#fff3dc'; g.beginPath(); g.arc(s0.x, s0.y, rs, 0, TAU); g.fill(); };
    // droga do celu: ukośne naboje po łuku ponad płaszczyzną
    const cel = cialo(S.miejsce), dl = Math.hypot(cel.p[0] - ja[0], cel.p[1] - ja[1]), luk = (v) => [ja[0] + (cel.p[0] - ja[0]) * v, ja[1] + (cel.p[1] - ja[1]) * v, ja[2] + (cel.p[2] - ja[2]) * v + Math.sin(v * Math.PI) * Math.min(.12, dl * .16)], post = S.podroz && S.podroz.cel === S.miejsce ? S.podroz.t : S.podroz ? 0 : -1;
    const bryly = [{ g: s0.g, f: slonce }], etyk = [];
    for (const q of CIALA) {
      if (q.id === 'sun') continue; const p = M.rzut(q.p); if (!p.przed) continue; const r = prom(q.R) * p.s, d = Math.hypot(...q.p) || 1, L = naWidok(k, -q.p[0] / d, -q.p[1] / d, -q.p[2] / d), wyb = q.id === S.miejsce; if (p.x < -r * 3 || p.x > W + r * 3 || p.y < -r * 3 || p.y > H + r * 3) continue;
      bryly.push({ g: p.g, f: () => {
        if (q.pierscien) pierscien(g, q, p.x, p.y, r, L, k, false); if (q.ring) pierscien(g, { pierscien: [1.52, 1.66] }, p.x, p.y, r, L, k, false); kule.rysuj(g, q.id, q.barwa, p.x, p.y, r, L, k, t * .06); if (q.pierscien) pierscien(g, q, p.x, p.y, r, L, k, true); if (q.ring) pierscien(g, { pierscien: [1.52, 1.66] }, p.x, p.y, r, L, k, true);
      } });
      const rz = r * (q.pierscien ? q.pierscien[1] : q.ring ? 1.66 : 1); etyk.push({ x: p.x, y: p.y, r: rz + (wyb ? 26 * u : 0), ry: (q.pion ? rz : r) + (wyb ? 22 * u : 0), t: q.nazwa, wyb, w: wyb ? 0 : q.id === 'luna' ? 3 : 1, id: q.id, drobne: !wyb && q.id === 'luna' }); if (wyb || naj === q.id) bryly.push({ g: -1, f: () => ramka(g, p.x, p.y, rz + 13 * u, wyb) });
      if (wyb && q.ksiezyce && M.zoom > 1.7) q.ksiezyce.forEach((nazwa, i) => { const R = (2.7 + i * .62) / P.mapa.zoom * r / (H * .92 / 2), a = t * .22 / (1 + i * .4) + i * 2.1, m = M.rzut([q.p[0] + Math.cos(a) * R, q.p[1] + Math.sin(a) * R, q.p[2]]), rm = (2.6 + 1.6 * hasz(i, 3, nazwa.length)) * u * Math.pow(M.zoom, .3); orbita(R, q.p, 'rgba(160,34,57,.55)', 1); bryly.push({ g: m.g, f: () => kule.rysuj(g, `k${nazwa}`, '#b7a89e', m.x, m.y, rm, L, k, 0) }); etyk.push({ x: m.x, y: m.y, r: rm, ry: rm, t: nazwa, w: 1.5, maly: true }); });
    }
    const calosc = M.zoom < 1.9; for (const q of PUNKTY) { const p = M.rzut(q.p), wyb = q.id === S.miejsce; if (!p.przed) continue; if (q.id === 'start') { bryly.push({ g: p.g, f: () => { g.fillStyle = B.kosc; g.strokeStyle = 'rgba(8,2,4,.9)'; g.lineWidth = 3 * u; skos(g, p.x - 8 * u, p.y - 5 * u, 12 * u, 10 * u); g.stroke(); g.fill(); } }); } etyk.push({ x: p.x, y: p.y, r: 9 * u, ry: 9 * u, t: q.nazwa, wyb, w: wyb ? 0 : 2, id: q.id, drobne: !wyb && q.id === 'start', blisko: calosc && q.id === 'pas' }); if (wyb || naj === q.id) bryly.push({ g: -1, f: () => ramka(g, p.x, p.y, (q.id === 'pas' ? 34 : 18) * u, wyb) }); }
    // linia lotu przed bryłami bliższymi: rysowana po najdalszych
    bryly.sort((a, b) => b.g - a.g); let linia = false; const kresl = () => { linia = true; if (dl < .001) return; const n = granice(Math.round(dl * 90), 6, 70), pc = M.rzut(cel.p), rc = (cel.R ? prom(cel.R) * pc.s : 10 * u) + 14 * u; for (let i = 1; i < n; i++) { const v = i / n, a = M.rzut(luk(v - .16 / n)), b = M.rzut(luk(v + .3 / n)); if (!a.przed) continue; if (Math.hypot(b.x - pc.x, b.y - pc.y) < rc) continue; const zr = post >= 0 && v < post, w = 3.4 * u * a.s; g.lineWidth = w + 3 * u; g.strokeStyle = 'rgba(8,2,4,.8)'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.lineWidth = w; g.strokeStyle = post < 0 || zr ? B.zar : '#7a3a22'; g.stroke(); } };
    const gJa = M.rzut(ja).g; for (const b of bryly) { if (!linia && b.g < gJa) kresl(); b.f(); } if (!linia) kresl();
    // własny okręt i floty nie leżą na planetach ani na sobie: znak odsuwa się od przeszkody w stronę, po której stoi
    const przeszk = etyk.filter((e) => e.w !== 4).map((e) => [e.x, e.y, Math.min(e.r, e.ry * 1.6)]), odsun = (p, r) => { for (let i = 0; i < 4; i++) for (const [x, y, R] of przeszk) { let dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy); if (d >= R + r) continue; if (d < 1) { dx = 0; dy = -1; d = 1; } p.x = x + dx / d * (R + r); p.y = y + dy / d * (R + r); } przeszk.push([p.x, p.y, r]); return p; };
    const pj = post >= 0 ? M.rzut(luk(post)) : odsun(M.rzut(ja), 13 * u), pn = M.rzut(luk(Math.max(0, post) + .02)); if (post >= 0) przeszk.push([pj.x, pj.y, 13 * u]);
    // w widoku całego układu bliskie floty jednej strony zwijają się w jeden znak z sumą okrętów
    const floty = []; for (const q of FLOTY) { const p = M.rzut(q.p); if (!p.przed) continue; const f = M.zoom < 1.9 && floty.find((e) => e.strona === q.strona && Math.hypot(e.x - p.x, e.y - p.y) < 74 * u); if (f) { f.x = (f.x * f.n + p.x) / (f.n + 1); f.y = (f.y * f.n + p.y) / (f.n + 1); f.n++; f.ile += q.ile; } else floty.push({ x: p.x, y: p.y, n: 1, ile: q.ile, nazwa: q.nazwa, strona: q.strona }); }
    for (const q of floty) { const r = (q.n > 1 ? 11 : 9) * u, x = q.x, y = q.y; odsun(q, r + 4 * u); if (Math.hypot(q.x - x, q.y - y) > 6 * u) { g.lineWidth = 1.2 * u; g.strokeStyle = 'rgba(230,203,192,.5)'; g.beginPath(); g.moveTo(x, y); g.lineTo(q.x, q.y); g.stroke(); } znak(g, q.strona, q.x, q.y, r); etyk.push({ x: q.x, y: q.y, r: r * 1.1, ry: r * 1.3, t: q.n > 1 ? `${q.n} floty, ${q.ile} okrętów` : `${q.nazwa} ${q.ile}`, w: 2.5, maly: true, barwa: q.strona === 'wrog' ? '#fff' : '#e6cbc0' }); }
    klin(g, pj.x, pj.y, 11 * u, dl > .001 ? Math.atan2(pn.y - pj.y, pn.x - pj.x) : -1.2); etyk.push({ x: pj.x, y: pj.y, r: 15 * u, ry: 12 * u, t: 'Twój okręt', w: .5, ja: true });
    // podpisy bez nakładania: ważniejsze pierwsze, próba po czterech stronach
    const su = skalaUI(P), zaj = [[P.x0, 140 * su, P.x0 + 540 * su, 710 * su], [P.x1 - 640 * su, H - 400 * su, P.x1, H], [P.x0, H - 70 * su, P.x0 + 480 * su, H]]; for (const e of etyk) zaj.push([e.x - e.r * .9, e.y - e.ry * .9, e.x + e.r * .9, e.y + e.ry * .9, e]);
    // z daleka drobne miejsca przy Ziemi (Luna, ring) zostają na liście celów, mapa ich nie podpisuje
    for (const e of etyk.sort((a, b) => a.w - b.w)) {
      if (calosc && e.drobne && naj !== e.id) continue;
      if (!e.wyb && (e.x < 0 || e.y < 0 || e.x > W || e.y > H || zaj.slice(0, 3).some((z) => e.x > z[0] && e.x < z[2] && e.y > z[1] && e.y < z[3]))) continue;   // rzecz schowana pod kartą albo poza kadrem nie dostaje podpisu
      const px = (e.wyb ? 24 : e.maly ? 15 : 18) * u; g.font = `condensed 600 ${px}px Bahnschrift`; const w = g.measureText(e.t).width * (e.wyb ? 1.35 : 1);
      const K0 = [[e.x + e.r + 9 * u, e.y + px * .35, 0], [e.x, e.y + e.ry + px + 5 * u, 1], [e.x, e.y - e.ry - 9 * u, 1], [e.x - e.r - 9 * u, e.y + px * .35, 2]];
      // brak miejsca tuż obok: podpis dalej, z cienką linią do znaku
      if (!e.blisko) for (const R of [24, 44, 68, 96, 128]) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + .26, cx = Math.cos(a), sy = Math.sin(a); K0.push([e.x + cx * (e.r + R * u), e.y + sy * (e.ry + R * u) + px * (.35 + .4 * sy), cx > .4 ? 0 : cx < -.4 ? 2 : 1, cx, sy, R]); }
      for (const [x, y, os, cx, sy, R] of K0) {
        const xl = os === 1 ? x - w / 2 : os === 2 ? x - w : x, pr = [xl - 3 * u, y - px, xl + w + 3 * u, y + 4 * u]; if (pr[0] < 6 || pr[2] > W - 6 || pr[1] < 6 || pr[3] > H - 6 || zaj.some((z) => z[4] !== e && pr[0] < z[2] && pr[2] > z[0] && pr[1] < z[3] && pr[3] > z[1])) continue;
        if (R && zaj.some((z) => z[4] && z[4] !== e && [.35, .7, 1].some((v) => { const X = e.x + cx * (e.r + R * u * v), Y = e.y + sy * (e.ry + R * u * v); return X > z[0] && X < z[2] && Y > z[1] && Y < z[3]; }))) continue;   // linia do znaku nie przechodzi przez cudzy znak
        zaj.push(pr);
        if (R) { const x0 = e.x + cx * (e.r + 2 * u), y0 = e.y + sy * (e.ry + 2 * u), x1 = e.x + cx * (e.r + (R - 5) * u), y1 = e.y + sy * (e.ry + (R - 5) * u); for (const [l, c] of [[3.6, 'rgba(8,2,4,.8)'], [1.3, 'rgba(240,220,210,.75)']]) { g.lineWidth = l * u; g.strokeStyle = c; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } }
        if (e.wyb) kroj(g, e.t.toUpperCase(), xl, y, px * .8, { obw: 3 * u, barwa: B.plomien }); else tekst(g, e.t, xl, y, px, { waga: 600, barwa: e.barwa || (e.ja ? '#fff' : e.maly ? '#e6cbc0' : B.kosc), obw: 3 * u }); break;
      }
    }
  }
  /** Wskazanie celu na mapie: dwa ukośne ostrza po bokach. */
  function ramka(g, x, y, r, wyb) { g.lineJoin = 'miter'; for (const [w, c] of [[7, 'rgba(8,2,4,.85)'], [3.2, wyb ? B.zar : B.kosc]]) { g.lineWidth = w * P.u; g.strokeStyle = c; g.beginPath(); for (const s of [-1, 1]) { const h = r * .62; g.moveTo(x + s * (r - h * .3) - s * h * .25 + K * h, y - h); g.lineTo(x + s * r + K * h * .6, y - h); g.lineTo(x + s * r - K * h * .6, y + h); g.lineTo(x + s * (r - h * .3) - s * h * .25 - K * h, y + h); } g.stroke(); } }

  return {
    odswiez() {
      P.mapa.pole(P.W, P.H, P.W / 2 + 70 * P.u, P.H * .47); if (dolot === null) { dolot = 1; P.mapa.lec([0, 0, 0], 1.12); P.mapa.zoom = .82; P.mapa.obroc(-645, 40); P.mapa.az = P.mapa._az; }   // olbrzymy po dalszej stronie Słońca: widać ich oświetlone tarcze
      if (bylo !== null && bylo !== S.miejsce) leci(S.miejsce); bylo = S.miejsce;
      for (const b of $('.cele').children) b.setAttribute('aria-pressed', String(b.dataset.v === S.miejsce));
      const q = cialo(S.miejsce), w = [['Odległość', S.odleglosc(q.id)], ...(q.rodzaj === 'planeta' ? [['Lądowanie', q.lad ? 'możliwe' : 'brak gruntu, lot w chmurach']] : []), ...(q.ksiezyce ? [['Księżyce', q.ksiezyce.join(', ')]] : [])], lot = S.podroz;
      wstaw($('.opis'), `<h2>${napis(q.nazwa.toUpperCase(), { odmiana: 'ostry' })}</h2><p>${q.opis}</p><div class="dane">${lot ? `<div class="lot"><span class="pc"></span><span>Kurs: ${cialo(lot.cel).nazwa}</span><span class="za">jeszcze <b></b>s</span><span class="pr"><i></i></span></div>` : `<dl>${w.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`}</div>`); const h = $('h2 svg'), sz = parseFloat(h.style.width); $('h2').style.fontSize = sz > 7.6 ? `calc(${58 * 7.6 / sz}*var(--u))` : '';
      guzik.classList.toggle('trwa', !!lot); wstaw(guzik.querySelector('.n'), napis(lot ? 'PRZERWIJ' : 'TRAVEL TO', { odmiana: 'ostry' }));
      if (!!lot !== wLocie) { wLocie = !!lot; if (lot) { const q2 = cialo(lot.cel).p; P.mapa.lec(q2.map((v, i) => (v + ja[i]) / 2), granice(.8 / Math.hypot(q2[0] - ja[0], q2[1] - ja[1]), .95, 6)); } }
    },
    klatka(dt) {
      t += dt; const g = P.plotno(c, P.W, P.H); P.mapa.pole(P.W, P.H, P.W / 2 + 70 * P.u, P.H * .47); if (!P.mapa._k) P.mapa.krok(0); rysuj(g);
      const l = S.podroz, e = l && $('.lot'); if (e) { e.querySelector('.pr i').style.width = `${Math.max(1, l.t * 100)}%`; wstaw(e.querySelector('.pc'), napis(`${Math.floor(l.t * 100)}%`, { odmiana: 'ostry' })); wstaw(e.querySelector('.za b'), napis(String(Math.max(1, Math.ceil((1 - l.t) * 24))), { odmiana: 'ostry' })); }   // pokaz leci 24 s
    }
  };
}
