// PULA KONSTRUKCJI RINGU (czysta, bez three): wszystkie moduły i części wież w trzech buforach, w kadrze lista kawałków po 64 trójkąty. Ten sam pomysł
// co w `../lewa21/pula.js`, ale wierzchołek niesie UV [m], numer tworzywa i trzy bajty wypieku, a miejsce — obrót kwaternionem.
//
//   a: vec4  = pozycja [m], normalna (ośmiościan 11 + 11 bitów)
//   b: uvec2 = [tworzywo | flagi << 5 | lampy << 8 | Ziemia << 16 | niebo << 24,  U | V << 16 (metry + PRZESUN)]
//   części wież (tworzywo WIEZA):  y = barwa 3 × 8 bitów (pierwiastek) i kod powierzchni
//   linie:                         a.w = kierunek poszerzania, y = pół szerokości [0,25 m] | normalna 8 + 8 bitów
import { spakujNormalna } from '../tor21/geometria21.js';
import { brzegSciany, KOLUMNA, WARGA } from '../../game/ringSzeroki/konstrukcja.js';
import { modulyKonstrukcji, odciskModulow, POZIOMOW } from '../../game/ringSzeroki/konstrukcjaModuly.js';
import { petlaKlamry } from '../../game/ringSzeroki/konstrukcjaPetla.js';
import { T } from '../../game/ringSzeroki/konstrukcjaTworzywa.js';
import { SPOD, WIERZCH } from '../../game/ringSzeroki/konstrukcjaMaszyny.js';

export const KAWALEK = 64, WIEZA = 31;
/** Wielokrotność podziału porcelany i granatu: przesunięcie UV o nią nie zmienia wzoru płyt. */
export const PRZESUN = 10400;
export const FLAGA = Object.freeze({ basen: 1, bezSlonca: 2 });
/** Zakresy odległości na kartę: 0…3 szczegółowości modułów, 4…6 części wież, 7 wstęga dalekiej klamry. */
export const POZIOM_WIEZY = 4, POZIOM_WSTEGI = 7;

const bajt = (v) => Math.max(0, Math.min(255, Math.round(v)));
/** Normalna w 16 bitach (8 + 8). */
function spakuj16(x, y, z) { const n = spakujNormalna(x, y, z), u = Math.floor(n / 2048), v = n - u * 2048; return Math.round(u / 2047 * 255) | Math.round(v / 2047 * 255) << 8; }

const WNETRZE = /^(komora|obrecz|zyroskop|naciagi|reaktor|wymiennik|rurociagi|suwnica|sterownia|maszyny|drobnica)/, WYSTAJE = /^(generator|maszyny-K)/;
/** Świecąca jest tylko lampa i linia; wnętrze arkady nie widzi Słońca, dok widzi je znad brzegu. */
function flaga(id, g, i, pol) {
  const m = g.mat[i], y = g.pos[3 * i + 1] / 1000, z = g.pos[3 * i + 2] / 1000;
  if (id === 'poled') return m === T.TECH || m === T.MIEDZ || m === T.RURA || m === T.POKLAD || m === T.LAMPA || m === T.PORC_C ? FLAGA.basen : 0;
  // generator wychodzi z arkady: to, co przed jej wylotem, widzi Słońce
  if (WYSTAJE.test(id)) return z > -152.1 ? FLAGA.bezSlonca : 0; if (WNETRZE.test(id)) return FLAGA.bezSlonca; if (!/^(sciana|brama)/.test(id)) return 0; if (z > -150.99 && y > SPOD - .02 && y < WIERZCH + .02) return FLAGA.bezSlonca; const x = g.pos[3 * i] / 1000, e = brzegSciany(x <= pol ? x : x - 2 * pol, pol, id === 'brama', { e: 0, c: 0 }).e; return z > -152.1 && y > e - .01 && y < WARGA + .01 ? FLAGA.bezSlonca : 0;
}

/**
 * `krok` — przęsło [m], `swiatlo` — bajty `swiatlo.bin` albo null (bez wypieku: lampy 0, Ziemia i niebo widoczne), `wieze` — modele z `wczytajZestawWiez()` albo null.
 * → { a, b, idx, model: Map(id → { zakres: [[pierwszy trójkąt, ile] × 4], linie: to samo albo null, srodek, promien, wieza }), wierzcholkow, trojkatow, bajty }
 */
