#!/usr/bin/env node
// KONTROLA RUCHU PALMA NOVA: czy statki z rozkładu (`src/game/miastoB/ruchPlan.js`) nie wchodzą w budowle, kolejkę, gondole, grunt, siebie
// nawzajem ani w pas gracza. Cały okres 40 minut co sekundę, z prawdziwych siatek zestawu, bez karty i Chrome (ok. minuty).
//   node scripts/miastoB-ruch.mjs [--linia promy] [--krok 1]
//   node scripts/miastoB-ruch.mjs --tory 1     tylko zapisuje tory na wodzie dla łodzi (`miasto-b/ruch/tory-na-wodzie.json`); potem `eksport.py lodzie`
// Kod wyjścia 1, gdy coś jest za blisko. Po zmianie rozkładu, zestawu albo kolejki.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { KATALOG, KORZEN, plikiZKatalogu, ukladTestowy } from './miastoB-scena.mjs';
import { ustawEgzemplarze } from '../src/3d/miastoB/zestawListy.js';
import { utworzKolejke } from '../src/game/miastoB/kolejka.js';
import { nowaPoza, utworzPark } from '../src/game/miastoB/park.js';
import { JACHTY_ROZKLADU, PRZYSTANIE, WOLNE } from '../src/game/miastoB/ruchPlan.js';
import { nowaPozaStatku, OKRES, STATKI, torNaWodzie, utworzRuch } from '../src/game/miastoB/ruch.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; }, KROK = Number(arg('krok', 1)), TYLKO = arg('linia', '');
/** Najmniejszy odstęp pudła statku od budowli [m]. W przystani i w marinie prom i jacht stoją tuż przy pomoście. */
const ODSTEP = { liniowiec: 14, jacht: .8, prom: .4, taksowka: 6, motorowka: 14 }, MIEDZY = { liniowiec: 14, jacht: 14, prom: 5, taksowka: 4, motorowka: 12 };
const U = ukladTestowy(), R = utworzRuch(U);
if (arg('tory')) { const tory = torNaWodzie(R, U.dane.woda), p = join(KORZEN, 'scripts/blender/tor21/miasto-b/ruch'); mkdirSync(p, { recursive: true }); writeFileSync(join(p, 'tory-na-wodzie.json'), JSON.stringify({ opis: 'x, g, pół szerokości pasa [m]; zapisuje scripts/miastoB-ruch.mjs --tory 1', tory }) + '\n'); console.log(`tory na wodzie: ${tory.length} punktów`); process.exit(0); }
if (arg('miejsca')) {      // dla `miasto-b/ruch/zestaw.py`: rzeczy nieruchome i statki z rozkładu w chwili, gdy są nad miastem
  const wy = nowaPozaStatku(), M = {}, HW = U.dane.woda, zaj = new Set([...Object.values(JACHTY_ROZKLADU).flat(), ...WOLNE]); M.przystan_promow = Object.values(PRZYSTANIE).map((p) => [p.x, p.g, HW, p.kurs, 1, 0]);
  R.plan.marina.forEach((m, nr) => { if (!zaj.has(nr)) (M[`jacht_${nr % 3}`] ??= []).push([m.x, m.g, R.plan.hJacht, m.kurs, 1, nr]); });
  for (const id of R.idy) if (['liniowiec', 'prom', 'taksowka'].includes(id)) M[id] = Array.from({ length: R.ile(id) }, (_, i) => { let t = 0; do { R.poza(id, i, t, wy); t += 30; } while (wy.x > 36000 && t < OKRES); return [wy.x, wy.g, wy.h, Math.atan2(wy.xg, wy.xx) * 180 / Math.PI, wy.skala, i]; });
  console.log(JSON.stringify(M, (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))); process.exit(0);
}
const Z = await plikiZKatalogu(KATALOG), E = ustawEgzemplarze(Z.modele, Z.miejsca, U), wy = nowaPozaStatku(); let zle = 0;
const statki = R.idy.flatMap((id) => Array.from({ length: R.ile(id) }, (_, nr) => ({ id, nr, rodzaj: R.rodzaj(id), linia: R.statek(id, nr).linia }))).filter((q) => q.linia.includes(TYLKO));
for (const L of R.linie) console.log(`${L.nazwa.padEnd(34)} ${String(L.ile).padStart(2)} × ${L.rodzaj.padEnd(9)} okres ${L.T} s, luz ${L.sciezki.map((s) => s.luz.toFixed(0)).join(' / ')} s`);

