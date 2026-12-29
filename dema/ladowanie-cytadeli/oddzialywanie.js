import { Vector4 } from 'three/webgpu';
import { uniform, vec3, mix, smoothstep, length, dot, max, clamp } from 'three/tsl';
import { smooth } from '../planeta-seamless/pole.js';
import { przeplywChmur } from './przeplywChmur.js';
import { pozarLasu } from './pozarLasu.js';
import { WYSOKOSC } from '../../src/game/cityBuilder/wysokoscMiasta.js';
import { udzialStoku } from './skaner.js';

// Zmiany lokalne są opcjonalnymi wejściami sceny planety. Poza demem
// lądowania nie powstają ich węzły, a planeta ma pierwotny materiał.
// `mapa` — wysokości terenu wokół lądowiska z `pylNaStoku.js` (przewrócone pnie leżą na stoku).
export function oddzialywanie(dysze, R, tunel, mapa = null) {
  const cel = uniform(new Vector4()), stopa = uniform(new Vector4()), pozar = pozarLasu(cel, mapa);
  const chmury = przeplywChmur(dysze, R, tunel);
  const [plyta, koniecSkarpy] = WYSOKOSC.plyta;
  // Kamienie znikają z samej płyty, a ziemia schodzi do niej długą skarpą (ta sama co `udzialTerenu`), po której wyjedzie droga.
  const wycinka = lok => smoothstep(plyta, plyta + 42, length(lok.xy.sub(cel.xy))).oneMinus().mul(cel.w);
  const wyrownaj = lok => mix(lok.z, cel.z, smoothstep(plyta, koniecSkarpy, length(lok.xy.sub(cel.xy))).oneMinus().mul(cel.w));
  const ladowisko = {
    hdr: uniform(0),
    obserwator: uniform(0),
    /** Drzewa płoną według `pozarLasu.js`, a trawa i runo znikają w popiele. */
    pozar,
    spalone: pozar.spalone,
    grunt(lok) {
      return vec3(lok.xy, wyrownaj(lok));
    },
    kamienie(lok) {
      lok.z.assign(wyrownaj(lok));
      lok.z.subAssign(wycinka(lok).mul(75));
    },
    rosliny(lok) {
      lok.z.assign(wyrownaj(lok));
      // Prześwit pomiędzy koronami nad stanowiskiem obserwatora.
      lok.z.subAssign(smoothstep(12, 17, length(lok.xy)).oneMinus().mul(ladowisko.obserwator).mul(75));
    },
    barwa(lok, barwa, slonce, woda, mikro, cienChmur) {
      const podloze = barwa.toVar();
      pozar.ziemia({ lok, barwa: podloze, dzien: smoothstep(-0.15, 0.42, slonce.z).mul(cienChmur.mul(0.66).add(0.34)), woda, mikro });
      // Miękki rzut podstawy i zwężającej się wieży na stok pod nimi.
      const kierunek = slonce.xy.div(max(0.2, slonce.z));
      const d = lok.xy.sub(stopa.xy).add(kierunek.mul(stopa.z.sub(lok.z)));
      const t = clamp(dot(d, kierunek).negate().div(max(0.01, dot(kierunek, kierunek))), 0, 286);
      const r = length(d.add(kierunek.mul(t))).add(t.mul(0.26));
      const mu = smoothstep(-0.02, 0.15, slonce.z).mul(cienChmur);
      const cien = smoothstep(102, 157, r).oneMinus().mul(stopa.w).mul(mu);
      // Jak pod okrętami, podstawa zasłania też część rozproszonego światła.
      const ao = smoothstep(0, 170, stopa.z.sub(lok.z)).oneMinus()
        .mul(smoothstep(120, 209, length(lok.xy.sub(stopa.xy))).oneMinus()).mul(stopa.w);
      return podloze.mul(cien.mul(vec3(0.64, 0.61, 0.55)).oneMinus()).mul(ao.mul(0.29).oneMinus());
    }
  };

  // Pożar pyta o zabudowę przez ten sam hak, w który wpina się miasto.
  pozar.podlacz(ladowisko);

  function ustaw(lad, podstawa, statek, stan, celGlobu) {
    ladowisko.obserwator.value = Number(stan.obserwator);
    chmury.osLadowiska.copy(celGlobu).normalize();
    chmury.kadlub(stan);
    cel.value.set(lad.x, lad.y, lad.z, 1 - udzialStoku(stan.h));
    stopa.value.set(podstawa.x, podstawa.y, podstawa.z, 1 - smooth(450, 3200, stan.h));
  }
  return { ladowisko, chmury, ustaw };
}
