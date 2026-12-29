// DOMY, WIEŻE I DOKI MIASTA WOJSKOWEGO JAKO MIEJSCA (czyste): co, gdzie i jak obrócone. Kwartał liczy się z ziarna na żądanie, a wieże, pirsy, sprzęt i statki stoją zawsze.
// Miejsce to cztery liczby: x, y (w poprzek ringu, z miasta), z (wysokość) i jedna całkowita `rzecz` = kąt (10 bitów) | model (8) | los (6). Miejsca idą blokami po 64, posortowane w kwartale tak, żeby blok był zwarty.
import { Bufor, TW } from './miastoBufor.js';
import { BRYLY_MIASTA, GRODZ_L, ODCINEK, POL_PIRSU, wiezaMiasta } from './miastoBryly.js';
import { NABRZEZE as NAB } from './doki.js';
import { MODELE, zabudowaKwartalu } from './miastoKwartal.js';
import { losy } from './miastoGeometria.js';
import { zBufora } from './miastoModele.js';
import { szczytKwartalu } from './miastoStale.js';
import { OSIE, TOR_Z } from './miastoWojsko.js';
import { jestProba, naUlicyProby } from '../dzielnicaProbna/miejsce.js';

const { PI, round, min, max, sqrt, floor, abs, cos, sin } = Math, TAU = 2 * PI;
export const BLOK = 64, PUSTE = -1e6;
/** Los zarezerwowany dla bram nad aleją: ich ściany mają same poziome pasy pięter. */
export const LOS_BRAMY = 63;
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

