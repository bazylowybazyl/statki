// DOMY, WIEŻE I DOKI MIASTA WOJSKOWEGO JAKO MIEJSCA (czyste): co, gdzie i jak obrócone. Kwartał liczy się z ziarna na żądanie, a wieże, pirsy, sprzęt i statki stoją zawsze.
// Miejsce to cztery liczby: x, y (w poprzek ringu, z miasta), z (wysokość) i jedna całkowita `rzecz` = kąt (10 bitów) | model (8) | los (6). Miejsca idą blokami po 64, posortowane w kwartale tak, żeby blok był zwarty.
import { Bufor, TW } from './miastoBufor.js';
import { BRYLY_MIASTA, ODCINEK, POL_PIRSU, wiezaMiasta } from './miastoBryly.js';
import { NABRZEZE as NAB } from './doki.js';
import { MODELE, zabudowaKwartalu } from './miastoKwartal.js';
import { losy } from './miastoGeometria.js';
import { zBufora } from './miastoModele.js';
import { szczytKwartalu } from './miastoStale.js';
import { OSIE, TOR_Z } from './miastoWojsko.js';

const { PI, round, min, max, sqrt, floor, abs } = Math, TAU = 2 * PI;
export const BLOK = 64, PUSTE = -1e6;
export const rzecz = (kat, model, los) => (round((kat / TAU - floor(kat / TAU)) * 1024) & 1023) | model << 10 | (los & 63) << 18;

/** Drzewa ogrodów: trzy kępy, z daleka znikają w barwie dachu. */
function drzewa(nr, g) { const B = new Bufor(), los = losy(91 + nr), n = g ? 1 : 3; for (let i = 0; i < n; i++) { const x = g ? 0 : (los() - .5) * 13, y = g ? 0 : (los() - .5) * 13, h = (g ? 13 : 8 + 7 * los()), r = g ? 9 : 4.2 + 2.4 * los(); if (!g) B.bel([x, y, 0], [x, y, h * .4], 1.1, TW.GRAFIT); B.toczenie(x, y, 0, g ? [[r, 2], [r * .8, h * .75], [0, h]] : [[r * .5, h * .24], [r, h * .45], [r * .86, h * .72], [0, h]], TW.OGROD, g ? 5 : 7); } return B; }

/** Wszystkie modele miasta. `domy` — z `czytajPlik`. → { lista: [{ nazwa, front, poziomy: [bliski, średni] }], nr: Map } */
export function modeleMiasta(domy, M) {
  const lista = [], nr = new Map(), dodaj = (nazwa, front, poziomy) => { nr.set(nazwa, lista.length); lista.push({ nazwa, front, poziomy }); }, zPliku = new Map(domy.map((m) => [m.nazwa, m]));
  for (const [nazwa] of MODELE) { const m = zPliku.get(nazwa); if (m) dodaj(nazwa, m.front, m.poziomy); else { const f = BRYLY_MIASTA[nazwa]; if (!f) throw new Error('Miasto wojskowe: brak modelu ' + nazwa); dodaj(nazwa, -PI / 2, [0, 1].map((g) => zBufora(f(g)))); } }
  for (const m of domy) if (!nr.has(m.nazwa)) dodaj(m.nazwa, m.front, m.poziomy);
  for (const [nazwa, f] of Object.entries(BRYLY_MIASTA)) if (!nr.has(nazwa)) dodaj(nazwa, 0, [0, 1].map((g) => zBufora(f(g))));
  for (let i = 0; i < 3; i++) dodaj('drzewa-' + i, 0, [0, 1].map((g) => zBufora(drzewa(i, g))));
  M.wieze.forEach((w, i) => dodaj('wieza-' + i, 0, [0, 1].map((g) => zBufora(wiezaMiasta(w.rodzaj, w.h, w.r, g, i + 1)))));
  if (lista.length > 256) throw new Error('Miasto wojskowe: za dużo modeli ' + lista.length); return { lista, nr };
}

