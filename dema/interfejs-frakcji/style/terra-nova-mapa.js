// TERRA NOVA — mapa układu: astrolabium na ciemnym niebie (orbity jak złote i białe włosy), a cele podróży leżą na wielkim łuku jak na podziałce.
import { CIALA, PAS, PUNKTY, FLOTY, MIEJSCE_GRACZA, cialo, naTekst } from '../dane.js';
import { napis } from '../kroj.js';
import { czas } from './terra-nova-arkusze.js';
import { B, STRONA, STRONA_P, STRONA_N, doKroju, godlo, kreska, lukEl, pisz, szerTekstu, wygladz } from './terra-nova-rysik.js';

export const SZCZYT_MAPY = 270;
const los = (() => { let s = 90210; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const mieszaj = (a, b, t) => a + (b - a) * t, st = (a, b, x) => wygladz((x - a) / (b - a));
const hsz = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function szum(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = wygladz(x - X), b = wygladz(y - Y), c = wygladz(z - Z), L = (i, j, k) => hsz(X + i, Y + j, Z + k); return mieszaj(mieszaj(mieszaj(L(0, 0, 0), L(1, 0, 0), a), mieszaj(L(0, 1, 0), L(1, 1, 0), a), b), mieszaj(mieszaj(L(0, 0, 1), L(1, 0, 1), a), mieszaj(L(0, 1, 1), L(1, 1, 1), a), b), c); }
const fal = (x, y, z, n = 4) => { let s = 0, w = .5, f = 1; for (let i = 0; i < n; i++) { s += w * szum(x * f + i * 17, y * f, z * f); f *= 2.05; w *= .5; } return s / (1 - w * 2); };
const M3 = (a, b, t) => [mieszaj(a[0], b[0], t), mieszaj(a[1], b[1], t), mieszaj(a[2], b[2], t)];
const pasy = (z, L) => { const q = (z * .5 + .5) * (L.length - 1), i = Math.max(0, Math.min(L.length - 2, Math.floor(q))); return M3(L[i], L[i + 1], wygladz(q - i)); };
/** Barwa powierzchni w punkcie kuli (x, y, z — oś obrotu w z) → [r, g, b] 0…1. */
const LICO = {
  mercury: (x, y, z) => { const n = fal(x * 3, y * 3, z * 3), k = fal(x * 9, y * 9, z * 9, 2); return M3([.36, .32, .3], [.72, .65, .6], n * .8 + k * .3 - .05); },
  venus: (x, y, z) => { const n = fal(x * 1.6 + z * 2.2, y * 1.6, z * 4.5); return M3([.72, .55, .33], [.97, .88, .68], st(.2, .8, n)); },
  earth: (x, y, z) => { const n = fal(x * 1.9 + 4, y * 1.9, z * 1.9, 5), c = st(.53, .72, fal(x * 2.6 + 9, y * 2.6, z * 4.4, 5)), lad = st(.5, .54, n); let k = M3(M3([.05, .15, .32], [.12, .34, .55], st(.3, .5, n)), M3([.42, .38, .27], [.3, .34, .2], st(-.2, .5, fal(x * 5, y * 5, z * 5, 3) - .4)), lad); if (Math.abs(z) > .84) k = M3(k, [.92, .95, .98], st(.84, .92, Math.abs(z) + (n - .5) * .1)); return M3(k, [.96, .97, 1], c * .85); },
  luna: (x, y, z) => { const n = fal(x * 2 + 2, y * 2, z * 2), k = fal(x * 8, y * 8, z * 8, 3); return M3([.4, .4, .42], [.86, .85, .83], st(.32, .6, n) * .7 + k * .3); },
  mars: (x, y, z) => { const n = fal(x * 2.1 + 7, y * 2.1, z * 2.1, 5), k = M3([.36, .17, .11], [.86, .47, .27], st(.33, .62, n)); return M3(k, [.97, .93, .9], st(.88, .93, z + (n - .5) * .12)); },
  jupiter: (x, y, z) => { const w = fal(x * 2.2, y * 2.2, z * 7, 4) - .5, a = pasy(z + w * .13, [[.6, .5, .42], [.8, .7, .6], [.62, .42, .3], [.93, .87, .77], [.86, .72, .56], [.95, .9, .82], [.66, .44, .31], [.9, .82, .7], [.72, .6, .5], [.6, .52, .46]]), d = Math.hypot((z + .34) * 2, x * 1.1 - .35); return y < 0 ? M3(a, [.76, .34, .22], 1 - st(.13, .24, d)) : a; },
  saturn: (x, y, z) => { const w = fal(x * 1.5, y * 1.5, z * 5, 3) - .5; return pasy(z + w * .05, [[.66, .58, .44], [.82, .73, .54], [.93, .85, .66], [.86, .76, .55], [.96, .9, .74], [.88, .78, .58], [.8, .72, .54], [.64, .58, .46]]); },
  uranus: (x, y, z) => M3([.52, .77, .82], [.76, .93, .93], st(-.9, .9, z) * .7 + fal(x, y, z * 4, 2) * .3),
  neptune: (x, y, z) => { const n = fal(x * 1.5, y * 1.5, z * 7, 4), a = M3([.13, .26, .66], [.36, .56, .95], st(.25, .75, n)); return M3(a, [.92, .96, 1], st(.7, .8, fal(x * 2 + 5, y * 2, z * 11, 4)) * .7); }
};
const POWIETRZE = { venus: [.95, .8, .5], earth: [.4, .66, 1], mars: [.9, .55, .38], jupiter: [.8, .66, .5], saturn: [.9, .8, .58], uranus: [.62, .92, .95], neptune: [.4, .6, 1] };
const pamKul = new Map();
/** Kula ze światłem od Słońca: gotowy obrazek, przeliczany dopiero, gdy zmieni się kierunek światła albo wielkość. */
function kula(id, px, lx, ly, lz) {
  const n = [40, 80, 144, 240].find((k) => k >= px * 2) || 240; let q = pamKul.get(id); if (!q) pamKul.set(id, q = { n: 0 });
  if (q.n !== n) {
    q.n = n; q.c = document.createElement('canvas'); q.c.width = q.c.height = n; q.g = q.c.getContext('2d'); q.im = q.g.createImageData(n, n); q.al = new Float32Array(n * n * 3); q.lx = q.ly = q.lz = 9;
    const t = .42, u = .5, ct = Math.cos(t), sn = Math.sin(t), cu = Math.cos(u), su = Math.sin(u), f = LICO[id] || LICO.luna;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) / n * 2 - 1, y = 1 - (j + .5) / n * 2, r = x * x + y * y, z = Math.sqrt(Math.max(0, 1 - r)); if (r > 1.08) continue; const y1 = y * cu + z * su, z1 = z * cu - y * su, a = f(x * ct + y1 * sn, z1, y1 * ct - x * sn); q.al.set(a, (j * n + i) * 3); }
  }
  if (Math.abs(q.lx - lx) + Math.abs(q.ly - ly) + Math.abs(q.lz - lz) > .025) {
    q.lx = lx; q.ly = ly; q.lz = lz; const d = q.im.data, pw = POWIETRZE[id];
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
      const x = (i + .5) / n * 2 - 1, y = 1 - (j + .5) / n * 2, r = Math.sqrt(x * x + y * y), o = k * 4, al = Math.max(0, Math.min(1, (1 - r) * n / 2 + .3)); if (!al) { d[o + 3] = 0; continue; }
      const z = Math.sqrt(Math.max(0, 1 - r * r)), s = x * lx + y * ly + z * lz, e = .07 + 1.18 * wygladz((s + .1) / 1.12) , rim = pw ? Math.pow(1 - z, 2.6) * Math.max(0, Math.min(1, s * 1.6 + .35)) * .75 : 0;
      for (let c = 0; c < 3; c++) d[o + c] = 255 * Math.min(1, Math.pow(Math.max(0, q.al[k * 3 + c] * e + (pw ? pw[c] * rim : 0)), .9)); d[o + 3] = 255 * al;
    }
    q.g.putImageData(q.im, 0, 0);
  }
  return q.c;
}

