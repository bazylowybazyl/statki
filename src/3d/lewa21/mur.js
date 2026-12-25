// MUR LEWEJ STRONY RINGU: dwie ciepłe linie światła po krawędziach burty i bryły wież, które rzucają cień na pokład (czyste, bez three).
//
// LINIE rysują kształt ringu wtedy, gdy samych ścian nie widać: w cieniu, nocą i z orbity. Górna biegnie po krawędzi pokładu, z przerwami w portach, hali C i
// pod bramami, bo tam świecą ich własne lampy. Dolna idzie wzdłuż dolnej krawędzi kadłuba przez całe miasto bez przerwy, jak szyna położona na żebrach muru:
// tuż przy kadłubie zasłaniałoby ją co drugie żebro. Każdy odcinek to pręt o przekroju rombu na
// pół przęsła: materiał linii (`material.js`) pogrubia go z odległością, więc na ekranie nigdy nie jest cieńszy od piksela i widać go z każdej strony.
//
// Miejsca liczą się z `brzeg21.js`: węzły brzegu leżą na połówkach przęseł, dlatego żaden odcinek nie przechodzi przez załamanie. Następne miasto dostaje
// swoje linie samo, gdy tylko ma tam swój kształt.
import { PRZESZKODA_LEWA } from '../../game/ringStocznia/lewa21.js';

/** Pół grubości pręta [m], wysokość górnej linii i jej miejsce względem krawędzi pokładu (na koronie niskiej burty, więc widać ją i z kanału, i z kosmosu), odległość dolnej od obu ścian przy dolnej krawędzi (tyle wystają tam żebra), długość modelu. */
export const LINIA_MURU = Object.freeze({ pol: 4, zGornej: -783, odKrawedzi: -4, nadZebrami: 74, dl: 946, naZakladke: 3 });
/** Barwa łuny ringu (1; 0,77; 0,50) przygaszona tak, żeby z mnożnikiem kodu 1,0 (2,94) miała luminancję 1,9: nad progiem bloomu, bez bieli. */
const BARWA = [.81, .62, .405, 1];
const POLOWKA = 2;

const siatka = (pos, nor, kol, idx) => { const w = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < pos.length; i++) { const k = i % 3; w[k] = Math.min(w[k], pos[i]); w[k + 3] = Math.max(w[k + 3], pos[i]); } return { pos: Float32Array.from(pos), nor: Int16Array.from(nor, (v) => Math.round(v * 32767)), kol: Uint16Array.from(kol, (v) => Math.round(v * 65535)), uv: null, idx: Uint32Array.from(idx), n: pos.length / 3, trojkaty: idx.length / 3, pudlo: w }; };

/** Pręt wzdłuż X na wysokości `z`: normalne patrzą od osi, bo wzdłuż nich materiał go pogrubia; w czwartej składowej pół grubości / 8 m. */
function pret(z) {
  const p = LINIA_MURU.pol, pos = [], nor = [], kol = [], idx = [], ROG = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (const x of [-LINIA_MURU.dl / 2, LINIA_MURU.dl / 2]) for (const [y, h] of ROG) { pos.push(x, y * p, z + h * p); nor.push(0, y, h, p / 8); kol.push(...BARWA); }
  for (let i = 0; i < 4; i++) { const a = i, b = (i + 1) % 4; idx.push(a, a + 4, b, b, a + 4, b + 4); }
  return siatka(pos, nor, kol, idx);
}

/** Dwa modele linii w kształcie wpisu zestawu: same linie, jeden poziom na wszystkie odległości. */
export function modeleLinii() {
  const pusta = siatka([0, 0, 0], [0, 0, 1, 0], [0, 0, 0, 0], []), M = new Map();
  for (const [id, z] of [['linia-gorna', LINIA_MURU.zGornej], ['linia-dolna', 0]]) {
    const g = pret(z), pudlo = g.pudlo; pusta.pudlo = pudlo;
    M.set(id, { id, dl: LINIA_MURU.dl, poziomy: [{ ...pusta, pudlo }, { ...pusta, pudlo }, { ...pusta, pudlo }], linie: [null, null, g], kregi: [null, null, null], lampa: [null, null, null], szyby: null, ekrany: null, drzewa: null, jeden: true, odmiany: new Map() });
  }
  return M;
}