export function zbudujPuleKonstrukcji({ krok, swiatlo = null, wieze = null }) {
  const K = krok / 1000, moduly = modulyKonstrukcji(K).map(({ id, siatka, zasieg }) => ({ id, zasieg, poziomy: Array.from({ length: POZIOMOW }, (_, d) => siatka(d)) })), lista = [], model = new Map(); let bajty = null;
  if (swiatlo) { const w = new DataView(swiatlo.buffer, swiatlo.byteOffset, swiatlo.byteLength); if (w.getUint32(0, true) === odciskModulow(moduly)) bajty = swiatlo.subarray(8); else console.warn('Konstrukcja ringu: wypiek światła nie pasuje do siatek, puść scripts/ring-konstrukcja/wypiek.mjs'); }
  let ow = 0;
  for (const { id, poziomy, zasieg } of moduly) {
    // `drobnica` stoi w rzędzie progów wież: jej jedyny poziom kończy się po pierwszych kilometrach
    const wzor = poziomy.find(Boolean), q = { id, zakres: [], linie: null, wieza: zasieg === 'przy oku', blisko: zasieg === 'blisko', srodek: [0, 0, 0], promien: 0 }; model.set(id, q); const w = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < wzor.pos.length; i++) { const k = i % 3, v = wzor.pos[i]; if (v < w[k]) w[k] = v; if (v > w[k + 3]) w[k + 3] = v; }
    q.srodek = [0, 1, 2].map((k) => (w[k] + w[k + 3]) / 2); q.promien = Math.hypot(w[3] - w[0], w[4] - w[1], w[5] - w[2]) / 2 + 60;
    poziomy.forEach((g, d) => {
      if (!g) { q.zakres[d] = [0, 0]; return; } let u0 = Infinity; for (let i = 0; i < g.n; i++) u0 = Math.min(u0, g.uv[2 * i]); let v0 = 0; for (let i = 0; i < g.n; i++) v0 = Math.min(v0, g.uv[2 * i + 1]); const du = -Math.floor(u0 / PRZESUN) * PRZESUN, dv = -Math.floor(v0 / PRZESUN) * PRZESUN, od = ow; ow += g.n;
      lista.push({ q, d, n: g.n, idx: g.idx, pos: g.pos, linia: false, nor: (i) => spakujNormalna(g.nor[3 * i], g.nor[3 * i + 1], g.nor[3 * i + 2]), b: (i) => [(g.mat[i] | flaga(id, g, i, K / 2) << 5 | (bajty ? bajty[3 * (od + i)] : 0) << 8 | (bajty ? bajty[3 * (od + i) + 1] : 255) << 16 | (bajty ? bajty[3 * (od + i) + 2] : 255) << 24) >>> 0, (Math.min(65535, Math.round(g.uv[2 * i] + du)) | Math.min(65535, Math.round(g.uv[2 * i + 1] + dv)) << 16) >>> 0] });
      const l = g.linie; if (l) { q.linie ??= []; lista.push({ q, d, n: l.n, idx: l.idx, pos: l.pos, linia: true, nor: (i) => spakujNormalna(l.nor[3 * i], l.nor[3 * i + 1], l.nor[3 * i + 2]), b: (i) => [l.mat[i], Math.min(65535, Math.round(l.pol[i] * 4))] }); }
    });
  }
  wstega(model, lista); if (wieze) czesciWiezy(model, lista, wieze);
  let nv = 0, ni = 0; for (const e of lista) { nv += e.n; ni += e.idx.length; } const a = new Float32Array(4 * nv), b = new Uint32Array(2 * nv), idx = new Uint32Array(ni); let v = 0, k = 0;
  for (const e of lista) { for (let i = 0; i < e.n; i++) { const o = v + i, [x, y] = e.b(i); a[4 * o] = e.pos[3 * i]; a[4 * o + 1] = e.pos[3 * i + 1]; a[4 * o + 2] = e.pos[3 * i + 2]; a[4 * o + 3] = e.nor(i); b[2 * o] = x; b[2 * o + 1] = y; } for (let i = 0; i < e.idx.length; i++) idx[k + i] = v + e.idx[i]; (e.linia ? e.q.linie : e.q.zakres)[e.d] = [k / 3, e.idx.length / 3]; v += e.n; k += e.idx.length; }
  return { a, b, idx, model, wierzcholkow: nv, trojkatow: ni / 3, bajty: a.byteLength + b.byteLength + idx.byteLength, wypiek: !!bajty };
}
/** Daleka klamra: dwa pasy narysowane jak linie, które nigdy nie schodzą poniżej piksela, tylko bledną. */
function wstega(model, lista) {
  const P = petlaKlamry(), pos = [], nor = [], bok = [], pol = [], idx = [], n = 56, q = { id: 'klamra-wstega', zakres: [], linie: [], wieza: false, srodek: [0, -21000, -72000], promien: 96000 }; model.set(q.id, q);
  for (const zn of [1, -1]) { const od = pos.length / 3; for (let i = 0; i <= n; i++) { const g = P[Math.round(i / n * (P.length - 1))]; for (const s of [1, -1]) { pos.push(zn * g.p[0] * 1000, (g.p[1] + g.n[1] * g.h * .7) * 1000, (g.p[2] + g.n[2] * g.h * .7) * 1000); nor.push(g.n); bok.push(spakujNormalna(s, 0, 0)); pol.push(g.w * 500); } if (i < n) { const o = od + 2 * i; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } } }
  lista.push({ q, d: 0, n: pos.length / 3, idx, pos, linia: true, nor: (i) => bok[i], b: (i) => [(T.PORC_G | 255 << 16 | 255 << 24) >>> 0, (Math.min(65535, Math.round(pol[i] * 4)) | spakuj16(...nor[i >> 1]) << 16) >>> 0] });
}
/** Części wież z portu. Z baszty zostaje górna połowa bez wspornika do muru, bo obie korony kolumny to ta sama połowa. */
function czesciWiezy(model, lista, modele) {
  for (const id of ['baszta-rog', 'kula-wielka', 'jarzmo-wielkie', 'dzialko']) {
    const M = modele.get(id); if (!M) throw new Error('Konstrukcja ringu: brak modelu wieży ' + id); const nazwa = id === 'baszta-rog' ? 'tn:baszta' : 'tn:' + id, q = { id: nazwa, zakres: [], linie: null, wieza: true, srodek: [0, 0, 0], promien: 0 }; model.set(nazwa, q); let r = 0;
    M.poziomy.forEach((g, d) => {
      if (!g) { q.zakres[d] = [0, 0]; return; } let ix = Array.from(g.idx); if (id === 'baszta-rog') { const T3 = []; for (let i = 0; i < ix.length; i += 3) if ([0, 1, 2].every((k) => { const o = 3 * ix[i + k]; return g.pos[o + 2] > -2372 && Math.hypot(g.pos[o], g.pos[o + 1]) < 800; })) T3.push(ix[i], ix[i + 1], ix[i + 2]); ix = T3; }
      if (!d) for (const v of ix) r = Math.max(r, Math.hypot(g.pos[3 * v], g.pos[3 * v + 1], g.pos[3 * v + 2]));
      const w8 = (v) => bajt(Math.sqrt(v / 65535) * 255); lista.push({ q, d, n: g.n, idx: ix, pos: g.pos, linia: false, nor: (i) => spakujNormalna(g.nor[4 * i], g.nor[4 * i + 1], g.nor[4 * i + 2]), b: (i) => [(WIEZA | bajt(Math.sqrt(Math.min(1, g.nor[4 * i + 3] / 32767 * 2)) * 255) << 8 | 160 << 16 | 200 << 24) >>> 0, (w8(g.kol[4 * i]) | w8(g.kol[4 * i + 1]) << 8 | w8(g.kol[4 * i + 2]) << 16 | bajt(g.kol[4 * i + 3] / 257) << 24) >>> 0] });
    }); q.promien = r;
  }
}
export { KOLUMNA };
