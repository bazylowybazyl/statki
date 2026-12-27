import { Vector4 } from 'three/webgpu';
import { uniform, float, vec2, vec3, If, mix, smoothstep, length, dot, max, clamp } from 'three/tsl';
import { smooth } from '../planeta-seamless/pole.js';
import { promienSladu, wypalenieSladu, kolorSladu } from '../budowa-miasta/sladSilnikow.js';
import { LADOWANIE_MODELU } from '../budowa-miasta/ladowanieModelu.js';
import { przeplywChmur } from './przeplywChmur.js';
import { udzialStoku } from './skaner.js';

// Zmiany lokalne są opcjonalnymi wejściami sceny planety. Poza demem
// lądowania nie powstają ich węzły, a planeta ma pierwotny materiał.
export function oddzialywanie(dysze, R, tunel) {
  const cel = uniform(new Vector4()), stopa = uniform(new Vector4());
  const chmury = przeplywChmur(dysze, R, tunel);
  const wycinka = lok => smoothstep(188, 230, length(lok.xy.sub(cel.xy))).oneMinus().mul(cel.w);
  const ladowisko = {
    hdr: uniform(0),
    obserwator: uniform(0),
    spalenie: uniform(0),
    grunt(lok) {
      return vec3(lok.xy, mix(lok.z, cel.z, wycinka(lok)));
    },
    kamienie(lok) {
      lok.z.subAssign(wycinka(lok).mul(75));
    },
    rosliny(lok) {
      // Prześwit pomiędzy koronami nad stanowiskiem obserwatora.
      lok.z.subAssign(smoothstep(12, 17, length(lok.xy)).oneMinus().mul(ladowisko.obserwator).mul(75));
      lok.z.subAssign(wycinka(lok).mul(75));
      const odleglosc = length(lok.xy.sub(cel.xy));
      lok.z.subAssign(smoothstep(310, 445, odleglosc).oneMinus().mul(ladowisko.spalenie).mul(54));
    },
    barwa(lok, barwa, slonce, woda, mikro, cienChmur) {
      const podloze = barwa.toVar();
      If(ladowisko.spalenie.greaterThan(0), () => {
        const xy = lok.xy.sub(cel.xy).toVar();
        const r = promienSladu(xy, vec2(0), float(LADOWANIE_MODELU.spalony)).toVar();
        const dzien = smoothstep(-0.15, 0.42, slonce.z).mul(cienChmur.mul(0.66).add(0.34));
        const popiol = kolorSladu(xy, r).mul(dzien).mul(mikro.mul(1.88).add(1).max(0.17));
        podloze.assign(mix(podloze, popiol, wypalenieSladu(r, ladowisko.spalenie).mul(woda.oneMinus())));
      });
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

  function ustaw(lad, podstawa, statek, stan, celGlobu) {
    ladowisko.obserwator.value = Number(stan.obserwator);
    chmury.lawica.value = Number(stan.lawica);
    chmury.osLadowiska.copy(celGlobu).normalize();
    chmury.kadlub(stan);
    cel.value.set(lad.x, lad.y, lad.z, 1 - udzialStoku(stan.h));
    stopa.value.set(podstawa.x, podstawa.y, podstawa.z, 1 - smooth(450, 3200, stan.h));
  }
  return { ladowisko, chmury, ustaw };
}
