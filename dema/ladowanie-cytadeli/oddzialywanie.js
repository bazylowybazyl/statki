import { Vector4 } from 'three/webgpu';
import { uniform, float, vec2, vec3, If, mix, smoothstep, length, dot, max, clamp } from 'three/tsl';
import { smooth } from '../planeta-seamless/pole.js';
import { promienSladu, wypalenieSladu, kolorSladu } from '../budowa-miasta/sladSilnikow.js';
import { LADOWANIE_MODELU } from '../budowa-miasta/ladowanieModelu.js';
import { przeplywChmur } from './przeplywChmur.js';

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
    rosliny(lok) {
      // Prześwit pomiędzy koronami nad stanowiskiem obserwatora.
      lok.z.subAssign(smoothstep(12, 17, length(lok.xy)).oneMinus().mul(ladowisko.obserwator).mul(75));
      lok.z.subAssign(wycinka(lok).mul(75));
      const odleglosc = length(lok.xy.sub(cel.xy));
      lok.z.subAssign(smoothstep(310, 445, odleglosc).oneMinus().mul(ladowisko.spalenie).mul(54));
    },
    barwa(lok, barwa, slonce) {
      const podloze = barwa.toVar();
      If(ladowisko.spalenie.greaterThan(0), () => {
        const xy = lok.xy.sub(cel.xy).toVar();
        const r = promienSladu(xy, vec2(0), float(LADOWANIE_MODELU.spalony)).toVar();
        podloze.assign(mix(podloze, kolorSladu(xy, r), wypalenieSladu(r, ladowisko.spalenie)));
      });
      // Miękki rzut podstawy i zwężającej się wieży na stok pod nimi.
      const kierunek = slonce.xy.div(max(0.2, slonce.z));
      const d = lok.xy.sub(stopa.xy).add(kierunek.mul(stopa.z.sub(lok.z)));
      const t = clamp(dot(d, kierunek).negate().div(max(0.01, dot(kierunek, kierunek))), 0, 286);
      const r = length(d.add(kierunek.mul(t))).add(t.mul(0.26));
      const cien = smoothstep(102, 157, r).oneMinus().mul(stopa.w);
      return podloze.mul(cien.mul(0.66).oneMinus());
    }
  };

  function ustaw(lad, podstawa, statek, stan, celGlobu) {
    ladowisko.obserwator.value = Number(stan.obserwator);
    chmury.lawica.value = Number(stan.lawica);
    chmury.osLadowiska.copy(celGlobu).normalize();
    chmury.kadlub(stan);
    cel.value.set(lad.x, lad.y, lad.z, 1 - smooth(230, 890, stan.h));
    stopa.value.set(podstawa.x, podstawa.y, podstawa.z, 1 - smooth(450, 3200, stan.h));
  }
  return { ladowisko, chmury, ustaw };
}
