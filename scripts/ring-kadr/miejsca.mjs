// WAŻNE MIEJSCA RINGU: co kamera powinna pokazać i czy to właśnie pokazuje.
//
// Lista gry to `src/gra/stocznia/punktyWidokowe.js` (`miejscaZGry`). Ta tutaj jest krótka i niezależna: powstała z planu, zanim tamta była gotowa, i zostaje
// jako sprawdzian. Miejsce to zbiór próbek na bryle, więc „ile go widać” nie zależy od jednego punktu w środku.
import { lukBramy21, bramaWPrzerwie21, WLOT_21 } from '../../src/game/ringStocznia/bramy21.js';
import { alejaKorony21, krawedzTarasu21, miejsceKorony21 } from '../../src/game/ringStocznia/dzielnice21.js';
import { WYMIARY_DWORCA as W } from '../../src/game/dworzec21/miejsca21.js';
import { rzutNaEkran } from '../../src/gra/kamera.js';
import { PROGI } from './progi.mjs';

/** Rogi i środki ścian pudła: 14 próbek [s, bok, z]. */
function pudlo(s0, s1, b0, b1, z0, z1) {
  const w = [], s = (s0 + s1) / 2, b = (b0 + b1) / 2, z = (z0 + z1) / 2;
  for (const i of [s0, s1]) for (const j of [b0, b1]) for (const k of [z0, z1]) w.push([i, j, k]);
  w.push([s0, b, z], [s1, b, z], [s, b0, z], [s, b1, z], [s, b, z0], [s, b, z1]); return w;
}

/** `wzor`: 'plan' — x, g, h Palma Nova zamiast s, bok, z. `zasieg` [m] od okrętu, `waga` 1–3. */
function miejsce(R, id, nazwa, waga, zasieg, punkty, wzor = '') {
  const n = punkty.length, P = new Float64Array(3 * n), q = {}, sr = [0, 0, 0]; let a = [1e18, 1e18, 1e18], c = [-1e18, -1e18, -1e18], s0 = 1e18, s1 = -1e18, b0 = 1e9, b1 = -1e9, z0 = 1e9, z1 = -1e9;
  punkty.forEach((p, i) => {
    const s = wzor === 'plan' ? R.B.droga(p[0]) : p[0], bok = wzor === 'plan' ? -2160 - p[1] : p[1], z = wzor === 'plan' ? p[2] - 419 : p[2]; R.naScene(s, bok, z, q);
    [q.x, q.y, q.z].forEach((v, k) => { P[3 * i + k] = v; sr[k] += v / n; a[k] = Math.min(a[k], v); c[k] = Math.max(c[k], v); }); s0 = Math.min(s0, s); s1 = Math.max(s1, s); b0 = Math.min(b0, bok); b1 = Math.max(b1, bok); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  });
  return { id, nazwa, waga, zasieg, P, n, srodek: sr, rozmiar: Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), wys: Math.max(z1 - z0, .5 * Math.hypot(s1 - s0, b1 - b0)), luk: [s0, s1, b0, b1, z0, z1] };
}

