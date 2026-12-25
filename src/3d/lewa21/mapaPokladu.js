// MAPA POKŁADU LEWEJ STRONY (czysta, bez three): co stoi w każdym przęśle ringu, zapisane jako mała tekstura dla materiału pokładu.
//
//   warstwa OPIS     r — `CO_LEWA`, g — znaki `ZNAKI_POKLADU`, b — droga małych statków `ZNAKI_DROGI`, a — los przęsła
//   warstwa UDZIAŁY  r — szyny, g — łoża parkingu, b — dok, a — brzeg wolny od bram, portów i hali C; każdy 0…255
//
// UDZIAŁY mają poziomy jak mipmapy: teksel poziomu n to średnia z 2ⁿ przęseł, więc z orbity piksel obejmujący sto przęseł czyta gotową średnią
// zamiast migać. Poziomy leżą jeden za drugim w tych samych wierszach tekstury (`POZIOMY_MAPY.szer` kolumn).
import { CO_LEWA, PRZESZKODA_LEWA } from '../../game/ringStocznia/lewa21.js';

export const POZIOMY_MAPY = Object.freeze({ szer: 2048, ile: 13 });
/**
 * Bity warstwy OPIS.g: hala przystanku, zajezdnia, płyta dworca, hala C (pokład niżej), dok, wolny pokład, moduły parkingu przesunięte wobec przęsła
 * (parking wciśnięty między budowle zaczyna się zakończeniem), ostatnie przęsło takiego parkingu (tylko jeden moduł).
 */
export const ZNAKI_POKLADU = Object.freeze({ hala: 1, zajezdnia: 2, dworzec: 4, halaC: 8, dok: 16, wolny: 32, przesuniety: 64, koniec: 128 });
/** OPIS.b: 0…2 to `brzeg.droga(k)` (nic, jeden pas za dokami, droga z kosmosu), a bity mówią, że w następnym przęśle droga albo sam pas już się kończy. */
export const ZNAKI_DROGI = Object.freeze({ drogaOd: 4, drogaDo: 8, pasOd: 16, pasDo: 32 });
/** O ile przesunięte są takie moduły [m]; to samo dla każdego parkingu (test). */
export const PRZESUNIECIE_PARKINGU = 196;

/** Ile łóż i jak dużych stoi w przęśle: jaśniejszy parking ma więcej rzędów. */
const gestosc = (rzedy) => ((rzedy & 1 ? .3 : 0) + (rzedy & 2 ? .35 : 0) + (rzedy & 4 ? .35 : 0));

/** Początki poziomów i rozmiar tekstury dla `n` przęseł. */
export function ukladPoziomow(n) {
  const od = [], dl = []; let o = 0, k = n;
  for (let i = 0; i < POZIOMY_MAPY.ile; i++) { od.push(o); dl.push(k); o += k; k = Math.ceil(k / 2); }
  return { od, dl, wiersze: Math.ceil(o / POZIOMY_MAPY.szer), razem: o };
}

/** `lewa` — układ z `utworzLewa21`, `n` — przęseł na ringu, `krok` — długość przęsła [m], `brzeg` — `brzegOrbity21`. → { opis, udzialy: Uint8Array RGBA, szer, wys, od, dl }. */
export function mapaPokladu(lewa, n, krok, brzeg) {
  const U = ukladPoziomow(n), szer = POZIOMY_MAPY.szer, wys = U.wiersze, opis = new Uint8Array(szer * wys * 4), udzialy = new Uint8Array(szer * wys * 4), w = { co: 0, dok: 0, rzedy: 0, kolej: 0, przeszkoda: 0 }, C = CO_LEWA, P = PRZESZKODA_LEWA, Z = ZNAKI_POKLADU, D = ZNAKI_DROGI, hala = new Set();
  for (const q of lewa.odcinki) if (q.hala) for (let i = 0; i < q.hala[1]; i++) hala.add(((Math.floor((q.hala[0] + (i + .5) * krok / 2) / krok) % n) + n) % n);
  let ziarno = 0x2f6e2b1;
  for (let k = 0; k < n; k++) {
    lewa.przeslo(k, w); const o = 4 * k, jest = w.co !== C.nic, dok = w.co === C.dok;
    ziarno = Math.imul(ziarno ^ (ziarno >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0;
    opis[o] = w.co; opis[o + 1] = (hala.has(k) ? Z.hala : 0) | (w.co === C.zajezdnia ? Z.zajezdnia : 0) | (w.co === C.dworzec ? Z.dworzec : 0) | (w.przeszkoda === P.halaC ? Z.halaC : 0) | (dok ? Z.dok : 0) | (jest && !dok && w.co !== C.dworzec ? Z.wolny : 0);
    const d = brzeg.droga(k), d0 = brzeg.droga(k - 1), d1 = brzeg.droga(k + 1); opis[o + 2] = d | (d === 2 && d0 < 2 ? D.drogaOd : 0) | (d === 2 && d1 < 2 ? D.drogaDo : 0) | (d > 0 && d0 === 0 ? D.pasOd : 0) | (d > 0 && d1 === 0 ? D.pasDo : 0); opis[o + 3] = (ziarno >>> 11) & 255;
    udzialy[o] = w.kolej ? 255 : 0; udzialy[o + 1] = Math.round(255 * gestosc(w.rzedy)); udzialy[o + 2] = dok ? 255 : 0;
    // droga małych statków kończy się przed bramami, portami i halą C, a na zwężonym brzegu zostaje z niej jeden pas albo nic (OPIS.b)
    udzialy[o + 3] = jest && (w.przeszkoda === P.brak || w.przeszkoda === P.zajezdnia || w.przeszkoda === P.dworzec) ? 255 : 0;
  }
  for (const p of lewa.parkingi) {
    const r = p.start - krok * Math.floor(p.start / krok + 1e-6), a = Math.floor(p.start / krok + 1e-6), z = Math.floor((p.start + p.ile * krok / 2) / krok); if (Math.abs(r - PRZESUNIECIE_PARKINGU) > .5) continue;
    for (let i = a; i <= z; i++) opis[4 * (((i % n) + n) % n) + 1] |= Z.przesuniety | (i === z ? Z.koniec : 0);
  }
  for (let i = 1; i < U.od.length; i++) for (let k = 0; k < U.dl[i]; k++) {
    const a = 4 * (U.od[i - 1] + 2 * k), b = 2 * k + 1 < U.dl[i - 1] ? a + 4 : a, c = 4 * (U.od[i] + k);
    for (let q = 0; q < 4; q++) udzialy[c + q] = Math.round((udzialy[a + q] + udzialy[b + q]) / 2);
  }
  return { opis, udzialy, szer, wys, od: U.od, dl: U.dl };
}
