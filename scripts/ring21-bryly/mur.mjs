// PRZEPISY WYPIEKU MURU LEWEJ STRONY (dopisane do `przepisy.mjs`): elementy z `assets/terra-nova/wieze21/burta.json` w osiach modelu (x wzdłuż muru, y ku
// kosmosowi od lica, krawędzi pokładu albo osi kanału, z w górę), miejsca z `brzeg21.js`, odczyt w `bryly21/kanal21.js: _mur`. Kadłub za nimi tylko zamyka
// bryły od tyłu, bo pole ścian liczy go osobno, dokładnie. Dopóki modelu nie ma w plikach, stoi za niego OBRYS z umowy (`OBRYSY`), więc kod i testy działają
// przed wypiekiem modeli. Po nim wystarczy `node scripts/ring21-bryly.mjs`.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { DL_MURU, POLA_MURU, poleMuru } from '../../src/game/ringStocznia/bryly21/mur21.js';
import { PROFILE_BRZEGU, W_DOKI, W_PELNY, W_WASKI, profilBrzegu21 } from '../../src/game/ringStocznia/brzeg21.js';
import { Bvh } from './bvh.mjs';
import { REPO, bezDrobiazgow, bezNaklejek, graniastoslup, polacz, pudlo, zGeometrii } from './siatki.mjs';

const KAT = 'assets/terra-nova/wieze21/', opis = (id) => { const p = join(REPO, KAT, id.startsWith('konsola') ? 'wieze21.json' : 'burta.json'); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; };
/** Punkty burty [bok, z] dla szerokości `W`, przesunięte o `dy`. */
const burta = (W, dy = 0) => { const w = profilBrzegu21(W, []); return Array.from({ length: w.length / 2 }, (_, i) => [w[2 * i] - dy, w[2 * i + 1]]); };
const lico = (W) => PROFILE_BRZEGU.find((p) => p.W === W).p[6];
/** Zamknięty przekrój kadłuba od strony kosmosu: burta i kawałek w głąb. */
const zamkniety = (W, dy = 0) => { const p = burta(W, dy); return [[p[0][0] - 1500, p[0][1]], ...p, [p[0][0] - 1500, p[9][1]]]; };
const pudelko = (x0, y0, z0, x1, y1, z1) => { const q = graniastoslup([[y0, z0], [y1, z0], [y1, z1], [y0, z1]], x0, x1, 1e9), t = [...q.t]; for (const x of [x0, x1]) t.push(x, y0, z0, x, y1, z0, x, y1, z1, x, y0, z0, x, y1, z1, x, y0, z1); return { t: Float32Array.from(t), czesc: new Uint16Array(t.length / 9), nazwy: ['obrys'] }; };

