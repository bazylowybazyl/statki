// MARS — znaki okrętów w kadrze, namierzony cel, groty poza kadrem i celownik pod myszą. Wszystko na jednej kanwie nad obrazem gry.
import { naTekst } from '../dane.js';
import { B, BARWA, K, granice, grot, klocki, kroj, namiar, skos, szerKroju, tekst, wRece, wygladz, zasiegReki, znak } from './mars-rys.js';

const km = (v) => `${naTekst(v, v < 10 ? 1 : 0)} km`;
const wielkosc = (m) => (m >= 1000 ? 17 : m >= 500 ? 15 : m >= 220 ? 13 : 11.5);
const nachodzi = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Znaki w świecie. `hud` — wysokość pasa przyrządów na dole [px], w którym nic nie rysujemy. */
export function swiat(S, P) {
  const st = { cel: S.cel, z: 1, zgubiony: 0, stary: null, wstrzas: 0, strona: 0, metka: null, nadCelem: false, otw: 0, tarcza: S.tarcza, kadlub: S.kadlub };
  const zajete = [];
  const wolne = (r) => !zajete.some((q) => nachodzi(q, r));

  /** Metka celu: nazwa, odległość, tarcza i kadłub; stoi wprost na obrazie, z ciemną obwódką liter. → prostokąt */
  function metka(g, o, xx, y, u) {
    const W = 176 * u, zas = zasiegReki(S), daleko = zas > 0 && o.km > zas, h = 19 * u;
    let hn = h; const nazwa = o.okret.nazwa.toUpperCase(), sz = szerKroju(nazwa, hn); if (sz > W * 1.25) hn *= W * 1.25 / sz;
    kroj(g, nazwa, xx, y + h, hn, { barwa: '#fff', obw: 3 * u });
    const w = kroj(g, naTekst(o.km, 1), xx, y + 56 * u, 27 * u, { odmiana: 'waski', barwa: daleko ? B.popiol : B.kosc, obw: 3 * u });
    tekst(g, 'km', xx + w + 6 * u, y + 56 * u, 17 * u, { barwa: B.popiol, obw: 3 * u });
    tekst(g, daleko ? 'poza zasięgiem' : o.okret.klasa, xx + w + 30 * u, y + 56 * u, 15 * u, { barwa: daleko ? B.plomien : B.popiol, obw: 3 * u });
    for (const [i, v, c, n] of [[0, o.tarcza, B.magenta, 'Tarcza'], [1, o.kadlub, B.kosc, 'Kadłub']]) {
      const yy = y + (69 + i * 19) * u; tekst(g, n, xx, yy + 11 * u, 13.5 * u, { barwa: B.popiol, obw: 2.6 * u });
      klocki(g, xx + 46 * u, yy + 1 * u, 92 * u, 10 * u, v, 8, c, { obw: 2 * u }); tekst(g, `${Math.round(v * 100)}%`, xx + 148 * u, yy + 11 * u, 14 * u, { barwa: v < .4 ? B.plomien : B.kosc, waga: 600, obw: 2.6 * u });
    }
    return [xx, y, xx + W, y + 108 * u];
  }
  /** Obraz szarpany w ukośnych pasach: tylko ułamek sekundy, gdy cel zniknął albo dostaliśmy. */
  function szarpnij(g, r, sila, rysuj) {
    const n = 6, h = (r[3] - r[1]) / n; for (let i = 0; i < n; i++) { const d = ((i * 37 + Math.floor(sila * 9) * 53) % 17 - 8) / 8 * 26 * sila * P.u; g.save(); g.beginPath(); g.rect(r[0] - 80 * P.u, r[1] + i * h, r[2] - r[0] + 160 * P.u, h + .5); g.clip(); g.translate(d, 0); rysuj(); g.restore(); }
  }

  return {
    st,
    krok(dt) {
      if (S.cel !== st.cel) { st.stary = S.kontakty.find((k) => k.nr === st.cel) || null; st.zgubiony = S.cel === null ? 1 : 0; st.cel = S.cel; st.z = 0; }
      st.otw = granice(st.otw + (st.nadCelem ? dt : -dt) / .16, 0, 1); st.z = Math.min(1, st.z + dt / .2); st.zgubiony = Math.max(0, st.zgubiony - dt / .18);
      if (st.kadlub - S.kadlub > .004 || st.tarcza - S.tarcza > .03) st.wstrzas = 1; st.kadlub = S.kadlub; st.tarcza = S.tarcza; st.wstrzas = Math.max(0, st.wstrzas - dt / .22);
    },
    rysuj(g, { hud = 0, tasma = hud, podpisy = true, opis = null, mysz = null, lewo = false } = {}) {
      const u = P.u, dol = P.H - hud, ml = (lewo ? 262 : 130) * u, mp = (lewo ? 130 : 236) * u; zajete.length = 0; if (mysz) zajete.push([mysz.x - ml, mysz.y - 40 * u, mysz.x + mp, mysz.y + 48 * u]); const groty = [], L = [];
      for (const o of S.kontakty) { const q = P.pole(o); if (!q) continue; const nisko = P.H - (q.cx < P.W / 2 - 260 * u ? tasma : hud), wDole = hud && q.cy > nisko && q.cx > P.x0 && q.cx < P.x1; (q.wKadrze && !wDole ? L : groty).push({ o, q }); }
      L.sort((a, b) => (b.o.nr === S.cel) - (a.o.nr === S.cel) || a.o.km - b.o.km);
      // najpierw miejsca znaków, żeby podpisy ich nie przykryły
      for (const { o, q } of L) { const r = wielkosc(o.okret.m) * u; q.r = r; q.zx = granice(q.cx, 40 * u, P.W - 40 * u); q.zy = Math.max(26 * u, q.y0 - r * 1.38 - 9 * u); if (o.nr !== S.cel) zajete.push([q.zx - r, q.zy - r * 1.4, q.zx + r, q.zy + r * 1.4]); }
      for (const { o, q } of L) {
        const cel = o.nr === S.cel, uszk = o.kadlub < .4;
        if (cel) {
          const s = { x0: Math.max(24 * u, q.x0), x1: Math.min(P.W - 24 * u, q.x1), y0: Math.max(34 * u, q.y0), y1: Math.min(dol - 14 * u, q.y1) };
          // kursor na celu: znak rozchyla się, żeby napisy celownika zmieściły się w środku
          st.nadCelem = !!mysz && mysz.x > s.x0 - 60 * u && mysz.x < s.x1 + 60 * u && mysz.y > s.y0 - 40 * u && mysz.y < s.y1 + 40 * u; const nw = wygladz(st.otw);
          if (mysz && nw > 0) { s.x0 += (Math.min(s.x0, mysz.x - ml + 4 * u) - s.x0) * nw; s.x1 += (Math.max(s.x1, mysz.x + mp - 8 * u) - s.x1) * nw; s.y0 += (Math.min(s.y0, mysz.y - 34 * u) - s.y0) * nw; s.y1 += (Math.max(s.y1, mysz.y + 34 * u) - s.y1) * nw; }
          namiar(g, o.strona, s, u, st.z, { l: q.x0 < 0, p: q.x1 > P.W });
          // metka po tej stronie celu, gdzie nie wejdzie na celownik ani na inny znak; raz wybrana strona zostaje, póki jest wolna
          const mw = 190 * u, mh = (opis ? 130 : 108) * u, yc = granice((s.y0 + s.y1) / 2 - 54 * u, 20 * u, dol - 130 * u), xc = granice((s.x0 + s.x1) / 2 - 88 * u, 12 * u, P.W - mw - 12 * u);
          const M = [[s.x1 + 34 * u, yc], [s.x0 - 34 * u - 176 * u, yc], [xc, s.y1 + 34 * u], [xc, s.y0 - 34 * u - mh]], pasuje = ([x, y]) => x > 8 * u && x + mw < P.W - 6 * u && y > 8 * u && y + mh < dol && wolne([x - 6 * u, y, x + mw, y + mh]);
          if (!pasuje(M[st.strona])) { const n = M.findIndex(pasuje); st.strona = n >= 0 ? n : M[0][0] + mw < P.W ? 0 : 1; }
          const [x, y] = st.metka = M[st.strona]; g.save(); g.globalAlpha = wygladz(st.z);
          zajete.push(metka(g, o, x, y, u)); if (opis) tekst(g, opis(o, 'cel'), x, y + 124 * u, 15 * u, { barwa: B.plomien, obw: 3 * u }); g.restore(); continue;
        }
        znak(g, o.strona, q.zx, q.zy, q.r, { uszk });
        if (!podpisy) continue;
        const daleko = o.km > 3.9, nazwa = opis || o.strona === 'wrog' || !daleko ? o.okret.nazwa : '', a = nazwa && !daleko ? nazwa : km(o.km), b = nazwa && !daleko ? km(o.km) : '';
        const px = 15 * u; g.font = `condensed 600 ${px}px Bahnschrift`; const wa = g.measureText(a).width, wb = b ? g.measureText(b).width + 8 * u : 0;
        for (const s of [1, -1]) {
          const x = q.zx + s * (q.r + 8 * u), szer = Math.max(wa + wb, opis ? 120 * u : 0), pr = [s > 0 ? x : x - szer, q.zy - 9 * u, s > 0 ? x + szer : x, q.zy + (opis ? 27 : 9) * u]; if (pr[0] < 6 || pr[2] > P.W - 6 || !wolne(pr)) continue; zajete.push(pr);
          tekst(g, a, pr[0], q.zy + 5.5 * u, px, { waga: 600, barwa: o.strona === 'wrog' ? '#fff' : B.kosc, obw: 3 * u }); if (b) tekst(g, b, pr[0] + wa + 8 * u, q.zy + 5.5 * u, px, { barwa: B.popiol, obw: 3 * u }); if (opis) tekst(g, opis(o, daleko ? 'daleko' : 'blisko'), pr[0], q.zy + 23 * u, 15 * u, { barwa: B.plomien, obw: 3 * u }); break;
        }
        if (uszk) { const w = q.r * 2, x = q.zx - w / 2, y = q.zy + q.r * 1.5 + 1 * u; if (y < q.y0 + 4 * u) klocki(g, x, y, w, 5 * u, o.kadlub, 4, B.plomien, { obw: 1.6 * u }); }
      }
      // poza kadrem: grot na brzegu, sąsiednie rozsunięte
      const mx = 30 * u, x0 = mx, x1 = P.W - mx, y0 = 34 * u, y1 = P.H - Math.max(hud + 22 * u, 34 * u), cx = P.W / 2, cy = P.H / 2, br = { l: [], r: [], g: [], d: [] };
      for (const { o, q } of groty) {
        const dx = q.cx - cx, dy = q.cy - cy, sx = dx > 0 ? (x1 - cx) / dx : dx < 0 ? (x0 - cx) / dx : 1e9, sy = dy > 0 ? (y1 - cy) / dy : dy < 0 ? (y0 - cy) / dy : 1e9, s = Math.min(sx, sy);
        const e = { o, x: cx + dx * s, y: cy + dy * s, kat: Math.atan2(dy, dx) }; (sx < sy ? (dx > 0 ? br.r : br.l) : dy > 0 ? br.d : br.g).push(e);
      }
      for (const [k, os, min, a, b] of [['l', 'y', 44, y0, y1], ['r', 'y', 44, y0, y1], ['g', 'x', 118, x0 + 60 * u, x1 - 60 * u], ['d', 'x', 118, x0 + 60 * u, x1 - 60 * u]]) {
        const w = br[k].sort((p, q) => p[os] - q[os]); let ost = -1e9; for (const e of w) { e[os] = granice(Math.max(e[os], ost + min * u), a, b); ost = e[os]; } for (let i = w.length - 2; i >= 0; i--) w[i][os] = Math.min(w[i][os], w[i + 1][os] - min * u);
        for (const e of w) {
          const cel = e.o.nr === S.cel; grot(g, e.o.strona, e.x, e.y, e.kat, u * (cel ? 1.35 : 1), { uszk: e.o.kadlub < .4 });
          const t = cel ? `${e.o.okret.nazwa} ${km(e.o.km)}` : km(e.o.km), px = (cel ? 17 : 14) * u, o = { waga: cel ? 600 : 400, barwa: cel ? '#fff' : B.kosc, obw: 3 * u };
          if (k === 'l') tekst(g, t, e.x + 26 * u, e.y + 5 * u, px, o); else if (k === 'r') tekst(g, t, e.x - 24 * u, e.y + 5 * u, px, { ...o, os: 'right' }); else tekst(g, t, e.x + 17 * u, e.y + (k === 'd' ? 2 : 9) * u, px, o);
          if (opis) { const y = e.y + (k === 'g' ? 26 : k === 'd' ? 19 : 22) * u, q = { barwa: B.plomien, obw: 3 * u }; if (k === 'r') tekst(g, opis(e.o, 'poza'), e.x - 24 * u, y, 15 * u, { ...q, os: 'right' }); else tekst(g, opis(e.o, 'poza'), e.x + (k === 'l' ? 26 : 17) * u, y, 15 * u, q); }
        }
      }
      if (st.zgubiony > 0 && st.stary && st.metka) { const [x, y] = st.metka; g.save(); g.globalAlpha = st.zgubiony; szarpnij(g, [x, y, x + 176 * u, y + 108 * u], st.zgubiony, () => metka(g, st.stary, x, y, u)); g.restore(); }
    },
    szarpnij,
    /** Okręt pod punktem planszy (klik w scenę). */
    trafienie(x, y) { let n = null, d = 1e9; for (const o of S.kontakty) { const q = P.pole(o); if (!q?.wKadrze) continue; const m = 26 * P.u; if (x > q.x0 - m && x < q.x1 + m && y > q.y0 - 2.2 * m && y < q.y1 + m) { const k = Math.hypot(x - q.cx, y - q.cy); if (k < d) { d = k; n = o; } } } return n; }
  };
}

