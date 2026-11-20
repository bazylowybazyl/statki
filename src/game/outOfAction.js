// src/game/outOfAction.js
//
// OKRĘT WYŁĄCZONY Z WALKI (2026-11-20, zgłoszenie użytkownika z misji 1: „podświetlane są i atakowane przez sojusznicze
// AI statki, które są uszkodzone, niesprawne — to jest błąd”). Jedno źródło dla AI i HUD-u: taki okręt nie jest celem
// mózgów, myśliwców ani wież NPC, nie jest kontaktem obrazu sytuacji floty (szyk bojowy), a HUD nie pokazuje go jak
// wroga (bez kwadratu IFF, grotu przy krawędzi i pasków kadłuba; radar i skan X — szary).
//
// Wyłączony z walki:
//  - hulk po utracie dowodzenia (`isBridgeHulk` — za chwilę wrak),
//  - wrak,
//  - okręt UŚPIONY (`combatDisabled` — bez mózgu i walki) z WYŁĄCZONYM zasilaniem (wyłączony albo w gaszeniu):
//    okręty w remoncie bazy piratów (bez załogi, do końca misji), okręty z załogą przed alarmem.
//    Okręt z załogą po alarmie przechodzi rozruch (zasilanie nie jest już „w dół”) — wtedy jest znowu celem.
//
// Rozkaz wprost (cel RTS gracza, namiar T, cel wymuszony skryptem) dalej działa — warunek dotyczy wyboru celu
// przez AI i znaczników HUD-u, nie trafień ani obrażeń.
// Czysty moduł (bez three i DOM).

import { shipPowerDown } from './shipPower.js';

/** true — okręt nie walczy i nie będzie walczył bez zdarzenia z zewnątrz (hulk, wrak, uśpiony i wyłączony). */
export function isOutOfAction(e) {
  if (!e) return true;
  if (e.dead === true || e.destroyed === true || e.isWreck === true) return true;
  if (e.isBridgeHulk === true || e.bridgeState?.commandLost === true) return true;
  return e.combatDisabled === true && shipPowerDown(e);
}