/** Powierzchnia burty na skosie albo prostej między x0 i x1: szerokość `W(x)`, przesunięta od kadłuba o `nad` metrów. Trójkąty jak w siatce kadłuba. */
export function siatkaBurty(x0, x1, W, krokow, nad = 0, od = 0, do_ = 9) {
  const t = [], wiersz = (x) => { const p = burta(W(x)); return p.map(([y, z], i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(9, i + 1)], ty = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(ty, tz) || 1; return [x, y - tz / l * nad, z + ty / l * nad]; }); };
  for (let i = 0; i < krokow; i++) { const A = wiersz(x0 + (x1 - x0) * i / krokow), B = wiersz(x0 + (x1 - x0) * (i + 1) / krokow); for (let j = od; j < do_; j++) t.push(...A[j], ...B[j], ...B[j + 1], ...A[j], ...B[j + 1], ...A[j + 1]); }
  return { t: Float32Array.from(t), czesc: new Uint16Array(t.length / 9), nazwy: ['burta'] };
}
/** Żebra spodu z obrysu: na każdym z miejsc `xs` płyta gruba na 60 m, 100 m pod kadłubem od dołu lica przez dolną krawędź do 500 m w głąb. */
function spod(xs, W) {
  const t = []; for (const x of xs) { const w = (u) => { const p = burta(W(u)), a = p[6], b = p[7], k = [b[0] - (b[0] - W(u) + 500), b[1]], n = (q, r) => { const dy = r[0] - q[0], dz = r[1] - q[1], l = Math.hypot(dy, dz); return [-dz / l, dy / l]; }, [ny, nz] = n(a, b); return [a, b, k, [k[0], k[1] - 100], [b[0] - ny * 40, b[1] - 100], [a[0] - ny * 100, a[1] - nz * 100]].map(([y, z]) => [u, y, z]); }, A = w(x - 30), B = w(x + 30), m = A.length;
    for (let i = 0; i < m; i++) { const j = (i + 1) % m; t.push(...A[i], ...B[i], ...B[j], ...A[i], ...B[j], ...A[j]); } for (const Q of [A, B]) for (let i = 1; i + 1 < m; i++) t.push(...Q[0], ...Q[i], ...Q[i + 1]); }
  return { t: Float32Array.from(t), czesc: new Uint16Array(t.length / 9), nazwy: ['obrys'] };
}
const skosA = (x) => W_PELNY + (W_DOKI - W_PELNY) * Math.max(0, Math.min(1, x / 946 + .5)), skosB = (x) => W_DOKI + (W_WASKI - W_DOKI) * Math.max(0, Math.min(1, x / 1892 + .5));
const przesunY = (q, dy) => { const t = q.t.slice(); for (let i = 1; i < t.length; i += 3) t[i] -= dy; return { ...q, t }; };
/** Zastępcze bryły o wymiarach z umowy, punkt 5.2. */
const OBRYSY = {
  'pas-szeroki': (nr) => polacz(pudelko(-440, -40, -2420, 440, 150, -1420), pudelko(nr ? 60 : -400, -40, -2300, nr ? 400 : -60, 250, -1600), pudelko(-440, -560, -1100, 440, -340, -1010)),
  'pas-waski': (nr) => polacz(pudelko(-440, -40, -2420, 440, 150, -1420), pudelko(nr ? 60 : -400, -40, -2300, nr ? 400 : -60, 250, -1600)),
  rama: () => polacz(pudelko(-90, -40, -2790, 90, 390, -2300), pudelko(-660, -40, -1700, 660, 260, -1500), pudelko(-660, -40, -1700, -480, 260, -1100), pudelko(480, -40, -1700, 660, 260, -1100), pudelko(-90, -40, -2300, 90, 260, -1700)),
  slup: () => pudelko(-120, -90, -2790, 120, 310, -1010),
  'konsola-port': () => pudelko(-200, -2700, -3860, 200, -330, -3420), 'konsola-c03': () => pudelko(-300, -2840, -3860, 300, -650, -3200),
  'spod-szeroki': () => przesunY(spod([-315, 0, 315], () => W_PELNY), W_PELNY), 'spod-waski': () => przesunY(spod([-315, 0, 315], () => W_WASKI), W_WASKI),
  'spod-skos-a': () => spod([-315, 0, 315], skosA), 'spod-skos-b': () => spod([-788, -473, -158, 158, 473, 788], skosB)
};
const pliki = new Map();
/** Pełna postać elementu muru [m] → { t, czesc, nazwy, obrys }; `obrys` — modelu jeszcze nie ma. */
export async function modelMuru(id, odmiana = 0) {
  const o = opis(id), w = o?.moduly?.[id], q = odmiana ? w?.odmiany?.[odmiana] ?? w : w; if (!q) return { ...OBRYSY[id](odmiana), obrys: true };
  const { plik = q.plik, siatka } = q.poziomy[0], sciezka = join(REPO, KAT, plik);
  if (!pliki.has(sciezka)) pliki.set(sciezka, (async () => { await MeshoptDecoder.ready; const b = readFileSync(sciezka), { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); scene.updateMatrixWorld(true); return scene; })());
  let geo = null; (await pliki.get(sciezka)).traverse((m) => { if (m.isMesh && m.name === siatka) { geo = m.geometry.clone(); geo.applyMatrix4(m.matrixWorld); } }); if (!geo) throw new Error(`burta.json: brak siatki ${siatka} w ${plik}`);
  return { ...bezNaklejek(bezDrobiazgow(zGeometrii(geo)), Bvh), obrys: false };
}

