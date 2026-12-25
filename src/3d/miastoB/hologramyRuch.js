// PALMA NOVA: RUCH I MIEJSCA HOLOGRAMÓW (moduł czysty: bez three i DOM). Z czasu i oka liczy ramki części, siłę hologramów, końce snopów i kolejność rysowania.
// Wszystko z czasu, bez stanu; w klatce nic nie powstaje na nowo. Osie części: X w prawo patrzącego, Y w głąb, Z w górę (`hologramyKsztalty.js`).
import { HOLOGRAMY_MIASTA } from '../../data/reklamyMiastaB.js';
import { HOLO, LUNY, RAMKI, SNOPY, WYMIARY, nrRamki } from './hologramyKsztalty.js';

const TAU = Math.PI * 2, NAZWY = Object.keys(HOLOGRAMY_MIASTA);
/** Gracz nadlatuje z tak daleka przed budowlą, na osi kanału [m]: ku niemu patrzą bryły i napisy (`OCZY` w projekcie). */
const OCZY = -5200;
/** Napis skręca ku oku najwyżej o tyle [rad]: `A · sin 2φ`. Przy φ = 90° stoi bokiem i wtedy zmienia stronę, więc z tyłu też czyta się go normalnie. */
export const SKRET_NAPISU = .52;
/** Tarcza w Kole: od tylu metrów do płaszczyzny rozsuwa się, przy `do` zostaje sama obręcz. */
export const TARCZA = Object.freeze({ od: 1500, do: 400 });
/** Promień kuli hologramu z napisem [m] i zasięg rysowania. */
const PROMIEN = { rejs: 560, golfsztrom: 520, fortuna: 1150, zeton: 620, meduza: 560, ryba: 1200, rozdanie: 760, dno: 420, neony: 2700 }, ZASIEG = { dno: 16000, neony: 11000 };

/** Miejsca hologramów z układu miasta: { nazwa: { x, g, h } } w planie. */
export function miejscaHologramow(uklad) {
  const D = uklad.dane, J = Object.fromEntries(D.jedyne.map((q) => [q.id, q])), K = D.kolo;
  return { manta: J.manta, wir: J.wir, meduza: J.meduza, wachlarz: J.wachlarz, park: { x: D.park.srodek[0], g: D.park.srodek[1] }, kolo: { x: K.s[0], g: K.s[1], h: K.h, r: K.r }, szpilka: D.szpilka ?? { x: 2346.3, g: 1004.7 }, targ: { x: 10160, g: -560 } };
}

