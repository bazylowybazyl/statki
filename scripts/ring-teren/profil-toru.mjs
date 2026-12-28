// PROFIL TORU GŁÓWNEGO z terenu: na jakiej wysokości biegnie szyna, gdzie jest most, wykop i tunel. Wynik to `src/game/tor21/profilGlownego.js`,
// czyste dane, z których czytają rdzeń, obraz szyn, filary, tunele i sam teren (wykopy pod portale). Woła to `wypiek.mjs` po erozji.
//
// Tor ma trzy poziomy: nizina (niska estakada), morze i wyżyna (wyżej, na filarach) oraz zejście pod miasto. Góry przechodzi na poziomie niziny,
// tunelem na wylot. Między poziomami są gładkie przejścia o spadku do 2,8°.
import { writeFileSync } from 'node:fs';
import { MIASTA_RINGU, portalMiasta } from '../../src/game/ringSzeroki/miasta.js';
import { WYZYNA } from '../../src/game/ringSzeroki/krainy.js';

export const POZIOM = { nizina: 2000, morze: 2920, miasto: -1650 }, KIL = 860;
/** Najdłuższy spadek: tangens 2,8°. Przejście `lagodnie` ma w środku 1,875 średniego nachylenia. */
const SPADEK = Math.tan(2.8 * Math.PI / 180), dlugosc = (d) => Math.max(60000, 1.875 * Math.abs(d) / SPADEK);      // krótszy podjazd obracałby kadr przy 90 km/s zbyt szybko
/** Strop tunelu nad osią i najmniejszy nadkład skały nad nim [m]. */
export const STROP = 1180, NADKLAD = 260;
/** Tu dochodzą zjazd z portu, rondo i powrót z pleców: tor jest poziomy i na wysokości niziny [m]. */
const PLASKO = [[590000, 790000], [1840000, 2190000], [2550000, 2650000]];

/**
 * `grunt(s)` i `woda(s)` [m, 0/1] co `co` metrów wzdłuż osi toru, `obwod` [m]. `plasko` — odcinki [od, do], na których dochodzą inne tory: tam poziom niziny.
 * Zwraca { ruchy: [[zmiana, początek, długość]…], start, tunele, mosty }, wszystko w metrach od R01.
 */
export function policzProfil({ grunt, woda, co, obwod, plasko, wyzyny = [] }) {
  const n = grunt.length, poziom = new Float64Array(n).fill(POZIOM.nizina), wPlaskim = (s) => plasko.some(([a, b]) => s > a - 40000 && s < b + 40000);
  // Morze (woda szersza niż 40 km) i wyżyna podnoszą tor. Nad mniejszym jeziorem niska estakada ma i tak kilometr powietrza.
  // Krótkie przerwy (wyspa, brzeg) zostają na tej samej wysokości.
  const wysoko = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (woda[i] || wyzyny.some(([a, b]) => i * co > a && i * co < b)) wysoko[i] = 1;
  const odcinki = zlacz(otwarte(wysoko, co), 260000 / co, 0);
  for (const [a, b] of odcinki) for (let i = a; i <= b; i++) if (!wPlaskim((i % n) * co)) poziom[i % n] = POZIOM.morze;
  const ruchy = [];
  for (let i = 0; i < n; i++) {
    const a = poziom[(i + n - 1) % n], b = poziom[i]; if (a === b) continue;
    // Podjazd kończy się przed brzegiem, zjazd zaczyna się za nim.
    const L = dlugosc(b - a), s = i * co; ruchy.push([b - a, b > a ? s - L - 3000 : s + 3000, L]);
  }
  for (const m of MIASTA_RINGU) {
    const s = m.s * 1000, obok = poziom[Math.round((s - 260000) / co + n) % n], d = POZIOM.miasto - obok, L = dlugosc(d), w = wejscie(L, obok);
    const X = portalMiasta(m) * 1000; ruchy.push([d, s - X - w, L], [-d, s + X + w - L, L]);
  }
  ruchy.sort((a, b) => a[1] - b[1]);
  return { start: poziom[0], ruchy: ruchy.map((r) => r.map((x) => Math.round(x))) };
}
/** Ile metrów od początku zejścia portal ma już strop pod gruntem. */
function wejscie(L, z) { const cel = (z - 110 + STROP + NADKLAD) / (z - POZIOM.miasto); let a = 0, b = 1; for (let i = 0; i < 40; i++) { const t = (a + b) / 2, f = t * t * t * (t * (6 * t - 15) + 10); if (f < cel) a = t; else b = t; } return a * L; }

