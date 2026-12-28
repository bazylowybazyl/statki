// UKŁAD KONSTRUKCJI (czysty): które moduły stoją przy żebrze `i` i na przęśle za nim. Żebro i przęsło mają wspólny początek w osi żebra, x rośnie z ruchem w kanale.
// Przęsła powtarzają się w kilkudziesięciu odmianach, więc układ to szablony: obraz przepisuje je co przęsło bez liczenia i bez alokacji.
import { DOLNA_SCIANA, ILE_PRZESEL, PRZERWY_SCIANY, przerwaSciany, otwartyTor, KOLUMNA, PASY, PODPORY_Z, POLA_PLECOW, bramaPrzesla, wRytmie, zebroKolei } from './konstrukcja.js';
import { dot, il, norm } from './konstrukcjaBufor.js';
import { miejscaGlowic } from './konstrukcjaGenerator.js';
import { odmianaArkady, wyposazenieArkady } from './konstrukcjaMaszyny.js';
import { nazwaPola } from './konstrukcjaModuly.js';
import { KAWALKOW_KLAMRY } from './konstrukcjaSiatki.js';

/** Odmian ustawienia kul na wieżach: kule sąsiednich kolumn patrzą w różne strony. */
export const ODMIAN_WIEZ = 5;
/** Podłoga korony w modelu wieży z portu, oś kuli i działek [m]. */
const PODLOGA = -610, OS_KULI = -330, OS_DZIALKA = -554, OD_DZIALKA = 655;
const mnoz = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const obrotZ = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)], obrotX = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
const obrocony = (q, [x, y, z]) => { const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; };
/** Oś modelu w górę leży wzdłuż boku ringu: korona ku lądowi (−b) i stopa ku kosmosowi (+b). */
const KU_KOSMOSOWI = obrotX(-Math.PI / 2), KU_LADOWI = mnoz([0, 0, 1, 0], KU_KOSMOSOWI);

const bezSciany = (i, przerwy = PRZERWY_SCIANY) => !DOLNA_SCIANA || przerwaSciany(i, przerwy);
const losKolumny = (m) => (Math.imul(m, 2654435761) >>> 16) % ODMIAN_WIEZ;
/** Kwaternion osi [x, y, z] (kolumny). */
const zOsi = (x, y, z) => { const t = x[0] + y[1] + z[2], v = t > 0 ? [y[2] - z[1], z[0] - x[2], x[1] - y[0], 1 + t] : x[0] > y[1] && x[0] > z[2] ? [1 + x[0] - y[1] - z[2], x[1] + y[0], z[0] + x[2], y[2] - z[1]] : y[1] > z[2] ? [x[1] + y[0], 1 + y[1] - x[0] - z[2], y[2] + z[1], z[0] - x[2]] : [z[0] + x[2], y[2] + z[1], 1 + z[2] - x[0] - y[1], x[1] - y[0]], n = Math.hypot(...v); return v.map((q) => q / n); };
/** Głowice tarczy na pasie klamry po stronie x > 0, drugi pas to odbicie. */
const GLOWICE = miejscaGlowic().map((g) => { const z = g.os, x = norm(g.ku.map((v, i) => v - z[i] * dot(g.ku, z))), y = il(z, x); return { ...g, q: zOsi(x, y, z) }; });
/** Numer szablonu przęsła: jednakowe przęsła mają ten sam. */
export function kluczPrzesla(i) {
  const m = i - Math.floor(i / ILE_PRZESEL) * ILE_PRZESEL; return 12800 * (bezSciany(m) && !bezSciany(m + 1) ? 1 : 0) + 400 * ((bezSciany(m) ? 1 : 0) + (bezSciany(m - 1) ? 2 : 0)) + 1600 * ((otwartyTor(m) ? 1 : 0) + (otwartyTor(m) || otwartyTor(m - 1) ? 2 : 0)) + wRytmie(m) + 20 * (zebroKolei(m) ? 1 : 0) + 40 * (bramaPrzesla(m) ? 1 : 0) + 80 * losKolumny(m);
}
/**
 * Moduły przęsła `i` [m]: [{ modul, q (obrót), x, b, z, skala, sz (rozciągnięcie w z), lustro, obrot (wokół własnej osi z [rad/s]) }]. `krok` — długość przęsła [m].
 * Modele wież mają nazwy z zestawu gry z przedrostkiem `tn:`.
 * Ściana kończy się na kolumnie: w stronę przerwy wystaje z niej `koniec`, dalej biegnie płaska `grodz` (przy kolumnach wysoka, pod basenami doków niska), a żebra pleców urywają się przed krawędzią.
 */
