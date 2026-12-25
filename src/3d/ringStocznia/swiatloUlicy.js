// ŚWIATŁO RZECZY NA ULICACH RINGU 21: jezdnie i estakady (`transport21.js`), pojazdy, piesi (`piesi21.js`), rabaty (`parki21.js`).
// Ten sam rachunek co na gruncie (`nawierzchnia21.js`): Słońce z cieniem domów, niebo z zasłonięciem, światło odbite i walka.
// Te materiały nie mają adresu w planie, więc miejsce bierze wierzchołek z położenia (`miejscePlanu.js`).
//   const S = swiatloUlicy(L, mapa);   S.ustaw(punkt, Z)   — w `positionNode`, punkt i normalna ulicy w osiach siatki
//   const s = S.swiatlo({ Z, n, K, odblask, lampy })       — w `colorNode`, poza gałęziami (pochodne ekranowe)
//   s.natezenie(stala)  — natężenie bez walki; `stala` to dawne stałe otoczenie materiału,   s.walka — wybuchy i strzały
//   s.odWalki(barwa, reszta) — walka odbita od powierzchni, z sufitem dla farby i lakieru (`walkaNa`)
import { cross, dFdx, dFdy, dot, float, length, max, mix, normalize, smoothstep, step, varyingProperty, vec2, vec3 } from 'three/tsl';
import { luminancjaWidocznosci, pozycjaWzglOka } from '../slonce/cienCial.js';
import { widocznoscMiasta } from './cienTarasu21.js';
import { zostawZrodla } from '../swiatloZrodel.js';
import { cienSlonca } from './cienSlonca21.js';
import { zmienna } from './materialMetropolii.js';
import { miejscePlanu, osiePlanu, uvPlanu, wzgledemOka } from './miejscePlanu.js';
import { GI } from './odbiciaRingu.js';
import { swiatloRingu, walkaNa } from './swiatloRingu.js';

/** Ile chłodnej stałej nieba zostaje nocą na gruncie i trawie. Przy .4 ciepła łuna okien barwiła place i trawniki na brąz elewacji. */
export const NOCNA_GRUNTU = .95;
/** Tyle całej chłodnej stałej zostaje przy świetle tylko ze źródeł: w próżni nieba nie ma, a w cieniu świecą planeta, odbicia, okna i latarnie. */
const STALA_ZE_ZRODEL = .35;
/** Nowe natężenie na ulicy. `nocna` — ile dawnej stałej nieba zostaje nocą. Okna i latarnie dokłada `o.odbite`. */
export const natezenieUlicy = ({ slonce, odblask, stala, cien, dzien, o, nocna = float(NOCNA_GRUNTU) }) => slonce.mul(cien.mul(GI.reszta.oneMinus()).oneMinus())
  .add(odblask.add(stala.mul(zostawZrodla(STALA_ZE_ZRODEL)).mul(mix(nocna, 1, dzien))).mul(o.niebo)).add(o.odbite);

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
     *  wzór sprzed światła odbitego, nocna — jak w `natezenieUlicy`, lampy — światło latarni { dal: średnia z daleka,
     *  udzial: 0…1 }; bez niego materiał sam rysuje ich plamy. */
    swiatlo({ Z: gora, n: powierzchnia, K, odblask, h = float(0), blisko = false, dawne = {}, nocna = NOCNA_GRUNTU, lampy = null }) {
      const Z = zmienna(gora), n = zmienna(powierzchnia);
      const rel = zmienna(pozycjaWzglOka()), odl = zmienna(length(rel), float(0)), vis = zmienna(widocznoscMiasta(rel));
      const dzien = zmienna(luminancjaWidocznosci(vis), float(0)), es = zmienna(normalize(os)), et = zmienna(cross(es, Z));
      const wPlanie = (v) => vec3(dot(v, es), dot(v, et), dot(v, Z));
      const uv = zmienna(uvPlanu(miejsce.xy), vec2(0)), naDachu = step(miejsce.w, -.5);
      // Nad kanałem (t < 0) planu nie ma: ludzie na promenadach oranżerii zostają przy dawnym świetle.
      const gi = zmienna(wspolne.gi.mul(naDachu.mul(brzegDachu(uv.y.sub(.044).div(.47))).oneMinus()).mul(smoothstep(-60, -10, miejsce.y)), float(0));
      const padanie = zmienna(max(0, dot(n, L)), float(0)), wys = zmienna(miejsce.z.add(h), float(0));
      const cien = cienSlonca(mapa, uv, L, es, et.negate(), Z, wys, blisko, dzien.greaterThan(.001).and(padanie.greaterThan(0)).and(gi.greaterThan(.001)), 0,
        { rel, n, odl, przyGruncie: wys.lessThan(3), naDachu: naDachu.greaterThan(.5) });
      const m = zmienna(wPlanie(n));
      m.xy.mulAssign(step(.1, length(m.xy)));   // spód estakady: kierunek z samego szumu pochodnych dawałby plamki
      const o = wspolne.posrednie({ s: miejsce.x, t: miejsce.y, h: wys, n: m, L: zmienna(wPlanie(L)), vis, dzien, f: miejsce.w, odl, ulica: true });
      const D = { n, K, odblask, ...dawne }, przedtem = vis.mul(max(0, dot(D.n, L)).mul(D.K).add(D.odblask));
      // Wiadukt stoi ponad łuną okien i plamami latarni z planu, więc zachowuje całą stałą.
      const zostaje = max(nocna, smoothstep(4, 10, wys)), zLatarni = zmienna(!lampy ? vec3(0) : wspolne.latarnie({ s: miejsce.x, t: miejsce.y, h: wys, n: m, odl, dzien,
        udzial: gi.mul(lampy.udzial ?? 1), poswiata: () => float(lampy.dal) }));
      const walka = wspolne.walka(n, rel, { s: miejsce.x, t: miejsce.y, h: wys, n: m, f: miejsce.w, es, et, Z, o, gi });
      return {
        gi, rel, dzien, walka, odWalki: (barwa, reszta) => barwa.mul(walkaNa(barwa, walka, reszta, gi)),
        natezenie: (stala) => mix(przedtem.add(stala), natezenieUlicy({ slonce: vis.mul(padanie.mul(K)), odblask: vis.mul(odblask), stala: vec3(stala), cien, dzien, o, nocna: zostaje }).add(zLatarni), gi)
      };
    }
  };
}