export function utworzRuch(uklad) {
  const M = miejscaHologramow(uklad), a = {}, b = {}, F = new Float32Array(RAMKI.length * 16), S = new Float32Array(HOLO.length * 4), C = new Float32Array(SNOPY.length * 8), L = new Float32Array(LUNY.length * 4), kolej = new Int32Array(HOLO.length), odl = new Float64Array(HOLO.length), nr = Object.fromEntries(RAMKI.map((n) => [n, nrRamki(n)]));
  const V = uklad.dane.os ?? [34], osK = V.length > 1 ? Math.atan2(V[1], V[0]) : 34 * Math.PI / 180, kolV = [-Math.sin(osK), Math.cos(osK)];      // Koło stoi w poprzek osi miasta
  /** Miejsce planu w ramie miasta i osie „w prawo”, „w głąb” dla kogoś, kto patrzy z kanału; `kierunek` — w planie, zamiast ku graczowi. */
  function baza(x, g, h, kierunek = null) {
    uklad.rama(x, g, h, a); let ex, ey; if (kierunek) { ex = kierunek[0]; ey = -kierunek[1]; const c = Math.cos(a.kat), s = Math.sin(a.kat), q = ex * c - ey * s; ey = ex * s + ey * c; ex = q; } else { uklad.rama(x + OCZY, -2160, h, b); ex = b.x - a.x; ey = b.y - a.y; const l = Math.hypot(ex, ey); ex /= l; ey /= l; }
    return { o: [a.x, a.y, a.z], e: [ex, ey], r: [-ey, ex] };      // e — ku patrzącemu, r = pion × e — jego prawa
  }
  const H = NAZWY.map((n) => { const h = HOLOGRAMY_MIASTA[n], m = n === 'fortuna' ? M.kolo : n === 'dno' ? M.targ : n === 'golfsztrom' ? M.szpilka : n === 'ryba' ? M.park : M[h.budynek], q = h.napis; return { n, m, napis: baza(m.x + q.dx, m.g + q.dg, q.h), moc: 1 }; }), w = Object.fromEntries(H.map((q) => [q.n, q]));
  const wm = (n, dx = 0, dg = 0, h = 0) => baza(w[n].m.x + dx, w[n].m.g + dg, h), B = { statek: wm('rejs', 60, 40, 985), prad: wm('golfsztrom', 60, -230, 0), tarcza: null, zeton: wm('zeton', 0, 0, 1262), meduza: wm('meduza', 0, 0, 702), skok: wm('ryba', 0, 0, 640), karty: wm('rozdanie', 0, 0, 1290), strzalki: wm('dno', 0, 0, -2152) };
  { let k = [kolV[1], -kolV[0]]; if (k[0] * OCZY + k[1] * (-2160 - M.kolo.g) < 0) k = [-k[0], -k[1]]; B.tarcza = baza(M.kolo.x, M.kolo.g, 640, k); }      // tarcza leży w płaszczyźnie Koła, przodem do kanału
  // okręt i oko względem Koła: oś obrotu Koła w ramie
  const srodki = HOLO.map((n) => (n === 'neony' ? baza(uklad.dane.zapadlisko.x, uklad.dane.zapadlisko.g + 1200, -1700).o : n === 'dno' ? B.strzalki.o : n === 'fortuna' ? B.tarcza.o : n === 'ryba' ? [B.skok.o[0], B.skok.o[1], B.skok.o[2] + 250] : w[n].napis.o));
  LUNY.forEach((l, i) => { const m = M[l.m[0]]; uklad.rama(m.x + l.m[1], m.g + l.m[2], l.h, a); L.set([a.x, a.y, a.z, l.r], i * 4); });
  SNOPY.forEach((s, i) => {
    const pkt = (q) => { const m = M[q[0]]; uklad.rama(m.x + q[1], m.g + q[2], q[3], a); return [a.x, a.y, a.z]; }; let c0, c1;
    if (s.kolo !== undefined) { const f = s.kolo * Math.PI / 180, T = B.tarcza, na = (r, h0) => { uklad.rama(M.kolo.x, M.kolo.g, h0, a); return [a.x + T.r[0] * r * Math.cos(f), a.y + T.r[1] * r * Math.cos(f), a.z + r * Math.sin(f)]; }; c0 = na(M.kolo.r - 118, M.kolo.h); c1 = na(WYMIARY.tarcza + 8, 640); } else { c0 = pkt(s.c0); c1 = s.c1 ? pkt(s.c1) : c0; }
    C.set([...c0, s.r0, ...c1, s.r1], i * 8);
  });

  /** Ramka: kolumny X, Y, Z (jednostkowe) i początek; zapis wierszami, `moc` — jasność części. */
  function ramka(n, X, Y, Z, o0, o1, o2, moc = 1, skala = 1) { const i = nr[n] * 16; for (let k = 0; k < 3; k++) { F[i + k * 4] = X[k] * skala; F[i + k * 4 + 1] = Y[k] * skala; F[i + k * 4 + 2] = Z[k] * skala; } F[i + 3] = o0; F[i + 7] = o1; F[i + 11] = o2; F[i + 12] = moc; F[i + 13] = skala; }
  const X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0], UP = [0, 0, 1], u3 = (d, x, y, z) => { d[0] = x; d[1] = y; d[2] = z; return d; };
  /** Ramka stojąca przodem do gracza, przechylona o `kat` w płaszczyźnie obrazu (dodatni: prawa strona w górę); (dx, dy, dz) w jej osiach. */
  function stoi(n, q, kat, dx, dy, dz, moc = 1) { const c = Math.cos(kat), s = Math.sin(kat), { r, e, o } = q; u3(X, r[0] * c, r[1] * c, s); u3(Y, -e[0], -e[1], 0); u3(Z, -r[0] * s, -r[1] * s, c); ramka(n, X, Y, Z, o[0] + r[0] * dx - e[0] * dy, o[1] + r[1] * dx - e[1] * dy, o[2] + dz, moc); }
  /** Kierunek z osi hologramu `q` (w prawo, w głąb, w górę) w ramie miasta. */
  const wOsie = (d, q, x, y, z) => u3(d, q.r[0] * x - q.e[0] * y, q.r[1] * x - q.e[1] * y, z);
  const gladko = (p, k, x) => { const t = Math.min(1, Math.max(0, (x - p) / (k - p))); return t * t * (3 - 2 * t); };
  ramka('stala', [1, 0, 0], [0, 1, 0], UP, 0, 0, 0); stoi('morze', B.statek, 0, 0, 0, 0); stoi('prad', B.prad, 0, -60, 0, 0); stoi('wskazowka', B.tarcza, 0, 0, 0, 0); stoi('skok', B.skok, 0, 0, 0, 0);

  /** `oko` — w ramie miasta, `okret` — tak samo albo null; `noc` 0…1. */
  function klatka(t, oko, okret = null) {
    // ── Tarcza rozsuwa się przed okrętem ──
    const p = okret ?? oko, T = B.tarcza, doPl = Math.abs((p.x - T.o[0]) * T.e[0] + (p.y - T.o[1]) * T.e[1]), wBok = Math.hypot((p.x - T.o[0]) * T.r[0] + (p.y - T.o[1]) * T.r[1], p.z - T.o[2]), d = Math.max(doPl, wBok - 1700), otw = gladko(TARCZA.do, TARCZA.od, d);
    for (let i = 0; i < HOLO.length; i++) { S[i * 4] = 1; S[i * 4 + 1] = 1; S[i * 4 + 2] = i * .37 % 1; } S[2 * 4] = .25 + .75 * otw; S[2 * 4 + 1] = otw;
    // ── Liniowiec: kołysanie, płynie w miejscu tam i z powrotem ──
    stoi('statek', B.statek, .035 * Math.sin(t * TAU / 8), 70 * Math.sin(t * TAU / 32), 0, 9 * Math.sin(t * TAU / 8 + 1));
    // ── Kapelusz leci z prądem, koziołkuje i wraca z drugiej strony ──
    { const f = (t / 11) % 1, u = f * 2 - 1, kat = -.16 + .34 * Math.sin(f * TAU * 1.5), os = f * TAU * 2, moc = gladko(0, .10, f) * gladko(1, .88, f), { r, e, o } = B.prad, c = Math.cos(kat), s = Math.sin(kat), ps = .20 + .16 * Math.sin(f * TAU * 2 + 1), cp = Math.cos(ps), sp = Math.sin(ps), cw = Math.cos(os), sw = Math.sin(os), x = 420 * u - 60, y = 40 * Math.sin(f * TAU), z = 1492 + 34 * Math.sin(u * 5 + .6) + 18 * Math.cos(f * TAU * 3);
      // oś kapelusza pochylona ku patrzącemu i w bok, a wokół niej powolny obrót
      const ax = s * cp, ay = -sp, az = c * cp, bx = c, bz = -s, qx = ay * bz - az * 0, qy = az * bx - ax * bz, qz = ax * 0 - ay * bx; wOsie(X, B.prad, bx * cw + qx * sw, qy * sw, bz * cw + qz * sw); wOsie(Y, B.prad, -bx * sw + qx * cw, qy * cw, -bz * sw + qz * cw); wOsie(Z, B.prad, ax, ay, az); ramka('kapelusz', X, Y, Z, o[0] + r[0] * x - e[0] * y, o[1] + r[1] * x - e[1] * y, o[2] + z, moc, .86); }
    // ── Tarcza loterii i światło biegnące po zewnętrznym pasie ──
    stoi('tarcza', B.tarcza, t * TAU / 90, 0, 0, 0); { const k = -t * 1.1; stoi('biegnaca', B.tarcza, 0, 519 * Math.cos(k), -16, 519 * Math.sin(k), otw); }
    // ── Żeton: oś zatacza się, spirala się kręci ──
    { const { o, e, r } = B.zeton, pk = .95 + .12 * Math.sin(t * .7) + .28, kr = t * TAU / 20, bok = .42 * Math.sin(kr * .5); const n0 = Math.sin(pk) * Math.cos(bok), n1 = Math.sin(pk) * Math.sin(bok), n2 = Math.cos(pk);      // normalna lica: ku graczowi, trochę w górę
      const nx = e[0] * n0 + r[0] * n1, ny = e[1] * n0 + r[1] * n1, nz = n2; u3(Y, -nx, -ny, -nz); const l = Math.hypot(nx, ny), hx = -ny / l, hy = nx / l, vx = ny * 0 - nz * hy, vy = nz * hx - nx * 0, vz = nx * hy - ny * hx, c = Math.cos(-kr), s = Math.sin(-kr);      // h — w prawo, v — w górę lica
      u3(X, hx * c + vx * s, hy * c + vy * s, vz * s); u3(Z, -hx * s + vx * c, -hy * s + vy * c, vz * c); ramka('zeton', X, Y, Z, o[0], o[1], o[2]); const q = -t * 1.7 + kr, kx = Math.cos(q) * 234, kz = Math.sin(q) * 234; ramka('kulka', X, Y, Z, o[0] + X[0] * kx + Z[0] * kz, o[1] + X[1] * kx + Z[1] * kz, o[2] + X[2] * kx + Z[2] * kz); }
    stoi('meduza', B.meduza, .045 * Math.sin(t * .31), 10 * Math.sin(t * .23), 0, 14 * (.5 + .5 * Math.sin(t * TAU / 5)));
    // ── Ryba: skok łukiem nad pętlą co 14 s; na końcach łuku rodzi się z kropli i w nich gaśnie ──
    { const f = (t % 14) / 14, k = -.62 + 1.24 * f, { r, e, o } = B.skok, x = 900 * Math.sin(k), z = 570 * (Math.cos(k) - .78) / .22, q = k * 1.35, c = Math.cos(q), s = Math.sin(q), prz = .20 * Math.sin(t * .9), cp = Math.cos(prz), sp = Math.sin(prz); u3(X, r[0] * c, r[1] * c, -s); const gx = r[0] * s, gy = r[1] * s, gz = c; u3(Y, -e[0] * cp + gx * sp, -e[1] * cp + gy * sp, gz * sp); u3(Z, gx * cp + e[0] * sp, gy * cp + e[1] * sp, gz * cp); const ox = o[0] + r[0] * x + e[0] * 260, oy = o[1] + r[1] * x + e[1] * 260, oz = o[2] + z, moc = gladko(0, .05, f) * gladko(1, .95, f); ramka('ryba', X, Y, Z, ox, oy, oz, moc);
      const i = NR_SNOP_RYBY * 8; C[i + 4] = ox; C[i + 5] = oy; C[i + 6] = oz - 60; S[HOLO.indexOf('ryba') * 4 + 3] = f; }
    // ── Karty rozkładają się i składają ──
    { const f = .62 + .38 * Math.sin(t * TAU / 12), { r, e, o } = B.karty; for (let i = 0; i < 5; i++) { const k = (i - 2) * .30 * f, c = Math.cos(k), s = Math.sin(k), ob = .10 * Math.sin(t * .8 + i), co = Math.cos(ob), so = Math.sin(ob); u3(X, r[0] * c, r[1] * c, -s); u3(Z, r[0] * s, r[1] * s, c); const Yx = -e[0], Yy = -e[1], xx = X[0] * co + Yx * so, xy = X[1] * co + Yy * so, xz = X[2] * co; u3(Y, Yx * co - X[0] * so, Yy * co - X[1] * so, -X[2] * so); u3(X, xx, xy, xz); const y = 60 + (i - 2) * 12; ramka(KARTA[i], X, Y, Z, o[0] + Z[0] * 500 + e[0] * y, o[1] + Z[1] * 500 + e[1] * y, o[2] + Z[2] * 500); } }
    stoi('strzalki', B.strzalki, 0, 0, 0, 0);
    // ── Napisy: ku oku, a kto patrzy z drugiej strony, ten dostaje napis odwrócony ku sobie ──
    for (let i = 0; i < H.length; i++) { const q = H[i].napis, ox = oko.x - q.o[0], oy = oko.y - q.o[1]; let f = Math.atan2(q.r[0] * ox + q.r[1] * oy, q.e[0] * ox + q.e[1] * oy), z = 1; if (f > Math.PI / 2) { f -= Math.PI; z = -1; } else if (f < -Math.PI / 2) { f += Math.PI; z = -1; }
      const k = SKRET_NAPISU * Math.sin(2 * f), c = Math.cos(k) * z, s = Math.sin(k) * z, ex = q.e[0] * c + q.r[0] * s, ey = q.e[1] * c + q.r[1] * s; u3(X, -ey, ex, 0); u3(Y, -ex, -ey, 0); ramka(NAPIS[i], X, Y, UP, q.o[0], q.o[1], q.o[2], i === 2 ? .2 + .8 * otw : 1); }
    // ── Kolejność: od najdalszego; schowane te, których nie widać z tej odległości ──
    let n = 0; for (let i = 0; i < HOLO.length; i++) { const c = srodki[i], dl = Math.sqrt((oko.x - c[0]) ** 2 + (oko.y - c[1]) ** 2 + (oko.z - c[2]) ** 2); odl[i] = dl; if (dl - PROMIEN[HOLO[i]] > (ZASIEG[HOLO[i]] ?? Infinity)) continue; let j = n++; while (j > 0 && odl[kolej[j - 1]] < dl) { kolej[j] = kolej[j - 1]; j--; } kolej[j] = i; }
    wy.ile = n; return wy;
  }
  /** Czy kula hologramu `i` może być w kadrze. */
  const wKadrze = (i, oko, f, cos, sin) => { const c = srodki[i], x = c[0] - oko.x, y = c[1] - oko.y, z = c[2] - oko.z, gl = x * f[0] + y * f[1] + z * f[2], r = PROMIEN[HOLO[i]], bok = Math.sqrt(Math.max(0, x * x + y * y + z * z - gl * gl)); return gl > -r && bok * cos - gl * sin < r; };
  const wy = { ramki: F, stan: S, snopy: C, luny: L, kolej, ile: 0, srodki, miejsca: M, bazy: B, napisy: H.map((q) => q.napis) }; return { klatka, wKadrze, wy };
}
const KARTA = [0, 1, 2, 3, 4].map((i) => 'karta' + i), NAPIS = NAZWY.map((n) => 'n_' + n), NR_SNOP_RYBY = SNOPY.findIndex((s) => s.cel === 'ryba');
