// Miasto — TRAWNIK Z BLISKA (TSL): krótkie źdźbła, drobne kępy i wąski, ciemniejszy brzeg przy krawężniku. Sam rachunek z szumu, bez tekstur (materiał gruntu na planecie
// nie ma wolnych próbników). Każda skala gaśnie, zanim zejdzie poniżej piksela, więc z daleka zostaje dawna równa zieleń i nic nie miga.
import { If, clamp, dFdx, dFdy, length, max, mix, smoothstep, sqrt, vec2, vec3 } from 'three/tsl';

/** Barwy (liniowo): cień i światło na zieleni, suche źdźbła; jak ciemny i jak szeroki [m] jest brzeg przy krawężniku; od jakiego piksela [m] wzoru nie ma. */
export const TRAWNIK = Object.freeze({ chlodna: [0.86, 0.98, 0.9], ciepla: [1.2, 1.05, 0.74], sucha: [0.17, 0.145, 0.075], brzeg: [0.55, 0.17], zasieg: 1.1 });

/** Rozmiar piksela na gruncie [m], średnia geometryczna z obu kierunków: przy patrzeniu z poziomu oczu piksel jest wąski i długi. Wołać poza rozgałęzieniem. */
export const pikselGruntu = (xy) => sqrt(max(length(dFdx(xy)).mul(length(dFdy(xy))), 1e-8));

/**
 * Barwa trawnika w `barwa` (zmienna) tam, gdzie `warunek`. `xy` — metry miasta, `piksel` — `pikselGruntu`, `n1`, `n2`, `n3` — szumy gruntu (48, 8 i 1,1 m), `placki` —
 * żółtawe miejsca 0…1, `brzeg` — odległość od krawężnika [m], `albedo` — barwa rodzaju, `szum(p)` — szum wartości 0…1.
 */
export function trawnikZBliska({ barwa, warunek, xy, piksel, n1, n2, n3, placki, brzeg, albedo, szum }) {
  const T = TRAWNIK;
  If(warunek.and(piksel.lessThan(T.zasieg)), () => {
    const x = xy.x, y = xy.y, widac = (od, doo) => smoothstep(od, doo, piksel).oneMinus();
    const z1 = widac(0.012, 0.05).toVar(), z2 = widac(0.03, 0.13).toVar(), z3 = widac(0.1, 0.4).toVar(), z4 = widac(0.3, 1.1);
    // z poziomu oczu kontrast jest o połowę mniejszy niż z góry: mocniejszy wygląda jak futro, a nie jak skoszony trawnik
    const dal = smoothstep(0.012, 0.045, piksel).toVar();
    const kepa = mix(szum(vec2(x.mul(11.3).add(y.mul(3.7)), y.mul(11.3).sub(x.mul(3.7)))), szum(vec2(x.mul(7.1).add(y.mul(2.3)), y.mul(7.1).sub(x.mul(2.3)))), dal).toVar(), grupa = szum(vec2(x.mul(2.6).sub(y.mul(0.9)), y.mul(2.6).add(x.mul(0.9)))).toVar();
    // źdźbła lekko skręcają razem z kępami: bez tego dwa proste kierunki wyglądają jak tkanina, a przy większym skręcie robią się wiry
    const X = x.add(kepa.sub(0.5).mul(0.025)).add(grupa.sub(0.5).mul(0.035)).toVar(), Y = y.add(grupa.sub(0.5).mul(0.03)).sub(kepa.sub(0.5).mul(0.02)).toVar();
    const a = szum(vec2(X.mul(0.88).add(Y.mul(0.47)).mul(64), Y.mul(0.88).sub(X.mul(0.47)).mul(37))).toVar(), b = szum(vec2(X.mul(0.36).sub(Y.mul(0.93)).mul(59).add(9), Y.mul(0.36).add(X.mul(0.93)).mul(34))).toVar();
    const zdzblo = max(a, b).mul(0.6).add(szum(vec2(X, Y).mul(109)).mul(0.4)).toVar();
    const przeswit = smoothstep(0.16, 0.42, kepa.mul(0.6).add(a.mul(0.4))).oneMinus().mul(z2).mul(mix(0.12, 0.27, dal));
    const jasnosc = clamp(zdzblo.sub(0.56).mul(0.72).mul(z1).add(kepa.sub(0.5).mul(mix(0.24, 0.55, dal)).mul(z2)).add(grupa.sub(0.5).mul(mix(0.2, 0.46, dal)).mul(z3)).add(n3.sub(0.5).mul(0.3).mul(z4)).add(1).sub(przeswit), 0.3, 1.9)
      .mul(n1.mul(0.2).add(0.9)).mul(n2.mul(0.16).add(0.92));
    const odcien = mix(vec3(...T.chlodna), vec3(...T.ciepla), clamp(placki.mul(0.55).add(grupa.sub(0.5).mul(mix(0.5, 0.9, dal)).mul(z3)).add(zdzblo.sub(0.56).mul(0.4).mul(z1)).add(0.18), 0, 1));
    const zBliska = mix(albedo.mul(jasnosc).mul(odcien), vec3(...T.sucha), smoothstep(0.86, 0.97, b).mul(z1).mul(smoothstep(0.5, 0.8, n3)).mul(0.22)).toVar();
    // przy krawężniku trawa jest wyższa i ciemniejsza: wąska, ciągła linia
    zBliska.mulAssign(mix(1, mix(T.brzeg[0], 1, smoothstep(0.02, T.brzeg[1], brzeg)), widac(0.12, 0.5)));
    // na końcu zasięgu wzór przechodzi w dawną zieleń bez szwu
    barwa.assign(mix(zBliska, barwa, smoothstep(T.zasieg * 0.55, T.zasieg, piksel)));
  });
}
