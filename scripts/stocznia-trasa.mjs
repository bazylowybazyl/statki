#!/usr/bin/env node
// DROGA ZE STOCZNI DO MIASTA WOJSKOWEGO: czy okręt mieści się w każdym miejscu, policzone na prawdziwym kadłubie i prawdziwym polu ścian (to samo, z którym zderza się w grze).
//   node scripts/stocznia-trasa.mjs [custos,hasta,supercapital-tn,olimp-mars,augusta-tn]
// Trzy części: gniazdo → basen → brama → kanał (po złotej linii, małe okręty), kanał → krawędź → wylot alei (z przechyłem, jaki nadaje okrętowi pion ringu) i aleja → plac.
// W alei wynikiem są wysokości środka okrętu nad zerem lądu, na których kadłub ma `LUZ` metrów do najbliższej ściany.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STOCZNIA_W } from '../src/game/ringSzeroki/stocznia.js';
import { S_WOJSKA } from '../src/game/ringSzeroki/doki.js';
import { OSIE, TOR_Z } from '../src/game/ringSzeroki/miastoWojsko.js';
import { DOL, GORA, LICO } from '../src/game/ringSzeroki/wymiary.js';

export const LUZ = 60;
/** Oś drogi gracza w osiach stoczni [x, b] od gniazda N1 po krawędź ringu nad wylotem alei (`droga()` w `miary.py`, łuk o promieniu 4 km). */
export function zlotaLinia(krok = 60) {
  const P = STOCZNIA_W.pirs, R = 4000, xz = 3500, t = R * Math.tan(Math.PI / 8), w = [], linia = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < l; s += krok) w.push([a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l, Math.atan2(b[1] - a[1], b[0] - a[0])]); };
  linia([P.postoj, P.b], [xz - t, P.b]); for (let k = 0; k < Math.PI / 4; k += krok / R) w.push([xz - t + R * Math.sin(k), P.b - R + R * Math.cos(k), -k]); const c = Math.SQRT1_2; linia([xz + t * c, P.b - t * c], [xz + P.b + 7200, -7200]); return w;
}
/**
 * Autopilot prób: klawisze gracza, które prowadzą okręt złotą linią. Czysta i bez odwołań na zewnątrz, bo narzędzie gry wysyła jej źródło na stronę (`ring-teren.mjs`, polecenie `odlot`).
 * `q` — { x, b, z, psi, vx, vb, vz, omega } w osiach stoczni (psi od +x, w lewo dodatnie), `L` — `zlotaLinia()`, `v` — prędkość [m/s], `kres` — b, przy którym ma stanąć (koniec poniżej 40 m/s: przytrzymane S włącza potem wsteczny). → { klawisze, koniec, odLinii }
 */
export function steryZlotej(q, L, v, kres = 0) {
  let n = 0, naj = Infinity; for (let i = 0; i < L.length; i++) { const d = (L[i][0] - q.x) ** 2 + (L[i][1] - q.b) ** 2; if (d < naj) { naj = d; n = i; } }
  const c = Math.cos(q.psi), s = Math.sin(q.psi), pr = Math.hypot(q.vx, q.vb), doCelu = q.b - kres, stop = doCelu < pr * pr / 260 + 40, przed = Math.max(160, pr * 1.1); let m = n, dr = 0; while (m + 1 < L.length && dr < przed) { dr += Math.hypot(L[m + 1][0] - L[m][0], L[m + 1][1] - L[m][1]); m++; }
  const dx = L[m][0] - q.x, db = L[m][1] - q.b, l = Math.hypot(dx, db) || 1, kurs = Math.atan2(db, dx) - q.psi, blad = Math.atan2(Math.sin(kurs), Math.cos(kurs)) - q.omega * .3, vFwd = q.vx * c + q.vb * s, vBok = -q.vx * s + q.vb * c, chceBok = (-dx * s + db * c) / l * pr, k = [];
  if (blad > .012) k.push('KeyA'); else if (blad < -.012) k.push('KeyD'); if (chceBok - vBok > 14) k.push('KeyQ'); else if (chceBok - vBok < -14) k.push('KeyE'); if (stop || vFwd > v + 20) k.push('KeyS'); else if (!stop && vFwd < v) k.push('KeyW');
  if (q.z + q.vz * .5 > 6) k.push('KeyF'); else if (q.z + q.vz * .5 < -6) k.push('KeyR');
  return { klawisze: k, koniec: stop && (pr < 40 || vFwd < 30), odLinii: Math.sqrt(naj) };
}
/** Pion ringu w miejscu z: 0 — górna krawędź, 1 — ku Ziemi (`horyzontRingu`). */
export const pionLadu = (z) => (z >= GORA ? 0 : z < DOL + 2000 ? 1 : Math.min(1, (GORA - z) / 14000));

