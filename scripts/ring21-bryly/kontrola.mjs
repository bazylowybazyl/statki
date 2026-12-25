// KONTROLA POLA: promienie z osi przejść do pierwszego trójkąta (i dalej, z odbiciami w zakamarki) oraz obrys okrętu prowadzony po drodze lotu.
// Czyste liczby, bez asercji: używa ich `tests/ring21Bryly.test.mjs` i ręczne próby.

export function losowe(z = 1) { let s = z >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x297a2d39 >>> 0; let t = s ^ (s >>> 12); t = Math.imul(t, 0x297a2d39); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; }; }

/**
 * `K` — pole (odstep), `T` — wynik `okolica` od łuku `s0`, `zrodla(los)` → [x, bok, z] w wolnej przestrzeni przejścia (x od `s0`).
 * → { n, zawyza, zjawa, sciany, zgodne, … }: `zawyza` — najwięcej metrów ponad prawdę, `zjawa` — jak daleko od prawdziwej ściany pole mówi „bryła”,
 * `sciany` — wartości pola na samych ścianach, `zgodne` — cosinus między normalną trafionego trójkąta a normalną pola. Listy `*Gdzie` pokazują najgorsze miejsca.
 */
export function promienie(K, T, s0, zrodla, ile, { ziarno = 7, odbic = 3, zasieg = 6000, wOknie = () => true } = {}) {
  const los = losowe(ziarno), B = T.bvh, out = { n: [0, 0, 0], rodzaj: 0 }, w = { n: 0, trafien: 0, zawyza: 0, zjawa: 0, zawyzenia: [], zjawy: [], sciany: [], zgodne: [], zawyzaGdzie: [], zjawaGdzie: [] };
  const zapisz = (lista, v, p) => { if (lista.length < 8 || v > lista[lista.length - 1][0]) { lista.push([v, ...p.map((q) => Math.round(q))]); lista.sort((a, b) => b[0] - a[0]); lista.length = Math.min(8, lista.length); } };
  for (let i = 0; i < ile; i++) {
    let [x, y, z] = zrodla(los);
    for (let o = 0; o <= odbic; o++) {
      let dx, dy, dz, l; do { dx = 2 * los() - 1; dy = 2 * los() - 1; dz = 2 * los() - 1; l = dx * dx + dy * dy + dz * dz; } while (l > 1 || l < .01); l = Math.sqrt(l); dx /= l; dy /= l; dz /= l;
      const t = B.promien(x, y, z, dx, dy, dz, zasieg), trafil = t < zasieg - 1;
      for (const f of [los() * t, Math.max(0, t - 4 - 40 * los()), t]) {
        const p = [x + dx * f, y + dy * f, z + dz * f]; if (!wOknie(p[0], p[1], p[2])) continue; const D = B.odleglosc(p[0], p[1], p[2], 460), d = K.odstep(s0 + p[0], p[1], p[2], out); w.n++;
        if (f === t && trafil) { w.sciany.push(d); w.zgodne.push(-(out.n[0] * dx + out.n[1] * dy + out.n[2] * dz) > 0 ? zgodnosc(B, p, dx, dy, dz, out.n) : -1); }
        const e = d - Math.min(400, D); w.zawyzenia.push(e); if (e > w.zawyza) w.zawyza = e; zapisz(w.zawyzaGdzie, e, p); if (d < 0) { w.zjawy.push(D); if (D > w.zjawa) w.zjawa = D; zapisz(w.zjawaGdzie, D, p); }
      }
      if (!trafil) break; w.trafien++; const g = Math.max(0, t - Math.min(t * .5, 30)); x += dx * g; y += dy * g; z += dz * g;
    }
  }
  for (const k of ['zawyzenia', 'zjawy', 'sciany', 'zgodne']) w[k].sort((a, b) => a - b);
  return w;
}
/** Cosinus między normalną trafionego trójkąta (zwróconą ku lecącemu) a normalną pola. */
function zgodnosc(B, p, dx, dy, dz, n) {
  B.odleglosc(p[0], p[1], p[2], 5); if (B.nr < 0) return 1; const T = B.t, o = 9 * B.nr, ax = T[o + 3] - T[o], ay = T[o + 4] - T[o + 1], az = T[o + 5] - T[o + 2], bx = T[o + 6] - T[o], by = T[o + 7] - T[o + 1], bz = T[o + 8] - T[o + 2];
  let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.sqrt(x * x + y * y + z * z) * (x * dx + y * dy + z * dz > 0 ? -1 : 1) || 1; x /= l; y /= l; z /= l; return x * n[0] + y * n[1] + z * n[2];
}
/** Kwantyl posortowanej listy. */
export const kwantyl = (l, q) => (l.length ? l[Math.min(l.length - 1, Math.floor(q * l.length))] : 0);
export const opis = (w) => `prób ${w.n}, trafień ${w.trafien}; zawyża: 99% ≤ ${kwantyl(w.zawyzenia, .99).toFixed(1)}, 99,9% ≤ ${kwantyl(w.zawyzenia, .999).toFixed(1)}, maks ${w.zawyza.toFixed(1)}; na ścianie: 1% ${kwantyl(w.sciany, .01).toFixed(1)}, środek ${kwantyl(w.sciany, .5).toFixed(1)}, 99% ${kwantyl(w.sciany, .99).toFixed(1)}; bryła w wolnym miejscu (${w.zjawy.length}): 99% ≤ ${kwantyl(w.zjawy, .99).toFixed(1)}, maks ${w.zjawa.toFixed(1)} m od ściany; normalna odchylona najwyżej o 30° na ${(100 * w.zgodne.filter((c) => c > .866).length / Math.max(1, w.zgodne.length)).toFixed(0)}% trafień, przeciwna na ${(100 * w.zgodne.filter((c) => c < 0).length / Math.max(1, w.zgodne.length)).toFixed(1)}%`;

/** Punkty poszycia okrętu z mapy wysokości modelu (góra i dół co `co` kratek) względem początku modelu: Float64Array × 3. */
export function obrysOkretu(d, co = 6) {
  const M = d.mapa, w = []; for (let j = 0; j < M.H; j++) for (let i = 0; i < M.W; i++) {
    const c = j * M.W + i; if (!(M.top[c] > M.bot[c])) continue; const brzeg = i === 0 || j === 0 || i === M.W - 1 || j === M.H - 1 || !(M.top[c - 1] > M.bot[c - 1]) || !(M.top[c + 1] > M.bot[c + 1]) || !(M.top[c - M.W] > M.bot[c - M.W]) || !(M.top[c + M.W] > M.bot[c + M.W]);
    if (!(i % co === 0 && j % co === 0) && !(brzeg && (i + j) % co === 0)) continue; const x = M.x0 + (i + .5) * M.cell, y = M.y0 + (j + .5) * M.cell; w.push(x, y, M.top[c], x, y, M.bot[c]);
  }
  return Float64Array.from(w);
}
/** Najmniejszy prześwit okrętu z początkiem modelu w (luk, bok, z) i dziobem pod kątem `kurs` od kierunku lotu (dodatni w lewo, ku kosmosowi). */
export function przeswit(K, P, luk, bok, z, kurs, naj = Infinity) {
  const c = Math.cos(kurs), s = Math.sin(kurs); let m = naj, gdzie = null;
  for (let i = 0; i < P.length; i += 3) { const x = luk + P[i] * c - P[i + 1] * s, y = bok + P[i] * s + P[i + 1] * c, d = K.odstep(x, y, z + P[i + 2], null); if (d < m) { m = d; gdzie = [x, y, z + P[i + 2]]; } }
  return { d: m, gdzie };
}