/** Lico grodzi pod dolnymi dokami: wysunięte przed płaską grodź konstrukcji, żeby hangary miały głębię. */
export const GRODZ_Y = -146662;
/** Plac: dworzec pod kopułą, lądowiska z małymi statkami i pawilonami na skraju, latarnie w kręgach. Drzewa w pierścieniach ogrodów dokłada `aleje`. */
function plac(M, na, duze, stale, los) {
  const h = M.hPlacu, P = (r, a) => [cos(a) * r, TOR_Z + sin(a) * r]; na(duze, 'dworzec', 0, TOR_Z, h);
  for (let i = 0; i < 24; i++) { const a = i * PI / 12 + .06, [x, y] = P(1812, a); if (i % 3 === 2) na(stale, 'tn-hm-78x52-d-z1', x, y, h, a + PI + PI / 2); else if (los() < .8) na(stale, ['statek-96', 'statek-62', 'statek-150', 'velox'][i % 4], x, y, h + (i % 4 === 3 ? 20 : 3), a + (los() < .5 ? 0 : PI)); }
  for (const r of [980, 1120, 1700, 1930]) for (let i = 0; i < 144; i++) { const a = i * PI / 72; na(stale, 'latarnia', ...P(r, a), h, a); }
}
/** Aleje: pylony co 1,5 km po obu stronach, pierwsza linia pawilonów i drzewa. → bloki drzew: idą wzdłuż alei po kolei, każda strona osobno, więc są zwarte bez sortowania. */
function aleje(M, na, stale, los, dr) {
  const K = 300, siatka = new Map(), wezel = (i, j) => { const k = i * 4096 + j; let h = siatka.get(k); if (h === undefined) siatka.set(k, h = M.posadzka(i * K, j * K)); return h; }, grunt = (x, y) => { const u = x / K, v = y / K, i = floor(u), j = floor(v), a = u - i, b = v - j; return (wezel(i, j) * (1 - a) + wezel(i + 1, j) * a) * (1 - b) + (wezel(i, j + 1) * (1 - a) + wezel(i + 1, j + 1) * a) * b; };
  const P = [], drzewo = (x, y, h) => P.push(x, y, h, rzecz(los() * TAU, dr + floor(los() * 3), floor(los() * 64))), A = [['aleja', OSIE.aleja, -146100, -5000, false], ['dokiG', OSIE.dokiG, -58000, 58500, true], ['dokiD', OSIE.dokiD, -58500, 57000, true]], PAWILONY = ['tn-hm-78x52-d-z1', 'tn-bk-52x52-d-z1', 'tn-hm-78x52-d-z1', 'tn-bo-przychodnia', 'tn-kw-78x78-n-z1'];
  for (const [id, f, od, do_, wzdluz] of A) {
    // miejsce na alei: `t` wzdłuż, `a` od osi (ze znakiem); wolne, gdy nie wchodzi na plac ani na inną aleję albo jezdnię
    const w = (t, a) => { const s = (f(t + 40) - f(t - 40)) / 80, k = 1 / sqrt(1 + s * s); return wzdluz ? [t - a * s * k, f(t) + a * k] : [f(t) + a * k, t - a * s * k]; }, wolne = (x, y, a) => { if (jestProba() && naUlicyProby(x, y)) return false; if (x * x + (y - TOR_Z) ** 2 < 2330 ** 2) return false; if (id !== 'aleja' && abs(x - OSIE.aleja(y)) < 1580) return false; if (id === 'aleja' && (abs(y - OSIE.dokiG(x)) < 1580 || abs(y - OSIE.dokiD(x)) < 1580)) return false; return abs(a) < 860 || min(abs(y - OSIE.ulicaG(x)), abs(y - OSIE.ulicaD(x)), x > -23300 || id !== 'aleja' ? abs(y - TOR_Z) : 1e9, abs(x - OSIE.towar(y)), abs(x - OSIE.ludzie(y)), abs(sqrt(x * x + (y - TOR_Z) ** 2) - 10100)) > 540; }, kuOsi = (t, zn) => { const [x, y] = w(t, zn * 1400), [p, q] = w(t, zn * 1000); return Math.atan2(q - y, p - x); };
    for (let t = od + 700; t < do_; t += 1500) for (const zn of [-1, 1]) { const [x, y] = w(t, zn * 1262); if (wolne(x, y, 1262)) na(stale, 'pylon', x, y, grunt(x, y), kuOsi(t, zn)); }
    const przyBasenie = (y) => id === 'aleja' && (y < -135000 || y > -14500); for (let t = od + 90; t < do_; t += 104) for (const zn of [-1, 1]) { const [x, y] = w(t, zn * 1428); if (los() < .86 && wolne(x, y, 1428) && !przyBasenie(y)) na(stale, PAWILONY[floor(los() * 5)], x, y, grunt(x, y), kuOsi(t, zn) + PI / 2); }
    for (const zn of [-1, 1]) for (let t = od; t < do_; t += 21) {
      for (const a of [1232, 1330, 1354, 1500]) { const [x, y] = w(t + (los() - .5) * 8, zn * (a + (los() - .5) * 6)); if (los() < .8 && wolne(x, y, a)) drzewo(x, y, grunt(x, y)); }
      // ogrody: szpalery w polach między alejkami, bez skwerów i osi alejki
      for (const [a0, a1, os] of [[128, 394, 260], [598, 834, 715]]) { const a = a0 + (a1 - a0) * los(), u = t + los() * 28, fu = abs(((u / 150) % 1 + 1) % 1 - .5) * 150, sk = sqrt((((u / 600) % 1 + 1) % 1 - .5) ** 2 * 360000 + (a - os) ** 2); if (fu > 69 || abs(a - os) < 10 || (sk < 84 && sk > 27)) continue; const [x, y] = w(u, zn * a); if (wolne(x, y, a)) drzewo(x, y, grunt(x, y)); }
    }
  }
  for (const [r0, r1, ile] of [[660, 905, 1500], [1440, 1642, 2400], [2010, 2160, 1300]]) for (let i = 0; i < ile; i++) { const a = (i + los()) / ile * TAU, r = sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * los()); if (abs((((a - PI / 16) / (PI / 8) + .5) % 1 + 1) % 1 - .5) * PI / 8 * r > 36) drzewo(cos(a) * r, TOR_Z + sin(a) * r, M.hPlacu); }
  const w = new Float32Array(4 * BLOK * Math.ceil(P.length / 4 / BLOK)).fill(0); for (let i = 2; i < w.length; i += 4) w[i] = PUSTE; w.set(P); return w;
}