// ── Ścieżki → komórki 32 m, przy których cokolwiek przelatuje ──
const KOM = 32, klucz = (i, j, k) => (i + 2048) * 4194304 + (j + 1024) * 1024 + (k + 512), blisko = new Set();
for (const q of statki) { const p = STATKI[q.rodzaj].pudlo, S = R.statek(q.id, q.nr).S; if (S.znane) continue; S.znane = true; for (let i = 0; i < S.n; i++) { const o = i * 8, x = S.dane[o], g = S.dane[o + 1], h = S.dane[o + 2]; if (x > 38500) continue; const r = Math.max(-p[0], p[3]) + 40; for (let a = Math.floor((x - r) / KOM); a <= (x + r) / KOM; a++) for (let b = Math.floor((g - r) / KOM); b <= (g + r) / KOM; b++) for (let c = Math.floor((h + p[2] - 40) / KOM); c <= (h + p[4] + 40) / KOM; c++) blisko.add(klucz(a, b, c)); } }
// ── Punkty przeszkód ──
const siatka = new Map(); let punktow = 0; const dodaj = (x, g, h, co) => { const k = klucz(Math.floor(x / KOM), Math.floor(g / KOM), Math.floor(h / KOM)); if (!blisko.has(k)) return; let t = siatka.get(k); if (!t) siatka.set(k, t = []); t.push(x, g, h, co); punktow++; };
const nazwy = []; { const P = new Uint16Array(Z.wierzcholki.buffer, Z.wierzcholki.byteOffset, Z.wierzcholki.byteLength / 2), w = {}, a = new Float64Array(9), D = E.dane;
  for (let i = 0; i < E.n; i++) {
    const m = Z.modele[E.model[i]]; if (m.ruch || m.czesc === 'ruch') continue; const o = i * 16; U.zRamy(E.poz[i * 3], E.poz[i * 3 + 1], E.poz[i * 3 + 2], w); let jest = false; const r = E.r[i] + KOM; for (let x = w.x - r; x <= w.x + r && !jest; x += KOM) for (let g = w.g - r; g <= w.g + r && !jest; g += KOM) for (let h = w.h - r; h <= w.h + r; h += KOM) if (blisko.has(klucz(Math.floor(x / KOM), Math.floor(g / KOM), Math.floor(h / KOM)))) { jest = true; break; }
    if (!jest) continue; const nr = nazwy.push(m.id) - 1, q = m.poziomy[1], pud = q.pudlo, s = [0, 1, 2].map((k) => (pud[k + 3] - pud[k]) / 65535), [qx, qy, qz, qw] = [4, 5, 6, 7].map((k) => D[o + k]), sk = [D[o + 8], D[o + 9], D[o + 10]];
    for (let t = q.od; t < q.od + q.ile; t += 3) {
      for (let k = 0; k < 3; k++) { const v = (Z.indeksy[t + k] + q.baza) * 8, x = (P[v] * s[0] + pud[0]) * sk[0], y = (P[v + 1] * s[1] + pud[1]) * sk[1], z = (P[v + 2] * s[2] + pud[2]) * sk[2], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); U.zRamy(x + qw * tx + qy * tz - qz * ty + D[o], y + qw * ty + qz * tx - qx * tz + D[o + 1], z + qw * tz + qx * ty - qy * tx + D[o + 2], w); a[k * 3] = w.x; a[k * 3 + 1] = w.g; a[k * 3 + 2] = w.h; }
      const dl = (i_, j) => Math.hypot(a[j] - a[i_], a[j + 1] - a[i_ + 1], a[j + 2] - a[i_ + 2]), n = Math.max(1, Math.ceil(Math.max(dl(0, 3), dl(3, 6), dl(6, 0)) / 9));
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const f = u / n, g = v / n, h = 1 - f - g; dodaj(a[0] * h + a[3] * f + a[6] * g, a[1] * h + a[4] * f + a[7] * g, a[2] * h + a[5] * f + a[8] * g, nr); }
    }
  } }
{ const O = JSON.parse(readFileSync(join(KATALOG, 'kolejka.json'), 'utf8')), b = readFileSync(join(KATALOG, 'kolejka-tor.bin')), K = utworzKolejke(O, b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), q = new Float64Array(12), nr = nazwy.push('kolejka') - 1; for (let s = 0; s < K.L; s += 7) { K.ramka(s, q); for (const a of [-14, 0, 14]) for (const c of [7, -8, -24, -38]) dodaj(q[0] + q[6] * a + q[9] * c, q[1] + q[7] * a + q[10] * c, q[2] + q[8] * a + q[11] * c, nr); } }
const park = utworzPark(JSON.parse(readFileSync(join(KATALOG, 'park-tory.json'), 'utf8')));
// ruchome części parku: ślad całego ich ruchu
{ const p = nowaPoza(); for (const id of park.idy) { if (id.startsWith('gondola')) continue; const m = Z.modele.find((q) => q.id === id), nr = nazwy.push('park: ' + id) - 1; for (let i = 0; i < park.ile(id); i++) for (let t = 0; t < 400; t += 1) { park.poza(id, i, t, p); if (m.r < 60) dodaj(p.x, p.g, p.h, nr); else for (let a = 0; a < 6.28; a += .3) { dodaj(p.x + Math.cos(a) * m.r * .95, p.g + Math.sin(a) * m.r * .95, p.h + m.srodek[2], nr); if (id === 'kolyska_lupina') dodaj(p.x + Math.cos(a) * m.r, p.g, p.h + Math.sin(a) * m.r, nr); } } } }
// łodzie na lagunie: całe okręgi, po których krążą, i kotwice (przeszkoda tylko dla tego, co płynie)
{ const nr = nazwy.push('łódź na lagunie') - 1; for (const id of ['lodz_mala', 'lodz_srednia', 'lodz_duza', 'zaglowka']) for (const w of Z.miejsca.get(id) ?? []) { const k = w[3] * Math.PI / 180, r = w[5] || 0, x = w[0] - Math.sin(k) * r, g = w[1] + Math.cos(k) * r, n = Math.max(1, Math.round(Math.abs(r) * 6.3 / 12)); for (let i = 0; i < n; i++) dodaj(x + Math.cos(i / n * 6.283) * Math.abs(r), g + Math.sin(i / n * 6.283) * Math.abs(r), w[2] + 3, nr); } }
console.log(`${statki.length} statków, ${punktow} punktów przeszkód przy trasach`);

