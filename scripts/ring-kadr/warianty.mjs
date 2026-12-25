// WARIANTY KAMERY: jedno miejsce, w którym przyrząd wie, jak włączyć reżysera kadru. Gdy zmieni się jego interfejs, poprawia się tylko ten plik.
//
//   'wylaczony'  — dzisiejsza kamera (`stepCameraRigRing`), reżyser wisi na niej wyłączony
//   'filmowy', 'spokojny' — wartości przełącznika F2 „Reżyser kadru w ringu”
//
// Reżyser wisi tam, gdzie wiesza go gra (`k.ring.rezyser`), i dostaje wejście tą samą funkcją co w grze (`wejscieRezysera`).
import { utworzRezysera, wejscieRezysera } from '../../src/gra/stocznia/rezyserRingu.js';
import { utworzPunktyWidokowe } from '../../src/gra/stocznia/punktyWidokowe.js';

export const WARIANTY = Object.freeze(['wylaczony', 'spokojny', 'filmowy']);
const WIDOKI = new WeakMap();
/** Spis miejsc ringu: jeden na ring, bo liczy się prawie sekundę. */
export function widokiRingu(R) { let V = WIDOKI.get(R); if (!V) WIDOKI.set(R, V = utworzPunktyWidokowe(R.uklad, { dworce: true, rozjazdy: true })); return V; }

/** → { jest, wlacz(k, ctx, wariant), przed(ctx, t), po(ctx, t), rezyser }. */
export async function sterownikWariantu(R, wariant) {
  if (!WARIANTY.includes(wariant)) throw new Error(`Nie ma wariantu „${wariant}”. Są: ${WARIANTY.join(', ')}`);
  const S = { jest: true, rezyser: null,
    wlacz(k) { S.rezyser = k.ring.rezyser = utworzRezysera(R.uklad, wariant, { widoki: widokiRingu(R) }); },
    przed(ctx, t) { wejscieRezysera(S.rezyser, ctx, t); }, po() {} };
  return S;
}
/** Prześwit oka z gry (`utworzPrzeswit(uklad, …).oka(luk, bok, z)` w `przeswitOka.js`): przyrząd porównuje go z własnym przekrojem. */
export async function przeswitZGry(R) {
  const m = await import('../../src/gra/stocznia/przeswitOka.js'), P = m.utworzPrzeswit(R.uklad, { dworce: R.dworce, rozjazdy: true });
  return { maks: m.PRZESWIT_MAX, oka: (luk, bok, z) => P.oka(luk, bok, z) };
}
