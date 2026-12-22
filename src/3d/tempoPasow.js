// Tempo żywej atmosfery olbrzyma w jednym świecie (nowa gra): silnik pasów (`gasGiantAtmosphere.js`) przyspiesza wiatr tysiące razy,
// żeby ruch było widać z orbity. Nad samymi chmurami te same pasy mijałyby okręt z prędkością setek km/s, więc tempo maleje
// z wysokością kamery: prędkość kątowa widziana z okrętu zostaje mniej więcej stała.
import { GasGiantAtmosphere } from './gasGiantAtmosphere.js';
import { RenderWorld } from '../render/renderWorld.js';

/** Wysokość kamery [promienie planety], od której tempo jest pełne, i najmniejsze tempo. */
export const TEMPO_PASOW = { pelne: 1.6, min: 0.004 };

/** Mnożnik tempa dla kamery `cam` (`position` w scenie) nad planetą o środku `srodek` i promieniu `R`; bez pozycji kamery 1. */
export function tempoZWysokosci(cam, srodek, R, T = TEMPO_PASOW) {
  const p = cam?.position;
  if (!p || !srodek || !(R > 0)) return 1;
  const x = p.x - srodek.x, y = p.y - srodek.y, z = p.z - srodek.z;
  const h = Math.sqrt(x * x + y * y + z * z) / R - 1;
  return Math.min(1, Math.max(T.min, h / T.pelne));
}

/** Atmosfera olbrzyma z tempem z wysokości kamery. Silnik pyta o tempo przez `paceFor`, o ile planeta ma kamerę gry. */
export class AtmosferaZTempem extends GasGiantAtmosphere {
  constructor(model, planet, dayTexture) {
    super(model, { uniforms: planet.uniforms, get group() { return planet.group; } }, dayTexture);
  }

  paceFor() {
    const g = this.planet?.group;
    return tempoZWysokosci(RenderWorld.camera, g?.position, g?.scale?.x);
  }
}
