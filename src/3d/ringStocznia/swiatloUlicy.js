// ŚWIATŁO RZECZY NA ULICACH RINGU 21: jezdnie i estakady (`transport21.js`), pojazdy, piesi (`piesi21.js`), rabaty (`parki21.js`).
// Ten sam rachunek co na gruncie (`nawierzchnia21.js`): Słońce z cieniem domów, niebo z zasłonięciem, światło odbite i walka.
// Te materiały nie mają adresu w planie, więc miejsce bierze wierzchołek z położenia (`miejscePlanu.js`).
//   const S = swiatloUlicy(L, mapa);   S.ustaw(punkt, Z)   — w `positionNode`, punkt i normalna ulicy w osiach siatki
//   const s = S.swiatlo({ Z, n, K, odblask })              — w `colorNode`, poza gałęziami (pochodne ekranowe)
//   s.natezenie(stala)  — natężenie bez walki; `stala` to dawne stałe otoczenie materiału,   s.walka — wybuchy i strzały
import { cross, dFdx, dFdy, dot, float, length, max, mix, normalize, smoothstep, step, varyingProperty, vec2, vec3 } from 'three/tsl';
import { luminancjaWidocznosci, pozycjaWzglOka, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { cienDzielnicy } from './cienDzielnicy.js';
import { zmienna } from './materialMetropolii.js';
import { miejscePlanu, osiePlanu, uvPlanu, wzgledemOka } from './miejscePlanu.js';
import { GI } from './odbiciaRingu.js';
import { swiatloRingu } from './swiatloRingu.js';

/** Nowe natężenie na ulicy. Nocą z dawnej stałej nieba zostaje 40%: resztę światła dają okna i latarnie z `o.odbite`. */
export const natezenieUlicy = ({ slonce, odblask, stala, cien, dzien, o }) => slonce.mul(cien.mul(GI.reszta.oneMinus()).oneMinus())
  .add(odblask.add(stala.mul(dzien.mul(.6).add(.4))).mul(o.niebo)).add(o.odbite);

/** Brzegi dachu tarasu (q — 0 przy attyce, 1 przy pancerzu): plac i promenada. Plan ma tu domy, których na dachu nie ma, więc
 *  nie czyta się z niego ani cienia, ani odbić. */
export const brzegDachu = (q) => smoothstep(.053, .151, q).oneMinus().max(smoothstep(.81, .928, q));

/** Normalna płaskiej ściany z pochodnych, zwrócona do oka. `rel` — piksel względem oka. */
export function normalnaSciany(rel) {
  const n = zmienna(normalize(cross(dFdx(rel), dFdy(rel))));
  n.mulAssign(step(0, dot(n, rel)).mul(-2).add(1));
  return n;
}

export function swiatloUlicy(L, mapa) {
  const wspolne = swiatloRingu(), miejsce = varyingProperty('vec4', 'vUlicaMiejsce'), os = varyingProperty('vec3', 'vUlicaOs');
  return {
    ustaw(punkt, Z) {
      const rel = wzgledemOka(punkt).toVar();
      miejsce.assign(miejscePlanu(rel)); os.assign(osiePlanu(Z, rel).es);
    },
    /** Z — normalna ulicy, n — powierzchni, K — mnożnik Słońca, odblask — jego stała część (okolica w Słońcu), h — wysokość
     *  piksela nad punktem z `ustaw` [m], blisko — cień z tą samą gęstością próbek co na gruncie, dawne — czym różnił się
     *  wzór sprzed światła odbitego. */
    swiatlo({ Z: gora, n: powierzchnia, K, odblask, h = float(0), blisko = false, dawne = {} }) {
      const Z = zmienna(gora), n = zmienna(powierzchnia);
      const rel = zmienna(pozycjaWzglOka()), odl = zmienna(length(rel), float(0)), vis = zmienna(widocznoscSlonca3D(rel));
      const dzien = zmienna(luminancjaWidocznosci(vis), float(0)), es = zmienna(normalize(os)), et = zmienna(cross(es, Z));
      const wPlanie = (v) => vec3(dot(v, es), dot(v, et), dot(v, Z));
      const uv = zmienna(uvPlanu(miejsce.xy), vec2(0)), naDachu = step(miejsce.w, -.5);
      const gi = zmienna(wspolne.gi.mul(naDachu.mul(brzegDachu(uv.y.sub(.044).div(.47))).oneMinus()), float(0));
      const padanie = zmienna(max(0, dot(n, L)), float(0)), wys = zmienna(miejsce.z.add(h), float(0));
      const cien = cienDzielnicy(mapa, uv, L, es, et.negate(), Z, wys, blisko, dzien.greaterThan(.001).and(padanie.greaterThan(0)).and(gi.greaterThan(.001)));
      const m = zmienna(wPlanie(n));
      m.xy.mulAssign(step(.1, length(m.xy)));   // spód estakady: kierunek z samego szumu pochodnych dawałby plamki
      const o = wspolne.posrednie({ s: miejsce.x, t: miejsce.y, h: wys, n: m, L: zmienna(wPlanie(L)), vis, dzien, f: miejsce.w, odl });
      const D = { n, K, odblask, ...dawne }, przedtem = vis.mul(max(0, dot(D.n, L)).mul(D.K).add(D.odblask));
      return {
        gi, rel, dzien, walka: wspolne.walka(n, rel),
        natezenie: (stala) => mix(przedtem.add(stala), natezenieUlicy({ slonce: vis.mul(padanie.mul(K)), odblask: vis.mul(odblask), stala: vec3(stala), cien, dzien, o }), gi)
      };
    }
  };
}
