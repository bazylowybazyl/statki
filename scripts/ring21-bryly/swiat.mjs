// PRAWDZIWE TRÓJKĄTY OKOLICY: wszystko, co obraz stawia przy kanale między dwoma miejscami łuku, w osiach (łuk od `s0`, bok, z). Do testu pola
// kolizji i do obrazków przekroju. Miejsca bierze z `coStoi21.js`, modele z tych samych plików co gra, kadłub z siatki, którą rysuje gra.
import { CO21, coStoi21 } from '../../src/game/ringStocznia/coStoi21.js';
import { dworce21 } from '../../src/game/dworzec21/miejsca21.js';
import { dno21 } from '../../src/game/dworzec21/dno21.js';
import { otworyDna21, studniaNawy } from '../../src/game/ringStocznia/krawedziePrzerwy21.js';
import { PROMIEN_WYPIEKU } from '../../src/3d/ringStocznia/lukTN.js';
import { geometriaKadlubaPrzerwy } from '../../src/3d/ringStocznia/kadlubPrzerwy21.js';
import { kadlubZUjsciem } from '../../src/3d/miastoB/kadlubUjscia.js';
import { brzegOrbity21 } from '../../src/game/ringStocznia/brzeg21.js';
import { KLIN_KULI, RODZAJE_WIEZ, wiezeOrbity21 } from '../../src/game/ringStocznia/wieze21.js';
import { DL_MURU, POLA_MURU } from '../../src/game/ringStocznia/bryly21/mur21.js';
import { Bvh } from './bvh.mjs';
import { modelMuru } from './mur.mjs';
import { klockiHali } from './przepisy.mjs';
import { bezDrobiazgow, bezNaklejek, modelRingu, polacz, przesun, rozwin, rozwinLukTN, wybierz } from './siatki.mjs';

const pamiec = new Map(), model = (n) => { if (!pamiec.has(n)) pamiec.set(n, modelRingu(n).then((q) => bezNaklejek(bezDrobiazgow(q), Bvh))); return pamiec.get(n); };
const NAZWY = { [CO21.zebro]: () => 'Pylon', [CO21.krawedz]: (o) => 'Taras-' + o, [CO21.wneka]: (o) => 'Wneka-' + o, [CO21.brama]: () => 'Portal', [CO21.odprawa]: () => 'Odprawa', [CO21.przelot]: () => 'Przelot', [CO21.kil]: () => 'Kil', [CO21.warsztat]: () => 'Warsztat', [CO21.pochylnia]: () => 'Pochylnia' };
const DNO = (z0, z1, z2) => z0 <= -2600 && z1 <= -2600 && z2 <= -2600;
const odDna = (q, dno) => { const t = q.t, w = []; for (let i = 0; i < q.czesc.length; i++) { const o = 9 * i; if (DNO(t[o + 2], t[o + 5], t[o + 8]) === dno) w.push(i); } let nr = -1; const s = new Set(w); return wybierz(q, () => s.has(++nr)); };

/** Siatka kadłuba z gry → osie (łuk − s0, bok, z), tylko trójkąty przy oknie. */
export function kadlub(uklad, s0, s1, margines) {
  const { korpus, orbita: o, pula } = uklad.droga, zero = new Proxy({}, { get: () => [[0, 0, 0], 0] }), t = [];
  let poz, ind;
  if (korpus.przerwa || korpus.miastoB) { let g = korpus.przerwa ? geometriaKadlubaPrzerwy(korpus, zero) : null; if (!g) return null; if (korpus.miastoB) g = kadlubZUjsciem(g, korpus.miastoB, zero); poz = g.attributes.position.array; ind = g.index.array; } else {
    const { punkty, profil, n } = korpus, k = profil.length; poz = punkty; ind = new Uint32Array(n * k * 6); let q = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * k, b = ((i + 1) % n) * k, m = (j + 1) % k; ind.set([a + j, b + j, b + m, a + j, b + m, a + m], q); q += 6; }
  }
  const srodek = (s0 + s1) / 2, pol = (s1 - s0) / 2 + margines, w = new Float64Array(poz.length);
  for (let i = 0; i < poz.length; i += 3) { const x = poz[i] - pula.cx, y = poz[i + 1] - pula.cy; let l = (o.kat - Math.atan2(y, x)) * o.r - srodek; l -= o.obwod * Math.round(l / o.obwod); w[i] = l + srodek - s0; w[i + 1] = Math.sqrt(x * x + y * y) - o.r; w[i + 2] = poz[i + 2]; }
  for (let i = 0; i < ind.length; i += 3) { const a = 3 * ind[i], b = 3 * ind[i + 1], c = 3 * ind[i + 2], m = srodek - s0, lo = Math.min(w[a], w[b], w[c]), hi = Math.max(w[a], w[b], w[c]); if (hi < m - pol || lo > m + pol || hi - lo > 40000) continue; for (const q of [a, b, c]) t.push(w[q], w[q + 1], w[q + 2]); }
  return { t: Float32Array.from(t), czesc: new Uint16Array(t.length / 9), nazwy: ['kadlub'] };
}

