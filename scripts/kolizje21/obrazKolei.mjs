// KOLEJ W MIEŚCIE A I LEWY POKŁAD TAK, JAK RYSUJE JE GRA: części z listy obrazu (`src/game/tor21/miejscaSieci21.js`) wygięte wzorem shadera, moduły pokładu z `lewa21.js`, płyta pokładu
// z dziurami (`otwory`) i to, co stoi obok (`ring21-bryly/swiat.mjs`: kadłub, żebra, porty, bramy, doki). Trójkąty w osiach (łuk, bok, z) do porównania z polem kolizji
// (`porownaj.mjs`, test `kolizjeRinguLewa`).
import fs from 'node:fs';
import path from 'node:path';
import { ZESTAW } from '../tor21-gry.mjs';
import { wczytajCzesc } from '../tor21-podglad.mjs';
import { okolica } from '../ring21-bryly/swiat.mjs';
import { siatkiGlb } from '../kolizje21-miasto.mjs';
import { zSiecia21 } from '../../src/3d/tor21/zestaw21.js';
import { utworzMiejscaSieci } from '../../src/game/tor21/miejscaSieci21.js';
import { TRYB } from '../../src/game/tor21/stale21.js';
import { wygnijPunkt } from '../../src/3d/tor21/luk21.js';
import { POKLAD_LEWY, lewaOrbity21 } from '../../src/game/ringStocznia/lewa21.js';

const LEWA = path.resolve(ZESTAW, '../lewa21'), pamiec = new Map(), siatkiModulu = (plik) => { if (!pamiec.has(plik)) pamiec.set(plik, siatkiGlb(path.join(LEWA, plik))); return pamiec.get(plik); };
export const OPIS = zSiecia21(JSON.parse(fs.readFileSync(path.join(ZESTAW, 'tor21.json'), 'utf8'))), MODULY = JSON.parse(fs.readFileSync(path.join(LEWA, 'lewa21.json'), 'utf8')).moduly;

/** Nieruchome części kolei: [{ id, x, y, z, kurs, kat, roll, skret, ky, kz, skala, slup? }] względem środka ringu. Bez pomostów i skrzydeł wind. */
export function czesciKolei(trasa) {
  const czesci = new Map(Object.entries(OPIS.czesci).map(([id, c]) => [id, { id, rodzaj: c.rodzaj, dlugosc: c.dlugosc, pudlo: c.poziomy[0].prostokat }])), M = utworzMiejscaSieci({ trasa, opis: OPIS, czesci, swiatla: {}, pierwsze: 0 }), { o } = trasa, w = [];
  for (const e of Object.values(M.elementy).flat()) { const m = e.gieta >= 0 ? M.miejsca[e.gieta] : null, slup = e.tryb === TRYB.podpora; w.push({ id: e.id, s: e.s, x: e.x, y: e.y, z: e.z, kurs: e.kurs, kat: e.kat, roll: 0, skret: m?.skret ?? 0, ky: m?.ky ?? 0, kz: m?.kz ?? 0, skala: slup ? 1 : e.skala, slup: slup ? e.skala : undefined }); }
  for (const p of M.przesla) for (const c of p.czesci) w.push({ id: c.id, s: p.s, x: o.r * p.c, y: o.r * p.t, z: -3600, kurs: p.kurs, kat: 0, roll: 0, skret: 0, ky: 0, kz: 0, skala: p.skala });
  return w;
}

