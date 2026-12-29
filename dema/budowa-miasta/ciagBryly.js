// MASZYNY CIĄGU BUDOWY z prostych brył: drony, kontener, ciężarówka, dźwigowy, roboty z przewodem, rury i zwoje. Czysty moduł bez three:
// `piszBryly` wypełnia tablicę rekordów z planu (`src/game/cityBuilder/ciagBudowy.js`) dla chwili `t`, a rysuje je jeden materiał
// (`ciagBudowy3D.js`). Prawdziwe modele dźwigowego, kontenera i robotów wejdą na miejsce swoich brył; wymiary i ruch zostają.
//
// REKORD (16 liczb): środek x y z i obrót wokół pionu; boki x y z i pochylenie (wokół y); barwa rgb i świecenie; przechył (wokół x),
// metal, 0, 0. Kolejność obrotów: przechył, pochylenie, kurs.
import { CIAG, PLATFORMA, autoCiagu, dronCiagu, dzwigCiagu, gladko, ileRury, katDachu, katSciany, kontenerCiagu, naTorze, nosnyCiagu, robotCiagu, zwojCiagu } from '../../src/game/cityBuilder/ciagBudowy.js';

export const LICZB_BRYLY = 16;
/** O ile dron w locie jest większy niż złożony w kontenerze. */
const DUZY = 1.55, mixD = (a, b, t) => a + (b - a) * t;
/** Najwięcej brył w jednym ciągu (rury i zwoje rosną z liczbą pięter). */
export const pojemnoscBryl = (C) => C.rury.length + C.zwoje.length + C.dronow * 7 + 270;
const B = Object.freeze({
  bialy: [0.74, 0.73, 0.70], zloto: [0.62, 0.40, 0.10], grafit: [0.045, 0.05, 0.06], ciemny: [0.015, 0.016, 0.02], podloga: [0.16, 0.17, 0.18],
  rura: [0.10, 0.30, 0.52], rura2: [0.52, 0.16, 0.07], przewod: [0.75, 0.36, 0.03], turkus: [0.10, 0.62, 0.70], lampaNiesie: [0.95, 0.42, 0.06], guma: [0.02, 0.02, 0.022]
});
const _k = {}, _a = {}, _d = {}, _p = { p: [0, 0, 0] }, _r = { p: [0, 0, 0] }, _u = [0, 0, 0], _w = [0, 0, 0], _n = {};

/** Bryły chwili `t` do `dane` od rekordu 0. `z0` — grunt przy domu, `noc` 0…1, `drony` — czy je widać z tej odległości, `slupki` — [[x, y], …] słupki zamkniętego pasa, `maszyny` — false, gdy kontener,
 * auto, dźwigowego i Pierścienie rysują prawdziwe modele (`ciagModele.js`). Zwraca liczbę brył. */
