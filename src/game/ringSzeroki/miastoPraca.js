// PRACA WORKERA MIASTA (czysta): domy jednego kwartału na żądanie i, w wolnej chwili, najcięższe bryły całego miasta. Te same funkcje woła podgląd w Node bez workera.
import { PUSTE, miejscaKwartalu, wBloki } from './miastoDomy.js';

/** Dom widoczny z każdej odległości ma co najmniej tyle [m³ obwiedni]. */
export const CIEZKI = 4.4e6;
/** Kwartał tyle, ile potrzeba do ułożenia domów: zwykły obiekt do wysłania workerowi. */
export const doPracy = (k) => ({ id: k.id, rodzaj: k.rodzaj, p: k.p, c: k.c, tarasy: k.tarasy, baza: k.baza, ziarno: k.ziarno, wieza: k.wieza, rWiezy: k.rWiezy });
export const objetosci = (lista) => Float32Array.from(lista, (m) => { const b = m.poziomy[0].pudlo; return (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - Math.max(0, b[2])); });

export function pracaMiasta({ kwartaly, front, drzewa, objetosc }) {
  const licz = (id) => miejscaKwartalu(kwartaly[id], front, drzewa); let nastepny = 0;
  // Sąsiednie kwartały trafiają do wspólnych bloków, więc zbiera się je pasami po obwodzie.
  const kolej = kwartaly.map((k) => k.id).sort((a, b) => Math.floor(kwartaly[a].c[0] / 9000) - Math.floor(kwartaly[b].c[0] / 9000) || kwartaly[a].c[1] - kwartaly[b].c[1]);
  return { licz, /** Kolejna porcja ciężkich brył z `ile` kwartałów albo null, gdy całe miasto jest gotowe. */ wysokie(ile) {
    if (nastepny >= kolej.length) return null; const P = []; for (const id of kolej.slice(nastepny, nastepny += ile)) { const w = licz(id); for (let o = 0; o < w.length; o += 4) if (w[o + 2] > PUSTE / 2 && objetosc[w[o + 3] >> 10 & 255] > CIEZKI) P.push(w[o], w[o + 1], w[o + 2], w[o + 3]); } return wBloki(P);
  } };
}

