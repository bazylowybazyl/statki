// NOWA GRA — OBRONA PUNKTOWA W RDZENIU (moduł czysty: bez three, DOM i okna; liczony w workerze fizyki).
//
// Słowa użytkownika (2026-12-15): „bronie pd = ciws strzelające do myśliwców i rakiet”. Model punktów życia rakiet
// z gry 2D (decyzja użytkownika 2026-10-12, wariant jak w Starsectorze, bez rzutu kością): rakieta ma punkty życia PD
// (`hpRakiety`), trafienie zdejmuje obrażenia broni PD × mnożnik rodzaju broni (`PD.mnoznik`: CIWS 1, laser 0,5,
// flak 0,025); przy zerze rakieta gaśnie w locie (mały wybuch, bez obrażeń dla celu).

import { MASTER_WEAPONS } from '../../data/weapons.js';

export const PD = Object.freeze({
  // punkty życia PD rakiet (gra 2D: `ROCKET_PD_TUNE.hpById` → pole karty `pdHp` → `hpDomyslne`)
  hpRakiet: Object.freeze({ fast_missile_rack: 40, missile_rack: 60, hydra_mirv: 60, supernova_missile: 80 }),
  hpDomyslne: 20,
  // kula trafienia rakiety [j.] (gra 2D: `pdRadius` = 2 + 4 × skala korpusu — mikro ~3,5, manewrująca 6, Supernowa ~10)
  promienRakiet: Object.freeze({ fast_missile_rack: 5, missile_rack: 6, hydra_mirv: 6, supernova_missile: 10 }),
  promienDomyslny: 3.5,
  // obrażenia broni PD w małe cele × mnożnik rodzaju (gra 2D: `dmgMul`)
  mnoznik: Object.freeze({ ciws: 1, laser: 0.5, flak: 0.025 })
});

/** Punkty życia PD rakiety broni `id`. */
export function hpRakiety(id) {
  const h = PD.hpRakiet[id];
  if (h > 0) return h;
  const k = Number(MASTER_WEAPONS[id]?.pdHp);
  return k > 0 ? k : PD.hpDomyslne;
}
/** Kula trafienia rakiety broni `id` dla pocisków PD [j.]. */
export function promienRakiety(id) {
  const r = PD.promienRakiet[id];
  return r > 0 ? r : PD.promienDomyslny;
}