/** Czyta rzeźbę po erozji i zapisuje `profilGlownego.js`. S — siatka 644 m (`mapa.mjs`). `dawne` — portale z poprzedniego zapisu: przesunięte najwyżej o dwa oczka siatki zostają na miejscu. */
export function zapiszProfil(S, mow = () => {}, dawne = []) {
  const { nx: n, z, poziom, krok: co } = S, obwod = n * co, od = Math.floor(74000 / co), do_ = Math.ceil(76000 / co), min = new Float64Array(n), woda = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let a = 1e9; for (let y = od; y <= do_; y++) { const k = y * n + i; a = Math.min(a, z[k]); if (poziom[k] === poziom[k]) woda[i] = 1; } min[i] = a; }
  const P = policzProfil({ grunt: min, woda, co, obwod, plasko: PLASKO, wyzyny: [[WYZYNA[0] * 1000 - 120000, WYZYNA[1] * 1000 + 120000]] }), h = (s) => wysokosc(P, s, obwod);
  // Portal stoi tam, gdzie zbocze sięga ponad połowę rury: resztę nadkładu dosypuje teren (nasyp w `teren.js`), więc wjazd siedzi w skalnej przyporze.
  // Płytkie zagłębienie w środku pasma zostaje pod ziemią. Prawdziwą dolinę, głębszą niż szyna, tor przechodzi mostem między dwoma portalami.
  const kryty = new Uint8Array(n), plytko = new Uint8Array(n); let wykop = 0;
  for (let i = 0; i < n; i++) { const o = h(i * co); if (min[i] > o + STROP - 480) kryty[i] = 1; else if (min[i] > o - 1000) { wykop++; if (min[i] > o - 450) plytko[i] = 1; } }
  for (const [a, b] of zlacz(kryty, 0, 0)) { let k = b + 1; while (k < b + 40000 / co && plytko[k % n]) k++; if (kryty[k % n]) for (let q = b + 1; q < k; q++) kryty[q % n] = 1; }
  const tunele = zlacz(kryty, 3000 / co, 4000 / co).map(([a, b]) => [Math.round((a % n) * co), Math.round((a % n) * co + (b - a) * co), 'gory'].map((x) => typeof x === 'number' ? dawne.find((d) => Math.abs(d - x) < 2.5 * co) ?? x : x));
  const miejskie = MIASTA_RINGU.map((m) => [(m.s - portalMiasta(m)) * 1000, (m.s + portalMiasta(m)) * 1000, 'miasto']);
  const wszystkie = [...tunele.filter(([a, b]) => !miejskie.some((m) => a < m[1] && b > m[0])), ...miejskie].sort((a, b) => a[0] - b[0]), mosty = zlacz(otwarte(woda, co), 260000 / co, 0).map(([a, b]) => [Math.round(a * co), Math.round(b * co)]);
  const w = (l) => l.map((r) => '    ' + JSON.stringify(r).replaceAll('"', "'").replaceAll(',', ', ')).join(',\n');
  writeFileSync(new URL('../../src/game/tor21/profilGlownego.js', import.meta.url), `// Plik z wypieku (\`node scripts/ring-teren/wypiek.mjs\`), nie poprawiaj ręcznie. Wszystko w metrach od R01, zasady w \`scripts/ring-teren/profil-toru.mjs\`.
export const PROFIL = {
  obwod: ${2 * Math.PI * 6721000}, nizina: ${POZIOM.nizina},
  // [zmiana wysokości, początek, długość]
  ruchy: [\n${w(P.ruchy)}\n  ],
  // [portal, portal, pod czym]
  tunele: [\n${w(wszystkie)}\n  ],
  mosty: [\n${w(mosty)}\n  ]
};\n`);
  const km = (l) => (l.reduce((s, r) => s + r[1] - r[0], 0) / 1000).toFixed(0);
  mow(`profil toru: ${P.ruchy.length} zmian wysokości, ${wszystkie.length} tuneli (${km(wszystkie)} km), ${mosty.length} mostów (${km(mosty)} km), wykopy ${(wykop * co / 1000).toFixed(0)} km`);
  return { P, wszystkie, mosty, min };
}
export function wysokosc(P, s, obwod) {
  const x = (((s - 1e6) % obwod) + obwod) % obwod; let h = POZIOM.nizina;
  for (const [d, od, L] of P.ruchy) { const a = (((od - 1e6) % obwod) + obwod) % obwod, t = Math.min(1, Math.max(0, (x - a) / L)); h += d * t * t * t * (t * (6 * t - 15) + 10); }
  return h;
}

/** Prawdziwe morze: tylko tam, gdzie woda ciągnie się co najmniej 40 km bez większej przerwy. Pas jezior nim nie jest. */
function otwarte(woda, co) { const t = new Uint8Array(woda.length); for (const [a, b] of zlacz(woda, 5000 / co, 40000 / co)) for (let i = a; i <= b; i++) t[i % t.length] = 1; return t; }

/** Odcinki jedynek po kole: przerwy krótsze niż `przerwa` znikają, a odcinki krótsze niż `naj` odpadają. */
export function zlacz(t, przerwa, naj) {
  const n = t.length, out = []; let i0 = 0; while (i0 < n && t[i0]) i0++;
  if (i0 === n) return [[0, n - 1]];
  let od = -1, kon = -1;
  for (let k = 0; k <= n; k++) {
    const i = i0 + k, v = k < n && t[i % n];
    if (v) { if (od < 0) od = i; kon = i; } else if (od >= 0 && (i - kon > przerwa || k === n)) { if (kon - od >= naj) out.push([od, kon]); od = -1; }
  }
  return out;
}
