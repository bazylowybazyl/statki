// Zestaw lewej strony ringu z pudełek w pamięci: te same nazwy, wymiary i poziomy co `assets/terra-nova/lewa21/`, bez plików. Tylko do testów.
import { MODULY_LEWA, STATKI_LEWA, SZEREGI_DWORCA, SZEREGI_LOZ } from '../../src/game/ringStocznia/lewa21.js';

/** Pudełko pocięte na `n` pasków wzdłuż X: { pos, nor, kol, idx, … } jak siatka z zestawu. */
export function pudelko([x0, y0, z0, x1, y1, z1], n, kolor = [.5, .48, .44, 0], luna = .1) {
  const pos = [], nor = [], kol = [], idx = [], sciana = (a, b, c, d, N) => { const o = pos.length / 3; for (const p of [a, b, c, d]) { pos.push(...p); nor.push(...N.map((v) => v * 32767), luna * 32767); kol.push(...kolor.map((v) => v * 65535)); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n; sciana([a, y0, z1], [b, y0, z1], [b, y1, z1], [a, y1, z1], [0, 0, 1]); sciana([a, y0, z0], [b, y0, z0], [b, y0, z1], [a, y0, z1], [0, -1, 0]); sciana([b, y1, z0], [a, y1, z0], [a, y1, z1], [b, y1, z1], [0, 1, 0]); }
  sciana([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]); sciana([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0]);
  return { pos: Float32Array.from(pos), nor: Int16Array.from(nor), kol: Uint16Array.from(kol), uv: null, idx: Uint32Array.from(idx), n: pos.length / 3, trojkaty: idx.length / 3, pudlo: [x0, y0, z0, x1, y1, z1] };
}
/** Okręgi łóż modułu: kwadrat na łoże, numer łoża w czerwonym kanale, tak jak po wczytaniu zestawu. */
function okregi(szeregi, z) {
  const pos = [], nor = [], kol = [], idx = []; let nr = 0;
  for (const q of szeregi) for (let j = 0; j < q.n; j++, nr++) { const x = (q.x0 ?? 0) + (j - (q.n - 1) / 2) * q.co, y = q.bok + q.fala * Math.cos(2 * Math.PI / 946 * x), r = q.szer * .4, o = pos.length / 3; pos.push(x - r, y - r, z, x + r, y - r, z, x + r, y + r, z, x - r, y + r, z); for (let i = 0; i < 4; i++) { nor.push(0, 0, 32767, 4000); kol.push(nr, 65535, 65535, 53000); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  return { pos: Float32Array.from(pos), nor: Int16Array.from(nor), kol: Uint16Array.from(kol), uv: null, idx: Uint32Array.from(idx), n: pos.length / 3, trojkaty: idx.length / 3, pudlo: [-473, szeregi[0].bok, z, 473, szeregi.at(-1).bok, z] };
}
/** Trójkąty modułów z umowy (punkt 12.2): z bliska, średnio, daleko. */
const BUDZET = { 'keja-gladka': [3000, 500, 60], 'keja-rozdzielnia': [3000, 500, 60], 'keja-wezwanie': [3000, 500, 60], maszt: [1200, 250, 40], hala: [22000, 5000, 240], 'hala-czolo': [14000, 3000, 260], 'znak-stacji': [12000, 2500, 200], 'pawilon-a': [16000, 3000, 180], 'pawilon-b': [16000, 3000, 180], 'parking-l': [9000, 1500, 120], 'parking-m': [14000, 1800, 130], 'parking-s': [16000, 2200, 150], 'parking-koniec': [6000, 1500, 120], 'parking-dworzec': [16000, 2200, 150], 'wieza-nadzoru': [9000, 1500, 120], skraj: [1500, 300, 40] };
/** Elementy muru z umowy kształtu (punkt 5.2): [dl, y0, y1, z0, z1, trójkąty z bliska, średnio, daleko, odmian]; Y względem miejsca elementu, w spodach skosów bezwzględne. */
export const ELEMENTY_MURU = Object.freeze({
  gzyms: [946, -55, 20, -860, -780, 900, 250, 20, 1], 'pas-szeroki': [946, -900, 260, -2480, -1000, 2500, 500, 60, 2], 'pas-waski': [946, -390, 260, -2480, -1000, 2500, 500, 60, 2],
  rama: [1350, -60, 400, -2790, -1100, 1400, 350, 60, 1], slup: [300, -100, 320, -2790, -1000, 1200, 300, 30, 1], 'spod-szeroki': [946, -500, 1200, -4110, -2500, 1500, 350, 30, 1], 'spod-waski': [946, 0, 480, -4460, -2500, 1500, 350, 30, 1],
  'spod-skos-a': [946, 8400, 11800, -4110, -2500, 1500, 350, 40, 1], 'spod-skos-b': [1892, 5500, 10100, -4460, -2500, 3000, 700, 80, 1]
});
export function zestawZPudelek({ kody = [0, .06, .17, .41, .44, .47, .85] } = {}) {
  const moduly = new Map(), statki = new Map(); let nr = 0; const paski = (t) => Math.max(1, Math.round((t - 4) / 6));
  for (const [id, m] of Object.entries(MODULY_LEWA)) if (m.zestaw === 'poklad') {
    const b = BUDZET[id], p = [-m.dl / 2, m.bok[0], m.z[0], m.dl / 2, m.bok[1], m.z[1]], k = [.5, .48, .44, kody[nr++ % kody.length]];
    const linia = (n) => pudelko([p[0], p[1], p[5] - 2, p[3], p[1] + 2, p[5]], n, [.1, .9, .85, .85], .2), pusto = [null, null, null], rzad = { 'parking-l': 1, 'parking-m': 2, 'parking-s': 4 }[id], szeregi = id === 'parking-dworzec' ? SZEREGI_DWORCA : SZEREGI_LOZ.filter((q) => q.rzad === rzad);
    moduly.set(id, { id, dl: m.dl, poziomy: b.map((t) => pudelko(p, paski(t), k)), linie: [linia(20), linia(8), linia(2)], kregi: szeregi.length ? [0, 1, 2].map(() => okregi(szeregi, m.z[1] + 1)) : pusto, lampa: id === 'maszt' ? [0, 1, 2].map(() => pudelko([-6, 3554, -430, 6, 3566, -420], 1, [1, 1, 1, .85], .3)) : pusto,
      szyby: id === 'hala' ? { siatka: pudelko([p[0], p[1] + 40, p[5] - 80, p[3], p[4] - 40, p[5] - 70], 40, [.5, .5, .5, .471]), poziomy: [0, 1] } : null, ekrany: id === 'znak-stacji' ? { siatka: pudelko([-60, 1760, 0, 60, 2180, 140], 1), lista: [{ nazwa: 'odjazdy', nr: 0 }] } : null, drzewa: null, odmiany: new Map() });
  }
  const pusto = [null, null, null], dal = pudelko([-934, 1841, -861, 934, 8198, 799], paski(200), [.4, .4, .4, .41]); moduly.set('Pochylnia-DAL', { id: 'Pochylnia-DAL', dl: 1868, poziomy: [dal, dal, dal], linie: pusto, kregi: pusto, lampa: pusto, szyby: null, ekrany: null, drzewa: null, odmiany: new Map() });
  for (const [id, [dl, y0, y1, z0, z1, a, b, c, odmian]] of Object.entries(ELEMENTY_MURU)) { const zrob = () => ({ id, dl, poziomy: [a, b, c].map((t) => pudelko([-dl / 2, y0, z0, dl / 2, y1, z1], paski(t), [.3, .3, .32, kody[nr % kody.length]])), linie: pusto, kregi: pusto, lampa: pusto, szyby: null, ekrany: null, drzewa: null, odmiany: new Map() }), m = zrob(); nr++; for (let i = 1; i < odmian; i++) m.odmiany.set(i, zrob()); moduly.set(id, m); }
  for (const s of STATKI_LEWA) statki.set(s.id, { id: s.id, dl: s.dl, szer: s.szer, poziomy: [4000, 900, 120].map((t) => pudelko([-s.dl / 2, -s.szer * .4, -s.dl * .06, s.dl / 2, s.szer * .4, s.dl * .08], paski(t), [.8, .2, .9, .52])) });
  return { opis: { wersja: 0 }, moduly, statki, drzewa: null };
}
