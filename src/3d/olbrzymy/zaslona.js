// Ile nieba widać przez chmury olbrzyma w pikselu kadru: przepuszczalność z ostatniego marszu. Scena chmur rysuje się przed passem
// gry, więc rzeczy z tego passa, które leżą daleko za chmurami (pierścienie), muszą same przez nią przejść.
import { Vector2, Vector3 } from 'three/webgpu';
import { clamp, mix, screenUV, texture, uniform, vec2 } from 'three/tsl';
import { pole2D } from './pomoc.tsl.js';

/** `tex` wynik marszu (rgb barwa, a przepuszczalność), `bufor` zajęta część i `pelne` rozmiar tekstury, `waga` 0 poza chmurami. */
export const ZASLONA = { tex: pole2D('chmury', 1, 1), bufor: uniform(new Vector2(1, 1)), pelne: uniform(new Vector3(1, 1, 0)), waga: uniform(0) };

export const przezChmury = () => {
  const { tex, bufor, pelne, waga } = ZASLONA;
  return mix(1, texture(tex, clamp(screenUV.mul(bufor), vec2(0.5), bufor.sub(0.5)).div(pelne.xy)).level(0).a, waga);
};