const GWIAZDY = Array.from({ length: 6500 }, () => { const z = los() * 2 - 1, a = los() * 6.2832, r = Math.sqrt(1 - z * z), j = los(); return [r * Math.cos(a), r * Math.sin(a), z, .55 + 1.7 * j ** 9 + .35 * los(), .3 + .7 * los(), los() < .25 ? '#ffe2b8' : los() < .3 ? '#cfe2ff' : '#ffffff']; });
const SKALY = Array.from({ length: 1300 }, () => { const a = los() * 6.2832, q = (los() + los() + los()) / 3, r = PAS.od + (PAS.do - PAS.od) * q; return [Math.cos(a) * r, Math.sin(a) * r, (los() - .5) * .03, .5 + 1.5 * los() ** 3, .45 + .55 * los()]; });
const prom = (id) => Math.hypot(...cialo(id).p);
const ORBITY = CIALA.filter((c) => c.rodzaj === 'planeta' && !c.przy).map((c, i) => ({ id: c.id, r: prom(c.id), zlota: i % 2 === 0 }));
/** Jak blisko podejść do celu, żeby było go widać razem z sąsiadami. */
const BLISKO = { earth: 7, start: 9, luna: 5.5, mars: 3.2, mercury: 2.6, venus: 2.6, pas: 2, jupiter: 2.6, saturn: 2.6, uranus: 2.4, neptune: 2.2 };

