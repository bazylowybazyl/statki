// Skąd scena chmur bierze barwę mapy i miejsca wirów: ten sam przepływ, który maluje kulę planety z orbity (`gasGiantAtmosphere`),
// więc po wlocie plama jest tam, gdzie było ją widać z góry. Nowy olbrzym z ruchem pasów = wiersz tutaj. Planeta bez wiersza
// (sama nieruchoma mapa) też działa: scena czyta wtedy mapę wprost.
//   model   — `GasGiantModel` (tablice pasów i wirów, profil wiatru)
//   barwa   — funkcja z `createGasGiantFlowDayColor(model)`
import { JUPITER_MODEL } from '../jupiterAtmosphere.js';
import { jupiterFlowDayColor } from '../jupiterAtmosphere.tsl.js';
import { SATURN_MODEL } from '../saturnAtmosphere.js';
import { saturnFlowDayColor } from '../saturnAtmosphere.tsl.js';

export const PRZEPLYWY = {
  jupiter: { model: JUPITER_MODEL, barwa: jupiterFlowDayColor },
  saturn: { model: SATURN_MODEL, barwa: saturnFlowDayColor }
};