export function piszBryly(C, t, dane, { noc = 0, drony = true, maszyny = true, slupki = null } = {}) {
  let n = 0, z0 = 0, fx = 0, fy = 0, fc = 1, fs = 0, fk = 0;      // `z0` — grunt pod maszyną, `f…` — jej układ: miejsce i kurs
  const uklad = (x, y, kurs) => { fx = x; fy = y; fk = kurs; fc = Math.cos(kurs); fs = Math.sin(kurs); };
  const cap = Math.floor(dane.length / LICZB_BRYLY);
  const b = (x, y, z, sx, sy, sz, kol, kurs = 0, swieci = 0, poch = 0, przech = 0, metal = 0.2) => {
    if (n >= cap) return;
    const o = n++ * LICZB_BRYLY;
    dane[o] = fx + x * fc - y * fs; dane[o + 1] = fy + x * fs + y * fc; dane[o + 2] = z + z0; dane[o + 3] = kurs + fk; dane[o + 4] = sx; dane[o + 5] = sy; dane[o + 6] = sz; dane[o + 7] = poch;
    dane[o + 8] = kol[0]; dane[o + 9] = kol[1]; dane[o + 10] = kol[2]; dane[o + 11] = swieci; dane[o + 12] = przech; dane[o + 13] = metal; dane[o + 14] = 0; dane[o + 15] = 0;
  };
  // rury i przewody pod stropami
  for (const r of C.rury) {
    const u = ileRury(r, t);
    if (u <= 0) continue;
    const dx = (r.b[0] - r.a[0]) * u, dy = (r.b[1] - r.a[1]) * u, dz = (r.b[2] - r.a[2]) * u;
    b(r.a[0] + dx / 2, r.a[1] + dy / 2, r.a[2] + dz / 2, Math.abs(dx) + r.gr, Math.abs(dy) + r.gr, Math.abs(dz) + r.gr, B[r.rodzaj], 0, 0, 0, 0, 0.55);
    // iskra na końcu układanej rury: po niej widać z daleka, że w środku ktoś pracuje
    if (u < 1) b(r.a[0] + dx, r.a[1] + dy, r.a[2] + dz, 0.26, 0.26, 0.26, B.lampaNiesie, 0, 7);
  }
  const k = kontenerCiagu(C, t, _k), K = CIAG.kontener;
  // zwoje instalacji
  for (let i = 0; i < C.zwoje.length; i++) {
    const z = zwojCiagu(C, i, t, _p);
    if (!z.widac) continue;
    const s = 1 - 0.8 * z.rozwiniety;
    b(z.p[0], z.p[1], z.p[2], 0.6 * s, 0.6 * s, 0.09, B.przewod, i, 0, 0, 0, 0.3); b(z.p[0], z.p[1], z.p[2] + 0.06, 0.38 * s, 0.38 * s, 0.09, B.rura, i, 0, 0, 0, 0.5);
  }
  if (maszyny && k.widac) {
    uklad(k.x, k.y, k.kurs);
    const wy = K.wy - K.podloga, pd = k.z + K.podloga;
    b(0, 0, k.z + K.podloga / 2, K.dl, K.sz, K.podloga, B.podloga);
    for (const s of [-1, 1]) {
      // ściana od ulicy (−1) kładzie się na chodnik wokół dolnej krawędzi, ta od domu stoi; połowa dachu składa się na zewnętrzną stronę swojej ściany
      const a = s < 0 ? katSciany(k.otwarcie) : 0, f = a + katDachu(k.otwarcie, s > 0), ca = Math.cos(a), sa = Math.sin(a), y0 = s * (K.sz / 2 - 0.05), lezy = 0.1 * sa;
      const na = (w, od) => [y0 + s * (sa * w + ca * od), pd + lezy + ca * w - sa * od];      // `w` od zawiasu wzdłuż ściany, `od` na zewnątrz
      const c = na(wy / 2, 0), l = na(wy * 0.72, 0.06), g = na(wy, s < 0 ? 0.02 + 0.09 * gladko(k.otwarcie / 0.55) : 0);
      b(0, c[0], c[1], K.dl, 0.09, wy, B.bialy, 0, 0, 0, -s * a);
      if (k.otwarcie < 0.02) b(0, l[0], l[1], K.dl - 0.1, 0.02, 0.14, B.zloto, 0, 0, 0, -s * a, 0.8);
      b(0, g[0] - s * Math.cos(f) * K.sz / 4, g[1] + Math.sin(f) * K.sz / 4, K.dl, K.sz / 2 - 0.04, 0.07, B.bialy, 0, 0, 0, -s * f);
      // krótkie ściany stoją
      b(s * (K.dl / 2 - 0.04), 0, pd + wy / 2, 0.08, K.sz - 0.12, wy, B.grafit);
    }
  }
  const A = autoCiagu(C, t, _a);
  if (maszyny && A.widac) {
    const L = PLATFORMA.dl, z = PLATFORMA.z, przod = L / 2, kab = 2.35;
    z0 = A.z; uklad(A.x, A.y, A.kurs);
    // niska rama, kabina z przodu, lampy
    b(-kab / 2, 0, z - 0.14, L - kab, 2.5, 0.28, B.grafit); b(przod - kab / 2, 0, 1.62, kab, PLATFORMA.sz - 0.1, 2.35, B.bialy);
    b(przod - 0.3, 0, 2.05, 0.68, 2.45, 0.95, B.ciemny); b(przod - kab / 2, 0, 2.82, kab - 0.3, 2.5, 0.08, B.zloto, 0, 0, 0, 0, 0.8);
    for (const x of [-4.3, -3.2, 3.6]) for (const s of [-1, 1]) b(x, s * 1.12, 0.36, 0.72, 0.34, 0.72, B.guma);
    for (const s of [-1, 1]) { b(przod + 0.02, s * 0.85, 0.95, 0.05, 0.45, 0.16, B.turkus, 0, 1.2 + 2 * noc); b(-L / 2, s * 1.0, z - 0.14, 0.05, 0.4, 0.14, [0.8, 0.03, 0.02], 0, 0.8 + noc); }
  }
  const D = dzwigCiagu(C, t, _d);
  uklad(0, 0, 0);
  if (maszyny && D.widac) {
    // Dźwigowy: tułów okrakiem nad kontenerem, cztery nogi z talerzami, chwytaki na czterech narożach
    const H = CIAG.dzwig.wys, rx = 2.3, ry = 2.16 + 0.39 * D.nogi, stoi = Math.min(Math.abs(D.droga), Math.abs(D.droga - C.czeka + C.kontener.x)), chod = Math.min(1, stoi / 0.8);
    z0 = D.z;
    b(D.x, D.y, H - 0.75, 5.2, 3.6, 0.9, B.bialy); b(D.x, D.y, H - 0.2, 3.0, 2.2, 0.4, B.grafit); b(D.x + 2.1, D.y, H - 0.7, 1.1, 1.6, 0.5, B.ciemny); b(D.x, D.y, H - 0.28, 4.4, 3.64, 0.1, B.zloto, 0, 0, 0, 0, 0.8);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      // krok z przebytej drogi: noga stoi w miejscu, potem przenosi się w górze
      const f = D.droga / 2.2 + (sx * sy > 0 ? 0 : 0.5), w = f - Math.floor(f), dx = chod * (w < 0.5 ? 0.55 - 2.2 * w : -0.55 + 2.2 * (w - 0.5)), up = chod * (w < 0.5 ? 0 : 0.35 * Math.sin((w - 0.5) * 2 * Math.PI)), x = D.x + sx * rx + dx, y = D.y + sy * ry;
      b(x, y, 0.12 + up, 1.35, 1.35, 0.24, B.grafit); b((x + D.x + sx * 2.35) / 2, y, (H - 0.9 + up) / 2 + 0.1, 0.5, 0.44, H - 1.2 - up, B.bialy, 0, 0, Math.atan2(D.x + sx * 2.35 - x, H - 1)); b(x + (D.x + sx * 2.35 - x) * 0.5, y, H * 0.45, 0.62, 0.54, 0.5, B.zloto, 0, 0, 0, 0, 0.8);
      b(D.x + sx * 2.35, D.y + sy * 2.1, H - 0.75, 0.7, 1.2, 0.6, B.grafit);
    }
    const zh = D.zHak - D.z + 0.12, gora = H - 1.2;
    b(D.x, D.y, zh + 0.05, 5.9, 0.5, 0.22, B.zloto, 0, 0, 0, 0, 0.6);
    for (const sx of [-1, 1]) { b(D.x + sx * 2.85, D.y, zh, 0.3, 2.4, 0.2, B.grafit); b(D.x + sx * 1.5, D.y, (zh + gora) / 2, 0.3, 0.3, Math.max(0.05, gora - zh), B.grafit); b(D.x + 2.66, D.y + sx * 0.9, H - 0.9, 0.06, 0.4, 0.14, B.turkus, 0, 1.6 + 2 * noc); }
  }
  z0 = 0;
  // dron nośny: płaski kadłub i cztery wirniki w pierścieniach
  const N = nosnyCiagu(C, t, _n);
  if (N.widac) {
    b(N.x, N.y, N.z + 0.7, 4.6, 2.6, 0.8, B.bialy); b(N.x, N.y, N.z + 1.14, 3.6, 1.8, 0.12, B.zloto, 0, 0, 0, 0, 0.8); b(N.x, N.y, N.z + 0.15, 3.2, 1.9, 0.3, B.grafit);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const x = N.x + sx * 3.4, y = N.y + sy * 2.9; b((x + N.x) / 2, (y + N.y) / 2, N.z + 0.75, 3.6, 0.35, 0.25, B.grafit, Math.atan2(sy * 2.9, sx * 3.4)); b(x, y, N.z + 0.85, 2.9, 2.9, 0.34, B.bialy, 0.78); b(x, y, N.z + 1.04, 2.5, 2.5, 0.06, B.ciemny, t * 11 * sx); b(x, y, N.z + 0.62, 0.5, 0.5, 0.12, B.turkus, 0, 1.6 + 2 * noc); }
  }
  z0 = C.dz;
  // słupki zamkniętego pasa wysuwają się z jezdni jeden po drugim, a po budowie chowają
  if (slupki) for (let i = 0; i < slupki.length; i++) {
    const w = gladko((t - C.t.wjazd - 0.5 - i * 0.12) / 0.8) * (1 - gladko((t - C.t.rusza - 5.6 - i * 0.12) / 0.8)); if (w <= 0) continue;
    const [x, y] = slupki[i], h = 0.95 * w; b(x, y, h / 2, 0.2, 0.2, h, B.bialy); b(x, y, h - 0.28 * w, 0.22, 0.22, 0.16 * w, B.lampaNiesie); b(x, y, h + 0.03, 0.24, 0.24, 0.08, B.lampaNiesie, 0, 3 + 4 * noc);
  }
  // szafka przy ulicy i przewód, który dwa roboty niosą do wejścia
  const P = C.przewod, r0 = robotCiagu(C, 0, t, _r), u = r0.przewod;
  if (t > P.t0 - 1) {
    b(P.szafka[0], P.szafka[1], 0.75, 1.1, 0.55, 1.5, B.bialy); b(P.szafka[0], P.szafka[1] - 0.29, 1.15, 0.7, 0.03, 0.2, B.turkus, 0, t > P.t1 ? 1.4 + noc : 0.2);
    const N = 26, dl = P.T.L;
    for (let i = 0; i < N; i++) {
      const a = i / N, c = Math.min((i + 1) / N, u);
      if (c <= a) break;
      naTorze(P.T, a, _u); naTorze(P.T, c, _w);
      b((_u[0] + _w[0]) / 2, (_u[1] + _w[1]) / 2, 0.06, dl * (c - a) + 0.05, 0.11, 0.11, B.przewod, Math.atan2(_w[1] - _u[1], _w[0] - _u[0]));
    }
  }
  if (maszyny) for (const i of [0, 1]) {
    const q = robotCiagu(C, i, t, _r);
    if (!q.widac) continue;
    // Pierścień: obręcz z ośmiu odcinków i dwie nogi
    const c = Math.cos(q.kurs), s = Math.sin(q.kurs), krok = Math.sin(t * 7 + i * 2) * 0.35 * (u > 0.01 && u < 0.99 ? 1 : 0.3);
    for (let v = 0; v < 8; v++) { const f = v * Math.PI / 4, R = 0.42; b(q.p[0] - s * Math.cos(f) * R, q.p[1] + c * Math.cos(f) * R, 1.42 + Math.sin(f) * R, 0.2, 0.36, 0.15, v % 4 === 0 ? B.zloto : B.bialy, q.kurs, 0, 0, f + Math.PI / 2, 0.4); }
    for (const v of [-1, 1]) b(q.p[0] - s * v * 0.24 + c * v * krok * 0.4, q.p[1] + c * v * 0.24 + s * v * krok * 0.4, 0.5, 0.13, 0.13, 1.0, B.grafit, q.kurs, 0, v * krok * 0.5);
    b(q.p[0], q.p[1], 1.42, 0.16, 0.16, 0.16, B.turkus, q.kurs, 1.2 + noc);
  }
  z0 = 0;
  if (drony) for (let j = 0; j < C.dronow; j++) {
    const d = dronCiagu(C, j, t, _p);
    if (!d.widac) continue;
    // przechył w stronę lotu, z różnicy położeń
    dronCiagu(C, j, t + 0.05, _r);
    const vx = (_r.p[0] - d.p[0]) * 20, vy = (_r.p[1] - d.p[1]) * 20, v = Math.sqrt(vx * vx + vy * vy), kurs = v > 0.6 ? Math.atan2(vy, vx) : d.leci > 0.2 ? j : 0, ram = 0.4 + 0.6 * d.leci, poch = Math.min(0.42, v * 0.014) * d.leci, x = d.p[0], y = d.p[1], z = d.p[2] + 0.1 + Math.sin(t * 5 + j) * 0.03 * d.leci;
    // z kamery gry dron ma być widoczny od razu: jest większy od przesyłki w dłoni, a lampa mówi, czy niesie (bursztyn), czy wraca (turkus)
    const g = mixD(1, DUZY, d.leci), niesie = d.nosi >= 0, lampa = niesie ? B.lampaNiesie : B.turkus, moc = d.leci * (5 + 3 * noc);
    b(x, y, z, 0.62 * g, 0.42 * g, 0.2 * g, B.bialy, kurs, 0, poch);
    for (const f of [0.78, -0.78]) b(x, y, z + 0.06 * g, 1.25 * ram * g, 0.09 * g, 0.05 * g, B.grafit, kurs + f, 0, poch);
    b(x, y, z + 0.12 * g, 0.98 * ram * g, 0.98 * ram * g, 0.02, d.leci > 0.4 ? [0.22, 0.23, 0.25] : B.grafit, kurs + t * 9 * gladko(d.leci), 0, poch);
    b(x, y, z - 0.16 * g, 0.3, 0.3, 0.14 * g, B.zloto, kurs, 0, 0, 0, 0.7);
    b(x + Math.cos(kurs) * 0.33 * g, y + Math.sin(kurs) * 0.33 * g, z, 0.1 * g, 0.34 * g, 0.12 * g, lampa, kurs, moc); b(x, y, z + 0.16 * g, 0.2 * g, 0.2 * g, 0.07 * g, lampa, kurs, moc);
  }
  return n;
}