/** Bryła obrotowa wokół osi (s, bok) z profilu [promień, z] idącego w dół. */
function toczona(profil, s, bok, n = 96) { const t = []; for (let j = 1; j < profil.length; j++) for (let i = 0; i < n; i++) { const p = (q, w) => { const a = q / n * 2 * Math.PI; return [s + profil[w][0] * Math.cos(a), bok + profil[w][0] * Math.sin(a), profil[w][1]]; }, A = p(i, j - 1), B = p(i + 1, j - 1), C = p(i, j), D = p(i + 1, j); t.push(...A, ...C, ...D, ...A, ...D, ...B); } return t; }
/** Mur (modele albo ich obrysy) i wieże z zarysu w oknie: baszta i kule tak duże, jak je liczy pole (1,25 promienia, w każdym położeniu). */
export async function murIWieze(uklad, s0, s1) {
  const { orbita: o } = uklad.droga; if (!o.przerwa) return []; const B = brzegOrbity21(o), W = wiezeOrbity21(o), w = [], srodek = (s0 + s1) / 2, pol = (s1 - s0) / 2 + 3000, naMiejscu = (s) => { const d = s - srodek; return d - o.obwod * Math.round(d / o.obwod) + srodek - s0; }, E = [];
  for (let k = Math.floor((srodek - pol) / o.krok); k <= Math.floor((srodek + pol) / o.krok); k++) B.burta(k, (id, s, bok, kat, dl, odmiana, zwrot) => { if (POLA_MURU[id]) E.push({ id, s, bok, kat, dl, odmiana, zwrot }); });
  for (const e of E) { const q = await modelMuru(e.id, e.odmiana), t = q.t.slice(), c = Math.cos(e.kat), d = Math.sin(e.kat), roz = e.dl / DL_MURU[e.id] * e.zwrot, x0 = naMiejscu(e.s); for (let i = 0; i < t.length; i += 3) { const x = q.t[i] * roz, y = q.t[i + 1]; t[i] = x0 + x * c - y * d; t[i + 1] = e.bok + x * d + y * c; } w.push({ ...q, t }); }
  for (const q of W.wieze) if (POLA_MURU['konsola-' + q.konsola] && Math.abs(naMiejscu(q.s) - (srodek - s0)) < pol) w.push(przesun(await modelMuru('konsola-' + q.konsola), naMiejscu(q.s), q.bok));
  const t = []; for (const q of W.wieze) { const x = naMiejscu(q.s); if (Math.abs(x - (srodek - s0)) > pol) continue; const T = RODZAJE_WIEZ[q.rodzaj], gora = [[0, T.podloga], ...T.zarys]; t.push(...toczona([...gora, ...gora.slice(0, -1).reverse().map(([r, z]) => [r, 2 * T.zs - z])], x, q.bok)); for (const nr of q.kule) { const k = W.kule[nr], R = k.R * KLIN_KULI, n = 48; t.push(...toczona(Array.from({ length: n + 1 }, (_, i) => [R * Math.sin(Math.PI * i / n), k.z + R * Math.cos(Math.PI * i / n)]), x + k.s - q.s, k.bok)); } }
  w.push({ t: Float32Array.from(t), czesc: new Uint16Array(t.length / 9), nazwy: ['wieże'] }); return w;
}