/** Krótka lista z planu: miasto A między R01 a Bramą i Palma Nova. */
export function wlasneMiejsca(R) {
  const { o, u21, uklad, B, trasa } = R, L = [], dodaj = (...a) => L.push(miejsce(R, ...a)), dachP = {}, plan = { dach: {} }, h = uklad.punkty.srodek, q = {};
  for (let i = -1; i <= 13; i++) {
    const s = i * u21.zespol; if ((i > 2 && i < 12) || !miejsceKorony21(u21, s)) continue;
    krawedzTarasu21(u21, s, dachP); alejaKorony21(u21, o, s, plan); const pol = Math.min(plan.polowa, 6000), g = dachP.przod + (dachP.tyl - dachP.przod) * .126;
    dodaj('korona-' + i, 'Korona na dachu miasta', 3, 22000, pudlo(s - 1285, s + 1285, g - 788, g + 788, dachP.dach - 28, dachP.dach + 782));
    dodaj('sciana-' + i, 'Zawinięta ściana miasta', 2, 20000, pudlo(s - pol, s + pol, dachP.y, dachP.przod, 1200, dachP.dach));
  }
  for (const d of R.dworce) {
    if (d.rodzaj !== 'sciana') continue; const w = [];
    for (const s of d.wieze) for (const e of d.brzegi) w.push([s, e * W.wieza.lico, W.wieza.szczyt], [s, e * W.wieza.lico, W.wieza.zegarZ], [s, e * 1200, -1700]);
    if (d.brzegi.includes(1)) for (const p of d.pola) if (p.nr % 2) w.push([p.s, W.hala.g0, -350], [p.s, (W.hala.g0 + W.hala.g1) / 2, -260]);
    dodaj('dworzec-' + d.id, 'Dworzec ' + d.skrot, d.id === 'TN-C' ? 3 : 2, 11000, w);
  }
  for (let i = -2; i < o.wloty.ile; i++) {
    const s = lukBramy21(o, i); if (bramaWPrzerwie21(o, i) || !((s > -100000 && s < 305000) || (s > 1.85e6 && s < 1.95e6))) continue;
    const a = WLOT_21.polSzerokosci, nr = 'G' + String((i % o.wloty.ile + o.wloty.ile) % o.wloty.ile + 1).padStart(4, '0');
    dodaj('brama-' + nr, 'Brama ' + nr, 2, 14000, [...pudlo(s - a, s + a, 1700, 2700, WLOT_21.dol, 2376), ...pudlo(s - 2800, s + 2800, 12600, 13000, -600, 2500)]);
  }
  dodaj('r01', 'Stocznia R01', 2, 16000, [...pudlo(-7600, 7600, 3000, 12000, -600, 2480), [0, 11000, 3416], [0, 11900, 3416]]);
  dodaj('tunel-r01', 'Tunel pod dzielnicą R01', 1, 9000, pudlo(9700, 14250, -2000, 2000, -700, 2313));
  for (const [id, e] of [['C01', -1], ['C02', 1]]) { const c = Math.cos(h.kurs), s = Math.sin(h.kurs), w = []; for (const b of [-2100, 0, 2100]) for (const z of [-900, 1500]) { const x = h.x + e * 7412 * c - b * s, y = h.y + e * 7412 * s + b * c; R.naLuk(x, y, q); w.push([q.s, q.bok, z]); } dodaj(id, 'Hala C, brama ' + id, 2, 12000, w); }
  dodaj('brama-a', 'Brama miasta A', 3, 26000, pudlo(trasa.sA - 900, trasa.sA + 2300, -5400, 5400, -1000, 9000));
  // Palma Nova w planie
  const D = B.dane, K = D.kolo, plaz = (id, nazwa, waga, zasieg, x, g, r, h0, h1) => dodaj(id, nazwa, waga, zasieg, pudlo(x - r, x + r, g - r, g + r, h0, h1), 'plan');
  const obrecz = []; for (let i = 0; i < 16; i++) { const f = i * Math.PI / 8, c = Math.cos(f) * K.r; obrecz.push([K.s[0] - .53 * c, K.s[1] + .85 * c, K.h + Math.sin(f) * K.r]); } obrecz.push([K.s[0], K.s[1], K.h]);
  dodaj('kolo', 'Koło Fortuny', 3, 16000, obrecz.filter((p) => p[2] > -300), 'plan');
  const Z = D.zapadlisko, brzeg = []; for (let i = 0; i <= 8; i++) { const f = i * Math.PI / 8; brzeg.push([Z.x + Z.a * Math.cos(f), Z.g + Z.b * Math.sin(f), D.bulwar], [Z.x + .5 * Z.a * Math.cos(f), Z.g + .5 * Z.b * Math.sin(f), D.lustroDna + 30]); }
  dodaj('zapadlisko', 'Zapadlisko', 3, 9000, brzeg, 'plan');
  dodaj('palma', 'Palma', 3, 14000, [...pudlo(D.palma.srodek[0] - 2600, D.palma.srodek[0] + 2600, D.palma.srodek[1] - 2600, D.palma.srodek[1] + 2600, 14, 300), ...pudlo(D.palma.srodek[0] - 500, D.palma.srodek[0] + 500, D.palma.srodek[1] - 500, D.palma.srodek[1] + 500, 200, 720)], 'plan');
  const wys = { manta: ['Terminal „Manta”', 2, 700], lodzik: ['„Łodzik”', 1, 640], perla: ['„Perła”', 1, 640], wir: ['Pałac gier „Wir”', 2, 1020], zagiel: ['„Grot i Fok”', 2, 1900], cien: ['„Cień”', 1, 820], wachlarz: ['„Wachlarz”', 3, 1600], grzywacz: ['Opera „Grzywacz”', 1, 440] };
  for (const j of D.jedyne) if (wys[j.id]) plaz(j.id, wys[j.id][0], wys[j.id][1], 9000, j.x, j.g, 380, 20, wys[j.id][2]);
  plaz('park', 'Park „Wielka Rafa”', 2, 8000, D.park.srodek[0], D.park.srodek[1], 850, 24, 960);
  // wielka kolejka: cztery kształty, które mają być widoczne z kanału
  dodaj('szpilka', 'Kolejka: „Szpilka”', 2, 8000, [[2340, 930, 1202], [2000, 930, 500], [2700, 930, 500], [1700, 930, 60], [3000, 930, 60]], 'plan');
  dodaj('grzbiet', 'Kolejka: „Grzbiet”', 2, 8000, [[6420, 1100, 1245], [5700, 1100, 900], [7150, 1100, 900], [5000, 1100, 100], [7800, 1100, 100]], 'plan');
  dodaj('petla', 'Kolejka: pętla w lagunie', 2, 8000, [[17650, 1400, 1009], [17350, 1400, 600], [17950, 1400, 600], [17650, 1400, 40]], 'plan');
  dodaj('tecza', 'Kolejka: „Tęcza”', 2, 8000, [[21950, 640, 808], [20900, 640, 400], [23000, 640, 400], [20300, 640, 40], [23600, 640, 40]], 'plan');
  dodaj('laguna', 'Laguna', 2, 9000, [[0, 500, 14], [1500, 1200, 14], [1500, 3000, 14], [3000, 2500, 14], [4500, 700, 14], [4500, 3500, 14], [6000, 2500, 14]], 'plan');
  return L;
}
/** Ruchome miejsce (wróg w walce): te same próbki, środek podany co klatkę. */
export function wrogJakoMiejsce(dl) { return { id: 'wrog', nazwa: 'Wróg', waga: 3, zasieg: 30000, P: new Float64Array(9), n: 3, srodek: [0, 0, 0], rozmiar: dl, wys: dl * .55, luk: null, dl }; }
export function ustawWroga(M, x, y, z, kurs) { const c = Math.cos(kurs) * M.dl * .4, s = Math.sin(kurs) * M.dl * .4; M.P.set([x, y, z, x + c, y + s, z, x - c, y - s, z]); M.srodek[0] = x; M.srodek[1] = y; M.srodek[2] = z; }