export function mapa({ korzen, S, P, L }) {
  const dom = document.createElement('section'); dom.className = 'ark mapa';
  dom.innerHTML = S.cele.map((id) => { const c = cialo(id); return `<button class="cel" data-a="miejsce|${id}"><b>${c.nazwa}</b><span>${c.d || PAS.d}</span></button>`; }).join('')
    + `<div class="leg"><b>Floty</b>${[['wrog', 'M0 -8L6.6 0L0 8L-6.6 0Z'], ['swoj', 'M-6 0A6 6 0 1 1 6 0A6 6 0 1 1 -6 0'], ['neutralny', 'M-5.4 -5.4H5.4V5.4H-5.4Z']].map(([s, d]) => `<span><svg viewBox="-9 -9 18 18" aria-hidden="true"><path d="${d}" fill="${STRONA_P[s]}"/></svg>${STRONA_N[s]}</span>`).join('')}</div><div class="karta"><div class="tyt"><button class="krok" data-a="nastepneMiejsce|-1" title="Poprzedni cel" aria-label="Poprzedni cel"><u>‹</u><i>B</i></button><h2></h2><button class="krok" data-a="nastepneMiejsce|1" title="Następny cel" aria-label="Następny cel"><i>N</i><u>›</u></button></div><p class="opis"></p><button class="glowny" data-a="lec"><s></s><span class="nap"></span><i>Enter</i></button></div><button class="wroc" data-a="ekran|walka"><i>Esc</i>Wróć do lotu</button>`;
  korzen.append(dom);
  const cele = [...dom.querySelectorAll('.cel')], h2 = dom.querySelector('h2'), opis = dom.querySelector('.opis'), gl = dom.querySelector('.glowny'), nap = gl.querySelector('.nap'), pas = gl.querySelector('s');
  const g0 = MIEJSCE_GRACZA[S.id], M = P.mapa; let ostatni = null, wLocie = false, t = 0, ciag = null, nad = null, bylo = '', tempo = 1 / 24, bylT = null, zost = null, k = 1;
  const przes = FLOTY.map(() => [0, 0]), strony = new Map(), drogaKm = (d) => { const [, v, j] = /^([\d\s\u00a0,]+)(tys\.|mln)?/.exec(d); return parseFloat(v.replace(/[\s\u00a0]/g, '').replace(',', '.')) * (j === 'mln' ? 1e6 : j ? 1e3 : 1); }, naKm = (v) => (v >= 1e6 ? `${naTekst(v / 1e6, 2)} mln km` : v >= 1e4 ? `${naTekst(v / 1e3)} tys. km` : `${naTekst(v)} km`), celLotu = () => cialo(S.podroz?.cel ?? S.miejsce);
  const wst = (el, v) => { if (el._v !== v) { el._v = v; el.innerHTML = v; } };
  const xCelu = (i) => L.x((i - (S.cele.length - 1) / 2) * 163);

  function odswiez() {
    const u = L.u, kr = SZCZYT_MAPY * u;
    cele.forEach((b, i) => { const x = xCelu(i); b.style.transform = `translate(${x}px,${L.y(x, kr) + (16 + 44 * Math.abs(L.kat(x))) * u}px) translate(-50%,0)`; b.style.width = `${156 * L.m * u}px`; b.setAttribute('aria-pressed', String(S.cele[i] === S.miejsce)); });
    const c = cialo(S.miejsce), lot = S.podroz; wst(h2, napis(doKroju(c.nazwa), { odmiana: 'dumny' }));
    if (lot) { wst(opis, `${lot.cel === S.miejsce ? 'Zostało' : `W drodze: ${celLotu().nazwa}, zostało`} <strong></strong>`); zost = opis.querySelector('strong'); zost._t = null; } else { wst(opis, `${c.d || PAS.d}<em>${c.opis}</em>${c.lad ? '<em>Można wylądować</em>' : ''}`); zost = null; }
    gl.classList.toggle('trwa', !!lot); wst(nap, napis(lot ? 'PRZERWIJ LOT' : 'TRAVEL TO', { odmiana: 'dumny', swiatlo: .06 }));
  }
  function wejdz() { const c = cialo(S.miejsce); ostatni = S.miejsce; M.lec(c.p.map((v) => v * .5), 1.12); }
  function krok(dt) {
    t += dt; k = 1 - Math.exp(-dt * 8); const leci = !!S.podroz;
    if (leci) { const T = S.podroz.t; if (bylT !== null && dt > 0 && T > bylT) tempo += ((T - bylT) / dt - tempo) * .2; bylT = T; if (zost) { const q = `${naKm(drogaKm(celLotu().d || PAS.d) * (1 - T))} · ${czas((1 - T) / tempo)}`; if (zost._t !== q) zost.textContent = zost._t = q; } } else bylT = null;
    if (leci !== wLocie && leci) { const b = cialo(S.podroz.cel).p, d = Math.hypot(b[0] - g0[0], b[1] - g0[1]); M.lec([0, 1, 2].map((i) => (b[i] + g0[i]) / 2), Math.max(.8, Math.min(9, 1.02 / d))); ostatni = S.miejsce; }   // w podróży widać całą drogę: okręt i cel
    else if (ostatni !== S.miejsce || leci !== wLocie) { ostatni = S.miejsce; M.lec(cialo(S.miejsce).p, BLISKO[S.miejsce] || 2.4); }
    wLocie = leci;
    const v = S.podroz ? `scaleX(${S.podroz.t.toFixed(4)})` : 'scaleX(0)'; if (bylo !== v) pas.style.transform = bylo = v;
  }
  const rPlanety = (c, s) => (4.2 + 18.5 * Math.sqrt(c.R / 14158)) * L.u * Math.pow(M.zoom, .46) * (.55 + .45 * s);

  function rysuj(g) {
    const u = L.u, { W, H } = P, pt = (n) => Math.max(n * u, 10.5), sy = (H - SZCZYT_MAPY * u) * .54; M.pole(W, H * 1.3, W / 2, sy); if (!M._k) M.krok(0);
    const K = M._k, skala = K.f / K.o;
    let q = g.createRadialGradient(W / 2, sy, 0, W / 2, sy, Math.max(W, H) * .62); q.addColorStop(0, '#12263c'); q.addColorStop(.45, '#0a1727'); q.addColorStop(1, '#050c16'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    // gwiazdy na kuli nieba: obracają się razem z mapą
    const fg = H * 1.9 * Math.pow(M.zoom, .12); for (const [x, y, z, r, j, c] of GWIAZDY) { const a = x * K.ca - y * K.sa, b = x * K.sa + y * K.ca, gg = b * K.ck - z * K.sk; if (gg < .1) continue; const X = W / 2 + a * fg / gg, Y = sy - (b * K.sk + z * K.ck) * fg / gg; if (X < 0 || X > W || Y < 0 || Y > H) continue; g.globalAlpha = j; g.fillStyle = c; const s = Math.max(1, r * u * 1.15); g.fillRect(X - s / 2, Y - s / 2, s, s); }
    g.globalAlpha = 1; g.lineCap = 'butt';
    // limbus astrolabium: podziałka za orbitą Neptuna
    const rl = 1.13; for (const [r, w, a] of [[rl, 1.3, .62], [rl + .035, .9, .34]]) okrag(g, r, w * u, `rgba(233,196,122,${a})`);
    g.strokeStyle = 'rgba(233,196,122,.6)'; for (let i = 0; i < 180; i++) { const a = i * Math.PI / 90, dl = i % 15 === 0 ? .07 : i % 5 === 0 ? .035 : .018, p = M.rzut([Math.cos(a) * rl, Math.sin(a) * rl, 0]), r = M.rzut([Math.cos(a) * (rl + dl), Math.sin(a) * (rl + dl), 0]); if (!p.przed || !r.przed) continue; g.lineWidth = (i % 15 === 0 ? 1.6 : 1) * u; g.globalAlpha = i % 5 === 0 ? .9 : .5; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(r.x, r.y); g.stroke(); } g.globalAlpha = 1;
    for (const o of ORBITY) { const w = o.id === S.miejsce; okrag(g, o.r, (w ? 2.2 : 1.25) * u, w ? '#ffc061' : o.zlota ? 'rgba(236,194,112,.62)' : 'rgba(255,248,236,.5)'); }
    pasSkal(g, u);
    // wszystko, co stoi w przestrzeni, od najdalszego
    const kolej = CIALA.map((c) => ({ c, e: M.rzut(c.p) })).filter((k) => k.e.przed).sort((a, b) => b.e.g - a.e.g), etykiety = [], cel = cialo(S.miejsce);
    for (const { c, e } of kolej) c.rodzaj === 'gwiazda' ? slonce(g, e, u) : planeta(g, c, e, u, pt, etykiety, skala);
    const s0 = M.rzut(PUNKTY[0].p); port(g, s0, u, pt, etykiety);
    trasa(g, celLotu(), u); gracz(g, u, pt, etykiety); floty(g, u, etykiety);
    // złote łuki przy wybranym celu, jak przy namierzonym okręcie
    if (S.miejsce === 'pas') { const e = M.rzut(cel.p); for (const s of [0, Math.PI]) lukEl(g, e.x, e.y, 26 * u, 26 * u, s - .6, s + .6, u, B.zloto, 2.2, 1.6); etykiety.push({ t: 'Pas asteroid', x: e.x, y: e.y, r: 28 * u, w: 9 }); }
    podpisy(g, etykiety, pt, u);
  }
  function okrag(g, r, gr, barwa) { const w = M.okrag(r, [0, 0, 0], 176); g.lineWidth = gr; g.strokeStyle = barwa; const n = 11; for (let i = 0; i < w.length - 1; i += n) { const c = w[Math.min(w.length - 1, i + (n >> 1))][2]; g.globalAlpha = Math.max(.24, Math.min(1, 1.5 - (c - 2.4) * .62)); g.beginPath(); for (let j = i; j <= Math.min(w.length - 1, i + n); j++) j === i ? g.moveTo(w[j][0], w[j][1]) : g.lineTo(w[j][0], w[j][1]); g.stroke(); } g.globalAlpha = 1; }
  function pasSkal(g, u) { const z = Math.pow(M.zoom, .55), wyb = S.miejsce === 'pas'; for (const [x, y, zz, r, j] of SKALY) { const e = M.rzut([x, y, zz]); if (!e.przed || e.x < 0 || e.x > P.W || e.y < 0 || e.y > P.H) continue; const s = Math.max(1, r * u * z * e.s * 1.15); g.globalAlpha = j * Math.min(1, .4 + e.s * .5); g.fillStyle = wyb ? '#ffd592' : '#cdbb98'; if (s < 2.6) g.fillRect(e.x - s / 2, e.y - s / 2, s, s); else { g.beginPath(); g.moveTo(e.x - s * .6, e.y - s * .1); g.lineTo(e.x - s * .1, e.y - s * .55); g.lineTo(e.x + s * .55, e.y - s * .2); g.lineTo(e.x + s * .4, e.y + s * .4); g.lineTo(e.x - s * .3, e.y + s * .5); g.closePath(); g.fill(); } } g.globalAlpha = 1; }
  function slonce(g, e, u) { const r = 18 * u * Math.pow(M.zoom, .5); g.save(); g.globalCompositeOperation = 'lighter'; let q = g.createRadialGradient(e.x, e.y, 0, e.x, e.y, r * 11); q.addColorStop(0, 'rgba(255,214,140,.55)'); q.addColorStop(.12, 'rgba(255,190,100,.26)'); q.addColorStop(.4, 'rgba(255,170,80,.07)'); q.addColorStop(1, 'rgba(255,160,70,0)'); g.fillStyle = q; g.fillRect(e.x - r * 11, e.y - r * 11, r * 22, r * 22); g.restore(); q = g.createRadialGradient(e.x, e.y, 0, e.x, e.y, r); q.addColorStop(0, '#fffdf4'); q.addColorStop(.62, '#fff0cc'); q.addColorStop(1, '#ffc766'); g.fillStyle = q; g.beginPath(); g.arc(e.x, e.y, r, 0, 7); g.fill(); }
  /** Kierunek do Słońca w układzie oka; głębia przygaszona i dociągnięta ku patrzącemu, żeby bliższe planety nie były czarnymi tarczami. */
  function swiatlo(p) { const K = M._k, l = Math.hypot(...p) || 1, X = -p[0] / l, Y = -p[1] / l, Z = -p[2] / l, a = X * K.ca - Y * K.sa, b = X * K.sa + Y * K.ca; const x = a, y = b * K.sk + Z * K.ck, z = .34 * -(b * K.ck - Z * K.sk) + .42, d = Math.hypot(x, y, z) || 1; return [x / d, y / d, z / d]; }
  function planeta(g, c, e, u, pt, et, skala) {
    const r = rPlanety(c, e.s), wyb = c.id === S.miejsce, ks = c.ksiezyce && wyb, sp = Math.sin(M.kat);
    const pierscien = (a, b) => { if (!c.pierscien) return; const [r0, r1] = c.pierscien, plask = c.pion ? .26 : sp, ob = c.pion ? 1.35 : -.16; g.save(); g.translate(e.x, e.y); g.rotate(ob); for (let i = 0, n = c.pion ? 3 : 11; i < n; i++) { const k = r0 + (r1 - r0) * (i + .5) / n; if (!c.pion && i === 7) continue; g.lineWidth = (r1 - r0) / n * r * (c.pion ? .35 : .98); g.strokeStyle = c.pion ? 'rgba(200,226,230,.5)' : `rgba(${[232, 214, 178].map((v, j) => Math.round(v * (.72 + .28 * hsz(i, 3, j)))).join()},${.5 + .4 * hsz(i, 1, 2)})`; g.beginPath(); g.ellipse(0, 0, k * r, k * r * plask, 0, a, b); g.stroke(); } g.restore(); };
    const ring = (a, b) => { if (!c.ring) return; const R = Math.max(r * 1.62, .0216 * skala * e.s); lukEl(g, e.x, e.y, R, R * sp, a, b, u, '#fff6e6', 2.4 + .5 * Math.log(M.zoom + 1), .8, -.1); lukEl(g, e.x, e.y, R, R * sp, a, b, u, B.zloto2, .9, 0, -.1); };
    const orb = (i) => r * ((c.pierscien && !c.pion ? 2.75 : 1.95) + i * .62), kat = (i) => i * 2.39 + 1 + t * .16 / (i + 1);
    const ksiezyc = (tyl) => { if (ks) c.ksiezyce.forEach((n, i) => { const w = kat(i), o = orb(i), y = -Math.sin(w) * o * sp; if ((Math.sin(w) > 0) !== tyl) return; const x = e.x + Math.cos(w) * o, Y = e.y + y, k = (2.3 + 1.5 * hsz(i, 5, c.R)) * u * Math.pow(M.zoom, .3), [lx, ly] = swiatlo(c.p), q = g.createRadialGradient(x + lx * k * .5, Y - ly * k * .5, 0, x, Y, k * 1.25); q.addColorStop(0, '#f3eee4'); q.addColorStop(.6, '#a8a297'); q.addColorStop(1, '#2b2e36'); g.fillStyle = q; g.beginPath(); g.arc(x, Y, k, 0, 7); g.fill(); if (M.zoom > 1.9) et.push({ t: n, x, y: Y, r: k + 1.5 * u, w: 1, maly: true }); }); };
    if (ks) { g.lineWidth = u; c.ksiezyce.forEach((_, i) => { g.strokeStyle = 'rgba(255,248,236,.26)'; g.beginPath(); g.ellipse(e.x, e.y, orb(i), orb(i) * sp, 0, 0, 7); g.stroke(); }); }
    pierscien(Math.PI, 2 * Math.PI); ring(Math.PI, 2 * Math.PI); ksiezyc(true);
    const [lx, ly, lz] = swiatlo(c.p); g.imageSmoothingQuality = 'high'; g.drawImage(kula(c.id, r * Math.min(2, devicePixelRatio || 1), lx, ly, lz), e.x - r, e.y - r, 2 * r, 2 * r);
    pierscien(0, Math.PI); ring(0, Math.PI); ksiezyc(false);
    const R = c.pion ? r * 1.2 : c.pierscien ? r * c.pierscien[1] : c.ring ? Math.max(r * 1.62, .0216 * skala * e.s) + 2 * u : r;
    if (wyb) for (const s of [0, Math.PI]) lukEl(g, e.x, e.y, R + 12 * u, R + 12 * u, s - .55, s + .55, u, B.zloto, 2.3, 1.6);
    et.push({ t: c.nazwa, x: e.x, y: e.y, r: R + (wyb ? 17 : 6) * u, pion: c.ring ? Math.max(r + 4 * u, R * sp + 5 * u) : r + 4 * u, w: wyb ? 9 : nad === c.id ? 8 : 6, wyb, cialo: r });
  }
  function port(g, e, u, pt, et) { if (!e.przed) return; const wyb = S.miejsce === 'start'; if (M.zoom < 2.6 && !wyb) return; const r = 4.6 * u; g.lineWidth = 5 * u; g.strokeStyle = B.obw; g.beginPath(); g.arc(e.x, e.y, r, 0, 7); g.stroke(); g.lineWidth = 2.2 * u; g.strokeStyle = B.kosc; g.stroke(); g.fillStyle = B.zloto2; g.beginPath(); g.arc(e.x, e.y, 1.9 * u, 0, 7); g.fill(); if (wyb) for (const s of [0, Math.PI]) lukEl(g, e.x, e.y, 15 * u, 15 * u, s - .6, s + .6, u, B.zloto, 2.2, 1.6); et.push({ t: 'Ring Terra Novy', x: e.x, y: e.y, r: (wyb ? 20 : 9) * u, w: wyb ? 9 : 5, wyb }); }
  /** Znaki flot odsuwają się od planet, okrętu gracza i od siebie; cienka nitka zostaje przy prawdziwym miejscu floty. */
  function floty(g, u, et) {
    const zz = .05 / Math.pow(M.zoom, .8), r = (M.zoom < 1.7 ? 6.4 : 7.4) * u, stale = et.filter((e) => e.cialo || e.gracz).map((e) => [e.x, e.y, (e.cialo || 11 * u) + r + 5 * u]), Q = [];
    FLOTY.forEach((f, i) => { const a = M.rzut(f.p), b = M.rzut([f.p[0], f.p[1], f.p[2] + zz]); if (a.przed) Q.push({ f, i, a, bx: b.x, by: b.y, x: b.x, y: b.y }); });
    for (let n = 0; n < 14; n++) for (const q of Q) {
      q.x += (q.bx - q.x) * .06; q.y += (q.by - q.y) * .06;
      for (const [x, y, d] of stale) { const dx = q.x - x, dy = q.y - y, l = Math.sqrt(dx * dx + dy * dy); if (l < d) { const s = (d - l) / (l || 1); q.x += l < 1 ? 0 : dx * s; q.y += l < 1 ? -d : dy * s; } }
      for (const p of Q) if (p !== q) { const dx = q.x - p.x, dy = q.y - p.y, l = Math.sqrt(dx * dx + dy * dy) || 1, d = 34 * u; if (l < d) { const s = (d - l) / l / 2; q.x += dx * s; q.y += dy * s; p.x -= dx * s; p.y -= dy * s; } }
    }
    for (const q of Q) {
      const o = przes[q.i], c = STRONA[q.f.strona]; o[0] += (q.x - q.bx - o[0]) * k; o[1] += (q.y - q.by - o[1]) * k; const x = q.bx + o[0], y = q.by + o[1];
      kreska(g, [[q.a.x, q.a.y], [x, y]], u, c, 1.3, 1.2); g.beginPath(); g.ellipse(q.a.x, q.a.y, 3 * u, 1.6 * u, 0, 0, 7); g.fillStyle = c; g.fill(); godlo(g, q.f.strona, x, y, r, { u, obw: 1.8 }); et.push({ t: `${q.f.nazwa}, ${q.f.ile}`, x, y, r: r + 5 * u, w: 5, flota: true });
    }
  }
  const naTrasie = (k, a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.min(.16, l * .3) * 4 * k * (1 - k); return [mieszaj(a[0], b[0], k), mieszaj(a[1], b[1], k), mieszaj(a[2], b[2], k) + h]; };
  function trasa(g, cel, u) {                                           // linia lotu: złota nitka nad płaszczyzną orbit
    const n = 64, T = S.podroz?.t ?? null, pk = []; for (let i = 0; i <= n; i++) { const e = M.rzut(naTrasie(i / n, g0, cel.p)); if (e.przed) pk.push([e.x, e.y]); }
    g.save(); g.lineCap = 'round'; const rys = (L2, w, c, d) => { g.setLineDash(d || []); g.lineDashOffset = d ? -t * 14 * u : 0; g.lineWidth = w; g.strokeStyle = c; g.beginPath(); L2.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    rys(pk, 4.6 * u, 'rgba(5,12,22,.7)'); if (T === null) rys(pk, 2 * u, B.zloto, [9 * u, 7 * u]); else { rys(pk, 1.6 * u, 'rgba(255,184,74,.4)'); rys(pk.slice(0, Math.max(2, Math.ceil(T * n) + 1)), 2.6 * u, B.zloto); } g.restore();
  }
  function gracz(g, u, pt, et) {
    const cel = celLotu(), T = S.podroz?.t ?? 0, a = M.rzut(naTrasie(T, g0, cel.p)), b = M.rzut(naTrasie(Math.min(1, T + .02), g0, cel.p)); if (!a.przed) return; const w = Math.atan2(b.y - a.y, b.x - a.x);
    const wz = S.podroz ? 0 : (1 - st(1.7, 2.7, M.zoom)) * 40 * u; if (wz > 1) kreska(g, [[a.x, a.y], [a.x, a.y - wz]], u, B.kosc, 1.4, 1.3); a.y -= wz;   // z daleka okręt stoi na nóżce nad planetą, żeby jej nie zasłaniał
    g.save(); g.translate(a.x, a.y); g.rotate(w); g.beginPath(); g.moveTo(12 * u, 0); g.lineTo(-8 * u, 7 * u); g.lineTo(-4 * u, 0); g.lineTo(-8 * u, -7 * u); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 6 * u; g.strokeStyle = B.obw; g.stroke(); g.lineWidth = 3 * u; g.strokeStyle = B.zloto; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore();
    et.push({ t: S.gracz.nazwa, x: a.x, y: a.y, r: 14 * u, w: 8, gracz: true });
  }
  /** Podpisy bez nachodzenia: ważniejsze najpierw, każdy próbuje ośmiu stron znaku, potem dalszego miejsca z nitką; raz wybrana strona trzyma się, póki jest wolna. */
  const STRONY8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [.76, -.72], [.76, .72], [-.76, -.72], [-.76, .72]], BOKI = Array.from({ length: 24 }, (_, i) => i), BOKI_FLOT = BOKI.filter((i) => ![2, 5, 7].includes(i % 8));   // flota stoi na nóżce, więc pod nią podpisu nie ma
  function podpisy(g, lista, pt, u) {
    const zaj = [], m = 7 * u, dol = (x) => L.y(Math.max(0, Math.min(P.W, x)), P.krLuku) - 8 * u; for (const e of lista) { const q = e.maly ? e.r : e.cialo ? Math.max(e.cialo, e.r * .55) : e.r * .8; zaj.push([e.x - q, e.y - q, e.x + q, e.y + q, e]); }
    lista.sort((a, b) => b.w - a.w); for (const e of lista) {
      const px = pt(e.wyb ? 17 : e.maly ? 13 : e.w >= 6 ? 14.5 : 13.5), waga = e.wyb ? 700 : e.maly ? 500 : 600, w = szerTekstu(g, e.t, px, waga), byla = strony.get(e.t) ?? (e.gracz ? 2 : 0);
      const pole = (n) => { const [sx, sy] = STRONY8[n % 8], d = (n >= 16 ? 58 : n >= 8 ? 26 : 3) * u, rx = e.r + d, ry = (e.pion || e.r) + d, x = e.x + sx * rx + (sx > 0 ? 0 : sx < 0 ? -w : -w / 2), y = e.y + sy * ry + (sy > 0 ? px * .95 : sy < 0 ? -px * .15 : px * .36); return [x - m, y - px, x + w + m, y + 5 * u, x, y, sx, sy]; };
      const wolne = (q) => q[0] >= 0 && q[2] <= P.W && q[1] >= 0 && q[3] <= dol(q[4]) && q[3] <= dol(q[4] + w) && !zaj.some((z) => z[4] !== e && q[0] < z[2] && q[2] > z[0] && q[1] < z[3] && q[3] > z[1]);
      const kolej = e.flota ? BOKI_FLOT : BOKI, ile = e.maly ? 8 : kolej.length; let n = byla < 8 && wolne(pole(byla)) ? byla : -1, q; for (let i = 0; n < 0 && i < ile; i++) { if (kolej[i] >= 8 && byla >= 8 && wolne(pole(byla))) n = byla; else if (wolne(pole(kolej[i]))) n = kolej[i]; } if (n >= 0) q = pole(n); if (n < 0) { strony.delete(e.t); continue; } strony.set(e.t, n); zaj.push([q[0], q[1], q[2], q[3], null]);
      if (n >= 8) { const l = Math.sqrt(q[6] * q[6] + q[7] * q[7]); kreska(g, [[e.x + q[6] / l * e.r * .9, e.y + q[7] / l * e.r * .9], [q[6] ? (q[6] > 0 ? q[4] - 4 * u : q[4] + w + 4 * u) : e.x, q[7] > 0 ? q[5] - px : q[7] < 0 ? q[5] + 4 * u : q[5] - px * .36]], u, 'rgba(255,246,230,.7)', 1, 1); }
      pisz(g, e.t, q[4], q[5], px, { waga, barwa: e.wyb ? '#ffe0ad' : e.maly ? '#e2dfd6' : B.kosc });
    }
  }
  const pod = (x, y) => { let n = null, d = 1e9; for (const id of S.cele) { const c = cialo(id), e = M.rzut(c.p); if (!e.przed || (id === 'start' && M.zoom < 2.6)) continue; const r = Math.max(24 * L.u, c.R ? rPlanety(c, e.s) + 8 * L.u : 0), k = Math.hypot(e.x - x, e.y - y); if (k < r && k < d) { d = k; n = id; } } return n; };
  // ręka na mapie: przeciąganie obraca, kółko zbliża, klik wybiera
  korzen.addEventListener('pointerdown', (e) => { if (S.ekran !== 'mapa' || e.target.closest('button,.karta')) return; const p = P.punkt(e); if (p.y > L.y(p.x, P.krLuku)) return; ciag = { x: p.x, y: p.y, dl: 0 }; korzen.setPointerCapture?.(e.pointerId); });
  korzen.addEventListener('pointermove', (e) => { if (S.ekran !== 'mapa') return; const p = P.punkt(e); if (ciag) { const dx = p.x - ciag.x, dy = p.y - ciag.y; ciag.dl += Math.abs(dx) + Math.abs(dy); ciag.x = p.x; ciag.y = p.y; if (ciag.dl > 5) M.obroc(dx / L.u, dy / L.u); } else { nad = pod(p.x, p.y); korzen.style.cursor = nad ? 'pointer' : ''; } });
  korzen.addEventListener('pointerup', () => { if (!ciag) return; const c = ciag; ciag = null; if (c.dl <= 5) { const id = pod(c.x, c.y); if (id) S.akcja('miejsce', id); } });
  korzen.addEventListener('pointercancel', () => { ciag = null; });
  korzen.addEventListener('wheel', (e) => { if (S.ekran !== 'mapa') return; e.preventDefault(); M.kolko(e.deltaY); }, { passive: false });
  /** Podziałka celów we wstędze: kropka na cel, wybrany ma złoty wpust. */
  function podzialka(g, kr) { const u = L.u; S.cele.forEach((id, i) => { const x = xCelu(i), w = id === S.miejsce, lot = S.podroz?.cel === id; if (w || lot) L.wpust(g, x - 44 * u, x + 44 * u, kr, 7 * u, (w ? 6.6 : 4.6) * u, S.podroz ? (lot ? S.podroz.t : 0) : 1, B.zloto); else L.na(g, x, kr, (g) => { g.fillStyle = B.tusz; g.beginPath(); g.arc(0, 7 * u, (nad === id ? 3.6 : 2.4) * u, 0, 7); g.fill(); }); if (i) { const a = xCelu(i - 1); for (let k = 1; k < 6; k++) { const X = mieszaj(a, x, k / 6), d = Math.min(Math.abs(X - a), Math.abs(x - X)); if (d < 48 * u && (w || S.cele[i - 1] === S.miejsce)) continue; L.na(g, X, kr, (g) => { g.fillStyle = 'rgba(13,34,54,.4)'; g.fillRect(-.6 * u, 5 * u, 1.2 * u, 4 * u); }); } } }); }
  return { dom, odswiez, wejdz, krok, rysuj, podzialka };
}