/** `uklad` z `ukladRingu`. → { t: Float32Array × 9, bvh }. */
export async function okolica(uklad, s0, s1, { dworce = false } = {}) {
  const { orbita: o, montaz } = uklad.droga, przeslo = coStoi21(o, montaz), czekaja = [], r = o.r, n = o.liczba, obok = 3;
  const pylon = await model('Pylon'), dno = odDna(pylon, true), bez = odDna(pylon, false), pasDna = await model('PasDna'), otwory = o.przerwa ? otworyDna21(o) : [];
  for (let k = Math.floor(s0 / o.krok) - obok; k <= Math.floor(s1 / o.krok) + obok; k++) {
    const stawiaj = (co, adres, luk, kosmos, odmiana) => {
      const ds = luk - s0 - o.obwod * Math.round((luk - (s0 + s1) / 2) / o.obwod), daj = (q) => czekaja.push(przesun(q, ds, 0, 0, kosmos));
      if (co === CO21.dno) return daj(pasDna);
      if (co === CO21.zebroNadRampa) { daj(bez); if (studniaNawy(((k % n) + n) % n) && !otwory.some((q) => luk > q.od - o.krok / 4 && luk < q.do + o.krok / 4)) daj(dno); return; }
      if (co === CO21.pasaz) return czekaja.push(model('Pasaz').then((q) => przesun(odmiana ? wybierz(q, (_, x, y, z, z0, z1) => (void z, void z0, void z1, odmiana === 1 ? y > -1724 : x > -300)) : q, ds)));
      czekaja.push(model(NAZWY[co](odmiana, kosmos)).then((q) => przesun(co >= CO21.brama && co <= CO21.przelot ? rozwin(q, r) : q, ds, 0, 0, kosmos)));
    };
    przeslo(k, stawiaj);
  }
  if (dworce) for (const d of dworce21(o)) for (const m of dno21(d, o, montaz.pola)) { const ds = m.t - s0 - o.obwod * Math.round((m.t - (s0 + s1) / 2) / o.obwod); if (ds > -4000 && ds < s1 - s0 + 4000) czekaja.push(przesun(dno, ds, 0, 0, m.obrot !== 0)); }
  const blisko = (luk, pol) => { const d = luk - (s0 + s1) / 2; return Math.abs(d - o.obwod * Math.round(d / o.obwod)) < pol + (s1 - s0) / 2 + 500; }, naMiejscu = (luk) => luk - s0 - o.obwod * Math.round((luk - (s0 + s1) / 2) / o.obwod);
  for (const id of ['H02', 'M03', 'P04', 'R01']) if (blisko(o.porty[id], 10000)) czekaja.push(model(id).then((q) => przesun(rozwin(przesun(q, 0, 2060), r), naMiejscu(o.porty[id]))));
  if (blisko(5000, 15000)) for (const id of ['R01-Arc', 'R01-Tunel']) czekaja.push(model(id).then((q) => przesun(rozwinLukTN(q, PROMIEN_WYPIEKU), naMiejscu(0))));
  if (blisko(o.przeladunek, 1000)) czekaja.push(model('Zatoka').then((q) => przesun(q, naMiejscu(o.przeladunek), -1360, -1190)));
  if (blisko(o.hala, 9000)) { czekaja.push(przesun(klockiHali(uklad), naMiejscu(o.hala))); const { portalHali } = await import('./przepisy.mjs'); for (const id of ['C01', 'C02']) czekaja.push(portalHali(uklad, id).then((q) => przesun(q, naMiejscu(o.hala)))); }
  czekaja.push(kadlub(uklad, s0, s1, 3000), ...await murIWieze(uklad, s0, s1)); const q = polacz(...(await Promise.all(czekaja)).filter(Boolean)); return { ...q, bvh: new Bvh(q.t) };
}