const L4 = 946.22 / 4, KM = [L4, 256, 256], BRZEG = { komorka: KM, glebokosc: 4, tol: 7, gruba: 9, pelne: 0 };
/** Kadłub za elementem: wzór zamknięty i jego siatka jako tło. `W` — szerokość, `dy` — zero modelu. */
const za = (W, dy, pol = 1500) => ({ bryly: [zamkniety(W, dy)], tlo: graniastoslup(zamkniety(W, dy), -pol, pol, 473) });
const bezTla = () => graniastoslup([[0, 900], [1, 900], [1, 901]], -1, 1, 473);      // tło, którego nie ma w pudle
/** Przepis elementu: pudło pola [od, liczba komórek] i to, co stoi za nim. */
const PUDLA = {
  'pas-szeroki': () => ({ od: [-2 * L4, -1024, -2560], n: [4, 6, 7], sciany: ['z1', 'y1'], ...za(W_PELNY, lico(W_PELNY)) }),
  'pas-waski': () => ({ od: [-2 * L4, -512, -2560], n: [4, 4, 7], sciany: ['z1', 'y1'], ...za(W_WASKI, lico(W_WASKI)) }),
  // rama i słup stoją przy ścianie każdej szerokości: za nimi jest sam pas lica
  rama: () => ({ od: [-3 * L4, -256, -2816], n: [6, 3, 7], sciany: ['z1', 'y1'], bryly: [[[-400, -2540], [0, -2540], [0, -1360], [-400, -1360]]], tlo: graniastoslup([[-400, -2540], [0, -2540], [0, -1360], [-400, -1360]], -1500, 1500, 473) }),
  slup: () => ({ od: [-L4, -256, -2816], n: [2, 3, 8], sciany: ['z1', 'y1'], bryly: [[[-400, -2540], [0, -2540], [0, -1360], [-400, -1360]]], tlo: graniastoslup([[-400, -2540], [0, -2540], [0, -1360], [-400, -1360]], -1500, 1500, 473) }),
  // konsole wychodzą z dołu burty do osi wieży: kadłub za nimi stoi 2200 i 2750 m od osi
  'konsola-port': () => ({ od: [-L4 * 1.5, -3072, -4096], n: [3, 11, 4], sciany: ['z0', 'y1'], bryly: [], tlo: bezTla() }), 'konsola-c03': () => ({ od: [-L4 * 2, -3072, -4096], n: [4, 11, 5], sciany: ['z0', 'y1'], bryly: [], tlo: bezTla() }),
  // spody: wolna przestrzeń rozlewa się od strony kosmosu, bo nad nimi jest już kadłub
  'spod-szeroki': () => ({ od: [-2 * L4, -768, -4352], n: [4, 8, 8], sciany: ['y1'], ...za(W_PELNY, W_PELNY) }),
  'spod-waski': () => ({ od: [-2 * L4, -256, -4608], n: [4, 3, 9], sciany: ['y1'], ...za(W_WASKI, W_WASKI) }),
  'spod-skos-a': () => ({ od: [-2 * L4, 7424, -4352], n: [4, 18, 8], sciany: ['y1'], bryly: [], tlo: siatkaBurty(-1500, 1500, skosA, 24) }),
  'spod-skos-b': () => ({ od: [-4 * L4, 5376, -4608], n: [8, 19, 9], kawalek: 2, sciany: ['y1'], bryly: [], tlo: siatkaBurty(-1900, 1900, skosB, 32) })
};
for (const id in PUDLA) if (!DL_MURU[id]) throw new Error('mur.mjs: nieznany element ' + id);
export const PRZEPISY_MURU = Object.keys(POLA_MURU).flatMap((id) => Array.from({ length: POLA_MURU[id] }, (_, nr) => [poleMuru(id, nr), async () => { const { t, czesc, nazwy } = await modelMuru(id, nr), P = { ...BRZEG, ...PUDLA[id](), wlasne: { t, czesc, nazwy } }, g = pudlo(P.wlasne);
  // wzdłuż muru pole kończy się tam, gdzie zaczyna się następny element; w poprzek i w pionie model musi się w nim zmieścić
  for (let i = 1; i < 3; i++) if (g[i] < P.od[i] || g[i + 3] > P.od[i] + P.n[i] * P.komorka[i]) throw new Error(`mur.mjs: ${id} wystaje z pudła pola (${g.map(Math.round)})`); return P; }]));
/** Czy wszystkie elementy muru mają już modele. */
export async function murZModeli() { for (const id in POLA_MURU) if ((await modelMuru(id)).obrys) return false; return true; }
