// Zestaw wież z samych obrysów z umowy (KONTRAKT-ksztalt-lewej-strony.md, punkty 3.1 i 5.1): bryły obrotowe i pudełka o tylu trójkątach, ile wolno mieć prawdziwym
// modelom, więc testy list, budżetu, składania i shaderów nie zależą od plików z Blendera. Do gry nie trafia.
import { RODZAJE_WIEZ } from '../../src/game/ringStocznia/wieze21.js';
import { PROMIEN_MODELU } from '../../src/3d/wieze21/czesci.js';

/** Trójkąty z umowy: z bliska, średnio, daleko. */
export const BUDZET_MODELI = Object.freeze({ 'baszta-rog': [14000, 2600, 260], 'baszta-mur': [9000, 1700, 170], 'baszta-molo': [3000, 600, 80], 'konsola-mur': [900, 250, 40], 'konsola-port': [900, 250, 40], 'konsola-c03': [1500, 350, 50], 'jarzmo-wielkie': [2500, 450, 0], 'jarzmo-srednie': [1600, 300, 0], 'kula-wielka': [8500, 1500, 220], 'kula-srednia': [5500, 1000, 140], 'kula-mala': [2200, 420, 60], dzialko: [900, 180, 24] });
const PORCELANA = [.62, .58, .50, .02], GRANAT = [.02, .045, .11, .02], LAMPA = [1, .74, .42, .86], SZCZELINA = [.18, .55, 1, .99];

function siatka(tr) {
  const n = tr.length * 3, pos = new Float32Array(3 * n), nor = new Int16Array(4 * n), kol = new Uint16Array(4 * n), idx = new Uint32Array(n), pudlo = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  tr.forEach(({ v, nv, b, luna = 0 }, t) => { for (let i = 0; i < 3; i++) { const o = 3 * t + i; idx[o] = o; for (let q = 0; q < 3; q++) { pos[3 * o + q] = v[i][q]; nor[4 * o + q] = Math.round(nv[i][q] * 32767); pudlo[q] = Math.min(pudlo[q], v[i][q]); pudlo[q + 3] = Math.max(pudlo[q + 3], v[i][q]); } nor[4 * o + 3] = Math.round(luna * 32767); for (let q = 0; q < 4; q++) kol[4 * o + q] = Math.round(b[q] * 65535); } });
  return { pos, nor, kol, uv: null, idx, n, trojkaty: tr.length, pudlo };
}
const jedn = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
const plaski = (v, b) => { const [p, q, r] = v, e = q.map((x, i) => x - p[i]), f = r.map((x, i) => x - p[i]), n = jedn([e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]); return { v, nv: [n, n, n], b }; };
/** Bryła obrotowa wokół Z z profilu [promień, z] idącego w dół, z `ile` trójkątami. */
function toczona(profil, ile, b, os = (p) => p) {
  const pasy = profil.length - 1, k = Math.max(6, Math.round(ile / (2 * pasy))), tr = [];
  for (let j = 0; j < pasy; j++) for (let i = 0; i < k; i++) { const p = (q, w) => { const a = q / k * 2 * Math.PI; return os([profil[w][0] * Math.cos(a), profil[w][0] * Math.sin(a), profil[w][1]]); }, A = p(i, j), B = p(i + 1, j), C = p(i, j + 1), D = p(i + 1, j + 1); if (profil[j][0] > 0) tr.push(plaski([A, C, B], b)); if (profil[j + 1][0] > 0) tr.push(plaski([B, C, D], b)); }
  return tr;
}
function pudlo(x0, y0, z0, x1, y1, z1, b) {
  const w = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  return f.flatMap(([a, c, d, e]) => [plaski([w[a], w[c], w[d]], b), plaski([w[a], w[d], w[e]], b)]);
}
function kula(R, ile) {
  const n = Math.max(4, Math.round(Math.sqrt(ile / 4))), prof = Array.from({ length: n + 1 }, (_, i) => [R * Math.sin(Math.PI * i / n), R * Math.cos(Math.PI * i / n)]); prof[0][0] = prof[n][0] = 0;
  return [...toczona(prof, 2 * n * 2 * n, PORCELANA), ...pudlo(-.15 * R, .72 * R, -.3 * R, .15 * R, 1.24 * R, .3 * R, GRANAT), ...pudlo(-.03 * R, 1.24 * R, -.25 * R, .03 * R, 1.25 * R, .25 * R, SZCZELINA)];
}
/** Pierścień światła: dwa pasma trójkątów z normalną od osi pasa ku krawędzi, U = pół szerokości / 8 m. */
function pierscien(r, z, pol, k) { const tr = []; for (let i = 0; i < k; i++) { const p = (q, h) => { const a = q / k * 2 * Math.PI; return [r * Math.cos(a), r * Math.sin(a), z + h]; }, g = [0, 0, 1], d = [0, 0, -1], A = p(i, -pol), B = p(i + 1, -pol), C = p(i + 1, pol), D = p(i, pol), w = (v, nv) => tr.push({ v, nv, b: LAMPA, luna: pol / 8 }); w([A, B, C], [d, d, g]); w([A, C, D], [d, g, g]); } return tr; }

export function zestawWiez() {
  const modele = new Map(), daj = (id, zrob, linie = () => []) => { const poziomy = [0, 1, 2].map((i) => { const n = BUDZET_MODELI[id][i]; return n ? siatka(zrob(n, i)) : null; }), l = [0, 1, 2].map((i) => { const t = linie(i); return t.length ? siatka(t) : null; }); modele.set(id, { id, poziomy, linie: l }); };
  for (const typ of ['rog', 'mur', 'molo']) { const T = RODZAJE_WIEZ[typ], gora = [[0, T.podloga], ...T.zarys.filter(([, z]) => z > T.zs)], caly = [...gora, ...gora.map(([r, z]) => [r, 2 * T.zs - z]).reverse()]; daj('baszta-' + typ, (n) => toczona(caly, n, PORCELANA), (i) => [560, -560].flatMap((h) => pierscien(T.r + 3, T.zs + (typ === 'molo' ? h / 5 : h), 4, [96, 48, 16][i]))); }
  daj('konsola-mur', () => pudlo(-200, -1250, -2300, 200, -300, -1100, GRANAT)); daj('konsola-port', () => pudlo(-200, -2100, -2300, 200, -300, -1100, GRANAT)); daj('konsola-c03', () => pudlo(-300, -2700, -2300, 300, -600, -1100, GRANAT));
  for (const id of ['jarzmo-wielkie', 'jarzmo-srednie']) { const R = PROMIEN_MODELU[id]; daj(id, (n) => [...toczona([[.93 * R, -.6 * R], [1.02 * R, -.6 * R], [1.02 * R, -.45 * R], [.93 * R, -.45 * R]], n - 24, GRANAT), ...pudlo(.94 * R, -.4 * R, -.6 * R, 1.02 * R, .4 * R, .05 * R, PORCELANA), ...pudlo(-1.02 * R, -.4 * R, -.6 * R, -.94 * R, .4 * R, .05 * R, PORCELANA)]); }
  for (const id of ['kula-wielka', 'kula-srednia', 'kula-mala', 'dzialko']) daj(id, (n) => kula(PROMIEN_MODELU[id], n - 24));
  return { opis: { wersja: 0 }, modele };
}
