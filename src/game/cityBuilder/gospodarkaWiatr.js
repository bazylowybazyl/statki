// City builder — MIEJSCE ŹRÓDŁA: wiatr dla turbiny i brzeg dla ujęcia wody (na końcu pliku). WIATR W MIEJSCU TURBINY (zlecenie użytkownika 2026-12-27: „elektrownie? wiatraki?”): wzgórze daje więcej prądu niż
// dolina, las wokół zabiera część. Czysty JS, bez three, DOM i Math.random.
//
// Liczy się wysokość WZGLĘDEM OKOLICY, nie nad morzem: grzbiet 30 m nad doliną wieje mocno także na płaskowyżu. Las to naturalne
// pokrycie planety, więc wycięcie działki pod turbinę niczego nie zmienia. Na płaskiej stronie bez planety czynnik wynosi 1.
import { pokrycieLasu, wilgocGruntu } from '../planeta21/pokrycie.js';

export const WIATR = Object.freeze({
  /** Promienie okręgów okolicy [m] i punkty na okręgu. */
  okregi: Object.freeze([250, 500]), punkty: 12,
  /** Tyle metrów nad (pod) okolicą podnosi (obniża) czynnik o 1, nie dalej niż do granic. */
  naMetr: 1 / 45, min: 0.4, max: 1.8,
  /** Gęsty las w promieniu `promienLasu` zabiera taką część. */
  las: 0.3, promienLasu: 120
});

/** Wiatr w (x, y): { czynnik, nad — metry nad średnią okolicy, las — 0…1 }. `teren` — `TerenPlanety` albo null (płasko). */
export function wiatrMiejsca(teren, x, y) {
  if (!teren) return { czynnik: 1, nad: 0, las: 0 };
  const W = WIATR, z = teren.wysokosc(x, y);
  let s = 0, n = 0, las = 0, m = 0;
  for (const r of W.okregi) for (let i = 0; i < W.punkty; i++) {
    const a = (i / W.punkty) * 2 * Math.PI;
    s += teren.wysokosc(x + r * Math.cos(a), y + r * Math.sin(a)); n++;
  }
  if (teren.p && !teren.p.profil?.regolit) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 2 * Math.PI, q = teren.punkt(x + W.promienLasu * Math.cos(a), y + W.promienLasu * Math.sin(a));
    las += q.woda > 0 ? pokrycieLasu(teren.p, teren.s, wilgocGruntu(teren.s)) : 0; m++;
  }
  const nad = z - s / n, l = m ? Math.min(1, las / m) : 0;
  return { czynnik: Math.max(W.min, Math.min(W.max, (1 + nad * W.naMetr) * (1 - W.las * l))), nad, las: l };
}

/** Zdanie dla gracza: „wiatr 130%, 14 m nad okolicą”. */
export function opisWiatru(w) {
  const m = Math.round(Math.abs(w.nad)), gdzie = m < 3 ? 'płasko' : `${m} m ${w.nad > 0 ? 'nad okolicą' : 'poniżej okolicy'}`;
  return `wiatr ${Math.round(100 * w.czynnik)}%, ${gdzie}${w.las > 0.35 ? ', las osłania' : ''}`;
}

/** Ujęcie wody: pełna wydajność do `pelne` m od środka działki do brzegu, zero od `koniec` (działka i tak stoi co najmniej 24 m od lustra). */
export const BRZEG = Object.freeze({ pelne: 120, koniec: 220 });
/** Woda w (x, y): { czynnik 0…1, m — metry do brzegu }; bez planety — 1. */
export function brzegMiejsca(teren, x, y) {
  if (!teren) return { czynnik: 1, m: 0 };
  const m = Math.max(0, teren.punkt(x, y).woda);
  return { czynnik: Math.max(0, Math.min(1, (BRZEG.koniec - m) / (BRZEG.koniec - BRZEG.pelne))), m };
}
const opisBrzegu = (w) => (w.czynnik <= 0 ? 'za daleko od rzeki lub jeziora' : `do brzegu ${Math.round(w.m)} m${w.czynnik < 0.995 ? `, wydajność ${Math.round(100 * w.czynnik)}%` : ''}`);

/** Miejsce źródła z katalogu (`wiatr` albo `brzeg` wpisu): { czynnik, opis } albo null, gdy moc nie zależy od miejsca. */
export function miejsceZrodla(dane, teren, x, y) {
  if (dane.wiatr) { const w = wiatrMiejsca(teren, x, y); return { czynnik: w.czynnik, opis: opisWiatru(w) }; }
  if (dane.brzeg) { const w = brzegMiejsca(teren, x, y); return { czynnik: w.czynnik, opis: opisBrzegu(w) }; }
  return null;
}
