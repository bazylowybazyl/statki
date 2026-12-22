// Zasilanie i zapłon w zegarze fizyki. Okręty gracza i NPC mają te same automaty.
import {
  powerAllowsEngines, powerDownShip, powerUpShip, shipPowerDown, stepShipPower, toggleShipPower
} from '../../game/shipPower.js';
import {
  ENGINE_IGNITION_TUNE, ENGINE_OFF, ENGINE_SHUTDOWN, engineThrustScale,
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
  } else if (co === 'silniki' && powerAllowsEngines(ok)) {
    const zmiana = wl == null ? toggleEngine(ok) : wl ? igniteEngine(ok) : shutdownEngine(ok);
    if (!zmiana || (ok.engineIgn.state !== ENGINE_SHUTDOWN && ok.engineIgn.state !== ENGINE_OFF)) return zmiana;
  } else return false;
  nap?.anulujPodrozPrzyGaszeniu();
  return true;
}
