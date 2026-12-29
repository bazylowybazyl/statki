// dema/pojazdy-miasta/ludzie.js
//
// LUDZIE do porównania skali: postacie z `assets/ludzie/postacie.bin` (Microsoft Rocketbox, MIT) w jednej klatce pozy, przełożone na
// układ modelu pojazdów, więc rysuje je ten sam materiał i ten sam rekord (`lakier` — góra ubrania, `dach` — dół). Czysty JS.
import { MATERIALY, pakujJasnosc } from './dane.js';

const SLOT = { skora: 'cialo', gora: 'tkanina', dol: 'tkaninaDol', wlosy: 'wlosy', buty: 'wlosy', akcent: 'tkaninaDol' };

/** Bajty pliku i lista [{ nazwa, postac, klatka }] → modele zestawu (poziomy: pełny, uproszczony, figurka). */
export function modeleLudzi(ab, lista) {
  const v = new DataView(ab); if (v.getUint32(0, true) !== 0x3144554c) throw new Error('postacie: to nie jest plik LUD1');
  const n = v.getUint32(4, true), G = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, n))), I = new Uint32Array(ab, 8 + n, G.idx[1]), V = new DataView(ab, 8 + n + G.idx[1] * 4), mat = G.sloty.map((s) => MATERIALY.indexOf(SLOT[s]));
  const poziom = (nr, klatka) => {
    const m = G.modele[nr], od = m.wierz[0] + Math.min(klatka, m.klatek - 1) * m.wierz[1], mapa = new Map(), poz = [], norm = [], dane = [], idx = new Uint16Array(m.idx[1]);
    for (let i = 0; i < m.idx[1]; i++) {
      const e = I[m.idx[0] + i], w = e & 4095, s = e >>> 12, kl = w * 16 + s; let q = mapa.get(kl);
      if (q === undefined) {
        q = poz.length / 3; mapa.set(kl, q); const o = (od + w) * 8, sn = (b) => Math.max(-1, V.getInt16(o + b, true) / 32767) * G.zasieg; const z = sn(4); poz.push(sn(0), sn(2), z);
        let a = V.getInt8(o + 6) / 127, b = V.getInt8(o + 7) / 127, c = 1 - Math.abs(a) - Math.abs(b); if (c < 0) { const a0 = a; a = (1 - Math.abs(b)) * (a0 >= 0 ? 1 : -1); b = (1 - Math.abs(a0)) * (b >= 0 ? 1 : -1); }
        const l = Math.sqrt(a * a + b * b + c * c) || 1; norm.push(Math.round(a / l * 32767), Math.round(b / l * 32767), Math.round(c / l * 32767), pakujJasnosc(0.60 + 0.16 * (c / l) + 0.24 * Math.min(1, z / 1.3))); dane.push(mat[s], 0, 0, 0);
      }
      idx[i] = q;
    }
    return { wierzcholki: poz.length / 3, trojkaty: idx.length / 3, indeksy: idx.length, tab: { poz: Float32Array.from(poz), norm: Int16Array.from(norm), dane: Uint8Array.from(dane), idx } };
  };
  return lista.map(({ nazwa, postac, klatka }) => {
    const p = G.postaci, poziomy = [poziom(postac, klatka), poziom(p + postac, klatka), poziom(2 * p + (klatka >= 4 && klatka < 16 ? 1 : 0), 0)], a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9], P = poziomy[0].tab.poz;
    for (let i = 0; i < P.length; i++) { a[i % 3] = Math.min(a[i % 3], P[i]); b[i % 3] = Math.max(b[i % 3], P[i]); }
    return { nazwa, tytul: 'Człowiek', rodzaj: 'chodzacy', kategoria: 'czlowiek', pudlo: [a, b], czesci: [{ nazwa: 'cialo', ruch: 0, os: [0, 0, 0] }], poziomy };
  });
}
/** Ubrania miasta: [góra, dół]. */
export const UBRANIA = Object.freeze([['#2f4a6b', '#23272d'], ['#8a8f94', '#2a3038'], ['#6b2f2c', '#30343a'], ['#c9bfa9', '#3a4048'], ['#3d5a4a', '#22262b'], ['#d08a2a', '#2c3a52'], ['#4b4f57', '#6e665a'], ['#a3694a', '#26303c'], ['#dcdad3', '#46505c'], ['#51425e', '#24272c']].map((p) => p.map((h) => parseInt(h.slice(1), 16))));
