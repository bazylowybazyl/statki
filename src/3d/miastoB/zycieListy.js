// PALMA NOVA: LISTY MAŁEJ ARCHITEKTURY (czyste: bez three i DOM). Czterdzieści tysięcy latarni, donic, palm i ławek leży w oczkach 320 m, więc przebudowa
// ogląda tylko oczka w zasięgu i w kadrze. Rekordy, lista i pasy progów są takie same jak w zestawie (`zestawListy.js`), bo rysuje je ten sam materiał.
// Na końcu bufora są miejsca ruchome: pojazdy, które wybiera `ruch` (`zielen.js`).
import { BITY_NUMERU, PAS, REKORD } from './zestawListy.js';

export const OCZKO_ZYCIA = 320, SKOK_ZYCIA = 14, OBROT_ZYCIA = .055;
const ZAPAS = SKOK_ZYCIA * 1.25 + 3, ZAPAS_KATA = OBROT_ZYCIA * 1.3 + .01, RAD = Math.PI / 180;

/** `miejsca` — Map id → [x, g, h, kąt °, skala, ruch?], `ruchomych` — ile miejsc na pojazdy. → egzemplarze posortowane po oczkach. */
export function ustawZycie(modele, miejsca, uklad, ruchomych) {
  const nr = new Map(modele.map((m, i) => [m.id, i])), W = [], wy = { x: 0, y: 0, z: 0, kat: 0 };
  for (const [id, T] of miejsca) { const m = nr.get(id); if (m === undefined) continue; for (const t of T) { uklad.rama(t[0], t[1], t[2], wy); W.push([wy.x, wy.y, wy.z, wy.kat - t[3] * RAD, t[4] ?? 1, m, t[5] ?? 0]); } }
  const klucz = (w) => (Math.floor(w[1] / OCZKO_ZYCIA) + 2048) * 4096 + Math.floor(w[0] / OCZKO_ZYCIA) + 2048; for (const w of W) w.push(klucz(w)); W.sort((a, b) => a[7] - b[7] || a[5] - b[5]);
  const n = W.length + ruchomych, E = { n, stale: W.length, ruchomych, dane: new Float32Array(n * 16), poz: new Float32Array(n * 3), r: new Float32Array(n), skala: new Float32Array(n), model: new Uint16Array(n).fill(65535), oczka: [] };
  W.forEach((w, i) => { const D = E.dane, o = i * 16, m = modele[w[5]]; D[o] = w[0]; D[o + 1] = w[1]; D[o + 2] = w[2]; D[o + 3] = w[5]; D[o + 6] = Math.sin(w[3] / 2); D[o + 7] = Math.cos(w[3] / 2); D[o + 8] = D[o + 9] = D[o + 10] = w[4]; D[o + 15] = w[6]; srodek(E, i, m, w[3]); });
  for (let i = 0; i < W.length;) { let j = i, x = 0, y = 0, z0 = 1e9, z1 = -1e9, r = 0, kon = 0; while (j < W.length && W[j][7] === W[i][7]) { const w = W[j]; z0 = Math.min(z0, w[2]); z1 = Math.max(z1, w[2] + 20); kon = Math.max(kon, modele[w[5]].progi[2] * w[4]); j++; } x = (Math.floor(W[i][0] / OCZKO_ZYCIA) + .5) * OCZKO_ZYCIA; y = (Math.floor(W[i][1] / OCZKO_ZYCIA) + .5) * OCZKO_ZYCIA; r = Math.sqrt(OCZKO_ZYCIA * OCZKO_ZYCIA / 2 + (z1 - z0) * (z1 - z0) / 4) + 12; E.oczka.push([i, j, x, y, (z0 + z1) / 2, r, kon]); i = j; }
  E.oczka = Float64Array.from(E.oczka.flat()); return E;
}
/** Środek kuli egzemplarza po obrocie wokół pionu. */
export function srodek(E, i, m, kat) { const c = Math.cos(kat), s = Math.sin(kat), q = E.dane[i * 16 + 8], [x, y, z] = m.srodek; E.poz[i * 3] = E.dane[i * 16] + (x * c - y * s) * q; E.poz[i * 3 + 1] = E.dane[i * 16 + 1] + (x * s + y * c) * q; E.poz[i * 3 + 2] = E.dane[i * 16 + 2] + z * q; E.r[i] = m.r * q; E.skala[i] = q; E.model[i] = E.dane[i * 16 + 3]; }

