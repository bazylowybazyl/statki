// WYBRANE — oznaczenia okrętów z Terra Novy (romb, koło, kwadrat; wypełnienie = kadłub; złote łuki na namierzonym) w interfejsie Marsa: te same
// kształty i linie, tylko pismo i radar są z ekranu walki Marsa. Jeden zestaw znaków rysuje świat, radar, mapę i wykaz.
import { C } from './barwy.js';
import { naTekst, obraz } from '../dane.js';
import { STRONA, STRONA_N, godlo, kreska, lukEl, miniatura } from './terra-nova-rysik.js';
import { B, granice, kroj, szerKroju, tekst, wygladz, zasiegReki } from './mars-rys.js';

export { STRONA, STRONA_N };
export const ZLOTO = '#ffb84a', OBW = 'rgba(8,2,4,.9)';
const km = (v) => `${naTekst(v, 1)} km`;
/** Pismo znaków: krój Marsa, zawsze z ciemną obwódką. → szerokość */
export const pisz = (g, t, x, y, px, { waga = 600, os = 'left', barwa = B.kosc, u = 1 } = {}) => tekst(g, t, x, y, px, { waga, os, barwa, obw: Math.max(1.6, 2.7 * u) });
const mierz = (g, t, px, waga = 600) => { g.font = `condensed ${waga} ${px}px Bahnschrift, "Arial Narrow", sans-serif`; return g.measureText(t).width; };

/** Znak na radarze i w wykazie: ten sam kształt co w świecie, myśliwce i stacja w małej odmianie. */
export function znak(g, strona, x, y, r, { rodzaj = 'okret', kat = 0, pelne = 1 } = {}) {
  const c = STRONA[strona];
  if (rodzaj === 'mysliwiec') {
    const q = r / 3.4; g.save(); g.translate(x, y); g.rotate(kat); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [w, k] of [[3.2, OBW], [0, c]]) { g.fillStyle = g.strokeStyle = k; if (strona === 'swoj') { g.beginPath(); g.arc(0, 0, 2.1 * q + w / 2, 0, 7); g.fill(); g.lineWidth = 1.4 * q + w; g.beginPath(); g.arc(0, 0, 4.6 * q, -.85, .85); g.stroke(); } else { g.beginPath(); g.moveTo(5.2 * q, 0); g.lineTo(0, 2.5 * q); g.lineTo(-5.2 * q, 0); g.lineTo(0, -2.5 * q); g.closePath(); if (w) { g.lineWidth = w; g.stroke(); } g.fill(); } }
    g.restore(); return;
  }
  if (rodzaj === 'stacja') { for (const [w, k] of [[4.6, OBW], [1.8, c]]) { g.lineWidth = w; g.strokeStyle = k; g.lineJoin = 'miter'; g.strokeRect(x - r * .85, y - r * .56, r * 1.7, r * 1.12); g.beginPath(); g.moveTo(x - r * 1.4, y); g.lineTo(x + r * 1.4, y); g.stroke(); } return; }
  godlo(g, strona, x, y, r * .86, { u: 1, pelne: strona === 'wrak' ? 0 : pelne, linia: strona === 'wrak' ? 2 : 1.6, obw: 1.7 });
}
/** Namierzony na radarze: te same dwa złote łuki co w kadrze. */
export const celRadaru = (g, q, r) => { for (const s of [0, Math.PI]) lukEl(g, q.px, q.py, r + 5.5, r + 5.5, s - .95, s + .95, 1, ZLOTO, 2, 1.5); };
export const RADAR = Object.freeze({ znak, cel: celRadaru });

/** Mały albo daleki okręt: dwie otwarte połówki znaku po bokach, kadłub między nimi zostaje odsłonięty. */
export function polowki(g, strona, q, u, c = STRONA[strona]) {
  const a = Math.max(15 * u, (q.x1 - q.x0) / 2 + 7 * u), b = Math.max(11 * u, (q.y1 - q.y0) / 2 + 5 * u), x = q.cx, y = q.cy;
  if (strona === 'swoj') for (const s of [0, Math.PI]) lukEl(g, x, y, a, b, s - .72, s + .72, u, c, 1.8, 1.6);
  else for (const s of [-1, 1]) { const e = Math.min(b, 13 * u); kreska(g, strona === 'wrog' ? [[x + s * (a - e * .62), y - e], [x + s * a, y], [x + s * (a - e * .62), y + e]] : [[x + s * (a - 5 * u), y - e * .8], [x + s * a, y - e * .8], [x + s * a, y + e * .8], [x + s * (a - 5 * u), y + e * .8]], u, c, 1.8, 1.6); }
}