/** Wszystko, co widać w promieniu `r` od punktu: { t: Float64Array × 9, nazwy }. */
export async function trojkatyLewej(uklad, trasa, czesci, luk, bok, z, r) {
  const t = [], nazwy = [], o = uklad.droga.orbita, w = new Float64Array(9), a = [0, 0, 0];
  const dopisz = (g, naRing, nazwa, tnij = null) => { for (let i = 0; i < g.idx.length; i += 3) {
    let bl = 1e18, duzy = 0; for (let k = 0; k < 3; k++) { const v = g.idx[i + k] * 3; naRing(g.pos[v], g.pos[v + 1], g.pos[v + 2], a); w.set(a, 3 * k); bl = Math.min(bl, (a[0] - luk) ** 2 + (a[1] - bok) ** 2 + (a[2] - z) ** 2); }
    for (let k = 0; k < 3; k++) duzy = Math.max(duzy, Math.abs(w[k] - w[3 + k]), Math.abs(w[3 + k] - w[6 + k]), Math.abs(w[6 + k] - w[k])); if (Math.sqrt(bl) > r + 1.8 * duzy || tnij?.(w)) continue; t.push(...w); nazwy.push(nazwa);
  } };
  for (const e of czesci) {
    if (Math.abs(e.s - luk) > r + 1500 + (e.id.startsWith('wykop') ? 2000 : 0)) continue; const S = await wczytajCzesc(ZESTAW, e.id), h = (e.slup ?? 1000) - 1000, winda = /^winda-/.test(e.id);
    // szyb windy jest pod zamkniętym pokładem: widać z niego tylko to, co wystaje
    for (const g of [S.poziom0, S.szklo0].filter(Boolean)) dopisz(g, (x, y, q, wy) => { if (h !== 0) q = q > 739 ? q + h : q > 60 ? q + h * (q - 60) / 680 : q; const p = wygnijPunkt(e, [x * e.skala, y, q]), kat = Math.atan2(p[1], p[0]); let d = o.kat - kat - luk / o.r; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); wy[0] = luk + d * o.r; wy[1] = Math.hypot(p[0], p[1]) - o.r; wy[2] = p[2]; }, e.id, winda ? (q) => q[2] < -843 && q[5] < -843 && q[8] < -843 : null);
  }
  const L = lewaOrbity21(o), czekaja = [], k0 = Math.floor(luk / o.krok);
  for (let k = k0 - 3; k <= k0 + 3; k++) L.moduly(k, (id, s, odmiana, zwrot, b, dl) => { const m = MODULY[id]; if (!m || id === 'Pochylnia') return; const c = m.odmiany?.[odmiana] ?? m; czekaja.push([c, s, zwrot, b, dl / (c.dl ?? m.dl), id]); });
  for (const [c, s, zwrot, b, sk, id] of czekaja) { const S = await siatkiModulu(c.poziomy[0].plik ?? c.plik); for (const g of [S.poziom0, c.szyby ? S[c.szyby.siatka] : null].filter(Boolean)) dopisz(g, (x, y, q, wy) => { wy[0] = s + x * sk * zwrot; wy[1] = y + b; wy[2] = q; }, id); }
  // płyta pokładu bez otworów, w kratkę po ich krawędziach
  const { od: y0, do: y1, z: zp } = POKLAD_LEWY, X = new Set([luk - r, luk + r]), Y = new Set([y0, y1]), dziury = L.otwory.filter((q) => /^wykop/.test(q.rodzaj) && q.do > luk - r && q.od < luk + r), poza = {}; for (const q of dziury) { for (const v of [q.od, q.do]) if (Math.abs(v - luk) < r) X.add(v); Y.add(q.b0); Y.add(q.b1); }
  const xs = [...X].sort((p, q) => p - q), ys = [...Y].sort((p, q) => p - q); L.przeslo(k0, poza);
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) { const x = (xs[i] + xs[i - 1]) / 2, y = (ys[j] + ys[j - 1]) / 2; if (dziury.some((q) => x > q.od && x < q.do && y > q.b0 && y < q.b1)) continue; const [p, q, c, d] = [xs[i - 1], xs[i], ys[j - 1], ys[j]]; t.push(p, c, zp, q, c, zp, q, d, zp, p, c, zp, q, d, zp, p, d, zp); nazwy.push('pokład', 'pokład'); }
  uklad.droga.korpus.bezPokladu = true; const O = await okolica(uklad, luk - 600, luk + 600);
  for (let i = 0; i < O.t.length; i += 9) { const q = O.t.subarray(i, i + 9); let duzy = 0, bl = 1e18; for (let k = 0; k < 9; k += 3) { bl = Math.min(bl, (q[k] - 600) ** 2 + (q[k + 1] - bok) ** 2 + (q[k + 2] - z) ** 2); for (let c = 0; c < 3; c++) duzy = Math.max(duzy, Math.abs(q[k + c] - q[(k + 3) % 9 + c])); } if (Math.sqrt(bl) > r + 1.8 * duzy) continue; for (let k = 0; k < 9; k += 3) t.push(q[k] + luk - 600, q[k + 1], q[k + 2]); nazwy.push('ring:' + (O.nazwy?.[O.czesc[i / 9]] ?? '')); }
  return { t: Float64Array.from(t), nazwy };
}