export function modulyPrzesla(i, krok, przerwy = PRZERWY_SCIANY, stoi = DOLNA_SCIANA) {
  const w = [], O = [0, 0, 0, 1], d = (modul, x = 0, o = {}) => w.push({ modul, q: O, x, b: 0, z: 0, skala: 1, sz: 1, lustro: 1, obrot: 0, ...o }), k = wRytmie(i), kolej = zebroKolei(i), brama = bramaPrzesla(i), sr = krok / 2, tu = !stoi || przerwaSciany(i, przerwy), przed = !stoi || przerwaSciany(i - 1, przerwy), za = !stoi || przerwaSciany(i + 1, przerwy);
  if (!k) { for (let j = 0; j < KAWALKOW_KLAMRY; j++) { d('klamra' + j); d('klamra' + j, 0, { lustro: -1 }); } d('klamra-srodek'); for (const g of GLOWICE) for (const zn of [1, -1]) d('glowica', zn * g.p[0] * 1000, { b: g.p[1] * 1000, z: g.p[2] * 1000, q: zn > 0 ? g.q : [g.q[0], -g.q[1], -g.q[2], g.q[3]], lustro: zn, skala: g.skala }); if (kolej) { d('wrota', 5400); d('wrota', -5400); } } else { d(otwartyTor(i) || otwartyTor(i - 1) ? 'zebro0-krotkie' : 'zebro0'); d(tu && przed ? 'zebro1-krotkie' : 'zebro1'); if (kolej) d('rogi'); }
  if (!(tu && przed)) d('trzon'); if (tu) { if (!przed) d('grodz-od'); else if (!za) d('grodz-do', krok, { lustro: -1 }); else d('grodz'); } else if (brama) d('brama'); else if (k === 0) d('sciana-generator'); else if (k === 19) d('sciana-generator', krok, { lustro: -1 }); else d('sciana'); if (tu && !przed) d('koniec'); if (przed && !tu) d('koniec', 0, { lustro: -1 }); if (brama) { d('prety', sr); for (const z of PODPORY_Z) d('podpora', sr, { z: z * 1000, q: [0, -Math.SQRT1_2, 0, Math.SQRT1_2] }); }
  d('koryto', sr); d(otwartyTor(i) ? 'gzyms' : 'sklepienie', sr); PASY.forEach(([a, b], p) => d(nazwaPola(POLA_PLECOW[p], k), sr, { z: (a + b) * 500, sz: Math.abs(b - a) / Math.abs(PASY[0][1] - PASY[0][0]) }));
  // arkada przed klamrą jest odbiciem tej za nią: generator stoi po stronie klamry
  if (!tu) for (const m of wyposazenieArkady(odmianaArkady(k), krok / 1000)) { const [ox, oy, oz] = m.os ?? [0, 0, 1], n = Math.hypot(oy, ox, 1 + oz), odbicie = k === 19 && /^(generator|maszyny-K)/.test(m.modul); d(m.modul, odbicie ? krok - (m.x ?? 0) * 1000 : (m.x ?? 0) * 1000, { ...(odbicie ? { lustro: -1 } : {}), b: (m.b ?? 0) * 1000, z: (m.z ?? 0) * 1000, q: [-oy / n, ox / n, 0, (1 + oz) / n], obrot: m.obrot ?? 0 }); }
  if (tu && przed) return w;
  const los = losKolumny(i - Math.floor(i / ILE_PRZESEL) * ILE_PRZESEL), S = KOLUMNA.skala, z = KOLUMNA.z * 1000;
  for (const [baza, podloga, nr] of [[KU_LADOWI, KOLUMNA.korona * 1000, 0], [KU_KOSMOSOWI, KOLUMNA.stopa * 1000, 1]]) {
    const na = (x, y, h) => { const v = obrocony(baza, [x * S, y * S, (h - PODLOGA) * S]); return { x: v[0], b: podloga + v[1], z: z + v[2] }; }, kurs = ((los * 2 + nr) * .618 % 1 * 120 - 60) * Math.PI / 180, wzwyz = (2 + (los * 3 + nr * 2) * .381 % 1 * 24) * Math.PI / 180, wieza = (modul, q, p) => { const { x, ...o } = p; d('tn:' + modul, x, { q, skala: S, ...o }); };
    wieza('baszta', baza, na(0, 0, 0)); wieza('kula-wielka', mnoz(mnoz(baza, obrotZ(-kurs)), obrotX(wzwyz)), na(0, 0, OS_KULI)); wieza('jarzmo-wielkie', mnoz(baza, obrotZ(-kurs)), na(0, 0, OS_KULI)); for (const a of [100, -100]) { const f = a * Math.PI / 180; wieza('dzialko', mnoz(baza, obrotZ(-f)), na(OD_DZIALKA * Math.sin(f), OD_DZIALKA * Math.cos(f), OS_DZIALKA)); }
  }
  return w;
}