/** Lista gry (`utworzPunktyWidokowe`) w kształcie przyrządu: te same pudła, waga 0…1 na trzy stopnie. Null: modułu jeszcze nie ma. */
export async function miejscaZGry(R) {
  let m; try { m = await import('../../src/gra/stocznia/punktyWidokowe.js'); } catch (e) { if (e.code === 'ERR_MODULE_NOT_FOUND' && String(e.message).includes('punktyWidokowe')) return null; throw e; }
  if (!m.utworzPunktyWidokowe) return null; const wy = [], { trasa } = R;
  for (const p of m.utworzPunktyWidokowe(R.uklad, { dworce: true, rozjazdy: true }).miejsca) {
    if (!((p.luk > -120000 && p.luk < 330000) || (p.luk > trasa.sB - 60000 && p.luk < R.B.s0 + 60000))) continue;      // tylko tam, gdzie latają sceny
    const waga = p.waga >= .75 ? 3 : p.waga >= .45 ? 2 : 1; wy.push(miejsce(R, String(p.id), p.nazwa, waga, [0, 9000, 14000, 22000][waga], pudlo(p.luk - p.dl / 2, p.luk + p.dl / 2, p.bok - p.sz / 2, p.bok + p.sz / 2, p.z0, p.z1)));
    // „Korona” gry to cała ściana miasta razem z dachem: pałac na dachu liczy się osobno i tylko na takiej wysokości, z której w ogóle wystaje zza krawędzi
    const k = p.palacKorony; if (k) wy.push({ ...miejsce(R, p.id + '-palac', p.nazwa + ': pałac na dachu', 3, 22000, pudlo(p.luk - 1285, p.luk + 1285, k.bok - 788, k.bok + 788, k.z0, k.z1)), okoMin: k.okoMin ?? 0 });
  }
  return wy;
}

