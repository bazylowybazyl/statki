// MEBLE ULICY PRÓBNEJ DZIELNICY: latarnie, ławki, rabaty, wiaty i sygnalizatory z pliku buildera `tn-bo-ulica`, tym samym materiałem co domy. Trzy poziomy szczegółu, każdy jednym rysunkiem.
// Sztuk jest kilkadziesiąt tysięcy, więc kadr i odległość sprawdza się najpierw na polach 64 m, a dopiero w bliskich polach na sztukę.
import { DLUGOSC_REKORDU as R, scalModele, utworzRysunek } from './modele.js';

const POLE = 64, { sqrt, max, min, cos, sin, floor } = Math;
/** Do ilu metrów stoi mebel na metr swojej wielkości i od ilu metrów bierze lżejszy model. */
export const MEBLE = Object.freeze({ zasieg: 150, najdalej: 1300, blisko: 14, srednio: 75, naraz: Object.freeze([700, 5000, 22000]) });

/** `propy` — lista z układu, `zestaw` — `wczytajMebleUlicy`. */
export function utworzMeble({ propy, zestaw, M }) {
  const poziomy = [0, 1, 2].map((k) => scalModele([...zestaw.modele].map(([nazwa, m]) => ({ nazwa, geo: m.poziomy[k] })))), L = poziomy.map((S, k) => utworzRysunek(S, MEBLE.naraz[k], M.mebel, M.szyby, 'Próbna dzielnica: meble ' + k)), rodziny = new Map(); for (const [nazwa, { opis }] of zestaw.modele) { if (!rodziny.has(opis.rodzina)) rodziny.set(opis.rodzina, []); rodziny.get(opis.rodzina).push({ nazwa, opis }); }
  const wybrane = []; for (const p of propy) { const t = rodziny.get(p.rodzina); if (!t || p.skala === 0) continue; const m = t.find((q) => q.opis.wariant === (p.wariant || 1)) ?? t[0]; wybrane.push({ p, m, pole: ((p.poziom ?? -2) + 2) * 1048576 + (floor(p.y / POLE) + 512) * 1024 + floor(p.x / POLE) + 512 }); }
  wybrane.sort((a, b) => a.pole - b.pole); const n = wybrane.length, staly = new Float32Array(R * n), nr = new Uint8Array(n), dal = new Float32Array(n), pola = [];
  wybrane.forEach(({ p, m, pole }, i) => {
    const a = (p.kat || 0) + Math.PI / 2, s = m.opis.promien ? p.skala || 1 : 1, wys = m.opis.wysokosc ?? 1; staly.set([p.x, p.y, cos(a) * s, sin(a) * s, p.ziarno || 0, 0, 0, p.z || 0, 0, 0, 0, 3], R * i); nr[i] = L[0].nr.get(m.nazwa); dal[i] = min(MEBLE.najdalej, MEBLE.zasieg * max(2 * (m.opis.rzut?.r ?? .5), wys, .6));
    let q = pola[pola.length - 1]; if (!q || q.pole !== pole) pola.push(q = { pole, od: i, ile: 0, x: 0, y: 0, dal: 0, z: p.z || 0 }); q.ile++; q.x += p.x; q.y += p.y; q.dal = max(q.dal, dal[i]);
  });
  const np = pola.length, P = new Float32Array(4 * np), od = new Uint32Array(np), ile = new Uint32Array(np); pola.forEach((q, i) => { P.set([(floor(q.pole % 1024) - 512 + .5) * POLE, (floor(q.pole % 1048576 / 1024) - 512 + .5) * POLE, q.dal, q.z + 2], 4 * i); od[i] = q.od; ile[i] = q.ile; });
  const kto = [new Uint32Array(MEBLE.naraz[0]), new Uint32Array(MEBLE.naraz[1]), new Uint32Array(MEBLE.naraz[2])], stan = { sztuk: n, naraz: [0, 0, 0], obciete: 0 }, ile3 = new Uint32Array(3);
  /** `E` — oko i kierunek w osiach dzielnicy (`obraz.js`), `sn`, `cs` — kąt stożka kadru, `q` — skala zasięgu z pola widzenia. */
  function ustaw(E, sn, cs, q, widac) {
    ile3.fill(0); for (const r of L) r.zacznij();
    if (widac) for (let i = 0; i < np; i++) {
      const x = P[4 * i] - E.x, y = P[4 * i + 1] - E.y, z = P[4 * i + 3] - E.z, d2 = x * x + y * y + z * z, d = sqrt(d2), r = POLE * .75; if (d - r > P[4 * i + 2] * q) continue; if (d > r) { const wz = x * E.fx + y * E.fy + z * E.fz; if (sqrt(max(0, d2 - wz * wz)) * cs - wz * sn > r) continue; }
      for (let j = od[i], e = od[i] + ile[i]; j < e; j++) { const o = R * j, a = staly[o] - E.x, b = staly[o + 1] - E.y, w = sqrt(a * a + b * b + z * z); if (w > dal[j] * q) continue; const l = w < MEBLE.blisko * q ? 0 : w < MEBLE.srednio * q ? 1 : 2, k = ile3[l]; if (k >= MEBLE.naraz[l]) { stan.obciete++; continue; } kto[l][k] = j; ile3[l]++; L[l].licznik[nr[j]]++; }
    }
    for (let l = 0; l < 3; l++) { const r = L[l], K = kto[l], D = r.dane; r.rozloz(); for (let k = 0; k < ile3[l]; k++) { const j = K[k], m = r.miejsce(nr[j]), o = R * j; for (let v = 0; v < R; v++) D[m + v] = staly[o + v]; } r.koniec(true); stan.naraz[l] = ile3[l]; }
  }
  return { siatki: L.flatMap((r) => r.siatki), ustaw, stan, bajty: poziomy.reduce((s, q) => s + q.bajty, 0) + staly.byteLength, wspolne: poziomy.flatMap((S) => [...Object.values(S.atrybuty), S.indeks]) };
}
