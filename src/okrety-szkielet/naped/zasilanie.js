// Zasilanie i zapłon w zegarze fizyki. Okręty gracza i NPC mają te same automaty.
import {
  POWER_OFF, POWER_ON, powerAllowsEngines, powerDownShip, powerUpShip, setShipPowerState, shipPowerDown, stepShipPower, toggleShipPower
} from '../../game/shipPower.js';
import {
  ENGINE_IGNITION_TUNE, ENGINE_OFF, ENGINE_RUNNING, ENGINE_SHUTDOWN, engineIgnitionOf, engineThrustScale,
  igniteEngine, shutdownEngine, stepEngineIgnition, toggleEngine
} from '../../game/engineIgnition.js';

/** Raz na krok. Przekroczenie progu uruchamia silnik raz, więc późniejsze ręczne gaszenie działa niezależnie. */
export function krokZasilania(sc, dt) {
  const L = sc.okrety;
  for (let i = 0; i < L.length; i++) {
    const ok = L[i], przed = powerAllowsEngines(ok);
    stepEngineIgnition(ok, dt);
    stepShipPower(ok, dt);
    if (!przed && powerAllowsEngines(ok) && !ok.zniszczony) igniteEngine(ok);
  }
}

/** Ręczne żądanie ciągu zapala silnik. Boczne, obrót i pion nie korzystają z ciągu głównego. */
export function ciagSilnika(ok, stery) {
  if (ok.engineIgn.state === ENGINE_OFF && ENGINE_IGNITION_TUNE.autoIgnite && (stery.naprzod || stery.wstecz)) igniteEngine(ok);
  return engineThrustScale(ok);
}

/** Tarcza, broń i stery okrętu bez zasilania stają od razu. */
function zatrzymajSystemy(sc, ok) {
  ok.tarcza?.krok(0, false);
  ok.walka?.ogien.fill(0);
  ok.walka?.salwa.fill(0);
  const s = ok.ster;
  s.x = s.y = s.z = s.obrot = 0;
  if (ok === sc.gracz) {
    const sd = sc.sterDysz, lot = sc.lot;
    sd.pion = sd.bok = sd.obrot = sd.pochyl = sd.beczka = 0;
    lot.ciagGlowny = 0;
    lot.hamulec = lot.dopalacz = false;
  }
}

/** Stan zasilania od razu, bez gaszenia i rozruchu: okręt ustawiony na platformie toru (`tor.js`). */
export function ustawZasilanie(sc, ok, wl) {
  setShipPowerState(ok, wl ? POWER_ON : POWER_OFF);
  const e = engineIgnitionOf(ok);
  e.state = wl ? ENGINE_RUNNING : ENGINE_OFF; e.t = 0; e.hot = false;
  if (!wl) zatrzymajSystemy(sc, ok);
}

/** Rozkaz strony. Brak wl = przełącznik, brak id = okręt gracza. */
export function rozkazZasilania(sc, co, wl, id) {
  const ok = id == null ? sc.gracz : sc.okrety.find(o => o.id === id);
  if (!ok || ok.zniszczony || (ok !== sc.gracz && !ok.dzialajacy)) return false;
  const nap = ok === sc.gracz ? sc.naped : null;
  if (nap?.zajety()) {
    nap._zglos('Napęd zajęty. Zakończ skok lub hipercruise.');
    return false;
  }
  if (co === 'okret') {
    const zmiana = wl == null ? toggleShipPower(ok) : wl ? powerUpShip(ok) : powerDownShip(ok);
    if (!zmiana || !shipPowerDown(ok)) return zmiana;
    shutdownEngine(ok);
    zatrzymajSystemy(sc, ok);
  } else if (co === 'silniki' && powerAllowsEngines(ok)) {
    const zmiana = wl == null ? toggleEngine(ok) : wl ? igniteEngine(ok) : shutdownEngine(ok);
    if (!zmiana || (ok.engineIgn.state !== ENGINE_SHUTDOWN && ok.engineIgn.state !== ENGINE_OFF)) return zmiana;
  } else return false;
  nap?.anulujPodrozPrzyGaszeniu();
  return true;
}
