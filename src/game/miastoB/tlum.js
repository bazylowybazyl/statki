// PALMA NOVA, LUDZIE (czyste: bez three, DOM i okna). Raz przy wczytaniu powstaje spis: kto, gdzie, w jakiej pozie i w czym. Potem procesor wybiera
// tylko porcje przy oku, a chód, taniec i kołysanie liczy karta z czasu (`src/3d/miastoB/tlum.js`).
//   promenada — spacerowicze w dwóch pasach, grupki, kolejki do food trucków, siedzący na ławkach i w kawiarniach
//   plaża     — leżący na leżakach pod parasolami, grający, brodzący i idący brzegiem
//   podłogi świetlne — tłum, który tańczy;  aleje i place ogrodów — pojedynczy przechodnie
//   tarasy, pokłady przy basenach, ulice półek Zapadliska, grobla i promenady parku — ludzie na posadzkach samych modeli (`ludzieNaTarasach`)
import { naCiagu, wysokoscGruntu } from './zycie.js';

/** Liczby na osobę: x − X0, g, wysokość nad gruntem albo h z podłogi (+ZNACZNIK), kierunek [rad od lotu ku planecie] · postać i poza, los, pół drogi spaceru [m], barwy. */
export const POLA_OSOBY = 8, W_PORCJI = 48, ZNACZNIK_H = 5000;
/** Tyle nad gruntem [m] mają luźni przechodnie placu mariny: karta chowa tych, którzy trafili do basenu (`poleMariny` liczy się tylko tam). */
export const LUZNO = .015625;
export const POZA = Object.freeze({ stoi: 0, idzie: 1, siedzi: 2, lezy: 3, tanczy: 4 });
/** Paleta: skóra 0–3, włosy 4–6, ubrania 7–15. */
export const PALETA = [[.52, .34, .24], [.42, .26, .17], [.27, .155, .095], [.13, .075, .046], [.030, .021, .015], [.20, .115, .045], [.52, .40, .22], [.78, .75, .68], [.70, .12, .07], [.045, .36, .42], [.80, .50, .08], [.045, .085, .20], [.74, .36, .40], [.30, .48, .22], [.42, .36, .27], [.06, .06, .07]];
const KOBIETY = [2, 3, 4, 5, 7, 15], MEZCZYZNI = [8, 9, 10, 11], DZIECI = [6, 12];

