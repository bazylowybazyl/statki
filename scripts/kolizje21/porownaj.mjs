// POLE A OBRAZ, w obie strony: czy w to, co widać, okręt uderzy, i czy nie uderzy w nic, czego nie widać. Wspólne dla testów i `scripts/kolizje21-sprawdz.mjs`.
import { Drzewo } from './pieczenie.mjs';

const kwantyl = (w, q) => (w.length ? w[Math.min(w.length - 1, Math.floor(q * w.length))] : 0), okr = (v) => +v.toFixed(1);
export function losowe(z = 12345) { return () => { z = (Math.imul(z, 1103515245) + 12345) & 0x7fffffff; return z / 0x7fffffff; }; }

/**
 * `odstep(luk, bok, z)` — pole; `t` — trójkąty obrazu × 9 [luk, bok, z]; `srodek`, `r` — gdzie patrzymy; `nazwy` — nazwa partii na trójkąt.
 * → { zawyza: { o ile metrów pole przesadza w wolnym miejscu }, widac: { n, ponad2, ponad5, najgorzej, gdzie }, niewidac: { n, ponad12, ponad20, najgorzej, gdzie } }
 */
export function porownaj({ odstep, t, nazwy = null, srodek, r, los = losowe(), probek = 4000, promieni = 3000, wolnoOd = 25, pomin = null }) {
  const n = t.length / 9, wRe = (x, y, z) => (x - srodek[0]) ** 2 + (y - srodek[1]) ** 2 + (z - srodek[2]) ** 2 < r * r, pola = new Float64Array(n); let suma = 0;
  // ── próbki na powierzchni obrazu, proporcjonalnie do pola trójkąta ──
  for (let i = 0; i < n; i++) { const o = i * 9, a = t[o + 3] - t[o], b = t[o + 4] - t[o + 1], c = t[o + 5] - t[o + 2], d = t[o + 6] - t[o], e = t[o + 7] - t[o + 1], f = t[o + 8] - t[o + 2]; suma += Math.hypot(b * f - c * e, c * d - a * f, a * e - b * d); pola[i] = suma; }
  const wid = [], zle = new Map(); let gdzieW = null;
  for (let q = 0, prob = 0; q < probek && prob < 60 * probek && n; prob++) {
    const w = los() * suma; let a = 0, b = n - 1; while (a < b) { const m = (a + b) >> 1; if (pola[m] < w) a = m + 1; else b = m; }
    let u = los(), v = los(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const o = a * 9, p = [0, 1, 2].map((k) => t[o + k] + (t[o + 3 + k] - t[o + k]) * u + (t[o + 6 + k] - t[o + k]) * v); if (!wRe(...p) || pomin?.(...p)) continue;
    q++; const d = odstep(...p); wid.push(d); if (d > 2 && nazwy) zle.set(nazwy[a], (zle.get(nazwy[a]) ?? 0) + 1); if (!gdzieW || d > gdzieW.d) gdzieW = { d: okr(d), p: p.map(Math.round), co: nazwy?.[a] };
  }
  // ── promienie z wolnego miejsca aż do ściany pola: przy niej musi być coś widać ──
  const T = new Drzewo(t.map((v, i) => v - srodek[i % 3]), Uint32Array.from({ length: n * 3 }, (_, i) => i)), nie = []; let gdzieN = null;
  for (let q = 0, prob = 0; q < promieni && prob < 40 * promieni; prob++) {
    const p = [0, 1, 2].map((k) => srodek[k] + (2 * los() - 1) * r); if (!wRe(...p) || odstep(...p) < wolnoOd) continue;
    const a = los() * 2 * Math.PI, z = 2 * los() - 1, w = Math.sqrt(1 - z * z), k = [w * Math.cos(a), w * Math.sin(a), z]; let ok = false;
    for (let i = 0; i < 400; i++) { const d = odstep(...p); if (d < .5) { ok = true; break; } const dr = Math.max(.4, d * .9); for (let j = 0; j < 3; j++) p[j] += k[j] * dr; if (!wRe(...p)) break; }
    if (!ok || pomin?.(...p)) continue; q++; const d = Math.sqrt(T.blisko(p[0] - srodek[0], p[1] - srodek[1], p[2] - srodek[2], 1e8)); nie.push(d); if (!gdzieN || d > gdzieN.d) gdzieN = { d: okr(d), p: p.map(Math.round) };
  }
  // ── zawyżenie: rdzeń ufa, że pole nie mówi „dalej”, niż jest naprawdę ──
  const zaw = []; let gdzieZ = null;
  for (let q = 0, prob = 0; q < promieni && prob < 20 * promieni; prob++) { const p = [0, 1, 2].map((k) => srodek[k] + (2 * los() - 1) * r * .95), d = odstep(...p); if (d < 0 || !wRe(...p)) continue; const b = Math.sqrt(T.blisko(p[0] - srodek[0], p[1] - srodek[1], p[2] - srodek[2], 1.7e5)); if (b > 400) continue; q++; zaw.push(d - b); if (!gdzieZ || d - b > gdzieZ.o) gdzieZ = { o: okr(d - b), d: okr(d), p: p.map(Math.round) }; }
  zaw.sort((a, b) => a - b);
  wid.sort((a, b) => a - b); nie.sort((a, b) => a - b); const ile = (w, prog) => w.filter((v) => v > prog).length;
  return { widac: { n: wid.length, ponad2: ile(wid, 2), ponad5: ile(wid, 5), p99: okr(kwantyl(wid, .99)), gdzie: gdzieW, partie: [...zle] }, niewidac: { n: nie.length, ponad12: ile(nie, 12), ponad20: ile(nie, 20), p50: okr(kwantyl(nie, .5)), p99: okr(kwantyl(nie, .99)), gdzie: gdzieN }, zawyza: { n: zaw.length, p50: okr(kwantyl(zaw, .5)), p999: okr(kwantyl(zaw, .999)), najgorzej: gdzieZ } };
}