/** Rozkłada miejsca [x, y, z, rzecz]… na zwarte bloki po 64: kolumny i rzędy według położenia. → Float32Array długości 4 × 64 × bloków, wolne miejsca puste. */
export function wBloki(P) {
  const n = P.length / 4, b = Math.ceil(n / BLOK), w = new Float32Array(4 * BLOK * b); for (let i = 0; i < BLOK * b; i++) w[4 * i + 2] = PUSTE; if (!n) return w;
  const kol = max(1, round(sqrt(b))), wKol = Math.ceil(n / kol / BLOK) * BLOK, nry = Array.from({ length: n }, (_, i) => i).sort((p, q) => P[4 * p] - P[4 * q]); let o = 0;
  for (let k = 0; k * wKol < n; k++) { const c = nry.slice(k * wKol, (k + 1) * wKol).sort((p, q) => P[4 * p + 1] - P[4 * q + 1]); for (const i of c) { w[o++] = P[4 * i]; w[o++] = P[4 * i + 1]; w[o++] = P[4 * i + 2]; w[o++] = P[4 * i + 3]; } } return w;
}
/** Miejsca domów i drzew jednego kwartału. `front` — kierunek frontu każdego modelu, `drzewa` — numer pierwszego modelu drzew. Kwartał przychodzi jako zwykły obiekt, więc liczy to też worker. */
export function miejscaKwartalu(k, front, drzewa) {
  const q = zabudowaKwartalu(k), n = q.domy.length / 5, z = q.zielen.length / 4, P = new Float64Array(4 * (n + z)); let o = 0;
  for (let i = 0; i < n; i++) { const m = q.domy[5 * i]; P[o++] = q.domy[5 * i + 1]; P[o++] = q.domy[5 * i + 2]; P[o++] = k.baza + q.domy[5 * i + 3]; P[o++] = rzecz(q.domy[5 * i + 4] - front[m], m, (i * 37 + k.id * 11) & 63); }
  for (let i = 0; i < z; i++) { P[o++] = q.zielen[4 * i]; P[o++] = q.zielen[4 * i + 1]; P[o++] = k.baza + q.zielen[4 * i + 2]; P[o++] = rzecz(i * 2.4, drzewa + i % 3, i & 63); } return wBloki(P);
}

/** To, co stoi zawsze: wieże, bramy, pirsy, sprzęt i statki. → { stale, duze, zielen }: `duze` widać z każdej odległości, `stale` to drobniejszy sprzęt, `zielen` — drzewa przy alejach. */
export function miejscaStale(M, nr) {
  const duze = [], stale = [], los = losy(M.ziarno ^ 0x3a5f), na = (L, nazwa, x, y, z, kat = 0) => { const m = nr.get(nazwa); if (m === undefined) throw new Error('Miasto wojskowe: ' + nazwa); L.push(x, y, z, rzecz(kat, m, floor(los() * 64))); };
  M.wieze.forEach((w, i) => na(duze, 'wieza-' + i, w.x, w.z, w.kwartal < 0 ? w.g : w.g + szczytKwartalu(M.kwartaly[w.kwartal].stopnie) - 3, w.kat));
  for (const p of M.pirsy) {
    const h = p.gora ? NAB.gora : NAB.dol, n = floor(p.dl / ODCINEK), a = POL_PIRSU[p.rodzaj], dl = n * ODCINEK, zn = p.ku, kon = p.z - zn * dl / 2, g = zn > 0 ? 0 : PI;
    for (let i = 0; i < n; i++) { const y = p.z + (i - (n - 1) / 2) * ODCINEK; na(duze, 'pirs-' + p.rodzaj, p.x, y, h, g); if (p.rodzaj !== 'dworzec' && los() < .34) na(stale, 'd-pociag', p.x, y, h, 0); } na(duze, 'pirs-glowka', p.x, p.z + zn * (dl / 2 + 185), h);
    const w = (L, nazwa, s, t, x, dz = 0, kat = s > 0 ? 0 : PI) => na(L, nazwa, p.x + s * (a + x), kon + zn * t, h + dz, kat), wzdl = (r) => zn * PI / 2 * (los() < r ? 1 : -1);
    for (const s of [-1, 1]) {
      let t = p.rodzaj === 'dworzec' ? 420 : 330;
      if (p.rodzaj === 'dworzec') { while (t < dl - 300) { const d = los() < .6, l = d ? 220 : 150; if (los() < .72) w(stale, d ? 'statek-220' : 'statek-150', s, t, 140, 34, wzdl(.6)); t += l + 90 + 240 * los(); } continue; }
      while (t < dl - 260) {
        const r = los(); if (r < .24) { w(stale, 'd-stanowisko', s, t + 260, 0); t += 560; continue; }
        if (p.rodzaj === 'przeladunek') {
          const l = r < .86 ? 912 : 220, duzy = l > 500; if (t + l > dl - 60) break; w(duze, duzy ? 'm03' : 'statek-220', s, t + l / 2, duzy ? 82 : 80, -6, wzdl(.7)); const ile = duzy ? 2 + floor(3 * los()) : 1; for (let i = 0; i < ile; i++) w(stale, 'd-suwnica', s, t + l * (.16 + .70 * (i + .2 + .6 * los()) / ile), 0);
          for (let v = 90; v < l - 40; v += 170) if (los() < .84) w(stale, 'mw-kontenery', s, t + v, 215 - a, 0, PI / 2); t += l + 120 + 140 * los();
        } else {
          const [m, l, bok, pod] = r < .44 && t + 1755 < dl - 200 ? ['aquila', 1755, 372, 10] : r < .70 ? ['pancernik', 711, 178, 20] : r < .90 ? ['niszczyciel', 325, 92, 30] : ['velox', 167, 50, 30]; if (t + l > dl - 40) break;
          w(duze, m, s, t + l / 2, bok, pod, wzdl(.75)); const ra = max(1, round(l / 420)), zu = max(1, round(l / 700)); for (let i = 0; i < ra; i++) w(stale, 'd-ramie', s, t + l * (ra > 1 ? .2 + .6 * i / (ra - 1) : .5), 0); for (let i = 0; i < zu; i++) w(stale, 'd-zuraw', s, t + l * (.1 + .8 * los()), -14); w(stale, 'd-most', s, t + l * .5 + 40, 0);
          let v = 130; while (v < l - 60) { const q = los(), [c, dv] = q < .42 ? ['d-plyty', 250] : q < .62 ? ['d-kule', 290] : q < .84 && v + 300 < l ? ['mw-hala', 440] : ['d-plyty', 330]; w(stale, c, s, t + v, 235 - a, 0, c === 'd-kule' ? undefined : PI / 2); v += dv; } t += l + 140 + 190 * los();
        }
      }
    }
  }
  // Drzewa bulwarów i chodników przy alejach: dwa rzędy przy kanale, po jednym przy każdej pierzei.
  const dr = nr.get('drzewa-0'), P = []; if (dr !== undefined) {
    const rzad = (f, od, do_, wzdluz) => { for (let t = od; t < do_; t += 58) for (const e of [-1390, -205, -95, 95, 205, 1390]) { if (los() < .12) continue; const u = t + (los() - .5) * 26, v = f(u) + e + (los() - .5) * 22, x = wzdluz ? u : v, y = wzdluz ? v : u, r2 = x * x + (y - TOR_Z) ** 2; if (r2 < 2250 ** 2 || (wzdluz && abs(x - OSIE.aleja(y)) < 1600) || (!wzdluz && (abs(y - OSIE.dokiG(x)) < 1600 || abs(y - OSIE.dokiD(x)) < 1600)) || (abs(e) > 1000 && abs(y - TOR_Z) < 3600)) continue; P.push(x, y, M.grunt(x, y) + 1, rzecz(t, dr + floor(los() * 3), floor(los() * 64))); } };
    rzad(OSIE.aleja, -130500, -19500, false); rzad(OSIE.dokiG, -55000, 55000, true); rzad(OSIE.dokiD, -55000, 55000, true);
  }
  return { duze: wBloki(duze), stale: wBloki(stale), zielen: wBloki(P) };
}