/** Znaki w świecie: to samo wejście co `swiat` Marsa, więc ekran walki Marsa bierze je bez zmian. */
export function swiat(S, P) {
  const st = { wstrzas: 0, tarcza: S.tarcza, kadlub: S.kadlub, cel: S.cel, z: 1, nad: null };
  function znakOkretu(g, k, q, podpis, u) {
    const duzy = q.x1 - q.x0 > 96 * u, r = (duzy ? 8.5 : 7) * u, c = STRONA[k.strona], noga = duzy ? 20 * u : 9 * u, y0 = duzy ? Math.max(q.y0 + (q.y1 - q.y0) * .16, 8 * u) : q.y0, zx = granice(q.cx, 16 * u, P.W - 16 * u), zy = Math.max(26 * u, y0 - noga - r * 1.3);
    if (zy + r * 1.3 < y0) kreska(g, [[zx, zy + r * 1.3], [zx, y0]], u, c, 1.5, 1.5); if (!duzy) polowki(g, k.strona, q, u); godlo(g, k.strona, zx, zy, r, { u, pelne: k.kadlub });
    if (podpis) { const px = 16 * u, lewo = zx + r + 9 * u + mierz(g, podpis, px) > P.W - 8 * u; pisz(g, podpis, lewo ? zx - r - 9 * u : zx + r + 9 * u, zy + 5.4 * u, px, { os: lewo ? 'right' : 'left', u }); }
  }
  function opisCelu(g, k, x, y, W, u) {
    let h = 17 * u; const n = k.okret.nazwa.toUpperCase(), sz = szerKroju(n, h); if (sz > W) h *= W / sz; kroj(g, n, x, y, h, { barwa: '#fff', obw: 2.8 * u });
    const zas = zasiegReki(S), daleko = zas > 0 && k.km > zas; pisz(g, `${km(k.km)}${daleko ? ', poza zasięgiem' : ` ${k.okret.klasa}`}`, x, y + 21 * u, 16.5 * u, { u, barwa: daleko ? B.plomien : B.kosc });
    [['Tarcza', k.tarcza, B.magenta], ['Kadłub', k.kadlub, STRONA[k.strona]]].forEach(([t, v, c], i) => { const Y = y + (38 + i * 17) * u, a = x + 46 * u, b = 92 * u; pisz(g, t, x, Y + 5 * u, 14.5 * u, { waga: 400, u, barwa: C('#f0dcd2') }); kreska(g, [[a, Y], [a + b, Y]], u, C('rgba(255,240,230,.28)'), 3, 1.7); if (v > .01) kreska(g, [[a, Y], [a + b * v, Y]], u, c, 3.2, 0); pisz(g, `${Math.round(v * 100)}%`, a + b + 40 * u, Y + 5 * u, 14.5 * u, { os: 'right', u }); });
  }
  /** Namierzony: złote łuki wokół kadłuba i nitka do opisu, który staje tam, gdzie nie zasłania innych okrętów ani celownika. */
  function namierzony(g, k, q, u, dol, mysz) {
    const e = wygladz(st.z), roz = (1 - e) * 26 * u, a = (q.x1 - q.x0) / 2 + 16 * u + roz, b = Math.max(18 * u, (q.y1 - q.y0) / 2 + 9 * u) + roz, W = granice(szerKroju(k.okret.nazwa.toUpperCase(), 17 * u) + 4 * u, 182 * u, 222 * u), H = 74 * u; g.save(); g.globalAlpha = e;
    for (const s of [0, Math.PI]) lukEl(g, q.cx, q.cy, a, b, s - .5, s + .5, u, ZLOTO, 2.4, 1.9);
    const d = dol - H - 12 * u, yB = Math.max(24 * u, Math.min(q.cy - 22 * u, d)), xC = granice(q.cx - W / 2, 14 * u, P.W - W - 14 * u), srX = granice(q.cx, xC + 4 * u, xC + W - 4 * u);
    const M = [{ x: q.cx + a + 32 * u, y: yB, od: (p) => [[q.cx + a, q.cy], [p.x - 10 * u, q.cy]] }, { x: q.cx - a - 32 * u - W, y: yB, od: (p) => [[q.cx - a, q.cy], [p.x + W + 8 * u, q.cy]] }, { x: xC, y: q.cy + b + 44 * u, od: (p) => [[srX, q.cy + b * .72], [srX, p.y - 22 * u]] }, { x: xC, y: q.cy - b - H - 8 * u, od: (p) => [[srX, q.cy - b * .72], [srX, p.y + H - 12 * u]] }];
    const wchodzi = (p, r, m) => { const X = Math.min(p.x + W, r[2] + m) - Math.max(p.x, r[0] - m), Y = Math.min(p.y + H, r[3] + m) - Math.max(p.y - 18 * u, r[1] - m * 1.6); return X > 0 && Y > 0 ? 100 + X * Y : 0; };
    const kara = (p, i) => { let z = i * 5; if (p.x < 10 * u || p.x + W > P.W - 10 * u || p.y < 20 * u || p.y > d) z += 1e6; if (mysz) z += 40 * wchodzi(p, [mysz.x - 110 * u, mysz.y - 30 * u, mysz.x + 200 * u, mysz.y + 34 * u], 0); for (const o of S.kontakty) { if (o === k) continue; const r = P.pole(o); if (r?.wKadrze) z += wchodzi(p, [r.x0, r.y0, r.x1, r.y1], 24 * u); } return z; };
    let naj = M[0], nk = 1e12; M.forEach((p, i) => { const z = kara(p, i) - (i === st.str ? 2000 : 0); if (z < nk) { nk = z; naj = p; } }); st.str = M.indexOf(naj);
    kreska(g, naj.od(naj), u, ZLOTO, 1.6, 1.6); opisCelu(g, k, naj.x, naj.y, W, u); g.restore();
  }
  function groty(g, lista, u, hud, opis) {
    const X = P.W / 2, Y = P.H * .46, m = 34 * u, w = [];
    for (const [k, q] of lista) { const dx = q.cx - X, dy = q.cy - Y, dolna = P.H - Math.max(hud + 24 * u, 34 * u), t = Math.min(dx ? ((dx > 0 ? P.W - m : m) - X) / dx : 1e9, dy < 0 ? (m - Y) / dy : 1e9, dy > 0 ? (dolna - Y) / dy : 1e9), x = X + dx * t, y = Y + dy * t; w.push({ k, x, y, kat: Math.atan2(dy, dx), bok: x < m + 2 || x > P.W - m - 2 }); }
    for (let i = 0; i < 6; i++) for (const p of w) for (const r of w) if (p !== r) { const d = Math.hypot(p.x - r.x, p.y - r.y), po = (opis && !p.bok && !r.bok ? 214 : 62) * u; if (d < po) { const c = (po - d) / 2, os = p.bok ? 'y' : 'x', s = p[os] === r[os] ? (p.k.nr > r.k.nr ? 1 : -1) : Math.sign(p[os] - r[os]); p[os] = granice(p[os] + s * c, m, (os === 'x' ? P.W : P.H - hud) - m); } }
    for (const { k, x, y, kat } of w) {
      const c = STRONA[k.strona], r = 6.8 * u, cel = k.nr === S.cel, ex = Math.cos(kat), ey = Math.sin(kat), q = 21 * u, s = 5.5 * u, L = [[x + ex * q, y + ey * q], [x + ex * (q - 8 * u) - ey * s, y + ey * (q - 8 * u) + ex * s], [x + ex * (q - 8 * u) + ey * s, y + ey * (q - 8 * u) - ex * s]];
      g.beginPath(); L.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4.2 * u; g.strokeStyle = OBW; g.stroke(); g.fillStyle = cel ? ZLOTO : c; g.fill(); godlo(g, k.strona, x, y, r, { u, pelne: k.kadlub });
      if (cel) for (const z of [0, Math.PI]) lukEl(g, x, y, r + 7 * u, r + 7 * u, z + kat + Math.PI / 2 - .6, z + kat + Math.PI / 2 + .6, u, ZLOTO, 2, 1.6);
      const px = 15 * u, t = opis ? `${STRONA_N[k.strona]} poza kadrem, ${km(k.km)}` : cel ? `${k.okret.nazwa} ${km(k.km)}` : km(k.km), pion = Math.abs(ey) > .8, sz = mierz(g, t, px); let tx = x - ex * 17 * u, ty = y + 5 * u; if (pion) { tx = granice(x, sz / 2 + 8 * u, P.W - sz / 2 - 8 * u); ty = y - Math.sign(ey) * 17 * u + (ey > 0 ? 0 : 11 * u); } pisz(g, t, tx, ty, px, { os: pion ? 'center' : ex > 0 ? 'right' : 'left', u });
    }
  }
  const slowem = (k, q) => `${STRONA_N[k.strona]}${k.kadlub < .5 ? `, uszkodzony ${Math.round(k.kadlub * 100)}%` : q.x1 - q.x0 > 96 * P.u ? ', blisko' : ', daleko'}`;
  return {
    st,
    krok(dt) { if (S.cel !== st.cel) { st.cel = S.cel; st.z = 0; } st.z = Math.min(1, st.z + dt / .22); if (st.kadlub - S.kadlub > .004 || st.tarcza - S.tarcza > .03) st.wstrzas = 1; st.kadlub = S.kadlub; st.tarcza = S.tarcza; st.wstrzas = Math.max(0, st.wstrzas - dt / .22); },
    rysuj(g, { hud = 0, tasma = hud, opis = false, mysz = null, bezCelu = false } = {}) {
      const u = P.u, m = P.mysz, poza = [], W = []; let nad = null;
      for (const k of S.kontakty) { const q = P.pole(k); if (!q) continue; const nisko = P.H - (q.cx < P.W / 2 - 260 * u ? tasma : hud), wPasie = hud && q.cy > nisko && q.cx > P.x0 && q.cx < P.x1; if (!q.wKadrze || wPasie) { poza.push([k, q]); continue; } W.push([k, q]); if (m.nad && m.x > q.x0 - 8 && m.x < q.x1 + 8 && m.y > q.y0 - 8 && m.y < q.y1 + 8 && (!nad || q.x1 - q.x0 < nad[1].x1 - nad[1].x0)) nad = [k, q]; }
      st.nad = nad?.[0] || null; groty(g, poza, u, hud, opis); for (const [k, q] of W) if (k.nr !== S.cel || bezCelu) znakOkretu(g, k, q, opis ? slowem(k, q) : nad?.[0] === k ? `${k.okret.nazwa} ${km(k.km)}` : null, u);
      const c = !bezCelu && W.find(([k]) => k.nr === S.cel); if (c) { namierzony(g, ...c, u, P.H - hud, mysz); znakOkretu(g, ...c, opis ? `${STRONA_N[c[0].strona]}, namierzony` : null, u); }
    },
    trafienie(x, y) { let n = null, s = 1e9; for (const k of S.kontakty) { const q = P.pole(k); if (!q?.wKadrze) continue; const w = q.x1 - q.x0; if (x > q.x0 - 10 && x < q.x1 + 10 && y > q.y0 - 34 * P.u && y < q.y1 + 10 && w < s) { s = w; n = k; } } return n; }
  };
}

