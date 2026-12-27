// ŻAR POSZYCIA przy wejściu w atmosferę: to, co stoi pod prąd (dziób, spód, progi, krawędzie i podniesione klapy), nagrzewa się
// do czerwieni i pomarańczu, a stygnie wolniej, niż gaśnie ogień. Do tego światło płomieni na blasze, także w dzień.
// Człon emisji materiału płyt (`partia.js`), wartości okrętu w `material.uniforms`. Przy zerowym żarze gałąź stoi.
import { Fn, If, clamp, dFdx, dFdy, dot, exp, float, length, max, min, mix, modelViewMatrix, normalViewGeometry, positionView, smoothstep, varying, vec3, vec4 } from 'three/tsl';
import { barwaZaru } from './gazTSL.js';

/** Świecenie blachy o temperaturze `t` 0…1. Górna granica trzyma ją pod przepaleniem: czerwień i pomarańcz, nie biel. */
export const emisjaZaru = t => barwaZaru(min(t, 0.80).mul(0.66)).mul(smoothstep(0.05, 0.62, t)).mul(0.62);
/** Mnożnik barwy rozgrzanej blachy. Gorący metal mniej odbija: bez tego światło dnia dokłada do pomarańczu błękit i robi się róż. */
export const farbaZaru = t => mix(vec3(1), vec3(0.20, 0.11, 0.07), clamp(t.mul(1.5), 0, 1));

/**
 * `zar` — xyz: kierunek strumienia w ramie P0, w: temperatura poszycia 0…1. `ogien` — x: światło ognia, y: położenie dziobu na
 * osi strumienia [m], z: metr wzorca, w: migotanie. `spocz` — pozycja spoczynkowa, `krawedz` — odległości od twardych
 * krawędzi [m], `klapa` — wychylenie płyty 0…1, `szum` — szum w pozycji spoczynkowej (−1…1), `farba` — barwa blachy.
 * `swiatlo` — barwa światła gazu na blasze (płomienie pomarańczowe, plazma różowa).
 * `osmalenie` 0…1: sadza na blasze palącego się wraku (plamami, zostaje po ogniu). Zwraca `emisja` i `farba` (mnożnik barwy blachy).
 */
export function zarPoszycia({ zar, ogien, swiatlo, osmalenie, spocz, krawedz, klapa, szum, farba }) {
  const wiatr = varying(modelViewMatrix.mul(vec4(zar.xyz, 0)).xyz, 'vWiatrOgnia').setInterpolation('flat');
  const odDziobu = varying(dot(spocz, zar.xyz).sub(ogien.y).div(ogien.z), 'vOdDziobu');
  const wynik = Fn(() => {
    const w = vec4(0).toVar();
    // AGENT: normalna i szum przed gałęzią. Reszta materiału też je czyta, a zmienna powstaje przy pierwszym użyciu: policzone
    // tylko w gałęzi zostawały zerem przy zimnym okręcie i cały kadłub był czarny (pułapka 29, test w `ogienWejscia`).
    const normalna = vec3(0).toVar(), ziarno = float(0).toVar();
    normalna.assign(normalViewGeometry); ziarno.assign(szum);
    // pochodne przed gałęzią
    const px = max(max(length(dFdx(positionView)), length(dFdy(positionView))), 1e-4).toVar();
    If(max(zar.w, ogien.x).greaterThan(0.002), () => {
      const napor = dot(normalna, wiatr).negate().toVar(), faktura = ziarno.mul(0.5).add(0.5).toVar();
      const pas = max(px.mul(1.3), 1.5).toVar(), odKrawedzi = max(min(krawedz.x, min(krawedz.y, krawedz.z)), 0).toVar();
      const brzeg = exp(odKrawedzi.div(pas).negate()).mul(clamp(float(5).div(px), 0, 1)).toVar();
      // Blacha pod prąd: najgorętsza przy dziobie, plamami. Podniesiona klapa chłodniejsza w środku, gorąca na brzegu.
      const blacha = smoothstep(0.10, 0.95, napor).mul(exp(max(odDziobu, 0).div(-700)).mul(0.34).add(0.34)).add(exp(max(odDziobu, 0).div(-130)).mul(0.22));
      const naBrzegu = brzeg.mul(smoothstep(-0.25, 0.5, napor).mul(0.26).add(klapa.mul(0.36))).add(exp(odKrawedzi.div(-9)).mul(klapa).mul(0.12));
      const t = zar.w.mul(blacha.mul(faktura.mul(1.0).add(0.38)).mul(klapa.mul(-0.35).add(1)).add(naBrzegu)).toVar();
      w.assign(vec4(emisjaZaru(t), t));
      const moc = ogien.x.mul(ogien.w).mul(smoothstep(-0.35, 0.8, napor).mul(0.30).add(faktura.mul(0.05)));
      w.xyz.addAssign(farba.mul(swiatlo).mul(moc));
    });
    return w;
  })().toVar('zarPoszycia');
  return {
    emisja: wynik.xyz,
    farba: mix(vec3(1), vec3(0.17, 0.145, 0.125), clamp(osmalenie.mul(1.55).add(szum.mul(0.5)).sub(0.5), 0, 1).mul(osmalenie.greaterThan(0).select(1, 0))).mul(farbaZaru(wynik.w)).mul(mix(vec3(1), swiatlo.div(swiatlo.x).mul(0.4).add(0.6), ogien.x.mul(0.35)))
  };
}