/**
 * Trzy pudła na model do rysowania z daleka: pasy wysokości z obwiedniami tego, co w nich stoi, i średnie barwy. → Float32Array po 24 liczby na model:
 * trzy razy [x0, y0, x1, y1, z0, z1], potem ściana rgb, światło ściany rgb.
 */
export function pudlaModeli(lista) {
  const w = new Float32Array(24 * lista.length); lista.forEach((m, nr) => {
    const { v, i: I, pudlo: b } = m.poziomy[1], n = I.length / 3, sk = [0, 1, 2].map((k) => (b[k + 3] - b[k]) / 65535), P = (q) => [b[0] + (v[4 * q] & 65535) * sk[0], b[1] + (v[4 * q] >>> 16) * sk[1], b[2] + (v[4 * q + 1] & 65535) * sk[2]], H = b[5] - max(0, b[2]), z0 = max(0, b[2]), prog = [0, .38, .74, 1].map((t) => z0 + H * t), pud = Array.from({ length: 3 }, () => [1e9, 1e9, -1e9, -1e9, 1e9, -1e9]), kol = [0, 0, 0], em = [0, 0, 0]; let suma = 1e-9;
    for (let t = 0; t < n; t++) {
      const q = [I[3 * t], I[3 * t + 1], I[3 * t + 2]], T = q.map(P), [A, B, C] = T, nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]), pole = sqrt(nx * nx + ny * ny + nz * nz) / 2, lo = min(A[2], B[2], C[2]), hi = max(A[2], B[2], C[2]);
      for (let k = 0; k < 3; k++) if (hi > prog[k] + H * .02 && lo < prog[k + 1] - H * .02 && pole > 1) { const p = pud[k]; for (const c of T) { p[0] = min(p[0], c[0]); p[1] = min(p[1], c[1]); p[2] = max(p[2], c[0]); p[3] = max(p[3], c[1]); } p[4] = min(p[4], max(prog[k], lo)); p[5] = max(p[5], min(hi, prog[k + 1])); }
      const c = v[4 * q[0] + 2], e = v[4 * q[0] + 3], K = c >>> 24, uv = K >= 128 && K !== 129, p8 = (x, s) => ((x >>> s & 255) / 255) ** 2; if (abs(nz) / 2 < pole * .7) { suma += pole; for (let k = 0; k < 3; k++) { kol[k] += pole * p8(c, 8 * k); em[k] += pole * (uv ? [.16, .13, .095][k] : p8(e, 8 * k) * 4); } }
    }
    for (let k = 0; k < 3; k++) { const p = pud[k][0] > 1e8 ? [0, 0, .1, .1, z0, z0 + .1] : pud[k]; w.set([p[0], p[1], p[2], p[3], k ? p[4] : min(0, p[4]), p[5]], 24 * nr + 6 * k); } w.set([...kol.map((q) => q / suma), ...em.map((q) => min(1.2, q / suma))], 24 * nr + 18);
  }); return w;
}
