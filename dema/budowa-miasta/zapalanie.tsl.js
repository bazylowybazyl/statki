// Zapalanie okien i lamp po kolei. Każdy pokój (albo oprawa) ma swój los 0…1 i zapala się, gdy `uOkna` go minie, a rano gaśnie
// w tej samej kolejności. Strona bez doby nie podaje `uOkna` i dostaje dawne `uNoc`, czyli wszystko naraz.
import { float, floor, mix, select, smoothstep, step, uint, uniformArray, vec3, vec4 } from 'three/tsl';
import { Vector4 } from 'three/webgpu';
import { hasz31 } from '../budynki-miasta/material.js';
import { KROK_PROGU, PROB, stanProby } from '../../src/game/cityBuilder/oknaDomu.js';

/** Jak miękko zapala się jedno okno [część całego przejścia]. */
const SZEROKOSC = 0.07;

/** Udział nocy 0…1 dla światła o losie `los`. `U` — uniformy materiału (`uNoc`, opcjonalnie `uOkna`). */
export const zapalone = (U, los) => {
  if (!U.uOkna) return U.uNoc;
  const od = los.mul(1 - SZEROKOSC);
  return smoothstep(od, od.add(SZEROKOSC), U.uOkna);
};

// OKNA WEDŁUG MIESZKAŃCÓW (`oknaDomu.js`): rekord budynku niesie kod w wyższych bitach `iBmC.w`. Bez kodu dom świeci po dawnemu.
const proby = uniformArray(Array.from({ length: PROB + 1 }, () => new Vector4(0, 0, 0, 0)), 'vec4').setName('probyPradu');   // x — wysokość czoła światła [m], y — moc
/** O ile mocniej świeci próba w dzień, kiedy oczy są przyzwyczajone do słońca. */
const PROBA_ZA_DNIA = 1.5;
const _stan = { czolo: 0, moc: 0 };
/** Próba `nr` (1 … `PROB`) domu o wysokości `wys` [m]; null — wolne miejsce. */
export function ustawProbe(nr, postep, wys = 0) {
  if (postep === null) { proby.array[nr].set(0, 0, 0, 0); return; }
  stanProby(postep, _stan); proby.array[nr].set(_stan.czolo * wys, _stan.moc, 0, 0);
}
/** Los lokalu na karcie: lustro `losLokalu`. */
const losLokalu = (id, ziarno) => {
  let h = uint(id.add(0.5)).mul(uint(2654435761)).bitXor(uint(floor(ziarno.mul(65536))).mul(uint(2246822519))).toVar();
  h = h.bitXor(h.shiftRight(uint(15))).mul(uint(2246822519)).toVar();
  h = h.bitXor(h.shiftRight(uint(13))).mul(uint(3266489917)).toVar();
  return float(h.shiftRight(uint(15)));
};
/**
 * Stan okien z pola `w` rekordu (flagi + 4 × kod): { dany — 1, gdy podano mieszkańców, ktos — czy ktokolwiek tu mieszka (światła wspólne),
 * zajety(id) — czy lokal jest zajęty, proba(wys) — moc próby prądu na wysokości `wys` [m] }.
 */
export function oknaDomu(w, ziarno) {
  const kod = floor(w.div(4)).toVar(), prog = floor(kod.div(KROK_PROGU)).toVar(), nr = kod.sub(prog.mul(KROK_PROGU)).toVar();
  return {
    dany: step(0.5, nr).toVar(), ktos: step(0.5, prog).toVar(),
    zajety: (id) => select(losLokalu(id, ziarno).lessThan(prog), float(1), float(0)),
    proba: (wys) => { const P = vec4(proby.element(uint(nr.sub(1).max(0).add(0.5)))).toVar(); return smoothstep(0, 1.5, P.x.sub(wys)).mul(P.y); }
  };
}
/**
 * Los zapalania o zmierzchu. `miejsca` — los z kratki 3 m, którą mają budynki bez podanych mieszkańców. Kratka nie zna mieszkań i tnie okno na
 * kawałki, więc przy znanych mieszkańcach całe mieszkanie (`lokalu` = 1) ma jeden los z numeru lokalu.
 */
export const losZapalania = (O, miejsca, id, ziarno, lokalu) => (O ? mix(miejsca, hasz31(vec3(id, ziarno.mul(83), 5.9)), lokalu.mul(O.dany)) : miejsca);
/** Ile świeci lokal albo lampa: `dawne` (dzień i noc) dla zajętych, a w próbie prądu wszystkie naraz. Bez kodu zostaje `dawne`. */
export const mocOkien = (O, dawne, swoj, wys, noc) => select(O.dany.greaterThan(0.5), dawne.mul(swoj).max(O.proba(wys).mul(noc.oneMinus().mul(PROBA_ZA_DNIA).add(1))), dawne);