/** Pomiar jednego okrętu. `W` — `{ sc, w, naRingu }` ze sceny testowej przy ringu. */
export function pomiar({ sc, w, naRingu }) {
  const g = sc.gracz, pozy = sc.ring.pozy, c = pozy.cialo(g), Z = new Float64Array(12), com = g.d.com;
  /** Okręt ze środkiem modelu w (luk, bok, z), dziobem wzdłuż `f`, górą ku `u` (osie: wzdłuż obwodu, ku kosmosowi, w górę) → prześwit [m]. */
  const przeswit = (luk, bok, z, f, u) => {
    const p = naRingu(w, luk, bok, z), a = naRingu(w, luk + 1, bok, z), b = naRingu(w, luk, bok + 1, z), T = [a.x - p.x, a.y - p.y], B = [b.x - p.x, b.y - p.y], lt = Math.hypot(...T); T[0] /= lt; T[1] /= lt; const sw = (v) => [T[0] * v[0] + B[0] * v[1], T[1] * v[0] + B[1] * v[1], v[2]], X = sw(f), G = sw(u), Y = [G[1] * X[2] - G[2] * X[1], G[2] * X[0] - G[0] * X[2], G[0] * X[1] - G[1] * X[0]], R = [X[0], Y[0], G[0], X[1], Y[1], G[1], X[2], Y[2], G[2]];
    for (let i = 0; i < 3; i++) Z[i] = [p.x, p.y, p.z][i] + R[3 * i] * com[0] + R[3 * i + 1] * com[1] + R[3 * i + 2] * com[2]; for (let i = 0; i < 9; i++) Z[3 + i] = R[i]; return pozy.przeswit(g, c, Z, 390);
  };
  return {
    przeswit,
    /** Droga po złotej linii na wysokości `z`: [{ x, b, d }], d — prześwit. */
    zloto: (z = 0, krok = 60) => zlotaLinia(krok).map(([x, b, k]) => ({ x, b, d: przeswit(STOCZNIA_W.s + x, b, z, [Math.cos(k), Math.sin(k), 0], [0, 0, 1]) })),
    /** Nad aleją w poprzek ringu, dziobem od portu ku placowi, w miejscu `z`, `h` metrów nad zerem lądu. */
    aleja(z, h) {
      const x = OSIE.aleja(z), dx = (OSIE.aleja(z - 200) - OSIE.aleja(z + 200)) / 400, t = pionLadu(z) * Math.PI / 2, u = [0, -Math.sin(t), Math.cos(t)], f0 = [dx, -Math.cos(t), -Math.sin(t)], l = Math.hypot(...f0); return przeswit(S_WOJSKA + x, LICO - h, z, f0.map((v) => v / l), u.map((v) => v));
    },
    /** Wysokości nad lądem, na których okręt mieści się w miejscu `z`: [[od, do], …] co `co` metrów. */
    wysokosci(z, co = 100, od = 100, doo = 7000) { const w = []; let a = -1; for (let h = od; h <= doo + co; h += co) { const ok = h <= doo && this.aleja(z, h) >= LUZ; if (ok && a < 0) a = h; if (!ok && a >= 0) { w.push([a, h - co]); a = -1; } } return w; }
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { ring, scenaPrzyRingu, naRingu } = await import('../tests/helpers/ringGry.mjs'); await import('../tests/helpers/ladRingu.mjs');
  const w = ring('Ziemia', { przerwa: true }), min = (L, f) => L.reduce((a, q) => (f(q) < f(a) ? q : a));
  for (const okret of (process.argv[2] ?? 'custos,hasta,atlas,supercapital-tn,olimp-mars,augusta-tn').split(',')) {
    const sc = await scenaPrzyRingu(okret, w), M = pomiar({ sc, w, naRingu }), ob = sc.gracz.d.obrys, A = []; sc.ring.pole.zabudowa?.zMapaLadu?.();
    console.log(`\n${okret}: ${(ob.x1 - ob.x0).toFixed(0)} × ${(ob.y1 - ob.y0).toFixed(0)} × ${(ob.z1 - ob.z0).toFixed(0)} m`);
    for (const z of [0, 300, 700, 1200, 2000]) { const L = M.zloto(z), cz = [['gniazdo i basen', L.filter((q) => q.x < 4600)], ['brama do kanału', L.filter((q) => q.x >= 4600 && q.b > 1500)], ['kanał i krawędź', L.filter((q) => q.b <= 1500)]]; console.log(`  złotą linią na z = ${z}: ` + cz.map(([n, l]) => { const q = min(l, (v) => v.d); return `${n} ${q.d.toFixed(0)} m (x ${q.x.toFixed(0)}, b ${q.b.toFixed(0)})`; }).join('; ')); }
    // aleja: pion okrętu przechyla się ku Ziemi dopiero od −4,3 do −18,3 km, więc na wjeździe rufa zwisa nad lądem i trzeba lecieć wyżej
    for (let z = -5000; z >= TOR_Z; z -= z > -19000 ? 1000 : z > -68000 ? 2500 : 500) A.push([z, M.wysokosci(z)]); const pasy = (L) => L.map(([p, q]) => (p === q ? p : `${p}–${q}`)).join(', ') || 'nigdzie';
    const stale = (L) => { const w = []; let p = -1; for (let h = 100; h <= 7100; h += 100) { const ok = h <= 7000 && L.every(([, P]) => P.some(([a, b]) => h >= a && h <= b)); if (ok && p < 0) p = h; if (!ok && p >= 0) { w.push([p, h - 100]); p = -1; } } return w; };
    const wjazd = A.filter(([z]) => z > -18400), dalej = A.filter(([z]) => z <= -18400); console.log(`  jedną wysokością nad lądem [m]: wjazd w aleję ${pasy(stale(wjazd))}; aleja aż po plac ${pasy(stale(dalej))}`);
    console.log('  wysokości [km w poprzek: m]: ' + A.map(([z, P]) => `${(z / 1000).toFixed(1)}: ${pasy(P)}`).join('; '));
  }
}