/** `cien(i, odległość)` — wołane dla rzeczy bliższych niż `zasiegCienia`: buduje listę plam na ziemi. */
export function utworzListyZycia(modele, E, { najwiecej = 9000, zasiegCienia = 420, cien = null } = {}) {
  const M = modele.length, ile = M * 3, rekordy = new Uint32Array(ile * REKORD * 2), lista = new Uint32Array(najwiecej), licz = new Uint32Array(ile * 2), odl0 = new Float64Array(ile * 2), kto = new Uint32Array(najwiecej), jak = new Uint8Array(najwiecej), progi = new Float64Array(M * 3);
  modele.forEach((m, nr) => { progi.set(m.progi, nr * 3); for (let p = 0; p < 3; p++) for (const z of [0, 1]) { const o = ((nr * 3 + p) + z * ile) * REKORD, g = m.poziomy[p]; rekordy[o] = g.ile; rekordy[o + 2] = g.od; rekordy[o + 3] = g.baza; } });
  const L = { rekordy, lista, pelne: [], zProgiem: [], ileListy: 0, trojkaty: 0, egzemplarze: 0, brak: 0, przebudowy: 0 }; let widac = 0; const wgOdleglosci = (a, b) => (odl0[a] < odl0[b] ? -1 : 1);
  function egzemplarz(i, oko, f, tg, sek, skala) {
    const a = i * 3, dx = E.poz[a] - oko.x, dy = E.poz[a + 1] - oko.y, dz = E.poz[a + 2] - oko.z, r = E.r[i] + ZAPAS, g = dx * f[0] + dy * f[1] + dz * f[2]; if (g < -r) return; const d2 = dx * dx + dy * dy + dz * dz, m = E.model[i]; if (m === 65535) return; const q = E.skala[i] * skala, k = progi[m * 3 + 2] * q, dm = k * (1 + PAS) + ZAPAS + E.r[i]; if (d2 > dm * dm) return; if (Math.sqrt(Math.max(0, d2 - g * g)) - r * sek > Math.max(0, g) * tg) return;
    const d = Math.max(0, Math.sqrt(d2) - E.r[i]), m1 = progi[m * 3] * q, m2 = progi[m * 3 + 1] * q; let w = 0; if (d < m1 * (1 + PAS) + ZAPAS) w |= 1; if (d > m1 * (1 - PAS) - ZAPAS && d < m2 * (1 + PAS) + ZAPAS) w |= 2; if (d > m2 * (1 - PAS) - ZAPAS) w |= 4; if (!((w === 1 || w === 2 || w === 4) && !(w === 4 && d > k * (1 - PAS) - ZAPAS))) w <<= 3;
    if (widac >= kto.length) { L.brak++; return; } kto[widac] = i; jak[widac++] = w; if (cien && d < zasiegCienia) cien(i, d); for (let p = 0; p < 3; p++) for (let z = 0; z < 2; z++) if (w & 1 << p + z * 3) { const nr = m * 3 + p + z * ile; licz[nr]++; if (d < odl0[nr]) odl0[nr] = d; L.trojkaty += modele[m].poziomy[p].ile / 3; }
  }
  function przebuduj(oko, widok, skala, ruchomych) {
    licz.fill(0); odl0.fill(1e12); widac = 0; L.brak = L.trojkaty = 0; L.przebudowy++; const f = widok.przod, tg = Math.tan(Math.min(1.5, Math.atan(Math.tan(widok.fov * Math.PI / 360) * Math.sqrt(1 + widok.aspect * widok.aspect)) + ZAPAS_KATA)), sek = Math.sqrt(1 + tg * tg), O = E.oczka;
    for (let o = 0; o < O.length; o += 7) { const dx = O[o + 2] - oko.x, dy = O[o + 3] - oko.y, dz = O[o + 4] - oko.z, r = O[o + 5], z = O[o + 6] * skala * (1 + PAS) + ZAPAS + r, d2 = dx * dx + dy * dy + dz * dz; if (d2 > z * z) continue; const g = dx * f[0] + dy * f[1] + dz * f[2]; if (g < -r || Math.sqrt(Math.max(0, d2 - g * g)) - r * sek > Math.max(0, g) * tg) continue; for (let i = O[o]; i < O[o + 1]; i++) egzemplarz(i, oko, f, tg, sek, skala); }
    for (let i = E.stale; i < E.stale + ruchomych; i++) egzemplarz(i, oko, f, tg, sek, skala);
    let o = 0; L.pelne.length = L.zProgiem.length = 0; for (let nr = 0; nr < ile * 2; nr++) { const b = nr * REKORD, c = Math.min(licz[nr], Math.max(0, lista.length - o)); rekordy[b + 1] = c; rekordy[b + 4] = o; if (c) (nr < ile ? L.pelne : L.zProgiem).push(nr); o += c; licz[nr] = rekordy[b + 4]; } L.ileListy = o;
    for (let e = 0; e < widac; e++) { const i = kto[e], w = jak[e], m = E.model[i]; for (let p = 0; p < 3; p++) for (let z = 0; z < 2; z++) if (w & 1 << p + z * 3) { const nr = m * 3 + p + z * ile, k = licz[nr]++; if (k < rekordy[nr * REKORD + 4] + rekordy[nr * REKORD + 1]) lista[k] = i | p << BITY_NUMERU; } }
    L.pelne.sort(wgOdleglosci); L.zProgiem.sort(wgOdleglosci); for (let i = 0; i < L.pelne.length; i++) L.pelne[i] *= REKORD * 4; for (let i = 0; i < L.zProgiem.length; i++) L.zProgiem[i] *= REKORD * 4; L.egzemplarze = widac;
  }
  return { L, przebuduj };
}