/** Miejsce dolnej linii przy profilu `p` → [bok, z]: w tej samej odległości od dolnego skosu i od spodu. */
function dolna(p, wy) {
  const D = 14, a = [p[D] - p[D - 2], p[D + 1] - p[D - 1]], b = [p[D + 2] - p[D], p[D + 3] - p[D + 1]], la = Math.hypot(...a), lb = Math.hypot(...b), n1 = [-a[1] / la, a[0] / la], n2 = [-b[1] / lb, b[0] / lb], k = LINIA_MURU.nadZebrami / (1 + n1[0] * n2[0] + n1[1] * n2[1]);
  wy[0] = p[D] + (n1[0] + n2[0]) * k; wy[1] = p[D + 1] + (n1[1] + n2[1]) * k; return wy;
}
/** Linie wszystkich miast z kształtem brzegu: `przeslo(k, stawiaj)` jak `brzeg.burta`, z wysokością na końcu; `miasta` — [{ od, do }] w przęsłach dla widoku z orbity. */
export function utworzLinieMuru({ orbita: o, lewa, brzeg }) {
  const K = o.krok, N = o.liczba, w = { co: 0, dok: 0, rzedy: 0, kolej: 0, przeszkoda: 0 }, P = PRZESZKODA_LEWA, mapa = new Map(), profil = new Float64Array(20), A = [0, 0], B = [0, 0];
  const odcinek = (l, id, s0, s1, b0, b1, z = 0) => { const R = 1 + (b0 + b1) / 2 / o.r, ds = (s1 - s0) * R, dl = Math.sqrt(ds * ds + (b1 - b0) ** 2) + 2 * LINIA_MURU.naZakladke; l.push({ id, s: (s0 + s1) / 2, bok: (b0 + b1) / 2, kat: Math.atan2(b1 - b0, ds), dl: dl / R, z }); };      // `dl` mierzy się na osi kanału, tak jak w układzie
  for (const m of brzeg.miasta) for (let k = m.od; k <= m.do; k++) {
    const l = [], p = lewa.przeslo(k, w).przeszkoda, gora = p === P.brak || p === P.zajezdnia || p === P.dworzec; mapa.set(k, l);
    for (let h = 0; h < POLOWKA; h++) {
      const s0 = (k + h / 2) * K, s1 = (k + (h + 1) / 2) * K, e = .01, W0 = brzeg.szer(s0 + e), W1 = brzeg.szer(s1 - e), n = Math.max(1, Math.ceil(Math.abs(dolna(brzeg.profil(s0 + e, profil), A)[1] - dolna(brzeg.profil(s1 - e, profil), B)[1]) / 4));
      if (gora) odcinek(l, 'linia-gorna', s0, s1, W0 + LINIA_MURU.odKrawedzi, W1 + LINIA_MURU.odKrawedzi);
      for (let i = 0; i < n; i++) { const a = s0 + (s1 - s0) * i / n, c = s0 + (s1 - s0) * (i + 1) / n; dolna(brzeg.profil(a + e, profil), A); dolna(brzeg.profil(c - e, profil), B); odcinek(l, 'linia-dolna', a, c, A[0], B[0], (A[1] + B[1]) / 2); }      // na skosie do wąskiego muru linia zmienia też wysokość, więc idzie schodkami niższymi od swojej grubości
    }
  }
  return { przeslo(k, stawiaj) { const l = mapa.get(k - N * Math.floor(k / N + .5)); if (l) for (let i = 0; i < l.length; i++) { const e = l[i]; stawiaj(e.id, e.s, e.bok, e.kat, e.dl, 0, 1, e.z); } }, miasta: brzeg.miasta.map((m) => ({ od: m.od, do: m.do })) };
}

/**
 * Wieża do rysunku cienia, dla każdego rodzaju, który stoi przy pokładzie: korona z zarysu układu i kula w spoczynku. Cień pada z kilkuset metrów, więc z całej wieży
 * zostaje w nim obrys, a kulę widać tylko jako koło: gładka bryła jest tu równie wierna co model, a nie trzeba po niego sięgać.
 */
export function brylyWiezDoCienia(rodzaje, poklad) {
  const w = new Map();
  for (const [id, T] of Object.entries(rodzaje)) {
    if (id === 'molo') continue; const pos = [], idx = [], n = 20, kolo = (r, z) => { const o = pos.length / 3; for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; pos.push(r * Math.cos(a), r * Math.sin(a), z); } return o; }, pas = (a, b) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(a + i, a + j, b + i, a + j, b + j, b + i); } }, wieko = (a) => { for (let i = 1; i < n - 1; i++) idx.push(a, a + i, a + i + 1); };
    const gora = kolo(T.rk, T.podloga), dol = kolo(T.rk, Math.min(T.podloga - 1, poklad - 20)); pas(dol, gora); wieko(gora);
    const c = T.podloga + T.kula.nad; let p = -1; for (let i = 1; i < 10; i++) { const f = Math.PI * i / 10, k = kolo(T.kula.R * Math.sin(f), c + T.kula.R * Math.cos(f)); if (p < 0) wieko(k); else pas(p, k); p = k; } wieko(p);
    w.set(id, { pos: Float32Array.from(pos), nor: new Int16Array(pos.length / 3 * 4), kol: new Uint16Array(pos.length / 3 * 4), idx: Uint32Array.from(idx), n: pos.length / 3, trojkaty: idx.length / 3 });
  }
  return w;
}
