// City builder — OKNA WEDŁUG MIESZKAŃCÓW i PRÓBA PRĄDU jednego domu. Czysty moduł (bez three i strony): które mieszkania świecą i jaką moc
// ma próba. Lustro na karcie: `dema/budowa-miasta/zapalanie.tsl.js`, zapis do rekordu budynku: `budynki3D.js`.
//
// ILE MIESZKAŃ. Lokal ma w modelu numer (`_rola.y`), a numer razem z ziarnem domu daje mu stałe miejsce w kolejce (`losLokalu`, rachunek na
// liczbach całkowitych, więc karta i procesor dostają to samo). Świecą lokale z losem poniżej progu, a próg wypada tuż za tyloma, ilu trzeba:
// zawsze te same mieszkania, a nowe dochodzą po jednym.
//
// REKORD. `iBmC.w` = flagi (rysunek 1, cień 2) + 4 × kod. Kod 0: nikt nie podał mieszkańców i dom świeci po dawnemu.

const z = Object.freeze;
/** Los lokalu ma 17 bitów: razem z numerem próby i flagami mieści się w liczbie float32 bez zaokrąglenia. */
export const LOSOW = 131072;
/** Miejsc na próby prądu, które trwają naraz. */
export const PROB = 8;
/** Mnożnik progu w kodzie: niżej siedzi 1 + numer próby (0 — bez próby). */
export const KROK_PROGU = 16;

/** Miejsce lokalu w kolejce domu, 0 … `LOSOW` − 1. */
export function losLokalu(id, ziarno) {
  let h = (Math.imul(id >>> 0, 2654435761) ^ Math.imul(Math.floor(Math.fround(ziarno) * 65536), 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return h >>> 15;
}
/** Ile lokali jest zajętych. Jeden mieszkaniec to już jedno zapalone mieszkanie. */
export const ileZajetych = (udzial, lokali) => (udzial > 0 ? Math.max(1, Math.min(lokali, Math.round(udzial * lokali))) : 0);
/** Próg losu, przy którym świeci dokładnie tyle lokali z listy `lokale`, ile wynika z udziału. */
export function progZajetych(lokale, ziarno, udzial) {
  const ile = ileZajetych(udzial, lokale.length);
  if (!ile) return udzial > 0 ? LOSOW : 0;                      // dom bez lokali: samo światło wspólne
  if (ile >= lokale.length) return LOSOW;
  return Array.from(lokale, (id) => losLokalu(id, ziarno)).sort((a, b) => a - b)[ile];
}
/** Kod do rekordu: `prog` z `progZajetych`, `nr` — numer próby 1 … `PROB` albo 0. */
export const kodOkien = (prog, nr = 0) => 1 + nr + KROK_PROGU * prog;

/**
 * PRÓBA PRĄDU, postęp 0–1: piętra zapalają się od dołu, dom chwilę świeci cały, trzy razy miękko przygasa i gaśnie. Mruga najwyżej
 * 3 razy na sekundę (ostre miganie szkodzi ludziom z padaczką), dlatego próba trwa `czas` sekund prawdziwych, nie czasu gry.
 */
export const PROBA = z({ czas: 5, wzrost: 0.4, od: 0.48, do: 0.78, mrugniec: 3, dol: 0.25, gasnie: 0.9 });
const gladko = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** { czolo — do jakiej części wysokości domu doszło światło, moc 0–1 }. */
export function stanProby(postep, out = { czolo: 0, moc: 0 }) {
  const p = Math.max(0, Math.min(1, postep)), P = PROBA;
  // o piętro dalej niż dach, żeby najwyższe okna zdążyły się rozpalić
  out.czolo = 1.15 * Math.min(1, p / P.wzrost);
  const t = Math.max(0, Math.min(1, (p - P.od) / (P.do - P.od)));
  out.moc = p <= 0 ? 0 : (1 - (1 - P.dol) * 0.5 * (1 - Math.cos(2 * Math.PI * P.mrugniec * t))) * (1 - gladko(P.do, P.gasnie, p));
  return out;
}
/** Najkrócej tyle sekund trwa cała próba, choćby gra szła 3×: 3 mrugnięcia zajmują wtedy ponad sekundę. */
export const NAJKROCEJ = PROBA.mrugniec / 2.9 / (PROBA.do - PROBA.od);
/** Postęp do pokazania: goni podany, ale nie szybciej niż `NAJKROCEJ`. `dt` — sekundy prawdziwe od poprzedniego wywołania. */
export const goniPostep = (pokazany, podany, dt) => (podany <= pokazany ? podany : Math.min(podany, pokazany + Math.max(0, dt) / NAJKROCEJ));