const KSZTALT = { wrog: 'czerwony romb', swoj: 'zielone koło', neutralny: 'niebieski kwadrat', wrak: 'szary krzyżyk' };
/** Wykaz: wiersz to strona, kolumna to sytuacja. Ten sam układ co u Terra Novy, radar i mapa w barwach tego interfejsu. */
export function oznaczenia({ korzen, S, P }) {
  korzen.innerHTML = '<div class="cienWzoru"></div><canvas></canvas>'; const c = korzen.querySelector('canvas'), W = swiat(S, P), duze = { wrog: miniatura(obraz('pancernik-mars-gora')), swoj: miniatura(obraz('pancernik-tn-gora')), neutralny: miniatura(obraz('frachtowiec-tn-gora')) }, male = { wrog: miniatura(obraz('fregata-mars-gora')), swoj: miniatura(obraz('fregata-tn-gora')) };
  const radarek = (g, x, y, u, st) => {
    g.beginPath(); g.ellipse(x, y, 66 * u, 23 * u, 0, 0, 7); g.lineWidth = 3 * u; g.strokeStyle = OBW; g.stroke(); g.fillStyle = C('#0f0709'); g.fill(); g.lineWidth = 1.5 * u; g.strokeStyle = C('rgba(255,240,230,.5)'); g.stroke(); g.lineWidth = u; g.strokeStyle = C('rgba(255,240,230,.26)'); g.beginPath(); g.ellipse(x, y, 36 * u, 12.5 * u, 0, 0, 7); g.stroke();
    const k = STRONA[st], jeden = (dx, y0, y1, r, rodzaj) => { g.lineWidth = 1.4 * u; g.strokeStyle = k; g.globalAlpha = .8; g.beginPath(); g.moveTo(x + dx * u, y + y0 * u); g.lineTo(x + dx * u, y + y1 * u); g.stroke(); g.globalAlpha = 1; g.save(); g.translate(x + dx * u, y + y1 * u); g.scale(u, u); znak(g, st, 0, 0, r, { rodzaj }); g.restore(); };
    jeden(-22, 5, -13, 7.4); if (st === 'wrak') return; jeden(26, -4, 9, 5.4); if (st !== 'neutralny') for (const [a, b] of [[0, -10], [10, -5], [4, 1]]) { g.save(); g.translate(x + a * u, y + b * u); g.scale(u, u); znak(g, st, 0, 0, 2.6, { rodzaj: 'mysliwiec', kat: st === 'wrog' ? Math.PI : 0 }); g.restore(); }
  };
  return {
    odswiez() {},
    klatka(dt) {
      const u = P.u, g = P.plotno(c, P.W, P.H); W.krok(dt); W.rysuj(g, { hud: 372 * u, opis: true });
      const x0 = Math.max(P.x0, 0) + 40 * u, szer = P.x1 - P.x0 - 80 * u, lew = 190 * u, K = ['Blisko', 'Daleko', 'Namierzony', 'Uszkodzony', 'Poza kadrem', 'Myśliwce', 'Na radarze', 'Na mapie'], ks = (szer - lew) / K.length, gora = P.H - 344 * u, H = 82 * u, sk = Math.min(3, Math.max(1, (devicePixelRatio || 1) * P.sk));
      K.forEach((t, i) => pisz(g, t, x0 + lew + ks * (i + .5), gora, 17 * u, { os: 'center', u })); kreska(g, [[x0, gora + 13 * u], [x0 + szer, gora + 13 * u]], u, B.kosc, 1.3, 1.1);
      ['wrog', 'swoj', 'neutralny', 'wrak'].forEach((st, w) => {
        const y = gora + 14 * u + (w < 3 ? H * (w + .5) : H * 3 + 28 * u), k = STRONA[st], kol = (i) => x0 + lew + ks * (i + .5), im = duze[st];
        if (w) kreska(g, [[x0, y - (w < 3 ? H / 2 : 28 * u)], [x0 + szer, y - (w < 3 ? H / 2 : 28 * u)]], u, C('rgba(255,240,230,.26)'), 1, 0);
        godlo(g, st, x0 + 12 * u, y, 9.5 * u, { u }); kroj(g, STRONA_N[st].toUpperCase(), x0 + 34 * u, y - 1 * u, 15 * u, { barwa: '#fff', obw: 2.4 * u }); pisz(g, KSZTALT[st], x0 + 34 * u, y + 19 * u, 15.5 * u, { waga: 400, barwa: C('#f0dcd2'), u });
        if (st === 'wrak') { for (const [i, W2, r] of [[0, 92, 7.6], [1, 34, 6]]) { duze.wrog.rys(g, kol(i), y + 9 * u, W2 * u, -.12, .3, sk); godlo(g, st, kol(i), y - 14 * u, r * u, { u }); } radarek(g, kol(6), y + 3 * u, u, st); return; }
        const statek = (x, W2, alfa = 1) => { const h = W2 * im.prop; g.save(); g.shadowColor = C('rgba(8,2,4,.9)'); g.shadowBlur = 5 * u; im.rys(g, x, y + 12 * u, W2, 0, alfa, sk); g.restore(); return { x0: x - W2 / 2, x1: x + W2 / 2, y0: y + 12 * u - h / 2, y1: y + 12 * u + h / 2, cx: x, cy: y + 12 * u }; };
        const stoi = (q, pelne, r = 7.6) => { const zy = y - 26 * u, d = Math.max(q.y0 + (q.y1 - q.y0) * .22, zy + 13 * u); kreska(g, [[q.cx, zy + r * 1.32 * u], [q.cx, d]], u, k, 1.5, 1.5); godlo(g, st, q.cx, zy, r * u, { u, pelne }); };
        stoi(statek(kol(0), (st === 'swoj' ? 98 : 112) * u), 1); const d = statek(kol(1), 34 * u); polowki(g, st, d, u); stoi(d, 1, 6.4);
        const n = statek(kol(2), (st === 'swoj' ? 88 : 96) * u); for (const s of [0, Math.PI]) lukEl(g, n.cx, n.cy, 63 * u, 30 * u, s - .55, s + .55, u, ZLOTO, 2.2, 1.9); stoi(n, 1);
        const z = statek(kol(3), (st === 'swoj' ? 88 : 96) * u, .82); stoi(z, .3); pisz(g, '30%', z.cx + 15 * u, y - 20 * u, 15 * u, { u });
        { const x = kol(4) - 8 * u, a = -.35, q = 21 * u, ex = Math.cos(a), ey = Math.sin(a), s = 5.5 * u; g.beginPath(); g.moveTo(x + ex * q, y + ey * q); g.lineTo(x + ex * (q - 8 * u) - ey * s, y + ey * (q - 8 * u) + ex * s); g.lineTo(x + ex * (q - 8 * u) + ey * s, y + ey * (q - 8 * u) - ex * s); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4.2 * u; g.strokeStyle = OBW; g.stroke(); g.fillStyle = k; g.fill(); godlo(g, st, x, y, 6.8 * u, { u }); pisz(g, '4,1 km', x - 17 * u, y + 5 * u, 15 * u, { os: 'right', u }); }
        if (st !== 'neutralny') { const x = kol(5); for (const [a, b] of [[-15, 15], [3, 9], [17, 19], [-1, 23]]) male[st].rys(g, x + a * u, y + b * u, 15 * u, st === 'wrog' ? Math.PI : 0, 1, sk); kreska(g, [[x, y - 17 * u], [x, y + 1 * u]], u, k, 1.3, 1.3); godlo(g, st, x, y - 24 * u, 4.6 * u, { u, linia: 1.5 }); pisz(g, '×4', x + 11 * u, y - 19 * u, 15 * u, { u }); } else pisz(g, 'nie mają', kol(5), y + 4 * u, 15 * u, { os: 'center', waga: 400, barwa: C('#f0dcd2'), u });
        radarek(g, kol(6), y + 7 * u, u, st);
        { const x = kol(7), Y = y + 13 * u; g.save(); g.beginPath(); g.ellipse(x, y + 5 * u, 74 * u, 30 * u, 0, 0, 7); g.fillStyle = C('rgba(8,3,6,.82)'); g.fill(); g.clip(); lukEl(g, x - 30 * u, Y - 92 * u, 200 * u, 100 * u, 0, 3.2, u, C('rgba(255,240,230,.4)'), 1.2, 0); g.restore(); const X = x - 36 * u; kreska(g, [[X, Y], [X, Y - 17 * u]], u, k, 1.3, 1.2); godlo(g, st, X, Y - 20 * u, 7 * u, { u, obw: 1.8 }); pisz(g, { wrog: 'Patrol, 3', swoj: 'Straż, 6', neutralny: 'Konwój, 4' }[st], X + 13 * u, Y - 14.6 * u, 15 * u, { u }); }
      });
    }
  };
}