const E = { x: 0, y: 0, glebia: 0, przed: false };
/** Dlaczego miejsca nie widać: za rufą kamery, z boku, nad kadrem, pod kadrem, za ścianą. */
export const POWODY = Object.freeze(['z tyłu', 'z boku', 'nad kadrem', 'pod kadrem', 'zasłonięte']);
/**
 * Miejsce `m` w kadrze kamery `c`. wy: `widac` — część próbek, `wys` i `szer` — obrys widocznych próbek jako ułamek kadru, `x`, `y` — środek obrysu,
 * `jest` — czy to się liczy jako pokazane (progi `miejsceWidac`, `miejsceCzesc`, `miejsceDuze`), `powod` — najczęstszy powód, dla którego reszty nie widać (numer w `POWODY`), `brak` — [°] ile brakuje do krawędzi kadru najbliższej próbce.
 */
export function wKadrze(c, m, mury, wy) {
  let ile = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, brak = 180; const P = [0, 0, 0, 0, 0], p = m.P, ty = Math.tan(c.fov * Math.PI / 360), tx = ty * c.aspect;
  for (let i = 0; i < m.n; i++) {
    const X = p[3 * i], Y = p[3 * i + 1], Z = p[3 * i + 2]; rzutNaEkran(c, X, Y, Z, E);
    if (!E.przed) { P[0]++; continue; }
    const nx = E.x / c.viewW * 2 - 1, ny = 1 - E.y / c.viewH * 2;
    if (Math.abs(nx) > 1 || Math.abs(ny) > 1) {
      const kx = Math.max(0, Math.atan(Math.abs(nx) * tx) - Math.atan(tx)), ky = Math.max(0, Math.atan(Math.abs(ny) * ty) - Math.atan(ty));
      brak = Math.min(brak, Math.max(kx, ky) * 180 / Math.PI); P[kx >= ky ? 1 : ny > 0 ? 2 : 3]++; continue;
    }
    if (mury && !mury.widac(c.position.x, c.position.y, c.position.z, X, Y, Z, Math.min(900, 200 + m.rozmiar * .1))) { P[4]++; continue; }
    ile++; x0 = Math.min(x0, E.x); x1 = Math.max(x1, E.x); y0 = Math.min(y0, E.y); y1 = Math.max(y1, E.y);
  }
  wy.widac = ile / m.n; wy.brak = brak === 180 ? 0 : brak; wy.powod = P.indexOf(Math.max(...P));
  if (!ile) { wy.wys = wy.szer = 0; wy.x = wy.y = NaN; wy.jest = false; return wy; }
  // pojedyncza próbka nie ma obrysu: wtedy liczy się rozmiar miejsca z tej odległości, ważony tym, ile go widać
  const d = Math.hypot(m.srodek[0] - c.position.x, m.srodek[1] - c.position.y, m.srodek[2] - c.position.z), zOdl = Math.min(1, m.wys / (d * 2 * ty)) * wy.widac;
  wy.wys = Math.max((y1 - y0) / c.viewH, zOdl); wy.szer = (x1 - x0) / c.viewW; wy.x = (x0 + x1) / 2 / c.viewW; wy.y = (y0 + y1) / 2 / c.viewH; wy.jest = wy.wys >= PROGI.miejsceWidac && (wy.widac >= PROGI.miejsceCzesc || (y1 - y0) / c.viewH >= PROGI.miejsceDuze); return wy;
}
/**
 * Czy miejsce jest „obok”: w zasięgu, nie za plecami pilota (najwyżej 100° od dziobu: tego, co zostało z tyłu, kamera za rufą nie ma pokazywać) i dość
 * wielkie, żeby z tej odległości coś znaczyło w kadrze. `dx`, `dy` — kierunek dziobu. Zwraca odległość albo Infinity.
 */
export function obok(m, x, y, z, dx, dy, fov = 50) {
  if (m.okoMin && z + 1500 < m.okoMin) return Infinity;      // żaden kadr za rufą go stąd nie pokaże
  let d = 1e18, przed = m.id === 'wrog'; for (let i = 0; i < m.n; i++) { const a = m.P[3 * i] - x, b = m.P[3 * i + 1] - y, c = m.P[3 * i + 2] - z, q = a * a + b * b + c * c; d = Math.min(d, q); if (!przed && a * dx + b * dy > -.17 * Math.sqrt(a * a + b * b)) przed = true; } d = Math.sqrt(d);
  return przed && d < m.zasieg && m.wys / (Math.max(d, 800) * 2 * Math.tan(fov * Math.PI / 360)) >= PROGI.miejsceObok ? d : Infinity;
}