/** To, co stoi zawsze: wieże, bramy, pirsy, sprzęt i statki. → { stale, duze, zielen }: `duze` widać z każdej odległości, `stale` to drobniejszy sprzęt, `zielen` — drzewa przy alejach. */
export function miejscaStale(M, nr) {
  const duze = [], stale = [], los = losy(M.ziarno ^ 0x3a5f), na = (L, nazwa, x, y, z, kat = 0, l = floor(los() * 63)) => { const m = nr.get(nazwa); if (m === undefined) throw new Error('Miasto wojskowe: ' + nazwa); L.push(x, y, z, rzecz(kat, m, l)); };
  M.wieze.forEach((w, i) => na(duze, 'wieza-' + i, w.x, w.z, w.kwartal < 0 ? w.g : w.g + szczytKwartalu(M.kwartaly[w.kwartal].stopnie) - 3, w.kat, w.rodzaj === 'brama' ? LOS_BRAMY : undefined));
  for (const p of M.pirsy) {
    const h = p.gora ? NAB.gora : NAB.dol, n = floor(p.dl / ODCINEK), a = POL_PIRSU[p.rodzaj], dl = n * ODCINEK, zn = p.ku, kon = p.z - zn * dl / 2, g = zn > 0 ? 0 : PI;
    for (let i = 0; i < n; i++) { const y = p.z + (i - (n - 1) / 2) * ODCINEK; na(duze, 'pirs-' + p.rodzaj, p.x, y, h, g); if (p.rodzaj === 'dworzec') continue; if (los() < .34) na(stale, 'd-pociag', p.x, y, h, 0); if (los() < .65) na(stale, 'd-ciezarowki', p.x, y, h, los() < .5 ? 0 : PI); } na(duze, 'pirs-glowka', p.x, p.z + zn * (dl / 2 + 185), h);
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
  plac(M, na, duze, stale, los); const P = aleje(M, na, stale, los, nr.get('drzewa-0'));
  // Grodź z maszynownią pod dolnymi dokami i próg alei nad krawędzią.
  for (let x = -74700; x < 71500; x += GRODZ_L) na(duze, 'grodz', x, GRODZ_Y, NAB.dnoDol - 18); na(duze, 'prog-alei', OSIE.aleja(-146400), GRODZ_Y - 20, NAB.dol);
  return { duze: wBloki(duze), stale: wBloki(stale), zielen: P };
}

/**
 * Trzy pudła na model do rysowania z daleka: pasy wysokości z obwiedniami tego, co w nich stoi, i średnie barwy. → Float32Array po 24 liczby na model:
 * trzy razy [x0, y0, x1, y1, z0, z1], potem ściana rgb, światło ściany rgb.
 */
export function pudlaModeli(lista) {
  const w = new Float32Array(24 * lista.length); lista.forEach((m, nr) => {
    const { v, i: I, pudlo: b } = m.poziomy[1], n = I.length / 3, sk = [0, 1, 2].map((k) => (b[k + 3] - b[k]) / 65535), P = (q) => [b[0] + (v[4 * q] & 65535) * sk[0], b[1] + (v[4 * q] >>> 16) * sk[1], b[2] + (v[4 * q + 1] & 65535) * sk[2]], H = b[5] - max(0, b[2]), z0 = max(0, b[2]), prog = [0, .38, .74, 1].map((t) => z0 + H * t), pud = Array.from({ length: 3 }, () => [1e9, 1e9, -1e9, -1e9, 1e9, -1e9, 0, 0]), kol = [0, 0, 0], em = [0, 0, 0]; let suma = 1e-9;
    for (let t = 0; t < n; t++) {
      const q = [I[3 * t], I[3 * t + 1], I[3 * t + 2]], T = q.map(P), [A, B, C] = T, nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]), pole = sqrt(nx * nx + ny * ny + nz * nz) / 2, lo = min(A[2], B[2], C[2]), hi = max(A[2], B[2], C[2]);
      for (let k = 0; k < 3; k++) if (hi > prog[k] + H * .02 && lo < prog[k + 1] - H * .02 && pole > 1) { const p = pud[k]; for (const c of T) { p[0] = min(p[0], c[0]); p[1] = min(p[1], c[1]); p[2] = max(p[2], c[0]); p[3] = max(p[3], c[1]); } p[4] = min(p[4], max(prog[k], lo)); p[5] = max(p[5], min(hi, prog[k + 1])); const cz = hi - lo > 1 ? max(0, min(hi, prog[k + 1]) - max(lo, prog[k])) / (hi - lo) : 1; if (nz > 0) p[6] += nz / 2; p[7] += sqrt(nx * nx + ny * ny) / 2 * cz; }
      const c = v[4 * q[0] + 2], e = v[4 * q[0] + 3], K = c >>> 24, uv = K >= 128 && K !== 129, p8 = (x, s) => ((x >>> s & 255) / 255) ** 2; if (abs(nz) / 2 < pole * .7) { suma += pole; const szklo = K === 130 ? .52 : 1; for (let k = 0; k < 3; k++) { kol[k] += pole * p8(c, 8 * k) * szklo; em[k] += pole * (uv ? [.085, .078, .066][k] : p8(e, 8 * k) * 4); } }
    }
    // Suwnica albo rama to nie bryła: pas, w którym jest mało ściany i mało dachu, znika zamiast udawać klocek.
    const pelny = (p) => max(p[6] / ((p[2] - p[0]) * (p[3] - p[1]) + 1), p[7] / (2 * (p[2] - p[0] + p[3] - p[1]) * max(4, p[5] - p[4]) + 1)) > .42;
    for (let k = 0; k < 3; k++) { const p = pud[k][0] > 1e8 || !pelny(pud[k]) ? [0, 0, .1, .1, z0, z0 + .1] : pud[k].slice(0, 6); w.set([p[0], p[1], p[2], p[3], k ? p[4] : min(0, p[4]), p[5]], 24 * nr + 6 * k); } w.set([...kol.map((q) => q / suma), ...em.map((q) => min(1.2, q / suma))], 24 * nr + 18);
  }); return w;
}
