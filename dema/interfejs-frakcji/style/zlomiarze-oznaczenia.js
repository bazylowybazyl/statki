// ZŁOMIARZE — OZNACZENIA: ten sam kadr z samymi znakami, podpisy markerem na taśmie, a na dole pełny wzornik: ta sama strona w każdej sytuacji.
import { OKRETY, obraz } from '../dane.js';
import { B, blacha, malujNa, pasy, pisz, spaw, szklo, tasma, wczytaj, wytnij } from './zlomiarze-blacha.js';
import { MONO, NAZWA_STRONY, chwyt, grot, mysliwiec, pelny, znak, znakRingu } from './zlomiarze-znaki.js';
import { oznakuj, podMysza } from './zlomiarze-walka.js';

const WZOR = 316, KOL = ['Blisko', 'Daleko', 'Namierzony', 'Uszkodzony', 'Poza kadrem', 'Myśliwce', 'Na radarze', 'Na mapie'], WIERSZE = [['wrog', 'bellator', 'Patrol 3'], ['swoj', 'kruk', 'Straż 6'], ['neutralny', 'frachtowiec', 'Kupcy 2'], ['wrak', 'atlant', '']];
export const cssOznaczenia = '.swiat.wierzch{pointer-events:none}';

export function oznaczenia({ korzen, S, P }) {
  const el = korzen.ownerDocument.createElement('div'); el.className = 'ekran'; korzen.append(el); el.innerHTML = '<canvas class="swiat"></canvas><canvas class="swiat wierzch"></canvas>';
  const [swiat, wzor] = el.querySelectorAll('canvas'), stan = { nadHud: false, pod: null, cel: null, n: 1 }, st = {}; let klucz = '';
  for (const [, id] of WIERSZE) st[id] = wczytaj(obraz(`${OKRETY[id].plik}-gora`));

  function rysujWzor() {
    const u = P.u, k = `${P.W}|${P.H}|${WIERSZE.map(([, id]) => +st[id].complete).join('')}`; if (k === klucz) return; klucz = k; const g = P.plotno(wzor, P.W, P.H), szer = Math.min(P.x1 - P.x0, 1920 * u) - 80 * u, x0 = (P.W - szer) / 2, y0 = P.H - WZOR * u, kr = (szer - 190 * u) / 8, rz = 66 * u, X = (i) => x0 + 190 * u + kr * (i + .5), Y = (i) => y0 + 66 * u + rz * i;
    // podkład: jedna przygaszona blacha, żeby skały i kadłuby z kadru nie wchodziły w tabelę
    { const bx = x0 - 30 * u, bw = szer + 60 * u, by = y0 - 22 * u, bh = P.H - by + 14 * u; blacha(g, wytnij([[bx, by + 10 * u, 0], [bx + 24 * u, by, 1], [bx + bw - 60 * u, by + 3 * u, 0], [bx + bw, by + 22 * u, 0], [bx + bw, by + bh, 0], [bx, by + bh, 0]], u, 71), bx, by - 4 * u, bw, bh + 8 * u, { rodzaj: 'czarna', ziarno: 19, u, skala: 2.4, nity: [by + 11 * u], przygas: .34, ozdoba: (q) => pasy(q, bx, by - 4 * u, 13 * u, bh + 8 * u, u, { krok: 12, a: '#b58416' }) }); spaw(g, [[bx + 14 * u, y0 + 32 * u], [bx + bw, y0 + 32 * u]], { u, gr: 5.5, barwa: '#7d6c5b', obwodka: 1.6 }); }
    KOL.forEach((t, i) => malujNa(g, t, X(i), y0 + 19 * u, 12.5 * u, { os: 'center', barwa: B.farba, obrys: 2.4 * u, u }));
    const statek = (id, x, y, w, ciemny) => { const i = st[id]; if (!i.complete || !i.naturalWidth) return { x0: x - w / 2, x1: x + w / 2, y0: y - 12 * u, y1: y + 12 * u }; const h = w * i.naturalHeight / i.naturalWidth; g.save(); g.filter = ciemny ? 'grayscale(.9) brightness(.55)' : 'brightness(1.25)'; g.drawImage(i, x - w / 2, y - h / 2, w, h); g.restore(); return { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 }; };
    const kreska = (x, a, b, barwa) => { for (const [c, l] of [[B.sadza, 5.6 * u], [barwa, 2.4 * u]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(x, a); g.lineTo(x, b); g.stroke(); } };
    WIERSZE.forEach(([s, id, flota], r) => {
      const y = Y(r), wr = s === 'wrak'; if (r) { g.strokeStyle = 'rgba(243,232,210,.13)'; g.lineWidth = u; g.beginPath(); g.moveTo(x0, y - rz / 2 + .5); g.lineTo(x0 + szer, y - rz / 2 + .5); g.stroke(); }
      znak(g, s, x0 + 15 * u, y, 12.5 * u, { u, gr: 4.2 * u }); malujNa(g, NAZWA_STRONY[s], x0 + 42 * u, y + 7.5 * u, 15 * u, { barwa: B[s], obrys: 2.6 * u, u });
      const mies = (sz, wy) => { const i = st[id]; return Math.min(sz * u, wy * u * (i.naturalWidth || 2) / (i.naturalHeight || 1)); }, a0 = statek(id, X(0), y + 12 * u, mies(92, 36), wr); kreska(X(0), y - 11 * u, a0.y0 + 7 * u, B[s]); znak(g, s, X(0), y - 20 * u, 9 * u, { u, gr: 3.4 * u });
      statek(id, X(1), y, 24 * u, wr); znak(g, s, X(1), y, 19 * u, { u, gr: 4 * u });
      if (wr) { tasma(g, 'do cięcia, nie strzela', X(3), y, u); } else {
        const q = statek(id, X(2), y, 60 * u); chwyt(g, s, { x0: q.x0 + 3 * u, x1: q.x1 - 3 * u, y0: Math.max(q.y0, y - 16 * u), y1: Math.min(q.y1, y + 16 * u) }, { u: u * .8 });
        const a3 = statek(id, X(3), y + 17 * u, mies(78, 26)); kreska(X(3), y - 4 * u, a3.y0 + 6 * u, B[s]); znak(g, s, X(3), y - 13 * u, 9 * u, { u, gr: 3.4 * u, pekniety: true }); spaw(g, [[X(3) - 17 * u, y - 28 * u], [X(3) + 17 * u, y - 28 * u]], { u, postep: .31, gr: 4.4, barwa: B[s], obwodka: 1.8 });
        grot(g, s, X(4) - 22 * u, y, 0, 10.5 * u, { u }); pisz(g, '4,14 km', X(4) + 14 * u, y + 4.5 * u, `${13 * u}px ${MONO}`, B.krem, { obrys: 2.2 * u });
        for (const [a, b] of [[-20, 9], [0, -10], [21, 6]]) mysliwiec(g, s, X(5) + a * u, y + b * u, 5.4 * u, -.35);
      }
      // radar: kawałek dysku z nóżką
      const xr = X(6); szklo(g, xr - 58 * u, y - 27 * u, 116 * u, 54 * u, u, { r: 5, zar: .3 }); g.save(); g.beginPath(); g.rect(xr - 55 * u, y - 24 * u, 110 * u, 48 * u); g.clip(); g.strokeStyle = 'rgba(255,172,60,.6)'; g.lineWidth = 1.1 * u; g.setLineDash([5 * u, 4 * u]); g.beginPath(); g.ellipse(xr, y + 26 * u, 84 * u, 30 * u, 0, 0, 7); g.stroke(); g.setLineDash([]); g.restore();
      for (const [a, h, m] of wr ? [[0, 20, 5]] : [[-20, 22, 6], [18, 14, 4.4]]) { const px = xr + a * u, py = y + 15 * u; g.strokeStyle = B[s]; g.lineWidth = 1.3 * u; g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - h * u); g.stroke(); g.beginPath(); g.ellipse(px, py, 3.4 * u, 1.5 * u, 0, 0, 7); g.stroke(); pelny(g, s, px, py - h * u, m * u); }
      if (wr) { znakRingu(g, X(7) - 40 * u, y, 10 * u, { u, barwa: B.krem }); pisz(g, 'ring, dok', X(7) - 18 * u, y + 4.5 * u, `${13 * u}px ${MONO}`, B.krem, { obrys: 2.4 * u }); } else { g.strokeStyle = 'rgba(240,225,200,.4)'; g.lineWidth = 1.3 * u; g.setLineDash([22 * u, 2 * u, 9 * u, 3 * u]); g.beginPath(); g.ellipse(X(7), y + 62 * u, 120 * u, 62 * u, 0, -2.4, -.75); g.stroke(); g.setLineDash([]); pelny(g, s, X(7) - 40 * u, y + 4 * u, 6.5 * u); pisz(g, flota, X(7) - 26 * u, y + 8.5 * u, `${13 * u}px ${MONO}`, B[s], { obrys: 2.6 * u }); }
    });
  }
  function klatka(dt) {
    const u = P.u, g = P.plotno(swiat, P.W, P.H), pas = (WZOR + 30) * u, M = oznakuj(g, S, P, { u, dt, pas, zakryte: pas, stan, luz: 30 * u }), zaj = [];
    // podpisy: co znaczy znak przy tym okręcie
    for (const m of M) {
      const { k } = m, s = { wrog: 'wróg', swoj: 'swój', neutralny: 'neutralny' }[k.strona], t = m.poza ? `${s}, poza kadrem` : m.cel ? `${s}, namierzony` : `${s}${k.kadlub < .6 ? `, uszkodzony, ${Math.round(k.kadlub * 100)}%` : m.daleki ? ', daleko' : ', blisko'}`;
      let x = m.x, y = m.y, os = 'center'; if (m.poza) { os = x > P.W - 130 * u ? 'right' : x < 130 * u ? 'left' : 'center'; x += os === 'right' ? 22 * u : os === 'left' ? -22 * u : 0; y -= (m.bok === 'd' ? 60 : 31) * u; } else if (m.cel) { x = m.q.cx; y = Math.max(m.q.y0, 24 * u) - 34 * u; if (y < 18 * u) y = m.q.y1 + 36 * u; } else y -= m.r + (k.kadlub < .6 ? 29 : 17) * u;
      if (y < 14 * u) { y = m.y + 2 * u; x = m.x + m.r + (k.strona === 'wrog' ? 82 : 14) * u; os = 'left'; } for (let i = 0; i < 6; i++) { const w = 90 * u, q = zaj.find((a) => Math.abs(a[0] - x) < 2 * w * .9 && Math.abs(a[1] - y) < 21 * u); if (!q) break; y = q[1] - 23 * u; } zaj.push([x, y]); if (os === 'center') { const w = (t.length * 3.7 + 14) * u; x = Math.max(w, Math.min(P.W - w, x)); } tasma(g, t, x, y, u, { os });
    }
    // to, czego w kadrze akurat nie ma: myśliwce obu stron i wrak
    const fx = P.W / 2 - 520 * u, fy = P.H * .615, t = S.t * .6; for (const [s, dx, n, op] of [['swoj', 0, 3, 'własne myśliwce'], ['wrog', 205 * u, 3, 'wrogie myśliwce']]) { for (let i = 0; i < n; i++) mysliwiec(g, s, fx + dx + (i - 1) * 24 * u + Math.sin(t + i) * 5 * u, fy + (i === 1 ? -13 : 0) * u + Math.cos(t + i * 2) * 4 * u, 6 * u, s === 'swoj' ? -.35 : 2.8); tasma(g, op, fx + dx, fy + 30 * u, u); }
    const wx = P.W / 2 + 330 * u, wy = P.H * .57; znak(g, 'wrak', wx, wy, 13 * u, { u, gr: 3.6 * u }); tasma(g, 'wrak, do cięcia', wx, wy + 30 * u, u); rysujWzor();
  }
  return { el, odswiez() {}, klatka, klik(e) { const nr = podMysza(S, P, P.punkt(e), P.u); if (nr) S.akcja('cel', nr); }, ruch(e) { stan.pod = podMysza(S, P, P.punkt(e), P.u); } };
}
