// Skąd scena chmur bierze barwę mapy i miejsca wirów: ten sam przepływ, który maluje kulę planety z orbity (`gasGiantAtmosphere`),
// więc po wlocie plama jest tam, gdzie było ją widać z góry. Nowy olbrzym z ruchem pasów = wiersz tutaj. Planeta bez wiersza
// (sama nieruchoma mapa) też działa: scena czyta wtedy mapę wprost.
//   model   — `GasGiantModel` (tablice pasów i wirów, profil wiatru)
//   barwa   — funkcja z `createGasGiantFlowDayColor(model)`
//   rzezba  — opcjonalnie: ({ lat [rad], u 0–1 }) → [km] dodane do wysokości wierzchu z jasności mapy (bieguny Saturna)
//   chmury  — true: planeta ma mapę krycia wysokich chmur (`specularTexture` kuli), okno zapisuje ją dla piętra `wysokie`
//   wlokna  — siła kłębów głównego piętra z grafu kuli (`wloknaLodowe.tsl.js`); z nią idzie też porwanie wysokich chmur na włókna
import { max, mix, dot, vec3 } from 'three/tsl';
import { GasGiantModel } from '../gasGiantAtmosphere.js';
import { createGasGiantFlowDayColor } from '../gasGiantAtmosphere.tsl.js';
import { LODOWY_MODEL_WSPOLNY } from '../lodowyOlbrzym.js';
import { NEPTUN } from '../neptunAtmosfera.js';
import { URAN } from '../uranAtmosfera.js';
import { zm } from './pomoc.tsl.js';
import { JUPITER_MODEL } from '../jupiterAtmosphere.js';
import { jupiterFlowDayColor } from '../jupiterAtmosphere.tsl.js';
import { SATURN_MODEL } from '../saturnAtmosphere.js';
import { saturnFlowDayColor } from '../saturnAtmosphere.tsl.js';
import { rzezbaBieguna } from './biegunSaturna.js';

// Lodowe olbrzymy dzielą jeden graf kuli z danymi na obiekt. Obliczenia obiektu nie mają, więc okno dostaje własny model z tych samych
// danych: te same pasy, wiry, wiatr i klucze zegara, tylko tablice są zwykłymi węzłami.
class ModelOkna extends GasGiantModel {
  constructor({ model, nastawy }) {
    super({ ...LODOWY_MODEL_WSPOLNY, id: model.id, windAt: model.windAt, cuts: [-90, 90], vortices: model.vortices, tune: nastawy,
      names: { bands: 'oknoPasy_' + model.id, vortices: 'oknoWiry_' + model.id, wind: 'oknoWiatr_' + model.id } });
    this.zrodlo = model;
  }
  get segments() { return this.zrodlo.segments; }
}
function lodowy(olbrzym, reszta) {
  const model = new ModelOkna(olbrzym), barwa = createGasGiantFlowDayColor(model), { pietro, nasycenie } = olbrzym.nastawy;
  return { model, ...reszta, barwa: we => {
    const c = zm('vec3', barwa(we));
    return max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, nasycenie).mul(pietro), 0);
  } };
}

export const PRZEPLYWY = {
  jupiter: { model: JUPITER_MODEL, barwa: jupiterFlowDayColor },
  saturn: { model: SATURN_MODEL, barwa: saturnFlowDayColor, rzezba: rzezbaBieguna },
  uran: lodowy(URAN, { chmury: true }),
  neptun: lodowy(NEPTUN, { chmury: true, wlokna: NEPTUN.nastawy.detal })
};