/** Celownik: dwa ukośne magazynki broni w ręce, obok jej klawisz i nazwa z taśmy, odległość kursora, tarcza i kadłub gracza. */
export function celownik(S, P) {
  let skala = 400; { let a = 0, b = 0; for (const k of S.kontakty) { const d = Math.hypot(k.x - 2560, (720 - k.y) / .643); if (k.km && d) { a += d; b += k.km; } } if (b) skala = a / b; }
  let rozwarcie = 0;
  const rysuj = (g, dt) => {
    const u = P.u, { x, y } = P.mysz, bronie = wRece(S).slice(0, 4), zas = zasiegReki(S), d = Math.hypot((x - P.kx) / P.k - 2560, (720 - (y - P.ky) / P.k) / .643) / skala, poza = !bronie.length || d > zas;
    rozwarcie += ((poza ? 1 : 0) - rozwarcie) * (1 - Math.exp(-dt * 14)); const r = (25 + 12 * rozwarcie) * u, h = 46 * u;
    g.save(); g.translate(x, y); g.lineCap = 'butt';
    [-1, 1].forEach((s, i) => {   // magazynki: pełne = można strzelać; przy dwóch broniach lewy należy do pierwszej, prawy do drugiej
      const b = bronie[Math.min(i, bronie.length - 1)], p = b ? S.gotowosc(b) : 0, w = 8 * u, X = s * r - w / 2 - K * h / 2; g.fillStyle = 'rgba(8,2,4,.8)'; skos(g, X - 2.5 * u, -h / 2 - 2 * u, w + 5 * u, h + 4 * u); g.fill();
      if (b) { const hp = h * p; g.fillStyle = poza ? B.cien : p >= 1 ? B.zar : B.plomien; skos(g, X, h / 2 - hp, w, hp); g.fill(); if (p < 1) { g.fillStyle = '#fff'; skos(g, X + K * hp, h / 2 - hp - 1.5 * u, w, 2.5 * u); g.fill(); } }
    });
    const kreski = (w, k) => { g.lineWidth = w; g.strokeStyle = k; g.beginPath(); const a = 4 * u, e = 11 * u; g.moveTo(-e, 0); g.lineTo(-a, 0); g.moveTo(a, 0); g.lineTo(e, 0); g.moveTo(K * a, -a); g.lineTo(K * e, -e); g.moveTo(-K * a, a); g.lineTo(-K * e, e); g.stroke(); }; kreski(5 * u, 'rgba(8,2,4,.85)'); kreski(2 * u, '#fff');
    // wiersz broni: ten sam równoległobok z cyfrą i ta sama nazwa co na taśmie; kafelek napełnia się skosem razem z nią
    const X = r + 19 * u, o = { obw: 2.6 * u, cien: 5 * u }, n = bronie.length, kr = 27 * u, y0 = n ? -(n * kr + 17 * u) / 2 : 0, stan = (q) => (q.laduje > 0 ? `${naTekst(q.laduje, 1)} s` : 'gotowa'), dl = (t, px, w) => { g.font = `condensed ${w} ${px * u}px Bahnschrift`; return g.measureText(t).width; };
    const podpis = !n ? 'Brak broni w ręce' : poza ? 'poza zasięgiem' : `${n === 1 ? `${bronie[0].krotko}, ` : ''}zasięg ${naTekst(zas, zas % 1 ? 1 : 0)} km`, wn = bronie.map((q) => 19 * u + K * 22 * u + 16 * u + dl(q.nazwa, 17, 600) + dl(q.laduje > 0 ? '00,0 s' : 'gotowa', 16, 600)), sp = dl(podpis, 15, 600);
    const lewo = rysuj.lewo = x + X + Math.max(sp, ...wn) > P.W - 10 * u, xw = (w) => (lewo ? -X - w : X);   // przy prawej krawędzi ekranu opis broni przechodzi na lewą stronę celownika
    bronie.forEach((q, i) => {
      const yy = y0 + i * kr, X = xw(wn[i]), hb = 22 * u, wb = 19 * u, p = S.gotowosc(q), kaf = () => { g.fillStyle = 'rgba(8,2,4,.9)'; skos(g, X - 2.4 * u, yy - 2 * u, wb + 4.8 * u, hb + 4 * u); g.fill(); g.fillStyle = '#2a0810'; skos(g, X, yy, wb, hb); g.fill(); g.fillStyle = poza ? B.cien : B.zar; skos(g, X, yy, wb * p, hb); g.fill(); }; kaf();
      kroj(g, q.k, X + wb / 2 + K * hb / 2, yy + hb - 4.5 * u, 13 * u, { os: 'center', barwa: p > .5 ? '#160408' : '#fff' });
      const xt = X + wb + K * hb + 8 * u, w = tekst(g, q.nazwa, xt, yy + 16.5 * u, 17 * u, { ...o, waga: 600 }); tekst(g, stan(q), xt + w + 8 * u, yy + 16.5 * u, 16 * u, { ...o, waga: 600, barwa: q.laduje > 0 ? '#fff' : B.plomien });
    });
    tekst(g, podpis, xw(sp), n ? y0 + n * kr + 14 * u : 5 * u, 15 * u, { ...o, barwa: poza && n ? B.plomien : '#f0dcd2', waga: 600 });
    tekst(g, `${naTekst(d, 1)} km`, lewo ? X : -X, 0, 17 * u, { ...o, os: lewo ? 'left' : 'right', waga: 600 });
    // tarcza i kadłub gracza pod ręką
    [[S.tarcza, B.magenta], [S.kadlub, B.kosc]].forEach(([v, k], i) => { const yy = (9 + i * 9) * u; klocki(g, lewo ? X : -X - 56 * u, yy, 56 * u, 6 * u, v, 5, k, { obw: 1.6 * u }); });
    g.restore();
  };
  return rysuj;
}