/** Ciąg 0…1 z ziarna. */
export function ciagLosu(z) { let a = z >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Kto to jest: numer postaci i barwy sześciu części (skóra, góra, dół, włosy, buty, dodatek) po cztery bity. */
export function ktoIwCzym(L, kapiel) {
  const r = L(), dziecko = r < .10, kob = dziecko ? L() < .5 : r < .57, kto = dziecko ? DZIECI[kob ? 0 : 1] : kob ? KOBIETY[L() * KOBIETY.length | 0] : MEZCZYZNI[L() * MEZCZYZNI.length | 0], sk = [0, 0, 1, 1, 2, 3][L() * 6 | 0], wl = sk > 1 ? 4 : 4 + (L() * 3 | 0), ub = () => 7 + (L() * 8 | 0);
  const s = kapiel ? (kob ? [sk, ub(), sk, wl, sk, ub()] : [sk, sk, ub(), wl, sk, ub()]) : [sk, ub(), L() < .45 ? [7, 11, 14, 15][L() * 4 | 0] : ub(), wl, L() < .5 ? 7 : 15, ub()];
  return { kto, barwy: s.reduce((b, v, i) => b + v * 16 ** i, 0) };
}

/** Ile metrów posadzki przypada na jedną osobę: domyślnie i dla modeli, które są promenadą albo ulicą. */
const NA_OSOBE = 190, GESTO = [['grobla', 32], ['aleja_parku', 60], ['promenada_parku', 14], ['pomost', 70], ['palec_mariny', 150], ['polki_', 230], ['mostek', 40], ['lisc_', 90], ['krople_', 110], ['posesja_', 130], ['lodz', 1e9]];
/**
 * Ludzie na posadzkach (kod 0,06) i pokładach z drewna modeli zestawu. `zestaw` = { modele, egzemplarze, wierzcholki, indeksy } (`brylyZestawu`).
 * → [[x − X0, g, h + ZNACZNIK_H, kierunek, los porządku]…], najwyżej `najwiecej`; gdy wyszłoby więcej, rzedną wszędzie tak samo.
 */
export function ludzieNaTarasach(zestaw, uklad, najwiecej = 60000) {
  if (!zestaw?.wierzcholki?.length) return []; const { modele, egzemplarze: E, wierzcholki: V, indeksy: I } = zestaw, U16 = new Uint16Array(V.buffer, V.byteOffset, V.byteLength >> 1), L = ciagLosu(91), wyn = [], p = { x: 0, g: 0, h: 0 };
  const plyty = modele.map((m) => {      // trójkąty, na których da się stać: [a, b, c…] w metrach modelu i pole narastająco
    if (m.ruch) return null; const g = m.poziomy[0], b = g.pudlo, k = [0, 1, 2].map((q) => (b[q + 3] - b[q]) / 65535), T = [], S = []; let suma = 0; const P = (i) => { const o = (g.baza + i) * 8; return [b[0] + U16[o] * k[0], b[1] + U16[o + 1] * k[1], b[2] + U16[o + 2] * k[2]]; };
    for (let t = g.od; t < g.od + g.ile; t += 3) { const o = (g.baza + I[t]) * 16, kod = V[o + 11], r = V[o + 8]; if (!(kod >= 12 && kod <= 19 || kod < 3 && r > 112 && r < 152 && V[o + 9] > r * .69 && V[o + 9] < r * .83 && V[o + 10] > r * .46 && V[o + 10] < r * .62)) continue; const A = P(I[t]), B = P(I[t + 1]), C = P(I[t + 2]), ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2], nz = ux * vy - uy * vx, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, dl = Math.sqrt(nx * nx + ny * ny + nz * nz); if (nz < dl * .985 || dl < 5) continue; suma += dl / 2; T.push(...A, ...B, ...C); S.push(suma); }
    return suma > 24 ? { T, S, suma, naOsobe: GESTO.find(([q]) => m.id.startsWith(q))?.[1] ?? NA_OSOBE } : null;
  });
  let razem = 0; for (let i = 0; i < E.n; i++) { const q = plyty[E.model[i]]; if (q) razem += q.suma * E.skala[i] ** 2 / q.naOsobe; } const udzial = Math.min(1, najwiecej / Math.max(1, razem));
  for (let i = 0; i < E.n; i++) {
    const q = plyty[E.model[i]]; if (!q || E.ruch[i]) continue; const D = E.dane, o = i * 16, [qx, qy, qz, qw] = [D[o + 4], D[o + 5], D[o + 6], D[o + 7]]; let ile = q.suma * E.skala[i] ** 2 / q.naOsobe * udzial * (.6 + .8 * L()); ile = (ile | 0) + (L() < ile % 1 ? 1 : 0);
    for (let k = 0; k < ile; k++) {
      const cel = L() * q.suma; let a = 0, b = q.S.length - 1; while (a < b) { const m = a + b >> 1; if (q.S[m] < cel) a = m + 1; else b = m; } let u = L(), v = L(); if (u + v > 1) { u = 1 - u; v = 1 - v; } u = .04 + u * .92; v *= .96; const t = a * 9, w = [0, 1, 2].map((c) => (q.T[t + c] + (q.T[t + 3 + c] - q.T[t + c]) * u + (q.T[t + 6 + c] - q.T[t + c]) * v) * D[o + 8 + c]), tx = 2 * (qy * w[2] - qz * w[1]), ty = 2 * (qz * w[0] - qx * w[2]), tz = 2 * (qx * w[1] - qy * w[0]);
      uklad.zRamy(w[0] + qw * tx + qy * tz - qz * ty + D[o], w[1] + qw * ty + qz * tx - qx * tz + D[o + 1], w[2] + qw * tz + qx * ty - qy * tx + D[o + 2], p); wyn.push([p.x - uklad.X0, p.g, p.h + ZNACZNIK_H, L() * 6.28]);
    }
  }
  return wyn;
}