// ── Bieg czasu ──
const N = statki.length, POZA = statki.map(() => nowaPozaStatku()), gorsze = new Map(), zapisz = (rodz, a, b, d, t, m) => { const k = `${rodz}: ${a} — ${b}`, q = gorsze.get(k); if (!q || d < q.d) gorsze.set(k, { d, t, m }); };
const doPudla = (p, P, x, g, h) => { const dx = x - P.x, dg = g - P.g, dh = h - P.h, a = dx * P.xx + dg * P.xg + dh * P.xh, b = Math.abs(dx * P.yx + dg * P.yg + dh * P.yh), c = dx * P.zx + dg * P.zg + dh * P.zh; let bok = p[1]; if (p === STATKI.jacht.pudlo) bok = a > -60 ? Math.max(8, 54 - Math.max(0, a - 20) * .22) : c < -30 ? 45 : p[1]; const u = Math.max(p[0] - a, a - p[3], 0), v = Math.max(b - bok, 0), w = Math.max(p[2] - c, c - p[4], 0); return Math.sqrt(u * u + v * v + w * w); };
const mini = statki.map(() => ({ d: 1e9 })), gond = nowaPoza();
for (let t = 0; t < OKRES; t += KROK) {
  statki.forEach((q, i) => R.poza(q.id, q.nr, t, POZA[i]));
  for (let i = 0; i < N; i++) {
    const q = statki[i], P = POZA[i], p = STATKI[q.rodzaj].pudlo; if (P.x > 38500) continue; const r = Math.max(-p[0], p[3]) + 34;
    // osiowe pudło statku + zapas → komórki
    const ex = Math.abs(P.xx) * p[3] + Math.abs(P.yx) * p[1] + Math.abs(P.zx) * p[4] + 34, eg = Math.abs(P.xg) * p[3] + Math.abs(P.yg) * p[1] + Math.abs(P.zg) * p[4] + 34, eh = Math.abs(P.xh) * p[3] + Math.abs(P.yh) * p[1] + 34; void r; let m = 1e9, co = -1, gx = 0, gg = 0, gh = 0;
    for (let a = Math.floor((P.x - ex) / KOM); a <= (P.x + ex) / KOM; a++) for (let b = Math.floor((P.g - eg) / KOM); b <= (P.g + eg) / KOM; b++) for (let c = Math.floor((P.h + p[2] - eh) / KOM); c <= (P.h + p[4] + eh) / KOM; c++) { const T = siatka.get(klucz(a, b, c)); if (!T) continue; for (let k = 0; k < T.length; k += 4) { const d = doPudla(p, P, T[k], T[k + 1], T[k + 2]); if (d < m) { m = d; co = T[k + 3]; gx = T[k]; gg = T[k + 1]; gh = T[k + 2]; } } }
    if (m < mini[i].d) mini[i] = { d: m, co, t, m: [gx, gg, gh].map(Math.round) }; if (m < ODSTEP[q.rodzaj]) zapisz('budowla', q.linia, nazwy[co], m, t, [P.x, P.g, P.h].map(Math.round) + ' przy ' + [gx, gg, gh].map(Math.round));
    for (let k = 0; k < 32; k++) { park.gondola(k, t, gond); const d = doPudla(p, P, gond.x, gond.g, gond.h + 16) - 118; if (d < 20) zapisz('gondola', q.linia, k, d, t, [P.x, P.g, P.h].map(Math.round)); }
    // grunt i lustro: rogi dna
    for (const [a, b] of [[p[0], 0], [p[0], p[1]], [p[0], -p[1]], [0, 0], [0, p[1] * .6], [0, -p[1] * .6], [p[3], 0]]) { const x = P.x + a * P.xx + b * P.yx + p[2] * P.zx, g = P.g + a * P.xg + b * P.yg + p[2] * P.zg, h = P.h + a * P.xh + b * P.yh + p[2] * P.zh; if (!U.woda.wObszarze(x, g) || g < 0 && U.woda.promienZapadu(x, g) < 1) continue; const w = U.woda.poziom(x, g), d = h - (w === null ? U.grunt(x, g) : w - STATKI[q.rodzaj].zanurzenie - 1.2 - (P.v > 1 ? 1.5 : 0)); if (d < (w === null ? 6 : 0)) zapisz(w === null ? 'grunt' : 'woda', q.linia, '', d, t, [x, g, h].map(Math.round)); }
    if (P.g < -1060 && q.rodzaj !== 'taksowka' || P.g - p[1] < -1060) zapisz('pas gracza', q.linia, '', P.g - p[1] + 1060, t, [P.x, P.g, P.h].map(Math.round));
  }
  // statki między sobą: pudło jednego z osią drugiego
  const kom = new Map(); for (let i = 0; i < N; i++) { const P = POZA[i]; if (P.x > 58000) continue; const k = Math.floor(P.x / 700) * 1e5 + Math.floor(P.g / 700); (kom.get(k) ?? kom.set(k, []).get(k)).push(i); }
  for (const [k, T] of kom) for (const dk of [0, 1, 1e5 - 1, 1e5, 1e5 + 1]) { const Q = kom.get(k + dk); if (!Q) continue; for (const i of T) for (const j of Q) { if (dk === 0 ? j <= i : false) continue; const a = statki[i], b = statki[j], A = POZA[i], B = POZA[j], pa = STATKI[a.rodzaj].pudlo, pb = STATKI[b.rodzaj].pudlo, ra = pa[3] - pa[0], rb = pb[3] - pb[0]; if (Math.hypot(A.x - B.x, A.g - B.g) > (ra + rb) / 2 + 40) continue; let d = 1e9; for (const [p, P, q, Q_] of [[pa, A, pb, B], [pb, B, pa, A]]) for (let f = 0; f <= 1; f += .1) for (const s of [-1, 0, 1]) for (const z of [q[2], 0, q[4]]) { const u = q[0] + (q[3] - q[0]) * f, v = s * q[1] * (q === STATKI.jacht.pudlo && u > 0 ? .3 : 1); d = Math.min(d, doPudla(p, P, Q_.x + u * Q_.xx + v * Q_.yx + z * Q_.zx, Q_.g + u * Q_.xg + v * Q_.yg + z * Q_.zg, Q_.h + u * Q_.xh + v * Q_.yh + z * Q_.zh)); } if (d < Math.min(MIEDZY[a.rodzaj], MIEDZY[b.rodzaj])) zapisz('statki', a.linia, b.linia, d, t, `${a.id} ${a.nr} / ${b.id} ${b.nr} ` + [A.x, A.g, A.h].map(Math.round)); } }
}
const linie = new Map(); statki.forEach((q, i) => { const m = linie.get(q.linia); if (!m || mini[i].d < m.d) linie.set(q.linia, mini[i]); });
for (const [k, m] of linie) console.log(`${k.padEnd(34)} najbliżej budowli ${m.d > 1e8 ? '> 34' : m.d.toFixed(1)} m ${m.co >= 0 ? `(${nazwy[m.co]} przy ${m.m}, t ${m.t})` : ''}`);
for (const [k, q] of [...gorsze].sort((a, b) => a[1].d - b[1].d)) { zle++; console.log(`!! ${k}: ${q.d.toFixed(1)} m, t = ${q.t} s, ${q.m}`); }
console.log(zle ? `${zle} uwag` : 'czysto'); process.exit(zle ? 1 : 0);
