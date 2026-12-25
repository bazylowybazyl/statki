// CZĘŚCI TORU TAK, JAK STAWIA JE GRA: listy z `src/3d/tor21/rozklad21.js` i `luk21.js`, a wierzchołki wygięte wzorem shadera `ustawienie`. Trójkąty w osiach
// (luk, bok, z) do porównania z polem kolizji (`scripts/kolizje21-sprawdz.mjs tor`, `tests/kolizje21Pole.test.mjs`).
import path from 'node:path';
import { TRYB, Z_TORU, utworzRozklad } from '../../src/3d/tor21/rozklad21.js';
import { wygnijPunkt } from '../../src/3d/tor21/luk21.js';
import { wczytajCzesc } from '../tor21-podglad.mjs';
import { ZESTAW } from '../tor21-gry.mjs';
import fs from 'node:fs';

export const OPIS_TORU = JSON.parse(fs.readFileSync(path.join(ZESTAW, 'tor21.json'), 'utf8'));
/** Wszystkie nieruchome części trasy: [{ id, s, z, kurs, skala, tryb, m? }], prosto z rozkładu obrazu. */
export function czesciObrazu(trasa) {
  const O = OPIS_TORU, czesci = new Map(), { o } = trasa, K = o.krok; for (const [id, c] of Object.entries(O.czesci)) { if (!trasa.obwod && c.obwod) continue; const p = c.poziomy[0].prostokat; czesci.set(id, { id, rodzaj: c.rodzaj, modul: c.modul, pudlo: p, trojkaty: [1, 1, 1], pula: [null, [0, 1], [0, 1]], naOsi: id === 'szyny-zejscie', zasieg: 1, szklo: 0, ekrany: 0 }); }
  const opis = { ...O, przesla: Object.fromEntries(Object.entries(O.przesla).map(([n, w]) => [n, w.filter((id) => czesci.has(id))])) }, R = utworzRozklad({ trasa, opis, czesci }), w = [];
  // przęsła i czoła z opisu (rozkład trzyma je w środku), rampa z listy instancji, obwód z `LUK`
  for (const [n, ids] of Object.entries(opis.przesla)) for (const id of ids) w.push({ id, s: (+n + .5) * K, z: O.wysokosci[n]?.[id] ?? 0, obrot: 0, skala: 1, tryb: id === 'szyny-zejscie' ? TRYB.rampa : TRYB.prosto });
  for (const q of Object.values(O.czola)) for (const id of q.czesci) w.push({ id, s: q.przeslo * K, z: 0, obrot: 0, skala: 1, tryb: TRYB.prosto });
  for (const e of R.jarzmaB ? [...R.rampa, R.jarzmaB] : R.rampa) w.push({ id: e.id, s: e.s, z: e.z, obrot: e.kurs - (o.kat - e.s / o.r - Math.PI / 2), skala: e.skala, tryb: e.tryb });
  R.LUK.iglicaMostu(1);      // na starcie iglice mostu leżą w szynach pasów
  for (const e of R.LUK.elementy) for (const c of e.czesci) w.push({ id: c.id, tryb: TRYB.wiraz, skala: e.skala, m: e });
  for (const e of R.LUK.slupy) w.push({ id: e.czesc.id, tryb: TRYB.wiraz, skala: 1, slup: e.h, m: { x: e.x, y: e.y, z: e.z, kurs: e.kurs, kat: 0, roll: 0, skret: 0, ky: 0, kz: 0 } });
  return w;
}
const gl = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Wierzchołek [x, y, z] części → [luk, bok, z] (shader `ustawienie` z materialToru.js). */
export function wierzcholek(trasa, e, p, wy) {
  const { o } = trasa; let [x, y, z] = p; const h = (e.slup ?? (e.tryb === TRYB.podpora ? e.skala : 1000)) - 1000, sk = e.tryb === TRYB.podpora ? 1 : e.skala; x *= sk;
  if (h !== 0) z = z > 739 ? z + h : z > 60 ? z + h * (z - 60) / 680 : z;
  if (e.tryb === TRYB.wiraz) { const q = wygnijPunkt(e.m, [x, y, z]), kat = Math.atan2(q[1], q[0]); let d = o.kat - kat - e.luk0; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); wy[0] = (e.luk0 + d) * o.r; wy[1] = Math.hypot(q[0], q[1]) - o.r; wy[2] = q[2]; return wy; }
  let X = x, Zz = z;
  if (e.tryb === TRYB.rampa) { const s = e.s + x, dl = trasa.sKorony - trasa.sRampy, da = trasa.sZejscia - trasa.sA, g = Math.min(1, Math.max(0, (s - trasa.sRampy) / dl)), d = Math.min(1, Math.max(0, (s - trasa.sA) / da)), f = Math.min(1, Math.max(0, (s - trasa.sKorony) / dl)), w = (gl(g) + 1 - gl(d) - gl(f)) * -Z_TORU, tg = ((g * (1 - g) - f * (1 - f)) / dl - d * (1 - d) / da) * -6 * Z_TORU, c = 1 / Math.sqrt(1 + tg * tg); X = x - z * tg * c; Zz = z * c + w; }
  if (e.obrot) { X = -X; y = -y; }
  // przęsło stoi na stycznej w e.s, a krzywiznę ringu dokłada shader: X po stycznej, y bez przesunięcia
  const Y = y - X * X / 2 / o.r, kat = Math.atan2(X, o.r + Y); wy[0] = e.s + kat * o.r; wy[1] = Math.hypot(X, o.r + Y) - o.r; wy[2] = Z_TORU + e.z + Zz; return wy;
}
/** Trójkąty części w promieniu `r` od punktu ringu. */
export async function trojkatyToru(trasa, czesci, luk, bok, z, r) {
  const t = [], nazwy = [], a = [0, 0, 0], w = new Float64Array(9), { o } = trasa;
  for (const e of czesci) {
    const pud = OPIS_TORU.czesci[e.id].poziomy[0].prostokat, wym = Math.hypot(...[0, 1, 2].map((k) => Math.max(Math.abs(pud[k]), Math.abs(pud[k + 3])))) + (e.slup ?? 0);
    if (e.tryb === TRYB.wiraz) { e.luk0 = luk / o.r; const kat = Math.atan2(e.m.y, e.m.x); let d = o.kat - kat - e.luk0; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); if (Math.hypot(d * o.r, Math.hypot(e.m.x, e.m.y) - o.r - bok, e.m.z - z) > wym + r) continue; } else if (Math.abs(e.s - luk) > r + Math.max(Math.abs(pud[0]), Math.abs(pud[3])) * 1.1 + 200) continue;
    const S = await wczytajCzesc(ZESTAW, e.id), siatki = [S.poziom0, S.szklo0].filter(Boolean);
    for (const g of siatki) for (let i = 0; i < g.idx.length; i += 3) {
      let bl = 1e18, duzy = 0; for (let k = 0; k < 3; k++) { const v = g.idx[i + k] * 3; wierzcholek(trasa, e, [g.pos[v], g.pos[v + 1], g.pos[v + 2]], a); w.set(a, 3 * k); bl = Math.min(bl, (a[0] - luk) ** 2 + (a[1] - bok) ** 2 + (a[2] - z) ** 2); }
      for (let k = 0; k < 3; k++) duzy = Math.max(duzy, Math.abs(w[k] - w[3 + k]), Math.abs(w[3 + k] - w[6 + k]), Math.abs(w[6 + k] - w[k])); if (Math.sqrt(bl) > r + 1.8 * duzy) continue; t.push(...w); nazwy.push(e.id);
    }
  }
  return { t: Float64Array.from(t), nazwy };
}