/** `Z` — wynik `rozstawZycie`, `podlogi` — z `morze.json` (V: x, g, h, …; T), pozostałe jak tam. → { n, dane: Float32Array, porcje: Float32Array × 6 [od, ile, x − X0, g, h, promień] }. */
export function spiszLudzi({ W, plaza, zajete, Z, podlogi = [], tarasy = [], marina = null, X0 }) {
  const O = [], wy = { x: 0, g: 0, tx: 1, tg: 0 }, { nx, ny, krok, x0, g0, brzeg, gory } = W, L = ciagLosu(77);
  const ind = (x, g) => { const i = Math.round((x - x0) / krok), j = Math.round((g - g0) / krok); return i < 1 || j < 1 || i >= nx - 1 || j >= ny - 1 ? -1 : j * nx + i; }, wolne = (x, g) => { const k = ind(x, g); return k >= 0 && !zajete[k]; };
  const dodaj = (x, g, h, kat, poza, droga, kapiel) => { const { kto, barwy } = ktoIwCzym(L, kapiel); O.push([x - X0, g, h, kat, kto * 8 + poza, L(), droga, barwy]); };
  // ── Promenady ──
  Z.ciagi.forEach((c, nr) => {
    if (c.marina || c.aleja) {      // mozaika nabrzeża i aleje mariny: luźniej, całą szerokością
      const pol = c.marina ? 15 : 6; for (let s = 4; s < c.dl - 4; s += .5 + 2.2 * L()) { naCiagu(c, s, (L() - .5) * 2 * pol, wy); if (!wolne(wy.x, wy.g)) continue; const idzie = L() < .66, zn = L() < .5 ? 0 : Math.PI; dodaj(wy.x, wy.g, 0, idzie ? Math.atan2(wy.tg, wy.tx) + zn : L() * 6.28, idzie ? POZA.idzie : POZA.stoi, idzie ? 8 + 16 * L() : 0, false); }
      return;
    }
    for (let s = 6; s < c.dl - 6;) {      // spacerowicze: gęściej tam, gdzie fala tłumu
      const fala = .5 + .5 * Math.sin(s / 210 + nr * 2.1) * Math.sin(s / 67 + nr); s += .38 + 1.75 * L() * (1.35 - fala); const pas = L() < .5, od = pas ? 6.6 + 2.2 * L() : 15.2 + 2.1 * L(), para = L() < .42 ? 2 : 1; naCiagu(c, s, od - 12, wy); const { x, g, tx, tg } = wy; if (!wolne(x, g)) continue; const zn = L() < .5 ? 1 : -1, idzie = L() < .74, droga = idzie ? 9 + 17 * L() : 0, kat = Math.atan2(tg, tx) + (zn < 0 ? Math.PI : 0);
      for (let q = 0; q < para; q++) dodaj(x - tg * q * .72 + (L() - .5) * .2, g + tx * q * .72, 0, idzie ? kat : L() * 6.28, idzie ? POZA.idzie : POZA.stoi, droga, L() < .12);
    }
  });
  const M = (id) => Z.meble.get(id) ?? [], obrot = (t, a, b) => { const k = t[3] * Math.PI / 180, c = Math.cos(k), s = Math.sin(k); return [t[0] + a * c - b * s, t[1] + a * s + b * c]; };
  for (const t of M('lawka')) if (L() < .52) for (const a of L() < .55 ? [-.45, .4] : [(L() - .5) * 1.4]) { const [x, g] = obrot(t, a, .06); dodaj(x, g, .02, t[3] * Math.PI / 180 - Math.PI / 2, POZA.siedzi, 0, false); }
  for (const id of ['stolik_0', 'stolik_1', 'stolik_2']) for (const t of M(id)) for (let j = 0; j < 4; j++) if (L() < .58) { const f = j * Math.PI / 2 + .4, [x, g] = obrot(t, 1.0 * Math.cos(f), 1.0 * Math.sin(f)); dodaj(x, g, 0, t[3] * Math.PI / 180 + f + Math.PI, POZA.siedzi, 0, L() < .1); }
  for (const id of ['food_truck_0', 'food_truck_1', 'food_truck_2', 'stragan_b0', 'stragan_b1', 'stragan_b2']) for (const t of M(id)) { const n = 1 + (L() * 6 | 0); for (let q = 0; q < n; q++) { const [x, g] = obrot(t, (L() - .5) * (q ? .5 : 2) + q * .28, -2.35 - q * .78); dodaj(x, g, 0, t[3] * Math.PI / 180 + Math.PI / 2 + (L() - .5) * .5, POZA.stoi, 0, L() < .25); } }
  for (const [id, r, ile] of [['fontanna_0', 6.4, 7], ['fontanna_1', 11, 16], ['altana', 2.4, 3], ['fontanna_1', 24, 22]]) for (const t of M(id)) for (let q = 0; q < ile; q++) if (L() < .7) { const f = L() * 6.28, [x, g] = obrot(t, r * Math.cos(f), r * Math.sin(f)); dodaj(x, g, id === 'altana' ? .42 : 0, L() * 6.28, POZA.stoi, 0, false); }
  for (const t of M('namiot_0')) for (let q = 0; q < 12; q++) if (L() < .62) { const f = L() * 6.28, r = L() < .6 ? 3.8 : 8 + 2 * L(), [x, g] = obrot(t, r * Math.cos(f), r * Math.sin(f)); dodaj(x, g, r < 5 ? .37 : 0, f + t[3] * Math.PI / 180 + Math.PI, POZA.stoi, 0, L() < .75); }
  for (const t of M('namiot_1')) for (const a of [-6, -2, 2, 6]) for (const b of [-2.65, -.95, .95, 2.65]) if (L() < .5) { const [x, g] = obrot(t, a + (L() - .5), b); dodaj(x, g, .24, t[3] * Math.PI / 180 + (Math.abs(b) > 2 === b > 0 ? -1 : 1) * Math.PI / 2, POZA.siedzi, 0, L() < .4); }
  for (const t of M('siatkowka')) for (let q = 0; q < 8; q++) { const [x, g] = obrot(t, (q < 4 ? -1 : 1) * (1.5 + 5 * L()), (L() - .5) * 7); dodaj(x, g, 0, t[3] * Math.PI / 180 + (q < 4 ? 0 : Math.PI), POZA.tanczy, 1.6 + 2 * L(), true); }
  // ── Plaże ── oczko po oczku; leżący trafia na najbliższy leżak dopiero na karcie, bo tam liczy się los parasola
  for (let j = Math.floor(-g0 / krok) + 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i, Lb = brzeg[k] * .1; if (Lb < -26 || Lb > 262 || gory[k] > 60 || zajete[k]) continue; const sz = plaza[k * 2]; if (sz < 22 || Lb > sz - 4) continue; const x = x0 + i * krok, g = g0 + j * krok; if (g < 2) continue;
    const p = Lb < 0 ? .26 : Lb < 15 ? .62 : plaza[k * 2 + 1] > 60 ? .2 : .56; for (let q = 0; q < 2; q++) { if (L() > p * (q ? .5 : 1)) continue; const px = x + (L() - .5) * krok, pg = g + (L() - .5) * krok;
      if (Lb < 0) dodaj(px, pg, -Math.min(1.25, .45 - Lb * .045), L() * 6.28, POZA.tanczy, .4, true);      // stoi w wodzie
      else if (Lb < 15) { const a = brzeg[k + 1] - brzeg[k - 1], b = brzeg[k + nx] - brzeg[k - nx], idzie = L() < .6; dodaj(px, pg, 0, Math.atan2(a, -b) + (L() < .5 ? Math.PI : 0), idzie ? POZA.idzie : POZA.stoi, idzie ? 8 + 14 * L() : 0, true); }
      else { const r = L(); dodaj(px, pg, 0, L() * 6.28, r < .66 ? POZA.lezy : r < .84 ? POZA.stoi : POZA.idzie, r < .84 ? 0 : 6 + 9 * L(), true); }
    }
  }
  // ── Aleje i ulice ogrodów, chodnik po obu stronach ──
  for (const c of Z.jezdnie) for (let s = 8; s < c.dl - 8; s += 9 + 30 * L()) { naCiagu(c, s, (L() < .5 ? -1 : 1) * (c.pol + 1.1), wy); if (!wolne(wy.x, wy.g) || wysokoscGruntu(W, wy.x, wy.g) < 6) continue; const zn = L() < .5 ? 0 : Math.PI, ile = L() < .4 ? 2 : 1; for (let q = 0; q < ile; q++) dodaj(wy.x + wy.tx * q * .1 - wy.tg * q * .6, wy.g + wy.tg * q * .1 + wy.tx * q * .6, .12, Math.atan2(wy.tg, wy.tx) + zn, POZA.idzie, 8 + 18 * L(), false); }
  // ── Podłogi świetlne: tańczą grupami, gęściej w środku rysunku ──
  for (const p of podlogi) {
    if (p.woda) continue; for (let t = 0; t < p.T.length; t += 3) {
      const [a, b, c] = [p.T[t] * 4, p.T[t + 1] * 4, p.T[t + 2] * 4], V = p.V, pole = Math.abs((V[b] - V[a]) * (V[c + 1] - V[a + 1]) - (V[b + 1] - V[a + 1]) * (V[c] - V[a])) / 2, sx = (V[a] + V[b] + V[c]) / 3, sg = (V[a + 1] + V[b + 1] + V[c + 1]) / 3, gest = .0052 * Math.max(0, Math.sin(sx / 61 + 1) * Math.sin(sg / 53) + .55) ** 2 * 1.6; let ile = pole * gest; ile = (ile | 0) + (L() < ile % 1 ? 1 : 0);
      for (let q = 0; q < Math.min(ile, 24); q++) { let u = L(), v = L(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const x = V[a] + (V[b] - V[a]) * u + (V[c] - V[a]) * v, g = V[a + 1] + (V[b + 1] - V[a + 1]) * u + (V[c + 1] - V[a + 1]) * v, h = V[a + 2] + (V[b + 2] - V[a + 2]) * u + (V[c + 2] - V[a + 2]) * v, tan = L() < .7; dodaj(x, g, h + ZNACZNIK_H, L() * 6.28, tan ? POZA.tanczy : POZA.idzie, tan ? .7 : 6 + 9 * L(), false); }
    }
  }
  // ── Tarasy modeli i luźni przechodnie na placu mariny ──
  for (const t of tarasy) { const r = L(); const { kto, barwy } = ktoIwCzym(L, r < .22); O.push([...t, kto * 8 + (r < .72 ? POZA.stoi : POZA.idzie), L(), r < .72 ? 0 : 1.6 + 1.6 * L(), barwy]); }
  if (marina) for (let q = 0; q < 2600; q++) { const x = marina[0] - 280 + L() * (marina[1] - marina[0] + 440), g = 12 + L() * 560, k = ind(x, g); if (k < 0 || zajete[k] || brzeg[k] < 560 || plaza[k * 2 + 1] < 120) continue; const idzie = L() < .7, ile = 1 + (L() * 2.4 | 0), kat = L() * 6.28; for (let a = 0; a < ile; a++) dodaj(x + a * .7, g + (a % 2) * .5, LUZNO, kat, idzie ? POZA.idzie : POZA.stoi, idzie ? 10 + 18 * L() : 0, false); }
  // ── Porcje: oczko 96 m, w porcji najwyżej W_PORCJI osób ──
  const kub = new Map(); O.forEach((o, i) => { const k = `${Math.floor(o[0] / 96)},${Math.floor(o[1] / 96)},${o[2] > ZNACZNIK_H / 2 ? Math.floor((o[2] - ZNACZNIK_H) / 160) : 0}`; (kub.get(k) ?? kub.set(k, []).get(k)).push(i); });
  const dane = new Float32Array(O.length * POLA_OSOBY), porcje = []; let n = 0;
  for (const l of kub.values()) for (let q = 0; q < l.length; q += W_PORCJI) { const c = l.slice(q, q + W_PORCJI), od = n; let x = 0, g = 0, h = 0, r = 0; for (const i of c) { dane.set(O[i], n++ * POLA_OSOBY); x += O[i][0] / c.length; g += O[i][1] / c.length; h += (O[i][2] > ZNACZNIK_H / 2 ? O[i][2] - ZNACZNIK_H : 20) / c.length; } for (const i of c) r = Math.max(r, Math.hypot(O[i][0] - x, O[i][1] - g, (O[i][2] > ZNACZNIK_H / 2 ? O[i][2] - ZNACZNIK_H : 20) - h)); porcje.push(od, c.length, x, g, h, r + 30); }
  return { n, dane, porcje: Float32Array.from(porcje) };
}
